'use strict';
const assert=require('node:assert/strict'), {CombatEngine}=require('../js/shared/combat-engine.js'),D=require('../js/shared/game-data.js'),E=require('../js/server/match-economy.cjs'),I=require('../js/shared/items.js');
const U=(characterId,ownedId,x,y,items=[],star=2)=>({characterId,ownedId,x,y,star,items});
const tank=[U('marcus',1,2,0,['가디언 슈트']),U('garnet',2,2,1,['미스릴 크롭']),U('mirka',3,2,2,['배틀 슈트']),U('eleven',4,1,1,['철사'])];
const config={teamA:tank,teamB:tank,seed:22,masteryA:3,masteryB:3,augmentsA:['P01'],augmentsB:['P01']};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const own=(e)=>e.runtime.units.filter(u=>u.team==='A');
const start=c=>{const e=new CombatEngine({...config,...c});e.start();return e};
{
 const e=start({});assert.equal(own(e).length,4);
 const untouched=start({augmentsA:[],augmentsB:[],teamA:tank.slice(0,3),teamB:tank.slice(0,3)});
 for(const u of own(e)){const stat=u.main;const value=stat==='atk'?e.runtime.currentAtk(u):e.runtime.currentAmp(u);near(value,u[stat]*.9);assert.ok(u.equipment.length===1);assert.notEqual(u.purpleNoRole,true)}
 assert.ok(own(untouched).length===3);assert.equal(own(e)[3].penFlat,8);
}
{
 const e=start({teamA:tank.slice(0,3),augmentsA:['P10'],purpleChoices:{A:{soldierItems:{'0,0':'철사'}}}});
 const army=own(e).filter(u=>u.purpleDummy);assert.equal(army.length,6);assert.ok(army.every(u=>u.characterId==='live_soldier'&&u.role==='소환수'&&u.aff.length===0&&Object.keys(u.coefficients).length===0));assert.equal(new Set(army.map(u=>u.id)).size,6);assert.ok(army.some(u=>u.penFlat===8));assert.ok(army.every(u=>u.as===.65));
}
{
 const e=start({teamA:[U('aya',1,2,1)],teamB:[U('rio',2,2,1)],augmentsA:['P29'],augmentsB:[]});const a=own(e)[0],b=e.runtime.units.find(u=>u.team==='B');b.hp=b.maxHp*.14;e.runtime.damage(a,b,1,'basic',false);assert.ok(b.dead);assert.ok(a.purpleExecutorUntil>e.runtime.time);assert.ok(e.drainEvents().some(x=>x.type==='augment'&&x.id==='P29'));
}
{
 const a=E.makeInitial(),moon=I.craft('혈색반월','검집');a.owned=[{uid:1,characterId:'justina',star:1,location:'bench',items:[moon]}];a.items=[I.REMOVER];E.action(a,'equip',{uid:1,index:0});assert.deepEqual(a.owned[0].items,[]);assert.ok(a.items.includes(moon));assert.equal(I.displayName(moon),'혈색반월 +1');
}
assert.equal(D.roleRules.탱커.damageReduction,.1);assert.deepEqual(D.coefficients.garnet.basicReduce,[.08,.12,.20]);assert.equal(D.skillRules.marcus.period,12);
const teams=[
 tank,[U('hyunwoo',1,2,0,['배틀 슈트']),U('elena',2,2,1,['가디언 슈트']),U('eleven',3,2,2,['미스릴 크롭']),U('marcus',4,1,1,['가디언 슈트'])],
 [U('hart',1,2,0,['가디언 슈트']),U('johann',2,2,1,['미스릴 크롭']),U('charlotte',3,0,1,['임세티']),U('leny',4,1,1,['배틀 슈트'])],
 [U('rio',1,0,0,['레이더']),U('aya',2,0,1,['레가투스']),U('haze',3,0,2,['임세티']),U('marcus',4,2,1,['가디언 슈트'])]
];
let max=0,over=0,total=0;
for(const a of teams)for(const b of teams)for(let seed=1;seed<=10;seed++){
 const r=new CombatEngine({...config,teamA:a,teamB:b,seed}).run();assert.ok(r.battleOver&&Number.isFinite(r.time)&&r.time<=80);max=Math.max(max,r.time);over+=r.time>=60;total++;
}
console.log('M11-22 RELEASE PASS: 4-unit stats/gear, dedicated soldiers, execution, exact blood recovery, tank stats; '+total+' 4v4 battles; max '+max.toFixed(2)+'s; >=60s '+over);
