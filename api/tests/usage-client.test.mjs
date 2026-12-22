import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const js=readFileSync(new URL('../../rn-usage.js',import.meta.url),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function boot({state,answer,search='',opt=false,qa=false,config={usage:{enabled:true,heartbeatMinutes:5}},beacon=false,start=10000,eventReply={ok:true},apiRoot='http://127.0.0.1:8765',page='bis-check.html',ua='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',webdriver=false}={}){
 let clock=start;
 const requests=[],beacons=[],timer=[],intervals=[],events={},docEvents={};
 const store=new Map();if(opt)store.set('rn-usage-opt-out','1');if(apiRoot)store.set('raid-notes-api',apiRoot);  // 本機要設 raid-notes-api 才會送
 const fake=m=>({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)});
 const account=code=>store.set('raid-notes-sched', JSON.stringify({me:code?{code}:null}));account(state);
 const deliver=(key,event={})=>events[key]?.(event);
 class FakeDate extends Date {constructor(v){super(v??clock)}static now(){return clock}}
 const window={addEventListener:(k,f)=>{events[k]=f}};
 const document={visibilityState:'visible',hasFocus:()=>true,addEventListener:(k,f)=>{docEvents[k]=f}};
 const fetch=async(url,opts)=>{
  const name=url.split('/').pop();
  requests.push([name,opts]);
  if(name==='rn-config.json')return config===null?{ok:false}:{ok:true,json:async()=>config};
  if(name==='build-info.json')return {ok:true,json:async()=>({source:{commit:'fc8dff44aad10a4a5620a0eb4702b1c81709229a'}})};
  if(url.endsWith('eligibility'))return {ok:answer!==null,json:async()=>({allowed:answer})};
  return {ok:true,json:async()=>eventReply};
 };
 const navigator={onLine:true,userAgent:ua,webdriver};
 if(beacon)navigator.sendBeacon=(url,blob)=>{beacons.push(blob);return true;};
 runInNewContext(js,{window,document,navigator,URLSearchParams,URL,location:{hostname:'localhost',pathname:'/'+page,search,href:'http://localhost/'+page+search,origin:'http://localhost'},crypto,Date:FakeDate,Blob,AbortController,clearTimeout:()=>{},localStorage:fake(store),sessionStorage:fake(new Map(qa?[['rn-usage-qa','1']]:[])),fetch,setTimeout:(f,ms)=>timer.push([f,ms]),setInterval:(f,ms)=>intervals.push([f,ms])});
 const api=()=>requests.filter(([x])=>x!=='rn-config.json'&&x!=='build-info.json');
 const sent=()=>requests.filter(([x])=>x==='event').map(([_,o])=>JSON.parse(o.body));
 return {win:window,requests,api,sent,beacons,intervals,deliver,account,document,
  hide(){document.visibilityState='hidden';docEvents.visibilitychange?.();},
  show(){document.visibilityState='visible';docEvents.visibilitychange?.();},
  async advance(ms=1400){
   await tick();await tick();
   clock+=ms;for (const [f,ms] of timer.splice(0))if(ms<2000)f();
   await tick();await tick();
  },
  // Let `ms` pass in 30-second steps, running the page's own interval like a browser would.
  async run(ms){for(let t=0;t<ms;t+=30000){clock+=30000;for(const [f] of intervals)f();await tick();await tick();}},
 };
}
// 本機沒設 raid-notes-api：完全不送（連設定檔都不讀），避免本機測試送到正式站。
{const b=boot({state:'owner',answer:true,apiRoot:''});await b.advance();await b.run(6*60000);assert.deepEqual(b.requests,[]);}
// 測試工具開的瀏覽器（webdriver、無頭 Chrome、Playwright）完全不送，連設定檔都不讀；一般 Chrome 照常送。
for(const opts of [{webdriver:true},{ua:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36'},{ua:'Mozilla/5.0 Playwright/1.49'}]){
 const b=boot(opts);await b.advance();await b.run(6*60000);b.hide();assert.deepEqual(b.requests,[],JSON.stringify(opts));
}
{const b=boot({ua:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'});await b.advance();assert.deepEqual(b.api().map(([x])=>x),['event'],'一般瀏覽器要照常送');}
// Exclusions send nothing at all (not even the config read).
for(const opts of [{opt:true},{qa:true},{search:'?qa=1',state:'owner',answer:false},{search:'?demo'}]){
 const b=boot(opts);await b.advance();
 if(opts.state!=='owner')assert.deepEqual(b.requests,[]);else assert.deepEqual(b.api(),[]);
}
for(const answer of [false,null,true]){
 const b=boot({state:'owner',answer});b.deliver('rn-flow',{detail:{flow:'gear_photo',phase:'started'}});b.deliver('error');
 await b.advance();assert.equal(b.api()[0][0],'eligibility');
 assert.equal(b.api().filter(([x])=>x==='event').length,answer===true?1:0);
 if(answer===true){const [_,opt]=b.api().at(-1);assert.equal(opt.credentials,'omit');assert(!opt.headers.Authorization);assert(!opt.body.includes('owner'));assert.equal(JSON.parse(opt.body).errors,0);assert.equal(JSON.parse(opt.body).audience,'signed_in');
  // text/plain keeps the request "simple": no CORS preflight request is sent.
  assert.equal(opt.headers['Content-Type'],'text/plain');}
}
const anon=boot();anon.account('late-admin');await anon.advance();assert.deepEqual(anon.api().map(([x])=>x),['eligibility']);
const signedOut=boot();await signedOut.advance();assert.deepEqual(signedOut.api().map(([x])=>x),['event']);assert.equal(signedOut.sent()[0].audience,'guest');
// Eligibility is re-checked every 30 minutes (was 60 seconds); the visit keeps one page id.
const returning=boot({state:'visitor',answer:true});await returning.advance();
const first=returning.sent()[0].page;
await returning.run(31*60000);returning.deliver('focus');await returning.advance();
assert.equal(returning.api().filter(([x])=>x==='eligibility').length,2);
const visits=returning.sent().map(v=>v.page);
assert(visits.length>=2);assert(visits.every(page=>page===first));

// Heartbeat budget: one hour in the foreground is about 12 reports, not 120.
const hourLong=boot();await hourLong.advance();
await hourLong.run(60*60000);
const beats=hourLong.api().filter(([x])=>x==='event').length;
assert(beats>=11&&beats<=14,'reports in one foreground hour: '+beats);
assert(hourLong.intervals.every(([_,ms])=>ms===30000));
// Time is still counted locally in 30-second steps: the last report has (almost) the full hour.
const lastBeat=hourLong.sent().at(-1);assert(lastBeat.seconds>=3300,'seconds '+lastBeat.seconds);

// Switching windows costs nothing; hiding the tab reports at most once a minute; closing always reports.
const tabs=boot({beacon:true});await tabs.advance();
const before=tabs.api().length;
for(let i=0;i<4;i++){await tabs.run(30000);tabs.deliver('blur');tabs.deliver('focus');}  // time passes between switches
assert.equal(tabs.api().length,before);
await tabs.run(90000);tabs.hide();assert.equal(tabs.beacons.length,1);
tabs.show();await tabs.run(30000);tabs.hide();assert.equal(tabs.beacons.length,1,'second hide within a minute is not sent');
tabs.show();await tabs.run(30000);tabs.deliver('pagehide');assert.equal(tabs.beacons.length,2);
const closing=JSON.parse(await tabs.beacons.at(-1).text());assert.equal(closing.feature,'bis');assert.equal(typeof closing.hour,'string');
// Nothing new happened: a second close sends nothing.
tabs.deliver('pagehide');assert.equal(tabs.beacons.length,2);

// The minutes before the hour are reported under the hour that just ended.
const hourStart=Date.parse('2026-12-17T02:00:00Z');   // 10:00 Taiwan
const edge=boot({start:hourStart-3*60000});await edge.advance();
await edge.run(4*60000);
const periods=edge.sent().map(v=>v.hour);
assert(periods.includes('2026-12-17T09')&&periods.includes('2026-12-17T10'),JSON.stringify(periods));
const closingHour=edge.sent().filter(v=>v.hour==='2026-12-17T09').at(-1);assert(closingHour.hourSeconds>=150,'last seconds of 09:xx '+closingHour.hourSeconds);

// Switches: the Pages config stops everything; the Worker can tell pages to stop; a missing config keeps defaults.
const disabled=boot({config:{usage:{enabled:false}}});await disabled.advance();await disabled.run(10*60000);
assert.deepEqual(disabled.api(),[]);assert.equal(disabled.intervals.length,0);
const serverOff=boot({eventReply:{ok:true,off:true}});await serverOff.advance();await serverOff.run(20*60000);
assert.equal(serverOff.api().length,1);
const noConfig=boot({config:null});await noConfig.advance();assert.deepEqual(noConfig.api().map(([x])=>x),['event']);
// Without a readable config the built-in default is still a 5-minute heartbeat.
await noConfig.run(60*60000);const defaultBeats=noConfig.api().length;assert(defaultBeats>=11&&defaultBeats<=14,'default heartbeat: '+defaultBeats);
const slow=boot({config:{usage:{heartbeatMinutes:15}}});await slow.advance();await slow.run(60*60000);
const slowBeats=slow.api().length;assert(slowBeats>=4&&slowBeats<=6,'15-minute heartbeat: '+slowBeats);
// A2＋A6：錯誤位置（自家檔名、行號、類別）、版本、頁面和來源；不送訊息；同一位置只送一次，每頁次最多 4 個。
{
 const b=boot({search:'?ref=baha',beacon:true});await b.advance();
 assert.equal(b.sent()[0].source,'baha');assert.equal(b.sent()[0].path,'bis-check.html');assert.equal(b.sent()[0].where,undefined);
 const err=(filename,lineno,name)=>b.deliver('error',{target:b.win,filename,lineno,error:{name,message:'機密訊息 ABCD-EFGH-JKLM'}});
 err('http://localhost/bis-ui.js?v=3',120,'TypeError');
 await b.advance();await b.advance();
 const first=b.sent().at(-1);
 assert.deepEqual(first.where,[{file:'bis-ui.js',line:120,kind:'TypeError'}]);assert.equal(first.version,'fc8dff4');
 assert(!JSON.stringify(b.sent()).includes('機密訊息'));
 assert.equal(b.requests.filter(([x])=>x==='build-info.json').length,1);
 err('http://localhost/bis-ui.js?v=3',120,'TypeError');err('http://localhost/bis-check.html',7,'weird name!');err('https://cdn.example/a.js',1,'Error');
 b.deliver('unhandledrejection',{reason:{name:'RangeError',stack:'RangeError: x\n    at f (http://localhost/bis-core.js?v=9:88:3)'}});
 err('http://localhost/rn-five.js',5,'Error');
 b.deliver('pagehide');
 const next=JSON.parse(await b.beacons.at(-1).text());
 assert.deepEqual(next.where,[{file:'inline',line:7,kind:'unknown'},{file:'external',line:1,kind:'Error'},{file:'bis-core.js',line:88,kind:'RangeError'}],'重複的不再送，第 5 個位置不收');
 await b.run(6*60000);assert.equal(b.sent().at(-1).where,undefined,'送過就清掉');
}
{const b=boot({opt:true});b.deliver('error',{target:b.win,filename:'http://localhost/x.js',lineno:1});await b.advance();assert.deepEqual(b.requests,[]);}
// 配裝比較、分享的配裝、參考配裝來源也算 BiS，不算時間軸筆記（launch3 之後誤算成 timeline）；時間軸頁照舊。
for(const [page,feature] of [['bis-compare.html','bis'],['bis-set.html','bis'],['bis-sources.html','bis'],['bis-check.html','bis'],['bis-check-forward.html','bis'],['m8s.html','timeline']]){
 const b=boot({page});await b.advance();assert.equal(b.sent()[0]?.feature,feature,page);
}
console.log('Eligibility, exclusions, 5-minute heartbeat, hidden/close reports, hour boundary and both switches PASS');
