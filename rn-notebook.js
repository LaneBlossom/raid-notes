/* 時間軸筆記：同一個副本可以有多份（批次 2 儲存層＋批次 3 本機多份）。
   - 頁面前綴 RN_PK（例如 m1sb-）放頁面偏好：view、span、mode…
   - 筆記內容放在 RN_NK：custom、img、setup、tpl、role、mt、import-undo。
     第一份筆記 RN_NK＝頁面前綴（舊資料不搬）；之後新增的是 nb<id>-，網址 <頁>.html?n=<id>。
   - 本機索引 rn-notebook＝{v:1,notes:{<id>:{page,title,created}}}，這裡是唯一寫入的地方。
     遇到比自己新的版本（v>1）只讀不寫，請使用者重新整理。
   - 功能開關（登記在這裡）：multinote，預設開；localStorage rn-flag-multinote=0 關掉（止血用）。
     關掉時 ?n= 會被忽略並提示，第一份照常可用，nb 資料不刪。
   這支在 <head> 同步載入：頁面引擎讀 localStorage 之前就要決定好 RN_NK。 */
(function(){
'use strict';
var RN=window.RNNote=window.RNNote||{};
var IK='rn-notebook',ID=/^[a-z0-9]{4,16}$/;
function get(k){try{return localStorage.getItem(k)}catch(e){return null}}
RN.on=get('rn-flag-multinote')!=='0';
RN.keyOf=function(id){return 'nb'+id+'-'};
RN.idOf=function(key){var m=/^nb([a-z0-9]{4,16})-$/.exec(key||'');return m?m[1]:null};

function readIdx(){
  var j=null;try{j=JSON.parse(get(IK)||'null')}catch(e){}
  if(!j||typeof j!=='object')return {v:1,notes:{}};
  if(+j.v>1)return {v:+j.v,notes:j.notes&&typeof j.notes==='object'?j.notes:{},newer:true};
  var notes={};if(j.notes&&typeof j.notes==='object')for(var id in j.notes){var m=j.notes[id];if(ID.test(id)&&m&&typeof m.page==='string')notes[id]={page:m.page,title:String(m.title||'').slice(0,40),created:+m.created||0}}
  return {v:1,notes:notes};
}
function writeIdx(x){
  if(x.newer)throw Error('這台的筆記清單是新版網站存的，請重新整理頁面再試。');
  localStorage.setItem(IK,JSON.stringify({v:1,notes:x.notes}));
}
RN.all=function(){var x=readIdx(),out=[];for(var id in x.notes)out.push(Object.assign({id:id,key:RN.keyOf(id)},x.notes[id]));
  out.sort(function(a,b){return a.created-b.created});return out};
RN.list=function(page){return RN.all().filter(function(n){return n.page===page})};
RN.meta=function(id){return readIdx().notes[id]||null};
RN.rename=function(key,title){var id=RN.idOf(key),x=readIdx();if(!id||!x.notes[id])throw Error('找不到這份筆記。');
  x.notes[id].title=String(title).trim().slice(0,40);writeIdx(x);dispatchEvent(new Event('rn-notes-changed'));return x.notes[id].title};
// 同步拉下來的其他份：補進索引（保留這台原本的建立時間）
RN.put=function(id,m){if(!ID.test(id)||!m||typeof m.page!=='string')return;var x=readIdx();if(x.newer)return;var o=x.notes[id]||{created:Date.now()};
  x.notes[id]={page:m.page,title:String(m.title||o.title||'').slice(0,40),created:o.created};writeIdx(x)};
RN.forget=function(key){var id=RN.idOf(key);if(!id)return;var x=readIdx();if(!x.notes[id])return;delete x.notes[id];writeIdx(x)};
// 預設名稱：「副本代號 筆記 n」，n 取同副本下一個沒用過的號碼（第一份算 1）
RN.nextTitle=function(page,code){var used={};RN.list(page).forEach(function(n){var m=/ 筆記 (\d+)$/.exec(n.title);if(m)used[m[1]]=1});
  for(var i=2;;i++)if(!used[i])return code+' 筆記 '+i};
function rid(){var s='';var a=new Uint8Array(8);crypto.getRandomValues(a);for(var i=0;i<8;i++)s+='abcdefghijklmnopqrstuvwxyz0123456789'[a[i]%36];return s}
function idb(){return new Promise(function(ok,no){var q=indexedDB.open('raid-notes',1);q.onupgradeneeded=function(){if(!q.result.objectStoreNames.contains('imgs'))q.result.createObjectStore('imgs')};q.onsuccess=function(){ok(q.result)};q.onerror=function(){no(q.error)}})}
function idbDo(fn){return idb().then(function(d){return new Promise(function(ok,no){var t=d.transaction('imgs','readwrite'),r=fn(t.objectStore('imgs'));t.oncomplete=function(){d.close();ok(r&&r.result)};t.onerror=t.onabort=function(){d.close();no(t.error)}})})}
RN.imgs=function(key){return idbDo(function(st){return st.get(key+'img')})};
/* 新增一份：先寫內容和圖片，最後才寫進索引；中途失敗就收掉，不留半份 */
RN.create=function(o){
  var x=readIdx();if(x.newer)return Promise.reject(Error('這台的筆記清單是新版網站存的，請重新整理頁面再試。'));
  var id;do{id=rid()}while(x.notes[id]||get(RN.keyOf(id)+'custom'));
  var key=RN.keyOf(id),parts={custom:JSON.stringify(o.custom||{v:1,party:{},rows:{},press:{},notes:{},pos:{},tags:{}}),mt:String(Date.now())};
  if(o.setup)parts.setup=o.setup;if(o.tpl)parts.tpl=o.tpl;if(o.role)parts.role=o.role;
  function undo(){for(var p in parts)try{localStorage.removeItem(key+p)}catch(e){}}
  try{for(var p in parts)localStorage.setItem(key+p,parts[p])}catch(e){undo();return Promise.reject(Error('這台的瀏覽器空間不夠，沒有新增。'))}
  var hasImg=o.imgs&&Object.keys(o.imgs).length;
  return (hasImg?idbDo(function(st){st.put(o.imgs,key+'img')}):Promise.resolve()).then(function(){
    x=readIdx();x.notes[id]={page:o.page,title:String(o.title||'').slice(0,40),created:Date.now()};writeIdx(x);
    dispatchEvent(new Event('rn-notes-changed'));return id;
  },function(){undo();throw Error('圖片存不進這台的瀏覽器，沒有新增。')});
};

/* 分享（S1）：打開別人的分享連結，看到的就是這個副本的筆記頁，內容先放在暫存位置 rnshare-。
   可以直接改；按「另存成我的筆記」才會變成新的一份（nb<id>-），不會蓋掉原本的筆記。
   同一個連結再打開，暫存裡還沒另存的修改還在；換一個連結就清掉重來。
   分享視窗的「在新分頁打開」用 rnprev-，內容由分享視窗先寫進 rn-share-preview。 */
var UUID=/^[a-f0-9]{36}$/,SHARE_PARTS=['custom','setup','tpl','role','mt','import-undo','src','loaded'];
function setK(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}
function clearScratch(sk){SHARE_PARTS.forEach(function(p){setK(sk+p,null)})}
function nativeCustom(c){c=c||{};var o={v:1,party:{},rows:{},press:{},notes:{},pos:{},tags:{}};
  ['party','rows','press','pos','tags'].forEach(function(k){if(c[k]&&typeof c[k]==='object'&&!Array.isArray(c[k]))o[k]=c[k]});
  if(typeof c.strat==='string')o.strat=c.strat;return o}
RN.nativeCustom=nativeCustom;
function bootShare(q){
  var sh=q.get('share'),sv=q.get('saved');
  if(sh==='preview'){
    var pv=null;try{pv=JSON.parse(get('rn-share-preview')||'null')}catch(e){}
    clearScratch('rnprev-');window.RN_NK='rnprev-';RN.share={preview:true,data:pv};
    if(pv&&pv.native){setK('rnprev-custom',JSON.stringify(nativeCustom(pv.native.custom)));setK('rnprev-setup','party');setK('rnprev-tpl','blank')}
    return true;
  }
  if(!UUID.test(sh||sv||''))return false;
  var src=(sh?'share:':'saved:')+(sh||sv);
  window.RN_NK='rnshare-';RN.share={kind:sh?'share':'saved',id:sh||sv,src:src};
  if(get('rnshare-src')!==src){clearScratch('rnshare-');setK('rnshare-src',src);setK('rnshare-setup','party');setK('rnshare-tpl','blank')}
  return true;
}
RN.boot=function(pk,info){
  window.RN_PK=pk;window.RN_NK=pk;RN.page={k:pk,c:info&&info.c||'',n:info&&info.n||''};
  var q=new URLSearchParams(location.search);if(q.has('demo'))return;
  if(RN.on&&bootShare(q))return;
  if(!q.has('n'))return;
  var id=q.get('n'),m=RN.on&&ID.test(id)?readIdx().notes[id]:null;
  if(m&&m.page===pk){window.RN_NK=RN.keyOf(id);RN.cur=Object.assign({id:id,key:RN.keyOf(id)},m)}
  else RN.missing=id||'?';
};
RN.firstTitle=function(){var p=RN.page,o=get('rn-note-sync-owner')||'device';return get('rn-note-title:'+o+':'+p.k)||(p.c+' '+p.n).trim()};
RN.title=function(){return RN.cur?RN.cur.title||RN.page.c+' 筆記':RN.firstTitle()};

/* ---------- 筆記頁：工具列「筆記：<名稱> ▾」 ---------- */
function mk(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}
function btn(t,fn,c){var b=mk('button',c,t);b.type='button';b.onclick=fn;return b}
function dlg(title){var d=mk('dialog','rnb-dialog'),h=mk('div','rnb-head'),hd=mk('h2',null,title);hd.id='rnn-h-'+rid();
  h.append(hd,btn('關閉',function(){d.close()},'rnb-btn'));d.setAttribute('aria-labelledby',hd.id);d.append(h);document.body.append(d);
  d.addEventListener('close',function(){d.remove()},{once:true});return d}
function ago(t){if(!t)return '';var s=(Date.now()-t)/1000;return s<90?'剛剛改過':s<3600?Math.round(s/60)+' 分鐘前改過':s<86400?Math.round(s/3600)+' 小時前改過':Math.round(s/86400)+' 天前改過'}
function urlOf(id){return location.pathname.split('/').pop()+(id?'?n='+id:'')}
function editing(){var e=document.getElementById('edit-btn');return e&&e.getAttribute('aria-pressed')==='true'}
function say(t){try{toastMsg(t,2600)}catch(e){}}

function ui(){
  var share=document.getElementById('rn-share-link');
  if(!window.RN_PK||!share||!RN.page||document.getElementById('rnn-btn')||(window.RaidNoteShareConfig||{}).demo||RN.share)return;
  var p=RN.page,wrap=mk('span','rnb-wrap rnn-wrap');
  var mb=btn('',function(){toggle(menu.hidden)},'rns-share-entry rnb-menu-btn rnn-btn');mb.id='rnn-btn';
  mb.setAttribute('aria-haspopup','menu');mb.setAttribute('aria-expanded','false');mb.setAttribute('aria-controls','rnn-menu');
  function label(){var t=RN.title();mb.textContent='';mb.append(mk('span','rnn-lab','筆記：'),mk('b',null,t),document.createTextNode(' ▾'));mb.setAttribute('aria-label','目前的筆記：'+t+'。切換、新增或改名')}
  var menu=mk('div','rnb-menu rnn-menu');menu.id='rnn-menu';menu.setAttribute('role','menu');menu.setAttribute('aria-label','這個副本的筆記');menu.hidden=true;
  function item(t,sub,fn,cur){var b=btn('',function(){toggle(false);fn()});b.setAttribute('role',cur?'menuitemradio':'menuitem');if(cur!=null)b.setAttribute('aria-checked',String(!!cur));b.tabIndex=-1;
    b.append(mk('span',null,(cur?'✓ ':'')+t));if(sub)b.append(mk('small',null,sub));return b}
  function fill(){
    menu.textContent='';menu.append(mk('div','rnn-head',p.c+' 的筆記'));
    var first=+get(p.k+'mt')||0;
    menu.append(item(RN.firstTitle(),first?ago(first):'第一份',function(){if(RN.cur)location.href=urlOf()},!RN.cur));
    RN.list(p.k).forEach(function(n){var t=+get(n.key+'mt')||n.created;
      menu.append(item(n.title||p.c+' 筆記',ago(t)+(get('rn-note-sync-owner')?'':'・僅此裝置'),function(){if(!RN.cur||RN.cur.id!==n.id)location.href=urlOf(n.id)},!!RN.cur&&RN.cur.id===n.id))});
    menu.append(mk('div','rnn-sep'));
    menu.append(item('＋ 新增一份','保留隊伍職業，減傷和筆記從空白開始',function(){make(false)}),
      item('複製這份','連同圖片複製成新的一份',function(){make(true)}),
      item('改名…','目前：'+RN.title(),rename),
      item('刪除這份…',RN.cur?'刪除後回到第一份':'第一份會回到尚未編輯',remove));
  }
  var items=function(){return [].slice.call(menu.querySelectorAll('[role^=menuitem]'))};
  function toggle(on){if(on)(matchMedia('(max-width:650px)').matches?document.body:wrap).append(menu);
    menu.hidden=!on;mb.setAttribute('aria-expanded',String(on));if(on){fill();var l=items(),c=l.filter(function(b){return b.getAttribute('aria-checked')==='true'})[0]||l[0];c&&c.focus()}}
  menu.addEventListener('keydown',function(e){var l=items(),i=l.indexOf(document.activeElement);
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();var n=l[(i+(e.key==='ArrowDown'?1:l.length-1))%l.length];n&&n.focus()}
    else if(e.key==='Home'){e.preventDefault();l[0]&&l[0].focus()}else if(e.key==='End'){e.preventDefault();l[l.length-1]&&l[l.length-1].focus()}
    else if(e.key==='Tab')toggle(false)});
  document.addEventListener('click',function(e){if(!menu.hidden&&!wrap.contains(e.target)&&!menu.contains(e.target))toggle(false)});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!menu.hidden){toggle(false);mb.focus()}});

  function make(copy){
    if(editing()){say('請先按「儲存並結束編輯」，再新增筆記。');return}
    var c=typeof custom!=='undefined'?custom:null,base=c?JSON.parse(JSON.stringify(c)):null,nk=window.RN_NK;
    var o={page:p.k,title:RN.nextTitle(p.k,p.c),setup:get(nk+'setup')};
    if(copy){o.custom=base;o.tpl=get(nk+'tpl');o.role=get(nk+'role')}
    else o.custom={v:1,party:base&&base.party||{},rows:{},press:{},notes:{},pos:{},tags:{}};
    (copy?RN.imgs(nk).catch(function(){return null}):Promise.resolve(null)).then(function(imgs){o.imgs=imgs;return RN.create(o)})
      .then(function(id){try{sessionStorage.setItem('rn-note-made',JSON.stringify({id:id,copy:!!copy,from:RN.title()}))}catch(e){}location.href=urlOf(id)},
        function(e){say(e.message)});
  }
  function rename(){
    var d=dlg('筆記改名'),f=mk('form'),lab=mk('label',null,'名稱'),inp=mk('input'),err=mk('p','rnb-err');
    inp.value=RN.title();inp.maxLength=40;inp.required=true;inp.autocomplete='off';inp.style.cssText='display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:8px 10px;font:inherit;border-radius:8px';
    lab.append(inp);var a=mk('div','rnb-acts'),ok=mk('button','rnb-btn rnb-primary','儲存名稱');ok.type='submit';a.append(ok,btn('取消',function(){d.close()},'rnb-btn'));
    f.append(lab,mk('p','rnb-muted','只用來在清單裡分辨，不會影響內容。'),err,a);
    f.onsubmit=function(e){e.preventDefault();var t=inp.value.trim();if(!t){err.textContent='名稱不能空白。';inp.focus();return}
      try{if(RN.cur){RN.cur.title=RN.rename(RN.cur.key,t)}else{localStorage.setItem('rn-note-title:'+(get('rn-note-sync-owner')||'device')+':'+p.k,t.slice(0,40));dispatchEvent(new Event('rn-notes-changed'))}
        d.close();label();say('已改名為「'+t+'」')}catch(x){err.textContent=x.message}};
    d.append(f);d.addEventListener('close',function(){mb.focus()});d.showModal();inp.select();
  }
  function remove(){
    var d=dlg('刪除「'+RN.title()+'」'),err=mk('p','rnb-err'),others=RN.list(p.k).length;
    d.append(mk('p',null,RN.cur?'這份的減傷、筆記和圖片會從這台刪除，刪除後回到這個副本的第一份。':'第一份的減傷、筆記和圖片會刪除，這一頁回到尚未編輯。'+(others?'其他 '+others+' 份不受影響。':'')),
      mk('p','rnb-muted','已分享出去的版本不受影響。刪除前想留一份，可以先用「⋯ 備份與還原」下載備份檔。'),err);
    var a=mk('div','rnb-acts'),go=btn('刪除這份',function(){
      if(typeof window.RaidNoteDelete!=='function'){err.textContent='刪除功能還沒載入好，請稍後再試。';return}
      go.disabled=true;window.RaidNoteDelete(window.RN_NK).then(function(){location.href=urlOf()},function(x){go.disabled=false;err.textContent=x.message})},'rnb-btn rnb-danger');
    a.append(go,btn('取消',function(){d.close()},'rnb-btn'));d.append(a);d.addEventListener('close',function(){if(document.body.contains(mb))mb.focus()});d.showModal();a.lastChild.focus();
  }
  label();wrap.append(mb);
  var bar=share.parentElement;bar.insertBefore(wrap,bar.firstChild);
  // 網址指定的那份找不到
  if(RN.missing){var w=mk('div','rnb-warn rnn-missing');w.setAttribute('role','status');
    w.append(mk('p',null,RN.on?'找不到網址裡的那份筆記（可能是在別台裝置建立、或已經刪除）。現在顯示的是這個副本的第一份。':'多份筆記暫時關閉，現在顯示的是這個副本的第一份；其他份的內容都還在這台。'));
    bar.parentElement.insertBefore(w,bar)}
  // 剛新增或複製
  try{var made=JSON.parse(sessionStorage.getItem('rn-note-made')||'null');if(made&&RN.cur&&made.id===RN.cur.id){sessionStorage.removeItem('rn-note-made');
    say(made.share?'已另存成「'+RN.title()+'」，原本的筆記沒有變動':made.copy?'已複製「'+made.from+'」成「'+RN.title()+'」':'已新增「'+RN.title()+'」')}}catch(e){}
}
/* ---------- 分享連結打開的頁面（S1） ---------- */
// 後端位址：全站同一段規則（api/tests/api-root.test.mjs）。本機沒設 raid-notes-api 時是空字串＝不連後端
function apiRoot(){return /*rn-api-root*/(()=>{let o='';try{o=localStorage.getItem('raid-notes-api')||''}catch{}const h=location.hostname;return o.replace(/\/+$/,'')||(h===''||h==='localhost'||h.endsWith('.localhost')||h==='[::1]'||/^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)?'':'https://raid-notes-api.laneblossom-dev.workers.dev')})()}
function me(){try{return JSON.parse(get('raid-notes-sched')||'null').me||null}catch(e){return null}}
function fetchShare(sh){
  var a=me(),path=sh.kind==='share'?'note-shares/':'saved-note-shares/';
  var root=apiRoot();
  if(!root)return Promise.reject(Object.assign(Error('本機預覽未連後端，讀不到這份分享。'),{status:0}));
  if(sh.kind==='saved'&&!(a&&a.code))return Promise.reject(Object.assign(Error('收藏會存在帳號裡：先登入或建立帳號，再回這個連結。'),{status:401}));
  return fetch(root+'/api/'+path+sh.id,{headers:a&&a.code?{Authorization:'Bearer '+a.code}:{},cache:'no-store',referrerPolicy:'no-referrer'})
    .catch(function(){throw Error('連不上伺服器，請確認網路後再試。')})
    .then(function(r){return r.json().catch(function(){return null}).then(function(j){if(!r.ok||!j)throw Object.assign(Error(j&&j.error||'暫時讀不到這份分享，請稍後再試。'),{status:r.status});return j})});
}
function imgsOf(rows){var out={};(rows||[]).forEach(function(r){var l=(r.images||[]).filter(function(x){return /^data:image\/(?:png|jpeg|webp);base64,/.test(x)});if(l.length){try{out[decodeURIComponent(r.id)]=l.slice(0,8)}catch(e){}}});return out}
function pageOf(k){var m=window.RN_CODE_PAGES||{};for(var c in m)if(m[c].k===k)return m[c];return null}
function shareUI(){
  var sh=RN.share,share=document.getElementById('rn-share-link');
  if(!sh||!share||document.getElementById('rnn-share')||typeof saveCustom!=='function')return;
  var bar=share.parentElement,box=mk('section','rnn-share');box.id='rnn-share';box.setAttribute('aria-labelledby','rnn-share-h');
  var h=mk('h2',null,sh.preview?'預覽：對方打開連結會看到這個畫面':'正在讀取分享的筆記…');h.id='rnn-share-h';
  var p=mk('p'),acts=mk('div','rnb-acts'),st=mk('p','rnb-err');st.setAttribute('role','status');
  box.append(h,p,acts,st);bar.parentElement.insertBefore(box,bar);
  var ready=typeof rnShareImagesReady!=='undefined'?rnShareImagesReady:Promise.resolve();
  function show(c,imgs){custom=c;NIMG=imgs||{};try{applyAssign()}catch(e){}render()}
  if(sh.preview){
    var pv=sh.data;
    if(!pv||!pv.native){p.textContent='這個預覽已經過期。請回到原本的分頁，在分享視窗再按一次「在新分頁打開」。';return}
    p.textContent='私人筆記文字不會分享'+(pv.images?'；勾選的圖片會一起分享':'')+'。這個分頁只是預覽，在這裡改了不會存。';
    ready.then(function(){show(nativeCustom(pv.native.custom),pv.images||{})});
    acts.append(btn('關閉預覽',function(){window.close();setTimeout(function(){location.replace(location.pathname.split('/').pop())},300)},'rnb-btn'));
    return;
  }
  var mine=location.pathname.split('/').pop();
  fetchShare(sh).then(function(s){
    if(!s.native){h.textContent='這份分享是舊格式';p.textContent='舊格式的分享沒辦法直接在筆記頁打開，可以先看唯讀版。';
      var v=mk('a','rnb-btn rnb-primary','看唯讀版');v.href='note-share.html?'+(sh.kind==='share'?'share=':'note=')+sh.id+'&view=1';acts.append(v);return}
    if(s.native.page!==window.RN_PK){var t=pageOf(s.native.page);h.textContent='這份分享是別的副本的筆記';p.textContent='';
      if(t){var go=mk('a','rnb-btn rnb-primary','到「'+t.name.replace(/\s*空白筆記$/,'')+'」打開');go.href=t.h+'?'+(sh.kind==='share'?'share=':'saved=')+sh.id;acts.append(go)}return}
    var title=String(s.title||RN.page.c+' 筆記').slice(0,40),who=s.author?s.author+(s.revisedBy?'（'+s.revisedBy+' 改編）':'')+' 分享的筆記':'別人分享的筆記';
    h.textContent='「'+title+'」';
    p.textContent=who+'，已經帶進來了，可以直接改。按「另存成我的筆記」會存成新的一份，不會蓋掉你原本的筆記；還沒另存的修改先留在這台，下次打開同一個連結還在。';
    var save=btn('另存成我的筆記',function(){
      if(editing()){var d=document.getElementById('ed-done');d&&d.click()}
      save.disabled=true;st.textContent='';
      var t=title,n=2,used=RN.list(window.RN_PK).map(function(x){return x.title});while(used.indexOf(t)>=0)t=title.slice(0,34)+'（'+(n++)+'）';
      ready.then(function(){return RN.create({page:window.RN_PK,title:t,custom:JSON.parse(JSON.stringify(custom)),setup:get('rnshare-setup')||'party',tpl:'blank',role:get('rnshare-role'),imgs:NIMG})})
        .then(function(id){clearScratch('rnshare-');try{sessionStorage.setItem('rn-note-made',JSON.stringify({id:id,from:title,share:1}))}catch(e){}location.href=mine+'?n='+id},
          function(e){save.disabled=false;st.textContent=e.message})},'rnb-btn rnb-primary');
    var leave=mk('a','rnb-btn','不存，回到我的筆記');leave.href=mine;
    leave.onclick=function(){clearScratch('rnshare-')};
    var ro=mk('a','rnb-link','看唯讀版');ro.href='note-share.html?'+(sh.kind==='share'?'share=':'note=')+sh.id+'&view=1';
    acts.append(save,leave,ro);
    if(get('rnshare-loaded')!==sh.src)ready.then(function(){show(nativeCustom(s.native.custom),imgsOf(s.rows));saveCustom();
      if(Object.keys(NIMG).length&&typeof imgSave==='function')imgSave().catch(function(){});setK('rnshare-loaded',sh.src)});
    // 結束編輯時提醒：改好的內容要另存才會變成自己的
    var eb=document.getElementById('edit-btn'),was=editing();if(eb)new MutationObserver(function(){var now=editing(),left=was&&!now;was=now;if(left&&document.body.contains(box)){box.classList.remove('rnn-flash');void box.offsetWidth;box.classList.add('rnn-flash');say('改好了嗎？按「另存成我的筆記」才會存成你的筆記。')}}).observe(eb,{attributes:true,attributeFilter:['aria-pressed']});
  },function(e){h.textContent='打不開這份分享';p.textContent=e.message+(e.status===404?'。你原本的筆記沒有變動。':'');
    var back=mk('a','rnb-btn','回到我的筆記');back.href=mine;acts.append(back)});
}
RN.ui=function(){ui();shareUI()};
// 分享按鈕由 rn-note-share.js 產生；它出現後才放得進工具列
function later(){setTimeout(RN.ui,0)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',later);else later();
addEventListener('load',later);
})();
