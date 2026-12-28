'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const E=require('../js/server/match-economy.cjs'),I=require('../js/server/m1122-battle-intel.cjs');
const {CombatEngine}=require('../js/shared/combat-engine.js');
const {pvpHpDamage}=require('../js/server/round-rules.cjs');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'live-r2-'));process.env.PORT='0';process.env.LIVE_DATA_DIR=temp;
const M=require('../js/server/server.cjs');
const nap=ms=>new Promise(r=>setTimeout(r,ms));
async function run(){
 const a=E.makeInitial();a.owned=[{uid:1,characterId:'aya',location:'bench',star:1,items:[]},{uid:2,characterId:'hart',location:'board',x:1,y:1,star:1,items:[]},{uid:3,characterId:'rio',location:'bench',star:2,items:[]}];
 const old=structuredClone(a);E.action(a,'bench-swap',{uid:1,otherUid:3});assert.deepEqual(a.owned.map(u=>u.uid),[3,2,1]);assert.deepEqual(E.ownTeam(a),E.ownTeam(old));const swapped=structuredClone(a);
 assert.throws(()=>E.action(a,'bench-swap',{uid:2,otherUid:3}));assert.deepEqual(a,swapped);
 assert.throws(()=>E.action(a,'bench-swap',{uid:3,otherUid:99}));assert.deepEqual(a,swapped);
 for(const round of [2,4,6,15,20,24]){assert.equal(I.lossDamage(round,0),pvpHpDamage(round));assert.equal(I.lossDamage(round,3,['P36']),Math.ceil((pvpHpDamage(round)+2)*.75));}
 const cfg={teamA:[{characterId:'aya',star:1,x:0,y:1}],teamB:[{characterId:'hart',star:1,x:0,y:1}],masteryA:1,masteryB:1,seed:123};
 const ordinary=new CombatEngine(cfg).run(),frames=[],recorded=new CombatEngine(cfg).run((t,u)=>frames.push(I.captureFrame(t,u)));assert.deepEqual(recorded,ordinary);assert.ok(frames.length>1);
 const synthetic={kind:'pvp',phase:'combat',round:2,combatStartedAt:1000,pairs:[{a:0,b:1,nameA:'A',nameB:'B',frames,battle:recorded}]};
 assert.equal(I.getSpectate(synthetic,1,2,1000).time,0);assert.equal(I.getSpectate(synthetic,1,2,1000).outcome,null);assert.throws(()=>I.getSpectate(synthetic,1,1));assert.equal(I.getSpectate(synthetic,1,2,1000+recorded.time*1000+1).outcome,recorded.outcome);
 while(!M.server.listening)await nap(10);
 const base='http://127.0.0.1:'+M.server.address().port;
 async function api(endpoint,body={},token='',session=''){const res=await fetch(base+'/api/'+endpoint,{method:'POST',headers:{'content-type':'application/json','x-live-token':token,'x-live-session':session},body:JSON.stringify(body)});return {status:res.status,data:await res.json()}}
 const acct=await api('register',{username:'qoltest',password:'testpassword',nickname:'검증자'});assert.equal(acct.status,200);
 const created=await api('create',{maxPlayers:4},'',acct.data.session),token=created.data.token,r=M.rooms.get(created.data.room.roomId);
 for(let n=0;n<2;n++)assert.equal((await api('bot-add',{},token)).status,200);
 const acct2=await api('register',{username:'qoltest2',password:'testpassword',nickname:'검증자2'}),joined=await api('join',{roomId:r.code},'',acct2.data.session);assert.equal(joined.status,200,JSON.stringify(joined));
 for(const who of r.players.values())who.connected=true;await api('ready',{ready:true},joined.data.token);await api('ready',{ready:true},token);assert.equal((await api('start',{},token)).status,200);
 const p=[...r.players.values()].find(x=>!x.isBot),bots=[...r.players.values()].filter(x=>x.isBot);
 p.assets.owned=structuredClone(old.owned);p.team=E.ownTeam(p.assets);
 assert.equal((await api('economy',{cmd:'bench-swap',uid:1,otherUid:3},token)).status,200);assert.deepEqual(p.assets.owned.map(u=>u.uid),[3,2,1]);
 p.team=[];p.assets.owned.forEach(u=>{u.location='bench';u.x=null;u.y=null});
 assert.equal((await api('round-ready',{ready:true},token)).status,409);
 // Drive actual authoritative transitions using only test-local clock overrides.
 const g=r.game;g.augment=null;g.phase='prep';g.endsAt=0;g.earlyEndsAt=null;M.advanceRoom(r);assert.equal(g.phase,'intro');g.endsAt=0;M.advanceRoom(r);assert.equal(g.phase,'combat');assert.equal(g.farmResults[p.slot].empty,true);assert.equal(p.farmDone,true);assert.equal(M.playerView(r,p).game.farmEmpty,true);
 g.endsAt=0;M.advanceRoom(r);assert.equal(g.phase,'result');assert.equal(g.hp[p.slot],100);
 g.endsAt=0;M.advanceRoom(r);assert.equal(g.round,2);g.augment=null;g.endsAt=0;M.advanceRoom(r);assert.equal(g.phase,'intro');g.endsAt=0;M.advanceRoom(r);assert.equal(g.phase,'combat');
 const own=g.pairs.find(x=>x.a===p.slot||x.b===p.slot),other=g.pairs.find(x=>x!==own);assert.equal(own.battle.auto,true);
 const view=M.playerView(r,p).game;assert.equal(view.pairs,undefined);assert.ok(view.lossRisk.loss>0);
 const live=await api('spectate',{slot:other.a,round:2},token);assert.equal(live.status,200);assert.equal(live.data.outcome,null);assert.ok(!('frames' in live.data));
 assert.equal((await api('spectate',{slot:other.a,round:1},token)).status,409);assert.equal((await api('spectate',{slot:other.a,round:2})).status,401);
 {const oldRound=g.round,oldEnd=g.endsAt;g.round=26;g.endsAt=g.combatStartedAt+360000;const v=M.playerView(r,p).game;assert.ok(v.remainingMs<=82000);assert.ok(v.combatElapsedMs>=0);g.round=oldRound;g.endsAt=oldEnd;}g.hp[p.slot]=1;g.endsAt=0;M.advanceRoom(r);assert.equal(g.phase,'result');assert.equal(g.hp[p.slot],0);assert.equal(M.playerView(r,p).game.lossRisk.actualLoss,1);
 assert.equal((await api('leave',{},token)).status,200);assert.equal(r.players.has(p.id),false);assert.equal(g.phase,'result');assert.equal(r.players.size,3);assert.equal(bots.length,2);
 // Boss empty state uses existing consolation policy and never starts the engine.
 const survivor=[...r.players.values()].find(x=>!x.isBot);survivor.team=[];survivor.assets.owned.forEach(u=>{u.location='bench';u.x=null;u.y=null});
 g.round=7;g.kind='boss';g.phase='special';g.specialType='boss';g.endsAt=0;g.earlyEndsAt=null;g.boss=require('../js/server/match-boss.cjs').open(7,[...r.players.values()]);
 M.advanceRoom(r);assert.equal(g.phase,'combat');assert.equal(g.boss.results[survivor.slot].empty,true);assert.equal(survivor.farmDone,true);assert.equal(M.playerView(r,survivor).game.battle.auto,true);
 g.endsAt=0;M.advanceRoom(r);assert.equal(g.phase,'result');assert.equal(g.boss.awards[survivor.slot].won,false);
 console.log('M11-22 QoL PASS: bench exchange and rejection, loss formula, deterministic capture, authenticated delayed spectator, empty farm/PvP and eliminated exit');
}
run().then(()=>{M.server.close();fs.rmSync(temp,{recursive:true,force:true});process.exit(0)}).catch(e=>{console.error(e);M.server.close();fs.rmSync(temp,{recursive:true,force:true});process.exit(1)});
