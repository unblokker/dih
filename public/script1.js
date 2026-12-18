import{initializeApp}from"https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import{getAuth,createUserWithEmailAndPassword,signInWithEmailAndPassword,onAuthStateChanged,signOut}from"https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import{getFirestore,collection,doc,addDoc,getDoc,onSnapshot,query,orderBy,where,serverTimestamp,limit as fbLimit,setDoc,updateDoc,deleteDoc,getDocs,writeBatch,arrayUnion,arrayRemove}from"https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import{
  CHANNELS,CH_TECH,ROLE_MOD,channelLabel,showToast,safeAvatarUrl,safeHttpUrl,validUsername,
  isModOrOwner,roleCssClass,escapeHtml,fileToDataUri,renderAvatarEl,updateHomeUserBar,
  openSettings,closeSettings,openChat,openAI,openManage,openEmbeddedTab,
  getTabs,setTabs,getActiveTabId,setActiveTabId,nextTabId,renderTabs,activateTab,registerCallbacks
}from"/script2.js";

const firebaseConfig={apiKey:"AIzaSyBhA-QbHGTeiea_LOcSFXWYzo1Mt0YSJh8",authDomain:"accountgame-af382.firebaseapp.com",projectId:"accountgame-af382",storageBucket:"accountgame-af382.firebasestorage.app",messagingSenderId:"1082208328031",appId:"1:1082208328031:web:fdf8e550933a83eab07eea",measurementId:"G-CN8REWHRN0"};
const app=initializeApp(firebaseConfig);
const auth=getAuth(app);
const db=getFirestore(app);
const REACTIONS=['👍','❤️','😂','🔥','💀','🎉'];
const DEFAULT_AI_MODEL='gpt-6-luna';

let isSignup=false,currentUser=null,currentUserRole='user',currentUserUsername='',currentUserAvatar='',currentUserBio='',currentUserStatus='online',currentUserMuted=false;
let chatUnsub=null,typingUnsub=null,metaUnsub=null,announceUnsub=null,usersUnsub=null,dmsUnsub=null,aiChatsUnsub=null,banUnsub=null,muteUnsub=null,selfUnsub=null,presenceTimer=null;
let bansListUnsub=null,mutesListUnsub=null,reportsUnsub=null,logsUnsub=null;
let pendingAction=null,activeChannel='general',activeDmId=null,activeDmPeerUid=null,authAvatarData='',settingsAvatarData='';
let processedMsgIds=new Set(),allUsersMap=new Map(),dmListData=[],channelSlowmodeSec=0,replyToMsg=null;
let aiHistory=[],activeAiChatId=null,aiChatsList=[],pendingAiImage='',pendingAiTabCtx=null;
let lastChatSentMs=0,lastTypingSentMs=0;
let pingCounts={general:0,offtopic:0,[CH_TECH]:0,help:0,showcase:0,random:0,links:0,announcements:0};

function getDmReadMap(){try{return JSON.parse(localStorage.getItem('pixel_dm_read')||'{}')}catch{return{}}}
function markDmRead(dmId){const m=getDmReadMap();m[dmId]=Date.now();localStorage.setItem('pixel_dm_read',JSON.stringify(m))}

function updateAllProfileUI(){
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
  updateHomeUserBar({signedIn,username:currentUserUsername,role:currentUserRole,avatar:currentUserAvatar,status:currentUserStatus});
}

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

async function saveUserProfile(){
  if(!currentUser)return;
  const canRename=isModOrOwner(currentUserRole);
  const newName=document.getElementById('settingsUsernameInput').value.trim();
  const newBio=document.getElementById('settingsBioInput').value.trim().slice(0,200);
  const newStatus=document.getElementById('settingsStatusSelect').value;
  if(canRename&&!validUsername(newName)){showToast('Username: 2-24 chars (letters, numbers, _ . -)');return}
  try{
    const updates={bio:newBio,statusMode:newStatus,avatar:safeAvatarUrl(settingsAvatarData),updatedAt:serverTimestamp()};
    if(canRename){
      const newLower=newName.toLowerCase(),oldLower=currentUserUsername.toLowerCase();
      if(newLower!==oldLower){
        const existing=await getDoc(doc(db,'usernames',newLower));
        if(existing.exists()&&existing.data().uid!==currentUser.uid){showToast('Username is already taken');return}
        await setDoc(doc(db,'usernames',newLower),{uid:currentUser.uid});
        if(oldLower){try{await deleteDoc(doc(db,'usernames',oldLower))}catch{}}
      }
      updates.username=newName;updates.usernameLower=newLower;currentUserUsername=newName;
    }
    await updateDoc(doc(db,'users',currentUser.uid),updates);
    currentUserBio=newBio;currentUserStatus=newStatus;currentUserAvatar=safeAvatarUrl(settingsAvatarData);
    updateAllProfileUI();showToast('Profile updated');
  }catch(err){showToast('Save failed: '+err.message)}
}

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
      const lower=n.toLowerCase(),taken=await getDoc(doc(db,'usernames',lower));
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

/* Presence & Auth Listener */
function isUserOnline(u){
  if(!u||u.online===false||u.statusMode==='invisible')return false;
  const ms=u.lastSeen?.toMillis?u.lastSeen.toMillis():0;
  return ms>0&&(Date.now()-ms)<90_000;
}
async function pingPresence(online=true){if(currentUser){try{await updateDoc(doc(db,'users',currentUser.uid),{online,lastSeen:serverTimestamp()})}catch{}}}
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
      updateAllProfileUI();
      document.getElementById('manageTile').classList.toggle('hidden',!isModOrOwner(currentUserRole));
      document.getElementById('manageRoleSection').style.display=currentUserRole==='owner'?'block':'none';
    });
    banUnsub=onSnapshot(doc(db,'bans',user.uid),snap=>{if(snap.exists()){showToast('You have been banned.');signOut(auth)}});
    muteUnsub=onSnapshot(doc(db,'mutes',user.uid),snap=>{currentUserMuted=snap.exists();updateChatInputState()});
    pingPresence(true);
    presenceTimer=setInterval(()=>{pingPresence(true);renderMembersSidebar()},30_000);

    usersUnsub=onSnapshot(collection(db,'users'),snap=>{
      allUsersMap.clear();snap.forEach(d=>allUsersMap.set(d.id,{uid:d.id,...d.data()}));
      renderMembersSidebar();renderDmList();
    });
    dmsUnsub=onSnapshot(query(collection(db,'dms'),where('participants','array-contains',user.uid)),snap=>{
      dmListData=[];snap.forEach(d=>dmListData.push({id:d.id,...d.data()}));
      dmListData.sort((a,b)=>(b.updatedAt?.toMillis?.()||0)-(a.updatedAt?.toMillis?.()||0));
      renderDmList();
    });
    aiChatsUnsub=onSnapshot(query(collection(db,'users',user.uid,'aiChats'),orderBy('updatedAt','desc'),fbLimit(50)),snap=>{
      aiChatsList=[];snap.forEach(d=>aiChatsList.push({id:d.id,...d.data()}));
      renderAiChatsList();
    });

    updateAllProfileUI();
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
    document.getElementById('manageTile').classList.add('hidden');
    updateAllProfileUI();
    let curTabs=getTabs().filter(t=>!['chat','ai','manage'].includes(t.type));
    if(curTabs.length===0)curTabs.push({id:nextTabId(),url:null,title:'New Tab',type:'home'});
    setTabs(curTabs);setActiveTabId(curTabs[0].id);
    renderTabs();activateTab(curTabs[0]);
  }
});

function showAnnouncement(t){const b=document.getElementById('announceBanner');document.getElementById('announceText').textContent=t;b.classList.add('show');setTimeout(()=>b.classList.remove('show'),5000)}
function initAnnouncements(){if(!currentUser||announceUnsub)return;announceUnsub=onSnapshot(query(collection(db,'announcements'),orderBy('createdAt','desc'),fbLimit(1)),snap=>{snap.forEach(d=>{const data=d.data(),age=Date.now()-(data.createdAt?.toMillis?data.createdAt.toMillis():0);if(age<10000)showAnnouncement(data.text)})})}

/* Chat, Replies, Reactions, Typing, DMs & Reporting */
function getChannelIcon(n){
  if(n==='announcements')return'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l18-5v12L3 13v-2z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>';
  if(n==='links')return'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13.544 10.456a4.368 4.368 0 0 0-6.176 0l-3.089 3.088a4.367 4.367 0 1 0 6.177 6.177L12 18.177"/><path d="M10.456 13.544a4.368 4.368 0 0 0 6.176 0l3.089-3.088a4.367 4.367 0 1 0-6.177-6.177L12 5.823"/></svg>';
  return'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
}
function canWriteInChannel(n){if(currentUserMuted)return false;if(activeDmId)return true;if(n==='announcements')return isModOrOwner(currentUserRole);if(n==='links')return currentUserRole==='owner';return true}
function updateChatInputState(){
  const cw=canWriteInChannel(activeChannel),ie=document.getElementById('chatInput'),sb=document.getElementById('chatSend');
  if(currentUserMuted)ie.placeholder='You are muted';
  else if(activeDmId){const peer=allUsersMap.get(activeDmPeerUid);ie.placeholder='Message @'+(peer?.username||'user')+'...'}
  else{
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
  const onList=document.getElementById('onlineMembersList'),offList=document.getElementById('offlineMembersList');
  const filter=(document.getElementById('memberFilterInput').value||'').trim().toLowerCase();
  onList.textContent='';offList.textContent='';
  const users=[...allUsersMap.values()].filter(u=>!filter||(u.username||'').toLowerCase().includes(filter)).sort((a,b)=>(a.username||'').localeCompare(b.username||''));
  let onCount=0,offCount=0;
  users.forEach(u=>{
    const on=isUserOnline(u);if(on)onCount++;else offCount++;
    const item=document.createElement('div');item.className='member-item'+(on?'':' offline');item.onclick=()=>openProfileModal(u.uid);
    const av=document.createElement('div');av.className='member-av';renderAvatarEl(av,u.avatar,u.username);
    const dot=document.createElement('span');dot.className='member-status-dot '+(on?(u.statusMode==='idle'?'idle':(u.statusMode==='dnd'?'dnd':'on')):'off');av.appendChild(dot);
    const meta=document.createElement('div');meta.className='member-meta';
    const nm=document.createElement('div');nm.className='member-name';nm.textContent=u.username||'User';
    const rl=document.createElement('div');rl.className='member-role '+roleCssClass(u.role||'user');rl.textContent=u.role||'user';
    meta.append(nm,rl);item.append(av,meta);
    if(on)onList.appendChild(item);else offList.appendChild(item);
  });
  document.getElementById('onlineCountTitle').textContent='ONLINE — '+onCount;
  document.getElementById('offlineCountTitle').textContent='OFFLINE — '+offCount;
}
document.getElementById('memberFilterInput').addEventListener('input',renderMembersSidebar);

function renderDmList(){
  const list=document.getElementById('dmList');list.textContent='';if(!currentUser)return;
  const readMap=getDmReadMap();
  dmListData.forEach(dm=>{
    const peerUid=(dm.participants||[]).find(id=>id!==currentUser.uid);if(!peerUid)return;
    const peer=allUsersMap.get(peerUid),peerName=peer?.username||dm.participantNames?.[peerUid]||'User',peerAv=peer?.avatar||dm.participantAvatars?.[peerUid]||'';
    const row=document.createElement('div');row.className='channel'+(activeDmId===dm.id?' active':'');row.onclick=()=>openDmThread(dm.id,peerUid);
    const av=document.createElement('div');av.className='dm-avatar-mini';renderAvatarEl(av,peerAv,peerName);
    const lbl=document.createElement('span');lbl.className='ch-label';lbl.textContent='@ '+peerName;
    row.append(av,lbl);
    const updatedMs=dm.updatedAt?.toMillis?dm.updatedAt.toMillis():0,lastRead=readMap[dm.id]||0;
    if(activeDmId!==dm.id&&dm.lastSenderUid&&dm.lastSenderUid!==currentUser.uid&&updatedMs>lastRead){
      const badge=document.createElement('span');badge.className='ping-badge';badge.textContent='1';row.appendChild(badge);
    }
    list.appendChild(row);
  });
}

async function startDmWith(peerUid){
  if(!currentUser||!peerUid||peerUid===currentUser.uid)return;
  const pair=[currentUser.uid,peerUid].sort(),dmId=pair[0]+'_'+pair[1],peer=allUsersMap.get(peerUid),ref=doc(db,'dms',dmId);
  const snap=await getDoc(ref);
  if(!snap.exists()){
    await setDoc(ref,{participants:pair,participantNames:{[currentUser.uid]:currentUserUsername,[peerUid]:peer?.username||'User'},participantAvatars:{[currentUser.uid]:currentUserAvatar,[peerUid]:safeAvatarUrl(peer?.avatar||'')},updatedAt:serverTimestamp()});
  }
  closeProfileModal();closeDmPicker();openChat();openDmThread(dmId,peerUid);
}

function openDmThread(dmId,peerUid){
  activeDmId=dmId;activeDmPeerUid=peerUid;markDmRead(dmId);
  document.querySelectorAll('.channel').forEach(c=>c.classList.remove('active'));renderDmList();
  const peer=allUsersMap.get(peerUid),hdr=document.getElementById('chatChannelName');
  hdr.textContent='@ '+(peer?.username||'Direct Message');hdr.onclick=()=>{if(activeDmPeerUid)openProfileModal(activeDmPeerUid)};
  clearReply();updateChatInputState();initChat();document.getElementById('chatInput').focus();
}

function switchChannel(chName){
  const mapped=chName==='tech-talk'?CH_TECH:chName;if(!CHANNELS.includes(mapped))return;
  activeDmId=null;activeDmPeerUid=null;activeChannel=mapped;
  document.querySelectorAll('.channel').forEach(c=>{const id=c.dataset.ch==='tech-talk'?CH_TECH:c.dataset.ch;c.classList.toggle('active',id===mapped)});
  const hdr=document.getElementById('chatChannelName');
  hdr.innerHTML=getChannelIcon(mapped)+' #'+escapeHtml(channelLabel(mapped));hdr.onclick=null;
  clearChannelPing(mapped);clearReply();updateChatInputState();initChat();
  if(canWriteInChannel(activeChannel))document.getElementById('chatInput').focus();
}

document.querySelectorAll('.channel[data-ch]').forEach(ch=>ch.addEventListener('click',()=>switchChannel(ch.dataset.ch)));
document.getElementById('toggleMembersBtn').addEventListener('click',()=>document.getElementById('chatMembers').classList.toggle('collapsed'));

const dmPickerModal=document.getElementById('dmPickerModal');
function closeDmPicker(){dmPickerModal.classList.remove('show')}
function renderDmPickerList(){
  const q=(document.getElementById('dmPickerSearch').value||'').trim().toLowerCase(),list=document.getElementById('dmPickerList');list.textContent='';
  [...allUsersMap.values()].filter(u=>u.uid!==currentUser?.uid&&(!q||(u.username||'').toLowerCase().includes(q))).sort((a,b)=>(a.username||'').localeCompare(b.username||'')).forEach(u=>{
    const row=document.createElement('div');row.className='member-item';row.onclick=()=>startDmWith(u.uid);
    const av=document.createElement('div');av.className='member-av';renderAvatarEl(av,u.avatar,u.username);
    const dot=document.createElement('span');dot.className='member-status-dot '+(isUserOnline(u)?'on':'off');av.appendChild(dot);
    const meta=document.createElement('div');meta.className='member-meta';
    const nm=document.createElement('div');nm.className='member-name';nm.textContent=u.username||'User';
    const rl=document.createElement('div');rl.className='member-role '+roleCssClass(u.role||'user');rl.textContent=u.role||'user';
    meta.append(nm,rl);row.append(av,meta);list.appendChild(row);
  });
}
document.getElementById('openDmPickerBtn').addEventListener('click',()=>{if(!currentUser)return;document.getElementById('dmPickerSearch').value='';renderDmPickerList();dmPickerModal.classList.add('show');document.getElementById('dmPickerSearch').focus()});
document.getElementById('dmPickerSearch').addEventListener('input',renderDmPickerList);
document.getElementById('closeDmPickerBtn').addEventListener('click',closeDmPicker);
dmPickerModal.addEventListener('click',e=>{if(e.target===dmPickerModal)closeDmPicker()});

const shareTabModal=document.getElementById('shareTabModal');
function closeShareModal(){shareTabModal.classList.remove('show')}
document.getElementById('closeShareModalBtn').addEventListener('click',closeShareModal);
shareTabModal.addEventListener('click',e=>{if(e.target===shareTabModal)closeShareModal()});

document.getElementById('shareTabBtn').addEventListener('click',()=>{
  if(!currentUser){showAuth('Chat');return}
  const cur=getTabs().find(t=>t.id===getActiveTabId());
  if(!cur||cur.type!=='url'||!cur.url){showToast('Open a website tab first to share it');return}
  document.getElementById('shareTabPreview').textContent=`${cur.title} — ${cur.url}`;
  const sel=document.getElementById('shareChannelSelect');sel.textContent='';
  CHANNELS.filter(c=>canWriteInChannel(c)).forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent='#'+channelLabel(c);sel.appendChild(o)});
  sel.value=canWriteInChannel(activeChannel)?activeChannel:'general';
  document.getElementById('shareCommentInput').value='';shareTabModal.classList.add('show');
});

document.getElementById('confirmShareBtn').addEventListener('click',async()=>{
  const cur=getTabs().find(t=>t.id===getActiveTabId());
  if(!cur||!cur.url||!currentUser)return;
  const ch=document.getElementById('shareChannelSelect').value,comment=document.getElementById('shareCommentInput').value.trim()||`Shared ${cur.title}`;
  try{
    const colRef=collection(doc(db,'chat',ch),'messages'),batch=writeBatch(db);
    batch.set(doc(colRef),{text:comment,uid:currentUser.uid,displayName:currentUserUsername,role:currentUserRole,avatar:safeAvatarUrl(currentUserAvatar),shareCard:{title:String(cur.title||cur.url).slice(0,120),url:cur.url.slice(0,500)},createdAt:serverTimestamp()});
    batch.update(doc(db,'users',currentUser.uid),{lastMsgAt:serverTimestamp(),lastSeen:serverTimestamp(),online:true});
    await batch.commit();closeShareModal();showToast('Shared to #'+channelLabel(ch));
  }catch(err){showToast('Share failed: '+err.message)}
});

function setReply(id,name,text){
  replyToMsg={id,name,text:String(text||'').slice(0,200)};
  document.getElementById('replyBannerText').textContent=`Replying to @${name}: ${replyToMsg.text.slice(0,60)}`;
  document.getElementById('replyBanner').classList.add('show');document.getElementById('chatInput').focus();
}
function clearReply(){replyToMsg=null;document.getElementById('replyBanner').classList.remove('show')}
document.getElementById('cancelReplyBtn').addEventListener('click',clearReply);

function getActiveMessageCollection(){return activeDmId?collection(doc(db,'dms',activeDmId),'messages'):collection(doc(db,'chat',activeChannel),'messages')}
function getActiveTypingCollection(){return activeDmId?collection(doc(db,'dms',activeDmId),'typing'):collection(doc(db,'chat',activeChannel),'typing')}

function appendRichMessageText(container,text,isLinksChannel=false){
  const rx=/(https?:\/\/[^\s]+|www\.[^\s]+)|@everyone|@([A-Za-z0-9_.-]+)|#([a-z-]+)/gi;
  let last=0,match;
  while((match=rx.exec(text))!==null){
    if(match.index>last)container.appendChild(document.createTextNode(text.slice(last,match.index)));
    const fullMatch=match[0],url=match[1],user=match[2],ch=match[3];
    if(url){
      const clean=url.replace(/[.,!?;:)\]]+$/,''),trail=url.slice(clean.length),href=safeHttpUrl(/^https?:\/\//i.test(clean)?clean:'https://'+clean);
      if(href){
        const a=document.createElement('a');a.className='chat-link';a.href=href;a.textContent=clean;
        if(isLinksChannel){a.target='_blank';a.rel='noopener noreferrer'}else{a.onclick=e=>{e.preventDefault();openEmbeddedTab(href)}}
        container.appendChild(a);
      }else container.appendChild(document.createTextNode(clean));
      if(trail)container.appendChild(document.createTextNode(trail));
    }else if(fullMatch.toLowerCase()==='@everyone'){
      const sp=document.createElement('span');sp.className='ping everyone';sp.textContent=fullMatch;container.appendChild(sp);
    }else if(user){
      const sp=document.createElement('span');sp.className='ping'+(user.toLowerCase()===currentUserUsername.toLowerCase()?' self':'');sp.textContent=fullMatch;
      sp.onclick=()=>{const found=[...allUsersMap.values()].find(u=>(u.username||'').toLowerCase()===user.toLowerCase());if(found)openProfileModal(found.uid)};
      container.appendChild(sp);
    }else if(ch&&(CHANNELS.includes(ch.toLowerCase())||ch.toLowerCase()==='tech-talk')){
      const targetCh=ch.toLowerCase()==='tech-talk'?CH_TECH:ch.toLowerCase();
      const sp=document.createElement('span');sp.className='ch-shout';sp.textContent='#'+channelLabel(targetCh);sp.onclick=()=>switchChannel(targetCh);container.appendChild(sp);
    }else container.appendChild(document.createTextNode(fullMatch));
    last=rx.lastIndex;
  }
  if(last<text.length)container.appendChild(document.createTextNode(text.slice(last)));
}

async function toggleReaction(msgId,emoji,currentArr){
  if(!currentUser||currentUserMuted)return;
  const msgRef=doc(getActiveMessageCollection(),msgId),has=Array.isArray(currentArr)&&currentArr.includes(currentUser.uid);
  try{await updateDoc(msgRef,{[`reactions.${emoji}`]:has?arrayRemove(currentUser.uid):arrayUnion(currentUser.uid)})}
  catch(err){showToast('Reaction failed: '+err.message)}
}

async function writeModLog(action,target,details=''){
  if(!currentUser||!isModOrOwner(currentUserRole))return;
  try{await addDoc(collection(db,'modLogs'),{action,target,details,byUid:currentUser.uid,byName:currentUserUsername,createdAt:serverTimestamp()})}catch{}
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
    metaUnsub=onSnapshot(doc(db,'chatMeta',activeChannel),snap=>{channelSlowmodeSec=snap.exists()?(snap.data().slowmodeSec||0):0;updateChatInputState()});
  }else{channelSlowmodeSec=0;markDmRead(activeDmId)}

  const typingBar=document.getElementById('typingBar');typingBar.textContent='';
  typingUnsub=onSnapshot(getActiveTypingCollection(),snap=>{
    const who=[],now=Date.now();
    snap.forEach(ds=>{if(ds.id!==currentUser.uid){const d=ds.data(),at=d.at?.toMillis?d.at.toMillis():0;if(now-at<7000&&d.name)who.push(d.name)}});
    typingBar.textContent=who.length>0?who.slice(0,3).join(', ')+(who.length>1?' are typing...':' is typing...'):'';
  });

  const cm=document.getElementById('chatMessages');cm.textContent='';
  const colRef=getActiveMessageCollection(),q=query(colRef,orderBy('createdAt','desc'),fbLimit(100));
  chatUnsub=onSnapshot(q,snap=>{
    if(activeDmId)markDmRead(activeDmId);
    const msgs=[];snap.forEach(ds=>msgs.push(ds));msgs.reverse();
    cm.textContent='';
    msgs.forEach(ds=>{
      const d=ds.data(),mine=d.uid===currentUser.uid,liveUser=allUsersMap.get(d.uid);
      const name=liveUser?.username||d.displayName||'Someone',role=liveUser?.role||d.role||'user',avatar=liveUser?.avatar||d.avatar||'';
      const time=d.createdAt?.toDate?d.createdAt.toDate().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'}):'';
      const el=document.createElement('div');el.className='msg '+(mine?'mine':'other');
      const av=document.createElement('div');av.className='msg-avatar';renderAvatarEl(av,avatar,name);av.onclick=()=>openProfileModal(d.uid);
      const body=document.createElement('div');body.className='msg-body';
      const hdr=document.createElement('div');hdr.className='msg-user';
      const uname=document.createElement('span');uname.className='msg-username';uname.textContent=name;uname.onclick=()=>openProfileModal(d.uid);
      hdr.appendChild(uname);
      if(role==='owner'||role===ROLE_MOD){const rb=document.createElement('span');rb.className='role-badge '+roleCssClass(role);rb.textContent=role.toUpperCase();hdr.appendChild(rb)}

      const acts=document.createElement('div');acts.className='msg-actions';
      const replyBtn=document.createElement('button');replyBtn.className='msg-act-btn';replyBtn.title='Reply';replyBtn.textContent='↩';replyBtn.onclick=()=>setReply(ds.id,name,d.text||'');
      const reactBtn=document.createElement('button');reactBtn.className='msg-act-btn';reactBtn.title='React';reactBtn.textContent='☺';reactBtn.onclick=()=>el.classList.toggle('show-react');
      acts.append(replyBtn,reactBtn);
      if(!mine){
        const repBtn=document.createElement('button');repBtn.className='msg-act-btn';repBtn.title='Report';repBtn.textContent='⚑';
        repBtn.onclick=async()=>{
          try{await addDoc(collection(db,'reports'),{msgId:ds.id,channel:activeDmId?'DM':activeChannel,text:String(d.text||'').slice(0,500),reportedUid:d.uid,reportedName:name,byUid:currentUser.uid,byName:currentUserUsername,createdAt:serverTimestamp()});showToast('Message reported to Staff')}
          catch(err){showToast('Report failed: '+err.message)}
        };
        acts.appendChild(repBtn);
      }
      if(mine||(!activeDmId&&isModOrOwner(currentUserRole))){
        const del=document.createElement('button');del.className='msg-act-btn del';del.title='Delete';del.textContent='×';
        del.onclick=async()=>{
          try{await deleteDoc(doc(colRef,ds.id));if(!mine&&isModOrOwner(currentUserRole))writeModLog('DELETE_MSG',name,String(d.text||'').slice(0,80))}
          catch(err){showToast('Delete failed: '+err.message)}
        };
        acts.appendChild(del);
      }
      hdr.appendChild(acts);body.appendChild(hdr);
      if(d.replyTo&&d.replyTo.text){const rq=document.createElement('div');rq.className='msg-reply-quote';rq.textContent=`↩ @${d.replyTo.name}: ${d.replyTo.text}`;body.appendChild(rq)}

      const content=document.createElement('div');appendRichMessageText(content,d.text||'',isLinksChannel);body.appendChild(content);
      if(d.shareCard&&d.shareCard.url){
        const sc=document.createElement('div');sc.className='msg-share-card';
        const st=document.createElement('div');st.className='msg-share-title';st.textContent=d.shareCard.title||d.shareCard.url;
        const su=document.createElement('div');su.className='msg-share-url';su.textContent=d.shareCard.url;
        sc.append(st,su);sc.onclick=()=>{const safe=safeHttpUrl(d.shareCard.url);if(safe)openEmbeddedTab(safe)};body.appendChild(sc);
      }

      const reacts=d.reactions||{},reactKeys=Object.keys(reacts).filter(k=>Array.isArray(reacts[k])&&reacts[k].length>0);
      if(reactKeys.length>0){
        const rWrap=document.createElement('div');rWrap.className='msg-reactions';
        reactKeys.forEach(em=>{
          const pill=document.createElement('button'),arr=reacts[em];
          pill.className='react-pill'+(arr.includes(currentUser.uid)?' mine':'');pill.textContent=`${em} ${arr.length}`;
          pill.onclick=()=>toggleReaction(ds.id,em,arr);rWrap.appendChild(pill);
        });
        body.appendChild(rWrap);
      }
      const rBar=document.createElement('div');rBar.className='msg-react-bar';
      REACTIONS.forEach(em=>{const ob=document.createElement('button');ob.className='react-opt';ob.textContent=em;ob.onclick=()=>{el.classList.remove('show-react');toggleReaction(ds.id,em,reacts[em]||[])};rBar.appendChild(ob)});
      body.appendChild(rBar);
      const tm=document.createElement('div');tm.className='msg-time';tm.textContent=time;body.appendChild(tm);
      el.append(av,body);cm.appendChild(el);

      if(!processedMsgIds.has(ds.id)){
        processedMsgIds.add(ds.id);const txt=d.text||'';
        if(!activeDmId&&(txt.includes('@'+currentUserUsername)||txt.includes('@everyone'))&&d.uid!==currentUser.uid){pingCounts[activeChannel]=(pingCounts[activeChannel]||0)+1;renderChannelBadges()}
      }
    });
    cm.scrollTop=cm.scrollHeight;
  },err=>{cm.textContent='';const div=document.createElement('div');div.style.cssText='color:#ff6b6b;font-size:12px;text-align:center;';div.textContent='Error: '+err.message;cm.appendChild(div)});
}

async function sendChat(){
  const inp=document.getElementById('chatInput'),t=inp.value.trim();
  if(!t||!currentUser)return;
  if(currentUserMuted){showToast('You are muted');return}
  if(!canWriteInChannel(activeChannel)){showToast('You cannot post in this channel');return}
  if(t.length>1000){showToast('Message too long (max 1000 chars)');return}
  if(t.includes('@everyone')&&!isModOrOwner(currentUserRole)){showToast('Insufficient permission for @everyone');return}
  const now=Date.now(),minGap=(!activeDmId&&!isModOrOwner(currentUserRole)&&channelSlowmodeSec>0)?channelSlowmodeSec*1000:900;
  if(now-lastChatSentMs<minGap){showToast(`Slowmode active: wait ${Math.ceil((minGap-(now-lastChatSentMs))/1000)}s`);return}
  lastChatSentMs=now;const savedReply=replyToMsg;inp.value='';clearReply();hideAutocomplete();
  try{deleteDoc(doc(getActiveTypingCollection(),currentUser.uid))}catch{}

  try{
    const colRef=getActiveMessageCollection(),batch=writeBatch(db);
    const msgData={text:t,uid:currentUser.uid,displayName:currentUserUsername,role:currentUserRole,avatar:safeAvatarUrl(currentUserAvatar),createdAt:serverTimestamp()};
    if(savedReply)msgData.replyTo=savedReply;
    batch.set(doc(colRef),msgData);
    batch.update(doc(db,'users',currentUser.uid),{lastMsgAt:serverTimestamp(),lastSeen:serverTimestamp(),online:true});
    if(activeDmId)batch.update(doc(db,'dms',activeDmId),{updatedAt:serverTimestamp(),lastSenderUid:currentUser.uid});
    await batch.commit();
  }catch(err){inp.value=t;if(savedReply)setReply(savedReply.id,savedReply.name,savedReply.text);showToast('Failed to send: '+err.message)}
}

document.getElementById('chatSend').addEventListener('click',sendChat);
const chatInputEl=document.getElementById('chatInput'),acBox=document.getElementById('chatAutocomplete');
function hideAutocomplete(){acBox.classList.remove('show');acBox.textContent=''}
chatInputEl.addEventListener('input',()=>{
  if(currentUser&&!currentUserMuted&&canWriteInChannel(activeChannel)){
    const now=Date.now();
    if(now-lastTypingSentMs>2500){lastTypingSentMs=now;setDoc(doc(getActiveTypingCollection(),currentUser.uid),{name:currentUserUsername,at:serverTimestamp()}).catch(()=>{})}
  }
  const val=chatInputEl.value,match=val.match(/(?:^|\s)([@#])([A-Za-z0-9_.-]*)$/);
  if(!match){hideAutocomplete();return}
  const sigil=match[1],q=match[2].toLowerCase();
  let items=sigil==='@'?[...allUsersMap.values()].map(u=>u.username).filter(Boolean).filter(n=>n.toLowerCase().startsWith(q)).slice(0,6):CHANNELS.map(channelLabel).filter(c=>c.startsWith(q)).slice(0,6);
  if(items.length===0){hideAutocomplete();return}
  acBox.textContent='';
  items.forEach(item=>{const row=document.createElement('div');row.className='ac-item';row.textContent=sigil+item;row.onclick=()=>{chatInputEl.value=val.replace(/([@#])[A-Za-z0-9_.-]*$/,sigil+item+' ');hideAutocomplete();chatInputEl.focus()};acBox.appendChild(row)});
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
  const roleBadge=document.createElement('span');roleBadge.className='role-badge '+roleCssClass(u.role||'user');
  roleBadge.style.cssText='font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(124,58,237,.2);color:#c4b5fd;';
  if(u.role==='owner')roleBadge.style.cssText='font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(255,50,50,.2);color:#ff6b6b;';
  roleBadge.textContent=(u.role||'user').toUpperCase();pmName.appendChild(roleBadge);
  const online=isUserOnline(u),pmStatus=document.getElementById('pmStatus');
  pmStatus.textContent=online?'● '+(u.statusMode==='idle'?'Idle':(u.statusMode==='dnd'?'Do Not Disturb':'Online')):'○ Offline';
  pmStatus.style.color=online?(u.statusMode==='idle'?'#f59e0b':(u.statusMode==='dnd'?'#ef4444':'#22c55e')):'#777';
  document.getElementById('pmBio').textContent=u.bio?.trim()||'No bio set.';

  const actions=document.getElementById('pmActions');actions.textContent='';
  if(currentUser&&uid===currentUser.uid){
    const b=document.createElement('button');b.className='primary-btn';b.textContent='EDIT PROFILE';b.onclick=()=>{closeProfileModal();openSettings('profile')};actions.appendChild(b);
  }else if(currentUser){
    const dmBtn=document.createElement('button');dmBtn.className='primary-btn';dmBtn.textContent='DIRECT MESSAGE';dmBtn.onclick=()=>startDmWith(uid);actions.appendChild(dmBtn);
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
        try{await setDoc(doc(db,'bans',uid),{uid,username:u.username,bannedBy:currentUserUsername,createdAt:serverTimestamp()});writeModLog('BAN',u.username);showToast('Banned '+u.username);closeProfileModal()}
        catch(e){showToast('Error: '+e.message)}
      };
      actions.append(muteBtn,banBtn);
    }
  }
  profileModal.classList.add('show');
}

/* ==================== PIXEL AI (MODERN UI + MARKDOWN + KATEX) ==================== */
const aiModelSelect=document.getElementById('aiModelSelect');
aiModelSelect.value=DEFAULT_AI_MODEL;

function syncAiModelPill(){
  const opt=aiModelSelect.options[aiModelSelect.selectedIndex];
  const pill=document.getElementById('aiModelPillText');
  if(pill&&opt)pill.textContent=opt.textContent;
}
syncAiModelPill();
aiModelSelect.addEventListener('change',syncAiModelPill);

document.getElementById('aiToggleSidebarBtn').addEventListener('click',()=>{
  document.getElementById('aiSidebar').classList.toggle('collapsed');
});

function resizeAiInput(){
  const el=document.getElementById('aiInput');
  el.style.height='auto';
  el.style.height=Math.min(el.scrollHeight,160)+'px';
}
document.getElementById('aiInput').addEventListener('input',resizeAiInput);

function renderMathFallback(expr){
  let s=escapeHtml(expr.trim());
  const sym={
    '\\\\times':'×','\\\\div':'÷','\\\\pm':'±','\\\\mp':'∓','\\\\cdot':'·',
    '\\\\pi':'π','\\\\theta':'θ','\\\\alpha':'α','\\\\beta':'β','\\\\gamma':'γ',
    '\\\\delta':'δ','\\\\Delta':'Δ','\\\\sigma':'σ','\\\\lambda':'λ','\\\\mu':'μ',
    '\\\\omega':'ω','\\\\Omega':'Ω','\\\\phi':'φ','\\\\infty':'∞','\\\\sum':'∑',
    '\\\\prod':'∏','\\\\int':'∫','\\\\partial':'∂','\\\\nabla':'∇',
    '\\\\le':'≤','\\\\leq':'≤','\\\\ge':'≥','\\\\geq':'≥','\\\\ne':'≠','\\\\neq':'≠',
    '\\\\approx':'≈','\\\\equiv':'≡','\\\\to':'→','\\\\rightarrow':'→','\\\\leftarrow':'←',
    '\\\\Rightarrow':'⇒','\\\\therefore':'∴','\\\\degree':'°','\\^\\\\circ':'°'
  };
  for(const[k,v]of Object.entries(sym))s=s.replace(new RegExp(k+'(?![a-zA-Z])','g'),v);
  s=s.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g,'($1)/($2)');
  s=s.replace(/\\sqrt\{([^{}]+)\}/g,'√($1)');
  s=s.replace(/\^\{([^{}]+)\}/g,'<sup>$1</sup>').replace(/\^([a-zA-Z0-9])/g,'<sup>$1</sup>');
  s=s.replace(/_\{([^{}]+)\}/g,'<sub>$1</sub>').replace(/_([a-zA-Z0-9])/g,'<sub>$1</sub>');
  return s;
}

function createMathSpan(expr,displayMode=false){
  const el=document.createElement(displayMode?'div':'span');
  if(displayMode)el.className='math-block';
  if(window.katex){
    el.innerHTML=window.katex.renderToString(expr.trim(),{displayMode,throwOnError:false,strict:false});
  }else{
    el.innerHTML=renderMathFallback(expr);
  }
  return el;
}

function renderInlineMarkdown(parent,text){
  const rx=/(`[^`]+`|\\\([\s\S]+?\\\)|\$(?!\s|\d+(?:[.,]\d+)?(?:\s|$))(?:\\.|[^$\n])+?(?<!\s)\$(?!\d)|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let last=0,m;
  while((m=rx.exec(text))!==null){
    if(m.index>last)parent.appendChild(document.createTextNode(text.slice(last,m.index)));
    const tok=m[0];
    if(tok.startsWith('`')&&tok.endsWith('`')){const c=document.createElement('code');c.textContent=tok.slice(1,-1);parent.appendChild(c)}
    else if(tok.startsWith('\\(')&&tok.endsWith('\\)')){parent.appendChild(createMathSpan(tok.slice(2,-2),false))}
    else if(tok.startsWith('$')&&tok.endsWith('$')){parent.appendChild(createMathSpan(tok.slice(1,-1),false))}
    else if(tok.startsWith('**')&&tok.endsWith('**')){const s=document.createElement('strong');renderInlineMarkdown(s,tok.slice(2,-2));parent.appendChild(s)}
    else if(tok.startsWith('*')&&tok.endsWith('*')){const em=document.createElement('em');renderInlineMarkdown(em,tok.slice(1,-1));parent.appendChild(em)}
    last=rx.lastIndex;
  }
  if(last<text.length)parent.appendChild(document.createTextNode(text.slice(last)));
}

function renderMarkdownInto(container,rawText){
  container.textContent='';
  String(rawText||'').split(/(```[\s\S]*?```|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\])/g).forEach(seg=>{
    if(seg.startsWith('```')&&seg.endsWith('```')){
      const pre=document.createElement('pre'),codeText=seg.slice(3,-3).replace(/^[a-zA-Z0-9_-]+\n/,'');
      const copyBtn=document.createElement('button');copyBtn.className='copy-code-btn';copyBtn.textContent='Copy';
      copyBtn.onclick=()=>{navigator.clipboard?.writeText(codeText);copyBtn.textContent='Copied!';setTimeout(()=>copyBtn.textContent='Copy',1200)};
      const code=document.createElement('code');code.textContent=codeText;pre.append(copyBtn,code);container.appendChild(pre);return;
    }
    if((seg.startsWith('$$')&&seg.endsWith('$$'))||(seg.startsWith('\\[')&&seg.endsWith('\\]'))){
      container.appendChild(createMathSpan(seg.slice(2,-2),true));return;
    }
    let listEl=null,listTag='';
    seg.split('\n').forEach(line=>{
      const bullet=line.match(/^\s*[-*]\s+(.*)$/),numItem=line.match(/^\s*\d+\.\s+(.*)$/),heading=line.match(/^(#{1,3})\s+(.*)$/);
      if(bullet){
        if(!listEl||listTag!=='ul'){listEl=document.createElement('ul');listTag='ul';container.appendChild(listEl)}
        const li=document.createElement('li');renderInlineMarkdown(li,bullet[1]);listEl.appendChild(li);
      }else if(numItem){
        if(!listEl||listTag!=='ol'){listEl=document.createElement('ol');listTag='ol';container.appendChild(listEl)}
        const li=document.createElement('li');renderInlineMarkdown(li,numItem[1]);listEl.appendChild(li);
      }else{
        listEl=null;listTag='';
        if(heading){const h=document.createElement('h'+heading[1].length);renderInlineMarkdown(h,heading[2]);container.appendChild(h)}
        else if(line.trim()===''){const p=document.createElement('div');p.style.height='6px';container.appendChild(p)}
        else{const p=document.createElement('p');renderInlineMarkdown(p,line);container.appendChild(p)}
      }
    });
  });
}

function addAiMessage(role,text,image=''){
  const c=document.getElementById('aiMessages');
  const hero=c.querySelector('.ai-hero');if(hero)hero.remove();
  const el=document.createElement('div');el.className='ai-msg '+role;

  const top=document.createElement('div');top.className='ai-msg-top';
  const sw=document.createElement('div');sw.className='ai-sender-wrap';
  const av=document.createElement('div');av.className='ai-msg-av';av.textContent=role==='user'?'U':'PX';
  const sender=document.createElement('span');sender.className='ai-sender';sender.textContent=role==='user'?(currentUserUsername||'YOU'):'PIXEL AI';
  const tm=document.createElement('span');tm.className='ai-msg-time';tm.textContent=new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
  sw.append(av,sender,tm);
  top.appendChild(sw);

  if(role==='assistant'){
    const copyMsgBtn=document.createElement('button');copyMsgBtn.className='ai-copy-msg-btn';copyMsgBtn.textContent='Copy';
    copyMsgBtn.onclick=()=>{navigator.clipboard?.writeText(el.dataset.rawText||content.innerText||'');copyMsgBtn.textContent='Copied!';setTimeout(()=>copyMsgBtn.textContent='Copy',1200)};
    top.appendChild(copyMsgBtn);
  }

  const content=document.createElement('div');content.className='ai-content';
  el.dataset.rawText=text||'';
  if(role==='assistant')renderMarkdownInto(content,text);else content.textContent=text;
  el.append(top,content);
  if(image&&role==='user'){const im=document.createElement('img');im.className='ai-msg-img';im.src=image;el.appendChild(im)}
  c.appendChild(el);c.scrollTop=c.scrollHeight;return{el,content};
}

function renderAiWelcomeHero(container){
  const hero=document.createElement('div');hero.className='ai-hero';
  const orb=document.createElement('div');orb.className='ai-hero-orb';
  orb.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="28" height="28"><rect x="3" y="7" width="18" height="13" rx="2"/><circle cx="8" cy="13" r="1.5" fill="currentColor" stroke="none"/><circle cx="16" cy="13" r="1.5" fill="currentColor" stroke="none"/><path d="M12 7V4"/><circle cx="12" cy="3" r="1.5"/></svg>';
  const h=document.createElement('h2');h.textContent='How can I help today?';
  const p=document.createElement('p');p.textContent='Powered by GPT-6 Luna by default. Paste screenshots with Ctrl+V, read your open browser tab, or pick a starter below.';
  const grid=document.createElement('div');grid.className='ai-starter-grid';

  const starters=[
    {t:'Solve & explain math',s:'Break down equations step-by-step with rendered LaTeX.',prompt:'Solve and explain step by step: ',persona:'tutor'},
    {t:'Write or debug code',s:'Clean functions, bug fixes, and explanations.',prompt:'Help me write or debug code for: ',persona:'coder'},
    {t:'Summarize active tab',s:'Attach the webpage you currently have open.',action:'tab',prompt:'Summarize the key points from this webpage.'},
    {t:'Study & explain simply',s:'Turn tough topics into clear, easy notes.',prompt:'Explain this concept clearly with examples: ',persona:'tutor'}
  ];
  starters.forEach(st=>{
    const card=document.createElement('button');card.className='ai-starter-card';
    const ct=document.createElement('div');ct.className='ai-starter-title';ct.textContent=st.t;
    const cs=document.createElement('div');cs.className='ai-starter-sub';cs.textContent=st.s;
    card.append(ct,cs);
    card.onclick=()=>{
      if(st.persona)document.getElementById('aiPersonaSelect').value=st.persona;
      if(st.action==='tab')document.getElementById('aiAttachTabBtn').click();
      const inp=document.getElementById('aiInput');
      inp.value=st.prompt;resizeAiInput();inp.focus();
    };
    grid.appendChild(card);
  });

  hero.append(orb,h,p,grid);
  container.appendChild(hero);
}

function renderAiMessagesList(messages){
  const c=document.getElementById('aiMessages');c.textContent='';
  if(!messages||messages.length===0){renderAiWelcomeHero(c);return}
  messages.forEach(m=>addAiMessage(m.role,m.text,m.image||''));
}

function renderAiChatsList(){
  const list=document.getElementById('aiChatList');list.textContent='';
  const q=(document.getElementById('aiChatSearch').value||'').trim().toLowerCase();
  aiChatsList.filter(c=>!q||(c.title||'New Chat').toLowerCase().includes(q)).forEach(chat=>{
    const item=document.createElement('div');item.className='ai-chat-item'+(chat.id===activeAiChatId?' active':'');
    item.onclick=()=>{
      activeAiChatId=chat.id;aiHistory=Array.isArray(chat.messages)?chat.messages.slice():[];
      if(chat.model&&[...aiModelSelect.options].some(o=>o.value===chat.model))aiModelSelect.value=chat.model;
      else aiModelSelect.value=DEFAULT_AI_MODEL;
      syncAiModelPill();
      renderAiMessagesList(aiHistory);renderAiChatsList();
    };
    const title=document.createElement('span');title.className='ai-chat-title';title.textContent=chat.title||'New Chat';
    const ren=document.createElement('button');ren.className='ai-chat-btn';ren.textContent='✎';ren.title='Rename';
    ren.onclick=async e=>{e.stopPropagation();const nt=prompt('Rename chat:',chat.title||'New Chat');if(nt&&nt.trim()&&currentUser)await updateDoc(doc(db,'users',currentUser.uid,'aiChats',chat.id),{title:nt.trim().slice(0,120),updatedAt:serverTimestamp()})};
    const del=document.createElement('button');del.className='ai-chat-btn del';del.textContent='×';del.title='Delete';
    del.onclick=async e=>{e.stopPropagation();if(!currentUser)return;await deleteDoc(doc(db,'users',currentUser.uid,'aiChats',chat.id));if(activeAiChatId===chat.id){activeAiChatId=null;aiHistory=[];renderAiMessagesList([])}};
    item.append(title,ren,del);list.appendChild(item);
  });
}
document.getElementById('aiChatSearch').addEventListener('input',renderAiChatsList);

document.getElementById('aiNewChatBtn').addEventListener('click',()=>{
  activeAiChatId=null;aiHistory=[];
  aiModelSelect.value=DEFAULT_AI_MODEL;syncAiModelPill();
  renderAiMessagesList([]);renderAiChatsList();document.getElementById('aiInput').focus();
});

function updateAiCtxBar(){
  const bar=document.getElementById('aiCtxBar'),lbl=document.getElementById('aiCtxLabel'),thumb=document.getElementById('aiCtxThumb'),parts=[];
  if(pendingAiTabCtx)parts.push(`Tab: ${pendingAiTabCtx.title}`);
  if(pendingAiImage){parts.push('Screenshot attached');thumb.src=pendingAiImage;thumb.style.display='block'}
  else{thumb.src='';thumb.style.display='none'}
  if(parts.length>0){lbl.textContent=parts.join(' · ');bar.classList.add('show')}else bar.classList.remove('show');
}
document.getElementById('aiClearCtxBtn').addEventListener('click',()=>{pendingAiTabCtx=null;pendingAiImage='';updateAiCtxBar()});
document.getElementById('aiAttachTabBtn').addEventListener('click',()=>{
  const webTab=getTabs().find(t=>t.type==='url'&&t.url&&t.iframe);
  if(!webTab){showToast('No active webpage tab open');return}
  let text='';try{text=(webTab.iframe.contentDocument?.body?.innerText||'').slice(0,6000)}catch{}
  pendingAiTabCtx={url:webTab.url,title:webTab.title||webTab.url,text};updateAiCtxBar();showToast('Attached active tab to Pixel AI');
});
document.getElementById('aiImgBtn').addEventListener('click',()=>document.getElementById('aiImgInput').click());
document.getElementById('aiImgInput').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;pendingAiImage=await fileToDataUri(f,800,0.8);updateAiCtxBar();e.target.value=''});
document.getElementById('aiInput').addEventListener('paste',async e=>{const item=[...(e.clipboardData?.items||[])].find(i=>i.type.startsWith('image/'));if(!item)return;const f=item.getAsFile();if(!f)return;pendingAiImage=await fileToDataUri(f,800,0.8);updateAiCtxBar();showToast('Screenshot attached')});

async function saveAiChatToAccount(model){
  if(!currentUser||aiHistory.length===0)return;
  const firstUserMsg=aiHistory.find(m=>m.role==='user')?.text||'Image Chat',existing=aiChatsList.find(c=>c.id===activeAiChatId),title=existing?.title||firstUserMsg.slice(0,48);
  const payload={title,model,messages:aiHistory.slice(-100).map(m=>({role:m.role,text:m.text})),updatedAt:serverTimestamp()};
  if(activeAiChatId)await setDoc(doc(db,'users',currentUser.uid,'aiChats',activeAiChatId),payload,{merge:true});
  else{const ref=await addDoc(collection(db,'users',currentUser.uid,'aiChats'),payload);activeAiChatId=ref.id}
}

async function runAiRequest(reqMessages,model){
  const persona=document.getElementById('aiPersonaSelect').value,msgWrap=document.getElementById('aiMessages'),sb=document.getElementById('aiSend');
  sb.disabled=true;
  const {el,content}=addAiMessage('assistant','');
  const dots=document.createElement('div');dots.className='ai-typing-dots';dots.innerHTML='<span></span><span></span><span></span>';
  content.appendChild(dots);
  let fullReply='';
  try{
    const idToken=await currentUser.getIdToken();
    const r=await fetch('/api/ai',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+idToken},body:JSON.stringify({model,messages:reqMessages,persona,tabContext:pendingAiTabCtx,stream:true})});
    if(!r.ok){const errData=await r.json().catch(()=>({}));throw new Error(errData.error||`HTTP ${r.status}`)}
    const reader=r.body.getReader(),dec=new TextDecoder();let buf='';
    while(true){
      const{value,done}=await reader.read();if(done)break;
      buf+=dec.decode(value,{stream:true});const lines=buf.split('\n');buf=lines.pop()||'';
      for(const line of lines){
        if(!line.startsWith('data:'))continue;
        try{const ev=JSON.parse(line.slice(5).trim());if(ev.chunk){fullReply+=ev.chunk;el.dataset.rawText=fullReply;renderMarkdownInto(content,fullReply);msgWrap.scrollTop=msgWrap.scrollHeight}}catch{}
      }
    }
    if(!fullReply){fullReply='(no response)';el.dataset.rawText=fullReply;renderMarkdownInto(content,fullReply)}
    return fullReply;
  }catch(err){el.remove();addAiMessage('assistant','Error: '+err.message);return null}
  finally{sb.disabled=false;document.getElementById('aiInput').focus()}
}

async function sendAi(){
  const inp=document.getElementById('aiInput'),t=inp.value.trim();if((!t&&!pendingAiImage)||!currentUser)return;
  const model=aiModelSelect.value||DEFAULT_AI_MODEL,promptText=t||'Analyze this image.',img=pendingAiImage;
  inp.value='';resizeAiInput();pendingAiImage='';updateAiCtxBar();
  if(aiHistory.length===0)document.getElementById('aiMessages').textContent='';
  addAiMessage('user',promptText,img);
  const userMsg={role:'user',text:promptText};if(img)userMsg.image=img;
  const reply=await runAiRequest([...aiHistory,userMsg],model);
  if(reply!==null){aiHistory.push({role:'user',text:promptText},{role:'assistant',text:reply});await saveAiChatToAccount(model)}
}

document.getElementById('aiRegenBtn').addEventListener('click',async()=>{
  if(!currentUser||aiHistory.length===0)return;
  if(aiHistory[aiHistory.length-1].role==='assistant')aiHistory.pop();
  const model=aiModelSelect.value||DEFAULT_AI_MODEL;renderAiMessagesList(aiHistory);
  const reply=await runAiRequest(aiHistory,model);
  if(reply!==null){aiHistory.push({role:'assistant',text:reply});await saveAiChatToAccount(model)}
});
document.getElementById('aiSend').addEventListener('click',sendAi);
document.getElementById('aiInput').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendAi()}
});
renderAiMessagesList([]);

/* Staff Panel */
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
        const d=ds.data(),row=document.createElement('div');row.className='staff-list-item';row.style.cssText='flex-direction:column;align-items:stretch';
        const top=document.createElement('div');top.style.cssText='display:flex;justify-content:space-between;color:#fca5a5';
        top.textContent=`@${d.reportedName} in #${channelLabel(d.channel)} (by ${d.byName})`;
        const txt=document.createElement('div');txt.style.color='#ccc';txt.textContent=d.text;
        const btns=document.createElement('div');btns.style.cssText='display:flex;gap:6px;margin-top:4px';
        const dis=document.createElement('button');dis.className='secondary-btn';dis.style.padding='3px 8px';dis.textContent='Dismiss';dis.onclick=()=>deleteDoc(doc(db,'reports',ds.id));
        const mut=document.createElement('button');mut.className='danger-btn';mut.style.padding='3px 8px';mut.textContent='Mute User';
        mut.onclick=async()=>{await setDoc(doc(db,'mutes',d.reportedUid),{uid:d.reportedUid,username:d.reportedName,by:currentUserUsername,createdAt:serverTimestamp()});writeModLog('MUTE_REPORT',d.reportedName,d.text.slice(0,60));await deleteDoc(doc(db,'reports',ds.id))};
        btns.append(dis,mut);row.append(top,txt,btns);el.appendChild(row);
      });
    });
  }
  if(!logsUnsub){
    logsUnsub=onSnapshot(query(collection(db,'modLogs'),orderBy('createdAt','desc'),fbLimit(40)),snap=>{
      const el=document.getElementById('auditLogList');el.textContent='';
      snap.forEach(ds=>{const d=ds.data(),row=document.createElement('div');row.className='staff-list-item';row.textContent=`[${d.action}] ${d.target} — by ${d.byName}${d.details?' ('+d.details+')':''}`;el.appendChild(row)});
    });
  }
}

document.getElementById('announceBtn').addEventListener('click',async()=>{
  const t=document.getElementById('announceInput').value.trim();if(!t)return;
  const s=document.getElementById('announceStatus');
  try{await addDoc(collection(db,'announcements'),{text:t,by:currentUserUsername,createdAt:serverTimestamp()});writeModLog('ANNOUNCE','global',t.slice(0,60));s.textContent='Done: Announcement sent';document.getElementById('announceInput').value='';showAnnouncement(t)}
  catch(e){s.textContent='Error: '+e.message}
});
document.getElementById('setSlowBtn').addEventListener('click',async()=>{
  const ch=document.getElementById('slowChSelect').value,sec=Number(document.getElementById('slowSecSelect').value),s=document.getElementById('slowStatus');
  try{await setDoc(doc(db,'chatMeta',ch),{slowmodeSec:sec,updatedBy:currentUserUsername,updatedAt:serverTimestamp()});writeModLog('SLOWMODE','#'+channelLabel(ch),`${sec}s`);s.textContent=`Slowmode for #${channelLabel(ch)} set to ${sec}s`}
  catch(e){s.textContent='Error: '+e.message}
});
document.getElementById('banBtn').addEventListener('click',async()=>{
  const n=document.getElementById('banName').value.trim().toLowerCase();if(!n)return;
  const s=document.getElementById('modActionStatus');s.textContent='Searching...';
  try{
    const us=await getDocs(collection(db,'users'));let f=null;us.forEach(d=>{if(d.data().username?.toLowerCase()===n)f={id:d.id,data:d.data()}});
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
    const us=await getDocs(collection(db,'users'));let f=null;us.forEach(d=>{if(d.data().username?.toLowerCase()===n)f={id:d.id,data:d.data()}});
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
    const us=await getDocs(collection(db,'users'));let f=null;us.forEach(d=>{if(d.data().username?.toLowerCase()===n)f={id:d.id,data:d.data()}});
    if(!f){s.textContent='User not found';return}
    await updateDoc(doc(db,'users',f.id),{role:r,updatedAt:serverTimestamp()});
    writeModLog('ROLE',f.data.username,r);s.textContent='Done: Set '+f.data.username+' to '+r;
    document.getElementById('roleName').value='';document.getElementById('roleVal').value='';
  }catch(e){s.textContent='Error: '+e.message}
});

/* Wire Bridge Callbacks */
registerCallbacks({
  onUserProfileClick:()=>{if(currentUser)openProfileModal(currentUser.uid);else showAuth('your account')},
  onSignOut:()=>signOut(auth),
  onSignInPrompt:()=>{closeSettings();showAuth('Profile')},
  onSaveProfile:saveUserProfile,
  onOpenSettingsProfile:()=>{
    const signedIn=!!currentUser;
    document.getElementById('settingsProfileSignedIn').style.display=signedIn?'block':'none';
    document.getElementById('settingsProfileSignedOut').style.display=signedIn?'none':'block';
    if(signedIn){
      settingsAvatarData=currentUserAvatar;
      renderAvatarEl(document.getElementById('settingsAvatarPreview'),settingsAvatarData,currentUserUsername);
      document.getElementById('settingsStatusSelect').value=currentUserStatus||'online';
      const canRename=isModOrOwner(currentUserRole),unameInp=document.getElementById('settingsUsernameInput');
      unameInp.value=currentUserUsername;unameInp.disabled=!canRename;
      document.getElementById('usernameLockNote').textContent=canRename?'':'(Staff only)';
      document.getElementById('settingsBioInput').value=currentUserBio;
    }
  },
  onTabActivate:tab=>{
    if(tab.type==='chat'){initChat();document.getElementById('chatInput').focus()}
    else if(tab.type==='manage'){startStaffListeners()}
  },
  canAccessType:type=>{
    if(!currentUser){showAuth(type==='chat'?'Chat':(type==='ai'?'Pixel AI':'Staff'));return false}
    if(type==='manage'&&!isModOrOwner(currentUserRole)){showToast('No permission');return false}
    return true;
  }
});

updateAllProfileUI();
