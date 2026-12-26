// Raid Notes BiS compare (v2): import worn gear from a screenshot into the left or right side.
// Recognition is bis-shot-engine.js, generated word for word from bis-check.html, so the candidates match the
// current page. This file is only the panel: pick a file, check each slot, then write the checked slots into one
// side through the compare page's own undo history. The screenshot never leaves the browser.
// bis-compare.js offers it as a source on both sides (BisCompareHost.enablePhoto) and sends 'bis-compare:photo' {sd} to
// #photoMount; this file writes a side only through BisCompareHost.put / setPiece, so 復原 and saving work as for any source.
(function(root){
'use strict';
const VERSION='8';
const doc=root.document;
if(!doc)return;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const TYPES=['image/png','image/jpeg','image/webp'],SIDE={L:'左',R:'右'};
const LEFT=['武器','頭','身體','手','腿','腳'];
// Same wording as bis-check.html; 'fragile' is every slot on the fingerprint index, so it reads as an instruction.
const REASON={'duplicate':'另一格已戴這枚唯一戒指','same-art':'同圖示有不同裝備，請核對','fragile':'請對照截圖選一件','level-conflict':'已排除不可能湊到截圖裝等的裝備，請核對圖示',
 'low':'辨識分偏低，請核對','keep':'已有裝備，不自動覆寫','near':'圖示不夠明確，請核對','no-icon':'裝等符合，圖示讀不到','ready':'待你確認'};

const host=root.BisCompareHost;
if(!host||!root.RNShotEngine)return;
// The page's wording: 配裝比較 has two sides (左邊／右邊) and 手動選裝; 換裝建議 (bis-quick.js) has one set (我的裝備) and
// sends you to 配裝比較 to pick by hand.
const WORD=Object.assign({side:sd=>SIDE[sd]+'邊',manual:'「手動選裝」',page:'逐格比較',undo:'帶入後可以按「上一步」。',switchNote:j=>'目前這個組合的「上一步」紀錄會清空，兩邊的配裝會換成'+j+'存過的。'},host.photoWords||{});
let st=null,dlg=null;
const iconIds=(()=>{try{return root.RNBisData?.rnIconIds||JSON.parse(doc.getElementById('rnIconIds')?.textContent||'{}')}catch{return {}}})();
// What the panel needs from the page; ctx is kept per screenshot so a redraw does not clone both sides again.
const api={core:host.core,M:host.model,iconIds,meldData:host.model.meldData,ctx:()=>st?.ctx||host.state().ctx,
 duty:()=>host.state().duty,job:()=>host.state().job,side:sd=>host.state()[sd]};

function engineFor(job){
 const core=api.core,c=api.ctx(),slotOrder=c.slots.slice(),noop=()=>{};
 return root.RNShotEngine.create({
  document:doc,window:root,gearJob:job,C:core.gearFor(job),gearKind:core.gearKind,slotOrder,
  gearGroups:[LEFT,slotOrder.filter(k=>!LEFT.includes(k))],meldData:api.meldData,iconIdsFor:g=>api.iconIds[g?.id],localIcons:{},
  actualPieceFilter:core.actualPieceFilter,uniqueRingConflict:(k,g,pieces)=>c.uniqueRingConflict(k,g,pieces),
  itemLevelSlotWeight:k=>k==='武器'&&!slotOrder.includes('盾牌')?2:1,profileBucket:()=>job,
  // 遮罩精比 on (2026-12-21): icons with overlays on their right side (the dark double ＋ on a friend's 信條 legs) fall to
  // ~#10 in the coarse 8x8 pass; the masked pass leaves the overlay out and re-picks the six shown. It only re-orders:
  // nothing is checked automatically because of it. The panel is redrawn when the open slot's pass ends, unless a
  // control in it has focus (typing in the search box, or a keyboard user on a candidate).
  urlArgs:new URLSearchParams('ocrMask=1'),photoSide:{contains:el=>!!el&&!!dlg?.contains(el)&&!!el.matches?.('input,button,select,summary,a'),querySelector:()=>null},
  showMarkers:noop,photoStep:noop,drawShotFrames:noop,drawPhotoSide:()=>{if(dlg?.open&&st?.eng)render()}});
}
function fresh(){const s=host.state();return {duty:s.duty,job:s.job,ctx:s.ctx,eng:null,file:null,run:0,msg:'',busy:false,gate:null,layout:null,editing:false,q:''}}
const shot=()=>st.eng?.shotState;
const frames=()=>shot()?.frames||{};
const slots=()=>api.ctx().slots;
const confirmed=k=>{const f=frames()[k];return !!(f?.id&&st.eng.draftPhotoGear(k)?.id===f.id)};
const gearById=id=>api.core.gearFor(st.job).find(g=>g.id===id);

// ---- loading a screenshot (the same steps as showScreenshot in bis-check.html)
async function load(file,trustJob=false){
 const run=++st.run;st.gate=null;st.layout=null;st.editing=false;st.q='';
 if(!file||!TYPES.includes(file.type))return say('請選 PNG、JPG 或 WebP 截圖。');
 if(file.size>20*1024*1024)return say('圖片超過 20 MB，請先縮小。');
 st.file=file;
 try{
  say('正在準備裝備比對…',true);
  const eng=st.eng=engineFor(st.job),S=eng.shotState;
  if(!await eng.loadShotTemplates()){if(run===st.run)say('無法讀取職業的比對資料，請改用'+WORD.manual+'。');return}
  const img=await createImageBitmap(file);if(run!==st.run){img.close();return}
  const ratio=Math.min(1,2400/Math.max(img.width,img.height)),raw=doc.createElement('canvas');
  raw.width=Math.round(img.width*ratio);raw.height=Math.round(img.height*ratio);
  const ctx=raw.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,raw.width,raw.height);img.close();
  Object.assign(S,{original:raw,anchors:[],manual:false,frames:{},draft:{},applied:false,active:null,cropped:false,level:null,reviewOnly:false,ctx});
  say('正在找兩欄裝備…',true);
  await new Promise(r=>setTimeout(r,20));
  if(run!==st.run)return;
  const found=eng.shotFindLayout(ctx);let layout=found.layout;
  if(!layout){
   const {regular,full}=found;
   S.reviewOnly=!regular&&!!full;
   if(full){
    const cropped=doc.createElement('canvas');cropped.width=full.w;cropped.height=full.h;
    const c2=cropped.getContext('2d',{willReadFrequently:true});c2.drawImage(raw,full.x,full.y,full.w,full.h,0,0,full.w,full.h);
    S.ctx=c2;S.cropped=true;layout=full.a.map(({x,y})=>({x:x-full.x,y:y-full.y}));
   }
  }
  if(!layout)return say('沒找到裝備視窗。請拍到完整的裝備視窗再試一次，或改用'+WORD.manual+'。');
  st.layout=layout;
  const detected=trustJob?st.job:eng.readShotJob(S.ctx,layout);
  if(detected===st.job){finish();return}
  st.gate={detected};
  say(detected?'截圖職業是「'+api.core.profiles[detected].name+'」，'+WORD.page+'現在是「'+api.core.profiles[st.job].name+'」。還沒帶入裝備。':'看不清截圖上的職業圖示。請確認這是「'+api.core.profiles[st.job].name+'」的截圖，再繼續。');
 }catch(e){console.error(e);if(run===st.run)say('這張圖暫時無法讀取，請換 PNG，或改用'+WORD.manual+'。')}
}
function finish(){
 const eng=st.eng,S=eng.shotState;
 S.level=eng.readShotLevel(st.layout);S.levelManual=false;
 eng.recognizeCells(eng.layoutCells(st.layout));
 st.gate=null;st.msg='';st.busy=false;render();focusHead();
}
function say(msg,busy=false){st.msg=msg;st.busy=busy;render()}

// ---- average item level of the checked gear (same rounding as averageGearIlvl in bis-check.html)
function checkedAverage(){
 let sum=0,count=0;
 for(const k of slots()){
  const g=confirmed(k)?st.eng.draftPhotoGear(k):null;if(!g)return null;
  const w=k==='武器'&&!slots().includes('盾牌')?2:1;sum+=w*g.il;count+=w;
 }
 return count?(sum-sum%count)/count:null;
}

// ---- drawing
function icon(g){
 const id=api.iconIds[g?.id];
 return id?'<img class="bcp-ic" width="32" height="32" alt="" loading="lazy" referrerpolicy="no-referrer" data-ph="'+esc((g?.slot||'裝').slice(0,1))+'" src="'+esc(api.M.iconSrc(id))+'">':'<span class="bcp-ic" aria-hidden="true">'+esc((g?.slot||'裝').slice(0,1))+'</span>';
}
const meter=score=>score?'<span class="bcp-score" aria-hidden="true"><span class="bcp-meter"><span style="width:'+score+'%"></span></span>'+score+'</span>':'';
function pick(g,c=null,k=''){
 const score=c?.score!=null?c.score.toFixed(1):'';
 const dup=k&&st.eng.draftRingConflict(k,g);
 return '<button type="button" class="bcp-pick" data-ph-pick="'+g.id+'"'+(dup?' disabled':'')+' aria-label="'+esc(g.n+' i'+g.il+(score?'，圖示相似 '+score+' 分':'')+(dup?'（另一格已戴同一枚唯一戒指）':''))+'">'+icon(g)+
  '<span class="bcp-pt"><b>'+esc(g.n)+'</b><small>i'+g.il+(dup?'・另一格已戴':'')+'</small></span>'+
  meter(score)+'</button>';
}
function candidates(f){
 const eng=st.eng,groups=eng.shotCandidateGroups(f.refinedPicks||eng.rankShotPicks(f));
 const wait=eng.shotRefinePending(f)?'<p class="bcp-muted" role="status">正在細比圖示（排除右側的＋記號）…</p>':'';
 if(!groups.length)return wait+'<p class="bcp-muted">沒有可靠的圖示候選。可以在下面搜尋裝備，不用硬選。</p>';
 return wait+'<div class="bcp-list">'+groups.map(g=>g.length===1?pick(g[0].item,g[0],f.slot):
  '<details class="bcp-same"><summary>'+icon(g[0].item)+'<span class="bcp-pt"><b>'+esc(g[0].item.n)+'</b><small>等 '+g.length+' 件同圖示，請核對裝等</small></span>'+meter(g[0].score!=null?g[0].score.toFixed(1):'')+'</summary>'+g.map(c=>pick(c.item,c,f.slot)).join('')+'</details>').join('')+'</div>';
}
function findNow(v){st.q=v;const out=dlg.querySelector('#bcpFound');if(out&&shot()?.active)out.innerHTML=searchList(shot().active)}
function searchList(k){
 const key=api.core.searchKey,q=key(st.q);if(!q)return '';
 const kind=api.core.gearKind(k);
 const list=api.core.gearFor(st.job).filter(g=>g.slot===kind&&(key(g.n).includes(q)||String(g.il).includes(q)||String(g.id)===q)).sort((a,b)=>b.il-a.il||a.id-b.id);
 return '<p class="bcp-muted" aria-live="polite">'+(list.length?list.length+' 件'+(list.length>30?'，先列 30 件':''):'沒有符合的裝備，試裝等或物品 ID。')+'</p><div class="bcp-list">'+list.slice(0,30).map(g=>pick(g,null,k)).join('')+'</div>';
}
function slotPanel(){
 const S=shot(),eng=st.eng,k=S.active,pending=slots().filter(x=>frames()[x]&&!confirmed(x)).length;
 if(!k)return '<div class="bcp-slot"><p class="bcp-done" tabindex="-1" data-ph-head>'+(pending?'還有 '+pending+' 格待確認。':'✓ 已核對全部裝備')+'</p>'+(pending?'<button type="button" class="bcp-btn" data-ph="nextPending">繼續核對 →</button>':'')+'</div>';
 const f=frames()[k],cur=eng.draftPhotoGear(k),ok=confirmed(k);
 let h='<div class="bcp-slot"><div class="bcp-hd"><span class="bcp-hl">'+(f.clipped?'':'<canvas class="bcp-crop" width="48" height="48" role="img" aria-label="截圖裡的'+esc(k)+'"></canvas>')+'<h3 tabindex="-1" data-ph-head>'+esc(k)+'</h3></span>'+(pending?'<span class="bcp-muted">待確認 '+pending+' 格</span>':'')+'</div>';
 if(ok&&!st.editing)return h+'<p class="bcp-ok">✓ '+esc(cur.n)+' <small>i'+cur.il+'</small></p><div class="bcp-row"><button type="button" class="bcp-btn" data-ph="edit">改選這格</button>'+(pending?'<button type="button" class="bcp-btn" data-ph="next">下一格 →</button>':'')+'</div></div>';
 if(f.clipped)h+='<p class="bcp-note">這格沒有拍完整。可以換圖，或在下面搜尋。</p>';
 else{
  const gate=eng.shotAutoCheck(f),w=eng.shotLevelWindow(f);
  // w.lo is this slot's floor when every other unchecked slot is at its highest level, so it is not the set's level:
  // say whose floor it is and which average it comes from. At the slot's ceiling every remaining slot must be maxed,
  // which usually means a slot already checked holds the wrong piece.
  const avg=eng.shotState.level,tight=w&&w.steps>1&&w.lo>=eng.shotSlotCeiling(k);
  const range=w&&w.steps===1?(w.lo===w.hi?'此部位推算 i'+w.lo:'此部位推算 i'+w.lo+'–'+w.hi):w&&w.lo>=700?'這格至少 i'+w.lo+' 才湊得到截圖平均 i'+avg+(tight?'；已核對的格子可能有選錯':''):'';
  h+='<p class="bcp-note">'+esc(f.duplicateRing&&gate.kind!=='duplicate'?'兩格辨識到同一枚唯一戒指，請核對':REASON[gate.kind]||'')+(range?'<b>'+range+'</b>':'')+'</p>';
  const shield=eng.shotPairedShield(f);
  if(shield&&eng.shotLevelOK(shield,w)&&shield.id!==cur?.id)h+='<div class="bcp-pair"><small>已確認的武器有這件同系列盾牌，請對照截圖：</small>'+pick(shield,null,k)+'</div>';
  h+=candidates(f);
 }
 h+='<details class="bcp-find"'+(st.q?' open':'')+'><summary>搜尋這個部位的裝備</summary><label>名稱、裝等或物品 ID<input type="search" id="bcpQ" value="'+esc(st.q)+'" placeholder="例如 i760"></label><div id="bcpFound">'+searchList(k)+'</div></details>';
 h+='<div class="bcp-row">'+(pending>(ok?0:1)?'<button type="button" class="bcp-btn" data-ph="next">先略過</button>':'')+(st.editing?'<button type="button" class="bcp-btn" data-ph="cancelEdit">保留原本的</button>':'')+'</div>';
 return h+'</div>';
}
function stage(){
 const S=shot(),cv=S.ctx.canvas,W=cv.width,H=cv.height;
 const marks=(api.ctx().view||slots()).map(k=>{
  const f=frames()[k];if(!f)return '';
  const r=f.pitch*.425,ok=confirmed(k),on=S.active===k;
  return '<button type="button" class="bcp-frame'+(ok?' ok':'')+(on?' on':'')+'" data-ph-slot="'+esc(k)+'" aria-pressed="'+on+'" aria-label="'+esc(k+'：'+(ok?'已核對':'待確認'))+'" style="left:'+((f.x-r)/W*100)+'%;top:'+((f.y-r)/H*100)+'%;width:'+(2*r/W*100)+'%;height:'+(2*r/H*100)+'%"><span>'+(ok?'✓':'?')+'</span></button>';
 }).join('');
 return '<div class="bcp-stage" id="bcpStage" style="aspect-ratio:'+W+'/'+H+'">'+marks+'</div>';
}
function body(){
 const S=shot(),has=Object.keys(frames()).length,sd=st.sd;
 let h='';
 if(!has)h+='<div class="bcp-guide"><p><b>全螢幕也可以，不用先裁。</b>拍到完整裝備視窗即可，辨識不清的格子再自己核對。</p>';
 h+='<div class="bcp-row"><button type="button" class="bcp-btn'+(has?'':' primary')+'" data-ph="file">'+(S?.original?'換一張截圖':'選擇截圖')+'</button><span class="bcp-muted">截圖只在這台裝置辨識，不會上傳</span></div>';
 if(!has)h+='</div>';
 if(st.msg)h+='<p class="bcp-msg" role="status"'+(st.busy?' aria-busy="true"':'')+'>'+esc(st.msg)+'</p>';
 if(st.gate){
  const d=st.gate.detected;
  h+='<div class="bcp-row">'+(d?(st.gate.ask?'<span>切到'+esc(api.core.profiles[d].name)+'？'+esc(WORD.switchNote(api.core.profiles[d].name))+'</span><button type="button" class="bcp-btn primary" data-ph="switchJob">切到'+esc(api.core.profiles[d].name)+'並重新辨識</button><button type="button" class="bcp-btn" data-ph="noSwitch">先不要</button>':
  '<button type="button" class="bcp-btn primary" data-ph="askJob">切到'+esc(api.core.profiles[d].name)+'…</button>'):'<button type="button" class="bcp-btn primary" data-ph="trustJob">確認是'+esc(api.core.profiles[st.job].name)+'，繼續辨識</button>')+'</div>';
 }
 if(has){
  const done=slots().filter(confirmed).length,avg=checkedAverage(),lvl=S.level;
  const cmp=avg==null?'':!lvl?'已核對裝備平均 i'+avg:avg===lvl?'✓ 平均裝等相符 i'+avg:'⚠ 平均裝等不符：已核對 i'+avg+'，截圖 i'+lvl+'，請再看一次';
  h+='<div class="bcp-metrics"><span>已核對 <b>'+done+'／'+slots().length+'</b></span><label>截圖平均裝等 <input type="number" id="bcpLvl" min="1" max="999" inputmode="numeric" placeholder="手填" value="'+(lvl??'')+'"></label>'+
   '<span class="bcp-muted">'+(lvl?(S.levelManual?'手填':'從截圖讀取，可更正'):'讀不到，可手填')+'</span>'+(cmp?'<span class="'+(avg!==lvl&&lvl?'bcp-warn':'bcp-good')+'">'+esc(cmp)+'</span>':'')+'</div>';
  h+='<div class="bcp-work">'+stage()+slotPanel()+'</div>';
  const kept=slots().filter(k=>!confirmed(k)&&api.side(sd)?.pieces?.[k]?.gear).length;
  h+='<div class="bcp-foot"><button type="button" class="bcp-btn primary" data-ph="apply"'+(done?'':' disabled')+'>帶入'+WORD.side(sd)+'（'+done+' 件）</button>'+
   '<span class="bcp-muted">'+(done?(done<slots().length?'沒核對的 '+(slots().length-done)+' 格'+(kept?'維持'+WORD.side(sd)+'原本的裝備':'先空著')+'。':'')+(done<slots().length&&api.side(sd)?'和原本同一件的格子保留魔晶石。':'')+(WORD.undo||''):'先核對至少一格。')+'魔晶石要另外填。</span></div>';
 }
 return h;
}
function render(){
 if(!dlg||!st)return;
 const keep=doc.activeElement?.id,pos=keep==='bcpQ'?doc.activeElement.selectionStart:null;
 dlg.querySelector('#bcpTitle').textContent=WORD.side(st.sd)+'：截圖辨識';
 dlg.querySelector('.bcp-body').innerHTML=body();
 const stg=dlg.querySelector('#bcpStage');if(stg)stg.prepend(shot().ctx.canvas);
 // The open slot cut out of the screenshot, next to its name, so the candidates can be compared without looking away.
 const crop=dlg.querySelector('.bcp-crop'),f=frames()[shot()?.active];
 if(crop&&f){const r=f.pitch*.5,p=crop.getContext('2d');p.imageSmoothingQuality='high';p.drawImage(shot().ctx.canvas,f.x-r,f.y-r,2*r,2*r,0,0,48,48)}
 if(keep==='bcpQ'){const q=dlg.querySelector('#bcpQ');if(q){q.focus();if(pos!=null)q.setSelectionRange(pos,pos)}}
}
function focusHead(){dlg?.querySelector('[data-ph-head]')?.focus({preventScroll:true})}

// ---- actions
function choose(id){
 const S=shot(),f=frames()[S.active],g=gearById(id);
 if(!f||!g||!st.eng.choosePhotoDraft(f,g)){st.msg='沒有帶入這件，請核對部位再選一次。';render();return}
 const wasEditing=st.editing;st.editing=false;st.q='';
 S.active=wasEditing?f.slot:st.eng.nextShotFrame(f.slot);
 st.msg='';render();focusHead();
}
function apply(){
 const sd=st.sd,c=st.ctx,eng=st.eng,accepted=slots().filter(confirmed);if(!accepted.length)return;
 const byId=new Map(c.catalog.map(g=>[g.id,g])),gear=k=>byId.get(eng.draftPhotoGear(k).id);
 if(accepted.some(k=>!gear(k))){say('有裝備不在這個職業的清單裡，沒有帶入。');return}
 const row=k=>({gear:gear(k),choice:'',melds:[]}),cur=host.state()[sd];
 if(!cur||accepted.length===slots().length){
  // A whole set (or an empty side): one step, the page names it 截圖裝備.
  const pieces={};for(const k of accepted)pieces[k]=row(k);
  if(!host.put(sd,pieces,'截圖裝備')){say('沒有帶入，請再試一次。');return}
 }else{
  // Only the checked slots change (one 復原 step); every other slot keeps the gear already there.
  const pieces=host.model.clonePieces(cur.pieces),rows={},dropped=[];for(const k of accepted)delete pieces[k];
  for(const k of accepted){
   const other=c.uniqueRingConflict(k,gear(k),pieces);
   if(other&&!accepted.includes(other)){delete pieces[other];rows[other]=null;dropped.push(other)}
   // The same item already there keeps its materia: the screenshot only says which item it is.
   if(cur.pieces[k]?.gear?.id===gear(k).id){pieces[k]=cur.pieces[k];continue}
   pieces[k]=rows[k]=row(k);
  }
  const changedN=accepted.filter(k=>rows[k]).length;
  if(!changedN&&!dropped.length){say('截圖的裝備和'+WORD.side(sd)+'原本的一樣，沒有變動。');return}
  const kept=slots().filter(k=>!rows[k]&&!dropped.includes(k)&&pieces[k]?.gear).length;
  const msg='已用截圖帶入'+WORD.side(sd)+' '+changedN+' 件'+(kept?'，其他 '+kept+' 格維持原本的裝備':'')+(dropped.length?'；'+dropped.join('、')+'和截圖的戒指重複，已取下':'');
  if(!host.setPieces(sd,rows,msg)){say('截圖的裝備和'+WORD.side(sd)+'原本的一樣，沒有變動。');return}
 }
 dlg.close();
}
function onClick(e){
 const t=e.target;
 if(t.closest('[data-ph-close]')){dlg.close();return}
 const pk=t.closest('[data-ph-pick]');if(pk&&!pk.disabled){choose(+pk.dataset.phPick);return}
 const sl=t.closest('[data-ph-slot]');if(sl){shot().active=sl.dataset.phSlot;st.editing=false;st.q='';render();focusHead();return}
 const b=t.closest('[data-ph]');if(!b)return;
 const a=b.dataset.ph,S=shot();
 if(a==='file')dlg.querySelector('#bcpFile').click();
 if(a==='next'){S.active=st.eng.nextShotFrame(S.active);st.editing=false;st.q='';render();focusHead()}
 if(a==='nextPending'){S.active=st.eng.nextShotFrame(null);render();focusHead()}
 if(a==='edit'){st.editing=true;render();focusHead()}
 if(a==='cancelEdit'){st.editing=false;render();focusHead()}
 if(a==='trustJob'){st.gate=null;finish()}
 if(a==='askJob'){st.gate.ask=true;render();dlg.querySelector('[data-ph=switchJob]')?.focus()}
 if(a==='noSwitch'){st.gate.ask=false;render();dlg.querySelector('[data-ph=askJob]')?.focus()}
 if(a==='switchJob'){
  // The page clears this combination's undo and sends 'bis-compare:context', which reads the same screenshot again.
  const j=st.gate.detected,d=api.duty();
  if(!host.setContext(null,j,'截圖是'+api.core.profiles[j].name+'，已切到 '+api.core.duties[d][0]+'・'+api.core.profiles[j].name))say('切換職業失敗，請到上方改職業。');
 }
 if(a==='apply')apply();
}
function ensure(){
 if(dlg)return;
 if(!doc.getElementById('bcpStyle')){const s=doc.createElement('style');s.id='bcpStyle';s.textContent=CSS;doc.head.append(s)}
 dlg=doc.createElement('dialog');dlg.className='bcp';dlg.setAttribute('aria-labelledby','bcpTitle');
 dlg.innerHTML='<header class="bcp-top"><h2 id="bcpTitle"></h2><button type="button" class="bcp-x" data-ph-close aria-label="關閉截圖辨識">×</button></header><div class="bcp-body"></div><input type="file" id="bcpFile" accept="image/png,image/jpeg,image/webp" hidden>';
 host.mount.append(dlg);
 // The dialog sits inside #bisCompare: keep its clicks and keys away from the page's own handlers.
 for(const t of ['click','input','change','keydown'])dlg.addEventListener(t,e=>e.stopPropagation());
 dlg.addEventListener('click',e=>{if(e.target===dlg){dlg.close();return}onClick(e)});
 dlg.querySelector('#bcpFile').addEventListener('change',e=>{const f=e.target.files?.[0];e.target.value='';if(f)load(f)});
 dlg.addEventListener('input',e=>{
  if(e.target.id==='bcpQ'&&!e.isComposing)findNow(e.target.value);
 });
 // 注音／倉頡: the last input event of a word comes while still composing (skipped above), so the word is read when
 // the composition ends; without this, 「信條」 typed with an input method searched for nothing.
 dlg.addEventListener('compositionend',e=>{if(e.target.id==='bcpQ')findNow(e.target.value)});
 dlg.addEventListener('change',e=>{
  if(e.target.id!=='bcpLvl')return;
  const v=e.target.valueAsNumber,S=shot();if(!S)return;
  S.level=Number.isInteger(v)&&v>0&&v<1000?v:null;S.levelManual=true;render();
 });
 dlg.addEventListener('close',()=>{
  const a=doc.activeElement;
  if(!a||a===doc.body||!a.isConnected||dlg.contains(a))doc.querySelector('[data-menu="'+st?.sd+'"]')?.focus();
 });
}
// A screenshot dropped or pasted on the page: open on that side and read it at once.
function openWith(sd,file){open(sd);load(file)}
// Opened from 換來源 ▾ or an empty side's source card. The last screenshot stays for the same duty and job, so
// closing and reopening (or switching to the other side) does not lose the checked slots.
// slot (我該換什麼's 每一格, 第 12 批): open on that slot of the screenshot still here, to change it.
function open(sd,slot){
 if(!st||st.job!==api.job()||st.duty!==api.duty())st=fresh();
 st.sd=sd;ensure();
 if(slot&&shot()?.frames?.[slot]){shot().active=slot;st.editing=false;st.q=''}
 render();
 if(!dlg.open)dlg.showModal();
 (dlg.querySelector('[data-ph-head]')||dlg.querySelector('[data-ph=file]'))?.focus();
}
host.mount.addEventListener('bis-compare:photo',e=>{const sd=e.detail?.sd;if(sd==='L'||sd==='R')open(sd)});
// Another duty or job: unconfirmed results go. If the screenshot was waiting for this very job, read it again now.
host.mount.addEventListener('bis-compare:context',e=>{
 const again=st?.gate?.detected&&st.gate.detected===e.detail?.job&&st.file?{file:st.file,sd:st.sd}:null;
 st=null;if(dlg?.open)dlg.close();
 if(again){st=fresh();st.sd=again.sd;ensure();render();dlg.showModal();load(again.file,true)}
});
host.enablePhoto('截圖辨識');

const CSS=`
.bcp{width:min(1000px,96vw);max-height:92vh;padding:0;border:1px solid var(--line,#8886);border-radius:12px;background:var(--panel,Canvas);color:var(--fg,CanvasText);
 font:15px/1.6 "Noto Sans TC","Microsoft JhengHei",system-ui,sans-serif;--bcp-accent:var(--accent,#0e7490);--bcp-muted:color-mix(in srgb,var(--muted,var(--fg,CanvasText)) 85%,var(--fg,CanvasText))}
.bcp::backdrop{background:#0008}
.bcp *{box-sizing:border-box}
.bcp :is(button,input,summary):focus-visible{outline:2px solid var(--bcp-accent);outline-offset:2px}
.bcp button,.bcp input{font:inherit;color:inherit}
.bcp-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 16px;border-bottom:1px solid var(--line,#8886);position:sticky;top:0;background:var(--panel,Canvas);z-index:2}
.bcp-top h2{margin:0;font-size:18px}
.bcp-x{min-width:44px;min-height:44px;border:1px solid var(--line,#8886);border-radius:8px;background:var(--chip,transparent);font-size:20px;cursor:pointer}
.bcp-body{padding:12px 16px 16px;display:grid;gap:10px}
.bcp-guide p{margin:0 0 8px}
.bcp-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.bcp-btn{min-height:44px;padding:0 14px;border-radius:8px;border:1px solid var(--line,#8886);background:var(--chip,transparent);cursor:pointer;font-size:14px}
.bcp-btn.primary{background:var(--solid-bg,var(--bcp-accent));color:var(--solid-fg,var(--bg,#fff))!important;border-color:transparent;font-weight:700}/* the host page's main-button colours; !important because the host sets every button's text colour by id */
.bcp-btn:disabled{opacity:.55;cursor:not-allowed}
.bcp-muted{color:var(--bcp-muted);font-size:13px}
.bcp-msg{margin:0;padding:8px 10px;border-radius:8px;background:var(--chip,#8881)}
.bcp-metrics{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center;font-size:14px}
.bcp-metrics input{width:5.5em;min-height:36px;padding:0 6px;border:1px solid var(--line,#8886);border-radius:6px;background:var(--chip,transparent)}
.bcp-good{color:light-dark(#11613e,#a0f3c5)}.bcp-warn{color:light-dark(#744900,#ffd581);font-weight:700}
.bcp-work{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,380px);gap:14px;align-items:start}
.bcp-stage{position:relative;width:100%;max-height:70vh;max-width:calc(70vh * 1.2)}
.bcp-stage canvas{display:block;width:100%;height:100%;border-radius:6px}
.bcp-frame{position:absolute;border:2px solid #f6ae2d;border-radius:4px;background:transparent;cursor:pointer;padding:0;min-width:0}
.bcp-frame span{position:absolute;right:-8px;top:-10px;min-width:20px;height:20px;border-radius:10px;background:#f6ae2d;color:#142033;font:700 12px/20px system-ui;text-align:center}
.bcp-frame.ok{border-color:#3fbf7f}.bcp-frame.ok span{background:#3fbf7f}
.bcp-frame.on{border-width:3px;box-shadow:0 0 0 3px #fff9}
.bcp-slot{display:grid;gap:8px;align-content:start}
.bcp-hd{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.bcp-hd h3{margin:0;font-size:17px}
.bcp-hl{display:flex;align-items:center;gap:10px}.bcp-crop{width:48px;height:48px;border-radius:6px;border:2px solid #f6ae2d}
.bcp-ok,.bcp-done{margin:0;font-weight:700;color:light-dark(#11613e,#a0f3c5)}
.bcp-note{margin:0;font-size:13px;color:var(--bcp-muted);display:flex;flex-wrap:wrap;gap:4px 10px}.bcp-note b{color:var(--fg,CanvasText)}
.bcp-list{display:grid;gap:6px}
.bcp-pick{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:8px;align-items:center;text-align:left;min-height:48px;padding:6px 8px;border:1px solid var(--line,#8886);border-radius:8px;background:var(--chip,transparent);cursor:pointer;width:100%}
.bcp-pick:hover:not(:disabled){border-color:var(--bcp-accent)}
.bcp-pick:disabled{opacity:.55;cursor:not-allowed}
.bcp-pt{display:grid;min-width:0}.bcp-pt b{font-size:14px;overflow-wrap:anywhere}.bcp-pt small{color:var(--bcp-muted);font-size:12.5px}
.bcp-ic{width:32px;height:32px;border-radius:4px;display:inline-grid;place-items:center;background:#8883;font-size:13px}
.bcp-score{display:grid;justify-items:end;font-size:12.5px;font-weight:700}
.bcp-meter{display:block;width:56px;height:5px;border-radius:3px;background:#8884;overflow:hidden}.bcp-meter span{display:block;height:100%;background:var(--bcp-accent)}
.bcp-same{border:1px solid var(--line,#8886);border-radius:8px;padding:4px 6px}
.bcp-same summary{display:grid;grid-template-columns:32px minmax(0,1fr) auto;gap:8px;align-items:center;cursor:pointer;min-height:44px}
.bcp-same .bcp-pick{margin-top:6px}
.bcp-pair{display:grid;gap:4px}
.bcp-find summary{cursor:pointer;min-height:36px;display:flex;align-items:center;font-size:14px}
.bcp-find label{display:grid;gap:4px;font-size:13px}
.bcp-find input{min-height:38px;padding:0 8px;border:1px solid var(--line,#8886);border-radius:6px;background:var(--chip,transparent)}
.bcp-foot{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;border-top:1px solid var(--line,#8886);padding-top:10px;position:sticky;bottom:0;background:var(--panel,Canvas)}
@media (max-width:720px){.bcp-work{grid-template-columns:1fr}.bcp-slot{order:-1}.bcp-stage{max-width:min(100%,300px);margin:0 auto}.bcp-body{padding:10px 12px 12px}}
`;
// state() is for the parity check (tools/bis-compare-photo-parity.mjs): the engine and where the panel is.
root.BisComparePhoto={VERSION,open,openWith,state:()=>st&&{eng:st.eng,job:st.job,sd:st.sd,msg:st.msg,busy:st.busy,gate:st.gate,layout:st.layout}};
})(typeof window!=='undefined'?window:globalThis);
