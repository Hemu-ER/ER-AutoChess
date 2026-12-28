'use strict';
// M8-01: account -> 2~8 player room -> server-controlled combat round and special scheduling.
(()=>{
  // Lobby styles are bundled into css/lobby.css and loaded by index.html.
  let lastFarmReportRound=0,roomTab='create',roomFilter='all',roomDirectory=[],pendingPrivateRoom=null;
  let session=sessionStorage.getItem('live_session')||'',username='',nickname='',token='',playerId='',room=null,events=null,poller=null,lastTeam='',openedGame=false,clock=null,lastGameVersion=0;
  const $=s=>document.querySelector(s), safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  document.body.classList.add('live-gated');
  const gate=document.createElement('section');gate.id='liveGate';gate.innerHTML=`<div class="live-gate-card m11-gate"><header class="m11-top"><div class="m11-brand">LIVE</div><div class="m11-topright"><span class="m11-status">연구 단말기</span><button id="m11Settings">환경설정</button></div></header><div class="m11-auth-layout"><div class="m11-auth-art"><div class="m11-display">LIVE</div><h1>연구 단말기</h1><p>새로운 실험을 시작하십시오.</p></div><div aria-label="계정 인증" class="m1009-panel" id="liveAuth">
<div class="m1009-section-head"><h2 id="authTitle">로그인</h2></div>
<label class="m1009-field">아이디<input autocomplete="username" id="authId" maxlength="20" placeholder="아이디 3자 이상"/></label>
<label class="m1009-field">비밀번호<input autocomplete="current-password" id="authPw" placeholder="비밀번호 8자 이상" type="password"/></label>
<div hidden="" id="registerFields"><label class="m1009-field">닉네임<input id="authNickname" maxlength="16" placeholder="사용할 닉네임 (2~16자)"/></label></div>
<div class="m1009-auth-actions"><button class="live-primary" id="authLogin">로그인</button><button id="authRegister" type="button">회원가입 화면</button><button hidden="" id="authBack" type="button">로그인으로 돌아가기</button></div>
<small class="m1009-fineprint">계정 정보는 접속한 서버에 저장됩니다.</small>
</div></div><div class="m1009-panel" hidden="" id="liveRooms"><div class="m11-shell"><main class="m11-main"><div class="m11-heading"><div><button id="m11Home" type="button" hidden>‹ 연구실 복귀</button><h1 id="m11PageTitle">개인 연구실</h1></div><span class="m11-status">● 연구원 접속 중</span></div><div class="m11-home-grid"><div class="m1110-identity"><span class="m1110-avatar" aria-hidden="true"><svg viewBox="0 0 64 64"><circle cx="32" cy="21" r="12" fill="currentColor"/><path d="M8 58v-6a24 24 0 0 1 48 0v6Z" fill="currentColor"/></svg></span><div><strong id="idDisplayName"></strong><small>연구원</small></div></div><section class="m1108-subject" aria-label="대표 실험체 미지정" data-empty="true"><div class="m1109-depth" aria-hidden="true"></div><div class="m1108-subject-halo" aria-hidden="true"></div><div class="m1108-subject-platform" aria-hidden="true"><i></i></div><img class="m1108-subject-art" alt="대표 실험체" hidden draggable="false"><div class="m1108-subject-caption"><div class="m1108-subject-name"></div><div class="m1108-subject-type">대표 실험체</div></div></section><section class="m11-hero m1110-terminal" aria-label="연구실 메뉴"><div class="m1110-menu"><button type="button" class="live-primary m1110-tile m1110-start" id="m11Create"><span>실험 개시</span><i aria-hidden="true">↗</i><small>실험실 개설</small></button><button type="button" class="m1110-tile m1110-join" id="m11Join"><span>실험실 참가</span><i aria-hidden="true">→</i></button><button type="button" class="m1110-tile" id="m1110Profile"><span>프로필</span><i aria-hidden="true">◉</i></button><button type="button" class="m1110-tile" id="m1110Record"><span>연구 기록</span><i aria-hidden="true">▤</i></button><button type="button" class="m1110-tile" id="m1112Training"><span>기초훈련</span><small>실험의 기본 조작 익히기</small></button><button type="button" class="m1110-tile m1110-future" disabled><span>업적 · 수집품</span><small>개발 예정</small></button></div></section></div><section class="m11-panel m11-work" id="m11Work"><section id="m1110ProfilePage" class="m1110-detail" hidden><div class="m1110-profile-head"><span class="m1110-avatar" aria-hidden="true"><svg viewBox="0 0 64 64"><circle cx="32" cy="21" r="12" fill="currentColor"/><path d="M8 58v-6a24 24 0 0 1 48 0v6Z" fill="currentColor"/></svg></span><div><h2 id="liveAccount"></h2><p>연구원</p><button disabled>프로필 사진 변경 · 개발 예정</button></div></div><div class="m1009-nickname-row"><label class="m1009-field">닉네임<input aria-label="닉네임 변경" id="liveNickname" maxlength="16" placeholder="닉네임 변경 (2~16자)"/></label><button id="liveNicknameSave">변경</button></div><div class="m1110-profile-future"><button disabled>연구원 성장 <small>개발 예정</small></button><details class="m1112-subject-select"><summary>대표 실험체 변경 · <b id="m1112RepresentativeLabel">미지정</b></summary><input class="m1112-subject-search" id="m1112SubjectSearch" type="search" placeholder="실험체 검색" aria-label="실험체 검색"><div id="m1112SubjectChoices" class="m1112-subject-choices"></div></details></div><button id="liveLogout" type="button">로그아웃</button></section><section id="m1110RecordPage" class="m1110-detail" hidden><div class="research-stats"><div>완료한 실험 <b id="researchMatches">—</b></div><div>승리 <b id="researchWins">—</b></div></div><h2>최근 연구 기록</h2><div id="researchHistory" class="research-history" aria-live="polite"></div></section><div id="m11Forms"><section aria-label="실험실 개설" id="m1009CreatePanel">
<div class="m1112-create-head"><h2>실험 조건 설정</h2><small>최대 8명</small></div>
<div class="m1112-create-group"><label class="m1009-field">방 제목<input id="liveRoomTitle" maxlength="32" placeholder="방 제목 (최대 32자)"/></label>
</div>
<div class="m1112-create-group"><label>참가 정원</label><p class="m1113-room-capacity">최대 8명 · 2명 이상부터 시작 · 빈 슬롯에 AI 추가 가능</p></div>
<label class="m1009-field m1112-native">방 공개 방식<select id="liveRoomAccess"><option value="public">공개 방 · 비밀번호 없이 입장</option><option value="private">비밀번호 방 · 비밀번호를 알아야 입장</option></select></label>
<div class="m1112-create-group"><label>접속 권한</label><div class="m1112-access-options" id="m1112AccessChoices"><button type="button" data-access="public" aria-pressed="true">공개 실험실</button><button type="button" data-access="private" aria-pressed="false">비밀번호 실험실</button></div></div>
<label class="m1009-field" hidden="" id="livePrivateCreateFields">방 비밀번호<input autocomplete="new-password" id="liveRoomPassword" maxlength="12" minlength="4" placeholder="비밀번호 4~12자" type="password"/></label>
<p class="m1009-hint" id="m1112AccessHint">연구원 누구나 목록에서 참가할 수 있습니다.</p>
<button class="live-primary m1009-full-action" id="liveCreate">실험실 개설</button>
</section><section aria-label="실험실 목록" hidden="" id="m1009BrowsePanel">
<div class="m910-room-browser"><div class="m910-room-browser-head"><b>참가 가능한 대기실</b><button id="liveRoomRefresh" type="button">새로고침 ↻</button></div>
<div aria-label="방 필터" class="m1009-browse-filters" role="group"><button aria-pressed="true" data-m1009-filter="all" type="button">전체</button><button aria-pressed="false" data-m1009-filter="public" type="button">공개</button><button aria-pressed="false" data-m1009-filter="private" type="button">비밀번호</button></div>
<div aria-live="polite" class="m910-room-results" id="livePublicRooms" role="list">방 목록을 확인하는 중입니다.</div></div>
</section></div></section></main></div></div><div class="m1009-panel" hidden="" id="liveWaiting"><main class="m11-wait session-deck"><div class="session-head"><div><div id="m11WaitTitle"><h2 id="liveRoomName"></h2></div></div><div class="session-meta"><div id="m11Access"><div class="m1009-room-state" id="m1009RoomAccessState"></div></div><div id="m11Capacity"></div><button id="liveLeave">‹ 연구실 복귀</button></div></div><div class="session-stage"><div class="session-core"><div class="core-label">준비 상태</div><div class="core-meter" id="sessionMeter">00 / 00</div><div class="core-caption" id="sessionCaption">연구원 접속 대기</div></div><div class="m11-wait-grid"><section><div class="m11-roster-head"><h2>참가 연구원</h2><span id="m11ReadyCount"></span></div><div id="m11Slots"><div aria-label="대기실 참가 슬롯" class="m1019-slots" id="liveMemberList"></div></div></section></div></div><div class="m11-wait-footer" id="m11WaitActions"><div class="session-tools"><span class="m11-kicker">참가자 관리</span><div id="m11Bots"><div class="m1019-bot-tools" hidden="" id="m1019BotTools"><button id="m1019AddBot" type="button">+ AI 봇 추가</button><small>방장 전용</small></div></div></div><div class="session-help"><p class="live-help">전원 준비 후 방장이 실험을 개시합니다.</p><div class="session-progress"><i id="sessionProgress"></i></div></div><div class="live-line"><button class="live-primary" id="liveReady">준비하기</button><button hidden="" id="liveStart">실험 개시</button></div></div></main></div><div class="m1009-password-mask" hidden="" id="m1009PasswordDialog"><div aria-labelledby="m1009PasswordTitle" aria-modal="true" class="m1009-password-card" role="dialog"><h2 id="m1009PasswordTitle">비밀번호 방 입장</h2><p id="m1009PasswordRoomName"></p><label class="m1009-field">방 비밀번호<input autocomplete="off" id="m1009JoinPassword" maxlength="12" minlength="4" placeholder="비밀번호 4~12자" type="password"/></label><p class="m1009-dialog-error" hidden="" id="m1009PasswordError" role="alert"></p><div class="live-line"><button id="m1009CancelPassword" type="button">취소</button><button class="live-primary" id="m1009ConfirmPassword" type="button">입장하기</button></div></div></div><div class="m11-bottom"><p id="liveNotice" role="status"></p><span class="m1109-build">M11-15</span></div></div>`;document.body.appendChild(gate);
  const dock=document.createElement('aside');dock.id='liveGameChat';dock.hidden=true;dock.innerHTML=`<div class="live-chat-head" data-drag-handle><b>채팅</b><span id="liveGameMembers"></span><button type="button" class="live-chat-toggle" aria-label="채팅 접기">−</button></div><div class="live-chat-body"><div id="liveMessages" class="live-chat-log"></div><div class="live-chat-send"><input id="liveChatInput" maxlength="240" placeholder="채팅 입력"><button id="liveSend">전송</button></div></div>`;document.body.appendChild(dock);
  const teamDock=document.createElement('aside');teamDock.id='liveTeamChat';teamDock.hidden=true;teamDock.innerHTML=`<div class="live-chat-head" data-drag-handle><b>폭발물 해체 전용 채팅</b><button type="button" class="live-chat-toggle" aria-label="채팅 접기">−</button></div><div class="live-chat-body"><div id="liveTeamMessages" class="live-chat-log"></div><div class="live-chat-send"><input id="liveTeamChatInput" maxlength="240" placeholder="조원에게만 전송"><button id="liveTeamSend">전송</button></div></div>`;document.body.appendChild(teamDock);
  function makeMovable(panel){
    let drag=null;const head=panel.querySelector('[data-drag-handle]');
    head.addEventListener('pointerdown',e=>{if(e.button!==0||e.target.closest('button'))return;const r=panel.getBoundingClientRect();drag={x:e.clientX-r.left,y:e.clientY-r.top};head.setPointerCapture?.(e.pointerId);e.preventDefault()});
    head.addEventListener('pointermove',e=>{if(!drag)return;panel.style.left=Math.max(0,Math.min(window.innerWidth-70,e.clientX-drag.x))+'px';panel.style.top=Math.max(0,Math.min(window.innerHeight-50,e.clientY-drag.y))+'px';panel.style.right='auto';panel.style.bottom='auto'});
    for(const evt of ['pointerup','pointercancel','lostpointercapture'])head.addEventListener(evt,()=>drag=null);
    panel.querySelector('.live-chat-toggle').addEventListener('click',()=>{const collapsed=panel.classList.toggle('live-chat-collapsed');panel.querySelector('.live-chat-toggle').textContent=collapsed?'+':'−'});
  }
  const grip=document.createElement('div');grip.className='m1111-chat-resize';grip.setAttribute('aria-label','채팅창 높이 조절');grip.setAttribute('role','separator');grip.tabIndex=0;grip.setAttribute('aria-orientation','horizontal');dock.prepend(grip);
  let chatDrag=null,chatHeight=0;try{chatHeight=Number(localStorage.getItem('live_m1111_chat_height'))||0}catch{}
  function setChatHeight(n,save=false){chatHeight=Math.round(Math.max(110,Math.min(innerHeight*.48,n)));dock.style.setProperty('--m1111-chat-height',chatHeight+'px');grip.setAttribute('aria-valuenow',String(chatHeight));if(save)try{localStorage.setItem('live_m1111_chat_height',String(chatHeight))}catch{}}
  if(chatHeight)setChatHeight(chatHeight);grip.addEventListener('pointerdown',e=>{if(e.button!==0||dock.classList.contains('live-chat-collapsed'))return;e.preventDefault();chatDrag={id:e.pointerId,y:e.clientY,h:dock.getBoundingClientRect().height};grip.setPointerCapture(e.pointerId)});
  grip.addEventListener('pointermove',e=>{if(chatDrag?.id===e.pointerId)setChatHeight(chatDrag.h+chatDrag.y-e.clientY)});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])grip.addEventListener(type,e=>{if(chatDrag?.id===e.pointerId){chatDrag=null;setChatHeight(chatHeight,true)}});
  grip.addEventListener('keydown',e=>{if(!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();setChatHeight(dock.getBoundingClientRect().height+(e.key==='ArrowUp'?15:-15),true)});
  window.addEventListener('resize',()=>{if(chatHeight)setChatHeight(chatHeight)});
  dock.querySelector('.live-chat-head').removeAttribute('data-drag-handle');dock.querySelector('.live-chat-toggle').addEventListener('click',()=>{const collapsed=dock.classList.toggle('live-chat-collapsed');dock.querySelector('.live-chat-toggle').textContent=collapsed?'+':'−'});makeMovable(teamDock);
  function drawTeamChat(){const g=room?.game,active=g?.phase==='special'&&g.specialType==='experiment'&&g.experimentId==='bomb'&&!!g.bombTeamId;teamDock.hidden=!active;if(!active)return;$('#liveTeamMessages').innerHTML=(g.teamMessages||[]).map(m=>`<div><b>${safe(m.name)}</b>: ${safe(m.text)}</div>`).join('');$('#liveTeamMessages').scrollTop=$('#liveTeamMessages').scrollHeight}

  const notice=t=>{$('#liveNotice').textContent=t};
  // The end overlay uses the server's final result, not independently simulated HP.
  const endScreen=document.createElement('section');endScreen.id='liveMatchEnd';endScreen.hidden=true;
  endScreen.innerHTML='<div class="live-end-card"><h2 id="liveEndTitle"></h2><p id="liveEndText"></p><button id="liveEndLeave" class="live-primary">로비로 돌아가기</button></div>';
  document.body.appendChild(endScreen);
  $('#liveEndLeave').onclick=async()=>{const b=$('#liveEndLeave');if(b.disabled)return;b.disabled=true;try{await quitToLobby();notice('게임이 종료되었습니다. 새 방을 만들거나 참가할 수 있습니다.');}catch(e){$('#liveEndText').textContent=e.message||'퇴장에 실패했습니다. 다시 시도해 주십시오.';}finally{b.disabled=false;}};
  const defeatedBar=document.createElement('aside');defeatedBar.id='m1122Defeated';defeatedBar.hidden=true;
  defeatedBar.innerHTML='<b>탈락</b><span>남은 결투를 관전하거나 로비로 돌아갈 수 있습니다.</span><button type="button" class="live-primary">로비로 돌아가기</button><small role="status"></small>';
  document.body.appendChild(defeatedBar);
  defeatedBar.querySelector('button').onclick=async()=>{const b=defeatedBar.querySelector('button');if(b.disabled)return;b.disabled=true;try{await quitToLobby();defeatedBar.hidden=true}catch(e){defeatedBar.querySelector('small').textContent=e.message}finally{b.disabled=false}};
  function showMatchEnd(g){
   const defeated=openedGame&&!room?.training&&g&&g.phase!=='finished'&&room.players.some(p=>p.id===playerId&&g.hp[p.slot]<=0);defeatedBar.hidden=!defeated;

   if(room?.training||!g||g.phase!=='finished'||!openedGame){endScreen.hidden=true;return;}
   const slot=room?.players.find(p=>p.id===playerId)?.slot;
   const winner=Number.isInteger(g.winnerSlot)?g.winnerSlot:null;
   const draw=winner===null;
   $('#liveEndTitle').textContent=draw?'무승부':winner===slot?'승리':'패배';
   $('#liveEndText').textContent=g.endReason==='opponent_left'?'상대 플레이어가 나가 게임이 종료되었습니다.':draw?'생존자가 없어 무승부로 종료되었습니다.':winner===slot?'마지막까지 생존했습니다!':'상대 플레이어가 최후의 생존자입니다.';
   endScreen.hidden=false;window.LIVEClient?.syncGuard();
  }
  let registering=false;function authMode(isRegister){registering=isRegister;$('#authTitle').textContent=isRegister?'회원가입':'로그인';$('#registerFields').hidden=!isRegister;$('#authLogin').hidden=isRegister;$('#authRegister').textContent=isRegister?'계정 만들기':'회원가입 화면';$('#authBack').hidden=!isRegister;$('#authPw').autocomplete=isRegister?'new-password':'current-password'}
  async function api(action,data={}){const res=await fetch('/api/'+action,{method:'POST',headers:{'content-type':'application/json','x-live-token':token,'x-live-session':session},body:JSON.stringify({...data,session})});const obj=await res.json();if(!res.ok)throw Error(obj.error||'요청 실패');return obj}
  const display=(part)=>{
   const changed=gate.dataset.screen!==part;gate.dataset.screen=part;if(changed&&['auth','rooms'].includes(part))window.LIVEArrival?.(part);$('#liveAuth').hidden=part!=='auth';$('#liveRooms').hidden=part!=='rooms';$('#liveWaiting').hidden=part!=='waiting';
   if(part==='rooms'){m11Page('home');refreshProfile();}else closePrivateJoin();window.LIVEClient?.syncGuard();
  };
  function m11Page(page){const previous=gate.dataset.page;gate.dataset.page=page;$('#m11PageTitle').textContent=({home:'개인 연구실',create:'실험실 개설',browse:'실험실 목록',profile:'프로필',record:'연구 기록'})[page];$('#m11Home').hidden=page==='home';$('#m11Forms').hidden=!['create','browse'].includes(page);$('#m1110ProfilePage').hidden=page!=='profile';$('#m1110RecordPage').hidden=page!=='record';if(page==='record'||page==='profile')refreshProfile();if(previous!==page&&document.body.dataset.liveMotion!=='reduce'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const el=$(page==='home'?'.m11-home-grid':'.m11-work');el?._m1112Nav?.cancel();if(el?.animate)el._m1112Nav=el.animate([{opacity:.25,transform:'translateY(7px)'},{opacity:1,transform:'translateY(0)'}],{duration:220,easing:'cubic-bezier(.2,.7,.3,1)'});}}
  $('#m11Home').onclick=()=>m11Page('home');$('#m11Create').onclick=()=>{m11Page('create');showRoomTab('create')};$('#m11Join').onclick=()=>{m11Page('browse');showRoomTab('browse')};
  let trainingRecommendation=false;
  function maybeRecommendTraining(){if(!trainingRecommendation||!session||room||gate.dataset.screen!=='rooms'||document.querySelector('#live-intro:not(.live-exit)')||document.querySelector('#m1116Recommend'))return;const el=document.createElement('dialog');el.id='m1116Recommend';el.innerHTML='<div class="m1116-rec-head">LIVE / RESEARCH SYSTEM</div><h2>신규 연구원 등록 완료</h2><p>루미아섬 가상실험에 오신 것을 환영합니다. 원활한 실험 진행을 위해 기초훈련을 권장합니다.</p><p>실험체 영입, 편성, 인퓨전, 장비 및 결투를 직접 체험할 수 있습니다. 기초훈련은 로비에서 언제든 진행할 수 있습니다.</p><div class="m1116-rec-actions"><button data-recommend="start">기초훈련 시작</button><button data-recommend="later">나중에 진행</button></div><small role="status"></small>';document.body.append(el);const finish=async start=>{if(el.dataset.pending)return;el.dataset.pending='1';el.querySelectorAll('button').forEach(b=>b.disabled=true);try{await api('training-recommendation');trainingRecommendation=false;el.close();el.remove();if(start)await startTraining();}catch(e){el.dataset.pending='';el.querySelectorAll('button').forEach(b=>b.disabled=false);el.querySelector('[role=status]').textContent=e.message;}};el.querySelector('[data-recommend=start]').onclick=()=>finish(true);el.querySelector('[data-recommend=later]').onclick=()=>finish(false);el.addEventListener('cancel',e=>{e.preventDefault();finish(false)});el.showModal();}
  window.addEventListener('live:intro-exit',()=>setTimeout(maybeRecommendTraining,300));
  async function startTraining(){if(room||!session)return;const b=$('#m1112Training');if(b.disabled)return;b.disabled=true;try{connectMatch(await api('training-create'));if(trainingRecommendation){await api('training-recommendation');trainingRecommendation=false;}}catch(e){notice(e.message);}finally{b.disabled=false;}}
  $('#m1112Training').onclick=startTraining;
  $('#m1110Profile').onclick=()=>m11Page('profile');$('#m1110Record').onclick=()=>m11Page('record');
  $('#m11Settings').onclick=()=>{if(typeof window.LIVEOpenSettings==='function')window.LIVEOpenSettings();else notice('게임 환경설정은 실제 클라이언트에서 확인할 수 있습니다.');};
  function showRoomTab(tab){
   roomTab=tab==='browse'?'browse':'create';if(gate.dataset.page!=='home')m11Page(roomTab);
   for(const key of ['create','browse']){
    const active=roomTab===key;$('#m1009'+(key==='create'?'Create':'Browse')+'Panel').hidden=!active;
   }
   if(roomTab==='browse'&&session&&!$('#liveRooms').hidden)refreshPublicRooms();
  }
  function closePrivateJoin(){pendingPrivateRoom=null;$('#m1009PasswordDialog').hidden=true;$('#m1009JoinPassword').value='';$('#m1009PasswordError').hidden=true;$('#m1009PasswordError').textContent='';}
  $('#m1009CancelPassword').onclick=closePrivateJoin;
  $('#m1009PasswordDialog').addEventListener('click',e=>{if(e.target.id==='m1009PasswordDialog')closePrivateJoin()});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#m1009PasswordDialog').hidden)closePrivateJoin()});
  function renderRoomDirectory(){
   const list=$('#livePublicRooms'),visible=roomDirectory.filter(r=>roomFilter==='all'||(roomFilter==='public'?r.isPublic:!r.isPublic));
   list.innerHTML=visible.length?visible.map(r=>`<article class="m910-room-result" role="listitem"><span><b>${safe(r.name)}</b><small>${r.isPublic?'공개 방':'🔒 비밀번호 방'} · ${safe(r.hostName)} · ${r.playerCount}/${r.maxPlayers}명</small></span><button type="button" data-room-id="${safe(r.roomId)}">${r.isPublic?'입장하기':'비밀번호 입력'}</button></article>`).join(''):'<p>현재 조건에 맞는 대기실이 없습니다. 다른 필터를 선택하거나 새 방을 만들어 주십시오.</p>';
  }
  $('#m1009BrowsePanel').addEventListener('click',e=>{const b=e.target.closest('[data-m1009-filter]');if(!b)return;roomFilter=b.dataset.m1009Filter;document.querySelectorAll('[data-m1009-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));renderRoomDirectory()});
  function openPrivateJoin(r){pendingPrivateRoom=r.roomId;$('#m1009PasswordRoomName').textContent=r.name;$('#m1009PasswordDialog').hidden=false;$('#m1009JoinPassword').value='';$('#m1009PasswordError').hidden=true;$('#m1009PasswordError').textContent='';$('#m1009JoinPassword').focus()}
  $('#m1009ConfirmPassword').onclick=async()=>{if(!pendingPrivateRoom)return;const password=$('#m1009JoinPassword').value;const roomId=pendingPrivateRoom;if(password.length<4||password.length>12){$('#m1009PasswordError').textContent='비밀번호는 4~12자로 입력하십시오.';$('#m1009PasswordError').hidden=false;return;}try{connectMatch(await api('join',{roomId,password}));closePrivateJoin()}catch(e){notice(e.message);$('#m1009PasswordError').textContent=e.message;$('#m1009PasswordError').hidden=false;$('#m1009JoinPassword').focus();$('#m1009JoinPassword').select()}};
  $('#m1009JoinPassword').addEventListener('keydown',e=>{if(e.key==='Enter')$('#m1009ConfirmPassword').click()});
  $('#liveRoomAccess').addEventListener('change',()=>{const privateRoom=$('#liveRoomAccess').value==='private';$('#livePrivateCreateFields').hidden=!privateRoom;$('#liveRoomPassword').required=privateRoom;if(!privateRoom)$('#liveRoomPassword').value='';});

  function syncCreate(){const access=$('#liveRoomAccess').value;$('#m1112AccessChoices').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.access===access)));$('#m1112AccessHint').textContent=access==='private'?'목록에는 잠금 표시가 나타나며 비밀번호를 입력해야 참가할 수 있습니다.':'연구원 누구나 목록에서 참가할 수 있습니다.';}
  $('#m1112AccessChoices').onclick=e=>{const b=e.target.closest('[data-access]');if(b){$('#liveRoomAccess').value=b.dataset.access;$('#liveRoomAccess').dispatchEvent(new Event('change'));}};
  $('#liveRoomAccess').addEventListener('change',syncCreate);syncCreate();
  let roomListBusy=false;
  async function refreshPublicRooms(){
   if(roomListBusy||!session||$('#liveRooms').hidden||roomTab!=='browse')return;
   roomListBusy=true;const list=$('#livePublicRooms');
   try{const response=await api('rooms');roomDirectory=response.rooms||[];renderRoomDirectory();}
   catch(e){list.textContent='방 목록을 불러오지 못했습니다: '+e.message}finally{roomListBusy=false}
  }
  setInterval(()=>{if(session&&!$('#liveRooms').hidden&&gate.dataset.page==='browse')refreshPublicRooms()},6000);
  $('#liveRoomRefresh').onclick=refreshPublicRooms;
  $('#livePublicRooms').addEventListener('click',e=>{const b=e.target.closest('[data-room-id]');if(!b)return;const roomEntry=roomDirectory.find(r=>r.roomId===b.dataset.roomId);if(!roomEntry)return;if(!roomEntry.isPublic)openPrivateJoin(roomEntry);else join('join',{roomId:roomEntry.roomId});});
  let profileEpoch=0;
  const representativeRoster=ERRoster.roster.filter(r=>r.implemented&&!r.pveOnly&&r.cost>=1&&r.cost<=3);
  let currentRepresentative=null,representativeBusy=false;
  function paintRepresentative(id){
   const r=representativeRoster.find(x=>x.id===id);currentRepresentative=r?.id||null;
   const subject=$('.m1108-subject'),art=$('.m1108-subject-art');subject.dataset.empty=String(!r);subject.setAttribute('aria-label',r?'대표 실험체 '+displayName(r):'대표 실험체 미지정');art.hidden=!r;
   if(r){art.src=r.asset.sd;art.alt=displayName(r)+' 전신 일러스트';}else art.removeAttribute('src');
   $('.m1108-subject-name').textContent=r?displayName(r):'';$('#m1112RepresentativeLabel').textContent=r?displayName(r):'미지정';paintSubjectChoices();
  }
  function paintSubjectChoices(){const q=$('#m1112SubjectSearch').value.trim().toLowerCase(),list=$('#m1112SubjectChoices');const choices=representativeRoster.filter(r=>!q||`${displayName(r)} ${r.name} ${r.id}`.toLowerCase().includes(q));list.innerHTML=`<button type="button" data-representative="" aria-pressed="${!currentRepresentative}">미지정</button>`+choices.map(r=>`<button type="button" data-representative="${safe(r.id)}" aria-pressed="${currentRepresentative===r.id}"><img loading="lazy" src="${safe(r.asset.sd)}" alt=""><span>${safe(displayName(r))}</span></button>`).join('');if(representativeBusy)list.querySelectorAll('button').forEach(b=>b.disabled=true);}
  $('#m1112SubjectSearch').oninput=paintSubjectChoices;
  $('#m1112SubjectChoices').onclick=async e=>{const b=e.target.closest('[data-representative]');if(!b||representativeBusy)return;representativeBusy=true;paintSubjectChoices();const epoch=++profileEpoch;try{const j=await api('profile-representative',{characterId:b.dataset.representative||null});if(epoch===profileEpoch){paintProfile(j.profile);notice('대표 실험체를 변경했습니다.');}}catch(err){notice(err.message);}finally{representativeBusy=false;paintSubjectChoices();}};
  function matchMarkup(match){
   const rank=match.reason==='forfeit'?'포기':Number.isInteger(match.rank)?`${match.rank}위`:match.outcome==='win'?'승리':match.outcome==='draw'?'무승부':'패배';
   const date=new Date(match.endedAt).toLocaleString('ko-KR',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
   const detail=Array.isArray(match.lineup),result=match.reason==='forfeit'?'forfeit':match.outcome;
   const lineup=detail?match.lineup.map(u=>{const r=ERRoster.byId[u.characterId],name=r?displayName(r):u.characterId;return `<div class="m1112-unit" title="${safe(name)}"><div class="m1112-unit-art">${r?.asset?.sd?`<img loading="lazy" src="${safe(r.asset.sd)}" alt="${safe(name)}">`:''}<span class="m1112-stars">${'★'.repeat(Math.min(4,Math.max(0,Number(u.star)||0)))}</span></div><span class="m1112-unit-name">${safe(name)}</span><div class="m1112-gear">${(u.items||[]).map(n=>`<img loading="lazy" src="${safe(itemIcon(n))}" alt="${safe(n)}" title="${safe(n)}">`).join('')}</div></div>`}).join('')||'<small>편성 없음</small>':'<small>편성 정보 미기록</small>';
   const syn=Array.isArray(match.synergies)?match.synergies.map(x=>`<span title="${safe(x.kind==='role'?'활성 역할':'소속 시너지')}">${safe(x.name)} ${x.kind==='role'?`활성 ${x.count}명`:`${x.tier}단계`}</span>`).join('')||'<small>활성 시너지 없음</small>':'<small>시너지 정보 미기록</small>';
   const names=Array.isArray(match.participantNames)?match.participantNames.map(p=>`<span class="${p.slot===match.slot?'own':''}">${safe(p.nickname)}${p.isBot?' · AI':''}${p.slot===match.slot?' · 나':''}</span>`).join(''):'<small>참가자 닉네임 미기록</small>';
   return `<details class="m1112-match" data-match="${safe(match.matchId||'')}" data-outcome="${safe(result||'')}"><summary><strong class="m1112-rank">${safe(rank)}</strong><span class="m1112-match-meta"><span>${safe(date)}</span><span>${safe(match.round??'—')}라운드 · ${safe(match.participants??'—')}명</span>${match.reason==='disconnected'?'<small>연결 종료</small>':''}</span><div class="m1112-lineup">${lineup}</div><span aria-hidden="true">▾</span></summary><div class="m1112-match-extra"><b>활성 시너지${match.synergyBasis==='formation'?' · 최종 편성 기준':match.synergyBasis==='combat'?' · 실제 전투 기준':''}</b><div class="m1112-synergies">${syn}</div>${match.teamMastery?`<b>팀 강화 · Lv.${safe(match.mastery)}</b><div class="m1112-synergies"><span>${safe(window.LIVEMasteryUI.summary(match.teamMastery))}</span></div>`:""}<b>참가 연구원</b><div class="m1112-participants">${names}</div>${!detail?'<small>이전 버전의 기록입니다. 저장하지 않았던 정보는 복원할 수 없습니다.</small>':''}</div></details>`;
  }
  function paintProfile(profile){
   $('#researchMatches').textContent=profile?.matches??0;$('#researchWins').textContent=profile?.wins??0;paintRepresentative(profile?.representative);
   const history=$('#researchHistory'),open=new Set([...history.querySelectorAll('details[open]')].map(x=>x.dataset.match));
   history.innerHTML=(profile?.recent||[]).map(matchMarkup).join('')||'<span class="m1108-no-history">아직 완료한 실험이 없습니다.</span>';
   history.querySelectorAll('details').forEach(x=>x.open=open.has(x.dataset.match));
  }
  function setIdentity(j){username=j.username;nickname=j.nickname||j.username;$('#liveAccount').textContent=nickname;$('#liveNickname').value=nickname;$('#idDisplayName').textContent=nickname;++profileEpoch;paintProfile(j.profile);$('#m1112Training small').textContent=j.profile?.training?.completed?'기초훈련 완료':'실험의 기본 조작 익히기';trainingRecommendation=!!j.profile?.training?.recommendation;}
  function refreshProfile(){const epoch=profileEpoch;if(!session)return;api('profile').then(j=>{if(epoch===profileEpoch&&!representativeBusy)paintProfile(j.profile)}).catch(e=>console.warn('연구원 정보 갱신 실패:',e.message));}
  let lastRosterMarkup='';
  function showRoom(){
   if(!room)return;display('waiting');
   $('#liveRoomName').textContent=(room.displayName||'대기실')+' · '+room.players.length+'/'+room.maxPlayers+'명';
   $('#m1009RoomAccessState').textContent=room.isPublic?'공개 대기실':'비밀번호로 보호된 대기실';
   const own=room.players.find(p=>p.id===playerId),host=own?.id===room.hostPlayerId;
   const slots=Array.from({length:room.maxPlayers},(_,i)=>room.players.find(p=>p.slot===i));
   const roster=$('#liveMemberList');roster.dataset.capacity=room.maxPlayers;
   const sigil='<span class="m1110-avatar" aria-hidden="true"><svg viewBox="0 0 64 64"><circle cx="32" cy="21" r="12" fill="currentColor"/><path d="M8 58v-6a24 24 0 0 1 48 0v6Z" fill="currentColor"/></svg></span>';
   const botSigil='<svg viewBox="0 0 140 140" aria-hidden="true"><path d="M70 13 119 42V98L70 127 21 98V42Z" fill="none" stroke="currentColor"/><path d="M44 45H96V91H44Z M35 55H44V81H35Z M96 55H105V81H96Z M70 45V31" fill="none" stroke="currentColor" stroke-width="2"/><path d="M54 62H64M76 62H86M56 79H84" stroke="currentColor" stroke-width="4"/></svg>';
   const markup=slots.map((p,i)=>{const slot=String(i+1).padStart(2,'0');const css=`--yaw:${i%2? -5:5}deg`;if(!p)return `<div class="m1019-slot m1019-slot-empty" style="${css}"><div class="seat-empty-ring"></div><span class="seat-empty-label">${slot} / 미접속</span></div>`;const own=p.id===playerId,isHost=p.id===room.hostPlayerId,ready=p.ready&&p.connected;return `<div class="m1019-slot ${p.isBot?'m1019-slot-bot':''} ${own?'m11-own':''} ${ready?'m11-ready':''} ${isHost?'seat-host':''}" data-finish="${p.isBot?'bot':'cyan'}" style="${css}"><div class="seat-card"><div class="seat-serial"><span>${slot}</span><span>${isHost?'방장':p.isBot?'AI':'연구원'}</span></div><div class="m11-slot-art">${p.isBot?botSigil:sigil}</div><div class="m1019-slot-person"><b>${safe(p.name)}</b><small>${own?'나':p.isBot?'AI 실험 참가자':'연구원'}</small></div><div class="seat-state"><i></i>${!p.connected?'연결 중':ready?'준비 완료':'준비 대기'}</div>${host&&p.isBot?`<button type="button" data-bot-remove="${safe(p.id)}" aria-label="${safe(p.name)} 제거" class="seat-remove">×</button>`:''}</div><div class="seat-plinth"></div></div>`}).join('');
   if(markup!==lastRosterMarkup||!roster.children.length){const focused=document.activeElement?.dataset?.botRemove;roster.innerHTML=markup;lastRosterMarkup=markup;if(focused)[...roster.querySelectorAll('[data-bot-remove]')].find(b=>b.dataset.botRemove===focused)?.focus();}
   const nReady=room.players.filter(p=>p.ready&&p.connected).length;$('#m11ReadyCount').textContent='준비 '+nReady+' / '+room.players.length;$('#m11Capacity').textContent='정원 '+room.maxPlayers+'명';$('#sessionMeter').textContent=String(nReady).padStart(2,'0')+' / '+String(room.players.length).padStart(2,'0');$('#sessionCaption').textContent=nReady===room.players.length&&room.players.length>=2?'실험 개시 가능':'동기화 대기 중';$('#sessionProgress').style.width=(100*nReady/Math.max(1,room.players.length))+'%';$('#liveWaiting').classList.toggle('session-synced',nReady===room.players.length&&room.players.length>=2);
   $('#m1019BotTools').hidden=!host;
   $('#m1019AddBot').disabled=room.players.length>=room.maxPlayers;
   $('#liveReady').textContent=own?.ready?'준비 취소':'준비 완료';
   const ready=room.players.length>=2&&room.players.every(p=>p.ready&&p.connected);
   $('#liveStart').textContent='실험 개시';$('#liveStart').hidden=!host;$('#liveStart').disabled=!ready;
   notice(ready?'모두 준비 완료! 방장이 게임을 시작할 수 있습니다.':'참가자가 모두 준비하면 시작할 수 있습니다.');
   if(room.started)openGame();
  }
  $('#m1019AddBot').onclick=async()=>{try{await api('bot-add')}catch(e){notice(e.message)}};
  $('#liveMemberList').addEventListener('click',async e=>{const button=e.target.closest('[data-bot-remove]');if(!button)return;try{await api('bot-remove',{botId:button.dataset.botRemove})}catch(err){notice(err.message)}});
  function drawChat(){if(!room)return;$('#liveGameMembers').textContent=room.players.length+'/'+room.maxPlayers;const log=$('#liveMessages'),atEnd=log.scrollHeight-log.scrollTop-log.clientHeight<24,oldTop=log.scrollTop;log.innerHTML=room.messages.map(m=>`<div>${m.system?'<i>시스템</i>':`<b>${safe(m.name)}</b>`}: ${safe(m.text)}</div>`).join('');log.scrollTop=atEnd?log.scrollHeight:oldTop;}
  function openGame(){if(openedGame)return;openedGame=true;lastFarmReportRound=0;lastGameVersion=0;document.body.classList.add('m1016-game-open');document.body.classList.remove('live-gated');gate.hidden=true;dock.hidden=false;drawTeamChat();if(typeof enterAppMode==='function')enterAppMode('game');drawChat();const apply=()=>{if(room?.game&&typeof window.LIVEApplyGame==='function')window.LIVEApplyGame(room.game,room.players.find(p=>p.id===playerId)?.slot||0,room.players);window.LIVETraining?.update(room,playerId);};apply();showMatchEnd(room.game);clock=setInterval(apply,250);}
  function disconnect(){window.LIVETraining?.close();lastFarmReportRound=0;lastGameVersion=0;document.body.classList.remove('m1016-game-open');window.LIVECombatVFX?.clear?.();endScreen.hidden=true;dock.hidden=true;teamDock.hidden=true;if(poller)clearInterval(poller);if(clock)clearInterval(clock);clock=null;poller=null;events?.close();events=null;token='';playerId='';room=null;lastTeam='';window.LIVEClient?.syncGuard();}
  function connectMatch(j){token=j.token;playerId=j.playerId;room=j.room;{const url=new URL(location.href);url.searchParams.delete('room');history.replaceState(null,'',url.pathname+url.search+url.hash);}showRoom();events=new EventSource('/api/events?token='+encodeURIComponent(token));const connection=events;events.addEventListener('state',e=>{if(events!==connection)return;const incoming=JSON.parse(e.data);if(incoming.roomId!==room?.roomId||incoming.revision<room.revision)return;room=incoming;window.LIVEClient?.syncGuard();if(openedGame){drawChat();drawTeamChat();if(room.game&&typeof window.LIVEApplyGame==='function')window.LIVEApplyGame(room.game,room.players.find(p=>p.id===playerId)?.slot||0,room.players);window.LIVETraining?.update(room,playerId);showMatchEnd(room.game)}else showRoom()});events.onerror=()=>notice('서버 연결 재시도 중…');}
  async function join(action,payload){try{connectMatch(await api(action,payload));}catch(e){notice(e.message)}}
  async function recoverMatch(){try{const r=await api('rejoin');connectMatch(r);}catch(e){if(e.message!=='복귀할 참가 중인 방이 없습니다.')console.warn('경기 복귀 실패:',e.message)}}

  async function logIn(action){try{const j=await api(action,{username:$('#authId').value,password:$('#authPw').value,...(action==='register'?{nickname:$('#authNickname').value}:{})});session=j.session;setIdentity(j);sessionStorage.setItem('live_session',session);display('rooms');if(action==='login')await recoverMatch();maybeRecommendTraining();notice(action==='register'?'회원가입 및 로그인 완료!':'로그인 완료!')}catch(e){notice(e.message)}}
  $('#liveNicknameSave').onclick=async()=>{try{const j=await api('nickname',{nickname:$('#liveNickname').value});nickname=j.nickname;$('#liveAccount').textContent=nickname;$('#idDisplayName').textContent=nickname;notice('닉네임을 변경했습니다.')}catch(e){notice(e.message)}};
  $('#authLogin').onclick=()=>logIn('login');$('#authRegister').onclick=()=>registering?logIn('register'):authMode(true);$('#authBack').onclick=()=>authMode(false);$('#authPw').addEventListener('keydown',e=>{if(e.key==='Enter')(registering?$('#authRegister'):$('#authLogin')).click()});
  $('#liveLogout').onclick=async()=>{await api('logout').catch(()=>{});session='';username='';profileEpoch++;sessionStorage.removeItem('live_session');display('auth');notice('로그아웃했습니다.')};
  $('#liveCreate').onclick=()=>{
   const isPublic=$('#liveRoomAccess').value==='public',password=$('#liveRoomPassword').value;
   if(!isPublic&&(password.length<4||password.length>12)){notice('비밀번호 방은 4~12자 비밀번호를 설정해야 합니다.');$('#liveRoomPassword').focus();return;}
   join('create',{maxPlayers:8,roomName:$('#liveRoomTitle').value,isPublic,...(!isPublic?{password}:{})});
  };
  $('#liveReady').onclick=async()=>{try{const own=room.players.find(p=>p.id===playerId);await api('ready',{ready:!own?.ready})}catch(e){notice(e.message)}};
  $('#liveStart').onclick=async()=>{try{await api('start')}catch(e){notice(e.message)}};
  $('#liveLeave').onclick=async()=>{await api('leave').catch(()=>{});disconnect();display('rooms');notice('방에서 퇴장했습니다.')};
  $('#liveTeamSend').onclick=async()=>{const text=$('#liveTeamChatInput').value.trim();if(!text)return;try{await api('team-chat',{text});$('#liveTeamChatInput').value=''}catch(e){notice(e.message)}};$('#liveTeamChatInput').addEventListener('keydown',e=>{if(e.key==='Enter')$('#liveTeamSend').click()});
  $('#liveSend').onclick=async()=>{const text=$('#liveChatInput').value.trim();if(!text)return;try{await api('chat',{text});$('#liveChatInput').value=''}catch(e){console.warn(e.message)}};$('#liveChatInput').addEventListener('keydown',e=>{if(e.key==='Enter')$('#liveSend').click()});
  if(session)api('me').then(async j=>{setIdentity(j);display('rooms');await recoverMatch();maybeRecommendTraining()}).catch(()=>{session='';sessionStorage.removeItem('live_session');display('auth')});else display('auth');
  // M10-17: release first-paint login guard only after the account UI and handlers exist.
  document.documentElement.classList.add('m1017-gate-ready');
  async function quitToLobby(){
   const training=!!room?.training,completed=room?.game?.endReason==='training_complete',defeated=room?.players?.some(p=>p.id===playerId&&room.game?.hp[p.slot]<=0);
   if(!openedGame||!token||!room)throw Error('진행 중인 경기가 없습니다.');
   await api('leave'); // server eliminates only this player and broadcasts to the others
   disconnect();openedGame=false;defeatedBar.hidden=true;endScreen.hidden=true;lastFarmReportRound=0;lastGameVersion=0;
   if(typeof returnToLobbyScene==='function')returnToLobbyScene();
   document.body.classList.add('live-gated');gate.hidden=false;display('rooms');
   if(training){notice(completed?'기초훈련을 완료했습니다.':'기초훈련을 중단했습니다.');if(completed)$('#m1112Training small').textContent='기초훈련 완료';}else notice(defeated?'경기를 마치고 로비로 돌아왔습니다.':'경기를 포기하고 로비로 돌아왔습니다.');
  }
  window.LIVEMultiplayer={quitToLobby,spectate:(slot,round)=>api('spectate',{slot,round}),startTraining,trainingObserve:kind=>api('training-observe',{kind}),trainingRetry:()=>api('training-retry'),getRoom:()=>room,getPlayerId:()=>playerId,getToken:()=>token,economy:(cmd,payload={})=>api('economy',{cmd,round:room?.game?.round,...payload}),market:(cmd,payload={})=>api('market',{cmd,...payload}),auction:amount=>api('auction',{amount}),auctionChooseUnit:(choiceId,characterId)=>api('auction-unit-choice',{choiceId,characterId}),augmentPick:(round,choice)=>api('augment-pick',{round,choice}),augmentReroll:(round,choice)=>api('augment-reroll',{round,choice}),augmentAssetsReady:round=>api('augment-assets-ready',{round}),purpleConfig:(kind,value)=>api('purple-config',{kind,value}),introComplete:round=>api('intro-complete',{round}).catch(e=>console.warn('연출 완료 보고 실패',e.message)), setRoundReady:async ready=>api('round-ready',{ready}), reportBossDone:async round=>{try{await api('boss-done',{round})}catch(e){console.warn('보스 완료 보고 실패:',e.message)}},reportFarmDone:async round=>{
   if(lastFarmReportRound===round)return;
   lastFarmReportRound=round;
   const retry=async()=>{
    if(!room?.started||room.game?.round!==round||room.game?.kind!=='farm'||room.game?.phase!=='combat'){lastFarmReportRound=0;return}
    try{await api('farm-done',{round})}
    catch(e){
      // Authoritative simulation may take longer than the local visual replay.
      if(room?.game?.round===round&&room.game.phase==='combat'){
       setTimeout(retry,1400);
      }else{lastFarmReportRound=0}
    }
   };
   await retry();
  }};
  window.LIVEClient?.syncGuard();
})();
