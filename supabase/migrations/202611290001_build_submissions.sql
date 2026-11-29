begin;

create table public.build_events (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 120),
  rules text not null check (char_length(trim(rules)) between 1 and 4000),
  category text not null check (category in ('self', 'litematica', 'assist', 'plan')),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at)
);

create table public.build_submissions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id uuid references public.build_events(id),
  player_name text not null check (player_name ~ '^\.?[A-Za-z0-9_]{3,16}$'),
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null check (char_length(description) <= 2000),
  image_path text not null unique,
  status text not null default 'pending' check (status in ('pending', 'needs_info', 'graded')),
  feedback text not null default '' check (char_length(feedback) <= 2000),
  score_id uuid references public.build_scores(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index build_submissions_owner on public.build_submissions (user_id, updated_at desc);
create index build_submissions_queue on public.build_submissions (status, updated_at desc);
create index build_submissions_event on public.build_submissions (event_id);

alter table public.build_events enable row level security;
alter table public.build_submissions enable row level security;
revoke all on public.build_events, public.build_submissions from public, anon, authenticated;
grant select on public.build_events to anon, authenticated;
grant insert on public.build_events to authenticated;
grant select on public.build_submissions to authenticated;

create policy "Read build events" on public.build_events for select to anon, authenticated using (true);
create policy "Admins publish build events" on public.build_events for insert to authenticated
  with check (exists (select 1 from public.build_admins where user_id = (select auth.uid())));
create policy "Read own submissions or review as admin" on public.build_submissions for select to authenticated
  using (user_id = (select auth.uid()) or exists (select 1 from public.build_admins where user_id = (select auth.uid())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('build-submissions', 'build-submissions', false, 2097152, array['image/webp', 'image/jpeg']);

create policy "Read build submission images" on storage.objects for select to authenticated using (
  bucket_id = 'build-submissions' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.build_admins where user_id = (select auth.uid()))
  )
);
create policy "Upload own build submission images" on storage.objects for insert to authenticated with check (
  bucket_id = 'build-submissions'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and array_length(storage.foldername(name), 1) = 2
  and exists (select 1 from public.profiles where id = (select auth.uid()) and not is_banned)
);
create policy "Remove unsubmitted own build images" on storage.objects for delete to authenticated using (
  bucket_id = 'build-submissions' and (storage.foldername(name))[1] = (select auth.uid())::text
  and not exists (select 1 from public.build_submissions where image_path = name)
);

create function public.save_build_submission(p_id uuid, p_event_id uuid, p_player_name text, p_title text, p_description text, p_image_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  prior public.build_submissions%rowtype;
begin
  if caller is null or not exists (select 1 from public.profiles where id = caller and not is_banned) then
    raise exception 'Tài khoản chưa được phép gửi bài';
  end if;
  select * into prior from public.build_submissions where id = p_id for update;
  if found then
    if prior.user_id <> caller or prior.status <> 'needs_info' or prior.event_id is distinct from p_event_id then
      raise exception 'Bài nộp hiện không thể sửa';
    end if;
  elsif p_event_id is not null and not exists (
    select 1 from public.build_events where id = p_event_id and now() >= starts_at and now() < ends_at
  ) then
    raise exception 'Sự kiện chưa mở hoặc đã hết hạn nộp';
  end if;
  if split_part(p_image_path, '/', 1) is distinct from caller::text
    or split_part(p_image_path, '/', 2) is distinct from p_id::text
    or not exists (select 1 from storage.objects where bucket_id = 'build-submissions' and name = p_image_path) then
    raise exception 'Không tìm thấy ảnh của bài nộp';
  end if;
  if prior.id is null then
    insert into public.build_submissions (id, user_id, event_id, player_name, title, description, image_path)
    values (p_id, caller, p_event_id, trim(p_player_name), trim(p_title), trim(p_description), p_image_path);
  else
    update public.build_submissions set
      player_name = trim(p_player_name), title = trim(p_title), description = trim(p_description),
      image_path = p_image_path, status = 'pending', feedback = '', updated_at = now()
    where id = p_id;
  end if;
end;
$$;

create function public.request_build_submission_info(p_id uuid, p_feedback text, p_updated_at timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.build_admins where user_id = auth.uid()) then
    raise exception 'Tài khoản chưa có quyền chấm điểm';
  end if;
  if nullif(trim(p_feedback), '') is null then raise exception 'Nhập nội dung cần bổ sung'; end if;
  update public.build_submissions set status = 'needs_info', feedback = trim(p_feedback), updated_at = now()
    where id = p_id and status = 'pending' and updated_at = p_updated_at;
  if not found then raise exception 'Bài nộp đã thay đổi. Hãy tải lại hàng chờ'; end if;
end;
$$;

create function public.grade_build_submission(p_id uuid, p_updated_at timestamptz, p_score jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  entry public.build_submissions%rowtype;
  score public.build_scores%rowtype;
  new_id uuid;
begin
  if not exists (select 1 from public.build_admins where user_id = caller) then
    raise exception 'Tài khoản chưa có quyền chấm điểm';
  end if;
  select * into entry from public.build_submissions where id = p_id for update;
  if entry.status = 'graded' and entry.score_id is not null then return entry.score_id; end if;
  if entry.status is distinct from 'pending' or entry.updated_at is distinct from p_updated_at then
    raise exception 'Bài nộp đã thay đổi. Hãy tải lại hàng chờ';
  end if;

  score := jsonb_populate_record(null::public.build_scores, p_score);
  if lower(score.player_name) is distinct from lower(entry.player_name)
    or score.project_name is distinct from entry.title or coalesce(score.points, 0) <= 0
    or (entry.event_id is not null and score.category is distinct from
      (select category from public.build_events where id = entry.event_id)) then
    raise exception 'Điểm, nhân vật hoặc hạng mục không khớp bài nộp';
  end if;
  insert into public.build_scores (
    player_name, project_name, category, criteria_scores, points, note, created_by, operation_id, player_uuid, server_id
  ) values (
    score.player_name, entry.title, score.category, score.criteria_scores, score.points,
    coalesce(score.note, ''), caller, p_id, score.player_uuid, score.server_id
  ) returning id into new_id;
  update public.build_submissions set
    status = 'graded', score_id = new_id, feedback = '', updated_at = now()
  where id = p_id;
  return new_id;
end;
$$;

create function public.build_event_results(p_event_id uuid)
returns table (player_name text, project_name text, points numeric)
language sql stable security definer set search_path = '' as $$
  select score.player_name, score.project_name, score.points
  from public.build_submissions entry
  join public.build_events event on event.id = entry.event_id
  join public.build_scores score on score.id = entry.score_id
  where event.id = p_event_id and event.ends_at <= now() and entry.status = 'graded'
  order by score.points desc, score.created_at, score.id
  limit 100
$$;

revoke execute on function public.save_build_submission(uuid,uuid,text,text,text,text),
  public.request_build_submission_info(uuid,text,timestamptz),
  public.grade_build_submission(uuid,timestamptz,jsonb),
  public.build_event_results(uuid) from public, anon, authenticated;
grant execute on function public.save_build_submission(uuid,uuid,text,text,text,text),
  public.request_build_submission_info(uuid,text,timestamptz),
  public.grade_build_submission(uuid,timestamptz,jsonb) to authenticated;
grant execute on function public.build_event_results(uuid) to anon, authenticated;

commit;
