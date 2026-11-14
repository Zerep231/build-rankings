import { ENCHANTMENTS } from "../data/enchantments.js";
import { $, escapeHTML, openDialog } from "./lib.js";

export const EQUIPMENT = [
  ["sword","Kiếm","Vũ khí",["ALL_SWORD"]], ["axe","Rìu","Vũ khí",["ALL_AXE"]],
  ["bow","Cung","Vũ khí",["BOW"]], ["crossbow","Nỏ","Vũ khí",["CROSSBOW"]],
  ["spear","Giáo","Vũ khí",["SPEAR"]], ["trident","Đinh ba","Vũ khí",["TRIDENT"]],
  ["helmet","Mũ","Giáp",["ALL_HELMET","ALL_ARMOR"]], ["chestplate","Áo giáp","Giáp",["ALL_CHESTPLATE","ALL_ARMOR"]],
  ["leggings","Quần giáp","Giáp",["ALL_LEGGINGS","ALL_ARMOR"]], ["boots","Giày","Giáp",["ALL_BOOTS","ALL_ARMOR"]],
  ["pickaxe","Cuốc chim","Công cụ",["ALL_PICKAXE"]], ["shovel","Xẻng","Công cụ",["ALL_SHOVEL","ALL_SPADE"]],
  ["hoe","Cuốc","Công cụ",["ALL_HOE"]], ["shears","Kéo","Công cụ",["ALL_SHEARS","SHEARS"]],
  ["fishing","Cần câu","Công cụ",["FISHING_ROD"]], ["tools","Công cụ chung","Công cụ",["ALL_TOOLS"]],
];
export const foldText = (text) => String(text).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D").toLowerCase();
export const equipmentFor = (enchant) => EQUIPMENT.filter(([, , , applies]) => enchant.applies.some((item) => applies.includes(item)));
const icon = '<svg class="equipment-icon" viewBox="0 0 16 16" aria-hidden="true" shape-rendering="crispEdges"><path fill="currentColor" d="M2 2h5v1h2V2h5v11H9v1H7v-1H2zm1 1v9h4V4H6V3zm6 1v8h4V3h-3v1z"/></svg>';
let equipment = "all";

function matching() {
  const query=foldText($("enchantSearch").value.trim());
  return ENCHANTMENTS.filter((e) => (equipment==="all" || equipmentFor(e).some(([id])=>id===equipment))
    && (!query || foldText(`${e.id} ${e.name} ${e.description}`).includes(query)));
}
function render() {
  const list=matching();
  $("enchantCount").textContent=`${list.length} enchant`;
  $("enchantListTitle").textContent=EQUIPMENT.find(([id])=>id===equipment)?.[1] || "Tất cả enchant";
  $("enchantGroups").querySelectorAll("[data-equipment]").forEach((button)=>button.setAttribute("aria-pressed",String(button.dataset.equipment===equipment)));
  $("enchantList").innerHTML=list.map((e)=>`<article class="panel enchant-card"><h3>${escapeHTML(e.name)}</h3><p>${escapeHTML(e.description)}</p><p class="muted">${equipmentFor(e).map(([,name])=>escapeHTML(name)).join(" · ")} · Tối đa cấp ${Math.max(...e.levels.map(l=>l.level))}</p><button class="btn" type="button" data-enchant="${escapeHTML(e.id)}">Xem từng cấp</button></article>`).join("") || '<p class="panel">Không tìm thấy enchant phù hợp. Thử từ khóa khác nhé.</p>';
}
export function initEnchants() {
  $("enchantGroups").innerHTML=`<button class="btn" type="button" data-equipment="all" aria-pressed="true">Tất cả (${ENCHANTMENTS.length})</button>`
    + [...new Set(EQUIPMENT.map(([, ,group])=>group))].map((group)=>`<section><h3>${escapeHTML(group)}</h3><div class="equipment-grid">${EQUIPMENT.filter(([, ,g])=>g===group).map(([id,name])=>`<button class="panel equipment-button" type="button" data-equipment="${id}" aria-pressed="false">${icon}<span>${name}</span><span class="muted">${ENCHANTMENTS.filter(e=>equipmentFor(e).some(([key])=>key===id)).length} enchant</span></button>`).join("")}</div></section>`).join("");
  $("enchantGroups").addEventListener("click",(event)=>{
    const button=event.target.closest("[data-equipment]");if(!button)return;
    equipment=button.dataset.equipment;render();$("enchantListTitle").focus();
  });
  $("enchantSearch").addEventListener("input",render);
  $("enchantList").addEventListener("click",(event)=>{
    const id=event.target.closest("[data-enchant]")?.dataset.enchant;
    const e=ENCHANTMENTS.find(x=>x.id===id);if(!e)return;
    $("enchantDetailTitle").textContent=e.name;
    $("enchantDetailBody").innerHTML=`<p>${escapeHTML(e.description)}</p><p><b>Áp dụng:</b> ${equipmentFor(e).map(([,name])=>escapeHTML(name)).join(", ")}</p><div class="table-wrap"><table><thead><tr><th>Cấp</th><th>Tỷ lệ</th><th>Hồi chiêu</th></tr></thead><tbody>${e.levels.map(l=>`<tr><td>${l.level}</td><td>${l.chance===undefined?"Không ghi":escapeHTML(l.chance)+"%"}</td><td>${l.cooldown===undefined?"Không ghi":escapeHTML(l.cooldown)+" giây"}</td></tr>${l.description?`<tr><td colspan="3">${escapeHTML(l.description)}</td></tr>`:""}`).join("")}</tbody></table></div><p class="field-hint">Thông số được lấy từ cấu hình server. “Không ghi” nghĩa là file không đặt riêng thông số đó.</p>`;
    openDialog("enchantDialog");
  });
  render();
}
