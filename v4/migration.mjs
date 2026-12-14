// Only the owner of the known v3 room can use the old unscoped device data.
export function migrateDevice({legacy,room,uid,official,remote,normalize,validate,canonical,reconstruct}){
 const unchanged={data:remote,verify(){},pending:false}
 if(!legacy||room!==official.id||uid!==official.owner)return unchanged
 const key='mahjongV3Official'
 const keys=[key,key+'_recovery',key+'CloudCheckpoint:'+room,key+'CloudPullJournal']
 const read=()=>keys.map(k=>legacy.getItem(k))
 const initial=read()
 const [main,copy,baseline,journal]=initial
 function verify(){
  if(read().some((value,i)=>value!==initial[i]))throw Error('移行中にv3が更新されました。再試行してください。')
 }
 if(journal!==null)throw Error('v3で復旧処理を完了してください。')
 if(main===null&&copy===null&&!baseline)return {...unchanged,verify}
 if(!main||copy!==null&&copy!==main)throw Error('v3の本体と予備データを照合できません。')
 const cp=JSON.parse(baseline)
 if(!cp||cp.schema!==1||cp.roomId!==room||!cp.items||Array.isArray(cp.items)||typeof cp.items!=='object')
  throw Error('v3の同期基準を確認できません。端末の元データを保持します。')
 const rows=Object.entries(cp.items).map(([match_key,item])=>{
  if(!Number.isSafeInteger(item.version)||item.version<1)throw Error('同期基準の版が不正です。')
  return {match_key,payload:item.payload}
 })
 const old=validate(normalize(reconstruct(cp.meta,rows)))
 const device=validate(normalize(JSON.parse(main)))
 const cloud=validate(remote)
 const equal=(a,b)=>canonical(a)===canonical(b)
 let pending=false
 function select(before,local,server){
  if(equal(local,server)||equal(local,before))return server
  if(equal(server,before)){pending=true;return local}
  throw Error('v3端末とクラウドの両方に変更があります。元データを残して移行を保留します。')
 }
 const meta=select(old.meta,device.meta,cloud.meta)
 const index=xs=>new Map(xs.items.map(i=>[String(i.payload.match.id),i]))
 const a=index(old),b=index(device),c=index(cloud)
 const merged=[]
 for(const id of new Set([...b.keys(),...c.keys(),...a.keys()])){
  if(a.has(id)&&(!b.has(id)||!c.has(id)))throw Error('対局が欠けています。削除状態を確認してください。')
  const item=select(a.get(id),b.get(id),c.get(id))
  merged.push({match_key:item.key,payload:item.payload})
 }
 const data=reconstruct(meta,merged)
 validate(normalize(data))
 return {data,verify,pending}
}
