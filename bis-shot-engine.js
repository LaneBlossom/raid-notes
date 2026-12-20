// 自動產生，請勿手改：node tools/extract-shot-engine.mjs（來源：bis-check.html 的截圖辨識）。
// v2 比較器用的截圖辨識。函式內容和 bis-check.html 逐字相同，辨識結果因此和現行版一致；
// 需要的 v1 全域值由 host 提供（見 bis-compare-photo.js）。
(function(root){
'use strict';
const VERSION='2';
function createShotEngine(host){
const {document,gearJob,C,gearKind,slotOrder,gearGroups,meldData,iconIdsFor,localIcons,actualPieceFilter,uniqueRingConflict,
 itemLevelSlotWeight,profileBucket,urlArgs,showMarkers,photoStep,drawShotFrames,drawPhotoSide,photoSide}=host;
const window=host.window||root;
const shotState={anchors:[],img:null,templates:null,pad:null,ctx:null};
const rightColumnOffsets=()=>gearJob==='PLD'?[0]:[0,1];
const rightYFits=(left,right,pitch,tol)=>rightColumnOffsets().some(o=>Math.abs(right-left-pitch*o)<=tol);
function sampleIcon(ctx,x,y,size){
 const n=8;const crop=ctx.__scratch||(ctx.__scratch=document.createElement('canvas'));
 crop.width=n;crop.height=n;
 const p=crop.getContext('2d',{willReadFrequently:true});p.imageSmoothingEnabled=true;
 const inset=.13*size,inner=.74*size;
 p.drawImage(ctx.canvas,x-size/2+inset,y-size/2+inset,inner,inner,0,0,n,n);
 return p.getImageData(0,0,n,n).data;
}
function iconDistance(a,b){
 let diff=0,channels=0;
 for(let i=0;i<a.length;i+=4){if(a[i+3]<220||b[i+3]<220)continue;channels+=3;diff+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);}
 return channels>=75?diff/channels:Infinity;
}
const SHOT_SCORE_AUTO=88;
let shotIndexPromise=null;
function shotIndex(){
 if(window.RNIconMatch)return Promise.resolve(window.RNIconMatch);
 if(!shotIndexPromise)shotIndexPromise=new Promise((resolve,reject)=>{
  const js=document.createElement('script');js.src='bis-icon-match.js?v=1';
  js.onload=()=>window.RNIconMatch?resolve(window.RNIconMatch):reject(new Error('圖示索引讀取失敗'));
  js.onerror=()=>reject(new Error('圖示索引讀取失敗'));
  document.head.append(js);
 }).catch(e=>{shotIndexPromise=null;throw e;});
 return shotIndexPromise;
}
function shortIconSignature(rgba){
 if(rgba._rnSignature)return rgba._rnSignature;
 const y=new Int16Array(64);let r=0,g=0,b=0,yy=0,ys=0,h=0,v=0;
 for(let i=0;i<64;i++){const a=i*4,u=rgba[a],w=rgba[a+1],z=rgba[a+2];r+=u;g+=w;b+=z;y[i]=u*3+w*6+z;yy+=y[i];ys+=y[i]*y[i];}
 for(let i=0;i<7;i++)for(let j=0;j<4;j++){
  const vi=i*4+j;
  if(y[j*16+i+1]-y[j*16+i]>18)h|=1<<(j*7+i);
  if(y[(i+1)*8+j*2]-y[i*8+j*2]>18)v|=1<<vi;
 }
 return rgba._rnSignature=[h,v,r/64,g/64,b/64,Math.sqrt(Math.max(0,ys/64-(yy/64)**2))/10];
}
function bitsIn(n){n=n-((n>>>1)&0x55555555);n=(n&0x33333333)+((n>>>2)&0x33333333);return (((n+(n>>>4))&0x0f0f0f0f)*0x01010101)>>>24;}
function sketchDistance(a,rgba){
 const b=shortIconSignature(rgba);
 const tone=(Math.abs(a[2]-b[2])+Math.abs(a[3]-b[3])+Math.abs(a[4]-b[4]))/3;
 return (bitsIn(a[0]^b[0])+bitsIn(a[1]^b[1]))*.95+tone*.37+Math.abs(a[5]-b[5])*.20;
}
const shotArtKey=g=>shotState.fingerprints?String(iconIdsFor(g)||''):localIcons[g.id]?.join(',');
function compareShot(kind,samples,allowed=null){
 if(shotState.fingerprints&&samples.length===1&&!allowed){
  shortIconSignature(samples[0]);let best=null,score=Infinity;
  for(const entry of shotState.templates?.get(kind)||[]){
   const d=sketchDistance(entry.sig,samples[0]);
   if(d<score){score=d;best=entry;}
  }
  return {hits:score<=40?best?.items||[]:[],best:null,score};
 }
 const candidates=shotState.templates?.get(kind)||[];
 const ranks=[];
 for(const c of candidates){
  const items=allowed?c.items.filter(allowed):c.items;if(!items.length)continue;
  const d=Math.min(...samples.map(sample=>c.sig?sketchDistance(c.sig,sample):iconDistance(c.rgb,sample)));
  if(Number.isFinite(d))ranks.push({...c,items,d});
 }
 ranks.sort((a,b)=>a.d-b.d);
 if(!ranks.length)return {hits:[],best:null};
 const first=ranks[0],second=ranks[1];
 const ranked=ranks.filter(r=>r.d<=Math.min(40,first.d+8)).slice(0,3).flatMap(r=>r.items.map(item=>({item,d:r.d}))).slice(0,6);
 const hits=ranked.map(x=>x.item);
 // Shared art never confirms a name. Near matches and weak colour matches require a click.
 const pool=ranks.flatMap(r=>r.items.map(item=>({item,d:r.d}))),unique=first.items.length===1?first.items[0]:null,gap=second?second.d-first.d:Infinity;return {hits,ranked,pool,unique,gap,best:first.d<=29&&gap>=10?unique:null,score:first.d};
}
async function loadShotTemplates(){
 if(shotState.templates)return true;
 const context=profileBucket();
 const node=document.querySelector('#local-icons'),url=node?.dataset.atlas;
 shotState.fingerprints=!(url&&['PLD','DNC'].includes(gearJob));
 if(shotState.fingerprints){
  const index=await shotIndex();if(context!==profileBucket())return false;
  const slots=new Map();
  for(const g of C){
   const id=iconIdsFor(g),sig=index[id];if(!sig||!shotEligibleTemplate(g,gearJob,g.slot))continue;
   const group=slots.get(g.slot)||new Map();
   if(!group.has(id))group.set(id,{sig,items:[]});
   group.get(id).items.push(g);slots.set(g.slot,group);
  }
  shotState.templates=new Map([...slots].map(([k,m])=>[k,[...m.values()]]));
  return Boolean(shotState.templates.get('武器')?.length);
 }
 const img=new Image();img.src=url;await img.decode();
 const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
 const p=canvas.getContext('2d',{willReadFrequently:true});p.drawImage(img,0,0);
 const slots=new Map();
 for(const g of C){
  const xy=localIcons[g.id];if(!xy||!shotEligibleTemplate(g,gearJob,g.slot))continue;
  const group=slots.get(g.slot)||new Map(),key=xy.join(',');
  if(!group.has(key))group.set(key,{rgb:sampleIcon(p,xy[0]+18,xy[1]+18,36),items:[]});
  group.get(key).items.push(g);slots.set(g.slot,group);
 }
 shotState.templates=new Map([...slots].map(([k,m])=>[k,[...m.values()]]));
 return true;
}
function shotEligibleTemplate(g,job,k){return !!g?.jobs?.includes(job)&&g.slot===gearKind(k)&&actualPieceFilter(g);}
function sampledOptions(k,x,y,pitch,verifyBorderline=false,allowed=null){
 const p=shotState.ctx,j=Math.max(1,pitch*.045);
 const samples=[[0,0],[-j,0],[j,0],[0,-j],[0,j]].flatMap(([dx,dy])=>[.78,.89,.98].map(scale=>
  sampleIcon(p,x+dx,y+dy,pitch*scale)));
 const kind=gearKind(k),res=compareShot(kind,samples,allowed);
 // A single listing is not enough: the icon must be unique in the catalogue, clearly ahead,
 // and remain the same winner under separate crop scales. This never uses average item level.
 if(verifyBorderline&&!res.best&&res.unique&&res.score<=31&&res.gap>=12&&Number.isFinite(res.gap)){
  let matches=0;
  for(let i=0;i<3;i++){
   const r=compareShot(kind,samples.filter((_,index)=>index%3===i),allowed);
   if(r.unique?.id===res.unique.id&&r.score<=34&&r.gap>=8)matches++;
  }
  if(matches>=2)res.best=res.unique;
  res.scalesAgree=matches;
 }
 return res;
}
function layoutCells(a){
 const [weapon,head,feet,rightStart,rightEnd]=a;
 const dp=Math.hypot(feet.x-head.x,feet.y-head.y)/4;
 const result=[{slot:'武器',x:weapon.x,y:weapon.y,pitch:dp}];
 const make=(ks,f,l)=>ks.map((slot,i)=>({slot,x:f.x+(l.x-f.x)*i/(ks.length-1),y:f.y+(l.y-f.y)*i/(ks.length-1),pitch:Math.hypot(l.x-f.x,l.y-f.y)/(ks.length-1)}));
 return result.concat(make(gearGroups[0].slice(1),head,feet),make(gearGroups[1],rightStart,rightEnd));
}
function photoDraftPieces(){return shotState.draft||{}}
function draftPhotoGear(k){return photoDraftPieces()[k]?.gear}
function draftRingConflict(k,g){return uniqueRingConflict(k,g,photoDraftPieces())}
function choosePhotoDraft(f,g){
 if(!shotState.draft||!f||!g||!slotOrder.includes(f.slot)||g.slot!==gearKind(f.slot)||draftRingConflict(f.slot,g))return false;
 const pieces=photoDraftPieces(),old=pieces[f.slot];
 if(old?.gear.id!==g.id)pieces[f.slot]={gear:g,choice:''};
 f.id=g.id;return true;
}
function shotCellVisible(canvas,{x,y,pitch}){
 const half=pitch*.425;
 return !!canvas&&Number.isFinite(x)&&Number.isFinite(y)&&Number.isFinite(pitch)&&pitch>0&&
   x-half>=0&&y-half>=0&&x+half<=canvas.width&&y+half<=canvas.height;
}
function recognizeCells(cells){
 let added=0,confirmed=0,waiting=0,unresolved=0;
 shotState.frames={};shotState.active=null;shotState.editingConfirmed=false;
 for(const cell of cells){
  const {slot,x,y,pitch}=cell,clipped=!shotCellVisible(shotState.ctx?.canvas,cell);
  const o=clipped?{}:sampledOptions(slot,x,y,pitch,true);
  shotState.frames[slot]={...cell,clipped,ranked:o.ranked||[],pool:o.pool||[],visualBest:o.best,id:null};
 }
 // Do not propagate uncertain matches: only verified, successful picks
 // are counted in subsequent whole-suit bounds.
 for(let pass=0;pass<cells.length;pass++){
  const accepted=Object.values(shotState.frames).filter(f=>!f.id)
   .map(f=>({f,gate:shotAutoCheck(f)})).filter(({gate})=>gate.kind==='ready');
  let made=0;
  for(const {f,gate} of accepted){
   if(gearKind(f.slot)==='戒指'&&meldData[gate.winner.item.id]?.[2]&&accepted.some(other=>other.f!==f&&gearKind(other.f.slot)==='戒指'&&other.gate.winner.item.id===gate.winner.item.id)){f.duplicateRing=true;continue}
   const safe=shotAutoCheck(f);if(safe.kind!=='ready'||safe.winner.item.id!==gate.winner.item.id)continue;
   const id=safe.winner.item.id,old=draftPhotoGear(f.slot);
   if(!old&&choosePhotoDraft(f,safe.winner.item)){added++;made++}
   else if(old?.id===id){confirmed++;f.id=id;made++}
  }
  if(!made)break;
 }
 for(const f of Object.values(shotState.frames))if(!f.id){if(rankShotPicks(f).length)waiting++;else unresolved++}

 shotState.manual=false;shotState.active=nextShotFrame();
 showMarkers();photoStep();
 drawShotFrames();drawPhotoSide();
 if(urlArgs.has('ocrMask'))refineShotFrames();
 return {added,waiting,confirmed,unresolved};
}
function shotFindLayout(ctx){
 const portrait=detectPortrait();
 const regular=findGearWindow(ctx),full=regular||findGearWindow(ctx,null,true)||findSmallWindow(ctx);
 if(portrait&&(!full||shotLayoutsAgree(portrait,full.a)||shotLayoutScore(portrait)<=shotLayoutScore(full.a)))return {layout:portrait};
 return {full,regular:!!regular};
}
function shotLayoutsAgree(a,b){
 const pitch=Math.hypot(b[2].x-b[1].x,b[2].y-b[1].y)/4;
 return a.length===b.length&&a.every((p,i)=>Math.hypot(p.x-b[i].x,p.y-b[i].y)<=pitch*.35);
}
function shotLayoutScore(a){return layoutCells(a).reduce((sum,k)=>sum+Math.min(45,sampledOptions(k.slot,k.x,k.y,k.pitch).score??45),0)}
function detectPortrait(){
 const p=shotState.ctx,w=p.canvas.width,h=p.canvas.height;
 if(h<160||w/h<.59||w/h>1.12)return null;
 // The weapon sits above the armor column; compare several layouts independent of pixel resolution.
 // A portrait preset is accepted only after both columns match several actual item templates.
 const presets=[[.097,.884,.221,.109,.075],[.116,.89,.209,.109,.065],[.106,.892,.217,.109,.071]];
 let model=null;
 for(const [lx,rx,y,pitch,wy] of presets){
  const row=(x,i)=>({x:w*x,y:h*(y+i*pitch)});
  const a=[{x:w*lx,y:h*wy},row(lx,0),row(lx,4),row(rx,0),row(rx,gearGroups[1].length-1)];
  const hits=layoutCells(a).map(k=>sampledOptions(k.slot,k.x,k.y,k.pitch));
  const l=hits.slice(1,6).filter(a=>a.hits.length).length,r=hits.slice(6).filter(a=>a.hits.length).length;
  const score=hits.reduce((sum,h)=>sum+Math.min(45,h.score??45),0);
  if(l>=3&&r>=3&&(!model||score<model.score))model={a,score};
 }
 if(model)return model.a;
 const best=[];
 for(const side of [0,1]){
  let pick=null;
  const keys=side===0?gearGroups[0].slice(1):gearGroups[1];
  for(const fx of side===0?[.075,.098,.115,.14]:[.86,.884,.905,.925])for(const fy of [.193,.208,.222,.237])for(const stride of [.102,.109,.116]){
   const x=w*fx,y=h*fy,pitch=h*stride;
   const probe=[0,2,keys.length-1];
   let error=0,strong=0;
   for(const i of probe){
    const opt=compareShot(gearKind(keys[i]),[sampleIcon(p,x,y+pitch*i,.89*pitch)]);
    error+=Math.min(70,opt.score??70);
    if(opt.score<=33)strong++;
   }
   const cost=error-strong*7;
   if(!pick||cost<pick.cost)pick={x,y,pitch,cost,strong};
  }
  if(!pick||pick.strong<2)return null;
  best.push(pick);
 }
 const [L,R]=best;
 if(!rightYFits(L.y,R.y,L.pitch,h*.08)||Math.abs(L.pitch-R.pitch)>h*.018)return null;
 const wx=L.x;
 let wp=null;
 for(const f of [1.17,1.28,1.37,1.46]){
  const y=L.y-L.pitch*f;if(y<9)continue;
  const res=sampledOptions('武器',wx,y,L.pitch);
  if(!wp||res.score<wp.score)wp={x:wx,y,score:res.score};
 }
 if(!wp)return null;
 return [wp,{x:L.x,y:L.y},{x:L.x,y:L.y+L.pitch*4},{x:R.x,y:R.y},{x:R.x,y:R.y+R.pitch*(gearGroups[1].length-1)}];
}
function gearCrop(a,w,h){
 const [weapon,head,feet,right,ring]=a,p=(feet.y-head.y)/4;
 const x0=Math.max(0,Math.floor(Math.min(weapon.x,head.x,feet.x)-p*.77)),y0=Math.max(0,Math.floor(weapon.y-p*.62));
 const x1=Math.min(w,Math.ceil(Math.max(right.x,ring.x)+p*.77)),y1=Math.min(h,Math.ceil(Math.max(feet.y,ring.y)+p*1.88));
 return {x:x0,y:y0,w:x1-x0,h:y1-y0};
}
function cyanRuns(p,relaxed=false){
 const w=p.canvas.width,h=p.canvas.height,{data}=p.getImageData(0,0,w,h),lines=[],gap=Math.max(5,Math.min(15,Math.round(w/175)));
 for(let y=8;y<h-8;y++){
  let start=-1,end=-1,count=0;
  const save=()=>{
   const span=end-start+1;if(count<(relaxed?7:9)||span<(relaxed?10:15)||span>135||count/span<.31)return;
   const prev=lines.find(o=>Math.abs(o.y-y)<Math.max(4,span*.14)&&Math.abs(o.end-end)<Math.max(4,span*.14)&&Math.abs(o.start-start)<Math.max(4,span*.16));
   if(!prev)lines.push({start,end,count,span,y});else if(span+count*.4>prev.span+prev.count*.4)Object.assign(prev,{start,end,count,span,y});
  };
  for(let x=0,i=y*w*4;x<w;x++,i+=4){
   const r=data[i],g=data[i+1],b=data[i+2];
   if(g<(relaxed?118:160)||b<(relaxed?111:143)||g-r<(relaxed?44:68)||b-r<(relaxed?39:60)||Math.abs(g-b)>73)continue;
   if(start<0||x-end>gap){if(start>=0)save();start=x;count=0}
   end=x;count++;
  }
  if(start>=0)save();
 }
 lines.sort((a,b)=>b.count-a.count);
 return {data,lines};
}
function findGearWindow(p,near=null,relaxed=false){
 const w=p.canvas.width,h=p.canvas.height;if(w<420||h<250)return null;
 const {data,lines}=cyanRuns(p,relaxed),shortlist=[];
 const at=(x,y)=>4*(Math.round(y)*w+Math.round(x));
 const edge=(a,b)=>Math.abs(data[a]-data[b])+Math.abs(data[a+1]-data[b+1])+Math.abs(data[a+2]-data[b+2]);
 // Each slot needs actual icon pixels, not merely a database match to a flat patch.
 const iconEvidence=(x,y,step)=>{
  let vivid=0,bright=0,min=255,max=0;
  for(const dy of [-.32,-.17,0,.17,.32])for(const dx of [-.32,-.17,0,.17,.32]){
   const n=at(x+dx*step,y+dy*step),r=data[n],g=data[n+1],b=data[n+2];
   const hi=Math.max(r,g,b),lo=Math.min(r,g,b),lum=(r+g+b)/3;
   min=Math.min(min,lum);max=Math.max(max,lum);if(hi>=107&&hi-lo>=37)vivid++;
   if(hi>=154)bright++;
  }
  if(bright<3||max-min<47)return 0;
  // Real slots have repeated, straight highlights around the icon; sample all four sides.
  const border=(horizontal,sign)=>{
   let strongest=0;
   for(const radius of [.36,.39,.42,.45,.48]){
    let sum=0;
    for(const q of [-.27,-.14,0,.14,.27]){
     const bx=x+step*(horizontal?q:sign*radius),by=y+step*(horizontal?sign*radius:q);
     sum+=edge(at(bx-(horizontal?0:1.3),by-(horizontal?1.3:0)),at(bx+(horizontal?0:1.3),by+(horizontal?1.3:0)));
    }
    strongest=Math.max(strongest,sum/15);
   }
   return strongest;
  };
  const borders=[border(true,-1),border(true,1),border(false,-1),border(false,1)].sort((a,b)=>b-a);
  if(borders[1]<14||(vivid<4&&borders[2]<23))return 0;
  return Math.min(16,vivid)*2+Math.min(60,borders[0])+Math.min(50,borders[1])+Math.min(45,borders[2]);
 };
 const memo=new Map();
 const ev=(x,y,t)=>{const k=[Math.round(x),Math.round(y),Math.round(t)].join(':');if(!memo.has(k))memo.set(k,iconEvidence(x,y,t));return memo.get(k)};
 for(const line of lines.slice(0,relaxed?105:80))for(const m of (relaxed?[.73,.82,.9,.97,1.03,1.1,1.17,1.23,1.29,1.36,1.43,1.48,1.56,1.63,1.72,1.80,1.94,2.10,2.28]:[.73,.82,.90,.97,1.03,1.10,1.17,1.26,1.36,1.48,1.63,1.80])){
  const span=line.span*m,step=span*.78;if(step<18||step>115)continue;
  for(const sx of (relaxed?[-.21,-.12,0,.12,.23,.34,.46,.56]:[-.12,0,.12]))for(const sy of (relaxed?[-.21,-.13,.02,.12,.18,.24]:[-.13,.02,.17])){
   const right=line.end+span*(.63+sx),left=right-span*4.35,y=line.y+span*(.17+sy),wy=y-step*1.30;
   if(left-step*.57<0||right+step*.57>=w||wy-step*.57<0||y+step*(gearGroups[1].length-.43)>=h)continue;
   if(near&&Math.hypot(left-near[1].x,y-near[1].y)>step*.75)continue;const wl=ev(left,wy,step);if(!wl)continue;
    const l=Array.from({length:5},(_,i)=>ev(left,y+i*step,step));
    if(l.filter(Boolean).length<(relaxed?3:4))continue;
    for(const off of rightColumnOffsets()){
     const ry=y+off*step;if(ry+step*(gearGroups[1].length-.43)>=h)continue;
     const r=Array.from({length:gearGroups[1].length},(_,i)=>ev(right,ry+i*step,step));
     if(r.filter(Boolean).length<(relaxed?3:4))continue;
     const a=[{x:left,y:wy},{x:left,y},{x:left,y:y+step*4},{x:right,y:ry},{x:right,y:ry+step*(gearGroups[1].length-1)}];
     shortlist.push({a,step,geom:[wl,...l,...r].reduce((a,b)=>a+b,0)/(l.length+r.length+1)});
    }
  }
 }
 shortlist.sort((a,b)=>b.geom-a.geom);let best=null;
 const retained=[];for(const q of shortlist){if(retained.some(p=>Math.abs(p.a[1].x-q.a[1].x)<q.step*.11&&Math.abs(p.a[3].x-q.a[3].x)<q.step*.11&&Math.abs(p.a[1].y-q.a[1].y)<q.step*.11&&Math.abs(p.step-q.step)<q.step*.027))continue;retained.push(q);if(retained.length>=(relaxed?105:60))break;}
 for(const pick of (relaxed?retained:shortlist.slice(0,60))){
  const a=pick.a,tests=layoutCells(a).map(k=>shotState.fingerprints?compareShot(gearKind(k.slot),[sampleIcon(p,k.x,k.y,k.pitch*.89)]):sampledOptions(k.slot,k.x,k.y,k.pitch)),left=tests.slice(1,6),right=tests.slice(6);
  const n=t=>t.filter(x=>x.hits.length).length;
  if(n(left)<(relaxed?3:4)||n(right)<(relaxed?3:4)||!tests[0].hits.length)continue;
  const avg=tests.reduce((sum,t)=>sum+Math.min(53,t.score??53),0)/tests.length;
  const score=avg-pick.geom*.30;
  if(!best||score<best.score)best={score,a,...gearCrop(a,w,h)};
 }
 if(!best)return null;
 // Refine the coarse candidate by lining up four sides of each square, not its colourful centre.
 const frame=(x,y,step)=>{
  const maxEdge=(side,horizontal)=>{
   let peak=0;
   for(const r of [.410,.435,.460]){
    let s=0;
    for(const q of [-.28,-.19,-.10,0,.10,.19,.28]){
     const xx=x+step*(horizontal?q:side*r),yy=y+step*(horizontal?side*r:q);
     s+=edge(at(xx-(horizontal?0:1.1),yy-(horizontal?1.1:0)),at(xx+(horizontal?0:1.1),yy+(horizontal?1.1:0)));
    }
    peak=Math.max(peak,s/21);
   }
   return peak;
  };
  const e=[maxEdge(-1,true),maxEdge(1,true),maxEdge(-1,false),maxEdge(1,false)].sort((a,b)=>a-b);
  return e[0]*.9+e[1]+e[2]*.9+e[3]*.45;
 };
 const [weapon,left,last,right]=best.a,step=(last.y-left.y)/4;
 const refine=(start,n)=>{
  let best=null;
  for(const xx of [-.18,-.12,-.06,0,.06,.12,.18])for(const yy of [-.28,-.21,-.14,-.07,0,.07,.14,.21])for(const d of [-.065,-.038,-.014,.009,.034,.06]){
   const x=start.x+xx*step,y=start.y+yy*step,t=step*(1+d);
   if(x<t*.51||x>w-t*.51||y<t*.51||y+t*(n-.49)>=h)continue;
   let score=0;for(let i=0;i<n;i++)score+=frame(x,y+i*t,t);
   if(!best||score>best.score)best={x,y,t,score};
  }
  return best;
 };
 const L=refine(left,5),R=refine(right,gearGroups[1].length);
 if(L&&R&&Math.abs(L.t-R.t)<step*.085&&rightYFits(L.y,R.y,step,step*.22)){
  let wp=weapon,sharp=-Infinity;
  for(const dx of [-.1,-.05,0,.05,.10])for(const dy of [-.20,-.14,-.08,-.02,.04,.10,.16]){
   const x=L.x+dx*L.t,y=L.y+(dy-1.30)*L.t;if(x<L.t*.53||x>=w-L.t*.53||y<L.t*.53||y>=h-L.t*.53)continue;
   const q=frame(x,y,L.t);if(q>sharp){sharp=q;wp={x,y}}
  }
  const a=[wp,{x:L.x,y:L.y},{x:L.x,y:L.y+L.t*4},{x:R.x,y:R.y},{x:R.x,y:R.y+R.t*(gearGroups[1].length-1)}];
  const matches=layoutCells(a).map(k=>shotState.fingerprints?compareShot(gearKind(k.slot),[sampleIcon(p,k.x,k.y,k.pitch*.89)]):sampledOptions(k.slot,k.x,k.y,k.pitch));
  if(matches[0].hits.length&&matches.slice(1,6).filter(z=>z.hits.length).length>=4&&matches.slice(6).filter(z=>z.hits.length).length>=4)return {a,...gearCrop(a,w,h)};
 }
 return relaxed?null:best;
}
function findSmallWindow(ctx){
 const w=ctx.canvas.width,h=ctx.canvas.height,scale=Math.min(1.65,2400/Math.max(w,h));
 if(scale<1.23)return null;
 const canvas=document.createElement('canvas');canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
 const c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(ctx.canvas,0,0,canvas.width,canvas.height);
 let found;const prior=shotState.ctx;
 try{shotState.ctx=c;found=findGearWindow(c)||findGearWindow(c,null,true)}finally{shotState.ctx=prior;}
 if(!found)return null;
 const a=found.a.map(({x,y})=>({x:x*w/canvas.width,y:y*h/canvas.height}));
 return {a,...gearCrop(a,w,h)};
}
function pendingShotFrames(){
 return Object.values(shotState.frames||{}).filter(f=>!f.id||draftPhotoGear(f.slot)?.id!==f.id);
}
function nextShotFrame(after){
 const pending=new Set(pendingShotFrames().map(f=>f.slot)),i=slotOrder.indexOf(after);
 return [...slotOrder.slice(i+1),...slotOrder.slice(0,i+1)].find(k=>pending.has(k))||null;
}
function shotSlotCeiling(k){return k==='武器'||k==='盾牌'?765:760}
function shotLevelWindow(f){
 if(!shotState.level||!f||Object.keys(shotState.frames||{}).length!==slotOrder.length)return null;
 let sum=0,unknown=0,maxOthers=0,steps=0,total=0;
 for(const k of slotOrder){
  const w=itemLevelSlotWeight(k),frame=shotState.frames[k],g=draftPhotoGear(k),limit=shotSlotCeiling(k);
  total+=w;
  const known=k!==f.slot&&frame?.id&&g?.id===frame.id;
  if(known){
   if(g.il>limit)return null;
   sum+=g.il*w;
  }else{
   steps++;unknown+=w;if(k!==f.slot)maxOthers+=w*limit;
  }
 }
 if(!unknown)return null;
 const w=itemLevelSlotWeight(f.slot),cap=shotSlotCeiling(f.slot);
 // The displayed average rounds down. Keep hard bounds within the supported catalog.
 const lower=shotState.level*total,upper=shotState.level*total+total-1;
 if(sum+w*cap+maxOthers<lower||sum>upper)return null;
 const lo=Math.max(1,Math.ceil((lower-sum-maxOthers)/w)),hi=Math.min(cap,Math.floor((upper-sum)/w));
 if(lo>hi)return null;
 return {lo,hi,steps,target:(shotState.level*total-sum)/unknown};
}
function shotLevelOK(g,w){return !w||g.il>=w.lo&&g.il<=w.hi}
function combinedShotScore(d,nudge=0){return d==null?null:Math.max(0,Math.min(100,100*(1-(d+nudge)/255)))}
function shotIconOrder(f){
 const visual=new Map();
 for(const {item,d} of [...(f.pool||[]),...(f.ranked||[])]){
   if(d==null||!Number.isFinite(d))continue;
   if(!visual.has(item.id)||visual.get(item.id).d>d)visual.set(item.id,{item,d});
 }
 return [...visual.values()].sort((a,b)=>a.d-b.d||a.item.id-b.item.id);
}
function shotCandidateGroups(options,artKey=shotArtKey,limit=Infinity){
 const groups=new Map();
 for(const pick of options){
   const art=pick.d==null?'':artKey(pick.item);
   const key=art?'art:'+art:'item:'+pick.item.id;
   if(groups.has(key))groups.get(key).push(pick);
   else if(groups.size<limit)groups.set(key,[pick]);
 }
 return [...groups.values()];
}
function rankShotPicks(f){
 if(f.clipped)return [];
 const w=shotLevelWindow(f);
 // A provably impossible candidate does not belong in the shortlist. Scores remain purely visual.
 const sorted=shotIconOrder(f).filter(x=>shotLevelOK(x.item,w));
 const [first,second]=sorted;
 if(!w&&!shotState.level&&f.pitch<38&&first&&first.d>=29&&second&&second.d-first.d<4)return [];
 const result=first?shotCandidateGroups(sorted.filter(x=>x.d<=Math.min(36,first.d+8)),shotArtKey,6).flat():[];
 const picks=result.map(x=>({...x,score:combinedShotScore(x.d)}));
 if(!picks.length&&w?.steps===1){
   const exact=C.filter(item=>item.slot===gearKind(f.slot)&&shotLevelOK(item,w));
   if(exact.length<=6)return exact.map(item=>({item,d:null,score:null}));
 }
 return picks;
}
const shotShieldBySword=new Map([[38400,38419],[39144,39163],[39920,39939],[40932,40951]]);
function shotPairedShield(f){
 if(gearJob!=='PLD'||f?.slot!=='盾牌')return null;
 const sword=draftPhotoGear('武器'),frame=shotState.frames?.['武器'];
 if(!sword||!frame?.id||frame.id!==sword.id)return null;
 return C.find(g=>g.id===shotShieldBySword.get(sword.id)&&g.slot==='盾牌')||null;
}
function shotAutoCheck(f){
 if(f.clipped)return {kind:'clipped'};
 const options=rankShotPicks(f),winner=options[0],w=shotLevelWindow(f);
 if(!winner||winner.d==null)return {kind:'no-icon',winner};
 const raw=w?shotIconOrder(f)[0]:null;
 if(raw&&!shotLevelOK(raw.item,w))return {kind:'level-conflict',winner};
 const version=shotArtKey(winner.item);
 if(version&&(f.pool||[]).some(v=>v.item.id!==winner.item.id&&shotLevelOK(v.item,w)&&shotArtKey(v.item)===version))
  return {kind:'same-art',winner};
 if(shotState.reviewOnly||shotState.fingerprints)return {kind:'fragile',winner};
 if(Number(winner.score.toFixed(1))<SHOT_SCORE_AUTO)return {kind:'low',winner};
 if(draftRingConflict(f.slot,winner.item))return {kind:'duplicate',winner};
 const current=draftPhotoGear(f.slot);
 if(current&&current.id!==winner.item.id)return {kind:'keep',winner};
 // Re-check the icon with the whole-suit bounds. An impossible item may not
 // block matching, but item level alone cannot turn a low-quality icon into a match.
 let best=f.visualBest;
 if(w&&(!best||!shotLevelOK(best,w)))best=sampledOptions(f.slot,f.x,f.y,f.pitch,true,g=>shotLevelOK(g,w)).best;
 return {kind:best?.id===winner.item.id?'ready':'near',winner,best};
}
function readShotLevel(a){
 const strict=readShotLevelCrop(a);
 if(strict!==null)return strict;
 // Narrow or soft cyan strokes in a small screenshot can split a digit.
 // Try shifted windows, accepting a fallback only when separate windows agree.
 const votes=new Map(),windows=[[.50,.76,.94],[.56,.69,.81],[.51,.54,.71]];
 for(const box of windows){
  const picks=new Set([0,1,2].map(profile=>readShotLevelCrop(a,box,profile)).filter(n=>n!==null));
  if(picks.size!==1)continue;
  const [n]=picks;votes.set(n,(votes.get(n)||0)+1);
 }
 const ranked=[...votes].sort((a,b)=>b[1]-a[1]);
 return ranked[0]?.[1]>=2&&ranked[0][1]>(ranked[1]?.[1]||0)?ranked[0][0]:null;
}
function readShotLevelCrop(a,box=null,profile=0){
 const [,head,feet,right]=a,p=(feet.y-head.y)/4,wide=right.x-head.x,ctx=shotState.ctx;
 if(!ctx||p<=0||wide<=0)return null;
 const [left,top,height]=box||[.53,.61,.72];
 const x=Math.max(0,Math.floor(head.x+wide*left)),y=Math.max(0,Math.floor(head.y-p*top));
 const w=Math.min(ctx.canvas.width-x,Math.ceil(box?right.x-p*.54-x:wide*.39)),h=Math.min(ctx.canvas.height-y,Math.ceil(p*height));
 if(w<23||h<10)return null;
 const data=ctx.getImageData(x,y,w,h).data;
 const cyan=(x,y)=>{
  const p=(y*w+x)*4,r=data[p],g=data[p+1],b=data[p+2];
  const gate=[[141,134,52,46],[120,115,42,37],[156,143,59,52]][profile];
  return g>=gate[0]&&b>=gate[1]&&g-r>=gate[2]&&b-r>=gate[3]&&(!box||Math.abs(g-b)<69);
 };
 const segments=[
  [1,1,1,0,1,1,1],[0,0,1,0,0,1,0],[1,0,1,1,1,0,1],[1,0,1,1,0,1,1],[0,1,1,1,0,1,0],
  [1,1,0,1,0,1,1],[1,1,0,1,1,1,1],[1,0,1,0,0,1,0],[1,1,1,1,1,1,1],[1,1,1,1,0,1,1]
 ];
 const runs=[];let curr=[];
 for(let i=0;i<w;i++){
  if(Array.from({length:h},(_,j)=>cyan(i,j)).some(Boolean))curr.push(i);
  else if(curr.length){runs.push(curr);curr=[]}
 }
 if(curr.length)runs.push(curr);
 const filtered=runs.filter(r=>r.length>=p*(box?.075:.11)&&r.length<=p*.43);
 if(filtered.length!==4)return null;
 let digits='';
 for(const ix of filtered){
  const left=ix[0],dw=ix.length;
  const yy=Array.from({length:h},(_,j)=>j).filter(j=>ix.some(i=>cyan(i,j)));
  if(yy.length<p*(box?.11:.14)||yy.length>p*.39)return null;
  const top=yy[0],dh=yy.at(-1)-top+1;
  const bit=(x,y)=>cyan(left+x,top+y);
  const rh=(lo,hi)=>{
   let m=0;for(let j=Math.floor(dh*lo);j<Math.ceil(dh*hi);j++)m=Math.max(m,ix.filter((_,i)=>bit(i,j)).length/dw);
   return m;
  };
  const rv=(side,lo,hi)=>{
   let hit=0,n=0;for(let j=Math.ceil(dh*lo);j<Math.ceil(dh*hi);j++){n++;for(let k=0;k<Math.max(1,Math.ceil(dw*.23));k++)if(bit(side?dw-1-k:k,j)){hit++;break}}
   return hit/Math.max(1,n);
  };
  const topH=rh(0,.24),mid=rh(.31,.69),bottom=rh(.76,1);
  const ul=rv(0,.14,.37),ur=rv(1,.14,.37),ll=rv(0,.62,.84),lr=rv(1,.62,.84);
  const features=[topH,ul,ur,mid,ll,lr,bottom],bits=features.map((v,i)=>Number(v>=(i===0||i===3||i===6?.61:.60)));
  const center=(lo,hi)=>{
   let sum=0,n=0;for(let j=Math.ceil(dh*lo);j<Math.ceil(dh*hi);j++)for(let i=0;i<dw;i++)if(bit(i,j)){sum+=i;n++}
   return n?sum/n:null;
  };
  const above=box?center(.23,.46):null,below=box?center(.63,.92):null;
  const slant=above!==null&&below!==null&&above-below>=dw*.16;
  const diagonal=topH>.69&&mid<.5&&bottom<.5&&ul<.55&&(lr<.48||slant);
  let d=diagonal?7:segments.findIndex(q=>q.every((v,i)=>v===bits[i]));
  if(d<0&&dw<dh*.6&&ur>.76&&lr>.76)d=1;
  if(d<0&&box){
   const ranked=segments.map((q,n)=>({n,miss:q.filter((v,i)=>v!==bits[i]).length,cost:q.reduce((s,v,i)=>s+(v===bits[i]?0:Math.abs(features[i]-(i===0||i===3||i===6?.61:.60))),0)})).sort((a,b)=>a.miss-b.miss||a.cost-b.cost);
   if(ranked[0].miss===1&&ranked[0].cost<=.17&&(ranked[1].miss>1||ranked[1].cost-ranked[0].cost>.08))d=ranked[0].n;
  }
  if(d<0)return null;digits+=d;
 }
 const n=Number(digits);
 return digits[0]==='0'&&n>=400&&n<=900?n:null;
}
const shotJobGlyphs=Object.entries({"PLD":[0.81,"wYP/////wYPBg8GDwYPBg8GD4YdhhnGOOZwf+AfgAcA="],"WAR":[1.28,"GBg4HHgebDbud8fjwcPAA8ADw8PH4+53fD54HjgcGBg="],"DRK":[0.75,"AYABgBGAH/gH4A/wMYwDwA5wDnAH4APAAYABgAGAAAA="],"GNB":[1,"AwADAw/uPnwwPGB4YPDhwMOARwYODhwMOBx8eH/4w4A="],"WHM":[0.47,"APAAPgcPH88PjwAe8Hw/8APAA8ADwAPAA8ADwAHAAYA="],"SCH":[1.9,"B+Af+B/4HDhOcsZj5mPHY8fjx+PHY+Zn/n9+fnw+OBw="],"AST":[1.22,"B/AD8AAzP54/2DDQMNAw0DDQANAA0DDAcMB/wN+AgAA="],"SGE":[0.85,"AYABwAfgB+Bjxnme+Z9xjjGMEYgaWAmQAYABgAGAAYA="],"MNK":[1.03,"AMABgAOADgAcGDgwcODhwIOHBw4OHBw4AHAA4AGAAwA="],"DRG":[0.65,"DDAMMAwwDDAMMO5/f+4wDjgMHDgOcAwwBiAGYAPAA8A="],"NIN":[1.01,"BAADAAHAAOAP4D/weHBwMPAw8DD4cJzin/yH8AAAAAA="],"SAM":[1.01,"B+AeMDgAcALhguGD88P//8/Pw8dDx2PGIA4AHAR4B+A="],"RPR":[0.85,"AQADAAIABuAH8A44DBhcGN4Y3/Dx4vAcf/B/gEAAQAA="],"VPR":[0.79,"IARgBuAH/D/MM8ZjxmP8Nzw8OBw4HBgcGBgYGAgQCBA="],"BRD":[0.77,"AAd/////AAcQJxsnGycbJxsnGycbJxEnAA5gHD/4D+A="],"MCH":[0.77,"4AB4AD4ATwBzwDzwDzwDjwTPBpwHmAAcAM4AbAA8ABg="],"DNC":[0.81,"AYADwAfgHnh+f8fjxmPGY2AGMAwYGA5wB+ADwAGAAYA="],"BLM":[1,"AAMBhwOeB7YIzBgIPxhznuDOwMTAaMBwwPBgwH+AHwA="],"SMN":[0.9,"wADgAHAAfAA+AzeDO+MY/xgfGA8YDgwcDDwM+H/wf8A="],"RDM":[0.66,"ABAAEAAQABgAOAA4ADgAOBh8DuMNwH+8GbwdiB7gAHg="],"PCT":[1.23,"AAECAwwGGMYwzGccZjjAGMjo3bDJEOMQ4zByYHfAD4A="]}).map(([job,[aspect,b64]])=>[job,aspect,Uint8Array.from(atob(b64),c=>c.charCodeAt(0))]);
function readShotJob(ctx,a){
 const [w,head,feet]=a,p=(feet.y-head.y)/4;
 if(p<22)return null;
 const x=Math.floor(w.x+p*.57),y=Math.floor(w.y-p*.17),r=Math.ceil(w.x+p*1.23),b=Math.ceil(w.y+p*.46);
 if(x<0||y<0||r>ctx.canvas.width||b>ctx.canvas.height)return null;
 const width=r-x,height=b-y,pix=ctx.getImageData(x,y,width,height).data;
 const ink=new Uint8Array(width*height);
 for(let i=0;i<ink.length;i++){
  const [R,G,B]=pix.subarray(i*4,i*4+3);
  ink[i]=R>=135&&G>=106&&R-B>=42&&G-B>=24&&R>=G*.96;
 }
 const best=new Map();
 // Try slightly shorter right/bottom bounds if text, a glow, or another UI edge is adjacent.
 for(const right of [.88,.94,1])for(const bottom of [.90,1]){
  const edgeX=Math.floor(width*right),edgeY=Math.floor(height*bottom);
  let l=edgeX,t=edgeY,hx=-1,hy=-1;
  for(let j=0;j<edgeY;j++)for(let k=0;k<edgeX;k++)if(ink[j*width+k]){
   l=Math.min(l,k);t=Math.min(t,j);hx=Math.max(hx,k);hy=Math.max(hy,j);
  }
  const bw=hx-l+1,bh=hy-t+1;
  if(l<1||t<1||hx>=edgeX-1||hy>=edgeY-1||bw<p*.18||bw>p*.53||bh<p*.22||bh>p*.51)continue;
  const samples=new Uint8Array(256);
  for(let j=0;j<16;j++)for(let k=0;k<16;k++){
   let n=0;
   for(const oy of [.25,.75])for(const ox of [.25,.75]){
    const row=t+Math.min(bh-1,Math.floor((j+oy)*bh/16)),col=l+Math.min(bw-1,Math.floor((k+ox)*bw/16));
    n+=ink[row*width+col];
   }
   samples[j*16+k]=n>=2;
  }
  const count=samples.reduce((sum,n)=>sum+n,0);
  if(count<40||count>211)continue;
  for(const [job,aspect,mask] of shotJobGlyphs){
   let lowest=1;
   for(const dy of [-1,0,1])for(const dx of [-1,0,1]){
    let both=0,either=0;
    for(let j=0;j<16;j++)for(let k=0;k<16;k++){
     const yy=j+dy,xx=k+dx,i=yy*16+xx;
     const m=yy>=0&&yy<16&&xx>=0&&xx<16?(mask[i>>3]>>(7-(i&7)))&1:0,s=samples[j*16+k];
     both+=m&s;either+=m|s;
    }
    lowest=Math.min(lowest,1-both/either);
   }
   const score=lowest+.35*Math.abs(Math.log((bw/bh)/aspect));
   best.set(job,Math.min(best.get(job)??Infinity,score));
  }
 }
 const [top,next]=[...best].sort((a,b)=>a[1]-b[1]);
 return top&&top[1]<=.37&&next[1]-top[1]>=.095?top[0]:null;
}
let shotLoad=0;
function remoteIconURL(id){
 const label=n=>String(n).padStart(6,'0');
 return 'https://v2.xivapi.com/api/asset?path=ui/icon/'+label(Math.floor(id/1000)*1000)+'/'+label(id)+'.tex&format=png';
}
const RN_SHOT_REFINE_SIZE=24;
function shotPreciseWeight(x,y,n){
 const a=(x+.5)/n,b=(y+.5)/n;
 if(a>.78&&b<.61)return 0; // one '+' at top-right and one around the right middle
 if(a<.22&&b>.78)return 0;
 return 1;
}
function shotMaskedCorrelation(a,b,n){
 let w=0,ax=0,bx=0,aa=0,bb=0,ab=0;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const m=shotPreciseWeight(x,y,n),i=y*n+x;if(!m)continue;
  const u=a[i],v=b[i];
  w+=m;ax+=m*u;bx+=m*v;aa+=m*u*u;bb+=m*v*v;ab+=m*u*v;
 }
 const dv=(aa-ax*ax/w)*(bb-bx*bx/w);
 return dv>1e-6?(ab-ax*bx/w)/Math.sqrt(dv):null;
}
function shotPrecisePixels(source,x,y,size,n=RN_SHOT_REFINE_SIZE){
 const canvas=document.createElement('canvas');canvas.width=n;canvas.height=n;
 const p=canvas.getContext('2d',{willReadFrequently:true});
 p.fillStyle='#282828';p.fillRect(0,0,n,n);p.imageSmoothingQuality='high';
 p.drawImage(source,x,y,size,size,0,0,n,n);
 const px=p.getImageData(0,0,n,n).data,out=new Float32Array(n*n);
 for(let i=0;i<out.length;i++)out[i]=.2126*px[i*4]+.7152*px[i*4+1]+.0722*px[i*4+2];
 return out;
}
const shotRefineArtCache=new Map();
const RN_SHOT_REFINE_FETCHES=12,shotRefineQueue=[];let shotRefineFetching=0;
function shotRefineSchedule(slot,task){
 return new Promise((resolve,reject)=>{shotRefineQueue.push({slot,task,resolve,reject});shotRefinePump();});
}
function shotRefinePump(){
 while(shotRefineFetching<RN_SHOT_REFINE_FETCHES&&shotRefineQueue.length){
  const rank=q=>q.slot===shotState.active?-1:q.slot?slotOrder.indexOf(q.slot):slotOrder.length;
  let i=0;for(let j=1;j<shotRefineQueue.length;j++)if(rank(shotRefineQueue[j])<rank(shotRefineQueue[i]))i=j;
  const q=shotRefineQueue.splice(i,1)[0];shotRefineFetching++;
  q.task().then(q.resolve,q.reject).finally(()=>{shotRefineFetching--;shotRefinePump();});
 }
}
async function shotRefineArt(id,retry=false,slot=null){
 if(!shotRefineArtCache.has(id)){
  const p=shotRefineSchedule(slot,async()=>{
   const im=new Image();im.crossOrigin='anonymous';im.referrerPolicy='no-referrer';im.src=remoteIconURL(id);
   await Promise.race([im.decode(),new Promise((_,reject)=>{const timer=setTimeout(()=>reject(new Error('icon timeout')),retry?8000:5000);im.addEventListener('load',()=>clearTimeout(timer),{once:true});im.addEventListener('error',()=>clearTimeout(timer),{once:true});})]);
   const size=Math.min(im.naturalWidth,im.naturalHeight)*.82;
   if(!size)return null;
   return shotPrecisePixels(im,(im.naturalWidth-size)/2,(im.naturalHeight-size)/2,size);
  }).catch(()=>null).then(v=>{if(!v)shotRefineArtCache.delete(id);return v});
  shotRefineArtCache.set(id,p);
 }
 return shotRefineArtCache.get(id);
}
function shotRefineOrdering(options,scores,artKey=shotArtKey){
 if(!scores||options.length<2)return options;
 // If any shortlisted reference art is missing, keep the established order rather than
 // silently promoting the icons we could fetch.
 const best=c=>scores.get(artKey(c.item));
 if(options.some(c=>!Number.isFinite(best(c))))return options;
 return [...options].sort((a,b)=>best(b)-best(a));
}
const RN_SHOT_REFINE_POOL=40,RN_SHOT_REFINE_CLOSE=.02;
function shotRefinePicks(groups,scores,shortlist,artKey=shotArtKey){
 // Any icon the user would have seen without refinement must be scored, or keep the old list.
 if(!scores||shortlist.some(c=>!Number.isFinite(scores.get(artKey(c.item)))))return null;
 const scored=groups.map(group=>({group,ncc:scores.get(artKey(group[0].item))})).filter(x=>Number.isFinite(x.ncc)).sort((a,b)=>b.ncc-a.ncc);
 if(scored.length<2)return null;
 const picks=scored.slice(0,6).flatMap(({group,ncc})=>group.map(c=>({...c,score:Math.max(0,Math.min(100,ncc*100))})));
 return {picks,close:scored[0].ncc-scored[1].ncc<RN_SHOT_REFINE_CLOSE};
}
async function refineShotPreview(f){
 if(!urlArgs.has('ocrMask')||!f||f.clipped||f.id||shotState.manual||f.refining||f.refined)return;
 const source=shotState.ctx?.canvas,refineJob=gearJob;
 if(!source||f.pitch<18){f.refined=new Map();return}
 const w=shotLevelWindow(f);
 const eligible=shotIconOrder(f).filter(c=>shotLevelOK(c.item,w)&&shotEligibleTemplate(c.item,refineJob,f.slot)&&iconIdsFor(c.item));
 const groups=shotCandidateGroups(eligible,shotArtKey,RN_SHOT_REFINE_POOL);
 const shortlist=shotCandidateGroups(rankShotPicks(f)).slice(0,6).map(group=>group[0]).filter(c=>c.d!=null&&shotEligibleTemplate(c.item,refineJob,f.slot)&&iconIdsFor(c.item));
 const raw=groups.map(group=>group[0]);
 if(raw.length<2){f.refined=new Map();return}
 f.refining=true;
 const frames=shotState.frames,run=shotLoad,n=RN_SHOT_REFINE_SIZE,samples=[];
 try{
   const references=await Promise.all(raw.map(c=>shotRefineArt(iconIdsFor(c.item),false,f.slot)));
   const missing=raw.map((c,i)=>references[i]?-1:i).filter(i=>i>=0);
   await Promise.all(missing.map(async i=>{references[i]=await shotRefineArt(iconIdsFor(raw[i].item),true,f.slot)}));
   if(frames!==shotState.frames||run!==shotLoad||refineJob!==gearJob||f.id)return;
   const j=Math.max(1,f.pitch*.045);
   for(const [dx,dy] of [[0,0],[-j,0],[j,0],[0,-j],[0,j]])for(const scale of [.72,.78,.84]){
     const size=f.pitch*scale,x=f.x+dx-size/2,y=f.y+dy-size/2;
     if(x<0||y<0||x+size>source.width||y+size>source.height)continue;
     samples.push(shotPrecisePixels(source,x,y,size,n));
   }
   const scores=new Map();
   for(let i=0;i<raw.length;i++){
     const ref=references[i];if(!ref)continue;
     const valid=samples.map(s=>shotMaskedCorrelation(s,ref,n)).filter(Number.isFinite);
     if(valid.length)scores.set(shotArtKey(raw[i].item),Math.max(...valid));
   }
   f.refined=scores;
   const result=shotRefinePicks(groups,scores,shortlist);
   f.refinedPicks=result?.picks||null;f.refineClose=!!result?.close;
 }catch{f.refined=new Map();}
 finally{f.refining=false;}
 if(frames===shotState.frames&&run===shotLoad&&shotState.active===f.slot&&!f.id){
   // No re-render while the user is searching or has moved focus to a gear choice.
   if(!photoSide.contains(document.activeElement)&&!photoSide.querySelector('.photo-manual-search[open]'))drawPhotoSide();
 }
}
async function refineShotFrames(){
 const frames=shotState.frames,run=shotLoad;
 const order=[shotState.active,...slotOrder].filter((k,i,a)=>k&&a.indexOf(k)===i);
 await Promise.all(order.map(k=>frames?.[k]&&frames===shotState.frames&&run===shotLoad?refineShotPreview(frames[k]):null));
}
function shotRefinePending(f){return !!(f.refining||!f.refined&&!f.id&&!shotState.manual)}
return {shotState,sampleIcon,compareShot,loadShotTemplates,sampledOptions,layoutCells,recognizeCells,detectPortrait,gearCrop,
 findGearWindow,findSmallWindow,shotSlotCeiling,shotLevelWindow,shotLevelOK,shotIconOrder,shotCandidateGroups,rankShotPicks,shotPairedShield,
 shotAutoCheck,readShotLevel,readShotJob,pendingShotFrames,nextShotFrame,choosePhotoDraft,draftPhotoGear,draftRingConflict,SHOT_SCORE_AUTO,
 refineShotFrames,refineShotPreview,shotRefinePending,shotFindLayout};
}
root.RNShotEngine={create:createShotEngine,VERSION};
})(typeof window!=='undefined'?window:globalThis);
