// From repository root: node v4/build.mjs. Serve v4-local.html locally only.
import {readFileSync,writeFileSync} from 'node:fs'
const read=p=>readFileSync(p,'utf8')
const source=read('index.html')
function cut(start,end){
 const a=source.indexOf(start), b=source.indexOf(end,a+start.length)
 if(a<0||b<0)throw Error('Missing marker: '+start)
 return source.slice(a,b)
}
const config=cut('const PROJECT_DEFAULT_URL=', 'const PROJECT_PUBLISHABLE_KEY=')+
 source.match(/const PROJECT_PUBLISHABLE_KEY="[^"]+";/)[0]
const game=cut('<!doctype html>','<section class="page cloud-section" id="sync">')+
 '<section class="page" id="sync"><h1>アカウント</h1><div class="card"><p id="owner"></p><p>同期状態は画面上部に表示されます。</p><button onclick="parent.choose()">アカウント切替・追加</button> <button onclick="parent.logout()">ログアウト</button></div></section>'+
 cut('</main></div>','<script id="syncLayoutBootstrap">')+
 cut('<script>\nconst APP_BUILD=', '</script>')+'</script>'
const scoped=game.replaceAll('localStorage','accountLocal').replaceAll('sessionStorage','accountSession')
 .replace('<head>','<head><script>const {accountLocal,accountSession}=parent.currentStores()</script>')
 .replace("event.key==='mahjongV3Official'","event.key===accountLocal.prefix+KEY")
 .replaceAll("window.location.reload()","parent.refreshView()")
 .replace(/.*if\(!accountLocal.getItem\('mahjongV3OfficialCloudCheckpoint:06fc.*\n/,'')
 .replace('async function checkAppUpdate(manual=false){','async function checkAppUpdate(manual=false){return;')
 .replace('<b>☁</b>同期','<b>◎</b>アカウント').replaceAll('v3.0 正式版','v4.0 開発版')
 .replace('</head>','<style>#globalCloudStatus{display:none!important}.navin button{font-size:11px}</style></head>')
if(scoped.includes('06fc2370')||!scoped.includes('function save(){'))throw Error('Review v3 save guard')
const shell=read('v4/shell.html').replace('/* CONFIG */',()=>config)
 .replace('/* STORAGE */',()=>read('v4/storage.mjs').replace('export function','function'))
 .replace('/* RESTORE */',()=>cut('const OFFICIAL_AUDIT_ROOM_ID=', 'const OFFICIAL_EXPECTED_MATCHES=')+
 cut('function reconstructBackup(meta,records)', '$("export").onclick')+
 read('v4/restore.mjs').replace('export async function','async function'))
 .replace('/* SYNC */',()=>cut('function stableJson(v)', 'function checkpointKey(roomId)')+
 cut('function normalizeLegacyBackup(data)', 'function prepareImport(data,source)').replace(/ if\(all.length>500\).*\n/,'')+
 read('v4/migration.mjs').replace('export function','function')+
 read('v4/sync.mjs').replaceAll('export async function','async function')+
 'const allowedRoom='+JSON.stringify(process.env.V4_TEST_ROOM||''))
 .replace('/* GAME */',()=>JSON.stringify(scoped).replaceAll('</','<\\/'))
writeFileSync('v4-local.html',shell)
