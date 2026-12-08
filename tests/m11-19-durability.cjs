'use strict';
const assert=require('node:assert/strict');
const {roster,byId}=require('../js/shared/roster');
const d=require('../js/shared/game-data');
const {CombatEngine}=require('../js/shared/combat-engine');
const s=(characterId,x=2,y=1,star=2,items=[])=>({characterId,x,y,star,items});
const play=roster.filter(r=>r.cost>0&&!r.pveOnly);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
for(const r of play)for(const star of [1,2,3])for(const depth of [0,1,2]){
 const role=d.roleAt(r,depth),m=role.startsWith('원거리')?1.5:3;
 const e=new CombatEngine({teamA:[s(r.id,depth,1,star)],teamB:[s('wild_bear',2,1,star)]});
 const u=e.runtime.units[0];close(u.base.hp,r.baseStats.hp*d.growth.hp[star-1]*m);
 for(const k of ['atk','amp','def','as'])close(u.base[k],r.baseStats[k]*d.growth[k][star-1]);
}
for(const id of ['wild_bear'])close(d.baseStatsAt(byId[id]).hp,byId[id].baseStats.hp);
for(const depth of [0,2]){
 const e=new CombatEngine({teamA:[s('marcus',depth)],teamB:[s('wild_bear')]});e.start();
 const [u,v]=e.runtime.units;u.def=0;
 close(e.runtime.damage(v,u,100,'passive',false,{skipHooks:true}),depth===2?85:100);
 close(e.runtime.damage(v,u,100,'passive',true,{skipHooks:true}),100);
 close(e.runtime.damage(v,u,100,'passive',false,{skipHooks:true,fixedRatio:.5}),depth===2?92.5:100);
}
const melee=play.filter(r=>['전사','근거리 스킬','암살자'].includes(r.role)),ranged=play.filter(r=>r.role.startsWith('원거리'));
const stats={};let n=0,wins=0,draws=0;const times=[];
const gear=r=>r.main==='atk'?['오토-암즈','살라딘의 화살통','블래스터 헬멧']:['임세티','텔루리안 타임피스','용의 비늘'];
for(const m of melee)for(const r of ranged)if(m.cost===r.cost&&m.id!==r.id)for(const equipped of [false,true])for(const swap of [false,true]){
 const make=(u,depth)=>[s(u.id,depth,1,2,equipped?gear(u):[]),s('marcus',2,0),s('johann',0,2)];
 const a=make(m,2),b=make(r,0),e=new CombatEngine({teamA:swap?b:a,teamB:swap?a:b,masteryA:10,masteryB:10,seed:42});
 const result=e.run();assert.ok(result.battleOver&&result.time<=60.1);
 for(const u of result.units)assert.ok(Number.isFinite(u.hp)&&Number.isFinite(u.maxHp));
 const win=result.outcome===(swap?'B팀 승리':'A팀 승리');n++;wins+=win;draws+=result.time>=59.95;times.push(result.time);
 const g=stats[m.role]??={n:0,wins:0};g.n++;g.wins+=win;
}
times.sort((a,b)=>a-b);console.log(JSON.stringify({n,wins,timeout:draws,median:times[Math.floor(n/2)],roles:stats}));
