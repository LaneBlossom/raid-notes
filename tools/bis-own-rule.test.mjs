// 開荒 and savage gear: the page's packer (tools/bis-own-rule.mjs) and bis-calc (engine.mjs needsThisClear, group-qa)
// judge the same piece the same way. Fixed sample: what the engine said for these pieces on 2026-12-22 (acquire and
// needsThisClear, run on this branch's catalog), one of each kind group-qa named, and one savage piece the other way.
// The page's item route is kept beside each: it calls the first four 'upgrade' / 'raid', which is why the route is not
// the rule (改良型中庸 is crafted gear upgraded with tomes; 改良型舊日王國 and 改良型典禮 with tomes or alliance raid
// tokens; 次重量級 is this tier's normal raid).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {needsSavage, packKind} from './bis-own-rule.mjs';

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
// The two 開荒 that the page's route used to drop are in the packed files again, each with its 中庸 piece.
const own=readFileSync(new URL('bis-own.js',root),'utf8'),has=JSON.parse(own.match(/has:(\{[^}]*\})/)[1]);
for(const [d,j,gcd,id] of [['ucob','SAM','2.14',28447],['tea','DNC','2.50',28453]]){
 const t=JSON.parse(readFileSync(new URL('bis-own/'+has[d],root),'utf8')).jobs[j]?.tiers.find(x=>x.gcd===gcd);
 const p=t?.p==='g'?t.g:t?.p;
 assert.ok(Array.isArray(p)&&p.some(r=>r[1]===id),d+' '+j+' '+gcd+': 開荒 is there with item '+id);
}
console.log('bis-own-rule: ok ('+SAMPLE.length+' pieces judged as bis-calc does; acquire kinds packed, field as field and not savage; ucob SAM 2.14 and tea DNC 2.50 開荒 back)');
