
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const nodes=[];
class Element {
 constructor(tag){this.tagName=tag;this.children=[];this.classList={add(){},toggle(){}};nodes.push(this);}
 append(...child){this.children.push(...child)} before(){} after(){} setAttribute(){} addEventListener(){}
 showModal(){this.open=true;}
}
const anchor=new Element('button'),body=new Element('body');
let outgoing=0;const explode=()=>{outgoing++;throw Error('demo accessed live account or network');};
const window={RaidNoteShareConfig:{duty:'m8s-tour',demo:true},RaidNoteSnapshot:async()=>[{id:'r1',time:'0:32',name:'第一下',plan:'團減',images:[]}]};
runInNewContext(readFileSync(new URL('../../rn-note-share.js',import.meta.url),'utf8'),{
 window,location:{hostname:'localhost'},fetch:explode,localStorage:{getItem:explode},navigator:{clipboard:{writeText:explode}},
 Event,dispatchEvent(){},document:{title:'時間軸筆記導覽｜Raid Notes',body,createElement:tag=>new Element(tag),createTextNode:x=>x,querySelector:s=>s==='#edit-btn'?anchor:null},
});
const share=nodes.find(n=>n.id==='rn-share-link');
assert.equal(share.textContent,'分享連結');
await share.onclick();
const form=nodes.find(n=>n.tagName==='form');
assert(form);
assert(nodes.some(n=>n.textContent==='模擬發布'));
await form.onsubmit({preventDefault(){}});
assert(nodes.some(n=>n.textContent?.includes('沒有建立正式連結')));
assert.equal(outgoing,0);
console.log('Publish-demo shares the native control and dialog, no auth, clipboard or network request');
