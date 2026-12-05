import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createServer} from "node:http";
import path from "node:path";
import {chromium} from "playwright";
// All tests run against localhost with a stubbed cloud; never query or write Supabase.
const root=path.resolve(import.meta.dirname,"..");
const rid="06fc2370-dc48-4619-89b3-4c593851231e",uid="6328de55-76d1-46dc-921f-4f42c73bf211";
const room={id:rid,title:"v3.0正式運用",owner_id:uid,created_at:"2026-12-05"};
const names=["A","B","C","D"],playerIds=["pa","pb","pc","pd"];
const meta={players:names,playerRegistry:names.map((name,i)=>({id:playerIds[i],name,deleted:false})),rules:null,ruleFormats:[],selectedRuleFormat:null,excludedStatsMatches:{}};
const m=(id,title,status)=>({id,title,status,date:"2026-12-05T12:00:00",names,playerIds,points:[25000,25000,25000,25000],hands:[]});
const original={...meta,matches:[m(101,"20261205_01","完了"),m(102,"20261204_01","無効")],active:null,suspendedMatches:[]};
const rows=original.matches.map(x=>({match_key:"completed:"+x.id,payload:{kind:"completed",match:x},version:1}));
const cp={schema:1,roomId:rid,meta,items:Object.fromEntries(rows.map(x=>[x.match_key,{version:x.version,payload:x.payload}]))};
const mock=[
 "const room="+JSON.stringify(room)+";",
 "const meta="+JSON.stringify(meta)+";",
 "const records="+JSON.stringify(rows)+";",
 "function response(table){return {data:table==='mahjong_v3_rooms'?[room]:table==='mahjong_v3_room_matches'?records:table==='mahjong_v3_room_backup_meta'?{payload:meta}:[],error:null}}",
 "function query(table){const r=response(table);const q={order:async()=>r,maybeSingle:async()=>r,then:(ok,bad)=>Promise.resolve(r).then(ok,bad),eq:()=>q,select:()=>q};return q;}",
 "export function createClient(){return {auth:{getUser:async()=>({data:{user:{id:room.owner_id,email:'test@example.invalid'}},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from:table=>query(table),rpc:async()=>{throw Error('MOCK: no writes allowed')}}}"
].join("\n");
const server=createServer(async(req,res)=>{
 try{const loc=new URL(req.url,"http://localhost");
  const file=path.resolve(root,"."+decodeURIComponent(loc.pathname==="/"?"/index.html":loc.pathname));
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  const bytes=await readFile(file);
  res.writeHead(200,{"Content-Type":/\.html$/.test(file)?"text/html; charset=utf-8":"text/javascript; charset=utf-8","Cache-Control":"no-store"});
  res.end(bytes);
 }catch(e){res.writeHead(404).end()}
});
await new Promise(ok=>server.listen(0,"127.0.0.1",ok));
let browser;
try{
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844}});
 await context.addInitScript(({original,cp,rid})=>{
  localStorage.setItem("mahjongV3Official",JSON.stringify(original));
  localStorage.setItem("mahjongV3OfficialCloudCheckpoint:"+rid,JSON.stringify(cp));
  localStorage.setItem("mahjongV3OfficialAutoSyncPref","off");
  localStorage.setItem("mahjongV3OfficialRoomSelection",rid);
 },{original,cp,rid});
 const page=await context.newPage(),errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 page.on("dialog",d=>d.accept().catch(()=>{}));
 await page.route("https://esm.sh/**",route=>route.fulfill({status:200,contentType:"text/javascript",headers:{"Access-Control-Allow-Origin":"*"},body:mock}));
 await page.goto("http://127.0.0.1:"+server.address().port+"/index.html",{waitUntil:"domcontentloaded"});
 await page.waitForFunction(()=>document.querySelector("#rooms")?.options.length>1,{timeout:15000});
 assert.equal(await page.evaluate(()=>db.matches.length),2);
 await page.locator('button[onclick="showStartForm()"]').click();
 await page.locator("#startMatchDate").fill("2026-12-05");
 await page.locator("#startMatchDate").dispatchEvent("change");
 assert.equal(await page.locator("#startMatchTitle").inputValue(),"20261205_02");
 await page.locator("#startPlayer0").fill("A");
 await page.locator("#startPlayer1").fill("B");
 await page.locator("#startPlayer2").fill("C");
 await page.locator("#startPlayer3").fill("D");
 await page.locator(".start-player-choose").first().click();
 await page.waitForFunction(()=>Math.abs(document.querySelector(".start-player-choose").getBoundingClientRect().top)<7,{timeout:4500});
 await page.locator("#startPlayerChoices0 .start-player-item").filter({hasText:"B"}).click();
 assert.equal(await page.locator("#startPlayer0").inputValue(),"B");
 assert.equal(await page.locator("#startPlayer1").inputValue(),"A");
 await page.locator("#startRulesDetails > summary").click();
 await page.waitForFunction(()=>Math.abs(document.querySelector("#startRulesDetails>summary").getBoundingClientRect().top)<7,{timeout:4500});
 await page.locator('button[onclick="newMatch()"]').click();
 assert.deepEqual(await page.evaluate(()=>({title:db.active?.title,hands:db.active?.hands.length})),{title:"20261205_02",hands:0});
 await page.locator("#deleteEmptyMatch").click();
 const after=await page.evaluate(()=>({active:db.active,tombstones:db.matches.filter(m=>m.status==="削除済み").length,name:automaticMatchTitle("2026-12-05")}));
 assert.equal(after.active,null);assert.equal(after.tombstones,1);assert.equal(after.name,"20261205_02");
 await page.locator('.nav button[data-page="history"]').click();
 await page.locator('.history-entry[data-match-id="102"] > summary').click();
 await page.locator('button[onclick="deleteInvalidMatch(102)"]').click();
 const hist=await page.evaluate(()=>({deleted:db.matches.filter(m=>m.status==="削除済み").length,visible:[...document.querySelectorAll(".history-entry")].map(x=>x.dataset.matchId),checkpoint:!!localStorage.getItem("mahjongV3OfficialCloudCheckpoint:"+OFFICIAL_AUDIT_ROOM_ID)}));
 assert.equal(hist.deleted,2);assert.deepEqual(hist.visible,["101"]);assert.equal(hist.checkpoint,true);
 await page.locator('.nav button[data-page="sync"]').click();
 assert.equal(await page.locator("#roomDeletionDetails").evaluate(e=>e.classList.contains("hidden")),true);
 assert.deepEqual(errors,[]);
 console.log("PASS: seat swap, control at viewport top, deletion tombstones, ID reuse, official-room guard");
}finally{await browser?.close();await new Promise(ok=>server.close(ok));}
