import {firebaseConfig} from './firebase-config.js';
const {h,modal,toast}=window.tripbook;
const host=document.querySelector('#account'),app=document.querySelector('#app');
let auth,store,api,ref,user,unsubscribe,revision=0,dirty=false,writing=false,conflict=false,ready=false,epoch=0,latest=null;
let cacheKey='tripbook.v2',message='尚未登入，行程保存在此瀏覽器',booting=false;
const configured=['apiKey','authDomain','projectId','appId'].every(k=>firebaseConfig[k]);
let accountDialog=null;
function accountNotice(){return /失敗|無法|衝突|過大|中斷/.test(message)?message:'';}
function accountContent(){
  const notice=accountNotice();
  return h('section',{class:'account-menu-content'},
    h('div',{class:'account-menu-heading'},h('h2',{},'帳號與同步'),h('button',{class:'account-close',type:'button','aria-label':'關閉帳號選單',onclick:()=>accountDialog?.close()},'×')),
    h('p',{class:'account-person'},user?(user.displayName||user.email||'Google 帳號'):'尚未登入'),
    notice?h('p',{class:'account-status',role:'alert'},notice):null,
    h('div',{class:'account-menu-actions'},
      h('button',{class:'btn w',type:'button',disabled:booting||writing,onclick:user?logout:login},user?'登出':'使用 Google 登入'),
      user&&!ready?h('button',{class:'btn g',type:'button',onclick:()=>changed(user)},'重試連線'):null,
      user&&ready?h('button',{class:'btn g',type:'button',onclick:()=>conflict?resolveConflict():flush()},conflict?'處理版本衝突':'立即同步'):null,
      user&&ready?h('button',{class:'btn w',type:'button',onclick:importGuest},'匯入本機行程'):null));
}
function openAccount(){
  if(accountDialog?.open)return;
  const dialog=modal(accountContent());accountDialog=dialog;
  dialog.classList.add('account-drawer');
  dialog.setAttribute('aria-label','帳號與同步');
  dialog.addEventListener('close',()=>{if(accountDialog===dialog)accountDialog=null;});
  dialog.addEventListener('click',event=>{
    const bounds=dialog.getBoundingClientRect();
    if(event.target===dialog&&(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom))dialog.close();
  });
}
function banner(){
  const notice=accountNotice();
  host.replaceChildren(h('button',{class:'account-trigger',type:'button','aria-label':notice?'帳號與同步，需要處理':'帳號與同步','aria-haspopup':'dialog',title:'帳號與同步',onclick:openAccount},h('span',{'aria-hidden':'true'},user?'☁️':'👤'),notice?h('span',{class:'account-alert','aria-hidden':'true'}):null));
  if(accountDialog?.open)accountDialog.replaceChildren(accountContent());
}
function storeLocal(data){localStorage.setItem(cacheKey,JSON.stringify({data,revision,dirty}));}
window.cloudSave=data=>{
  if(!user){localStorage.setItem('tripbook.v2',JSON.stringify(data));return;}
  if(!ready)throw Error('仍在讀取雲端行程，請稍候');
  dirty=true;storeLocal(data);message='已存於此瀏覽器，等待雲端同步';banner();flush();
};
function applyRemote(snapshot){
  if(!ready||writing)return;
  const remote=snapshot.exists()?snapshot.data():null;
  const remoteRevision=remote?.revision||0;
  if(remoteRevision<=revision)return;
  if(dirty||document.querySelector('dialog')){conflict=true;message='其他瀏覽器已修改行程，請處理版本衝突';banner();return;}
  try{const data=remote?JSON.parse(remote.payload):{v:2,trips:[]};window.tripbook.set(data);revision=remoteRevision;storeLocal(data);message='已同步最新行程';banner();}catch{message='雲端資料格式錯誤，未取代本機資料';banner();}
}
async function flush(){
  if(!ready||!user||writing||conflict)return;
  if(!dirty){const checkEpoch=epoch;try{const snapshot=await api.getDocFromServer(ref);if(epoch!==checkEpoch)return;applyRemote(snapshot);if(!conflict)message='已與雲端同步';}catch{message='目前無法連線雲端，請稍後重試';}banner();return;}
  const currentEpoch=epoch,currentRef=ref;
  const payload=JSON.stringify(window.tripbook.get()),base=revision;
  if(new TextEncoder().encode(payload).length>800000){message='行程資料過大，請先匯出備份並減少內容';banner();return;}
  writing=true;message='正在同步雲端，本機已有備份…';banner();
  try{
    await api.runTransaction(store,async tx=>{
      const snapshot=await tx.get(currentRef),remote=snapshot.exists()?snapshot.data():null;
      if((remote?.revision||0)!==base)throw Error('version-conflict');
      tx.set(currentRef,{payload,revision:base+1,updatedAt:api.serverTimestamp()});
    });
    if(epoch!==currentEpoch)return;
    revision=base+1;dirty=JSON.stringify(window.tripbook.get())!==payload;storeLocal(window.tripbook.get());message=dirty?'繼續同步變更…':'已與雲端同步';
  }catch(e){
    if(epoch!==currentEpoch)return;
    conflict=e.message==='version-conflict';message=conflict?'其他瀏覽器已修改行程，請處理版本衝突':'同步失敗，本機已保留；請檢查網路或 Firebase 設定後重試';
  }finally{if(epoch===currentEpoch){writing=false;banner();if(latest)applyRemote(latest);}}
  if(dirty&&!conflict&&message==='繼續同步變更…')flush();
}
async function resolveConflict(){
  if(!user||writing)return;
  const currentEpoch=epoch;
  try{
    const snapshot=await api.getDocFromServer(ref);if(epoch!==currentEpoch)return;
    const remote=snapshot.exists()?JSON.parse(snapshot.data().payload):{v:2,trips:[]};
    const local=window.tripbook.get(),remoteRevision=snapshot.exists()?snapshot.data().revision:0;
    const use=keep=>{
      if(epoch!==currentEpoch)return;
      // 保留兩份時每個本機旅程都使用新 ID，避免同名行程互相覆寫。
      const data=keep?{v:2,trips:[...remote.trips,...local.trips.map(t=>({...t,id:crypto.randomUUID(),name:t.name+'（本機版本）'}))]}:remote;
      window.tripbook.set(data);revision=remoteRevision;conflict=false;dirty=keep;storeLocal(data);dialog.close();message=keep?'正在合併兩份行程':'已使用雲端版本，本機舊版本保留在衝突備份';banner();if(keep)flush();
    };
    localStorage.setItem(cacheKey+'.conflict-backup',JSON.stringify(local));
    const dialog=modal(h('section',{},h('h2',{},'兩個瀏覽器都有修改'),h('p',{},'選擇保留兩份會把本機旅程另外複製，讓你逐一整理。選擇雲端版本會取代目前畫面；本機舊版本仍會另存備份。'),h('button',{class:'btn g',type:'button',onclick:()=>use(true)},'保留兩份'),h('button',{class:'btn b',type:'button',onclick:()=>use(false)},'使用雲端版本'),h('button',{class:'btn w',type:'button',onclick:()=>dialog.close()},'稍後處理')));
  }catch{message='無法讀取雲端版本，請稍後重試';banner();}
}
function importGuest(){
  let guest;try{guest=JSON.parse(localStorage.getItem('tripbook.v2'));}catch{}
  if(!guest?.trips?.length)return toast('沒有可匯入的未登入行程',true);
  const dialog=modal(h('section',{},h('h2',{},'匯入未登入時的行程'),h('p',{},'將複製 '+guest.trips.length+' 趟旅程到目前的 Google 帳號，原本的本機資料仍會保留。'),h('button',{class:'btn g',type:'button',onclick:()=>{const data=window.tripbook.get();data.trips.push(...guest.trips.map(t=>({...t,id:crypto.randomUUID()})));window.tripbook.set(data);window.cloudSave(data);dialog.close();}},'匯入到此帳號'),h('button',{class:'btn w',type:'button',onclick:()=>dialog.close()},'取消')));
}
async function logout(){
  if(dirty||writing||conflict){toast('請先完成同步或處理版本衝突，再登出',true);return;}
  try{await api.signOut(auth);}catch{toast('登出失敗，請重試',true);}
}
async function changed(account){
  const currentEpoch=++epoch;if(unsubscribe)unsubscribe();unsubscribe=null;latest=null;user=account;ready=false;writing=false;dirty=false;conflict=false;
  document.querySelectorAll('dialog').forEach(d=>d.close());
  if(!account){cacheKey='tripbook.v2';let data;try{data=JSON.parse(localStorage.getItem(cacheKey));}catch{}window.tripbook.set(data||{v:2,trips:[]});app.inert=false;message='尚未登入，行程保存在此瀏覽器';banner();return;}
  cacheKey='tripbook.account.'+account.uid;app.inert=true;message='正在讀取這個帳號的行程…';banner();
  let cached;try{cached=JSON.parse(localStorage.getItem(cacheKey));}catch{}
  try{
    ref=api.doc(store,'users',account.uid,'data','tripbook');
    const snapshot=await api.getDocFromServer(ref);if(epoch!==currentEpoch)return;
    const remoteRevision=snapshot.exists()?snapshot.data().revision:0;
    revision=cached?.dirty?cached.revision:remoteRevision;dirty=!!cached?.dirty;
    window.tripbook.set(dirty?cached.data:snapshot.exists()?JSON.parse(snapshot.data().payload):{v:2,trips:[]});
    ready=true;conflict=dirty&&revision!==remoteRevision;storeLocal(window.tripbook.get());message=conflict?'本機與雲端都有變更，請處理版本衝突':'已讀取雲端行程';
    unsubscribe=api.onSnapshot(ref,s=>{latest=s;applyRemote(s);},()=>{message='雲端連線中斷，本機變更會保留，請重試同步';banner();});
    app.inert=false;banner();if(dirty&&!conflict)flush();
  }catch(error){
    console.error('Tripbook cloud load failed',error);
    if(epoch!==currentEpoch)return;
    if(cached?.data){window.tripbook.set(cached.data);revision=cached.revision;dirty=!!cached.dirty;ready=true;app.inert=false;message='無法連線，目前使用這個帳號的本機備份';unsubscribe=api.onSnapshot(ref,s=>{latest=s;applyRemote(s);},()=>{message='雲端連線中斷，本機變更會保留';banner();});}
    else{message='無法讀取雲端行程，請檢查 Firebase 設定並重新整理';}
    banner();
  }
}
async function login(){
  if(!configured){const d=modal(h('section',{},h('h2',{},'Google 登入尚未啟用'),h('p',{},'網站管理者需先完成 Firebase 專案設定，才能使用 Google 登入及跨瀏覽器同步。目前仍可在此瀏覽器規劃行程、匯出備份及使用匯率換算。'),h('button',{class:'btn w',type:'button',onclick:()=>d.close()},'知道了')));return;}
  if(!auth)return;
  try{await api.signInWithPopup(auth,new api.GoogleAuthProvider());}catch(e){toast(e.code==='auth/popup-blocked'?'請允許此網站的登入彈出視窗':e.code==='auth/popup-closed-by-user'?'已取消登入':'Google 登入失敗，請檢查網路及 Firebase 授權網域',true);}
}
banner();
if(configured){
  booting=true;app.inert=true;message='正在確認登入狀態…';banner();
  try{
    const [core,authentication,firestore]=await Promise.all([import('https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js'),import('https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js'),import('https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js')]);
    api={...authentication,...firestore};const instance=core.initializeApp(firebaseConfig);auth=api.getAuth(instance);store=api.getFirestore(instance);await api.setPersistence(auth,api.browserLocalPersistence);booting=false;api.onAuthStateChanged(auth,changed);
  }catch{booting=false;app.inert=false;message='登入服務載入失敗，請檢查網路後重新整理；可先使用本機功能';banner();}
}
window.addEventListener('online',()=>{if(user&&ready)flush();});
