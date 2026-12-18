(()=>{
  const bar=document.querySelector('.bar[aria-label="顯示項目"]');
  if(!bar)return;
  const toggle=el('button','tg','機制標籤');toggle.type='button';toggle.id='rn-mech-toggle';
  toggle.prepend(el('span','knob'));bar.append(toggle);
  const k='rn-tags:'+location.pathname.split('/').pop();
  let shown=true;try{shown=localStorage.getItem(k)!=='0'}catch(e){}
  const draw=()=>{toggle.setAttribute('aria-pressed',String(shown));document.body.classList.toggle('rn-hide-mech-tags',!shown)};
  draw();
  toggle.onclick=()=>{shown=!shown;try{localStorage.setItem(k,shown?'1':'0')}catch(e){}draw()};
  const tour=document.querySelector('.rn-tour'),timeline=document.getElementById('tl');
  if(!tour||!timeline)return;
  // 8 步導覽已拿掉（12/18）：只留「看完成的範例」，直接捲到排好的時間軸。
  const sample=el('header','rn-tour-example');sample.id='rn-tour-example';
  sample.append(el('h2',null,'已排好的 M8S 範例'),el('p',null,'每招下方能看到誰要放什麼減傷，還可以加站位和自己的筆記。'));
  timeline.before(sample);
  function revealExample(){
    const filters=document.querySelector('.controls');
    const header=document.querySelector('.gn');
    // 只扣掉真的會黏在上方的列；手機上篩選列不黏，扣掉它反而捲不到範例
    const stuck=x=>x&&/sticky|fixed/.test(getComputedStyle(x).position)?x.getBoundingClientRect().height:0;
    sample.style.setProperty('--rn-tour-clear',Math.ceil(stuck(filters)+stuck(header)+12)+'px');
    sample.scrollIntoView({block:'start',behavior:'smooth'});
    sample.tabIndex=-1;sample.focus({preventScroll:true});
  }
  tour.querySelector('a[href="#rn-tour-example"]')?.addEventListener('click',e=>{e.preventDefault();revealExample()});

})();
