'use strict';
(()=>{
 if(['combat','round'].includes(new URLSearchParams(location.search).get('qa')))return;
 // Return from local training without playing the opening a second time.
 try{if(sessionStorage.getItem('live_training_return')==='1'){sessionStorage.removeItem('live_training_return');document.body.classList.add('m611-intro-cleared');return;}}catch{}
 const root=document.createElement('section');root.id='live-intro';root.tabIndex=0;root.setAttribute('role','button');root.setAttribute('aria-label','LIVE 시작 화면. 클릭하여 연출을 생략하거나 접속할 수 있습니다.');
 root.innerHTML='<div class="live-tablet"><div class="live-boot-logo">LIVE</div><div class="live-boot-line" aria-hidden="true"></div><div class="live-enter">화면을 클릭하여 접속하십시오.</div><span class="live-boot-led" aria-hidden="true"></span></div>';
 document.body.append(root);let ready=false,closing=false;const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.liveMotion==='reduce';
 function enterReady(){if(ready||closing)return;ready=true;root.classList.add('live-ready');root.focus({preventScroll:true});}
 const timer=setTimeout(enterReady,reduced()?0:1150);
 function finish(e){e.preventDefault();e.stopPropagation();if(closing)return;if(!ready){clearTimeout(timer);enterReady();return;}closing=true;root.classList.add('live-exit');window.dispatchEvent(new Event('live:intro-exit'));setTimeout(()=>root.remove(),reduced()?0:260);}
 root.addEventListener('pointerup',e=>{if(e.button===0)finish(e)});root.addEventListener('keydown',e=>{if(!e.repeat&&['Enter',' '].includes(e.key))finish(e)});
})();
