// BiS 比較器的截圖辨識（bis-shot-engine.js + bis-compare-photo.js）。
// 1. bis-shot-engine.js 必須是從 bis-check.html 現在的辨識程式產生的：改了現行版的辨識就要重跑
//    node tools/extract-shot-engine.mjs，兩頁的辨識才會一樣。
// 2. 抽出的每一段都和 bis-check.html 逐字相同，且引擎用到的頁面變數都由 host 提供。
// 3. 面板只用 bis-compare.js 的 BisCompareHost 和 #photoMount（ui-ux 提供的介面），不直接改比較器狀態或存檔。
// 實際截圖的對拍在 tools/bis-compare-photo-parity.mjs（要 Chrome 與本機截圖，不在 CI 跑）。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {NAMES, extract, build} from '../../tools/extract-shot-engine.mjs';

const read = p => readFileSync(fileURLToPath(new URL('../../' + p, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const check = read('bis-check.html'), engine = read('bis-shot-engine.js');

assert.equal(engine, build(check), 'bis-shot-engine.js 跟不上 bis-check.html：請跑 node tools/extract-shot-engine.mjs');
const parts = extract(check);
assert.equal(parts.length, NAMES.length);
for (const [i, part] of parts.entries()) {
  assert.ok(check.includes(part), NAMES[i] + ' 和 bis-check.html 不一致');
  assert.ok(engine.includes(part), NAMES[i] + ' 沒有進 bis-shot-engine.js');
}

// 引擎裡用到、但不是自己定義的 bis-check.html 頂層名稱，都要由 host 提供。
const hostLine = /const \{([^}]+)\}=host;/.exec(engine);
assert.ok(hostLine, '找不到 host 解構');
const hosted = new Set(hostLine[1].split(',').map(s => s.trim()).filter(Boolean));
const top = new Set();
for (const m of check.matchAll(/^(?:async )?(?:function\s+([\w$]+)|(?:const|let)\s+([\w$]+)\s*=)/gm)) top.add(m[1] || m[2]);
const body = parts.join('\n').replace(/'(?:[^'\\\n]|\\.)*'/g, "''").replace(/\/\/[^\n]*/g, '');
const own = new Set(NAMES);
// 這些名稱在 bis-check.html 是頂層，但在引擎裡只當參數或區域變數出現。
const localOnly = new Set(['slot', 'near', 'profile', 'j', 'd', 'c', 'p', 'w', 'h', 'x', 'y', 'k', 'g', 'a', 'b', 'i', 'n', 'r', 'o', 'f', 'm', 's', 't', 'e', 'q', 'v', 'u', 'l']);
const missing = [...top].filter(n => !own.has(n) && !hosted.has(n) && !localOnly.has(n) && new RegExp('(?<![.\\w$])' + n.replace(/\$/g, '\\$') + '(?![\\w$])').test(body));
assert.deepEqual(missing, [], '引擎用到 bis-check.html 的這些名稱，但 host 沒有提供：' + missing.join('、'));

// 掛載點：bis-compare.js 之後才載入引擎和面板；面板畫在 #photoMount，只透過 BisCompareHost 寫入。
const page = read('bis-compare.html'), photo = read('bis-compare-photo.js');
const order = ['bis-compare.js', 'bis-shot-engine.js', 'bis-compare-photo.js'].map(f => page.indexOf('<script src="' + f + '?v='));
assert.ok(order.every(i => i > 0) && order[0] < order[1] && order[1] < order[2], 'bis-compare.html 要在 bis-compare.js 之後載入引擎，再載入截圖面板');
assert.match(page, /<div id="photoMount"><\/div>/);
assert.match(photo, /host\.enablePhoto\('截圖辨識'\)/);
assert.match(photo, /host\.mount\.addEventListener\('bis-compare:photo'/);
assert.match(photo, /host\.mount\.addEventListener\('bis-compare:context'/, '換副本或職業時清掉沒確認的結果');
assert.match(photo, /host\.mount\.append\(dlg\)/);
assert.match(photo, /host\.put\(sd,pieces,'截圖裝備'\)/);
assert.match(photo, /host\.setPieces\(sd,rows,msg\)/, '部分格子一次改、一步復原');
assert.match(photo, /host\.setContext\(null,j,/, '職業不符時經頁面切換（先問過）');
assert.match(photo, /data-ph="askJob"/);
assert.doesNotMatch(photo, /\bS\.L\b|\bS\.R\b|\bS\[sd\]|localStorage|rn\.bis(cmp|check)\./, '截圖面板不直接改比較器狀態或存檔');
// 不上傳：面板沒有任何網路呼叫（圖示索引由引擎照現行版載入同一個 bis-icon-match.js）。
assert.doesNotMatch(photo + engine, /\bfetch\(|XMLHttpRequest|sendBeacon/, '截圖不離開瀏覽器');
// 面板用到的引擎函式都要有匯出（少了會在點選候選時才出錯）。
const exported = new Set(/\nreturn \{([^}]+)\};\n\}\nroot\.RNShotEngine/.exec(engine)[1].split(',').map(s => s.trim()));
const used = [...new Set([...photo.matchAll(/\beng\.(\w+)/g)].map(m => m[1]))];
assert.deepEqual(used.filter(n => !exported.has(n)), [], '截圖面板用到引擎沒有匯出的函式');
console.log('bis-compare-photo: ok');
