// Injected into the game frame. accountLocal is already scoped to this account.
const draftStorageKey=a=>'v4-input/'+String(a.id)
function draftBasis(a){
 return JSON.stringify([a.hands.length,a.round,a.dealer,a.honba,a.sticks,a.points,a.playerIds])
}
function writeDraft(a,fields){
 try{accountLocal.setItem(draftStorageKey(a),JSON.stringify({fields,basis:draftBasis(a)}))}
 catch{document.getElementById('saveStatus').textContent='下書き保存エラー'}
}
function readDraft(a){
 try{
  const draft=JSON.parse(accountLocal.getItem(draftStorageKey(a)))
  return draft?.basis===draftBasis(a)&&draft.fields.key===recordDraftKey(a)?draft.fields:null
 }catch{return null}
}
function clearDraft(a){accountLocal.removeItem(draftStorageKey(a))}
function applyRemoteView(){
 const raw=accountLocal.getItem(KEY)
 if(!raw)return
 const next=normalizeMatchStorage(JSON.parse(raw))
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
 const activeChanged=!same(db.active,next.active)
 const listChanged=!same(db.suspendedMatches,next.suspendedMatches)
 const resultsChanged=!same(db.matches,next.matches)
 const playersChanged=!same(db.playerRegistry,next.playerRegistry)
 const filtersChanged=!same(db.excludedStatsMatches,next.excludedStatsMatches)
 const page=document.querySelector('.page.active')?.id
 const x=window.scrollX,y=window.scrollY
 if(activeChanged){
  undoStack=[]
  renderedRecordKey=null
  if(db.active){
   const newer=allStoredMatches(next).find(m=>String(m.id)===String(db.active.id))
   if(newer&&draftBasis(db.active)!==draftBasis(newer))clearDraft(db.active)
  }
 }
 db=next
 if(page==='home')renderHome()
 if(page==='record'){
  if(activeChanged)renderRecord()
  else if(listChanged)renderRecordMatchList()
 }
 if(page==='history'&&(resultsChanged||playersChanged))renderHistory()
 if(page==='stats'&&(resultsChanged||playersChanged||filtersChanged))renderStats()
 if(window.scrollY!==y||window.scrollX!==x)window.scrollTo(x,y)
}
window.addEventListener('storage',event=>{
 if(event.key===accountLocal.prefix+KEY&&event.newValue!==event.oldValue)applyRemoteView()
})
window.applyRemoteView=applyRemoteView
