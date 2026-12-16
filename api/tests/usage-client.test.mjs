
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const js=readFileSync(new URL('../../rn-usage.js',import.meta.url),'utf8');
function boot({state,answer,search='',opt=false,qa=false}={}){
 let clock=10000;
 const requests=[],timer=[],events={};
 const store=new Map();if(opt)store.set('rn-usage-opt-out','1');
 const fake=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)});
 const account=code=>store.set('raid-notes-sched', JSON.stringify({me:code?{code}:null}));account(state);
 const deliver=(key,event={})=>events[key]?.(event);
 class FakeDate extends Date {constructor(v){super(v??clock)}static now(){return clock}}
 const window={addEventListener:(k,f)=>{events[k]=f}};
 const document={visibilityState:'visible',hasFocus:()=>true,addEventListener:()=>{}};
 const fetch=async(url,opts)=>{
  requests.push([url.split('/').pop(),opts]);
  if(url.endsWith('eligibility'))return {ok:answer!==null,json:async()=>({allowed:answer})};
  return {ok:true};
 };
 runInNewContext(js,{window,document,navigator:{onLine:true},URLSearchParams,location:{hostname:'localhost',pathname:'/bis-check.html',search},crypto,Date:FakeDate,AbortController,clearTimeout:()=>{},localStorage:fake(store),sessionStorage:fake(new Map(qa?[['rn-usage-qa','1']]:[])),fetch,setTimeout:(f,ms)=>timer.push([f,ms]),setInterval:()=>{}});
 return {requests,deliver,account, async advance(ms=1400){
   clock+=ms;for (const [f,ms] of timer.splice(0))if(ms<2000)f();
   await new Promise(resolve=>setImmediate(resolve));
 }};
}
for(const opts of [{opt:true},{qa:true},{search:'?qa=1',state:'owner',answer:false},{search:'?demo'}]){
 const b=boot(opts);await b.advance();assert.deepEqual(b.requests,[]);
}
for(const answer of [false,null,true]){
 const b=boot({state:'owner',answer});b.deliver('rn-flow',{detail:{flow:'gear_photo',phase:'started'}});b.deliver('error');
 await b.advance();assert.equal(b.requests[0][0],'eligibility');
 assert.equal(b.requests.filter(([x])=>x==='event').length,answer===true?1:0);
 if(answer===true){const [_,opt]=b.requests.at(-1);assert.equal(opt.credentials,'omit');assert(!opt.headers.Authorization);assert(!opt.body.includes('owner'));assert.equal(JSON.parse(opt.body).errors,0);assert.equal(JSON.parse(opt.body).audience,'signed_in');}
}
const anon=boot();anon.account('late-admin');await anon.advance();assert.deepEqual(anon.requests.map(([x])=>x),['eligibility']);
const signedOut=boot();await signedOut.advance();assert.deepEqual(signedOut.requests.map(([x])=>x),['event']);assert.equal(JSON.parse(signedOut.requests[0][1].body).audience,'guest');
const returning=boot({state:'visitor',answer:true});await returning.advance();
const first=JSON.parse(returning.requests.find(([x])=>x==='event')[1].body).page;
await returning.advance(30000);returning.deliver('focus');await returning.advance(32000);returning.deliver('focus');await returning.advance();
const visits=returning.requests.filter(([x])=>x==='event').map(([_,cfg])=>JSON.parse(cfg.body).page);
assert(visits.length>=2);assert(visits.every(page=>page===first));
console.log('Owner/visitor eligibility, fail-closed behavior, legacy opt-out and QA exclusion PASS');
