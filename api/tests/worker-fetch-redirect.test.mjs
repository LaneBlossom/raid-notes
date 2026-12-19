// Cloudflare Workers（workerd）的 fetch 只接受 redirect:'follow' 或 'manual'。
// 'error' 會直接丟 TypeError（要另開 fetch_redirect_error 相容旗標），Node 卻接受，所以其他測試抓不到。
// 2026-12-20 正式站 Google 綁定就是這樣出錯（POST google/finish → TypeError，伺服器出錯了）；Discord 綁定也一樣。
// 不跟隨轉址請用 'manual'，再檢查 response.ok（3xx 不是 ok）。
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const dir=new URL('../',import.meta.url);
const toml=readFileSync(new URL('wrangler.toml',dir),'utf8');
const flagOn=/compatibility_flags\s*=\s*\[[^\]]*["']fetch_redirect_error["']/.test(toml);
let checked=0;const bad=[];
for(const f of readdirSync(dir).filter(f=>f.endsWith('.js'))){
 const lines=readFileSync(new URL(f,dir),'utf8').split(/\r?\n/);checked++;
 lines.forEach((l,i)=>{if(/redirect\s*:\s*['"]error['"]/.test(l))bad.push(f+':'+(i+1));});
}
assert.ok(checked>=5,'api/*.js 應該至少有 5 個檔，實際 '+checked);
assert.deepEqual(flagOn?[]:bad,[],'Workers 不支援 fetch 的 redirect:"error"，請改成 "manual" 再檢查 ok：'+bad.join(', '));
// 對照：這條規則真的會抓到
assert.ok(/redirect\s*:\s*['"]error['"]/.test("fetch(u,{redirect:'error'})"));
console.log('Worker fetch: no redirect:"error" in '+checked+' api files PASS');
