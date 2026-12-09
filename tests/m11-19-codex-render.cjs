'use strict';
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const data=require('../js/shared/game-data'),items=require('../js/shared/items'),{roster}=require('../js/shared/roster'),infusions=require('../js/shared/infusion-catalog');
const nodes=new Map(),cl={add(){},remove(){},toggle(){}};
const node=()=>({innerHTML:'',scrollTop:0,hidden:false,classList:cl,dataset:{},focus(){},setAttribute(){},addEventListener(){},querySelector(){return node()},querySelectorAll(){return []}});
const get=s=>{if(!nodes.has(s))nodes.set(s,node());return nodes.get(s)};
const dlg={...node(),isConnected:true,querySelector:get,querySelectorAll(){return []},addEventListener(k,fn){if(k==='click')this.click=fn}};
const ctx={document:{getElementById(){return null},createElement(){return dlg},body:{append(){}},addEventListener(){},activeElement:null},setInterval(){return 0},clearInterval(){},matchMedia(){return {matches:false}}};ctx.globalThis=ctx;
vm.runInNewContext(fs.readFileSync(require.resolve('../js/client/codex.js'),'utf8'),ctx);
const esc=x=>String(x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const focus=new Set();
ctx.LIVECodex.open({data,items,roster,esc,name:r=>r.name,skin:r=>r.skin||'',portrait:()=>'',itemIcon:()=>'',itemStats:()=>'',infusionIcon:()=>'',infusions,infusionText:{summary:c=>c.description,explain:c=>c.description,stage:x=>x},coefficientsHtml:(id,star)=>Object.values(data.coefficients[id]||{}).map(v=>v[star-1]).join(', '),fmt:(n,d)=>d?n.toFixed(d):Math.trunc(n).toString(),focus,toggleFocus(n){focus.has(n)?focus.delete(n):focus.add(n)},timer:()=>({text:'1라운드',urgent:false})});
function click(dataset,attr=''){dlg.click({target:{closest:()=>({dataset,hasAttribute:n=>n===attr})}})}
assert.match(dlg.innerHTML,/무엇을 찾아볼까요/);
click({codexTab:'characters'});
let n=0;for(const r of roster.filter(r=>r.cost>0&&!r.pveOnly)){
 click({pick:r.id});for(let star=1;star<=3;star++){
  click({star:String(star)});const html=get('[data-codex-detail]').innerHTML;
  assert.ok(html.includes(esc(r.name))&&!/(undefined|NaN|\{[^}]+\})/.test(html),r.id+' '+star);
  assert.match(html,/data-stat="hp"/);assert.match(html,/액티브/);assert.match(html,/패시브/);n++;
 }
}
click({pick:'irem'});click({filterKey:'depth',filterValue:'2'});assert.match(get('[data-codex-detail]').innerHTML,/3697/);
click({},'data-codex-home');click({codexTab:'items'});for(const name of Object.keys(items.all)){click({pick:name});assert.ok(get('[data-codex-detail]').innerHTML.includes(esc(name)),name)}
click({codexTab:'infusion'});for(const c of infusions){click({pick:c.id});assert.ok(get('[data-codex-detail]').innerHTML.includes(esc(c.name)),c.id)}
click({codexTab:'synergy'});click({pick:'탱커'});assert.match(get('[data-codex-detail]').innerHTML,/15%/);click({watch:'탱커'});assert.ok(focus.has('탱커'));
click({codexTab:'terms'});for(const term of Object.keys(data.definitions)){click({pick:term});assert.ok(get('[data-codex-detail]').innerHTML.includes(esc(data.definitions[term])))}
console.log('M11-19R codex HTML render PASS:',n,'star records, all items/infusions, focus, terms and Irem position; DOM stub, not real browser');
