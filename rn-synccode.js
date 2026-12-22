// 「請把同步碼存好」卡片：me.html（固定團的個人設定）和揪團頁共用同一個元件。
//   const ui=RNSyncCode.mount(host,{me:()=>({id,code,prof}), ackKey:id=>'raid-notes-sched:backup-ack:'+id, google:'me.html#googleLoginBox'});
//   ui.refresh()           // 依目前帳號重畫：沒帳號、Google 登入、已按「我已存好」時隱藏
//   ui.open({focus:true})  // 不管有沒有按過都打開（帳號選單的「存碼提醒」、剛建好帳號時）
//   RNSyncCode.ack(id)     // 記為已存好（例如剛用同步碼登入，代表手上有碼）
// 不是對話框：放在頁面裡，不擋其他操作；只有「我已存好」能收起來。同步碼預設遮住，按「顯示」才看得到（畫面分享時不外洩）。
(function(){
'use strict';
if(window.RNSyncCode)return;
const KEY='raid-notes-sched';
const isGoogle=c=>typeof c==='string'&&/^rnG\.[A-Za-z0-9_-]{43}$/.test(c);
const defMe=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'null')?.me||null}catch{return null}};
const defAck=id=>KEY+':backup-ack:'+id;
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const CSS='.rn-sc{scroll-margin-top:84px;margin:0 0 16px;padding:15px 18px;border:2px solid #c47d22;border-left-width:5px;border-radius:8px;background:color-mix(in srgb,#e6a940 22%,var(--panel,#fff));color:var(--fg,inherit)}'
 +'.rn-sc[hidden]{display:none}.rn-sc:focus{outline:3px solid #c47d22;outline-offset:2px}'
 +'.rn-sc h2{margin:0 0 6px;font-size:1.16rem}.rn-sc p{margin:6px 0;line-height:1.55}'
 +'.rn-sc-code{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:10px 0}'
 +'.rn-sc-code code{font:700 1.05rem/1.2 ui-monospace,Consolas,monospace;letter-spacing:.08em;padding:8px 10px;border-radius:6px;border:1px solid color-mix(in srgb,#c47d22 55%,transparent);background:var(--bg,#fff);min-width:12ch}'
 +'.rn-sc-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:10px}'
 +'#syncBackup.rn-sc button{min-height:44px;min-width:44px}'  // 用 id 蓋過各頁桌機版較矮的按鈕規則
 +'.rn-sc-g{padding:8px 10px;border-radius:6px;background:color-mix(in srgb,var(--panel,#fff) 70%,transparent)}'
 +'.rn-sc-g a{font-weight:700}'
 +'.rn-sc-st{flex:1 1 12em;min-height:1.4em;font-size:.92rem}';
function style(){if(document.getElementById('rnScCss'))return;const s=document.createElement('style');s.id='rnScCss';s.textContent=CSS;document.head.append(s)}
function ack(id,key=defAck){try{localStorage.setItem(key(id),'1')}catch{}}
function acked(id,key=defAck){try{return localStorage.getItem(key(id))==='1'}catch{return false}}
function fileText(me){
  const site=location.origin;
  return ['Raid Notes 同步碼（只有你自己能看，不要貼到群組或傳給別人）','',
    '遊戲 ID：'+(me.prof?.ign||'（還沒填）'),'同步碼：'+me.code,'',
    '換裝置或清除瀏覽器資料後：打開 '+site+'/me.html#login ，輸入這組同步碼，就會回到同一個帳號。',
    '也可以在個人設定綁定 Google，之後用 Google 登入就不用記碼。','',
    '存檔日期：'+new Date().toISOString().slice(0,10),''].join('\r\n');
}
function saveFile(me){
  const blob=new Blob(['\ufeff'+fileText(me)],{type:'text/plain;charset=utf-8'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='raid-notes-sync-code.txt';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  return a.download;
}
function mount(host,{me=defMe,ackKey=defAck,google='me.html#googleLoginBox',onAck=null}={}){
  style();
  let forced=false,shown=false;
  const box=document.createElement('aside');box.className='rn-sc';box.id='syncBackup';box.tabIndex=-1;box.hidden=true;
  box.setAttribute('aria-labelledby','syncBackupTitle');
  box.innerHTML='<h2 id="syncBackupTitle" class="rn-ui-section"><i class="ic ic-warn" aria-hidden="true"></i> 請把同步碼存好</h2>'
   +'<p>同步碼是你回到這個帳號的鑰匙。清除瀏覽器資料或換裝置後，這台記住的登入會消失；沒有同步碼，再開邀請連結就會變成另一個新帳號，原本的群組和時間都接不回來。</p>'
   +'<div class="rn-sc-code"><code data-sc="code"></code><button type="button" class="rn-ui-button rn-ui-secondary" data-sc="eye" aria-pressed="false">顯示</button></div>'
   +'<div class="rn-sc-row"><button type="button" class="rn-ui-button rn-ui-primary" data-sc="copy">複製同步碼</button><button type="button" class="rn-ui-button rn-ui-secondary" data-sc="file">存成檔案</button></div>'
   +'<p>存到密碼管理器、記事本或雲端硬碟裡只有你能看的地方。<b>不要貼到群組或傳給別人。</b></p>'
   +'<p class="rn-sc-g">更省事：<a data-sc="google" href="'+esc(google)+'">綁定 Google 帳號</a>，之後換裝置用 Google 登入就是同一個帳號，不用記碼。</p>'
   +'<div class="rn-sc-row"><button type="button" class="rn-ui-button rn-ui-secondary" data-sc="ack">我已存好</button><span class="rn-sc-st" data-sc="st" role="status"></span></div>';
  host.append(box);
  const $=k=>box.querySelector('[data-sc="'+k+'"]');
  const cur=()=>{const m=me();return m&&m.id&&m.code&&!isGoogle(m.code)?m:null};
  function paint(){const m=cur();$('code').textContent=m?(shown?m.code:m.code.replace(/[A-Z0-9]/gi,'•')):'';$('eye').textContent=shown?'隱藏':'顯示';$('eye').setAttribute('aria-pressed',String(shown))}
  function refresh(){const m=cur();box.hidden=!m||(!forced&&acked(m.id,ackKey));if(box.hidden){shown=false;$('st').textContent=''}paint()}
  box.addEventListener('click',async e=>{
    const b=e.target.closest('[data-sc]');if(!b)return;const m=cur();if(!m)return;const st=$('st');
    if(b.dataset.sc==='eye'){shown=!shown;paint()}
    else if(b.dataset.sc==='copy'){try{await navigator.clipboard.writeText(m.code);st.textContent='已複製。記得貼到只有你能看的地方保存。'}catch{st.textContent='無法複製，請改用「存成檔案」，或按「顯示」後手動抄下。'}}
    else if(b.dataset.sc==='file'){try{st.textContent='已存成檔案「'+saveFile(m)+'」，在下載資料夾。'}catch{st.textContent='無法存成檔案，請改用「複製同步碼」，或按「顯示」後手動抄下。'}}
    else if(b.dataset.sc==='ack'){ack(m.id,ackKey);forced=false;refresh();onAck&&onAck()}
  });
  addEventListener('storage',refresh);addEventListener('rn-user-changed',refresh);
  function open({focus=true}={}){forced=true;refresh();if(!box.hidden&&focus){box.scrollIntoView({block:'start',behavior:'smooth'});box.focus({preventScroll:true})}return !box.hidden}
  addEventListener('rn-sync-backup-open',()=>open());  // 帳號選單的「存好同步碼」
  refresh();
  return {el:box,refresh,open};
}
window.RNSyncCode={mount,ack,acked,saveFile,fileText,isGoogle};
})();
