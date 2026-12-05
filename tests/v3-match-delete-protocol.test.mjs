import test from "node:test";
import assert from "node:assert/strict";
import {DELETED_MATCH_STATUS,deletedMatch,displayedMatches,makeTombstone,deleteEmptyActive,deleteInvalidHistory,firstAvailableMatchName,syncTombstoneKey} from "../v3/match-delete-protocol.mjs";
const a=(id,title,status="完了",hands=[])=>({id,title,status,date:"2026-12-05T12:00:00",names:["A","B","C","D"],playerIds:["a","b","c","d"],points:[25000,25000,25000,25000],hands,final:{byPlayer:[{rank:1,score:25}]}});
const stamp="2026-12-05T16:00:00.000Z";
test("deleting a just-created match reuses the vacated suffix",()=>{
 const original={matches:[a(1,"20261205_01")],suspendedMatches:[],active:a(2,"20261205_02","進行中")};
 const updated=deleteEmptyActive(original,stamp);
 assert.equal(firstAvailableMatchName(original,"2026-12-05"),"20261205_03");
 assert.equal(firstAvailableMatchName(updated,"2026-12-05"),"20261205_02");
 assert.equal(updated.active,null);
 assert.equal(updated.matches.length,2);
 assert.equal(updated.matches[1].status,DELETED_MATCH_STATUS);
 assert.equal(syncTombstoneKey(updated.matches[1]),"completed:2");
 assert.equal(original.active.title,"20261205_02");
 assert.equal(displayedMatches(updated).length,1);
});
test("deletion strips hands, standings, rules and original title",()=>{
 const m=a(22,"20261205_02","無効",[{result:"見えないはず"}]);m.rules={start:25000};m.privateNotes="text";
 const deleted=makeTombstone(m,stamp);
 assert.deepEqual(deleted.hands,[]);
 assert.deepEqual(deleted.points,[0,0,0,0]);
 assert.equal(deleted.title,"");
 assert.equal(deleted.final,undefined);
 assert.equal(deleted.rules,undefined);
 assert.equal(deleted.privateNotes,undefined);
 assert.deepEqual(deleted.playerIds,m.playerIds);
 assert.deepEqual(deleted.names,m.names);
});
test("invalid history can be removed but completed or unknown cannot",()=>{
 const original={matches:[a(1,"20261205_01"),a(2,"20261205_02","無効")]};
 const cleaned=deleteInvalidHistory(original,2,stamp);
 assert.equal(cleaned.matches[1].status,DELETED_MATCH_STATUS);
 assert.equal(original.matches[1].status,"無効");
 assert.equal(firstAvailableMatchName(cleaned,"2026-12-05"),"20261205_02");
 assert.throws(()=>deleteInvalidHistory(original,1,stamp));
 assert.throws(()=>deleteInvalidHistory(original,99,stamp));
});
test("active deletion is refused when any round has been recorded",()=>{
 assert.throws(()=>deleteEmptyActive({matches:[],active:a(3,"20261205_03","進行中",[{round:"東1局"}])},stamp),/局が記録/);
});
test("identity conflicts, malformed input, and repeat deletion are rejected",()=>{
 const m=a(2,"20261205_02","進行中");
 assert.throws(()=>deleteEmptyActive({active:m,matches:[a(2,"20261205_01")]},stamp),/同じ半荘ID/);
 assert.throws(()=>makeTombstone({id:1,names:[],hands:[]},stamp));
 assert.throws(()=>makeTombstone(makeTombstone(m,stamp),stamp),/すでに削除/);
});
test("tombstone IDs stay reserved even when titles become reusable",()=>{
 const m=a(2,"20261205_02","無効");
 const deleted=makeTombstone(m,stamp);
 assert.equal(deletedMatch(deleted),true);
 const snapshot={matches:[a(1,"20261205_01"),deleted],suspendedMatches:[],active:null};
 assert.equal(firstAvailableMatchName(snapshot,"2026-12-05"),"20261205_02");
 assert.equal(deleted.id,2);
});
