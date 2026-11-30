const AIR = new Set(["minecraft:air", "minecraft:cave_air", "minecraft:void_air"]);
const SPECIAL = /^(water|lava|bubble_column|fire|soul_fire|nether_portal|end_portal|end_gateway|piston_head|moving_piston|farmland|dirt_path|frosted_ice|powder_snow|cave_vines|cave_vines_plant|big_dripleaf_stem|tall_seagrass|seagrass|kelp_plant|light|barrier|structure_void|structure_block|jigsaw|command_block|chain_command_block|repeating_command_block)$/;
const NAMES = { stone:"Đá", cobblestone:"Đá cuội", dirt:"Đất", grass_block:"Khối cỏ", glass:"Kính", sand:"Cát", gravel:"Sỏi", oak_planks:"Ván gỗ sồi", oak_log:"Thân gỗ sồi", spruce_planks:"Ván gỗ vân sam", spruce_log:"Thân gỗ vân sam", torch:"Đuốc", redstone:"Bột redstone", string:"Sợi chỉ", snow:"Lớp tuyết", chest:"Rương", stone_bricks:"Gạch đá", bricks:"Gạch nung", iron_block:"Khối sắt", white_wool:"Len trắng" };
const ALIASES = { redstone_wire:"redstone", tripwire:"string", wall_torch:"torch", soul_wall_torch:"soul_torch", redstone_wall_torch:"redstone_torch", wheat:"wheat_seeds", carrots:"carrot", potatoes:"potato", beetroots:"beetroot_seeds", cocoa:"cocoa_beans", sweet_berry_bush:"sweet_berries", bamboo_sapling:"bamboo", melon_stem:"melon_seeds", attached_melon_stem:"melon_seeds", pumpkin_stem:"pumpkin_seeds", attached_pumpkin_stem:"pumpkin_seeds" };
export const MAX_CELLS = 8_000_000;
export const PLAN_KEY = "equal-survival-material-plans:v1";

export function materialName(id) {
  const [namespace, name] = id.split(":");
  return (namespace === "minecraft" && NAMES[name]) || name.replace(/_/g, " ").replace(/\b[a-z]/g, c => c.toUpperCase());
}

export function stackSize(id) {
  if (/(?:_bed|shulker_box)$/.test(id) || id === "minecraft:cake") return 1;
  if (/(?:_sign|_banner)$/.test(id)) return 16;
  return 64;
}

// Item estimates for ordinary placement. Entities, inventories and crafting are
// deliberately excluded. Unknown placement rules stay visible as review notes.
export function estimateMaterial(block, properties) {
  const [namespace, name] = block.split(":");
  const state = Object.fromEntries(properties || []);
  if (AIR.has(block)) return null;
  if (namespace !== "minecraft" || SPECIAL.test(name) || name.startsWith("potted_") || name.endsWith("_candle_cake")) return { review: true, id: block };
  if ((name.endsWith("_door") || ["sunflower","lilac","rose_bush","peony","tall_grass","large_fern","pitcher_plant"].includes(name)) && state.half === "upper") return null;
  if (name.endsWith("_bed") && state.part === "head") return null;
  let item = ALIASES[name] || name;
  item = item.replace(/_wall_hanging_sign$/, "_hanging_sign").replace(/_wall_sign$/, "_sign").replace(/_wall_banner$/, "_banner").replace(/_wall_head$/, "_head").replace(/_wall_skull$/, "_skull");
  let quantity = name.endsWith("_slab") && state.type === "double" ? 2 : 1;
  if (name === "snow") quantity = Number(state.layers || 1);
  if (name.endsWith("candle")) quantity = Number(state.candles || 1);
  if (name === "sea_pickle") quantity = Number(state.pickles || 1);
  if (name === "turtle_egg") quantity = Number(state.eggs || 1);
  if (name === "pink_petals" || name === "wildflowers") quantity = Number(state.flower_amount || 1);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 8) return { review:true, id:block };
  return { id:`minecraft:${item}`, quantity };
}

export function inspectMaterials(source) {
  const regions = JSON.parse(source.renderRegionsJson());
  const cells = regions.reduce((total, region) => total + region.length, 0);
  if (!Number.isSafeInteger(cells) || cells > MAX_CELLS) throw new Error("Công trình vượt giới hạn 8 triệu ô. Hãy chia thành tệp nhỏ hơn.");
  const materials = new Map();
  const review = new Map();
  let blocks = 0;
  for (const region of regions) {
    const counts = new Map();
    for (let offset = 0; offset < region.length; offset += 16384) {
      const indices = source.regionBlockIndices(region.name, offset, Math.min(16384, region.length - offset));
      if (indices.length !== Math.min(16384, region.length-offset)) throw new Error("Không đọc đủ dữ liệu khối của công trình.");
      for (const index of indices) counts.set(index, (counts.get(index) || 0) + 1);
    }
    for (const [index, count] of counts) {
      const state = region.palette[index];
      if (!state || !/^[a-z0-9_.-]+:[a-z0-9_/.-]+$/.test(state.name)) throw new Error("Tệp chứa mã khối không hợp lệ.");
      if (AIR.has(state.name)) continue;
      blocks += count;
      const estimate = estimateMaterial(state.name, state.properties);
      if (!estimate) continue;
      if (estimate.review) review.set(estimate.id, (review.get(estimate.id) || 0) + count);
      else materials.set(estimate.id, (materials.get(estimate.id) || 0) + estimate.quantity * count);
    }
  }
  const dimensions = source.dimensions();
  return {
    dimensions:[dimensions.x,dimensions.y,dimensions.z], blocks, regions:regions.length,
    materials:[...materials].map(([id,needed]) => ({id,needed,stack:stackSize(id)})).sort((a,b) => b.needed-a.needed || a.id.localeCompare(b.id)),
    review:[...review].map(([id,blocks]) => ({id,blocks})),
  };
}

export function availableNumber(value) {
  if (value === "") return 0;
  if (!/^\d+$/.test(String(value))) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number <= 999999999 ? number : null;
}

export function packing(quantity, size = 64, id = "") {
  if (!quantity) return "Đủ";
  if (id.endsWith("shulker_box")) return `${quantity} hộp (không xếp vào shulker)`;
  const boxes = Math.floor(quantity / (size * 27));
  const rest = quantity % (size * 27);
  const stacks = Math.floor(rest / size);
  const items = rest % size;
  return [boxes && `${boxes} shulker`, size > 1 && stacks && `${stacks} stack`, (size === 1 ? rest : items) && `${size === 1 ? rest : items} vật phẩm`].filter(Boolean).join(" + ");
}

export function planTotals(analysis, have) {
  let needed=0, ready=0, complete=0;
  for (const row of analysis.materials) {
    const amount = Math.min(row.needed, availableNumber(String(have[row.id] ?? 0)) || 0);
    needed += row.needed; ready += amount;
    if (amount === row.needed) complete++;
  }
  return { needed,ready,missing:needed-ready,complete,percent:needed ? Math.round(100*ready/needed) : 0 };
}

// Local browser storage is untrusted input too. Validate before rendering it.
export function readPlans(storage) {
  try {
    const plans=JSON.parse(storage.getItem(PLAN_KEY) || "[]");
    if (!Array.isArray(plans)) return [];
    return plans.slice(0,10).filter(plan => {
      const a=plan?.analysis;
      return /^[a-f0-9]{64}$/.test(plan?.id) && typeof plan.name === "string" && plan.name.length<=240
        && a && Array.isArray(a.dimensions) && a.dimensions.length===3 && a.dimensions.every(n=>Number.isSafeInteger(n)&&n>=0&&n<=2147483647)
        && Number.isSafeInteger(a.blocks) && a.blocks>=0 && a.blocks<=MAX_CELLS
        && Array.isArray(a.materials) && a.materials.length<=10000 && a.materials.every(row=>
          /^[a-z0-9_.-]+:[a-z0-9_/.-]+$/.test(row?.id) && Number.isSafeInteger(row.needed) && row.needed>0 && row.needed<=8*MAX_CELLS && [1,16,64].includes(row.stack))
        && Array.isArray(a.review) && a.review.length<=10000 && a.review.every(row=>/^[a-z0-9_.-]+:[a-z0-9_/.-]+$/.test(row?.id)&&Number.isSafeInteger(row.blocks)&&row.blocks>=0);
    }).map(plan=>({ ...plan,have:Object.fromEntries(plan.analysis.materials.map(row=>[row.id,availableNumber(String(plan.have?.[row.id]??0))||0])) }));
  } catch { return []; }
}

export function writePlan(storage, plan) {
  const plans = [plan,...readPlans(storage).filter(entry=>entry.id!==plan.id)].slice(0,10);
  storage.setItem(PLAN_KEY, JSON.stringify(plans));
  return plans;
}

export function materialsCSV(analysis, have) {
  const cell=value=>'"'+String(value).replace(/"/g,'""')+'"';
  const rows=[["Vật liệu","Cần","Đã có","Còn thiếu","Số vật phẩm/stack","Đóng gói phần còn thiếu"]];
  for (const row of analysis.materials) {
    const ready=availableNumber(String(have[row.id]??0))||0;
    const missing=Math.max(0,row.needed-ready);
    rows.push([row.id,row.needed,ready,missing,row.stack,packing(missing,row.stack,row.id)]);
  }
  return "\uFEFF"+rows.map(row=>row.map(cell).join(",")).join("\r\n");
}
