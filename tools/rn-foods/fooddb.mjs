import fs from 'fs';import {readCsv} from './csv.mjs';
const it=readCsv('Item.csv'),ia=readCsv('ItemAction.csv'),ifd=readCsv('ItemFood.csv'),bp=readCsv('BaseParam.csv');
const tw=JSON.parse(fs.readFileSync('tw-items.json','utf8'));
const c=n=>it.col(n),A=new Map(ia.rows.map(r=>[r[0],r])),F=new Map(ifd.rows.map(r=>[r[0],r]));
const bpName=new Map(bp.rows.map(r=>[r[0],r[bp.col('Name')]]));
const foods={};
for(const r of it.rows){if(r[c('ItemUICategory')]!=='46')continue;const a=A.get(r[c('ItemAction')]);if(!a||!['844','845','846'].includes(a[1]))continue;const f=F.get(a[3]);if(!f)continue;
 const g=(k,i)=>f[ifd.col(k+'['+i+']')];const st=hq=>[0,1,2].map(i=>[+g('BaseParam',i),+g(hq?'ValueHQ':'Value',i),+g(hq?'MaxHQ':'Max',i),g('IsRelative',i)]).filter(x=>x[0]);
 foods[r[0]]={en:r[c('Name')],il:+r[c('LevelItem')],tw:tw[r[0]]?.tw||null,nq:st(false),hq:st(true)};}
fs.writeFileSync('foods-all.json',JSON.stringify(foods));
const show=id=>{const f=foods[id];return id+' '+f.en+' i'+f.il+' tw='+f.tw+' HQ '+f.hq.map(x=>bpName.get(String(x[0]))+'('+x[0]+') '+x[1]+'%≤'+x[2]+(x[3]==='True'?'':' ABS')).join(', ')};
for(const id of [46000,46001,46002,46003,46006,46007,39872,39876,49239,49240,49243,49244,49245,44175,44177,44178,44181,44182])console.log(show(id));
