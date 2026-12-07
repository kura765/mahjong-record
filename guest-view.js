"use strict";
let expandedHistoryId=null;
const openHistoryMatches=new Set();
function historyEntryToggled(el){
 if(!el.isConnected)return;
 if(el.open)openHistoryMatches.add(el.dataset.matchId);
 else openHistoryMatches.delete(el.dataset.matchId);
}
function toggleHistoryDetails(id){expandedHistoryId=expandedHistoryId===id?null:id;renderHistory()}
function clearHistoryFilters(){
 document.getElementById('historyFilter').value='';
 document.getElementById('historyDateFilter').value='';
 document.getElementById('historyStatusFilter').value='all';
 renderHistory();
}
function renderHistory(){
 const query=(document.getElementById('historyFilter').value||'').trim().toLocaleLowerCase('ja-JP');
 const date=document.getElementById('historyDateFilter').value;
 const status=document.getElementById('historyStatusFilter').value;
 const all=db.matches.filter(m=>m.status!=='削除済み');
 const arr=all.filter(m=>
  (!query||String(m.title||'').toLocaleLowerCase('ja-JP').includes(query)||
    (Array.isArray(m.names)&&m.names.some(name=>String(name).toLocaleLowerCase('ja-JP').includes(query))))&&
  (!date||statsLocalDay(m.date)===date)&&(status==='all'||m.status===status)
 );
 const filtered=!!query||!!date||status!=='all';
 document.getElementById('historyFilterCount').textContent=filtered?'絞り込み中：'+arr.length+'件 / 全'+all.length+'件':'全'+all.length+'件の対局';
 document.getElementById('historyList').innerHTML=arr.length?arr.slice().reverse().map(m=>{
 const expanded=expandedHistoryId===m.id;
 const log=expanded?`<div class="edit-history-heading">局ごとの記録</div><div class="edit-hand-list">${m.hands.map((h,i)=>renderHandLogEntry(m,h,i,m.id)).join('')}</div>`:'';
 return `<details class="history-entry ${m.status==='無効'?'match-inactive':''}" data-match-id="${esc(String(m.id))}" ontoggle="historyEntryToggled(this)" ${openHistoryMatches.has(String(m.id))?'open':''}><summary class="history-entry-summary"><span class="history-entry-overview"><span class="history-entry-top"><strong class="logtitle">${esc(m.title||m.names.join(' / '))}</strong><span class="tag">${m.status==='無効'?'無効':'完了'}</span></span><span class="small muted history-entry-meta">${statsLocalDay(m.date)} ・ ${m.hands.length}局</span><span class="small muted history-entry-names">${m.names.map(name=>`<span>${esc(name)}</span>`).join('<span class="history-name-separator" aria-hidden="true"> / </span>')}</span></span><span class="settings-chevron" aria-hidden="true"></span></summary><div class="history-entry-body">${renderAppliedRules(m)}${finalTable(m)}${matchActivityTable(m)}${m.status==='無効'?'<div class="small muted" style="margin:8px 0">※無効：成績集計の対象外です。</div>':''}<button class="btn secondary" style="margin-top:9px;width:100%" onclick="toggleHistoryDetails(${m.id})">${expanded?'局の詳細を閉じる':'局の詳細'}</button>${log}</div></details>`
 }).join(''):'<div class="empty">該当する対局がありません。</div>';
}

let scoreReference=null;
let scoreReferenceMatch=null;
function toggleScoreReference(i){
 const a=selectedRecord;
 if(!a||!Number.isInteger(i)||i<0||i>=a.names.length)return;
 if(scoreReferenceMatch!==a.id){scoreReference=null;scoreReferenceMatch=a.id;}
 scoreReference=scoreReference===i?null:i;
 renderScorePlayers(a);
 const button=document.querySelector('#scorePlayers [data-score-seat="'+i+'"]');
 if(button)button.focus({preventScroll:true});
}
function renderScorePlayers(a){
 if(scoreReferenceMatch!==a.id){scoreReference=null;scoreReferenceMatch=a.id;}
 const sortedSeats=rankIndices(a.points),rankBySeat=Array(4);
 sortedSeats.forEach((seat,rank)=>rankBySeat[seat]=rank);
 document.getElementById('scorePlayers').innerHTML=a.names.map((n,i)=>{
  const rank=rankBySeat[i],selected=scoreReference===i;
  const higher=a.points.filter(p=>p>a.points[i]);
  const gap=higher.length?Math.min(...higher)-a.points[i]:null;
  const diff=scoreReference===null?null:a.points[scoreReference]-a.points[i];
  const comparing=scoreReference!==null&&!selected;
  const scoreText=comparing?(diff>=0?'+':'')+diff.toLocaleString():a.points[i].toLocaleString();
  const scoreColor=comparing?(diff<0?' score-gap-minus':' score-gap-plus'):'';
  return `<div class="score-player-wrap"><button type="button" class="player score-player ${selected?'score-reference':''}" data-score-seat="${i}" aria-pressed="${selected}" onclick="toggleScoreReference(${i})"><span class="seat">${seatName(a,i)}家${i===a.dealer?' ・ 親':''}</span><span class="pname">${esc(n)}</span><span class="points${scoreColor}">${scoreText}<small style="font-size:11px">点</small></span><span class="small muted">${rank+1}位${gap===null?'':' ・ ひとつ上まで'+gap.toLocaleString()+'点差'}</span></button></div>`;
 }).join('');
}

const byId = id => document.getElementById(id);
const db = {matches: [], playerRegistry: []};
let ongoing = [], selectedRecord = null, page = 'home';
const renderHandLogEntry = MahjongV3SharedUI.renderHandLogEntry;

function showPage(next) {
 page = next;
 document.querySelectorAll('.page').forEach(el => el.classList.toggle('active', el.id === page));
 document.querySelectorAll('.nav button').forEach(el => el.classList.toggle('active', el.dataset.page === page));
 if (page === 'stats') renderStats();
 window.scrollTo(0, 0);
}

function renderRecord() {
 const list = byId('recordMatchList');
 list.replaceChildren();
 for (const m of ongoing) {
  const btn = document.createElement('button');
  btn.className = 'record-match-choice' + (m === selectedRecord ? ' selected' : '');
  btn.innerHTML = '<strong>'+esc(m.title || m.names.join('・'))+'</strong><span class="small muted">'+esc(m.names.join('・'))+' ・ '+m.hands.length+'局 ・ '+esc(m.status)+'</span>';
  btn.onclick = () => { selectedRecord = m; renderRecord(); };
  list.append(btn);
 }
 if (!ongoing.length) list.textContent = '記録中・中断中の半荘はありません。';
 const m = selectedRecord;
 byId('noMatch').classList.toggle('hidden', !!m);
 byId('matchArea').classList.toggle('hidden', !m);
 if (!m) {
  for (const id of ['scorePlayers','recordAppliedRules','handLog','recordTitleLabel','roundLabel','honbaLabel','handCountLabel']) byId(id).replaceChildren();
  return;
 }
 byId('recordTitleLabel').textContent = m.title || '半荘';
 byId('recordAppliedRules').innerHTML = renderAppliedRules(m);
 byId('roundLabel').textContent = Number.isInteger(m.round) ? roundName(m) : '局情報なし';
 byId('honbaLabel').textContent = (m.honba ?? 0)+'本場 ・ 供託'+(m.sticks ?? 0)+'本';
 byId('handCountLabel').textContent = m.hands.length+'局';
 byId('handLog').innerHTML = m.hands.map((h,i)=>renderHandLogEntry(m,h,i)).reverse().join('') || '<div class="empty">まだ局の記録がありません。</div>';
 renderScorePlayers(m);
}

function displayRecords(records) {
 const registry = new Map(), completed = [], pending = [];
 for (const [i,row] of records.entries()) {
  const raw = row.match;
  if (!raw || raw.status === '削除済み' || !['completed','active','suspended'].includes(row.kind)) continue;
  if (!Array.isArray(raw.names) || raw.names.length !== 4 || !Array.isArray(raw.points) || raw.points.length !== 4 || !raw.points.every(Number.isFinite)) throw Error('持ち点または参加者を読み取れません。');
  const names = raw.names.map(String);
  const playerIds = names.map((name,seat) => {
   const id = String(raw.playerIds?.[seat] || 'name:'+name);
   registry.set(id,{id,name}); return id;
  });
  const rules = normalizedRules(raw.rules);
  if (![rules.start,rules.return,rules.oka,...rules.uma].every(Number.isFinite) || rules.uma.length !== 4) throw Error('適用ルールを読み取れません。');
  const m = {...raw, id:i+1, sourceKey:String(row.key ?? raw.id), names, playerIds, rules:raw.rules ? rules : null, dealer:raw.dealer ?? 0, hands:Array.isArray(raw.hands)?raw.hands:[],
   status:raw.status === '無効' ? '無効' : ({active:'進行中',suspended:'中断',completed:'完了'})[row.kind]};
  (row.kind === 'completed' ? completed : pending).push(m);
 }
 db.matches = statsSortedMatches(completed);
 db.playerRegistry = [...registry.values()];
 ongoing = pending;
 selectedRecord = pending.find(m=>m.sourceKey===selectedRecord?.sourceKey) || pending.find(m=>m.status==='進行中') || pending[0] || null;
 scoreReference = null; expandedHistoryId = null; openHistoryMatches.clear();
 byId('homeCurrent').textContent = selectedRecord ? [selectedRecord.title,...selectedRecord.names].filter(Boolean).join('・') : '対局はありません';
 byId('homeTag').textContent = selectedRecord?.status || '待機中';
 byId('resumeBtn').classList.toggle('hidden', !pending.length);
 byId('matchCount').textContent = completed.length;
 byId('playerCount').textContent = registry.size;
 byId('totalHands').textContent = [...completed,...pending].reduce((n,m)=>n+m.hands.length,0);
 const recent = byId('recentMatches');
 recent.className = completed.length ? '' : 'empty';
 recent.innerHTML = db.matches.slice(-3).reverse().map(m=>'<div class="logitem"><button type="button" class="stats-player-button logtitle" data-open-match="'+m.id+'">'+esc(m.title||m.names.join(' / '))+'</button><div class="small muted">'+esc(statsLocalDay(m.date))+' ・ '+m.hands.length+'局 ・ '+esc(m.status)+'</div></div>').join('') || 'まだ対局記録がありません。';
 renderRecord(); renderHistory(); renderStats();
}

async function refresh() {
 const token = new URLSearchParams(location.hash.slice(1)).get('view');
 byId('refresh').disabled = true;
 byId('globalCloudStatus').textContent = '読み込み中';
 byId('guestError').classList.add('hidden');
 try {
  let data;
  if (!token && typeof demoData === 'function') {
   data = {matches:demoData(),room:'プレビュー用ルーム'};
  } else {
   if (!/^[a-f0-9]{64}$/.test(token || '')) throw Error('閲覧リンクが無効です。作成者から新しいリンクを受け取ってください。');
   const response = await fetch('https://slwqyxkpruclsxiawvlu.supabase.co/rest/v1/rpc/mahjong_v3_view_by_link',{
    method:'POST',headers:{apikey:'sb_publishable_El_tXWOUqeWlDXlHfgrFBA_TP4fwFii','Content-Type':'application/json'},
    body:JSON.stringify({p_token:token}),cache:'no-store',referrerPolicy:'no-referrer'
   });
   if (!response.ok) throw Error('リンクが期限切れ・無効化済み、または通信に失敗しました。');
   data = await response.json();
  }
  displayRecords(data.matches);
  byId('roomName').textContent = data.room;
  byId('expiry').textContent = data.expires_at ? '閲覧期限：'+new Date(data.expires_at).toLocaleString('ja-JP') : '架空の対局によるプレビュー';
  byId('globalCloudStatus').textContent = token ? '取得済み' : 'プレビュー';
 } catch(error) {
  displayRecords([]);
  byId('roomName').textContent = ''; byId('expiry').textContent = '';
  byId('statsDetailNumbers').replaceChildren(); byId('statsCharts').replaceChildren();
  byId('guestError').textContent = error.message;
  byId('guestError').classList.remove('hidden');
  byId('globalCloudStatus').textContent = '取得できません';
 } finally { byId('refresh').disabled = false; }
}
byId('recentMatches').addEventListener('click', event => {
 const button = event.target.closest('[data-open-match]');
 if (!button) return;
 clearHistoryFilters();
 const id = button.dataset.openMatch;
 openHistoryMatches.add(id);
 renderHistory();
 showPage('history');
 byId('historyList').querySelector('[data-match-id="'+id+'"]')?.scrollIntoView({block:'start'});
});
byId('refresh').onclick = refresh;
window.addEventListener('hashchange',()=>location.reload());
refresh();
