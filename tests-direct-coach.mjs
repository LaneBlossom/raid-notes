import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('./rn-direct-guide.js',import.meta.url),'utf8');
const place=runInNewContext(source.slice(source.indexOf('  function placeCoach'),source.indexOf('  function start'))+'\nplaceCoach');
const wide={left:8,right:1432,top:72,bottom:892};
const phone={left:8,right:382,top:72,bottom:720};
function check(view,mark,card,side){
 const p=place(view,mark,card);
 assert.equal(p.side,side);
 assert(p.x>=view.left&&p.x+card.width<=view.right&&p.y>=view.top&&p.y+card.height<=view.bottom);
 if(mark&&['right','left','below','above'].includes(side))assert(p.x>=mark.right||p.x+card.width<=mark.left||p.y>=mark.bottom||p.y+card.height<=mark.top);
}
check(wide,{left:440,right:600,top:200,bottom:240},{width:320,height:180},'right');
check(wide,{left:1150,right:1400,top:460,bottom:520},{width:320,height:180},'left');
check(phone,{left:35,right:320,top:200,bottom:246},{width:320,height:175},'below');
check(phone,{left:35,right:320,top:590,bottom:635},{width:320,height:175},'above');
check(phone,{left:35,right:320,top:850,bottom:890},{width:320,height:175},'dock');
check({...phone,bottom:410},{left:35,right:320,top:217,bottom:265},{width:320,height:175},'reserve');
assert.match(source,/render\(true\);position\(true\)/);
assert.doesNotMatch(source,/data-rn-guide="action"|rn-guide-video|target\.click\(\)/);
const input=name=>readFileSync(new URL(name,import.meta.url),'utf8');
for(const [file,markers] of [
  ['sched/sched.html',['id="tplCard"','data-wk="1"','data-conf=','id="mo"']],
  ['pool/pool_main.html',['id="tplOpen"','data-open=','id="backG"']],
  ['bis-check.html',['id="openGearPhoto"','data-cruiser-view="prog"','id="gcdTarget"']]
]){
 const html=input(file);
 for(const marker of markers)assert(html.includes(marker),file+': '+marker);
}
console.log('PASS BiS coachmark desktop/mobile geometry and reserved-space modes');
