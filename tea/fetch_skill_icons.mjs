// 下載 ST 一圖流用到的技能圖示（只有 tea/card_mit_data.mjs ICON_IDS 列的那幾個），存成 img/tea/skills/<key>.png。
// 圖示來源：XIVAPI（遊戲素材 © SQUARE ENIX）。只在整理資料時跑一次，圖檔提交進 repo；網頁上不會連 XIVAPI。
// 用的是遊戲原始尺寸 40×40（不取高解析度版）。用法：node tea/fetch_skill_icons.mjs，然後 node tea/card_mit_data.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ICON_IDS } from './card_mit_data.mjs';

const DIR = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'img', 'tea', 'skills');
mkdirSync(DIR, { recursive: true });
const pad = n => String(n).padStart(6, '0');
for (const [key, id] of Object.entries(ICON_IDS)) {
  const url = `https://v2.xivapi.com/api/asset?path=ui/icon/${pad(Math.floor(id / 1000) * 1000)}/${pad(id)}.tex&format=png`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(key + '：' + r.status + ' ' + url);
  const b = Buffer.from(await r.arrayBuffer());
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error(key + '：不是 PNG');
  writeFileSync(join(DIR, key + '.png'), b);
  console.log(key, b.readUInt32BE(16) + '×' + b.readUInt32BE(20), b.length + ' bytes');
}
