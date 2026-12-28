'use strict';
const A=require('node:assert/strict');
const E=require('../js/server/match-economy.cjs');
const G=require('../js/server/gray-economy.cjs');
const {CombatEngine}=require('../js/shared/combat-engine.js');
const near=(a,b)=>A.ok(Math.abs(a-b)<1e-7, a+' vs '+b);
const trio=[{characterId:'mirka',star:2,x:2,y:1,items:[]},{characterId:'piolo',star:2,x:1,y:0,items:[]},{characterId:'echion',star:2,x:0,y:2,items:[]}];
const enemy=[{characterId:'marcus',star:2,x:2,y:1,items:[]}];
function state(ids,flip){const side=flip?'B':'A',e=new CombatEngine({teamA:flip?enemy:trio,teamB:flip?trio:enemy,augmentsA:flip?[]:ids,augmentsB:flip?ids:[],round:16,seed:42});e.start();return e.runtime.units.filter(u=>u.team===side)}
for(const side of [false,true]){
 const base=state([],side),tuned=state(['P04'],side);
 for(let i=0;i<3;i++){near(base[i].alleyRear,.4);near(tuned[i].alleyRear,.4);A.equal(base[i].role,tuned[i].role);A.deepEqual(base[i].aff,tuned[i].aff)}
 near(tuned[0].purple.allRoles.assassin,.25);near(tuned[1].purple.allRoles.assassin,.25);near(tuned[2].purple.allRoles.assassin,0);
 // native tank remains native; additional warrior and supporter give HP +3.75%.
 near(tuned[0].maxHp/base[0].maxHp,1+.1*.25+.05*.25);
}
const fresh=ids=>{const a=E.makeInitial();a.credits=100;a.augmentIds=ids;a.infusionIds=ids;return a};
let a=fresh(['P09']);for(let r=2;r<=22;r++){E.roundIncome(a,r);A.equal(a.purpleShopRoundCount,r-1);const items=require('../js/shared/items.js');const n=[...a.items,...a.overflowItems].filter(i=>items.all[i]&&!items.all[i].basic&&i!==items.REMOVER).length;A.equal(n,Math.min(5,Math.floor((r-1)/3)))}
a=fresh(['P46']);for(let i=1;i<=9;i++){E.action(a,'reroll');A.equal(a.shop.length,6);if(i%3===1)A.equal(require('../js/shared/roster.js').byId[a.shop[5]].cost,3)}
a=fresh(['G017','G036']);a.shop=['aya','aya',null,null,null];G.data(a).lockedShop=true;A.equal(G.buyCost(a,'aya',0,3),0);
a=fresh(['G058']);const initial=a.credits;G.afterMerge(a,2);G.afterMerge(a,3);A.equal(a.credits-initial,4);
console.log('M11-21 candidate: P04 alley both sides, P09 cap, P46 cycle, gray discount/merge PASS');
