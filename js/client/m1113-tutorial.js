/* M11-13: guide over the normal authoritative match, not a QA simulation. */
(function(){'use strict';
 let guide=null,lastKey='',leaving=false;
 function close(){guide?.remove();guide=null;lastKey='';leaving=false;document.body.classList.remove('m1113-training');}
 function ensure(){if(guide?.isConnected)return guide;guide=document.createElement('aside');guide.id='m1113TrainingGuide';guide.setAttribute('aria-label','기본 조작 훈련');guide.innerHTML='<header><span>LIVE · 기본 조작 훈련</span><button type="button" data-training-fold aria-expanded="true">접기</button></header><div class="m1113-training-content"><small data-training-step></small><h2></h2><p aria-live="polite"></p><div class="m1113-training-actions"><button type="button" data-training-show>인퓨전 다시 보기</button><button type="button" data-training-exit>훈련 건너뛰기</button></div><small data-training-error role="status"></small></div>';document.body.appendChild(guide);
  guide.querySelector('[data-training-fold]').onclick=e=>{const folded=guide.classList.toggle('folded');e.currentTarget.textContent=folded?'펼치기':'접기';e.currentTarget.setAttribute('aria-expanded',String(!folded));};
  guide.querySelector('[data-training-show]').onclick=()=>{const panel=document.querySelector('#liveAugmentPanel');if(panel?.classList.contains('m910-collapsed'))panel.querySelector('[data-m910-collapse]')?.click();};
  guide.querySelector('[data-training-exit]').onclick=async()=>{if(leaving)return;leaving=true;const button=guide.querySelector('[data-training-exit]');button.disabled=true;try{await window.LIVEMultiplayer.quitToLobby();}catch(e){if(guide){guide.querySelector('[data-training-error]').textContent=e.message;button.disabled=false;}leaving=false;}};return guide;}
 function stage(room,playerId){const g=room.game,p=room.players.find(x=>x.id===playerId),a=p?.assets;if(!g||!a)return [0,'연결 중','훈련 실험실에 접속하고 있습니다.'];
  if(g.phase==='finished')return [10,g.endReason==='training_complete'?'훈련 완료':'훈련 종료','기본 조작 훈련이 종료되었습니다. 로비로 돌아가 다른 연구원 또는 AI와 실험을 진행할 수 있습니다.'];
  if(g.round===1){if(g.phase!=='prep')return [5,g.phase==='result'?'파밍 정산':'파밍 전투','실험체가 자동으로 전투합니다. 야생동물 처치 보상과 라운드 정산을 확인하십시오.'];
   if(g.augment&&!g.augment.selected)return [1,'인퓨전 선택','세 가지 인퓨전 중 하나를 설치하십시오. 문양과 효과를 확인할 수 있습니다.'];
   if(!a.owned.some(o=>o.characterId==='adela'))return [2,'실험체 구매','하단 상점에서 아델라를 클릭하여 구매하십시오. 구매한 실험체는 대기 실험체 칸에 들어갑니다.'];
   if(!a.owned.some(o=>o.characterId==='adela'&&o.location==='board'))return [3,'전장 배치','대기 실험체의 아델라를 전장의 빈 칸으로 끌어 배치하십시오.'];
   if(!a.owned.some(o=>o.characterId==='hyunwoo'&&o.star>=2&&o.location==='board'))return [4,'성급 합성','상점에서 현우를 두 번 더 구매하십시오. 같은 실험체 세 장이 모이면 2성으로 합성됩니다.'];
   return [5,'파밍 준비 완료',p.roundReady?'AI와 전투 준비를 동기화하고 있습니다.':'상단의 준비 완료 버튼을 누르면 파밍 전투가 시작됩니다.'];}
  if(g.phase!=='prep')return [9,g.phase==='result'?'결투 정산':'AI 결투','실제 결투 규칙에 따라 자동 전투가 진행됩니다. 피해량과 참가자 체력을 확인하십시오.'];
  if(!a.owned.some(o=>o.location==='board'&&o.items.length))return [6,'장비 장착','우측 아이템 목록의 장비를 전장 실험체 위로 끌어 장착하십시오.'];
  if(!g.trainingActions?.invest)return [7,'숙련도 투자','하단의 숙련도 경험치 +2 버튼을 눌러 크레딧을 투자하십시오.'];
  if(!g.trainingActions?.reroll)return [8,'상점 새로고침','리롤 버튼을 눌러 새로운 실험체 목록을 확인하십시오.'];
  return [9,'결투 준비 완료',p.roundReady?'AI와 전투 준비를 동기화하고 있습니다.':'상단 준비 완료를 눌러 AI와 결투하십시오.'];}
 function update(room,id){if(!room?.training||!room.started){if(guide)close();return;}const el=ensure(),[n,title,desc]=stage(room,id),key=JSON.stringify([n,title,desc]);document.body.classList.add('m1113-training');
  el.classList.toggle('over-augment',!!room.game?.augment&&!room.game.augment.selected);if(key!==lastKey){lastKey=key;el.querySelector('[data-training-step]').textContent=`${Math.min(n,10)} / 10 · 훈련 단계`;el.querySelector('h2').textContent=title;el.querySelector('p').textContent=desc;el.querySelector('[data-training-error]').textContent='';el.querySelector('[data-training-exit]').textContent=room.game?.phase==='finished'?'로비로 복귀':'훈련 건너뛰기';}
  el.querySelector('[data-training-show]').hidden=n!==1||!document.querySelector('#liveAugmentPanel')?.classList.contains('m910-collapsed');}
 window.LIVETraining={update,close,stage};
})();
