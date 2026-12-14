// Separate, owner-only trial. No migration, account creation or production writes.
import {readFileSync,writeFileSync} from 'node:fs'
process.env.V4_TEST_ROOM='55da0bc6-8ac9-4b20-832f-0a33f092e304'
await import('./build.mjs')
const read=p=>readFileSync(p,'utf8')
let html=read('v4-local.html')
const json=html.match(/^const game=(.*)$/m)[1]
const game=JSON.parse(json)
 .replace('<link rel="stylesheet" href="./shared-v3.css">',()=>'<style>'+read('shared-v3.css')+'#settingsUpdate{display:none}</style>')
 .replace(/<script src="\.\/(shared-v3-ui|match-display).js"><\/script>/g,(_,name)=>'<script>'+read(name+'.js')+'</script>')
 .replaceAll('v4.0 開発版','v4.0 検証用')
 .replace('アカウント切替・追加','ログイン画面に戻る')
html=html.replace(json,()=>JSON.stringify(game).replaceAll('</','<\\/'))
 .replace("const key='mahjong:v4:sessions'","const key='mahjong:v4:cloud-test:sessions'")
 .replace("storageKey:'mahjong:v4:auth:'","storageKey:'mahjong:v4:cloud-test:auth:'")
 .replace("const {id:uid,email}=data.user",`const {id:uid,email}=data.user
  if(uid!==OFFICIAL_EXPECTED_OWNER_ID||allowedRoom!=='55da0bc6-8ac9-4b20-832f-0a33f092e304'){
   await c.auth.signOut({scope:'local'})
   if(ticket===epoch)choose('専用テストルームの所有者のみ利用できます。')
   return
  }`)
 .replace('const current=()=>ticket===epoch','const current=()=>ticket===epoch&&allowedRoom!==OFFICIAL_AUDIT_ROOM_ID')
 .replace('v4.0 開発版 ・ 検証用ルームのみ送信可能','v4.0 検証用 ・ V3_PCスマホ同期_専用テスト<br>既存アカウントでログインしてください。入力した記録はこの検証ルームに保存されます。')
 .replace('<button type="submit" id="register">新規アカウント作成</button>','')
 .replace('register?await c.auth.signUp(credentials):','')
 .replace('検証用ルーム ｜ ','V3_PCスマホ同期_専用テスト ｜ ')
 .replace("if(slots().length)login(slots()[0])","status.textContent='正式運用ルームは変更されません。'")
 .replace('<title>',`<meta http-equiv="Content-Security-Policy" content="connect-src https://slwqyxkpruclsxiawvlu.supabase.co;object-src 'none';form-action 'none';script-src 'unsafe-inline' https://esm.sh"><title>`)
if(html.includes('sb.auth.signUp')||html.includes('c.auth.signUp')||html.includes('<script src=')||!html.includes('const allowedRoom="'+process.env.V4_TEST_ROOM+'"'))throw Error('Trial configuration mismatch')
// Leave a useful instruction even in viewers that do not execute JavaScript.
html=html.replace('type="submit">ログイン','type="submit" disabled>ログイン')
 .replace('<p role="status"></p>','<p role="status" aria-live="polite">起動していません。ファイルをダウンロードし、EdgeかChromeで開いてください。</p>')
 .replace("script-src 'unsafe-inline' https://esm.sh","script-src 'unsafe-inline'")
 .replace(/function client\(id\)[\s\S]*?async function login/,()=>read('v4/trial-client.js')+'\nasync function login')
 .replace(/const key='mahjong:v4:cloud-test:sessions'[\s\S]*?function detach/, 'const slots=()=>[];let active,epoch=0;\nfunction detach')
 .replace('localStorage.setItem(key,JSON.stringify([next,...slots().filter(x=>x.uid!==uid)]))','')
 .replace('active={...next,accountLocal,accountSession}','active={...next,accountLocal,accountSession,connection:c}')
 .replace('  restoring=true',"  restoring=true;status.textContent='認証成功。検証ルームの対局を復元中…'")
 .replace("choose(restoring?'復元を停止しました。'+e.message:'ログインを確認できません。通信状態と登録情報をご確認ください。')","choose((restoring?'復元を停止しました。':'')+(e instanceof TrialError?e.message:restoring?e.message:'認証を確認できませんでした。'))")
 .replace(/window.logout=async[\s\S]*$/,()=>`window.logout=async()=>{
 const c=active.connection
 choose('ログアウトしました。')
 const {error}=await c.auth.signOut()
 if(error&&!active)status.textContent='端末でログアウトしました。サーバーの終了処理は未確認です。'
}
window.choose=window.logout
`+read('v4/trial-form.js')+'\n</script></html>')
 .replace('入力した記録はこの検証ルームに保存されます。','検証ルームにのみ保存します。このファイルを開き直すと再ログインが必要です。')
html=html.replace('<title>麻雀対局記録 v4.0 開発版','<title>T3 ｜ 麻雀対局記録 v4.0')
 .replace('<h2>麻雀対局記録</h2>','<strong>検証版 T3</strong><h2>麻雀対局記録</h2>')
 .replace(/<p role="status"[^>]*>.*?<\/p>/,'')
 .replace('<form>',`<p role="status" aria-live="polite">A0　実行されていません。ファイルをPCに保存し、EdgeかChromeで直接開いてください。</p><button type="button" id="check" disabled>接続テスト（入力不要）</button><form hidden novalidate>`)
 .replace('</style>',`[role=status]{padding:14px;background:#eaf3ff;color:#123e75;border-radius:10px;font-weight:600;line-height:1.6}button:disabled{opacity:.55}strong{color:#1954a0}main{margin:4vh auto}</style>`)
 .replace('<script type="module">',`<script>document.querySelector('[role=status]').textContent='A1　起動処理中です。ここで止まる場合はブラウザで開き直してください。'</script>
<script>(function(){'use strict';
`)
 .replace('</script></html>','})();</script></html>')
writeFileSync('mahjong-v4-T3.html',html)
