// Read-only release preflight. Never reads or writes storage itself.
// The official room is the only authoritative source for a future clean device namespace.
export const OFFICIAL_CUTOVER_TARGET=Object.freeze({
 roomId:"06fc2370-dc48-4619-89b3-4c593851231e",
 roomTitle:"v3.0正式運用",
 ownerId:"6328de55-76d1-46dc-921f-4f42c73bf211",
 baselineMatches:18,
 deviceDataKey:"mahjongV3Official",
 checkpointPrefix:"mahjongV3OfficialCloudCheckpoint:"
});
const isObject=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const stable=x=>JSON.stringify(x,(_,v)=>isObject(v)
 ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
function recordsFromBackup(data){
 if(!isObject(data)||!Array.isArray(data.matches)||!Array.isArray(data.suspendedMatches)||
  !(data.active===null||data.active===undefined||isObject(data.active)))
  throw Error("端末バックアップの構造が不正です");
 const list=[...data.matches.map(match=>({kind:"completed",match})),
  ...data.suspendedMatches.map(match=>({kind:"suspended",match})),
  ...(data.active?[{kind:"active",match:data.active}]:[])];
 const byId=new Set(),byKey=new Map();
 for(const {kind,match} of list){
  if(!isObject(match)||!(typeof match.id==="string"||Number.isSafeInteger(match.id))||
    !Array.isArray(match.hands)||!Array.isArray(match.points)||match.points.length!==4)
   throw Error("端末の対局形式が不正です");
  const id=String(match.id);
  if(!id||byId.has(id))throw Error("端末に重複する半荘IDがあります");
  byId.add(id);
  byKey.set(kind+":"+id,{kind,match});
 }
 const meta=Object.fromEntries(Object.entries(data).filter(([key])=>
  key!=="matches"&&key!=="suspendedMatches"&&key!=="active"));
 return {byKey,meta,total:list.length};
}
function validateCloudRecords(rows,meta){
 if(!isObject(meta)||!Array.isArray(meta.players)||!Array.isArray(meta.playerRegistry)||
   ["matches","suspendedMatches","active"].some(key=>Object.hasOwn(meta,key)))
  throw Error("正式クラウドの設定情報が不正です");
 if(!Array.isArray(rows))throw Error("正式クラウドの記録一覧が不正です");
 const byKey=new Map(),byId=new Set();
 for(const row of rows){
  const key=row?.match_key,payload=row?.payload,kind=payload?.kind,match=payload?.match;
  if(typeof key!=="string"||!["completed","suspended","active"].includes(kind)||
   !isObject(match)||key!==kind+":"+String(match.id??"")||
   !Number.isSafeInteger(row.version)||row.version<1||
   !Array.isArray(match.hands)||!Array.isArray(match.points)||match.points.length!==4||
   !Array.isArray(match.names)||match.names.length!==4||
   !Array.isArray(match.playerIds)||match.playerIds.length!==4)
   throw Error("正式クラウドの半荘ID・版番号・保存形式が不正です");
  const id=String(match.id);
  if(byKey.has(key)||byId.has(id))throw Error("正式クラウドに重複した半荘IDがあります");
  byKey.set(key,payload);byId.add(id);
 }
 return byKey;
}
export function assessOfficialCutover({
 room,userId,cloudMeta,cloudRows,trialRaw=null,officialRaw=null,trialOfficialCheckpointRaw=null,
 allowGrowingOfficialRecords=false
}={}){
 const target=OFFICIAL_CUTOVER_TARGET;
 const messages=[],issues=[];
 const roomValid=room?.id===target.roomId&&room?.title===target.roomTitle&&
  room?.owner_id===target.ownerId&&userId===target.ownerId;
 if(!roomValid)issues.push("正式ルームのID・所有者・ログインアカウントが一致しません");
 let remote=null;
 if(roomValid){
  try{remote=validateCloudRecords(cloudRows,cloudMeta);}
  catch(e){issues.push(e.message);}
 }
 const cloudCount=remote?.size??null;
 if(remote&&(allowGrowingOfficialRecords
  ?cloudCount<target.baselineMatches:cloudCount!==target.baselineMatches))
  issues.push(allowGrowingOfficialRecords
   ?"正式クラウドの半荘が移行基準の"+target.baselineMatches+"件未満です。削除や欠損を確認してください"
   :"正式クラウドが前回照合時の"+target.baselineMatches+"半荘から変化しました。最新版で再照合してください");
 let trial={state:"empty",count:0,missing:0,extra:0,changed:0,metadataSame:null};
 if(trialRaw!==null){
  try{
   const source=recordsFromBackup(JSON.parse(trialRaw));
   const missing=remote?[...remote.keys()].filter(key=>!source.byKey.has(key)).length:0;
   const extra=remote?[...source.byKey.keys()].filter(key=>!remote.has(key)).length:0;
   const changed=remote?[...source.byKey].filter(([key,payload])=>
    remote.has(key)&&stable(payload)!==stable(remote.get(key))).length:0;
   const metadataSame=remote?stable(source.meta)===stable(cloudMeta):null;
   const state=remote&&missing===0&&extra===0&&changed===0&&metadataSame
    ?"matches-cloud":"separate-test-data";
   trial={state,count:source.total,missing,extra,changed,metadataSame};
   if(state==="separate-test-data")messages.push("試験端末と正式クラウドは異なる記録です。試験データを正式同期へ送信しません");
  }catch(e){
   trial={state:"invalid",count:null,missing:null,extra:null,changed:null,metadataSame:null};
   messages.push("試験端末データを検査できませんでした。正式データには使用しません");
  }
 }
 if(officialRaw!==null)issues.push("正式専用の端末保存領域に既存データがあります。上書きはせず個別に確認してください");
 if(trialOfficialCheckpointRaw!==null)
  issues.push("試験用領域に正式ルームの同期基準が残っています。流用せず個別に確認してください");
 const safeToStage=issues.length===0&&!!remote;
 return {
  readOnly:true,canWrite:false,releaseApproved:false,safeToStage,
  cloudCount,trial,issues,messages,
  source:"official-cloud-only",targetDataKey:target.deviceDataKey,
  checkpointKey:target.checkpointPrefix+target.roomId,
  requiresExplicitPerDeviceBootstrap:true
 };
}
