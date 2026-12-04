import {assessOfficialCutover,OFFICIAL_CUTOVER_TARGET} from "./official-cutover-guards.mjs";
const copy=x=>JSON.parse(JSON.stringify(x));
const validObj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const stable=x=>JSON.stringify(x,(_,v)=>validObj(v)
 ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
// Prepare a cloud-only snapshot and exact per-record version baseline.
// Pure: neither a browser storage API nor a Supabase client is accepted.
export function buildOfficialBootstrapPlan({
 room,userId,cloudMeta,cloudRows,officialRaw=null,officialCheckpointRaw=null,journalRaw=null,
 allowGrowingOfficialRecords=false
}={}){
 if(journalRaw!==null)throw Error("前回の端末取り込み復旧情報が残っています");
 const report=assessOfficialCutover({
  room,userId,cloudMeta,cloudRows,
  officialRaw,trialOfficialCheckpointRaw:officialCheckpointRaw,allowGrowingOfficialRecords
 });
 if(!report.safeToStage)throw Error(report.issues.join("／")||"正式同期の準備条件を満たしていません");
 const data=copy(cloudMeta),items={};
 data.matches=[];data.suspendedMatches=[];data.active=null;
 for(const row of [...cloudRows].sort((a,b)=>a.match_key.localeCompare(b.match_key))){
  const match=copy(row.payload.match),kind=row.payload.kind;
  if(kind==="completed")data.matches.push(match);
  else if(kind==="suspended")data.suspendedMatches.push(match);
  else if(kind==="active"){
   if(data.active!==null)throw Error("進行中の対局が重複しています");
   data.active=match;
  }else throw Error("形式不正の対局があります");
  items[row.match_key]={version:row.version,payload:copy(row.payload)};
 }
 const checkpoint={schema:1,roomId:OFFICIAL_CUTOVER_TARGET.roomId,meta:copy(cloudMeta),items};
 // These keys never overlap the v2.41 key or the v3 trial key.
 return {
  source:"official-cloud-only",
  dataKey:OFFICIAL_CUTOVER_TARGET.deviceDataKey,
  checkpointKey:OFFICIAL_CUTOVER_TARGET.checkpointPrefix+OFFICIAL_CUTOVER_TARGET.roomId,
  roomId:OFFICIAL_CUTOVER_TARGET.roomId,
  count:cloudRows.length,
  data,checkpoint
 };
}
export function verifyOfficialBootstrapFresh(plan,args){
 if(!validObj(plan)||plan.source!=="official-cloud-only"||
  plan.dataKey!==OFFICIAL_CUTOVER_TARGET.deviceDataKey||
  plan.roomId!==OFFICIAL_CUTOVER_TARGET.roomId)
  throw Error("正式端末の取り込み計画が不正です");
 const current=buildOfficialBootstrapPlan(args);
 if(stable(plan.data)!==stable(current.data)||
    stable(plan.checkpoint)!==stable(current.checkpoint))
  throw Error("準備後に正式クラウドのデータまたは版番号が更新されました");
 return true;
}
