let materials;
import {escapeHTML as e,foldText,cooldownLabel,costLabel} from './pathways-data.js';

let db;
const $=id=>document.getElementById(id);
const pct=value=>Number(value).toLocaleString('vi-VN',{maximumSignificantDigits:4})+'%';
const pathFor=id=>db.paths.find(p=>p.id===id);
const link=(p,ds)=>`<a href="#${e(p.id)}/${e(ds)}">${e(p.name)} · DS${e(ds)} ↗</a>`;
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
    ${r.command?`<p>Trong game, dùng lệnh <strong>${e(r.command)}</strong></p>`:''}
    <ol>${r.stepsVi.map(s=>`<li>${e(s)}</li>`).join('')}</ol>`;
}
function source(item){
  const h=db.hunts[item.id],mob=materials[item.mob];
  if(h)return `<p><strong>${e(h.name)}</strong> · ${e(mob)}</p>
    <p>Xuất hiện khi đủ điều kiện, chưa dò <b>${pct(h.untrackedPct)}</b> · Rơi khi hạ <b>${pct(h.ingredientPct)}</b></p>
    ${box('Chi tiết săn',`<p>${e(h.hp)} HP cơ sở · Vùng nghỉ ${h.restSeconds/60} phút.</p>
    <p>Nhóm DS${e(h.ds)} có ${e(h.candidates)} biến thể, tỉ lệ xuất hiện chung ${pct(h.tierRollPct)}.</p>
    <p>${pct(h.dirtyTraitPct)} nhận đặc tính ô nhiễm thay nguyên liệu. Nhận thêm ${e(h.fragmentCount)} mảnh và có ${pct(h.manuscriptPct)} cơ hội nhận bản thảo riêng.</p>`)}`;
  let text='';
  if(item.route==='craft'&&materials[item.material]){
    text=`<p>Ghép ${e(item.amount)} ${e(materials[item.material])} với 1 chai thủy tinh.</p>`;
  }else if(mob&&item.chancePct!=null){
    text=`<p>Hạ ${e(mob)} · Tỉ lệ rơi <b>${pct(item.chancePct)}</b></p>`;
  }
  if(item.extra&&item.extraPct!=null){
    const fish=item.extra==='fish';
    text+=box(`${fish?'Câu cá':'Thu hoạch'} · ${pct(item.extraPct)} cơ bản`,
      `<p>Tỉ lệ nhận thêm mỗi lần đủ điều kiện theo bậc của ${fish?'Thủy Thủ':'Người Trồng Trọt'}</p>
      <div class="gr-bands">${[1.1,1.2,1.3,1.45,1.6].map((n,i)=>`<span>DS${9-i} · ${pct(n*item.extraPct)}</span>`).join('')}</div>`);
  }
  return text;
}
const prepNames={'solar-water':'Nước Mặt Trời','dragon-breath':'Hơi Thở Rồng'};
function ingredient(item,showUse=false){
  const r=db.recipes[item.recipe];
  const uses=Object.entries(db.preparations).filter(([,v])=>Object.values(v.ingredients).some(i=>i.item==='lotm:'+item.id));
  return source(item)+(showUse?`<p>Ma dược · ${link(pathFor(r.path),r.ds)}</p>`:'')+
    (uses.length?`<p>Cũng dùng cho ${uses.map(([k])=>e(prepNames[k])).join(', ')}.</p>`:'');
}
function recipe(r){
  const key=`lotm:${db.release}:${e(r.path)}:${e(r.ds)}:`;
  const lines=Object.entries(r.parts).map(([id,n])=>[db.ingredients[id],n]);
  const group=main=>lines.filter(([item])=>item.primary===main).map(([item,n])=>
    `<div class="gr-part"><label><input type="checkbox" data-key="${e(key+item.id)}" ${read(key+item.id)==='1'?'checked':''}>
    <span>${e(item.name)}</span>${n>1?`<b>×${e(n)}</b>`:''}</label>${box('Cách kiếm',source(item))}</div>`).join('');
  return `<section class="gr-recipe">
    <div class="gr-progress-row"><span role="status"></span><button type="button" data-clear>Đặt lại</button></div>
    <progress aria-label="Nguyên liệu đã đánh dấu" max="${lines.length}" value="0"></progress>
    <small>${lines.every(([,n])=>n===1)?'Mỗi món 1 phần cho 1 lọ.':'Định lượng cho 1 lọ.'} Dấu tích lưu trên trình duyệt này.</small>
    <label class="gr-clean"><input type="checkbox" data-clean data-key="${e(key)}clean" ${read(key+'clean')==='1'?'checked':''}> Dùng 1 đặc tính tinh khiết đúng nghề và bậc thay nhóm chính</label>
    <div data-main><h4>Nguyên liệu chính</h4>${group(true)}</div><h4>Nguyên liệu phụ</h4>${group(false)}
    ${box('Học công thức và pha tại vạc',guide(1))}
    ${box('Điều kiện uống',r.ds===5?ritual(pathFor(r.path)):guide(0))}
  </section>`;
}
function update(section){
  section.querySelector('[data-main]').hidden=section.querySelector('[data-clean]').checked;
  const inputs=[...section.querySelectorAll('.gr-part input')].filter(i=>!i.closest('[hidden]'));
  const done=inputs.filter(i=>i.checked).length;
  const meter=section.querySelector('progress');
  meter.max=inputs.length;
  meter.value=done;
  section.querySelector('[role=status]').textContent=`Đã chuẩn bị ${done}/${inputs.length} loại`;
}
export function progress(id,ds){
  if(!db)return '';
  const p=pathFor(id),t=p.tiers.find(t=>t.ds===ds);
  const resume=$('grResume');
  if(resume)resume.innerHTML='Tiếp tục '+link(p,ds);
  save('lotm:035:last',id+'/'+ds);
  const quests=t.quests.map(q=>`<h4>${e(q.title)}</h4><p>${e(q.description)}</p>
    ${q.objectives.map(o=>`<p>${e(t.acting.find(a=>a.id===o.rule)?.title||'Mục tiêu')} × ${e(o.amount)}</p>`).join('')}`).join('');
  return `<div class="gr-progress">
    ${box('Ma dược DS'+ds+' · '+Object.keys(db.recipes[t.recipe].parts).length+' món',recipe(db.recipes[t.recipe]))}
    ${box('Nhiệm vụ DS'+ds+' · '+t.quests.length,quests||'<p>Chưa có nhiệm vụ riêng.</p>')}
    ${ds<=6?box('Điều kiện và nghi thức lên DS5',ritual(p)):''}
    ${ds>5?`<p>Chuẩn bị tiếp · ${link(p,ds-1)}</p>`:'<p>DS5 là bậc cao nhất trong bản 035.</p>'}
  </div>`;
}
export function initProgress(root){
  if(root.dataset.openRecipe){
    const recipeBox=root.querySelector('.gr-box');
    if(recipeBox){
      recipeBox.open=true;
      requestAnimationFrame(()=>recipeBox.scrollIntoView({block:'start',behavior:'instant'}));
    }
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
  const info=[];
  if(s['cooldown-floor']&&s['cooldown-floor']!==s.cooldown)info.push('Hồi tối thiểu '+cooldownLabel(s['cooldown-floor']));
  if(s.upkeep?.spirituality!=null){
    const raw=String(s.upkeep.spirituality);
    const rate=raw.includes('/ power()')?'Linh tính tùy sức mạnh':costLabel(s.upkeep);
    info.push(`Duy trì · ${e(rate)} mỗi giây`);
  }
  for(const c of s.conditions||[]){
    if(c.time)info.push(c.time==='night'?'Chỉ dùng ban đêm':'Chỉ dùng ban ngày');
    if(c['in-water'])info.push('Cần ở dưới nước');
    if(c['target-kind']==='undead')info.push('Mục tiêu là sinh vật bất tử');
    if(materials[c['has-item']])info.push('Cần có '+materials[c['has-item']]);
  }
  return info.length?`<p class="gr-condition">${info.map(e).join(' · ')}</p>`:'';
}
function compare(p){
  return `<article class="gr-entry"><h3>${link(p,9)}</h3><b>Hạng ${e(p.rank)} · ${e(p.score.toLocaleString('vi-VN'))}/10</b><p>${e(p.role)} · ${e(p.tip)}</p>
  ${Object.entries(db.ratingLabelsVi).map(([k,v])=>`<div class="gr-rating">${e(v)} <meter min="0" max="10" value="${e(p.ratings[k])}"></meter> ${e(p.ratings[k])}</div>`).join('')}
  <p>Hạn chế · ${e(p.limit)}</p></article>`;
}
export function mountGuide(guide,labels){
  db=guide;
  materials=labels.materials;
  const names=labels.names;
  for(const item of Object.values(db.ingredients)){
    item.originalName=item.name;
    item.name=names[item.id]||item.name;
  }
  const host=$('grimoire');
  const paths=options(db.paths.map(p=>[p.id,p.name]));
  const modes={parts:'Nguyên liệu',recipes:'Ma dược',hunt:'Sổ săn',extra:'Câu cá & thu hoạch',prep:'Chế phẩm',tasks:'Nhiệm vụ',ritual:'Nghi thức',compare:'So nghề',help:'Cách chơi'};
  const last=read('lotm:035:last')?.split('/');
  host.innerHTML=`<div class="pw-section-head"><h2>Sổ tay phi phàm</h2><span id="grResume">${last&&pathFor(last[0])&&/^[5-9]$/.test(last[1])?'Tiếp tục '+link(pathFor(last[0]),last[1]):''}</span></div>
  <div class="gr-tabs">${Object.entries(modes).map(([k,v])=>`<button type="button" data-mode="${k}">${v}</button>`).join('')}</div>
  <div class="gr-tools"><label>Tìm kiếm<input id="grQuery" type="search" placeholder="Tên món, quái, vật liệu…"></label>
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
      if(mode==='recipes'){
        rows.push(()=>`<a class="gr-formula" href="#${e(p.id)}/${e(n)}" data-brew><b>DS${e(n)}</b>
          <span>${e(title)}${p.name===title?'':`<small>${e(p.name)}</small>`}</span>${html()}<span aria-hidden="true">›</span></a>`);
        return;
      }
      rows.push(()=>`<article class="gr-entry">${p&&mode!=='recipes'?link(p,n):''}<h3>${e(title)}</h3>${html()}</article>`);
    }
    if(['parts','hunt','extra'].includes(mode)){
      const items=Object.values(db.ingredients).sort((a,b)=>{
        const x=db.recipes[a.recipe],y=db.recipes[b.recipe];
        return x.path.localeCompare(y.path)||y.ds-x.ds||Number(b.primary)-Number(a.primary)||a.id.localeCompare(b.id);
      });
      if(mode==='hunt')items.sort((a,b)=>a.route.localeCompare(b.route));
      for(const item of items){
        const r=db.recipes[item.recipe],h=db.hunts[item.id];
        if(mode==='hunt'&&(!item.mob||route.value&&item.mob!==route.value))continue;
        if(mode==='extra'&&(!item.extra||route.value&&item.extra!==route.value))continue;
        if(mode==='parts'&&route.value&&item.route!==route.value)continue;
        add(pathFor(r.path),r.ds,h&&mode==='hunt'?h.name:item.name,[item.name,item.id,item.source,item.mob,item.material,materials[item.material],materials[item.mob],item.originalName,h?.name].join(' '),
          ()=>`<p>${h&&mode==='hunt'?e(item.name)+' · ':''}${item.primary?'Nguyên liệu chính':'Nguyên liệu phụ'}</p>${ingredient(item)}`);
      }
    }else if(mode==='prep'){
      list.innerHTML=Object.entries(db.preparations).map(([id,prep])=>{
        const steps=prep.shape.map(row=>[...row].map(symbol=>{
          const part=prep.ingredients[symbol];
          if(!part)return '<span></span>';
          const item=db.ingredients[part.item?.replace(/^lotm:/,'')];
          return `<span>${e(item?.name||materials[part.material])}</span>`;
        }).join('')).join('');
        return `<article class="gr-entry"><h3>${e(prepNames[id])}</h3><p>Chế phẩm chiến đấu của Mặt Trăng · Không dùng để thăng cấp.</p>
          <div class="gr-shape">${steps}</div>
          ${Object.values(prep.ingredients).filter(i=>i.item).map(i=>{
            const item=db.ingredients[i.item.replace(/^lotm:/,'')];
            return box(item.name,ingredient(item,true));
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
        $('grRanking').innerHTML=sorted.map(p=>`<div class="gr-rank"><b>#${1+sorted.findIndex(other=>value(p)===value(other))}</b> ${link(p,9)} <span>${e(p.role)}</span> <b>${e(value(p).toLocaleString('vi-VN'))}</b></div>`).join('')||'Không có nghề phù hợp.';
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
            ()=>`<small>${Object.keys(r.parts).length} món</small>`);
          if(mode==='tasks')for(const quest of t.quests)add(p,t.ds,quest.title,quest.description+quest.id,()=>`<p>${e(quest.description)}</p>`);
        }
      }
    }
    list.classList.toggle('gr-by-path',mode==='recipes'&&!q.value.trim()&&!ds.value);
    const special=['help','compare','prep'].includes(mode);
    $('grCount').textContent=special?'':rows.length?`${rows.length} kết quả · Bản 035`:'Không tìm thấy. Thử đặt lại bộ lọc nhé.';
    if(!special)list.innerHTML=rows.slice(0,limit).map(fn=>fn()).join('');
    $('grHelp').innerHTML=mode==='hunt'?box('Cách dò quái và thời gian nghỉ',guide(2)):mode==='extra'?box('Điều kiện nhận thưởng và xác suất mảnh',guide(3)):'';
    $('grMore').hidden=rows.length<=limit;
  }
  function select(key){
    if(key!==mode)q.value='';
    mode=key;
    list.classList.toggle('gr-formulas',mode==='recipes');
    host.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===key)));
    const filters={hunt:Object.keys(db.mobs).map(k=>[k,materials[k]]).sort((a,b)=>a[1].localeCompare(b[1],'vi')),parts:[['craft','Bàn chế'],['kill','Quái thường'],['hunt','Quái đặc biệt']],extra:[['fish','Câu cá'],['harvest','Thu hoạch']]};
    route.innerHTML='<option value="">Tất cả</option>'+options(filters[key]||[]);
    route.parentElement.hidden=!filters[key];
    ds.parentElement.hidden=key==='ritual';
    if(key==='ritual')ds.value='';
    host.querySelector('.gr-tools').hidden=['help','compare','prep'].includes(key);
    limit=mode==='recipes'?15:6;render();
  }
  host.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>select(b.dataset.mode));
  for(const field of [q,path,ds,route])field.oninput=()=>{limit=mode==='recipes'?15:6;render()};
  $('grReset').onclick=()=>{q.value=path.value=ds.value=route.value='';limit=mode==='recipes'?15:6;render()};
  $('grMore').onclick=()=>{limit+=mode==='recipes'?15:12;render()};
  host.addEventListener('click',event=>{
    if(event.target.closest('[data-brew]'))document.getElementById('pathwayDetail').dataset.openRecipe='yes';
  });
  document.querySelectorAll('[data-quick]').forEach(a=>a.addEventListener('click',()=>{
    q.value=path.value=ds.value='';select(a.dataset.quick);
  }));
  select(mode);
}
