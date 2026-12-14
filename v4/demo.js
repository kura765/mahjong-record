if(!Element.prototype.replaceChildren)Element.prototype.replaceChildren=function(){this.textContent=""}
// Local training environment. No external accounts, credentials or network.
const prefix='v4-simulation-6:'
let device='スマホ'
const readDemo=(k,fallback)=>JSON.parse(localStorage.getItem(prefix+k)||'null')??fallback
const saveDemo=(k,v)=>localStorage.setItem(prefix+k,JSON.stringify(v))
const demoRoom='00000000-0000-4000-8000-000000000061'
const deviceIds={'スマホ':'00000000-0000-4000-8000-000000000062','PC':'00000000-0000-4000-8000-000000000063'}
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'00000000-0000-4000-8000-'+Array.from(crypto.getRandomValues(new Uint8Array(6)),n=>n.toString(16).padStart(2,'0')).join('')
const newDemo=(email,players=[])=>{
 const uid=uuid()
 saveDemo(uid,{meta:{version:1,payload:{players,playerRegistry:players.map(name=>({name,id:uuid(),deleted:false})),rules:null,ruleFormats:[],selectedRuleFormat:null,excludedStatsMatches:{}}},rows:[]})
 return {uid,email,id:uid}
}
function demoClient(id){
 const user=()=>readDemo('slots',[]).find(s=>s.id===id)
 return {
 auth:{getUser:async()=>({data:{user:user()?{id,email:user().email}:null}}),signOut:async()=>({}),onAuthStateChange(){}},
 from(table){
  const state=readDemo(id,null)
  return {select(){return this},eq(k,v){if(table==='mahjong_v3_rooms'&&k==='owner_id')return {data:[{id:demoRoom,owner_id:id}]};if(v!==demoRoom)throw Error();return this},
   maybeSingle(){return {data:table==='mahjong_v3_rooms'?{owner_id:id}:state.meta}},
   order(){return this},range(a,b){return {data:state.rows.slice(a,b+1),count:state.rows.length}}}
 },
 async rpc(name,p){
  if(!user()||p.p_room_id!==demoRoom)throw Error()
  const state=readDemo(id,null)
  if(name==='mahjong_v3_append_players'){
   if(p.p_expected_version!==state.meta.version)throw Error()
   state.meta={version:state.meta.version+1,payload:p.p_new_meta}
  }else{
   const row=state.rows.find(r=>r.match_key===(p.p_old_key||p.p_match_key))
   if((row?.version??null)!==p.p_expected_version)throw Error()
   const next={match_key:p.p_new_key||p.p_match_key,payload:p.p_payload,version:(row?.version||0)+1}
   if(row)Object.assign(row,next)
   else state.rows.push(next)
  }
  saveDemo(id,state)
  return {}
 }}
}
function startDemo(){
 const initial=readDemo('slots',null)
 if(initial===null)saveDemo('slots',[newDemo('週末の卓',['あおい','りく','みなと','ゆう']),newDemo('平日の卓',['さくら','かえで','つばき','ひなた'])])
 choose('試したいアカウントを選択してください。')
 form.onsubmit=e=>{
  e.preventDefault()
  const name=form.elements[0].value.trim()
  if(!name||slots().some(s=>s.email===name)){status.textContent='別の表示名を入力してください。';return}
  const slot=newDemo(name)
  saveDemo('slots',[...slots(),slot])
  login(slot)
 }
 $('#device').onclick=()=>{
  const prior=active
  device=device==='スマホ'?'PC':'スマホ'
  $('#device').textContent=device+'役 ⇄'
  if(prior)login({email:prior.email,id:prior.id,uid:prior.uid})
 }
 $('#accounts').onclick=()=>choose()
 $('#network').onclick=()=>{
  simulateOffline=!simulateOffline
  $('#network').textContent=simulateOffline?'通信停止中':'通信中'
  window.dispatchEvent(new Event(simulateOffline?'offline':'online'))
 }
}
let simulateOffline=false
