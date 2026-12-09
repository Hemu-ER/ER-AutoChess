/* M11-15: presentation-only tile effects. One consolidated overlay per cell. */
(function(root){'use strict';
const coords=Array.from({length:9},(_,i)=>({x:i%3,y:Math.floor(i/3)}));
const names={G030:'각개전투',G047:'양면 작전',G067:'중앙 통제',G068:'양옆의 호위',B001:'나 하나면 충분해',B017:'내 영역이야!',B021:'후방 관통 사격',P06:'삼목의 왕',P10:'제왕의 군대',P18:'관중석의 영웅들',P25:'전장 설계자',P32:'징집 망령',P40:'침식 지대',P42:'뒤집힌 무대',sniper:'저격 포인트',nina:'니나 소환',role:'역할 시너지',johann:'빛의 가호 / 구원의 성역'};
const roleCols=role=>role==='탱커'?[2]:['전사','근거리 스킬'].includes(role)?[1,2]:['원거리 평타','원거리 스킬'].includes(role)?[0,1]:[];
const kind={물웅덩이:'boost','유리 파편':'danger',꽃:'support',P40:'danger',P25:'boost',G067:'boost',sniper:'sniper',B021:'sniper',P42:'danger',P32:'spawn',nina:'spawn',P10:'spawn',johann:'support',B017:'support',G068:'support'};
const priority={danger:0,boost:1,sniper:2,support:3,spawn:4,guide:5};
const glyph={danger:'',boost:'◆',sniper:'◎',support:'+',spawn:'✦',guide:''};
const boardValid=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<6&&y>=0&&y<3;
const lines=[...Array.from({length:3},(_,i)=>[{kind:'가로',cells:coords.filter(p=>p.y===i)},{kind:'세로',cells:coords.filter(p=>p.x===i)}]).flat(),{kind:'대각선',cells:coords.filter(p=>p.x===p.y)},{kind:'대각선',cells:coords.filter(p=>p.x+p.y===2)}];
function collectPrep({team=[],ids=[],choice={},pool=[],byId={},focus={},dragRole='',candidate=true}){
 const zones=[],has=id=>ids.includes(id),at=(x,y)=>team.find(u=>u.x===x&&u.y===y),add=(p,id,detail='',active=true)=>{if(p&&boardValid(p.x,p.y)&&p.x<3)zones.push({...p,id,detail,active,team:'A'});},mark=(ps,id,detail,active=true)=>ps.forEach(p=>add(p,id,detail,active));
 const extra=has('P08')?(choice.affiliation||byId[team[0]?.characterId]?.affiliations?.[0]||'수영복'):null;
 const aff=u=>[...(byId[u.characterId]?.affiliations||[]),...(extra?[extra]:[])];
 const snipers=[...new Map(team.filter(u=>aff(u).includes('저격수')).map(u=>[u.characterId,u])).values()];
 const groups=[...new Set(team.map(u=>u.characterId))].map(id=>team.filter(u=>u.characterId===id));const fusion=has('P33')?(groups.find(g=>g.length>=3)||team.filter(u=>u.star>=2).slice(0,1)):null;
 const count=snipers.reduce((n,u)=>n+(fusion?.[0]?.characterId===u.characterId?3:1),0);
 const wantsSniper=focus.id==='sniper'||focus.id==='B021'||focus.synergy==='저격수'||(byId[focus.characterId]?.affiliations||[]).includes('저격수');
 const n=Math.min(2,Math.max(count,wantsSniper?2:0));
 for(let i=0;i<n;i++){const p=pool[i];if(!p)continue;const active=i<count&&!!at(p.x,p.y)&&aff(at(p.x,p.y)).includes('저격수');add(p,'sniper',active?'배치 적용 예정':i>=count?'후보 위치 · 저격수 수에 따라 활성화':'저격수 배치 시 활성화',active);if(has('B021')&&i<count)add(p,'B021','저격수 배치 시 후방 관통 사격',active);}
 if(has('G067'))add({x:1,y:1},'G067','전투 시작 5초간 받는 피해 감소',!!at(1,1));
 if(has('P25'))mark((choice.tiles||team.slice(0,2).map(u=>[u.x,u.y])).map(([x,y])=>({x,y})),'P25','전투 시작 2초 무적 · 기본 공격 및 스킬 피해 증가');
 if(has('P10')&&focus.id==='P10')mark(coords.filter(p=>!at(p.x,p.y)),'P10','빈 칸에 병사 소환 예정'); // normal soldier equipment targets remain the single persistent representation
 if(has('G030')&&focus.id==='G030')for(let y=0;y<3;y++)mark(coords.filter(p=>p.y===y),'G030',team.some(u=>u.y===y)?'행 배치 완료':'이 행에 실험체 필요',team.some(u=>u.y===y));
 if(has('G047')&&focus.id==='G047')for(const x of [0,2])mark(coords.filter(p=>p.x===x),'G047',team.some(u=>u.x===x)?'열 배치 완료':'이 열에 실험체 필요',team.some(u=>u.x===x));
 if(has('G068')&&focus.id==='G068')for(let y=0;y<3;y++){const done=[0,1,2].every(x=>at(x,y));mark(coords.filter(p=>p.y===y&&p.x!==1),'G068',done?'보호막 적용 대상':'같은 행 3칸 배치 필요',done);}
 if(has('B001')&&focus.id==='B001'){const front=team.filter(u=>u.x===2),on=front.length===1&&byId[front[0].characterId]?.name==='멧현우';mark(coords.filter(p=>p.x===2),'B001',on?'전열 단독 배치 충족':'멧현우만 전열에 배치',on);}
 if(has('P06')&&focus.id==='P06'){const done=lines.find(l=>l.cells.every(p=>at(p.x,p.y)));if(done)mark(done.cells,'P06',done.kind+' 삼목 활성');else{const best=[...lines].sort((a,b)=>b.cells.filter(p=>at(p.x,p.y)).length-a.cells.filter(p=>at(p.x,p.y)).length)[0];mark(best.cells,'P06',best.kind+' 삼목 후보 · 3칸 필요',false);}}
 const focused=team.find(u=>String(u.ownedId)===String(focus.ownedId)&&focus.ownedId!=null)||team.find(u=>u.characterId===focus.characterId);
 const role=dragRole||focus.synergy||byId[focus.characterId]?.role;
 if(role&&focus.item==null){const cols=roleCols(role);mark(coords.filter(p=>cols.includes(p.x)),'role',role+' 유효 배치');}
 const around=(u,r,id,detail)=>mark(coords.filter(p=>Math.max(Math.abs(p.x-u.x),Math.abs(p.y-u.y))<=r),id,detail);
 if(has('B017')&&(focus.id==='B017'||byId[focused?.characterId]?.name==='이렘'))for(const u of team.filter(u=>byId[u.characterId]?.name==='이렘'&&u.x!==0))around(u,1,'B017','첫 5초 주변 아군 기본 공격 피해 감소');
 if(focused&&byId[focused.characterId]?.name==='요한'&&!focus.item)around(focused,2,'johann','주변 아군 지원 범위 (자신 제외)');
 if(focused&&focus.item&&['스펙터','레버넌트','요명월','유령 신부의 드레스'].includes(focus.item))around(focused,1,focus.item,'주변 1칸 · 적 대상');
 return zones;
}
function group(zones){const result=new Map();for(const z of zones){if(!boardValid(z.x,z.y))continue;const key=z.x+','+z.y,list=result.get(key)||[];if(!list.some(v=>v.id===z.id&&v.team===z.team))list.push({...z,kind:kind[z.id]||'guide'});result.set(key,list);}for(const list of result.values())list.sort((a,b)=>priority[a.kind]-priority[b.kind]);return result;}
let currentMap=new Map(),model=null,focus={},lastCombat=null,seen=new Set(),flashes=[],timer=0;
const label=z=>(names[z.id]||z.id)+(z.detail?' · '+z.detail:'')+(z.team==='B'?' (상대 효과)':'');
function focusFrom(el){const item=el?.closest?.('[data-item-tooltip]'),u=el?.closest?.('[data-inspect-character]'),inf=el?.closest?.('[data-infusion-id]'),syn=el?.closest?.('[data-synergy-name],[data-m910-focus]');return {id:inf?.dataset.infusionId,synergy:syn?.dataset.synergyName||syn?.dataset.m910Focus,characterId:u?.dataset.inspectCharacter,ownedId:u?.dataset.ownedDrag,item:item?.dataset.itemTooltip};}
function scoutMarks(p,byId){const s=p.scout||{},a=collectPrep({team:p.team||[],ids:p.infusionIds||[],choice:s.purpleChoice||{},pool:s.sniperPool||[],byId,candidate:false});return new Map([...group(a)].map(([k,v])=>[k,v.map(label).join('\n')]));}
function refresh(){if(!model)return;const m=model,view=m.view,room=root.LIVEMultiplayer?.getRoom?.()||m.room,me=room?.players?.find(p=>p.id===m.playerId),active=m.appMode==='game'&&m.active&&document.body.dataset.appMode==='game',prep=active&&['prep','intro','augment','augment-sync'].includes(m.phase);let zones=[];
 if(prep){zones=collectPrep({team:m.teams.A,ids:me?.infusionIds||m.gameState?.m1004InfusionIds||[],choice:me?.purpleChoice||{},pool:me?.sniperPool||[],byId:m.byId,focus,dragRole:document.querySelector('#board')?.dataset.rolePreview||''});}
 const fighting=active&&m.phase==='combat'&&m.battle&&!room?.game?.bye&&!room?.game?.battle?.auto;
 if(fighting){const net=room?.game,auth=net?.kind==='boss'?net.boss?.personal?.boardZones:net?.pve?net.boardZones:net?.battle?.boardZones;const actual=m.battle.getBoardZones?.()||[];zones=(Array.isArray(auth)?auth:actual).filter(z=>!z.until||m.time<z.until).map(z=>z.id==='P25'?{...z,detail:m.time<2?'무적 및 피해 증가':'피해 증가'}:z.id==='sniper'?{...z,detail:'출전 위치 기준 관통 효과'}:z);
  if(Array.isArray(auth)){zones=zones.filter(z=>!z.dynamic);zones.push(...actual.filter(z=>z.dynamic));}
  if(lastCombat!==m.battle){lastCombat=m.battle;seen=new Set();flashes=[];}
  for(const u of m.units){if(seen.has(u.id))continue;seen.add(u.id);if(u.dead)continue;if(u.purpleGhost||u.characterId==='nina')flashes.push({x:u.x,y:u.y,id:u.purpleGhost?'P32':'nina',team:u.team,until:m.time+.75});}
  flashes=flashes.filter(z=>m.time<z.until);zones.push(...flashes);
 }else{lastCombat=null;seen.clear();flashes=[];}
 const map=group(zones);currentMap=map;const board=document.querySelector('#board');board?.classList.toggle('m1115-overlay-active',active);const drag=!!board?.dataset.rolePreview,focused=!!(focus.id||focus.synergy||focus.characterId||drag);
 for(const cell of view.cells()){const list=cell.hidden?[]:map.get(cell.dataset.x+','+cell.dataset.y)||[],old=cell.querySelector('.m1115-tile-effect'),tile=cell.querySelector('.live-tile');if(!list.length){old?.remove();if(tile?.dataset.m1115Title){tile.removeAttribute('title');delete tile.dataset.m1115Title;}continue;}
  const primary=list[0],mark=list.find(z=>z.kind==='sniper')||primary,related=list.some(z=>z.id===focus.id||z.id==='role'||z.id==='johann'||z.id===focus.item||z.id==='sniper'&&focus.synergy==='저격수'),dim=prep&&focused&&!related&&!drag;const signature=JSON.stringify([list,dim]);let el=old;if(!el){el=document.createElement('span');el.className='m1115-tile-effect';el.setAttribute('aria-hidden','true');el.innerHTML='<i class="m1115-fill"></i><i class="m1115-glyph"></i><i class="m1115-count"></i>';cell.appendChild(el);}if(el.dataset.signature!==signature){el.dataset.signature=signature;el.dataset.kind=primary.kind;el.classList.toggle('is-inactive',primary.active===false);el.classList.toggle('is-dim',dim);el.querySelector('.m1115-glyph').textContent=glyph[mark.kind];el.querySelector('.m1115-count').textContent=list.length>1?String(list.length):'';if(tile){tile.title=list.map(label).join('\n');tile.dataset.m1115Title='1';}}}
 const bench=prep&&(me?.infusionIds||[]).includes('P18');document.querySelectorAll('.bench-row .bench-unit').forEach((el,i)=>{el.classList.toggle('m1115-bench-support',bench&&i<3);if(bench&&i<3)el.dataset.m1115Support='지원 사격 참여';else delete el.dataset.m1115Support;});
}
function schedule(){if(!timer)timer=requestAnimationFrame(()=>{timer=0;refresh()});}
function render(m){model=m;refresh();}
const api={collectPrep,group,roleCols,scoutMarks,render,refresh};if(typeof module==='object'&&module.exports){module.exports=api;return;}
root.LIVEBoardOverlay=api;
let down=null;
document.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};},true);
document.addEventListener('click',e=>{const cell=e.target.closest?.('#board .cell');if(!cell||!model?.active||model.appMode!=='game'||down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>6)return;const key=cell.dataset.x+','+cell.dataset.y;const list=currentMap.get(key)||[];let panel=document.querySelector('#m1120TileDetails');if(!panel){panel=document.createElement('aside');panel.id='m1120TileDetails';panel.style.cssText='position:fixed;right:16px;top:100px;max-width:300px;z-index:9000;background:#111d26;color:#e5f3f4;border:1px solid #598c9f;border-radius:9px;padding:12px;box-shadow:0 4px 20px #0006';document.body.appendChild(panel);}panel.replaceChildren();const title=document.createElement('strong');title.textContent='전장 칸 · '+(Number(cell.dataset.x)+1)+'열 '+(Number(cell.dataset.y)+1)+'행';panel.append(title);for(const z of list){const line=document.createElement('p');line.textContent=label(z)+(z.active===false?' (미활성)':'');panel.append(line);}if(!list.length){const line=document.createElement('p');line.textContent='현재 표시된 칸 효과 없음';panel.append(line);}const close=document.createElement('button');close.textContent='닫기';close.onclick=()=>panel.remove();panel.append(close);});

document.addEventListener('pointerover',e=>{if(e.pointerType==='touch')return;focus=focusFrom(e.target);schedule();});
document.addEventListener('pointerout',e=>{focus=focusFrom(e.relatedTarget);schedule();});
document.addEventListener('focusin',e=>{focus=focusFrom(e.target);schedule();});
document.addEventListener('focusout',e=>{focus=focusFrom(e.relatedTarget);schedule();});
window.addEventListener('blur',()=>{focus={};schedule();});
})(globalThis);
