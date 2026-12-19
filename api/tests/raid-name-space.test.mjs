// 極神的名稱一律寫「極永恆黑暗」，「極」和副本名中間不空格（走查 2026-12-20 S-7：揪團寫成「極 永恆黑暗」，
// 固定團、首頁寫「極永恆黑暗」）。空格是組字時寫成 '極 '+名稱 帶進來的，Discord 看板和 BiS 來源說明也各有一份。
// 這裡掃版本庫裡的頁面和程式：不能有「極 」接中文字，也不能有 '極 '+ 這種組字。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const root=new URL('../../',import.meta.url);
const files=execFileSync('git',['ls-files','*.html','*.js','*.mjs','*.py','*.json'],{cwd:root,encoding:'utf8'}).split('\n').filter(Boolean)
  .filter(f=>!f.startsWith('tools/ocr-truth/')&&f!=='api/tests/raid-name-space.test.mjs');
const bad=[];
for(const f of files){
  const src=readFileSync(new URL(f,root),'utf8');
  src.split('\n').forEach((line,i)=>{
    if(/極 [一-鿿]/.test(line)||/['"`]極 ['"`]\s*\+/.test(line))bad.push(`${f}:${i+1}`);
  });
}
assert.deepEqual(bad,[],'極神名稱中間不空格：'+bad.slice(0,10).join('、'));
console.log(`raid-name-space: ${files.length} files, 極 and the raid name are written together everywhere`);
