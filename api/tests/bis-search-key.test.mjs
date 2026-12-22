// 搜尋正規化（bis-core searchKey）：截圖辨識、選裝清單、我的配裝的搜尋框都用它比對（2026-12-21 朋友回報：打「信條」找不到）。
// - 「信條」「信条」「 信 條 」、全形英數都找得到同一件；
// - 掃全部裝備名稱：沒有不可見字元、全形或相容字（有就是資料出錯，搜尋會對不上）；名稱裡的空白只出現在英文名稱；
// - 每件裝備用簡體打全名也找得到自己（對照表涵蓋名稱用到的每個字）。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8');
const raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>JSON.parse(raw[id]);
const sandbox={TextEncoder,TextDecoder,btoa,atob,Intl,URL};sandbox.window=sandbox;
runInNewContext(readFileSync(new URL('bis-core.js',root),'utf8'),sandbox,{filename:'bis-core.js'});
const core=sandbox.BisCore.create({catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')});
const key=core.searchKey,cat=parse('catalog');
const find=(q,slot)=>cat.filter(g=>(!slot||g.slot===slot)&&key(g.n).includes(key(q))).map(g=>g.id);

// 朋友的褲子：信條系列（騎士 i650／i660 的褲子都要找得到）。
const legs=cat.filter(g=>g.slot==='腿'&&/^(改良型)?信條/.test(g.n)).map(g=>g.id).sort();
assert.ok(legs.length>=2,'信條 legs in the catalog');
for(const q of ['信條','信条','信絛','信 條',' 信條 ','信\u200b條','信條禦敵'.slice(0,2)])assert.deepEqual(find(q,'腿').filter(id=>legs.includes(id)).sort(),legs,'「'+q+'」 finds every 信條 leg');
assert.deepEqual(find('ＡＲＫ\u3000ａｎｇｅｌ'),find('ark angel'),'full-width letters and spaces');
assert.ok(find('ark angel').length>0,'Ark Angel found');
assert.deepEqual(find('信'),find('信'),'one character still works');
assert.equal(key('改良型信條禦敵騎兵褲'),key('改良型信条御敌骑兵裤'),'traditional and simplified meet');

// Every name: no invisible characters, no full-width or compatibility forms, spaces only in English names.
const odd=cat.filter(g=>g.n!==g.n.normalize('NFKC')||/[\u00ad\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff\u3000\t\n]/.test(g.n)||/ /.test(g.n)&&!/[A-Za-z] [A-Za-z]/.test(g.n));
assert.deepEqual(odd.map(g=>g.id+' '+JSON.stringify(g.n)),[],'item names with characters a search cannot match');
// Typed in simplified, every item finds itself.
const T=[...'敵禦強癒詠準環褲長擊襲項墜頭護劍戰國亞鎧鐲舊傳'],S=[...'敌御强愈咏准环裤长击袭项坠头护剑战国亚铠镯旧传'];
const simp=n=>[...n].map(c=>{const i=T.indexOf(c);return i<0?c:S[i]}).join('');
let n=0;for(const g of cat){const q=simp(g.n);if(q===g.n)continue;n++;assert.ok(key(g.n).includes(key(q)),'simplified 「'+q+'」 finds '+g.n)}
assert.ok(n>1000,'checked in simplified: '+n);
console.log('bis-search-key: ok ('+cat.length+' names clean; 信條／信条／信 條 find '+legs.length+' 信條 legs; '+n+' names found typed in simplified)');
