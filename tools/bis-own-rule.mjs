// 本站建議配裝 開荒 (站主 2026-12-20, savage and ultimate alike): what can be had before any savage clear. Which piece
// needs savage is bis-calc's call (tools/bis-calc/engine.mjs acquire / needsThisClear, group-qa): a piece whose acquire
// kind is 'savage' (coffer drops, book exchanges, tome gear upgraded with savage materials). The packer and its test use
// this one rule, so the page never judges a piece another way than the search did. Not by the page's item route: route
// 'upgrade' / 'raid' also covers 改良型中庸 (crafted, upgraded with tomes), 改良型舊日王國 i720, 改良型典禮 i750
// (alliance raid tokens) and this tier's normal raid i740 — none of them need savage (group-qa 2026-12-22).
export const needsSavage = a => a?.kind === 'savage';
// A 開荒 can be judged only when the search said how each piece is had (engine 4 and later: acquire, one per piece).
// bis-calc acquire.kind -> the kinds the packed files carry ([kind, tomestones?, 'savage'?]), read by 配裝來源 and 換裝建議:
// tomes with their count; savage pieces as raid + 'savage' (needsSavage first, whatever else they are); ultimate as raid;
// craft, old and field (engine 5: 新月島／優雷卡／博茲雅, shown as 要跑獨立地圖) as they are; anything else 'other' (光武 too:
// the page tells it by its route). field does not need savage, so it never takes a 開荒 away.
export const packKind = a => a?.kind === 'tomes' ? ['tome', Number(a.tomes) || 0] : needsSavage(a) ? ['raid', 0, 'savage'] : a?.kind === 'ultimate' ? ['raid'] :
  a?.kind === 'craft' || a?.kind === 'old' || a?.kind === 'field' ? [a.kind] : ['other'];
export const progJudgeable = (x, n) => Array.isArray(x?.acquire) && x.acquire.length === n;
// 不刷光武 stand-ins (gn／bn／pn, 企劃 第 12 批 2026-12-27): a stand-in is dropped, not shown wrong, when a piece in it is
// one of these — judged by the piece (bis-core's route of it, c = a bis-core context), never by a label in the file:
// gone or unknown (route 'unknown' / 已換不到; a known savage piece bis-core cannot route is not unknown here), the deep
// dungeons (深層迷宮), still a relic, any ultimate weapon for 平衡 or 開荒 ('b' / 'p'), savage gear for 開荒.
// The page's 不刷光武 line just does not show for that set (配裝來源 noRelicLine, 換裝建議 relicAlt).
const OLD_SAVAGE = [[/^Genji /, 340], [/^Diamond (?!Zeta)/, 370], [/^Omega /, 400]];
const SAVAGE_WEAPON = /^(Book|Word) of Grace$|^Abysseia$|^Call of the Abyss$|^Omegafire$| of Ascension$|^Exquisite /;
export const savagePiece = (c, g) => {
  const r = c.itemRoute(g);
  return ['raid', 'oldraid'].includes(r.type) && /零式/.test(r.short || '') || r.type === 'upgrade' && /斷章/.test(r.cost || '') ||
    OLD_SAVAGE.some(([re, il]) => re.test(g.en || '') && (g.il === il || g.il === il + 5)) || SAVAGE_WEAPON.test(g.en || '');
};
export const altBad = (c, g, kind) => {
  const r = c.itemRoute(g), s = r.short || '', why = [];
  if (s === '已換不到' || r.type === 'unknown' && !savagePiece(c, g)) why.push('拿不到或來源不明');
  if (s === '深層迷宮') why.push('深層迷宮');
  if (r.type === 'relic') why.push('仍是光武');
  if (kind !== 'g' && r.type === 'ultimate') why.push('絕本武器');
  if (kind === 'p' && savagePiece(c, g)) why.push('零式');
  return why;
};
// Drops from a packed tier (in place) each stand-in altBad names a piece of; find(id) -> catalog item. Returns what was
// dropped, as [key, piece name, reasons]. 開荒 that is 畢業's own set shows gn when it has no pn: if that gn is wrong for
// 開荒 it is reported as ['gn→p', …] and left (the page has no way to show it for 畢業 and not 開荒).
export const pruneAlts = (c, t, find) => {
  const out = [], bad = (n, k) => { for (const r of n.p) { const g = find(r[1]), w = g ? altBad(c, g, k) : ['不在裝備表']; if (w.length) return [g?.n || r[1], w]; } return null; };
  for (const [key, k] of [['gn', 'g'], ['bn', 'b'], ['pn', 'p']]) if (t[key]) { const b = bad(t[key], k); if (b) { out.push([key, ...b]); delete t[key]; } }
  if (t.p === 'g' && !t.pn && t.gn) { const b = bad(t.gn, 'p'); if (b) out.push(['gn→p', ...b]); }
  return out;
};
