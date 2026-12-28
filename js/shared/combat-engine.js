// Shared deterministic combat runtime: DOM-independent.
(function(root){'use strict';
const {byId}=typeof module!=='undefined'&&module.exports?require('./roster.js'):root.ERRoster;
const itemDB=typeof module!=='undefined'&&module.exports?require('./items.js'):root.LIVEItems;
const GrayRuntime=typeof module!=='undefined'&&module.exports?require('./gray-combat.js'):root.LIVEGrayCombat;
const PurpleRuntime=typeof module!=='undefined'&&module.exports?require('./purple-combat.js'):root.LIVEPurpleCombat;
const boardEffects=typeof module==='object'&&module.exports?require('./board-effects.js'):root.LIVEBoardEffects;
const teamMastery=typeof module==='object'&&module.exports?require('./team-mastery.js'):root.LIVETeamMastery;
const contentAffs=['청부업자','발렌타인','사관후보생','단검','VF폭주','마술사','운동선수','뒷골목'];
const BOARD_W=6,BOARD_H=3,DT=.05,QA={moveInterval:.5,rioDistance:{1:1,2:2/3,3:1/3},marcusCc:1,lauraCc:1,ayaCc:.5,mirkaCc:1,berniceSlow:.30,berniceSlowDur:3,debiModeAs:.15,debiModeDef:10,iremStartAs:0,johannSanctuary:4,charlotteBuffDur:3};
const data=typeof module==='object'&&module.exports?require('./game-data.js'):root.LIVEGameData;
const {coefficients,growth,rangeRules,isAdjacent,areaOffsets,rangeIncludes,baseStatsAt,affiliationTier,roleRules,itemRules}=data;
function toCombatPosition(team,x,y){return{x:team==='A'?x:5-x,y}}
function validateConfig(input){
 const config=JSON.parse(JSON.stringify(input));
 for(const team of ['A','B']){
  const entries=config['team'+team];
  if(!Array.isArray(entries)||entries.length>((input['augments'+team]||input.infusions?.[team])?.includes('P01')?4:3))throw new Error(team+'팀은 출전 인원 제한을 넘었어.');
  const ids=new Set(),cells=new Set();
  for(const e of entries){
   if(!byId[e.characterId])throw new Error('알 수 없는 실험체: '+e.characterId);if(e.items!==undefined&&(!Array.isArray(e.items)||e.items.length>((input['augments'+team]||input.infusions?.[team])?.includes('P09')?4:3)||e.items.some(n=>!itemDB?.all[n]||itemDB.all[n].bound||itemDB.all[n].tool)||e.characterId==='priya'&&e.items.length>((input['augments'+team]||input.infusions?.[team])?.includes('P09')?3:2)||e.items.some(n=>itemDB.bloodInfo?.(n)&&e.characterId!=='justina')))throw new Error('장비 데이터가 올바르지 않아.');
   ids.add(e.characterId); // 동일 실험체 중복 출전 허용
   if(![1,2,3].includes(e.star))throw new Error('별 단계는 1~3입니다.');
   if(![e.x,e.y].every(n=>Number.isInteger(n)&&n>=0&&n<=2))throw new Error('배치는 팀별 3×3 좌표여야 합니다.');
   const key=e.x+','+e.y;if(cells.has(key))throw new Error('배치 칸이 중복됩니다.');cells.add(key);
  }
  // A removal tool is inventory-only, including reinforcements and soldier slots.
  const reserve=config['reserves'+team]||[];
  if(!Array.isArray(reserve)||reserve.length>8)throw Error('예비대 데이터 오류');
  const owned=new Set();for(const e of [...entries,...reserve]){
   if(e.ownedId!=null){if(owned.has(String(e.ownedId)))throw Error('실험체 보유 ID 중복');owned.add(String(e.ownedId))}
   const gear=e.items||[],limit=(input['augments'+team]||input.infusions?.[team])?.includes('P09')?4:3;
   if(!byId[e.characterId]||![1,2,3].includes(e.star)||!Array.isArray(gear)||gear.length>limit-(e.characterId==='priya'?1:0)||gear.some(n=>!itemDB?.all[n]||itemDB.all[n].tool||itemDB.all[n].bound||itemDB.bloodInfo?.(n)&&e.characterId!=='justina')||gear.filter(n=>itemDB.all[n]?.purpleForge).length>1||gear.filter(n=>itemDB.bloodInfo?.(n)).length>1)throw Error('장비 또는 예비대 데이터 오류');
  }
  if(Object.values(config.purpleChoices?.[team]?.soldierItems||{}).some(n=>itemDB?.all[n]?.tool))throw new Error('장비 분리기는 전투 장비가 아닙니다.');
  const key='mastery'+team;config[key]??=1;
  if(!Number.isInteger(config[key])||config[key]<1||config[key]>20)throw new Error('숙련도는 1~20입니다.');
  config['teamMastery'+team]=teamMastery.validate(config['teamMastery'+team],config[key]);
 }
 config.seed??=24004;if(!Number.isInteger(config.seed))throw new Error('Seed는 정수여야 합니다.');
 config.moveInterval??=QA.moveInterval;if(!Number.isFinite(config.moveInterval)||config.moveInterval<=0)throw new Error('이동 간격은 양수여야 합니다.');
 config.targetStats??=true;return config;
}
// M4-17: confirmed regional mechanics; provisional values are centralized for balance QA.
const ARENA_REGIONS = Object.freeze({
 lab:{name:'연구소',detail:'지역 효과 없음'},
 hotel:{name:'호텔',detail:'바니걸 실험체 공격 속도 +15%'},
 beach:{name:'모래사장',detail:'고정 피해 적중 시 대상 최대 HP의 2% 추가 고정 피해'},
 alley:{name:'골목길',detail:'수면 중 방어력 20% 감소'},
 forest:{name:'숲',detail:'양 팀의 최전열 1명씩 최대 HP의 50% 피해'},
 police:{name:'경찰서',detail:'전투 개시 시 전원 4초 행동 불능'},
 church:{name:'성당',detail:'회복받은 실험체 공격 속도 +15% (5초)'},
 temple:{name:'절',detail:'전투 개시 시 전원 최대 HP의 20% 보호막'},
 cemetery:{name:'묘지',detail:'악마 사냥 디버프 대상 적응형 15% 감소 (5초)'},
 estate:{name:'고급주택가',detail:'전투 개시 시 양 팀 클리닝 100스택'}
});
function pickArenaRegion(code,round){
 let n=2166136261; for(const ch of `${code||'local'}:${round}`){n^=ch.charCodeAt(0);n=Math.imul(n,16777619)}
 return Object.keys(ARENA_REGIONS)[(n>>>0)%Object.keys(ARENA_REGIONS).length];
}

function CombatEngine(input){
 const config=validateConfig(input);config.augmentsA??=(config.infusions?.A||[]).filter(id=>id.startsWith('P'));config.augmentsB??=(config.infusions?.B||[]).filter(id=>id.startsWith('P'));const overtime=!config.boss&&!config.teamB.some(e=>byId[e.characterId]?.pveOnly)&&!config.teamA.some(e=>byId[e.characterId]?.pveOnly);const arena=ARENA_REGIONS[config.arenaRegion]?config.arenaRegion:null;let units=[],time=0,running=false,battleOver=false,prepared=false,outcome=null;
 const blueIds={A:new Set(config.infusions?.A||[]),B:new Set(config.infusions?.B||[])};
 const hasBlue=(team,n)=>blueIds[team]?.has('B'+String(n).padStart(3,'0'))||false;
 const blueState={A:{focus:null,focusUntil:0,firstFestival:false,maidSlip:0,pajama:{},bunny:0,personaUntil:0,personaReady:false,prisonActions:{},suppressed:new Set(),hunt:false,skillActions:0,cafeHealing:0,cafeCasts:0,blueMatsuriDone:false},B:{focus:null,focusUntil:0,firstFestival:false,maidSlip:0,pajama:{},bunny:0,personaUntil:0,personaReady:false,prisonActions:{},suppressed:new Set(),hunt:false,skillActions:0,cafeHealing:0,cafeCasts:0,blueMatsuriDone:false}};
 let openingSkillsDone=false;let stage={A:{},B:{}},shared={A:{swim:0,maid:0,nextPajama:5},B:{swim:0,maid:0,nextPajama:5}},rng=seeded(config.seed);const events=[],targetActivations=new WeakMap();let ccContext=null;
 let purple=null,gray=null;
 const log=message=>events.push({time,type:'log',message}),flash=(unit,amount)=>events.push({time,type:'damage',unitId:unit.id,amount});
 function makeUnit(characterId,star,team,mastery,pos,instanceKey='0'){
  const r=byId[characterId],u={id:team+':'+characterId+':'+instanceKey,characterId,ownedId:instanceKey,ownedStar:star,name:r.name,team,role:r.role,aff:[...r.affiliations],range:r.baseStats.range,main:r.main,star,x:pos.x,y:pos.y,initialX:pos.x,initialY:pos.y};
  u.coefficients=Object.fromEntries(Object.entries(coefficients[characterId]||{}).map(([k,v])=>[k,v[star-1]]));
  u.base=baseStatsAt(r,star,team==='A'?pos.x:5-pos.x);u.equipment=[];u.masteryLevel=mastery;resetCombatState(u);return u;
 }
 function makeSoldier(strongest,team,pos){const hp=Math.max(1,strongest.maxHp*.15),atk=Math.max(1,finalStat(strongest,'atk')*.15);const u={id:team+':live_soldier:'+pos.x+':'+pos.y,characterId:'live_soldier',ownedId:'soldier:'+pos.x+':'+pos.y,ownedStar:1,name:'황제의 병사',team,role:'소환수',aff:[],range:1,main:'atk',star:1,x:pos.x,y:pos.y,initialX:pos.x,initialY:pos.y,coefficients:{},base:{hp,atk,amp:0,def:0,as:.65,range:1},equipment:[],masteryLevel:1,purpleDummy:true};resetCombatState(u);Object.assign(u,{maxHp:hp,hp,atk,amp:0,def:0,as:.65,originalMaxHp:hp,wickelineDamage:0});return u;}
 const sourceCatalog={
 '멧현우':{'도그파이트':'skill','허세':'passive'},'꿈델라':{'체크메이트':'skill','프로모션':'passive'},'다이린':{'만취':'skill','취기':'passive'},'유키멍':{'머리치기!':'skill','옷매무새 정리':'passive'},
 '리오':{'정사필중':'skill','정사필중 정신 집중':'passive'},'유스티나':{'섬멸 포격':'skill','부스트 대쉬':'passive'},'제니':{'페르소나':'skill','죽음의 연기':'passive'},'니키':{'다혈질':'skill','가드&카운터':'passive'},
 '슈린':{'결심응진':'passive','만검귀종':'skill'},'마커스':{'지각변동':'skill','전사의 투지':'passive'},'이안':{'해방':'skill','사로잡힌 육신':'passive'},'유민':{'풍류운산':'skill','풍류운산 행동 불능':'passive','바람 지속 피해':'passive','바람 추가 피해':'passive'},
 '데비&마를렌':{'트윈즈 러시':'skill','블루&레드':'passive'},'가넷':{'처형식':'skill','익숙한 아픔':'passive'},'케네스':{'업화':'skill','억압된 분노':'passive'},'이렘':{'냥냥 펀치':'skill','고양이의 습성':'passive'},
 '라우라':{'황혼의 도둑':'skill','괴도':'passive'},'비앙카':{'진조의 군림':'skill','짧은 안식':'passive'},'캐시':{'이머전시OP':'skill','외과 전문의':'passive'},'아비게일':{'바이너리 스핀':'skill','티어링 블레이드':'passive'},
 '레니':{'스프링! 트랩':'skill','당근! 바주카':'passive'},'하트':{'Peacemaker':'skill','Feedback':'passive'},'아이솔':{'Mok제 폭탄':'skill','유격전':'passive'},'클로에':{'생명 공유':'skill','살아 있는 마리오네트':'passive'},
 '수아':{'오딧세이':'skill','마음의 양식':'passive'},'요한':{'구원의 성역':'skill','빛의 가호':'passive'},'나딘':{'늑대 맹습':'skill','야성':'passive'},'버니스':{'레그샷':'skill','산탄':'passive'},
 '로지':{'셈텍스탄 Mk-II':'skill','더블샷':'passive'},'아야':{'공포탄':'skill','고정 사격':'passive'},'미르카':{'크래시 해머':'skill','리펄스 게이지':'passive'},'샬럿':{'기적 실현':'skill','치유의 빛':'passive'},'카티야':{'조준 사격':'skill','잿빛 사신':'passive'},'헤이즈':{'40mm 유탄':'skill','산탄 포화':'skill','액셀러레이션 로켓':'skill','웨폰 케이스':'passive'},'에이든':{'뇌격':'skill','전자포':'skill','과전하':'passive'},'엘레나':{'죽음의 무도':'skill','겨울여왕의 영지':'passive'},'실비아':{'스피드건':'skill','기동전':'passive'},'알렉스':{'정밀 폭격':'skill','교란':'passive'}
 };
 function promoteCombatStar(u){const old=u.star,next=Math.min(4,old+1);if(next===old)return;for(const k of ['hp','atk','amp','def','as']){if(next===4&&k!=='hp'&&k!==u.main)continue;const ratio=next===4?1.35:(baseStatsAt(byId[u.characterId],next)[k]/baseStatsAt(byId[u.characterId],old)[k]||1);if(k==='hp'){u.maxHp*=ratio;u.hp*=ratio}else u[k]*=ratio;}u.star=next;u.coefficients=Object.fromEntries(Object.entries(coefficients[u.characterId]||{}).map(([k,v])=>[k,v[Math.min(next,3)-1]]));}
 function sourceStats(u,n,k){if(!u.damageSources[n])u.damageSources[n]={kind:k,activations:0,hits:0,raw:0,dealt:0,targets:Object.create(null)};return u.damageSources[n]}
 function activateSource(u,n,k){if(k==='skill'&&!['Peacemaker','생명 공유','해방'].includes(n)&&purple?.cancelSkill(u))return false;sourceStats(u,n,k).activations++;if(k==='skill'&&u.aff.includes('무기상인'))u.merchantArmed=true;if(k==='skill'){u.castSerial18=(u.castSerial18||0)+1;onCast18(u);onSkillCast(u);purple?.onSkill(u);gray?.onSkill(u);const cafe=stage[u.team]?.카페||0;if(cafe>=2&&u.aff.includes('카페'))for(const ally of units.filter(x=>x.team===u.team&&!x.dead))heal(ally,u.maxHp*(cafe>=3?.05:.03),u)}if(k==='skill')blueCast(u,n);if(k==='skill'){events.push({time,type:'vfx-skill',unitId:u.id,sourceId:u.id,x:u.x,y:u.y,name:n});log(`<b>[스킬]</b> ${u.name} → ${n}`)}return true}
 const AREA_SKILLS=new Set(['만검귀종','충격 파동','40mm 유탄','산탄 포화','액셀러레이션 로켓','뇌격','죽음의 무도','스피드건','정밀 폭격','체크메이트','지각변동','황혼의 도둑','Mok제 폭탄','오딧세이','공포탄','크래시 해머','정사필중','풍류운산','풍류운산 행동 불능','바람 지속 피해','유민 풍류운산','아비게일 회전','퀸 오브 하트','Mok제 폭탄']);
 function recordSourceDamage(u,n,k,raw,dealt,target){if(target&&dealt>0&&AREA_SKILLS.has(n)){events.push({time,type:'area-hit',unitId:target.id,x:target.x,y:target.y,team:target.team,sourceId:u.id,skill:n});}let e=sourceStats(u,n,k);e.raw+=raw;e.dealt+=dealt;if(dealt>0)e.hits++;if(target&&config.targetStats){let targetKey=target.name||target.id,s=e.targets[targetKey]||(e.targets[targetKey]={activations:0,hits:0,raw:0,dealt:0}),seen=targetActivations.get(e);if(!seen){seen=new Map();targetActivations.set(e,seen)}if(seen.get(targetKey)!==e.activations){s.activations++;seen.set(targetKey,e.activations)}s.raw+=raw;s.dealt+=dealt;if(dealt>0)s.hits++}}
 function resetSourceStats(u){u.damageSources=Object.create(null);sourceStats(u,'기본 공격','basic');for(const[n,k]of Object.entries(sourceCatalog[u.name]||{}))sourceStats(u,n,k);for(const n of u.aff)if(n==='수영복'||n==='바니걸')sourceStats(u,n,'synergy')}
 function seeded(seed){let x=seed|0;return()=>{x|=0;x=x+0x6D2B79F5|0;let t=Math.imul(x^x>>>15,1|x);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

 // M9-03. Infusion events live inside the deterministic engine; they never create recursive hooks.
 const friends=u=>units.filter(v=>v.team===u.team&&!v.dead);
 const bstate=u=>blueState[u.team];
 const lowest=all=>all.filter(x=>!x.dead).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.id.localeCompare(b.id))[0];
 function blueShield(u,ratio,duration){if(!u||u.dead||ratio<=0)return;u.blueShields??=[];u.blueShields.push({amount:u.maxHp*ratio,end:time+duration});}
 function blueRaw(src,dst,value,label='인퓨전',fixed=false){if(!src||!dst||dst.dead||value<=0)return 0;return damage(src,dst,value,'synergy',fixed,{skipHooks:true,skipItemHit:true,guardable:false,sourceName:label,arenaFollowup:true});}
 function blueDeath(src,dst){if(!src||!dst||src.role==='소환수')return;
  const state=bstate(src);
  if(hasBlue(src.team,22)&&stage[src.team].사냥꾼&&state.hunterMarkedHit&&state.hunterMarkedHit===dst.id&&shared[src.team].hunterMark===dst.id)state.hunt=true;
  if(hasBlue(src.team,5)&&stage[src.team].마츠리>=2&&!state.blueMatsuriDone&&state.focus===dst.id&&time<=state.focusUntil){state.blueMatsuriDone=true;const performers=friends(src).filter(u=>u.aff.includes('마츠리'));for(const u of performers)for(const e of enemies(u))blueRaw(u,e,adaptive(u)*.45,'첫 불꽃');log(`<b>첫 불꽃</b> ${performers.length}연발`)}
  if(hasBlue(src.team,30)&&src.role==='암살자'&&src.blueContract===dst.id&&src.blueKills<2){src.blueKills++;heal(src,src.maxHp*.20,src);src.blueContract=blueContractTarget(src)?.id||null}
 }
 function blueContractTarget(u){return enemies(u).filter(v=>v.role!=='소환수').sort((a,b)=>initialDepth(a)-initialDepth(b)||a.maxHp-b.maxHp||a.id.localeCompare(b.id))[0]}
 function blueHit(src,dst,eff,kind,opt){if(!src||!dst||eff<=0||opt.skipHooks)return;const bs=bstate(src),def=bstate(dst);
  if(hasBlue(src.team,5)&&stage[src.team].마츠리>=2&&!bs.blueMatsuriDone&&kind!=='synergy'&&src.role!=='소환수'){let f=bs.focusHits||(bs.focusHits={});let r=f[dst.id]||(f[dst.id]={at:time,ids:new Set()});if(time-r.at>2.5){r.at=time;r.ids.clear()}r.ids.add(src.id);if(r.ids.size>=2){bs.focus=dst.id;bs.focusUntil=time+3;dst.blueFocusUntil=time+3;dst.blueFocusTeam=src.team}}
  if(hasBlue(src.team,22)&&src.aff.includes('사냥꾼')&&shared[src.team]?.hunterMark===dst.id)bs.hunterMarkedHit=dst.id;
  if(hasBlue(src.team,9)&&src.aff.includes('악마사냥꾼')&&(kind==='basic'||kind==='skill')){let d=dst.blueDemon||(dst.blueDemon={});let q=d[src.team]||(d[src.team]={count:0,until:0,cool:0});if(time>q.until){q.count=0;q.until=time+5}if(time>=q.cool&&q.lastAction!==`${src.id}:${kind}:${opt.sourceName||''}:${time.toFixed(3)}`){q.lastAction=`${src.id}:${kind}:${opt.sourceName||''}:${time.toFixed(3)}`;q.count++}if(time>=q.cool&&q.count>=3){q.count=0;q.cool=time+3;dst.blueSealUntil=time+3;dst.blueSealTeam=src.team}}
  if(hasBlue(src.team,20)&&src.name==='헤이즈'&&kind==='skill'&&!opt.merchantBonus){} // Damage multiplier is calculated in the primary damage path.
  if(hasBlue(src.team,4)&&kind==='basic'&&dst.blueSplashUntil>time){dst.blueSplashUntil=0;let other=enemies(src).filter(e=>e!==dst&&dist(e,dst)<=1)[0];if(other)blueRaw(src,other,eff*.30,'밀려오는 파도')}
  if(hasBlue(src.team,17)&&src.name==='이렘'&&src.blueCatBack&&kind==='skill'&&!src.blueCatUsed){src.blueCatUsed=true;dst.blueCatUntil=time+5;dst.blueCatSource=src.id;dst.blueCatHits=new Set()}
  if(dst.blueCatUntil>time&&dst.blueCatSource&&kind==='basic'){const cat=units.find(e=>e.id===dst.blueCatSource);if(cat&&!cat.dead&&src.team===cat.team&&!(dst.blueCatHits||new Set()).has(src.id)&&(dst.blueCatHits?.size||0)<4){dst.blueCatHits.add(src.id);blueRaw(cat,dst,currentAmp(cat)*.40,'내 영역이야!')}}
  if(hasBlue(src.team,25)&&src.role==='전사'&&roleActive(src)&&kind==='basic'&&!src.blueDuel){src.blueDuel=dst.id}
  if(hasBlue(src.team,29)&&src.role==='근거리 스킬'&&src.blueBrawlUntil>time&&kind==='basic')blueRaw(src,dst,adaptive(src)*.22,'격전지');
  if(hasBlue(src.team,27)&&src.role==='원거리 평타'&&roleActive(src)&&kind==='basic')src.blueBarrageLast={target:dst.id,damage:eff};
  if(hasBlue(src.team,29)&&src.role==='근거리 스킬'&&roleActive(src)&&kind==='skill'&&dist(src,dst)<=1&&time>=(src.blueBrawlCooldown||0)){src.blueBrawlUntil=time+4;src.blueBrawlCooldown=time+4}
  if(hasBlue(src.team,28)&&src.role==='원거리 스킬'&&roleActive(src)&&kind==='skill'&&src.blueResonanceReady){src.blueResonanceReady=false;let e=enemies(src).find(v=>v!==dst);if(e)blueRaw(src,e,adaptive(src)*.60,'비전 공명')}
  if(hasBlue(src.team,24)&&src.aff.includes('리로드')&&kind==='basic'&&src.reloadFifth){dst.blueCartridgeUntil=time+4;src.blueCartridgeTarget=dst.id}
  if(hasBlue(src.team,24)&&src.aff.includes('리로드')&&kind==='basic'&&src.reloadRapid>0&&src.blueCartridgeTarget===dst.id&&dst.blueCartridgeUntil>time)blueRaw(src,dst,dst.maxHp*.04,'장전 완료!',false);

  if(hasBlue(src.team,30)&&src.role==='암살자'&&src.blueContract===dst.id&&!src.blueContractFirst&&(kind==='basic'||kind==='skill'))src.blueContractFirst=true;
  if(hasBlue(src.team,21)&&src.aff.includes('저격수')&&src.blueSniperPosition&&kind==='basic'){const back=enemies(src).filter(v=>v.role!=='소환수').sort((a,b)=>initialDepth(a)-initialDepth(b)||a.hp/a.maxHp-b.hp/b.maxHp||a.id.localeCompare(b.id))[0];if(back)blueRaw(src,back,eff*(back===dst?.10:.20),'후방 관통 사격')}
  if(hasBlue(src.team,6)&&src.aff.includes('프리즌')&&dst.bluePrisonUntil>time&&time>dst.bluePrisonStartAt+1e-6&&dst.bluePrisonTeam===src.team&&!src.bluePrisonUsed){src.bluePrisonUsed=true;blueRaw(src,dst,Math.min(dst.maxHp*.03,adaptive(src)*.70),'교도소 폭동')}
  if(hasBlue(src.team,7)&&src.aff.includes('군악대')&&src.blueConcertUntil>time){src.blueConcertHits=(src.blueConcertHits||0)+1;if(src.blueConcertHits>=3){src.blueConcertUntil=0;src.blueConcertCooldown=time+8;blueShield(lowest(friends(src)),.12,4)}}
 }
 function blueCast(u,n){const bs=bstate(u);
  if(hasBlue(u.team,14)&&u.aff.includes('카페')&&stage[u.team].카페>=2){u.blueCafeCasts=(u.blueCafeCasts||0)+1;if(u.blueCafeCasts>=3&&time>=(u.blueCafeCooldown||0)){u.blueCafeCasts=0;u.blueCafeCooldown=time+4;blueShield(lowest(friends(u)),.12,1.5)}}
  if(hasBlue(u.team,28)&&u.role==='원거리 스킬'&&roleActive(u)){if((u.blueResonance||0)>0){u.blueResonanceReady=true;u.blueResonance=0}else u.blueResonance=1}
  if(hasBlue(u.team,31)&&u.role==='서포터'){const a=lowest(friends(u).filter(x=>x!==u&&dist(u,x)<=1&&x.hp/x.maxHp<=.25));if(a&&!u.blueSupportUsed){blueShield(a,.12,3);u.blueSupportUsed=true}}
 }
 function blueOnHeal(u,done,source){if(done<=0||!source)return;const bs=bstate(source);
  if(hasBlue(source.team,7)&&u.aff.includes('군악대')&&stage[u.team].군악대>=1&&time>=(u.blueConcertCooldown||0)){u.blueConcertUntil=time+5;u.blueConcertHits=0}
  if(hasBlue(source.team,14)&&source.aff.includes('카페')&&stage[source.team].카페>=2){source.blueCafeHealed=(source.blueCafeHealed||0)+done;if(source.blueCafeHealed>=friends(source).reduce((sum,v)=>sum+v.maxHp,0)*.12&&time>=(source.blueCafeCooldown||0)){source.blueCafeHealed=0;source.blueCafeCooldown=time+4;blueShield(lowest(friends(source)),.12,1.5)}}
 }
 function blueBasicAction(u,t){if(hasBlue(u.team,27)&&u.role==='원거리 평타'&&roleActive(u)&&u.blueBarrageLast){u.blueBarrage=(u.blueBarrage||0)+1;if(u.blueBarrage%4===0){const main=units.find(x=>x.id===u.blueBarrageLast.target),other=enemies(u).filter(e=>e!==main).sort((a,b)=>dist(a,main)-dist(b,main))[0];if(other||(main&&!main.dead))blueRaw(u,other||main,u.blueBarrageLast.damage*(other?.60:.35),'탄막 형성')}u.blueBarrageLast=null}

 }
 function blueStep(){for(const u of units){if(u.blueShields?.length)u.blueShields=u.blueShields.filter(s=>s.amount>0&&s.end>time);
   if(u.blueBleedUntil>time&&time>=(u.blueBleedNext||Infinity)){u.blueBleedNext=time+1;const owner=units.find(x=>x.id===u.blueBleedOwner);if(owner&&!owner.dead&&!u.dead)blueRaw(owner,u,u.blueBleedDps||0,'피의 폭풍 출혈')}
   if(u.blueDreamUntil&&u.blueDreamUntil<=time){u.blueDreamUntil=0;u.blueSlowUntil=time+2}
   if(u.blueCartridgeUntil&&u.blueCartridgeUntil<=time)u.blueCartridgeUntil=0;
  }for(const team of ['A','B']){const bs=blueState[team];if(bs.personaUntil&&time>=bs.personaUntil){bs.personaUntil=0;shared[team].persona=Math.floor((shared[team].persona||0)/2)}}}
 function blueOnDamageTaken(src,dst,d,kind){if(hasBlue(dst.team,1)&&dst.name==='멧현우'&&dst.skill.hyunwooSpirit&&kind==='basic'&&(dst.blueSpiritHits||0)<6){dst.blueSpiritHits=(dst.blueSpiritHits||0)+1;dst.blueSpirit=(dst.blueSpirit||0)+1;d*=.80}
  if(hasBlue(dst.team,17)&&!dst.dead){const cats=friends(dst).filter(u=>u.name==='이렘'&&!u.blueCatBack&&time<5&&dist(u,dst)<=1);if(cats.length&&kind==='basic')d*=.85}
  if(hasBlue(dst.team,26)){const guards=friends(dst).filter(u=>u.role==='탱커'&&u.blueFortressUntil>time&&dist(u,dst)<=1);if(guards.length)d*=.88}
  if(hasBlue(dst.team,25)&&dst.blueDuel===src.id)d*=.85;
  if(hasBlue(dst.team,29)&&dst.blueBrawlUntil>time)d*=.85;
  if(hasBlue(dst.team,23)&&dst.blueBladeDefUntil>time)d*=.90;
  if(hasBlue(dst.team,11)&&dst.blueBondUntil>time)d*=.85;
  if(hasBlue(dst.team,11)&&dst.name==='가넷'&&src.name==='케네스'&&src.team!==dst.team&&(!dst.blueEnemyShieldCooldown||time>=dst.blueEnemyShieldCooldown)){dst.blueEnemyShieldCooldown=time+5;blueShield(dst,Math.min(.20,d/dst.maxHp*.20),2)}
  return d;
 }
 function blueLowHp(u){if(u.dead)return;const bs=bstate(u);
  if(hasBlue(u.team,18)&&u.hp/u.maxHp<=.35&&!(bs.devotionTargets?.has(u.id))&&(bs.devotionCount||0)<2){const d=friends(u).find(x=>x!==u&&x.aff.includes('헌신')&&x.hp>x.maxHp*.12);if(d){bs.devotionTargets??=new Set();bs.devotionTargets.add(u.id);bs.devotionCount=(bs.devotionCount||0)+1;d.hp-=d.maxHp*.12;heal(u,u.maxHp*.20,d)}}
  if(hasBlue(u.team,11)&&u.hp/u.maxHp<=.5){const g=friends(u).find(x=>x.name==='가넷'),k=friends(u).find(x=>x.name==='케네스');if(g&&k&&!bs.bondUsed){bs.bondUsed=true;for(const x of [g,k]){x.blueBondUntil=time+4;x.blueBondAttack=true}}}
  if(hasBlue(u.team,31)&&u.hp/u.maxHp<=.25){for(const x of friends(u).filter(x=>x.role==='서포터'&&x!==u&&dist(x,u)<=1&&!x.blueSupportUsed)){x.blueSupportUsed=true;blueShield(u,.12,3)}}
  if(hasBlue(u.team,26)&&u.role==='탱커'&&roleActive(u)&&!u.blueFortressUsed&&(u.blueHits||0)>=5){u.blueFortressUsed=true;u.blueFortressUntil=time+5}
 }
 function resetCombatState(u){delete u.content18;delete u.johannAura;delete u.morphEnd;delete u.alleyRear;u.maxHp=u.base.hp;u.hp=u.maxHp;u.atk=u.base.atk;u.def=u.base.def;u.as=u.base.as;u.amp=u.base.amp;const ab=config.persistent?.[u.team]?.auctionBuffs||{};u.atk*=1+Math.max(0,Math.min(.5,Number(ab.atk)||0));u[u.main]*=1+Math.max(0,Math.min(.5,Number(ab.adaptive)||0));u.maxHp*=1+Math.max(0,Math.min(.5,Number(ab.hp)||0));u.hp=u.maxHp;u.def+=Math.max(0,Math.min(40,Number(ab.def)||0));
 const bb=config.persistent?.[u.team]?.bossBuffs||{};
 u.atk+=u.main==='atk'?3*(Number(bb.adaptive)||0):0;
 u.amp+=u.main!=='atk'?6*(Number(bb.adaptive)||0):0;
 u.def+=Number(bb.defFlat)||0;
 u.wickelineDamage=u.role==='소환수'?0:Math.max(0,Number(bb.wickeline)||0);u.wickelineReadyAt=6;
 if(config.boss&&u.team==='B'&&u.role==='보스'){const st=config.boss.stats||{};u.maxHp=Number(st.hp)||u.maxHp;u.hp=u.maxHp;u.atk=Number(st.atk)||u.atk;u.def=Number(st.def)||u.def;u.as=Math.max(.25,u.as);}
 u.sniperPointActive=false;u.blueShields=[];u.blueSpirit=0;u.blueSpiritHits=0;u.blueJackpot=0;u.blueCafeCasts=0;u.blueCatUsed=false;u.blueKills=0;u.blueResonance=0;u.blueResonanceReady=false;u.blueHits=0;u.blueSupportUsed=false;u.basicCount=0;u.bladeStacks=0;u.spiralActions=0;u.reloadActions=0;u.reloadRapid=0;u.reloadFifth=false;u.merchantArmed=false;u.hunterMark=null;u.nextAttack=Infinity;u.nextMove=config.moveInterval;u.damage={basic:0,skill:0,passive:0,synergy:0};u.damageTaken=0;u.healingDone=0;u.healingReceived=0;u.shieldAbsorbed=0;resetSourceStats(u);u.dead=false;u.ccUntil=0;u.channel=null;u.hot=false;u.boost=false;u.sleepUntil=0;u.prisonStacks=0;u.newYear=null;u.bandUntil=0;u.arenaChurchUntil=0;u.arenaDemonUntil=0;u.arenaDemonRatio=0;u.festivalUntil=0;u.festivalTier=0;u.shurin={phase:'normal',normalAttacks:0,resolveUses:0,burstUntil:0,totalResolveUses:0,totalAoeUses:0};u.wind={};u.nextWindTick=1;u.yuminCcDone=false;u.nextQuake=data.skillRules.marcus.period;u.shock=false;u.nextShot=data.skillRules.rio.first;u.freezeUntil=0;u.bombardUntil=0;u.alexDefenseUntil=0;u.alexDefenseRatio=0;u.tauntedUntil=0;u.tauntTarget=null;u.adaptiveDebuffUntil=0;u.personaStacks=0;u.travelerStacks=Math.max(0,Math.min(10,Number(config.persistent?.[u.team]?.exploration?.stacks||0)));
 u.skill={invulnUntil:0,immortalUntil:0,dogReady:false,bluffUntil:0,pawns:Object.create(null),drunk:0,drunkUntil:0,buttons:2,buttonChannelUntil:0,personaReady:false,revived:false,ianRevived:false,mode:'marlene',modeStacks:0,modeBonusLeft:0,chainDone:false,kennethStacks:0,kennethBuffUntil:0,shield:0,fish:true,bell:Object.create(null),thief:false,nextLaura:8,nextBianca:4,biancaRest:false,trauma:Object.create(null),cathyHealTicks:0,abigailCount:0,lenyGoldbergAt:3,lenyApplied:0,lenyTrapReady:false,hartUsed:false,isolNext:10,chloeShared:false,lifeShareMode:null,nina:null,nextSua:4,johannUsed:false,wild:0,wolfLeft:0,berniceCount:0,slowUntil:0,rozziCount:0,ayaFixedLeft:0,ayaFearUsed:false,mirkaGauge:0,lastHp:u.maxHp,nextCharlotte:8,charlotteBuffUntil:0,katjaShots:0,katjaReaper:false,hazeNext:data.skillRules.haze.period,hazeWeapons:[0,1,2],aidenNext:5,aidenCharges:0,aidenOverUntil:0,elenaDanceNext:7,elenaColdNext:1,elenaCold:Object.create(null),silviaNext:2,silviaBasics:0,alexNext:5,alexBombNext:0,alexBombHits:0,alexIncoming:0};}
 function roleBuff(u){if(u.purpleNoRole||!roleActive(u))return;const rule=roleRules[u.role];if(!rule?.self)return;for(const [stat,ratio] of Object.entries(rule.self)){const k=stat==='adaptive'?u.main:stat;if(k==='hp'){u.maxHp*=1+ratio;u.hp=u.maxHp}else if(k==='def')u.def+=ratio;else u[k]*=1+ratio}}

 const formation={A:null,B:null};
 function uniqueFormation(own){const m=new Map();for(const u of own.filter(u=>u.role!=='소환수')){const old=m.get(u.characterId);if(!old||u.purpleSynergyCopies||!old.purpleSynergyCopies)m.set(u.characterId,u)}return [...m.values()]}
 function formationOf(team){return formation[team]||units.filter(u=>u.team===team&&u.role!=='소환수')}
 const affNames=['수영복','바니걸','파자마','마츠리','프리즌','군악대','새해','악마사냥꾼','메이드','애증','치유의 노래','카페','페르소나','에레보스','여행자','고양이','헌신','피의 나선','무기상인','저격수','사냥꾼','검사','리로드',...contentAffs];
 function setStage(team){const own=uniqueFormation(formationOf(team));stage[team]=Object.fromEntries(affNames.map(n=>[n,Math.min(3,own.reduce((sum,u)=>sum+(u.aff.includes(n)?(u.purpleSynergyCopies||1):0),0))]))}
 function track(u,k,m=1,a=0){const x=u.formationModifiers??=[];x.push({k,m,a});u[k]=u[k]*m+a;if(k==='maxHp')u.hp=u.dead?0:Math.min(u.maxHp,Math.max(0,u.hp*m+a))}
 function undoFormation(u){for(const {k,m,a} of [...(u.formationModifiers||[])].reverse()){u[k]=(u[k]-a)/m;if(k==='maxHp')u.hp=Math.min(u.maxHp,Math.max(0,(u.hp-a)/m))}u.formationModifiers=[];u.alleyRear=0;u.skill.hyunwooSpirit=false;if(u.formationSniper){u.penPct=Math.max(0,(u.penPct||0)-u.formationSniper);u.formationSniper=0;}u.sniperPointActive=false;}
 function applyHy(own,team){let hy=own.find(u=>u.name==='멧현우');if(hy&&initialDepth(hy)===2&&!own.some(u=>u!==hy&&initialDepth(u)===2)){track(hy,'maxHp',1.05);track(hy,'def',1.10);hy.skill.hyunwooSpirit=true;if(time===0)log(`${team}팀 멧현우 · <b>현우정신 ON</b> (HP +5% / DEF +10%)`);}}
 function applyAlley(own,team){const shadow=own.map(u=>({...u,atk:1,amp:1,as:1,maxHp:1,hp:1,def:0,alleyRear:0}));alley18(shadow,stage[team].뒷골목);for(let i=0;i<own.length;i++){const u=own[i],v=shadow[i];for(const k of ['atk','amp','as','maxHp'])if(v[k]!==1)track(u,k,v[k]);if(v.def)track(u,'def',1,v.def);u.alleyRear=v.alleyRear;}}
 function applySupport(own){const supports=uniqueFormation(own).filter(u=>u.role==='서포터').length;if(supports){const m=1+roleRules.서포터.team*supports;for(const u of own){track(u,u.main,m);track(u,'as',m);track(u,'maxHp',m)}}}
 function applyBond(own){if(units.some(u=>u.name==='케네스'&&!u.purpleRetired))for(const u of own.filter(u=>u.aff.includes('애증'))){track(u,'amp',1.30);track(u,'as',1.30);track(u,'maxHp',1.20);track(u,'def',1.20)}}
 function applySniper(own,team){const c=stage[team].저격수,points=shared[team].sniperPoints||[];if(c)for(const u of own.filter(u=>u.aff.includes('저격수')))if(points.slice(0,Math.min(2,c)).some(pos=>pos.x===u.initialX&&pos.y===u.initialY)){u.sniperPointActive=true;u.formationSniper=Math.min(1-(u.penPct||0),c>=2?.20:.15);u.penPct=(u.penPct||0)+u.formationSniper}}
 function lockSynergies(){for(const team of ['A','B']){const own=formation[team]=units.filter(u=>u.team===team&&u.role!=='소환수');setStage(team);applyHy(own,team);applyAlley(own,team);shared[team]={swim:0,maid:arena==='estate'?100:0,nextPajama:5,persona:0,personaLastAction:null};const c=stage[team].저격수;
 if(c){const candidates=[0,1].flatMap(x=>[0,1,2].map(y=>({x:team==='A'?x:5-x,y}))),points=[];for(let i=0;i<Math.min(2,c);i++)points.push(candidates.splice(Math.floor(rng()*candidates.length),1)[0]);if(Array.isArray(config.sniperPools?.[team]))points.splice(0,points.length,...boardEffects.sniperPoints(config.sniperPools[team],c,team));shared[team].sniperPoints=points;applySniper(own,team)}
 if(stage[team].사냥꾼){const foes=units.filter(v=>v.team!==team&&v.role!=='소환수');shared[team].hunterMark=foes.length?foes[Math.floor(rng()*foes.length)].id:null}
 applySupport(own);const ny=stage[team].새해;if(ny){const hp=[0,.05,.10,.15][ny],df=[0,10,20,25][ny],hits=[0,10,20,30][ny];for(const u of own){u.maxHp*=1+hp;u.hp*=1+hp;u.def+=df;u.newYear={active:true,hpRatio:hp,defBonus:df,hitsLeft:hits}}}
 if(arena==='estate'&&stage[team].메이드>=2){const startDef=stage[team].메이드>=3?15:5;for(const u of own)u.def+=startDef}applyBond(own);}}
 function reconfigureFormation(team){const old=formationOf(team);for(const u of old)if(!u.dead)undoFormation(u);
 const active=units.filter(u=>u.team===team&&!u.dead&&u.role!=='소환수');const donors=units.filter(u=>u.team===team&&u.purpleMerged&&active.some(v=>v.purpleFusion?.donorIds?.includes(u.id)));formation[team]=[...active,...donors];const own=formation[team];setStage(team);applyHy(own,team);applyAlley(own,team);applySupport(own);applyBond(own);
 const c=stage[team].저격수;if(c&&!shared[team].sniperPoints?.length){const pools=config.sniperPools?.[team];shared[team].sniperPoints=Array.isArray(pools)?boardEffects.sniperPoints(pools,c,team):[0,1].slice(0,Math.min(2,c)).map(x=>({x:team==='A'?x:5-x,y:1}))}applySniper(active,team);
 for(const t of ['A','B']){const s=shared[t];if(stage[t].사냥꾼&&!units.some(u=>!u.dead&&u.id===s.hunterMark))s.hunterMark=units.find(u=>u.team!==t&&!u.dead&&u.role!=='소환수')?.id||null;} }
 const dist=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y)),adjacent=(a,b)=>isAdjacent(a,b,4),enemies=u=>{const all=units.filter(v=>!v.dead&&v.team!==u.team);if(u.tauntedUntil>time){const forced=all.find(v=>v.id===u.tauntTarget);if(forced)return [forced]}return all};
 function target(u,ignoreRange=false){let all=enemies(u);if(u.role!=='소환수'&&u.characterId==='daniel'&&all.length&&!purple?.has(u.team,'P20'))return danielMark(u);if((u.name==='캐시')&&all.length&&!purple?.has(u.team,'P20')){let best=Math.min(...all.map(initialDepth));let es=all.filter(v=>initialDepth(v)===best);es.sort((a,b)=>dist(u,a)-dist(u,b)||b.y-a.y);return es[0]}let es=all.filter(v=>ignoreRange||dist(u,v)<=u.range);if(!es.length)return null;if(purple?.has(u.team,'P20')&&!ignoreRange)return purple.beforeTarget(u,es)[0]||null;es.sort((a,b)=>(a.y===u.y?0:1)-(b.y===u.y?0:1)||dist(u,a)-dist(u,b)||a.hp-b.hp||a.def-b.def||(b.y-a.y));return es[0]}
 function nearestEnemy(u){return enemies(u).sort((a,b)=>dist(u,a)-dist(u,b)||a.hp-b.hp||a.def-b.def||(b.y-a.y))[0]||null}
 const actual=(raw,def)=>raw*100/(100+Math.max(0,def));
 function timedOffenseMultiplier(u){let m=1;if(u.festivalUntil>time)m*=u.festivalTier>=3?1.30:1.15;if(u.bandUntil>time)m*=stage[u.team].군악대>=2?1.20:1.10;return m}
 const exhaustion=()=>Math.min(1,Math.max(0,(time-data.battleRules.exhaustionStart)/(data.battleRules.exhaustionFull-data.battleRules.exhaustionStart)));
 const finalStat=(u,k)=>u[k]*(u.role!=='소환수'&&u.main===k&&purple?.has(u.team,'P01')?data.battleRules.capacityAdaptive:1);
 const adaptiveMultiplier=u=>(u.adaptiveDebuffUntil>time?.5:1)*(1+(u.aff.includes('에레보스')?(stage[u.team]?.에레보스>=3?.20:stage[u.team]?.에레보스>=2?.10:0):0)+(u.aff.includes('여행자')?Math.min(10,u.travelerStacks||0)*.02:0)+(u.aff.includes('페르소나')?Math.min(stage[u.team]?.페르소나>=3?10:5,shared[u.team]?.persona||0)*(stage[u.team]?.페르소나>=2?.03:.02):0));
 const currentAtk=u=>finalStat(u,'atk')*offense18(u,'atk')*(u.main==='atk'&&arena==='cemetery'&&u.arenaDemonUntil>time?1-u.arenaDemonRatio:1)*(owns(u,'레가투스')&&state(u,'레가투스').until>time?1+itemRules.critStacks['레가투스'].ratio*(state(u,'레가투스').count||0):1)*(u.name==='니키'&&u.hot?1+(u.coefficients.hot||0):1)*(u.name==='이안'?(u.skill.ianRevived?1.2:.8):1)*(u.name==='케네스'&&u.skill.kennethBuffUntil>time?1+(u.coefficients.rage||0):1)*(u.skill.charlotteBuffUntil>time?1+(u.skill.charlotteBuffRatio||0):1)*timedOffenseMultiplier(u)*(u.main==='atk'?adaptiveMultiplier(u):1),currentAmp=u=>finalStat(u,'amp')*offense18(u,'amp')*(u.main==='amp'&&arena==='cemetery'&&u.arenaDemonUntil>time?1-u.arenaDemonRatio:1)*(u.name==='니키'&&u.hot?1+(u.coefficients.hot||0):1)*(u.skill.charlotteBuffUntil>time?1+(u.skill.charlotteBuffRatio||0):1)*timedOffenseMultiplier(u)*(u.main==='amp'?adaptiveMultiplier(u):1),adaptive=u=>u.main==='atk'?currentAtk(u):currentAmp(u);
 // State lives on the unit so replay resets and substitute units start independently.
 function contentState(u){
  return u.content18??={next:(u.entryTime||0)+(({shoichi:10,tazia:2,piolo:2,jan:3})[u.characterId]??0),marks:{},tiles:new Map(),spears:[],charge:0,vf:0,hits:0};
 }
 function tier18(u,aff){return u.aff?.includes(aff)?affiliationTier(aff,stage[u.team]?.[aff]||0):0}
 function value18(u,key){return data.starValue(u.characterId,key,u.star)}
 function foes18(u){return units.filter(v=>!v.dead&&v.team!==u.team)}
 function danielMark(u){const s=contentState(u);let mark=foes18(u).find(e=>e.id===s.markId);if(!mark){mark=rear18(u);s.markId=mark?.id}return mark}
 function rear18(u){return foes18(u).sort((a,b)=>(u.team==='A'?b.x-a.x:a.x-b.x)||dist(u,a)-dist(u,b)||a.hp/a.maxHp-b.hp/b.maxHp||a.id.localeCompare(b.id))[0]}
 function hit18(u,t,n,raw,kind='skill',opts={}){return t&&!t.dead?damage(u,t,raw,kind,false,{sourceName:n,...opts}):0}
 function cast18(u,name){return !u.dead&&activateSource(u,name,'skill')}
 function cc18(u,t,duration){applyCC(t,duration,u,'변이:'+time,true)}
 function emmaCast(u){
  const s=contentState(u);
  if(u.dead||time+1e-8<s.next||!foes18(u).length)return;
  s.next=time+5;s.reduced=false;
  if(cast18(u,'Change★'))for(const e of foes18(u)){hit18(u,e,'Change★',currentAmp(u)*value18(u,'change'));if(!e.dead)cc18(u,e,2)}
 }
 function leonCast(u){
  if(!cast18(u,'파도타기'))return;
  const s=contentState(u);s.next=time+data.skillRules.leon.period;
  for(const [dx,dy] of areaOffsets(rangeRules.leonPuddle,true)){
   const x=u.x+dx,y=u.y+dy;if(x>=0&&x<BOARD_W&&y>=0&&y<BOARD_H)s.tiles.set(x+','+y,time+data.skillRules.leon.puddleDuration);
  }
  for(const e of foes18(u).filter(e=>rangeIncludes("leonWave",e,u)))hit18(u,e,'파도타기',currentAmp(u)*value18(u,'wave'));
 }
 function hasPuddle(owner,v){return !owner.dead&&owner.characterId==='leon'&&contentState(owner).tiles.get(v.x+','+v.y)>time}
 function attackSpeed18(u){
  const s=u.content18||{};let m=1;
  if(u.characterId==='luke'&&s.speedEnd>time)m*=1+.05*s.speed;
  if(u.characterId==='echion'&&s.rageEnd>time)m*=1.5;
  if(u.characterId==='william'&&s.buffEnd>time)m*=1+value18(u,'speed');
  if(hasPuddle(u,u))m*=1+value18(u,'puddleSpeed');
  let slow=0;for(const e of units)if(e.team!==u.team&&hasPuddle(e,u))slow=Math.max(slow,value18(e,'puddleSpeed'));
  return m*(1-slow);
 }
 function offense18(u,key){
  const n=tier18(u,'운동선수');let m=n&&key===u.main?1+Math.min(12,Math.floor(time+1e-8))*(n===3?.02:.0125):1;
  if(key==='atk'&&u.characterId==='william'&&u.content18?.buffEnd>time)m*=1+value18(u,'attackBuff');
  return m;
 }
 function damage18(u,t,receivedOnly=false){
  if(u.team===t.team)return 1;
  let m=1;const give=tier18(u,'VF폭주'),take=tier18(t,'VF폭주');
  if(give&&!receivedOnly)m*=time<5?(give===2?.8:.85):(give===2?1.22:1.12);
  if(take)m*=time<5?(take===2?.7:.8):(take===2?1.12:1.08);
  if(!receivedOnly&&tier18(u,'단검')&&initialDepth(t)===0)m*=1.1;
  if(!receivedOnly&&u.alleyRear&&initialDepth(t)<=1)m*=1+u.alleyRear;
  if(t.role!=='소환수'&&t.characterId==='piolo'&&!rangeIncludes('pioloDeflect',t,u))m*=1-value18(t,'deflect');
  if(t.characterId==='eva')m*=1-.003*contentState(t).vf;
  if(t.characterId==='eleven'&&tier18(t,'사관후보생')===3&&contentState(t).ticks>0)m*=.9;
  let ward=0,boost=0;for(const a of units){if(a.dead||a.role==='소환수')continue;
   if(a.team===t.team&&a.characterId==='charlotte')ward=Math.max(ward,value18(a,'ward'));
   if(a.team===u.team&&a.characterId==='emma'&&t.morphEnd>time&&tier18(u,'사관후보생'))boost=tier18(u,'사관후보생')===3?.15:.08;
  }return m*(1-ward)*(receivedOnly?1:1+boost);
 }
 function alley18(own,count){
  if(count<2)return;
  const share=count>=3?.4:.25, unique=new Map();
  for(const u of own.filter(v=>v.aff.includes('뒷골목')))if(!unique.has(u.characterId)||unique.get(u.characterId).star<u.star)unique.set(u.characterId,u);
  const bonuses={atk:0,amp:0,adaptive:0,as:0,rear:0,def:0,hp:0};
  for(const u of unique.values())if(roleActive(u)&&!u.purpleNoRole){
   const rule=roleRules[u.role];for(const [key,v] of Object.entries(rule?.self||{}))bonuses[key]+=v;
   bonuses.rear+=rule?.rearDamage||0;
  }
  for(const u of own.filter(v=>v.aff.includes('뒷골목'))){u.atk*=1+(bonuses.atk+(u.main==='atk'?bonuses.adaptive:0))*share;u.amp*=1+(bonuses.amp+(u.main==='amp'?bonuses.adaptive:0))*share;u.as*=1+bonuses.as*share;u.alleyRear=bonuses.rear*share;u.def+=bonuses.def*share;u.maxHp*=1+bonuses.hp*share;u.hp*=1+bonuses.hp*share}
 }
 function gainVF(u,amount){if(u.role==='소환수'||u.purpleGhost||u.purpleDummy)return;for(const a of friends(u))if(a.characterId==='eva'&&a.role!=='소환수'){const s=contentState(a);if(!s.ticks)s.vf=Math.min(100,s.vf+amount)}}
 function onCast18(u){
  if(u.role==='소환수')return;
  gainVF(u,8);const v=tier18(u,'발렌타인');
  if(v){const s=contentState(u),a=lowest(friends(u).filter(a=>a!==u&&a.role!=='소환수'));
   if(a&&!(s.giftReady>time)){s.giftReady=time+4;const amount=(s.stored||0)+a.maxHp*(v===2?.12:.08);s.stored=0;heal(a,amount,u);if(v===2)heal(u,amount*.5,u)}
  }
  if(u.characterId==='priya')for(const a of friends(u)){
   const shields=a.blueShields??=[];const valid=shields.filter(s=>s.priya&&s.end>time&&s.amount>0);
   const cap=Math.max(value18(u,'shieldCap'),...valid.map(s=>s.cap));
   const amount=Math.min(currentAmp(u)*value18(u,'shield'),a.maxHp*cap-valid.reduce((n,s)=>n+s.amount,0));
   if(amount>0)shields.push({priya:true,cap:value18(u,'shieldCap'),amount,end:time+4});
  }
 }
 function onDamage18(src,t,eff,kind,opt){
  if(src.team===t.team||eff<=0||t.hp<=0||t.role==='소환수')return;
  const v=tier18(t,'발렌타인');if(v){const s=contentState(t);s.stored=Math.min(t.maxHp*(v===2?.3:.2),(s.stored||0)+eff*(v===2?.45:.3))}
  if(t.characterId==='emma'&&t.hp<=t.maxHp*.4&&!t.skill.magicUsed){t.skill.magicUsed=true;for(const e of foes18(t))cc18(t,e,1)}
  if(t.characterId==='eleven'&&t.hp<=t.maxHp*.5){const s=contentState(t);if(!s.started){s.started=true;if(cast18(t,'다 덤벼보라구!')){s.ticks=7;s.next=time+1}}}
  if(t.characterId==='priya'&&!opt.itemDamage&&!opt.skipHooks&&(kind==='basic'||kind==='skill')){
   const s=contentState(t),key=kind==='basic'?'b'+(src.actionSerial18||src.basicCount):'s'+(src.castSerial18||0);if(s.lastIncoming?.[src.id]!==key){(s.lastIncoming??={})[src.id]=key;s.hits++}
  }
 }
 function lukeSpeed(u,n){const s=contentState(u);s.speed=Math.min(8,(s.speedEnd>time?s.speed:0)+n);s.speedEnd=time+5}
 function death18(src,t,opt){
  if(t.role==='소환수')return;
  if(src.characterId==='luke'&&!src.dead){const s=contentState(src),tier=tier18(src,'사관후보생');heal(src,(src.maxHp-src.hp)*value18(src,'killHeal'),src);
   if(tier)for(const e of foes18(src))s.marks[e.id]=Math.min(3,(s.marks[e.id]||0)+(tier===3?2:1));if(tier===3)lukeSpeed(src,2);
  }
  if(src.characterId==='william'){const s=contentState(src);if(s.buffEnd>time)s.buffEnd=Math.min(s.buffStart+9,s.buffEnd+2)}
  for(const a of units.filter(a=>a.characterId==='emma'&&a.role!=='소환수'&&!a.dead)){
   const s=contentState(a);if(a.team===src.team&&tier18(src,'사관후보생')===3&&t.morphEnd>time&&!opt.itemDamage&&!opt.noDelay&&!s.reduced){s.next-=1;s.reduced=true}
   if(a===src||a.team===t.team)emmaCast(a);
  }
 }
 function chooseTile(u){const free=[];for(let x=0;x<BOARD_W;x++)for(let y=0;y<BOARD_H;y++)if(!units.some(v=>!v.dead&&v.x===x&&v.y===y)&&!contentState(u).tiles.has(x+','+y))free.push(x+','+y);return free.length?free[Math.floor(rng()*free.length)]:null}
 function placeTile(s,key,limit){if(!key)return;s.tiles.delete(key);if(s.tiles.size>=limit)s.tiles.delete(s.tiles.keys().next().value);s.tiles.set(key,time+10)}
 function bloom(u,t){const s=contentState(u);if(!t||s.next>time||s.charge<2&&s.hits<10)return;
  s.next=time+1;s.charge=s.hits=0;if(!cast18(u,'개화의 선율'))return;const key=t.x+','+t.y;
  hit18(u,t,'개화의 선율',currentAmp(u)*value18(u,'bloom'));
  if(s.tiles.get(key)>time){s.tiles.delete(key);for(const e of foes18(u).filter(e=>rangeIncludes("priyaBloom",e,t)||e.x===t.x&&e.y===t.y))hit18(u,e,'개화의 선율',currentAmp(u)*value18(u,'burst'));for(const a of friends(u))heal(a,currentAmp(u)*value18(u,'bloomHeal'),u)}else placeTile(s,key,4);
 }
 function basic18(u,t){
  if(u.dead)return;gainVF(u,4);if(!byId[u.characterId]?.skin)return;
  const s=contentState(u),amp=currentAmp(u),atk=currentAtk(u);
  const extra=(name,raw)=>hit18(u,t,name,raw,'passive',{skipHooks:true});
  const near=nearestEnemy(u);
  switch(u.characterId){
   case 'shoichi':s.next=Math.max((s.last??-2)+2,s.next-3);break;
   case 'daniel':if(u.basicCount%3===0&&near&&cast18(u,'그림자 가위')){
    const mark=danielMark(u),column=foes18(u).filter(e=>e.x===near.x);let dealt=0;
    for(const e of column){const d=hit18(u,e,'그림자 가위',atk*value18(u,'scissors'));if(e===near)dealt=d}
    if(mark&&!column.includes(mark))damage(u,mark,dealt*value18(u,'share'),'passive',false,{ignoreDefense:true,receivedOnly:true,skipHooks:true,sourceName:'영감'});
   }break;
   case 'tazia':extra('아르띠지아나토',amp*value18(u,'basicExtra'));placeTile(s,chooseTile(u),8);break;
   case 'emma':if(time+1e-8>=(s.empoweredAt??2)){s.empoweredAt=time+2;extra('CheerUP♥',amp*value18(u,'cheer'));u.blueShields=(u.blueShields||[]).filter(x=>!x.emma);u.blueShields.push({emma:true,amount:amp*value18(u,'cheerShield'),end:time+3})}
    if(t.morphEnd>time)heal(u,extra('CheerUP♥',t.maxHp*value18(u,'morphHealDamage')),u);break;
   case 'eleven':heal(lowest(friends(u)),u.maxHp*value18(u,'basicHpHeal')+amp*value18(u,'basicAmpHeal'),u);break;
   case 'luke':{const old=s.marks[t.id]||0;if(old&&!t.dead&&cast18(u,'애프터 서비스'))hit18(u,t,'애프터 서비스',old*atk*value18(u,'markDamage'));if(!t.dead){s.marks[t.id]=Math.min(3,old+1);if(t.hp<t.maxHp*.05)executeTarget(u,t,'애프터 서비스','skill')}lukeSpeed(u,1);break}
   case 'jan':extra('열혈의 의지',amp*value18(u,'basicExtra'));s.charge=Math.min(5,s.charge+1);if(s.follow>0){s.follow--;extra('중첩 보존',amp*.15)}break;
   case 'echion':{const raging=s.rageEnd>time;if(++s.charge<(raging?1:2))break;s.charge=0;const back=rear18(u);if(!back||!cast18(u,'독사의 칼날'))break;
    for(const e of foes18(u).filter(e=>e.y===back.y))hit18(u,e,'독사의 칼날',atk*value18(u,'blade')+(e===back?e.maxHp*value18(u,'bladeHp'):0));
    if(!(s.recoverEnd>time)&&(s.vf+=50)>=100){s.vf=0;s.rageEnd=time+2;s.recoverEnd=time+5}break}
   case 'karla':{extra('작살 장전',amp*value18(u,'basicExtra'));const pool=foes18(u);s.spears=s.spears.filter(id=>pool.some(e=>e.id===id));if(pool.length)s.spears.push(pool[Math.floor(rng()*pool.length)].id);if(s.spears.length===3){const rows=s.spears.splice(0).map(id=>pool.find(e=>e.id===id).y);if(cast18(u,'회수'))for(const y of rows)for(const e of foes18(u).filter(e=>e.y===y))hit18(u,e,'회수',amp*value18(u,'retrieve'))}break}
   case 'william':if(s.buffEnd>time)extra('쉐도우 볼',atk*value18(u,'extra'));else if(++s.charge>=3){s.charge=0;if(cast18(u,'쉐도우 볼')){s.buffStart=time;s.buffEnd=time+5}}break;
   case 'leon':if(hasPuddle(u,u))extra('인간 어뢰',amp*value18(u,'torpedo'));break;
   case 'fiora':if(near&&cast18(u,'팡뜨'))for(const e of foes18(u).filter(e=>e.y===near.y)){
    if(hit18(u,e,'팡뜨',amp*value18(u,'lunge'))>0){const marks=s.marks[e.id]||0;s.marks[e.id]=marks===4?0:marks+1;if(marks===4)hit18(u,e,'뚜셰',amp*value18(u,'touch'),'passive',{skipHooks:true})}
   }break;
   case 'priya':s.charge++;bloom(u,near);break;
  }
 }
 function periodic18(u){
  if(!byId[u.characterId]?.skin)return;const s=contentState(u),amp=currentAmp(u);
  for(const [key,end] of s.tiles)if(end<=time)s.tiles.delete(key);
  const t=nearestEnemy(u);if(!t)return;
  if(u.characterId==='eva'){
   if(s.vf>=100&&!s.ticks&&u.ccUntil<=time){s.vf=0;s.ticks=12;s.row=t.y;s.next=time+2/12;if(!cast18(u,'VF 방출'))s.ticks=0}
   while(s.ticks>0&&time+1e-8>=s.next){s.next+=2/12;s.ticks--;for(const e of foes18(u).filter(e=>e.y===s.row))hit18(u,e,'VF 방출',amp*value18(u,'release'))}
   return;
  }
  if(u.characterId==='eleven'&&s.ticks>0&&time+1e-8>=s.next){
   s.next+=1;const done=heal(u,u.maxHp*value18(u,'selfHpHeal')+amp*value18(u,'selfAmpHeal'),u);
   const tier=tier18(u,'사관후보생'),a=lowest(friends(u).filter(a=>a!==u));if(tier&&a)heal(a,done*(tier===3?.5:.25),u);
   for(const e of foes18(u).filter(e=>rangeIncludes('elevenTaunt',e,u)))hit18(u,e,'다 덤벼보라구!',u.maxHp*value18(u,'areaHp')+amp*value18(u,'areaAmp'));s.ticks--;return;
  }
  if(u.ccUntil>time||time+1e-8<s.next)return;
  switch(u.characterId){
   case 'leon':leonCast(u);break;
   case 'shoichi':{s.last=time;s.next=time+10;const e=rear18(u),y=e.y;hit18(u,e,'부당거래',amp*value18(u,'deal'),'passive');if(cast18(u,'비약'))for(const other of foes18(u).filter(x=>x.y===y))hit18(u,other,'비약',amp*value18(u,'leap'));break}
   case 'jan':{s.next=time+3;const enhanced=s.charge>=5;if(!cast18(u,'니 스트라이크'))break;hit18(u,t,'니 스트라이크',amp*(enhanced?value18(u,'enhanced'):value18(u,'strike')));if(enhanced){applyCC(t,1.5);const tier=tier18(u,'사관후보생');s.charge=tier? tier-1:0;if(tier===3)s.follow=2}else s.charge++;break}
   case 'piolo':s.next=time+2;if(cast18(u,'쌍절난격'))for(const e of foes18(u).filter(e=>e.x===t.x))hit18(u,e,'쌍절난격',amp*value18(u,'strike'));break;
   case 'tazia':{s.next=time+2;if(!cast18(u,'스틸레토'))break;let count=0;for(const [dx,dy] of areaOffsets(rangeRules.taziaShards))if(s.tiles.delete((t.x+dx)+','+(t.y+dy)))count++;
    hit18(u,t,'스틸레토',amp*value18(u,'stiletto'));if(count)hit18(u,t,'스틸레토',count*amp*value18(u,'shard'));if(count>=3&&!t.dead)applyCC(t,2);break}
   case 'priya':bloom(u,t);break;
  }
 }

 function currentAs(u,t){let a=u.as*attackSpeed18(u);if(t?.blueFocusUntil>time&&t.blueFocusTeam===u.team)a*=1.15;if(arena==='hotel'&&u.aff.includes('바니걸'))a*=1.15;if(arena==='church'&&u.arenaChurchUntil>time)a*=1.15;if(u.name==='니키'&&u.hot)a*=1+(u.coefficients.hot||0);if(u.name==='리오'&&t)a*=1+(u.coefficients.kaeyumiMax||0)*(QA.rioDistance[dist(u,t)]||0);if(u.name==='다이린'&&u.skill.drunkUntil>time)a*=2;if(u.name==='이안'&&u.skill.ianRevived)a*=1+(u.coefficients.reviveAs||0);if(u.name==='데비&마를렌'&&u.skill.mode==='marlene')a*=1+QA.debiModeAs;if(u.name==='라우라'&&u.skill.thief)a*=2;if(u.name==='아야'&&u.skill.ayaFixedLeft>0)a*=2;if(u.name==='나딘')a*=1+Math.min(15,u.skill.wild)*(u.coefficients.wild||0);if(u.name==='케네스'&&u.skill.kennethBuffUntil>time)a*=1+(u.coefficients.rage||0);if(u.skill.slowUntil>time)a*=1-QA.berniceSlow;if(u.blueSlowUntil>time)a*=.75;if(owns(u,'블레이드 부츠')&&state(u,'블레이드 부츠').until>time)a*=1+itemRules.bladeBoots.ratio;for(const n of ['팬텀 자켓','길리 슈트','살라딘의 화살통'])if(owns(u,n)&&state(u,n).until>time)a*=1+itemRules.attackStacks.ratio*(state(u,n).count||0);if(owns(u,'레가투스')&&state(u,'레가투스').until>time)a*=1+itemRules.critStacks['레가투스'].ratio*(state(u,'레가투스').count||0);if(u.bandUntil>time)a*=stage[u.team].군악대>=2?1.20:1.10;if(u.aff.includes('리로드')&&u.reloadRapid>0)a*=stage[u.team].리로드>=2?1.45:1.30;return Math.min(4,a*(gray?.asMultiplier(u)||1))}
 function applyCC(u,dur,source=null,action=null,morph=false){if(u.name==='요한'||u.characterId==='eva'&&u.content18?.ticks)return false;source??=ccContext?.source;action??=ccContext?.action;if(u.aff.includes('프리즌')&&stage[u.team].프리즌>=2)dur*=.5;dur=purple?.beforeCC(u,dur)??dur;if(morph&&dur>0)u.morphEnd=Math.max(u.morphEnd||0,time+dur);const changed=time+dur>u.ccUntil+1e-8;u.ccUntil=Math.max(u.ccUntil,time+dur);if(changed&&source&&action)gainPersona(source,action);if(u.channel){log(`${u.name} 정신 집중 <b>중단</b>`);if(u.name==='리오')u.nextShot=time+data.skillRules.rio.interrupt;u.channel=null}return changed}
 function triggerPeacemaker(u,endangered=u){if(u.name!=='하트'||u.skill.hartUsed||u.dead||endangered.dead||endangered.team!==u.team||endangered.hp>0)return false;u.skill.hartUsed=true;if(!activateSource(u,'Peacemaker','skill'))return false;endangered.hp=1;for(const x of units.filter(x=>!x.dead&&x.role!=='소환수'))x.skill.immortalUntil=Math.max(x.skill.immortalUntil||0,time+3);u.skill.peaceHealAt=time+2.8;log(`${u.name} <b>Peacemaker</b> · ${endangered.name} 치명상 방지 · 양 팀 불사 3초`);return true}
 function lifePair(chloe){if(!chloe?.skill?.nina)return null;let nina=units.find(x=>x.id===chloe.skill.nina&&!x.dead);return nina?{chloe,nina}:null}
 function pairFor(u){if(u.name==='클로에')return lifePair(u);if(u.role==='소환수'&&u.ownerId){let chloe=units.find(x=>x.id===u.ownerId&&!x.dead);return chloe?lifePair(chloe):null}return null}
 function activateLifeShare(pair){if(!pair||pair.chloe.skill.lifeShareMode)return false;let cLow=pair.chloe.hp<=pair.chloe.maxHp*.05,nLow=pair.nina.hp<=pair.nina.maxHp*.05;if(!cLow&&!nLow)return false;let protectedUnit=cLow?pair.chloe:pair.nina;pair.chloe.skill.lifeShareMode=cLow?'chloe':'nina';if(!activateSource(protectedUnit,'생명 공유','skill')){pair.chloe.skill.lifeShareMode='censored';return false}protectedUnit.skill.immortalUntil=Infinity;log(`${protectedUnit.name} <b>생명 공유</b> 발동`);return true}
 function clearLifeShare(pair){if(!pair)return;pair.chloe.skill.lifeShareMode=null;pair.chloe.skill.immortalUntil=0;pair.nina.skill.immortalUntil=0}
 function linkedProtectedFor(lifeline){let pair=pairFor(lifeline);if(!pair)return null;let mode=pair.chloe.skill.lifeShareMode;if(mode==='chloe'&&lifeline===pair.nina)return pair.chloe;if(mode==='nina'&&lifeline===pair.chloe)return pair.nina;return null}
 function killLinkedProtected(lifeline){let chloe=lifeline.name==='클로에'?lifeline:(lifeline.ownerId?units.find(x=>x.id===lifeline.ownerId):null);if(!chloe)return;let nina=lifeline.role==='소환수'?lifeline:units.find(x=>x.id===chloe.skill.nina);if(!nina)return;let mode=chloe.skill.lifeShareMode,protectedUnit=mode==='chloe'&&lifeline===nina?chloe:mode==='nina'&&lifeline===chloe?nina:null;if(!protectedUnit)return;protectedUnit.skill.immortalUntil=0;protectedUnit.hp=0;protectedUnit.dead=true;log(`${lifeline.name} 사망 → <b>${protectedUnit.name} 생명 공유 종료·사망</b>`);clearLifeShare({chloe,nina})}
 function endNinaLink(nina){let pair=pairFor(nina);if(pair)clearLifeShare(pair);if(nina?.ownerId){let owner=units.find(x=>x.id===nina.ownerId);if(owner&&owner.skill.nina===nina.id)owner.skill.nina=null}}
 function despawnOwnedNina(chloe){if(!chloe?.skill?.nina)return;let nina=units.find(x=>x.id===chloe.skill.nina&&!x.dead);if(nina){nina.skill.immortalUntil=0;nina.hp=0;nina.dead=true;log(`${chloe.name} 사망 → <b>니나 소멸</b>`)}chloe.skill.nina=null;chloe.skill.lifeShareMode=null}

 // M3: each unique completed item has one independent effect state, even if equipped twice.
 const owns=(u,n)=>Boolean(u?.itemEffects?.[n]);
 const state=(u,n)=>u.itemEffects[n];
 function stack(u,n,max,dur=5){let st=state(u,n);st.count=Math.min(max,(st.until>time?st.count:0)+1);st.until=time+dur;return st.count}
 function adjustedDefense(src,dst){let d=Math.max(0,dst.def-(src.penFlat||0));if(dst.alexDefenseUntil>time)d*=1-(dst.alexDefenseRatio||0);if(arena==='alley'&&dst.sleepUntil>time)d*=.80;if(dst.purple?.infected?.active)d*=.90;d*=1-Math.min(1,Math.max(0,src.penPct||0));
  if(owns(src,'용의 비늘'))d*=1-itemRules.dragon.ratio;if(owns(src,'아이언 메이든'))d*=1-itemRules.iron.ratio;
  // Distinct reduction sources multiply after penetration (M3-04/05).
  for(const aura of units)if(!aura.dead&&aura.team!==dst.team&&owns(aura,'유령 신부의 드레스')&&rangeIncludes('brideAura',aura,dst))d*=1-itemRules.brideAura.ratio;
  for(const attacker of units)if(!attacker.dead&&attacker.team!==dst.team&&owns(attacker,'슈팅스타의 자켓')){const deb=state(attacker,'슈팅스타의 자켓').targets?.[dst.id];if(deb&&deb.until>time)d*=1-itemRules.shootingStar.ratio*deb.count}
  return Math.max(0,d);
 }
 function periodicItems(u){if(!u.itemEffects)return;
  for(const [name,rule] of [['스펙터','specter'],['레버넌트','revenant']])if(owns(u,name)){let st=state(u,name);if(time+1e-9>=st.next){st.next+=itemRules[rule].interval;for(const t of enemies(u).filter(v=>rangeIncludes(rule,u,v)))damage(u,t,(itemRules[rule].stat==='atk'?currentAtk(u):currentAmp(u))*itemRules[rule].ratio,'passive',false,{sourceName:name,itemDamage:true,skipHooks:true})}}
  if(owns(u,'아오자이')){let st=state(u,'아오자이');if(st.delayed.length){let keep=[];for(const d of st.delayed){const amount=d.remaining/Math.max(1,Math.ceil((d.end-time)/DT));const actualAmount=Math.min(d.remaining,amount);d.remaining-=actualAmount;if(actualAmount>1e-8&&!u.dead)damage(units.find(v=>v.id===d.srcId)||u,u,actualAmount,'passive',true,{sourceName:'아오자이 지연 피해',skipHooks:true,noDelay:true,finalDelayed:true,arenaFollowup:true});if(d.remaining>1e-6&&time<d.end&&!u.dead)keep.push(d)}st.delayed=keep}}
  for(const [name,{key,ratio:inc}] of Object.entries(itemRules.attackStacks.bonuses))if(owns(u,name)){let st=state(u,name);if(st.count&&st.until<=time){if(st.bonusApplied){if(key==='hp'){const r=u.maxHp;u.maxHp/=1+inc;u.hp=Math.min(u.maxHp,u.hp*u.maxHp/r)}else if(key==='def')u.def/=1+inc;else u[u.main]/=1+inc}st.count=0;st.bonusApplied=false}}
  for(const n of ['천룡잠','화령장','레가투스'])if(owns(u,n)&&state(u,n).until<=time)state(u,n).count=0;
 }
 function onBasicItemHit(u,t,crit){if(!u.itemEffects||t.dead)return;
  for(const n of ['팬텀 자켓','길리 슈트','살라딘의 화살통'])if(owns(u,n)){let st=state(u,n);const rule=itemRules.attackStacks;stack(u,n,rule.max,rule.duration);if(st.count===rule.max&&!st.bonusApplied){st.bonusApplied=true;const {key,ratio}=rule.bonuses[n];if(key==='hp'){u.maxHp*=1+ratio;u.hp*=1+ratio}else if(key==='def')u.def*=1+ratio;else u[u.main]*=1+ratio}}
  if(owns(u,'미스릴 퀴버')){const st=state(u,'미스릴 퀴버');if(++st.count%itemRules.quiver.attacks===0){u.blueShields??=[];u.blueShields=u.blueShields.filter(s=>!s.quiver);u.blueShields.push({quiver:true,amount:u.maxHp*itemRules.quiver.ratio,end:time+itemRules.quiver.duration})}}
  if(owns(u,'레이더')){const st=state(u,'레이더');if(++st.count%itemRules.radar.attacks===0){const dealt=damage(u,t,currentAtk(u)*(itemRules.radar.ratio+(u.masteryLevel||1)*itemRules.radar.perLevel),'passive',false,{sourceName:'레이더',itemDamage:true,skipHooks:true});heal(u,dealt,u)}}
  if(owns(u,'슈팅스타의 자켓')){let st=state(u,'슈팅스타의 자켓');st.targets??={};let deb=st.targets[t.id]||{count:0,until:0};deb.count=Math.min(itemRules.shootingStar.max,(deb.until>time?deb.count:0)+1);deb.until=time+itemRules.shootingStar.duration;st.targets[t.id]=deb}
  if(owns(u,'텔루리안 타임피스'))damage(u,t,currentAmp(u)*itemRules.tellurian.ratio,'passive',false,{sourceName:'텔루리안 타임피스',itemDamage:true,skipHooks:true});
  if(owns(u,'블래스터 헬멧')){let st=state(u,'블래스터 헬멧');if(time>=st.readyAt){damage(u,t,currentAtk(u)*itemRules.blaster.ratio,'passive',false,{sourceName:'블래스터 헬멧',itemDamage:true,skipHooks:true});st.readyAt=time+itemRules.blaster.period}}
  if(owns(u,'타이탄 아머')){let st=state(u,'타이탄 아머');if(time>=st.readyAt){const bonus=Math.max(0,u.maxHp-u.originalMaxHp);damage(u,t,bonus*(itemRules.titan.ratio+Math.min(1,u.critChance||0)*itemRules.titan.critRatio),'passive',false,{sourceName:'타이탄 아머',itemDamage:true,skipHooks:true});st.readyAt=time+itemRules.titan.period}}
  if(crit){for(const n of ['천룡잠','화령장','레가투스'])if(owns(u,n))stack(u,n,itemRules.critStacks[n].max,itemRules.critStacks.duration)}
 }
 function onSkillCast(u){if(!owns(u,'요명월'))return;if(u.characterId==='fiora'){if(u.moonReady>time)return;u.moonReady=time+itemRules.moon.fioraInterval}for(const t of enemies(u).filter(v=>rangeIncludes('moon',u,v)))damage(u,t,currentAmp(u)*itemRules.moon.ratio,'passive',false,{sourceName:'요명월',itemDamage:true,skipHooks:true})}
 function finishDeath(src,dst,opt={}){if(dst.dead)return false;dst.hp=0;dst.dead=true;dst.deathEpoch=(dst.deathEpoch||0)+1;if(opt.execute)events.push({time,type:'execute',unitId:dst.id,sourceId:src.id,x:dst.x,y:dst.y,team:dst.team,skill:opt.sourceName});death18(src,dst,opt);gray?.onDeath(src,dst);blueDeath(src,dst);purple?.onDeath(src,dst);killLinkedProtected(dst);if(dst.role==='소환수')endNinaLink(dst);if(dst.name==='클로에')despawnOwnedNina(dst);log(`${src.name} → <b>${dst.name}</b> 처치`);matsuriKill(src);if(owns(src,'프시케의 칼날')&&src.team!==dst.team&&!['야생동물','소환수'].includes(dst.role)&&!dst.psycheRewarded){dst.psycheRewarded=true;src.itemKillCredits=(src.itemKillCredits||0)+itemRules.psyche.credits;}return true}
 function damage(src,dst,raw,kind='basic',fixed=false,opt={}){if(dst.dead)return 0;const deathEpoch=dst.deathEpoch||0;if(kind==='skill'&&!opt.skipHooks&&!opt.itemDamage&&!opt.noDelay&&!/지속|출혈|중독|화상/.test(opt.sourceName||''))events.push({time,type:'skill-target',unitId:src.id,targetId:dst.id,x:src.x,y:src.y,toX:dst.x,toY:dst.y,team:src.team,kind:'skill',skill:opt.sourceName});if(dst.skill?.invulnUntil>time){events.push({time,type:'vfx-block',unitId:dst.id,x:dst.x,y:dst.y,reason:'무적'});return 0;}let r=raw,d=raw,wickelineBonusDamage=0,wickelineBonusRaw=0;if(opt.finalDelayed&&purple?.isInvulnerable(dst))return 0;if(!opt.finalDelayed){r=raw*damage18(src,dst,opt.receivedOnly);if(overtime&&time>data.battleRules.exhaustionStart&&!fixed&&!opt.noDelay&&!opt.receivedOnly){const f=exhaustion();r*=1+(data.battleRules.exhaustionDamage-1)*f*f;}
 if(!opt.skipHooks&&src.blueBondAttack&&(kind==='basic'||kind==='skill')){src.blueBondAttack=false;r+=adaptive(src)*.60}if(!opt.skipHooks&&hasBlue(src.team,11)&&src.name==='가넷'&&dst.name==='케네스'&&dst.team!==src.team)r*=1.20;
 if(!opt.skipHooks&&hasBlue(src.team,25)&&src.blueDuel===dst.id&&kind==='skill')r*=1.20;
 if(!opt.skipHooks&&hasBlue(src.team,30)&&src.role==='암살자'&&src.blueContract===dst.id&&!src.blueContractFirst&&(kind==='basic'||kind==='skill'))r*=1.35;
 if(dst.blueSealUntil>time&&dst.blueSealTeam===src.team)r*=1.10;
 if(!opt.skipHooks&&hasBlue(src.team,20)&&src.name==='헤이즈'&&kind==='skill'&&!opt.merchantBonus){const others=units.filter(v=>v.team===src.team&&v!==src&&v.role!=='소환수'&&!v.purpleMerged);const count=others.reduce((n,u)=>n+(u.equipment||[]).filter(z=>!itemDB?.all[z]?.basic).length,0);r*=1+Math.min(4,count)*.10}
 r=purple?.modify(src,dst,r,kind,opt)??r;r=gray?.modifyDamage(src,dst,r,kind,opt)??r;if(r<=0)return 0;if(src?.aff?.includes('사냥꾼')&&dst.id===shared[src.team]?.hunterMark)r*=stage[src.team].사냥꾼>=2?1.16:1.10;
 if(dst?.aff?.includes('사냥꾼')&&src.id===shared[dst.team]?.hunterMark)r*=stage[dst.team].사냥꾼>=2?.88:.92;
 if(dst?.aff?.includes('검사')&&stage[dst.team].검사>=2&&dst.bladeStacks>0)r*=1-Math.min(.08,dst.bladeStacks*(stage[dst.team].검사>=3?.02:.015));
 if(src?.aff?.includes('무기상인')&&kind==='skill'&&!opt.merchantBonus){let scale=1;for(const n of src.equipment||[])scale+=itemDB?.all[n]?.basic?.08:.25;r*=scale}
 if(config.boss&&dst.role==='보스'&&dst.team==='B')r=Math.min(r,dst.maxHp*.03);if(dst.aff?.includes('페르소나'))r*=1-Math.min(.30,(shared[dst.team]?.persona||0)*(stage[dst.team]?.페르소나>=2?.03:.02));if(kind==='basic'&&dst.name==='가넷')r*=1-(dst.coefficients.basicReduce||0);if(dst.name==='비앙카'&&dst.skill.biancaRestUntil>time)r*=.10;if(dst.name==='다이린'&&dst.skill.drunkUntil>time)r*=.80;if(!fixed&&opt.guardable!==false&&dst.name==='니키'&&(kind==='basic'||kind==='skill')&&rng()<dst.coefficients.guardChance){r*=.20;activateSource(dst,'가드&카운터','passive');let cr=currentAmp(dst)*dst.coefficients.counter;damage(dst,src,cr,'passive',false,{guardable:false,sourceName:'가드&카운터',skipHooks:true});if(src.dead)return 0}if(hasBlue(src.team,15)&&src.aff.includes('페르소나')&&blueState[src.team].personaUntil>time&&initialDepth(dst)<=1&&(kind==='basic'||kind==='skill'))r*=1.25;if(!opt.receivedOnly&&src.role==='암살자'&&initialDepth(dst)<=1&&(kind==='basic'||kind==='skill'||kind==='passive'))r*=1+roleRules.암살자.rearDamage;if(kind==='basic'&&!opt.itemDamage&&rng()<Math.min(1,Math.max(0,(src.critChance||0)+(src.name==='에이든'&&src.skill.aidenOverUntil>time?1:0)))){r*=(src.critDamage||2)+Math.max(0,(src.critChance||0)-1)*.5;opt.critical=true}if(kind==='skill'&&owns(src,'천룡잠')){const st=state(src,'천룡잠');if(st.until>time)r*=1+(st.count||0)*itemRules.critStacks['천룡잠'].ratio}if(owns(dst,'배틀 슈트')){const dd=dist(src,dst);if(dd>=1&&dd<=itemRules.battleSuit.maxDistance)r*=1-dd*itemRules.battleSuit.ratio}if(owns(dst,'화령장')){const st=state(dst,'화령장');if(st.until>time)r*=1-(st.count||0)*itemRules.critStacks['화령장'].ratio}d=fixed||opt.ignoreDefense?r:opt.fixedRatio?actual(r*(1-opt.fixedRatio),adjustedDefense(src,dst))+r*opt.fixedRatio:actual(r,adjustedDefense(src,dst));
  const wickelineProc=src.wickelineDamage>0&&src.role!=='소환수'&&time+1e-7>=src.wickelineReadyAt&&(kind==='basic'||kind==='skill')&&!opt.skipHooks&&!opt.itemDamage&&!opt.noDelay&&r>0;
  wickelineBonusRaw=wickelineProc?src.wickelineDamage:0;
  wickelineBonusDamage=wickelineProc?actual(wickelineBonusRaw,adjustedDefense(src,dst)):0;
  if(wickelineProc){src.wickelineReadyAt=time+6;sourceStats(src,'위클라인 충전','skill').activations++;log(`${src.name} <b>위클라인 충전</b> 다음 직접 공격에 추가 스킬 피해 ${wickelineBonusRaw}`)}
  d+=wickelineBonusDamage;if(dst.role==="탱커"&&!dst.purpleNoRole&&roleActive(dst)&&!fixed&&!opt.noDelay){const fixedPart=opt.ignoreDefense?0:opt.fixedRatio?r*opt.fixedRatio:0;d-=(d-fixedPart)*roleRules.탱커.damageReduction;}if(dst.purpleFusion?.mitigation&&!fixed&&!opt.noDelay){const fixedPart=opt.ignoreDefense?0:opt.fixedRatio?r*opt.fixedRatio:0;d-=(d-fixedPart)*dst.purpleFusion.mitigation}d=blueOnDamageTaken(src,dst,d,kind);d=gray?.beforeTake(src,dst,d,kind,opt)??d;if(owns(dst,'아오자이')&&!opt.noDelay&&d>0){const deferred=d*itemRules.aodai.ratio;d-=deferred;wickelineBonusDamage*=1-itemRules.aodai.ratio;state(dst,'아오자이').delayed.push({srcId:src.id,remaining:deferred,end:time+itemRules.aodai.duration});}}const wickelineTotalPreShield=d;
  const shieldBefore=dst.shieldAbsorbed||0;
  if(dst.blueShields?.length){for(const shield of dst.blueShields){if(shield.end<=time||d<=0)continue;const v=Math.min(shield.amount,d);shield.amount-=v;d-=v;dst.shieldAbsorbed=(dst.shieldAbsorbed||0)+v}}
  if(dst.skill?.shield>0){let absorbed=Math.min(dst.skill.shield,d);dst.skill.shield-=absorbed;dst.shieldAbsorbed=(dst.shieldAbsorbed||0)+absorbed;d-=absorbed}
  if((dst.shieldAbsorbed||0)>shieldBefore)events.push({time,type:'vfx-block',unitId:dst.id,x:dst.x,y:dst.y,reason:'보호막'});
  let pair=pairFor(dst),mode=pair?.chloe.skill.lifeShareMode;if(pair&&(mode==='chloe'||mode==='nina')&&(kind==='basic'||kind==='skill')&&!opt.lifeShareTransfer){let protectedUnit=mode==='chloe'?pair.chloe:pair.nina,lifeline=mode==='chloe'?pair.nina:pair.chloe;if(dst===protectedUnit){let transfer=d*.70;d*=.30;let nEff=Math.min(Math.max(0,lifeline.hp),transfer);lifeline.hp-=transfer;lifeline.damageTaken=(lifeline.damageTaken||0)+nEff;if(nEff>0){src.damage[kind]=(src.damage[kind]||0)+nEff;recordSourceDamage(src,'생명 공유 전달',kind,transfer,nEff,lifeline);}if(nEff>0)events.push({time,type:'vfx-damage',unitId:lifeline.id,sourceId:src.id,x:lifeline.x,y:lifeline.y,amount:nEff,kind:'shared',sourceName:'생명 공유'});if(lifeline.hp<=0){lifeline.hp=0;lifeline.dead=true;killLinkedProtected(lifeline);if(lifeline.role==='소환수')endNinaLink(lifeline);if(lifeline.name==='클로에')despawnOwnedNina(lifeline)}}}

  let eff=Math.min(Math.max(0,purple?.sharedDamageCap(dst)??dst.hp),d);if(purple?.sharedDamageCap(dst)==null)dst.hp-=d;dst.damageTaken=(dst.damageTaken||0)+eff;const wickelineEffective=wickelineBonusDamage>0&&wickelineTotalPreShield>0?eff*wickelineBonusDamage/wickelineTotalPreShield:0;
  src.damage[kind]=(src.damage[kind]||0)+eff-wickelineEffective;
  recordSourceDamage(src,opt.sourceName||({basic:'기본 공격',skill:'스킬',passive:'패시브',synergy:'시너지'}[kind]),kind,r,eff-wickelineEffective,dst);

  if(wickelineEffective>0){src.damage.skill=(src.damage.skill||0)+wickelineEffective;recordSourceDamage(src,'위클라인 충전','skill',wickelineBonusRaw,wickelineEffective,dst)}if(eff>0){events.push({time,type:'vfx-damage',unitId:dst.id,sourceId:src.id,x:dst.x,y:dst.y,amount:eff,kind,critical:!!opt.critical,sourceName:opt.sourceName||kind,delayed:opt.sourceName==='아오자이 지연 피해',dot:/지속|출혈|중독|화상|레버넌트|스펙터/.test(opt.sourceName||'')});}if(eff>0){if(opt.noDelay&&opt.sourceName==='아오자이 지연 피해'){dst.delayedDamageDisplay=(dst.delayedDamageDisplay||0)+eff;const bucket=Math.floor((time+1e-7)/.5);if(dst.delayedDamageBucket!==bucket){if(dst.delayedDamageDisplay>=.5)flash(dst,Math.round(dst.delayedDamageDisplay));dst.delayedDamageDisplay=0;dst.delayedDamageBucket=bucket}}else flash(dst,Math.round(eff))}if(src.team!==dst.team&&!src.dead&&src.purpleFusion?.lifesteal&&eff>0&&!opt.skipHooks&&!opt.purpleBonus&&!opt.itemDamage&&!opt.noDelay&&['basic','skill','passive'].includes(kind))heal(src,eff*src.purpleFusion.lifesteal,src);if(purple?.debitHeart(src,dst,eff)==='depleted')return eff;if(arena==='beach'&&(fixed||opt.fixedRatio>0)&&eff>0&&!opt.arenaFollowup){damage(src,dst,dst.maxHp*.02,'synergy',true,{sourceName:'모래사장',arenaFollowup:true,skipHooks:true,guardable:false,noDelay:true})}if(dst.dead||(dst.deathEpoch||0)!==deathEpoch)return eff;if(eff>0){if(!opt.finalDelayed&&owns(src,'서슬가시 체인'))dst.itemHealingReductionUntil=time+itemRules.chain.duration;if(kind==='basic'&&!opt.itemDamage&&!opt.skipItemHit)onBasicItemHit(src,dst,Boolean(opt.critical));if(kind==='skill'&&owns(src,'블레이드 부츠'))state(src,'블레이드 부츠').until=time+itemRules.bladeBoots.duration;if(opt.itemDamage&&src.itemLifesteal)heal(src,eff*src.itemLifesteal,src)}if(!opt.skipHooks&&eff>0){registerIncomingHit(dst,kind);if((kind==='basic'||kind==='skill')&&dst.name==='알렉스'&&dst.hp>0){dst.skill.alexIncoming++;if(dst.skill.alexIncoming>=8){dst.skill.alexIncoming=0;activateSource(dst,'교란','passive');for(const e of units.filter(x=>!x.dead&&x.team!==dst.team)){e.tauntTarget=dst.id;e.tauntedUntil=time+1;e.adaptiveDebuffUntil=time+1}}}prison(src,dst,kind);wakeSleep(src,dst,kind);demonHunter(src,dst,kind,opt);blueHit(src,dst,eff,kind,opt)}if(dst.dead||(dst.deathEpoch||0)!==deathEpoch)return eff;gray?.afterDamage(src,dst,eff,kind,opt);if(dst.dead||(dst.deathEpoch||0)!==deathEpoch)return eff;if(dst.name==='비앙카'&&!dst.skill.biancaRest&&dst.hp>0&&dst.hp<=dst.maxHp*.5){dst.skill.biancaRest=true;dst.skill.biancaRestUntil=time+3;heal(dst,dst.maxHp*.5,dst);activateSource(dst,'짧은 안식','passive')}


 purple?.afterDamage(src,dst,eff,kind,opt);
if(dst.dead||(dst.deathEpoch||0)!==deathEpoch)return eff;
if(dst.name==='니키'&&!dst.hot&&!dst.skill.hotAttempted&&dst.hp>0&&dst.hp<=dst.maxHp*.5){dst.skill.hotAttempted=true;if(activateSource(dst,'다혈질','skill'))dst.hot=true}pair=pairFor(dst);if(pair&&!pair.chloe.skill.lifeShareMode)activateLifeShare(pair);if(kind==='basic'||kind==='skill')dst.blueHits=(dst.blueHits||0)+1;if(dst.hp>0){onDamage18(src,dst,eff,kind,opt);blueLowHp(dst)}if(dst.hp<=0)resolveLethal(src,dst,opt);return eff}
 // One lethal-resolution path for direct damage, execution and shared life depletion.
 function resolveLethal(src,dst,opt={}){if(dst.dead||dst.hp>0)return false;if(opt.sharedDepletion&&(dst.skill?.invulnUntil>time||purple?.isInvulnerable(dst))){dst.hp=1;return false}const pair=pairFor(dst);if(pair&&!pair.chloe.skill.lifeShareMode)activateLifeShare(pair);if(dst.hp<=0&&hasBlue(dst.team,12)&&dst.blueChorusUntil>time&&!blueState[dst.team].chorusUsed){blueState[dst.team].chorusUsed=true;dst.hp=dst.maxHp*.20;log(`${dst.name} <b>구원의 후렴</b> 생존`);return false}if(dst.hp<=0&&!(dst.skill?.immortalUntil>time)){for(const hart of units.filter(x=>x.name==='하트'&&x.team===dst.team&&!x.dead)){if(triggerPeacemaker(hart,dst))break;}}if(dst.hp<=0){
  if(dst.skill?.immortalUntil>time){dst.hp=1;return false}
  if(dst.name==='제니'&&!dst.skill.revived){dst.skill.revived=true;dst.hp=dst.maxHp*(dst.coefficients.revive||.2);dst.dead=false;dst.skill.invulnUntil=time+1.5;dst.as*=1+(dst.coefficients.reviveAs||0);activateSource(dst,'죽음의 연기','passive');log(`${dst.name} <b>죽음의 연기</b> 부활`);return false}
  if(dst.name==='이안'&&!dst.skill.ianRevived&&!dst.skill.ianReviveAttempted){dst.skill.ianReviveAttempted=true;if(activateSource(dst,'해방','skill')){dst.skill.ianRevived=true;dst.hp=dst.maxHp*(dst.coefficients.revive||.4);dst.dead=false;log(`${dst.name} <b>해방</b> 부활`);return false}}
  return finishDeath(src,dst,opt);
 }return false}
 function executeTarget(src,dst,sourceName,kind='synergy'){if(!src||!dst||dst.dead||dst.role==='보스'||dst.hp<=0||dst.skill?.invulnUntil>time||dst.skill?.immortalUntil>time||purple?.isInvulnerable(dst))return false;const epoch=dst.deathEpoch||0;purple?.detachHeart(dst);const amount=Math.max(0,dst.hp);dst.hp=0;dst.damageTaken=(dst.damageTaken||0)+amount;src.damage[kind]=(src.damage[kind]||0)+amount;recordSourceDamage(src,sourceName,kind,amount,amount,dst);events.push({time,type:'vfx-damage',unitId:dst.id,sourceId:src.id,x:dst.x,y:dst.y,amount,kind,sourceName});resolveLethal(src,dst,{sourceName,execute:true});return (dst.deathEpoch||0)!==epoch}

 const heal=(u,a,source=u)=>{if(u.dead||u.pendingLethal)return 0;if(overtime)a*=1-data.battleRules.exhaustionHealReduction*exhaustion();a=gray?.modifyHeal(u,a,source)??a;let before=u.hp;const amount=a*(u.itemHealingReductionUntil>time?1-itemRules.chain.ratio:1)*(u.blueSealUntil>time?.65:1);let done=purple?.healHeart(u,amount);if(done==null){u.hp=Math.min(u.maxHp,u.hp+amount);done=u.hp-before;}if(done>0){u.healingReceived=(u.healingReceived||0)+done;if(source)source.healingDone=(source.healingDone||0)+done;events.push({time,type:'vfx-heal',unitId:u.id,sourceId:source?.id||u.id,x:u.x,y:u.y,amount:done})}if(done>0&&source?.aff?.includes('헌신')&&stage[source.team]?.헌신>=2){
  const level=stage[source.team].헌신>=3?3:2;
  const amount=done*(level===3?.12:.08)+source.maxHp*(level===3?.001:.0006);
  for(const enemy of units.filter(v=>v.team!==source.team&&!v.dead))damage(source,enemy,amount,'synergy',false,{guardable:false,sourceName:'헌신',skipHooks:true});
 }
 if(done>0)gray?.afterHeal(u,done,source);if(done>0)blueOnHeal(u,done,source);if(done>0&&arena==='church')u.arenaChurchUntil=time+5;if(done>0&&u.aff.includes('군악대')&&stage[u.team].군악대>=1){let tier=stage[u.team].군악대;u.bandUntil=time+(tier>=2?10:5);log(`${u.name} <b>${tier}군악대</b> 버프 갱신`)}return done};
 function initialDepth(u){return u.team==='A'?u.initialX:5-u.initialX}
 function removeNewYear(u){let n=u.newYear;if(!n?.active)return;n.active=false;u.def-=n.defBonus;let old=u.maxHp;u.maxHp/=1+n.hpRatio;u.hp=Math.min(u.maxHp,u.hp*(u.maxHp/old));if(hasBlue(u.team,8)&&!u.dead){let e=enemies(u).sort((a,b)=>dist(a,u)-dist(b,u))[0];if(e)blueRaw(u,e,adaptive(u)*.65,'새해 불꽃놀이')}log(`${u.name} <b>새해</b> 버프 종료`)}
 function registerIncomingHit(dst,kind){if((kind==='basic'||kind==='skill')&&dst.newYear?.active){dst.newYear.hitsLeft--;if(dst.newYear.hitsLeft<=0)removeNewYear(dst)}}
 function prison(src,dst,kind){let tier=stage[src.team].프리즌;if(tier<2||!src.aff.includes('프리즌')||(kind!=='basic'&&kind!=='skill')||dst.ccUntil>time)return;dst.prisonStacks=Math.min(8,dst.prisonStacks+1);if(dst.prisonStacks>=8){dst.prisonStacks=0;applyCC(dst,tier>=3?1.5:1);if(hasBlue(src.team,6)){dst.bluePrisonUntil=time+(tier>=3?1.5:1);dst.bluePrisonStartAt=time;dst.bluePrisonTeam=src.team;for(const p of friends(src).filter(x=>x.aff.includes('프리즌')))p.bluePrisonUsed=false}log(`${dst.name} <b>프리즌</b> 행동 불능`)}}
 function maidBasic(src){let tier=stage[src.team].메이드;if(tier<2||!src.aff.includes('메이드'))return;let sh=shared[src.team],old=sh.maid;sh.maid=Math.min(200,sh.maid+(tier>=3?15:10));let oldDef=tier>=3?Math.min(15,Math.floor(old/20)*3):Math.min(10,Math.floor(old/20)),newDef=tier>=3?Math.min(15,Math.floor(sh.maid/20)*3):Math.min(10,Math.floor(sh.maid/20));if(newDef>oldDef)for(let u of units.filter(x=>x.team===src.team&&!x.dead))u.def+=newDef-oldDef;if(sh.maid>=200){for(let u of units.filter(x=>x.team===src.team&&!x.dead))heal(u,u.maxHp*(tier>=3?.12:.10),src);for(let u of units.filter(x=>x.team===src.team&&!x.dead))u.def-=tier>=3?15:10;if(hasBlue(src.team,10)){const back=enemies(src).sort((a,b)=>initialDepth(a)-initialDepth(b))[0];if(back&&time>=(back.blueSlipUntil||0)){applyCC(back,1,src,`maid:${time}`);back.blueSlipUntil=time+8}}sh.maid=0;log(`<b>${tier}메이드</b> 클리닝 회복`)}}
 function matsuriKill(src){if(src.role==='소환수')return;let tier=stage[src.team].마츠리;if(tier<2)return;let dur=tier>=3?10:5;for(let u of units.filter(x=>x.team===src.team&&!x.dead)){if(u.festivalUntil<=time){let hp=tier>=3?.30:.15;u.maxHp*=1+hp;u.hp*=1+hp}u.festivalTier=tier;u.festivalUntil=time+dur}log(`<b>${tier}마츠리</b> 축제 시작`)}
 function expireFestival(){for(let u of units){if(u.festivalTier&&u.festivalUntil>0&&time>=u.festivalUntil){let hp=u.festivalTier>=3?.30:.15,old=u.maxHp;u.maxHp/=1+hp;u.hp=Math.min(u.maxHp,u.hp*(u.maxHp/old));u.festivalTier=0;u.festivalUntil=0}}}
 function pajamaTick(){for(let team of ['A','B']){let tier=stage[team].파자마,sh=shared[team];if(tier<2||time+1e-9<sh.nextPajama)continue;while(time+1e-9>=sh.nextPajama)sh.nextPajama+=5;let es=units.filter(u=>u.team!==team&&!u.dead);if(!es.length)continue;let t=es[Math.floor(rng()*es.length)],dur=1;t.sleepUntil=time+dur;t.blueDreamUntil=hasBlue(team,2)?time+dur:0;applyCC(t,dur,units.find(u=>u.team===team&&!u.dead),`pajama:${team}:${Math.round(time*1000)}`);log(`<b>${tier}파자마</b> — ${t.name} 수면`)}}
 function wakeSleep(src,dst,kind){if(dst.sleepUntil<=time||(kind!=='basic'&&kind!=='skill'))return;dst.sleepUntil=0;dst.freezeUntil=0;dst.ccUntil=Math.min(dst.ccUntil,time);let tier=stage[src.team].파자마;dst.blueDreamUntil=0;if(tier>=2){let ratio=tier>=3?2:1;damage(src,dst,currentAmp(src)*ratio,'synergy',false,{guardable:false,sourceName:'파자마',skipHooks:true});if(hasBlue(src.team,2)){const other=enemies(src).find(e=>e!==dst&&dist(e,dst)<=1);if(other)blueRaw(src,other,currentAmp(src)*ratio*.50,'달콤한 악몽')}}log(`${dst.name} <b>수면 해제</b>`)}
 function gainPersona(u,action){if(!stage[u.team]?.페르소나)return;const sh=shared[u.team],max=stage[u.team].페르소나>=3?10:5;if(sh.personaLastAction===action)return;sh.personaLastAction=action;sh.persona=Math.min(max,(sh.persona||0)+1);if(hasBlue(u.team,15)&&sh.persona>=max&&!blueState[u.team].personaUntil)blueState[u.team].personaUntil=time+5;log(`${u.team}팀 <b>페르소나 ${sh.persona}/${max}</b>`)}
 function freeze(u,dur,src,action){if(u.dead)return;const applied=applyCC(u,dur,src,action);if(applied){u.sleepUntil=Math.max(u.sleepUntil,time+dur);u.freezeUntil=Math.max(u.freezeUntil,time+dur)}}
 function healingSong(charlotte){if(!charlotte?.aff?.includes('치유의 노래'))return;if(hasBlue(charlotte.team,12)){const ally=lowest(friends(charlotte));if(ally)ally.blueChorusUntil=time+5;}for(let u of units.filter(x=>x.team===charlotte.team&&!x.dead))heal(u,currentAmp(charlotte)*.70,charlotte)}
 function demonHunter(src,dst,kind,opt={}){let tier=stage[src.team].악마사냥꾼;if(tier<2||!src.aff.includes('악마사냥꾼')||(kind!=='basic'&&kind!=='skill'))return;let sourceName=opt.sourceName||(kind==='basic'?'기본 공격':'스킬'),stats=sourceStats(src,sourceName,kind),actionKey=`${kind}|${sourceName}|${stats.activations||('t'+time.toFixed(6))}`;if(src.skill.demonHunterActionKey===actionKey)return;src.skill.demonHunterActionKey=actionKey;activateSource(src,'악마사냥꾼','synergy');if(arena==='cemetery'){dst.arenaDemonUntil=time+5;dst.arenaDemonRatio=.15}damage(src,dst,adaptive(src)*(tier>=3?.30:.15),'synergy',false,{guardable:false,sourceName:'악마사냥꾼',skipHooks:true})}
 function bunny(u,t){let c=stage[u.team].바니걸||0;if(!u.aff.includes('바니걸')||c<2||t.dead)return;let ch=c>=3?.40:.20,ra=c>=3?.75:.50;if(rng()<ch){activateSource(u,'바니걸','synergy');damage(u,t,adaptive(u)*ra,'synergy',false,{guardable:false,sourceName:'바니걸'});if(hasBlue(u.team,3))u.blueJackpot=Math.min(3,(u.blueJackpot||0)+1)}}
 function swimsuit(u){let c=stage[u.team].수영복||0;if(!u.aff.includes('수영복')||c<2)return;shared[u.team].swim++;let need=c>=3?15:20,ra=c>=3?.05:.03;if(shared[u.team].swim>=need){shared[u.team].swim=0;if(hasBlue(u.team,4))for(const e of enemies(u))e.blueSplashUntil=time+4;activateSource(u,'수영복','synergy');for(const e of enemies(u))damage(u,e,e.maxHp*ra,'synergy',true,{guardable:false,sourceName:'수영복'})}}
 function shurinBasic(u,t){let s=u.shurin;if(s.phase==='burst'&&time>=s.burstUntil){s.phase='normal';s.normalAttacks=0;u.skill.shurinCharge=0;s.burstUntil=0}if(s.phase==='normal'){s.normalAttacks=skillCharge(u,'shurinCharge',1,3);if(s.normalAttacks>=3){consumeSkillCharge(u,'shurinCharge',3);s.phase='ready'};return}activateSource(u,'결심응진','passive');let dealt=damage(u,t,currentAtk(u)*u.coefficients.resolve,'passive',false,{guardable:false,sourceName:'결심응진'});heal(u,dealt*.5,u);s.totalResolveUses++;if(s.phase==='burst')return;s.normalAttacks=0;s.resolveUses++;if(s.resolveUses<data.skillRules.shurin.resolveUses){s.phase='normal';return}s.resolveUses=0;s.phase='normal';if(activateSource(u,'만검귀종','skill')){s.phase='burst';s.burstUntil=time+data.skillRules.shurin.duration;s.totalAoeUses++;for(const e of enemies(u).filter(e=>rangeIncludes('shurinAoe',u,e)))damage(u,e,currentAtk(u)*u.coefficients.aoe,'skill',false,{guardable:true,sourceName:'만검귀종'})}}
 function basicHit(u,t,mult=1,opt={}){if(!t||t.dead)return;activateSource(u,'기본 공격','basic');let dealt=damage(u,t,currentAtk(u)*mult*(u.reloadFifth?(stage[u.team].리로드>=2?1.25:1.15):1),'basic',false,{guardable:true,sourceName:'기본 공격'});
 if(u.merchantArmed&&u.aff.includes('무기상인')&&!t.dead){u.merchantArmed=false;const ratio=[.4,.7,1.1][u.star-1]||.4;damage(u,t,currentAmp(u)*ratio,'skill',false,{sourceName:'무기상인',merchantBonus:true,skipHooks:true})}bunny(u,t);swimsuit(u);maidBasic(u);return dealt}
 function basicAttack(u,t){u.actionSerial18=(u.actionSerial18||0)+1;events.push({time,type:'attack',unitId:u.id,targetId:t.id,x:u.x,y:u.y,toX:t.x,toY:t.y,team:u.team,kind:'basic'});if(u.purpleDummy||u.purpleGhost){basicHit(u,t);return;}ccContext={source:u,action:`basic:${u.id}:${Math.round(time*1000)}`};
  if(u.role==='소환수'){u.basicCount++;activateSource(u,'기본 공격','basic');return damage(u,t,currentAtk(u),'basic',false,{guardable:true,sourceName:'기본 공격',skipHooks:true})}
  if(hasBlue(u.team,3)&&u.aff.includes('바니걸')&&u.blueJackpot>=3){const other=enemies(u).find(e=>e!==t&&dist(e,t)<=1);if(other){u.blueJackpot=0;blueRaw(u,other,currentAtk(u)*.45,'잭팟 바니')}}
  // M9-02: each normal basic ATTACK action counts once, including Rozzi double hits.
  const reload=stage[u.team].리로드>0&&u.aff.includes('리로드');
  const wasRapid=reload&&u.reloadRapid>0;
  if(reload&&!wasRapid){u.reloadActions++;u.reloadFifth=u.reloadActions===5}
  let didContentBasic=false;let hits=u.name==='로지'?2:1;
  for(let h=0;h<hits&&!t.dead;h++){
   u.basicCount++;
   let mult=u.name==='버니스'?(u.coefficients.pellet||.7):u.name==='로지'?(u.coefficients.double||.6):1;
   let dealt=basicHit(u,t,mult);if(dealt>0&&!didContentBasic){didContentBasic=true;basic18(u,t)}
   if(u.name==='케네스')heal(u,dealt*(u.coefficients.lifesteal||.1),u);if(u.name==='이안'&&u.skill.ianRevived)heal(u,dealt*(u.coefficients.lifesteal||.2),u);if(u.skill.goldberg>0){let l=units.find(x=>x.team===u.team&&x.name==='레니'&&!x.dead&&dist(x,u)<=2);if(l){u.skill.goldberg--;activateSource(l,'당근! 바주카','passive');damage(l,t,currentAmp(l)*(l.coefficients.goldberg||.5),'passive',false,{guardable:false,sourceName:'당근! 바주카'});heal(u,currentAmp(l)*(l.coefficients.goldberg||.5),l);}}
   if(u.name==='샬럿'&&u.basicCount%3===0){activateSource(u,'치유의 빛','passive');for(const a of units.filter(x=>x.team===u.team&&!x.dead&&dist(u,x)<=2)){heal(a,currentAmp(u)*(u.coefficients.heal||.6),u);a.skill.charlotteBuffUntil=time+QA.charlotteBuffDur;a.skill.charlotteBuffRatio=u.coefficients.buff||.1}healingSong(u)}
   if(u.name==='버니스'){activateSource(u,'산탄','passive');for(const e of enemies(u).filter(e=>e!==t&&e.x===t.x))damage(u,e,currentAtk(u)*(u.coefficients.scatter||.5),'passive',false,{guardable:false,sourceName:'산탄'});skillCharge(u,'berniceCount',1,3)}
   if(u.name==='로지')skillCharge(u,'rozziCount',1,8);
   if(u.name==='멧현우'){if(u.skill.dogReady){u.skill.dogReady=false;if(activateSource(u,'도그파이트','skill')){if(hasBlue(u.team,1)&&u.skill.hyunwooSpirit&&u.blueSpirit){const n=u.blueSpirit;u.blueSpirit=0;blueRaw(u,t,currentAtk(u)*.25*n,'나 하나면 충분해');heal(u,u.maxHp*.03*n,u)}let d=damage(u,t,currentAtk(u)*(u.coefficients.dog||2),'skill',false,{sourceName:'도그파이트'});heal(u,u.maxHp*(u.coefficients.heal||.08),u);u.def+=u.coefficients.bluffDef||20;u.skill.bluffUntil=time+2}}if(skillCharge(u,'dogCharge',1,3)>=3){consumeSkillCharge(u,'dogCharge',3);u.basicCount=0;u.skill.dogReady=true}}
   if(u.name==='꿈델라'&&!t.dead){activateSource(u,'프로모션','passive');damage(u,t,currentAmp(u)*(u.coefficients.promotion||.4),'passive',false,{guardable:false,sourceName:'프로모션'});u.skill.pawns[t.id]=Math.min(3,(u.skill.pawns[t.id]||0)+1)}
   if(u.name==='다이린'){if(u.skill.drunkUntil<=time){u.skill.drunk+=5;if(u.skill.drunk%10===0){activateSource(u,'취기','passive');damage(u,t,currentAtk(u)*(u.coefficients.ten||.5),'passive',false,{guardable:false,sourceName:'취기'})}if(skillCharge(u,'drunkCharge',5,40)>=40){u.skill.drunk=0;consumeSkillCharge(u,'drunkCharge',40);if(activateSource(u,'만취','skill')){u.skill.drunkUntil=time+3;if(!t.dead)damage(u,t,currentAtk(u)*(u.coefficients.entry||1.5),'skill',false,{guardable:false,sourceName:'만취'})}}}else{damage(u,t,currentAtk(u)*(u.coefficients.drunk||1),'skill',false,{guardable:false,sourceName:'만취'})}}
   if(u.name==='유키멍'){if(u.skill.headReady){u.skill.headReady=false;if(activateSource(u,'머리치기!','skill')){damage(u,t,currentAtk(u)*(u.coefficients.head||2),'skill',false,{sourceName:'머리치기!'});applyCC(t,.5)}}if(u.skill.buttons>0){u.skill.buttons--;activateSource(u,'옷매무새 정리','passive');damage(u,t,currentAtk(u)*(u.coefficients.button||.5),'passive',false,{guardable:false,sourceName:'옷매무새 정리'})}if(skillCharge(u,'headCharge',1,5)>=5){consumeSkillCharge(u,'headCharge',5);u.basicCount=0;u.skill.headReady=true}if(u.skill.buttons===0&&!u.skill.buttonChannelUntil)u.skill.buttonChannelUntil=time+.5}
   if(u.name==='유스티나'){if(u.boost&&!t.dead){activateSource(u,'부스트 대쉬','passive');damage(u,t,currentAmp(u)*(u.coefficients.boost||.35),'passive',false,{guardable:false,sourceName:'부스트 대쉬'});u.boost=false}if(skillCharge(u,'bombCharge',1,2)>=2){consumeSkillCharge(u,'bombCharge',2);u.basicCount=0;if(activateSource(u,'섬멸 포격','skill')){for(const e of enemies(u).filter(e=>u.equipment.some(n=>itemDB.bloodInfo?.(n))||e.y===t.y))damage(u,e,currentAmp(u)*(u.coefficients.bomb||.7),'skill',false,{sourceName:'섬멸 포격'});u.boost=true}}}
   if(u.name==='제니'){if(u.skill.personaReady){u.skill.personaReady=false;if(activateSource(u,'페르소나','skill')){damage(u,t,currentAmp(u)*(u.coefficients.persona||1.5),'skill',false,{sourceName:'페르소나'})}}if(skillCharge(u,'personaCharge',1,2)>=2){consumeSkillCharge(u,'personaCharge',2);u.basicCount=0;u.skill.personaReady=true}}
   if(u.name==='슈린')shurinBasic(u,t);
   if(u.name==='마커스'&&t.shock&&!t.dead){t.shock=false;activateSource(u,'전사의 투지','passive');damage(u,t,currentAtk(u)*u.coefficients.shock,'passive',false,{guardable:false,sourceName:'전사의 투지'});applyCC(t,.5)}
   if(u.name==='유민'&&!t.dead){let before=u.wind[t.id]||0;if(before>=2){activateSource(u,'바람 추가 피해','passive');damage(u,t,currentAmp(u)*u.coefficients.windExtra,'passive',false,{guardable:false,sourceName:'바람 추가 피해'})}u.wind[t.id]=Math.min(2,before+1)}
   if(u.name==='데비&마를렌'){skillCharge(u,'modeStacks',1,5);if(u.skill.modeBonusLeft>0){u.skill.modeBonusLeft--;damage(u,t,t.hp*(u.coefficients.currentHp||.03),'passive',true,{guardable:false,sourceName:'블루&레드'})}if(u.skill.modeStacks>=5){consumeSkillCharge(u,'modeStacks',5);if(activateSource(u,'트윈즈 러시','skill')){damage(u,t,currentAtk(u)*(u.coefficients.rush||1.5),'skill',false,{sourceName:'트윈즈 러시'});u.skill.mode=u.skill.mode==='marlene'?'debi':'marlene';u.skill.modeBonusLeft=5}}}
   if(u.name==='케네스'){skillCharge(u,'kennethStacks',1,5);if(u.skill.kennethStacks>=5){consumeSkillCharge(u,'kennethStacks',5);if(activateSource(u,'업화','skill')){activateSource(u,'억압된 분노','passive');u.skill.shield=(u.skill.shield||0)+currentAtk(u)*(u.coefficients.shield||3);u.skill.kennethBuffUntil=time+5}}}
   if(u.name==='이렘'&&!t.dead){let key='bellCharge:'+t.id;let had=skillCharge(u,key,1,2)>=2;if(had){consumeSkillCharge(u,key,2);delete u.skill.bell[t.id];if(activateSource(u,'냥냥 펀치','skill')){damage(u,t,currentAmp(u)*(u.coefficients.punch||3),'skill',false,{sourceName:'냥냥 펀치'});if(u.skill.fish){u.skill.fish=false;u.skill.shield=(u.skill.shield||0)+currentAmp(u)*(u.coefficients.fishShield||2)}}}else u.skill.bell[t.id]=true}
   if(u.name==='라우라'){if(u.skill.thief){u.skill.thief=false;activateSource(u,'괴도','passive');damage(u,t,currentAmp(u)*(u.coefficients.thief||1),'passive',false,{guardable:false,sourceName:'괴도'})}else u.skill.thief=true}
   if(u.name==='캐시'&&!t.dead){skillCharge(u,'cathyBasics',1,2);if(u.skill.cathyBasics>=2&&!t.dead){consumeSkillCharge(u,'cathyBasics',2);u.skill.trauma[t.id]=true;activateSource(u,'외과 전문의','passive')}if(u.skill.trauma[t.id]&&!t.dead){delete u.skill.trauma[t.id];if(activateSource(u,'이머전시OP','skill')){damage(u,t,currentAmp(u)*(u.coefficients.op||1.5)+t.maxHp*(u.coefficients.maxHp||.1),'skill',true,{sourceName:'이머전시OP'});for(const a of units.filter(x=>x.team===u.team&&!x.dead))heal(a,a.maxHp*(u.coefficients.teamHeal||.05),u)}}}
   if(u.name==='아비게일'&&!t.dead){t.def=Math.max(0,t.def*(1-(u.coefficients.shred||.05)));skillCharge(u,'abigailCount',1,3);if(u.skill.abigailCount>=3){consumeSkillCharge(u,'abigailCount',3);if(activateSource(u,'바이너리 스핀','skill')){for(const e of enemies(u))damage(u,e,currentAmp(u)*(u.coefficients.spin||1),'skill',false,{sourceName:'바이너리 스핀'})}}}
   if(u.name==='레니'&&time>=(u.skill.lenyTrapAt??(u.purpleSpellBoost?4.2:6))){u.skill.lenyTrapAt=time+(u.purpleSpellBoost?4.2:6);u.skill.chargeRefund=0;if(activateSource(u,'스프링! 트랩','skill')){damage(u,t,currentAmp(u)*(u.coefficients.trap||1.5),'skill',false,{sourceName:'스프링! 트랩'});applyCC(t,.5)}}
   if(u.name==='하트'){activateSource(u,'Feedback','passive');for(let i=0;i<2&&!t.dead;i++)damage(u,t,currentAtk(u)*(u.coefficients.feedback||.3),'passive',false,{guardable:false,sourceName:'Feedback'})}
   if(u.name==='수아'){activateSource(u,'마음의 양식','passive');damage(u,t,currentAmp(u)*(u.coefficients.mind||.5),'passive',false,{guardable:false,sourceName:'마음의 양식'});heal(u,u.maxHp*(u.coefficients.heal||.02),u)}
   if(u.name==='나딘'&&u.skill.wolfLeft>0){u.skill.wolfLeft--;damage(u,t,currentAtk(u)*(u.coefficients.wolf||1),'skill',false,{guardable:false,sourceName:'늑대 맹습'})}
   if(u.name==='버니스'&&u.skill.berniceCount>=3){consumeSkillCharge(u,'berniceCount',3);if(activateSource(u,'레그샷','skill')){for(const e of enemies(u).filter(e=>e.y===t.y)){damage(u,e,currentAtk(u)*(u.coefficients.leg||1),'skill',false,{sourceName:'레그샷'});e.skill.slowUntil=time+QA.berniceSlowDur}}}
   if(u.name==='로지'&&u.skill.rozziCount>=8){consumeSkillCharge(u,'rozziCount',8);if(activateSource(u,'셈텍스탄 Mk-II','skill')){damage(u,t,t.maxHp*(u.coefficients.semtex||.08),'skill',true,{sourceName:'셈텍스탄 Mk-II'})}}
   if(u.name==='아야'){if(u.skill.ayaFixedLeft>0){u.skill.ayaFixedLeft--;activateSource(u,'고정 사격','passive');damage(u,t,currentAmp(u)*(u.coefficients.fixed||.75),'passive',false,{guardable:false,sourceName:'고정 사격'})}u.skill.ayaBasics=(u.skill.ayaBasics||0)+1;if(u.skill.ayaBasics>=3&&u.skill.ayaFixedLeft===0){u.skill.ayaBasics=0;u.skill.ayaFixedLeft=5}}
   if(u.name==='카티야'){
    if(u.skill.katjaReaper){u.skill.katjaReaper=false;activateSource(u,'잿빛 사신','passive');if(!t.dead)damage(u,t,currentAtk(u)*u.coefficients.reaper,'passive',false,{sourceName:'잿빛 사신'})}
    if(skillCharge(u,'katjaShots',1,2)>=2){consumeSkillCharge(u,'katjaShots',2);const aim=target(u,true)||t;if(aim&&!aim.dead){if(activateSource(u,'조준 사격','skill')){const multiplier=1+.20*Math.max(0,Math.min(2,dist(u,aim)-1));damage(u,aim,currentAtk(u)*u.coefficients.shot*multiplier,'skill',false,{sourceName:'조준 사격'});u.skill.katjaReaper=true}}}
   }
   if(u.name==='에이든')u.skill.aidenNext=Math.max(time,u.skill.aidenNext-1);
   if(u.name==='실비아'&&++u.skill.silviaBasics>=3){u.skill.silviaBasics=0;activateSource(u,'기동전','passive');if(!t.dead){damage(u,t,currentAmp(u)*u.coefficients.maneuver,'passive',false,{sourceName:'기동전'});applyCC(t,.5,u,`silvia:${u.id}:${time}`)}}
   if(u.name==='미르카')skillCharge(u,'mirkaGauge',data.skillRules.mirka.attackGauge,100);
  }

  if(stage[u.team]['피의 나선']>0&&u.aff.includes('피의 나선')){
   u.spiralActions++;
   if(u.spiralActions===3){u.spiralActions=0;const tier=stage[u.team]['피의 나선'];const nearby=enemies(u).filter(v=>dist(u,v)<=1);for(const enemy of nearby){
    const dealt=damage(u,enemy,adaptive(u)*(tier>=2?1:.6),'synergy',false,{guardable:false,sourceName:'피의 나선',skipHooks:true});
    if(hasBlue(u.team,19)){if(nearby.length===1)blueRaw(u,enemy,adaptive(u)*.50,'피의 폭풍');else{enemy.blueBleedUntil=time+2;enemy.blueBleedDps=adaptive(u)*.18;enemy.blueBleedOwner=u.id;enemy.blueBleedNext=time+1}}
    if(dealt>0)heal(u,dealt*(tier>=2?.30:.20),u);
   }}
  }
  if(stage[u.team].검사>=2&&u.aff.includes('검사')){
   if(u.bladeStacks>=4){u.bladeStacks=0;if(!t.dead){const amount=Math.min(120,t.maxHp*(stage[u.team].검사>=3?.045:.03));const dealt=damage(u,t,amount,'skill',false,{guardable:false,sourceName:'검사',skipHooks:true});if(hasBlue(u.team,23)){u.blueBladeDefUntil=time+2;for(const e of enemies(u).filter(e=>e!==t&&dist(e,t)<=1).slice(0,2))blueRaw(u,e,dealt*.70,'일도양단',true)}}}
   else u.bladeStacks++;
  }
  if(reload){
   u.reloadFifth=false;
   if(wasRapid){u.reloadRapid--;if(u.reloadRapid===0)u.reloadActions=0}
   else if(u.reloadActions===5){u.reloadRapid=2;u.nextAttack=time+1/currentAs(u,t)+.4}
  }
  blueBasicAction(u,t);
  }
 function move(u){let t=nearestEnemy(u);if(!t||target(u))return;let dir=u.team==='A'?1:-1,nx=u.x+dir,vacant=(x,y)=>x>=0&&x<BOARD_W&&y>=0&&y<BOARD_H&&!units.some(v=>!v.dead&&v.x===x&&v.y===y);if((t.x-u.x)*dir>0&&vacant(nx,u.y)){u.x=nx;return}let ny=u.y+Math.sign(t.y-u.y);if(ny!==u.y&&vacant(u.x,ny))u.y=ny}
 // Adjust only active-skill timers, never passive, movement or basic attack timers.
 const countSkillUnits=new Set(['멧현우','유키멍','유스티나','제니','슈린','다이린','데비&마를렌','케네스','이렘','캐시','아비게일','레니','버니스','로지','카티야','미르카']);
 function skillCharge(u,key,increment,threshold){const c=u.skill;const extra=c.chargeRefund||0;c.chargeRefund=0;const natural=(c[key]||0)+increment*(u.purpleSpellBoost?1/.7:1)/(u.purpleFusion?.cooldown||1);c[key]=natural+Math.min(Math.max(0,threshold-natural),extra*increment);return c[key]}
 function consumeSkillCharge(u,key,threshold){u.skill[key]=Math.max(0,(u.skill[key]||0)-threshold)}
 function reduceSkillCooldown(u,seconds,continuous=false){if(['piolo','jan','shoichi','leon','tazia'].includes(u.characterId)){const s=contentState(u);s.next=Math.max(time,u.characterId==='shoichi'?(s.last??-2)+2:0,s.next-seconds)}if(!continuous&&countSkillUnits.has(u.name)&&u.name!=='레니'&&!u.skill.dogReady&&!u.skill.headReady&&!u.skill.personaReady&&u.shurin?.phase!=='ready'){u.skill.chargeRefund=Math.min(8,(u.skill.chargeRefund||0)+seconds*currentAs(u,null));}if(!continuous&&u.name==='레니')u.skill.lenyTrapAt=Math.max(time,(u.skill.lenyTrapAt??(u.purpleSpellBoost?4.2:6))-seconds);const reduce=(obj,key)=>{if(Number.isFinite(obj[key])&&obj[key]>time)obj[key]=Math.max(time,obj[key]-seconds)};for(const k of ['nextAdela','hazeNext','aidenNext','elenaDanceNext','silviaNext','alexNext','nextLaura','nextBianca','isolNext','nextSua','nextCharlotte','bossNext'])reduce(u.skill,k);for(const k of ['nextQuake','nextShot'])reduce(u,k)}
 function clearDebuffs(u){u.morphEnd=0;u.ccUntil=time;u.sleepUntil=0;u.freezeUntil=0;u.prisonStacks=0;u.coldStacks=0;u.shock=false;u.tauntedUntil=0;u.tauntTarget=null;u.adaptiveDebuffUntil=0;u.alexDefenseUntil=0;u.alexDefenseRatio=0;for(const k of ['blueSlowUntil','blueBleedUntil','blueSealUntil','bluePrisonUntil','blueDreamUntil','blueFocusUntil','blueSplashUntil','blueCatUntil','blueCartridgeUntil','itemHealingReductionUntil','arenaDemonUntil'])u[k]=0;for(const k of ['slowUntil','bossPoisonUntil'])u.skill[k]=0;if(u.gray){if(u.gray.armorUntil)u.def+=u.gray.armorDebuff||0;for(const k of ['armorUntil','armorDebuff','armorHits','healWeakenUntil','weakBasicUntil'])u.gray[k]=0}if(u.purple?.infected)u.purple.infected.active=false;purple?.clearInfection(u);for(const k of ['infected','unmoved'])if(u.purple?.[k])u.purple[k].until=0;}
 function periodicAndSkills(){
 // L.I.V.E. boss actions: one boss on the right, independent of enemy PvP skill tables.
 if(config.boss){for(const boss of units.filter(u=>u.role==='보스'&&u.team==='B'&&!u.dead)){
   boss.skill.bossNext??=2;
   if(time+1e-9>=boss.skill.bossNext){
    boss.skill.bossNext+=Math.max(2,Number(config.boss.interval)||4);
    const alive=units.filter(u=>u.team==='A'&&!u.dead);if(alive.length){
     const id=config.boss.id;
     if(activateSource(boss,id==='boss_alpha'?'추적 절단':id==='boss_omega'?'충격 파동':'맹독 주입','skill')){
     if(id==='boss_alpha'){const v=alive.sort((a,b)=>a.hp-b.hp)[0];damage(boss,v,boss.atk*1.25,'skill',false,{sourceName:'추적 절단'});}
     else if(id==='boss_omega'){for(const v of alive)damage(boss,v,boss.atk*.68,'skill',false,{sourceName:'충격 파동'});}
     else {for(const v of alive){damage(boss,v,boss.atk*.68,'skill',false,{sourceName:'맹독 주입'});v.skill.bossPoisonUntil=time+2.5;v.skill.bossPoisonSource=boss.id;} }
     log(`<b>${boss.name}</b> · 보스 패턴 발동`);
    }}
   }
  }
  for(const u of units.filter(x=>x.team==='A'&&!x.dead&&x.skill.bossPoisonUntil>time)){
   u.skill.bossPoisonTick??=time+1;
   if(time>=u.skill.bossPoisonTick){u.skill.bossPoisonTick=time+1;const boss=units.find(b=>b.id===u.skill.bossPoisonSource&&!b.dead);if(boss)damage(boss,u,boss.atk*.15,'skill',true,{sourceName:'맹독 지속 피해'});}
  }
 }

  expireFestival();pajamaTick();for(const u of units)if(!u.dead)periodicItems(u);
  let periodicOrder=units.slice();for(let i=periodicOrder.length-1;i>0;i--){let j=Math.floor(rng()*(i+1));[periodicOrder[i],periodicOrder[j]]=[periodicOrder[j],periodicOrder[i]]}for(const u of periodicOrder){if(u.dead||u.role==='소환수'||u.arenaPoliceUntil>time)continue;ccContext={source:u,action:`periodic:${u.id}:${Math.round(time*1000)}`};
   periodic18(u);if(u.dead)continue;
   if(u.name==='헤이즈'&&time+1e-9>=u.skill.hazeNext&&u.ccUntil<=time){u.skill.hazeNext+=data.skillRules.haze.period;const t=target(u,true)||nearestEnemy(u);if(t){const pool=u.skill.hazeWeapons,i=Math.floor(rng()*pool.length),choice=pool.splice(i,1)[0];if(pool.length===0)u.skill.hazeWeapons=[0,1,2];const name=['40mm 유탄','산탄 포화','액셀러레이션 로켓'][choice];if(activateSource(u,name,'skill')){for(const e of enemies(u).filter(e=>choice===0?(e===t||rangeIncludes("hazeGrenade",e,t)):choice===1?e.x===t.x:e.y===t.y)){if(choice===0){const raw=currentAmp(u)*u.coefficients.grenade;damage(u,e,raw,'skill',false,{sourceName:name,fixedRatio:data.skillRules.haze.fixed})}else if(choice===1){damage(u,e,currentAmp(u)*u.coefficients.shotgun,'skill',false,{sourceName:name});applyCC(e,.5)}else damage(u,e,currentAmp(u)*u.coefficients.rocket+e.maxHp*u.coefficients.rocketHp,'skill',false,{sourceName:name})}}}}
   if(u.name==='에이든'){if(u.skill.aidenOverUntil&&u.skill.aidenOverUntil<=time){u.skill.aidenOverUntil=0;u.range=1}if(time+1e-9>=u.skill.aidenNext&&u.ccUntil<=time){u.skill.aidenNext=time+5;const t=target(u,true)||nearestEnemy(u);if(t){if(u.skill.aidenOverUntil>time){if(activateSource(u,'전자포','skill')){damage(u,t,currentAtk(u)*u.coefficients.cannon+t.maxHp*u.coefficients.cannonHp,'skill',false,{sourceName:'전자포'})}}else{if(activateSource(u,'뇌격','skill')){for(const e of enemies(u).filter(e=>e.y===t.y))damage(u,e,currentAtk(u)*u.coefficients.thunder,'skill',false,{sourceName:'뇌격'});if(++u.skill.aidenCharges>=3){u.skill.aidenCharges=0;u.skill.aidenOverUntil=time+3;u.range=3;activateSource(u,'과전하','passive')}}}}}}
   if(u.name==='엘레나'){if(time+1e-9>=u.skill.elenaColdNext){u.skill.elenaColdNext+=1;activateSource(u,'겨울여왕의 영지','passive');const action=`elena-cold:${u.id}:${Math.round(time*100)}`;for(const e of enemies(u)){const v=(u.skill.elenaCold[e.id]||0)+20;u.skill.elenaCold[e.id]=v>=100?v-100:v;e.coldStacks=u.skill.elenaCold[e.id];if(v>=100)freeze(e,.5,u,action)}}if(time+1e-9>=u.skill.elenaDanceNext&&u.ccUntil<=time){u.skill.elenaDanceNext+=7;if(activateSource(u,'죽음의 무도','skill')){const action=`elena-dance:${u.id}:${Math.round(time*100)}`;for(const e of enemies(u)){damage(u,e,currentAmp(u)*u.coefficients.danceAmp+u.maxHp*u.coefficients.danceHp,'skill',false,{sourceName:'죽음의 무도'});freeze(e,1,u,action)}}}}
   if(u.name==='실비아'&&time+1e-9>=u.skill.silviaNext&&u.ccUntil<=time){u.skill.silviaNext+=2;const friends=units.filter(x=>x.team===u.team&&!x.dead).sort((a,b)=>a.hp-b.hp||a.id.localeCompare(b.id));if(friends.length){const row=friends[0].y;if(activateSource(u,'스피드건','skill')){for(const a of friends.filter(a=>hasBlue(u.team,16)&&u.travelerStacks>=10||a.y===row))heal(a,currentAmp(u)*u.coefficients.speedHeal,u);for(const e of enemies(u).filter(e=>e.y===row))damage(u,e,currentAmp(u)*u.coefficients.speedDamage,'skill',false,{sourceName:'스피드건'})}}}
   if(u.name==='알렉스'){if(time+1e-9>=u.skill.alexNext&&u.ccUntil<=time){u.skill.alexNext+=5;if(activateSource(u,'정밀 폭격','skill')){u.bombardUntil=time+3;u.skill.alexBombNext=time;u.skill.alexBombHits=0;for(const e of enemies(u)){e.alexDefenseUntil=time+3;e.alexDefenseRatio=.15}}}if(u.skill.alexBombHits<6&&u.bombardUntil>time-1e-9&&time+1e-9>=u.skill.alexBombNext){u.skill.alexBombNext+=.5;u.skill.alexBombHits++;for(const e of enemies(u))damage(u,e,currentAtk(u)*u.coefficients.bombard,'skill',false,{sourceName:'정밀 폭격'})}}
   if(u.name==='멧현우'&&u.skill.bluffUntil&&time>=u.skill.bluffUntil){u.def-=u.coefficients.bluffDef||20;u.skill.bluffUntil=0}
   if(u.name==='꿈델라'&&time+1e-9>=u.skill.nextAdela){u.skill.nextAdela+=10;if(activateSource(u,'체크메이트','skill')){for(const e of enemies(u)){let p=u.skill.pawns[e.id]||0;damage(u,e,currentAmp(u)*((u.coefficients.check||1.5)+p*(u.coefficients.pawn||.5)),'skill',false,{sourceName:'체크메이트'});u.skill.pawns[e.id]=0}}}
   if(u.name==='유키멍'&&u.skill.buttonChannelUntil&&time>=u.skill.buttonChannelUntil){u.skill.buttons=2;u.skill.buttonChannelUntil=0}
   if(u.name==='유민'){if(!u.yuminCcDone&&time>=(u.entryTime||0)+1){u.yuminCcDone=true;activateSource(u,'풍류운산 행동 불능','passive');for(const e of enemies(u))applyCC(e,.5)}if(time+1e-9>=u.nextWindTick){while(time+1e-9>=u.nextWindTick)u.nextWindTick+=1;if(enemies(u).some(e=>(u.wind[e.id]||0)>0))activateSource(u,'바람 지속 피해','passive');for(const e of enemies(u))if((u.wind[e.id]||0)>0)damage(u,e,currentAmp(u)*u.coefficients.windDot,'passive',false,{guardable:false,sourceName:'바람 지속 피해'})}}
   if(u.name==='마커스'&&time+1e-9>=u.nextQuake&&u.ccUntil<=time){u.nextQuake+=data.skillRules.marcus.period;if(activateSource(u,'지각변동','skill')){for(const e of enemies(u)){damage(u,e,currentAtk(u)*u.coefficients.quake,'skill',false,{sourceName:'지각변동'});if(!e.dead){applyCC(e,QA.marcusCc);e.shock=true}}}}
   if(u.name==='리오'){if(u.channel&&u.channel.type==='shot'&&time+1e-9>=u.channel.ends){let t=nearestEnemy(u);u.channel=null;if(t){if(activateSource(u,'정사필중','skill')){damage(u,t,currentAtk(u)*u.coefficients.shot,'skill',false,{sourceName:'정사필중'});for(const e of enemies(u).filter(e=>e!==t&&rangeIncludes("rioShot",e,t)))damage(u,e,currentAtk(u)*u.coefficients.shot*data.skillRules.rio.splash,'skill',false,{sourceName:'정사필중'})}}}else if(!u.channel&&time+1e-9>=u.nextShot&&u.ccUntil<=time){u.nextShot+=data.skillRules.rio.period;u.channel={type:'shot',ends:time+data.skillRules.rio.channel};log(`${u.name} 정사필중 정신 집중`)}}
   if(u.name==='가넷'&&!u.skill.chainDone){let t=nearestEnemy(u);if(t){u.skill.chainDone=true;if(activateSource(u,'처형식','skill')){applyCC(t,1);t.def*=.90;damage(u,t,t.maxHp*(u.coefficients.chain||.1),'skill',true,{sourceName:'처형식'});if(!t.dead&&t.hp/t.maxHp<=u.coefficients.execute+(hasBlue(u.team,11)&&t.name==='케네스'&&t.team!==u.team?.05:0)){executeTarget(u,t,'처형식','skill')}}}}
   if(u.name==='이렘'){if(!u.skill.nextFish)u.skill.nextFish=(u.entryTime||0)+3;if(time>=u.skill.nextFish){u.skill.nextFish+=3;u.skill.fish=true}}
   if(u.name==='라우라'&&time>=u.skill.nextLaura){u.skill.nextLaura+=8;if(activateSource(u,'황혼의 도둑','skill')){for(const e of enemies(u)){damage(u,e,currentAmp(u)*(u.coefficients.twilight||1.5),'skill',false,{sourceName:'황혼의 도둑'});applyCC(e,QA.lauraCc)}}}
   if(u.name==='비앙카'){if(time>=u.skill.nextBianca){u.skill.nextBianca+=8;let t=target(u,true)||nearestEnemy(u);if(t){if(activateSource(u,'진조의 군림','skill')){damage(u,t,currentAmp(u)*(u.coefficients.dominion||3)+t.maxHp*(u.coefficients.maxHp||.1),'skill',false,{sourceName:'진조의 군림'})}}}}
   if(u.name==='레니'&&time>=u.skill.lenyGoldbergAt){u.skill.lenyGoldbergAt+=3;activateSource(u,'당근! 바주카','passive');for(const a of units.filter(x=>x.team===u.team&&!x.dead))a.skill.goldberg=(a.skill.goldberg||0)+1;u.skill.lenyApplied++;if(u.skill.lenyApplied>=2)u.skill.lenyApplied=0}
   if(u.name==='하트')triggerPeacemaker(u);if(u.name==='하트'&&u.skill.peaceHealAt&&time>=u.skill.peaceHealAt){for(const x of units.filter(x=>!x.dead&&x.role!=='소환수'))heal(x,x.maxHp*(u.coefficients.peacemakerHeal||.1),u);u.skill.peaceHealAt=0}
   if(u.name==='아이솔'&&time>=u.skill.isolNext){u.skill.isolNext+=10;if(activateSource(u,'Mok제 폭탄','skill')){for(const e of enemies(u))damage(u,e,currentAtk(u)*(u.coefficients.bomb||1),'skill',false,{sourceName:'Mok제 폭탄'})}}
   if(u.name==='수아'&&time>=u.skill.nextSua){u.skill.nextSua+=4;let t=target(u,true)||nearestEnemy(u);if(t){if(activateSource(u,'오딧세이','skill')){let total=0;for(const e of enemies(u).filter(e=>e.y===t.y))total+=damage(u,e,currentAmp(u)*(u.coefficients.odyssey||1.5),'skill',false,{sourceName:'오딧세이'});heal(u,total*(u.coefficients.lifesteal||.3),u)}}}
   if(u.name==='요한'&&!u.skill.johannUsed){let a=units.filter(x=>x.team===u.team&&!x.dead&&x!==u&&dist(u,x)<=2&&x.hp<=x.maxHp*.45).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];if(a){u.skill.johannUsed=true;if(activateSource(u,'구원의 성역','skill')){(a.skill.sanctuaries??=[]).push({owner:u.id,def:u.coefficients.sanctuaryDef,next:time+1,ticks:4});const bonus=Math.max(...a.skill.sanctuaries.map(x=>x.def));a.def+=bonus-(a.skill.sanctuaryBonus||0);a.skill.sanctuaryBonus=bonus}}}
   if(u.skill.sanctuaries?.length){for(const effect of u.skill.sanctuaries)if(time+1e-8>=effect.next){const owner=units.find(v=>v.id===effect.owner);if(owner)heal(u,u.maxHp*owner.coefficients.sanctuaryHp+currentAmp(owner)*owner.coefficients.sanctuaryAmp,owner);effect.next++;effect.ticks--}u.skill.sanctuaries=u.skill.sanctuaries.filter(x=>x.ticks>0);const def=Math.max(0,...u.skill.sanctuaries.map(x=>x.def));u.def+=def-u.skill.sanctuaryBonus;u.skill.sanctuaryBonus=def}
   if(u.name==='나딘'){let whole=Math.floor(time);if(whole>(u.skill.wildTime||0)){u.skill.wildTime=whole;u.skill.wild=Math.min(15,u.skill.wild+3)}if(u.skill.wild>=9&&!u.skill.wolfTriggered){u.skill.wolfTriggered=true;if(activateSource(u,'늑대 맹습','skill'))u.skill.wolfLeft=3}}
   if(u.name==='아야'&&!u.skill.ayaFearUsed&&enemies(u).some(e=>rangeIncludes("ayaFear",u,e))){u.skill.ayaFearUsed=true;if(activateSource(u,'공포탄','skill')){for(const e of enemies(u)){damage(u,e,currentAmp(u)*(u.coefficients.fear||2),'skill',false,{sourceName:'공포탄'});applyCC(e,QA.ayaCc)}}}
   if(u.name==='미르카'){let loss=Math.max(0,(u.skill.lastHp-u.hp)/u.maxHp);if(loss>0)u.skill.mirkaGauge=Math.min(100,u.skill.mirkaGauge+loss*100*data.skillRules.mirka.lossGauge*(u.purpleSpellBoost?1/.7:1));u.skill.lastHp=u.hp;if(u.skill.mirkaGauge>=100){consumeSkillCharge(u,'mirkaGauge',100);if(activateSource(u,'크래시 해머','skill')){u.skill.shield=(u.skill.shield||0)+u.maxHp*(u.coefficients.shield||.2);let t=target(u,true)||nearestEnemy(u);if(t)for(const e of enemies(u).filter(e=>e===t||rangeIncludes("mirkaCrash",e,t))){damage(u,e,u.maxHp*(u.coefficients.crash||.1),'skill',false,{sourceName:'크래시 해머'});applyCC(e,QA.mirkaCc)}}}}
   if(u.name==='샬럿'&&time+1e-8>=u.skill.nextCharlotte){u.skill.nextCharlotte+=8;if(activateSource(u,'기적 실현','skill')){for(const a of units.filter(x=>x.team===u.team&&!x.dead))a.skill.invulnUntil=Math.max(a.skill.invulnUntil,time+value18(u,'miracleDuration'))}}
  }
 }

 function synergySnapshot(){let out={};for(const team of ['A','B']){let own=formationOf(team),uniqueOwn=uniqueFormation(own),aff={};for(const name of ['파자마','바니걸','수영복','마츠리','프리즌','군악대','새해','악마사냥꾼','메이드','애증','치유의 노래','에레보스','카페','페르소나','여행자','고양이','헌신','피의 나선','무기상인','저격수','사냥꾼','검사','리로드',...contentAffs]){let count=uniqueOwn.reduce((n,u)=>n+(u.aff.includes(name)?(u.purpleSynergyCopies||1):0),0),tier=affiliationTier(name,Math.min(3,count));aff[name]={count,tier,active:tier>0}}out[team]={affiliations:aff,roles:own.map(u=>({id:u.id,name:u.name,role:u.role,active:roleActive(u)})),shared:{swim:shared[team].swim,maid:shared[team].maid,nextPajama:shared[team].nextPajama,persona:shared[team].persona}}}return out}
 function roleActive(u){return data.roleActive(u.role,initialDepth(u))}

 function logSynergyStart(){for(const team of ['A','B']){let s=synergySnapshot()[team],active=Object.entries(s.affiliations).filter(([,v])=>v.active).map(([n,v])=>`${n} ${v.tier}`);log(`<b>${team}팀 시너지 확정</b> · ${active.length?active.join(' / '):'활성 소속 없음'}`);for(const r of s.roles)log(`${team}팀 ${r.name} · ${r.role} ${r.active?'<b>역할 시너지 ON</b>':'역할 시너지 OFF'}`)}}
 function summonNina(chloe){
  const existing=units.find(v=>!v.dead&&v.ownerId===chloe.id&&v.characterId==='nina');if(existing)return existing;
  const xs=chloe.team==='A'?[0,1,2]:[3,4,5],dirs=[[1,0],[-1,0],[0,1],[0,-1]],occupied=(x,y,extra=null)=>units.some(v=>!v.dead&&v.x===x&&v.y===y)||(extra&&extra.x===x&&extra.y===y),inside=(x,y)=>x>=0&&x<BOARD_W&&y>=0&&y<BOARD_H;
  let empties=[];for(const x of xs)for(let y=0;y<BOARD_H;y++)if(!occupied(x,y))empties.push({x,y});if(!empties.length)return null;
  const freeNeighbors=(u,extra)=>dirs.reduce((n,[dx,dy])=>{let x=u.x+dx,y=u.y+dy;return n+(inside(x,y)&&!occupied(x,y,extra)?1:0)},0);
  let safe=empties.filter(pos=>{if(freeNeighbors(pos,pos)===0)return false;for(const ally of units.filter(v=>!v.dead&&v.team===chloe.team&&v.role!=='소환수')){let before=freeNeighbors(ally,null),after=freeNeighbors(ally,pos);if(before>0&&after===0)return false}return true});
  let pool=safe.length?safe:empties,pos=pool[Math.floor(rng()*pool.length)],n={id:chloe.entryTime?chloe.id+':nina':chloe.team+':nina',characterId:'nina',name:'니나',team:chloe.team,role:'소환수',aff:[],range:1,main:'atk',star:chloe.star,x:pos.x,y:pos.y,initialX:pos.x,initialY:pos.y,coefficients:{},base:{hp:chloe.maxHp*.70,atk:chloe.atk*.70,def:chloe.def*.80,as:chloe.as,amp:0}};resetCombatState(n);n.ownerId=chloe.id;n.nextAttack=time+1/currentAs(n,null);units.push(n);chloe.skill.nina=n.id;activateSource(chloe,'살아 있는 마리오네트','passive');log(`${chloe.name} → <b>니나 소환</b>`);return n
 }
 function applyArenaStart(){
 if(!arena)return;
 log(`<b>지역: ${ARENA_REGIONS[arena].name}</b> · ${ARENA_REGIONS[arena].detail}`);
 if(arena==='temple')for(const u of units)u.skill.shield+=(u.maxHp*.20);
 if(arena==='police')for(const u of units){u.ccUntil=Math.max(u.ccUntil,4);u.arenaPoliceUntil=4}
 if(arena==='estate')for(const u of units){u.arenaCleaning=100}
 if(arena==='forest'){
   // Select targets from both teams BEFORE modifying either side. Never hit the entire front row.
   const targets=['A','B'].map(team=>units.filter(u=>u.team===team&&u.role!=='야생동물'&&u.role!=='소환수')
     .sort((a,b)=>initialDepth(b)-initialDepth(a)||b.hp-a.hp||a.initialY-b.initialY||a.id.localeCompare(b.id))[0]).filter(Boolean);
   for(const u of targets){const dealt=Math.min(u.hp,u.maxHp*.5);u.hp=Math.max(0,u.hp-dealt);u.damageTaken+=dealt;if(dealt>0)events.push({time,type:'vfx-damage',unitId:u.id,x:u.x,y:u.y,amount:dealt,kind:'effect',sourceName:'숲'});flash(u,Math.round(dealt));if(u.hp<=0){u.dead=true};log(`<b>숲</b> ${u.team}팀 ${u.name} · 최대 HP 50% 피해`)}
 }
}
function prepareBattle(){if(prepared)return;if(!units.some(u=>u.team==='A')||!units.some(u=>u.team==='B'))throw new Error('양 팀에 최소 1명을 선택하세요.');prepared=true;running=true;purple?.beforeSynergies();purple?.prepareGear();purple?.prepareFusion();for(const u of units)catRole(u);
units.filter(u=>!u.purpleMerged).forEach(roleBuff);lockSynergies();purple?.start();purple?.startFinal();gray?.start();for(const u of units){if(hasBlue(u.team,13)&&u.aff.includes('에레보스')){const n=Math.min(10,config.persistent?.[u.team]?.blueErebosSales||0);u[u.main==='atk'?'atk':'amp']*=1+.02*n}if(hasBlue(u.team,16)&&u.name==='실비아')u.as*=1+.05*u.travelerStacks;if(hasBlue(u.team,22)&&u.aff.includes('사냥꾼'))u.atk*=1+.03*Math.min(8,config.persistent?.[u.team]?.blueHunts||0);if(hasBlue(u.team,21)&&u.aff.includes('저격수'))u.blueSniperPosition=!!u.sniperPointActive;if(hasBlue(u.team,17)&&u.name==='이렘')u.blueCatBack=initialDepth(u)===0;if(hasBlue(u.team,30)&&u.role==='암살자')u.blueContract=blueContractTarget(u)?.id||null;}applyArenaStart();logSynergyStart();
 for(const u of units.filter(u=>!u.dead)){u.skill.nextAdela=6;if(u.name==='이안')activateSource(u,'사로잡힌 육신','passive');if(u.name==='아이솔'){u.atk*=1+(u.coefficients.start||.15);u.as*=1+(u.coefficients.start||.15);activateSource(u,'유격전','passive')}if(u.name==='이렘'){u.as*=1+QA.iremStartAs}if(u.name==='요한'){for(const a of units.filter(x=>x.team===u.team&&!x.dead&&x!==u&&dist(u,x)<=2)){const old=a.johannAura||0,next=Math.max(old,u.coefficients.aura);a.atk*=(1+next)/(1+old);a.amp*=(1+next)/(1+old);a.as*=(1+next)/(1+old);a.johannAura=next}activateSource(u,'빛의 가호','passive')}}
 for(const u of units.filter(u=>!u.dead)){u.nextAttack=1/currentAs(u,null);if(u.purple?.start)u.purple.start.hp=u.maxHp;}if(arena!=='police'){openingSkills();openingSkillsDone=true}
 }
 function openingSkills(){for(const u of units.filter(u=>!u.dead)){if(u.characterId==='daniel')danielMark(u);if(u.characterId==='emma')emmaCast(u);if(u.characterId==='leon')leonCast(u)}for(const u of units.filter(x=>x.name==='알렉스'&&!x.dead)){u.skill.alexNext=0}for(const u of [...units].filter(u=>u.name==='클로에'&&!u.dead))summonNina(u);for(const u of units.filter(u=>u.name==='데비&마를렌'&&!u.dead)){let t=nearestEnemy(u);if(t){u.skill.modeStacks=0;if(activateSource(u,'트윈즈 러시','skill')){damage(u,t,currentAtk(u)*(u.coefficients.rush||1.5),'skill',false,{sourceName:'트윈즈 러시'});u.skill.mode=u.skill.mode==='marlene'?'debi':'marlene';u.skill.modeBonusLeft=5}}}for(const u of units.filter(u=>u.name==='유민'&&!u.dead)){if(activateSource(u,'풍류운산','skill')){for(const e of enemies(u))damage(u,e,finalStat(u,'amp')*u.coefficients.start,'skill',false,{guardable:true,sourceName:'풍류운산'})}}}
 function timeoutResult(){let a=units.filter(u=>u.team==='A').reduce((s,u)=>s+Math.max(0,u.hp)/u.maxHp,0),b=units.filter(u=>u.team==='B').reduce((s,u)=>s+Math.max(0,u.hp)/u.maxHp,0);return Math.abs(a-b)<1e-9?'무승부':a>b?'A팀 승리':'B팀 승리'}
 function tick(dt){if(battleOver)return;time+=dt;purple?.exchange();for(const u of units)if(!u.dead&&(u.purpleSpellBoost||u.purpleFusion?.cooldown))reduceSkillCooldown(u,dt*((u.purpleSpellBoost?1/.7:1)/(u.purpleFusion?.cooldown||1)-1),true);blueStep();purple?.tick();gray?.tick();if(!openingSkillsDone&&time>=4){openingSkills();openingSkillsDone=true}periodicAndSkills();
 // Two-phase same-timestamp action handling: decide every ready unit's action first, then resolve it.
 // Every unit that was alive and ready at decision time gets scheduled before resolution.
 // Equal-timestamp actions are then resolved in seeded-random order instead of array/team order,
 // so neither A nor B owns a permanent first-action advantage. This preserves deterministic replays
 // for a given seed while making initiative symmetric across seeds.
 let actions=[];for(const u of units.filter(u=>!u.dead)){if(u.ccUntil>time||u.channel||u.characterId==='eva'&&u.content18?.ticks)continue;let t=target(u);if(t&&time+1e-9>=u.nextAttack){actions.push({type:'attack',u,t});u.nextAttack=time+1/currentAs(u,t)}else if(!t&&time+1e-9>=u.nextMove){actions.push({type:'move',u});u.nextMove=time+config.moveInterval}}
 for(let i=actions.length-1;i>0;i--){let j=Math.floor(rng()*(i+1));[actions[i],actions[j]]=[actions[j],actions[i]]}for(const a of actions){if(a.type==='attack'){if(a.t&&!a.t.dead)basicAttack(a.u,a.t);else{let t=target(a.u);if(t)basicAttack(a.u,t)}}else if(a.type==='move'&&!a.u.dead)move(a.u)}purple?.exchange();let a=units.some(u=>u.team==='A'&&!u.dead),b=units.some(u=>u.team==='B'&&!u.dead);if(!a||!b||time>=(overtime?data.battleRules.pvpLimit:data.battleRules.farmLimit)-1e-7){battleOver=true;running=false;outcome=!a&&!b?'무승부':!a?'B팀 승리':!b?'A팀 승리':timeoutResult();log(`<b>${outcome}</b> · ${time.toFixed(1)}초`)}}
 function applyTeamMastery(u){if(!byId[u.characterId]?.pveOnly)teamMastery.apply(u,config['teamMastery'+u.team]);}
 function applyEquipment(u){u.equipment=u.equipment.filter(n=>itemDB?.all[n]&&!itemDB.all[n].tool&&!itemDB.all[n].bound);if(u.role!=='소환수')u.amp+=((u.characterId==='priya'?1:0)+(u.inheritedEchoes||0))*(itemRules.priya.amp+itemRules.priya.perLevel*u.masteryLevel);
 const load=[...u.equipment.map(name=>({name,scale:1})),...(u.copiedGear||[])];u.itemEffects=Object.create(null);u.itemHealingReductionUntil=0;u.critChance=0;u.penFlat=0;
 for(const {name,scale} of load){const d=itemDB.all[name];if(!d)continue;if(!d.basic)u.itemEffects[name]??={count:0,until:0,next:time+1,readyAt:time,delayed:[],targets:{},bonusApplied:false};const st=d.stats||{};for(const k of ['hp','atk','amp','def'])if(st[k]){if(k==='hp'){u.maxHp+=st.hp*scale;u.hp+=st.hp*scale}else u[k]+=st[k]*scale}if(st.as)u.as*=1+st.as*scale;if(st.crit)u.critChance+=st.crit*scale;if(st.penFlat)u.penFlat+=st.penFlat*scale}
 u.critDamage=2+(owns(u,'운명의 주사위')?itemRules.dice.ratio:0);u.itemLifesteal=u.name==='케네스'?(u.coefficients.lifesteal||.1):u.name==='이안'?(u.coefficients.lifesteal||.2):0;
 if(owns(u,'오토-암즈'))u.atk*=1+itemRules.autoArms.ratio;if(owns(u,'임세티'))u.amp*=1+itemRules.imseti.ratio;if(owns(u,'미스릴 크롭')){u.maxHp*=1+itemRules.mithrilCrop.ratio;u.hp*=1+itemRules.mithrilCrop.ratio}if(owns(u,'가디언 슈트'))u.def*=1+itemRules.guardian.ratio;}
 function regear(u){resetCombatState(u);applyEquipment(u);applyTeamMastery(u);u.originalMaxHp=u.base.hp}
 function catRole(u){if(!u.aff.includes('고양이'))return;u.range=3;const back=initialDepth(u)===0;u.role=back?'원거리 스킬':'근거리 스킬';if(back){u.as*=1.20;u.amp*=1.15}else{u.maxHp*=1.20;u.hp*=1.20;u.def+=15}}
 function enterReserve(u){const offsets=['nextLaura','nextBianca','lenyGoldbergAt','isolNext','nextSua','nextCharlotte','hazeNext','aidenNext','elenaDanceNext','elenaColdNext','silviaNext','alexNext','nextAdela'];for(const k of offsets)if(Number.isFinite(u.skill[k]))u.skill[k]+=time;u.nextQuake+=time;u.nextShot+=time;u.nextWindTick+=time;u.skill.wildTime=Math.floor(time);u.nextMove=time+config.moveInterval;u.wickelineReadyAt=time+6;u.entryTime=time;u.skill.lastHp=u.maxHp;u.nextAttack=time+1/currentAs(u,null);u.skill.nextAdela=time+6;
 if(!openingSkillsDone&&arena==='police')return;
 if(u.name==='이안')activateSource(u,'사로잡힌 육신','passive');
 if(u.name==='아이솔'){u.atk*=1+(u.coefficients.start||.15);u.as*=1+(u.coefficients.start||.15);activateSource(u,'유격전','passive')}
 if(u.characterId==='daniel')danielMark(u);
 if(u.characterId==='emma')emmaCast(u);
 if(u.characterId==='leon')leonCast(u);
 if(u.characterId==='alex')u.skill.alexNext=time;
 if(u.name==='데비&마를렌'){const t=nearestEnemy(u);if(t&&activateSource(u,'트윈즈 러시','skill')){damage(u,t,currentAtk(u)*(u.coefficients.rush||1.5),'skill',false,{sourceName:'트윈즈 러시'});u.skill.mode=u.skill.mode==='marlene'?'debi':'marlene';u.skill.modeBonusLeft=5}}
 if(u.name==='유민'&&activateSource(u,'풍류운산','skill'))for(const e of enemies(u))damage(u,e,finalStat(u,'amp')*u.coefficients.start,'skill',false,{guardable:true,sourceName:'풍류운산'});
}
 function retire(u){if(u.name==='클로에')despawnOwnedNina(u);purple?.detachHeart(u);u.purpleRetired=true;u.purpleMerged=true;u.dead=true;u.hp=0;u.channel=null;}
 for(const team of ['A','B'])config['team'+team].forEach((e,i)=>{const u=makeUnit(e.characterId,e.star,team,config['mastery'+team],toCombatPosition(team,e.x,e.y),e.ownedId??i);u.equipment=[...(e.items||[])];u.masteryLevel=config['mastery'+team];applyEquipment(u);applyTeamMastery(u);u.originalMaxHp=u.base.hp;units.push(u)});
 gray=GrayRuntime?.create({config,time:()=>time,units:()=>units,log,heal,isComplete:name=>!!itemDB?.all[name]&&!itemDB.all[name].basic})||null;
 purple=PurpleRuntime?.create({config,rng,log:(m)=>events.push({time,type:'log',message:m}),emit:(event)=>events.push(event),time:()=>time,units:()=>units,damage,heal,applyCC,dist,makeUnit,makeSoldier,finalStat,resetCombatState,itemDB,byId,affiliationTier,reduceSkillCooldown,clearDebuffs,finishDeath,resolveLethal,executeTarget,promoteCombatStar,applyEquipment,applyTeamMastery,regear,catRole,roleBuff,reconfigureFormation,enterReserve,retire,summonNina})||null;
 const contentZoneIds={leon:'물웅덩이',tazia:'유리 파편',priya:'꽃'};
 const getBoardZones=()=>['A','B'].flatMap(t=>{const p=purple?.st[t],out=[];for(const u of units.filter(u=>!u.dead&&u.team===t&&contentZoneIds[u.characterId]))for(const [key,until] of u.content18?.tiles||[]){if(until>time){const [x,y]=key.split(',').map(Number);out.push({id:contentZoneIds[u.characterId],x,y,team:t,until,dynamic:true})}}for(const q of shared[t].sniperPoints||[])out.push({...q,id:'sniper',team:t});for(const key of p?.tileSet||[]){const [x,y]=key.split(',').map(Number);out.push({x:boardEffects.ownX(t,x),y,id:'P25',team:t});}if(Number.isInteger(p?.corrosionRow))for(let x=0;x<3;x++)out.push({x:boardEffects.ownX(t==='A'?'B':'A',x),y:p.corrosionRow,id:'P40',team:t});for(const q of p?.flipCells||[])if(time<.85)out.push({...q,id:'P42',team:t,until:.85});return out;});
 const getResult=()=>JSON.parse(JSON.stringify({boardZones:getBoardZones(),augmentEvents:battleOver?events.filter(e=>e.type==='augment'):undefined,grayReport:gray?.snapshot()||null,purpleState:purple?{A:[...purple.ids.A],B:[...purple.ids.B]}:null,time,battleOver,outcome,personaStacks:{A:shared.A.persona||0,B:shared.B.persona||0},blueHunts:{A:blueState.A.hunt,B:blueState.B.hunt},itemKillCredits:{A:units.filter(u=>u.team==='A').reduce((s,u)=>s+(u.itemKillCredits||0),0),B:units.filter(u=>u.team==='B').reduce((s,u)=>s+(u.itemKillCredits||0),0)},units:units.map(u=>({...u,executionThreat:!!purple?.has(u.team==='A'?'B':'A','P29')&&u.role!=='보스',...(purple?.has(u.team,'P01')&&u.role!=='소환수'?{finalAtk:prepared?currentAtk(u):finalStat(u,'atk'),finalAmp:prepared?currentAmp(u):finalStat(u,'amp')}:{})})),synergies:prepared?synergySnapshot():null}));
 const api={getBoardZones,start:prepareBattle,step(){prepareBattle();tick(DT);return getResult()},run(onFrame){prepareBattle();if(onFrame)onFrame(time,units);let nextFrame=.25;while(!battleOver){tick(DT);if(onFrame&&(time>=nextFrame||battleOver)){onFrame(time,units);nextFrame+=.25}}return getResult()},getResult,drainEvents(){return events.splice(0)}};
 api.runtime={makeUnit,resetCombatState,roleBuff,lockSynergies,prepareBattle,seeded,sourceStats,activateSource,recordSourceDamage,dist,adjacent,adaptive,enemies,target,nearestEnemy,actual,currentAs,applyCC,shurinBasic,move,periodicAndSkills,tick,timeoutResult,healingSong,heal,damage,executeTarget,reduceSkillCooldown,basicAttack,triggerPeacemaker,currentAtk,currentAmp,synergySnapshot,roleActive,maidBasic,matsuriKill,pajamaTick};Object.defineProperties(api.runtime,{stage:{get:()=>stage},shared:{get:()=>shared},units:{get:()=>units},time:{get:()=>time}});
 return api;
}
const api={CombatEngine,toCombatPosition,validateConfig,DT,coefficients,growth,baseStatsAt,affiliationTier,ARENA_REGIONS,pickArenaRegion};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.ERCombat=api;
})(globalThis);
