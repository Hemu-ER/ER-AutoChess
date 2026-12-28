'use strict';
const assert=require('node:assert/strict'),{CombatEngine}=require('../js/shared/combat-engine'),data=require('../js/shared/game-data'),{byId}=require('../js/shared/roster'),db=require('../js/shared/items'),eco=require('../js/server/match-economy.cjs'),research=require('../js/server/match-research.cjs');
const ent=(characterId,ownedId,x,y,star=1,items=[])=>({characterId,ownedId,x,y,star,items});
const A=[ent('rio',1,0,0,2),ent('elena',2,2,1,2),ent('cathy',3,1,2,2)],B=[ent('marcus',11,2,0,2),ent('aya',12,0,1,2),ent('haze',13,0,2,2)];
const reserve=[ent('charlotte',21,0,0,2,['임세티']),ent('kenneth',22,2,1,2,['검집']),ent('yumin',23,1,2,1,[])];
const start=(config={})=>{const e=new CombatEngine({teamA:A,teamB:B,seed:31,arenaRegion:'lab',...config});e.start();return e};
const own=(e,t='A')=>e.runtime.units.filter(u=>u.team===t&&u.role!=='소환수');
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
const freeze=e=>{for(const u of e.runtime.units){u.nextAttack=1e6;u.nextMove=1e6;u.ccUntil=1e6}};
const step=(e,n)=>{for(let i=0;i<n;i++)e.step()};
const kill=u=>{u.hp=0;u.dead=true};
const swapEvents=e=>e.drainEvents().filter(x=>x.type==='augment'&&x.id==='P13');
let count=0;
// At 5s, partial reserve keeps unmatched original and enemy HP/CC. Death does not award a kill.
{const e=start({augmentsA:['P13'],reservesA:reserve.slice(0,1)});freeze(e);const a=own(e),b=own(e,'B')[0];b.hp*=.61;const hp=b.hp;step(e,99);assert.equal(own(e).length,3);step(e,1);const r=own(e).find(u=>u.ownedId===21);assert(r&&!r.dead);assert(a[0].purpleRetired&&a[0].dead);assert(!a[1].dead&&!a[2].dead);near(r.hp,r.maxHp);near(b.hp,hp);assert.equal(e.getResult().itemKillCredits.B,0);assert.equal(swapEvents(e).length,1);count++}
// Simultaneous complete loss before 5 sec, both teams deploy before end check.
{const e=start({augmentsA:['P13'],augmentsB:['P13'],reservesA:reserve,reservesB:reserve.map((u,i)=>({...u,ownedId:31+i}))});freeze(e);for(const u of e.runtime.units)kill(u);e.step();assert(!e.getResult().battleOver);assert.equal(own(e).filter(u=>!u.dead).length,3);assert.equal(own(e,'B').filter(u=>!u.dead).length,3);assert.equal(swapEvents(e).length,2);assert(e.runtime.time<5);count++}
{const e=start({augmentsA:['P13'],reservesA:[]});freeze(e);for(const u of own(e))kill(u);e.step();assert(e.getResult().battleOver);assert.equal(swapEvents(e).length,0);count++}
{const e=start({augmentsA:['P13','P01'],teamA:[...A,ent('leny',4,1,1)],reservesA:reserve});freeze(e);for(const u of own(e).slice(0,3))kill(u);e.step();assert(own(e).find(u=>u.ownedId===4&&!u.dead));assert.equal(own(e).filter(u=>!u.dead).length,4);count++}
// P24 uses base stats and donor equipment types; no duplicate stat or independent donor skills.
{const group=[ent('rio',1,0,0,2,['검집']),ent('elena',2,2,1,2,['금팔찌']),ent('haze',3,0,2,2,['오토-암즈'])],e=start({teamA:group,augmentsA:['P24'],purpleChoices:{A:{chimeraId:'1'}}}),a=own(e),u=a[0],raw=group.map(o=>data.baseStatsAt(byId[o.characterId],o.star,o.x));
 near(u.base.hp,1.15*raw.reduce((n,x)=>n+x.hp,0));near(u.base.atk,raw[0].atk+.8*(raw[1].amp+raw[2].amp)/1.6);near(u.base.amp,raw[0].amp);near(u.atk,(u.base.atk+10+25)*1.1*1.2);near(u.amp,u.base.amp+18);near(u.purpleFusion.mitigation,.20);near(u.purpleFusion.cooldown,.8);assert.deepEqual(u.equipment,['검집','금팔찌','오토-암즈']);assert(a.slice(1).every(v=>v.dead&&v.hp===0&&v.purpleMerged&&!v.equipment.length));assert(u.itemEffects['오토-암즈']);count++}
{const e=start({teamA:[ent('marcus',1,2,0,2),ent('elena',2,2,1,2),ent('eleven',3,2,2,2)],augmentsA:['P24']}),a=own(e)[0],b=own(e,'B')[0];near(a.purpleFusion.mitigation,.36);a.def=0;a.hp=a.maxHp=100000;near(e.runtime.damage(b,a,1000,'skill',false,{skipHooks:true,guardable:false}),1000*.90*.64);near(e.runtime.damage(b,a,1000,'skill',true,{skipHooks:true,guardable:false}),1000);count++}
// Every role bonus, duplicate role composition.
for(const [id,role,key,value] of [['marcus','탱커','mitigation',.36],['kenneth','전사','lifesteal',.4],['rio','원거리 평타','roles',2],['haze','원거리 스킬','cooldown',.64],['irem','근거리 스킬','spell',.6],['cathy','암살자','rear',.6],['charlotte','서포터','heal',.12]]){const e=start({teamA:[ent('alex',1,2,0),ent(id,2,2,1),ent(id,3,2,2)],augmentsA:['P24']});const p=own(e)[0].purpleFusion;assert.deepEqual(p.roles,[role,role]);near(key==='roles'?p.roles.length:p[key],value);count++}
// P33 actual ownership star, side B, duplicate contribution precedence, no fallback, prior P02 does not upgrade P33 counts.
for(const star of [1,2,3]){const group=[ent('aya',1,0,0,1),ent('aya',2,0,1,star),ent('aya',3,0,2,1)];const e=start({teamB:group,augmentsB:['P33','P02'],purpleChoices:{B:{synthesisId:'2',transcendId:'2'}}});const u=own(e,'B').find(u=>u.ownedId===2);assert.equal(u.purpleSynergyCopies,star);assert.equal(e.getResult().synergies.B.affiliations['메이드'].count,star);assert.equal(own(e,'B').length,3);count++}
{const e=start({augmentsA:['P33']});assert(own(e).every(u=>!u.purpleSynergyCopies));count++}
// P03 flat stat 75%, once per item, no forge / blood / tool; P49 removes ratio effect and gives it to opposing team.
{const a=[ent('rio',1,0,0,2,['오토-암즈']),ent('rio',2,0,1,2,['오토-암즈']),ent('rio',3,0,2,2)],e=start({teamA:a,augmentsA:['P03'],purpleChoices:{A:{item:'오토-암즈'}}}),u=own(e)[1],v=own(e)[2];near(u.atk,(u.base.atk+25+25*.75)*1.1*1.2);near(v.atk,(v.base.atk+25*.75)*1.1*1.2);assert.equal(v.equipment.length,0);assert(v.itemEffects['오토-암즈']);count++}
{const a=[ent('rio',1,0,0,2)],b=[ent('rio',11,0,0,2,['오토-암즈'])],e=start({teamA:a,teamB:b,augmentsA:['P49']}),u=own(e)[0],v=own(e,'B')[0];near(u.atk,(u.base.atk+25)*1.1*1.2);near(v.atk,v.base.atk*1.2);assert(!v.itemEffects['오토-암즈']);count++}
{const e=start({teamA:[ent('rio',1,0,0,2)],teamB:[ent('rio',11,0,0,2,['초월:수호'])],augmentsA:['P49'],augmentsB:['P19']});const u=own(e)[0],v=own(e,'B')[0];near(u.skill.shield,u.maxHp*.15);near(v.skill.shield,0);count++}
assert.equal(db.craft('혈색반월','초월:공격'),null);assert.equal(db.craft('혈색반월','장비 분리기'),null);assert.equal(db.craft('혈색반월','혈색반월'),null);assert.equal(db.bloodInfo(db.craft('혈색반월','금팔찌')).stats.amp,9);
{const a=eco.makeInitial();a.augmentIds=['P19'];a.items=['오토-암즈','오토-암즈','혈색반월','임세티'];assert.throws(()=>eco.action(a,'forge',{index:0,otherIndex:1,kind:'공격'}));assert.throws(()=>eco.action(a,'forge',{index:0,otherIndex:2,kind:'공격'}));assert.throws(()=>eco.action(a,'forge',{index:0,otherIndex:3,kind:'invalid'}));eco.action(a,'forge',{index:0,otherIndex:3,kind:'공격'});assert(a.items.includes('초월:공격'));count++}
{const a=eco.makeInitial();a.owned=[{uid:1,characterId:'justina',star:3,location:'board',x:0,y:0,items:[]}];const p={assets:a,team:eco.ownTeam(a),augments:['P33'],purpleChoice:{synthesisId:'1'}};assert.equal(eco.affiliationCount(p,'에레보스'),3);assert.equal(research.formationSynergies(p.team,p).find(x=>x.name==='에레보스').count,3);eco.action(a,'recall',{uid:1});assert.equal(eco.purpleChoices(p).synthesisId,undefined);count++}
// Bound Echo's mastery-based AMP is preserved as equipment stats, not a donor skill.
{const group=[ent('rio',1,0,0,2),ent('priya',2,0,1,2),ent('marcus',3,2,2,2)],e=start({teamA:group,masteryA:9,augmentsA:['P24']});const lead=own(e)[0];near(lead.amp,lead.base.amp+data.itemRules.priya.amp+9*data.itemRules.priya.perLevel);assert.equal(lead.inheritedEchoes,1);count++}
// Reserves do not re-trigger existing allies' arena/start effects; new participant's own opening and clocks are initialized.
{const e=start({augmentsA:['P13'],reservesA:[ent('yumin',21,0,0,2)]});freeze(e);step(e,100);const r=own(e).find(u=>u.ownedId===21);assert(r.entryTime>=4.99);assert(!r.yuminCcDone);assert(r.nextWindTick>=5.99);assert(e.drainEvents().some(x=>x.type==='skill'&&x.unitId===r.id)||Object.values(r.sourceStats||{}).some(v=>v.activations>0)||r.damage.skill>0);count++}
// Full 9 / 12 inventory slots and duplicate-name stats once per equipment, effect once per name.
for(const cap of [3,4]){const names=['오토-암즈','가디언 슈트','미스릴 크롭','임세티'].slice(0,cap),group=[ent('rio',1,0,0,2,names),ent('marcus',2,2,1,2,names),ent('aya',3,0,2,2,names)],e=start({teamA:group,augmentsA:cap===4?['P24','P09']:['P24']});const lead=own(e)[0];assert.equal(lead.equipment.length,cap*3);assert.equal(Object.keys(lead.itemEffects).length,cap);near(lead.atk,(lead.base.atk+75)*1.1*1.2);count++}
// P33 may exceed three raw contributors, but New Year bonus table is capped and finite.
{const e=start({teamA:[ent('isol',1,0,0,3),ent('chloe',2,2,1,2),ent('sua',3,1,2,2)],augmentsA:['P33'],purpleChoices:{A:{synthesisId:'1'}}});const a=e.getResult().synergies.A.affiliations['새해'];assert.equal(a.count,5);assert.equal(a.tier,3);assert(own(e).every(u=>Number.isFinite(u.hp)&&Number.isFinite(u.def)));count++}
// PvE reserve replaces a wiped frontline, including an actual boss configuration.
{const e=start({teamA:[A[0]],teamB:[ent('boss_alpha',11,2,1)],boss:{id:'boss_alpha',stats:{hp:100000,atk:500,def:50}},augmentsA:['P13'],reservesA:reserve.slice(0,1)});kill(own(e)[0]);e.step();assert(!e.getResult().battleOver);assert(own(e).some(u=>u.ownedId===21&&!u.dead));count++}
console.log('M11-21 redesign and equipment integration PASS:',count,'scenarios');
