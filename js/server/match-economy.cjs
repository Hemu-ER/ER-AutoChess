'use strict';
// M8-02. Authoritative, match-scoped economy. All mutations are server-only.
const crypto=require('node:crypto');
const {roster}=require('../shared/roster.js');
const {CARDS}=require('./match-augment.cjs');
const items=require('../shared/items.js');
const gray=require('./gray-economy.cjs');
const playable=roster.filter(u=>!u.pveOnly&&[1,2,3].includes(u.cost));
const byId=new Map(playable.map(u=>[u.id,u]));
const mastery=require('../shared/team-mastery.js');
const COST_WEIGHTS=[[20,mastery.ODDS[1],mastery.ODDS[2],mastery.ODDS[3]]];
const EXP_TO_NEXT={1:5,2:5,3:6,4:6,5:7,6:7,7:8,8:8,9:9,10:9,11:9,12:10,13:10,14:11,15:11,16:12,17:13,18:14,19:15};
const POOL_CAP={1:18,2:15,3:12};
const pick=arr=>arr[crypto.randomInt(arr.length)];
const copyValue=o=>3**(o.star-1);
const isValidItem=id=>typeof id==='string'&&!!items.all[id]&&!items.all[id].bound;
const itemSellPrice=id=>isValidItem(id)&&id!==items.REMOVER?(items.all[id].basic?2:5):0;
const costOf=id=>byId.get(id)?.cost||0;
const saleUnitValue=o=>o.star===1?costOf(o.characterId):Math.ceil(costOf(o.characterId)*copyValue(o)/2);
const blank=()=>({credits:5,level:1,exp:0,teamMastery:mastery.empty(),shop:[],locked:false,owned:[],items:[],overflowItems:[],pendingUnits:[],nextUid:1,lastIncomeRound:1,settled:[],earned:[],augmentIds:[],purpleShopCount:0,purplePaidRerolls:0,purpleTarget:null,purpleShopRoundCount:0,purpleForgeCount:0});
function makeInitial(){
 const a=blank();
 const starter=pick(playable.filter(u=>u.cost===1));
 a.owned.push({uid:a.nextUid++,characterId:starter.id,star:1,location:'board',x:1,y:1,items:[]});
 refreshShop(a,true);
 return a;
}
function eligible(a){
 return playable.filter(u=>{
  let copies=a.owned.filter(o=>o.characterId===u.id).reduce((n,o)=>n+copyValue(o),0);
  copies+=a.pendingUnits.filter(o=>o.characterId===u.id).reduce((n,o)=>n+copyValue(o),0);
  copies+=a.shop.filter(id=>id===u.id).length;
  return copies<POOL_CAP[u.cost];
 });
}
function weightedInfusionPick(pool,ids){
 const active=(ids||[]).map(id=>CARDS.blue.find(c=>c.id===id)).filter(Boolean);
 const weights=pool.map(u=>Math.min(2,active.reduce((w,c)=>w*((c.targetType==='role'?u.role===c.target:u.affiliations.includes(c.target))?1.1:1),1)));
 const total=weights.reduce((sum,w)=>sum+w,0);let roll=crypto.randomInt(1000000)/1000000*total;
 for(let i=0;i<pool.length;i++){roll-=weights[i];if(roll<0)return pool[i]}
 return pool.at(-1);
}
function oneShop(a){
 const pool=eligible(a);if(!pool.length)return null;
 const row=mastery.oddsAtRound(gray.ensure(a).round||1);
 const costs=[1,2,3].filter(k=>pool.some(u=>u.cost===k)&&row[k]>0);
 let roll=crypto.randomInt(costs.reduce((n,k)=>n+row[k],0)),cost=costs.at(-1);
 for(const k of costs){roll-=row[k];if(roll<0){cost=k;break}}
 return weightedInfusionPick(pool.filter(u=>u.cost===cost),a.infusionIds||[]).id;
}
function refreshShop(a,free=false){
 if(!free){if(a.credits<2)throw Error('리롤 크레딧 부족');a.credits-=2}
 gray.ensure(a).lockedShop=false;
 a.shop=[];
 for(let i=0;i<5;i++)a.shop.push(oneShop(a));
 if(a.augmentIds?.includes('P14')&&!free&&byId.has(a.purpleTarget)){
  a.purplePaidRerolls=(a.purplePaidRerolls||0)+1;
  if(a.purplePaidRerolls>=2*costOf(a.purpleTarget)+1){
   a.purplePaidRerolls=0;
   const desired=a.purpleTarget;
   if(desired&&eligible(a).some(u=>u.id===desired))a.shop[0]=desired;
   else a.purpleFreeReroll=(a.purpleFreeReroll||0)+1;
  }
 }
 if(a.augmentIds?.includes('P46')){
  a.purpleShopCount=(a.purpleShopCount||0)+1;
  if(a.purpleShopCount%3===1){
   const pool=eligible(a),row=mastery.oddsAtRound(gray.ensure(a).round||1);
   const strongest=Math.max(0,...[1,2,3].filter(k=>row[k]>0&&pool.some(u=>u.cost===k)));
   a.shop.push(strongest?pick(pool.filter(u=>u.cost===strongest)).id:oneShop(a));
  }else a.shop.push(oneShop(a));
 }
}
function addExp(a,n){
 if(!Number.isSafeInteger(n)||n<0)throw Error('잘못된 EXP');
 const oldLevel=a.level;
 a.exp+=n;
 while(a.level<20&&a.exp>=(EXP_TO_NEXT[a.level]||Infinity)){
  a.exp-=EXP_TO_NEXT[a.level];a.level++;
 }
 if(a.level===20)a.exp=0;gray.levelUp(a,oldLevel);
}
function giveItem(a,id){
 if(!isValidItem(id))throw Error('알 수 없는 아이템');
 if(a.items.length<12)a.items.push(id);else a.overflowItems.push(id);
}
function flushOverflow(a){
 while(a.items.length<12&&a.overflowItems.length)a.items.push(a.overflowItems.shift());
}
function benchCount(a){return a.owned.filter(o=>o.location==='bench').length}
function tryMerge(a){
 // Return every absorbed unit's gear; preserve the deployed survivor and its slot.
 for(let steps=0;steps<30;steps++){
  const grouped=new Map();
  for(const o of a.owned.filter(x=>x.star<3)){
   const key=o.characterId+'|'+o.star;
   if(!grouped.has(key))grouped.set(key,[]);
   grouped.get(key).push(o);
  }
  const triple=[...grouped.values()].find(group=>group.length>=3)?.slice(0,3);
  if(!triple)break;
  const survivor=triple.find(o=>o.location==='board')||triple[0];
  for(const other of triple)if(other!==survivor){
   // Equipped items are returned even if inventory is full.
   for(const item of other.items||[])giveItem(a,item);
  }
  a.owned=a.owned.filter(o=>!triple.includes(o)||o===survivor);
  survivor.star++;gray.afterMerge(a,survivor.star);
 }
}
function acceptPending(a){
 let changed=true;
 while(changed){
  changed=false;
  for(let i=0;i<a.pendingUnits.length;i++){
   const u=a.pendingUnits[i];
   const canMerge=a.owned.filter(o=>o.characterId===u.characterId&&o.star===u.star).length>=2&&u.star<3;
   if(benchCount(a)>=8&&!canMerge)continue;
   a.pendingUnits.splice(i,1);a.owned.push(u);tryMerge(a);changed=true;break;
  }
 }
 flushOverflow(a);
}
function grantUnit(a,id,star=1,gear=[]){
 if(!byId.has(id)||![1,2,3].includes(star))throw Error('잘못된 실험체 보상');
 if(!Array.isArray(gear)||gear.length>(id==='priya'?3:4)||gear.some(x=>!isValidItem(x)||x===items.REMOVER))throw Error('잘못된 장비 보상');
 const slots=(a.augmentIds?.includes('P09')?4:3)-(id==='priya'?1:0);
 const o={uid:a.nextUid++,characterId:id,star,location:'bench',x:null,y:null,items:gear.slice(0,slots)};
 for(const extra of gear.slice(slots))giveItem(a,extra);
 a.pendingUnits.push(o);acceptPending(a);
 return o.uid;
}
function settleItemKillCredits(a,round,slot,count){
 if(!a||!Number.isSafeInteger(count)||count<=0||count>1000)return false;
 return grant(a,{type:'credits',value:count},`r${round}:item-kill:${slot}`);
}
function grant(a,reward,key){
 if(a.settled.includes(key))return false;
 if(a.settled.length>400)a.settled.shift();
 // Validate before recording the idempotency key.
 if(reward.extraBasics&&(!Array.isArray(reward.extraBasics)||reward.extraBasics.some(i=>!items.baseNames[i])))throw Error("추가 재료 오류");
 if(reward.extraCopies!=null&&(!Number.isInteger(reward.extraCopies)||reward.extraCopies<0||reward.extraCopies>2||reward.type!=="unit"))throw Error("추가 실험체 오류");
 switch(reward.type){
  case 'credits': if(!Number.isInteger(reward.value)||reward.value<0||reward.value>1000)throw Error('보상 크레딧 오류');a.credits+=reward.value;break;
  case 'exp': if(!Number.isInteger(reward.value)||reward.value<0||reward.value>1000)throw Error('보상 EXP 오류');addExp(a,reward.value);break;
  case 'complete': {
   const id=items.recipes[reward.value]?.[0];if(!id)throw Error('완성템 보상 오류');
   giveItem(a,id);break;
  }
  case 'basic':{const id=items.baseNames[reward.value];if(!id)throw Error('기본템 보상 오류');giveItem(a,id);break}
  case 'unit':{
   if(!byId.has(reward.value)||![1,2,3].includes(reward.star))throw Error('실험체 보상 오류');
   grantUnit(a,reward.value,reward.star);
   if(reward.bonusBasic!==undefined){
    const id=items.baseNames[reward.bonusBasic];if(!id)throw Error('추가 재료 오류');giveItem(a,id);
   }
   break;
  }
  case 'selection':{
   if(!isValidItem(reward.item))throw Error('선점 장비 오류');
   grantUnit(a,reward.characterId,reward.star||1,[reward.item]);break;
  }
  default:throw Error('알 수 없는 보상 유형');
 }
 for(const i of reward.extraBasics||[])giveItem(a,items.baseNames[i]);for(let i=0;i<(reward.extraCopies||0);i++)grantUnit(a,reward.value,1);
 a.settled.push(key);a.earned.push({key,reward});if(a.earned.length>40)a.earned.shift();
 return true;
}
function roundIncome(a,round){
 if(round<=a.lastIncomeRound)return false;
 const extraExp=gray.beforeNextRound(a);
 const interest=Math.min(3,Math.floor(a.credits/10));
 gray.ensure(a).round=round;
 a.credits+=5+interest;const oldLevel=a.level;addExp(a,4);if(extraExp&&a.level===oldLevel){gray.ensure(a).noLevelRounds=0;addExp(a,extraExp);}
 if(!a.locked)refreshShop(a,true);
 if(a.augmentIds?.includes('P09')){a.purpleShopRoundCount=(a.purpleShopRoundCount||0)+1;if(a.purpleShopRoundCount%3===0&&a.purpleShopRoundCount<=15){const made=items.recipes[crypto.randomInt(items.recipes.length)]?.[0];if(made)giveItem(a,made);}}
 if(round%5===0)giveItem(a,items.REMOVER);
 a.lastIncomeRound=round;gray.afterIncome(a,round,interest);acceptPending(a);
 return true;
}
function ownTeam(a){
 return a.owned.filter(o=>o.location==='board').map(o=>({ownedId:o.uid,characterId:o.characterId,star:o.star,x:o.x,y:o.y,items:o.items.slice()}))}
function reserveTeam(a){return (a?.owned||[]).filter(o=>o.location==='bench').slice(0,8).map(o=>({ownedId:o.uid,characterId:o.characterId,star:o.star,items:[...o.items]}))} 
// P10: equipment belongs to the empty tile's temporary soldier; reclaim only when the tile is occupied.
function reconcileSoldierItems(a){for(const [key,name] of Object.entries(a.soldierItems||{})){if(!a.augmentIds?.includes('P10')||a.owned.some(o=>o.location==='board'&&`${o.x},${o.y}`===key)){delete a.soldierItems[key];giveItem(a,name)}}}
function purpleChoices(p){
 const c=p.purpleChoice||{},board=(p.assets?.owned||[]).filter(o=>o.location==='board');
 for(const [kind,limit] of [['chimeraId',4],['synthesisId',4]])if(c[kind]!=null&&!board.slice(0,limit).some(o=>String(o.uid)===String(c[kind])))delete c[kind];
 return {...c,soldierItems:{...(p.assets?.soldierItems||{})}};
}
function affiliationCount(p,name){
 const board=p.team||[],unique=new Map(board.map(u=>[u.characterId,u]));
 const choice=purpleChoices(p).synthesisId,selected=(p.augments||[]).includes('P33')&&choice!=null?board.find(u=>String(u.ownedId)===String(choice)):null;
 if(selected)unique.set(selected.characterId,selected);
 return [...unique.values()].reduce((sum,u)=>sum+(byId.get(u.characterId)?.affiliations?.includes(name)?(selected===u?Math.min(3,u.star):1):0),0);
}
// Atomic direct shop placement. A purchase that merges keeps the normal survivor
// and its location; a non-merge purchase can replace an occupied tile if bench has room.
function buyToBoard(a,body){
 const draft=structuredClone(a),i=body.index,{x,y}=body;
 if(!Number.isInteger(i)||i<0||i>=draft.shop.length||!Number.isInteger(x)||x<0||x>2||!Number.isInteger(y)||y<0||y>2)throw Error('상점 또는 배치 위치 오류');
 const id=draft.shop[i],base=costOf(id);
 if(!id||!base||id!==body.characterId)throw Error('상점 상품이 변경되었습니다.');
 const cost=gray.buyCost(draft,id,i,base);
 if(draft.credits<cost)throw Error('크레딧 부족');
 const merge=draft.owned.filter(o=>o.characterId===id&&o.star===1).length>=2;
 if(merge){
  action(draft,'buy',{index:i});
 }else{
  const occupied=draft.owned.find(o=>o.location==='board'&&o.x===x&&o.y===y);
  if(occupied&&benchCount(draft)>=8)throw Error('벤치 부족');
  if(!occupied&&draft.owned.filter(o=>o.location==='board').length>=(draft.augmentIds?.includes('P01')?4:3))throw Error('출전 인원 제한');
  if(occupied)Object.assign(occupied,{location:'bench',x:null,y:null});
  const uid=draft.nextUid++;
  draft.owned.push({uid,characterId:id,star:1,location:'board',x,y,items:[]});
  draft.credits-=cost;draft.shop[i]=null;gray.afterBuy(draft,uid,cost);
  tryMerge(draft);acceptPending(draft);
 }
 reconcileSoldierItems(draft);
 // Commit only after every check/hook succeeds; keep the outer assets object stable.
 Object.assign(a,draft);return a;
}
function action(a,cmd,body={}){
 // Calls are serialized in the single-process HTTP server. Validate first, mutate once.
 const locate=()=>{const o=a.owned.find(x=>x.uid===Number(body.uid));if(!o)throw Error('보유하지 않은 실험체');return o};
 if(cmd==='buy-board')return buyToBoard(a,body);
 if(cmd==='buy'){
  const i=Number(body.index);if(!Number.isInteger(i)||i<0||i>=a.shop.length)throw Error('상점 위치 오류');
  const id=a.shop[i],baseCost=costOf(id),cost=gray.buyCost(a,id,i,baseCost);if(!id||!baseCost)throw Error('이미 팔린 상품');
  if(a.credits<cost)throw Error('크레딧 부족');
  const possibleMerge=a.owned.filter(o=>o.characterId===id&&o.star===1).length>=2;
  if(benchCount(a)>=8&&!possibleMerge)throw Error('벤치 부족');
  a.credits-=cost;a.shop[i]=null;const uid=grantUnit(a,id,1);gray.afterBuy(a,uid,cost);
 }else if(cmd==='reroll'){if(a.purpleFreeReroll>0){a.purpleFreeReroll--;refreshShop(a,true)}else if(gray.takeFreeReroll(a))refreshShop(a,true);else{refreshShop(a);gray.afterReroll(a,true)}}
 else if(cmd==='lock')a.locked=!a.locked;
 else if(cmd==='invest'){
  if(a.level===20||a.credits<2)throw Error('숙련도 투자 불가');
  const old=a.level;a.credits-=2;addExp(a,2);gray.afterInvest(a,old);
 }else if(cmd==='team-stat'){
  a.teamMastery=mastery.increase(a.teamMastery,a.level,body.stat);
 }else if(cmd==='team-reset'){
  const current=mastery.validate(a.teamMastery,a.level);if(!mastery.used(current)||a.credits<mastery.RESET_COST)throw Error('팀 강화 초기화 불가');a.credits-=mastery.RESET_COST;a.teamMastery=mastery.empty();
 }else if(cmd==='sell-unit'){
  const u=locate();a.credits+=saleUnitValue(u);
  for(const item of u.items||[])giveItem(a,item);
  a.owned.splice(a.owned.indexOf(u),1);gray.afterSell(a,u);acceptPending(a);
 }else if(cmd==='deploy'){
  const u=locate(),x=Number(body.x),y=Number(body.y);
  if(!Number.isInteger(x)||x<0||x>2||!Number.isInteger(y)||y<0||y>2)throw Error('좌표 오류');
  const existing=a.owned.find(o=>o!==u&&o.location==='board'&&o.x===x&&o.y===y);
  if(u.location!=='board'&&a.owned.filter(o=>o.location==='board').length>=(a.augmentIds?.includes('P01')?4:3)&&!existing)throw Error('출전 인원 제한');
  if(existing){existing.location='bench';existing.x=null;existing.y=null}
  u.location='board';u.x=x;u.y=y;
  acceptPending(a);
 }else if(cmd==='bench-swap'){
  const u=locate(),v=a.owned.find(o=>o.uid===Number(body.otherUid));if(!v||u===v||u.location!=='bench'||v.location!=='bench')throw Error('대기 실험체끼리만 위치를 교환할 수 있습니다.');
  const i=a.owned.indexOf(u),j=a.owned.indexOf(v);[a.owned[i],a.owned[j]]=[a.owned[j],a.owned[i]];
 }else if(cmd==='recall'){
  const u=locate();if(u.location!=='board')throw Error('배치되지 않은 유닛');
  if(benchCount(a)>=8)throw Error('벤치 부족');
  u.location='bench';u.x=null;u.y=null;acceptPending(a);
 }else if(cmd==='swap'){
  const a1=locate(),b1=a.owned.find(o=>o.uid===Number(body.otherUid));
  if(!b1)throw Error('다른 실험체를 찾을 수 없습니다');
  const pos1={location:a1.location,x:a1.x,y:a1.y},pos2={location:b1.location,x:b1.x,y:b1.y};
  Object.assign(a1,pos2);Object.assign(b1,pos1);
  acceptPending(a);
 }else if(cmd==='sell-item'){
  const i=Number(body.index);if(!Number.isInteger(i)||i<0||i>=a.items.length)throw Error('아이템 위치 오류');
  const item=a.items[i];if(item===items.REMOVER)throw Error('장비 분리기는 판매할 수 없습니다.');a.credits+=itemSellPrice(item);if((a.infusionIds||[]).includes('B013')){a.credits+=1;a.blueErebosSales=Math.min(10,(a.blueErebosSales||0)+1)}a.items.splice(i,1);flushOverflow(a);
 }else if(cmd==='craft'){
  const i=Number(body.index),j=Number(body.otherIndex);
  if(!Number.isInteger(i)||!Number.isInteger(j)||i===j||i<0||j<0||i>=a.items.length||j>=a.items.length)throw Error('조합 선택 오류');
  const combined=items.craft(a.items[i],a.items[j]);if(!combined)throw Error('조합 불가');
  for(const index of [i,j].sort((x,y)=>y-x))a.items.splice(index,1);
  giveItem(a,combined);gray.afterCraft(a);flushOverflow(a);
 }else if(cmd==='forge'){
  if(!a.augmentIds?.includes('P19'))throw Error('초월의 대장간 인퓨전이 필요합니다.');
  if((a.purpleForgeCount||0)>=2)throw Error('초월 장비는 게임당 최대 2개까지 제작할 수 있습니다.');
  const i=Number(body.index),j=Number(body.otherIndex),kind=body.kind;if(!['공격','주문','수호'].includes(kind))throw Error('잘못된 초월 장비 종류');
  if(!Number.isInteger(i)||!Number.isInteger(j)||i===j||i<0||j<0||i>=a.items.length||j>=a.items.length)throw Error('대장간 재료 위치 오류');
  const first=a.items[i],second=a.items[j];if(first===second||![first,second].every(n=>items.recipes.some(r=>r[0]===n)))throw Error('서로 다른 일반 완성 아이템 2개가 필요합니다.');
  const made='초월:'+kind;
  for(const index of [i,j].sort((x,y)=>y-x))a.items.splice(index,1);
  giveItem(a,made);a.purpleForgeCount=(a.purpleForgeCount||0)+1;flushOverflow(a);
 }else if(cmd==='equip-soldier'){
  if(!a.augmentIds?.includes('P10'))throw Error('제왕의 군대 인퓨전이 필요합니다.');
  const x=body.x,y=body.y,i=body.index,key=`${x},${y}`,name=a.items[i];
  if(![x,y].every(v=>Number.isInteger(v)&&v>=0&&v<3)||!Number.isInteger(i)||!isValidItem(name)||name===items.REMOVER||items.bloodInfo?.(name))throw Error('병사 장비 또는 위치가 잘못되었습니다.');
  if(a.owned.some(o=>o.location==='board'&&o.x===x&&o.y===y))throw Error('빈 칸에만 병사 장비를 지정할 수 있습니다.');
  a.soldierItems??={};if(a.soldierItems[key])throw Error('병사 장비는 한 칸만 가능합니다.');
  a.soldierItems[key]=name;a.items.splice(i,1);flushOverflow(a);
 }else if(cmd==='equip'){
  const u=locate(),i=Number(body.index),name=a.items[i];
  if(!Number.isInteger(i)||!isValidItem(name))throw Error('장비가 없습니다');
  if(name===items.REMOVER){const removable=u.items.slice();if(!removable.length)throw Error('회수할 장비가 없습니다.');a.items.splice(i,1);u.items=[];for(const n of removable)giveItem(a,n);flushOverflow(a);return a;}
  if(items.bloodInfo?.(name)&&u.characterId!=='justina')throw Error('혈색반월은 유스티나 전용');
  const eq=u.items, blood=eq.findIndex(n=>items.bloodInfo?.(n));
  if(items.all[name].purpleForge&&eq.some(n=>items.all[n]?.purpleForge))throw Error('실험체당 초월 장비 1개만 장착 가능합니다.');
  if(items.bloodInfo(name)&&blood>=0)throw Error('혈색반월은 중복 장착할 수 없습니다.');
  if(blood>=0){
   const absorb=items.craft(eq[blood],name);
   if(absorb){eq[blood]=absorb;a.items.splice(i,1);flushOverflow(a);return a;}
  }
  const j=items.all[name].basic?eq.findIndex(n=>items.all[n]?.basic):-1;
  if(j>=0){
   const made=items.craft(eq[j],name);if(!made)throw Error('장비 조합 실패');
   eq[j]=made;gray.afterCraft(a);
  }else{if(eq.length>=(a.augmentIds?.includes('P09')?4:3)-(u.characterId==='priya'?1:0))throw Error('장비 슬롯 제한');eq.push(name)}
  a.items.splice(i,1);flushOverflow(a);
 }else throw Error('알 수 없는 경제 명령');
 reconcileSoldierItems(a);return a;
}
module.exports={makeInitial,action,roundIncome,grant,settleItemKillCredits,grantUnit,giveItem,ownTeam,reserveTeam,addExp,itemSellPrice,saleUnitValue,EXP_TO_NEXT,reconcileSoldierItems,purpleChoices,affiliationCount};
