// What getting a piece takes, where the page's route type alone says it wrong (group-qa, batch 12): an old crafted piece's
// upgrade (強化兌換) is no savage material and has no M7S weekly floor, a 24-man raid or a normal raid is no savage, 職業裝
// is no tomestones. bis-core's c.routeNeed(g) gives the right words; the 下一步 card says them (今天換不到 and the relic's
// stand-in) and 換裝建議's how-to-get line drops the type's weekly limit. Real catalog and bis-core; the card is drawn with
// a given plan (not searched), so only its words are under test.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const html=readFileSync(new URL('bis-check.html',root),'utf8'),raw={};
for(const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g))raw[m[1]||m[2]]=m[3];
const parse=id=>JSON.parse(raw[id]);
const sb={TextEncoder,TextDecoder,btoa,atob,Intl,URL};sb.window=sb;
for(const f of ['bis-core.js','bis-compare.js'])runInNewContext(readFileSync(new URL(f,root),'utf8'),sb,{filename:f});
// The card on its own, as in bis-near-card-even.test (bis-compare.js would start its page with a document).
const cs={setTimeout:()=>0,clearTimeout:()=>{},URL,document:{activeElement:null,querySelector:()=>null}};cs.window=cs;
runInNewContext(readFileSync(new URL('bis-near-card.js',root),'utf8'),cs,{filename:'bis-near-card.js'});
const data={catalog:parse('catalog'),dutyConfig:parse('dutyConfig'),meldData:parse('meldData'),stones:parse('stones'),teaPresets:parse('teaPresets'),
 extraDutyPresets:parse('extraDutyPresets'),marketAlternatives:parse('rnMarketAlternatives'),recipeResults:parse('rnRecipeResults'),foods:parse('rnFoods')};
const core=sb.BisCore.create(data),M=sb.BisCompareModel.create(core,data);
const c=core.context({duty:'uwu',job:'PLD',meal:null});
const items=data.catalog.items||data.catalog;

// One named piece for each thing routeNeed says (group-qa's list, also in bis-old-source.test), with the type the page
// would otherwise go by; 限定贈品 has no piece to name.
const en=n=>{const g=items.find(x=>x.en===n);assert.ok(g,'catalog has '+n);return g};
const byNeed=new Map(Object.entries({'要打 24 人副本':'Orastery Pigaches of Healing','要打普通難度':'Edencall Breeches of Healing',
 '要打滅暗雲':'Clouddark Armor of Fending','要換強化材料':'Augmented Neo-Ishgardian Earring of Fending','要解職業任務':'Death Sickle',
 '要打狩獵':'Ronkan Rod','要打深層迷宮':'Empyrean Codex','已經換不到':'Deepshadow Axe'}).map(([n,e])=>[n,en(e)]));
for(const [n,g] of byNeed)assert.equal(c.routeNeed(g),n,g.en+': routeNeed says '+n);
assert.equal(c.routeNeed(en('Cruiser Bangle of Casting')),'要打普通難度','Cruiser Bangle of Casting: 要打普通難度');
// Where the type says it right, routeNeed is '' and the page keeps its own words and weekly limit.
const poet=en('Dai-ryumyaku Sune-ate of Fending'),ring=en('Augmented Quetzalli Ring of Fending'),tokens=items.find(g=>c.itemRoute(g).type==='tokens'&&!c.routeNeed(g));
for(const g of [poet,ring])assert.equal(c.routeNeed(g),'',g.en+': routeNeed says nothing');
assert.ok(M.obtainText(c,'手指',ring).week,'Augmented Quetzalli Ring of Fending keeps its weekly limit ('+JSON.stringify(M.obtainText(c,'手指',ring))+')');

// 換裝建議 (M.obtainText): no weekly limit from the type where routeNeed speaks; a plain tomestone piece keeps its limit.
for(const [n,g] of byNeed)assert.equal(M.obtainText(c,'頭',g).week,'',n+' ('+g.n+', '+c.itemRoute(g).type+'): no weekly limit');
assert.match(M.obtainText(c,'頭',tokens).week,/神典石每週最多/,'a tomestone piece still says its weekly limit');

// 下一步: 今天換不到 says routeNeed's words for each piece, and the relic's stand-in says them for its own weapon.
function card(left,relicAlt){
 const plan={state:'best',mode:'today',now:98,after:98,gcd:{now:2.5,target:2.5,after:2.5},locked:[],steps:[],left,near:false};
 const el={hidden:true,innerHTML:'',dataset:{},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[]};
 const Ms={...M,metrics:()=>({score:1,full:true}),pieceSig:()=>'x',moreGains:()=>[],nearBis:()=>plan,toBuild:()=>null,NEAR_SRC:M.NEAR_SRC};
 const k=cs.BisNearCard.create({el:()=>el,core:{duties:{uwu:['絕神兵']}},M:Ms,on:()=>true,relicAlt,icon:()=>'',
  read:()=>({duty:'uwu',job:'PLD',meal:null,ctx:c,cur:{},tgt:{}}),words:{more:false}});
 k.draw();return el.innerHTML.replace(/<[^>]+>/g,' ');
}
const left=[...byNeed].map(([n,g])=>({k:'頭',gear:g,melds:[],get:M.obtainText(c,'頭',g)}));
const shown=card(left);
assert.match(card([{k:'腳',gear:poet,melds:[],get:M.obtainText(c,'腳',poet)}]),/要存詩學/,'Dai-ryumyaku Sune-ate of Fending still says 要存詩學');
for(const [n,g] of byNeed){
 assert.ok(shown.includes(n),'今天換不到 says '+n+' for '+g.n);
}
const upg=byNeed.get('要換強化材料');
assert.ok(!/要打零式拿素材/.test(card([{k:'頭',gear:upg,melds:[],get:M.obtainText(c,'頭',upg)}])),'an old crafted upgrade is not 要打零式拿素材');
const relic=items.find(g=>c.itemRoute(g).type==='relic'&&(g.slot==='武器'||g.k==='武器'))||items.find(g=>c.itemRoute(g).type==='relic');
const altG=byNeed.get('要打 24 人副本');
const r=card([{k:'武器',gear:relic,melds:[],get:{type:'relic',how:'',week:'',cost:''}}],()=>({gear:altG,loss:1.5}));
assert.match(r,new RegExp('不刷光武的話：\\s*'+altG.n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'[^・]*・要打 24 人副本'),'the relic\'s stand-in says 要打 24 人副本 ('+r.slice(0,400)+')');
// A stand-in that hits harder than the set it stands in for (第 13 批: a 平衡's lossPct may be negative) says so, never
// 「整套少 -0.10%」; one that hits the same says 整套單擊相同.
for(const [loss,want] of [[-0.1,/整套單擊高 0\.10%/],[0.001,/整套單擊相同/],[1.5,/整套少 1\.50%/]]){
 const t=card([{k:'武器',gear:relic,melds:[],get:{type:'relic',how:'',week:'',cost:''}}],()=>({gear:altG,loss}));
 assert.match(t,want,'stand-in loss '+loss+' ('+t.slice(0,300)+')');assert.doesNotMatch(t,/少 -/,'no 少 -x%');
}
// 第 13 批: 改良型王國傳奇 (i760) armor and accessories are tome gear whose materials are also sold for hunt and 24-man
// raid tokens: 要素材強化 with the ways, never 要打零式拿素材; its sword still needs savage material.
{const cc=core.context({duty:'cruiser',job:'PLD',meal:null});
 for(const [e,k] of [['Augmented Historia Cuirass of Fending','身體'],['Augmented Historia Choker of Fending','項鍊']]){const g=en(e),o=M.obtainText(cc,k,g);
  assert.equal(o.need,'要素材強化',e+': 要素材強化 ('+JSON.stringify(o)+')');assert.match(o.week,/狩獵、24 人團本/,e+': says the hunt and 24-man ways');
  const t=card([{k,gear:g,melds:[],get:o}]);assert.ok(/要素材強化/.test(t)&&!/要打零式拿素材/.test(t),e+': 下一步 says 要素材強化 ('+t.slice(0,200)+')')}
 const sw=en('Augmented Historia Sword'),o=M.obtainText(cc,'武器',sw);assert.ok(!o.need&&/M7S/.test(o.week),'the sword keeps its savage material ('+JSON.stringify(o)+')');}
console.log('bis-route-need: ok ('+byNeed.size+' sayings: '+[...byNeed.keys()].join('、')+'; no type weekly limit with them; 下一步 says them, the relic stand-in too)');
