// 絕亞攻略頁「ST 一圖流」的減傷資料：從時間軸筆記的唯一來源產生，不另外手打。
//   - P3、P4 每一列的預設安排：tea/data.js（列的 id 算法和 tea.html 相同：階段序號-時間，重複時間加 #2…）
//   - 職業技能表：tea.html 的 JOBS、ROLE_SK、DEF_PARTY（只取一圖流比對技能名稱要用的欄位）
//   - 技能圖示：img/tea/skills/<key>.png 有檔案才列進去（40×40，從 XIVAPI 下載一次存進 repo），沒有的技能在頁面上只寫名稱
// 用法：node tea/card_mit_data.mjs   → 寫 tea/card-mit-data.json（組裝時嵌進 tea-guide.html）
// tools/tea-card-mit.test.mjs 會重算一次，和提交的 JSON 不同就失敗，避免改了 data.js 忘了重產。
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = join(ROOT, 'tea', 'card-mit-data.json');
const PHASES = [4, 5];                         // P3、P4（P1＝1、P1.5＝2、P2＝3）
const SLOTS = ['MT', 'ST', 'H1', 'H2', 'D1', 'D2', 'D3', 'D4'];
// 技能名稱 → 圖示檔名（img/tea/skills/<key>.png）。只列一圖流會用到的坦克技能
export const ICON_KEYS = {
  '聖光幕簾': 'divine_veil', '武裝戍衛': 'passage_of_arms', '極致護衛': 'guardian', '壁壘': 'bulwark',
  '聖盾陣': 'holy_sheltron', '神聖領域': 'hallowed_ground', '鐵壁': 'rampart', '雪仇': 'reprisal',
  '退避': 'shirk', '挑釁': 'provoke',
};
// 圖示在遊戲資料裡的編號（XIVAPI Action 表的 Icon 欄；tea/fetch_skill_icons.mjs 用它下載一次存進 repo）
export const ICON_IDS = {
  divine_veil: 2508, passage_of_arms: 2515, guardian: 2524, bulwark: 167, holy_sheltron: 2950,
  hallowed_ground: 2502, rampart: 801, reprisal: 806, shirk: 810, provoke: 803,
};

function grab(html, name) {                    // 取出 const NAME={...} 或 [...] 的字面值
  const i = html.indexOf('const ' + name + '=');
  if (i < 0) throw new Error('tea.html 找不到 const ' + name);
  const j = html.indexOf('=', i) + 1;
  let d = 0, k = j, q = null;
  for (; k < html.length; k++) {
    const c = html[k];
    if (q) { if (c === '\\') k++; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '{' || c === '[') d++;
    else if ((c === '}' || c === ']') && --d === 0) { k++; break; }
  }
  return vm.runInNewContext('(' + html.slice(j, k) + ')');
}

export function build() {
  const ctx = {};
  vm.runInNewContext(readFileSync(join(ROOT, 'tea', 'data.js'), 'utf8').replace(/^﻿?const data\s*=/m, 'this.data ='), ctx);
  const html = readFileSync(join(ROOT, 'tea.html'), 'utf8');
  const JOBS = grab(html, 'JOBS'), ROLE_SK = grab(html, 'ROLE_SK'), party = grab(html, 'DEF_PARTY');
  const rows = [], seen = {};
  let pi = 0;
  for (const g of ctx.data) {
    if (g.part) pi++;
    for (const r of g.rows) {
      let id = pi + '-' + r.t;
      if (seen[id]) { seen[id]++; id += '#' + seen[id]; } else seen[id] = 1;
      if (!PHASES.includes(pi)) continue;
      const def = (r.c || []).map(([s, k]) => ({ s, k, t: 'team' }));
      for (const sl of SLOTS) for (const k of r[sl.toLowerCase()] || []) def.push({ s: sl, k, t: 'self' });
      rows.push({ id, pi, t: r.t, def });
    }
  }
  const jobs = {};
  for (const [k, v] of Object.entries(JOBS)) jobs[k] = { n: v.n, r: v.r, sk: v.sk.map(x => [x[0], x[2]]) };
  const role = {};
  for (const [k, v] of Object.entries(ROLE_SK)) role[k] = v.map(x => [x[0], x[2]]);
  const icons = {};
  for (const [n, key] of Object.entries(ICON_KEYS)) {
    const p = 'img/tea/skills/' + key + '.png';
    if (existsSync(join(ROOT, p))) icons[n] = p;
  }
  return { v: 1, slot: 'ST', phases: { 'p3-b1': 4, 'p4-b1': 5 }, party, jobs, role, icons, rows };
}

export const text = d => JSON.stringify(d) + '\n';

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(OUT, text(build()));
  console.log('已寫入 ' + OUT);
}
