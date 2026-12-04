// Run: node --test tests/v3-official-cutover.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {assessOfficialCutover,OFFICIAL_CUTOVER_TARGET as target} from '../v3/official-cutover-guards.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=readFileSync(path.join(root,'v3/official-cutover-guards.mjs'),'utf8');
const trialHtml=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
const stage=readFileSync(path.join(root,'v3/play-official-release-staging.html'),'utf8');
const production=readFileSync(path.join(root,'index.html'),'utf8');
const room={id:target.roomId,title:target.roomTitle,owner_id:target.ownerId};
const registry=['a','b','c','d'].map((id,i)=>({id,name:'ABCD'[i],deleted:false}));
const meta={players:['A','B','C','D'],playerRegistry:registry,rules:null,excludedStatsMatches:{},ruleFormats:[],selectedRuleFormat:null};
function item(i){
 const id='match'+i;
 return {match_key:'completed:'+id,version:1,payload:{kind:'completed',match:{id,names:['A','B','C','D'],playerIds:['a','b','c','d'],points:[25000,25000,25000,25000],hands:[{label:'東1局'}]}}};
}
const rows=Array.from({length:13},(_,i)=>item(i));
function local(matches){return JSON.stringify({...meta,matches,suspendedMatches:[],active:null});}
function evaluate(options={}){
 return assessOfficialCutover({room,userId:target.ownerId,cloudMeta:meta,cloudRows:rows,trialRaw:local(rows.map(x=>x.payload.match)),...options});
}
test('Official read-only guard recognizes a matching 13-match cloud, with no writes',()=>{
 const result=evaluate();
 assert.equal(result.safeToStage,true);
 assert.equal(result.readOnly,true);assert.equal(result.canWrite,false);
 assert.equal(result.releaseApproved,false);
 assert.equal(result.cloudCount,13);
 assert.equal(result.trial.state,'matches-cloud');
 assert.equal(result.targetDataKey,'mahjongV3Official');
 assert.ok(!result.targetDataKey.includes('Trial'));
 assert.equal(result.requiresExplicitPerDeviceBootstrap,true);
 assert.equal(result.source,'official-cloud-only');
});
test('The extra fourteenth test match is isolated and can never enter a production plan',()=>{
 const fourteen=[...rows.map(x=>x.payload.match),item(13).payload.match];
 const report=evaluate({trialRaw:local(fourteen)});
 assert.equal(report.safeToStage,true);
 assert.equal(report.trial.count,14);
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
  {cloudRows:[...rows,item(13)]},
  {cloudRows:[...rows.slice(0,12),rows[0]]},
  {cloudRows:[...rows.slice(0,12),{...rows[12],version:0}]},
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
