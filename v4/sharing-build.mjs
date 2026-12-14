import './first-login-build.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
const read=path=>readFileSync(path,'utf8')
let html=read('mahjong-v4-T6.html')
function edit(before,after){
 if(!html.includes(before))throw Error('Missing build marker: '+before)
 html=html.replace(before,()=>after)
}
edit('T6 ｜','T7 ｜')
edit('検証版 T6','検証版 T7')
edit('T5と正式版の記録は表示されません。','「アカウント」から閲覧リンクを管理できます。正式ルームの所有者は移行前の記録も確認できます。')
const gameJson=html.match(/^const game=(.*)$/m)[1]
const game=JSON.parse(gameJson).replace('id="syncDetail" role="status"></p>',`id="syncDetail" role="status"></p><section id="shareRoom" style="margin:16px 0"><h2>共有と移行</h2><button class="v4action" id="migrationPreview" hidden>正式ルームの移行内容を確認</button><button class="v4action" id="shareCreate">閲覧コードを発行（30日間）</button><button class="v4action" id="shareRefresh">閲覧リンク一覧を更新</button><input id="shareToken" aria-label="閲覧コード" readonly hidden style="width:100%;box-sizing:border-box;margin-top:10px" onclick="this.select()"><p><a id="shareGuest" target="_blank" rel="noopener noreferrer">ログイン不要の閲覧ページを開く</a></p><ul id="shareLinks"></ul><p id="shareNote" role="status"></p></section>`)
edit(gameJson,JSON.stringify(game).replaceAll('</','<\\/'))
edit('function client(){',read('v4/sharing.js')+'\nfunction client(){')
edit('  async setup(uid,current){',`  officialReader(){
   const room=OFFICIAL_AUDIT_ROOM_ID
   return {
    auth:{getUser:async()=>({data:{user:(await get('/auth/v1/user')).data}})},
    from(table){
     if(!['mahjong_v3_rooms','mahjong_v3_room_matches','mahjong_v3_room_backup_meta'].includes(table))throw Error('移行確認の対象外です。')
     const isRoom=table==='mahjong_v3_rooms'
     const params=new URLSearchParams()
     params.set(isRoom?'id':'room_id','eq.'+room)
     const query=count=>get('/rest/v1/'+table+'?'+params,null,count)
     return {
      select(fields){params.set('select',fields);return this},
      eq(key,value){
       if(isRoom&&key==='owner_id'){params.set(key,'eq.'+value);return query(false)}
       if(!isRoom&&key==='room_id'&&value===room)return this
       throw Error('正式ルームを確認できません。')
      },
      order(key){params.set('order',key+'.asc');return this},
      range(start,end){params.set('offset',start);params.set('limit',end-start+1);return query(true)},
      async maybeSingle(){const {data}=await query(false);if(data.length!==1)throw Error('正式ルームの設定を確認できません。');return {data:data[0]}}
     }
    }
   }
  },
  async setup(uid,current){`)
edit("'mahjong_v3_transition_match'].includes(name)","'mahjong_v3_transition_match','mahjong_v3_list_view_links','mahjong_v3_create_view_link','mahjong_v3_revoke_view_link'].includes(name)")
edit("   doc.getElementById('syncNow').onclick=",`   mountSharing(doc,{connection:c,room:allowedRoom,uid,current})
   doc.getElementById('syncNow').onclick=`)
writeFileSync('mahjong-v4-T7.html',html)

let guest=read('view.html')
guest=guest.replace('<link rel="stylesheet" href="./shared-v3.css">',()=>'<style>'+read('shared-v3.css')+'</style>')
 .replace(/<script src="\.\/(shared-v3-ui|match-display|guest-view).js"><\/script>/g,(_,name)=>'<script>'+read(name+'.js').replaceAll('</script','<\\/script')+'</script>')
 .replace('<title>',`<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="connect-src https://slwqyxkpruclsxiawvlu.supabase.co;object-src 'none';form-action 'none';script-src 'unsafe-inline'"><title>`)
 .replace('<body data-guest>',`<body data-guest><form id="viewCodeForm" style="padding:12px 18px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><label for="viewCode">閲覧コード</label><input id="viewCode" type="text" autocomplete="off" spellcheck="false" required><button class="btn" type="submit">閲覧する</button><span role="status" id="viewCodeStatus"></span></form>`)
guest=guest.replace("byId('refresh').onclick = refresh;",`const guestToken=()=>new URLSearchParams(location.hash.slice(1)).get('view');
byId('viewCode').value=guestToken()||'';
byId('viewCodeForm').onsubmit=event=>{
 event.preventDefault();
 const input=byId('viewCode').value.trim();
 const token=/^[a-f0-9]{64}$/.test(input)?input:input.match(/#view=([a-f0-9]{64})$/)?.[1];
 if(!token){byId('viewCodeStatus').textContent='閲覧コードを確認してください。';return}
 byId('viewCodeStatus').textContent='';
 if(guestToken()===token)refresh();
 else location.hash='view='+token;
};
byId('refresh').onclick = refresh;`)
guest=guest.replace("async function refresh() {", "async function refresh() { if(!guestToken()){byId('globalCloudStatus').textContent='コード入力待ち';return}")
if(!guest.includes('id="viewCode"')||guest.includes('<script src=')||!guest.includes("byId('viewCodeForm').onsubmit"))throw Error('Guest build markers missing')
writeFileSync('mahjong-v4-T7-view.html',guest)
