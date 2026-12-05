// v3.0 follow-up design prototype. No production code imports this module yet.
// A tombstone retains only the identity fields needed for ID-stable cloud synchronization.
// In particular, the hands, results, point movements and final standings are removed.
export const DELETED_MATCH_STATUS="削除済み";
const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
export function deletedMatch(match){return match?.status===DELETED_MATCH_STATUS}
export function displayedMatches(data){
 return (data?.matches||[]).filter(m=>m&&!deletedMatch(m));
}
function assertMatchIdentity(match){
 if(!match||typeof match!=="object"||Array.isArray(match)||
    !(Number.isSafeInteger(match.id)||typeof match.id==="string")||
    !Array.isArray(match.names)||match.names.length!==4||match.names.some(n=>typeof n!=="string"||!n.trim())||
    !Array.isArray(match.playerIds)||match.playerIds.length!==4||match.playerIds.some(id=>typeof id!=="string"||!id)||
    !Array.isArray(match.points)||match.points.length!==4||
    !Array.isArray(match.hands))throw Error("半荘の形式を確認できません。削除を停止しました。");
}
export function makeTombstone(match,deletedAt){
 assertMatchIdentity(match);
 if(deletedMatch(match))throw Error("すでに削除された半荘です。");
 if(typeof deletedAt!=="string"||!Number.isFinite(Date.parse(deletedAt)))throw Error("削除日時が正しくありません。");
 // Keep original ID, names, player IDs and date for legacy structural validators.
 // Do not preserve title: freeing its number enables reuse of YYYYMMDD_02.
 return {id:match.id,title:"",date:match.date,status:DELETED_MATCH_STATUS,
  names:match.names.slice(),playerIds:match.playerIds.slice(),
  points:[0,0,0,0],hands:[],deletedAt};
}
export function deleteEmptyActive(data,deletedAt){
 if(!data||typeof data!=="object"||!Array.isArray(data.matches))
  throw Error("保存形式を確認できません。");
 const active=data.active;
 if(!active)throw Error("記録中の半荘はありません。");
 assertMatchIdentity(active);
 if(active.hands.length!==0)throw Error("すでに局が記録されています。開始直後の未記録半荘だけを削除できます。");
 if(data.matches.some(x=>String(x.id)===String(active.id))||
   (data.suspendedMatches||[]).some(x=>String(x.id)===String(active.id)))
  throw Error("同じ半荘IDが存在します。削除を停止しました。");
 return {...data,active:null,matches:[...data.matches,makeTombstone(active,deletedAt)]};
}
export function deleteInvalidHistory(data,id,deletedAt){
 if(!data||typeof data!=="object"||!Array.isArray(data.matches))
  throw Error("保存形式を確認できません。");
 const found=data.matches.filter(m=>String(m.id)===String(id));
 if(found.length!==1||found[0].status!=="無効")
  throw Error("無効な半荘が1件だけ見つかる場合に削除できます。");
 return {...data,matches:data.matches.map(m=>String(m.id)===String(id)?makeTombstone(m,deletedAt):m)};
}
export function firstAvailableMatchName(data,date){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error("対局日はYYYY-MM-DD形式で指定してください。");
 const prefix=date.replaceAll("-","");
 const used=new Set();
 const records=[...(data?.matches||[]),...(data?.suspendedMatches||[]),...(data?.active?[data.active]:[])];
 for(const m of records){
  if(!m||deletedMatch(m))continue;
  const match=String(m.title||"").match(new RegExp("^"+prefix+"_(\\d+)$"));
  if(match)used.add(Number(match[1]));
 }
 let n=1;while(used.has(n))n++;
 return prefix+"_"+String(n).padStart(2,"0");
}
// Sync contract: do NOT physically remove the row on one device. The
// completed:<original ID> tombstone must be uploaded with version checking.
// Devices that have not yet observed it must fetch the tombstone like an update.
export function syncTombstoneKey(match){return "completed:"+String(match.id)}
