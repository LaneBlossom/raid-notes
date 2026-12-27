// 開荒 and savage gear: the page's packer (tools/bis-own-rule.mjs) and bis-calc (engine.mjs needsThisClear, group-qa)
// judge the same piece the same way. Fixed sample: what the engine said for these pieces on 2026-12-22 (acquire and
// needsThisClear, run on this branch's catalog), one of each kind group-qa named, and one savage piece the other way.
// The page's item route is kept beside each: it calls the first four 'upgrade' / 'raid', which is why the route is not
// the rule (改良型中庸 is crafted gear upgraded with tomes; 改良型舊日王國 and 改良型典禮 with tomes or alliance raid
// tokens; 次重量級 is this tier's normal raid).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {needsSavage, packKind, savagePiece as savageOf, altBad} from './bis-own-rule.mjs';

const SAMPLE=[ // id, name, item level, engine acquire, engine needsThisClear, page route
 [28447,'改良型中庸強攻項環',460,{kind:'old',label:'舊裝'},false,'upgrade'],
 [44791,'改良型舊日王國治癒貝雷帽',720,{kind:'old',label:'舊裝'},false,'upgrade'],
 [46942,'改良型典禮治癒兜帽',750,{kind:'other',label:'其他'},false,'upgrade'],
 [46424,'次重量級治癒頭戴設備',740,{kind:'other',label:'其他'},false,'raid'],
 [46677,'天選冠軍治癒頭戴設備',760,{kind:'savage',label:'零式'},true,'raid'],
];
const root=new URL('../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8'),raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const P=id=>JSON.parse(raw[id]);
const sb={TextEncoder,TextDecoder,btoa,atob,Intl,URL};sb.window=sb;
runInNewContext(readFileSync(new URL('bis-core.js',root),'utf8'),sb,{filename:'bis-core.js'});
const core=sb.BisCore.create({catalog:P('catalog'),dutyConfig:P('dutyConfig'),meldData:P('meldData'),stones:P('stones'),teaPresets:P('teaPresets'),
 extraDutyPresets:P('extraDutyPresets'),marketAlternatives:P('rnMarketAlternatives'),recipeResults:P('rnRecipeResults'),foods:P('rnFoods')});
const c=core.context({duty:'cruiser',job:'WHM'}),cat=P('catalog'),items=Array.isArray(cat)?cat:cat.items||Object.values(cat);
for(const [id,name,il,acq,engine,route] of SAMPLE){
 const g=items.find(x=>x.id===id);
 assert.ok(g&&g.n===name&&g.il===il,id+': still 「'+name+'」 i'+il+' in the catalog ('+(g&&g.n+' i'+g.il)+')');
 assert.equal(c.itemRoute(g).type,route,name+': the page\'s route is still '+route);
 assert.equal(needsSavage(acq),engine,name+' (acquire '+acq.kind+'): the packer says '+(needsSavage(acq)?'needs':'does not need')+' savage; bis-calc says '+(engine?'needs':'does not need'));
}
// What the packed files say for each acquire kind (配裝來源 and 換裝建議 read these): field (engine 5) as it is, not other,
// and never as needing savage; savage wins over anything else.
for (const [a, want] of [[{kind:'field',label:'獨立地圖（新月島兌換／優雷卡／博茲雅）'},['field']],[{kind:'savage'},['raid',0,'savage']],[{kind:'tomes',tomes:825},['tome',825]],
  [{kind:'ultimate'},['raid']],[{kind:'craft'},['craft']],[{kind:'old'},['old']],[{kind:'other'},['other']],[{kind:'relic'},['other']],[null,['other']]]) {
 assert.deepEqual(packKind(a),want,'packKind '+JSON.stringify(a));
 if(a?.kind==='field')assert.equal(needsSavage(a),false,'field does not need savage: a 開荒 with field gear stays');
}
// The packed 開荒 follow the rule, not one fixed set (engine 5 changed which pieces they wear): none has a piece packed as
// needing savage, and pieces the page's route calls 'upgrade' / 'raid' that need no savage (改良型中庸 and the like) are
// still in them — the ones the page's route used to drop.
const own=readFileSync(new URL('bis-own.js',root),'utf8'),has=JSON.parse(own.match(/has:(\{[^}]*\})/)[1]);
let progs=0,kept=0;const nrBad=[];const keptAt=new Set();
// Savage gear judged by the piece itself, not by the acquire kind the file carries (第 11 批: uwu 開荒 wore Diamond, which
// bis-calc had as 來源待核對). The page's route where it knows the piece (a savage tier's coffers and books, a savage
// upgrade paid in 斷章); old savage series it has no route for, by English name and item level (weapons +5): Deltascape
// Genji, Sigmascape Diamond (not Diamond Zeta, the i525 extreme weapons), Alphascape Omega, Anabaseios.
// The savage families bis-core cannot route are listed in tools/bis-own-rule.mjs (savagePiece), with the stand-in rule.
const savagePiece=savageOf;
const progSavage=[];
for(const [d,f] of Object.entries(has)){
 const jobs=JSON.parse(readFileSync(new URL('bis-own/'+f,root),'utf8')).jobs;
 for(const [j,x] of Object.entries(jobs))for(const t of x.tiers){
  if(!t.p)continue;progs++;
  const p=t.p==='g'?t.g:t.p,k=t.p==='g'?t.gk:t.pk;
  assert.ok(Array.isArray(k)&&k.length===p.length,d+' '+j+' '+t.gcd+': 開荒 says how each piece is had');
  k.forEach((x,i)=>assert.notEqual(x[2],'savage',d+' '+j+' '+t.gcd+': 開荒 piece '+p[i][1]+' needs savage'));
  const cj=core.context({duty:d,job:j});
  // 不刷光武 as a 開荒 shows it (pn; a 開荒 the same as 畢業 falls back to gn only when its own is the same): nothing that
  // needs this duty's clear (a 開荒 never wears it, so neither does its stand-in).
  const nr=t.pn||(t.p==='g'?t.gn:null);
  if(nr)for(const r of nr.p){const g=items.find(x=>x.id===r[1]);if(g&&cj.requiresThisClear(g,d))nrBad.push(d+' '+j+' '+t.gcd+' '+g.n)}
  for(const [w,s] of [['開荒',p],['開荒不刷光武',nr?.p]])for(const r of s||[]){const g=items.find(x=>x.id===r[1]);if(g&&savagePiece(cj,g))progSavage.push(d+' '+j+' '+t.gcd+' '+w+' '+g.n+'（'+g.en+' i'+g.il+'）')}
  p.forEach(r=>{const g=items.find(x=>x.id===r[1]);if(g&&['upgrade','raid'].includes(cj.itemRoute(g).type)){kept++;keptAt.add(d)}});
 }
}
// Engine 6 (站主 2026-12-25: 全部避開): no set the site packs — 畢業, 平衡, 開荒 or a 不刷光武 stand-in — wears armor or
// accessories from a field zone (優雷卡／博茲雅／新月島; the route says 'field', which never covers a weapon or shield,
// so a field 光武 stays). Field gear a player already wears is still told 要跑獨立地圖 by the card; that is not packed here.
const fieldBad=[];let packedSets=0;
for(const [d,f] of Object.entries(has)){
 const jobs=JSON.parse(readFileSync(new URL('bis-own/'+f,root),'utf8')).jobs;
 for(const [j,x] of Object.entries(jobs)){const cj=core.context({duty:d,job:j});
  for(const t of x.tiers)for(const [k,s] of [['畢業',t.g],['開荒',t.p],['平衡',t.b],['畢業不刷光武',t.gn?.p],['開荒不刷光武',t.pn?.p],['平衡不刷光武',t.bn?.p]]){
   if(!Array.isArray(s))continue;packedSets++;
   for(const r of s){const g=items.find(x=>x.id===r[1]);if(g&&cj.itemRoute(g).type==='field')fieldBad.push(d+' '+j+' '+t.gcd+' '+k+' '+g.n)}
  }}
}
// …and the original table never goes first (站主: the site's own sets are every page's default, target and
// recommendation; the table only checks them). Not when it wears field gear the site leaves out, not when it scores more
// without any (the packer prints those for group-qa), so no job says "ok: false" or carries a 原表 note.
const tableFirst=[];
for(const [d,f] of Object.entries(has))for(const [j,x] of Object.entries(JSON.parse(readFileSync(new URL('bis-own/'+f,root),'utf8')).jobs))
 if(x.tiers.length&&(x.ok!==true||x.why.length))tableFirst.push(d+' '+j+(x.why.length?'（'+x.why.join('；')+'）':''));
// 不刷光武 stand-ins (企劃 第 12 批): none the page would show has a piece altBad names — gone or unknown, the deep
// dungeons, still a relic, an ultimate weapon in 平衡／開荒, savage in 開荒. 開荒 is judged on what the page shows for it:
// pn, else gn when 開荒 is 畢業's own set (bis-compare noRelicPack), so a dropped pn never falls back to a wrong gn.
const altWrong=[];let altSets=0;
for(const [d,f] of Object.entries(has))for(const [j,x] of Object.entries(JSON.parse(readFileSync(new URL('bis-own/'+f,root),'utf8')).jobs)){
 const cj=core.context({duty:d,job:j});
 for(const t of x.tiers)for(const [k,n,name] of [['g',t.gn,'畢業'],['b',t.bn,'平衡'],['p',t.pn||(t.p==='g'?t.gn:null),'開荒']]){
  if(!n)continue;altSets++;
  for(const r of n.p){const g=items.find(v=>v.id===r[1]);const w=g?altBad(cj,g,k,d):['不在裝備表'];if(w.length)altWrong.push(d+' '+j+' '+t.gcd+' '+name+'不刷光武 '+(g?.n||r[1])+'（'+w.join('、')+'）')}
 }}
assert.deepEqual(altWrong,[],'不刷光武的替代不能有拿不到、深層迷宮、光武、平衡／開荒的絕本武器、開荒的零式：'+altWrong.length+' 件：'+altWrong.slice(0,12).join('；'));
assert.deepEqual(tableFirst,[],'原表分數較高也不能讓原表排在本站前面：'+tableFirst.join('；'));
assert.ok(packedSets>1000,'packed sets read: '+packedSets);
assert.deepEqual(fieldBad,[],'本站建議配裝不能有獨立地圖的防具飾品：'+fieldBad.join('；'));
assert.deepEqual(progSavage,[],'開荒（含和畢業同一套、不刷光武）不能有零式裝：'+progSavage.length+' 件：'+progSavage.join('；'));
assert.deepEqual(nrBad,[],'開荒的不刷光武不能是要先通關的裝備：'+nrBad.join('；'));
assert.ok(progs>0&&kept>0,'開荒 keep pieces the page route calls upgrade / raid but need no savage: '+kept+' in '+progs+' 開荒');
console.log('bis-own-rule: ok ('+packedSets+' packed sets without field armor; '+altSets+' 不刷光武 stand-ins as the page shows them, none gone, deep-dungeon, relic, ultimate (平衡／開荒) or savage (開荒); '+SAMPLE.length+' pieces judged as bis-calc does; acquire kinds packed, field as field and not savage; '+progs+' 開荒 without savage pieces, '+kept+' route upgrade/raid pieces kept in '+[...keptAt].join('/')+')');
