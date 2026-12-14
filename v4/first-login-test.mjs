import './first-login-build.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
const html=readFileSync('mahjong-v4-T6.html','utf8')
const source=html.split('<script>(function(){')[1].split('})();</script>')[0]
new Script('(function(){'+source+'})()')
const prepare=new Function(source.slice(0,source.indexOf('const game='))+
 'class TrialError extends Error {}\n'+readFileSync('v4/first-login.js','utf8')+';return prepareTrialSpace')()
function fixture(){
 const uid='demo'
 const room='20000000-0000-4000-8000-000000000001'
 const state={rooms:[],rows:[],entries:[],writes:[],live:true}
 const cache=new Map()
 const get=async(path,body)=>{
  if(body)state.writes.push(path)
  if(path.endsWith('create_room')){
   state.rooms.push({title:body.p_title,id:room,owner_id:uid})
   if(state.lost)throw Error('offline')
   if(state.switch)state.live=false
   return {data:room}
  }
  if(path.endsWith('import_matches')){
   assert.equal(body.p_room_id,room)
   assert.deepEqual(body.p_items,[])
   state.entries=[{payload:body.p_meta}]
   if(state.lostMeta)throw Error('offline')
   return {data:{}}
  }
  return {data:path.includes('_rooms?')?state.rooms:path.includes('backup_meta')?state.entries:state.rows}
 }
 const run=()=>prepare({get,uid,current:()=>state.live,cache:{getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)}})
 return {state,cache,room,run}
}
for(const failure of ['lost','lostMeta','none']){
 const {run,state,cache,room}=fixture()
 if(failure!=='none'){
  state[failure]=true
  await assert.rejects(run(),/offline/)
  state[failure]=false
 }
 assert.equal(await run(),room)
 state.entries[0].payload.players.push('A')
 cache.clear()
 assert.equal(await run(),room)
 assert.deepEqual(state.entries[0].payload.players,['A'])
 assert.equal(state.writes.length,2)
 state.rooms=[]
 await assert.rejects(run(),/前回/)
 assert.equal(state.writes.length,2)
}
for(const flag of ['switch','wrongOwner','otherMeta','records','production']){
 const {state,run}=fixture()
 state.switch=true
 await assert.rejects(run(),/切り替わり/)
 state.live=true
 if(flag==='wrongOwner')state.rooms[0].owner_id='other'
 if(flag==='production')state.rooms[0].id='06fc2370-dc48-4619-89b3-4c593851231e'
 if(flag==='records')state.rows=[{}]
 if(flag==='otherMeta')state.entries=[{payload:{}}]
 if(flag!=='switch')await assert.rejects(run())
 assert.equal(state.writes.length,1)
}
console.log('PASS: first login, interrupted creation, cross-device restore, account switch, foreign and production room guards')
