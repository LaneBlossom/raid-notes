// BiS 配裝來源：選副本和職業，先看到有哪些 GCD 檔位、每檔有哪些版本（畢業／開荒／平衡，和配裝比較同一個樣子），
// 點一格就在下面列出那套的每一格（圖示、名稱、裝等、魔晶石、取得方式）和「在配裝比較打開這套」。
// 本站算的（bis-own.js）排在上面，外站原表放在「對照」；每套都標來源（BisUI.srcTag）。
// 計算全用 bis-compare.js 的 BisCompareModel（和配裝比較同一份資料、同一套算法）；這頁不寫任何存檔。
(function(root){
'use strict';
const VERSION='3';
const doc=root.document,$=id=>doc.getElementById(id);
if(!doc||!$('libResult'))return;
// Data: the shared file bis-data-load.js read (window.RNBisData), else a <script type="application/json"> block of that id.
const block=id=>root.RNBisData&&id in root.RNBisData?root.RNBisData[id]:JSON.parse(doc.getElementById(id)?.textContent||'null');
const data={catalog:block('catalog'),dutyConfig:block('dutyConfig'),meldData:block('meldData'),stones:block('stones'),teaPresets:block('teaPresets'),
 extraDutyPresets:block('extraDutyPresets'),marketAlternatives:block('rnMarketAlternatives'),recipeResults:block('rnRecipeResults'),foods:block('rnFoods')||{foods:{},later:{},presets:{}}};
const core=root.BisCore.create(data),M=root.BisCompareModel.create(core,data),iconIds=block('rnIconIds')||{};
const UI=root.BisUI,lib=JSON.parse($('libData').textContent);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const dutySel=$('libDuty'),jobSel=$('libJob'),out=$('libResult');
const ORDER=['cruiser','ucob','uwu','tea','dsr','top','fru'];
const dutyName=d=>d==='cruiser'?(root.RNNames?.tier?.('cruiser')||'中重量級')+'零式 M5S～M8S':core.duties[d]?.[0]||lib.duties[d][0];  // the name 換裝建議 and 配裝比較 show (絕亞歷山大, not 絕亞)
const jobName=j=>core.profiles[j]?.name||j;

for(const k of ORDER)dutySel.add(new Option(dutyName(k),k));
for(const k of lib.jobs)jobSel.add(new Option(jobName(k),k));
const args=new URLSearchParams(root.location.search);
dutySel.value=ORDER.includes(args.get('duty'))?args.get('duty'):'tea';
jobSel.value=lib.jobs.includes(args.get('job'))?args.get('job'):'PLD';

// ---- one set, full
function icon(g){
 const id=iconIds[g?.id];
 return id?'<img class="ic" width="30" height="30" alt="" loading="lazy" referrerpolicy="no-referrer" data-ph="'+esc((g?.slot||'裝').slice(0,1))+'" src="'+esc(M.iconSrc(id))+'">':'<span class="ic" aria-hidden="true">'+esc((g?.slot||'裝').slice(0,1))+'</span>';
}
// Materia as text, same stones grouped: 暴擊 XII ×2・直擊 XII (as bis-set.js shows them)
function meldText(c,ids){
 const counts=new Map();
 for(const id of ids.filter(Boolean)){const n=c.gcdGemName(id).replace(/（.*?）$/,'');counts.set(n,(counts.get(n)||0)+1)}
 return [...counts].map(([n,k])=>n+(k>1?' ×'+k:'')).join('・');
}
// How a piece is had, in a few words. The 本站建議 file's kinds (gk/pk/bk: [kind, tomestones, 'savage'?]) decide 開荒,
// but they are coarse: 'raid' covers savage drops and tome gear upgraded with savage materials alike, 'old' any older
// piece. So the words come from the page's own route (bis-core itemRoute), which knows each family; the file's kind only
// adds the tomestone count, and names the piece when the route does not know it.
// 第 13 批: the i760 armor and accessories take materials also sold for hunt and 24-man raid tokens (rules.mjs);
// only the weapon's material is savage-only. This tier's tome gear is bought with 數理 (bis-core tomeCost), never 詩學;
// 改良型綠咬鵑 and older tome upgrades: which tomestone the piece was bought with is not checked, so no tomestone is named.
const UPGRADE=(r,g)=>/瑟歐涅/.test(r.name)?(['武器','盾牌'].includes(g?.slot)?'數理＋零式素材升級':'數理＋強化材料升級'):/神典石/.test(r.name)?'神典石裝＋素材升級':'製作裝＋素材升級';
const KIND={craft:'生產／市場',old:'舊裝',relic:'武器任務'};
function howText(c,g,k){
 const r=c.itemRoute(g);
 // This tier's tome gear (bis-calc kind tomes, counted by bis-core tomeCost: 數理), with its material if upgraded
 // (數理 825 石＋疾雷強化纖維). bis-calc's own label says 詩學; the page never reads it.
 if(k&&k[0]==='tome')return '數理'+(k[1]?' '+k[1]+' 石':'')+(r.type==='upgrade'&&/＋([^；]+)；/.exec(r.cost||'')?'＋'+/＋([^；]+)；/.exec(r.cost)[1]:'');
 if(r.type==='upgrade')return UPGRADE(r,g);
 if(r.type!=='unknown'&&r.short)return r.short;
 if(k&&k[0]==='raid')return k[2]==='savage'?'零式':'絕本';
 return k&&KIND[k[0]]||r.short||'';
}
// One slot. df: differs from the set it is compared with (said in words, not only by the mark).
function gearRow(c,pieces,k,df,kind){
 const row=pieces[k],g=row?.gear,cap=c.dutyCap(),tag=df?'<span class="df-t">不同</span>':'';
 const li='<li'+(df?' class="df"':'')+(g&&!g.simulated?' data-id="'+g.id+'"':'')+(g&&!g.simulated&&iconIds[g.id]?' data-ic="'+esc(M.iconSrc(iconIds[g.id]))+'"':'')+'><span class="slot">'+esc(k)+tag+'</span>';
 if(!g)return li+'<span class="ic" aria-hidden="true"></span><span><span class="n muted">這格沒有放裝備</span></span></li>';
 if(g.simulated)return li+icon(g)+'<span><span class="n" title="'+esc(g.n)+'">'+esc(g.n)+'</span><span class="why">屬性參考，不是可取得的裝備</span></span></li>';
 const synced=g.il>cap,ms=meldText(c,row.melds||[]),how=howText(c,g,kind),far=fieldOf(c,g,kind);
 // Two lines a slot (name and how it is had; item level and materia).
 return li+icon(g)+'<span class="tx"><span class="nl"><span class="n" title="'+esc(g.n)+'">'+esc(g.n)+'</span>'+(how?'<span class="how">'+esc(how)+'</span>':'')+'</span><span class="sub"><span class="il">i'+g.il+(synced?' → 同步 i'+cap:'')+'</span>'+
  (ms?'<span class="ms'+(synced?' off':'')+'">'+esc(ms)+(synced?'（同步後不生效）':'')+'</span>':'<span class="ms none">沒鑲</span>')+'</span>'+(far?'<span class="far">'+FAR+'</span>':'')+'</span></li>';
}
// ---- 三種套（站主 2026-12-23）：分頁，一次看一種；每種的一句話讀 M.ownWords（bis-compare.js，和配裝比較同一份，這頁不另寫），
// 各自突顯不同的數字。
const words=(d,meal)=>M.ownWords(d,meal);
// 開荒這一檔：檔裡有開荒（t.p，'g' 是和畢業同一套）才顯示；沒有就整個不出現，不寫「計算中」（站主：不能按的開荒直接拿掉，
// 不然會以為只是還沒出）。照檔案判斷，之後補上資料就會自己出現。
const progState=t=>t.p?'ok':'none';
// 難拿的地圖裝備（平衡要省掉的）：新月島、博茲雅、優雷卡的防具和飾品；光武三種都可以用，不算。
// engine 6 起三種配裝都不用這些（站主 2026-12-25），平衡卡不再寫「沒有用到…」：說明頁講過一次就好；真的省掉或還用到才寫。
const HARD=/新月島|博茲雅|優雷卡/;
function hardOf(c,g){if(!g||g.simulated)return '';const r=c.itemRoute(g);if(r.type==='relic')return '';const s=(r.short||'')+' '+(r.name||'');return HARD.test(s)?(s.match(HARD)[0]):r.type==='field'?'獨立地圖':''}
// 獨立地圖的裝備另外標一句，和換裝建議「下一步」同一個說法（bis-near-card.js needText 的 field，bis-ocr 3236e42）。
// 認得出來的三種：bis-core 的路線類型 field（engine 5 起）、本站建議檔的取得方式 field、平衡套「難拿的」同一個判斷。
const FAR='要跑獨立地圖';
const fieldOf=(c,g,k)=>!!(g&&!g.simulated&&(k?.[0]==='field'||hardOf(c,g)));
const SVG={
 link:'<svg class="sv" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6.8 9.2a2.6 2.6 0 0 0 3.7 0l2.2-2.2a2.6 2.6 0 0 0-3.7-3.7l-.9.9M9.2 6.8a2.6 2.6 0 0 0-3.7 0L3.3 9a2.6 2.6 0 0 0 3.7 3.7l.9-.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
 image:'<svg class="sv" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><rect x="2" y="3" width="12" height="10" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="m3.5 11.5 3.2-3.4 2.3 2.3 1.5-1.4 2 2.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="10.6" cy="6" r="1.1" fill="currentColor"/></svg>',
 go:'<svg class="sv" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2 8h9.2M7.8 4.4 11.4 8l-3.6 3.6M13.6 3.2v9.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 clock:'<svg class="sv" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.8V8l2.2 1.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
 check:'<svg class="sv" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m3.2 8.4 3 3 6.6-6.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'};

// 整套的總數值（同步後）：主屬性、暴擊、直擊、信念、技速／詠速、堅韌（坦）或信仰（補）。食物分開寫：不含、含。
// 副屬性和配裝比較的「組成」同一個算法（M.metrics 的 parts：基礎＋裝備＋魔晶石＋食物）。
function totals(c,j,pieces,meal){
 const w=M.wearable(c,pieces),m=M.metrics(c,w,meal),after=m.after||{},rows=[];
 // GCD 也列在面板上：不含食物、含食物各算一次（技速食物會改 GCD）。
 rows.push({k:'gcd',name:'GCD',off:meal?M.metrics(c,w,null).gcd:m.gcd,on:m.gcd});
 rows.push({k:'d',name:c.labels?.d||'主屬性',off:Math.floor(c.statBase('t')*(core.profiles[j]?.mod||100)/100)+(after.d||0),add:0});
 for(const k of ['c','h','t','s','n']){const p=m.parts?.[k];if(!p)continue;rows.push({k,name:M.statName(c,k),off:p.panel-p.food.v,add:p.food.v})}
 if(core.healerJob?.(j)||core.profiles[j]?.healer){const base=c.statBase('p')+(after.p||0),f=meal?(c.mealFill(meal,after).find(x=>x.key==='p')?.add||0):0;rows.push({k:'p',name:'信仰',off:base,add:f})}
 for(const r of rows)if(r.k!=='gcd')r.on=r.off+r.add;
 return {m,rows};
}
// 總數值面板。base：同一檔畢業套的總數值；有它才在每一項旁邊寫差多少（文字加正負號），沒有就不寫（不放 0）。
// 差值只在這頁自己看時顯示：分享的圖片和分享網址只放這一套自己的數值（站主 2026-12-23）。
function totalsHTML(c,set,t,base){
 const meal=set.meal,fmt=n=>core.fmt?core.fmt(n):String(n),val=(r,x)=>r.k==='gcd'?(x?x.toFixed(2):'—'):fmt(x);
 const dif=r=>{const b=base?.rows.find(x=>x.k===r.k);if(!b||b.on==null||r.on==null)return '';
  const dv=r.k==='gcd'?Math.round((r.on-b.on)*100)/100:r.on-b.on;
  return '<span class="dif">'+(Math.abs(dv)<1e-9?'和畢業相同':'比畢業 '+(dv<0?'−':'+')+(r.k==='gcd'?Math.abs(dv).toFixed(2):fmt(Math.abs(dv))))+'</span>'};
 const head='<tr><th scope="col">屬性</th>'+(meal?'<th scope="col">不含食物</th><th scope="col">含食物</th>':'<th scope="col">不含食物</th>')+'</tr>';
 const body=t.rows.map(r=>'<tr><th scope="row">'+esc(r.name)+'</th>'+(meal?'<td><span class="v">'+val(r,r.off)+'</span></td><td><b class="v">'+val(r,r.on)+'</b>'+(r.add?'<small>食物 +'+fmt(r.add)+'</small>':'')+dif(r)+'</td>':'<td><b class="v">'+val(r,r.off)+'</b>'+dif(r)+'</td>')+'</tr>').join('');
 return '<aside class="tot" aria-label="整套總數值"><h5>總數值<small>'+(Number.isFinite(c.dutyCap())?'同步 i'+c.dutyCap()+' 後':'不同步，照裝等')+'</small></h5><table>'+head+body+'</table>'+
  '<p class="tot-n">'+(meal?'食物：'+esc(M.foodName(meal))+'。':'這套是不含食物算的。')+'主屬性不含種族加成。'+(base?'「比畢業」是和同一檔的畢業套比，只在這頁顯示，分享出去的圖片和網址不會有。':'')+'</p></aside>';
}
// 和畢業同一套（開荒＝畢業）時標題已寫「和畢業相同」：數值表不再逐列比、也不寫「比畢業」那句（站主：同一件事只講一次）。
// 單擊：畢業寫分數（同一份食物算的單擊傷害指數）；平衡、開荒寫比同一檔畢業少多少（和配裝比較同一個寫法）。
const hitLine=(set,m)=>set.v==='g'||!set.v?'單擊分數 '+(m.score?m.score.toFixed(2):'—'):'單擊 '+set.gap+'（比畢業）';
// 不刷光武的話（站主：「開荒 平衡 也可以有光武 但是多個選項是 沒光武 可以拿哪一把」）：這套用到光武時，武器格下面多一行。
// 資料是本站建議檔每套的 noRelic（bis-calc engine 5；檔裡 gn／pn／bn = {p: 那套的配裝列, l: 比這套少幾 %, c: GCD}）。
// 武器（騎士連盾牌）換成最好的非光武；GCD 跑掉時另外換一格拉回來，那一格也寫出來。
// 這一行接在武器格（騎士是盾牌格）下面。
// 百分比是和這一套自己比，只在頁面上寫；圖片只寫拿哪一把（站主：匯出圖片不要出現和畢業比的數字）。
function noRelicLine(c,set){
 // A relic shield with a sword that is not (cruiser PLD 畢業) counts too: the line names only the pieces that change.
 const n=set.noRelic;if(!n||!['武器','盾牌'].some(k=>c.itemRoute(set.pieces[k]?.gear||{}).type==='relic'))return null;
 // 第 13 批: a slot whose piece is the same and only its materia differ is not a piece to change (cruiser PLD 畢業: the
 // stand-in wears the same gloves, boots, earring and rings, other materia). So: 另換 部位「裝備」 for a slot whose piece
 // differs; one 「…改鑲魔晶石」 for the slots that keep their piece; the two rings swapped are the same two rings. No
 // 維持 GCD: bis-calc searches the whole set again, so a change is not known to be for the GCD.
 const P=set.pieces,N=n.pieces,id=x=>x?.gear?.id,R=['左戒','右戒'];
 const swap=c.view.includes('左戒')&&id(N.左戒)!==id(N.右戒)&&id(N.左戒)===id(P.右戒)&&id(N.右戒)===id(P.左戒);
 const was=k=>swap&&R.includes(k)?P[R[1-R.indexOf(k)]]:P[k];  // the piece of this set the stand-in's slot is held against
 const gone=c.view.filter(k=>N[k]?.gear&&id(N[k])!==id(was(k))),wp=gone.filter(k=>k==='武器'||k==='盾牌'),fix=gone.filter(k=>!wp.includes(k));
 const meld=c.view.filter(k=>N[k]?.gear&&id(N[k])===id(was(k))&&!M.samePiece(was(k),N[k]));
 if(!wp.length)return null;
 const slotsSaid=ks=>(ks.includes('左戒')&&ks.includes('右戒')?ks.filter(k=>k!=='右戒').map(k=>k==='左戒'?'戒指':k):ks).join('、');
 const text='不刷光武的話：'+wp.map(k=>N[k].gear.n).join('＋')+(fix.length?'，另換'+fix.map(k=>k+'「'+N[k].gear.n+'」').join('、'):'')+(meld.length?'，'+slotsSaid(meld)+'改鑲魔晶石':'')+(n.gcd&&n.gcd!==set.tier?.gcd?'，GCD 變 '+n.gcd:'');
 // 第 13 批: loss is against this set (平衡's stand-in may hit harder: never 少 -x% nor a 少 that is really 多). 開荒 and
 // 平衡 say it against 畢業 too (toG, packed), with the weeks the stand-in takes, so 少 1.47% is not read as 比畢業.
 const l=n.loss,said=v=>Math.abs(v)<0.005?'單擊相同':v>0?'少 '+v.toFixed(2)+'%':'單擊高 '+(-v).toFixed(2)+'%';
 const pct=!Number.isFinite(l)?'':'整套'+said(l)+(set.v&&set.v!=='g'&&n.toG!=null?'，比畢業'+said(-n.toG):'')+(n.weeks>0?'・大約 '+n.weeks+' 週神典石':'');
 return {text,g:n.pieces[wp[0]].gear,pct};
}
// set: {name, long, pieces, meal, src, vs, gap, kinds, weeks, from, v, tier, ti, noRelic}
function setCard(set){
 const d=dutySel.value,j=jobSel.value,c=M.ctx(d,j,set.meal),tt=totals(c,j,set.pieces,set.meal),m=tt.m,sameG=!!set.vs&&c.view.every(k=>M.samePiece(set.pieces[k],set.vs.pieces[k])),bt=set.vs&&set.v&&!sameG?totals(c,j,set.vs.pieces,set.meal):null,alt=noRelicLine(c,set);
 const diff=set.vs?c.view.filter(k=>!M.samePiece(set.vs.pieces[k],set.pieces[k])):[];
 const slotKind=k=>set.kinds?.[k]||null;
 const build=M.toBuild(c,set.pieces,set.long||set.name);
 const meta=[m.il?'平均 i'+m.il:'',set.vs?(diff.length?'和'+set.vs.name+'不同 '+diff.length+' 格':'和'+set.vs.name+'相同'):''].filter(Boolean);
 // 每種套自己的重點：平衡省掉哪些難拿的；開荒今天湊不湊得齊。
 let point='';
 if(set.v==='b'&&set.vs){const saved=diff.map(k=>({k,h:hardOf(c,set.vs.pieces[k]?.gear)})).filter(x=>x.h);
  const still=c.view.map(k=>({k,h:hardOf(c,set.pieces[k]?.gear)})).filter(x=>x.h),list=a=>esc(a.map(x=>x.k+'（'+x.h+'）').join('、'));
  point=(saved.length?'<p class="set-pt">'+SVG.check+'省掉 '+saved.length+' 件難拿的：'+list(saved)+'</p>':'')+
   (still.length?'<p class="set-pt warn">還用到 '+still.length+' 件難拿的：'+list(still)+'</p>':'')}
 if(set.weeks!=null)point+='<p class="set-pt">'+SVG.clock+(set.weeks?'大約 '+set.weeks+' 週湊齊（數理神典石每週上限）':'不用等數理神典石每週上限')+(set.uncounted?'；另有 '+set.uncounted+' 格算不出時間':'')+'</p>';
 const share=M.shareLink(build,root.location.href);
 // 本站建議的套：GCD、單擊分數和「本站計算」已經在上面的檔位列和區塊開頭，套卡只留名稱（GCD・畢業）認得出是哪一套。
 const ownCard=set.src?.k==='rn';
 // 圖片只用這一套自己的數字（data-img）：GCD、單擊分數、食物、平均裝等、湊齊要幾週。不放和畢業比的寫法。
 const img={gcd:m.gcd?m.gcd.toFixed(2):'—',score:m.score?m.score.toFixed(2):'—',meal:[set.meal?'用 '+M.foodName(set.meal)+' 算':'不含食物算',m.il?'平均 i'+m.il:''].filter(Boolean).join('・'),
  wk:set.weeks!=null?(set.weeks?'大約 '+set.weeks+' 週湊齊（數理神典石每週上限）':'不用等數理神典石每週上限'):'',nr:alt?alt.text:'',src:ownCard?'本站計算 繁中服 '+root.RNBisOwn.tv:''};
 return '<section class="set" aria-label="'+esc(set.name)+'" data-share="'+esc(share)+'" data-img="'+esc(JSON.stringify(img))+'"><div class="set-h"><h4 class="set-n">'+esc(set.name)+'</h4>'+(ownCard?'':'<p class="set-src">'+UI.srcTag(set.src)+'</p>'+
  '<p class="set-key"><span class="k-gcd">GCD <b>'+(m.gcd?m.gcd.toFixed(2):'—')+'</b></span><span class="k-hit">'+esc(hitLine(set,m))+'</span></p>')+
  '<p class="set-m">'+esc([set.meal?'用 '+M.foodName(set.meal)+' 算':'不含食物算'].concat(meta).join('・'))+'</p>'+point+'</div>'+
  '<div class="set-body">'+totalsHTML(c,set,tt,bt)+'<ol class="gl">'+c.view.map(k=>gearRow(c,set.pieces,k,diff.includes(k),slotKind(k))+(k===(c.view.includes('盾牌')?'盾牌':'武器')&&alt?'<li class="alt-wp"><span class="slot">替代</span>'+icon(alt.g)+'<span class="tx"><span class="n">'+esc(alt.text)+'</span>'+(alt.pct?'<span class="sub">'+esc(alt.pct)+'</span>':'')+'</span></li>':'')).join('')+'</ol></div>'+
  // 本站建議的套另有「在換裝建議用這套當目標」（第 12 批，使用者：選完只能去配裝比較）：換裝建議的目標只用本站建議，
  // 外站原表只當對照，所以原表的套沒有這顆。一般連結（?goal=GCD:種類），新分頁也能用。
  '<div class="set-go">'+(set.from==='own'?'<a class="btn primary" data-quick href="'+esc('bis-quick.html?'+new URLSearchParams({duty:d,job:j,goal:set.tier.gcd+':'+set.v}))+'">'+SVG.go+'用這套看我該換什麼</a>':'')+
  '<a class="btn'+(set.from==='own'?'':' primary')+'" data-go href="'+esc(M.compareLink(build,'R',root.location.href)+'&from='+set.from)+'">'+SVG.go+'拿來當目標比較</a>'+
  '<button type="button" class="btn" data-share-copy>'+SVG.link+'複製分享網址</button><button type="button" class="btn" data-share-img>'+SVG.image+'存成圖片</button>'+
  '<small class="muted set-msg" role="status"></small></div></section>';
}

// ---- 本站建議配裝 (bis-own.js)
const OWN_V={g:'畢業',p:'開荒',b:'平衡'};
const TABLE_TIER=t=>t.why.some(w=>w==='本站預設配裝'||w==='預設配裝名稱標示');
const OWN_WHY={'最慢檔位':'最慢檔位','本站預設配裝':'原表配裝的檔位','預設配裝名稱標示':'原表名稱寫的檔位','The Balance 7.3':'The Balance 7.3 列的檔位'};
const ownOf=(d,j)=>{const o=root.RNBisOwn;return o&&o.tv===core.TC_PATCH&&o.duties?.[d]?.jobs?.[j]?.tiers?.length?o.duties[d].jobs[j]:null};
const ownLoading=d=>{const o=root.RNBisOwn;return !!(o&&o.tv===core.TC_PATCH&&o.has?.[d]&&!o.duties[d]&&!o.failed[d])};
function ownMeal(d,j,own){
 const m=own.meal;if(!m)return null;
 const o=M.mealOptions(d,j);return [o.def,...o.list].find(x=>x&&String(x.id)===String(m.id))||null;
}
// 清單上方唯一的一行：每格沒講到的（百分比怎麼算、用哪份食物）；食物的說法也讀 ownWords。
const ownFoodLine=(d,meal)=>{const f=words(d,meal).food;return '百分比是和同一檔的畢業比單擊傷害'+(f?'，'+f:'')+'。'};
const pct=x=>Math.abs(x)<0.005?'單擊相同':(x<0?'−':'+')+Math.abs(x).toFixed(2)+'%';
// 清單格的一行重點：差不到 0.005% 就只寫「單擊相同」，不寫成「單擊 單擊相同」。
const hit=x=>Math.abs(x)<0.005?pct(x):'單擊 '+pct(x);
const pick={};  // duty|job -> 'own:ti:v' | 'ref:i': the cell whose set is shown
function kindsBySlot(c,p,ks){
 if(!Array.isArray(ks)||ks.length!==p.length)return null;
 const o={};p.forEach((row,i)=>{const k=c.slots[row[0]];if(k&&Array.isArray(ks[i]))o[k]=ks[i]});return o;
}
function ownSet(d,j,own,ti,v){
 const t=own.tiers[ti];if(!t)return null;
 const p=v==='p'?(t.p==='g'?t.g:t.p):v==='b'?t.b:t.g;if(!p)return null;
 const meal=ownMeal(d,j,own),c0=core.context({duty:d,job:j,meal}),h=core.context({duty:d,job:j,meal}).hydrateBuild({v:1,tv:root.RNBisOwn.tv,d,j,n:'t',g:'author',c:t.gcd,p});
 if(!h||!Object.keys(h.pieces).length)return null;
 const kv=v==='p'&&t.p==='g'?'g':v,g=v==='g'?null:ownSet(d,j,own,ti,'g');
 return {v,ti,tier:t,name:'GCD '+t.gcd+'・'+OWN_V[v],long:jobName(j)+' '+t.gcd+'・'+OWN_V[v]+'（本站建議）',pieces:h.pieces,meal,src:{k:'rn',tv:root.RNBisOwn.tv},
  noRelic:noRelicOf(d,j,t,M.noRelicPack(t,v)),vs:g?{name:'畢業',pieces:g.pieces}:null,gap:v==='p'?(t.p==='g'?'和畢業相同':pct(t.ps)):v==='b'?pct(t.bs):'',kinds:kindsBySlot(c0,p,t[kv+'k']),weeks:Number.isInteger(t[kv+'w'])?t[kv+'w']:null,uncounted:t[kv+'u']||0,from:'own'};
}
function noRelicOf(d,j,t,n){
 if(!n||!Array.isArray(n.p))return null;
 const h=core.context({duty:d,job:j,meal:null}).hydrateBuild({v:1,tv:root.RNBisOwn.tv,d,j,n:'t',g:'author',c:n.c||t.gcd,p:n.p});
 return h&&Object.keys(h.pieces).length?{pieces:h.pieces,loss:Number(n.l),gcd:n.c||t.gcd,toG:Number.isFinite(n.g)?n.g:null,weeks:Number.isInteger(n.w)?n.w:null}:null;
}
// 每種套在清單上突顯的數字（一行重點＋一行補充）。
function tierFacts(d,j,own,ti,v){
 const t=own.tiers[ti];
 if(v==='g'){const s=ownSet(d,j,own,ti,'g');if(!s)return null;const c=M.ctx(d,j,s.meal),m=M.metrics(c,M.wearable(c,s.pieces),s.meal);return {main:'單擊分數 '+(m.score?m.score.toFixed(2):'—'),sub:''}}
 if(v==='b'){if(!t.b)return {main:'和畢業相同',sub:'畢業就是最好拿的',same:true};
  const s=ownSet(d,j,own,ti,'b');if(!s)return null;const c=M.ctx(d,j,s.meal),n=c.view.filter(k=>!M.samePiece(s.vs.pieces[k],s.pieces[k])&&hardOf(c,s.vs.pieces[k]?.gear)).length,left=c.view.filter(k=>hardOf(c,s.pieces[k]?.gear)).length;
  return {main:hit(t.bs),sub:[n?'省掉 '+n+' 件難拿的':'',left?'還有 '+left+' 件難拿的':''].filter(Boolean).join('・')||'沒有難拿的裝備'}}
 const st=progState(t);if(st!=='ok')return {state:st};
 const kv=t.p==='g'?'g':'p',w=t[kv+'w'],u=t[kv+'u']||0;
 return {main:t.p==='g'?'和畢業相同':hit(t.ps),sub:!Number.isInteger(w)?'':w===0?(u?'神典石不用等；另 '+u+' 格看取得方式':'今天就湊得齊'):'大約 '+w+' 週神典石'};
}
function ownSection(d,j,own,checking,key){
 const cur=pick[key],meal=ownMeal(d,j,own);
 const vs=['g','b',...(own.tiers.some(t=>progState(t)==='ok')?['p']:[])];
 const curV=/^own:/.test(cur||'')?cur.split(':')[2]:'g',curTi=/^own:/.test(cur||'')?+cur.split(':')[1]:-1;
 const main=own.tiers.map((t,ti)=>TABLE_TIER(t)?ti:-1).filter(i=>i>=0),show=main.length?main:own.tiers.map((t,ti)=>ti);
 const rest=own.tiers.map((t,ti)=>ti).filter(ti=>!show.includes(ti));
 const why=t=>[...new Set(t.why.map(w=>OWN_WHY[w]||w))].join('・');
 const foodNote='<p class="muted small">'+esc(ownFoodLine(d,meal))+'</p>',W=words(d,meal);
 // 分頁：一次看一種，每種一句話（M.ownWords）；清單每列是一個 GCD 檔位，只寫這一種的重點數字。
 const v=vs.includes(curV)?curV:'g';
 const tabs='<div class="vtabs" role="tablist" aria-label="選一種配裝">'+vs.map(x=>'<button type="button" role="tab" class="vtab" id="vt-'+x+'" aria-selected="'+(x===v)+'" aria-controls="vpanel" tabindex="'+(x===v?0:-1)+'" data-tab="'+x+'">'+OWN_V[x]+'</button>').join('')+'</div>';
 const row=ti=>{const t=own.tiers[ti];if(v==='p'&&progState(t)!=='ok')return '';const f=tierFacts(d,j,own,ti,v);if(!f)return '';
  const inner='<span class="tr-g"><b>GCD '+esc(t.gcd)+'</b>'+(why(t)?'<small>'+esc(why(t))+'</small>':'')+'</span><span class="tr-m"><b>'+esc(f.main)+'</b>'+(f.sub?'<small>'+esc(f.sub)+'</small>':'')+'</span>';
  return f.same?'<div class="trow same">'+inner+'</div>':'<button type="button" class="trow" data-pick="own:'+ti+':'+v+'" aria-pressed="'+(cur==='own:'+ti+':'+v)+'">'+inner+'</button>'};
 const a=show.map(row).filter(Boolean),b=rest.map(row).filter(Boolean);
 const list=tabs+'<div class="vpanel" id="vpanel" role="tabpanel" aria-labelledby="vt-'+v+'"><p class="vlead">'+esc(W[v].line)+'</p>'+
  (a.length?'<div class="trows">'+a.join('')+'</div>':'')+
  (b.length?'<details class="own-more"'+(rest.includes(curTi)?' open':'')+'><summary>其他 GCD 檔位（'+b.length+'）</summary><div class="trows">'+b.join('')+'</div></details>':'')+foodNote+'</div>';
 const gone=own.gone?.length?'<p class="muted small">GCD '+own.gone.map(esc).join('、')+(core.duties[d]?.[2]==null?'：用目前拿得到的裝備配不出來，沒有列出。':'：這個副本同步後到不了，沒有列出。')+'</p>':'';
 const shown=/^own:\d+:[gbp]$/.test(cur||'')?(([,ti,v])=>ownSet(d,j,own,+ti,v))(cur.split(':')):null;
 return '<section class="lib-sec" aria-labelledby="hOwn"><h3 id="hOwn">本站建議'+(checking?'<span class="lib-chip">核對中</span>':'')+'</h3>'+
  '<p class="lib-line">'+UI.srcTag({k:'rn',tv:root.RNBisOwn.tv})+'</p>'+
  (checking?'<p class="msg">本站算的和原表還對不上（'+esc(own.why.join('；'))+'），可以和下面的'+UI.WORDS.extTable+'對照。</p>':'')+list+gone+(shown?setCard(shown):'')+'</section>';
}

// ---- the original tables elsewhere (對照)
function tableSets(d,j){
 const meal=M.mealFor(d,j,''),list=core.presetsFor(d)[j]||[];
 const sets=list.flatMap((p,i)=>{
  const c=core.context({duty:d,job:j,meal,reference:{kind:'preset',index:i}}),dr=c.referenceGearDraft({allowExample:true});
  if(!dr||!Object.keys(dr.pieces).length)return [];
  return [{i,name:p.name,long:p.name,pieces:dr.pieces,meal,src:M.presetSrc(d,j,i),from:'preset.'+i}];
 });
 for(const s of sets)if(s!==sets[0])s.vs={name:'第一套',pieces:sets[0].pieces};
 return sets;
}
// 原表標的版本比繁中服新（例：PLD 80 TEA BiS (7.4)）：每一件都核對過在繁中服可用才這樣說，否則說有幾件還沒有。
function versionNote(d,j,sets){
 const tc=parseFloat(core.TC_PATCH),said=[...new Set(sets.map(s=>(/\((\d\.\d+)\)|\b(\d\.\d+)\s*$/.exec(s.src?.title||'')||[]).slice(1).find(Boolean)).filter(v=>v&&parseFloat(v)>tc))];
 if(!said.length)return '';
 const c=core.context({duty:d,job:j}),bad=sets.flatMap(s=>c.slots.filter(k=>{const g=s.pieces[k]?.gear;return !g||g.simulated||!core.tcAllowed(g)}));
 return '<p class="vnote">'+(bad.length?'原表標 '+esc(said.join('、'))+'，有 '+bad.length+' 件繁中服 '+esc(core.TC_PATCH)+' 還沒有。':'原表標 '+esc(said.join('、'))+'，已逐件核對在繁中服 '+esc(core.TC_PATCH)+' 可用。')+'</p>';
}
function tableSection(d,j,rec,lead,key){
 const sets=tableSets(d,j),cur=pick[key],meal=sets[0]?.meal;
 if(!sets.length&&!rec)return '';
 const head=lead?UI.WORDS.extTable:'對照：'+UI.WORDS.extTable;
 // The source tag (with its link) once per original table; a set's own name is on its cell.
 const tags=[...new Map(sets.map(s=>[s.src.url+'|'+s.src.title,s.src])).values()].map(src=>'<p class="lib-line">'+UI.srcTag(src)+'</p>').join('');
 const cells=sets.map(s=>{const c=M.ctx(d,j,s.meal),m=M.metrics(c,M.wearable(c,s.pieces),s.meal),n=s.vs?c.slots.filter(k=>!M.samePiece(s.vs.pieces[k],s.pieces[k])).length:0;
  return '<button type="button" class="ov" data-pick="ref:'+s.i+'" aria-pressed="'+(cur==='ref:'+s.i)+'"><b class="ov-n">'+esc(s.name)+'</b><span class="ov-d">'+(m.gcd?'GCD '+m.gcd.toFixed(2):'')+'</span><small class="ov-t">'+esc(s.src.alt||(s.vs?'和第一套不同 '+n+' 格':'第一套'))+'</small></button>'}).join('');
 const shown=/^ref:/.test(cur||'')?sets.find(s=>'ref:'+s.i===cur):null;
 const noTable=!sets.length?'<p class="lib-line">'+esc(rec.host)+' <a href="'+esc(rec.page)+'" target="_blank" rel="noopener noreferrer">原表 ↗</a></p><p class="muted small">這個職業的原表還沒整理成整套，先看原表。</p>':'';
 return '<section class="lib-sec" aria-labelledby="hRef"><h3 id="hRef">'+esc(head)+(sets.length?'<small>'+sets.length+' 套</small>':'')+'</h3>'+tags+noTable+versionNote(d,j,sets)+
  (sets.length?'<p class="muted small">照原作者的配法；GCD 是'+esc(meal?'含'+M.foodName(meal):'不含食物')+'算的（逐格比較打開時的預設食物）。點一格看整套。</p><div class="refs">'+cells+'</div>':'')+(shown?setCard(shown):'')+'</section>';
}

// ---- the page
function draw(){
 const d=dutySel.value,j=jobSel.value,rec=lib.profiles[d]?.[j],info=lib.duties[d],stats=lib.summary[d],key=d+'|'+j;
 $('libProgress').textContent=lib.scope+(info[1]?' ・ 副本同步 i'+info[1]:' ・ 當版零式')+' ・ 找到來源 '+(stats?.links||0)+'／'+lib.jobs.length+' 職';
 const own=ownOf(d,j),loading=!own&&ownLoading(d);
 if(loading)root.RNBisOwn.load(d).then(()=>{if(dutySel.value===d)draw()});
 // 本站算的配裝是主角，外站原表只拿來對答案（站主 2026-12-23）：有本站建議就先看它（原表那檔 GCD 的畢業），
 // 連還在核對的也一樣；外站原表一律放在下面的「對照」。只有本站完全沒算的副本和職業，才只剩原表可看。
 // 指向開荒、但這一檔現在沒有開荒時，落在同一檔的畢業（不留空白）。
 if(own&&/^own:\d+:p/.test(pick[key]||'')){const ti=+pick[key].split(':')[1];if(!own.tiers[ti]||progState(own.tiers[ti])!=='ok')pick[key]='own:'+(own.tiers[ti]?ti:Math.max(0,own.tiers.findIndex(t=>t.gcd===own.base)))+':g'}
 if(!pick[key]&&!loading)pick[key]=own?'own:'+Math.max(0,own.tiers.findIndex(t=>t.gcd===own.base))+':g':(core.presetsFor(d)[j]||[]).length?'ref:0':'';
 const head='<div class="lib-line lib-title"><h2>'+esc(dutyName(d))+'｜'+esc(jobName(j))+'</h2></div>';
 let body='';
 if(loading)body='<p class="muted" role="status">本站建議配裝讀取中…</p>';
 else if(own)body=ownSection(d,j,own,!own.ok,key)+tableSection(d,j,rec,false,key);
 else body=tableSection(d,j,rec,true,key);
 if(!body&&!loading)body='<p class="quiet">這個副本和職業還沒有核對過的配裝，不拿別職業或別版本代替。</p>';
 out.innerHTML=head+body;
}
function changed(){
 root.history?.replaceState?.(null,'',root.location.pathname+'?duty='+dutySel.value+'&job='+jobSel.value);
 UI.pageLinks(dutySel.value,jobSel.value);draw();
}
// ---- 分享：網址用現有的分享連結（bis-set.html，打開就是這一套）；圖片自己用 canvas 畫。裝備圖示照頁面上同一個網址
// （xivapi 的 asset，回 access-control-allow-origin: *）用 crossOrigin 載入，畫布才不會被污染；載不到或逾時就畫字母方塊。
function setInfo(sec){
 const t=s=>s?.textContent.trim()||'',img=JSON.parse(sec.dataset.img||'{}');
 const name=t(sec.querySelector('.set-n')),m=/^GCD ([\d.]+)・(.+)$/.exec(name);
 return {name,head:m?m[2]+'・GCD '+m[1]:name+(name.includes('GCD '+img.gcd)?'':'・GCD '+img.gcd),meal:img.meal||'',pts:[img.wk,img.nr].filter(Boolean),src:img.src||t(sec.querySelector('.set-src')),
  rows:[...sec.querySelectorAll('.gl > li:not(.alt-wp)')].map(li=>({slot:t(li.querySelector('.slot')).replace(/不同$/,''),ic:li.dataset.ic||'',ph:t(li.querySelector('.ic'))||li.querySelector('img.ic')?.dataset.ph||'',name:t(li.querySelector('.n')),how:t(li.querySelector('.how')),far:t(li.querySelector('.far')),il:t(li.querySelector('.il')),ms:t(li.querySelector('.ms'))})),
  tot:{head:[...sec.querySelectorAll('.tot tr:first-child th')].map(t),rows:[...sec.querySelectorAll('.tot tr')].slice(1).map(tr=>[t(tr.querySelector('th')),...[...tr.querySelectorAll('td')].map(td=>t(td.querySelector('.v')))])}};
}
// 圖上寫網站名稱和正式站網址（固定，不用當下的 host：在本機會變成 127.0.0.1）。
const SITE_SIGN='Raid Notes laneblossom.github.io/raid-notes';
// 圖上只寫一行「畢業・GCD 2.45」，不放單擊分數：那是站內的指數，沒有單位，拿到圖的人看不懂。
const ICON_WAIT=4000;
function loadIcon(src){
 if(!src)return Promise.resolve(null);
 return new Promise(done=>{const im=new Image();im.crossOrigin='anonymous';im.referrerPolicy='no-referrer';
  im.onload=()=>done(im.naturalWidth?im:null);im.onerror=()=>done(null);im.src=src});
}
// 全部圖示一起等，最多 ICON_WAIT；沒到的就算載不到。
function loadIcons(rows){
 const all=Promise.all(rows.map(r=>loadIcon(r.ic)));
 return Promise.race([all,new Promise(r=>setTimeout(()=>r(null),ICON_WAIT))]).then(x=>x||rows.map(()=>null));
}
function drawSetImage(info,icons=[]){
 const W=1200,P=44,LW=760,RX=P+LW+36,RW=W-RX-P,F='"Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif';
 const rowH=58,headH=214,listH=info.rows.length*rowH,totH=46+info.tot.rows.length*40+20,H=headH+Math.max(listH,totH)+92;
 const cv=doc.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');
 const C={bg:'#f4f7fb',panel:'#ffffff',fg:'#172843',mu:'#4c6078',ac:'#176481',mi:'#6d28d9',ln:'#cfd8e6'};
 const fit=(s,w)=>{if(g.measureText(s).width<=w)return s;while(s&&g.measureText(s+'…').width>w)s=s.slice(0,-1);return s+'…'};
 const text=(s,x,y,sz,col,wt='400',w=9999)=>{g.font=wt+' '+sz+'px '+F;g.fillStyle=col;g.fillText(fit(String(s),w),x,y)};
 g.fillStyle=C.bg;g.fillRect(0,0,W,H);
 text(jobName(jobSel.value)+'｜'+dutyName(dutySel.value),P,P+28,30,C.fg,'700',W-2*P);
 text(info.head,P,P+70,26,C.ac,'700',W-2*P);
 text(info.meal,P,P+104,17,C.mu,'400',W-2*P);
 if(info.pts.length)text(info.pts.join('　'),P,P+134,17,C.fg,'600',W-2*P);
 g.fillStyle=C.panel;g.strokeStyle=C.ln;g.lineWidth=1.5;
 g.beginPath();g.roundRect(P-12,headH-14,LW+24,listH+24,12);g.fill();g.stroke();
 info.rows.forEach((r,i)=>{const y=headH+i*rowH;
  if(i){g.strokeStyle=C.ln;g.beginPath();g.moveTo(P,y);g.lineTo(P+LW,y);g.stroke()}
  text(r.slot,P,y+24,15,C.mu,'400',52);
  const IX=P+56,IS=40,iy=y+9,im=icons[i];
  if(im)g.drawImage(im,IX,iy,IS,IS);
  else{g.fillStyle=C.bg;g.strokeStyle=C.ln;g.beginPath();g.roundRect(IX,iy,IS,IS,7);g.fill();g.stroke();
   g.textAlign='center';text(r.ph||r.slot.slice(0,1),IX+IS/2,iy+27,17,C.mu,'700',IS);g.textAlign='left'}
  const NX=IX+IS+14;
  text(r.name,NX,y+24,18,C.fg,'700',LW-NX+P-150);
  if(r.how)text(r.how,P+LW-140,y+24,14,C.mu,'400',140);
  text(r.il,NX,y+47,14,C.mu,'400',170);
  if(r.far)text(r.far,P+LW-140,y+47,14,C.fg,'700',140);
  text(r.ms,NX+180,y+47,14,r.ms==='沒鑲'?C.mu:C.mi,'400',LW-NX+P-180-(r.far?150:0))});
 g.fillStyle=C.panel;g.beginPath();g.roundRect(RX-12,headH-14,RW+24,totH,12);g.fill();g.stroke();
 text('總數值',RX,headH+16,19,C.fg,'700',RW);
 const cols=info.tot.head.length,cx=i=>RX+(i?RW-(cols-i-1)*96-6:0);
 info.tot.head.slice(1).forEach((h,i)=>{g.textAlign='right';text(h,cx(i+1)+0,headH+46,14,C.mu,'400',96);g.textAlign='left'});
 info.tot.rows.forEach((r,i)=>{const y=headH+80+i*40;text(r[0],RX,y,17,C.fg,'600',RW-200);
  r.slice(1).forEach((v,k)=>{g.textAlign='right';text(v,cx(k+1),y,18,C.fg,k===r.length-2&&cols>2?'700':'400',96);g.textAlign='left'})});
 text(info.src.replace(/怎麼算的$/,'').replace(/原表 ↗$/,'').trim().replace(/^(本站計算|外站)(?=\S)/,'$1 ')+'・'+SITE_SIGN,P,H-34,15,C.mu,'400',W-2*P);
 return cv;
}
const toPng=cv=>new Promise((ok,no)=>{try{cv.toBlob(ok,'image/png')}catch(e){no(e)}});
async function saveImage(sec,msg){
 const info=setInfo(sec);
 msg.textContent='正在準備圖片…';
 let blob;
 try{blob=await toPng(drawSetImage(info,await loadIcons(info.rows)))}
 // 萬一圖示把畫布污染了（toBlob 丟 SecurityError），不放圖示再畫一次，照樣存得出來。
 catch(e){blob=await toPng(drawSetImage(info)).catch(()=>null)}
 if(!blob){msg.textContent='這個瀏覽器存不了圖片。';return}
 const name='raid-notes-'+dutySel.value+'-'+jobSel.value+'-'+(info.name.replace(/[^\w.]+/g,'-').replace(/^-|-$/g,'')||'set')+'.png';
 const file=root.File?new File([blob],name,{type:'image/png'}):null;
 // 手機：系統的分享選單可以直接存到相簿；電腦：下載成檔案。
 if(file&&root.matchMedia?.('(pointer:coarse)').matches&&root.navigator.canShare?.({files:[file]})){try{await root.navigator.share({files:[file],title:info.name});msg.textContent='已開啟分享，可以存到相簿。';return}catch(e){if(e?.name==='AbortError')return}}
 const a=doc.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;doc.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
 msg.textContent='已存成圖片：'+name;
}
async function copyShare(sec,msg){
 const url=sec.dataset.share;
 try{await root.navigator.clipboard.writeText(url);msg.textContent='已複製分享網址，打開就是這一套。'}
 catch{msg.innerHTML='複製不了，請手動複製：<input class="share-url" readonly value="'+esc(url)+'">';msg.querySelector('input')?.select()}
}
function pickTab(v){
 const d=dutySel.value,j=jobSel.value,key=d+'|'+j,own=ownOf(d,j);if(!own)return;
 const cur=pick[key],ti=/^own:/.test(cur||'')?+cur.split(':')[1]:0;
 const ok=i=>{const t=own.tiers[i];return t&&(v==='g'||v==='b'&&t.b||v==='p'&&progState(t)==='ok')};
 const order=[ti,...own.tiers.map((t,i)=>i).filter(i=>TABLE_TIER(own.tiers[i])),...own.tiers.map((t,i)=>i)];
 const at=order.find(ok);
 pick[key]=at!=null?'own:'+at+':'+v:'own:'+ti+':'+v+':none';
 draw();out.querySelector('[data-tab="'+v+'"]')?.focus();
}
dutySel.addEventListener('change',changed);jobSel.addEventListener('change',changed);
out.addEventListener('click',e=>{
 const tab=e.target.closest('[data-tab]');if(tab){pickTab(tab.dataset.tab);return}
 const sec=e.target.closest('.set'),msg=sec?.querySelector('.set-msg');
 if(e.target.closest('[data-share-copy]')){copyShare(sec,msg);return}
 if(e.target.closest('[data-share-img]')){saveImage(sec,msg).catch(()=>{msg.textContent='存圖片失敗，請再試一次。'});return}
 const t=e.target.closest('[data-pick]');if(!t)return;
 pick[dutySel.value+'|'+jobSel.value]=t.dataset.pick;draw();
 out.querySelector('[data-pick="'+t.dataset.pick+'"]')?.focus();
 out.querySelector('.set')?.scrollIntoView?.({block:'nearest'});
});
// 分頁的方向鍵（tablist 的慣例）：左右切換，Home／End 到頭尾。
out.addEventListener('keydown',e=>{
 const tab=e.target.closest?.('[role=tab]');if(!tab)return;
 const tabs=[...out.querySelectorAll('[role=tab]')],i=tabs.indexOf(tab);
 const n={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1}[e.key];if(n==null)return;
 e.preventDefault();pickTab(tabs[(n+tabs.length)%tabs.length].dataset.tab);
});
$('libPickers').hidden=false;
UI.pageLinks(dutySel.value,jobSel.value);draw();
root.BisSources={VERSION};
})(typeof window!=='undefined'?window:globalThis);
