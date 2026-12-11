"""全站右上角的「使用者」按鈕：顯示自己的 ID／定位，點開看個人資料、我的團隊（直接連到該團副本的小抄／攻略，帶入自己的定位）。
試用版資料跟「團練喬時間」共用同一份 localStorage（之後換成 Cloudflare 時只要改 load()）。
用法：from userchip import CHIP, CHIP_FIXED  —— CHIP 放進全站選單列；CHIP_FIXED 給首頁（固定在主題按鈕左邊）。"""
import json
import gnav

# 副本清單（給建立團隊時選、也用來找小抄／攻略頁）
RAIDS = []
for k, z, e, groups in gnav.CAT:
    for gz, ge, fights in groups:
        for code, name, links in fights:
            main = links[0][0]
            guide = next((h for h, t in links if h.endswith('-guide.html')), '')
            RAIDS.append({'id': main[:-5], 'code': code, 'name': name, 'cat': z, 'sheet': main, 'guide': guide})

CSS = r'''<style>
.rnu{position:relative;font:13px/1.4 "Noto Sans TC",system-ui,sans-serif;color:var(--fg)}
.rnu-b{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:7px;height:34px;padding:0 10px 0 4px;border:1px solid var(--line);border-radius:999px;background:var(--panel,var(--surface,#fff));white-space:nowrap;max-width:220px}
.rnu-b:hover,.rnu-b:focus-visible,.rnu.open .rnu-b{border-color:var(--accent,#3b6fd8);outline:none}
.rnu-av{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:.68rem;font-weight:800;color:#fff;background:#6b7280;flex:none}
.rnu-av.t{background:#3b82f6}.rnu-av.h{background:#22c55e}.rnu-av.d{background:#ef4444}
.rnu-nm{overflow:hidden;text-overflow:ellipsis;font-weight:700}
.rnu-p{position:absolute;right:0;top:calc(100% + 8px);width:min(92vw,330px);background:var(--panel,var(--surface,#fff));border:1px solid var(--line);border-radius:14px;box-shadow:0 18px 40px rgba(0,0,0,.25);padding:12px;display:none;z-index:80}
.rnu.open .rnu-p{display:block}
.rnu-h{display:flex;gap:10px;align-items:center;padding-bottom:10px;border-bottom:1px solid var(--line)}
.rnu-h .rnu-av{width:40px;height:40px;font-size:.85rem}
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
.rnu-f{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
.rnu-demo{font-size:.7rem;color:var(--muted);margin-top:8px}
.gn .rnu{margin-left:auto;margin-right:96px}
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
var KEY='raid-notes-sched-demo5';   // 試用版：跟團練喬時間共用；正式版改成跟 Cloudflare 拿
function load(){try{return JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){return null}}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function role(s){return s==='MT'||s==='ST'||/^T\d/.test(s)?'t':/^H/.test(s)?'h':/^D/.test(s)?'d':'x'}
function sheetRole(s){var k=String(s).toLowerCase();return /^(mt|st|h1|h2|d1|d2|d3|d4)$/.test(k)?k:'team'}
function raid(id){for(var i=0;i<RAIDS.length;i++)if(RAIDS[i].id===id)return RAIDS[i];return null}
function render(box){
  var db=load(), me=db&&db.me, p=me&&me.prof||{}, teams=[];
  if(db&&db.teams)for(var id in db.teams){var t=db.teams[id];var m=(t.members||[]).filter(function(x){return x.uid===me.id})[0];if(m)teams.push({id:id,t:t,m:m})}
  var first=teams[0], av=first?first.m.slot:(p.ign?p.ign.slice(0,1):'?');
  var avCls='rnu-av '+(first?role(first.m.slot):'');
  var btn=box.querySelector('.rnu-b');
  btn.innerHTML='<span class="'+avCls+'">'+esc(av)+'</span><span class="rnu-nm">'+(me?esc(p.ign||'設定個人資料'):'建立身分')+'</span>';
  var h='<div class="rnu-h"><span class="'+avCls+'">'+esc(av)+'</span><div><b>'+esc(p.ign||'還沒填遊戲 ID')+'</b><small>'+(p.main?'主職 '+esc(p.main):'還沒選主職')+(p.world?'・'+esc(p.world):'')+'</small></div></div>';
  h+='<div class="rnu-sec">我的團隊</div>';
  if(!teams.length) h+='<p class="rnu-demo">還沒加入任何團。拿到邀請連結點開就能加入。</p>';
  teams.forEach(function(x){var r=raid(x.t.raid),rk=sheetRole(x.m.slot);
    h+='<div class="rnu-t"><div class="tt"><span class="tg '+role(x.m.slot)+'">'+esc(x.m.slot)+'</span>'+esc(x.t.name)+'</div>'
      +'<div class="rd">'+(r?esc(r.cat+'・'+r.name):'還沒設定副本')+'・'+esc(x.m.job)+'</div><div class="rnu-l">'
      +(r?'<a href="'+r.sheet+'#'+rk+'">📋 小抄（'+esc(x.m.slot)+'）</a>':'')
      +(r&&r.guide?'<a href="'+r.guide+'#'+rk+'">📖 攻略</a>':'')
      +'<a href="sched.html?team='+encodeURIComponent(x.id)+'">📅 喬時間</a></div></div>'});
  h+='<div class="rnu-f"><a class="rnu-a" href="sched.html#me">👤 個人資料</a><a class="rnu-a" href="sched.html">📅 團練喬時間</a><a class="rnu-a" href="sched.html#me">🔑 換裝置登入</a></div>';
  h+='<p class="rnu-demo">🧪 試用版：資料只存在這台瀏覽器。</p>';
  box.querySelector('.rnu-p').innerHTML=h;
}
document.querySelectorAll('.rnu').forEach(function(box){
  render(box);
  var b=box.querySelector('.rnu-b');
  b.addEventListener('click',function(e){e.stopPropagation();render(box);var o=box.classList.toggle('open');b.setAttribute('aria-expanded',o)});
  document.addEventListener('click',function(e){if(!box.contains(e.target)){box.classList.remove('open');b.setAttribute('aria-expanded','false')}});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){box.classList.remove('open');b.setAttribute('aria-expanded','false')}});
  addEventListener('storage',function(){render(box)});
  addEventListener('rn-user-changed',function(){render(box)});
});
})();
</script>'''.replace('__RAIDS__', json.dumps(RAIDS, ensure_ascii=False))

BOX = '<div class="rnu"><button type="button" class="rnu-b" aria-haspopup="true" aria-expanded="false" aria-label="我的資料與團隊"></button><div class="rnu-p" role="menu"></div></div>'
CHIP = BOX                                   # 放進 .gn-in
CHIP_FIXED = BOX.replace('class="rnu"', 'class="rnu rnu-fixed"', 1)
