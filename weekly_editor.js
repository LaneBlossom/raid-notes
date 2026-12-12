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
    const zone=period||carry;
    if(hour>24||(hour===24&&minute)||![0,30].includes(minute)||!(hour>=0))return null;
    if(period&&hour>12)return null;
    if(!period&&!num&&!zone&&hour>0&&hour<=12)return null;
    if(hour<12&&hour>0&&['下午','晚上','晚間','中午'].includes(zone))hour+=12;
    if(hour===12&&zone==='凌晨')hour=0;
    if(hour===12&&['晚上','晚間'].includes(zone))hour=24;
    if(next&&hour>=24)return null;
    return {minute:(next?1440:0)+hour*60+minute,period:period||carry};
  }
  function parseWeek(text,base,TZ){
    const src=text.normalize('NFKC').replace(/禮拜|星期|周/g,'週').replace(/週\s+/g,'週').trim();
    const tok=[...src.matchAll(/平日|週末|每天|每日|全週|週[一二三四五六日天]/g)];
    if(!tok.length||src.slice(0,tok[0].index).trim())return {error:'請先說要設定哪幾天，例如「平日 21:00 到隔日 01:00」。'};
    const rows=clone(base), changed=new Set();
    for(let i=0;i<tok.length;i++){
      const word=tok[i][0],from=tok[i].index+word.length,end=tok[i+1]?.index??src.length;
      const body=src.slice(from,end).replace(/[，、,。；;：:]\s*$/g,'').replace(/[，、,。；;：:\s]+(?:然後|但|但是|而|另外|跟|和)?\s*$/,'').replace(/^[\s,:]*(?:(?:例外|則|改成|改為|改|會|是|從|都|可以|有空)\s*)*/,'').replace(/\s+/g,'');
      const days=word==='平日'?[0,1,2,3,4]:word==='週末'?[5,6]:word.length===2&&word[0]==='週'?[fullday[word[1]]]:ORDER;
      const off=/^(?:不排(?:這天|團|時段)?|不能(?:打|參團)?|沒空|休息)$/.test(body);
      let f,t;
      if(!off){
        const times=body.replace(/(?:可以(?:打|玩)?|能打|有空)$/,'').split(/到|至|[–—~～-]/);
        if(times.length===2){f=readClock(times[0]);if(f)t=readClock(times[1],f.period)}
        if(!f||!t)return {error:'「'+word+'」的時間看不懂。請說清楚早上或晚上，或直接填 21:00；時間以整點或半點為單位。'};
        if(f.minute===t.minute)return {error:'「'+word+'」的開始和結束不能一樣。'};
        if(t.minute<f.minute&&t.minute<1440)t.minute+=1440;
      }
      for(const k of days){
        if(off){rows[k]={...rows[k],on:false};changed.add(k);continue}
        const axis=m=>{
          const a=TZ.axis(k,m), clock=a.match(/(\d{2}):(\d{2})$/);
          if(!clock)return NaN;
          return +clock[1]*60+(+clock[2])+(a.startsWith('隔日 ')?1440:a.startsWith('前日 ')?-1440:0);
        };
        let start=-1,stop=-1;
        for(let m=0;m<=MAX;m+=STEP){const v=axis(m);if(v===f.minute&&start<0)start=m;if(v===t.minute&&stop<0)stop=m;}
        if(start<0||stop<=start)return {error:'「'+word+'」的時間超出這週表可填的範圍，請調整後再預覽。'};
        rows[k]={on:true,from:start,to:stop};changed.add(k);
      }
    }
    return {rows,changed:[...changed]};
  }
  function mount(el,{get,commit,TZ,overview=false}){
    let prev='',busy=false,openDay=null,preview=null;
    const panelId=el.id+'-day-editor';
    if(overview)el.classList.add('rn-av-overview');
    const opt=(k,v,from,to)=>{let s='';for(let m=from;m<=to;m+=STEP)s+='<'+'option value="'+m+'"'+(m===v?' selected':'')+'>'+esc(TZ.axis(k,m))+'</option>';return s};
    const range=(k,f,t)=>TZ.weekRange(k,f,t);
    function make(k,w){
      const name='週'+WD[k],f=w.from,t=w.to>f?w.to:Math.min(MAX,f+STEP),lo=Math.min(960,f);
      const buttons='<option value="">選日期</option><option value="wd">平日</option><option value="we">週末</option><option value="all">每天</option>'+WD.map((n,i)=>i===k?'':'<option value="'+i+'">週'+n+'</option>').join('');
      const h=['from','to'].map((d,i)=>'<input type="range" data-av-handle="'+d+'" min="'+lo+'" max="'+MAX+'" step="'+STEP+'" value="'+(i?t:f)+'" aria-label="'+name+(i?' 結束時間':' 開始時間')+'">').join('');
      return '<div class="rn-av-day" data-av-row="'+k+'"'+(overview?' id="'+panelId+'"':'')+'><div class="rn-av-title"><div class="rn-av-when"><b>'+(overview?'編輯 ':'')+name+'</b><span data-av-summary>'+esc(w.on?range(k,f,t):'不排時段')+'</span></div><button type="button" data-av-off '+(w.on?'':'disabled')+'>不排這天</button></div>'+
       '<div class="rn-av-range" data-lo="'+lo+'"><div class="rn-av-rail"><span></span></div>'+h+'</div>'+
       '<div class="rn-av-inputs"><label>開始<select data-av-from aria-label="'+name+' 開始">'+opt(k,f,0,MAX-STEP)+'</select></label>'+
       '<label>結束<select data-av-to aria-label="'+name+' 結束">'+opt(k,t,f+STEP,MAX)+'</select></label><button type="button" data-av-apply>套用</button>'+
       '<div class="rn-av-copy"><label>複製到<select data-av-dest aria-label="'+name+' 複製到其他天" '+(w.on?'':'disabled')+'>'+buttons+'</select></label><button type="button" data-av-copy disabled>複製</button></div></div></div>';
    }
    function draw(row,f,t,preview){
      const k=+row.dataset.avRow,rail=row.querySelector('.rn-av-range'),hs=rail.querySelectorAll('input');
      let lo=+rail.dataset.lo;
      if(f<lo){lo=f;rail.dataset.lo=lo;hs.forEach(e=>e.min=lo)}
      rail.style.setProperty('--av-f',(f-lo)/(MAX-lo)*100+'%');
      rail.style.setProperty('--av-t',(t-lo)/(MAX-lo)*100+'%');
      hs[0].value=f;hs[1].value=t;
      hs[0].setAttribute('aria-valuetext',TZ.axis(k,f));hs[1].setAttribute('aria-valuetext',TZ.axis(k,t));
      if(preview){row.dataset.preview='1';row.querySelector('[data-av-summary]').textContent=range(k,f,t)+'（未套用）'}
    }
    function render(force=false){
      const saved=clone(get()),key=JSON.stringify([saved,TZ.zone]);
      if(prev&&key!==prev)preview=null;
      const w=preview?.rows??saved;
      if(!force&&key===prev)return;
      prev=key;
      if(overview){
        const lo=Math.min(960,...ORDER.filter(k=>w[k].on).map(k=>w[k].from));
        const bars=ORDER.map(k=>{
          const {on,from,to}=w[k],pct=m=>Math.max(0,Math.min(100,(m-lo)/(MAX-lo)*100));
          const label=on?range(k,from,to):'不排時段';
          const selected=openDay===k;
          return `<li><button type="button" data-av-day="${k}" aria-expanded="${selected}" aria-controls="${panelId}"${preview?' disabled':''}${preview?.changed.includes(k)?' data-av-changed':''}><b>週${WD[k]}</b><span class="rn-av-mini" aria-hidden="true">${on?`<i style="left:${pct(from)}%;right:${100-pct(to)}%"></i>`:''}</span><span class="rn-av-mini-label">${esc(label)}</span><span class="rn-av-mini-pen" aria-hidden="true"><i class="ic ic-pen"></i></span></button></li>`;
        }).join('');
        el.innerHTML='<ul class="rn-av-mini-week" aria-label="整週可參團時段">'+bars+'</ul>'+(openDay===null?'<div id="'+panelId+'" hidden></div>':make(openDay,w[openDay]));
      }else el.innerHTML=ORDER.map(k=>make(k,w[k])).join('');
      el.querySelectorAll('[data-av-row]').forEach(row=>{const i=+row.dataset.avRow;if(!w[i].on)row.dataset.off='1';draw(row,w[i].from,w[i].to,false)});
    }
    function syncInputs(e){
      const t=e.target,row=t.closest('[data-av-row]');
      if(!row)return;
      const k=+row.dataset.avRow, f=row.querySelector('[data-av-from]'),e2=row.querySelector('[data-av-to]');
      let a=+f.value,b=+e2.value;
      if(t.dataset.avHandle==='from'){a=Math.min(+t.value,b-STEP);f.value=a}
      if(t.dataset.avHandle==='to')b=Math.max(+t.value,a+STEP);
      b=Math.max(b,a+STEP);
      e2.innerHTML=opt(k,b,a+STEP,MAX);
      draw(row,a,b,true);
    }
    el.addEventListener('input',e=>{if(e.target.matches('[data-av-handle]'))syncInputs(e)});
    el.addEventListener('change',e=>{
      if(e.target.matches('[data-av-from],[data-av-to]'))syncInputs(e);
      if(e.target.matches('[data-av-dest]'))e.target.closest('.rn-av-copy').querySelector('button').disabled=!e.target.value;
    });
    el.addEventListener('click',async e=>{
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
    return {render,collapse(){if(overview){openDay=null;render(true)}},
      previewText(text){
        if(!overview||busy)return false;
        const result=parseWeek(text,get(),TZ);
        preview=result.error?null:result;openDay=null;render(true);return result;
      },
      cancelPreview(){preview=null;render(true)},
      async applyPreview(){
        if(!preview||busy)return false;
        const {rows}=preview;busy=true;
        try{
          if(await commit(rows,'已套用整週時段')===false)return false;
          preview=null;render(true);return true;
        }catch{return false}
        finally{busy=false}
      }
    };
  }
  return {mount,clone,parseWeek,zhNum};
})();
