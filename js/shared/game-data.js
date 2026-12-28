// M11-19: shared balance data and presentation. Runtime code consumes named rules; descriptions interpolate them.
(function(root){'use strict';
const coefficients={
 hyunwoo:{dog:[1.25,1.8,3],heal:[.05,.07,.10],bluffDef:[10,20,35]},
 adela:{check:[1.8,2.4,4],pawn:[.5,.75,1.5],promotion:[.4,.55,.9]},
 dailin:{drunk:[1,1.5,2.5],ten:[.5,.75,1],entry:[1.5,2,3.5]},
 yuki:{head:[2,2.5,4],button:[.5,.75,1.5]},
 rio:{shot:[3.4,4.5,7.5],kaeyumiMax:[.35,.45,.75]},
 justina:{bomb:[1,1.3,1.9],boost:[.45,.6,1.0]},
 jenny:{persona:[1.5,2,3],revive:[.2,.3,.5],reviveAs:[.3,.5,1]},
 nicky:{hot:[.2,.3,.5],guardChance:[.2,.2,.4],counter:[.75,1,1.7]},
 shurin:{aoe:[2,2.5,4.5],resolve:[1,1.5,2.5]},
 marcus:{quake:[1.5,2,3],shock:[1.5,2,3.5]},
 ian:{revive:[.4,.5,.7],reviveAs:[.5,.75,1.5],lifesteal:[.2,.3,.5]},
 yumin:{start:[1,1.35,2.25],windDot:[.4,.6,1],windExtra:[.75,1,2]},
 'debi-marlene':{rush:[1.5,2,3.5],currentHp:[.03,.04,.07]},
 garnet:{chain:[.08,.12,.18],basicReduce:[.08,.12,.20],execute:[.10,.15,.25]},
 kenneth:{shield:[1,2,4],lifesteal:[.10,.15,.25],rage:[.20,.30,.60]},
 irem:{punch:[1.15,1.8,3.1],fishShield:[.6,1,1.6]},
 laura:{twilight:[1.5,2,3.5],thief:[1,1.5,2.5]},
 bianca:{dominion:[3.3,4.5,7.5],maxHp:[.12,.17,.27]},
 cathy:{op:[1.4,1.9,2.9],maxHp:[.10,.14,.20],teamHeal:[.08,.12,.20]},
 abigail:{spin:[1,1.5,2.5],shred:[.05,.08,.15]},
 leny:{trap:[1.5,2,3.5],goldberg:[.35,.55,.90]},
 hart:{peacemakerHeal:[.10,.15,.25],feedback:[.30,.40,.60]},
 isol:{bomb:[1,1.5,2.5],start:[.15,.25,.50]},
 chloe:{ninaHp:[.70,.70,.70],ninaAtk:[.70,.70,.70],ninaDef:[.80,.80,.80],ninaAs:[1,1,1]},
 sua:{odyssey:[1.15,1.6,2.8],lifesteal:[.15,.25,.40],mind:[.25,.45,.85],heal:[.008,.015,.03]},
 johann:{sanctuaryDef:[30,45,70],sanctuaryHp:[.1,.12,.15],sanctuaryAmp:[.45,.6,.85],aura:[.1,.16,.25]},
 nadine:{wild:[.025,.0375,.05],wolf:[1,1.5,3]},
 bernice:{pellet:[1.05,1.05,1.05],scatter:[.60,.60,.60],leg:[1,1.5,2.5]},
 rozzi:{semtex:[.12,.16,.24],double:[.75,.80,.90]},
 aya:{fear:[1.25,2,3.5],fixed:[.40,.60,1.20]},
 mirka:{shield:[.08,.15,.25],crash:[.055,.085,.15]},
 charlotte:{heal:[.75,1.05,1.55],buff:[.10,.15,.30]}
};
Object.assign(coefficients,{
 katja:{shot:[1.20,1.55,2.30],reaper:[.35,.50,.75]},
 haze:{grenade:[.75,1.05,1.65],shotgun:[.90,1.30,2],rocket:[.70,1,1.55],rocketHp:[.02,.035,.055]},
 aiden:{thunder:[1,1.5,2.4],cannon:[2,2.8,4.2],cannonHp:[.03,.05,.08]},
 elena:{danceAmp:[.20,.30,.50],danceHp:[.005,.0075,.01]},
 silvia:{speedHeal:[.20,.30,.45],speedDamage:[.55,.75,.90],maneuver:[.30,.45,.75]},
 alex:{bombard:[.15,.30,.50]}
});
const growth={hp:[1,1.7,2.8],atk:[1,1.7,2.8],amp:[1,1.7,2.8],def:[1,1.15,1.4],as:[1,1.05,1.15]};
Object.assign(coefficients,{
 "emma": {
  "change": [
   0.35,
   0.45,
   0.6
  ],
  "cheer": [
   0.35,
   0.45,
   0.6
  ],
  "cheerShield": [
   0.45,
   0.6,
   0.8
  ],
  "morphHealDamage": [
   0.02,
   0.025,
   0.03
  ]
 },
 "leon": {
  "wave": [
   0.6,
   0.75,
   0.95
  ],
  "puddleSpeed": [
   0.12,
   0.16,
   0.2
  ],
  "torpedo": [
   0.15,
   0.2,
   0.25
  ]
 },
 "william": {
  "speed": [
   0.12,
   0.18,
   0.24
  ],
  "attackBuff": [
   0.1,
   0.15,
   0.2
  ],
  "extra": [
   0.12,
   0.16,
   0.2
  ]
 },
 "piolo": {
  "deflect": [
   0.14,
   0.2,
   0.27
  ],
  "strike": [
   0.5,
   0.65,
   0.8
  ]
 },
 "priya": {
  "shieldCap": [
   0.1,
   0.12,
   0.15
  ],
  "shield": [
   0.12,
   0.16,
   0.2
  ],
  "bloom": [
   0.25,
   0.32,
   0.4
  ],
  "burst": [
   0.45,
   0.55,
   0.7
  ],
  "bloomHeal": [
   0.22,
   0.3,
   0.4
  ]
 },
 "luke": {
  "killHeal": [
   0.12,
   0.16,
   0.2
  ],
  "markDamage": [
   0.1,
   0.13,
   0.16
  ]
 },
 "daniel": {
  "scissors": [
   0.65,
   0.8,
   1.0
  ],
  "share": [
   0.35,
   0.4,
   0.45
  ]
 },
 "tazia": {
  "basicExtra": [
   0.12,
   0.16,
   0.2
  ],
  "stiletto": [
   0.5,
   0.65,
   0.8
  ],
  "shard": [
   0.2,
   0.25,
   0.3
  ]
 },
 "eleven": {
  "basicHpHeal": [
   0.0035,
   0.0045,
   0.0055
  ],
  "basicAmpHeal": [
   0.05,
   0.07,
   0.09
  ],
  "selfHpHeal": [
   0.03,
   0.035,
   0.04
  ],
  "selfAmpHeal": [
   0.12,
   0.16,
   0.2
  ],
  "areaHp": [
   0.008,
   0.01,
   0.012
  ],
  "areaAmp": [
   0.15,
   0.2,
   0.25
  ]
 },
 "jan": {
  "basicExtra": [
   0.1,
   0.13,
   0.17
  ],
  "enhanced": [
   1.45,
   1.8,
   2.2
  ],
  "strike": [
   0.85,
   1.05,
   1.3
  ]
 },
 "echion": {
  "blade": [
   0.45,
   0.55,
   0.7
  ],
  "bladeHp": [
   0.015,
   0.02,
   0.025
  ]
 },
 "karla": {
  "basicExtra": [
   0.12,
   0.16,
   0.2
  ],
  "retrieve": [
   0.28,
   0.35,
   0.45
  ]
 },
 "fiora": {
  "lunge": [
   0.22,
   0.28,
   0.35
  ],
  "touch": [
   0.65,
   0.8,
   1.0
  ]
 },
 "eva": {
  "release": [
   0.08,
   0.1,
   0.12
  ]
 },
 "shoichi": {
  "deal": [
   0.35,
   0.45,
   0.55
  ],
  "leap": [
   0.55,
   0.7,
   0.85
  ]
 }
});
Object.assign(coefficients.charlotte,{"ward": [0.1, 0.2, 0.3],miracleDuration:[1,1.5,2]});

const rangeRules=Object.freeze({rioShot:4,mirkaCrash:4,hazeGrenade:4,taziaShards:4,priyaBloom:4,ayaFear:8,shurinAoe:8,elevenTaunt:8,leonWave:8,leonPuddle:8,pioloDeflect:8,specter:8,revenant:8,moon:8,brideAura:8});
const offsets4=[[0,1],[0,-1],[1,0],[-1,0]];
const offsets8=[...offsets4,[1,1],[1,-1],[-1,1],[-1,-1]];
const areaOffsets=(range,center=false)=>[...(center?[[0,0]]:[]),...(range===4?offsets4:offsets8)];
function isAdjacent(a,b,range){const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);return range===4?dx+dy===1:range===8?Math.max(dx,dy)===1:false}
function rangeIncludes(rule,a,b){return isAdjacent(a,b,rangeRules[rule])}
function rangeLabel(rule){return rangeRules[rule]===4?'상하좌우 4칸':'대각선 포함 인접 8칸'}
const battleRules=Object.freeze({pvpLimit:80,farmLimit:60,exhaustionStart:40,exhaustionFull:56,exhaustionDamage:20,exhaustionHealReduction:.8,capacityAdaptive:.9});
const skillRules={marcus:{period:12,cc:1},mirka:{lossGauge:1.5,attackGauge:5},rio:{first:6,period:7,interrupt:6,channel:.5,splash:.5},haze:{period:1.7,fixed:.25},shurin:{resolveUses:2,duration:3},leon:{period:5,puddleDuration:6}};
const itemRules={
 specter:{stat:'atk',ratio:.20,interval:1},revenant:{stat:'amp',ratio:.25,interval:1},moon:{stat:'amp',ratio:.60,fioraInterval:1},brideAura:{ratio:.10},
 autoArms:{ratio:.10},imseti:{ratio:.20},mithrilCrop:{ratio:.20},guardian:{ratio:.10},bladeBoots:{ratio:.15,duration:2},
 dragon:{ratio:.15},iron:{ratio:.15},shootingStar:{ratio:.05,max:2,duration:5},aodai:{ratio:.20,duration:3},
 quiver:{attacks:3,ratio:.06,duration:1},radar:{attacks:3,ratio:.15,perLevel:.0075},chain:{ratio:.20,duration:5},tellurian:{ratio:.15},
 attackStacks:{ratio:.05,max:4,duration:5,bonuses:{'팬텀 자켓':{key:'hp',ratio:.10},'길리 슈트':{key:'def',ratio:.10},'살라딘의 화살통':{key:'adaptive',ratio:.05}}},
 critStacks:{duration:5,'천룡잠':{ratio:.02,max:5},'화령장':{ratio:.02,max:5},'레가투스':{ratio:.05,max:3}},
 titan:{period:2,ratio:.05,critRatio:.10},blaster:{period:5,ratio:1},battleSuit:{ratio:.05,maxDistance:3},dice:{ratio:.10},psyche:{credits:1},priya:{amp:10,perLevel:2.5},
 blood:{absorb:.5},forgeAttack:{attacks:3,ratio:1.1},forgeSpell:{casts:2,ratio:.8},forgeGuard:{period:5,ratio:.15}
};
const m1120Adjust={aiden:{thunder:1.15,cannon:1.15},luke:{markDamage:1.2},shurin:{aoe:1.2,resolve:1.2},jan:{strike:1.2,enhanced:1.2},piolo:{strike:1.25},leon:{wave:1.15,torpedo:1.15},tazia:{stiletto:1.1,shard:1.1},fiora:{lunge:1.25,touch:1.25},laura:{twilight:1.3,thief:1.3},daniel:{scissors:1.2},shoichi:{deal:1.3,leap:1.3},emma:{change:1.25,cheer:1.25},isol:{bomb:1.15},bernice:{leg:1.15},justina:{bomb:1.1,boost:1.1},silvia:{speedDamage:1.15,maneuver:1.15},jenny:{persona:1.1},karla:{retrieve:1.2,basicExtra:1.2},eva:{release:1.25},priya:{shield:1.2,bloomHeal:1.2},charlotte:{heal:.88,buff:.88}};
for(const [id,changes] of Object.entries(m1120Adjust))for(const [key,m] of Object.entries(changes))coefficients[id][key]=coefficients[id][key].map(v=>Number((v*m).toFixed(5)));
Object.assign(coefficients.william,{speed:[1,1,1],attackBuff:[0,0,0],extra:[.6,.9,1.5]});
const starValue=(id,key,star=1)=>coefficients[id][key][Math.min(3,Math.max(1,star))-1];
const durabilityMultiplier=(r,depth)=>r.cost>0&&!r.pveOnly?(['원거리 평타','원거리 스킬'].includes(depth===undefined?r.role:roleAt(r,depth))?1.5:3):1;
const costGrowth={1:{hp:[1,1.55,2.4],offense:[1,1.6,2.8]},2:{hp:[1.15,1.85,2.9],offense:[1.3,2.2,3.9]},3:{hp:[1.45,2.5,3.9],offense:[2.2,4,6.5]}};
const baseStatsAt=(r,star=1,depth)=>Object.fromEntries(Object.entries(growth).map(([k,v])=>[k,r.baseStats[k]*((!r.pveOnly&&costGrowth[r.cost]&&(k==='hp'||k==='atk'||k==='amp'))?costGrowth[r.cost][k==='hp'?'hp':'offense']:v)[Math.min(3,Math.max(1,star))-1]*(k==='hp'?durabilityMultiplier(r,depth):1)]));
const pct=v=>Number((v*100).toFixed(8));
const roleRules={
 '전사':{depth:[1,2],self:{adaptive:.50,as:.10,def:10,hp:.10}},
 '탱커':{depth:[2],self:{def:30,hp:.25,as:.10},damageReduction:.10},
 '원거리 평타':{depth:[0,1],self:{atk:.20,as:.20}},
 '원거리 스킬':{depth:[0,1],self:{amp:.25,as:.10}},
 '근거리 스킬':{depth:[1,2],self:{amp:.75,as:.15}},
 '암살자':{depth:[0,1,2],rearDamage:1},
 '서포터':{depth:[0,1,2],team:.05}
};
const roleActive=(role,depth)=>roleRules[role]?.depth.includes(depth)||false;
const rolesFor=r=>r?.affiliations?.includes('고양이')?['원거리 스킬','근거리 스킬']:r?.role?[r.role]:[];
const roleAt=(r,depth)=>rolesFor(r).length===2?rolesFor(r)[depth===0?0:1]:r?.role;
const definitions={
 '인접':'기준 칸을 제외한 상하좌우와 대각선의 8칸입니다. 상하좌우 4칸 효과는 별도로 표기합니다.',
 '적응형':'실험체에 지정된 공격력 또는 스킬 증폭입니다. 현재 수치, 역할, 장비에 따라 기반이 바뀌지 않습니다.',
 '고정 피해':'방어력에 의한 피해 감산을 무시합니다. 별도 피해 감소, 보호막, 무적 등은 적용될 수 있습니다.',
 '불사':'피해는 받되 일반적인 사망 피해를 받아도 체력 1을 유지합니다. 무적과 달리 피해 자체를 막지 않으며 별도 생명 공유 종료 조건은 적용됩니다.',
 '행동 불능':'지속 중 기본 공격, 이동 및 일반적인 신규 스킬 사용이 제한되는 상태입니다. 정신 집중은 중단될 수 있으며 일부 지속 효과나 면역 효과는 별도 규칙을 따릅니다.'
};
function normalize(text){return String(text??'').replace(/주요 공격 능력치|주력 공격 능력치|주\s*능력치|주스탯|적응형 능력치/g,'적응형').replace(/적응형가/g,'적응형이').replace(/적응형를/g,'적응형을').replace(/적응형는/g,'적응형은').replace(/적응형와/g,'적응형과').replace(/적응형로/g,'적응형으로').replace(/행동불능/g,'행동 불능').replace(/스킬증폭/g,'스킬 증폭').replace(/공격속도/g,'공격 속도').replace(/\bATK\b/g,'공격력').replace(/\bAMP\b/g,'스킬 증폭').replace(/\bAS\b/g,'공격 속도').replace(/\bDEF\b/g,'방어력').replace(/\bEXP\b/g,'경험치').replace(/\bHP\b/g,'체력').replace(/\bCC\b/g,'행동 불능').replace(/\bCD\b/g,'재사용 대기시간').replace(/\bRaw\b/g,'계산 전 피해')}
const skillInfo={...{
 "shoichi": {
  "active": [
   "비약",
   "단검 표식을 소모해 대상과 같은 가로줄을 벤다."
  ],
  "passive": [
   "부당거래",
   "10초마다 최후열 적에게 단검 표식을 남긴다. 기본 공격 적중 시 대기시간이 3초 줄어든다."
  ]
 },
 "daniel": {
  "active": [
   "그림자 가위",
   "세 번째 기본 공격마다 최근접 적의 세로줄을 공격한다. 표식이 다른 줄에 있으면 주 대상 피해의 일부를 전달한다."
  ],
  "passive": [
   "영감",
   "최후열 적 하나를 표식으로 지정하고 우선 공격한다. 적이 쓰러지면 다시 지정한다."
  ]
 },
 "tazia": {
  "active": [
   "스틸레토",
   "2초마다 최근접 적을 공격하고 인접 파편을 회수해 추가 피해를 준다. 3개 이상이면 2초간 행동 불능."
  ],
  "passive": [
   "아르띠지아나토",
   "기본 공격이 추가 피해를 주고 빈 칸에 유리 파편을 남긴다."
  ]
 },
 "eva": {
  "active": [
   "VF 방출",
   "VF가 100이 되면 소모해 2초 동안 같은 가로줄을 12회 공격한다. 방출 중에는 행동 불능에 면역이다."
  ],
  "passive": [
   "텔레키네시스",
   "아군의 기본 공격과 스킬로 VF를 모은다. VF 1당 받는 피해가 0.3% 감소한다."
  ]
 },
 "emma": {
  "active": [
   "Change★",
   "전투 시작, 직접 처치 또는 아군 사망 시 적 전체에 피해를 주고 2초간 변이시킨다. 재사용 대기시간 5초."
  ],
  "passive": [
   "CheerUP♥",
   "2초마다 기본 공격을 강화하고 보호막을 얻는다. 변이된 적을 때리면 추가 피해만큼 회복한다."
  ]
 },
 "eleven": {
  "active": [
   "다 덤벼보라구!",
   "체력이 처음 절반 이하가 되면 7초간 매초 자신을 회복하고 인접한 적에게 피해를 준다."
  ],
  "passive": [
   "힘내자고!",
   "기본 공격마다 체력 비율이 가장 낮은 아군 하나를 회복한다."
  ]
 },
 "luke": {
  "active": [
   "애프터 서비스",
   "표식이 있는 적을 기본 공격으로 때리면 중첩에 따라 추가 피해를 준다. 체력이 5% 미만으로 남으면 처형한다."
  ],
  "passive": [
   "청소 완료",
   "적중 시 표식과 공격 속도를 쌓는다. 직접 처치하면 잃은 체력 일부를 회복한다."
  ]
 },
 "jan": {
  "active": [
   "니 스트라이크",
   "3초마다 최근접 적을 공격한다. 의지 5중첩을 소모하면 피해가 증가하고 1.5초간 행동 불능을 건다."
  ],
  "passive": [
   "열혈의 의지",
   "기본 공격에 추가 피해를 더하고 기본 공격과 일반 니 스트라이크로 의지를 쌓는다."
  ]
 },
 "echion": {
  "active": [
   "독사의 칼날",
   "두 번째 기본 공격마다 최후열 가로줄을 베고 주 대상에게 최대 체력 비례 피해를 준다. 개인 폭주 중에는 매 기본 공격에 발동한다."
  ],
  "passive": [
   "개인 VF폭주",
   "칼날을 두 번 쓰면 2초간 공격 속도가 50% 증가한다. 3초 회복 후 다시 VF를 모은다."
  ]
 },
 "karla": {
  "active": [
   "회수",
   "작살 3개를 회수해 각 작살이 꽂힌 적의 가로줄을 공격한다."
  ],
  "passive": [
   "작살 장전",
   "기본 공격이 추가 피해를 주고 무작위 적에게 작살을 꽂는다."
  ]
 },
 "piolo": {
  "active": [
   "쌍절난격",
   "2초마다 최근접 적과 같은 세로줄을 공격한다."
  ],
  "passive": [
   "튕겨내기",
   "상하좌우로 인접하지 않은 적에게 받는 피해가 감소한다."
  ]
 },
 "william": {
  "active": [
   "쉐도우 볼",
   "5초간 공격력·공격 속도가 증가하고 기본 공격에 추가 피해를 더한다. 직접 처치하면 2초 연장되며 최대 9초 유지된다."
  ],
  "passive": [
   "캐치볼",
   "강화 상태가 아닐 때 기본 공격으로 캐치볼을 쌓는다. 3중첩이면 쉐도우 볼을 사용한다."
  ]
 },
 "leon": {
  "active": [
   "파도타기",
   "전투 시작과 이후 5초마다 인접 칸을 공격하고 현재 칸과 인접 칸에 6초간 물웅덩이를 남긴다."
  ],
  "passive": [
   "인간 어뢰",
   "자신의 웅덩이 위에서는 공격 속도과 기본 공격 피해가 증가한다. 웅덩이를 밟은 적은 공격 속도이 감소한다."
  ]
 },
 "fiora": {
  "active": [
   "팡뜨",
   "기본 공격이 적중할 때마다 최근접 적과 같은 가로줄을 찌른다."
  ],
  "passive": [
   "뚜셰",
   "팡뜨가 적중한 대상에게 표식을 남긴다. 4중첩인 적이 다시 맞으면 표식이 폭발한다."
  ]
 },
 "priya": {
  "active": [
   "개화의 선율",
   "기본 공격 2회 또는 피격 10회마다 적의 칸에 꽃을 심는다. 같은 칸의 꽃을 터뜨리면 주변 적에게 피해를 주고 아군 전체를 회복한다."
  ],
  "passive": [
   "자연의 응답",
   "전용 머리 장비 천상의 메아리를 지닌다. 스킬 사용 시 아군 전체에 4초간 중첩 가능한 보호막을 부여한다."
  ]
 }
},
 hyunwoo:{active:['도그파이트','기본 공격 3회 후 다음 기본 공격에서 도그파이트를 발동하고 체력을 회복.'],passive:['허세','도그파이트 사용 후 2초간 방어력 증가 + 행동 불능 무시.']},
 adela:{active:['체크메이트','10초마다 0.5초 정신 집중 후 적 전체에 스킬 피해. 대상의 [폰] 중첩이 높을수록 강해짐. 집중 중 무적 + 행동 불능 면역.'],passive:['프로모션','기본 공격에 스킬 증폭 비례 추가 피해 + [폰] 1중첩(최대 3).']},
 dailin:{active:['만취','[취기] 100중첩 시 모두 소모. 3초간 공격 속도 +100% 및 기본 공격 추가 피해.'],passive:['취기','기본 공격마다 [취기] 5중첩. 매 10중첩마다 마지막 대상에게 추가 피해.']},
 yuki:{active:['머리치기!','기본 공격 5회 후 다음 기본 공격 강화 + 0.5초 행동 불능.'],passive:['옷매무새 정리','전투 시작 [단추] 2중첩. 기본 공격마다 단추를 소모해 추가 피해, 모두 소모하면 0.5초 집중 후 2중첩 회복.']},
 rio:{active:['정사필중','8초마다 0.5초 집중 후 가장 가까운 적에게 큰 공격력 비례 피해, 인접 적에게 절반 피해.'],passive:['카에유미','현재 공격 대상이 가까울수록 공격 속도 증가.']},
 justina:{active:['섬멸 포격','기본 공격 2회 후 현재 대상과 같은 열의 모든 적에게 스킬 증폭 비례 피해.'],passive:['부스트 대쉬','섬멸 포격 사용 후의 기본 공격에 스킬 증폭 비례 추가 피해.']},
 jenny:{active:['페르소나','기본 공격 2회 후 다음 기본 공격에 스킬 증폭 비례 추가 피해.'],passive:['죽음의 연기','사망 시 낮은 체력으로 부활하고 1.5초 무적 + 공격 속도 증가.']},
 nicky:{active:['다혈질','체력 50% 이하에서 스킬 증폭·공격력·공격 속도 증가.'],passive:['가드&카운터','확률적으로 기본 공격/스킬 피해를 크게 경감하고 공격자에게 스킬 증폭 비례 반격 피해.']},
 shurin:{active:['만검귀종','[결심응진] 3회 사용 후 인접한 모든 적에게 공격력 비례 피해. 이후 3초간 모든 기본 공격에 결심응진 적용.'],passive:['결심응진','기본 공격 3회 후 다음 기본 공격에 추가 피해 + 가한 피해의 절반 회복.']},
 marcus:{active:['지각변동','12초마다 적 전체에 공격력 비례 피해 + 1초 행동 불능 + [충격].'],passive:['전사의 투지','[충격] 대상 기본 공격 시 충격 제거 + 추가 피해 + 0.5초 행동 불능.']},
 ian:{active:['해방','사망 시 체력을 회복하며 부활. [저항] 제거 후 공격력 120% 상태가 되고 공격 속도 증가 + 흡혈 획득.'],passive:['사로잡힌 육신','전투 시작 시 [저항] 상태로 공격력이 20% 감소.']},
 yumin:{active:['풍류운산','전투 시작 즉시 적 전체에 스킬 피해. 1초 후 적 전체 0.5초 행동 불능.'],passive:['선풍','기본 공격으로 [바람] 중첩. 바람 대상은 매초 피해를 받고 최대 중첩 대상 공격 시 추가 피해.']},
 'debi-marlene':{active:['트윈즈 러시','[레드]/[블루] 5중첩 소모 + 공격력 비례 피해 후 데비/마를렌 모드 전환.'],passive:['블루&레드','모드 전환 후 다음 5회 기본 공격에 적 현재 체력 비례 추가 피해.']},
 garnet:{active:['처형식','전투 시작 시 적 하나를 사슬로 묶어 행동 불능·방어력 감소·최대 체력 비례 피해. 일정 체력 이하에서 처형.'],passive:['익숙한 아픔','받는 기본 공격 피해 감소.']},
 kenneth:{active:['업화','[억압된 분노] 5중첩을 소모해 공격력×성급 계수 보호막 획득. 보호막과 함께 5초간 강화.'],passive:['억압된 분노','가한 피해 일부 회복. 기본 공격마다 1중첩(최대 5).']},
 irem:{active:['냥냥 펀치','[방울] 대상 공격 시 방울 제거 + 큰 스킬 피해. [물고기] 보유 시 함께 제거하고 보호막 획득.'],passive:['고양이의 습성','3초마다 [물고기], 기본 공격으로 적에게 [방울] 부여.']},
 laura:{active:['황혼의 도둑','주기적으로 적 전체에 스킬 증폭 비례 피해 + 행동 불능.'],passive:['괴도','기본 공격 후 [괴도]. 다음 기본 공격의 공격 속도 +100% 및 스킬 증폭 비례 추가 피해.']},
 bianca:{active:['진조의 군림','주기적으로 스킬 증폭 비례 피해 + 대상 최대 체력 비례 피해.'],passive:['짧은 안식','체력 50% 이하에서 전투당 1타격 피해를 크게 줄이고 체력을 회복.']},
 cathy:{active:['이머전시OP','[치명적 외상] 대상의 외상을 제거해 최대 체력·스킬 증폭 비례 고정 피해 + 아군 회복.'],passive:['외과 전문의','공격 속도 감소 대신 후방 적 우선 공격. 기본 공격 2회마다 [치명적 외상]을 부여하고 이머전시OP를 발동.']},
 abigail:{active:['바이너리 스핀','기본 공격 3회 후 적 전체에 스킬 증폭 비례 피해.'],passive:['티어링 블레이드','기본 공격 적중 시 대상 방어력 감소.']},
 leny:{active:['스프링! 트랩','[당근! 바주카] 효과가 2회 적용된 뒤 다음 기본 공격에 추가 피해 + 행동 불능.'],passive:['당근! 바주카','3초마다 아군 전체에 [골트베르]. 레니 2칸 이내 아군이 기본 공격하면 중첩을 소모해 추가 피해 + 체력 회복.']},
 hart:{active:['Peacemaker','사망 피해를 받을 때 전투당 1회 체력 1로 버티며 즉시 불사 상태가 됩니다. 동시에 모든 실험체를 3초간 불사로 만들고 종료 직전 일부 회복.'],passive:['Feedback','기본 공격마다 공격력 비례 추가 피해 2회. 추가 피해는 기본 공격 판정이 아님.']},
 isol:{active:['Mok제 폭탄','전투 시작 후 10초마다 모든 적에게 공격력에 스킬 계수를 곱한 피해를 입힙니다.'],passive:['유격전','전투 시작 시 공격력·공격 속도 증가.']},
 chloe:{active:['생명 공유','클로에 또는 니나가 체력 5% 이하일 때 한쪽만 발동. 발동자는 불사, 받는 기본/스킬 피해 70%를 상대에게 전이. 생명줄인 상대가 죽으면 발동자도 사망. 동시에 조건 충족 시 클로에 우선.'],passive:['살아 있는 마리오네트','전투 시작 시 자기 진영의 안전한 빈 칸에 [니나] 소환. 니나는 독립적으로 이동·공격·피격하며 실험체 시너지/트리거에는 포함되지 않음.']},
 sua:{active:['오딧세이','4초마다 현재 대상과 같은 행의 모든 적에게 스킬 피해 + 입힌 피해 비례 회복.'],passive:['마음의 양식','모든 기본 공격에 스킬 증폭 비례 추가 피해 + 체력 회복.']},
 johann:{active:['구원의 성역','2칸 이내 아군 체력 45% 이하에서 전투당 1회. 4초간 방어력 증가 + 매초 대상 최대 체력 10/12/15% + 요한 스킬 증폭 45/60/85% 회복.'],passive:['빛의 가호','행동 불능 면역. 요한과 2칸 이내 아군의 공격 속도·공격력·스킬 증폭 증가.']},
 nadine:{active:['늑대 맹습','[야성] 9중첩 시 다음 기본 공격 3회에 공격력 비례 추가 피해.'],passive:['야성','매초 [야성]이 증가(최대 15). 중첩에 따라 공격 속도만 증가.']},
 bernice:{active:['레그샷','기본 공격 3회 후 공격 대상과 같은 열의 모든 적에게 공격력 비례 피해 + 공격 속도 감소.'],passive:['산탄','기본 공격은 공격력 90% 피해. 동시에 같은 열의 다른 적들에게 공격력 50% 산탄 피해.']},
 rozzi:{active:['셈텍스탄 Mk-II','기본 공격 5회 후 적 최대 체력 비례 추가 피해.'],passive:['더블샷','기본 공격 행동 1회에 기본 공격 2회 수행.']},
 aya:{active:['공포탄','적이 인접하면 전투당 1회 적 전체에 스킬 피해 + 행동 불능.'],passive:['고정 사격','기본 공격 3회 후 다음 5회 기본 공격의 공격 속도 +100% 및 스킬 증폭 비례 추가 피해.']},
 mirka:{active:['크래시 해머','[리펄스 게이지] 100 이상에서 모두 소모해 체력 비례 보호막. 현재 대상과 인접 적에게 체력 비례 피해 + 행동 불능.'],passive:['리펄스 게이지','자신의 체력 1% 감소마다 +1.5, 기본 공격마다 +5.']},
 charlotte:{active:['기적 실현','8초마다 아군 전체가 1/1.5/2초간 무적.'],passive:['치유의 빛','기본 공격 3회 후 자신과 2칸 이내 실험체를 회복하고 공격력·스킬 증폭 강화. 샬럿이 생존하는 동안 아군 전체가 받는 피해 10/20/30% 감소.']},
 katja:{active:['조준 사격','기본 공격 2회마다 저격. 멀수록 피해 증가.'],passive:['잿빛 사신','조준 사격 후 다음 기본 공격 추가 피해.']},
 haze:{active:['웨폰 케이스','2초마다 40mm 유탄 / 산탄 포화 / 액셀러레이션 로켓 중 남은 무기를 무작위로 사용.'],passive:['웨폰 케이스','세 무기를 각각 한 번씩 사용하면 재장전.']},
 aiden:{active:['뇌격 / 전자포','기본 5초 쿨타임, 기본 공격마다 1초 감소. 뇌격 3회 시 과전하 돌입.'],passive:['과전하','3초간 사거리 3·치명타 100%. 과전하 도중 전자포 사용.']},
 elena:{active:['죽음의 무도','7초마다 적 전체 소량 피해 및 1초 빙결.'],passive:['겨울여왕의 영지','매초 적 전체 냉기 +20, 100중첩마다 0.5초 빙결.']},
 silvia:{active:['스피드건','2초마다 가장 체력이 낮은 아군 행을 회복하고 같은 행 적에게 피해.'],passive:['기동전','기본 공격 2회 후 다음 공격 추가 피해 및 0.5초 행동 불능.']},
 alex:{active:['정밀 폭격','전투 시작부터 5초마다 적 전체에 3초간 0.5초 간격 피해, 방어력 15% 감소.'],passive:['교란','8회 피격 시 적 전체 1초 도발·적응형 -50%.']},
 nina:{active:['생명 공유','니나가 체력 5% 이하에서 발동 가능. 니나가 발동하면 니나가 불사 상태가 되고 받는 기본/스킬 피해 70%를 클로에에게 전이. 클로에 사망 시 니나도 사망.'],passive:['마리오네트','클로에가 소환하는 독립 기물. 직접 이동·기본 공격·피격 가능. 실험체가 아니므로 시너지 카운트와 실험체 전용 트리거에서 제외.']}
};




const coefficientLabels={
 dog:['도그파이트 피해','ATK','ratio'],heal:['회복','최대 HP','ratio'],bluffDef:['허세 방어력','DEF','flat'],
 check:['체크메이트 기본 피해','AMP','ratio'],pawn:['폰 1중첩 추가','AMP','ratio'],promotion:['프로모션 추가 피해','AMP','ratio'],
 drunk:['만취 추가 피해','ATK','ratio'],ten:['취기 10중첩 추가 피해','ATK','ratio'],entry:['진입 피해','ATK','ratio'],
 head:['머리치기 피해','ATK','ratio'],button:['단추 추가 피해','ATK','ratio'],shot:['정사필중 피해','ATK','ratio'],kaeyumiMax:['카에유미 최대 공격 속도','AS','percent'],
 bomb:['스킬 피해','적응형','ratio'],boost:['부스트 대쉬 추가 피해','AMP','ratio'],persona:['페르소나 추가 피해','AMP','ratio'],revive:['부활 체력','최대 HP','ratio'],reviveAs:['부활 공격 속도','AS','percent'],
 hot:['다혈질 능력치 증가','ATK/AMP/AS','percent'],guardChance:['가드 확률','확률','percent'],counter:['카운터 피해','AMP','ratio'],
 aoe:['만검귀종 광역 피해','ATK','ratio'],resolve:['결심응진 추가 피해','ATK','ratio'],quake:['지각변동 피해','ATK','ratio'],shock:['충격 추가 피해','ATK','ratio'],
 lifesteal:['회복 비율','가한 피해','percent'],start:['전투 시작 효과','적응형','ratio'],windDot:['바람 지속 피해','AMP','ratio'],windExtra:['바람 추가 피해','AMP','ratio'],
 rush:['트윈즈 러시 피해','ATK','ratio'],currentHp:['모드 추가 피해','대상 현재 HP','percent'],chain:['처형식 피해','대상 최대 HP','percent'],basicReduce:['기본 공격 피해 감소','피해','percent'],execute:['처형 기준','대상 최대 HP','percent'],
 shield:['보호막','적응형/최대 HP','ratio'],rage:['업화 강화','능력치','percent'],punch:['냥냥 펀치 피해','AMP','ratio'],fishShield:['물고기 보호막','AMP','ratio'],
 twilight:['황혼의 도둑 피해','AMP','ratio'],thief:['괴도 추가 피해','AMP','ratio'],dominion:['진조의 군림 피해','AMP','ratio'],maxHp:['최대 체력 비례 피해','대상 최대 HP','percent'],
 op:['이머전시OP 피해','AMP','ratio'],teamHeal:['아군 회복','최대 HP','percent'],spin:['바이너리 스핀 피해','AMP','ratio'],shred:['방어력 감소','DEF','percent'],
 trap:['스프링! 트랩 피해','AMP','ratio'],goldberg:['당근! 바주카 피해/회복','AMP','ratio'],peacemakerHeal:['Peacemaker 회복','최대 HP','percent'],feedback:['Feedback 추가 피해','ATK','ratio'],
 ninaHp:['니나 체력','클로에 HP','percent'],ninaAtk:['니나 공격력','클로에 ATK','percent'],ninaDef:['니나 방어력','클로에 DEF','percent'],ninaAs:['니나 공격 속도','클로에 AS','percent'],
 odyssey:['오딧세이 피해','AMP','ratio'],mind:['마음의 양식 추가 피해','AMP','ratio'],sanctuaryDef:['구원의 성역 방어력','DEF','flat'],sanctuaryHp:['성역 매초 회복','대상 최대 HP','percent'],sanctuaryAmp:['성역 매초 추가 회복','요한 AMP','ratio'],aura:['빛의 가호 증가','ATK/AMP/AS','percent'],
 wild:['야성 1중첩 공격 속도','AS','percent'],wolf:['늑대 맹습 추가 피해','ATK','ratio'],pellet:['산탄 주 대상 피해','ATK','ratio'],scatter:['산탄 주변 피해','ATK','ratio'],leg:['레그샷 피해','ATK','ratio'],
 semtex:['셈텍스탄 피해','대상 최대 HP','percent'],double:['더블샷 1타 피해','ATK','ratio'],fear:['공포탄 피해','AMP','ratio'],fixed:['고정 사격 추가 피해','AMP','ratio'],crash:['크래시 해머 피해','최대 HP','percent'],
 shot:['조준 사격 ATK 피해','ATK','ratio'],reaper:['잿빛 사신 추가 피해','ATK','ratio'],grenade:['유탄 피해','AMP','ratio'],shotgun:['산탄 포화 피해','AMP','ratio'],rocket:['로켓 피해','AMP','ratio'],rocketHp:['로켓 최대 HP 피해','적 최대 HP','percent'],thunder:['뇌격 피해','ATK','ratio'],cannon:['전자포 피해','ATK','ratio'],cannonHp:['전자포 최대 HP 피해','적 최대 HP','percent'],danceAmp:['죽음의 무도 피해','AMP','ratio'],danceHp:['죽음의 무도 HP 피해','자신 최대 HP','percent'],speedHeal:['스피드건 회복','AMP','ratio'],speedDamage:['스피드건 피해','AMP','ratio'],maneuver:['기동전 추가 피해','AMP','ratio'],bombard:['정밀 폭격 타격당 피해','ATK','ratio'],
 buff:['치유의 빛 공격 버프','ATK/AMP','percent']
};
const coefficientLabelOverrides={
 'charlotte.heal':['치유의 빛 회복','AMP','ratio'],'kenneth.shield':['업화 보호막','ATK','ratio'],'irem.fishShield':['물고기 보호막','AMP','ratio'],'mirka.shield':['크래시 해머 보호막','최대 HP','percent'],
 'isol.start':['유격전 ATK/AS 증가','ATK/AS','percent'],'yumin.start':['풍류운산 피해','AMP','ratio'],'justina.bomb':['섬멸 포격 피해','AMP','ratio'],'isol.bomb':['Mok제 폭탄 피해','ATK','ratio'],
 'chloe.ninaAs':['니나 공격 속도','클로에 AS','percent'],'sua.heal':['마음의 양식 회복','최대 HP','percent'],'hyunwoo.heal':['도그파이트 회복','최대 HP','percent']
};
const characterDetailExtras={
 hyunwoo:['도그파이트: 기본 공격 3회 후 다음 공격에서 발동','허세 지속시간: 2초'],adela:['체크메이트: 10초 주기 · 0.5초 집중','폰 최대 3중첩'],dailin:['취기: 기본 공격마다 +5 · 100에서 만취','만취 지속시간: 3초 · 공격 속도 +100%'],yuki:['머리치기: 기본 공격 5회 후','단추: 전투 시작 2개 · 0.5초 집중 후 복구'],rio:['정사필중: 8초 주기 · 0.5초 집중','인접 적 피해: 주 대상의 50%'],justina:['섬멸 포격: 기본 공격 2회 후'],jenny:['페르소나: 기본 공격 2회 후 다음 타격','죽음의 연기 무적: 1.5초'],nicky:['다혈질: HP 50% 이하','가드 피해 경감: 80%'],shurin:['결심응진: 기본 공격 3회마다','만검귀종 후 강화 지속: 3초'],marcus:['지각변동: 12초 주기','충격 행동 불능: 0.5초'],ian:['해방: 사망 시 1회','해방 전 공격력: -20% · 해방 후 공격력: 120%'],yumin:['풍류운산: 전투 시작 즉시','행동 불능: 1초 후 0.5초'],
 'debi-marlene':['트윈즈 러시: 전투 시작 즉시 + 모드 5중첩 소모','모드 전환 후 강화 기본 공격: 5회'],garnet:['처형식: 전투 시작 1회','행동 불능: 1초 · 방어력 감소 10%'],kenneth:['억압된 분노: 기본 공격마다 +1, 최대 5','업화 강화 지속: 5초'],irem:['물고기: 3초마다 획득','방울 대상 공격 시 냥냥 펀치'],laura:['황혼의 도둑: 8초 주기','행동 불능: 1초'],bianca:['진조의 군림: 8초 주기'],cathy:['외과 전문의: 기본 공격 2회마다 외상+OP','OP 피해: 고정 피해'],abigail:['바이너리 스핀: 기본 공격 3회 후'],leny:['골트베르: 3초마다 아군 전체 부여','효과 소비: 레니 2칸 이내 아군 기본 공격','2회 적용 후 다음 레니 기본 공격에 트랩 · CC 0.5초'],hart:['Peacemaker: 사망 피해 시 체력 1 · 전투당 1회','하트 포함 전체 실험체 불사: 3초 · 종료 직전 전체 회복'],isol:['Mok제 폭탄: 10초 주기'],chloe:['생명 공유 기준: HP 5% 이하','피해 전이: 기본/스킬 피해 70%'],sua:['오딧세이: 4초 주기'],johann:['구원의 성역: 2칸 이내 아군 HP 45% 이하 · 전투당 1회','지속: 4초 · 1초마다 회복','요한: 행동 불능 면역'],nadine:['야성: 매초 +3 · 최대 15','9중첩에서 전투당 1회 늑대 맹습 · 다음 기본 공격 3회','야성은 공격 속도만 증가'],bernice:['레그샷: 기본 공격 3회마다','공격 속도 감소: 30% · 3초'],rozzi:['더블샷: 공격 행동당 기본 공격 2회','셈텍스탄: 기본 공격 10회마다'],aya:['공포탄: 인접 적 존재 시 전투당 1회 · CC 0.5초','고정 사격: 기본 공격 3회 후 다음 5회 · AS +100%'],mirka:['리펄스: HP 1% 손실당 +1.5 · 기본 공격마다 +5','100 이상에서 크래시 해머 · CC 1초'],charlotte:['치유의 빛: 기본 공격 3회마다 · 자신 포함 2칸 이내','공격 버프 지속: 3초','기적 실현: 8초마다 아군 전체 1/1.5/2초 무적','치유의 노래: 치유의 빛 발동 시 아군 전체 AMP 70% 회복']
};

const ITEM_EFFECT_HINTS={};

const contentStages={
 "청부업자": [
  1,
  2
 ],
 "발렌타인": [
  1,
  2
 ],
 "사관후보생": [
  2,
  3
 ],
 "단검": [
  1
 ],
 "VF폭주": [
  1,
  2
 ],
 "마술사": [
  1
 ],
 "운동선수": [
  2,
  3
 ],
 "뒷골목": [
  2,
  3
 ]
};
const contentEffects={
 "청부업자": [
  "결투 +1C",
  "결투 +3C"
 ],
 "발렌타인": [
  "받은 체력 피해의 30%를 최대 체력의 20%까지 저장한다. 스킬 시전 시 가장 위급한 다른 아군을 저장량 + 대상 최대 체력의 8%만큼 회복한다. 재사용 4초.",
  "받은 체력 피해의 45%를 최대 체력의 30%까지 저장한다. 스킬 시전 시 가장 위급한 다른 아군을 저장량 + 대상 최대 체력의 12%만큼 회복하고 자신도 그 절반을 회복한다. 재사용 4초."
 ],
 "사관후보생": [
  "특성 해금 · 각 사관후보생의 고유 효과가 활성화된다. 실험체 상세에서 효과를 확인할 수 있다.",
  "특성 강화 · 각 사관후보생의 고유 효과가 강화되고 추가 효과를 얻는다."
 ],
 "단검": [
  "배치 시 최후열 대상 피해 +10%",
  "—"
 ],
 "VF폭주": [
  "처음 5초 주는 피해 −15%, 받는 피해 −20%; 이후 주는 피해 +12%, 받는 피해 +8%",
  "처음 5초 주는 피해 −20%, 받는 피해 −30%; 이후 주는 피해 +22%, 받는 피해 +12%"
 ],
 "마술사": [
  "HP 40% 이하 최초 도달 적 전원 변이 1초",
  "—"
 ],
 "운동선수": [
  "매초 적응형 +1.25%, 최대 12중첩(15%)",
  "매초 적응형 +2%, 최대 12중첩(24%)"
 ],
 "뒷골목": [
  "소속 배치 역할 효과 합계의 25% 공유",
  "합계의 40% 공유"
 ]
};
const SYNERGY_EFFECT_TEXT={
 ...Object.fromEntries(Object.keys(contentStages).map(k=>[k,n=>contentEffects[k][Math.max(0,contentStages[k].findLastIndex(threshold=>threshold<=n))]])),
 "고양이":()=>`이렘 배치: 전·중열은 근거리 스킬/HP +20%/DEF +15, 후열은 원거리 스킬/AS +20%/AMP +15%. 사거리 3.`,
 "헌신":t=>`회복 시 적 전체 스킬 피해: 실제 회복량 ${t>=3?12:8}% + 시전자 최대 HP ${t>=3?.10:.06}%.`,
 "피의 나선":t=>`기본 공격 3회마다 대각선 포함 인접 8칸 적 광역 스킬 피해(적응형 ${t>=2?100:60}%) 및 실제 피해 ${t>=2?30:20}% 자기 회복.`,
 "무기상인":()=>`헤이즈 기본 아이템당 스킬 피해 +8%, 완성 아이템당 +25%. 스킬 후 다음 기본 공격 추가 스킬 피해.`,
 "저격수":t=>`준비 단계에 확정된 후열·중열 무작위 ${t>=2?2:1}칸에서 출전한 저격수 DEF 관통 ${t>=2?20:15}%.`,
 "사냥꾼":t=>`단일 표식 대상에게 주는 피해 +${t>=2?16:10}%, 표식 대상에게 받는 피해 -${t>=2?12:8}%.`,
 "검사":t=>`기본 공격으로 검기 4중첩: 피해 감소 중첩당 ${t>=3?2:1.5}%, 완충 다음 공격 최대 HP ${t>=3?4.5:3}% 스킬 피해.`,
 "리로드":t=>`5번째 기본 공격 피해 +${t>=2?25:15}%, 재장전 지연 +0.4초, 이후 2회 속사 AS +${t>=2?45:30}%.`,
 "현우정신":()=>`전열에 현우 혼자 배치 시 현우 최대 HP +5%, DEF +10%.`,
 "파자마":t=>t>=3?`첫 5초부터 5초마다 무작위 적 1명을 1초 수면. 수면 해제 시 공격자 AMP 200% 추가 피해.`:`첫 5초부터 5초마다 무작위 적 1명을 1초 수면. 수면 해제 시 공격자 AMP 100% 추가 피해.`,
 "바니걸":t=>t>=3?`바니걸 기본 공격 시 40% 확률로 적응형 75% 추가 피해.`:`바니걸 기본 공격 시 20% 확률로 적응형 50% 추가 피해.`,
 "수영복":t=>t>=3?`수영복 기본 공격 공유 15회마다 적 전체에 각 대상 최대 HP 5% 고정 피해.`:`수영복 기본 공격 공유 20회마다 적 전체에 각 대상 최대 HP 3% 고정 피해.`,
 "마츠리":t=>t>=3?`적 처치 시 전 아군이 10초간 ATK/AMP +30%, 최대 HP +30%. 재발동 시 지속시간 갱신.`:`적 처치 시 전 아군이 5초간 ATK/AMP +15%, 최대 HP +15%. 재발동 시 지속시간 갱신.`,
 "프리즌":t=>t>=3?`프리즌 실험체의 피해 적중마다 감옥 +1. 8중첩 시 1.5초 행동 불능. 프리즌 실험체가 받는 행동 불능 지속시간 50% 감소.`:`프리즌 실험체의 피해 적중마다 감옥 +1. 8중첩 시 1초 행동 불능. 프리즌 실험체가 받는 행동 불능 지속시간 50% 감소.`,
 "군악대":t=>t>=2?`군악대 소속 실험체가 회복되면 해당 실험체가 10초간 ATK/AMP +20%, AS +20%. 중첩 없이 지속시간 갱신.`:`군악대 소속 실험체가 회복되면 해당 실험체가 5초간 ATK/AMP +10%, AS +10%. 중첩 없이 지속시간 갱신.`,
 "새해":t=>({1:`전투 시작 시 아군 전체 최대 HP +5%, DEF +10. 피격 10회 후 제거.`,2:`전투 시작 시 아군 전체 최대 HP +10%, DEF +20. 피격 20회 후 제거.`,3:`전투 시작 시 아군 전체 최대 HP +15%, DEF +25. 피격 30회 후 제거.`}[Math.min(3,t)]),
 "악마사냥꾼":t=>t>=3?`악마사냥꾼의 기본 공격/스킬 적중 시 적응형 30% 추가 피해.`:`악마사냥꾼의 기본 공격/스킬 적중 시 적응형 15% 추가 피해.`,
 "메이드":t=>t>=3?`메이드 기본 공격마다 클리닝 +15. 누적에 따라 아군 DEF가 최대 +15, 200 도달 시 아군 전체 최대 HP 12% 회복.`:`메이드 기본 공격마다 클리닝 +10. 누적에 따라 아군 DEF가 최대 +10, 200 도달 시 아군 전체 최대 HP 10% 회복.`,
 "애증":()=>`케네스가 전장에 존재하면 가넷 AMP/AS +30%, 최대 HP/DEF +20%.`,
 "치유의 노래":()=>`샬럿의 치유의 빛 발동 시 아군 전체를 샬럿 현재 AMP의 70%만큼 추가 회복.`,
 "에레보스":t=>`라운드 종료마다 소속 실험체당 잠입 +1. 잠입 5마다 기본 재료 1개. ${t>=3?'적응형 +20%, 혈색반월 지급':t>=2?'소속 적응형 +10%':'성장형 시너지'}.`,
 "카페":t=>`카페 실험체가 액티브 사용 시 아군 전체 회복. 발동자 최대 HP의 ${t>=3?5:3}%.`,
 "페르소나":t=>`행동 불능을 건 스킬 1회당 팀 공유 중첩 +1. 중첩당 적응형 +${t>=2?3:2}%, 피해 감소 ${t>=2?3:2}%. 최대 ${t>=3?10:5}중첩. ${t>=3?'PvP 승리 상대 HP -2':t>=2?'PvP 승리 상대 HP -1':''}.`,
 "여행자":()=>`처음 전투한 지역마다 탐색 +1, 최대 10. 중첩당 적응형 +2%.`,
 "전사":()=>`중열 또는 전열 배치 시 적응형 +15%, AS +10%, DEF +10, 최대 HP +10%.`,
 "탱커":()=>`전열 배치 시 DEF +30, 최대 HP +25%, AS +10%, 받는 일반 피해 10% 감소.`,
 "원거리 평타":()=>`후열 또는 중열 배치 시 ATK +20%, AS +20%.`,
 "원거리 스킬":()=>`후열 또는 중열 배치 시 AMP +25%, AS +10%.`,
 "근거리 스킬":()=>`중열 또는 전열 배치 시 AMP +20%, AS +15%.`,
 "암살자":()=>`배치와 무관하게 활성. 적 후열/중열 대상 공격 시 피해 +30%.`,
 "서포터":()=>`배치와 무관하게 활성. 서포터 1명당 아군 전체 적응형/AS/최대 HP +5%.`
};
const contentDetail={
 "shoichi": {
  "passive": [
   "부당거래",
   "10초마다 현재 최후열 적 1명에게 AMP {deal}% 피해, 단검 표식 1개. 전투 시작 후 10초부터 카운트. 기본 공격 적중마다 남은 시간 3초 감소. 최소 발동 간격 2초. 기존 표식이 있으면 새 표식을 만들지 않는다."
  ],
  "active": [
   "비약",
   "표식 생성 즉시 소모하고 대상의 가로줄 적 각각에게 AMP {leap}% 피해. 부당거래로 대상이 사망해도 해당 가로줄을 공격합니다."
  ]
 },
 "daniel": {
  "passive": [
   "영감",
   "전투 시작 즉시 최후열 표식, 사망 때 즉시 재지정. 표식이 있는 적을 우선 공격합니다."
  ],
  "active": [
   "그림자 가위",
   "기본 공격 3회마다 가장 가까운 적 기준 세로줄 적 각각 ATK {scissors}% 피해. 표식 대상이 해당 세로줄에 없으면 가위의 주 대상에 입힌 실제로 입힌 체력 피해의 {share}%만큼 추가 일반 피해(이미 방어 적용된 값이므로 재감산 없이 전달, 표식 대상 피해감소는 적용). 주 대상에게 입힌 피해만 전달합니다."
  ]
 },
 "tazia": {
  "passive": [
   "아르띠지아나토",
   "기본 공격 AMP {basicExtra}% 추가 피해. 기본 공격마다 실제 빈 칸 중 무작위 1칸에 파편 생성. 소유자별 칸당 1개, 최대 8개, 10초 지속, 사망 시 제거. 빈 칸 없으면 생성 생략."
  ],
  "active": [
   "스틸레토",
   "2초마다 최근접 적 1명 AMP {stiletto}% 피해. 대상 {range:taziaShards}의 파편 제거 후 총 AMP {shard}% × 제거 수 추가 피해 1회. 3개 이상이면 2초 행동 불능 유지. 제거 최대 4개(직접 피해 최대 AMP {sum:stiletto,shard*4}%)."
  ]
 },
 "eva": {
  "passive": [
   "텔레키네시스",
   "전투 시작 VF 0, 아군 실험체(자신 포함) 기본 공격 적중당 +4, 직접 스킬 시전당 +8. 최대 100, VF 1당 받는 피해 −0.3%(최대 30%). 다단·추가 타격 중복 적립 금지."
  ],
  "active": [
   "VF 방출",
   "VF 100 도달 시 전량 소모, 2초간 12회. 고정 가로줄 안 각각 AMP {release}%/회(총 {release*12}%). 방출 중 VF 0 유지, 재적립 불가, 행동 불능 면역, 기본 공격 및 이동 정지. 사망 시 종료. 범위에 들어와 있는 적에게만 각 타격 피해. 게이지 소모 때문에 방출 중 VF 피해 감소 없음."
  ]
 },
 "emma": {
  "active": [
   "Change★",
   "시작 시 즉시, 본인 적 처치 또는 아군 실험체 사망 시 적 전원 AMP {change}% 피해 + 변이 2초. 재사용 대기시간 5초(초기 발동 포함). 쿨 중 사건은 추가 발동하지 않으며, 동시 사망은 1회로 합친다. 변이된 적은 행동 불능 상태가 되며 지속시간은 중첩되지 않습니다."
  ],
  "passive": [
   "CheerUP♥",
   "2초마다 강화 기본 공격 1회 충전, 최대 1회 보유. 강화 기본 공격 AMP {cheer}% 추가 피해 및 AMP {cheerShield}% 보호막 3초(재부여 시 갱신, 미중첩). · 사관후보생 [변이 증폭]: 변이 상태인 적에게 사관후보생 실험체가 가하는 피해 +8%/+15%. 다수 엠마 효과는 중첩하지 않으며, 이미 변이 중인 대상에만 적용. (3) 아군 사관후보생이 변이 적을 직접 처치 시 엠마 Change★의 남은 재사용 대기시간 1초 감소. 시전 이후 재사용 대기시간 주기당 1회, 실제 최소 시전 간격 4초, 초기 시전 및 기존 사건 발동 제약 유지(재사용 대기시간 감소 자체는 시전을 유발하지 않음). 변이 중인 대상은 최대 체력 {morphHealDamage}% 추가 피해를 받고 그 피해만큼 엠마가 회복합니다."
  ]
 },
 "eleven": {
  "active": [
   "다 덤벼보라구!",
   "체력이 처음 50% 이하가 되면 7초간 매초 자신을 최대 체력의 {selfHpHeal}% + 스킬 증폭의 {selfAmpHeal}%만큼 회복합니다. {range:elevenTaunt}의 적 각각에게 자신의 최대 체력의 {areaHp}% + 스킬 증폭의 {areaAmp}%만큼 피해를 입힙니다."
  ],
  "passive": [
   "힘내자고!",
   "기본 공격마다 자신을 포함한 아군 중 체력 비율이 가장 낮은 1명을 자신의 최대 체력의 {basicHpHeal}% + 스킬 증폭의 {basicAmpHeal}%만큼 회복합니다. · 사관후보생 [회복 전이]: 액티브 자가 회복의 실제 유효 회복량 중 25%/50%를 가장 낮은 HP 비율의 다른 생존 아군에게 추가 회복. (3) 액티브 지속 중 받는 피해 10% 감소. 복제 회복은 자신 회복량에서 차감하지 않고 재전이 금지. 다른 생존 아군 없으면 생략."
  ]
 },
 "luke": {
  "passive": [
   "청소 완료",
   "본인이 적 실험체 처치 시 잃은 HP {killHeal}% 회복. 기본 공격 또는 직접 스킬 행동마다 적당 표식 최대 3, AS +5% 중첩 최대 8(총 +40%), 5초 내 신규 적중 시 전체 중첩 지속 갱신. 표식은 전투 종료/대상 사망까지. · 사관후보생 [표식 확산]: 본인이 적 실험체 처치 시 남은 적 전원에게 청소 완료 표식 1/2개 부여(기존 최대 3 유지). (3) 자신의 공격 속도 중첩 2개 추가(총 상한 8, 지속시간 기존 규칙). 처치당 1회; 표식 확산 자체는 피해/스킬/공격 속도 중첩 발동 금지."
  ],
  "active": [
   "애프터 서비스",
   "이미 표식이 있는 적을 기본 공격 적중하면 해당 기본 공격 전 표식 수×ATK {markDamage}% 추가 피해(3중첩 최대 {markDamage*3}%). 소모 없음. 기본 공격 이후 표식 부여. 자신의 추가타는 새 표식·공격 속도 중첩·재발동을 만들지 않는다. 대상 체력이 5% 미만이면 처형합니다."
  ]
 },
 "jan": {
  "passive": [
   "열혈의 의지",
   "기본 공격 AMP {basicExtra}% 추가 피해, 기본 공격/액티브 독립 행동당 의지 +1, 최대 5. · 사관후보생 [중첩 보존]: 강화 니 스트라이크 시전 직후 열혈의 의지 1/2중첩 획득. (3) 이후 2회 기본 공격에 각각 AMP 15% 추가 일반 피해. 재발동 시 횟수 갱신(최대 2), 다단/추가 피해로 소비 및 중첩 획득 금지."
  ],
  "active": [
   "니 스트라이크",
   "3초마다 최근접 적 AMP {strike}% 피해. 의지 5중첩이면 전량 소모하고 AMP {enhanced}% 피해 및 행동 불능 1.5초. 강화 발동 자체는 의지 재적립 없음. 미강화 발동은 1중첩."
  ]
 },
 "echion": {
  "active": [
   "독사의 칼날",
   "기본 공격 2회마다 현재 최후열 기준 가로줄 적 각각 ATK {blade}%, 주 대상 추가 대상 최대 HP {bladeHp}% 일반 피해. 개인 VF폭주 동안 기본 공격 1회마다 같은 스킬."
  ],
  "passive": [
   "개인 VF폭주",
   "비폭주 중 스킬 사용당 +50 VF, 100 도달하면 2초 폭주(AS +50%), 후속 3초 회복. 발동 시작 5초 후 VF 0 및 재충전 허용. 폭주·회복 중 VF 적립 불가; 회복 중 스킬은 다시 2기본 공격 조건. 기존 기본 공격 횟수는 폭주 진입/종료 시 초기화."
  ]
 },
 "karla": {
  "passive": [
   "작살 장전",
   "기본 공격 AMP {basicExtra}% 추가 피해, 살아 있는 무작위 적 1명에게 작살 생성(소유자별 최대 3, 같은 적 중첩 가능). 표식은 대상 사망 시 제거."
  ],
  "active": [
   "회수",
   "총 3개 도달 즉시 모두 제거하고 작살당 해당 대상 가로줄 전원 AMP {retrieve}% 피해. 3개가 같은 줄이면 최대 AMP {retrieve*3}%. 표식은 기본 공격마다 최대 1개, "
  ]
 },
 "piolo": {
  "active": [
   "쌍절난격",
   "2초마다 최근접 적 같은 세로줄의 적 각각 AMP {strike}% 피해."
  ],
  "passive": [
   "튕겨내기",
   "적이 자신과 {range:pioloDeflect}에 있지 않은 경우 받는 피해 {deflect}% 감소. 다른 피해 감소 효과와 곱하여 적용합니다. 자신이나 환경으로부터 받는 피해에는 적용되지 않습니다."
  ]
 },
 "william": {
  "passive": [
   "캐치볼",
   "비강화 상태 기본 공격마다 1중첩, 최대 3."
  ],
  "active": [
   "쉐도우 볼",
   "3중첩 소모 후 5초간 ATK {attackBuff}%, AS {speed}% 증가, 기본 공격마다 ATK {extra}% 추가 피해(강화 후 현재 ATK 기준). 자신 처치당 +2초 연장, 1회 발동 총 9초 상한. 지속 중 충전 불가, 종료 시 0중첩부터."
  ]
 },
 "leon": {
  "active": [
   "파도타기",
   "시작 즉시 및 5초마다 자신 {range:leonWave} 적 각각 AMP {wave}% 피해. {range:leonPuddle}에 물웅덩이 생성(자신의 현재 칸도 물웅덩이만 생성, 피해 없음). 6초 지속, 중첩/중복 생성 시 지속 갱신."
  ],
  "passive": [
   "인간 어뢰",
   "자신의 웅덩이 위에서는 기본 공격 AMP {torpedo}% 추가 피해 및 AS {puddleSpeed}% 증가. 웅덩이에 있는 적 AS {puddleSpeed}% 감소. 여러 레온의 웅덩이가 겹치면 최고 수치만 적용. 칸에서 나가면 해제, 사망 시 본인 웅덩이 제거."
  ]
 },
 "fiora": {
  "active": [
   "팡뜨",
   "기본 공격 적중마다 최근접 적 가로줄 적 각각 AMP {lunge}% 피해. 기본 공격마다 1회 시전. 요명월 등 아이템의 스킬 사용 효과는 최소 1초 간격으로 발동합니다."
  ],
  "passive": [
   "뚜셰",
   "자기의 팡뜨로 피해를 준 적마다 표식 +1. 4중첩 대상이 이후 팡뜨에 맞으면 표식 전량 소모, AMP {touch}% 추가 피해. 폭발은 표식 재부여 금지(5번째 팡뜨에 폭발). 표식은 대상 사망/전투 종료까지."
  ]
 },
 "priya": {
  "active": [
   "개화의 선율",
   "기본 공격 2회 또는 적에게 독립 공격 행동 10회 피격 시(동시에 만족하면 1회, 두 횟수 모두 초기화), 최근접 적 AMP {bloom}% 피해. 해당 적 칸에 꽃 생성. 자기 꽃이 이미 있으면 제거하고 해당 칸 및 {range:priyaBloom} 적 각각 AMP {burst}% 추가 피해, 생존 아군 전체 AMP {bloomHeal}% 회복. 꽃 10초, 칸당 소유자별 1개, 최대 4개, 사망 시 제거. 발동 최저 간격 1초."
  ],
  "passive": [
   "자연의 응답",
   "전용 머리 장비 천상의 메아리(해제/합성/다른 실험체 이전/판매 불가, 프리야 판매 시 소멸, 장비칸 1개 점유). {priya-item}.   스킬 사용 시 아군 전체에 4초 보호막 (스킬 증폭 {shield}%, 누적 상한 대상 최대 체력 {shieldCap}%)."
  ]
 }
};

const rangeText=rule=>rangeLabel(rule);
skillInfo.charlotte.active[1]=`8초마다 아군 전체가 ${coefficients.charlotte.miracleDuration.join('/')}초간 무적.`;
skillInfo.charlotte.passive[1]=`기본 공격 3회 후 자신과 2칸 이내 실험체를 회복하고 공격력·스킬 증폭 강화. 샬럿 생존 중 아군 전체가 받는 피해 ${coefficients.charlotte.ward.map(pct).join('/')}% 감소.`;
coefficientLabelOverrides['charlotte.ward']=['생존 시 아군 피해 감소','받는 피해','percent'];
coefficientLabelOverrides['charlotte.miracleDuration']=['기적 실현 무적 지속시간','초','flat'];
coefficientLabelOverrides['rio.shot']=['정사필중 피해','ATK','ratio'];
characterDetailExtras.charlotte[2]=`기적 실현: 8초마다 아군 전체 ${coefficients.charlotte.miracleDuration.join('/')}초 무적`;
skillInfo.johann.active[1]=`2칸 이내 아군 체력 45% 이하에서 전투당 1회. 4초간 방어력 증가 + 매초 대상 최대 체력 ${coefficients.johann.sanctuaryHp.map(pct).join('/')}% + 요한 스킬 증폭 ${coefficients.johann.sanctuaryAmp.map(pct).join('/')}% 회복.`;

skillInfo.rio.active[1]=`전투 시작 ${skillRules.rio.first}초 후, 이후 ${skillRules.rio.period}초마다 ${skillRules.rio.channel}초 집중 후 가장 가까운 적에게 공격력 비례 피해, 대상의 ${rangeText('rioShot')} 적에게 ${pct(skillRules.rio.splash)}% 피해.`;
skillInfo.mirka.active[1]=`리펄스 게이지 100 이상에서 모두 소모해 최대 체력 비례 보호막. 현재 대상과 그 대상의 ${rangeText('mirkaCrash')} 적에게 최대 체력 비례 피해 및 행동 불능.`;
skillInfo.haze.active[1]=`${skillRules.haze.period}초마다 남은 무기를 무작위 사용. 40mm 유탄: 대상 및 ${rangeText('hazeGrenade')}에 피해(피해의 ${pct(skillRules.haze.fixed)}%는 고정 피해). 산탄 포화: 대상과 같은 세로줄 피해 및 0.5초 행동 불능. 액셀러레이션 로켓: 대상과 같은 가로줄 피해 및 최대 체력 비례 추가 피해.`;
skillInfo.aya.active[1]=`자신의 ${rangeText('ayaFear')} 안에 적이 들어오면 전투당 1회 적 전체에 스킬 피해 및 행동 불능.`;
skillInfo.shurin.active[1]=`[결심응진] ${skillRules.shurin.resolveUses}회 사용 후 자신의 ${rangeText('shurinAoe')} 적에게 공격력 비례 피해. 이후 ${skillRules.shurin.duration}초간 모든 기본 공격에 결심응진 적용.`;
skillInfo.bernice.passive[1]='기본 공격은 공격력 비례 피해를 입히며 같은 열의 다른 적에게 산탄 피해를 입힙니다.';
skillInfo.tazia.active[1]=`2초마다 최근접 적을 공격하고 대상의 ${rangeText('taziaShards')} 파편을 회수해 추가 피해. 3개 이상이면 2초 행동 불능.`;
skillInfo.eleven.active[1]=`체력이 처음 절반 이하가 되면 7초간 매초 자신을 회복하고 자신의 ${rangeText('elevenTaunt')} 적에게 피해.`;
skillInfo.leon.active[1]=`전투 시작 및 ${skillRules.leon.period}초마다 자신의 ${rangeText('leonWave')} 적에게 피해. 자신의 칸과 ${rangeText('leonPuddle')}에 물웅덩이 생성(${skillRules.leon.puddleDuration}초).`;
skillInfo.piolo.passive[1]=`자신의 ${rangeText('pioloDeflect')} 밖에 있는 적에게 받는 피해 감소.`;
skillInfo.priya.active[1]=`기본 공격 2회 또는 독립 공격 행동 10회 피격 시 적의 칸에 꽃 생성. 이미 꽃이 있으면 대상 칸과 ${rangeText('priyaBloom')} 적에게 추가 피해 및 아군 전체 회복.`;
characterDetailExtras.rio=[`정사필중: ${skillRules.rio.period}초 주기 · ${skillRules.rio.channel}초 집중`,`${rangeText('rioShot')} 피해: 주 대상의 ${pct(skillRules.rio.splash)}%`];
characterDetailExtras.aya[0]=`공포탄: ${rangeText('ayaFear')} 적 존재 시 전투당 1회 · 행동 불능 0.5초`;
characterDetailExtras.shurin[1]=`만검귀종: 결심응진 ${skillRules.shurin.resolveUses}회 후 · 강화 ${skillRules.shurin.duration}초`;
for(const [name,key] of [['스펙터','specter'],['레버넌트','revenant']]){const r=itemRules[key];ITEM_EFFECT_HINTS[name]=`${r.interval}초마다 ${rangeText(key)} 적에게 ${r.stat==='atk'?'공격력':'스킬 증폭'} ${pct(r.ratio)}% 피해`;}
ITEM_EFFECT_HINTS['요명월']=`액티브 사용 시 ${rangeText('moon')} 적에게 스킬 증폭 ${pct(itemRules.moon.ratio)}% 피해`;
ITEM_EFFECT_HINTS['유령 신부의 드레스']=`${rangeText('brideAura')} 적의 방어력 ${pct(itemRules.brideAura.ratio)}% 감소 오라`;
const ir=itemRules;
Object.assign(ITEM_EFFECT_HINTS,{
 '오토-암즈':`공격력 +${pct(ir.autoArms.ratio)}%`,'임세티':`스킬 증폭 +${pct(ir.imseti.ratio)}%`,
 '미스릴 크롭':`최대 체력 +${pct(ir.mithrilCrop.ratio)}%`,'가디언 슈트':`방어력 +${pct(ir.guardian.ratio)}%`,
 '블레이드 부츠':`스킬 적중 시 ${ir.bladeBoots.duration}초간 공격 속도 +${pct(ir.bladeBoots.ratio)}%`,
 '용의 비늘':`대상 방어력 ${pct(ir.dragon.ratio)}% 추가 관통`,'아이언 메이든':`대상 방어력 ${pct(ir.iron.ratio)}% 추가 관통`,
 '슈팅스타의 자켓':`기본 공격 대상 방어력 -${pct(ir.shootingStar.ratio)}%, 최대 ${ir.shootingStar.max}중첩 (${ir.shootingStar.duration}초)`,
 '아오자이':`받는 피해 ${pct(ir.aodai.ratio)}%를 ${ir.aodai.duration}초 동안 지연`,
 '미스릴 퀴버':`기본 공격 ${ir.quiver.attacks}회마다 최대 체력 ${pct(ir.quiver.ratio)}% 보호막 (${ir.quiver.duration}초)`,
 '레이더':`기본 공격 ${ir.radar.attacks}회마다 공격력 (${pct(ir.radar.ratio)}% + 숙련도 × ${pct(ir.radar.perLevel)}%) 추가 피해 및 해당 피해량만큼 회복`,
 '서슬가시 체인':`피해 대상 회복량 -${pct(ir.chain.ratio)}% (${ir.chain.duration}초)`,
 '텔루리안 타임피스':`기본 공격마다 스킬 증폭 ${pct(ir.tellurian.ratio)}% 추가 피해`,
 '타이탄 아머':`${ir.titan.period}초마다 다음 기본 공격에 추가 최대 체력 × (${pct(ir.titan.ratio)}% + 치명타 확률 × ${pct(ir.titan.critRatio)}%) 피해`,
 '블래스터 헬멧':`${ir.blaster.period}초마다 다음 기본 공격에 공격력 ${pct(ir.blaster.ratio)}% 추가 피해`,
 '배틀 슈트':`공격자 거리 ${Array.from({length:ir.battleSuit.maxDistance},(_,i)=>i+1).join('/')}에 따라 피해 감소 ${Array.from({length:ir.battleSuit.maxDistance},(_,i)=>pct(ir.battleSuit.ratio*(i+1))).join('/')}% (거리 4 이상 미적용)`,
 '운명의 주사위':`치명타 피해 +${pct(ir.dice.ratio)}%p`,'프시케의 칼날':`야생동물·소환수 제외 적 1명당 전투 중 최초 처치 시 +${ir.psyche.credits}C (전투 종료 후 지급)`,
 '혈색반월':`유스티나 전용 · 액티브 섬멸 포격 범위 적 전체로 확장 · 일반 아이템 능력치 ${pct(ir.blood.absorb)}% 누적 (초월·전용·도구 제외)`,
 '초월:공격':`초월의 대장간 인퓨전 보유 또는 전리품 압수 시 기본 공격 ${ir.forgeAttack.attacks}회마다 공격력 ${pct(ir.forgeAttack.ratio)}% 추가 피해`,
 '초월:주문':`초월의 대장간 인퓨전 보유 또는 전리품 압수 시 액티브 ${ir.forgeSpell.casts}회마다 적 전체에 스킬 증폭 ${pct(ir.forgeSpell.ratio)}% 피해`,
 '초월:수호':`초월의 대장간 인퓨전 보유 또는 전리품 압수 시 전투 시작 및 ${ir.forgeGuard.period}초마다 최대 체력 ${pct(ir.forgeGuard.ratio)}% 보호막`,
 '천상의 메아리':`프리야 전용 장비. 스킬 증폭 +${ir.priya.amp} + 숙련도 × ${ir.priya.perLevel}. 장비칸 1개 점유, 해제·합성·이전·판매 불가.`
});
for(const [name,rule] of Object.entries(ir.attackStacks.bonuses))ITEM_EFFECT_HINTS[name]=`기본 공격마다 공격 속도 +${pct(ir.attackStacks.ratio)}%, 최대 ${ir.attackStacks.max}중첩 (${ir.attackStacks.duration}초). 최대 중첩 시 ${({hp:'최대 체력',def:'방어력',adaptive:'적응형'})[rule.key]} +${pct(rule.ratio)}%`;
for(const [name,what] of [['천룡잠','액티브 피해 +'],['화령장','받는 피해 -'],['레가투스','공격력·공격 속도 +']])ITEM_EFFECT_HINTS[name]=`치명타 적중 시 ${what}${pct(ir.critStacks[name].ratio)}%, 최대 ${ir.critStacks[name].max}중첩 (${ir.critStacks.duration}초)`;
function starText(text,star=1){return normalize(text).replace(/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)(?=%|초)/g,(_,a,b,c)=>[a,b,c][Math.max(0,Math.min(2,star-1))]);}
function detailFor(id,star=1){const raw=contentDetail[id];if(!raw)return null;
 const val=(expr,s)=>expr.split(',').reduce((sum,term)=>{const [key,m]=term.split('*');return sum+starValue(id,key,s)*(Number(m)||1)},0);
 return Object.fromEntries(Object.entries(raw).map(([kind,[title,desc]])=>[kind,[title,normalize(desc.replace(/\{([^}]+)\}/g,(_,key)=>key==='priya-item'?`스킬 증폭 +${itemRules.priya.amp} + 숙련도 × ${itemRules.priya.perLevel}`:key.startsWith('range:')?rangeLabel(key.slice(6)):key.startsWith('sum:')?pct(val(key.slice(4),star)):pct(val(key,star))))]]));
}
function affiliationTier(name,count){if(['단검','마술사'].includes(name))return Math.min(count,1);if(['청부업자','발렌타인','VF폭주'].includes(name))return Math.min(count,2);if(name==='페르소나'||name==='에레보스'||name==='여행자')return count; if(name==='카페')return count>=3?3:count>=2?2:0; if(['고양이','무기상인','저격수','사냥꾼','피의 나선','리로드'].includes(name))return count; if(name==='검사'||name==='헌신')return count>=3?3:count>=2?2:0; if(name==='군악대'||name==='새해')return count; if(name==='애증'||name==='치유의 노래')return count?1:0; return count>=3?3:count>=2?2:0}
function stagesFor(name){if(roleRules[name])return [['배치 / 역할 효과',1]];if(name==='에레보스'||name==='페르소나'||name==='새해')return [1,2,3].map(n=>[n+'명',n]);if(['현우정신','애증','치유의 노래','고양이','무기상인','여행자'].includes(name))return [['특수 조건',1]];if(contentStages[name])return contentStages[name].map(n=>[n+'명',n]);if(['저격수','사냥꾼','피의 나선','리로드','군악대'].includes(name))return [['1명',1],['2명 이상',2]];return [['2명',2],['3명',3]];}
function synergyText(name,tier=1){return normalize(SYNERGY_EFFECT_TEXT[name]?.(tier)||'현재 효과 설명 없음.')}
const label={atk:'공격력',amp:'스킬 증폭',as:'공격 속도',hp:'최대 체력',def:'방어력',adaptive:'적응형'};
for(const [name,rule] of Object.entries(roleRules)){const pos=rule.depth.length===3?'배치 무관':rule.depth.length===1?'전열':rule.depth[0]===0?'후열 또는 중열':'중열 또는 전열';
 SYNERGY_EFFECT_TEXT[name]=()=>rule.self?`${pos} 배치 시 ${Object.entries(rule.self).map(([k,v])=>label[k]+' +'+(k==='def'?v:pct(v)+'%')).join(', ')}${rule.damageReduction?' · 일반 피해 '+pct(rule.damageReduction)+'% 감소':''}.`:rule.team?`배치 무관. 서포터 1명당 아군 전체 적응형 / 공격 속도 / 최대 체력 +${pct(rule.team)}%.`:`배치 무관. 적 후열·중열 대상 피해 +${pct(rule.rearDamage)}%.`;
}
const api={coefficients,growth,skillRules,battleRules,itemRules,rangeRules,isAdjacent,rangeIncludes,rangeLabel,areaOffsets,starValue,baseStatsAt,durabilityMultiplier,roleRules,roleActive,rolesFor,roleAt,affiliationTier,stagesFor,definitions,normalize,skillInfo,coefficientLabels,coefficientLabelOverrides,characterDetailExtras,contentDetail,detailFor,starText,ITEM_EFFECT_HINTS,contentStages,SYNERGY_EFFECT_TEXT,synergyText};
if(typeof module==='object'&&module.exports)module.exports=api;else root.LIVEGameData=api;
})(globalThis);
