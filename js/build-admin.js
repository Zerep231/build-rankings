import { TYPES } from "../data/scoring.js";
import { $, escapeHTML, formatDateTime, friendlyError, isMissingTable } from "./lib.js";
import { BUILD_IMAGE_BUCKET, BUILD_SETUP } from "./build-submissions.js";
import { namesFor } from "./profiles.js";

const message = (error) => isMissingTable(error) ? BUILD_SETUP : friendlyError(error);
const select = "id,title,description,player_name,image_path,updated_at,build_events(title,category)";

export function initBuildAdmin(client, currentAdmin, prepareScore) {
  const queue = $("buildQueue");
  const status = $("buildQueueStatus");
  let entries = [];
  let generation = 0;
  let events = [];
  let editing = null;
  const resetEvent = () => {
    editing = null;
    $("buildEventForm").reset();
    $("buildEventReason").value = "";
    $("buildEventCategory").disabled = false;
    $("buildEventSave").textContent = "Đăng sự kiện";
    $("buildEventCancelEdit").classList.add("hide");
  };
  async function loadEvents() {
    const userId = currentAdmin()?.id;
    const request = generation;
    if (!userId) return;
    const { data, error } = await client.from("build_events").select("*").order("starts_at", { ascending: false }).limit(100);
    if (request !== generation || currentAdmin()?.id !== userId) return;
    if (error) { $("buildEventStatus").textContent = message(error); return; }
    events = data;
    $("buildEventRows").innerHTML = data.map((row) => `<article class="panel panel-tight">
      <h3>${escapeHTML(row.title)}</h3>
      <p>${row.cancelled_at ? "Đã hủy" : "Hạn nộp: " + escapeHTML(formatDateTime(row.ends_at))}</p>
      <div class="filters">
        ${row.cancelled_at ? "" : `<button class="btn" type="button" data-edit-build-event="${escapeHTML(row.id)}">Sửa / gia hạn</button>
        <button class="btn btn-danger" type="button" data-cancel-build-event="${escapeHTML(row.id)}">Hủy sự kiện</button>`}
        <button class="btn" type="button" data-history-build-event="${escapeHTML(row.id)}">Lịch sử</button>
      </div><div class="ticket-body" data-event-history role="status"></div>
    </article>`).join("") || '<p class="muted">Chưa có sự kiện xây dựng.</p>';
  }

  async function refresh() {
    const request = ++generation;
    const userId = currentAdmin()?.id;
    queue.replaceChildren();
    entries = [];
    status.textContent = "";
    if (!userId) return;
    await loadEvents();
    if (request !== generation || currentAdmin()?.id !== userId) return;
    status.textContent = "Đang tải hàng chờ…";
    const { data, error } = await client.from("build_submissions").select(select)
      .eq("status", "pending").order("updated_at").limit(100);
    if (request !== generation || currentAdmin()?.id !== userId) return;
    if (error) { status.textContent = message(error); return; }
    status.textContent = data.length ? "" : "Chưa có công trình chờ chấm.";
    entries = data;
    queue.innerHTML = entries.map((row) => `<article class="panel panel-tight" data-build-row="${escapeHTML(row.id)}">
      <h3>${escapeHTML(row.title)}</h3>
      <p class="muted">${escapeHTML(row.player_name)} · ${escapeHTML(formatDateTime(row.updated_at))}
        ${row.build_events ? ` · ${escapeHTML(row.build_events.title)}` : ""}</p>
      <p class="ticket-body">${escapeHTML(row.description)}</p>
      <div class="filters">
        <button class="btn btn-small" type="button" data-build-action="image">Xem ảnh</button>
        <button class="btn btn-small btn-primary" type="button" data-build-action="score">Mở phiếu chấm</button>
      </div>
      <form data-build-feedback>
        <div class="field"><label for="feedback-${escapeHTML(row.id)}">Nội dung cần bổ sung</label>
        <textarea id="feedback-${escapeHTML(row.id)}" rows="2" maxlength="2000" required></textarea></div>
        <button class="btn btn-small" type="submit">Yêu cầu bổ sung</button>
        <p class="form-status" role="status"></p>
      </form>
    </article>`).join("");
  }

  $("reloadBuildQueue").addEventListener("click", refresh);
  queue.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-build-action]");
    const userId = currentAdmin()?.id;
    if (!button || !userId) return;
    const article = button.closest("[data-build-row]");
    const row = entries.find((entry) => entry.id === article.dataset.buildRow);
    if (!row) return;
    if (button.dataset.buildAction === "score") { prepareScore(row); return; }
    button.disabled = true;
    const { data, error } = await client.storage.from(BUILD_IMAGE_BUCKET).createSignedUrl(row.image_path, 60);
    if (!article.isConnected || currentAdmin()?.id !== userId) return;
    button.disabled = false;
    const target = article.querySelector("[role=status]");
    if (error) { target.textContent = message(error); return; }
    const image = document.createElement("img");
    image.alt = `Ảnh công trình ${row.title}`;
    image.src = data.signedUrl;
    article.querySelector("img")?.remove();
    article.querySelector("form").before(image);
  });
  queue.addEventListener("submit", async (event) => {
    if (!event.target.matches("[data-build-feedback]")) return;
    event.preventDefault();
    if (!currentAdmin()) return;
    const form = event.target;
    const row = entries.find((entry) => entry.id === form.closest("[data-build-row]").dataset.buildRow);
    const feedback = form.querySelector("textarea").value.trim();
    if (!row || !feedback) return;
    const button = form.querySelector("button");
    if (button.disabled) return;
    button.disabled = true;
    const { error } = await client.rpc("request_build_submission_info", {
      p_id: row.id, p_feedback: feedback, p_updated_at: row.updated_at,
    });
    button.disabled = false;
    if (error) { form.querySelector("[role=status]").textContent = message(error); return; }
    await refresh();
  });

  const form = $("buildEventForm");
  $("buildEventCancelEdit").addEventListener("click", resetEvent);
  $("reloadBuildEvents").addEventListener("click", loadEvents);
  $("buildEventRows").addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button || !currentAdmin()) return;
    const id = button.dataset.editBuildEvent || button.dataset.cancelBuildEvent || button.dataset.historyBuildEvent;
    const row = events.find((item) => item.id === id);
    if (!row) return;
    if (button.dataset.historyBuildEvent) {
      const owner = currentAdmin().id;
      const { data, error } = await client.from("build_event_audit").select("actor,action,reason,created_at")
        .eq("event_id", id).order("created_at", { ascending: false }).limit(30);
      const nameOf = await namesFor(client, (data || []).map((entry) => entry.actor));
      if (currentAdmin()?.id !== owner || !button.isConnected) return;
      button.closest("article").querySelector("[data-event-history]").textContent = error ? message(error)
        : data.map((entry) => `${formatDateTime(entry.created_at)} · ${entry.actor ? nameOf(entry.actor) : "Tài khoản đã xóa"} · ${{ INSERT: "Tạo", UPDATE: "Sửa", CANCEL: "Hủy" }[entry.action] || entry.action} · ${entry.reason}`).join("\n") || "Chưa có lịch sử.";
      return;
    }
    if (button.dataset.editBuildEvent) {
      editing = row;
      $("buildEventTitle").value = row.title;
      $("buildEventRules").value = row.rules;
      $("buildEventCategory").value = row.category;
      $("buildEventCategory").disabled = true;
      for (const [id, value] of [["buildEventStart", row.starts_at], ["buildEventEnd", row.ends_at]]) {
        $(id).value = new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16);
      }
      $("buildEventSave").textContent = "Lưu thay đổi";
      $("buildEventCancelEdit").classList.remove("hide");
      $("buildEventTitle").focus();
      return;
    }
    const reason = $("buildEventReason").value.trim();
    if (reason.length < 3) { $("buildEventStatus").textContent = "Nhập lý do hủy ít nhất 3 ký tự."; $("buildEventReason").focus(); return; }
    if (!confirm(`Hủy sự kiện “${row.title}”? Bài đã nộp và điểm được giữ lại.`)) return;
    button.disabled = true;
    const { error } = await client.rpc("update_build_event", {
      p_id: row.id, p_updated_at: row.updated_at, p_title: row.title, p_rules: row.rules,
      p_starts_at: row.starts_at, p_ends_at: row.ends_at, p_cancel: true, p_reason: reason,
    });
    button.disabled = false;
    $("buildEventStatus").textContent = error ? message(error) : "Đã hủy sự kiện.";
    if (!error) { resetEvent(); await loadEvents(); }
  });
  $("buildEventCategory").innerHTML = Object.entries(TYPES).map(([key, type]) =>
    `<option value="${key}">${escapeHTML(type.name)}</option>`).join("");
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!currentAdmin()) return;
    const output = $("buildEventStatus");
    const title = $("buildEventTitle").value.trim();
    const rules = $("buildEventRules").value.trim();
    const starts = new Date(`${$("buildEventStart").value}:00+07:00`);
    const ends = new Date(`${$("buildEventEnd").value}:00+07:00`);
    if (!title || !rules || !(ends > starts) || !(ends > new Date())) {
      output.textContent = "Nhập chủ đề, thể lệ và hạn nộp trong tương lai sau giờ mở.";
      return;
    }
    const button = $("buildEventSave");
    if (button.disabled) return;
    button.disabled = true;
    const reason = $("buildEventReason").value.trim();
    if (editing && reason.length < 3) { button.disabled = false; output.textContent = "Nhập lý do thay đổi ít nhất 3 ký tự."; $("buildEventReason").focus(); return; }
    const { error } = editing ? await client.rpc("update_build_event", {
      p_id: editing.id, p_updated_at: editing.updated_at, p_title: title, p_rules: rules,
      p_starts_at: starts.toISOString(), p_ends_at: ends.toISOString(), p_cancel: false, p_reason: reason,
    }) : await client.from("build_events").insert({
      title, rules, category: $("buildEventCategory").value,
      starts_at: starts.toISOString(), ends_at: ends.toISOString(),
    });
    button.disabled = false;
    output.textContent = error ? message(error) : "Đã lưu sự kiện xây dựng.";
    if (!error) { resetEvent(); await loadEvents(); }
  });

  return {
    refresh,
    clear() {
      generation++;
      entries = [];
      events = [];
      editing = null;
      $("buildEventRows").replaceChildren();
      queue.replaceChildren();
      status.textContent = "";
      resetEvent();
      $("buildEventStatus").textContent = "";
    },
  };
}
