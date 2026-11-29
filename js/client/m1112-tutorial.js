'use strict';
(()=>{
 if(!m1112TrainingMode)return;
 // Isolated local practice: no multiplayer client, server room, session mutation, or match history.
 document.body.classList.add('m1112-training');document.getElementById('devExit').hidden=true;
 const guide=document.createElement('section');guide.id='m1112TrainingGuide';guide.setAttribute('aria-label','실험 훈련');document.body.append(guide);
 const offers=(window.LIVEInfusionCatalog||[]).filter(c=>['G009','G011','G045'].includes(c.id));
 let stage=0,highlight=[],previous='',farmStarted=false,farmDone=false,duelStarted=false,duelDone=false,prepCredits=0,prepMastery=0,prepShop=null,invested=false,rerolled=false,practiceItemGiven=false;
 const steps=[
 ['인퓨전 설치','세 가지 1단계 인퓨전 중 하나를 선택하십시오. 선택한 효과는 실제 훈련 전투에 반영됩니다.'],
 ['실험체 구매','하단 상점에서 아델라를 구매하십시오. 구매한 실험체는 대기석에 들어갑니다.'],
 ['전장 배치','대기석의 아델라를 전장의 빈 칸으로 드래그하십시오. 현우와 같은 파자마 소속이므로 2단계 시너지가 활성화됩니다.'],
 ['성급 합성','상점의 현우 두 장을 추가 구매하십시오. 동일한 1성 세 장이 자동으로 2성으로 합성됩니다.'],
 ['파밍 전투','편성이 완료되었습니다. 준비 완료를 눌러 실제 야생동물 전투를 시작하십시오.'],
 ['파밍 결과','전투가 끝날 때까지 기다리십시오. 야생동물을 처치하면 장비와 크레딧을 얻습니다.'],
 ['장비 장착','우측 장비 창에서 아이템을 전장 실험체로 드래그하십시오. 장착 장비는 실험체의 능력치를 강화합니다.'],
 ['크레딧과 숙련도','하단의 숙련도 투자 버튼을 한 번, 상점 리롤 버튼을 한 번 사용하십시오. 이자와 출현 확률도 확인할 수 있습니다.'],
 ['결투 준비','상대는 훈련용 AI 편성입니다. 원하는 편성으로 준비 완료를 눌러 실제 결투를 진행하십시오.'],
 ['결투 진행','전투는 자동으로 진행됩니다. 피해량과 역할 시너지를 확인하십시오.'],
 ['훈련 완료','기본 조작 훈련을 완료했습니다. 일반 연구 기록에는 저장되지 않습니다.']
 ];
 function exit(completed){clearInterval(timer);clearRoundTimer();if(running||battle)reset();try{const account=sessionStorage.getItem('live_training_account');if(account)localStorage.setItem('live_training_seen:'+account,completed?'complete':'skip');sessionStorage.setItem('live_training_return','1');}catch{}const u=new URL(location.href);u.searchParams.delete('qa');u.searchParams.delete('tutorial');location.replace(u.href);}
 function select(id){if(stage!==0||!offers.some(c=>c.id===id))return;gameState.m1112TrainingInfusion=id;stage=1;renderRoundUI();renderGameEconomy();paint();}
 function canStart(){if(stage===4&&roundState.round===1){farmStarted=true;return true;}if(stage===8&&roundState.round===2){duelStarted=true;return true;}return false;}
 window.LIVETraining={canStart,onEconomyAction(action){if(stage!==7)return;if(action==='invest')invested=true;if(action==='reroll')rerolled=true;}};
 function chooseHighlights(){switch(stage){case 1:return ['#gameBottomDock [data-inspect-character="adela"][data-buy]'];case 2:return ['#gameBottomDock .bench-unit[data-inspect-character="adela"]','#board .live-tile'];case 3:return ['#gameBottomDock [data-inspect-character="hyunwoo"][data-buy]'];case 4:case 8:return ['#roundSkip'];case 6:return ['#liveItemsPanel [data-item-index]','#liveItemsPanel'];case 7:return ['#masteryInvest','#shopReroll'];default:return [];}}
 function paint(){const [title,desc]=steps[stage];const choices=stage===0?`<div class="m1112-training-offers">${offers.map(c=>`<button type="button" data-training-infusion="${esc(c.id)}"><b>${esc(c.name)}</b><small>${esc(window.LIVEInfusionText?.summary?.(c)||c.description)}</small></button>`).join('')}</div>`:'';
  const html=`<header><small>튜토리얼 ${Math.min(stage+1,steps.length)} / ${steps.length}</small><button type="button" data-training-exit>${stage===10?'로비 복귀':'건너뛰기'}</button></header><h2>${title}</h2><p>${desc}</p>${choices}${stage===4||stage===8?'<button type="button" class="m1112-training-start" data-training-start>준비 완료 · 전투 시작</button>':''}${stage===10?'<button type="button" class="m1112-training-start" data-training-exit>연구실 복귀</button>':''}<div class="m1112-training-footer"><button type="button" data-training-restart>처음부터 다시</button><span>준비 시간 제한 없음</span></div>`;
  if(html!==previous){guide.innerHTML=html;previous=html;}
  highlight.forEach(el=>el.classList.remove('m1112-training-target'));highlight=[];for(const selector of chooseHighlights())for(const el of document.querySelectorAll(selector)){el.classList.add('m1112-training-target');highlight.push(el);}
  const ready=document.getElementById('roundSkip');if(ready)ready.disabled=!(stage===4||stage===8);
 }
 guide.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.hasAttribute('data-training-exit'))exit(stage===10);else if(b.hasAttribute('data-training-restart'))location.reload();else if(b.hasAttribute('data-training-start'))beginRoundCombat();else if(b.dataset.trainingInfusion)select(b.dataset.trainingInfusion);});
 function tick(){if(stage===1&&gameState.owned.some(o=>o.characterId==='adela'))stage=2;
  if(stage===2&&teams.A.some(u=>u.characterId==='adela')&&teams.A.some(u=>u.characterId==='hyunwoo'))stage=3;
  if(stage===3&&gameState.owned.some(o=>o.characterId==='hyunwoo'&&o.star>=2&&o.location==='board'))stage=4;
  if(stage===4&&farmStarted&&roundState.phase==='combat')stage=5;
  if(stage===5&&roundState.round===2&&roundState.phase==='prep'){farmDone=true;stage=6;if(!gameState.items.length&&!gameState.owned.some(o=>o.equipment?.length)){pushItem(BASIC_ITEMS[0]);practiceItemGiven=true;gameState.message='훈련용 기본 장비 지급';renderGameEconomy();}}
  if(stage===6&&gameState.owned.some(o=>o.location==='board'&&o.equipment?.length)){stage=7;prepCredits=gameState.credits;prepMastery=gameState.masteryProgress;prepShop=gameState.shop.slice();}
  if(stage===7&&invested&&rerolled)stage=8;
  if(stage===8&&duelStarted&&roundState.phase==='combat')stage=9;
  if(stage===9&&(roundState.phase==='result'||roundState.phase==='finished'||roundState.round>2)){duelDone=true;stage=10;clearRoundTimer();}
  paint();
 }
 // Escape remains a non-destructive training exit, never a normal match forfeit.
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.repeat){if(confirm('튜토리얼을 종료하고 연구실로 돌아가시겠습니까?'))exit(stage===10);}});
 const timer=setInterval(tick,120);paint();
})();
