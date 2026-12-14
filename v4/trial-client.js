// Standalone trial only. Session secrets live in memory until this page closes.
class TrialError extends Error {}
function client(){
 let token='',refresh='',expiration=0,renewal
 async function request(path,body,access='',count=false){
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),15000)
  try{
   const headers={apikey:PROJECT_PUBLISHABLE_KEY}
   if(access)headers.Authorization='Bearer '+access
   if(count)headers.Prefer='count=exact'
   if(body)headers['Content-Type']='application/json'
   const response=await fetch(PROJECT_DEFAULT_URL+path,{method:body?'POST':'GET',headers,
    body:body?JSON.stringify(body):undefined,signal:controller.signal,cache:'no-store',credentials:'omit',redirect:'error'})
   const text=await response.text()
   let data=null
   try{data=text?JSON.parse(text):null}catch{throw new TrialError('サーバーからの応答を読み取れません。')}
   if(!response.ok){
    if(response.status===429)throw new TrialError('試行回数の上限です。時間をおいてください。')
    if(data?.error_code==='email_not_confirmed')throw new TrialError('メールアドレスの確認が必要です。')
    if(data?.error_code==='invalid_credentials'||data?.code==='invalid_credentials')throw new TrialError('メールアドレスまたはパスワードをご確認ください。')
    throw new TrialError('サーバーが処理を受け付けませんでした（HTTP '+response.status+'）。')
   }
   const range=response.headers.get('content-range')
   return {data,count:range?Number(range.split('/')[1]):null}
  }catch(e){
   if(e instanceof TrialError)throw e
   throw new TrialError(controller.signal.aborted?'通信が15秒でタイムアウトしました。再試行してください。':'Supabaseに接続できません。ネット接続とブラウザの通信設定をご確認ください。')
  }finally{clearTimeout(timer)}
 }
 async function authorize(type,body){
  const {data}=await request('/auth/v1/token?grant_type='+type,body)
  if(!data?.access_token)throw new TrialError('認証情報を取得できませんでした。')
  token=data.access_token
  refresh=data.refresh_token
  expiration=Date.now()+1000*(data.expires_in||3600)
  return {data:{session:data}}
 }
 async function get(path,body,count){
  if(!token)throw new TrialError('もう一度ログインしてください。')
  if(Date.now()+60000>=expiration){
   if(!renewal)renewal=authorize('refresh_token',{refresh_token:refresh}).finally(()=>{renewal=null})
   await renewal
  }
  return request(path,body,token,count)
 }
 return {
  auth:{
   signInWithPassword:body=>authorize('password',body),
   async getUser(){return {data:{user:(await get('/auth/v1/user')).data}}},
   async signOut(){const old=token;token=refresh='';try{await request('/auth/v1/logout?scope=local',{},old);return {}}catch(error){return {error}}}
  },
  from(table){
   const params=new URLSearchParams()
   params.set(table==='mahjong_v3_rooms'?'id':'room_id','eq.'+allowedRoom)
   const query=count=>get('/rest/v1/'+table+'?'+params.toString(),null,count)
   return {
    select(fields){params.set('select',fields);return this},
    eq(k,v){
     if((k==='room_id'||k==='id')&&v!==allowedRoom)throw new TrialError('検証ルーム以外は利用できません。')
     params.set(k,'eq.'+v)
     return k==='owner_id'?query(false):this
    },
    order(k){params.set('order',k+'.asc');return this},
    range(a,b){params.set('offset',a);params.set('limit',b-a+1);return query(true)},
    async maybeSingle(){const {data}=await query(false);if(data.length>1)throw new TrialError('ルームを特定できません。');return {data:data[0]||null}}
   }
  },
  rpc(name,args){
   if(args.p_room_id!==allowedRoom||allowedRoom===OFFICIAL_AUDIT_ROOM_ID||
    !['mahjong_v3_append_players','mahjong_v3_save_match','mahjong_v3_transition_match'].includes(name))throw new TrialError('送信先を確認できません。')
   return get('/rest/v1/rpc/'+name,args)
  }
 }
}
