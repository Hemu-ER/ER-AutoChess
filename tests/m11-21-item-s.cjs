'use strict';
const assert=require('node:assert/strict'),{CombatEngine}=require('../js/shared/combat-engine.js'),econo=require('../js/server/match-economy.cjs'),boss=require('../js/server/match-boss.cjs');
const ent=(id,items=[],x=0,y=1)=>({characterId:id,items,x,y,star:2});
function start(a,b,extra={}){let e=new CombatEngine({teamA:a,teamB:b,seed:12345,arenaRegion:'lab',masteryA:1,masteryB:1,...extra});e.start();return e}
const get=(e,t,i=0)=>e.runtime.units.filter(u=>u.team===t)[i];const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
function settle(e,dt){for(const u of e.runtime.units){u.nextAttack=100;u.nextMove=100;u.ccUntil=100}for(let i=0;i<Math.round(dt/.05);i++)e.step()}
function aodai(gear,def,fixed=false,extra={},configure=()=>{}){let e=start([ent('aya'),ent('aya',[],0,0)],[ent('aya',gear)],extra),a=get(e,'A'),b=get(e,'B');b.def=def;b.maxHp=b.hp=100000;configure(a,b,e);let x=b.hp;e.runtime.damage(a,b,1000,'skill',fixed,{skipHooks:true});let immediate=x-b.hp;settle(e,3.15);return {immediate,total:x-b.hp}}
for(const def of [0,100,300])for(const fixed of [false,true]){
 let x=aodai([],def,fixed),y=aodai(['아오자이'],def,fixed);near(y.immediate,x.immediate*.8);near(y.total,x.total)
}
// A dead original attacker must not cancel already queued damage; allies keep the battle alive.
{const e=start([ent('aya'),ent('aya',[],0,0)],[ent('aya',['아오자이'])]),a=get(e,'A'),b=get(e,'B');b.hp=b.maxHp=100000;b.def=100;e.runtime.damage(a,b,1000,'skill',false,{skipHooks:true});a.dead=true;a.hp=0;settle(e,3.15);near(b.hp,99500)}
// A later defense change must not re-mitigate the already calculated deferred damage.
{const e=start([ent('aya')],[ent('aya',['아오자이'])]),a=get(e,'A'),b=get(e,'B');b.hp=b.maxHp=100000;b.def=100;e.runtime.damage(a,b,1000,'skill',false,{skipHooks:true});b.def=10000;settle(e,3.15);near(b.hp,99500)}
// Existing permanent and timed shields stay independent, refresh replaces only quiver's own layer.
{const e=start([ent('aya',['미스릴 퀴버','미스릴 퀴버'])],[ent('aya')]),a=get(e,'A'),b=get(e,'B');a.maxHp=a.hp=10000;b.maxHp=b.hp=100000;a.skill.shield=1000;a.blueShields.push({amount:200,end:5});
 const total=()=>a.skill.shield+a.blueShields.reduce((n,s)=>n+s.amount,0);
 const hit=()=>{for(let i=0;i<3;i++)e.runtime.damage(a,b,100,'basic',true,{skipHooks:true})};hit();near(total(),1800);assert.equal(a.blueShields.filter(s=>s.quiver).length,1);hit();near(total(),1800);
 e.runtime.damage(b,a,300,'basic',true,{skipHooks:true});near(total(),1500);a.skill.shield+=500;settle(e,1.1);near(total(),1500);assert.equal(a.blueShields.some(s=>s.quiver),false)
}
// Psyche kills only hostile non-wild non-summon units, once per instance even across resurrection.
{const e=start([ent('aya',['프시케의 칼날'])],[ent('aya')]),a=get(e,'A'),b=get(e,'B');e.runtime.damage(a,b,1e6,'skill',true);assert.equal(e.getResult().itemKillCredits.A,1);b.dead=false;b.hp=b.maxHp;e.runtime.damage(a,b,1e6,'skill',true);assert.equal(e.getResult().itemKillCredits.A,1);}
{const e=start([ent('aya',['프시케의 칼날'])],[ent('wild_bear')]),a=get(e,'A'),b=get(e,'B');e.runtime.damage(a,b,1e6,'skill',true);assert.equal(e.getResult().itemKillCredits.A,0)}
{const e=start([ent('aya',['프시케의 칼날'])],[ent('aya')]),a=get(e,'A'),b=get(e,'B');b.role='소환수';e.runtime.damage(a,b,1e6,'skill',true);assert.equal(e.getResult().itemKillCredits.A,0)}
{const a=econo.makeInitial(),c=a.credits;assert.equal(econo.settleItemKillCredits(a,5,0,2),true);assert.equal(a.credits,c+2);assert.equal(econo.settleItemKillCredits(a,5,0,2),false);assert.equal(a.credits,c+2);assert.equal(econo.settleItemKillCredits(a,6,0,0),false);assert.equal(econo.settleItemKillCredits(a,6,0,NaN),false);assert.equal(econo.settleItemKillCredits(a,6,0,1),true);assert.equal(a.credits,c+3)}
// Boss authoritative settlement is idempotent, includes the extra 1C.
{const a=econo.makeInitial(),c=a.credits,p={slot:0,assets:a,progress:{}},r={players:new Map([[0,p]]),game:{round:7,hp:{0:10},boss:{id:'boss_alpha',settled:false,results:{0:{won:true,itemKillCredits:1}}}}};assert.equal(boss.settle(r),true);assert.equal(a.credits,c+6);assert.equal(boss.settle(r),false);assert.equal(a.credits,c+6)}
const base={teamA:[ent('aya')],teamB:[ent('aya')]};
assert.throws(()=>new CombatEngine({...base,teamA:[ent('aya',['장비 분리기'])]}),/장비/);
assert.throws(()=>new CombatEngine({...base,reservesA:[ent('aya',['장비 분리기'])]}),/장비/);
assert.throws(()=>new CombatEngine({...base,purpleChoices:{A:{soldierItems:{'2,0':'장비 분리기'}}}}),/장비/);
// The legitimate inventory removal command remains allowed.
{const a=econo.makeInitial(),u=a.owned[0];u.items=['오토-암즈'];a.items=['장비 분리기'];econo.action(a,'equip',{uid:u.uid,index:0});assert.deepEqual(u.items,[]);assert.ok(a.items.includes('오토-암즈'))}
console.log('M11-21 S regression: post-defense delay / dead source / changed defense / independent shield refresh expiry / kill reward uniqueness / boss settlement / inventory-only tool PASS');
