// 下一步 card (bis-near-card.js): a plan that lands on the target (within the 0.01% the card shows) says 換完和目標一樣,
// not 「換完比目標高 0.00%」 or 「換完還差 0.00%」; a real gap still says how much, either way. The card is drawn here with
// stand-ins for the model (the plan is given, not searched), so only its words are under test.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const root=new URL('../../',import.meta.url);
const sb={setTimeout:()=>0,clearTimeout:()=>{},URL,document:{activeElement:null,querySelector:()=>null}};sb.window=sb;
runInNewContext(readFileSync(new URL('bis-near-card.js',root),'utf8'),sb,{filename:'bis-near-card.js'});

function shown(after){
 const plan={state:'plan',mode:'today',now:98,after,gcd:{now:2.5,target:2.5,after:2.5},locked:[],steps:[],left:[],near:false};
 const el={hidden:true,innerHTML:'',dataset:{},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[]};
 const M={metrics:()=>({score:1,full:true}),pieceSig:()=>'x',moreGains:()=>[],nearBis:()=>plan,toBuild:()=>null,NEAR_SRC:{today:{market:1}}};
 const card=sb.BisNearCard.create({el:()=>el,core:{duties:{}},M,on:()=>true,read:()=>({duty:'uwu',job:'PLD',meal:null,ctx:{},cur:{},tgt:{}}),words:{more:false}});
 card.draw();
 return el.innerHTML.replace(/<[^>]+>/g,'');
}
const even=shown(100.004),evenBelow=shown(99.996),up=shown(100.5),down=shown(99.2);
assert.match(even,/換完和目標一樣/,'100.004%: 換完和目標一樣 ('+even+')');
assert.match(evenBelow,/換完和目標一樣/,'99.996%: 換完和目標一樣 ('+evenBelow+')');
for(const t of [even,evenBelow])assert.doesNotMatch(t,/(高|差) 0\.00%/,'no 0.00% gap said ('+t+')');
assert.match(up,/換完比目標高 0\.50%/,'100.5%: still says how much higher ('+up+')');
assert.match(down,/換完還差 0\.80%/,'99.2%: still says how much is left ('+down+')');
console.log('bis-near-card-even: ok (a plan on the target says 換完和目標一樣; 0.50% higher and 0.80% short still say so)');
