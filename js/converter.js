const form = document.getElementById("convertForm");
const input = document.getElementById("schemFile");
const button = document.getElementById("convertButton");
const download = document.getElementById("downloadLitematic");
const status = document.getElementById("convertStatus");
const maxSize = 10 * 1024 * 1024;
let downloadUrl;

function clearDownload() {
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = undefined;
  download.removeAttribute("href");
  download.classList.add("hide");
}

async function convert(file) {
  const data = await file.arrayBuffer();
  const worker = new Worker(new URL("./converter-worker.js", import.meta.url), { type: "module" });
  let timeout;
  try {
    return await new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error("Chuyển đổi quá lâu. Hãy thử tệp nhỏ hơn.")), 30000);
      worker.addEventListener("error", () => reject(new Error("Không tải được bộ chuyển đổi. Hãy tải lại trang.")), { once: true });
      worker.addEventListener("message", ({ data: result }) => {
        if (result.ready) worker.postMessage(data, [data]);
        else if (result.error) reject(new Error("Không đọc được tệp .schem hoặc công trình vượt giới hạn xử lý."));
        else resolve(result.bytes);
      });
    });
  } finally {
    clearTimeout(timeout);
    worker.terminate();
  }
}

input.addEventListener("change", () => {
  clearDownload();
  status.textContent = "";
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  clearDownload();
  const file = input.files[0];
  if (!file || !/\.schem$/i.test(file.name)) {
    status.textContent = "Hãy chọn một tệp .schem.";
    return;
  }
  if (!file.size || file.size > maxSize) {
    status.textContent = "Tệp phải có nội dung và không vượt quá 10 MB.";
    return;
  }

  input.disabled = button.disabled = true;
  status.textContent = "Đang chuyển đổi…";
  try {
    const bytes = await convert(file);
    downloadUrl = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
    download.href = downloadUrl;
    download.download = file.name.replace(/\.schem$/i, ".litematic");
    download.classList.remove("hide");
    status.textContent = "Đã chuyển đổi. Bạn có thể tải tệp .litematic.";
  } catch (error) {
    status.textContent = error.message || "Không chuyển đổi được tệp.";
  } finally {
    input.disabled = button.disabled = false;
  }
});
