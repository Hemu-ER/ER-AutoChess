'use strict';
// M9-07: server-authoritative augment selection + purple balance v1.0 registry.
// Gray, blue and purple all expose implemented combat/economy effects.
const crypto=require('node:crypto');
const {CARDS:PURPLE}=require('../shared/purple-cards.js');
const TIERS=Object.freeze(['gray','blue','purple']);
const LABELS=Object.freeze({gray:'회색',blue:'파랑',purple:'보라'});
const ROUNDS=Object.freeze([1,6,16]);
const DURATION_MS=30000;
const catalog=require('../shared/infusion-catalog.js');
const fromTier=tier=>Object.freeze(catalog.filter(c=>c.tier===tier).map(c=>Object.freeze({...c})));
const CARDS=Object.freeze({gray:fromTier('gray'),blue:fromTier('blue'),purple:PURPLE});
const BLUE_TARGETS=Object.freeze(CARDS.blue.map(c=>c.target));
function drawTier(randomInt=crypto.randomInt){return TIERS[randomInt(3)]}
function sample(cards,n,randomInt=crypto.randomInt){if(cards.length<n)throw Error('인퓨전 후보 부족');const bag=[...cards];for(let i=0;i<n;i++){const j=i+randomInt(bag.length-i);[bag[i],bag[j]]=[bag[j],bag[i]]}return bag.slice(0,n)}
function drawOffers(tier,owned=[],exclude=[],randomInt=crypto.randomInt){const used=new Set([...owned,...exclude]);return sample(CARDS[tier].filter(c=>!used.has(c.id)),3,randomInt).map(c=>c.id)}
const byId=new Map(Object.values(CARDS).flat().map(card=>[card.id,card]));
function open(players,round,randomInt=crypto.randomInt){if(!ROUNDS.includes(round))throw Error('인퓨전 라운드가 아닙니다');const tier=drawTier(randomInt),offers={};for(const p of players)offers[p.slot]=drawOffers(tier,p.augments||[],[],randomInt);return {tier,round,offers,rerolls:{},picks:{},downloads:{},revision:1}}
function view(s,slot){return {tier:s.tier,round:s.round,offers:(s.offers[slot]||[]).map(id=>byId.get(id)),rerollsLeft:3-(s.rerolls[slot]||[]).length,rerollsUsed:s.rerolls[slot]||[],selected:s.picks[slot]?byId.get(s.picks[slot]):null,readyCount:Object.keys(s.picks).length,downloadReadyCount:Object.keys(s.downloads||{}).filter(k=>s.downloads[k]).length,downloadReady:!!s.downloads?.[slot],implementation:'1·2·3단계 인퓨전 실제 효과 적용'}}
function reroll(s,p,index,randomInt=crypto.randomInt){
 if(typeof index==='function'){randomInt=index;index=0} // old QA caller compatibility
 // Network requests must explicitly include the slot; undefined is invalid.
 if(s.picks[p.slot])throw Error('이미 인퓨전을 선택했습니다.');
 if(!s.offers[p.slot])throw Error('참가 후보가 없습니다.');
 if(!Number.isInteger(index)||index<0||index>2)throw Error('인퓨전 카드 위치 오류');
 const used=s.rerolls[p.slot]||[];
 if(used.includes(index))throw Error('이 카드의 새로고침을 이미 사용했습니다.');
 const blocked=new Set([...(p.augments||[]),...s.offers[p.slot]]);
 const next=sample(CARDS[s.tier].filter(c=>!blocked.has(c.id)),1,randomInt)[0];
 s.offers[p.slot][index]=next.id;
 s.rerolls[p.slot]=[...used,index];s.revision++;return view(s,p.slot);
}
function pick(s,p,choice){if(s.picks[p.slot])throw Error('이미 인퓨전을 선택했습니다.');const offers=s.offers[p.slot];if(!offers||!Number.isInteger(choice)||choice<0||choice>2)throw Error('잘못된 인퓨전 선택입니다.');const id=offers[choice];if(!id||p.augments?.includes(id))throw Error('획득할 수 없는 인퓨전입니다.');s.picks[p.slot]=id;p.augments??=[];p.augments.push(id);s.revision++;return byId.get(id)}
function autoPick(s,players,randomInt=crypto.randomInt){for(const p of players){if(!s.picks[p.slot]&&s.offers[p.slot])pick(s,p,randomInt(3))}}
function allChosen(s,players){return players.every(p=>!!s.picks[p.slot])}
function allDownloaded(s,players){return players.every(p=>!!s.downloads?.[p.slot])}
module.exports={TIERS,LABELS,ROUNDS,DURATION_MS,CARDS,BLUE_TARGETS,drawTier,drawOffers,open,view,reroll,pick,autoPick,allChosen,allDownloaded};
