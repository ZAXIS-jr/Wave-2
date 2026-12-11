
const SB_URL='https://ahrnxaolzbekiywzzuuw.supabase.co';
const SB_KEY='sb_publishable_6Y15BkKEijOaeJO8w5IcAA_u8PmbPVE';
const sb=window.supabase.createClient(SB_URL,SB_KEY);
const $=id=>document.getElementById(id);
const m=$('m'),t=$('t');
let me=null,profiles=[],contactIds=new Set(),online=new Set(),cur=null,authMode='login',chan=null,started=false;
let screen='chats',lastTab='chats',userCC='',readsKey='reads',reads={};
const store={},seen=new Set();

/* ---------- helpers ---------- */
function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;}
function digits(s){return String(s||'').replace(/\D/g,'');}
function fmt(ts){return new Date(ts).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});}
function initial(s){return (s||'?').trim().charAt(0).toUpperCase()||'?';}
function pById(id){return profiles.find(x=>x.id===id);}
function nameOf(id){const p=pById(id);return p?p.name:'Member';}

/* ---------- style prefs ---------- */
const themeEl=$('cTheme'),fontEl=$('cFont');
let prefs={theme:'light',font:'baskerville',size:16};
try{Object.assign(prefs,JSON.parse(localStorage.getItem('prefs')||'{}'));}catch(e){}
function applyPrefs(){
  document.body.dataset.theme=prefs.theme;
  document.body.dataset.font=prefs.font;
  document.documentElement.style.setProperty('--size',prefs.size+'px');
  themeEl.value=prefs.theme;fontEl.value=prefs.font;
  $('szv').textContent=prefs.size;
  try{localStorage.setItem('prefs',JSON.stringify(prefs));}catch(e){}
}
themeEl.onchange=()=>{prefs.theme=themeEl.value;applyPrefs();};
fontEl.onchange=()=>{prefs.font=fontEl.value;applyPrefs();};
function sz(d){prefs.size=Math.min(30,Math.max(12,prefs.size+d));applyPrefs();}
applyPrefs();
const bw=$('bubbles');
for(let i=0;i<10;i++){
  const b=el('div','bub');
  const s=30+Math.random()*80;
  b.style.cssText='width:'+s+'px;height:'+s+'px;left:'+Math.random()*92+'%;animation-duration:'+(10+Math.random()*12)+'s;animation-delay:-'+Math.random()*15+'s';
  bw.appendChild(b);
}

/* ---------- login / sign up ---------- */
function mode(x){
  authMode=x;
  $('aName').style.display=x==='signup'?'block':'none';
  $('aEm').style.display=x==='signup'?'block':'none';
  $('aGo').textContent=x==='signup'?'Create account':'Log in';
  $('tLogin').classList.toggle('active',x==='login');
  $('tSign').classList.toggle('active',x==='signup');
  $('err').textContent='';
}
function showErr(msg,e){
  $('err').textContent=msg;
  if(e){e.classList.remove('bad');void e.offsetWidth;e.classList.add('bad');e.focus();}
}
async function submitAuth(){
  const name=$('aName').value.trim(),email=$('aEm').value.trim(),pw=$('aPw').value;
  const cc=digits($('aCc').value),ph=digits($('aPh').value).replace(/^0+/,'');
  const full=cc+ph;
  if(authMode==='signup'&&!name)return showErr('Please enter your name',$('aName'));
  if(!cc||cc.length>4)return showErr('Enter your country code, for example +233',$('aCc'));
  if(ph.length<6||ph.length>12)return showErr('Enter a valid phone number',$('aPh'));
  if(authMode==='signup'&&!/^\S+@\S+\.\S+$/.test(email))return showErr('Enter a valid email',$('aEm'));
  if(pw.length<6)return showErr('Password must be at least 6 characters',$('aPw'));
  $('aGo').disabled=true;
  const fake=full+'@wifichat.app';
  let r;
  if(authMode==='signup')r=await sb.auth.signUp({email:fake,password:pw,options:{data:{name:name,phone:full,email:email,cc:cc}}});
  else r=await sb.auth.signInWithPassword({email:fake,password:pw});
  $('aGo').disabled=false;
  if(r.error){
    const msg=r.error.message||'Something went wrong';
    if(/already/i.test(msg))showErr('This phone number is already registered. Log in instead.');
    else if(/invalid login/i.test(msg))showErr('Wrong phone number or password');
    else showErr(msg);
    return;
  }
  if(!r.data.session){showErr('Turn off "Confirm email" in Supabase, then try again');return;}
  try{localStorage.setItem('cc',cc);}catch(e){}
  if(authMode==='login')sb.auth.updateUser({data:{cc:cc}});
  startApp(r.data.session.user);
}
['aName','aCc','aPh','aEm','aPw'].forEach(id=>{
  $(id).addEventListener('input',()=>{$('err').textContent='';$(id).classList.remove('bad');});
  $(id).addEventListener('keydown',e=>{if(e.key==='Enter')submitAuth();});
});
async function logout(){await sb.auth.signOut();location.reload();}

/* ---------- screens ---------- */
function setTabs(){
  $('tabChats').classList.toggle('active',lastTab==='chats');
  $('tabContacts').classList.toggle('active',lastTab==='contacts');
  if($('tabStories'))$('tabStories').classList.toggle('active',lastTab==='stories');
}
function pushScreen(){try{history.pushState({v:1},'');}catch(e){}}
function leave(){
  if(screen==='conv')cur=null;
  showTab(lastTab);
}
function back(){if(history.state&&history.state.v)history.back();else leave();}
window.addEventListener('popstate',()=>{if(screen==='conv'||screen==='settings'||screen==='storyComposer'||screen==='profile'||screen==='privacy')leave();});
function openConv(id){
  cur=id;markRead(id);
  pushScreen();show('conv');render();
}
function openSettings(){
  $('setName').textContent=me?me.name:'';
  $('setPhone').textContent=me&&me.phone?'+'+me.phone:'';
  pushScreen();show('settings');
}
function toggleMenu(){
  const mn=$('menu');
  mn.style.display=mn.style.display==='flex'?'none':'flex';
}

/* ---------- unread ---------- */
function saveReads(){try{localStorage.setItem(readsKey,JSON.stringify(reads));}catch(e){}}
function lastOf(k){const a=store[k];return a&&a.length?a[a.length-1]:null;}
function unreadOf(k){
  const r=reads[k]||'';
  return (store[k]||[]).filter(d=>d.sender!==me.id&&d.created_at>r).length;
}
function markRead(k){const l=lastOf(k);if(l){reads[k]=l.created_at;saveReads();}}
function updateBadge(){
  let tot=0;Object.keys(store).forEach(k=>{tot+=unreadOf(k);});
  $('tabBadge').textContent=tot?' ('+tot+')':'';
}

/* ---------- lists ---------- */

function renderContacts(){
  const l=$('contactList');l.innerHTML='';
  const q=$('search').value.trim().toLowerCase(),qd=digits(q);
  const list=profiles.filter(p=>contactIds.has(p.id)&&
    (!q||p.name.toLowerCase().includes(q)||(qd&&p.phone.includes(qd))));
  list.forEach(p=>{
    const row=el('div','item'+(online.has(p.id)?' on':''));
    const mid=el('div','mid');
    mid.append(el('div','nm',p.name),el('div','pv','+'+p.phone));
    const rm=el('button','rm','Remove');
    rm.onclick=e=>{e.stopPropagation();removeContact(p.id);};
    row.append(el('div','av',initial(p.name)),mid,rm);
    row.onclick=()=>openConv(p.id);
    l.appendChild(row);
  });
  $('emptyContacts').style.display=list.length?'none':'block';
}
$('search').addEventListener('input',renderContacts);
function refresh(){
  if(screen==='chats')renderChats();
  else if(screen==='contacts')renderContacts();
  else if(screen==='conv')$('title').textContent=online.has(cur)?'online':'offline';
}

/* ---------- contacts ---------- */
function note(s){$('cNote').textContent=s;}
async function loadContacts(){
  const r=await sb.from('chat_contacts').select('contact');
  contactIds=new Set((r.data||[]).map(x=>x.contact));
}
async function loadProfiles(){
  const r=await sb.from('chat_profiles').select('id,name,phone').order('name').limit(1000);
  profiles=(r.data||[]).filter(p=>p.id!==me.id);
}
async function removeContact(id){
  if(!confirm('Remove '+nameOf(id)+' from your contacts?'))return;
  await sb.from('chat_contacts').delete().eq('owner',me.id).eq('contact',id);
  contactIds.delete(id);renderContacts();
}
function candidates(raw,cc){
  const s=String(raw).trim(),d=digits(s);
  if(!d)return[];
  if(s.startsWith('+'))return[d];
  if(d.startsWith('00'))return[d.slice(2)];
  const l=d.replace(/^0+/,'');
  return[cc+l,d];
}
async function addByPhones(list){
  if(!list.length){note('No phone numbers found.');return -1;}
  const map=new Map();
  for(let i=0;i<list.length;i+=300){
    const r=await sb.rpc('chat_find_members',{phones:list.slice(i,i+300)});
    if(r.error){note('Could not check contacts: '+r.error.message);return -1;}
    (r.data||[]).forEach(x=>map.set(x.id,x));
  }
  const fresh=[...map.values()].filter(x=>!contactIds.has(x.id));
  if(fresh.length){
    const r2=await sb.from('chat_contacts').upsert(
      fresh.map(x=>({owner:me.id,contact:x.id})),
      {onConflict:'owner,contact',ignoreDuplicates:true});
    if(r2.error){note('Could not save contacts: '+r2.error.message);return -1;}
    fresh.forEach(x=>contactIds.add(x.id));
    await loadProfiles();
  }
  renderContacts();
  return fresh.length;
}
async function pickContacts(){
  const cc=digits($('nCc').value);
  if(!cc){note('Type your country code first (for example +256) in the box below, then try again.');$('nCc').focus();return;}
  userCC=cc;try{localStorage.setItem('cc',cc);}catch(e){}
  if(!('contacts' in navigator)||!('ContactsManager' in window)){
    note('This browser cannot open your phone contacts. Use Add by number instead.');return;
  }
  let picked;
  try{picked=await navigator.contacts.select(['tel'],{multiple:true});}
  catch(e){note('Could not open your phone contacts (' + (error && error.name ? error.name : 'unknown') + ': ' + (error && error.message ? error.message : '') + ')');return;}
  if(!picked||!picked.length){note('No contacts selected.');return;}
  const set=new Set();
  picked.forEach(c=>(c.tel||[]).forEach(tel=>candidates(tel,cc).forEach(x=>set.add(x))));
  note('Checking '+picked.length+' contacts...');
  const n=await addByPhones([...set]);
  if(n<0)return;
  note(n?('Added '+n+' contact'+(n>1?'s':'')+' who use Wave.'):'None of the selected contacts use Wave yet.');
}
async function addNumber(){
  const cc=digits($('nCc').value),ph=digits($('nPh').value).replace(/^0+/,'');
  if(!cc){note('Enter the country code, for example +256');$('nCc').focus();return;}
  if(ph.length<6){note('Enter a valid phone number');$('nPh').focus();return;}
  try{localStorage.setItem('cc',cc);}catch(e){}
  const n=await addByPhones([cc+ph]);
  if(n<0)return;
  if(n){note('Contact added.');$('nPh').value='';}
  else if(profiles.some(p=>contactIds.has(p.id)&&p.phone===cc+ph))note('Already in your contacts.');
  else note('That number is not on Wave yet.');
}

/* ---------- messages ---------- */
function chatPreview(d){
  if(!d)return '';
  if(String(d.body||'').startsWith('WAVE_AUDIO_V1:'))return '🎤 Voice note';
  return d.body||'';
}
function keyOf(d){return d.sender===me.id?d.recipient:d.sender;}
function render(){
  m.innerHTML='';
  (store[cur]||[]).forEach(addMsg);
  m.scrollTop=m.scrollHeight;
  $('convName').textContent=nameOf(cur);
  $('title').textContent=online.has(cur)?'online':'offline';
}

async function loadMessages(){
  const r=await sb.from('chat_messages').select('*').order('created_at',{ascending:false}).limit(500);
  if(r.error){
    $('emptyChats').textContent='Could not load chats: '+r.error.message;
    return;
  }
  const rows=(r.data||[]).reverse();
  $('emptyChats').textContent='No chats yet. Open the Contacts tab to add people and start chatting. (Loaded '+rows.length+' messages)';
  rows.forEach(d=>{
    if(!d.recipient||seen.has(d.id))return;
    seen.add(d.id);
    const k=keyOf(d);
    (store[k]=store[k]||[]).push(d);
  });
}

async function onNewMsg(d) {
  if (!d || !d.recipient || seen.has(d.id)) return;

  seen.add(d.id);

  const k = keyOf(d);

  if (!pById(k)) {
    await loadProfiles();
  }

  (store[k] = store[k] || []).push(d);

  if (screen === 'conv' && cur === k) {
    markRead(k);
    addMsg(d);
    m.scrollTop = m.scrollHeight;
  } else {
    refresh();
  }

  updateBadge();
}

function subscribe(){
  sb.channel('msgs').on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_messages'},pl=>onNewMsg(pl.new)).subscribe();
  chan=sb.channel('online',{config:{presence:{key:me.id}}});
  chan.on('presence',{event:'sync'},()=>{online=new Set(Object.keys(chan.presenceState()));refresh();});
  chan.subscribe(async s=>{if(s==='SUBSCRIBED')await chan.track({name:me.name});});
}
async function sendMsg(){
  const body=t.value.trim();if(!body||!me||!cur)return;
  t.value='';
  const row={sender:me.id,sender_name:me.name,body:body,recipient:cur};
  const r=await sb.from('chat_messages').insert(row).select().single();
  if(r.error){t.value=body;$('title').textContent='Could not send: '+r.error.message;return;}
  const d=r.data;
  if(!seen.has(d.id)){seen.add(d.id);const k=keyOf(d);(store[k]=store[k]||[]).push(d);markRead(k);render();}
}
t.onkeydown=e=>{if(e.key==='Enter')sendMsg();};

/* ---------- app startup ---------- */
async function startApp(user){
  if(started)return;started=true;
  $('auth').style.display='none';$('app').style.display='flex';
  const r=await sb.from('chat_profiles').select('id,name,phone').eq('id',user.id).single();
  me=r.data||{id:user.id,name:(user.user_metadata&&user.user_metadata.name)||'Me',phone:''};
  readsKey='reads_'+me.id;
  userCC=(user.user_metadata&&user.user_metadata.cc)||localStorage.getItem('cc')||'';
  $('nCc').value=userCC?'+'+userCC:'';
  await loadContacts();
await loadProfiles();
await loadMessages();
  const raw=localStorage.getItem(readsKey);
  try{reads=JSON.parse(raw||'{}');}catch(e){reads={};}
  if(!raw)Object.keys(store).forEach(markRead);
  try{history.replaceState(null,'');}catch(e){}
  showTab('chats');subscribe();listenCalls();
  await loadMyProfileSettings();
  await loadStories();
}

/* ---------- audio and video calls ---------- */
const ICE={iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}]};
let pc=null,localStream=null,peer=null,callVideo=false,inCall=false,connected=false;
let pendingOffer=null,pendingIce=[],ringTimer=null,callTimer=null,startTs=0,muted=false,camOff=false;
const peerChans={};

function getPeerChan(id){
  if(peerChans[id])return peerChans[id];
  peerChans[id]=new Promise(res=>{
    const c=sb.channel('user-'+id);
    c.subscribe(s=>{
      if(s==='SUBSCRIBED')res(c);
      if(s==='CHANNEL_ERROR'||s==='TIMED_OUT'){delete peerChans[id];res(null);}
    });
  });
  return peerChans[id];
}
async function sig(to,payload){
  const c=await getPeerChan(to);
  if(!c)return;
  c.send({type:'broadcast',event:'sig',payload:Object.assign({from:me.id,name:me.name},payload)});
}
function listenCalls(){
  sb.channel('user-'+me.id).on('broadcast',{event:'sig'},e=>handleSig(e.payload)).subscribe();
}
function setStatus(s){$('cStatus').textContent=s;}
function showCall(status){
  $('cName').textContent=nameOf(peer);
  setStatus(status);
  $('remoteV').style.opacity=callVideo?'1':'0';
  $('call').style.display='flex';
}
async function getMedia(video){
  localStream=await navigator.mediaDevices.getUserMedia({audio:true,video:video?{facingMode:'user'}:false});
  $('localV').srcObject=localStream;
  $('localV').style.display=video?'block':'none';
  $('btnCam').style.display=video?'inline-block':'none';
  muted=false;camOff=false;
  $('btnMute').textContent='Mute';$('btnCam').textContent='Camera off';
}
function makePC(){
  pc=new RTCPeerConnection(ICE);
  localStream.getTracks().forEach(tk=>pc.addTrack(tk,localStream));
  pc.onicecandidate=e=>{if(e.candidate&&peer)sig(peer,{type:'ice',cand:e.candidate.toJSON()});};
  pc.ontrack=e=>{
    const v=$('remoteV');
    if(v.srcObject!==e.streams[0])v.srcObject=e.streams[0];
    v.play().catch(()=>{});
  };
  pc.onconnectionstatechange=()=>{
    if(!pc)return;
    if(pc.connectionState==='connected'){connected=true;clearTimeout(ringTimer);startTimer();}
    else if(pc.connectionState==='failed')endCall(true,'Call failed. The network may be blocking calls.');
    else if(pc.connectionState==='disconnected')setStatus('Reconnecting...');
  };
}
function drainIce(){
  if(!pc)return;
  pendingIce.forEach(c=>pc.addIceCandidate(c).catch(()=>{}));
  pendingIce=[];
}
function startTimer(){
  startTs=Date.now();clearInterval(callTimer);
  callTimer=setInterval(()=>{
    const s=Math.floor((Date.now()-startTs)/1000);
    setStatus(String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0'));
  },1000);
}
async function startCall(video){
  if(inCall||!me||!cur)return;
  if(!online.has(cur)){$('title').textContent=nameOf(cur)+' is offline. They must have the app open to get calls.';return;}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){$('title').textContent='Calls are not supported in this browser';return;}
  peer=cur;callVideo=video;inCall=true;connected=false;pendingIce=[];
  showCall('Calling...');
  try{await getMedia(video);}
  catch(e){endCall(false,'Could not use the microphone or camera. Allow permission and try again.');return;}
  makePC();
  const off=await pc.createOffer();
  await pc.setLocalDescription(off);
  sig(peer,{type:'offer',video:video,sdp:pc.localDescription});
  ringTimer=setTimeout(()=>{if(inCall&&!connected){sig(peer,{type:'end'});endCall(false,'No answer');}},45000);
}
async function handleSig(d){
  if(!d||!me)return;
  if(d.type==='offer'){
    if(inCall){sig(d.from,{type:'busy'});return;}
    inCall=true;peer=d.from;callVideo=!!d.video;pendingOffer=d.sdp;pendingIce=[];connected=false;
    $('inName').textContent=d.name||nameOf(d.from);
    $('inType').textContent=d.video?'Incoming video call':'Incoming audio call';
    $('incoming').style.display='flex';
    if(navigator.vibrate)navigator.vibrate([400,200,400,200,400]);
    ringTimer=setTimeout(()=>{if(inCall&&!connected&&pendingOffer){sig(peer,{type:'end'});endCall(false);}},45000);
    return;
  }
  if(d.from!==peer)return;
  if(d.type==='answer'&&pc){await pc.setRemoteDescription(d.sdp);drainIce();}
  else if(d.type==='ice'){
    if(pc&&pc.remoteDescription)pc.addIceCandidate(d.cand).catch(()=>{});
    else pendingIce.push(d.cand);
  }
  else if(d.type==='end')endCall(false,'Call ended');
  else if(d.type==='decline')endCall(false,'Call declined');
  else if(d.type==='busy')endCall(false,'User is busy on another call');
}
async function answerCall(){
  clearTimeout(ringTimer);
  $('incoming').style.display='none';
  if(navigator.vibrate)navigator.vibrate(0);
  showCall('Connecting...');
  try{await getMedia(callVideo);}
  catch(e){sig(peer,{type:'decline'});endCall(false,'Could not use the microphone or camera. Allow permission and try again.');return;}
  makePC();
  await pc.setRemoteDescription(pendingOffer);
  pendingOffer=null;
  drainIce();
  const ans=await pc.createAnswer();
  await pc.setLocalDescription(ans);
  sig(peer,{type:'answer',sdp:pc.localDescription});
}
function declineCall(){sig(peer,{type:'decline'});endCall(false);}
function endCall(notify,msg){
  if(notify&&peer)sig(peer,{type:'end'});
  clearTimeout(ringTimer);clearInterval(callTimer);
  if(pc){try{pc.close();}catch(e){}pc=null;}
  if(localStream){localStream.getTracks().forEach(tk=>tk.stop());localStream=null;}
  $('remoteV').srcObject=null;$('localV').srcObject=null;
  $('call').style.display='none';$('incoming').style.display='none';
  if(navigator.vibrate)navigator.vibrate(0);
  inCall=false;connected=false;peer=null;pendingOffer=null;pendingIce=[];
  if(msg)$('title').textContent=msg;
}
function toggleMute(){
  if(!localStream)return;
  muted=!muted;
  localStream.getAudioTracks().forEach(tk=>tk.enabled=!muted);
  $('btnMute').textContent=muted?'Unmute':'Mute';
}
function toggleCam(){
  if(!localStream)return;
  camOff=!camOff;
  localStream.getVideoTracks().forEach(tk=>tk.enabled=!camOff);
  $('btnCam').textContent=camOff?'Camera on':'Camera off';
}
window.addEventListener('beforeunload',()=>{if(inCall&&peer)sig(peer,{type:'end'});});

// ==========================================
// PART 3 — WAVE STORIES, PROFILE & PRIVACY
// ==========================================

let waveStories = [];
let waveCurrentStory = null;
let waveStoryFile = null;
let waveStoryPreviewUrl = null;
let waveStoryAudiencePeople = {
  status: [],
  photo: [],
  about: []
};
let waveProfilePhotoFile = null;

// Small HTML escaping helper for content displayed in Stories.
function waveEsc(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

let waveToastTimer = null;

function waveToast(message) {
  let notice = document.getElementById('waveToastNotice');

  if (!notice) {
    notice = document.createElement('div');
    notice.id = 'waveToastNotice';
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');

    notice.style.cssText = `
      position: fixed;
      left: 50%;
      bottom: 85px;
      transform: translateX(-50%);
      z-index: 99999;
      max-width: calc(100% - 32px);
      width: max-content;
      padding: 12px 18px;
      border-radius: 12px;
      background: #202c33;
      color: #ffffff;
      font-size: 14px;
      text-align: center;
      box-shadow: 0 4px 18px rgba(0,0,0,0.25);
      opacity: 0;
      transition: opacity 0.2s ease;
      pointer-events: none;
    `;

    document.body.appendChild(notice);
  }

  notice.textContent = String(message || '');

  notice.style.opacity = '1';

  clearTimeout(waveToastTimer);

  waveToastTimer = setTimeout(() => {
    notice.style.opacity = '0';
  }, 3000);
}

// ------------------------------------------
// PROFILE
// ------------------------------------------


async function loadMyProfileSettings() {
  if (!me) return;

  const { data, error } = await sb
    .from('wave_profile_settings')
    .select('*')
    .eq('user_id', me.id)
    .maybeSingle();

  if (error) {
    console.error('Profile settings:', error);
    return;
  }

  const profile = data || {};

  const aboutInput = $('profileAboutInput');
  if (aboutInput) aboutInput.value = profile.about || '';

  
const nameInput = $('profileNameInput');

if (nameInput) {
  const { data: authResult, error: authError } =
    await sb.auth.getUser();

  if (authError) {
    console.error('Loading account name:', authError);
  }

  const metadata = authResult?.user?.user_metadata || {};

  nameInput.value =
    metadata.display_name ||
    metadata.name ||
    me.name ||
    '';
}

  const preview = $('profilePhotoPreview');
  const initial = $('profileInitial');

  const avatarPath = profile.avatar_path;

  if (!avatarPath) {
    if (preview) {
      preview.hidden = true;
      preview.style.display = 'none';
      preview.removeAttribute('src');
    }
    if (initial) initial.style.display = 'block';
    return;
  }

  const { data: signed, error: signedError } = await sb.storage
    .from('wave-profile-pictures')
    .createSignedUrl(avatarPath, 3600);

  if (signedError) {
    console.error('Profile picture loading error:', signedError);
    if (preview) {
      preview.hidden = true;
      preview.style.display = 'none';
    }
    if (initial) initial.style.display = 'block';
    return;
  }

  if (signed?.signedUrl && preview) {
    preview.src = signed.signedUrl;
    preview.hidden = false;
    preview.style.display = 'block';

    if (initial) initial.style.display = 'none';
  }
}


function openProfile() {
  if (typeof show === 'function') show('profile');
  loadMyProfileSettings();
}

async function saveProfile() {
  if (!me) return waveToast('Please sign in first.');

  const name = ($('profileNameInput')?.value || '').trim();
  const about = ($('profileAboutInput')?.value || '').trim();

  if (!name) return waveToast('Enter your display name.');
  if (about.length > 500) return waveToast('About must be 500 characters or fewer.');

  let avatarPath = null;

  const { data: oldSettings } = await sb
    .from('wave_profile_settings')
    .select('avatar_path')
    .eq('user_id', me.id)
    .maybeSingle();

  avatarPath = oldSettings?.avatar_path || null;

  if (waveProfilePhotoFile) {
    const file = waveProfilePhotoFile;
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
    const path = `${me.id}/${Date.now()}.${ext}`;

    const { error: uploadError } = await sb.storage
      .from('wave-profile-pictures')
      .upload(path, file, {
        upsert: false,
        contentType: file.type || 'image/jpeg'
      });

    if (uploadError) {
      console.error(uploadError);
      return waveToast('Could not upload your profile picture.');
    }

    avatarPath = path;
  }

  const { error: settingsError } = await sb
    .from('wave_profile_settings')
    .upsert({
      user_id: me.id,
      about,
      avatar_path: avatarPath,
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });

  if (settingsError) {
    console.error(settingsError);
    return waveToast('Could not save profile details.');
  }


// Update the signed-in account metadata.
const { error: authError } = await sb.auth.updateUser({
  data: { display_name: name, name }
});

// Also update the name contacts read from chat_profiles.
const {
  data: profileRow,
  error: profileError
} = await sb
  .from('chat_profiles')
  .update({ name: name })
  .eq('id', me.id)
  .select('id')
  .maybeSingle();

if (!authError) {
  me.name = name;
  me.user_metadata = {
    ...(me.user_metadata || {}),
    display_name: name,
    name: name
  };
}

if (authError || profileError || !profileRow) {
  console.error('Profile name update:', {
    authError,
    profileError,
    profileRow
  });

  waveToast(
    'Profile saved, but the contact name update needs attention.'
  );
} else {
  waveToast('Profile and display name saved successfully.');
}


  waveProfilePhotoFile = null;
  await loadMyProfileSettings();

  if (typeof loadProfiles === 'function') await loadProfiles();
  if (typeof renderChats === 'function') renderChats();
}

// Preview a selected profile picture.
$('profilePhotoInput')?.addEventListener('change', event => {
  const file = event.target.files?.[0];
  if (!file) return;

  if (!file.type.startsWith('image/')) {
    waveToast('Choose an image file.');
    event.target.value = '';
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    waveToast('Profile pictures must be 5 MB or smaller.');
    event.target.value = '';
    return;
  }

  waveProfilePhotoFile = file;

  const preview = $('profilePhotoPreview');
  const initial = $('profileInitial');

  if (preview) {
    if (preview.dataset.objectUrl) {
      URL.revokeObjectURL(preview.dataset.objectUrl);
    }

    const url = URL.createObjectURL(file);
    preview.dataset.objectUrl = url;
    preview.src = url;
    preview.style.display = 'block';
  }

  if (initial) initial.style.display = 'none';
});

// ------------------------------------------
// PRIVACY SETTINGS
// ------------------------------------------

function openPrivacySettings() {
 if (typeof show === 'function') show('privacy');
  loadPrivacySettings();
}

function waveAudienceValue(value) {
  return ['everyone', 'nobody', 'selected'].includes(value)
    ? value
    : 'everyone';
}

function toggleAudiencePicker(type) {
  const map = {
    status: 'statusPeople',
    photo: 'photoPeople',
    about: 'aboutPeople'
  };

  const select = $(
    type === 'status' ? 'statusAudience' :
    type === 'photo' ? 'photoAudience' :
    'aboutAudience'
  );

  const container = $(map[type]);
  if (!select || !container) return;

  container.style.display =
    select.value === 'selected' ? 'block' : 'none';
}

function waveRenderAudiencePeople(type, selectedIds = []) {
  const container = $(
    type === 'status' ? 'statusPeople' :
    type === 'photo' ? 'photoPeople' :
    'aboutPeople'
  );

  if (!container) return;

  const ids = [...contactIds];

  if (!ids.length) {
    container.innerHTML = '<p class="muted">Add Wave contacts first.</p>';
    return;
  }

  container.innerHTML = ids.map(id => {
    const person = pById(id) || {};
    const label =
      person.display_name ||
      person.name ||
      person.phone ||
      'Wave contact';

    const checked = selectedIds.includes(id) ? 'checked' : '';

    return `
      <label class="privacy-person">
        <input type="checkbox"
          value="${waveEsc(id)}"
          ${checked}>
        <span>${waveEsc(label)}</span>
      </label>
    `;
  }).join('');
}

async function loadPrivacySettings() {
  if (!me) return;

  const { data, error } = await sb
    .from('wave_profile_settings')
    .select('*')
    .eq('user_id', me.id)
    .maybeSingle();

  if (error) {
    console.error(error);
    return waveToast('Could not load privacy settings.');
  }

  const settings = data || {};

  const status = $('statusAudience');
  const photo = $('photoAudience');
  const about = $('aboutAudience');

  if (status) status.value = waveAudienceValue(settings.status_audience);
  if (photo) photo.value = waveAudienceValue(settings.avatar_audience);
  if (about) about.value = waveAudienceValue(settings.about_audience);

  waveStoryAudiencePeople.status = settings.status_selected || [];
  waveStoryAudiencePeople.photo = settings.avatar_selected || [];
  waveStoryAudiencePeople.about = settings.about_selected || [];

  waveRenderAudiencePeople('status', waveStoryAudiencePeople.status);
  waveRenderAudiencePeople('photo', waveStoryAudiencePeople.photo);
  waveRenderAudiencePeople('about', waveStoryAudiencePeople.about);

  toggleAudiencePicker('status');
  toggleAudiencePicker('photo');
  toggleAudiencePicker('about');
}

function waveGetSelectedPeople(type) {
  const container = $(
    type === 'status' ? 'statusPeople' :
    type === 'photo' ? 'photoPeople' :
    'aboutPeople'
  );

  if (!container) return [];

  return Array.from(
    container.querySelectorAll('input[type="checkbox"]:checked')
  ).map(input => input.value);
}

async function savePrivacySettings() {
  if (!me) return waveToast('Please sign in first.');

  const status = waveAudienceValue($('statusAudience')?.value);
  const photo = waveAudienceValue($('photoAudience')?.value);
  const about = waveAudienceValue($('aboutAudience')?.value);

  const statusSelected = status === 'selected'
    ? waveGetSelectedPeople('status') : [];

  const photoSelected = photo === 'selected'
    ? waveGetSelectedPeople('photo') : [];

  const aboutSelected = about === 'selected'
    ? waveGetSelectedPeople('about') : [];

  if (
    (status === 'selected' && !statusSelected.length) ||
    (photo === 'selected' && !photoSelected.length) ||
    (about === 'selected' && !aboutSelected.length)
  ) {
    return waveToast('Choose at least one contact for each Select people setting.');
  }

  const { error } = await sb
    .from('wave_profile_settings')
    .upsert({
      user_id: me.id,
      status_audience: status,
      status_selected: statusSelected,
      avatar_audience: photo,
      avatar_selected: photoSelected,
      about_audience: about,
      about_selected: aboutSelected,
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });

  if (error) {
    console.error(error);
    return waveToast('Could not save privacy settings.');
  }

  waveToast('Privacy settings saved.');
}

// ------------------------------------------
// STORIES — COMPOSER
// ------------------------------------------

function openStoryComposer(type) {
  if (!['photo', 'video', 'text'].includes(type)) return;

  waveStoryFile = null;

  if (waveStoryPreviewUrl) {
    URL.revokeObjectURL(waveStoryPreviewUrl);
    waveStoryPreviewUrl = null;
  }

  const textWrap = $('storyTextWrap');
  const mediaWrap = $('storyMediaWrap');
  const mediaInput = $('storyMedia');
  const textInput = $('storyText');
  const captionInput = $('storyCaption');
  const preview = $('storyMediaPreview');

  if (textWrap) textWrap.style.display = type === 'text' ? 'block' : 'none';
  if (mediaWrap) mediaWrap.style.display = type === 'text' ? 'none' : 'block';

  if (mediaInput) {
    mediaInput.value = '';
    mediaInput.accept = type === 'photo' ? 'image/*' : 'video/*';
    mediaInput.dataset.storyType = type;
  }

  if (textInput) textInput.value = '';
  if (captionInput) captionInput.value = '';
  if (preview) preview.innerHTML = '';

  const publish = $('publishStoryBtn');
  if (publish) publish.disabled = false;

  if (typeof show === 'function') show('storyComposer');
}

$('storyMedia')?.addEventListener('change', event => {
  const file = event.target.files?.[0];
  if (!file) return;

  const type = event.target.dataset.storyType;

  if (type === 'photo' && !file.type.startsWith('image/')) {
    waveToast('Choose an image.');
    event.target.value = '';
    return;
  }

  if (type === 'video' && !file.type.startsWith('video/')) {
    waveToast('Choose a video.');
    event.target.value = '';
    return;
  }

  if (file.size > 30 * 1024 * 1024) {
    waveToast('Story media must be 30 MB or smaller.');
    event.target.value = '';
    return;
  }

  waveStoryFile = file;

  if (waveStoryPreviewUrl) URL.revokeObjectURL(waveStoryPreviewUrl);
  waveStoryPreviewUrl = URL.createObjectURL(file);

  const preview = $('storyMediaPreview');
  if (!preview) return;

  preview.innerHTML = type === 'photo'
    ? `<img src="${waveStoryPreviewUrl}" alt="Story preview">`
    : `<video src="${waveStoryPreviewUrl}" controls playsinline></video>`;
});

async function publishStory() {
  if (!me) return waveToast('Please sign in first.');

  const input = $('storyMedia');
  const type = input?.dataset.storyType || 'text';
  const text = ($('storyText')?.value || '').trim();
  const caption = ($('storyCaption')?.value || '').trim();

  if (type === 'text' && !text) {
    return waveToast('Write something for your story.');
  }

  if (type !== 'text' && !waveStoryFile) {
    return waveToast('Choose a photo or video first.');
  }

  const button = $('publishStoryBtn');
  if (button) button.disabled = true;

  let mediaPath = null;

  try {
    if (type !== 'text') {
      const file = waveStoryFile;
      const ext = (file.name.split('.').pop() || (type === 'photo' ? 'jpg' : 'mp4'))
        .toLowerCase();

      mediaPath = `${me.id}/${Date.now()}.${ext}`;

      const { error: uploadError } = await sb.storage
        .from('wave-stories')
        .upload(mediaPath, file, {
          upsert: false,
          contentType: file.type
        });

      if (uploadError) throw uploadError;
    }

    const { error } = await sb
      .from('wave_stories')
      .insert({
        user_id: me.id,
        story_type: type,
        text_content: type === 'text' ? text : caption,
        background: 'green',
        media_path: mediaPath,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      });

    if (error) throw error;

    waveStoryFile = null;

    if (waveStoryPreviewUrl) {
      URL.revokeObjectURL(waveStoryPreviewUrl);
      waveStoryPreviewUrl = null;
    }

    waveToast('Your story has been shared.');
    if (typeof show === 'function') show('stories');
    await loadStories();

  } catch (error) {
  console.error('Publish story:', error);

  waveToast(
    'Story error: ' +
    (error?.message || String(error))
  );
}
  finally {
    if (button) button.disabled = false;
  }
}


// ------------------------------------------
// CLOSE STORY COMPOSER
// ------------------------------------------

function closeStoryComposer() {
  waveStoryFile = null;

  if (waveStoryPreviewUrl) {
    URL.revokeObjectURL(waveStoryPreviewUrl);
    waveStoryPreviewUrl = null;
  }

  const mediaInput = $('storyMedia');
  const textInput = $('storyText');
  const captionInput = $('storyCaption');
  const preview = $('storyMediaPreview');

  if (mediaInput) mediaInput.value = '';
  if (textInput) textInput.value = '';
  if (captionInput) captionInput.value = '';
  if (preview) preview.innerHTML = '';

  if (typeof show === 'function') {
    show('stories');
  }
}

// ------------------------------------------
// CHECK PHONE CONTACTS FOR WAVE USERS
// ------------------------------------------

async function refreshPhoneContacts() {
  const cc = digits($('nCc').value);
  const list = $('phoneContactList');

  if (!list) return;

  if (!cc) {
    note('Enter your country code first, for example +256.');
    $('nCc').focus();
    return;
  }

  if (!navigator.contacts ||
      typeof navigator.contacts.select !== 'function') {
    note('Your browser does not support contact selection.');
    return;
  }

  let picked;

  try {
    picked = await navigator.contacts.select(
      ['name', 'tel'],
      { multiple: true }
    );
  } catch (error) {
    console.error('Contact selection error:', error);
    note('Could not open your phone contacts.');
    return;
  }

  if (!picked || picked.length === 0) {
    note('No contacts selected.');
    return;
  }

  const entries = [];

  picked.forEach(contact => {
    const name = Array.isArray(contact.name)
      ? contact.name[0]
      : 'Phone contact';

    (contact.tel || []).forEach(number => {
      candidates(number, cc).forEach(phone => {
        entries.push({
          name: name || 'Phone contact',
          phone: phone
        });
      });
    });
  });

  const phones = [...new Set(entries.map(x => x.phone))];

  if (!phones.length) {
    note('No valid phone numbers were found.');
    return;
  }

  note('Checking ' + phones.length + ' phone numbers...');
  list.innerHTML = '<p>Checking contacts...</p>';

  const members = new Map();

  for (let i = 0; i < phones.length; i += 300) {
    const result = await sb.rpc('chat_find_members', {
      phones: phones.slice(i, i + 300)
    });

    if (result.error) {
      console.error(result.error);
      list.innerHTML = '';
      note('Could not check contacts: ' + result.error.message);
      return;
    }

    (result.data || []).forEach(person => {
      if (person.phone) {
        members.set(digits(person.phone), person);
      }
    });
  }

  list.innerHTML = '';

  entries.forEach(entry => {
    const person = members.get(digits(entry.phone));
    const row = el('div', 'item');
    const mid = el('div', 'mid');

    mid.append(
      el('div', 'nm', entry.name),
      el('div', 'pv', '+' + entry.phone)
    );

    if (person) {
      mid.append(el('div', 'pv', 'Already on Wave'));

      const addButton = el('button', 'rm', 'Add');
      addButton.onclick = async () => {
        const result = await addByPhones([entry.phone]);

        if (result >= 0) {
          note('Wave contact added.');
        }
      };

      row.append(el('div', 'av', initial(entry.name)), mid, addButton);
    } else {
      mid.append(el('div', 'pv', 'Not registered on Wave'));

      const inviteButton = el('button', 'rm', 'Invite');
      inviteButton.onclick = () => {
        const message = 'Hello! Join me on Wave so we can chat.';
        const smsUrl =
          'sms:+' + entry.phone +
          '?body=' + encodeURIComponent(message);

        window.location.href = smsUrl;
      };

      row.append(el('div', 'av', initial(entry.name)), mid, inviteButton);
    }

    list.appendChild(row);
  });

  note(
    'Checked ' + entries.length +
    ' phone contact number(s).'
  );
}

// ------------------------------------------
// STORIES — FEED AND VIEWER
// ------------------------------------------

async function loadStories() {
  if (!me) return;

  const { data, error } = await sb
    .from('wave_stories')
    .select('*')
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Load stories:', error);
    return;
  }

  waveStories = data || [];

  const mine = waveStories.filter(story => story.user_id === me.id);
  const others = waveStories.filter(story => story.user_id !== me.id);

  const summary = $('myStorySummary');
  if (summary) {
    summary.textContent = mine.length
      ? `${mine.length} active ${mine.length === 1 ? 'story' : 'stories'}`
      : 'Share a photo, video or text update';
  }

  const list = $('storyList');
  const empty = $('emptyStories');

  if (list) {
    list.innerHTML = others.map(story => {
      const person = pById(story.user_id) || {};
      const label =
        person.display_name ||
        person.name ||
        person.phone ||
        'Wave contact';

      return `
        <button class="story-item" type="button"
          data-story-id="${waveEsc(story.id)}">
          <span class="story-avatar">
            ${waveEsc(initial(label))}
          </span>
          <span class="story-item-name">${waveEsc(label)}</span>
          <span class="story-item-time">
            ${new Date(story.created_at).toLocaleTimeString([], {
              hour: '2-digit', minute: '2-digit'
            })}
          </span>
        </button>
      `;
    }).join('');

    list.querySelectorAll('[data-story-id]').forEach(button => {
      button.addEventListener('click', () => {
        const story = waveStories.find(
          item => item.id === button.dataset.storyId
        );
        if (story) openStory(story);
      });
    });
  }

  if (empty) empty.style.display = others.length ? 'none' : 'block';

  const myPanel = $('myStoryPanel');
  if (myPanel) myPanel.style.display = 'block';

  if (mine.length) {
    const latest = mine[0];
    const mineButton = $('myStoryPanel');

    if (mineButton) {
      mineButton.onclick = () => openStory(latest);
    }
  }
}

async function waveStoryMediaUrl(story) {
  if (!story.media_path) return null;

  const { data, error } = await sb.storage
    .from('wave-stories')
    .createSignedUrl(story.media_path, 3600);

  if (error) {
    console.error(error);
    return null;
  }

  return data?.signedUrl || null;
}

async function openStory(story) {
  if (!story) return;

  waveCurrentStory = story;

  const viewer = $('storyViewer');
  const content = $('storyViewerContent');
  const owner = $('storyViewerOwner');
  const replyPanel = $('storyReplyPanel');
  const viewersPanel = $('storyViewersPanel');

  if (!viewer || !content) return;

  if (replyPanel) replyPanel.style.display = 'none';
  if (viewersPanel) viewersPanel.style.display = 'none';

  const person = pById(story.user_id) || {};
  const label =
    person.display_name ||
    person.name ||
    person.phone ||
    'Wave contact';

  if (owner) owner.textContent = label;

  content.innerHTML = '<p>Loading story…</p>';
  viewer.style.display = 'flex';

  if (story.user_id !== me.id) {
    await sb.from('wave_story_views').upsert({
      story_id: story.id,
      viewer_id: me.id,
      viewed_at: new Date().toISOString()
    }, { onConflict: 'story_id,viewer_id' });
  }

  if (story.story_type === 'text') {
    content.innerHTML = `
      <div class="story-text-content">
        ${waveEsc(story.text_content).replace(/\n/g, '<br>')}
      </div>
    `;
  } else {
    const url = await waveStoryMediaUrl(story);

    if (!url) {
      content.innerHTML = '<p>Could not load this story.</p>';
    } else if (story.story_type === 'photo') {
      content.innerHTML = `<img src="${url}" alt="Story">`;
    } else {
      content.innerHTML = `
        <video src="${url}" controls autoplay playsinline></video>
      `;
    }

    if (story.text_content) {
      content.innerHTML += `
        <p class="story-caption">${waveEsc(story.text_content)}</p>
      `;
    }
  }

  const replyButton = $('storyReplyButton');
  const viewersButton = $('storyViewersButton');

  if (replyButton) {
    replyButton.style.display = story.user_id === me.id ? 'none' : '';
  }

  if (viewersButton) {
    viewersButton.style.display = story.user_id === me.id ? '' : 'none';
  }
}

function closeStoryViewer() {
  const viewer = $('storyViewer');
  if (viewer) viewer.style.display = 'none';

  const content = $('storyViewerContent');
  if (content) {
    const video = content.querySelector('video');
    if (video) video.pause();
    content.innerHTML = '';
  }

  waveCurrentStory = null;
}

function replyToStory() {
  if (!waveCurrentStory || waveCurrentStory.user_id === me.id) return;

  const panel = $('storyReplyPanel');
  if (panel) panel.style.display = 'block';

  $('storyReplyText')?.focus();
}


async function sendStoryReply() {
  if (!me || !waveCurrentStory) return;

  const story = waveCurrentStory;

  if (story.user_id === me.id) {
    return waveToast('You cannot reply to your own story.');
  }

  const input = $('storyReplyText');
  const body = (input?.value || '').trim();

  if (!body) return waveToast('Write a reply first.');
  if (body.length > 2000) {
    return waveToast('Reply is too long.');
  }

  const chatMessagePromise = sb
    .from('chat_messages')
    .insert({
      sender: me.id,
      sender_name: me.name,
      body: body,
      recipient: story.user_id
    })
    .select()
    .single();

  const storyReplyPromise = sb
    .from('wave_story_replies')
    .insert({
      story_id: story.id,
      sender_id: me.id,
      owner_id: story.user_id,
      body: body
    });

  const [chatResult, storyResult] = await Promise.all([
    chatMessagePromise,
    storyReplyPromise
  ]);

  if (chatResult.error) {
    console.error('Chat message error:', chatResult.error);
  }

  if (storyResult.error) {
    console.error('Story reply error:', storyResult.error);
  }

  if (chatResult.data) {
    await onNewMsg(chatResult.data);
  }

  if (chatResult.error || storyResult.error) {
    if (chatResult.data) {
      if (input) input.value = '';
      const panel = $('storyReplyPanel');
      if (panel) panel.style.display = 'none';

      return waveToast(
        'Your chat message was sent, but the story reply record could not be saved. Do not resend it.'
      );
    }

    return waveToast(
      'Could not send your reply. Please try again.'
    );
  }

  if (input) input.value = '';

  const panel = $('storyReplyPanel');
  if (panel) panel.style.display = 'none';

  waveToast('Story reply sent to chat.');
}

async function showStoryViewers() {
  if (!waveCurrentStory || !waveCurrentStory.id) {
    waveToast('No story is selected.');
    return;
  }

  const panel = $('storyViewersPanel');
  if (!panel) return;

  panel.style.display = 'block';
  panel.innerHTML = '<p>Loading viewers…</p>';

  const { data, error } = await sb
    .from('wave_story_views')
    .select('viewer_id, viewed_at')
    .eq('story_id', waveCurrentStory.id)
    .order('viewed_at', { ascending: false });

  if (error) {
    console.error('Story viewers error:', error);
    panel.innerHTML = '<p>Could not load viewers.</p>';
    return;
  }

  if (!data || data.length === 0) {
    panel.innerHTML = '<h3>Viewed by</h3><p>No views yet.</p>';
    return;
  }

  panel.innerHTML = `
    <h3>Viewed by</h3>
    ${data.map(view => {
      const person = pById(view.viewer_id) || {};
      const label =
        person.name ||
        person.display_name ||
        person.phone ||
        'Wave member';

      return `
        <div class="story-viewer-person">
          ${waveEsc(label)}
        </div>
      `;
    }).join('')}
  `;
}
     
/* =========================================================
   WAVE APP.JS — PART 4 OF 5
   GROUPS, GROUP MEMBERS, GROUP INVITATIONS, GROUP MESSAGES
   Paste directly after Part 3.
========================================================= */
        
let waveGroups = [];
let waveCurrentGroup = null;
let waveGroupMembers = [];
let waveGroupSelected = new Set();
let waveGroupPendingPhones = [];
let waveGroupChannel = null;

function waveGroupToast(message) {
  if (typeof waveToast === 'function') waveToast(message);
  else if (typeof note === 'function') note(message);
  else alert(message);
}

function waveCleanPhone(value) {
  return String(value || '').replace(/\D/g, '');
}

function waveGroupFileName(file) {
  const ext = (file.name.split('.').pop() || 'jpg')
    .toLowerCase().replace(/[^a-z0-9]/g, '');
  return Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.' + ext;
}

/* ---------- GROUP CONTACT PICKER ---------- */

function filterGroupContacts() {
  const q = ($('groupMemberSearch').value || '').trim().toLowerCase();
  const list = profiles.filter(p =>
    contactIds.has(p.id) &&
    (p.name || '').toLowerCase().includes(q)
  );

  const box = $('groupMemberChoices');
  box.innerHTML = '';

  if (!list.length) {
    box.textContent = 'No matching Wave contacts found.';
    return;
  }

  list.forEach(p => {
    const label = el('label', 'choice-item');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = waveGroupSelected.has(p.id);
    check.onchange = () => {
      if (check.checked) waveGroupSelected.add(p.id);
      else waveGroupSelected.delete(p.id);
    };

    label.append(check, el('span', '', p.name + (p.phone ? '  +' + p.phone : '')));
    box.appendChild(label);
  });
}

function addGroupPhone() {
  const raw = $('groupPhoneInput').value.trim();
  const phone = waveCleanPhone(raw);

  if (phone.length < 7 || phone.length > 15) {
    waveGroupToast('Enter a valid phone number, including its country code.');
    return;
  }

  if (me && phone === waveCleanPhone(me.phone)) {
    waveGroupToast('That is your own number.');
    return;
  }

  if (waveGroupPendingPhones.includes(phone)) {
    waveGroupToast('That number is already on the invitation list.');
    return;
  }

  waveGroupPendingPhones.push(phone);
  $('groupPhoneInput').value = '';
  renderGroupPendingNumbers();
}

function renderGroupPendingNumbers() {
  const box = $('groupPendingNumbers');
  if (!box) return;

  box.innerHTML = '';
  waveGroupPendingPhones.forEach(phone => {
    const row = el('div', 'pending-number');
    row.append(el('span', '', '+' + phone));

    const remove = el('button', 'secondary', 'Remove');
    remove.type = 'button';
    remove.onclick = () => {
      waveGroupPendingPhones = waveGroupPendingPhones.filter(x => x !== phone);
      renderGroupPendingNumbers();
    };

    row.appendChild(remove);
    box.appendChild(row);
  });
}

/* ---------- GROUP SCREENS ---------- */

function openCreateGroup() {
  waveGroupSelected = new Set();
  waveGroupPendingPhones = [];

  $('groupNameInput').value = '';
  $('groupPhotoInput').value = '';
  $('groupMemberSearch').value = '';
  $('groupPhoneInput').value = '';

  renderGroupPendingNumbers();
  filterGroupContacts();

  pushScreen();
  show('createGroup');
}

async function loadGroups() {
  if (!me) return;

  const memberResult = await sb
    .from('wave_group_members')
    .select('group_id')
    .eq('user_id', me.id);

  if (memberResult.error) {
    waveGroupToast('Could not load groups: ' + memberResult.error.message);
    return;
  }

  const ids = [...new Set((memberResult.data || []).map(x => x.group_id))];

  if (!ids.length) {
    waveGroups = [];
    renderGroups();
    return;
  }

  const groupResult = await sb
    .from('wave_groups')
    .select('*')
    .in('id', ids)
    .order('updated_at', { ascending: false });

  if (groupResult.error) {
    waveGroupToast('Could not load groups: ' + groupResult.error.message);
    return;
  }

  waveGroups = groupResult.data || [];
  renderGroups();
}

function renderGroups() {
  const box = $('groupsList');
  if (!box) return;

  box.innerHTML = '';

  waveGroups.forEach(group => {
    const row = el('div', 'item');
    const mid = el('div', 'mid');

    mid.append(
      el('div', 'nm', group.name),
      el('div', 'pv', 'Open group conversation')
    );

    row.append(el('div', 'av', initial(group.name)), mid);
    row.onclick = () => openGroupConversation(group.id);
    box.appendChild(row);
  });

  $('emptyGroups').style.display = waveGroups.length ? 'none' : 'block';
}

async function createGroup() {
  const name = $('groupNameInput').value.trim();
  const photo = $('groupPhotoInput').files[0] || null;

  if (!name) {
    waveGroupToast('Enter a name for your group.');
    $('groupNameInput').focus();
    return;
  }

  const selectedIds = [...waveGroupSelected];
  const button = $('createGroupBtn');
  button.disabled = true;
  button.textContent = 'Creating...';

  try {
    const created = await sb
      .from('wave_groups')
      .insert({ name, created_by: me.id })
      .select()
      .single();

    if (created.error) throw created.error;

    const group = created.data;
    waveCurrentGroup = group;

    // Add the creator as group admin.
    const memberRows = [
      { group_id: group.id, user_id: me.id, role: 'admin' },
      ...selectedIds
        .filter(id => id !== me.id)
        .map(id => ({ group_id: group.id, user_id: id, role: 'member' }))
    ];

    const membersSaved = await sb
      .from('wave_group_members')
      .insert(memberRows);

    if (membersSaved.error) throw membersSaved.error;

    // Upload optional group picture after creator membership exists.
    if (photo) {
      if (!photo.type.startsWith('image/')) {
        throw new Error('The group picture must be an image.');
      }

      const path = 'groups/' + group.id + '/' + me.id + '/' + waveGroupFileName(photo);
      const upload = await sb.storage
        .from('wave-chat-media')
        .upload(path, photo, { upsert: false, contentType: photo.type });

      if (upload.error) throw upload.error;

      const savedPhoto = await sb
        .from('wave_groups')
        .update({ photo_path: path })
        .eq('id', group.id);

      if (savedPhoto.error) throw savedPhoto.error;
    }

    // Find registered accounts for the phone numbers entered.
    const pending = [];
    for (const phone of waveGroupPendingPhones) {
      const match = profiles.find(p => waveCleanPhone(p.phone) === phone);

      if (match && match.id !== me.id) {
        if (!selectedIds.includes(match.id)) {
          const add = await sb.from('wave_group_members').upsert(
            { group_id: group.id, user_id: match.id, role: 'member' },
            { onConflict: 'group_id,user_id', ignoreDuplicates: true }
          );
          if (add.error) throw add.error;
        }
      } else {
        pending.push(phone);
      }
    }

    // Save invitations for numbers that are not registered yet.
    for (const phone of pending) {
      const invitation = await sb
        .from('wave_group_invites')
        .insert({
          group_id: group.id,
          invited_phone: phone,
          invited_by: me.id,
          status: 'pending'
        })
        .select()
        .single();

      if (invitation.error) throw invitation.error;

      const smsText =
        'You have been invited to join the Wave group "' + name +
        '". Install or open Wave and register with this phone number to join.';

      const queued = await sb
        .from('wave_sms_queue')
        .insert({
          invite_id: invitation.data.id,
          phone: phone,
          message: smsText,
          status: 'pending'
        });

      if (queued.error) throw queued.error;
    }

    waveGroupPendingPhones = [];
    await loadGroups();
    waveGroupToast(
      pending.length
        ? 'Group created. ' + pending.length + ' invitation(s) have been queued for SMS delivery.'
        : 'Your group has been created.'
    );

    await openGroupConversation(group.id);
  } catch (error) {
    waveGroupToast('Could not create the group: ' + (error.message || error));
  } finally {
    button.disabled = false;
    button.textContent = 'Create group';
  }
}

/* ---------- GROUP CONVERSATIONS ---------- */

function subscribeGroupMessages(){
  if(waveGroupChannel){try{sb.removeChannel(waveGroupChannel);}catch(e){}waveGroupChannel=null;}
  if(!waveCurrentGroup)return;
  const gid=waveCurrentGroup.id;
  waveGroupChannel=sb.channel('group-'+gid)
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'wave_group_messages',filter:'group_id=eq.'+gid},pl=>{
      if(pl.new.sender_id===me.id)return;
      renderGroupMessage(pl.new);
      const box=$('groupMessages');
      if(box)box.scrollTop=box.scrollHeight;
    }).subscribe();
}

async function openGroupConversation(groupId) {
  const group = waveGroups.find(x => x.id === groupId) ||
    (waveCurrentGroup && waveCurrentGroup.id === groupId ? waveCurrentGroup : null);

  if (!group) {
    const result = await sb.from('wave_groups').select('*').eq('id', groupId).single();
    if (result.error) {
      waveGroupToast('Could not open this group: ' + result.error.message);
      return;
    }
    waveCurrentGroup = result.data;
  } else {
    waveCurrentGroup = group;
  }

  pushScreen();
  show('groupConv');
  $('groupConvName').textContent = waveCurrentGroup.name;

  await loadGroupMembers();
  await loadGroupMessages();
  subscribeGroupMessages();
}

async function loadGroupMembers() {
  if (!waveCurrentGroup) return;

  const result = await sb
    .from('wave_group_members')
    .select('user_id,role')
    .eq('group_id', waveCurrentGroup.id);

  if (result.error) {
    waveGroupToast('Could not load group members: ' + result.error.message);
    return;
  }

  waveGroupMembers = result.data || [];
  const names = waveGroupMembers.map(member => {
    const p = profiles.find(x => x.id === member.user_id);
    return p ? p.name : (member.user_id === me.id ? me.name : 'Wave member');
  });

  $('groupConvMembers').textContent =
    names.length + ' member' + (names.length === 1 ? '' : 's');
}

async function loadGroupMessages() {
  if (!waveCurrentGroup) return;

  const box = $('groupMessages');
  box.innerHTML = '';

  const result = await sb
    .from('wave_group_messages')
    .select('*')
    .eq('group_id', waveCurrentGroup.id)
    .order('created_at', { ascending: true })
    .limit(300);

  if (result.error) {
    waveGroupToast('Could not load group messages: ' + result.error.message);
    return;
  }

  (result.data || []).forEach(renderGroupMessage);
  box.scrollTop = box.scrollHeight;
}

function renderGroupMessage(message) {
  const box = $('groupMessages');
  if (!box || !waveCurrentGroup ||
      message.group_id !== waveCurrentGroup.id) return;

  const mine = message.sender_id === me.id;
  const bubble = el('div', 'b' + (mine ? ' me' : ''));
  const meta = el('small');

  meta.append(
    el('span', '', mine ? 'You' : (message.sender_name || 'Member')),
    el('span', 'tm', fmt(message.created_at))
  );

  bubble.appendChild(meta);

  if (message.body) {
    bubble.appendChild(el('div', '', message.body));
  }

  if (message.media_path) {
    sb.storage.from('wave-chat-media')
      .createSignedUrl(message.media_path, 3600)
      .then(result => {
        if (result.error || !result.data) return;

        const url = result.data.signedUrl;
        let media;

        if ((message.media_type || '').startsWith('video/')) {
          media = document.createElement('video');
          media.controls = true;
          media.playsInline = true;
        } else {
          media = document.createElement('img');
          media.alt = 'Shared image';
        }

        media.src = url;
        media.className = 'chat-media';
        bubble.appendChild(media);
        box.scrollTop = box.scrollHeight;
      });
  }

  box.appendChild(bubble);
  box.scrollTop = box.scrollHeight;
}



async function sendGroupMessage() {
  if (!waveCurrentGroup) return;

  const input = $('groupMessageInput');
  const body = input.value.trim();
  if (!body) return;

  input.value = '';

  const result = await sb
    .from('wave_group_messages')
    .insert({
      group_id: waveCurrentGroup.id,
      sender_id: me.id,
      sender_name: me.name,
      body: body
    })
    .select()
    .single();

  if (result.error) {
    input.value = body;
    waveGroupToast('Message was not sent: ' + result.error.message);
    return;
  }

  // Realtime normally displays this; render directly if it has not arrived.
  const exists = $('groupMessages').textContent.includes(body);
  if (!exists) renderGroupMessage(result.data);
}

/* ---------- GROUP INFORMATION AND ADDING MEMBERS ---------- */

async function openGroupInfo() {
  if (!waveCurrentGroup) return;

  pushScreen();
  show('groupInfo');
  await loadGroupMembers();

  const box = $('groupInfoContent');
  box.innerHTML = '';
  box.append(
    el('h3', '', waveCurrentGroup.name),
    el('p', 'muted', waveGroupMembers.length + ' group members')
  );

  waveGroupMembers.forEach(member => {
    const p = profiles.find(x => x.id === member.user_id);
    const name = p ? p.name : (member.user_id === me.id ? me.name : 'Wave member');
    box.appendChild(el('div', 'setrow', name + ' — ' + member.role));
  });

  const mine = waveGroupMembers.find(x => x.user_id === me.id);
  $('groupInfoView').querySelector('button[onclick="openAddGroupMembers()"]').style.display =
    mine && (mine.role === 'admin' || mine.role === 'owner') ? '' : 'none';
}

async function openAddGroupMembers() {
  if (!waveCurrentGroup) return;

  pushScreen();
  show('addGroupMembers');
  $('addGroupPhoneInput').value = '';

  const box = $('addGroupMemberChoices');
  box.innerHTML = '';

  const currentIds = new Set(waveGroupMembers.map(x => x.user_id));
  profiles.filter(p => contactIds.has(p.id) && !currentIds.has(p.id))
    .forEach(p => {
      const label = el('label', 'choice-item');
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.value = p.id;
      label.append(check, el('span', '', p.name));
      box.appendChild(label);
    });
}

async function addMembersToCurrentGroup() {
  if (!waveCurrentGroup) return;

  const ids = [...$('addGroupMemberChoices').querySelectorAll('input:checked')]
    .map(input => input.value);

  const phone = waveCleanPhone($('addGroupPhoneInput').value);
  if (!ids.length && !phone) {
    waveGroupToast('Select a Wave contact or enter a phone number.');
    return;
  }

  if (ids.length) {
    const rows = ids.map(id => ({
      group_id: waveCurrentGroup.id,
      user_id: id,
      role: 'member'
    }));

    const result = await sb.from('wave_group_members').upsert(rows, {
      onConflict: 'group_id,user_id',
      ignoreDuplicates: true
    });

    if (result.error) {
      waveGroupToast('Could not add members: ' + result.error.message);
      return;
    }
  }

  if (phone) {
    if (phone.length < 7 || phone.length > 15) {
      waveGroupToast('Enter a valid phone number with country code.');
      return;
    }

    const registered = profiles.find(p => waveCleanPhone(p.phone) === phone);

    if (registered) {
      const result = await sb.from('wave_group_members').upsert({
        group_id: waveCurrentGroup.id,
        user_id: registered.id,
        role: 'member'
      }, { onConflict: 'group_id,user_id', ignoreDuplicates: true });

      if (result.error) {
        waveGroupToast('Could not add that member: ' + result.error.message);
        return;
      }
    } else {
      const invitation = await sb.from('wave_group_invites').insert({
        group_id: waveCurrentGroup.id,
        invited_phone: phone,
        invited_by: me.id,
        status: 'pending'
      }).select().single();

      if (invitation.error) {
        waveGroupToast('Could not create invitation: ' + invitation.error.message);
        return;
      }

      const smsText = 'You have been invited to join the Wave group "' +
        waveCurrentGroup.name +
        '". Register on Wave with this phone number to join.';

      const queued = await sb.from('wave_sms_queue').insert({
        invite_id: invitation.data.id,
        phone: phone,
        message: smsText,
        status: 'pending'
      });

      if (queued.error) {
        waveGroupToast('Invitation saved, but SMS could not be queued: ' + queued.error.message);
        return;
      }
    }
  }

  await loadGroupMembers();
  waveGroupToast('Group membership updated. Any SMS invitation is queued for delivery.');
  back();
}

/* ---------- GROUP TAB ---------- */

function openGroupsTab() {
  lastTab = 'groups';
  $('tabChats').classList.remove('active');
  $('tabContacts').classList.remove('active');
  $('tabGroups').classList.add('active');
  $('tabStories').classList.remove('active');
  show('groups');
  loadGroups();
}

/* =========================================================
   WAVE APP.JS — PART 5 OF 5
   PRIVATE/GROUP MEDIA, EMOJI, STICKERS AND VOICE NOTES
   Paste directly after Part 4.
========================================================= */

/* ---------- SCREEN SUPPORT ---------- */

function show(s) {
  screen = s;

  const screens = [
    'chats', 'contacts', 'conv', 'settings',
    'groups', 'createGroup', 'groupConv',
    'groupInfo', 'addGroupMembers',
    'stories', 'storyComposer', 'profile', 'privacy'
  ];

  screens.forEach(x => {
    const view = $(x + 'View');
    if (view) view.classList.toggle('on', x === s);
  });

  $('app').classList.toggle(
    'full',
    ['conv', 'settings', 'groupConv', 'groupInfo',
     'addGroupMembers', 'createGroup', 'storyComposer',
     'profile', 'privacy'].includes(s)
  );

  if ($('menu')) $('menu').style.display = 'none';
}

function showTab(x) {
  lastTab = x;

  ['chats', 'contacts', 'groups', 'stories'].forEach(tab => {
    const button = $('tab' + tab.charAt(0).toUpperCase() + tab.slice(1));
    if (button) button.classList.toggle('active', tab === x);
  });

  show(x);

  if (x === 'chats') renderChats();
  else if (x === 'contacts') renderContacts();
  else if (x === 'groups') loadGroups();
  else if (x === 'stories' && typeof loadStories === 'function') loadStories();
}

/* ---------- EMOJI PICKER ---------- */

const waveEmojis = [
  '😀','😃','😄','😁','😆','🥹','😂','🤣',
  '😊','😍','🥰','😘','😎','🤗','🤔','😴',
  '😭','😢','😡','🙏','👏','👍','👎','❤️',
  '💕','💖','🔥','🎉','🎊','💯','✅','🤝',
  '👋','💪','🙌','🌹','🌻','☀️','🌙','⭐',
  '🍀','🍎','🍕','⚽','🏆','🚗','✈️','🎵'
];

const waveStickers = [
  '❤️ Love you',
  '😂 LOL',
  '🥰 Hugs',
  '👏 Well done',
  '🙏 Thank you',
  '🔥 Amazing',
  '🎉 Congratulations',
  '👍 Okay',
  '🤗 Sending hugs',
  '💯 Perfect'
];

function toggleEmojiPicker(type) {
  const group = type === 'group';
  const picker = $(group ? 'groupEmojiPicker' : 'emojiPicker');
  const other = $(group ? 'groupStickerPicker' : 'stickerPicker');

  if (other) other.hidden = true;
  picker.hidden = !picker.hidden;

  if (!picker.hidden) {
    picker.innerHTML = '';

    waveEmojis.forEach(emoji => {
      const button = el('button', 'emoji-choice', emoji);
      button.type = 'button';
      button.onclick = () => {
        const input = $(group ? 'groupMessageInput' : 't');
        input.value += emoji;
        input.focus();
      };
      picker.appendChild(button);
    });
  }
}

function toggleStickerPicker(type) {
  const group = type === 'group';
  const picker = $(group ? 'groupStickerPicker' : 'stickerPicker');
  const other = $(group ? 'groupEmojiPicker' : 'emojiPicker');

  if (other) other.hidden = true;
  picker.hidden = !picker.hidden;

  if (!picker.hidden) {
    picker.innerHTML = '';

    waveStickers.forEach(sticker => {
      const button = el('button', 'sticker-choice', sticker);
      button.type = 'button';

      button.onclick = async () => {
        if (group) {
          $('groupMessageInput').value = sticker;
          await sendGroupMessage();
        } else {
          $('t').value = sticker;
          await sendMsg();
        }

        picker.hidden = true;
      };

      picker.appendChild(button);
    });
  }
}

/* ---------- MEDIA ATTACHMENTS ---------- */

let wavePendingAttachment = null;
let wavePendingAttachmentType = null;
let waveAttachmentPreviewUrl = null;

function openAttachmentPicker(type) {
  wavePendingAttachmentType = type;
  const input = $(type === 'group' ? 'groupAttachmentInput' : 'attachmentInput');
  if (input) input.click();
}

function clearAttachmentPreview(type) {
  const group = type === 'group';
  const box = $(group ? 'groupAttachmentPreview' : 'attachmentPreview');
  const input = $(group ? 'groupAttachmentInput' : 'attachmentInput');

  if (waveAttachmentPreviewUrl) {
    URL.revokeObjectURL(waveAttachmentPreviewUrl);
    waveAttachmentPreviewUrl = null;
  }

  wavePendingAttachment = null;
  if (input) input.value = '';
  if (box) {
    box.innerHTML = '';
    box.hidden = true;
  }
}

function previewAttachment(event, type) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
    waveGroupToast('Choose an image or video file.');
    clearAttachmentPreview(type);
    return;
  }

  if (file.size > 50 * 1024 * 1024) {
    waveGroupToast('The file is too large. Choose a file under 50 MB.');
    clearAttachmentPreview(type);
    return;
  }

  clearAttachmentPreview(type);

  // Restore the selected file after clearing the previous preview.
  const input = $(type === 'group' ? 'groupAttachmentInput' : 'attachmentInput');
  if (input) {
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
  }

  wavePendingAttachment = file;
  wavePendingAttachmentType = type;

  const box = $(type === 'group' ? 'groupAttachmentPreview' : 'attachmentPreview');
  box.innerHTML = '';
  box.hidden = false;

  waveAttachmentPreviewUrl = URL.createObjectURL(file);

  let preview;
  if (file.type.startsWith('video/')) {
    preview = document.createElement('video');
    preview.controls = true;
    preview.playsInline = true;
  } else {
    preview = document.createElement('img');
    preview.alt = 'Attachment preview';
  }

  preview.src = waveAttachmentPreviewUrl;
  preview.className = 'attachment-thumb';

  const caption = document.createElement('input');
  caption.type = 'text';
  caption.maxLength = 300;
  caption.placeholder = 'Add a caption (optional)';
  caption.className = 'attachment-caption';

  const send = el('button', '', 'Send attachment');
  send.type = 'button';
  send.onclick = () => sendAttachment(type, caption.value.trim());

  const cancel = el('button', 'secondary', 'Cancel');
  cancel.type = 'button';
  cancel.onclick = () => clearAttachmentPreview(type);

  box.append(preview, caption, send, cancel);
}

async function sendAttachment(type, caption) {
  const file = wavePendingAttachment;

  if (!file || !me) return;

  const isGroup = type === 'group';

  if (isGroup && !waveCurrentGroup) {
    waveGroupToast('Open a group first.');
    return;
  }

  if (!isGroup && !cur) {
    waveGroupToast('Open a private chat first.');
    return;
  }

  const box = $(isGroup ? 'groupAttachmentPreview' : 'attachmentPreview');
  const sendButton = box.querySelector('button');

  if (sendButton) {
    sendButton.disabled = true;
    sendButton.textContent = 'Uploading...';
  }

  try {
    const fileName = waveGroupFileName(file);
    const path = isGroup
      ? 'groups/' + waveCurrentGroup.id + '/' + me.id + '/' + fileName
      : 'private/' + me.id + '/' + cur + '/' + fileName;

    const upload = await sb.storage
      .from('wave-chat-media')
      .upload(path, file, {
        upsert: false,
        contentType: file.type
      });

    if (upload.error) throw upload.error;

    if (isGroup) {
      const result = await sb
        .from('wave_group_messages')
        .insert({
          group_id: waveCurrentGroup.id,
          sender_id: me.id,
          sender_name: me.name,
          body: caption || '',
          media_path: path,
          media_type: file.type
        })
        .select()
        .single();

      if (result.error) throw result.error;

      renderGroupMessage(result.data);
    } else {
      const attachment = await sb
        .from('wave_chat_attachments')
        .insert({
          conversation_type: 'private',
          sender_id: me.id,
          peer_id: cur,
          storage_path: path,
          mime_type: file.type,
          file_size: file.size,
          caption: caption || ''
        });

      if (attachment.error) throw attachment.error;

      const body = 'WAVE_MEDIA_V1:' + JSON.stringify({
        path: path,
        type: file.type,
        caption: caption || ''
      });

      const message = await sb
        .from('chat_messages')
        .insert({
          sender: me.id,
          sender_name: me.name,
          body: body,
          recipient: cur
        })
        .select()
        .single();

      if (message.error) throw message.error;

      await onNewMsg(message.data);
    }

    clearAttachmentPreview(type);
    waveGroupToast('Attachment sent.');
  } catch (error) {
    waveGroupToast('Could not send attachment: ' + (error.message || error));
    if (sendButton) {
      sendButton.disabled = false;
      sendButton.textContent = 'Send attachment';
    }
  }
}

/* ---------- PRIVATE CHAT MEDIA DISPLAY ---------- */

function waveParseMarker(body, prefix) {
  if (typeof body !== 'string' || !body.startsWith(prefix)) return null;

  try {
    return JSON.parse(body.slice(prefix.length));
  } catch (e) {
    return null;
  }
}

function waveSignedMedia(path, bucket, type, caption) {
  const wrapper = el('div', 'wave-shared-media');

  sb.storage.from(bucket).createSignedUrl(path, 3600).then(result => {
    if (result.error || !result.data) {
      wrapper.textContent = 'Media is unavailable.';
      return;
    }

    const url = result.data.signedUrl;
    let media;

    if ((type || '').startsWith('video/')) {
      media = document.createElement('video');
      media.controls = true;
      media.playsInline = true;
    } else if ((type || '').startsWith('audio/')) {
      media = document.createElement('audio');
      media.controls = true;
    } else {
      media = document.createElement('img');
      media.alt = 'Shared image';
    }

    media.src = url;
    media.className = 'chat-media';
    wrapper.appendChild(media);

    if (caption) wrapper.appendChild(el('div', 'media-caption', caption));
  }).catch(() => {
    wrapper.textContent = 'Media could not be loaded.';
  });

  return wrapper;
}

/* Replace the message renderer so voice notes and attachments display. */
function addMsg(d) {
  const bubble = el('div', 'b' + (d.sender === me.id ? ' me' : ''));
  const meta = el('small');

  meta.append(
    el('span', '', d.sender === me.id ? 'You' : (d.sender_name || 'Member')),
    el('span', 'tm', fmt(d.created_at))
  );

  bubble.appendChild(meta);

  const voice = waveParseMarker(d.body, 'WAVE_AUDIO_V1:');
  const media = waveParseMarker(d.body, 'WAVE_MEDIA_V1:');

  if (voice && voice.path) {
    bubble.appendChild(makeVoiceAudio(d.body));
  } else if (media && media.path) {
    bubble.appendChild(waveSignedMedia(
      media.path,
      'wave-chat-media',
      media.type,
      media.caption
    ));
  } else {
    bubble.appendChild(el('div', '', d.body || ''));
  }

  m.appendChild(bubble);
}

/* ---------- VOICE NOTE RECORDING ---------- */

let waveRecorder = null;
let waveRecordingStream = null;
let waveAudioChunks = [];
let waveRecordedBlob = null;
let waveRecordingTimer = null;
let waveRecordingStarted = 0;
let wavePreviewUrl = null;
let waveRecordingActive = false;

function waveSetVoiceStatus(message) {
  const status = $('voiceStatus');
  if (status) status.textContent = message;
}

function waveChooseAudioType() {
  if (!window.MediaRecorder) return '';

  const types = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    'audio/mp4'
  ];

  return types.find(type => MediaRecorder.isTypeSupported(type)) || '';
}

async function startVoiceRecording() {
  if (!me || !cur) {
    waveSetVoiceStatus('Open a private chat before recording.');
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia ||
      !window.MediaRecorder) {
    waveSetVoiceStatus('Voice recording is not supported in this browser.');
    return;
  }

  if (waveRecordingActive) return;

  try {
    waveRecordingStream = await navigator.mediaDevices.getUserMedia({
      audio: true
    });

    const audioType = waveChooseAudioType();
    waveRecorder = audioType
      ? new MediaRecorder(waveRecordingStream, { mimeType: audioType })
      : new MediaRecorder(waveRecordingStream);

    waveAudioChunks = [];
    waveRecordedBlob = null;
    waveRecordingStarted = Date.now();
    waveRecordingActive = true;

    waveRecorder.ondataavailable = event => {
      if (event.data && event.data.size) waveAudioChunks.push(event.data);
    };

    waveRecorder.onstop = () => {
      waveRecordedBlob = new Blob(waveAudioChunks, {
        type: waveRecorder.mimeType || 'audio/webm'
      });

      if (wavePreviewUrl) URL.revokeObjectURL(wavePreviewUrl);
      wavePreviewUrl = URL.createObjectURL(waveRecordedBlob);

      $('voicePreviewAudio').src = wavePreviewUrl;
      $('voicePreview').style.display = 'flex';
      $('voiceSend').disabled = false;
      $('voiceCancel').disabled = false;

      waveSetVoiceStatus('Recording ready. Preview it, send it, or cancel.');
      waveStopRecordingTimer();
      waveStopMicrophone();
      waveRecordingActive = false;

      $('voiceRecord').style.display = '';
      $('voiceStop').style.display = 'none';
    };

    waveRecorder.onerror = () => {
      waveSetVoiceStatus('Recording failed. Please try again.');
      cancelVoiceRecording();
    };

    waveRecorder.start(250);

    $('voiceRecord').style.display = 'none';
    $('voiceStop').style.display = '';
    $('voiceStop').disabled = false;
    $('voicePreview').style.display = 'none';

    waveSetVoiceStatus('Recording... maximum length is 120 seconds.');
    waveRecordingTimer = setInterval(() => {
      const seconds = Math.floor((Date.now() - waveRecordingStarted) / 1000);
      waveSetVoiceStatus('Recording: ' + seconds + ' / 120 seconds');

      if (seconds >= 120) stopVoiceRecording();
    }, 500);

  } catch (error) {
    waveStopMicrophone();
    waveRecordingActive = false;
    waveSetVoiceStatus(
      'Microphone access failed. Allow microphone permission and try again.'
    );
  }
}

function waveStopRecordingTimer() {
  if (waveRecordingTimer) clearInterval(waveRecordingTimer);
  waveRecordingTimer = null;
}

function waveStopMicrophone() {
  if (waveRecordingStream) {
    waveRecordingStream.getTracks().forEach(track => track.stop());
  }
  waveRecordingStream = null;
}

function stopVoiceRecording() {
  if (!waveRecorder || waveRecorder.state !== 'recording') return;

  $('voiceStop').disabled = true;
  waveSetVoiceStatus('Finishing recording...');
  waveStopRecordingTimer();

  try {
    waveRecorder.stop();
  } catch (error) {
    waveSetVoiceStatus('Could not finish the recording.');
    cancelVoiceRecording();
  }
}

function cancelVoiceRecording() {
  waveStopRecordingTimer();

  if (waveRecorder && waveRecorder.state !== 'inactive') {
    try {
      waveRecorder.onstop = null;
      waveRecorder.stop();
    } catch (e) {}
  }

  waveRecorder = null;
  waveStopMicrophone();
  waveRecordingActive = false;
  waveAudioChunks = [];
  waveRecordedBlob = null;

  if (wavePreviewUrl) URL.revokeObjectURL(wavePreviewUrl);
  wavePreviewUrl = null;

  if ($('voicePreviewAudio')) {
    $('voicePreviewAudio').pause();
    $('voicePreviewAudio').removeAttribute('src');
    $('voicePreviewAudio').load();
  }

  $('voicePreview').style.display = 'none';
  $('voiceRecord').style.display = '';
  $('voiceStop').style.display = 'none';
  $('voiceStop').disabled = true;
  $('voiceSend').disabled = true;
  $('voiceCancel').disabled = true;

  waveSetVoiceStatus('Recording cancelled.');
}

async function sendVoiceNote() {
  if (!waveRecordedBlob || !me || !cur) return;

  $('voiceSend').disabled = true;
  $('voiceCancel').disabled = true;
  waveSetVoiceStatus('Uploading voice note...');

  try {
    const mime = waveRecordedBlob.type || 'audio/webm';
    const extension = mime.includes('ogg') ? 'ogg' :
      (mime.includes('mp4') || mime.includes('m4a') ? 'm4a' : 'webm');

    const path = me.id + '/' + cur + '/' +
      Date.now() + '_' + Math.random().toString(36).slice(2, 9) +
      '.' + extension;

    const upload = await sb.storage
      .from('wave-voice-notes')
      .upload(path, waveRecordedBlob, {
        upsert: false,
        contentType: mime
      });

    if (upload.error) throw upload.error;

    const body = 'WAVE_AUDIO_V1:' + JSON.stringify({
      path: path,
      type: mime
    });

    const result = await sb
      .from('chat_messages')
      .insert({
        sender: me.id,
        sender_name: me.name,
        body: body,
        recipient: cur
      })
      .select()
      .single();

    if (result.error) throw result.error;

    await onNewMsg(result.data);

    cancelVoiceRecording();
    waveSetVoiceStatus('Voice note sent.');
  } catch (error) {
    $('voiceSend').disabled = false;
    $('voiceCancel').disabled = false;
    waveSetVoiceStatus('Could not send voice note: ' + (error.message || error));
  }
}

/* ---------- VOICE NOTE PLAYBACK ---------- */

function makeVoiceAudio(body) {
  const data = waveParseMarker(body, 'WAVE_AUDIO_V1:');
  const wrapper = el('div', 'wave-voice-message');

  if (!data || !data.path) {
    wrapper.textContent = 'Voice note unavailable.';
    return wrapper;
  }

  const audio = document.createElement('audio');
  audio.controls = true;
  audio.preload = 'none';

  sb.storage.from('wave-voice-notes')
    .createSignedUrl(data.path, 3600)
    .then(result => {
      if (result.error || !result.data) {
        wrapper.textContent = 'Voice note could not be loaded.';
        return;
      }

      audio.src = result.data.signedUrl;
      wrapper.appendChild(audio);
    })
    .catch(() => {
      wrapper.textContent = 'Voice note could not be loaded.';
    });

  return wrapper;
}

/* ---------- CLEANUP ---------- */

window.addEventListener('beforeunload', () => {
  waveStopRecordingTimer();
  waveStopMicrophone();

  if (wavePreviewUrl) URL.revokeObjectURL(wavePreviewUrl);
  if (waveAttachmentPreviewUrl) URL.revokeObjectURL(waveAttachmentPreviewUrl);

  if (waveGroupChannel) {
    try { sb.removeChannel(waveGroupChannel); } catch (e) {}
  }
});

/* ---------- SERVICE WORKER ---------- */

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then(registration => {
        console.log('Wave service worker registered:', registration.scope);
      })
      .catch(error => {
        console.error('Wave service worker registration failed:', error);
      });
  });
}
mode('login');
sb.auth.getSession().then(r=>{if(r.data&&r.data.session)startApp(r.data.session.user);});