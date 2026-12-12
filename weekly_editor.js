/* Shared weekly editor for account defaults and individual group overrides. */
window.RNAvailability=(()=>{
  const WD=['一','二','三','四','五','六','日'],ORDER=[1,2,3,4,5,6,0],STEP=30,MAX=1680;
  const empty=()=>({on:false,from:1200,to:1440});
  const clone=w=>Object.fromEntries(WD.map((_,i)=>[i,{...empty(),...w?.[i]}]));
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function mount(el,{get,commit,TZ}){
    let prev='',busy=false;
    const opt=(k,v,from,to)=>{let s='';for(let m=from;m<=to;m+=STEP)s+='<'+'option value="'+m+'"'+(m===v?' selected':'')+'>'+esc(TZ.axis(k,m))+'</option>';return s};
    const range=(k,f,t)=>TZ.weekRange(k,f,t);
    function make(k,w){
      const name='週'+WD[k],f=w.from,t=w.to>f?w.to:Math.min(MAX,f+STEP),lo=Math.min(960,f);
      const buttons='<option value="">選日期</option><option value="wd">平日</option><option value="we">週末</option><option value="all">每天</option>'+WD.map((n,i)=>i===k?'':'<option value="'+i+'">週'+n+'</option>').join('');
      const h=['from','to'].map((d,i)=>'<input type="range" data-av-handle="'+d+'" min="'+lo+'" max="'+MAX+'" step="'+STEP+'" value="'+(i?t:f)+'" aria-label="'+name+(i?' 結束時間':' 開始時間')+'">').join('');
      return '<div class="rn-av-day" data-av-row="'+k+'"><div class="rn-av-title"><div class="rn-av-when"><b>'+name+'</b><span data-av-summary>'+esc(w.on?range(k,f,t):'不排時段')+'</span></div><button type="button" data-av-off '+(w.on?'':'disabled')+'>不排這天</button></div>'+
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
      const w=clone(get()),key=JSON.stringify([w,TZ.zone]);
      if(!force&&key===prev)return;
      prev=key;el.innerHTML=ORDER.map(k=>make(k,w[k])).join('');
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
        const ks=({wd:[0,1,2,3,4],we:[5,6],all:[0,1,2,3,4,5,6]})[dest]??[+dest];
        ks.filter(x=>x!==k).forEach(x=>w[x]={...w[k]});msg='已複製週'+WD[k]+'的時間';
      }
      busy=true;b.disabled=true;
      try{if(await commit(w,msg)!==false)render(true);else b.disabled=false}
      catch(_){b.disabled=false}
      finally{busy=false}
    });
    return {render};
  }
  return {mount,clone};
})();
