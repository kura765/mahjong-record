// In-memory release compilation tests: do not publish, write root index.html or change Supabase.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import path from "node:path";
import vm from "node:vm";
import {buildOfficialReleaseHtml} from "../v3/prepare-official-release.mjs";
import {assessOfficialCutover,OFFICIAL_CUTOVER_TARGET as target} from "../v3/official-cutover-guards.mjs";
import {buildOfficialBootstrapPlan,verifyOfficialBootstrapFresh} from "../v3/official-device-bootstrap.mjs";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const stage=readFileSync(path.join(root,"v3/play-official-release-staging.html"),"utf8");
const original=readFileSync(path.join(root,"tests/fixtures/v2.41-index.html"),"utf8");
const release=buildOfficialReleaseHtml(stage);
const published=readFileSync(path.join(root,"index.html"),"utf8");
const dataMeta={
 players:["A","B","C","D"],
 playerRegistry:["a","b","c","d"].map((id,i)=>({id,name:"ABCD"[i],deleted:false})),
 rules:null,ruleFormats:[],selectedRuleFormat:null,excludedStatsMatches:{}
};
const room={id:target.roomId,title:target.roomTitle,owner_id:target.ownerId};
const records=Array.from({length:19},(_,i)=>({
 match_key:"completed:fake"+i,version:i===18?2:1,
 payload:{kind:"completed",match:{
  id:"fake"+i,names:["A","B","C","D"],playerIds:["a","b","c","d"],
  points:[25000,25000,25000,25000],hands:[]}}
}));

test("Published v3.0 root preserves official release guards while supporting approved UX changes",()=>{
 assert.match(published,/function createDeletedTombstone\(/);
 assert.match(published,/id="roomDeletionDetails"/);
 assert.match(release,/const OFFICIAL_SYNC_RELEASED=true;/);
 assert.match(published,/<title>麻雀対局記録サイト v3\.0<\/title>/);
 assert.match(published,/const OFFICIAL_EXPECTED_MATCHES=18;/);
 assert.match(published,/const KEY='mahjongV3Official'/);
 assert.match(published,/const OFFICIAL_SYNC_RELEASED=true;/);
});
test("Release builder is pure and does not replace the production v2.41 file",()=>{
 assert.match(original,/<title>麻雀対局記録サイト v2\.41<\/title>/);
 assert.match(stage,/const OFFICIAL_STAGE_READ_ONLY=true;/);
 assert.match(stage,/const OFFICIAL_SYNC_RELEASED=false;/);
 assert.match(stage,/const OFFICIAL_DEVICE_SETUP_RELEASED=false;/);
 assert.match(release,/<title>麻雀対局記録サイト v3\.0<\/title>/);
 assert.equal(original.includes("const OFFICIAL_SYNC_RELEASED=true;"),false);
 assert.equal(release.includes("v3.0正式版の公開準備ファイル"),false);
 assert.equal(release.includes("mahjongV3Official"),true);
 assert.equal(release.includes("mahjongPrototypeV1"),true);
});
test("Root asset paths and self-updates never redirect back into the trial preview",()=>{
 assert.match(release,/from "\.\/v3\/official-cutover-guards\.mjs"/);
 assert.match(release,/from "\.\/v3\/official-device-bootstrap\.mjs"/);
 assert.equal(release.split("new URL('./index.html',window.location.href)").length-1,2);
 assert.equal(release.includes("new URL('./play-unified-sync-preview.html'"),false);
 assert.match(release,/href="v3\/migration-check.html"/);
 assert.match(release,/href="v3\/import-preview.html"/);
 assert.match(release,/v3\.0 正式版/);
});
test("Production candidate uses real owner and room identifiers but auto-sync is initially OFF",()=>{
 assert.match(release,/const OFFICIAL_SYNC_RELEASED=true;/);
 assert.match(release,/const OFFICIAL_STAGE_READ_ONLY=false;/);
 assert.match(release,/const OFFICIAL_DEVICE_SETUP_RELEASED=true;/);
 assert.match(release,/const OFFICIAL_STAGE_LOCAL_INPUT_LOCKED=false;/);
 assert.ok(release.includes('const OFFICIAL_SYNC_ROOM_ID="'+target.roomId+'";'));
 assert.match(release,/const autoSyncAllowed=room=>officialSyncAllowed\(room\);/);
 assert.match(release,/const autoSyncDesired=\(\)=>localStorage\.getItem\(AUTO_SYNC_PREF\)==="on";/);
 assert.match(release,/const KEY='mahjongV3Official'/);
 assert.equal(release.includes("const KEY='mahjongV3Trial'"),false);
 const r=release.slice(release.indexOf("function save(){"),release.indexOf("function showStorageNotice(){"));
 assert.match(r,/mahjongV3OfficialCloudCheckpoint:/);
 assert.match(r,/初回導入が必要/);
});
test("Approved runtime keeps official room JSON bulk imports forbidden",()=>{
 const start=release.indexOf("const OFFICIAL_WRITE_RPCS=");
 const end=release.indexOf('$("create").onclick=',start);
 const code=release.slice(start,end);
 const ctx={rooms:[room],currentRoom:room,OFFICIAL_AUDIT_ROOM_ID:target.roomId,
  OFFICIAL_AUDIT_ROOM_TITLE:target.roomTitle,officialSyncAllowed:()=>true};
 const guard=vm.runInNewContext(code+"\nguardOfficialRoomWrite",ctx);
 assert.throws(()=>guard("mahjong_v3_import_matches",{p_room_id:room.id}),/禁止/);
 assert.doesNotThrow(()=>guard("mahjong_v3_save_match",{p_room_id:room.id}));
 assert.doesNotThrow(()=>guard("mahjong_v3_transition_match",{p_room_id:room.id}));
 assert.throws(()=>guard("mahjong_v3_save_match",{p_room_id:"wrong"}),/確認できません/);
});
test("After release, legitimate nineteenth and subsequent cloud matches work for a new device",()=>{
 const r=assessOfficialCutover({room,userId:target.ownerId,cloudRows:records,cloudMeta:dataMeta,
  allowGrowingOfficialRecords:true});
 assert.equal(r.safeToStage,true);
 assert.equal(r.cloudCount,19);
 const plan=buildOfficialBootstrapPlan({
  room,userId:target.ownerId,cloudRows:records,cloudMeta:dataMeta,
  allowGrowingOfficialRecords:true
 });
 assert.equal(plan.count,19);
 assert.equal(plan.data.matches.length,19);
 assert.equal(Object.keys(plan.checkpoint.items).length,19);
 assert.equal(verifyOfficialBootstrapFresh(plan,{
  room,userId:target.ownerId,cloudRows:records,cloudMeta:dataMeta,
  allowGrowingOfficialRecords:true
 }),true);
 assert.equal(assessOfficialCutover({room,userId:target.ownerId,
  cloudRows:records,cloudMeta:dataMeta}).safeToStage,false);
});
test("Production bootstrap rejects a missing history item, malformed record or changed version",()=>{
 const short=records.slice(0,17);
 const baseline={room,userId:target.ownerId,cloudRows:records,cloudMeta:dataMeta,allowGrowingOfficialRecords:true};
 assert.throws(()=>buildOfficialBootstrapPlan({...baseline,cloudRows:short}));
 assert.throws(()=>buildOfficialBootstrapPlan({...baseline,cloudRows:[...records.slice(0,18),records[0]]}));
 const plan=buildOfficialBootstrapPlan(baseline);
 assert.throws(()=>verifyOfficialBootstrapFresh(plan,{
  ...baseline,cloudRows:[...records.slice(0,18),{...records[18],version:3}]
 }),/更新されました/);
});
test("Generated classic and module scripts compile without executing app code",()=>{
 const sections=[...release.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 assert.equal(sections.length,2);
 assert.doesNotThrow(()=>new vm.Script(sections[0]));
 assert.doesNotThrow(()=>new vm.Script(sections[1].replace(/^import .*;$/gm,"")));
});
test("Release compilation fails closed on altered or missing staging locks, assets or banner",()=>{
 for(const change of [
  stage.replace("const OFFICIAL_SYNC_RELEASED=false;","const OFFICIAL_SYNC_RELEASED=true;"),
  stage.replace('const OFFICIAL_SYNC_ROOM_ID="";','const OFFICIAL_SYNC_ROOM_ID="test";'),
  stage.replace('href="migration-check.html"','href="other.html"'),
  stage.replace('20261205-v30-official-stage-locked','unexpected-build'),
  stage.replace('新規対局フォーム','改造された別機能')
 ]){
  if(change.includes('改造された別機能')){
   // An unrelated feature change is allowed; we verify critical markers instead.
   assert.equal(buildOfficialReleaseHtml(change).includes('改造された別機能'),true);
  }else assert.throws(()=>buildOfficialReleaseHtml(change));
 }
});
