import './compact-build.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
const read=p=>readFileSync(p,'utf8')
const src=read('mahjong-v4-T8.html')
function part(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i)
 assert(i>=0&&j>i,a)
 return src.slice(i,j)
}
const core=part('const PROJECT_DEFAULT_URL','// Keep the owner')+
 part('const OFFICIAL_AUDIT_ROOM_ID','function migrateDevice(')+part('async function syncDigest','// One version')+
 'class TrialError extends Error {}\n'+part('function client(){','  async setup(uid,current){')+
 `login:body=>authorize('password',body),logout:()=>request('/auth/v1/logout?scope=local',{},token)}}
`+part('async function previewExistingRoom','function mountSharing').replace('return {status,matches:', 'return {rows:checkedBackup(data).items.map(i=>i.payload),status,matches:')
const js=read('guest-view.js').split('async function refresh()')[0]+
 read('guest-view.js').split("byId('recentMatches').addEventListener").slice(1).map(s=>"byId('recentMatches').addEventListener"+s.split("byId('refresh').onclick")[0]).join('')+
 `;(function(){
 ${core}
 const form=byId('authForm'), notice=byId('loginNote'), app=byId('records')
 let connection,seq=0
 async function load(credentials){
  const id=++seq
  const current=()=>id===seq
  const c=credentials?client():connection
  const msg=credentials?notice:byId('expiry')
  msg.textContent='正式ルームの記録を確認中…'
  byId('refresh').disabled=byId('enter').disabled=true
  try{
   if(credentials)await c.login(credentials)
   const reader=c.officialReader()
   const user=(await reader.auth.getUser()).data.user
   const result=await previewExistingRoom({client:reader,uid:user.id,current})
   if(!current())return
   displayRecords(result.rows)
   connection=c
   byId('roomName').textContent=user.email
   byId('expiry').textContent='登録プレイヤー '+result.players+'人 ・ '+new Date().toLocaleTimeString('ja-JP')+' 取得'
   byId('summaryLine').textContent='全'+result.matches+'半荘（中断 '+result.suspended+'件を含む）・'+result.hands+'局'
   byId('globalCloudStatus').textContent='取得済み'
   form.hidden=true
   app.hidden=false
   showPage('home')
  }catch(e){
   if(current()){
    msg.textContent=e.message||'読み込みに失敗しました。'
    byId('globalCloudStatus').textContent='取得失敗'
   }
   if(credentials)await c.logout().catch(()=>{})
  }finally{if(current())byId('refresh').disabled=byId('enter').disabled=false}
 }
 form.onsubmit=e=>{
  e.preventDefault()
  const password=byId('pw').value
  byId('pw').value=''
  load({email:byId('email').value.trim(),password})
 }
 byId('refresh').onclick=()=>load()
 byId('leave').onclick=async()=>{
  ++seq
  app.hidden=true
  try{await connection.logout()}catch{}finally{location.reload()}
 }
})();`
let html=read('view.html').replace('<title>',`<meta http-equiv="Content-Security-Policy" content="connect-src https://slwqyxkpruclsxiawvlu.supabase.co;object-src 'none';form-action 'none';script-src 'unsafe-inline'"><title>`)
.replace('<link rel="stylesheet" href="./shared-v3.css">',()=>'<style>'+read('shared-v3.css')+`
[hidden]{display:none!important}#authForm{max-width:410px;margin:8vh auto;padding:24px}#authForm input{width:100%;margin:6px 0 16px;padding:12px;border-radius:10px;border:1px solid #ccd6e2}#loginNote{line-height:1.6}#roomName{overflow-wrap:anywhere}
</style>`)
.replace('<body data-guest>',`<body data-guest><form id="authForm" class="card"><div class="small muted">v4.0 T10　閲覧専用</div><h1 class="h1">麻雀対局記録</h1><p id="loginNote" role="status">既存のアカウントで正式ルームの記録を確認できます。端末だけにある記録は含まれません。</p><label>メールアドレス<input id="email" type="email" required autocomplete="username"></label><label>パスワード<input id="pw" type="password" required autocomplete="current-password"></label><button id="enter" class="btn full">ログイン</button></form><div id="records" hidden>`)
.replaceAll('v3.0 正式版','v4.0 T10').replace('v3.0｜','v4.0 T10｜')
.replace('共有ルームの対局記録','正式ルームの対局記録').replace('class="lead">正式ルーム','class="lead" id="summaryLine">正式ルーム')
.replace('保存した半荘','終了した半荘').replace('同期</div><div class="card"><h2>共有ルーム','アカウント</div><div class="card"><h2>正式ルーム')
.replace('☁</b>同期','◎</b>アカウント').replace('最新の記録を取得</button>','最新の記録を取得</button><button class="btn secondary" id="leave">ログアウト</button>')
.replace(/このリンクでは.*?行えます。/,'正式ルームの確認用です。編集・自動送信は行いません。')
.replace('<script src="./shared-v3-ui.js">','</div><script src="./shared-v3-ui.js">')
.replace(/<script src="\.\/(.*?)"><\/script>/g,(_,p)=>'<script>'+(p==='guest-view.js'?js:read(p)).replaceAll('</script','<\\/script')+'</script>')
new Script([...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n'))
assert(!/\/rest\/v1\/rpc|\/auth\/v1\/signup|<script src=/.test(html))
assert(html.includes('id="summaryLine"'))
writeFileSync('mahjong-v4-T10.html',html)
export {core}
