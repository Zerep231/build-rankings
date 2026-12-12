import {escapeHTML as esc} from './pathways-data.js';
import {pathwaySigil} from './pathways-icons.js';

// Only bundled assets are accepted, even when presentation JSON is edited.
export function pathwaySymbol(path,profile={},eager=false) {
  const src=profile.symbol?.src;
  if(!profile.symbol?.medallion && /^assets\/pathways\/[a-z0-9_-]+\.png$/.test(src)){
    return `<span class="pw-glyph pw-icon-${esc(path.id)}" aria-hidden="true"></span>`;
  }
  return typeof src==='string'&&/^assets\/pathways\/[a-z0-9_-]+\.png$/.test(src)
    ? `<img class="pw-symbol-image${profile.symbol.medallion?' pw-medallion':''}" src="${src}" width="${profile.symbol.medallion?512:384}" height="${profile.symbol.medallion?512:384}" alt="" loading="${eager?'eager':'lazy'}" decoding="async">`
    : pathwaySigil(path.emblem);
}

export function mountOrbit(paths,profiles) {
  const root=document.getElementById('pathwayOrbitButtons');
  if(!root||!paths.length)return;
  let selected=0;
  const light=id=>`var(--pw-${id},var(--pw-metal))`;
  root.innerHTML=paths.map((p,i)=>`<button type="button" class="pw-orbit-node" data-orbit-index="${i}" aria-label="Xem trước ${esc(p.vi)}" aria-pressed="${i===0}" tabindex="${i===0?0:-1}"><span class="pw-node-symbol">${pathwaySymbol(p,profiles[p.id],true)}</span><span class="pw-node-label">${esc(p.vi)}</span></button>`).join('');
  const buttons=[...root.children];
  const map=root.parentElement.querySelector('.pw-constellation');
  const points=paths.map((_,i)=>{
    const angle=2*Math.PI*i/paths.length-Math.PI/2;
    return [50+46*Math.cos(angle),50+44*Math.sin(angle)];
  });
  if(map){
    const outline=points.map(point=>point.join(',')).join(' ');
    map.innerHTML='<g><polygon class="pw-constellation-outline" points="'+outline+'"/>'+points.map(([x,y])=>`<line class="pw-constellation-ray" x1="50" y1="50" x2="${x}" y2="${y}" pathLength="1"/>`).join('')+'</g>';
  }
  const rays=map?[...map.querySelectorAll('.pw-constellation-ray')]:[];
  buttons.forEach((button,i)=>{
    const [x,y]=points[i];
    button.style.setProperty('--orbit-x',`${x}%`);
    button.style.setProperty('--orbit-y',`${y}%`);
    button.style.setProperty('--node-color',light(paths[i].id));
    button.style.setProperty('--arrival',`${Math.min(i*45,500)}ms`);
    button.addEventListener('click',()=>select(i));
  });
  // Future large catalogues retain readable, usable targets instead of overlapping.
  root.parentElement.classList.toggle('pw-orbit-expanded',paths.length>16);
  // Travel in fractional slots along the ellipse. Keep labels upright and
  // start every new movement from the actual position, including mid-turn.
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const compact=matchMedia('(max-width: 760px)');
  let position=0,animation=0;
  function layout(turn){
    position=turn;
    if(compact.matches||paths.length>16)return;
    const angle=turn*2*Math.PI/paths.length;
    const cos=Math.cos(angle),sin=Math.sin(angle);
    buttons.forEach((button,i)=>{
      const x=points[i][0]-50,y=points[i][1]-50;
      button.style.setProperty('--orbit-x',(50+x*cos-y*sin*46/44)+'%');
      button.style.setProperty('--orbit-y',(50+y*cos+x*sin*44/46)+'%');
    });
    // Scale rotation to the SVG's unequal radii before viewport stretching.
    map?.firstElementChild?.setAttribute('transform',
      `translate(50 50) scale(46 44) rotate(${angle*180/Math.PI}) scale(${1/46} ${1/44}) translate(-50 -50)`);
  }
  function rotateToSelection(){
    cancelAnimationFrame(animation);
    const start=position;
    const count=paths.length;
    const delta=Math.round((start+selected)/count)*count-selected-start;
    const finish=()=>layout((start+delta)%count);
    if(reduced.matches||compact.matches||Math.abs(delta)<.001)return finish();
    const duration=380+Math.sqrt(Math.abs(delta))*170;
    const begin=performance.now();
    function tick(now){
      const t=Math.max(0,(now-begin)/duration);
      if(t>=1)return finish();
      layout(start+delta*(1-Math.pow(1-t,4)*(1+4*t)));
      animation=requestAnimationFrame(tick);
    }
    animation=requestAnimationFrame(tick);
  }
  for(const query of [compact,reduced])query.addEventListener('change',rotateToSelection);
  function select(index,focus=false) {
    selected=(index+paths.length)%paths.length;
    rotateToSelection();
    buttons.forEach((button,i)=>{button.setAttribute('aria-pressed',String(i===selected));button.tabIndex=i===selected?0:-1;});
    rays.forEach((ray,i)=>ray.classList.toggle('is-active',i===selected));
    const path=paths[selected],profile=profiles[path.id]||{};
    const level=Math.max(...path.seqs.map(s=>s.seq));
    const preview=document.getElementById('pathwayPreview');
    preview.innerHTML=`<span class="pw-preview-symbol">${pathwaySymbol(path,profile,true)}</span><p class="pw-preview-style">${esc(profile.style||'CON ĐƯỜNG CỦA SERVER')}</p><h2>${esc(path.vi)}</h2>${profile.pathwayName||path.en?`<p class="pw-preview-english" lang="en">${esc(profile.pathwayName||path.en)}</p>`:''}<p class="pw-preview-summary">${esc(path.desc_vi?.trim()||profile.summary||'Khám phá kỹ năng và cách nhập vai của Con Đường này.')}</p><a class="pw-preview-link" href="#${path.id}/${level}">Khám phá kỹ năng <span aria-hidden="true">↗</span></a>`;
    preview.style.setProperty('--selected-color',light(path.id));
    const frame=root.parentElement;
    frame.style.setProperty('--selected-color',light(path.id));
    const motion=!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(motion){
      rays.forEach(ray=>ray.getAnimations().forEach(animation=>animation.cancel()));
      rays[selected]?.animate([{strokeDashoffset:1,opacity:.1},{strokeDashoffset:0,opacity:.9}],{duration:520,easing:'cubic-bezier(.22,.75,.3,1)'});
      buttons[selected].querySelector('.pw-node-symbol')?.animate([{scale:.87},{scale:1.12,offset:.65},{scale:1}],{duration:360,easing:'ease-out'});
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
