/* M11-17 shared, deterministic team mastery rules. */
(function(root){'use strict';
 const ODDS=Object.freeze({1:60,2:30,3:10});
 const oddsAtRound=r=>r<=5?ODDS:r<=10?{1:55,2:35,3:10}:r<=15?{1:50,2:35,3:15}:r<=20?{1:40,2:40,3:20}:{1:35,2:40,3:25};
 const KEYS=Object.freeze(['hp','offense','def','as']);
 const LABELS=Object.freeze(['최대 체력','공격력 / 스킬 증폭','방어력','공격속도']);
 const LIMIT=6,RESET_COST=10;
 const empty=()=>({hp:0,offense:0,def:0,as:0});
 function validate(value,level=20){if(value==null)return empty();if(typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!KEYS.includes(k)))throw Error('잘못된 팀 강화 데이터');const a=empty();for(const k of KEYS){const n=value[k]??0;if(!Number.isInteger(n)||n<0||n>LIMIT)throw Error('강화 횟수 오류');a[k]=n;}if(used(a)>level)throw Error('강화 포인트 초과');return a;}
 const used=a=>KEYS.reduce((sum,k)=>sum+(a?.[k]||0),0);
 const remaining=(level,a)=>level-used(a);
 function increase(a,level,key){if(!KEYS.includes(key))throw Error('잘못된 강화 종류');const next=validate(a,level);if(remaining(level,next)<=0||next[key]>=LIMIT)throw Error('강화 포인트가 부족하거나 최대치입니다.');next[key]++;return next;}
 function apply(u,a){if(u.role==='소환수'||u.role==='보스'||u.role==='야생동물'||u._teamMasteryApplied)return;u._teamMasteryApplied=true;u.maxHp*=1+.05*a.hp;u.hp*=1+.05*a.hp;u.atk*=1+.05*a.offense;u.amp*=1+.05*a.offense;u.def+=5*a.def;u.as*=1+.04*a.as;}
 const api={ODDS,oddsAtRound,KEYS,LABELS,LIMIT,RESET_COST,empty,validate,used,remaining,increase,apply};if(typeof module==='object'&&module.exports)module.exports=api;else root.LIVETeamMastery=api;
})(typeof globalThis!=='undefined'?globalThis:this);
