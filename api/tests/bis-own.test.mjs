// 本站建議配裝 (bis-own.js and bis-own/<duty>.<hash>.json, packed by tools/bis-own-pack.mjs): every set the page can offer is read back the way
// bis-compare.js reads it (hydrateBuild), fills every slot, and sits at the GCD of its row (no meal, as it was worked out);
// 畢業 is the best of the three in its row; a job is "ok" only when nothing in why says otherwise.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {needsSavage} from '../../tools/bis-own-rule.mjs';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8');
const raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>JSON.parse(raw[id]);
const sandbox={TextEncoder,TextDecoder,btoa,atob,Intl,URL};
sandbox.window=sandbox;
sandbox.location={search:''};sandbox.localStorage={getItem:()=>null};
for(const f of ['bis-core.js','bis-compare.js','bis-own.js'])runInNewContext(readFileSync(new URL(f,root),'utf8'),sandbox,{filename:f});
const data={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
const core=sandbox.BisCore.create(data),M=sandbox.BisCompareModel.create(core,data);
const own=sandbox.RNBisOwn;
// bis-own.js lists one file per duty (read by the page when that duty is open); every listed file is there, named by
// its content's hash, and nothing else is in bis-own/.
const files=readdirSync(new URL('bis-own/',root)).filter(f=>f.endsWith('.json')).sort();
assert.deepEqual(files,Object.values(own.has).sort(),'bis-own/ holds exactly the files bis-own.js lists');
for(const [d,f] of Object.entries(own.has)){
 const body=readFileSync(new URL('bis-own/'+f,root),'utf8');
 assert.equal(f,d+'.'+createHash('sha256').update(body).digest('hex').slice(0,10)+'.json',f+': named by its content');
 own.duties[d]=JSON.parse(body);
}
assert.ok(Object.keys(own.has).length>=3,'duties with 本站建議配裝: '+Object.keys(own.has));

assert.equal(own.tv,core.TC_PATCH,'bis-own.js is for the 繁中服 version the page shows');
let sets=0,jobs=0,fed=0,progSavage=0;
for(const [d,dd] of Object.entries(own.duties)){
 assert.ok(core.duties[d],d+': a duty the page knows');
 for(const [j,o] of Object.entries(dd.jobs)){
  jobs++;
  assert.ok(core.profiles[j],d+' '+j+': a job the page knows');
  assert.equal(o.ok,o.why.length===0&&o.tiers.length>0,d+' '+j+': ok only with nothing against it');
  // The meal the set was worked out with (none: without food) is one the page's food menu offers, and the set is read
  // back with it, as the page shows it with that meal on.
  let meal=null;
  if(o.meal){const mo=M.mealOptions(d,j);meal=[mo.def,...mo.list].find(x=>x&&String(x.id)===String(o.meal.id));
   assert.ok(meal,d+' '+j+': meal '+o.meal.id+' is in the page\'s food menu');fed++;}
  const c=core.context({duty:d,job:j,meal}),mc=M.ctx(d,j,meal);
  for(const t of o.tiers){
   let gs=null;
   for(const v of ['g','p','b']){
    const p=v==='p'?(t.p==='g'?t.g:t.p):v==='b'?t.b:t.g;if(!p)continue;
    const where=d+' '+j+' '+t.gcd+' '+v;
    const h=c.hydrateBuild({v:1,tv:own.tv,d,j,n:'t',g:'author',c:t.gcd,p});
    assert.ok(h&&mc.slots.every(k=>h.pieces[k]?.gear),where+': every slot filled');
    // 開荒 (savage and ultimate alike) is what can be had before any savage clear, and in an ultimate not its own clear
    // reward either, as the page (M.ownWords) and guides.html#bis-calc say. Which piece needs savage is bis-calc's call,
    // packed with the set (tools/bis-own-rule.mjs): the same rule the packer used, not the page's item route.
    if(v==='p'){const kinds=t.p==='g'?t.gk:t.pk;
     assert.ok(Array.isArray(kinds)&&kinds.length===p.length,where+': 開荒 says how each piece is had');
     const bad=p.filter((r,i)=>needsSavage({kind:kinds[i][2]})||c.requiresThisClear(h.pieces[mc.slots[r[0]]]?.gear,d)).map(r=>r[1]);
     assert.deepEqual([...bad],[],where+': 開荒 uses no gear that needs the savage or this duty\'s clear');progSavage++;}
    const m=M.metrics(mc,M.wearable(mc,h.pieces),meal);
    assert.equal(m.gcd.toFixed(2),t.gcd,where+': at its row\'s GCD');
    // The page scores the set it read back as the search did (relic substats, melds and sync all came through).
    if(v==='g'){gs=m.score;assert.ok(Math.abs(m.score/t.gs-1)<1e-6,where+': page score '+m.score+' is the packed '+t.gs);}
    else assert.ok(Math.abs((m.score/gs-1)*100-(v==='p'?(t.p==='g'?0:t.ps):t.bs))<0.006,where+': gap to 畢業 as packed');
    sets++;
   }
   if(t.ps!=null)assert.ok(t.ps<=0.005,d+' '+j+' '+t.gcd+': 開荒 is not better than 畢業');
   if(t.bs!=null)assert.ok(t.bs<=0&&t.bs>=-0.5,d+' '+j+' '+t.gcd+': 平衡 within 0.5% of 畢業');
  }
  if(o.base)assert.ok(o.tiers.some(t=>t.gcd===o.base)||!o.ok,d+' '+j+': the first set\'s GCD has a row');
 }
}
assert.ok(jobs>=60&&sets>=300,'cases: '+JSON.stringify({jobs,sets}));
// The page that explains it (guides.html#bis-calc) says the same about food as the files.
const guide=readFileSync(new URL('guides.html',root),'utf8').match(/<section id="bis-calc">[\s\S]*?<\/section>/)?.[0]||'';
assert.ok(guide,'guides.html#bis-calc is there');
assert.equal(/不含食物/.test(guide),fed===0,'guides.html#bis-calc: 不含食物 only while no job has a meal ('+fed+' do)');
// …and the same about the three kinds as the page: M.ownWords is the one wording (站主 2026-12-23). Each kind's line, for
// a savage tier and an ultimate, is in the guide's line for that kind; 配裝比較 reads it (no words of its own for them);
// 配裝來源 reads it too, or at least never writes them another way (就能 for 也能).
const kinds={savage:Object.keys(core.duties).find(d=>core.duties[d][2]==null),ultimate:Object.keys(core.duties).find(d=>core.duties[d][2]!=null)};
for(const [kind,d] of Object.entries(kinds)){
 const w=M.ownWords(d);
 for(const v of ['g','b','p']){
  const li=guide.match(new RegExp('<li><b>'+w[v].name+'</b>[\\s\\S]*?</li>'))?.[0]||'';
  assert.ok(li.includes(w[v].line),'guides.html#bis-calc '+w[v].name+' says 「'+w[v].line+'」 as M.ownWords does for '+kind+' ('+d+'): '+li.replace(/<[^>]+>/g,''));
 }
}
const cmpSrc0=readFileSync(new URL('bis-compare.js',root),'utf8'),srcPage0=readFileSync(new URL('bis-sources.js',root),'utf8');
// 畢業 leaves out field-map armour and accessories (站主 2026-12-25): its line says so, and single hits are compared at
// the same GCD — never called the strongest or the highest DPS, on the pages or in the guide.
{const g=M.ownWords(kinds.savage).g.line;assert.ok(/獨立地圖/.test(g)&&/同 GCD 單擊/.test(g),'畢業 says 同 GCD 單擊 and that field-map gear is left out: '+g);
 for(const [n,t] of [['guides.html',guide],['bis-compare.js',cmpSrc0],['bis-sources.js',srcPage0]])assert.ok(!/素質最強|DPS ?最高/.test(t),n+' calls a set the strongest or the highest DPS')}
assert.ok(M.ownWords(kinds.ultimate).p.line.includes('通關獎勵')&&!M.ownWords(kinds.savage).p.line.includes('通關獎勵'),'開荒 names the clear reward for an ultimate only');
{const m={name:'測試餐'};assert.equal(M.ownWords(kinds.savage,m).food,'含測試餐算');assert.equal(M.ownWords(kinds.savage,null).food,'')}
const cmpSrc=cmpSrc0,pageSrc=cmpSrc.slice(cmpSrc.indexOf('// ---------------------------------------------------------------- page'));
for(const x of ['拿得到的都用上','和畢業差 0.5% 內','就能湊齊'])assert.ok(!pageSrc.includes(x),'逐格比較 writes 「'+x+'」 itself: read M.ownWords');
const srcPage=srcPage0;
assert.ok(!/就能湊齊/.test(srcPage),'BiS 推薦 writes 就能湊齊: M.ownWords says 也能');
if(/ownWords/.test(srcPage))for(const x of ['拿得到的都用上','和畢業差 0.5% 內'])assert.ok(!srcPage.includes(x),'BiS 推薦 reads M.ownWords but still writes 「'+x+'」');
console.log('bis-own: ok ('+jobs+' jobs, '+sets+' sets read back at their GCD; '+fed+' with a meal; '+progSavage+' 開荒 sets without savage gear; guide and pages say the same about the three kinds)');
