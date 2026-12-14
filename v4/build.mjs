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
 '<section class="page" id="sync"><h1>アカウント</h1><div class="card"><p id="owner"></p><p id="syncDetail" role="status"></p><button class="v4action" id="syncNow">今すぐ同期を確認</button><div id="syncResolve" hidden><p>この端末だけの変更を残したい場合は、先に控えを保存してください。</p><button class="v4action" id="syncBackup">端末の記録をJSONで保存</button><button class="v4action" id="syncPull">端末の控えを残してクラウド版を反映</button></div><button class="v4action" onclick="parent.choose()">アカウント切替・追加</button> <button class="v4action" onclick="parent.logout()">ログアウト</button></div></section>'+
 cut('</main></div>','<script id="syncLayoutBootstrap">')+
 cut('<script>\nconst APP_BUILD=', '</script>')+'</script>'
const scoped=game.replaceAll('localStorage','accountLocal').replaceAll('sessionStorage','accountSession')
 .replace('<head>','<head><script>const {accountLocal,accountSession}=parent.currentStores()</script>')
 .replace("event.key==='mahjongV3Official'","event.key===accountLocal.prefix+KEY")
 .replace(/window.addEventListener\('mahjong-v3-integrated-cloud-pull'[\s\S]*?(?=function exportCloudBackupFromSettings)/,()=>read('v4/local-view.js')+'\n')
 .replace(/ a\.recordDraft=(.*);\n save\(\);/, ' writeDraft(a,$1);')
 .replace('const d=a.recordDraft?.key===recordDraftKey(a)?a.recordDraft:null;', 'const d=readDraft(a);')
 .replaceAll('delete a.recordDraft;', 'clearDraft(a);')
 .replace('function normalizeMatchStorage(data){','function normalizeMatchStorage(data){for(const m of allStoredMatches(data))delete m.recordDraft;')
 .replace(/.*if\(!accountLocal.getItem\('mahjongV3OfficialCloudCheckpoint:06fc.*\n/,'')
 .replace('async function checkAppUpdate(manual=false){','async function checkAppUpdate(manual=false){return;')
 .replace('id="globalCloudStatus"','id="globalCloudStatus" tabindex="0" onclick="showPage(\'sync\')" onkeydown="if(event.key===\'Enter\')this.click()"')
 .replace('<b>☁</b>同期','<b>◎</b>アカウント').replaceAll('v3.0 正式版','v4.0 開発版')
 .replace('</head>','<style>#saveStatus{display:none!important}#globalCloudStatus{cursor:pointer;display:inline-block;background:#eff5ff;color:#215ca6;border-radius:99px;padding:6px 9px;line-height:1.4}#globalCloudStatus[data-sync-state="synced"]{background:#e8f6ed}#globalCloudStatus[data-sync-state="offline"],#globalCloudStatus[data-sync-state="conflict"]{background:#fff3db}.v4action{display:block;width:100%;margin-top:10px;padding:12px;background:#eef4fc;color:#1954a0;border:1px solid #d6e3f2;border-radius:12px}#owner{overflow-wrap:anywhere;font-weight:bold}.top{gap:5px;flex-wrap:wrap}@media(max-width:380px){.top{padding:14px 10px 10px}.top .brand{font-size:14px}}.navin button{font-size:11px}</style></head>')
if(!scoped.includes('writeDraft(a,{key')||scoped.includes('window.location.reload()')||scoped.includes('06fc2370')||!scoped.includes('function save(){'))throw Error('Review v3 save guard')
const shell=read('v4/shell.html').replace('/* CONFIG */',()=>config)
 .replace('/* STORAGE */',()=>read('v4/storage.mjs').replace('export function','function'))
 .replace('/* RESTORE */',()=>cut('const OFFICIAL_AUDIT_ROOM_ID=', 'const OFFICIAL_EXPECTED_MATCHES=')+
 cut('function reconstructBackup(meta,records)', '$("export").onclick')+
 read('v4/restore.mjs').replace('export async function','async function'))
 .replace('/* SYNC */',()=>cut('function stableJson(v)', 'function checkpointKey(roomId)')+
 cut('function normalizeLegacyBackup(data)', 'function prepareImport(data,source)')
 .replace('function normalizeLegacyBackup(data){','function normalizeLegacyBackup(data){data=withoutDrafts(data);')
 .replace('function checkedBackup(data){','function checkedBackup(data){data=withoutDrafts(data);')
 .replace(/ if\(all.length>500\).*\n/,'')+
 read('v4/shared-data.js')+
 read('v4/migration.mjs').replace('export function','function')+
 read('v4/sync.mjs').replaceAll('export async function','async function')+
 'const allowedRoom='+JSON.stringify(process.env.V4_TEST_ROOM||''))
 .replace('/* GAME */',()=>JSON.stringify(scoped).replaceAll('</','<\\/'))
writeFileSync('v4-local.html',shell)
