import {core} from './owner-preview.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
for(const file of process.argv.slice(2)){
 const input=JSON.parse(readFileSync(file,'utf8'))
 let calls=[],uid,room,snapshot
 async function mock(path,opts){
  const url=new URL(path),endpoint=url.pathname.split('/').pop()
  calls.push([endpoint,opts.method])
  let data
  if(endpoint==='token')data={access_token:'mock',expires_in:3600}
  else if(endpoint==='user')data={id:uid}
  else{
   assert.equal(opts.method,'GET')
   assert.equal(url.searchParams.get(endpoint==='mahjong_v3_rooms'?'id':'room_id'),'eq.'+room)
   if(endpoint==='mahjong_v3_rooms')data=[{id:room,owner_id:uid}]
   else if(endpoint==='mahjong_v3_room_backup_meta')data=[{payload:snapshot.meta,version:1}]
   else if(endpoint==='mahjong_v3_room_matches')data=snapshot.items.map(i=>({match_key:i.key,payload:i.payload,version:1}))
   else throw Error(endpoint)
  }
  return {ok:true,text:async()=>JSON.stringify(data),headers:{get:()=> '0-0/'+snapshot.items.length}}
 }
 const api=new Function('fetch',core+';return {client,previewExistingRoom,uid:OFFICIAL_EXPECTED_OWNER_ID,room:OFFICIAL_AUDIT_ROOM_ID,snapshot:x=>checkedBackup(normalizeLegacyBackup(x).data)}')(mock)
 uid=api.uid;room=api.room;snapshot=api.snapshot(input)
 const c=api.client()
 await c.login({})
 const client=c.officialReader()
 const result=await api.previewExistingRoom({client,uid:(await client.auth.getUser()).data.user.id,current:()=>true})
 assert.equal(result.rows.length,snapshot.items.length)
 assert.equal(result.hands,snapshot.items.reduce((n,i)=>n+i.payload.match.hands.length,0))
 assert.deepEqual(calls.filter(x=>x[1]!=='GET'),[['token','POST']])
 await assert.rejects(api.previewExistingRoom({client,uid:'other',current:()=>true}),/所有者/)
 console.log('PASS',result.matches,result.hands)
}
