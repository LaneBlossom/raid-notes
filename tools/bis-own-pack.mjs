// 本站建議配裝: pack tools/bis-calc/out/<duty>.json (group-qa's offline search) into bis-own/<duty>.<hash>.json, one
// file per duty that bis-compare.html reads only when that duty is open, and bis-own.js: the list of those files and the
// loader (a few hundred bytes, read with the page; it starts the open duty's file next to the equipment data). Per duty x job: one row per GCD tier with its 畢業 / 開荒 / 平衡 builds (the site's build
// format, as hydrateBuild reads it). 開荒 equal to 畢業 is stored as 'g' (shown as one line, not a second button).
// Every job with a tier is "ok": the site's own sets are the default, target and recommendation on every page (站主);
// the original table is only there to check against. Where an original-table set without field-zone armor scores more
// than the site's 畢業 at its GCD (0.05% slack), or its GCD was not worked out, the packer prints it for group-qa (the
// search may have missed a set) and the page still shows the site's sets first, with no note in the way.
// Usage: node tools/bis-own-pack.mjs <dir of out/*.json> [duty ...]   (default: ucob uwu tea)
import {readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {needsSavage, progJudgeable, packKind, pruneAlts} from './bis-own-rule.mjs';

const [dir, ...want] = process.argv.slice(2);
if (!dir) { console.error('usage: node tools/bis-own-pack.mjs <out dir> [duty ...]'); process.exit(2); }
const duties = want.length ? want : ['ucob', 'uwu', 'tea'];
const SLACK = 0.0005;
const same = (a, b) => JSON.stringify(a?.build?.p) === JSON.stringify(b?.build?.p);
const pct = (a, b) => +((a / b - 1) * 100).toFixed(2);
const out = {tv: null, made: new Date().toISOString().slice(0, 10), duties: {}};
const report = [], fixed = [], noProg = [], skippedField = [], lower = [];
// The page's own model (bis-core with the data bis-check.html carries), to read sets back the way the page does.
const html = readFileSync(new URL('../bis-check.html', import.meta.url), 'utf8'), raw = {};
for (const m of html.matchAll(/<script (?:type="application\/json" id="([A-Za-z]+)"|id="([A-Za-z]+)" type="application\/json")>([\s\S]*?)<\/script>/g)) raw[m[1] || m[2]] = m[3];
const sb = {TextEncoder, TextDecoder, btoa, atob, Intl, URL};sb.window = sb;
runInNewContext(readFileSync(new URL('../bis-core.js', import.meta.url), 'utf8'), sb);
const P = id => JSON.parse(raw[id]);
const core = sb.BisCore.create({catalog: P('catalog'), dutyConfig: P('dutyConfig'), meldData: P('meldData'), stones: P('stones'), teaPresets: P('teaPresets'),
  extraDutyPresets: P('extraDutyPresets'), marketAlternatives: P('rnMarketAlternatives'), recipeResults: P('rnRecipeResults'), foods: P('rnFoods')});
// 開荒 (站主 2026-12-20, savage and ultimate alike) is what can be had before any savage clear: bis-calc's acquire kinds
// decide (tools/bis-own-rule.mjs). A 開荒 that needs savage, or whose file does not say how each piece is had, is not shown.
const CAT = P('catalog'), CAT_ITEMS = Array.isArray(CAT) ? CAT : CAT.items || Object.values(CAT), NAMES = new Map(CAT_ITEMS.map(g => [g.id, g.n]));
const nameOf = id => NAMES.get(id) || String(id);
// 站主 2026-12-25 (全部避開): the site's sets wear no field-zone armor or accessories. An original-table set that does
// (route 'field': 優雷卡／博茲雅／新月島, never a weapon) is not held against them, so it cannot put the original table
// first and bring that gear back. Read by name from the page's own presets, as the page lists them.
const fieldIn = (d, j, name) => {
  const c = core.context({duty: d, job: j}), p = (c.getPresets(d)[j] || []).find(x => x.name === name);
  if (!p) throw new Error(d + ' ' + j + ': original-table set 「' + name + '」 is not in the page');
  return Object.values(p.slots || {}).map(s => CAT_ITEMS.find(g => g.id === s?.id)).filter(g => g && c.itemRoute(g).type === 'field').map(g => g.n);
};

const altDropped = [];
for (const d of duties) {
  const o = JSON.parse(readFileSync(join(dir, d + '.json'), 'utf8'));
  if (out.tv && out.tv !== o.tv) throw new Error(d + ': tv ' + o.tv + ' is not ' + out.tv);
  out.tv = o.tv;
  const jobs = {};
  // bis-calc acquire.kind -> the page's kinds: [kind, tomestones?]. 光武 stays 'other' here; the page tells it by its route.
  // A savage piece says so as a third item (needsSavage), for the test to hold 開荒 to the same rule.
  const acq = packKind;
  for (const [j, f] of Object.entries(o.jobs)) {
    const tiers = [], gone = [];
    for (const t of f.tiers || []) {
      if (!t.graduation) { gone.push(t.gcd); continue; }
      let g = t.graduation;
      const p = t.progression, b = t.balanced;
      // 畢業 may use anything 開荒 and 平衡 may, so it must score at least as high. The search is a beam search; when one
      // of the others came out higher, that one is the 畢業 here, and the report says so (to fix in tools/bis-calc).
      for (const [v, x] of [['開荒', p], ['平衡', b]]) if (x && x.score > g.score) {
        fixed.push(d + ' ' + j + ' ' + t.gcd + ': ' + v + ' ' + x.score + ' > 畢業 ' + g.score + ', used as 畢業');
        g = x;
      }
      let pk = !p ? null : same(p, g) ? 'g' : p.build.p;
      if (pk) {
        const n = p.build.p.length, bad = progJudgeable(p, n) ? p.build.p.filter((r, i) => needsSavage(p.acquire[i])).map(r => nameOf(r[1])) : null;
        if (!bad) { noProg.push(d + ' ' + j + ' ' + t.gcd + ': 檔案沒有取得方式（engine ' + o.engine + '），無法照規則確認'); pk = null; }
        else if (bad.length) { noProg.push(d + ' ' + j + ' ' + t.gcd + ': ' + bad.length + ' 件要打零式（' + bad[0] + '…）'); pk = null; }
      }
      // How each piece is had and how long the set takes (bis-calc engine 4: acquire／weeks), only when the file has them.
      const kv = (k, x) => x && Array.isArray(x.acquire) && x.acquire.length === x.build.p.length ? {[k + 'k']: x.acquire.map(acq)} : {};
      const wv = (k, x) => x && x.weeks && Number.isInteger(x.weeks.weeks) ? {[k + 'w']: x.weeks.weeks, ...(x.weeks.uncounted?.length ? {[k + 'u']: x.weeks.uncounted.length} : {})} : {};
      const pv = pk && pk !== 'g' ? p : null, bv = b && !same(b, g) ? b : null;
      // 沒有光武的話 (bis-calc engine 5 noRelic; 站主: 開荒、平衡也可以有光武，多一個選項是不刷光武可以拿哪一把): the set
      // without the relic: <v>n = {p: its build, l: how much less it hits (%), c: its GCD}. One format for 配裝來源 and 換裝建議.
      // 開荒 the same as 畢業 (p 'g') still keeps its own pn when it differs from gn: 開荒's stand-in may not need this
      // clear where 畢業's does (dsr DRG／RPR 2.50, uwu MNK 1.93, group-qa 2026-12-25); a page showing that set as 開荒
      // reads pn first, then gn.
      // 第 13 批 (engine 7): l is against the same kind of set (平衡's may be negative: its stand-in hits harder); g is the
      // stand-in against this tier's 畢業 and w its weeks (詩學每週上限), so a page never has to read l as 比畢業.
      const nv = (k, x) => x && Array.isArray(x.noRelic?.build?.p) ? {[k + 'n']: {p: x.noRelic.build.p, l: +(+x.noRelic.lossPct || 0).toFixed(2), c: x.noRelic.gcd,
        ...(Number.isFinite(x.noRelic.score) ? {g: pct(x.noRelic.score, g.score)} : {}), ...(Number.isInteger(x.noRelic.weeks?.weeks) ? {w: x.noRelic.weeks.weeks} : {})}} : {};
      tiers.push({gcd: t.gcd, why: t.why || [], g: g.build.p, gs: g.score, gc: g.cost,
        ...kv('g', g), ...wv('g', g), ...kv('p', pv), ...wv('p', pv), ...kv('b', bv), ...wv('b', bv), ...nv('g', g), ...nv('p', pv || (pk === 'g' && JSON.stringify(p.noRelic?.build?.p) !== JSON.stringify(g.noRelic?.build?.p) ? p : null)), ...nv('b', bv),
        p: pk, ps: pk ? pct(p.score, g.score) : null,
        b: !b || same(b, g) ? null : b.build.p, bs: b && !same(b, g) ? pct(b.score, g.score) : null, bc: b ? b.cost : null});
    }
    // 不刷光武 stand-ins with a piece the rule says no to are dropped (tools/bis-own-rule.mjs pruneAlts, 企劃 第 12 批).
    const byId = new Map(CAT_ITEMS.map(g => [g.id, g])), cj = core.context({duty: d, job: j});
    for (const t of tiers) for (const [key, name, why] of pruneAlts(cj, t, id => byId.get(id), d)) altDropped.push(d + ' ' + j + ' ' + t.gcd + ' ' + key + ': ' + name + '（' + why.join('、') + '）');
    const miss = [];
    for (const s of f.presets || []) {
      const fld = fieldIn(d, j, s.name);
      if (fld.length) { skippedField.push(d + ' ' + j + ' 「' + s.name + '」 (' + fld.join('、') + ')'); continue; }
      const t = tiers.find(x => x.gcd === s.gcd);
      if (!t) miss.push('原表「' + s.name + '」的 GCD ' + s.gcd + ' 本站沒有算出來');
      else if (t.gs < s.score * (1 - SLACK)) miss.push('GCD ' + s.gcd + ' 本站畢業比原表「' + s.name + '」低 ' + Math.abs(pct(t.gs, s.score)) + '%');
    }
    // The meal the search scored with (group-qa: per job, else one for the duty): a food id or {id, name}; none = without food.
    const m = f.meal !== undefined ? f.meal : o.meal, meal = m == null ? null : typeof m === 'object' ? {id: m.id, name: m.name || null} : {id: m, name: null};
    if (meal && meal.id == null) throw new Error(d + ' ' + j + ': meal without an id');
    if (miss.length) lower.push(d + ' ' + j + ': ' + miss.join('; '));
    jobs[j] = {ok: tiers.length > 0, why: [], gone, tiers, ...(meal ? {meal} : {}),
      base: (f.presets || [])[0]?.gcd || null};
    report.push(d + ' ' + j + ': ' + tiers.length + ' tiers' + (meal ? ' with meal ' + meal.id : '') + (gone.length ? ' (unreachable ' + gone.join(',') + ')' : '') + (miss.length ? ' original table higher: ' + miss.join('; ') : ''));
  }
  out.duties[d] = {name: o.dutyName, sync: o.syncItemLevel, jobs};
}
const folder = new URL('../bis-own/', import.meta.url);
mkdirSync(folder, {recursive: true});
for (const f of readdirSync(folder)) if (/\.json$/.test(f)) rmSync(new URL(f, folder));
const has = {};
let bytes = 0;
for (const [d, v] of Object.entries(out.duties)) {
  const body = JSON.stringify(v), name = d + '.' + createHash('sha256').update(body).digest('hex').slice(0, 10) + '.json';
  writeFileSync(new URL(name, folder), body);has[d] = name;bytes += body.length;
}
// The loader. has: duty -> file; duties: what has come in; load(d): a promise of that duty's data, or null when there is
// none or it could not be read (failed[d]: the page then keeps the original table instead of asking again).
const text = '// Generated by tools/bis-own-pack.mjs from tools/bis-calc/out (本站建議配裝). Do not edit by hand.\n' +
  '(function(root){\'use strict\';\n' +
  'const o=root.RNBisOwn={tv:' + JSON.stringify(out.tv) + ',made:' + JSON.stringify(out.made) + ',has:' + JSON.stringify(has) + ',duties:{},failed:{}},wait={};\n' +
  'o.load=d=>o.duties[d]?Promise.resolve(o.duties[d]):!o.has[d]||o.failed[d]?Promise.resolve(null):wait[d]||(wait[d]=fetch(\'bis-own/\'+o.has[d])\n' +
  ' .then(r=>{if(!r.ok)throw new Error(\'HTTP \'+r.status);return r.json()}).then(x=>o.duties[d]=x).catch(()=>{o.failed[d]=true;return null}));\n' +
  '// The duty the page opens on (?duty=, else the last one used there): start reading it now.\n' +
  'try{const q=new URLSearchParams(root.location.search).get(\'duty\'),l=JSON.parse(root.localStorage.getItem(\'rn.biscmp.last\')||\'null\');const d=q||l?.d;if(o.has[d])o.load(d)}catch{}\n' +
  '})(window);\n';
writeFileSync(new URL('../bis-own.js', import.meta.url), text);
console.log(report.join('\n'));
if (noProg.length) console.log('開荒 not shown (uses gear that needs the savage): ' + noProg.length + '\n  ' + noProg.slice(0, 5).join('\n  ') + (noProg.length > 5 ? '\n  …' : ''));
if (fixed.length) console.log('畢業 replaced (search missed a better set):\n  ' + fixed.join('\n  '));
if (lower.length) console.log('original table higher than the site (no field armor; search may have missed a set, site sets still first): ' + lower.length + '\n  ' + lower.join('\n  '));
if (altDropped.length) console.log('不刷光武 stand-ins dropped: ' + altDropped.filter(x => !/ gn→p:/.test(x)).length + (altDropped.length <= 12 ? '\n  ' + altDropped.join('\n  ') : '') + (altDropped.some(x => / gn→p:/.test(x)) ? '; 開荒 would show a wrong gn: ' + altDropped.filter(x => / gn→p:/.test(x)).join('; ') : ''));
if (skippedField.length) console.log('original-table sets with field armor, not compared (site sets avoid it): ' + skippedField.length + '\n  ' + skippedField.join('\n  '));
console.log('bis-own.js: ' + text.length + ' bytes; bis-own/*.json: ' + (bytes / 1024).toFixed(1) + ' KB in ' + Object.keys(has).length + ' files');
