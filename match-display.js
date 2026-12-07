function activePlayerRecords(){return db.playerRegistry.filter(p=>!p.deleted)}

function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}

function ceil100(n){return Math.ceil(n/100)*100}

function seatIndex(a,i){return (i-a.dealer+4)%4}

function seatName(a,i){return ['東','南','西','北'][seatIndex(a,i)]}

function roundName(a){let wind=['東','南','西','北'][Math.floor(a.round/4)]||'北';return wind+(a.round%4+1)+'局'}

function calcBase(han,fu,yakuman=0,kiriage=false){
 if(yakuman>0)return 8000*yakuman;
 if(han>=13)return 8000;
 if(han>=11)return 6000;
 if(han>=8)return 4000;
 if(han>=6)return 3000;
 if(han>=5)return 2000;
 if(kiriage&&((han===3&&fu===60)||(han===4&&fu===30)))return 2000;
 return Math.min(2000,fu*Math.pow(2,han+2));
}

const MATCH_RULES={start:25000,return:30000,uma:[10,5,-5,-10],oka:20,threshold:30000,tobi:true,agariYame:true,tenpaiYame:true,extension:true,gameType:"hanchan",kiriage:false};
function normalizedRules(r){return {...MATCH_RULES,...r,tenpaiYame:r?.tenpaiYame??r?.agariYame??MATCH_RULES.tenpaiYame};}
function rulesFor(m){return normalizedRules(m?.rules)}

function rankIndices(points){
 return [0,1,2,3].sort((a,b)=>(points[b]-points[a])||(a-b));
}
function settlement(a){
 if(!a||!Array.isArray(a.points)||a.points.length!==4)throw Error('持ち点が正しくありません。');
 const rules=rulesFor(a),points=a.points.slice(),sticks=Number(a.sticks||0);
 // Remaining reach deposits go to the highest-ranked player at end of play.
 if(!Number.isInteger(sticks)||sticks<0)throw Error('供託本数が正しくありません。');
 const originalRanks=rankIndices(points),stickRecipient=originalRanks[0];
 points[stickRecipient]+=sticks*1000;
 const ranks=rankIndices(points),byPlayer=Array(4);
 ranks.forEach((player,index)=>{
  byPlayer[player]={player,rank:index+1,points:points[player],rawPoints:a.points[player],uma:rules.uma[index],oka:index===0?rules.oka:0,
   score:(points[player]-rules.return)/1000+rules.uma[index]+(index===0?rules.oka:0)};
 });
 return {byPlayer,ranks,stickRecipient,remainingSticks:sticks};
}

function matchActivityTable(m){
 const counts=m.names.map(()=>({ron:0,tsumo:0,dealin:0,riichi:0,tenpai:0,drawTenpai:0}));
 for(const h of m.hands||[]){
  if(!h)continue;
  const has=(arr,i)=>Array.isArray(arr)&&arr.includes(i);
  for(let i=0;i<4;i++){
   if(has(h.winners,i)){
    if(h.type==='ron')counts[i].ron++;
    else if(h.type==='tsumo')counts[i].tsumo++;
   }
   if(h.type==='ron'&&h.loser===i)counts[i].dealin++;
   if(has(h.riichi,i))counts[i].riichi++;
   if(new Set([...(h.tenpai||[]),...(h.riichi||[]),...(h.winners||[])]).has(i))counts[i].tenpai++;
   if(h.type==='draw'&&new Set([...(h.tenpai||[]),...(h.riichi||[])]).has(i))counts[i].drawTenpai++;
  }
 }
 return `<div class="match-activity"><div class="small" style="font-weight:700;margin-bottom:7px">この半荘のプレイヤー別記録</div><div class="match-activity-scroll"><table class="match-activity-table"><thead><tr><th>プレイヤー</th><th>ロン</th><th>ツモ</th><th>放銃</th><th>立直</th><th>聴牌*</th></tr></thead><tbody>${settlement(m).ranks.map(i=>`<tr><th scope="row">${esc(m.names[i])}</th><td>${counts[i].ron}</td><td>${counts[i].tsumo}</td><td>${counts[i].dealin}</td><td>${counts[i].riichi}</td><td>${counts[i].tenpai}</td></tr>`).join('')}</tbody></table></div><div class="small muted" style="margin-top:6px">* 聴牌は記録上で確認できる回数（和了・立直・流局時の聴牌）です。</div></div>`;
}
function finalTable(m){
 let f;
 try{f=settlement(m)}catch(e){return '<div class="small muted">最終成績を計算できません。</div>'}
 return `<div class="final-details">${f.ranks.map(i=>{let r=f.byPlayer[i];return `<div class="final-rank"><strong>${r.rank}位</strong><span class="final-name">${esc(m.names[i])}</span><span class="final-point">${r.points.toLocaleString()}点</span><strong class="final-point ${r.score>=0?'positive':'negative'}">${r.score>0?'+':''}${r.score.toFixed(1)}pt</strong></div>`}).join('')}</div><div class="final-reason">${esc(m.endReason||'完了')}${f.remainingSticks?` ・ 残り供託${f.remainingSticks}本はトップに加算`:''} ・ ウマ ${rulesFor(m).uma.map(n=>(n>0?'+':'')+Number(n)).join('/')} ・ オカ ${(rulesFor(m).oka>0?'+':'')+Number(rulesFor(m).oka)}</div>`;
}


function appliedRuleRows(m){
 const r=rulesFor(m),yesNo=v=>v?'あり':'なし',points=n=>Number(n).toLocaleString('ja-JP')+'点';
 return [['対局形式',r.gameType==='east'?'東風戦':'半荘戦'],['開始点数',points(r.start)],['返し点',points(r.return)],['ウマ',r.uma.map(n=>(n>0?'+':'')+n).join(' / ')],['オカ',r.oka+'pt'],['終了基準点',points(r.threshold)],['飛び',yesNo(r.tobi)],['上がりやめ',yesNo(r.agariYame)],['聴牌やめ',yesNo(r.tenpaiYame)],[r.gameType==='east'?'南入':'西入',yesNo(r.extension)],['切り上げ満貫',yesNo(r.kiriage)]];
}
function renderAppliedRules(m,open=false){
 const note=!m.rules?'<p class="small muted">保存されたルールがないため、既定値を表示しています。</p>':'';
 return `<details class="applied-rules" ${open?'open':''}><summary><span>適用ルール</span><span class="settings-chevron" aria-hidden="true"></span></summary>${note}<dl>${appliedRuleRows(m).map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl></details>`;
}

let statsApplied=null;
function statsMarkPending(){document.getElementById('statsFilterNotice').textContent='条件が変更されています。「条件を反映」を押してください。'}
function toggleStatsCustom(){document.getElementById('statsCustomDates').classList.toggle('hidden',document.getElementById('statsPeriod').value!=='custom');statsMarkPending()}
function statsNChanged(){
 const mode=document.getElementById('statsLimitMode');if(mode.value==='all')mode.value='individual';statsMarkPending();
}
function statsSelectedMembers(){return Array.from(document.querySelectorAll('#statsMembers input:checked'),el=>el.value)}
function statsMembersChanged(mark=true){
 const selected=statsSelectedMembers();
 document.querySelectorAll('#statsMembers input').forEach(el=>{el.disabled=!el.checked&&selected.length>=4;});
 const hint=document.getElementById('statsMemberHint');
 hint.textContent=selected.length===0?'指定なし':selected.length===4?'指定した4人だけで行った対局':selected.length+'人全員が参加した対局';
 if(mark)statsMarkPending();
}
function renderStatsMembers(){
 const box=document.getElementById('statsMembers'),selected=new Set(statsSelectedMembers());
 const used=new Set(statsValidRecords().flatMap(m=>Array.isArray(m.playerIds)?m.playerIds:[]));
 const players=db.playerRegistry.filter(p=>!p.deleted||used.has(p.id)).slice().sort((a,b)=>a.name.localeCompare(b.name,'ja')||Number(a.deleted)-Number(b.deleted));
 box.innerHTML=players.length?players.map(p=>`<label class="stats-member-option"><input type="checkbox" value="${esc(p.id)}" ${selected.has(p.id)?'checked':''} onchange="statsMembersChanged()"><span>${esc(p.name)}${p.deleted?'（削除済み）':''}</span></label>`).join(''):'<span class="small muted">登録プレイヤーがいません。</span>';
 statsMembersChanged(false);
}
function clearStatsExtraFilters(){
 document.getElementById('statsGameType').value='all';
 document.querySelectorAll('#statsMembers input').forEach(el=>el.checked=false);
 statsMembersChanged();
}
function statsReadFilters(){return {gameType:document.getElementById('statsGameType').value,members:statsSelectedMembers(),period:document.getElementById('statsPeriod').value,from:document.getElementById('statsFrom').value,to:document.getElementById('statsTo').value,mode:document.getElementById('statsLimitMode').value,player:document.getElementById('statsPlayer').value,n:Number(document.getElementById('recentN').value),sort:document.getElementById('statsSort').value}}
function applyStatsFilters(){
 const f=statsReadFilters(),notice=document.getElementById('statsFilterNotice');
 if(f.members.length>4){notice.textContent='同卓プレイヤーは4人まで指定できます。';return;}
 if(!Number.isSafeInteger(f.n)||f.n<1){notice.textContent='Nには1以上の整数を入力してください。';return;}
 if(f.period==='custom'&&f.from&&f.to&&f.from>f.to){notice.textContent='開始日は終了日以前にしてください。';return;}
 statsApplied=f;notice.textContent='条件を反映しました。';renderStats();
}
function statsLocalDay(date){
 const d=new Date(date);if(!Number.isFinite(d.getTime()))return '';
 return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function statsSortedMatches(matches){return [...matches].sort((a,b)=>new Date(a.finished||a.date)-new Date(b.finished||b.date)||Number(a.id||0)-Number(b.id||0))}
function statsValidRecords(){return (Array.isArray(db.matches)?db.matches:[]).filter(m=>m&&m.status!=='無効'&&m.status!=='削除済み'&&Array.isArray(m.names)&&m.names.length===4&&Array.isArray(m.points)&&m.points.length===4)}
function statsMatchesExtra(m,filters){
 const game=filters.gameType||'all',members=filters.members||[];
 // Before per-match rules were introduced, the recorder used hanchan.
 const type=rulesFor(m).gameType;
 if(game!=='all'&&type!==game)return false;
 if(members.length&&(!Array.isArray(m.playerIds)||!members.every(id=>m.playerIds.includes(id))))return false;
 return true;
}
function statsFilteredMatches(){
 const period=statsApplied.period;
 const now=new Date(),today=statsLocalDay(now),cutoff=new Date(now.getFullYear(),now.getMonth(),now.getDate()-29);
 const after=period==='30days'?statsLocalDay(cutoff):period==='year'?`${now.getFullYear()}-01-01`:period==='custom'?statsApplied.from:'';
 const before=period==='custom'?statsApplied.to:today;
 return statsSortedMatches(statsValidRecords().filter(m=>{
   const day=statsLocalDay(m.date);
   return day&&(!after||day>=after)&&(!before||day<=before)&&statsMatchesExtra(m,statsApplied);
 }));
}
function statsFilterForPlayer(matches,id,mode,n){
 let arr=matches.filter(m=>Array.isArray(m.playerIds)&&m.playerIds.includes(id));
 if(mode==='individual')arr=arr.slice(-n);
 return arr;
}
// Base winning points per win, excluding honba and reach deposits.
function statsBaseWinningPoints(hand,seat,rules=MATCH_RULES){
 if(hand.type!=='ron'&&hand.type!=='tsumo')return null;
 const info=hand.hands?.[seat]??hand.input?.hands?.[seat];
 const dealer=Array.isArray(hand.seatOrder)&&hand.seatOrder.length===4?Number(hand.seatOrder[0]):null;
 if(!info||!Number.isInteger(dealer)||dealer<0||dealer>3)return null;
 const han=Number(info.han),fu=Number(info.fu),yakuman=Number(info.yakuman||0);
 if(!Number.isInteger(han)||han<1||!Number.isInteger(fu)||fu<20||!Number.isInteger(yakuman)||yakuman<0||yakuman>6)return null;
 const base=calcBase(han,fu,yakuman,rules.kiriage);
 if(hand.type==='ron')return ceil100(base*(seat===dealer?6:4));
 let total=0;
 for(let payer=0;payer<4;payer++)if(payer!==seat)total+=ceil100(base*(seat===dealer||payer===dealer?2:1));
 return total;
}
function statsMatchData(m,id){
 const i=m.playerIds.indexOf(id),final=settlement(m),entry=final.byPlayer[i],rules=rulesFor(m);
 let wins=0,dealin=0,riichi=0,tenpai=0,handsCount=0,drawCount=0,drawTenpai=0,winningPoints=0,scoredWins=0;
 let dealinPoints=0,scoredDealin=0,riichiKnown=0,riichiWins=0,riichiDealin=0,dealerHands=0,dealerWins=0,childHands=0,childWins=0;
 (m.hands||[]).forEach(h=>{
  if(!h)return;
  handsCount++;if(h.type==='draw'){drawCount++;if(new Set([...(h.tenpai||[]),...(h.riichi||[])]).has(i))drawTenpai++;}
  const won=(h.winners||[]).includes(i),lost=h.type==='ron'&&h.loser===i,reach=(h.riichi||[]).includes(i);
  if(won){wins++;const p=statsBaseWinningPoints(h,i,rules);if(p!==null){winningPoints+=p;scoredWins++;}}
  if(lost){
   dealin++;
   const ws=h.winners||[];
   const payments=ws.map(w=>statsBaseWinningPoints(h,w,rules));
   if(ws.length&&payments.every(p=>p!==null)){dealinPoints+=payments.reduce((a,b)=>a+b,0);scoredDealin++;}
  }
  if(reach){
   riichi++;
   if(['ron','tsumo','draw','intermediate','fourRiichi'].includes(h.type)&&Array.isArray(h.winners)&&(h.type!=='ron'||Number.isInteger(h.loser))){
    riichiKnown++;if(won)riichiWins++;if(lost)riichiDealin++;
   }
  }
  if(Array.isArray(h.seatOrder)&&h.seatOrder.length===4&&new Set(h.seatOrder).size===4&&h.seatOrder.every(x=>Number.isInteger(x)&&x>=0&&x<4)&&Array.isArray(h.winners)&&['ron','tsumo','draw','intermediate','fourRiichi'].includes(h.type)){
   if(h.seatOrder[0]===i){dealerHands++;if(won)dealerWins++;}
   else{childHands++;if(won)childWins++;}
  }
  if(new Set([...(h.tenpai||[]),...(h.riichi||[]),...(h.winners||[])]).has(i))tenpai++;
 });
 return {score:entry.score,rank:entry.rank,points:entry.points,raw:Number(m.points[i])-rules.start,bust:Number(m.points[i])<0?1:0,wins,dealin,riichi,tenpai,handsCount,drawCount,drawTenpai,winningPoints,scoredWins,dealinPoints,scoredDealin,riichiKnown,riichiWins,riichiDealin,dealerHands,dealerWins,childHands,childWins};
}
function statsAggregate(matches,p){
 const name=p.name,games=matches.map(m=>statsMatchData(m,p.id));
 const sum=key=>games.reduce((total,g)=>total+g[key],0);
 const count=games.length;
 const totals={};
 for(const key of ['wins','dealin','riichi','tenpai','handsCount','drawCount','drawTenpai','winningPoints','scoredWins','dealinPoints','scoredDealin','riichiKnown','riichiWins','riichiDealin','dealerHands','dealerWins','childHands','childWins','bust'])totals[key]=sum(key);
 return {name,id:p.id,count,score:sum('score'),raw:sum('raw'),avgRank:count?sum('rank')/count:null,avgPoints:count?sum('points')/count:null,
  ranks:[1,2,3,4].map(n=>games.filter(g=>g.rank===n).length),...totals,games};
}
function statsSigned(value,digits=1){return `${value>0?'+':''}${Number(value).toLocaleString('ja-JP',{minimumFractionDigits:digits,maximumFractionDigits:digits})}`}
function statsEscJS(str){return JSON.stringify(str).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026').replace(/'/g,'\\u0027')}
function statsChartEndLabel(x,y,value,color,w){
 const label=String(value),width=Math.max(38,label.length*6.5+12),left=Math.max(43,Math.min(w-width-5,x-width-8)),top=Math.max(5,Math.min(143,y<38?y+8:y-24));
 return `<rect x="${left}" y="${top}" width="${width}" height="19" rx="5" fill="#fff" stroke="${color}" stroke-opacity=".35"/><text x="${left+width/2}" y="${top+13}" fill="${color}" font-size="11" font-weight="700" text-anchor="middle">${esc(label)}</text>`;
}
function statsNiceStep(range,target=4){
 const raw=range/target,scale=Math.pow(10,Math.floor(Math.log10(raw||1))),fraction=raw/scale;
 return (fraction<=1?1:fraction<=2?2:fraction<=5?5:10)*scale;
}
function statsChartXTicks(n){
 const step=Math.max(1,statsNiceStep(n,5)),ticks=[0];
 for(let i=step;i<n;i+=step)if(n-i>=step*.65)ticks.push(i);
 ticks.push(n);return ticks;
}
function statsChartPlot(values,rank,title,format){
 const n=rank?values.length:values.length-1,w=340,h=190,L=55,R=320,T=20,B=151;
 let min=1,max=4,ticks=[1,2,3,4];
 if(!rank){
  const low=Math.min(0,...values),high=Math.max(0,...values),step=statsNiceStep(Math.max(high-low,1));
  min=Math.floor(low/step)*step;max=Math.ceil(high/step)*step;if(max===min)max=min+step;
  ticks=[];for(let i=0;i<=Math.round((max-min)/step);i++)ticks.push(Number((min+i*step).toPrecision(12)));
 }
 const x=i=>L+(R-L)*i/Math.max(n,1),y=v=>rank?T+(B-T)*(v-min)/(max-min):B-(B-T)*(v-min)/(max-min);
 const xy=values.map((v,i)=>[x(rank?i+1:i),y(v)]),last=xy[xy.length-1],label=format(values[values.length-1]);
 const yGrid=ticks.map(v=>`<line x1="${L}" y1="${y(v)}" x2="${R}" y2="${y(v)}" stroke="${!rank&&v===0?'#94a3b8':'#dbe3ee'}" stroke-dasharray="4 3"/><text x="${L-6}" y="${y(v)+3.5}" text-anchor="end" fill="#64748b" font-size="10">${esc(rank?v+'位':String(Number(v.toPrecision(8))))}</text>`).join('');
 const xGrid=statsChartXTicks(n).map(v=>`<line x1="${x(v)}" y1="${T}" x2="${x(v)}" y2="${B}" stroke="#e2e8f0" stroke-dasharray="3 4"/><line x1="${x(v)}" y1="${B}" x2="${x(v)}" y2="${B+4}" stroke="#94a3b8"/><text x="${x(v)}" y="${B+16}" text-anchor="middle" font-size="10" fill="#64748b">${v}</text>`).join('');
 const color=rank?'#16834a':'#2563eb';
 return `<div class="stats-chart-title">${esc(title)}</div><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}" class="stats-svg">${yGrid}${xGrid}<path d="M${L} ${T}V${B}H${R}" fill="none" stroke="#94a3b8"/><text x="${(L+R)/2}" y="183" text-anchor="middle" fill="#64748b" font-size="10">半荘数</text><text x="9" y="12" fill="#64748b" font-size="10">${rank?'順位':'pt'}</text><polyline points="${xy.map(p=>p.map(v=>v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${last[0]}" cy="${last[1]}" r="3.5" fill="${color}"/>${statsChartEndLabel(last[0],last[1],label,color,w)}</svg>`;
}
function statsLineChart(values,title,format){
 if(!values.length)return '';
 return statsChartPlot([0,...values],false,title,format);
}
function statsRankChart(games){
 let total=0;const vals=games.map((g,i)=>(total+=g.rank)/(i+1));
 if(!vals.length)return '';
 return statsChartPlot(vals,true,'平均順位の推移（上ほど良い）',v=>v.toFixed(2)+'位');
}
function statsPercent(num,den){return den?(100*num/den).toFixed(1)+'%':'—'}
// Exact tabulated two-sided 95% Student t critical values for df=1..30.
// For larger df, the Cornish-Fisher expansion through df^-3 is accurate
// well beyond the precision used in the UI.
function statsT95(df){
 const table=[0,12.706204736,4.302652730,3.182446305,2.776445105,2.570581836,2.446911851,2.364624252,2.306004135,2.262157163,2.228138852,2.200985160,2.178812830,2.160368656,2.144786688,2.131449546,2.119905299,2.109815578,2.100922040,2.093024054,2.085963447,2.079613845,2.073873068,2.068657610,2.063898562,2.059538553,2.055529439,2.051830516,2.048407142,2.045229642,2.042272456];
 if(!Number.isInteger(df)||df<1)return null;
 if(df<=30)return table[df];
 const z=1.959963984540054;
 return z+(z**3+z)/(4*df)+(5*z**5+16*z**3+3*z)/(96*df**2)+(3*z**7+19*z**5+17*z**3-15*z)/(384*df**3);
}
function statsMeanCI(values){
 const xs=values.filter(Number.isFinite),n=xs.length;
 if(n<2)return null;
 let mean=0,m2=0,k=0;
 for(const x of xs){k++;const d=x-mean;mean+=d/k;m2+=d*(x-mean);}
 const sd=Math.sqrt(Math.max(0,m2/(n-1))),margin=statsT95(n-1)*sd/Math.sqrt(n);
 return {n,mean,sd,lo:mean-margin,hi:mean+margin};
}
const STATS_CI_MIN_MATCHES=30;
function statsConfidencePanel(data){
 const n=data.games.length;
 if(n<STATS_CI_MIN_MATCHES)return `<details class="applied-rules stats-extra"><summary><span>成績の信頼区間（95%）</span><span class="settings-chevron" aria-hidden="true"></span></summary><div class="stats-ci-body"><div class="stats-ci-item"><strong style="font-size:16px">30半荘で解禁</strong><div class="small muted">現在の集計対象：${n} / ${STATS_CI_MIN_MATCHES}半荘</div><div class="stats-bar-track" style="margin:10px 0" role="progressbar" aria-label="信頼区間の解禁まで" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="${STATS_CI_MIN_MATCHES}"><div class="stats-bar-fill" style="width:${100*n/STATS_CI_MIN_MATCHES}%"></div></div><div class="small muted">あと${STATS_CI_MIN_MATCHES-n}半荘で表示できます。</div></div></div></details>`;
 const rank=statsMeanCI(data.games.map(g=>g.rank)),score=statsMeanCI(data.games.map(g=>g.score));
 const block=(label,ci,format)=>`<div class="stats-ci-item"><small>${label}</small>${ci?`<strong>${format(ci.mean)}</strong><div class="stats-ci-range">95%信頼区間：${format(ci.lo)} ～ ${format(ci.hi)}</div><div class="small muted">対象：${ci.n}半荘${ci.sd===0?' ・ 標本分散0':''}</div>`:'<div class="small muted">有効な記録が不足しています。</div>'}</div>`;
 return `<details class="applied-rules stats-extra"><summary><span>成績の信頼区間（95%）</span><span class="settings-chevron" aria-hidden="true"></span></summary><div class="stats-ci-body">${block('平均順位',rank,v=>v.toFixed(3)+'位')}${block('平均獲得pt',score,v=>statsSigned(v,2)+'pt')}${rank?.sd===0||score?.sd===0?'<div class="small muted">標本分散が0の場合、区間が一点になりますが、真の成績が確定したという意味ではありません。</div>':''}<div class="small muted stats-note">各半荘が独立で同程度の条件で行われると仮定したt分布による近似推定です。順位の区間は計算値をそのまま表示します。将来の1半荘の結果を予測する区間ではありません。</div></div></details>`;
}
function statsDetail(data){
 const rate=i=>statsPercent(data.ranks[i],data.count);
 const key=(label,value,note='',cls='')=>`<div class="stats-key"><small>${label}</small><strong class="${cls}">${value}</strong>${note?`<div class="small muted">${note}</div>`:''}</div>`;
 const percent=(label,n,d,unit='局')=>key(label,statsPercent(n,d),n.toLocaleString('ja-JP')+' / '+d.toLocaleString('ja-JP')+unit);
 const signed=(label,n,d,unit,digits)=>key(label,d?statsSigned(n/d,digits)+unit:'—','',d?(n>=0?'positive':'negative'):'');
 const average=(label,total,valid,all)=>key(label,valid?Math.round(total/valid).toLocaleString('ja-JP')+'点':'—','集計対象：'+valid+' / '+all+'回');
 const section=(name,contents,note='')=>`<details class="applied-rules stats-extra"><summary><span>${name}</span><span class="settings-chevron" aria-hidden="true"></span></summary><div class="stats-key-grid">${contents}</div>${note?`<div class="small muted stats-note">${note}</div>`:''}</details>`;
 const rankColors=['#c9a047','#5485c0','#579e87','#ab7c80'];
 return `<div class="stats-key-grid">${key('半荘数',data.count)}${key('平均順位',data.avgRank===null?'—':data.avgRank.toFixed(2))}${key('総ポイント',statsSigned(data.score)+'pt','',data.score>=0?'positive':'negative')}${signed('平均獲得pt',data.score,data.count,'pt',2)}${key('平均最終持ち点',data.avgPoints===null?'—':Math.round(data.avgPoints).toLocaleString('ja-JP')+'点')}${signed('1局あたりの素点収支',data.raw,data.handsCount,'点',0)}</div>
 <div class="stats-detail-heading">順位分布</div><div class="stats-rank-stacked" role="img" aria-label="順位分布">${data.ranks.map((c,i)=>`<div style="width:${data.count?100*c/data.count:0}%;background:${rankColors[i]}" title="${i+1}位 ${rate(i)}">${c&&c/data.count>=.12?rate(i):''}</div>`).join('')}</div><div class="stats-rank-labels">${data.ranks.map((c,i)=>`<div><b>${i+1}位</b><span>${c}回</span><span>${rate(i)}</span></div>`).join('')}</div>
 <div class="stats-detail-heading">基本成績</div><div class="small muted" style="margin-bottom:8px">総局数：${data.handsCount.toLocaleString('ja-JP')}局</div><div class="stats-key-grid">${percent('和了率',data.wins,data.handsCount)}${percent('放銃率',data.dealin,data.handsCount)}${percent('立直率',data.riichi,data.handsCount)}${percent('聴牌率',data.tenpai,data.handsCount)}${average('平均和了打点',data.winningPoints,data.scoredWins,data.wins)}${average('平均放銃打点',data.dealinPoints,data.scoredDealin,data.dealin)}<div style="grid-column:1/-1">${percent('流局時聴牌率',data.drawTenpai,data.drawCount)}</div></div>
 <div class="small muted stats-note">平均和了・放銃打点は本場・供託・立直棒を除きます。ダブロン等の放銃は1局1回として全和了者への支払いを合算します。素点収支は終了時の持ち点と開始点の差（ウマ・オカ、終了時の供託精算を除く）です。聴牌率は和了・立直・流局時聴牌の記録に基づきます。</div>
 ${section('立直時の成績',percent('立直時和了率',data.riichiWins,data.riichiKnown)+percent('立直時放銃率',data.riichiDealin,data.riichiKnown),data.riichiKnown<data.riichi?'結果を確認できる立直局のみ集計。':'立直した局を分母とします。途中流局も含みます。')}
 ${section('親番・子番の成績',percent('親番和了率',data.dealerWins,data.dealerHands)+percent('子番和了率',data.childWins,data.childHands),data.dealerHands+data.childHands<data.handsCount?'親番・結果を確認できる局のみ集計。':'親番・子番それぞれの局数を分母とします。')}
 ${section('順位の詳細',percent('連対率',data.ranks[0]+data.ranks[1],data.count,'半荘')+percent('ラス回避率',data.ranks[0]+data.ranks[1]+data.ranks[2],data.count,'半荘')+percent('飛び率',data.bust,data.count,'半荘'),'飛び率は終了時の持ち点が0点未満だった対局の割合です。')}
 ${statsConfidencePanel(data)}`;
}

(function comparisonModule(){
 const STORE=document.body.hasAttribute('data-guest')?'mahjongV3GuestStatsCompareSettings_v1':'mahjongV3StatsCompareSettings_v1';
 const DEFAULT={view:'list',ids:['',''],scope:'all',tab:'basic',point:'avg',start:'20',custom:20,zoom:'auto',pair:''};
 let state={...DEFAULT};
 try{
  const loaded=JSON.parse(localStorage.getItem(STORE)||'null');
  if(loaded&&typeof loaded==='object'){
   state={...DEFAULT,...loaded};
   state.ids=Array.isArray(loaded.ids)?loaded.ids.filter(x=>typeof x==='string').slice(0,4):['',''];
   while(state.ids.length<2)state.ids.push('');
  }
 }catch(e){}
 const colors=['#2563eb','#dd8b29','#148c78','#9660b9'];
 const rankColors=['#c9a047','#5485c0','#579e87','#ab7c80'];
 const safe=s=>esc(String(s??''));
 const number=(x,d=1)=>(Number.isFinite(x)?Number(x).toFixed(d):'—');
 const signed=(x,d=1)=>Number.isFinite(x)?(x>0?'+':'')+number(x,d):'—';
 const pct=(a,b)=>b?number(100*a/b,1)+'%':'—';
 const save=()=>{try{localStorage.setItem(STORE,JSON.stringify(state))}catch(e){}};
 const playerPool=()=>{
  const used=new Set(statsValidRecords().flatMap(m=>Array.isArray(m.playerIds)?m.playerIds:[]));
  return db.playerRegistry.filter(p=>!p.deleted||used.has(p.id)).slice().sort((a,b)=>a.name.localeCompare(b.name,'ja'));
 };
 const chosen=()=>state.ids.filter(Boolean);
 const nValue=()=>Math.max(1,Number(statsApplied?.n)||30);
 const matchScope=()=>{
  const all=statsFilteredMatches(),n=nValue(),ids=chosen();
  if(state.scope==='shared'){
   let shared=all.filter(m=>Array.isArray(m.playerIds)&&ids.every(id=>m.playerIds.includes(id)));
   if(statsApplied.mode!=='all')shared=shared.slice(-n);
   return {all,base:shared,shared,limitText:statsApplied.mode==='all'?'期間内すべて':'共通の直近'+n+'半荘'};
  }
  const base=statsApplied.mode==='global'?all.slice(-n):all;
  return {all,base,shared:null,limitText:statsApplied.mode==='individual'?'各人の直近'+n+'半荘':statsApplied.mode==='global'?'全体の直近'+n+'半荘':'期間内すべて'};
 };
 const model=()=>{
  const ids=chosen(),pool=playerPool(),scope=matchScope();
  return {ids,pool,scope,rows:ids.map(id=>{
   const player=pool.find(p=>p.id===id);
   const matches=state.scope==='shared'?scope.base:statsFilterForPlayer(scope.base,id,statsApplied.mode,nValue());
   return player?{...statsAggregate(matches,player),matches}:null;
  }).filter(Boolean)};
 };
 const field=(label,content)=>'<div class="field"><label>'+label+'</label>'+content+'</div>';
 const toggle=(key,choices)=>{
  return '<div class="compare-mode">'+choices.map(([v,label])=>'<button type="button" data-cmp-key="'+safe(key)+'" data-cmp-value="'+safe(v)+'" class="'+(state[key]===v?'active':'')+'">'+safe(label)+'</button>').join('')+'</div>';
 };
 const statsRows=[
  ['basic',[['半荘数',r=>r.count],['総pt',r=>r.score,'max',1],['平均pt',r=>r.count?r.score/r.count:null,'max',2],['平均順位',r=>r.avgRank,'min',2],['平均最終点',r=>r.avgPoints,null,0],['局素点収支',r=>r.handsCount?r.raw/r.handsCount:null,null,0]]],
  ['rank',[['1位率',r=>r.count?100*r.ranks[0]/r.count:null,'max',1,'%'],['2位率',r=>r.count?100*r.ranks[1]/r.count:null,null,1,'%'],['3位率',r=>r.count?100*r.ranks[2]/r.count:null,null,1,'%'],['4位率',r=>r.count?100*r.ranks[3]/r.count:null,'min',1,'%'],['連対率',r=>r.count?100*(r.ranks[0]+r.ranks[1])/r.count:null,'max',1,'%'],['ラス回避',r=>r.count?100*(r.count-r.ranks[3])/r.count:null,'max',1,'%'],['飛び率',r=>r.count?100*r.bust/r.count:null,'min',1,'%']]],
  ['hands',[['和了率',r=>r.handsCount?100*r.wins/r.handsCount:null,null,1,'%'],['放銃率',r=>r.handsCount?100*r.dealin/r.handsCount:null,null,1,'%'],['立直率',r=>r.handsCount?100*r.riichi/r.handsCount:null,null,1,'%'],['聴牌率',r=>r.handsCount?100*r.tenpai/r.handsCount:null,null,1,'%'],['平均和了点',r=>r.scoredWins?r.winningPoints/r.scoredWins:null,null,0],['平均放銃点',r=>r.scoredDealin?r.dealinPoints/r.scoredDealin:null,null,0]]],
  ['detail',[['立直和了率',r=>r.riichiKnown?100*r.riichiWins/r.riichiKnown:null,null,1,'%'],['立直放銃率',r=>r.riichiKnown?100*r.riichiDealin/r.riichiKnown:null,null,1,'%'],['親番和了率',r=>r.dealerHands?100*r.dealerWins/r.dealerHands:null,null,1,'%'],['子番和了率',r=>r.childHands?100*r.childWins/r.childHands:null,null,1,'%'],['流局聴牌率',r=>r.drawCount?100*r.drawTenpai/r.drawCount:null,null,1,'%']]]
 ];
 const comparisonTable=rows=>{
  const metrics=statsRows.find(x=>x[0]===state.tab)?.[1]||statsRows[0][1];
  return '<div class="compare-tabs">'+[['basic','基本'],['rank','順位'],['hands','局別'],['detail','詳細']].map(([v,l])=>'<button type="button" data-cmp-key="tab" data-cmp-value="'+v+'" class="'+(state.tab===v?'active':'')+'">'+l+'</button>').join('')+'</div><table class="compare-mini-table"><thead><tr><th>指標</th>'+rows.map(r=>'<th title="'+safe(r.name)+'">'+safe(r.name)+'</th>').join('')+'</tr></thead><tbody>'+metrics.map(([label,fn,best,dec=1,suffix=''])=>{
   const values=rows.map(fn),valid=values.filter(Number.isFinite),bestVal=best&&valid.length?(best==='min'?Math.min(...valid):Math.max(...valid)):null;
   return '<tr><td>'+safe(label)+'</td>'+values.map(v=>'<td>'+(Number.isFinite(v)?(bestVal!==null&&Math.abs(v-bestVal)<1e-9?'<strong>':'')+(best==='max'&&label.includes('pt')?signed(v,dec):number(v,dec))+suffix+(bestVal!==null&&Math.abs(v-bestVal)<1e-9?'</strong>':''):'—')+'</td>').join('')+'</tr>';
  }).join('')+'</tbody></table><p class="compare-caption">太字は選択者内の相対比較です。半荘数が異なる場合、総ptだけで優劣を判断しないでください。</p>';
 };
 const distribution=rows=>'<div class="compare-section"><h3>① 順位分布</h3>'+rows.map(r=>'<div style="margin:10px 0"><div class="compare-actions"><b style="font-size:12px">'+safe(r.name)+'</b><small class="muted">'+r.count+'半荘</small></div><div class="compare-stack">'+r.ranks.map((count,i)=>'<span title="'+(i+1)+'位 '+pct(count,r.count)+'" style="width:'+(r.count?100*count/r.count:0)+'%;background:'+rankColors[i]+'">'+(r.count&&count/r.count>=.13?pct(count,r.count):'')+'</span>').join('')+'</div></div>').join('')+'<div class="compare-stack-labels">'+rankColors.map((color,i)=>'<span><span style="color:'+color+'">■</span> '+(i+1)+'位</span>').join('')+'</div></div>';
 const nice=(range)=>{const pow=Math.pow(10,Math.floor(Math.log10(Math.max(range,1e-9)/4)));const v=range/4/pow;return (v<=1?1:v<=2?2:v<=5?5:10)*pow};
 const chart=(lines,{rank=false,start=1,unit='',minWidth=0.2,zero=false}={})=>{
  const maxN=Math.max(1,...lines.map(x=>x.values.length)),startN=Math.max(1,Math.min(start,maxN));
  const values=lines.flatMap(l=>l.values.slice(startN-1).filter(Number.isFinite));
  if(!values.length)return '<div class="empty">表示できる対局データがありません。</div>';
  let lo=Math.min(...values),hi=Math.max(...values);
  if(rank){
   if(state.zoom==='full'){lo=1;hi=4;}
   else{const mid=(lo+hi)/2,span=Math.max(minWidth,hi-lo+0.08);lo=Math.max(1,mid-span/2);hi=Math.min(4,Math.max(lo+0.2,mid+span/2));lo=Math.max(1,Math.min(lo,hi-0.2));}
  }else{
   if(zero){lo=Math.min(0,lo);hi=Math.max(0,hi);}
   const step=nice(Math.max(1,hi-lo));lo=Math.floor(lo/step)*step;hi=Math.ceil(hi/step)*step;if(lo===hi)hi=lo+step;
  }
  const W=350,H=225,L=52,R=336,T=15,B=184;
  const X=n=>L+(n-startN)*(R-L)/Math.max(1,maxN-startN);
  const Y=v=>rank?T+(v-lo)*(B-T)/(hi-lo):B-(v-lo)*(B-T)/(hi-lo);
  const yt=Array.from({length:5},(_,i)=>lo+(hi-lo)*i/4);
  const xt=[startN,...Array.from({length:4},(_,i)=>Math.round(startN+(maxN-startN)*(i+1)/4))].filter((n,i,a)=>a.indexOf(n)===i);
  let svg='<svg class="compare-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="推移グラフ">';
  for(const v of yt)svg+='<line x1="'+L+'" x2="'+R+'" y1="'+Y(v)+'" y2="'+Y(v)+'" stroke="#e5e7eb" stroke-dasharray="3 4"/><text x="'+(L-5)+'" y="'+(Y(v)+3)+'" text-anchor="end" font-size="10" fill="#64748b">'+(rank?v.toFixed(2):Number(v.toFixed(5)))+'</text>';
  for(const n of xt)svg+='<line x1="'+X(n)+'" x2="'+X(n)+'" y1="'+T+'" y2="'+B+'" stroke="#eef0f5"/><text x="'+X(n)+'" y="'+(B+16)+'" text-anchor="middle" font-size="10" fill="#64748b">'+n+'</text>';
  svg+='<line x1="'+L+'" x2="'+L+'" y1="'+T+'" y2="'+B+'" stroke="#94a3b8"/><line x1="'+L+'" x2="'+R+'" y1="'+B+'" y2="'+B+'" stroke="#94a3b8"/>';
  lines.forEach((l,i)=>{
   const pts=l.values.map((v,j)=>({n:j+1,v})).filter(p=>p.n>=startN&&Number.isFinite(p.v));
   if(!pts.length)return;
   svg+='<polyline fill="none" stroke="'+colors[i]+'" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="'+pts.map(p=>X(p.n).toFixed(2)+','+Y(p.v).toFixed(2)).join(' ')+'"/>';
   const last=pts[pts.length-1];svg+='<circle cx="'+X(last.n)+'" cy="'+Y(last.v)+'" r="3" fill="'+colors[i]+'"><title>'+safe(l.label)+'：'+number(last.v,rank?3:2)+unit+'</title></circle>';
  });
  svg+='<text x="'+(L+R)/2+'" y="'+(H-3)+'" font-size="11" text-anchor="middle" fill="#64748b">半荘数</text></svg>';
  return svg+'<div class="compare-stack-labels">'+lines.map((l,i)=>'<span><span style="color:'+colors[i]+'">●</span> '+safe(l.label)+'：'+number(l.values[l.values.length-1],rank?2:2)+unit+'</span>').join('')+'</div>';
 };
 const series=(r,kind)=>{
  let rankSum=0,pointSum=0;
  return r.games.map((g,i)=>{
   if(kind==='rank'){rankSum+=g.rank;return rankSum/(i+1);}
   pointSum+=g.score;return kind==='total'?pointSum:pointSum/(i+1);
  });
 };
 const visualCharts=rows=>{
  const pointLines=rows.map(r=>({label:r.name,values:series(r,state.point==='total'?'total':'avg')}));
  const rankLines=rows.map(r=>({label:r.name,values:series(r,'rank')}));
  const minN=Math.min(...rows.map(r=>r.count)),raw=state.start==='custom'?Number(state.custom):state.start==='20'?20:1;
  const start=Number.isSafeInteger(raw)&&raw>=1?raw:1;
  const actualStart=Math.max(1,Math.min(start,Math.max(1,minN-1)));
  return '<div class="compare-section"><h3>② ポイント推移</h3>'+toggle('point',[['avg','平均獲得pt'],['total','総ポイント']])+chart(pointLines,{zero:true,unit:'pt'})+'<p class="compare-caption">各半荘終了時点の'+(state.point==='avg'?'累積平均':'累積総ポイント')+'です。データがない時点へ線を延長しません。</p></div>'+
   '<div class="compare-section"><h3>③ 平均順位推移</h3><div class="compare-mode" style="grid-template-columns:repeat(3,minmax(0,1fr))">'+[['first','最初から'],['20','20半荘目'],['custom','任意指定']].map(([v,l])=>'<button type="button" data-cmp-key="start" data-cmp-value="'+v+'" class="'+(state.start===v?'active':'')+'">'+l+'</button>').join('')+'</div>'+
   (state.start==='custom'?'<div class="compare-input"><input type="number" min="1" step="1" id="compareCustomStart" value="'+safe(state.custom)+'"><span class="small muted">半荘目から表示</span></div>':'')+
   toggle('zoom',[['auto','縦軸を自動拡大'],['full','1〜4位を表示']])+
   chart(rankLines,{rank:true,start:actualStart,unit:'位'})+
   '<p class="compare-caption">横軸は表示開始の'+actualStart+'半荘目から。平均順位は1半荘目から累積して計算し、数値は表示時のみ丸めています。縦軸は低いほど上です。対象が少ない場合は開始位置を自動補正します。</p></div>';
 };
 const ciBar=(rows,type)=>{
  const all=rows.filter(r=>r.count>=STATS_CI_MIN_MATCHES).map(r=>{
   const ci=statsMeanCI(r.games.map(g=>type==='rank'?g.rank:g.score));
   return {name:r.name,ci};
  }).filter(r=>r.ci);
  if(!all.length)return '<p class="compare-caption">30半荘以上の対象者がいません。</p>';
  let lo=Math.min(...all.map(r=>r.ci.lo)),hi=Math.max(...all.map(r=>r.ci.hi));
  const mid=(lo+hi)/2,span=Math.max(type==='rank'?0.2:1,hi-lo)*1.12;lo=mid-span/2;hi=mid+span/2;
  const W=345,H=all.length*32+45,L=72,R=330,X=x=>L+(x-lo)*(R-L)/(hi-lo);
  let svg='<svg class="compare-chart" viewBox="0 0 '+W+' '+H+'" aria-label="95%信頼区間">';
  all.forEach((r,i)=>{
   const y=18+i*32,ci=r.ci,color=colors[rows.findIndex(row=>row.name===r.name)%4];
   svg+='<text x="2" y="'+(y+4)+'" font-size="11" fill="#475569">'+safe(r.name)+'</text><line x1="'+X(ci.lo)+'" y1="'+y+'" x2="'+X(ci.hi)+'" y2="'+y+'" stroke="'+color+'" stroke-width="3"/><circle cx="'+X(ci.mean)+'" cy="'+y+'" r="4" fill="'+color+'"/>';
  });
  svg+='<text x="'+L+'" y="'+(H-8)+'" font-size="10" fill="#64748b">'+number(lo,2)+'</text><text x="'+R+'" y="'+(H-8)+'" text-anchor="end" font-size="10" fill="#64748b">'+number(hi,2)+'</text></svg>';
  return svg+'<table class="compare-mini-table compare-ci-table"><thead><tr><th>プレイヤー</th><th>平均</th><th colspan="2">95%信頼区間</th></tr></thead><tbody>'+rows.map(r=>{
   const ci=r.count>=STATS_CI_MIN_MATCHES?statsMeanCI(r.games.map(g=>type==='rank'?g.rank:g.score)):null;
   return '<tr><td>'+safe(r.name)+'</td><td>'+ (ci?number(ci.mean,type==='rank'?3:2):'—')+'</td><td colspan="2">'+(ci?number(ci.lo,type==='rank'?3:2)+'〜'+number(ci.hi,type==='rank'?3:2):r.count+'/30半荘')+'</td></tr>';
  }).join('')+'</tbody></table>';
 };
 const pairCI=(arr,label)=>{
  if(arr.length<STATS_CI_MIN_MATCHES)return '<p class="compare-caption">'+arr.length+'/30半荘：信頼区間は30半荘以上で表示します。</p>';
  const ci=statsMeanCI(arr);if(!ci)return '';
  const lo=Math.min(0,ci.lo),hi=Math.max(0,ci.hi),span=Math.max(0.1,hi-lo)*1.2,middle=(lo+hi)/2,min=middle-span/2,max=middle+span/2;
  const X=x=>45+(x-min)*265/(max-min);
  return '<p class="compare-caption">'+safe(label)+'：'+signed(ci.mean,2)+' ／ 95%信頼区間：'+signed(ci.lo,2)+' 〜 '+signed(ci.hi,2)+'</p><svg viewBox="0 0 340 67" class="compare-chart" aria-label="'+safe(label)+'の信頼区間"><line x1="'+X(0)+'" y1="7" x2="'+X(0)+'" y2="44" stroke="#94a3b8" stroke-dasharray="4 3"/><line x1="'+X(ci.lo)+'" x2="'+X(ci.hi)+'" y1="26" y2="26" stroke="#2563eb" stroke-width="4"/><circle cx="'+X(ci.mean)+'" cy="26" r="5" fill="#2563eb"/><text x="45" y="60" fill="#64748b" font-size="10">'+number(min,2)+'</text><text x="310" y="60" text-anchor="end" fill="#64748b" font-size="10">'+number(max,2)+'</text></svg>';
 };
 const sharedPanel=(rows,scope)=>{
  if(state.scope!=='shared')return '';
  if(rows.length<2)return '';
  const pairs=rows.flatMap((r,i)=>rows.slice(i+1).map(o=>[r,o]));
  const selected=pairs.find(([a,b])=>a.id+'|'+b.id===state.pair)||pairs[0],a=selected[0],b=selected[1];
  const rankDiff=a.games.map((g,i)=>g.rank-b.games[i].rank);
  const ptDiff=a.games.map((g,i)=>g.score-b.games[i].score);
  const n=rankDiff.length,rankMean=n?rankDiff.reduce((x,y)=>x+y,0)/n:0,ptMean=n?ptDiff.reduce((x,y)=>x+y,0)/n:0;
  const wins=rankDiff.filter(x=>x<0).length;
  return '<div class="compare-section"><h3>⑤ 同卓プレイヤー間の直接比較</h3>'+field('組み合わせ','<select id="comparePair">'+pairs.map(([r,o])=>'<option value="'+safe(r.id+'|'+o.id)+'" '+(r.id===a.id&&o.id===b.id?'selected':'')+'>'+safe(r.name+' vs '+o.name)+'</option>').join('')+'</select>')+
   '<div class="compare-small-grid"><div class="compare-stat-box"><small>平均順位差（先−後）</small><strong>'+signed(n?rankMean:null,2)+'位</strong></div><div class="compare-stat-box"><small>平均獲得pt差（先−後）</small><strong>'+signed(n?ptMean:null,2)+'pt</strong></div></div>'+
   '<div class="compare-stat-box" style="margin-top:8px"><small>'+safe(a.name)+'が'+safe(b.name)+'より上位だった割合</small><strong>'+(n?pct(wins,n):'—')+'</strong><div class="compare-stack"><span style="width:'+(n?100*wins/n:0)+'%;background:#2563eb"></span><span style="flex:1;background:#dd8b29"></span></div><p class="compare-caption">'+wins+' / '+n+'半荘（残り'+(n-wins)+'半荘は'+safe(b.name)+'が上位）</p></div>'+
   '<div style="margin-top:12px"><strong style="font-size:12px">差の95%信頼区間</strong>'+pairCI(rankDiff,'順位差（先−後）')+pairCI(ptDiff,'ポイント差（先−後）')+'</div><p class="compare-caption">対象は選択された全員が同卓した同じ'+n+'半荘です。複数組の区間を同時に検定した場合の補正は行っていません。結果は相性や将来の勝率を直接示すものではありません。</p></div>';
 };
 const selectHtml=(pool,id,index)=>{
  const selected=new Set(chosen());
  return '<select data-cmp-select="'+index+'" aria-label="プレイヤー'+(index+1)+'"><option value="">未選択</option>'+pool.filter(p=>p.id===id||!selected.has(p.id)).map(p=>'<option value="'+safe(p.id)+'" '+(id===p.id?'selected':'')+'>'+safe(p.name)+(p.deleted?'（削除済み）':'')+'</option>').join('')+'</select>';
 };
 function render(){
  const list=document.getElementById('statsListArea'),root=document.getElementById('statsCompareRoot'),output=document.getElementById('statsCompareContent');
  if(!list||!root||!output||!statsApplied)return;
  const comp=state.view==='compare';
  list.classList.toggle('hidden',comp);root.classList.toggle('hidden',!comp);
  document.getElementById('statsViewList').classList.toggle('stats-view-on',!comp);
  document.getElementById('statsViewCompare').classList.toggle('stats-view-on',comp);
  if(!comp)return;
  const pool=playerPool(),allowed=new Set(pool.map(p=>p.id));
  state.ids=state.ids.map(id=>allowed.has(id)?id:'');
  const m=model(),rows=m.rows,ids=chosen(),ready=ids.length>=2;
  output.innerHTML='<div class="compare-actions"><strong style="font-size:13px">比較するプレイヤー（'+ids.length+'/4人）</strong>'+(state.ids.length>2?'<button type="button" class="btn ghost" id="compareRemove">最後の枠を削除</button>':'')+'</div>'+
   '<div class="compare-controls">'+state.ids.map((id,i)=>field('プレイヤー'+(i+1),selectHtml(pool,id,i))).join('')+'</div>'+
   (state.ids.length<4?'<button type="button" class="btn secondary full" id="compareAdd" '+(!ready?'disabled':'')+'>＋ 比較するプレイヤーを追加</button>':'')+
   toggle('scope',[['all','全対局'],['shared','同卓半荘']])+
   (!ready?'<div class="empty">比較するプレイヤーを2人以上選択してください。</div>':
    '<div class="compare-stat-box"><small>現在の集計条件（既存の「条件を反映」に連動）</small><div class="small">'+safe((statsApplied.period==='all'?'全期間':statsApplied.period==='30days'?'直近30日':statsApplied.period==='year'?'今年':'期間指定')+' ／ '+(statsApplied.gameType==='east'?'東風戦':statsApplied.gameType==='hanchan'?'半荘戦':'対局形式：すべて')+' ／ '+m.scope.limitText+' ／ '+(state.scope==='shared'?'同卓半荘':'全対局'))+'</div><div class="small muted">'+(state.scope==='shared'?'共通'+m.scope.base.length+'半荘':'対象：'+rows.map(r=>safe(r.name)+' '+r.count+'半荘').join(' ／ '))+'</div></div>'+
    (rows.every(r=>r.count===0)?'<div class="empty">条件に一致する完了済みの半荘がありません。</div>':
     '<div class="compare-section"><h3>成績比較表</h3>'+comparisonTable(rows)+'</div>'+distribution(rows)+visualCharts(rows)+
     '<div class="compare-section"><details id="compareCI"><summary>④ 95%信頼区間（数値表＋区間グラフ）</summary><h3>平均順位</h3>'+ciBar(rows,'rank')+'<h3 style="margin-top:14px">平均獲得pt</h3>'+ciBar(rows,'score')+'<p class="compare-caption">各人の区間はt分布による近似推定です。区間の重なりだけで実力差は判定できません。</p></details></div>'+sharedPanel(rows,m.scope)))+
   '<p class="compare-caption">表示設定はこの端末にのみ保存され、クラウド同期されません。半荘の記録は変更しません。</p>';
 }
 const root=document.getElementById('statsCompareRoot');
 root?.addEventListener('click',e=>{
  const btn=e.target.closest('button');if(!btn)return;
  const key=btn.dataset.cmpKey,value=btn.dataset.cmpValue;
  const details=document.getElementById('compareCI'),wasOpen=details?.open;
  if(key&&['scope','tab','point','start','zoom'].includes(key)){state[key]=value;save();render();if(wasOpen&&document.getElementById('compareCI'))document.getElementById('compareCI').open=true;return;}
  if(btn.id==='compareAdd'&&state.ids.length<4&&chosen().length>=2){state.ids.push('');save();render();}
  if(btn.id==='compareRemove'&&state.ids.length>2){state.ids.pop();save();render();}
 });
 root?.addEventListener('change',e=>{
  const t=e.target,ciOpen=document.getElementById('compareCI')?.open;
  if(t.matches('[data-cmp-select]')){
   const i=Number(t.dataset.cmpSelect);
   if(!t.value||!state.ids.includes(t.value)||state.ids[i]===t.value)state.ids[i]=t.value;
  }else if(t.id==='comparePair')state.pair=t.value;
  else if(t.id==='compareCustomStart'){
   const n=Number(t.value);if(Number.isSafeInteger(n)&&n>=1)state.custom=n;else{t.setCustomValidity('1以上の整数を指定してください');t.reportValidity();return;}
  }else return;
  save();render();if(ciOpen&&document.getElementById('compareCI'))document.getElementById('compareCI').open=true;
 });
 window.statsCompareSetView=function(view){state.view=view==='compare'?'compare':'list';save();render()};
 window.statsCompareRender=render;
})();
function renderStats(){
 renderStatsMembers();
 if(!statsApplied)statsApplied=statsReadFilters();
 const select=document.getElementById('statsPlayer'),current=select.value;
 const players=activePlayerRecords().slice().sort((a,b)=>a.name.localeCompare(b.name,'ja'));
 select.innerHTML='<option value="">全員</option>'+players.map(p=>`<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
 select.value=players.some(p=>p.id===current)?current:'';
 const selected=players.some(p=>p.id===statsApplied.player)?statsApplied.player:'',mode=statsApplied.mode;
 const nInput=Number(statsApplied.n),n=Number.isSafeInteger(nInput)&&nInput>0?Math.min(nInput,100000):30;
 const all=statsFilteredMatches(),globalMatches=mode==='global'?all.slice(-n):all;
 const targetPlayers=selected?players.filter(p=>p.id===selected):players;
 let rows=targetPlayers.map(p=>statsAggregate(statsFilterForPlayer(globalMatches,p.id,mode,n),p)).filter(x=>x.count>0);
 const sort=statsApplied.sort;
 rows.sort((a,b)=>sort==='average'?a.avgRank-b.avgRank||b.count-a.count:sort==='matches'?b.count-a.count||b.score-a.score:sort==='name'?a.name.localeCompare(b.name,'ja'):b.score-a.score||a.avgRank-b.avgRank);
 const period=statsApplied.period;
 const extraScope=[statsApplied.gameType==='east'?'東風戦':statsApplied.gameType==='hanchan'?'半荘戦':'',(statsApplied.members||[]).length?'同卓：'+statsApplied.members.map(id=>db.playerRegistry.find(p=>p.id===id)?.name||'不明').join('・'):''].filter(Boolean).join(' / ');
 document.getElementById('statsScope').textContent=`対象：${globalMatches.length}半荘${mode==='individual'?'（各プレイヤー直近'+n+'半荘）':mode==='global'?'（全体の直近'+n+'半荘）':''}${extraScope?' / '+extraScope:''}`;
 const table=document.getElementById('statsTable');
 if(!rows.length){table.innerHTML='<div class="empty">条件に一致する完了済みの対局はありません。</div>';document.getElementById('statsDetails').classList.add('hidden');window.statsCompareRender?.();return}
 table.innerHTML=`<div class="stats-table-scroll"><table class="table stats-main-table"><thead><tr><th>プレイヤー</th><th>半荘</th><th>最終pt</th><th>平均順位</th><th>素点収支</th></tr></thead><tbody>${rows.map(r=>`<tr><td><button class="stats-player-button" data-player-id="${esc(r.id)}" onclick="selectStatsPlayer(this.dataset.playerId)">${esc(r.name)}</button></td><td>${r.count}</td><td class="${r.score>=0?'positive':'negative'}">${statsSigned(r.score)}</td><td>${r.avgRank.toFixed(2)}</td><td>${statsSigned(r.raw,0)}</td></tr>`).join('')}</tbody></table></div>`;
 const details=document.getElementById('statsDetails');
 const data=selected?rows.find(r=>r.id===selected):null;
 details.classList.toggle('hidden',!data);
 if(data){
  document.getElementById('statsDetailsTitle').textContent=data.name+'の成績（タップで全体へ）';
  document.getElementById('statsDetailNumbers').innerHTML=statsDetail(data);
  let cumulative=0;const cum=data.games.map(g=>(cumulative+=g.score));
  document.getElementById('statsCharts').innerHTML=statsLineChart(cum,'累積ポイントの推移',v=>statsSigned(v)) +statsRankChart(data.games);
 }
 window.statsCompareRender?.();
}
function selectStatsPlayer(name){const next=(statsApplied&&statsApplied.player===name)?'':name;statsApplied={...statsApplied,player:next};document.getElementById('statsPlayer').value=next;document.getElementById('statsFilterNotice').textContent='';renderStats();if(next)document.getElementById('statsDetails').scrollIntoView({block:'start',behavior:'smooth'});else document.getElementById('statsTable').scrollIntoView({block:'start',behavior:'smooth'})}

