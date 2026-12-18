(()=>{
'use strict';
const $=s=>document.querySelector(s), el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;if(cls)n.className=cls;return n};
const config=window.RaidNoteShareConfig||{};
const current=()=>{try{return JSON.parse(localStorage.getItem('raid-notes-sched')||'null')?.me??null}catch{return null}};
const returnURL=()=>location.pathname.split('/').pop()+location.search+location.hash;
const href=(which,id)=>'note-share.html?'+new URLSearchParams({[which]:id});
const btn=(t,fn,primary=false)=>{const n=el('button',t,primary?'rns-primary':null);n.type='button';n.onclick=fn;return n};
function say(node,t,error=false){node.textContent=t;node.classList.toggle('rns-error',error);if(node.dataset)delete node.dataset.transient;}
function flash(t){const n=$('#rnsStatus');if(!n)return;say(n,t);if(n.dataset)n.dataset.transient='';}
async function api(path,method='GET',body,session=current()){
 const a=session;let r;const root=/*rn-api-root*/(()=>{let o='';try{o=localStorage.getItem('raid-notes-api')||''}catch{}const h=location.hostname;return o.replace(/\/+$/,'')||(h===''||h==='localhost'||h.endsWith('.localhost')||h==='[::1]'||/^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)?'':'https://raid-notes-api.laneblossom-dev.workers.dev')})();
 if(!root)throw Object.assign(new Error('本機預覽未連後端，這次沒有做任何變更。'),{status:0});
 try{r=await fetch(root+'/api/'+path,{method,headers:{...(a?.code?{Authorization:'Bearer '+a.code}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',referrerPolicy:'no-referrer'});}
 catch{throw Object.assign(new Error('連不上伺服器，請確認網路後再試。這次沒有做任何變更。'),{status:0});}
 const data=await r.json().catch(()=>null);if(!r.ok||!data)throw Object.assign(new Error(data?.error||(method==='GET'?'暫時無法讀取筆記，請稍後再試。':'這次沒有完成，請稍後再試。')),{status:r.status});return data;
}
function authLink(){const e=el('a','登入或建立帳號');e.href='me.html#login';return e}
function dialog(title,cls=''){
 const d=el('dialog',null,'rns-dialog '+cls), h=el('div',null,'rns-line'), heading=el('h2',title);
 heading.id='rns-h-'+Math.random().toString(36).slice(2);
 h.append(heading,btn('關閉',()=>d.close()));
 d.setAttribute('aria-labelledby',heading.id);d.append(h);document.body.append(d);
 d.addEventListener('close',()=>d.remove(),{once:true});return d;
}
function renderRows(rows,own=null,native=false){
 const wrap=el('div',null,native?'tl rns-timeline':'rns-timeline');
 if(native)wrap.setAttribute('aria-label','分享時間軸');
 for(const r of rows){
  const row=el('article',null,native?'row plain rns-native-row':'rns-row'), data=el('div',null,native?'body':undefined);row.append(el('time',r.time),data);
  data.append(el(native?'h3':'strong',r.name,native?'mech':undefined));
  if(r.plan){
   if(native){const plan=el('div',null,'chips');plan.append(el('span','減傷安排','rns-detail-label'),el('span',r.plan,'chip rns-plan'));data.append(plan);}
   else data.append(el('p',r.plan,'rns-body'));
  }
  if(r.pos)data.append(el('p','站位：'+r.pos,'rns-body'));
  const figures=native?el('div',null,'rns-figures'):data;
  for(const src of r.images||[]){
   if(!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(src))continue;
   const i=el('img');i.alt=r.name+'・附圖';i.src=src;i.loading='lazy';figures.append(i);
  }
  if(native&&figures.childElementCount){const d=el('details',null,'rns-illustrations');d.append(el('summary','查看站位圖（'+figures.childElementCount+' 張）'),figures);data.append(d);}
  if(own){
   const d=el('details');d.append(el('summary','我的加註'+(own.annotations?.[r.id]?'（已填）':'')));
   const l=el('label','個人減傷或提醒'),n=el('textarea'),state=el('p',null,'rns-status');state.setAttribute('role','status');n.maxLength=900;n.rows=2;n.value=own.annotations?.[r.id]||'';l.append(n);
   const save=btn('儲存加註',async()=>{save.disabled=true;try{await api('saved-note-shares/'+own.id+'/annotations','PUT',{row:r.id,value:n.value});say(state,'已儲存，只有你看得到。');d.querySelector('summary').textContent='我的加註'+(n.value.trim()?'（已填）':'')}catch(e){say(state,e.message,true)}finally{save.disabled=false}});
   d.append(l,save,state);data.append(d);
  }
  wrap.append(row);
 }
 return wrap;
}
function noteLink(n){const e=el('a',n.title);e.href=href('note',n.id);return e}
async function manageShares(){
 const d=dialog('管理分享連結'),list=el('div',null,'rns-share-management'),status=el('p','讀取中…','rns-status');
 status.setAttribute('role','status');d.append(status,list);d.showModal();
 try{
   const {shares}=await api('note-shares');if(!d.open)return;
   say(status,shares.length?'':'目前沒有分享中的連結。');
   for(const s of shares){
     const row=el('div',null,'rns-line'),link=el('a',s.title);link.href=href('share',s.id);
     const close=btn('關閉連結',()=>{
       const q=dialog('關閉這個分享連結？'),feedback=el('p',null,'rns-status');feedback.setAttribute('role','status');
       const confirm=btn('確定關閉',async()=>{
         confirm.disabled=true;
         try{await api('note-shares/'+s.id,'DELETE');q.close();row.remove();say(status,list.childElementCount?'分享連結已關閉。':'分享連結已關閉，目前沒有分享中的連結。');}
         catch(e){say(feedback,e.message,true);confirm.disabled=false;}
       });confirm.className='rns-danger';
       q.append(el('p','已存到「我的筆記」的副本不受影響。'),confirm,feedback);q.showModal();
     });
     row.append(link,close);list.append(row);
   }
 }catch(e){say(status,e.message,true)}
}
function libraryEmpty(list){
 const empty=list.parentElement.querySelector('.rns-library-empty');
 if(empty)empty.hidden=list.childElementCount>0||list.getAttribute('aria-busy')==='true';
}
function noteItem({title,duty,meta,url,origin='',rename,remove,deletion}){
 const row=el('li',null,'rns-note-item'),link=el('a'),name=el('b',title),details=el('div',null,'rns-note-copy'),badge=el('span',duty,'rns-note-duty');
 link.href=url;details.append(name,el('small',meta));link.append(badge,details);
 if(origin)link.append(el('span',origin,'rns-note-origin'));
 const actions=btn('⋯',()=>{
   const top=$('#rnsStatus');if(top?.dataset&&'transient' in top.dataset)say(top,'');
   const d=dialog(name.textContent),state=el('p',null,'rns-status');state.setAttribute('role','status');d.append(state);
   const form=el('form'),label=el('label','筆記名稱'),input=el('input'),save=el('button','儲存名稱','rns-primary');
   input.required=true;input.maxLength=100;input.value=name.textContent;label.append(input);form.append(label,save);
   save.type='submit';
   form.onsubmit=async e=>{
     e.preventDefault();const title=input.value.trim();if(!title){say(state,'請填寫筆記名稱。',true);return;}
     save.disabled=true;
     try{const updated=await rename(title);name.textContent=updated||title;actions.setAttribute('aria-label','管理筆記：'+name.textContent);d.close();flash('已改名。');}
     catch(e){say(state,e.message,true);save.disabled=false;}
   };
   const erase=btn('刪除筆記',()=>{
     form.hidden=true;erase.hidden=true;d.append(el('p',deletion));
     const back=btn('返回',()=>{d.close();actions.click()}),confirm=btn('確定刪除',async()=>{
       confirm.disabled=true;
       try{await remove();row.remove();libraryEmpty(rowList);d.close();(rowList.querySelector('.rns-note-menu')||document.querySelector('.rns-library-title h1'))?.focus();flash('筆記已刪除。');}
       catch(e){say(state,e.message,true);confirm.disabled=false;}
     });confirm.className='rns-danger';d.append(back,confirm);confirm.focus();
   });d.append(form,erase);d.showModal();
 });
 const rowList=$('.rns-library .rns-list');
 actions.className='rns-note-menu';actions.setAttribute('aria-label','管理筆記：'+title);row.append(link,actions);return row;
}
function readSetting(key){return localStorage.getItem(key);}
function getMeta(key){try{return JSON.parse(readSetting(key))}catch{return null}}
function noteOwner(){return readSetting('rn-note-sync-owner');}
function deviceNameKey(key){return 'rn-note-title:'+(noteOwner()||'device')+':'+key;}
function forgetLastNote(a,term){
 const key='rn-resume:'+(a?.id?'acct:'+a.id:'guest'),prev=getMeta(key);
 if(!prev)return;
 if(term.id&&prev.saved?.id===term.id)delete prev.saved;
 if(term.url){if(prev.last===term.url)delete prev.last;if(prev.views)delete prev.views[term.url];}
 try{localStorage.setItem(key,JSON.stringify(prev));}catch{}
}
/* 一份筆記在這台存的東西（精確鍵名，不用開頭比對：nb<id>- 和頁面前綴不會互相誤刪）。
   頁面偏好（view、span、mode…）不是筆記內容，不刪。 */
const NOTE_PARTS=['custom','tpl','mt','setup','role','import-undo'];
function clearNote(key){
 for(const part of NOTE_PARTS)localStorage.removeItem(key+part);
 return new Promise((resolve,reject)=>{
   const fail=()=>reject(new Error('這台的圖片資料目前無法刪除，請再試一次。'));
   const req=indexedDB.open('raid-notes',1);
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('imgs'))req.result.createObjectStore('imgs')};
   req.onerror=fail;
   req.onsuccess=()=>{
     const db=req.result;
     if(!db.objectStoreNames.contains('imgs')){db.close();resolve();return;}
     const t=db.transaction('imgs','readwrite'),st=t.objectStore('imgs');st.delete(key+'img');st.delete(key+'img-undo');
     t.oncomplete=()=>{db.close();resolve();};t.onerror=t.onabort=()=>{db.close();fail();};
   };
 });
}
/* 刪除筆記的唯一入口：我的筆記清單、筆記頁的「這份筆記」選單都走這裡。
   check() 在每個等待之後再呼叫一次，帳號或內容剛變時就停下來。 */
async function deleteNote(key,check=()=>{}){
 if(!/^[a-z0-9]{2,40}-$/.test(key||''))throw Error('找不到這份筆記，沒有刪除。');
 if(document.getElementById('edit-btn')?.getAttribute('aria-pressed')==='true')throw Error('請先結束編輯，再刪除筆記。');
 const owner=noteOwner(),account=current(),uid=account?.id;
 check();
 if(owner){
   if(!account?.code||uid!==owner)throw Error('這台綁定的帳號和目前登入的不同，請重新整理再試。');
   const mk='rn-note-sync:'+uid+':'+key,known=getMeta(mk);
   let remote;
   try{remote=await api('personal-notes/'+key,'GET',undefined,account)}catch(e){if(e.status!==404)throw e}
   check();
   if(remote?.payload){
     if(!known||known.rev!==remote.rev)throw Error('其他裝置的筆記可能有更新。請先在筆記頁同步確認，再回來刪除。');
     const res=await api('personal-notes/'+key,'PUT',{base:known.rev,payload:null},account);
     check();localStorage.setItem(mk,JSON.stringify({rev:res.rev,hash:'74234e98afe7498fb5daf1f36ac2d78acc339464f950703b8c019892f982b90b'}));
   }else if(!remote){
     await api('personal-notes/'+key,'PUT',{base:0,payload:null},account);
     check();
   }
 }
 await clearNote(key);localStorage.removeItem(deviceNameKey(key));
 window.RNNote?.forget(key);
 dispatchEvent(new Event('rn-notes-changed'));
}
window.RaidNoteDelete=deleteNote;
function makeDeviceRow(data){
 const {key,url,title,duty,meta}=data,owner=noteOwner(),account=current(),uid=account?.id;
 const nameKey=deviceNameKey(key),custom=()=>readSetting(key+'custom');
 const baseContent=custom(),cleanUrl=url.split('#')[0];
 const validate=()=>{
   if(noteOwner()!==owner||(owner&&(current()?.id!==uid||current()?.code!==account?.code))||custom()!==baseContent)throw Error('這份筆記或帳號剛有變更，請重新整理再試。');
 };
 const row=noteItem({title:readSetting(nameKey)||title,duty,meta,url,origin:owner?'':'僅此裝置',
   rename:async title=>{validate();if(window.RNNote?.idOf(key))return window.RNNote.rename(key,title);localStorage.setItem(nameKey,title);return title;},
   remove:async()=>{await deleteNote(key,validate);forgetLastNote(current(),{url:cleanUrl});},
   deletion:owner?'將刪除這份時間軸原稿。若已同步，其他裝置的副本也會在下次同步時移除；已分享出去的版本不受影響。':'將刪除這台裝置上的筆記與圖片。已分享出去的版本不受影響。'
 });row.setAttribute('data-rn-device-note','');return row;
}
window.RaidNoteDeviceLibraryRow=makeDeviceRow;
async function loadLibrary(list,status,manage){
 const owner=current()?.code;
 manage.hidden=!owner;
 const empty=list.parentElement?.querySelector('.rns-library-empty');if(empty?.dataset)delete empty.dataset.failed;
 if(!owner){libraryEmpty(list);say(status,'目前只列出這台裝置的筆記。登入後，帳號同步的筆記和收藏也會出現在這裡。');status.append(' ',authLink());return;}
 list.setAttribute('aria-busy','true');
 libraryEmpty(list);
 try{
   const {notes}=await api('saved-note-shares');
   if(current()?.code!==owner||!list.isConnected)return;
   for(const n of notes.slice().reverse()){
     list.prepend(noteItem({title:n.title,duty:n.duty==='necronx'?'極永暗':n.duty.toUpperCase(),meta:n.author,url:href('note',n.id),
       rename:async title=>{if(current()?.code!==owner)throw Error('帳號已切換，請重新整理。');return (await api('saved-note-shares/'+n.id,'PATCH',{title})).title;},
       remove:async()=>{if(current()?.code!==owner)throw Error('帳號已切換，請重新整理。');await api('saved-note-shares/'+n.id,'DELETE');forgetLastNote(current(),{id:n.id});},
       deletion:'只刪除你的這份副本和加註，不會影響原作者的分享連結。'}));
   }
 }catch(e){
   if(current()?.code===owner){if(empty?.dataset)empty.dataset.failed='';say(status,'暫時載不到帳號裡的筆記和收藏，這台裝置上的筆記不受影響。',true);status.append(' ',btn('重試',()=>{say(status,'');loadLibrary(list,status,manage)}));}
 }finally{list.removeAttribute('aria-busy');libraryEmpty(list);}
}
// Share images are shrunk in the browser before upload; Worker limits (api/note-shares.js) stay the backstop.
const IMG={edges:[1600,1280,1024,800],quality:[.8,.7,.6],perImage:220*1024,perShare:1200*1024,types:/^data:image\/(png|jpeg|webp);base64,/};
const dataBytes=url=>{const b=url.slice(url.indexOf(',')+1);return Math.floor(b.length*3/4)-(b.endsWith('==')?2:b.endsWith('=')?1:0)};
const imageBudget=count=>Math.min(IMG.perImage,Math.floor(IMG.perShare/Math.max(1,count)));
const fitSize=(w,h,edge)=>{const k=Math.min(1,edge/Math.max(w,h));return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))]};
const browserImages={
 decode:url=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('有圖片無法讀取，請取消帶圖再分享。'));im.src=url;}),
 hasAlpha(im){const [w,h]=fitSize(im.naturalWidth||im.width,im.naturalHeight||im.height,256),c=document.createElement('canvas');c.width=w;c.height=h;const p=c.getContext('2d',{willReadFrequently:true});p.drawImage(im,0,0,w,h);const d=p.getImageData(0,0,w,h).data;for(let i=3;i<d.length;i+=4)if(d[i]<255)return true;return false;},
 encode:(im,w,h,type,quality,fill)=>new Promise(resolve=>{const c=document.createElement('canvas');c.width=w;c.height=h;const p=c.getContext('2d');if(fill){p.fillStyle=fill;p.fillRect(0,0,w,h);}p.imageSmoothingQuality='high';p.drawImage(im,0,0,w,h);c.toBlob(b=>resolve(b),type,quality);}),
 probe:type=>new Promise(resolve=>{const c=document.createElement('canvas');c.width=c.height=1;c.toBlob(b=>resolve(b?.type===type),type,.8);}),
 read:blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('有圖片無法讀取，請取消帶圖再分享。'));r.readAsDataURL(blob);}),
};
let webpOK;
async function canWebp(env){if(webpOK===undefined)webpOK=await env.probe('image/webp');return webpOK;}
// Returns {url,bytes,width,height,type,kept}; never fills a transparent image unless only JPEG can carry it.
async function shrinkImage(url,budget=IMG.perImage,env=browserImages){
 const original=IMG.types.exec(url),im=await env.decode(url),W=im.naturalWidth||im.width,H=im.naturalHeight||im.height;
 const webp=await canWebp(env),alpha=!webp&&original?.[1]!=='jpeg'&&env.hasAlpha(im);
 const plans=webp?[['image/webp',IMG.quality]]:alpha?[['image/png',[undefined]],['image/jpeg',IMG.quality,'#fff']]:[['image/jpeg',IMG.quality]];
 let out=null;
 find:for(const [type,qs,fill] of plans)for(const edge of IMG.edges){const [w,h]=fitSize(W,H,edge);for(const q of qs){
   const blob=await env.encode(im,w,h,type,q,fill);if(blob&&blob.size<=budget){out={blob,width:w,height:h,type:blob.type};break find;}
 }}
 const kept=original&&dataBytes(url)<=budget&&(!out||dataBytes(url)<=out.blob.size);
 if(kept)return {url,bytes:dataBytes(url),width:W,height:H,type:'image/'+original[1],kept:true};
 if(!out)throw Error('有一張圖片壓縮後還是太大，請先裁切或縮小再分享。');
 return {url:await env.read(out.blob),bytes:out.blob.size,width:out.width,height:out.height,type:out.type,kept:false};
}
window.RaidNoteImage={IMG,shrinkImage,browserImages,imageBudget,fitSize,dataBytes,_reset(){webpOK=undefined}};
async function compose(){
 const d=dialog('分享連結'),stat=el('p',null,'rns-status');stat.setAttribute('role','status');d.append(stat);d.showModal();if(config.demo)dispatchEvent(new Event('rn-share-dialog'));
 const a=config.demo?null:current();if(!config.demo&&!a?.code){say(stat,'分享前先登入或建立帳號，作者欄才會顯示你的遊戲 ID。');d.append(authLink());return;}
 let profile;try{profile=config.demo?{author:'示範作者'}:await api('note-shares/profile')}catch(e){say(stat,e.message,true);return;}
 if(!profile.author){say(stat,'先在個人設定填好遊戲 ID，才會有正確的作者署名。');d.append(authLink());return;}
 let rows;try{rows=await window.RaidNoteSnapshot()}catch{say(stat,'無法讀取這份時間軸，請重新整理。',true);return;}
 if(!d.open)return;
 const form=el('form'),label=el('label','筆記名稱'),title=el('input'),info=el('p','作者：'+profile.author+'（來自個人設定，發布後固定）','rns-muted'), check=el('label',null,'rns-check'), photos=el('input'),note=el('p','知道連結的人都能看。私人筆記文字不會分享；勾選的圖片會隨這份快照發出。','rns-muted');
 title.maxLength=100;title.required=true;title.value=(window.RNNote?.cur?RNNote.title():document.title.split('｜')[0].trim()).slice(0,100);label.append(title);
 const count=rows.reduce((n,r)=>n+r.images.length,0);
 photos.type='checkbox';photos.checked=true;photos.disabled=!count;check.append(photos,document.createTextNode('帶上目前筆記的圖片'+(count?'（'+count+' 張）':'（目前沒有圖片）')));
 // 預覽：對方打開連結會看到跟這頁一樣的筆記畫面（S1）。在新分頁用同一個畫面打開，內容先寫進 rn-share-preview。
 const preview=el('p','對方打開連結，會看到跟這頁一樣的時間軸畫面，可以直接改、另存成自己的筆記。','rns-muted rns-preview-line'),open=el('a','在新分頁打開');
 open.href=(location.pathname||'').split('/').pop()+'?share=preview';open.target='_blank';open.rel='noopener';preview.append(' ',open);
 open.onclick=()=>{
  let native;try{native=window.RaidNoteNative?.()}catch{native=null}
  const images={};if(photos.checked)for(const r of rows)if(r.images.length)images[r.id]=r.images;
  const keep=x=>{try{localStorage.setItem('rn-share-preview',JSON.stringify(x));return true}catch{return false}};
  // 圖片太多放不進瀏覽器的暫存空間時，預覽先不帶圖
  if(!keep({native,images:Object.keys(images).length?Object.fromEntries(Object.entries(images).map(([k,v])=>[decodeURIComponent(k),v])):null,at:Date.now()}))keep({native,images:null,at:Date.now()});
 };
 const submit=el('button',config.demo?'模擬發布':'確認發布','rns-primary');submit.type='submit';form.append(label,info,check,note,preview,submit);stat.before(form);
 form.onsubmit=async event=>{
   event.preventDefault();if(submit.disabled)return;
   if(config.demo){say(stat,'示範完成，沒有建立正式連結。隊友收到連結，點開就能看到含圖片的時間軸；按「另存成我的筆記」會存成自己的一份，不會蓋掉原有筆記。');return;}if(photos.checked&&count>8){say(stat,'最多 8 張圖。可取消帶圖，或先減少要發出的圖片。',true);return;}
   submit.disabled=true;say(stat,'準備分享連結…');
   dispatchEvent(new CustomEvent('rn-flow',{detail:{flow:'note_share',phase:'started'}}));
   try{
    const total=photos.checked?count:0,budget=imageBudget(total);let done=0;const payload=[];
    for(const r of rows){const images=[];if(photos.checked)for(const url of r.images){say(stat,'處理圖片 '+(++done)+'／'+total+'…');images.push((await shrinkImage(url,budget)).url);}payload.push({...r,images});}
    if(total)say(stat,'上傳中…');
    let native;try{native=typeof window.RaidNoteNative==='function'?window.RaidNoteNative():undefined}catch{native=undefined}
    const r=await api('note-shares','POST',{title:title.value,duty:config.duty,rows:payload,...(native?{native}:{}),...(config.teamId?{teamId:config.teamId}:{})});
    dispatchEvent(new CustomEvent('rn-flow',{detail:{flow:'note_share',phase:'done'}}));
    if(!d.open)return;const link=new URL(href('share',r.id),location.href).href, out=el('input'), l=el('label','分享網址'), a=el('a','開啟分享頁');
    out.readOnly=true;out.value=link;l.append(out);a.href=link;form.hidden=true;say(stat,'連結已建立。');
    d.append(l,btn('複製連結',async()=>{try{await navigator.clipboard.writeText(link);say(stat,'連結已複製。')}catch{out.select();say(stat,'網址已選取，請複製。')}}),a);out.focus();out.select();
   }catch(error){dispatchEvent(new CustomEvent('rn-flow',{detail:{flow:'note_share',phase:'failed'}}));say(stat,error.message,true);submit.disabled=false;}
 };
}
function titleHeader(name,meta){
 const h=el('header',null,'rns-heading'),div=el('div');div.append(el('span','時間軸筆記','rns-muted'),el('h1',name),el('p',meta,'rns-muted'));h.append(div);return h;
}
function timelineHome(main,status){
 const heading=el('header',null,'rns-library-title'),title=el('h1','時間軸筆記','rn-ui-title');
 heading.append(title);
 const intro=el('p','選副本開啟時間軸，排團減、寫筆記，再分享給隊友。','rn-ui-help');
 const continueHost=el('div',null,'rns-catalog-continue');continueHost.id='home-note-search';
 const list=el('section',null,'rns-catalog'),group=el('div',null,'rns-catalog-filters');
 const source=[...document.querySelectorAll('.rn-timeline-panel [role="tabpanel"]')],tabs=[...document.querySelectorAll('.rn-timeline-panel [role="tab"]')];
 if(!source.length){say(status,'暫時載不到副本，請從上方選單開啟。',true);main.append(heading,intro);return;}
 list.setAttribute('aria-label','選擇副本');
 group.setAttribute('role','group');group.setAttribute('aria-label','副本類型');
 const panels=[],choices=[];
 const show=(j)=>{panels.forEach((p,i)=>{p.hidden=i!==j;choices[i].setAttribute('aria-pressed',String(i===j));});};
 source.forEach((original,i)=>{
   const panel=original.cloneNode(true);panel.removeAttribute('id');panel.removeAttribute('role');panel.removeAttribute('aria-labelledby');
   panel.querySelectorAll('[id]').forEach(node=>node.removeAttribute('id'));
   panel.querySelectorAll('li').forEach(row=>{
     const name=row.querySelector('.gn-nm,.nm')?.textContent?.trim();if(!name)return;
     row.querySelectorAll('a').forEach(a=>a.setAttribute('aria-label',name+' '+a.textContent.trim()));
   });
   panels.push(panel);
   const choice=btn(tabs[i]?.textContent||'',()=>show(i));choice.className='rn-ui-button rn-ui-secondary';
   choices.push(choice);group.append(choice);
 });
 list.append(group,...panels);document.body.classList.add('rns-library-page');
 status.remove();main.append(heading,intro,continueHost,list);show(0);
 dispatchEvent(new Event('rn-shelf-ready'));
}
async function view(){
 const main=$('#rnsMain');if(!main)return;
 const q=new URLSearchParams(location.search),share=q.get('share'),id=q.get('note'),status=$('#rnsStatus');
 document.body.classList.add('rns-view');
 if(location.pathname.endsWith('/timeline-notes.html'))return timelineHome(main,status);
 if(q.has('mine')&&!share&&!id){
  const title='我的筆記';
  document.title=title+'｜Raid Notes';
  document.body.classList.add('rns-library-page');
  const heading=el('header',null,'rns-library-title'),manage=btn('管理分享連結',manageShares),section=el('section',null,'rns-library');
  const list=el('ul',null,'rns-list'),empty=el('p','還沒有存下來的筆記。編輯時間軸後儲存，或把別人分享的筆記加進來。','rns-library-empty');
  list.setAttribute('data-rn-local-notes','');list.setAttribute('aria-label','我的筆記清單');
  manage.className='rns-library-manage';manage.hidden=true;
  const h=el('h1',title,'rn-ui-title');h.tabIndex=-1;heading.append(h,manage);
  section.append(status,list,empty);say(status,'');
  main.append(heading,section);
  loadLibrary(list,status,manage);
  dispatchEvent(new Event('rn-shelf-ready'));
  return;
 }

 if(!share&&!id){say(status,'請打開隊友給你的分享連結，或從「我的筆記」挑一份。');return}
 if(!/^[a-f0-9]{36}$/.test(share||id)){say(status,'筆記連結格式不正確。',true);return;}
 if(id&&!current()?.code){say(status,'收藏會存在帳號裡：先登入或建立帳號，再回這個連結。');main.append(authLink());return;}
 try{
  const authorized=current();
  const s=await api((share?'note-shares/':'saved-note-shares/')+(share||id));
  // S1：有網站原本筆記格式（native）的分享，直接到那個副本的筆記頁打開，可以改、另存成自己的一份。
  // 舊格式的分享、或網址帶 view=1（看唯讀版），留在這裡。
  if(s.native&&!q.has('view')){
   if(document.readyState==='loading')await new Promise(r=>addEventListener('DOMContentLoaded',r,{once:true}));
   const t=Object.values(window.RN_CODE_PAGES||{}).find(p=>p.k===s.native.page);
   if(t){location.replace(t.h+'?'+(share?'share=':'saved=')+(share||id));return;}
  }
  if(!share&&!['demo','tour','preview','qa','noStats'].some(k=>q.has(k))&&authorized?.code&&/^[a-zA-Z0-9_-]{1,128}$/.test(authorized.id||'')&&current()?.code===authorized.code&&current()?.id===authorized.id){
   const k='rn-resume:acct:'+authorized.id;
   try{const previous=JSON.parse(localStorage.getItem(k)||'{}');localStorage.setItem(k,JSON.stringify({views:previous.views||{},saved:{id,title:s.title}}));}catch{}
  }
  document.title=s.title+'｜Raid Notes';const h=titleHeader(s.title,s.duty.toUpperCase()+' ・ 原作者：'+s.author+(s.revisedBy?' ・ 改編：'+s.revisedBy:''));
  if(share){
   const star=btn('☆ 存到我的筆記',async()=>{
    if(!current()?.code){say(status,'收藏會存在帳號裡：先登入或建立帳號，再回這個連結。');status.append(' ',authLink());return;}
    star.disabled=true;
    try{const r=await api('note-shares/'+share+'/save','POST');star.textContent='★ 已收藏';star.onclick=()=>location.assign(href('note',r.note.id));say(status,'已另存「'+r.note.title+'」，不會覆蓋其他筆記。');status.append(' ',noteLink(r.note));}
    catch(e){say(status,e.message,true)}finally{star.disabled=false;}
   },true);h.append(star);
   if(current()?.code)api('saved-note-shares').then(({notes})=>{const x=notes.find(n=>n.source===share);if(x){star.textContent='★ 已收藏';star.onclick=()=>location.assign(href('note',x.id));}}).catch(()=>{});
  }else h.append(btn('改名',()=>{const d=dialog('改筆記名稱'),i=el('input'),l=el('label','名稱'),feedback=el('p',null,'rns-status');i.maxLength=100;i.value=s.title;l.append(i);d.append(l,btn('儲存',async()=>{try{const r=await api('saved-note-shares/'+id,'PATCH',{title:i.value});h.querySelector('h1').textContent=r.title;document.title=r.title+'｜Raid Notes';d.close();say(status,'已改名，原署名不變。');}catch(e){say(feedback,e.message,true)}},true),feedback);d.showModal();i.select();}));
  const section=el('section',null,'group rns-native-group');
  section.append(el('h2','時間軸','gtitle'),el('p',share?'這是作者分享的唯讀版本，不會變更你原有的筆記。':'這是你的私人收藏；個人加註只有你看得到。','rns-muted'));
  section.append(s.rows.length?renderRows(s.rows,id?s:null,true):el('p','這份筆記沒有時間軸條目。'));
  main.replaceChildren(h,section);h.after(status);say(status,'');
 }catch(e){say(status,e.message,true);if(e.status===401)status.append(' ',authLink());}
}
if(window.RaidNoteSnapshot||$('#rnsMain')){
 if(!config.demo&&!new URLSearchParams(location.search).has('mine')&&!location.pathname.endsWith('/timeline-notes.html')){const shelfLink=el('a','我的筆記','rns-rail rn-ui-button rn-ui-secondary');shelfLink.href='note-share.html?mine=1';document.body.append(shelfLink);}
 if(window.RaidNoteSnapshot){
   const anchor=$('#edit-btn');if(anchor){const b=btn('分享連結',compose);b.id='rn-share-link';b.classList.add('rns-share-entry');anchor.after(b);}
 }else view();
}
})();
