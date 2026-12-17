(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const page = location.pathname.split('/').pop();
  if(params.get('tour') !== '1' || !['sched.html','pool.html','bis-check.html'].includes(page)) return;
  const bis = page === 'bis-check.html';
  if(!bis && !params.has('demo')) return;

  // Coordinates are visual-viewport CSS pixels. Prefer non-overlapping placements.
  function placeCoach(view, mark, card, gap=10){
    const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,Math.max(lo,hi)));
    const w=card.width,h=card.height;
    const centerX=mark?mark.left+(mark.right-mark.left-w)/2:view.right-w;
    const centerY=mark?mark.top+(mark.bottom-mark.top-h)/2:view.bottom-h;
    const x=clamp(centerX,view.left,view.right-w),y=clamp(centerY,view.top,view.bottom-h);
    if(mark&&mark.bottom>view.top&&mark.top<view.bottom&&mark.right>view.left&&mark.left<view.right){
      if(view.right-mark.right>=w+gap)return {x:mark.right+gap,y,side:'right'};
      if(mark.left-view.left>=w+gap)return {x:mark.left-w-gap,y,side:'left'};
      if(view.bottom-mark.bottom>=h+gap)return {x,y:mark.bottom+gap,side:'below'};
      if(mark.top-view.top>=h+gap)return {x,y:mark.top-h-gap,side:'above'};
      return {x,y:mark.top-view.top>view.bottom-mark.bottom?view.top:view.bottom-h,side:'reserve'};
    }
    return {x:view.right-w,y:view.bottom-h,side:'dock'};
  }

  function start(){
    const q = (selector) => document.querySelector(selector);
    const visible = (el) => !!el?.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
    const fixed = page === 'sched.html';
    const name = bis ? 'BiS 健檢' : fixed ? '固定團' : '揪團';
    // A selector may have several matches: a disabled day or a hidden old view must not win.
    const find=selectors=>selectors.flatMap(x=>[...document.querySelectorAll(x)]).find(el=>visible(el)&&!el.matches(':disabled'));
    // prepare only exposes a section. It may never call an action that edits, books or sends.
    const steps = fixed ? [
      {title:'先填固定團每週的時間',desc:'點「每週可玩時間」。可沿用個人設定，也可只改這個固定團。這是試用團，不會改到正式團隊。',mark:['#tplCard > summary']},
      {title:'週顯示找全團的交集',desc:'「8/8 全員」表示大家都能到，缺人也會列出缺誰。用箭頭可以看其他週。',mark:['#weekView [data-wk="1"]','[data-view="week"]'],prepare:['[data-view="week"]','#weekView']},
      {title:'從建議時段確認團練',desc:'點「調整並確認」預覽人員與開始、結束時間。可以關掉預覽，不會因此排定。',mark:['#sug [data-conf]'],fallback:['#weekView [data-wk="1"]'],fallbackDesc:'這一週沒有可確認的建議場次。試著切到下一週，有符合的時段才會顯示「調整並確認」。',prepare:['[data-view="week"]','#weekView']},
      {title:'臨時有事，只改那一天',desc:'點月曆裡的一天，就能請假、改時間，或恢復平常時段；不用重填每週設定。',mark:['#mo button.today[data-day]','#mo button[data-day]','[data-view="month"]'],prepare:['[data-view="month"]','#monthView']}
    ] : !bis ? [
      {title:'先填這個揪團群的空檔',desc:'點「點這裡編輯時間」，再到揪團設定選想打的副本。這裡是示範，不會通知真人。',mark:['#tplOpen']},
      {title:'選一場大家時間對得上的活動',desc:'點建議場次的「我要開這場」，可再調整時間與人選。場次只有 7 人時，會列在「差一點」。',mark:['#sugg [data-open]','#short [data-open]'],fallback:['#myGroupOpen'],fallbackDesc:'現在沒有可開的建議時段。可到「揪團設定」確認這群組要打哪些副本。'},
      {title:'查你有哪些場已安排',desc:'點「我的揪團群組」回總覽，下方「我的出團」會列出你已安排的跨群場次，不只這一團。',mark:['#backG'],fallback:['#outActive button','#outRecent summary','#glGrid button'],fallbackDesc:'你已回到揪團總覽。「我的出團」列出各群安排；有場次時可點進去看細節。'}
    ] : [
      {title:'用截圖帶入你正在穿的裝',desc:'點「選擇裝備截圖」；若已有裝備，先點「重新匯入」。完整遊戲截圖不用先裁；不確定時會請你核對候選。',mark:['#openGearPhoto','#wornImportToggle','#flowGear'],prepare:['#bisFlowNav [data-bis-stage="gear"]','.gear-tools']},
      {title:'比較開荒裝和畢業裝',desc:'點「開荒配裝」看範本，再試穿比較。不會覆蓋自己的配裝；「畢業路線」可查裝備來源。',mark:['[data-cruiser-view="prog"]'],fallback:['#profilePreset'],fallbackDesc:'目前這個副本沒有開荒配裝分頁。可先選一套參考配裝來比較。',prepare:['#bisFlowNav [data-bis-stage="setup"]','.flow-setup']},
      {title:'先看 GCD，再決定怎麼換裝',desc:'在「整套差異」比較 GCD，點一件裝備看推薦與替代品。',mark:['#gcdTarget'],fallback:['#openGearPhoto','#wornImportToggle','#flowGear'],fallbackDesc:'還沒有自己的裝備可比。先匯入裝備或試穿一套，再回到「整套差異」看 GCD。',prepare:['#bisFlowNav [data-bis-stage="gear"]','.gear-tools']}
    ];

    const card=document.createElement('aside');
    card.className='rn-direct-guide rn-direct-coach';
    card.setAttribute('aria-labelledby','rnGuideTitle');
    card.innerHTML='<div class="rn-guide-head"><p class="rn-guide-label" id="rnGuideCount"></p><button type="button" data-rn-guide="exit">結束導覽</button></div><h2 id="rnGuideTitle" tabindex="-1"></h2><p class="rn-guide-desc" id="rnGuideInstruction"></p><div class="rn-guide-controls"><button type="button" data-rn-guide="prev">上一步</button><button type="button" data-rn-guide="next">下一步</button></div>';
    const host=q('main')||q('#pl')||q('#app')||document.body;
    const ui=selector=>card.querySelector(selector);
    const control=key=>ui('[data-rn-guide="'+key+'"]');
    let index=0,highlight=null,active=true,mo,queued=false,frame=0,described=null;
    document.body.append(card);
    function viewport(){
      const vv=window.visualViewport,left=vv?.offsetLeft||0,top=vv?.offsetTop||0;
      const header=q('.gn, .bar');
      const edge=Math.max(top+8,header?.getBoundingClientRect().bottom+8||0);
      return {left:left+8,top:edge,right:left+(vv?.width||innerWidth)-8,bottom:top+(vv?.height||innerHeight)-8};
    }
    function position(reveal=false){
      if(!active)return;
      if(q('dialog[open]')||(!bis&&!fixed&&find(['#tplDlg','#sugg [data-ed-ok]','#short [data-ed-ok]']))){card.hidden=true;return;}
      card.hidden=false;
      const view=viewport(),target=visible(highlight)?highlight:null;
      if(target&&reveal)target.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      let rect=target?.getBoundingClientRect();
      const box=card.getBoundingClientRect();
      // A broad fallback panel represents its heading, not its entire scrollable body.
      const key=()=>rect&&rect.height>72?{left:rect.left,right:rect.right,top:rect.top,bottom:rect.top+56}:rect;
      let pos=placeCoach(view,key(),box);
      if(target&&reveal&&pos.side==='reserve'&&view.bottom-view.top>box.height+(key().bottom-key().top)+24){
        // Centering is not enough for a short phone viewport. Reserve real vertical space.
        window.scrollBy({top:key().top-view.top-6,behavior:'instant'});
        rect=target.getBoundingClientRect();pos=placeCoach(view,key(),box);
        if(pos.side==='reserve'){
          window.scrollBy({top:key().bottom-view.bottom+6,behavior:'instant'});
          rect=target.getBoundingClientRect();pos=placeCoach(view,key(),box);
        }
      }
      card.style.left=pos.x+'px';card.style.top=pos.y+'px';card.dataset.anchor=pos.side;
    }
    function queuePosition(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;position();});}
    function markTarget(marker){
      if(marker===highlight)return;
      highlight?.classList.remove('rn-guide-mark');
      if(highlight){if(described===null)highlight.removeAttribute('aria-describedby');else highlight.setAttribute('aria-describedby',described);}
      highlight=marker;highlight?.classList.add('rn-guide-mark');
      if(highlight){described=highlight.getAttribute('aria-describedby');highlight.setAttribute('aria-describedby',((described||'')+' rnGuideInstruction').trim());}
    }
    function render(announce){
      if(!active)return;
      const step=steps[index],preferred=find(step.mark),marker=preferred||find(step.fallback||[]);
      const copy=(!preferred&&step.fallbackDesc)||step.desc;
      const changed=marker!==highlight;
      markTarget(marker);
      const desc=ui('.rn-guide-desc');if(desc.textContent!==copy)desc.textContent=copy;
      if(!announce){if(changed&&marker&&card.contains(document.activeElement))position(true);else queuePosition();return;}
      ui('#rnGuideCount').textContent=name+'導覽　'+(index+1)+'／'+steps.length;
      ui('#rnGuideTitle').textContent=step.title;
      control('prev').hidden=index===0;
      control('next').textContent=index===steps.length-1?'完成導覽':'下一步';
      control('exit').hidden=index===steps.length-1;
    }
    function go(i,moveFocus){
      if(i<0||i>=steps.length)return;
      index=i;
      const s=steps[i];
      if(!bis&&!fixed&&i<2&&visible(q('#myOutingsTitle')))find(['#glGrid [data-open-g="g1"]','#glGrid [data-open-g]'])?.click();
      if(s.prepare&&!visible(q(s.prepare[1])))find([s.prepare[0]])?.click();
      render(true);position(true);
      if(moveFocus&&!card.hidden)ui('#rnGuideTitle').focus({preventScroll:true});
    }
    function stop(){
      active=false;
      mo?.disconnect();
      const marked=highlight;
      markTarget(null);cancelAnimationFrame(frame);
      window.removeEventListener('scroll',queuePosition,true);
        window.removeEventListener('resize',queuePosition);
        window.visualViewport?.removeEventListener('resize',queuePosition);
        window.visualViewport?.removeEventListener('scroll',queuePosition);
      card.remove();
      // Keep the active demo and the chosen team/group; remove just the tour flag.
      const url=new URL(location.href);
      url.searchParams.delete('tour');
      history.replaceState(history.state,'',url);
      const destination=visible(marked)?marked:host;
      if(destination.tabIndex<0 && !destination.hasAttribute('tabindex')) destination.setAttribute('tabindex','-1');
      destination.focus({preventScroll:true});
    }
    ui('#rnGuideTitle').addEventListener('keydown',event=>{
      if(event.key==='Tab'&&event.shiftKey&&visible(highlight)){
        event.preventDefault();highlight.focus({preventScroll:true});
      }
    });
    card.addEventListener('click',(event)=>{
      const button=event.target.closest('[data-rn-guide]');
      if(!button) return;
      switch(button.dataset.rnGuide){
        case 'prev': go(index-1,true); break;
        case 'next': if(index+1<steps.length) go(index+1,true); else stop(); break;
        case 'exit': stop(); break;
      }
    });
    window.addEventListener('scroll',queuePosition,{passive:true,capture:true});
    window.addEventListener('resize',queuePosition,{passive:true});
    window.visualViewport?.addEventListener('resize',queuePosition,{passive:true});
    window.visualViewport?.addEventListener('scroll',queuePosition,{passive:true});
    go(0, true);
    mo=new MutationObserver((records)=>{
      if(queued || records.every(r=>card.contains(r.target))) return;
      queued=true; requestAnimationFrame(()=>{queued=false;render(false);});
    });
    mo.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','data-stage']});
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
