import { TYPES } from "../data/scoring.js";
import { $, compressImage, escapeHTML, formatBP, formatDateTime, friendlyError, isMissingTable, openDialog, closeDialog } from "./lib.js";
import { account } from "./account.js";
import { GAME_NAME } from "./identity.js";

export const BUILD_IMAGE_BUCKET = "build-submissions";
export const BUILD_STATUS = { pending: "Chờ chấm", needs_info: "Cần bổ sung", graded: "Đã chấm" };
export const BUILD_SETUP = "Tính năng chưa được kích hoạt trên máy chủ dữ liệu.";

const eventFields = "id,title,rules,category,starts_at,ends_at,cancelled_at";
const submissionFields = "id,event_id,player_name,title,description,image_path,status,feedback,score_id,updated_at";
const eventOpen = (event) => !event.cancelled_at && Date.parse(event.starts_at) <= Date.now() && Date.now() < Date.parse(event.ends_at);
const message = (error) => isMissingTable(error) ? BUILD_SETUP : friendlyError(error);

export function initBuildSubmissions(client) {
  const eventsRoot = $("buildEvents");
  const itemsRoot = $("myBuilds");
  const form = $("buildSubmitForm");
  const status = $("buildSubmitStatus");
  const fileInput = $("buildSubmitImage");
  const submit = $("buildSubmitSave");
  let events = [];
  let submissions = [];
  let draft = null;
  let mineRequest = 0;

  async function loadEvents() {
    if (!client) { eventsRoot.textContent = BUILD_SETUP; return; }
    const { data, error } = await client.from("build_events").select(eventFields)
      .order("starts_at", { ascending: false }).limit(30);
    if (error) { eventsRoot.textContent = message(error); return; }
    events = data;
    eventsRoot.innerHTML = events.map((event) => {
      const ended = Date.parse(event.ends_at) <= Date.now();
      return `<article class="panel"><h3>${escapeHTML(event.title)}</h3>
        <p class="muted">${event.cancelled_at ? "Đã hủy" : eventOpen(event) ? "Đang nhận bài" : ended ? "Đã hết hạn" : "Sắp mở"}
        · ${escapeHTML(TYPES[event.category]?.name)} · Hạn nộp ${escapeHTML(formatDateTime(event.ends_at))}</p>
        <p class="ticket-body">${escapeHTML(event.rules)}</p>
        ${eventOpen(event) ? `<button class="btn btn-primary" type="button" data-build-enter="${escapeHTML(event.id)}">Gửi bài</button>` : ""}
        ${ended && !event.cancelled_at ? `<details data-build-results="${escapeHTML(event.id)}"><summary>Kết quả</summary><div role="status"></div></details>` : ""}
      </article>`;
    }).join("") || '<p class="muted">Chưa có sự kiện xây dựng.</p>';
  }

  async function showMine(highlight) {
    if (!account.signedIn) { account.require("Đăng nhập để xem bài nộp của bạn."); return; }
    const userId = account.user.id;
    const request = ++mineRequest;
    itemsRoot.textContent = "Đang tải bài nộp…";
    openDialog("myBuildsDialog");
    if (!client) { itemsRoot.textContent = BUILD_SETUP; return; }
    const { data, error } = await client.from("build_submissions")
      .select(`${submissionFields},build_scores(points,note)`).eq("user_id", userId)
      .order("updated_at", { ascending: false }).limit(50);
    if (request !== mineRequest || account.user?.id !== userId) return;
    if (error) { itemsRoot.textContent = message(error); return; }
    submissions = data;
    const ordered = highlight ? [...data.filter((row) => row.id === highlight), ...data.filter((row) => row.id !== highlight)] : data;
    itemsRoot.innerHTML = ordered.map((row) => `<article class="panel panel-tight">
      <h3>${escapeHTML(row.title)}</h3><p>${escapeHTML(BUILD_STATUS[row.status])}
      ${row.build_scores ? ` · <strong>${formatBP(row.build_scores.points)} BP</strong>` : ""}</p>
      ${row.feedback || row.build_scores?.note ? `<p class="ticket-body">${escapeHTML(row.feedback || row.build_scores.note)}</p>` : ""}
      ${row.status === "needs_info" ? `<button class="btn" type="button" data-build-revise="${escapeHTML(row.id)}">Bổ sung bài</button>` : ""}
      </article>`).join("") || '<p class="muted">Bạn chưa gửi công trình nào.</p>';
  }

  function start(event, row) {
    if (!account.require("Đăng nhập để gửi công trình.")) return;
    const player = row?.player_name || account.profile.username;
    draft = { id: row?.id || crypto.randomUUID(), eventId: row?.event_id || event?.id || null, image: row?.image_path };
    form.reset();
    $("buildSubmitTitle").textContent = row ? "Bổ sung công trình" : "Gửi công trình";
    $("buildSubmitEvent").textContent = event?.title || "";
    $("buildSubmitEvent").classList.toggle("hide", !event);
    $("buildSubmitPlayer").value = player;
    $("buildSubmitName").value = row?.title || "";
    $("buildSubmitDescription").value = row?.description || "";
    fileInput.required = !row;
    status.textContent = row?.feedback || "";
    closeDialog("myBuildsDialog");
    openDialog("buildSubmitDialog");
  }

  $("openBuildSubmission").addEventListener("click", () => start());
  $("openMyBuilds").addEventListener("click", () => showMine());
  window.addEventListener("open-build-submission", (event) => showMine(event.detail));
  eventsRoot.addEventListener("click", (event) => {
    const id = event.target.closest("[data-build-enter]")?.dataset.buildEnter;
    const selected = events.find((item) => item.id === id && eventOpen(item));
    if (selected) start(selected);
  });
  eventsRoot.addEventListener("toggle", async (event) => {
    const details = event.target;
    if (!details.matches?.("[data-build-results]") || !details.open) return;
    const target = details.querySelector("div");
    target.textContent = "Đang tải kết quả…";
    const { data, error } = await client.rpc("build_event_results", { p_event_id: details.dataset.buildResults });
    if (error) { target.textContent = message(error); return; }
    target.innerHTML = data.length ? `<ol>${data.map((row) =>
      `<li><strong>${escapeHTML(row.project_name)}</strong> · ${escapeHTML(row.player_name)} · ${formatBP(row.points)} BP</li>`
    ).join("")}</ol>` : "Chưa có bài được chấm.";
  }, true);
  itemsRoot.addEventListener("click", (event) => {
    const id = event.target.closest("[data-build-revise]")?.dataset.buildRevise;
    const row = submissions.find((item) => item.id === id && item.status === "needs_info");
    if (row) start(events.find((item) => item.id === row.event_id), row);
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled || !draft || !account.canPost || !client) return;
    const current = draft;
    const userId = account.user.id;
    const player = $("buildSubmitPlayer").value.trim();
    const title = $("buildSubmitName").value.trim();
    const description = $("buildSubmitDescription").value.trim();
    const file = fileInput.files[0];
    if (!GAME_NAME.test(player)) { status.textContent = "Nhập đúng tên nhân vật Minecraft."; return; }
    if (!title) { status.textContent = "Nhập tên công trình."; return; }
    if (file && (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 15 * 1024 * 1024)) {
      status.textContent = "Chọn ảnh JPG, PNG hoặc WebP tối đa 15 MB.";
      return;
    }
    submit.disabled = true;
    status.textContent = "Đang gửi bài…";
    const bucket = client.storage.from(BUILD_IMAGE_BUCKET);
    let uploadedPath;
    try {
      if (file) {
        // Only clean this user's unreferenced uploads older than 24 hours.
        const unused = await client.rpc("unused_build_images");
        if (account.user?.id !== userId || draft !== current) return;
        if (!unused.error && unused.data?.length) await bucket.remove(unused.data.map((row) => row.name));
        const blob = await compressImage(file);
        if (blob.size > 2 * 1024 * 1024) throw new Error("Ảnh sau khi nén vẫn trên 2 MB.");
        if (account.user?.id !== userId || draft !== current) return;
        const path = `${userId}/${current.id}/${crypto.randomUUID()}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
        const upload = await bucket.upload(path, blob, { contentType: blob.type, upsert: false });
        if (upload.error) throw upload.error;
        uploadedPath = path;
      }
      if (account.user?.id !== userId || draft !== current) return;
      const { error } = await client.rpc("save_build_submission", {
        p_id: current.id, p_event_id: current.eventId, p_player_name: player,
        p_title: title, p_description: description, p_image_path: uploadedPath || current.image,
      });
      if (error) {
        if (uploadedPath && error.code && account.user?.id === userId) await bucket.remove([uploadedPath]).catch(() => {});
        throw error;
      }
      if (account.user?.id !== userId || draft !== current) return;
      draft = null;
      closeDialog("buildSubmitDialog");
      await showMine(current.id);
    } catch (error) {
      if (draft === current) status.textContent = message(error);
    } finally {
      submit.disabled = false;
    }
  });

  account.onSessionChange(() => {
    mineRequest++;
    submissions = [];
    draft = null;
    itemsRoot.replaceChildren();
    closeDialog("myBuildsDialog");
    closeDialog("buildSubmitDialog");
  });
  window.addEventListener("hashchange", () => { if (location.hash === "#news") loadEvents(); });
  loadEvents();
}
