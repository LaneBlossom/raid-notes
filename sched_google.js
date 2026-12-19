// Existing UI continues to use a Bearer credential. A Google session cannot be copied as a sync code.
// Plan B: a Google account not used here yet can create an account (after one confirmation); when a Google account
// already belongs to another account, the player picks which one keeps it. Nothing merges.
if(CLOUD&&PAGE==='me'){
  (async()=>{
    const path='/api/google/', key='raid-notes-google-pending', msg=$('#gStatus');
    const show=(id,b)=>{$('#'+id).hidden=!b};
    const back=location.hash.startsWith('#google-return&')?new URLSearchParams(location.hash.slice(15)):null;
    if(back)history.replaceState(null,'',location.pathname+location.search+'#googleLoginBox');
    let active=false, pick=null, linked=null;
    const BUSY=['gLogin','gLink','gUnlink','gSignout','gMakeCode','gCreateGo','gCreateHave','gChooseGo'];
    const setBusy=b=>{active=b;for(const id of BUSY)$('#'+id).disabled=b;if(!b)chooseReady()};
    const b64=d=>btoa(String.fromCharCode(...new Uint8Array(d))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    const copy=async(text,btn)=>{try{await navigator.clipboard.writeText(text);btn.textContent='已複製';return true}catch{btn.textContent='無法複製，請手動抄下';return false}};
    async function refresh(){
      const saved=db.me.code;
      const browserGoogle=isGoogleCredential(saved);
      let valid=!!saved, googleOnly=false;
      linked=null;
      if(saved)try{const s=await api('GET',path+'status');linked=s.linked;googleOnly=!!s.googleOnly}catch(e){if(e.status===401)valid=false;else{msg.textContent='暫時讀不到綁定狀態，請重新整理。';return}}
      if(saved!==db.me.code)return;
      show('gLogin',!valid);show('gLoginHint',!valid);show('gLink',valid&&!browserGoogle&&!linked);show('gUnlink',valid&&!browserGoogle&&linked);
      show('gServer',!valid||(!browserGoogle&&!linked));show('gSignout',browserGoogle);show('gMakeCode',valid&&googleOnly);show('gOnlyHint',valid&&googleOnly);
      msg.textContent=valid&&browserGoogle?'這台是用 Google 登入。':linked?'已綁定 Google 帳號。':'';
    }
    // Make this browser use a Google session for account `id` and load its synced data.
    async function adopt(bearer,id){
      if(!isGoogleCredential(bearer))throw Error('沒有收到登入資料，請重試');
      const response=await fetch(API+'/api/state',{headers:{Authorization:'Bearer '+bearer}}).catch(()=>{throw Error('連不上伺服器，請確認網路後再試')});
      if(!response.ok)throw Error('沒讀到已同步的資料，請重試');
      const state=await response.json();
      if(state.me?.id!==id)throw Error('登入資料不一致，請重試');
      clearTimeout(syncT);syncT=null;pDraft=null;
      db.me={id,code:bearer,prof:Object.assign({ign:'',world:'',main:'',alts:[]},state.me.prof),cal:state.me.cal};
      db.users=state.users;db.teams=state.teams;db.cur=Object.keys(db.teams)[0]||null;
      snap=JSON.stringify(snapOf());lastLoad=Date.now();cacheSave();setStatus('ok');render();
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

    // ---------- First time with Google: confirm before creating ----------
    const createDlg=$('#gCreateDlg');
    function askCreate(ticket){
      $('#gCreateErr').textContent='';
      $('#gCreateGo').onclick=async()=>{
        if(active)return;setBusy(true);
        try{
          const u=db.me.id&&db.users?.[db.me.id];
          const r=await api('POST',path+'create',{ticket,prof:db.me.prof||{},avail:u?{weekly:u.weekly,ov:u.ov}:{}},true);
          await adopt(r.bearer,r.id);createDlg.close();await refresh();
          msg.textContent='已用 Google 建立帳號並登入。之後換裝置，按「使用 Google 帳戶登入」就會回到這裡。';
        }catch(e){$('#gCreateErr').textContent=e.message||'沒有建立成功，請重試。'}
        finally{setBusy(false)}
      };
      $('#gCreateHave').onclick=()=>{
        createDlg.close();msg.textContent='請在「用同步碼」輸入同步碼登入，再回來按「綁定 Google 帳號」。';
        $('#restore')?.focus();
      };
      $('#gCreateNo').onclick=()=>{createDlg.close();msg.textContent='已取消，沒有建立帳號。'};
      createDlg.showModal();$('#gCreateGo').focus();
    }
    createDlg.addEventListener('cancel',()=>{msg.textContent='已取消，沒有建立帳號。'});

    // ---------- Two accounts, one Google: the player picks ----------
    const chooseDlg=$('#gChooseDlg');
    const ago=t=>{
      if(!t)return '時間不明';
      const m=Math.max(0,Date.now()-t), h=Math.floor(m/3600000), d=Math.floor(m/86400000);
      return h<1?'剛剛':h<24?h+' 小時前':d+' 天前';
    };
    const nameOf=a=>a.ign||'（沒填遊戲 ID）';
    const summary=a=>[a.main?'主職 '+a.main:'還沒選主職','筆記 '+a.notes+' 份','固定團 '+a.teams+' 個','揪團 '+a.pools+' 個'].join('・');
    const deviceLine=(a,here)=>{
      const ds=a.devices||[];
      if(here)return '這台・剛剛'+(ds[1]?'；也在 '+ds[1].kind+' 用過，'+ago(ds[1].last):'');
      if(!ds.length)return a.seen?'其他裝置（類型不明）・'+ago(a.seen):'其他裝置・時間不明';
      return '上次在 '+ds[0].kind+' 使用，'+ago(ds[0].last)+(ds[1]?'；也在 '+ds[1].kind+' 用過，'+ago(ds[1].last):'');
    };
    const otherPlace=a=>a.devices?.[0]?'上次在 '+a.devices[0].kind:'另一台裝置';
    function chooseReady(){
      if(!pick)return;
      const v=chooseDlg.querySelector('input[name=gKeep]:checked')?.value, A=nameOf(pick.accounts.this), B=nameOf(pick.accounts.other);
      const res=$('#gChooseResult');
      res.hidden=!v;show('gKeepGate',v==='other');
      if(v==='this')res.textContent='之後用這個 Google 登入，會進到「'+A+'（這台裝置）」。「'+B+'」不會刪除，但不能再用 Google 登入，正用 Google 登入它的裝置會被登出。'+(pick.accounts.other.googleOnly?'「'+B+'」目前沒有同步碼，確認後會給它一組（只顯示一次），之後用那組同步碼登入。':'之後要用「'+B+'」，請用它的同步碼登入。');
      if(v==='other')res.textContent='之後用這個 Google 登入，會進到「'+B+'（'+otherPlace(pick.accounts.other)+'）」。這台會改成「'+B+'」的資料；「'+A+'」不會刪除，之後仍可用它的同步碼登入。';
      $('#gChooseGo').disabled=active||!pick.ticket||!v||(v==='other'&&!$('#gKeepAck').checked);
    }
    function askChoose(r){
      pick={ticket:r.ticket,accounts:r.accounts,code:db.me.code};
      for(const k of ['this','other']){
        const a=r.accounts[k], box=chooseDlg.querySelector('.g-opt[data-k='+k+']');
        box.querySelector('input').checked=false;
        box.querySelector('.g-name').textContent=nameOf(a);
        box.querySelector('.g-sum').textContent=summary(a);
        box.querySelector('.g-dev').textContent=deviceLine(a,k==='this');
        const only=box.querySelector('.g-only');only.hidden=!(k==='other'&&a.googleOnly);
        only.textContent='這個帳號目前只靠 Google 登入；選另一個的話，會給它一組同步碼。';
      }
      $('#gKeepName').textContent=nameOf(r.accounts.this);
      let acked=false;try{acked=localStorage.getItem(backupKey())==='1'}catch{}
      $('#gKeepAck').checked=acked;$('#gKeepCopy').textContent='複製同步碼';
      $('#gChooseErr').textContent='';show('gChoosePick',true);show('gChooseDone',false);
      chooseReady();chooseDlg.showModal();chooseDlg.querySelector('input[name=gKeep]').focus();
    }
    chooseDlg.addEventListener('change',chooseReady);
    chooseDlg.addEventListener('cancel',e=>{if(!$('#gChooseDone').hidden)e.preventDefault();else{pick=null;msg.textContent='已取消，兩個帳號都沒有改變。'}});
    $('#gKeepCopy').onclick=async e=>{if(pick&&await copy(pick.code,e.target)){$('#gKeepAck').checked=true;chooseReady()}};
    $('#gChooseNo').onclick=()=>{chooseDlg.close();pick=null;msg.textContent='已取消，兩個帳號都沒有改變。'};
    $('#gChooseGo').onclick=async()=>{
      const keep=chooseDlg.querySelector('input[name=gKeep]:checked')?.value;
      if(active||!pick?.ticket||!keep||(keep==='other'&&!$('#gKeepAck').checked))return;
      setBusy(true);$('#gChooseErr').textContent='';
      try{
        const r=await api('POST',path+'choose',{ticket:pick.ticket,keep});
        const A=nameOf(pick.accounts.this), B=nameOf(pick.accounts.other);
        if(keep==='other'){
          await adopt(r.bearer,r.id);chooseDlg.close();pick=null;await refresh();
          msg.textContent='這台已改成「'+B+'」。「'+A+'」仍可用它的同步碼登入。';
          return;
        }
        pick.ticket=null;await refresh();msg.textContent='已讓 Google 跟著「'+A+'」，原本的同步碼仍可使用。';
        if(r.otherCode){
          $('#gDoneName').textContent=A;$('#gOtherName').textContent=$('#gOtherName2').textContent=B;$('#gOtherCode').textContent=r.otherCode;
          show('gChoosePick',false);show('gChooseDone',true);$('#gOtherCopy').textContent='複製同步碼';
          $('#gOtherCopy').onclick=e=>copy(r.otherCode,e.target);
          $('#gOtherAck').onclick=()=>{$('#gOtherCode').textContent='';chooseDlg.close();pick=null};
          $('#gOtherCopy').focus();
        }else{chooseDlg.close();pick=null}
      }catch(e){
        $('#gChooseErr').textContent=(e.message||'沒有完成，請重試。')+(e.status===400?'（請關掉這個視窗，重新按「綁定 Google 帳號」）':'');
        if(e.status===400&&pick)pick.ticket=null;
      }
      finally{setBusy(false)}
    };

    try{if(!(await api('GET',path+'config',undefined,true)).enabled)return}catch{return}
    $('#googleLoginBox').hidden=false;
    for(const id of ['gLogin','gLink'])if(window.RN_GLOGO)$('#'+id).insertAdjacentHTML('afterbegin',window.RN_GLOGO);  // 官方 G 標誌（userchip.py），兩處同一份
    $('#loginWays').classList.add('two');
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
    // Google-only account: create the first sync code here, shown once. No banner, no nagging elsewhere.
    $('#gMakeCode').onclick=async()=>{
      if(active)return;setBusy(true);
      try{
        const r=await api('POST','/api/rotate',{});
        $('#gNewCodeV').textContent=r.code;show('gNewCode',true);$('#gNewCodeCopy').textContent='複製同步碼';
        $('#gNewCodeCopy').onclick=e=>copy(r.code,e.target);
        $('#gNewCodeAck').onclick=()=>{$('#gNewCodeV').textContent='';show('gNewCode',false);msg.textContent='已產生同步碼。這台仍用 Google 登入。'};
        await refresh();$('#gNewCodeCopy').focus();
      }catch(e){msg.textContent=e.message}
      finally{setBusy(false)}
    };
    $('#restoreBtn').addEventListener('click',()=>setTimeout(()=>{if(!active)refresh()},1200));
    await refresh();
    if(location.hash==='#googleLoginBox')requestAnimationFrame(()=>$('#googleLoginBox').scrollIntoView({block:'center'}));  // 從帳號選單「綁定 Google 登入」進來：等按鈕都出現再捲
    if(!back)return;
    let saved;
    try{saved=JSON.parse(sessionStorage.getItem(key)||'null');sessionStorage.removeItem(key)}catch{}
    if(!saved||saved.expires<Date.now()||saved.state!==back.get('state')||(saved.mode==='link'&&saved.uid!==db.me.id)){msg.textContent='這次登入已失效，請從網站重新開始。';return}
    if(back.has('cancel')){msg.textContent='已取消 Google 登入。';return}
    setBusy(true);msg.textContent='正在驗證 Google 帳號…';
    try{
      const r=await api('POST',path+'finish',{mode:saved.mode,state:saved.state,proof:saved.proof,code:back.get('code')},saved.mode==='login');
      if(r.create){msg.textContent='';askCreate(r.ticket);return}
      if(r.choose){msg.textContent='';askChoose(r);return}
      if(saved.mode==='login')await adopt(r.bearer,r.id);
      await refresh();msg.textContent=saved.mode==='login'?'已登入，已同步的資料已載入。':'已綁定，原本的同步碼仍可使用。';
    }catch(e){msg.textContent=e.message||'Google 登入沒成功，請重試。'}
    finally{setBusy(false)}
  })();
}
