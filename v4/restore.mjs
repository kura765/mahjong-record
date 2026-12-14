// Read-only cloud adapter. Never infer ownership from membership or room title.
export async function restoreAccount({client,uid,store,official,pick,reconstruct,current,fingerprint,testRoom,normalize=x=>x,migrate,verifiedPull}){
 const key='mahjongV3Official', backup=key+'_recovery', mark='restore-v1'
 const initial=[key,backup,mark,key+'CloudPullJournal'].map(k=>store.getItem(k))
 function guard(){
  if(!current())throw Error('アカウントが変わりました。')
  if([key,backup,mark,key+'CloudPullJournal'].some((k,i)=>store.getItem(k)!==initial[i]))
   throw Error('別の画面で更新されました。再度開いてください。')
 }
 async function read(query){
  const result=await query
  guard()
  if(result.error)throw Error('クラウドを取得できません。再試行してください。')
  return result
 }
 const [local,copy,raw,journal]=initial
 if(journal!==null)return '端末の復旧を優先'
 const previous=raw===null?null:JSON.parse(raw)
 const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).join('.')
 const proven=verifiedPull&&verifiedPull.raw===local&&verifiedPull.saved===raw
 if(verifiedPull&&!proven)throw Error('比較後に端末が変更されました。')
 if(local!==null||copy!==null){
  if(!previous||local===null||copy!==local||(!proven&&(previous.pending||await hash(local)!==previous.hash))){
   guard()
   return '端末の変更を保持・復元保留'
  }
 }
 guard()
 const rooms=(await read(client.from('mahjong_v3_rooms').select('id,title,owner_id').eq('owner_id',uid))).data.filter(r=>r.owner_id===uid)
 const pinned=testRoom||(uid===official.owner?official.id:previous?.room)
 if(!rooms.length&&!pinned)return '所有ルームなし'
 const id=pinned||await pick(rooms)
 guard()
 if(!id||!rooms.some(r=>r.id===id)||previous&&previous.room!==id)throw Error('保存先のルームを確認できません。')
 async function snapshot(){
  const meta=(await read(client.from('mahjong_v3_room_backup_meta').select('payload,version').eq('room_id',id).maybeSingle())).data
  const rows=[]
  let total
  do{
   const {data,count}=await read(client.from('mahjong_v3_room_matches').select('match_key,payload,version',{count:'exact'}).eq('room_id',id).order('match_key').range(rows.length,rows.length+199))
   if(!Number.isInteger(count)||total!==undefined&&count!==total||!data.length&&rows.length<count)throw Error('対局件数が変わりました。')
   total=count
   rows.push(...data)
  }while(rows.length<total)
  if(rows.length!==total)throw Error('対局の取得が不完全です。')
  return {meta,rows}
 }
 const first=await snapshot()
 if(!first.meta&&!first.rows.length&&!previous)return '空のルーム'
 const data=normalize(reconstruct(first.meta?.payload,first.rows))
 for(const {payload:{match}} of first.rows){
  if(!match.id||!Array.isArray(match.names)||match.names.length!==4)throw Error('対局の形式を確認できません。')
 }
 if(previous&&local){
  const old=JSON.parse(local)
  for(const field of ['matches','suspendedMatches']){
   const order=new Map((old[field]||[]).map((match,i)=>[String(match.id),i]))
   const rank=m=>order.get(String(m.id))??Number.MAX_SAFE_INTEGER
   data[field].sort((a,b)=>rank(a)-rank(b))
  }
 }
 const migration=!previous&&local===null&&copy===null&&migrate?
  migrate({room:id,uid,official,remote:data,normalize,reconstruct}):null
 const next=JSON.stringify(migration?.data??data)
 const stamp=JSON.stringify({room:id,hash:await hash(migration?.pending?JSON.stringify(data):next),cloud:await fingerprint?.(data)})
 if(JSON.stringify(first)!==JSON.stringify(await snapshot()))throw Error('復元中に更新がありました。再試行してください。')
 const auth=await client.auth.getUser()
 guard()
 if(auth.error||auth.data.user?.id!==uid)throw Error('再ログインしてください。')
 if(previous){
  const old=JSON.parse(local)
  const ids=new Set(first.rows.map(row=>String(row.payload.match.id)))
  if([...old.matches,...old.suspendedMatches,old.active].some(m=>m&&!ids.has(String(m.id))))
   return '対局の削除を検出・復元保留'
 }
 migration?.verify()
 if(next!==local||!previous?.cloud){
  // Write the primary last. A failed commit must not replace the user's main copy.
  try{
   store.setItem(mark,stamp)
   store.setItem(backup,next)
   store.setItem(key,next)
  }catch(e){
   for(const [k,v] of [[backup,copy],[mark,raw]])v===null?store.removeItem(k):store.setItem(k,v)
   throw Error('端末の保存容量を確認してください。')
  }
 }
 if(migration?.pending)return '移行済み・端末の未送信記録あり'
 return '復元済み '+first.rows.length+'件'
}
