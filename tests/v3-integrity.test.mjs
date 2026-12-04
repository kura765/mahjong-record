// Run: node --test tests/v3-integrity.test.mjs
// Pure-function regression tests. No Supabase project or external packages needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'..');
const html=readFileSync(path.join(root,'v3/cloud.html'),'utf8');
const trial=readFileSync(path.join(root,'v3/play.html'),'utf8');
const parityPreview=readFileSync(path.join(root,'v3/play-v241-preview.html'),'utf8');
const production=readFileSync(path.join(root,'index.html'),'utf8');
const sql=readFileSync(path.join(root,'supabase/v3_isolated_schema.sql'),'utf8');
const script=html.split('<script type="module">')[1]?.split('</script>')[0];
assert.ok(script,'cloud module missing');

function extract(start,end){
 const a=script.indexOf(start),b=script.indexOf(end,a+start.length);
 assert.ok(a>=0&&b>a,`function boundaries missing: ${start}`);
 return script.slice(a,b);
}
const stableCode=extract('function stableJson(', 'function stopAutoSync(').replace('return CHECKPOINT_PREFIX+roomId;','return "mahjongV3TrialCloudCheckpoint:"+roomId;');
const candidateCode=extract('function originalMatchId(', '$("scanUpdates").onclick');
const pullCode=extract('function comparePullData(', 'function invalidatePull(');
const guidedCode=extract('function planGuidedSync(', '$("guideSync").onclick');
const pendingCode=extract('const matchStateLabel=', 'function countLocalChanges(');
const validateCode=extract('function checkedBackup(', 'function prepareImport(');
const restoreCode=extract('function reconstructBackup(', '$("export").onclick');
const mocks={
 window:{addEventListener(){}},
 Blob: class Blob { constructor(items){this.size=Buffer.byteLength(items.join(''));} }
};
const evaluated=vm.runInNewContext(
 stableCode+candidateCode+validateCode+restoreCode+pullCode+pendingCode+guidedCode+
 '\n({stableJson,buildUpdateCandidates,checkedBackup,reconstructBackup,comparePullData,planGuidedSync})',
 mocks,
 {timeout:1000}
);
const {stableJson,buildUpdateCandidates,checkedBackup,reconstructBackup,comparePullData,planGuidedSync}=evaluated;
const reg=['a','b','c','d'].map(id=>({id,name:id.toUpperCase(),deleted:false}));
const freshMatch=(id,round=0)=>({
 id,names:['A','B','C','D'],playerIds:['a','b','c','d'],
 points:[25000,25000,25000,25000],hands:Array.from({length:round},(_,i)=>({round:i}))
});
const meta={players:['A','B','C','D'],playerRegistry:reg,rules:null,ruleFormats:[],selectedRuleFormat:null,excludedStatsMatches:{}};
function fixture({completed=[],suspended=[],active=null}={}){
 return {...structuredClone(meta),matches:completed,suspendedMatches:suspended,active};
}
function record(kind,id,round=0){
 return {key:kind+':'+id,payload:{kind,match:freshMatch(id,round)}};
}
function snapshot(item,version=1){
 return {match_key:item.key,payload:item.payload,version};
}
function checkpoint(item,version=1){
 return {schema:1,roomId:'room1',meta:structuredClone(meta),items:{[item.key]:{version,payload:item.payload}}};
}
function checked(items){
 return {meta:structuredClone(meta),items};
}
function rejects(f,regexp){
 assert.throws(f,e=>regexp.test(String(e.message||e)));
}
const importReviewCode=extract('function reviewImportDestination(', '$("upload").onclick=');
const reviewImportDestination=vm.runInNewContext(stableCode+candidateCode+importReviewCode+
 '\nreviewImportDestination',mocks,{timeout:1000});
test('Migration preflight counts new and identical records in empty or matching destination',()=>{
 const a=record('completed','m1',1),b=record('suspended','m2',1);
 const empty=reviewImportDestination(checked([a,b]),null,[],'JSONファイル：backup.json');
 assert.equal(empty.existing,0);
 assert.equal(empty.additional,2);
 const same=reviewImportDestination(checked([a,b]),meta,[snapshot(a),snapshot(b)],'JSONファイル：backup.json');
 assert.equal(same.identical,2);
 assert.equal(same.additional,0);
});
test('Migration preflight refuses mixing legacy records with an existing trial room',()=>{
 const a=record('completed','m1'),b=record('suspended','m2');
 rejects(()=>reviewImportDestination(checked([a,b]),meta,[snapshot(a)],'このブラウザの通常保存データ'),/新しい共有ルーム/);
 rejects(()=>reviewImportDestination(checked([a,b]),meta,[snapshot(a)],'JSONファイル：export.json'),/新しい共有ルーム/);
});
test('Migration preflight rejects altered content, lifecycle clashes and incompatible settings',()=>{
 const a=record('active','m1',1);
 rejects(()=>reviewImportDestination(checked([a]),meta,[snapshot(record('active','m1',2))],'v3.0試験入力（このブラウザ）'),/異なる同名半荘/);
 rejects(()=>reviewImportDestination(checked([a]),meta,[snapshot(record('completed','m1',1))],'v3.0試験入力（このブラウザ）'),/別状態/);
 rejects(()=>reviewImportDestination(checked([a]),{...meta,players:['X']},[],'v3.0試験入力（このブラウザ）'),/設定/);
});
test('Migration upload requires destination preflight before RPC and does not change v2.22 keys',()=>{
 const upload=extract('$("upload").onclick=async()=>{','pending();');
 assert.match(upload,/reviewImportDestination\(plan/);
 assert.ok(upload.indexOf('reviewImportDestination(plan')<upload.indexOf('mahjong_v3_import_matches'));
 assert.match(script,/const primary=localStorage.getItem\(MAIN_KEY\)/);
 assert.doesNotMatch(upload,/localStorage\.setItem\(MAIN_KEY/);
});
test('Parity preview preserves v2.41 calculation, settlement, rule and Excel implementations',()=>{
 const segment=(source,start,end)=>{
  const a=source.indexOf(start),b=source.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a,'missing segment '+start);
  return source.slice(a,b);
 };
 for(const [start,end] of [
  ['const MATCH_RULES=','function rankIndices('],
  ['function calcHand(a,input){','function replayMatch('],
  ['function statsReadFilters(){','function applyStatsFilters('],
  ['function xlsLoad(){','function xlsSheetName('],
  ['function xlsPeriodBounds(','function refreshXlsPeriod(']
 ]){
  assert.equal(segment(parityPreview,start,end),segment(production,start,end),start+' changed');
 }
 assert.match(parityPreview,/async function exportExcel\(\)/);
 assert.match(production,/async function exportExcel\(\)/);
});
test('Parity preview reconstructs unambiguous deleted-player IDs without editing v2.41',()=>{
 const start=parityPreview.indexOf('function normalizeMatchStorage(data){');
 const end=parityPreview.indexOf('function recoverInterruptedPullOnStartup(){',start);
 assert.ok(start>=0&&end>start);
 const code=parityPreview.slice(start,end);
 const sandbox={
  migratedPausedMatch:false,
  allStoredMatches:data=>[...(data.matches||[]),...(data.suspendedMatches||[]),...(data.active?[data.active]:[])],
  playerIdentityId:()=> 'generated'
 };
 const normalize=vm.runInNewContext(code+'\nnormalizeMatchStorage',sandbox,{timeout:1000});
 const base={
  players:['A','B','C','D'],
  playerRegistry:['a','b','c','d'].map((id,i)=>({id,name:'ABCD'[i],deleted:false})),
  matches:[{names:['historical','B','C','D'],playerIds:['h','b','c','d']}],
  suspendedMatches:[],active:null
 };
 const original=JSON.stringify(base);
 const result=normalize(JSON.parse(original));
 assert.equal(result.playerRegistry.length,5);
 assert.equal(result.playerRegistry[4].deleted,true);
 assert.equal(result.playerRegistry[4].id,'h');
 assert.equal(result.playerRegistry[4].name,'historical');
 assert.equal(JSON.stringify(base),original);
 assert.equal(normalize(result).playerRegistry.length,5);
 const invalid=JSON.parse(original);
 invalid.matches.push({names:['other','B','C','D'],playerIds:['h','b','c','d']});
 rejects(()=>normalize(invalid),/異なる名前/);
});
test('Parity preview executes ron, settlement, player statistics and Excel row export end to end',()=>{
 const segment=(a,b)=>{
  const i=parityPreview.indexOf(a),j=parityPreview.indexOf(b,i+a.length);
  assert.ok(i>=0&&j>i,'missing '+a);
  return parityPreview.slice(i,j);
 };
 const prep=`
 const ceil100=v=>Math.ceil(v/100)*100;
 const invalidHanFu=()=>false;
 const orderedPlayers=(a,idx)=>idx;
 const hanDisplayName=n=>n+'翻';
 const statsBaseWinningPoints=()=>null;
 const statsLocalDay=v=>typeof v==='string'?v.slice(0,10):v.toISOString().slice(0,10);
 let db={playerRegistry:[]};
 `;
 const source=prep+
  segment('function calcBase(', 'function nextRoundLabel(')+
  segment('function calcHand(a,input){','// v2.1: final rank')+
  segment('const MATCH_RULES=', 'function ruleDefaults(')+
  segment('function rankIndices(points){','function settlement(')+
  segment('function settlement(a){','function leaderOf(')+
  segment('function statsMatchData(m,id){','function statsAggregate(')+
  segment("const XLS_DATA=", 'let xlsBusy=')+
  segment('function xlsRowsForMatch(m,sheet){','function xlsReadRows(')+
  '\n({calcHand,settlement,xlsRowsForMatch,db})';
 const {calcHand,settlement,xlsRowsForMatch,db}=vm.runInNewContext(source,{}, {timeout:1000});
 const m={id:'smoke-1',title:'統合確認',date:'2026-12-03',names:['A','B','C','D'],
  playerIds:['a','b','c','d'],points:[25000,25000,25000,25000],
  hands:[],rules:null,sticks:0,honba:0,dealer:0,round:0};
 db.playerRegistry.push(...m.names.map((name,i)=>({id:m.playerIds[i],name,deleted:false})));
 const hand={type:'ron',winners:[1],loser:2,riichi:[],tenpai:[],
  hands:{1:{han:1,fu:40,yakuman:0}}};
 const result=calcHand(m,hand);
 assert.deepEqual(Array.from(result.points),[25000,26300,23700,25000]);
 assert.equal(result.points.reduce((a,b)=>a+b,0),100000);
 m.points=Array.from(result.points);
 m.hands.push(hand);
 const final=settlement(m);
 assert.ok(Math.abs(final.byPlayer.reduce((sum,p)=>sum+p.score,0))<1e-9);
 const rows=xlsRowsForMatch(m,'2026年12月');
 assert.equal(rows.length,4);
 assert.deepEqual(rows.map(r=>r[4]),['a','b','c','d']);
 assert.equal(rows[1][7],final.byPlayer[1].score);
 assert.equal(rows[1][8],1);
});
test('Parity preview replays an edited earlier hand into downstream results, player stats and Excel rows',()=>{
 const segment=(a,b)=>{
  const i=parityPreview.indexOf(a),j=parityPreview.indexOf(b,i+a.length);
  assert.ok(i>=0&&j>i,'missing '+a);
  return parityPreview.slice(i,j);
 };
 const prep=`
 const ceil100=v=>Math.ceil(v/100)*100;
 const invalidHanFu=()=>false;
 const orderedPlayers=(a,idx)=>idx;
 const hanDisplayName=n=>n+'翻';
 const statsBaseWinningPoints=()=>null;
 const statsLocalDay=v=>typeof v==='string'?v.slice(0,10):v.toISOString().slice(0,10);
 const roundName=a=>['東','南','西','北'][Math.floor(a.round/4)]+(a.round%4+1)+'局';
 const endDecision=()=>({ended:false});
 let db={playerRegistry:[]};
 `;
 const source=prep+
  segment('function calcBase(', 'function nextRoundLabel(')+
  segment('function nextRoundLabel(', 'function calcHand(')+
  segment('function calcHand(a,input){','// v2.1: final rank')+
  segment('const MATCH_RULES=', 'function ruleDefaults(')+
  segment('function rankIndices(points){','function settlement(')+
  segment('function settlement(a){','function leaderOf(')+
  segment('function statsMatchData(m,id){','function statsAggregate(')+
  segment("const XLS_DATA=", 'let xlsBusy=')+
  segment('function xlsRowsForMatch(m,sheet){','function xlsReadRows(')+
  segment('function handInput(h){','function stateBeforeHand(')+
  '\n({replayMatch,statsMatchData,xlsRowsForMatch,db})';
 const {replayMatch,statsMatchData,xlsRowsForMatch,db}=vm.runInNewContext(source,{}, {timeout:1000});
 const m={id:'edited-smoke',title:'局編集確認',date:'2026-12-03',
  names:['A','B','C','D'],playerIds:['a','b','c','d'],points:[25000,25000,25000,25000],
  hands:[],rules:null,sticks:0,honba:0,dealer:0,round:0,status:'完了'};
 db.playerRegistry.push(...m.names.map((name,i)=>({id:m.playerIds[i],name,deleted:false})));
 const hand1={type:'ron',winners:[1],loser:2,riichi:[],tenpai:[],hands:{1:{han:1,fu:40,yakuman:0}}};
 const hand2={type:'ron',winners:[3],loser:0,riichi:[],tenpai:[],hands:{3:{han:1,fu:40,yakuman:0}}};
 m.hands=[{input:hand1,type:'ron'},{input:hand2,type:'ron'}];
 const original=replayMatch(m,-1,null);
 const editedInput={...hand1,hands:{1:{han:2,fu:40,yakuman:0}}};
 const edited=replayMatch(m,0,editedInput);
 assert.equal(original.updated.length,2);
 assert.equal(edited.updated.length,2);
 assert.equal(edited.updated[1].label,original.updated[1].label);
 assert.deepEqual(Array.from(edited.temp.points).map((p,i)=>p-original.temp.points[i]),[0,1300,-1300,0]);
 const initial={...m,points:Array.from(original.temp.points),hands:original.updated,sticks:original.temp.sticks};
 const revised={...m,points:Array.from(edited.temp.points),hands:edited.updated,sticks:edited.temp.sticks};
 assert.equal(revised.points.reduce((sum,p)=>sum+p,0)+revised.sticks*1000,100000);
 assert.equal(statsMatchData(revised,'b').wins,1);
 assert.equal(statsMatchData(revised,'c').dealin,1);
 assert.ok(Math.abs(statsMatchData(revised,'b').score-statsMatchData(initial,'b').score-1.3)<1e-9);
 const before=xlsRowsForMatch(initial,'2026年12月');
 const after=xlsRowsForMatch(revised,'2026年12月');
 assert.equal(after.length,4);
 assert.ok(Math.abs(after[1][7]-before[1][7]-1.3)<1e-9);
 assert.ok(Math.abs(after[2][7]-before[2][7]+1.3)<1e-9);
 assert.deepEqual(after.map(row=>row[4]),['a','b','c','d']);
});
test('Parity preview invalidates old room baselines on JSON import and full reset',()=>{
 const start=parityPreview.indexOf('function invalidateCloudCheckpointsAfterReplacement(){');
 const end=parityPreview.indexOf('function importData(e){',start);
 assert.ok(start>=0&&end>start);
 const data=new Map([
  ['mahjongV3TrialCloudCheckpoint:room1','one'],
  ['mahjongV3TrialCloudCheckpoint:room2','two'],
  ['mahjongV3Trial','local'],
  ['mahjongPrototypeV1','stable']
 ]);
 const storage={
  get length(){return data.size},
  key:i=>[...data.keys()][i]??null,
  getItem:k=>data.has(k)?data.get(k):null,
  removeItem:k=>data.delete(k)
 };
 const clear=vm.runInNewContext(parityPreview.slice(start,end)+'\ninvalidateCloudCheckpointsAfterReplacement',
  {localStorage:storage},{timeout:1000});
 assert.equal(clear(),2);
 assert.equal(clear(),0);
 assert.equal(data.get('mahjongPrototypeV1'),'stable');
 assert.equal(data.get('mahjongV3Trial'),'local');
 assert.doesNotMatch([...data.keys()].join(','),/mahjongV3TrialCloudCheckpoint:/);
 assert.match(parityPreview,/diagRecord\('バックアップ読込成功'[\s\S]*?invalidateCloudCheckpointsAfterReplacement\(\)/);
 assert.match(parityPreview,/function clearData\(\)[\s\S]*?invalidateCloudCheckpointsAfterReplacement\(\)/);
 assert.match(parityPreview,/if\(p==='sync'&&storageReadError\)/);
});
test('v2.41 feature-parity preview includes latest recording, rules, Excel and isolated v3 cloud storage',()=>{
 assert.match(parityPreview,/id="xlsFile"/);
 assert.match(parityPreview,/id="xlsPeriod"/);
 assert.match(parityPreview,/id="startRuleKiriage"/);
 assert.match(parityPreview,/id="startRuleAgariYame"/);
 assert.match(parityPreview,/id="startRuleTenpaiYame"/);
 assert.match(parityPreview,/fourRiichi/);
 assert.match(parityPreview,/id="sync"/);
 assert.match(parityPreview,/cloud\.html\?embedded=1/);
 assert.match(parityPreview,/const KEY='mahjongV3Trial'/);
 assert.match(parityPreview,/recoverInterruptedPullOnStartup\(\)/);
 assert.match(parityPreview,/mahjongV3TrialPreventZoom/);
 assert.match(parityPreview,/mahjongV3TrialLastBackupAttempt/);
 assert.doesNotMatch(parityPreview,/mahjongPreventZoom/);
 assert.doesNotMatch(parityPreview,/mahjongLastBackupAttempt/);
 assert.doesNotMatch(parityPreview,/mahjongPrototypeV1/);
 assert.match(production,/const KEY='mahjongPrototypeV1'/);
});
test('v3 cloud supports password login and authenticated password setup without persisting secrets',()=>{
 assert.match(html,/id="passwordLogin"/);
 assert.match(html,/id="loginPassword"[^>]*type="password"|type="password" id="loginPassword"/);
 assert.match(html,/id="setPassword"/);
 assert.match(html,/type="password" id="newPassword"/);
 assert.match(html,/type="password" id="confirmPassword"/);
 assert.match(script,/sb\.auth\.signInWithPassword\(\{email,password\}\)/);
 assert.match(script,/sb\.auth\.updateUser\(\{password\}\)/);
 assert.match(script,/if\(!sb\|\|!me\)throw Error/);
 assert.match(script,/if\(password\.length<12\)throw Error/);
 assert.match(script,/if\(password!==confirmation\)throw Error/);
 assert.match(script,/\$\("loginPassword"\)\.value=""/);
 assert.match(script,/\$\("newPassword"\)\.value=""/);
 assert.match(script,/\$\("confirmPassword"\)\.value=""/);
 assert.doesNotMatch(script,/localStorage\.setItem\([^\n]*(?:loginPassword|newPassword|confirmPassword|password)/);
});
test('Mobile cloud match viewer stacks player score details without changing stats tables',()=>{
 assert.match(html,/className="viewer-data viewer-score-table"/);
 assert.match(html,/className="viewer-name"/);
 assert.match(html,/className="num viewer-points"/);
 assert.match(html,/className="num viewer-rank"/);
 assert.match(html,/@media\(max-width:600px\)/);
 assert.match(html,/\.viewer-score-table \.viewer-rank\{grid-column:1\/-1/);
 assert.match(html,/\.viewer-score-table \.viewer-points::before/);
 assert.match(html,/\.viewer-score-table \.viewer-rank::before/);
 assert.match(html,/const table=document\.createElement\("table"\);table\.className="viewer-data";/);
});
test('Cloud viewer score formatting hides floating-point tails without mutating records',()=>{
 const code=extract('function formatMahjongScore(', 'function viewerStatsData(');
 const format=vm.runInNewContext(code+'\nformatMahjongScore',mocks,{timeout:1000});
 assert.equal(format(-5.800000000000001),'-5.8');
 assert.equal(format(1.7000000000000002),'+1.7');
 assert.equal(format(64.4),'+64.4');
 assert.equal(format(-0.000000000000001),'0.0');
 assert.equal(format(0),'0.0');
 assert.equal(format(NaN),'—');
 assert.match(script,/ranking\.textContent=.*formatMahjongScore\(final\.score\)/);
 assert.match(script,/formatMahjongScore\(item\.score\)/);
});
test('v2.41 legacy reader repairs missing historical player registry IDs only in copied data',()=>{
 const code=extract('function normalizeLegacyBackup(', 'function checkedBackup(');
 const normalize=vm.runInNewContext(code+'\nnormalizeLegacyBackup',mocks,{timeout:1000});
 const old=fixture({completed:[freshMatch('m1')]});
 old.matches[0].playerIds=['missing-a','missing-b','c','d'];
 old.matches[0].names=['old-a','old-b','C','D'];
 const original=JSON.stringify(old);
 const result=normalize(old);
 assert.equal(result.restored.length,2);
 assert.deepEqual(Array.from(result.restored),['old-a','old-b']);
 assert.equal(result.data.playerRegistry.length,6);
 assert.equal(result.data.playerRegistry[4].deleted,true);
 assert.equal(result.data.playerRegistry[5].deleted,true);
 assert.equal(JSON.stringify(old),original);
 const checked=checkedBackup(result.data);
 assert.equal(checked.counts.completed,1);
 assert.equal(checked.counts.players,6);
 const again=normalize(result.data);
 assert.equal(again.restored.length,0);
});
test('v2.41 legacy reader refuses ambiguous historical identities',()=>{
 const code=extract('function normalizeLegacyBackup(', 'function checkedBackup(');
 const normalize=vm.runInNewContext(code+'\nnormalizeLegacyBackup',mocks,{timeout:1000});
 const base=fixture({completed:[freshMatch('m1'),freshMatch('m2')]});
 base.matches[0].playerIds[0]='missing-a';base.matches[0].names[0]='old-a';
 base.matches[1].playerIds[0]='missing-a';base.matches[1].names[0]='old-other';
 rejects(()=>normalize(base),/異なる名前/);
 const collision=fixture({completed:[freshMatch('m1')]});
 collision.matches[0].playerIds[0]='missing-a';
 rejects(()=>normalize(collision),/重複/);
 const invalid=fixture({completed:[freshMatch('m1')]});
 invalid.matches[0].names[0]='different';
 rejects(()=>normalize(invalid),/一致しません/);
});
test('v2.41 import preview validates normalized data, upload stays explicitly confirmed',()=>{
 const prepare=extract('function prepareImport(', '$("scanLocal").onclick=');
 assert.match(prepare,/normalizeLegacyBackup\(data\)/);
 assert.match(prepare,/checkedBackup\(normalized\.data\)/);
 assert.match(prepare,/過去プレイヤーの登録情報を補完/);
 const upload=extract('$("upload").onclick=async()=>{','pending();');
 assert.match(upload,/if\(!confirm\(/);
 assert.match(upload,/reviewImportDestination\(plan/);
});
test('Guided sync offers initial restore when a device has no baseline',()=>{
 const guide=extract('$("guideSync").onclick=async()=>{', 'function comparePullData(');
 assert.match(guide,/if\(!raw\|\|!checkpoint\)/);
 assert.match(guide,/await compareCloudPull\(false,true\)/);
 assert.match(guide,/初回復元の内容とバックアップを確認/);
 assert.match(guide,/if\(\$\("pullReview"\)\.classList\.contains\("hidden"\)\)throw/);
 assert.match(guide,/const local=checkedBackup\(JSON\.parse\(raw\)\)/);
});
test('Dedicated initial restore bypasses stale checkpoints but retains confirmation',()=>{
 assert.match(html,/id="restoreInitial"/);
 const pull=extract('async function compareCloudPull(', '$("comparePull").onclick=');
 assert.match(pull,/forceInitial=false/);
 assert.match(pull,/if\(!forceInitial&&local&&checkpoint\)/);
 assert.match(pull,/replacingLocal:!!local,forceInitial/);
 assert.match(html,/\$\("restoreInitial"\)\.onclick=\(\)=>compareCloudPull\(false,true\)/);
 const apply=extract('$("applyPull").onclick=async()=>{','function originalMatchId(');
 assert.match(apply,/pullBackupConfirmed/);
 assert.match(apply,/confirm\(prompt\)/);
 assert.match(apply,/remoteFingerprint/);
});
test('Cloud pull rejects a stale sync baseline before and after user confirmation',()=>{
 const compare=extract('async function compareCloudPull(', '$("comparePull").onclick=');
 assert.match(compare,/const checkpointRaw=localStorage\.getItem\(checkpointKey\(roomId\)\)/);
 assert.match(compare,/pullPlan=\{\.\.\.result,roomId,localRaw,checkpointRaw,/);
 const apply=extract('$("applyPull").onclick=async()=>{', 'function originalMatchId(');
 assert.match(apply,/localStorage\.getItem\(checkpointKey\(plan\.roomId\)\)!==plan\.checkpointRaw/);
 const checks=apply.match(/localStorage\.getItem\(checkpointKey\(plan\.roomId\)\)!==plan\.checkpointRaw/g)||[];
 assert.equal(checks.length,2);
 assert.match(apply,/confirm\(prompt\)/);
});
test('First cloud pull explicitly supports existing unsynced trial data without silent overwrite',()=>{
 const pull=extract('async function compareCloudPull(', '$("comparePull").onclick=');
 assert.match(pull,/if\(!forceInitial&&local&&checkpoint\)/);
 assert.match(pull,/replacingLocal:!!local/);
 assert.match(pull,/downloadLocalBeforePull"\)\.disabled=localRaw===null/);
 assert.match(pull,/端末の試験入力バックアップを保存/);
 assert.match(pull,/復元すると端末の記録・設定をクラウドの内容で全件置き換えます/);
 const apply=extract('$("applyPull").onclick=async()=>{', 'function originalMatchId(');
 assert.match(apply,/plan\.replacingLocal/);
 assert.match(apply,/端末上書き/);
 assert.match(apply,/pullBackupConfirmed/);
 assert.match(apply,/plan\.localRaw/);
});
test('Whole cloud module parses as JavaScript (without its ESM import)',()=>{
 const body=script.replace(/^import\s+\{[^}]+\}\s+from\s+["'][^"']+["'];\s*/m,'');
 assert.doesNotThrow(()=>new vm.Script(body));
});
test('Trial app parses and uses a separate storage key',()=>{
 const trialScript=trial.match(/<script>([\s\S]*)<\/script><\/body>/)?.[1];
 assert.ok(trialScript);
 assert.doesNotThrow(()=>new vm.Script(trialScript));
 assert.match(trial,/const KEY='mahjongV3Trial'/);
 assert.match(production,/const KEY='mahjongPrototypeV1'/);
 assert.doesNotMatch(trial,/const KEY='mahjongPrototypeV1'/);
});
test('Trial embeds cloud controls with a safe refresh after a cloud pull',()=>{
 assert.match(trial,/data-page="sync"/);
 assert.match(trial,/id="cloudFrame"/);
 assert.match(trial,/cloud\.html\?embedded=1/);
 assert.match(trial,/event\.key==='mahjongV3Trial'/);
 assert.match(trial,/window\.location\.reload\(\)/);
 assert.match(trial,/mahjong-v3-stop-auto/);
 assert.match(html,/event\.origin!==location\.origin/);
 assert.match(html,/stopAutoSync\("入力画面に戻ったため/);
});
test('Read-only sync overview is exposed without creating a new write path',()=>{
 assert.match(html,/id="checkSyncOverview"/);
 assert.match(html,/id="syncOverviewTitle"/);
 assert.match(script,/function countLocalChanges\(/);
 assert.match(script,/setOverview\("ok","閲覧専用"/);
 assert.match(script,/comparePullData\(local,checkpoint,resultSettings\.data\?\.payload/);
 assert.match(script,/button\.disabled=true/);
});
test('Pending match descriptions show readable names, states and changed hands',()=>{
 const {describeChange,pendingChangeDetails}=vm.runInNewContext(
  stableCode+'\n({describeChange,pendingChangeDetails})',mocks,{timeout:1000});
 const a=record('active','m1',1),b=record('completed','m1',2),fresh=record('suspended','m2',1);
 b.payload.match.title='20261126_01';
 fresh.payload.match.title='20261126_02';
 const changes=pendingChangeDetails(checked([b,fresh]),checkpoint(a));
 assert.equal(changes.length,2);
 assert.equal(changes[0].title,'20261126_01');
 assert.equal(changes[0].kind,'状態変更');
 assert.match(changes[0].description,/進行中 → 完了/);
 assert.match(changes[0].description,/\+1局/);
 assert.equal(changes[1].kind,'新規追加');
 assert.match(changes[1].description,/中断/);
 assert.equal(describeChange(a,{payload:a.payload}).kind,'内容更新');
});
test('Upload candidates display readable match names instead of raw ID keys',()=>{
 assert.match(html,/id="syncChangeList"/);
 assert.match(html,/id="updateTargetDetails"/);
 assert.match(script,/new Option\(describeChange\(x\.item/);
 assert.match(script,/showUpdateTargetDetails\(\)/);
 assert.match(script,/document\.createTextNode\(row\.description\)/);
});
test('Guided sync previews outgoing, incoming and clean cases without writing',()=>{
 const base=record('active','m1',1),local=record('active','m1',2),remote=record('active','m1',3);
 const outgoing=planGuidedSync(checked([local]),checkpoint(base),meta,[snapshot(base)],'room1');
 assert.equal(outgoing.status,'send');
 assert.equal(outgoing.outgoing.length,1);
 assert.equal(outgoing.incoming,0);
 const incoming=planGuidedSync(checked([base]),checkpoint(base),meta,[snapshot(remote,2)],'room1');
 assert.equal(incoming.status,'receive');
 assert.equal(incoming.incoming,1);
 assert.equal(incoming.outgoing.length,0);
 const clean=planGuidedSync(checked([base]),checkpoint(base),meta,[snapshot(base)],'room1');
 assert.equal(clean.status,'clean');
 assert.equal(clean.incoming,0);
 assert.equal(clean.outgoing.length,0);
});
test('Guided sync rejects a conflicting concurrent change',()=>{
 const base=record('active','m1',1),local=record('active','m1',2),server=record('active','m1',3);
 rejects(()=>planGuidedSync(checked([local]),checkpoint(base),meta,[snapshot(server,2)],'room1'),/両方で変更/);
});
test('Guided sync never offers uploads before remote changes are retrieved',()=>{
 const base=record('active','m1',1),local=record('completed','m2',1),server=record('active','m1',2);
 const result=planGuidedSync(checked([base,local]),checkpoint(base),meta,[snapshot(server,2)],'room1');
 assert.equal(result.status,'receive');
 assert.equal(result.incoming,1);
 assert.equal(result.outgoing.length,1);
 assert.match(script,/id\=\"guideSync\"|\$\("guideSync"\)/);
});
test('Cloud notice does not overlap sync controls in embedded mobile view',()=>{
 assert.doesNotMatch(html,/#message\{[^}]*position:sticky/);
 assert.match(html,/#message\{position:static/);
 assert.match(html,/#message\.error\{/);
 assert.match(html,/id="guideSync"/);
});
test('One-button guided sync displays upload and download confirmation directly',()=>{
 const start=html.indexOf('id="guideReview"');
 const end=html.indexOf('id="syncOverview"',start);
 assert.ok(start>=0&&end>start,'inline guided review area should exist');
 const inline=html.slice(start,end);
 assert.match(inline,/id="pullReview"/);
 assert.match(inline,/id="updateReview"/);
 assert.match(inline,/id="pullBackupConfirmed"/);
 assert.match(inline,/id="downloadLocalBeforePull"/);
 assert.match(inline,/id="applyPull"/);
 assert.match(inline,/id="applyUpdate"/);
 assert.match(script,/await compareCloudPull\(false\)/);
 assert.match(script,/await \$\("scanUpdates"\)\.onclick\(\)/);
 assert.doesNotMatch(html,/id="guideReceive"/);
 assert.doesNotMatch(html,/id="guideSend"/);
});
test('Daily cloud sync is visible while advanced controls remain available in details',()=>{
 const room=html.indexOf('id="roomDetails"'),guide=html.indexOf('id="syncGuide"'),advanced=html.indexOf('id="advancedSync"'),end=html.indexOf('</section><section class="card"><h2>安全性について');
 assert.ok(room>=0&&guide>room&&advanced>guide&&end>advanced);
 const everyday=html.slice(room,advanced),details=html.slice(advanced,end);
 assert.match(everyday,/id="guideSync"/);
 assert.match(everyday,/id="pullReview"/);
 assert.match(everyday,/id="updateReview"/);
 assert.match(details,/id="checkSyncOverview"/);
 assert.match(details,/id="export"/);
 assert.match(details,/id="ownerPull"/);
 assert.match(details,/id="ownerActions"/);
 assert.match(details,/id="ownerInvite"/);
 assert.match(html,/id="roomCreateDetails"/);
 assert.match(script,/\$\("ownerInvite"\)\.classList\.toggle\("hidden",!owner\)/);
 assert.match(html,/\.cloud-details>summary\{cursor:pointer/);
});
test('Read-only cloud viewer retains text-only rendering and hides writes for guests',()=>{
 assert.match(html,/id="roomViewer"/);
 assert.match(html,/id="viewerFilter"/);
 assert.match(html,/id="viewerMatches"/);
 assert.match(html,/id="viewerStats"/);
 assert.match(script,/\$\("syncGuide"\)\.classList\.toggle\("hidden",!owner\)/);
 assert.match(script,/\$\("advancedSync"\)\.classList\.toggle\("hidden",!owner\)/);
 assert.match(script,/function renderRoomViewer\(/);
 assert.match(script,/info\.textContent=String\(h\?\.label/);
 assert.match(script,/renderRoomViewer\(\)/);
});
test('Cloud viewer stats include only completed matches with valid player results',()=>{
 const code=extract('function viewerMatchInfo(', 'async function selectRoom(');
 const {viewerStatsData}=vm.runInNewContext(code+'\n({viewerStatsData})',{$:()=>({})}, {timeout:1000});
 const base=record('completed','m1',1);
 base.payload.match.playerIds=['a','b','c','d'];
 base.payload.match.final={byPlayer:[
  {player:0,rank:1,score:37},{player:1,rank:2,score:-4},
  {player:2,rank:3,score:-14},{player:3,rank:4,score:-19}
 ]};
 const suspended=record('suspended','m2',1);
 suspended.payload.match.playerIds=['a','b','c','d'];
 suspended.payload.match.final=base.payload.match.final;
 const result=viewerStatsData([snapshot(base),snapshot(suspended)]);
 assert.equal(result.length,4);
 assert.equal(result[0].name,'A');
 assert.equal(result[0].matches,1);
 assert.equal(result[0].score,37);
 assert.deepEqual(Array.from(result[0].ranks),[1,0,0,0]);
});
test('Interrupted cloud pull journal recovers partial writes and preserves completed commits',()=>{
 const recovery=extract('const CLOUD_PULL_JOURNAL=', '$("applyPull").onclick=');
 const tools=vm.runInNewContext(stableCode+recovery+'\n({resumeInterruptedCloudPull,commitCloudPull})',mocks,{timeout:1000});
 const makeStore=(current,cp)=>{
  const state=new Map([['mahjongV3Trial',current],['mahjongV3TrialCloudCheckpoint:room1',cp]]);
  const storage={
   getItem:key=>state.has(key)?state.get(key):null,
   setItem:(key,val)=>state.set(key,val),
   removeItem:key=>state.delete(key)
  };
  return {storage,state};
 };
 const journal={schema:1,roomId:'room1',oldData:'old',oldCheckpoint:'old-cp',newData:'new',newCheckpoint:'new-cp'};
 const crashed=makeStore('new','old-cp');
 crashed.storage.setItem('mahjongV3TrialCloudPullJournal',JSON.stringify(journal));
 assert.equal(tools.resumeInterruptedCloudPull(crashed.storage),'rolled-back');
 assert.equal(crashed.storage.getItem('mahjongV3Trial'),'old');
 assert.equal(crashed.storage.getItem('mahjongV3TrialCloudCheckpoint:room1'),'old-cp');
 assert.equal(crashed.storage.getItem('mahjongV3TrialCloudPullJournal'),null);
 const completed=makeStore('new','new-cp');
 completed.storage.setItem('mahjongV3TrialCloudPullJournal',JSON.stringify(journal));
 assert.equal(tools.resumeInterruptedCloudPull(completed.storage),'completed');
 assert.equal(completed.storage.getItem('mahjongV3Trial'),'new');
 const unexpected=makeStore('foreign','old-cp');
 unexpected.storage.setItem('mahjongV3TrialCloudPullJournal',JSON.stringify(journal));
 rejects(()=>tools.resumeInterruptedCloudPull(unexpected.storage),/自動上書き/);
 assert.equal(unexpected.storage.getItem('mahjongV3Trial'),'foreign');
 assert.ok(unexpected.storage.getItem('mahjongV3TrialCloudPullJournal'));
});
test('Crash-recovery journal constant is initialized before v3 trial data loads',()=>{
 for(const [label,source] of [['trial',trial],['parity',parityPreview]]){
  const constant=source.indexOf("const CLOUD_PULL_JOURNAL='mahjongV3TrialCloudPullJournal';");
  const init=source.indexOf('let db=load()');
  assert.ok(constant>=0&&init>=0&&constant<init,label+' must initialize journal before load');
  const load=source.indexOf('function load(){');
  assert.ok(load>=0,label+' must declare a loader function');
 }
});
test('Trial recording page recovers cloud journal before loading records',()=>{
 assert.match(trial,/function recoverInterruptedPullOnStartup\(\)/);
 assert.match(trial,/function load\(\)\{\s*const pendingRecoveryError=recoverInterruptedPullOnStartup\(\)/);
 assert.match(trial,/if\(pendingRecoveryError\)\{storageReadError=pendingRecoveryError;return blank\(\)\}/);
 assert.match(trial,/取り込み後に別の更新が検出されました/);
 assert.match(script,/if\(window\.__mahjongV3RecoveryError\)throw Error/);
});
test('Cloud pull storage helper rolls back partial writes after checkpoint failure',()=>{
 const code=extract('function commitCloudPull(', '$("applyPull").onclick=');
 const helper=vm.runInNewContext(stableCode+code+'\ncommitCloudPull',mocks,{timeout:1000});
 const old=JSON.stringify({matches:[],suspendedMatches:[],active:null}),newData={matches:[{id:'m1'}],suspendedMatches:[],active:null};
 const cpKey='mahjongV3TrialCloudCheckpoint:room1',oldCp=JSON.stringify({schema:1,roomId:'room1',items:{}});
 const data=new Map([['mahjongV3Trial',old],[cpKey,oldCp]]);
 const storage={getItem:k=>data.has(k)?data.get(k):null,
  setItem(k,v){if(k===cpKey&&v!==oldCp)throw Error('QuotaExceededError');data.set(k,v)},
  removeItem:k=>data.delete(k)};
 rejects(()=>helper(storage,'room1',old,newData,{schema:1,roomId:'room1',items:{x:1}}),/元データに戻しました/);
 assert.equal(data.get('mahjongV3Trial'),old);
 assert.equal(data.get(cpKey),oldCp);
 assert.equal(data.get('mahjongV3Trial_recovery'),old);
});
test('Cloud pull storage helper does not write main data when only checkpoint is stale',()=>{
 const code=extract('function commitCloudPull(', '$("applyPull").onclick=');
 const helper=vm.runInNewContext(stableCode+code+'\ncommitCloudPull',mocks,{timeout:1000});
 const old=JSON.stringify({matches:[{id:'a'}],suspendedMatches:[],active:null});
 const cpKey='mahjongV3TrialCloudCheckpoint:room1';
 const data=new Map([['mahjongV3Trial',old],[cpKey,'old']]);const writes=[];
 const storage={getItem:k=>data.has(k)?data.get(k):null,
  setItem(k,v){writes.push(k);data.set(k,v)},removeItem:k=>data.delete(k)};
 const result=helper(storage,'room1',old,{active:null,suspendedMatches:[],matches:[{id:'a'}]},{schema:1,roomId:'room1',items:{}});
 assert.equal(result.wroteData,false);
 assert.equal(result.wroteCheckpoint,true);
 assert.ok(writes.includes(cpKey));
 assert.ok(!writes.includes('mahjongV3Trial'));
 assert.equal(data.has('mahjongV3TrialCloudPullJournal'),false);
 assert.equal(data.get('mahjongV3Trial'),old);
});
test('Cloud pull does not replace records if recovery backup cannot be stored',()=>{
 const code=extract('function commitCloudPull(', '$("applyPull").onclick=');
 const helper=vm.runInNewContext(stableCode+code+'\ncommitCloudPull',mocks,{timeout:1000});
 const old=JSON.stringify({matches:[],suspendedMatches:[],active:null});
 const data=new Map([['mahjongV3Trial',old]]);
 const storage={getItem:k=>data.has(k)?data.get(k):null,
  setItem(k,v){if(k==='mahjongV3Trial_recovery')throw Error('QuotaExceededError');data.set(k,v)},removeItem:k=>data.delete(k)};
 rejects(()=>helper(storage,'room1',old,{matches:[1],suspendedMatches:[],active:null},{schema:1,roomId:'room1',items:{}}),/QuotaExceededError/);
 assert.equal(data.get('mahjongV3Trial'),old);
 assert.equal(data.has('mahjongV3TrialCloudCheckpoint:room1'),false);
});
test('Isolated two-device manual fixture is a valid one-match complete backup',()=>{
 const fixtureData=JSON.parse(readFileSync(path.join(root,'v3/test-data/device-sync-fixture.json'),'utf8'));
 const source=JSON.stringify(fixtureData);
 const parsed=checkedBackup(fixtureData);
 assert.equal(parsed.counts.completed,0);
 assert.equal(parsed.counts.suspended,0);
 assert.equal(parsed.counts.active,1);
 assert.equal(parsed.counts.players,4);
 assert.equal(parsed.items.length,1);
 assert.match(parsed.items[0].key,/^active:v3-isolated-device-sync-fixture-/);
 assert.equal(parsed.items[0].payload.match.points.reduce((a,b)=>a+b,0),100000);
 assert.equal(parsed.items[0].payload.match.hands.length,0);
 assert.equal(JSON.stringify(fixtureData),source);
 assert.ok(fixtureData.players.every(name=>name.startsWith('試験')));
});
test('Complete backup validates without modifying source',()=>{
 const data=fixture({completed:[freshMatch('m1')]});
 const saved=JSON.stringify(data),x=checkedBackup(data);
 assert.equal(x.items.length,1);
 assert.equal(x.items[0].key,'completed:m1');
 assert.deepEqual(JSON.parse(JSON.stringify(x.meta.playerRegistry)),reg);
 assert.equal(JSON.stringify(data),saved);
});
test('Duplicate original ID across states is rejected',()=>{
 rejects(()=>checkedBackup(fixture({completed:[freshMatch('m1')],suspended:[freshMatch('m1')]})),/重複/);
});
test('Missing player reference is rejected',()=>{
 const m=freshMatch('m1');m.playerIds[0]='missing';
 rejects(()=>checkedBackup(fixture({completed:[m]})),/不整合/);
});
test('Stable comparison ignores object property order',()=>{
 assert.equal(stableJson({z:2,a:{y:1,x:2}}),stableJson({a:{x:2,y:1},z:2}));
});
test('No changes creates no upload candidates',()=>{
 const x=record('active','m1');
 assert.equal(buildUpdateCandidates(checked([x]),checkpoint(x),new Map([[x.key,snapshot(x)]]),'room1').length,0);
});
test('Local match edit creates versioned update',()=>{
 const original=record('active','m1'),newer=record('active','m1',1);
 const candidates=buildUpdateCandidates(checked([newer]),checkpoint(original,3),new Map([[original.key,snapshot(original,3)]]),'room1');
 assert.equal(candidates[0].kind,'更新'); assert.equal(candidates[0].expected,3);
});
test('Local active-to-completed move creates lifecycle transition',()=>{
 const original=record('active','m1'),finished=record('completed','m1',2);
 const candidate=buildUpdateCandidates(checked([finished]),checkpoint(original,2),new Map([[original.key,snapshot(original,2)]]),'room1')[0];
 assert.equal(candidate.kind,'状態変更');assert.equal(candidate.oldKey,original.key);
});
test('Completed-to-active rollback is blocked',()=>{
 const done=record('completed','m1'),active=record('active','m1');
 rejects(()=>buildUpdateCandidates(checked([active]),checkpoint(done),new Map([[done.key,snapshot(done)]]),'room1'),/未対応/);
});
test('Two-device versioned edit roundtrip preserves every hand without touching real cloud',async()=>{
 const initial=record('completed','synthetic-m1',1);
 const initialSnapshot=snapshot(initial,1);
 const server=new Map([[initial.key,structuredClone(initialSnapshot)]]);
 const makeDevice=()=>{
  const state=new Map([
   ['mahjongV3Trial',JSON.stringify(fixture({completed:[structuredClone(initial.payload.match)]}))],
   ['mahjongV3TrialCloudCheckpoint:room1',JSON.stringify(checkpoint(initial))]
  ]);
  const storage={getItem:key=>state.get(key)??null,setItem:(key,value)=>state.set(key,value)};
  let rpcCalls=0;
  const ctx={
   currentRoom:{id:'room1',owner_id:'owner'},me:{id:'owner'},localStorage:storage,
   checkedBackup,stableJson,
   checkpointKey:id=>'mahjongV3TrialCloudCheckpoint:'+id,
   loadCheckpoint:id=>JSON.parse(storage.getItem('mahjongV3TrialCloudCheckpoint:'+id)),
   originalMatchId:key=>String(key).slice(String(key).indexOf(':')+1),
   rpc:async(name,args)=>{
    rpcCalls++;
    assert.equal(name,'mahjong_v3_save_match');
    const old=server.get(args.p_match_key);
    if(!old||old.version!==args.p_expected_version)throw Error('version conflict');
    const version=old.version+1;
    server.set(args.p_match_key,{match_key:args.p_match_key,payload:structuredClone(args.p_payload),version});
    return version;
   }
  };
  const sync=vm.runInNewContext(extract('async function syncOneCandidate(', 'async function checkAutoSync(')+'\nsyncOneCandidate',ctx,{timeout:1000});
  return {
   storage,sync,
   get rpcCalls(){return rpcCalls},
   backup:()=>JSON.parse(storage.getItem('mahjongV3Trial')),
   baseline:()=>JSON.parse(storage.getItem('mahjongV3TrialCloudCheckpoint:room1')),
   write:data=>storage.setItem('mahjongV3Trial',JSON.stringify(data)),
   setBaseline:cp=>storage.setItem('mahjongV3TrialCloudCheckpoint:room1',JSON.stringify(cp))
  };
 };
 const pc=makeDevice(),phone=makeDevice();
 const edited=pc.backup();
 edited.matches[0].hands.push({round:1});
 pc.write(edited);
 const candidates=buildUpdateCandidates(checkedBackup(pc.backup()),pc.baseline(),server,'room1');
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].kind,'更新');
 assert.equal(candidates[0].expected,1);
 assert.equal(await pc.sync(candidates[0]),2);
 assert.equal(pc.baseline().items[initial.key].version,2);
 assert.equal(server.get(initial.key).payload.match.hands.length,2);
 assert.equal(phone.backup().matches[0].hands.length,1);
 const incoming=comparePullData(checkedBackup(phone.backup()),phone.baseline(),meta,[...server.values()]);
 assert.equal(incoming.pulled,1);
 phone.write(incoming.merged);
 phone.setBaseline(incoming.checkpoint);
 assert.equal(phone.backup().matches[0].hands.length,2);
 assert.equal(phone.baseline().items[initial.key].version,2);
 const phoneEdit=phone.backup();
 phoneEdit.matches[0].hands.push({round:2});
 phone.write(phoneEdit);
 const next=buildUpdateCandidates(checkedBackup(phone.backup()),phone.baseline(),server,'room1');
 assert.equal(next[0].expected,2);
 assert.equal(await phone.sync(next[0]),3);
 const received=comparePullData(checkedBackup(pc.backup()),pc.baseline(),meta,[...server.values()]);
 assert.equal(received.pulled,1);
 assert.equal(received.merged.matches[0].hands.length,3);
 assert.equal(received.checkpoint.items[initial.key].version,3);
 assert.equal(pc.rpcCalls,1);
 assert.equal(phone.rpcCalls,1);
});
test('Stale preview and concurrent changes are rejected before any simulated cloud write',async()=>{
 const start=record('completed','synthetic-conflict',1);
 const cp=checkpoint(start,4);
 const edited=record('completed','synthetic-conflict',2);
 const records=new Map([[start.key,snapshot(start,4)]]);
 const candidates=buildUpdateCandidates(checked([edited]),cp,records,'room1');
 assert.equal(candidates.length,1);
 const storage=new Map([
  ['mahjongV3Trial',JSON.stringify(fixture({completed:[edited.payload.match]}))],
  ['mahjongV3TrialCloudCheckpoint:room1',JSON.stringify({...cp,items:{[start.key]:{version:5,payload:start.payload}}})]
 ]);
 let writes=0;
 const api={
  currentRoom:{id:'room1',owner_id:'owner'},me:{id:'owner'},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
  checkedBackup,stableJson,
  checkpointKey:id=>'mahjongV3TrialCloudCheckpoint:'+id,
  loadCheckpoint:id=>JSON.parse(storage.get('mahjongV3TrialCloudCheckpoint:'+id)),
  originalMatchId:key=>String(key).slice(String(key).indexOf(':')+1),
  rpc:async()=>{writes++;return 6}
 };
 const sync=vm.runInNewContext(extract('async function syncOneCandidate(', 'async function checkAutoSync(')+'\nsyncOneCandidate',api,{timeout:1000});
 await assert.rejects(sync(candidates[0]),/同期基準が変わりました/);
 assert.equal(writes,0);
 const cloudNew=record('completed','synthetic-conflict',3);
 assert.throws(()=>buildUpdateCandidates(checked([edited]),cp,new Map([[start.key,snapshot(cloudNew,5)]]),'room1'),/変更/);
 assert.throws(()=>comparePullData(checked([edited]),cp,meta,[snapshot(cloudNew,5)]),/両方で変更/);
});
test('Two-device concurrent edits cannot silently overwrite a shared match or local work',()=>{
 const starting=record('active','two-device-conflict',1);
 const baseline=checkpoint(starting,7);
 const pcLocal=record('active','two-device-conflict',2);
 const phoneLocal=record('active','two-device-conflict',3);
 // Same baseline on both devices: both local edits are valid before either upload.
 const remote=new Map([[starting.key,snapshot(starting,7)]]);
 const pcCandidates=buildUpdateCandidates(checked([pcLocal]),baseline,remote,'room1');
 const phoneCandidates=buildUpdateCandidates(checked([phoneLocal]),baseline,remote,'room1');
 assert.equal(pcCandidates.length,1);
 assert.equal(phoneCandidates.length,1);
 assert.equal(pcCandidates[0].expected,7);
 assert.equal(phoneCandidates[0].expected,7);
 // PC writes first; version increments and the phone's preview becomes stale.
 remote.set(starting.key,snapshot(pcLocal,8));
 assert.equal(remote.get(starting.key).payload.match.hands.length,2);
 rejects(()=>buildUpdateCandidates(checked([phoneLocal]),baseline,remote,'room1'),/変更/);
 rejects(()=>comparePullData(checked([phoneLocal]),baseline,meta,[...remote.values()]),/両方で変更/);
 assert.equal(phoneLocal.payload.match.hands.length,3);
 assert.equal(remote.get(starting.key).payload.match.hands.length,2);
 assert.equal(baseline.items[starting.key].version,7);
 // Even opting for explicit cloud precedence must not mutate the original local candidate.
 const resolved=comparePullData(checked([phoneLocal]),baseline,meta,[...remote.values()],true);
 assert.equal(resolved.conflictsResolved,1);
 assert.equal(resolved.merged.active.hands.length,2);
 assert.equal(phoneLocal.payload.match.hands.length,3);
 assert.equal(remote.get(starting.key).version,8);
});
test('Cloud revision conflict blocks an upload',()=>{
 const original=record('active','m1'),changed=record('active','m1',1);
 rejects(()=>buildUpdateCandidates(checked([changed]),checkpoint(original),new Map([[original.key,snapshot(original,2)]]),'room1'),/変更/);
});
test('Cloud pull accepts a remote-only edit',()=>{
 const a=record('active','m1'),b=record('active','m1',1);
 const result=comparePullData(checked([a]),checkpoint(a),meta,[snapshot(b,2)]);
 assert.equal(result.pulled,1);assert.equal(result.merged.active.hands.length,1);
});
test('Cloud pull preserves a local-only edit',()=>{
 const a=record('active','m1'),local=record('active','m1',2);
 const result=comparePullData(checked([local]),checkpoint(a),meta,[snapshot(a)]);
 assert.equal(result.pulled,0);assert.equal(result.preserved,1);
 assert.equal(result.merged.active.hands.length,2);
});
test('Cloud pull adds an unrelated remote match',()=>{
 const a=record('active','m1'),b=record('completed','m2');
 const result=comparePullData(checked([a]),checkpoint(a),meta,[snapshot(a),snapshot(b)]);
 assert.equal(result.pulled,1);assert.equal(result.merged.matches.length,1);
});
test('Cloud pull accepts remote active-to-completed transition',()=>{
 const a=record('active','m1'),b=record('completed','m1',1);
 const result=comparePullData(checked([a]),checkpoint(a),meta,[snapshot(b,2)]);
 assert.equal(result.merged.active,null);assert.equal(result.merged.matches.length,1);
});
test('Cloud pull refuses concurrent local and remote edits',()=>{
 const a=record('active','m1'),b=record('active','m1',1),c=record('active','m1',2);
 rejects(()=>comparePullData(checked([b]),checkpoint(a),meta,[snapshot(c,2)]),/両方/);
});
test('Cloud-wins recovery is opt-in and preserves unrelated local edits',()=>{
 const base=record('suspended','m1',1),server=record('active','m1',2),local=record('completed','m1',2);
 const unrelated=record('completed','m2',3);
 const result=comparePullData(checked([local,unrelated]),checkpoint(base),meta,[snapshot(server,2)],true);
 assert.equal(result.pulled,1);
 assert.equal(result.conflictsResolved,1);
 assert.equal(result.merged.active.hands.length,2);
 assert.equal(result.merged.matches.length,1);
 assert.equal(result.merged.matches[0].id,'m2');
 assert.ok(result.rebased);
 assert.ok(result.checkpoint.items['active:m1']);
});
test('Cloud-wins recovery still rejects metadata mismatch',()=>{
 const base=record('active','m1'),local=record('active','m1',1),server=record('active','m1',2);
 rejects(()=>comparePullData(checked([local]),checkpoint(base),{...meta,players:['wrong']},[snapshot(server,2)],true),/設定/);
});
test('Unknown upload result clears stale candidates and asks user to rescan',()=>{
 const handler=extract('$("applyUpdate").onclick=async()=>{','const MAIN_KEY=');
 assert.match(handler,/updateCandidates=\[\]/);
 assert.match(handler,/\$\("updateReview"\)\.classList\.add\("hidden"\)/);
 assert.match(handler,/\$\("updateTarget"\)\.replaceChildren\(\)/);
 assert.match(handler,/通信が途切れた場合、クラウドには保存済みの可能性があります/);
 assert.match(handler,/「同期する（変更を確認）」で再比較してください/);
});
test('Lost upload response recovers identical new server record without reupload',()=>{
 const original=record('active','m1',1),fresh=record('suspended','m2',1);
 const result=comparePullData(checked([original,fresh]),checkpoint(original),meta,
  [snapshot(original),snapshot(fresh,1)]);
 assert.equal(result.pulled,0);
 assert.equal(result.rebased,true);
 assert.equal(result.merged.suspendedMatches.length,1);
 assert.equal(result.checkpoint.items['suspended:m2'].version,1);
 const guided=planGuidedSync(checked([original,fresh]),checkpoint(original),meta,
  [snapshot(original),snapshot(fresh,1)],'room1');
 assert.equal(guided.status,'receive');
 assert.equal(guided.outgoing.length,1);
});
test('Lost upload recovery still refuses same ID with altered payload',()=>{
 const original=record('active','m1',1),local=record('suspended','m2',1),remote=record('suspended','m2',2);
 rejects(()=>comparePullData(checked([original,local]),checkpoint(original),meta,
  [snapshot(original),snapshot(remote)],false),/未追跡/);
});
test('Lost upload recovery rejects same ID under a different lifecycle',()=>{
 const original=record('active','m1',1),local=record('suspended','m2',1),remote=record('completed','m2',1);
 rejects(()=>comparePullData(checked([original,local]),checkpoint(original),meta,
  [snapshot(original),snapshot(remote)],false),/未追跡/);
});
test('Cloud-wins recovery refuses a new untracked duplicate',()=>{
 const original=record('active','m1'),local=record('completed','m2',1),remote=record('suspended','m2',2);
 rejects(()=>comparePullData(checked([original,local]),checkpoint(original),meta,[snapshot(original),snapshot(remote)],true),/未追跡/);
});
test('Identical local and cloud records can rebase stale checkpoint',()=>{
 const a=record('suspended','m1',1),b=record('active','m1',2);
 const result=comparePullData(checked([b]),checkpoint(a),meta,[snapshot(b,2)]);
 assert.equal(result.pulled,0);
 assert.equal(result.conflictsResolved,0);
 assert.equal(result.preserved,0);
 assert.equal(result.rebased,true);
 assert.ok(result.checkpoint.items['active:m1']);
});
test('Cloud pull refuses conflicting metadata',()=>{
 const a=record('active','m1');
 rejects(()=>comparePullData(checked([a]),checkpoint(a),{...meta,players:['wrong']},[snapshot(a)]),/設定/);
});
test('Reconstruction refuses duplicate IDs across states',()=>{
 const a=record('active','m1'),b=record('completed','m1');
 rejects(()=>reconstructBackup(meta,[snapshot(a),snapshot(b)]),/同一/);
});
test('SQL integrity: single transaction, balanced functions, RLS and versioning',()=>{
 const functions=(sql.match(/^create or replace function/gm)||[]).length;
 const delimiters=(sql.match(/\$\$/g)||[]).length;
 assert.equal(delimiters,functions*2);
 assert.equal((sql.match(/^commit;$/gm)||[]).length,1);
 for(const table of ['mahjong_v3_rooms','mahjong_v3_room_members','mahjong_v3_room_matches','mahjong_v3_room_backup_meta','mahjong_v3_room_match_history','mahjong_v3_room_invites'])
  assert.ok(sql.includes('alter table public.'+table+' enable row level security;'));
 assert.match(sql,/mahjong_v3_transition_match/);
 assert.match(sql,/Version conflict/);
 assert.match(sql,/pg_advisory_xact_lock/);
});


test('Special rules: kiriage mangan, simultaneous ron and four-riichi draw retain balanced points',()=>{
 const segment=(a,b)=>{
  const i=parityPreview.indexOf(a),j=parityPreview.indexOf(b,i+a.length);
  assert.ok(i>=0&&j>i,'missing '+a);
  return parityPreview.slice(i,j);
 };
 const prep=`
 const ceil100=v=>Math.ceil(v/100)*100;
 const invalidHanFu=()=>false;
 const orderedPlayers=(a,idx)=>idx;
 const hanDisplayName=n=>n+'翻';
 `;
 const source=prep+
  segment('function calcBase(', 'function nextRoundLabel(')+
  segment('function calcHand(a,input){','// v2.1: final rank')+
  segment('const MATCH_RULES=', 'function ruleInput(')+
  '\n({calcHand})';
 const {calcHand}=vm.runInNewContext(source,{}, {timeout:1000});
 const match=(extra={})=>({names:['A','B','C','D'],points:[25000,25000,25000,25000],
  dealer:0,round:0,honba:0,sticks:0,rules:null,...extra});
 const ron={type:'ron',winners:[0],loser:1,riichi:[],tenpai:[],
  hands:{0:{han:4,fu:30,yakuman:0}}};
 const normal=calcHand(match(),ron);
 const kiriage=calcHand(match({rules:{kiriage:true}}),ron);
 assert.equal(normal.delta[0],11600);
 assert.equal(kiriage.delta[0],12000);
 assert.equal(kiriage.delta[1],-12000);
 assert.equal(kiriage.points.reduce((s,p)=>s+p,0),100000);
 const dual=calcHand(match({honba:2,sticks:1}),{
  type:'ron',winners:[1,3],loser:0,riichi:[],tenpai:[],
  hands:{1:{han:1,fu:40,yakuman:0},3:{han:1,fu:40,yakuman:0}}
 });
 assert.equal(dual.recipient,1);
 assert.deepEqual(Array.from(dual.delta),[-3200,2900,0,1300]);
 assert.equal(dual.sticks,0);
 assert.equal(dual.points.reduce((s,p)=>s+p,0),101000);
 const four=calcHand(match(),{type:'fourRiichi',riichi:[],tenpai:[]});
 assert.deepEqual(Array.from(four.points),[24000,24000,24000,24000]);
 assert.deepEqual(Array.from(four.riichi),[0,1,2,3]);
 assert.equal(four.sticks,4);
 assert.equal(four.honba,1);
 assert.equal(four.dealer,0);
 assert.equal(four.round,0);
 assert.equal(four.points.reduce((s,p)=>s+p,0)+four.sticks*1000,100000);
});
test('Special rules: last-hand tenpai-yame and extension obey rule settings',()=>{
 const segment=(a,b)=>{
  const i=parityPreview.indexOf(a),j=parityPreview.indexOf(b,i+a.length);
  assert.ok(i>=0&&j>i,'missing '+a);
  return parityPreview.slice(i,j);
 };
 const source=segment('const MATCH_RULES=', 'function ruleInput(')+
  segment('function rankIndices(points){','function settlement(')+
  segment('function leaderOf(points){','function completeMatch(')+
  '\n({endDecision})';
 const {endDecision}=vm.runInNewContext(source,{}, {timeout:1000});
 const before={round:3,dealer:0};
 const points=[32000,24000,22000,22000];
 const outcome={points,type:'draw',retain:true};
 const base={rules:{gameType:'east',threshold:30000,tenpaiYame:true}};
 assert.equal(endDecision(before,outcome,base).ended,true);
 assert.equal(endDecision(before,outcome,{rules:{...base.rules,tenpaiYame:false}}).ended,false);
 const rotate={points:[28000,26000,24000,22000],type:'ron',retain:false};
 assert.equal(endDecision(before,rotate,{rules:{gameType:'east',threshold:30000,extension:false}}).ended,true);
 assert.equal(endDecision(before,rotate,{rules:{gameType:'east',threshold:30000,extension:true}}).ended,false);
});


test('Special rules: 3-han 60-fu kiriage, riichi draw and continuation preserve balances',()=>{
 const segment=(a,b)=>{
  const i=parityPreview.indexOf(a),j=parityPreview.indexOf(b,i+a.length);
  assert.ok(i>=0&&j>i,'missing '+a);
  return parityPreview.slice(i,j);
 };
 const prep=`
 const ceil100=v=>Math.ceil(v/100)*100;
 const invalidHanFu=()=>false;
 const orderedPlayers=(a,idx)=>idx;
 const hanDisplayName=n=>n+'翻';
 `;
 const source=prep+
  segment('function calcBase(', 'function nextRoundLabel(')+
  segment('function calcHand(a,input){','// v2.1: final rank')+
  segment('const MATCH_RULES=', 'function ruleInput(')+
  '\n({calcHand})';
 const {calcHand}=vm.runInNewContext(source,{}, {timeout:1000});
 const match=(extra={})=>({names:['A','B','C','D'],points:[25000,25000,25000,25000],
  dealer:0,round:0,honba:0,sticks:0,rules:null,...extra});
 const win={type:'ron',winners:[1],loser:2,riichi:[],tenpai:[],
  hands:{1:{han:3,fu:60,yakuman:0}}};
 const normal=calcHand(match(),win);
 const kiriage=calcHand(match({rules:{kiriage:true}}),win);
 assert.equal(normal.delta[1],7700);
 assert.equal(kiriage.delta[1],8000);
 assert.equal(kiriage.delta[2],-8000);
 assert.equal(kiriage.round,1);
 assert.equal(kiriage.honba,0);
 assert.equal(kiriage.points.reduce((a,b)=>a+b,0),100000);
 // A non-dealer declares riichi and is the sole tenpai player.
 // The declaration is deducted as a stick, while 3,000 noten points
 // are transferred and the dealer rotates.
 const draw=calcHand(match({honba:2,sticks:1}),{
  type:'draw',riichi:[1],tenpai:[1]
 });
 assert.deepEqual(Array.from(draw.points),[24000,27000,24000,24000]);
 assert.equal(draw.sticks,2);
 assert.equal(draw.honba,3);
 assert.equal(draw.dealer,1);
 assert.equal(draw.round,1);
 assert.equal(draw.points.reduce((a,b)=>a+b,0)+draw.sticks*1000,101000);
});
test('Special rules: agari-yame and tobi termination require their enabled settings',()=>{
 const segment=(a,b)=>{
  const i=parityPreview.indexOf(a),j=parityPreview.indexOf(b,i+a.length);
  assert.ok(i>=0&&j>i,'missing '+a);
  return parityPreview.slice(i,j);
 };
 const source=segment('const MATCH_RULES=', 'function ruleInput(')+
  segment('function rankIndices(points){','function settlement(')+
  segment('function leaderOf(points){','function completeMatch(')+
  '\n({endDecision})';
 const {endDecision}=vm.runInNewContext(source,{}, {timeout:1000});
 const before={round:7,dealer:0};
 const win={points:[34000,24000,22000,20000],type:'ron',retain:true};
 assert.equal(endDecision(before,win,{rules:{agariYame:true}}).ended,true);
 assert.equal(endDecision(before,win,{rules:{agariYame:false}}).ended,false);
 // If a different player leads, the dealer cannot end the match by winning.
 assert.equal(endDecision(before,{...win,points:[29000,35000,20000,16000]},{
  rules:{agariYame:true}}).ended,false);
 const bust={points:[52000,32000,17000,-1000],type:'tsumo',retain:false};
 assert.equal(endDecision({round:2,dealer:0},bust,{rules:{tobi:true}}).ended,true);
 assert.equal(endDecision({round:2,dealer:0},bust,{rules:{tobi:false}}).ended,false);
});


test('Migration safety: twelve distinct matches are idempotent and never merged into partly occupied legacy room',()=>{
 const items=Array.from({length:12},(_,i)=>record(
  i===10?'suspended':i===11?'active':'completed','original-'+String(i+1).padStart(2,'0'),i
 ));
 const input=checked(items);
 const before=JSON.stringify(input);
 const empty=reviewImportDestination(input,null,[],'JSONファイル：twelve.json');
 assert.deepEqual([empty.existing,empty.additional,empty.identical],[0,12,0]);
 const firstUpload=items.map(item=>snapshot(item,1));
 const repeat=reviewImportDestination(input,structuredClone(meta),firstUpload,'JSONファイル：twelve.json');
 assert.deepEqual([repeat.existing,repeat.additional,repeat.identical],[12,0,12]);
 const reordered=firstUpload.slice().reverse();
 const retry=reviewImportDestination(input,structuredClone(meta),reordered,'JSONファイル：twelve.json');
 assert.deepEqual([retry.existing,retry.additional,retry.identical],[12,0,12]);
 rejects(()=>reviewImportDestination(input,structuredClone(meta),firstUpload.slice(0,11),'JSONファイル：twelve.json'),/新しい共有ルーム/);
 const changed=firstUpload.map(x=>structuredClone(x));
 changed[3].payload.match.points[0]+=100;
 rejects(()=>reviewImportDestination(input,structuredClone(meta),changed,'JSONファイル：twelve.json'),/上書きしません/);
 const moved=firstUpload.map(x=>structuredClone(x));
 moved[0].match_key='suspended:original-01';
 rejects(()=>reviewImportDestination(input,structuredClone(meta),moved,'JSONファイル：twelve.json'),/別状態/);
 assert.equal(JSON.stringify(input),before,'preflight must never edit source backup');
});


test('Read-only comparison diagnoses registry order and historical tombstones without changing backups',()=>{
 const page=readFileSync(path.join(root,'v3/compare-backups.html'),'utf8');
 const start=page.indexOf('const canon='),stop=page.indexOf('function variations(');
 assert.ok(start>=0&&stop>start);
 const code=page.slice(start,stop)+'\n({registryDifference})';
 const {registryDifference}=vm.runInNewContext(code,{}, {timeout:1000});
 const a={playerRegistry:[{id:'a',name:'A',deleted:false},{id:'b',name:'B',deleted:false}],matches:[
  {playerIds:['a','b','old','a'],names:['A','B','OLD','A']}
 ],suspendedMatches:[],active:null};
 const order={...structuredClone(a),playerRegistry:a.playerRegistry.slice().reverse()};
 const original=JSON.stringify(a);
 assert.equal(registryDifference(a,order).summary,'登録順序のみの差');
 const restored={...structuredClone(a),playerRegistry:[...a.playerRegistry,{id:'old',name:'OLD',deleted:true}]};
 assert.equal(registryDifference(a,restored).summary,'過去プレイヤーの削除済み登録の補完が主な差');
 assert.ok(registryDifference(a,restored).details.some(x=>x.includes('補完された可能性')));
 const modified={...structuredClone(a),playerRegistry:[{id:'a',name:'DIFFERENT',deleted:false},a.playerRegistry[1]]};
 assert.equal(registryDifference(a,modified).summary,'登録内容に要確認の差');
 assert.equal(JSON.stringify(a),original);
});


test('Migration scope: two void test matches can be excluded without modifying ten retained records',()=>{
 const original=fixture({
  completed:Array.from({length:11},(_,i)=>({...freshMatch('scope-'+i),status:i>=9?'無効':'完了'})),
  suspended:[{...freshMatch('scope-suspended'),status:'中断'}]
 });
 const before=JSON.stringify(original);
 const migrateAll=checkedBackup(original);
 assert.deepEqual({completed:migrateAll.counts.completed,suspended:migrateAll.counts.suspended},
  {completed:11,suspended:1});
 // Pure, explicit opt-in selection for a *new* candidate; never mutate the source.
 const candidate=structuredClone(original);
 candidate.matches=candidate.matches.filter(match=>match.status!=='無効');
 const scoped=checkedBackup(candidate);
 assert.deepEqual({completed:scoped.counts.completed,suspended:scoped.counts.suspended},
  {completed:9,suspended:1});
 assert.equal(scoped.items.length,10);
 assert.equal(new Set(scoped.items.map(x=>x.payload.match.id)).size,10);
 assert.equal(JSON.stringify(original),before);
 const result=reviewImportDestination(scoped,null,[],'JSONファイル：new-clean-candidate.json');
 assert.equal(result.additional,10);
});


test('Sync UX-only preview preserves all existing cloud behavior and element IDs',()=>{
 const stableCloud=readFileSync(path.join(root,'v3/cloud.html'),'utf8');
 const uxCloud=readFileSync(path.join(root,'v3/cloud-sync-ux-preview.html'),'utf8');
 const cloudModule=x=>x.split('<script type="module">')[1]?.split('</script>')[0];
 assert.equal(cloudModule(uxCloud),cloudModule(stableCloud),'cloud event handlers must remain unchanged');
 const ids=x=>Array.from(x.matchAll(/\bid="([^"]+)"/g),m=>m[1]).sort();
 assert.ok(ids(stableCloud).every(id=>ids(uxCloud).includes(id)),'every original UI element ID must remain present');
 for(const label of [
  'いつもの同期','変更を確認する（送受信）',
  'その他の操作（バックアップ・初期設定・復旧）',
  '初回復元・競合時の復旧（注意して操作）',
  '自動送信（上級者向け・通常はオフ）'
 ])assert.ok(uxCloud.includes(label),label);
 const play=readFileSync(path.join(root,'v3/play-sync-ux-preview.html'),'utf8');
 assert.match(play,/frame\.src='cloud-sync-ux-preview\.html\?embedded=1&_frame='/);
 assert.match(play,/href="cloud-sync-ux-preview\.html"/);
 assert.equal(play.includes("const KEY='mahjongV3Trial'"),true);
 assert.equal(production.includes("cloud-sync-ux-preview.html"),false);
});


test('Bidirectional auto-sync prototype has safe opt-in scope, pull-first flow and preserves production',()=>{
 const original=readFileSync(path.join(root,'v3/cloud.html'),'utf8');
 const candidate=readFileSync(path.join(root,'v3/cloud-bidirectional-preview.html'),'utf8');
 const app=readFileSync(path.join(root,'v3/play-bidirectional-preview.html'),'utf8');
 const ids=x=>new Set(Array.from(x.matchAll(/\\bid="([^"]+)"/g),m=>m[1]));
 for(const id of ids(original))assert.ok(ids(candidate).has(id),'missing control ID: '+id);
 assert.match(candidate,/const AUTO_SYNC_TEST_TITLE="V3_PCスマホ同期_専用テスト"/);
 assert.match(candidate,/if\(!autoSyncAllowed\(currentRoom\)\)/);
 assert.match(candidate,/const pull=comparePullData\(checked,cp,settings\.data\?\.payload,records\)/);
 assert.match(candidate,/const committed=commitCloudPull\(localStorage,roomId,raw,pull\.merged,pull\.checkpoint\)/);
 assert.ok(candidate.indexOf('const pull=comparePullData(checked,cp,settings.data?.payload,records)')<
  candidate.indexOf('const candidates=buildUpdateCandidates(checked,cp,new Map(records.map'));
 assert.ok(candidate.includes('stopAutoSync("自動停止："+(e.message||String(e))'),"errors must halt automatic syncing");
 assert.match(candidate,/if\(!autoSyncAllowed\(currentRoom\)\)/);
 assert.match(candidate,/localStorage\.getItem\(AUTO_SYNC_PREF\)!=="off"/);
 assert.match(app,/frame\.src='cloud-bidirectional-preview\.html\?embedded=1&_frame='/);
 assert.match(app,/mahjong-v3-local-saved/);
 assert.doesNotMatch(app,/mahjong-v3-stop-auto/);
 assert.doesNotMatch(production,/cloud-bidirectional-preview\.html/);
 assert.doesNotMatch(original,/AUTO_SYNC_TEST_TITLE/);
});


test('Automatic sync retries transport errors but never auto-retries structural conflicts',()=>{
 const c=readFileSync(path.join(root,'v3/cloud-bidirectional-preview.html'),'utf8');
 const a=c.indexOf('function transientSyncFailure(');
 const b=c.indexOf('async function checkAutoSync()',a);
 assert.ok(a>0&&b>a);
 const sandbox={Date,autoSyncTransientFailures:0,autoSyncRetryAfter:0};
 const testFunctions=vm.runInNewContext(c.slice(a,b)+'\n({transientSyncFailure,autoSyncTransportBackoff})',sandbox);
 const fn=testFunctions.transientSyncFailure;
 assert.equal(fn({message:'Failed to fetch'}),true);
 assert.equal(fn({status:503,message:'Service Unavailable'}),true);
 assert.equal(fn({message:'unknown'},false),true);
 assert.equal(fn({message:'両方で変更された半荘があります: id'}),false);
 assert.equal(fn({message:'プレイヤーやルール設定が異なります。'}),false);
 assert.equal(fn({message:'競合しました',code:'23505'}),false);
 assert.equal(testFunctions.autoSyncTransportBackoff(),15);
 assert.equal(testFunctions.autoSyncTransportBackoff(),30);
 assert.equal(testFunctions.autoSyncTransportBackoff(),60);
 assert.equal(testFunctions.autoSyncTransportBackoff(),120);
 assert.equal(testFunctions.autoSyncTransportBackoff(),120);
 assert.match(c,/window\.addEventListener\("online",\(\)=>/);
 assert.match(c,/window\.addEventListener\("offline",\(\)=>/);
 assert.match(c,/if\(!autoSyncAllowed\(currentRoom\)\)/);
 assert.match(c,/const pull=comparePullData\(checked,cp,settings\.data\?\.payload,records\)/);
});


test('Automatic incoming sync preserves the active tab instead of forcing Home',()=>{
 const preview=readFileSync(path.join(root,'v3/play-bidirectional-preview.html'),'utf8');
 assert.match(preview,/const CLOUD_VIEW_RESTORE_KEY='mahjongV3AutoPullReturnView'/);
 assert.match(preview,/sessionStorage\.setItem\(CLOUD_VIEW_RESTORE_KEY,JSON\.stringify\(currentCloudReturnView\(\)\)\)/);
 assert.match(preview,/sessionStorage\.getItem\(CLOUD_VIEW_RESTORE_KEY\)/);
 assert.match(preview,/sessionStorage\.removeItem\(CLOUD_VIEW_RESTORE_KEY\)/);
 assert.match(preview,/showPage\(view\.page\)/);
 assert.match(preview,/requestAnimationFrame\(\(\)=>window\.scrollTo\(0,view\.scrollY\)\)/);
 assert.match(preview,/active\?\.id==='edit'\?'history'/);
 const allowed=new Set(['home','record','history','stats','settings','sync']);
 for(const page of allowed) assert.ok(preview.includes("'"+page+"'"));
 const stable=readFileSync(path.join(root,'v3/play-v241-preview.html'),'utf8');
 assert.doesNotMatch(stable,/CLOUD_VIEW_RESTORE_KEY/);
 assert.doesNotMatch(production,/CLOUD_VIEW_RESTORE_KEY/);
});


test('Auto-sync status is initialized and reports paused and missing-room states',()=>{
 const cloud=readFileSync(path.join(root,'v3/cloud-bidirectional-preview.html'),'utf8');
 assert.match(cloud,/refreshTopAutoSyncStatus\(\);/);
 assert.match(cloud,/new MutationObserver\(refreshTopAutoSyncStatus\)/);
 assert.match(cloud,/自動同期OFF：前回停止した状態を保持しています/);
 assert.match(cloud,/ルーム未選択：専用テストルームを選択してください/);
 assert.match(cloud,/同期準備待ち：/);
 assert.match(cloud,/この試験版は専用テストルーム以外には自動で書き込みません/);
});


test('Unified sync tab has no embedded website and preserves guarded cloud UI',()=>{
 const unified=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 const cloud=readFileSync(path.join(root,'v3/cloud-bidirectional-preview.html'),'utf8');
 const ids=x=>new Set([...x.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
 const newIds=ids(unified);
 for(const id of ids(cloud))assert.ok(newIds.has(id),'missing cloud element: '+id);
 for(const id of ids(parityPreview))if(!['cloudFrame','cloudFrameNote'].includes(id))assert.ok(newIds.has(id),'missing app element: '+id);
 assert.doesNotMatch(unified,/<iframe\b/i);
 assert.doesNotMatch(unified,/function reloadCloudFrame\(/);
 assert.match(unified,/id="sync"[^>]*>[\s\S]*?<div class="sync-native">/);
 assert.match(unified,/window\.dispatchEvent\(new Event\('mahjong-v3-local-saved'\)\)/);
 assert.match(unified,/window\.addEventListener\("mahjong-v3-local-saved"/);
 assert.match(unified,/mahjong-v3-integrated-cloud-pull/);
 assert.match(unified,/pull=comparePullData\(checked,cp,settings\.data\?\.payload,records\)/);
 assert.match(unified,/const AUTO_SYNC_TEST_TITLE="V3_PCスマホ同期_専用テスト"/);
 assert.match(unified,/バックアップの検査・統合/);
 assert.match(unified,/クラウド全体のバックアップを保存/);
 assert.doesNotMatch(production,/mahjong-v3-integrated-cloud-pull/);
});


test('Unified preview compiles its embedded classic and module scripts and exposes backup actions',()=>{
 const unified=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 const scripts=[...unified.matchAll(/<script(?:\s+type="([^"]+)")?>([\s\S]*?)<\/script>/g)];
 assert.ok(scripts.length>=2,'both app and cloud scripts must exist');
 for(const [,type,source] of scripts){
  // Syntax-only validation: module imports are not executed in the test runner.
  const code=type==='module'?source.replace(/^import\s+\{[^}]+\}\s+from\s+[^;]+;/gm,''):source;
  assert.doesNotThrow(()=>new vm.Script(code));
 }
 assert.match(unified,/id="cloudBackupSettings"/);
 assert.match(unified,/function exportCloudBackupFromSettings\(/);
 assert.match(unified,/id="globalCloudStatus"/);
 assert.match(unified,/const refreshTopAutoSyncStatus=/);
 assert.match(unified,/const AUTO_SYNC_TEST_TITLE="V3_PCスマホ同期_専用テスト"/);
});


test('Unified sync utilities are directly visible without redundant disclosures',()=>{
 const html=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 assert.match(html,/<div class="sync-direct-action"><button id="guideSync"[^>]*>同期状況を手動で確認<\/button>/);
 assert.match(html,/<div class="sync-utility-links"><h3>バックアップの検査・統合<\/h3>/);
 assert.match(html,/<a href="migration-check.html">移行前チェック<\/a>/);
 assert.match(html,/<a href="import-preview.html">ローカル統合プレビュー<\/a>/);
 assert.doesNotMatch(html,/<summary>手動で同期状態を確認する<\/summary>/);
 assert.doesNotMatch(html,/<summary>バックアップの検査・統合（高度な操作）<\/summary>/);
 assert.match(html,/pull=comparePullData\(checked,cp,settings\.data\?\.payload,records\)/);
});


test('Unified manual cloud pull refreshes in-memory data after validated commit',()=>{
 const html=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 const start=html.indexOf('$("applyPull").onclick=async()=>');
 const end=html.indexOf('function originalMatchId(',start);
 assert.ok(start>=0&&end>start);
 const handler=html.slice(start,end);
 assert.match(handler,/commitCloudPull\(localStorage,plan\.roomId,plan\.localRaw,plan\.merged,plan\.checkpoint\)/);
 assert.match(handler,/if\(committed\.wroteData\)window\.dispatchEvent\(new Event\("mahjong-v3-integrated-cloud-pull"\)\)/);
 assert.match(html,/window\.addEventListener\('mahjong-v3-integrated-cloud-pull'/);
});


test('Unified sync status uses explicit states and only timestamps a fully verified round',()=>{
 const html=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 const states=['connecting','checking','synced','pending','offline','retry','conflict','paused','disconnected'];
 for(const state of states)assert.match(html,new RegExp(state+':"'));
 assert.match(html,/id="lastSyncConfirmed"/);
 assert.match(html,/data-sync-state/);
 assert.match(html,/setSyncDisplayState\("synced",true\)/);
 assert.match(html,/if\(!candidates\.length\)\{[\s\S]*?setSyncDisplayState\("synced",true\)/);
 assert.match(html,/window\.addEventListener\("offline",[\s\S]*?setSyncDisplayState\("offline"\)/);
 assert.match(html,/window\.addEventListener\("mahjong-v3-local-saved",[\s\S]*?setSyncDisplayState\("pending"\)/);
 assert.match(html,/setSyncDisplayState\(navigator\.onLine\?"retry":"offline"\)/);
 assert.match(html,/setSyncDisplayState\("conflict"\)/);
 assert.match(html,/const AUTO_SYNC_TEST_TITLE="V3_PCスマホ同期_専用テスト"/);
 assert.doesNotMatch(production,/lastSyncConfirmed/);
});


test('Unified conflict comparison remains read only and retains guarded resolution',()=>{
 const html=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 assert.match(html,/id="conflictReview" class="hidden"/);
 assert.match(html,/function compareConflictVersions\(local,checkpoint,cloudRecords\)/);
 assert.match(html,/function renderConflictReview\(roomId,conflicts\)/);
 assert.match(html,/async function refreshConflictReview\(\)/);
 assert.match(html,/renderConflictReview\(roomId,compareConflictVersions\(checked,cp,records\)\)/);
 assert.match(html,/if\(!autoSyncAllowed\(currentRoom\)\)throw Error\("テスト専用ルーム以外/);
 assert.match(html,/if\(currentRoom\?\.id!==roomId\|\|localStorage\.getItem\("mahjongV3Trial"\)!==raw\)/);
 assert.match(html,/card\.append\(p\)/);
 assert.match(html,/プレイヤー・ルール設定が異なります/);
 assert.match(html,/比較するだけでは端末|表示するだけでは端末/);
 const comparator=html.slice(html.indexOf('function compareConflictVersions('),html.indexOf('function renderConflictReview('));
 assert.doesNotMatch(comparator,/localStorage\.setItem|sb\.rpc|commitCloudPull|syncOneCandidate/);
 assert.match(html,/if\(committed\.wroteData\)window\.dispatchEvent\(new Event\("mahjong-v3-integrated-cloud-pull"\)\)/);
 assert.doesNotMatch(html,/ルーム選択後に「同期する」を押してください/);
});


test('Conflict choice controls prepare a guarded cloud plan or export device data without writes',()=>{
 const html=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 assert.match(html,/id="conflictKeepDevice"/);
 assert.match(html,/id="conflictPreferCloud"/);
 assert.match(html,/半荘ごとの選択にはまだ対応していません/);
 const keep=html.slice(html.indexOf('$("conflictKeepDevice").onclick='),html.indexOf('$("conflictPreferCloud").onclick='));
 assert.match(keep,/checkedBackup\(JSON\.parse\(raw\)\)/);
 assert.match(keep,/filename\(JSON\.parse\(raw\),"mahjong-conflict-device-backup"\)/);
 assert.doesNotMatch(keep,/commitCloudPull|syncOneCandidate|sb\.rpc|localStorage\.setItem/);
 const prefer=html.slice(html.indexOf('$("conflictPreferCloud").onclick='),html.indexOf('function invalidateGuide(',html.indexOf('$("conflictPreferCloud").onclick=')));
 assert.match(prefer,/await compareCloudPull\(true\)/);
 assert.match(prefer,/pullPlan\.roomId!==conflictReviewRoom/);
 assert.match(prefer,/pullPlan\.conflictsResolved>0/);
 assert.doesNotMatch(prefer,/commitCloudPull|syncOneCandidate|sb\.rpc|localStorage\.setItem/);
 assert.match(html,/if\(!plan\|\|!\$\("pullBackupConfirmed"\)\.checked\)/);
 assert.match(html,/if\(stableJson\(\{records,meta:settings\?\.payload\}\)!==plan\.remoteFingerprint\)/);
});


test('Conflict inspection is reachable after a reload while automatic sync stays paused',()=>{
 const html=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 assert.match(html,/<button id="openConflictReview"[^>]*>停止中の競合を確認<\/button>/);
 assert.match(html,/\$\("openConflictReview"\)\.onclick=async\(\)=>\{try\{await refreshConflictReview\(\)/);
 assert.match(html,/if\(!autoSyncAllowed\(currentRoom\)\)throw Error\("テスト専用ルーム以外の競合/);
});


test('Conflict actions explain disabled state when no concurrent changes are found',()=>{
 const html=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 assert.match(html,/\$\("conflictKeepDevice"\)\.disabled=!conflicts\.length/);
 assert.match(html,/\$\("conflictPreferCloud"\)\.disabled=!conflicts\.length/);
 assert.match(html,/競合が0件のため、下の2つの操作は使用できません/);
 assert.match(html,/競合は0件です。設定変更・IDの不整合など/);
});


test('Unified recovery: cloud choice preserves all unrelated matches, registry, rules and original hand histories',()=>{
 const unified=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 const start=unified.indexOf('function comparePullData(');
 const end=unified.indexOf('function invalidatePull(',start);
 assert.ok(start>0&&end>start);
 const currentCompare=vm.runInNewContext(
  stableCode+validateCode+restoreCode+unified.slice(start,end)+'\ncomparePullData',
  mocks,{timeout:1000});
 const base=record('completed','conflict',1);
 const device=record('completed','conflict',3);
 const cloud=record('completed','conflict',2);
 const untouched=record('completed','untouched',4);
 const localEdited=record('suspended','local-only',3);
 const originalLocalOnly=record('suspended','local-only',1);
 const remoteOnly=record('completed','remote-only',2);
 const cp=checkpoint(base);
 cp.items[untouched.key]={version:1,payload:untouched.payload};
 cp.items[originalLocalOnly.key]={version:1,payload:originalLocalOnly.payload};
 const deviceData=checked([device,untouched,localEdited]);
 const server=[snapshot(cloud,2),snapshot(untouched,1),snapshot(originalLocalOnly,1),snapshot(remoteOnly,1)];
 rejects(()=>currentCompare(deviceData,cp,meta,server,false),/両方で変更された半荘/);
 const plan=currentCompare(deviceData,cp,meta,server,true);
 assert.equal(plan.conflictsResolved,1);
 assert.equal(plan.pulled,2);
 assert.deepEqual(JSON.parse(JSON.stringify(plan.merged.players)),meta.players);
 assert.deepEqual(JSON.parse(JSON.stringify(plan.merged.playerRegistry)),meta.playerRegistry);
 assert.deepEqual(JSON.parse(JSON.stringify(plan.merged.ruleFormats)),meta.ruleFormats);
 assert.deepEqual(JSON.parse(JSON.stringify(plan.merged.excludedStatsMatches)),meta.excludedStatsMatches);
 const byId=new Map(plan.merged.matches.map(m=>[m.id,m]));
 assert.deepEqual(JSON.parse(JSON.stringify(byId.get('conflict'))),cloud.payload.match);
 assert.deepEqual(JSON.parse(JSON.stringify(byId.get('untouched'))),untouched.payload.match);
 assert.deepEqual(JSON.parse(JSON.stringify(byId.get('remote-only'))),remoteOnly.payload.match);
 assert.deepEqual(JSON.parse(JSON.stringify(plan.merged.suspendedMatches[0])),localEdited.payload.match);
 assert.deepEqual(JSON.parse(JSON.stringify(deviceData.items[0].payload.match)),device.payload.match);
 assert.equal(plan.checkpoint.items['completed:conflict'].version,2);
 assert.equal(plan.checkpoint.items['completed:untouched'].version,1);
 assert.equal(plan.checkpoint.items['completed:remote-only'].version,1);
});


test('Unified sync copy is concise without removing recovery actions or hidden status feedback',()=>{
 const unified=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 assert.match(unified,/<section class="card hidden" id="dashboard"><h2>共有ルーム<\/h2>/);
 assert.match(unified,/id="guideStatus" class="hidden"/);
 assert.match(unified,/\$\("guideStatus"\)\.classList\.remove\("hidden"\)/);
 assert.match(unified,/classList\.toggle\("hidden",message===/);
 assert.match(unified,/<summary>自動同期の設定<\/summary>/);
 assert.doesNotMatch(unified,/<summary>双方向自動同期（試験機能）<\/summary>/);
 for(const id of ['autoSyncToggle','comparePullCloudWins','restoreInitial','applyPull','scanUpdates','scanLocal','scanTrial','inspectFile','upload','export','conflictKeepDevice','conflictPreferCloud']){
  assert.match(unified,new RegExp('id="'+id+'"'));
 }
 assert.match(unified,/const AUTO_SYNC_TEST_TITLE="V3_PCスマホ同期_専用テスト"/);
 assert.match(unified,/if\(!autoSyncAllowed\(currentRoom\)\)/);
});


test('v2.41 recording, history, stats, rules and Excel core logic remain identical in unified v3',()=>{
 const latest=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 function segment(source,name){
  const start=source.indexOf('function '+name+'(');
  assert.ok(start>=0,'missing function '+name);
  const ends=[source.indexOf('\nfunction ',start+1),source.indexOf('\nasync function ',start+1)].filter(x=>x>start);
  assert.ok(ends.length,'missing end for '+name);
  return source.slice(start,Math.min(...ends));
 }
 const keep=[
  'renderRecord','renderHistory','renderStats','renderRuleSettings',
  'renderPlayers','statsMatchData','ruleDefaults',
  'xlsLoad','xlsRowsForMatch','xlsReadRows','xlsSheetName'
 ];
 for(const name of keep)assert.equal(segment(latest,name),segment(production,name),'v2.41 parity changed in '+name);
 const beforeIds=new Set([...production.matchAll(/\\bid="([^"]+)"/g)].map(m=>m[1]));
 const afterIds=new Set([...latest.matchAll(/\\bid="([^"]+)"/g)].map(m=>m[1]));
 for(const id of beforeIds)assert.ok(afterIds.has(id),'v2.41 control missing: '+id);
});
test('Unified app update and reload keep the unified preview rather than switching to the older test page',()=>{
 const latest=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 assert.equal((latest.match(/new URL\('\.\/play-unified-sync-preview\.html',window\.location\.href\)/g)||[]).length,2);
 assert.doesNotMatch(latest,/new URL\('\.\/play-v241-preview\.html',window\.location\.href\)/);
 const meta=latest.match(/<meta name="mahjong-build" content="([^"]+)"/);
 const js=latest.match(/const APP_BUILD='([^']+)'/);
 assert.ok(meta&&js);
 assert.equal(meta[1],js[1],'meta and JS build markers must agree');
 assert.match(latest,/const KEY='mahjongV3Trial'/);
 assert.match(production,/const KEY='mahjongPrototypeV1'/);
});


test('Official-room audit uses only read queries and never modifies the 13 records',()=>{
 const u=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 assert.match(u,/const OFFICIAL_AUDIT_ROOM_TITLE="v3\.0正式運用"/);
 assert.match(u,/const OFFICIAL_EXPECTED_MATCHES=18/);
 assert.match(u,/id="officialReadOnlyAudit" class="hidden"/);
 assert.match(u,/currentRoom\?\.title!==OFFICIAL_AUDIT_ROOM_TITLE/);
 const section=u.slice(u.indexOf('function officialAuditSummary('),u.indexOf('async function selectRoom('));
 assert.match(section,/reconstructBackup\(meta,records\)/);
 assert.match(section,/checkedBackup\(complete\)/);
 assert.match(section,/matches\.length!==OFFICIAL_EXPECTED_MATCHES/);
 assert.match(section,/\.select\("match_key,payload,version"\)/);
 assert.match(section,/\.select\("payload"\)/);
 assert.doesNotMatch(section,/\.insert\(|\.update\(|\.delete\(|\.upsert\(|\.rpc\(|localStorage\.setItem|commitCloudPull|saveCheckpoint|syncOneCandidate/);
 assert.match(section,/元バックアップとの内容一致は別途確認が必要です/);
 assert.match(u,/room\?\.title===AUTO_SYNC_TEST_TITLE/);
});


test('Official JSON comparison is read only and detects exact item and metadata differences',()=>{
 const s=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 assert.match(s,/id="officialBackupFile"/);
 assert.match(s,/id="compareOfficialBackup"/);
 const beginning=s.indexOf('function compareOfficialBackupContents('),end=s.indexOf('async function selectRoom(',beginning);
 assert.ok(beginning>0&&end>beginning);
 const source=s.slice(beginning,end);
 assert.match(source,/checkedBackup\(fileData\)/);
 assert.match(source,/checkedBackup\(reconstructBackup\(cloudMeta,cloudRecords\)\)/);
 assert.match(source,/file\.items\.length===OFFICIAL_EXPECTED_MATCHES/);
 assert.match(source,/cloud\.items\.length===OFFICIAL_EXPECTED_MATCHES/);
 assert.match(source,/stableJson\(file\.meta\)===stableJson\(cloud\.meta\)/);
 assert.match(source,/\.select\("match_key,payload,version"\)/);
 assert.match(source,/\.select\("payload"\)/);
 assert.doesNotMatch(source,/\.insert\(|\.update\(|\.delete\(|\.upsert\(|\.rpc\(|localStorage\.setItem|commitCloudPull|saveCheckpoint/);
 const comparatorSource=source.slice(0,source.indexOf('$("compareOfficialBackup").onclick='));
 const compare=vm.runInNewContext(stableCode+validateCode+restoreCode+comparatorSource+
  '\ncompareOfficialBackupContents', {OFFICIAL_EXPECTED_MATCHES:18,...mocks},{timeout:1000});
 const completed=Array.from({length:18},(_,i)=>record('completed','m'+i,i+1));
 const b=fixture({completed:completed.map(x=>x.payload.match)});
 const remote=completed.map(x=>snapshot(x));
 const ok=compare(b,meta,remote);
 assert.equal(ok.matching,true);
 assert.equal(ok.changed.length,0);
 const altered=structuredClone(remote);
 altered[0].payload.match.points[0]=24000;
 const diff=compare(b,meta,altered);
 assert.equal(diff.matching,false);
 assert.equal(diff.changed.length,1);
 assert.equal(diff.changed[0],'completed:m0');
 const removed=compare(b,meta,remote.slice(1));
 assert.equal(removed.matching,false);
 assert.equal(removed.missing[0],'completed:m0');
 const oldPlayer=compare(b,{...meta,playerRegistry:[...meta.playerRegistry,{id:'old-player',name:'Retired',deleted:true}]},remote);
 assert.equal(oldPlayer.matching,true);
 assert.equal(oldPlayer.metaSame,true);
 assert.equal(oldPlayer.restoredDeletedPlayers,1);
 const extraActive=compare(b,{...meta,playerRegistry:[...meta.playerRegistry,{id:'new-player',name:'New',deleted:false}]},remote);
 assert.equal(extraActive.matching,false);
 const settingsDiff=compare(b,{...meta,ruleFormats:[{name:'changed'}]},remote);
 assert.equal(settingsDiff.matching,false);
 assert.equal(settingsDiff.metaSame,false);
});


test('Release readiness remains gated: production unchanged and official auto-sync forbidden',()=>{
 const unified=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 const readiness=readFileSync(path.join(root,'v3/RELEASE_READINESS.md'),'utf8');
 assert.match(production,/<title>麻雀対局記録サイト v2\.41<\/title>/);
 assert.match(unified,/<title>麻雀対局記録サイト v3\.0<\/title>/);
 assert.match(unified,/const CLONE_TEST_ROOM_TITLE="V3_移行復旧テスト_複製専用"/);
 assert.match(unified,/room\?\.title===CLONE_TEST_ROOM_TITLE/);
 assert.match(unified,/officialSyncAllowed\(room\);/);
 assert.match(unified,/const OFFICIAL_AUDIT_ROOM_TITLE="v3\.0正式運用";/);
 assert.ok(!/const autoSyncAllowed=room=>room\?\.title===OFFICIAL_AUDIT_ROOM_TITLE/.test(unified));
 assert.match(readiness,/ユーザーの明示的な最終承認待ち/);
 assert.match(readiness,/公開のハードゲート/);
 assert.match(readiness,/コードのロールバックはクラウドDBやブラウザデータのロールバックではない/);
 assert.match(readiness,/編集と自動同期を停止/);
});


test('Official automatic sync is hard locked while read-only device preflight diagnoses mismatches',()=>{
 const u=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 assert.match(u,/const OFFICIAL_SYNC_RELEASED=false;/);
 assert.match(u,/const OFFICIAL_SYNC_ROOM_ID="";/);
 assert.match(u,/room\?\.id===OFFICIAL_SYNC_ROOM_ID&&room\?\.title===OFFICIAL_AUDIT_ROOM_TITLE/);
 assert.match(u,/room\?\.title===CLONE_TEST_ROOM_TITLE/);
 assert.match(u,/officialSyncAllowed\(room\);/);
 const first=u.indexOf('function officialSyncPreflight('),last=u.indexOf('function compareOfficialBackupContents(',first);
 assert.ok(first>=0&&last>first);
 const source=u.slice(first,last);
 assert.match(source,/id===OFFICIAL_SYNC_ROOM_ID|officialSyncAllowed\(currentRoom\)/);
 assert.match(source,/checkedBackup\(reconstructBackup\(cloudMeta,cloudRecords\)\)/);
 assert.match(source,/OFFICIAL_SYNC_RELEASED/);
 assert.doesNotMatch(source,/\.insert\(|\.update\(|\.delete\(|\.upsert\(|\.rpc\(|localStorage\.setItem|saveCheckpoint|commitCloudPull/);
 const code=source.slice(0,source.indexOf('$("runOfficialSyncPreflight").onclick='));
 const preflight=vm.runInNewContext(stableCode+validateCode+restoreCode+code+
  '\nofficialSyncPreflight',{OFFICIAL_EXPECTED_MATCHES:18,OFFICIAL_SYNC_RELEASED:false,officialSyncAllowed:()=>false,currentRoom:{id:'official'},...mocks},{timeout:1000});
 const items=Array.from({length:18},(_,i)=>record('completed','official-'+i,i+1));
 const local=fixture({completed:items.map(x=>x.payload.match)});
 const matching=preflight(JSON.stringify(local),meta,items.map(snapshot));
 assert.equal(matching.ready,false,'matching data must never unlock official synchronization');
 assert.match(matching.warnings.join(' '),/安全ロック/);
 const wrong=fixture({completed:[...local.matches.slice(0,17)]});
 const mismatch=preflight(JSON.stringify(wrong),meta,items.map(snapshot));
 assert.equal(mismatch.ready,false);
 assert.match(mismatch.warnings.join(' '),/一致しません/);
 assert.match(u,/id="runOfficialSyncPreflight"/);
});


test('Isolated 13-match clone: two devices sync changes without touching the original snapshot',()=>{
 const u=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 const start=u.indexOf('function comparePullData('),end=u.indexOf('function invalidatePull(',start);
 assert.ok(start>=0&&end>start);
 const merge=vm.runInNewContext(stableCode+validateCode+restoreCode+u.slice(start,end)+
  '\ncomparePullData',mocks,{timeout:1000});
 const originals=Array.from({length:13},(_,i)=>record(i===11?'suspended':'completed','clone-only-'+i,i+1));
 const base=fixture({
  completed:originals.filter(x=>x.payload.kind==='completed').map(x=>structuredClone(x.payload.match)),
  suspended:originals.filter(x=>x.payload.kind==='suspended').map(x=>structuredClone(x.payload.match))
 });
 const untouchedOriginal=structuredClone(base);
 const server=originals.map(x=>structuredClone(snapshot(x,1)));
 const cp={schema:1,roomId:'room1',meta:structuredClone(meta),items:{}};
 for(const x of originals)cp.items[x.key]={version:1,payload:structuredClone(x.payload)};
 const pc=structuredClone(base),phone=structuredClone(base);
 const onlyPc=pc.matches.find(m=>m.id==='clone-only-3');
 onlyPc.hands.push({round:123,who:'pc'});
 const edited=checkedBackup(pc).items.find(x=>x.key==='completed:clone-only-3');
 const target=server.find(x=>x.match_key===edited.key);
 target.payload=structuredClone(edited.payload);target.version=2;
 const incoming=merge(checkedBackup(phone),cp,meta,server);
 assert.equal(incoming.pulled,1);
 assert.equal(incoming.merged.matches.length,12);
 assert.equal(incoming.merged.suspendedMatches.length,1);
 assert.equal(incoming.merged.matches.find(m=>m.id==='clone-only-3').hands.length,5);
 assert.deepEqual(JSON.parse(JSON.stringify(untouchedOriginal)),base);
 const roundtrip=merge(checkedBackup(incoming.merged),incoming.checkpoint,meta,server);
 assert.equal(roundtrip.pulled,0);
 assert.equal(roundtrip.conflictsResolved,0);
 assert.equal(roundtrip.merged.matches.length,12);
 for(const original of originals.filter(x=>x.key!=='completed:clone-only-3')){
  const actual=checkedBackup(roundtrip.merged).items.find(x=>x.key===original.key);
  assert.equal(stableJson(actual.payload),stableJson(original.payload),'unrelated history must remain identical: '+original.key);
 }
});
test('Isolated 13-match clone: conflicting edits stop automatically; opt-in cloud choice preserves the other twelve',()=>{
 const u=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 const start=u.indexOf('function comparePullData('),end=u.indexOf('function invalidatePull(',start);
 const merge=vm.runInNewContext(stableCode+validateCode+restoreCode+u.slice(start,end)+
  '\ncomparePullData',mocks,{timeout:1000});
 const original=Array.from({length:13},(_,i)=>record('completed','clone-conflict-'+i,i+1));
 const cp={schema:1,roomId:'room1',meta:structuredClone(meta),items:{}};
 for(const item of original)cp.items[item.key]={version:1,payload:structuredClone(item.payload)};
 const local=structuredClone(original);
 local[0].payload.match.hands.push({round:101,who:'phone'});
 const server=original.map(x=>structuredClone(snapshot(x,1)));
 server[0].payload.match.hands.push({round:202,who:'pc'});
 server[0].version=2;
 rejects(()=>merge(checked(local),cp,meta,server),/両方で変更された半荘/);
 const chosen=merge(checked(local),cp,meta,server,true);
 assert.equal(chosen.conflictsResolved,1);
 assert.equal(chosen.merged.matches.length,13);
 assert.deepEqual(JSON.parse(JSON.stringify(chosen.merged.matches.find(m=>m.id==='clone-conflict-0'))),server[0].payload.match);
 for(let i=1;i<13;i++){
  const item=chosen.merged.matches.find(m=>m.id==='clone-conflict-'+i);
  assert.equal(stableJson(item),stableJson(original[i].payload.match),'unrelated clone data overwritten');
 }
 assert.equal(local[0].payload.match.hands.at(-1).who,'phone','local source backup remains untouched');
});
test('Isolated 13-match clone: interrupted local commit is rolled back safely after reload',()=>{
 const u=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 const start=u.indexOf('function commitCloudPull('),end=u.indexOf('$("applyPull").onclick=',start);
 assert.ok(start>=0&&end>start);
 const cpKey='mahjongV3TrialCloudCheckpoint:room1';
 const journalKey='mahjongV3TrialCloudPullJournal';
 const copy=fixture({completed:Array.from({length:13},(_,i)=>freshMatch('rollback-'+i,i+1))});
 const oldRaw=JSON.stringify(copy);
 const cp={schema:1,roomId:'room1',meta:structuredClone(meta),items:{}};
 const prev=JSON.stringify(cp);
 const state=new Map([['mahjongV3Trial',oldRaw],[cpKey,prev]]);
 const storage={
  getItem:key=>state.has(key)?state.get(key):null,
  setItem:(key,val)=>state.set(key,val),
  removeItem:key=>state.delete(key)
 };
 const next=structuredClone(copy);
 next.matches[2].hands.push({round:33});
 const nextCp=structuredClone(cp);
 nextCp.items['completed:rollback-2']={version:2,payload:{kind:'completed',match:next.matches[2]}};
 const newData=JSON.stringify(next),newCheckpoint=JSON.stringify(nextCp);
 // Simulate browser process exit between the data write and checkpoint write.
 state.set('mahjongV3Trial',newData);
 state.set(journalKey,JSON.stringify({schema:1,roomId:'room1',oldData:oldRaw,oldCheckpoint:prev,newData,newCheckpoint}));
 const recoverStart=u.indexOf('function recoverInterruptedPullOnStartup(){'),recoverEnd=u.indexOf('function load(){',recoverStart);
 assert.ok(recoverStart>=0&&recoverEnd>recoverStart);
 const recover=vm.runInNewContext('const KEY="mahjongV3Trial",CLOUD_PULL_JOURNAL="mahjongV3TrialCloudPullJournal";\n'+
  u.slice(recoverStart,recoverEnd)+'\nrecoverInterruptedPullOnStartup',{localStorage:storage},{timeout:1000});
 assert.equal(recover(),null);
 assert.equal(storage.getItem('mahjongV3Trial'),oldRaw);
 assert.equal(storage.getItem(cpKey),prev);
 assert.equal(storage.getItem(journalKey),null);
 // A fully committed write with a stale journal is preserved rather than reverted.
 state.set('mahjongV3Trial',newData);
 state.set(cpKey,newCheckpoint);
 state.set(journalKey,JSON.stringify({schema:1,roomId:'room1',oldData:oldRaw,oldCheckpoint:prev,newData,newCheckpoint}));
 assert.equal(recover(),null);
 assert.equal(storage.getItem('mahjongV3Trial'),newData);
 assert.equal(storage.getItem(cpKey),newCheckpoint);
 assert.equal(storage.getItem(journalKey),null);
 // Re-run on already recovered values: no changes.
 assert.equal(recover(),null);
 assert.equal(storage.getItem('mahjongV3Trial'),newData);
});


test('Final release checklist stays blocked and read-only until independent verification and consent',()=>{
 const unified=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 const begin=unified.indexOf('function officialReleaseGateStatus(){');
 const end=unified.indexOf('function resetOfficialAudit(){',begin);
 assert.ok(begin>=0&&end>begin);
 const text=unified.slice(begin,end);
 assert.match(unified,/id="officialReleaseChecklist"/);
 assert.match(unified,/id="officialReleaseDecision"/);
 assert.match(text,/return \{ready:false,locked:!OFFICIAL_SYNC_RELEASED\|\|!OFFICIAL_SYNC_ROOM_ID/);
 for(const keyword of ['複製ルーム','最新バックアップ','正式公開の明示的な承認','読み取り専用点検'])
  assert.ok(text.includes(keyword),'missing release condition: '+keyword);
 assert.doesNotMatch(text,/\.insert\(|\.update\(|\.delete\(|\.upsert\(|localStorage\.setItem|commitCloudPull|saveCheckpoint/);
 const status=vm.runInNewContext(text.slice(0,text.indexOf('function renderOfficialReleaseGate(){'))+
  '\nofficialReleaseGateStatus',{OFFICIAL_SYNC_RELEASED:false,OFFICIAL_SYNC_ROOM_ID:''},{timeout:1000})();
 assert.equal(status.ready,false);
 assert.equal(status.locked,true);
 assert.ok(status.pending>=3);
 assert.ok(status.requirements.some(x=>x.name.includes('明示的な承認')&&x.state==='pending'));
 assert.match(unified,/const OFFICIAL_SYNC_RELEASED=false;/);
 assert.match(unified,/const OFFICIAL_SYNC_ROOM_ID="";/);
});

test('Only verified room IDs, titles and owner can sync; official room stays locked',()=>{
 const source=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 const start=source.indexOf('const AUTO_SYNC_TEST_TITLE='),end=source.indexOf('const PROJECT_DEFAULT_URL=',start);
 assert.ok(start>=0&&end>start);
 const part=source.slice(start,end).replace(/refreshTopAutoSyncStatus\(\);/g,'').replace(/new MutationObserver\(refreshTopAutoSyncStatus\)\.observe\([\s\S]*?;\n/,'');
 // Evaluate just the static gates, not visual status wiring.
 const gateOnly=part.slice(0,part.indexOf('const autoSyncDesired='))+
  part.slice(part.indexOf('const autoSyncAllowed='),part.indexOf('const PROJECT_DEFAULT_URL='));
 const gates=vm.runInNewContext(gateOnly+'\n({autoSyncAllowed,officialSyncAllowed,AUTO_SYNC_TEST_ROOM_ID,CLONE_TEST_ROOM_ID,OFFICIAL_AUDIT_ROOM_ID,OFFICIAL_EXPECTED_OWNER_ID})',{},{timeout:1000});
 const owner=gates.OFFICIAL_EXPECTED_OWNER_ID;
 assert.equal(gates.autoSyncAllowed({title:'V3_PCスマホ同期_専用テスト',id:gates.AUTO_SYNC_TEST_ROOM_ID,owner_id:owner}),true);
 assert.equal(gates.autoSyncAllowed({title:'V3_移行復旧テスト_複製専用',id:gates.CLONE_TEST_ROOM_ID,owner_id:owner}),true);
 assert.equal(gates.autoSyncAllowed({title:'V3_移行復旧テスト_複製専用',id:'copied-room',owner_id:owner}),false);
 assert.equal(gates.autoSyncAllowed({title:'V3_PCスマホ同期_専用テスト',id:gates.AUTO_SYNC_TEST_ROOM_ID,owner_id:'other-owner'}),false);
 assert.equal(gates.autoSyncAllowed({title:'renamed',id:gates.CLONE_TEST_ROOM_ID,owner_id:owner}),false);
 assert.equal(gates.autoSyncAllowed({title:'v3.0正式運用',id:gates.OFFICIAL_AUDIT_ROOM_ID,owner_id:owner}),false);
 assert.equal(gates.autoSyncAllowed({title:'V3_移行復旧テスト_複製専用_別',id:'other',owner_id:owner}),false);
 assert.equal(gates.officialSyncAllowed({title:'v3.0正式運用',id:gates.OFFICIAL_AUDIT_ROOM_ID,owner_id:owner}),false);
 assert.match(source,/if\(!checkpoint\)throw Error\("初回復元を済ませ/);
});


test('Official release lock rejects all manual record mutation RPCs while clone room stays writable',()=>{
 const u=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 const start=u.indexOf('const OFFICIAL_WRITE_RPCS=');
 const end=u.indexOf('$("create").onclick=',start);
 assert.ok(start>0&&end>start);
 const code=u.slice(start,end);
 const official={id:'official-room',title:'v3.0正式運用'};
 const clone={id:'clone-room',title:'V3_移行復旧テスト_複製専用'};
 const calls=[];
 const ctx={rooms:[official,clone],currentRoom:official,
  OFFICIAL_AUDIT_ROOM_TITLE:'v3.0正式運用',OFFICIAL_AUDIT_ROOM_ID:'official-room',officialSyncAllowed:()=>false,
  sb:{rpc:async(name,args)=>{calls.push({name,args});return {data:1,error:null};}}
 };
 const fns=vm.runInNewContext(code+'\n({guardOfficialRoomWrite,rpc})',ctx,{timeout:1000});
 for(const name of ['mahjong_v3_transition_match','mahjong_v3_save_match','mahjong_v3_import_matches']){
  rejects(()=>fns.guardOfficialRoomWrite(name,{p_room_id:official.id}),/正式運用ルームへの書き込みは禁止/);
 }
 assert.equal(calls.length,0);
 ctx.currentRoom=clone;
 assert.doesNotThrow(()=>fns.guardOfficialRoomWrite('mahjong_v3_import_matches',{p_room_id:clone.id}));
 rejects(()=>fns.guardOfficialRoomWrite('mahjong_v3_save_match',{p_room_id:official.id}),/保存先ルームを確認できません/);
 rejects(()=>fns.guardOfficialRoomWrite('mahjong_v3_import_matches',{p_room_id:'unknown'}),/保存先ルームを確認できません/);
 assert.doesNotThrow(()=>fns.guardOfficialRoomWrite('mahjong_v3_create_room',{p_title:'example'}));
 assert.match(code,/guardOfficialRoomWrite\(name,args\)/);
});

test('Final readiness reflects reported device tests and shows official room identity without unlocking sync',()=>{
 const u=readFileSync(path.join(root,'v3/play-unified-sync-preview.html'),'utf8');
 assert.match(u,/id="officialRoomIdentity"/);
 assert.match(u,/読み取り専用のルーム識別情報/);
 assert.match(u,/official\.owner_id===me\?\.id/);
 const a=u.slice(u.indexOf('function officialReleaseGateStatus(){'),u.indexOf('function renderOfficialReleaseGate(){'));
 const gate=vm.runInNewContext(a+'\nofficialReleaseGateStatus()',{
  OFFICIAL_SYNC_RELEASED:false,OFFICIAL_SYNC_ROOM_ID:''
 },{timeout:1000});
 assert.equal(gate.ready,false);
 assert.equal(gate.locked,true);
 assert.ok(gate.requirements.some(x=>x.name.includes('読み取り専用点検')&&x.state==='verified'));
 assert.ok(gate.requirements.some(x=>x.name.includes('全件照合')&&x.state==='verified'&&x.description.includes('106局')));
 assert.ok(gate.requirements.some(x=>x.name.includes('切替直前の端末同期基準')&&x.state==='pending'));
 assert.ok(gate.requirements.some(x=>x.name.includes('初回復元と双方向同期')&&x.state==='verified'));
 assert.ok(gate.requirements.some(x=>x.name.includes('競合解決')&&x.state==='skipped'));
 assert.ok(gate.requirements.some(x=>x.name.includes('正式公開の明示的な承認')&&x.state==='pending'));
 assert.match(u,/const OFFICIAL_SYNC_RELEASED=false;/);
 assert.match(u,/const OFFICIAL_SYNC_ROOM_ID="";/);
});
