/* Shared v3.0 read-only display components.
 * No storage, network access, editable actions or user-provided HTML injection.
 * Both index.html and view.html call renderHandLogEntry().
 */
(function(root){
 "use strict";
 const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
 const asArray=x=>Array.isArray(x)?x:[];
 const defaultOrder=(h)=>{
  const order=h?.seatOrder;
  return Array.isArray(order)&&order.length===4&&new Set(order).size===4?order:[0,1,2,3];
 };
 function renderHandLogEntry(m,h,index,options={}){
  const type=h.type??h.input?.type,winners=asArray(h.winners??h.input?.winners),
   riichi=asArray(h.riichi??h.input?.riichi),tenpai=asArray(h.tenpai??h.input?.tenpai),
   loser=h.loser??h.input?.loser;
  const label=type==="ron"?(winners.length===3?"トリロン":winners.length===2?"ダブロン":"ロン"):
   type==="tsumo"?"ツモ":type==="draw"?"流局":type==="intermediate"?"途中流局":type==="fourRiichi"?"四人立直":"";
  const edit=typeof options.editButton==="string"?options.editButton:"";
  const header='<div class="hand-compact-header"><div class="hand-compact-title"><strong>'+esc(h.label??"局")+'</strong>'+
   (label?'<span class="tag">'+esc(label)+'</span>':"")+'</div>'+edit+'</div>';
  const structured=["ron","tsumo","draw","intermediate","fourRiichi"].includes(type)&&
   (!(type==="ron"||type==="tsumo")||winners.length>0);
  const provided=typeof options.order==="function"?options.order(h,[0,1,2,3]):defaultOrder(h);
  const order=asArray(provided).filter(n=>Number.isInteger(n)&&n>=0&&n<4);
  const involved=order.filter(i=>winners.includes(i)||(type==="ron"&&i===loser)||riichi.includes(i)||
   (type==="draw"&&tenpai.includes(i))||(Number.isFinite(h.delta?.[i])&&h.delta[i]!==0));
  const rows=involved.map(i=>{
   const info=h.hands?.[i]??h.input?.hands?.[i],roles=[];
   if(winners.includes(i)){
    if(info&&Number.isFinite(Number(info.han))){
     const han=Number(info.han),fu=Number(info.fu),yakuman=Number(info.yakuman||0);
     const hanLabel=typeof options.hanDisplayName==="function"?options.hanDisplayName(han):han+"翻";
     roles.push(yakuman?(yakuman===1?"役満":yakuman+"倍役満"):hanLabel+(han<5&&Number.isFinite(fu)?fu+"符":""));
    }else roles.push("和了");
   }else if(type==="ron"&&i===loser)roles.push("放銃");
   else if(type==="draw"&&tenpai.includes(i))roles.push("聴牌");
   else if(type==="draw"&&h.delta?.[i]<0&&!riichi.includes(i))roles.push("ノーテン");
   if(riichi.includes(i))roles.push("立直");
   const delta=h.delta?.[i],known=Number.isFinite(delta);
   return '<div class="hand-compact-row"><span class="hand-compact-name">'+esc(m.names?.[i]??String(i))+
    '</span><span class="hand-compact-role">'+esc(roles.join("・"))+'</span><span class="hand-compact-points '+
    (!known?"muted":delta>0?"positive":delta<0?"negative":"muted")+'">'+
    (known?(delta>0?"+":"")+delta.toLocaleString():"—")+'</span></div>';
  }).join("");
  return '<div class="hand-compact-entry">'+header+
   (structured?"":'<div class="hand-compact-legacy">'+esc(h.result??"")+'</div>')+
   (rows||'<div class="hand-compact-legacy">点数移動なし</div>')+'</div>';
 }
 root.MahjongV3SharedUI=Object.freeze({renderHandLogEntry});
})(window);
