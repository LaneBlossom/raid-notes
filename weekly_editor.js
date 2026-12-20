/* Shared weekly editor for account defaults and individual group overrides. */
window.RNAvailability=(()=>{
  const WD=['一','二','三','四','五','六','日'],ORDER=[1,2,3,4,5,6,0],STEP=30,MAX=1680;
  const empty=()=>({on:false,from:1200,to:1440});
  const clone=w=>Object.fromEntries(WD.map((_,i)=>[i,{...empty(),...w?.[i]}]));
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const fullday={'一':0,'二':1,'三':2,'四':3,'五':4,'六':5,'日':6,'天':6};
  function zhNum(s){
    if(/^\d+$/.test(s))return +s;
    const n=c=>c==='兩'?2:({零:0,〇:0,一:1,二:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9})[c];
    if(s.includes('十')){const [a,b]=s.split('十');return (a?n(a):1)*10+(b?n(b):0)}
    return s.length===1?n(s):NaN;
  }
  function readClock(raw,carry=''){
    const m=raw.match(/^(隔天|隔日|次日)?(凌晨|早上|上午|中午|下午|晚上|晚間)?([\d零〇一二兩三四五六七八九十]{1,3})(?:\s*:\s*(\d{2})|(?:點|時)(半|[\d零〇一二兩三四五六七八九十]{1,3}分?)?)$/);
    if(!m)return null;
    const [,next,period,h,num,spoken]=m;
    let hour=zhNum(h),minute=num?+num:spoken==='半'?30:spoken?zhNum(spoken.replace(/分$/,'')):0;
    const zone=period||(next||num?'':carry);
    if(hour>24||(hour===24&&minute)||![0,30].includes(minute)||!(hour>=0))return null;
    if(period&&hour>12)return null;
    if(!next&&!num&&!zone&&hour>0&&hour<=12)return null;
    if(hour<12&&hour>0&&['下午','晚上','晚間','中午'].includes(zone))hour+=12;
    if(hour===12&&zone==='凌晨')hour=0;
    if(hour===12&&['晚上','晚間'].includes(zone))hour=24;
    if(next&&hour>=24)return null;
    return {minute:(next?1440:0)+hour*60+minute,period:zone};
  }
  const normalizeSpeech=raw=>raw.normalize('NFKC').replace(/禮拜|星期|周/g,'週').replace(/週\s+/g,'週')
    .replace(/(?:這|本)(?:一個|個|一)?週/g,'這週').replace(/下(?:一個|個|一)?週/g,'下週')
    .replace(/(?:再下|下下)\s*(?:一個|個|一)?\s*週/g,'下下週')
    .replace(/((?:這|下下|下)週)\s*的\s*(?=週?\s*[一二三四五六日天1-7])/g,'$1')
    .replace(/(?:每個|每一個)週/g,'每週').replace(/隔天|第二天|第二日/g,'隔日')
    .replace(/週([1-7])/g,(_,n)=>'週'+'一二三四五六日'[+n-1]);
  const clockText=/(?:隔日|次日)?(?:凌晨|早上|上午|中午|下午|晚上|晚間)?[\d零〇一二兩三四五六七八九十]{1,3}(?::\d{2}|(?:點|時)(?:半|[\d零〇一二兩三四五六七八九十]{1,3}分?)?)/g;
  const absence=/(?:不(?:會|能|想|用)?(?:打|玩|排|參加|參團)|沒(?:有)?空|休息|請假|有事|不行|不在)/;
  function startOnlyClock(body, token){
    if(!token)return false;
    const tail=body.slice(token.index+token[0].length).replace(/[，、,。；;：:\s]/g,'');
    return /^(?:(?:以|之)?後|起|開始)/.test(tail)&&!/(?:到|至|最晚|結束|截止|多|左右|大概)/.test(tail);
  }
  function axisMinute(TZ,k,m){
    const label=TZ.axis(k,m),clock=label.match(/(\d{2}):(\d{2})$/);
    return clock?+clock[1]*60+(+clock[2])+(label.startsWith('隔日 ')?1440:label.startsWith('前日 ')?-1440:0):NaN;
  }
  function parseWeek(text,base,TZ){
    const src=normalizeSpeech(text).replace(/\s+/g,'').replace(/禮拜/g,'週');
    if(/(?:這|下)週/.test(src))return {error:'這句有指定哪一週。只影響那一次的話，請用「快速請假」，不要改到每週。'};
    if(/或是|或者|說不定|不打的話|不排的話/.test(src))return {error:'這句有不同選項或條件。請先選定要改的日子，再預覽。'};
    const tok=[...src.matchAll(/平日|平常|平時|上班日|工作日|週末|每天|每日|全週|週[一二三四五六日天](?:(?:到|至|[~–-])週?[一二三四五六日天]|(?:[、及]|跟|和|還有)週[一二三四五六日天])*/g)];
    if(!tok.length)return {error:'你想改哪幾天？例如說「週六不打」，或先點週表選日期。'};
    const rows=clone(base),changes=new Map(),periodByDay=new Map(),unresolved=[];
    const lead=src.slice(0,tok[0].index);
    if(/除了|除外|不要改|不是/.test(lead))unresolved.push('「'+lead+'」的例外範圍不清楚，請把原則和例外分開說。');
    for(let i=0;i<tok.length;i++){
      const word=tok[i][0],from=tok[i].index+word.length,end=tok[i+1]?.index??src.length;
      let body=src.slice(from,end);
      if(i===0&&/^(?:我|幫我|麻煩我?)*(?:不打|不排|沒空|不能打|有事|想請假|要請假|請假)$/.test(lead))body=lead+body;
      const dayMatch=word.startsWith('週')?[...word.matchAll(/[一二三四五六日天]/g)].map(x=>fullday[x[0]]):[];
      let days=/^(平日|上班日|工作日)$/.test(word)?[0,1,2,3,4]:word==='週末'?[5,6]:dayMatch.length?dayMatch:ORDER;
      if(dayMatch.length===2&&/(?:到|至|[~–-])/.test(word)){const [a,b]=dayMatch;days=Array.from({length:(b-a+7)%7+1},(_,j)=>(a+j)%7)}
      if(word==='平常'||word==='平時'){
        if(!body.replace(/[，、,。；;]/g,''))continue;
        unresolved.push('「'+word+'」是平日還是每天？請補要套用的日期。');continue;
      }
      const unsure=msg=>{
        unresolved.push(word+'：'+msg);
        for(const k of days){rows[k]={...clone(base)[k]};changes.delete(k);periodByDay.delete(k)}
      };
      if(/^(?:照舊|維持不變|跟原本一樣|先不動)[，、,。；;]*$/.test(body))continue;
      const times=[...body.matchAll(clockText)],noTimes=times.length===0;
      if(/除了|除外|不要改|不是|不確定|不知道|還沒決定/.test(body)){unsure('例外或時段還不確定，請把要改的時間說清楚。');continue}
      if(noTimes&&absence.test(body)&&!/(?:幾點|半|前|之後|以前|早點|晚點|提早|晚一點|比較晚|比較早)/.test(body)){
        for(const k of days){rows[k]={...rows[k],on:false};changes.set(k,true);periodByDay.delete(k)}
        continue;
      }
      if(times.length===1&&startOnlyClock(body,times[0])&&!absence.test(body)){
        const f=readClock(times[0][0]);
        if(!f){unsure('請補早上或晚上，時間要是整點或半點。');continue}
        for(const k of days){
          const original=rows[k];
          const start=Array.from({length:MAX/STEP},(_,i)=>i*STEP).find(m=>axisMinute(TZ,k,m)===f.minute);
          const name='週'+WD[k];
          if(start===undefined){unresolved.push(name+'：開始時間超出週表範圍。');rows[k]=clone(base)[k];changes.delete(k);periodByDay.delete(k);continue}
          if(!original?.on||!Number.isInteger(original.to)||original.to<=start){
            unresolved.push(name+(original?.on&&Number.isInteger(original.to)?'：原本的結束時間不晚於新開始時間，最晚到幾點？':'：沒有設過結束時間，最晚到幾點？'));
            rows[k]=clone(base)[k];changes.delete(k);periodByDay.delete(k);continue;
          }
          rows[k]={on:true,from:start,to:original.to};changes.set(k,true);periodByDay.set(k,f.period);
        }
        continue;
      }
      if(times.length<2){
        const missing=times.length?'還要補開始或結束時間。':/早|晚/.test(body)?'要改成幾點到幾點？':'幾點開始、幾點結束？';
        unsure(missing);continue;
      }
      const [first,last]=times;
      const between=body.slice(first.index+first[0].length,last.index);
      if(times.length!==2||!/(?:到|至|直到|[~–—-]|最晚|結束)/.test(between)||/(?:多|左右|可能)/.test(between)||body.slice(last.index+last[0].length).startsWith('多')||absence.test(body)){
        unsure('範圍還不夠明確，請補一段確切的開始和結束。');continue;
      }
      const prior=days.length===1&&/(?:例外|改成|改為|改)/.test(body.slice(0,first.index))?periodByDay.get(days[0]):'';
      const f=readClock(first[0],prior),t=f&&readClock(last[0],f.period);
      if(!f||!t){unsure('請補早上或晚上，時間要是整點或半點。');continue}
      if(f.minute===t.minute){unsure('開始和結束不能一樣。');continue}
      if(t.minute<f.minute&&t.minute<1440)t.minute+=1440;
      const resolved=days.map(k=>{
        let from=-1,to=-1;
        for(let m=0;m<=MAX;m+=STEP){
          const a=TZ.axis(k,m),clock=a.match(/(\d{2}):(\d{2})$/);if(!clock)continue;
          const v=+clock[1]*60+(+clock[2])+(a.startsWith('隔日 ')?1440:a.startsWith('前日 ')?-1440:0);
          if(v===f.minute&&from<0)from=m;if(v===t.minute&&to<0)to=m;
        }
        return {k,on:true,from,to};
      });
      if(resolved.some(x=>x.from<0||x.to<=x.from)){unsure('這段時間超出週表可填範圍。');continue}
      for(const {k,...value} of resolved){rows[k]=value;changes.set(k,true);periodByDay.set(k,f.period)}
    }
    if(!changes.size)return {error:unresolved.join(' ')||'請補要改的日期，和幾點到幾點。'};
    return {rows,changed:[...changes.keys()],unresolved};
  }
  // One pointer rule for weekly editors and one-off dates. Keyboard input still uses the native sliders.
  function bindRange(el,{read,paint,finish,cancel}){
    let drag=null;
    const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
    const clock=(e,d)=>d.lo+(e.clientX-d.rect.left)/d.rect.width*(d.hi-d.lo);
    function move(e){
      const d=drag;
      const t=Math.round((clock(e,d)-d.offset)/STEP)*STEP;
      d.f=d.edge==='from'?clamp(t,Math.min(d.lo,d.to-STEP),d.to-STEP):d.from;
      d.t=d.edge==='to'?clamp(t,d.from+STEP,d.hi):d.to;
      paint(d,d.f,d.t);
    }
    el.addEventListener('pointerdown',e=>{
      if(drag||e.button!==0||e.isPrimary===false)return;
      const d=read(e);
      if(!d||!d.rect.width)return;
      const x=clock(e,d);
      // 兩個把手的可點範圍各 44px，靠很近時會重疊：選離手指近的那個，不是剛好疊在上面的那個
      const near=Math.abs(x-d.from)<Math.abs(x-d.to)||(Math.abs(x-d.from)===Math.abs(x-d.to)&&x<d.from)?'from':'to';
      d.edge=d.handle&&Math.abs(x-d[d.handle])<=Math.abs(x-d[d.handle==='from'?'to':'from'])?d.handle:near;
      d.offset=d.edge===d.handle?x-d[d.edge]:0;
      d.id=e.pointerId;drag=d;
      e.preventDefault();el.setPointerCapture(e.pointerId);
      d.focus?.(d.edge);move(e);
    });
    el.addEventListener('pointermove',e=>{if(drag?.id===e.pointerId)move(e)});
    el.addEventListener('pointerup',e=>{
      if(drag?.id!==e.pointerId)return;
      move(e);const d=drag;drag=null;finish(d,d.f,d.t);
    });
    const restore=e=>{if(drag?.id===e.pointerId){const d=drag;drag=null;cancel(d)}};
    el.addEventListener('pointercancel',restore);el.addEventListener('lostpointercapture',restore);
  }
  function mount(el,{get,commit,TZ,overview=false,inlineDay=false,inlinePlace=inlineDay,autoCommit=false,context=()=>''}){
    let prev='',busy=false,openDay=null,preview=null;
    const panelId=el.id+'-day-editor';
    if(overview)el.classList.add('rn-av-overview');
    if(overview&&inlinePlace)el.classList.add('rn-av-inline');
    const autoStates=new Map();
    const automatic=(scope=context())=>{if(!autoStates.has(scope))autoStates.set(scope,{});return autoStates.get(scope)};
    const currentRows=()=>clone(autoCommit?automatic().next??get():get());
    async function flushAuto(scope){
      const a=automatic(scope);
      if(a.running||!a.next)return;
      a.running=true;a.error=false;
      if(scope===context())paintAuto();
      try{
        while(a.next){
          const next=a.next,msg=a.msg;
          let ok=false;
          try{ok=await commit(next,msg,scope)!==false}catch(_){}
          if(!ok){a.error=true;break}
          if(a.next===next)a.next=null;
        }
      }finally{
        a.running=false;
        if(scope===context()){render();paintAuto()}
      }
    }
    function queueAuto(rows,msg){
      const scope=context(),a=automatic(scope);
      a.next=rows;a.msg=msg;a.error=false;
      render(true);void flushAuto(scope);
    }
    function paintAuto(){
      const a=automatic(),status=el.querySelector('[data-av-auto-status]'),retry=el.querySelector('[data-av-retry]');
      if(!status)return;
      status.textContent=a.error?'時間還沒儲存成功。':a.next?'儲存中…':'';
      retry.hidden=!a.error;
    }
    const pendingByScope=new Map();
    function pending(){const id=context();if(!pendingByScope.has(id))pendingByScope.set(id,new Map());return pendingByScope.get(id)}
    const same=(a,b)=>a.on===b.on&&a.from===b.from&&a.to===b.to;
    const withDraft=(saved=clone(get()),changes=pending())=>Object.assign(saved,Object.fromEntries([...changes].map(([k,x])=>[k,x.value])));
    function setDraft(k,value){
      const saved=clone(get())[k],changes=pending();
      if(same(saved,value))changes.delete(k);
      else changes.set(k,{value,base:changes.get(k)?.base??saved});
    }
    const opt=(k,v,from,to)=>{let s='';for(let m=from;m<=to;m+=STEP)s+='<'+'option value="'+m+'"'+(m===v?' selected':'')+'>'+esc(TZ.axis(k,m))+'</option>';return s};
    const range=(k,f,t)=>TZ.weekRange(k,f,t);
    function make(k,w,weekLo=960){
      const name='週'+WD[k],f=w.from,t=w.to>f?w.to:Math.min(MAX,f+STEP),lo=Math.min(weekLo,f);
      const buttons='<option value="">選日期</option><option value="wd">平日</option><option value="we">週末</option><option value="all">每天</option>'+WD.map((n,i)=>i===k?'':'<option value="'+i+'">週'+n+'</option>').join('');
      const h=['from','to'].map((d,i)=>'<input type="range" data-av-handle="'+d+'" min="'+lo+'" max="'+MAX+'" step="'+STEP+'" value="'+(i?t:f)+'" aria-label="'+name+(i?' 結束時間':' 開始時間')+'">').join('');
      const rail='<div class="rn-av-range" data-lo="'+lo+'"><div class="rn-av-rail"><span></span></div>'+h+'<span data-av-hit="from" aria-hidden="true"></span><span data-av-hit="to" aria-hidden="true"></span></div>';
      const inputs='<div class="rn-av-inputs"><label>開始<select data-av-from aria-label="'+name+' 開始">'+opt(k,f,0,MAX-STEP)+'</select></label>'+
       '<label>結束<select data-av-to aria-label="'+name+' 結束">'+opt(k,t,f+STEP,MAX)+'</select></label><button type="button" data-av-apply>套用</button>'+
       '<div class="rn-av-copy"><label>複製到<select data-av-dest aria-label="'+name+' 複製到其他天" '+(w.on?'':'disabled')+'>'+buttons+'</select></label><button type="button" data-av-copy disabled>複製</button></div></div>';
      // 同一件事一個入口：編輯中的那天，那一列的時間條本身就是拉桿（和其他天同一個刻度），下面只放精確時間的下拉選單
      if(inlinePlace)return `<div class="rn-av-editrow"><button type="button" data-av-day="${k}" aria-expanded="true" aria-controls="${panelId}" aria-label="${name}（收起）"><b>${name}</b></button>${rail}<span class="rn-av-mini-label" data-av-live aria-hidden="true">${esc(w.on?range(k,f,t):'不排時段')}</span><span class="rn-av-mini-pen" aria-hidden="true"><i class="ic ic-pen"></i></span></div><div class="rn-av-day" id="${panelId}"><div class="rn-av-inputs">
        <label>開始<select data-av-from aria-label="${name} 開始">${opt(k,f,0,MAX-STEP)}</select></label>
        <label>結束<select data-av-to aria-label="${name} 結束">${opt(k,t,f+STEP,MAX)}</select></label>
        <button type="button" data-av-toggle aria-pressed="${w.on}">${w.on?'不排這天':'排這天'}</button>
        <label>複製到<select data-av-dest aria-label="${name} 複製到其他天（方向鍵選好按 Enter）"${w.on?'':' disabled'}>${buttons}</select></label>
      </div>${w.on?'':`<p class="hint rn-av-offnote" role="status">這天目前不排時段。按「排這天」，拖上面的時間條，或直接改開始／結束時間就會排入。</p>`}</div>`;
      return '<div class="rn-av-day" data-av-row="'+k+'"'+(overview?' id="'+panelId+'"':'')+'><div class="rn-av-title"><div class="rn-av-when"><b>'+(overview?'編輯 ':'')+name+'</b><span data-av-summary>'+esc(w.on?range(k,f,t):'不排時段')+'</span></div><button type="button" data-av-off '+(w.on?'':'disabled')+'>不排這天</button></div>'+
       (rail+inputs)+'</div>';
    }
    function draw(row,f,t,preview){
      const k=+row.dataset.avRow,rail=row.querySelector('.rn-av-range'),hs=rail.querySelectorAll('input');
      let lo=+rail.dataset.lo;
      if(f<lo){lo=f;rail.dataset.lo=lo;hs.forEach(e=>e.min=lo)}
      rail.style.setProperty('--av-f',(f-lo)/(MAX-lo)*100+'%');
      rail.style.setProperty('--av-t',(t-lo)/(MAX-lo)*100+'%');
      hs[0].value=f;hs[1].value=t;
      hs[0].setAttribute('aria-valuetext',TZ.axis(k,f));hs[1].setAttribute('aria-valuetext',TZ.axis(k,t));
      const live=row.querySelector('[data-av-live]');if(live&&preview)live.textContent=range(k,f,t);
      if(preview&&!inlinePlace){row.dataset.preview='1';row.querySelector('[data-av-summary]').textContent=range(k,f,t)+'（未套用）'}
    }
    function render(force=false){
      const saved=clone(get()),key=JSON.stringify([autoCommit?automatic().next??saved:saved,TZ.zone,context()]);
      if(prev&&key!==prev)preview=null;
      const w=inlineDay?withDraft(saved):preview?.rows??(autoCommit?automatic().next??saved:saved);
      if(!force&&key===prev)return;
      prev=key;
      if(overview){
        const lo=Math.min(960,...ORDER.filter(k=>w[k].on).map(k=>w[k].from));
        const bars=ORDER.map(k=>{
          const {on,from,to}=w[k],pct=m=>Math.max(0,Math.min(100,(m-lo)/(MAX-lo)*100));
          const label=inlinePlace&&openDay===k?'編輯中':on?range(k,from,to):'不排時段';
          const selected=openDay===k;
          if(inlinePlace&&selected)return `<li class="rn-av-editing" data-av-row="${k}">${make(k,w[k],lo)}</li>`;
          return `<li><button type="button" data-av-day="${k}" aria-expanded="${selected}" aria-controls="${panelId}"${preview?' disabled':''}${(inlineDay?pending().has(k):preview?.changed.includes(k))?' data-av-changed':''}><b>週${WD[k]}</b><span class="rn-av-mini" aria-hidden="true">${on?`<i style="left:${pct(from)}%;right:${100-pct(to)}%"></i>`:''}</span><span class="rn-av-mini-label">${esc(label)}</span><span class="rn-av-mini-pen" aria-hidden="true"><i class="ic ic-pen"></i></span></button></li>`;
        }).join('');
        const toolbar=inlineDay?'<div class="rn-av-savebar"><span>每週時段</span><button type="button" data-av-discard hidden>放棄變更</button><button type="button" class="pri" data-av-save-week>儲存</button><span data-av-week-status role="status"></span></div>':autoCommit?'<div class="rn-av-autosave"><span data-av-auto-status role="status"></span><button type="button" data-av-retry hidden>重試儲存</button></div>':'';
        el.innerHTML=toolbar+'<ul class="rn-av-mini-week" aria-label="整週可參團時段"'+(inlineDay&&busy?' inert':'')+'>'+bars+'</ul>'+(openDay===null?'<div id="'+panelId+'" hidden></div>':inlinePlace?'':make(openDay,w[openDay]));
      }else el.innerHTML=ORDER.map(k=>make(k,w[k])).join('');
      el.querySelectorAll('[data-av-row]').forEach(row=>{const i=+row.dataset.avRow;if(!w[i].on)row.dataset.off='1';draw(row,w[i].from,w[i].to,false)});
      if(inlineDay)paintToolbar();
      if(autoCommit)paintAuto();
    }
    function paintToolbar(){
      const n=pending().size;
      el.querySelector('[data-av-save-week]').disabled=!n||busy;
      el.querySelector('[data-av-discard]').hidden=!n;
      el.querySelector('[data-av-discard]').disabled=busy;
      el.querySelector('[data-av-save-week]').textContent=busy?'儲存中…':'儲存';
      el.querySelector('[data-av-week-status]').textContent=n?'有 '+n+' 天尚未儲存':'';
    }
    function paintInlineDay(row,k,f,t){
      setDraft(k,{on:true,from:f,to:t});
      delete row.dataset.off;row.querySelector('.rn-av-offnote')?.remove();
      const toggle=row.querySelector('[data-av-toggle]');
      toggle.textContent='不排這天';toggle.setAttribute('aria-pressed','true');
      row.querySelector('[data-av-dest]').disabled=false;
      const btn=el.querySelector('[data-av-day="'+k+'"]');
      btn.toggleAttribute('data-av-changed',pending().has(k));
      const w=withDraft(),lo=Math.min(960,...ORDER.filter(d=>w[d].on).map(d=>w[d].from));
      const pct=m=>Math.max(0,Math.min(100,(m-lo)/(MAX-lo)*100));
      ORDER.forEach(d=>{
        const bar=el.querySelector('[data-av-day="'+d+'"] .rn-av-mini'),v=w[d];
        if(bar)bar.innerHTML=v.on?`<i style="left:${pct(v.from)}%;right:${100-pct(v.to)}%"></i>`:'';
      });
      paintToolbar();
    }
    function syncInputs(e){
      if(busy)return;
      const t=e.target,row=t.closest('[data-av-row]');
      if(!row)return;
      const k=+row.dataset.avRow, f=row.querySelector('[data-av-from]'),e2=row.querySelector('[data-av-to]');
      let a=+f.value,b=+e2.value;
      if(t.dataset.avHandle==='from'){a=Math.min(+t.value,b-STEP);f.value=a}
      if(t.dataset.avHandle==='to')b=Math.max(+t.value,a+STEP);
      b=Math.max(b,a+STEP);
      e2.innerHTML=opt(k,b,a+STEP,MAX);
      draw(row,a,b,true);
      return {row,k,from:a,to:b};
    }
    function completeChange({row,k,from,to}){
      if(!row.isConnected)return;
      if(inlineDay)paintInlineDay(row,k,from,to);
      else if(autoCommit){
        const w=currentRows(),value={on:true,from,to};
        if(!same(w[k],value)){w[k]=value;queueAuto(w,'已儲存週'+WD[k]+'的時間')}
      }
    }
    bindRange(el,{
      read(e){
        if(busy||preview)return;
        const rail=e.target.closest('.rn-av-range'),row=rail?.closest('[data-av-row]');
        if(!row)return;
        const from=+row.querySelector('[data-av-from]').value,to=+row.querySelector('[data-av-to]').value;
        return {row,k:+row.dataset.avRow,rect:rail.getBoundingClientRect(),lo:+rail.dataset.lo,hi:MAX,from,to,
          handle:e.target.dataset.avHit,focus:edge=>row.querySelector('[data-av-handle="'+edge+'"]').focus({preventScroll:true})};
      },
      paint({row,k},from,to){
        if(!row.isConnected)return;
        row.querySelector('[data-av-from]').value=from;
        row.querySelector('[data-av-to]').innerHTML=opt(k,to,from+STEP,MAX);
        draw(row,from,to,true);
      },
      finish(d,from,to){completeChange({row:d.row,k:d.k,from,to})},
      cancel(d){if(d.row.isConnected)render(true)}
    });
    el.addEventListener('input',e=>{
      if(!e.target.matches('[data-av-handle]'))return;
      const v=syncInputs(e);if(v&&inlineDay)completeChange(v);
    });
    el.addEventListener('change',e=>{
      if(e.target.matches('[data-av-from],[data-av-to],[data-av-handle]')){
        const v=syncInputs(e);if(v)completeChange(v);
      }
      if(e.target.matches('[data-av-dest]')){
        if(inlinePlace){if(e.target.dataset.kbd!=='1')copyInline(e.target)}
        else e.target.closest('.rn-av-copy').querySelector('button').disabled=!e.target.value;
      }
    });
    function copyInline(select){
      delete select.dataset.kbd;
      const row=select.closest('[data-av-row]'),k=+row.dataset.avRow,v=select.value,w=inlineDay?withDraft():currentRows();
      if(!v||!w[k].on||busy)return;
      const days=({wd:[0,1,2,3,4],we:[5,6],all:[0,1,2,3,4,5,6]})[v]??[+v];
      days.filter(d=>d!==k).forEach(d=>{if(inlineDay)setDraft(d,{...w[k]});else w[d]={...w[k]}});
      if(inlineDay)render(true);else if(autoCommit)queueAuto(w,'已複製週'+WD[k]+'的時間');
      el.querySelector('[data-av-dest]')?.focus({preventScroll:true});
    }
    /* 「複製到」用鍵盤：方向鍵只是選，按 Enter 才複製（不然按一下↓就直接套用「平日」，選不到「每天」） */
    el.addEventListener('keydown',e=>{
      const s=e.target;if(!inlinePlace||!s.matches?.('[data-av-dest]'))return;
      if(e.key==='Enter'){e.preventDefault();copyInline(s);return}
      if(/^(Arrow|Home|End|Page)/.test(e.key)||e.key.length===1)s.dataset.kbd='1';
    });
    el.addEventListener('focusout',e=>{const s=e.target;if(s.matches?.('[data-av-dest]')&&s.dataset.kbd==='1'){delete s.dataset.kbd;s.value=''}});
    el.addEventListener('click',async e=>{
      if(autoCommit&&!busy){
        if(e.target.closest('[data-av-retry]')){void flushAuto(context());return}
        const toggle=e.target.closest('[data-av-toggle]');
        if(toggle){
          const k=+toggle.closest('[data-av-row]').dataset.avRow,w=currentRows();
          w[k].on=!w[k].on;queueAuto(w,w[k].on?'已排入週'+WD[k]:'週'+WD[k]+'不排時段');return;
        }
      }
      if(inlineDay){
        if(busy)return;
        const action=e.target.closest('[data-av-save-week],[data-av-discard],[data-av-toggle]');
        if(action){
          const changes=pending(),scope=context();
          if(action.matches('[data-av-discard]')){changes.clear();render(true);return}
          if(action.matches('[data-av-toggle]')){
            const k=+action.closest('[data-av-row]').dataset.avRow,w=withDraft();
            setDraft(k,{...w[k],on:!w[k].on});render(true);
            el.querySelector('[data-av-toggle]').focus({preventScroll:true});return;
          }
          if(!changes.size)return;
          const latest=clone(get());
          if([...changes].some(([k,x])=>!same(x.base,latest[k]))&&!confirm('有些日期在別處更新過。要儲存這裡修改的時段嗎？'))return;
          busy=true;render(true);
          let saved=false;
          try{saved=await commit(withDraft(latest,changes),'每週時段已儲存')!==false;if(saved)changes.clear()}
          catch(_){}
          finally{
            busy=false;
            if(saved&&scope===context())openDay=null;
            render(true);
            if(!saved&&scope===context())el.querySelector('[data-av-save-week]').focus({preventScroll:true});
          }
          return;
        }
      }
      const day=e.target.closest('[data-av-day]');
      if(day&&!busy){
        const k=+day.dataset.avDay;
        if(el.querySelector('[data-preview]')&&!confirm('這天的時間還沒套用，要放棄這次修改嗎？'))return;
        openDay=openDay===k?null:k;render(true);
        if(openDay!==null){
          const editor=el.querySelector('[data-av-row]');
          editor.querySelector('[data-av-from]').focus({preventScroll:true});
          editor.scrollIntoView({block:'nearest'});
        }else el.querySelector('[data-av-day="'+k+'"]').focus({preventScroll:true});
        return;
      }
      const b=e.target.closest('[data-av-apply],[data-av-copy],[data-av-off]'),row=b?.closest('[data-av-row]');
      if(!row||busy)return;
      const k=+row.dataset.avRow,w=clone(get());let msg='';
      if(b.matches('[data-av-apply]')){
        const from=+row.querySelector('[data-av-from]').value,to=+row.querySelector('[data-av-to]').value;
        if(to<=from)return;
        w[k]={on:true,from,to};msg='已套用週'+WD[k];
      }else if(b.matches('[data-av-off]')){
        w[k]={...w[k],on:false};msg='週'+WD[k]+'不排時段';
      }else{
        const dest=row.querySelector('[data-av-dest]').value;
        if(!w[k].on||!dest)return;
        if(overview&&row.dataset.preview&&!confirm('這天還有未套用的修改。要放棄這次修改，複製原本已儲存的時間嗎？'))return;
        const ks=({wd:[0,1,2,3,4],we:[5,6],all:[0,1,2,3,4,5,6]})[dest]??[+dest];
        ks.filter(x=>x!==k).forEach(x=>w[x]={...w[k]});msg='已複製週'+WD[k]+'的時間';
      }
      busy=true;b.disabled=true;
      try{
        if(await commit(w,msg)!==false){
          if(overview&&!b.matches('[data-av-copy]'))openDay=null;
          render(true);
          if(overview)el.querySelector('[data-av-day="'+k+'"]').focus({preventScroll:true});
        }else b.disabled=false;
      }
      catch(_){b.disabled=false}
      finally{busy=false}
    });
    return {render,pendingWrite:()=>autoCommit&&!!automatic().next,collapse(){if(overview){openDay=null;render(true)}},
      previewText(text){
        if(!overview||busy||(autoCommit&&automatic().next))return false;
        const result=parseWeek(text,get(),TZ);
        preview=result.error?null:result;openDay=null;render(true);return result;
      },
      cancelPreview(){preview=null;render(true)},
      async applyPreview(){
        if(!preview||preview.unresolved?.length||busy||(autoCommit&&automatic().next))return false;
        const {rows}=preview;busy=true;
        try{
          if(await commit(rows,'已套用整週時段')===false)return false;
          preview=null;render(true);return true;
        }catch{return false}
        finally{busy=false}
      }
    };
  }
  return {mount,bindRange,clone,parseWeek,zhNum,normalizeSpeech,readClock,startOnlyClock,clockTokens:txt=>[...txt.matchAll(clockText)]};
})();
