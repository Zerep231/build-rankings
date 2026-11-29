import { TYPES } from "../data/scoring.js";
import { $, escapeHTML, formatDateTime, friendlyError, isMissingTable } from "./lib.js";
import { BUILD_IMAGE_BUCKET, BUILD_SETUP } from "./build-submissions.js";

const message = (error) => isMissingTable(error) ? BUILD_SETUP : friendlyError(error);
const select = "id,title,description,player_name,image_path,updated_at,build_events(title,category)";

export function initBuildAdmin(client, currentAdmin, prepareScore) {
  const queue = $("buildQueue");
  const status = $("buildQueueStatus");
  let entries = [];
  let generation = 0;

  async function refresh() {
    const request = ++generation;
    const userId = currentAdmin()?.id;
    queue.replaceChildren();
    entries = [];
    status.textContent = "";
    if (!userId) return;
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
    const button = form.querySelector("button");
    if (button.disabled) return;
    button.disabled = true;
    const { error } = await client.from("build_events").insert({
      title, rules, category: $("buildEventCategory").value,
      starts_at: starts.toISOString(), ends_at: ends.toISOString(),
    });
    button.disabled = false;
    output.textContent = error ? message(error) : "Đã đăng sự kiện xây dựng.";
    if (!error) form.reset();
  });

  return {
    refresh,
    clear() {
      generation++;
      entries = [];
      queue.replaceChildren();
      status.textContent = "";
      form.reset();
      $("buildEventStatus").textContent = "";
    },
  };
}
