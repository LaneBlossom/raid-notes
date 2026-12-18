"""全站右上角的「使用者」按鈕：顯示自己的 ID／定位，點開看個人資料、我的團隊（直接連到該團副本的小抄／攻略，帶入自己的定位）。
試用版資料跟「團練喬時間」共用同一份 localStorage（之後換成 Cloudflare 時只要改 load()）。
用法：from userchip import CHIP, CHIP_FIXED  —— CHIP 放進全站選單列；CHIP_FIXED 給首頁（固定在主題按鈕左邊）。"""
import json
import gnav, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent / "sched"))

# 副本清單（給建立團隊時選、也用來找小抄／攻略頁）
RAIDS = []
for k, z, e, groups in gnav.CAT:
    for gz, ge, fights in groups:
        for code, name, links in fights:
            main = links[0][0]
            guide = next((h for h, t in links if h.endswith('-guide.html')), '')
            RAIDS.append({'id': main[:-5].replace('-blank', ''), 'code': code, 'name': name, 'cat': z, 'sheet': main, 'guide': guide})

CSS = r'''<style>
'''+__import__('icons').ICON_CSS+r'''
.rnu{position:relative;font:13px/1.4 "Noto Sans TC",system-ui,sans-serif;color:var(--fg)}
.rnu-b{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:7px;height:34px;padding:0 10px 0 4px;border:1px solid var(--line);border-radius:999px;background:var(--panel,var(--surface,var(--bg,#fff)));white-space:nowrap;max-width:220px}
.rnu-b:hover,.rnu-b:focus-visible,.rnu.open .rnu-b{border-color:var(--accent,#3b6fd8);outline:none}
.rnu-av{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:.68rem;font-weight:800;color:#fff;background:#6b7280;flex:none}
.rnu-av.job{background:#0b0e1f center/cover no-repeat;box-shadow:0 0 0 1px color-mix(in srgb,#8b5cf6 40%,transparent)}
.rnu-av.t{background:#3b82f6}.rnu-av.h{background:#22c55e}.rnu-av.d{background:#ef4444}
.rnu[data-raid-state=normal] .rnu-b .rnu-av,.rnu[data-raid-state=normal] .rnu-h .rnu-av{outline:2px solid #22a05e;outline-offset:1px}
.rnu[data-raid-state=paused] .rnu-b .rnu-av,.rnu[data-raid-state=paused] .rnu-h .rnu-av{outline:2px solid #ef4762;outline-offset:1px}
.rnu-raid-label{display:inline-block;margin-inline-start:6px;padding:1px 5px;border-radius:5px;border:1px solid #22a05e;font-size:.68rem;vertical-align:2px;font-weight:700}
.rnu[data-raid-state=paused] .rnu-raid-label{border-color:#ef4762}
.rnu-status-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px}
.rnu-status-actions button{min-height:36px;border:1px solid var(--line);border-radius:6px;background:var(--surface,var(--panel));color:var(--fg);font:inherit;cursor:pointer}
.rnu-status-actions button[aria-pressed=true]{border-color:var(--accent,#0891b2);box-shadow:inset 0 -2px var(--accent,#0891b2);font-weight:800}
.rnu-nm{overflow:hidden;text-overflow:ellipsis;font-weight:700}
.rnu-p{position:absolute;right:0;top:calc(100% + 8px);width:min(92vw,330px);background:var(--panel,var(--surface,var(--bg,#fff)));border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 40px rgba(0,0,0,.25);padding:12px;display:none;z-index:80}
.rnu.open .rnu-p{display:block}
.rnu-h{display:flex;gap:10px;align-items:center;padding-bottom:10px;border-bottom:1px solid var(--line)}
.rnu-h .rnu-av{width:40px;height:40px;font-size:.85rem}
.rnu-h>div{flex:1;min-width:0}.rnu-av-empty{background:color-mix(in srgb,var(--muted,#6b7280) 22%,var(--panel,var(--surface,var(--bg,#fff))));color:var(--fg)}.rnu-av-empty .ic{width:58%;height:58%}
.rnu-start{display:flex;flex-wrap:wrap;gap:8px}
/* rn-feedback.js 把「問題回報與建議」接在選單最底下：當成次要文字連結，不跟上面的按鈕搶 */
.rnu-p>.rn-fb-launch{display:inline-flex;align-items:center;min-height:32px;margin-top:6px;padding:0;border:0;border-radius:0;color:var(--muted);text-decoration:underline;text-underline-offset:3px;font-size:.8rem}
.rnu-p>.rn-fb-launch:hover{color:var(--fg)}
.rnu-go{display:inline-flex;align-items:center;gap:4px;white-space:nowrap;text-decoration:none;font-size:.78rem;font-weight:700;color:#fff;background:var(--accent,#3b6fd8);border-radius:999px;padding:6px 11px}.rnu-go:hover{filter:brightness(1.1)}
.rnu-save{display:flex;gap:6px;justify-content:flex-end;margin:6px 0}.rnu-save[hidden],.rnu-saved[hidden]{display:none}.rnu-save button{all:unset;cursor:pointer;font-size:.8rem;padding:5px 12px;border-radius:999px;border:1px solid var(--line)}.rnu-save button[data-act=save]{background:var(--accent,#3b6fd8);color:#fff;border-color:transparent;font-weight:700}.rnu-saved{margin:4px 0;font-size:.78rem;color:#16a34a;text-align:right}
.rnu-f2{border-top:0;margin-top:8px;padding-top:0}.rnu-f2 .rnu-a{display:grid;grid-template-columns:auto 1fr;column-gap:6px;align-items:center;flex:1;border-radius:10px;padding:7px 10px;font-size:.82rem;font-weight:700}.rnu-f2 .rnu-a .ic{grid-row:span 2}.rnu-f2 .rnu-a small{font-size:.7rem;color:var(--muted);font-weight:400}.rnu-f2 .rnu-a:hover{border-color:var(--accent,#3b6fd8)}
.rnu-h b{display:block;font-size:1rem}.rnu-h small{color:var(--muted)}
.rnu-sec{font-size:.72rem;color:var(--muted);letter-spacing:.08em;margin:10px 0 4px}
.rnu-t{border:1px solid var(--line);border-radius:10px;padding:8px;margin-bottom:6px}
.rnu-t .tt{display:flex;align-items:center;gap:6px;font-weight:700}
.rnu-t .tg{font-size:.68rem;font-weight:800;color:#fff;border-radius:5px;padding:0 5px}
.rnu-t .tg.t{background:#3b82f6}.rnu-t .tg.h{background:#22c55e}.rnu-t .tg.d{background:#ef4444}.rnu-t .tg.x{background:#6b7280}
.rnu-t .rd{font-size:.75rem;color:var(--muted);margin:2px 0 6px}
.rnu-l{display:flex;flex-wrap:wrap;gap:5px}
.rnu-l a,.rnu-a{font-size:.75rem;text-decoration:none;color:var(--fg);border:1px solid var(--line);border-radius:999px;padding:2px 9px}
.rnu-l a:hover,.rnu-a:hover{background:var(--accent,#3b6fd8);color:#fff;border-color:transparent}
.rnu-fl{display:grid;grid-template-columns:4.2em 1fr;align-items:center;gap:8px;font-size:.8rem;color:var(--muted);margin:5px 0}
.rnu-fl input,.rnu-fl select{font:inherit;font-size:.85rem;color:var(--fg);background:var(--surface,var(--panel,#fff));border:1px solid var(--line);border-radius:8px;padding:5px 8px;min-width:0}
.rnu-more{display:block;text-align:right;font-size:.75rem;color:var(--accent,#3b6fd8);text-decoration:none;margin:2px 0 4px}
.rnu-code{display:flex;align-items:center;gap:6px}
.rnu-code code{flex:1;font-family:ui-monospace,monospace;font-size:1rem;letter-spacing:.12em;background:color-mix(in srgb,var(--fg) 6%,transparent);border-radius:8px;padding:5px 9px}
.rnu-code button{all:unset;cursor:pointer;font-size:.75rem;border:1px solid var(--line);border-radius:999px;padding:2px 9px}
.rnu-code button:hover{background:var(--accent,#3b6fd8);color:#fff;border-color:transparent}
.rnu-sec .ic{color:var(--accent,#3b6fd8)}
.rnu-f{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
.rnu-demo{font-size:.7rem;color:var(--muted);margin-top:8px}
html.rn-sync-handheld .rnu-qr{display:none!important}
@media(max-width:600px),(hover:none) and (pointer:coarse){.rnu-qr{display:none!important}}
.gn .rnu{margin-left:auto;margin-right:0}
.gn .rnu+.gn-burger{margin-left:0}
.gn.gn-pad .rnu{margin-right:0}
.rnu-fixed{position:fixed;top:12px;right:108px;z-index:61}
@media (max-width:860px){.gn .rnu{margin-right:4px}.rnu-nm{display:none}.rnu-b{padding:0 4px}.rnu-fixed{right:64px}
 .rnu-p{position:fixed;left:8px;right:8px;top:58px;width:auto;max-height:calc(100vh - 70px);overflow:auto}}
html[data-skin="pixel"] .rnu-b,html[data-skin="pixel"] .rnu-p,html[data-skin="pixel"] .rnu-t,html[data-skin="pixel"] .rnu-av{border-radius:0!important}
</style>'''

JS = r'''<script>
(function(){
var RAIDS=__RAIDS__;
if(navigator.userAgentData?.mobile===true||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  ||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1))document.documentElement.classList.add('rn-sync-handheld');
var API=/*rn-api-root*/(()=>{let o='';try{o=localStorage.getItem('raid-notes-api')||''}catch{}const h=location.hostname;return o.replace(/\/+$/,'')||(h===''||h==='localhost'||h.endsWith('.localhost')||h==='[::1]'||/^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)?'':'https://raid-notes-api.laneblossom-dev.workers.dev')})();   // 本機沒設 raid-notes-api 時是空字串：不連後端
var KEY='raid-notes-sched';   // 跟團練喬時間共用的本機快取；正式資料在 Cloudflare
function load(){try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){return null}}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function role(s){return s==='MT'||s==='ST'||/^T\d/.test(s)?'t':/^H/.test(s)?'h':/^D/.test(s)?'d':'x'}
function sheetRole(s){var k=String(s).toLowerCase();return /^(mt|st|h1|h2|d1|d2|d3|d4)$/.test(k)?k:'team'}
function raid(id){for(var i=0;i<RAIDS.length;i++)if(RAIDS[i].id===id)return RAIDS[i];return null}
var JOBS={t:['騎士','戰士','暗黑騎士','絕槍戰士'],h:['白魔法師','學者','占星術士','賢者'],d:['武僧','龍騎士','忍者','武士','釤鐮客','蝰蛇劍士','吟遊詩人','機工士','舞者','黑魔法師','召喚師','赤魔法師','繪靈法師']};
var RN={t:'坦克',h:'補師',d:'DPS'};
function jn(j){return window.RNNames?RNNames.label(j):(j||'')} // 畫面顯示用名稱；存檔仍用 JOBS 裡的舊名
function jr(j){for(var r in JOBS)if(JOBS[r].indexOf(j)>=0)return r;return ''}
var JC={'騎士':'PLD','戰士':'WAR','暗黑騎士':'DRK','絕槍戰士':'GNB','白魔法師':'WHM','學者':'SCH','占星術士':'AST','賢者':'SGE','武僧':'MNK','龍騎士':'DRG','忍者':'NIN','武士':'SAM','釤鐮客':'RPR','蝰蛇劍士':'VPR','吟遊詩人':'BRD','機工士':'MCH','舞者':'DNC','黑魔法師':'BLM','召喚師':'SMN','赤魔法師':'RDM','繪靈法師':'PCT'};
window.RN_JOBCODE=JC;
var shown=false;
var pt=null,raidPending=false,raidRevision=0;
var raidLabels={free:'正常排團',today:'今天不排',week:'這週不排',busy:'暫停排團'};
function raidK(s){
  var today=new Date(Date.now()+28800000).toISOString().slice(0,10);
  return s&&s.from&&today>=s.from&&(s.kind==='busy'||(['today','week'].includes(s.kind)&&today<=s.until))?s.kind:'free';
}
function paintRaidStatus(box,me){
  if(!me){delete box.dataset.raidState;return}
  var k=raidK(me.raidStatus),label=raidLabels[k],pill=box.querySelector('.rnu-raid-label');
  box.dataset.raidState=k==='free'?'normal':'paused';
  box.querySelector('.rnu-b').setAttribute('aria-label','使用者設定與同步碼｜'+label);
  if(pill)pill.textContent=label;
  box.querySelectorAll('[data-raid-mode]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.raidMode===k));b.disabled=raidPending});
}
async function requestRaidStatus(box,kind){
  var db=load(),token=db?.me?.code;if(!token||raidPending||!API)return;
  var btnStatus=box.querySelector('.rnu-status-feedback');
  if(kind){raidPending=true;raidRevision++;paintRaidStatus(box,db.me)}
  var revision=raidRevision;
  try{
    var r=await fetch(API+'/api/raid-status',{method:kind?'PUT':'GET',cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:kind?JSON.stringify({kind}):undefined})
      .catch(function(){throw new Error('連不上伺服器，請確認網路後再試')});
    var j=await r.json().catch(function(){return {}});
    if(!r.ok||!j.status||typeof j.status!=='object')throw new Error(j.error||'狀態沒有更新');
    var cur=load();if(cur?.me?.code!==token||revision!==raidRevision)return;
    var changed=JSON.stringify(cur.me.raidStatus||{})!==JSON.stringify(j.status);
    cur.me.raidStatus=j.status;localStorage.setItem(KEY,JSON.stringify(cur));paintRaidStatus(box,cur.me);
    if(changed||kind)dispatchEvent(new CustomEvent('rn-raid-status-changed',{detail:j.status}));
    if(kind&&btnStatus)btnStatus.textContent='已套用到全站';
  }catch(e){if(kind&&btnStatus)btnStatus.textContent=e.message||'狀態沒有更新'}
  finally{if(kind){raidPending=false;paintRaidStatus(box,load()?.me)}}
}
function saveDb(db){try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){}dispatchEvent(new Event('rn-user-changed'));
  if(API&&db&&db.me&&db.me.code){clearTimeout(pt);pt=setTimeout(function(){fetch(API+'/api/me',{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+db.me.code},body:JSON.stringify({prof:db.me.prof})}).catch(function(){})},300)}}
// 還沒設定時不用「?」當頭像（看起來像說明按鈕）：改成人形圖示
var EMPTY_AV='<span class="rnu-av rnu-av-empty" aria-hidden="true"><i class="ic ic-user"></i></span>';
function render(box){
  var db=load(), me=db&&db.me&&db.me.code?db.me:null, p=me&&me.prof||{};
  var r=jr(p.main), av=p.main?p.main.slice(0,1):(p.ign?p.ign.slice(0,1):'');
  var avCls='rnu-av '+r, jc=JC[p.main], avH=jc?'<span class="rnu-av job" style="background-image:url(img/jobs/'+jc+'.webp)" title="'+esc(jn(p.main))+'"></span>':av?'<span class="'+avCls+'">'+esc(av)+'</span>':EMPTY_AV;
  box.querySelector('.rnu-b').innerHTML=avH+'<span class="rnu-nm">'+(me?esc(p.ign||'使用者設定'):'使用者設定')+'</span>';
  var h;
  if(!me){
    h='<div class="rnu-h">'+EMPTY_AV+'<div><b>還沒設定</b><small>第一次使用</small></div></div>'
     +'<p class="rnu-demo" style="margin-top:10px">填好遊戲 ID 和主職，之後加入團隊、開小抄都會自動帶入。</p>'
     +'<div class="rnu-f rnu-start"><a class="rn-ui-button rn-ui-primary" href="me.html">開始設定</a><a class="rn-ui-button rn-ui-secondary" href="me.html#login"><i class="ic ic-key"></i> 換裝置登入</a></div>';
  } else {
    var opts='<option value="">（還沒選）</option>'+['t','h','d'].map(function(k){return '<optgroup label="'+RN[k]+'">'+JOBS[k].map(function(j){return '<option value="'+j+'"'+(j===p.main?' selected':'')+'>'+jn(j)+'</option>'}).join('')+'</optgroup>'}).join('');
    var code=me.code||'', mask=code.replace(/[A-Z0-9]/gi,'•'), google=/^rnG[.][A-Za-z0-9_-]{43}$/.test(code);
    h='<div class="rnu-h">'+avH+'<div><b>'+esc(p.ign||'還沒填遊戲 ID')+' <span class="rnu-raid-label"></span></b><small>'+(p.main?esc(jn(p.main))+(r?'・'+RN[r]:''):'還沒選主職')+(p.world?'・'+esc(p.world):'')+'</small></div></div>'
     +'<div class="rnu-sec"><i class="ic ic-cal"></i> 全站出團狀態</div><div class="rnu-status-actions" aria-label="全站出團狀態">'+Object.keys(raidLabels).map(function(k){return '<button type="button" data-act="raid-status" data-raid-mode="'+k+'">'+raidLabels[k]+'</button>'}).join('')+'</div><p class="rnu-demo">適用所有固定團和揪團，不會取消已排好的場次。<span class="rnu-status-feedback" role="status"></span></p>'
     +'<div class="rnu-sec"><i class="ic ic-user"></i> 使用者設定</div>'
     +'<label class="rnu-fl">遊戲 ID<input type="text" data-k="ign" value="'+esc(p.ign||'')+'" placeholder="角色名稱"></label>'
     +'<label class="rnu-fl">主職<select data-k="main">'+opts+'</select></label>'
     +'<div class="rnu-fl">伺服器<a href="me.html" style="color:inherit">'+(p.world?esc(p.world):'<span style="color:var(--muted)">還沒選</span>')+' ✎</a></div>'
     +'<div class="rnu-save" hidden><button type="button" data-act="save">儲存</button><button type="button" data-act="cancel">取消</button></div><p class="rnu-saved" hidden>✓ 已儲存</p>'
     
     +'<div class="rnu-f rnu-f2"><a class="rnu-a" href="me.html"><i class="ic ic-user"></i> 詳細資料<small>職業、伺服器</small></a><a class="rnu-a" href="me.html#teams"><i class="ic ic-users"></i> 我的團隊<small>加入或建立團隊</small></a></div>'
     // A Google sign-in session is not a sync code: never show, copy or QR it.
     +(google?'<div class="rnu-sec"><i class="ic ic-key"></i> 登入方式</div>'
      +'<p class="rnu-demo">這台是用 Google 登入，所以不顯示同步碼。在其他裝置用同一個 Google 帳號登入，就是同一個人。</p>'
      +'<div class="rnu-f"><a class="rnu-a" href="me.html#googleLoginBox"><i class="ic ic-key"></i> 管理 Google 登入</a></div>'
     :'<div class="rnu-sec"><i class="ic ic-key"></i> 同步碼</div>'
     +'<div class="rnu-code"><code>'+(shown?esc(code):mask)+'</code><button type="button" data-act="eye">'+(shown?'隱藏':'顯示')+'</button><button type="button" data-act="copy">複製</button></div>'
     +'<p class="rnu-demo">在另一台裝置輸入同步碼，就是同一個人、資料同步。只有你自己看得到，<b>不要分享給別人</b>。</p>'
     +'<div class="rnu-f"><a class="rnu-a rnu-qr" href="me.html#qr"><i class="ic ic-phone"></i> 讓另一台手機掃 QR 碼</a><a class="rnu-a" href="me.html#login"><i class="ic ic-key"></i> 輸入同步碼</a></div>')
     +'';
  }
  box.querySelector('.rnu-p').innerHTML=h;
  paintRaidStatus(box,me);
}
function bind(box){
  var pnl=box.querySelector('.rnu-p'), t=null;
  function dirty(){var sb=box.querySelector('.rnu-save');if(sb)sb.hidden=false}
  pnl.addEventListener('input',function(e){if(e.target.dataset&&e.target.dataset.k)dirty()});
  pnl.addEventListener('change',function(e){if(e.target.dataset&&e.target.dataset.k)dirty()});
  pnl.addEventListener('click',function(e){var a=e.target.closest('[data-act]');if(!a)return;e.stopPropagation();
    if(a.dataset.act==='raid-status'){requestRaidStatus(box,a.dataset.raidMode);return}
    if(a.dataset.act==='save'){var db=load();if(!db||!db.me)return;db.me.prof=db.me.prof||{};pnl.querySelectorAll('[data-k]').forEach(function(x){db.me.prof[x.dataset.k]=x.value.trim()});saveDb(db);render(box);var ok=box.querySelector('.rnu-saved');if(ok){ok.hidden=false;setTimeout(function(){ok.hidden=true},1500)};return}
    if(a.dataset.act==='cancel'){render(box);return}
    if(a.dataset.act==='eye'){shown=!shown;render(box)}
    else{var db=load();if(!db||!db.me||/^rnG[.]/.test(db.me.code||''))return;try{navigator.clipboard.writeText(db.me.code);a.textContent='已複製'}catch(_){}}});
}
document.querySelectorAll('.rnu').forEach(function(box){
  render(box); bind(box);
  var b=box.querySelector('.rnu-b');
   b.addEventListener('click',function(e){e.stopPropagation();shown=false;render(box);var o=box.classList.toggle('open');b.setAttribute('aria-expanded',o);if(o){dispatchEvent(new CustomEvent('rn-top-menu-open',{detail:b}));requestRaidStatus(box)}});
   addEventListener('rn-top-menu-open',function(e){if(e.detail!==b){shown=false;box.classList.remove('open');b.setAttribute('aria-expanded','false')}});
  document.addEventListener('click',function(e){if(!box.contains(e.target)){box.classList.remove('open');b.setAttribute('aria-expanded','false')}});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){box.classList.remove('open');b.setAttribute('aria-expanded','false')}});
  addEventListener('storage',function(){render(box)});
  addEventListener('rn-user-changed',function(){if(!box.contains(document.activeElement))render(box)});
  function gap(){if(box.closest('.rn-header-actions'))return;var th=document.querySelector('.rn-thm');var shown=th&&getComputedStyle(th).display!=='none'&&th.getBoundingClientRect().width>0;
    if(box.classList.contains('rnu-fixed')){if(shown)box.style.right=(th.getBoundingClientRect().width+22)+'px';var bu=document.querySelector('header .burger:not(.dclose)');if(bu&&bu.getBoundingClientRect().width>0){var B=bu.getBoundingClientRect(),C=box.getBoundingClientRect();if(C.left<B.right+6&&C.right>B.left)box.style.right=(innerWidth-B.left+8)+'px'}return}
    var gn=box.closest('.gn');if(!gn)return;var bg=gn.querySelector('.gn-burger');
    box.style.marginRight='';if(bg)bg.style.marginRight='';if(!shown)return;
    var last=(bg&&bg.getBoundingClientRect().width>0)?bg:box;
    var T=th.getBoundingClientRect(),L=last.getBoundingClientRect(),need=L.right-(T.left-10);
    if(need>0&&T.top<L.bottom&&T.bottom>L.top)last.style.marginRight=need+'px'}
  requestRaidStatus(box);addEventListener('rn-raid-status-changed',function(){paintRaidStatus(box,load()?.me)});
  gap(); addEventListener('resize',gap); setTimeout(gap,500); setTimeout(gap,1500);
});
})();
</script>'''.replace('__RAIDS__', json.dumps(RAIDS, ensure_ascii=False))

ICON = lambda k: f'<i class="ic ic-{k}"></i>'
BOX = '<div class="rnu"><button type="button" class="rnu-b" aria-haspopup="true" aria-expanded="false" aria-label="使用者設定與同步碼"></button><div class="rnu-p" role="menu"></div></div>'
CHIP = BOX                                   # 放進 .gn-in
CHIP_FIXED = BOX.replace('class="rnu"', 'class="rnu rnu-fixed"', 1)
