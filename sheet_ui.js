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
  const start=document.getElementById('rn-tour-start');
  // The sample star is deliberately local to this page; no account or storage access.
  const star=document.getElementById('rn-tour-save-demo'),starNote=document.getElementById('rn-tour-save-demo-note');
  if(star&&starNote)star.addEventListener('click',()=>{
    const saved=star.getAttribute('aria-pressed')!=='true';
    star.setAttribute('aria-pressed',String(saved));
    star.textContent=saved?'★ 已存到我的筆記（示範）':'☆ 存到我的筆記';
    starNote.textContent=saved?'正式筆記會出現在「我的筆記」。這裡不會存到你的帳號。':'這是示範，按了不會存到你的帳號。';
  });
  const sample=el('header','rn-tour-example');sample.id='rn-tour-example';
  sample.append(el('h2',null,'已排好的 M8S 範例'),el('p',null,'這就是完成的筆記：每招下方能看到誰要放什麼減傷，還可以加站位和自己的筆記。'));
  timeline.before(sample);
  const steps=[
    {title:'換成自己的職責',sel:'#role-sel',event:'change',how:'點這個選單，從「全隊」換成 ST 或其他站位。',done:'下方會突顯你選的位置；選回「全隊」就能看所有人的分工。'},
    {title:'只看現在打的階段',sel:'#s-1,#s-2,#s-all',how:'試按「前半・門神」或「後半・本體」。',done:'下面只會留下選到的那段；按「全部」就能放回兩段。'},
    {title:'選適合你的版面',sel:'#v-compact,#v-fit,#v-full',how:'試按「精簡」或「一頁塞滿」。',done:'精簡讓時間軸變短；一頁塞滿會再縮到你目前的畫面大小。想看細節就切回詳細。'},
    {title:'開關機制標籤',sel:'#rn-mech-toggle',how:'按一下「機制標籤」，比較顯示和隱藏的差別。',done:'這只會隱藏顯示，不會刪掉你寫的標籤。'},
    {title:'貼整段文字排減傷',sel:'#rn-mit-text',how:'點「貼文字排減傷」。可貼時間、招式和站位技能，先預覽再套用。',done:'關閉貼文字視窗後可繼續。只有你確定套用，才會新增到這份示範。'},
    {title:'逐招手動編輯',sel:'#edit-btn',how:'點「編輯減傷」，下面每招就會出現可編輯的按鈕。',done:'已開啟編輯時，可以試著在下面加一筆。'},
    {title:'對一招新增減傷',sel:'#tl .chipadd',first:true,edit:true,how:'按這招旁的「＋ 減傷」，選一個站位和技能試試看。',done:'這裡按「新增」只會改示範筆記，正式的小抄不會受影響。'},
    {title:'把排好的時間軸分享給隊友',sel:'#rn-tour-share',how:'展開「了解分享與收藏」，看分享按鈕在哪裡，也可以試點收藏星星。',done:'對方點開直接看 Raid Notes 的時間軸（唯讀）；想留著再點星星另存，自己的軸不會被覆蓋。這個導覽不會發出正式連結。'},
    {title:'存成圖片',sel:'#exp-btn',how:'點小抄上方的圖片圖示。它會把現在的職責、前後半和版面輸出成圖片。',done:'之後要快速對照減傷，開圖片也能看，不用重新打開小抄。'}
  ];
  const box=el('aside','rn-walk');box.hidden=true;box.setAttribute('aria-label','操作導覽');
  const count=el('small','rn-walk-count'),title=el('h2',null),copy=el('p',null);copy.id='rn-walk-copy';copy.setAttribute('role','status');
  const tools=el('div','rn-walk-tools');
  function button(t,fn){const b=el('button',null,t);b.type='button';b.addEventListener('click',fn);return b}
  const prev=button('上一步',()=>show(at-1)),next=button('下一步',()=>at===steps.length-1?finish(true):show(at+1)),close=button('退出導覽',()=>finish(false));
  function revealExample(){
    const filters=document.querySelector('.controls');
    const header=document.querySelector('.gn');
    sample.style.setProperty('--rn-tour-clear',Math.ceil((filters?.getBoundingClientRect().height||0)+(header?.getBoundingClientRect().height||0)+12)+'px');
    sample.scrollIntoView({block:'start',behavior:'smooth'});
  }
  const see=button('看下方範例',revealExample);
  tour.querySelector('a[href="#rn-tour-example"]')?.addEventListener('click',e=>{e.preventDefault();revealExample()});
  tools.append(prev,next,see,close);box.append(count,title,copy,tools);document.body.append(box);
  let at=-1,targets=[],desc=new Map(),frame=0;
  const readyEdit=()=>document.getElementById('edit-btn')?.getAttribute('aria-pressed')==='true';
  const visible=x=>x&&!x.hidden&&x.getClientRects().length>0;
  const sheetModal=()=>!!document.querySelector('dialog[open]')||[...document.querySelectorAll('#ed-modal:not([hidden]),#add-pop:not([hidden])')].some(visible);
  function clear(){
    for(const x of targets){x.classList.remove('rn-walk-target');const p=desc.get(x);if(p===null)x.removeAttribute('aria-describedby');else x.setAttribute('aria-describedby',p)}
    targets=[];desc.clear();
  }
  function pos(){
    if(at<0)return;
    if(sheetModal()){cancelAnimationFrame(frame);box.hidden=true;return}
    box.hidden=false;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>{
      if(at<0||sheetModal())return;
      const vv=visualViewport,head=document.querySelector('.gn');
      const width=vv?.width||innerWidth,height=vv?.height||innerHeight,left=vv?.offsetLeft||0,top=vv?.offsetTop||0;
      const edge=Math.max(top+8,(head?.getBoundingClientRect().bottom||0)+8),foot=top+height-8;
      const visibleTargets=targets.map(x=>x.getBoundingClientRect()).filter(r=>r.bottom>edge&&r.top<foot);
      const r=visibleTargets[0],b=box.getBoundingClientRect();
      const min=left+8,max=Math.max(min,left+width-b.width-8);
      box.style.left=Math.min(max,Math.max(min,r?r.left:left+width-b.width-8))+'px';
      const fullTop=visibleTargets.length?Math.min(...visibleTargets.map(r=>r.top)):edge;
      const fullBottom=visibleTargets.length?Math.max(...visibleTargets.map(r=>r.bottom)):edge;
      const below=fullBottom+10,above=fullTop-b.height-10;
      const preferEnd=!!r&&below+b.height>foot&&above<edge&&r.top>top+height*.63;
      box.style.top=(below+b.height<=foot?below:above>=edge?above:preferEnd?edge:Math.max(edge,foot-b.height))+'px';
      box.dataset.anchor=r?'target':'offscreen';
    });
  }
  function show(i){
    if(!steps[i])return;
    clear();at=i;const s=steps[i];
    targets=[...document.querySelectorAll(s.edit&&!readyEdit()?'#edit-btn':s.sel)].filter(visible);
    if(s.first)targets=targets.slice(0,1);
    for(const x of targets){desc.set(x,x.getAttribute('aria-describedby'));x.setAttribute('aria-describedby',((desc.get(x)||'')+' rn-walk-copy').trim());x.classList.add('rn-walk-target')}
    count.textContent=(i+1)+' / '+steps.length;title.textContent=s.title;
    copy.textContent=s.edit&&!readyEdit()?'先點「編輯減傷」，再試這一步。':s.how;
    prev.disabled=i===0;next.textContent=i===steps.length-1?'完成導覽':'下一步';box.hidden=false;
    if(targets.length)targets[0].scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    pos();
  }
  function finish(showExample){
    clear();at=-1;box.hidden=true;
    if(showExample)revealExample();
    else start.focus({preventScroll:true});
    start.textContent='再看一次導覽';
  }
  start.addEventListener('click',()=>show(0));
  for(const evt of ['click','change'])document.addEventListener(evt,e=>{
    if(at<0)return;
    const s=steps[at],target=targets.find(x=>x===e.target||x.contains(e.target));
    if(!target||evt!==(s.event||'click'))return;
    setTimeout(()=>{
      if(at<0||steps[at]!==s)return;
      if(s.edit&&target.id==='edit-btn'&&readyEdit()){show(at);return}
      copy.textContent=s.done;pos();
    });
  },true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&at>=0&&!sheetModal()&&!box.hidden){finish(false);e.preventDefault()}});
  addEventListener('scroll',pos,{passive:true});
  addEventListener('resize',pos);
  visualViewport?.addEventListener('resize',pos);
  document.querySelectorAll('dialog,#ed-modal,#add-pop').forEach(x=>new MutationObserver(pos).observe(x,{attributes:true,attributeFilter:['open','hidden']}));
})();
