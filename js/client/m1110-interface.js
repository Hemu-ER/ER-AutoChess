'use strict';
(()=>{
 const editable=el=>!!el?.closest?.('input,textarea,[contenteditable]:not([contenteditable="false"])');
 // Suppress browser-native selection/drag only. Pointer-based game drag stays intact.
 document.addEventListener('selectstart',e=>{if(!editable(e.target))e.preventDefault()},true);
 document.addEventListener('dragstart',e=>{if(!editable(e.target))e.preventDefault()},true);
 document.addEventListener('contextmenu',e=>{if(e.target?.closest?.('img')&&!editable(e.target))e.preventDefault()},true);
 let timer=0, pending=false;
 function arrival(){const gate=document.getElementById('liveGate');if(!gate||gate.hidden)return;
  if(document.getElementById('live-intro')&&!document.getElementById('live-intro').classList.contains('live-exit')){pending=true;return;}
  pending=false;clearTimeout(timer);gate.classList.remove('m1110-arrival');void gate.offsetWidth;gate.classList.add('m1110-arrival');timer=setTimeout(()=>gate.classList.remove('m1110-arrival'),1300);
 }
 window.LIVEArrival=arrival;
 window.addEventListener('live:intro-exit',()=>{requestAnimationFrame(()=>{arrival()})});
})();
