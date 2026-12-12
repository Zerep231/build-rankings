import {escapeHTML as esc} from './pathways-data.js';
import {pathwaySigil} from './pathways-icons.js';

// Only bundled assets are accepted, even when presentation JSON is edited.
export function pathwaySymbol(path,profile={},eager=false) {
  const src=profile.symbol?.src;
  return typeof src==='string'&&/^assets\/pathways\/[a-z0-9_-]+\.png$/.test(src)
    ? `<img class="pw-symbol-image${profile.symbol.pixelArt?' pw-symbol-pixel':''}" src="${src}" width="${profile.symbol.pixelArt?64:384}" height="${profile.symbol.pixelArt?64:384}" alt="" loading="${eager?'eager':'lazy'}" decoding="async">`
    : pathwaySigil(path.emblem);
}

export function mountOrbit(paths,profiles) {
  const root=document.getElementById('pathwayOrbitButtons');
  if(!root||!paths.length)return;
  let selected=0;
  const colors={violet:'#c6a4ff',gold:'#e5c879',ember:'#ff9a79',night:'#a5baff',tide:'#80dfcf',rose:'#f5a4d2'};
  root.innerHTML=paths.map((p,i)=>`<button type="button" class="pw-orbit-node" data-orbit-index="${i}" aria-label="Xem trước ${esc(p.vi)}" aria-pressed="${i===0}" tabindex="${i===0?0:-1}"><span class="pw-node-symbol">${pathwaySymbol(p,profiles[p.id],true)}</span><span class="pw-node-label">${esc(p.vi)}</span></button>`).join('');
  const buttons=[...root.children];
  buttons.forEach((button,i)=>{
    const angle=2*Math.PI*i/paths.length-Math.PI/2;
    button.style.setProperty('--orbit-x',`${50+46*Math.cos(angle)}%`);
    button.style.setProperty('--orbit-y',`${50+44*Math.sin(angle)}%`);
    button.style.setProperty('--node-color',colors[profiles[paths[i].id]?.tone]||colors.violet);
    button.style.setProperty('--arrival',`${Math.min(i*45,500)}ms`);
    button.addEventListener('click',()=>select(i));
  });
  // Future large catalogues retain readable, usable targets instead of overlapping.
  root.parentElement.classList.toggle('pw-orbit-expanded',paths.length>16);
  function select(index,focus=false) {
    selected=(index+paths.length)%paths.length;
    buttons.forEach((button,i)=>{button.setAttribute('aria-pressed',String(i===selected));button.tabIndex=i===selected?0:-1;});
    const path=paths[selected],profile=profiles[path.id]||{};
    const level=Math.max(...path.seqs.map(s=>s.seq));
    const preview=document.getElementById('pathwayPreview');
    preview.innerHTML=`<span class="pw-preview-symbol">${pathwaySymbol(path,profile,true)}</span><p class="pw-preview-style">${esc(profile.style||'CON ĐƯỜNG CỦA SERVER')}</p><h2>${esc(path.vi)}</h2><p class="pw-preview-english" lang="en">${esc(path.en||path.id)}</p><p class="pw-preview-summary">${esc(path.desc_vi?.trim()||profile.summary||'Khám phá kỹ năng và cách nhập vai của Con Đường này.')}</p><a class="pw-preview-link" href="#${path.id}/${level}">Khám phá kỹ năng <span aria-hidden="true">↗</span></a>`;
    preview.style.setProperty('--selected-color',colors[profile.tone]||colors.violet);
    const frame=root.parentElement;
    frame.style.setProperty('--selected-color',colors[profile.tone]||colors.violet);
    const motion=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(motion){
      preview.querySelector('.pw-preview-symbol')?.animate([{opacity:.45,scale:.88},{opacity:1,scale:1}],{duration:360,easing:'cubic-bezier(.2,.7,.2,1)'});
      preview.querySelectorAll('h2,p,a').forEach((item,i)=>item.animate([{opacity:.15,translate:'0 7px'},{opacity:1,translate:'0 0'}],{duration:240,delay:Math.min(i*24,85),easing:'ease-out',fill:'backwards'}));
      const glow=frame.querySelector('.pw-orbit-glow');
      glow?.getAnimations().forEach(animation=>animation.cancel());
      glow?.animate([{opacity:.8,scale:.94},{opacity:.28,scale:1.04}],{duration:460,easing:'ease-out'});
    }
    document.getElementById('pathwayOrbitPosition').textContent=`${String(selected+1).padStart(2,'0')} / ${paths.length}`;
    if(focus)buttons[selected].focus({preventScroll:true});
  }
  root.onkeydown=event=>{
    const rowStep=window.matchMedia('(max-width: 760px)').matches?4:1;
    const keys={ArrowRight:1,ArrowDown:rowStep,ArrowLeft:-1,ArrowUp:-rowStep};
    if(event.key in keys){event.preventDefault();select(selected+keys[event.key],true);}
    else if(event.key==='Home'||event.key==='End'){event.preventDefault();select(event.key==='Home'?0:paths.length-1,true);}
  };
  document.getElementById('pathwayPrevious').onclick=()=>select(selected-1);
  document.getElementById('pathwayNext').onclick=()=>select(selected+1);
  select(0);
}
