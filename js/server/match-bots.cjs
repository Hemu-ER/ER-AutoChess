 'use strict';
// M11-14 utility policy: only own assets, public roster and visible opponent team.
// No hidden shop, future RNG, combat outcomes, or direct mutations of match state.
const {roster}=require('../shared/roster.js');
const {CARDS}=require('./match-augment.cjs');
const db=require('../shared/items.js');
const economy=require('./match-economy.cjs');
const mastery=require('../shared/team-mastery.js');
const units=new Map(roster.filter(u=>!u.pveOnly).map(u=>[u.id,u]));
const cards=new Map(Object.values(CARDS).flat().map(c=>[c.id,c]));
const styles=[{save:0,roll:3,focus:1.1,invest:1.2},{save:10,roll:2,focus:1.3,invest:1.5},{save:20,roll:3,focus:1.8,invest:.8},{save:10,roll:2,focus:1.0,invest:1}];
const state=new WeakMap();
const role=u=>units.get(u.characterId)?.role||'';
const front=u=>['탱커','전사','근거리 스킬'].includes(role(u));
const ranged=u=>(units.get(u.characterId)?.baseStats.range||1)>1;
const tags=u=>units.get(u.characterId)?.affiliations||[];
const statScore=(u,name)=>{const d=db.all[name],r=units.get(u.characterId);if(!d||!r||d.tool)return 0;const s=d.stats||{},tank=front(u)&&r.main==='hp';return (s.atk||0)*(r.main==='atk'?1:.35)+(s.amp||0)*(r.main==='amp'?1:.25)+(s.hp||0)*(tank?.13:.045)+(s.def||0)*(front(u)?1.5:.65)+(s.as||0)*(r.main==='atk'?110:45)+(s.crit||0)*(r.main==='atk'?90:35)+(s.penFlat||0)*(r.main==='atk'?1.4:.75)+(d.basic?0:10);};
function unitPower(u){const r=units.get(u.characterId);if(!r)return 0;return (14+r.cost*4)*[0,1,1.82,3.25][u.star||1]+(u.items||[]).reduce((n,i)=>n+statScore(u,i)*.16,0)}
function squadPower(team,p){let value=team.reduce((n,u)=>n+unitPower(u),0);const distinct=[...new Map(team.map(u=>[u.characterId,u])).values()];const counts={};for(const u of distinct)for(const tag of tags(u))counts[tag]=(counts[tag]||0)+1;for(const [tag,n] of Object.entries(counts))value+=n>=3?14:n===2?7:tag==='현우정신'?2:0;
 if(team.some(front)&&team.some(ranged))value+=7;if(team.length>=3&&team.every(ranged))value-=7;for(const id of p.augments||[]){const c=cards.get(id);if(c?.tier==='blue')value+=distinct.filter(u=>c.targetType==='role'?role(u)===c.target:tags(u).includes(c.target)).length*6;}return value;}
function buyScore(id,a,p,style){const r=units.get(id);if(!r)return -Infinity;const same=a.owned.filter(o=>o.characterId===id),ones=same.filter(o=>o.star===1).length,twos=same.filter(o=>o.star===2).length;const board=a.owned.filter(o=>o.location==='board');const candidate={characterId:id,star:1,items:[]};let value=board.length<3?12:Math.max(0,...board.map((u,i)=>squadPower(board.map((v,j)=>j===i?candidate:v),p)-squadPower(board,p)))*.8;value+=ones>=2?24:ones===1?8:twos>0?4:0;if(twos>=2)value+=9;value+=board.some(u=>u.characterId===id)?5:0;value+=board.filter(u=>tags(u).some(t=>r.affiliations.includes(t))).length*3*style.focus;for(const id of p.augments||[]){const c=cards.get(id);if(c?.tier==='blue'&&(c.targetType==='role'?r.role===c.target:r.affiliations.includes(c.target)))value+=7;}return value-r.cost*1.7;}
function pickAugment(g,p){const offers=g.augment?.offers?.[p.slot]||[],a=p.assets,board=a?.owned?.filter(o=>o.location==='board')||[];const priority={P01:25,P02:18,P03:12,P05:16,P06:13,P09:15,P10:18,P21:17,P29:15,P36:17,P48:17,G018:10,G019:10,G009:8,G011:8,G027:8,G034:8};let best=-Infinity,index=0;offers.forEach((id,i)=>{const c=cards.get(id);let v=priority[id]||5;if(c?.tier==='blue')v=board.filter(u=>c.targetType==='role'?role(u)===c.target:tags(u).includes(c.target)).length*12+(a?.owned||[]).filter(u=>c.targetType==='role'?role(u)===c.target:tags(u).includes(c.target)).length*2;if(v>best){best=v;index=i}});return index;}
function bestPosition(u,board){const xs=front(u)?[2,1,0]:ranged(u)?[0,1,2]:[1,2,0];for(const x of xs)for(const y of [1,0,2])if(!board.some(v=>v.uid!==u.uid&&v.x===x&&v.y===y))return {x,y};return null;}
function nextAction(r,p,blocked=()=>false){
 const g=r.game,a=p.assets,slot=p.slot;if(!g||g.phase==='finished'||g.hp[slot]<=0)return null;
 const style=styles[slot%styles.length];const pick=(command,body)=>[command,body];const econ=(cmd,body={})=>pick('economy',{cmd,round:g.round,...body});
 if(g.phase==='prep'||g.phase==='augment'){if(g.augment&&!g.augment.picks[slot])return pick('augment-pick',{round:g.round,choice:pickAugment(g,p)});}
 if(['prep','augment-sync'].includes(g.phase)&&g.augment?.picks[slot]&&!g.augment.downloads[slot])return pick('augment-assets-ready',{round:g.round});
 if(g.phase==='prep'&&!p.roundReady&&a){
  const ids=p.augments||a.augmentIds||[],board=a.owned.filter(o=>o.location==='board'),bench=a.owned.filter(o=>o.location==='bench'),max=ids.includes('P01')?4:3;
  let memo=state.get(p);if(!memo||memo.round!==g.round){memo={round:g.round,actions:0,rolls:0,invests:0};state.set(p,memo)}
  if(memo.actions>=40||(!r.training&&g.endsAt-Date.now()<1800))return pick('round-ready',{ready:true});
  // Select a sensible legal replacement; all deployed units have equal equipment access.
  const free=board.length<max;
  const rankedBench=bench.filter(u=>!blocked('deploy',u.uid)).sort((u,v)=>squadPower([...board,v],p)-squadPower([...board,u],p));
  if(free&&rankedBench.length){const u=rankedBench[0],pos=bestPosition(u,board);if(pos)return econ('deploy',{uid:u.uid,...pos});}
  let swap=null,gain=3.5;for(const u of rankedBench)for(const v of board){if(bench.length>=8||blocked('deploy',u.uid))continue;const next=board.map(x=>x===v?u:x);const delta=squadPower(next,p)-squadPower(board,p);if(delta>gain){gain=delta;swap={u,v}}}if(swap)return econ('deploy',{uid:swap.u.uid,x:swap.v.x,y:swap.v.y});
  const urgent=g.hp[slot]<=35||g.round>=16, reserve=urgent?0:g.round<=3?0:Math.min(style.save+(g.round>=8?10:0),30);
  const buys=a.shop.map((id,i)=>({id,i,score:buyScore(id,a,p,style),cost:units.get(id)?.cost||Infinity})).filter(x=>x.id&&x.cost<=a.credits&&!blocked('buy',x.i)).sort((x,y)=>y.score-x.score);
  const candidate=buys.find(x=>{const merge=a.owned.filter(o=>o.characterId===x.id&&o.star===1).length>=2;return (bench.length<8||merge)&&(board.length<max||x.score>=9&&(a.credits-x.cost>=reserve||merge||urgent&&x.score>=13));});
  if(candidate)return econ('buy',{index:candidate.i,characterId:candidate.id});
  if(bench.length>=7){const weak=bench.filter(u=>!blocked('sell-unit',u.uid)&&u.star===1&&!u.items.length&&!board.some(v=>v.characterId===u.characterId)&&a.owned.filter(v=>v.characterId===u.characterId).length===1).sort((u,v)=>buyScore(u.characterId,a,p,style)-buyScore(v.characterId,a,p,style))[0];if(weak)return econ('sell-unit',{uid:weak.uid});}
  if(ids.includes('P19')&&(a.purpleForgeCount||0)<2&&!blocked('forge',undefined)){
   const target=[...board].filter(u=>!u.items.some(n=>db.all[n]?.purpleForge)&&u.items.length<(ids.includes('P09')?4:3)-(u.characterId==='priya'?1:0)).sort((u,v)=>unitPower(v)-unitPower(u))[0];
   const mats=a.items.map((n,i)=>({n,i})).filter(o=>db.recipes.some(r=>r[0]===o.n));const first=mats[0],second=first&&mats.find(o=>o.n!==first.n);
   if(target&&second&&target.items.length>0){return econ('forge',{index:first.i,otherIndex:second.i,kind:role(target)==='탱커'?'수호':units.get(target.characterId)?.main==='amp'?'주문':'공격'});}
  }
  // Gear value includes the character's actual main stat and automatically
  // predicts the server's recipe before committing a basic ingredient.
  let best=null,bestValue=0;for(const [i,name] of a.items.entries()){if(name===db.REMOVER)continue;for(const u of board){if(blocked('equip',u.uid)||db.all[name]?.purpleForge&&u.items.some(n=>db.all[n]?.purpleForge)||db.bloodInfo(name)&&u.items.some(n=>db.bloodInfo(n))||db.bloodInfo(name)&&u.characterId!=='justina')continue;const blood=u.items.find(n=>db.bloodInfo(n)),basic=db.all[name]?.basic&&u.items.find(n=>db.all[n]?.basic),made=blood?db.craft(blood,name):basic?db.craft(basic,name):null;if(!made&&u.items.length>=(ids.includes('P09')?4:3)-(u.characterId==='priya'?1:0))continue;const value=(made?statScore(u,made)-statScore(u,blood||basic):statScore(u,name))*(u.star>=2?1.2:1);if(value>bestValue){bestValue=value;best={uid:u.uid,index:i}}}}
  if(best)return econ('equip',best);
  // Position by role; use legal empty slots only, avoid oscillating lateral moves.
  for(const u of board){if(blocked('deploy',u.uid))continue;const wanted=front(u)?2:ranged(u)?0:1;if(u.x!==wanted){const pos=bestPosition(u,board);if(pos&&pos.x===wanted)return econ('deploy',{uid:u.uid,...pos});}}
  // Spend earned points without credits; favor the current squad's roles.
  if(board.length&&mastery.remaining(a.level,a.teamMastery)>0){const tank=board.filter(u=>role(u)==='탱커').length,physical=board.filter(u=>units.get(u.characterId)?.main==='atk').length;const scores={hp:3+tank,offense:4+board.length-tank,def:2+tank,as:2+physical};const key=mastery.KEYS.filter(k=>(a.teamMastery?.[k]||0)<6).sort((x,y)=>scores[y]/(1+.4*(a.teamMastery?.[y]||0))-scores[x]/(1+.4*(a.teamMastery?.[x]||0)))[0];if(key)return econ('team-stat',{stat:key});}
  if(board.length&&a.level<20&&a.credits>=2&&a.credits-2>=reserve&&memo.invests<Math.ceil(style.invest*2)&&!blocked('invest',undefined)&&(g.round>=3||a.credits>=5)&&((economy.EXP_TO_NEXT[a.level]||99)-a.exp<=2||a.credits>=reserve+8))return econ('invest');
  if(a.credits>=2&&a.credits-2>=reserve&&memo.rolls<style.roll&&!blocked('reroll',undefined)&&(board.length<max||board.some(u=>u.star<3)&&g.round>=3))return econ('reroll');
  const strongest=[...board].sort((u,v)=>unitPower(v)-unitPower(u))[0],choices=p.purpleChoice||{};
  const cfg=(kind,value)=>!blocked('purple-config',kind)&&value!==undefined&&JSON.stringify(choices[kind])!==JSON.stringify(value)?pick('purple-config',{kind,value}):null;
  if(strongest){if(ids.includes('P24')&&board.length>=3){const act=cfg('chimeraId',String([...board].sort((u,v)=>unitPower(v)-unitPower(u))[0].uid));if(act)return act;}if(ids.includes('P33')){const act=cfg('synthesisId',String([...board].sort((u,v)=>v.star-u.star||unitPower(v)-unitPower(u))[0].uid));if(act)return act;}if(ids.includes('P02')){const act=cfg('transcendId',String(strongest.uid));if(act)return act;}if(ids.includes('P14')){const act=cfg('target',strongest.characterId);if(act)return act;}if(ids.includes('P43')){const act=cfg('baitId',String([...board].sort((u,v)=>unitPower(u)-unitPower(v))[0].uid));if(act)return act;}if(ids.includes('P03')){const n=strongest.items.find(x=>!db.all[x]?.basic&&!db.bloodInfo(x)&&!x.startsWith('초월:'));const act=cfg('item',n);if(act)return act;}if(ids.includes('P08')){const candidates=[...new Set(board.flatMap(tags))];const t=candidates.sort((a,b)=>board.filter(u=>tags(u).includes(b)).length-board.filter(u=>tags(u).includes(a)).length)[0];const act=cfg('affiliation',t);if(act)return act;}if(ids.includes('P41')){const act=cfg('tactic',urgent?'shield':board.filter(ranged).length>=2?'long':'rush');if(act)return act;}if(ids.includes('P25')&&board.length>=2){const act=cfg('tiles',board.slice(0,2).map(u=>[u.x,u.y]));if(act)return act;}}
  return pick('round-ready',{ready:true});
 }
 if(g.phase==='intro'&&!g.introReady?.[slot])return pick('intro-complete',{round:g.round});
 if(a?.auctionChoices?.length){const c=a.auctionChoices[0],best=[...units.values()].filter(u=>u.cost===c.cost).sort((u,v)=>buyScore(v.id,a,p,style)-buyScore(u.id,a,p,style))[0];if(best&&!blocked('auction-unit-choice',c.id))return pick('auction-unit-choice',{choiceId:c.id,characterId:best.id});}
 if(g.phase==='supply'&&!g.supplyResolved?.[slot]){const options=g.supplyOptions?.[slot]||[];const score=o=>o.type==='unit'?10+buyScore(o.value,a,p,style):o.type==='credits'?o.value:o.type==='exp'?o.value*1.1:o.type==='complete'?14:o.type==='basic'?8:0;let best=0;options.forEach((o,i)=>{if(score(o)>score(options[best]))best=i});return pick('supply-pick',{choice:best});}
 if(g.phase==='special'){
  if(g.specialType==='selection'&&g.selection){const sel=g.selection;if(sel.order[sel.wave]===slot&&!sel.resolved?.[slot]){const options=sel.candidates.map((c,i)=>({...c,i})).filter(c=>c.claimedBy===null).sort((u,v)=>buyScore(v.characterId,a,p,style)-buyScore(u.characterId,a,p,style)+(db.all[u.item]?.basic?0:-5)+(db.all[v.item]?.basic?0:5));if(options.length)return pick('selection-pick',{choice:options[0].i});}}
  if(g.specialType==='shop'&&g.market&&!g.market.ready?.[slot]){const l=g.market.listings.find(l=>l.status==='active'&&l.sellerSlot!==slot&&l.price<=Math.max(0,a.credits-style.save)&&l.price<=5&&!blocked('market',l.id)&&(l.kind==='item'?l.item!==db.REMOVER:l.unit&&buyScore(l.unit.characterId,a,p,style)>10));if(l)return pick('market',{cmd:'buy',listingId:l.id});return pick('market',{cmd:'ready',ready:true});}
  if(g.specialType==='auction'&&g.auction&&!g.auction.closed){const lot=g.auction.lots[g.auction.index];const limit=lot?.kind==='complete'?6:lot?.kind==='effect'?5:lot?.kind==='unit3'?4:3;if(lot&&lot.bidderSlot!==slot&&lot.bid+1<=limit&&a.credits-(lot.bid+1)>=style.save&&!blocked('auction',lot.index))return pick('auction',{amount:lot.bid+1});}
 }
 if(g.phase==='combat'&&!p.farmDone&&g.pve){const result=g.kind==='boss'?g.boss?.results?.[slot]:g.farmResults?.[slot];if(result&&Date.now()-g.combatStartedAt>=Math.max(1000,Math.min(60,result.time)*1000+300))return pick(g.kind==='boss'?'boss-done':'farm-done',{round:g.round});}
 return null;
}
const pending=new WeakSet();
const attempted=new WeakMap();
const blockedActions=new WeakMap();
async function tick(r,send){
 const g=r.game;if(!g||g.phase==='finished')return;
 for(const bot of r.players.values()){
  if(!bot.isBot||pending.has(bot))continue;
  const block=blockedActions.get(bot);
  const phaseKey=g.round+':'+g.phase;
  if(!block||block.phaseKey!==phaseKey)blockedActions.set(bot,{phaseKey,ids:new Set()});
  const blocked=blockedActions.get(bot);
  const action=nextAction(r,bot,(cmd,target)=>blocked.ids.has(cmd+':'+target));if(!action)continue;
  const [command,body]=action,key=[g.round,g.phase,g.version,command,JSON.stringify(body)].join(':');
  const prev=attempted.get(bot);if(prev?.key===key&&Date.now()-prev.time<2500)continue;
  if(prev&&Date.now()-prev.time<420+(bot.slot%4)*70)continue;
  attempted.set(bot,{key,time:Date.now()});pending.add(bot);
  try{const result=await send(bot,command,body);if(!result.ok){
   if(command==='economy')blocked.ids.add(body.cmd+':'+(body.uid??body.index));else if(command==='purple-config')blocked.ids.add(command+':'+body.kind);else if(command==='market')blocked.ids.add(command+':'+body.listingId);else if(command==='auction')blocked.ids.add(command+':'+g.auction?.index);else if(command==='auction-unit-choice')blocked.ids.add(command+':'+body.choiceId);
   if(result.status!==409)console.warn('[BOT]',bot.name,command,result.status,result.data.error||'');
  }else if(command==='economy'){const memo=state.get(bot);if(memo){memo.actions++;if(body.cmd==='reroll')memo.rolls++;if(body.cmd==='invest')memo.invests++;}}}
  catch(error){console.warn('[BOT]',bot.name,command,error.message)}
  finally{pending.delete(bot)}
 }
}
module.exports={tick,nextAction};
