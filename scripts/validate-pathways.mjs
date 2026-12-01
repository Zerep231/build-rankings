import fs from 'node:fs/promises';
import { validatePathways,dataWarnings } from '../js/pathways-data.js';
try {
  const data=JSON.parse(await fs.readFile(new URL('../data/pathways.json',import.meta.url),'utf8'));
  const display=JSON.parse(await fs.readFile(new URL('../data/pathways-display.json',import.meta.url),'utf8'));
  const errors=validatePathways(data);
  if(!Array.isArray(display.order)||!display.pathways||!Array.isArray(display.concepts)) errors.push('pathways-display.json: thiếu order, pathways hoặc concepts.');
  for(const id of display.order||[]) if(!Object.hasOwn(data,id)) errors.push(`pathways-display.json: order tham chiếu Con Đường không tồn tại: ${id}`);
  if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
  else {
    const paths=Object.values(data),seqs=paths.flatMap(p=>p.seqs);
    console.log(`Hợp lệ: ${paths.length} Con Đường, ${seqs.length} mốc Danh sách, ${seqs.reduce((n,s)=>n+s.abilities.length,0)} kỹ năng.`);
    for(const warning of dataWarnings(data))console.warn('Cần xem lại: '+warning);
  }
} catch(error){console.error('Không đọc được JSON: '+error.message);process.exitCode=1;}
