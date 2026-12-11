/* Plain-text mitigation import. Pure parsing and additive merge; no network. */
const MitText=(()=>{
  const clean=s=>String(s??'').normalize('NFKC').trim();
  const key=s=>clean(s).toLowerCase().replace(/[\s:：→⇒➜➡\-—–・·【】[\]()]/g,'');
  const sec=s=>{const m=String(s).match(/(\d{1,2}):([0-5]\d)(?!\d)/);return m?+m[1]*60 + +m[2]:null};
  const trim=s=>s.replace(/^[\s:：→⇒➜➡,、;|—–-]+|[\s:：→⇒➜➡,、;|—–-]+$/g,'');
  const names=r=>[r.name,r.full].filter(Boolean);
  function rowsFor(label,rows){
    const phase=label.match(/^(P\d+(?:\.\d+)?)(?=\s|:|$)/i);
    if(phase)label=trim(label.slice(phase[0].length));
    const time=sec(label), title=key(trim(label.replace(/[\[(]?\d{1,2}:[0-5]\d[\])]?/,'')));
    let pool=phase?rows.filter(r=>r.part?.split(/\s/)[0].toLowerCase()===phase[1].toLowerCase()):rows;
    if(title){
      const exact=pool.filter(r=>names(r).some(n=>key(n)===title));
      pool=exact.length?exact:pool.filter(r=>names(r).some(n=>key(n).includes(title)));
      if(!pool.length)return {id:'',choices:[]};
    }
    if(time===null)return {id:pool.length===1?pool[0].id:'',choices:pool};
    pool=pool.map(r=>({r,delta:sec(r.time)===null?Infinity:Math.abs(sec(r.time)-time)})).filter(x=>x.delta<=8).sort((a,b)=>a.delta-b.delta);
    const near=pool.length?pool.filter(x=>x.delta===pool[0].delta):[];
    return {id:near.length===1?near[0].r.id:'',choices:near.map(x=>x.r),approx:near.length===1&&near[0].delta!==0};
  }
  const alias={reprise:'雪仇',reprisal:'雪仇',addle:'昏亂',feint:'牽制',rampart:'鐵壁',幕簾:'聖光幕簾',幕帘:'聖光幕簾',铁壁:'鐵壁',昏乱:'昏亂',牵制:'牽制',行吟:'行吟',桑巴:'防守之桑巴',罩子:'野戰治療陣'};
  const skillFor=(input,skills)=>{
    const k=key(input),target=key(Object.hasOwn(alias,k)?alias[k]:input);
    if(!k)return null;
    const matches=skills.filter(a=>key(a[0])===target);
    if(matches.length)return matches[0];
    if(target.length<2)return null;
    const short=skills.filter(a=>key(a[0]).includes(target));
    return short.length===1?short[0]:null;
  };
  function parse(text,rows,slots,skillsFor){
    const out=[];let prev='',truncated=false;
    const add=(raw,label,s,name)=>{
      if(out.length>=160){truncated=true;return}
      const match=label?rowsFor(label,rows):{id:'',choices:[]};
      let k=s?skillFor(name,skillsFor(s)):null;
      if(!s&&name){
        const eligible=slots.map(slot=>[slot,skillFor(name,skillsFor(slot))]).filter(x=>x[1]);
        if(eligible.length===1)[s,k]=eligible[0];
      }
      out.push({raw,label,id:match.id,choices:match.choices,approx:match.approx,s,k:k?.[0]||'',typed:name});
    };
    for(const line of String(text).split(/\r?\n/)){
      const raw=clean(line).replace(/^(?:[-*•>]+\s*)+/,''); if(!raw)continue;
      const roles=[...raw.matchAll(/(?<![A-Za-z0-9])(MT|ST|H[12]|D[1-4])(?![A-Za-z0-9])/gi)];
      const split=s=>trim(s).split(/[+、,;|/]/).map(trim).filter(Boolean);
      if(roles.length){
        const label=trim(raw.slice(0,roles[0].index)); if(label)prev=label;
        roles.forEach((r,i)=>{
          const skills=split(raw.slice(r.index+r[0].length,roles[i+1]?.index??raw.length));
          for(const n of (skills.length?skills:['']))add(raw,label||prev,r[0].toUpperCase(),n);
        });
      }else{
        const arrow=raw.match(/[→⇒➜➡]|->/);
        const time=raw.match(/^(?:P\d+(?:\.\d+)?\s+)?\[?\d{1,2}:[0-5]\d\]?/i);
        const colon=!time&&raw.match(/^([^:]+):(.+)$/);
        const target=arrow?trim(raw.slice(0,arrow.index)):time?time[0]:colon?trim(colon[1]):'';
        const remainder=arrow?trim(raw.slice(arrow.index+arrow[0].length)):time?trim(raw.slice(time[0].length)):colon?trim(colon[2]):'';
        if(target){prev=target;if(remainder)for(const n of split(remainder))add(raw,prev,'',n);}
        else if(rowsFor(raw,rows).choices.length){prev=raw;}
        else {const parts=split(raw);for(const n of (parts.length?parts:[raw]))add(raw,prev,'',n);}
      }
      if(truncated)break;
    }
    out.truncated=truncated;return out;
  }
  function merge(picks,current){
    const changes=new Map();let count=0;
    for(const {id,s,k,t} of picks){
      if(!changes.has(id))changes.set(id,current(id).slice());
      const a=changes.get(id);
      if(!a.some(x=>x.s===s&&key(x.k)===key(k)&&x.t===t)){a.push({s,k,t});count++;}
    }
    return {changes,count};
  }
  return {parse,merge};
})();
if(typeof module==='object'&&module.exports)module.exports=MitText;
