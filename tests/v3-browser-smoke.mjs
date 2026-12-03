import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const root=path.resolve(import.meta.dirname,'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
const server=createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://localhost');
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  const bytes=await readFile(file);
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  res.end(bytes);
 }catch(e){res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({acceptDownloads:true,viewport:{width:390,height:844}});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const fixture={
  players:['A','B','C','D'],
  playerRegistry:['a','b','c','d'].map((id,i)=>({id,name:'ABCD'[i],deleted:false})),
  matches:[],suspendedMatches:[],active:null,rules:null,ruleFormats:[],
  selectedRuleFormat:null,excludedStatsMatches:{}
 };
 const address='http://127.0.0.1:'+server.address().port+'/v3/play-v241-preview.html';
 await page.goto(address,{waitUntil:'domcontentloaded'});
 const seeded=await page.evaluate(data=>{
  const raw=JSON.stringify(data);
  localStorage.setItem('mahjongV3Trial',raw);
  return {key:KEY,rawSize:localStorage.getItem('mahjongV3Trial')?.length,valid:!!validStoredData(data),
   restoredPlayers:load().playerRegistry.length,readError:storageReadError};
 },fixture);
 console.log('E2E seed',JSON.stringify(seeded));
 await page.reload({waitUntil:'domcontentloaded'});
 const boot=await page.evaluate(()=>({key:KEY,registry:db.playerRegistry.length,players:db.players.length,
  raw:localStorage.getItem('mahjongV3Trial')?.slice(0,150),readError:storageReadError,
  recovered:storageRecoveryUsed}));
 console.log('E2E boot',JSON.stringify(boot));
 assert.equal(boot.registry,4,'Fixture player registry must load');
 assert.match(await page.title(),/v3.0/);
 const result=await page.evaluate(()=>{
  const match={id:'e2e-001',title:'E2E確認_01',status:'進行中',
   date:'2026-12-03T12:00:00.000Z',names:['A','B','C','D'],
   playerIds:['a','b','c','d'],points:[25000,25000,25000,25000],
   hands:[],rules:ruleDefaults(),dealer:0,round:0,honba:0,sticks:0};
  const input={type:'ron',winners:[1],loser:2,riichi:[],tenpai:[],
   hands:{1:{han:1,fu:40,yakuman:0}}};
  const outcome=calcHand(match,input);
  match.points=outcome.points;
  match.hands.push({...input,seatOrder:[0,1,2,3],delta:outcome.delta});
  db.active=match;
  completeMatch(match,'ブラウザ統合テスト');
  return {points:match.points,completed:db.matches.length,score:match.final.byPlayer.map(x=>x.score)};
 });
 assert.deepEqual(result.points,[25000,26300,23700,25000]);
 assert.equal(result.completed,1);
 assert.ok(Math.abs(result.score.reduce((a,b)=>a+b,0))<1e-9);
 await page.locator('button[data-page="history"]').click();
 assert.match(await page.locator('#historyList').innerText(),/E2E確認_01/);
 await page.locator('button[data-page="stats"]').click();
 assert.match(await page.locator('#stats').innerText(),/A/);
 await page.locator('button[data-page="settings"]').click();
 await page.locator('#settingsExcel summary').click();
 await page.addScriptTag({path:path.join(root,'node_modules/exceljs/dist/exceljs.min.js')});
 await page.locator('#xlsPeriod').selectOption('month');
 await page.locator('#xlsYear').selectOption('2026');
 await page.locator('#xlsMonth').selectOption('12');
 page.on('dialog',dialog=>dialog.accept());
 const downloadPromise=page.waitForEvent('download',{timeout:30000});
 await page.locator('#xlsExport').click();
 const download=await downloadPromise;
 assert.match(download.suggestedFilename(),/\.xlsx$/);
 const xlsx=await readFile(await download.path());
 assert.equal(xlsx[0],0x50);
 assert.equal(xlsx[1],0x4b);
 assert.ok(xlsx.length>2000);
 assert.equal(errors.length,0,'Browser script errors: '+errors.join('; '));
 console.log('PASS: browser scoring, history, stats and XLSX download ('+xlsx.length+' bytes)');
}finally{
 if(browser)await browser.close();
 await new Promise(resolve=>server.close(resolve));
}
