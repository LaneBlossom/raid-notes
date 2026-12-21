// BiS 配裝來源：選副本和職業，先看到有哪些 GCD 檔位、每檔有哪些版本（畢業／開荒／平衡，和配裝比較同一個樣子），
// 點一格就在下面列出那套的每一格（圖示、名稱、裝等、魔晶石、取得方式）和「在配裝比較打開這套」。
// 本站算的（bis-own.js）排在上面，外站原表放在「對照」；每套都標來源（BisUI.srcTag）。
// 計算全用 bis-compare.js 的 BisCompareModel（和配裝比較同一份資料、同一套算法）；這頁不寫任何存檔。
(function(root){
'use strict';
const VERSION='1';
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
const dutyName=d=>d==='cruiser'?(root.RNNames?.tier?.('cruiser')||'中重量級')+'零式 M5S～M8S':lib.duties[d][0];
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
// How a piece is had, in a few words. The 本站建議 file says it per piece when it can (gk/pk/bk: [kind, tomestones], in
// the order of the set's code); otherwise, and for 光武 (kept as 'other' there), the page's own route (bis-core itemRoute).
const KIND={craft:'生產／市場',old:'舊裝',raid:'副本掉落',relic:'武器任務',other:'其他'};
function howText(c,g,k){
 if(k&&k[0]==='tome')return '詩學'+(k[1]?' '+k[1]+' 石':'');
 if(k&&KIND[k[0]]&&k[0]!=='other')return KIND[k[0]];
 return c.itemRoute(g).short||'';
}
// One slot. df: differs from the set it is compared with (said in words, not only by the mark).
function gearRow(c,pieces,k,df,kind){
 const row=pieces[k],g=row?.gear,cap=c.dutyCap(),tag=df?'<span class="df-t">不同</span>':'';
 const li='<li'+(df?' class="df"':'')+(g&&!g.simulated?' data-id="'+g.id+'"':'')+'><span class="slot">'+esc(k)+tag+'</span>';
 if(!g)return li+'<span class="ic" aria-hidden="true"></span><span><span class="n muted">這格沒有放裝備</span></span></li>';
 if(g.simulated)return li+icon(g)+'<span><span class="n" title="'+esc(g.n)+'">'+esc(g.n)+'</span><span class="why">屬性參考，不是可取得的裝備</span></span></li>';
 const synced=g.il>cap,ms=meldText(c,row.melds||[]),how=howText(c,g,kind);
 // Two lines a slot (name and how it is had; item level and materia).
 return li+icon(g)+'<span class="tx"><span class="nl"><span class="n" title="'+esc(g.n)+'">'+esc(g.n)+'</span>'+(how?'<span class="how">'+esc(how)+'</span>':'')+'</span><span class="sub"><span class="il">i'+g.il+(synced?' → 同步 i'+cap:'')+'</span>'+
  (ms?'<span class="ms'+(synced?' off':'')+'">'+esc(ms)+(synced?'（同步後不生效）':'')+'</span>':'<span class="ms none">沒鑲</span>')+'</span></span></li>';
}
// set: {name, long (the name it takes into 配裝比較), pieces, meal, src, vs:{name, pieces}|null, gap, kinds, weeks, from}
function setCard(set){
 const d=dutySel.value,j=jobSel.value,c=M.ctx(d,j,set.meal),m=M.metrics(c,M.wearable(c,set.pieces),set.meal);
 const diff=set.vs?c.view.filter(k=>!M.samePiece(set.vs.pieces[k],set.pieces[k])):[];
 const slotKind=k=>set.kinds?.[k]||null;
 const meta=[m.gcd?'GCD '+m.gcd.toFixed(2):'',m.il?'平均 i'+m.il:'',set.gap||'',set.vs?(diff.length?'和'+set.vs.name+'不同 '+diff.length+' 格':'和'+set.vs.name+'相同'):''].filter(Boolean);
 const build=M.toBuild(c,set.pieces,set.long||set.name);
 return '<section class="set" aria-label="'+esc(set.name)+'"><div class="set-h"><h4 class="set-n">'+esc(set.name)+'</h4><p class="set-src">'+UI.srcTag(set.src)+'</p><p class="set-m">'+esc(meta.join('・'))+'</p>'+
  (set.weeks!=null?'<p class="set-wk">'+(set.weeks?'大約 '+set.weeks+' 週湊齊（詩學每週上限）':'不用等詩學每週上限')+(set.uncounted?'；另有 '+set.uncounted+' 格算不出時間':'')+'</p>':'')+'</div>'+
  '<ol class="gl">'+c.view.map(k=>gearRow(c,set.pieces,k,diff.includes(k),slotKind(k))).join('')+'</ol>'+
  '<p class="set-go"><a class="btn" data-go href="'+esc(M.compareLink(build,'R',root.location.href)+'&from='+set.from)+'">在配裝比較打開這套</a><small class="muted">放在右邊，左邊保留你原本的</small></p></section>';
}

// ---- 本站建議配裝 (bis-own.js): one row per GCD tier, 畢業／開荒／平衡 side by side (as in 配裝比較's list)
const OWN_V={g:'畢業',p:'開荒',b:'平衡'};
const TABLE_TIER=t=>t.why.some(w=>w==='本站預設配裝'||w==='預設配裝名稱標示');
const OWN_WHY={'最慢檔位':'最慢檔位','本站預設配裝':'原表配裝的檔位','預設配裝名稱標示':'原表名稱寫的檔位','The Balance 7.3':'The Balance 7.3 列的檔位'};
const ownOf=(d,j)=>{const o=root.RNBisOwn;return o&&o.tv===core.TC_PATCH&&o.duties?.[d]?.jobs?.[j]?.tiers?.length?o.duties[d].jobs[j]:null};
const ownLoading=d=>{const o=root.RNBisOwn;return !!(o&&o.tv===core.TC_PATCH&&o.has?.[d]&&!o.duties[d]&&!o.failed[d])};
// The meal the set was worked out with (none: without food), as the food menu of 配裝比較 names it.
function ownMeal(d,j,own){
 const m=own.meal;if(!m)return null;
 const o=M.mealOptions(d,j);return [o.def,...o.list].find(x=>x&&String(x.id)===String(m.id))||null;
}
// 開荒 (站主 2026-12-20): what can be had without clearing any savage — tomestone gear, crafted or bought, older gear.
const PROG_LEAD='沒打零式也能湊齊';
const pct=x=>Math.abs(x)<0.005?'單擊相同':(x<0?'−':'+')+Math.abs(x).toFixed(2)+'%';
const pick={};  // duty|job -> 'own:ti:v' | 'ref:i': the cell whose set is shown
// gk/pk/bk follow the set's code (one item per row of p); keyed here by slot name.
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
 return {name:'GCD '+t.gcd+'・'+OWN_V[v],long:jobName(j)+' '+t.gcd+'・'+OWN_V[v]+'（本站建議）',pieces:h.pieces,meal,src:{k:'rn',tv:root.RNBisOwn.tv},
  vs:g?{name:'畢業',pieces:g.pieces}:null,gap:v==='p'?(t.p==='g'?'和畢業相同':pct(t.ps)):v==='b'?pct(t.bs):'',kinds:kindsBySlot(c0,p,t[kv+'k']),weeks:Number.isInteger(t[kv+'w'])?t[kv+'w']:null,uncounted:t[kv+'u']||0,from:'own'};
}
function ownSection(d,j,own,checking,key){
 const cur=pick[key];
 const cell=(name,diff,note)=>'<b class="ov-n">'+name+'</b><span class="ov-d">'+esc(diff)+'</span><small class="ov-t">'+esc(note)+'</small>';
 const btn=(ti,v,diff,note)=>'<button type="button" class="ov" data-pick="own:'+ti+':'+v+'" aria-pressed="'+(cur==='own:'+ti+':'+v)+'">'+cell(OWN_V[v],diff,note)+'</button>';
 const same=(v,diff,note)=>'<span class="ov same">'+cell(OWN_V[v],diff,note)+'</span>';
 const rows=own.tiers.map((t,ti)=>{
  const why=[...new Set(t.why.map(w=>OWN_WHY[w]||w))].join('・');
  const prog=!t.p?same('p','這檔沒有','這一檔還沒算出來'):t.p==='g'?same('p','和畢業相同','畢業也'+PROG_LEAD):btn(ti,'p',pct(t.ps),PROG_LEAD);
  const bal=t.b?btn(ti,'b',pct(t.bs),'比較好拿'):same('b','和畢業相同','畢業就是最好拿的');
  return '<div class="otier"><p class="otier-h"><b>GCD '+esc(t.gcd)+'</b>'+(why?'<small>・'+esc(why)+'</small>':'')+'</p><div class="otier-v">'+btn(ti,'g','基準','拿得到的都用上')+prog+bal+'</div></div>';
 });
 const main=own.tiers.map((t,ti)=>TABLE_TIER(t)?ti:-1).filter(i=>i>=0),show=main.length?main:own.tiers.map((t,ti)=>ti);
 const rest=own.tiers.map((t,ti)=>ti).filter(ti=>!show.includes(ti)),curTi=/^own:/.test(cur||'')?+cur.split(':')[1]:-1;
 const tiers='<div class="otiers">'+show.map(ti=>rows[ti]).join('')+'</div>'+(rest.length?'<details class="own-more"'+(rest.includes(curTi)?' open':'')+'><summary>其他 GCD 檔位（'+rest.length+'）</summary><div class="otiers">'+rest.map(ti=>rows[ti]).join('')+'</div></details>':'');
 const meal=ownMeal(d,j,own);
 const lead='<p class="lead"><b>畢業</b>：拿得到的都用上；<b>開荒</b>：'+PROG_LEAD+'（神典石、生產／市場、舊裝）；<b>平衡</b>：和畢業差 0.5% 內、最好拿。百分比是和同一檔的畢業比單擊傷害，'+esc(meal?'含'+M.foodName(meal):'不含食物')+'。點一格看整套。</p>';
 const gone=own.gone?.length?'<p class="muted small">GCD '+own.gone.map(esc).join('、')+(core.duties[d]?.[2]==null?'：用目前拿得到的裝備配不出來，沒有列出。':'：這個副本同步後到不了，沒有列出。')+'</p>':'';
 const shown=/^own:/.test(cur||'')?(([,ti,v])=>ownSet(d,j,own,+ti,v))(cur.split(':')):null;
 return '<section class="lib-sec" aria-labelledby="hOwn"><h3 id="hOwn">本站建議'+(checking?'<span class="lib-chip">核對中</span>':'')+'</h3>'+
  '<p class="lib-line">'+UI.srcTag({k:'rn',tv:root.RNBisOwn.tv})+'</p>'+
  (checking?'<p class="msg">本站算的和原表還對不上（'+esc(own.why.join('；'))+'），先看上面的原表。</p>':'')+lead+tiers+gone+(shown?setCard(shown):'')+'</section>';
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
 const head=lead?'外站原表':'對照：外站原表';
 // The source tag (with its link) once per original table; a set's own name is on its cell.
 const tags=[...new Map(sets.map(s=>[s.src.url+'|'+s.src.title,s.src])).values()].map(src=>'<p class="lib-line">'+UI.srcTag(src)+'</p>').join('');
 const cells=sets.map(s=>{const c=M.ctx(d,j,s.meal),m=M.metrics(c,M.wearable(c,s.pieces),s.meal),n=s.vs?c.slots.filter(k=>!M.samePiece(s.vs.pieces[k],s.pieces[k])).length:0;
  return '<button type="button" class="ov" data-pick="ref:'+s.i+'" aria-pressed="'+(cur==='ref:'+s.i)+'"><b class="ov-n">'+esc(s.name)+'</b><span class="ov-d">'+(m.gcd?'GCD '+m.gcd.toFixed(2):'')+'</span><small class="ov-t">'+esc(s.src.alt||(s.vs?'和第一套不同 '+n+' 格':'第一套'))+'</small></button>'}).join('');
 const shown=/^ref:/.test(cur||'')?sets.find(s=>'ref:'+s.i===cur):null;
 const noTable=!sets.length?'<p class="lib-line">'+esc(rec.host)+' <a href="'+esc(rec.page)+'" target="_blank" rel="noopener noreferrer">原表 ↗</a></p><p class="muted small">這個職業的原表還沒整理成整套，先看原表。</p>':'';
 return '<section class="lib-sec" aria-labelledby="hRef"><h3 id="hRef">'+esc(head)+(sets.length?'<small>'+sets.length+' 套</small>':'')+'</h3>'+tags+noTable+versionNote(d,j,sets)+
  (sets.length?'<p class="muted small">照原作者的配法；GCD 是'+esc(meal?'含'+M.foodName(meal):'不含食物')+'算的（配裝比較打開時的預設食物）。點一格看整套。</p><div class="refs">'+cells+'</div>':'')+(shown?setCard(shown):'')+'</section>';
}

// ---- the page
function draw(){
 const d=dutySel.value,j=jobSel.value,rec=lib.profiles[d]?.[j],info=lib.duties[d],stats=lib.summary[d],key=d+'|'+j;
 $('libProgress').textContent=lib.scope+(info[1]?' ・ 副本同步 i'+info[1]:' ・ 當版零式')+' ・ 找到來源 '+(stats?.links||0)+'／'+lib.jobs.length+' 職';
 const own=ownOf(d,j),loading=!own&&ownLoading(d);
 if(loading)root.RNBisOwn.load(d).then(()=>{if(dutySel.value===d)draw()});
 // What is shown first: 本站建議's 畢業 at the original table's GCD; without it, the original table's first set.
 if(!pick[key]&&!loading){const base=own?.ok?Math.max(0,own.tiers.findIndex(t=>t.gcd===own.base)):-1;pick[key]=base>=0?'own:'+base+':g':(core.presetsFor(d)[j]||[]).length?'ref:0':own?'own:0:g':''}
 const head='<div class="lib-line lib-title"><h2>'+esc(dutyName(d))+'｜'+esc(jobName(j))+'</h2><a id="libGoCheck" href="bis-compare.html?duty='+d+'&amp;job='+j+'">用這個職業開配裝比較 →</a></div>';
 let body='';
 if(loading)body='<p class="muted" role="status">本站建議配裝讀取中…</p>';
 else if(own?.ok)body=ownSection(d,j,own,false,key)+tableSection(d,j,rec,false,key);
 else if(own)body=tableSection(d,j,rec,true,key)+ownSection(d,j,own,true,key);
 else body=tableSection(d,j,rec,true,key);
 if(!body&&!loading)body='<p class="quiet">這個副本和職業還沒有核對過的配裝，不拿別職業或別版本代替。</p>';
 out.innerHTML=head+body;
}
function changed(){
 root.history?.replaceState?.(null,'',root.location.pathname+'?duty='+dutySel.value+'&job='+jobSel.value);
 draw();
}
dutySel.addEventListener('change',changed);jobSel.addEventListener('change',changed);
out.addEventListener('click',e=>{
 const t=e.target.closest('[data-pick]');if(!t)return;
 pick[dutySel.value+'|'+jobSel.value]=t.dataset.pick;draw();
 out.querySelector('[data-pick="'+t.dataset.pick+'"]')?.focus();
 out.querySelector('.set')?.scrollIntoView?.({block:'nearest'});
});
$('libPickers').hidden=false;
draw();
root.BisSources={VERSION};
})(typeof window!=='undefined'?window:globalThis);
