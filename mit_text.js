/* Plain-text mitigation import. Pure parsing and additive merge; no network. */
const MitText=(()=>{
  const clean=s=>String(s??'').normalize('NFKC').trim();
  const key=s=>clean(s).toLowerCase().replace(/[\s:：→⇒➜➡\-—–・·【】[\]()]/g,'');
  const sec=s=>{const m=String(s).match(/(\d{1,2}):([0-5]\d)(?!\d)/);return m?+m[1]*60 + +m[2]:null};
  const trim=s=>s.replace(/^[\s:：→⇒➜➡,、;|—–-]+|[\s:：→⇒➜➡,、;|—–-]+$/g,'');
  const names=r=>[r.name,r.full].filter(Boolean);
  // Colloquial names verified against each duty's own timeline; never applied to another duty.
  const tea=[
    ['P2','一龍捲',['龍捲風 ①']],['P2','一水雷或二水雷',['水雷分攤 ①','水雷分攤 ②']],
    ['P2','二龍捲覆蓋三水雷',['龍捲風 ②'],'在二龍捲下，覆蓋三水雷'],
    ['P2','雙坦死刑',['雙重火箭飛拳']],['P2','三四龍捲',['龍捲風 ③'],'在三龍捲下，覆蓋四龍捲'],
    ['P3','一運撞球',['結晶＋撞球']],['P3','二運結束分攤',['淨化熱線']],
    ['P3','百萬神聖',['超級神聖'],'時間軸寫「超級神聖」，請確認是不是這一招。',true],
    ['P4','制導',['制導 ①','制導 ②']],
    ['P4','一測結束對坦死刑',['加重誅罰'],'',false,true],
    ['P4','二測中間分攤分散',['二測判定'],'時間軸未單列二測中間的分攤／分散，請確認。',true],
    ['P4','二地火結束站定位後誅連讀條結束前',['株連 ②'],'站定位後、株連讀條結束前下']
  ];
  const m8Aliases={'大地之喚':'大地的呼喚','光狼地烈波':'光狼陣','土之魔技 or 風之魔技':'土之魔技','狂暴前連震擊+空間斬':'連震擊'};
  const plain=s=>key(String(s).replace(/\([^()]*\)/g,''));
  const heading=r=>r.part?.split(/\s/)[0].toLowerCase();
  function rowsFor(label,rows,{phase='',half='',fight='',time=null,skill=''}={}){
    const p=label.match(/^(P\d+(?:\.\d+)?)(?=\s|:|$)/i);
    if(p){phase=p[1].toUpperCase();label=trim(label.slice(p[0].length))}
    if(time===null)time=sec(label);
    const title=trim(label.replace(/[\[(]?\d{1,2}:[0-5]\d[\])]?/,''));
    const phaseRows=phase?rows.filter(r=>heading(r)===phase.toLowerCase()):rows;
    const pool=half?phaseRows.filter(r=>r.part?.startsWith(half)):phaseRows;
    const has=(r,t)=>names(r).some(n=>key(n).includes(key(t)));
    const found=(matches,opts={})=>({id:matches.length===1&&!opts.review?matches[0].id:'',choices:matches,...opts});
    if(fight==='tea'){
      const t=tea.find(([p,l])=>p===phase&&(plain(title)===key(l)||(l.startsWith('二地火結束')&&key(title).startsWith(key('二地火結束站定位後')))));
      if(t){
        let matched=pool.filter(r=>t[2].some(k=>has(r,k)));
        if(t[5])matched=matched.filter(r=>sec(r.time)===99);
        return found(matched,{hint:t[3]||'',review:!!t[4]});
      }
      if(phase==='P4'&&/神聖大審判.*(?:誅連|株連)/.test(title)&&/[一二]地火/.test(title)){
        const ordinal=title.includes('二地火')?'②':'①';
        const field=/^(光之心|策動)$/.test(plain(skill)), explicit=/\([^)]*(?:誅連|株連)[^)]*\)/.test(skill);
        const first=pool.filter(r=>has(r,'神聖大審判')&&has(r,ordinal));
        const second=pool.filter(r=>has(r,'株連 '+ordinal));
        return found(field&&!explicit?first:second,{hint:field&&!explicit?'場地減：神聖大審判讀條後':'株連讀條結束前'});
      }
    }
    if(fight==='m8s'&&time===3&&key(title)===key('AA+空間斬')){
      return found(pool.filter(r=>sec(r.time)===15&&has(r,'空間斬')),{approx:true,hint:'00:03 是按鍵時間，覆蓋 00:15 空間斬'});
    }
    const alias=fight==='m8s'?m8Aliases[title]:null;
    const k=key(alias||title),short=plain(title);
    let matches=pool;
    if(k){
      const exact=pool.filter(r=>names(r).some(n=>key(n)===k));
      matches=exact.length?exact:pool.filter(r=>has(r,k));
      if(!matches.length&&short&&short!==k)matches=pool.filter(r=>key(r.full||r.name).includes(short));
    }
    if(time===null)return found(matches);
    const near=matches.map(r=>({r,d:sec(r.time)===null?Infinity:Math.abs(sec(r.time)-time)})).filter(x=>x.d<=8).sort((a,b)=>a.d-b.d);
    if(near.length)return found(near.filter(x=>x.d===near[0].d).map(x=>x.r),{approx:near[0].d!==0});
    // A name/time disagreement must not silently select the nearest unrelated mechanic.
    return found(matches.length?matches:pool.filter(r=>sec(r.time)!==null&&Math.abs(sec(r.time)-time)<=8),{review:true,hint:'招式名稱和時間對不上，請選正確的時間軸項目。'});
  }
  const alias={聖光:'聖光幕簾',解除:'武裝解除',武裝:'武裝戍衛',桑巴:'防守之桑巴',reprise:'雪仇',reprisal:'雪仇',addle:'昏亂',feint:'牽制',rampart:'鐵壁',幕簾:'聖光幕簾',幕帘:'聖光幕簾',铁壁:'鐵壁',昏乱:'昏亂',牵制:'牽制',行吟:'行吟',桑巴:'防守之桑巴',罩子:'野戰治療陣'};
  const skillFor=(input,skills)=>{
    const k=key(input),target=key(Object.hasOwn(alias,k)?alias[k]:input);
    if(!k)return null;
    const matches=skills.filter(a=>key(a[0])===target);
    if(matches.length)return matches[0];
    if(target.length<2)return null;
    const short=skills.filter(a=>key(a[0]).includes(target));
    return short.length===1?short[0]:null;
  };
  const rolePattern=()=>/(?<![A-Za-z0-9])(MT|ST|H[12]|D[1-4])(?![A-Za-z0-9])/gi;
  function parse(text,rows,slots,skillsFor,{fight=''}={}){
    const out=[];const notes=[];let last=null,phase='',half='',truncated=false;
    const split=s=>trim(s).split(/[+、,;|/]/).map(trim).filter(Boolean);
    const add=(raw,label,time,s,input)=>{
      if(out.length>=160){truncated=true;return}
      const remarks=[...input.matchAll(/\(([^()]*)\)/g)].map(m=>m[1]);
      const name=trim(input.replace(/\([^()]*\)/g,''));
      const match=label||time!==null?rowsFor(label,rows,{phase:last?.phase||phase,half,fight,time,skill:input}):{id:'',choices:[]};
      let k=s?skillFor(name,skillsFor(s)):null;
      if(!s&&name){
        const eligible=slots.map(slot=>[slot,skillFor(name,skillsFor(slot))]).filter(x=>x[1]);
        if(eligible.length===1)[s,k]=eligible[0];
      }
      out.push({raw,label,id:match.id,choices:match.choices,approx:match.approx,hint:match.hint||'',s,k:k?.[0]||'',typed:name,remarks,time});
    };
    for(const line of String(text).split(/\r?\n/)){
      const raw=clean(line).replace(/^(?:[-*•>]+\s*)+/,'');if(!raw)continue;
      const header=raw.match(/^(P\d+(?:\.\d+)?)\s*(?::)?$/i);
      if(header){phase=header[1].toUpperCase();last=null;continue}
      if(/^◆/.test(raw)){
        if(fight==='m8s'){half=/前半|門神/.test(raw)?'前半':/後半|本體/.test(raw)?'後半':half}
        last=null;continue;
      }
      if(/^(?:\(|🔶|✨|↑|※)/u.test(raw)){notes.push(line.trim());continue}
      let txt=raw;
      const start=txt.match(/^(?:(P\d+(?:\.\d+)?)\s+)?\[?(\d{1,2}:[0-5]\d)\]?(?=\s|:|$)\s*:?\s*/i);
      const time=start?sec(start[2]):null;
      if(start)txt=txt.slice(start[0].length);
      let label='',body=txt;
      // Split label from assignments before looking for roles, particularly when a label's annotation mentions MT/ST.
      const sep=txt.match(/^.+?(?::|→|->)/);
      if(sep){label=trim(sep[0].replace(/(?::|→|->)$/,''));body=txt.slice(sep[0].length)}
      else{
        const r=[...txt.matchAll(rolePattern())][0];
        if(r){label=trim(txt.slice(0,r.index));body=txt.slice(r.index)}
      }
      const searchable=body.replace(/\([^()]*\)/g,s=>' '.repeat(s.length));
      const roles=[...searchable.matchAll(rolePattern())];
      if(label||time!==null){last={label,time,phase:start?.[1]?.toUpperCase()||phase}}
      if(roles.length){
        roles.forEach((r,i)=>{
          const span=body.slice(r.index+r[0].length,roles[i+1]?.index??body.length);
          // Never split commas which are part of a timing annotation.
          const parts=span.split(/[+、,;|/](?![^()]*\))/).map(trim).filter(Boolean);
          for(const n of(parts.length?parts:['']))add(raw,last?.label||'',last?.time??null,r[0].toUpperCase(),n);
        });
      }else if(sep||start){
        if(body.trim())for(const n of split(body))add(raw,label,time,'',n);
      }else if(rowsFor(raw,rows,{phase,half,fight}).choices.length){
        last={label:raw,time:null,phase};
      }else if(split(raw).some(n=>slots.some(s=>skillFor(n,skillsFor(s))))){
        for(const n of split(raw))add(raw,last?.label||'',last?.time??null,'',n);
      }else notes.push(line.trim());
      if(truncated)break;
    }
    out.truncated=truncated;out.notes=notes;return out;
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
  return {parse,merge,skillFor};
})();
if(typeof module==='object'&&module.exports)module.exports=MitText;
