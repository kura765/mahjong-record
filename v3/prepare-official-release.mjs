// Produce the candidate root HTML in memory only. Publishing requires separate approval.
import {OFFICIAL_CUTOVER_TARGET} from "./official-cutover-guards.mjs";
export const PRODUCTION_RELEASE_BUILD="20261205-v30-official-release";
function replaceChecked(s,a,b,name,n=1){
 const found=s.split(a).length-1;
 if(found!==n)throw Error("正式リリース生成停止："+name+"（想定"+n+"、実際"+found+"）");
 return s.split(a).join(b);
}
export function buildOfficialReleaseHtml(template){
 if(typeof template!=="string"||template.length<250000)
  throw Error("リリース元ファイルが不完全です");
 const R=(a,b,label,count=1)=>{template=replaceChecked(template,a,b,label,count)};
 const id=OFFICIAL_CUTOVER_TARGET.roomId;
 R("20261205-v30-official-stage-locked",PRODUCTION_RELEASE_BUILD,"ビルド番号",2);
 R('const OFFICIAL_SYNC_RELEASED=false;','const OFFICIAL_SYNC_RELEASED=true;',"正式同期ロック");
 R('const OFFICIAL_STAGE_READ_ONLY=true;','const OFFICIAL_STAGE_READ_ONLY=false;',"書込ロック");
 R('const OFFICIAL_DEVICE_SETUP_RELEASED=false;','const OFFICIAL_DEVICE_SETUP_RELEASED=true;',"初期導入ロック");
 R('const OFFICIAL_SYNC_ROOM_ID="";','const OFFICIAL_SYNC_ROOM_ID="'+id+'";',"固有ルームID");
 R('const OFFICIAL_STAGE_LOCAL_INPUT_LOCKED=true;','const OFFICIAL_STAGE_LOCAL_INPUT_LOCKED=false;',"端末入力ロック");
 R('from "./official-cutover-guards.mjs";','from "./v3/official-cutover-guards.mjs";',"モジュール1");
 R('from "./official-device-bootstrap.mjs";','from "./v3/official-device-bootstrap.mjs";',"モジュール2");
 R("new URL('./play-unified-sync-preview.html',window.location.href)","new URL('./index.html',window.location.href)","更新先",2);
 R('href="migration-check.html"','href="v3/migration-check.html"',"補助リンク1");
 R('href="import-preview.html"','href="v3/import-preview.html"',"補助リンク2");
 R("v3.0 機能統合プレビュー","v3.0 正式版","バージョン表示",2);
 R("自動同期は専用テストルームと移行検証用の複製ルームだけで利用できます。正式運用ルームは自動更新しません。",
   "正式ルームは初回セットアップを完了してから使用します。自動同期は初期状態OFFです。バックアップと端末データを確認後、必要な場合だけONにしてください。","正式同期の説明");
 R('if(matches.length!==OFFICIAL_EXPECTED_MATCHES)warnings.push("半荘数が想定の13件と一致しません。");',
   'if(matches.length<OFFICIAL_EXPECTED_MATCHES)warnings.push("正式クラウドの半荘数が移行基準を下回っています。");',"公開後の件数判定1");
 R('if(cloud.items.length!==OFFICIAL_EXPECTED_MATCHES)',
   'if(cloud.items.length<OFFICIAL_EXPECTED_MATCHES)',"公開後の件数判定2");
 R('return {ready:cloud.items.length===OFFICIAL_EXPECTED_MATCHES&&metadataMatches&&',
   'return {ready:cloud.items.length>=OFFICIAL_EXPECTED_MATCHES&&metadataMatches&&',"公開後の件数判定3");
 R('file.items.length===OFFICIAL_EXPECTED_MATCHES&&cloud.items.length===OFFICIAL_EXPECTED_MATCHES;',
   'file.items.length>=OFFICIAL_EXPECTED_MATCHES&&cloud.items.length>=OFFICIAL_EXPECTED_MATCHES;',
   "公開後の件数判定4");
 R('$("officialReleaseDecision").textContent="公開不可：確認待ち "+report.pending+\n  "項目。安全ロック "+(report.locked?"有効":"要再確認")+"。最終承認前は公開しません。";',
   '$("officialReleaseDecision").textContent="v3.0正式版：公開承認済み。初回セットアップとバックアップを確認するまで自動同期はOFFです。";',
   "正式公開後の表示");
 R("13半荘を読み取り専用で点検","正式クラウドを読み取り専用で点検","正式監査ボタン");
 R('<body><div role="status" style="position:sticky;top:0;z-index:150;background:#fff0d9;color:#633b0c;border-bottom:2px solid #d2922b;padding:12px 16px;text-align:center;font-weight:750">v3.0正式版の公開準備ファイルです。未承認のため対局保存・クラウド書き込み・自動同期はすべて無効です。普段の記録にはv2.41を使用してください。</div>',
   '<body>',"試験バナー");
 for(const forbidden of ['const OFFICIAL_SYNC_RELEASED=false;','const OFFICIAL_STAGE_READ_ONLY=true;',
   'const OFFICIAL_DEVICE_SETUP_RELEASED=false;',"new URL('./play-unified-sync-preview.html'","const KEY='mahjongV3Trial'"])
  if(template.includes(forbidden))throw Error("未公開設定が残っています");
 if(template.split('const OFFICIAL_SYNC_ROOM_ID="'+id+'";').length!==2)
  throw Error("正式ルームIDの出力が不正です");
 return template;
}
