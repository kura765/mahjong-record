import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import path from "node:path";
import vm from "node:vm";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const source=readFileSync(path.join(root,"index.html"),"utf8");
function fn(name){
 const prefix="function "+name+"(";
 const i=source.indexOf(prefix);
 if(i<0)throw Error("missing production function "+name);
 const end=source.indexOf("\n}",i);
 if(end<0)throw Error("missing end "+name);
 return source.slice(i,end+2);
}
const stableJson=v=>JSON.stringify(v,(_,x)=>x&&typeof x==="object"&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const originalMatchId=key=>String(key).slice(String(key).indexOf(":")+1);
const reconstructBackup=(meta,entries)=>({...meta,matches:entries.filter(x=>x.payload.kind==="completed").map(x=>x.payload.match),active:entries.find(x=>x.payload.kind==="active")?.payload.match||null,suspendedMatches:entries.filter(x=>x.payload.kind==="suspended").map(x=>x.payload.match)});
const checkedBackup=b=>{if(!Array.isArray(b.matches))throw Error("Invalid backup");return b};
const context={Map,Set,stableJson,originalMatchId,reconstructBackup,checkedBackup};
const buildUpdateCandidates=vm.runInNewContext("("+fn("buildUpdateCandidates")+")",context);
const comparePullData=vm.runInNewContext("("+fn("comparePullData")+")",context);
const meta={players:["A","B","C","D"],playerRegistry:["a","b","c","d"].map((id,i)=>({id,name:"ABCD"[i],deleted:false})),rules:null};
const roomId="06fc2370-dc48-4619-89b3-4c593851231e";
const mk=(status,title)=>({id:1001,title,date:"2026-12-05T12:00:00",status,names:["A","B","C","D"],playerIds:["a","b","c","d"],points:[25000,25000,25000,25000],hands:[]});
const previous={kind:"active",match:mk("進行中","20261205_02")};
const deleted={kind:"completed",match:{...mk("削除済み",""),points:[0,0,0,0],deletedAt:"2026-12-05T10:00:00.000Z"}};
const baseline={schema:1,roomId,meta,items:{"active:1001":{version:1,payload:previous}}};
test("production sync supports active to completed tombstone without ID loss",()=>{
 const candidates=buildUpdateCandidates({meta,items:[{key:"completed:1001",payload:deleted}]},baseline,new Map([["active:1001",{version:1,payload:previous}]]),roomId);
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].kind,"状態変更");
 assert.equal(candidates[0].oldKey,"active:1001");
 assert.equal(candidates[0].item.key,"completed:1001");
});
test("production sync pulls tombstone to second device, removes old active key and advances baseline",()=>{
 const local={meta,items:[{key:"active:1001",payload:previous}]};
 const remote=[{match_key:"completed:1001",payload:deleted,version:2}];
 const result=comparePullData(local,baseline,meta,remote);
 assert.equal(result.pulled,1);
 assert.equal(result.merged.active,null);
 assert.equal(result.merged.matches.length,1);
 assert.equal(result.merged.matches[0].status,"削除済み");
 assert.equal(result.merged.matches[0].title,"");
 assert.equal(result.checkpoint.items["completed:1001"].version,2);
 assert.equal(result.checkpoint.items["active:1001"],undefined);
});
test("production sync updates voided completed half to a tombstone without creating duplicates",()=>{
 const voided={kind:"completed",match:mk("無効","20261205_02")};
 const cp={schema:1,roomId,meta,items:{"completed:1001":{version:3,payload:voided}}};
 const candidates=buildUpdateCandidates({meta,items:[{key:"completed:1001",payload:deleted}]},cp,new Map([["completed:1001",{version:3,payload:voided}]]),roomId);
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].kind,"更新");
 assert.equal(candidates[0].expected,3);
});
