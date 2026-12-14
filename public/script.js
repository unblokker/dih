import{initializeApp}from"https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import{getAuth,createUserWithEmailAndPassword,signInWithEmailAndPassword,onAuthStateChanged,signOut}from"https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import{getFirestore,collection,doc,addDoc,getDoc,onSnapshot,query,orderBy,where,serverTimestamp,limit as fbLimit,setDoc,updateDoc,deleteDoc,getDocs,writeBatch,arrayUnion,arrayRemove}from"https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig={apiKey:"AIzaSyBhA-QbHGTeiea_LOcSFXWYzo1Mt0YSJh8",authDomain:"accountgame-af382.firebaseapp.com",projectId:"accountgame-af382",storageBucket:"accountgame-af382.firebasestorage.app",messagingSenderId:"1082208328031",appId:"1:1082208328031:web:fdf8e550933a83eab07eea",measurementId:"G-CN8REWHRN0"};
const app=initializeApp(firebaseConfig);
const auth=getAuth(app);
const db=getFirestore(app);

const K_CORE=atob("JHNjcmFtamV0");
const K_CTRL=atob("JHNjcmFtamV0Q29udHJvbGxlcg==");
const K_UTILS=atob("JHNjcmFtamV0VXRpbHM=");
const K_CFG_PATH=atob("c2NyYW1qZXRQYXRo");
const CH_TECH=atob("cHJveHktdGFsaw==");
const BLANK_URI=atob("YWJvdXQ6Ymxhbms=");
const BLANK_PRE=atob("YWJvdXQ6");
const INT_SCHEME=atob("cGl4ZWxhdGVkOi8v");
const ROLE_MOD=atob("YWRtaW4=");

const CHANNELS=['announcements','links','general','offtopic',CH_TECH,'help','showcase','random'];
const CHANNEL_DISPLAY={[CH_TECH]:'tech-talk'};
const channelLabel=c=>CHANNEL_DISPLAY[c]||c;
const REACTIONS=['👍','❤️','😂','🔥','💀','🎉'];

const DEFAULT_SEARCH='smart';
const taglines=['say pixelated is my glorius king in chat','pixel ai is tuff'];
const taglineIdx=(parseInt(localStorage.getItem('pixel_tagline_idx')||'-1',10)+1)%taglines.length;
localStorage.setItem('pixel_tagline_idx',taglineIdx);
document.getElementById('taglineEl').textContent=taglines[taglineIdx];

let isSignup=false,currentUser=null,currentUserRole='user',currentUserUsername='',currentUserAvatar='',currentUserBio='',currentUserStatus='online',currentUserMuted=false;
let chatUnsub=null,typingUnsub=null,metaUnsub=null,announceUnsub=null,usersUnsub=null,dmsUnsub=null,aiChatsUnsub=null,banUnsub=null,muteUnsub=null,selfUnsub=null,presenceTimer=null;
let bansListUnsub=null,mutesListUnsub=null,reportsUnsub=null,logsUnsub=null;
let pendingAction=null,activeChannel='general',activeDmId=null,activeDmPeerUid=null,authAvatarData='',settingsAvatarData='';
let processedMsgIds=new Set(),allUsersMap=new Map(),dmListData=[],channelSlowmodeSec=0,replyToMsg=null;
let aiHistory=[],activeAiChatId=null,aiChatsList=[],pendingAiImage='',pendingAiTabCtx=null;
let lastChatSentMs=0,lastTypingSentMs=0;
let pingCounts={general:0,offtopic:0,[CH_TECH]:0,help:0,showcase:0,random:0,links:0,announcements:0};

const toast=document.getElementById('toast');
function showToast(m,ms=3000){toast.textContent=m;toast.classList.add('show');setTimeout(()=>toast.classList.remove('show'),ms)}
function safeAvatarUrl(u){return(typeof u==='string'&&u.length<=60000&&/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(u))?u:''}
function safeHttpUrl(u){return(typeof u==='string'&&/^https?:\/\/[^\s"'<>]+$/i.test(u.trim()))?u.trim():''}
function validUsername(name){return /^[A-Za-z0-9_.-]{2,24}$/.test(name)}
function isModOrOwner(role){return role===ROLE_MOD||role==='owner'}
function roleCssClass(role){return role==='owner'?'owner':(role===ROLE_MOD?'mod':'user')}
function escapeHtml(t){const d=document.createElement('div');d.textContent=String(t??'');return d.innerHTML}

function getDmReadMap(){try{return JSON.parse(localStorage.getItem('pixel_dm_read')||'{}')}catch{return{}}}
function markDmRead(dmId){const m=getDmReadMap();m[dmId]=Date.now();localStorage.setItem('pixel_dm_read',JSON.stringify(m))}

function fileToDataUri(f,maxSize=96,quality=0.68){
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

function renderAvatarEl(el,avatar,name){
  el.textContent='';
  const safe=safeAvatarUrl(avatar);
  if(safe){
    const img=document.createElement('img');img.src=safe;img.alt=name||'';el.appendChild(img);
  }else{
    el.textContent=name&&name[0]?name[0].toUpperCase():'?';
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
function syncAdblockToSw(){
  const enabled=localStorage.getItem('pixel_adblock')!=='false';
  try{navigator.serviceWorker.controller?.postMessage({type:'SET_ADBLOCK',enabled})}catch{}
}
function openSettings(tabName='tabview'){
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

  const signedIn=!!currentUser;
  document.getElementById('settingsProfileSignedIn').style.display=signedIn?'block':'none';
  document.getElementById('settingsProfileSignedOut').style.display=signedIn?'none':'block';
  if(signedIn){
    settingsAvatarData=currentUserAvatar;
    renderAvatarEl(document.getElementById('settingsAvatarPreview'),settingsAvatarData,currentUserUsername);
    document.getElementById('settingsStatusSelect').value=currentUserStatus||'online';
    document.getElementById('settingsUsernameInput').value=currentUserUsername;
    document.getElementById('settingsBioInput').value=currentUserBio;
  }
  settingsModal.classList.add('show');
}
function closeSettings(){settingsModal.classList.remove('show');recordingQuick=false}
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

document.getElementById('settingsSignInBtn').addEventListener('click',()=>{closeSettings();showAuth('Profile')});
document.getElementById('settingsSignOutBtn').addEventListener('click',()=>{closeSettings();signOut(auth)});
document.getElementById('settingsChangeAvatarBtn').addEventListener('click',()=>document.getElementById('settingsAvatarInput').click());
document.getElementById('settingsAvatarInput').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;
  settingsAvatarData=await fileToDataUri(f,96,0.68);
  renderAvatarEl(document.getElementById('settingsAvatarPreview'),settingsAvatarData,currentUserUsername);
  e.target.value='';
});
document.getElementById('settingsRemoveAvatarBtn').addEventListener('click',()=>{
  settingsAvatarData='';
  renderAvatarEl(document.getElementById('settingsAvatarPreview'),'',currentUserUsername);
});
document.getElementById('saveProfileBtn').addEventListener('click',async()=>{
  if(!currentUser)return;
  const newName=document.getElementById('settingsUsernameInput').value.trim();
  const newBio=document.getElementById('settingsBioInput').value.trim().slice(0,200);
  const newStatus=document.getElementById('settingsStatusSelect').value;
  if(!validUsername(newName)){showToast('Username: 2-24 chars (letters, numbers, _ . -)');return}
  try{
    const newLower=newName.toLowerCase(),oldLower=currentUserUsername.toLowerCase();
    if(newLower!==oldLower){
      const existing=await getDoc(doc(db,'usernames',newLower));
      if(existing.exists()&&existing.data().uid!==currentUser.uid){showToast('Username is already taken');return}
      await setDoc(doc(db,'usernames',newLower),{uid:currentUser.uid});
      if(oldLower){try{await deleteDoc(doc(db,'usernames',oldLower))}catch{}}
    }
    await updateDoc(doc(db,'users',currentUser.uid),{
      username:newName,usernameLower:newLower,bio:newBio,statusMode:newStatus,
      avatar:safeAvatarUrl(settingsAvatarData),updatedAt:serverTimestamp()
    });
    currentUserUsername=newName;currentUserBio=newBio;currentUserStatus=newStatus;
    currentUserAvatar=safeAvatarUrl(settingsAvatarData);
    updateProfileUI();
    showToast('Profile updated');
  }catch(err){showToast('Save failed: '+err.message)}
});

function updateProfileUI(){
  const signedIn=!!currentUser;
  const av=document.getElementById('profileAvatar');
  av.textContent='';
  if(signedIn){
    renderAvatarEl(av,currentUserAvatar,currentUserUsername);
    document.getElementById('profileName').textContent=currentUserUsername||'User';
    const r=document.getElementById('profileRole');
    r.textContent=currentUserRole+(currentUserStatus!=='online'?' · '+currentUserStatus:'');
    r.className='profile-role '+roleCssClass(currentUserRole);
  }else{
    av.textContent='?';document.getElementById('profileName').textContent='User';
  }

  const hubAv=document.getElementById('hubAvatar');
  hubAv.textContent='';
  if(signedIn&&safeAvatarUrl(currentUserAvatar)){
    const img=document.createElement('img');img.src=safeAvatarUrl(currentUserAvatar);hubAv.appendChild(img);
  }else{
    const sp=document.createElement('span');sp.textContent=signedIn&&currentUserUsername?currentUserUsername[0].toUpperCase():'?';hubAv.appendChild(sp);
  }
  const dot=document.createElement('span');
  dot.className='hub-dot '+(signedIn?(currentUserStatus||'online'):'guest');
  hubAv.appendChild(dot);

  document.getElementById('hubName').textContent=signedIn?(currentUserUsername||'User'):'Guest';
  const hRole=document.getElementById('hubRole');
  hRole.textContent=signedIn?currentUserRole:'not signed in';
  hRole.className='hub-role '+(signedIn?roleCssClass(currentUserRole):'');

  const actions=document.getElementById('hubActions');
  actions.textContent='';
  if(signedIn){
    const editBtn=document.createElement('button');editBtn.className='hub-btn';editBtn.textContent='EDIT';editBtn.onclick=()=>openSettings('profile');
    const outBtn=document.createElement('button');outBtn.className='hub-btn';outBtn.textContent='OUT';outBtn.onclick=()=>signOut(auth);
    actions.append(editBtn,outBtn);
  }else{
    const inBtn=document.createElement('button');inBtn.className='hub-btn';inBtn.textContent='SIGN IN';inBtn.onclick=()=>showAuth('your account');
    actions.append(inBtn);
  }
}

document.getElementById('hubAvatar').addEventListener('click',()=>{if(currentUser)openProfileModal(currentUser.uid);else showAuth('your account')});
document.getElementById('hubInfo').addEventListener('click',()=>{if(currentUser)openProfileModal(currentUser.uid);else showAuth('your account')});
document.getElementById('profileAvatar').addEventListener('click',()=>{if(currentUser)openProfileModal(currentUser.uid)});
document.getElementById('profileInfoBtn').addEventListener('click',()=>{if(currentUser)openProfileModal(currentUser.uid)});
document.getElementById('signoutBtn').addEventListener('click',()=>signOut(auth));

/* Auth */
function showAuth(w){pendingAction=w;document.getElementById('authSubtitle').textContent='Sign in to use '+w;document.getElementById('authOverlay').classList.add('show');document.getElementById('authEmail').focus()}
function hideAuth(){document.getElementById('authOverlay').classList.remove('show');pendingAction=null}
document.getElementById('authCancel').addEventListener('click',hideAuth);
function toggleAuthMode(){isSignup=!isSignup;document.getElementById('authBtn').textContent=isSignup?'CREATE ACCOUNT':'SIGN IN';document.getElementById('authToggleText').textContent=isSignup?'Have an account?':'No account?';document.getElementById('authToggleLink').textContent=isSignup?'Sign in':'Create one';document.getElementById('authName').style.display=isSignup?'block':'none';document.getElementById('avatarUploadRow').style.display=isSignup?'flex':'none';document.getElementById('authError').textContent=''}
document.getElementById('authToggleLink').addEventListener('click',toggleAuthMode);
document.getElementById('authAvatarPreview').addEventListener('click',()=>document.getElementById('authAvatarInput').click());
document.getElementById('authAvatarInput').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;
  authAvatarData=await fileToDataUri(f,96,0.68);
  renderAvatarEl(document.getElementById('authAvatarPreview'),authAvatarData,'?');
  e.target.value='';
});

async function handleAuth(){
  const n=document.getElementById('authName').value.trim(),e=document.getElementById('authEmail').value.trim(),p=document.getElementById('authPass').value.trim(),err=document.getElementById('authError');
  err.textContent='';
  if(isSignup&&!validUsername(n)){err.textContent='Username must be 2-24 chars (letters, numbers, _ . -)';return}
  if(!e||!p){err.textContent='Fill in all fields';return}
  try{
    if(isSignup){
      const lower=n.toLowerCase();
      const taken=await getDoc(doc(db,'usernames',lower));
      if(taken.exists()){err.textContent='Username already taken';return}
      const c=await createUserWithEmailAndPassword(auth,e,p);
      await setDoc(doc(db,'usernames',lower),{uid:c.user.uid});
      await setDoc(doc(db,'users',c.user.uid),{
        username:n,usernameLower:lower,role:'user',bio:'',statusMode:'online',
        avatar:safeAvatarUrl(authAvatarData),online:true,lastSeen:serverTimestamp(),createdAt:serverTimestamp()
      });
      currentUserUsername=n;currentUserRole='user';currentUserStatus='online';currentUserAvatar=safeAvatarUrl(authAvatarData);currentUserBio='';
    }else{
      await signInWithEmailAndPassword(auth,e,p);
    }
  }catch(ex){
    err.textContent=(ex.code||ex.message||'auth error').replace('auth/','').replace(/([A-Z])/g,' $1').toLowerCase();
  }
}
document.getElementById('authBtn').addEventListener('click',handleAuth);
document.getElementById('authPass').addEventListener('keydown',e=>{if(e.key==='Enter')handleAuth()});
document.getElementById('authEmail').addEventListener('keydown',e=>{if(e.key==='Enter')document.getElementById('authPass').focus()});

/* Presence & Auth State */
function isUserOnline(u){
  if(!u||u.online===false||u.statusMode==='invisible')return false;
  const ms=u.lastSeen?.toMillis?u.lastSeen.toMillis():0;
  return ms>0&&(Date.now()-ms)<90_000;
}
async function pingPresence(online=true){
  if(!currentUser)return;
  try{await updateDoc(doc(db,'users',currentUser.uid),{online,lastSeen:serverTimestamp()})}catch{}
}
window.addEventListener('beforeunload',()=>{if(currentUser)pingPresence(false)});

function stopRealtimeListeners(){
  [chatUnsub,typingUnsub,metaUnsub,announceUnsub,usersUnsub,dmsUnsub,aiChatsUnsub,banUnsub,muteUnsub,selfUnsub,bansListUnsub,mutesListUnsub,reportsUnsub,logsUnsub].forEach(fn=>{if(fn)fn()});
  chatUnsub=typingUnsub=metaUnsub=announceUnsub=usersUnsub=dmsUnsub=aiChatsUnsub=banUnsub=muteUnsub=selfUnsub=bansListUnsub=mutesListUnsub=reportsUnsub=logsUnsub=null;
  if(presenceTimer){clearInterval(presenceTimer);presenceTimer=null}
}

onAuthStateChanged(auth,async user=>{
  stopRealtimeListeners();
  currentUser=user;
  if(user){
    const bs=await getDoc(doc(db,'bans',user.uid));
    if(bs.exists()){showToast('You are banned.');signOut(auth);return}

    const us=await getDoc(doc(db,'users',user.uid));
    if(us.exists()){
      const d=us.data();
      currentUserRole=d.role||'user';currentUserUsername=d.username||'User';
      currentUserAvatar=safeAvatarUrl(d.avatar||'');currentUserBio=d.bio||'';currentUserStatus=d.statusMode||'online';
    }

    selfUnsub=onSnapshot(doc(db,'users',user.uid),snap=>{
      if(!snap.exists())return;
      const d=snap.data();
      currentUserRole=d.role||'user';currentUserUsername=d.username||'User';
      currentUserAvatar=safeAvatarUrl(d.avatar||'');currentUserBio=d.bio||'';currentUserStatus=d.statusMode||'online';
      updateProfileUI();
      document.getElementById('manageTile').classList.toggle('hidden',!isModOrOwner(currentUserRole));
      document.getElementById('manageRoleSection').style.display=currentUserRole==='owner'?'block':'none';
    });

    banUnsub=onSnapshot(doc(db,'bans',user.uid),snap=>{if(snap.exists()){showToast('You have been banned.');signOut(auth)}});
    muteUnsub=onSnapshot(doc(db,'mutes',user.uid),snap=>{currentUserMuted=snap.exists();updateChatInputState()});

    pingPresence(true);
    presenceTimer=setInterval(()=>{pingPresence(true);renderMembersSidebar()},30_000);

    usersUnsub=onSnapshot(collection(db,'users'),snap=>{
      allUsersMap.clear();
      snap.forEach(d=>allUsersMap.set(d.id,{uid:d.id,...d.data()}));
      renderMembersSidebar();renderDmList();
    });

    dmsUnsub=onSnapshot(query(collection(db,'dms'),where('participants','array-contains',user.uid)),snap=>{
      dmListData=[];
      snap.forEach(d=>dmListData.push({id:d.id,...d.data()}));
      dmListData.sort((a,b)=>(b.updatedAt?.toMillis?.()||0)-(a.updatedAt?.toMillis?.()||0));
      renderDmList();
    });

    aiChatsUnsub=onSnapshot(query(collection(db,'users',user.uid,'aiChats'),orderBy('updatedAt','desc'),fbLimit(50)),snap=>{
      aiChatsList=[];snap.forEach(d=>aiChatsList.push({id:d.id,...d.data()}));
      renderAiChatsList();
    });

    updateProfileUI();
    document.getElementById('manageTile').classList.toggle('hidden',!isModOrOwner(currentUserRole));
    document.getElementById('manageRoleSection').style.display=currentUserRole==='owner'?'block':'none';

    const act=pendingAction;
    hideAuth();
    initAnnouncements();
    if(act==='chat')openChat();
    else if(act==='ai')openAI();
    else if(act==='manage')openManage();
    else if(act==='Profile')openSettings('profile');
  }else{
    allUsersMap.clear();dmListData=[];aiChatsList=[];activeAiChatId=null;aiHistory=[];
    currentUserUsername='';currentUserRole='user';currentUserAvatar='';currentUserBio='';currentUserStatus='online';currentUserMuted=false;
    document.getElementById('chatPanel').classList.remove('active');
    document.getElementById('aiPanel').classList.remove('active');
    document.getElementById('managePanel').classList.remove('active');
    document.getElementById('manageTile').classList.add('hidden');
    newtab.classList.remove('hidden');
    updateProfileUI();
    tabs=tabs.filter(t=>!['chat','ai','manage'].includes(t.type));
    if(tabs.length===0)tabs.push({id:nextId++,url:null,title:'New Tab',type:'home'});
    activeTab=tabs[0].id;
    renderTabs();activateTab(tabs[0]);
  }
});

/* Announcements */
function showAnnouncement(t){const b=document.getElementById('announceBanner');document.getElementById('announceText').textContent=t;b.classList.add('show');setTimeout(()=>b.classList.remove('show'),5000)}
function initAnnouncements(){if(!currentUser||announceUnsub)return;announceUnsub=onSnapshot(query(collection(db,'announcements'),orderBy('createdAt','desc'),fbLimit(1)),snap=>{snap.forEach(d=>{const data=d.data();const age=Date.now()-(data.createdAt?.toMillis?data.createdAt.toMillis():0);if(age<10000)showAnnouncement(data.text)})})}

/* Chat, Replies, Reactions, Typing, DMs, Statuses & Reporting */
function getChannelIcon(n){
  if(n==='announcements')return'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l18-5v12L3 13v-2z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';
  if(n==='links')return'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13.544 10.456a4.368 4.368 0 0 0-6.176 0l-3.089 3.088a4.367 4.367 0 1 0 6.177 6.177L12 18.177"/><path d="M10.456 13.544a4.368 4.368 0 0 0 6.176 0l3.089-3.088a4.367 4.367 0 1 0-6.177-6.177L12 5.823"/></svg>';
  return'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
}
function canWriteInChannel(n){
  if(currentUserMuted)return false;
  if(activeDmId)return true;
  if(n==='announcements')return isModOrOwner(currentUserRole);
  if(n==='links')return currentUserRole==='owner';
  return true;
}
function updateChatInputState(){
  const cw=canWriteInChannel(activeChannel);
  const ie=document.getElementById('chatInput'),sb=document.getElementById('chatSend');
  if(currentUserMuted)ie.placeholder='You are muted';
  else if(activeDmId){
    const peer=allUsersMap.get(activeDmPeerUid);
    ie.placeholder='Message @'+(peer?.username||'user')+'...';
  }else{
    const slowTxt=channelSlowmodeSec>0&&!isModOrOwner(currentUserRole)?` (${channelSlowmodeSec}s slowmode)`:'';
    ie.placeholder=cw?`Message #${channelLabel(activeChannel)}${slowTxt}... (@user or #channel)`:'Read-only channel';
  }
  ie.disabled=!cw;sb.disabled=!cw;
}

function renderChannelBadges(){
  document.querySelectorAll('.channel[data-ch]').forEach(ch=>{
    const raw=ch.dataset.ch,n=raw==='tech-talk'?CH_TECH:raw,b=ch.querySelector('.ping-badge');
    if(!b)return;
    const c=pingCounts[n]||0;
    if(c>0&&(n!==activeChannel||activeDmId)){b.textContent=c>99?'99+':c;b.style.display='flex'}
    else b.style.display='none';
  });
}
function clearChannelPing(n){pingCounts[n]=0;renderChannelBadges()}

function renderMembersSidebar(){
  const onList=document.getElementById('onlineMembersList');
  const offList=document.getElementById('offlineMembersList');
  const filter=(document.getElementById('memberFilterInput').value||'').trim().toLowerCase();
  onList.textContent='';offList.textContent='';
  const users=[...allUsersMap.values()]
    .filter(u=>!filter||(u.username||'').toLowerCase().includes(filter))
    .sort((a,b)=>(a.username||'').localeCompare(b.username||''));
  let onCount=0,offCount=0;
  users.forEach(u=>{
    const on=isUserOnline(u);
    if(on)onCount++;else offCount++;
    const item=document.createElement('div');
    item.className='member-item'+(on?'':' offline');
    item.onclick=()=>openProfileModal(u.uid);
    const av=document.createElement('div');av.className='member-av';
    renderAvatarEl(av,u.avatar,u.username);
    const dot=document.createElement('span');
    const st=on?(u.statusMode==='idle'?'idle':(u.statusMode==='dnd'?'dnd':'on')):'off';
    dot.className='member-status-dot '+st;
    av.appendChild(dot);

    const meta=document.createElement('div');meta.className='member-meta';
    const nm=document.createElement('div');nm.className='member-name';nm.textContent=u.username||'User';
    const rl=document.createElement('div');rl.className='member-role '+roleCssClass(u.role||'user');rl.textContent=u.role||'user';
    meta.append(nm,rl);
    item.append(av,meta);
    if(on)onList.appendChild(item);else offList.appendChild(item);
  });
  document.getElementById('onlineCountTitle').textContent='ONLINE — '+onCount;
  document.getElementById('offlineCountTitle').textContent='OFFLINE — '+offCount;
}
document.getElementById('memberFilterInput').addEventListener('input',renderMembersSidebar);

function renderDmList(){
  const list=document.getElementById('dmList');
  list.textContent='';
  if(!currentUser)return;
  const readMap=getDmReadMap();
  dmListData.forEach(dm=>{
    const peerUid=(dm.participants||[]).find(id=>id!==currentUser.uid);
    if(!peerUid)return;
    const peer=allUsersMap.get(peerUid);
    const peerName=peer?.username||dm.participantNames?.[peerUid]||'User';
    const peerAv=peer?.avatar||dm.participantAvatars?.[peerUid]||'';
    const row=document.createElement('div');
    row.className='channel'+(activeDmId===dm.id?' active':'');
    row.onclick=()=>openDmThread(dm.id,peerUid);

    const av=document.createElement('div');av.className='dm-avatar-mini';renderAvatarEl(av,peerAv,peerName);
    const lbl=document.createElement('span');lbl.className='ch-label';lbl.textContent='@ '+peerName;
    row.append(av,lbl);

    const updatedMs=dm.updatedAt?.toMillis?dm.updatedAt.toMillis():0;
    const lastRead=readMap[dm.id]||0;
    if(activeDmId!==dm.id&&dm.lastSenderUid&&dm.lastSenderUid!==currentUser.uid&&updatedMs>lastRead){
      const badge=document.createElement('span');badge.className='ping-badge';badge.textContent='1';
      row.appendChild(badge);
    }
    list.appendChild(row);
  });
}

async function startDmWith(peerUid){
  if(!currentUser||!peerUid||peerUid===currentUser.uid)return;
  const pair=[currentUser.uid,peerUid].sort(),dmId=pair[0]+'_'+pair[1];
  const peer=allUsersMap.get(peerUid),ref=doc(db,'dms',dmId);
  const snap=await getDoc(ref);
  if(!snap.exists()){
    await setDoc(ref,{
      participants:pair,
      participantNames:{[currentUser.uid]:currentUserUsername,[peerUid]:peer?.username||'User'},
      participantAvatars:{[currentUser.uid]:currentUserAvatar,[peerUid]:safeAvatarUrl(peer?.avatar||'')},
      updatedAt:serverTimestamp()
    });
  }
  closeProfileModal();closeDmPicker();openChat();openDmThread(dmId,peerUid);
}

function openDmThread(dmId,peerUid){
  activeDmId=dmId;activeDmPeerUid=peerUid;
  markDmRead(dmId);
  document.querySelectorAll('.channel').forEach(c=>c.classList.remove('active'));
  renderDmList();
  const peer=allUsersMap.get(peerUid);
  const hdr=document.getElementById('chatChannelName');
  hdr.textContent='@ '+(peer?.username||'Direct Message');
  hdr.onclick=()=>{if(activeDmPeerUid)openProfileModal(activeDmPeerUid)};
  clearReply();updateChatInputState();initChat();
  document.getElementById('chatInput').focus();
}

function switchChannel(chName){
  const mapped=chName==='tech-talk'?CH_TECH:chName;
  if(!CHANNELS.includes(mapped))return;
  activeDmId=null;activeDmPeerUid=null;activeChannel=mapped;
  document.querySelectorAll('.channel').forEach(c=>{
    const id=c.dataset.ch==='tech-talk'?CH_TECH:c.dataset.ch;
    c.classList.toggle('active',id===mapped);
  });
  const hdr=document.getElementById('chatChannelName');
  hdr.innerHTML=getChannelIcon(mapped)+' #'+escapeHtml(channelLabel(mapped));
  hdr.onclick=null;
  clearChannelPing(mapped);clearReply();updateChatInputState();initChat();
  if(canWriteInChannel(activeChannel))document.getElementById('chatInput').focus();
}

document.querySelectorAll('.channel[data-ch]').forEach(ch=>ch.addEventListener('click',()=>switchChannel(ch.dataset.ch)));
document.getElementById('toggleMembersBtn').addEventListener('click',()=>document.getElementById('chatMembers').classList.toggle('collapsed'));

const dmPickerModal=document.getElementById('dmPickerModal');
function closeDmPicker(){dmPickerModal.classList.remove('show')}
function renderDmPickerList(){
  const q=(document.getElementById('dmPickerSearch').value||'').trim().toLowerCase();
  const list=document.getElementById('dmPickerList');
  list.textContent='';
  [...allUsersMap.values()]
    .filter(u=>u.uid!==currentUser?.uid&&(!q||(u.username||'').toLowerCase().includes(q)))
    .sort((a,b)=>(a.username||'').localeCompare(b.username||''))
    .forEach(u=>{
      const row=document.createElement('div');
      row.className='member-item';
      row.onclick=()=>startDmWith(u.uid);
      const av=document.createElement('div');av.className='member-av';renderAvatarEl(av,u.avatar,u.username);
      const dot=document.createElement('span');dot.className='member-status-dot '+(isUserOnline(u)?'on':'off');av.appendChild(dot);
      const meta=document.createElement('div');meta.className='member-meta';
      const nm=document.createElement('div');nm.className='member-name';nm.textContent=u.username||'User';
      const rl=document.createElement('div');rl.className='member-role '+roleCssClass(u.role||'user');rl.textContent=u.role||'user';
      meta.append(nm,rl);row.append(av,meta);list.appendChild(row);
    });
}
document.getElementById('openDmPickerBtn').addEventListener('click',()=>{
  if(!currentUser)return;
  document.getElementById('dmPickerSearch').value='';
  renderDmPickerList();
  dmPickerModal.classList.add('show');
  document.getElementById('dmPickerSearch').focus();
});
document.getElementById('dmPickerSearch').addEventListener('input',renderDmPickerList);
document.getElementById('closeDmPickerBtn').addEventListener('click',closeDmPicker);
dmPickerModal.addEventListener('click',e=>{if(e.target===dmPickerModal)closeDmPicker()});

const shareTabModal=document.getElementById('shareTabModal');
function closeShareModal(){shareTabModal.classList.remove('show')}
document.getElementById('closeShareModalBtn').addEventListener('click',closeShareModal);
shareTabModal.addEventListener('click',e=>{if(e.target===shareTabModal)closeShareModal()});

document.getElementById('shareTabBtn').addEventListener('click',()=>{
  if(!currentUser){showAuth('Chat');return}
  const cur=tabs.find(t=>t.id===activeTab);
  if(!cur||cur.type!=='url'||!cur.url){showToast('Open a website tab first to share it');return}
  document.getElementById('shareTabPreview').textContent=`${cur.title} — ${cur.url}`;
  const sel=document.getElementById('shareChannelSelect');
  sel.textContent='';
  CHANNELS.filter(c=>canWriteInChannel(c)).forEach(c=>{
    const o=document.createElement('option');o.value=c;o.textContent='#'+channelLabel(c);sel.appendChild(o);
  });
  sel.value=canWriteInChannel(activeChannel)?activeChannel:'general';
  document.getElementById('shareCommentInput').value='';
  shareTabModal.classList.add('show');
});

document.getElementById('confirmShareBtn').addEventListener('click',async()=>{
  const cur=tabs.find(t=>t.id===activeTab);
  if(!cur||!cur.url||!currentUser)return;
  const ch=document.getElementById('shareChannelSelect').value;
  const comment=document.getElementById('shareCommentInput').value.trim()||`Shared ${cur.title}`;
  try{
    const colRef=collection(doc(db,'chat',ch),'messages');
    const batch=writeBatch(db);
    batch.set(doc(colRef),{
      text:comment,uid:currentUser.uid,displayName:currentUserUsername,role:currentUserRole,
      avatar:safeAvatarUrl(currentUserAvatar),
      shareCard:{title:String(cur.title||cur.url).slice(0,120),url:cur.url.slice(0,500)},
      createdAt:serverTimestamp()
    });
    batch.update(doc(db,'users',currentUser.uid),{lastMsgAt:serverTimestamp(),lastSeen:serverTimestamp(),online:true});
    await batch.commit();
    closeShareModal();showToast('Shared to #'+channelLabel(ch));
  }catch(err){showToast('Share failed: '+err.message)}
});

function setReply(id,name,text){
  replyToMsg={id,name,text:String(text||'').slice(0,200)};
  document.getElementById('replyBannerText').textContent=`Replying to @${name}: ${replyToMsg.text.slice(0,60)}`;
  document.getElementById('replyBanner').classList.add('show');
  document.getElementById('chatInput').focus();
}
function clearReply(){replyToMsg=null;document.getElementById('replyBanner').classList.remove('show')}
document.getElementById('cancelReplyBtn').addEventListener('click',clearReply);

function getActiveMessageCollection(){
  if(activeDmId)return collection(doc(db,'dms',activeDmId),'messages');
  return collection(doc(db,'chat',activeChannel),'messages');
}
function getActiveTypingCollection(){
  if(activeDmId)return collection(doc(db,'dms',activeDmId),'typing');
  return collection(doc(db,'chat',activeChannel),'typing');
}

function appendRichMessageText(container,text,isLinksChannel=false){
  const rx=/(https?:\/\/[^\s]+|www\.[^\s]+)|@everyone|@([A-Za-z0-9_.-]+)|#([a-z-]+)/gi;
  let last=0,match;
  while((match=rx.exec(text))!==null){
    if(match.index>last)container.appendChild(document.createTextNode(text.slice(last,match.index)));
    const fullMatch=match[0],url=match[1],user=match[2],ch=match[3];
    if(url){
      const clean=url.replace(/[.,!?;:)\]]+$/,''),trail=url.slice(clean.length);
      const href=safeHttpUrl(/^https?:\/\//i.test(clean)?clean:'https://'+clean);
      if(href){
        const a=document.createElement('a');a.className='chat-link';a.href=href;a.textContent=clean;
        if(isLinksChannel){a.target='_blank';a.rel='noopener noreferrer'}
        else{a.onclick=e=>{e.preventDefault();openEmbeddedTab(href)}}
        container.appendChild(a);
      }else container.appendChild(document.createTextNode(clean));
      if(trail)container.appendChild(document.createTextNode(trail));
    }else if(fullMatch.toLowerCase()==='@everyone'){
      const sp=document.createElement('span');sp.className='ping everyone';sp.textContent=fullMatch;container.appendChild(sp);
    }else if(user){
      const sp=document.createElement('span');
      sp.className='ping'+(user.toLowerCase()===currentUserUsername.toLowerCase()?' self':'');
      sp.textContent=fullMatch;
      sp.onclick=()=>{
        const found=[...allUsersMap.values()].find(u=>(u.username||'').toLowerCase()===user.toLowerCase());
        if(found)openProfileModal(found.uid);
      };
      container.appendChild(sp);
    }else if(ch&&(CHANNELS.includes(ch.toLowerCase())||ch.toLowerCase()==='tech-talk')){
      const targetCh=ch.toLowerCase()==='tech-talk'?CH_TECH:ch.toLowerCase();
      const sp=document.createElement('span');sp.className='ch-shout';sp.textContent='#'+channelLabel(targetCh);
      sp.onclick=()=>switchChannel(targetCh);container.appendChild(sp);
    }else{
      container.appendChild(document.createTextNode(fullMatch));
    }
    last=rx.lastIndex;
  }
  if(last<text.length)container.appendChild(document.createTextNode(text.slice(last)));
}

async function toggleReaction(msgId,emoji,currentArr){
  if(!currentUser||currentUserMuted)return;
  const msgRef=doc(getActiveMessageCollection(),msgId);
  const has=Array.isArray(currentArr)&&currentArr.includes(currentUser.uid);
  try{
    await updateDoc(msgRef,{[`reactions.${emoji}`]:has?arrayRemove(currentUser.uid):arrayUnion(currentUser.uid)});
  }catch(err){showToast('Reaction failed: '+err.message)}
}

async function writeModLog(action,target,details=''){
  if(!currentUser||!isModOrOwner(currentUserRole))return;
  try{
    await addDoc(collection(db,'modLogs'),{
      action,target,details,byUid:currentUser.uid,byName:currentUserUsername,createdAt:serverTimestamp()
    });
  }catch{}
}

function initChat(){
  if(!currentUser)return;
  if(chatUnsub){chatUnsub();chatUnsub=null}
  if(typingUnsub){typingUnsub();typingUnsub=null}
  if(metaUnsub){metaUnsub();metaUnsub=null}
  processedMsgIds=new Set();
  const isLinksChannel=!activeDmId&&activeChannel==='links';
  if(!activeDmId){
    clearChannelPing(activeChannel);
    metaUnsub=onSnapshot(doc(db,'chatMeta',activeChannel),snap=>{
      channelSlowmodeSec=snap.exists()?(snap.data().slowmodeSec||0):0;
      updateChatInputState();
    });
  }else{
    channelSlowmodeSec=0;
    markDmRead(activeDmId);
  }

  const typingBar=document.getElementById('typingBar');
  typingBar.textContent='';
  typingUnsub=onSnapshot(getActiveTypingCollection(),snap=>{
    const who=[];const now=Date.now();
    snap.forEach(ds=>{
      if(ds.id===currentUser.uid)return;
      const d=ds.data(),at=d.at?.toMillis?d.at.toMillis():0;
      if(now-at<7000&&d.name)who.push(d.name);
    });
    typingBar.textContent=who.length>0?who.slice(0,3).join(', ')+(who.length>1?' are typing...':' is typing...'):'';
  });

  const cm=document.getElementById('chatMessages');
  cm.textContent='';
  const colRef=getActiveMessageCollection();
  const q=query(colRef,orderBy('createdAt','desc'),fbLimit(100));
  chatUnsub=onSnapshot(q,snap=>{
    if(activeDmId)markDmRead(activeDmId);
    const msgs=[];snap.forEach(ds=>msgs.push(ds));msgs.reverse();
    cm.textContent='';
    msgs.forEach(ds=>{
      const d=ds.data(),mine=d.uid===currentUser.uid;
      const liveUser=allUsersMap.get(d.uid);
      const name=liveUser?.username||d.displayName||'Someone';
      const role=liveUser?.role||d.role||'user';
      const avatar=liveUser?.avatar||d.avatar||'';
      const time=d.createdAt?.toDate?d.createdAt.toDate().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'';

      const el=document.createElement('div');
      el.className='msg '+(mine?'mine':'other');

      const av=document.createElement('div');av.className='msg-avatar';renderAvatarEl(av,avatar,name);av.onclick=()=>openProfileModal(d.uid);
      const body=document.createElement('div');body.className='msg-body';

      const hdr=document.createElement('div');hdr.className='msg-user';
      const uname=document.createElement('span');uname.className='msg-username';uname.textContent=name;uname.onclick=()=>openProfileModal(d.uid);
      hdr.appendChild(uname);

      if(role==='owner'||role===ROLE_MOD){
        const rb=document.createElement('span');rb.className='role-badge '+roleCssClass(role);rb.textContent=role.toUpperCase();hdr.appendChild(rb);
      }

      const acts=document.createElement('div');acts.className='msg-actions';
      const replyBtn=document.createElement('button');replyBtn.className='msg-act-btn';replyBtn.title='Reply';replyBtn.textContent='↩';
      replyBtn.onclick=()=>setReply(ds.id,name,d.text||'');
      const reactBtn=document.createElement('button');reactBtn.className='msg-act-btn';reactBtn.title='React';reactBtn.textContent='☺';
      reactBtn.onclick=()=>el.classList.toggle('show-react');
      acts.append(replyBtn,reactBtn);

      if(!mine){
        const repBtn=document.createElement('button');repBtn.className='msg-act-btn';repBtn.title='Report message';repBtn.textContent='⚑';
        repBtn.onclick=async()=>{
          try{
            await addDoc(collection(db,'reports'),{
              msgId:ds.id,channel:activeDmId?'DM':activeChannel,text:String(d.text||'').slice(0,500),
              reportedUid:d.uid,reportedName:name,byUid:currentUser.uid,byName:currentUserUsername,createdAt:serverTimestamp()
            });
            showToast('Message reported to Staff');
          }catch(err){showToast('Report failed: '+err.message)}
        };
        acts.appendChild(repBtn);
      }

      if(mine||(!activeDmId&&isModOrOwner(currentUserRole))){
        const del=document.createElement('button');del.className='msg-act-btn del';del.title='Delete';del.textContent='×';
        del.onclick=async()=>{
          try{
            await deleteDoc(doc(colRef,ds.id));
            if(!mine&&isModOrOwner(currentUserRole))writeModLog('DELETE_MSG',name,String(d.text||'').slice(0,80));
          }catch(err){showToast('Delete failed: '+err.message)}
        };
        acts.appendChild(del);
      }
      hdr.appendChild(acts);
      body.appendChild(hdr);

      if(d.replyTo&&d.replyTo.text){
        const rq=document.createElement('div');rq.className='msg-reply-quote';
        rq.textContent=`↩ @${d.replyTo.name}: ${d.replyTo.text}`;
        body.appendChild(rq);
      }

      const content=document.createElement('div');
      appendRichMessageText(content,d.text||'',isLinksChannel);
      body.appendChild(content);

      if(d.shareCard&&d.shareCard.url){
        const sc=document.createElement('div');sc.className='msg-share-card';
        const st=document.createElement('div');st.className='msg-share-title';st.textContent=d.shareCard.title||d.shareCard.url;
        const su=document.createElement('div');su.className='msg-share-url';su.textContent=d.shareCard.url;
        sc.append(st,su);
        sc.onclick=()=>{const safe=safeHttpUrl(d.shareCard.url);if(safe)openEmbeddedTab(safe)};
        body.appendChild(sc);
      }

      const reacts=d.reactions||{};
      const reactKeys=Object.keys(reacts).filter(k=>Array.isArray(reacts[k])&&reacts[k].length>0);
      if(reactKeys.length>0){
        const rWrap=document.createElement('div');rWrap.className='msg-reactions';
        reactKeys.forEach(em=>{
          const pill=document.createElement('button');
          const arr=reacts[em];
          pill.className='react-pill'+(arr.includes(currentUser.uid)?' mine':'');
          pill.textContent=`${em} ${arr.length}`;
          pill.onclick=()=>toggleReaction(ds.id,em,arr);
          rWrap.appendChild(pill);
        });
        body.appendChild(rWrap);
      }

      const rBar=document.createElement('div');rBar.className='msg-react-bar';
      REACTIONS.forEach(em=>{
        const ob=document.createElement('button');ob.className='react-opt';ob.textContent=em;
        ob.onclick=()=>{el.classList.remove('show-react');toggleReaction(ds.id,em,reacts[em]||[])};
        rBar.appendChild(ob);
      });
      body.appendChild(rBar);

      const tm=document.createElement('div');tm.className='msg-time';tm.textContent=time;
      body.appendChild(tm);
      el.append(av,body);
      cm.appendChild(el);

      if(!processedMsgIds.has(ds.id)){
        processedMsgIds.add(ds.id);
        const txt=d.text||'';
        if(!activeDmId&&(txt.includes('@'+currentUserUsername)||txt.includes('@everyone'))&&d.uid!==currentUser.uid){
          pingCounts[activeChannel]=(pingCounts[activeChannel]||0)+1;
          renderChannelBadges();
        }
      }
    });
    cm.scrollTop=cm.scrollHeight;
  },err=>{
    cm.textContent='';
    const div=document.createElement('div');div.style.cssText='color:#ff6b6b;font-size:12px;text-align:center;';div.textContent='Error: '+err.message;cm.appendChild(div);
  });
}

async function sendChat(){
  const inp=document.getElementById('chatInput'),t=inp.value.trim();
  if(!t||!currentUser)return;
  if(currentUserMuted){showToast('You are muted');return}
  if(!canWriteInChannel(activeChannel)){showToast('You cannot post in this channel');return}
  if(t.length>1000){showToast('Message too long (max 1000 chars)');return}
  if(t.includes('@everyone')&&!isModOrOwner(currentUserRole)){showToast('Insufficient permission for @everyone');return}
  const now=Date.now();
  const minGap=(!activeDmId&&!isModOrOwner(currentUserRole)&&channelSlowmodeSec>0)?channelSlowmodeSec*1000:900;
  if(now-lastChatSentMs<minGap){
    showToast(`Slowmode active: wait ${Math.ceil((minGap-(now-lastChatSentMs))/1000)}s`);return;
  }
  lastChatSentMs=now;
  const savedReply=replyToMsg;
  inp.value='';clearReply();hideAutocomplete();
  try{deleteDoc(doc(getActiveTypingCollection(),currentUser.uid))}catch{}

  try{
    const colRef=getActiveMessageCollection();
    const batch=writeBatch(db);
    const msgData={
      text:t,uid:currentUser.uid,displayName:currentUserUsername,role:currentUserRole,
      avatar:safeAvatarUrl(currentUserAvatar),createdAt:serverTimestamp()
    };
    if(savedReply)msgData.replyTo=savedReply;
    batch.set(doc(colRef),msgData);
    batch.update(doc(db,'users',currentUser.uid),{lastMsgAt:serverTimestamp(),lastSeen:serverTimestamp(),online:true});
    if(activeDmId){
      batch.update(doc(db,'dms',activeDmId),{updatedAt:serverTimestamp(),lastSenderUid:currentUser.uid});
    }
    await batch.commit();
  }catch(err){
    inp.value=t;if(savedReply)setReply(savedReply.id,savedReply.name,savedReply.text);
    showToast('Failed to send: '+err.message);
  }
}

document.getElementById('chatSend').addEventListener('click',sendChat);

const chatInputEl=document.getElementById('chatInput');
const acBox=document.getElementById('chatAutocomplete');
function hideAutocomplete(){acBox.classList.remove('show');acBox.textContent=''}
chatInputEl.addEventListener('input',()=>{
  if(currentUser&&!currentUserMuted&&canWriteInChannel(activeChannel)){
    const now=Date.now();
    if(now-lastTypingSentMs>2500){
      lastTypingSentMs=now;
      setDoc(doc(getActiveTypingCollection(),currentUser.uid),{name:currentUserUsername,at:serverTimestamp()}).catch(()=>{});
    }
  }
  const val=chatInputEl.value;
  const match=val.match(/(?:^|\s)([@#])([A-Za-z0-9_.-]*)$/);
  if(!match){hideAutocomplete();return}
  const sigil=match[1],q=match[2].toLowerCase();
  let items=sigil==='@'
    ?[...allUsersMap.values()].map(u=>u.username).filter(Boolean).filter(n=>n.toLowerCase().startsWith(q)).slice(0,6)
    :CHANNELS.map(channelLabel).filter(c=>c.startsWith(q)).slice(0,6);
  if(items.length===0){hideAutocomplete();return}
  acBox.textContent='';
  items.forEach(item=>{
    const row=document.createElement('div');row.className='ac-item';row.textContent=sigil+item;
    row.onclick=()=>{chatInputEl.value=val.replace(/([@#])[A-Za-z0-9_.-]*$/,sigil+item+' ');hideAutocomplete();chatInputEl.focus()};
    acBox.appendChild(row);
  });
  acBox.classList.add('show');
});
chatInputEl.addEventListener('keydown',e=>{if(e.key==='Escape')hideAutocomplete();if(e.key==='Enter')sendChat()});

/* Profile Modal */
const profileModal=document.getElementById('profileModal');
function closeProfileModal(){profileModal.classList.remove('show')}
document.getElementById('closeProfileModalBtn').addEventListener('click',closeProfileModal);
profileModal.addEventListener('click',e=>{if(e.target===profileModal)closeProfileModal()});

async function openProfileModal(uid){
  if(!uid)return;
  let u=allUsersMap.get(uid);
  if(!u){const s=await getDoc(doc(db,'users',uid));if(s.exists())u={uid:s.id,...s.data()}}
  if(!u){showToast('User not found');return}

  renderAvatarEl(document.getElementById('pmAvatar'),u.avatar,u.username);
  const pmName=document.getElementById('pmName');pmName.textContent=u.username||'User';
  const roleBadge=document.createElement('span');
  roleBadge.className='role-badge '+roleCssClass(u.role||'user');
  roleBadge.style.cssText='font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(124,58,237,.2);color:#c4b5fd;';
  if(u.role==='owner')roleBadge.style.cssText='font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(255,50,50,.2);color:#ff6b6b;';
  roleBadge.textContent=(u.role||'user').toUpperCase();
  pmName.appendChild(roleBadge);

  const online=isUserOnline(u),pmStatus=document.getElementById('pmStatus');
  pmStatus.textContent=online?'● '+(u.statusMode==='idle'?'Idle':(u.statusMode==='dnd'?'Do Not Disturb':'Online')):'○ Offline';
  pmStatus.style.color=online?(u.statusMode==='idle'?'#f59e0b':(u.statusMode==='dnd'?'#ef4444':'#22c55e')):'#777';
  document.getElementById('pmBio').textContent=u.bio?.trim()||'No bio set.';

  const actions=document.getElementById('pmActions');actions.textContent='';
  if(currentUser&&uid===currentUser.uid){
    const b=document.createElement('button');b.className='primary-btn';b.textContent='EDIT PROFILE';
    b.onclick=()=>{closeProfileModal();openSettings('profile')};actions.appendChild(b);
  }else if(currentUser){
    const dmBtn=document.createElement('button');dmBtn.className='primary-btn';dmBtn.textContent='DIRECT MESSAGE';
    dmBtn.onclick=()=>startDmWith(uid);actions.appendChild(dmBtn);

    if(isModOrOwner(currentUserRole)&&u.role!=='owner'&&(u.role!==ROLE_MOD||currentUserRole==='owner')){
      const muteDoc=await getDoc(doc(db,'mutes',uid)),isMuted=muteDoc.exists();
      const muteBtn=document.createElement('button');muteBtn.className='secondary-btn';muteBtn.textContent=isMuted?'UNMUTE':'MUTE';
      muteBtn.onclick=async()=>{
        try{
          if(isMuted){await deleteDoc(doc(db,'mutes',uid));writeModLog('UNMUTE',u.username)}
          else{await setDoc(doc(db,'mutes',uid),{uid,username:u.username,by:currentUserUsername,createdAt:serverTimestamp()});writeModLog('MUTE',u.username)}
          showToast((isMuted?'Unmuted ':'Muted ')+u.username);openProfileModal(uid);
        }catch(e){showToast('Error: '+e.message)}
      };
      const banBtn=document.createElement('button');banBtn.className='danger-btn';banBtn.textContent='BAN';
      banBtn.onclick=async()=>{
        try{
          await setDoc(doc(db,'bans',uid),{uid,username:u.username,bannedBy:currentUserUsername,createdAt:serverTimestamp()});
          writeModLog('BAN',u.username);showToast('Banned '+u.username);closeProfileModal();
        }catch(e){showToast('Error: '+e.message)}
      };
      actions.append(muteBtn,banBtn);
    }
  }
  profileModal.classList.add('show');
}

/* ==================== PIXEL AI (GEMINI STREAMING + VISION + PERSONAS + CODE COPY) ==================== */
function renderInlineMarkdown(parent,text){
  const rx=/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let last=0,m;
  while((m=rx.exec(text))!==null){
    if(m.index>last)parent.appendChild(document.createTextNode(text.slice(last,m.index)));
    const tok=m[0];
    if(tok.startsWith('**')&&tok.endsWith('**')){const s=document.createElement('strong');s.textContent=tok.slice(2,-2);parent.appendChild(s)}
    else if(tok.startsWith('*')&&tok.endsWith('*')){const em=document.createElement('em');em.textContent=tok.slice(1,-1);parent.appendChild(em)}
    else if(tok.startsWith('`')&&tok.endsWith('`')){const c=document.createElement('code');c.textContent=tok.slice(1,-1);parent.appendChild(c)}
    last=rx.lastIndex;
  }
  if(last<text.length)parent.appendChild(document.createTextNode(text.slice(last)));
}

function renderMarkdownInto(container,rawText){
  container.textContent='';
  const segments=String(rawText||'').split(/(```[\s\S]*?```)/g);
  segments.forEach(seg=>{
    if(seg.startsWith('```')&&seg.endsWith('```')){
      const pre=document.createElement('pre');
      const codeText=seg.slice(3,-3).replace(/^[a-zA-Z0-9_-]+\n/,'');
      const copyBtn=document.createElement('button');copyBtn.className='copy-code-btn';copyBtn.textContent='Copy';
      copyBtn.onclick=()=>{navigator.clipboard?.writeText(codeText);copyBtn.textContent='Copied!';setTimeout(()=>copyBtn.textContent='Copy',1200)};
      const code=document.createElement('code');code.textContent=codeText;
      pre.append(copyBtn,code);container.appendChild(pre);
      return;
    }
    const lines=seg.split('\n');let listEl=null;
    lines.forEach(line=>{
      const bullet=line.match(/^\s*[-*]\s+(.*)$/),heading=line.match(/^(#{1,3})\s+(.*)$/);
      if(bullet){
        if(!listEl){listEl=document.createElement('ul');container.appendChild(listEl)}
        const li=document.createElement('li');renderInlineMarkdown(li,bullet[1]);listEl.appendChild(li);
      }else{
        listEl=null;
        if(heading){const h=document.createElement('h'+heading[1].length);renderInlineMarkdown(h,heading[2]);container.appendChild(h)}
        else if(line.trim()===''){const p=document.createElement('div');p.style.height='6px';container.appendChild(p)}
        else{const p=document.createElement('p');renderInlineMarkdown(p,line);container.appendChild(p)}
      }
    });
  });
}

function addAiMessage(role,text,image=''){
  const c=document.getElementById('aiMessages'),el=document.createElement('div');
  el.className='ai-msg '+role;
  const sender=document.createElement('div');sender.className='ai-sender';sender.textContent=role==='user'?'YOU':'PIXEL';
  const content=document.createElement('div');content.className='ai-content';
  if(role==='assistant')renderMarkdownInto(content,text);
  else content.textContent=text;
  el.append(sender,content);
  if(image&&role==='user'){
    const im=document.createElement('img');im.className='ai-msg-img';im.src=image;el.appendChild(im);
  }
  c.appendChild(el);c.scrollTop=c.scrollHeight;
  return{el,content};
}

function renderAiMessagesList(messages){
  const c=document.getElementById('aiMessages');c.textContent='';
  if(!messages||messages.length===0){
    addAiMessage('assistant',"Hey! I'm Pixel AI. Paste screenshots (Ctrl+V), attach your active tab, or ask anything.");
    return;
  }
  messages.forEach(m=>addAiMessage(m.role,m.text,m.image||''));
}

function renderAiChatsList(){
  const list=document.getElementById('aiChatList');list.textContent='';
  aiChatsList.forEach(chat=>{
    const item=document.createElement('div');
    item.className='ai-chat-item'+(chat.id===activeAiChatId?' active':'');
    item.onclick=()=>{
      activeAiChatId=chat.id;aiHistory=Array.isArray(chat.messages)?chat.messages.slice():[];
      if(chat.model)document.getElementById('aiModelSelect').value=chat.model;
      renderAiMessagesList(aiHistory);renderAiChatsList();
    };
    const title=document.createElement('span');title.className='ai-chat-title';title.textContent=chat.title||'New Chat';
    const ren=document.createElement('button');ren.className='ai-chat-btn';ren.textContent='✎';ren.title='Rename';
    ren.onclick=async e=>{
      e.stopPropagation();
      const nt=prompt('Rename chat:',chat.title||'New Chat');
      if(nt&&nt.trim()&&currentUser){
        await updateDoc(doc(db,'users',currentUser.uid,'aiChats',chat.id),{title:nt.trim().slice(0,120),updatedAt:serverTimestamp()});
      }
    };
    const del=document.createElement('button');del.className='ai-chat-btn del';del.textContent='×';del.title='Delete';
    del.onclick=async e=>{
      e.stopPropagation();if(!currentUser)return;
      await deleteDoc(doc(db,'users',currentUser.uid,'aiChats',chat.id));
      if(activeAiChatId===chat.id){activeAiChatId=null;aiHistory=[];renderAiMessagesList([])}
    };
    item.append(title,ren,del);list.appendChild(item);
  });
}

document.getElementById('aiNewChatBtn').addEventListener('click',()=>{
  activeAiChatId=null;aiHistory=[];renderAiMessagesList([]);renderAiChatsList();document.getElementById('aiInput').focus();
});

function updateAiCtxBar(){
  const bar=document.getElementById('aiCtxBar'),lbl=document.getElementById('aiCtxLabel');
  const parts=[];
  if(pendingAiTabCtx)parts.push(`Tab: ${pendingAiTabCtx.title}`);
  if(pendingAiImage)parts.push('Image attached');
  if(parts.length>0){lbl.textContent=parts.join(' · ');bar.classList.add('show')}
  else bar.classList.remove('show');
}
document.getElementById('aiClearCtxBtn').addEventListener('click',()=>{pendingAiTabCtx=null;pendingAiImage='';updateAiCtxBar()});

document.getElementById('aiAttachTabBtn').addEventListener('click',()=>{
  const webTab=tabs.find(t=>t.type==='url'&&t.url&&t.iframe);
  if(!webTab){showToast('No active webpage tab open');return}
  let text='';
  try{text=(webTab.iframe.contentDocument?.body?.innerText||'').slice(0,6000)}catch{}
  pendingAiTabCtx={url:webTab.url,title:webTab.title||webTab.url,text};
  updateAiCtxBar();showToast('Attached active tab to Pixel AI');
});

document.getElementById('aiImgBtn').addEventListener('click',()=>document.getElementById('aiImgInput').click());
document.getElementById('aiImgInput').addEventListener('change',async e=>{
  const f=e.target.files[0];if(!f)return;
  pendingAiImage=await fileToDataUri(f,800,0.8);
  updateAiCtxBar();e.target.value='';
});
document.getElementById('aiInput').addEventListener('paste',async e=>{
  const item=[...(e.clipboardData?.items||[])].find(i=>i.type.startsWith('image/'));
  if(!item)return;
  const f=item.getAsFile();if(!f)return;
  pendingAiImage=await fileToDataUri(f,800,0.8);
  updateAiCtxBar();showToast('Screenshot attached');
});

async function saveAiChatToAccount(model){
  if(!currentUser||aiHistory.length===0)return;
  const firstUserMsg=aiHistory.find(m=>m.role==='user')?.text||'Image Chat';
  const existing=aiChatsList.find(c=>c.id===activeAiChatId);
  const title=existing?.title||firstUserMsg.slice(0,48);
  const cleanMsgs=aiHistory.slice(-100).map(m=>({role:m.role,text:m.text}));
  const payload={title,model,messages:cleanMsgs,updatedAt:serverTimestamp()};
  if(activeAiChatId){
    await setDoc(doc(db,'users',currentUser.uid,'aiChats',activeAiChatId),payload,{merge:true});
  }else{
    const ref=await addDoc(collection(db,'users',currentUser.uid,'aiChats'),payload);
    activeAiChatId=ref.id;
  }
}

async function runAiRequest(reqMessages,model){
  const persona=document.getElementById('aiPersonaSelect').value;
  const msgWrap=document.getElementById('aiMessages');
  const sb=document.getElementById('aiSend');
  sb.disabled=true;
  const {el,content}=addAiMessage('assistant','');
  const le=document.createElement('div');le.className='ai-loading';le.textContent='Thinking';
  content.appendChild(le);

  let fullReply='';
  try{
    const idToken=await currentUser.getIdToken();
    const r=await fetch('/api/ai',{
      method:'POST',
      headers:{'Content-Type':'application/json','Authorization':'Bearer '+idToken},
      body:JSON.stringify({model,messages:reqMessages,persona,tabContext:pendingAiTabCtx,stream:true})
    });
    if(!r.ok){
      const errData=await r.json().catch(()=>({}));
      throw new Error(errData.error||`HTTP ${r.status}`);
    }
    const reader=r.body.getReader(),dec=new TextDecoder();
    let buf='';
    while(true){
      const{value,done}=await reader.read();
      if(done)break;
      buf+=dec.decode(value,{stream:true});
      const lines=buf.split('\n');buf=lines.pop()||'';
      for(const line of lines){
        if(!line.startsWith('data:'))continue;
        try{
          const ev=JSON.parse(line.slice(5).trim());
          if(ev.chunk){
            fullReply+=ev.chunk;
            renderMarkdownInto(content,fullReply);
            msgWrap.scrollTop=msgWrap.scrollHeight;
          }
        }catch{}
      }
    }
    if(!fullReply){fullReply='(no response)';renderMarkdownInto(content,fullReply)}
    return fullReply;
  }catch(err){
    el.remove();
    addAiMessage('assistant','Error: '+err.message);
    return null;
  }finally{
    sb.disabled=false;
    document.getElementById('aiInput').focus();
  }
}

async function sendAi(){
  const inp=document.getElementById('aiInput'),t=inp.value.trim();
  if((!t&&!pendingAiImage)||!currentUser)return;
  const model=document.getElementById('aiModelSelect').value;
  const promptText=t||'Analyze this image.';
  const img=pendingAiImage;
  inp.value='';pendingAiImage='';updateAiCtxBar();
  if(aiHistory.length===0)document.getElementById('aiMessages').textContent='';
  addAiMessage('user',promptText,img);

  const userMsg={role:'user',text:promptText};
  if(img)userMsg.image=img;
  const reqMessages=[...aiHistory,userMsg];
  const reply=await runAiRequest(reqMessages,model);
  if(reply!==null){
    aiHistory.push({role:'user',text:promptText},{role:'assistant',text:reply});
    await saveAiChatToAccount(model);
  }
}

document.getElementById('aiRegenBtn').addEventListener('click',async()=>{
  if(!currentUser||aiHistory.length===0)return;
  if(aiHistory[aiHistory.length-1].role==='assistant')aiHistory.pop();
  const model=document.getElementById('aiModelSelect').value;
  renderAiMessagesList(aiHistory);
  const reply=await runAiRequest(aiHistory,model);
  if(reply!==null){
    aiHistory.push({role:'assistant',text:reply});
    await saveAiChatToAccount(model);
  }
});
document.getElementById('aiSend').addEventListener('click',sendAi);
document.getElementById('aiInput').addEventListener('keydown',e=>{if(e.key==='Enter')sendAi()});

/* ==================== GAMES & EMULATORS HUB ==================== */
document.querySelectorAll('.games-tab').forEach(b=>{
  b.addEventListener('click',()=>{
    document.querySelectorAll('.games-tab').forEach(x=>x.classList.toggle('active',x===b));
    document.querySelectorAll('.games-pane').forEach(p=>p.classList.toggle('active',p.id==='gtab-'+b.dataset.gtab));
  });
});

let emuBlobUrl=null,swfBlobUrl=null;
function bootConsoleRom(file){
  if(!file)return;
  const core=document.getElementById('emuCoreSelect').value;
  if(emuBlobUrl)URL.revokeObjectURL(emuBlobUrl);
  emuBlobUrl=URL.createObjectURL(file);
  const stage=document.getElementById('emuStage');
  stage.textContent='';
  const iframe=document.createElement('iframe');
  iframe.setAttribute('allow','fullscreen; gamepad; autoplay');
  iframe.srcdoc=`<!DOCTYPE html><html><head><style>html,body,#game{margin:0;width:100%;height:100%;background:#000;overflow:hidden}</style></head><body><div id="game"></div><script>
    window.EJS_player='#game';
    window.EJS_core=${JSON.stringify(core)};
    window.EJS_gameUrl=${JSON.stringify(emuBlobUrl)};
    window.EJS_gameName=${JSON.stringify(file.name)};
    window.EJS_pathtodata='https://cdn.emulatorjs.org/stable/data/';
  <\/script><script src="https://cdn.emulatorjs.org/stable/data/loader.js"><\/script></body></html>`;
  stage.appendChild(iframe);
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

document.querySelectorAll('.game-card[data-gurl]').forEach(c=>{
  c.addEventListener('click',()=>openEmbeddedTab(c.dataset.gurl));
});

/* Offline Built-In Classics (Snake + 2048) */
let snakeTimer=null,offlineKeyHandler=null;
function clearOfflineGame(){
  if(snakeTimer){clearInterval(snakeTimer);snakeTimer=null}
  if(offlineKeyHandler){window.removeEventListener('keydown',offlineKeyHandler);offlineKeyHandler=null}
}

function startSnakeGame(){
  clearOfflineGame();
  const stage=document.getElementById('offlineGameStage');
  stage.textContent='';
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

/* ==================== STAFF PANEL & MODERATION ==================== */
(function initSlowmodeSelect(){
  const sel=document.getElementById('slowChSelect');
  CHANNELS.forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent='#'+channelLabel(c);sel.appendChild(o)});
})();

function startStaffListeners(){
  if(!isModOrOwner(currentUserRole))return;
  if(!bansListUnsub){
    bansListUnsub=onSnapshot(collection(db,'bans'),snap=>{
      const el=document.getElementById('bannedList');el.textContent='';
      snap.forEach(ds=>{
        const d=ds.data(),row=document.createElement('div');row.className='staff-list-item';
        const sp=document.createElement('span');sp.textContent=`${d.username||ds.id} (by ${d.bannedBy||'staff'})`;
        const btn=document.createElement('button');btn.className='secondary-btn';btn.style.padding='3px 8px';btn.textContent='Unban';
        btn.onclick=async()=>{await deleteDoc(doc(db,'bans',ds.id));writeModLog('UNBAN',d.username||ds.id);showToast('Unbanned '+(d.username||ds.id))};
        row.append(sp,btn);el.appendChild(row);
      });
    });
  }
  if(!mutesListUnsub){
    mutesListUnsub=onSnapshot(collection(db,'mutes'),snap=>{
      const el=document.getElementById('mutedList');el.textContent='';
      snap.forEach(ds=>{
        const d=ds.data(),row=document.createElement('div');row.className='staff-list-item';
        const sp=document.createElement('span');sp.textContent=`${d.username||ds.id} (by ${d.by||'staff'})`;
        const btn=document.createElement('button');btn.className='secondary-btn';btn.style.padding='3px 8px';btn.textContent='Unmute';
        btn.onclick=async()=>{await deleteDoc(doc(db,'mutes',ds.id));writeModLog('UNMUTE',d.username||ds.id);showToast('Unmuted '+(d.username||ds.id))};
        row.append(sp,btn);el.appendChild(row);
      });
    });
  }
  if(!reportsUnsub){
    reportsUnsub=onSnapshot(query(collection(db,'reports'),orderBy('createdAt','desc'),fbLimit(30)),snap=>{
      const el=document.getElementById('reportsList');el.textContent='';
      snap.forEach(ds=>{
        const d=ds.data(),row=document.createElement('div');row.className='staff-list-item';row.style.flexDirection='column';row.style.alignItems='stretch';
        const top=document.createElement('div');top.style.cssText='display:flex;justify-content:space-between;color:#fca5a5';
        top.textContent=`@${d.reportedName} in #${channelLabel(d.channel)} (by ${d.byName})`;
        const txt=document.createElement('div');txt.style.color='#ccc';txt.textContent=d.text;
        const btns=document.createElement('div');btns.style.cssText='display:flex;gap:6px;margin-top:4px';
        const dis=document.createElement('button');dis.className='secondary-btn';dis.style.padding='3px 8px';dis.textContent='Dismiss';
        dis.onclick=()=>deleteDoc(doc(db,'reports',ds.id));
        const mut=document.createElement('button');mut.className='danger-btn';mut.style.padding='3px 8px';mut.textContent='Mute User';
        mut.onclick=async()=>{
          await setDoc(doc(db,'mutes',d.reportedUid),{uid:d.reportedUid,username:d.reportedName,by:currentUserUsername,createdAt:serverTimestamp()});
          writeModLog('MUTE_REPORT',d.reportedName,d.text.slice(0,60));
          await deleteDoc(doc(db,'reports',ds.id));
        };
        btns.append(dis,mut);row.append(top,txt,btns);el.appendChild(row);
      });
    });
  }
  if(!logsUnsub){
    logsUnsub=onSnapshot(query(collection(db,'modLogs'),orderBy('createdAt','desc'),fbLimit(40)),snap=>{
      const el=document.getElementById('auditLogList');el.textContent='';
      snap.forEach(ds=>{
        const d=ds.data(),row=document.createElement('div');row.className='staff-list-item';
        row.textContent=`[${d.action}] ${d.target} — by ${d.byName}${d.details?' ('+d.details+')':''}`;
        el.appendChild(row);
      });
    });
  }
}

document.getElementById('announceBtn').addEventListener('click',async()=>{
  const t=document.getElementById('announceInput').value.trim();if(!t)return;
  const s=document.getElementById('announceStatus');
  try{
    await addDoc(collection(db,'announcements'),{text:t,by:currentUserUsername,createdAt:serverTimestamp()});
    writeModLog('ANNOUNCE','global',t.slice(0,60));
    s.textContent='Done: Announcement sent';document.getElementById('announceInput').value='';showAnnouncement(t);
  }catch(e){s.textContent='Error: '+e.message}
});
document.getElementById('setSlowBtn').addEventListener('click',async()=>{
  const ch=document.getElementById('slowChSelect').value,sec=Number(document.getElementById('slowSecSelect').value);
  const s=document.getElementById('slowStatus');
  try{
    await setDoc(doc(db,'chatMeta',ch),{slowmodeSec:sec,updatedBy:currentUserUsername,updatedAt:serverTimestamp()});
    writeModLog('SLOWMODE','#'+channelLabel(ch),`${sec}s`);
    s.textContent=`Slowmode for #${channelLabel(ch)} set to ${sec}s`;
  }catch(e){s.textContent='Error: '+e.message}
});
document.getElementById('banBtn').addEventListener('click',async()=>{
  const n=document.getElementById('banName').value.trim().toLowerCase();if(!n)return;
  const s=document.getElementById('modActionStatus');s.textContent='Searching...';
  try{
    const us=await getDocs(collection(db,'users'));let f=null;
    us.forEach(d=>{if(d.data().username?.toLowerCase()===n)f={id:d.id,data:d.data()}});
    if(!f){s.textContent='User not found';return}
    if(f.data.role==='owner'){s.textContent='Cannot ban owner';return}
    if(f.data.role===ROLE_MOD&&currentUserRole!=='owner'){s.textContent='Insufficient permission';return}
    await setDoc(doc(db,'bans',f.id),{uid:f.id,username:f.data.username,bannedBy:currentUserUsername,createdAt:serverTimestamp()});
    writeModLog('BAN',f.data.username);s.textContent='Done: Banned '+f.data.username;document.getElementById('banName').value='';
  }catch(e){s.textContent='Error: '+e.message}
});
document.getElementById('muteBtn').addEventListener('click',async()=>{
  const n=document.getElementById('muteName').value.trim().toLowerCase();if(!n)return;
  const s=document.getElementById('modActionStatus');s.textContent='Searching...';
  try{
    const us=await getDocs(collection(db,'users'));let f=null;
    us.forEach(d=>{if(d.data().username?.toLowerCase()===n)f={id:d.id,data:d.data()}});
    if(!f){s.textContent='User not found';return}
    if(f.data.role==='owner'){s.textContent='Cannot mute owner';return}
    await setDoc(doc(db,'mutes',f.id),{uid:f.id,username:f.data.username,by:currentUserUsername,createdAt:serverTimestamp()});
    writeModLog('MUTE',f.data.username);s.textContent='Done: Muted '+f.data.username;document.getElementById('muteName').value='';
  }catch(e){s.textContent='Error: '+e.message}
});
document.getElementById('roleBtn').addEventListener('click',async()=>{
  const n=document.getElementById('roleName').value.trim().toLowerCase(),r=document.getElementById('roleVal').value.trim();
  if(!n||!r)return;
  if(![ROLE_MOD,'owner','user'].includes(r)){document.getElementById('roleStatus').textContent='Invalid role';return}
  const s=document.getElementById('roleStatus');s.textContent='Searching...';
  try{
    const us=await getDocs(collection(db,'users'));let f=null;
    us.forEach(d=>{if(d.data().username?.toLowerCase()===n)f={id:d.id,data:d.data()}});
    if(!f){s.textContent='User not found';return}
    await updateDoc(doc(db,'users',f.id),{role:r,updatedAt:serverTimestamp()});
    writeModLog('ROLE',f.data.username,r);s.textContent='Done: Set '+f.data.username+' to '+r;
    document.getElementById('roleName').value='';document.getElementById('roleVal').value='';
  }catch(e){s.textContent='Error: '+e.message}
});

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

function renderTabs(){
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

function addTab(o={}){const id=nextId++;const tab={id,type:o.type||'url',url:o.url||null,title:o.title||'New Tab',query:o.query||'',iframe:null,frame:null};tabs.push(tab);activeTab=id;renderTabs();activateTab(tab);return id}
function openEmbeddedTab(targetUrl){const id=addTab({type:'url',url:targetUrl,title:tabTitle(targetUrl)});navigateTab(tabs.find(t=>t.id===id),targetUrl)}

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

async function navigateTab(tab,targetUrl){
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

function activateTab(tab){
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
  else if(tab.type==='chat'){newtab.classList.add('hidden');document.getElementById('chatPanel').classList.add('active');barInput.value=INT_SCHEME+'chat';initChat();document.getElementById('chatInput').focus()}
  else if(tab.type==='ai'){newtab.classList.add('hidden');document.getElementById('aiPanel').classList.add('active');barInput.value=INT_SCHEME+'ai';document.getElementById('aiInput').focus()}
  else if(tab.type==='games'){newtab.classList.add('hidden');document.getElementById('gamesPanel').classList.add('active');barInput.value=INT_SCHEME+'games'}
  else if(tab.type==='manage'){newtab.classList.add('hidden');document.getElementById('managePanel').classList.add('active');barInput.value=INT_SCHEME+'staff';startStaffListeners()}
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

function openChat(){if(!currentUser){showAuth('Chat');return}const ex=tabs.find(t=>t.type==='chat');if(ex){activeTab=ex.id;renderTabs();activateTab(ex)}else addTab({type:'chat',title:'Chat'})}
function openManage(){if(!currentUser){showAuth('Staff');return}if(!isModOrOwner(currentUserRole)){showToast('No permission');return}const ex=tabs.find(t=>t.type==='manage');if(ex){activeTab=ex.id;renderTabs();activateTab(ex)}else addTab({type:'manage',title:'Staff'})}
function openAI(){if(!currentUser){showAuth('Pixel AI');return}const ex=tabs.find(t=>t.type==='ai');if(ex){activeTab=ex.id;renderTabs();activateTab(ex)}else addTab({type:'ai',title:'Pixel AI'})}
function openGames(){const ex=tabs.find(t=>t.type==='games');if(ex){activeTab=ex.id;renderTabs();activateTab(ex)}else addTab({type:'games',title:'Games'})}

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
    showToast('-> '+target);
    navigateTab(tab,target);
    return;
  }
  const engine=localStorage.getItem('pixel_search_engine')||DEFAULT_SEARCH;
  if(engine==='smart'){
    runSmartSearch(tab,raw);
  }else{
    const target=engine+encodeURIComponent(raw);
    showToast('-> '+target);
    navigateTab(tab,target);
  }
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

updateProfileUI();
renderTabs();
activateTab(tabs[0]);
