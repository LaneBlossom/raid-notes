// Where a set comes from, on every BiS page (站主 2026-12-20: 哪些是我們自己算的，哪些是外站資料):
// - every built-in set names its original table: 外站, the site, the table's set name and an https link (M.presetSrc);
//   a table marked with a later version than 繁中服 has every piece checked as available in 繁中服;
// - the tag (BisUI.srcTag) says 本站計算 or 外站 in words and has a different border class, not only a colour;
// - a set saved to 我的配裝 keeps its source tag (bis-builds.js), and the drawer's label names the table;
// - every page lists the slots in one order (core.SLOT_VIEW: weapon, shield, armour, accessories), while set codes keep
//   theirs (so old share links still open).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8');
const raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>JSON.parse(raw[id]);
const sandbox={TextEncoder,TextDecoder,btoa,atob,Intl,URL};
sandbox.window=sandbox;sandbox.document={addEventListener(){},getElementById:()=>null};
for(const f of ['bis-ui.js','bis-core.js','bis-compare.js','bis-builds.js'])runInNewContext(readFileSync(new URL(f,root),'utf8'),sandbox,{filename:f});
const data={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
const core=sandbox.BisCore.create(data),M=sandbox.BisCompareModel.create(core,data),UI=sandbox.BisUI;

// Every built-in set: 外站, a known site, a set name, an https link.
const HOSTS=['ふうcだよ','The Balance／Etro','XivGear','喵叔孤風行／繁中高難攻略'];
let sets=0,later=0;
for(const d of Object.keys(core.duties))for(const j of Object.keys(core.profiles))(core.presetsFor(d)[j]||[]).forEach((p,i)=>{
 const s=M.presetSrc(d,j,i),w=d+' '+j+' '+p.name;sets++;
 assert.equal(s?.k,'ext',w+': 外站');
 assert.ok(HOSTS.includes(s.host),w+': a known site ('+s.host+')');
 assert.ok(s.title&&s.title.length<=120,w+': the table\'s set name');
 assert.match(s.url,/^https:\/\//,w+': the original table\'s link');
 if(p.marketRoute)assert.match(s.alt||'',/本站改/,w+': the market weapon is said to be changed here');
 // A table marked later than 繁中服 (e.g. PLD 80 TEA BiS (7.4)): every piece is one 繁中服 has.
 const v=/\((\d\.\d+)\)|\b(\d\.\d+)\s*$/.exec(s.title||'');const tv=v&&(v[1]||v[2]);
 if(tv&&parseFloat(tv)>parseFloat(core.TC_PATCH)){later++;
  const c=core.context({duty:d,job:j,reference:{kind:'preset',index:i}}),dr=c.referenceGearDraft({allowExample:false});
  for(const k of c.slots){const g=dr?.pieces?.[k]?.gear;assert.ok(g&&!g.simulated&&core.tcAllowed(g),w+' '+k+': in 繁中服 '+core.TC_PATCH)}}
});
assert.ok(sets>=400,'built-in sets: '+sets);
assert.ok(later>=1,'a table marked later than 繁中服 is checked ('+later+')');

// The tag: words and border class differ.
const own=UI.srcTag({k:'rn',tv:'7.3'}),ext=UI.srcTag({k:'ext',host:'XivGear',title:'PLD <b>',url:'https://xivgear.app/x'});
assert.match(own,/class="bui-src own"><b>本站計算<\/b><span>繁中服 7\.3<\/span>/,'本站計算・繁中服 7.3');
assert.match(own,/href="guides\.html#bis-calc">怎麼算的</,'本站計算 links to 怎麼算的');
assert.match(ext,/class="bui-src ext"><b>外站<\/b><span>XivGear・PLD &lt;b&gt;<\/span>/,'外站・site・set name, escaped');
assert.match(ext,/href="https:\/\/xivgear\.app\/x" target="_blank" rel="noopener noreferrer">原表 ↗</,'外站 links to the original table');
assert.ok(!/<a /.test(UI.srcTag({k:'ext',host:'X',title:'Y',url:'https://x'},{link:false})),'no link inside a button');
const css=readFileSync(new URL('bis-ui.css',root),'utf8');
assert.match(css,/\.bui-src\.ext\{[^}]*border-style:dashed/,'外站 has a dashed border (not colour alone)');

// 我的配裝 keeps the tag.
class Mem{constructor(){this.m=new Map()}get length(){return this.m.size}key(i){return [...this.m.keys()][i]??null}getItem(k){return this.m.has(k)?this.m.get(k):null}setItem(k,v){this.m.set(k,String(v))}removeItem(k){this.m.delete(k)}}
const B=sandbox.BisBuilds.create({core,model:M,storage:new Mem(),now:()=>1_700_000_000_000,newId:(()=>{let n=0;return ()=>'id'+(++n)})()});
const c=core.context({duty:'tea',job:'PLD',reference:{kind:'preset',index:0}}),pieces=c.referenceGearDraft({allowExample:false}).pieces;
const src=M.presetSrc('tea','PLD',0),r=B.add(M.toBuild(M.ctx('tea','PLD',null),pieces,'騎士 BiS'),{name:'騎士 BiS',src});
const kept=B.entry(r.entry.id).src;
assert.deepEqual({k:kept.k,host:kept.host,title:kept.title,url:kept.url},{k:'ext',host:'XivGear',title:'PLD 80 TEA BiS (7.4)',url:'https://xivgear.app/bis/pld/ultimate/tea'},'我的配裝 keeps the source tag');
assert.equal(B.srcLabel(B.entry(r.entry.id)),'外站・XivGear・PLD 80 TEA BiS (7.4)','the drawer names the table');
const r2=B.add(M.toBuild(M.ctx('tea','PLD',null),pieces,'本站'),{name:'本站',src:{k:'rn',tv:'7.3'},force:true});
assert.equal(B.srcLabel(B.entry(r2.entry.id)),'本站計算','本站計算 in the drawer');

// One slot order for every page; set codes keep their own.
assert.deepEqual([...core.SLOT_VIEW],['武器','盾牌','頭','身體','手','腿','腳','耳環','項鍊','手鐲','左戒','右戒'],'the game\'s order');
const pld=core.context({duty:'tea',job:'PLD'}),whm=core.context({duty:'tea',job:'WHM'});
assert.deepEqual([...pld.view],[...core.SLOT_VIEW],'paladin: weapon, shield, …');
assert.deepEqual([...whm.view],[...core.SLOT_VIEW].filter(k=>k!=='盾牌'),'no shield: the rest in the same order');
assert.equal(pld.slots.indexOf('盾牌'),6,'set codes keep the shield at index 6 (old links still open)');
// The words for where a set comes from are written once (BisUI.WORDS, 站主 2026-12-24: 外站 the same on every page):
// 我的配裝's labels are those words, and no BiS page script writes 外站原表 or the old BiS 推薦配裝 as its own string.
assert.equal(sandbox.BisBuilds.SRC.rn,UI.WORDS.rn,'我的配裝: 本站計算 as BisUI.WORDS');
assert.equal(sandbox.BisBuilds.SRC.ext,UI.WORDS.extTable,'我的配裝: 外站原表 as BisUI.WORDS');
for(const f of ['bis-compare.js','bis-sources.js','bis-quick.js','bis-set.js','bis-near-card.js']){
 const code=readFileSync(new URL(f,root),'utf8').split('\n').filter(l=>!/^\s*\/\//.test(l)).join('\n').replace(/\/\/[^'"\n]*$/gm,'');
 const hit=[...code.matchAll(/(['"`])((?:(?!\1).)*?(?:BiS 推薦配裝|外站原表)(?:(?!\1).)*?)\1/g)].map(m=>m[2]);
 assert.deepEqual(hit,[],f+': 外站 wording from BisUI.WORDS, not its own string: '+JSON.stringify(hit));
}
console.log('bis-src-tag: ok (one list of source words; '+sets+' built-in sets tagged 外站 with their table; '+later+' marked later than 繁中服, every piece checked; 我的配裝 keeps the tag; one slot order)');
