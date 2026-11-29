'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {projection}=require('../js/client/board-view.js'),{bounded}=require('../js/client/m1111-camera.js');
let checks=0;const check=(v,msg)=>{assert.ok(v,msg);checks++};const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
for(const [w,h] of [[1366,768],[900,600],[640,350],[320,260],[1920,1080]]){
 eq(bounded(2,w,-h,w,h),{z:1.3,x:w*.1,y:-h*.1});eq(bounded(.2,-w,h,w,h),{z:1,x:-w*.1,y:h*.1});
 for(const [prep,wide] of [[true,false],[false,false],[false,true]]){
  const view=projection(w,h,prep,0,wide);const count=prep?3:6;
  for(const z of [1,1.15,1.3])for(const [dx,dy] of [[0,0],[w*.1,h*.1],[-w*.1,-h*.1]])for(let x=0;x<count;x++)for(let y=0;y<3;y++){
   const p=view.point(x+.5,y+.5),left=(1-z)*w/2+dx,top=(1-z)*h/2+dy;
   eq(view.locate((p.x*z+left-left)/z,(p.y*z+top-top)/z),{x,y});
  }
 }
}
const base=projection(1200,600,false),farm=projection(1200,600,false,0,true);check(farm.outline[2].x-farm.outline[3].x>base.outline[2].x-base.outline[3].x,'farm floor wider');
const read=f=>fs.readFileSync(f,'utf8');const game=read('js/client/game.js'),css=read('css/m1111-combat-interface.css'),camera=read('js/client/m1111-camera.js'),motion=read('js/client/hud-motion.js'),html=read('index.html');
check(css.includes('#currentSynergyPanel .m910-focus-options button.active'),'actual focus location selected styling');check(game.includes('aria-pressed="${m910ShopFocus.has(n)}"'),'focus button state');
const code=game.match(/const m1111Initials=.*?;\n/s)[0];const initials=vm.runInNewContext(code+'m1111Initials');eq(initials('군악대'),'ㄱㅇㄷ');eq(initials('메이드'),'ㅁㅇㄷ');eq(initials('근거리 스킬'),'ㄱㄱㄹ ㅅㅋ');
check(game.includes("['prep','supply','special','augment'].includes(roundState.phase)"),'shared layout');check(game.includes("${prep?'':'disabled'}"),'locked shop outside prep');check(game.includes("roundState.phase!=='prep'||el.disabled"),'shop pointer locked');check(game.includes('m1111-scout-equip')&&!game.includes('<span class="m11-scout-detail">'),'non-obscuring scout equipment');
check(camera.includes("e.target.closest('.live-tile')&&!e.target.closest('.unit')"),'camera never intercepts left unit drag');check(camera.includes("shell.setPointerCapture"),'bounded camera pointer lifecycle');check(motion.includes("dock.querySelector('.dock-shop'),dock.querySelector('.dock-economy')"),'synchronized fold');
check(read('js/client/battle-motion.js').includes("document.querySelector('.board-shell').append(layer)"),'battle motion shares shell');check(read('js/client/m1016-combat-vfx.js').includes('score(a)-score(b)'),'damage lane collision avoidance');check(read('js/client/multiplayer.js').includes('m1111-chat-resize'),'chat grip');check(read('js/client/m1011-settings.js').includes('기본값 복원'),'settings reset');check(html.includes('m1111-camera.js')&&html.includes('m1111-combat-interface.css'),'new modules loaded');
console.log(`M11-11 COMBAT INTERFACE PASS: ${checks} assertions (camera bounds/inverse and integration contracts)`);
