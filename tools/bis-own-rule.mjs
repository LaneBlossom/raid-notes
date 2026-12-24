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
