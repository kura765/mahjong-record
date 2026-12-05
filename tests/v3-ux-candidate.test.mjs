import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import path from "node:path";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const official=readFileSync(path.join(root,"index.html"),"utf8");
const candidate=readFileSync(path.join(root,"v3/candidates/ux-match-deletion-and-scroll.html"),"utf8");
test("official v3.0 release matches the tested UX candidate",()=>{
 assert.match(official,/<title>麻雀対局記録サイト v3\.0<\/title>/);
 assert.equal(official,candidate);
 assert.match(official,/function createDeletedTombstone\(/);
 assert.match(candidate,/function createDeletedTombstone\(/);
 assert.match(candidate,/function deleteInvalidMatch\(id\)/);
});
test("feature candidate contains both scroll behaviors and safe delete actions",()=>{
 assert.match(candidate,/scrollIntoView\(\{behavior:window\.matchMedia/);
 assert.match(candidate,/startRulesDetails'\)\?\.addEventListener\('toggle'/);
 assert.match(candidate,/id="deleteEmptyMatch"/);
 assert.match(candidate,/status:'削除済み'/);
 assert.match(candidate,/const visibleMatches=db\.matches\.filter/);
 assert.match(candidate,/const viewable=snapshots\.filter/);
 assert.match(candidate,/m\.status!=='無効'&&m\.status!=='削除済み'/);
 assert.match(candidate,/db\.matches=oldMatches/);
 assert.match(candidate,/firstAvailableMatchName|automaticMatchTitle/);
});
test("all inline candidate scripts are syntactically valid",()=>{
 const scripts=[...candidate.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
 assert.ok(scripts.length>=2);
 for(const m of scripts){
  if(!m[2].trim())continue;
  const isModule=/\btype=["']module["']/.test(m[1]);
  const result=spawnSync(process.execPath,["--check",...(isModule?["--input-type=module"]:[])],{
   input:m[2],encoding:"utf8",maxBuffer:2000000
  });
  assert.equal(result.status,0,"Script parse failed ("+(isModule?"module":"classic")+"): "+result.stderr.slice(0,900));
 }
});

test("public mock preview is isolated and its script parses",()=>{
 const mock=readFileSync(path.join(root,"v3/previews/ux-improvements-20261205.html"),"utf8");
 const scripts=[...mock.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
 assert.equal(scripts.length,1);
 assert.doesNotMatch(scripts[0][2],/localStorage|sessionStorage|supabase-js|fetch\s*\(|XMLHttpRequest/);
 const result=spawnSync(process.execPath,["--check"],{input:scripts[0][2],encoding:"utf8"});
 assert.equal(result.status,0,result.stderr);
 assert.match(mock,/改善案プレビュー/);
});

test("per-seat preview choices and exact top-alignment behavior",()=>{
 const mock=readFileSync(path.join(root,"v3/previews/ux-improvements-20261205.html"),"utf8");
 assert.doesNotMatch(mock,/id="choosePeople"/);
 assert.match(mock,/class="seat-grid"/);
 assert.match(mock,/data-open-seat/);
 assert.match(mock,/data-seat-choice/);
 assert.match(mock,/state\.selected\.findIndex\(/);
 assert.match(mock,/scrollToVeryTop\(button\)/);
 assert.match(mock,/scrollToVeryTop\(byId\("startRules"\)\.querySelector\("summary"\)\)/);
 assert.match(mock,/#home\.scroll-target-open::after/);
 assert.match(candidate,/#startRulesDetails>summary,\.start-player-choose\{scroll-margin-top:0\}/);
 assert.match(candidate,/button\?\.scrollIntoView/);
 assert.match(candidate,/detail\.querySelector\('summary'\)\?\.scrollIntoView/);
});
