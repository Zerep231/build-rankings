import { BUILD_STATUS } from "./build-submissions.js";
import { account } from "./account.js";
import { $, closeDialog, escapeHTML, isMissingTable, openDialog } from "./lib.js";
import { initTicketThreads, threadHTML } from "./ticket-thread.js";

const STATUS = {
  in_progress: "Đang xử lý",
  done: "Đã xong",
  rejected: "Không thực hiện",
};

async function recentUpdates(client, userId) {
  const { data: tickets, error } = await client.from("tickets")
    .select("id,title,status,admin_reply,created_at,updated_at").eq("user_id", userId)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50);
  if (error) throw error;
  if (!tickets.length) return [];

  const replies = await client.from("ticket_replies")
    .select("id,ticket_id,created_at").in("ticket_id", tickets.map((ticket) => ticket.id))
    .eq("is_admin", true).order("created_at", { ascending: false })
    .order("id", { ascending: false }).limit(100);
  if (replies.error && !isMissingTable(replies.error)) throw replies.error;
  const latest = new Map();
  for (const reply of replies.data || []) {
    if (!latest.has(reply.ticket_id)) latest.set(reply.ticket_id, reply);
  }

  return tickets.flatMap((ticket) => {
    const reply = latest.get(ticket.id);
    const hasReply = Boolean(reply || ticket.admin_reply);
    const status = STATUS[ticket.status];
    if (!hasReply && !status) return [];
    return [{
      id: ticket.id,
      title: ticket.title,
      legacyReply: ticket.admin_reply,
      message: [hasReply && "Admin đã phản hồi", status && `Trạng thái: ${status}`].filter(Boolean).join(" · "),
      date: [reply?.created_at, ticket.updated_at, ticket.created_at].filter(Boolean).sort().at(-1),
      version: `${ticket.status}:${reply?.id ?? (hasReply ? "true" : "false")}`,
    }];
  }).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
}

async function recentBuildUpdates(client, userId) {
  const { data, error } = await client.from("build_submissions")
    .select("id,title,status,updated_at").eq("user_id", userId)
    .in("status", ["needs_info", "graded"]).order("updated_at", { ascending: false }).limit(50);
  if (error) { if (isMissingTable(error)) return []; throw error; }
  return data.map((row) => ({
    id: `build:${row.id}`, buildId: row.id, title: row.title, message: BUILD_STATUS[row.status],
    date: row.updated_at, version: row.updated_at,
  }));
}

export function initNotifications(client) {
  const button = $("notificationButton");
  const count = $("notificationCount");
  const dialog = $("notificationDialog");
  const status = $("notificationStatus");
  const list = $("notificationList");
  const readAll = $("notificationReadAll");
  let userId = null;
  let generation = 0;
  let pending = false;
  let updates = [];
  let seen = new Map();

  const storageKey = () => `equal-survival-notifications:${userId}`;
  const unread = (item) => seen.get(item.id) !== item.version;

  function readSeen() {
    try { return new Map(JSON.parse(localStorage.getItem(storageKey()) || "[]")); }
    catch { return new Map(); }
  }

  function paintUnread() {
    const total = updates.filter(unread).length;
    count.textContent = total;
    count.classList.toggle("hide", total === 0);
    button.setAttribute("aria-label", total ? `Thông báo, ${total} chưa đọc` : "Thông báo");
    readAll.classList.toggle("hide", total === 0);
    for (const [index, item] of updates.entries()) {
      const label = list.children[index]?.querySelector("[data-unread]");
      label?.classList.toggle("hide", !unread(item));
    }
  }

  async function markRead(items) {
    const owner = userId;
    if (!owner || !items.length) return;
    const selected = items.map(({ id, version }) => ({ id, version }));
    const snapshot = selected.map(({ id, version }) => ({ item_id: id, version }));
    try {
      const { error } = await client.rpc("mark_notification_reads", { p_items: snapshot });
      if (owner !== userId) return;
      if (error) throw error;
    } catch {
      if (owner === userId) status.textContent = "Chưa đồng bộ được trạng thái đã đọc. Hãy thử lại.";
      return;
    }
    if (owner !== userId) return;
    for (const item of selected) seen.set(item.id, item.version);
    const current = updates.filter((item) => !unread(item)).map((item) => [item.id, item.version]);
    try { localStorage.setItem(storageKey(), JSON.stringify(current)); }
    catch { /* Keep read state in this tab if browser storage is unavailable. */ }
    paintUnread();
  }

  async function refresh() {
    if (!userId || pending) return;
    const request = generation;
    pending = true;
    try {
      const [tickets, builds, reads] = await Promise.all([
        recentUpdates(client, userId), recentBuildUpdates(client, userId),
        client.from("notification_reads").select("item_id,version").eq("user_id", userId).order("read_at", { ascending: false }).limit(1000),
      ]);
      if (reads.error) throw reads.error;
      const next = [...tickets, ...builds].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
      if (request !== generation) return;
      seen = new Map((reads.data || []).map((row) => [row.item_id, row.version]));
      const changed = JSON.stringify(updates) !== JSON.stringify(next);
      updates = next;
      if (changed) {
        list.innerHTML = updates.map((item) => `<li><article>
          <span class="label label-new" data-unread>Mới</span>
          <h3>${escapeHTML(item.title)}</h3><p>${escapeHTML(item.message)}</p>
          ${item.legacyReply ? `<p class="ticket-body" data-legacy-reply>${escapeHTML(item.legacyReply)}</p>` : ""}
          ${item.buildId ? `<button class="btn btn-small" type="button" data-notification-build="${escapeHTML(item.buildId)}">Xem bài nộp</button>` : threadHTML(item.id)}
        </article></li>`).join("");
      }
      status.textContent = updates.length ? "" : "Chưa có thông báo nào.";
      paintUnread();
    } catch {
      if (request === generation) status.textContent = "Chưa tải được thông báo. Bạn có thể đóng và mở lại để thử.";
    } finally {
      if (request === generation) pending = false;
    }
  }

  initTicketThreads(list, client, () => account.canPost ? account.user : null);
  list.addEventListener("toggle", (event) => {
    const thread = event.target;
    if (!thread.matches?.("[data-thread]") || !thread.open) return;
    const item = updates.find(({ id }) => String(id) === thread.dataset.thread);
    if (item) markRead([item]);
  }, true);
  list.addEventListener("click", (event) => {
    const id = event.target.closest("[data-notification-build]")?.dataset.notificationBuild;
    if (!id) return;
    const item = updates.find((row) => row.buildId === id);
    if (!item) return;
    markRead([item]);
    closeDialog(dialog.id);
    window.dispatchEvent(new CustomEvent("open-build-submission", { detail: id }));
  });
  button.addEventListener("click", () => { openDialog(dialog.id); refresh(); });
  readAll.addEventListener("click", () => markRead(updates));
  account.onSessionChange((user) => {
    generation++;
    pending = false;
    userId = user?.id ?? null;
    updates = [];
    seen = userId ? readSeen() : new Map();
    list.replaceChildren();
    status.textContent = "Đang tải thông báo…";
    closeDialog(dialog.id);
    button.classList.toggle("hide", !userId);
    paintUnread();
    // Supabase auth callbacks must return before issuing another SDK request.
    setTimeout(refresh, 0);
  });
  window.addEventListener("storage", (event) => {
    if (!userId || event.key !== storageKey()) return;
    refresh();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  setInterval(() => {
    if (!document.hidden) refresh();
  }, 60000);
}
