import fs from 'fs';import {readCsv} from './csv.mjs';
const ja=readCsv('ja-Item.csv');const cat=ja.col('ItemUICategory'),nm=ja.col('Name');
const byJa=new Map(ja.rows.filter(r=>r[cat]==='46').map(r=>[r[nm],r[0]]));
const out={};
for(const id of fs.readFileSync('fuu-ids.txt','utf8').split(/\s+/).filter(Boolean)){
 const s=fs.readFileSync('fuu/'+id+'.html','utf8');const sets=[];
 const re=/<h2 id="fr-loadout-\d+-equipment-\d+">([^<]*)|<div class="fr-food"><strong>食事：<\/strong>(?:<img[^>]*>)?<span>([^<]*)<\/span>/g;let m;
 while((m=re.exec(s))){if(m[1]!==undefined)sets.push({name:m[1].trim(),food:null});else if(sets.length){const f=m[2].trim();sets.at(-1).food=f;sets.at(-1).foodId=byJa.get(f)||null;}}
 out[id]=sets;
}
fs.writeFileSync('fuu-foods.json',JSON.stringify(out,null,1));
const all=Object.values(out).flat();console.log('sets',all.length,'nofood',all.filter(x=>!x.food).length,'unmapped',[...new Set(all.filter(x=>x.food&&!x.foodId).map(x=>x.food))]);
const cnt={};for(const x of all)cnt[x.food+'='+x.foodId]=(cnt[x.food+'='+x.foodId]||0)+1;console.log(cnt);
