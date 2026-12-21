#!/usr/bin/env node
// 從 bis-check.html 原封不動抽出截圖辨識的函式，產生 bis-shot-engine.js，給 v2 比較器（bis-compare.html）用。
// 辨識只維護一份：改 bis-check.html 的辨識後重跑這支，check.py 會檢查產生的檔案有沒有跟上。
//
//   node tools/extract-shot-engine.mjs          產生 bis-shot-engine.js
//   node tools/extract-shot-engine.mjs --check  只比對，不一致就以非零結束
//
// 抽出的是純辨識：載入圖示索引、找裝備視窗、切格、比對圖示、讀職業和平均裝等、自動確認的關卡。
// 介面（v1 的截圖對話框、核對清單、魔晶石核對、手動定位）不抽；比較器自己畫。
// 函式需要的 v1 全域值（職業、裝備目錄、部位順序等）由 bis-compare-photo.js 依每次辨識的職業提供。
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = resolve(ROOT, 'bis-check.html'), OUT = resolve(ROOT, 'bis-shot-engine.js');

// 依 bis-check.html 裡的順序列出；名稱找不到或重複就停下來，免得悄悄漏抽。
export const NAMES = [
  'shotState', 'rightColumnOffsets', 'rightYFits', 'sampleIcon', 'iconDistance', 'SHOT_SCORE_AUTO', 'shotIndexPromise', 'shotIndex',
  'shortIconSignature', 'bitsIn', 'sketchDistance', 'shotArtKey', 'compareShot', 'loadShotTemplates', 'shotEligibleTemplate',
  'sampledOptions', 'layoutCells', 'photoDraftPieces', 'draftPhotoGear', 'draftRingConflict', 'choosePhotoDraft', 'shotCellVisible',
  'recognizeCells', 'shotFindLayout', 'shotLayoutsAgree', 'shotLayoutScore', 'detectPortrait', 'gearCrop', 'cyanRuns', 'findGearWindow', 'findSmallWindow', 'pendingShotFrames', 'nextShotFrame',
  'shotSlotCeiling', 'shotLevelWindow', 'shotLevelOK', 'combinedShotScore', 'shotIconOrder', 'shotCandidateGroups', 'rankShotPicks',
  'shotShieldBySword', 'shotPairedShield', 'shotAutoCheck', 'readShotLevel', 'readShotLevelCrop', 'shotJobGlyphs', 'readShotJob',
  // 遮罩精比（ocrMask）：右側疊字（＋、染色記號）不算分，重排候選；只重排，不自動打勾。2026-12-21 起比較器預設開。
  'shotLoad', 'remoteIconURL', 'RN_SHOT_REFINE_SIZE', 'shotPreciseWeight', 'shotMaskedCorrelation', 'shotPrecisePixels', 'shotRefineArtCache',
  'RN_SHOT_REFINE_FETCHES', 'shotRefineSchedule', 'shotRefinePump', 'shotRefineArt', 'shotRefineOrdering', 'RN_SHOT_REFINE_POOL', 'shotRefinePicks',
  'refineShotPreview', 'refineShotFrames', 'shotRefinePending',
];

// 一個頂層定義：從「function 名稱(」或「const／let 名稱=」那一行開始，到下一個頂層（第 0 欄）的行之前；
// bis-check.html 的函式內文都縮排，結尾的「}」在第 0 欄，算在這個定義裡。
export function extract(html) {
  const lines = html.split('\n'), out = [];
  for (const name of NAMES) {
    const re = new RegExp('^(?:async )?function ' + name.replace(/\$/g, '\\$') + '\\(|^(?:const|let) ' + name + '[=,]');
    const at = lines.map((l, i) => re.test(l) ? i : -1).filter(i => i >= 0);
    if (at.length !== 1) throw new Error('bis-check.html 裡「' + name + '」' + (at.length ? '出現 ' + at.length + ' 次' : '找不到'));
    let end = at[0];
    if (!/[;}]\s*$/.test(lines[end]) || /\{\s*$/.test(lines[end])) {
      // 多行函式：到第一個第 0 欄的「}」為止（中間的空行算在內）。
      while (end + 1 < lines.length && (/^[ \t]/.test(lines[end + 1]) || /^\}/.test(lines[end + 1]) || !lines[end + 1].trim())) {
        end++;
        if (/^\}/.test(lines[end])) break;
      }
      if (!/^\}/.test(lines[end])) throw new Error('「' + name + '」找不到結尾');
    }
    out.push(lines.slice(at[0], end + 1).join('\n'));
  }
  return out;
}

export function build(html) {
  const parts = extract(html);
  return `// 自動產生，請勿手改：node tools/extract-shot-engine.mjs（來源：bis-check.html 的截圖辨識）。
// v2 比較器用的截圖辨識。函式內容和 bis-check.html 逐字相同，辨識結果因此和現行版一致；
// 需要的 v1 全域值由 host 提供（見 bis-compare-photo.js）。
(function(root){
'use strict';
const VERSION='2';
function createShotEngine(host){
const {document,gearJob,C,gearKind,slotOrder,gearGroups,meldData,iconIdsFor,localIcons,actualPieceFilter,uniqueRingConflict,
 itemLevelSlotWeight,profileBucket,urlArgs,showMarkers,photoStep,drawShotFrames,drawPhotoSide,photoSide}=host;
const window=host.window||root;
${parts.join('\n')}
return {shotState,sampleIcon,compareShot,loadShotTemplates,sampledOptions,layoutCells,recognizeCells,detectPortrait,gearCrop,
 findGearWindow,findSmallWindow,shotSlotCeiling,shotLevelWindow,shotLevelOK,shotIconOrder,shotCandidateGroups,rankShotPicks,shotPairedShield,
 shotAutoCheck,readShotLevel,readShotJob,pendingShotFrames,nextShotFrame,choosePhotoDraft,draftPhotoGear,draftRingConflict,SHOT_SCORE_AUTO,
 refineShotFrames,refineShotPreview,shotRefinePending,shotFindLayout};
}
root.RNShotEngine={create:createShotEngine,VERSION};
})(typeof window!=='undefined'?window:globalThis);
`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const text = build(readFileSync(SRC, 'utf8').replace(/\r\n/g, '\n'));
  if (process.argv.includes('--check')) {
    let now = '';
    try { now = readFileSync(OUT, 'utf8').replace(/\r\n/g, '\n'); } catch {}
    if (now !== text) { console.error('bis-shot-engine.js 和 bis-check.html 的辨識不一致：請跑 node tools/extract-shot-engine.mjs'); process.exit(1); }
    console.log('bis-shot-engine.js 和 bis-check.html 一致');
  } else {
    writeFileSync(OUT, text);
    console.log('寫入 bis-shot-engine.js（' + NAMES.length + ' 段）');
  }
}
