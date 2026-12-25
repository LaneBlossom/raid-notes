// Old gear whose source is known by its game id (bis-core oldRouteRanges, 2026-12-25), on the page:
// 1. 下一步 with 存神典石: UwU DRK 2.47 in every piece of the site's set but the legs' 大龍脈豪士護脛 (poetics, garlandtools item
//    21419's set) is told to get it; 今天 cannot (crafted / market only) and lists it as poetics, not as unknown.
// 2. routeNeed says what a source takes where its type alone says something else, and nothing where the type is right.
// 3. Every source of the page's catalog whose words would say 零式 or 神典石 by type really is that.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8'),raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const P=id=>JSON.parse(raw[id]);
const sb={TextEncoder,TextDecoder,btoa,atob,Intl,URL};sb.window=sb;
for(const f of ['bis-core.js','bis-compare.js'])runInNewContext(readFileSync(new URL(f,root),'utf8'),sb,{filename:f});
const data={catalog:P('catalog'),dutyConfig:P('dutyConfig'),meldData:P('meldData'),stones:P('stones'),teaPresets:P('teaPresets'),
 extraDutyPresets:P('extraDutyPresets'),marketAlternatives:P('rnMarketAlternatives'),recipeResults:P('rnRecipeResults'),foods:P('rnFoods')};
const core=sb.BisCore.create(data),M=sb.BisCompareModel.create(core,data);

// 1. The set is written here (UwU DRK 2.47 as of 2026-12-25), so a new batch does not move the test.
const duty='uwu',job='DRK',meal=M.mealFor(duty,job,''),c=core.context({duty,job,meal:null});
const build=JSON.parse(readFileSync(new URL('api/tests/fixtures/bis-old-source.json',root),'utf8')),tgt=c.hydrateBuild(build).pieces;
const LEGS='大龍脈豪士護脛',piece=n=>c.catalog.find(g=>g.n===n&&g.jobs?.includes(job));
const cur={...tgt,腳:{gear:piece('釕金禦敵鎧靴'),choice:'',melds:[]}};
assert.equal(tgt.腳.gear.n,LEGS);
assert.equal(c.itemRoute(tgt.腳.gear).type,'poetics');
const today=M.nearBis(duty,job,meal,cur,tgt,{mode:'today'}),weeks=M.nearBis(duty,job,meal,cur,tgt,{mode:'weeks'});
assert.ok(weeks.steps?.some(s=>s.gear.n===LEGS&&s.get.how==='詩學'),'存神典石: get '+LEGS+' with poetics; got '+JSON.stringify(weeks.steps?.map(s=>s.gear.n)));
assert.ok(weeks.after>99.99,'存神典石 reaches the target: '+weeks.after);
assert.ok(!today.steps?.some(s=>c.itemRoute(s.gear).type!=='market'),'今天: crafted or market only');
assert.deepEqual([...today.left].map(x=>x.gear.n+' '+x.get.type),[LEGS+' poetics'],'今天: still to come');

// 2. By name: [English name, words]. The catalog of a context is its job's own, so every job is looked at.
const all=new Map(Object.keys(core.profiles).flatMap(j=>core.context({duty,job:j}).catalog.map(g=>[g.id,g])));
const by=en=>[...all.values()].find(g=>g.en===en);
for(const [en,need] of [['Orastery Pigaches of Healing','要打 24 人副本'],['Edencall Breeches of Healing','要打普通難度'],['Cruiser Bangle of Casting','要打普通難度'],
 ['Clouddark Armor of Fending','要打滅暗雲'],['Augmented Neo-Ishgardian Earring of Fending','要換強化材料'],['Death Sickle','要解職業任務'],['Ronkan Rod','要打狩獵'],
 ['Empyrean Codex','要打深層迷宮'],['Deepshadow Axe','已經換不到'],
 // The type says these right.
 ['Dai-ryumyaku Sune-ate of Fending',''],['Augmented Quetzalli Ring of Fending',''],['Asphodelos War Scythe',''],["Babyface Champion's Bangle of Aiming",''],['YoRHa Type-53 Gloves of Fending','']]){
 const g=by(en);assert.ok(g,en+' is in the catalog');
 assert.equal(c.routeNeed(g),need,`${en}（${c.itemRoute(g).short}）`);
}

// 3. Whole catalog: without words of its own, a type stands for these sources only.
const SAYS={raid:/零式$/,oldraid:/零式$/,tokens:/^神典石$/,poetics:/詩學/,upgrade:/^神典石強化$/};
let n=0;
for(const g of all.values()){const r=c.itemRoute(g);if(!SAYS[r.type]||c.routeNeed(g))continue;n++;assert.match(r.short,SAYS[r.type],`${g.n}: ${r.type} would be told as such, but it is ${r.short}`);}
assert.ok(n>1000,n+' pieces looked at');
console.log(`bis-old-source: 大龍脈豪士護脛 by poetics; ${n} pieces by type, the others in words of their own`);
