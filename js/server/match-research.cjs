'use strict';
// Immutable per-participant final formation. No mutation of combat or economy state.
const {roster}=require('../shared/roster.js');
const byId=Object.fromEntries(roster.map(r=>[r.id,r]));
const single=new Set(['페르소나','에레보스','여행자','고양이','무기상인','저격수','사냥꾼','피의 나선','리로드','군악대','새해']);
function tier(name,count){return ['발렌타인','VF폭주','청부업자'].includes(name)?Math.min(count,2):['단검','마술사'].includes(name)?Math.min(count,1):single.has(name)?count:['애증','치유의 노래'].includes(name)?Math.min(1,count):count>=3?3:count>=2?2:0;}
function lineup(p){return (p.team||[]).map(u=>({characterId:u.characterId,star:u.star,x:u.x,y:u.y,items:[...(u.items||[])]}));}
function formationSynergies(team,p={}){
 const counts=new Map(),roles=new Map(),unique=new Map();for(const u of team)if(!unique.has(u.characterId))unique.set(u.characterId,u);
 const aug=p.augments||[],extra=aug.includes('P08')?(p.purpleChoice?.affiliation||byId[team[0]?.characterId]?.affiliations?.[0]||'수영복'):null;
 const triple=aug.includes('P33')?([...unique.keys()].find(id=>team.filter(u=>u.characterId===id).length>=3)||team.find(u=>u.star>=2)?.characterId):null;
 for(const u of unique.values()){const aff=new Set(byId[u.characterId]?.affiliations||[]);if(extra)aff.add(extra);for(const n of aff)if(n!=='현우정신')counts.set(n,(counts.get(n)||0)+(u.characterId===triple?3:1));}
 for(const u of team){const role=u.characterId==='irem'?(u.x===0?'원거리 스킬':'근거리 스킬'):byId[u.characterId]?.role;const active=['전사','근거리 스킬'].includes(role)?u.x>=1:role==='탱커'?u.x===2:['원거리 평타','원거리 스킬'].includes(role)?u.x<=1:['암살자','서포터'].includes(role);if(active)roles.set(role,(roles.get(role)||0)+1);}
 if(team.some(u=>u.characterId==='hyunwoo'&&u.x===2)&&team.filter(u=>u.x===2).length===1)counts.set('현우정신',1);
 return [...[...counts].map(([name,count])=>({name,count,tier:name==='현우정신'?1:tier(name,count),kind:'affiliation'})).filter(s=>s.tier),...[...roles].map(([name,count])=>({name,count,tier:1,kind:'role'}))];
}
function start(r){r.researchParticipants=[...r.players.values()].filter(p=>!p.isBot).map(p=>({username:p.username,slot:p.slot}));r.researchPlayerCount=r.players.size;r.researchRoster=[...r.players.values()].map(p=>({slot:p.slot,nickname:p.name,isBot:!!p.isBot}));r.researchStartedAt=Date.now();r.researchFinals={};r.researchCombat={};}
function remember(r,p,side){if(!side)return;const team=lineup(p);const roles=new Map();for(const u of side.roles||[])if(u.active&&u.role!=='소환수')roles.set(u.role,(roles.get(u.role)||0)+1);const synergies=[...Object.entries(side.affiliations||{}).filter(([,v])=>v.active&&v.tier>0).map(([name,v])=>({name,count:v.count,tier:v.tier,kind:'affiliation'})),...[...roles].map(([name,count])=>({name,count,tier:1,kind:'role'})),...formationSynergies(team,p).filter(s=>s.name==='현우정신')];(r.researchCombat??={})[p.slot]={round:r.game.round,lineup:JSON.stringify(team),synergies};}
function snapshot(r,p,reason,rank,outcome){const team=lineup(p),prior=r.researchCombat?.[p.slot],combat=prior&&prior.round===r.game.round&&prior.lineup===JSON.stringify(team)&&['combat','result','finished'].includes(r.game.phase);return {schema:2,matchId:r.code,startedAt:r.researchStartedAt,endedAt:Date.now(),round:r.game.round,participants:r.researchPlayerCount,rank,outcome,reason,lineup:team,synergies:combat?prior.synergies:formationSynergies(team,p),mastery:p.assets?.level||p.mastery||1,teamMastery:{...(p.assets?.teamMastery||{hp:0,offense:0,def:0,as:0})},synergyBasis:combat?'combat':'formation',participantNames:r.researchRoster.map(x=>({...x})),slot:p.slot};}
// Run once per authoritative HP batch. Ties share the same rank, independent of slot order.
function collect(r,forfeitSlot=null,disconnectSlots=[]){if(!r.started||!r.game||!r.researchRoster)return [];const g=r.game,finals=r.researchFinals??={},out=[];const alive=r.researchRoster.filter(p=>g.hp[p.slot]>0);const finished=g.phase==='finished';
 for(const entry of r.researchRoster){if(finals[entry.slot])continue;const p=[...r.players.values()].find(x=>x.slot===entry.slot);if(!p)continue;const dead=g.hp[entry.slot]<=0;if(!dead&&!finished)continue;
  const reason=entry.slot===forfeitSlot?'forfeit':disconnectSlots.includes(entry.slot)?'disconnected':dead?'elimination':g.endReason||'finished';
  const outcome=reason==='forfeit'||reason==='disconnected'?'loss':!dead&&g.winnerSlot===entry.slot?'win':dead&&!alive.length?'draw':'loss';
  const data=snapshot(r,p,reason,dead?alive.length+1:1,outcome);finals[entry.slot]=data;out.push({username:p.isBot?null:p.username,data});
 }
 return out;
}
module.exports={start,collect,formationSynergies,tier,remember};
