/* M11-11: presentation camera only. Shell contains board, actors and all combat effects. */
(function(root){'use strict';
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 function bounded(z,x,y,w,h){return {z:clamp(z,1,1.3),x:clamp(x,-w*.1,w*.1),y:clamp(y,-h*.1,h*.1)}}
 if(typeof module==='object'&&module.exports){module.exports={bounded};return;}
 const board=document.getElementById('board'),shell=board?.closest('.board-shell');if(!shell)return;
 let target={z:1,x:0,y:0},current={...target},frame=0,drag=null;
 const enabled=()=>document.body.dataset.appMode==='game'&&!document.body.classList.contains('live-gated');
 const reduced=()=>document.body.dataset.liveMotion==='reduce';
 const paint=()=>{shell.style.transform=`translate(${current.x}px,${current.y}px) scale(${current.z})`;shell.classList.toggle('m1111-camera-active',current.z!==1||current.x!==0||current.y!==0);button.hidden=!enabled()||!(current.z!==1||current.x||current.y);};
 function step(){frame=0;let more=false;for(const k of ['z','x','y']){const d=target[k]-current[k],threshold=k==='z'?.001:.2;if(Math.abs(d)>threshold&&!reduced()){current[k]+=d*.23;more=true;}else current[k]=target[k];}paint();if(more)frame=requestAnimationFrame(step);}
 function update(z,x,y){target=bounded(z,x,y,shell.clientWidth,shell.clientHeight);if(!frame)frame=requestAnimationFrame(step);}
 function reset(){drag=null;shell.classList.remove('m1111-panning');update(1,0,0);}
 function end(e){if(!drag||e?.pointerId!==drag.id)return;drag=null;shell.classList.remove('m1111-panning');update(target.z,0,0);}
 shell.addEventListener('wheel',e=>{if(!enabled()||e.ctrlKey||e.target.closest('button,input,textarea,select'))return;e.preventDefault();if(drag||document.querySelector('.drag-ghost'))return;const amount=clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?100:1),-150,150);update(target.z-amount*.0015,target.x,target.y);},{passive:false});
 shell.addEventListener('pointerdown',e=>{if(!enabled()||drag||document.querySelector('.drag-ghost')||!(e.button===1||(e.button===0&&e.target.closest('.live-tile')&&!e.target.closest('.unit'))))return;e.preventDefault();drag={id:e.pointerId,px:e.clientX,py:e.clientY,x:target.x,y:target.y};shell.setPointerCapture?.(e.pointerId);shell.classList.add('m1111-panning');});
 shell.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;update(target.z,drag.x+e.clientX-drag.px,drag.y+e.clientY-drag.py);});
 for(const evt of ['pointerup','pointercancel','lostpointercapture'])shell.addEventListener(evt,end);
 shell.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault()});
 root.addEventListener('blur',()=>{drag=null;shell.classList.remove('m1111-panning');update(target.z,0,0)});
 root.addEventListener('resize',()=>update(target.z,target.x,target.y));
 const button=document.createElement('button');button.id='m1111CameraReset';button.type='button';button.textContent='보드 시점 초기화';button.hidden=true;button.onclick=reset;document.body.appendChild(button);
 function mode(){button.hidden=!enabled()||!(current.z!==1||current.x||current.y);if(!enabled()&&(target.z!==1||target.x||target.y)){if(frame)cancelAnimationFrame(frame);frame=0;drag=null;target={z:1,x:0,y:0};current={...target};shell.style.transform='';shell.classList.remove('m1111-camera-active','m1111-panning');}}
 new MutationObserver(mode).observe(document.body,{attributes:true,attributeFilter:['data-app-mode','class']});mode();root.LIVECamera={reset};
})(globalThis);
