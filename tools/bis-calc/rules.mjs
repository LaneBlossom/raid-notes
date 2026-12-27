// The rules of the three sets (site owner, 2026-12-25), checked on out files by the gear itself: names and item ids
// written here, not the search's labels (acquire, savage, cost). A set that breaks one is listed.
//   node tools/bis-calc/rules.mjs [folder of out files]      exit 1 when anything is listed
// All three, and what each wears without the relic (noRelic): no field-zone gear (優雷卡, 博茲雅, 新月島 armor), no deep
//   dungeon weapon, nothing no longer handed out or without a known source. noRelic: no relic weapon of any kind, same GCD, chosen by the same
//   rules among sets without one.
// 畢業: the strongest of the three. 平衡: within 0.5% of 畢業 with the fewest savage pieces, no ultimate weapon; when no set
//   without an ultimate weapon comes that close, within 0.5% of the strongest without one. 開荒: no savage piece, no
//   ultimate weapon, within 0.5% of the strongest such set.
// 平衡 and 開荒: a relic shield only with the sword of the same relic step (they are had together).
//   開荒 of a savage duty: no upgraded tomestone gear of its own tier either (TIER_UPGRADE, 2026-12-27).
//   And 平衡 is never weaker than 開荒 of the same tier (2026-12-27).
// A savage piece: a savage drop or book piece, or gear upgraded with a material only savage gives, of any tier. On the TC
//   server that is the Augmented Historia weapon (and shield): its armor and accessories, and all of Augmented Quetzalli,
//   take materials also sold for hunt rewards and alliance raid coins (official TC notes 7.1, 7.15, 7.3).
import {readdirSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';

const ids=text=>{const r=text.split(',').map(x=>x.split('-').map(Number));return id=>r.some(([a,b])=>id>=a&&id<=(b??a))};
const WEAPON=['武器','盾牌'];
const SAVAGE=/^(Babyface Champion|Dark Horse Champion|Abyssos |Asphodelos |Ascension |Edengrace |Edenchoir |Edenmorn |Omega |Genji |Diamond (?!Zeta )|Exquisite |(Book|Word) of Grace$|Abysseia$|Call of the Abyss$)|^Omegafire$| of Ascension$/;
const ULTIMATE=ids('20959-20974,22868-22883,28289-28306,36943-36962,39164-39183,43642,43663,44721-44742');
const DEEP=ids('22977-22992,27379-27380,35759,35777,39184-39223,43635-43637,43656-43658');
const RELIC=ids('17817-17832,21942-22005,22925-22972,24039-24086,24643-24722,30228-30245,30767-30802,32651-32686,33462-33479,38400-38419,39144-39163,39920-39939,40932-40951,47006-47027,47869-47890');
const FIELD=/^(Arcanaut's |Anemos |Elemental |(Augmented )?(Bozjan|Law's Order|Blade's) )/;
// Eureka Artifact Armor (i335-345) has the names of the level 70 artifact sets.
const EUREKA=/^(Chivalrous|Brutal|Pacifist's|Trueblood|Myochin|Kage-kakushi|Constellation|Storyteller's|Seventh Heaven|Seventh Hell|Orator's|Abyss|Channeler's|Duelist's|Gunner's) /;
const GONE=ids('19203-19280,21321-21398,23394-23471,25468-25547,27381-27384,29179-29258,32418-32497,35095-35169,37931-38005,40015-40089,41081');
export const isSavage=g=>SAVAGE.test(g.en||'')||WEAPON.includes(g.slot)&&/^Augmented Historia /.test(g.en||'');
export const isUltimate=g=>WEAPON.includes(g.slot)&&ULTIMATE(g.id);
export const isRelicWeapon=g=>WEAPON.includes(g.slot)&&(!!g.custom||RELIC(g.id));
export const isFieldGear=g=>WEAPON.includes(g.slot)?DEEP(g.id):FIELD.test(g.en||'')||EUREKA.test(g.en||'')&&g.il>=335&&g.il<=345;
// The upgraded tomestone gear of a savage duty's own tier.
export const TIER_UPGRADE={cruiser:/^Augmented Historia /};
export const isTierUpgrade=(duty,g)=>!!TIER_UPGRADE[duty]?.test(g.en||'');
export const isGone=(ctx,g)=>GONE(g.id)||ctx.itemRoute(g).type==='unknown';

// How hard to get, by where the page says it comes from: a normal or 24-man raid is no harder than a dungeon.
const hardness=(ctx,g)=>{const r=ctx.itemRoute(g);return isSavage(g)?5:g.slot==='盾牌'&&isRelicWeapon(g)?0:r.type==='raid'||r.type==='oldraid'?(r.short==='滅暗雲'?4:3):ctx.routeLevelOf(g)};
export const LOSS=.005;
const LABEL={graduation:'畢業',balanced:'平衡',progression:'開荒'};
// Every breach in one duty's out file, as {rule, where, what}.
export function breaches(core,out){
 const list=[],E=1e-6;
 for(const [job,j] of Object.entries(out.jobs)){
  const ctx=core.context({duty:out.duty,job}),by=new Map(ctx.catalog.map(g=>[g.id,g]));
  for(const t of j.tiers){
   if(t.unreachable)continue;
   const at=`${out.duty} ${job} ${t.gcd}`,gear=b=>b.p.map(p=>by.get(p[1])),bad=(rule,where,what='')=>list.push({rule,where:`${at} ${where}`,what});
   for(const v of Object.keys(LABEL)){
    const relic=gear(t[v].build).some(isRelicWeapon),alt=t[v].noRelic;
    for(const [build,name] of [[t[v].build,LABEL[v]],[alt?.build,LABEL[v]+'不刷光武']])for(const g of build?gear(build):[]){
     if(!g){bad('不在裝備庫',name);continue}
     if(isFieldGear(g))bad('獨立地圖或深層迷宮',name,g.n);
     if(isGone(ctx,g))bad('已換不到或來源待核對',name,g.n);
     if(v!=='graduation'&&(isUltimate(g)||ctx.requiresThisClear(g,out.duty)))bad('用了絕本武器',name,g.n);
     if(v==='progression'&&isSavage(g))bad('開荒用了零式',name,g.n);
     if(v==='progression'&&isTierUpgrade(out.duty,g))bad('零式開荒用了同層強化神典石裝',name,g.n);
     if(build!==t[v].build&&isRelicWeapon(g))bad('替代套還是光武',name,g.n);
    }
    if(relic&&!alt?.build)bad('有光武卻沒有替代套',LABEL[v]);
    if(alt?.build&&alt.gcd!==t.gcd)bad('替代套 GCD 不同',LABEL[v]+'不刷光武',alt.gcd);
   }
   for(const v of ['balanced','progression']){
    const [sword,shield]=['武器','盾牌'].map(k=>gear(t[v].build).find(g=>g?.slot===k));
    if(shield&&isRelicWeapon(shield)&&!(sword&&isRelicWeapon(sword)&&sword.il===shield.il))bad('光武盾沒有配同一把光武劍',LABEL[v],shield.n);
   }
   // The choice itself, among the sets as they are and among those without a relic (a set that wears none stands for itself).
   const alone=v=>t[v].noRelic?.build?t[v].noRelic:t[v];
   choose(t.graduation,t.balanced,t.progression,'');
   if(Object.keys(LABEL).some(v=>t[v].noRelic?.build))choose(alone('graduation'),alone('balanced'),alone('progression'),'不刷光武');
   function choose(G,B,P,tag){
    const L=k=>LABEL[k]+tag,savage=s=>gear(s.build).filter(isSavage).length,clean=s=>!gear(s.build).some(isUltimate),hard=s=>gear(s.build).reduce((a,g)=>a+hardness(ctx,g),0);
    if(B.score>G.score+E||P.score>G.score+E)bad('畢業不是最強',L('graduation'),`${G.score} 平衡 ${B.score} 開荒 ${P.score}`);
    if(P.best&&P.score<P.best*(1-LOSS)-E)bad('開荒離最強開荒超過 0.5%',L('progression'),`${P.score} / ${P.best}`);
    // The floor of 平衡: 畢業, or the strongest set without an ultimate weapon when that one is itself too far from it.
    const top=P.best||P.score,noUltimate=Math.max(B.noUltimate||0,top,...[G,B,P].filter(clean).map(s=>s.score));
    const floor=Math.max((noUltimate>=G.score*(1-LOSS)-E?G.score:noUltimate)*(1-LOSS),P.score)-E;
    if(B.score<P.score-E)bad('平衡比開荒弱',L('balanced'),`${B.score} < ${P.score}`);
    if(B.score<floor)bad('平衡離得太遠',L('balanced'),`${B.score} < ${floor.toFixed(6)}`);
    // Fewest savage pieces, then the easiest, as far as the other sets of the tier can tell: 開荒 has no savage piece.
    if(savage(B)&&top>=floor)bad('平衡的零式可以更少',L('balanced'),`${savage(B)} 件；0 件就有 ${top}`);
    if(clean(G)&&savage(B)>savage(G))bad('平衡的零式比畢業多',L('balanced'));
    for(const s of [G,P])if(clean(s)&&s.score>=floor&&savage(s)===savage(B)&&hard(s)<hard(B))bad('平衡可以更好拿',L('balanced'),'同一檔另一套同樣零式件數、更好拿');
    for(const [k,s] of [['graduation',G],['balanced',B],['progression',P]])if(s.savage!==undefined&&s.savage!==savage(s))bad('零式件數記錯',L(k),`${s.savage}，實際 ${savage(s)}`);
   }
  }
 }
 return list;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
 const {loadSite}=await import('./engine.mjs'),{core}=loadSite();
 const dir=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('./out/',import.meta.url);
 let n=0;
 for(const f of readdirSync(dir).filter(x=>/^[a-z]+\.json$/.test(x))){
  const out=JSON.parse(readFileSync(new URL(f,dir),'utf8')),list=breaches(core,out),by=new Map();n+=list.length;
  for(const b of list)by.set(b.rule,[...(by.get(b.rule)||[]),b]);
  console.log(`${out.duty}（engine ${out.engine}）：${list.length?list.length+' 處不合規':'都合規'}`);
  for(const [rule,l] of by)console.log(`  ${rule} ${l.length}：`+l.slice(0,4).map(b=>b.where.replace(out.duty+' ','')+(b.what?'（'+b.what+'）':'')).join('、')+(l.length>4?'…':''));
 }
 process.exitCode=n?1:0;
}
