async function previewExistingRoom({client,uid,current}){
 if(uid!==OFFICIAL_EXPECTED_OWNER_ID)throw Error('正式ルームの所有者でログインしてください。')
 const memory=new Map()
 const store={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value),removeItem:key=>memory.delete(key)}
 const status=await restoreAccount({
  client,uid,store,current,official:{id:OFFICIAL_AUDIT_ROOM_ID,owner:uid},
  reconstruct:reconstructBackup,normalize:data=>normalizeLegacyBackup(data).data,
  fingerprint:data=>syncFingerprint(checkedBackup(data),stableJson)
 })
 const data=JSON.parse(store.getItem('mahjongV3Official'))
 if(!data)throw Error('正式ルームの記録を取得できませんでした。')
 const matches=[...data.matches,...data.suspendedMatches,...(data.active?[data.active]:[])]
 return {status,matches:matches.length,hands:matches.reduce((n,m)=>n+m.hands.length,0),
  suspended:data.suspendedMatches.length,players:data.players.length}
}

function mountSharing(doc,{connection,room,uid,current}){
 const panel=doc.getElementById('shareRoom')
 const list=doc.getElementById('shareLinks')
 const note=doc.getElementById('shareNote')
 const create=doc.getElementById('shareCreate')
 const refresh=doc.getElementById('shareRefresh')
 const migration=doc.getElementById('migrationPreview')
 const tokenField=doc.getElementById('shareToken')
 const guest=doc.getElementById('shareGuest')
 guest.href=new URL('view.html',location.href).href
 migration.hidden=uid!==OFFICIAL_EXPECTED_OWNER_ID
 let busy=false
 async function perform(action){
  if(busy||!current())return
  busy=true
  panel.setAttribute('aria-busy','true')
  for(const button of panel.querySelectorAll('button'))button.disabled=true
  note.textContent='確認しています…'
  try{await action()}
  catch(error){if(current())note.textContent=error.message||'処理に失敗しました。'}
  finally{
   busy=false
   if(current()){
    panel.removeAttribute('aria-busy')
    for(const button of panel.querySelectorAll('button'))button.disabled=false
   }
  }
 }
 const rpc=async(name,args={})=>{
  if(!current())throw Error('アカウントが切り替わりました。')
  const response=await connection.rpc(name,{...args,p_room_id:room})
  if(!current())throw Error('アカウントが切り替わりました。')
  if(response.error)throw response.error
  return response.data
 }
 async function renderLinks(){
  const rows=await rpc('mahjong_v3_list_view_links')
  if(!Array.isArray(rows))throw Error('リンク一覧を取得できません。')
  list.textContent=''
  for(const row of rows){
   const active=!row.revoked_at&&Date.parse(row.expires_at)>Date.now()
   const entry=doc.createElement('li')
   entry.textContent=(active?'有効':'無効・期限切れ')+'　作成 '+new Date(row.created_at).toLocaleString('ja-JP')+'　期限 '+new Date(row.expires_at).toLocaleString('ja-JP')
   if(active){
    const revoke=doc.createElement('button')
    revoke.type='button'
    revoke.className='v4action'
    revoke.textContent='この閲覧リンクを無効化'
    revoke.onclick=()=>{
     if(!current()||!confirm('この閲覧リンクを無効化しますか？'))return
     perform(async()=>{
      if(!await rpc('mahjong_v3_revoke_view_link',{p_link_id:row.id}))throw Error('無効化を確認できませんでした。')
      if(tokenField.dataset.id===row.id||tokenField.dataset.id===''){
       tokenField.value=''
       tokenField.hidden=true
       guest.href=new URL('view.html',location.href).href
      }
      await renderLinks()
      note.textContent='閲覧リンクを無効化しました。'
     })
    }
    revoke.disabled=busy
    entry.append(revoke)
   }
   list.append(entry)
  }
  if(!rows.length)list.textContent='発行済みの閲覧リンクはありません。'
  return rows
 }
 refresh.onclick=()=>perform(async()=>{await renderLinks();note.textContent='閲覧リンクを確認しました。'})
 create.onclick=()=>perform(async()=>{
  const token=await rpc('mahjong_v3_create_view_link')
  if(!/^[a-f0-9]{64}$/.test(token))throw Error('閲覧リンクを取得できませんでした。')
  tokenField.value=token
  tokenField.dataset.id=''
  tokenField.hidden=false
  const url=new URL('view.html',location.href)
  url.hash='view='+token
  guest.href=url.href
  note.textContent='閲覧コードを発行しました。配布する場合は閲覧用HTMLとコードを相手に渡してください。'
  await renderLinks()
 })
 migration.onclick=()=>perform(async()=>{
  const details=await previewExistingRoom({client:connection.officialReader(),uid,current})
  note.textContent='正式ルームから '+details.matches+'半荘・'+details.hands+'局（中断 '+details.suspended+'件）、登録プレイヤー '+details.players+'人を読み込めました。'
 })
}
