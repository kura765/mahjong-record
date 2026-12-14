// Never accept or transmit legacy per-hand form state.
function withoutDrafts(data){
 if(!data||!Array.isArray(data.matches))return data
 function clean(match){
  if(!match||!Object.prototype.hasOwnProperty.call(match,'recordDraft'))return match
  const {recordDraft,...shared}=match
  return shared
 }
 return {...data,matches:data.matches.map(clean),active:clean(data.active),
  suspendedMatches:Array.isArray(data.suspendedMatches)?data.suspendedMatches.map(clean):data.suspendedMatches}
}
