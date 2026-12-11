import assert from 'node:assert/strict';
import MitText from './mit_text.js';
const rows=[{id:'a',time:'00:30',name:'魔光 ①',part:'P1'},
  {id:'b',time:'00:30',name:'魔光 ②',part:'P2 本體'}, {id:'c',time:'02:20',name:'黑暗神聖',part:'P2 本體'}];
const slots=['MT','ST','H1'];
const S={MT:[['雪仇',60,'team']], ST:[['雪仇',60,'team'],['聖光幕簾',90,'team'],['鐵壁',90,'self']], H1:[['地星',60,'team']]};
const parse=s=>MitText.parse(s,rows,slots,k=>S[k]);
const p=parse('P2 00:30 ST 雪仇＋鐵壁 H1 地星\n魔光 ①：幕簾\n魔光 ST 雪仇\n02:19 陌生技能');
assert.deepEqual(p.map(x=>[x.id,x.s,x.k]),[['b','ST','雪仇'],['b','ST','鐵壁'],['b','H1','地星'],['a','ST','聖光幕簾'],['','ST','雪仇'],['c','', '']]);
assert.equal(p[4].choices.length,2); assert.equal(p[5].approx,true);
assert.equal(parse('黑暗神聖\nH1 地星')[0].id,'c');
const prior=[{s:'ST',k:'雪仇',t:'team'}];
const add=MitText.merge([{id:'b',s:'ST',k:'雪仇',t:'team'},{id:'b',s:'H1',k:'地星',t:'team'}],()=>prior);
assert.equal(add.count,1);assert.equal(add.changes.get('b').length,2);assert.equal(prior.length,1);
console.log('PASS: timing, phase, names, aliases, ambiguous input, additive merge');
