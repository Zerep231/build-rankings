import { availableNumber, materialName, materialsCSV, packing, planTotals, readPlans, writePlan } from "./materials.js";

const $ = id => document.getElementById(id);
const form = $("convertForm"), input = $("schemFile"), button = $("convertButton");
const download = $("downloadLitematic"), status = $("convertStatus"), rows = $("materialRows");
const number = n => n.toLocaleString("vi-VN");
const escape = value => String(value).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const storage = { getItem:key=>localStorage.getItem(key), setItem:(key,value)=>localStorage.setItem(key,value) };
let current = null, downloadUrl, abortCurrent;
let shown = 100;

function clearDownload() {
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = undefined;
  download.removeAttribute("href");
  download.classList.add("hide");
}

function savedChoices() {
  const plans = readPlans(storage);
  $("savedPlans").innerHTML = `<option value="">${plans.length ? "Chọn công trình đã lưu" : "Chưa có tiến độ được lưu"}</option>`
    + plans.map(plan=>`<option value="${plan.id}">${escape(plan.name)}</option>`).join("");
  $("savedPlans").value = current?.id || "";
}

function save() {
  if (!current) return;
  try {
    writePlan(storage, { ...current, updatedAt:Date.now() });
    $("materialSaveStatus").textContent = "Đã lưu tiến độ trên trình duyệt này.";
    savedChoices();
  } catch {
    $("materialSaveStatus").textContent = "Không lưu được tiến độ trên trình duyệt. Bạn vẫn có thể sử dụng và tải CSV để giữ lại.";
  }
}

function paintTotals() {
  const total = planTotals(current.analysis,current.have);
  $("materialMissing").textContent = number(total.missing);
  $("materialProgress").value = total.percent;
  $("materialProgressText").textContent = `${total.percent}% · ${number(total.ready)} / ${number(total.needed)} vật phẩm · ${total.complete} / ${current.analysis.materials.length} loại đã đủ`;
}

function renderRows() {
  const search = $("materialSearch").value.trim().toLowerCase();
  const onlyMissing = $("onlyMissingMaterials").checked;
  const filtered = current.analysis.materials.map((row,index)=>({ ...row,index,have:current.have[row.id]||0 }))
    .filter(row=>(!onlyMissing || row.have<row.needed) && `${row.id} ${materialName(row.id)}`.toLowerCase().includes(search));
  rows.innerHTML = filtered.slice(0,shown).map(row=>{
    const missing = Math.max(0,row.needed-row.have);
    return `<tr data-material-row="${row.index}" class="${missing ? "" : "material-ready"}">
      <th scope="row"><label class="material-name"><input type="checkbox" data-complete="${row.index}" ${missing ? "" : "checked"} aria-label="Đã đủ ${escape(materialName(row.id))}" /><span>${escape(materialName(row.id))}<code>${escape(row.id)}</code></span></label></th>
      <td class="num" data-label="Cần">${number(row.needed)}</td>
      <td data-label="Đã có"><input class="material-have" type="number" inputmode="numeric" min="0" max="999999999" step="1" value="${row.have}" data-have="${row.index}" aria-label="Số ${escape(materialName(row.id))} đã có" /></td>
      <td class="num" data-label="Còn thiếu" data-missing>${number(missing)}</td>
      <td class="material-packing" data-label="Đóng gói phần thiếu" data-packing>${escape(packing(missing,row.stack,row.id))}<small>${row.stack} vật phẩm / stack</small></td>
    </tr>`;
  }).join("");
  $("materialEmpty").classList.toggle("hide",filtered.length>0);
  $("materialMore").classList.toggle("hide",filtered.length<=shown);
  $("materialMore").textContent = `Hiện thêm vật liệu (${Math.min(shown,filtered.length)} / ${filtered.length})`;
}

function openPlan(plan) {
  current = structuredClone(plan); shown = 100;
  $("materialSearch").value = "";
  $("onlyMissingMaterials").checked = false;
  $("materialResults").classList.remove("hide");
  $("materialFileName").textContent = current.name;
  $("materialDimensions").textContent = current.analysis.dimensions.map(number).join(" × ");
  $("materialBlocks").textContent = number(current.analysis.blocks);
  $("materialKinds").textContent = number(current.analysis.materials.length);
  const review = current.analysis.review;
  $("materialReview").classList.toggle("hide",!review.length);
  $("materialReview").open = false;
  $("materialReviewRows").innerHTML = review.map(row=>`<li>${escape(row.id)}: ${number(row.blocks)} khối</li>`).join("");
  paintTotals(); renderRows(); save();
}

function updateRow(index, amount) {
  const row = current?.analysis.materials[index];
  if (!row) return;
  current.have[row.id] = amount;
  const element = rows.querySelector(`[data-material-row="${index}"]`);
  const missing = Math.max(0,row.needed-amount);
  element.classList.toggle("material-ready",missing===0);
  element.querySelector("[data-complete]").checked = missing===0;
  element.querySelector("[data-missing]").textContent = number(missing);
  element.querySelector("[data-packing]").innerHTML = `${escape(packing(missing,row.stack,row.id))}<small>${row.stack} vật phẩm / stack</small>`;
  paintTotals(); save();
}

rows.addEventListener("input",event=>{
  const field=event.target.closest("[data-have]");
  if (!field || !current) return;
  const value=availableNumber(field.value);
  field.setCustomValidity(value===null ? "Nhập số nguyên từ 0 đến 999999999." : "");
  if (value===null || !field.validity.valid) { $("materialSaveStatus").textContent="Nhập số nguyên không âm hợp lệ để lưu tiến độ."; return; }
  updateRow(Number(field.dataset.have),value);
});
rows.addEventListener("change",event=>{
  const field=event.target.closest("[data-complete]");
  if (field && current) {
    const index=Number(field.dataset.complete), amount=field.checked ? current.analysis.materials[index].needed : 0;
    updateRow(index,amount);
    const have=field.closest("tr").querySelector("[data-have]");
    have.value=amount; have.setCustomValidity("");
  }
  if ($("onlyMissingMaterials").checked) renderRows();
});
$("materialSearch").addEventListener("input",()=>{shown=100;if(current)renderRows();});
$("onlyMissingMaterials").addEventListener("change",()=>{shown=100;if(current)renderRows();});
$("materialMore").addEventListener("click",()=>{shown+=100;renderRows();});
$("resetMaterials").addEventListener("click",()=>{
  if (current && confirm("Đặt lại toàn bộ số vật liệu đã có của công trình này về 0?")) {
    current.have={};paintTotals();renderRows();save();
  }
});
$("savedPlans").addEventListener("change",()=>{
  const plan=readPlans(storage).find(plan=>plan.id===$("savedPlans").value);
  if (!plan) return;
  clearDownload();openPlan(plan);
  status.textContent="Đã mở checklist đã lưu. Chọn lại tệp nếu cần tải .litematic.";
});
$("exportMaterials").addEventListener("click",()=>{
  if (!current) return;
  const url=URL.createObjectURL(new Blob([materialsCSV(current.analysis,current.have)],{type:"text/csv;charset=utf-8"}));
  const link=document.createElement("a");link.href=url;link.download=current.name.replace(/\.(schem|litematic)$/i,"")+"-vat-lieu.csv";
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
});

async function convert(file) {
  const data=await file.arrayBuffer();
  const hash=await crypto.subtle.digest("SHA-256",data);
  const fingerprint=[...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,"0")).join("");
  const worker=new Worker(new URL("./materials-worker.js",import.meta.url),{type:"module"});
  let timeout;
  try {
    const result=await new Promise((resolve,reject)=>{
      timeout=setTimeout(()=>reject(new Error("Xử lý quá lâu. Hãy thử tệp nhỏ hơn.")),45000);
      abortCurrent=()=>reject(new Error("Đã dừng xử lý. Bạn có thể chọn tệp khác."));
      worker.addEventListener("error",()=>reject(new Error("Không tải được bộ đọc schematic. Hãy tải lại trang.")),{once:true});
      worker.addEventListener("message",({data:result})=>{
        if(result.ready) worker.postMessage(data,[data]);
        else if(result.stage) status.textContent=result.stage;
        else if(result.error) reject(new Error(result.error));
        else resolve(result);
      });
    });
    return {...result,fingerprint};
  } finally {clearTimeout(timeout);abortCurrent=undefined;worker.terminate();}
}

$("cancelConvert").addEventListener("click",()=>abortCurrent?.());
input.addEventListener("change",()=>{clearDownload();status.textContent="";});
form.addEventListener("submit",async event=>{
  event.preventDefault();if(button.disabled)return;
  clearDownload();
  const file=input.files[0];
  if(!file || !/\.(schem|litematic)$/i.test(file.name)){status.textContent="Chọn một tệp .schem hoặc .litematic.";return;}
  if(!file.size || file.size>10*1024*1024){status.textContent="Tệp phải có nội dung và không vượt quá 10 MB.";return;}
  input.disabled=button.disabled=$("savedPlans").disabled=true;
  $("cancelConvert").classList.remove("hide");status.textContent="Đang đọc công trình…";
  try {
    const {bytes,analysis,fingerprint}=await convert(file);
    downloadUrl=URL.createObjectURL(new Blob([bytes],{type:"application/octet-stream"}));
    download.href=downloadUrl;download.download=file.name.replace(/\.(schem|litematic)$/i,".litematic");download.classList.remove("hide");
    const previous=readPlans(storage).find(plan=>plan.id===fingerprint);
    const have=Object.fromEntries(analysis.materials.map(row=>[row.id,previous?.have[row.id]||0]));
    openPlan({id:fingerprint,name:file.name.slice(0,240),analysis,have});
    status.textContent=previous ? "Đã đọc công trình và khôi phục tiến độ đã lưu." : "Đã thống kê vật liệu. Bạn có thể tải .litematic và bắt đầu checklist.";
  } catch(error){status.textContent=error.message||"Không đọc được công trình.";}
  finally {input.disabled=button.disabled=$("savedPlans").disabled=false;$("cancelConvert").classList.add("hide");}
});
window.addEventListener("pagehide",()=>{clearDownload();abortCurrent?.();});
savedChoices();
