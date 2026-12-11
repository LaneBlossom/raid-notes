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
  const tour=document.querySelector('.rn-tour');if(!tour)return;
  const status=tour.querySelector('[role=status]');
  const tips={
    team:'全隊視角看分工；改成 ST、H1 等站位，就能看自己的減傷。',
    solo:'現在是 ST 視角。上方也可以選其他位置。',
    front:'只看門神。Boss 進本體後可以切到「後半」。',
    back:'只看本體。「全部」會把兩段放回來。',
    compact:'精簡會縮短顯示，適合第二螢幕快速看。',
    fit:'一頁塞滿會依目前畫面大小縮放，手機上可改回精簡。',
    tags:'機制標籤可以隨時開關，不會刪掉你寫的標籤。',
    edit:'在任一招下按「＋ 減傷」。也能貼文字先預覽，再確定套用。這裡只改示範。',
    share:'編輯時可匯出或匯入分享碼，也可下載檔案。圖片筆記要用檔案才會一起帶走。團隊即時共編目前未開放。',
    export:'匯出的分享碼可以貼給隊友；需要連筆記圖片一起帶走時，選下載檔案。',
    image:'右上圖片按鈕會把目前的視角和範圍存成圖片，不方便開網站時也能看。'
  };
  const targets={team:'button[data-role="team"]',solo:'button[data-role="st"]',front:'#s-1',back:'#s-2',compact:'#v-compact',fit:'#v-fit',tags:'#rn-mech-toggle',image:'#exp-btn'};
  tour.querySelectorAll('[data-tour]').forEach(b=>b.onclick=()=>{
    const key=b.dataset.tour;
    tour.querySelectorAll('[data-tour]').forEach(x=>x.removeAttribute('aria-current'));b.setAttribute('aria-current','step');
    status.textContent=tips[key];
    if(key==='team'||key==='solo'){
      const roleSelect=document.getElementById('role-sel');
      if(roleSelect){roleSelect.value=key==='team'?'team':'st';roleSelect.dispatchEvent(new Event('change',{bubbles:true}));}
      else document.querySelector(targets[key])?.click();
    }else if(key==='edit'||key==='share'||key==='export'){
      const edit=document.getElementById('edit-btn');if(edit&&edit.getAttribute('aria-pressed')!=='true')edit.click();
      if(key==='share')document.getElementById('ed-import')?.click();
      if(key==='export')document.getElementById('ed-export')?.click();
    }else if(key!=='image')document.querySelector(targets[key])?.click();
    else document.querySelector(targets[key])?.focus({preventScroll:true});
  });
})();
