import { $, escapeHTML, avatar, formatBP, friendlyError, rankPlayers } from "./lib.js";

async function all(client,table,order) {
  const rows=[];
  for(let from=0;;from+=1000) {
    const {data,error}=await client.from(table).select("*").order(order,{ascending:true}).range(from,from+999);
    if(error)throw error;
    rows.push(...data);if(data.length<1000)return rows;
  }
}
export async function playerDirectory(client,history) {
  const [presence,online,servers]=await Promise.all([
    all(client,"bp_server_presence","server_id"),all(client,"bp_online_players","player_uuid"),all(client,"bp_sync_servers","id"),
  ]);
  const enabled=new Set(servers.filter(s=>s.enabled).map(s=>s.id));
  const fresh=new Set(presence.filter(s=>enabled.has(s.server_id) && Date.now()-Date.parse(s.received_at)<=90000 && Date.parse(s.received_at)<=Date.now()+5000).map(s=>s.server_id));
  const scores=rankPlayers(history);
  const totals=new Map(scores.map(p=>[p.name.toLowerCase(),p]));
  const players=online.filter(p=>fresh.has(p.server_id)).map(p=>({name:p.player_name,uuid:p.player_uuid,serverId:p.server_id,online:true,expiresAt:Date.parse(presence.find(s=>s.server_id===p.server_id).received_at)+90000,total:totals.get(p.player_name.toLowerCase())?.total||0,count:totals.get(p.player_name.toLowerCase())?.count||0,hasHistory:totals.has(p.player_name.toLowerCase())}));
  for(const p of scores) if(!players.some(x=>x.name.toLowerCase()===p.name.toLowerCase())) players.push({...p,online:false,hasHistory:true});
  return {players,fresh: fresh.size>0};
}

/** Search results are explicit buttons: typing never silently picks a player. */
export function createPlayerPicker(inputId, mode, onSelect=()=>{}) {
  const input=$(inputId);
  input.autocomplete="off";
  const results=document.createElement("div");results.className="player-picker-results";results.id=inputId+"Results";
  results.setAttribute("role","group");results.setAttribute("aria-label","Chọn nhân vật");
  const status=document.createElement("p");status.className="field-hint";status.setAttribute("role","status");
  const selection=document.createElement("p");selection.className="player-selection hide";selection.setAttribute("role","status");
  input.insertAdjacentElement("afterend",results);results.after(status,selection);
  input.setAttribute("aria-controls",results.id);
  let directory={players:[],fresh:false},chosen=null;
  function valid(row) {return Boolean(row && (mode()!=="new" || (row.online && row.expiresAt>Date.now())));}
  function render() {
    const query=input.value.trim().toLowerCase();
    const choices=directory.players.filter(p=>(mode()!=="new" || (p.online && p.expiresAt>Date.now())) && (mode()!=="totals" || p.hasHistory) && (!query || p.name.toLowerCase().includes(query)))
      .sort((a,b)=>Number(b.online)-Number(a.online)||a.name.localeCompare(b.name));
    status.textContent=!directory.fresh ? "Chưa có danh sách online mới. Bạn vẫn sửa được người đã có điểm." : `${choices.length} nhân vật phù hợp. Bấm chọn đúng tên trước khi lưu.`;
    results.innerHTML=chosen ? "" : choices.slice(0,50).map(p=>`<button class="btn player-choice" type="button" data-pick-player="${escapeHTML(p.name)}" data-pick-server="${escapeHTML(p.serverId||"")}">${avatar(p.name,28)}<span><b>${escapeHTML(p.name)}</b> · ${p.online?"Online":"Offline"}<br>${formatBP(p.total||0)} BP · ${p.count||0} công trình${p.serverId?` · server ${escapeHTML(p.serverId.slice(0,8))}`:""}</span></button>`).join("");
    if(choices.length>50 && !chosen)status.textContent="Có nhiều kết quả. Nhập thêm tên để tìm chính xác.";
    selection.classList.toggle("hide",!chosen);
    selection.textContent=chosen ? `Đang ${mode()==="new"?"chấm":"sửa"} cho ${chosen.name} · ${chosen.online?"Online":"Offline"} · ${formatBP(chosen.total||0)} BP · ${chosen.count||0} công trình` : "";
  }
  input.addEventListener("input",()=>{chosen=null;onSelect(null);render();});
  results.addEventListener("click",event=>{
    const button=event.target.closest("[data-pick-player]");if(!button)return;
    chosen=directory.players.find(p=>p.name===button.dataset.pickPlayer && (p.serverId||"")===button.dataset.pickServer);
    input.value=chosen.name;render();onSelect(chosen);
  });
  return {
    selected:()=>valid(chosen)?chosen:null,
    update(next) {
      directory=next;
      if(chosen) {
        const latest=directory.players.find(p=>p.name.toLowerCase()===chosen.name.toLowerCase() && (!chosen.serverId || p.serverId===chosen.serverId));
        if(!valid(latest)) {chosen=null;onSelect(null);} else chosen={...chosen,online:latest.online,expiresAt:latest.expiresAt};
      }
      render();
    },
    choose(row) {chosen=directory.players.find(p=>p.name.toLowerCase()===row.name.toLowerCase() && (!row.serverId || p.serverId===row.serverId))||row;input.value=row.name;render();onSelect(chosen);},
    clear() {chosen=null;input.value="";render();onSelect(null);},
    fail(error) {directory={players:directory.players.map(p=>({...p,online:false})),fresh:false};if(chosen)chosen={...chosen,online:false,expiresAt:0};if(mode()==="new"){chosen=null;onSelect(null);}render();status.textContent=friendlyError(error);},
  };
}
