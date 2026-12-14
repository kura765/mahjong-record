const button=form.querySelector('button')
const [mail,secret]=form.elements
const check=document.getElementById('check')
function show(message){
 status.textContent=message
 if(status.getBoundingClientRect().top<0)status.scrollIntoView({block:'center'})
}
function lock(value){
 button.disabled=check.disabled=value
}
check.onclick=async()=>{
 lock(true)
 show('C1　認証サーバーに接続中…')
 const abort=new AbortController()
 const timer=setTimeout(()=>abort.abort(),10000)
 try{
  const r=await fetch(PROJECT_DEFAULT_URL+'/auth/v1/health',{headers:{apikey:PROJECT_PUBLISHABLE_KEY},cache:'no-store',credentials:'omit',redirect:'error',signal:abort.signal})
  show(r.ok?'C2　認証サーバーに接続できました。ログインしてください。':'C3　サーバーから応答がありました（HTTP '+r.status+'）。')
 }catch{show('C4　認証サーバーに接続できません。ブラウザの通信制限やネット接続をご確認ください。')}
 finally{clearTimeout(timer);lock(false)}
}
form.onsubmit=async event=>{
 event.preventDefault()
 if(button.disabled)return
 const email=mail.value.trim()
 const password=secret.value
 if(!email||!mail.validity.valid){show('L1　メールアドレスを半角で入力してください。');mail.focus();return}
 if(!password){show('L2　パスワードを入力してください。');secret.focus();return}
 lock(true)
 button.textContent='ログイン中…'
 show('L3　ログインを確認中…')
 try{
  await login({id:'trial'},{email,password})
 }catch(e){
  show(e instanceof TrialError?e.message:'L4　ログイン処理を開始できませんでした。通常のブラウザで開き直してください。')
 }finally{
  lock(false)
  button.textContent='ログイン'
  if(!main.hidden){mail.value=email;show('L5　'+status.textContent)}
 }
}
try{
 for(const storage of [localStorage,sessionStorage]){
  storage.setItem('mahjong:v4:startup-check','1')
  storage.removeItem('mahjong:v4:startup-check')
 }
 if(!window.crypto?.subtle)throw Error()
 show('A2　起動完了。ログインできます。')
 form.hidden=false
 lock(false)
}catch{
 show('A3　端末保存または暗号化機能を利用できません。ダウンロードしてEdgeかChromeの通常ウィンドウで開いてください。')
}
