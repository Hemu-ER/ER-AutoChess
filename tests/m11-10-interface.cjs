'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const read=p=>fs.readFileSync(p,'utf8');
const ui=read('js/client/multiplayer.js'),intro=read('js/client/live-intro.js'),css=read('css/m1110-interface.css');
for(const id of ['m1110Profile','m1110Record','m1110ProfilePage','m1110RecordPage','researchMatches','researchWins','researchHistory'])assert(ui.includes(`id="${id}"`),id);
assert(ui.includes("m11Page('profile')"));assert(ui.includes("m11Page('record')"));assert(!ui.includes('m11CardFinish'));assert(!ui.includes('/api/profile/finish'));
assert(css.includes('perspective:1100px'));assert(css.includes('rotateY(-13deg)'));assert(intro.includes('if(!ready){clearTimeout(timer);enterReady();return;}'));assert(intro.includes("root.classList.add('live-exit')"));
const events={};const document={addEventListener:(n,f)=>events[n]=f};const window={addEventListener(){}};vm.runInNewContext(read('js/client/m1110-interface.js'),{document,window});
for(const name of ['selectstart','dragstart']){for(const editable of [false,true]){let prevented=false;events[name]({target:{closest:()=>editable},preventDefault:()=>prevented=true});assert.equal(prevented,!editable);}}
console.log('M11-10 interface regression PASS');
