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
writeFileSync('mahjong-v4-cloud-test.html',html)
