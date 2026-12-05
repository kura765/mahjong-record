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
 R('if(matches.length!==OFFICIAL_EXPECTED_MATCHES)warnings.push("半荘数が想定の18件と一致しません。");',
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
 R("18半荘を読み取り専用で点検","正式クラウドを読み取り専用で点検","正式監査ボタン");
 R('<body><div role="status" style="position:sticky;top:0;z-index:150;background:#fff0d9;color:#633b0c;border-bottom:2px solid #d2922b;padding:12px 16px;text-align:center;font-weight:750">v3.0正式版の公開準備ファイルです。未承認のため対局保存・クラウド書き込み・自動同期はすべて無効です。普段の記録にはv2.41を使用してください。</div>',
   '<body>',"試験バナー");
 R("<h4>正式公開前の必須確認</h4>","<h4>正式運用の確認事項</h4>","公開後の確認見出し");
 R("aria-label=\"正式公開前の必須確認\"","aria-label=\"正式運用の確認事項\"","公開後の確認ラベル");
 R("安全のため、未確認の項目がある間は正式公開できません。この表示は公開操作ではありません。","初回セットアップ前に端末のバックアップと正式クラウドの内容を確認してください。","公開後の説明");
 R("正式端末の初回セットアップ（正式公開の承認後のみ）","正式端末の初回セットアップ","初回セットアップ見出し");
 R("公開承認までボタンは使用できません。","端末・クラウドのバックアップを確認してから初回セットアップを行ってください。","初回セットアップ説明");
 R("専用テストルームまたは「V3_移行復旧テスト_複製専用」では、初回復元で同期基準を作成した後に利用できます。保存時と約15秒ごとに確認し、競合時は停止します。正式運用ルームでは無効です。","正式ルームでは初回セットアップと記録の確認後に自動同期を利用できます。初期状態はOFFです。保存時と約15秒ごとに確認し、競合時は停止します。","公開後の同期説明");
 R("{name:\"正式公開の明示的な承認\",state:\"pending\",description:\"未承認\"}","{name:\"正式公開の明示的な承認\",state:\"verified\",description:\"2026-12-05に承認済み\"}","最終承認の表示");
 R("<p id=\"officialBootstrapStatus\" class=\"small\" role=\"status\">正式公開前：利用不可</p>","<p id=\"officialBootstrapStatus\" class=\"small\" role=\"status\">未実施</p>","初回セットアップ初期表示");
 R("事前診断完了：データ分離の準備条件は確認できました。正式同期は未承認・無効のままです。","事前診断完了：データ分離を確認しました。初回セットアップ後に正式同期を利用できます。","データ分離診断結果");
 R("{name:\"切替直前の端末同期基準・最新バックアップ・新規変更の再確認\",state:\"pending\",description:\"12/4追加分を含む最新JSONと正式クラウドは照合済み。両端末の同期基準・切替直前の追加変更は別途確認\"}","{name:\"各端末の初回セットアップと同期基準の確認\",state:\"pending\",description:\"正式クラウド18半荘は照合済み。各端末で初回セットアップと記録確認が必要\"}","未実施の端末準備");
 for(const forbidden of ['const OFFICIAL_SYNC_RELEASED=false;','const OFFICIAL_STAGE_READ_ONLY=true;',
   'const OFFICIAL_DEVICE_SETUP_RELEASED=false;',"new URL('./play-unified-sync-preview.html'","const KEY='mahjongV3Trial'"])
  if(template.includes(forbidden))throw Error("未公開設定が残っています");
 if(template.split('const OFFICIAL_SYNC_ROOM_ID="'+id+'";').length!==2)
  throw Error("正式ルームIDの出力が不正です");
 return template;
}
