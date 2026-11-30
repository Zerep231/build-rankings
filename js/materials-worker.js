import { Schematic } from "../assets/vendor/nucleation-0.14.1/index.bundle.mjs";
import { inspectMaterials } from "./materials.js";

self.addEventListener("message",({data})=>{
  try {
    const source=Schematic.fromDataBounded(new Uint8Array(data),"");
    self.postMessage({stage:"Đang đếm khối và lập danh sách vật liệu…"});
    const analysis=inspectMaterials(source);
    self.postMessage({stage:"Đang tạo tệp Litematica…"});
    const result=source.toLitematicBytes();
    const bytes=new Uint8Array(result.len());
    if(!bytes.length || result.copyInto(0,bytes)!==bytes.length) throw new Error("Incomplete output");
    self.postMessage({bytes:bytes.buffer,analysis},[bytes.buffer]);
  } catch(error) {
    self.postMessage({error:/^Công trình vượt giới hạn|^Không đọc đủ|^Tệp chứa mã/.test(error.message)
      ? error.message : "Không đọc được tệp hoặc công trình vượt giới hạn xử lý. Hãy kiểm tra định dạng và thử tệp nhỏ hơn."});
  }
},{once:true});
self.postMessage({ready:true});
