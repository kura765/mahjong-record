const button=form.querySelector('button')
form.onsubmit=async event=>{
 event.preventDefault()
 if(button.disabled)return
 const email=form.elements[0].value.trim()
 const password=form.elements[1].value
 button.disabled=true
 button.textContent='ログイン中…'
 status.textContent='ログインを確認中…'
 try{
  await login({id:'trial'},{email,password})
 }catch(e){
  status.textContent=e instanceof TrialError?e.message:'ログイン処理を開始できませんでした。通常のブラウザで開き直してください。'
 }finally{
  button.disabled=false
  button.textContent='ログイン'
  if(!main.hidden)form.elements[0].value=email
 }
}
try{
 for(const storage of [localStorage,sessionStorage]){
  storage.setItem('mahjong:v4:startup-check','1')
  storage.removeItem('mahjong:v4:startup-check')
 }
 if(!window.crypto?.subtle)throw Error()
 status.textContent='ログインできます。正式運用ルームは変更されません。'
 button.disabled=false
}catch{
 status.textContent='端末保存または暗号化機能を利用できません。ダウンロードしてEdgeかChromeの通常ウィンドウで開いてください。'
}
