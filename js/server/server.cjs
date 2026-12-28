'use strict';
const boardEffects=require('../shared/board-effects.js');
// M4 network foundation: single-process, memory-only authoritative rooms.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {CombatEngine,pickArenaRegion}=require('../shared/combat-engine.js');
const {roster:supplyRoster}=require('../shared/roster.js');
const battleIntel=require('./m1122-battle-intel.cjs');
const {createSchedule,roundKind,pvpHpDamage,pairSurvivors,draftOrder,LABELS}=require('./round-rules.cjs');
const {makeCandidates}=require('./selection.cjs');
const economy=require('./match-economy.cjs');
const market=require('./match-market.cjs');
const auction=require('./match-auction.cjs');
const boss=require('./match-boss.cjs');
const augment=require('./match-augment.cjs');
const grayEconomy=require('./gray-economy.cjs');
const botManager=require('./match-bots.cjs');
const research=require('./match-research.cjs');
const training=require('./basic-training.cjs');
const matchKind=r=>r.training?training.KINDS[r.game.round]:roundKind(r.game.round,r.game.schedule);
const m7Roster=Object.fromEntries(supplyRoster.map(r=>[r.id,r]));
const FARM_LINEUPS={
 1:[{characterId:'wild_boar',star:1,x:2,y:1},{characterId:'wild_dog',star:1,x:1,y:0}],
 3:[{characterId:'wild_wolf',star:1,x:2,y:0},{characterId:'wild_wolf',star:1,x:2,y:2},{characterId:'wild_boar',star:1,x:1,y:1}],
 10:[{characterId:'wild_bear',star:1,x:2,y:1},{characterId:'wild_wolf',star:1,x:1,y:0},{characterId:'wild_boar',star:1,x:1,y:2}]
};
// M7-03: three different reward CATEGORIES chosen by weighted sampling without replacement.
// 1-cost and 2-cost subjects are distinct categories. These are first-draw weights.
const SUPPLY_ODDS=Object.freeze([['complete',5],['credits',30],['exp',20],['unit1',25],['unit2',20]]);
const SUPPLY_UNITS={1:supplyRoster.filter(r=>!r.pveOnly&&r.cost===1).map(r=>r.id),2:supplyRoster.filter(r=>!r.pveOnly&&r.cost===2).map(r=>r.id)};
if(!SUPPLY_UNITS[1].length||!SUPPLY_UNITS[2].length)throw Error('보급용 1·2코스트 실험체 풀이 비어 있습니다.');
function drawSupplyReward(kind){
 if(!kind){const total=SUPPLY_ODDS.reduce((n,[,weight])=>n+weight,0);let roll=crypto.randomInt(total);for(const [name,weight] of SUPPLY_ODDS){if(roll<weight){kind=name;break}roll-=weight}}
 if(kind==='credits'||kind==='exp')return {type:kind,value:crypto.randomInt(7,11)};
 if(kind==='complete')return {type:'complete',value:crypto.randomInt(28)};
 if(kind!=='unit1'&&kind!=='unit2')throw Error('알 수 없는 보급 유형: '+kind);
 const cost=kind==='unit1'?1:2,units=SUPPLY_UNITS[cost];
 return {type:'unit',cost,value:units[crypto.randomInt(units.length)],star:2,
  ...(cost===1?{bonusBasic:crypto.randomInt(7)}:{})};
}
function drawSupplyChoices(final=false){
 const pool=SUPPLY_ODDS.map(([kind,weight])=>({kind,weight})),cards=[];
 for(let i=0;i<3;i++){
  const total=pool.reduce((n,e)=>n+e.weight,0);let roll=crypto.randomInt(total),chosen=0;
  for(let j=0;j<pool.length;j++){if(roll<pool[j].weight){chosen=j;break}roll-=pool[j].weight}
  const [{kind}]=pool.splice(chosen,1);const reward=drawSupplyReward(kind);if(final){if(kind==="credits"||kind==="exp")reward.value=Math.round(reward.value*1.6);else if(kind==="complete")reward.extraBasics=[crypto.randomInt(7)];else {reward.extraCopies=kind==="unit1"?1:2;if(kind==="unit1")reward.extraBasics=[crypto.randomInt(7)];}}cards.push(reward);
 }
 return cards;
}

const root = path.resolve(__dirname, '../..');
const PORT = Number(process.env.PORT || 3000);
const rooms = new Map();
const clients = new Map();
const DATA_DIR = process.env.LIVE_DATA_DIR || root;
fs.mkdirSync(DATA_DIR, {recursive:true});
const accountFile = path.join(DATA_DIR, '.live-users.json');
let accounts = {};
try { accounts = JSON.parse(fs.readFileSync(accountFile, 'utf8')); } catch {}
const sessions = new Map();
// Server-side throttling for password-protected room entry (the hash is never exposed).
const privateRoomFailures=new Map();
function guardPrivateRoom(username,roomKey,passwordSalt,expectedHash,password){
 const key=username+':'+roomKey,now=Date.now();let state=privateRoomFailures.get(key);
 if(state&&now-state.since>60000){privateRoomFailures.delete(key);state=null;}
 if(state&&state.count>=5)return {ok:false,blocked:true};
 const actual=Buffer.from(passwordHash(password,passwordSalt),'hex'),expected=Buffer.from(expectedHash,'hex');
 const ok=actual.length===expected.length&&crypto.timingSafeEqual(actual,expected);
 if(ok){privateRoomFailures.delete(key);return {ok:true};}
 privateRoomFailures.set(key,{count:(state?.count||0)+1,since:state?.since||now});
 if(privateRoomFailures.size>3000)for(const [k,v] of privateRoomFailures)if(now-v.since>60000)privateRoomFailures.delete(k);
 return {ok:false,blocked:false};
}
// Optional durable account store (Upstash Redis REST). Free Render instances have ephemeral disks.
const remoteUrl=(process.env.UPSTASH_REDIS_REST_URL||'').replace(/\/$/,'');
const remoteToken=process.env.UPSTASH_REDIS_REST_TOKEN||'';
const durable=Boolean(remoteUrl&&remoteToken);
async function remote(command){const response=await fetch(remoteUrl,{method:'POST',headers:{authorization:`Bearer ${remoteToken}`,'content-type':'application/json'},body:JSON.stringify(command)});if(!response.ok)throw Error('계정 저장소 요청 실패: '+response.status);const json=await response.json();if(json.error)throw Error('계정 저장소 오류: '+json.error);return json.result}
async function loadAccounts(){if(!durable){console.warn('WARNING: NO DURABLE ACCOUNT STORAGE CONFIGURED. Render deployments may erase users.');return;}const raw=await remote(['GET','live:accounts:v1']);accounts=raw?JSON.parse(raw):{};console.log('Loaded persistent accounts:',Object.keys(accounts).length)}
// Serialize writes and atomically replace the local file. Existing credentials are preserved.
let accountWrite=Promise.resolve();
function saveAccounts(){const run=accountWrite.catch(()=>{}).then(async()=>{if(durable){await remote(['SET','live:accounts:v1',JSON.stringify(accounts)])}else {const tmp=accountFile+'.tmp';fs.writeFileSync(tmp,JSON.stringify(accounts,null,2),{mode:0o600});fs.renameSync(tmp,accountFile)}});accountWrite=run;return run;}
const validRepresentative=id=>typeof id==='string'&&!!m7Roster[id]?.implemented&&!m7Roster[id]?.pveOnly&&m7Roster[id].cost>=1&&m7Roster[id].cost<=3;
const RESEARCH_FINISHES=Object.freeze(['cyan','gold','violet']);
function researcherData(username){const account=accounts[username];if(!account)return null;return account.researcher??={version:2,finish:null,history:{},representative:null};}
function researcherFinish(username){const f=accounts[username]?.researcher?.finish;return RESEARCH_FINISHES.includes(f)?f:'cyan';}
function researcherView(username){const data=researcherData(username);const history=Object.values(data?.history||{}).sort((a,b)=>b.endedAt-a.endedAt);return {training:accounts[username]?.training||{recommendation:false,completed:false},version:2,representative:validRepresentative(data?.representative)?data.representative:null,finish:researcherFinish(username),initialized:RESEARCH_FINISHES.includes(data?.finish),ownedFinishes:[...RESEARCH_FINISHES],matches:history.length,wins:history.filter(m=>m.outcome==='win').length,recent:history.slice(0,10)};}
// One result per original human participant, keyed by server-generated match ID.
let pendingResearchSave=false,lastResearchRetry=0;
function captureResearchResult(r,forfeitSlot=null,disconnectSlots=[]){
 if(r.training)return;
 let changed=false;for(const {username,data:record} of research.collect(r,forfeitSlot,disconnectSlots)){if(!username)continue;const data=researcherData(username);if(!data)continue;data.history??={};if(Object.hasOwn(data.history,record.matchId))continue;data.history[record.matchId]=record;changed=true;}
 if(changed)saveAccounts().catch(error=>{console.error('Research record save failed:',error.message);pendingResearchSave=true;});
}

const passwordHash = (password, salt) => crypto.scryptSync(password, salt, 64).toString('hex');
const authAccount = (req, body) => sessions.get(String(req.headers['x-live-session'] || body?.session || ''));
const authAttempts=new Map();
function authGuard(req,username,isRegister=false){
 const now=Date.now(),ip=String(req.socket?.remoteAddress||'unknown');
 const keys=[`ip:${ip}:${isRegister?'register':'login'}`,`account:${username}`];
 const limits=[isRegister?12:40,6];
 if(authAttempts.size>6000)for(const [k,v] of authAttempts)if(now-v.since>60000)authAttempts.delete(k);
 for(let i=0;i<(isRegister?1:keys.length);i++){
  const item=authAttempts.get(keys[i]);if(item&&now-item.since<60000&&item.count>=limits[i])return false;
 }
 return true;
}
function authFailure(req,username,isRegister=false){
 const now=Date.now(),ip=String(req.socket?.remoteAddress||'unknown');
 for(const key of [`ip:${ip}:${isRegister?'register':'login'}`,`account:${username}`]){
  const prev=authAttempts.get(key),fresh=!prev||now-prev.since>=60000;
  authAttempts.set(key,{since:fresh?now:prev.since,count:fresh?1:prev.count+1});
 }
}
function authSuccess(username){authAttempts.delete(`account:${username}`)}
function activeMembership(username){for(const room of rooms.values()){
 if(room.started&&room.game?.phase==='finished')continue;
 for(const player of room.players.values())if(player.username===username)return {room,player};
 }return null;
}

const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.cjs':'text/plain; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2','.json':'application/json','.webmanifest':'application/manifest+json'};
const reply=(res,status,obj)=>{res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(obj));};
const id=()=>crypto.randomBytes(18).toString('hex');
const cleanName=v=>String(v||'').trim().normalize('NFC');
const validNickname=v=>{const n=cleanName(v);return n.length>=2&&n.length<=16&&!/[\x00-\x1f\x7f<>]/.test(n)?n:null};
const nickOf=username=>accounts[username]?.nickname||username;
const living=r=>[...r.players.values()].filter(p=>r.game?.hp[p.slot]>0);
function playerView(r,p){
 const now=Date.now(),state=r.game;const cap=state?.phase==='combat'&&state.combatStartedAt?state.combatStartedAt+(state.kind==='pvp'?82:60)*1000:Infinity;const remain=state?Math.max(0,Math.min(state.endsAt,state.earlyEndsAt||Infinity,cap)-now):0;const g=state?{...state,remaining:Math.ceil(remain/1000),remainingMs:remain,combatElapsedMs:state.phase==='combat'?Math.max(0,now-(state.combatStartedAt||now)):0,timerUnlimited:remain>3600000}:null;
 if(g){
  // Never expose another player's private supply options or hidden special choice.
  if(g.selection){g.selection={...g.selection,resolved:{[p.slot]:g.selection.resolved[p.slot]||null}}}
  if(g.augment)g.augment=augment.view(r.game.augment,p.slot);
  if(g.supplyOptions)g.supplyOptions=Object.fromEntries([[p.slot,r.game.supplyOptions[p.slot]]]);
  if(g.supplyResolved)g.supplyResolved=Object.fromEntries([[p.slot,r.game.supplyResolved[p.slot]]]);
  if(g.market)g.market=market.publicView(g.market);
  if(g.auction)g.auction=auction.view(g.auction);
  if(g.boss){g.boss=boss.view(r.game.boss,p.slot,g.phase);if(g.kind==='boss'&&['combat','result'].includes(g.phase)&&r.game.boss.results[p.slot]){g.seed=r.game.boss.results[p.slot].seed;g.battle={outcome:r.game.boss.results[p.slot].won?'A팀 승리':'B팀 승리',time:r.game.boss.results[p.slot].time,bossWin:r.game.boss.results[p.slot].won,auto:!!r.game.boss.results[p.slot].empty,augmentEvents:r.game.boss.results[p.slot].augmentEvents||[]};}}
  const upcoming=g.kind==='pvp'&&['prep','augment','augment-sync','intro'].includes(g.phase);
  const pair=(upcoming?g.nextPairs:g.pairs)?.find(x=>x.a===p.slot||x.b===p.slot);
  g.opponentSlot=pair?(pair.a===p.slot?pair.b:pair.a):null;
  if(g.kind==='pvp'&&pair&&['prep','augment','augment-sync','intro','combat','result'].includes(g.phase)&&(g.hp[p.slot]>0||g.phase==='result')){
   const other=[...r.players.values()].find(x=>x.slot===g.opponentSlot);
   const tier=upcoming?economy.affiliationCount(other||{team:[]},'페르소나'):(pair.a===p.slot?pair.battle?.personaTierB:pair.battle?.personaTierA);
   const loss=battleIntel.lossDamage(g.round,tier,p.augments||[]);
   g.lossRisk={loss,estimated:upcoming,lethal:g.hp[p.slot]>0&&g.hp[p.slot]<=loss,actualLoss:g.phase==='result'?pair.hpLoss?.[p.slot]??0:null};
  }
  g.bye=!!(g.kind==='pvp'&&['prep','augment','augment-sync','intro','combat','result'].includes(g.phase)&&!pair&&g.hp[p.slot]>0);
  if(g.kind==='pvp'&&pair&&!upcoming){
   g.seed=pair.seed;
   const original=pair.battle;
   g.battle=original?{...original,boardZones:(original.boardZones||[]).map(z=>pair.b===p.slot?{...z,x:5-z.x,team:z.team==='A'?'B':'A'}:z),outcome:pair.b===p.slot?(original.outcome==='A팀 승리'?'B팀 승리':original.outcome==='B팀 승리'?'A팀 승리':original.outcome):original.outcome,augmentEvents:(original.augmentEvents||[]).map(e=>({...e,team:pair.b===p.slot?(e.team==='A'?'B':'A'):e.team})),personaTierA:pair.b===p.slot?original.personaTierB:original.personaTierA,personaTierB:pair.b===p.slot?original.personaTierA:original.personaTierB,damageRanks:pair.b===p.slot?(original.damageB||[]):(original.damageA||[])}:null;if(g.battle){delete g.battle.damageA;delete g.battle.damageB;}
  }else if(g.kind==='pvp'){g.battle=null;g.seed=0}
  // Do not reveal hidden pair results; they are only visible when each participant's fight starts.
  // Each participant receives only their own deterministic PvE seed and loot data remains server-private.
  if(g.pve&&r.game.farmResults){const farm=r.game.farmResults[p.slot];if(farm){g.seed=farm.seed;g.farmKills=farm.killed||0;g.farmWon=!!farm.won;g.farmEmpty=!!farm.empty;g.boardZones=farm.boardZones||[];g.augmentEvents=farm.augmentEvents||[];}}
  if(r.training){g.trainingGuide=training.descriptor(r,p);g.trainingKinds=training.KINDS;}
  delete g.farmResults;
  delete g.pairs;delete g.pairPlan;delete g.nextPairPlan;delete g.nextPairReset;
 }
 return {code:r.code,roomId:r.code,training:!!r.training,displayName:r.displayName||'대기실',isPublic:r.isPublic!==false,maxPlayers:r.maxPlayers,hostPlayerId:r.hostPlayerId,revision:r.revision,players:[...r.players.values()].map(x=>({id:x.id,name:x.name,slot:x.slot,ready:x.ready,roundReady:!!x.roundReady,mastery:x.mastery||1,teamMastery:x.assets?.teamMastery||null,farmDone:!!x.farmDone,connected:x.connected,isBot:!!x.isBot,researcherFinish:x.isBot?null:researcherFinish(x.username),infusionIds:[...(x.augments||[])],...(x.id!==p.id&&g&&g.phase!=='augment'&&g.phase!=='augment-sync'?{scout:{sniperPool:x.sniperPool,bench:economy.reserveTeam(x.assets),inventory:[...(x.assets?.items||[])],credits:x.assets?.credits||0,purpleChoice:economy.purpleChoices(x),purpleLosses:x.purpleLosses||0,augments:(x.augments||[]).map(augId=>Object.values(augment.CARDS).flat().find(c=>c.id===augId)).filter(Boolean),synergies:{affiliations:[...new Set((x.team||[]).flatMap(e=>m7Roster[e.characterId]?.affiliations||[]))].map(name=>({name,count:economy.affiliationCount(x,name)})),roles:(x.team||[]).map(e=>({name:m7Roster[e.characterId]?.name||e.characterId,role:m7Roster[e.characterId]?.role||''}))}}}:{}),...(x.id===p.id?{sniperPool:x.sniperPool,assets:x.assets||null,purpleChoice:economy.purpleChoices(x),purpleLosses:x.purpleLosses||0,auctionEffects:(x.auctionEffects||[]).map(a=>({...a,info:auction.EFFECTS.find(e=>e.id===a.id)||null})),augments:(x.augments||[]).map(augId=>{const c=Object.values(augment.CARDS).flat().find(c=>c.id===augId);return c||null}).filter(Boolean)}:{}),eliminated:!!(g&&g.hp[x.slot]<=0),team:x.team,progress:x.progress})),messages:r.messages.slice(-60),started:!!r.started,game:g};
}
const publicRoom=r=>({roomId:r.code,displayName:r.displayName||'공개 대기실',isPublic:r.isPublic!==false,maxPlayers:r.maxPlayers,hostPlayerId:r.hostPlayerId,revision:r.revision,players:[...r.players.values()].map(p=>({id:p.id,name:p.name,slot:p.slot,ready:p.ready,connected:p.connected,isBot:!!p.isBot})),messages:r.messages.slice(-60),started:!!r.started,game:r.game?{round:r.game.round,phase:r.game.phase,kind:r.game.kind,hp:r.game.hp,schedule:r.game.schedule}:null});
function broadcast(r){captureResearchResult(r);r.revision++;for(const p of r.players.values()){const res=clients.get(p.id);if(res&&!res.destroyed)try{res.write(`event: state\ndata: ${JSON.stringify(playerView(r,p))}\n\n`)}catch{}}}
function cleanupRoom(r){if(![...r.players.values()].some(p=>!p.isBot)){for(const bot of [...r.players.values()].filter(p=>p.isBot))r.players.delete(bot.id);rooms.delete(r.code)}else if(r.players.size===0)rooms.delete(r.code)}
// In 2–8-player games an intentional leave eliminates only the leaver.
function finishAbandonedMatch(r,reason='opponent_left',explicitWinnerSlot=null){
 const g=r.game;if(!r.started||!g||g.phase==='finished')return;
 if(explicitWinnerSlot===null)return;
 const survivors=living(r);
 if(survivors.length!==1||survivors[0].slot!==explicitWinnerSlot)return;
 if(g.market)market.close(r);if(g.auction&&!g.auction.closed)auction.playerLeft(r,g.auction.lots[g.auction.index]?.bidderSlot);g.winnerSlot=explicitWinnerSlot;g.endReason=reason;g.phase='finished';g.endsAt=Date.now();g.earlyEndsAt=null;g.version++;broadcast(r);
}
function removePlayer(p){
 const r=rooms.get(p.room);if(!r)return;
 if(r.game?.market)market.cancelSeller(r,p.slot);if(r.game?.auction)auction.playerLeft(r,p.slot);
 if(r.started&&r.game&&r.game.phase!=='finished'&&r.game.hp[p.slot]>0){r.game.hp[p.slot]=0;captureResearchResult(r,p.slot);}
 r.players.delete(p.id);
 if(r.game?.kind==='pvp'&&['prep','augment','augment-sync','intro'].includes(r.game.phase))prepareUpcomingPairs(r);
 // The host is an identity, not slot zero. Transfer authority before the room is broadcast.
 if(r.hostPlayerId===p.id){const successor=[...r.players.values()].filter(x=>!x.isBot).sort((a,b)=>a.slot-b.slot)[0];r.hostPlayerId=successor?.id||null;if(successor)r.messages.push({system:true,text:`${successor.name} 방장 승계`,at:Date.now()});}
 // A dropout must not consume a draft turn or an unearned item bundle.
 const sel=r.game?.phase==='special'&&r.game.specialType==='selection'?r.game.selection:null;
 if(sel){const index=sel.order.indexOf(p.slot);if(index>=0){sel.order.splice(index,1);if(index<sel.wave)sel.wave--;else if(index===sel.wave)r.game.endsAt=sel.wave<sel.order.length?Date.now()+15000:Date.now();r.game.version++;}}
 // If a paired PvP opponent leaves mid-combat, the survivor gets a bye rather
 // than taking damage from a battle against someone no longer in the match.
 if(r.game?.phase==='combat'&&r.game.kind==='pvp'){
  const pairs=r.game.pairs||[],paired=pairs.find(pair=>pair.a===p.slot||pair.b===p.slot);
  if(paired){const partner=paired.a===p.slot?paired.b:paired.a;r.game.pairs=pairs.filter(pair=>pair!==paired);
   if(r.game.hp[partner]>0){r.game.byeCounts??={};r.game.byeCounts[partner]=(r.game.byeCounts[partner]||0)+1;r.game.previousByeSlot=partner;}
   r.game.version++;
  }
 }
 const s=clients.get(p.id);clients.delete(p.id);if(s&&!s.destroyed)s.end();
 r.messages.push({system:true,text:`${p.name} 퇴장`,at:Date.now()});
 if(r.started&&r.game&&r.game.phase!=='finished'){const remain=living(r);if(remain.length<=1){if(r.game.market)market.close(r);if(r.game.auction&&!r.game.auction.closed)auction.playerLeft(r,r.game.auction.lots[r.game.auction.index]?.bidderSlot);r.game.phase='finished';r.game.winnerSlot=remain[0]?.slot??null;r.game.endReason='opponent_left';r.game.endsAt=Date.now();r.game.version++}else refreshEarlyFinish(r)}
 broadcast(r);cleanupRoom(r);
}
const getPlayer=(req,body)=>{const token=String(req.headers['x-live-token']||body?.token||'');for(const r of rooms.values())for(const p of r.players.values())if(p.token===token)return {p,r};return null};
const readBody=req=>new Promise((resolve,reject)=>{let size=0,buf='';req.on('data',c=>{size+=c.length;if(size>16384){reject(new Error('요청 크기 초과'));req.destroy();return}buf+=c});req.on('end',()=>{try{resolve(JSON.parse(buf||'{}'))}catch{reject(new Error('잘못된 JSON'))}});req.on('error',reject)});
async function handleAction(req,res,body){const url=new URL(req.url,'http://localhost');if(url.pathname==='/api/register' || url.pathname==='/api/login'){
const username = String(body.username||'').trim().toLowerCase(), password=String(body.password||'');
if(!/^[a-z0-9_]{3,20}$/.test(username) || password.length<8 || password.length>128)return reply(res,400,{error:'아이디는 영문·숫자·_ 3~20자, 비밀번호는 8~128자로 입력하십시오.'});
if(!authGuard(req,username,url.pathname==='/api/register'))return reply(res,429,{error:'요청이 많습니다. 1분 후 다시 시도해 주세요.'});
if(url.pathname==='/api/register'){
 const nickname=validNickname(body.nickname);if(!nickname)return reply(res,400,{error:'닉네임은 2~16자로 입력하십시오.'});
 if(accounts[username]){authFailure(req,username,true);return reply(res,409,{error:'이미 사용 중인 아이디입니다.'});}
 const salt=crypto.randomBytes(16).toString('hex');accounts[username]={salt,hash:passwordHash(password,salt),nickname,training:{recommendation:true,completed:false}};await saveAccounts();authSuccess(username);
}else{const acc=accounts[username];if(!acc){authFailure(req,username);return reply(res,401,{error:'아이디 또는 비밀번호를 확인하십시오.'});}const expected=Buffer.from(acc.hash,'hex'),actual=Buffer.from(passwordHash(password,acc.salt),'hex');if(expected.length!==actual.length||!crypto.timingSafeEqual(expected,actual)){authFailure(req,username);return reply(res,401,{error:'아이디 또는 비밀번호를 확인하십시오.'});}authSuccess(username);}
const session=id();sessions.set(session,username);return reply(res,200,{session,username,nickname:nickOf(username),profile:researcherView(username)});
}
if(url.pathname==='/api/me'){const username=authAccount(req,body);return username?reply(res,200,{username,nickname:nickOf(username),profile:researcherView(username)}):reply(res,401,{error:'로그인이 필요합니다.'})}
if(url.pathname==='/api/training-recommendation'){const username=authAccount(req,body);if(!username||!accounts[username])return reply(res,401,{error:'로그인이 필요합니다.'});const acc=accounts[username];acc.training??={recommendation:false,completed:false};acc.training.recommendation=false;await saveAccounts();return reply(res,200,{ok:true});}
if(url.pathname==='/api/profile'||url.pathname==='/api/profile-finish'||url.pathname==='/api/profile-representative'){
 const username=authAccount(req,body);if(!username||!accounts[username])return reply(res,401,{error:'로그인이 필요합니다.'});
 if(url.pathname==='/api/profile-representative'){if(body.characterId!==null&&!validRepresentative(body.characterId))return reply(res,400,{error:'선택할 수 없는 실험체입니다.'});researcherData(username).representative=body.characterId;await saveAccounts();}
 if(url.pathname==='/api/profile-finish'){
  if(!RESEARCH_FINISHES.includes(body.finish))return reply(res,400,{error:'사용할 수 없는 인증체 재질입니다.'});
  const data=researcherData(username);if(body.migrate!==true||!RESEARCH_FINISHES.includes(data.finish)){data.finish=body.finish;await saveAccounts();for(const r of rooms.values())if([...r.players.values()].some(p=>p.username===username))broadcast(r);}
 }
 return reply(res,200,{profile:researcherView(username)});
}
 if(url.pathname==='/api/rejoin'){
  const username=authAccount(req,body);
  if(!username)return reply(res,401,{error:'로그인이 필요합니다.'});
  const matches=[...rooms.values()].filter(r=>!r.started||r.game?.phase!=='finished'||r.training).sort((a,b)=>Number(a.game?.phase==='finished')-Number(b.game?.phase==='finished')||Number(b.started)-Number(a.started));
  const found=matches.flatMap(r=>[...r.players.values()].filter(p=>p.username===username&&(!r.started||r.training||r.game.hp[p.slot]>0)).map(p=>({r,p})))[0];
  if(!found)return reply(res,404,{error:'복귀할 참가 중인 방이 없습니다.'});
  return reply(res,200,{token:found.p.token,playerId:found.p.id,room:playerView(found.r,found.p)});
 }
if(url.pathname==='/api/nickname'){const username=authAccount(req,body);if(!username)return reply(res,401,{error:'로그인이 필요합니다.'});const nickname=validNickname(body.nickname);if(!nickname)return reply(res,400,{error:'닉네임은 2~16자로 입력하십시오.'});accounts[username].nickname=nickname;await saveAccounts();for(const r of rooms.values()){let modified=false;for(const p of r.players.values())if(p.username===username){p.name=nickname;modified=true}if(modified)broadcast(r)}return reply(res,200,{nickname})}
if(url.pathname==='/api/rooms'){
  const username=authAccount(req,body);if(!username)return reply(res,401,{error:'로그인이 필요합니다.'});
  const list=[...rooms.values()].filter(r=>!r.training&&!r.started&&r.players.size<r.maxPlayers)
    .map(r=>({roomId:r.code,name:r.displayName||'대기실',isPublic:r.isPublic!==false,requiresPassword:r.isPublic===false,maxPlayers:r.maxPlayers,playerCount:r.players.size,hostName:r.players.get(r.hostPlayerId)?.name||'방장',createdAt:r.createdAt||0}))
    .sort((a,b)=>b.createdAt-a.createdAt).slice(0,50);
  return reply(res,200,{rooms:list});
 }

 if(url.pathname==='/api/logout'){sessions.delete(String(req.headers['x-live-session']||body.session||''));return reply(res,200,{ok:true})}
if(url.pathname==='/api/create'||url.pathname==='/api/training-create'){
 const username=authAccount(req,body);if(!username)return reply(res,401,{error:'먼저 로그인해 주세요.'});
 const existing=activeMembership(username);if(existing)return reply(res,409,{error:'이미 참가 중인 방이 있습니다. 기존 방에 복귀하거나 퇴장한 뒤 새 방을 만드세요.'});
 const training=url.pathname==='/api/training-create',maxPlayers=8;
 const isPublic=!training&&body.isPublic!==false,password=String(body.password||'');
 if(!training&&!isPublic&&(password.length<4||password.length>12))return reply(res,400,{error:'비밀번호 방은 4~12자의 비밀번호가 필요합니다.'});
 let code;do{code=crypto.randomBytes(12).toString('hex')}while(rooms.has(code));
 const displayName=String(body.roomName||'').replace(/[<>\u0000-\u001f]/g,'').trim().slice(0,32)||(isPublic?'공개 대기실':'비밀번호 대기실');
 const salt=isPublic?null:crypto.randomBytes(16).toString('hex');
 const r={code,training,displayName:training?'기초훈련':displayName,isPublic,roomPasswordSalt:salt,roomPasswordHash:isPublic?null:passwordHash(password,salt),createdAt:Date.now(),maxPlayers,players:new Map(),hostPlayerId:null,messages:[],revision:0};
 rooms.set(code,r);return join(r,res,username);
}
if(url.pathname==='/api/join'){
 const username=authAccount(req,body);if(!username)return reply(res,401,{error:'먼저 로그인해 주세요.'});
 // roomId is an opaque selection token supplied by the room discovery list, not a player-entered code.
 const roomId=String(body.roomId||'').trim();
 const r=rooms.get(roomId);if(!r)return reply(res,404,{error:'해당 대기실을 찾을 수 없습니다. 목록을 새로고침해 주세요.'});
 if(activeMembership(username))return reply(res,409,{error:'이미 참가한 방이 있습니다. 기존 방으로 복귀해 주세요.'});
 if(r.training||r.started)return reply(res,409,{error:'참가할 수 없는 대기실입니다.'});
 if(r.players.size>=r.maxPlayers)return reply(res,409,{error:'대기실 정원이 가득 찼습니다.'});
 if(r.isPublic===false){
  const password=String(body.password||'');
  if(password.length<4||password.length>12)return reply(res,400,{error:'방 비밀번호는 4~12자로 입력해 주세요.'});
  const result=guardPrivateRoom(username,r.code,r.roomPasswordSalt,r.roomPasswordHash,password);
  if(!result.ok)return reply(res,429,{error:result.blocked?'비밀번호 입력 횟수를 초과했습니다. 1분 뒤 다시 시도해 주세요.':'방 비밀번호가 일치하지 않습니다.'});
 }
 return join(r,res,username);
}
const auth=getPlayer(req,body);if(!auth)return reply(res,401,{error:'인증되지 않은 참가자입니다.'});const {r,p}=auth;
if(url.pathname==='/api/spectate'){
  try{return reply(res,200,battleIntel.getSpectate(r.game,Number(body.slot),Number(body.round)))}catch(e){return reply(res,409,{error:e.message})}
}
if(r.training&&!p.isBot){const endpoint=url.pathname.slice(5),reason=training.validate(r,p,endpoint,body);if(reason)return reply(res,409,{error:reason});const d=training.descriptor(r,p);if(endpoint==='training-observe'){training.accepted(r,p,d,endpoint,body);broadcast(r);return reply(res,200,{ok:true});}if(endpoint==='training-retry'){training.retry(r);broadcast(r);return reply(res,200,{ok:true});}const end=res.end;res.end=function(...args){if(this.statusCode>=200&&this.statusCode<300&&training.accepted(r,p,d,endpoint,body))broadcast(r);return end.apply(this,args);};}
if(url.pathname==='/api/leave'){removePlayer(p);return reply(res,200,{ok:true})}
if(url.pathname==='/api/bot-add'){
 if(r.started)return reply(res,409,{error:'경기가 시작된 뒤에는 봇을 추가할 수 없습니다.'});
 if(p.id!==r.hostPlayerId||p.isBot)return reply(res,403,{error:'방장만 봇을 관리할 수 있습니다.'});
 if(r.players.size>=r.maxPlayers)return reply(res,409,{error:'대기실 정원이 가득 찼습니다.'});
 const slot=Array.from({length:r.maxPlayers},(_,i)=>i).find(i=>![...r.players.values()].some(x=>x.slot===i));
 if(slot===undefined)return reply(res,409,{error:'빈 슬롯이 없습니다.'});
 const bot={id:id(),token:id(),room:r.code,username:null,name:`BOT ${String(slot+1).padStart(2,'0')}`,slot,isBot:true,ready:true,connected:true,disconnectedAt:null,team:[],progress:{exploration:{visited:[],stacks:0},infiltration:0,infiltrationRewards:0,bloodMoonGranted:false}};
 r.players.set(bot.id,bot);r.messages.push({system:true,text:`${bot.name} 추가`,at:Date.now()});broadcast(r);return reply(res,200,{ok:true,slot});
}
if(url.pathname==='/api/bot-remove'){
 if(r.started)return reply(res,409,{error:'경기가 시작된 뒤에는 봇을 제거할 수 없습니다.'});
 if(p.id!==r.hostPlayerId||p.isBot)return reply(res,403,{error:'방장만 봇을 관리할 수 있습니다.'});
 const target=r.players.get(String(body.botId||''));if(!target?.isBot)return reply(res,404,{error:'제거할 봇이 없습니다.'});
 removePlayer(target);return reply(res,200,{ok:true});
}
if(url.pathname==='/api/ready'){if(r.started)return reply(res,409,{error:'이미 게임이 시작되었습니다.'});p.ready=!!body.ready;broadcast(r);return reply(res,200,{ok:true})}
if(url.pathname==='/api/purple-config'){
 const g=r.game;if(!g||g.phase!=='prep'||g.hp[p.slot]<=0||!p.assets)return reply(res,409,{error:'준비 단계에서만 보라 인퓨전을 설정할 수 있습니다.'});
 const kind=String(body.kind||''),v=body.value,ids=p.augments||[],allowed={affiliation:'P08',transcendId:'P02',item:'P03',tiles:'P25',baitId:'P43',tactic:'P41',target:'P14',chimeraId:'P24',synthesisId:'P33'};
 if(!allowed[kind]||!ids.includes(allowed[kind]))return reply(res,403,{error:'소유하지 않은 보라 인퓨전 설정입니다.'});
 const board=(p.assets.owned||[]).filter(o=>o.location==='board');
 if(['transcendId','baitId'].includes(kind)&&!board.some(o=>`A:${o.characterId}:${o.uid}`===v||String(o.uid)===String(v)))return reply(res,400,{error:'배치된 실험체를 선택하십시오.'});
 if(['chimeraId','synthesisId'].includes(kind)&&v!==''&&!board.some(o=>String(o.uid)===String(v)))return reply(res,400,{error:'해당 출전 슬롯의 보유 실험체를 선택해야 합니다.'});
 if(kind==='affiliation'&&!supplyRoster.some(q=>q.affiliations?.includes(v)))return reply(res,400,{error:'알 수 없는 소속입니다.'});
 if(kind==='target'&&!supplyRoster.some(q=>q.id===v&&!q.pveOnly))return reply(res,400,{error:'목표 실험체가 존재하지 않습니다.'});
 if(kind==='tactic'&&!['rush','shield','long'].includes(v))return reply(res,400,{error:'선택할 수 없는 지령입니다.'});
 if(kind==='tiles'&&(!Array.isArray(v)||v.length!==2||v.some(a=>!Array.isArray(a)||a.length!==2||!a.every(n=>Number.isInteger(n)&&n>=0&&n<3))))return reply(res,400,{error:'강화칸은 정확히 2개 선택해야 합니다.'});
 if(kind==='tiles'&&v[0].join(',')===v[1].join(','))return reply(res,400,{error:'서로 다른 강화칸을 선택해야 합니다.'});
 if(kind==='item'&&(!board.some(o=>(o.items||[]).includes(v))||!require('../shared/items.js').recipes.some(r=>r[0]===v)))return reply(res,400,{error:'해당 완성 장비가 없습니다.'});
 p.purpleChoice??={};if(['chimeraId','synthesisId'].includes(kind)){if(v==='')delete p.purpleChoice[kind];else p.purpleChoice[kind]=String(v);}else p.purpleChoice[kind]=v;if(kind==='target'&&p.assets.purpleTarget!==v){p.assets.purpleTarget=v;p.assets.purplePaidRerolls=0;}
 p.roundReady=false;refreshEarlyFinish(r);broadcast(r);return reply(res,200,{ok:true});
}
if(url.pathname==='/api/round-ready'){if(!r.game||r.game.phase!=='prep'||r.game.hp[p.slot]<=0)return reply(res,409,{error:'준비 단계가 아닙니다.'});if(body.ready&&!r.training&&['farm','pvp','boss'].includes(r.game.kind)&&!p.team?.length)return reply(res,409,{error:'전투 준비에는 실험체를 1명 이상 배치해야 합니다.'});if(body.ready&&r.game.augment&&!r.game.augment.picks[p.slot])return reply(res,409,{error:'인퓨전을 선택한 뒤 준비 완료할 수 있습니다.'});p.roundReady=!!body.ready;refreshEarlyFinish(r);broadcast(r);return reply(res,200,{ok:true})}
 if(url.pathname==='/api/intro-complete'){
  const g=r.game;
  if(!g||g.phase!=='intro'||g.round!==Number(body.round)||g.hp[p.slot]<=0)return reply(res,409,{error:'라운드 연출 단계가 아닙니다.'});
  g.introReady??={};g.introReady[p.slot]=true;
  if(living(r).every(x=>g.introReady[x.slot]))g.earlyEndsAt=Math.max(Date.now()+100,g.introStartedAt+1850);
  broadcast(r);return reply(res,200,{ok:true});
 }
if(url.pathname==='/api/supply-pick'){
 if(!r.game||![5,16].includes(r.game.round)||!['supply','result'].includes(r.game.phase))return reply(res,409,{error:'보급 선택 시간이 아닙니다.'});
 const slot=p.slot, choice=Number(body.choice), options=r.game.supplyOptions?.[slot];
  if(r.game.hp[slot]<=0)return reply(res,409,{error:'탈락자는 선택할 수 없습니다.'});
 if(r.game.supplyResolved?.[slot])return reply(res,409,{error:'보상을 이미 선택했습니다.'});
 if(!options||!Number.isInteger(choice)||choice<0||choice>=3)return reply(res,400,{error:'잘못된 보상 선택'});
 r.game.supplyResolved[slot]=options[choice];if(p.assets){economy.grant(p.assets,options[choice],`r${r.game.round}:supply:${slot}`);p.team=economy.ownTeam(p.assets);p.mastery=p.assets.level;}refreshEarlyFinish(r);broadcast(r);return reply(res,200,{ok:true});
}
if(url.pathname==='/api/boss-done'){
 const g=r.game,entry=g?.boss?.results[p.slot];
 if(!g||g.kind!=='boss'||g.phase!=='combat'||!entry||g.hp[p.slot]<=0)return reply(res,409,{error:'보스 전투 단계가 아닙니다.'});
 if(Number(body.round)!==g.round)return reply(res,409,{error:'지난 라운드 완료 요청입니다.'});
 if(Date.now()-g.combatStartedAt<Math.min(60,entry.time)*1000-250)return reply(res,409,{error:'보스 전투가 아직 종료되지 않았습니다.'});
 p.farmDone=true;refreshEarlyFinish(r);broadcast(r);return reply(res,200,{ok:true});
}
if(url.pathname==='/api/farm-done'){if(!r.game||r.game.kind!=='farm'||r.game.phase!=='combat'||!r.game.pve||r.game.hp[p.slot]<=0)return reply(res,409,{error:'파밍 단계가 아닙니다.'});if(Number(body.round)!==r.game.round)return reply(res,409,{error:'지난 라운드 보고입니다.'});const farm=r.game.farmResults?.[p.slot];const expected=farm?.time;const elapsed=Date.now()-r.game.combatStartedAt;if(elapsed<1000||farm?.won!==false&&Number.isFinite(expected)&&elapsed<Math.min(60,expected)*1000-250)return reply(res,409,{error:'파밍 전투가 아직 종료되지 않았습니다.'});p.farmDone=true;refreshEarlyFinish(r);broadcast(r);return reply(res,200,{ok:true})}
if(url.pathname==='/api/start'){if(p.id!==r.hostPlayerId)return reply(res,403,{error:'방장만 시작할 수 있습니다.'});if(r.started)return reply(res,409,{error:'이미 시작했습니다.'});if(r.players.size<2||!([...r.players.values()].every(x=>x.ready&&x.connected)))return reply(res,409,{error:'최소 2명 접속 및 전원 준비가 필요합니다.'});initializeMatch(r);broadcast(r);return reply(res,200,{ok:true})}
if(url.pathname==='/api/augment-assets-ready'){
 const g=r.game;if(!g||!['prep','augment-sync'].includes(g.phase)||!g.augment||Number(body.round)!==g.round||g.hp[p.slot]<=0||!g.augment.picks[p.slot])return reply(res,409,{error:'증강 다운로드 확인 단계가 아닙니다.'});
 if(g.augment.downloads[p.slot])return reply(res,200,{ok:true,readyCount:Object.values(g.augment.downloads).filter(Boolean).length});
 g.augment.downloads[p.slot]=true;g.augment.revision++;
 if(g.phase==='augment-sync'&&augment.allDownloaded(g.augment,living(r)))g.earlyEndsAt=Date.now()+350;
 g.version++;broadcast(r);return reply(res,200,{ok:true,readyCount:Object.values(g.augment.downloads).filter(Boolean).length});
}
if(url.pathname==='/api/augment-reroll'||url.pathname==='/api/augment-pick'){
 const g=r.game;
 if(!g||!['prep','augment'].includes(g.phase)||!g.augment||g.hp[p.slot]<=0||g.round!==Number(body.round)||Date.now()>=g.endsAt||g.earlyEndsAt&&Date.now()>=g.earlyEndsAt)return reply(res,409,{error:'인퓨전 선택 시간이 아닙니다.'});
 try{
  const result=url.pathname==='/api/augment-reroll'?augment.reroll(g.augment,p,body.choice):augment.pick(g.augment,p,body.choice);
  if(url.pathname==='/api/augment-pick'&&p.assets)p.assets.infusionIds=[...(p.augments||[])];
  if(p.assets)p.assets.augmentIds=[...(p.augments||[])];
  if(g.phase==='augment'&&augment.allChosen(g.augment,living(r)))g.earlyEndsAt=Date.now()+250;
  if(g.phase==='prep'){p.roundReady=false;refreshEarlyFinish(r);}
  g.version++;broadcast(r);return reply(res,200,{ok:true,result});
 }catch(e){return reply(res,409,{error:e.message})}
}
if(url.pathname==='/api/chat'){const text=String(body.text||'').trim().slice(0,240);if(!text)return reply(res,400,{error:'빈 메시지'});const now=Date.now();if(now-(p.lastChat||0)<350)return reply(res,429,{error:'채팅을 너무 빠르게 보냈습니다.'});p.lastChat=now;r.messages.push({id:id(),playerId:p.id,name:p.name,text,at:now});r.messages=r.messages.slice(-60);broadcast(r);return reply(res,200,{ok:true})}
if(url.pathname==='/api/selection-pick'){
 const g=r.game,sel=g?.selection;if(g?.phase!=='special'||g.specialType!=='selection'||!sel)return reply(res,409,{error:'선점 진행 중이 아닙니다.'});
 const wave=sel.order.slice(sel.wave,sel.wave+1);
 if(!wave.includes(p.slot)||g.hp[p.slot]<=0||sel.resolved[p.slot])return reply(res,409,{error:'현재 선점 차례가 아닙니다.'});
 const choice=Number(body.choice),candidate=sel.candidates[choice];if(!Number.isInteger(choice)||!candidate||candidate.claimedBy!==null)return reply(res,409,{error:'이미 선택됐거나 존재하지 않는 후보입니다.'});
 candidate.claimedBy=p.slot;sel.resolved[p.slot]={characterId:candidate.characterId,star:1,item:candidate.item};if(p.assets){economy.grant(p.assets,{type:'selection',...sel.resolved[p.slot]},`r${g.round}:selection:${p.slot}`);p.team=economy.ownTeam(p.assets);p.mastery=p.assets.level;}
 if(wave.every(slot=>!!sel.resolved[slot]))g.endsAt=Date.now();broadcast(r);return reply(res,200,{ok:true});
 }
 if(url.pathname==='/api/auction-unit-choice'){
 if(!r.started||!p.assets)return reply(res,409,{error:'진행 중인 경기에서만 선택할 수 있습니다.'});
 try{const choice=auction.chooseUnit(r,p,String(body.choiceId||''),String(body.characterId||''));r.game.version++;broadcast(r);return reply(res,200,{ok:true,...choice});}
 catch(e){return reply(res,409,{error:e.message});}
}
if(url.pathname==='/api/auction'){
  const g=r.game;if(!g||g.phase!=='special'||g.specialType!=='auction'||!g.auction)return reply(res,409,{error:'경매가 진행 중이지 않습니다.'});
  try{const bid=auction.bid(r,p,body.amount);g.endsAt=g.auction.endsAt;g.version++;broadcast(r);return reply(res,200,{ok:true,...bid})}
  catch(e){return reply(res,409,{error:e.message})}
 }
 if(url.pathname==='/api/market'){
  const allowed=['list','buy','cancel','ready'];if(!allowed.includes(body.cmd))return reply(res,400,{error:'알 수 없는 거래 요청'});
  try{
   const outcome=market.act(r,p,body.cmd,body);
   if(body.cmd==='ready'){
    if(outcome.allReady&&!r.game.earlyEndsAt)r.game.earlyEndsAt=Math.min(r.game.endsAt,Date.now()+3000);
    if(!outcome.allReady)r.game.earlyEndsAt=null;
   }else r.game.earlyEndsAt=null;
   r.game.version++;broadcast(r);return reply(res,200,{ok:true,...outcome});
  }catch(e){return reply(res,409,{error:e.message})}
 }
 if(url.pathname==='/api/advance'){return reply(res,403,{error:'라운드 변경은 서버가 관리합니다.'})}
if(url.pathname==='/api/economy'){
  if(!r.game||r.game.hp[p.slot]<=0||!p.assets)return reply(res,409,{error:'경제 동작을 할 수 없습니다.'});
  if(body.round!=null&&Number(body.round)!==r.game.round)return reply(res,409,{error:'라운드가 변경되었습니다.'});
  const inventoryCombat=r.game.phase==='combat'&&r.game.kind==='pvp'&&!r.game.pve;
  if(r.game.phase!=='prep'&&!(inventoryCombat&&['craft','sell-item'].includes(body.cmd)))return reply(res,409,{error:'결투 중에는 인벤토리 아이템 합성·판매만 가능합니다.'});
  const allowed=['buy','buy-board','reroll','lock','invest','team-stat','team-reset','sell-unit','sell-item','craft','forge','equip','equip-soldier','deploy','recall','swap','bench-swap'];
  if(!allowed.includes(body.cmd))return reply(res,400,{error:'경제 명령이 올바르지 않습니다.'});
  try{if(body.cmd==='buy'&&(!body.characterId||p.assets.shop[Number(body.index)]!==body.characterId))throw Error('상점 상품이 변경되었습니다. 다시 선택해 주세요.');p.assets.infusionIds=p.augments||[];economy.action(p.assets,body.cmd,body);economy.purpleChoices(p);p.progress.blueErebosSales=p.assets.blueErebosSales||0;p.team=economy.ownTeam(p.assets);p.mastery=p.assets.level;p.roundReady=false;refreshEarlyFinish(r);}catch(e){return reply(res,409,{error:e.message})}
  broadcast(r);return reply(res,200,{ok:true});
 }
 if(url.pathname==='/api/team'&&p.assets){
  if(!r.game||r.game.phase!=='prep'||r.game.hp[p.slot]<=0)return reply(res,409,{error:'배치 변경은 준비 단계에서만 가능합니다.'});
  const rows=body.team;
  const boardLimit=p.augments?.includes('P01')?4:3;
  if(!Array.isArray(rows)||rows.length>boardLimit)return reply(res,400,{error:`배치 최대 ${boardLimit}명`});
  const used=new Set(),uidSet=new Set(),updates=[];
  for(const unit of rows){
   const uid=Number(unit.ownedId),mine=p.assets.owned.find(o=>o.uid===uid);
   if(!mine||uidSet.has(uid)||mine.characterId!==unit.characterId||mine.star!==unit.star
    ||JSON.stringify(mine.items)!==JSON.stringify(unit.items)||!Number.isInteger(unit.x)||unit.x<0||unit.x>2
    ||!Number.isInteger(unit.y)||unit.y<0||unit.y>2||used.has(unit.x+','+unit.y))return reply(res,409,{error:'소유하지 않거나 잘못된 배치입니다.'});
   uidSet.add(uid);used.add(unit.x+','+unit.y);updates.push({mine,x:unit.x,y:unit.y});
  }
  const prospective=p.assets.owned.filter(o=>uidSet.has(o.uid));
  if(p.assets.owned.filter(o=>!uidSet.has(o.uid)).length>8)return reply(res,409,{error:'벤치가 가득 찼습니다.'});
  const current=p.assets.owned.filter(o=>o.location==='board');if(current.length===updates.length&&updates.every(({mine,x,y})=>mine.location==='board'&&mine.x===x&&mine.y===y))return reply(res,200,{ok:true,unchanged:true});
  for(const o of p.assets.owned){o.location='bench';o.x=null;o.y=null}
  for(const {mine,x,y} of updates){mine.location='board';mine.x=x;mine.y=y}
  economy.reconcileSoldierItems(p.assets);p.team=economy.ownTeam(p.assets);p.mastery=p.assets.level;p.roundReady=false;refreshEarlyFinish(r);
  broadcast(r);return reply(res,200,{ok:true});
 }
 if(url.pathname==='/api/team'){const rows=body.team;if(!Array.isArray(rows)||rows.length>3)return reply(res,400,{error:'배치 최대 3명'});const used=new Set();for(const u of rows){if(typeof u.characterId!=='string'||!/^[a-z-]{1,32}$/.test(u.characterId)||!Number.isInteger(u.x)||u.x<0||u.x>2||!Number.isInteger(u.y)||u.y<0||u.y>2||!Number.isInteger(u.star)||u.star<1||u.star>3)return reply(res,400,{error:'잘못된 배치'});const key=`${u.x},${u.y}`;if(used.has(key))return reply(res,400,{error:'중복 배치'});used.add(key);if(u.items!==undefined&&(!Array.isArray(u.items)||u.items.length>3))return reply(res,400,{error:'장비 초과'})}if(r.game&&r.game.phase!=='prep')return reply(res,409,{error:'준비 시간에만 배치 변경 가능'});if(r.game&&r.game.hp[p.slot]<=0)return reply(res,409,{error:'탈락자는 배치할 수 없습니다.'});p.team=rows.map(({characterId,x,y,star,items})=>({characterId,x,y,star,items:Array.isArray(items)?items.slice(0,3):[]}));p.mastery=Number.isInteger(body.mastery)?Math.min(20,Math.max(1,body.mastery)):1;p.ready=false;if(r.game?.phase==='prep'){p.roundReady=false;refreshEarlyFinish(r)}broadcast(r);return reply(res,200,{ok:true})}
return reply(res,404,{error:'요청 없음'});
}
function initializeMatch(r){r.started=true;if(!r.training)research.start(r);for(const member of r.players.values()){member.assets=economy.makeInitial();member.team=economy.ownTeam(member.assets);member.mastery=member.assets.level;member.augments=[];member.assets.augmentIds=[];member.purpleChoice={};member.purpleLosses=0;member.sniperPool=boardEffects.sniperPool();}for(const member of r.players.values())member.progress={exploration:{visited:[],stacks:0},infiltration:0,infiltrationRewards:0,bloodMoonGranted:false};r.game={round:1,kind:'farm',phase:'prep',endsAt:r.training?Number.MAX_SAFE_INTEGER:Date.now()+60000,hp:Array.from({length:r.maxPlayers},(_,i)=>[...r.players.values()].some(p=>p.slot===i)?100:0),schedule:createSchedule(),byeCounts:{},previousByeSlot:null,lastOpponents:{},version:1,seed:0,battle:null,pairs:[],earlyEndsAt:null};r.game.augment=augment.open(living(r),1);for(const member of r.players.values()){member.roundReady=false;member.farmDone=false}if(r.training){r.game.augment=augment.open(living(r),1,()=>0);training.setup(r,augment);}}
function join(r,res,username){const slot=Array.from({length:r.maxPlayers},(_,i)=>i).find(i=>![...r.players.values()].some(p=>p.slot===i));if(slot===undefined)return reply(res,409,{error:'대기실에 빈 자리가 없습니다.'});const p={id:id(),token:id(),room:r.code,username,name:nickOf(username),slot,ready:false,connected:false,disconnectedAt:Date.now(),team:[],progress:{exploration:{visited:[],stacks:0},infiltration:0,infiltrationRewards:0,bloodMoonGranted:false}};r.players.set(p.id,p);if(!r.hostPlayerId)r.hostPlayerId=p.id;r.messages.push({system:true,text:`${p.name} 입장`,at:Date.now()});if(r.training){const bot={id:id(),token:id(),room:r.code,username:null,name:'훈련 AI',slot:1,isBot:true,ready:true,connected:true,disconnectedAt:null,team:[]};r.players.set(bot.id,bot);p.ready=true;initializeMatch(r);}broadcast(r);reply(res,200,{token:p.token,playerId:p.id,room:playerView(r,p)})}

// Early transition only when EVERY connected participant has completed this phase.
// The 60s deadline stays authoritative; a five-second early countdown never extends it.
function refreshEarlyFinish(r){
 const g=r.game;if(!g||!['prep','combat','supply'].includes(g.phase))return;
 const players=living(r);
 const eligible=players.length>=2&&players.every(p=>p.connected&&(g.phase==='prep'?(p.roundReady&&(!g.augment||!!g.augment.picks[p.slot])):g.phase==='supply'?!!g.supplyResolved?.[p.slot]:(g.pve&&p.farmDone)));
 if(eligible){if(!g.earlyEndsAt)g.earlyEndsAt=Date.now()+(g.phase==='supply'?250:5000);}
 else g.earlyEndsAt=null;
}
// Reveal the *actual* upcoming duel during preparation, not a misleading random opponent.
// A pairing is only counted as a bye once combat begins.
function prepareUpcomingPairs(r){
 const g=r.game;if(!g||g.kind!=='pvp'){if(g){g.nextPairs=[];g.nextByeSlot=null;}return;}
 const players=living(r).sort((a,b)=>a.slot-b.slot);
 const {pairs,bye,reset,plan}=pairSurvivors(players,g.hp,r.training?()=>0.999999:Math.random,{byeCounts:g.byeCounts||{},previousByeSlot:g.previousByeSlot,lastOpponents:g.lastOpponents||{},encounters:g.encounters||[],pairPlan:g.pairPlan});
 g.nextPairReset=reset;g.nextPairPlan=plan||null;
 g.nextPairs=pairs.map(([a,b])=>({a:a.slot,b:b.slot}));g.nextByeSlot=bye?.slot??null;
}
// Room-authoritative, variable-population match loop. A PvP phase pairs every living player;
// one unmatched player receives a bye (no health loss).
function settlePurplePvp(r,pair){
 const outcome=pair.battle?.outcome||'무승부',players=[...r.players.values()];
 for(const [slot,won,lost,opponentSlot] of [[pair.a,outcome==='A팀 승리',outcome==='B팀 승리'||outcome==='양 팀 패배',pair.b],[pair.b,outcome==='B팀 승리',outcome==='A팀 승리'||outcome==='양 팀 패배',pair.a]]){
  const p=players.find(v=>v.slot===slot),foe=players.find(v=>v.slot===opponentSlot);
  if(!p?.assets)continue;
  const contractors=pair.battle?.contractors?.[slot===pair.a?"A":"B"];if(contractors&&foe)economy.grant(p.assets,{type:"credits",value:contractors>=2?3:1},`r${r.game.round}:contractor:${slot}`);
  economy.settleItemKillCredits(p.assets,r.game.round,slot,pair.battle?.itemKillCredits?.[slot===pair.a?'A':'B']);
  grayEconomy.settlePvP(p.assets,{round:r.game?.round||0,won,lost,kills:pair.battle?.grayReport?.[slot===pair.a?'A':'B']?.kills||0});
  if(p.augments?.includes('P36')){
   if(won){p.assets.credits+=2;p.purpleLosses=0;}
   if(lost){p.assets.credits+=3;p.purpleLosses=Math.min(5,(p.purpleLosses||0)+1);}
  }
  if(won&&p.augments?.includes('P30')&&foe?.assets){
   const idx=foe.assets.items.findIndex(n=>require('../shared/items.js').all[n]?.basic);
   if(idx>=0){const [loot]=foe.assets.items.splice(idx,1);economy.giveItem(p.assets,loot);}
   else {const n=Math.min(3,Math.max(0,foe.assets.credits));foe.assets.credits-=n;p.assets.credits+=n;}
  }
 }
 for(const p of players)if(p.assets)p.team=economy.ownTeam(p.assets);
}
function finishGameIfNeeded(r){if(r.training)return false;const g=r.game,alive=living(r);if(alive.length>1)return false;if(g.market)market.close(r);if(g.auction&&!g.auction.closed)auction.playerLeft(r,g.auction.lots[g.auction.index]?.bidderSlot);g.phase='finished';g.endsAt=Date.now();g.earlyEndsAt=null;g.endReason='elimination';g.winnerSlot=alive[0]?.slot??null;g.version++;broadcast(r);return true}
function advanceRoom(r){
 const g=r.game;if(g?.phase==='combat'&&g.combatStartedAt){const cap=g.combatStartedAt+(g.kind==='pvp'?82:60)*1000;if(!Number.isFinite(g.endsAt)||g.endsAt>cap)g.endsAt=cap;}if(!g||g.phase==='finished'||Date.now()<Math.min(g.endsAt,g.earlyEndsAt||Infinity))return;
 if(g.phase==='augment'){
  augment.autoPick(g.augment,living(r));
  for(const x of living(r))if(x.assets)x.assets.augmentIds=[...(x.augments||[])];
  g.phase='augment-sync';g.earlyEndsAt=augment.allDownloaded(g.augment,living(r))?Date.now()+300:null;
  g.endsAt=Date.now()+15000;g.version++;broadcast(r);return;
 }
 if(g.phase==='augment-sync'){
  // Download acknowledgements can be lost on reconnect. Never stall the entire room forever.
  if(!augment.allDownloaded(g.augment,living(r)))for(const participant of living(r))g.augment.downloads[participant.slot]=true;
  g.augment=null;g.phase='prep';g.endsAt=Date.now()+60000;g.earlyEndsAt=null;g.version++;broadcast(r);return;
 }
 if(g.phase==='prep'){
  // Infusions share the preparation clock: auto-select unchosen offers before combat.
  if(g.augment){augment.autoPick(g.augment,living(r));for(const ply of living(r))if(ply.assets){ply.assets.infusionIds=[...(ply.augments||[])];ply.assets.augmentIds=[...(ply.augments||[])];}g.augment=null;}
  const players=living(r).sort((a,b)=>a.slot-b.slot);
  if(finishGameIfNeeded(r))return;
  g.kind=matchKind(r);
  if(g.kind==='pvp'&&!Array.isArray(g.nextPairs))prepareUpcomingPairs(r);
  if(g.kind==='supply'){
   g.supplyOptions=Object.fromEntries(players.map(p=>[p.slot,r.training?[{type:'credits',value:8},{type:'exp',value:8},{type:'complete',value:0}]:drawSupplyChoices(g.round===16)]));g.supplyResolved={};g.phase='supply';g.earlyEndsAt=null;g.endsAt=r.training?Number.MAX_SAFE_INTEGER:Date.now()+30000;g.version++;broadcast(r);return;
  }
  if(!['farm','pvp'].includes(g.kind)){
   // Stage 1: explicit integration boundary. Later patches implement server-validated
   // trades, bids, boss combat and draft before currency is credited.
   g.phase='special';g.specialType=g.kind;
   if(g.kind==='boss'){
    g.boss=boss.open(g.round,players,r.training?boss.BOSSES[0]:undefined);g.region='lab';g.specialNotice=null;g.earlyEndsAt=null;g.endsAt=Date.now()+7000;g.version++;broadcast(r);return;
   }
   if(g.kind==='shop'){
    g.market=market.open();
    g.specialNotice=null;
    g.earlyEndsAt=null;g.endsAt=r.training?Number.MAX_SAFE_INTEGER:Date.now()+120000;if(r.training){const bot=training.bot(r);economy.giveItem(bot.assets,require('../shared/items.js').baseNames[0]);market.act(r,bot,'list',{kind:'item',index:bot.assets.items.length-1,price:2});}
    g.version++;broadcast(r);return;
   }
   if(g.kind==='auction'){
    g.auction=auction.open(Date.now(),g.round===20?auction.buildFinalLots():undefined);if(r.training){const names=require('../shared/items.js');g.auction=auction.open(Date.now(),[{index:0,kind:'complete',reward:{type:'item',item:names.recipes[0][0]},status:'upcoming',bid:0,bidderSlot:null,winnerSlot:null},{index:1,kind:'unit3',reward:{type:'unit',characterId:'aya',star:1},status:'upcoming',bid:0,bidderSlot:null,winnerSlot:null},{index:2,kind:'effect',reward:{type:'effect',effect:'assault'},status:'upcoming',bid:0,bidderSlot:null,winnerSlot:null}]);g.auction.endsAt=Number.MAX_SAFE_INTEGER;}g.specialNotice=null;g.earlyEndsAt=null;g.endsAt=g.auction.endsAt;g.version++;broadcast(r);return;
   }
   if(g.kind==='selection'){
    g.selection={candidates:r.training?['aiden','hart','katja','sua'].map((characterId,id)=>({id,characterId,star:1,item:require('../shared/items.js').baseNames[id],itemTier:'basic',claimedBy:null})):makeCandidates(g.round,players.length),order:draftOrder(players,g.hp),wave:0,resolved:{}};
    g.earlyEndsAt=null;g.endsAt=r.training?Number.MAX_SAFE_INTEGER:Date.now()+15000;g.version++;broadcast(r);return;
   }
   g.specialNotice='특수 라운드 서버 판정 연동 대기 · 이번 패치에서는 보상을 지급하지 않습니다.';
   g.earlyEndsAt=null;g.endsAt=Date.now()+15000;g.version++;broadcast(r);return;
  }
  const missing=players.filter(player=>!Array.isArray(player.team)||!player.team.length);
  if(missing.length){
   // M8-03: selling the last deployed unit must not deadlock the next PvP.
   // Old QA rooms without match assets keep their previous strict guard.
   if(!players.every(p=>p.assets)){
    g.missingTeamGraceStartedAt??=Date.now();g.earlyEndsAt=null;g.endsAt=Date.now()+1000;
    g.prepNotice='편성 없음 · 배치 필요: '+missing.map(p=>p.name).join(', ');g.version++;broadcast(r);return;
   }
   g.prepNotice='편성 없음 · 자동 패배 판정';
  }else g.missingTeamGraceStartedAt=null;
  if(players.every(p=>p.assets)){
   g.phase='intro';g.introReady={};g.introStartedAt=Date.now();g.earlyEndsAt=null;
   g.endsAt=Date.now()+5000;g.version++;broadcast(r);return;
  }
 }
 if(g.phase==='intro'||(g.phase==='prep'&&living(r).some(p=>!p.assets))){
  const players=living(r).sort((a,b)=>a.slot-b.slot);
  g.introReady=null;g.introStartedAt=null;
  g.prepNotice=null;
  const pve=g.kind==='farm';g.region=pve?null:pickArenaRegion(r.code,g.round);
  g.purpleSpent??={};for(const ply of players){if((pve||g.nextPairs?.some(pair=>pair.a===ply.slot||pair.b===ply.slot))&&ply.assets&&ply.augments?.includes('P31')&&g.purpleSpent[ply.slot]===undefined){const spend=Math.min(20,Math.max(0,ply.assets.credits||0));ply.assets.credits-=spend;g.purpleSpent[ply.slot]=spend;}}
  for(const ply of players){
   const ids=new Set((ply.team||[]).map(e=>e.characterId));const affiliations=n=>economy.affiliationCount(ply,n);
   if(affiliations('에레보스')>=3&&!ply.progress.bloodMoonGranted){ply.progress.bloodMoonGranted=true;if(ply.assets)economy.giveItem(ply.assets,'혈색반월');}
   if(!pve&&g.nextPairs?.some(pair=>pair.a===ply.slot||pair.b===ply.slot)&&g.region&&ids.has('silvia')&&!ply.progress.exploration.visited.includes(g.region)){ply.progress.exploration.visited.push(g.region);ply.progress.exploration.stacks=Math.min(10,ply.progress.exploration.stacks+1)}
  }
  g.pairs=[];g.farmResults=null;let duration=pve?60:3;
  if(pve){
   g.farmResults={};
   for(const ply of players){
    try{
     const seed=r.training?161600+g.round*10+ply.slot:crypto.randomInt(1,2147483647);
     if(!ply.team?.length){g.farmResults[ply.slot]={seed,time:1,won:false,killed:0,empty:true};continue;}
     const engine=new CombatEngine({sniperPools:{A:ply.sniperPool},teamA:ply.team,teamB:FARM_LINEUPS[g.round]||FARM_LINEUPS[10],masteryA:ply.mastery||1,masteryB:1,teamMasteryA:ply.assets?.teamMastery,seed,moveInterval:.5,infusions:{A:ply.augments||[],B:[]},round:g.round,augmentsA:ply.augments||[],augmentsB:[],reservesA:economy.reserveTeam(ply.assets),purpleSpent:{A:g.purpleSpent?.[ply.slot]||0,B:0},purpleCredits:{A:ply.assets?.credits||0,B:0},purpleChoices:{A:economy.purpleChoices(ply),B:{}},purpleLosingStreak:{A:ply.purpleLosses||0,B:0},persistent:{A:{...ply.progress,blueErebosSales:ply.assets?.blueErebosSales||0},B:{}}});engine.start();const initialZones=engine.getBoardZones();research.remember(r,ply,engine.getResult().synergies?.A);const result=engine.run();
     g.farmResults[ply.slot]={seed,boardZones:initialZones,time:result.time,augmentEvents:result.augmentEvents||[],won:result.outcome==='A팀 승리',itemKillCredits:result.itemKillCredits?.A||0,killed:(result.units||[]).filter(u=>u.team==='B'&&u.dead&&m7Roster[u.characterId]?.pveOnly).length};
    }catch(e){console.warn('PvE server simulation failed',e);g.farmResults[ply.slot]={seed:0,time:60,won:false,killed:0};}
   }
  }
  if(!pve){
   g.byeCounts??={};g.lastOpponents??={};
   // Use the pairs announced during PREP unless somebody left the match.
   const liveSlots=players.map(p=>p.slot),readySlots=[...(g.nextPairs||[]).flatMap(pair=>[pair.a,pair.b]),...(g.nextByeSlot===null||g.nextByeSlot===undefined?[]:[g.nextByeSlot])];
   if(liveSlots.length!==readySlots.length||liveSlots.some(s=>!readySlots.includes(s)))prepareUpcomingPairs(r);
   const pairs=(g.nextPairs||[]).map(pair=>[players.find(p=>p.slot===pair.a),players.find(p=>p.slot===pair.b)]);
   const bye=players.find(p=>p.slot===g.nextByeSlot)||null;g.byeSlot=bye?.slot??null;
   for(const [a,b] of pairs){
    const seed=r.training?161600+g.round:crypto.randomInt(1,2147483647);let battle;const frames=[];
    try{
     if(!a.team.length||!b.team.length)battle={outcome:!a.team.length&&!b.team.length?'양 팀 패배':!a.team.length?'B팀 승리':'A팀 승리',time:1,auto:true,personaTierA:economy.affiliationCount(a,'페르소나'),personaTierB:economy.affiliationCount(b,'페르소나')};
     else{const engine=new CombatEngine({sniperPools:{A:a.sniperPool,B:b.sniperPool},teamA:a.team,teamB:b.team,masteryA:a.mastery||1,masteryB:b.mastery||1,teamMasteryA:a.assets?.teamMastery,teamMasteryB:b.assets?.teamMastery,seed,moveInterval:.5,arenaRegion:g.region,infusions:{A:a.augments||[],B:b.augments||[]},round:g.round,augmentsA:a.augments||[],augmentsB:b.augments||[],reservesA:economy.reserveTeam(a.assets),reservesB:economy.reserveTeam(b.assets),purpleSpent:{A:g.purpleSpent?.[a.slot]||0,B:g.purpleSpent?.[b.slot]||0},purpleCredits:{A:a.assets?.credits||0,B:b.assets?.credits||0},purpleChoices:{A:economy.purpleChoices(a),B:economy.purpleChoices(b)},purpleLosingStreak:{A:a.purpleLosses||0,B:b.purpleLosses||0},persistent:{A:{...a.progress,blueErebosSales:a.assets?.blueErebosSales||0},B:{...b.progress,blueErebosSales:b.assets?.blueErebosSales||0}}});engine.start();const initialZones=engine.getBoardZones(),initial=engine.getResult().synergies;research.remember(r,a,initial?.A);research.remember(r,b,initial?.B);const result=engine.run((time,units)=>frames.push(battleIntel.captureFrame(time,units)));const damageRanks=side=>{const all=result.units||[],sum=u=>Object.values(u.damage||{}).reduce((s,n)=>s+(Number(n)||0),0);return all.filter(u=>u.team===side&&u.role!=='소환수').map(u=>({id:u.id,name:u.name,damage:Math.round(sum(u)+all.filter(v=>v.team===side&&v.role==='소환수'&&v.ownerId===u.id).reduce((n,v)=>n+sum(v),0))})).sort((x,y)=>y.damage-x.damage)};
     battle={contractors:{A:economy.affiliationCount(a,'청부업자'),B:economy.affiliationCount(b,'청부업자')},boardZones:initialZones,outcome:result.outcome,time:result.time,augmentEvents:result.augmentEvents||[],grayReport:result.grayReport||null,itemKillCredits:result.itemKillCredits||null,huntSuccessA:!!result.blueHunts?.A,huntSuccessB:!!result.blueHunts?.B,personaTierA:result.synergies?.A?.affiliations?.['페르소나']?.tier||0,personaTierB:result.synergies?.B?.affiliations?.['페르소나']?.tier||0,damageA:damageRanks('A'),damageB:damageRanks('B')}}
    }catch(e){battle={outcome:'무승부',time:0,error:String(e.message)}}
    if(battle.error||!Number.isFinite(battle.time)||battle.time<=0){g.endsAt=Date.now()+10000;g.prepNotice='전투 계산 재시도 대기 · 서버 전투 오류';g.earlyEndsAt=null;g.version++;console.warn('[M8-01] PvP invalid',{room:r.code,round:g.round,a:a.slot,b:b.slot,battle});broadcast(r);return}
    duration=Math.max(duration,Math.min(82,Math.ceil(battle.time)+2));g.pairs.push({a:a.slot,b:b.slot,nameA:a.name,nameB:b.name,seed,battle,frames});
   }
  }
  if(!pve){if(g.nextPairReset)g.encounters=[];g.encounters??=[];g.pairPlan=g.nextPairPlan;for(const {a,b} of g.pairs){g.lastOpponents[a]=b;g.lastOpponents[b]=a;const key=a<b?`${a}:${b}`:`${b}:${a}`;if(!g.encounters.includes(key))g.encounters.push(key);}}
  if(!pve&&g.byeSlot!==null){g.byeCounts[g.byeSlot]=(g.byeCounts[g.byeSlot]||0)+1;g.previousByeSlot=g.byeSlot;}
   g.phase='combat';g.combatStartedAt=Date.now();g.pve=pve;g.battle=players.length===2?g.pairs[0]?.battle||null:null;g.seed=players.length===2?g.pairs[0]?.seed||0:0;g.earlyEndsAt=null;for(const member of players)member.farmDone=!!g.farmResults?.[member.slot]?.empty;g.endsAt=g.combatStartedAt+duration*1000;refreshEarlyFinish(r);g.version++;broadcast(r);return;
 }
 if(g.phase==='supply'){
  for(const p of living(r))if(!g.supplyResolved[p.slot]){g.supplyResolved[p.slot]=g.supplyOptions[p.slot][crypto.randomInt(3)];if(p.assets){economy.grant(p.assets,g.supplyResolved[p.slot],`r${g.round}:supply:${p.slot}`);p.team=economy.ownTeam(p.assets);p.mastery=p.assets.level;}}g.phase='result';g.earlyEndsAt=null;g.endsAt=Date.now()+4000;g.version++;broadcast(r);return;
 }
 if(g.phase==='special'){
  if(g.specialType==='boss'&&g.boss){
   g.phase='combat';g.pve=true;g.boss.startedAt=Date.now();g.combatStartedAt=g.boss.startedAt;
   for(const ply of living(r))ply.farmDone=!!g.boss.results[ply.slot]?.empty;
   g.endsAt=Date.now()+60000;g.earlyEndsAt=null;refreshEarlyFinish(r);g.version++;broadcast(r);return;
  }
  if(g.specialType==='auction'&&g.auction){
   auction.settle(r);g.endsAt=g.auction.endsAt;g.earlyEndsAt=null;
   if(!g.auction.closed){g.version++;broadcast(r);return;}
  }
  if(g.specialType==='shop'&&g.market)market.close(r);
  if(g.specialType==='selection'&&g.selection){
   const sel=g.selection;
   while(sel.wave<sel.order.length&&(![...r.players.values()].some(p=>p.slot===sel.order[sel.wave])||g.hp[sel.order[sel.wave]]<=0))sel.wave++;
   const wave=sel.order.slice(sel.wave,sel.wave+1);
   for(const slot of wave)if(!sel.resolved[slot]){
    const remaining=sel.candidates.filter(c=>c.claimedBy===null);if(!remaining.length)throw Error('선점 후보 부족');
    const candidate=remaining[crypto.randomInt(remaining.length)];candidate.claimedBy=slot;sel.resolved[slot]={characterId:candidate.characterId,star:1,item:candidate.item};const who=[...r.players.values()].find(p=>p.slot===slot);if(who?.assets){economy.grant(who.assets,{type:'selection',...sel.resolved[slot]},`r${g.round}:selection:${slot}`);who.team=economy.ownTeam(who.assets);who.mastery=who.assets.level;}
   }
   sel.wave++;if(sel.wave<sel.order.length){g.endsAt=r.training?Number.MAX_SAFE_INTEGER:Date.now()+15000;g.version++;broadcast(r);return;}
  }
  g.phase='result';g.earlyEndsAt=null;g.endsAt=Date.now()+4000;g.version++;broadcast(r);return;
 }
 if(g.phase==='combat'){
  if(g.kind==='boss'&&g.boss){boss.settle(r);}
  if(g.pve&&g.kind==='farm'){
   for(const ply of living(r)){
    if(!ply.assets)continue;
    const farm=g.farmResults?.[ply.slot];economy.settleItemKillCredits(ply.assets,g.round,ply.slot,farm?.itemKillCredits);const n=farm?.won?Math.min(3,farm.killed||0):0;
    for(let i=0;i<n;i++){
     economy.grant(ply.assets,{type:'basic',value:r.training?(i+g.round-1)%7:crypto.randomInt(7)},`r${g.round}:farm:${ply.slot}:${i}:base`);
     if(!r.training&&crypto.randomInt(100)<5)economy.grant(ply.assets,{type:'basic',value:crypto.randomInt(7)},`r${g.round}:farm:${ply.slot}:${i}:bonus`);
    }
   }
  }
  if(!g.pve){
   const applyLoss=(slot,tier)=>{const subject=[...r.players.values()].find(x=>x.slot===slot);const before=g.hp[slot];g.hp[slot]=Math.max(0,before-battleIntel.lossDamage(g.round,tier,subject?.augments||[]));return before-g.hp[slot];};
   for(const pair of g.pairs||[]){const outcome=pair.battle.outcome;pair.hpLoss={};
    if(outcome==='A팀 승리')pair.hpLoss[pair.b]=applyLoss(pair.b,pair.battle.personaTierA);
    if(outcome==='B팀 승리')pair.hpLoss[pair.a]=applyLoss(pair.a,pair.battle.personaTierB);
    if(outcome==='양 팀 패배'){pair.hpLoss[pair.a]=applyLoss(pair.a,0);pair.hpLoss[pair.b]=applyLoss(pair.b,0)}
    if(pair.battle.huntSuccessA&&[...(r.players.values())].some(p=>p.slot===pair.a&&p.augments?.includes('B022'))){const w=[...r.players.values()].find(p=>p.slot===pair.a);w.progress.blueHunts=Math.min(8,(w.progress.blueHunts||0)+1)}
    if(pair.battle.huntSuccessB&&[...(r.players.values())].some(p=>p.slot===pair.b&&p.augments?.includes('B022'))){const w=[...r.players.values()].find(p=>p.slot===pair.b);w.progress.blueHunts=Math.min(8,(w.progress.blueHunts||0)+1)}
    auction.onPvP(r,pair.a,outcome==='A팀 승리',outcome==='B팀 승리'||outcome==='양 팀 패배');
    auction.onPvP(r,pair.b,outcome==='B팀 승리',outcome==='A팀 승리'||outcome==='양 팀 패배');
    settlePurplePvp(r,pair);
   }
  }
  g.phase='result';g.earlyEndsAt=null;g.endsAt=Date.now()+4000;g.version++;broadcast(r);return;
 }
 if(g.phase==='result'){
  if(g.infiltrationSettledRound!==g.round){g.infiltrationSettledRound=g.round;for(const ply of living(r)){const count=economy.affiliationCount(ply,'에레보스');ply.progress.infiltration+=count;while(ply.progress.infiltration>=5){ply.progress.infiltration-=5;ply.progress.infiltrationRewards++;if(ply.assets)economy.grant(ply.assets,{type:'basic',value:crypto.randomInt(7)},`infiltration:${ply.slot}:${ply.progress.infiltrationRewards}`)}}}
  if(r.training&&g.round===training.FINAL){const human=training.human(r),pair=g.pairs.find(x=>x.a===human.slot||x.b===human.slot),won=pair?.battle.outcome===(pair?.a===human.slot?'A팀 승리':'B팀 승리');if(won){g.phase='finished';g.endReason='training_complete';g.winnerSlot=human.slot;g.endsAt=Date.now();g.earlyEndsAt=null;const acc=accounts[human.username];if(acc){acc.training={recommendation:false,completed:true};saveAccounts().catch(e=>console.error('기초훈련 기록 저장 실패',e.message));}}else{r.trainingRetry=true;g.endsAt=Number.MAX_SAFE_INTEGER;g.earlyEndsAt=null;}g.version++;broadcast(r);return;}
  if(finishGameIfNeeded(r))return;
  g.round++;for(const player of living(r))if(player.assets){player.sniperPool=boardEffects.sniperPool(Math.random,player.sniperPool);player.assets.augmentIds=[...(player.augments||[])];economy.roundIncome(player.assets,g.round);auction.onRoundIncome(player);player.mastery=player.assets.level;player.team=economy.ownTeam(player.assets)}g.kind=matchKind(r);prepareUpcomingPairs(r);const augmentRound=augment.ROUNDS.includes(g.round);g.phase='prep';g.endsAt=r.training?Number.MAX_SAFE_INTEGER:Date.now()+60000;g.battle=null;g.pairs=[];g.seed=0;g.pve=false;g.region=null;g.earlyEndsAt=null;g.specialType=null;g.specialNotice=null;g.introReady=null;g.introStartedAt=null;g.supplyOptions=null;g.supplyResolved=null;g.farmResults=null;g.selection=null;g.market=null;g.auction=null;g.boss=null;g.purpleSpent=null;g.augment=augmentRound?augment.open(living(r),g.round):null;g.missingTeamGraceStartedAt=null;for(const member of r.players.values()){member.roundReady=false;member.farmDone=false}
  if(r.training){if(g.round===6)g.augment=augment.open(living(r),6,()=>1);training.setup(r,augment);if(g.round===training.FINAL)training.snapshot(r);}
  g.version++;broadcast(r);
 }
}
// Bots run through the same authoritative HTTP command handler as humans.
// The in-process response adapter is private and never exposes bot credentials to clients.
async function issueBotAction(bot,endpoint,body){
 const req={url:'/api/'+endpoint,headers:{'x-live-token':bot.token}};
 const res={statusCode:0,payload:'',destroyed:false,writeHead(code){this.statusCode=code;return this},end(data){this.payload=data||'';return this}};
 await handleAction(req,res,body);
 return {ok:res.statusCode>=200&&res.statusCode<300,status:res.statusCode,data:res.payload?JSON.parse(res.payload):{}};
}
const gameClock=setInterval(()=>{if(pendingResearchSave&&Date.now()-lastResearchRetry>5000){lastResearchRetry=Date.now();pendingResearchSave=false;saveAccounts().catch(e=>{pendingResearchSave=true;console.error('Research record retry failed:',e.message);});}for(const r of rooms.values())try{
 if(r.started&&r.game?.phase!=='finished'&&!(r.training&&r.game.specialType==='auction'))botManager.tick(r,issueBotAction).catch(e=>console.error('bot tick:',e));
 // A disconnected lobby member must not occupy a slot or permanently block its host.
 // Give reconnections a longer grace period than active-match disconnects.
 if(!r.started){for(const p of [...r.players.values()])if(!p.isBot&&!p.connected&&p.disconnectedAt&&Date.now()-p.disconnectedAt>30000)removePlayer(p);continue;}
 if(r.started&&r.game?.phase!=='finished'){
  if(r.training){const human=[...r.players.values()].find(x=>!x.isBot);if(human&&!human.connected&&human.disconnectedAt&&Date.now()-human.disconnectedAt>15*60*1000){removePlayer(human);continue;}}
  const disconnectedSlots=[];
  for(const p of r.players.values())if(!r.training&&!p.isBot&&r.game.hp[p.slot]>0&&!p.connected&&p.disconnectedAt&&Date.now()-p.disconnectedAt>15000){if(r.game.market)market.cancelSeller(r,p.slot);if(r.game.auction)auction.playerLeft(r,p.slot);r.game.hp[p.slot]=0;disconnectedSlots.push(p.slot);
    if(r.game.phase==='special'&&r.game.specialType==='selection'&&r.game.selection){const sel=r.game.selection,index=sel.order.indexOf(p.slot);if(index>=0){sel.order.splice(index,1);if(index<sel.wave)sel.wave--;else if(index===sel.wave)r.game.endsAt=sel.wave<sel.order.length?Date.now()+15000:Date.now();}}
    if(r.game.phase==='combat'&&r.game.kind==='pvp'){const pair=(r.game.pairs||[]).find(pair=>pair.a===p.slot||pair.b===p.slot);if(pair){const survivor=pair.a===p.slot?pair.b:pair.a;r.game.pairs=r.game.pairs.filter(x=>x!==pair);if(r.game.hp[survivor]>0){r.game.byeCounts[survivor]=(r.game.byeCounts[survivor]||0)+1;r.game.previousByeSlot=survivor;}}}
    if(r.game.kind==='pvp'&&['prep','augment','augment-sync','intro'].includes(r.game.phase))prepareUpcomingPairs(r);
    if(r.game.phase==='augment'&&r.game.augment&&augment.allChosen(r.game.augment,living(r)))r.game.earlyEndsAt=Date.now()+250;
    if(r.game.phase==='augment-sync'&&r.game.augment&&augment.allDownloaded(r.game.augment,living(r)))r.game.earlyEndsAt=Date.now()+350;
    r.messages.push({system:true,text:`${p.name} 연결 종료 · 탈락`,at:Date.now()});r.game.version++;}
  if(disconnectedSlots.length){captureResearchResult(r,null,disconnectedSlots);broadcast(r);}
  if(!finishGameIfNeeded(r))advanceRoom(r);
 }
}catch(e){console.error('room timer:',e)}},250);
const server=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname==='/api/events'&&req.method==='GET'){const auth=getPlayer(req,{token:u.searchParams.get('token')});if(!auth)return reply(res,401,{error:'인증 실패'});const {p,r}=auth;const previous=clients.get(p.id);if(previous&&!previous.destroyed)previous.end();res.writeHead(200,{'content-type':'text/event-stream; charset=utf-8','cache-control':'no-cache, no-transform','connection':'keep-alive','x-accel-buffering':'no'});clients.set(p.id,res);p.connected=true;p.disconnectedAt=null;broadcast(r);const heartbeat=setInterval(()=>{if(!res.destroyed)res.write(': heartbeat\n\n')},18000);req.on('close',()=>{clearInterval(heartbeat);if(clients.get(p.id)===res){clients.delete(p.id);p.connected=false;p.disconnectedAt=Date.now();refreshEarlyFinish(r);broadcast(r)}});return}
if(u.pathname==='/health')return reply(res,200,{ok:true,durableAccounts:durable});
if(u.pathname.startsWith('/api/')){if(req.method!=='POST')return reply(res,405,{error:'POST 요청 필요'});try{return await handleAction(req,res,await readBody(req))}catch(e){if(!res.destroyed)reply(res,400,{error:e.message})}return}
if(req.method!=='GET'&&req.method!=='HEAD')return reply(res,405,{error:'Method not allowed'});let pathname;try{pathname=decodeURIComponent(u.pathname)}catch{return res.writeHead(400).end()};if(pathname==='/'||pathname==='')pathname='/index.html';if(/^\/(?:qa(?:-combat)?\.html|js\/qa\/|css\/qa\/)/.test(pathname))return res.writeHead(404).end();const file=path.resolve(root,'.'+pathname);if(pathname.includes('/.') || !(file===root||file.startsWith(root+path.sep))||file.endsWith('.cjs')||file.endsWith('.md')||file.endsWith('.json')||file.includes('/tests/')||file.includes('node_modules'))return res.writeHead(403).end();fs.stat(file,(err,stat)=>{if(err||!stat.isFile())return res.writeHead(404).end();res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream','cache-control':(file.endsWith('.webp')||file.includes('/assets/infusions/'))?'public, max-age=86400':'no-cache','content-length':stat.size});if(req.method==='HEAD')return res.end();fs.createReadStream(file).pipe(res)})});
loadAccounts().then(()=>server.listen(PORT,process.env.LIVE_BIND_HOST||'0.0.0.0',()=>console.log(`L.I.V.E. 멀티 서버: http://localhost:${PORT}`))).catch(e=>{console.error('Persistent account load failed, refusing startup:',e);process.exitCode=1});
module.exports={server,rooms,drawSupplyReward,drawSupplyChoices,SUPPLY_ODDS,advanceRoom,playerView};
