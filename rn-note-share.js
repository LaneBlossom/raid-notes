(()=>{
'use strict';
const $=s=>document.querySelector(s), el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;if(cls)n.className=cls;return n};
const config=window.RaidNoteShareConfig||{};
const root=location.hostname==='127.0.0.1'||location.hostname==='localhost'?'http://127.0.0.1:8765':'https://raid-notes-api.laneblossom-dev.workers.dev';
const current=()=>{try{return JSON.parse(localStorage.getItem('raid-notes-sched')||'null')?.me??null}catch{return null}};
const returnURL=()=>location.pathname.split('/').pop()+location.search+location.hash;
const href=(which,id)=>'note-share.html?'+new URLSearchParams({[which]:id});
const btn=(t,fn,primary=false)=>{const n=el('button',t,primary?'rns-primary':null);n.type='button';n.onclick=fn;return n};
function say(node,t,error=false){node.textContent=t;node.classList.toggle('rns-error',error);}
async function api(path,method='GET',body){
 const a=current(), r=await fetch(root+'/api/'+path,{method,headers:{...(a?.code?{Authorization:'Bearer '+a.code}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',referrerPolicy:'no-referrer'});
 const data=await r.json().catch(()=>null);if(!r.ok||!data)throw Object.assign(new Error(data?.error||'暫時無法讀取筆記，請稍後再試。'),{status:r.status});return data;
}
function authLink(){const e=el('a','到個人設定登入');e.href='me.html#login';return e}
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
async function shelf(target=null){
 const d=target||dialog('我的筆記','rns-shelf'),status=el('p','讀取中…','rns-status');status.setAttribute('role','status');d.append(status);if(!target)d.showModal();
 if(!current()?.code){say(status,'登入同步碼後，可以跨裝置找回收藏。');d.append(authLink());return}
 try{
   const {notes}=await api('saved-note-shares');status.textContent='';
   const rows=notes.slice().sort((a,b)=>Number(b.duty===config.duty)-Number(a.duty===config.duty));
   if(!rows.length)say(status,'還沒有收藏。打開分享連結，點頁首的星星即可另存。');
   const list=el('ul',null,'rns-list');
   rows.forEach(n=>{const li=el('li');li.append(noteLink(n),el('small',n.duty.toUpperCase()+' ・ '+n.author));list.append(li)});d.append(list);
   const mg=el('details');mg.append(el('summary','管理我發出的連結'));let loaded=false;
   mg.addEventListener('toggle',async()=>{if(!mg.open||loaded)return;loaded=true;
    try{const all=await api('note-shares');if(!all.shares.length){mg.append(el('p','目前沒有分享中連結。'));return}
    for(const s of all.shares){const r=el('div',null,'rns-line');const link=el('a',s.title);link.href=href('share',s.id);
    const x=btn('關閉連結',async()=>{const question=dialog('關閉這個分享連結？');question.append(el('p','已收藏的副本不受影響。'),btn('確定關閉',async()=>{try{await api('note-shares/'+s.id,'DELETE');question.close();r.remove();say(status,'分享連結已關閉。')}catch(e){say(status,e.message,true)}},true));question.showModal()});r.append(link,x);mg.append(r);}
    }catch(e){mg.append(el('p',e.message,'rns-error'));}});
   d.append(mg);
 }catch(e){say(status,e.message,true)}
}
function toJpeg(url){return new Promise((resolve,reject)=>{
 const im=new Image();im.onerror=()=>reject(Error('有圖片無法讀取，請取消帶圖再分享。'));
 im.onload=()=>{const c=document.createElement('canvas'),p=c.getContext('2d');
 for(const m of [1200,1000,800,640,480]){
   const k=Math.min(1,m/Math.max(im.width,im.height));c.width=Math.max(1,Math.round(im.width*k));c.height=Math.max(1,Math.round(im.height*k));p.fillStyle='#fff';p.fillRect(0,0,c.width,c.height);p.drawImage(im,0,0,c.width,c.height);
   for(const quality of [.82,.72,.60,.5]){const data=c.toDataURL('image/jpeg',quality);if(data.length<=300000)return resolve(data);}
 }reject(Error('圖片還是太大，請先縮小再分享。'));};im.src=url;});
}
async function compose(){
 const d=dialog('分享連結'),stat=el('p',null,'rns-status');stat.setAttribute('role','status');d.append(stat);d.showModal();if(config.demo)dispatchEvent(new Event('rn-share-dialog'));
 const a=config.demo?null:current();if(!config.demo&&!a?.code){say(stat,'先登入並在個人設定填好遊戲 ID，才會有正確的作者署名。');d.append(authLink());return;}
 let profile;try{profile=config.demo?{author:'示範作者'}:await api('note-shares/profile')}catch(e){say(stat,e.message,true);return;}
 if(!profile.author){say(stat,'先在個人設定填好遊戲 ID，才會有正確的作者署名。');d.append(authLink());return;}
 let rows;try{rows=await window.RaidNoteSnapshot()}catch{say(stat,'無法讀取這份時間軸，請重新整理。',true);return;}
 if(!d.open)return;
 const form=el('form'),label=el('label','筆記名稱'),title=el('input'),info=el('p','作者：'+profile.author+'（來自個人設定，發布後固定）','rns-muted'), check=el('label',null,'rns-check'), photos=el('input'),note=el('p','知道連結的人都能看。私人筆記文字不會分享；勾選的圖片會隨這份快照發出。','rns-muted');
 title.maxLength=100;title.required=true;title.value=document.title.split('｜')[0].trim().slice(0,100);label.append(title);
 const count=rows.reduce((n,r)=>n+r.images.length,0);
 photos.type='checkbox';photos.checked=true;photos.disabled=!count;check.append(photos,document.createTextNode('帶上目前筆記的圖片'+(count?'（'+count+' 張）':'（目前沒有圖片）')));
 const preview=el('details');preview.append(el('summary','預覽對方會看到的內容'));
 const paint=()=>{const old=preview.querySelector('.rns-timeline');old?.remove();preview.append(renderRows(rows.map(r=>({...r,images:photos.checked?r.images:[]}))))};photos.onchange=()=>{if(preview.open)paint()};preview.ontoggle=()=>{if(preview.open)paint()};
 const submit=el('button',config.demo?'模擬發布':'確認發布','rns-primary');submit.type='submit';form.append(label,info,check,note,preview,submit);stat.before(form);
 form.onsubmit=async event=>{
   event.preventDefault();if(submit.disabled)return;
   if(config.demo){say(stat,'示範完成，沒有建立正式連結。隊友收到連結，點開就能看到含圖片的唯讀時間軸；按星星會另存一份，不會蓋掉原有筆記。');return;}if(photos.checked&&count>8){say(stat,'最多 8 張圖。可取消帶圖，或先減少要發出的圖片。',true);return;}
   submit.disabled=true;say(stat,'準備分享連結…');
   dispatchEvent(new CustomEvent('rn-flow',{detail:{flow:'note_share',phase:'started'}}));
   try{
    const payload=await Promise.all(rows.map(async r=>({...r,images:photos.checked?await Promise.all(r.images.map(toJpeg)):[]})));
    const r=await api('note-shares','POST',{title:title.value,duty:config.duty,rows:payload,...(config.teamId?{teamId:config.teamId}:{})});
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
async function view(){
 const main=$('#rnsMain');if(!main)return;
 const q=new URLSearchParams(location.search),share=q.get('share'),id=q.get('note'),status=$('#rnsStatus');
 document.body.classList.add('rns-view');
 if(q.has('mine')&&!share&&!id){
  const title='我的筆記';
  document.title=title+'｜Raid Notes';
  status.remove();
  const account=el('section'),other=el('details',null,'rns-notes-secondary'),localNotes=el('div',null,'mn-body');
  account.append(el('h2','帳號收藏'));
  localNotes.setAttribute('data-rn-local-notes','');other.append(el('summary','本機與團隊筆記'),localNotes);
  main.append(titleHeader(title,'用同一帳號登入，就能在不同裝置找回收藏。'),account,other);
  dispatchEvent(new Event('rn-shelf-ready'));
  return shelf(account);
 }

 if(!share&&!id){say(status,'請打開隊友給你的分享連結，或從「我的筆記」挑一份。');return}
 if(!/^[a-f0-9]{36}$/.test(share||id)){say(status,'筆記連結格式不正確。',true);return;}
 if(id&&!current()?.code){say(status,'登入後才看得到你的收藏。');main.append(authLink());return;}
 try{
  const authorized=current();
  const s=await api((share?'note-shares/':'saved-note-shares/')+(share||id));
  if(!share&&!['demo','tour','preview','qa','noStats'].some(k=>q.has(k))&&authorized?.code&&/^[a-zA-Z0-9_-]{1,128}$/.test(authorized.id||'')&&current()?.code===authorized.code&&current()?.id===authorized.id){
   const k='rn-resume:acct:'+authorized.id;
   try{const previous=JSON.parse(localStorage.getItem(k)||'{}');localStorage.setItem(k,JSON.stringify({views:previous.views||{},saved:{id,title:s.title}}));}catch{}
  }
  document.title=s.title+'｜Raid Notes';const h=titleHeader(s.title,s.duty.toUpperCase()+' ・ 原作者：'+s.author+(s.revisedBy?' ・ 改編：'+s.revisedBy:''));
  if(share){
   const star=btn('☆ 存到我的筆記',async()=>{
    if(!current()?.code){say(status,'先登入，再回這個連結收藏。');status.append(' ',authLink());return;}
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
 if(!config.demo){const shelfButton=btn('我的筆記',()=>shelf());shelfButton.classList.add('rns-rail');document.body.append(shelfButton);}
 if(window.RaidNoteSnapshot){
   const anchor=$('#edit-btn');if(anchor){const b=btn('分享連結',compose);b.id='rn-share-link';b.classList.add('rns-share-entry');anchor.after(b);}
 }else view();
}
})();
