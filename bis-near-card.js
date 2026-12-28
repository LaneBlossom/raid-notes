// Raid Notes BiS: the 下一步 card (M.nearBis), one component for two pages.
// cur = what you wear now, tgt = the target. The card says how far you are, what to change with what you can get today
// (or by saving tomestones), and what is left after that. The search takes up to seconds on a phone, so it runs in a
// worker; the current figure is drawn at once, the plan when it is back. A result for sides that have changed since is
// dropped. Nothing here moves the focus while it computes.
// 配裝比較 (bis-compare.js) gives it both sides, its undo line and 照這套換; 換裝建議 (bis-quick.js) gives it the
// screenshot set, the built-in target and a link to 配裝比較. The card's states, figures and lists are the same on both.
(function(root){
'use strict';
const VERSION='3';
const NEAR_MIN_ALT=.05,NEAR_SLOW_MS=3000;  // the tomestone plan is offered only when it adds at least this (points of single hit)
const nearPct=v=>v==null?'—':v.toFixed(2)+'%';
const escDefault=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

// opt:
//  el()          the card's element (#nearPlan)
//  core, M       BisCore and the BisCompareModel of the page
//  icon(g)       the page's item icon (same markup on both pages); the card lays it over the slot's first character
//  isMobile()    narrow layout
//  modelSrc      the URL of bis-compare.js (the worker loads it for runNear)
//  read()        {duty,job,meal,mealPick,foodOn,ctx,cur,tgt}: the two sets as piece maps
//  on()          whether the card is shown (both sides complete and wearable)
//  redrawKey()   extra part of the redraw key (配裝比較: its undo history length)
//  done()        html under the title after 照這套換 (配裝比較's 已照這套換 … 復原), or ''
//  act(r,mode)   html of the plan's action row (配裝比較: 照這套換; 換裝建議: none, its link is under the card)
//  words         page wording: {see} where the details are ('下面的逐格對照'), leftNote() under 剩下, more (目標還能再提高)
function create(opt){
 const doc=root.document,{core,M}=opt,esc=opt.esc||escDefault,icon=opt.icon,isMobile=opt.isMobile||(()=>false);
 const W=Object.assign({see:'下面的逐格對照',leftNote:null,more:true},opt.words||{});
 const near={key:'',seq:0,res:{},err:'',mode:'today',leftOpen:null,moreOpen:false,done:null,cache:new Map()};  // cache: key → res (復原 brings a set back)
 let nearW=null,nearWBroken=false;
 function nearWorker(){
  if(nearW||nearWBroken)return nearW;
  const coreSrc=doc.querySelector('script[src*="bis-core.js"]')?.src,dataSrc=doc.querySelector('script[data-src]')?.dataset.src,nearSelf=opt.modelSrc;
  if(typeof Worker!=='function'||!coreSrc||!nearSelf||!dataSrc||!root.Blob||!root.URL?.createObjectURL){nearWBroken=true;return null}
  // The worker loads the same two files the page did (same ?v=) and the same data file, so it is served from the cache.
  const code="'use strict';let M=null,C=null,ready=null;"+
   "function unpack(f){const t=f.jobs||[],b=f.blocks||{};for(const g of b.catalog||[])if(typeof g.jobs==='number')g.jobs=t[g.jobs];return b}"+
   "function init(m){importScripts(m.core,m.self);ready=fetch(m.data).then(r=>{if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(f=>{const b=unpack(f);"+
   "const data={catalog:b.catalog,dutyConfig:b.dutyConfig,meldData:b.meldData,stones:b.stones,teaPresets:b.teaPresets,extraDutyPresets:b.extraDutyPresets,marketAlternatives:b.rnMarketAlternatives,recipeResults:b.rnRecipeResults,foods:b.rnFoods||{foods:{},later:{},presets:{}}};"+
   "C=self.BisCore.create(data);M=self.BisCompareModel.create(C,data)})}"+
   "self.onmessage=async e=>{const m=e.data;if(m.init){try{init(m)}catch(x){postMessage({id:0,error:String(x&&x.message||x)})}return}"+
   "try{await ready;postMessage({id:m.id,mode:m.mode,res:self.BisCompareModel.runNear(C,M,m)})}catch(x){postMessage({id:m.id,mode:m.mode,error:String(x&&x.message||x)})}};";
  try{
   const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
   nearW=new Worker(url);URL.revokeObjectURL(url);
   nearW.postMessage({init:1,core:coreSrc,self:nearSelf,data:new URL(dataSrc,location.href).href});
   nearW.onmessage=e=>nearBack(e.data);
   nearW.onerror=e=>{e.preventDefault?.();nearW=null;nearWBroken=true;nearBack({id:near.seq,error:'worker'})};
  }catch{nearW=null;nearWBroken=true}
  return nearW;
 }
 function nearJob(mode){const s=opt.read();return {id:near.seq,mode,duty:s.duty,job:s.job,mealPick:s.mealPick,foodOn:s.foodOn,cur:M.toBuild(s.ctx,s.cur,'左'),tgt:M.toBuild(s.ctx,s.tgt,'右')}}
 function nearStart(){
  near.seq++;near.res={};near.err='';near.slow=false;
  // Still nothing after NEAR_SLOW_MS: say it takes longer (an all-crafted set: many seconds on a phone).
  {const seq=near.seq;setTimeout(()=>{if(seq===near.seq&&!near.res.today){near.slow=true;draw(true)}},NEAR_SLOW_MS)}
  const hit=near.cache.get(near.key);if(hit){near.res={...hit};return}
  const s=opt.read();
  const same=M.nearBis(s.duty,s.job,s.meal,s.cur,s.tgt,{sameOnly:true});if(same){near.res={today:same,weeks:same};return}
  const w=nearWorker();
  if(w){w.postMessage(nearJob('today'));w.postMessage(nearJob('weeks'));return}
  // No worker (old browser, blocked): the same work after this frame, one mode at a time.
  const seq=near.seq;
  for(const [i,mode] of [[0,'today'],[1,'weeks']])setTimeout(()=>{if(seq!==near.seq)return;
   try{nearBack({id:seq,mode,res:root.BisCompareModel.runNear(core,M,nearJob(mode))})}catch(x){nearBack({id:seq,mode,error:String(x?.message||x)})}},40+400*i);
 }
 function nearBack(m){
  if(m.id!==near.seq)return;  // the sides changed since: a newer job is on its way
  if(m.error){if(m.mode)near.res[m.mode]={state:'error'};else near.err=m.error;}
  else{near.res[m.mode]=m.res;if(near.res.today&&near.res.weeks&&!near.err){near.cache.set(near.key,near.res);if(near.cache.size>8)near.cache.delete(near.cache.keys().next().value)}}
  if(m.error&&!m.mode){near.res.today=near.res.today||{state:'error'};near.res.weeks=near.res.weeks||{state:'error'}}
  draw(true);
 }
 // The last column: what this step alone is worth. A step there to hold the GCD (without it the GCD moves, and the single
 // hit may even be a little higher) says so instead of a signed number.
 function nearStepGain(s,r){
  const gA=r.gcd.after.toFixed(2),gB=Number.isFinite(s.gcdBack)?s.gcdBack.toFixed(2):gA;
  if(gB!==gA&&!(s.alone>=.005))return {gcd:true,html:'<span class="nb-g nb-gcd">維持 GCD '+gA+'</span>',why:'少做這件，GCD 會變成 '+gB+'（變'+(+gB>+gA?'慢':'快')+'）'};
  return {gcd:false,html:'<span class="nb-g">'+(s.alone>=.005?'+'+s.alone.toFixed(2)+'%':'不到 0.01%')+'</span>'};
 }
 // Each row of 要做的事 and 剩下: the piece's icon (the relic itself for 調光武配點; a failed icon falls back to the slot's
 // first character, bis-ui.js) beside its name and how to get it; the text wraps beside the icon, never under it.
 // The icon sits on the slot's first character: an image that loads covers it; one still loading, not started (lazy,
 // off screen) or failing (removed on error, below) leaves the character showing, so a row never has an empty box.
 const nearIcon=g=>{const ph=esc((g?.slot||'裝').slice(0,1)),h=icon(g),img=/^<img /.test(h)?h.replace('<img class="ic"','<img class="nb-icimg"').replace(/ data-ph="[^"]*"/,''):'';
  return '<span class="ic nb-ic" aria-hidden="true">'+ph+img+'</span>'};
 const nearPiece=(g,html)=>'<span class="nb-w">'+nearIcon(g)+'<span class="nb-tx">'+html+'</span></span>';
 // mk (換裝建議 only, opt.track): {cls, tail} — the row's class and its 已換上 control.
 // The row says once where the piece comes from (✓ 今天就能換 / 存神典石換 …): no second chip with the same word (站主
 // 2026-12-23: ✓ 今天就能換 and 今天 said one thing twice). 剩下 rows likewise: 🔒 要存詩學, no 詩學 chip after it.
 function nearStep(s,r,mk){
  const name=esc(s.gear.n),gain=nearStepGain(s,r);
  const what=s.swap?'換裝 '+name:s.relic?name+'：調光武配點':name+'：重鑲';
  // The materia on a line of its own, labelled 魔晶石, as in 剩下: 鑲 for a new piece, the step's own words otherwise.
  const stone=s.stones?(s.swap?s.stones.replace(/^換 /,'鑲 '):s.stones):'';
  const sub=s.swap?esc([s.get?.how,s.get?.cost].filter(Boolean).join('・')):s.relic?esc(s.relic.text):stone?'':'改魔晶石';
  const ty=s.swap?s.get?.type:'market',okt={market:'今天就能換',tokens:'存神典石換',poetics:'存詩學換',dungeon:'打副本換',extreme:'打極神換'}[ty]||'';
 return '<li'+(mk?.cls?' class="'+mk.cls+'"':'')+'><span class="nb-k">'+esc(s.k)+'</span>'+nearPiece(s.gear,(okt?'<span class="nb-okt">'+SVG_OK+okt+'</span><br>':'')+'<b>'+what+'</b>'+(sub?'<br><small>'+sub+'</small>':'')+
   (stone?'<br><small class="nb-st"><span class="nb-stl">魔晶石</span>'+esc(stone)+'</small>':'')+(gain.why?'<br><small class="nb-gw">'+esc(gain.why)+'</small>':''))+
   gain.html+(mk?.tail||'')+'</li>';
 }
 // Today and out of reach must tell apart at a glance, not by a line of small print (a player read an 絕伊甸 weapon in
 // 剩下 as something to get today, 2026-12-23): each piece says what it waits for, with an icon and words.
 const SVG_OK='<svg class="nb-svg" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 8.5l3.2 3L13 4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
 const SVG_LOCK='<svg class="nb-svg" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><rect x="3" y="7" width="10" height="7.5" rx="1.5" fill="currentColor"/><path d="M5.2 7V5.2a2.8 2.8 0 015.6 0V7" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
 function needText(x){
  const s=opt.read(),c=s.ctx,g=c.catalog?.find(v=>v.id===x.gear?.id)||x.gear,t=x.get?.type;
  if(c.requiresThisClear?.(g))return '要打過'+(core.duties[s.duty]?.[0]||'這個絕本');
  return c.routeNeed?.(g)||x.get?.need||NEED[t]||'今天換不到';  // get.need: obtainText's own words for this piece
 }
 const NEED={raid:'要打零式',upgrade:'要打零式拿素材',oldraid:'要打舊零式',relic:'要做光武任務',ultimate:'要打過其他絕本',tokens:'要存神典石',poetics:'要存詩學',dungeon:'要打副本',extreme:'要打極神',field:'要跑獨立地圖'};
 // A stand-in's loss is against the set it stands in for, and can be negative (第 13 批: a 平衡's stand-in may hit harder):
 // never 「整套少 -0.10%」.
 const altLoss=l=>Math.abs(l)<.005?'整套單擊相同':l>0?'整套少 '+l.toFixed(2)+'%':'整套單擊高 '+(-l).toFixed(2)+'%';
 // The relic's stand-in (opt.relicAlt(slot) -> {gear, loss}): its name, how much less the set hits, when it can be had.
 function relicAlt(k){
  const a=opt.relicAlt?.(k);if(!a?.gear)return null;
  const s=opt.read(),c=s.ctx,g=c.catalog?.find(v=>v.id===a.gear.id)||a.gear,t=c.itemRoute(g).type;
  return {name:g.n,loss:a.loss,when:s.cur?.[k]?.gear?.id===g.id?'你身上就是這把':M.NEAR_SRC.today[t]?'今天就能拿':c.requiresThisClear?.(g)?'要打過'+(core.duties[s.duty]?.[0]||'這個絕本'):c.routeNeed?.(g)||NEED[t]||'今天拿不到'};
 }
 function nearLeftRow(x){
  // The materia the target piece wears, written as in 要做的事 (鑲 2 顆暴擊石＋1 顆信念石), so it does not read as bare.
  const st=(x.melds||[]).some(Boolean)?opt.read().ctx.routeStoneText(x.gear,[],x.melds).replace(/^換 /,'鑲 '):'';
  const t=[x.get?.how,x.get?.week||x.get?.cost].filter(Boolean).join('・');
  // A relic the target wears: the weapon the site's set would use without it (opt.relicAlt, 換裝建議), and whether it can
  // be had today (站主: 不刷光武也要有一個選項).
  const alt=x.get?.type==='relic'?relicAlt(x.k):null;
  return '<li><span class="nb-k">'+esc(x.k)+'</span>'+nearPiece(x.gear,'<span class="nb-need">'+SVG_LOCK+esc(needText(x))+'</span><br><b>'+esc(x.gear.n)+'</b>'+(t?'<br><small>'+esc(t)+'</small>':'')+
   // On its own line with a label, not at the end of the long how-to-get text, so 要插什麼 is seen at a glance.
   (st?'<br><small class="nb-st"><span class="nb-stl">魔晶石</span>'+esc(st)+'</small>':'')+
   (alt?'<small class="nb-norelic">不刷光武的話：<b>'+esc(alt.name)+'</b>'+(alt.loss!=null&&Number.isFinite(+alt.loss)?'（'+altLoss(+alt.loss)+'）':'')+'・'+esc(alt.when)+'</small>':''))+'</li>';
 }
 function nearMeter(now,after){
  const lo=Math.max(0,Math.min(90,Math.floor(Math.min(now,after??now)/5)*5-5)),w=v=>Math.max(0,Math.min(100,(v-lo)/(100-lo)*100)).toFixed(1)+'%';
  return '<div class="nb-meter" role="img" aria-label="'+esc('目前 '+nearPct(now)+(after!=null?'，照這套換後 '+nearPct(after):'')+'，目標 100%')+'">'+
   (after!=null?'<i class="aft" style="width:'+w(after)+'"></i>':'')+'<i class="now" style="width:'+w(now)+'"></i></div><div class="nb-scale"><span>'+lo+'%</span><span>目標 100%</span></div>';
 }
 function nearSummary(r){
  const sw=r.steps.filter(s=>s.swap).length,ml=r.steps.length-sw;
  return [sw?'換 '+sw+' 件':'',ml?'重鑲 '+ml+' 件':''].filter(Boolean).join('＋');
 }
 // One line instead of the card (配裝比較 preview, opt.line() true): what today's plan comes to, and the page's own
 // actions (opt.lineAct: 看換裝建議 →, or 展開).
 function lineHTML(now){
  const T=near.res.today,act=opt.lineAct?opt.lineAct(T):'';
  let t;
  if(!T)t='<span class="bis-load-spin" aria-hidden="true"></span>正在算今天能換幾件…';
  else if(T.state==='same')t='兩套已經一樣，不用換。';
  else if(T.state==='ahead')t='左邊已經比右邊高，不用換。';
  else if(T.state==='plan')t='照這兩套，<b>今天能換 '+T.steps.length+' 件</b>：單擊 '+nearPct(now)+' → <b class="nb-lafter">'+nearPct(T.after)+'</b>・GCD '+(T.gcd.now.toFixed(2)===T.gcd.after.toFixed(2)?T.gcd.now.toFixed(2)+' 不變':T.gcd.now.toFixed(2)+' → '+T.gcd.after.toFixed(2))+(T.left?.length?'・今天換不到 '+T.left.length+' 件':'');
  else if(T.state==='best')t='今天沒有能換的'+(T.left?.length?'，'+T.left.length+' 件要等之後':'')+'・單擊 '+nearPct(now);
  else t='這次算不出換法。';
  return '<div class="nb-line"><h2 id="hNear">下一步</h2><span class="nb-ltx">'+t+'</span>'+act+'</div>';
 }
 function nearHTML(){
  const s=opt.read(),c=s.ctx,a=M.metrics(c,s.cur,s.meal),b=M.metrics(c,s.tgt,s.meal),now=b.score?100*a.score/b.score:null;
  if(opt.line?.())return lineHTML(now);
  const T=near.res.today,Wk=near.res.weeks;
  const head=t=>'<h2 id="hNear">'+t+'</h2>';
  const done=opt.done?opt.done(near):'';
  if(T?.state==='same')return head('已經和目標一樣')+done+'<p class="nb-why">'+T.locked.length+' 格都和目標相同或等效，不用再換。</p>';
  if(near.err||T?.state==='error'&&(!Wk||Wk.state==='error'))return head('下一步')+done+'<p class="nb-big"><span>單擊傷害</span><span class="n">'+nearPct(now)+'</span><small>（目標 = 100%）</small></p>'+
   '<p class="nb-why">這次算不出換法，可以照'+esc(W.see)+'自己換。</p>';
  // Already at or above the target (another GCD, synced gear): one sentence, no gap, no list, nothing to apply.
  if(T?.state==='ahead'){const up=now-100,gA=T.gcd.now.toFixed(2),gT=T.gcd.target.toFixed(2);return head('已經比目標高')+done+'<p class="nb-big"><span>單擊傷害</span><span class="n">'+nearPct(now)+'</span><small>（目標 = 100%）</small></p>'+
   '<p class="nb-why nb-best">'+(up>=.005?'你目前已經比目標高 '+nearPct(up)+'，不用換。':'你目前和目標一樣高，不用換。')+
   // Higher at another GCD is not the same set: say so, so 不用換 is not read as "the speed is right too".
   (gA!==gT?'<br><small>只是 GCD 不同：你是 '+gA+'，目標 '+gT+'。要配到目標的速度，可以看'+esc(W.see)+'。</small>':'')+'</p>';}
  if(!T)return head('下一步：今天就能做完的換法')+done+'<p class="nb-big"><span>單擊傷害</span><span class="n">'+nearPct(now)+'</span><small>（目標 = 100%）</small></p>'+nearMeter(now,null)+
   '<p class="nb-why nb-busy" role="status"><span class="bis-load-spin" aria-hidden="true"></span><span>正在算今天能做完的換法…'+
   (near.slow?'<br><small>和目標差比較多時要算久一點（手機上可能十幾秒）'+(W.wait?esc(W.wait):'，可以先看'+esc(W.see))+'。</small>':'')+'</span></p>';
  const weeksBetter=Wk?.state==='plan'&&(T.state!=='plan'||Wk.after>=T.after+NEAR_MIN_ALT);
  const mode=near.mode==='weeks'&&weeksBetter?'weeks':'today',r=mode==='weeks'?Wk:T;
  const gcdT=r.gcd.target.toFixed(2);
  let h=head(mode==='weeks'?'下一步：存神典石的換法':'下一步：今天就能做完的換法')+done;
  const lockTxt=r.locked.length?'和目標相同或等效的 '+r.locked.length+' 格不用動；':'';
  const src=mode==='weeks'?'其他格子挑製作、市場、神典石、詩學、副本和極神能拿到的':'其他格子只挑今天就能做、能買的';
  if(r.state==='plan'){
   const gcdA=r.gcd.after.toFixed(2);
   // 換裝建議 (opt.track): steps marked 已換上 count as worn; 目前 is the screenshot set with them.
   const TK=opt.track||null,mk=x=>TK?TK.mark(x,r,mode):null,isOn=x=>!!mk(x)?.on,tn=TK?TK.now(r,mode):null,all=!!tn&&tn.n===r.steps.length;
   if(all)h=head(mode==='weeks'?'存神典石的換法都換好了':'今天的換法都換好了')+done;
   h+='<p class="nb-why">'+esc(lockTxt+src+'，整套一起算，'+(r.near?'GCD '+gcdT+' 用這些裝備到不了，改用最接近的 '+gcdA+'。':'GCD 維持 '+gcdT+'。'))+'</p>';
   if(tn)h+='<p class="nb-big"><span>單擊傷害</span><span class="n">'+nearPct(tn.pct)+'</span>'+(all?'':'<span class="arr" aria-label="全部換完">→</span><span class="n after">'+nearPct(r.after)+'</span>')+
    '<small>（目標 = 100%・原本 '+nearPct(now)+'・已換上 '+tn.n+'／'+r.steps.length+' 件・目前 GCD '+tn.gcd.toFixed(2)+(tn.gcd.toFixed(2)!==gcdA?'，全部換完是 '+gcdA+(tn.gcd>r.gcd.after?'（變快，所以單擊會比現在低一點）':'（變慢）'):'')+'・'+(all?'還差 '+nearPct(Math.max(0,100-tn.pct)):'全部換完還差 '+nearPct(Math.max(0,100-r.after)))+'）</small></p>'+nearMeter(tn.pct,all?null:r.after);
   else h+='<p class="nb-big"><span>單擊傷害</span><span class="n">'+nearPct(now)+'</span><span class="arr" aria-label="換完">→</span><span class="n after">'+nearPct(r.after)+'</span><small>（目標 = 100%，'+(Math.abs(r.after-100)<.005?'換完和目標一樣':r.after>100?'換完比目標高 '+nearPct(r.after-100):'換完還差 '+nearPct(100-r.after))+'）</small></p>'+nearMeter(now,r.after);
   h+=opt.act?opt.act(r,mode):'';
   h+=TK&&TK.head?TK.head(r,mode):'';  // 換裝建議: marks put back to do after the sets were updated (第 13 批)
   const todo=r.steps.filter(x=>!isOn(x)),did=r.steps.filter(isOn),apart=TK&&TK.order!=='inline';
   const list=apart?'<ul>'+todo.map(x=>nearStep(x,r,mk(x))).join('')+'</ul>'+(did.length?'<div class="nb-did"><h4>已換上 '+did.length+' 件</h4><ul>'+did.map(x=>nearStep(x,r,mk(x))).join('')+'</ul></div>':''):
    '<ul>'+r.steps.map(x=>nearStep(x,r,mk(x))).join('')+'</ul>';
   h+='<div class="nb-cols"><div class="nb-box nb-todo"><h3>'+SVG_OK+(mode==='weeks'?'存神典石能換的 ':'今天就能換的 ')+r.steps.length+' 件'+(tn?' <small>已換上 '+tn.n+' 件</small>':'')+(r.tomes?' <small>約 '+r.tomes.toLocaleString()+' 神典石，每週上限 '+M.TOME_WEEK+'，約 '+r.weeks+' 週</small>':'')+'</h3>'+list+
    (TK?TK.foot(r,mode,all):'')+
    '<p class="nb-note">每列的 +% 是只少做這一件會少掉多少，加起來不等於總提升。'+(r.steps.some(x=>nearStepGain(x,r).gcd)?'標「維持 GCD」的是為了守住 GCD '+esc(r.gcd.after.toFixed(2))+' 才做，少做這件 GCD 會跑掉。':'')+'</p></div>';
  }else{
   h+='<p class="nb-big"><span>單擊傷害</span><span class="n">'+nearPct(now)+'</span><small>（目標 = 100%）</small></p>'+nearMeter(now,null);
   h+='<p class="nb-why nb-best">'+(mode==='today'?'目前已經是今天能拿到的最好配置。':'目前已經是不打零式能拿到的最好配置。')+(r.near?esc('（GCD '+gcdT+' 用這些裝備到不了。）'):'')+'</p><div class="nb-cols">';
  }
  const L=r.left||[],gap=Math.max(0,100-(r.state==='plan'?r.after:now)),isOpen=near.leftOpen??(!isMobile()||L.length<=3);
  const why=[...new Set(L.map(needText))];
  if(L.length)h+='<details class="nb-box nb-left"'+(isOpen?' open':'')+'><summary><h3>'+SVG_LOCK+'今天換不到的 '+L.length+' 件</h3> <span class="nb-leftwhy">'+esc(why.length===1?why[0]:why.join('、'))+'・剩下 '+nearPct(gap)+' 差在這裡</span></summary><ul>'+L.map(nearLeftRow).join('')+'</ul>'+
   (W.leftNote?W.leftNote(isMobile()):'')+'</details>';
  h+='</div>';
  if(weeksBetter&&mode==='today')h+='<div class="nb-alt"><span><b>願意存神典石：</b>'+esc(nearSummary(Wk))+' → <b>'+nearPct(Wk.after)+'</b>'+(Wk.tomes?'，約 '+Wk.tomes.toLocaleString()+' 神典石（每週上限 '+M.TOME_WEEK+'，約 '+Wk.weeks+' 週）':'')+'</span><button type="button" class="btn" data-act="nearMode" data-mode="weeks">改看這套</button></div>';
  else if(mode==='weeks')h+='<div class="nb-alt"><span><b>只做今天能做完的：</b>'+(T.state==='plan'?esc(nearSummary(T))+' → <b>'+nearPct(T.after)+'</b>':'今天沒有能做的')+'</span><button type="button" class="btn" data-act="nearMode" data-mode="today">改看這套</button></div>';
  else if(!Wk&&T.state)h+='<p class="nb-note nb-busy" role="status">正在算存神典石的換法…</p>';
  const more=W.more&&b.full?M.moreGains(c,s.tgt,s.meal):[];
  if(more.length)h+='<details class="nb-more"'+(near.moreOpen?' open':'')+'><summary>目標還能再提高：右邊以外，同 GCD 單換能多一點傷害（'+more.length+' 件）</summary><ul>'+
   more.map(x=>'<li><span class="nb-k">'+esc(x.k)+'</span><span class="nb-w"><b>'+esc(x.g.n)+'</b> <span class="nb-g">'+esc(M.hitText(x.gain))+'</span>'+(x.stones?' <small>'+esc(x.stones)+'</small>':'')+'<br><small>'+esc([x.get?.how,x.get?.week||x.get?.cost].filter(Boolean).join('・'))+'</small></span></li>').join('')+'</ul></details>';
  return h;
 }
 function draw(fromWorker){
  const el=opt.el();if(!el)return;
  if(!opt.on()){el.hidden=true;el.innerHTML='';near.key='';near.seq++;return}
  const s=opt.read(),c=s.ctx;
  const key=s.duty+'|'+s.job+'|'+M.pieceSig(c,s.cur)+'|'+M.pieceSig(c,s.tgt)+'|'+(s.meal?.id||0)+'|'+(s.meal?.name||'');
  if(key!==near.key){near.key=key;near.mode='today';nearStart()}
  const drawn=key+'|'+near.mode+'|'+Object.keys(near.res).join()+'|'+isMobile()+'|'+(opt.redrawKey?opt.redrawKey():'');
  if(!fromWorker&&el.dataset.drawn===drawn)return;
  // A redraw keeps the focus where it was: the same control by its data-act, else nothing (it never takes the focus).
  const f=doc.activeElement,fa=el.contains(f)?f.dataset.act||(f.tagName==='SUMMARY'?'sum:'+[...el.querySelectorAll('summary')].indexOf(f):''):'';
  el.innerHTML=nearHTML();el.hidden=false;
  for(const i of el.querySelectorAll('img.nb-icimg'))i.addEventListener('error',()=>{i.parentElement.dataset.iconFailed='1';i.remove()},{once:true});
  el.dataset.drawn=drawn;
  if(fa)(fa.startsWith('sum:')?el.querySelectorAll('summary')[+fa.slice(4)]:el.querySelector('[data-act="'+CSS.escape(fa)+'"]'))?.focus({preventScroll:true});
  const l=el.querySelector('.nb-left'),m=el.querySelector('.nb-more');
  l?.addEventListener('toggle',()=>{near.leftOpen=l.open});m?.addEventListener('toggle',()=>{near.moreOpen=m.open});
  opt.onDraw?.(near);
 }
 const setMode=m=>{near.mode=m==='weeks'?'weeks':'today';draw()};
 return {near,draw,setMode,pct:nearPct};
}
root.BisNearCard={VERSION,create};
})(typeof window!=='undefined'?window:globalThis);
