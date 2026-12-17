// Separate storage from legacy personal_notes; shared content is never written to an existing axis.
const ID=/^[a-f0-9]{36}$/;
const DUTY=/^[a-z0-9][a-z0-9-]{1,31}$/;
const ROW=/^[A-Za-z0-9][A-Za-z0-9_%:#.-]{0,59}$/;
const newId=()=>[...crypto.getRandomValues(new Uint8Array(18))].map(v=>v.toString(16).padStart(2,'0')).join('');
// Size limits for shared images (decoded bytes). The browser shrinks images first (rn-note-share.js IMG),
// so these only stop old cached pages or hand-made requests. Phase 1 keeps every image an old page can send
// (old JPEG path: <=300000 base64 chars = 225000 bytes, at most 8 per share). Phase 2, once old pages are gone:
// SHARE_IMAGES_MAX_BYTES=1250000 and MAX_BODY=2000000.
export const IMAGE_MAX_BYTES=230*1024, SHARE_IMAGES_MAX_BYTES=1800000, SHARE_IMAGES_PHASE2_BYTES=1250000;
const MAX_BODY=2700000;
// The page's own note format travels with a share so it can be reopened in the editor (S0).
// Same 96 KB cap as one synced personal note; private note text (custom.notes) is never stored.
export const NATIVE_MAX_BYTES=96*1024;
const NATIVE_KEYS=['party','rows','press','pos','tags','strat'];
export function checkNative(n,bad){
  if(n==null)return null;
  if(typeof n!=='object'||Array.isArray(n)||n.v!==1||typeof n.page!=='string'||!/^[a-z0-9]{2,40}-$/.test(n.page))bad(400,'筆記格式不正確');
  const c=n.custom;if(!c||typeof c!=='object'||Array.isArray(c))bad(400,'筆記格式不正確');
  const valid=(o,depth=0)=>depth<12&&(!o||typeof o!=='object'||Object.entries(o).every(([k,x])=>!['__proto__','constructor','prototype'].includes(k)&&valid(x,depth+1)));
  if(!valid(c))bad(400,'筆記內有不支援的欄位');
  const map=k=>c[k]===undefined||(c[k]&&typeof c[k]==='object'&&!Array.isArray(c[k]));
  if(!['party','rows','press','pos','tags'].every(map)||(c.strat!==undefined&&typeof c.strat!=='string'))bad(400,'筆記欄位格式不正確');
  const all=(value,predicate)=>Object.values(value||{}).every(predicate),str=x=>typeof x==='string';
  if(!all(c.rows,entries=>Array.isArray(entries)&&entries.every(x=>x&&str(x.s)&&str(x.k)&&(x.t==null||str(x.t))))||
     !['party','press','pos'].every(k=>all(c[k],str))||!all(c.tags,x=>Array.isArray(x)&&x.every(str)))bad(400,'筆記內容格式不正確');
  const custom={v:1};for(const k of NATIVE_KEYS)if(c[k]!==undefined)custom[k]=c[k];
  const text=JSON.stringify({v:1,page:n.page,custom});
  if(new TextEncoder().encode(text).length>NATIVE_MAX_BYTES)bad(413,'這份筆記的減傷資料太大（上限 96 KB），請精簡後再分享。');
  return text;
}
const mb=n=>(n/1e6).toFixed(1).replace(/\.0$/,'')+' MB';
const clean=(x,max)=>typeof x==='string'&&x.length<=max&&!/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(x)?x.trim():null;
function checkImage(x,bad){
  if(typeof x!=='string'||!/^data:image\/(?:png|jpeg|webp);base64,/.test(x))bad(400,'圖片請用 PNG、JPG 或 WebP。');
  if(x.length>Math.ceil(IMAGE_MAX_BYTES*4/3)+40)bad(413,'有一張圖片太大（每張上限 230 KB）。請重新整理頁面再分享，新版會自動壓縮圖片。');
  if(!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(x))bad(400,'圖片格式不正確');
  let d;try{d=atob(x.slice(x.indexOf(',')+1));}catch{bad(400,'圖片格式不正確');}
  const valid=x.startsWith('data:image/png;')?d.length>=24&&d.startsWith('\x89PNG\r\n\x1a\n'):x.startsWith('data:image/jpeg;')?d.length>=4&&d.startsWith('\xff\xd8\xff'):d.length>=16&&d.startsWith('RIFF')&&d.slice(8,12)==='WEBP';
  if(!valid)bad(400,'圖片內容不正確');
  if(d.length>IMAGE_MAX_BYTES)bad(413,'有一張圖片太大（每張上限 230 KB）。請重新整理頁面再分享，新版會自動壓縮圖片。');
  return [x,d.length];
}
async function bodyLimit(req,bad){
  const size=Number(req.headers.get('Content-Length')||0);if(size>MAX_BODY)bad(413,'分享內容太大');
  const r=req.body?.getReader();if(!r)bad(400,'請提供資料');
  let total=0;const decoder=new TextDecoder();let text='';
  try{for(;;){const {done,value}=await r.read();if(done)break;total+=value.byteLength;if(total>MAX_BODY){await r.cancel();bad(413,'分享內容太大');}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}
  catch(e){if(e.s)throw e;bad(400,'資料讀取失敗');}
  try{return JSON.parse(text)}catch{bad(400,'資料格式不正確')}
}
function validate(body,bad){
  const title=clean(body?.title,100),duty=body?.duty;
  if(!title||typeof duty!=='string'||!DUTY.test(duty)||!Array.isArray(body.rows)||!body.rows.length||body.rows.length>240)bad(400,'請確認名稱和副本');
  let count=0,bytes=0;const keys=new Set(),images=[];
  const timeline=body.rows.map(row=>{
    const id=row?.id,time=clean(row?.time,20),name=clean(row?.name,130),plan=clean(row?.plan??'',1000),pos=clean(row?.pos??'',700);
    if(typeof id!=='string'||!ROW.test(id)||keys.has(id)||!time||!name||plan===null||pos===null||!Array.isArray(row.images)||row.images.length>4)bad(400,'時間軸內容不正確');
    keys.add(id);count+=row.images.length;if(count>8)bad(400,'連結最多可分享 8 張圖片');
    row.images.forEach((image,i)=>{const [x,n]=checkImage(image,bad);bytes+=n;images.push([id,i,x]);});
    return {id,time,name,plan,pos};
  });
  if(bytes>SHARE_IMAGES_MAX_BYTES)bad(413,'這份分享的圖片加起來太大（上限 '+mb(SHARE_IMAGES_MAX_BYTES)+'）。請少帶幾張圖，或重新整理頁面再分享。');
  if(JSON.stringify(timeline).length>220000)bad(413,'時間軸太長');
  return {title,duty,timeline,images,native:checkNative(body?.native,bad)};
}
const asJson=rows=>({notes:rows.map(r=>({id:r.id,title:r.title,duty:r.duty,author:r.author,source:r.share_id,updated:r.updated}))});
export async function noteShareRoute(req,env,auth,bad){
  const p=new URL(req.url).pathname,m=req.method,db=env.DB;
  const find=id=>db.prepare('SELECT * FROM note_shares WHERE id=?').bind(id).first();
  const member=(team,uid)=>db.prepare('SELECT 1 AS ok FROM members WHERE team_id=? AND user_id=?').bind(team,uid).first();
  async function authorize(s,u){
    if(!s||s.revoked!==null)bad(404,'連結不存在或已關閉');
    if(s.team_id){u=u??await auth(req,env);if(!await member(s.team_id,u.id))bad(404,'找不到這份團隊筆記');}
    return s;
  }
  async function render(s,fields={},uid=null){
    const items=JSON.parse(s.timeline),map=new Map(items.map(r=>[r.id,{...r,images:[]}]));
    const imgs=(await db.prepare('SELECT row_key,content FROM note_share_images WHERE share_id=? ORDER BY ordinal').bind(s.id).all()).results;
    for(const i of imgs)map.get(i.row_key)?.images.push(i.content);
    const out={id:s.id,title:s.title,duty:s.duty,author:s.author,revisedBy:s.revised_by,access:s.team_id?'team':'link',updated:s.created,rows:[...map.values()],...fields};
    if(s.native)out.native=JSON.parse(s.native);
    if(uid)out.mine=uid===s.publisher;
    return out;
  }
  let rx=p.match(/^\/api\/note-shares\/([a-f0-9]{36})(\/save)?$/);
  if(rx&&!rx[2]&&m==='GET'){
    const u=req.headers.get('Authorization')?await auth(req,env):null;
    const s=await authorize(await find(rx[1]),u);
    return render(s,{},u?.id);
  }
  const u=await auth(req,env);
  const authorFromProfile=()=>{try{return clean(JSON.parse(u.prof||'{}').ign,40)}catch{return null}};
  if(p==='/api/note-shares/profile'&&m==='GET')return {author:authorFromProfile()};
  if(p==='/api/note-shares'&&m==='POST'){
    const raw=await bodyLimit(req,bad), b=validate(raw,bad);
    let author=authorFromProfile();
    if(!author)bad(400,'請先在個人設定填寫遊戲 ID');
    let team=raw.teamId||null,revised=null,origin=null;
    if(team!==null&&(typeof team!=='string'||team.length>50||!await member(team,u.id)))bad(403,'只有隊員可以分享至這個團隊');
    if(raw.from){
      if(typeof raw.from!=='string'||!ID.test(raw.from))bad(400,'原筆記格式不正確');
      const source=await db.prepare('SELECT s.* FROM saved_note_shares n JOIN note_shares s ON s.id=n.share_id WHERE n.id=? AND n.uid=?').bind(raw.from,u.id).first();
      if(!source||source.duty!==b.duty)bad(404,'找不到原筆記');
      if(source.team_id!==null&&source.team_id!==team)bad(403,'團隊筆記只能在原團隊內重新分享');
      origin=source.origin_uuid;revised=author;author=source.author;
    }
    const id=newId(),created=Date.now();
    // Batch runs transactionally. Images only write when the bounded parent insert succeeded.
    const inserted=db.prepare('INSERT INTO note_shares(id,publisher,author,origin_uuid,revised_by,title,duty,team_id,timeline,native,created) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM note_shares WHERE publisher=? AND created>?)<30 AND (SELECT COUNT(*) FROM note_shares WHERE publisher=? AND revoked IS NULL)<60').bind(id,u.id,author,origin||id,revised,b.title,b.duty,team,JSON.stringify(b.timeline),b.native,created,u.id,created-86400000,u.id);
    const rows=b.images.map(([k,i,x])=>db.prepare('INSERT INTO note_share_images(share_id,row_key,ordinal,content) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM note_shares WHERE id=?)').bind(id,k,i,x,id));
    const batch=await db.batch([inserted,...rows]);if(!batch[0].meta.changes)bad(429,'已達發布上限，請稍後再試');
    return {id,title:b.title,author,revisedBy:revised};
  }
  if(p==='/api/note-shares'&&m==='GET'){
    const r=(await db.prepare('SELECT id,title,duty,author,team_id AS teamId,created FROM note_shares WHERE publisher=? AND revoked IS NULL ORDER BY created DESC LIMIT 60').bind(u.id).all()).results;return {shares:r};
  }
  if(rx&&!rx[2]&&m==='DELETE'){
    const result=await db.prepare('UPDATE note_shares SET revoked=? WHERE id=? AND publisher=? AND revoked IS NULL').bind(Date.now(),rx[1],u.id).run();
    if(!result.meta.changes)bad(404,'找不到你的分享');return {ok:true};
  }
  if(rx&&rx[2]&&m==='POST'){
    const q='SELECT n.id,n.title,n.share_id,s.author,s.duty,n.updated FROM saved_note_shares n JOIN note_shares s ON s.id=n.share_id WHERE n.uid=? AND n.share_id=?';
    let old=await db.prepare(q).bind(u.id,rx[1]).first();
    if(old)return {note:asJson([old]).notes[0]};
    const s=await authorize(await find(rx[1]),u),at=Date.now(),id=newId();
    await db.prepare('INSERT OR IGNORE INTO saved_note_shares(id,uid,share_id,title,created,updated) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM saved_note_shares WHERE uid=?)<150').bind(id,u.id,s.id,s.title,at,at,u.id).run();
    old=await db.prepare(q).bind(u.id,s.id).first();
    if(!old)bad(409,'已達筆記收藏上限');return {note:asJson([old]).notes[0]};
  }
  if(p==='/api/saved-note-shares'&&m==='GET')return asJson((await db.prepare('SELECT n.id,n.title,n.share_id,s.author,s.duty,n.updated FROM saved_note_shares n JOIN note_shares s ON s.id=n.share_id WHERE n.uid=? ORDER BY n.updated DESC LIMIT 150').bind(u.id).all()).results);
  rx=p.match(/^\/api\/saved-note-shares\/([a-f0-9]{36})(\/annotations)?$/);
  if(rx){
    const n=await db.prepare('SELECT * FROM saved_note_shares WHERE id=? AND uid=?').bind(rx[1],u.id).first();
    if(!n)bad(404,'找不到你的筆記');
    if(m==='PATCH'&&!rx[2]){
      const b=await bodyLimit(req,bad),name=clean(b?.title,100);if(!name)bad(400,'請填筆記名稱');
      await db.prepare('UPDATE saved_note_shares SET title=?,updated=? WHERE id=? AND uid=?').bind(name,Date.now(),n.id,u.id).run();return {title:name};
    }
    if(m==='DELETE'&&!rx[2]){
      await db.batch([
        db.prepare('DELETE FROM saved_note_annotations WHERE saved_id IN (SELECT id FROM saved_note_shares WHERE id=? AND uid=?)').bind(n.id,u.id),
        db.prepare('DELETE FROM saved_note_shares WHERE id=? AND uid=?').bind(n.id,u.id),
      ]);
      return {ok:true};
    }
    const s=await find(n.share_id);
    if(m==='GET'&&!rx[2]){
      const notes=(await db.prepare('SELECT row_key,value FROM saved_note_annotations WHERE saved_id=?').bind(n.id).all()).results;
      return render(s,{id:n.id,source:n.share_id,title:n.title,updated:n.updated,annotations:Object.fromEntries(notes.map(x=>[x.row_key,x.value]))});
    }
    if(m==='PUT'&&rx[2]){
      const b=await bodyLimit(req,bad),value=clean(b?.value,900),row=b?.row;
      if(value===null||!JSON.parse(s.timeline).some(x=>x.id===row))bad(400,'找不到這一招');
      if(!value)await db.prepare('DELETE FROM saved_note_annotations WHERE saved_id=? AND row_key=?').bind(n.id,row).run();
      else await db.prepare('INSERT INTO saved_note_annotations(saved_id,row_key,value,updated) VALUES(?,?,?,?) ON CONFLICT(saved_id,row_key) DO UPDATE SET value=excluded.value,updated=excluded.updated').bind(n.id,row,value,Date.now()).run();
      return {ok:true};
    }
  }
  bad(404,'找不到這個筆記操作');
}
