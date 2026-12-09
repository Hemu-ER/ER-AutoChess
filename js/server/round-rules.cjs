'use strict';
// M8-01: match format. Pure rules shared by server and regression QA.
// M9-01 rhythm patch: four special encounters plus one normal PvP round.
// The PvP slot reserves space for the future Revolution round (not implemented yet).
const SPECIALS=Object.freeze(['shop','auction','boss','selection']);
const MIDGAME_POOL=Object.freeze([...SPECIALS,'pvp']);
const LABELS=Object.freeze({farm:'파밍',pvp:'결투',supply:'보급',shop:'상점',auction:'경매',boss:'보스',selection:'선점'});
function shuffle(values,rng=Math.random){const out=[...values];for(let i=out.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[out[i],out[j]]=[out[j],out[i]]}return out}
function createSchedule(rng=Math.random){return shuffle(MIDGAME_POOL,rng)}
function roundKind(round,order){if(!Number.isInteger(round)||round<1)throw Error('잘못된 라운드');if([1,3,10,14,17].includes(round))return 'farm';if([5,16].includes(round))return 'supply';if(round===20)return 'auction';if(round<=6||round>=16||round%2===0)return 'pvp';const kind=order?.[(round-7)/2];return SPECIALS.includes(kind)?kind:'pvp'}
function pvpHpDamage(r){return r<=6?({2:6,4:8,6:10}[r]||10):r<=15?Math.round(11+(r-7)*.65):r<=20?20+Math.max(0,r-18)*3:Math.min(40,30+(r-21)*5)}
// M11-14: exhaustive matching over at most eight slots. History is committed only
// after every battle computes successfully. Stable rosters use a circle schedule.
const edge=(a,b)=>a<b?`${a}:${b}`:`${b}:${a}`;
function circleRounds(slots){const row=[...slots];if(row.length%2)row.push(-1);const rounds=[];for(let k=0;k<row.length-1;k++){const pairs=[];for(let i=0;i<row.length/2;i++)pairs.push([row[i],row[row.length-1-i]]);rounds.push(pairs);row.splice(1,0,row.pop());}return rounds;}
function pairSurvivors(players,hp,rng=Math.random,history=null){
 const active=shuffle(players.filter(p=>(hp[p.slot]??0)>0),rng),slots=active.map(p=>p.slot),lookup=new Map(active.map(p=>[p.slot,p]));
 const last=history?.lastOpponents||{},counts=history?.byeCounts||{},seen=new Set(history?.encounters||[]);
 const all=slots.flatMap((a,i)=>slots.slice(i+1).map(b=>edge(a,b)));const reset=all.length>0&&all.every(k=>seen.has(k));if(reset)seen.clear();
 if(slots.length<2)return {pairs:[],bye:active[0]||null,reset};
 // A circle round is always completable for an unchanged full roster. Prefer
 // saved schedule when possible; recompute against remaining encounters on elimination.
 const signature=[...slots].sort((a,b)=>a-b).join(',');
 let schedule=history?.pairPlan?.signature===signature&&!reset?history.pairPlan.rounds:null;
 if(!schedule&&(seen.size===0||reset))schedule=circleRounds(slots);
 const decode=rows=>({pairs:rows.filter(([a,b])=>a!==-1&&b!==-1).map(([a,b])=>[lookup.get(a),lookup.get(b)]),bye:lookup.get(rows.find(x=>x.includes(-1))?.find(x=>x!==-1))||null,reset});
 if(schedule){const remaining=schedule.filter(rows=>rows.some(([a,b])=>a!==-1&&b!==-1&&!seen.has(edge(a,b))));if(remaining.length){const rows=remaining[0];return {...decode(rows),plan:{signature,rounds:schedule}};}}
 // Mid-cycle elimination: maximize previously unseen pairs, then minimize bye
 // imbalance and immediate rematches. Enumerate complete global matchings.
 let best=null,bestScore=-Infinity;const candidates=slots.length%2?[...slots,-1]:slots;
 function walk(left,pairs){if(!left.length){let score=0;for(const [a,b] of pairs){if(a===-1||b===-1){const v=a===-1?b:a;score-=20*(counts[v]||0)+(v===history?.previousByeSlot?5:0);}else score+=(seen.has(edge(a,b))?0:1000)-(last[a]===b?10:0);}if(score>bestScore){bestScore=score;best=pairs;}return;}const [a,...rest]=left;for(let i=0;i<rest.length;i++)walk(rest.filter((_,j)=>j!==i),[...pairs,[a,rest[i]]]);}
 walk(candidates,[]);return decode(best||[]);
}
function draftOrder(players,hp){return [...players].filter(p=>(hp[p.slot]??0)>0).sort((a,b)=>(hp[a.slot]-hp[b.slot])||(a.slot-b.slot)).map(p=>p.slot)}
function selectionCandidates(count,rng=Math.random){if(count<2||count>8)throw Error('2~8인만 지원');return count+2}
module.exports={SPECIALS,LABELS,shuffle,createSchedule,roundKind,pvpHpDamage,pairSurvivors,draftOrder,selectionCandidates};
