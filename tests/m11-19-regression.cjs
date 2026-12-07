'use strict';
const assert=require('node:assert/strict');
const data=require('../js/shared/game-data');
const {CombatEngine}=require('../js/shared/combat-engine');
const {roster,byId}=require('../js/shared/roster');
const items=require('../js/shared/items');
const catalog=require('../js/shared/infusion-catalog');
const serverCards=require('../js/server/match-augment.cjs').CARDS;
const purpleCards=require('../js/shared/purple-cards').CARDS;
const subject=(characterId,x=2,y=1,star=1,items=[])=>({characterId,x,y,star,items});
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const {rangeRules,rangeIncludes}=data;
assert.equal(Object.keys(rangeRules).length,15);
assert.deepEqual(data.rolesFor(byId.irem),['원거리 스킬','근거리 스킬']);
assert.equal(data.roleAt(byId.irem,0),'원거리 스킬');assert.equal(data.roleAt(byId.irem,2),'근거리 스킬');
for(const [k,r] of Object.entries(rangeRules)){
  assert.equal(rangeIncludes(k,{x:2,y:1},{x:3,y:1}),true,k);
  assert.equal(rangeIncludes(k,{x:2,y:1},{x:3,y:2}),r===8,k);
  assert.equal(rangeIncludes(k,{x:2,y:1},{x:2,y:1}),false,k);
  assert.equal(rangeIncludes(k,{x:2,y:1},{x:4,y:1}),false,k);
}
assert.equal(Object.values(rangeRules).filter(v=>v===4).length,5);
function setup(id,gear=[],positions=[[2,1],[3,1],[3,2],[4,1]],owner=[0,1]){
  const e=new CombatEngine({teamA:[subject(id,2,1,1,gear)],teamB:[subject('wild_bear',0,0),subject('wild_bear',1,0),subject('wild_bear',2,0)],seed:13});e.start();
  const rt=e.runtime,[u,...vs]=rt.units;
  [u.x,u.y]=owner;
  for(const [i,v] of vs.entries()){[v.x,v.y]=positions[i];v.hp=v.maxHp=100000;v.def=0;}
  for(const v of rt.units){v.nextMove=v.nextAttack=Infinity;v.damageSources={};}
  return {e,rt,u,vs};
}
const hits=(u,name,vs)=>vs.map(v=>v.hp<v.maxHp);
const assertHits=(u,name,vs,expected)=>assert.deepEqual(hits(u,name,vs),expected,name);
for(const [id,source,trigger] of [
  ['rio','정사필중',u=>u.channel={type:'shot',ends:0}],
  ['mirka','크래시 해머',u=>u.skill.mirkaGauge=100],
  ['haze','40mm 유탄',u=>{u.skill.hazeNext=0;u.skill.hazeWeapons=[0]}],
]){
  const {rt,u,vs}=setup(id);trigger(u);rt.periodicAndSkills();assertHits(u,source,vs,[true,true,false]);
}
{
  const {rt,u,vs}=setup('tazia');rt.periodicAndSkills();const s=u.content18;s.next=0;s.tiles.set('3,1',10);s.tiles.set('3,2',10);
  rt.periodicAndSkills();assert.equal(s.tiles.has('3,1'),false);assert.equal(s.tiles.has('3,2'),true);
  close(u.damageSources['스틸레토'].raw,rt.currentAmp(u)*(data.starValue('tazia','stiletto')+data.starValue('tazia','shard')));
}
{
  const {rt,u,vs}=setup('priya');rt.periodicAndSkills();u.content18.charge=2;u.content18.next=0;u.content18.tiles.set('2,1',10);rt.periodicAndSkills();assertHits(u,'개화의 선율',vs,[true,true,false]);
}
const near=[[3,1],[3,2],[4,1],[5,0]];
{
  const {rt,u,vs}=setup('aya',[],[[3,2],[4,1],[5,0],[5,2]],[2,1]);rt.periodicAndSkills();assert.equal(u.skill.ayaFearUsed,true);assertHits(u,'공포탄',vs,[true,true,true]);
}
{
  const {rt,u,vs}=setup('shurin',[],near,[2,1]);u.shurin.phase='ready';u.shurin.resolveUses=1;rt.shurinBasic(u,vs[0]);assertHits(u,'만검귀종',vs,[true,true,false]);
}
{
  const {rt,u,vs}=setup('eleven',[],near,[2,1]);rt.periodicAndSkills();u.content18.ticks=1;u.content18.next=0;rt.periodicAndSkills();assertHits(u,'다 덤벼보라구!',vs,[true,true,false]);
}
{
  const {e,rt,u,vs}=setup('leon',[],near,[2,1]);u.content18.tiles.clear();u.content18.next=0;rt.periodicAndSkills();assertHits(u,'파도타기',vs,[true,true,false]);const zones=e.getBoardZones().filter(z=>z.id==='물웅덩이');assert.equal(zones.length,9);assert.ok(zones.some(z=>z.x===3&&z.y===2));assert.ok(!zones.some(z=>z.x===4&&z.y===1));
}
{
  const {rt,u,vs}=setup('piolo',[],near,[2,1]);close(rt.damage(vs[1],u,100,'passive',true,{skipHooks:true}),100);close(rt.damage(vs[2],u,100,'passive',true,{skipHooks:true}),100*(1-data.starValue('piolo','deflect')));
}
for(const gear of ['스펙터','레버넌트','요명월']){
  const {rt,u,vs}=setup('katja',[gear],near,[2,1]);if(gear==='요명월')rt.activateSource(u,'range test','skill');else rt.tick(1);
  assertHits(u,gear,vs,[true,true,false]);
}
{
  const {rt,u,vs}=setup('katja',['유령 신부의 드레스'],near,[2,1]);for(const v of vs)v.def=100;u.penFlat=0;close(rt.damage(u,vs[1],100,'passive',false,{skipHooks:true}),100*100/190);close(rt.damage(u,vs[2],100,'passive',false,{skipHooks:true}),50);
}
console.log('M11-19 15 range rules: actual combat targets PASS');
const playable=roster.filter(r=>r.cost>0&&!r.pveOnly);
assert.equal(playable.length,53);assert.equal(playable.filter(r=>r.main==='atk').length,22);assert.equal(playable.filter(r=>r.main==='amp').length,31);
for(const id of ['daniel','echion','luke','william'])assert.equal(byId[id].baseStats.amp,0,id);
for(const id of ['mirka','elena'])assert.equal(byId[id].main,'amp');
for(const r of playable){
  if(r.main==='atk')assert.equal(r.baseStats.amp,0,r.id);
  for(const star of [1,2,3]){
    // Unprepared state is the exact shared base, before equipment and role modifiers.
    const e=new CombatEngine({teamA:[subject(r.id,2,1,star)],teamB:[subject('wild_bear')]});
    const u=e.runtime.units[0];
    assert.deepEqual(u.base,data.baseStatsAt(r,star),r.id);
    for(const [k,v] of Object.entries(data.coefficients[r.id]||{}))assert.equal(u.coefficients[k],v[star-1],r.id+':'+k);
    const detail=data.detailFor(r.id,star);if(detail)for(const [name,desc] of Object.values(detail)){assert.ok(name&&desc&&!/\{[^}]+\}|NaN|undefined/.test(desc),r.id+': '+desc)}
    u.atk=500;u.amp=900;close(e.runtime.adaptive(u),r.main==='atk'?e.runtime.currentAtk(u):e.runtime.currentAmp(u));
    u.atk=900;u.amp=500;close(e.runtime.adaptive(u),r.main==='atk'?e.runtime.currentAtk(u):e.runtime.currentAmp(u));
  }
}
// Adaptive debuffs apply to the designated stat even when the other is larger.
for(const id of ['luke','elena','mirka']){
 const {rt,u}=setup(id);u.atk=400;u.amp=600;
 const atk=rt.currentAtk(u),amp=rt.currentAmp(u);u.adaptiveDebuffUntil=10;
 close(rt.currentAtk(u),atk*(u.main==='atk'?.5:1));close(rt.currentAmp(u),amp*(u.main==='amp'?.5:1));
}
assert.deepEqual(Object.keys(data.definitions),['인접','적응형','고정 피해','불사','행동 불능']);
assert.equal(data.normalize('주 능력치/주능력치/주요 공격 능력치/적응형 능력치/주스탯'),'적응형/적응형/적응형/적응형/적응형');
assert.equal(catalog.length,130);assert.equal(new Set(catalog.map(c=>c.id)).size,130);for(const c of catalog)assert.ok(serverCards[c.tier].some(a=>a.id===c.id&&a.name===c.name),c.id);
assert.deepEqual(purpleCards.map(c=>c.id),catalog.filter(c=>c.tier==='purple').map(c=>c.id));
for(const [name,item] of Object.entries(items.all))if(item.materials)assert.ok(data.ITEM_EFFECT_HINTS[name],name);
console.log('M11-19 53 roster / 159 star records / 130 infusions / 28 recipes / 5 terms PASS');
