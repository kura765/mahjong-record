import {source} from './release-build.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const memory=()=>{
 const m=new Map()
 return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}
}
let downloads=0
const storage=memory(),window={},status={},main={},list={},form={reset(){}}
const document={addEventListener(){},removeEventListener(){},querySelector:q=>({header:{},main,'[role=status]':status,'#list':list,form})[q],createElement:()=>({click(){downloads++}}),body:{append(){}}}
const api=new Function('navigator','window','document','localStorage','sessionStorage','fetch','addEventListener','removeEventListener','setTimeout','clearTimeout',
 source.slice(0,source.indexOf('let registerMode=false')).replace('  mount()\n  document.body','  window.run=run;window.info=()=>lastMessage;mount()\n  document.body')+
 ';return {login,client,uid:OFFICIAL_EXPECTED_OWNER_ID,room:OFFICIAL_AUDIT_ROOM_ID,normalize:x=>checkedBackup(normalizeLegacyBackup(x).data)}'
)({onLine:true},window,document,storage,memory(),mock,()=>{},()=>{},()=>0,()=>{})
const {uid,room}=api
const names=['A','B','C','D']
const match={id:'one',names,playerIds:names,points:names.map(()=>25000),hands:[]}
const fixture={players:names,playerRegistry:names.map(id=>({id,name:id,deleted:false})),matches:[match],suspendedMatches:[],active:null}
let owner=uid,lost=false,changes=[],cloud,rows
async function mock(path,opts){
 const url=new URL(path),endpoint=url.pathname.split('/').pop()
 let data
 if(endpoint==='token')data={access_token:'fake',expires_in:3600}
 else if(endpoint==='user')data={id:uid,email:'fixture@example.invalid'}
 else if(opts.method==='POST'){

  const args=JSON.parse(opts.body)
  assert.equal(args.p_room_id,room)
  if(endpoint==='mahjong_v4_update_meta'){
   assert.deepEqual(args.p_expected_meta,cloud.meta)
   assert.equal(args.p_expected_version,cloud.version||1)
   cloud.meta=args.p_new_meta
   cloud.version=(cloud.version||1)+1
   changes.push('meta')
   return {ok:true,text:async()=>String(cloud.version),headers:{get:()=>null}}
  }
  assert.equal(endpoint,'mahjong_v3_save_match')
  const row=rows.find(r=>r.match_key===args.p_match_key)
  assert.equal(row.version,args.p_expected_version)
  row.payload=args.p_payload
  row.version++
  changes.push(row.match_key)
  if(lost){lost=false;throw Error('lost acknowledgement')}
  data=true
 }else{
  assert.equal(url.searchParams.get(endpoint==='mahjong_v3_rooms'?'id':'room_id'),'eq.'+room)
  if(endpoint==='mahjong_v3_rooms')data=[{id:room,owner_id:owner}]
  else if(endpoint==='mahjong_v3_room_backup_meta')data=[{payload:cloud.meta,version:cloud.version||1}]
  else if(endpoint==='mahjong_v3_room_matches')data=rows
  else throw Error(endpoint)
 }
 return {ok:true,text:async()=>JSON.stringify(data),headers:{get:()=> '0-0/'+rows.length}}
}
for(const file of [null,...process.argv.slice(2)]){
 const data=file?JSON.parse(readFileSync(file,'utf8')):fixture
 cloud=api.normalize(data)
 rows=cloud.items.map(i=>({match_key:i.key,payload:i.payload,version:1}))
 const key='mahjongV3Official'
 for(const suffix of ['', '_recovery','CloudCheckpoint:'+room]){
  storage.removeItem(key+suffix)
 }
 for(const suffix of [key,key+'_recovery','restore-v1'])storage.removeItem('mahjong:v4:'+uid+':'+suffix)
 if(!file){
  storage.setItem(key,JSON.stringify(data))
  storage.setItem(key+'CloudCheckpoint:'+room,JSON.stringify({roomId:room,schema:1,meta:cloud.meta,items:Object.fromEntries(rows.map(r=>[r.match_key,{version:1,payload:r.payload}]))}))
 }
 const original=storage.getItem(key)
 main.hidden=false
 await api.login({},{})
 assert(main.hidden,status.textContent)
 let store=window.currentStores().accountLocal
 let local=JSON.parse(store.getItem(key))
 assert.equal(local.matches.length,data.matches.length)
 await window.run()
 assert.equal(window.info(),'同期済み')
 const before=downloads
 await window.downloadRoom()
 assert.equal(downloads,before+1)
 const edit=title=>{
  local.matches[0].title=title
  for(const suffix of ['','_recovery'])store.setItem(key+suffix,JSON.stringify(local))
 }
 if(!file){
  const commit=async()=>{
   for(const suffix of ['','_recovery'])store.setItem(key+suffix,JSON.stringify(local))
   await window.run()
   assert.equal(window.info(),'送信結果を確認中')
   await window.run()
   assert.equal(window.info(),'同期済み')
  }
  const a=local.playerRegistry[0]
  a.previousNames=[a.name];a.name=local.players[0]='New A'
  await commit()
  assert.equal(rows[0].payload.match.names[0],'A')
  assert.equal(cloud.meta.players[0],'New A')
  a.deleted=true;local.players.shift()
  await commit()
  a.deleted=false;local.players.unshift(a.name)
  await commit()
  local.rules={start:25000};local.ruleFormats=[{id:'standard',rules:local.rules}]
  await commit()
  assert.equal(cloud.meta.rules.start,25000)
  a.deleted=true;a.retired=true;local.players.shift()
  await commit()
  assert.equal(cloud.meta.playerRegistry[0].retired,true)
  const extra={...local.matches[0],id:'invalid',status:'無効'}
  rows.push({match_key:'completed:invalid',payload:{kind:'completed',match:extra},version:1})
  store.removeItem('restore-v1')
  store.removeItem(key);store.removeItem(key+'_recovery')
  storage.removeItem(key);storage.removeItem(key+'CloudCheckpoint:'+room)
  await api.login({},{})
  assert(main.hidden,status.textContent)
  store=window.currentStores().accountLocal
  local=JSON.parse(store.getItem(key))
  const invalid=local.matches.find(m=>m.id==='invalid')
  Object.assign(invalid,{status:'削除済み',title:'',points:[0,0,0,0],hands:[]})
  await commit()
  assert.equal(rows[1].payload.match.status,'削除済み')
  invalid.status='無効'
  for(const suffix of ['','_recovery'])store.setItem(key+suffix,JSON.stringify(local))
  await window.run()
  assert.match(window.info(),/競合/)
  invalid.status='削除済み'
  storage.setItem(key,original)
  console.log('PASS rename, delete, restore, rules, retired ID, tombstone and resurrection guard')
 }
 changes=[]
 edit('offline test')
 lost=true
 await window.run()
 assert.equal(changes.length,1)
 await window.run()
 assert.equal(window.info(),'同期済み')
 assert.equal(changes.length,1)
 edit('local change')
 rows.find(r=>r.match_key===changes[0]).payload.match.title='other device'
 await window.run()
 assert.match(window.info(),/競合/)
 assert.equal(changes.length,1)
 assert.equal(JSON.parse(store.getItem(key)).matches[0].title,'local change')
 assert.equal(storage.getItem(key),original)
 console.log('PASS login, restore, lost acknowledgement, conflict, preserved v3:',rows.length)
}
owner='another owner'
const c=api.client()
await c.auth.signInWithPassword({})
await assert.rejects(c.setup(uid,()=>true),/所有者/)
assert.throws(()=>c.rpc('mahjong_v3_save_match',{p_room_id:room}),/送信先/)
console.log('PASS rejected wrong owner')
