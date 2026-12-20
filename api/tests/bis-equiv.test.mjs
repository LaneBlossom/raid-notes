// 等效 (bis-compare model equivPiece): two different pieces, or the same piece with other materia, count as 等效 only when
// their stats after sync and caps (bis-core assess().synced, what the set's totals add) are exactly the same.
// One point apart is 不同; the same piece and materia is 相同 (not 等效). Real examples from the catalog.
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
for(const f of ['bis-core.js','bis-compare.js'])runInNewContext(readFileSync(new URL(f,root),'utf8'),sandbox,{filename:f});
const data={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
const core=sandbox.BisCore.create(data),M=sandbox.BisCompareModel.create(core,data);
const byName=n=>{const g=core.gearFor('WHM').find(x=>x.n===n);assert.ok(g,'in the catalog: '+n);return g};
const row=(g,melds=[])=>({gear:g,melds,choice:''});

// 絕亞 (i475 sync): a savage piece and a crafted one with the same stats after sync.
const tea=M.ctx('tea','WHM',null);
const a=byName('伊甸之晨治癒套袖'),b=byName('阿爾馬斯提治癒手套');
assert.equal(M.equivPiece(tea,row(a),row(b)),true,'i530 零式 = i525 製作 at i475');
assert.equal(M.equivPiece(tea,row(a),row(a)),false,'the same piece is 相同, not 等效');
// One point apart: 不同.
for(const k of Object.keys(tea.assess(b,[]).synced)){
 const off={...b,id:b.id+9e6,v:{...b.v,[k]:(b.v[k]||0)-((b.v[k]||0)>tea.assess(b,[]).synced[k]?(b.v[k]-tea.assess(b,[]).synced[k]+1):1)}};
 assert.equal(M.equivPiece(tea,row(a),row(off)),false,'one point less of '+k+' is 不同');
}
// Synced pieces: materia do not count, so other materia on the same piece are 等效.
const stones=Object.entries(data.stones).filter(([,s])=>s[0]==='c').map(([id])=>+id);
assert.equal(M.equivPiece(tea,row(a,[stones.at(-1)]),row(a,[])),true,'絕亞: materia on an i530 piece do not count after sync');
// No sync (中重量級零式): other materia change the stats, so 不同.
const cr=M.ctx('cruiser','WHM',null),top=core.gearFor('WHM').find(g=>g.slot==='手'&&g.il>=760&&core.tcAllowed(g)&&(data.meldData[g.id]?.[0]||0)>=2);
const big=Object.entries(data.stones).filter(([,s])=>s[0]==='c').sort((x,y)=>y[1][1]-x[1][1])[0][0],dh=Object.entries(data.stones).filter(([,s])=>s[0]==='h').sort((x,y)=>y[1][1]-x[1][1])[0][0];
assert.equal(M.equivPiece(cr,row(top,[+big]),row(top,[+dh])),false,'中重量級零式: 暴擊 vs 直擊 materia is 不同');
console.log('bis-equiv: ok (零式 i530 = 製作 i525 at 絕亞 i475; one point less is 不同; materia ignored under sync, counted without it)');
