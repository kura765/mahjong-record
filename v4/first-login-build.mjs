import './cloud-trial.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
const read=p=>readFileSync(p,'utf8')
let html=read('mahjong-v4-T5.html')
function edit(a,b){
 if(!html.includes(a))throw Error('Missing build marker '+a)
 html=html.replace(a,()=>b)
}
edit('T5 ｜','T6 ｜')
edit('検証版 T5','検証版 T6')
html=html.replace(/<p>v4\.0 検証用[\s\S]*?<\/p>/,'<p>初回設定のテスト</p><p>いつものアカウントでログインできます。初回のみ専用の空のルームを作り、次回から同じ記録を開きます。T5と正式版の記録は表示されません。</p>')
edit('<button type="submit" disabled>ログイン</button>','<button type="submit" disabled>ログイン</button><button id="signup" type="button">新規アカウント作成</button><p id="signupNote" hidden>新しいメールアドレスを使う場合のみ登録してください。実際に確認メールが届く場合があります。</p><p>ログイン状態はこの画面を閉じるまで保持します。共有PCでは各アカウントからログアウトしてください。</p>')
edit('const slots=()=>[];', 'const sessions=new Map();const slots=()=>[...sessions.values()];')
edit('function client(){',read('v4/first-login.js')+'\nfunction client(){\n let destination=null')
edit('return {\n  auth:{',`return {
  async setup(uid,current){
   destination=await prepareTrialSpace({uid,get,current,cache:localStorage})
   return destination
  },
  auth:{
   async signUp(body){
    const {data}=await request('/auth/v1/signup',body)
    if(!data?.access_token)return {data:{session:null}}
    token=data.access_token;refresh=data.refresh_token;expiration=Date.now()+1000*(data.expires_in||3600)
    return {data:{session:data}}
   },`)
edit("params.set(table==='mahjong_v3_rooms'?'id':'room_id','eq.'+allowedRoom)","if(!destination)throw new TrialError('初回設定が未完了です。');params.set(table==='mahjong_v3_rooms'?'id':'room_id','eq.'+destination)")
edit('v!==allowedRoom','v!==destination')
edit('args.p_room_id!==allowedRoom||allowedRoom===OFFICIAL_AUDIT_ROOM_ID','!destination||args.p_room_id!==destination||destination===allowedRoom||destination===OFFICIAL_AUDIT_ROOM_ID')
edit('const c=client(slot.id)','const c=slot.connection||client()')
edit('const result=await c.auth.signInWithPassword(credentials)','const result=register?await c.auth.signUp(credentials):await c.auth.signInWithPassword(credentials)')
const begin=html.indexOf('  if(uid!==OFFICIAL_EXPECTED_OWNER_ID')
const end=html.indexOf('  const scopedStorage',begin)
if(begin<0||end<0)throw Error('Missing trial gate')
html=html.slice(0,begin)+`  status.textContent='保存先を確認しています…'
  const allowedRoom=await c.setup(uid,()=>ticket===epoch)
  if(ticket!==epoch)return
  const test=true
`+html.slice(end)
edit('const next={id:slot.id,email,uid}','const next={id:uid,email,uid};sessions.set(uid,{...next,connection:c})')
edit('ログイン画面に戻る','アカウント切替・追加')
edit('V3_PCスマホ同期_専用テスト ｜ ','初回設定テスト ｜ ')
edit('const c=active.connection','const c=active.connection; sessions.delete(active.uid)')
edit('window.choose=window.logout',`window.choose=()=>{setRegister(false);choose('アカウントを選択するか、別のアカウントでログインしてください。')}`)
edit("const button=form.querySelector('button')",`let registerMode=false
const signup=document.getElementById('signup')
function setRegister(on){
 registerMode=on
 secret.value=''
 secret.autocomplete=on?'new-password':'current-password'
 signup.textContent=on?'ログイン画面へ戻る':'新規アカウント作成'
 button.textContent=on?'登録する':'ログイン'
 document.getElementById('signupNote').hidden=!on
}
signup.onclick=()=>setRegister(!registerMode)
const button=form.querySelector('button')`)
edit('button.disabled=check.disabled=value','button.disabled=signup.disabled=check.disabled=value')
edit("await login({id:'trial'},{email,password})","await login({id:'trial'},{email,password},registerMode)")
edit("button.textContent='ログイン'\n  if(!main.hidden){mail.value=email;show('L5　'+status.textContent)}","setRegister(false)\n  if(!main.hidden)mail.value=email")
edit('A2　起動完了。ログインできます。','初回は空の状態から始まります。')
writeFileSync('mahjong-v4-T6.html',html)
