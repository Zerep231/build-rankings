import {SUPABASE} from '../data/config.js';
import {validatePathways} from './pathways-data.js';

// Load a complete release so that a recipe never points into a different version.
function validate(row) {
  const {pathways,presentation,guide,labels}=row;
  if(guide.release!=='035'||validatePathways(pathways).length||
     guide.paths.length!==16||!labels.names||!labels.materials||
     Object.keys(guide.ingredients).length!==477||Object.keys(guide.recipes).length!==80)
    throw Error('Incomplete LOTM 035');
  for(const path of guide.paths){
    if(!pathways[path.id]||!presentation.pathways[path.id]||path.tiers.length!==5)
      throw Error('Missing pathway');
    for(const tier of path.tiers){
      const recipe=guide.recipes[tier.recipe];
      if(recipe.path!==path.id||recipe.ds!==tier.ds||
         !pathways[path.id].seqs.some(s=>s.seq===tier.ds)||
         tier.skills.some(id=>!guide.skills[id])||
         Object.keys(recipe.parts).some(id=>guide.ingredients[id]?.recipe!==tier.recipe))
        throw Error('Missing recipe or skill');
    }
  }
  return row;
}

async function bundled(name){
  const response=await fetch(new URL('../data/'+name+'.json',import.meta.url),{cache:'no-cache'});
  if(!response.ok)throw Error(name);
  return response.json();
}

export async function loadRelease(){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),6000);
  try{
    const url=new URL('/rest/v1/lotm_releases',SUPABASE.url);
    url.searchParams.set('release','eq.035');
    url.searchParams.set('select','pathways,presentation,guide,labels');
    const response=await fetch(url,{
      headers:{apikey:SUPABASE.anonKey},signal:controller.signal,cache:'no-store'
    });
    if(!response.ok)throw Error('LOTM release unavailable');
    const [row]=await response.json();
    return validate(row);
  }catch{
    const [pathways,presentation,guide,labels]=await Promise.all([
      bundled('pathways'),bundled('pathways-display'),bundled('lotm-035'),import('./lotm-names.js')
    ]);
    return validate({pathways,presentation,guide,labels,offline:true});
  }finally{
    clearTimeout(timer);
  }
}
