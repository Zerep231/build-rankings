export const VALID_ID = /^[a-z][a-z0-9_]{0,63}$/;
export const ABILITY_TYPES = ["active","toggle","passive","reactive"];
export const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export const foldText = value => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D").toLowerCase();

export function validatePathways(data) {
  const errors=[];
  if (!data || Array.isArray(data) || typeof data!=="object") return ["Dữ liệu phải là một đối tượng JSON chứa các Con Đường."];
  const entries=Object.entries(data);
  if (!entries.length || entries.length>100) return ["Cần từ 1 đến 100 Con Đường."];
  const text=(value,max=6000)=>typeof value==="string"&&value.length<=max;
  for (const [key,path] of entries) {
    const at=`Con Đường ${key}`;
    if (!VALID_ID.test(key) || !path || path.id!==key || !text(path.vi,160) || !path.vi.trim()) { errors.push(`${at}: id phải khớp tên khóa và cần có tên tiếng Việt.`);continue; }
    if (path.en!==undefined&&!text(path.en,160)) errors.push(`${at}: tên tiếng Anh không hợp lệ.`);
    if (path.desc_vi!==undefined&&!text(path.desc_vi)) errors.push(`${at}: mô tả quá dài hoặc không phải văn bản.`);
    if (!Array.isArray(path.seqs)||!path.seqs.length||path.seqs.length>10) {errors.push(`${at}: cần từ 1 đến 10 Danh sách.`);continue;}
    const levels=new Set();
    for (const seq of path.seqs) {
      const where=`${at}, Danh sách ${seq?.seq}`;
      if (!seq||!Number.isInteger(seq.seq)||seq.seq<0||seq.seq>9||levels.has(seq.seq)) {errors.push(`${where}: số bậc không hợp lệ hoặc bị trùng.`);continue;}
      levels.add(seq.seq);
      if (!text(seq.vi,160)||!seq.vi.trim()) errors.push(`${where}: thiếu tên tiếng Việt.`);
      if (seq.stats!==undefined&&(!seq.stats||Array.isArray(seq.stats)||Object.values(seq.stats).some(n=>typeof n!=="number"||!Number.isFinite(n)))) errors.push(`${where}: chỉ số cộng cần là các giá trị số hữu hạn.`);
      if (!Array.isArray(seq.acting)||seq.acting.some(a=>!a||!text(a.vi)||!Array.isArray(a.facts)||a.facts.some(f=>!text(f,100)))) errors.push(`${where}: mục nhập vai không hợp lệ.`);
      if (!Array.isArray(seq.abilities)||seq.abilities.length>200) {errors.push(`${where}: danh sách kỹ năng không hợp lệ.`);continue;}
      const ids=new Set();
      for (const ability of seq.abilities) {
        if (!ability||!VALID_ID.test(ability.id)||ids.has(ability.id)||!text(ability.vi,160)||!ability.vi.trim()||!ABILITY_TYPES.includes(ability.type)||!text(ability.desc_vi)) {errors.push(`${where}: một kỹ năng thiếu tên, mô tả, loại hợp lệ hoặc có id trùng.`);continue;}
        ids.add(ability.id);
        if (ability.cooldown!==undefined&&!text(ability.cooldown,100)) errors.push(`${where}, ${ability.id}: hồi chiêu cần là văn bản.`);
        if (ability.mental!==undefined&&typeof ability.mental!=="boolean") errors.push(`${where}, ${ability.id}: mental cần là true hoặc false.`);
        if (ability.cost!==undefined&&(!ability.cost||Array.isArray(ability.cost)||typeof ability.cost!=="object"||Object.values(ability.cost).some(v=>!(typeof v==="number"&&Number.isFinite(v))&&!text(v,160)))) errors.push(`${where}, ${ability.id}: chi phí không hợp lệ.`);
      }
    }
  }
  return errors;
}

export function dataWarnings(data) {
  const result=[];
  for (const path of Object.values(data)) for (const seq of path.seqs) for (const a of seq.abilities) {
    const described=a.desc_vi.match(/hồi chiêu\s+([\d,.]+)\s*giây/i);
    const configured=String(a.cooldown||"").match(/^([\d.]+)s$/);
    if (described&&configured&&Number(described[1].replace(",","."))!==Number(configured[1])) result.push(`${path.id}/${seq.seq}/${a.id}: cooldown=${a.cooldown}, nhưng mô tả ghi ${described[1]} giây.`);
  }
  return result;
}

export function costLabel(cost) {
  if (cost?.spirituality===undefined) return "Không ghi chi phí";
  const raw=String(cost.spirituality);
  const formula=raw.match(/^\s*(\d+(?:\.\d+)?)\s*\*\s*cost_scale\(\)\s*$/);
  if (formula) return `${Number(formula[1]).toLocaleString("vi-VN")} Linh tính gốc`;
  if (/^\d+(?:\.\d+)?$/.test(raw)) return `${Number(raw).toLocaleString("vi-VN")} Linh tính`;
  return "Theo điều kiện kỹ năng";
}

export function cooldownLabel(value) {
  if (!value) return "Không ghi hồi chiêu";
  const match=String(value).match(/^(\d+(?:\.\d+)?)(ms|s|m)$/);
  return match ? `${Number(match[1]).toLocaleString("vi-VN")} ${{ms:"mili giây",s:"giây",m:"phút"}[match[2]]}` : String(value);
}

// Structured cooldown is authoritative; avoid repeating a conflicting number
// from an older prose description. Keep the source JSON intact for the editor.
export function abilityDescription(ability) {
  const described=ability.desc_vi.match(/hồi chiêu\s+([\d,.]+)\s*giây/i);
  const configured=String(ability.cooldown||"").match(/^([\d.]+)s$/);
  return described&&configured&&Number(described[1].replace(",","."))!==Number(configured[1])
    ? ability.desc_vi.replace(/hồi chiêu\s+[\d,.]+\s*giây(?: tại cấp mở khóa)?/i,"hồi chiêu theo thông số bên dưới")
    : ability.desc_vi;
}

export function orderedPathways(data,display={}) {
  const rank=new Map((display.order||[]).map((id,index)=>[id,index]));
  return Object.values(data).sort((a,b)=>(rank.get(a.id)??999)-(rank.get(b.id)??999)||a.vi.localeCompare(b.vi,"vi"));
}

export function pathwayMatches(path,profile,query,role) {
  if (role&&!(profile.roles||[]).includes(role)) return false;
  const text=[path.vi,path.en,path.id,path.desc_vi,profile.style,profile.summary,profile.suitedFor,
    ...path.seqs.flatMap(s=>[s.vi,s.en,...s.abilities.flatMap(a=>[a.vi,a.en,a.desc_vi]),...s.acting.map(a=>a.vi)])].join(" ");
  return foldText(text).includes(foldText(query).trim());
}

export function routeFor(hash,data) {
  let parts;
  try {parts=decodeURIComponent(hash.replace(/^#/,"")).split("/");} catch {return null;}
  if (parts.length>2||!Object.hasOwn(data,parts[0])||(parts[1]!==undefined&&!/^\d$/.test(parts[1]))) return null;
  const path=data[parts[0]];
  if (!path||!VALID_ID.test(parts[0])) return null;
  const seq=parts[1]===undefined ? Math.max(...path.seqs.map(s=>s.seq)) : Number(parts[1]);
  if (!path.seqs.some(s=>s.seq===seq)) return null;
  return {path,seq};
}
