"use strict";
const {roster,byId}=ERRoster;
const {CombatEngine,DT,coefficients:combatCoefficients={}}=ERCombat;
const $=s=>document.querySelector(s),board=$("#board"),expandedMeters=new Set(),expandedSkillDetails=new Set();
const boardView=LIVEBoardView.create(board);
let teams={A:[],B:[]},battle=null,units=[],running=false,paused=false,time=0;
let speed=1,last=0,accumulator=0,frame=null;
let appMode=null; // null=start, "game"=실제 게임 화면, "test"=전투 테스트

// Round Mode v1: 기존 전투 테스트 모드와 분리된 1판 루프.
const ROUND_PREP_SECONDS=60, ROUND_RESULT_SECONDS=4, PLAYER_START_HP=100;
let roundTimer=null;
const roundState={active:false,phase:"idle",round:1,hp:{A:PLAYER_START_HP,B:PLAYER_START_HP},remaining:ROUND_PREP_SECONDS,lastOutcome:"",lastDamage:0};
const gameState={credits:0,shop:[],shopLocked:false,owned:[],items:[],nextOwnedId:1,message:"",roundIncome:5,masteryLevel:1,masteryProgress:0,teamMastery:LIVETeamMastery.empty(),exploration:{visited:[],stacks:0},infiltration:0,infiltrationRewards:0,bloodMoonGranted:false};
const GAME_TEMP={startCredits:5,rerollCost:2,shopSize:5,benchSize:8,masteryInvestCost:2,masteryInvestExp:2,masteryNaturalExp:4,interestStep:10,interestCap:3};
// M7-03: Lv.1→20 총 175 EXP. Lv.5/10/15 누적 필요량은 22/61/110 EXP.
const MASTERY_EXP_TO_NEXT={1:5,2:5,3:6,4:6,5:7,6:7,7:8,8:8,9:9,10:9,11:9,12:10,13:10,14:11,15:11,16:12,17:13,18:14,19:15};
const UNIT_POOL_BY_COST={1:18,2:15,3:12};
const SELL_REFUND_RATE=0.50;
const alphaBoundsCache=new Map();
let ownedPointerDrag=null;
let shopDockCollapsed=false;
let m910ShopFocusOpen=false;
let m1111FocusQuery="";
const m1111Initials=s=>Array.from(s,c=>{const n=c.charCodeAt(0)-44032;return n>=0&&n<11172?"ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[Math.floor(n/588)]:c}).join("");
function m1111FocusFilter(root){const q=m1111FocusQuery.trim().toLowerCase().replace(/\s/g,"");let count=0;root.querySelectorAll("[data-m910-focus]").forEach(b=>{const n=b.dataset.m910Focus.replace(/\s/g,"");b.hidden=!(n.toLowerCase().includes(q)||m1111Initials(n).includes(q));if(!b.hidden)count++});const empty=root.querySelector(".m1111-focus-empty");if(empty)empty.hidden=!!count;}
let m910ShopFocus=new Set();
try{m910ShopFocus=new Set((JSON.parse(localStorage.getItem('live_m910_shop_focus')||'[]')||[]).slice(0,3))}catch{}
function m910FocusMatches(r){return [...m910ShopFocus].filter(n=>(r?.affiliations||[]).includes(n)||r?.role===n)}
function m910ShopFocusUi(){
 const types=[...new Set(playableRoster().flatMap(r=>[...(r.affiliations||[]),r.role]))].sort((a,b)=>a.localeCompare(b,'ko'));
 const chosen=[...m910ShopFocus];
 return `<div class="m910-focus"><button type="button" id="m910ShopFocusToggle" aria-expanded="${m910ShopFocusOpen}">✦ 관심 시너지 ${chosen.length}/3 ${m910ShopFocusOpen?'접기 ▴':'지정 ▾'}</button>${m910ShopFocusOpen?`<div class="m1111-focus-body"><div class="m1111-focus-selection">${chosen.map(n=>`<span data-focus-tip="${esc(n)}">✓ ${esc(n)}</span>`).join('')||'미지정'}</div><input type="search" class="m1111-focus-search" aria-label="관심 시너지 검색" placeholder="시너지 검색"><div class="m910-focus-options" aria-label="상점 관심 시너지 선택">${types.map(n=>`<button type="button" data-m910-focus="${esc(n)}" data-focus-tip="${esc(n)}" class="${m910ShopFocus.has(n)?'active':''}" aria-pressed="${m910ShopFocus.has(n)}" ${!m910ShopFocus.has(n)&&chosen.length>=3?'disabled title="최대 3개까지 지정할 수 있습니다."':''}>${esc(n)}${m910ShopFocus.has(n)?' ✓':''}</button>`).join('')}</div><small class="m1111-focus-empty" hidden>검색 결과가 없습니다.</small><small>최대 세 가지를 지정할 수 있습니다. 표시만 변경하며 상점 등장 확률에는 영향을 주지 않습니다.</small></div>`:''}</div>`;
}
function m910BindShopFocus(dock){
 dock.querySelectorAll('[data-focus-tip]').forEach(b=>{b.addEventListener('pointerenter',e=>{const t=ensureSynergyCursorTip(),n=b.dataset.focusTip;t.innerHTML=`<b>${esc(n)}</b><div class="m1114-focus-units">${playableRoster().filter(u=>u.role===n||u.affiliations?.includes(n)).map(u=>`<div>${characterPortrait(u,'m1114-focus-portrait')}<span>${esc(displayName(u))} · ${u.cost}C</span></div>`).join('')}</div>`;t.classList.add('show');positionSynergyCursorTip(e.clientX,e.clientY)});b.addEventListener('pointermove',e=>positionSynergyCursorTip(e.clientX,e.clientY));b.addEventListener('pointerleave',hideSynergyCursorTip)});
 const search=dock.querySelector('.m1111-focus-search');if(search){search.value=m1111FocusQuery;search.addEventListener('input',()=>{m1111FocusQuery=search.value;m1111FocusFilter(dock)});m1111FocusFilter(dock)}
 dock.querySelector('#m910ShopFocusToggle')?.addEventListener('click',()=>{if(dock._m1111FocusClosing){dock._m1111FocusClosing=false;dock.querySelector('.m1111-focus-body')?._livePanelAnimation?.cancel();return;}if(m910ShopFocusOpen){dock._m1111FocusClosing=true;window.LIVEHudMotion.togglePanel(dock.querySelector('.m1111-focus-body'),true,()=>{dock._m1111FocusClosing=false;m910ShopFocusOpen=false;renderGameEconomy()});}else{m910ShopFocusOpen=true;renderGameEconomy();window.LIVEHudMotion?.appear(dock.querySelector('.m1111-focus-body'))}});
 dock.querySelectorAll('[data-m910-focus]').forEach(b=>b.addEventListener('click',()=>{
  const n=b.dataset.m910Focus;if(m910ShopFocus.has(n))m910ShopFocus.delete(n);else if(m910ShopFocus.size>=3){gameState.message='관심 시너지는 최대 3개까지 지정할 수 있습니다.';return}else m910ShopFocus.add(n);
  try{localStorage.setItem('live_m910_shop_focus',JSON.stringify([...m910ShopFocus]))}catch{}
  renderGameEconomy();window.LIVETraining?.observe('focus');
 }));
}
const BASIC_ITEMS=LIVEItems.baseNames;
const INVENTORY_LIMIT=12;
let itemSelected=null;
const playableRoster=()=>roster.filter(r=>!r.pveOnly&&r.cost>=1&&r.cost<=3);
// Cache already-referenced character image decodes before the first combat. Never download the entire roster at once.
const liveImagePreloads=new Map();
function preloadVisibleCharacters(){
 if(typeof Image==='undefined')return;
 const ids=[...new Set([...gameState.shop,...teams.A.map(u=>u.characterId),...teams.B.map(u=>u.characterId)].filter(Boolean))];
 for(const id of ids.slice(0,12)){const url=byId[id]?.asset?.sd;if(!url||liveImagePreloads.has(url))continue;const img=new Image();img.decoding='async';img.src=url;liveImagePreloads.set(url,img);if(liveImagePreloads.size>40)liveImagePreloads.delete(liveImagePreloads.keys().next().value)}
}

const filters={A:{q:"",cost:"all",role:"all",aff:"all",status:"all"},B:{q:"",cost:"all",role:"all",aff:"all",status:"all"}};


const identityInfo={
 hyunwoo:{name:'현우',skin:'멧현우'},adela:{name:'아델라',skin:'꿈델라'},dailin:{name:'리 다이린',skin:'어흥 다이린'},yuki:{name:'유키',skin:'유키멍'},
 rio:{name:'리오',skin:'퍼펙트 샷 바니 리오'},justina:{name:'유스티나',skin:'럭키 히어로 바니 유스티나'},jenny:{name:'제니',skin:'럭셔리 바니 제니'},nicky:{name:'니키',skin:'언럭키 바니 니키'},
 shurin:{name:'슈린',skin:'벽파참랑 슈린'},marcus:{name:'마커스',skin:'해변의 전사 마커스'},ian:{name:'이안',skin:'도깨비불에 이끌린 이안'},yumin:{name:'유민',skin:'풍랑 위의 이정표 유민'},
 'debi-marlene':{name:'데비&마를렌',skin:'스파클링 트윈즈 데비&마를렌'},garnet:{name:'가넷',skin:'운명의 붉은 가약 가넷'},kenneth:{name:'케네스',skin:'운명의 푸른 가약 케네스'},irem:{name:'이렘',skin:'당신과 나의 네코마츠리 이렘'},
 laura:{name:'라우라',skin:'프리즌 브레이크 라우라'},bianca:{name:'비앙카',skin:'프리즌 키퍼 비앙카'},cathy:{name:'캐시',skin:'프리즌 브레이크 캐시'},abigail:{name:'아비게일',skin:'프리즌 키퍼 아비게일'},
 leny:{name:'레니',skin:'군악대 레니'},hart:{name:'하트',skin:'군악대 하트'},isol:{name:'아이솔',skin:'새해토끼 아이솔'},chloe:{name:'클로에',skin:'새해토끼 클로에'},sua:{name:'수아',skin:'새해의 이야기꾼 수아'},
 johann:{name:'요한',skin:'악마사냥꾼 요한'},nadine:{name:'나딘',skin:'악마사냥꾼 나딘'},bernice:{name:'버니스',skin:'악마사냥꾼 버니스'},rozzi:{name:'로지',skin:'하우스키퍼 로지'},aya:{name:'아야',skin:'하우스키퍼 아야'},mirka:{name:'미르카',skin:'와일드 메이드 미르카'},charlotte:{name:'샬럿',skin:'샬럿'},katja:{name:'카티야',skin:'카페 알바 카티야'},haze:{name:'헤이즈',skin:'카페 매니저 헤이즈'},aiden:{name:'에이든',skin:'카페 매니저 에이든'},elena:{name:'엘레나',skin:'바이올렛 엘레나'},silvia:{name:'실비아',skin:'퀸 실비아'},alex:{name:'알렉스',skin:'조커 알렉스'},nina:{name:'니나',skin:'살아 있는 마리오네트'}
};
const displayName=r=>identityInfo[r?.id]?.name||r?.name||'?';
const skinName=r=>r?.skin||identityInfo[r?.id]?.skin||r?.name||'-';

const skillInfo={...{
 "shoichi": {
  "active": [
   "비약",
   "단검 표식을 소모해 대상과 같은 가로줄을 벤다."
  ],
  "passive": [
   "부당거래",
   "10초마다 최후열 적에게 단검 표식을 남긴다. 평타 적중 시 대기시간이 3초 줄어든다."
  ]
 },
 "daniel": {
  "active": [
   "그림자 가위",
   "세 번째 평타마다 최근접 적의 세로줄을 공격한다. 표식이 다른 줄에 있으면 주 대상 피해의 일부를 전달한다."
  ],
  "passive": [
   "영감",
   "최후열 적 하나를 표식으로 지정하고 우선 공격한다. 적이 쓰러지면 다시 지정한다."
  ]
 },
 "tazia": {
  "active": [
   "스틸레토",
   "2초마다 최근접 적을 공격하고 인접 파편을 회수해 추가 피해를 준다. 3개 이상이면 2초간 행동불능."
  ],
  "passive": [
   "아르띠지아나토",
   "평타가 추가 피해를 주고 빈 칸에 유리 파편을 남긴다."
  ]
 },
 "eva": {
  "active": [
   "VF 방출",
   "VF가 100이 되면 소모해 2초 동안 같은 가로줄을 12회 공격한다. 방출 중에는 행동불능에 면역이다."
  ],
  "passive": [
   "텔레키네시스",
   "아군의 평타와 스킬로 VF를 모은다. VF 1당 받는 피해가 0.3% 감소한다."
  ]
 },
 "emma": {
  "active": [
   "Change★",
   "전투 시작, 직접 처치 또는 아군 사망 시 적 전체에 피해를 주고 2초간 변이시킨다. 재사용 대기시간 5초."
  ],
  "passive": [
   "CheerUP♥",
   "2초마다 평타를 강화하고 보호막을 얻는다. 변이된 적을 때리면 추가 피해만큼 회복한다."
  ]
 },
 "eleven": {
  "active": [
   "다 덤벼보라구!",
   "체력이 처음 절반 이하가 되면 7초간 매초 자신을 회복하고 인접한 적에게 피해를 준다."
  ],
  "passive": [
   "힘내자고!",
   "평타마다 체력 비율이 가장 낮은 아군 하나를 회복한다."
  ]
 },
 "luke": {
  "active": [
   "애프터 서비스",
   "표식이 있는 적을 평타로 때리면 중첩에 따라 추가 피해를 준다. 체력이 5% 미만으로 남으면 처형한다."
  ],
  "passive": [
   "청소 완료",
   "적중 시 표식과 공격속도를 쌓는다. 직접 처치하면 잃은 체력 일부를 회복한다."
  ]
 },
 "jan": {
  "active": [
   "니 스트라이크",
   "3초마다 최근접 적을 공격한다. 의지 5중첩을 소모하면 피해가 증가하고 1.5초간 행동불능을 건다."
  ],
  "passive": [
   "열혈의 의지",
   "평타에 추가 피해를 더하고 평타와 일반 니 스트라이크로 의지를 쌓는다."
  ]
 },
 "echion": {
  "active": [
   "독사의 칼날",
   "두 번째 평타마다 최후열 가로줄을 베고 주 대상에게 최대 체력 비례 피해를 준다. 개인 폭주 중에는 매 평타에 발동한다."
  ],
  "passive": [
   "개인 VF폭주",
   "칼날을 두 번 쓰면 2초간 공격속도가 50% 증가한다. 3초 회복 후 다시 VF를 모은다."
  ]
 },
 "karla": {
  "active": [
   "회수",
   "작살 3개를 회수해 각 작살이 꽂힌 적의 가로줄을 공격한다."
  ],
  "passive": [
   "작살 장전",
   "평타가 추가 피해를 주고 무작위 적에게 작살을 꽂는다."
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
   "5초간 공격력·공격속도가 증가하고 평타에 추가 피해를 더한다. 직접 처치하면 2초 연장되며 최대 9초 유지된다."
  ],
  "passive": [
   "캐치볼",
   "강화 상태가 아닐 때 평타로 캐치볼을 쌓는다. 3중첩이면 쉐도우 볼을 사용한다."
  ]
 },
 "leon": {
  "active": [
   "파도타기",
   "전투 시작과 이후 5초마다 인접 칸을 공격하고 현재 칸과 인접 칸에 6초간 물웅덩이를 남긴다."
  ],
  "passive": [
   "인간 어뢰",
   "자신의 웅덩이 위에서는 공속과 평타 피해가 증가한다. 웅덩이를 밟은 적은 공속이 감소한다."
  ]
 },
 "fiora": {
  "active": [
   "팡뜨",
   "평타가 적중할 때마다 최근접 적과 같은 가로줄을 찌른다."
  ],
  "passive": [
   "뚜셰",
   "팡뜨가 적중한 대상에게 표식을 남긴다. 4중첩인 적이 다시 맞으면 표식이 폭발한다."
  ]
 },
 "priya": {
  "active": [
   "개화의 선율",
   "평타 2회 또는 피격 10회마다 적의 칸에 꽃을 심는다. 같은 칸의 꽃을 터뜨리면 주변 적에게 피해를 주고 아군 전체를 회복한다."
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
 marcus:{active:['지각변동','10초마다 적 전체에 공격력 비례 피해 + 행동 불능 + [충격].'],passive:['전사의 투지','[충격] 대상 기본 공격 시 충격 제거 + 추가 피해 + 0.5초 행동 불능.']},
 ian:{active:['해방','사망 시 체력을 회복하며 부활. [저항] 제거 후 공격력 120% 상태가 되고 공격 속도 증가 + 흡혈 획득.'],passive:['사로잡힌 육신','전투 시작 시 [저항] 상태로 공격력이 20% 감소.']},
 yumin:{active:['풍류운산','전투 시작 즉시 적 전체에 스킬 피해. 1초 후 적 전체 0.5초 행동 불능.'],passive:['선풍','기본 공격으로 [바람] 중첩. 바람 대상은 매초 피해를 받고 최대 중첩 대상 공격 시 추가 피해.']},
 'debi-marlene':{active:['트윈즈 러시','[레드]/[블루] 5중첩 소모 + 공격력 비례 피해 후 데비/마를렌 모드 전환.'],passive:['블루&레드','모드 전환 후 다음 5회 기본 공격에 적 현재 체력 비례 추가 피해.']},
 garnet:{active:['처형식','전투 시작 시 적 하나를 사슬로 묶어 행동 불능·방어력 감소·최대 체력 비례 피해. 일정 체력 이하에서 처형.'],passive:['익숙한 아픔','받는 기본 공격 피해 감소.']},
 kenneth:{active:['업화','[억압된 분노] 5중첩을 소모해 공격력×성급 계수 보호막 획득. 보호막과 함께 5초간 강화.'],passive:['억압된 분노','가한 피해 일부 회복. 기본 공격마다 1중첩(최대 5).']},
 irem:{active:['냥냥 펀치','[방울] 대상 공격 시 방울 제거 + 큰 스킬 피해. [물고기] 보유 시 함께 제거하고 보호막 획득.'],passive:['고양이의 습성','전투 시작 후 공격 속도 증가. 3초마다 [물고기], 기본 공격으로 적에게 [방울] 부여.']},
 laura:{active:['황혼의 도둑','주기적으로 적 전체에 스킬 증폭 비례 피해 + 행동 불능.'],passive:['괴도','기본 공격 후 [괴도]. 다음 기본 공격의 공격 속도 +100% 및 스킬 증폭 비례 추가 피해.']},
 bianca:{active:['진조의 군림','주기적으로 스킬 증폭 비례 피해 + 대상 최대 체력 비례 피해.'],passive:['짧은 안식','체력 50% 이하에서 전투당 1회 피해를 크게 줄이고 체력을 회복.']},
 cathy:{active:['이머전시OP','[치명적 외상] 대상의 외상을 제거해 최대 체력·스킬 증폭 비례 고정 피해 + 아군 회복.'],passive:['외과 전문의','공격 속도 감소 대신 후방 적 우선 공격. 기본 공격 2회마다 [치명적 외상]을 부여하고 이머전시OP를 발동.']},
 abigail:{active:['바이너리 스핀','기본 공격 3회 후 적 전체에 스킬 증폭 비례 피해.'],passive:['티어링 블레이드','기본 공격 적중 시 대상 방어력 감소.']},
 leny:{active:['스프링! 트랩','[당근! 바주카] 효과가 2회 적용된 뒤 다음 기본 공격에 추가 피해 + 행동 불능.'],passive:['당근! 바주카','3초마다 아군 전체에 [골트베르]. 레니 2칸 이내 아군이 기본 공격하면 중첩을 소모해 추가 피해 + 체력 회복.']},
 hart:{active:['Peacemaker','사망 피해를 받을 때 전투당 1회 체력 1로 버티며 즉시 불사 상태가 됩니다. 동시에 모든 실험체를 3초간 불사로 만들고 종료 직전 일부 회복.'],passive:['Feedback','기본 공격마다 공격력 비례 추가 피해 2회. 추가 피해는 기본 공격 판정이 아님.']},
 isol:{active:['Mok제 폭탄','전투 시작 후 10초마다 모든 적에게 공격력에 스킬 계수를 곱한 피해를 입힙니다.'],passive:['유격전','전투 시작 시 공격력·공격 속도 증가.']},
 chloe:{active:['생명 공유','클로에 또는 니나가 체력 5% 이하일 때 한쪽만 발동. 발동자는 불사, 받는 기본/스킬 피해 70%를 상대에게 전이. 생명줄인 상대가 죽으면 발동자도 사망. 동시에 조건 충족 시 클로에 우선.'],passive:['살아 있는 마리오네트','전투 시작 시 자기 진영의 안전한 빈 칸에 [니나] 소환. 니나는 독립적으로 이동·공격·피격하며 실험체 시너지/트리거에는 포함되지 않음.']},
 sua:{active:['오딧세이','4초마다 현재 대상과 같은 행의 모든 적에게 스킬 피해 + 입힌 피해 비례 회복.'],passive:['마음의 양식','모든 기본 공격에 스킬 증폭 비례 추가 피해 + 체력 회복.']},
 johann:{active:['구원의 성역','2칸 이내 아군 체력 45% 이하에서 전투당 1회. 4초간 방어력 증가 + 매초 대상 최대 체력 10/12/15% + 요한 스킬 증폭 45/60/85% 회복.'],passive:['빛의 가호','행동 불능 면역. 요한과 2칸 이내 아군의 공격 속도·공격력·스킬 증폭 증가.']},
 nadine:{active:['늑대 맹습','[야성] 15중첩 시 다음 기본 공격 3회에 공격력 비례 추가 피해.'],passive:['야성','매초 [야성]이 증가(최대 15). 중첩에 따라 공격 속도만 증가.']},
 bernice:{active:['레그샷','기본 공격 3회 후 공격 대상과 같은 열의 모든 적에게 공격력 비례 피해 + 공격 속도 감소.'],passive:['산탄','기본 공격은 공격력 90% 피해. 동시에 같은 열의 다른 적들에게 공격력 50% 산탄 피해.']},
 rozzi:{active:['셈텍스탄 Mk-II','기본 공격 5회 후 적 최대 체력 비례 추가 피해.'],passive:['더블샷','기본 공격 행동 1회에 실제 기본 공격 2회 수행.']},
 aya:{active:['공포탄','적이 인접하면 전투당 1회 적 전체에 스킬 피해 + 행동 불능.'],passive:['고정 사격','기본 공격 3회 후 다음 5회 기본 공격의 공격 속도 +100% 및 스킬 증폭 비례 추가 피해.']},
 mirka:{active:['크래시 해머','[리펄스 게이지] 100 이상에서 모두 소모해 체력 비례 보호막. 현재 대상과 인접 적에게 체력 비례 피해 + 행동 불능.'],passive:['리펄스 게이지','매초 +1, 자신의 HP 1% 감소마다 +2, 기본 공격마다 +5.']},
 charlotte:{active:['기적 실현','8초마다 아군 전체가 1/1.5/2초간 무적.'],passive:['치유의 빛','기본 공격 3회 후 자신과 2칸 이내 실험체를 회복하고 공격력·스킬 증폭 강화. 샬럿이 생존하는 동안 아군 전체가 받는 피해 10/20/30% 감소.']},
 katja:{active:['조준 사격','기본 공격 2회마다 저격. 멀수록 피해 증가.'],passive:['잿빛 사신','조준 사격 후 다음 기본 공격 추가 피해.']},
 haze:{active:['웨폰 케이스','2초마다 40mm 유탄 / 산탄 포화 / 액셀러레이션 로켓 중 남은 무기를 무작위로 사용.'],passive:['웨폰 케이스','세 무기를 각각 한 번씩 사용하면 재장전.']},
 aiden:{active:['뇌격 / 전자포','기본 5초 쿨타임, 기본 공격마다 1초 감소. 뇌격 3회 시 과전하 돌입.'],passive:['과전하','3초간 사거리 3·치명타 100%. 과전하 도중 전자포 사용.']},
 elena:{active:['죽음의 무도','7초마다 적 전체 소량 피해 및 1초 빙결.'],passive:['겨울여왕의 영지','매초 적 전체 냉기 +20, 100중첩마다 0.5초 빙결.']},
 silvia:{active:['스피드건','2초마다 가장 체력이 낮은 아군 행을 회복하고 같은 행 적에게 피해.'],passive:['기동전','기본 공격 2회 후 다음 공격 추가 피해 및 0.5초 행동 불능.']},
 alex:{active:['정밀 폭격','전투 시작부터 5초마다 적 전체에 3초간 0.5초 간격 피해, 방어력 15% 감소.'],passive:['교란','8회 피격 시 적 전체 1초 도발·적응형 -50%.']},
 nina:{active:['생명 공유','니나가 체력 5% 이하에서 발동 가능. 니나가 발동하면 니나가 불사 상태가 되고 받는 기본/스킬 피해 70%를 클로에에게 전이. 클로에 사망 시 니나도 사망.'],passive:['마리오네트','클로에가 소환하는 독립 기물. 직접 이동·기본 공격·피격 가능. 실험체가 아니므로 시너지 카운트와 실험체 전용 트리거에서 제외.']}
};



// 전투 엔진의 실제 계수표를 그대로 읽어 상세 툴팁에 표시한다.
// 값이 바뀌면 combat-engine.js만 고쳐도 상세 수치가 같이 따라가도록 한 곳에서 관리한다.
const coefficientLabels={
 dog:['도그파이트 피해','ATK','ratio'],heal:['회복','최대 HP','ratio'],bluffDef:['허세 방어력','DEF','flat'],
 check:['체크메이트 기본 피해','AMP','ratio'],pawn:['폰 1중첩 추가','AMP','ratio'],promotion:['프로모션 추가 피해','AMP','ratio'],
 drunk:['만취 추가 피해','ATK','ratio'],ten:['취기 10중첩 추가 피해','ATK','ratio'],entry:['진입 피해','ATK','ratio'],
 head:['머리치기 피해','ATK','ratio'],button:['단추 추가 피해','ATK','ratio'],shot:['정사필중 피해','ATK','ratio'],kaeyumiMax:['카에유미 최대 공속','AS','percent'],
 bomb:['스킬 피해','주스탯','ratio'],boost:['부스트 대쉬 추가 피해','AMP','ratio'],persona:['페르소나 추가 피해','AMP','ratio'],revive:['부활 체력','최대 HP','ratio'],reviveAs:['부활 공격속도','AS','percent'],
 hot:['다혈질 능력치 증가','ATK/AMP/AS','percent'],guardChance:['가드 확률','확률','percent'],counter:['카운터 피해','AMP','ratio'],
 aoe:['만검귀종 광역 피해','ATK','ratio'],resolve:['결심응진 추가 피해','ATK','ratio'],quake:['지각변동 피해','ATK','ratio'],shock:['충격 추가 피해','ATK','ratio'],
 lifesteal:['회복 비율','가한 피해','percent'],start:['전투 시작 효과','주스탯','ratio'],windDot:['바람 지속 피해','AMP','ratio'],windExtra:['바람 추가 피해','AMP','ratio'],
 rush:['트윈즈 러시 피해','ATK','ratio'],currentHp:['모드 추가 피해','대상 현재 HP','percent'],chain:['처형식 피해','대상 최대 HP','percent'],basicReduce:['기본 공격 피해 감소','피해','percent'],execute:['처형 기준','대상 최대 HP','percent'],
 shield:['보호막','주스탯/최대 HP','ratio'],rage:['업화 강화','능력치','percent'],punch:['냥냥 펀치 피해','AMP','ratio'],fishShield:['물고기 보호막','AMP','ratio'],
 twilight:['황혼의 도둑 피해','AMP','ratio'],thief:['괴도 추가 피해','AMP','ratio'],dominion:['진조의 군림 피해','AMP','ratio'],maxHp:['최대 체력 비례 피해','대상 최대 HP','percent'],
 op:['이머전시OP 피해','AMP','ratio'],teamHeal:['아군 회복','최대 HP','percent'],spin:['바이너리 스핀 피해','AMP','ratio'],shred:['방어력 감소','DEF','percent'],
 trap:['스프링! 트랩 피해','AMP','ratio'],goldberg:['당근! 바주카 피해/회복','AMP','ratio'],peacemakerHeal:['Peacemaker 회복','최대 HP','percent'],feedback:['Feedback 추가 피해','ATK','ratio'],
 ninaHp:['니나 체력','클로에 HP','percent'],ninaAtk:['니나 공격력','클로에 ATK','percent'],ninaDef:['니나 방어력','클로에 DEF','percent'],ninaAs:['니나 공격속도','클로에 AS','percent'],
 odyssey:['오딧세이 피해','AMP','ratio'],mind:['마음의 양식 추가 피해','AMP','ratio'],sanctuaryDef:['구원의 성역 방어력','DEF','flat'],sanctuaryHp:['성역 틱 회복','대상 최대 HP','percent'],sanctuaryAmp:['성역 틱 추가 회복','요한 AMP','ratio'],aura:['빛의 가호 증가','ATK/AMP/AS','percent'],
 wild:['야성 1중첩 공속','AS','percent'],wolf:['늑대 맹습 추가 피해','ATK','ratio'],pellet:['산탄 주 대상 피해','ATK','ratio'],scatter:['산탄 주변 피해','ATK','ratio'],leg:['레그샷 피해','ATK','ratio'],
 semtex:['셈텍스탄 피해','대상 최대 HP','percent'],double:['더블샷 1타 피해','ATK','ratio'],fear:['공포탄 피해','AMP','ratio'],fixed:['고정 사격 추가 피해','AMP','ratio'],crash:['크래시 해머 피해','최대 HP','percent'],
 shot:['조준 사격 ATK 피해','ATK','ratio'],reaper:['잿빛 사신 추가 피해','ATK','ratio'],grenade:['유탄 피해','AMP','ratio'],shotgun:['산탄 포화 피해','AMP','ratio'],rocket:['로켓 피해','AMP','ratio'],rocketHp:['로켓 최대 HP 피해','적 최대 HP','percent'],thunder:['뇌격 피해','ATK','ratio'],cannon:['전자포 피해','ATK','ratio'],cannonHp:['전자포 최대 HP 피해','적 최대 HP','percent'],danceAmp:['죽음의 무도 피해','AMP','ratio'],danceHp:['죽음의 무도 HP 피해','자신 최대 HP','percent'],speedHeal:['스피드건 회복','AMP','ratio'],speedDamage:['스피드건 피해','AMP','ratio'],maneuver:['기동전 추가 피해','AMP','ratio'],bombard:['정밀 폭격 타격당 피해','ATK','ratio'],
 buff:['치유의 빛 공격 버프','ATK/AMP','percent']
};
const coefficientLabelOverrides={
 'charlotte.heal':['치유의 빛 회복','AMP','ratio'],'kenneth.shield':['업화 보호막','ATK','ratio'],'irem.fishShield':['물고기 보호막','AMP','ratio'],'mirka.shield':['크래시 해머 보호막','최대 HP','percent'],
 'isol.start':['유격전 ATK/AS 증가','ATK/AS','percent'],'yumin.start':['풍류운산 피해','AMP','ratio'],'justina.bomb':['섬멸 포격 피해','AMP','ratio'],'isol.bomb':['Mok제 폭탄 피해','ATK','ratio'],
 'chloe.ninaAs':['니나 공격속도','클로에 AS','percent'],'sua.heal':['마음의 양식 회복','최대 HP','percent'],'hyunwoo.heal':['도그파이트 회복','최대 HP','percent']
};
const characterDetailExtras={
 hyunwoo:['도그파이트: 기본 공격 3회 후 다음 공격에서 발동','허세 지속시간: 2초'],adela:['체크메이트: 10초 주기 · 0.5초 집중','폰 최대 3중첩'],dailin:['취기: 기본 공격당 +5 · 100에서 만취','만취 지속시간: 3초 · 공격속도 +100%'],yuki:['머리치기: 기본 공격 5회 후','단추: 전투 시작 2개 · 0.5초 집중 후 복구'],rio:['정사필중: 8초 주기 · 0.5초 집중','인접 적 피해: 주 대상의 50%'],justina:['섬멸 포격: 기본 공격 2회 후'],jenny:['페르소나: 기본 공격 2회 후 다음 타격','죽음의 연기 무적: 1.5초'],nicky:['다혈질: HP 50% 이하','가드 피해 경감: 80%'],shurin:['결심응진: 기본 공격 3회마다','만검귀종 후 강화 지속: 3초'],marcus:['지각변동: 10초 주기','충격 행동 불능: 0.5초'],ian:['해방: 사망 시 1회','해방 전 공격력: -20% · 해방 후 공격력: 120%'],yumin:['풍류운산: 전투 시작 즉시','행동 불능: 1초 후 0.5초'],
 'debi-marlene':['트윈즈 러시: 전투 시작 즉시 + 모드 5중첩 소모','모드 전환 후 강화 기본 공격: 5회'],garnet:['처형식: 전투 시작 1회','행동 불능: 1초 · 방어력 감소 10%'],kenneth:['억압된 분노: 기본 공격당 +1, 최대 5','업화 강화 지속: 5초'],irem:['물고기: 3초마다 획득','방울 대상 공격 시 냥냥 펀치'],laura:['황혼의 도둑: 10초 주기','행동 불능: 1초'],bianca:['진조의 군림: 8초 주기'],cathy:['외과 전문의: 기본 공격 2회마다 외상+OP','OP 피해: 고정 피해'],abigail:['바이너리 스핀: 기본 공격 3회 후'],leny:['골트베르: 3초마다 아군 전체 부여','효과 소비: 레니 2칸 이내 아군 기본 공격','2회 적용 후 다음 레니 기본 공격에 트랩 · CC 0.5초'],hart:['Peacemaker: 사망 피해 시 체력 1 · 전투당 1회','하트 포함 전체 실험체 불사: 3초 · 종료 직전 전체 회복'],isol:['Mok제 폭탄: 10초 주기'],chloe:['생명 공유 기준: HP 5% 이하','피해 전이: 기본/스킬 피해 70%'],sua:['오딧세이: 4초 주기'],johann:['구원의 성역: 2칸 이내 아군 HP 45% 이하 · 전투당 1회','지속: 4초 · 1초마다 회복','요한: 행동 불능 면역'],nadine:['야성: 매초 +2 · 최대 15','15중첩에서 늑대 맹습 · 다음 기본 공격 3회','야성은 공격속도만 증가'],bernice:['레그샷: 기본 공격 3회마다','공격속도 감소: 30% · 3초'],rozzi:['더블샷: 공격 행동당 실제 기본 공격 2회','셈텍스탄: 실제 기본 공격 10회마다'],aya:['공포탄: 인접 적 존재 시 전투당 1회 · CC 0.5초','고정 사격: 기본 공격 3회 후 다음 5회 · AS +100%'],mirka:['리펄스: 초당 +1 · HP 1% 손실당 +2 · 기본 공격당 +5','100 이상에서 크래시 해머 · CC 1초'],charlotte:['치유의 빛: 기본 공격 3회마다 · 자신 포함 2칸 이내','공격 버프 지속: 3초','기적 실현: 8초마다 아군 전체 1/1.5/2초 무적','치유의 노래: 치유의 빛 발동 시 아군 전체 AMP 70% 회복']
};
function fmtCoeff(v,type){if(type==='flat')return fmtStat(v,1);return `${fmtStat(v*100,1)}%`}
const contentDetail={
 "shoichi": {
  "passive": [
   "부당거래",
   "10초마다 현재 최후열 적 1명에게 AMP 35/45/55% 피해, 단검 표식 1개. 전투 시작 후 10초부터 카운트. 평타 적중마다 남은 시간 3초 감소. 최소 발동 간격 2초. 기존 표식이 있으면 새 표식을 만들지 않는다."
  ],
  "active": [
   "비약",
   "표식 생성 즉시 소모하고 대상의 가로줄 적 각각에게 AMP 55/70/85% 피해. P의 첫 타격으로 표적이 사망했다면 해당 위치 가로줄은 그대로 처리. 한 P당 1회, 추가 피해로 P 쿨다운 감소 금지."
  ]
 },
 "daniel": {
  "passive": [
   "영감",
   "전투 시작 즉시 최후열 표식, 사망 때 즉시 재지정. 캐시와 동일한 후열 우선 기본 공격/이동 로직."
  ],
  "active": [
   "그림자 가위",
   "평타 3회마다 가장 가까운 적 기준 세로줄 적 각각 ATK 65/80/100% 피해. 표식 대상이 해당 세로줄에 없으면 가위의 주 대상에 입힌 실제 HP 피해의 35/40/45%만큼 추가 일반 피해(이미 방어 적용된 값이므로 재감산 없이 전달, 표식 대상 피해감소는 적용). 여러 적 피해 합산 공유 금지, 동일 대상 중복 금지. 공유 피해가 스킬 발동을 만들지 않는다."
  ]
 },
 "tazia": {
  "passive": [
   "아르띠지아나토",
   "평타 AMP 12/16/20% 추가 피해. 평타마다 실제 빈 칸 중 무작위 1칸에 파편 생성. 소유자별 칸당 1개, 최대 8개, 10초 지속, 사망 시 제거. 빈 칸 없으면 생성 생략."
  ],
  "active": [
   "스틸레토",
   "2초마다 최근접 적 1명 AMP 50/65/80% 피해. 대상 인접 4칸의 파편 제거 후 총 AMP 20/25/30% × 제거 수 추가 피해 1회. 3개 이상이면 2초 행동불능 유지. 제거 최대 4개(직접 피해 최대 AMP 130/165/200%)."
  ]
 },
 "eva": {
  "passive": [
   "텔레키네시스",
   "전투 시작 VF 0, 아군 실험체(자신 포함) 실제 평타 적중당 +4, 독립 액티브 시전당 +8. 최대 100, VF 1당 받는 피해 −0.3%(최대 30%). 다단·추가 타격 중복 적립 금지."
  ],
  "active": [
   "VF 방출",
   "VF 100 도달 시 전량 소모, 2초간 12회. 고정 가로줄 안 각각 AMP 8/10/12%/틱(총 96/120/144%). 방출 중 VF 0 유지, 재적립 불가, 행동불능 면역, 기본 공격 및 이동 정지. 사망 시 종료. 범위에 들어와 있는 적에게만 각 틱 피해. 게이지 소모 때문에 방출 중 VF 피해 감소 없음."
  ]
 },
 "emma": {
  "active": [
   "Change★",
   "시작 시 즉시, 본인 적 처치 또는 아군 실험체 사망 시 적 전원 AMP 35/45/60% 피해 + 변이 2초. 내부 재사용 대기시간 5초(초기 발동 포함). 쿨 중 사건은 추가 발동하지 않으며, 동시 사망은 1회로 합친다. 변이는 행동불능 정본을 사용, 지속시간 누적 금지."
  ],
  "passive": [
   "CheerUP♥",
   "2초마다 강화 평타 1회 충전, 최대 1회 보유. 강화 평타 AMP 35/45/60% 추가 피해 및 AMP 45/60/80% 보호막 3초(재부여 시 갱신, 미중첩). · 사관후보생 [변이 증폭]: 변이 상태인 적에게 사관후보생 실험체가 가하는 피해 +8%/+15%. 다수 엠마 효과는 중첩하지 않으며, 이미 변이 중인 대상에만 적용. (3) 아군 사관후보생이 변이 적을 직접 처치 시 엠마 Change★의 남은 쿨다운 1초 감소. 시전 이후 쿨다운 주기당 1회, 실제 최소 시전 간격 4초, 초기 시전 및 기존 사건 발동 제약 유지(쿨다운 감소 자체는 시전을 유발하지 않음)."
  ]
 },
 "eleven": {
  "active": [
   "다 덤벼보라구!",
   "생존 상태로 HP 50% 이하 최초 도달 시 7초, 1초마다 총 7회. 자신 HP 회복 = 자신의 최대 HP 3/3.5/4% + AMP 12/16/20%. 인접 적 각각 일반 피해 = 자신의 최대 HP 0.8/1/1.2% + AMP 15/20/25%. 첫 틱은 발동 후 1초."
  ],
  "passive": [
   "힘내자고!",
   "평타마다 가장 HP 비율 낮은 생존 아군(자신 포함) 1명 회복 = 자신의 최대 HP 0.35/0.45/0.55% + AMP 5/7/9%. 동률 ID. 지속 회복과 평타 회복 독립. · 사관후보생 [회복 전이]: 액티브 자가 회복의 실제 유효 회복량 중 25%/50%를 가장 낮은 HP 비율의 다른 생존 아군에게 추가 회복. (3) 액티브 지속 중 받는 피해 10% 감소(다른 DR과 곱). 복제 회복은 자신 회복량에서 차감하지 않고 재전이 금지. 다른 생존 아군 없으면 생략."
  ]
 },
 "luke": {
  "passive": [
   "청소 완료",
   "본인이 적 실험체 처치 시 잃은 HP 12/16/20% 회복. 평타 또는 독립 액티브 행동마다 적당 표식 최대 3, AS +5% 중첩 최대 8(총 +40%), 5초 내 신규 적중 시 전체 중첩 지속 갱신. 표식은 전투 종료/대상 사망까지. · 사관후보생 [표식 확산]: 본인이 적 실험체 처치 시 남은 적 전원에게 청소 완료 표식 1/2개 부여(기존 최대 3 유지). (3) 자신의 AS 스택 2개 추가(총 상한 8, 지속시간 기존 규칙). 처치당 1회; 표식 확산 자체는 피해/스킬/AS 스택 발동 금지."
  ],
  "active": [
   "애프터 서비스",
   "이미 표식이 있는 적을 평타 적중하면 해당 평타 전 표식 수×ATK 10/13/16% 추가 피해(3중첩 최대 30/39/48%). 소모 없음. 평타 이후 표식 부여. 자신의 추가타는 새 표식·AS 스택·재발동을 만들지 않는다."
  ]
 },
 "jan": {
  "passive": [
   "열혈의 의지",
   "평타 AMP 10/13/17% 추가 피해, 실제 평타/액티브 독립 행동당 의지 +1, 최대 5. · 사관후보생 [중첩 보존]: 강화 니 스트라이크 시전 직후 열혈의 의지 1/2중첩 획득. (3) 이후 2회 실제 평타에 각각 AMP 15% 추가 일반 피해. 재발동 시 횟수 갱신(최대 2), 다단/추가 피해로 소비 및 중첩 획득 금지."
  ],
  "active": [
   "니 스트라이크",
   "3초마다 최근접 적 AMP 85/105/130% 피해. 의지 5중첩이면 전량 소모하고 AMP 145/180/220% 피해 및 행동불능 1.5초. 강화 발동 자체는 의지 재적립 없음. 미강화 발동은 1중첩."
  ]
 },
 "echion": {
  "active": [
   "독사의 칼날",
   "평타 2회마다 현재 최후열 기준 가로줄 적 각각 ATK 45/55/70%, 주 대상 추가 대상 최대 HP 1.5/2/2.5% 일반 피해. 개인 VF폭주 동안 평타 1회마다 같은 스킬."
  ],
  "passive": [
   "개인 VF폭주",
   "비폭주 중 스킬 사용당 +50 VF, 100 도달하면 2초 폭주(AS +50%), 후속 3초 회복. 발동 시작 5초 후 VF 0 및 재충전 허용. 폭주·회복 중 VF 적립 불가; 회복 중 스킬은 다시 2평타 조건. 기존 평타 카운터는 폭주 진입/종료 시 초기화."
  ]
 },
 "karla": {
  "passive": [
   "작살 장전",
   "평타 AMP 12/16/20% 추가 피해, 살아 있는 무작위 적 1명에게 작살 생성(소유자별 최대 3, 같은 적 중첩 가능). 표식은 대상 사망 시 제거."
  ],
  "active": [
   "회수",
   "총 3개 도달 즉시 모두 제거하고 작살당 해당 대상 가로줄 전원 AMP 28/35/45% 피해. 3개가 같은 줄이면 최대 AMP 84/105/135%. 표식은 평타마다 최대 1개, 1회 시전에서 아이템/인퓨전 시전 훅 1회."
  ]
 },
 "piolo": {
  "active": [
   "쌍절난격",
   "2초마다 최근접 적 같은 세로줄의 적 각각 AMP 50/65/80% 피해."
  ],
  "passive": [
   "튕겨내기",
   "적이 자신과 상하좌우 인접하지 않은 경우 받는 피해 14/20/27% 감소. 기존 CC·피해감소와 곱연산. 자기 피해/환경 피해 적용 안 함."
  ]
 },
 "william": {
  "passive": [
   "캐치볼",
   "비강화 상태 평타당 1중첩, 최대 3."
  ],
  "active": [
   "쉐도우 볼",
   "3중첩 소모 후 5초간 ATK 10/15/20%, AS 12/18/24% 증가, 평타마다 ATK 12/16/20% 추가 피해(강화 후 현재 ATK 기준). 자신 처치당 +2초 연장, 1회 발동 총 9초 상한. 지속 중 충전 불가, 종료 시 0중첩부터."
  ]
 },
 "leon": {
  "active": [
   "파도타기",
   "시작 즉시 및 5초마다 자신 상하좌우 인접 칸 적 각각 AMP 60/75/95% 피해. 인접 칸에 물웅덩이 생성(자신의 현재 칸도 물웅덩이만 생성, 피해 없음). 6초 지속, 중첩/중복 생성 시 지속 갱신."
  ],
  "passive": [
   "인간 어뢰",
   "자신의 웅덩이 위에서는 평타 AMP 15/20/25% 추가 피해 및 AS 12/16/20% 증가. 웅덩이에 있는 적 AS 12/16/20% 감소. 여러 레온의 웅덩이가 겹치면 최고 수치만 적용. 칸에서 나가면 해제, 사망 시 본인 웅덩이 제거."
  ]
 },
 "fiora": {
  "active": [
   "팡뜨",
   "실제 평타 적중마다 최근접 적 가로줄 적 각각 AMP 22/28/35% 피해. 평타당 1회 시전. 발동 수치 자체는 보존하되, 요명월 등 아이템의 별도 시전 효과는 동일 소유자당 최소 1초 간격."
  ],
  "passive": [
   "뚜셰",
   "자기의 팡뜨로 피해를 준 적마다 표식 +1. 4중첩 대상이 이후 팡뜨에 맞으면 표식 전량 소모, AMP 65/80/100% 추가 피해. 폭발은 표식 재부여 금지(5번째 팡뜨에 폭발). 표식은 대상 사망/전투 종료까지."
  ]
 },
 "priya": {
  "active": [
   "개화의 선율",
   "평타 2회 또는 적에게 독립 공격 행동 10회 피격 시(동시에 만족하면 1회, 두 카운터 모두 초기화), 최근접 적 AMP 25/32/40% 피해. 해당 적 칸에 꽃 생성. 자기 꽃이 이미 있으면 제거하고 해당 칸 및 상하좌우 적 각각 AMP 45/55/70% 추가 피해, 생존 아군 전체 AMP 22/30/40% 회복. 꽃 10초, 칸당 소유자별 1개, 최대 4개, 사망 시 제거. 발동 최저 간격 1초."
  ],
  "passive": [
   "자연의 응답",
   "전용 머리 장비 천상의 메아리(해제/합성/다른 실험체 이전/판매 불가, 프리야 판매 시 소멸, 장비칸 1개 점유). AMP +10 + 숙련도×2.5: Lv1 12.5 / Lv10 35 / Lv15 47.5 / Lv20 60. 성급 배율 별도 적용 없음. 프리야 외 장비 판매/교체 경제에 영향 없음."
  ]
 }
};
function coefficientDetailHtml(id,star){
 if(contentDetail[id])return '<div class="skill-detail-panel">'+Object.values(contentDetail[id]).map(([title,detail])=>'<p><b>'+esc(title)+'</b> '+esc(detail.replace(/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)/g,(_,a,b,c)=>[a,b,c][Math.min(3,star)-1]||a))+'</p>').join('')+'</div>';
 const table=combatCoefficients[id]||{},rows=[];
 for(const [key,vals] of Object.entries(table)){
  const meta=coefficientLabelOverrides[`${id}.${key}`]||coefficientLabels[key]||[key,'','ratio'];
  const arr=Array.isArray(vals)?vals:[vals,vals,vals];
  rows.push(`<div class="skill-coeff-row"><b>${esc(m909DisplayStat(meta[0]))}</b><span>${meta[1]?esc(m909DisplayStat(meta[1]))+' · ':''}${arr.map((v,i)=>`<em class="${i===star-1?'current-star':''}">★${i+1} ${fmtCoeff(v,meta[2])}</em>`).join(' / ')}</span></div>`);
 }
 const extras=characterDetailExtras[id]||[];
 return `<div class="skill-detail-panel">${rows.join('')}${extras.map(x=>`<div class="skill-detail-extra">${esc(m909DisplayStat(x))}</div>`).join('')}</div>`;
}
function ensureSkillDetailStyle(){if(document.querySelector('#skillDetailStyle'))return;const st=document.createElement('style');st.id='skillDetailStyle';st.textContent=`
 .inspect-detail-toggle{margin:.45rem 0 0;padding:.28rem .65rem;border:1px solid rgba(255,255,255,.22);border-radius:6px;background:rgba(255,255,255,.06);color:inherit;cursor:pointer;font:inherit;font-size:calc(.78rem + 2pt)}.inspect-detail-toggle:hover{background:rgba(255,255,255,.12)}
 .skill-detail-panel{grid-column:1/-1;margin-top:.45rem;padding:.65rem .75rem;border:1px solid rgba(255,255,255,.12);border-radius:8px;background:rgba(0,0,0,.18);font-size:calc(.76rem + 2pt)}.skill-coeff-row{display:flex;justify-content:space-between;gap:1rem;padding:.22rem 0}.skill-coeff-row span{text-align:right;opacity:.88}.skill-coeff-row em{font-style:normal;white-space:nowrap}.skill-coeff-row .current-star{font-weight:800;text-decoration:underline}.skill-detail-extra{padding:.14rem 0;opacity:.78}
 `;document.head.appendChild(st)}

function ensureInspector(){
 ensureSkillDetailStyle();
 if(document.querySelector('#unitInspector'))return;
 const host=document.querySelector('.arena-card')||document.querySelector('main')||document.body;
 const el=document.createElement('section');el.id='unitInspector';el.className='unit-inspector empty';
 el.innerHTML='<div class="inspect-id"><b>실험체 정보</b><small>전장의 실험체에 커서를 올려 주십시오.</small></div>';
 const boardShell=document.querySelector('.board-shell');
 if(boardShell&&boardShell.parentElement===host) boardShell.insertAdjacentElement('afterend',el); else host.appendChild(el);
}
function fmtStat(v,d=0){return Number.isFinite(+v)?(+v).toLocaleString('ko-KR',{maximumFractionDigits:d}):'-'}
function showInspector(u,rOverride=null,starOverride=null){
 ensureInspector();const el=document.querySelector('#unitInspector');
 const r=rOverride||byId[u?.characterId]||{id:u?.characterId||'nina',name:u?.name||'니나',cost:'소환',role:u?.role||'소환수',affiliations:[],baseStats:{}};
 const info=skillInfo[r.id]||skillInfo[u?.characterId]||{active:['-','효과 정보 없음'],passive:['-','효과 정보 없음']};
 const bs=u?{hp:u.maxHp,atk:u.atk,amp:u.amp,def:u.def,as:u.as,range:u.range}:r.baseStats||{};
 const dname=displayName(r),sname=skinName(r);
 const star=starOverride||u?.star||1,cost=r.id==='nina'?'소환수':`${r.cost} COST`;
 el.classList.remove('empty');
 el.innerHTML=`<div class="inspect-id"><span class="inspect-kicker">${esc(cost)} · ${esc(r.role||u?.role||'')}</span><b>${esc(dname)} <em>${m904StarBadge(star)}</em></b><small>스킨 · ${esc(sname)} · ${esc((r.affiliations||[]).join(' / ')||'소속 없음')}</small></div>
 <div class="inspect-skills"><article><span>액티브</span><b>${esc(info.active[0])}</b><p>${esc(m910Effect(info.active[1]))}</p></article><article><span>패시브</span><b>${esc(info.passive[0])}</b><p>${esc(m910Effect(info.passive[1]))}</p></article>${r.id!=='nina'?`<button type="button" class="inspect-detail-toggle" data-detail-id="${esc(r.id)}">${expandedSkillDetails.has(r.id)?'상세 닫기':'상세'}</button>${expandedSkillDetails.has(r.id)?coefficientDetailHtml(r.id,star):''}`:''}</div>
 <div class="inspect-stats"><span><i>체력</i><b>${fmtStat(bs.hp)}</b></span><span><i>공격력</i><b>${fmtStat(bs.atk,1)}</b></span><span><i>스킬 증폭</i><b>${fmtStat(bs.amp,1)}</b></span><span><i>방어력</i><b>${fmtStat(bs.def,1)}</b></span><span><i>공격 속도</i><b>${fmtStat(bs.as,2)}</b></span><span><i>사거리</i><b>${fmtStat(bs.range)}</b></span></div>`;
}


document.addEventListener('click',e=>{const btn=e.target.closest?.('.inspect-detail-toggle');if(!btn)return;e.preventDefault();e.stopPropagation();const id=btn.dataset.detailId;if(expandedSkillDetails.has(id))expandedSkillDetails.delete(id);else expandedSkillDetails.add(id);const u=units.find(x=>x.characterId===id)||null;const r=byId[id];if(r)showInspector(u,r)});

function esc(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function config(seed=24004){const teamB=appMode==='game'?teams.B.filter(e=>byId[e.characterId]):teams.B;return {sniperPools:{A:window.LIVEMultiplayer?.getRoom?.()?.players?.find(p=>p.id===window.LIVEMultiplayer?.getPlayerId?.())?.sniperPool,B:window.LIVEMultiplayer?.getRoom?.()?.players?.find(p=>p.slot===window.LIVEMultiplayer?.getRoom?.()?.game?.opponentSlot)?.scout?.sniperPool},teamA:teams.A.map(e=>({...e,items:[...(gameState.owned.find(o=>o.uid===e.ownedId)?.equipment||[])]})),teamB,teamMasteryA:gameState.teamMastery,teamMasteryB:window.LIVEMultiplayer?.getRoom()?.players?.find(p=>p.slot===window.LIVEMultiplayer?.getRoom()?.game?.opponentSlot)?.teamMastery,masteryA:gameState.masteryLevel,masteryB:window.LIVEMultiplayer?.getRoom()?.players?.find(p=>p.slot===window.LIVEMultiplayer?.getRoom()?.game?.opponentSlot)?.mastery||1,seed,moveInterval:0.5,infusions:{A:window.LIVEMultiplayer?.getRoom()?.players?.find(p=>p.id===window.LIVEMultiplayer?.getPlayerId?.())?.infusionIds||[],B:window.LIVEMultiplayer?.getRoom()?.players?.find(p=>p.slot===window.LIVEMultiplayer?.getRoom()?.game?.opponentSlot)?.infusionIds||[]},  augmentsA:(window.LIVEMultiplayer?.getRoom?.()?.players?.find(p=>p.id===window.LIVEMultiplayer.getPlayerId())?.augments||[]).map(c=>c.id),
  augmentsB:(window.LIVEMultiplayer?.getRoom?.()?.players?.find(p=>p.slot===window.LIVEMultiplayer?.getRoom?.()?.game?.opponentSlot)?.scout?.augments||[]).map(c=>c.id),
  reservesA:(window.LIVEMultiplayer?.getRoom?.()?.players?.find(p=>p.id===window.LIVEMultiplayer.getPlayerId())?.assets?.owned||[]).filter(o=>o.location==='bench').map(o=>({characterId:o.characterId,star:o.star,items:[...(o.items||[])]})),
  reservesB:(window.LIVEMultiplayer?.getRoom?.()?.players?.find(p=>p.slot===window.LIVEMultiplayer?.getRoom?.()?.game?.opponentSlot)?.scout?.bench||[]).map(o=>({...o})),
  round:roundState.round,
  purpleCredits:{A:gameState.credits||0,B:(window.LIVEMultiplayer?.getRoom?.()?.players?.find(p=>p.slot===window.LIVEMultiplayer?.getRoom?.()?.game?.opponentSlot)?.scout?.credits)||0},
  purpleSpent:{A:window.LIVEMultiplayer?.getRoom?.()?.game?.purpleSpent?.[window.LIVEMultiplayer?.getRoom?.()?.players?.find(p=>p.id===window.LIVEMultiplayer.getPlayerId())?.slot]||0,B:window.LIVEMultiplayer?.getRoom?.()?.game?.purpleSpent?.[window.LIVEMultiplayer?.getRoom?.()?.game?.opponentSlot]||0},
  purpleLosingStreak:{A:window.LIVEMultiplayer?.getRoom?.()?.players?.find(p=>p.id===window.LIVEMultiplayer.getPlayerId())?.purpleLosses||0,B:window.LIVEMultiplayer?.getRoom?.()?.players?.find(p=>p.slot===window.LIVEMultiplayer?.getRoom?.()?.game?.opponentSlot)?.scout?.purpleLosses||0},
  purpleChoices:{A:window.LIVEMultiplayer?.getRoom?.()?.players?.find(p=>p.id===window.LIVEMultiplayer.getPlayerId())?.purpleChoice||{},B:window.LIVEMultiplayer?.getRoom?.()?.players?.find(p=>p.slot===window.LIVEMultiplayer?.getRoom?.()?.game?.opponentSlot)?.scout?.purpleChoice||{}},persistent:{A:{exploration:window.LIVEMultiplayer?.getRoom()?.players?.find(p=>p.id===window.LIVEMultiplayer?.getPlayerId?.())?.progress?.exploration||gameState.exploration,blueHunts:window.LIVEMultiplayer?.getRoom()?.players?.find(p=>p.id===window.LIVEMultiplayer?.getPlayerId?.())?.progress?.blueHunts||0,blueErebosSales:window.LIVEMultiplayer?.getRoom()?.players?.find(p=>p.id===window.LIVEMultiplayer?.getPlayerId?.())?.progress?.blueErebosSales||0,auctionBuffs:gameState.auctionBuffs||{},bossBuffs:gameState.bossBuffs||{}},B:{exploration:window.LIVEMultiplayer?.getRoom()?.players?.find(p=>p.slot===window.LIVEMultiplayer?.getRoom()?.game?.opponentSlot)?.progress?.exploration||window.LIVEOpponentExploration||{stacks:0,visited:[]},blueHunts:window.LIVEMultiplayer?.getRoom()?.players?.find(p=>p.slot===window.LIVEMultiplayer?.getRoom()?.game?.opponentSlot)?.progress?.blueHunts||0,blueErebosSales:window.LIVEMultiplayer?.getRoom()?.players?.find(p=>p.slot===window.LIVEMultiplayer?.getRoom()?.game?.opponentSlot)?.progress?.blueErebosSales||0,auctionBuffs:window.LIVEOpponentAuctionBuffs||{},bossBuffs:window.LIVEOpponentBossBuffs||{}}},boss:(window.LIVEMultiplayer?.getRoom()?.game?.kind==='boss'&&window.LIVEMultiplayer?.getRoom()?.game?.boss)?{id:window.LIVEMultiplayer.getRoom().game.boss.id,stats:{hp:window.LIVEMultiplayer.getRoom().game.boss.info.health,atk:window.LIVEMultiplayer.getRoom().game.boss.info.attack,def:window.LIVEMultiplayer.getRoom().game.boss.info.defense},interval:window.LIVEMultiplayer.getRoom().game.boss.info.interval}:null,arenaRegion:appMode==='game'&&window.LIVEMultiplayer?.getRoom()?.game?.kind==='boss'?'lab':appMode==='game'&&![1,3,10].includes(roundState.round)?(window.LIVEMultiplayer?.getRoom()?.game?.region||ERCombat.pickArenaRegion(window.LIVEMultiplayer?.getRoom()?.code||'local',roundState.round)):undefined}}
function showError(e){$("#status").textContent=e.message}
function statusLabel(r){return r.implemented?"스킬 구현 완료":"스킬 개발 예정"}
function unique(field){return [...new Set(roster.flatMap(r=>field==="aff"?r.affiliations:[r[field]]))]}

function roundDamage(round){const table={2:8,4:11,6:11,8:14,12:17,14:20,16:23};return table[round]??Math.min(35,23+Math.max(0,Math.floor((round-16)/2))*3)}
function clearRoundTimer(){if(roundTimer!==null){clearInterval(roundTimer);roundTimer=null}}
function shopCostOdds(){return LIVETeamMastery.ODDS}
function ownedCopies(characterId){return gameState.owned.filter(o=>o.characterId===characterId).reduce((sum,o)=>sum+Math.pow(3,Math.max(0,o.star-1)),0)}
function poolCapacity(characterId){const r=byId[characterId];return r?UNIT_POOL_BY_COST[r.cost]||0:0}
function poolRemaining(characterId,pendingShop=[]){return Math.max(0,poolCapacity(characterId)-ownedCopies(characterId)-pendingShop.filter(id=>id===characterId).length)}
function weightedPoolPick(cost,pendingShop=[]){
 const candidates=playableRoster().filter(r=>r.cost===cost).map(r=>({r,left:poolRemaining(r.id,pendingShop)})).filter(x=>x.left>0);
 const total=candidates.reduce((sum,x)=>sum+x.left,0);if(!total)return null;
 let roll=Math.random()*total;for(const x of candidates){roll-=x.left;if(roll<0)return x.r}return candidates[candidates.length-1].r;
}
function randomPlayable(pendingShop=[]){
 const odds=shopCostOdds(),availableCosts=[1,2,3].filter(c=>(odds[c]||0)>0&&playableRoster().some(r=>r.cost===c&&poolRemaining(r.id,pendingShop)>0));
 if(!availableCosts.length)return null;
 const totalOdds=availableCosts.reduce((sum,c)=>sum+(odds[c]||0),0);let roll=Math.random()*totalOdds,cost=availableCosts[0];
 for(const c of availableCosts){roll-=odds[c]||0;if(roll<0){cost=c;break}}
 return weightedPoolPick(cost,pendingShop);
}
function rollShop(){
 const next=[];gameState.shop=[]; // 기존 상점은 먼저 풀에 반환한 뒤 새 상점을 뽑습니다.
 for(let i=0;i<GAME_TEMP.shopSize;i++){const pick=randomPlayable(next);next.push(pick?.id||null)}
 gameState.shop=next;
}
function shopOddsLabel(){const o=shopCostOdds();return `상점 확률 · 1코 ${o[1]}% · 2코 ${o[2]}% · 3코 ${o[3]}%`}
function firstFreeCell(){for(const x of [2,1,0])for(const y of [1,0,2])if(!teams.A.some(e=>e.x===x&&e.y===y))return{x,y};return null}
function syncOwnedBoard(){for(const o of gameState.owned){const e=teams.A.find(e=>e.ownedId===o.uid);o.location=e?'board':'bench'}renderGameEconomy()}
// 합성은 배치 우선, 전열부터/상단부터, 다음은 벤치 좌측 순서.
const mergePriority=o=>{const entry=teams.A.find(e=>e.ownedId===o.uid);return entry?(2-entry.x)*10+entry.y:100+gameState.owned.filter(v=>v.location==='bench').indexOf(o)};
function mergeOwnedUnits(){
 const merged=[];
 for(let guard=0;guard<20;guard++){
  let trio=null;
  for(const star of [2,1]){
   const groups=new Map();for(const o of gameState.owned.filter(o=>o.star===star)){const k=o.characterId+'|'+star;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(o)}
   trio=[...groups.values()].find(a=>a.length>=3&&a.sort((a,b)=>mergePriority(a)-mergePriority(b)).slice(0,3).reduce((n,o)=>n+(o.equipment?.length||0),0)<=INVENTORY_LIMIT-gameState.items.length);
   if(trio)break;
  }
  if(!trio)break;
  trio=trio.slice(0,3);const survivor=trio[0],returnItems=trio.flatMap(o=>o.equipment||[]);
  gameState.items.push(...returnItems);
  survivor.equipment=[];
  for(const o of trio.slice(1)){const bi=teams.A.findIndex(e=>e.ownedId===o.uid);if(bi>=0)teams.A.splice(bi,1);gameState.owned.splice(gameState.owned.indexOf(o),1)}
  survivor.star++;
  const entry=teams.A.find(e=>e.ownedId===survivor.uid);if(entry)entry.star=survivor.star;
  merged.push(`${displayName(byId[survivor.characterId])} ${'★'.repeat(survivor.star)}`);
 }
 return merged;
}
function addOwned(characterId,autoBoard=false,star=1){const o={uid:gameState.nextOwnedId++,characterId,star,location:'bench',equipment:[]};gameState.owned.push(o);if(autoBoard){const pos=firstFreeCell();if(pos){teams.A.push({characterId,star,...pos,ownedId:o.uid});o.location='board'}}const merged=mergeOwnedUnits();return {unit:o,merged}}
function purchaseCanMerge(characterId){return supplyCanMerge(characterId,1)}
function supplyCanMerge(characterId,star){const a=gameState.owned.filter(o=>o.characterId===characterId&&o.star===star).sort((a,b)=>mergePriority(a)-mergePriority(b)).slice(0,2);return a.length===2&&a.reduce((n,o)=>n+(o.equipment||[]).length,0)<=INVENTORY_LIMIT-gameState.items.length}
function supplyCanReceive(characterId,star){return gameState.owned.filter(o=>o.location==='bench').length<GAME_TEMP.benchSize||supplyCanMerge(characterId,star)}

function isOnlineMatch(){return !!window.LIVEMultiplayer?.getRoom()?.started}
function onlineEconomyAction(cmd,payload={}){return window.LIVEMultiplayer?.economy?.(cmd,payload).catch(e=>{gameState.message=e.message||'서버 정산 오류';renderGameEconomy()})}
// M10-15R: animations follow *confirmed* formation changes; never change game state.
// Capture both existing board silhouettes and bench sources before an economy redraw.
let m1015PlacementOrigins=null;
function m1015CapturePlacementOrigins(){
 if(appMode!=='game'||roundState.phase!=='prep'||running||document.hidden){m1015PlacementOrigins=null;return;}
 const sources=new Map();
 document.querySelectorAll('#board .unit[data-owned-drag], #gameBottomDock .bench-unit[data-owned-drag]').forEach(el=>{
  const rect=el.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  sources.set(String(el.dataset.ownedDrag),{
   x:rect.left+rect.width/2,y:rect.top+rect.height/2,
   area:el.closest('#board')?'board':'bench'
  });
 });
 m1015PlacementOrigins=sources.size?sources:null;
}
function m1015AnimatePlacement(el,uid,area){
 if(!m1015PlacementOrigins||uid==null)return false;
 const key=String(uid),from=m1015PlacementOrigins.get(key);
 if(!from)return false;
 m1015PlacementOrigins.delete(key);
 if(document.hidden||(document.body.dataset.liveMotion?document.body.dataset.liveMotion==='reduce':window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)||typeof el.animate!=='function')return true;
 const rect=el.getBoundingClientRect();if(!rect.width||!rect.height)return true;
 let dx=from.x-(rect.left+rect.width/2),dy=from.y-(rect.top+rect.height/2);if(area==='board'){const z=boardView.cameraScale();dx/=z;dy/=z;}
 const crossing=from.area!==area;
 // Do not fly across the HUD or clip into the shop's scroll viewport.
 if(crossing){dx=Math.max(-28,Math.min(28,dx));dy=Math.max(-43,Math.min(43,dy));}
 if(Math.hypot(dx,dy)<2)return true;
 try{
  el._m1015Animation?.cancel();
  el._m1015Animation=el.animate([
   {transform:`translate3d(${dx}px,${dy}px,0) scale(${crossing ? .94 : 1})`,opacity:crossing ? .65 : 1},
   {transform:'translate3d(0,0,0) scale(1)',opacity:1}
  ],{duration:crossing?275:220,easing:'cubic-bezier(.2,.78,.26,1)'});
 }catch(_){/* Animation availability must never block placements. */}
 return true;
}
let liveEconomyStamp='',liveEconomyPhase='';
let m909MasteryLevel=0,m909MasteryProgress=0;
function applyLiveEconomy(assets,phase){
 if(!assets)return;
 const stamp=JSON.stringify(assets),sameData=stamp===liveEconomyStamp;
 if(sameData&&phase===liveEconomyPhase)return;
 const oldPhase=liveEconomyPhase,oldMastery=JSON.stringify(gameState.teamMastery);
 liveEconomyStamp=stamp;liveEconomyPhase=phase;
 gameState.credits=assets.credits;gameState.shop=[...(assets.shop||[])];gameState.m1004GrayState=assets.grayState||null;gameState.m1004InfusionIds=[...(assets.augmentIds||[])];
 gameState.shopLocked=assets.locked;
 gameState.masteryLevel=assets.level;gameState.masteryProgress=assets.exp;gameState.teamMastery=LIVETeamMastery.validate(assets.teamMastery,assets.level);
 gameState.items=[...(assets.items||[])];gameState.soldierItems={...(assets.soldierItems||{})};
 gameState.pendingItemCount=(assets.overflowItems||[]).length;gameState.pendingUnitCount=(assets.pendingUnits||[]).length;
 gameState.owned=(assets.owned||[]).map(u=>({uid:u.uid,characterId:u.characterId,star:u.star,location:u.location,equipment:[...(u.items||[])],x:u.x,y:u.y}));
 gameState.nextOwnedId=assets.nextUid;
 if(phase!=='combat'){
  // Do not keep the locally randomized starter until the first purchase: the server owns the opening unit.
  const authoritative=gameState.owned.filter(o=>o.location==='board').map(o=>({ownedId:o.uid,characterId:o.characterId,star:o.star,x:o.x,y:o.y}));
  const changed=JSON.stringify(teams.A)!==JSON.stringify(authoritative);
  if(changed&&phase==='prep'&&oldPhase==='prep')m1015CapturePlacementOrigins();
  if(changed)teams.A=authoritative;
  if(roundState.phase==='prep'&&!running&&phase==='prep'&&oldPhase==='prep'&&(changed||oldMastery!==JSON.stringify(gameState.teamMastery)))reset();
 }
 renderGameEconomy();
 // Economy snapshots also change equipment without changing the formation.
 // Refresh the visible badges as soon as the server confirms the inventory update.
 if(phase==='prep')syncOwnedBoardEquipmentBadges();
 // In pointer-release cases the first draw can be suppressed by a captured drag.
 if(!itemPointerDrag&&document.querySelector('#liveItemsPanel'))requestAnimationFrame(()=>{if(appMode==='game')renderItemPanel()});
}
function buyShopToBoard(i,id,position){
 if(appMode!=='game'||roundState.phase!=='prep'||gameState.shop[i]!==id||!position)return false;
 const pos=LIVEBoardView.globalToLocal('A',position.x,position.y);if(!pos)return false;
 if(isOnlineMatch())return onlineEconomyAction('buy-board',{index:i,characterId:id,...pos});
 const r=byId[id],occupied=teams.A.find(e=>e.x===pos.x&&e.y===pos.y),merge=purchaseCanMerge(id),bench=gameState.owned.filter(o=>o.location==='bench').length;
 if(!r||gameState.credits<r.cost||(!merge&&((occupied&&bench>=GAME_TEMP.benchSize)||(!occupied&&teams.A.length>=m907TeamLimit('A'))))){gameState.message='구매 또는 배치할 수 없습니다.';renderGameEconomy();return false;}
 if(merge){buyShop(i);return true;} // Preserve the existing merge survivor and its slot.
 m1015CapturePlacementOrigins();gameState.credits-=r.cost;gameState.shop[i]=null;
 if(occupied){const old=gameState.owned.find(o=>o.uid===occupied.ownedId);if(old)old.location='bench';teams.A.splice(teams.A.indexOf(occupied),1);}
 const o={uid:gameState.nextOwnedId++,characterId:id,star:1,location:'board',equipment:[]};gameState.owned.push(o);teams.A.push({characterId:id,star:1,...pos,ownedId:o.uid});mergeOwnedUnits();reset();renderGameEconomy();return true;
}
function buyShop(i,expectedId=gameState.shop[i]){if(isOnlineMatch()){if(!expectedId||gameState.shop[i]!==expectedId)return;onlineEconomyAction('buy',{index:i,characterId:expectedId});return;}if(appMode!=='game'||roundState.phase!=='prep')return;const id=gameState.shop[i],r=byId[id];if(!r)return;if(gameState.credits<r.cost){gameState.message='크레딧이 부족합니다.';renderGameEconomy();return}if(gameState.owned.filter(o=>o.location==='bench').length>=GAME_TEMP.benchSize&&!purchaseCanMerge(id)){gameState.message='벤치가 가득 찼습니다.';renderGameEconomy();return}gameState.credits-=r.cost;const added=addOwned(id,false);gameState.shop[i]=null;mergeOwnedUnits();gameState.message=added.merged.length?`${displayName(r)} 구매 · ${added.merged.join(' → ')} 합성!`:`${displayName(r)} 구매 · 벤치로 이동`;reset();renderGameEconomy()}
function rerollShop(){if(isOnlineMatch()){onlineEconomyAction('reroll',{});return;}if(roundState.phase!=='prep')return;if(gameState.credits<GAME_TEMP.rerollCost){gameState.message='리롤할 크레딧이 부족합니다.';renderGameEconomy();return}gameState.credits-=GAME_TEMP.rerollCost;rollShop();gameState.message='상점을 새로고침했습니다.';renderGameEconomy()}
function toggleShopLock(){if(isOnlineMatch()){onlineEconomyAction('lock',{});return;}if(appMode!=='game')return;gameState.shopLocked=!gameState.shopLocked;gameState.message=gameState.shopLocked?'상점을 다음 라운드까지 고정했습니다.':'상점 고정을 해제했습니다.';renderGameEconomy()}
function sellRefund(o,r=byId[o?.characterId]){if(!o||!r)return 0;const base=r.cost*Math.pow(3,Math.max(0,o.star-1));return o.star<=1?base:Math.ceil(base*SELL_REFUND_RATE)}
function sellOwned(uid){if(isOnlineMatch()){onlineEconomyAction('sell-unit',{uid:uid});return;}if(appMode!=='game'||roundState.phase!=='prep')return;const i=gameState.owned.findIndex(o=>o.uid===uid);if(i<0)return;const o=gameState.owned[i],r=byId[o.characterId];if(!r)return;if(gameState.items.length+(o.equipment||[]).length>INVENTORY_LIMIT){alert('인벤토리 공간 부족 · 장착 아이템을 반환할 공간이 없어 판매할 수 없습니다.');return}gameState.items.push(...(o.equipment||[]));const refund=sellRefund(o,r);const bi=teams.A.findIndex(e=>e.ownedId===uid);if(bi>=0)teams.A.splice(bi,1);gameState.owned.splice(i,1);gameState.credits+=refund;gameState.message=`${displayName(r)} ${'★'.repeat(o.star)} 판매 · +${refund} 크레딧`;reset();renderGameEconomy()}
function pushItem(name){
 if(gameState.items.length>=INVENTORY_LIMIT){const chosen=Math.floor(Math.random()*(gameState.items.length+1));const all=[...gameState.items,name],sold=all.splice(chosen,1)[0];gameState.items=all;gameState.credits+=LIVEItems.all[sold].basic?2:5;gameState.message=`인벤토리 초과 · ${sold} 자동 판매`;return}
 gameState.items.push(name);
}
function canEditInventoryOnly(){const net=window.LIVEMultiplayer?.getRoom?.()?.game;return roundState.phase==='prep'||(roundState.phase==='combat'&&(net?.kind==='pvp'||(!isOnlineMatch()&&![1,3,10].includes(roundState.round))));}
function inventoryCraft(i,j){if(isOnlineMatch()){onlineEconomyAction('craft',{index:i,otherIndex:j});return;}
 if(!canEditInventoryOnly()||i===j)return false;
 const a=gameState.items[i],b=gameState.items[j],name=LIVEItems.craft(a,b);if(!name)return false;
 for(const k of [i,j].sort((a,b)=>b-a))gameState.items.splice(k,1);
 gameState.items.push(name);gameState.message=`${a} + ${b} → ${name}`;mergeOwnedUnits();renderGameEconomy();return true;
}
function equipItem(uid,i){if(isOnlineMatch()){onlineEconomyAction('equip',{uid:uid,index:i});return;}
 if(roundState.phase!=='prep')return;
 const unit=gameState.owned.find(o=>o.uid===uid),item=gameState.items[i];if(!unit||!item)return;
 const eq=unit.equipment||(unit.equipment=[]);if(LIVEItems.bloodInfo?.(item)&&unit.characterId!=='justina'){gameState.message='혈색반월은 유스티나만 장착 가능합니다.';renderGameEconomy();return}const blood=eq.findIndex(n=>LIVEItems.bloodInfo?.(n));if(blood>=0){const upgraded=LIVEItems.craft(eq[blood],item);if(upgraded){eq[blood]=upgraded;gameState.items.splice(i,1);gameState.message=`${LIVEItems.displayName(upgraded)} · 스탯 흡수 완료`;reset();renderGameEconomy();return}}const basic=LIVEItems.all[item].basic,existing=eq.findIndex(n=>LIVEItems.all[n]?.basic);
 if(basic&&existing>=0){const result=LIVEItems.craft(eq[existing],item);if(!result)return;eq[existing]=result}
 else{if(eq.length>=(unit.characterId==='priya'?2:3)){gameState.message='장비 슬롯이 가득 찼습니다.';renderGameEconomy();return}eq.push(item)}
 gameState.items.splice(i,1);gameState.message=`${displayName(byId[unit.characterId])} · ${item} 지급`;mergeOwnedUnits();reset();renderGameEconomy();
}
function sellInventoryItem(i){if(gameState.items[i]===LIVEItems.REMOVER)return;if(isOnlineMatch()){onlineEconomyAction('sell-item',{index:i});return;}if(!canEditInventoryOnly())return;const item=gameState.items.splice(i,1)[0];if(!item)return;const price=LIVEItems.all[item].basic?2:5;gameState.credits+=price;gameState.message=`${item} 판매 · +${price}C`;mergeOwnedUnits();renderGameEconomy()}
const ITEM_ICON_PATH='assets/items/';
const ITEM_ICON_NAMES={'방탄 조끼':'방탄조끼','슈팅스타의 자켓':'슈팅스타 자켓'};
function itemIcon(name){if(name===LIVEItems.REMOVER)return 'assets/items/live-remover.svg';return LIVEItems.bloodInfo?.(name)?ITEM_ICON_PATH+'bloodmoon.webp':ITEM_ICON_PATH+encodeURIComponent(ITEM_ICON_NAMES[name]||name)+'.webp'}
const ITEM_EFFECT_HINTS={'혈색반월':'유스티나 전용 · 액티브 섬멸 포격 범위 적 전체로 확장 · 흡수 아이템의 스탯 50%만 누적',"오토-암즈": "기본 공격력 +10%", "블레이드 부츠": "스킬 적중 시 2초간 공격 속도 +15%", "스펙터": "매초 인접 적에게 ATK 20% 피해", "아오자이": "받는 피해 20%를 3초 동안 지연", "미스릴 퀴버": "기본 공격 3회마다 최대 HP 6% 보호막 (1초)", "레이더": "기본 공격 3회마다 ATK 비례 추가 피해 및 회복", "서슬가시 체인": "피해 대상 회복량 -20% (5초)", "임세티": "스킬 증폭 +15%", "레버넌트": "매초 인접 적에게 AMP 25% 피해", "요명월": "액티브 사용 시 인접 적에게 AMP 60% 피해", "텔루리안 타임피스": "기본 공격마다 AMP 20% 추가 피해", "천룡잠": "치명타 시 액티브 피해 +2%, 최대 5중첩", "용의 비늘": "퍼센트 방어 관통 +15%p", "미스릴 크롭": "체력 +20%", "배틀 슈트": "공격자 거리 1/2/3에 따라 피해 감소 5/10/15%", "팬텀 자켓": "기본 공격마다 공격 속도 +5%, 최대 4중첩; 최대 중첩 체력 +10%", "타이탄 아머": "2초마다 다음 기본 공격에 추가 체력 비례 피해", "유령 신부의 드레스": "주변 1칸 적 방어력 -10% 오라", "가디언 슈트": "방어력 +10%", "길리 슈트": "기본 공격마다 공격 속도 +5%, 최대 4중첩; 최대 중첩 방어력 +10%", "화령장": "치명타 적중 시 받는 피해 -2%, 최대 5중첩", "슈팅스타의 자켓": "기본 공격 대상 방어력 -5%, 최대 2중첩", "살라딘의 화살통": "기본 공격마다 공격 속도 +5%, 최대 4중첩; 최대 중첩 적응형 +5%", "레가투스": "치명타 시 ATK·AS +5%, 최대 3중첩", "블래스터 헬멧": "5초마다 다음 기본 공격에 ATK 100% 추가 피해", "운명의 주사위": "치명타 피해 +10%p", "프시케의 칼날": "적 실험체 처치 시 +1C", "아이언 메이든": "퍼센트 방어 관통 +15%"};
function itemStatsText(name){if(name==='천상의 메아리')return '프리야 전용 · 스킬 증폭 +10 + 숙련도 × 2.5';const item=LIVEItems.all[name];if(!item)return '';const labels={atk:'공격력',amp:'스킬 증폭',hp:'체력',def:'방어력',as:'공격속도',crit:'치명타 확률',penFlat:'고정 방어 관통'};return Object.entries(item.stats).map(([k,v])=>`${labels[k]||k} +${['as','crit'].includes(k)?Math.round(v*100)+'%':v}`).join(' · ')}
function itemSalePrice(name){if(name===LIVEItems.REMOVER)return 0;return LIVEItems.all[name]?.basic?2:5}
function itemTooltip(name){const id=LIVEItems.bloodInfo?.(name)?'혈색반월':name;return `${LIVEItems.displayName(name)} | ${itemStatsText(name)||'스탯 없음'}${ITEM_EFFECT_HINTS[id]?' | 고유: '+ITEM_EFFECT_HINTS[id]:''}`;}
function itemIconMarkup(name){return `<img src="${esc(itemIcon(name))}" alt="${esc(name)}" draggable="false">`}
function equippedSlots(o){const arr=o?.equipment||o?.items||[];const gear=o?.characterId==='priya'?['천상의 메아리',...arr.filter(n=>n!=='천상의 메아리')]:arr;return `<span class="live-equip-slots">${Array.from({length:Math.max(3,gear.length)},(_,i)=>i).map(i=>gear[i]?`<span class="live-equip-slot" data-item-tooltip="${esc(gear[i])}" title="${esc(itemTooltip(gear[i]))}">${itemIconMarkup(gear[i])}</span>`:`<span class="live-equip-slot empty" title="빈 장비 슬롯">+</span>`).join('')}</span>`}

// An equipment change does not necessarily move a unit, so the regular render()
// path might not run. Update only the board badges and preserve pointer/drag state.
function syncSoldierSlots(){
 const enabled=appMode==='game'&&roundState.phase==='prep'&&(gameState.m1004InfusionIds||[]).includes('P10');
 for(const cell of boardView.cells()){
  const x=Number(cell.dataset.x),y=Number(cell.dataset.y),key=`${x},${y}`,show=enabled&&x>=0&&x<3&&!teams.A.some(u=>u.x===x&&u.y===y);
  let el=cell.querySelector('.m1020-soldier-slot');if(!show){el?.remove();continue}const gear=gameState.soldierItems?.[key];
  if(!el){el=document.createElement('span');el.className='m1020-soldier-slot';cell.appendChild(el)}
  if(el.dataset.gear!==String(gear||'')){el.dataset.gear=gear||'';el.innerHTML=gear?`${itemIconMarkup(gear)}<span>병사</span>`:'<span>병사 · 장비 +</span>';el.title=gear?`${gear} · 배치 시 반환`:'빈 칸의 병사에게 아이템을 끌어 놓으세요.';}
 }
}
function syncOwnedBoardEquipmentBadges(){
 if(appMode!=='game'||roundState.phase!=='prep'||!board)return;
 syncSoldierSlots();
 const ownedByUid=new Map(gameState.owned.filter(o=>o.location==='board').map(o=>[String(o.uid),o]));
 for(const el of board.querySelectorAll('.unit[data-owned-drag]')){
  const owned=ownedByUid.get(el.dataset.ownedDrag);
  if(!owned)continue;
  const signature=JSON.stringify(owned.equipment||[]),previous=el.querySelector('.live-equip-slots');
  if(previous&&el._equipmentSignature===signature)continue;
  if(previous)previous.outerHTML=equippedSlots(owned);
  else el.insertAdjacentHTML('beforeend',equippedSlots(owned));
  el._equipmentSignature=signature;
  bindItemTooltips(el);
 }
}

let itemPointerDrag=null;let suppressItemClick=false;
function ensureItemCursorTip(){let t=document.querySelector('#liveItemCursorTip');if(!t){t=document.createElement('div');t.id='liveItemCursorTip';document.body.appendChild(t)}return t}
function showItemCursorTip(name,x,y){if(!LIVEItems.all[name])return;const t=ensureItemCursorTip();t.innerHTML=`<div class="live-tip-head">${itemIconMarkup(name)}<b>${esc(LIVEItems.displayName(name))}</b></div><div>${esc(itemStatsText(name)||'스탯 없음')}</div>${ITEM_EFFECT_HINTS[LIVEItems.bloodInfo?.(name)?'혈색반월':name]?`<div class="live-tip-effect">고유효과 · ${esc(m910Effect(ITEM_EFFECT_HINTS[LIVEItems.bloodInfo?.(name)?'혈색반월':name]))}</div>`:''}`;if(LIVEItems.all[name]?.basic)t.insertAdjacentHTML('beforeend',`<div class="m1114-recipes"><b>조합 가능 장비</b>${LIVEItems.baseNames.map(n=>{const made=LIVEItems.craft(name,n);return `<div>${itemIconMarkup(n)}<span>+</span>${itemIconMarkup(made)}<span>${esc(made)}</span></div>`}).join('')}</div>`);if(name===LIVEItems.REMOVER)t.insertAdjacentHTML('beforeend','<div>실험체에게 사용하면 혈색반월을 제외한 모든 장비를 회수합니다.</div>');t.hidden=false;moveItemCursorTip(x,y)}
function moveItemCursorTip(x,y){const t=document.querySelector('#liveItemCursorTip');if(!t||t.hidden)return;t.style.left=Math.min(x+17,innerWidth-t.offsetWidth-10)+'px';t.style.top=Math.min(y+17,innerHeight-t.offsetHeight-10)+'px'}
function hideItemCursorTip(){const t=document.querySelector('#liveItemCursorTip');if(t)t.hidden=true}
function bindItemTooltips(root=document){root.querySelectorAll?.('[data-item-tooltip]').forEach(el=>{if(el.dataset.itemTipBound)return;el.dataset.itemTipBound='1';el.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch'&&!itemPointerDrag?.started)showItemCursorTip(el.dataset.itemTooltip,e.clientX,e.clientY)});el.addEventListener('pointermove',e=>moveItemCursorTip(e.clientX,e.clientY));el.addEventListener('pointerleave',hideItemCursorTip);el.addEventListener('pointerdown',hideItemCursorTip)})}
function ensureCraftPreview(){let p=document.querySelector('#liveCraftPreview');if(!p){p=document.createElement('div');p.id='liveCraftPreview';document.body.appendChild(p)}return p}
function updateCraftPreview(d,x,y){const p=ensureCraftPreview();const hit=boardView.hitAt(x,y);const inv=hit?.closest('[data-item-index]'),target=hit?.closest('[data-owned-drag],[data-equip-uid]');const index=inv?+inv.dataset.itemIndex:-1;const owned=target&&gameState.owned.find(o=>o.uid===Number(target.dataset.ownedDrag??target.dataset.equipUid));const item=gameState.items[d.i],eq=owned?.equipment||[];const blood=eq.find(n=>LIVEItems.bloodInfo?.(n)),basic=LIVEItems.all[item]?.basic&&eq.find(n=>LIVEItems.all[n]?.basic);const name=index>=0&&index!==d.i?LIVEItems.craft(item,gameState.items[index]):roundState.phase==='prep'&&owned?(item===LIVEItems.REMOVER&&eq.some(n=>!LIVEItems.bloodInfo?.(n))?LIVEItems.REMOVER:(blood&&LIVEItems.craft(blood,item))||(basic&&LIVEItems.craft(basic,item))||null):null;const slot=inv||target;p.hidden=!name;if(p._target!==slot||!name){p._target?.classList.remove('craft-target');p._target=slot;}if(name)slot?.classList.add('craft-target');if(name){if(p._name!==name){p._name=name;p.innerHTML=`<small>${name===LIVEItems.REMOVER?'장비 회수':'조합 결과'}</small><div>${itemIconMarkup(name)}<b>${esc(name)}</b></div><small>${esc(itemStatsText(name))}</small>`;}p.style.left=Math.max(8,Math.min(x+28,innerWidth-230))+'px';p.style.top=Math.max(8,Math.min(y-85,innerHeight-140))+'px'}return name}
function closeCraftPreview(){const p=document.querySelector('#liveCraftPreview');if(p){p.hidden=true;p._target?.classList.remove('craft-target');p._target=null;p._name=null}}
// 도감 인원 조건: 특수 1인 효과와 역할 배치 효과는 인원 단계가 아님.
function codexSynergyStages(name){
 if(contentStages[name])return contentStages[name].map(n=>[n+"명",synergyEffectText(name,n)]);
 if(name==='에레보스')return [['잠입 성장',synergyEffectText(name,1)],['2명',synergyEffectText(name,2)],['3명',synergyEffectText(name,3)]];
 if(['현우정신','애증','치유의 노래','고양이','무기상인','여행자'].includes(name))return [['특수 조건',synergyEffectText(name,1)]];
 if(['전사','탱커','원거리 평타','원거리 스킬','근거리 스킬','암살자','서포터'].includes(name))return [['배치/역할 효과',synergyEffectText(name,1)]];
 if(name==='새해')return [[1,1],[2,2],[3,3]].map(([count,tier])=>[`${count}명`,synergyEffectText(name,tier)]);
 if(['저격수','사냥꾼','피의 나선','리로드'].includes(name))return [['1명',synergyEffectText(name,1)],['2명',synergyEffectText(name,2)]];
 if(name==='군악대')return [['1명',synergyEffectText(name,1)],['2명 이상',synergyEffectText(name,2)]];
 return [['2명',synergyEffectText(name,2)],['3명',synergyEffectText(name,3)]];
}
// 브라우저 Web Audio 기반 가벼운 SFX. 사용자 입력 이후에만 활성화한다.
let liveAudioContext=null;
function liveBeep(kind='pick'){
 try{
  const config=window.LIVEAudioSettings;
  const volume=config?Math.max(0,Math.min(100,Number(config.volume)??100))/100:1;
  if(config?.muted||volume===0)return;
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!Context)return;
  if(!liveAudioContext)liveAudioContext=new Context();
  if(liveAudioContext.state==='suspended'){liveAudioContext.resume().catch(()=>{});return;}
  const now=liveAudioContext.currentTime,masterVolume=volume;
  const play=(freq,start,duration,volume=0.025)=>{const osc=liveAudioContext.createOscillator(),gain=liveAudioContext.createGain();osc.type='sine';osc.frequency.setValueAtTime(freq,start);gain.gain.setValueAtTime(0.0001,start);gain.gain.exponentialRampToValueAtTime(Math.max(0.0001,volume*masterVolume),start+0.009);gain.gain.exponentialRampToValueAtTime(0.0001,start+duration);osc.connect(gain);gain.connect(liveAudioContext.destination);osc.start(start);osc.stop(start+duration+0.008)};
  if(kind==='round'){play(392,now,0.14,0.032);play(523,now+0.13,0.17,0.037);play(784,now+0.28,0.28,0.046)}
  else if(kind==='level'){play(523,now,0.12,0.039);play(659,now+0.11,0.13,0.039);play(784,now+0.22,0.21,0.047)}
  else if(kind==='drop')play(440,now,0.075);
  else play(610,now,0.06,0.018);
 }catch(e){/* 사운드가 불가한 환경에서도 게임은 계속 진행 */}
}
document.addEventListener('pointerdown',()=>{if(!liveAudioContext){try{const C=window.AudioContext||window.webkitAudioContext;if(C)liveAudioContext=new C()}catch{}}if(liveAudioContext?.state==='suspended')liveAudioContext.resume().catch(()=>{})},{capture:true});
let liveMasteryToastTimeout=null;
function showMasteryLevelUp(level){
 const dock=document.querySelector('.dock-mastery');
 dock?.classList.remove('mastery-level-flash');void dock?.offsetWidth;dock?.classList.add('mastery-level-flash');
 let toast=document.querySelector('#liveMasteryToast');
 if(!toast){toast=document.createElement('div');toast.id='liveMasteryToast';toast.setAttribute('role','status');document.body.appendChild(toast)}
 toast.textContent=`숙련도 Lv.${level} 달성!`;
 toast.classList.remove('visible');void toast.offsetWidth;toast.classList.add('visible');
 clearTimeout(liveMasteryToastTimeout);liveMasteryToastTimeout=setTimeout(()=>{toast.classList.remove('visible');dock?.classList.remove('mastery-level-flash')},1900);
 liveBeep('level');
}
function openLiveCodex(){
 let dlg=document.querySelector('#liveCodex');if(!dlg){dlg=document.createElement('div');dlg.id='liveCodex';document.body.appendChild(dlg)}
 const entries={
 infusion:(window.LIVEInfusionCatalog||[]).map(c=>({tier:c.tier,search:[c.name,c.tier,c.description,c.target,c.targetType,window.LIVEInfusionText.summary(c)].join(' '),html:`<article class="m904-infusion-entry m909-infusion-detail">${infusionIcon(c.id,'codex-infusion-icon')}<small>${esc(window.LIVEInfusionText.stage(c.tier))} · ${esc(c.tier==='blue'?(c.targetType==='role'?'역할 특화':'소속 특화'):'공통')}</small>${c.tier==='blue'?`<span class="m1013-codex-specialty">특화 시너지 · ${esc(c.target)} (${c.targetType==='role'?'역할':'소속'})</span>`:''}<h4>${esc(c.name)}</h4><p>${esc(window.LIVEInfusionText.summary(c))}</p><details class="m1013-codex-infusion-more"><summary>상세 설명 보기</summary><p>${esc(window.LIVEInfusionText.explain(c))}</p></details>${c.id==='P07'?'<details class="m1008-codex-detail"><summary>여섯 가지 발동 효과</summary><p>① 적 전체 최대 체력의 12% 피해 · ② 아군 전체 최대 체력의 20% 회복 · ③ 아군 전체 최대 체력의 25% 보호막 · ④ 적 전체 행동불능 0.8초 · ⑤ 4초간 아군 피해량 35% 증가 · ⑥ 사망한 아군 1명 체력 25%로 부활(없으면 아군 전체 최대 체력의 15% 보호막)</p><small>1.5초 후 첫 발동, 이후 7초마다 여섯 효과 중 하나가 무작위로 발동합니다.</small></details>':''}</article>`})),
 items:[...Object.keys(LIVEItems.all),'천상의 메아리'].map(n=>({search:n+' '+itemStatsText(n)+' '+(ITEM_EFFECT_HINTS[n]||'')+' '+(LIVEItems.all[n].materials||[]).join(' '),html:`<article class="codex-item-card"><div class="codex-item-head">${itemIconMarkup(n)}<h4>${esc(n)}</h4></div><p class="codex-item-stats">${esc(m909DisplayStat(itemStatsText(n)))}</p>${ITEM_EFFECT_HINTS[n]?`<p class="codex-item-effect"><b>고유효과</b> ${esc(m910Effect(ITEM_EFFECT_HINTS[n]))}</p>`:''}${LIVEItems.all[n].bound?'<p>프리야 전용 머리 장비</p>':LIVEItems.all[n].basic?'':`<p class="codex-tier">조합: ${esc((LIVEItems.all[n].materials||[]).join(' + '))}</p>`}</article>`})),
 synergy:Object.keys(SYNERGY_EFFECT_TEXT).map(n=>{const stages=codexSynergyStages(n);return {search:n+' '+stages.map(x=>x[0]+' '+x[1]).join(' '),html:`<article class="codex-synergy-card"><h4>${esc(n)}</h4>${stages.map(([label,effect])=>`<div class="codex-synergy-stage"><b>${esc(label)}</b><p>${esc(m909DisplayStat(effect))}</p></div>`).join('')}</article>`}}),
 characters:roster.filter(r=>!r.pveOnly).map(r=>{const skill=skillInfo[r.id]||{};const active=skill.active||[];const passive=skill.passive||[];const nickname=skinName(r);return {cost:r.cost,role:r.role,aff:r.affiliations||[],search:[r.name,displayName(r),nickname,r.role,...(r.affiliations||[]),...active,...passive].join(' '),html:`<article class="codex-character-card" tabindex="0" role="button" aria-label="${esc(displayName(r))} 상세 스킬 및 성급별 계수 열기" data-codex-card="${esc(r.id)}"><div class="codex-character-art">${characterPortrait(r,'codex-character-portrait')}</div><div class="codex-character-details"><h4>${esc(displayName(r))}</h4><p class="codex-character-nickname">${esc(nickname)}</p><p class="codex-character-meta">${esc(r.cost)}C · ${esc(r.role)} · ${esc((r.affiliations||[]).join(' / '))}</p><div class="codex-skill"><b>ACTIVE · ${esc(active[0]||'없음')}</b><p>${esc(m910Effect(active[1]||'설명 없음'))}</p></div><div class="codex-skill"><b>PASSIVE · ${esc(passive[0]||'없음')}</b><p>${esc(m910Effect(passive[1]||'설명 없음'))}</p></div><button type="button" class="m904-codex-detail-trigger" data-codex-unit="${esc(r.id)}" aria-label="${esc(displayName(r))} 상세 정보 열기">상세 스킬 · 성급별 계수 보기 →</button></div></article>`}})
 };
 dlg.innerHTML=`<div class="codex-window" role="dialog" aria-modal="true" aria-label="이리체스 도감"><header><b>이리체스 도감</b><span class="m1008-codex-round" data-m1008-codex-timer role="status" aria-live="off"></span><button data-codex-close>닫기 ×</button></header><nav><button data-codex-tab="items">아이템</button><button data-codex-tab="synergy">시너지</button><button data-codex-tab="characters">캐릭터</button><button data-codex-tab="infusion">인퓨전</button></nav><div class="codex-search-wrap"><input type="search" data-codex-search placeholder="이름, 소속, 역할, 효과 검색" aria-label="도감 검색"></div><div data-unit-filters hidden><label>코스트 <select data-cost><option value="">전체</option></select></label> <label>역할 <select data-role><option value="">전체</option></select></label> <label>소속 <select data-aff><option value="">전체</option></select></label></div><div class="m909-codex-stages" data-codex-stages hidden><button type="button" data-stage="gray">1단계</button><button type="button" data-stage="blue">2단계</button><button type="button" data-stage="purple">3단계</button></div><section class="codex-content" data-codex-content></section><footer>실제 전투 구현 계수와 발동 조건을 기준으로 하며, 미구현 효과는 별도로 표시합니다.</footer></div>`;
 const unitFilters=dlg.querySelector('[data-unit-filters]');
 for(const field of ['cost','role','aff']){
   const select=unitFilters.querySelector('[data-'+field+']');
   const values=new Set(entries.characters.flatMap(row=>row[field]));
   for(const value of [...values].sort())select.add(new Option(String(value),String(value)));
 }
 let current='items',currentStage='gray';const search=dlg.querySelector('[data-codex-search]');const display=()=>{const q=search.value.trim().toLocaleLowerCase('ko-KR');unitFilters.hidden=current!=='characters';
 const matchUnit=e=>['cost','role','aff'].every(field=>{
   const value=unitFilters.querySelector('[data-'+field+']').value;
   return !value || (field==='aff'?e.aff.includes(value):String(e[field])===value);
 });
 const filtered=entries[current].filter(e=>(current!=='characters'||matchUnit(e))&&(current!=='infusion'||e.tier===currentStage)&&e.search.toLocaleLowerCase('ko-KR').includes(q));const content=dlg.querySelector('[data-codex-content]');content.classList.toggle('character-layout',current==='characters');content.innerHTML=filtered.map(e=>e.html).join('')||'<p>검색 결과가 없습니다.</p>';dlg.querySelector('[data-codex-stages]').hidden=current!=='infusion';dlg.querySelectorAll('[data-stage]').forEach(b=>{b.classList.toggle('active',b.dataset.stage===currentStage);b.setAttribute('aria-pressed',String(b.dataset.stage===currentStage))});dlg.querySelectorAll('[data-codex-tab]').forEach(b=>b.classList.toggle('active',b.dataset.codexTab===current))};dlg.querySelectorAll('[data-stage]').forEach(b=>b.onclick=()=>{currentStage=b.dataset.stage;display()});dlg.querySelectorAll('[data-codex-tab]').forEach(b=>b.onclick=()=>{current=b.dataset.codexTab;display()});unitFilters.addEventListener('change',display);search.addEventListener('input',display);const closeCodex=()=>{if(dlg._m1111Closing)return;dlg._m1111Closing=true;window.LIVEHudMotion.togglePanel(dlg.querySelector('.codex-window'),true,()=>dlg.remove())};dlg.querySelector('[data-codex-close]').onclick=closeCodex;window.LIVEHudMotion?.appear(dlg.querySelector('.codex-window'));const openCharacterDetail=id=>{const unit=byId[id];if(!unit)return;const r=roster.find(x=>x.id===id)||unit;const skill=skillInfo[id]||{};dlg.querySelector('.m905-codex-detail')?.remove();const d=document.createElement('section');d.className='m905-codex-detail';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.setAttribute('aria-label',`${displayName(r)} 스킬 상세`);d.innerHTML=`<div class="m905-detail-header"><div><small>${esc(r.role||'')}</small><h2>${esc(displayName(r))}</h2><small>${esc((r.affiliations||[]).join(' / '))} · ${esc(r.cost)}C</small></div><button type="button" class="m905-detail-close" data-detail-close>← 도감으로</button></div><div class="m905-detail-body"><div class="m905-detail-portrait">${characterPortrait(r,'codex-character-portrait')}</div><div class="m905-detail-text"><div class="m905-detail-skill"><strong>액티브 · ${esc(skill.active?.[0]||'없음')}</strong><p>${esc(m909DisplayStat(skill.active?.[1]||'상세 설명 없음'))}</p></div><div class="m905-detail-skill"><strong>패시브 · ${esc(skill.passive?.[0]||'없음')}</strong><p>${esc(m909DisplayStat(skill.passive?.[1]||'상세 설명 없음'))}</p></div><h3>성급별 스킬 계수</h3>${coefficientDetailHtml(id,1)}<p>1성 강조 · 2/3성 계수 함께 표시. 실제 발동 상황 및 장비에 따라 피해량은 달라질 수 있습니다.</p></div></div>`;dlg.querySelector('.codex-window').append(d);d.querySelector('[data-detail-close]').onclick=()=>{d.remove();dlg.querySelector(`[data-codex-card="${CSS.escape(id)}"]`)?.focus()};d.querySelector('[data-detail-close]').focus()};dlg.addEventListener('click',e=>{if(e.target.closest('.m905-codex-detail'))return;const card=e.target.closest('[data-codex-card]');if(card)openCharacterDetail(card.dataset.codexCard)});dlg.addEventListener('keydown',e=>{if(e.key==='Escape'){const d=dlg.querySelector('.m905-codex-detail');if(d){e.preventDefault();d.querySelector('[data-detail-close]').click()}else closeCodex()}if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-codex-card]')){e.preventDefault();openCharacterDetail(e.target.dataset.codexCard)}});dlg.onclick=e=>{if(e.target===dlg)closeCodex()};
 const updateCodexTimer=()=>{if(!dlg.isConnected){clearInterval(tick);return}const el=dlg.querySelector('[data-m1008-codex-timer]');if(!el)return;
 const online=window.LIVEMultiplayer?.getRoom?.()?.game;
 const timed=online&&Number.isFinite(online.endsAt)&&online.phase!=='augment-sync';
 const left=timed?Math.max(0,Math.ceil((Math.min(online.endsAt,online.earlyEndsAt||Infinity)-Date.now())/1000)):Math.max(0,roundState.remaining||0);
 const step=roundState.phase==='prep'?'준비':roundState.phase==='combat'?'전투':roundState.phase==='result'?'결과':phaseLabel();
 el.textContent=`R${roundState.round} · ${step} ${left}초`;el.classList.toggle('urgent',roundState.phase==='prep'&&left<=10);
 };
 const tick=setInterval(updateCodexTimer,500);updateCodexTimer();display();search.focus();
}

function beginItemPointerDrag(ev,i,source){if(!(canEditInventoryOnly()||(roundState.phase==='special'&&liveMarketVisible()))||ev.button>0)return;itemPointerDrag={i,id:ev.pointerId,x:ev.clientX,y:ev.clientY,started:false,ghost:null};source.setPointerCapture?.(ev.pointerId);}
function moveItemPointerDrag(ev){
 const d=itemPointerDrag;if(!d||d.id!==ev.pointerId)return;
 if(!d.started){if(Math.hypot(d.x-ev.clientX,d.y-ev.clientY)<8)return;d.started=true;liveBeep('pick');d.ghost=document.createElement('div');d.ghost.className='live-item-drag-ghost';d.ghost.innerHTML=itemIconMarkup(gameState.items[d.i]);document.body.appendChild(d.ghost)}
 ev.preventDefault();d.latestX=ev.clientX;d.latestY=ev.clientY;
 if(d.paintFrame)return;
 d.paintFrame=requestAnimationFrame(()=>{d.paintFrame=null;if(d!==itemPointerDrag||!d.ghost)return;
  const x=d.latestX,y=d.latestY;d.ghost.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;
  updateCraftPreview(d,x,y);const shop=boardView.hitAt(x,y)?.closest('.dock-shop');document.body.classList.toggle('shop-sell-active',!!shop);
  if(shop){const item=gameState.items[d.i];shop.dataset.sellHint=item===LIVEItems.REMOVER?'판매 불가':item?`판매 +${itemSalePrice(item)}C`:''}
 });
}
function endItemPointerDrag(ev){const d=itemPointerDrag;if(!d||d.id!==ev.pointerId)return;itemPointerDrag=null;if(d.paintFrame)cancelAnimationFrame(d.paintFrame);d.ghost?.remove();closeCraftPreview();document.body.classList.remove('shop-sell-active');if(!d.started)return;suppressItemClick=true;ev.preventDefault();ev.stopPropagation();const hit=boardView.hitAt(ev.clientX,ev.clientY);document.querySelector('#liveMarketDrop')?.classList.toggle('is-dragover',!!hit?.closest('#liveMarketDrop')&&liveMarketVisible());const targetItem=hit?.closest('[data-item-index]');if(hit?.closest('.dock-shop,[data-equip-uid],[data-owned-drag]')||targetItem)liveBeep('drop');document.body.classList.remove('shop-sell-active');if(liveMarketVisible()&&hit?.closest('#liveMarketDrop')){liveSetMarketDraft('item',d.i);return;}if(!canEditInventoryOnly())return;if(targetItem&&+targetItem.dataset.itemIndex!==d.i){if(inventoryCraft(d.i,+targetItem.dataset.itemIndex)){itemSelected=null;renderItemPanel()}return}if(hit?.closest('.dock-shop')){sellInventoryItem(d.i);return}const target=hit?.closest('[data-owned-drag]');if(target&&roundState.phase==='prep'){equipItem(+target.dataset.ownedDrag,d.i);itemSelected=null;renderItemPanel();requestAnimationFrame(()=>renderGameEconomy());return}const cell=boardView.cellFromHit(hit);if(cell&&roundState.phase==='prep'&&isOnlineMatch()&&(gameState.m1004InfusionIds||[]).includes('P10')&&cell.querySelector('.m1020-soldier-slot')){onlineEconomyAction('equip-soldier',{x:Number(cell.dataset.x),y:Number(cell.dataset.y),index:d.i});return}const alt=hit?.closest('[data-equip-uid]');if(alt&&roundState.phase==='prep'){equipItem(+alt.dataset.equipUid,d.i);itemSelected=null;renderItemPanel();requestAnimationFrame(()=>renderGameEconomy());}}
function cancelItemPointerDrag(){if(itemPointerDrag?.paintFrame)cancelAnimationFrame(itemPointerDrag.paintFrame);itemPointerDrag?.ghost?.remove();itemPointerDrag=null;closeCraftPreview();document.body.classList.remove('shop-sell-active');document.querySelector('#liveMarketDrop')?.classList.remove('is-dragover')}
let m11InventoryCollapsed=false;
function renderItemPanel(){
 let panel=$('#liveItemsPanel');if(appMode!=='game'){panel?.remove();return}
 if(!panel){panel=document.createElement('section');panel.id='liveItemsPanel';document.body.appendChild(panel)}
 if(itemPointerDrag && panel.querySelector('.live-item-row'))return;itemSelected=null;const inv=gameState.items.map((name,i)=>`<button data-item-index="${i}" class="live-item" title="${esc(itemTooltip(name))}" data-item-tooltip="${esc(name)}">${itemIconMarkup(name)}<span>${esc(LIVEItems.displayName(name))}</span></button>`).join('');
 const scene=liveSceneForRound();
 const itemHelp=roundState.phase==='prep'?'준비 · 조합 / 실험체 장착 / 판매':scene==='farm'?'파밍 중 · 아이템 확인만 가능합니다.':scene==='duel'?'결투 중 · 장착 및 배치는 불가능합니다.':scene==='boss'?'보스 교전 중 · 아이템 확인만 가능합니다.':'아이템을 확인할 수 있습니다.';
 panel.classList.toggle('m11-inventory-collapsed',m11InventoryCollapsed);
 const markup=`<header><div class="live-items-heading"><b>아이템 ${gameState.items.length}/12${gameState.pendingItemCount?` · 대기 ${gameState.pendingItemCount}`:``}</b><button type="button" id="liveCodexOpen"><svg class="m1008-book-icon" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6c-2.5-2-5.5-2.5-9-2v15c3.5-.5 6.5 0 9 2 2.5-2 5.5-2.5 9-2V4c-3.5-.5-6.5 0-9 2z"/><path d="M12 6v15"/></svg>도감</button><button type="button" id="m11InventoryToggle" aria-label="인벤토리 접기/펼치기" aria-expanded="${!m11InventoryCollapsed}">${m11InventoryCollapsed?'+':'−'}</button></div><small>${itemHelp}</small></header><div class="live-item-row">${inv||'<span class="m11-empty-items">보유 아이템 없음</span>'}</div>`;

 if(panel._liveMarkup===markup)return;panel._liveMarkup=markup;panel.innerHTML=markup;
 panel.querySelectorAll('[data-item-index]').forEach(b=>b.onclick=e=>{e.preventDefault()});
panel.querySelectorAll('[data-item-index]').forEach(b=>{b.addEventListener('pointerdown',e=>beginItemPointerDrag(e,+b.dataset.itemIndex,b));b.addEventListener('pointermove',moveItemPointerDrag);b.addEventListener('pointerup',endItemPointerDrag);b.addEventListener('pointercancel',cancelItemPointerDrag)});
 panel.querySelector('#liveCodexOpen').onclick=openLiveCodex;panel.querySelector('#m11InventoryToggle').onclick=()=>{m11InventoryCollapsed=!m11InventoryCollapsed;panel.classList.toggle('m11-inventory-collapsed',m11InventoryCollapsed);const b=panel.querySelector('#m11InventoryToggle');b.textContent=m11InventoryCollapsed?'+':'−';b.setAttribute('aria-expanded',String(!m11InventoryCollapsed));panel._liveMarkup=null;if(!m11InventoryCollapsed)window.LIVEHudMotion?.appear(panel.querySelector('.live-item-row'));};bindItemTooltips(panel);
}
function deployOwned(uid){if(isOnlineMatch()){const pos=firstFreeCell();if(pos)onlineEconomyAction('deploy',{uid,x:pos.x,y:pos.y});return;}if(roundState.phase!=='prep'||teams.A.length>=m907TeamLimit('A'))return;const o=gameState.owned.find(x=>x.uid===uid);if(!o||o.location!=='bench')return;const pos=firstFreeCell();if(!pos)return;m1015CapturePlacementOrigins();teams.A.push({characterId:o.characterId,star:o.star,...pos,ownedId:o.uid});o.location='board';reset();renderGameEconomy()}
function benchOwned(uid){if(isOnlineMatch()){onlineEconomyAction('recall',{uid:uid});return;}if(roundState.phase!=='prep')return;const i=teams.A.findIndex(e=>e.ownedId===uid);if(i<0)return;m1015CapturePlacementOrigins();teams.A.splice(i,1);const o=gameState.owned.find(x=>x.uid===uid);if(o)o.location='bench';reset();renderGameEconomy()}
function masteryExpToNext(level=gameState.masteryLevel){return level>=20?0:(MASTERY_EXP_TO_NEXT[level]||6)}
function addMasteryProgress(amount=1,reason='숙련도'){
 if(gameState.masteryLevel>=20)return;
 gameState.masteryProgress+=amount;let leveled=false;
 while(gameState.masteryLevel<20){const need=masteryExpToNext();if(gameState.masteryProgress<need)break;gameState.masteryProgress-=need;gameState.masteryLevel++;leveled=true}
 if(gameState.masteryLevel>=20)gameState.masteryProgress=0;
 if(leveled){gameState.message=`${reason} · 숙련도 ${gameState.masteryLevel} 달성`;showMasteryLevelUp(gameState.masteryLevel)}
}
function investMastery(){if(isOnlineMatch()){onlineEconomyAction('invest',{});return;}
 if(appMode!=='game'||roundState.phase!=='prep')return;
 if(gameState.masteryLevel>=20){gameState.message='숙련도가 최대치입니다.';renderGameEconomy();return}
 if(gameState.credits<GAME_TEMP.masteryInvestCost){gameState.message='숙련도에 투자할 크레딧이 부족합니다.';renderGameEconomy();return}
 gameState.credits-=GAME_TEMP.masteryInvestCost;addMasteryProgress(GAME_TEMP.masteryInvestExp,'크레딧 투자');reset();renderGameEconomy();
}
function roundInterest(credits=gameState.credits){return Math.min(GAME_TEMP.interestCap,Math.floor(Math.max(0,credits)/GAME_TEMP.interestStep))}
function roundCreditIncome(){const interest=roundInterest();return {base:gameState.roundIncome,interest,total:gameState.roundIncome+interest}}
// 파밍 라운드별 야생동물 출현표.
// 현재 정식 루프에서는 R1만 파밍 라운드지만, 이후 파밍 라운드를 추가하면
// 해당 round 번호를 그대로 넘겨 같은 표를 사용할 수 있다.
const WILD_ROUND_LINEUPS={
 10:[{characterId:'wild_bear',star:1,x:2,y:1},{characterId:'wild_wolf',star:1,x:1,y:0},{characterId:'wild_boar',star:1,x:1,y:2}],
 1:[{characterId:'wild_boar',star:1,x:2,y:1},{characterId:'wild_dog',star:1,x:1,y:0}],
 2:[{characterId:'wild_dog',star:1,x:2,y:0},{characterId:'wild_wolf',star:1,x:2,y:2}],
 3:[{characterId:'wild_wolf',star:1,x:2,y:0},{characterId:'wild_wolf',star:1,x:2,y:2},{characterId:'wild_boar',star:1,x:1,y:1}],
 4:[{characterId:'wild_bear',star:1,x:2,y:1},{characterId:'wild_wolf',star:1,x:1,y:0},{characterId:'wild_wolf',star:1,x:1,y:2}]
};
function setupWildRound(wildRound=roundState.round){const keys=Object.keys(WILD_ROUND_LINEUPS).map(Number).sort((a,b)=>a-b),tier=keys.find(k=>k===wildRound)??keys[Math.min(keys.length-1,Math.max(0,wildRound-1))];teams.B=WILD_ROUND_LINEUPS[tier].map(e=>({...e}))}

function enterAppMode(mode){if(mode!=='game'||!isOnlineMatch())return;appMode='game';document.body.dataset.appMode='game';startRoundMode();}
function returnToLobbyScene(){document.querySelectorAll('#liveAugmentPanel,#liveSupplyPanel,#liveSelectionPanel,#liveMarketPanel,#liveAuctionPanel,#liveBossPanel').forEach(p=>p.hidden=true);document.body.classList.remove('m901-augment-active');liveHideRoundCurtain();syncBoardPresentation._key=null;clearRoundTimer();roundState.active=false;roundState.phase='idle';appMode=null;delete document.body.dataset.appMode;document.body.dataset.liveHudPhase='idle';teams={A:[],B:[]};reset();renderRoundUI();renderGameEconomy();}
function ensureRoundUI(){
 if(document.querySelector('#roundModePanel'))return;const style=document.createElement('style');style.id='gameUiCleanupStyle';style.textContent=`
 #roundModePanel{position:fixed;left:50%;top:7px;transform:translateX(-50%);z-index:8600;width:min(760px,calc(100% - 18px));margin:0;padding:5px 9px;border:1px solid rgba(255,255,255,.13);border-radius:9px;background:rgba(8,11,17,.88);backdrop-filter:blur(9px);display:grid;gap:3px;box-shadow:0 5px 18px rgba(0,0,0,.24)}
 #roundModePanel .round-hud{min-height:30px}.round-side{gap:2px}.round-side-line{line-height:1}.round-side-line b{font-size:calc(.72rem + 2pt)}.round-side-line strong{font-size:calc(.86rem + 2pt)}.round-side-line span{font-size:calc(.6rem + 2pt);opacity:.55}.round-center{min-width:104px}.round-center b{font-size:calc(.72rem + 2pt)}.round-center strong{font-size:calc(.88rem + 2pt)}.round-center small{display:none}.round-hpbar{height:3px}.round-actions{position:absolute;left:50%;top:100%;transform:translate(-50%,4px)}.round-actions:empty{display:none}.round-actions .round-btn{padding:.3rem .6rem;font-size:calc(.68rem + 2pt);background:rgba(8,11,17,.9);white-space:nowrap}
 .game-board-row{display:grid;grid-template-columns:180px minmax(0,1fr);gap:10px;align-items:stretch;min-width:0}.game-board-row>.board-shell{min-width:0}.current-synergy-panel{position:relative;z-index:5;width:auto;min-width:0;padding:8px;border:1px solid rgba(116,171,160,.18);border-radius:8px;background:rgba(6,10,14,.72);pointer-events:auto;align-self:start;max-height:100%;overflow:auto}.current-synergy-title{display:block;margin-bottom:5px;font-size:calc(.62rem + 2pt);letter-spacing:.12em;color:#8fa9a3}.current-synergy-panel .synergy-strip{display:flex;flex-direction:column;align-items:stretch;gap:4px;padding:0;border:0;overflow:visible;white-space:normal}.current-synergy-panel .synergy-strip>i{display:none}.current-synergy-panel .synergy-strip span{font-size:calc(.62rem + 2pt);padding:3px 5px}.current-synergy-panel .role-chip{display:block;border-color:rgba(198,171,103,.34);color:#d9c78f;background:rgba(49,40,21,.34)}.current-synergy-panel .role-chip.synergy-off{opacity:.45}.current-synergy-panel .synergy-tip-chip{cursor:help;touch-action:manipulation}.current-synergy-panel .synergy-tip-chip:hover{border-color:rgba(173,226,211,.52)}
 #synergyCursorTip{position:fixed;z-index:30000;display:none;max-width:min(330px,calc(100vw - 20px));padding:9px 11px;border:1px solid rgba(159,208,195,.34);border-radius:8px;background:rgba(5,9,12,.96);box-shadow:0 8px 24px rgba(0,0,0,.42);backdrop-filter:blur(8px);color:#dce9e5;font-size:calc(.72rem + 2pt);line-height:1.45;pointer-events:none;white-space:normal}#synergyCursorTip.show{display:block}#synergyCursorTip b{display:block;margin-bottom:3px;color:#f0f7f5;font-size:calc(.78rem + 2pt);font-weight:650}#synergyCursorTip small{display:block;color:#a7bbb5;font-size:calc(.68rem + 2pt)}
 #characterCursorTip{position:fixed;z-index:31000;display:none;width:min(320px,calc(100vw - 20px));max-height:calc(100dvh - 20px);overflow:auto;overscroll-behavior:contain;padding:10px 11px;border:1px solid rgba(159,208,195,.34);border-radius:9px;background:rgba(5,9,12,.97);box-shadow:0 10px 28px rgba(0,0,0,.46);backdrop-filter:blur(9px);color:#dce9e5;font-size:calc(.72rem + 2pt);line-height:1.4;pointer-events:none;scrollbar-width:thin}
 #characterCursorTip.show{display:block}#characterCursorTip.mobile{pointer-events:auto;width:auto;max-width:430px;max-height:min(72dvh,620px);border-radius:12px;margin:auto}
 .char-tip-head small{display:block;color:#8fa9a3;font-size:calc(.62rem + 2pt);letter-spacing:.08em}.char-tip-head b{display:block;margin:2px 0;font-size:calc(.94rem + 2pt);color:#f1f7f5}.char-tip-head b em{font-style:normal;color:#d9c78f;font-size:calc(.72rem + 2pt)}.char-tip-head span,.char-tip-skin{display:block;color:#9eb1ac;font-size:calc(.65rem + 2pt)}
 .char-tip-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin-top:8px}.char-tip-stats span{display:flex;justify-content:space-between;gap:6px;padding:4px 5px;border:1px solid rgba(255,255,255,.08);border-radius:5px;background:rgba(255,255,255,.025)}.char-tip-stats i{font-style:normal;color:#80958f;font-size:calc(.61rem + 2pt)}.char-tip-stats b{font-size:calc(.67rem + 2pt)}
 .char-tip-hint{margin-top:7px;padding-top:6px;border-top:1px solid rgba(255,255,255,.08);text-align:center;color:#7f958f;font-size:calc(.61rem + 2pt);letter-spacing:.04em}.char-tip-hint button{padding:5px 10px;border:1px solid rgba(159,208,195,.28);border-radius:6px;background:rgba(159,208,195,.07);color:#cfe0db;font:inherit;cursor:pointer}
 .char-tip-skin{margin-top:7px}.char-tip-skills{display:grid;gap:6px;margin-top:7px}.char-tip-skills article{padding:7px 8px;border:1px solid rgba(255,255,255,.09);border-radius:7px;background:rgba(255,255,255,.025)}.char-tip-skills article>span{display:block;color:#7fa79c;font-size:calc(.58rem + 2pt);letter-spacing:.12em}.char-tip-skills article>b{display:block;margin:2px 0;color:#edf6f3;font-size:calc(.74rem + 2pt)}.char-tip-skills article>p{margin:0;color:#aebeba;font-size:calc(.66rem + 2pt);line-height:1.45}
 #characterCursorTip .skill-detail-panel{margin-top:0;padding:7px 8px;font-size:calc(.64rem + 2pt)}#characterCursorTip .skill-coeff-row{gap:8px;align-items:flex-start}#characterCursorTip .skill-coeff-row span{font-size:calc(.61rem + 2pt)}#characterCursorTip .skill-detail-extra{font-size:calc(.61rem + 2pt)}
 @media(max-width:850px){#characterCursorTip.mobile{max-height:58dvh}.char-tip-stats{grid-template-columns:repeat(3,minmax(0,1fr))}}

 #board .cell.role-synergy-zone:before{content:"";position:absolute;inset:7px;z-index:1;border:1px solid rgba(102,220,176,.82);border-radius:50%;background:radial-gradient(circle,rgba(82,207,158,.16),rgba(82,207,158,.025) 62%,transparent 68%);box-shadow:0 0 18px rgba(82,207,158,.16),inset 0 0 16px rgba(82,207,158,.08);pointer-events:none;animation:roleZonePulse 1.05s ease-in-out infinite alternate}#board[data-role-preview]:after{content:attr(data-role-preview) " 시너지 유효 배치";position:absolute;left:50%;top:-24px;transform:translateX(-50%);z-index:70;padding:3px 8px;border-radius:999px;background:rgba(9,18,16,.88);border:1px solid rgba(102,220,176,.45);color:#a9e4cc;font-size:calc(.62rem + 2pt);letter-spacing:.03em;white-space:nowrap;pointer-events:none}@keyframes roleZonePulse{from{opacity:.58;transform:scale(.96)}to{opacity:1;transform:scale(1)}}
 @media(max-width:850px){#roundModePanel{top:4px;width:calc(100% - 10px);padding:4px 6px}.game-board-row{grid-template-columns:1fr;gap:6px}.current-synergy-panel{padding:5px;max-height:none}.current-synergy-panel .synergy-strip{flex-direction:row;overflow-x:auto;white-space:nowrap}.current-synergy-panel .synergy-strip span{flex:0 0 auto}.current-synergy-title{display:none}}

 #gameEconomyPanel{margin:8px 0;padding:8px 12px;border:0;background:transparent;display:grid;gap:6px}
 .round-hud{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:12px;align-items:center}.round-side{min-width:0;display:grid;gap:4px}.round-side.enemy{text-align:right}.round-side-line{display:flex;align-items:baseline;gap:6px}.round-side.enemy .round-side-line{justify-content:flex-end}.round-side-line b{font-size:calc(.92rem + 2pt)}.round-side-line strong{font-size:calc(1.05rem + 2pt)}.round-center{text-align:center;min-width:116px}.round-center b{display:block;font-size:calc(1rem + 2pt);letter-spacing:.04em}.round-center strong{display:block;font-size:calc(1.3rem + 2pt);line-height:1.15}.round-center small{display:block;opacity:.58;font-size:calc(.68rem + 2pt);margin-top:2px}.round-hpbar{height:5px;border-radius:999px;background:rgba(255,255,255,.09);overflow:hidden}.round-hpbar i{display:block;height:100%;background:currentColor}.round-actions{display:flex;justify-content:center}.round-btn,.econ-btn{padding:.48rem .75rem;border:1px solid rgba(255,255,255,.2);border-radius:7px;background:rgba(255,255,255,.07);color:inherit;cursor:pointer}.round-note,.temp-note{opacity:.58;font-size:calc(.72rem + 2pt);text-align:center}.game-msg{min-height:1.1em;font-size:calc(.78rem + 2pt);text-align:center;opacity:.72}
 body[data-app-mode="game"] #gameEconomyPanel{margin:0!important;padding:0!important;height:0!important;min-height:0!important;overflow:visible!important}
 .game-bottom-dock{position:fixed;left:50%;bottom:0;transform:translateX(-50%);z-index:8500;width:min(1180px,calc(100% - 18px));display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:10px;align-items:stretch;padding:10px;border:1px solid rgba(255,255,255,.18);border-bottom:0;border-radius:12px 12px 0 0;background:rgba(12,14,20,.97);backdrop-filter:blur(10px)}
 .dock-side{min-width:128px;display:grid;align-content:center;gap:5px}.dock-credit{font-size:calc(1.2rem + 2pt);font-weight:800}.dock-center{min-width:0;display:grid;gap:7px}.dock-shop{display:grid;grid-template-columns:repeat(5,minmax(90px,1fr));gap:7px}.dock-mastery{min-width:190px;display:grid;gap:6px;align-content:center}.mastery-line{display:flex;justify-content:space-between;gap:8px;align-items:center}.mastery-track{height:7px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden}.mastery-track i{display:block;height:100%;background:currentColor}.dock-label{font-size:calc(.7rem + 2pt);opacity:.58;letter-spacing:.08em}.dock-actions{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.dock-actions .econ-btn{flex:1}
 .credit-price,.credit-wallet{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}.credit-price img{width:22px;height:16px;object-fit:contain}.credit-wallet img{width:34px;height:24px;object-fit:contain}.credit-wallet b{font-size:calc(1.25rem + 2pt)}.reroll-btn,.mastery-buy{display:flex;align-items:center;justify-content:center;gap:7px}
 .shop-card{position:relative;min-width:0;min-height:118px;padding:0;border:1px solid rgba(255,255,255,.16);border-radius:8px;overflow:hidden;background:rgba(255,255,255,.055);color:inherit;cursor:pointer;text-align:left;display:grid;grid-template-rows:72px auto auto}.shop-card:disabled{cursor:default;opacity:.65}.shop-card:not(:disabled):hover,.shop-card:focus-visible{border-color:rgba(255,255,255,.42);background:rgba(255,255,255,.1)}.shop-portrait{position:relative;display:block;overflow:hidden;background:rgba(0,0,0,.2)}.shop-portrait img,.bench-portrait img{position:absolute;left:0;top:0;width:100%;height:100%;max-width:none;max-height:none;object-fit:contain;object-position:center bottom}.shop-portrait img[data-alpha-ready="1"],.bench-portrait img[data-alpha-ready="1"]{object-fit:fill}.shop-portrait.fallback{display:grid;place-items:center;font-size:calc(2rem + 2pt);font-weight:800}.shop-synergies{position:absolute;z-index:8;left:5px;right:5px;top:50px;display:flex;gap:3px;align-items:center;min-width:0;pointer-events:none}.shop-synergies .synergy-tip-chip,.shop-role-chip{display:inline-flex;align-items:center;min-width:0;max-width:50%;padding:2px 5px;border:1px solid rgba(159,208,195,.32);border-radius:999px;background:rgba(5,9,12,.86);color:#cfe0db;font-size:calc(.56rem + 2pt);font-weight:700;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;box-shadow:0 2px 5px rgba(0,0,0,.28)}.shop-synergies .synergy-tip-chip{pointer-events:auto;cursor:help}.shop-role-chip{border-color:rgba(179,157,221,.30);color:#d8c8f3}.shop-card:disabled .shop-synergies{opacity:.78}@media(max-height:800px) and (min-width:851px){body[data-app-mode="game"] .shop-synergies{top:39px}}@media(max-width:850px){.shop-synergies{top:48px}.shop-synergies .synergy-tip-chip,.shop-role-chip{font-size:calc(.53rem + 2pt);padding:2px 4px}}.shop-name{padding:5px 7px 1px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.shop-meta{padding:0 7px 6px;display:flex;align-items:center;justify-content:space-between;gap:5px}.shop-meta small{opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.shop-card.sold{display:grid;place-items:center;min-height:118px;opacity:.3}.shop-card.sold .shop-portrait{display:none}
 .bench-zone{min-height:70px;border:1px solid rgba(255,255,255,.09);border-radius:8px;background:rgba(255,255,255,.025);padding:5px 6px;display:grid;gap:4px}.bench-head{display:flex;align-items:center;justify-content:space-between;font-size:calc(.68rem + 2pt);opacity:.65}.bench-row{display:grid;grid-template-columns:repeat(8,minmax(52px,1fr));gap:5px;min-height:54px}.bench-unit{position:relative;min-width:0;height:54px;border:1px solid rgba(255,255,255,.12);border-radius:6px;background:rgba(0,0,0,.2);overflow:hidden;touch-action:none;user-select:none;cursor:grab}.bench-unit:active{cursor:grabbing}.bench-portrait{position:absolute;inset:0;overflow:hidden}.bench-star{position:absolute;left:4px;top:3px;z-index:3;font-size:calc(10px + 2pt);text-shadow:0 1px 3px #000}.bench-unit.star-1 .bench-star{color:#69b9ff}.bench-unit.star-2 .bench-star{color:#c58cff}.bench-unit.star-3 .bench-star{color:#ffd75f}.bench-empty{display:grid;place-items:center;grid-column:1/-1;font-size:calc(.72rem + 2pt);opacity:.42}
 .shop-sell-active .dock-shop{outline:2px solid rgba(255,95,95,.72);outline-offset:3px;border-radius:8px}.shop-sell-active .dock-shop::after{content:attr(data-sell-hint);position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:30;padding:7px 12px;border-radius:999px;background:rgba(22,8,8,.92);border:1px solid rgba(255,110,110,.7);font-size:calc(.78rem + 2pt);font-weight:800;pointer-events:none}.dock-shop{position:relative}
 .drag-ghost{position:fixed;z-index:20000;width:58px;height:74px;pointer-events:none;opacity:.82;transform:translate(-50%,-55%);filter:drop-shadow(0 6px 8px #000b)}.drag-ghost img{width:100%;height:100%;object-fit:contain}.drag-target{outline:2px solid rgba(92,211,255,.65)!important;outline-offset:-2px}.dragging-owned{opacity:.35!important}
 .shop-lock-btn.locked{border-color:rgba(255,215,95,.7);background:rgba(255,215,95,.12)}
 .unit-hud.compact-hud{left:12%;right:12%;top:var(--hud-top,-42px);bottom:auto;z-index:80;display:grid;grid-template-columns:11px minmax(0,1fr);gap:3px;align-items:center;pointer-events:none}.compact-hud .hud-star{font-size:calc(9px + 2pt);line-height:1;text-align:center;text-shadow:0 1px 3px #000,0 0 4px #000}.compact-hud .hud-star.star-1{color:#69b9ff}.compact-hud .hud-star.star-2{color:#c58cff}.compact-hud .hud-star.star-3{color:#ffd75f}.compact-hud .hpbar{height:3px;margin:0;position:relative;z-index:81}.unit{z-index:10}.unit:hover,.unit:focus{z-index:20}.unit .unit-hud{z-index:80}


 /* Gameplay viewport: one screen, no document scrolling. */
 body[data-app-mode="game"]{height:100dvh;min-height:0;overflow:hidden!important;overscroll-behavior:none}
 body[data-app-mode="game"] .app{position:fixed;inset:0;width:100%;max-width:none!important;height:100dvh;min-height:0;margin:0!important;padding:56px 10px 225px!important;overflow:hidden!important}
 body[data-app-mode="game"] #unitInspector{display:none!important}
 body[data-app-mode="game"] .topbar,
 body[data-app-mode="game"] .team-builder,
 body[data-app-mode="game"] .dev-rail,
 body[data-app-mode="game"] .meters,
 body[data-app-mode="game"] footer,
 body[data-app-mode="game"] .arena-top,
 body[data-app-mode="game"] .arena-card>.hint{display:none!important}
 body[data-app-mode="game"] main{display:block!important;width:100%;height:100%;min-height:0;margin:0!important;padding:0!important;overflow:hidden!important}
 body[data-app-mode="game"] .arena-card{width:100%;height:100%;min-height:0;margin:0!important;padding:0!important;border:0!important;background:transparent!important;overflow:hidden!important}
 body[data-app-mode="game"] .game-board-row{width:min(1240px,100%);height:100%;max-height:100%;min-height:0;margin:0 auto!important;align-items:stretch!important}



 body[data-app-mode="game"] .current-synergy-panel{max-height:100%!important;overflow:auto!important;overscroll-behavior:contain;scrollbar-width:thin}
 #synergyCursorTip{position:fixed!important;max-height:calc(100dvh - 20px)!important;overflow:auto;overscroll-behavior:contain}

 @media(max-height:800px) and (min-width:851px){
  body[data-app-mode="game"] .app{padding-top:50px!important;padding-bottom:205px!important}

  body[data-app-mode="game"] .shop-card{min-height:104px!important;grid-template-rows:60px auto auto!important}
  body[data-app-mode="game"] .shop-card.sold{min-height:104px!important}
  body[data-app-mode="game"] .bench-zone{min-height:62px!important}
  body[data-app-mode="game"] .bench-row{min-height:48px!important}
  body[data-app-mode="game"] .bench-unit{height:48px!important}
  body[data-app-mode="game"] .game-bottom-dock{padding:7px 9px!important;gap:7px!important}
 }
 @media(max-width:850px){
  body[data-app-mode="game"] .app{padding:48px 5px min(45dvh,270px)!important}
  body[data-app-mode="game"] .game-board-row{height:100%;grid-template-rows:auto minmax(0,1fr);gap:4px!important}
  body[data-app-mode="game"] .current-synergy-panel{max-height:58px!important;overflow-x:auto!important;overflow-y:hidden!important}



 }

 /* Cross-device polish: collapsible dock, readable controls, lighter typography. */
 .game-bottom-dock{transition:transform .18s ease}.dock-toggle{position:absolute;right:10px;top:-31px;height:31px;padding:0 12px;border:1px solid rgba(255,255,255,.18);border-bottom:0;border-radius:8px 8px 0 0;background:rgba(12,14,20,.97);color:inherit;font:inherit;font-size:calc(.72rem + 2pt);font-weight:500;white-space:nowrap;cursor:pointer}.game-bottom-dock.collapsed{transform:translate(-50%,calc(100% - 7px));pointer-events:none}.game-bottom-dock.collapsed .dock-toggle{pointer-events:auto;top:-31px}.game-bottom-dock b,.game-bottom-dock strong,.shop-name,.round-hud b,.round-hud strong,#unitInspector b,#unitInspector strong,.inspect-stats b{font-weight:600!important}.dock-credit,.credit-wallet b{font-weight:600!important}.dock-actions{flex-wrap:nowrap}.reroll-btn,.shop-lock-btn,.mastery-buy{white-space:nowrap;word-break:keep-all;min-width:max-content}.reroll-btn span,.mastery-buy span{white-space:nowrap}.shop-name{font-weight:600!important}.shop-meta{font-weight:400}.bench-head b{font-weight:500!important}
 .unit-hud.compact-hud{left:21%;right:21%;grid-template-columns:10px minmax(0,1fr);gap:3px}.compact-hud .hpbar{height:5px!important;border-radius:999px}.compact-hud .hud-star{font-weight:500}
 @media(max-width:850px){.game-bottom-dock{grid-template-columns:1fr;max-height:min(45dvh,270px);overflow-y:auto;overscroll-behavior:contain}.dock-side,.dock-mastery{min-width:0}.dock-actions{flex-wrap:nowrap}.dock-shop{grid-template-columns:repeat(5,minmax(76px,1fr));overflow-x:auto;overflow-y:hidden}.bench-row{grid-template-columns:repeat(8,58px);overflow-x:auto;overflow-y:hidden}.round-hud{grid-template-columns:minmax(0,1fr) 104px minmax(0,1fr);gap:7px}.round-center strong{font-size:calc(1.05rem + 2pt)}.round-side-line{gap:3px}.round-side-line b{font-size:calc(.72rem + 2pt)}.round-side-line strong{font-size:calc(.9rem + 2pt)}}
 `;document.head.appendChild(style);
 const panel=document.createElement('section');panel.id='roundModePanel';const eco=document.createElement('section');eco.id='gameEconomyPanel';const anchor=board?.parentElement||document.body;document.body.appendChild(panel);anchor.insertBefore(eco,board||anchor.firstChild);renderRoundUI();renderGameEconomy();
}
// R1~R6 are fully scheduled. R7+ currently use a temporary duel fallback,
// not the future weighted special-round scheduler.
function liveRoundKind(round){
 const labels={farm:'파밍',pvp:'결투',supply:'보급',shop:'상점',auction:'경매',boss:'보스',experiment:'번외 실험',selection:'선점'};
 const game=window.LIVEMultiplayer?.getRoom?.()?.game;if(game?.trainingKinds)return labels[game.trainingKinds[round]]||'훈련 완료';const order=game?.schedule;
 if(order&&[7,9,11,13,15].includes(round))return labels[order[(round-7)/2]]||'특수';
 const known={1:'파밍',2:'결투',3:'파밍',4:'결투',5:'보급',6:'결투',10:'파밍'};return known[round]||'결투';
}
function phaseLabel(){if([1,3,10].includes(roundState.round)&&roundState.phase==='combat')return '파밍 전투';return {idle:'대기',prep:'준비',augment:'인퓨전 선택','augment-sync':'에셋 동기화',combat:'전투',result:'결과',finished:'게임 종료'}[roundState.phase]||roundState.phase}
// M10-08: scene mode is derived from the authoritative round state, never from card/DOM state.
function liveSceneForRound(){
 if(appMode!=='game'||!roundState.active)return 'idle';
 if(['prep','supply','special','augment'].includes(roundState.phase))return 'formation';
 if(roundState.phase==='combat'||roundState.phase==='result'){
  const kind=window.LIVEMultiplayer?.getRoom?.()?.game?.kind||([1,3,10].includes(roundState.round)?'farm':'pvp');
  // Special-round result screens are events, not fake PvP duels.
  if(!['pvp','farm','boss'].includes(kind))return 'formation';
  return kind==='farm'?'farm':kind==='boss'?'boss':'duel';
 }
 return 'event';
}
function syncBoardPresentation(){
 const presentationKey=[appMode,roundState.active,roundState.phase,roundState.round,liveSceneForRound()].join(':');
 if(syncBoardPresentation._key===presentationKey)return;syncBoardPresentation._key=presentationKey;
 document.body.dataset.liveScene=liveSceneForRound();document.body.dataset.liveHudPhase=appMode==='game'&&roundState.active?roundState.phase:'idle';
 if(!board)return;
 const prep=appMode==='game'&&roundState.active&&( ['prep','intro','supply','special','augment','augment-sync'].includes(roundState.phase)||(roundState.phase==='result'&&liveSceneForRound()==='formation'));
 boardView.setFormation(prep);
 document.body.classList.toggle('formation-phase',prep);
 const legend=document.querySelector('.arena-top .legend');if(legend)legend.style.display=prep?'none':'';
 const hint=document.querySelector('.arena-card .hint');if(hint)hint.textContent=prep?(roundState.round===1?'1라운드 파밍 준비 · 내 진영 3×3 편성 · 상점 구매 후 준비 완료':'내 진영 3×3 편성 · 드래그로 배치 / 교환 · 전투 시작 시 3×6으로 결합'):'양 팀 3×3 결합 전장 · 전투/QA는 3×6';
 renderCurrentSynergyPanel();
}

// M8-09: game-stage top bar controls persist when the status content is collapsed.
let m809TopCollapsed=false;
function m809TopButtons(live){
 const kind=live?.phase==='special'?live?.specialType:null;
 const control=kind==='shop'?['market','거래 상점']:kind==='auction'?['auction','경매']:kind==='selection'?['selection','선점']:null;
 const button=control?`<button type="button" data-m809-toggle="${control[0]}" aria-label="${control[1]} 열기 또는 접기">${control[1]} ${control[0]==='market'?(liveMarketCollapsed?'열기':'접기'):control[0]==='auction'?(liveAuctionCollapsed?'열기':'접기'):(m809SelectionCollapsed?'열기':'접기')}</button>`:'';
 return `<nav class="m11-round-controls" aria-label="라운드 UI 제어"><button type="button" data-m809-toggle="top" aria-expanded="${!m809TopCollapsed}">${m809TopCollapsed?'상단 바 열기 ▾':'상단 바 접기 ▴'}</button>${button}</nav>`;
}
function m809TopClick(e){const scout=e.target.closest('[data-scout-slot]');if(scout){liveOpenScouting(Number(scout.dataset.scoutSlot));return;}const action=e.target.closest('[data-m809-toggle]')?.dataset.m809Toggle;if(!action)return;
 if(action==='top'){m809TopCollapsed=!m809TopCollapsed;const p=document.querySelector('#roundModePanel');if(p)window.LIVEHudMotion.foldTop(p,m809TopCollapsed);const btn=p?.querySelector('[data-m809-toggle="top"]');if(btn){btn.textContent=m809TopCollapsed?'상단 바 열기 ▾':'상단 바 접기 ▴';btn.setAttribute('aria-expanded',String(!m809TopCollapsed))}return}
 if(action==='market')document.querySelector('#liveMarketToggle')?.click();
 if(action==='auction')document.querySelector('#liveAuctionToggle')?.click();
 if(action==='selection'){m809SelectionCollapsed=!m809SelectionCollapsed;document.querySelector('#liveSelectionPanel')?.classList.toggle('m809-collapsed',m809SelectionCollapsed)}
 const net=window.LIVEMultiplayer?.getRoom()?.game;const p=document.querySelector('#roundModePanel');if(net&&p){const nav=p.querySelector('.m11-round-controls');if(nav)nav.outerHTML=m809TopButtons(net)}
}

// Displays the actual server-confirmed selection IDs. M9-01 does not yet apply any effect.
function m904StarBadge(star){const n=Math.max(1,Math.min(3,Number(star)||1));return `<span class="m904-stars star-${n}" aria-label="${n}성">${Array.from({length:n},()=>'<i aria-hidden="true">★</i>').join('')}</span>`;}
function infusionIcon(id,cls=''){return /^(?:[GB]\d{3}|P\d{2})$/.test(String(id))?`<img class="m1113-infusion-icon ${cls}" src="assets/infusions/${id}.png" alt="" loading="lazy" decoding="async" draggable="false">`:'';}
function m901OwnedAugmentHud(){
 const live=window.LIVEMultiplayer?.getRoom?.(),me=live?.players?.find(p=>p.id===window.LIVEMultiplayer?.getPlayerId?.());
 const owned=me?.augments||[];if(!live?.started||!owned.length)return '';
 const colors={gray:'1단계',blue:'2단계',purple:'3단계'};
 return `<div class="m901-owned-augments" aria-label="보유 인퓨전"><b>보유 인퓨전 ${owned.length}/3</b>${owned.map(a=>`<span tabindex="0" class="m904-infusion-tip ${esc(a.tier)}" data-infusion-id="${esc(a.id)}" data-infusion-help="${esc((window.LIVEInfusionText?.explain?.(a)||a.description||a.detail||window.LIVEFormalText.infusion(a)))}">${infusionIcon(a.id)}${esc(colors[a.tier]||a.tier)} · ${esc(a.name)}</span>`).join('')}<small>회색·파랑·보라 인퓨전 효과 적용</small></div>`;
}
function m1010InfusionSummary(card,detail){
 // Individual, manually edited 131-card summary; never hide numbers or conditions.
 return window.LIVEInfusionText?.summary?.(card)||String(detail||card?.description||'효과 정보가 없습니다.');
}
function m904BindInfusionTips(){
 if(document.body.dataset.m904InfusionBound)return;document.body.dataset.m904InfusionBound='1';
 let hovered=null,focused=null,shift=false,lastX=0,lastY=0;
 const tip=()=>{let el=document.getElementById('m904InfusionTooltip');if(!el){el=document.createElement('div');el.id='m904InfusionTooltip';el.setAttribute('role','tooltip');document.body.appendChild(el)}return el};
 const resolveCard=el=>{const id=el?.dataset.infusionId;return id?(window.LIVEInfusionCatalog||[]).find(c=>c.id===id):null};
 const draw=()=>{
  const el=hovered||focused,t=tip();
  // Selection cards switch their own descriptions with Shift (or touch).
  // Do not cover them with a second, duplicated floating tooltip.
  if(!el||!el.isConnected||el.closest?.('#liveAugmentPanel .m902-infusion-card')){t.hidden=true;return}
  const card=resolveCard(el),fullRaw=el.dataset.infusionHelp|| (card?(window.LIVEInfusionText?.explain?.(card)||card.description||''):'');
  const full=window.LIVEM1007?.polite?.(fullRaw)||window.LIVEFormalText?.formal(fullRaw)||fullRaw;
  const short=m1010InfusionSummary(card,full);
  t.classList.toggle('m910-detailed',shift);
  t.innerHTML=shift?`${infusionIcon(card?.id)}<b>${esc(card?.name||'인퓨전 상세')}</b><small>${window.LIVEInfusionText?.stage(card?.tier)||'효과'}</small><p>${esc(full)}</p><span>Shift를 놓으면 요약으로 돌아갑니다.</span>`:`${infusionIcon(card?.id)}<p>${esc(short)}</p><span>Shift · 상세 설명</span>`;
  t.hidden=false;const r=el.getBoundingClientRect(),x=lastX||r.left,y=lastY||r.bottom;
  t.style.left=Math.max(8,Math.min(innerWidth-t.offsetWidth-8,x+14))+'px';t.style.top=Math.max(8,Math.min(innerHeight-t.offsetHeight-8,y+14))+'px';
 };
 document.addEventListener('pointerover',e=>{const el=e.target.closest?.('[data-infusion-help],[data-infusion-id]');if(el){hovered=el;lastX=e.clientX;lastY=e.clientY;draw()}});
 let pendingTipFrame=0;
 document.addEventListener('pointermove',e=>{if(!hovered||!hovered.isConnected)return;lastX=e.clientX;lastY=e.clientY;
  if(pendingTipFrame)return;pendingTipFrame=requestAnimationFrame(()=>{pendingTipFrame=0;const t=document.querySelector('#m904InfusionTooltip');if(!t||t.hidden)return;t.style.left=Math.max(8,Math.min(innerWidth-t.offsetWidth-8,lastX+14))+'px';t.style.top=Math.max(8,Math.min(innerHeight-t.offsetHeight-8,lastY+14))+'px'})
 });
 document.addEventListener('pointerout',e=>{const el=e.target.closest?.('[data-infusion-help],[data-infusion-id]');if(el&&!el.contains(e.relatedTarget)){hovered=null;draw()}});
 document.addEventListener('focusin',e=>{const el=e.target.closest?.('[data-infusion-help],[data-infusion-id]');if(el){focused=el;draw()}});
 document.addEventListener('focusout',e=>{if(focused&&e.target===focused){focused=null;draw()}});
 document.addEventListener('keydown',e=>{if(e.key==='Shift'&&!shift){shift=true;draw()}});
 document.addEventListener('keyup',e=>{if(e.key==='Shift'){shift=false;draw()}});
 window.addEventListener('blur',()=>{shift=false;hovered=null;focused=null;tip().hidden=true});
}
m904BindInfusionTips();
function renderRoundUI(){
 window.LIVEHudMotion?.syncWallet(appMode==='game'&&roundState.active,{credits:gameState.credits,hp:roundState.hp.A,mastery:gameState.masteryLevel});
 syncBoardPresentation();
 const p=$('#roundModePanel');if(!p)return;document.body.dataset.liveHudPhase=appMode==='game'&&roundState.active?roundState.phase:'idle';if(!p._m1111Folding)p.classList.toggle('m11-round-collapsed',m809TopCollapsed);if(!p.dataset.m809Wired){p.addEventListener('click',m809TopClick);p.dataset.m809Wired='1'}const liveInfo=window.LIVEMultiplayer?.getRoom()?.game,showBoss=liveInfo?.kind==='boss'&&['special','combat','result'].includes(roundState.phase)&&liveInfo?.boss;const pveRound=liveInfo?.kind?liveInfo.kind==='farm':[1,3,10].includes(roundState.round),liveRoom=window.LIVEMultiplayer?.getRoom?.(),scoutSlot=liveInfo?.kind==='pvp'?liveInfo.opponentSlot:null,foe=liveRoom?.players?.find(x=>x.slot===scoutSlot),opp=showBoss?liveInfo.boss.info.name:pveRound?(roundState.phase==='prep'?'파밍 대기':'야생동물'):liveInfo?.kind==='pvp'?(liveInfo.bye?'부전승':foe?.name||'대전 상대 결정 중'):'PLAYER B',oppHp=showBoss?(roundState.phase==='result'?Math.round(100*(liveInfo.boss.personal?.bossHp??liveInfo.boss.info.health)/liveInfo.boss.info.health):100):pveRound?null:roundState.hp.B;
 const seconds=['prep','result','combat','supply','special','augment','augment-sync'].includes(roundState.phase)?Math.max(0,Math.ceil(roundState.remaining)):null;
 const previousEffects=p.querySelector('#m11RoundEffects');const previousReady=p.querySelector('#roundOnlineReady');const previousNotice=p.querySelector('#roundReadyNotice');
 const kind=liveRoundKind(roundState.round);
 const bb=gameState.bossBuffs||{};const bossBonus=[bb.adaptive?`<span title="보스 처치 팀 효과 · 공격력형 공격력 +${bb.adaptive*3}, 스킬형 스킬 증폭 +${bb.adaptive*6}">적응형 공격력 +${bb.adaptive*3} / 스킬 증폭 +${bb.adaptive*6}</span>`:'',bb.defFlat?`<span title="보스 처치 팀 효과 · 모든 아군 방어력 +${bb.defFlat}">방어력 +${bb.defFlat}</span>`:'',bb.wickeline?`<span title="보스 처치 팀 효과 · 아군 실험체별 6초마다 충전, 다음 직접 적중에 추가 스킬 피해 ${bb.wickeline}">6초 충전 · 추가 스킬 피해 ${bb.wickeline}</span>`:''].filter(Boolean).join(' · ');
 const readyPlayer=liveRoom?.players?.find(x=>x.id===window.LIVEMultiplayer?.getPlayerId?.());
 const stableKey=JSON.stringify([appMode,roundState.active,roundState.phase,roundState.round,roundState.hp.A,roundState.hp.B,
   kind,liveInfo?.kind,liveInfo?.phase,liveInfo?.opponentSlot,liveInfo?.bye,liveInfo?.specialType,showBoss,
   readyPlayer?.roundReady,liveInfo?.augment?.selected?.id,foe?.name,scoutSlot,bossBonus,m901OwnedAugmentHud(),livePermanentBuffHud(),
   m809TopCollapsed,liveMarketCollapsed,liveAuctionCollapsed,m809SelectionCollapsed]);
 const regionKind=liveInfo?.kind||({파밍:'farm',결투:'pvp',보급:'supply'}[kind]);
 const regionId=regionKind==='boss'?'lab':regionKind==='pvp'?(liveInfo?.region||ERCombat.pickArenaRegion(liveRoom?.code||'local',roundState.round)):null;
 const regionInfo=ERCombat.ARENA_REGIONS[regionId];
 const regionMarkup=regionInfo&&['prep','combat','result'].includes(roundState.phase)?`<aside id="m11RegionIntel" aria-label="지역 효과"><strong>${roundState.phase==='prep'?'예정 전투 지역':'전투 지역'} · ${esc(regionInfo.name)}</strong><span>${esc(regionInfo.detail)}</span></aside>`:'';
 const regionKey=stableKey+JSON.stringify([regionId,regionInfo?.detail]);
 const clock=liveRoom?.training&&roundState.phase==='prep'&&!liveInfo?.earlyEndsAt?'훈련':seconds===null?'—':`${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
 if((p._m1010Key===regionKey||p._m1111Folding)&&p.querySelector('.m11-round-time')){
   const centerEl=p.querySelector('.m11-round-time');if(centerEl.textContent!==clock)centerEl.textContent=clock;return;
 }
 p._m1010Key=regionKey;
 const phaseName=roundState.phase==='combat'?(showBoss?'보스 교전':pveRound?'파밍':'결투'):phaseLabel();
 const opponent=roundState.phase==='prep'?`<small>다음 라운드</small><b>R${roundState.round+1} · ${liveRoundKind(roundState.round+1)}</b>`:pveRound&&!showBoss?'<small>상대</small><b>야생동물</b>':`<small>상대</small><b>${esc(opp)}${oppHp==null?'':' · '+oppHp}</b>`;
 p.innerHTML=`<div class="m11-round-face"><div class="m11-round-side"><small>현재 R${roundState.round}</small><b>${esc(kind)}</b></div><div class="m11-round-core"><small>${roundState.round}라운드 · ${esc(phaseName)}</small><strong class="m11-round-time">${clock}</strong></div><div class="m11-round-side m11-round-next" ${Number.isInteger(scoutSlot)&&roundState.phase!=='prep'?`data-scout-slot="${scoutSlot}" role="button" tabindex="0"`:''}>${opponent}</div></div><div class="m11-round-command"><div class="round-actions">${roundState.active&&roundState.phase==='prep'?(window.LIVEMultiplayer?.getRoom()?.started?`<button class="m11-ready" id="roundOnlineReady">${window.LIVEMultiplayer.getRoom().players.find(x=>x.id===window.LIVEMultiplayer.getPlayerId())?.roundReady?'준비 취소':(liveInfo?.augment&&!liveInfo.augment.selected?'인퓨전 선택 후 준비 완료':'준비 완료')}</button>`:''):''}</div>${m809TopButtons(liveInfo)}</div>${regionMarkup}`;
 let effects=previousEffects||document.getElementById('m11RoundEffects');if(!effects){effects=document.createElement('aside');effects.id='m11RoundEffects';}p.querySelector('.m11-round-command').appendChild(effects);
 const effectMarkup=[bossBonus?`<div class="m11-boss-effects">보스 효과 · ${bossBonus}</div>`:'',livePermanentBuffHud(),m901OwnedAugmentHud()].filter(Boolean).join('');
 if(effects._markup!==effectMarkup){effects._markup=effectMarkup;effects.innerHTML=effectMarkup?`<details><summary>보유 효과 · 인퓨전</summary><div>${effectMarkup}</div></details>`:'';}effects.hidden=!effectMarkup;

 if(!window.LIVEMultiplayer?.getRoom()?.started)liveUpdateHpStandings({hp:[roundState.hp.A,roundState.hp.B]},[{slot:0,name:'나'},{slot:1,name:'상대'}],0);
 const newlyRenderedReady=p.querySelector('#roundOnlineReady');
 if(previousReady&&newlyRenderedReady){if(previousReady.dataset.pending!=='1'){previousReady.textContent=newlyRenderedReady.textContent;previousReady.disabled=!!(liveInfo?.augment&&!liveInfo.augment.selected);}newlyRenderedReady.replaceWith(previousReady)}
 else if(newlyRenderedReady){
  newlyRenderedReady.disabled=!!(liveInfo?.augment&&!liveInfo.augment.selected);
  newlyRenderedReady.addEventListener('click',async()=>{
   if(newlyRenderedReady.dataset.pending==='1')return;
   const net=window.LIVEMultiplayer?.getRoom(),me=net?.players.find(x=>x.id===window.LIVEMultiplayer.getPlayerId());
   const target=!me?.roundReady;const notice=document.querySelector('#roundReadyNotice');if(notice)notice.textContent=''; newlyRenderedReady.dataset.pending='1';newlyRenderedReady.disabled=true;newlyRenderedReady.setAttribute('aria-busy','true');
   newlyRenderedReady.textContent=target?'준비 완료 전송 중…':'준비 취소 전송 중…';
   try{await window.LIVEMultiplayer.setRoundReady(target)}catch(e){$('#status').textContent=e.message;newlyRenderedReady.title=e.message;const notice=document.querySelector('#roundReadyNotice');if(notice)notice.textContent=e.message;}
   finally{newlyRenderedReady.dataset.pending='0';newlyRenderedReady.disabled=!!(window.LIVEMultiplayer?.getRoom()?.game?.augment&&!window.LIVEMultiplayer.getRoom().game.augment.selected);newlyRenderedReady.removeAttribute('aria-busy');p._m1010Key=null;renderRoundUI();}
  });
 }

 if(p.querySelector('#roundOnlineReady')){const notice=previousNotice||document.createElement('small');notice.id='roundReadyNotice';notice.setAttribute('role','status');p.querySelector('.round-actions').append(notice);}
}
function m909DisplayStat(text){return String(text||'').replace(/\bATK\b/g,'공격력').replace(/\bAMP\b/g,'스킬 증폭').replace(/\bAS\b/g,'공격속도').replace(/\bDEF\b/g,'방어력').replace(/\bEXP\b/g,'경험치').replace(/\bHP\b/g,'체력').replace(/\bCD\b/g,'재사용 대기시간').replace(/\bCC\b/g,'행동불능').replace(/\bRaw\b/g,'계산 전 피해');}
function m910Effect(t){return window.LIVEFormalText?.formal(m909DisplayStat(t))||m909DisplayStat(t)}
function creditHtml(amount,cls='credit-price'){
 return `<span class="${cls}"><img src="assets/ui/credit.png?v=m608" alt="크레딧"><b>${Number(amount)||0}</b></span>`;
}
function characterPortrait(r,cls='econ-portrait'){
 if(!r)return `<span class="${cls} fallback">?</span>`;
 const name=esc(displayName(r)),initial=esc(displayName(r).slice(0,1));
 const fixed=cls==='shop-portrait'||cls==='bench-portrait';
 const path=fixed?`assets/m10/shop-portraits/${encodeURIComponent(r.id)}.webp`:r.asset?.sd;
 const attrs=fixed?'class="m1004-card-portrait"':`data-alpha-normalize="1" data-face-id="${esc(r.id)}"`;
 return path?`<span class="${cls}"><img ${attrs} src="${esc(path)}" alt="${name}" loading="eager" decoding="async" draggable="false" onerror="this.parentElement.classList.add('fallback');this.parentElement.textContent='${initial}'"></span>`:`<span class="${cls} fallback">${initial}</span>`;
}
function alphaBounds(img){
 const key=img.currentSrc||img.src;if(alphaBoundsCache.has(key))return alphaBoundsCache.get(key);if(!img.naturalWidth||!img.naturalHeight)return null;
 try{
  const ow=img.naturalWidth,oh=img.naturalHeight,w=Math.min(240,ow),h=Math.max(1,Math.round(oh*w/ow));
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,w,h);
  const d=x.getImageData(0,0,w,h).data;let minX=w,minY=h,maxX=-1,maxY=-1,total=0,weightedX=0;const rowCount=new Uint16Array(h);
  for(let yy=0;yy<h;yy++)for(let xx=0;xx<w;xx++){const a=d[(yy*w+xx)*4+3];if(a>12){if(xx<minX)minX=xx;if(xx>maxX)maxX=xx;if(yy<minY)minY=yy;if(yy>maxY)maxY=yy;total+=a;weightedX+=a*xx;rowCount[yy]++}}
  let headSum=0,headWeightedX=0;
   const yCap=minY+Math.max(1,(maxY-minY)*.27);
   for(let yy=minY;yy<=yCap;yy++)for(let xx=0;xx<w;xx++){const a=d[(yy*w+xx)*4+3];if(a>16){headSum+=a;headWeightedX+=a*xx}}
   const scaleX=ow/w,scaleY=oh/h,centerX=total>0?(weightedX/total+.5)*scaleX:ow/2;
   const headCenterX=headSum?((headWeightedX/headSum)+.5)*scaleX:centerX;
   let headTop=minY;for(let yy=minY;yy<=minY+(maxY-minY)*.4;yy++){if(rowCount[yy]>=(maxX-minX+1)*.25){headTop=yy;break}}
   const headCenterY=(headTop+(maxY-minY)*.085)*scaleY;
  const b=maxX<0?{minX:0,minY:0,maxX:ow-1,maxY:oh-1,centerX:ow/2,headCenterX:ow/2,headCenterY:oh*.19}:{minX:minX*scaleX,minY:minY*scaleY,maxX:Math.min(ow-1,(maxX+1)*scaleX-1),maxY:Math.min(oh-1,(maxY+1)*scaleY-1),centerX,headCenterX,headCenterY};
  alphaBoundsCache.set(key,b);return b;
 }catch(e){return null}
}
function normalizePortraitImage(img){
 if(!img.isConnected||!img.complete||!img.naturalWidth)return;
 const box=img.parentElement,b=alphaBounds(img);if(!box||!b)return;
 const W=box.clientWidth,H=box.clientHeight;if(!W||!H)return;
 const bw=b.maxX-b.minX+1,bh=b.maxY-b.minY+1;
 if(!Number.isFinite(bw)||!Number.isFinite(bh)||bw<=0||bh<=0)return;
 const closeup=box.classList.contains('shop-portrait')||box.classList.contains('bench-portrait');
 const scale=closeup?Math.max(W*.90/(bw*.60),H*.82/(bh*.26)):Math.min(W*.88/bw,H*.94/bh);
 if(!Number.isFinite(scale)||scale<=0)return;
 // Explicit anchors for illustrations whose weapons/hats are above or beside the face.
 const faceAnchors={silvia:[.56,.16],abigail:[.57,.21],marcus:[.60,.205],rozzi:[.52,.17]};
 const anchor=closeup?faceAnchors[img.dataset.faceId]:null;
 const visualCenter=closeup?(anchor?img.naturalWidth*anchor[0]:(b.headCenterX||b.centerX)):(b.centerX||b.minX+bw/2);
 const faceY=anchor?img.naturalHeight*anchor[1]:(b.headCenterY||b.minY+bh*.1);
 const width=img.naturalWidth*scale,height=img.naturalHeight*scale,left=W/2-visualCenter*scale,top=closeup?H*.52-faceY*scale:H-(b.maxY+1)*scale;
 if(![width,height,left,top].every(Number.isFinite))return;
 img.style.width=`${width}px`;img.style.height=`${height}px`;img.style.left=`${left}px`;img.style.top=`${top}px`;img.dataset.alphaReady='1';
}
function positionUnitHud(img){
 if(!img.isConnected||!img.complete||!img.naturalWidth)return;
 const unit=img.closest('.unit'),slot=img.closest('.sd-slot'),b=alphaBounds(img);if(!unit||!slot||!b)return;
 const ir=img.getBoundingClientRect(),ur=unit.getBoundingClientRect();if(!ir.width||!ir.height)return;
 const scaleY=Math.min(img.clientWidth/img.naturalWidth,img.clientHeight/img.naturalHeight);const footGap=byId[unit.dataset.inspectCharacter]?.pveOnly?Math.max(0,img.naturalHeight-1-b.maxY)*scaleY:0;img.style.setProperty('--m1111-foot-gap',`${footGap/Math.max(1,img.clientHeight)*100}%`);const opaqueTop=img.clientHeight-img.naturalHeight*scaleY+b.minY*scaleY+footGap;
 const top=Math.max(-18,opaqueTop-9);unit.style.setProperty('--hud-top',`${Math.round(top)}px`);
}
function normalizeVisuals(root=document){
 root.querySelectorAll?.('img[data-alpha-normalize]').forEach(img=>{const run=()=>normalizePortraitImage(img);img.complete?requestAnimationFrame(run):img.addEventListener('load',()=>requestAnimationFrame(run),{once:true})});
 root.querySelectorAll?.('.sd-image').forEach(img=>{const run=()=>positionUnitHud(img);img.complete?requestAnimationFrame(run):img.addEventListener('load',()=>requestAnimationFrame(run),{once:true})});
}
function renderCurrentSynergyPanel(){
 let panel=document.querySelector('#currentSynergyPanel');
 const scene=liveSceneForRound(),combat=['duel','farm','boss'].includes(scene);
 if(appMode!=='game'||!roundState.active||!(scene==='formation'||combat)){panel?.remove();return}
 const shell=document.querySelector('.board-shell');if(!shell)return;
 let row=shell.closest('.game-board-row');
 if(!row){row=document.createElement('div');row.className='game-board-row';shell.parentElement.insertBefore(row,shell);row.appendChild(shell)}
 if(!panel){panel=document.createElement('aside');panel.id='currentSynergyPanel';panel.className='current-synergy-panel';document.body.appendChild(panel)}
 panel.classList.remove('m1010-battle-synergy');
 const markup=`<span class="current-synergy-title">${combat?'전투 시너지':'시너지'}</span>${synergySummary('A')}${roundState.phase==='prep'?m910ShopFocusUi():''}<div class="m7-round-states" title="라운드 간 누적 상태">잠입 ${gameState.infiltration||0}/5 · 탐색 ${gameState.exploration?.stacks||0}/10</div>`;
 if(panel._m1111FocusClosing&&roundState.phase==='prep')return;
 if(panel._content!==markup){const focused=panel.querySelector('.m1111-focus-search')===document.activeElement;panel._content=markup;panel.innerHTML=markup;bindSynergyTooltips(panel);m910BindShopFocus(panel);if(focused)panel.querySelector('.m1111-focus-search')?.focus({preventScroll:true})}
}
function rolePlacementColumns(role){
 if(role==='탱커')return [2];
 if(role==='전사'||role==='근거리 스킬')return [1,2];
 if(role==='원거리 평타'||role==='원거리 스킬')return [0,1];
 if(role==='암살자'||role==='서포터')return [0,1,2];
 return [];
}
function showRolePlacementHints(role){
 clearRolePlacementHints();
 const cols=rolePlacementColumns(role);if(!cols.length)return;
 document.body.classList.add('role-placement-preview');
 board?.setAttribute('data-role-preview',role);
 boardView.cells().forEach(cell=>{const x=+cell.dataset.x;if(x<=2&&cols.includes(x))cell.classList.add('role-synergy-zone')});window.LIVEBoardOverlay?.refresh();
}
function clearRolePlacementHints(){
 document.body.classList.remove('role-placement-preview');
 board?.removeAttribute('data-role-preview');
 board?.querySelectorAll('.role-synergy-zone').forEach(cell=>cell.classList.remove('role-synergy-zone'));window.LIVEBoardOverlay?.refresh();
}
function moveOwnedToPosition(uid,position){
 if(appMode!=='game'||roundState.phase!=='prep'||!position)return false;const o=gameState.owned.find(x=>x.uid===uid);if(!o)return false;const local=LIVEBoardView.globalToLocal('A',position.x,position.y);if(!local)return false;const {x:gx,y}=local;let entry=teams.A.find(e=>e.ownedId===uid),occupied=teams.A.find(e=>e!==entry&&e.x===gx&&e.y===y);
 if(isOnlineMatch()){if(occupied)return onlineEconomyAction('swap',{uid,otherUid:occupied.ownedId});if(entry?.x===gx&&entry?.y===y)return true;return onlineEconomyAction('deploy',{uid,x:gx,y});}
 if(!entry&&teams.A.length>=m907TeamLimit('A')&&!occupied){gameState.message='전장에는 최대 3명까지 배치할 수 있습니다.';renderGameEconomy();return false}
 m1015CapturePlacementOrigins();
 if(!entry){entry={characterId:o.characterId,star:o.star,x:gx,y,ownedId:o.uid};if(occupied){const old=gameState.owned.find(x=>x.uid===occupied.ownedId);if(old)old.location='bench';teams.A.splice(teams.A.indexOf(occupied),1)}teams.A.push(entry);o.location='board'}else if(occupied){const ox=entry.x,oy=entry.y;entry.x=gx;entry.y=y;occupied.x=ox;occupied.y=oy}else{entry.x=gx;entry.y=y}reset();renderGameEconomy();return true
}
const OWNED_DRAG_THRESHOLD=10;
function clearOwnedDrag(){document.querySelector('#liveMarketDrop')?.classList.remove('is-dragover');
 if(ownedPointerDrag){if(ownedPointerDrag.paintFrame)cancelAnimationFrame(ownedPointerDrag.paintFrame);ownedPointerDrag.hoverTarget?.classList.remove('drag-target');ownedPointerDrag.source?.classList.remove('dragging-owned');ownedPointerDrag.ghost?.remove()}document.querySelectorAll('.drag-ghost').forEach(e=>e.remove());document.querySelectorAll('.drag-target').forEach(e=>e.classList.remove('drag-target'));document.body.classList.remove('shop-sell-active');clearRolePlacementHints();ownedPointerDrag=null;
}
function startOwnedPointerDrag(ev){
 const d=ownedPointerDrag;if(!d||d.started)return;const o=gameState.owned.find(x=>x.uid===d.uid),r=o&&byId[o.characterId];if(!o||!r){clearOwnedDrag();return}const ghost=document.createElement('div');ghost.className='drag-ghost';ghost.innerHTML=r.asset?.sd?`<img src="${esc(r.asset.sd)}" alt="">`:`<b>${esc(displayName(r))}</b>`;document.body.appendChild(ghost);d.ghost=ghost;d.started=true;d.source.classList.add('dragging-owned');liveBeep('pick');showRolePlacementHints(r.role);d.source.setPointerCapture?.(ev.pointerId);
}
function beginOwnedPointerDrag(ev,uid,source){
 if(ev.target.closest?.('.live-equip-slots'))return;
 if(appMode!=='game'||!(roundState.phase==='prep'||(roundState.phase==='special'&&liveMarketVisible()))||ev.button>0)return;const o=gameState.owned.find(x=>x.uid===uid),r=o&&byId[o.characterId];if(!o||!r)return;clearOwnedDrag();ownedPointerDrag={uid,source,ghost:null,pointerId:ev.pointerId,role:r.role,startX:ev.clientX,startY:ev.clientY,started:false};document.addEventListener('pointermove',moveOwnedPointerDrag,{passive:false});document.addEventListener('pointerup',endOwnedPointerDrag,{once:true});document.addEventListener('pointercancel',cancelOwnedPointerDrag,{once:true});
}
function moveOwnedPointerDrag(ev){
 const d=ownedPointerDrag;if(!d||ev.pointerId!==d.pointerId)return;
 if(!d.started){if(Math.hypot(ev.clientX-d.startX,ev.clientY-d.startY)<OWNED_DRAG_THRESHOLD)return;startOwnedPointerDrag(ev);if(!ownedPointerDrag?.started)return}
 ev.preventDefault();d.latestX=ev.clientX;d.latestY=ev.clientY;
 if(d.paintFrame)return;
 d.paintFrame=requestAnimationFrame(()=>{
  d.paintFrame=null;if(ownedPointerDrag!==d||!d.ghost)return;
  const x=d.latestX,y=d.latestY;
  d.ghost.style.transform=`translate3d(${x}px,${y}px,0) translate(-50%,-55%)`;
  const hit=boardView.hitAt(x,y),shop=hit?.closest('.dock-shop'),bench=hit?.closest('.bench-zone'),cell=boardView.cellFromPoint(x,y,hit),market=hit?.closest('#liveMarketDrop');
  const target=market&&liveMarketVisible()?market:shop||bench||(+cell?.dataset?.x<=2?cell:null);window.LIVEHudMotion?.ghost(d.ghost,target===cell?cell:null);
  if(d.hoverTarget!==target){d.hoverTarget?.classList.remove('drag-target');d.hoverTarget=target;if(target&&!market)target.classList.add('drag-target')}
  document.body.classList.toggle('shop-sell-active',!!shop&&!market);
  document.querySelector('#liveMarketDrop')?.classList.toggle('is-dragover',!!market&&liveMarketVisible());
  if(shop){const o=gameState.owned.find(o=>o.uid===d.uid),r=o&&byId[o.characterId];shop.dataset.sellHint=r?`판매 +${sellRefund(o,r)}`:''}
 });
}
function endOwnedPointerDrag(ev){
 if(!ownedPointerDrag||ev.pointerId!==ownedPointerDrag.pointerId)return;const d=ownedPointerDrag;document.removeEventListener('pointermove',moveOwnedPointerDrag);if(!d.started){clearOwnedDrag();return}ev.preventDefault();const uid=d.uid,hit=boardView.hitAt(ev.clientX,ev.clientY),shop=hit?.closest('.dock-shop'),bench=hit?.closest('.bench-zone'),cell=boardView.cellFromPoint(ev.clientX,ev.clientY,hit);if(shop||bench||cell)liveBeep('drop');if(liveMarketVisible()&&hit?.closest('#liveMarketDrop'))liveSetMarketDraft('unit',uid);else if(roundState.phase==='prep'){if(shop)sellOwned(uid);else if(bench)benchOwned(uid);else if(cell)moveOwnedToPosition(uid,boardView.coord(cell))}clearOwnedDrag();
}
function cancelOwnedPointerDrag(){document.removeEventListener('pointermove',moveOwnedPointerDrag);clearOwnedDrag()}
let shopPointerDrag=null;
function bindShopPointerDrag(root){
 root.querySelectorAll('[data-buy]').forEach(el=>{
  el.addEventListener('pointerdown',ev=>{
   if(ev.button!==0||roundState.phase!=='prep'||el.disabled||ev.target.closest('.shop-synergy-chip,.shop-aff-chip')||shopPointerDrag)return;
   const index=Number(el.dataset.buy),id=el.dataset.inspectCharacter,r=byId[id];if(!r||gameState.shop[index]!==id)return;
   const d={pointerId:ev.pointerId,index,id,x:ev.clientX,y:ev.clientY,ghost:null,target:null};shopPointerDrag=d;
   const move=e=>{if(e.pointerId!==d.pointerId)return;if(!d.ghost){if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<OWNED_DRAG_THRESHOLD)return;d.ghost=document.createElement('div');d.ghost.className='drag-ghost';d.ghost.innerHTML=r.asset?.sd?`<img src="${esc(r.asset.sd)}" alt="">`:`<b>${esc(displayName(r))}</b>`;document.body.appendChild(d.ghost);showRolePlacementHints(r.role);liveBeep('pick');}e.preventDefault();d.ghost.style.transform=`translate3d(${e.clientX}px,${e.clientY}px,0) translate(-50%,-55%)`;const hit=boardView.hitAt(e.clientX,e.clientY),cell=boardView.cellFromPoint(e.clientX,e.clientY,hit),target=hit?.closest('.bench-zone')||(cell&&+cell.dataset.x<=2?cell:null);window.LIVEHudMotion?.ghost(d.ghost,target===cell?cell:null);if(d.target!==target){d.target?.classList.remove('drag-target');d.target=target;target?.classList.add('drag-target');}};
   const cleanup=()=>{document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',end);document.removeEventListener('pointercancel',cancel);d.ghost?.remove();d.target?.classList.remove('drag-target');clearRolePlacementHints();shopPointerDrag=null;};
   const cancel=e=>{if(e.pointerId===d.pointerId)cleanup();};d.cancel=cleanup;
   const end=e=>{if(e.pointerId!==d.pointerId)return;const dragged=!!d.ghost,hit=boardView.hitAt(e.clientX,e.clientY),cell=boardView.cellFromPoint(e.clientX,e.clientY,hit),bench=hit?.closest('.bench-zone');cleanup();if(!dragged)return;e.preventDefault();el._m11SuppressClick=true;setTimeout(()=>{el._m11SuppressClick=false},250);if(gameState.shop[index]!==id)return;if(bench)buyShop(index,id);else if(cell)buyShopToBoard(index,id,boardView.coord(cell));};
   document.addEventListener('pointermove',move,{passive:false});document.addEventListener('pointerup',end);document.addEventListener('pointercancel',cancel);
  });
 });
}
function bindOwnedPointerDrag(root){root?.querySelectorAll('[data-owned-drag]').forEach(el=>el.addEventListener('pointerdown',ev=>beginOwnedPointerDrag(ev,+el.dataset.ownedDrag,el)))}
function bindEconomyInspect(root){
 root?.querySelectorAll('[data-inspect-character]').forEach(el=>{
  const r=byId[el.dataset.inspectCharacter]; if(!r)return;
  const star=+(el.dataset.inspectStar||1);
  el.addEventListener('mouseenter',()=>showInspector(null,r,star));
  el.addEventListener('focus',()=>showInspector(null,r,star));
 });
}
function shopSynergyTags(r){
 const affiliations=(r.affiliations||[]).map(name=>synergyChip(name,esc(name),1,'shop-aff-chip'+(m910ShopFocus.has(name)?' m910-favorite':''))).join('');
 return `<span class="shop-synergies">${affiliations}</span>`;
}
function bindShopSynergyTags(root){
 root?.querySelectorAll('.shop-synergy-chip,.shop-aff-chip').forEach(tag=>{
  tag.addEventListener('pointerdown',e=>e.stopPropagation());
  tag.addEventListener('click',e=>{e.preventDefault();e.stopPropagation()});
 });
 bindSynergyTooltips(root);
}
function m7ErebusGrant(){if(!roundState.active||!['prep','combat'].includes(roundState.phase)||gameState.bloodMoonGranted)return;const distinct=new Set(teams.A.filter(e=>byId[e.characterId]?.affiliations?.includes('에레보스')).map(e=>e.characterId));if(distinct.size>=3){gameState.bloodMoonGranted=true;pushItem('혈색반월');gameState.message='에레보스 3 · 혈색반월 획득'}}
function m7InfiltrationAward(count){const n=Math.max(0,Number(count)||0);gameState.infiltration+=n;while(gameState.infiltration>=5){gameState.infiltration-=5;gameState.infiltrationRewards++;pushItem(BASIC_ITEMS[Math.floor(Math.random()*BASIC_ITEMS.length)])} }
function m7TravelAward(region){if(!region||!ERCombat.ARENA_REGIONS[region])return;const e=gameState.exploration;if(e.visited.includes(region))return;if(teams.A.some(x=>x.characterId==='silvia')){e.visited.push(region);e.stacks=Math.min(10,e.stacks+1)}}
// M10-04: displayed online shop prices must match server-authoritative gray discounts.
function m1004ShopPrice(id,base){
 if(!id||!isOnlineMatch())return base;
 const ids=gameState.m1004InfusionIds||[],s=gameState.m1004GrayState||{};
 if(s.buys>0)return base;
 const off=Number(ids.includes('G013'))+Number(ids.includes('G017')&&s.lockedShop)+Number(ids.includes('G036')&&gameState.shop.filter(x=>x===id).length>=2);
 return Math.max(0,base-off);
}
// M10-08: battle and farming have a separate, read-only command deck.
// The shop, bench and mastery controls are not merely disabled: they are absent.
function renderLiveBattleDeck(scene){
 let panel=document.querySelector('#liveBattleDeck');
 if(!['duel','farm','boss'].includes(scene)){panel?.remove();return}
 if(!panel){panel=document.createElement('section');panel.id='liveBattleDeck';panel.setAttribute('aria-label','전투 전황');document.body.appendChild(panel)}
 const net=window.LIVEMultiplayer?.getRoom?.(),g=net?.game;
 const isResult=roundState.phase==='result',isFarm=scene==='farm',isBoss=scene==='boss';
 const foeName=isFarm?'야생동물':isBoss?(g?.boss?.info?.name||'보스'):(g?.bye?'부전승':net?.players?.find(p=>p.slot===g?.opponentSlot)?.name||'상대팀');
 const ally=teams.A.map(u=>`<span class="m1008-unit-chip">${esc(displayName(byId[u.characterId]||{name:u.characterId}))} <small>${'★'.repeat(Math.min(3,Math.max(1,u.star||1)))}</small></span>`).join('')||'<span class="m1008-muted">배치된 아군 없음</span>';
 const foe=teams.B.map(u=>`<span class="m1008-unit-chip">${esc(displayName(byId[u.characterId]||{name:u.characterId}))} <small>${'★'.repeat(Math.min(3,Math.max(1,u.star||1)))}</small></span>`).join('')||(g?.bye?'<span class="m1008-muted">이번 결투는 부전승입니다.</span>':'<span class="m1008-muted">상대 편성을 확인하고 있습니다.</span>');
 const title=isFarm?'파밍 전황':isBoss?'보스 교전':'결투 전황';
 const mode=isFarm?'야생동물 처치 후 보상 정산':isBoss?'보스 처치 결과는 서버에서 확정됩니다.':'양 팀이 자동으로 교전합니다.';
 panel.dataset.mode=scene;
 panel.innerHTML=`<div class="m1008-battle-heading"><small>${roundState.round}라운드 · ${isFarm?'파밍':isBoss?'보스':'결투'}</small><strong>${isResult?title+' · 종료':title}</strong><span>${mode}</span></div><div class="m1008-battle-roster"><div class="m1008-battle-side ally"><header><b>아군</b><span id="m1008AllyCount">${teams.A.length}명</span></header><div class="m1008-battle-chips">${ally}</div></div><div class="m1008-versus">${isFarm?'토벌':isBoss?'교전':'VS'}</div><div class="m1008-battle-side enemy"><header><b>${esc(foeName)}</b><span id="m1008FoeCount">${teams.B.length}명</span></header><div class="m1008-battle-chips">${foe}</div></div></div><div class="m1010-battle-live"><span>교전 시간 <b id="m1010BattleClock">0.0초</b></span><span>아군 누적 피해 <b id="m1010BattleDamage">0</b></span><span>${isResult?'결과 정산 중':'자동 교전 중'}</span></div>`;
 syncLiveBattleDeck();
}
function syncLiveBattleDeck(){
 const panel=document.querySelector('#liveBattleDeck');if(!panel||!panel.isConnected)return;
 const a=document.querySelector('#m1008AllyCount'),b=document.querySelector('#m1008FoeCount');
 const teamA=(units||[]).filter(u=>u.team==='A'&&u.role!=='소환수');
 const teamB=(units||[]).filter(u=>u.team==='B'&&u.role!=='소환수');
 const fmt=(arr,fallback)=>arr.length?`${arr.filter(u=>!u.dead).length}/${arr.length} 생존`:`${fallback}명`;
 if(a)a.textContent=fmt(teamA,teams.A.length);if(b)b.textContent=fmt(teamB,teams.B.length);
 const liveClock=panel.querySelector('#m1010BattleClock');if(liveClock)liveClock.textContent=running?`${time.toFixed(1)}초`:'-';
 const liveDamage=panel.querySelector('#m1010BattleDamage');if(liveDamage)liveDamage.textContent=Math.round(teamA.reduce((sum,u)=>sum+Object.values(u.damage||{}).reduce((t,n)=>t+(Number(n)||0),0),0)).toLocaleString('ko-KR');
}
// M10-17: special rounds retain a read-only view of the actual server-owned assets.
// Never reuse the buy/deploy DOM: those actions are intentionally prep-only.
function m1017RenderStageIntel(){
 const intel=window.LIVEStageIntel;if(!intel)return;
 const net=window.LIVEMultiplayer?.getRoom?.()?.game;
 const phase=roundState.phase,kind=net?.kind||'supply';
 const active=appMode==='game'&&roundState.active&&!!net&&(
  phase==='supply'||(phase==='special'&&net?.specialType!=='shop')||
  (phase==='result'&&!['farm','pvp','boss'].includes(kind)));
 if(!active){intel.clear();return;}
 const owned=(gameState.owned||[]).map(o=>{
  const r=byId[o.characterId],pos=teams.A.find(t=>String(t.ownedId)===String(o.uid));
  return {uid:o.uid,name:r?displayName(r):String(o.characterId),star:Number(o.star)||1,
   role:r?.role||'',location:o.location==='board'?'board':'bench',
   x:pos?.x??o.x,y:pos?.y??o.y,
   equipment:(o.equipment||[]).map(item=>({name:LIVEItems.displayName(item),icon:itemIcon(item)}))};
 });
 const shop=(gameState.shop||[]).map(id=>{
  const r=byId[id];return r?{name:displayName(r),role:r.role||'',
   cost:m1004ShopPrice(id,r.cost),owned:owned.filter(o=>o.name===displayName(r)).length}:null;
 });
 intel.render({phase,kind,specialType:net?.specialType||'',round:roundState.round,
  credits:gameState.credits,level:gameState.masteryLevel,exp:gameState.masteryProgress,
  expMax:masteryExpToNext(),shopLocked:!!gameState.shopLocked,
  benchCapacity:GAME_TEMP.benchSize,items:(gameState.items||[]).map(item=>({name:LIVEItems.displayName(item),icon:itemIcon(item)})),
  owned,shop,pendingItems:Number(gameState.pendingItemCount)||0,pendingUnits:Number(gameState.pendingUnitCount)||0});
}
function renderGameEconomy(){
 renderCurrentSynergyPanel();liveFlushSupplyUnitQueue();
 window.LIVEHudMotion?.syncWallet(appMode==='game'&&roundState.active,{credits:gameState.credits,hp:roundState.hp.A,mastery:gameState.masteryLevel});
 const p=$('#gameEconomyPanel');if(!p)return;let dock=$('#gameBottomDock');if(dock?._m1111Folding&&dock._m1111FoldPhase===roundState.phase)return;
 const scene=liveSceneForRound();
 // The special-round player market still needs the bench drag source.
 const showEconomy=scene==='formation'||(roundState.phase==='special'&&liveMarketVisible());
 if(appMode!=='game'||!showEconomy){
  p.innerHTML='';if(dock)dock.remove();window.LIVEMasteryUI.close();renderLiveBattleDeck(scene);renderItemPanel();m1017RenderStageIntel();return;
 }
 window.LIVEStageIntel?.clear?.();
 renderLiveBattleDeck(scene);
 const prep=roundState.phase==='prep';dock?.classList.toggle('m1111-readonly',!prep);if(prep&&!isOnlineMatch())m7ErebusGrant();
 const shopCards=gameState.shop.map((id,i)=>{if(!id)return `<div class="shop-card sold"><span>판매 완료</span></div>`;const r=byId[id],owned=gameState.owned.filter(o=>o.characterId===id),copyCount=owned.reduce((sum,o)=>sum+3**(o.star-1),0),ownTag=copyCount?`<span class="shop-owned-count" title="보유 실험체 ${owned.length}명 · 합성 재료 환산 ${copyCount}장">보유 ${owned.length}</span>`:'';return `<button type="button" class="shop-card" data-buy="${i}" data-inspect-character="${esc(r.id)}" ${prep?'':'disabled'}>${ownTag}${characterPortrait(r,'shop-portrait')}<span class="shop-name">${esc(displayName(r))}${m910FocusMatches(r).length?'<i class="m910-focus-mark" title="관심 시너지 일치">✦</i>':''}</span><span class="shop-meta"><span class="shop-meta-label"><small class="m11-shop-role ${m910ShopFocus.has(r.role)?'m910-favorite':''}">${esc(r.role)}</small>${shopSynergyTags(r)}</span>${creditHtml(m1004ShopPrice(id,r.cost))}</span></button>`}).join('');
 preloadVisibleCharacters();
  const benchOwned=gameState.owned.filter(o=>o.location==='bench');
 const bench=benchOwned.map(o=>{const r=byId[o.characterId];return `<article class="bench-unit star-${o.star}" data-owned-drag="${o.uid}" tabindex="0" data-inspect-character="${esc(r.id)}" data-inspect-star="${o.star}" title="${esc(displayName(r))} · 드래그해서 배치 / 상점에 놓아 판매">${characterPortrait(r,'bench-portrait')}<span class="m11-bench-name">${esc(displayName(r))}</span><span class="bench-star">${m904StarBadge(o.star)}</span>${equippedSlots(o)}</article>`}).join('')+Array.from({length:Math.max(0,GAME_TEMP.benchSize-benchOwned.length)},()=>'<span class="bench-empty-slot" aria-hidden="true"></span>').join('');
 // 보드/게임 화면에는 설명성 상태 문구를 출력하지 않는다. 전황과 실제 전투 UI만 표시.
 p.innerHTML='';
 if(!dock){dock=document.createElement('section');dock.id='gameBottomDock';dock.className='game-bottom-dock';document.body.appendChild(dock)}dock.classList.toggle('m1111-readonly',!prep);
 const interest=roundInterest(gameState.credits);if(!prep||shopDockCollapsed)window.LIVEMasteryUI.close();
 const max=masteryExpToNext(),prog=Math.min(max||0,gameState.masteryProgress),pct=max?prog/max*100:100;
 const m909ProgressStart=gameState.masteryLevel===m909MasteryLevel?Math.max(0,m909MasteryProgress):0;
 dock.classList.toggle('collapsed',shopDockCollapsed);let nextMarkup=`<button type="button" class="dock-toggle" id="dockToggle" aria-expanded="${shopDockCollapsed?'false':'true'}">${shopDockCollapsed?'상점 열기':'상점 접기'}</button><div class="dock-side"><span class="dock-label">보유 크레딧</span><span class="dock-credit">${creditHtml(gameState.credits,'credit-wallet')}</span><span class="m11-interest">이자 +${interest}C</span><div class="dock-actions"><button class="econ-btn reroll-btn" id="shopReroll" ${prep?'':'disabled'}><span>↻ 리롤</span>${creditHtml(GAME_TEMP.rerollCost)}</button><button class="econ-btn shop-lock-btn ${gameState.shopLocked?'locked':''}" id="shopLock" ${prep?'':'disabled'}>${gameState.shopLocked?'🔒 고정 중':'🔓 상점 고정'}</button></div></div><div class="dock-center"><div class="dock-shop">${shopCards}</div><div class="bench-zone"><div class="bench-head"><span>대기 실험체</span><b>${benchOwned.length}/${GAME_TEMP.benchSize}</b></div><div class="bench-row">${bench}</div>${livePendingSupplyUnits.length?`<div class="supply-bench-queue" role="status">보급 실험체 ${livePendingSupplyUnits.map(o=>esc(displayName(byId[o.characterId]))+' ★'+o.star).join(', ')} 영입 대기 · 벤치 자리를 비워 주십시오.</div>`:''}</div></div><div class="dock-mastery"><div class="mastery-line"><span><span class="dock-label">팀 숙련도</span><br><b>Lv.${gameState.masteryLevel}</b></span><small class="m1117-points">${LIVETeamMastery.remaining(gameState.masteryLevel,gameState.teamMastery)} P</small></div><div class="mastery-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}" aria-label="팀 숙련도 경험치"><i style="width:${m909ProgressStart}%"></i></div><small>${gameState.masteryLevel>=20?'MAX':`${prog} / ${max} 경험치 · 라운드마다 +${GAME_TEMP.masteryNaturalExp} 경험치`}</small><div class="shop-odds" aria-label="상점 등장 확률">${[1,2,3].map(c=>`<span><small>${c}코</small><b>${shopCostOdds()[c]}%</b></span>`).join('')}</div><button class="econ-btn mastery-buy" id="masteryInvest" ${prep&&gameState.masteryLevel<20?'':'disabled'}><span>숙련도 경험치 +${GAME_TEMP.masteryInvestExp}</span>${creditHtml(GAME_TEMP.masteryInvestCost)}</button>${window.LIVEMasteryUI.markup(gameState,prep)}</div>`;
 const rebuild=dock._liveMarkup!==nextMarkup;
 if(rebuild){dock._liveMarkup=nextMarkup;dock.innerHTML=nextMarkup;const wallet=document.createElement('div');wallet.className='dock-economy';wallet.append(dock.querySelector('.dock-side'),dock.querySelector('.dock-mastery'));dock.append(wallet);
 dock.style.setProperty('--m910-shop-columns',String(Math.max(5,gameState.shop.length)));dock.querySelector('#dockToggle')?.addEventListener('click',()=>{shopDockCollapsed=!shopDockCollapsed;if(shopDockCollapsed)window.LIVEMasteryUI.close();const closing=shopDockCollapsed,t=dock.querySelector('#dockToggle');t.textContent=closing?'상점 열기':'상점 접기';t.setAttribute('aria-expanded',String(!closing));dock._liveMarkup=null;dock._m1111FoldPhase=roundState.phase;window.LIVEHudMotion?.foldDock(dock,closing);});dock.querySelectorAll('[data-buy]').forEach(b=>b.addEventListener('click',()=>{if(!b._m11SuppressClick)buyShop(+b.dataset.buy,b.dataset.inspectCharacter)}));dock.querySelector('#shopReroll')?.addEventListener('click',rerollShop);dock.querySelector('#shopLock')?.addEventListener('click',toggleShopLock);dock.querySelector('#masteryInvest')?.addEventListener('click',investMastery);window.LIVEMasteryUI.bind(dock,gameState,prep,onlineEconomyAction,()=>{reset();renderGameEconomy()});bindEconomyInspect(dock);bindShopSynergyTags(dock);bindShopPointerDrag(dock);bindOwnedPointerDrag(dock);bindItemTooltips(dock);normalizeVisuals(dock);}
 renderItemPanel();requestAnimationFrame(()=>boardView.layoutBoard());
  if(m1015PlacementOrigins){
   dock.querySelectorAll('.bench-unit[data-owned-drag]').forEach(el=>m1015AnimatePlacement(el,el.dataset.ownedDrag,'bench'));
   m1015PlacementOrigins=null; // Never replay on unrelated shop/ready updates.
  }
 const m909Bar=dock.querySelector('.mastery-track i');
 if(m909Bar){requestAnimationFrame(()=>{if(m909Bar.isConnected){void m909Bar.offsetWidth;m909Bar.style.width=pct+'%'}})}
 m909MasteryLevel=gameState.masteryLevel;m909MasteryProgress=pct;
 window.LIVEHudMotion?.economy(dock,gameState.shop,gameState.owned);
}

function startRoundMode(){
 liveHideRoundCurtain();syncBoardPresentation._key=null;
 livePhaseVersion=-1;livePhaseKey='';liveCompletedRound=0;liveCombatActive=false;m809LastRanking=[];m809ResultSeen='';m907AssetPromises.clear();m907SentRounds.clear();m901AugmentNotice='';m901AugmentBusy=false;m902PreviousOffers=[];document.querySelector('#liveAugmentPanel')?.remove();
 m910AugmentCollapsed=true;m1012AugmentRound=null;m901AugmentStamp='';
 window.LIVEOpponentExploration=null;clearRoundTimer();
 if(running||battle)reset();
 teams={A:[],B:[]};
 livePendingSupplyUnits.length=0;liveSupplyApplied=false;
 Object.assign(gameState,{credits:GAME_TEMP.startCredits,shop:[],shopLocked:false,owned:[],items:[],nextOwnedId:1,message:'',roundIncome:5,masteryLevel:1,masteryProgress:0,teamMastery:LIVETeamMastery.empty(),exploration:{visited:[],stacks:0},infiltration:0,infiltrationRewards:0,bloodMoonGranted:false});
 Object.assign(roundState,{active:true,phase:'prep',round:1,hp:{A:PLAYER_START_HP,B:PLAYER_START_HP},remaining:ROUND_PREP_SECONDS,lastOutcome:'',lastDamage:0});
 liveEconomyStamp='';liveEconomyPhase='';
 const room=window.LIVEMultiplayer.getRoom();
 const me=room?.players?.find(p=>p.id===window.LIVEMultiplayer.getPlayerId());
 if(me?.assets)applyLiveEconomy(me.assets,room.game?.phase||'prep');
 gameState.message='서버가 지급한 첫 실험체를 동기화했습니다.';
 teams.B=[];
 reset();
 $('#status').textContent='1라운드 · 파밍 준비';
 renderRoundUI();renderGameEconomy();
}

let livePhaseVersion=0,livePhaseKey='',liveCompletedRound=0,liveCombatActive=false;
let liveSupplyApplied=false;
let liveSelectionAppliedRound=0;
const livePendingSupplyUnits=[];
let liveSupplyTimerId=null;
let liveSupplyCollapsed=false;
function liveSupplyRefreshTimer(){
 const panel=document.querySelector('#liveSupplyPanel'),net=window.LIVEMultiplayer?.getRoom()?.game;
 if(!panel||panel.hidden||net?.phase!=='supply')return;
 const peek=panel.querySelector('[data-supply-peek-time]');
 const deadline=Math.min(net.endsAt||Infinity,net.earlyEndsAt||Infinity);
 const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));
 const clock=panel.querySelector('[data-supply-clock]'),bar=panel.querySelector('[data-supply-progress]');
 if(clock)clock.textContent=remaining>3600?'훈련':String(remaining).padStart(2,'0');
 if(peek)peek.textContent=remaining>3600?'훈련':String(remaining);
 if(bar)bar.style.width=`${Math.min(100,remaining/30*100)}%`;
 panel.classList.toggle('supply-urgent',remaining<=5);
}
function liveFlushSupplyUnitQueue(){
 if(roundState.phase!=='prep'||!livePendingSupplyUnits.length)return;
 let granted=0;
 while(livePendingSupplyUnits.length){
  const reward=livePendingSupplyUnits[0];
  if(!supplyCanReceive(reward.characterId,reward.star))break;
  livePendingSupplyUnits.shift();if(reward.equipment){const o={uid:gameState.nextOwnedId++,characterId:reward.characterId,star:reward.star,location:'bench',equipment:[...reward.equipment]};gameState.owned.push(o);mergeOwnedUnits()}else addOwned(reward.characterId,false,reward.star);granted++;
 }
 if(granted)gameState.message=`대기 중이던 보급 실험체 ${granted}명 영입 완료`;
}
function liveSupplyUi(net,slot){
 let el=document.querySelector('#liveSupplyPanel');
 if(!el){
  el=document.createElement('section');el.id='liveSupplyPanel';document.body.appendChild(el);
  el.addEventListener('click',e=>{
   if(!e.target.closest('[data-supply-toggle]'))return;
   liveSupplyCollapsed=!liveSupplyCollapsed;
   el.classList.toggle('supply-collapsed',liveSupplyCollapsed);
   const toggle=el.querySelector('[data-supply-toggle]');
   if(toggle)toggle.setAttribute('aria-expanded',String(!liveSupplyCollapsed));
  });
 }
 const opts=net.supplyOptions?.[slot]||[],picked=net.supplyResolved?.[slot];
 el.hidden=net.phase!=='supply';
 el.classList.toggle('supply-collapsed',liveSupplyCollapsed);
 if(el.hidden){liveSupplyCollapsed=false;el.classList.remove('supply-collapsed');if(liveSupplyTimerId!==null){clearInterval(liveSupplyTimerId);liveSupplyTimerId=null}return}
 const completedNames=Object.keys(LIVEItems.all).filter(n=>!LIVEItems.all[n].basic&&!LIVEItems.all[n].bloodMoon);
 const describe=t=>{
  if(t.type==='credits')return {kind:'credits',category:'RESOURCE · CREDIT',title:`${t.value} 크레딧`,subtitle:'자금 확보',detail:'상점 구매 / 리롤 / 숙련도 투자',img:'assets/ui/credit.png?v=m608',visual:'coin',badge:`+${t.value} C`};
  if(t.type==='exp')return {kind:'exp',category:'RESOURCE · MASTERY',title:`+${t.value} EXP`,subtitle:'숙련도 연구',detail:'팀 숙련도 경험치 즉시 증가',visual:'exp',badge:`+${t.value} EXP`};
  if(t.type==='unit'){
   const r=byId[t.value];
   if(!r||![1,2].includes(r.cost))return {kind:'unavailable',category:'UNAVAILABLE',title:'정보 없음',subtitle:'',detail:'',visual:'exp',badge:'-'};
   return {kind:'unit',category:`${r.cost}코스트 실험체`,title:displayName(r)+' ★2',subtitle:skinName(r),detail:[r.role,...(r.affiliations||[]),...(r.cost===1?['기본 아이템 1개 추가 지급']:[])].join(' / '),img:r.asset?.sd,visual:'character',badge:r.cost===1?'2성 + 기본 아이템':'2성 실험체',cost:r.cost};
  }
  const name=completedNames[t.value%completedNames.length];
  return {kind:'complete',category:'EQUIPMENT · RARE',title:name,subtitle:'완성 장비',detail:itemStatsText(name)+(ITEM_EFFECT_HINTS[name]?' · '+ITEM_EFFECT_HINTS[name]:''),img:itemIcon(name),visual:'item',badge:'RARE'};
 };
 const pickIndex=picked?opts.findIndex(o=>o.type===picked.type&&o.value===picked.value):-1;
 const stamp=[net.round,slot,JSON.stringify(opts),pickIndex].join(':');
 if(el.dataset.stamp!==stamp){
  el.dataset.stamp=stamp;
  el.innerHTML=`<button type="button" class="supply-peek-toggle" data-supply-toggle aria-expanded="${!liveSupplyCollapsed}"><span class="supply-open-label">보급 선택 접기 ▾</span><span class="supply-collapsed-label">보급 선택 펼치기 · <b data-supply-peek-time>30</b>초 ▴</span></button><div class="supply-modal" role="dialog" aria-modal="true" aria-labelledby="supplyHeading">
   <div class="supply-topline"><span class="supply-signature"><i></i> 보급</span><span class="supply-round-tag">${Number(net.round)||5}라운드 <span>·</span> 보급 단계</span></div>
   <div class="supply-heading-row"><div><div class="supply-head-kicker">/ 보급품 선택</div><h2 id="supplyHeading">다음 전투를 위한 <em>한 가지.</em></h2><p>제시된 3개의 보급품 중 하나를 선택하십시오. 실험체는 무료로 벤치에 합류합니다.</p></div>
   <div class="supply-timer" aria-label="남은 선택 시간"><span>남은 시간</span><strong><span data-supply-clock>30</span><small>s</small></strong></div></div>
   <div class="supply-progress-track"><div data-supply-progress></div></div>
   <div class="supply-choices" role="group" aria-label="보급품 후보 3종">
   ${opts.map((o,i)=>{const d=describe(o),selected=i===pickIndex;return `<button type="button" class="supply-option supply-${esc(d.kind)} ${selected?'supply-selected':''}" data-supply="${i}" ${picked?'disabled':''} aria-label="${esc(d.title)} 선택">
      <span class="supply-card-top"><span class="supply-number">0${i+1}</span><span class="supply-category">${esc(d.category)}</span></span>
      <span class="supply-art supply-art-${esc(d.visual)}">${d.img?`<img src="${esc(d.img)}" alt="" draggable="false" loading="eager">`:d.kind==='exp'?'<span class="supply-exp-symbol">EXP<small>+</small></span>':'<span class="supply-exp-symbol">?</span>'}<span class="supply-art-glow"></span></span>
      <span class="supply-card-content"><span class="supply-reward-badge">${esc(d.badge)}</span><strong>${esc(d.title)}</strong><span class="supply-subtitle">${esc(d.subtitle)}</span><span class="supply-detail" title="${esc(d.detail)}">${esc(d.detail)}</span></span>
      <span class="supply-card-action">${picked?(selected?'✓ 선택한 보상':'선택 종료'):'보급품 확보 <span aria-hidden="true">↗</span>'}</span>
    </button>`}).join('')}
   </div>
   <footer class="supply-footer"><span data-supply-status role="status">${picked?'선택 완료. 다른 플레이어의 선택을 기다리는 중입니다.':net.trainingGuide?'기초훈련 · 보상을 선택하십시오.':'선택 제한 30초 · 시간 만료 시 무작위 지급'}</span><span class="supply-footer-mark"></span></footer>
  </div>`;
  el.querySelectorAll('[data-supply]').forEach(b=>b.addEventListener('click',async()=>{
   if(el.dataset.pending==='1')return;
   el.dataset.pending='1';el.querySelectorAll('[data-supply]').forEach(x=>x.disabled=true);
   const status=el.querySelector('[data-supply-status]');if(status)status.textContent='선택 내용을 서버에 전송하는 중…';
   try{const res=await fetch('/api/supply-pick',{method:'POST',headers:{'content-type':'application/json','x-live-token':window.LIVEMultiplayer?.getToken?.()||''},body:JSON.stringify({choice:Number(b.dataset.supply)})});if(!res.ok)throw Error((await res.json()).error||'보급 선택 실패');liveBeep('pick')}
   catch(e){if(status)status.textContent=e.message;el.querySelectorAll('[data-supply]').forEach(x=>x.disabled=false)}
   finally{el.dataset.pending='0'}
  }));
 }
 liveSupplyRefreshTimer();
 if(liveSupplyTimerId===null)liveSupplyTimerId=setInterval(liveSupplyRefreshTimer,200);
}
function liveApplySupplyReward(net,slot){
 if(net.round!==5||liveSupplyApplied)return;
 const reward=net.supplyResolved?.[slot];if(!reward)return;
 liveSupplyApplied=true;
 if(reward.type==='credits')gameState.credits+=reward.value;
 else if(reward.type==='exp')addMasteryProgress(reward.value,'보급 선택');
 else if(reward.type==='unit'){
  const r=byId[reward.value],star=2;
  if(r&&!r.pveOnly&&r.cost===reward.cost&&[1,2].includes(r.cost)){
   // The bonus material is independent of bench space. Inventory overflow follows existing auto-sale rules.
   const bonus=r.cost===1?BASIC_ITEMS[reward.bonusBasic]:null;
   if(bonus)pushItem(bonus);
   if(!supplyCanReceive(r.id,star)){
    livePendingSupplyUnits.push({characterId:r.id,star});
    gameState.message=`보급 ${displayName(r)} ★2 영입 대기 · 벤치에 자리를 만들어 주십시오.${bonus?' · '+bonus+' 획득':''}`;
   }else{
    const outcome=addOwned(r.id,false,star);
    gameState.message=`보급 ${displayName(r)} ★2 영입${bonus?' · '+bonus+' 획득':''}${outcome.merged.length?' · '+outcome.merged.join(' / ')+' 합성!':''}`;
   }
  }
 }else if(reward.type==='complete'){
  const names=Object.keys(LIVEItems.all).filter(n=>!LIVEItems.all[n].basic&&!LIVEItems.all[n].bloodMoon);
  const name=names[reward.value%names.length];if(name){pushItem(name);gameState.message=`보급 ${name} 획득`}
 }
 renderGameEconomy();
}
// M8-01: owner-scoped selection receipt; never process the same reward twice.
function liveApplySelectionReward(net,slot){
 if(net.specialType!=='selection'||liveSelectionAppliedRound===net.round)return;
 const award=net.selection?.resolved?.[slot];if(!award)return;
 liveSelectionAppliedRound=net.round;
 const r=byId[award.characterId],item=award.item;
 if(!r||r.pveOnly||!LIVEItems.all[item])return;
 if(!supplyCanReceive(r.id,1)){
  livePendingSupplyUnits.push({characterId:r.id,star:1,equipment:[item]});
  gameState.message=`선점 보상 ${displayName(r)} + ${item} 수령 대기 · 벤치 자리를 비워 주십시오.`;
 }else{
  gameState.owned.push({uid:gameState.nextOwnedId++,characterId:r.id,star:1,location:'bench',equipment:[item]});
  mergeOwnedUnits();gameState.message=`선점 ${displayName(r)} + ${item} 획득`;
 }
 renderGameEconomy();
}
let m809SelectionCollapsed=false;
function liveSelectionUi(net,slot){
 let el=document.querySelector('#liveSelectionPanel');
 if(!el){el=document.createElement('section');el.id='liveSelectionPanel';document.body.appendChild(el)}
 el.hidden=net.phase!=='special'||net.specialType!=='selection';if(el.hidden){m809SelectionCollapsed=false;return}el.classList.toggle('m809-collapsed',m809SelectionCollapsed);
 const sel=net.selection;if(!sel)return;
 const active=sel.order[sel.wave]===slot,done=!!sel.resolved?.[slot];
 const stamp=JSON.stringify([net.round,sel.wave,sel.candidates.map(c=>c.claimedBy),done,slot]);
 if(el.dataset.stamp!==stamp){
  el.dataset.stamp=stamp;
  el.innerHTML=`<div class="live-selection-card m910-selection-stage"><div class="m910-selection-crest" aria-hidden="true">◇ </div><div class="live-selection-top"><div><h2>${net.round}라운드 · 선점</h2><p>체력이 낮은 참가자부터 한 명씩 선택 · 1성 실험체와 장비 한 묶음</p></div><div class="live-selection-clock"><span>남은 선택 시간</span><b data-selection-timer>15</b><small>초</small></div></div><p class="live-selection-turn ${active&&!done?'its-my-turn':''}">${done?'✓ 선택 완료 · 다음 차례 대기':active?'선택 차례입니다! 아래 묶음 중 하나를 선택하십시오.':'다른 참가자의 선택을 기다리는 중…'}</p><div class="live-selection-options">${sel.candidates.map((c,i)=>{const unit=byId[c.characterId],taken=c.claimedBy!==null;return `<button type="button" data-select-pick="${i}" class="live-selection-option ${taken?'taken':''} ${active&&!done&&!taken?'available':''}" ${taken||!active||done?'disabled':''}><div class="live-selection-unit">${characterPortrait(unit,'live-market-portrait')}</div><div class="live-selection-identity"><b>${esc(unit?displayName(unit):c.characterId)}</b><small>★1 · ${esc(unit?.cost||'?')}C · ${esc(unit?.role||'')} / ${esc((unit?.affiliations||[]).join('·'))}</small></div><div class="live-selection-loot"><span title="${esc(itemTooltip(c.item))}">${itemIconMarkup(c.item)}</span><div><small>${c.itemTier==='complete'?'완성 장비':'기본 장비'}</small><b>${esc(LIVEItems.displayName(c.item))}</b><small>${esc(itemStatsText(c.item))}</small></div></div><span class="live-selection-pick-label">${taken?'선점됨':active&&!done?'선택하기':'대기'}</span></button>`}).join('')}</div><p class="live-selection-message">${net.trainingGuide?'기초훈련 · 차례가 되면 보상을 선택하십시오.':'남은 시간 내 선택하지 않으면 자동 무작위 배정됩니다.'}</p></div>`;
  el.querySelectorAll('[data-select-pick]').forEach(btn=>btn.addEventListener('click',async()=>{
   const i=Number(btn.dataset.selectPick);el.querySelectorAll('[data-select-pick]').forEach(b=>b.disabled=true);
   try{const response=await fetch('/api/selection-pick',{method:'POST',headers:{'content-type':'application/json','x-live-token':window.LIVEMultiplayer?.getToken?.()||''},body:JSON.stringify({choice:i})});if(!response.ok)throw Error((await response.json()).error||'선점 선택 실패')}
   catch(e){const msg=el.querySelector('.live-selection-message');if(msg)msg.textContent=e.message;el.dataset.stamp='';}
  }));
 }
 const timer=el.querySelector('[data-selection-timer]');if(timer)timer.textContent=net.endsAt> Date.now()+3600000?'훈련':Math.max(0,Math.ceil((net.endsAt-Date.now())/1000));
}
let livePreviousUnitStats=new Map(),liveLastHit=0;const liveHitUntil=new Map(),liveAttackUntil=new Map();
function liveRenderHitEffects(){
 // M10-16: never guess an attacker from HP loss. Real calculated VFX events
 // are routed through LIVECombatVFX; the old heuristic duplicated impacts.
 if(!battle||!running){livePreviousUnitStats.clear();liveHitUntil.clear();liveAttackUntil.clear();}
}
// M10-14: server intro may last longer than the original 1.7s fade.
// Keep the loading curtain until the *authoritative* phase leaves intro.
let m1014IntroReadyTimer=null;
function liveHideRoundCurtain(){
 if(m1014IntroReadyTimer!==null){clearTimeout(m1014IntroReadyTimer);m1014IntroReadyTimer=null;}
 document.querySelector('#liveRoundIntro')?.remove();
}
function liveRoundCurtain(net){
 const present=document.querySelector('#liveRoundIntro');
 if(present?.dataset.round===String(net.round))return; // room version updates must not restart the animation
 liveHideRoundCurtain();
 const curtain=document.createElement('div');curtain.id='liveRoundIntro';curtain.dataset.round=String(net.round);
 curtain.setAttribute('role','status');curtain.setAttribute('aria-live','polite');
 curtain.innerHTML=`<div class="m1014-load-content"><b class="m1014-load-logo">LIVE</b><small>${net.round}라운드 · ${net.kind==='farm'?'파밍':'결투'}</small><strong>전투 준비 중</strong><div class="m1014-load-track" aria-hidden="true"><i></i></div><p>전장 동기화 · 서버 전환 대기</p></div>`;
 document.body.appendChild(curtain);
 // Do not couple the server acknowledgement to CSS animationend: the overlay must stay visible.
 // The server retains its own 5s fallback if a browser tab is hidden or a request fails.
 m1014IntroReadyTimer=setTimeout(()=>{
  m1014IntroReadyTimer=null;
  if(!curtain.isConnected||window.LIVEMultiplayer?.getRoom?.()?.game?.phase!=='intro')return;
  try{Promise.resolve(window.LIVEMultiplayer?.introComplete?.(net.round)).catch(err=>console.warn('[LIVE] intro ready:',err));}
  catch(err){console.warn('[LIVE] intro ready:',err)}
 },1700);
}

// M8-04: docked market booth. Drag a real owned unit/item; never trust a browser-provided item payload.
let liveMarketStamp='',liveMarketNotice='',liveMarketDraft=null,liveMarketNet=null,liveMarketSlot=null,liveMarketPlayers=null,liveMarketCollapsed=false;
const liveMarketVisible=()=>roundState.phase==='special'&&liveMarketNet?.phase==='special'&&liveMarketNet.specialType==='shop'&&!!liveMarketNet.market;
// M8-08: stop in-progress item and unit dragging across stage changes.
function liveClearAllDrags(){
 cancelItemPointerDrag();cancelOwnedPointerDrag();shopPointerDrag?.cancel?.();hideItemCursorTip();
 document.querySelectorAll('.live-item-drag-ghost,.drag-ghost,.drag-target').forEach(el=>{if(el.classList.contains('drag-target'))el.classList.remove('drag-target');else el.remove()});
 document.body.classList.remove('shop-sell-active');
}
function liveShowAuctionResult(message,won){
 let banner=document.querySelector('#m808AuctionResult');if(!banner){banner=document.createElement('div');banner.id='m808AuctionResult';banner.setAttribute('role','status');document.body.appendChild(banner)}
 banner.textContent=message;banner.classList.toggle('won',!!won);banner.hidden=false;
 clearTimeout(liveShowAuctionResult.timeout);liveShowAuctionResult.timeout=setTimeout(()=>{banner.hidden=true},6000);
}
// Each team-effect glyph is intentionally simple, inline SVG, and independent of external assets.
function m809EffectIcon(id){
 const paths={assault:'M3 19L12 3l9 16M7 13h10',fortify:'M12 2l8 4v6c0 5-3.4 8-8 10-4.6-2-8-5-8-10V6z M8 12l3 3 5-5',bastion:'M3 20V9l9-6 9 6v11z M8 20v-8h8v8',subsidy:'M12 2v20 M17 6c-2-2-8-2-10 1-3 5 8 5 10 9 2 4-5 7-11 3',research:'M9 2h6M10 2v7L4 19c-1 2 1 3 3 3h10c2 0 4-1 3-3L14 9V2 M8 16h8',bounty:'M12 3l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',recovery:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',salvage:'M4 9l8-5 8 5v11H4z M4 9l8 6 8-6 M12 15v5'};
 return `<svg class="m809-effect-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]||paths.bounty}"/></svg>`;
}

function livePermanentBuffHud(){
 const buffs=gameState.auctionEffects||[];const active=buffs.filter(x=>x.remaining===null||x.remaining>0);
 if(!active.length)return '';
 return `<div class="m808-buff-hud"><b>경매 팀 효과</b>${active.map(x=>`<span title="${esc(x.info?.detail||'')}">${m809EffectIcon(x.id)}${esc(x.info?.name||x.id)} <small>${x.remaining===null?'상시':x.remaining+'회 남음'}</small></span>`).join('')}</div>`;
}
let m901ScoutSlot=null,m901ScoutPlayers=[],m907ScoutTab='board';
function liveOpenScouting(slot){
 if(!Number.isInteger(slot))return;
 m901ScoutSlot=m901ScoutSlot===slot?null:slot;
 liveRenderScouting();if(m901ScoutSlot!==null)window.LIVETraining?.observe('scout');
}
function liveRenderScouting(){
 let panel=document.querySelector('#m901Scouting');
 if(m901ScoutSlot===null||document.body.classList.contains('m808-experiment')){if(panel&&!panel.hidden&&!panel._m1111Closing){panel._m1111Closing=true;window.LIVEHudMotion?.togglePanel(panel,true,()=>{panel._m1111Closing=false;if(m901ScoutSlot===null||document.body.classList.contains('m808-experiment'))panel.hidden=true;});}return;}
 if(!panel){panel=document.createElement('aside');panel.id='m901Scouting';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-label','상대 배치 정찰');document.body.appendChild(panel);panel.addEventListener('click',e=>{if(e.target.closest('[data-close-scout]')){m901ScoutSlot=null;liveRenderScouting()}const t=e.target.closest('[data-scout-tab]');if(t){m907ScoutTab=t.dataset.scoutTab;panel.dataset.stamp='';liveRenderScouting()}});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&m901ScoutSlot!==null){m901ScoutSlot=null;liveRenderScouting()}});}
 const target=m901ScoutPlayers.find(x=>x.slot===m901ScoutSlot);
 if(!target){m901ScoutSlot=null;panel.hidden=true;return}
 const wasHidden=panel.hidden||panel._m1111Closing;panel._livePanelAnimation?.cancel();panel._m1111Closing=false;panel.hidden=false;if(wasHidden)window.LIVEHudMotion?.appear(panel);
 const lookup=new Map((target.team||[]).map(u=>[u.x+','+u.y,u]));
 const scoutMarks=window.LIVEBoardOverlay?.scoutMarks(target,byId)||new Map();
 const cells=Array.from({length:9},(_,i)=>{const x=i%3,y=Math.floor(i/3),u=lookup.get(x+','+y),mark=scoutMarks.get(x+','+y),badge=mark?`<span class="m1115-scout-mark" title="${esc(mark)}">${mark.includes('저격')?'◎':'◆'}</span>`:'';if(!u)return `<span class="m901-scout-cell empty">+${badge}</span>`;
  const r=byId[u.characterId],name=r?displayName(r):u.characterId;
  return `<span class="m901-scout-cell" tabindex="0" title="${esc(name)} · ${'★'.repeat(u.star)} · ${(u.items||[]).map(esc).join(', ')||'장비 없음'}">${badge}${r?characterPortrait(r,'m901-scout-portrait'):''}<b>${esc(name)}</b><small>${'★'.repeat(u.star||1)}${(u.items||[]).length?' · 장비 '+(u.items||[]).length:''}</small><span class="m11-scout-tags">${r?esc([r.role,...(r.affiliations||[])].filter(Boolean).join(' · ')):''}</span><span class="m1111-scout-equip">${(u.items||[]).map(x=>`<span title="${esc(LIVEItems.displayName?.(x)||x)}">${itemIconMarkup(x)}</span>`).join('')}</span></span>`;}).join('');
 const scout=target.scout||{};
 const augments=scout.augments||[],bench=scout.bench||[],inventory=scout.inventory||[];
 const tabs=[['board','배치'],['bench','벤치'],['inventory','아이템'],['augments','인퓨전'],['synergies','시너지']];
 const listUnits=rows=>`<div class="m907-scout-list">${rows.length?rows.map(u=>{const info=byId[u.characterId],label=info?displayName(info):u.characterId;return `<div class="m907-scout-unit">${info?characterPortrait(info,'m907-scout-face'):''}<span>${esc(label)} <small>★${Number(u.star||1)}</small></span><small>${esc((u.items||u.equipment||[]).join(' · ')||'장비 없음')}</small></div>`}).join(''):'<p>목록이 비어 있습니다.</p>'}</div>`;
 const augHtml=augments.map(a=>`<div class="m907-scout-entry"><b>${esc(a.name||a.id)}</b><small>${esc(a.tier==='purple'?'보라':a.tier==='blue'?'파랑':'회색')}</small><p>${esc(window.LIVEInfusionText?.explain(a)||a.description||a.detail||'')}</p></div>`).join('')||'<p>보유 인퓨전 없음</p>';
 const syn=scout.synergies||{},synergiesHtml=[...(syn.affiliations||[]).map(x=>{
   const tier=Number(x.count||0)>=3?3:Number(x.count||0)>=2?2:1;return `<div class="m907-scout-entry m910-scout-synergy"><b>${esc(x.name)} · ${Number(x.count||0)}명</b><small>${esc(m910Effect(synergyEffectText(x.name,tier)))}</small></div>`;
  }),...(syn.roles||[]).map(x=>`<div class="m907-scout-entry m910-scout-synergy"><b>${esc(x.name)} · ${esc(x.role||'')}</b><small>${esc(m910Effect(synergyEffectText(x.role||'',1)))}</small></div>`)].join('')||'<p>시너지 정보가 없습니다.</p>';
 const detail={board:`<div class="m901-scout-grid">${cells}</div><p>장비 아이콘에 마우스를 올리면 이름을 확인할 수 있습니다.</p>`,bench:listUnits(bench),inventory:`<div class="m907-scout-list">${inventory.length?inventory.map(x=>{const name=typeof x==='string'?x:x.name||x.id||'';return `<div class="m907-scout-entry m910-scout-item">${LIVEItems.all[name]?itemIconMarkup(name):'<span class="m910-scout-fallback">◈</span>'}<span><b>${esc(LIVEItems.displayName?.(name)||name)}</b><small>${esc(m910Effect(itemTooltip(name)))}</small></span></div>`}).join(''):'<p>보유 아이템 없음</p>'}</div><p>크레딧 ${Number(scout.credits||0)}C</p>`,augments:augHtml,synergies:synergiesHtml};
 const stamp=JSON.stringify([m901ScoutSlot,target.name,target.team,target.mastery,target.teamMastery,scout,m907ScoutTab]);if(panel.dataset.stamp===stamp)return;panel.dataset.stamp=stamp;
 panel.innerHTML=`<header><div><small>상대 정찰 · Lv.${Number(target.mastery)||1}</small><strong>${esc(target.name)}</strong></div><button type="button" data-close-scout aria-label="정찰 창 닫기">×</button></header><nav class="m907-scout-tabs" aria-label="정찰 카테고리">${tabs.map(([id,label])=>`<button type="button" class="${m907ScoutTab===id?'active':''}" data-scout-tab="${id}">${label}</button>`).join('')}</nav><div class="m907-scout-content">${detail[m907ScoutTab]||detail.board}<p class="m1117-scout-summary">팀 강화 · ${esc(window.LIVEMasteryUI.summary(target.teamMastery))}</p></div>`;
 normalizeVisuals(panel);
}
function liveUpdateHpStandings(net,players,slot){
 let panel=document.querySelector('#m809LiveHpStandings');
 if(!panel){panel=document.createElement('aside');panel.id='m809LiveHpStandings';panel.innerHTML='<div class="m809-panel-title">참가자 <small>정찰</small></div><div class="m1008-matchup" id="m1008NextMatch" hidden></div><div class="live-hp-standings" id="m809HpRows"></div>';document.body.appendChild(panel);panel.querySelector('#m809HpRows').addEventListener('click',e=>{const btn=e.target.closest('[data-scout-slot]');if(btn&&!btn.classList.contains('is-me'))liveOpenScouting(Number(btn.dataset.scoutSlot));});}
 const content=panel.querySelector('#m809HpRows');
 panel.hidden=!(document.body.dataset.appMode==='game')||document.body.classList.contains('m808-experiment');
 if(!content)return;
 if(!players||!net?.hp)return;
 m901ScoutPlayers=players;liveRenderScouting();
 const next=document.querySelector('#m1008NextMatch');
 const showMatch=net.kind==='pvp'&&net.phase==='prep';
 const nextSlot=showMatch&&Number.isInteger(net.opponentSlot)?net.opponentSlot:null;
 if(next){next.hidden=!showMatch;if(showMatch){const matched=players.find(p=>p.slot===nextSlot);next.textContent=net.bye?'이번 결투 · 부전승':matched?`이번 결투 상대 · ${matched.name}`:'대전 상대를 확인하고 있습니다.';}}
 const ordered=[...players].sort((a,b)=>(net.hp[b.slot]||0)-(net.hp[a.slot]||0)||(a.slot-b.slot));
 const html=ordered.map((p,i)=>{const hp=Math.max(0,Math.min(100,Number(net.hp[p.slot])||0));return `<${p.slot===slot?'div':'button type="button" data-scout-slot="'+p.slot+'"'} title="${p.slot===slot?'내 체력 현황':esc(p.name||'참가자')+'의 배치 정찰'}" class="m808-hp-player ${p.slot===slot?'is-me':''} ${p.slot===nextSlot?'m1008-next-opponent':''} ${hp<=0?'eliminated':''}"><div><small>${i+1}위</small><b>${esc(p.name||'참가자 '+(p.slot+1))}${p.slot===slot?' · 나':''}</b><strong>${hp>0?hp+' 체력':'탈락'}</strong></div><i class="m808-hp-track"><i style="width:${hp}%"></i></i></${p.slot===slot?'div':'button'}>`}).join('');
 if(content.innerHTML!==html)content.innerHTML=html;
 // The equipment inventory occupies the upper-right corner: anchor below it, never on top of it.
 const inventory=document.querySelector('#liveItemsPanel');
 const rect=inventory&&!inventory.hidden&&getComputedStyle(inventory).visibility!=='hidden'?inventory.getBoundingClientRect():null;
 const top=Math.max(94,rect&&rect.width>0&&rect.bottom>0?Math.ceil(rect.bottom+10):94);
 const available=Math.max(170,innerHeight-top-225);
 const hpHeight=Math.min(350,Math.max(120,Math.floor(available*.55)));
 panel.style.top=top+'px';panel.style.maxHeight=hpHeight+'px';content.style.maxHeight=Math.max(65,hpHeight-(showMatch?64:37))+'px';
 const d=document.querySelector('#m809DamagePanel');if(d){d.style.top=Math.min(innerHeight-155,top+hpHeight+8)+'px';d.style.maxHeight=Math.max(120,Math.min(245,available-hpHeight-10))+'px';}
}
function liveMarketDescription(kind,value){
 if(kind==='item'){
  const name=gameState.items[value];if(!name)return null;
  return {name:LIVEItems.displayName(name),kind:'item',picture:itemIconMarkup(name),detail:itemStatsText(name),gear:[],status:'인벤토리 아이템'};
 }
 const o=gameState.owned.find(u=>u.uid===value);if(!o)return null;
 const r=byId[o.characterId];if(!r)return null;
 return {name:displayName(r)+' '+('★'.repeat(o.star)),kind:'unit',picture:characterPortrait(r,'live-market-portrait'),detail:r.role+' · '+(r.affiliations||[]).join(' / '),gear:o.equipment||[],status:o.location==='board'?'전장 배치 중':'벤치 보관 중'};
}
function liveSetMarketDraft(kind,value){
 if(!liveMarketVisible())return;
 if(!liveMarketDescription(kind,value))return;
 liveMarketCollapsed=false;liveMarketDraft={kind,value};liveMarketStamp='';
 liveMarketUi(liveMarketNet,liveMarketSlot,liveMarketPlayers);
 document.querySelector('#liveMarketPrice')?.focus();
}
function liveMarketUi(net,slot,players){
 liveMarketNet=net;liveMarketSlot=slot;liveMarketPlayers=players;
 let panel=document.querySelector('#liveMarketPanel');
 if(!panel){panel=document.createElement('section');panel.id='liveMarketPanel';panel.hidden=true;document.body.appendChild(panel)}
 const active=net?.phase==='special'&&net.specialType==='shop'&&!!net.market&&(net.hp?.[slot]??0)>0;
 if(active&&panel.hidden){panel.classList.add('m909-opening');setTimeout(()=>panel.classList.remove('m909-opening'),1100)}
 panel.hidden=!active;panel.classList.toggle('m808-collapsed',liveMarketCollapsed);
 if(!active){liveMarketStamp='';liveMarketDraft=null;liveMarketCollapsed=false;return}
 const state=net.market,remaining=Math.max(0,Math.ceil((Math.min(net.endsAt,net.earlyEndsAt||Infinity)-Date.now())/1000));
 if(liveMarketDraft&&!liveMarketDescription(liveMarketDraft.kind,liveMarketDraft.value))liveMarketDraft=null;
 const stamp=JSON.stringify([net.round,state.revision,gameState.credits,gameState.owned.map(o=>[o.uid,o.star,o.location,o.equipment]),gameState.items,slot,liveMarketDraft]);
 if(stamp!==liveMarketStamp){
  liveMarketStamp=stamp;
  const prevPrice=panel.querySelector('#liveMarketPrice')?.value||'1';
  const member=idx=>players?.find(x=>x.slot===idx)?.name||('참가자 '+(idx+1));
  const gearIcons=gear=>gear?.length?`<div class="live-market-gears">${gear.map(x=>`<span class="live-market-gear" title="${esc(itemTooltip(x))}" data-item-tooltip="${esc(x)}">${itemIconMarkup(x)}<small>${esc(LIVEItems.displayName(x))}</small></span>`).join('')}</div>`:'<small>장착 장비 없음</small>';
  const listings=state.listings.filter(l=>l.status==='active').map(l=>{
   const own=l.sellerSlot===slot;
   const image=l.kind==='unit'?characterPortrait(byId[l.unit.characterId],'live-market-portrait'):itemIconMarkup(l.item);
   const label=l.kind==='unit'?(byId[l.unit.characterId]?displayName(byId[l.unit.characterId]):l.unit.characterId)+' '+('★'.repeat(l.unit.star)):LIVEItems.displayName(l.item);
   return `<article class="live-market-listing"><div class="live-market-media">${image}</div><div class="live-market-listing-info"><b>${esc(label)}</b>${l.kind==='unit'?`<small>${l.unit.location==='board'?'전장 출전 매물':'벤치 유닛'}</small>${gearIcons(l.unit.items)}`:`<small title="${esc(itemTooltip(l.item))}">${esc(itemStatsText(l.item))}</small>`}<small>판매자 · ${esc(member(l.sellerSlot))}</small></div><strong>${creditHtml(l.price)}</strong>${own?`<button data-market-cancel="${l.id}">취소</button>`:`<button data-market-buy="${l.id}" ${gameState.credits<l.price?'disabled':''}>구매</button>`}</article>`;
  }).join('');
  const done=!!state.ready?.[slot];
  const count=players?.filter(p=>(net.hp?.[p.slot]??0)>0).length||2,readyCount=Object.values(state.ready||{}).filter(Boolean).length;
  const d=liveMarketDraft?liveMarketDescription(liveMarketDraft.kind,liveMarketDraft.value):null;
  panel.innerHTML=`<button type="button" class="m808-special-toggle" id="liveMarketToggle" aria-expanded="${!liveMarketCollapsed}">${liveMarketCollapsed?"거래 상점 열기 ▴":"거래 상점 접기 ▾"}</button><div class="live-market-card" role="dialog" aria-label="거래 상점"><header><small>${net.round}라운드</small><h2>거래 상점 <span id="liveMarketTime">${remaining}초</span></h2><p>전장·벤치·인벤토리에서 아래 매대로 끌어와 등록하십시오.</p><p class="live-market-credit">보유 ${creditHtml(gameState.credits)} · 완료 ${readyCount}/${count}명</p></header>
  <div class="m808-market-content"><div id="liveMarketDrop" class="live-market-drop" role="region" aria-label="판매 매대"><b>＋ 판매 매대</b><small>실험체 또는 아이템을 여기로 드래그</small></div>
  <section class="m808-market-assets"><h3>내 자산에서 선택해 판매하기</h3><div class="m808-market-asset-list">${gameState.items.map((name,i)=>name===LIVEItems.REMOVER?'':`<button type="button" data-market-item="${i}" title="${esc(itemTooltip(name))}">${itemIconMarkup(name)}<span>${esc(LIVEItems.displayName(name))}</span></button>`).join('')}${gameState.owned.map(u=>{const r=byId[u.characterId];return `<button type="button" data-market-unit="${u.uid}">${characterPortrait(r,'live-market-portrait')}<span>${esc(displayName(r))} ${'★'.repeat(u.star)}</span></button>`}).join('')}</div></section>
  ${d?`<form id="liveMarketOffer" class="live-market-offer"><div class="live-market-media">${d.picture}</div><div class="live-market-offer-summary"><b>${esc(d.name)}</b><small>${esc(d.status)} · ${esc(d.detail)}</small>${d.kind==='unit'?gearIcons(d.gear):''}</div><label>판매가 (C)<input id="liveMarketPrice" type="number" min="1" step="1" inputmode="numeric" required value="${esc(prevPrice)}" /></label><button type="submit">등록</button><button type="button" id="liveMarketDismiss">취소</button></form>`:''}
  <h3>참가자 매물 <small>${state.listings.filter(x=>x.status==='active').length}개</small></h3><div class="live-market-list">${listings||'<p class="live-market-empty">매물 없음 · 내 자산을 매대로 끌어놔!</p>'}</div></div>
  <footer><p id="liveMarketNotice" role="status">${esc(liveMarketNotice)}</p><button id="liveMarketReady" class="${done?'is-ready':''}">${done?'✓ 거래 완료 · 다시 거래하기':'✓ 거래 완료'}</button><small>${done?'다른 플레이어 거래 대기 중':`전원 완료 시 3초 후 종료`}</small></footer></div>`;
  const send=async(cmd,payload={})=>{
   if(panel.dataset.pending==='1')return;
   panel.dataset.pending='1';
   const buttons=[...panel.querySelectorAll('button')],prior=buttons.map(b=>b.disabled);buttons.forEach(btn=>btn.disabled=true);
   try{await window.LIVEMultiplayer.market(cmd,payload);liveMarketNotice='요청 처리 완료';if(cmd==='list')liveMarketDraft=null;liveMarketStamp='';}
   catch(e){liveMarketNotice=e.message||'거래 처리 실패';}
   finally{panel.dataset.pending='0';buttons.forEach((b,i)=>{if(b.isConnected)b.disabled=prior[i]});const n=panel.querySelector('#liveMarketNotice');if(n)n.textContent=liveMarketNotice;}
  };
  panel.querySelector('#liveMarketOffer')?.addEventListener('submit',e=>{e.preventDefault();if(!liveMarketDraft)return;const price=Number(panel.querySelector('#liveMarketPrice').value);if(!Number.isSafeInteger(price)||price<1){liveMarketNotice='판매가는 1C 이상의 정수여야 합니다.';panel.querySelector('#liveMarketNotice').textContent=liveMarketNotice;return;}const d=liveMarketDraft;send('list',d.kind==='unit'?{kind:'unit',uid:d.value,price}:{kind:'item',index:d.value,price});});
  panel.querySelector('#liveMarketDismiss')?.addEventListener('click',()=>{liveMarketDraft=null;liveMarketStamp='';liveMarketUi(net,slot,players)});
  panel.querySelectorAll('[data-market-buy]').forEach(b=>b.onclick=()=>send('buy',{listingId:Number(b.dataset.marketBuy)}));
  panel.querySelectorAll('[data-market-cancel]').forEach(b=>b.onclick=()=>send('cancel',{listingId:Number(b.dataset.marketCancel)}));
  panel.querySelector('#liveMarketToggle').onclick=()=>{liveMarketCollapsed=!liveMarketCollapsed;panel.classList.toggle('m808-collapsed',liveMarketCollapsed);const t=panel.querySelector('#liveMarketToggle');t.textContent=liveMarketCollapsed?'거래 상점 열기 ▴':'거래 상점 접기 ▾';t.setAttribute('aria-expanded',String(!liveMarketCollapsed));};
  panel.querySelectorAll('[data-market-item]').forEach(b=>b.onclick=()=>liveSetMarketDraft('item',Number(b.dataset.marketItem)));
  panel.querySelectorAll('[data-market-unit]').forEach(b=>b.onclick=()=>liveSetMarketDraft('unit',Number(b.dataset.marketUnit)));
  panel.querySelector('#liveMarketReady').onclick=()=>send('ready',{ready:!state.ready?.[slot]});
  bindItemTooltips(panel);
 }
 const time=panel.querySelector('#liveMarketTime');if(time)time.textContent=remaining>3600?'훈련':remaining+'초';
}

// M8-04: server-authoritative three-lot public auction.
// M8-05: server-authoritative boss UI. Reuses the normal 3x3/3x6 combat renderer.
let liveBossStamp='';
function liveBossUi(net,slot){
 let panel=document.querySelector('#liveBossPanel');
 if(!panel){panel=document.createElement('section');panel.id='liveBossPanel';panel.hidden=true;document.body.appendChild(panel);
  const st=document.createElement('style');st.id='liveBossStyle';st.textContent=`
  #liveBossPanel{position:fixed;z-index:14500;right:14px;top:70px;width:min(360px,calc(100vw - 28px));max-height:min(72dvh,570px);overflow:auto;color:#f0edf5;pointer-events:none;font-family:inherit}
  #liveBossPanel[hidden]{display:none!important}#liveBossPanel .boss-report{background:rgba(14,14,29,.96);border:1px solid #a155b3;border-radius:16px;box-shadow:0 12px 50px #0008;padding:16px;display:grid;gap:8px}
  #liveBossPanel small{letter-spacing:.12em;color:#c993dd;font-size:calc(10px + 2pt)}#liveBossPanel h2{margin:0;font-size:calc(24px + 2pt);color:#f4ddff}#liveBossPanel p{margin:0;line-height:1.5;font-size:calc(12px + 2pt)}
  #liveBossPanel .boss-tier{font-size:calc(12px + 2pt);color:#ffeab9}#liveBossPanel .boss-reward{background:#ffffff10;border-radius:8px;padding:8px 10px}
  #liveBossPanel .boss-result{font-size:calc(16px + 2pt);font-weight:700;color:#d8b9ff}#liveBossPanel .boss-loss{color:#ffc5c5}#liveBossPanel .m808-boss-art{display:block;width:100%;height:115px;object-fit:contain;object-position:center bottom;filter:drop-shadow(0 7px 15px #0009)}
  @media(max-width:760px){#liveBossPanel{left:8px;right:8px;top:57px;width:auto;max-height:30dvh}#liveBossPanel .boss-report{padding:8px 11px;gap:3px}#liveBossPanel h2{font-size:calc(17px + 2pt)}#liveBossPanel p{font-size:calc(11px + 2pt)}}
  `;document.head.appendChild(st);
 }
 const b=net?.boss,active=net?.kind==='boss'&&['special','combat','result'].includes(net.phase)&&b;
 panel.hidden=!active;if(!active){liveBossStamp='';return}
 const info=b.info, personal=b.personal, won=personal?.won;
 const base=`${info.reward.credits}C · 기본템 ${info.reward.basics}개${info.reward.completes?' · 완성템 '+info.reward.completes+'개':''}`;
 const result=net.phase==='result'?(won?'처치 성공 · 전용 버프 획득':'처치 실패 · 위로 보상 지급'):net.phase==='special'?'보스 등장 · 곧 전투 시작':net.phase==='combat'?'보스 교전 중 · 60초 제한':'';
 const stamp=[net.round,net.phase,b.id,b.settled,personal?.won,info.health,b.award?.rewards?.length].join(':');
 panel.classList.toggle('m808-boss-result',net.phase==='result');
 if(stamp!==liveBossStamp){liveBossStamp=stamp;panel.innerHTML=`<div class="boss-report"><small>${net.round}라운드</small><img class="m808-boss-art" src="${esc(byId[b.id]?.asset?.sd||'')}" alt="${esc(info.name)}" draggable="false"><h2>${esc(info.name)} <span class="boss-tier">TIER ${info.tier}</span></h2><p>${esc(info.pattern)} · 체력 ${info.health.toLocaleString()} · 방어력 ${info.defense} · ${info.interval}초 패턴</p><p class="boss-reward">처치 보상: ${esc(base)}</p><p class="boss-reward">전용 버프: ${esc(info.buffText)}</p><p class="boss-result ${net.phase==='result'&&!won?'boss-loss':''}">${esc(result)}</p>${net.phase==='result'?`<p>${won?'다음 라운드부터 버프 적용':'위로 보상 2C · 기본템 1개 · 플레이어 체력 손실 없음'}</p><p class="m808-boss-award">${(b.award?.rewards||[]).map(r=>r.type==='credits'?'+'+r.value+'C':r.type==='basic'?LIVEItems.baseNames[r.value]:r.type==='complete'?LIVEItems.recipes[r.value]?.[0]||'완성 장비':r.type).map(esc).join(' · ')||'보상 정산 중'}</p>`:''}</div>`}
}
let liveAuctionStamp='',liveAuctionNotice='',liveAuctionCollapsed=false,liveAuctionLastResultKey='';
function liveAuctionUi(net,slot,players){
 let panel=document.querySelector('#liveAuctionPanel');if(!panel){panel=document.createElement('section');panel.id='liveAuctionPanel';panel.hidden=true;document.body.appendChild(panel)}
 // A final lot settles when the server has already switched to result phase.
 if(net?.phase==='result'&&net.kind==='auction'&&net.auction?.lastResult){
  const r=net.auction.lastResult, key=[net.round,r.lotIndex,r.status,r.winnerSlot].join(':');
  if(liveAuctionLastResultKey!==key){
   liveAuctionLastResultKey=key;const x=net.auction.lots[r.lotIndex],reward=x?.reward;
   if(reward){const label=reward.type==='item'?LIVEItems.displayName(reward.item):reward.type==='unit'?displayName(byId[reward.characterId])+' '+('★'.repeat(reward.star)):reward.type==='unit-choice'?'2코스트 실험체 선택권':reward.info?.name||reward.effect;const winner=players?.find(p=>p.slot===r.winnerSlot)?.name||'참가자';liveShowAuctionResult(r.status!=='sold'?'유찰 · '+label:r.winnerSlot===slot?'낙찰 성공 · '+label+' 획득 ('+r.price+'C)':winner+' 낙찰 · '+label+' ('+r.price+'C)',r.winnerSlot===slot&&r.status==='sold');}
  }
 }
 const active=net?.phase==='special'&&net.specialType==='auction'&&!!net.auction&&(net.hp?.[slot]??0)>0;
 if(active&&panel.hidden){panel.classList.add('m909-opening');setTimeout(()=>panel.classList.remove('m909-opening'),1100)}
 panel.hidden=!active;panel.classList.toggle('m808-collapsed',liveAuctionCollapsed);if(!active){liveAuctionStamp='';liveAuctionCollapsed=false;return}
 const a=net.auction,lot=a.lots[a.index],stamp=JSON.stringify([net.round,a.revision,gameState.credits,slot]);
 const member=s=>players?.find(p=>p.slot===s)?.name||('참가자 '+(s+1));
 if(stamp!==liveAuctionStamp){liveAuctionStamp=stamp;
  const prev=panel.querySelector('#liveAuctionAmount')?.value;
  const renderLot=x=>{
   const r=x.reward,info=r.type==='effect'?r.info:null,unit=r.type==='unit'?byId[r.characterId]:null;
   return `<div class="live-auction-lot ${x.index===a.index?'is-current':''} ${x.status}"><small>LOT ${x.index+1} · ${x.kind==='complete'?'완성 아이템':x.kind==='unit2'?'2코스트 실험체 선택권':x.kind==='unit3'?'3코스트 1성':'특수 팀 효과'}</small><div class="live-auction-visual">${r.type==='item'?itemIconMarkup(r.item):r.type==='unit'?characterPortrait(unit,'live-market-portrait'):r.type==='unit-choice'?'<span class="m1007-auction-choice-icon">◈</span>':m809EffectIcon(r.effect)}</div><b>${esc(r.type==='item'?LIVEItems.displayName(r.item):r.type==='unit'?displayName(unit)+' '+('★'.repeat(r.star)):r.type==='unit-choice'?'원하는 2코스트 실험체 1명':info?.name||r.effect)}</b><small>${esc(r.type==='item'?itemTooltip(r.item):r.type==='unit'?unit?.role||'':r.type==='unit-choice'?'낙찰 후 원하는 실험체를 선택합니다. 상점 재고를 소모하지 않습니다.':info?.detail||'')}</small><span>${x.status==='upcoming'?'대기':x.status==='bidding'?'경매 중':x.status==='sold'?`낙찰 ${x.bid}C`:'유찰'}</span></div>`;
  };
  panel.innerHTML=`<button type="button" class="m808-special-toggle" id="liveAuctionToggle" aria-expanded="${!liveAuctionCollapsed}">${liveAuctionCollapsed?"경매 열기 ▴":"경매 접기 ▾"}</button><div class="live-auction-card" role="dialog" aria-label="공개 경매"><header><small>${net.round}라운드</small><h2>공개 경매 <span id="liveAuctionTime"></span></h2><p>세 매물은 처음부터 공개 · 하나씩 진행 · 15초 제한 · 남은 3초 이내 입찰 시 5초 연장</p></header><div class="live-auction-lots">${a.lots.map(renderLot).join('')}</div>${lot?`<section class="live-auction-bid"><p>진행 중: <b>${esc(lot.reward.type==='effect'?lot.reward.info?.name:lot.reward.type==='item'?LIVEItems.displayName(lot.reward.item):lot.reward.type==='unit-choice'?'2코스트 실험체 선택권':displayName(byId[lot.reward.characterId]))}</b></p><p>최고가 <strong>${creditHtml(lot.bid)}</strong> ${lot.bidderSlot!==null?'· 최고 입찰자 '+esc(member(lot.bidderSlot)):'· 아직 입찰 없음'} ${lot.bidderSlot===slot?'(내 입찰금 예약 중)':''}</p><form id="liveAuctionForm"><label>입찰 크레딧 <input type="number" min="${lot.bid+1}" step="1" inputmode="numeric" id="liveAuctionAmount" value="${Math.max(lot.bid+1,Number(prev)||1)}" required></label><button type="submit">입찰하기</button></form><small>보유 ${gameState.credits}C · 입찰금 즉시 예약 / 상회 시 이전 입찰금 전액 환불</small></section>`:''}<p id="liveAuctionNotice" role="status">${esc(liveAuctionNotice)}</p></div>`;
  panel.querySelector('#liveAuctionToggle').onclick=()=>{liveAuctionCollapsed=!liveAuctionCollapsed;panel.classList.toggle('m808-collapsed',liveAuctionCollapsed);const t=panel.querySelector('#liveAuctionToggle');t.textContent=liveAuctionCollapsed?'경매 열기 ▴':'경매 접기 ▾';t.setAttribute('aria-expanded',String(!liveAuctionCollapsed));};
  panel.querySelector('#liveAuctionForm')?.addEventListener('submit',async e=>{e.preventDefault();const amount=Number(panel.querySelector('#liveAuctionAmount').value),btn=panel.querySelector('[type="submit"]');if(!Number.isSafeInteger(amount)||amount<=lot.bid){liveAuctionNotice='현재 최고가보다 최소 1C 높게 입찰하십시오.';panel.querySelector('#liveAuctionNotice').textContent=liveAuctionNotice;return;}btn.disabled=true;try{await window.LIVEMultiplayer.auction(amount);liveAuctionNotice='입찰 성공 · 서버 응답 대기';}catch(error){liveAuctionNotice=error.message||'입찰 실패';}finally{if(btn.isConnected)btn.disabled=false;const n=panel.querySelector('#liveAuctionNotice');if(n)n.textContent=liveAuctionNotice;}});
 }
 const t=panel.querySelector('#liveAuctionTime');if(t)t.textContent=a.endsAt>Date.now()+3600000?'훈련':Math.max(0,Math.ceil((a.endsAt-Date.now())/1000))+'초';
 const result=a.lastResult;const resultKey=result?[net.round,result.lotIndex,result.status,result.winnerSlot].join(':'):'';
 if(resultKey&&resultKey!==liveAuctionLastResultKey){liveAuctionLastResultKey=resultKey;const ended=a.lots[result.lotIndex];if(ended){const reward=ended.reward;const label=reward.type==='item'?LIVEItems.displayName(reward.item):reward.type==='unit'?displayName(byId[reward.characterId])+' '+('★'.repeat(reward.star)):reward.type==='unit-choice'?'2코스트 실험체 선택권':reward.info?.name||reward.effect;const text=result.status==='sold'?(result.winnerSlot===slot?'낙찰 성공 · '+label+' 획득 ('+result.price+'C)':member(result.winnerSlot)+' 낙찰 · '+label+' ('+result.price+'C)'):'유찰 · '+label;liveShowAuctionResult(text,result.winnerSlot===slot&&result.status==='sold');}}
}


// M8-09: visible combat outcome + own damage table, fed by the replay's real damage counters.
let m809LastRanking=[],m809ResultSeen='';
function m809DamageRows(){
 const actual=window.LIVEMultiplayer?.getRoom?.()?.game;
 if(actual?.bye||actual?.battle?.auto)m809LastRanking=[];else if(actual?.phase==='result'&&actual.kind==='pvp')m809LastRanking=actual.battle?.damageRanks||[];
 else if(units?.length){const ranked=units.filter(u=>u.team==='A'&&u.role!=='소환수').map(u=>({id:u.id,name:displayName(byId[u.characterId]||{name:u.name,id:u.characterId}),damage:Math.round([u,...units.filter(v=>v.team===u.team&&v.role==='소환수'&&v.ownerId===u.id)].reduce((sum,v)=>sum+Object.values(v.damage||{}).reduce((s,n)=>s+(Number(n)||0),0),0))}));
 if(ranked.length)m809LastRanking=ranked.sort((a,b)=>b.damage-a.damage);
 }
 const container=document.querySelector('#m809DamageRanks');if(!container)return;
 const max=Math.max(1,...m809LastRanking.map(u=>u.damage));container.innerHTML=m809LastRanking.length?m809LastRanking.map((u,i)=>`<div class="m809-rank-row"><small>${i+1}</small><b>${esc(u.name)}</b><i><i style="width:${Math.max(0,u.damage/max*100)}%"></i></i><strong>${u.damage.toLocaleString()}</strong></div>`).join(''):(actual?.bye?'<p>부전승 · 전투 피해량 없음</p>':actual?.battle?.auto?'<p>자동 판정 · 전투 피해량 없음</p>':'<p>전투 데이터 집계 중</p>');
}
function m809UpdateDamagePanel(visible){
 let panel=document.querySelector('#m809DamagePanel');if(!panel){panel=document.createElement('section');panel.id='m809DamagePanel';panel.innerHTML='<div class="m809-panel-title">아군 피해량 <small>누적 피해</small></div><div id="m809DamageRanks"></div>';document.body.appendChild(panel)}
 panel.hidden=!visible||document.body.dataset.appMode!=='game';if(!panel.hidden)m809DamageRows();
}
function m809ShowResult(net,slot){
 let panel=document.querySelector('#m809MatchResult');if(!panel){panel=document.createElement('div');panel.id='m809MatchResult';panel.setAttribute('role','status');panel.setAttribute('aria-live','polite');document.body.appendChild(panel)}
 const key=net.phase==='result'?`${net.round}:${net.kind}:${net.phase}`:'';if(!key){panel.hidden=true;return}if(net.kind==='pvp')m809LastRanking=net.bye||net.battle?.auto?[]:net.battle?.damageRanks||[];
 if(m809ResultSeen===key)return;m809ResultSeen=key;
 const isExperiment=net.kind==='experiment';
 if(net.kind==='boss'){panel.hidden=true;return}
 const outcome=net.bye?'부전승':net.battle?.outcome;
 let title='라운드 종료',detail='';
 if(isExperiment){const a=net.experiment?.award;title=a?'번외 실험 완료':'번외 실험 결과';detail=a?`획득 ${a.credits||0}C · 숙련도 ${a.exp||0} EXP · 기본 재료 ${(a.items||[]).length}개`:'결과 및 보상 정산 확인 중';}
 else if(net.kind==='pvp'){title=net.bye?'부전승':outcome==='A팀 승리'?'승리':outcome==='B팀 승리'?'패배':outcome==='무승부'?'무승부':outcome==='양 팀 패배'?'양 팀 패배':'전투 종료';detail='서버 판정 · 라운드 '+net.round;}
 else if(net.kind==='farm'){title='파밍 완료';detail='획득한 보상은 인벤토리에서 확인할 수 있습니다';}
 panel.className='m809-match-result '+(title==='승리'?'won':title==='패배'?'lost':'');panel.hidden=false;
 panel.innerHTML=`<small>${net.round}라운드</small><strong>${esc(title)}</strong><span>${esc(detail)}</span>${net.kind==='pvp'?'<div class="m809-result-damage-title">아군 피해량</div><div id="m809ResultDamage"></div>':''}`;
 if(net.kind==='pvp'){const dst=panel.querySelector('#m809ResultDamage');const mx=Math.max(1,...m809LastRanking.map(u=>u.damage));dst.innerHTML=m809LastRanking.map((u,i)=>`<div class="m809-rank-row"><small>${i+1}</small><b>${esc(u.name)}</b><i><i style="width:${u.damage/mx*100}%"></i></i><strong>${u.damage.toLocaleString()}</strong></div>`).join('')||'전투 피해량 정보 없음';}
}


// M9-07 pre-battle purple tactics, with server-authoritative validation.
let m907StrategyOpen=false,m907StrategyStamp='';
function m907PurpleStrategyUi(me,net){
 let panel=document.getElementById('m907PurpleStrategy');
 if(!panel){panel=document.createElement('aside');panel.id='m907PurpleStrategy';document.body.appendChild(panel);}
 const active=document.body.dataset.appMode==='game'&&net?.phase==='prep'&&!!me?.augments?.some(x=>(x.id||x).startsWith('P'));
 panel.hidden=!active;if(!active){m907StrategyStamp='';return}
 const cards=me.augments.filter(x=>x.tier==='purple'||(x.id||'').startsWith('P'));const ids=new Set(cards.map(x=>x.id||x));
 const owned=me.assets?.owned||[],board=owned.filter(o=>o.location==='board');const items=me.assets?.items||[];
 const choices=me.purpleChoice||{};
  if(ids.has('P43')&&!choices.baitId)m907StrategyOpen=true;
 const escOpt=(v,current,name)=>`<option value="${esc(String(v))}" ${String(current)===String(v)?'selected':''}>${esc(String(name))}</option>`;
 const row=(label,kind,options,current)=>`<label>${label}<select data-m907-choice="${kind}">${options.map(([v,n])=>escOpt(v,current,n)).join('')}</select></label>`;
 const unitOptions=board.map(o=>['A:'+o.characterId+':'+o.uid,`${displayName(byId[o.characterId]||{name:o.characterId})} ★${o.star}`]);
 const allKinds=[...(ids.has('P02')?[row('초월자 대상','transcendId',unitOptions,choices.transcendId)]:[]),...(ids.has('P43')?[row('유혹하는 미끼 대상','baitId',unitOptions,choices.baitId)]:[]),...(ids.has('P14')?[row('천재 양성소 지정 실험체','target',roster.filter(r=>!r.pveOnly).map(r=>[r.id,r.name]),choices.target)]:[]),...(ids.has('P08')?[row('집단 진화 소속','affiliation',[...new Set(roster.flatMap(r=>r.affiliations||[]))].map(x=>[x,x]),choices.affiliation)]:[]),...(ids.has('P03')?[row('금지된 조합법 복사 장비','item',[...new Set(board.flatMap(o=>o.items||[]))].map(x=>[x,x]),choices.item)]:[]),...(ids.has('P41')?[row('전투 지령서','tactic',[['rush','전격전'],['shield','철벽전'],['long','장기전']],choices.tactic||'rush')]:[])];
 if(ids.has('P25')){
  const initial=choices.tiles||board.slice(0,2).map(o=>[o.x,o.y]);const selected=new Set(initial.map(v=>v.join(',')));
  allKinds.push(`<fieldset class="m1115-tile-picker"><legend>전장 설계자 · 강화칸 2개</legend><div class="m1115-picker-head"><span>후열</span><span>중열</span><span>전열</span></div><div class="m1115-picker-grid">${Array.from({length:9},(_,i)=>{const x=i%3,y=Math.floor(i/3),key=x+','+y,on=selected.has(key),u=board.find(o=>o.x===x&&o.y===y);return `<button type="button" data-m1115-pick="${key}" aria-pressed="${on}" title="${['후열','중열','전열'][x]} ${y+1}행">${on?'◆':'·'}${u?`<small>${esc(displayName(byId[u.characterId]))}</small>`:''}</button>`}).join('')}</div><button type="button" data-m907-tiles ${selected.size!==2?'disabled':''}>강화칸 적용</button></fieldset>`);
 }
 if(ids.has('P19')){
  const list=items.map((name,i)=>[i,`${name} (${i+1}번)`]).filter(([i])=>!LIVEItems.all[items[i]]?.basic&&!items[i].startsWith('초월:'));
  allKinds.push(`<fieldset class="m907-strategy-forge"><legend>초월의 대장간</legend>${row('첫 재료','forge1',list,list[0]?.[0])}${row('두 번째 재료','forge2',list,list[1]?.[0])}${row('제작 장비','forgeKind',[['공격','초월 공격'],['주문','초월 주문'],['수호','초월 수호']],'공격')}<button data-m907-forge ${list.length<2?'disabled':''}>완성 아이템 2개로 초월 제작</button></fieldset>`);
 }
 if(!allKinds.length){panel.hidden=true;return}
 const stamp=JSON.stringify([cards.map(x=>x.id),board,items,choices,net.round,m907StrategyOpen]);if(m907StrategyStamp===stamp)return;m907StrategyStamp=stamp;
 panel.innerHTML=`<button type="button" class="m907-strategy-trigger" aria-expanded="${m907StrategyOpen}">✦ 보라 전략 ${m907StrategyOpen?'접기':'설정'}</button>${m907StrategyOpen?`<div class="m907-strategy-body"><strong>R${net.round} · 보라 전술 설정</strong>${ids.has('P43')?`<p class="m910-bait-status" role="status">${choices.baitId?'지정된 미끼: '+esc((()=>{const chosen=board.find(o=>'A:'+o.characterId+':'+o.uid===choices.baitId);return chosen?(displayName(byId[chosen.characterId]||{name:chosen.characterId})):'재지정 필요'})()):'미끼가 지정되지 않았습니다. 전투 시작 전 아군 한 명을 선택하세요.'}</p>`:''}${allKinds.join('')}<small>선택 변경은 서버에 저장됩니다. 전투 시작 전까지 수정할 수 있습니다.</small></div>`:''}`;
 panel.querySelector('.m907-strategy-trigger').onclick=()=>{m907StrategyOpen=!m907StrategyOpen;m907StrategyStamp='';m907PurpleStrategyUi(me,net)};
 panel.querySelectorAll('[data-m907-choice]').forEach(s=>{if(s.dataset.m907Choice.startsWith('forge'))return;s.onchange=()=>{window.LIVEMultiplayer?.purpleConfig?.(s.dataset.m907Choice,s.value).catch(e=>{console.warn(e);alert(e.message)})}});
 const pickers=[...panel.querySelectorAll('[data-m1115-pick]')],applyTiles=panel.querySelector('[data-m907-tiles]');
 for(const btn of pickers)btn.onclick=()=>{const chosen=pickers.filter(v=>v.getAttribute('aria-pressed')==='true'),on=btn.getAttribute('aria-pressed')==='true';if(!on&&chosen.length===2)return;btn.setAttribute('aria-pressed',String(!on));btn.firstChild.textContent=on?'·':'◆';applyTiles.disabled=pickers.filter(v=>v.getAttribute('aria-pressed')==='true').length!==2;};
 applyTiles?.addEventListener('click',()=>{const tiles=pickers.filter(v=>v.getAttribute('aria-pressed')==='true').map(v=>v.dataset.m1115Pick.split(',').map(Number));if(tiles.length!==2)return;window.LIVEMultiplayer?.purpleConfig?.('tiles',tiles).catch(e=>alert(e.message))});
 panel.querySelector('[data-m907-forge]')?.addEventListener('click',()=>{const i=Number(panel.querySelector('[data-m907-choice=forge1]').value),j=Number(panel.querySelector('[data-m907-choice=forge2]').value),kind=panel.querySelector('[data-m907-choice=forgeKind]').value;if(i===j){alert('다른 두 장비를 골라.');return}window.LIVEMultiplayer?.economy?.('forge',{index:i,otherIndex:j,kind}).catch(e=>alert(e.message))});
}
// M9-07: violet energy pulses for authoritative battle-event effects.
let m907PhaseSignature='';
// M10-20: show the same authoritative major infusion events to both researchers.
const m1020MajorIds=new Set(['P02','P03','P04','P05','P06','P07','P08','P10','P11','P12','P13','P15','P17','P20','P24','P25','P31','P33','P34','P35','P37','P39','P40','P41','P42','P43','P44','P48','P49']);
let m1020AlertIndex=0;
function m1020ClearAlerts(){m1020AlertIndex=0;document.querySelector('#m1020InfusionAlerts')?.remove();document.querySelector('#m910DiceResult')?.remove();}
function m907AugmentVfx(event){
 if(!event||!m1020MajorIds.has(event.id))return;
 // Repeated periodic events stay local to VFX unless they change the course of battle.
 if(event.time>0&&!['P05','P07','P11','P13','P15','P17','P44','P48'].includes(event.id))return;
 let hud=document.querySelector('#m1020InfusionAlerts');if(!hud){hud=document.createElement('aside');hud.id='m1020InfusionAlerts';hud.setAttribute('role','status');hud.setAttribute('aria-live','polite');document.body.appendChild(hud)}
 const el=document.createElement('div');el.className='m1020-infusion-alert '+(event.team==='A'?'own':'enemy');
 const name=window.LIVEPurpleCards?.byId?.[event.id]?.name||event.name||event.id;
 const header=document.createElement('b');header.textContent=`${event.team==='A'?'아군':'상대'} · ${name}`;const detail=document.createElement('span');detail.textContent=String(event.detail||'실험 변수 적용');const icon=document.createElement('img');icon.className='m1113-infusion-icon';icon.alt='';if(/^(?:[GB]\d{3}|P\d{2})$/.test(String(event.id))){icon.src='assets/infusions/'+event.id+'.png';header.prepend(icon);}el.append(header,detail);hud.appendChild(el);while(hud.children.length>6)hud.firstElementChild.remove();setTimeout(()=>el.remove(),2200);
}
function m1020AuthoritativeAlerts(time){const net=window.LIVEMultiplayer?.getRoom?.()?.game;if(!net||!isOnlineMatch())return false;const list=net.kind==='farm'?net.augmentEvents:net.battle?.augmentEvents;if(!Array.isArray(list))return false;while(m1020AlertIndex<list.length&&list[m1020AlertIndex].time<=time+1e-7){const e=list[m1020AlertIndex++];if(!document.hidden&&time-e.time<=2.2)m907AugmentVfx(e)}return true}
function m907RoundTransition(net){
 // M10-17: retired purple phase banner. Keep the tracker, never create the old DOM.
 m907PhaseSignature=net.round+':'+net.phase;
 document.querySelectorAll('.m907-round-transition').forEach(el=>el.remove());
}
// M9-01: authoritative, personal augment choice. Re-render only for state changes, not each 250ms clock tick.
let m901AugmentStamp='',m901AugmentNotice='',m901AugmentBusy=false,m902PreviousOffers=[];
let m910AugmentCollapsed=true,m1012AugmentRound=null;
// M10-14: shift-only detailed infusion text. Touch users get one optional expand button.
// Updating textContent in place preserves card focus, reroll buttons and server state.
let m1014InfusionShiftHeld=false;
function m1014SyncInfusionDescriptions(panel=document.querySelector('#liveAugmentPanel')){
 if(!panel||panel.hidden)return;
 panel.querySelectorAll('.m902-infusion-card .m1014-infusion-description').forEach(p=>{
  const card=p.closest('.m902-infusion-card');
  const detailed=m1014InfusionShiftHeld||card?.dataset.m1014TouchFull==='true';
  if(p.dataset.m1014Visible!==String(detailed)){
   p.textContent=detailed?(p.dataset.infusionFull||''):(p.dataset.infusionBrief||'');
   p.dataset.m1014Visible=String(detailed);
  }
  p.classList.toggle('m1014-expanded',detailed);
 });
}
document.addEventListener('keydown',e=>{
 if(e.key==='Shift'&&!m1014InfusionShiftHeld){m1014InfusionShiftHeld=true;m1014SyncInfusionDescriptions();}
});
document.addEventListener('keyup',e=>{
 if(e.key==='Shift'){m1014InfusionShiftHeld=false;m1014SyncInfusionDescriptions();}
});
window.addEventListener('blur',()=>{
 if(m1014InfusionShiftHeld){m1014InfusionShiftHeld=false;m1014SyncInfusionDescriptions();}
});
const m907AssetPromises=new Map(),m907SentRounds=new Set();
function m907PreloadAssets(round){
 if(m907AssetPromises.has(round))return m907AssetPromises.get(round);
 const r=window.LIVEMultiplayer?.getRoom?.(),me=r?.players?.find(p=>p.id===window.LIVEMultiplayer.getPlayerId()),opponent=r?.players?.find(p=>p.slot===r.game?.opponentSlot);
 const entries=[...(me?.team||[]),...(opponent?.team||[]),...(me?.assets?.owned||[]),...(opponent?.scout?.bench||[])];
 const sources=[...new Set(entries.map(e=>byId[e.characterId]?.asset?.sd).filter(Boolean))];
 const arena=r?.game?.region;if(arena)sources.push('assets/battlefields/floor/'+arena+'.webp');
 const images=sources.map(src=>new Promise((resolve,reject)=>{const image=new Image();image.decoding='async';image.onload=()=>image.decode?.().then(resolve,resolve)||resolve();image.onerror=()=>reject(new Error('에셋 다운로드 실패: '+src));image.src=src;}));
 const task=Promise.all([...images,document.fonts?.ready||Promise.resolve()]);m907AssetPromises.set(round,task);task.catch(()=>{if(m907AssetPromises.get(round)===task)m907AssetPromises.delete(round);});return task;
}
function m907ReportAssets(net){
 if(!['prep','augment-sync'].includes(net.phase)||!net.augment?.selected||net.augment.downloadReady||m907SentRounds.has(net.round))return;
 m907SentRounds.add(net.round);const roomToken=window.LIVEMultiplayer?.getToken();
 m907PreloadAssets(net.round).then(()=>{if(roomToken!==window.LIVEMultiplayer?.getToken())return;const ready=window.LIVEMultiplayer?.augmentAssetsReady;if(!ready)throw new Error('멀티플레이 다운로드 동기화 기능 없음');return ready(net.round)}).catch(err=>{if(roomToken!==window.LIVEMultiplayer?.getToken())return;m907SentRounds.delete(net.round);m901AugmentNotice='에셋 로딩이 완료되지 않았습니다: '+err.message+' · 새로고침 후 재시도';m901AugmentStamp='';console.warn(err)});
}
function liveAugmentUi(net,slot){
 let panel=document.querySelector('#liveAugmentPanel');
 if(!panel){panel=document.createElement('section');panel.id='liveAugmentPanel';panel.hidden=true;document.body.appendChild(panel);}
 panel._liveNet=net;
 const active=['prep','augment','augment-sync'].includes(net?.phase)&&!!net.augment&&net.hp?.[slot]>0;
 if(active&&m1012AugmentRound!==net.round){m1012AugmentRound=net.round;m910AugmentCollapsed=false;m901AugmentStamp='';m901AugmentBusy=false;panel._pending=null;panel.classList.remove('m1113-selection-settled');delete panel.dataset.selectionRound;}
 if(active&&panel.dataset.openedRound!==String(net.round)){panel.dataset.openedRound=String(net.round);panel.classList.add('m909-opening');setTimeout(()=>panel.classList.remove('m909-opening'),1000)}
 panel.hidden=!active;
  panel.classList.toggle('m1012-integrated',active&&net.phase==='prep');panel.classList.toggle('m910-collapsed',m910AugmentCollapsed);
  document.body.classList.toggle('m901-augment-active',active&&!m910AugmentCollapsed);
 if(!active){panel._pending=null;m901AugmentStamp='';m901AugmentNotice='';m901AugmentBusy=false;m902PreviousOffers=[];return;}
 panel._liveNet=net;m907ReportAssets(net);const a=net.augment,tier=a.tier||'gray',tierName={gray:'1단계',blue:'2단계',purple:'3단계'}[tier]||tier;
 const stamp=JSON.stringify([net.round,tier,a.offers?.map(x=>x.id),a.rerollsLeft,a.rerollsUsed,a.selected?.id,m910AugmentCollapsed]);
 if(stamp!==m901AugmentStamp){
  m901AugmentStamp=stamp;
  const chosen=!!a.selected;
  const changedCards=(a.offers||[]).map((c,i)=>m902PreviousOffers[i]!==c.id);
  m902PreviousOffers=(a.offers||[]).map(c=>c.id);
  const markup=`<button type="button" class="m910-augment-collapse" data-m910-collapse aria-expanded="${!m910AugmentCollapsed}">${m910AugmentCollapsed?(chosen?'✓ 인퓨전 선택 완료 · 다시 보기':'● 인퓨전 미선택 · 펼치기 ▾'):'인퓨전 접기 ▴'}</button><div class="m901-augment-modal ${esc(tier)} ${chosen?'m904-selected':''}" role="dialog" aria-modal="true" aria-labelledby="m901AugmentTitle">
   <header><div><small>${net.round}라운드</small><h2 id="m901AugmentTitle">${esc(tierName)} 인퓨전 수신</h2><p>상점과 편성을 확인하며 세 가지 중 하나를 선택할 수 있습니다.</p></div><div class="m901-augment-clock"><small>연결 종료까지</small><strong id="m901AugmentTime">60</strong><small>초</small></div></header>
   <div class="m901-augment-cards">${(a.offers||[]).map((c,i)=>`<article class="m902-infusion-card ${changedCards[i]?'m902-animate':''}" style="--seq:${i}" data-infusion-slot="${i}" data-infusion-id="${esc(c.id)}" data-infusion-help="${esc(m910Effect(window.LIVEInfusionText.explain(c)))}" ${chosen&&a.selected.id===c.id?'data-selected="true"':''}><div class="m902-card-meta"><span>${esc(tierName)} // ${c.tier==='blue'?(c.targetType==='role'?'역할 특화':'소속 특화'):'공통'}</span><span class="m902-activity">연결 완료</span></div><div class="m902-emblem" aria-hidden="true">${infusionIcon(c.id)}</div>${c.tier==='blue'?`<div class="m1013-specialty">특화 시너지 · <strong>${esc(c.target)}</strong><small>${c.targetType==='role'?'역할':'소속'}</small></div>`:''}<h3>${esc(c.name)}</h3><p class="m1014-infusion-description" data-infusion-brief="${esc(m1010InfusionSummary(c,m910Effect(window.LIVEInfusionText.explain(c))))}" data-infusion-full="${esc(m910Effect(window.LIVEInfusionText.explain(c)))}">${esc(m1010InfusionSummary(c,m910Effect(window.LIVEInfusionText.explain(c))))}</p><span class="m1014-infusion-shift-hint" aria-hidden="true">SHIFT 누르는 동안 상세 설명</span><button type="button" class="m1014-infusion-touch-toggle" data-infusion-touch-detail="${i}" aria-expanded="false">상세 설명 보기 ▾</button><small class="m902-status">${c.prototype?'미구현 · 시범 카드':c.tier==='blue'?'2단계 · 전투 및 상점 효과':c.tier==='purple'?'3단계 · 특수 전투 및 경제 효과':'1단계 · 효과 개발 중'}</small><div class="m902-download">동기화 완료<i></i></div><div class="m902-card-buttons"><button type="button" data-augment-pick="${i}" ${chosen?'disabled':''}>${chosen?(a.selected.id===c.id?'✓ 설치 완료':'선택 종료'):'인퓨전 설치'}</button><button type="button" class="m902-reroll" data-augment-reroll="${i}" ${chosen||(a.rerollsUsed||[]).includes(i)?'disabled':''} aria-label="${i+1}번째 카드 재수신">${(a.rerollsUsed||[]).includes(i)?'재수신 완료':'⟳ 재수신'}</button></div></article>`).join('')}</div>
   <footer><span>효과를 확인하고 선택해 주세요.</span><span>${a.readyCount}명 선택 완료</span><span>재수신 ${a.rerollsLeft}/3</span></footer><p id="m901AugmentNotice" role="status">${esc(m901AugmentNotice||(chosen?'인퓨전 선택 완료 · 준비와 편성을 계속할 수 있습니다.':'준비 시간 종료 시 미선택 인퓨전은 자동 선택됩니다.'))}</p>
  </div>`;
  const existing=panel.querySelector('.m901-augment-modal');
  if(!existing||panel.dataset.renderedRound!==String(net.round)){panel.innerHTML=markup;panel.dataset.renderedRound=String(net.round);}
  else{
   const tpl=document.createElement('template');tpl.innerHTML=markup;const next=tpl.content;
   const collapse=panel.querySelector('[data-m910-collapse]'),nextCollapse=next.querySelector('[data-m910-collapse]');collapse.textContent=nextCollapse.textContent;collapse.setAttribute('aria-expanded',nextCollapse.getAttribute('aria-expanded'));
   const nextModal=next.querySelector('.m901-augment-modal');existing.classList.toggle('m904-selected',chosen);
   const cards=existing.querySelector('.m901-augment-cards');for(const newCard of nextModal.querySelectorAll('.m902-infusion-card')){const oldCard=cards.querySelector(`[data-infusion-slot="${newCard.dataset.infusionSlot}"]`);if(!oldCard){cards.append(newCard);continue;}if(oldCard.dataset.infusionId!==newCard.dataset.infusionId){oldCard.replaceWith(newCard);continue;}if(newCard.hasAttribute('data-selected'))oldCard.setAttribute('data-selected','true');else oldCard.removeAttribute('data-selected');for(const attr of ['data-augment-pick','data-augment-reroll']){const btn=oldCard.querySelector('['+attr+']'),fresh=newCard.querySelector('['+attr+']');btn.disabled=fresh.disabled;btn.textContent=fresh.textContent;}}
   panel.querySelector('footer').innerHTML=nextModal.querySelector('footer').innerHTML;panel.querySelector('#m901AugmentNotice').textContent=nextModal.querySelector('#m901AugmentNotice').textContent;
  }
  panel.querySelector('[data-m910-collapse]').onclick=()=>{m910AugmentCollapsed=!m910AugmentCollapsed;if(m910AugmentCollapsed){panel.classList.remove('m909-opening');if(panel._liveNet?.augment?.selected)panel.classList.add('m1113-selection-settled');}m901AugmentStamp='';liveAugmentUi(panel._liveNet,slot)};
   const request=async(cmd,choice)=>{if(panel._pending)return;const pending={round:net.round};panel._pending=pending;m901AugmentBusy=true;panel.querySelectorAll('[data-augment-pick],[data-augment-reroll]').forEach(b=>b.disabled=true);
    try{if(cmd==='pick')await window.LIVEMultiplayer.augmentPick(net.round,choice);else await window.LIVEMultiplayer.augmentReroll(net.round,choice);if(panel._pending===pending)m901AugmentNotice='';}
    catch(err){if(panel._pending===pending&&panel.isConnected){m901AugmentNotice=err?.message||'요청 실패';panel.querySelector('#m901AugmentNotice').textContent=m901AugmentNotice;}}
    finally{if(panel._pending===pending){panel._pending=null;m901AugmentBusy=false;m901AugmentStamp='';if(panel.isConnected&&panel._liveNet)liveAugmentUi(panel._liveNet,slot);}}
  };
  panel.querySelectorAll('[data-infusion-touch-detail]').forEach(btn=>btn.onclick=()=>{
   const card=btn.closest('.m902-infusion-card');if(!card)return;
   const full=card.dataset.m1014TouchFull!=='true';card.dataset.m1014TouchFull=String(full);
   btn.setAttribute('aria-expanded',String(full));btn.textContent=full?'상세 설명 접기 ▴':'상세 설명 보기 ▾';
   m1014SyncInfusionDescriptions(panel);
  });
  m1014SyncInfusionDescriptions(panel);
  panel.querySelectorAll('[data-augment-pick]').forEach(btn=>btn.onclick=()=>request('pick',Number(btn.dataset.augmentPick)));
  panel.querySelectorAll('[data-augment-reroll]').forEach(btn=>btn.onclick=()=>request('reroll',Number(btn.dataset.augmentReroll)));
 }
 // M10-03: augment-sync uses Number.MAX_SAFE_INTEGER as a *server sentinel*, not a countdown.
 // Keep the server's phase/handshake intact; only replace the displayed timer while downloading.
 const footer=panel.querySelector('footer');if(footer?.children[1])footer.children[1].textContent=`${a.readyCount}명 선택 완료`;if(footer?.children[2])footer.children[2].textContent=`재수신 ${a.rerollsLeft}/3`;
 if(panel._pending)panel.querySelectorAll('[data-augment-pick],[data-augment-reroll]').forEach(b=>b.disabled=true);
 if(a.selected&&panel.dataset.selectionRound!==String(net.round)){panel.dataset.selectionRound=String(net.round);const selectedRound=String(net.round);setTimeout(()=>{if(panel.dataset.selectionRound!==selectedRound)return;panel.classList.add('m1113-selection-settled');if(panel._liveNet?.augment?.selected&&!m910AugmentCollapsed)panel.querySelector('[data-m910-collapse]')?.click();},900);}
 const augmentSync=net.phase==='augment-sync';
 const augmentClock=panel.querySelector('.m901-augment-clock');
 if(augmentClock){
  const captions=augmentClock.querySelectorAll('small');
  if(captions[0])captions[0].textContent=augmentSync?'에셋 동기화':'준비 종료까지';
  if(captions[1])captions[1].textContent=augmentSync?'':'SEC';
 }
 const timer=panel.querySelector('#m901AugmentTime');
 if(timer)timer.textContent=augmentSync?'대기':window.LIVEMultiplayer?.getRoom()?.training?'훈련':Math.max(0,Math.ceil((Math.min(net.endsAt,net.earlyEndsAt||Infinity)-Date.now())/1000));
}

window.LIVEApplyGame=function(net,slot,players){
 if(!roundState.active||!net)return;
 document.body.dataset.liveHudPhase=net.phase;
 document.body?.classList?.toggle('m808-experiment',net.phase==='special'&&net.specialType==='experiment');
 const foeSlot=Number.isInteger(net.opponentSlot)?net.opponentSlot:null;const other=players?.find(p=>p.slot===foeSlot);window.LIVEOpponentExploration=other?.progress?.exploration||{stacks:0,visited:[]};window.LIVEOpponentAuctionBuffs=other?.progress?.auctionBuffs||{};window.LIVEOpponentBossBuffs=other?.progress?.bossBuffs||{};const me=players?.find(p=>p.slot===slot);if(me?.assets)applyLiveEconomy(me.assets,net.phase);gameState.auctionEffects=me?.auctionEffects||[];if(me?.progress){const pr=me.progress;gameState.auctionBuffs=pr.auctionBuffs||{};gameState.bossBuffs=pr.bossBuffs||{};gameState.exploration={visited:[...(pr.exploration?.visited||[])],stacks:pr.exploration?.stacks||0};while(gameState.infiltrationRewards<(pr.infiltrationRewards||0)){gameState.infiltrationRewards++;if(!me.assets)pushItem(BASIC_ITEMS[Math.floor(Math.random()*BASIC_ITEMS.length)])}gameState.infiltration=pr.infiltration||0;if(pr.bloodMoonGranted&&!gameState.bloodMoonGranted){gameState.bloodMoonGranted=true;if(!me.assets)pushItem('혈색반월')}}const rem=net.phase==='augment-sync'?0:Math.max(0,Math.ceil((Math.min(net.endsAt,net.earlyEndsAt||Infinity)-Date.now())/1000));
 // Server owns phase, timer and total health. Team side is player-relative.
 if(net.round!==5)liveSupplyApplied=false;if(!me?.assets){liveApplySupplyReward(net,slot);if(typeof liveApplySelectionReward==='function')liveApplySelectionReward(net,slot);}liveSupplyUi(net,slot);if(typeof liveSelectionUi==='function')liveSelectionUi(net,slot);if(typeof liveMarketUi==='function')liveMarketUi(net,slot,players);if(typeof liveAuctionUi==='function')liveAuctionUi(net,slot,players);if(typeof liveBossUi==='function')liveBossUi(net,slot);if(typeof liveAugmentUi==='function')liveAugmentUi(net,slot);roundState.round=net.round;roundState.hp.A=net.hp[slot]??100;roundState.hp.B=net.hp[foeSlot]??100;
 const phaseKey=JSON.stringify([net.round,net.phase,net.phase==='combat'?net.seed:null,net.phase==='combat'?net.opponentSlot:null,net.phase==='combat'?!!net.bye:null,net.hp[slot]<=0]);
 if(phaseKey!==livePhaseKey){
  livePhaseKey=phaseKey;livePhaseVersion=net.version;if(typeof m907RoundTransition==='function')m907RoundTransition(net);
  clearRoundTimer();
  if(net.phase!=='intro')liveHideRoundCurtain();
  if(net.phase==='prep'){
   roundState.phase='prep';teams.B=[];syncBoardPresentation();
   // Reset battle damage/death state into fresh preparation units, even after some or all units died.
   reset();
   if(net.round>1&&liveCompletedRound!==net.round){liveCompletedRound=net.round;if(!me?.assets){if(!gameState.shopLocked)rollShop();addMasteryProgress(GAME_TEMP.masteryNaturalExp,'라운드 자연 성장');gameState.credits+=roundCreditIncome().total;}}
   $('#status').textContent=`${net.round}라운드 · 온라인 준비`;renderGameEconomy();
  }else if(net.phase==='intro'){
    if(typeof liveClearAllDrags==='function')liveClearAllDrags();teams.B=[];roundState.phase='intro';reset();liveRoundCurtain(net);
    $('#status').textContent=`${net.round}라운드 · 시작 연출`;renderGameEconomy();
   }else if(net.phase==='combat'){
    if(typeof liveClearAllDrags==='function')liveClearAllDrags();liveHideRoundCurtain();
    roundState.phase='combat';liveCombatActive=true;m809LastRanking=[];liveBeep('round');
   if(net.kind==='boss'&&net.boss){teams.B=[{characterId:net.boss.id,star:1,x:2,y:1,items:[]}];}
   else if(!net.pve){
    const other=players.find(p=>p.slot===foeSlot);
    teams.B=(other?.team||[]).map(u=>({...u}));
   }else setupWildRound(net.round);
   const original=window.LIVENetReplaySeed;window.LIVENetReplaySeed=net.seed;
   if(net.hp[slot]<=0){teams.B=[];reset();$('#status').textContent='탈락 · 다른 플레이어 경기 관전 중';}else if(net.bye){teams.B=[];reset();$('#status').textContent='부전승 · HP 피해 없음';}else if(net.battle?.auto){teams.B=[];reset();$('#status').textContent=net.battle.outcome==='양 팀 패배'?'양 팀 편성 없음 · 자동 패배':net.battle.outcome==='A팀 승리'?'상대 편성 없음 · 자동 승리':'편성 없음 · 자동 패배';}else if(!start()){$('#status').textContent='전투 재생 오류 · 서버 결과를 기다리는 중'}
   window.LIVENetReplaySeed=original;renderGameEconomy();
  }else if(['augment','augment-sync'].includes(net.phase)){
    if(typeof liveClearAllDrags==='function')liveClearAllDrags();teams.B=[];roundState.phase=net.phase;syncBoardPresentation();reset();
    $('#status').textContent=`${net.round}라운드 · 인퓨전 선택 중`;renderGameEconomy();
  }else if(net.phase==='supply'){if(typeof liveClearAllDrags==='function')liveClearAllDrags();teams.B=[];roundState.phase='supply';reset();$('#status').textContent='5라운드 · 보급 선택 중';renderGameEconomy();}else if(net.phase==='special'){if(typeof liveClearAllDrags==='function')liveClearAllDrags();teams.B=[];roundState.phase='special';reset();$('#status').textContent=net.kind==='boss'?`${net.round}라운드 · ${net.boss?.info?.name||'보스'} 등장!`:`${net.round}라운드 · ${liveRoundKind(net.round)} · 서버 연동 준비 중`;renderGameEconomy();}else if(net.phase==='result'){
   if(typeof liveClearAllDrags==='function')liveClearAllDrags();if(running||battle){if(frame!==null)cancelAnimationFrame(frame);frame=null;running=false;}
   if(net.kind==='farm'&&net.pve&&!me?.assets){const defeated=(units||[]).filter(u=>u.team==='B'&&u.dead&&(byId[u.characterId]?.pveOnly||u.role==='야생동물'));for(const animal of defeated){const count=1+(Math.random()<.05?1:0);for(let k=0;k<count;k++)pushItem(BASIC_ITEMS[Math.floor(Math.random()*BASIC_ITEMS.length)])}}
   roundState.phase='result';liveCombatActive=false;
   const result=net.kind==='boss'?(net.boss?.personal?.won?'보스 처치 성공':'보스 처치 실패'):net.kind==='pvp'&&net.bye?'부전승':net.kind&&!['farm','pvp'].includes(net.kind)?liveRoundKind(net.round)+' 종료':net.pve?'파밍 종료':net.battle?.outcome==='무승부'?'무승부':net.battle?.outcome==='A팀 승리'?'승리':'패배';
   $('#status').textContent=`${net.round}라운드 · ${result} · 서버 판정`;renderGameEconomy();
  }else if(net.phase==='finished'){
   roundState.phase='finished';roundState.active=false;clearRoundTimer();running=false;
   $('#status').textContent=net.winnerSlot===slot?'게임 종료 · 승리':net.winnerSlot===null?'게임 종료 · 무승부':'게임 종료 · 패배';renderGameEconomy();
  }
 }
 roundState.remaining=rem;renderRoundUI();window.LIVEBoardOverlay?.render({view:boardView,units,teams,byId,phase:roundState.phase,appMode,battle,time,active:roundState.active,gameState,room:window.LIVEMultiplayer?.getRoom?.(),playerId:window.LIVEMultiplayer?.getPlayerId?.()});if(typeof m907PurpleStrategyUi==='function')m907PurpleStrategyUi(me,net);m809ShowResult(net,slot);m809UpdateDamagePanel(['combat','result'].includes(net.phase));if(net.phase==='prep'&&net.prepNotice){const status=document.querySelector('#status');if(status)status.textContent=net.prepNotice;}
 const display=document.querySelector('.round-center strong');
 if(typeof liveUpdateHpStandings==='function')liveUpdateHpStandings(net,players,slot);
 if(display&&net.earlyEndsAt&&['prep','combat'].includes(net.phase)){
   const seconds=Math.max(0,Math.ceil((net.earlyEndsAt-Date.now())/1000));
   display.textContent=`전원 완료 · ${seconds}초 후 ${net.phase==='prep'?'전투 시작':'라운드 종료'}`;
   display.style.color='#f1cb75';
 }else if(display){display.style.color='';}
};

function reset(){m1020ClearAlerts();if(typeof m809AreaHits!=='undefined')m809AreaHits.clear();sync._uiAt=0;window.LIVECombatVFX?.clear?.();window.LIVEBattleMotion?.clear?.();
 cancelItemPointerDrag();clearOwnedDrag();document.querySelectorAll('.drag-ghost').forEach(e=>e.remove());
 if(frame!==null)cancelAnimationFrame(frame); frame=null;
 running=false;paused=false;accumulator=0;time=0;battle=null;
 $("#clock").textContent="0.0s";$("#log").innerHTML="";
 try{units=new CombatEngine(config()).getResult().units;$("#status").textContent="배치 단계"}catch(e){units=[];showError(e)}
 renderTeams();liveRenderHitEffects();render();m809DrawAreaHits();meters();m809UpdateDamagePanel(roundState.phase==='combat'||roundState.phase==='result');
}

function rosterFiltered(team){
 const f=filters[team];
 return roster.filter(r=>!r.pveOnly).filter(r=>{
  const text=(displayName(r)+" "+skinName(r)+" "+r.role+" "+r.affiliations.join(" ")).toLowerCase();
  return (!f.q||text.includes(f.q.toLowerCase())) &&
   (f.cost==="all"||r.cost===+f.cost) &&
   (f.role==="all"||r.role===f.role) &&
   (f.aff==="all"||r.affiliations.includes(f.aff)) &&
   (f.status==="all"||(f.status==="ready")===!!r.implemented);
 });
}
function selectOptions(values,current,allLabel){
 return `<option value="all">${allLabel}</option>`+values.map(v=>`<option value="${esc(v)}" ${String(current)===String(v)?"selected":""}>${esc(v)}</option>`).join("");
}
function teamSlot(team,e,i,disabled){
 const r=byId[e.characterId]||{id:e.characterId,name:e.characterId||"?",cost:"?",role:"소환수",affiliations:[],implemented:true,asset:{}};
 const portrait=r.asset?.sd
  ? `<img src="${esc(r.asset.sd)}" alt="" onerror="this.parentElement.textContent='${esc(displayName(r).slice(0,1))}'">`
  : esc(displayName(r).slice(0,1));
 return `<div class="team-slot">
  <div class="slot-id"><span class="mini-portrait">${portrait}</span><div><b>${esc(displayName(r))}</b><small>${r.cost}C · ${esc(r.role)}</small></div></div>
  <label>별<select data-star="${i}" ${disabled}>${[1,2,3].map(v=>`<option value="${v}" ${v===e.star?"selected":""}>${v}★</option>`).join("")}</select></label>
  <label>깊이<select data-x="${i}" ${disabled}>${["후열","중열","전열"].map((v,j)=>`<option value="${j}" ${j===e.x?"selected":""}>${v}</option>`).join("")}</select></label>
  <label>라인<select data-y="${i}" ${disabled}>${["왼쪽","중앙","오른쪽"].map((v,j)=>`<option value="${j}" ${j===e.y?"selected":""}>${v}</option>`).join("")}</select></label>
  <button class="remove" data-remove="${i}" ${disabled}>×</button>
 </div>`;
}
function m907TeamLimit(team='A'){
 const mp=window.LIVEMultiplayer,room=mp?.getRoom?.();const me=room?.players?.find(p=>p.id===mp?.getPlayerId?.());
 return team==='A'&&me?.augments?.some(a=>(a.id||a)==='P01')?4:3;
}
function rosterCard(team,r){
 const used=teams[team].some(e=>e.characterId===r.id),full=teams[team].length>=m907TeamLimit(team);
 const portrait=r.asset?.sd
  ? `<img src="${esc(r.asset.sd)}" alt="${esc(displayName(r))}" loading="lazy" onerror="this.parentElement.innerHTML='<span>${esc(displayName(r).slice(0,1))}</span>'">`
  : `<span>${esc(displayName(r).slice(0,1))}</span>`;
 return `<button class="roster-card ${r.implemented?"ready":"pending"}" data-pick="${r.id}" ${running||used||full?"disabled":""}>
   <span class="portrait-placeholder" data-character="${r.id}">${portrait}</span>
   <span class="roster-info"><b>${esc(displayName(r))}</b><small>${r.cost}C · ${esc(r.role)}</small><small>${esc(r.affiliations.join(" / "))}</small></span>
   <span class="impl">${statusLabel(r)}</span>
 </button>`;
}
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
  "매초 주능력치 +1.25%, 최대 12중첩(15%)",
  "매초 +2%, 최대 12중첩(24%)"
 ],
 "뒷골목": [
  "소속 배치 역할 효과 합계의 25% 공유",
  "합계의 40% 공유"
 ]
};
const SYNERGY_EFFECT_TEXT={
 ...Object.fromEntries(Object.keys(contentStages).map(k=>[k,n=>contentEffects[k][Math.max(0,contentStages[k].findLastIndex(threshold=>threshold<=n))]])),
 "고양이":()=>`이렘 배치: 전·중열은 근거리 스킬/HP +20%/DEF +15%, 후열은 원거리 스킬/AS +20%/AMP +15%. 사거리 3.`,
 "헌신":t=>`회복 시 적 전체 스킬 피해: 실제 회복량 ${t>=3?12:8}% + 시전자 최대 HP ${t>=3?.10:.06}%.`,
 "피의 나선":t=>`기본 공격 3회마다 인접 1칸 적 광역 스킬 피해(적응형 ${t>=2?100:60}%) 및 실제 피해 ${t>=2?30:20}% 자기 회복.`,
 "무기상인":()=>`헤이즈 기본 아이템당 스킬 피해 +8%, 완성 아이템당 +25%. 스킬 후 다음 기본 공격 추가 스킬 피해.`,
 "저격수":t=>`준비 단계에 확정된 후열·중열 무작위 ${t>=2?2:1}칸에서 출전한 저격수 DEF 관통 ${t>=2?20:15}%.`,
 "사냥꾼":t=>`단일 표식 대상에게 주는 피해 +${t>=2?16:10}%, 표식 대상에게 받는 피해 -${t>=2?12:8}%.`,
 "검사":t=>`기본 공격으로 검기 4중첩: 피해 감소 중첩당 ${t>=3?2:1.5}%, 완충 다음 공격 최대 HP ${t>=3?4.5:3}% 스킬 피해.`,
 "리로드":t=>`5번째 기본 공격 피해 +${t>=2?25:15}%, 재장전 지연 +0.4초, 이후 2회 속사 AS +${t>=2?45:30}%.`,
 "현우정신":()=>`전열에 현우 혼자 배치 시 현우 최대 HP +5%, DEF +10%.`,
 "파자마":t=>t>=3?`첫 5초부터 5초마다 무작위 적 1명을 1초 수면. 수면 해제 시 공격자 AMP 200% 추가 피해.`:`첫 5초부터 5초마다 무작위 적 1명을 1초 수면. 수면 해제 시 공격자 AMP 100% 추가 피해.`,
 "바니걸":t=>t>=3?`바니걸 기본 공격 시 40% 확률로 적응형 능력치 75% 추가 피해.`:`바니걸 기본 공격 시 20% 확률로 적응형 능력치 50% 추가 피해.`,
 "수영복":t=>t>=3?`수영복 기본 공격 공유 15회마다 적 전체에 각 대상 최대 HP 5% 고정 피해.`:`수영복 기본 공격 공유 20회마다 적 전체에 각 대상 최대 HP 3% 고정 피해.`,
 "마츠리":t=>t>=3?`적 처치 시 전 아군이 10초간 ATK/AMP +30%, 최대 HP +30%. 재발동 시 지속시간 갱신.`:`적 처치 시 전 아군이 5초간 ATK/AMP +15%, 최대 HP +15%. 재발동 시 지속시간 갱신.`,
 "프리즌":t=>t>=3?`프리즌 실험체의 피해 적중마다 감옥 +1. 8중첩 시 1.5초 행동 불능. 프리즌 실험체가 받는 행동 불능 지속시간 50% 감소.`:`프리즌 실험체의 피해 적중마다 감옥 +1. 8중첩 시 1초 행동 불능. 프리즌 실험체가 받는 행동 불능 지속시간 50% 감소.`,
 "군악대":t=>t>=2?`군악대 소속 실험체가 회복되면 해당 실험체가 10초간 ATK/AMP +20%, AS +20%. 중첩 없이 지속시간 갱신.`:`군악대 소속 실험체가 회복되면 해당 실험체가 5초간 ATK/AMP +10%, AS +10%. 중첩 없이 지속시간 갱신.`,
 "새해":t=>({1:`전투 시작 시 아군 전체 최대 HP +5%, DEF +10. 피격 10회 후 제거.`,2:`전투 시작 시 아군 전체 최대 HP +10%, DEF +20. 피격 20회 후 제거.`,3:`전투 시작 시 아군 전체 최대 HP +15%, DEF +25. 피격 30회 후 제거.`}[Math.min(3,t)]),
 "악마사냥꾼":t=>t>=3?`악마사냥꾼의 기본 공격/스킬 적중 시 주 능력치 30% 추가 피해.`:`악마사냥꾼의 기본 공격/스킬 적중 시 주 능력치 15% 추가 피해.`,
 "메이드":t=>t>=3?`메이드 기본 공격마다 클리닝 +15. 누적에 따라 아군 DEF가 최대 +15, 200 도달 시 아군 전체 최대 HP 12% 회복.`:`메이드 기본 공격마다 클리닝 +10. 누적에 따라 아군 DEF가 최대 +10, 200 도달 시 아군 전체 최대 HP 10% 회복.`,
 "애증":()=>`케네스가 전장에 존재하면 가넷 AMP/AS +30%, 최대 HP/DEF +20%.`,
 "치유의 노래":()=>`샬럿의 치유의 빛 발동 시 아군 전체를 샬럿 현재 AMP의 70%만큼 추가 회복.`,
 "에레보스":t=>`라운드 종료마다 소속 실험체당 잠입 +1. 잠입 5마다 기본 재료 1개. ${t>=3?'적응형 +20%, 혈색반월 지급':t>=2?'소속 적응형 +10%':'성장형 시너지'}.`,
 "카페":t=>`카페 실험체가 액티브 사용 시 아군 전체 회복. 발동자 최대 HP의 ${t>=3?5:3}%.`,
 "페르소나":t=>`행동 불능을 건 스킬 1회당 팀 공유 중첩 +1. 중첩당 적응형 +${t>=2?3:2}%, 피해 감소 ${t>=2?3:2}%. 최대 ${t>=3?10:5}중첩. ${t>=3?'PvP 승리 상대 HP -2':t>=2?'PvP 승리 상대 HP -1':''}.`,
 "여행자":()=>`처음 전투한 지역마다 탐색 +1, 최대 10. 중첩당 AMP +2%.`,
 "전사":()=>`중열 또는 전열 배치 시 주 능력치 +15%, AS +10%, DEF +10, 최대 HP +10%.`,
 "탱커":()=>`전열 배치 시 DEF +20, 최대 HP +20%, AS +10%.`,
 "원거리 평타":()=>`후열 또는 중열 배치 시 ATK +20%, AS +20%.`,
 "원거리 스킬":()=>`후열 또는 중열 배치 시 AMP +25%, AS +10%.`,
 "근거리 스킬":()=>`중열 또는 전열 배치 시 AMP +20%, AS +15%.`,
 "암살자":()=>`배치와 무관하게 활성. 적 후열/중열 대상 공격 시 피해 +30%.`,
 "서포터":()=>`배치와 무관하게 활성. 서포터 1명당 아군 전체 주 능력치/AS/최대 HP +5%.`
};
function synergyEffectText(name,tier=1){const f=SYNERGY_EFFECT_TEXT[name];return m909DisplayStat(f?f(Math.max(1,+tier||1)):"현재 효과 설명 없음.")}
function synergyChip(name,label,tier=1,cls=""){return `<span class="synergy-tip-chip ${cls}" data-synergy-name="${esc(name)}" data-synergy-tier="${Math.max(1,+tier||1)}">${label}</span>`}
function ensureSynergyCursorTip(){let t=document.querySelector("#synergyCursorTip");if(t)return t;t=document.createElement("div");t.id="synergyCursorTip";document.body.appendChild(t);return t}
function positionSynergyCursorTip(x,y){const t=ensureSynergyCursorTip(),p=10,o=14;let l=x+o,top=y+o;t.style.left=l+"px";t.style.top=top+"px";const r=t.getBoundingClientRect();if(r.right>innerWidth-p)l=Math.max(p,x-r.width-o);if(r.bottom>innerHeight-p)top=Math.max(p,y-r.height-o);t.style.left=Math.round(l)+"px";t.style.top=Math.round(top)+"px"}
function showSynergyCursorTip(c,x,y){const n=c.dataset.synergyName,tier=+c.dataset.synergyTier||1,t=ensureSynergyCursorTip();t.innerHTML=`<b>${esc(n)}${n==="현우정신"?"":` · ${tier}단계`}</b><small>${esc(synergyEffectText(n,tier))}</small>`;t.classList.add("show");positionSynergyCursorTip(x,y)}
function hideSynergyCursorTip(){document.querySelector("#synergyCursorTip")?.classList.remove("show")}
function bindSynergyTooltips(root=document){root.querySelectorAll?.(".synergy-tip-chip").forEach(c=>{if(c.dataset.tipBound)return;c.dataset.tipBound="1";c.addEventListener("pointerenter",e=>{if(e.pointerType!=="touch")showSynergyCursorTip(c,e.clientX,e.clientY)});c.addEventListener("pointermove",e=>{if(e.pointerType!=="touch"&&document.querySelector("#synergyCursorTip.show"))positionSynergyCursorTip(e.clientX,e.clientY)});c.addEventListener("pointerleave",e=>{if(e.pointerType!=="touch")hideSynergyCursorTip()});c.addEventListener("pointerup",e=>{if(e.pointerType==="touch"){e.preventDefault();e.stopPropagation();showSynergyCursorTip(c,e.clientX,e.clientY)}})})}
document.addEventListener("pointerdown",e=>{if(!e.target.closest?.(".synergy-tip-chip"))hideSynergyCursorTip()});
function synergySummary(team){
 const rs=[...new Map(teams[team].map(e=>byId[e.characterId]).filter(Boolean).map(r=>[r.id,r])).values()],count=n=>rs.filter(r=>Array.isArray(r.affiliations)&&r.affiliations.includes(n)).length;
 const live=battle?.getResult?.().synergies?.[team], names=["파자마","바니걸","수영복","마츠리","프리즌","군악대","새해","악마사냥꾼","메이드","애증","치유의 노래","에레보스","카페","페르소나","여행자","고양이","헌신","피의 나선","무기상인","저격수","사냥꾼","검사","리로드",...Object.keys(contentStages)];
 const hy=teams[team].find(e=>e.characterId==='hyunwoo'),hyOn=!!hy&&hy.x===2&&!teams[team].some(e=>e!==hy&&e.x===2);
 const parts=[];
 if(hy)parts.push(synergyChip("현우정신",`현우정신 ${hyOn?'1단계 ON':'1 · 미발동'}`,1,hyOn?'synergy-on':'synergy-off'));
 parts.push(...names.map(n=>{const c=count(n);if(!c)return"";let tier=live?.affiliations?.[n]?.tier??(contentStages[n]?.filter(i=>i<=c).pop()??(contentStages[n]?0:undefined))??((n==="군악대"||n==="새해"||n==="에레보스"||n==="페르소나"||n==="여행자")?c:(n==="애증"||n==="치유의 노래")?1:c>=3?3:c>=2?2:0);let label=tier?`${n} ${tier}단계 ON`:`${n} ${c} · 미발동`;return synergyChip(n,label,Math.max(1,tier||c),tier?"synergy-on":"synergy-off")}).filter(Boolean));
 const roles=live?.roles||teams[team].map(e=>{const r=byId[e.characterId];if(!r)return null;const d=e.x,role=r.role,active=(role==='전사'||role==='근거리 스킬')?d>=1:role==='탱커'?d===2:(role==='원거리 평타'||role==='원거리 스킬')?d<=1:(role==='암살자'||role==='서포터')?true:null;return{name:r.name,role,active}}).filter(Boolean);
 return `<div class="synergy-strip">${parts.length?parts.join(""):"<em>소속 없음</em>"}<i></i>${roles.map(x=>synergyChip(x.role,`${esc(x.role)}${x.active===true?" ON":x.active===false?" OFF":""}`,1,`role-chip ${x.active===false?"synergy-off":""}`)).join("")}</div>`
}
function renderTeams(){/* Current game uses the board and economy dock, not the retired team editor. */}

function buildBoard(){boardView.build(drop);}
function drop(e,position){
 e.preventDefault();if(running||!isOnlineMatch()||roundState.phase!=='prep')return;
 const u=units.find(u=>u.id===e.dataTransfer.getData('text/plain'));if(!u||u.team!=='A')return;
 const entry=teams.A.find(v=>v.x===u.x&&v.y===u.y&&v.characterId===u.characterId);if(entry?.ownedId!=null)moveOwnedToPosition(entry.ownedId,position);
}
let characterTipState={unit:null,x:0,y:0,detail:false,mobile:false};
function ensureCharacterCursorTip(){let t=document.querySelector('#characterCursorTip');if(t)return t;t=document.createElement('section');t.id='characterCursorTip';t.setAttribute('aria-live','polite');document.body.appendChild(t);return t}
function characterTipData(u){const r=byId[u?.characterId]||{id:u?.characterId||'nina',name:u?.name||'니나',cost:'소환',role:u?.role||'소환수',affiliations:[],baseStats:{}};const info=skillInfo[r.id]||skillInfo[u?.characterId]||{active:['-','효과 정보 없음'],passive:['-','효과 정보 없음']};const bs=u?{hp:u.hp,maxHp:u.maxHp,atk:u.atk,amp:u.amp,def:u.def,as:u.as,range:u.range,shield:Math.max(0,(u.skill?.shield||0)+(u.blueShields||[]).reduce((a,b)=>a+Math.max(0,b.amount||0),0))}:{hp:r.baseStats?.hp,maxHp:r.baseStats?.hp,atk:r.baseStats?.atk,amp:r.baseStats?.amp,def:r.baseStats?.def,as:r.baseStats?.as,range:r.baseStats?.range,shield:0};return{r,info,bs,star:u?.star||1,name:displayName(r),skin:skinName(r)}}
const WILDLIFE_INTRO={wild_boar:'단단한 몸으로 전장을 들이받는 야생동물.',wild_dog:'빠른 발로 먹잇감을 끈질기게 추격하는 야생동물.',wild_wolf:'들개보다 강하고 민첩한 상위 야생동물.',wild_bear:'높은 체력과 묵직한 공격을 가진 강력한 야생동물.'};
function wildlifeTipHtml(r,bs){const hp=Number.isFinite(+bs.hp)&&Number.isFinite(+bs.maxHp)?`${fmtStat(bs.hp)} / ${fmtStat(bs.maxHp)}`:fmtStat(bs.maxHp);return `<div class="char-tip-head"><div><small>야생동물</small><b>${esc(r.name)}</b><span>${esc(WILDLIFE_INTRO[r.id]||'루미아 섬에 서식하는 야생동물.')}</span></div></div><div class="char-tip-stats"><span><i>체력</i><b>${hp}</b></span><span><i>공격력</i><b>${fmtStat(bs.atk,1)}</b></span><span><i>공격속도</i><b>${fmtStat(bs.as,2)}</b></span><span><i>사거리</i><b>${fmtStat(bs.range)}</b></span></div><div class="char-tip-skin">랜덤 기본 아이템 · ${BASIC_ITEMS.map(esc).join(' · ')}</div>`}
function m910UnitStatusHtml(u){
 if(!u)return '';
 const now=Number.isFinite(time)?time:0,rows=[];
 const remaining=(v)=>Math.max(0,Number(v||0)-now);
 const add=(name,value)=>rows.push(`<span class="m910-status-row"><b>${esc(name)}</b><small>${esc(String(value))}</small></span>`);
 if(remaining(u.ccUntil)>.01)add('행동불능',remaining(u.ccUntil).toFixed(1)+'초 남음');
 if(remaining(u.skill?.slowUntil)>.01)add('둔화',remaining(u.skill.slowUntil).toFixed(1)+'초 남음');
 if(remaining(u.skill?.invulnUntil)>.01)add('무적',remaining(u.skill.invulnUntil).toFixed(1)+'초 남음');
 if(remaining(u.blueSealUntil)>.01)add('봉인',remaining(u.blueSealUntil).toFixed(1)+'초 남음');
 if(remaining(u.blueCatUntil)>.01)add('고양이 영역',remaining(u.blueCatUntil).toFixed(1)+'초 남음');
 if(u.purple?.bait?.until>now)add('유혹하는 미끼','받는 피해 70% 감소 · '+(u.purple.bait.until-now).toFixed(1)+'초 남음');
 if(u.purple?.infected?.active)add('붉은 전염','감염 중 · 방어력 감소');
 if(u.purple?.transcend?.active)add('초월자','초월 성급 적용 중');
 if(u.purple?.heart?.active)add('하나의 심장','공유 체력 적용 중');
 if(u.purple?.long?.stacks)add('장기전',u.purple.long.stacks+'중첩');
 if(u.blueBarrage)add('탄막 누적',u.blueBarrage+'회');
 const room=window.LIVEMultiplayer?.getRoom?.(),mine=room?.players?.find(p=>p.id===window.LIVEMultiplayer?.getPlayerId?.());
 const owner=u.team==='A'?mine:room?.players?.find(p=>p.slot===room?.game?.opponentSlot);
 const ids=(owner?.infusionIds||owner?.augments?.map(c=>c.id)||owner?.scout?.augments?.map(c=>c.id)||[]).map(c=>typeof c==='string'?c:c.id).filter(Boolean);
 const names=ids.map(id=>(window.LIVEInfusionCatalog||[]).find(c=>c.id===id)?.name||'').filter(Boolean);
 return `<section class="m910-character-status"><b>현재 전투 상태</b><div class="m910-status-items">${rows.length?rows.join(''):'<small>지속 중인 주요 상태효과가 없습니다.</small>'}</div><b>적용 인퓨전</b><small>${names.length?esc(names.join(' · ')):'적용 인퓨전 정보가 없습니다.'}</small></section>`;
}
function characterTipHtml(u,detail=false,mobile=false){const {r,info,bs,star,name,skin}=characterTipData(u);if(r.pveOnly||r.role==='야생동물')return wildlifeTipHtml(r,bs);const aff=(r.affiliations||[]).join(' · ')||'소속 없음';const hp=Number.isFinite(+bs.hp)&&Number.isFinite(+bs.maxHp)?`${fmtStat(bs.hp)} / ${fmtStat(bs.maxHp)}`:fmtStat(bs.maxHp);const basic=`<div class="char-tip-head"><div><small>${esc(r.role||u?.role||'')} · ${r.id==='nina'?'소환수':`${esc(r.cost)} COST`}</small><b>${esc(name)} <em>${m904StarBadge(star)}</em></b><span>${esc(aff)}</span></div></div><div class="char-tip-stats"><span><i>체력</i><b>${hp}</b></span><span><i>공격력</i><b>${fmtStat(bs.atk,1)}</b></span><span><i>스킬 증폭</i><b>${fmtStat(bs.amp,1)}</b></span><span><i>방어력</i><b>${fmtStat(bs.def,1)}</b></span><span><i>공격속도</i><b>${fmtStat(bs.as,2)}</b></span><span><i>사거리</i><b>${fmtStat(bs.range)}</b></span>${bs.shield>0?`<span><i>보호막</i><b>${fmtStat(bs.shield)}</b></span>`:''}</div>`;if(!detail)return `${basic}${m910UnitStatusHtml(u)}<div class="char-tip-hint">${mobile?'<button type="button" data-char-detail>상세 보기</button>':'SHIFT · 상세 보기'}</div>`;const coeff=r.id!=='nina'?coefficientDetailHtml(r.id,star):'';return `${basic}${m910UnitStatusHtml(u)}<div class="char-tip-skin">스킨 · ${esc(skin)}</div><div class="char-tip-skills"><article><span>액티브</span><b>${esc(info.active[0])}</b><p>${esc(m910Effect(info.active[1]))}</p></article><article><span>패시브</span><b>${esc(info.passive[0])}</b><p>${esc(m910Effect(info.passive[1]))}</p></article>${coeff}</div><div class="char-tip-hint">${mobile?'<button type="button" data-char-brief>간단히 보기</button>':'SHIFT를 떼면 간단히 보기'}</div>`}
function positionCharacterCursorTip(x,y){const t=ensureCharacterCursorTip(),pad=10,off=16;let left=x+off,top=y+off;t.style.left=left+'px';t.style.top=top+'px';const r=t.getBoundingClientRect();if(r.right>innerWidth-pad)left=Math.max(pad,x-r.width-off);if(r.bottom>innerHeight-pad)top=Math.max(pad,y-r.height-off);t.style.left=Math.round(left)+'px';t.style.top=Math.round(top)+'px'}
function renderCharacterCursorTip(){const s=characterTipState;if(!s.unit)return;const t=ensureCharacterCursorTip();t.classList.toggle('detail',!!s.detail);t.classList.toggle('mobile',!!s.mobile);t.innerHTML=characterTipHtml(s.unit,s.detail,s.mobile);t.classList.add('show');if(s.mobile){t.style.left='8px';t.style.right='8px';t.style.top='auto';t.style.bottom='8px'}else{t.style.right='auto';t.style.bottom='auto';positionCharacterCursorTip(s.x,s.y)}}
function showCharacterCursorTip(u,x,y,{mobile=false,detail=false}={}){characterTipState={unit:u,x,y,detail,mobile};renderCharacterCursorTip()}
function hideCharacterCursorTip(){characterTipState.unit=null;document.querySelector('#characterCursorTip')?.classList.remove('show')}
// M6-09: pointerleave is not guaranteed when render() replaces a hovered .unit.
// Reconcile the tooltip with the *current* hit target instead of stale DOM listeners.
let m609Pointer={x:-1,y:-1,active:false};
let m809ShiftHeld=false;
function m609ReconcileTooltip(){
 if(characterTipState.mobile)return;
 if(!document.hasFocus()||!m609Pointer.active){hideCharacterCursorTip();return}
 const target=boardView.hitAt(m609Pointer.x,m609Pointer.y)?.closest?.('#board .unit');
 if(!target||!target.isConnected){hideCharacterCursorTip();return}
 const unit=units.find(u=>u.id===target.dataset.id);
 if(!unit){hideCharacterCursorTip();return}
 const rect=target.getBoundingClientRect();if(m609Pointer.x<rect.left||m609Pointer.x>rect.right||m609Pointer.y<rect.top||m609Pointer.y>rect.bottom){hideCharacterCursorTip();return}
 if(characterTipState.unit?.id!==unit.id||characterTipState.detail!==m809ShiftHeld){showCharacterCursorTip(unit,m609Pointer.x,m609Pointer.y,{detail:m809ShiftHeld})}
 else {characterTipState.unit=unit;characterTipState.x=m609Pointer.x;characterTipState.y=m609Pointer.y}
}
document.addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;m609Pointer={x:e.clientX,y:e.clientY,active:true};m609ReconcileTooltip()},{capture:true,passive:true});
document.addEventListener('pointerleave',()=>{m609Pointer.active=false;hideCharacterCursorTip()});
window.addEventListener('blur',()=>{m609Pointer.active=false;m809ShiftHeld=false;hideCharacterCursorTip()});
document.addEventListener('visibilitychange',()=>{if(document.hidden)hideCharacterCursorTip()});
setInterval(m609ReconcileTooltip,65);
document.addEventListener('pointercancel',hideCharacterCursorTip,true);
document.addEventListener('scroll',hideCharacterCursorTip,true);

function bindCharacterTip(el,u){const live=()=>el._liveUnit||u;el.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')showCharacterCursorTip(live(),e.clientX,e.clientY,{detail:e.shiftKey})});el.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||characterTipState.mobile)return;if(characterTipState.unit===live()){characterTipState.x=e.clientX;characterTipState.y=e.clientY;characterTipState.detail=!!e.shiftKey;renderCharacterCursorTip()}});el.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch'&&!characterTipState.mobile)hideCharacterCursorTip()});el.addEventListener('focus',()=>{const r=el.getBoundingClientRect();showCharacterCursorTip(live(),r.right,r.top,{detail:false})});el.addEventListener('blur',()=>{if(!characterTipState.mobile)hideCharacterCursorTip()});let tap=null;el.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')tap={id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now()}});el.addEventListener('pointerup',e=>{if(e.pointerType!=='touch'||!tap||tap.id!==e.pointerId)return;const moved=Math.hypot(e.clientX-tap.x,e.clientY-tap.y),elapsed=performance.now()-tap.t;tap=null;if(moved<=10&&elapsed<500){e.preventDefault();e.stopPropagation();showCharacterCursorTip(live(),e.clientX,e.clientY,{mobile:true,detail:false})}});el.addEventListener('pointercancel',()=>{tap=null})}
document.addEventListener('keydown',e=>{if(e.key==='Shift'){m809ShiftHeld=true;m609ReconcileTooltip();}});
document.addEventListener('keyup',e=>{if(e.key==='Shift'){m809ShiftHeld=false;m609ReconcileTooltip();}});
document.addEventListener('pointerdown',e=>{if(characterTipState.mobile&&!e.target.closest?.('#characterCursorTip')&&!e.target.closest?.('.unit'))hideCharacterCursorTip()});
document.addEventListener('click',e=>{const detail=e.target.closest?.('[data-char-detail]'),brief=e.target.closest?.('[data-char-brief]');if(!detail&&!brief)return;e.preventDefault();e.stopPropagation();if(characterTipState.unit&&characterTipState.mobile){characterTipState.detail=!!detail;renderCharacterCursorTip()}});

function m7UnitStatus(u){const result=[],details=[];const add=(title,icon,desc)=>{details.push(desc);result.push(`<span class="m7-state" title="${esc(desc)}" aria-label="${esc(desc)}">${icon}<b>${esc(title)}</b></span>`)};
 if(u.content18?.vf>0)add(u.content18.vf,'VF','보유 VF');
 if(u.characterId==='eva'&&u.content18?.ticks)add('방출','VF','VF 방출 중');
 if(u.morphEnd>time)add('변이','✦','변이 '+(u.morphEnd-time).toFixed(1)+'초');
 if(u.coldStacks>0)add(u.coldStacks,'❄','냉기 '+u.coldStacks+'/100');if(u.freezeUntil>time)add((u.freezeUntil-time).toFixed(1),'◈','빙결 · 남은 '+(u.freezeUntil-time).toFixed(1)+'초');else if(u.ccUntil>time)add((u.ccUntil-time).toFixed(1),'⏳','행동 불능 '+(u.ccUntil-time).toFixed(1)+'초');
 if(u.tauntedUntil>time)add((u.tauntedUntil-time).toFixed(1),'⚠','도발');if(u.alexDefenseUntil>time)add('-15%','⬡','방어력 감소');
 if(u.skill?.aidenCharges>0)add(u.skill.aidenCharges,'⚡','전하 '+u.skill.aidenCharges+'/3');if(u.skill?.aidenOverUntil>time)add((u.skill.aidenOverUntil-time).toFixed(1),'⚡','과전하');
 if(u.aff?.includes('페르소나')&&battle){const stacks=battle.runtime.shared?.[u.team]?.persona||0;if(stacks)add(stacks,'◉','페르소나 중첩 '+stacks)}
 if(u.aff?.includes('여행자')&&u.travelerStacks>0)add(u.travelerStacks,'✧','탐색 '+u.travelerStacks+'/10');
 if(u.prisonStacks>0)add(u.prisonStacks,'♜','감옥 중첩 '+u.prisonStacks+'/8');
 return result.length?`<div class="m7-unit-states">${result.slice(0,3).join('')}${result.length>3?`<span class="m7-state" title="${esc(details.slice(3).join(' · '))}">+${result.length-3}</span>`:''}</div>`:'';
}
// Presentation receives current state; it never owns or advances the match.
let m11FocusedUnit=null;
let m11PointerStart=null;
function m11UpdateFocus(){
 const nodes=[...boardView.units()];
 if(appMode!=='game'||!['prep','combat'].includes(roundState.phase)||!nodes.some(e=>e.dataset.id===m11FocusedUnit))m11FocusedUnit=null;
 board.classList.toggle('m11-focus',!!m11FocusedUnit);
 nodes.forEach(e=>e.classList.toggle('m11-inspected',e.dataset.id===m11FocusedUnit));

}
function m11SetFocus(id){m11FocusedUnit=m11FocusedUnit===id?null:id;m11UpdateFocus()}
board.addEventListener('pointerdown',ev=>{m11PointerStart={id:ev.pointerId,x:ev.clientX,y:ev.clientY,unit:ev.target.closest('.unit')?.dataset.id}});
board.addEventListener('pointerup',ev=>{const start=m11PointerStart;m11PointerStart=null;if(!start||start.id!==ev.pointerId||Math.hypot(start.x-ev.clientX,start.y-ev.clientY)>10||appMode!=='game'||ev.target.closest('.live-equip-slots'))return;if(start.unit)m11SetFocus(start.unit);else if(ev.target.closest('.live-tile')){m11FocusedUnit=null;m11UpdateFocus()}});
board.addEventListener('pointercancel',()=>{m11PointerStart=null});
function render(){
 syncBoardPresentation();
 boardRenderer.render({units,teams,owned:gameState.owned,appMode,phase:roundState.phase,running,hasBattle:!!battle,time,placementOrigins:m1015PlacementOrigins,liveHitUntil,liveAttackUntil});
 syncSoldierSlots();
 m11UpdateFocus();
 window.LIVEBoardOverlay?.render({view:boardView,units,teams,byId,phase:roundState.phase,appMode,battle,time,active:roundState.active,gameState,room:window.LIVEMultiplayer?.getRoom?.(),playerId:window.LIVEMultiplayer?.getPlayerId?.()});
}

function damageDetails(u){
 const row=(label,s)=>`<tr><th>${esc(label)}</th><td>${s.activations}회</td><td>${s.hits}회</td><td>${s.raw.toLocaleString("ko-KR",{maximumFractionDigits:1})}</td><td>${s.dealt.toLocaleString("ko-KR",{maximumFractionDigits:1})}</td></tr>`;
 const targetLabel=id=>{const r=byId[id];return r?displayName(r):id};
 const rows=Object.entries(u.damageSources).map(([name,s])=>row(name,s)+Object.entries(s.targets||{}).map(([id,t])=>row("↳ "+targetLabel(id),t)).join("")).join("");
 return `<div class="source-scroll"><table class="source-table"><caption>${esc(u.name)} — 준 피해 ${Object.values(u.damage).reduce((a,b)=>a+b,0).toFixed(1)} · 받은 피해 ${(u.damageTaken||0).toFixed(1)} · 회복량 ${(u.healingDone||0).toFixed(1)} · 받은 회복 ${(u.healingReceived||0).toFixed(1)}</caption><thead><tr><th>피해 출처 / 피격 대상</th><th>발동</th><th>적중</th><th>계산 전 피해</th><th>실제 피해</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
function meters(){
 for(const team of ["A","B"]){
  const root=$("#meter"+team),arr=units.filter(u=>u.team===team),max=Math.max(1,...arr.map(u=>Object.values(u.damage).reduce((a,b)=>a+b,0)));
  root.innerHTML=arr.map(u=>{const total=Object.values(u.damage).reduce((a,b)=>a+b,0),open=expandedMeters.has(u.id),id=esc(u.id);return `<div class="meter-row"><button class="meter-toggle" data-unit="${id}">${esc(displayName(byId[u.characterId]||{id:u.characterId,name:u.name}))} <span>${open?"접기":"상세"}</span></button><div class="meter-track"><div class="meter-fill" style="width:${total/max*100}%"></div></div><span class="meter-numbers"><b>${total.toFixed(0)}</b><small>받은 피해 ${(u.damageTaken||0).toFixed(0)} · 회복 ${(u.healingDone||0).toFixed(0)} · 받은 회복 ${(u.healingReceived||0).toFixed(0)}${u.shieldAbsorbed>0?` · 흡수 ${u.shieldAbsorbed.toFixed(0)}`:''}</small></span></div><div ${open?"":"hidden"}>${damageDetails(u)}</div>`}).join("");
  root.onclick=e=>{const b=e.target.closest("button[data-unit]");if(!b)return;const id=b.dataset.unit;expandedMeters.has(id)?expandedMeters.delete(id):expandedMeters.add(id);meters()};
 }
}
const m809AreaHits=new Map();
function m809DrawAreaHits(){for(const [key,data] of m809AreaHits){if(data.until<performance.now()){m809AreaHits.delete(key);boardView.cellAt(data.x,data.y)?.querySelector('.m809-area-mark')?.remove();continue}const cell=boardView.cellAt(data.x,data.y);if(cell&&!cell.querySelector('.m809-area-mark')){const v=document.createElement('span');v.className='m809-area-mark';v.setAttribute('aria-label',data.skill);cell.appendChild(v)}}}
function sync(){
 const result=battle.getResult();units=result.units;time=result.time;
 const presentation=[],attackPresentation=[];
 const officialAlerts=m1020AuthoritativeAlerts(time);
 // Drop stale visual events after tab suspension or catch-up; keep all engine events and battle results unchanged.
 const minVisualTime=Math.max(0,time-.45);
 for(const event of battle.drainEvents()){
  if(event.type==='augment'&&!officialAlerts&&!document.hidden&&time-event.time<=2.2)m907AugmentVfx(event);
  if(!document.hidden&&event.time>=minVisualTime&&['attack','skill-target','execute','vfx-skill'].includes(event.type))attackPresentation.push(event);
  if(event.type==='area-hit'&&event.x>=0&&event.y>=0){const key=event.x+':'+event.y;m809AreaHits.set(key,{x:event.x,y:event.y,skill:event.skill,until:performance.now()+680})}
  if(!document.hidden&&event.type?.startsWith('vfx-')&&event.time>=minVisualTime&&presentation.length<48)presentation.push(event);
 }
 $("#clock").textContent=time.toFixed(1)+"s";
 if(result.battleOver){if(window.LIVEMultiplayer?.getRoom()?.game?.kind==='boss'&&roundState.phase==='combat')window.LIVEMultiplayer.reportBossDone?.(roundState.round);if(window.LIVEMultiplayer?.getRoom()?.game?.kind==='farm'&&roundState.phase==='combat'){const room=window.LIVEMultiplayer.getRoom();window.LIVEMultiplayer.reportFarmDone(room.game.round)}running=false;$("#status").textContent=result.outcome;renderTeams()}
 liveRenderHitEffects();render();for(const event of attackPresentation)window.LIVEBattleMotion?.emit?.(event);window.LIVECombatVFX?.emitBatch?.(presentation);m809DrawAreaHits();const uiNow=performance.now();if(!sync._uiAt||uiNow-sync._uiAt>=220||result.battleOver){sync._uiAt=uiNow;meters();syncLiveBattleDeck();m809UpdateDamagePanel(roundState.phase==='combat'||roundState.phase==='result');}
}
function start(){
 if(running)return true;
 try{reset();if(!teams.A.length||!teams.B.length){console.warn('[LIVE] 전투 시작 시 팀 구성 확인', {teamA:teams.A.map(e=>e.characterId),teamB:teams.B.map(e=>e.characterId),round:roundState.round,phase:roundState.phase});}const seed=window.LIVENetReplaySeed??24004;battle=new CombatEngine(config(seed));battle.start();running=true;paused=false;$("#status").textContent=`전투 중 · seed ${seed}`;renderTeams();sync();last=performance.now();frame=requestAnimationFrame(loop);return true}catch(e){battle=null;showError(e);return false}
}
function loop(now){
 if(!running){frame=null;return}
 const elapsed=Math.min(document.hidden?1.5:.35,Math.max(0,(now-last)/1000))*speed;last=now;
 if(!paused){accumulator+=elapsed;while(accumulator+1e-9>=DT&&running){battle.step();accumulator-=DT;if(battle.getResult().battleOver)break}sync()}
 frame=running&&!document.hidden?requestAnimationFrame(loop):null;
}
// Background-safe replay: server controls phase/end time; this only catches up visuals.
let m6BackgroundTick=null;
function m6ResumeReplay(){
 if(!running||paused||!battle)return;
 const net=window.LIVEMultiplayer?.getRoom?.()?.game;
 if(net?.phase==='combat'&&net.combatStartedAt){
  const target=Math.min(60,Math.max(0,(Date.now()-net.combatStartedAt)/1000));
  let count=0;
  while(running&&!battle.getResult().battleOver && battle.getResult().time+0.0001<target && count++<1250)battle.step();
  sync();
 }
 last=performance.now();
 if(!document.hidden&&running&&frame===null)frame=requestAnimationFrame(loop);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(frame!==null){cancelAnimationFrame(frame);frame=null;}}else m6ResumeReplay()});
m6BackgroundTick=setInterval(()=>{if(document.hidden)m6ResumeReplay();},1000);
const boardRenderer=LIVEBoardRenderer.create(boardView,{byId,esc,m904StarBadge,m7UnitStatus,equippedSlots,itemIconMarkup,bindItemTooltips,beginOwnedPointerDrag,showInspector,bindCharacterTip,normalizeVisuals,m1015AnimatePlacement,updateTooltip:u=>{if(characterTipState.unit?.id===u.id&&!characterTipState.mobile)characterTipState.unit=u;}});
buildBoard();ensureInspector();ensureRoundUI();reset();renderRoundUI();
