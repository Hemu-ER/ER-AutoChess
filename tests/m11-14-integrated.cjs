'use strict';
const assert=require('node:assert/strict');
const {pairSurvivors}=require('../js/server/round-rules.cjs');
const econ=require('../js/server/match-economy.cjs');
const items=require('../js/shared/items.js');
const {CombatEngine}=require('../js/shared/combat-engine.js');
const bots=require('../js/server/match-bots.cjs');
let checks=0;const eq=(a,b,m)=>{assert.equal(a,b,m);checks++};const ok=(a,m)=>{assert.ok(a,m);checks++};
for(let n=2;n<=8;n++){
 const players=Array.from({length:n},(_,slot)=>({slot})),hp=players.map(()=>100),h={encounters:[],lastOpponents:{},byeCounts:{}};const count=n%2?n:n-1;
 for(let r=0;r<count*2;r++){
  const p=pairSurvivors(players,hp,()=>.47,h);eq(p.reset,r===count,'reset only after full cycle');if(p.reset){h.encounters=[];h.byeCounts={}}h.pairPlan=p.plan;const used=new Set();
  for(const [a,b] of p.pairs){const k=[a.slot,b.slot].sort((x,y)=>x-y).join(':');ok(!h.encounters.includes(k),'new opponents');ok(!used.has(a.slot)&&!used.has(b.slot),'unique slot');used.add(a.slot);used.add(b.slot);h.encounters.push(k);h.lastOpponents[a.slot]=b.slot;h.lastOpponents[b.slot]=a.slot;}
  if(p.bye){ok(!used.has(p.bye.slot));used.add(p.bye.slot);h.byeCounts[p.bye.slot]=(h.byeCounts[p.bye.slot]||0)+1;}eq(used.size,n);
  if(r%count===count-1){eq(h.encounters.length,n*(n-1)/2);if(n%2)for(const v of Object.values(h.byeCounts))eq(v,1,'fair bye');}
 }
}
const a=econ.makeInitial();a.owned[0].characterId='justina';a.owned[0].items=['검집','금팔찌','혈색반월'];econ.roundIncome(a,5);eq(a.items.filter(i=>i===items.REMOVER).length,1);econ.roundIncome(a,5);eq(a.items.filter(i=>i===items.REMOVER).length,1);const i=a.items.indexOf(items.REMOVER);assert.throws(()=>econ.action(a,'sell-item',{index:i}));eq(items.craft(items.REMOVER,'검집'),null);econ.action(a,'equip',{uid:a.owned[0].uid,index:i});eq(a.owned[0].items.join(','),'혈색반월');ok(a.items.includes('검집')&&a.items.includes('금팔찌'));ok(!a.items.includes(items.REMOVER));econ.roundIncome(a,10);ok(a.items.includes(items.REMOVER));
const unit=characterId=>({characterId,star:1,x:1,y:1,items:[]});const e=new CombatEngine({teamA:[unit('aya')],teamB:[unit('chloe')],seed:123,round:2});e.start();const src=e.runtime.units.find(u=>u.team==='A'),chloe=e.runtime.units.find(u=>u.name==='클로에'),nina=e.runtime.units.find(u=>u.role==='소환수');ok(nina,'Nina exists');chloe.skill.lifeShareMode='chloe';src.critChance=0;chloe.skill.shield=0;const before=chloe.hp+nina.hp;const damageBefore=src.damage.basic||0;e.runtime.damage(src,chloe,100,'basic',true,{guardable:false,skipHooks:true});ok(Math.abs((src.damage.basic-damageBefore)-(before-chloe.hp-nina.hp))<1e-6,'shared damage total');ok(src.damage.basic>60,'shared transfer credited');
const assets=econ.makeInitial();assets.owned=[{uid:1,characterId:'aya',star:1,location:'board',x:0,y:0,items:[]},{uid:2,characterId:'aya',star:1,location:'board',x:0,y:1,items:[]},{uid:3,characterId:'rio',star:1,location:'board',x:0,y:2,items:[]}];assets.shop=['aya',null,null,null,null];assets.credits=30;const p={slot:0,assets,augments:[],roundReady:false};const r={game:{phase:'prep',round:8,hp:[100],endsAt:Date.now()+60000}};const act=bots.nextAction(r,p);eq(act[0],'economy');eq(act[1].cmd,'buy');eq(act[1].characterId,'aya');p.augments=['P01'];assets.owned.push({uid:4,characterId:'rozzi',star:1,location:'bench',items:[]});eq(bots.nextAction(r,p)[1].cmd,'deploy');
console.log('M11-14 targeted PASS:',checks,'checks (round robin, remover, shared damage, bot utility)');
