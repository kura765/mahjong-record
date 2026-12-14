// Builds in memory by default. No deploy or cloud calls.
import './compact-build.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
let html=readFileSync('mahjong-v4-T8.html','utf8')
function edit(a,b){
 const prior=html
 html=html.replace(a,()=>b)
 assert.notEqual(html===prior,true,String(a))
}
const encoded=html.match(/^const game=(.*)$/m)[1]
const game=JSON.parse(encoded)
.replace('identity.name=n;', 'identity.previousNames=[...new Set([...(identity.previousNames||[]),old])];identity.name=n;')
.replace('if(known.get(id)!==name)throw', 'if(known.get(id)!==name&&!data.playerRegistry.find(p=>p.id===id)?.previousNames?.includes(name))throw')
.replace('db.playerRegistry.filter(p=>p.deleted),el=', 'db.playerRegistry.filter(p=>p.deleted&&!p.retired),el=')
.replace('p.id===id&&p.deleted)', 'p.id===id&&p.deleted&&!p.retired)')
.replace('このプレイヤーが登場する過去の対局履歴は残りますが、登録情報とIDからの成績復活はできなくなります。','過去の対局履歴と照合用のID・名前は残ります。削除済み一覧からは消え、復活できなくなります。')
.replace('db.playerRegistry=before.filter(item=>item.id!==id);', 'db.playerRegistry=used?before.map(item=>item.id===id?{...item,retired:true}:item):before.filter(item=>item.id!==id);')
.replace('identity.deleted=false;db.players.push(identity.name);','identity.deleted=false;db.players=db.playerRegistry.filter(p=>!p.deleted).map(p=>p.name);')
.replace('閲覧専用の共有と','半荘の削除、プレイヤーの変更、対局ルールの設定も同期します。閲覧専用の共有と')
.replace('v4.0 T8 検証版','v4.0')
.replace('<br>検証用の記録のみ表示しています。','')
.replace(/<button [^>]*id="migrationPreview"[^>]*>.*?<\/button>/,'')
.replace('patch-version">v3.0','patch-version">v4.0')
.replace('<section><h3>v3.0','<section><h3>v4.0（アカウントと自動同期）</h3><p>ログイン時に対局履歴と成績を復元します。確定した局と中断した半荘は自動で同期し、入力途中の選択は端末ごとに保持します。閲覧専用の共有とアカウント切り替えは「アカウント」にまとめました。</p></section><section><h3>v3.0')
.replace(/この端末に記録を保存します。.*?読み込んでください。/,'ログイン中のアカウントの記録を端末にも保存します。機種変更前に「同期済み」を確認してください。')
.replace(/ホーム画面版で変更が反映されない場合は.*?(?=<div class="settings-update-history">)/,'最新版を読み込むには「同期済み」を確認してサイトを開き直してください。</p>')
.replace(/const APP_BUILD='[^']+';/,"const APP_BUILD='20261214-v40';")
.replace('onclick="exportCloudBackupFromSettings()"','onclick="parent.downloadRoom()"')
.replace('ログイン不要の閲覧ページを開く','閲覧ページを開く')
assert(game.includes('v4.0（アカウント')&&!game.includes('migrationPreview'))
for(const [,s] of game.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new Script(s)
edit(encoded,JSON.stringify(game).replaceAll('</','<\\/'))
edit('T8 ｜ ','v4.0 ｜ ')
edit('検証版 T8','v4.0')
edit('T6・T7と同じ検証用の記録を開きます。正式版の記録には影響しません。','ログインすると対局履歴と成績が自動で開きます。')
edit("show('ログインすると記録を自動で読み込みます。')","show('初めての方は「新規アカウント作成」から登録できます。')")
edit(/async function previewExistingRoom[\s\S]*?(?=function mountSharing)/,'')
edit(/ const migration=doc.getElementById\('migrationPreview'\)/,'')
edit(' migration.hidden=uid!==OFFICIAL_EXPECTED_OWNER_ID','')
edit(/ migration.onclick=[\s\S]*?\n \}\)\n\}/,'}')
edit(/  officialReader\(\)\{[\s\S]*?(?=  async setup)/,'')
edit("const title='v4.0 初回設定テスト T6'", "const title='個人の対局記録'")
edit("const marker='mahjong-v4-t6'","const marker='mahjong-v4-personal'")
edit('trial:marker','accountSpace:marker')
edit('payload?.trial','payload?.accountSpace')
edit('let destination=null', 'let destination=null,owner=null')
edit('destination=await prepareTrialSpace({uid,get,current,cache:localStorage})',`destination=null
   owner=null
   const identity=(await get('/auth/v1/user')).data
   if(!current()||identity?.id!==uid)throw new TrialError('再ログインしてください。')
   const target=uid===OFFICIAL_EXPECTED_OWNER_ID?OFFICIAL_AUDIT_ROOM_ID:await prepareTrialSpace({uid,get,current,cache:localStorage})
   const rooms=(await get('/rest/v1/mahjong_v3_rooms?select=id,owner_id&id=eq.'+target+'&owner_id=eq.'+uid)).data
   if(!current()||rooms.length!==1||rooms[0].id!==target||rooms[0].owner_id!==uid||target===allowedRoom)throw new TrialError('保存先の所有者を確認できません。')
   owner=uid
   destination=target`)
edit('destination===allowedRoom||destination===OFFICIAL_AUDIT_ROOM_ID||','destination===allowedRoom||!owner||(destination===OFFICIAL_AUDIT_ROOM_ID)!==(owner===OFFICIAL_EXPECTED_OWNER_ID)||')
edit('検証ルーム以外は利用できません。','保存先が一致しません。')
edit("if(!allowedRoom||id!==allowedRoom||id===official.id)return '端末保存済み・開発版は送信停止中'", "if(!allowedRoom||id!==allowedRoom||(id===official.id)!==(uid===official.owner))return '同期保留・保存先を確認'")
edit(/  const test=true\n  const scopedStorage=.*\n/,'  const scopedStorage=raw=>accountStorage(raw,uid)\n')
edit("  restoring=true;status.textContent='認証成功。検証ルームの対局を復元中…'",'  restoring=true')
edit('ticket===epoch&&allowedRoom!==OFFICIAL_AUDIT_ROOM_ID','ticket===epoch&&!!allowedRoom')
edit('legacy:test?null:localStorage','legacy:localStorage')
edit('owner:test?null:OFFICIAL_EXPECTED_OWNER_ID},testRoom:test?allowedRoom:null','owner:OFFICIAL_EXPECTED_OWNER_ID},testRoom:allowedRoom')
edit('  const result=await restoreAccount(opts)',`  const result=await restoreAccount(opts)
  const marker=JSON.parse(accountLocal.getItem('restore-v1'))
  const savedData=accountLocal.getItem('mahjongV3Official')
  if(!savedData||marker?.room!==allowedRoom||savedData!==accountLocal.getItem('mahjongV3Official_recovery')||accountLocal.getItem('mahjongV3OfficialCloudPullJournal')!==null||result.includes('削除を検出'))throw Error('保存先と端末の記録を確認できません。元の記録を保持しました。')
  checkedBackup(opts.normalize(JSON.parse(savedData)))
  window.downloadRoom=async()=>{
   const data=new Map()
   const store={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}
   try{
    await restoreAccount({...opts,store,migrate:undefined})
    if(!current()||!data.has('mahjongV3Official'))throw Error()
    const a=document.createElement('a')
    a.download='mahjong-cloud-'+Date.now()+'.json'
    a.href=URL.createObjectURL(new Blob([data.get('mahjongV3Official')],{type:'application/json'}))
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000)
   }catch{if(current())alert('クラウドの記録を取得できませんでした。')}
  }`)
edit('配布する場合は閲覧用HTMLとコードを相手に渡してください。','閲覧ページのリンクを相手に共有してください。')
edit('function detach(){','function detach(){\n window.downloadRoom=undefined')
edit("return '削除の同期を保留'", "return '競合・半荘の削除は自動送信できません。端末の記録を保存してからクラウド版に戻せます。'")
edit('if(known.get(id)!==name)throw','if(known.get(id)!==name&&!data.playerRegistry.find(p=>p.id===id)?.previousNames?.includes(name))throw')
edit("if(!appendOnly(remote.meta,local.meta))return '設定変更の同期を保留'\n  rpc='mahjong_v3_append_players'",`rpc='mahjong_v4_update_meta'
  if(!Number.isSafeInteger(meta.version)||meta.version<1)throw Error('version')`)
edit('p_expected_meta:remote.meta','p_expected_meta:meta.payload')
edit("!['mahjong_v3_append_players',","!['mahjong_v4_update_meta',")
edit("if(remote.items.some(item=>!indexed.has(byId(item))))", "if(remote.items.some(item=>!indexed.has(byId(item))||(item.payload.match.status==='削除済み'&&indexed.get(byId(item)).payload.match.status!=='削除済み')))")
assert(game.includes('identity.previousNames=')&&game.includes('retired:true')&&game.includes('!p.retired'))
assert(!html.includes('migrationPreview')&&!html.includes('検証ルーム'))
export const source=html.split('<script>(function(){')[1].split('})();</script>')[0]
new Script('(function(){'+source+'})()')
export const releaseHtml=html
if(process.argv.includes('--candidate'))writeFileSync('v4-candidate.html',html)
