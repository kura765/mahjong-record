import './compact-build.mjs'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
import assert from 'node:assert/strict'
const source=readFileSync('mahjong-v4-T8.html','utf8')
const code=source.split('<script>(function(){')[1].split('})();</script>')[0]
new Script('(function(){'+code+'})()')
const migration=new Function(code.slice(0,code.indexOf('const game='))+readFileSync('v4/sharing.js','utf8')+';return {previewExistingRoom,room:OFFICIAL_AUDIT_ROOM_ID,owner:OFFICIAL_EXPECTED_OWNER_ID}')()
const {room,owner}=migration
const snapshot=process.argv[2]?JSON.parse(readFileSync(process.argv[2])):{
 meta:{payload:{players:[],playerRegistry:[]},version:1},rows:[]
}
const fixture=structuredClone(snapshot)
const client={auth:{getUser:async()=>({data:{user:{id:owner}}})},from(table){return {
 select(){return this},eq(key,value){
  if(key==='owner_id'){
   assert.equal(value,owner)
   return {data:[{id:room,owner_id:owner}]}
  }
  assert.equal(value,room)
  return this
 },maybeSingle(){return {data:snapshot.meta}},
 order(){return this},range(start,end){return {data:snapshot.rows.slice(start,end+1),count:snapshot.rows.length}}
}}}
const result=await migration.previewExistingRoom({client,uid:owner,current:()=>true})
assert.deepEqual(snapshot,fixture)
assert.equal(result.matches,snapshot.rows.length)
assert.equal(result.suspended,snapshot.rows.filter(row=>row.payload.kind==='suspended').length)
assert.equal(result.hands,snapshot.rows.reduce((count,row)=>count+row.payload.match.hands.length,0))
await assert.rejects(migration.previewExistingRoom({get client(){return client},uid:'other',current:()=>true}),/所有者/)
await assert.rejects(migration.previewExistingRoom({client,uid:owner,current:()=>false}),/切り替|変わり/)
const guest=readFileSync('mahjong-v4-T7-view.html','utf8')
for(const match of guest.matchAll(/<script>([\s\S]*?)<\/script>/g))new Script(match[1])
assert(guest.includes('mahjong_v3_view_by_link'))
assert(!guest.includes('/auth/v1/'))
assert(!guest.includes('mahjong_v3_save_match'))
console.log('PASS: official migration preview, owner and account switch guards, guest build',result)

const mount=new Function('location','confirm','OFFICIAL_EXPECTED_OWNER_ID',code.slice(code.indexOf('function mountSharing('),code.indexOf('function client(){'))+';return mountSharing')
 ({href:'file:///preview/mahjong-v4-T8.html'},()=>true,owner)
function element(){
 let text=''
 return {children:[],dataset:{},value:'',hidden:true,append(...nodes){this.children.push(...nodes)},
  get textContent(){return text},set textContent(s){text=s;this.children=[]},
  setAttribute(){},removeAttribute(){},querySelectorAll(){return []}}
}
const ids=['sharing','shareRoom','shareLinks','shareNote','shareCreate','shareRefresh','migrationPreview','shareToken','shareGuest']
const dom=Object.fromEntries(ids.map(id=>[id,element()]))
const token='a'.repeat(64)
let revoked=false
let current=true
const calls=[]
const connection={async rpc(name,args){
 calls.push({name,args})
 assert.equal(args.p_room_id,'trial-room')
 if(name==='mahjong_v3_list_view_links')return {data:[{id:'link-id',created_at:'2026-12-14',expires_at:'2099-01-01',revoked_at:revoked?'2026-12-15':null}]}
 if(name==='mahjong_v3_create_view_link')return {data:token}
 assert.equal(name,'mahjong_v3_revoke_view_link')
 assert.equal(args.p_link_id,'link-id')
 revoked=true
 return {data:true}
}}
mount({createElement:element,getElementById:id=>dom[id]},{connection,room:'trial-room',uid:owner,current:()=>current})
assert.equal(calls.length,0)
dom.sharing.open=true
dom.sharing.ontoggle()
await new Promise(resolve=>setImmediate(resolve))
assert.equal(calls.length,1)
assert.equal(calls[0].name,'mahjong_v3_list_view_links')
assert(dom.shareRefresh.hidden)
assert(guest.includes('id="viewCode"'))
await dom.shareCreate.onclick()
assert.equal(dom.shareToken.value,token)
assert.equal(new URL(dom.shareGuest.href).hash,'#view='+token)
await dom.shareLinks.children[0].children[0].onclick()
await new Promise(resolve=>setImmediate(resolve))
assert(revoked)
assert(dom.shareToken.hidden)
assert.equal(new URL(dom.shareGuest.href).hash,'')
current=false
const callCount=calls.length
await dom.shareCreate.onclick()
assert.equal(calls.length,callCount)
console.log('PASS: share issuance, target room, revocation and stale account guard')
