// Run: node --test tests/v3-official-cutover.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {assessOfficialCutover,OFFICIAL_CUTOVER_TARGET as target} from '../v3/official-cutover-guards.mjs';
import {buildOfficialBootstrapPlan,verifyOfficialBootstrapFresh} from '../v3/official-device-bootstrap.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=readFileSync(path.join(root,'v3/official-cutover-guards.mjs'),'utf8');
const trialHtml=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
const stage=readFileSync(path.join(root,'v3/play-official-release-staging.html'),'utf8');
const production=readFileSync(path.join(root,'tests/fixtures/v2.41-index.html'),'utf8');
const published=readFileSync(path.join(root,"index.html"),"utf8");
const room={id:target.roomId,title:target.roomTitle,owner_id:target.ownerId};
const registry=['a','b','c','d'].map((id,i)=>({id,name:'ABCD'[i],deleted:false}));
const meta={players:['A','B','C','D'],playerRegistry:registry,rules:null,excludedStatsMatches:{},ruleFormats:[],selectedRuleFormat:null};
function item(i){
 const id='match'+i;
 return {match_key:'completed:'+id,version:1,payload:{kind:'completed',match:{id,names:['A','B','C','D'],playerIds:['a','b','c','d'],points:[25000,25000,25000,25000],hands:[{label:'東1局'}]}}};
}
const rows=Array.from({length:18},(_,i)=>item(i));
function local(matches){return JSON.stringify({...meta,matches,suspendedMatches:[],active:null});}
function evaluate(options={}){
 return assessOfficialCutover({room,userId:target.ownerId,cloudMeta:meta,cloudRows:rows,trialRaw:local(rows.map(x=>x.payload.match)),...options});
}
test('Official read-only guard recognizes a matching 18-match cloud, with no writes',()=>{
 const result=evaluate();
 assert.equal(result.safeToStage,true);
 assert.equal(result.readOnly,true);assert.equal(result.canWrite,false);
 assert.equal(result.releaseApproved,false);
 assert.equal(result.cloudCount,18);
 assert.equal(result.trial.state,'matches-cloud');
 assert.equal(result.targetDataKey,'mahjongV3Official');
 assert.ok(!result.targetDataKey.includes('Trial'));
 assert.equal(result.requiresExplicitPerDeviceBootstrap,true);
 assert.equal(result.source,'official-cloud-only');
});
test('The extra nineteenth test match is isolated and can never enter a production plan',()=>{
 const nineteen=[...rows.map(x=>x.payload.match),item(18).payload.match];
 const report=evaluate({trialRaw:local(nineteen)});
 assert.equal(report.safeToStage,true);
 assert.equal(report.trial.count,19);
 assert.equal(report.trial.extra,1);
 assert.equal(report.trial.missing,0);
 assert.equal(report.trial.state,'separate-test-data');
 assert.equal(report.canWrite,false);
 assert.match(report.messages.join(' '),/送信しません/);
});
test('Changed or missing local history is diagnostic only; no auto merge',()=>{
 const altered=structuredClone(rows.map(x=>x.payload.match));
 altered[0].points[1]=24000;
 altered.pop();
 const result=evaluate({trialRaw:local(altered)});
 assert.equal(result.trial.changed,1);
 assert.equal(result.trial.missing,1);
 assert.equal(result.trial.state,'separate-test-data');
 assert.equal(result.canWrite,false);
});
test('Rejects same room title with different ID, owner or user identity',()=>{
 for(const options of [{room:{...room,id:'other'}},{room:{...room,owner_id:'other'}},{userId:'viewer'}]){
  const r=evaluate(options);
  assert.equal(r.safeToStage,false);assert.ok(r.issues.length>0);
 }
});
test('Rejects modified live snapshot count, duplicate ID, bad version and missing metadata',()=>{
 const variants=[
  {cloudRows:[...rows,item(18)]},
  {cloudRows:[...rows.slice(0,17),rows[0]]},
  {cloudRows:[...rows.slice(0,17),{...rows[17],version:0}]},
  {cloudMeta:null}
 ];
 for(const options of variants){
  const r=evaluate(options);
  assert.equal(r.safeToStage,false);assert.ok(r.issues.length>0);
 }
});
test('Existing official device data and legacy official checkpoint stop staging rather than overwrite',()=>{
 for(const options of [{officialRaw:'{}'},{trialOfficialCheckpointRaw:'{}'}]){
  const r=evaluate(options);
  assert.equal(r.safeToStage,false);assert.equal(r.canWrite,false);
 }
});
test('Malformed test data is reported but cannot poison the official cloud only snapshot',()=>{
 const r=evaluate({trialRaw:'{not json'});
 assert.equal(r.trial.state,'invalid');
 assert.equal(r.canWrite,false);
 assert.equal(r.safeToStage,true);
});
test('Read-only diagnostic and staging file retain independent keys and explicit write locks',()=>{
 assert.doesNotMatch(source,/localStorage\.(?:setItem|removeItem)|\.rpc\(|\.insert\(|\.update\(|\.delete\(/);
 assert.match(trialHtml,/id="runOfficialCutoverPlan"/);
 const from=trialHtml.indexOf('$("runOfficialCutoverPlan").onclick=');
 const to=trialHtml.indexOf('function compareOfficialBackupContents(',from);
 assert.ok(from>0&&to>from);
 const handler=trialHtml.slice(from,to);
 assert.match(handler,/assessOfficialCutover\(/);
 assert.doesNotMatch(handler,/localStorage\.setItem|commitCloudPull|saveCheckpoint|\.rpc\(|\.upsert\(|\.insert\(/);
 assert.match(stage,/const KEY='mahjongV3Official'/);
 assert.match(stage,/const OFFICIAL_STAGE_READ_ONLY=true;/);
 assert.match(stage,/const OFFICIAL_STAGE_LOCAL_INPUT_LOCKED=true;/);
 assert.match(stage,/const OFFICIAL_SYNC_RELEASED=false;/);
 assert.match(stage,/const OFFICIAL_SYNC_ROOM_ID="";/);
 assert.match(stage,/const autoSyncAllowed=room=>officialSyncAllowed\(room\);/);
 assert.match(stage,/const autoSyncDesired=\(\)=>localStorage\.getItem\(AUTO_SYNC_PREF\)==="on";/);
 assert.doesNotMatch(stage,/const KEY='mahjongV3Trial'/);
 assert.match(production,/<title>麻雀対局記録サイト v2\.41<\/title>/);
 assert.match(published,/<title>麻雀対局記録サイト v3\.0<\/title>/);
});
test('Staging scripts have valid syntax and distinct storage guards',()=>{
 const scripts=[...stage.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 assert.equal(scripts.length,2);
 new vm.Script(scripts[0]);
 new vm.Script(scripts[1].replace(/^import .+;$/gm,''));
 const disabledRpc=scripts[1].indexOf('async function rpc(name,args){');
 const next=scripts[1].indexOf('$("create").onclick=',disabledRpc);
 assert.match(scripts[1].slice(disabledRpc,next),/OFFICIAL_STAGE_READ_ONLY/);
 assert.match(scripts[0],/if\(OFFICIAL_STAGE_LOCAL_INPUT_LOCKED\)/);
});

test('Cloud-only bootstrap creates exactly eighteen official records and a versioned baseline',()=>{
 const plan=buildOfficialBootstrapPlan({
  room,userId:target.ownerId,cloudMeta:meta,cloudRows:rows
 });
 assert.equal(plan.source,'official-cloud-only');
 assert.equal(plan.roomId,target.roomId);
 assert.equal(plan.dataKey,'mahjongV3Official');
 assert.equal(plan.checkpointKey,'mahjongV3OfficialCloudCheckpoint:'+target.roomId);
 assert.equal(plan.count,18);
 assert.equal(plan.data.matches.length,18);
 assert.equal(plan.data.suspendedMatches.length,0);
 assert.equal(plan.data.active,null);
 assert.equal(Object.keys(plan.checkpoint.items).length,18);
 assert.equal(plan.checkpoint.roomId,target.roomId);
 assert.equal(plan.checkpoint.schema,1);
 for(const record of rows){
  assert.equal(plan.checkpoint.items[record.match_key].version,1);
  assert.deepEqual(plan.checkpoint.items[record.match_key].payload,record.payload);
 }
 assert.equal(verifyOfficialBootstrapFresh(plan,{
  room,userId:target.ownerId,cloudMeta:meta,cloudRows:rows
 }),true);
});
test('A new cloud edit, changed metadata, or increased version invalidates prepared bootstrap',()=>{
 const baseline={room,userId:target.ownerId,cloudMeta:meta,cloudRows:rows};
 const plan=buildOfficialBootstrapPlan(baseline);
 for(const overrides of [
  {cloudRows:[...rows.slice(0,17),{...rows[17],version:2}]},
  {cloudRows:[...rows.slice(0,17),{...rows[17],payload:{...rows[17].payload,
    match:{...rows[17].payload.match,points:[26000,24000,25000,25000]}}}]},
  {cloudMeta:{...meta,selectedRuleFormat:'changed'}}
 ]){
  assert.throws(()=>verifyOfficialBootstrapFresh(plan,{...baseline,...overrides}),/更新されました/);
 }
});
test('Bootstrap refuses an occupied official namespace, stale checkpoint, incomplete journal and wrong room',()=>{
 const baseline={room,userId:target.ownerId,cloudMeta:meta,cloudRows:rows};
 for(const options of [
  {officialRaw:'{}'},{officialCheckpointRaw:'{}'},
  {journalRaw:'interrupted'},{room:{...room,id:'different'}},
  {userId:'viewer'}
 ])assert.throws(()=>buildOfficialBootstrapPlan({...baseline,...options}));
});
test('Bootstrap plan data cannot be assembled from the nineteenth trial match',()=>{
 const p=buildOfficialBootstrapPlan({room,userId:target.ownerId,cloudMeta:meta,cloudRows:rows});
 const nineteen=local([...rows.map(x=>x.payload.match),item(18).payload.match]);
 assert.equal(JSON.parse(nineteen).matches.length,19);
 assert.equal(p.data.matches.length,18);
 assert.ok(!JSON.stringify(p.data).includes('match18'));
 assert.ok(!JSON.stringify(p.checkpoint).includes('match18'));
});
test('Staging only installs a cloud-only bootstrap that is locked until explicit release',()=>{
 const module=readFileSync(path.join(root,'v3/official-device-bootstrap.mjs'),'utf8');
 assert.doesNotMatch(module,/localStorage\.|sessionStorage\.|\.rpc\(|\.insert\(|\.update\(/);
 assert.match(stage,/const OFFICIAL_DEVICE_SETUP_RELEASED=false;/);
 assert.match(stage,/id="bootstrapOfficialDevice"[^>]*disabled/);
 const begin=stage.indexOf('$("bootstrapOfficialDevice").onclick=');
 const end=stage.indexOf('function compareOfficialBackupContents(',begin);
 assert.ok(begin>0&&end>begin);
 const handler=stage.slice(begin,end);
 assert.match(handler,/if\(OFFICIAL_STAGE_READ_ONLY\|\|!OFFICIAL_DEVICE_SETUP_RELEASED\|\|!OFFICIAL_SYNC_RELEASED\)/);
 assert.match(handler,/buildOfficialBootstrapPlan\(first\)/);
 assert.match(handler,/verifyOfficialBootstrapFresh\(plan,refreshed\)/);
 assert.match(handler,/commitCloudPull\(localStorage,room.id,null,plan.data,plan.checkpoint\)/);
 assert.match(handler,/localStorage\.setItem\(AUTO_SYNC_PREF,"off"\)/);
 assert.doesNotMatch(handler,/\.rpc\(|\.insert\(|\.upsert\(|\.update\(|\.delete\(/);
 const start=stage.indexOf('function commitCloudPull(');
 assert.match(stage.slice(start,start+300),/if\(OFFICIAL_STAGE_READ_ONLY\)throw Error/);
 assert.match(stage,/function importData\(e\)\{\n if\(OFFICIAL_STAGE_LOCAL_INPUT_LOCKED\)/);
 assert.match(stage,/function commitMerge\(\)\{\n if\(OFFICIAL_STAGE_LOCAL_INPUT_LOCKED\)/);
});
