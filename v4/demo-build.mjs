import './build.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
const read=p=>readFileSync(p,'utf8')
let html=read('v4-local.html')
const json=html.match(/^const game=(.*)$/m)[1]
const game=JSON.parse(json)
 .replace('<link rel="stylesheet" href="./shared-v3.css">',()=>'<style>'+read('shared-v3.css')+'#settingsUpdate{display:none}</style>')
 .replace(/<script src="\.\/(shared-v3-ui|match-display).js"><\/script>/g,(_,name)=>'<script>'+read(name+'.js')+'</script>')
 .replaceAll('v4.0 開発版','v4.0 体験版')
 .replaceAll('100dvh','100vh')
 .replace('<head>','<head><script>if(!String.prototype.replaceAll)String.prototype.replaceAll=function(a,b){return this.split(a).join(b)};if(!Array.prototype.at)Array.prototype.at=function(i){return this[i<0?this.length+i:i]}</script>')
html=html.replace(json,()=>JSON.stringify(game).replaceAll('</','<\\/'))
 .replace(/const PROJECT_DEFAULT_URL=.*\nconst PROJECT_PUBLISHABLE_KEY=.*\n/,'')
 .replace(/const allowedRoom=.*\n/,'const allowedRoom="00000000-0000-4000-8000-000000000061"\n')
 .replace("const key='mahjong:v4:sessions'","const key='v4-simulation-6:slots'")
 .replace(/function client\(id\)[\s\S]*?async function login/,()=>read('v4/demo.js')+'\nconst client=demoClient\nasync function login')
 .replace('accountStorage(accountStorage(raw,allowedRoom),uid)','accountStorage(accountStorage(raw,deviceIds[device]),uid)')
 .replace("const result=await restoreAccount(opts)","if(simulateOffline&&!accountLocal.getItem('restore-v1')){choose('初回の読み込みには通信が必要です。通信停止中を押して再開してください。');return} const result=await restoreAccount(opts)")
 .replace('if(!navigator.onLine)','if(simulateOffline)')
 .replace("syncStep({...opts,allowedRoom","syncStep({...opts,current:()=>current()&&!simulateOffline,allowedRoom")
 .replace("const result=await restoreAccount(opts)","const result=simulateOffline?'オフライン・端末のみ':await restoreAccount(opts)")
 .replace("let delay=60000","let delay=3000")
 .replace("test?'検証用ルーム ｜ ':''","test?'模擬同期 ｜ ':''")
 .replace('   display(lastMessage)', '   const tools=document.getElementById("tools");tools.style.display="none";const panel=frame.contentDocument.getElementById("syncDetail");for(const id of ["device","network"]){const btn=frame.contentDocument.createElement("button");btn.className="v4action";const render=()=>btn.textContent=id==="device"?device+"役から切替":"模擬通信："+(simulateOffline?"停止中":"通信中");render();btn.onclick=()=>{document.getElementById(id).click();render()};panel.before(btn)};display(lastMessage)')
 .replace(' main.hidden=false',' main.hidden=false;document.getElementById("tools").style.display="flex"')
 .replace(/window.logout=async[\s\S]*$/,'window.logout=()=>choose("体験版のアカウントを選択してください。")\ntry{startDemo()}catch(e){status.textContent="ブラウザでファイルを開いてください。"+e.message}\n</script></html>')
 .replace('<title>',`<meta http-equiv="Content-Security-Policy" content="connect-src 'none';object-src 'none';form-action 'none';script-src 'unsafe-inline'"><title>`)
 .replace('<header hidden>',`<style>
 body{margin:0}main{margin:5vh auto;box-shadow:0 6px 30px #1231}#tools{display:flex;gap:6px;background:#f5f7fa;padding:5px 10px}
 #tools button{font-size:13px;background:#e8effa;color:#215ca6;border:none;margin:0;padding:8px 0}
 header{font-size:13px;line-height:32px}iframe{height:100vh;height:100dvh}
 #list button{font-weight:bold;color:white;background:#1766be}button{cursor:pointer}p{line-height:1.6;color:#49647d;font-size:14px}small{color:#1766be;font-weight:bold;letter-spacing:1px}
 </style><div id="tools"><button id="device">スマホ役 ⇄</button><button id="network">通信中</button><button id="accounts">アカウント</button></div><header hidden>`)
 .replace(/<main>[\s\S]*?<p role="status">/,`<main><small>v4.0　/　体験版</small><h2>麻雀対局記録</h2><p>同じブラウザで2台分の操作を試せます。半荘を記録し、「同期済み」が出たら右上の同期表示を押し、アカウント画面で端末を切り替えてください。</p><div id="list"></div><form><input required maxlength="24" placeholder="新しい卓の表示名"><button type="submit">体験用アカウントを作成</button></form><p>記録はこのブラウザ内にのみ保存されます。実際のアカウントや共有ルームには接続しません。</p><p role="status">`)
if(/sb_publishable_|https:\/\/.*?supabase\.co|<script src=/.test(html))throw Error('Unexpected live dependency')
writeFileSync('mahjong-v4-trial.html',html)
