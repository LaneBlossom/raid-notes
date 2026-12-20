// BiS 配裝來源：選副本和職業，直接列出每一套配裝的 12 格（圖示、名稱、裝等、魔晶石）和 GCD。
// 本站建議配裝（bis-own.js）有這個副本和職業時排在最前面，原作者的表放在「對照」。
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
const lib=JSON.parse($('libData').textContent);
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

// ---- one set as a card
function icon(g){
 const id=iconIds[g?.id];
 return id?'<img class="ic" width="30" height="30" alt="" loading="lazy" referrerpolicy="no-referrer" src="'+esc(M.iconSrc(id))+'">':'<span class="ic" aria-hidden="true">'+esc((g?.slot||'裝').slice(0,1))+'</span>';
}
// Materia as text, same stones grouped: 暴擊 XII ×2・直擊 XII (as bis-set.js shows them)
function meldText(c,ids){
 const counts=new Map();
 for(const id of ids.filter(Boolean)){const n=c.gcdGemName(id).replace(/（.*?）$/,'');counts.set(n,(counts.get(n)||0)+1)}
 return [...counts].map(([n,k])=>n+(k>1?' ×'+k:'')).join('・');
}
// One slot. df: differs from the first set of its group (said in words, not only by the mark).
function gearRow(c,pieces,k,df){
 const row=pieces[k],g=row?.gear,cap=c.dutyCap(),tag=df?'<span class="df-t">不同</span>':'';
 const li='<li'+(df?' class="df"':'')+(g&&!g.simulated?' data-id="'+g.id+'"':'')+'><span class="slot">'+esc(k)+tag+'</span>';
 if(!g)return li+'<span class="ic" aria-hidden="true"></span><span><span class="n muted">這格沒有放裝備</span></span></li>';
 if(g.simulated)return li+icon(g)+'<span><span class="n" title="'+esc(g.n)+'">'+esc(g.n)+'</span><span class="why">屬性參考，不是可取得的裝備</span></span></li>';
 const synced=g.il>cap,ms=meldText(c,row.melds||[]);
 // Two lines a slot (name; item level and materia), so the same slot sits on the same line in sets side by side.
 return li+icon(g)+'<span class="tx"><span class="n" title="'+esc(g.n)+'">'+esc(g.n)+'</span><span class="sub"><span class="il">i'+g.il+(synced?' → 同步 i'+cap:'')+'</span>'+
  (ms?'<span class="ms'+(synced?' off':'')+'">'+esc(ms)+(synced?'（同步後不生效）':'')+'</span>':'<span class="ms none">沒鑲</span>')+'</span></span></li>';
}
// A set the page can show: {name, pieces, meal, gap (text after the GCD), build (for the 配裝比較 link)}.
function setCard(set,first,open){
 const d=dutySel.value,j=jobSel.value,c=M.ctx(d,j,set.meal),m=M.metrics(c,M.wearable(c,set.pieces),set.meal);
 const diff=first&&first!==set?c.slots.filter(k=>!M.samePiece(first.pieces[k],set.pieces[k])):[];
 const meta=[m.gcd?'GCD '+m.gcd.toFixed(2):'',m.il?'平均 i'+m.il:'',set.gap||'',first&&first!==set?(diff.length?'和'+set.vs+'不同 '+diff.length+' 格':'和'+set.vs+'相同'):''].filter(Boolean);
 const build=M.toBuild(c,set.pieces,set.name);
 return '<details class="set"'+(open?' open':'')+'><summary><span class="set-n">'+esc(set.name)+'</span><span class="set-m">'+esc(meta.join('・'))+'</span></summary>'+
  '<ol class="gl">'+c.slots.map(k=>gearRow(c,set.pieces,k,diff.includes(k))).join('')+'</ol>'+
  '<p class="set-go"><a class="btn" data-go href="'+esc(M.compareLink(build,'R',root.location.href))+'">在配裝比較打開這套</a><small class="muted">放在右邊，左邊保留你原本的</small></p></details>';
}
// Wide screens: the first three sets of each group open side by side; a phone: only the very first set open.
const wide=()=>!!root.matchMedia?.('(min-width:760px)').matches;
function cards(sets,firstOpen){
 const w=wide();
 return '<div class="sets">'+sets.map((s,i)=>setCard(s,sets[0],w?i<3:firstOpen&&i===0)).join('')+'</div>';
}

// ---- 本站建議配裝 (bis-own.js): one GCD tier at a time, 畢業／開荒／平衡 side by side
const OWN_V={g:'畢業',p:'開荒',b:'平衡'};
const TABLE_TIER=t=>t.why.some(w=>w==='本站預設配裝'||w==='預設配裝名稱標示');
const ownOf=(d,j)=>{const o=root.RNBisOwn;return o&&o.tv===core.TC_PATCH&&o.duties?.[d]?.jobs?.[j]?.tiers?.length?o.duties[d].jobs[j]:null};
const ownLoading=d=>{const o=root.RNBisOwn;return !!(o&&o.tv===core.TC_PATCH&&o.has?.[d]&&!o.duties[d]&&!o.failed[d])};
// The meal the set was worked out with (none: without food), as the food menu of 配裝比較 names it.
function ownMeal(d,j,own){
 const m=own.meal;if(!m)return null;
 const o=M.mealOptions(d,j);return [o.def,...o.list].find(x=>x&&String(x.id)===String(m.id))||null;
}
// What 開荒 leaves out (as 配裝比較 says it): a savage tier everything that needs the savage, an ultimate its own reward.
const progWord=d=>core.duties[d]?.[2]==null?'還沒打零式也拿得到的裝備':'不用這個副本的獎勵';
const pct=x=>Math.abs(x)<0.005?'單擊和畢業相同':'單擊比畢業 '+(x<0?'−':'+')+Math.abs(x).toFixed(2)+'%';
const tierPick={};  // duty|job -> tier index picked here
function ownSets(d,j,own,ti){
 const t=own.tiers[ti],meal=ownMeal(d,j,own),c=core.context({duty:d,job:j,meal}),sets=[],notes=[];
 const one=(v,p,gap)=>{const h=c.hydrateBuild({v:1,tv:root.RNBisOwn.tv,d,j,n:'t',g:'author',c:t.gcd,p});
  if(h&&Object.keys(h.pieces).length)sets.push({name:'GCD '+t.gcd+'・'+OWN_V[v],pieces:h.pieces,meal,gap,vs:'畢業'})};
 one('g',t.g,'');
 if(!t.p)notes.push('開荒：這一檔沒有');else if(t.p==='g')notes.push('開荒和畢業相同');else one('p',t.p,pct(t.ps));
 if(t.b)one('b',t.b,pct(t.bs));else notes.push('平衡：畢業就是最好拿的');
 return {sets,notes,meal};
}
function ownSection(d,j,own,checking){
 const key=d+'|'+j,base=Math.max(0,own.tiers.findIndex(t=>t.gcd===own.base));
 const ti=tierPick[key]!=null&&own.tiers[tierPick[key]]?tierPick[key]:base;
 const {sets,notes,meal}=ownSets(d,j,own,ti);
 // The original table's tiers first, then the slowest and The Balance's; the one shown is pressed.
 const order=own.tiers.map((t,i)=>i).sort((a,b)=>(TABLE_TIER(own.tiers[b])-TABLE_TIER(own.tiers[a]))||0);
 const tabs=own.tiers.length>1?'<div class="tiers" role="group" aria-label="GCD 檔位">'+order.map(i=>'<button type="button" class="tier" data-tier="'+i+'" aria-pressed="'+(i===ti)+'">GCD '+esc(own.tiers[i].gcd)+(i===base?'<small>預設</small>':'')+'</button>').join('')+'</div>':'';
 const food=meal?'含'+M.foodName(meal):'不含食物';
 const lead='<p class="lead">照繁中服 '+esc(root.RNBisOwn.tv)+' 的裝備自己算。<b>畢業</b>：拿得到的都用上；<b>開荒</b>：'+esc(progWord(d))+'；<b>平衡</b>：和畢業差 0.5% 內、最好拿。GCD 和單擊是'+esc(food)+'算的。<a href="guides.html#bis-calc">怎麼算的</a></p>';
 const gone=own.gone?.length?'<p class="muted small">GCD '+own.gone.map(esc).join('、')+(core.duties[d]?.[2]==null?'：用目前拿得到的裝備配不出來，沒有列出。':'：這個副本同步後到不了，沒有列出。')+'</p>':'';
 return '<section class="lib-sec" aria-labelledby="hOwn"><h3 id="hOwn">本站建議（繁中服 '+esc(root.RNBisOwn.tv)+'）'+(checking?'<span class="lib-chip">核對中</span>':'')+'</h3>'+
  (checking?'<p class="msg">本站算的和原表還對不上（'+esc(own.why.join('；'))+'），先看上面的原表。</p>':'')+lead+tabs+
  (notes.length?'<p class="muted small">'+esc(notes.join('；'))+'。</p>':'')+cards(sets,!checking)+gone+'</section>';
}

// ---- the original table (對照)
function tableSets(d,j){
 const meal=M.mealFor(d,j,'');
 return (core.presetsFor(d)[j]||[]).flatMap((p,i)=>{
  const c=core.context({duty:d,job:j,meal,reference:{kind:'preset',index:i}}),dr=c.referenceGearDraft({allowExample:true});
  if(!dr||!Object.keys(dr.pieces).length)return [];
  return [{name:p.name,pieces:dr.pieces,meal,gap:'',vs:'第一套'}];
 });
}
function link(text,url){return '<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+esc(text)+'</a>'}
function tableSection(d,j,rec,lead,firstOpen){
 const sets=tableSets(d,j),meal=sets[0]?.meal;
 const links=rec?(rec.era==='73'&&rec.pin?link('查看國際 7.3 原始紀錄 →',rec.pin):link('開啟原表 →',rec.page)+(rec.pin&&rec.era!=='73'?link('資料快照',rec.pin):'')):'';
 const who=rec?rec.host+(rec.title?'・'+rec.title:''):'';
 const head=lead?'原作者的配裝':'對照：原作者的配裝';
 if(!sets.length&&!rec)return '';
 return '<section class="lib-sec" aria-labelledby="hRef"><h3 id="hRef">'+esc(head)+(sets.length?'<small>'+sets.length+' 套</small>':'')+'</h3>'+
  (who?'<p class="lib-line"><span>'+esc(who)+'</span>'+links+'</p>':'')+
  (sets.length?'<p class="muted small">各套照原作者的配法；GCD 是'+esc(meal?'含'+M.foodName(meal):'不含食物')+'算的（配裝比較打開時的預設食物）。</p>'+cards(sets,firstOpen):
   '<p class="muted small">這個職業的原表還沒整理成整套，先看原表。</p>')+'</section>';
}

// ---- the page
function draw(){
 const d=dutySel.value,j=jobSel.value,rec=lib.profiles[d]?.[j],info=lib.duties[d],stats=lib.summary[d];
 $('libProgress').textContent=lib.scope+(info[1]?' ・ 副本同步 i'+info[1]:' ・ 當版零式')+' ・ 找到來源 '+(stats?.links||0)+'／'+lib.jobs.length+' 職';
 const own=ownOf(d,j),loading=!own&&ownLoading(d);
 if(loading)root.RNBisOwn.load(d).then(()=>{if(dutySel.value===d)draw()});
 const head='<div class="lib-line lib-title"><h2>'+esc(dutyName(d))+'｜'+esc(jobName(j))+'</h2><a id="libGoCheck" href="bis-compare.html?duty='+d+'&amp;job='+j+'">用這個職業開配裝比較 →</a></div>';
 let body='';
 if(loading)body='<p class="muted" role="status">本站建議配裝讀取中…</p>';
 else if(own?.ok)body=ownSection(d,j,own,false)+tableSection(d,j,rec,false,false);
 else if(own)body=tableSection(d,j,rec,true,true)+ownSection(d,j,own,true);
 else body=tableSection(d,j,rec,true,true);
 if(!body&&!loading)body='<p class="quiet">這個副本和職業還沒有核對過的配裝，不拿別職業或別版本代替。</p>';
 out.innerHTML=head+body;
}
function changed(){
 root.history?.replaceState?.(null,'',root.location.pathname+'?duty='+dutySel.value+'&job='+jobSel.value);
 draw();
}
dutySel.addEventListener('change',changed);jobSel.addEventListener('change',changed);
out.addEventListener('click',e=>{
 const t=e.target.closest('[data-tier]');if(!t)return;
 tierPick[dutySel.value+'|'+jobSel.value]=+t.dataset.tier;draw();
 out.querySelector('[data-tier="'+t.dataset.tier+'"]')?.focus();
});
$('libPickers').hidden=false;
draw();
root.BisSources={VERSION};
})(typeof window!=='undefined'?window:globalThis);
