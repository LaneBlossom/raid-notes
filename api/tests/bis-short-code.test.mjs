// Short build code (format 2, bis-core shortCode / readBuildCode):
// - Every built-in set of every duty x job, written the way the comparator writes a set (bis-compare.js toBuild),
//   reads back to the same pieces, materia, goal and target GCD, and hydrates to the same gear.
// - A share address (bis-set.html#b=<code>) as the pages write it is at most 120 characters; #rn-bis= and RN-BiS: read it too.
// - The name travels only when asked for; without it the reader gives a readable default name.
// - Old format-1 codes (base64 JSON, as old links carry) still read exactly as before.
// - Relic allocations (order and points) and the TC patch (tv) travel too.
// - Broken or cut short codes read as null instead of throwing; a set without a short form (shared reference,
//   unknown materia) gives null so the page falls back to the format-1 code.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8');
const raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>JSON.parse(raw[id]);
const sandbox={TextEncoder,TextDecoder,btoa,atob,Intl,URL};
sandbox.window=sandbox;
runInNewContext(readFileSync(new URL('bis-core.js',root),'utf8'),sandbox,{filename:'bis-core.js'});
runInNewContext(readFileSync(new URL('bis-compare.js',root),'utf8'),sandbox,{filename:'bis-compare.js'});
const data={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
const core=sandbox.BisCore.create(data),M=sandbox.BisCompareModel.create(core,data);

// Objects from the bis-core sandbox have another realm's prototypes: compare them as JSON.
const same=(a,b,msg)=>assert.equal(JSON.stringify(a),JSON.stringify(b),msg);
const SITE='https://laneblossom.github.io/raid-notes/';
const piecesSig=p=>JSON.stringify(Object.entries(p||{}).map(([k,r])=>[k,r.gear?.id,r.gear?.relicConfig||null,(r.melds||[]).map(Number),r.choice||'']));
let sets=0,short=0,longest=0,relic=0;
for(const duty of Object.keys(core.duties))for(const job of Object.keys(core.profiles)){
 const presets=core.presetsFor(duty)[job]||[];
 presets.forEach((p,i)=>{
  const c=core.context({duty,job,reference:{kind:'preset',index:i}}),draft=c.referenceGearDraft({allowExample:false});
  if(!draft||!M.full(c,draft.pieces))return;
  const where=duty+' '+job+' #'+i;sets++;
  const b=M.toBuild(c,draft.pieces,p.name);
  // Goals: the plain set, and the same set naming its built-in source and a target GCD.
  for(const v of [b,{...b,r:p.key||'',g:'author',c:'2.50'},{...b,g:'sync'}]){
   const code=core.shortCode(v);
   assert.ok(code,where+': has a short form');
   short++;if(v.p.some(r=>r[3]!==null))relic++;
   assert.equal(code[0],'2',where+': short codes start with 2');
   assert.match(code,/^[A-Za-z0-9_-]+$/,where+': URL-safe');
   const back=core.readBuildCode(SITE+'bis-set.html#b='+code);
   same(core.readBuildCode('#rn-bis='+code),back,where+': #rn-bis= carries a short code too');
   assert.ok(back,where+': reads back');
   same([back.d,back.j,back.c],[v.d,v.j,v.c||''],where+': duty, job and target GCD');
   same(back.p,[...v.p].sort((x,y)=>x[0]-y[0]),where+': pieces and materia');
   assert.equal(core.buildGoal(back),core.buildGoal(v),where+': same goal');
   assert.equal(back.tv,v.tv||'7.3',where+': the TC patch travels');
   assert.equal(back.n,core.duties[duty][0]+'・'+core.profiles[job].name+'（分享）',where+': default name when none is sent');
   assert.equal(piecesSig(c.hydrateBuild(back)?.pieces),piecesSig(c.hydrateBuild(v)?.pieces),where+': hydrates to the same gear');
   // The address the pages write (toBuild: no source set, no target GCD, no name) stays within 120 characters;
   // the variants naming a source set and a target GCD may take a few more.
   const url=SITE+'bis-set.html#b='+code;longest=Math.max(longest,url.length);
   assert.ok(url.length<=(v===b?120:125),where+': share address '+url.length+' characters');
   // With the name, it reads back with the name.
   const named=core.shortCode(v,{name:true});
   assert.equal(core.readBuildCode('RN-BiS:'+named)?.n,v.n.trim().slice(0,48),where+': name travels when asked');
   // Old format-1 code of the same set reads exactly as before.
   same(core.readBuildCode('#rn-bis='+core.buildCode(v)),JSON.parse(JSON.stringify(v)),where+': format 1 unchanged');
  }
 });
}
assert.ok(sets>=100,'covers the built-in sets ('+sets+')');
assert.equal(short,sets*3,'every built-in set has a short form');

// The owner's 12/19 FRU paladin set (an old format-1 link): it reads, and its short form is far shorter.
const owner='eyJ2IjoxLCJkIjoiZnJ1IiwiaiI6IlBMRCIsIm4iOiLntZXkvIrnlLjjg7vpqI7lo6vjg7syMDI2LTEyLTE5IiwiZyI6ImF1dGhvciIsInIiOiJmcnUtcGxkLWpwLTAiLCJjIjoiIiwicCI6W1swLDQzMTAxLFs0MTc3MSw0MTc3MV0sbnVsbCwiIl0sWzEsNDcxMDgsWzQxNzcxLDQxNzcyXSxudWxsLCIiXSxbMiw0MzA0NyxbNDE3NzEsNDE3NzFdLG51bGwsIiJdLFszLDQzMTI1LFs0MTc3MSw0MTc3Ml0sbnVsbCwiIl0sWzQsNDcxMTEsWzQxNzcxLDQxNzczXSxudWxsLCIiXSxbNSw0NzExMixbNDE3NzEsNDE3NzJdLG51bGwsIiJdLFs2LDQzMTIyLFtdLG51bGwsIiJdLFs3LDQzMDgxLFs0MTc3MSw0MTc3Ml0sbnVsbCwiIl0sWzgsNDMxNjMsWzQxNzcxLDQxNzczXSxudWxsLCIiXSxbOSw0MzA5MSxbNDE3NzEsNDE3NzNdLG51bGwsIiJdLFsxMCw0MzA5NixbNDE3NzEsNDE3NzNdLG51bGwsIiJdLFsxMSw0MzE3MyxbNDE3NzEsNDE3NzJdLG51bGwsIiJdXX0';
const ob=core.readBuildCode(SITE+'bis-check.html#rn-bis='+owner);
assert.equal(ob?.n,'絕伊甸・騎士・2026-12-19','the old link still reads');
const os=core.shortCode(ob);
assert.ok(os&&(SITE+'bis-set.html#b='+os).length<=120,'owner set: short address '+(SITE+'bis-set.html#b='+os).length);
same(core.readBuildCode(os).p,ob.p,'owner set reads back');

// TC patch: a set records the patch it was made under; a set without one reads as 7.3 (before versions were kept).
assert.equal(core.TC_PATCH,'7.3','the built-in sets are for TC 7.3');
assert.equal(core.buildPatch({}),'7.3');
for(const tv of ['7.3','7.4','7.9'])assert.equal(core.readBuildCode(core.shortCode({...ob,tv}))?.tv,tv,'patch '+tv+' travels');
assert.equal(core.readBuildCode(core.shortCode(ob))?.tv,'7.3','an old set reads as 7.3');
// Broken input never throws.
for(const bad of ['2','2A','2AAAA','2____','2'+'A'.repeat(400),'2%%%','RN-BiS:2','#rn-bis=2Zz'])assert.doesNotThrow(()=>core.readBuildCode(bad),bad);
for(const bad of ['2','2A','2AAAA','2____'])assert.equal(core.readBuildCode(bad),null,bad+' reads as nothing');
const cut=os.slice(0,20);assert.equal(core.readBuildCode(cut),null,'a cut short code reads as nothing');
// No short form: shared reference (base), unknown materia id.
assert.equal(core.shortCode({...ob,base:ob}),null,'a shared reference has no short form');
assert.equal(core.shortCode({...ob,p:ob.p.map((r,i)=>i?r:[r[0],r[1],[999999],null,''])}),null,'unknown materia has no short form');

console.log('bis-short-code: ok ('+sets+' built-in sets, '+short+' short codes, '+relic+' with a relic allocation; longest share address '+longest+' characters)');
