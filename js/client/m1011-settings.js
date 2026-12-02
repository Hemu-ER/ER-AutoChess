'use strict';
/* M10-11 · In-game Escape menu. No server-side timer mutation: forfeiture only
 * submits /api/leave after a cancellable 5-second grace period. */
(() => {

  const STORAGE_KEY='live_m1011_settings_v1';
  const defaults={volume:100,muted:false,uiScale:100};
  let saved={};
  try { saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||'{}')||{}; } catch (_) {}
  const bounded=(n,min,max,fallback)=>Number.isFinite(Number(n))?Math.max(min,Math.min(max,Number(n))):fallback;
  const settings={
    volume:bounded(saved.volume,0,100,100),
    muted:!!saved.muted,
    uiScale:bounded(saved.uiScale,80,120,100),
    motion:['auto','on','reduce'].includes(saved.motion)?saved.motion:'auto',
    exitGuard:saved.exitGuard!==false
  };
  window.LIVEAudioSettings=settings;
  const persist=()=>{try{localStorage.setItem(STORAGE_KEY,JSON.stringify(settings))}catch(_){}};
  function applySettings(){
    document.documentElement.style.setProperty('--live-ui-scale',String(settings.uiScale/100));
    if(volume)volume.value=String(settings.volume);
    if(volumeValue)volumeValue.textContent=settings.volume+'%';
    if(mute)mute.checked=settings.muted;
    if(scale)scale.value=String(settings.uiScale);
    if(scaleValue)scaleValue.textContent=settings.uiScale+'%';
    if(motion)motion.value=settings.motion;window.LIVEHudMotion?.setMode(settings.motion);
    document.documentElement.dataset.liveMotion=settings.motion;get('m1109ExitGuard').checked=settings.exitGuard;window.LIVEClient?.syncGuard();
  }
  const overlay=document.createElement('section');
  overlay.id='liveSettingsOverlay';overlay.hidden=true;
  overlay.innerHTML=`<div class="m1011-settings-card" role="dialog" aria-modal="true" aria-labelledby="m1011SettingsTitle">
    <div class="m1011-settings-header"><div><h2 id="m1011SettingsTitle">환경설정</h2></div><button type="button" id="m1011Close" aria-label="환경설정 닫기">✕</button></div>
    <section class="m1011-settings-section" aria-label="사운드 설정">
      <div class="m1011-setting-row"><label for="m1011Volume">효과음 음량</label><output id="m1011VolumeValue">100%</output></div>
      <input type="range" id="m1011Volume" min="0" max="100" step="5" value="100">
      <label class="m1011-toggle"><input type="checkbox" id="m1011Mute"> 음소거</label>
    </section>
    <section class="m1011-settings-section" aria-label="화면 설정">
      <div class="m1011-setting-row"><label for="m1011UiScale">인터페이스 크기</label><output id="m1011ScaleValue">100%</output></div>
      <input type="range" id="m1011UiScale" min="80" max="120" step="5" value="100">
      <label class="m1011-setting-row">화면 움직임 <select id="m11MotionMode"><option value="auto">시스템 설정</option><option value="on">애니메이션 켜기</option><option value="reduce">움직임 줄이기</option></select></label><button type="button" class="m1011-screen-btn" id="m1011Fullscreen">전체 화면 전환</button>
    <label class="m1011-toggle"><input id="m1109ExitGuard" type="checkbox" checked> 실험 중 페이지 이탈 방지</label>
      <button type="button" id="m1109Install">LIVE 설치</button><small id="m1109InstallStatus" role="status">설치 지원 여부를 확인합니다.</small>
    </section>
    <div class="m1011-settings-footer"><small>설정은 이 브라우저에 저장됩니다. ESC로 게임에 돌아갈 수 있습니다.</small><button type="button" id="m1011Back">게임으로 돌아가기</button></div>
    <section class="m1011-forfeit" id="m1011Forfeit" aria-label="게임 포기">
      <div><b>경기 포기</b><small>5초 동안 취소할 수 있고, 이후 서버에 퇴장이 전달됩니다.</small></div>
      <button type="button" class="m1011-forfeit-button" id="m1011ForfeitStart">포기하기</button>
      <div id="m1011ForfeitConfirm" class="m1011-forfeit-confirm" hidden><span id="m1011ForfeitCountdown" role="status">5초 후 로비로 이동</span><button type="button" id="m1011ForfeitCancel">취소</button></div>
      <p id="m1011SettingsError" role="alert" hidden></p>
    </section>
  </div>`;
  document.body.appendChild(overlay);
  const get=id=>overlay.querySelector('#'+id);
  const volume=get('m1011Volume'),volumeValue=get('m1011VolumeValue'),mute=get('m1011Mute');
  const scale=get('m1011UiScale'),scaleValue=get('m1011ScaleValue'),motion=get('m11MotionMode');
  const forfeitSection=get('m1011Forfeit'),confirmBox=get('m1011ForfeitConfirm');
  const forfeitStart=get('m1011ForfeitStart'),forfeitCancel=get('m1011ForfeitCancel');
  const forfeitCountdown=get('m1011ForfeitCountdown'),error=get('m1011SettingsError');
  const card=overlay.querySelector('.m1011-settings-card'),footer=card.querySelector('.m1011-settings-footer'),sections=[...card.querySelectorAll('.m1011-settings-section')];
  const nav=document.createElement('nav');nav.className='m1111-settings-nav';nav.setAttribute('aria-label','환경설정 분류');
  const content=document.createElement('div');content.className='m1111-settings-content';
  const system=document.createElement('section');system.className='m1011-settings-section';system.append(get('m1109ExitGuard').parentElement,get('m1109Install'),get('m1109InstallStatus'),forfeitSection,error);
  const controls=document.createElement('section');controls.className='m1011-settings-section';controls.innerHTML='<div class="m1111-control-row">환경설정 <kbd>ESC</kbd></div><div class="m1111-control-row">보드 확대·축소 <kbd>마우스 휠</kbd></div><div class="m1111-control-row">보드 이동 <kbd>빈 타일 드래그 / 휠 버튼</kbd></div><div class="m1111-control-row">상세 정보 <kbd>Shift</kbd></div><button type="button" id="m1111ResetCamera">보드 시점 초기화</button>';
  const panes=[sections[1],sections[0],controls,system],names=['화면','사운드','조작','시스템'];
  const tabs=names.map((name,i)=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=()=>choose(i);nav.append(b);const pane=panes[i];pane.dataset.settingsPane=String(i);content.append(pane);return b});
  function choose(i){panes.forEach((p,j)=>{p.hidden=j!==i;tabs[j].classList.toggle('active',j===i);tabs[j].setAttribute('aria-pressed',String(j===i))})}
  const grid=document.createElement('div');grid.className='m1111-settings-grid';grid.append(nav,content);card.insertBefore(grid,footer);choose(0);
  get('m1111ResetCamera').onclick=()=>window.LIVECamera?.reset();
  const restore=document.createElement('button');restore.type='button';restore.textContent='기본값 복원';restore.onclick=()=>{Object.assign(settings,defaults,{motion:'auto',exitGuard:true});persist();applySettings();window.LIVECamera?.reset();};footer.prepend(restore);
  let graceTimer=null,graceDeadline=0,submitting=false,previousFocus=null;
  const gameOpen=()=>document.body.dataset.appMode==='game'&&!document.body.classList.contains('live-gated');
  const onlineMatch=()=>Boolean(window.LIVEMultiplayer?.getRoom?.()?.started);
  function clearGrace(){
    if(graceTimer!==null){clearInterval(graceTimer);graceTimer=null;}
    graceDeadline=0;confirmBox.hidden=true;forfeitStart.hidden=false;
  }
  function close(){
    if(submitting)return;
    clearGrace();overlay.hidden=true;document.body.classList.remove('live-settings-open');
    if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
  }
  function open(fromLobby=false){
    if(!gameOpen()&&!fromLobby)return;
    if(!overlay.hidden)return;
    previousFocus=document.activeElement;
    error.hidden=true;error.textContent='';
    clearGrace();const training=!!window.LIVEMultiplayer?.getRoom?.()?.training;forfeitSection.querySelector('b').textContent=training?'기초훈련 중단':'경기 포기';forfeitStart.textContent=training?'중단하기':'포기하기';forfeitSection.setAttribute('aria-label',training?'기초훈련 중단':'게임 포기');forfeitSection.hidden=!onlineMatch();choose(0);overlay.hidden=false;window.LIVEHudMotion?.appear(card);
    document.body.classList.add('live-settings-open');
    applySettings();get('m1011Close').focus({preventScroll:true});
  }
  function tickGrace(){
    if(overlay.hidden||!gameOpen()||!onlineMatch()) {clearGrace();return;}
    const remaining=Math.max(0,Math.ceil((graceDeadline-Date.now())/1000));
    forfeitCountdown.textContent=remaining>0?`${remaining}초 후 ${window.LIVEMultiplayer?.getRoom?.()?.training?'기초훈련을 중단하고':'경기를 포기하고'} 로비로 이동`:'서버에 퇴장을 요청하는 중…';
    if(remaining>0||submitting)return;
    clearInterval(graceTimer);graceTimer=null;submitting=true;forfeitCancel.disabled=true;
    window.LIVEMultiplayer.quitToLobby().then(()=>{
      submitting=false;forfeitCancel.disabled=false;clearGrace();overlay.hidden=true;document.body.classList.remove('live-settings-open');
    }).catch(e=>{
      submitting=false;forfeitCancel.disabled=false;clearGrace();
      error.hidden=false;error.textContent=(window.LIVEMultiplayer?.getRoom?.()?.training?'기초훈련 중단에 실패했습니다: ':'경기 포기에 실패했습니다: ')+(e?.message||'서버 오류')+' · 다시 시도해 주십시오.';
    });
  }
  get('m1011Close').addEventListener('click',close);
  get('m1011Back').addEventListener('click',close);
  overlay.addEventListener('pointerdown',e=>{if(e.target===overlay)close()});
  volume.addEventListener('input',()=>{settings.volume=Number(volume.value);persist();applySettings()});
  mute.addEventListener('change',()=>{settings.muted=mute.checked;persist();applySettings()});
  scale.addEventListener('input',()=>{settings.uiScale=Number(scale.value);persist();applySettings()});
  motion.addEventListener('change',()=>{settings.motion=motion.value;persist();applySettings()});
  get('m1109ExitGuard').addEventListener('change',e=>{settings.exitGuard=e.target.checked;persist();applySettings()});
  get('m1109Install').addEventListener('click',()=>window.LIVEClient?.install());
  get('m1011Fullscreen').addEventListener('click',async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch(e){error.hidden=false;error.textContent='전체 화면을 사용할 수 없습니다: '+(e?.message||'브라우저 제한');}
  });
  forfeitStart.addEventListener('click',()=>{
    if(!onlineMatch()||submitting)return;
    error.hidden=true;error.textContent='';graceDeadline=Date.now()+5000;
    forfeitStart.hidden=true;confirmBox.hidden=false;tickGrace();graceTimer=setInterval(tickGrace,150);
    forfeitCancel.focus({preventScroll:true});
  });
  forfeitCancel.addEventListener('click',()=>{if(!submitting)clearGrace()});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape'||e.repeat)return;
    if(!gameOpen()&&(!document.body.classList.contains('live-gated')||document.querySelector('#m1009PasswordDialog:not([hidden])')))return;
    if(e.target?.closest?.('#liveCodex:not([hidden]),#liveSettingsOverlay')&&overlay.hidden)return;
    e.preventDefault();e.stopPropagation();
    if(overlay.hidden)open(!gameOpen());else close();
  },true);
  window.LIVEOpenSettings=()=>open(true);
  window.addEventListener('pagehide',clearGrace);
  applySettings();
})();
