import { $, escapeHTML, formatBP, friendlyError } from "./lib.js";
import { createPlayerPicker } from "./players.js";

export function initAdminTotals(client,isAdmin,refresh) {
  let directory={players:[],fresh:false},prepared=null,pending=null;
  const picker=createPlayerPicker("totalPlayer",()=>"totals",(player)=>{
    prepared=null;$("totalPreview").classList.add("hide");
    for(const id of ["totalPoints","totalCount"]) $(id).disabled=!player;
    if(player) {$("totalPoints").value=player.total||0;$("totalCount").value=player.count||0;}
  });
  $("reloadPlayers").addEventListener("click",()=>refresh());
  $("playerTotalsRows").addEventListener("click",(event)=>{
    const name=event.target.closest("[data-edit-total]")?.dataset.editTotal;
    const player=directory.players.find(p=>p.hasHistory && p.name===name);
    if(player){picker.choose(player);$("totalPoints").focus();}
  });
  $("totalsForm").addEventListener("input",()=>{$("totalPreview").classList.add("hide");prepared=null;});
  $("totalsForm").addEventListener("submit",(event)=>{
    event.preventDefault();
    if(!isAdmin() || $("totalConfirm").disabled)return;
    const player=picker.selected();
    if(!player){$("totalStatus").textContent="Bấm chọn đúng một player đã có điểm trước nhé.";return;}
    const points=Number($("totalPoints").value),count=Number($("totalCount").value),reason=$("totalReason").value.trim();
    if(!Number.isFinite(points)||points<0||points>999999999.5||!Number.isInteger(points*2)||!Number.isInteger(count)||count<0||count>1000000||reason.length<3||reason.length>500){$("totalStatus").textContent="Kiểm tra BP theo bước 0.5, số công trình nguyên và lý do từ 3 đến 500 ký tự.";return;}
    prepared={p_player_name:player.name,p_target_points:points,p_target_count:count,p_expected_points:player.total||0,p_expected_count:player.count||0,p_reason:reason};
    $("totalPreviewText").textContent=`${player.name}: ${formatBP(player.total||0)} BP / ${player.count||0} công trình → ${formatBP(points)} BP / ${count} công trình. Lý do: ${reason}`;
    $("totalPreview").classList.remove("hide");$("totalConfirm").focus();
  });
  $("totalConfirm").addEventListener("click",async()=>{
    const button=$("totalConfirm");if(!prepared || !isAdmin() || button.disabled)return;
    const values={...prepared},fingerprint=JSON.stringify(values);
    if(pending?.fingerprint!==fingerprint)pending={fingerprint,id:crypto.randomUUID()};
    button.disabled=true;$("totalStatus").textContent="Đang lưu tổng…";
    try {
      const {error}=await client.rpc("set_bp_totals",{...values,p_operation_id:pending.id});if(error)throw error;
      pending=null;prepared=null;$("totalsForm").reset();picker.clear();
      $("totalStatus").textContent="Đã lưu tổng mới và lịch sử điều chỉnh. Công trình chấm tiếp theo sẽ tự cộng thêm.";
      await refresh();
    } catch(error) {$("totalStatus").textContent=friendlyError(error);if(error.code==="40001"){prepared=null;$("totalPreview").classList.add("hide");await refresh();picker.clear();}}
    finally {button.disabled=false;}
  });
  return {
    update(next){directory=next;picker.update(next);const seen=new Set();$("playerTotalsRows").innerHTML=next.players.filter(p=>p.hasHistory).filter(p=>{const k=p.name.toLowerCase();if(seen.has(k))return false;seen.add(k);return true;}).map(p=>`<div class="manage-row"><span><b>${escapeHTML(p.name)}</b> · ${p.online?"Online":"Offline"} · ${formatBP(p.total||0)} BP · ${p.count||0} công trình</span><button type="button" class="btn" data-edit-total="${escapeHTML(p.name)}">Sửa tổng</button></div>`).join("")||'<p class="muted">Chưa có player được chấm.</p>';},
    reset(){prepared=null;pending=null;directory={players:[],fresh:false};picker.update(directory);picker.clear();$("playerTotalsRows").textContent="";},
    fail(error){picker.fail(error);$("totalStatus").textContent=friendlyError(error);},
  };
}
