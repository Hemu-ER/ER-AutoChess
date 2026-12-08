'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {CombatEngine}=require('../js/shared/combat-engine');
const {roster,byId}=require('../js/shared/roster');
const items=require('../js/shared/items');
const economy=require('../js/server/match-economy.cjs');
const {tier}=require('../js/server/match-research.cjs');
const added=roster.filter(r=>r.skin);
const subject=(id,x=2,y=1,star=1,gear=[])=>({characterId:id,x,y,star,items:gear});
function engine(A,B,other={}){const e=new CombatEngine({teamA:A,teamB:B,seed:42,...other});e.start();return e}
function close(a,b){assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)}
assert.equal(added.length,15);
assert.equal(roster.filter(r=>!r.pveOnly&&r.cost>0).length,53);
for(const r of added)for(const asset of [r.asset.sd,'assets/m10/shop-portraits/'+r.id+'.webp']){
 assert.equal(fs.readFileSync(path.join(__dirname,'..',asset)).toString('ascii',8,12),'WEBP');
}
assert.equal(tier('단검',3),1);assert.equal(tier('청부업자',3),2);
assert.equal(tier('사관후보생',1),0);
assert.equal(items.craft('천상의 메아리','혈색반월'),null);
assert.throws(()=>engine([subject('priya',1,1,2,['검집','금팔찌','화살통'])],[subject('aya')]));
for(const level of [1,10,20]){
 const e=engine([subject('priya')],[subject('aya')],{masteryA:level});
 close(e.runtime.units[0].amp,(105+10+level*2.5)*1.05);
}
for(const star of [1,2,3]){
 const e=engine([subject('daniel')],[subject('wild_bear',0),subject('charlotte',1,1,star)]);
 const [u,t,ward]=e.runtime.units;t.def=0;t.x=3;
 close(e.runtime.damage(u,t,100,'passive',false,{skipHooks:true}),143*(1-star*.1));
 ward.dead=true;close(e.runtime.damage(u,t,100,'passive',false,{skipHooks:true}),143);
}
const skillNames=['비약','그림자 가위','스틸레토','VF 방출','Change★','다 덤벼보라구!','애프터 서비스','니 스트라이크','독사의 칼날','회수','쌍절난격','쉐도우 볼','파도타기','팡뜨','개화의 선율'];
const casts=new Set(),durations=[];
const legacy=roster.filter(r=>r.cost>0&&!r.skin&&!r.pveOnly);
for(const [i,r] of added.entries())for(const star of [1,2,3])for(const level of [1,10,20])for(const load of [0,1,2]){
 const gear=load===0?[]:load===1?['검집','화살통']:r.main==='atk'?['오토-암즈','살라딘의 화살통','블래스터 헬멧']:['임세티','텔루리안 타임피스','용의 비늘'];
 const teamA=[subject(r.id,2,1,star,gear.slice(0,r.id==='priya'?2:3)),subject(added[(i+1)%15].id,1,0,star),subject(added[(i+4)%15].id,1,2,star)];
 const opponent=legacy.find(a=>a.cost===r.cost&&a.role===r.role)||legacy.find(a=>a.cost===r.cost);
 const teamB=[subject(opponent.id,2,1,star,gear),subject('aya',0,2,star),subject('hyunwoo',2,0,star)];
 const build=level===20?{hp:6,offense:6,def:6,as:2}:level===10?{hp:3,offense:3,def:3,as:1}:{hp:1};
 const e=engine(teamA,teamB,{masteryA:level,masteryB:level,teamMasteryA:build,teamMasteryB:build,seed:100+i*27+star*3+load});
 const result=e.run();assert.ok(result.battleOver&&result.time>0&&result.time<=60.1);durations.push(result.time);
 for(const u of result.units){assert.ok(Number.isFinite(u.hp)&&Number.isFinite(u.maxHp));for(const [name,source] of Object.entries(u.damageSources)){assert.ok(Number.isFinite(source.dealt));if(source.activations)casts.add(name)}}
}
for(const n of skillNames)assert.ok(casts.has(n),'missing cast '+n);
const formation=['emma','eleven','jan'].map((id,i)=>subject(id,i,i,3));
function replay(){return engine(formation,[subject('echion'),subject('eva',0,2),subject('piolo',1,0)],{augmentsA:['P09','P33']}).run()}
assert.deepEqual(replay(),replay());
assert.equal(replay().synergies.A.affiliations.사관후보생.tier,3);
durations.sort((a,b)=>a-b);
console.log('Content PASS:',durations.length,'matchups, all 15 actives, replay, dagger, aura, dedicated slot; median',durations[202].toFixed(2),'s, under 10s',durations.filter(t=>t<10).length,'target 20–35s',durations.filter(t=>t>=20&&t<=35).length,'timeout',durations.filter(t=>t>=59.95).length);
// A removed or sold Priya never drops the innate item. Both slot caps allow crafting in place.
for(const expanded of [false,true]){
 const a=economy.makeInitial();a.augmentIds=expanded?['P09']:[];
 const uid=economy.grantUnit(a,'priya');const count=expanded?3:2;
 for(let i=0;i<count;i++){economy.giveItem(a,'임세티');economy.action(a,'equip',{uid,index:0})}
 economy.giveItem(a,'용의 비늘');assert.throws(()=>economy.action(a,'equip',{uid,index:0}));assert.deepEqual(a.items,['용의 비늘']);
 economy.giveItem(a,items.REMOVER);economy.action(a,'equip',{uid,index:1});
 assert.deepEqual(a.owned.find(u=>u.uid===uid).items,[]);
 economy.action(a,'sell-unit',{uid});assert.ok(!a.items.includes('천상의 메아리'));
}
{
 const e=engine([subject('jan',2,1),subject('leon',1,2),subject('fiora',1,0)],[subject('wild_bear')]);
 const u=e.runtime.units[0];const amp=e.runtime.currentAmp(u);
 for(let i=0;i<20;i++)e.runtime.tick(.05);
 close(e.runtime.currentAmp(u),amp*1.02);
}
{
 const e=engine([subject('echion'),subject('eva',0,2),subject('piolo',1,0)],[subject('wild_bear',2)]);
 const [u,,,t]=e.runtime.units;t.def=0;
 close(e.runtime.damage(u,t,100,'passive',false,{skipHooks:true}),80);
 for(const x of e.runtime.units)x.nextAttack=Infinity;
 for(let i=0;i<101;i++)e.runtime.tick(.05);
 close(e.runtime.damage(u,t,100,'passive',false,{skipHooks:true}),122);
}
{
 const e=engine([subject('tazia'),subject('daniel',1,2)],[subject('wild_bear')]);
 const [u,a,t]=e.runtime.units;a.hp/=2;const old=a.hp;
 e.runtime.damage(t,u,100,'passive',true,{skipHooks:true});
 e.runtime.activateSource(u,'스틸레토','skill');
 close(a.hp-old,45+a.maxHp*.12);
 const after=a.hp;e.runtime.activateSource(u,'스틸레토','skill');close(a.hp,after);
}
{
 const e=engine([subject('priya'),subject('eleven',1,2)],[subject('wild_bear')]);
 const [u,t]=e.runtime.units;for(let i=0;i<100;i++)e.runtime.activateSource(u,'개화의 선율','skill');
 close(t.blueShields.reduce((sum,v)=>sum+v.amount,0),t.maxHp*.1);
 for(const a of e.runtime.units)a.nextAttack=Infinity;
 for(let i=0;i<82;i++)e.runtime.tick(.05);
 assert.equal(t.blueShields.length,0);
}
console.log('Content edge checks PASS');
{
 const e=engine([subject('emma',2,1,3),subject('jan',1,1),subject('luke',1,0)],[subject('wild_bear',1,1,3),subject('wild_bear',2,0,3)],{augmentsA:['P02']});
 const [emma,jan,luke,victim,survivor]=e.runtime.units;
 assert.equal(emma.star,4);assert.equal(e.getResult().synergies.A.affiliations.사관후보생.tier,3);
 survivor.def=0;close(e.runtime.damage(jan,survivor,10,'passive',false,{skipHooks:true}),11.5);
 e.runtime.executeTarget(luke,victim,'애프터 서비스','skill');
 assert.equal(luke.content18.marks[survivor.id],2);assert.equal(luke.content18.speed,2);close(emma.content18.next,4);
}
{
 const e=engine([subject('johann',0,1),subject('william',1,1)],[subject('wild_bear',1,0)]);
 const [j,w,t]=e.runtime.units;for(const a of [j,w,t])a.nextAttack=a.nextMove=Infinity;
 w.hp=w.maxHp*.1;const before=w.def;e.runtime.tick(.05);close(w.def,before+30);
 for(let i=0;i<80;i++)e.runtime.tick(.05);
 close(w.def,before);close(w.healingReceived,4*(w.maxHp*.1+e.runtime.currentAmp(j)*.45));
}
console.log('Cadet traits, 4-star and fourth sanctuary tick PASS');
