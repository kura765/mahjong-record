// The trial never adopts a regular room, even when it is the only room.
async function prepareTrialSpace({uid,get,current,cache}){
 const requireCurrent=()=>{if(!current())throw new TrialError('アカウントが切り替わりました。')}
 const title='v4.0 初回設定テスト T6'
 const marker='mahjong-v4-t6'
 const cacheKey=marker+':'+uid
 const empty={players:[],playerRegistry:[],rules:null,ruleFormats:[],selectedRuleFormat:null,excludedStatsMatches:{},trial:marker}
 const call=async(path,body)=>{
  requireCurrent()
  const {data}=await get('/rest/v1/'+path,body)
  requireCurrent()
  return data
 }
 const list=async()=>{
  const q=new URLSearchParams({select:'id,owner_id,title,created_at',owner_id:'eq.'+uid,title:'eq.'+title,order:'created_at.asc,id.asc'})
  const result=await call('mahjong_v3_rooms?'+q)
  if(!Array.isArray(result)||result.some(r=>r.owner_id!==uid||r.title!==title||
    !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(r.id)||
    r.id===OFFICIAL_AUDIT_ROOM_ID||r.id===allowedRoom))throw new TrialError('初回設定の保存先を確認できません。')
  return result
 }
 async function setup(){
  requireCurrent()
  const previous=cache.getItem(cacheKey)
  let rooms=await list()
  if(!rooms.length&&!previous){
   const created=await call('rpc/mahjong_v3_create_room',{p_title:title})
   rooms=await list()
   if(!rooms.some(r=>r.id===created))throw new TrialError('保存先の作成結果を再確認してください。')
  }
  if(!rooms.length||previous&&rooms[0].id!==previous)throw new TrialError('前回の保存先が確認できないため、初期化を停止しました。')
  const id=rooms[0].id
  const meta=()=>call('mahjong_v3_room_backup_meta?select=payload&room_id=eq.'+id)
  let entries=await meta()
  if(!entries.length){
   const rows=await call('mahjong_v3_room_matches?select=match_key&limit=1&room_id=eq.'+id)
   if(previous||rows.length)throw new TrialError('既存の記録を保護するため初期設定を中止しました。')
   await call('rpc/mahjong_v3_import_matches',{p_room_id:id,p_items:[],p_meta:empty})
   entries=await meta()
  }
  if(entries.length!==1||entries[0].payload?.trial!==marker)throw new TrialError('同名の別ルームがあります。既存データは変更しません。')
  requireCurrent()
  cache.setItem(cacheKey,id)
  return id
 }
 return globalThis.navigator?.locks?.request? navigator.locks.request(cacheKey,setup):setup()
}
