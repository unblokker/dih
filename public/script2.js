import{fetchConsoleGames}from"/games-list.js";

export const K_CORE=atob("JHNjcmFtamV0");
export const K_CTRL=atob("JHNjcmFtamV0Q29udHJvbGxlcg==");
export const K_UTILS=atob("JHNjcmFtamV0VXRpbHM=");
export const K_CFG_PATH=atob("c2NyYW1qZXRQYXRo");
export const CH_TECH=atob("cHJveHktdGFsaw==");
export const BLANK_URI=atob("YWJvdXQ6Ymxhbms=");
export const BLANK_PRE=atob("YWJvdXQ6");
export const INT_SCHEME=atob("cGl4ZWxhdGVkOi8v");
export const ROLE_MOD=atob("YWRtaW4=");

export const CHANNELS=['announcements','links','general','offtopic',CH_TECH,'help','showcase','random'];
export const CHANNEL_DISPLAY={[CH_TECH]:'tech-talk'};
export const channelLabel=c=>CHANNEL_DISPLAY[c]||c;
export const DEFAULT_SEARCH='smart';

const taglines=['say pixelated is my glorius king in chat','pixel ai is tuff'];
const taglineIdx=(parseInt(localStorage.getItem('pixel_tagline_idx')||'-1',10)+1)%taglines.length;
localStorage.setItem('pixel_tagline_idx',taglineIdx);
document.getElementById('taglineEl').textContent=taglines[taglineIdx];

let callbacks={};
export function registerCallbacks(cbs){callbacks=cbs||{}}

const toast=document.getElementById('toast');
export function showToast(m,ms=3000){toast.textContent=m;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),ms)}
export function safeAvatarUrl(u){return(typeof u==='string'&&u.length<=60000&&/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(u))?u:''}
export function safeHttpUrl(u){return(typeof u==='string'&&/^https?:\/\/[^\s"'<>]+$/i.test(u.trim()))?u.trim():''}
export function validUsername(name){return /^[A-Za-z0-9_.-]{2,24}$/.test(name)}
export function isModOrOwner(role){return role===ROLE_MOD||role==='owner'}
export function roleCssClass(role){return role==='owner'?'owner':(role===ROLE_MOD?'mod':'user')}
export function escapeHtml(t){const d=document.createElement('div');d.textContent=String(t??'');return d.innerHTML}

export function fileToDataUri(f,maxSize=96,quality=0.68){
  return new Promise((r,j)=>{
    const img=new Image();
    img.onload=()=>{
      const c=document.createElement('canvas');
      let w=img.width,h=img.height;
      if(w>maxSize||h>maxSize){const s=Math.min(maxSize/w,maxSize/h);w=Math.round(w*s);h=Math.round(h*s)}
      c.width=w;c.height=h;
      c.getContext('2d').drawImage(img,0,0,w,h);
      r(c.toDataURL('image/jpeg',quality));
    };
    img.onerror=j;
    img.src=URL.createObjectURL(f);
  });
}

export function renderAvatarEl(el,avatar,name){
  el.textContent='';
  const safe=safeAvatarUrl(avatar);
  if(safe){
    const img=document.createElement('img');img.src=safe;img.alt=name||'';el.appendChild(img);
  }else{
    el.textContent=name&&name[0]?name[0].toUpperCase():'?';
  }
}

export function updateHomeUserBar({signedIn,username,role,avatar,status}){
  const hubAv=document.getElementById('hubAvatar');
  hubAv.textContent='';
  if(signedIn&&safeAvatarUrl(avatar)){
    const img=document.createElement('img');img.src=safeAvatarUrl(avatar);hubAv.appendChild(img);
  }else{
    const sp=document.createElement('span');sp.textContent=signedIn&&username?username[0].toUpperCase():'?';hubAv.appendChild(sp);
  }
  const dot=document.createElement('span');
  dot.className='hub-dot '+(signedIn?(status||'online'):'guest');
  hubAv.appendChild(dot);

  document.getElementById('hubName').textContent=signedIn?(username||'User'):'Guest';
  const hRole=document.getElementById('hubRole');
  hRole.textContent=signedIn?role:'not signed in';
  hRole.className='hub-role '+(signedIn?roleCssClass(role):'');

  const actions=document.getElementById('hubActions');
  actions.textContent='';
  if(signedIn){
    const editBtn=document.createElement('button');editBtn.className='hub-btn';editBtn.textContent='EDIT';editBtn.onclick=()=>openSettings('profile');
    const outBtn=document.createElement('button');outBtn.className='hub-btn';outBtn.textContent='OUT';outBtn.onclick=()=>callbacks.onSignOut?.();
    actions.append(editBtn,outBtn);
  }else{
    const inBtn=document.createElement('button');inBtn.className='hub-btn';inBtn.textContent='SIGN IN';inBtn.onclick=()=>callbacks.onSignInPrompt?.();
    actions.append(inBtn);
  }
}

/* Tab Appearance & Quick Switch */
function applyTabAppearance(title,icon,save=true){
  const t=title||'Pixelated',ic=icon||'data:,';
  document.title=t;
  document.getElementById('faviconLink').setAttribute('href',ic);
  if(save){localStorage.setItem('pixel_tab_title',t);localStorage.setItem('pixel_tab_icon',ic)}
}
(function loadSavedTabAppearance(){
  const t=localStorage.getItem('pixel_tab_title'),ic=localStorage.getItem('pixel_tab_icon');
  if(t||ic)applyTabAppearance(t||'Pixelated',ic||'data:,',false);
})();

function getQuickConfig(){try{return JSON.parse(localStorage.getItem('pixel_quick_cfg')||'{}')}catch{return{}}}
function saveQuickConfig(cfg){localStorage.setItem('pixel_quick_cfg',JSON.stringify(cfg))}

let quickLastTap=0,recordingQuick=false;
window.addEventListener('keydown',e=>{
  if(recordingQuick)return;
  const cfg=getQuickConfig();
  if(!cfg.enabled||!cfg.key)return;
  const tag=(e.target&&e.target.tagName)||'';
  if((tag==='INPUT'||tag==='TEXTAREA')&&e.key!=='Escape'&&e.key.length===1&&!e.ctrlKey&&!e.altKey&&!e.metaKey)return;
  if(e.key===cfg.key){
    if(cfg.doubleTap){
      const now=Date.now();
      if(now-quickLastTap<450)window.location.replace(safeHttpUrl(cfg.url)||'https://classroom.google.com');
      quickLastTap=now;
    }else{
      window.location.replace(safeHttpUrl(cfg.url)||'https://classroom.google.com');
    }
  }
});

function openDetachedWindow(){
  const win=window.open(BLANK_URI,'_blank');
  if(!win){showToast('Popup blocked! Allow popups for isolated window.',4000);return}
  const d=win.document;
  d.title=localStorage.getItem('pixel_tab_title')||'Google Docs';
  const link=d.createElement('link');
  link.rel='icon';link.href=localStorage.getItem('pixel_tab_icon')||'https://ssl.gstatic.com/docs/doclist/images/drive_2022q3_32dp.png';
  d.head.appendChild(link);
  d.body.style.cssText='margin:0;height:100vh;overflow:hidden';
  const iframe=d.createElement('iframe');
  iframe.src=location.href;
  iframe.style.cssText='width:100%;height:100%;border:none';
  d.body.appendChild(iframe);
}

/* Settings Modal */
let activeTransportName='detecting...';
const settingsModal=document.getElementById('settingsModal');
export function syncAdblockToSw(){
  const enabled=localStorage.getItem('pixel_adblock')!=='false';
  try{navigator.serviceWorker.controller?.postMessage({type:'SET_ADBLOCK',enabled})}catch{}
}

export function openSettings(tabName='tabview'){
  document.querySelectorAll('.settings-tab').forEach(b=>b.classList.toggle('active',b.dataset.stab===tabName));
  document.querySelectorAll('.settings-pane').forEach(p=>p.classList.toggle('active',p.id==='stab-'+tabName));
  document.getElementById('tabTitleInput').value=localStorage.getItem('pixel_tab_title')||'';
  document.getElementById('tabIconInput').value=localStorage.getItem('pixel_tab_icon')||'';
  const qcfg=getQuickConfig();
  document.getElementById('quickEnabledCheck').checked=!!qcfg.enabled;
  document.getElementById('quickDoubleTapCheck').checked=!!qcfg.doubleTap;
  document.getElementById('quickKeyDisplay').value=qcfg.key||'Escape';
  document.getElementById('quickUrlInput').value=qcfg.url||'https://classroom.google.com';

  document.getElementById('adblockCheck').checked=localStorage.getItem('pixel_adblock')!=='false';
  document.getElementById('searchEngineSelect').value=localStorage.getItem('pixel_search_engine')||DEFAULT_SEARCH;
  document.getElementById('transportModeSelect').value=localStorage.getItem('pixel_transport_mode')||'auto';
  document.getElementById('activeTransportLabel').textContent='Active mode: '+activeTransportName;
  callbacks.onOpenSettingsProfile?.();
  settingsModal.classList.add('show');
}
export function closeSettings(){settingsModal.classList.remove('show');recordingQuick=false}

document.getElementById('settingsBtn').addEventListener('click',()=>openSettings('tabview'));
document.getElementById('closeSettingsBtn').addEventListener('click',closeSettings);
settingsModal.addEventListener('click',e=>{if(e.target===settingsModal)closeSettings()});
document.querySelectorAll('.settings-tab').forEach(b=>b.addEventListener('click',()=>openSettings(b.dataset.stab)));

document.querySelectorAll('#tabPresets button').forEach(btn=>{
  btn.addEventListener('click',()=>{
    document.getElementById('tabTitleInput').value=btn.dataset.title;
    document.getElementById('tabIconInput').value=btn.dataset.icon;
    applyTabAppearance(btn.dataset.title,btn.dataset.icon);
    showToast('Appearance applied: '+btn.dataset.title);
  });
});
document.getElementById('applyTabViewBtn').addEventListener('click',()=>{
  applyTabAppearance(document.getElementById('tabTitleInput').value.trim(),document.getElementById('tabIconInput').value.trim());
  showToast('Appearance saved');
});
document.getElementById('resetTabViewBtn').addEventListener('click',()=>{
  document.getElementById('tabTitleInput').value='';
  document.getElementById('tabIconInput').value='';
  localStorage.removeItem('pixel_tab_title');
  localStorage.removeItem('pixel_tab_icon');
  applyTabAppearance('Pixelated','data:,',false);
  showToast('Appearance reset');
});
document.getElementById('openDetachedBtn').addEventListener('click',openDetachedWindow);

document.getElementById('recordQuickBtn').addEventListener('click',()=>{
  recordingQuick=true;
  const disp=document.getElementById('quickKeyDisplay');
  disp.value='Press any key...';
  const handler=e=>{
    e.preventDefault();e.stopPropagation();
    disp.value=e.key;recordingQuick=false;
    window.removeEventListener('keydown',handler,true);
  };
  window.addEventListener('keydown',handler,true);
});
document.querySelectorAll('#quickPresets button').forEach(b=>b.addEventListener('click',()=>{document.getElementById('quickUrlInput').value=b.dataset.url}));
document.getElementById('saveQuickBtn').addEventListener('click',()=>{
  saveQuickConfig({
    enabled:document.getElementById('quickEnabledCheck').checked,
    doubleTap:document.getElementById('quickDoubleTapCheck').checked,
    key:document.getElementById('quickKeyDisplay').value||'Escape',
    url:safeHttpUrl(document.getElementById('quickUrlInput').value)||'https://classroom.google.com'
  });
  showToast('Hotkey settings saved');
});

document.getElementById('saveNetworkBtn').addEventListener('click',async()=>{
  const adb=document.getElementById('adblockCheck').checked;
  localStorage.setItem('pixel_adblock',adb?'true':'false');
  syncAdblockToSw();
  localStorage.setItem('pixel_search_engine',document.getElementById('searchEngineSelect').value);
  const mode=document.getElementById('transportModeSelect').value;
  const prevMode=localStorage.getItem('pixel_transport_mode')||'auto';
  localStorage.setItem('pixel_transport_mode',mode);
  if(mode!==prevMode&&runtimeCtrl){
    try{
      const transport=await buildTransport(mode);
      runtimeCtrl.setTransport(transport);
      document.getElementById('activeTransportLabel').textContent='Active mode: '+activeTransportName;
    }catch(err){showToast('Mode switch failed: '+err.message);return}
  }
  showToast('Search & network settings saved');
});

document.getElementById('settingsSignInBtn').addEventListener('click',()=>{closeSettings();callbacks.onSignInPrompt?.()});
document.getElementById('settingsSignOutBtn').addEventListener('click',()=>{closeSettings();callbacks.onSignOut?.()});
document.getElementById('saveProfileBtn').addEventListener('click',()=>callbacks.onSaveProfile?.());
document.getElementById('hubAvatar').addEventListener('click',()=>callbacks.onUserProfileClick?.());
document.getElementById('hubInfo').addEventListener('click',()=>callbacks.onUserProfileClick?.());

/* ==================== GAMES LIBRARY & EMULATORS ==================== */
let gamesCatalog=[],libLoadSeq=0,activeLibGame=null;

function switchGamesTab(gtab){
  document.querySelectorAll('.games-tab').forEach(x=>x.classList.toggle('active',x.dataset.gtab===gtab));
  document.querySelectorAll('.games-pane').forEach(p=>p.classList.toggle('active',p.id==='gtab-'+gtab));
}
document.querySelectorAll('.games-tab').forEach(b=>b.addEventListener('click',()=>switchGamesTab(b.dataset.gtab)));

function showStageNotice(stageEl,titleText,subText=''){
  stageEl.textContent='';
  const box=document.createElement('div');
  box.style.cssText='width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:24px;text-align:center;color:#e0e0e0;background:#0a0b14;';
  const h=document.createElement('div');
  h.style.cssText='font-size:18px;font-weight:bold;color:#c4b5fd;';
  h.textContent=titleText;
  box.appendChild(h);
  if(subText){
    const p=document.createElement('div');
    p.style.cssText='font-size:12px;color:#888;';
    p.textContent=subText;
    box.appendChild(p);
  }
  stageEl.appendChild(box);
}

async function romExists(url){
  try{
    const r=await fetch(url,{method:'HEAD',cache:'no-store'});
    if(!r.ok)return false;
    const ct=(r.headers.get('content-type')||'').toLowerCase();
    return !ct.includes('text/html');
  }catch{
    return false;
  }
}

function launchEmulatorIntoStage(stageEl,core,gameUrl,gameTitle){
  stageEl.textContent='';
  const ejsDataPath=new URL('/api/emu/',window.location.origin).href;
  const iframe=document.createElement('iframe');
  iframe.setAttribute('allow','fullscreen; gamepad; autoplay');
  iframe.srcdoc=`<!DOCTYPE html><html><head><style>html,body,#game{margin:0;width:100%;height:100%;background:#000;overflow:hidden}</style></head><body><div id="game"></div><script>
    window.EJS_player='#game';
    window.EJS_core=${JSON.stringify(core)};
    window.EJS_gameUrl=${JSON.stringify(gameUrl)};
    window.EJS_gameName=${JSON.stringify(gameTitle)};
    window.EJS_pathtodata=${JSON.stringify(ejsDataPath)};
    window.EJS_threads=!!window.crossOriginIsolated;
    window.EJS_defaultOptions={
      'vsync':'disabled',
      'shader':'disabled',
      'webgl2Enabled':'enabled',
      'save-state-location':'browser'
    };
  <\/script><script src="${ejsDataPath}loader.js"><\/script></body></html>`;
  stageEl.appendChild(iframe);
}

async function playCatalogGame(game){
  const seq=++libLoadSeq;
  activeLibGame=null;
  const stage=document.getElementById('libPlayerStage');
  switchGamesTab('library');
  document.getElementById('libBrowseView').style.display='none';
  document.getElementById('libPlayerView').classList.add('active');
  document.getElementById('libNowPlaying').textContent=`${game.title} (${game.consoleLabel})`;
  showStageNotice(stage,'Checking ROM...');
  const ok=await romExists(game.romUrl);
  if(seq!==libLoadSeq)return;
  if(!ok){
    let romPath=game.romUrl;
    try{romPath=new URL(game.romUrl).pathname}catch{}
    showStageNotice(stage,'Game is not up yet',`ROM file not detected (${romPath})`);
    showToast('Game is not up yet');
    return;
  }
  activeLibGame=game;
  launchEmulatorIntoStage(stage,game.core,game.romUrl,game.title);
}

document.getElementById('libBackBtn').addEventListener('click',()=>{
  libLoadSeq++;
  activeLibGame=null;
  document.getElementById('libPlayerStage').textContent='';
  document.getElementById('libPlayerView').classList.remove('active');
  document.getElementById('libBrowseView').style.display='block';
});
document.getElementById('libBoostBtn').addEventListener('click',()=>{
  if(!activeLibGame){showToast('Wait for ROM to load first');return}
  let romPath=activeLibGame.romUrl;
  try{romPath=new URL(activeLibGame.romUrl).pathname}catch{}
  const qs=new URLSearchParams({core:activeLibGame.core,rom:romPath,title:activeLibGame.title});
  window.open('/emu.html?'+qs.toString(),'_blank');
});
document.getElementById('libFsBtn').addEventListener('click',()=>{
  const st=document.getElementById('libPlayerStage');
  if(st.requestFullscreen)st.requestFullscreen().catch(()=>{});
});

function renderGamesCatalog(){
  const q=(document.getElementById('gamesSearchInput').value||'').trim().toLowerCase();
  const cons=document.getElementById('gamesConsoleFilter').value;
  const sortBy=document.getElementById('gamesSortSelect')?.value||'popular';
  const grid=document.getElementById('gamesCatalogGrid');
  grid.textContent='';

  const filtered=gamesCatalog.filter(g=>{
    if(cons!=='all'&&g.consoleId!==cons)return false;
    if(q&&!g.title.toLowerCase().includes(q)&&!g.consoleLabel.toLowerCase().includes(q)&&!g.genre.toLowerCase().includes(q))return false;
    return true;
  });

  if(sortBy==='az')filtered.sort((a,b)=>a.title.localeCompare(b.title));
  else if(sortBy==='za')filtered.sort((a,b)=>b.title.localeCompare(a.title));
  else if(sortBy==='console')filtered.sort((a,b)=>a.consoleLabel.localeCompare(b.consoleLabel)||(a.rank??0)-(b.rank??0));
  else if(sortBy==='genre')filtered.sort((a,b)=>a.genre.localeCompare(b.genre)||(a.rank??0)-(b.rank??0));
  else filtered.sort((a,b)=>(a.rank??0)-(b.rank??0));

  const shown=filtered.slice(0,80);
  document.getElementById('gamesCountLabel').textContent=`${shown.length} shown · ${gamesCatalog.length} titles`;
  document.getElementById('libSectionTitle').textContent=cons==='all'?'All Console Games':filtered[0]?.consoleLabel||'Console Games';

  if(shown.length===0){
    const msg=document.createElement('div');msg.style.cssText='color:#888;font-size:13px';msg.textContent='No matching games found.';
    grid.appendChild(msg);return;
  }

  shown.forEach(game=>{
    const card=document.createElement('div');card.className='g-card';
    card.onclick=()=>playCatalogGame(game);
    const thumb=document.createElement('div');thumb.className='g-thumb';
    if(game.imgUrl){
      const img=document.createElement('img');img.src=game.imgUrl;img.loading='lazy';img.alt=game.title;
      img.onerror=()=>{img.remove();const fb=document.createElement('div');fb.className='g-thumb-fallback';fb.textContent=game.title;thumb.appendChild(fb)};
      thumb.appendChild(img);
    }else{
      const fb=document.createElement('div');fb.className='g-thumb-fallback';fb.textContent=game.title;thumb.appendChild(fb);
    }
    const title=document.createElement('div');title.className='g-title';title.textContent=game.title;
    const sub=document.createElement('div');sub.className='g-sub';sub.textContent=`${game.consoleLabel} · ${game.genre}`;
    card.append(thumb,title,sub);
    grid.appendChild(card);
  });
}

async function initGamesLibrary(){
  if(gamesCatalog.length>0)return;
  document.getElementById('gamesCountLabel').textContent='Loading library...';
  gamesCatalog=await fetchConsoleGames();
  renderGamesCatalog();
}

document.getElementById('gamesSearchInput').addEventListener('input',()=>{switchGamesTab('library');renderGamesCatalog()});
document.getElementById('gamesConsoleFilter').addEventListener('change',()=>{switchGamesTab('library');renderGamesCatalog()});
document.getElementById('gamesSortSelect').addEventListener('change',()=>{switchGamesTab('library');renderGamesCatalog()});

let emuBlobUrl=null,swfBlobUrl=null;
function bootConsoleRom(file){
  if(!file)return;
  const core=document.getElementById('emuCoreSelect').value;
  if(emuBlobUrl)URL.revokeObjectURL(emuBlobUrl);
  emuBlobUrl=URL.createObjectURL(file);
  launchEmulatorIntoStage(document.getElementById('emuStage'),core,emuBlobUrl,file.name);
}

document.getElementById('emuPickBtn').addEventListener('click',()=>document.getElementById('emuFileInput').click());
document.getElementById('emuDropZone').addEventListener('click',()=>document.getElementById('emuFileInput').click());
document.getElementById('emuFileInput').addEventListener('change',e=>{if(e.target.files[0])bootConsoleRom(e.target.files[0]);e.target.value=''});
const dz=document.getElementById('emuDropZone');
dz.addEventListener('dragover',e=>{e.preventDefault();dz.style.borderColor='#a855f7'});
dz.addEventListener('dragleave',()=>{dz.style.borderColor=''});
dz.addEventListener('drop',e=>{e.preventDefault();dz.style.borderColor='';if(e.dataTransfer.files[0])bootConsoleRom(e.dataTransfer.files[0])});

document.getElementById('swfPickBtn').addEventListener('click',()=>document.getElementById('swfFileInput').click());
document.getElementById('swfFileInput').addEventListener('change',e=>{
  const f=e.target.files[0];if(!f)return;
  if(swfBlobUrl)URL.revokeObjectURL(swfBlobUrl);
  swfBlobUrl=URL.createObjectURL(f);
  const stage=document.getElementById('swfStage');stage.textContent='';
  const iframe=document.createElement('iframe');
  iframe.setAttribute('allow','fullscreen; autoplay');
  iframe.srcdoc=`<!DOCTYPE html><html><head><style>html,body{margin:0;width:100%;height:100%;background:#000;overflow:hidden;display:flex;align-items:center;justify-content:center}ruffle-player{width:100%;height:100%}</style></head><body><script src="https://unpkg.com/@ruffle-rs/ruffle"><\/script><script>
    window.addEventListener('DOMContentLoaded',()=>{
      const p=window.RufflePlayer.newest().createPlayer();
      document.body.appendChild(p);
      p.load(${JSON.stringify(swfBlobUrl)});
    });
  <\/script></body></html>`;
  stage.appendChild(iframe);
  e.target.value='';
});

let snakeTimer=null,offlineKeyHandler=null;
function clearOfflineGame(){
  if(snakeTimer){clearInterval(snakeTimer);snakeTimer=null}
  if(offlineKeyHandler){window.removeEventListener('keydown',offlineKeyHandler);offlineKeyHandler=null}
}

function startSnakeGame(){
  clearOfflineGame();
  const stage=document.getElementById('offlineGameStage');stage.textContent='';
  const scoreEl=document.createElement('div');scoreEl.style.fontSize='13px';scoreEl.textContent='Score: 0 (Use Arrow Keys)';
  const canvas=document.createElement('canvas');canvas.width=320;canvas.height=320;canvas.className='offline-canvas';
  stage.append(scoreEl,canvas);
  const ctx=canvas.getContext('2d'),sz=16;
  let snake=[{x:10,y:10}],dir={x:1,y:0},nextDir={x:1,y:0},food={x:15,y:10},score=0;
  offlineKeyHandler=e=>{
    const cur=tabs.find(t=>t.id===activeTab);
    if(!cur||cur.type!=='games')return;
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))e.preventDefault();
    if(e.key==='ArrowUp'&&dir.y!==1)nextDir={x:0,y:-1};
    else if(e.key==='ArrowDown'&&dir.y!==-1)nextDir={x:0,y:1};
    else if(e.key==='ArrowLeft'&&dir.x!==1)nextDir={x:-1,y:0};
    else if(e.key==='ArrowRight'&&dir.x!==-1)nextDir={x:1,y:0};
  };
  window.addEventListener('keydown',offlineKeyHandler);
  snakeTimer=setInterval(()=>{
    dir=nextDir;
    const head={x:snake[0].x+dir.x,y:snake[0].y+dir.y};
    if(head.x<0||head.x>=20||head.y<0||head.y>=20||snake.some(s=>s.x===head.x&&s.y===head.y)){
      clearInterval(snakeTimer);scoreEl.textContent=`Game Over! Final Score: ${score}`;return;
    }
    snake.unshift(head);
    if(head.x===food.x&&head.y===food.y){
      score+=10;scoreEl.textContent=`Score: ${score}`;
      food={x:Math.floor(Math.random()*20),y:Math.floor(Math.random()*20)};
    }else snake.pop();
    ctx.fillStyle='#090912';ctx.fillRect(0,0,320,320);
    ctx.fillStyle='#06b6d4';ctx.fillRect(food.x*sz+2,food.y*sz+2,sz-4,sz-4);
    ctx.fillStyle='#a855f7';snake.forEach(s=>ctx.fillRect(s.x*sz+1,s.y*sz+1,sz-2,sz-2));
  },115);
}

function start2048Game(){
  clearOfflineGame();
  const stage=document.getElementById('offlineGameStage');stage.textContent='';
  const scoreEl=document.createElement('div');scoreEl.style.fontSize='13px';
  const gridEl=document.createElement('div');gridEl.className='grid-2048';
  stage.append(scoreEl,gridEl);
  let board=Array.from({length:4},()=>Array(4).fill(0)),score=0;
  const colors={0:'rgba(255,255,255,.05)',2:'#312e81',4:'#4338ca',8:'#6d28d9',16:'#7c3aed',32:'#9333ea',64:'#a855f7',128:'#0891b2',256:'#06b6d4',512:'#059669',1024:'#d97706',2048:'#dc2626'};
  const spawn=()=>{const emp=[];board.forEach((r,i)=>r.forEach((v,j)=>{if(!v)emp.push([i,j])}));if(emp.length){const[r,c]=emp[Math.floor(Math.random()*emp.length)];board[r][c]=Math.random()<0.9?2:4}};
  const draw=()=>{
    scoreEl.textContent=`Score: ${score} (Use Arrow Keys)`;gridEl.textContent='';
    board.flat().forEach(v=>{const d=document.createElement('div');d.className='cell-2048';d.style.background=colors[v]||'#dc2626';d.textContent=v||'';gridEl.appendChild(d)});
  };
  const slide=row=>{
    let a=row.filter(Boolean);
    for(let i=0;i<a.length-1;i++){if(a[i]===a[i+1]){a[i]*=2;score+=a[i];a[i+1]=0}}
    a=a.filter(Boolean);while(a.length<4)a.push(0);return a;
  };
  spawn();spawn();draw();
  offlineKeyHandler=e=>{
    const cur=tabs.find(t=>t.id===activeTab);
    if(!cur||cur.type!=='games')return;
    const prev=JSON.stringify(board);
    if(e.key==='ArrowLeft'){e.preventDefault();board=board.map(slide)}
    else if(e.key==='ArrowRight'){e.preventDefault();board=board.map(r=>slide([...r].reverse()).reverse())}
    else if(e.key==='ArrowUp'){e.preventDefault();for(let c=0;c<4;c++){const col=slide([board[0][c],board[1][c],board[2][c],board[3][c]]);for(let r=0;r<4;r++)board[r][c]=col[r]}}
    else if(e.key==='ArrowDown'){e.preventDefault();for(let c=0;c<4;c++){const col=slide([board[3][c],board[2][c],board[1][c],board[0][c]]).reverse();for(let r=0;r<4;r++)board[r][c]=col[r]}}
    else return;
    if(JSON.stringify(board)!==prev){spawn();draw()}
  };
  window.addEventListener('keydown',offlineKeyHandler);
}
document.getElementById('playSnakeBtn').addEventListener('click',startSnakeGame);
document.getElementById('play2048Btn').addEventListener('click',start2048Game);

/* ==================== RUNTIME CONTAINER, SMART SEARCH & TABS ==================== */
const tabBar=document.getElementById('tabBar'),tabAdd=document.getElementById('tabAdd'),newtab=document.getElementById('newtab'),wrap=document.getElementById('frameWrap'),loader=document.getElementById('loader'),barInput=document.getElementById('barInput'),homeInput=document.getElementById('homeInput');

async function probeWsTunnel(wsUrl){
  try{
    const cap=await fetch('/api/capabilities').then(r=>r.ok?r.json():null).catch(()=>null);
    if(cap&&cap.ws===false)return false;
  }catch{}
  return new Promise(resolve=>{
    let settled=false;
    const timer=setTimeout(()=>{if(!settled){settled=true;try{ws.close()}catch{}resolve(false)}},1500);
    let ws;
    try{
      ws=new WebSocket(wsUrl);
      ws.onopen=()=>{if(!settled){settled=true;clearTimeout(timer);ws.close();resolve(true)}};
      ws.onerror=()=>{if(!settled){settled=true;clearTimeout(timer);resolve(false)}};
      ws.onclose=()=>{if(!settled){settled=true;clearTimeout(timer);resolve(false)}};
    }catch{clearTimeout(timer);resolve(false)}
  });
}

async function buildTransport(mode){
  const wsUrl=(location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/ws/';
  let useWs=(mode==='ws');
  if(mode==='auto')useWs=await probeWsTunnel(wsUrl);
  if(useWs){
    try{
      const {default:CurlClient}=await import('/assets/curl/index.mjs');
      activeTransportName='Socket Tunnel';
      return new CurlClient({wisp:wsUrl});
    }catch(err){if(mode==='ws')throw err}
  }
  const {default:SyncClient}=await import('/assets/net/index.mjs');
  activeTransportName='Standard HTTP Sync';
  return new SyncClient(new URL('/api/sync/',location.href));
}

let runtimeCtrl=null,runtimeBoot=null,keepaliveTimer=null;
async function ensureRuntime(){
  if(runtimeCtrl)return runtimeCtrl;
  if(!runtimeBoot){
    runtimeBoot=(async()=>{
      const ctrlApi=globalThis[K_CTRL],utilsApi=globalThis[K_UTILS];
      if(!ctrlApi||!utilsApi)throw new Error('Core modules failed to load.');
      const reg=await navigator.serviceWorker.register('/sw.js',{scope:'/'});
      await navigator.serviceWorker.ready;
      const serviceworker=navigator.serviceWorker.controller||reg.active;
      if(!serviceworker)throw new Error('Background worker failed to start.');
      syncAdblockToSw();
      const {Controller}=ctrlApi;
      const mode=localStorage.getItem('pixel_transport_mode')||'auto';
      const transport=await buildTransport(mode);
      const ctrl=new Controller({
        serviceworker,transport,
        config:{prefix:'/~/app/',[K_CFG_PATH]:'/assets/core/runtime.js',wasmPath:'/assets/core/runtime.wasm',injectPath:'/assets/ctrl/inject.js'}
      });
      await ctrl.wait();
      if(!keepaliveTimer){
        keepaliveTimer=setInterval(()=>{try{(navigator.serviceWorker.controller||serviceworker)?.postMessage('keepalive')}catch{}},15000);
      }
      runtimeCtrl=ctrl;return ctrl;
    })().catch(err=>{runtimeBoot=null;throw err});
  }
  return runtimeBoot;
}
ensureRuntime().catch(()=>{});

function createHistoryCompatPlugin(){
  const ManagedPlugin=globalThis[K_CTRL]?.ManagedPlugin;
  if(!ManagedPlugin)return null;
  class HistoryCompatPlugin extends ManagedPlugin{
    constructor(){super('history-compat');this.dependencies=[]}
    install(frame){
      this.tap(frame.hooks.init.post,context=>{
        const win=context.window;if(!win||!win.history)return;
        const proto=win.History?.prototype;
        for(const method of ['pushState','replaceState']){
          const target=Object.prototype.hasOwnProperty.call(win.history,method)?win.history:proto;
          if(!target)continue;
          const orig=target[method];
          if(typeof orig!=='function'||orig.__pixelHistoryPatched)continue;
          const wrapped=function(state,title,url){
            if(arguments.length<3||url===undefined||url===null){
              return orig.call(this,state,title,context.client?.url?.href||'');
            }
            return orig.apply(this,arguments);
          };
          wrapped.__pixelHistoryPatched=true;
          target[method]=wrapped;
        }
      });
    }
  }
  return new HistoryCompatPlugin();
}

function createMediaCompatPlugin(){
  const ManagedPlugin=globalThis[K_CTRL]?.ManagedPlugin;
  if(!ManagedPlugin)return null;
  function decodePart(part){
    const cleaned=String(part||'').trim().replace(/\s+\d+(?:\.\d+)?[wx]$/i,'').trim();
    const encIdx=cleaned.search(/https?%3A%2F%2F/i);
    if(encIdx!==-1){try{return decodeURIComponent(cleaned.slice(encIdx))}catch{}}
    const rawIdx=cleaned.search(/https?:\/\//i);
    if(rawIdx!==-1)return cleaned.slice(rawIdx);
    return cleaned;
  }
  function reconstructCdnSrcset(rawSrcset){
    if(!rawSrcset)return null;
    const decAll=(()=>{try{return decodeURIComponent(rawSrcset)}catch{return rawSrcset}})();
    if(!decAll.includes('cdn-cgi/image/'))return null;
    let building='';
    for(const rawPart of rawSrcset.split(',')){
      const hasDesc=/\s+\d+(?:\.\d+)?[wx]\s*$/i.test(rawPart);
      let piece=decodePart(rawPart);if(!piece)continue;
      if(piece.includes('cdn-cgi/image/')){
        building=piece;
        if(/\/cdn-cgi\/image\/[^/]+\/.+\.(?:png|jpe?g|webp|gif|avif|jfif|svg)/i.test(building))return building;
        continue;
      }
      if(building){
        piece=piece.replace(/^https?:\/\/[^/]+\//i,'').replace(/^\/+/,'');
        building+=','+piece;
        if(hasDesc||/\/cdn-cgi\/image\/[^/]+\/.+/i.test(building))return building;
      }
    }
    return building&&/\/cdn-cgi\/image\/[^/]+\/.+/i.test(building)?building:null;
  }
  function applyImgSrc(img,rawUrl,context,frame){
    img.removeAttribute('loading');
    const rw=globalThis[K_CORE]?.rewriteUrl;
    const origin=context.client?.url||(frame.url?new URL(frame.url):null);
    if(typeof rw==='function'&&frame?.context&&origin){
      try{img.setAttribute('src',rw(rawUrl,frame.context,{origin}));return}catch{}
    }
    img.src=rawUrl;
  }
  function fixMediaEl(el,context,frame){
    if(!el||el.nodeType!==1)return;
    if(el.tagName==='PICTURE'){
      const img=el.querySelector('img');let fixed=null;
      el.querySelectorAll('source[srcset]').forEach(srcEl=>{
        const candidate=reconstructCdnSrcset(srcEl.getAttribute('srcset'));
        if(candidate&&!fixed)fixed=candidate;
        if(candidate)srcEl.remove();
      });
      if(img){
        const imgCand=reconstructCdnSrcset(img.getAttribute('srcset'));
        if(imgCand){if(!fixed)fixed=imgCand;img.removeAttribute('srcset')}
        if(fixed)applyImgSrc(img,fixed,context,frame);
      }
      return;
    }
    if(el.tagName==='SOURCE'){
      const pic=el.parentElement;
      if(pic&&pic.tagName==='PICTURE'){fixMediaEl(pic,context,frame);return}
      if(reconstructCdnSrcset(el.getAttribute('srcset')))el.remove();
      return;
    }
    if(el.tagName==='IMG'){
      const fixed=reconstructCdnSrcset(el.getAttribute('srcset'));
      if(fixed){el.removeAttribute('srcset');applyImgSrc(el,fixed,context,frame)}
    }
  }
  function cleanTree(root,context,frame){
    if(!root||(root.nodeType!==1&&root.nodeType!==9))return;
    if(root.nodeType===1)fixMediaEl(root,context,frame);
    if(root.querySelectorAll)root.querySelectorAll('picture,source[srcset],img[srcset]').forEach(el=>fixMediaEl(el,context,frame));
  }
  class MediaCompatPlugin extends ManagedPlugin{
    constructor(){super('media-compat');this.dependencies=[]}
    install(frame){
      this.tap(frame.hooks.init.post,context=>{
        const doc=context.document;if(!doc)return;
        cleanTree(doc,context,frame);
        doc.addEventListener('DOMContentLoaded',()=>cleanTree(doc,context,frame));
        context.window.addEventListener('load',()=>cleanTree(doc,context,frame));
        const mo=new context.window.MutationObserver(muts=>{
          for(const m of muts){
            if(m.type==='attributes')fixMediaEl(m.target,context,frame);
            else m.addedNodes.forEach(n=>cleanTree(n,context,frame));
          }
        });
        mo.observe(doc,{subtree:true,childList:true,attributes:true,attributeFilter:['srcset']});
      });
    }
  }
  return new MediaCompatPlugin();
}

let tabs=[{id:1,url:null,title:'New Tab',type:'home'}],activeTab=1,nextId=2;
export function getTabs(){return tabs}
export function setTabs(t){tabs=t}
export function getActiveTabId(){return activeTab}
export function setActiveTabId(id){activeTab=id}
export function nextTabId(){return nextId++}

function attachFrame(tab,ctrl){
  if(tab.frame&&tab.iframe)return;
  const utils=globalThis[K_UTILS];
  const iframe=document.createElement('iframe');
  iframe.setAttribute('allow','fullscreen; gamepad; autoplay; clipboard-read; clipboard-write');
  iframe.addEventListener('load',()=>{
    if(tab.id===activeTab)loader.classList.remove('active');
    try{
      const doc=iframe.contentDocument;
      if(doc&&!doc.__pixelBlankHooked){
        doc.__pixelBlankHooked=true;
        doc.addEventListener('click',ev=>{
          const a=ev.target?.closest?.('a');if(!a)return;
          const rawHref=(a.getAttribute('href')||'').trim().toLowerCase();
          if(rawHref===BLANK_URI||rawHref.startsWith(BLANK_PRE)){ev.preventDefault();ev.stopPropagation();addTab({type:'home',title:'New Tab'})}
        },true);
      }
    }catch{}
  });
  wrap.appendChild(iframe);
  tab.iframe=iframe;
  const plugins=[
    new utils.UrlWatcherPlugin(url=>{
      if(String(url).toLowerCase().startsWith(BLANK_PRE)){addTab({type:'home',title:'New Tab'});return}
      tab.url=url;tab.title=tabTitle(url);
      if(tab.id===activeTab){barInput.value=url;loader.classList.remove('active')}
      renderTabs();
    }),
    new utils.CatchEscapedLinksPlugin(url=>{
      if(url.href.toLowerCase().startsWith(BLANK_PRE))addTab({type:'home',title:'New Tab'});
      else openEmbeddedTab(url.href);
      return new URL(location.href);
    })
  ];
  const histCompat=createHistoryCompatPlugin();if(histCompat)plugins.push(histCompat);
  const mediaCompat=createMediaCompatPlugin();if(mediaCompat)plugins.push(mediaCompat);
  tab.frame=ctrl.createFrame(iframe,{plugins});
}

export function renderTabs(){
  tabBar.querySelectorAll('.tab').forEach(t=>t.remove());
  tabs.forEach(tab=>{
    const el=document.createElement('div');
    el.className='tab'+(tab.id===activeTab?' active':'');
    const titleSpan=document.createElement('span');titleSpan.className='tab-title';titleSpan.textContent=tab.title;
    const closeSpan=document.createElement('span');closeSpan.className='tab-close';closeSpan.textContent='×';
    el.append(titleSpan,closeSpan);
    el.addEventListener('click',e=>{if(e.target===closeSpan)closeTab(tab.id);else switchTab(tab.id)});
    tabBar.insertBefore(el,tabAdd);
  });
}

export function addTab(o={}){const id=nextId++;const tab={id,type:o.type||'url',url:o.url||null,title:o.title||'New Tab',query:o.query||'',iframe:null,frame:null};tabs.push(tab);activeTab=id;renderTabs();activateTab(tab);return id}
export function openEmbeddedTab(targetUrl){const id=addTab({type:'url',url:targetUrl,title:tabTitle(targetUrl)});navigateTab(tabs.find(t=>t.id===id),targetUrl)}

async function runSmartSearch(tab,q){
  tab.type='search';tab.query=q;tab.url='';tab.title=q;
  renderTabs();activateTab(tab);
  const cont=document.getElementById('searchContainer');
  cont.textContent='';
  const loading=document.createElement('div');loading.className='search-meta';loading.textContent=`Searching "${q}"...`;
  cont.appendChild(loading);
  try{
    const r=await fetch(`/api/search?q=${encodeURIComponent(q)}`);
    const data=await r.json();
    if(tab.id!==activeTab||tab.query!==q)return;
    cont.textContent='';
    const meta=document.createElement('div');meta.className='search-meta';
    meta.textContent=`Results for "${q}" via ${data.source||'Search'} (${data.results?.length||0} results)`;
    cont.appendChild(meta);
    if(data.instant){
      const box=document.createElement('div');box.className='instant-box';
      const h=document.createElement('h3');h.textContent=data.instant.title;
      const p=document.createElement('p');p.textContent=data.instant.extract;
      const btn=document.createElement('button');btn.className='secondary-btn';btn.textContent='Open Wikipedia Page';
      btn.onclick=()=>navigateTab(tab,data.instant.url);
      box.append(h,p,btn);cont.appendChild(box);
    }
    if(!data.results||data.results.length===0){
      const empty=document.createElement('div');empty.className='search-card';empty.textContent='No results found. Try switching Search Engine in Settings or typing a full website URL.';
      cont.appendChild(empty);return;
    }
    data.results.forEach(res=>{
      const card=document.createElement('div');card.className='search-card';
      card.onclick=()=>navigateTab(tab,res.url);
      const u=document.createElement('div');u.className='sc-url';u.textContent=res.url;
      const t=document.createElement('div');t.className='sc-title';t.textContent=res.title;
      const s=document.createElement('div');s.className='sc-snip';s.textContent=res.snippet||'';
      card.append(u,t,s);cont.appendChild(card);
    });
  }catch(err){
    cont.textContent='';const e=document.createElement('div');e.className='search-card';e.textContent='Search error: '+err.message;cont.appendChild(e);
  }
}

export async function navigateTab(tab,targetUrl){
  if(!tab||!targetUrl)return;
  if(targetUrl.toLowerCase().startsWith(BLANK_PRE)){addTab({type:'home',title:'New Tab'});return}
  tab.type='url';tab.url=targetUrl;tab.title=tabTitle(targetUrl);
  renderTabs();activateTab(tab);loader.classList.add('active');
  try{
    const ctrl=await ensureRuntime();
    attachFrame(tab,ctrl);
    tabs.forEach(t=>{if(t.iframe)t.iframe.classList.toggle('active',t.id===activeTab)});
    tab.frame.go(targetUrl);
  }catch(err){
    loader.classList.remove('active');
    showToast('Connection error: '+err.message,4500);
  }
}

export function activateTab(tab){
  document.getElementById('searchPanel').classList.remove('active');
  document.getElementById('chatPanel').classList.remove('active');
  document.getElementById('aiPanel').classList.remove('active');
  document.getElementById('gamesPanel').classList.remove('active');
  document.getElementById('managePanel').classList.remove('active');
  wrap.classList.remove('visible');
  loader.classList.remove('active');
  tabs.forEach(t=>{if(t.iframe)t.iframe.classList.remove('active')});
  if(tab.type==='home'){newtab.classList.remove('hidden');barInput.value='';homeInput.focus()}
  else if(tab.type==='search'){newtab.classList.add('hidden');document.getElementById('searchPanel').classList.add('active');barInput.value=tab.query||''}
  else if(tab.type==='chat'){newtab.classList.add('hidden');document.getElementById('chatPanel').classList.add('active');barInput.value=INT_SCHEME+'chat';callbacks.onTabActivate?.(tab)}
  else if(tab.type==='ai'){newtab.classList.add('hidden');document.getElementById('aiPanel').classList.add('active');barInput.value=INT_SCHEME+'ai';document.getElementById('aiInput').focus()}
  else if(tab.type==='games'){newtab.classList.add('hidden');document.getElementById('gamesPanel').classList.add('active');barInput.value=INT_SCHEME+'games';initGamesLibrary()}
  else if(tab.type==='manage'){newtab.classList.add('hidden');document.getElementById('managePanel').classList.add('active');barInput.value=INT_SCHEME+'staff';callbacks.onTabActivate?.(tab)}
  else if(tab.type==='url'){newtab.classList.add('hidden');wrap.classList.add('visible');barInput.value=tab.url||'';if(tab.iframe)tab.iframe.classList.add('active')}
}

function closeTab(id){
  const i=tabs.findIndex(t=>t.id===id);if(i===-1)return;
  const [removed]=tabs.splice(i,1);
  if(removed.iframe)removed.iframe.remove();
  if(removed.frame&&Array.isArray(runtimeCtrl?.frames)){
    const fi=runtimeCtrl.frames.indexOf(removed.frame);
    if(fi!==-1)runtimeCtrl.frames.splice(fi,1);
  }
  if(tabs.length===0){tabs.push({id:nextId++,url:null,title:'New Tab',type:'home'});activeTab=tabs[0].id;renderTabs();activateTab(tabs[0])}
  else if(activeTab===id){activeTab=tabs[Math.min(i,tabs.length-1)].id;renderTabs();activateTab(tabs.find(t=>t.id===activeTab))}
  else renderTabs();
}

function switchTab(id){activeTab=id;renderTabs();const t=tabs.find(t=>t.id===id);if(t)activateTab(t)}
function tabTitle(u){try{const p=new URL(u);if((p.hostname.replace('www.','')==='duckduckgo.com'||p.hostname==='html.duckduckgo.com'||p.hostname.replace('www.','')==='bing.com')&&p.searchParams.get('q'))return p.searchParams.get('q');return p.hostname.replace('www.','')}catch{return u}}
function isDirectSite(u){
  if(/^https?:\/\//i.test(u))return true;
  return !/\s/.test(u)&&(/^localhost(:\d+)?([/?#].*)?$/i.test(u)||/^([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(u)||/^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#].*)?$/i.test(u));
}
function handleInternalUrl(r){
  const u=r.trim().toLowerCase();
  if(u===BLANK_URI||u.startsWith(BLANK_PRE)){addTab({type:'home',title:'New Tab'});return true}
  if(u===INT_SCHEME+'chat'||u===INT_SCHEME+'/chat'){openChat();return true}
  if(u===INT_SCHEME+'ai'||u===INT_SCHEME+'/ai'){openAI();return true}
  if(u===INT_SCHEME+'games'||u===INT_SCHEME+'/games'){openGames();return true}
  if(u===INT_SCHEME+'staff'||u===INT_SCHEME+'/staff'||u===INT_SCHEME+atob("YWRtaW4=")){openManage();return true}
  return false;
}

export function openChat(){if(callbacks.canAccessType&&!callbacks.canAccessType('chat'))return;const ex=tabs.find(t=>t.type==='chat');if(ex){activeTab=ex.id;renderTabs();activateTab(ex)}else addTab({type:'chat',title:'Chat'})}
export function openManage(){if(callbacks.canAccessType&&!callbacks.canAccessType('manage'))return;const ex=tabs.find(t=>t.type==='manage');if(ex){activeTab=ex.id;renderTabs();activateTab(ex)}else addTab({type:'manage',title:'Staff'})}
export function openAI(){if(callbacks.canAccessType&&!callbacks.canAccessType('ai'))return;const ex=tabs.find(t=>t.type==='ai');if(ex){activeTab=ex.id;renderTabs();activateTab(ex)}else addTab({type:'ai',title:'Pixel AI'})}
export function openGames(){const ex=tabs.find(t=>t.type==='games');if(ex){activeTab=ex.id;renderTabs();activateTab(ex)}else addTab({type:'games',title:'Games'})}

document.getElementById('chatTile').addEventListener('click',openChat);
document.getElementById('aiTile').addEventListener('click',openAI);
document.getElementById('gamesTile').addEventListener('click',openGames);
document.getElementById('manageTile').addEventListener('click',openManage);

function load(r,tabId){
  if(handleInternalUrl(r))return;
  const raw=r.trim();if(!raw)return;
  tabId=tabId||activeTab;
  let tab=tabs.find(x=>x.id===tabId);
  if(!tab){const nid=addTab({type:'home',title:raw});tab=tabs.find(x=>x.id===nid)}
  if(isDirectSite(raw)){
    const target=/^https?:\/\//i.test(raw)?raw:'https://'+raw;
    showToast('-> '+target);navigateTab(tab,target);return;
  }
  const engine=localStorage.getItem('pixel_search_engine')||DEFAULT_SEARCH;
  if(engine==='smart')runSmartSearch(tab,raw);
  else{const target=engine+encodeURIComponent(raw);showToast('-> '+target);navigateTab(tab,target)}
}

tabAdd.addEventListener('click',()=>addTab({type:'home',title:'New Tab'}));
barInput.addEventListener('keydown',e=>{if(e.key==='Enter')load(barInput.value)});
homeInput.addEventListener('keydown',e=>{if(e.key==='Enter')load(homeInput.value)});
document.getElementById('backBtn').addEventListener('click',()=>{
  const cur=tabs.find(t=>t.id===activeTab);
  if(cur&&cur.type==='url'&&cur.frame){cur.frame.back();return}
  const h=tabs.find(t=>t.type==='home');
  if(h){activeTab=h.id;renderTabs();activateTab(h)}else addTab({type:'home',title:'New Tab'});
});
document.getElementById('logoBtn').addEventListener('click',()=>{
  const h=tabs.find(t=>t.type==='home');
  if(h){activeTab=h.id;renderTabs();activateTab(h)}else addTab({type:'home',title:'New Tab'});
});

renderTabs();
activateTab(tabs[0]);
