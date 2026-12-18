// Coarse device label for the "which account is which device" choice: OS + browser family only.
// The raw User-Agent, IP and any fingerprint are never stored.
const OS=[[/iPhone|iPod/,'iPhone'],[/iPad/,'iPad'],[/Android/,'Android'],[/CrOS/,'ChromeOS'],[/Windows/,'Windows'],[/Macintosh|Mac OS X/,'Mac'],[/Linux/,'Linux']];
const BROWSER=[[/\bLine\//i,'LINE 內建'],[/Discord/,'Discord 內建'],[/SamsungBrowser/,'Samsung'],[/\bEdg(?:e|A|iOS)?\//,'Edge'],
  [/FxiOS|Firefox\//,'Firefox'],[/CriOS|Chrome\//,'Chrome'],[/Safari\//,'Safari']];
const pick=(list,ua)=>(list.find(([re])=>re.test(ua))||[,'其他'])[1];
export function deviceKind(ua){
  if(typeof ua!=='string'||!ua.trim())return null;
  ua=ua.slice(0,512);
  return pick(OS,ua)+'・'+pick(BROWSER,ua);
}
const HOUR=3600000;
// One upsert per account per kind and hour at most; keep the newest five kinds.
export async function recordDevice(env,uid,req,at=Date.now()){
  const kind=deviceKind(req.headers.get('User-Agent'));
  if(!kind||!uid)return;
  const last=Math.floor(at/HOUR)*HOUR;
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO rn_device_kinds(uid,kind,last) VALUES(?,?,?) ON CONFLICT(uid,kind) DO UPDATE SET last=excluded.last WHERE excluded.last>rn_device_kinds.last`).bind(uid,kind,last),
    env.DB.prepare(`DELETE FROM rn_device_kinds WHERE uid=? AND kind NOT IN (SELECT kind FROM rn_device_kinds WHERE uid=? ORDER BY last DESC LIMIT 5)`).bind(uid,uid)
  ]);
}
