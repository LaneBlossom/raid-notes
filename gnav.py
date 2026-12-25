"""全站選單列（筆記頁、攻略頁用）：跟首頁同樣的 Logo＋零式／極神／絕境戰大選單＋手機漢堡。
class 全部加 gn- 前綴，避免跟小抄模板撞名；顏色吃各頁自己的變數，所以標準與三種風格都會自動配色。
用法：from gnav import bar; s = bar(s, 'm8s.html', guide=False)"""
import re, os
from pathlib import Path
W = str(Path(__file__).resolve().parent)+os.sep
_src = open(W + 'home_build.py', encoding='utf8').read()
_ns = {"__file__": W + "home_build.py"}
exec(_src[:_src.index("\nCSS = r'''")].replace("open(W + 'home.pre-acc.html'", "open(W + 'home_a.html'"), _ns)
CAT, mega, drawer = _ns['CAT'], _ns['mega'], _ns['drawer']


def _pref(h):
    h = re.sub(r'class="([^"]+)"', lambda m: 'class="' + ' '.join('gn-' + c for c in m.group(1).split()) + '"', h)
    return h.replace('id="mm-', 'id="gn-mm-').replace('aria-controls="mm-', 'aria-controls="gn-mm-')


NAV = _pref(''.join(mega(k, z, e, g) for k, z, e, g in CAT))
DRAWER = _pref(drawer())

CSS = r'''<style>
/* ===== 全站選單列 gn- ===== */
.gn{--gn-bg:var(--panel,var(--surface,#fff));--gn-a:var(--accent,var(--st,#3b6fd8));--gn-sv:#e2559a;--gn-ex:#14a89a;--gn-ul:#7c5cf0;
  position:sticky;top:0;z-index:58;margin:0 0 12px;background:color-mix(in srgb,var(--gn-bg) 86%,transparent);backdrop-filter:blur(12px) saturate(1.3);
  border-bottom:1px solid var(--line);color:var(--fg);font-family:"Noto Sans TC",system-ui,sans-serif;transition:transform .28s ease}
.gn.gn-hide{transform:translateY(-100%)}
.gn-in{max-width:1400px;margin:0 auto;display:flex;align-items:center;gap:16px;height:52px;padding:0 clamp(12px,2.5vw,28px)}
.gn.gn-pad .gn-in{padding-right:150px}
.gn-logo{display:flex;align-items:center;gap:9px;text-decoration:none;color:inherit;font-family:var(--f-disp,inherit);font-weight:800;letter-spacing:.12em;font-size:.92rem;white-space:nowrap}
.gn-logo i{width:15px;height:15px;transform:rotate(45deg);border:2px solid var(--gn-a);background:color-mix(in srgb,var(--gn-a) 30%,transparent)}
.gn-nav{display:flex;gap:2px;list-style:none;margin:0;padding:0;height:100%}
.gn-ni{display:flex;align-items:center;height:100%}
.gn-ni[data-cat="team"]{--c:#f59e0b}
.gn-ni[data-cat="pool"]{--c:#72ceff}
.gn-team{text-decoration:none;color:inherit}.gn-team .ic{color:var(--c)}
/* 手機選單每項用跟桌機頂欄同一個顏色 */
.gn-dteam{--c:var(--fg,currentColor)}.gn-dteam[href="sched.html"]{--c:#d89222}.gn-dteam[href="pool.html"]{--c:var(--accent,var(--cy,#009bbd))}.gn-dteam[href^="note-share.html"]{--c:#a855f7}
.gn-nb.gn-team[aria-current="page"]:focus-visible,.gn-dteam[aria-current="page"]:focus-visible{outline:2px solid var(--fg);outline-offset:3px}
.gn-dteam{display:grid;grid-template-columns:auto 1fr;gap:0 10px;align-items:center;text-decoration:none;color:var(--fg);border:1px solid color-mix(in srgb,var(--c) 45%,var(--line));border-radius:12px;padding:10px 14px;margin:44px 0 10px}
.gn-ni[data-cat="bis"]{--c:#34d399;position:relative}
.gn-dteam[href^="bis-"]{--c:#10b981}.gn-dteam.gn-dsub{margin-top:0}
.gn-nb.gn-team[data-current]{background:color-mix(in srgb,var(--c) 10%,transparent)}
.gn-mm.gn-mm-bis{left:50%;right:auto;width:min(360px,92vw);padding:8px 0 0;transform:translate(-50%,-6px)}
.gn-ni.gn-open .gn-mm.gn-mm-bis{transform:translate(-50%,0)}
.gn-mm-bis .gn-mmi{display:grid;gap:4px;padding:8px}
.gn-bis-a{display:grid;gap:1px;min-height:44px;padding:8px 12px;border-radius:10px;text-decoration:none;color:var(--fg)}
.gn-bis-a b{font-size:.95rem}.gn-bis-a small{color:var(--muted);font-size:.78rem}
.gn-bis-a:hover,.gn-bis-a:focus-visible{background:color-mix(in srgb,var(--c) 14%,transparent);outline:none}
.gn-bis-a[aria-current="page"]{box-shadow:inset 3px 0 0 var(--c)}
.gn-dteam .ic{grid-row:span 2;width:1.6em;height:1.6em;color:var(--c)}.gn-dteam small{color:var(--muted);font-size:.75rem}
.gn-ni[data-cat="savage"]{--c:var(--gn-sv)}.gn-ni[data-cat="ex"],.gn-ni[data-cat="other"]{--c:var(--gn-ex)}.gn-ni[data-cat="ult"]{--c:var(--gn-ul)}
.gn-nb{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:7px;padding:7px 12px;border-radius:999px;font-size:.88rem}
.gn-nb .gn-nzh{font-weight:700}.gn-nb .gn-nen{font-size:.58rem;letter-spacing:.16em;color:var(--muted)}
.gn-car{width:6px;height:6px;border-right:1.5px solid var(--muted);border-bottom:1.5px solid var(--muted);transform:rotate(45deg) translateY(-2px);transition:transform .2s}
.gn-nb:hover,.gn-ni.gn-open .gn-nb,.gn-nb:focus-visible{background:color-mix(in srgb,var(--c) 14%,transparent);outline:none}
.gn-ni.gn-open .gn-car{transform:rotate(225deg)}
.gn-mm{position:absolute;left:0;right:0;top:100%;padding:8px clamp(12px,2.5vw,28px) 0;visibility:hidden;opacity:0;transform:translateY(-6px);transition:opacity .2s,transform .25s,visibility 0s .25s}
.gn-ni.gn-open .gn-mm{visibility:visible;opacity:1;transform:none;transition:opacity .2s,transform .25s}
.gn-mmi{max-width:1200px;margin:0 auto;padding:16px 18px 18px;background:var(--gn-bg);border:1px solid var(--line);border-radius:16px;box-shadow:0 18px 40px rgba(0,0,0,.18);border-top:3px solid var(--c)}
.gn-mmh{display:flex;align-items:baseline;gap:10px;margin-bottom:10px}.gn-mmh b{font-size:1.15rem;color:var(--c)}
.gn-hud{font-size:.62rem;letter-spacing:.22em;color:var(--muted)}
.gn-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px}
.gn-colh{display:flex;align-items:baseline;gap:8px;padding-bottom:5px;margin-bottom:4px;border-bottom:1px solid var(--line);font-size:.9rem}
.gn-colh small,.gn-dgh small{font-size:.58rem;letter-spacing:.14em;color:var(--muted)}
.gn-col ul{list-style:none;margin:0;padding:0}
.gn-col li,.gn-dr{display:grid;grid-template-columns:50px 1fr;gap:2px 10px;align-items:center;padding:6px 8px;border-radius:10px}
.gn-col li:hover{background:color-mix(in srgb,var(--c) 9%,transparent)}
.gn-code{font-family:var(--f-disp,inherit);font-size:.72rem;font-weight:700;color:var(--c,var(--gn-a));grid-row:span 2}
.gn-nm{font-weight:700;font-size:.9rem}
.gn-lk{display:flex;gap:5px;flex-wrap:wrap}
.gn-lk a{font-size:.72rem;text-decoration:none;padding:1px 8px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}
.gn-lk a.gn-own{color:var(--fg);border-color:color-mix(in srgb,var(--c,var(--gn-a)) 50%,transparent)}
.gn-lk a:hover,.gn-lk a:focus-visible{background:var(--c,var(--gn-a));color:#fff;border-color:transparent;outline:none}
.gn-lk a[aria-current]{background:var(--c,var(--gn-a));color:#fff;border-color:transparent}
.gn-burger{all:unset;display:none;cursor:pointer;margin-left:auto;width:42px;height:42px;place-items:center;border:1px solid var(--line);border-radius:10px}
.gn-burger span{display:block;width:16px;height:2px;background:var(--fg);box-shadow:0 5px 0 var(--fg),0 -5px 0 var(--fg)}
.gn-drawer{position:fixed;inset:0 0 0 auto;width:min(88vw,380px);z-index:70;background:var(--gn-bg);color:var(--fg);border-left:1px solid var(--line);transform:translateX(102%);transition:transform .3s;overflow:auto;padding:64px 14px 30px;font-family:"Noto Sans TC",system-ui,sans-serif}
.gn-drawer.gn-open{transform:none;box-shadow:0 0 40px rgba(0,0,0,.3)}
.gn-scrim{position:fixed;inset:0;z-index:69;background:rgba(0,0,0,.35);opacity:0;pointer-events:none;transition:opacity .25s}
.gn-scrim.gn-open{opacity:1;pointer-events:auto}
.gn-dclose{all:unset;cursor:pointer;position:absolute;top:14px;right:14px;width:42px;height:42px;display:grid;place-items:center;border:1px solid var(--line);border-radius:10px}
.gn-dc{border:1px solid var(--line);border-radius:12px;margin-bottom:10px}
.gn-dc.gn-savage{--c:var(--gn-sv)}.gn-dc.gn-ex,.gn-dc.gn-other{--c:var(--gn-ex)}.gn-dc.gn-ult{--c:var(--gn-ul)}
.gn-dc summary{list-style:none;padding:11px 14px;cursor:pointer;display:flex;gap:8px;align-items:baseline}
.gn-dc summary .gn-nzh{font-weight:800;color:var(--c)}.gn-dc summary .gn-nen{font-size:.6rem;letter-spacing:.14em;color:var(--muted)}
.gn-dg{padding:0 8px 8px}.gn-dgh{font-size:.78rem;font-weight:700;color:var(--muted);margin:6px 4px}
@media (max-width:860px){.gn-nav{display:none}.gn-burger{display:grid}.gn.gn-pad .gn-in{padding-right:120px}.gn.gn-pad .gn-burger{margin-left:auto}}
/* 時間軸筆記頁的固定控制列在選單列出現時往下讓位 */
html:not([data-home]) .controls{top:var(--gn-off,0px)!important;transition:top .28s ease}
/* 舊的「首頁＋副本下拉」由全站選單列取代 */
.sitenav>a[href="index.html"],.sitenav>details.rsw{display:none!important}
/* 風格 */
html[data-skin="future"] .gn{border-bottom-color:color-mix(in srgb,var(--gn-a) 35%,transparent);box-shadow:0 1px 18px color-mix(in srgb,var(--gn-a) 18%,transparent)}
html[data-skin="future"] .gn-logo{font-family:Orbitron,"Noto Sans TC",sans-serif}
html[data-skin="future"] .gn-mmi{border-radius:0;clip-path:polygon(0 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%)}
/* Pixel home uses data-home="b", not data-skin. Use its palette in the shared nav and the sibling drawer. */
html:is([data-home="b"],[data-skin="pixel"]) :is(.gn,.gn-drawer){
  --gn-bg:var(--bg);--gn-sv:var(--fg);--gn-ex:var(--fg);--gn-ul:var(--fg)}
html:is([data-home="b"],[data-skin="pixel"]) .gn{border-bottom:3px solid var(--fg);background:var(--gn-bg);backdrop-filter:none}
html[data-skin="pixel"] .gn *{border-radius:0!important}
html[data-skin="pixel"] .gn-logo{font-family:"Press Start 2P",monospace;font-size:.62rem;letter-spacing:.06em;font-weight:400}
html[data-skin="pixel"] .gn-logo i{transform:none;background:var(--fg);border-color:var(--fg)}
html[data-skin="pixel"] .gn-mmi{border:3px solid var(--fg);box-shadow:6px 6px 0 var(--fg);border-top-width:3px}
html:is([data-home="b"],[data-skin="pixel"]) .gn-lk a:is(:hover,:focus-visible,[aria-current]){background:var(--fg);color:var(--bg)}
html[data-skin="crystal"] .gn-logo{font-family:Cinzel,"Noto Serif TC",serif;letter-spacing:.14em;font-weight:700}
html[data-skin="crystal"] .gn-logo i{border-radius:3px;border:0;background:linear-gradient(135deg,#8ea6ff,#b9a3ff,#f5a8d6)}
html[data-skin="crystal"] .gn-mmi{border-radius:20px;border-top:1px solid var(--line);position:relative;overflow:hidden}
html[data-skin="crystal"] .gn-mmi::before{content:"";position:absolute;inset:0 0 auto;height:3px;background:linear-gradient(90deg,#8ea6ff,var(--c),#f5a8d6)}
@media (max-width:860px){
  /* Use the resolved palette, including automatic OS color scheme and each skin. */
  html:root{--gn-mobile:color-mix(in srgb,var(--panel,var(--surface,Canvas)) 96%,var(--fg,CanvasText))}
  html:root:is([data-home="b"],[data-skin="pixel"]){--gn-mobile:var(--bg)}
  html:root .gn{background:var(--gn-mobile);backdrop-filter:none}
  html:root .gn .gn-burger,html:root .gn .rnu-b,html:root .gn .rnu-p{background:var(--gn-mobile);color:var(--fg);border-color:color-mix(in srgb,var(--fg) 32%,var(--gn-mobile))}
  html:root .gn .rnu-p{background:linear-gradient(var(--gn-mobile),var(--gn-mobile)),var(--bg,Canvas)}  /* 帳號選單疊在頁面上：--gn-mobile 可能半透明，墊一層不透明的頁面底色 */
  html:root .gn-drawer{background:var(--gn-mobile)}
  html:root .gn .gn-burger:focus-visible,html:root .gn .rnu-b:focus-visible{outline:2px solid var(--gn-a);outline-offset:2px}
}
@media (prefers-reduced-motion:reduce){.gn,.gn-mm,.gn-drawer{transition:none}}
</style>'''

JS = r'''<script>(function(){var G=document.querySelector('.gn');if(!G)return;
var items=[].slice.call(G.querySelectorAll('.gn-ni:has(>.gn-nb[aria-expanded])')),hover=matchMedia('(hover:hover)').matches,t=null;
function close(ex){items.forEach(function(n){if(n!==ex){n.classList.remove('gn-open');n.querySelector('.gn-nb').setAttribute('aria-expanded','false')}})}
function open(n){close(n);n.classList.add('gn-open');n.querySelector('.gn-nb').setAttribute('aria-expanded','true')}
items.forEach(function(n){var b=n.querySelector('.gn-nb');
 if(hover){n.addEventListener('mouseenter',function(){clearTimeout(t);if(!n.classList.contains('gn-open'))n._hov=1;open(n)});n.addEventListener('mouseleave',function(){t=setTimeout(function(){n.classList.remove('gn-open');b.setAttribute('aria-expanded','false')},180)})}
 b.addEventListener('click',function(){if(n._hov&&b.dataset.href){location.href=b.dataset.href;return}if(n._hov){n._hov=0;open(n);return}n.classList.contains('gn-open')?close():open(n)});
 n.addEventListener('focusout',function(e){if(!n.contains(e.relatedTarget)){n.classList.remove('gn-open');b.setAttribute('aria-expanded','false')}})});
var D=document.querySelector('.gn-drawer'),S=document.querySelector('.gn-scrim'),B=G.querySelector('.gn-burger');
function dr(o){D.classList.toggle('gn-open',o);S.classList.toggle('gn-open',o);B.setAttribute('aria-expanded',o);if(o)D.querySelector('summary').focus()}
B.addEventListener('click',function(){dr(!D.classList.contains('gn-open'))});S.addEventListener('click',function(){dr(false)});
D.querySelector('.gn-dclose').addEventListener('click',function(){dr(false);B.focus()});
document.addEventListener('keydown',function(e){if(e.key==='Escape'){var o=G.querySelector('.gn-ni.gn-open');close();if(o)o.querySelector('.gn-nb').focus();if(D.classList.contains('gn-open')){dr(false);B.focus()}}});
document.addEventListener('click',function(e){if(!e.target.closest('.gn-ni'))close()});
/* 往下捲收起、往上捲出現；小抄的固定控制列跟著讓位 */
var R=document.documentElement,last=scrollY,h=G.offsetHeight;
function off(){R.style.setProperty('--gn-off',G.classList.contains('gn-hide')||scrollY<1?'0px':h+'px')}
addEventListener('scroll',function(){var y=scrollY;if(Math.abs(y-last)<6)return;
 if(y>last&&y>h*2&&!G.querySelector('.gn-open')){G.classList.add('gn-hide')}else if(y<last){G.classList.remove('gn-hide')}last=y;off()},{passive:true});
addEventListener('resize',function(){h=G.offsetHeight;off()});off();
})();</script>'''


def _mn():
    import mynotes
    return mynotes


def _uc():
    import userchip  # 放在函式裡，避免互相 import
    return userchip


# BiS 配裝's three pages, in order: the top bar's BiS 配裝 menu (desktop and drawer) and the row on top of each of the three
# pages (bis_pages, at <!--BIS-PAGES-->) are made from this one list. (href, name, menu line, drawer line, pages it is current on,
# the row's small line, the row's small line on a phone). Order and names 使用者 2026-12-25: 1 what to wear, 2 what to change
# (one screenshot, the easy one), 3 two sets side by side (the advanced one). The first is where BiS 配裝 itself goes.
BIS_PAGES = [
    ('bis-sources.html', 'BiS 推薦', '看該穿哪一套：每個職業每個 GCD 的推薦配裝', 'BiS 配裝・看該穿哪一套', ('bis-sources.html',), '看該穿哪一套', '穿哪一套'),
    ('bis-quick.html', '我該換什麼', '放一張截圖，告訴你換哪件、插什麼', 'BiS 配裝・放截圖，告訴你換哪件', ('bis-quick.html',), '放截圖，告訴你換哪件', '放截圖'),
    ('bis-compare.html', '逐格比較', '進階：兩套並排，一格一格比、自己調', 'BiS 配裝・進階：兩套並排自己調', ('bis-compare.html', 'bis-set.html', 'bis-check-legacy.html'), '進階：兩套並排，自己調', '進階'),
]


def bis_pages(cur):
    """The row on top of BiS 推薦／我該換什麼／逐格比較: three links (not tabs: three addresses), the page open marked;
    under each name one small line saying what it is for (a shorter one on a phone, bis-ui.css).
    BisUI.pageLinks(duty, job) adds the duty and job open on the page, so the next page opens on the same ones."""
    return ('<div class="bis-pages-bar"><nav class="bis-pages" aria-label="BiS 配裝的三頁">'
            + ''.join(f'<a href="{h}" data-page="{h}"' + (' aria-current="page"' if cur in on else '') + f'><span class="bp-n">{n}</span><small class="bp-s"><span class="bp-l">{sl}</span><span class="bp-m">{sm}</span></small></a>'
                      for h, n, _, _, on, sl, sm in BIS_PAGES)
            + '</nav></div>')


def bar(s, cur, guide=False):
    """把全站選單列插在頁面主體最前面（sitenav 所在的 <body> 之後）。"""
    nav = NAV.replace(f'href="{cur}"', f'href="{cur}" aria-current="page"')
    drw = DRAWER.replace(f'href="{cur}"', f'href="{cur}" aria-current="page"')
    # BiS 配裝: one top-bar item with three pages — 換裝建議 (one screenshot in, the answer out: what to change today,
    # which materia, how close to BiS; for those who do not want to compare), 配裝比較 (your gear against the BiS set: what is missing and where to get
    # it; the shared-set page and the old 配裝健檢 kept two weeks belong to it) and 配裝來源 (where each job's BiS sets come
    # from). 配裝健檢 (bis-check.html) now forwards to 配裝比較. Phones: three rows in the drawer.
    if '<!--BIS-PAGES-->' in s:
        s = s.replace('<!--BIS-PAGES-->', bis_pages(cur), 1)
    ac = lambda on: ' aria-current="page"' if on else ''
    any_bis = any(cur in p[4] for p in BIS_PAGES)
    check_desktop = ('<li class="gn-ni" data-cat="bis"><button type="button" class="gn-nb gn-team" aria-expanded="false" aria-controls="gn-mm-bis" data-href="' + BIS_PAGES[0][0] + '"'
                     + (' data-current="1"' if any_bis else '') + '><i class="ic ic-shield"></i><span class="gn-nzh">BiS 配裝</span><span class="gn-car" aria-hidden="true"></span></button>'
                     '<div class="gn-mm gn-mm-bis" id="gn-mm-bis" role="region" aria-label="BiS 配裝"><div class="gn-mmi">'
                     + ''.join(f'<a class="gn-bis-a" href="{h}"{ac(cur in on)}><b>{n}</b><small>{d}</small></a>' for h, n, d, _, on, *_ in BIS_PAGES)
                     + '</div></div></li>')
    check_mobile = ''.join(f'<a class="gn-dteam{" gn-dsub" if i else ""}" href="{h}"{ac(cur in on)}><i class="ic ic-shield"></i><b>{n}</b><small>{d}</small></a>'
                           for i, (h, n, _, d, on, *_) in enumerate(BIS_PAGES))
    html = (CSS + f'<header class="gn"><div class="gn-in">'
            '<a class="gn-logo" href="index.html" aria-label="Raid Notes 首頁"><i aria-hidden="true"></i>RAID NOTES</a>'
            f'<ul class="gn-nav" aria-label="副本分類">{nav}<li class="gn-ni" data-cat="team"><a class="gn-nb gn-team" href="sched.html"{' aria-current="page"' if cur=='sched.html' else ''}><i class="ic ic-cal"></i><span class="gn-nzh">固定團</span></a></li><li class="gn-ni" data-cat="pool"><a class="gn-nb gn-team" href="pool.html"{' aria-current="page"' if cur=='pool.html' else ''}><i class="ic ic-users"></i><span class="gn-nzh">揪團</span></a></li>'+check_desktop+_mn().li('gn-').replace('ic ic-book','ic ic-sheet',1)+'</ul>'
            + _uc().CHIP +
            '<button type="button" class="gn-burger" aria-label="開啟選單" aria-expanded="false" aria-controls="gn-drawer"><span></span></button>'
            '</div></header><div class="gn-scrim" aria-hidden="true"></div>'
            f'<nav class="gn-drawer" id="gn-drawer" aria-label="主選單"><button type="button" class="gn-dclose" aria-label="關閉選單">✕</button><a class="gn-dteam" href="sched.html"{' aria-current="page"' if cur=='sched.html' else ''}><i class="ic ic-cal"></i><b>固定團</b><small>找固定隊友每週都能打的時間</small></a><a class="gn-dteam" href="pool.html"{' aria-current="page"' if cur=='pool.html' else ''}><i class="ic ic-users"></i><b>揪團</b><small>找誰同時有空，約一場出團</small></a>{check_mobile}<a class="gn-dteam" href="note-share.html?mine=1"><i class="ic ic-sheet"></i><b>我的筆記</b><small>收藏與編輯過的筆記</small></a>{drw}</nav>')
    i = s.index('<nav class="sitenav"')
    b = s.rfind('<body', 0, i)
    b = s.index('>', b) + 1 if b >= 0 else s.rindex('<div class="wrap">', 0, i)
    s = s[:b] + html + s[b:]
    j = s.rfind('</body>')
    U = _uc().CSS + _uc().JS + _mn().CSS + _mn().JS + _mn().EDIT_JS + _mn().SYNC_JS
    return s + JS + U if j < 0 else s[:j] + JS + U + s[j:]
