import './sharing-build.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
let html=readFileSync('mahjong-v4-T7.html','utf8')
const encoded=html.match(/^const game=(.*)$/m)[1]
let game=JSON.parse(encoded)
const old=game.match(/<section class="page" id="sync">[\s\S]*?<\/section>[\s\S]*?<\/section>/)[0]
const cut=(a,b)=>old.slice(old.indexOf(a),old.indexOf(b,old.indexOf(a)))
const resolve=cut('<div id="syncResolve"','<button class="v4action" onclick')
const account=`<section class="page" id="sync"><div class="h1">アカウント</div>
<div class="card"><div class="small muted">ログイン中</div><div id="owner"></div>
<p id="syncDetail" role="status"></p><div class="small muted">対局記録は自動で同期されます。<br>検証用の記録のみ表示しています。</div>
${resolve.replace('<p>','<p id="conflictHelp">')}</div>
<div class="card" id="shareRoom">
<details id="sharing"><summary>共有<span>閲覧専用</span></summary>
<p class="small muted">コードを知っている人は、ログインせずに対局履歴や成績を閲覧できます。</p>
<button class="v4action" id="shareCreate">閲覧コードを発行（30日間）</button>
${cut('<input id="shareToken"','<ul id="shareLinks"')}
<ul id="shareLinks"></ul><button class="v4action" id="shareRefresh" hidden>一覧を再取得</button></details>
<details><summary>設定<span>切り替え・ログアウトなど</span></summary>
${cut('<button class="v4action" onclick','</div></section>')}
</details>
<details id="advanced"><summary>同期の詳細</summary>
<button class="v4action" id="syncNow">今すぐ同期を確認</button>
<button class="v4action" id="migrationPreview" hidden>正式ルームの移行内容を確認</button></details>
<p id="shareNote" role="status"></p></div></section>`
game=game.replace(old,()=>account).replace('v4.0 検証用','v4.0 T8 検証版').replace('</head>',`<style>
#sync [hidden],#shareNote:empty,#shareLinks:empty,#shareToken[hidden]+p{display:none!important}
#sync .card+.card{margin-top:14px}#owner{font-size:17px;margin-top:5px}
#syncDetail{font-weight:650;overflow-wrap:anywhere;margin:14px 0 6px}
#syncDetail[data-state=synced],#globalCloudStatus[data-sync-state=synced]{color:#176443}
#syncDetail[data-state=conflict],#syncDetail[data-state=offline]{color:#994509}
#shareRoom{padding:0 16px}#shareRoom details+details,#advanced{border-top:1px solid #e3e9ef}
#shareRoom details[open]{padding-bottom:14px}#shareRoom summary{cursor:pointer;padding:17px 0;font-weight:650}
#shareRoom summary span{font-size:12px;color:var(--muted);font-weight:400;margin-left:12px}
#shareRoom details,#shareRoom summary{transition:none;animation:none}#shareLinks{padding:0;list-style:none;font-size:13px}
#shareLinks li{margin-top:14px}#shareNote{font-size:14px;padding-bottom:14px}
#sync .v4action{cursor:pointer;font:inherit}#shareLinks button,#sync button[onclick="parent.logout()"]{color:#a33232;background:white;border-color:#ead5d5}
#shareToken{padding:12px;border:1px solid #ccd8e3;border-radius:10px}
header.top{background:transparent;color:inherit}#globalCloudStatus{font-size:12px}
</style></head>`)
assert(!account.includes('name="accountMenu"'))
assert.equal(account.split('<details id="advanced">')[0].match(/<details/g).length,account.split('<details id="advanced">')[0].match(/<\/details>/g).length)
for(const id of ['owner','syncDetail','syncNow','syncPull','syncBackup','shareRoom','shareToken','shareCreate','shareGuest','shareNote','migrationPreview','shareRefresh','shareLinks'])assert.equal(account.split('id="'+id+'"').length,2,id)
assert(!account.split('<details')[0].split('<div id="syncResolve"')[0].includes('<button'))
html=html.replace(encoded,()=>JSON.stringify(game).replaceAll('</','<\\/'))
.replace('T7 ｜','T8 ｜').replace('検証版 T7','検証版 T8')
.replace(/<p>初回設定のテスト.*?<\/p><p>.*?<\/p>/,'<p>T6・T7と同じ検証用の記録を開きます。正式版の記録には影響しません。</p>')
.replace(/<button type="button" id="check".*?<\/button>/,'')
.replace('</form></main>','</form><details><summary style="cursor:pointer">ログインできないとき</summary><button type="button" id="check" disabled>接続テスト</button></details></main>')
.replace("show('初回は空の状態から始まります。')","show('ログインすると記録を自動で読み込みます。')")
.replace("doc.getElementById('syncDetail').textContent=(test?'初回設定テスト ｜ ':'')+detail",`const info=doc.getElementById('syncDetail')
   info.dataset.state=state
   info.textContent=detail
   doc.getElementById('conflictHelp').hidden=!message.includes('競合')`)
.replace("refresh.onclick=()=>perform(async()=>{await renderLinks();note.textContent='閲覧リンクを確認しました。'})",`const sharing=doc.getElementById('sharing')
 const loadLinks=()=>perform(async()=>{
  refresh.hidden=false
  await renderLinks()
  refresh.hidden=true
  note.textContent=''
 })
 refresh.onclick=loadLinks
 sharing.ontoggle=()=>{
  if(sharing.open)loadLinks()
  else if(!busy)note.textContent=''
 }`)
assert(html.includes('sharing.ontoggle')&&html.includes('info.dataset.state'))
writeFileSync('mahjong-v4-T8.html',html)
