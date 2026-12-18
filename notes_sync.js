/* Account sync with one-time confirmation for legacy local notes. */
(()=>{
'use strict';
const pages=__RN_SYNC_PAGES__;
if(new URLSearchParams(location.search).has('demo')||location.pathname.endsWith('/m8s-tour.html'))return;
const byKey=new Map(pages.map(p=>[p.k,p]));
const ownerKey='rn-note-sync-owner';
const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
const parse=s=>{try{return JSON.parse(s)}catch{return null}};
const session=()=>parse(read('raid-notes-sched'))?.me;
const enabled=()=>{const a=session();return !!(a?.code&&a.id&&read(ownerKey)===a.id)};
const paused=a=>!!(a?.id&&read('rn-note-sync-paused:'+a.id));
const metaKey=(id,k)=>'rn-note-sync:'+id+':'+k;
const edit=()=>document.getElementById('edit-btn')?.getAttribute('aria-pressed')==='true';
const pageHere=()=>pages.find(p=>p.h===location.pathname.split('/').pop());
const canon=x=>!x||typeof x!=='object'?x:Array.isArray(x)?x.map(canon):Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])]));
const fingerprint=async x=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canon(x))))),x=>x.toString(16).padStart(2,'0')).join('');
const note=k=>{
 const c=parse(read(k+'custom')),tpl=read(k+'tpl');
 // 選了「套用版主的版本」也算一份筆記（還沒改過內容，custom 只有 {v:1}），和側欄、首頁的計數一致
 if(tpl==='author'&&(!c||c.v===1))return {custom:c||{v:1},tpl};
 if(c?.v!==1||!(['party','rows','press','notes','pos','tags'].some(x=>Object.keys(c[x]||{}).length)||typeof c.strat==='string'))return null;
 return {custom:c,tpl:['blank','author','empty'].includes(tpl)?tpl:null};
};
// 同一個副本的其他份（rn-notebook.js 的 nb<id>- 筆記）：名稱和所屬副本頁跟內容一起同步
const RN=()=>window.RNNote&&window.RNNote.on?window.RNNote:null;
const extra=k=>/^nb[a-z0-9]{4,16}-$/.test(k);
const metaOf=k=>RN()?.meta(RN().idOf(k))||null;
const localKeys=()=>[...byKey.keys(),...(RN()?RN().all().map(n=>n.key):[])];
// 比對用的內容：第一份只看 {custom,tpl}（和以前一樣，舊的同步紀錄不會全部變成「有改過」）；其他份多帶名稱
const snap=(k,p,title)=>!p||!extra(k)?p:{...p,title:title||''};
const local=k=>snap(k,note(k),metaOf(k)?.title);
const nameOf=k=>extra(k)?(metaOf(k)?.title||'另一份筆記')+'（'+(byKey.get(metaOf(k)?.page)?.c||'')+'）':byKey.get(k)?.n||k;
function bindEmptyBrowser(){
 const a=session();
 if(!a?.id||!a.code||read(ownerKey)||localKeys().some(k=>note(k)))return;
 // Install the account binding before any new edit can be treated as a legacy note.
 try{localStorage.setItem(ownerKey,a.id)}catch{}
}
let busy=false,timer,conflicts=new Map(),msg='',draw=()=>{};
function status(s){msg=s;draw()}
function still(a){return enabled()&&session()?.code===a.code&&session()?.id===a.id}
const apiRoot=()=>/*rn-api-root*/(()=>{let o='';try{o=localStorage.getItem('raid-notes-api')||''}catch{}const h=location.hostname;return o.replace(/\/+$/,'')||(h===''||h==='localhost'||h.endsWith('.localhost')||h==='[::1]'||/^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)?'':'https://raid-notes-api.laneblossom-dev.workers.dev')})();
async function api(a,method,k='',body){
 const root=apiRoot();
 let r;try{r=await fetch(root+'/api/personal-notes'+(k?'/'+encodeURIComponent(k):''),{method,headers:{Authorization:'Bearer '+a.code,...(body?{'Content-Type':'application/json'}:{})},cache:'no-store',body:body?JSON.stringify(body):undefined})}
 catch{throw Object.assign(new Error('連不上伺服器，請確認網路後再試'),{status:0})}
 const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(j.error||'暫時無法同步');e.status=r.status;e.code=j.code;throw e}return j;
}
function saveMeta(a,k,rev,hash){localStorage.setItem(metaKey(a.id,k),JSON.stringify({rev,hash}))}
function adopt(k,p,updated,info){
 if(extra(k)&&RN()){const id=RN().idOf(k);if(p&&info?.page&&byKey.has(info.page))RN().put(id,{page:info.page,title:info.title});else if(!p)RN().forget(k)}
 if(!p){localStorage.removeItem(k+'custom');localStorage.removeItem(k+'tpl');localStorage.removeItem(k+'mt')}
 else {localStorage.setItem(k+'custom',JSON.stringify(p.custom));if(p.tpl)localStorage.setItem(k+'tpl',p.tpl);else localStorage.removeItem(k+'tpl');localStorage.setItem(k+'mt',String(updated||Date.now()));
  // 另一台已經能編輯，代表已設定過視角；這台沒設定過就先用全隊視角，不再問「開始前先設定一下」（之後仍可按「重新設定」）
  if(!read(k+'setup'))localStorage.setItem(k+'setup','party')}
 dispatchEvent(new Event('rn-notes-synced'));
 if((window.RN_NK||pageHere()?.k)===k)setTimeout(()=>{if(!edit())dispatchEvent(new CustomEvent('rn-note-reload',{detail:k}))},700);
}
async function run(){
 if(busy||edit()||!enabled()||paused(session()))return;
 if(!apiRoot()){status('本機預覽未連後端，筆記只存在這個瀏覽器。');return}
 const a=session();busy=true;conflicts=new Map();status('正在同步…');
 let failed=0;
 try{
  const index=await api(a,'GET');if(!still(a)||edit())return;
  const remote=new Map(index.notes.map(n=>[n.key,n]));
  // 這台的筆記＋雲端有、這台還沒有的其他份（所屬副本頁要認得）
  const keys=[...new Set([...localKeys(),...index.notes.filter(n=>extra(n.key)&&RN()&&byKey.has(n.page)).map(n=>n.key)])];
  let full=0,rate=0,limitMsg='';
  for(const k of keys){
   if(!still(a)||edit())return;
   const l=note(k),rm=remote.get(k),m=parse(read(metaKey(a.id,k))),info=extra(k)?metaOf(k):null;
   const intentionalEmpty=!!m&&(!!m.deleted||(!l&&parse(read(k+'custom'))?.v===1));
   if(!l&&!rm)continue;
   if(!l&&rm?.deleted&&!m)continue;   // 雲端早就刪掉、這台也沒有：不用管
   const body=base=>extra(k)&&info?{base,payload:l,title:info.title,page:info.page}:{base,payload:l};
   const hash=await fingerprint(local(k));if(!still(a)||edit())return;
   try{
    if(!rm){
     if(!l)continue;
     const x=await api(a,'PUT',k,body(0));if(still(a))saveMeta(a,k,x.rev,hash);continue;
    }
    if(m?.rev===rm.rev&&m.hash===hash&&!intentionalEmpty)continue;
    if(m?.rev===rm.rev&&(l||intentionalEmpty)){
     const x=await api(a,'PUT',k,body(rm.rev));if(still(a))saveMeta(a,k,x.rev,hash);continue;
    }
    const cloud=await api(a,'GET',k), cloudHash=await fingerprint(snap(k,cloud.payload,cloud.title));
    if(!still(a)||edit())return;
    if(await fingerprint(local(k))!==hash)continue;
    if(hash===cloudHash){saveMeta(a,k,cloud.rev,hash);continue}
    if((!l&&!intentionalEmpty)||m?.hash===hash){
     // A missing local record might be a cleared browser, not a deletion instruction.
     if(l&&cloud.payload===null)localStorage.setItem(metaKey(a.id,k)+':backup',JSON.stringify(l));
     adopt(k,cloud.payload,cloud.updated,cloud);saveMeta(a,k,cloud.rev,cloudHash);continue;
    }
    conflicts.set(k,{cloud,local:l,hash});
   }catch(e){if(e.code==='notes_rate')rate++;else if(e.code==='notes_quota'){full++;limitMsg=e.message}else failed++}
  }
  // 碰到後端上限：不刪、不擋本機，說清楚筆記還在這台、之後會自動補上
  const limit=rate?'今天新增的雲端筆記已達上限，還有 '+rate+' 份先存在這台裝置，明天會自動補上同步。':full?(limitMsg||'帳號的雲端筆記已滿，'+full+' 份先存在這台裝置。')+'可以到「我的筆記」刪掉不用的。':'';
  if(still(a))status(conflicts.size?'有不同版本，還沒有互相覆蓋。'+(limit?' '+limit:''):limit||(failed?'部分筆記未同步。可再試一次；本機內容還在。':'筆記已同步'));
 }catch(e){if(still(a))status('暫時無法同步，筆記仍在此瀏覽器。')}
 finally{busy=false;draw()}
}
function schedule(){clearTimeout(timer);if(enabled())timer=setTimeout(run,500)}
const dialog=document.createElement('dialog');
dialog.className='rn-note-sync-dialog';
dialog.innerHTML='<h2>個人筆記同步</h2><p>用同一組同步碼，可同步個人筆記文字、減傷軸和自訂設定。圖片仍在原瀏覽器，請另外匯出備份。</p><p>登入後隨帳號同步，不會分享給團員。若此瀏覽器已有舊筆記，會等你確認才加進帳號。</p><p class="rn-sync-status" role="status"></p><div class="rn-sync-conflicts"></div><div class="rn-sync-actions"><button type="button" data-enable>把舊筆記加入帳號</button><button type="button" data-run>立即同步</button><button type="button" data-stop>暫停這台同步</button><button type="button" data-close>關閉</button></div>';
document.body.append(dialog);
const $=s=>dialog.querySelector(s);
draw=()=>{
 const a=session(),owner=read(ownerKey),other=owner&&a?.id!==owner;
 $('[data-enable]').hidden=!a?.code||enabled()||!!other;
 const paused=!!(a?.id&&read('rn-note-sync-paused:'+a.id));
 $('[data-stop]').hidden=!enabled()||paused;$('[data-run]').hidden=!enabled();
 $('[data-run]').textContent=paused?'恢復這台同步':'立即同步';
 dialog.querySelectorAll('[data-run],[data-enable],[data-stop]').forEach(b=>b.disabled=busy||edit());
 $('.rn-sync-status').textContent=!a?.code?'還沒登入：筆記先存在這台瀏覽器。':other?'這個瀏覽器的筆記已綁定另一個帳號。請用另一個瀏覽器同步，避免把筆記混在一起。':enabled()?(edit()?'請先結束編輯再同步。':msg):'這個瀏覽器有尚未加入帳號的舊筆記。確認是你的筆記後，再把它們加入目前的帳號。';
 if(!a?.code){const l=document.createElement('a');l.href='me.html#login';l.textContent='登入或建立帳號';$('.rn-sync-status').append(l,'後會跟著帳號同步。')}
 const list=$('.rn-sync-conflicts');list.replaceChildren();
 if(!enabled())return;
 for(const [k,c] of conflicts){
  const row=document.createElement('div');row.className='rn-sync-conflict';
  const title=document.createElement('strong');title.textContent=nameOf(k);row.append(title);
  for(const [take,label] of [['local','保留這台版本'],['cloud','取用雲端版本'],['save-local','下載本機版'],['save-cloud','下載雲端版']]){
   const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=busy||edit();
   b.onclick=()=>resolve(k,c,take);row.append(b);
  }
  list.append(row);
 }
};
async function resolve(k,c,take){
 if(!enabled()||busy||edit())return;
 const a=session(),l=note(k);
 if(take.startsWith('save-')){
  const copy=take==='save-local'?l:c.cloud.payload;
  if(!copy){status('這一版沒有筆記內容。');return}
  const url=URL.createObjectURL(new Blob([JSON.stringify({app:'raid-notes',data:copy.custom,tpl:copy.tpl},null,2)],{type:'application/json'}));
  const b=document.createElement('a');b.href=url;b.download=k+(take==='save-local'?'本機版':'雲端版')+'.json';b.click();setTimeout(()=>URL.revokeObjectURL(url),5000);return;
 }
 if(!confirm('確定'+(take==='local'?'保留這台版本並更新雲端':'取用雲端版本並更新這台')+'？建議先下載兩份備份。'))return;
 busy=true;draw();
 try{
  const cloud=await api(a,'GET',k);
  if(!still(a)||edit()||cloud.rev!==c.cloud.rev||await fingerprint(local(k))!==c.hash)throw new Error('版本又改了，請先重新同步。');
  if(take==='local'){const info=extra(k)?metaOf(k):null,x=await api(a,'PUT',k,info?{base:cloud.rev,payload:l,title:info.title,page:info.page}:{base:cloud.rev,payload:l});if(still(a))saveMeta(a,k,x.rev,c.hash)}
  else {localStorage.setItem(metaKey(a.id,k)+':backup',JSON.stringify(l));const h=await fingerprint(snap(k,cloud.payload,cloud.title));if(!still(a)||edit())return;adopt(k,cloud.payload,cloud.updated,cloud);saveMeta(a,k,cloud.rev,h)}
  conflicts.delete(k);status('已處理這份筆記。');
 }catch(e){status(e.message||'暫時無法更新')}
 finally{busy=false;draw()}
}
$('[data-enable]').onclick=()=>{
 const a=session();if(!a?.id||!a.code||edit()||(read(ownerKey)&&read(ownerKey)!==a.id))return;
 try{localStorage.setItem(ownerKey,a.id);localStorage.removeItem('rn-note-sync-paused:'+a.id)}catch{status('這個瀏覽器無法儲存設定。');return}
 run();
};
$('[data-run]').onclick=()=>{const a=session();if(a)localStorage.removeItem('rn-note-sync-paused:'+a.id);run()};
$('[data-stop]').onclick=()=>{const a=session();if(a){localStorage.setItem('rn-note-sync-paused:'+a.id,'1');clearTimeout(timer);status('這台的自動同步已暫停；筆記仍保留。')}};
$('[data-close]').onclick=()=>dialog.close();
document.addEventListener('click',e=>{
 if(!e.target.closest('[data-note-sync-open]'))return;e.preventDefault();
 draw();if(!dialog.open)dialog.showModal();
 if(enabled()&&!read('rn-note-sync-paused:'+session().id))schedule();
});
function scheduleIfRunning(){bindEmptyBrowser();if(enabled()&&!paused(session()))schedule();if(dialog.open)draw()}
['rn-notes-changed','rn-user-changed','focus','online'].forEach(e=>addEventListener(e,scheduleIfRunning));
addEventListener('storage',e=>{if(e.key==='raid-notes-sched'||e.key?.endsWith('-custom'))scheduleIfRunning()});
const editor=document.getElementById('edit-btn');if(editor)new MutationObserver(()=>{if(!edit())scheduleIfRunning()}).observe(editor,{attributes:true,attributeFilter:['aria-pressed']});
scheduleIfRunning();
})();
