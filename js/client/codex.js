// M11-19 codex: one tablet-style browser, using the live roster, rules and shop preferences.
(function(root){'use strict';
function open(ctx){
 if(document.getElementById('liveCodex'))return;
 const {data,items,roster,esc,name,skin,portrait,itemIcon,itemStats,infusionIcon,infusions,infusionText,coefficientsHtml,terms:termText,fmt,focus,toggleFocus,timer}=ctx;
 const playable=roster.filter(r=>r.cost>0&&!r.pveOnly).sort((a,b)=>a.cost-b.cost||name(a).localeCompare(name(b),'ko'));
 const roles=Object.keys(data.roleRules),affs=[...new Set(playable.flatMap(r=>r.affiliations))].sort((a,b)=>a.localeCompare(b,'ko'));
 const allSynergies=[...roles,...affs], itemNames=[...items.baseNames,...Object.keys(items.all).filter(n=>!items.all[n].basic),'천상의 메아리',items.REMOVER];
 const previous=document.activeElement,dlg=document.createElement('div');dlg.id='liveCodex';dlg.className='live-codex-v3';
 dlg.innerHTML=`<section class="codex-window" role="dialog" aria-modal="true" aria-label="이리체스 도감">
 <header class="lc-header"><div class="lc-brand"><small>L.I.V.E.</small><h2>이리체스 도감</h2></div><span class="m1008-codex-round" data-m1008-codex-timer role="status" aria-live="off"></span><button type="button" data-codex-close aria-label="도감 닫기">닫기 ×</button></header>
 <nav aria-label="도감 분류" class="lc-nav" hidden><button type="button" data-codex-home>⌂ 도감 홈</button>${[['characters','실험체'],['items','아이템'],['synergy','시너지'],['infusion','인퓨전'],['focus','관심 시너지'],['terms','용어 사전']].map(([k,n])=>`<button type="button" data-codex-tab="${k}">${n}</button>`).join('')}</nav>
 <section class="lc-launcher" data-codex-launcher aria-label="도감 홈"><h3>무엇을 찾아볼까요?</h3><div class="lc-app-grid">${[['characters','실험체','♙','성급별 능력치와 스킬'],['items','아이템','◇','장비 효과와 조합'],['infusion','인퓨전','✦','단계별 효과'],['synergy','시너지','◎','역할과 소속'],['terms','용어 사전','▤','전투 용어와 규칙']].map(([id,label,icon,desc])=>`<button type="button" data-codex-tab="${id}"><span aria-hidden="true">${icon}</span><b>${label}</b><small>${desc}</small></button>`).join('')}</div></section><div class="lc-location" hidden><button type="button" data-codex-back hidden>‹ 이전</button><span data-codex-path>도감</span><span class="lc-count" data-codex-count aria-live="polite"></span></div>
 <div class="lc-tools" hidden><input type="search" data-codex-search aria-label="도감 검색" placeholder="이름 또는 효과 검색"><div data-codex-filter></div></div>
 <div class="lc-body" data-codex-body hidden><section class="lc-list" data-codex-list aria-label="도감 목록"></section><section class="lc-detail" data-codex-detail aria-label="선택 항목 상세"></section></div>
 <footer><span>현재 게임 데이터 · 성급별 기본 능력치 및 전투 계수</span><span>LIVE M11-19R</span></footer>
 </section>`;
 document.body.append(dlg);
 const win=dlg.querySelector('.codex-window'),search=dlg.querySelector('[data-codex-search]'),filters=dlg.querySelector('[data-codex-filter]'),body=dlg.querySelector('[data-codex-body]'),list=dlg.querySelector('[data-codex-list]'),detail=dlg.querySelector('[data-codex-detail]'),count=dlg.querySelector('[data-codex-count]');
 const initial=()=>({q:'',cost:'',role:'',aff:'',tier:'gray',kind:'all',material:'',selected:null,star:1,depth:0,detail:false,scroll:0});
 let home=true,current='items', states=Object.fromEntries(['characters','items','synergy','infusion','focus','terms'].map(t=>[t,initial()])),history=[],closing=false;
 const st=()=>states[current],titles={characters:'실험체',items:'아이템',synergy:'시너지',infusion:'인퓨전',focus:'관심 시너지',terms:'용어 사전'};
 const btn=(label,attrs='',cls='')=>`<button type="button" class="${cls}" ${attrs}>${label}</button>`;
 const selected=(id)=>st().selected===id?'true':'false';
 const opt=(val,options,field,caption)=>`<label>${caption}<select data-filter="${field}"><option value="">전체</option>${options.map(n=>`<option value="${esc(n)}" ${String(n)===String(val)?'selected':''}>${esc(n)}${field==='cost'?' 코스트':''}</option>`).join('')}</select></label>`;
 const segments=(field,options)=>`<div class="lc-segments">${options.map(([k,n])=>btn(esc(n),`data-filter-value="${esc(k)}" data-filter-key="${field}" aria-pressed="${String(st()[field]===k)}"`)).join('')}</div>`;
 const link=(tab,id,label=esc(id))=>btn(label,`data-cross="${tab}" data-id="${esc(id)}"`,'lc-link');
 const terms=text=>esc(data.normalize(text)).replace(/(\d+(?:\.\d+)?%|\d+(?:\.\d+)?초|\d+회|\d+중첩)/g,'<strong class="lc-value">$1</strong>').replace(/인접|적응형|고정 피해|불사|행동 불능/g,term=>btn(term,`data-cross="terms" data-id="${esc(term)}" title="${esc(data.definitions[term])}"`,'lc-inline-term'));
 const matches=value=>String(value).toLocaleLowerCase('ko-KR').includes(st().q.trim().toLocaleLowerCase('ko-KR'));
 const iconSafe=n=>n.startsWith('초월:')?`<span class="lc-item-fallback" aria-hidden="true">◇</span>`:itemIcon(n);
 const unitArt=(r,cls='lc-unit-art')=>portrait(r,cls);
 const unitTile=r=>btn(`${unitArt(r)}<span class="lc-unit-caption"><b>${esc(name(r))}</b><small>${esc(data.rolesFor(r).join(" / "))}</small></span><span class="lc-cost" data-cost-rank="${r.cost}">${r.cost} 코스트</span>`,`data-pick="${esc(r.id)}" aria-pressed="${selected(r.id)}" aria-label="${esc(name(r))} 상세"`,'lc-unit-tile');
 const itemTile=n=>btn(`${iconSafe(n)}<span>${esc(n)}</span>`,`data-pick="${esc(n)}" aria-pressed="${selected(n)}"`,'lc-item-tile');
 const synergyKind=n=>roles.includes(n)?'role':'affiliation';
 const synergyUnits=n=>playable.filter(r=>data.rolesFor(r).includes(n)||r.affiliations.includes(n));
 const focusMark=n=>focus.has(n)?'<span class="lc-watch-mark" aria-label="관심 지정">✓</span>':'';
 const syTile=n=>btn(`<span><b>${esc(n)}</b><small>${synergyKind(n)==='role'?'역할':'소속'} · ${synergyUnits(n).length}명</small></span>${focusMark(n)}<span class="lc-chevron">›</span>`,`data-pick="${esc(n)}" aria-pressed="${selected(n)}"`,'lc-synergy-tile');
 const infusionTile=c=>btn(`${infusionIcon(c.id,'lc-emblem')}<span>${esc(c.name)}</span>`,`data-pick="${esc(c.id)}" aria-pressed="${selected(c.id)}" data-tier="${esc(c.tier)}"`,'lc-infusion-tile');
 const section=(label,html,cls='lc-grid')=>html?`<h3 class="lc-section-title">${label}</h3><div class="${cls}">${html}</div>`:'';
 const empty='<div class="lc-empty">조건에 맞는 항목이 없습니다.</div>';
 const blank='<div class="lc-placeholder"><span>◈</span><h3>항목을 선택해 주세요</h3><p>목록에서 선택하면 상세 정보를 확인할 수 있습니다.</p></div>';
 function renderTools(){
  search.value=st().q;search.hidden=current==='terms';search.placeholder=current==='characters'?'실험체, 스킨, 역할, 소속 검색':current==='infusion'?'인퓨전 이름 또는 효과 검색':'이름 또는 효과 검색';
  filters.innerHTML=current==='characters'?opt(st().cost,[1,2,3],'cost','코스트')+opt(st().role,roles,'role','역할')+opt(st().aff,affs,'aff','소속'):current==='items'?segments('kind',[['all','전체'],['basic','기본'],['complete','완성'],['special','특수']])+(st().material?btn(esc(st().material)+' 조합 필터 ×','data-clear-material','lc-link'):''):current==='synergy'||current==='focus'?segments('kind',[['all','전체'],['role','역할'],['affiliation','소속'],['watch','관심']]):current==='infusion'?segments('tier',[['gray','1단계'],['blue','2단계'],['purple','3단계']]):'';
 }
 function visibleEntries(){
  const s=st();
  if(current==='characters')return playable.filter(r=>(!s.cost||String(r.cost)===s.cost)&&(!s.role||data.rolesFor(r).includes(s.role))&&(!s.aff||r.affiliations.includes(s.aff))&&matches([name(r),skin(r),...data.rolesFor(r),...r.affiliations,...Object.values(data.skillInfo[r.id]||{}).flat()].join(' ')));
  if(current==='items')return itemNames.filter(n=>{const it=items.all[n],kind=it.basic?'basic':it.materials?'complete':'special';return (s.kind==='all'||s.kind===kind)&&(!s.material||it.materials?.includes(s.material)||it.basic)&&matches([n,itemStats(n),data.ITEM_EFFECT_HINTS[n],...(it.materials||[])].join(' '))});
  if(current==='synergy'||current==='focus')return allSynergies.filter(n=>(s.kind==='all'||s.kind===synergyKind(n)||s.kind==='watch'&&focus.has(n))&&matches(n+' '+data.stagesFor(n).map(([,t])=>data.synergyText(n,t)).join(' ')));
  if(current==='infusion')return infusions.filter(c=>c.tier===s.tier&&matches([c.name,c.description,c.target,infusionText.summary(c),infusionText.explain(c)].join(' ')));
  return Object.keys(data.definitions);
 }
 function renderList(){
  const entries=visibleEntries();count.textContent=current==='focus'?`지정 ${focus.size}/3 · ${entries.length}개`:`${entries.length}개 항목`;
  if(current==='characters')list.innerHTML=[1,2,3].map(c=>section(c+' 코스트',entries.filter(r=>r.cost===c).map(unitTile).join(''),'lc-unit-grid')).join('')||empty;
  else if(current==='items')list.innerHTML=section('기본 재료',entries.filter(n=>items.all[n].basic).map(itemTile).join(''),'lc-item-grid')+section('완성 아이템',entries.filter(n=>items.all[n].materials).map(itemTile).join(''),'lc-item-grid')+section('특수 장비 및 도구',entries.filter(n=>!items.all[n].materials&&!items.all[n].basic).map(itemTile).join(''),'lc-item-grid')||empty;
  else if(current==='infusion')list.innerHTML=section(infusionText.stage(st().tier),entries.map(infusionTile).join(''),'lc-infusion-grid')||empty;
  else if(current==='synergy'||current==='focus')list.innerHTML=(current==='focus'?'<div class="lc-focus-intro">상점에 관심 표시할 시너지를 최대 3개 지정합니다. 등장 확률은 바뀌지 않습니다.</div>':'')+([['role','역할 시너지'],['affiliation','소속 시너지']].map(([k,t])=>section(t,entries.filter(n=>synergyKind(n)===k).map(syTile).join(''),'lc-synergy-grid')).join('')||empty);
  else list.innerHTML=entries.map(n=>btn(esc(n),`data-pick="${esc(n)}" aria-pressed="${selected(n)}"`,'lc-term-tile')).join('');
 }
 function characterDetail(id){
  const r=playable.find(r=>r.id===id);if(!r)return blank;
  const s=st(),stats={...data.baseStatsAt(r,s.star,id==='irem'?s.depth??0:undefined),range:r.baseStats.range};
  const info=data.skillInfo[id]||{},exact=data.detailFor(id,s.star);
  const statlabels={hp:'최대 체력',atk:'공격력',amp:'스킬 증폭',def:'방어력',as:'공격 속도',range:'사거리'};
  return `<div class="lc-profile">${unitArt(r,'lc-profile-art')}<div><small class="lc-eyebrow">${r.cost} 코스트</small><h2>${esc(name(r))}</h2><p class="lc-muted">${esc(skin(r))}</p><div class="lc-label">역할</div><div class="lc-pills">${data.rolesFor(r).map(n=>link('synergy',n)).join('')}</div><div class="lc-label">소속</div><div class="lc-pills">${r.affiliations.map(n=>link('synergy',n)).join('')||'없음'}</div><span class="lc-adaptive">${terms('적응형')} · ${r.main==='atk'?'공격력':'스킬 증폭'}</span></div></div>
  ${id==='irem'?segments('depth',[[0,'후열'],[2,'중열·전열']]):''}<div class="lc-stat-header"><h3>기본 능력치</h3><div class="lc-segments lc-stars" aria-label="성급 선택">${[1,2,3].map(n=>btn('★'.repeat(n)+` <small>${n}성</small>`,`data-star="${n}" aria-pressed="${n===s.star}"`)).join('')}</div></div>
  <div class="lc-stat-grid">${Object.entries(statlabels).map(([k,label])=>`<div data-stat="${k}" class="${k===r.main?'lc-main-stat':''}"><small>${label}</small><b>${fmt(stats[k],k==='as'?2:0)}</b></div>`).join('')}</div><small class="lc-muted">장비·팀 강화·배치·전투 버프 적용 전 기본 수치입니다.</small>
  ${['active','passive'].map(kind=>`<article class="lc-skill"><small>${kind==='active'?'액티브':'패시브'}</small><h3>${esc(info[kind]?.[0]||'없음')}</h3><p>${terms(exact?.[kind]?.[1]||data.starText(info[kind]?.[1]||'설명 없음',s.star))}</p></article>`).join('')}
  ${exact?'':`<article class="lc-skill"><h3>성급별 스킬 계수</h3>${coefficientsHtml(id,s.star)}</article>`}`;
 }
 function itemDetail(n){
  const it=items.all[n];if(!it)return blank;
  const hint=data.ITEM_EFFECT_HINTS[n]|| (it.tool?'장착된 장비를 분리해 인벤토리로 반환합니다.':it.purpleForge?'보라 인퓨전 초월 장비 제작 결과입니다.':'별도 고유 효과가 없습니다.');
  return `<div class="lc-item-profile">${iconSafe(n)}<div><small class="lc-eyebrow">${it.basic?'기본 재료':it.materials?'완성 아이템':'특수 장비 / 도구'}</small><h2>${esc(n)}</h2></div></div><article class="lc-skill"><h3>능력치</h3><p>${terms(itemStats(n)||'별도 기본 능력치 없음')}</p></article><article class="lc-skill"><h3>고유 효과</h3><p>${terms(hint)}</p></article>${it.materials?`<article class="lc-skill"><h3>조합 재료</h3><div class="lc-recipe">${it.materials.map(m=>link('items',m,iconSafe(m)+'<span>'+esc(m)+'</span>')).join('<b>+</b>')}</div></article>`:''}${it.basic?`<article class="lc-skill"><h3>이 재료로 만들 수 있는 아이템</h3>${btn('조합 가능한 장비만 보기','data-material="'+esc(n)+'"','lc-link')}<div class="lc-recipe-grid">${itemNames.filter(x=>items.all[x].materials?.includes(n)).map(x=>link('items',x,iconSafe(x)+'<span>'+esc(x)+'</span>')).join('')}</div></article>`:''}`;
 }
 function synergyDetail(n){
  if(!allSynergies.includes(n))return blank;
  return `<header class="lc-detail-head"><div><small class="lc-eyebrow">${synergyKind(n)==='role'?'역할 시너지':'소속 시너지'}</small><h2>${esc(n)}</h2></div>${btn(focus.has(n)?'✓ 관심 해제':'＋ 관심 지정',`data-watch="${esc(n)}" aria-pressed="${focus.has(n)}" ${!focus.has(n)&&focus.size>=3?'disabled title="최대 3개 지정 가능"':''}`,'lc-watch')}</header>
  ${data.stagesFor(n).map(([label,tier])=>`<article class="lc-skill"><small>${esc(label)}</small><p>${terms(data.synergyText(n,tier))}</p></article>`).join('')}
  <h3>관련 실험체 · ${synergyUnits(n).length}명</h3><div class="lc-related">${synergyUnits(n).map(r=>link('characters',r.id,unitArt(r,'lc-related-art')+'<span>'+esc(name(r))+' · '+r.cost+' 코스트</span>')).join('')}</div>`;
 }
 function infusionDetail(id){
  const c=infusions.find(x=>x.id===id);if(!c)return blank;
  return `<div class="lc-infusion-profile" data-tier="${esc(c.tier)}">${infusionIcon(c.id,'lc-emblem-lg')}<div><small class="lc-eyebrow">${esc(infusionText.stage(c.tier))} · ${c.tier==='blue'?(c.targetType==='role'?'역할 특화':'소속 특화'):'공통'}</small><h2>${esc(c.name)}</h2></div></div>
  ${c.target?`<div class="lc-pills">${link('synergy',c.target)}</div>`:''}<article class="lc-skill"><h3>효과</h3><p>${terms(infusionText.explain(c))}</p></article>${c.implemented===false?'<p>미구현 효과</p>':''}`;
 }
 function renderDetail(){
  const id=st().selected;
  detail.innerHTML=!id?blank:current==='characters'?characterDetail(id):current==='items'?itemDetail(id):current==='synergy'||current==='focus'?synergyDetail(id):current==='infusion'?infusionDetail(id):`<small class="lc-eyebrow">공통 용어</small><h2>${esc(id)}</h2><article class="lc-skill"><p>${esc(data.definitions[id]||'')}</p></article>`;
  body.classList.toggle('lc-detail-open',st().detail&&!!id);
  dlg.querySelector('[data-codex-back]').hidden=!(history.length||st().detail);
  dlg.querySelector('[data-codex-path]').textContent=titles[current]+(id?' / '+(current==='characters'?name(playable.find(r=>r.id===id)):current==='infusion'?infusions.find(c=>c.id===id)?.name:id):'');
 }
 function refresh({tools=false,keepDetail=false}={}){
  const ls=list.scrollTop,ds=detail.scrollTop;if(tools)renderTools();renderList();renderDetail();list.scrollTop=ls;if(keepDetail)detail.scrollTop=ds;
  dlg.querySelectorAll('[data-codex-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.codexTab===current);b.setAttribute('aria-pressed',String(b.dataset.codexTab===current))});
 }
 function showHome(){home=true;st().scroll=list.scrollTop;history=[];dlg.classList.add('lc-home');dlg.querySelector('[data-codex-launcher]').hidden=false;for(const el of dlg.querySelectorAll('.lc-nav,.lc-location,.lc-tools,.lc-body'))el.hidden=true;dlg.querySelector('[data-codex-launcher] button').focus({preventScroll:true});}
 function switchTab(tab,id=null,cross=false){
  const wasHome=home;if(home){home=false;dlg.classList.remove('lc-home');dlg.querySelector('[data-codex-launcher]').hidden=true;for(const el of dlg.querySelectorAll('.lc-nav,.lc-location,.lc-tools,.lc-body'))el.hidden=false;}
  if(cross){history.push({tab:current,state:{...st(),scroll:list.scrollTop},detailScroll:detail.scrollTop});states[tab]={...initial(),tier:tab==='infusion'?infusions.find(c=>c.id===id)?.tier||'gray':'gray'};}
  else history=[];
  if(!wasHome)st().scroll=list.scrollTop;current=tab;
  if(id){st().selected=id;st().detail=true;}
  refresh({tools:true});list.scrollTop=st().scroll;detail.scrollTop=0;
  if(cross)detail.querySelector('button')?.focus({preventScroll:true});
 }
 function back(){
  if(history.length){const prev=history.pop();current=prev.tab;states[current]=prev.state;refresh({tools:true});list.scrollTop=prev.state.scroll;detail.scrollTop=prev.detailScroll;}
  else{st().detail=false;renderDetail();list.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});}
 }
 function pick(id){
  st().selected=id;st().detail=true;st().star=1;if(current==='items'&&items.all[id]?.basic){st().material=id;st().kind='all';refresh({tools:true});}else refresh();detail.scrollTop=0;
  if(matchMedia('(max-width: 720px)').matches)dlg.querySelector('[data-codex-back]').focus({preventScroll:true});else list.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
 }
 function close(){if(closing)return;closing=true;clearInterval(tick);document.removeEventListener('keydown',keyDown,true);
  const done=()=>{dlg.remove();if(previous?.isConnected)previous.focus({preventScroll:true});};
  if(root.LIVEHudMotion?.togglePanel)root.LIVEHudMotion.togglePanel(win,true,done);else done();
 }
 function keyDown(ev){
  if(ev.key==='Escape'){ev.preventDefault();ev.stopPropagation();if(!home&&(history.length||st().detail&&matchMedia('(max-width: 720px)').matches))back();else if(!home)showHome();else close();}
  else if(ev.key==='Tab'){const nodes=[...win.querySelectorAll('button:not([disabled]),input,select')].filter(n=>n.getClientRects().length&&!n.hidden);if(!nodes.length)return;const first=nodes[0],last=nodes.at(-1);if(ev.shiftKey&&(document.activeElement===first||!win.contains(document.activeElement))){ev.preventDefault();last.focus()}else if(!ev.shiftKey&&document.activeElement===last){ev.preventDefault();first.focus()}}
 }
 dlg.addEventListener('click',ev=>{
  if(ev.target===dlg){close();return}const b=ev.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-codex-close'))close();
  else if(b.hasAttribute('data-codex-back'))back();
  else if(b.hasAttribute('data-codex-home'))showHome();
  else if(b.dataset.codexTab)switchTab(b.dataset.codexTab);
  else if(b.dataset.cross)switchTab(b.dataset.cross,b.dataset.id,true);
  else if(b.dataset.pick)pick(b.dataset.pick);
  else if(b.dataset.star){st().star=Number(b.dataset.star);const scroll=detail.scrollTop;renderDetail();detail.scrollTop=scroll;detail.querySelector('[data-star="'+st().star+'"]')?.focus({preventScroll:true});}
  else if(b.dataset.watch){toggleFocus(b.dataset.watch);refresh({keepDetail:true});detail.querySelector('[data-watch]')?.focus({preventScroll:true});}
  else if(b.dataset.material){st().material=b.dataset.material;st().kind='all';st().q='';st().detail=false;refresh({tools:true});list.scrollTop=0;}
  else if(b.hasAttribute('data-clear-material')){st().material='';refresh({tools:true});}
  else if(b.dataset.filterKey==='depth'){st().depth=Number(b.dataset.filterValue);renderDetail();}
  else if(b.dataset.filterKey){st()[b.dataset.filterKey]=b.dataset.filterValue;st().detail=false;st().selected=null;refresh({tools:true});list.scrollTop=0;filters.querySelector('[data-filter-value="'+b.dataset.filterValue+'"]')?.focus({preventScroll:true});}
 });
 filters.addEventListener('change',ev=>{if(ev.target.dataset.filter){st()[ev.target.dataset.filter]=ev.target.value;st().selected=null;st().detail=false;refresh();list.scrollTop=0}});
 search.addEventListener('input',()=>{st().q=search.value;st().selected=null;st().detail=false;refresh();list.scrollTop=0});
 document.addEventListener('keydown',keyDown,true);
 const update=()=>{if(!dlg.isConnected){clearInterval(tick);document.removeEventListener('keydown',keyDown,true);return}const t=timer();const el=dlg.querySelector('[data-m1008-codex-timer]');el.textContent=t.text;el.classList.toggle('urgent',t.urgent)};
 const tick=setInterval(update,500);update();showHome();root.LIVEHudMotion?.appear(win);
}
root.LIVECodex=Object.freeze({open});
})(globalThis);
