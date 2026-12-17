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
  const sample=el('header','rn-tour-example');sample.id='rn-tour-example';
  sample.append(el('h2',null,'已排好的 M8S 範例'),el('p',null,'這就是完成的筆記：每招下方能看到誰要放什麼減傷，還可以加站位和自己的筆記。'));
  timeline.before(sample);
  const steps=[
    {title:'先看自己的職責',sel:'#role-sel',event:'change',how:'選 ST 或其他站位，下方會突顯你的減傷。',done:'選回「全隊」就能看所有人的分工。'},
    {title:'切到現在打的階段',sel:'#s-1',how:'按「前半・門神」，先收起目前用不到的後半。',done:'按「全部」可以放回兩段。'},
    {title:'一次排好多招減傷',sel:'#rn-mit-text',how:'貼上時間、招式和技能，先預覽，再套用到時間軸。',done:'關掉視窗後可以繼續。只有確認套用才會改到示範。'},
    {title:'開啟逐招編輯',sel:'#edit-btn',how:'按「編輯減傷」，才能在每一招旁新增內容。',done:'每一招下方會多出減傷和筆記等操作。'},
    {title:'替一招加上減傷',sel:'#tl .chipadd:not(.noteadd):not(.posadd)',edit:true,how:'按「＋ 減傷」，選站位和技能。',done:'選好並新增後，這招會顯示負責的站位與技能。'},
    {title:'補一則自己的提醒',sel:'#tl .noteadd,#tl .mynote.ed',edit:true,how:'點「筆記」加個提醒。私人筆記文字不會放進分享連結。',done:'已加的提醒會顯示在同一招下方。'},
    {title:'把整份時間軸分享給隊友',sel:'#rn-share-link',how:'點「分享連結」，可改標題、預覽內容和附圖。',done:'隊友點開就能看；按星星會另存一份。這裡不會真的發布。'},
    {title:'備份和分享是兩回事',sel:'#ed-import',edit:true,how:'要帶回自己的舊檔，才按「從備份復原」。分享給人只需要連結。',done:'復原前會先核對內容；不必為了看隊友的筆記在這裡匯入。'}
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
  tour.querySelector('a[href="#rn-tour-example"]')?.addEventListener('click',e=>{e.preventDefault();revealExample()});
  tools.append(prev,next,close);box.append(count,title,copy,tools);document.body.append(box);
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
      const vv=window.visualViewport,head=document.querySelector('.gn');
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
    targets=targets.slice(0,1);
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
  window.visualViewport?.addEventListener('resize',pos);
  document.querySelectorAll('dialog,#ed-modal,#add-pop').forEach(x=>new MutationObserver(pos).observe(x,{attributes:true,attributeFilter:['open','hidden']}));
  document.addEventListener('close',pos,true);
  new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(n=>n.nodeName==='DIALOG')))pos()}).observe(document.body,{childList:true});
  window.addEventListener('rn-share-dialog',pos);

})();
