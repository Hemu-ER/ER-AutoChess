'use strict';
/* M11-09: native viewport and opt-in install. Do not replace the battle's coordinate system. */
(()=>{
 if(['combat','round'].includes(new URLSearchParams(location.search).get('qa')))return;
 document.documentElement.classList.add('live-client');
 const $=s=>document.querySelector(s);
 let listening=false,allowOnce=false,installPrompt=null,priorFocus=null;
 const protectedSession=()=>{const room=window.LIVEMultiplayer?.getRoom?.();return !!room&&room.game?.phase!=='finished'&&window.LIVEAudioSettings?.exitGuard!==false;};
 const unload=e=>{if(!protectedSession()||allowOnce)return;e.preventDefault();e.returnValue='';};
 const dialog=document.createElement('section');dialog.id='liveExitGuard';dialog.hidden=true;dialog.innerHTML='<div role="dialog" aria-modal="true" aria-labelledby="liveExitTitle"><h2 id="liveExitTitle">실험 세션 이탈 경고</h2><p>새로고침하면 현재 실험 연결이 끊어질 수 있습니다. 계속하시겠습니까?</p><div class="exit-actions"><button type="button" id="liveExitReload">새로고침</button><button type="button" id="liveExitStay">실험 계속하기</button></div></div>';document.body.appendChild(dialog);
 function close(){dialog.hidden=true;priorFocus?.focus?.({preventScroll:true});priorFocus=null;}
 function syncGuard(){const active=protectedSession();if(active&&!listening){window.addEventListener('beforeunload',unload);listening=true;}else if(!active&&listening){window.removeEventListener('beforeunload',unload);listening=false;}if(!active&&!dialog.hidden)close();}
 $('#liveExitStay').onclick=close;
 $('#liveExitReload').onclick=()=>{allowOnce=true;location.reload();setTimeout(()=>{allowOnce=false;close()},1500);};
 window.addEventListener('keydown',e=>{if(!dialog.hidden){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();return;}if(e.key==='Tab'){e.preventDefault();const a=$('#liveExitReload'),b=$('#liveExitStay');(document.activeElement===a?b:a).focus();return;}}
  if(!protectedSession()||e.repeat)return;
  if(e.key==='F5'||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='r')){e.preventDefault();e.stopImmediatePropagation();if(dialog.hidden){priorFocus=document.activeElement;dialog.hidden=false;$('#liveExitStay').focus({preventScroll:true});}}
 },true);
 const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
 function installState(message){const status=$('#m1109InstallStatus'),btn=$('#m1109Install');if(!status||!btn)return;btn.disabled=standalone();status.textContent=message||(standalone()?'설치된 클라이언트에서 실행 중입니다.':installPrompt?'설치할 수 있습니다.':'브라우저 메뉴에서 앱 설치를 선택하세요. 지원하지 않는 환경에서는 웹으로 이용할 수 있습니다.');}
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;installState()});
 window.addEventListener('appinstalled',()=>{installPrompt=null;installState('설치가 완료되었습니다.')});
 async function install(){if(!installPrompt){installState();return;}const prompt=installPrompt;installPrompt=null;try{await prompt.prompt();const choice=await prompt.userChoice;installState(choice.outcome==='accepted'?'설치 요청을 수락했습니다.':'설치가 취소되었습니다.');}catch{installState('브라우저 메뉴에서 설치를 다시 시도하세요.');}}
 if('serviceWorker' in navigator&&window.isSecureContext)navigator.serviceWorker.register('./live-sw.js',{updateViaCache:'none'}).catch(()=>installState('앱 설치 구성에 실패했습니다. 웹 플레이는 가능합니다.'));
 const gate=$('#liveGate');let pending=false,x=0,y=0;
 if(gate){const reset=()=>{x=0;y=0;gate.style.setProperty('--lab-x','0px');gate.style.setProperty('--lab-y','0px');};gate.addEventListener('pointermove',e=>{if(gate.dataset.screen!=='rooms'||gate.dataset.page!=='home'||e.pointerType==='touch'||document.documentElement.dataset.liveMotion==='reduce'||(document.documentElement.dataset.liveMotion!=='on'&&matchMedia('(prefers-reduced-motion: reduce)').matches)){reset();return;}x=(e.clientX/Math.max(1,innerWidth)-.5)*12;y=(e.clientY/Math.max(1,innerHeight)-.5)*8;if(!pending){pending=true;requestAnimationFrame(()=>{pending=false;gate.style.setProperty('--lab-x',x+'px');gate.style.setProperty('--lab-y',y+'px');});}});gate.addEventListener('pointerleave',reset);}
 window.LIVEClient={syncGuard,install};syncGuard();installState();
})();
