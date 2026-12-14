import {source} from './release-build.mjs'
import assert from 'node:assert/strict'
const names=['A','B','C','D']
const meta={players:names,playerRegistry:names.map(name=>({id:name,name,deleted:false}))}
const match={id:'m',names,playerIds:names,hands:[],points:names.map(()=>25000),title:'start'}
let row={match_key:'suspended:m',version:1,payload:{kind:'suspended',match}}
let writes=0,owner,room,metaVersion=1
const key='mahjongV3Official'
async function mock(url,options){
 const path=new URL(url),op=path.pathname.split('/').pop()
 let data
 if(op==='token')data={access_token:'fake',expires_in:3600}
 else if(op==='user')data={id:owner,email:'test@example.invalid'}
 else if(op==='logout')data={}
 else if(options.method==='POST'){
  const a=JSON.parse(options.body)
  assert.equal(a.p_room_id,room)
  if(op==='mahjong_v3_list_view_links')data=[]
  else if(op==='mahjong_v4_update_meta'){
   assert.equal(a.p_expected_version,metaVersion)
   assert.deepEqual(a.p_expected_meta,meta)
   Object.assign(meta,a.p_new_meta)
   data=++metaVersion
  }else{
   assert.equal(a.p_expected_version,row.version)
   if(op==='mahjong_v3_transition_match'){
    assert.equal(a.p_old_key,row.match_key)
    row.match_key=a.p_new_key
   }else{
    assert.equal(op,'mahjong_v3_save_match')
    assert.equal(a.p_match_key,row.match_key)
   }
   row.payload=a.p_payload
   data=++row.version
   writes++
  }
 }else{
  assert.equal(path.searchParams.get(op==='mahjong_v3_rooms'?'id':'room_id'),'eq.'+room)
  if(op==='mahjong_v3_rooms')data=[{id:room,owner_id:owner}]
  else if(op==='mahjong_v3_room_backup_meta')data=[{payload:meta,version:metaVersion}]
  else if(op==='mahjong_v3_room_matches')data=[row]
  else throw Error(op)
 }
 return {ok:true,text:async()=>JSON.stringify(data),headers:{get:()=> '0-0/1'}}
}
function device(){
 const memory=()=>{const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
 const window={},navigator={onLine:true},main={},status={},elements={},page={id:'history'}
 const el=id=>elements[id]??={dataset:{},setAttribute(){},removeAttribute(){},querySelectorAll(){return []}}
 let pulls=0,frame,confirming=false
 const doc={getElementById:el,querySelector:q=>q==='.page.active'?page:q==='#startForm'?{classList:{contains:()=>true}}:null}
 const document={querySelector:q=>({main,header:{},form:{reset(){}},'#list':{},'[role=status]':status,iframe:frame})[q],
  createElement:()=>({contentDocument:doc,contentWindow:{addEventListener(){},applyRemoteView(){pulls++}},remove(){frame=null}}),
  body:{append(f){frame=f;f.onload()}},addEventListener(){},removeEventListener(){}}
 const make=new Function('window','document','navigator','localStorage','sessionStorage','fetch','addEventListener','removeEventListener','setTimeout','clearTimeout','location','MutationObserver','confirm',
 source.slice(0,source.indexOf('let registerMode=false')).replace('  mount()\n  document.body','  window.run=run;mount()\n  document.body')+
 ';return {login,owner:OFFICIAL_EXPECTED_OWNER_ID,room:OFFICIAL_AUDIT_ROOM_ID}')
 const noop=()=>{}
 const api=make(window,document,navigator,memory(),memory(),mock,noop,noop,noop,noop,{href:'https://example.invalid/'},class{observe(){}},()=>confirming)
 owner=api.owner;room=api.room
 const store=()=>window.currentStores().accountLocal
 return {async login(){await api.login({},{});assert(main.hidden,status.textContent);await window.run();assert.equal(el('syncDetail').textContent,'同期済み')},
  get data(){return JSON.parse(store().getItem(key))},save(data){for(const k of [key,key+'_recovery'])store().setItem(k,JSON.stringify(data))},
  get pulls(){return pulls},tick:()=>window.run(),el,page,doc,navigator,store,window,approve(){confirming=true}}
}
const a=device(),b=device()
await a.login();await b.login()
a.el('sharing').open=true;a.el('sharing').ontoggle()
await new Promise(r=>setImmediate(r))
assert.match(a.el('shareLinks').textContent,/ありません/)
const edit=(dev,title)=>{const d=dev.data;d.suspendedMatches[0].title=title;dev.save(d)}
a.navigator.onLine=false
edit(a,'local');await a.tick();assert.equal(writes,0)
a.navigator.onLine=true
await a.tick();await a.tick();assert.equal(writes,1)
b.doc.activeElement={matches:()=>true,closest:()=>null}
await b.tick();assert.equal(b.pulls,0)
b.doc.activeElement=null
await b.tick();assert.equal(b.data.suspendedMatches[0].title,'local')
assert.equal(b.page.id,'history')
edit(a,'server');edit(b,'unsent')
await a.tick();await b.tick()
assert.equal(b.el('syncPull').hidden,false)
await b.el('syncPull').onclick()
assert.equal(b.data.suspendedMatches[0].title,'unsent')
b.approve();await b.el('syncPull').onclick()
assert.equal(b.data.suspendedMatches[0].title,'server')
assert.equal(JSON.parse(b.store().getItem('beforeConflict')).suspendedMatches[0].title,'unsent')
await b.tick()
const d=a.data
d.matches.push({...d.suspendedMatches.pop(),status:'削除済み',points:[0,0,0,0],title:''})
a.save(d);await a.tick();await a.tick();await b.tick()
assert.equal(b.data.matches[0].status,'削除済み')
assert.equal(b.data.suspendedMatches.length,0)
assert.equal(writes,3)
const next=b.data
next.rules={start:25000}
b.save(next);await b.tick();await b.tick();await a.tick()
assert.deepEqual(a.data.rules,next.rules)
const old=a.store()
await a.window.logout()
assert.throws(()=>old.getItem(key),/切替/)
await a.login()
assert.equal(a.data.matches[0].status,'削除済み')
console.log('PASS two devices: login, sharing, offline retry, deferred pull, conflict cancellation + backup + resolution, suspended deletion, settings, logout and re-login')
