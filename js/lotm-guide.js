import {escapeHTML as e,foldText} from './pathways-data.js';

let db;
const $=id=>document.getElementById(id);
const pct=value=>Number(value).toLocaleString('vi-VN',{maximumSignificantDigits:7})+'%';
const pathFor=id=>db.paths.find(p=>p.id===id);
const link=(p,ds)=>`<a href="#${e(p.id)}/${ds}">${e(p.name)} · DS${ds} ↗</a>`;
const box=(name,content)=>`<details class="gr-box"><summary>${e(name)}</summary>${content}</details>`;
const options=entries=>entries.map(([id,title])=>`<option value="${e(id)}">${e(title)}</option>`).join('');
const guide=i=>db.guide[i].slice(1).map(t=>`<p>${e(t)}</p>`).join('');
const memory=new Map();
function read(key){
  if(memory.has(key))return memory.get(key);
  try{return localStorage.getItem(key)}catch{return null}
}
function save(key,value){
  memory.set(key,value);
  try{localStorage.setItem(key,value)}catch{ /* Keep session state when storage is disabled. */ }
}
function ritual(p){
  const r=p.ritual;
  return `<p>${e(r.summaryVi)}</p><p>${e(r.requirementsVi)}</p>
    ${r.command?`<code>${e(r.command)}</code>`:''}
    <ol>${r.stepsVi.map(s=>`<li>${e(s)}</li>`).join('')}</ol>`;
}
function source(item){
  const h=db.hunts[item.id];
  if(h)return `<strong>${e(h.name)} · ${e(h.host)}</strong> · ${h.hp} HP cơ sở
    <p>Xuất hiện khi đủ điều kiện, chưa dò: ${pct(h.untrackedPct)} (nhóm DS${h.ds}: ${pct(h.tierRollPct)}, ${h.candidates} biến thể).</p>
    <p>Khi hạ: ${pct(h.ingredientPct)} nhận nguyên liệu hoặc ${pct(h.dirtyTraitPct)} nhận đặc tính ô nhiễm. Thêm ${h.fragmentCount} mảnh và cơ hội riêng ${pct(h.manuscriptPct)} nhận bản thảo. Vùng nghỉ ${h.restSeconds} giây.</p>`;
  let text=item.route==='craft'?`Bàn chế · ${item.amount} × ${e(item.material)} + 1 × GLASS_BOTTLE`:
    `${e(item.mob)} thường · Tỉ lệ khi hạ ${pct(item.chancePct)}`;
  if(item.extra){
    const fish=item.extra==='fish';
    text+=`<p>${fish?'Câu cá':'Thu hoạch'} · Thưởng thêm ${pct(item.extraPct)} mỗi lần đủ điều kiện. ${fish?'Thủy Thủ':'Người Trồng Trọt'} theo DS hiện tại</p>
      <div class="gr-bands">${[1.1,1.2,1.3,1.45,1.6].map((n,i)=>`<span>DS${9-i} · ${pct(n*item.extraPct)}</span>`).join('')}</div>`;
  }
  return text;
}
const prepNames={'solar-water':'Nước Mặt Trời','dragon-breath':'Hơi Thở Rồng'};
function ingredient(item){
  const r=db.recipes[item.recipe];
  const uses=Object.entries(db.preparations).filter(([,v])=>Object.values(v.ingredients).some(i=>i.item==='lotm:'+item.id));
  return `<code>${e(item.id)}</code><div>${source(item)}</div>
    <p>Dùng ${r.parts[item.id]} × cho ${link(pathFor(r.path),r.ds)}${uses.map(([k])=>' · '+e(prepNames[k])).join('')}</p>`;
}
function recipe(r){
  const key=`lotm:${db.release}:${r.path}:${r.ds}:`;
  const lines=Object.entries(r.parts).map(([id,n])=>[db.ingredients[id],n]);
  const group=main=>lines.filter(([item])=>item.primary===main).map(([item,n])=>
    `<div class="gr-part"><label><input type="checkbox" data-key="${e(key+item.id)}" ${read(key+item.id)==='1'?'checked':''}>
    ${n} × ${e(item.name)}</label>${box('Cách kiếm',ingredient(item))}</div>`).join('');
  return `<section class="gr-recipe">
    <p>Tự đánh dấu cho một lọ trên trình duyệt. Web không kiểm tra túi đồ hay điều kiện uống.</p>
    <label><input type="checkbox" data-clean data-key="${key}clean" ${read(key+'clean')==='1'?'checked':''}> Dùng 1 đặc tính tinh khiết đúng đường và DS thay toàn bộ nguyên liệu chính</label>
    <div data-main><h4>Nguyên liệu chính</h4>${group(true)}</div><h4>Nguyên liệu phụ</h4>${group(false)}
    <p role="status"></p><div class="gr-tabs" data-missing></div><button type="button" data-clear>Đặt lại danh sách</button>
    ${box('Học công thức, thanh tẩy và pha tại vạc',guide(1))}
    ${box('Đã có ma dược · Điều kiện uống',r.ds===5?ritual(pathFor(r.path)):guide(0))}
  </section>`;
}
function update(section){
  section.querySelector('[data-main]').hidden=section.querySelector('[data-clean]').checked;
  const missing=[...section.querySelectorAll('input:not([data-clean]):not(:checked)')].filter(i=>!i.closest('[hidden]'));
  const links=section.querySelector('[data-missing]');
  links.replaceChildren(...missing.map(input=>{
    const btn=document.createElement('button');
    btn.type='button';btn.textContent=input.parentElement.textContent.trim();
    btn.onclick=()=>{
      const detail=input.closest('.gr-part').querySelector('details');
      detail.open=true;
      detail.querySelector('summary').focus();
    };
    return btn;
  }));
  section.querySelector('[role=status]').textContent=missing.length?`Còn thiếu ${missing.length} loại · Mở “Cách kiếm” dưới món chưa đánh dấu.`:'Đã đánh dấu đủ nguyên liệu.';
}
export function progress(id,ds){
  if(!db)return '';
  const p=pathFor(id),t=p.tiers.find(t=>t.ds===ds);
  const resume=$('grResume');
  if(resume)resume.innerHTML='Tiếp tục '+link(p,ds);
  save('lotm:035:last',id+'/'+ds);
  const quests=t.quests.map(q=>`<h4>${e(q.title)}</h4><p>${e(q.description)}</p>
    ${q.objectives.map(o=>`<p>${e(t.acting.find(a=>a.id===o.rule)?.title||o.rule)} × ${e(o.amount)}</p>`).join('')}`).join('');
  return `<div class="gr-progress">
    ${box('Pha ma dược DS'+ds+' · '+Object.keys(db.recipes[t.recipe].parts).length+' nguyên liệu',recipe(db.recipes[t.recipe]))}
    ${box('Nhiệm vụ DS'+ds+' · '+t.quests.length,quests||'<p>Chưa có nhiệm vụ riêng.</p>')}
    ${ds<=6?box('Điều kiện và nghi thức lên DS5',ritual(p)):''}
    ${ds>5?`<p>Chuẩn bị tiếp · ${link(p,ds-1)}</p>`:'<p>DS5 là bậc cao nhất trong bản 035.</p>'}
  </div>`;
}
export function initProgress(root){
  if(root.dataset.openRecipe){
    const recipeBox=root.querySelector('.gr-box');
    if(recipeBox)recipeBox.open=true;
    delete root.dataset.openRecipe;
  }
  root.querySelectorAll('.gr-recipe').forEach(update);
  root.onchange=event=>{
    const input=event.target;
    if(!input.dataset.key)return;
    save(input.dataset.key,input.checked?'1':'0');
    update(input.closest('.gr-recipe'));
  };
  root.onclick=event=>{
    const btn=event.target.closest('[data-clear]');
    if(!btn)return;
    const section=btn.closest('.gr-recipe');
    section.querySelectorAll('input').forEach(i=>{i.checked=false;save(i.dataset.key,'0')});
    update(section);
  };
}
export function skillInfo(id){
  const s=db?.skills[id];
  if(!s)return '';
  return box('Chi tiết kỹ năng',`<code>${e(id)}</code>`+
    Object.entries({'Hồi tối thiểu':s['cooldown-floor'],'Chi phí':s.cost,'Duy trì':s.upkeep,'Điều kiện':s.conditions,'Hệ số':s.scaling})
      .filter(([,v])=>v!=null&&Object.keys(v).length).map(([k,v])=>`<p>${k} · <code>${e(typeof v==='string'?v:JSON.stringify(v))}</code></p>`).join(''));
}
function compare(p){
  return `<article class="gr-entry"><h3>${link(p,9)}</h3><b>Hạng ${p.rank} · ${p.score.toLocaleString('vi-VN')}/10</b><p>${e(p.role)} · ${e(p.tip)}</p>
  ${Object.entries(db.ratingLabelsVi).map(([k,v])=>`<div class="gr-rating">${e(v)} <meter min="0" max="10" value="${p.ratings[k]}"></meter> ${p.ratings[k]}</div>`).join('')}
  <p>Hạn chế · ${e(p.limit)}</p></article>`;
}
export async function mountGuide(){
  const response=await fetch(new URL('../data/lotm-035.json',import.meta.url));
  if(!response.ok)throw Error('035');
  db=await response.json();
  const host=$('grimoire');
  const paths=options(db.paths.map(p=>[p.id,p.name]));
  const modes={parts:'Nguyên liệu',recipes:'Ma dược',hunt:'Sổ săn',extra:'Câu cá & thu hoạch',prep:'Chế phẩm',tasks:'Nhiệm vụ',ritual:'Nghi thức',compare:'So nghề',help:'Cách chơi'};
  const last=read('lotm:035:last')?.split('/');
  host.innerHTML=`<div class="pw-section-head"><h2>Sổ tay phi phàm</h2><span id="grResume">${last&&pathFor(last[0])&&/^[5-9]$/.test(last[1])?'Tiếp tục '+link(pathFor(last[0]),last[1]):''}</span></div>
  <div class="gr-tabs">${Object.entries(modes).map(([k,v])=>`<button type="button" data-mode="${k}">${v}</button>`).join('')}</div>
  <div class="gr-tools"><label>Tìm kiếm<input id="grQuery" type="search" placeholder="Tên, mã, HUSK…"></label>
    <label>Con Đường<select id="grPath"><option value="">Tất cả</option>${paths}</select></label>
    <label>Danh sách (DS)<select id="grDS"><option value="">Tất cả</option>${options([9,8,7,6,5].map(n=>[n,'DS'+n]))}</select></label>
    <label>Nguồn<select id="grRoute"></select></label>
    <button type="button" id="grReset">Đặt lại</button></div>
  <p id="grCount" role="status"></p><div id="grHelp"></div><div id="grList"></div><button id="grMore" type="button">Xem thêm</button>`;
  const q=$('grQuery'),path=$('grPath'),ds=$('grDS'),route=$('grRoute'),list=$('grList');
  let mode='parts',limit=6;
  function render(){
    const rows=[];
    function add(p,n,title,search,html){
      if(path.value&&path.value!==p?.id||ds.value&&+ds.value!==n)return;
      if(!foldText([title,p?.name,search].join(' ')).includes(foldText(q.value.trim())))return;
      rows.push(()=>`<article class="gr-entry">${p?link(p,n):''}<h3>${e(title)}</h3>${html()}</article>`);
    }
    if(['parts','hunt','extra'].includes(mode)){
      const items=Object.values(db.ingredients);
      if(mode==='hunt')items.sort((a,b)=>a.route.localeCompare(b.route));
      for(const item of items){
        const r=db.recipes[item.recipe],h=db.hunts[item.id];
        if(mode==='hunt'&&(!item.mob||route.value&&item.mob!==route.value))continue;
        if(mode==='extra'&&(!item.extra||route.value&&item.extra!==route.value))continue;
        if(mode==='parts'&&route.value&&item.route!==route.value)continue;
        add(pathFor(r.path),r.ds,h&&mode==='hunt'?h.name:item.name,[item.name,item.id,item.source,item.mob,item.material,h?.name].join(' '),
          ()=>`<p>${item.primary?'Chính':'Phụ'} · ${e(h&&mode==='hunt'?item.name:item.route==='craft'?'Bàn chế':h?'Săn đặc biệt':'Quái thường')}</p>${ingredient(item)}`);
      }
    }else if(mode==='prep'){
      list.innerHTML=Object.entries(db.preparations).map(([id,prep])=>{
        const steps=prep.shape.map(row=>[...row].map(symbol=>{
          const part=prep.ingredients[symbol];
          if(!part)return '<span></span>';
          const item=db.ingredients[part.item?.replace(/^lotm:/,'')];
          return `<span>${e(item?.name||part.material)}</span>`;
        }).join('')).join('');
        return `<article class="gr-entry"><h3>${e(prepNames[id])}</h3><p>Chế phẩm chiến đấu của Mặt Trăng · Không dùng để thăng cấp.</p>
          <div class="gr-shape">${steps}</div>
          ${Object.values(prep.ingredients).filter(i=>i.item).map(i=>{
            const item=db.ingredients[i.item.replace(/^lotm:/,'')];
            return box(item.name,ingredient(item));
          }).join('')}</article>`;
      }).join('');
    }else if(mode==='compare'){
      list.innerHTML=`<p>Đánh giá tham khảo DS5 · Tình huống hỗn hợp, không phải tỉ lệ thắng. Độ khó không cộng vào điểm.</p>
      <div class="gr-tools"><label>Nghề thứ nhất<select>${paths}</select></label><label>Nghề thứ hai<select>${paths}</select></label></div><div class="gr-pair"></div>`;
      const [a,b]=list.querySelectorAll('select');b.selectedIndex=1;
      const draw=()=>{list.querySelector('.gr-pair').innerHTML=[a,b].map(x=>compare(pathFor(x.value))).join('')};
      a.onchange=b.onchange=draw;draw();
      list.insertAdjacentHTML('beforeend',`<h3>Xếp hạng tham khảo DS5</h3>
        <p>30% sát thương, 20% chống chịu, 15% khống chế, 15% hỗ trợ, 10% cơ động và 10% linh hoạt.</p>
        <div class="gr-tools"><label>Xếp theo<select id="grSort">${options([['score','Tổng điểm'],...Object.entries(db.ratingLabelsVi)])}</select></label>
        <label>Vai trò<select id="grRole">${options([['','Tất cả'],...[...new Set(db.paths.flatMap(p=>p.role.toLowerCase().split(', ')))].map(t=>[t,t])])}</select></label>
        <label>Độ khó tối đa<select id="grDiff">${options(Array.from({length:10},(_,i)=>[10-i,10-i]))}</select></label></div>
        <div id="grRanking"></div>`);
      const rank=()=>{
        const metric=$('grSort').value;
        const value=p=>metric==='score'?p.score:p.ratings[metric];
        const sorted=db.paths.filter(p=>p.ratings.difficulty<=+$('grDiff').value&&p.role.toLowerCase().includes($('grRole').value)).sort((a,b)=>value(b)-value(a));
        $('grRanking').innerHTML=sorted.map(p=>`<div class="gr-rank"><b>#${1+sorted.findIndex(other=>value(p)===value(other))}</b> ${link(p,9)} <span>${e(p.role)}</span> <b>${value(p).toLocaleString('vi-VN')}</b></div>`).join('')||'Không có nghề phù hợp.';
      };
      $('grSort').onchange=$('grDiff').onchange=$('grRole').onchange=rank;rank();
    }else if(mode==='help'){
      list.innerHTML=db.guide.map(([name],i)=>box(name,guide(i))).join('');
    }else{
      for(const p of db.paths){
        if(mode==='ritual'){add(p,5,p.ritual.summaryVi,p.ritual.stepsVi.join(' '),()=>ritual(p));continue}
        for(const t of p.tiers){
          const r=db.recipes[t.recipe];
          if(mode==='recipes')add(p,t.ds,t.title,[r.id,r.result,...Object.keys(r.parts).map(id=>db.ingredients[id].name)].join(' '),
            ()=>`<p>${Object.keys(r.parts).length} nguyên liệu</p><a href="#${p.id}/${t.ds}" data-brew>Mở công thức và đánh dấu →</a>`);
          if(mode==='tasks')for(const quest of t.quests)add(p,t.ds,quest.title,quest.description+quest.id,()=>`<p>${e(quest.description)}</p><code>${e(quest.id)}</code>`);
        }
      }
    }
    const special=['help','compare','prep'].includes(mode);
    $('grCount').textContent=special?'':rows.length?`${rows.length} kết quả · Bản 035`:'Không tìm thấy. Thử đặt lại bộ lọc nhé.';
    if(!special)list.innerHTML=rows.slice(0,limit).map(fn=>fn()).join('');
    $('grHelp').innerHTML=mode==='hunt'?box('Cách dò quái và thời gian nghỉ',guide(2)):mode==='extra'?box('Điều kiện nhận thưởng và xác suất mảnh',guide(3)):'';
    $('grMore').hidden=rows.length<=limit;
  }
  function select(key){
    if(key!==mode)q.value='';
    mode=key;
    host.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===key)));
    const filters={hunt:Object.keys(db.mobs).sort().map(k=>[k,k]),parts:[['craft','Bàn chế'],['kill','Quái thường'],['hunt','Quái đặc biệt']],extra:[['fish','Câu cá'],['harvest','Thu hoạch']]};
    route.innerHTML='<option value="">Tất cả</option>'+options(filters[key]||[]);
    route.parentElement.hidden=!filters[key];
    ds.parentElement.hidden=key==='ritual';
    if(key==='ritual')ds.value='';
    host.querySelector('.gr-tools').hidden=['help','compare','prep'].includes(key);
    limit=6;render();
  }
  host.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>select(b.dataset.mode));
  for(const field of [q,path,ds,route])field.oninput=()=>{limit=6;render()};
  $('grReset').onclick=()=>{q.value=path.value=ds.value=route.value='';limit=6;render()};
  $('grMore').onclick=()=>{limit+=12;render()};
  host.addEventListener('click',event=>{
    if(event.target.closest('[data-brew]'))document.getElementById('pathwayDetail').dataset.openRecipe='yes';
  });
  document.querySelectorAll('[data-quick]').forEach(a=>a.addEventListener('click',()=>{
    q.value=path.value=ds.value='';select(a.dataset.quick);
  }));
  select(mode);
}
