// 斷網時 fetch 會丟出瀏覽器的英文訊息（Failed to fetch／NetworkError…），直接顯示給玩家看不懂。
// 前端每個 fetch 都要就地接住，換成白話中文（例如「連不上伺服器，請確認網路後再試」），或確定失敗時畫面不顯示錯誤。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const FILES = ['sched/sched.html', 'pool/pool_main.html', 'userchip.py', 'mywk.py', 'notes_sync.js', 'sched_google.js',
  'rn-feedback.js', 'rn-note-share.js', 'rn-usage.js', 'rn-notebook.js'];
// 不換訊息也可以的地方：失敗時不會把錯誤顯示給玩家。
const SILENT = {
  'mywk.py': '「我的這週」背景更新，用 Promise.allSettled 收下失敗，不顯示錯誤',
  'rn-usage.js': '使用統計，失敗就略過',
  'rn-feedback.js': '外層 try/catch 會顯示中文的「沒送出」訊息',
};
const NET = /連不上 ?(伺服器|Discord)，請確認網路後再試/;
let n = 0;
for (const f of FILES) {
  const src = readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
  const re = /(?<![\w.])(?:window\.)?fetch\(/g;
  for (let m; (m = re.exec(src));) {
    n++;
    const line = src.slice(src.lastIndexOf('\n', m.index) + 1, m.index);
    const after = src.slice(m.index, m.index + 600);
    const stmtEnd = after.search(/;\s*\n|\n\s*\n/);
    const stmt = stmtEnd > 0 ? after.slice(0, stmtEnd + 1) : after;
    const wrapped = /try\{[^}]*$/.test(line) || /\.catch\(/.test(stmt);
    if (wrapped) {
      const near = src.slice(m.index, m.index + 900);
      // .catch(()=>null)、.catch(function(){}) 這類是安靜吞掉，不會顯示錯誤
      if (!SILENT[f] && !/\.catch\((\(\)=>(null|\{\})|function\(\)\{\})\)/.test(stmt)) assert.match(near, NET, f + '：fetch 失敗時沒有換成白話中文：' + after.slice(0, 80));
      continue;
    }
    assert.ok(SILENT[f], f + '：fetch 沒接住網路錯誤，斷網時會顯示英文：' + after.slice(0, 80));
  }
}
assert.ok(n >= 12, '找到的 fetch 太少（' + n + '），檢查是否改名');
console.log('fetch-errors ok（' + n + ' 處）');
