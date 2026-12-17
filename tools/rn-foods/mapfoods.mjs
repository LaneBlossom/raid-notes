import fs from 'fs';
const html=fs.readFileSync('D:/RaidNotes/bis-check.html','utf8');
const block=id=>JSON.parse(html.match(new RegExp('<script[^>]*id="'+id+'"[^>]*>([\\s\\S]*?)</script>'))[1]);
const all={tea:block('teaPresets'),...block('extraDutyPresets')};
const foods=JSON.parse(fs.readFileSync('foods-all.json','utf8'));
const fuu=JSON.parse(fs.readFileSync('fuu-foods.json','utf8'));
const xg={};for(const f of fs.readdirSync('.').filter(f=>/^xg-.*json$/.test(f))){try{const d=JSON.parse(fs.readFileSync(f));for(const s of d.sets||[])if(s.food)xg[f.slice(3,-5)+':'+s.name.trim()]=s.food;}catch{}}
// TW 7.3 lacks the 7.4 meals: swap for the TW meal with the same stat order (highest item level).
const sig=id=>foods[id].hq.map(x=>x[0]).join('-');
const twSwap=id=>{if(foods[id]?.tw)return +id;const s=sig(id);return +Object.entries(foods).filter(([k,f])=>f.tw&&sig(k)===s).sort((a,b)=>b[1].il-a[1].il)[0]?.[0]||null;};
const out={},misses=[];
for(const [duty,jobs] of Object.entries(all)){if(duty==='cruiser')continue;for(const [job,sets] of Object.entries(jobs))for(const p of sets){
 let src=null,from='';
 const url=p.sourceURL||'';
 if(/fuucdayo/.test(url)){const id=url.match(/gearset\/(\d+)/)[1];const hit=(fuu[id]||[]).filter(x=>x.name.normalize('NFKC')===(p.sourceSet||p.name).trim().normalize('NFKC'));if(hit.length)src=+hit[0].foodId;from='fuu';if(hit.length>1&&new Set(hit.map(h=>h.foodId)).size>1)misses.push('dup '+p.key);}
 else if(/xiv-gear-planner/.test(url)){src=xg[job.toLowerCase()+':'+(p.sourceSet||'').trim()]||null;from='xg';}
 else if(/etro\.gg/.test(url)){src=39872;from='etro';}
 // PLD and the first WAR set are RN-curated from the XivGear page whose sets all use 46003.
 if(!src&&(/^tea-pld-/.test(p.key)||p.key==='tea-war-73-shb-v1')){src=46003;from='xg-page';}
 if(!src)misses.push(duty+' '+job+' '+p.key+' '+from+' '+(p.sourceSet||p.name));
 out[p.key]=src?(twSwap(src)===src?[src]:[twSwap(src),src]):[];
}}
const used=new Set(Object.values(out).flat());for(const id of [46002,46003,46006,46007,46000,46001,46004,46005,46008,46009,39872,39876])used.add(id);
const db={};for(const id of [...used].sort().filter(id=>foods[id].tw))db[id]=[foods[id].tw||foods[id].en,foods[id].il,foods[id].hq.map(x=>[x[0],x[1],x[2]])];
const later={};for(const v of Object.values(out))if(v[1])later[v[1]]=[foods[v[1]].en,foods[v[1]].il,foods[v[1]].hq.map(x=>[x[0],x[1],x[2]])];
fs.writeFileSync('rnFoods.json',JSON.stringify({foods:db,later,presets:out}));
console.log('misses',misses);
const cnt={};for(const v of Object.values(out))cnt[v.join('<')]=(cnt[v.join('<')]||0)+1;console.log(cnt);
console.log(JSON.stringify(db).length, JSON.stringify(out).length);
