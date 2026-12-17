
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const testFile=readFileSync(new URL('../../mynotes.py',import.meta.url),'utf8');
const pages=[
 {k:'teab-',h:'tea-blank.html',id:'tea',c:'TEA',n:'絕亞歷山大'},
 {k:'tea-',h:'tea.html',id:'tea',c:'TEA',n:'絕亞歷山大（版主筆記）'},
];
const js=testFile.match(/JS = r'''<script>([\s\S]*?)<\/script>/)[1].replace('__PAGES__',JSON.stringify(pages));
class Node {
 constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.dataset={};this.classList={contains:x=>this.className===x};}
 append(node){this.children.push(node);node.parent=this;}
 remove(){this.parent.children=this.parent.children.filter(n=>n!==this);}
 closest(){return null;}
 getAttribute(k){return this[k]??null;}
 querySelector(sel){return this.children.find(n=>'.'+n.className===sel);}
 get childElementCount(){return this.children.length;}
}
const store=new Map();
function account(id){store.set('raid-notes-sched',JSON.stringify({me:id?{id,code:'never-persist'}:null}));}
function run(pathname,search='') {
 const drawer=new Node('a'),desktop=new Node('a'),home=new Node('section'),timeline=new Node('div');
 for(const n of [drawer,desktop]){n.href='tea-blank.html';n.textContent='空白筆記';}
 const doc={getElementById:x=>x==='home-note-search'&&pathname.endsWith('index.html')?home:x==='tl'&&!pathname.endsWith('index.html')?timeline:null,querySelectorAll:x=>x.startsWith('.gn a')?[desktop,drawer]:[],createElement:t=>new Node(t),addEventListener(){}};
 runInNewContext(js,{document:doc,location:{pathname,search},URLSearchParams,localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},addEventListener(){},MutationObserver:class{observe(){}}});
 return {drawer,desktop,home};
}
account('a');
const clean=run('/index.html');assert.equal(clean.drawer.textContent,'空白筆記');assert.equal(clean.home.children.length,0);
run('/tea-blank.html','?demo');assert(!store.has('rn-resume:acct:a'));
store.set('tea-custom',JSON.stringify({notes:{a:'my own note'}}));
run('/tea.html');
let {drawer,desktop,home}=run('/index.html');
assert.equal(drawer.href,'tea-blank.html');assert.equal(drawer.textContent,'空白筆記');assert.equal(desktop.href,'tea-blank.html');
assert(home.children[0].textContent.includes('絕亞歷山大'));
assert(!store.get('rn-resume:acct:a').includes('never-persist'));
account('b');assert.equal(run('/index.html').home.children.length,0);
run('/note-share.html','?note=anything');assert(!store.has('rn-resume:acct:b'));
assert.equal(JSON.parse(store.get('tea-custom')).notes.a,'my own note');
store.set('rn-resume:acct:a',JSON.stringify({views:{},saved:{id:'a'.repeat(36),title:'帳號筆記 A'}}));
assert.equal(run('/index.html').home.children.length,0);
account('a');assert.equal(run('/index.html').home.children[0].href,'note-share.html?note='+'a'.repeat(36));
console.log('Clean launcher, clean duty links, per-account recent route, demo/share exclusion PASS');
