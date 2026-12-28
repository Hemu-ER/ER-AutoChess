const {pvpHpDamage}=require('./round-rules.cjs');
function lossDamage(round,personaTier,augments=[]){
 const n=pvpHpDamage(round)+(personaTier>=3?2:personaTier>=2?1:0);
 return augments.includes('P36')?Math.ceil(n*.75):n;
}
function captureFrame(time,units){
 return {time,units:units.filter(u=>!u.dead).map(u=>({id:u.id,characterId:u.characterId,name:u.name,team:u.team,x:u.x,y:u.y,hp:Math.round(u.hp),maxHp:Math.round(u.maxHp),dead:false}))};
}
function getSpectate(g,slot,round,now=Date.now()){
 if(!g||g.kind!=='pvp'||!['combat','result'].includes(g.phase)||g.round!==round)throw Error('현재 관전 가능한 결투가 없습니다.');
 const pair=g.pairs?.find(x=>x.a===slot||x.b===slot);
 if(!pair)throw Error('해당 참가자는 이번 결투를 진행하지 않습니다.');
 const elapsed=g.phase==='result'?Infinity:Math.max(0,(now-g.combatStartedAt)/1000);
 const frames=pair.frames||[];
 const frame=frames.findLast(f=>f.time<=elapsed)||{time:0,units:[]};
 return {...frame,nameA:pair.nameA,nameB:pair.nameB,outcome:elapsed>=pair.battle.time?pair.battle.outcome:null};
}
module.exports={lossDamage,captureFrame,getSpectate};
