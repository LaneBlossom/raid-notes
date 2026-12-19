// BiS data is pinned to one TC (繁中服) patch: dutyConfig.tc in bis-check.html.
// - tc records the patch, the item-level cap, allow / deny lists and where the gear and names came from.
// - Nothing above the cap counts as obtainable unless allowIds lists it; denyIds always wins.
// - Every built-in set (teaPresets, extraDutyPresets) uses only items that are obtainable on that patch.
// - The potency table named for the patch exists and says which patch it is for.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8');
const raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>JSON.parse(raw[id]);
const sandbox={TextEncoder,TextDecoder,btoa,atob,Intl,URL};
sandbox.window=sandbox;
runInNewContext(readFileSync(new URL('bis-core.js',root),'utf8'),sandbox,{filename:'bis-core.js'});
const base={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
const make=(tc,extra=[])=>sandbox.BisCore.create({...base,catalog:[...base.catalog,...extra],dutyConfig:{...base.dutyConfig,tc}});

// 1. The pin itself.
const tc=base.dutyConfig.tc;
assert.ok(tc,'dutyConfig.tc is there');
assert.match(tc.patch,/^7\.\d$/,'tc.patch is a TC patch like 7.3');
assert.ok(Number.isInteger(tc.maxItemLevel)&&tc.maxItemLevel>0,'tc.maxItemLevel is an item level');
assert.ok(Array.isArray(tc.allowIds)&&Array.isArray(tc.denyIds),'tc.allowIds and tc.denyIds are lists');
for(const k of ['gear','names'])assert.ok(tc.sources?.[k]?.repo,`tc.sources.${k} names its repository`);
const potencyPath=tc.potency?.[tc.patch];
assert.ok(potencyPath,'tc.potency names a potency table for tc.patch');
assert.ok(existsSync(new URL(potencyPath,root)),`${potencyPath} exists`);
assert.equal(JSON.parse(readFileSync(new URL(potencyPath,root),'utf8')).tv,tc.patch,`${potencyPath} is for patch ${tc.patch}`);

// 2. The cap is what decides, not "has a Chinese name".
const core=make(tc);
assert.equal(core.tcInfo.maxItemLevel,tc.maxItemLevel,'bis-core reads the cap from dutyConfig.tc');
const over=base.catalog.filter(g=>!core.tcAllowed(g));
for(const g of over)assert.ok(!core.verifiedTwGear(g),`${g.n} (i${g.il}) is past the TC cap but counts as obtainable`);
const top=base.catalog.find(g=>g.il===tc.maxItemLevel&&core.verifiedTwGear(g));
assert.ok(top,'something at the cap is obtainable');
const future={...top,id:9900001,il:tc.maxItemLevel+25,n:top.n+'（未開放）'};
assert.ok(!make(tc,[future]).verifiedTwGear(future),'an item past the cap with a Chinese name is not obtainable');
assert.ok(make({...tc,allowIds:[future.id]},[future]).verifiedTwGear(future),'allowIds lets one item past the cap through');
assert.ok(!make({...tc,allowIds:[future.id],denyIds:[future.id]},[future]).verifiedTwGear(future),'denyIds wins over allowIds');
assert.ok(!make({...tc,denyIds:[top.id]}).verifiedTwGear(top),'denyIds blocks an item under the cap');

// 3. Built-in sets stay inside the patch.
const byId=new Map(base.catalog.map(g=>[g.id,g]));
const bad=[];
const check=(where,set)=>{for(const [slot,p] of Object.entries(set.slots||{})){
 if(!p?.id)continue;const g=byId.get(p.id);
 if(!g)bad.push(`${where} ${slot}: item ${p.id} is not in the catalog`);
 else if(!core.tcAllowed(g))bad.push(`${where} ${slot}: ${g.n} i${g.il} is past TC ${tc.patch}`);
}};
for(const [job,sets] of Object.entries(base.teaPresets))for(const s of sets)check(`tea ${job} ${s.name}`,s);
for(const [duty,jobs] of Object.entries(base.extraDutyPresets))for(const [job,sets] of Object.entries(jobs))for(const s of sets)check(`${duty} ${job} ${s.key||s.name}`,s);
assert.deepEqual(bad,[],'built-in sets use only items obtainable on the pinned TC patch');
console.log(`bis-tc-data: patch ${tc.patch}, cap i${tc.maxItemLevel}, ${base.catalog.length} items (${over.length} past the cap), built-in sets ok`);
