'use strict';
const a=require('node:assert/strict'),r=require('../js/server/round-rules.cjs'),e=require('../js/server/match-economy.cjs'),m=require('../js/shared/team-mastery.js'),au=require('../js/server/match-auction.cjs'),d=require('../js/shared/game-data.js'),{roster}=require('../js/shared/roster.js'),{CombatEngine}=require('../js/shared/combat-engine.js');
const order=['shop','auction','boss','selection','pvp'];a.deepEqual(Array.from({length:21},(_,i)=>r.roundKind(i+1,order)),['farm','pvp','farm','pvp','supply','pvp','shop','pvp','auction','farm','boss','pvp','selection','farm','pvp','supply','farm','pvp','pvp','auction','pvp']);
a.equal(r.pvpHpDamage(2),6);a.equal(r.pvpHpDamage(21),30);a.equal(r.pvpHpDamage(40),40);
for(const c of [1,2,3]){const x=e.makeInitial(),id=roster.find(z=>z.cost===c&&!z.pveOnly).id;x.credits=100;x.augmentIds=['P14'];e.action(x,'reroll',{});a.equal(x.purplePaidRerolls,0);x.purpleTarget=id;for(let j=0;j<2*c;j++)e.action(x,'reroll',{});a.equal(x.purplePaidRerolls,2*c);x.purpleFreeReroll=1;e.action(x,'reroll',{});a.equal(x.purplePaidRerolls,2*c);e.action(x,'reroll',{});a.equal(x.purplePaidRerolls,0);a.equal(x.shop[0],id);}
for(const k of [1,6,11,16,21])a.equal(Object.values(m.oddsAtRound(k)).reduce((x,y)=>x+y,0),100);
for(let j=0;j<20;j++){const lots=au.buildFinalLots();a.equal(lots.length,4);a.notEqual(lots[0].reward.item,lots[1].reward.item);a.equal(lots[2].reward.cost,3);a.equal(au.open(0,lots).lots.length,4);}
for(const x of roster.filter(x=>!x.pveOnly&&x.cost>0)){const stats=[1,2,3].map(s=>d.baseStatsAt(x,s));a.ok(stats[1].hp>stats[0].hp&&stats[2].hp>stats[1].hp);for(const z of stats)a.ok(Object.values(z).every(Number.isFinite));}
const entry=(id)=>({characterId:id,x:2,y:1,star:1});
for(const [id,limit] of [['aya',80],['wild_bear',60]]){const b=new CombatEngine({teamA:[entry('aya')],teamB:[entry(id)]});b.start();for(const u of b.runtime.units){u.nextAttack=100;u.nextMove=100;u.ccUntil=100;}const res=b.run();a.ok(Math.abs(res.time-limit)<.11,JSON.stringify({id,time:res.time}));}
console.log('M11-20 schedule, damage, shop progression, P14, final auction, stat growth and overtime PASS');
