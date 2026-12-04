// Browser-only release staging check. Uses fictional data and a stubbed Supabase client.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
import {buildOfficialReleaseHtml} from '../v3/prepare-official-release.mjs';
const root=path.resolve(import.meta.dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8'};
const room={id:'06fc2370-dc48-4619-89b3-4c593851231e',title:'v3.0正式運用',owner_id:'6328de55-76d1-46dc-921f-4f42c73bf211'};
const registry=['a','b','c','d'].map((id,i)=>({id,name:'ABCD'[i],deleted:false}));
const meta={players:['A','B','C','D'],playerRegistry:registry,rules:null,ruleFormats:[],selectedRuleFormat:null,excludedStatsMatches:{}};
const mk=i=>({id:'fake-'+i,names:['A','B','C','D'],playerIds:['a','b','c','d'],points:[25000,25000,25000,25000],hands:[],title:'架空記録'+i});
const rows=Array.from({length:13},(_,i)=>({match_key:'completed:fake-'+i,payload:{kind:'completed',match:mk(i)},version:1}));
const source=`
const room=${JSON.stringify(room)};
const meta=${JSON.stringify(meta)};
const rows=${JSON.stringify(rows)};
function query(table){
 const result=()=>({data:table==='mahjong_v3_rooms'?[room]:table==='mahjong_v3_room_matches'?rows:{payload:meta},error:null});
 const afterEq={order:async()=>result(),maybeSingle:async()=>result(),then:(ok,bad)=>Promise.resolve(result()).then(ok,bad)};
 return {select:()=>({order:async()=>result(),eq:()=>afterEq})};
}
export function createClient(){return {
 auth:{
  onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
  getUser:async()=>({data:{user:{id:room.owner_id,email:'example@example.invalid'}},error:null})
 },
 from:table=>query(table),
 rpc:async()=>{throw Error('No mock RPC writes allowed')}
};}`;
const ephemeralRelease=buildOfficialReleaseHtml(await readFile(path.join(root,'v3/play-official-release-staging.html'),'utf8'));
const server=createServer(async(req,res)=>{
 try{
  if(new URL(req.url,'http://localhost').pathname==='/index.html'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
   res.end(ephemeralRelease);return;
  }
  const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  const bytes=await readFile(file);
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  res.end(bytes);
 }catch(e){res.writeHead(404).end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://esm.sh/**',route=>route.fulfill({
  status:200,contentType:'text/javascript',
  headers:{'Access-Control-Allow-Origin':'*'},body:source
 }));
 await page.goto('http://127.0.0.1:'+server.address().port+'/v3/play-official-release-staging.html',
  {waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>document.querySelector('#rooms')?.options.length>1,{timeout:15000});
 const readOnly=await page.evaluate(()=>{
  const saved=save();
  return {
   dataKey:KEY,saved,prodRaw:localStorage.getItem('mahjongV3Official'),
   trialRaw:localStorage.getItem('mahjongV3Trial'),
   stageTitle:document.body.innerText.includes('公開準備ファイル'),
   disabled:document.querySelector('#bootstrapOfficialDevice')?.disabled
  };
 });
 assert.equal(readOnly.dataKey,'mahjongV3Official');
 assert.equal(readOnly.saved,false);
 assert.equal(readOnly.prodRaw,null);
 assert.equal(readOnly.trialRaw,null);
 assert.equal(readOnly.stageTitle,true);
 assert.equal(readOnly.disabled,true);
 await page.evaluate(data=>localStorage.setItem('mahjongV3Trial',JSON.stringify(data)),
  {...meta,matches:[...rows.map(x=>x.payload.match),mk(13)],suspendedMatches:[],active:null});
 await page.locator('button[data-page="sync"]').click();
 await page.locator('#rooms').selectOption(room.id);
 await page.locator('#runOfficialCutoverPlan').click();
 await page.waitForFunction(()=>document.querySelector('#officialCutoverPlanStatus')?.textContent.includes('診断完了'),
  {timeout:15000});
 const check=await page.evaluate(()=>{
  return {
   status:document.querySelector('#officialCutoverPlanStatus').textContent,
   report:document.querySelector('#officialCutoverPlanResults').textContent,
   official:localStorage.getItem('mahjongV3Official'),
   trial:JSON.parse(localStorage.getItem('mahjongV3Trial')).matches.length,
   setupDisabled:document.querySelector('#bootstrapOfficialDevice').disabled
  }
 });
 assert.match(check.status,/準備条件は確認/);
 assert.match(check.report,/正式クラウド：13半荘/);
 assert.match(check.report,/検証端末：14半荘/);
 assert.match(check.report,/端末のみ：1/);
 assert.match(check.report,/変更：0件/);
 assert.equal(check.official,null);
 assert.equal(check.trial,14);
 assert.equal(check.setupDisabled,true);
 assert.deepEqual(errors,[]);
 console.log('PASS: staging is locked; 14 fictional local matches remain separate from 13 mock cloud matches');

 // Run the not-yet-published public HTML entirely in an ephemeral HTTP response.
 // Neither GitHub's root index.html nor any live Supabase room is ever modified.
 const publicPage=await browser.newPage({viewport:{width:390,height:844}});
 const publicErrors=[];
 publicPage.on('pageerror',e=>publicErrors.push(e.message));
 publicPage.on('dialog',d=>d.accept());
 await publicPage.route('https://esm.sh/**',route=>route.fulfill({
  status:200,contentType:'text/javascript',
  headers:{'Access-Control-Allow-Origin':'*'},body:source
 }));
 await publicPage.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'domcontentloaded'});
 await publicPage.waitForFunction(()=>document.querySelector('#rooms')?.options.length>1,{timeout:15000});
 const before=await publicPage.evaluate(()=>{
  return {dataKey:KEY,canSave:save(),official:localStorage.getItem('mahjongV3Official'),
   auto:localStorage.getItem('mahjongV3OfficialAutoSyncPref')};
 });
 assert.equal(before.dataKey,'mahjongV3Official');
 assert.equal(before.canSave,false,'no recording without official cloud checkpoint');
 assert.equal(before.official,null);
 assert.notEqual(before.auto,'on','production starts with auto sync OFF');
 await publicPage.evaluate(data=>localStorage.setItem('mahjongV3Trial',JSON.stringify(data)),
  {...meta,matches:[...rows.map(x=>x.payload.match),mk(13)],suspendedMatches:[],active:null});
 await publicPage.locator('button[data-page="sync"]').click();
 await publicPage.locator('#rooms').selectOption(room.id);
 assert.equal(await publicPage.locator('#bootstrapOfficialDevice').isEnabled(),true);
 await publicPage.locator('#officialBootstrapBackupConfirmed').check();
 await publicPage.locator('#bootstrapOfficialDevice').click();
 await publicPage.waitForFunction(()=>{
  const raw=localStorage.getItem('mahjongV3Official');
  const checkpoint=localStorage.getItem('mahjongV3OfficialCloudCheckpoint:06fc2370-dc48-4619-89b3-4c593851231e');
  return !!raw&&!!checkpoint&&JSON.parse(raw).matches?.length===13;
 },{timeout:15000});
 const launched=await publicPage.evaluate(()=>{
  const official=JSON.parse(localStorage.getItem('mahjongV3Official'));
  const checkpoint=JSON.parse(localStorage.getItem('mahjongV3OfficialCloudCheckpoint:06fc2370-dc48-4619-89b3-4c593851231e'));
  return {num:official.matches.length,trial:JSON.parse(localStorage.getItem('mahjongV3Trial')).matches.length,
   checkpointCount:Object.keys(checkpoint.items).length,
   auto:localStorage.getItem('mahjongV3OfficialAutoSyncPref'),
   recoveryJournal:localStorage.getItem('mahjongV3OfficialCloudPullJournal')};
 });
 assert.equal(launched.num,13);
 assert.equal(launched.trial,14);
 assert.equal(launched.checkpointCount,13);
 assert.equal(launched.auto,'off');
 assert.equal(launched.recoveryJournal,null);
 assert.deepEqual(publicErrors,[]);
 console.log('PASS: in-memory approved candidate bootstraps only fictional official 13; separate trial 14 untouched; auto-sync off');
}finally{
 if(browser)await browser.close();
 await new Promise(resolve=>server.close(resolve));
}
