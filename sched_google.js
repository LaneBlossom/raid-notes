// Existing UI continues to use a Bearer credential. A Google session cannot be copied as a sync code.
if(CLOUD&&PAGE==='me'){
  (async()=>{
    const path='/api/google/', key='raid-notes-google-pending', msg=$('#gStatus');
    const show=(id,b)=>{$('#'+id).hidden=!b};
    const back=location.hash.startsWith('#google-return&')?new URLSearchParams(location.hash.slice(15)):null;
    if(back)history.replaceState(null,'',location.pathname+location.search+'#googleLoginBox');
    let active=false;
    const setBusy=b=>{active=b;for(const id of ['gLogin','gLink','gUnlink','gSignout'])$('#'+id).disabled=b};
    const b64=d=>btoa(String.fromCharCode(...new Uint8Array(d))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    let linked=null;
    async function refresh(){
      const saved=db.me.code;
      const browserGoogle=isGoogleCredential(saved);
      let valid=!!saved;
      linked=null;
      if(saved)try{linked=(await api('GET',path+'status')).linked}catch(e){if(e.status===401)valid=false;else{msg.textContent='暫時讀不到綁定狀態，請重新整理。';return}}
      if(saved!==db.me.code)return;
      show('gLogin',!valid);show('gLink',valid&&!browserGoogle&&!linked);show('gUnlink',valid&&!browserGoogle&&linked);
      show('gSignout',browserGoogle);
      msg.textContent=linked?'已綁定 Google 帳號。':valid&&browserGoogle?'已用 Google 登入。':'';
    }
    async function start(mode){
      if(active)return;
      if(pDraft){msg.textContent='請先儲存個人資料，再繼續。';return}
      setBusy(true);
      const credential=db.me.code;
      try{
        if(syncT||syncing){msg.textContent='個人資料還在同步，請稍候再試。';return}
        const proof=b64(crypto.getRandomValues(new Uint8Array(32)));
        const challenge=b64(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proof)));
        const r=await api('POST',path+'start',{mode,challenge},mode==='login');
        if(credential!==db.me.code)return;
        const go=new URL(r.url);
        if(go.origin!=='https://accounts.google.com'||go.pathname!=='/o/oauth2/v2/auth')throw Error('無法開啟 Google 登入');
        sessionStorage.setItem(key,JSON.stringify({mode,state:r.state,proof,uid:mode==='link'?db.me.id:null,expires:Date.now()+600000}));
        location.assign(go.href);
      }catch(e){msg.textContent=e.message||'無法開啟 Google 登入'}
      finally{setBusy(false)}
    }
    // 本機沒設 raid-notes-api 時不問正式 API（來源不被允許，只會留 CORS 錯誤）
    let localApi='';try{localApi=localStorage.getItem('raid-notes-api')||''}catch{}
    if(/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)&&!localApi)return;
    try{if(!(await api('GET',path+'config',undefined,true)).enabled)return}catch{return}
    $('#googleLoginBox').hidden=false;
    $('#gLogin').onclick=()=>start('login');
    $('#gLink').onclick=()=>start('link');
    $('#gUnlink').onclick=async()=>{
      if(active||!confirm('解除綁定後，Google 登入的裝置會登出。原本的同步碼不受影響。確定解除嗎？'))return;
      setBusy(true);
      try{await api('POST',path+'unlink',{});await refresh();msg.textContent='已解除 Google 綁定。'}
      catch(e){msg.textContent=e.message}
      finally{setBusy(false)}
    };
    $('#gSignout').onclick=async()=>{
      if(active||!isGoogleCredential(db.me.code))return;
      if(pDraft||syncT||syncing){msg.textContent='請先儲存個人資料並等同步完成。';return}
      setBusy(true);
      const c=db.me.code;
      try{await api('POST',path+'signout',{});if(db.me.code===c){localStorage.removeItem(KEY);location.replace('me.html#googleLoginBox')}}
      catch(e){msg.textContent=e.message}
      finally{setBusy(false)}
    };
    $('#restoreBtn').addEventListener('click',()=>setTimeout(()=>{if(!active)refresh()},1200));
    await refresh();
    if(!back)return;
    let saved;
    try{saved=JSON.parse(sessionStorage.getItem(key)||'null');sessionStorage.removeItem(key)}catch{}
    if(!saved||saved.expires<Date.now()||saved.state!==back.get('state')||(saved.mode==='link'&&saved.uid!==db.me.id)){msg.textContent='這次登入已失效，請從網站重新開始。';return}
    if(back.has('cancel')){msg.textContent='已取消 Google 登入。';return}
    setBusy(true);msg.textContent='正在驗證 Google 帳號…';
    try{
      const r=await api('POST',path+'finish',{mode:saved.mode,state:saved.state,proof:saved.proof,code:back.get('code')},saved.mode==='login');
      if(saved.mode==='login'){
        if(!isGoogleCredential(r.bearer))throw Error('沒有收到登入資料，請重試');
        const response=await fetch(API+'/api/state',{headers:{Authorization:'Bearer '+r.bearer}});
        if(!response.ok)throw Error('沒讀到已同步的資料，請重試');
        const state=await response.json();
        if(state.me?.id!==r.id)throw Error('登入資料不一致，請重試');
        clearTimeout(syncT);syncT=null;pDraft=null;
        db.me={id:r.id,code:r.bearer,prof:Object.assign({ign:'',world:'',main:'',alts:[]},state.me.prof),cal:state.me.cal};
        db.users=state.users;db.teams=state.teams;db.cur=Object.keys(db.teams)[0]||null;
        snap=JSON.stringify(snapOf());lastLoad=Date.now();cacheSave();setStatus('ok');render();
      }
      await refresh();msg.textContent=saved.mode==='login'?'已登入，已同步的資料已載入。':'已綁定，原本的同步碼仍可使用。';
    }catch(e){msg.textContent=e.message||'Google 登入沒成功，請重試。'}
    finally{setBusy(false)}
  })();
}
