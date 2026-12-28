'use strict';
const assert=require('node:assert/strict'),{CombatEngine}=require('../js/shared/combat-engine'),db=require('../js/shared/items'),data=require('../js/shared/game-data');
const ent=(id,items=[],x=0,y=1,ownedId=1)=>({characterId:id,star:2,items,x,y,ownedId});
const start=(a,b,extra={})=>{const e=new CombatEngine({teamA:a,teamB:b,seed:77,arenaRegion:'lab',...extra});e.start();return e};
const near=(a,b)=>assert(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const fixture=(gear=[],defGear=[],extra={})=>{const e=start([ent('rio',gear)],[ent('aya',defGear)],extra),[a,b]=e.runtime.units;for(const u of [a,b]){u.hp=u.maxHp=100000;u.def=0;u.critChance=0;u.nextAttack=u.nextMove=u.ccUntil=1e6}return {e,a,b}};
const hit=(e,a,b,kind='basic',fixed=false)=>e.runtime.damage(a,b,100,kind,fixed,{skipHooks:true});
let count=0;
// B: Blade Boots, Battle Suit distance, Dragon & Iron percent pen. 
{const {e,a,b}=fixture(['블레이드 부츠']);hit(e,a,b,'skill');near(a.itemEffects['블레이드 부츠'].until,2);count++}
for(const distance of [1,2,3,4,5]){const {e,a,b}=fixture([],['배틀 슈트']);a.x=0;b.x=distance;near(hit(e,a,b,'skill'),100*(distance<=3?1-distance*.05:1));count++}
for(const n of ['용의 비늘','아이언 메이든']){const {e,a,b}=fixture([n]);b.def=200;near(hit(e,a,b,'skill'),10000/(100+(200-a.penFlat)*.85));count++}
// Shooting Star separate target debuff and bounded stacks.
{const {e,a,b}=fixture(['슈팅스타의 자켓']);for(let i=0;i<3;i++)hit(e,a,b,'basic');assert.equal(a.itemEffects['슈팅스타의 자켓'].targets[b.id].count,2);count++}
// Crit-stack effect uses basic criticals, not arbitrary skill hits.
for(const n of ['천룡잠','화령장','레가투스']){const {e,a,b}=fixture([n]);a.critChance=1;hit(e,a,b,'skill');assert.equal(a.itemEffects[n].count,0);for(let i=0;i<6;i++)hit(e,a,b);assert.equal(a.itemEffects[n].count,data.itemRules.critStacks[n].max);count++}
{const {e,a,b}=fixture(['블래스터 헬멧']);hit(e,a,b);assert.equal(a.itemEffects['블래스터 헬멧'].readyAt,5);const before=b.hp;hit(e,a,b);near(before-b.hp,100);count++}
{const {e,a,b}=fixture(['타이탄 아머']);a.maxHp=a.originalMaxHp+1000;hit(e,a,b);assert.equal(a.itemEffects['타이탄 아머'].readyAt,2);count++}
{const e=start([ent('rio',['운명의 주사위','운명의 주사위'])],[ent('aya')]),u=e.runtime.units[0];near(u.critChance,.8);near(u.critDamage,2.1);count++}
// G052/G070/G071 are physical equipped items, not temporary copied equipment count. P24 inherits real gear.
{const e=start([ent('rio',['오토-암즈'],0,0,1),ent('aya',['임세티'],0,1,2),ent('marcus',['가디언 슈트'],2,2,3)],[ent('aya')],{augmentsA:['P24','G052','G070','G071']});const u=e.runtime.units[0];assert.equal(u.equipment.length,3);assert(u.blueShields?.some(s=>s.amount>0)||u.skill.shield>0);count++}
{const e=start([ent('rio',['오토-암즈'],0,0,1),ent('aya',[],0,1,2),ent('marcus',[],2,2,3)],[ent('aya')],{augmentsA:['P03','G052']});const v=e.runtime.units[1];assert(v.itemEffects['오토-암즈']);assert.equal(v.equipment.length,0);assert(!v.blueShields?.some(s=>s.amount>0));count++}
console.log('M11-21 conditional items and gray equipment links PASS:',count);
