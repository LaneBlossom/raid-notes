// Offline BiS search (tools/bis-calc) and what it wrote to tools/bis-calc/out/.
// - The search's own copy of the single-hit estimate equals bis-core's for every duty x job.
// - Every set in out/<duty>.json reads back through bis-core (hydrateBuild) and, recomputed by bis-core (gearTotals,
//   setMetrics, with the page's default meal for the job, written as its meal), has the recorded score and GCD; it is made under the pinned TC patch (tv), uses only items
//   obtainable on that patch, the progression set never needs the duty's own clear reward nor savage (no savage drop or
//   book gear of any tier, no tomestone gear upgraded with savage materials) and is within 0.5% of the best such set,
//   and the balanced set is within 0.5% of graduation at no higher cost, and never above it (graduation is the best set
//   any run found). Every piece says how it is had (acquire) and every set the weeks of tomestones it needs.
// - Like for like with the site's built-in sets: at the same GCD, a built-in set made only of real pieces this patch
//   allows scores no higher than our graduation set (the best progression set, if it needs no clear reward nor savage). A gap means the search
//   left out pieces the built-in set wears (it did: relic weapons and under-cap gear, engine 2).
// - Graduation is no lower than any built-in set without field-zone armor at its GCD, also one that gives only the stats
//   of some slots: those count when real pieces have them (engine 6 missed DSR DNC 2.50 that way). Nor is it lower than
//   the progression set, or than the best progression score unless a set with field armor made that.
// - A relic piece reads back with its substat assignment: dropping it from the record changes the score. Under a sync cap
//   no relic assignment the search tries puts a substat past the cap (points there are lost).
// - Field-zone armor (Occult Crescent, Eureka, Bozja; checked by name) is had as 'field' at route level 5 (as hard as
//   savage); their weapons are relics (level 4). A set that dropped field armor (withField) is within
//   FIELD_MAX_LOSS (or the version's own maxLoss) of the set that wore it. The choice itself (avoidField) is checked on
//   made-up rows and on the real sets of fixtures/bis-calc-field.json, which the first runs of engine 5 missed.
// - 沒有光武的話: every set wearing a relic (checked by name) has noRelic: the same set without the relic, no field armor
//   put in for it (what the set already wears stays), that reads back with its recorded score and GCD; a set without a relic has none.
// - Rotation model: 60 s cooldowns do not drift at 2.50 / 2.45 / 2.40 and do at 2.46 / 2.42; the burst sizes follow
//   the rules the potency table cites.
import assert from 'node:assert/strict';
import {readdirSync,readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {loadSite,nativeScorer,checkScorer,pageMeal,needsThisClear,acquire,setWeeks,relicChoices,rowFromBuild,avoidField,isField,candidates,itemOptions,KEYS,FIELD_MAX_LOSS,TOMES_PER_WEEK,VERSIONS,ENGINE_VERSION} from '../../tools/bis-calc/engine.mjs';
import {loadPotency,jobSpec,potencyPerSecond,drift} from '../../tools/bis-calc/rotation.mjs';

const {core,data}=loadSite();
const tv=core.tcInfo.patch;

// 1. Same estimate as the site.
for(const duty of Object.keys(core.duties))for(const job of Object.keys(core.profiles)){
 if(!core.supportedJob(job))continue;
 checkScorer(core.context({duty,job,meal:null}),job,nativeScorer(core,duty,job));
 const meal=pageMeal(core.context({duty,job,meal:null}));
 if(meal)checkScorer(core.context({duty,job,meal}),job,nativeScorer(core,duty,job,meal),meal);
}
// The sets are scored with the meal the page applies by default; pageMeal copies bis-compare.js defaultMeal.
// If the page changes how it picks the meal, this fails: change pageMeal the same way and recompute.
{
 const src=readFileSync(new URL('../../bis-compare.js',import.meta.url),'utf8').replace(/\s+/g,'');
 assert.ok(src.includes('functiondefaultMeal(c0){constinfo=c0.presetSourceMeal(0)||c0.dutyDefaultMeal();returninfo?(c0.resolveDefaultMeal(info,{})||info).meal:null;}'),
  'bis-compare.js defaultMeal changed: make tools/bis-calc pageMeal pick the same meal, then recompute');
}

// Progression (開荒), savage tier and ultimate alike, is what can be had before savage: no coffer drop or book gear of
// any savage tier (this one: Babyface Champion; older: Dark Horse Champion, Abyssos, Asphodelos, Eden...), no tomestone
// gear upgraded with savage materials (Augmented Historia). Checked by name here, apart from the engine's
// needsThisClear, and the check must catch one of each put in on purpose, in every duty.
const SAVAGE_NAMES=/^(Babyface Champion|Augmented Historia |Dark Horse Champion|Abyssos |Asphodelos |Ascension |Edengrace |Edenchoir |Edenmorn |Omega |Genji |Diamond (?!Zeta )|Exquisite |(Book|Word) of Grace$|Abysseia$|Call of the Abyss$)|^Omegafire$| of Ascension$/;
const savageOnly=g=>SAVAGE_NAMES.test(g?.en||'');
// Gear no set may wear for want of a source, but which is let through all the same: [English name, why]. Empty is right.
const SOURCE_UNCHECKED=[];
const sourceless=(ctx,g)=>ctx.itemRoute(g).type==='unknown'&&!SOURCE_UNCHECKED.some(([en])=>en===g.en);
// One piece of each kind of source filled in on 2026-12-25 (garlandtools.org, consolegameswiki): id, name, type, savage.
{
 const ctx=core.context({duty:'uwu',job:'PLD',meal:null});
 for(const [id,en,type,savage] of [[21511,'Diamond Gauntlets of Fending','oldraid',true],[19375,'Genji Kabuto of Fending','oldraid',true],[21493,'Diamond Sword','oldraid',true],
  [40165,'Sword of Ascension','oldraid',true],[41679,'Exquisite Polaris Point','oldraid',true],[39960,'Anabaseios Face Guard of Fending','oldraid',false],
  [21571,'Carborundum Circlet of Fending','oldraid',false],[37876,'Purgatory Helm of Fending','oldraid',false],[33482,'Diamond Zeta Bastard Sword','extreme',false],
  [47108,'Mistic Memory Sallet of Fending','dungeon',false],[24368,'Alliance Helm of Fending','dungeon',false],[22748,"Bonewicca Protector's Helm",'dungeon',false],
  [38026,"Augmented Lunar Envoy's Face Guard of Fending",'poetics',false],[29277,'Augmented Crystarium Circlet of Fending','poetics',false],[21415,'Dai-ryumyaku Hachigane of Fending','poetics',false],
  [42718,'Neo Kingdom Hood of Fending','poetics',false],[46860,"War Cloud's Helm of Fending",'oldraid',false],[46454,'Queensknight Falchion','extreme',false],[42773,'Skyruin Falchion','extreme',false],
  [30228,'Honorbound','relic',false],[22977,'Empyrean Blade','field',false],[22868,'Curtana Ultima','ultimate',false],[29197,'Crystarium Circlet of Fending','unknown',false]]){
  const g=ctx.catalog.find(x=>x.id===id);
  assert.equal(g?.en,en,`item ${id}`);
  assert.equal(ctx.itemRoute(g).type,type,`${en}: itemRoute`);
  assert.equal(acquire(core,ctx,g).kind==='savage',savage,`${en}: savage`);
  assert.equal(savageOnly(g),savage,`${en}: savage by name`);
 }
}
// Nothing the search may take is without a source, and nothing savage by name is in a progression pool, in any duty.
for(const duty of Object.keys(core.duties))for(const job of ['PLD','DRG','NIN','MNK','BRD','WHM','SCH','BLM']){
 const ctx=core.context({duty,job,meal:null});
 for(const version of Object.keys(VERSIONS))for(const g of candidates(core,ctx,duty,VERSIONS[version])){
  assert.ok(!sourceless(ctx,g),`${duty} ${job} ${version}: ${g.en} has no source and is in the pool`);
  if(version==='progression')assert.ok(!savageOnly(g),`${duty} ${job}: ${g.en} is savage and in the progression pool`);
 }
}
for(const duty of Object.keys(core.duties)){
 const ctx=core.context({duty,job:'PLD',meal:null});
 for(const re of [/^Babyface Champion/,/^Augmented Historia /,/^Dark Horse Champion/,/^Diamond (?!Zeta )/,/^Genji /]){
  const g=ctx.catalog.find(x=>re.test(x.en||'')&&core.verifiedTwGear(x));
  assert.ok(g&&savageOnly(g)&&needsThisClear(core,ctx,duty,g),`${duty}: a ${re} piece counts as savage`);
  assert.equal(acquire(core,ctx,g).kind,'savage',`${duty}: a ${re} piece is had from savage`);
 }
 const plain=ctx.catalog.find(x=>/^Historia /.test(x.en||'')&&x.il===750&&x.slot==='頭');
 assert.ok(plain&&!needsThisClear(core,ctx,duty,plain),`${duty}: plain tomestone gear stays in progression`);
 const a=acquire(core,ctx,plain);
 assert.ok(a.kind==='tomes'&&a.tomes>0&&a.label.startsWith(`詩學 ${a.tomes} 石`),`${duty}: plain tomestone gear is had for tomestones (${a.label})`);
 for(const sw of ctx.catalog.filter(x=>/^Historia (Sword|Hoplon)$/.test(x.en||''))){
  const b=acquire(core,ctx,sw);
  assert.ok(b.kind==='tomes'&&b.tomes===250&&/劍盾整組/.test(b.label),`${duty}: ${sw.en} is half of the 500 tomestones of the pair (${b.label})`);
 }
 const crafted=ctx.catalog.find(x=>/^Ceremonial /.test(x.en||'')&&x.il===740);
 assert.equal(acquire(core,ctx,crafted).kind,'craft',`${duty}: crafted i740 gear is had on the market`);
}
// Field-zone armor and relic weapons, by name (apart from bis-core's itemRoute).
const WEAPON=['武器','盾牌'];
const FIELD_NAMES=/^(Arcanaut's |Anemos |Elemental |(Augmented )?(Bozjan|Law's Order|Blade's) )/;
// Eureka Artifact Armor <Set> / +1 / +2 (i335-345): the level-70 artifact set names, bought with Protean Crystal in Eureka Anemos.
const EUREKA_AF=/^(Chivalrous|Brutal|Pacifist's|Trueblood|Myochin|Kage-kakushi|Constellation|Storyteller's|Seventh Heaven|Seventh Hell|Orator's|Abyss|Channeler's|Duelist's|Gunner's) /;
const fieldOnly=g=>!!g&&!WEAPON.includes(g.slot)&&(FIELD_NAMES.test(g.en||'')||EUREKA_AF.test(g.en||'')&&g.il>=335&&g.il<=345);
const RELIC_NAMES=/^(Blade's |Augmented Law's Order |Law's Order |Majestic |Manderville |Phantom |Antiquated |Anemos |Elemental |Pyros |Hydatos |Physeos |Eureka |Honorbound |Lawman )/;
const RELIC_SUFFIX=/ (Anemos|Pagos|Pagos \+1|Eureka|Physeos)$/;
// Eureka weapon stages <Name>, <Name> +1, <Name> +2 share the name of the Pagos stage.
const EUREKA_WEAPONS=new Set(data.catalog.filter(x=>WEAPON.includes(x.slot)&&/ Pagos$/.test(x.en||'')).map(x=>x.en.replace(/ Pagos$/,'')));
const relicOnly=g=>!!g&&WEAPON.includes(g.slot)&&(!!g.custom||RELIC_NAMES.test(g.en||'')||RELIC_SUFFIX.test(g.en||'')||/^(?:Amazing )?Manderville /.test(g.en||'')||EUREKA_WEAPONS.has((g.en||'').replace(/ \+[12]$/,'')));
{
 const ctx=core.context({duty:'tea',job:'PLD',meal:null});
 for(const re of [/^Arcanaut's /,/^Anemos /,/^Bozjan /,/^Augmented Law's Order /]){
  const g=ctx.catalog.find(x=>re.test(x.en||'')&&!WEAPON.includes(x.slot));
  assert.ok(g&&fieldOnly(g),`a ${re} armor piece is field-zone gear by name`);
  assert.equal(acquire(core,ctx,g).kind,'field',`${g.en} is had in a field zone`);
  assert.equal(ctx.routeLevelOf(g),5,`${g.en} is as hard as savage`);
 }
 for(const re of [/^Blade's /,/^Phantom /,/^Augmented Law's Order /]){
  const g=ctx.catalog.find(x=>re.test(x.en||'')&&WEAPON.includes(x.slot));
  assert.ok(g&&relicOnly(g),`a ${re} weapon is a relic by name`);
  assert.equal(ctx.routeLevelOf(g),4,`${g.en} is a relic (level 4)`);
 }
 // Eureka gear without a shared prefix, and the early Manderville stages (ucob PLD / dsr PLD can wear them).
 for(const [duty,en,kind] of [['ucob','Brutal Visor +2','field'],['ucob','Chivalrous Circlet','field'],['ucob','Galatyn +2','relic'],['ucob','Galatyn Anemos','relic'],['ucob','Galatyn Pagos +1','relic'],['dsr','Manderville Kite Shield','relic'],['dsr','Amazing Manderville Sword','relic']]){
  const c=core.context({duty,job:/^Brutal/.test(en)?'WAR':'PLD',meal:null}),g=c.catalog.find(x=>x.en===en);
  assert.ok(g&&(kind==='field'?fieldOnly(g):relicOnly(g)),`${en} is ${kind} gear by name`);
  assert.equal(c.itemRoute(g).type,kind,`${en}: itemRoute says ${kind}`);
 }
 // Under the TEA sync cap a Bozja relic substat is never filled past the weapon's substat cap.
 for(const job of ['SAM','PLD','WHM']){
  const c=core.context({duty:'tea',job,meal:null}),w=c.catalog.find(x=>/^Blade's /.test(x.en||'')&&x.custom&&x.slot==='武器');
  const sub=c.caps['武器'][1],over=relicChoices(c,w).find(q=>Object.values(q).some(v=>v>sub));
  assert.ok(!over,`tea ${job}: relic assignment ${JSON.stringify(over)} puts a substat past the sync cap ${sub}`);
 }
}
// Weeks: tomestones / TOMES_PER_WEEK, rounded up; crafted pieces add nothing.
{
 const ctx=core.context({duty:'cruiser',job:'PLD',meal:null});
 const tome=ctx.catalog.filter(x=>/^Historia /.test(x.en||'')&&x.il===750).map(g=>({g,a:acquire(core,ctx,g)})).find(x=>x.a.kind==='tomes'&&!x.a.extra);
 const crafted=ctx.catalog.find(x=>/^Ceremonial /.test(x.en||'')&&x.il===740);
 const w=setWeeks(core,ctx,[{slot:'a',id:tome.g.id},{slot:'b',id:tome.g.id},{slot:'c',id:crafted.id}]);
 assert.deepEqual(w,{weeks:Math.ceil(2*tome.a.tomes/TOMES_PER_WEEK),tomes:2*tome.a.tomes,uncounted:[]},'weeks of a set');
}

// Field-zone armor is left out where the rule asks for it (avoidField), on made-up rows: score, cost, wears field armor.
{
 const R=(score,cost,field=false)=>({score,cost,field}),wears=r=>r.field;
 const pick=(rows,plain,maxLoss,limit,top)=>avoidField({rows,wears,plain:()=>plain,maxLoss,limit,top});
 const is=(got,score,withField,what)=>assert.deepEqual([got.row.score,got.withField],[score,withField],'avoidField: '+what);
 is(pick([R(100,40,true)],[R(99.96,40)],0,.0005),99.96,100,'graduation takes the plain set within the limit and keeps the score given up');
 is(pick([R(100,40,true)],[R(99.9,40)],0,.0005),100,null,'graduation keeps field armor past the limit');
 is(pick([R(100,40,true),R(99.8,11,true)],[R(99.55,3)],.005,.0005),99.55,99.8,'past the limit, a cheaper plain set within maxLoss still wins');
 is(pick([R(100,40),R(99.6,27,true)],[R(99.77,28),R(99.4,20)],.005,.0005),99.77,null,'the strongest wears none: the cheapest plain set within maxLoss, even one cost dearer');
 is(pick([R(100,40,true)],[R(99.7,30),R(99.52,14),R(99.4,3)],.005,.006),99.52,100,'the total stays within maxLoss of the strongest, not of the best plain set');
 is(pick([R(100,40,true)],[R(99.42,30),R(99.2,3)],.005,.006),99.42,100,'best plain set itself past maxLoss: that very set');
 is(pick([R(99.8,11,true)],[R(99.42,30),R(99.35,3)],.005,.006,100),99.42,99.8,'a stronger set known from elsewhere counts');
 let asked=0;avoidField({rows:[R(100,40,true),R(99.7,9)],wears,maxLoss:.005,plain:()=>{asked++;return []}});
 assert.equal(asked,0,'avoidField: no second search when the set taken wears no field armor');
}
// The real sets: engine 5 wore field armor here though a set without any was there to be found.
const missed=JSON.parse(readFileSync(new URL('./fixtures/bis-calc-field.json',import.meta.url),'utf8'));
for(const c of missed){
 const {duty,job,gcd,version}=c,where=`${duty} ${job} ${gcd} ${version}`,meal=pageMeal(core.context({duty,job,meal:null})),ctx=core.context({duty,job,meal});
 // (Read in the graduation pool: some progression sets of engine 5 wear Diamond, known as savage since.)
 const read=(build,exclude=null)=>rowFromBuild({core,ctx,duty,version:'graduation',build,gcd,meal,cost:version==='progression'?'weeks':'route',exclude});
 const wears=r=>r.pieces.some(p=>isField(ctx,ctx.catalog.find(x=>x.id===p.id)));
 const wore=read(c.wore),plain=c.plain.map(b=>read(b,isField));
 assert.ok(wore&&wears(wore)&&plain.every(Boolean),`${where}: the fixture sets read back`);
 const got=avoidField({rows:[wore],wears,top:c.best,maxLoss:VERSIONS[version].maxLoss,plain:()=>plain});
 assert.ok(!wears(got.row)&&got.row.score>=c.best*(1-VERSIONS[version].maxLoss)-1e-6,`${where}: a set without field armor is taken`);
}

// 2. The written sets.
// BIS_CALC_OUT: another folder of out files (a trial run with run.mjs --out).
const outDir=process.env.BIS_CALC_OUT?pathToFileURL(resolve(process.env.BIS_CALC_OUT)+'/'):new URL('../../tools/bis-calc/out/',import.meta.url);
const files=existsSync(outDir)?readdirSync(outDir).filter(f=>/^[a-z]+\.json$/.test(f)):[];
// Sets further than FIELD_MAX_LOSS from the one with field armor: [set, largest loss]. None may wear any (site owner), so
// they stay, named here with the measured loss: UwU NIN progression without savage nor field armor is 0.603% lower.
const PAST_LIMIT=new Map([['uwu NIN 2.12 progression',.00604],['uwu NIN 2.10 progression',.00604]]);
const fieldWorn=[],savageWorn=[],noSource=[];
// Until the overnight recompute the out files may still be engine 6, all of them; drop '6' with the recompute commit.
const ENGINES=['6',ENGINE_VERSION],made=new Set();
// Real pieces of the graduation pool, none from a field zone, with the synced stats of every slot of a built-in set (two
// rings: not the same unique one twice). Returns the slot that has none, or null when the set can be worn.
const unwearable=(core,ctx,duty,pieces)=>{
 const pool=candidates(core,ctx,duty,VERSIONS.graduation).filter(g=>!isField(ctx,g)),cap=core.duties[duty][2]??null,rings=[];
 for(const [k,p] of pieces){
  const kind=/戒/.test(k)?'戒指':k,want=KEYS.map(q=>p.values?.[q]||0).join();
  const ids=pool.filter(g=>g.slot===kind&&itemOptions(ctx,data,g,cap).some(o=>o.vec.join()===want)).map(g=>g.id);
  if(!ids.length)return k;
  if(kind==='戒指')rings.push(ids);
 }
 return rings.length===2&&!rings[0].some(a=>rings[1].some(b=>a!==b||!data.meldData[a]?.[2]))?'戒指':null;
};
let looked=0;
let sets=0,compared=0,skipped=0,relics=0,noRelics=0;
for(const f of files){
 const out=JSON.parse(readFileSync(new URL(f,outDir),'utf8')),duty=out.duty;
 assert.equal(out.tv,tv,`${f} was made under TC ${tv}`);
 assert.ok(ENGINES.includes(out.engine),`${f} was made by engine ${out.engine}, not ${ENGINE_VERSION}: recompute`);
 made.add(out.engine);
 for(const [job,j] of Object.entries(out.jobs)){
  const meal=pageMeal(core.context({duty,job,meal:null})),ctx=core.context({duty,job,meal});
  assert.equal(j.meal?.id??null,meal?.id??null,`${duty} ${job}: the meal written is the page's default meal`);
  for(const t of j.tiers){
   if(t.unreachable)continue;
   for(const version of Object.keys(VERSIONS)){
    const s=t[version],where=`${duty} ${job} ${t.gcd} ${version}`;
    assert.ok(s,`${where} is there`);
    assert.equal(s.build.tv,tv,`${where}: tv`);
    const plan=ctx.hydrateBuild(s.build);
    assert.ok(plan,`${where} reads back through hydrateBuild`);
    const m=ctx.setMetrics(ctx.gearTotals(plan.pieces).after,{meal});
    assert.equal(m.gcd.toFixed(2),t.gcd,`${where}: GCD`);
    assert.ok(Math.abs(m.score-s.score)<1e-5,`${where}: score ${m.score} vs ${s.score}`);
    for(const p of Object.values(plan.pieces)){
     if(!p?.gear)continue;
     assert.ok(core.tcAllowed(p.gear),`${where}: ${p.gear.n} is past TC ${tv}`);
     if(version==='progression'){
      assert.ok(!ctx.requiresThisClear(p.gear,duty),`${where}: ${p.gear.n} needs this duty cleared`);
      if(savageOnly(p.gear))savageWorn.push({engine:out.engine,en:p.gear.en,what:`${where}: ${p.gear.n}`});
     }
    }
    // How each piece is had and the weeks, as the engine says now (the page shows them).
    const pieces=s.build.p.map(([i,id])=>({slot:ctx.slots[i],id}));
    // (Engine 6 files carry what was known before the sources were filled in.)
    if(out.engine!=='6')assert.deepEqual(s.acquire,pieces.map(p=>({slot:p.slot,...acquire(core,ctx,ctx.catalog.find(x=>x.id===p.id))})),`${where}: acquire`);
    if(out.engine!=='6')assert.deepEqual(s.weeks,setWeeks(core,ctx,pieces),`${where}: weeks`);
    const gear=pieces.map(p=>ctx.catalog.find(x=>x.id===p.id));
    // No set wears field-zone armor, by name or by how the engine says it is had; nor does what to wear without the relic.
    const alone=s.noRelic?s.noRelic.build.p.map(p=>ctx.catalog.find(x=>x.id===p[1])):[];
    if(out.engine!=='6')for(const g of [...gear,...alone])if(sourceless(ctx,g))noSource.push(`${where}: ${g.n}`);
    for(const [list,what] of [[gear,''],[alone,' noRelic']])for(const g of list)
     if(fieldOnly(g)||!WEAPON.includes(g.slot)&&acquire(core,ctx,g).kind==='field')fieldWorn.push(`${where}${what}: ${g.n}`);
    if(gear.some(relicOnly)){
     const n=s.noRelic;
     assert.ok(n,`${where}: wears a relic but has no noRelic`);
     const alt=ctx.hydrateBuild(n.build);
     assert.ok(alt,`${where}: noRelic reads back`);
     const am=ctx.setMetrics(ctx.gearTotals(alt.pieces).after,{meal});
     assert.ok(Math.abs(am.score-n.score)<1e-5&&am.gcd.toFixed(2)===n.gcd,`${where}: noRelic score ${am.score} / GCD ${am.gcd} vs ${n.score} / ${n.gcd}`);
     assert.equal(n.sameGcd,n.gcd===t.gcd,`${where}: noRelic sameGcd`);
     assert.ok(Math.abs(n.lossPct-100*(1-n.score/s.score))<1e-3,`${where}: noRelic lossPct`);
     for(const p of Object.values(alt.pieces))if(p?.gear){
      assert.ok(!relicOnly(p.gear)&&core.tcAllowed(p.gear),`${where}: noRelic wears ${p.gear.n}`);
      // Only the relic is swapped: field armor the set already wears stays, but none is put in for the relic.
      assert.ok(!fieldOnly(p.gear)||gear.some(g=>g.id===p.gear.id),`${where}: noRelic puts in field armor ${p.gear.n}`);
      if(version==='progression'){
       assert.ok(!ctx.requiresThisClear(p.gear,duty),`${where}: noRelic ${p.gear.n} needs this clear`);
       if(savageOnly(p.gear))savageWorn.push({engine:out.engine,en:p.gear.en,what:`${where} noRelic: ${p.gear.n}`});
      }
     }
     const ap=n.build.p.map(([i,id])=>({slot:ctx.slots[i],id}));
     if(out.engine!=='6')assert.deepEqual(n.acquire,ap.map(p=>({slot:p.slot,...acquire(core,ctx,ctx.catalog.find(x=>x.id===p.id))})),`${where}: noRelic acquire`);
     if(out.engine!=='6')assert.deepEqual(n.weeks,setWeeks(core,ctx,ap),`${where}: noRelic weeks`);
     noRelics++;
    }else assert.ok(!s.noRelic,`${where}: noRelic without a relic`);
    if(s.withField!==undefined){
     assert.ok(!gear.some(fieldOnly)&&s.withField>s.score&&s.score>=s.withField*(1-Math.max(PAST_LIMIT.get(where)||FIELD_MAX_LOSS,VERSIONS[version].maxLoss||0))-1e-6,`${where}: dropped field armor at ${s.withField} for ${s.score}`);
    }
    sets++;
   }
   // From engine 6 on, the sets engine 5 missed must not come back, and a graduation set without field armor means a
   // balanced one without any.
   if(out.engine!=='5'){
    const field=v=>t[v].build.p.some(p=>fieldOnly(ctx.catalog.find(x=>x.id===p[1])));
    for(const c of missed)if(c.duty===duty&&c.job===job&&c.gcd===t.gcd)assert.ok(!field(c.version),`${duty} ${job} ${t.gcd} ${c.version}: wears field armor again`);
    assert.ok(field('graduation')||!field('balanced'),`${duty} ${job} ${t.gcd}: balanced wears field armor, graduation does not`);
   }
   // Without field armor a set may be further from the strongest than 0.5%, up to FIELD_MAX_LOSS.
   assert.ok(t.progression.score>=t.progression.best*(1-Math.max(VERSIONS.progression.maxLoss,t.progression.withField===undefined?0:FIELD_MAX_LOSS))-1e-6&&t.progression.score<=t.progression.best+1e-9,`${duty} ${job} ${t.gcd}: progression within 0.5% of the best progression set`);
   assert.ok(t.balanced.score>=t.graduation.score*(1-VERSIONS.balanced.maxLoss)-1e-9,`${duty} ${job} ${t.gcd}: balanced within 0.5%`);
   assert.ok(t.balanced.cost<=t.graduation.cost,`${duty} ${job} ${t.gcd}: balanced costs no more`);
   assert.ok(t.balanced.score<=t.graduation.score+1e-9,`${duty} ${job} ${t.gcd}: balanced ${t.balanced.score} beats graduation ${t.graduation.score}; graduation must be the best set found`);
   if(out.engine!=='6'){
    assert.ok(t.progression.score<=t.graduation.score+1e-6,`${duty} ${job} ${t.gcd}: progression ${t.progression.score} beats graduation ${t.graduation.score}`);
    assert.ok(t.progression.best<=Math.max(t.graduation.score,t.graduation.withField||0)+1e-6,`${duty} ${job} ${t.gcd}: the best progression set ${t.progression.best} beats graduation ${t.graduation.score}`);
   }
   const relicRow=t.graduation.build.p.find(r=>r[3]!==null);
   if(relicRow){
    const bare={...t.graduation.build,p:t.graduation.build.p.map(r=>r===relicRow?[r[0],r[1],r[2],null,r[4]]:r)};
    const plan=ctx.hydrateBuild(bare);
    const m=plan&&ctx.setMetrics(ctx.gearTotals(plan.pieces).after,{meal});
    assert.ok(!m||Math.abs(m.score-t.graduation.score)>1e-6,`${duty} ${job} ${t.gcd}: the relic assignment is part of the score`);
    relics++;
   }
  }
  const presets=ctx.getPresets()[job]||[];
  for(const set of presets){
   const pieces=ctx.slots.map(k=>set.slots?.[k]&&[k,ctx.presetPiece(k,set.slots[k])]).filter(Boolean);
   if(out.engine!=='6'&&pieces.every(([,p])=>p)){
    const sum={};for(const [,p] of pieces)for(const [k,v] of Object.entries(p.values||{}))sum[k]=(sum[k]||0)+v;
    const all=ctx.setMetrics(sum,{meal}),tier=j.tiers.find(x=>x.gcd===all.gcd.toFixed(2)&&!x.unreachable);
    if(tier){
     looked++;
     if(all.score>tier.graduation.score+1e-6)assert.ok(unwearable(core,ctx,duty,pieces),`${duty} ${job} ${tier.gcd}: built-in "${set.name}" ${all.score} beats our graduation ${tier.graduation.score}, and real pieces without field armor make it`);
    }
   }
   const real=pieces.every(([,p])=>p?.g&&!p.g.simulated&&core.verifiedTwGear(p.g)&&core.tcAllowed(p.g));
   if(!real){skipped++;continue}
   const tot={};for(const [,p] of pieces)for(const [k,v] of Object.entries(p.values||{}))tot[k]=(tot[k]||0)+v;
   const m=ctx.setMetrics(tot,{meal}),t=j.tiers.find(x=>x.gcd===m.gcd.toFixed(2)&&!x.unreachable);
   if(!t){skipped++;continue}
   const clear=pieces.some(([,p])=>needsThisClear(core,ctx,duty,p.g)),ours=clear?t.graduation.score:t.progression.best;
   assert.ok(ours>=m.score-1e-6,`${duty} ${job} ${t.gcd}: built-in "${set.name}" ${m.score} beats our ${clear?'graduation':'best progression'} ${ours}`);
   compared++;
  }
 }
}

assert.ok(made.size<2,`out files of engines ${[...made].join(' and ')} together: finish the recompute`);
// No savage in progression. Engine 6 did not know that Diamond, Genji and three savage weapons are: those, and only those,
// are let through until the recompute.
const KNOWN_IN_6=/^(Diamond |Genji |(Book|Word) of Grace$|Call of the Abyss$|Abysseia$)/;
const savageLeft=savageWorn.filter(x=>x.engine!=='6'||!KNOWN_IN_6.test(x.en));
assert.equal(savageLeft.length,0,`${savageLeft.length} savage pieces in progression:\n${savageLeft.map(x=>x.what).join('\n')}`);
assert.equal(noSource.length,0,`${noSource.length} pieces without a source:\n${noSource.join('\n')}`);
// Avoided altogether (site owner, 2026-12-25). A set listed here is past FIELD_MAX_LOSS: report it, do not raise the limit.
assert.equal(fieldWorn.length,0,`${fieldWorn.length} field-zone pieces worn:\n${fieldWorn.join('\n')}`);

// 3. Rotation model.
for(const g of [2.5,2.45,2.4])assert.ok(drift(g)<.05,`${g} does not drift`);
for(const g of [2.46,2.42])assert.ok(drift(g)>.2,`${g} drifts`);
const table=loadPotency(tv);
assert.equal(table.tv,tv,'potency table is for the pinned patch');
const gnb=jobSpec(table,'GNB'),pld=jobSpec(table,'PLD');
assert.equal(potencyPerSecond(gnb,{gcd:2.5}).burstGcds,8,'GNB 2.50: 8 GCDs in No Mercy');
assert.equal(potencyPerSecond(gnb,{gcd:2.45}).burstGcds,9,'GNB 2.45: 9 GCDs in No Mercy (late weave)');
assert.equal(potencyPerSecond(gnb,{gcd:2.46}).burstGcds,8,'GNB 2.46: 8 GCDs in No Mercy');
assert.equal(potencyPerSecond(pld,{gcd:2.5}).burstGcds,8,'PLD 2.50: 8 GCDs in Fight or Flight');
assert.equal(potencyPerSecond(pld,{gcd:2.43}).burstGcds,9,'PLD 2.43: 9 GCDs in Fight or Flight');
console.log(`bis-calc: estimate matches bis-core; ${files.length} output files, ${sets} sets read back, ${relics} relic sets keep their substats, ${noRelics} sets say what to wear without the relic; ${compared} built-in sets no better than ours at the same GCD, ${looked} no better than graduation (${skipped} not comparable: simulated or not-allowed pieces, or no such tier); rotation rules ok`);
