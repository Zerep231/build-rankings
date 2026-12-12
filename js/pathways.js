import {mountGuide, progress, initProgress, skillInfo} from './lotm-guide.js?v=039-clean';
import { abilityDescription,cooldownLabel,costLabel,escapeHTML as esc,orderedPathways,pathwayMatches,routeFor,validatePathways } from "./pathways-data.js";
import { pathwaySymbol,mountOrbit } from "./pathways-orbit.js?v=039-clean";

const $=id=>document.getElementById(id);
const tones=new Set(["violet","gold","ember","night","tide","rose","planter","prisoner","arbiter","criminal"]);
const tone=profile=>tones.has(profile.tone)?profile.tone:"violet";
let data={},display={},role="",loaded=false,loading=false;
const dialog=$("pathwayDialog");
const profileFor=path=>display.pathways?.[path.id]||{};
const levelsFor=path=>[...path.seqs].sort((a,b)=>b.seq-a.seq);

function renderCards() {
  const all=orderedPathways(data,display);
  const matching=all.filter(path=>pathwayMatches(path,profileFor(path),$("pathwaySearch").value,role));
  $("pathwayCards").innerHTML=matching.map(path=>{
    const profile=profileFor(path),seqs=levelsFor(path);
    const summary=path.desc_vi?.trim()||profile.summary||`Khám phá kỹ năng và cách nhập vai của ${path.vi}.`;
    return `<article class="pw-card pw-tone-${tone(profile)} pw-id-${esc(path.id)}">
      <div class="pw-card-top"><span class="pw-sigil">${pathwaySymbol(path,profile)}</span><span class="pw-card-style">${esc(profile.style||"Con Đường của server")}</span></div>
      <h3>${esc(path.vi)}</h3>${profile.pathwayName||path.en?`<p class="pw-english" lang="en">${esc(profile.pathwayName||path.en)}</p>`:''}
      <p class="pw-card-summary">${esc(summary)}</p>
      <ul class="pw-card-levels" aria-label="Mở từng Danh sách">${seqs.map(seq=>`
        <li><a href="#${path.id}/${seq.seq}" aria-label="${esc(path.vi)}, Danh sách ${seq.seq} · ${esc(seq.vi)}">
          <strong>DS${seq.seq}</strong> ${esc(seq.vi)}
        </a></li>`).join("")}</ul>
      <a href="#${path.id}/${seqs[0].seq}" aria-label="Khám phá Con Đường ${esc(path.vi)}">Khám phá Con Đường</a>
    </article>`;
  }).join("");
  $("pathwayResultCount").textContent=`${matching.length} / ${all.length} Con Đường`;
  $("pathwayEmpty").classList.toggle("hide",matching.length>0);
}

function skillHTML(ability) {
  const meta=[];
  if(ability.cost?.spirituality!=null)meta.push(costLabel(ability.cost));
  if(ability.cooldown)meta.push('Hồi chiêu '+cooldownLabel(ability.cooldown));
  return `<article class="pw-skill"><div class="pw-skill-tags"><span class="pw-skill-tag">${esc(display.typeLabels?.[ability.type]||ability.type)}</span>${ability.mental?'<span class="pw-skill-tag mental">Tinh thần</span>':""}</div>
    <h4>${esc(ability.vi)}</h4>${ability.en?`<p class="pw-english" lang="en">${esc(ability.en)}</p>`:""}
    <p>${esc(abilityDescription(ability))}</p>
    ${skillInfo(ability.id)}
    ${meta.length?`<div class="pw-skill-meta">${meta.map(text=>`<span>${esc(text)}</span>`).join('')}</div>`:''}
  </article>`;
}

function renderDetail(route) {
  const {path}=route,profile=profileFor(path);
  const seqs=levelsFor(path),seq=seqs.find(s=>s.seq===route.seq);
  const stats=Object.entries(seq.stats||{}).filter(([key])=>display.statLabels?.[key]);
  const tasks=seq.acting||[];
  const actions=[...new Set(tasks.flatMap(task=>task.facts))];
  const acquired=[...new Map(seqs.filter(s=>s.seq>=seq.seq).flatMap(s=>s.abilities).map(a=>[a.id,a])).values()];
  dialog.className=`pw-dialog pw-tone-${tone(profile)} pw-id-${esc(path.id)}`;
  $("pathwayDetail").innerHTML=`
    <div class="pw-detail-head"><span class="pw-sigil">${pathwaySymbol(path,profile,true)}</span><div><h2 id="pathwayDetailTitle">${esc(path.vi)}</h2>${profile.pathwayName||path.en?`<p class="pw-english" lang="en">${esc(profile.pathwayName||path.en)}</p>`:''}<p>${esc(path.desc_vi?.trim()||profile.summary||"")}</p></div></div>
    <div class="pw-detail-body">
      ${profile.suitedFor?`<p class="pw-suited"><strong>Phù hợp với</strong><br>${esc(profile.suitedFor)}</p>`:""}
      <p class="eyebrow">HÀNH TRÌNH THĂNG TIẾN</p>
      <nav class="pw-sequence-nav" aria-label="Chọn Danh sách">${seqs.map(s=>`<a href="#${path.id}/${s.seq}" ${s.seq===seq.seq?'aria-current="true"':""}><span class="pw-seq-number">DS${s.seq}</span><span class="pw-seq-label">${esc(s.vi)}</span></a>`).join("")}</nav>
      <div class="pw-sequence-title"><h3>Danh sách ${seq.seq} · ${esc(seq.vi)}</h3>${seq.en?`<span class="muted" lang="en">${esc(seq.en)}</span>`:""}</div>
      ${progress(path.id,seq.seq)}
      <ul class="pw-stat-list" aria-label="Chỉ số cộng">${stats.length?stats.map(([key,value])=>`<li>${value>=0?"+":""}${Number(value).toLocaleString("vi-VN",{maximumFractionDigits:5})} ${esc(display.statLabels?.[key]||key)}</li>`).join(""):''}</ul>
      ${tasks.length?`<section class="pw-acting" aria-labelledby="pathwayActingTitle"><h4 id="pathwayActingTitle">Nhập vai để tăng Tiêu hóa</h4>
        <ul>${tasks.map(task=>`<li>${esc(task.vi)}${task.desc?` — ${esc(task.desc)}`:""}</li>`).join("")}</ul>
        <div class="pw-actions">${actions.filter(action=>display.actionLabels?.[action]).map(action=>`<span>${esc(display.actionLabels?.[action]||action)}</span>`).join("")}</div>
      </section>`:''}
      <div class="pw-skill-heading"><h3 class="pw-ability-heading">Kỹ năng</h3><div class="pw-skill-switch" role="group" aria-label="Phạm vi kỹ năng"><button type="button" aria-pressed="true" data-skill-mode="new">Mới mở · ${seq.abilities.length}</button><button type="button" aria-pressed="false" data-skill-mode="all">Đã có · ${acquired.length}</button></div></div>
      <div class="pw-skills" id="pathwaySkills">${seq.abilities.map(skillHTML).join("")||'<p class="muted">Chưa có kỹ năng được ghi nhận.</p>'}</div>
      <p class="pw-detail-note">“Linh tính gốc” là chi phí trước hệ số điều chỉnh. Kỹ năng bật / tắt có tiêu hao khi duy trì; kỹ năng phản ứng tự kích hoạt theo điều kiện. Mục tiêu mạnh hơn có thể kháng kỹ năng tinh thần.</p>
      <button class="btn pw-copy-link" type="button" id="pathwayCopyLink">Sao chép liên kết Con Đường</button><p class="form-status" id="pathwayCopyStatus" role="status"></p>
    </div>`;
  initProgress($("pathwayDetail"));
  $("pathwayDetail").querySelectorAll("[data-skill-mode]").forEach(button=>button.addEventListener("click",()=>{
    $("pathwayDetail").querySelectorAll("[data-skill-mode]").forEach(el=>el.setAttribute("aria-pressed",String(el===button)));
    const list=button.dataset.skillMode==="all"?acquired:seq.abilities;
    $("pathwaySkills").innerHTML=list.map(skillHTML).join("")||'<p class="muted">Chưa có kỹ năng được ghi nhận.</p>';
  }));
  $("pathwayCopyLink").addEventListener("click",async()=>{
    const url=new URL(location.href);url.hash=`${path.id}/${seq.seq}`;
    try {await navigator.clipboard.writeText(url.href);$("pathwayCopyStatus").textContent="Đã sao chép liên kết.";}
    catch {$("pathwayCopyStatus").textContent="Bạn có thể sao chép đường dẫn trên thanh địa chỉ để chia sẻ.";}
  });
}

function syncHash() {
  if(!loaded)return;
  const route=routeFor(location.hash,data);
  if(!route){if(dialog.open)dialog.close();return;}
  const hadOpen=dialog.open;
  const sequenceFocused=Boolean(document.activeElement?.closest?.(".pw-sequence-nav"));
  renderDetail(route);
  if(!hadOpen)dialog.showModal();
  else {
    if(sequenceFocused){
      const current=dialog.querySelector('.pw-sequence-nav [aria-current="true"]');
      current.focus({preventScroll:true});
      current.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
    }
    if(!sequenceFocused){$("pathwayDetailTitle").scrollIntoView({block:"start",behavior:"instant"});}
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      dialog.querySelector('.pw-sequence-title')?.animate([{opacity:.45,translate:'0 8px'},{opacity:1,translate:'0 0'}],{duration:320,easing:'ease-out'});
      [...dialog.querySelectorAll('.pw-skill')].slice(0,8).forEach((card,i)=>card.animate([{opacity:.3,translate:'0 10px'},{opacity:1,translate:'0 0'}],{duration:280,delay:i*26,easing:'ease-out',fill:'backwards'}));
    }
  }
}

dialog.addEventListener("close",()=>{
  if(routeFor(location.hash,data))history.replaceState(null,"",location.pathname+location.search);
});
$("pathwayClose").addEventListener("click",()=>dialog.close());
dialog.addEventListener("click",event=>{
  if(event.target!==dialog)return;
  const bounds=dialog.getBoundingClientRect();
  if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close();
});
window.addEventListener("hashchange",syncHash);
$("pathwaySearch").addEventListener("input",renderCards);
$("pathwayFilters").addEventListener("click",event=>{
  const button=event.target.closest("[data-pathway-role]");if(!button)return;
  role=button.dataset.pathwayRole;
  $("pathwayFilters").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b===button)));
  renderCards();
});
$("pathwayReset").addEventListener("click",()=>{
  role="";$("pathwaySearch").value="";
  $("pathwayFilters").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.pathwayRole==="")));
  if(loaded)renderCards();$("pathwaySearch").focus();
});

export async function loadPathways() {
  if(loading)return;loading=true;
  $("pathwayLoadStatus").textContent="Đang mở cẩm nang…";$("pathwayRetry").classList.add("hide");
  try {
    const responses=await Promise.all([fetch(new URL("../data/pathways.json",import.meta.url),{cache:"no-cache"}),fetch(new URL("../data/pathways-display.json",import.meta.url),{cache:"no-cache"})]);
    if(responses.some(r=>!r.ok))throw new Error("load");
    const [source,presentation]=await Promise.all(responses.map(r=>r.json()));
    const errors=validatePathways(source);if(errors.length)throw new Error("invalid");
    await mountGuide().catch(()=>{$("grimoire").textContent="Không tải được sổ tay. Hãy tải lại trang để thử lại.";});
    data=source;display=presentation;loaded=true;
    $("pathwaysTitle").textContent=display.title||"Chọn Con Đường của bạn";
    $("pathwaysIntroduction").textContent=display.introduction||"Khám phá hệ nghề nghiệp của EQUAL SURVIVAL.";
    const all=Object.values(data);
    $("pathwayCount").textContent=all.length;
    $("sequenceCount").textContent=new Set(all.flatMap(p=>p.seqs.map(s=>s.seq))).size;
    $("abilityCount").textContent=all.reduce((n,p)=>n+p.seqs.reduce((m,s)=>m+s.abilities.length,0),0);
    $("pathwayConcepts").innerHTML=(display.concepts||[]).map(concept=>`<article><h3>${esc(concept.title)}</h3><p>${esc(concept.text)}</p></article>`).join("");
    $("pathwayBalanceNote").textContent=display.balanceNote||"Số liệu có thể tiếp tục cân bằng.";
    const date=new Date(`${display.updatedAt}T00:00:00+07:00`);
    $("pathwayUpdated").textContent=Number.isNaN(date.getTime())?"":`Dữ liệu cập nhật: ${date.toLocaleDateString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"})}`;
    $("pathwayFilters").innerHTML='<button type="button" data-pathway-role="" aria-pressed="true">Tất cả</button>'+Object.entries(display.roleLabels||{}).filter(([id])=>/^[a-z_]+$/.test(id)).map(([id,label])=>`<button type="button" data-pathway-role="${id}" aria-pressed="false">${esc(label)}</button>`).join("");
    role="";$("pathwaySearch").disabled=false;$("pathwayLoadStatus").textContent="";
    mountOrbit(orderedPathways(data,display),display.pathways||{});renderCards();syncHash();
  } catch {
    if($("pathwayPreview"))$("pathwayPreview").textContent="Chưa tải được bảng Con Đường. Bạn có thể thử lại ở danh sách bên dưới.";
    $("pathwayLoadStatus").textContent="Chưa mở được cẩm nang. Hãy thử tải lại; nếu lỗi vẫn còn, báo admin kiểm tra dữ liệu Pathways.";
    $("pathwayRetry").classList.remove("hide");
  } finally {loading=false;}
}
$("pathwayRetry").addEventListener("click",loadPathways);
loadPathways();
