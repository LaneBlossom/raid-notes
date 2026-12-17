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
    // Selectors point at elements in the destination pages, not at a guide hub.
    const steps = fixed ? [
      {title:'先填你每週能打的時間', desc:'打開「每週可玩時間」：用平常有空的時段，或只替這個固定團另設一套。試用資料不會改到正式團隊。', anchor:'#tplCard', mark:'#tplCard > summary', action:['展開時間設定','#tplCard > summary'], ready:()=>q('#tplCard')?.open},
      {title:'找出大家都能到的時段', desc:'週顯示會算出這週重疊的時段。「8/8 全員」表示全員到齊；有缺人時可以看到缺誰，或有沒有支援。', anchor:'#weekView > .card', mark:'#sug', prepare:['[data-view="week"]','#weekView']},
      {title:'把建議時段排成團練', desc:'團長點「調整並確認」會先看到出席名單，可以再改開始和結束時間。關閉確認窗即可返回；也可在試用團練習排程。確認後，時段才會列在「已確定的團練」。', anchor:'#weekView > .card', mark:['[data-conf]','#sug .cfl','#sug'], action:['查看排程確認畫面','[data-conf]'], prepare:['[data-view="week"]','#weekView']},
      {title:'臨時有事，只改那一天', desc:'到「月顯示」點日期，可請假、改當天的時間，或恢復平常時段，不用重填每週設定。', anchor:'#monthView > .card', mark:['#mo','[data-view="month"]'], prepare:['[data-view="month"]','#monthView']}
    ] : page === 'pool.html' ? [
      {title:'先告訴揪團你什麼時候有空', desc:'點「我在這群組的時間」編輯可參團時段，再到「副本與通知」選想打的本。這是試用群，不會通知真人。', anchor:()=>q('#tplOpen')?.closest('.card'), mark:'#tplOpen', action:['查看我的時間設定','#tplOpen']},
      {title:'找得到人，也找得到共同時段', desc:'「建議場次」會找至少 30 分鐘的共同空檔；「差一點」則列出只差一人的場次。兩區都看得到目前湊到的成員和職位。', anchor:()=>q('#sugg')?.previousElementSibling, mark:['#sugg','#short'], action:['跳到只差一人的場次', '#short', 'jump']},
      {title:'回到「我的出團」查已排場次', desc:'群組中的「已開的場」只顯示本群；要一次看自己跨群的場次，回「我的揪團群組」看「我的出團」。', anchor:()=>visible(q('#myOutingsTitle'))?q('#myOutingsTitle').closest('section'):q('#lockedWrap'), mark:['#myOutingsTitle','#lockedWrap'], action:['查看我的出團','#backG'], ready:()=>visible(q('#myOutingsTitle'))}
    ] : [
      {title:'用截圖帶入你正在穿的裝', desc:'點「選擇裝備截圖」；若已有裝備，先點「重新匯入」。完整遊戲截圖不用先裁；辨識不確定時，會請你核對候選。', anchor:'.gear-tools', mark:['#openGearPhoto','#wornImportToggle','#flowGear'], prepare:['#bisFlowNav [data-bis-stage="gear"]','.gear-tools']},
      {title:'比較開荒裝和畢業裝', desc:'點「開荒配裝」看範本，再試穿比較。試穿不會覆蓋自己的配裝；「畢業路線」可查裝備來源。', anchor:'.flow-setup', mark:['[data-cruiser-view="prog"]','#profilePreset'], prepare:['#bisFlowNav [data-bis-stage="setup"]','.flow-setup']},
      {title:'先看 GCD，再決定怎麼換裝', desc:'在「整套差異」比較 GCD，點一件裝備看推薦與替代品。若還沒輸入裝備，先匯入或試穿才能比較。', anchor:()=>visible(q('#equipTotals'))?q('#equipTotals'):q('#compareEmpty'), mark:['#gcdTarget','#compareEmpty','#equipTotals'], prepare:['#bisFlowNav [data-bis-stage="gear"]','.gear-tools']}
    ];

    const card = document.createElement('aside');
    card.className = 'rn-direct-guide'+(bis?' rn-direct-coach':'');
    card.setAttribute('aria-labelledby','rnGuideTitle');
    card.innerHTML = '<div class="rn-guide-head"><p class="rn-guide-label" id="rnGuideCount"></p><button type="button" data-rn-guide="exit">關閉導覽</button></div><h2 id="rnGuideTitle" tabindex="-1"></h2><p class="rn-guide-desc"></p><div class="rn-guide-controls"><button type="button" data-rn-guide="prev">上一步</button><button type="button" data-rn-guide="action" hidden></button><button type="button" data-rn-guide="next"></button><a class="rn-guide-video" href="rn-bis-demo.mp4" target="_blank" rel="noopener" hidden>看操作影片（另開分頁）</a></div>';
    const host = q('main') || q('#pl') || q('#app') || document.body;
    const ui = (selector) => card.querySelector(selector);
    const control = (key) => ui('[data-rn-guide="'+key+'"]');
    let index = 0, highlight = null, lastAnchor = null, active = true, mo, queued = false, frame=0, described=null;
    if(bis){card.querySelector('.rn-guide-desc').id='rnGuideInstruction';card.querySelector('[data-rn-guide=exit]').textContent='結束導覽';document.body.append(card);}
    function find(spec){
      return typeof spec === 'function' ? spec() : q(spec);
    }
    function viewport(){
      const vv=window.visualViewport,left=vv?.offsetLeft||0,top=vv?.offsetTop||0;
      const header=q('.gn, .bar');
      const edge=Math.max(top+8,header?.getBoundingClientRect().bottom+8||0);
      return {left:left+8,top:edge,right:left+(vv?.width||innerWidth)-8,bottom:top+(vv?.height||innerHeight)-8};
    }
    function position(reveal=false){
      if(!bis||!active)return;
      if(document.querySelector('dialog[open]')){card.hidden=true;return;}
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
    function queuePosition(){if(!bis||frame)return;frame=requestAnimationFrame(()=>{frame=0;position();});}
    function markTarget(marker){
      if(marker===highlight)return;
      highlight?.classList.remove('rn-guide-mark');
      if(bis&&highlight){if(described===null)highlight.removeAttribute('aria-describedby');else highlight.setAttribute('aria-describedby',described);}
      highlight=marker;highlight?.classList.add('rn-guide-mark');
      if(bis&&highlight){described=highlight.getAttribute('aria-describedby');highlight.setAttribute('aria-describedby',((described||'')+' rnGuideInstruction').trim());}
    }
    function render(announce){
      if(!active) return;
      const s = steps[index];
      const anchor = find(s.anchor);
      if(!bis && visible(anchor) && anchor !== document.body && anchor.parentElement && card.nextElementSibling !== anchor)
        anchor.before(card);
      else if(!bis && (!card.isConnected || (!visible(anchor) && lastAnchor)))
        host.prepend(card);
      lastAnchor = visible(anchor) ? anchor : null;
      const marker = [s.mark].flat().map(find).find(visible);
      markTarget(marker || (bis&&visible(anchor)?anchor:null));
      if(!announce) {
        if(s.action) control('action').hidden = !(visible(q(s.action[1])) || (s.open&&visible(q(s.open)))) || !!s.ready?.();
        queuePosition();return;
      }
      ui('#rnGuideCount').textContent = name+'導覽　'+(index+1)+'／'+steps.length;
      ui('#rnGuideTitle').textContent = s.title;
      ui('.rn-guide-desc').textContent = s.desc;
      const prev=control('prev'); prev.hidden=index===0;
      const next=control('next'); next.textContent=index===steps.length-1?'完成導覽':'下一步';
      const action=control('action');
      action.hidden=!s.action||!(visible(q(s.action[1])) || (s.open&&visible(q(s.open))))||!!s.ready?.();
      action.textContent=s.action?.[0]||'';
      ui('.rn-guide-video').hidden=!s.video;
      if(bis)control('exit').hidden=index===steps.length-1;
    }
    function scroll(el, moveFocus){
      if(!visible(el)) return;
      if(moveFocus) el.focus({preventScroll:true});
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({block:'start',behavior:reduce?'instant':'smooth'});
    }
    function go(i, moveFocus){
      index=i;
      const s=steps[i];
      if(page==='pool.html'&&i<2&&visible(q('#myOutingsTitle'))){
        const demoLink=q('#glGrid [data-open-g="g1"]');
        if(visible(demoLink)) demoLink.click();
      }
      if(s.prepare && ![...document.querySelectorAll(s.prepare[1])].some(visible)){
        const switcher=q(s.prepare[0]);
        if(visible(switcher)) switcher.click();
      }
      render(true);
      if(bis){position(true);if(moveFocus&&!card.hidden)ui('#rnGuideTitle').focus({preventScroll:true});}
      else if(moveFocus)scroll(ui('#rnGuideTitle'), true);
    }
    function stop(){
      active=false;
      mo?.disconnect();
      const marked=highlight;
      markTarget(null);cancelAnimationFrame(frame);
      if(bis){
        window.removeEventListener('scroll',queuePosition,true);
        window.removeEventListener('resize',queuePosition);
        window.visualViewport?.removeEventListener('resize',queuePosition);
        window.visualViewport?.removeEventListener('scroll',queuePosition);
      }
      card.remove();
      // Keep the active demo and the chosen team/group; remove just the tour flag.
      const url=new URL(location.href);
      url.searchParams.delete('tour');
      history.replaceState(history.state,'',url);
      const destination=visible(marked)?marked:host;
      if(destination.tabIndex<0 && !destination.hasAttribute('tabindex')) destination.setAttribute('tabindex','-1');
      destination.focus({preventScroll:true});
    }
    card.addEventListener('click',(event)=>{
      const button=event.target.closest('[data-rn-guide]');
      if(!button) return;
      const s=steps[index];
      switch(button.dataset.rnGuide){
        case 'prev': go(index-1,true); break;
        case 'next': if(index+1<steps.length) go(index+1,true); else stop(); break;
        case 'exit': stop(); break;
        case 'action': {
          if(!visible(q(s.action[1])) && s.open && visible(q(s.open))) q(s.open).click();
          const target=q(s.action[1]); if(!visible(target)) break;
          if(s.action[2]==='jump'){scroll(target,false);break;}
          target.click();
          requestAnimationFrame(()=>{render(false); if(s.ready?.()){button.hidden=true;if(!document.querySelector('dialog[open]'))scroll(ui('#rnGuideTitle'),true);}});
          break;
        }
      }
    });
    // The source pages redraw their own cards; keep the guide attached without polling.
    if(bis){
      window.addEventListener('scroll',queuePosition,{passive:true,capture:true});
      window.addEventListener('resize',queuePosition,{passive:true});
      window.visualViewport?.addEventListener('resize',queuePosition,{passive:true});
      window.visualViewport?.addEventListener('scroll',queuePosition,{passive:true});
    }
    go(0, true);
    mo=new MutationObserver((records)=>{
      if(queued || records.every(r=>card.contains(r.target))) return;
      queued=true; requestAnimationFrame(()=>{queued=false;render(false);});
    });
    mo.observe(bis?document.body:host,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','data-stage']});
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
