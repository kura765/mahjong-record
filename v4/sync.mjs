export async function syncDigest(value){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).join('.')
}
export async function syncFingerprint({items,meta},canonical){
 return syncDigest(canonical([meta,[...items].sort((a,b)=>a.key<b.key?-1:a.key>b.key?1:0)]))
}
// One version-checked mutation per iteration. Verify by reading back even after a lost response.
export async function syncStep({client,uid,store,current,allowedRoom,official,validate,canonical,appendOnly,reconstruct,canRefresh,refresh}){
 const key='mahjongV3Official', backup=key+'_recovery', mark='restore-v1'
 const raw=store.getItem(key), saved=store.getItem(mark), base=JSON.parse(saved)
 if(!base?.room||!raw||store.getItem(key+'CloudPullJournal')!==null||raw!==store.getItem(backup))
  return '同期保留・保存状態を確認'
 const id=base.room
 const check=()=>{
  if(!current()||store.getItem(key)!==raw||store.getItem(mark)!==saved||store.getItem(backup)!==raw||store.getItem(key+'CloudPullJournal')!==null)
   throw Error('state changed')
 }
 async function query(request){
  const result=await request
  check()
  if(result.error)throw result.error
  return result
 }
 const local=validate(JSON.parse(raw))
 const fingerprint=data=>syncFingerprint(data,canonical)
 const room=(await query(client.from('mahjong_v3_rooms').select('owner_id').eq('id',id).maybeSingle())).data
 if(room?.owner_id!==uid||uid===official.owner&&id!==official.id)return '同期保留・所有者を確認'
 const hash=await syncDigest(raw)
 const light=base.hash===hash&&!base.pending&&!!base.versions
 const meta=(await query(client.from('mahjong_v3_room_backup_meta').select(light?'version':'version,payload').eq('room_id',id).maybeSingle())).data
 const rows=[]
 let total
 do{
  const page=await query(client.from('mahjong_v3_room_matches').select(light?'match_key,version':'match_key,version,payload',{count:'exact'}).eq('room_id',id).order('match_key').range(rows.length,rows.length+199))
  if(!Number.isInteger(page.count)||total!==undefined&&page.count!==total||!page.data.length&&rows.length<page.count)throw Error('incomplete')
  total=page.count
  rows.push(...page.data)
 }while(rows.length<total)
 if(rows.length!==total||!meta)return '同期保留・クラウドの内容を確認'
 const versions=await syncDigest(JSON.stringify([meta.version,rows.map(r=>[r.match_key,r.version])]))
 check()
 if(light){
  if(base.versions===versions)return '同期済み'
  if(!canRefresh())return '更新あり・入力終了後に反映'
  return refresh()
 }
 const cloud=reconstruct(meta.payload,rows)
 const remote=validate(cloud)
 const [here,there]=await Promise.all([fingerprint(local),fingerprint(remote)])
 check()
 if(here===there){
  if(base.versions!==versions||base.hash!==hash||base.pending||base.cloud!==there)store.setItem(mark,JSON.stringify({room:id,hash,cloud:there,versions}))
  return '同期済み'
 }
 // A reordered list or opening a suspended match is not a hand edit.
 // Prove equality with the last cloud snapshot before accepting remote changes.
 let unchanged=here===base.cloud
 if(!unchanged&&there!==base.cloud&&local.items.some(i=>i.payload.kind==='active')){
  const items=local.items.map(item=>{
   if(item.payload.kind!=='active')return item
   const match={...item.payload.match,status:'中断'}
   return {key:'suspended:'+match.id,payload:{kind:'suspended',match}}
  })
  unchanged=await fingerprint({meta:local.meta,items})===base.cloud
  check()
 }
 if((base.hash===hash||unchanged)&&!base.pending){
  if(!canRefresh())return '更新あり・入力終了後に反映'
  return refresh({raw,saved})
 }
 if(there!==base.cloud&&there!==base.pending)return '競合・両方に変更があります。端末の記録を保持しました。'
 if(!allowedRoom||id!==allowedRoom||id===official.id)return '端末保存済み・開発版は送信停止中'
 const byId=item=>String(item.payload.match.id)
 const indexed=new Map(local.items.map(item=>[byId(item),item]))
 if(remote.items.some(item=>!indexed.has(byId(item))))return '削除の同期を保留'
 let rpc,args
 if(canonical(remote.meta)!==canonical(local.meta)){
  if(!appendOnly(remote.meta,local.meta))return '設定変更の同期を保留'
  rpc='mahjong_v3_append_players'
  args={p_expected_meta:remote.meta,p_expected_version:meta.version,p_new_meta:local.meta}
  remote.meta=local.meta
 }else{
  const old=new Map(rows.map(row=>[String(row.payload.match.id),row]))
  const candidates=local.items.filter(i=>canonical(old.get(byId(i))?.payload)!==canonical(i.payload))
  const item=candidates.find(i=>i.payload.kind!=='active')||candidates[0]
  if(!item)return '同期保留・差分を確認'
  const row=old.get(byId(item))
  if(row&&(!Number.isSafeInteger(row.version)||row.version<1))throw Error('version')
  args={p_payload:item.payload,p_expected_version:row?.version??null}
  if(row&&row.match_key!==item.key){
   rpc='mahjong_v3_transition_match'
   Object.assign(args,{p_old_key:row.match_key,p_new_key:item.key})
  }else{
   rpc='mahjong_v3_save_match'
   args.p_match_key=item.key
  }
  remote.items=remote.items.filter(i=>byId(i)!==byId(item)).concat(item)
  if(remote.items.filter(i=>i.payload.kind==='active').length>1)return '進行中の対局が重複'
 }
 const pending=await fingerprint(remote)
 const auth=await query(client.auth.getUser())
 if(auth.data.user?.id!==uid)return '再ログインしてください'
 check()
 store.setItem(mark,JSON.stringify({...base,cloud:there,pending}))
 const response=await client.rpc(rpc,{p_room_id:id,...args})
 if(response.error)throw response.error
 return '送信結果を確認中'
}
