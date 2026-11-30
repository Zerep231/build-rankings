begin;

-- Keep trigger helpers out of the Data API. Existing public RPCs retain their
-- explicit admin/ownership checks; SECURITY DEFINER alone is not a vulnerability.
create schema if not exists private;
grant usage on schema private to authenticated;
do $$ declare fn record; begin
  for fn in select p.oid::regprocedure as signature from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
  loop execute format('revoke execute on function %s from public, anon, authenticated', fn.signature); end loop;
end $$;
revoke execute on function public.is_active_player() from public, anon;
grant execute on function public.is_active_player() to authenticated;

create index if not exists announcements_created_by_idx on public.announcements(created_by);
create index if not exists bp_adjustments_server_id_idx on public.bp_adjustments(server_id);
create index if not exists bp_total_adjustments_actor_idx on public.bp_total_adjustments(actor);
create index if not exists build_scores_created_by_idx on public.build_scores(created_by);
create index if not exists build_scores_server_id_idx on public.build_scores(server_id);
create index if not exists build_submissions_score_id_idx on public.build_submissions(score_id);
create index if not exists gallery_posts_user_id_idx on public.gallery_posts(user_id, created_at desc);
create index if not exists gallery_reports_reporter_id_idx on public.gallery_reports(reporter_id);
create index if not exists ticket_votes_user_id_idx on public.ticket_votes(user_id);
create index if not exists tickets_user_id_idx on public.tickets(user_id, created_at desc);
create index if not exists build_submissions_user_created_idx on public.build_submissions(user_id, created_at desc);

drop policy "Admins write announcements" on public.announcements;
create policy "Admins insert announcements" on public.announcements for insert to authenticated with check ((select public.is_admin()));
create policy "Admins update announcements" on public.announcements for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins delete announcements" on public.announcements for delete to authenticated using ((select public.is_admin()));

-- Prevent unbounded orphan uploads. Lock per account to serialize concurrent requests.
create table private.image_upload_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket_id text not null,
  created_at timestamptz not null default now()
);
create index image_upload_log_user_bucket_idx on private.image_upload_log(user_id,bucket_id,created_at);
alter table private.image_upload_log enable row level security;
revoke all on private.image_upload_log from public,anon,authenticated;
create function private.allow_image_upload(p_bucket text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare caller uuid := auth.uid(); daily_limit integer;
begin
  if caller is null or not public.is_active_player() then return false; end if;
  if public.is_admin() then return true; end if;
  if p_bucket not in ('gallery', 'build-submissions') then return false; end if;
  daily_limit := case when p_bucket = 'gallery' then 10 else 20 end;
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 7341));
  delete from private.image_upload_log where user_id=caller and created_at<=now()-interval '24 hours';
  if (select count(*) from private.image_upload_log where bucket_id=p_bucket
    and user_id=caller and created_at>now()-interval '24 hours') >= daily_limit then
    raise exception 'Đã đạt giới hạn tải ảnh trong 24 giờ. Hãy thử lại sau.' using errcode = 'P0001';
  end if;
  if p_bucket = 'build-submissions' and (select count(*) from storage.objects o
    where o.bucket_id = p_bucket and (storage.foldername(o.name))[1] = caller::text
    and not exists (select 1 from public.build_submissions b where b.image_path = o.name)) >= 10 then
    raise exception 'Có quá nhiều ảnh chưa gửi bài. Hãy dọn ảnh cũ trước khi tải tiếp.';
  end if;
  insert into private.image_upload_log(user_id,bucket_id) values(caller,p_bucket);
  return true;
end $$;
revoke all on function private.allow_image_upload(text) from public, anon, authenticated;
grant execute on function private.allow_image_upload(text) to authenticated;

drop policy "Upload own build submission images" on storage.objects;
create policy "Upload own build submission images" on storage.objects for insert to authenticated with check (
  bucket_id = 'build-submissions' and (storage.foldername(name))[1] = (select auth.uid())::text
  and array_length(storage.foldername(name), 1) = 2 and private.allow_image_upload(bucket_id)
);
drop policy "Players upload to own folder" on storage.objects;
create policy "Players upload to own folder" on storage.objects for insert to authenticated with check (
  bucket_id = 'gallery' and (storage.foldername(name))[1] = (select auth.uid())::text
  and private.allow_image_upload(bucket_id)
);

create function public.unused_build_images() returns table(name text)
language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o where auth.uid() is not null
    and o.bucket_id = 'build-submissions' and (storage.foldername(o.name))[1] = auth.uid()::text
    and o.created_at < now() - interval '24 hours'
    and not exists (select 1 from public.build_submissions b where b.image_path = o.name)
  order by o.created_at limit 100
$$;
revoke all on function public.unused_build_images() from public, anon, authenticated;
grant execute on function public.unused_build_images() to authenticated;

alter table public.build_events add column updated_at timestamptz not null default now();
alter table public.build_events add column cancelled_at timestamptz;
create table public.build_event_audit (
  id bigint generated always as identity primary key,
  event_id uuid not null references public.build_events(id),
  actor uuid references auth.users(id) on delete set null,
  action text not null check (action in ('INSERT','UPDATE','CANCEL')),
  reason text not null,
  before_row jsonb,
  after_row jsonb not null,
  created_at timestamptz not null default now()
);
create index build_event_audit_event_idx on public.build_event_audit(event_id, created_at desc);
create index build_event_audit_actor_idx on public.build_event_audit(actor);
alter table public.build_event_audit enable row level security;
revoke all on public.build_event_audit from public, anon, authenticated;
grant select on public.build_event_audit to authenticated;
create policy "Admins read event history" on public.build_event_audit for select to authenticated using ((select public.is_admin()));
create function private.audit_build_event() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.build_event_audit(event_id,actor,action,reason,before_row,after_row)
  values(new.id,auth.uid(),case when tg_op = 'INSERT' then 'INSERT'
    when old.cancelled_at is null and new.cancelled_at is not null then 'CANCEL' else 'UPDATE' end,
    coalesce(nullif(current_setting('app.build_event_reason', true),''),'Tạo sự kiện'),
    case when tg_op = 'UPDATE' then to_jsonb(old) else null end,to_jsonb(new));
  return new;
end $$;
revoke all on function private.audit_build_event() from public, anon, authenticated;
-- AFTER INSERT is required so the audit foreign key can see the new event.
create function private.touch_build_event() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
revoke all on function private.touch_build_event() from public, anon, authenticated;
create trigger touch_build_event before update on public.build_events for each row execute function private.touch_build_event();
create trigger audit_build_event after insert or update on public.build_events for each row execute function private.audit_build_event();

create function public.update_build_event(p_id uuid,p_updated_at timestamptz,p_title text,p_rules text,
  p_starts_at timestamptz,p_ends_at timestamptz,p_cancel boolean,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare prior public.build_events%rowtype;
begin
  if not public.is_admin() then raise exception 'Bạn chưa có quyền quản lý sự kiện' using errcode='42501'; end if;
  if p_cancel is null or char_length(trim(coalesce(p_reason,''))) not between 3 and 500 then
    raise exception 'Nhập lý do thay đổi từ 3 đến 500 ký tự'; end if;
  select * into prior from public.build_events where id=p_id for update;
  if not found or prior.updated_at is distinct from p_updated_at then raise exception 'Sự kiện đã thay đổi. Hãy tải lại.'; end if;
  if prior.cancelled_at is not null then raise exception 'Sự kiện đã hủy, không thể sửa'; end if;
  if not p_cancel and (p_ends_at is null or p_starts_at is null or p_ends_at <= p_starts_at or p_ends_at <= now()) then
    raise exception 'Hạn nộp phải trong tương lai và sau giờ mở'; end if;
  perform set_config('app.build_event_reason',trim(p_reason),true);
  update public.build_events set title=trim(p_title),rules=trim(p_rules),starts_at=p_starts_at,ends_at=p_ends_at,
    cancelled_at=case when p_cancel then now() else null end where id=p_id;
end $$;
revoke all on function public.update_build_event(uuid,timestamptz,text,text,timestamptz,timestamptz,boolean,text) from public, anon, authenticated;
grant execute on function public.update_build_event(uuid,timestamptz,text,text,timestamptz,timestamptz,boolean,text) to authenticated;

-- Store the exact version read, so a later reply/status change becomes unread again.
create table public.notification_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null check (char_length(item_id) <= 80),
  version text not null check (char_length(version) <= 200),
  read_at timestamptz not null default now(),
  primary key(user_id,item_id)
);
alter table public.notification_reads enable row level security;
revoke all on public.notification_reads from public, anon, authenticated;
grant select on public.notification_reads to authenticated;
create policy "Read own notification state" on public.notification_reads for select to authenticated using (user_id=(select auth.uid()));
create function public.mark_notification_reads(p_items jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid(); item jsonb; expected text; current_version timestamptz;
begin
  if caller is null then raise exception 'Cần đăng nhập' using errcode='42501'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items)>100 then raise exception 'Danh sách không hợp lệ'; end if;
  for item in select value from jsonb_array_elements(p_items) loop
    expected := null;
    if left(item->>'item_id',6)='build:' then
      select updated_at into current_version from public.build_submissions
        where id=substring(item->>'item_id' from 7)::uuid and user_id=caller and status in ('needs_info','graded');
      if found and (item->>'version')::timestamptz=current_version then expected := item->>'version'; end if;
    else
      select t.status || ':' || coalesce((select r.id::text from public.ticket_replies r
        where r.ticket_id=t.id and r.is_admin order by r.created_at desc,r.id desc limit 1),
        case when nullif(t.admin_reply,'') is not null then 'true' else 'false' end)
      into expected from public.tickets t where t.id=(item->>'item_id')::uuid and t.user_id=caller;
    end if;
    if expected is not null and expected=item->>'version' then
      insert into public.notification_reads(user_id,item_id,version) values(caller,item->>'item_id',expected)
      on conflict(user_id,item_id) do update set version=excluded.version,read_at=now();
    end if;
  end loop;
end $$;
revoke all on function public.mark_notification_reads(jsonb) from public, anon, authenticated;
grant execute on function public.mark_notification_reads(jsonb) to authenticated;

create function private.guard_build_submission() returns trigger
language plpgsql security definer set search_path = '' as $$
declare caller uuid := auth.uid();
begin
  if public.is_admin() then return new; end if;
  if caller is null or caller is distinct from new.user_id or not public.is_active_player() then
    raise exception 'Tài khoản chưa được phép gửi bài' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(caller::text, 7342));
  if new.event_id is not null then
    perform 1 from public.build_events where id=new.event_id and cancelled_at is null for share;
    if not found then raise exception 'Sự kiện đã hủy hoặc không tồn tại'; end if;
  end if;
  if tg_op='INSERT' then
    if (select count(*) from public.build_submissions where user_id=caller and created_at>now()-interval '24 hours')>=5 then
      raise exception 'Bạn đã gửi đủ 5 công trình trong 24 giờ'; end if;
    if (select count(*) from public.build_submissions where user_id=caller and status in ('pending','needs_info'))>=10 then
      raise exception 'Bạn đang có 10 công trình chờ xử lý'; end if;
    if exists(select 1 from public.build_submissions where user_id=caller and created_at>now()-interval '30 seconds') then
      raise exception 'Chờ 30 giây trước khi gửi công trình tiếp theo'; end if;
  elsif old.updated_at>now()-interval '30 seconds' then
    raise exception 'Chờ 30 giây trước khi gửi bổ sung';
  end if;
  return new;
end $$;
revoke all on function private.guard_build_submission() from public,anon,authenticated;
create trigger guard_build_submission before insert or update on public.build_submissions
  for each row execute function private.guard_build_submission();

create function private.guard_gallery_image() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then raise exception 'Ảnh không thuộc tài khoản của bạn'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,7343));
  if (storage.foldername(new.image_path))[1] is distinct from auth.uid()::text
    or not exists(select 1 from storage.objects where bucket_id='gallery' and name=new.image_path) then
    raise exception 'Không tìm thấy ảnh đã tải lên của bạn'; end if;
  return new;
end $$;
revoke all on function private.guard_gallery_image() from public,anon,authenticated;
create trigger a_guard_gallery_image before insert on public.gallery_posts for each row execute function private.guard_gallery_image();

create or replace function public.build_event_results(p_event_id uuid)
returns table(player_name text,project_name text,points numeric)
language sql stable security definer set search_path='' as $$
  select score.player_name,score.project_name,score.points from public.build_submissions entry
  join public.build_events event on event.id=entry.event_id
  join public.build_scores score on score.id=entry.score_id
  where event.id=p_event_id and event.ends_at<=now() and event.cancelled_at is null and entry.status='graded'
  order by score.points desc,score.created_at,score.id limit 100
$$;

-- Prepare restricted download access. Activate the private bucket only after
-- compatible frontend code has reached GitHub Pages (private-gallery.sql).
drop policy "Gallery images are public" on storage.objects;
create policy "Read visible gallery and announcement images" on storage.objects for select to anon,authenticated using (
  bucket_id='gallery' and (
    (storage.foldername(name))[1]=(select auth.uid())::text or (select public.is_admin())
    or exists(select 1 from public.gallery_posts p where p.image_path=objects.name and not p.hidden)
    or exists(select 1 from public.announcements a where a.cover_url=
      'https://rytcmsndgwyeoqikesgz.supabase.co/storage/v1/object/public/gallery/' || objects.name)
  )
);

commit;
