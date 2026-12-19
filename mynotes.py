"""上方選單「我的筆記」＋編輯模式的復原／放棄。
- 我的筆記：列出這台瀏覽器編輯過的小抄（個人筆記），和你加入的團隊（哪一團、打哪本、你的職位）。
- 編輯：每次改動自動存；加「↶ 上一步」「放棄這次編輯」，Ctrl+Z 也能復原、Ctrl+Y 重做。"""
import json
import gnav
from pathlib import Path

PAGES = []
for k, z, e, groups in gnav.CAT:
    for gz, ge, fights in groups:
        for code, name, links in fights:
            for h, t in links:
                if h.endswith('-guide.html'):
                    continue
                lab = h[:-5]
                key = {'m8s-blank': 'm8sb-', 'tea-blank': 'teab-', 'necronx-blank': 'necronempty-', 'seiryu-un': 'seiryuun-', 'cloud-of-darkness-chaotic': 'cloudofdarknesschaotic-', 'forked-tower-blood': 'forkedtowerblood-'}.get(lab, lab + 'b-')
                PAGES.append({'k': key, 'h': h, 'c': code, 'n': name, 'id': lab.replace('-blank', '')})
# necronx.html is retired (now a redirect to necronx-blank.html). Keep its old key so notes saved under it
# still sync and stay listed; opening it moves them to necronx-blank.html on this device.
PAGES += [{'k': 'necronxb-', 'h': 'necronx.html', 'c': 'EX', 'n': '極永恆黑暗（舊版）', 'id': 'necronx'}]
PAGES += [{'k': 'm8s-', 'h': 'm8s.html', 'c': 'M8S', 'n': '呼嘯之劍（版主筆記）', 'id': 'm8s'},
          {'k': 'tea-', 'h': 'tea.html', 'c': 'TEA', 'n': '絕亞歷山大（版主筆記）', 'id': 'tea'}]

CSS = r'''<style>
[data-cat="mine"]{--c:#a855f7}
@media (max-width:1560px){.gn-nav .gn-nen,.nav .nen{display:none}}
.nav .nzh,.nav .nen,.gn-nav .gn-nzh,.gn-nav .gn-nen,a.logo,.gn-logo{white-space:nowrap}
@media (max-width:1040px){[data-cat="mine"] .nzh,[data-cat="mine"] .gn-nzh,[data-cat="mine"] .car,[data-cat="mine"] .gn-car{display:none}}
.mn-body{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px 22px}
.mn-sec h4{margin:0 0 6px;font-size:.8rem;letter-spacing:.06em;color:var(--muted);display:flex;align-items:center;gap:6px}
.mn-sec h4 .ic{color:#a855f7}
.mn-it{display:grid;grid-template-columns:auto 1fr auto;gap:2px 10px;align-items:center;text-decoration:none;color:var(--fg);padding:7px 10px;border-radius:10px;border:1px solid transparent}
.rn-resume-link{display:block;width:fit-content;margin-top:8px;color:var(--accent,var(--fg));font-weight:700;font-size:.88rem}.mn-row{display:flex;align-items:center;gap:4px}.mn-row .mn-it{flex:1;min-width:0}
.mn-it:hover{background:color-mix(in srgb,#a855f7 10%,transparent);border-color:color-mix(in srgb,#a855f7 35%,transparent)}
.mn-it .mn-cd{grid-row:span 2;font:700 .72rem/1 ui-monospace,monospace;padding:5px 6px;border-radius:6px;background:color-mix(in srgb,#a855f7 16%,transparent);color:var(--fg);min-width:38px;text-align:center}
.mn-it b{font-size:.9rem}.mn-it small{color:var(--muted);font-size:.74rem;grid-column:2/4}
.mn-it .mn-tg{font-size:.7rem;padding:1px 7px;border-radius:999px;border:1px solid var(--line);color:var(--muted);white-space:nowrap}
.rn-edited{display:inline-block;margin-inline-start:6px;padding:0 6px;border-radius:999px;font-size:.7rem;line-height:1.6;color:var(--fg);border:1px solid color-mix(in srgb,#a855f7 45%,transparent);white-space:nowrap}
.mn-list{list-style:none;margin:0;padding:0;display:grid;gap:2px}
.mn-foot{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 10px 0;font-size:.88rem}
.mn-go{display:inline-flex;align-items:center;min-height:32px;box-sizing:border-box;padding:5px 8px;border-radius:6px;border:1px solid var(--line);color:var(--fg);background:var(--chip,var(--surface));text-decoration:none;font:inherit}
.mn-go:hover{border-color:color-mix(in srgb,#a855f7 45%,var(--line))}
@media(max-width:650px){.mn-go{min-height:44px}}
.mn-empty{color:var(--muted);font-size:.82rem;line-height:1.6;margin:2px 0;padding:6px 10px}
.mn-soon{font-size:.72rem;color:var(--muted);margin:6px 10px 0}
html[data-skin="pixel"] .mn-it,html[data-skin="pixel"] .mn-it .mn-cd{border-radius:0}
.mn-dr{border:1px solid color-mix(in srgb,#a855f7 40%,var(--line));border-radius:12px;padding:8px 12px;margin:0 0 10px}.mn-dr summary{cursor:pointer;font-weight:700}.mn-dr summary .ic{color:#a855f7}.mn-dr .mn-body{margin-top:8px;grid-template-columns:1fr}
.edhist{display:inline-flex;gap:6px;align-items:center}
.edhist small{color:var(--muted);font-size:11px}
.rn-note-sync-dialog{box-sizing:border-box;width:min(560px,calc(100vw - 24px));max-height:calc(100dvh - 24px);overflow:auto;color:var(--fg);background:var(--panel,var(--surface));border:1px solid var(--line);padding:16px;border-radius:12px}
.rn-note-sync-dialog [hidden]{display:none!important}.rn-note-sync-dialog::backdrop{background:#0007}
.rn-note-sync-dialog button,[data-note-sync-open]{font:inherit;min-height:32px;color:var(--fg);background:var(--chip,var(--surface));border:1px solid var(--line);border-radius:6px;padding:5px 8px;cursor:pointer}
.rn-sync-actions,.rn-sync-conflict{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.rn-sync-conflict{padding:8px 0;border-top:1px solid var(--line)}.rn-sync-conflict strong{flex-basis:100%}
@media(max-width:650px){.rn-note-sync-dialog button,[data-note-sync-open]{min-height:44px}}
/* 入口頁「繼續上次」橫條 */
.rns-catalog-continue .rn-resume-strip{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px;margin:0 0 14px;padding:10px 14px;border:1px solid color-mix(in srgb,var(--rn-focus,var(--accent)) 55%,var(--rn-border,var(--line)));border-radius:10px;background:var(--rn-surface,var(--panel))}
.rn-resume-text{flex:1 1 220px;min-width:0;margin:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 8px}
.rn-resume-k{color:var(--rn-muted,var(--muted));font-weight:650;font-size:.88rem}
.rn-resume-text b{font-size:1.05rem}.rn-resume-text small{color:var(--rn-muted,var(--muted));font-size:.85rem}
.rns-catalog-continue .rn-resume-go{flex:none;text-decoration:none}
/* 入口頁目錄：寫過的副本 */
.rns-catalog li.rn-has-note{box-shadow:inset 3px 0 0 var(--rn-focus,var(--accent))}
.rns-catalog .rn-note-meta{display:block;font-size:.78rem;font-weight:500;color:var(--rn-muted,var(--muted));line-height:1.35}
.rns-catalog .rn-note-pick[hidden]{display:none}
.rns-catalog.rn-mine-on .rn-timeline-cat{display:none!important}
.rn-mine-list[hidden]{display:none}
.rn-mine-list .rn-np-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:2px 16px}
.rn-mine-foot{margin:10px 0 2px}
/* 筆記清單列（入口頁「我的筆記」與懸浮面板共用） */
.rn-np-list{list-style:none;margin:0;padding:0}
.rn-np-row{display:grid;grid-template-columns:3.4em minmax(0,1fr) auto;align-items:center;gap:10px;min-height:48px;box-sizing:border-box;padding:6px 10px;border-radius:8px;color:var(--rn-text,var(--fg));text-decoration:none}
.rn-np-row:hover{background:var(--rn-tab-hover,color-mix(in srgb,var(--fg) 9%,transparent))}
.rn-np-row:focus-visible{outline:2px solid var(--rn-text,var(--fg));outline-offset:-2px}
.rn-np-row.is-current{background:var(--rn-action-tint,var(--panel));box-shadow:inset 3px 0 0 var(--rn-focus,var(--accent))}
.rn-np-code{font:700 .8rem/1 "Chakra Petch",ui-monospace,monospace;color:var(--rn-focus,var(--accent))}
.rn-np-txt{min-width:0}.rn-np-txt b{display:block;font-weight:700;line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rn-np-txt small{display:block;color:var(--rn-muted,var(--muted));font-size:.8rem;line-height:1.3}
.rn-np-tag{font-size:.75rem;padding:1px 8px;border-radius:999px;border:1px solid var(--rn-tab-line,var(--line));color:var(--rn-muted,var(--muted));white-space:nowrap}
/* 懸浮「我的筆記」面板：從右側滑出（手機從下方），關閉時滑回去。
   時長和曲線用全站動畫規格的共用變數（之後放進 rn_ui.css 的 :root，這裡先帶預設值）：進場 --rn-dur-panel＋--rn-ease-out，退場 --rn-dur-panel-out＋--rn-ease-in。
   只動 transform 和 opacity；減少動態效果時不做位移動畫。 */
:root{--rn-np-w:min(380px,100vw)}
.rn-np{position:fixed;z-index:62;top:var(--rn-nav-height,64px);right:0;bottom:0;width:var(--rn-np-w);box-sizing:border-box;display:flex;flex-direction:column;background:var(--rn-surface,var(--panel));color:var(--rn-text,var(--fg));border-left:1px solid var(--rn-border,var(--line));box-shadow:-12px 0 32px rgb(0 0 0/.3);
 transform:translateX(100%);visibility:hidden;transition:transform var(--rn-dur-panel-out,180ms) var(--rn-ease-in,cubic-bezier(.4,0,1,1)),visibility 0s linear var(--rn-dur-panel-out,180ms)}
.rn-np.is-open{transform:none;visibility:visible;transition:transform var(--rn-dur-panel,220ms) var(--rn-ease-out,cubic-bezier(.2,.8,.2,1)),visibility 0s}
.rn-np-scrim{position:fixed;inset:0;z-index:61;background:rgb(0 0 0/.3);opacity:0;visibility:hidden;transition:opacity var(--rn-dur-panel-out,180ms) linear,visibility 0s linear var(--rn-dur-panel-out,180ms)}
.rn-np-scrim.is-open{opacity:1;visibility:visible;transition:opacity var(--rn-dur-panel,220ms) linear,visibility 0s}
.rn-np-search[hidden]{display:none}
.rn-tab-space{display:block;height:0}
/* 側邊書籤分頁（取代原本的「我的筆記」浮動膠囊）：貼在螢幕右緣、直式書寫，樣子是「索引邊條」（站主 12/18 選定 B 款）：
   面板色底、強調色外框和左側色條。B 比較低調，所以外框用強調色（和頁面底色對比 ≥3:1），滑過或聚焦時往外探出一點、色條加粗、底色變淺。 */
body a.rns-rail.rn-ui-button.rn-tab{--rn-tab-r:calc(var(--rn-radius-control,7px) + 4px);--rn-tab-ac:color-mix(in srgb,var(--rn-focus,var(--accent)) 70%,var(--rn-text,var(--fg)));--rn-tab-bar:4px;--rn-tab-x:0px;
 position:fixed;z-index:60;right:0;left:auto;top:50%;bottom:auto;transform:translate(var(--rn-tab-x),-50%);
 writing-mode:vertical-rl;text-orientation:mixed;display:flex;align-items:center;justify-content:center;gap:8px;box-sizing:border-box;
 min-width:44px;min-height:0;width:auto;max-width:none;padding:16px 9px 16px 12px;margin:0;border-radius:var(--rn-tab-r) 0 0 var(--rn-tab-r);
 background:color-mix(in srgb,var(--rn-focus,var(--accent)) 8%,var(--rn-surface,var(--panel)));border:1px solid var(--rn-tab-ac);border-right:0;color:var(--rn-text,var(--fg));
 box-shadow:inset var(--rn-tab-bar) 0 0 var(--rn-tab-ac),-4px 4px 14px rgb(0 0 0/.18);
 font-size:15px;font-weight:700;letter-spacing:.14em;line-height:1;white-space:nowrap;text-decoration:none;
 transition:transform var(--rn-dur-panel-out,180ms) var(--rn-ease-in,cubic-bezier(.4,0,1,1)),background-color var(--rn-dur-fast,100ms),box-shadow var(--rn-dur-fast,100ms)}
body a.rns-rail.rn-ui-button.rn-tab:is(:hover,:focus-visible){--rn-tab-x:-6px;--rn-tab-bar:7px;background:color-mix(in srgb,var(--rn-focus,var(--accent)) 18%,var(--rn-surface,var(--panel)));color:var(--rn-text,var(--fg));border-color:var(--rn-tab-ac);
 transition:transform var(--rn-dur-panel-out,180ms) var(--rn-ease-in,cubic-bezier(.4,0,1,1)),background-color var(--rn-dur-fast,100ms),box-shadow var(--rn-dur-fast,100ms)}  /* 位移沿用面板的時長，關閉後焦點回到分頁時才不會比面板先跑 */
/* L3：651～1240px 寬時右側書籤分頁會蓋住時間軸列尾 11～24px；有分頁時時間軸右邊多留 48px（分頁寬＋間距），其他寬度不變 */
@media (min-width:651px) and (max-width:1240px){body.rn-has-tab #tl{margin-inline-end:48px}}
body.rn-np-open a.rns-rail.rn-ui-button.rn-tab{transition:transform var(--rn-dur-panel,220ms) var(--rn-ease-out,cubic-bezier(.2,.8,.2,1)),background-color var(--rn-dur-fast,100ms),box-shadow var(--rn-dur-fast,100ms)}
@media(prefers-reduced-motion:reduce){.rn-np,.rn-np.is-open,body a.rns-rail.rn-ui-button.rn-tab,body a.rns-rail.rn-ui-button.rn-tab:is(:hover,:focus-visible),body.rn-np-open a.rns-rail.rn-ui-button.rn-tab{transition:none}.rn-np-scrim,.rn-np-scrim.is-open{transition:none}}
html[data-skin="pixel"] body a.rns-rail.rn-tab{--rn-tab-r:0px}
body a.rns-rail.rn-tab .ic{flex:none;width:18px;height:18px;color:var(--rn-tab-ac)}
body a.rns-rail.rn-tab .rn-tab-n{font:700 12px/1 "Chakra Petch",ui-monospace,monospace;letter-spacing:0;text-combine-upright:all;min-width:20px;padding:4px 0;border-radius:999px;text-align:center;
 background:var(--rn-action-tint,var(--panel));color:var(--rn-text,var(--fg));border:1px solid color-mix(in srgb,var(--rn-tab-ac) 45%,transparent)}
body a.rns-rail.rn-tab .rn-tab-n:empty{display:none}
body a.rns-rail.rn-ui-button.rn-tab:focus-visible{outline:2px solid var(--rn-text,var(--fg));outline-offset:2px}
/* 打開時分頁跟著面板左緣一起滑出去，當關閉把手（時長和曲線同面板，逐格量過對齊） */
body.rn-np-open a.rns-rail.rn-ui-button.rn-tab{z-index:63;transform:translate(calc(-1 * var(--rn-np-w) + 1px),-50%)}
/* 手機：右緣直式分頁會壓到內文（內容只留 16px 邊距），改成貼底邊的分頁、面板從下方滑出；往下捲時讓開，往上捲再出現 */
@media(max-width:650px){
 body a.rns-rail.rn-ui-button.rn-tab{writing-mode:horizontal-tb;top:auto;bottom:0;right:16px;transform:translateY(var(--rn-tab-y,0px));min-height:44px;min-width:0;padding:0 16px calc(env(safe-area-inset-bottom)) 16px;gap:8px;letter-spacing:.06em;
  border:1px solid var(--rn-tab-ac);border-bottom:0;border-radius:var(--rn-tab-r) var(--rn-tab-r) 0 0;box-shadow:inset 0 var(--rn-tab-bar) 0 var(--rn-tab-ac),0 -4px 14px rgb(0 0 0/.18)}
 body a.rns-rail.rn-ui-button.rn-tab:is(:hover,:focus-visible){--rn-tab-y:-3px}
 body a.rns-rail.rn-ui-button.rn-tab.rn-tab-away,body.rn-np-open a.rns-rail.rn-ui-button.rn-tab{transform:translateY(110%)}
 body a.rns-rail.rn-tab .rn-tab-n{padding:4px 7px}
 .rn-tab-space{height:calc(52px + env(safe-area-inset-bottom))}
}
.rn-np-head{display:flex;align-items:center;gap:8px;padding:12px 12px 8px 16px}
.rn-np-head h2{flex:1;margin:0;font-size:var(--rn-section-type,20px)}
.rn-np-count{color:var(--rn-muted,var(--muted));font-size:.85rem;font-weight:650}
.rn-np-close{width:40px;height:40px;display:grid;place-items:center;font:inherit;border-radius:var(--rn-radius-control,7px);border:1px solid var(--rn-tab-line,var(--line));background:transparent;color:inherit;cursor:pointer}
.rn-np-close:hover{background:var(--rn-tab-hover)}.rn-np-close:focus-visible{outline:2px solid var(--rn-text,var(--fg));outline-offset:2px}
.rn-np-search{margin:0 16px 8px;min-height:40px;box-sizing:border-box;padding:6px 10px;font:inherit;border-radius:var(--rn-radius-control,7px);border:1px solid var(--rn-tab-line,var(--line));background:transparent;color:inherit}
.rn-np-body{flex:1;overflow:auto;overscroll-behavior:contain;padding:0 8px 8px}
.rn-np-sec{margin:8px 10px 4px;font-size:.75rem;font-weight:700;letter-spacing:.04em;color:var(--rn-muted,var(--muted))}
.rn-np-empty{margin:8px 10px;color:var(--rn-muted,var(--muted))}
.rn-np-foot{display:flex;gap:8px;padding:10px 16px calc(10px + env(safe-area-inset-bottom));border-top:1px solid var(--rn-border,var(--line))}
.rn-np-foot a{flex:1;justify-content:center;text-decoration:none}
@media(max-width:650px){
 .rn-np{top:auto;left:0;width:auto;height:76dvh;border-left:0;border-top:1px solid var(--rn-border,var(--line));border-radius:14px 14px 0 0;box-shadow:0 -12px 32px rgb(0 0 0/.45);transform:translateY(100%)}
 .rn-np.is-open{transform:none}
 .rn-np-scrim{background:rgb(0 0 0/.45)}
 .rn-np-row{min-height:52px}.rn-np-close{width:44px;height:44px}.rn-np-search{min-height:44px}
}
/* 手機篩選列（C3）：原本整排篩選固定在頂端（232px，加頂欄約占 37% 畫面）。
   手機改成跟著頁面捲走；捲過以後頂端只留一條 44px 精簡列：「職責」選單＋「其他篩選」（捲回篩選處）。桌機不變。 */
.rn-ctl-mini{display:none}
@media(max-width:650px){
 html:not([data-home]) .controls{position:static}
 .controls{scroll-margin-top:calc(var(--gn-off,0px) + 8px)}
 .rn-ctl-mini{position:fixed;z-index:57;left:0;right:0;top:var(--gn-off,0px);display:flex;align-items:center;gap:8px;box-sizing:border-box;min-height:52px;padding:4px 12px;
  background:color-mix(in srgb,var(--bg,var(--rn-surface)) 94%,transparent);backdrop-filter:blur(10px);border-bottom:1px solid var(--line,var(--rn-border));
  transform:translateY(-110%);visibility:hidden;transition:top .28s,transform var(--rn-dur-panel-out,180ms) var(--rn-ease-in,cubic-bezier(.4,0,1,1)),visibility 0s linear var(--rn-dur-panel-out,180ms)}
 .rn-ctl-mini.is-on{transform:none;visibility:visible;transition:top .28s,transform var(--rn-dur-panel,220ms) var(--rn-ease-out,cubic-bezier(.2,.8,.2,1)),visibility 0s}
 .rn-ctl-mini label{font-size:14px;color:var(--muted,var(--rn-muted));white-space:nowrap}
 .rn-ctl-mini select{flex:1;min-width:0;min-height:44px;font:inherit;font-size:16px;padding:0 8px;border-radius:var(--rn-radius-control,7px);border:1px solid var(--rn-tab-line,var(--line));background:var(--rn-surface,var(--panel));color:var(--rn-text,var(--fg))}
 .rn-ctl-mini button{min-height:44px;padding:0 12px;font:inherit;font-size:15px;font-weight:700;white-space:nowrap;border-radius:var(--rn-radius-control,7px);border:1px solid var(--rn-tab-line,var(--line));background:transparent;color:var(--rn-text,var(--fg));cursor:pointer}
 .rn-ctl-mini :is(select,button):focus-visible{outline:2px solid var(--rn-focus,var(--accent));outline-offset:2px}
}
@media(max-width:650px) and (prefers-reduced-motion:reduce){.rn-ctl-mini,.rn-ctl-mini.is-on{transition:none}}
/* 更多顯示選項（C6）：「版面」「項目」兩排預設收起，按鈕上寫目前設定；打開後記住 */
.rn-more-row{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px}
.rn-more-btn{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:4px 12px;font:inherit;font-size:13px;font-weight:700;border-radius:999px;border:1px solid var(--rn-tab-line,var(--line));background:transparent;color:var(--rn-text,var(--fg));cursor:pointer}
.rn-more-btn:hover{background:var(--rn-tab-hover)}.rn-more-btn:focus-visible{outline:2px solid var(--rn-focus,var(--accent));outline-offset:2px}
.rn-more-btn .rn-chev-s{transition:transform var(--rn-dur-fast,100ms)}.rn-more-btn[aria-expanded="true"] .rn-chev-s{transform:rotate(180deg)}
.rn-more-sum{font-size:13px;color:var(--muted,var(--rn-muted))}
.controls .bar[data-rn-more][hidden]{display:none}
@media(max-width:650px){.rn-more-btn{min-height:44px}}
/* 筆記頁起步提示（取代「尚未編輯」那段說明） */
.rn-start-hint{margin:0 0 10px;padding:8px 12px;border-left:3px solid var(--rn-focus,var(--accent));border-radius:0 8px 8px 0;background:var(--rn-action-tint,var(--panel));color:var(--rn-text,var(--fg));font-size:15px}
.rn-start-hint[hidden]{display:none}
/* 第一次來走查 C-1：筆記一直自動存進「我的筆記」，畫面要說出來。工具列放狀態；剛套用版主的版本時，在原地多一行和連結 */
.rn-saved{align-self:center;font-size:.82rem;color:var(--muted);white-space:nowrap}.rn-saved b{color:#22c55e;font-weight:700}
.rn-saved[hidden],body.rn-et-on .rn-saved{display:none}
.rn-saved-now{margin:8px 0 0;font-size:.88rem}.rn-saved-now b{color:#22c55e}.rn-saved-now a{font-weight:700;color:var(--accent,var(--fg))}
/* 頁首「打法：還沒填…」和「開始前先設定一下」「要從哪一版開始？」意思重疊：還在回答設定問題、打法又是空的時候先收起來，答完就回來（不支援 :has 的舊瀏覽器照舊顯示） */
body:has(#setup:not(.mini) .opts) #strat:has(.sv.empty){display:none}
body.rn-has-start-hint .blanknote,body.rn-setup-pending .blanknote{display:none}
/* 我的筆記依副本分組（12/18）：側欄、首頁、管理頁 */
.rn-np-gh{display:flex;align-items:baseline;gap:8px;margin-top:14px;font-size:.8rem;letter-spacing:0;color:var(--rn-text,var(--fg))}
.rn-np-row.in-g{grid-template-columns:minmax(0,1fr) auto}
.mn-count{margin:0 10px 6px;color:var(--muted);font-size:.85rem}.mn-count b{color:var(--fg);font-size:1rem}
.mn-groups{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:6px 22px}
.mn-grp{min-width:0}.mn-grp h4,.mn-team-h{display:flex;align-items:center;gap:8px;margin:8px 10px 2px;font-size:.85rem;letter-spacing:0;color:var(--fg)}
.mn-grp h4 .mn-cd{font:700 .72rem/1 ui-monospace,monospace;padding:4px 6px;border-radius:6px;background:color-mix(in srgb,#a855f7 16%,transparent)}
.mn-it.mn-in-g{grid-template-columns:minmax(0,1fr) auto}.mn-it.mn-in-g small{grid-column:1/3}
.mn-team-h small{font-weight:400;color:var(--muted);font-size:.75rem}
.mn-more{margin:6px 10px 0;color:var(--muted);font-size:.82rem}
.rn-nb-top{margin:0 0 10px}.rn-nb-count{margin:0 0 8px;color:var(--rn-muted,var(--muted));font-size:.9rem}.rn-nb-count:empty{display:none}
.rn-nb-top .rn-resume-strip{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px;margin:0 0 6px;padding:10px 14px;border:1px solid color-mix(in srgb,var(--rn-focus,var(--accent)) 55%,var(--rn-border,var(--line)));border-radius:10px;background:var(--rn-surface,var(--panel))}
.rn-nb-top .rn-resume-go{flex:none;text-decoration:none}
.rns-library .rns-list[data-rn-local-notes]{overflow:visible;border:0;background:none;border-radius:0}
.rns-list .rn-nb-group{list-style:none;margin:0 0 12px}
.rn-nb-gh{display:flex;align-items:baseline;gap:8px;margin:0 2px 6px;font-size:var(--rn-detail-type,16px);line-height:1.35}
.rn-nb-gh .rn-np-code{font-size:.85rem}
.rn-nb-items{list-style:none;margin:0;padding:0;overflow:hidden;border:1px solid var(--rns-line,var(--line));border-radius:10px;background:var(--rns-paper,var(--panel))}
.rns-library .rn-nb-group .rns-note-item>a{grid-template-columns:minmax(0,1fr) auto}
.rn-nb-group .rns-note-duty{display:none}
.rn-nb-pending[hidden]{display:none}
.rn-nb-pending{margin-top:22px;padding-top:12px;border-top:1px solid var(--rn-border,var(--line))}
.rn-nb-pending h2{margin:0 0 2px;font-size:var(--rn-detail-type,16px)}
.rn-nb-pending .rn-ui-help{margin:0 0 8px;color:var(--rn-muted,var(--muted))}
</style>'''


def li(prefix=''):
    p = prefix
    return (f'<li class="{p}ni" data-cat="mine"><a class="{p}nb {p}team" href="note-share.html?mine=1">'
            f'<i class="ic ic-book"></i><span class="{p}nzh">我的筆記</span></a></li>')



JS = r'''<script>
(function(){
var P=__PAGES__;
function g(k){try{return localStorage.getItem(k)}catch(e){return null}}
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function ago(t){if(!t)return '';var d=(Date.now()-t)/1000;return d<90?'剛剛':d<3600?Math.round(d/60)+' 分鐘前':d<86400?Math.round(d/3600)+' 小時前':Math.round(d/86400)+' 天前'}
var SL={mt:'MT',st:'ST',h1:'H1',h2:'H2',d1:'D1',d2:'D2',d3:'D3',d4:'D4',team:'全隊'};
function scoped(){var owner=g("rn-note-sync-owner");return !(owner&&resumeScope()!=="acct:"+owner)}
// 一份筆記的內容摘要；只有真的改過才算一份筆記，單純選底稿、開過頁面不算
function stats(k){var c=null;try{c=JSON.parse(g(k+'custom')||'null')}catch(e){}
  var tpl=g(k+'tpl');var n=c?Object.keys(c.rows||{}).length+Object.keys(c.press||{}).length:0,m=c?Object.keys(c.notes||{}).length:0,o=c?Object.keys(c.pos||{}).length+Object.keys(c.tags||{}).length+Object.keys(c.party||{}).length+(c.strat?1:0):0;
  // 選了「套用版主的版本」就算一份筆記（C2）：沒改內容也列出來，標「還沒改過」
  if(!(n||m||o))return tpl==='author'?{t:+(g(k+'mt')||0),role:g(k+'role')||'team',bits:['版主的版本','還沒改過']}:null;
  var bits=[];if(tpl==='author')bits.push('從版主的版本開始');if(n)bits.push('改了 '+n+' 招');if(m)bits.push('筆記 '+m+' 則');if(o&&!n&&!m)bits.push('有改站位／標籤');
  return {t:+(g(k+'mt')||0),role:g(k+'role')||'team',bits:bits}}
function mine(){var out=[];if(!scoped())return out;P.forEach(function(p){var s=stats(p.k);if(s)out.push({p:p,t:s.t,role:s.role,bits:s.bits})});
  out.sort(function(a,b){return b.t-a.t});return out}
function owner(){return g('rn-note-sync-owner')||'device'}
function roleUrl(h,role){return h+(role!=='team'&&Object.hasOwn(SL,role)?'#'+role:'')}
/* 我的筆記：側欄、首頁、管理頁都只讀這一份清單，數字一定一樣。
   每個副本的第一份來自頁面前綴（<前綴>custom）；之後新增的來自 rn-notebook.js 的本機索引（nb<id>-，網址 ?n=<id>）。 */
function notebook(){
  if(!scoped())return [];
  var out=mine().map(function(x){return {key:x.p.k,p:x.p,t:x.t,role:x.role,bits:x.bits,url:roleUrl(x.p.h,x.role),title:titleOf(x.p)}});
  var extra=window.RNNote&&RNNote.on?RNNote.all():[];
  extra.forEach(function(m){
    var p=P.find(function(x){return x.k===m.page});if(!p)return;
    var s=stats(m.key);if(!s)return;
    out.push({key:m.key,p:p,t:s.t,role:s.role,bits:s.bits,url:p.h+'?n='+m.id+(s.role!=='team'&&Object.hasOwn(SL,s.role)?'#'+s.role:''),title:m.title||defaultTitle(p)});
  });
  out.sort(function(a,b){return b.t-a.t});return out}
function defaultTitle(p){return p.c+' '+p.n}   // 預設名稱「副本代號＋王名」，兩份 M8S 才分得出來
// 依副本分組：最近改過的副本排前面，組內也照修改時間
function groupsOf(list){var by={},order=[];list.forEach(function(x){var k=x.p.id;if(!by[k]){by[k]={id:k,code:x.p.c,name:x.p.n.replace(/（版主筆記）$/,''),items:[]};order.push(by[k])}by[k].items.push(x)});return order}
// 接著上次：最近看過或改過的那份（排除目前開著的頁面）
function resumeNote(list,exclude){
  var scope=resumeScope(),r={};if(scope){try{r=JSON.parse(g('rn-resume:'+scope)||'{}')||{}}catch(e){}}
  var v=r.views&&typeof r.views==='object'?r.views:{},best=null,bt=-1;
  list.forEach(function(x){if(x.p.h===exclude)return;var t=Math.max(+v[x.p.h]||0,x.t||0);if(t>bt){bt=t;best=x}});
  return best}
function resumeScope(){
  try{
    var me=JSON.parse(g('raid-notes-sched')||'null')?.me;
    if(me?.id&&/^[a-zA-Z0-9_-]{1,128}$/.test(me.id))return 'acct:'+me.id;
    return me?.code?null:'guest';
  }catch(e){return null}
}
function recordNote(){
  var here=location.pathname.split('/').pop(),scope=resumeScope(),p=P.find(function(x){return x.h===here});
  var q=new URLSearchParams(location.search);
  if(!scope||scope==='guest'&&initialScope!==scope||!p||!document.getElementById('tl')||q.has('demo')||q.has('tour')||q.has('preview')||q.has('qa')||q.has('noStats')||q.has('gearDemo'))return;
  try{
    var k='rn-resume:'+scope,previous=JSON.parse(g(k)||'{}'),views=previous.views&&typeof previous.views==='object'?previous.views:{};
    views[p.h]=Date.now();localStorage.setItem(k,JSON.stringify({last:p.h,views:views}));
  }catch(e){}
}
var initialScope=resumeScope();
function resumeLinks(){
  var scope=resumeScope(),allViews={};if(scope){try{allViews=JSON.parse(g('rn-resume:'+scope)||'{}')||{}}catch(e){}}
  var host=document.getElementById('home-note-search');
  if(!host)return;
  var last=P.find(function(x){return x.h===allViews.last}),link=host.querySelector('.rn-resume-link');
  var saved=scope&&scope.startsWith('acct:')&&allViews.saved&&/^[a-f0-9]{36}$/.test(allViews.saved.id)&&typeof allViews.saved.title==='string'?allViews.saved:null;
  if(host.classList.contains('rns-catalog-continue')){resumeStrip(host,last,saved,allViews);return;}
  if(!last&&!saved){link?.remove();return;}
  if(!link){link=document.createElement('a');link.className='rn-resume-link';host.append(link);}
  var title='回到上次看的筆記：'+(saved?saved.title:titleOf(last)),href=saved?'note-share.html?note='+saved.id:last.h;
  if(link.getAttribute('href')!==href)link.href=href;
  if(link.textContent!==title)link.textContent=title;
}
function teams(){var db=null;try{db=JSON.parse(g('raid-notes-sched')||'null')}catch(e){}if(!db||!db.me||!db.teams)return [];
  var r=[];Object.keys(db.teams).forEach(function(id){var t=db.teams[id];var m=(t.members||[]).filter(function(x){return x.uid===db.me.id})[0];if(!m)return;
    var p=P.filter(function(x){return x.id===t.raid&&!/（版主筆記）/.test(x.n)})[0];r.push({t:t,m:m,p:p,id:id})});return r}
function fill(box){
  if(box.hasAttribute('data-rn-local-notes')){libraryFill(box);return}
  // 首頁：跟側欄、管理頁同一份清單、同一個數字；依副本分組。改名、刪除到「我的筆記」頁做。
  // 「接著上次」在首頁上方的找副本卡已經有一個，這裡不重複放
  var nb=notebook(),gs=groupsOf(nb),ts=teams(),h='',demo=new URLSearchParams(location.search).has("demo")||location.pathname.endsWith("/m8s-tour.html");
  var shown=gs.slice(0,6);
  if(nb.length){
    h+='<p class="mn-count"><b>'+nb.length+'</b> 份筆記・依副本分組</p><div class="mn-groups">';
    shown.forEach(function(gp){
      h+='<section class="mn-grp" aria-label="'+esc(gp.code+' '+gp.name)+'"><h4><span class="mn-cd">'+esc(gp.code)+'</span>'+esc(gp.name)+'</h4><ul class="mn-list">';
      gp.items.forEach(function(x){h+='<li><a class="mn-it mn-in-g" href="'+esc(x.url)+'"><b>'+esc(x.title)+'</b><span class="mn-tg">'+(SL[x.role]||'全隊')+'</span><small>'+esc(metaOf(x))+'</small></a></li>'});
      h+='</ul></section>'});
    h+='</div>';
    if(gs.length>shown.length)h+='<p class="mn-more">還有 '+(gs.length-shown.length)+' 個副本的筆記，在「全部筆記」裡。</p>';
  }
  var tr='';
  ts.forEach(function(x){if(!x.p)return;var slot=x.m.slot==='SUB'?'替補':x.m.slot,role=/^(MT|ST|H[12]|D[1-4])$/.test(x.m.slot)?'#'+x.m.slot.toLowerCase():'';
    tr+='<li><a class="mn-it" href="'+x.p.h+role+'"><span class="mn-cd">'+esc(x.p.c)+'</span><b>'+esc(x.p.n)+'</b><span class="mn-tg">'+esc(slot)+(x.m.job?' '+esc(x.m.job):'')+'</span><small>固定團「'+esc(x.t.name)+'」要打的副本</small></a></li>'});
  if(tr)h+='<h4 class="mn-team-h">固定團要打的副本<small>不算在筆記數裡</small></h4><ul class="mn-list">'+tr+'</ul>';
  if(!nb.length&&!tr)h='<div class="mn-sec mn-one"><p class="mn-empty">還沒有筆記。</p><div class="mn-foot"><a class="mn-go rn-ui-button rn-ui-primary" href="timeline-notes.html">選副本開始寫</a></div></div>';
  else h='<div class="mn-sec mn-one">'+(nb.length?'':'<p class="mn-empty">還沒有筆記。</p>')+h+'<div class="mn-foot"><a class="mn-go rn-ui-button rn-ui-secondary" href="note-share.html?mine=1">'+(nb.length?'全部 '+nb.length+' 份筆記':'我的筆記')+'</a>'+(demo?'':'<button type="button" class="rn-ui-button rn-ui-secondary" data-note-sync-open>筆記同步</button>')+'</div></div>';
  box.innerHTML=h}
/* 管理頁（note-share.html?mine=1）：同一份清單依副本分組；收藏另放「待轉換」，不算筆記數。
   每一列仍由分享模組的 RaidNoteDeviceLibraryRow 產生，改名、刪除流程不變。 */
var libFilling=false;
function libraryFill(box){
  if(!window.RaidNoteDeviceLibraryRow)return;
  libFilling=true;
  var sec=box.parentElement,empty=sec.querySelector('.rns-library-empty'),nb=notebook();
  box.querySelectorAll(':scope>.rn-nb-group,:scope>[data-rn-device-note]').forEach(function(x){x.remove()});
  groupsOf(nb).forEach(function(gp){
    var li=mk('li','rn-nb-group'),h=mk('h2','rn-nb-gh'),ul=mk('ul','rn-nb-items');
    h.append(mk('span','rn-np-code',gp.code),mk('span',null,gp.name));li.append(h,ul);
    gp.items.forEach(function(x){ul.append(window.RaidNoteDeviceLibraryRow({key:x.key,title:x.title,duty:x.p.c,url:x.url,meta:[SL[x.role]||'全隊',x.t?ago(x.t):''].filter(Boolean).join(' · ')}))});
    box.append(li)});
  var top=sec.querySelector('.rn-nb-top');if(!top){top=mk('div','rn-nb-top');sec.insertBefore(top,box)}
  var r=resumeNote(nb,null);top.replaceChildren(mk('p','rn-nb-count',nb.length?nb.length+' 份筆記・依副本分組':''));
  if(r){var st=mk('div','rn-resume-strip'),t=mk('p','rn-resume-text'),go=mk('a','rn-ui-button rn-ui-primary rn-resume-go','繼續');
    t.append(mk('span','rn-resume-k','接著上次'),mk('b',null,r.title),mk('small',null,[r.p.c,SL[r.role]||'全隊',r.t?ago(r.t):''].filter(Boolean).join('・')));
    go.href=r.url;go.setAttribute('aria-label','接著上次：'+r.title);st.append(t,go);top.append(st)}
  pendingBox(box);
  libFilling=false;libraryTidy(box);
  if(!box.dataset.rnNbObserved){box.dataset.rnNbObserved='1';new MutationObserver(function(){if(!libFilling)libraryTidy(box)}).observe(box,{childList:true,subtree:true})}
}
function pendingBox(box){
  var sec=box.parentElement,p=sec.querySelector('.rn-nb-pending');if(p)return p;
  p=mk('section','rn-nb-pending');p.hidden=true;p.setAttribute('aria-labelledby','rnNbPendingTitle');
  var h=mk('h2',null,'待轉換的收藏');h.id='rnNbPendingTitle';
  p.append(h,mk('p','rn-ui-help','收藏之後會轉成一般筆記，轉好之前先列在這裡，不算在筆記數裡。'),mk('ul','rns-list rn-nb-pending-list'));
  sec.append(p);return p}
// 收藏列（分享模組直接插進清單最前面）搬到「待轉換」；刪掉最後一份的副本組一起收掉；數字跟著更新
function libraryTidy(box){
  var p=pendingBox(box),list=p.querySelector('ul');
  box.querySelectorAll(':scope>li.rns-note-item:not([data-rn-device-note])').forEach(function(x){list.append(x)});
  box.querySelectorAll(':scope>.rn-nb-group').forEach(function(gp){if(!gp.querySelector('[data-rn-device-note]'))gp.remove()});
  var n=list.childElementCount;p.hidden=!n;p.querySelector('h2').textContent='待轉換的收藏（'+n+'）';
  var c=box.parentElement.querySelector('.rn-nb-count'),k=box.querySelectorAll('[data-rn-device-note]').length;if(c)c.textContent=k?k+' 份筆記・依副本分組':'';
  var empty=box.parentElement.querySelector('.rns-library-empty');if(empty)empty.hidden=box.childElementCount>0||box.getAttribute('aria-busy')==='true';
}
// 副本選單與時間軸筆記入口：自己編輯過的副本加「已編輯」，沒編輯的不另外標
function markEdited(){var ed={};mine().forEach(function(x){ed[x.p.h]=1});
  document.querySelectorAll('.gn-lk a,.lk a').forEach(function(a){if(a.closest('.rns-catalog'))return;var h=(a.getAttribute('href')||'').split('#')[0],on=!!ed[h],tag=a.parentElement.querySelector('.rn-edited[data-for="'+h+'"]');
    if(on&&!tag){tag=document.createElement('span');tag.className='rn-edited';tag.dataset.for=h;tag.textContent='已編輯';a.after(tag)}else if(!on&&tag)tag.remove()})}

function titleOf(p){return g('rn-note-title:'+owner()+':'+p.k)||defaultTitle(p)}
function full(p){var t=titleOf(p);return t.indexOf(p.c)===0?t:p.c+' '+t}
function metaOf(x){return x.bits.filter(function(b){return b.indexOf('從版主的版本開始')!==0}).concat(x.t?[ago(x.t)]:[]).join('・')}
function mk(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
// 入口頁「繼續上次」：一條橫條，右邊一個按鈕
function resumeStrip(host,last,saved,views){
  if(!last&&!saved){if(host.firstChild)host.replaceChildren();return}
  var href=saved?'note-share.html?note='+saved.id:last.h,name=saved?saved.title:full(last);
  var meta=saved?'收藏':[SL[g(last.k+'role')||'team']||'全隊',views.views&&views.views[last.h]?ago(views.views[last.h]):''].filter(Boolean).join('・');
  var box=host.querySelector('.rn-resume-strip');
  if(!box){box=mk('div','rn-resume-strip');var t=mk('p','rn-resume-text');t.append(mk('span','rn-resume-k','繼續上次'),mk('b'),mk('small'));
    var go=mk('a','rn-ui-button rn-ui-primary rn-resume-go','繼續');box.append(t,go);host.replaceChildren(box)}
  box.querySelector('b').textContent=name;box.querySelector('small').textContent=meta;
  var go=box.querySelector('a');if(go.getAttribute('href')!==href)go.href=href;go.setAttribute('aria-label','繼續上次：'+name);
}
function noteRow(x,cur,inGroup){var a=mk('a','rn-np-row'+(cur?' is-current':'')+(inGroup?' in-g':''));a.href=x.url||roleUrl(x.p.h,x.role);
  if(cur)a.setAttribute('aria-current','page');
  var txt=mk('span','rn-np-txt');txt.append(mk('b',null,x.title||titleOf(x.p)),mk('small',null,(cur?'目前開著・':'')+metaOf(x)));
  if(!inGroup)a.append(mk('span','rn-np-code',x.p.c));
  a.append(txt,mk('span','rn-np-tag',SL[x.role]||'全隊'));return a}
// 入口頁目錄（3B）：寫過的副本直接標進度；分類頁籤最後多一個「我的筆記」
function enhanceCatalog(){
  var cat=document.querySelector('.rns-catalog'),f=cat&&cat.querySelector('.rns-catalog-filters');if(!f)return;
  var ms=mine(),by={};ms.forEach(function(x){by[x.p.h]=x});
  cat.querySelectorAll('.rn-edited').forEach(function(t){t.remove()}); // 從頂欄面板複製來的小標籤；這裡改用進度文字
  cat.querySelectorAll('.rn-timeline-cat li').forEach(function(li){
    var a=li.querySelector('.gn-lk a,.lk a'),h=a&&(a.getAttribute('href')||'').split('#')[0],x=by[h],m=li.querySelector('.rn-note-meta');
    li.classList.toggle('rn-has-note',!!x);
    if(x){if(!m){m=mk('small','rn-note-meta');(li.querySelector('.gn-nm,.nm')||a.parentElement).append(m)}var t=metaOf(x);if(m.textContent!==t)m.textContent=t}else if(m)m.remove();
    if(!li.querySelector('[data-note-pick]')){var slot=mk('span','rn-note-pick');slot.dataset.notePick='';slot.hidden=true;li.append(slot)} // 預留：之後「選哪一份／新增一份」
  });
  var tab=f.querySelector('.rn-mine-tab'),list=cat.querySelector('.rn-mine-list');
  ms=notebook();   // 頁籤列出每一份（同副本多份也各一列）；上面卡片的進度只看第一份
  if(!ms.length){if(tab){if(tab.getAttribute('aria-pressed')==='true'){var first=f.querySelector('button');first&&first.click()}tab.remove();list&&list.remove()}return}
  if(!tab){
    tab=mk('button','rn-ui-button rn-ui-secondary rn-mine-tab');tab.type='button';tab.setAttribute('aria-pressed','false');f.append(tab);
    list=mk('div','rn-mine-list');list.hidden=true;f.after(list);
    tab.addEventListener('click',function(){if(tab.getAttribute('aria-pressed')==='true')return;
      f.querySelectorAll('button:not(.rn-mine-tab)').forEach(function(b){b.setAttribute('aria-pressed','false')});
      tab.setAttribute('aria-pressed','true');cat.classList.add('rn-mine-on');list.hidden=false});
    f.querySelectorAll('button:not(.rn-mine-tab)').forEach(function(b){b.addEventListener('click',function(){tab.setAttribute('aria-pressed','false');cat.classList.remove('rn-mine-on');list.hidden=true},true)});
  }
  tab.textContent='我的筆記 '+ms.length;tab.setAttribute('aria-label','我的筆記，'+ms.length+' 份');
  var ul=mk('ul','rn-np-list');ms.forEach(function(x){var li=mk('li');li.append(noteRow(x));ul.append(li)});
  var foot=mk('div','rn-mine-foot'),all=mk('a','rn-ui-button rn-ui-secondary','管理全部筆記');all.href='note-share.html?mine=1';foot.append(all);
  list.replaceChildren(ul,foot);
}
// 右側懸浮「我的筆記」：展開成快速切換面板（只列這台瀏覽器的筆記；沒有 JS 時仍是連到我的筆記頁的連結）
var panel=null;
function notesPanel(){
  var btn=document.querySelector('a.rns-rail');if(!btn||btn.dataset.rnPanel)return;btn.dataset.rnPanel='1';
  var here=location.pathname.split('/').pop();
  panel=mk('aside','rn-np');panel.id='rnNotesPanel';panel.inert=true;panel.setAttribute('aria-hidden','true');panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','rnNotesPanelTitle');
  var scrim=mk('div','rn-np-scrim');
  // 側邊書籤分頁：直式「我的筆記」＋份數（B 款索引邊條）
  var tabN=mk('span','rn-tab-n'),ic=mk('i','ic ic-sheet');ic.setAttribute('aria-hidden','true');
  btn.classList.remove('rn-ui-secondary');btn.classList.add('rn-tab');btn.replaceChildren(ic,mk('span','rn-tab-t','我的筆記'),tabN);document.body.classList.add('rn-has-tab');var sp=mk('div','rn-tab-space');sp.setAttribute('aria-hidden','true');btn.before(sp);
  function tabCount(){var n=notebook().length;tabN.textContent=n?String(n):'';btn.setAttribute('aria-label',n?'我的筆記，'+n+' 份':'我的筆記')}
  tabCount();panel.tabCount=tabCount;
  // 手機：往下捲時分頁讓開，往上捲再出現（面板開著時不動）
  // C4：手機的分頁貼在底邊，底下剛好有按鈕或連結（例如「備份與還原」「分享連結」）時也讓開，不會蓋住能按的東西
  var lastY=scrollY,down=false,phone=matchMedia('(max-width:650px)');
  function covers(){if(open||!phone.matches)return false;var w=btn.offsetWidth,h=btn.offsetHeight,R=document.documentElement.clientWidth-16,H=innerHeight,hit=false;
    [[R-w+6,H-h+4],[R-w/2,H-h+4],[R-6,H-h+4],[R-w+6,H-h/2],[R-w/2,H-h/2],[R-6,H-h/2],[R-w+6,H-6],[R-w/2,H-6],[R-6,H-6]].forEach(function(p){var els=document.elementsFromPoint(p[0],p[1]);for(var i=0;i<els.length;i++){var el=els[i];if(el===btn||btn.contains(el)||el===sp)continue;
      var c=el.closest('a,button,input,select,textarea,summary,label,[role="button"],[tabindex]');if(c&&!btn.contains(c))hit=true;break}});return hit}
  function place(){btn.classList.toggle('rn-tab-away',!open&&phone.matches&&(down||covers()))}
  addEventListener('scroll',function(){var y=scrollY;if(Math.abs(y-lastY)>=8){down=y>lastY&&y>80;lastY=y}place()},{passive:true});
  addEventListener('resize',place);setTimeout(place,300);panel.place=place;
  var head=mk('div','rn-np-head'),h=mk('h2',null,'我的筆記');h.id='rnNotesPanelTitle';var count=mk('span','rn-np-count');
  var x=mk('button','rn-np-close');x.type='button';x.setAttribute('aria-label','關閉');x.innerHTML='<span aria-hidden="true">&#10005;</span>';head.append(h,count,x);
  var search=mk('input','rn-np-search');search.type='search';search.placeholder='搜尋副本或名稱';search.setAttribute('aria-label','搜尋筆記');
  var body=mk('div','rn-np-body'),foot=mk('div','rn-np-foot');
  var nw=mk('a','rn-ui-button rn-ui-secondary','開新筆記');nw.href='timeline-notes.html';var mg=mk('a','rn-ui-button rn-ui-secondary','管理全部筆記');mg.href='note-share.html?mine=1';foot.append(nw,mg);
  panel.append(head,search,body,foot);document.body.append(scrim,panel);
  btn.setAttribute('role','button');btn.setAttribute('aria-expanded','false');btn.setAttribute('aria-controls','rnNotesPanel');
  function draw(){
    // 跟首頁、管理頁同一份清單、同一個數字；目前開著的那份也算在裡面
    var nb=notebook(),q=search.value.trim().toLowerCase();count.textContent=nb.length+' 份';search.hidden=nb.length<=8;if(search.hidden)q='';
    body.replaceChildren();
    if(!nb.length){body.append(mk('p','rn-np-empty','還沒有筆記。'));return}
    function list(items,inGroup){var ul=mk('ul','rn-np-list');items.forEach(function(x){var li=mk('li');li.append(noteRow(x,x.p.h===here&&!x.url.includes('?n='),inGroup));ul.append(li)});body.append(ul)}
    if(q){var hit=nb.filter(function(x){return (x.p.c+' '+x.title+' '+x.p.n).toLowerCase().indexOf(q)>=0});
      body.append(mk('h3','rn-np-sec','搜尋結果'));if(hit.length)list(hit,false);else body.append(mk('p','rn-np-empty','找不到「'+search.value.trim()+'」'));return}
    var r=resumeNote(nb,here);if(r){body.append(mk('h3','rn-np-sec','接著上次'));list([r],false)}
    groupsOf(nb).forEach(function(gp){var h=mk('h3','rn-np-sec rn-np-gh');h.append(mk('span','rn-np-code',gp.code),mk('span',null,gp.name));body.append(h);list(gp.items,true)});
  }
  // 開關：面板一直在頁面上，用 class 滑進滑出；關著時 inert，焦點和讀螢幕都進不去
  var open=false;
  function set(on){open=on;panel.classList.toggle('is-open',on);scrim.classList.toggle('is-open',on);panel.inert=!on;panel.setAttribute('aria-hidden',String(!on));
    document.body.classList.toggle('rn-np-open',on);btn.classList.remove('rn-tab-away');if(!on)setTimeout(place,0);btn.setAttribute('aria-expanded',String(on));
    if(on){search.value='';draw();(search.hidden?panel.querySelector('.rn-np-row,.rn-np-foot a'):search).focus({preventScroll:true})}else btn.focus({preventScroll:true})}
  panel.isOpen=function(){return open};
  btn.addEventListener('click',function(e){e.preventDefault();set(!open)});
  btn.addEventListener('keydown',function(e){if(e.key===' '){e.preventDefault();set(!open)}});
  x.onclick=scrim.onclick=function(){set(false)};search.oninput=draw;
  document.addEventListener('keydown',function(e){if(open&&e.key==='Escape'&&!panel.contains(e.target)){e.preventDefault();set(false)}});
  panel.addEventListener('keydown',function(e){
    if(e.key==='Escape'){e.preventDefault();set(false);return}
    if(e.key!=='Tab')return; // 有遮罩的對話框：Tab 只在面板裡轉
    var f=[].filter.call(panel.querySelectorAll('a,button,input:not([hidden])'),function(n){return n.offsetParent});if(!f.length)return;
    if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&document.activeElement===f[f.length-1]){e.preventDefault();f[0].focus()}});
  panel.redraw=draw;
}
// 筆記頁：還沒排過時，在時間軸上方的工具列下放一行起步提示
// 頁首版本徽章（C1）：原本固定寫「自己的版本」，選了「套用版主的版本」也不變。
// 改成跟著選擇走：還沒選時不顯示；版主的版本／空白自己寫，和下方「要從哪一版開始」那行同一個詞。
var justSaved=false;
// 第一次來走查 C-1：套用版主的版本（或改過任何一格）後，這份已經在「我的筆記」裡，但原本畫面沒說，想存檔的人找不到存檔鈕。
// 筆記工具列（大家找存檔鈕的地方）固定顯示「✓ 已自動儲存」；剛套用版主的版本那一次，在選版本的那張卡裡多一行和「打開我的筆記」。
function savedState(nk){
  var acts=document.querySelector('.rn-edit-entry-actions');if(!acts)return;
  var on=scoped()&&!!stats(nk),s=document.getElementById('rn-saved');
  if(on&&!s){s=mk('span','rn-saved');s.id='rn-saved';s.append(mk('b',null,'✓'),document.createTextNode(' 已自動儲存'));
    s.title='每次改動都會自動存進「我的筆記」（只存在這台瀏覽器）';var pk=acts.querySelector('.rnn-wrap');(pk||acts.firstChild).after(s)}
  if(s)s.hidden=!on;
  var box=document.getElementById('setup');
  if(justSaved&&on&&box&&box.classList.contains('mini')&&!document.getElementById('rn-saved-now')){
    var line=mk('p','rn-saved-now'),a=mk('a',null,'打開我的筆記');line.id='rn-saved-now';a.href='note-share.html?mine=1';
    line.append(mk('b',null,'✓'),document.createTextNode(' 已存進我的筆記（只存在這台瀏覽器）・'),a);box.append(line)}
}
function versionBadge(){
  var a=document.querySelector('.sitenav .vers a[aria-current="page"]'),here=location.pathname.split('/').pop(),p=P.find(function(x){return x.h===here});
  if(!a||!p||!document.getElementById('setup'))return;
  var v=g((window.RN_NK||p.k)+'tpl'),vers=a.closest('.vers');
  if(!a.dataset.rnOrig)a.dataset.rnOrig=a.textContent;
  // 剛選了版主的版本（選完會重新載入）：記下時間，讓這份排在我的筆記最前面，也讓同步知道有新筆記
  if(v==='author'&&!g((window.RN_NK||p.k)+'mt')){justSaved=true;try{localStorage.setItem((window.RN_NK||p.k)+'mt',String(Date.now()));dispatchEvent(new Event('rn-notes-changed'))}catch(e){}}
  vers.hidden=!v;if(v)a.textContent=v==='author'?'從版主的版本開始':'空白自己寫';
}
// 手機篩選精簡列（C3）：篩選列捲出畫面後出現；「職責」（和頁首同名）和原本的選單同步，「其他篩選」捲回篩選列
function mobileControls(){
  var c=document.querySelector('.controls'),sel=document.getElementById('role-sel');
  if(!c||!sel||c.dataset.rnMini||typeof IntersectionObserver!=='function')return;c.dataset.rnMini='1';
  var bar=mk('div','rn-ctl-mini'),lb=mk('label',null,'職責'),ms=mk('select'),go=mk('button',null,'其他篩選');
  ms.id='rn-ctl-mini-role';lb.htmlFor=ms.id;go.type='button';bar.setAttribute('role','group');bar.setAttribute('aria-label','目前的篩選');
  function copy(){ms.replaceChildren();[].forEach.call(sel.options,function(o){var n=new Option(o.textContent,o.value);ms.append(n)});ms.value=sel.value}
  copy();bar.append(lb,ms,go);document.body.append(bar);
  ms.addEventListener('change',function(){sel.value=ms.value;sel.dispatchEvent(new Event('change',{bubbles:true}));sel.dispatchEvent(new Event('input',{bubbles:true}))});
  sel.addEventListener('change',function(){if(ms.value!==sel.value)ms.value=sel.value});
  new MutationObserver(copy).observe(sel,{childList:true,subtree:true,characterData:true});
  go.addEventListener('click',function(){set(false);c.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});var f=c.querySelector('select,button');f&&f.focus({preventScroll:true})});
  function set(on){bar.classList.toggle('is-on',on);bar.inert=!on}
  set(false);
  new IntersectionObserver(function(es){var e=es[0];set(!e.isIntersecting&&e.boundingClientRect.bottom<0&&matchMedia('(max-width:650px)').matches)}).observe(c);
}
// 更多顯示選項（C6）：時間軸前面原本有 5 排控制項；不常改的「版面」「項目」收進一顆按鈕，按鈕旁寫出目前設定
function moreOptions(){
  var view=document.querySelector('.controls [role=group][aria-label="版面"]'),items=document.querySelector('.controls [role=group][aria-label="顯示項目"]');
  if(!view||!items||view.dataset.rnMore)return;
  var K='rn-more-opts',row=mk('div','rn-more-row'),b=mk('button','rn-more-btn'),sum=mk('span','rn-more-sum');
  b.type='button';b.id='rn-more-btn';b.append(mk('span',null,'更多顯示選項'),mk('span','rn-chev-s','▾'));b.firstChild.nextSibling.setAttribute('aria-hidden','true');
  [view,items].forEach(function(x){x.dataset.rnMore='1';x.id=x.id||('rn-more-'+(x===view?'view':'items'))});
  b.setAttribute('aria-controls',view.id+' '+items.id);row.append(b,sum);view.before(row);
  function summary(){
    var v=view.querySelector('button[aria-pressed="true"]'),off=[].filter.call(items.querySelectorAll('button[aria-pressed="false"]'),function(x){return !x.hidden&&x.style.display!=='none'}).map(function(x){return x.textContent.trim()});
    sum.textContent=(v?'版面：'+v.textContent.trim():'')+(off.length?'・不顯示'+off.join('、'):'');
  }
  function set(on,save){view.hidden=items.hidden=!on;b.setAttribute('aria-expanded',String(on));sum.hidden=on;if(save)try{on?localStorage.setItem(K,'1'):localStorage.removeItem(K)}catch(e){}}
  b.addEventListener('click',function(){set(view.hidden,true)});
  new MutationObserver(summary).observe(view,{attributes:true,subtree:true,attributeFilter:['aria-pressed']});
  new MutationObserver(summary).observe(items,{attributes:true,subtree:true,attributeFilter:['aria-pressed','hidden','style']});
  summary();set(g(K)==='1',false);
}
function startHint(){
  versionBadge();mobileControls();moreOptions();
  var eb=document.getElementById('edit-btn'),entry=document.querySelector('.rn-edit-entry'),here=location.pathname.split('/').pop(),p=P.find(function(x){return x.h===here});
  if(!eb||!entry||!p||!document.querySelector('.blanknote'))return;
  var nk=window.RN_NK||p.k,c=null;savedState(nk);try{c=JSON.parse(g(nk+'custom')||'null')}catch(e){}
  var used=c&&['rows','press','notes','pos','tags','party'].some(function(k){return c[k]&&Object.keys(c[k]).length})||c&&c.strat;
  // 「開始前先設定／要從哪一版開始」還沒選時，那張卡就是第一步：不再疊一行提示和「尚未編輯」說明
  var setup=document.getElementById('setup'),pending=!!(setup&&!setup.classList.contains('mini')&&setup.offsetParent);
  document.body.classList.toggle('rn-setup-pending',pending&&!used);
  var show=!used&&!pending&&g(nk+'tpl')!=='author'&&eb.getAttribute('aria-pressed')!=='true',hint=document.getElementById('rn-start-hint');
  if(show&&!hint){hint=mk('p','rn-start-hint','還沒排減傷。先按「編輯減傷」，從第一招開始填。');hint.id='rn-start-hint';entry.after(hint)}
  if(hint)hint.hidden=!show;document.body.classList.toggle('rn-has-start-hint',show);
  if(!eb.dataset.rnHint){eb.dataset.rnHint='1';new MutationObserver(startHint).observe(eb,{attributes:true,attributeFilter:['aria-pressed']});
    if(setup)new MutationObserver(startHint).observe(setup,{attributes:true,attributeFilter:['class','hidden','style']})}
}
function all(){document.querySelectorAll('.mn-body,[data-rn-local-notes]').forEach(fill);resumeLinks();markEdited();if(typeof document.querySelector!=='function')return;enhanceCatalog();notesPanel();if(panel){panel.tabCount();if(panel.isOpen())panel.redraw()}startHint()}
recordNote();all();
addEventListener('pageshow',all);addEventListener('storage',all);addEventListener('rn-user-changed',all);
addEventListener('rn-notes-changed',all);addEventListener('rn-notes-synced',all);addEventListener('rn-shelf-ready',all);
if(document.readyState!=='complete')addEventListener('load',all);
})();
</script>'''.replace('__PAGES__', json.dumps(PAGES, ensure_ascii=False))

# 編輯模式：復原上一步／放棄這次編輯（小抄頁才有）
EDIT_JS = r'''<script>
(function(){
if(typeof saveCustom!=="function"||!document.getElementById("edbar"))return;
var KM=String(saveCustom).match(/"([a-z0-9]+-)custom"/);var PFX=window.RN_NK||(KM?KM[1]:null);
var raw=saveCustom,cur=JSON.stringify(custom),stack=[],rs=[],snap=null,muted=false;
function set(c){muted=true;custom=JSON.parse(c);cur=c;raw();muted=false;try{applyAssign()}catch(e){}render();ui()}
saveCustom=function(){var nx=JSON.stringify(custom);if(!muted&&nx!==cur){stack.push(cur);rs=[];if(stack.length>80)stack.shift()}cur=nx;raw();
  if(PFX){try{localStorage.setItem(PFX+"mt",Date.now())}catch(e){}}dispatchEvent(new Event("rn-notes-changed"));ui()};
var bx=document.querySelector("#edbar .edbtns"),dn=document.getElementById("ed-done");
var w=document.createElement("span");w.className="edhist";
var u=document.createElement("button");u.type="button";u.textContent="↶ 上一步";u.title="取消剛才的一個修改（Ctrl+Z）";
var d=document.createElement("button");d.type="button";d.textContent="放棄這次編輯";
w.append(u,d);
function editGroup(label,items,cls){
  var group=document.createElement("div");group.className="rn-ed-group "+(cls||"");group.setAttribute("role","group");group.setAttribute("aria-label",label);
  var h=document.createElement("strong");h.textContent=label;
  var tools=document.createElement("div");tools.className="rn-ed-actions";items.filter(Boolean).forEach(function(x){tools.append(x)});
  group.append(h,tools);return group;
}
var importButton=document.getElementById("ed-import"),exportButton=document.getElementById("ed-export"),reset=document.getElementById("ed-reset"),q=document.getElementById("sop-q");
bx.append(
  editGroup("分享與備份",[importButton,exportButton,q?.closest(".sophelp")||q],"rn-ed-share"),
  editGroup("復原與重設",[w,reset],"rn-ed-history"),
  editGroup("結束編輯",[dn],"rn-ed-finish")
);bx.classList.add("rn-ed-groups");
var editorText=document.querySelector("#edbar .edtxt");
if(editorText)for(var child of editorText.childNodes)if(child.nodeType===Node.TEXT_NODE)child.textContent=child.textContent.replace("改動只存在你自己的瀏覽器。","改動會先存到這台瀏覽器。");
var tip=document.createElement("small");tip.style.cssText="display:block;margin-top:4px;color:var(--muted)";tip.textContent="每改一格都會自動存。改錯按工具列的「上一步」（Ctrl＋Z），上一步按過頭用 Ctrl＋Y 重做；整個不要按「放棄」。Ctrl＋S 儲存並結束編輯（Mac 用 ⌘）。";
document.querySelector("#edbar .edtxt").append(tip);
// 編輯說明收成「怎麼編輯？」：第一次編輯時展開，之後預設收起
(function(){var box=document.querySelector("#edbar .edtxt");if(!box)return;var help=document.createElement("details"),sum=document.createElement("summary");
  help.className="rn-ed-help";sum.textContent="怎麼編輯？";help.append(sum);
  [].slice.call(box.childNodes).forEach(function(n){if(n.nodeName==="B"||n.id==="ed-count")return;if(n.nodeType===Node.TEXT_NODE&&!n.textContent.trim())return;if(n.nodeType===Node.TEXT_NODE)n.textContent=n.textContent.replace(/^[\s\u3000]+/,"");help.append(n)});
  var line=document.createElement("span");line.className="rn-ed-line";line.textContent="在每一招下面按「＋ 減傷」，每改一格都會自動存。上一步、儲存在上面的工具列。";
  box.append(line,help);var seen=false;try{seen=localStorage.getItem("rn-edit-help-seen")==="1"}catch(e){}help.open=!seen;
  help.addEventListener("toggle",function(){if(!help.open)try{localStorage.setItem("rn-edit-help-seen","1")}catch(e){}});
  new MutationObserver(function(){if(document.getElementById("edbar").hidden&&help.open)try{localStorage.setItem("rn-edit-help-seen","1")}catch(e){}}).observe(document.getElementById("edbar"),{attributes:true,attributeFilter:["hidden"]});
})();
/* 編輯工具（上巴哈前必修）：不另外加一條列。按「編輯減傷」後，原本跟著捲動的筆記工具列就變成編輯工具：
   「編輯中」狀態＋上一步｜放棄、還原預設｜儲存並結束編輯；貼文字、分享、備份先收起來。
   站主選 A：編輯工具在同一列展開（B「下方第二列」已拿掉）。 */
var entry=document.querySelector(".rn-edit-entry");
var mac=/Mac|iPhone|iPad/.test(navigator.platform||""),K=mac?"⌘":"Ctrl＋";
function svg(d){return '<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+d+'</svg>'}
var ICON={undo:'<path d="M7.5 5 3.5 9l4 4"/><path d="M4 9h7.5a4.5 4.5 0 0 1 0 9H9"/>',discard:'<path d="M10 3a7 7 0 1 1-6.6 4.7"/><path d="M3 3v4.7h4.7"/><path d="m7.5 8 5 5m0-5-5 5"/>',
  reset:'<path d="M3.5 5.5h13M8 5.5V3.5h4v2m2.8 0-.8 11H6l-.8-11"/><path d="M8.5 9v4.5m3-4.5v4.5"/>',pen:'<path d="m12.5 4 3.5 3.5L7.5 16H4v-3.5z"/><path d="m11 5.5 3.5 3.5"/>'};
function tbtn(cls,icon,label,keys){var b=document.createElement("button");b.type="button";b.className="rn-et-btn "+cls;b.innerHTML=svg(ICON[icon]);b.setAttribute("aria-label",label);b.title=label+(keys?"（"+keys+"）":"");if(keys)b.setAttribute("aria-keyshortcuts",keys.replace("⌘","Meta+").replace("Ctrl＋","Control+"));return b}
var tools=document.createElement("div");tools.className="rn-et";tools.setAttribute("role","toolbar");tools.setAttribute("aria-label","編輯工具");tools.hidden=true;
var state=document.createElement("span");state.className="rn-et-state";state.innerHTML=svg(ICON.pen)+'<b>編輯中</b>';
var st=document.createElement("span");st.className="rn-et-status";st.setAttribute("role","status");
var tu=tbtn("rn-et-undo","undo","上一步",K+"Z");tu.title="上一步（"+K+"Z）・按過頭可重做（"+K+"Y）";tu.setAttribute("aria-keyshortcuts",(mac?"Meta+Z Meta+Y":"Control+Z Control+Y"));
var sep=document.createElement("span");sep.className="rn-et-sep";sep.setAttribute("aria-hidden","true");
var td=tbtn("rn-et-danger","discard","放棄這次所有改動");
var tr=tbtn("rn-et-danger","reset","還原預設");
var tdone=document.createElement("button");tdone.type="button";tdone.className="rn-et-done";tdone.setAttribute("aria-keyshortcuts",mac?"Meta+S":"Control+S");
var row=document.createElement("div");row.className="rn-et-row";row.append(tu,sep,td,tr,tdone);
var ask=document.createElement("div");ask.className="rn-et-ask";ask.setAttribute("role","group");ask.hidden=true;
var askT=document.createElement("span"),askGo=document.createElement("button"),askNo=document.createElement("button");
askGo.type=askNo.type="button";askGo.className="rn-et-go";askNo.className="rn-et-no";askNo.textContent="繼續編輯";ask.append(askT,askGo,askNo);
tools.append(state,st,row,ask);
if(entry)(entry.querySelector(".rn-edit-entry-actions")||entry).append(tools);
// 頁面原本的確認框照用（同一份還原邏輯），只是改成在工具列原地確認後直接執行
function confirmed(btn){var o=window.openModal;window.openModal=function(a,b,c,dd,ee,go){go()};try{btn.onclick()}finally{window.openModal=o}}
var asking=null;
function askOpen(kind){asking=kind;ask.hidden=false;row.hidden=true;
  askT.textContent=kind==="discard"?"放棄這次所有改動？":"整份還原成預設？你自訂的減傷、站位、標籤都會清掉";askGo.textContent=kind==="discard"?"放棄":"還原預設";askAria();askNo.focus()}
function askClose(back){asking=null;ask.hidden=true;row.hidden=false;if(back)back.focus()}
function askAria(){ask.setAttribute("aria-label",askT.textContent)}
td.onclick=function(){askOpen("discard")};tr.onclick=function(){askOpen("reset")};
askNo.onclick=function(){var k=asking;askClose(k==="discard"?td:tr)};
askGo.onclick=function(){var k=asking;askClose(null);
  if(k==="discard"){if(snap!==null&&snap!==cur){stack=[];rs=[];set(snap);toastMsg("已放棄這次的改動")}}
  else if(reset)confirmed(reset);
  tu.focus()};
ask.addEventListener("keydown",function(e){if(e.key==="Escape"){e.preventDefault();askNo.click()}});
tu.onclick=function(){u.click()};tdone.onclick=function(){dn.click()};
// 編輯時提示泡泡放在工具列下緣之下，不疊在按鈕上（L9 原本固定 76px）
var tq=false;function toastSpot(){tq=false;if(!editing||!entry)return;var r=entry.getBoundingClientRect();document.body.style.setProperty("--rn-toast-top",Math.round(Math.max(76,r.top<innerHeight?r.bottom+8:76))+"px")}
addEventListener("scroll",function(){if(editing&&!tq){tq=true;requestAnimationFrame(toastSpot)}},{passive:true});addEventListener("resize",function(){toastSpot()});
function toolsPlace(){tools.hidden=!editing;toastSpot();document.body.classList.toggle("rn-et-on",!!editing);if(!editing&&asking)askClose(null)}
function toolsUi(){var n=stack.length,changed=!d.disabled,long=changed?"儲存並結束編輯":"結束編輯",short=changed?"儲存":"結束";
  tu.disabled=!n;td.disabled=!changed;
  tdone.innerHTML='<span class="rn-et-long">'+long+'</span><span class="rn-et-short" aria-hidden="true">'+short+'</span>';tdone.setAttribute("aria-label",long);tdone.title=long+"（"+K+"S）";
  st.innerHTML='<span class="rn-et-l">已自動存在這台瀏覽器・</span>'+(n?n+' 處改動':(changed?'有改動':'還沒改動'));
  toolsPlace()}
// L4：這次沒改任何東西時，按鈕只寫「結束編輯」（每格本來就自動存，沒改就不必說儲存）
function ui(){u.disabled=!stack.length;d.disabled=snap===null||snap===cur;dn.textContent=d.disabled?"結束編輯":"儲存並結束編輯";u.style.opacity=u.disabled?.45:1;d.style.opacity=d.disabled?.45:1;toolsUi()}
u.onclick=function(){if(stack.length){rs.push(cur);set(stack.pop())}};
function redo(){if(rs.length){stack.push(cur);set(rs.pop())}}
d.onclick=function(){if(snap===null||snap===cur)return;openModal("放棄這次編輯","會回到你按「編輯減傷」之前的樣子，這次改的都不會留下。","放棄修改",null,false,function(){stack=[];rs=[];set(snap);modal.hidden=true;toastMsg("已回到編輯前的樣子")})};
var eb=document.getElementById("edit-btn");
new MutationObserver(function(){var on=eb.getAttribute("aria-pressed")==="true";if(on&&snap===null){snap=cur;stack=[];rs=[];ui()}if(!on)snap=null;toolsPlace()}).observe(eb,{attributes:true,attributeFilter:["aria-pressed"]});
// 快捷鍵：Ctrl/⌘+Z 上一步、Ctrl/⌘+Y 或 Ctrl/⌘+Shift+Z 重做、Ctrl/⌘+S 儲存並結束。對話框開著或游標在輸入框裡時不動作（Ctrl+S 仍擋掉瀏覽器的「另存網頁」）
document.addEventListener("keydown",function(e){if(!editing||!(e.ctrlKey||e.metaKey)||e.altKey)return;var k=e.key.toLowerCase();if(e.shiftKey&&k==="z")k="y";else if(e.shiftKey)return;if(k!=="z"&&k!=="s"&&k!=="y")return;
  if(k==="s")e.preventDefault();
  var t=e.target;if(t&&(t.tagName==="INPUT"||t.tagName==="TEXTAREA"||t.tagName==="SELECT"||t.isContentEditable))return;
  if(typeof modal!=="undefined"&&modal&&!modal.hidden||document.querySelector("dialog[open]"))return;
  e.preventDefault();if(k==="z")u.click();else if(k==="y")redo();else dn.click()});
addEventListener("rn-note-reload",function(e){if(PFX!==e.detail||editing)return;location.reload()});
ui();
})();
</script>'''

SYNC_JS = "<script>" + Path(__file__).with_name("notes_sync.js").read_text(encoding="utf-8").replace("__RN_SYNC_PAGES__", json.dumps(PAGES, ensure_ascii=False)) + "</script>"
