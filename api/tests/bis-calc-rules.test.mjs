// The site owner's rules for 畢業, 平衡, 開荒 and what each wears without the relic (2026-12-25), on every out file of
// tools/bis-calc (BIS_CALC_OUT: another folder). tools/bis-calc/rules.mjs judges by the gear's own names and ids.
// - The names and ids listed there agree with bis-core's sources and the search's own idea of a savage piece, for every
//   verified item of every job: a new tier or weapon that is not listed fails here.
// - Every rule catches a set that breaks it on purpose (a real set of the paladin samples with one piece changed).
// - Which of several sets a version takes, on made-up rows, and how hard a source is.
import assert from 'node:assert/strict';
import {existsSync,readdirSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {balancedFloor,loadSite,acquire,candidates,isUltimate as engineUltimate,pieceLevel,take,VERSIONS} from '../../tools/bis-calc/engine.mjs';
import {isTierUpgrade,breaches,isSavage,isUltimate,isRelicWeapon,isFieldGear,isGone} from '../../tools/bis-calc/rules.mjs';

const {core}=loadSite();
// 1. The lists.
const seen={savage:0,ultimate:0,relic:0,field:0},off=[];
for(const duty of Object.keys(core.duties))for(const job of Object.keys(core.profiles)){
 const ctx=core.context({duty,job,meal:null});
 for(const g of ctx.catalog){
  if(!core.verifiedTwGear(g)||g.simulated)continue;
  const type=ctx.itemRoute(g).type;
  for(const [what,byList,bySource] of [['savage',isSavage(g),acquire(core,ctx,g).kind==='savage'],['ultimate',isUltimate(g),engineUltimate(ctx,duty,g)],
   ['relic',isRelicWeapon(g),type==='relic'||!!g.custom],['field',isFieldGear(g),type==='field']]){
   if(byList!==bySource&&!(type==='unknown'&&isGone(ctx,g)))off.push(`${duty} ${job} ${g.en} (${g.id}): ${what} list ${byList}, source ${type} ${bySource}`);
   if(byList)seen[what]++;
  }
 }
 for(const version of Object.keys(VERSIONS))for(const g of candidates(core,ctx,duty,VERSIONS[version])){
  if(isFieldGear(g)||isGone(ctx,g)||version!=='graduation'&&isUltimate(g)||version==='progression'&&(isSavage(g)||isTierUpgrade(duty,g)))off.push(`${duty} ${job} ${version} pool: ${g.en}`);
 }
}
assert.deepEqual(off.slice(0,20),[],`${off.length} items judged two ways`);
for(const [what,n] of Object.entries(seen))assert.ok(n>50,`${what}: only ${n} seen`);

// 2. Which set is taken.
{
 const R=(score,savage,cost)=>({score,savage,cost}),got=(v,rows,floor)=>take(v,rows,floor).score;
 assert.equal(got('graduation',[R(100,4,30),R(99.9,0,1)]),100,'畢業: the strongest');
 assert.equal(got('balanced',[R(100,4,30),R(99.8,1,29),R(99.7,2,20)],99.5),99.8,'平衡: fewer savage pieces before easier ones');
 assert.equal(got('balanced',[R(99.9,1,29),R(99.6,1,25),R(99.4,0,10)],99.5),99.6,'平衡: the same count, the easier; none under the floor');
 assert.equal(got('progression',[R(99.9,0,3),R(99.6,0,2),R(99.7,0,2)],99.5),99.7,'開荒: the fewest weeks, then the stronger');
 // 平衡: the floor is 0.5% under 畢業 (or the strongest without an ultimate weapon), or 開荒 when that is higher.
 assert.deepEqual([balancedFloor(100,100,99),balancedFloor(100,100,99.8),balancedFloor(100,98,97),balancedFloor(100,98,97.9),balancedFloor(100,100,null)].map(x=>+x.toFixed(4)),[99.5,99.8,97.51,97.9,99.5]);
 const ctx=core.context({duty:'top',job:'PLD',meal:null}),level=en=>{const g=ctx.catalog.find(x=>x.en===en);assert.ok(g,en);return pieceLevel(core,ctx,g)};
 for(const [en,n] of [['Augmented Historia Helm of Fending',2],['Augmented Historia Ring of Fending',2],['Augmented Historia Sword',5],['Augmented Historia Hoplon',5],['Augmented Quetzalli Longsword',2],['Augmented Quetzalli Helm of Fending',2],['Anabaseios Face Guard of Fending',3],["War Cloud's Helm of Fending",3],['Clouddark Helm of Fending',4]])
  assert.equal(level(en),n,`${en}: level`);
 const kinds=new Set(ctx.catalog.filter(g=>core.verifiedTwGear(g)).map(g=>ctx.itemRoute(g).type+(isSavage(g)?' savage ':' ')+pieceLevel(core,ctx,g)));
 assert.ok(kinds.has('upgrade savage 5')&&kinds.has('upgrade 2')&&kinds.has('oldraid savage 5')&&kinds.has('oldraid 3')&&!kinds.has('oldraid 5'),[...kinds].join());
}

// 開荒 of a savage duty has the tomestone gear of its tier in its pool, but not upgraded; the other sets and duties have it.
{
 const has=(duty,version,re)=>candidates(core,core.context({duty,job:'PLD',meal:null}),duty,VERSIONS[version]).some(g=>re.test(g.en||''));
 assert.ok(has('cruiser','progression',/^Historia /)&&!has('cruiser','progression',/^Augmented Historia /));
 for(const [duty,version] of [['cruiser','balanced'],['cruiser','graduation'],['fru','progression'],['top','progression']])assert.ok(has(duty,version,/^Augmented Historia /),duty+' '+version);
}

// 3. Each rule catches its breach.
const good=JSON.parse(readFileSync(new URL('./fixtures/bis-calc-rules.json',import.meta.url),'utf8'));
assert.deepEqual(good.flatMap(o=>breaches(core,o)),[],'the samples keep every rule');
const of=duty=>{const o=structuredClone(good.find(x=>x.duty===duty));return {o,t:o.jobs.PLD.tiers[0],ctx:core.context({duty,job:'PLD',meal:null})}};
const wear=(ctx,build,test)=>{
 for(const p of build.p){const slot=ctx.slots[p[0]].replace(/[左右]戒/,'戒指'),g=ctx.catalog.find(x=>x.slot===slot&&core.verifiedTwGear(x)&&test(x));if(g){p[1]=g.id;return}}
 throw new Error('no such piece');
};
const broken=(rule,duty,change)=>{const x=of(duty);change(x.t,x.ctx);const list=breaches(core,x.o);assert.ok(list.some(b=>b.rule===rule),`${rule} is caught: ${JSON.stringify(list)}`)};
for(const v of ['graduation','balanced','progression'])for(const at of [t=>t[v].build,t=>t[v].noRelic.build]){
 broken('獨立地圖或深層迷宮','uwu',(t,c)=>wear(c,at(t),isFieldGear));
 broken('獨立地圖或深層迷宮','uwu',(t,c)=>wear(c,at(t),g=>g.slot!=='武器'&&isFieldGear(g)));
 broken('已換不到或來源待核對','uwu',(t,c)=>wear(c,at(t),g=>isGone(c,g)));
 if(v!=='graduation')broken('用了絕本武器','uwu',(t,c)=>wear(c,at(t),isUltimate));
 if(v!=='graduation')broken('用了絕本武器','fru',(t,c)=>{if(!at(t))throw new Error('fru: no stand-in');wear(c,at(t),g=>c.requiresThisClear(g,'fru'))});
 if(v==='progression')broken('開荒用了零式','uwu',(t,c)=>wear(c,at(t),isSavage));
}
broken('替代套還是光武','uwu',(t,c)=>wear(c,t.balanced.noRelic.build,isRelicWeapon));
broken('替代套 GCD 不同','uwu',t=>{t.balanced.noRelic.gcd='2.45'});
broken('有光武卻沒有替代套','uwu',t=>{delete t.balanced.noRelic});
broken('畢業不是最強','uwu',t=>{t.graduation.score=t.balanced.score-.01});
broken('開荒離最強開荒超過 0.5%','uwu',t=>{t.progression.best=t.progression.score*1.006});
broken('平衡離得太遠','uwu',t=>{t.balanced.score=t.graduation.score*.99});
broken('平衡的零式可以更少','uwu',(t,c)=>wear(c,t.balanced.build,isSavage));
broken('畢業不是最強','uwu',t=>{t.graduation.noRelic.score=t.balanced.noRelic.score-.01});
broken('平衡離得太遠','uwu',t=>{t.balanced.noRelic.score=t.graduation.noRelic.score*.98;t.balanced.noRelic.noUltimate=t.graduation.noRelic.score*.999});
broken('平衡的零式可以更少','uwu',(t,c)=>wear(c,t.balanced.noRelic.build,isSavage));
broken('開荒離最強開荒超過 0.5%','uwu',t=>{t.progression.noRelic.best=t.progression.noRelic.score*1.006});
broken('平衡比開荒弱','uwu',t=>{t.balanced.score=t.progression.score-.001});
broken('平衡比開荒弱','uwu',t=>{t.balanced.noRelic.score=t.progression.noRelic.score-.001});
for(const at of [t=>t.progression.build,t=>t.progression.noRelic.build])for(const slot of ['頭','耳環'])broken('零式開荒用了同層強化神典石裝','cruiser',(t,c)=>wear(c,at(t),g=>g.slot===slot&&/^Augmented Historia /.test(g.en||'')));
broken('零式件數記錯','uwu',t=>{t.balanced.savage++});

// 4. The written sets.
const dir=process.env.BIS_CALC_OUT?pathToFileURL(resolve(process.env.BIS_CALC_OUT)+'/'):new URL('../../tools/bis-calc/out/',import.meta.url);
const files=existsSync(dir)?readdirSync(dir).filter(f=>/^[a-z]+\.json$/.test(f)):[];let n=0;const list=[],by=new Map();
for(const f of files){const o=JSON.parse(readFileSync(new URL(f,dir),'utf8'));n+=Object.values(o.jobs).reduce((a,j)=>a+3*j.tiers.filter(t=>!t.unreachable).length,0);list.push(...breaches(core,o))}
for(const b of list)by.set(b.rule,(by.get(b.rule)||0)+1);
assert.equal(list.length,0,`${list.length} breaches in ${n} sets: ${[...by].map(([r,c])=>r+' '+c).join('、')}\n${list.slice(0,8).map(b=>b.rule+'：'+b.where+' '+b.what).join('\n')}\n(all: node tools/bis-calc/rules.mjs)`);
console.log(`bis-calc rules: ${files.length} output files, ${n} sets keep every rule; the lists agree with the sources; each rule catches its breach`);
