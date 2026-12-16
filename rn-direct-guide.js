(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const page = location.pathname.split('/').pop();
  if(params.get('tour') !== '1' || !['sched.html','pool.html','bis-check.html'].includes(page)) return;
  const bis = page === 'bis-check.html';
  if(!bis && !params.has('demo')) return;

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
      {title:'用截圖帶入你正在穿的裝', desc:'遊戲全螢幕截圖也能用，不必先裁。只要拍到完整裝備視窗，工具會自動裁切、辨識；不確定的格子會列候選讓你核對。沒自己的截圖也能先看說明，再關閉回來。', anchor:'.gear-tools', mark:['#openGearPhoto','#wornImportToggle','#flowGear'], action:['查看截圖辨識','#openGearPhoto'], open:'#wornImportToggle', prepare:['#bisFlowNav [data-bis-stage="gear"]','.gear-tools']},
      {title:'從開荒裝試算到畢業裝', desc:'選「選比較目標」，切到「開荒配裝」，可試穿開荒裝和畢業裝比較；只試穿不會改掉原本的配裝。到「整套差異」看單擊估算及 GCD，再開「看畢業路線」，查這些裝備要從哪一層拿或用什麼交換。', anchor:'.flow-setup', mark:['#cruiserViews','#profilePreset'], prepare:['#bisFlowNav [data-bis-stage="setup"]','.flow-setup'], action:['看開荒配裝','[data-cruiser-view="prog"]']},
      {title:'先看 GCD，再決定換裝還是調魔晶石', desc:'回到「我的裝備與比較」，在整套差異看目前與目標 GCD。點裝備看「推薦」：先確認能不能取得替代裝，再看試穿後是否要補魔晶石。數值還沒齊時，先補件再比較。', anchor:()=>visible(q('#equipTotals'))?q('#equipTotals'):q('#compareEmpty'), mark:['#gcdTarget','#equipTotals','#compareEmpty'], prepare:['#bisFlowNav [data-bis-stage="gear"]','.gear-tools'], video: true}
    ];

    const card = document.createElement('aside');
    card.className = 'rn-direct-guide';
    card.setAttribute('aria-labelledby','rnGuideTitle');
    card.innerHTML = '<div class="rn-guide-head"><p class="rn-guide-label" id="rnGuideCount"></p><button type="button" data-rn-guide="exit">關閉導覽</button></div><h2 id="rnGuideTitle" tabindex="-1"></h2><p class="rn-guide-desc"></p><div class="rn-guide-controls"><button type="button" data-rn-guide="prev">上一步</button><button type="button" data-rn-guide="action" hidden></button><button type="button" data-rn-guide="next"></button><a class="rn-guide-video" href="rn-bis-demo.mp4" target="_blank" rel="noopener" hidden>看操作影片（另開分頁）</a></div>';
    const host = q('main') || q('#pl') || q('#app') || document.body;
    const ui = (selector) => card.querySelector(selector);
    const control = (key) => ui('[data-rn-guide="'+key+'"]');
    let index = 0, highlight = null, lastAnchor = null, active = true, mo, queued = false;
    function find(spec){
      return typeof spec === 'function' ? spec() : q(spec);
    }
    function render(announce){
      if(!active) return;
      const s = steps[index];
      const anchor = find(s.anchor);
      if(visible(anchor) && anchor !== document.body && anchor.parentElement && card.nextElementSibling !== anchor)
        anchor.before(card);
      else if(!card.isConnected || (!visible(anchor) && lastAnchor))
        host.prepend(card);
      lastAnchor = visible(anchor) ? anchor : null;
      const marker = [s.mark].flat().map(find).find(visible);
      if(marker !== highlight){highlight?.classList.remove('rn-guide-mark');highlight=marker;highlight?.classList.add('rn-guide-mark');}
      if(!announce) {
        if(s.action) control('action').hidden = !(visible(q(s.action[1])) || (s.open&&visible(q(s.open)))) || !!s.ready?.();
        return;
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
      if(moveFocus) scroll(ui('#rnGuideTitle'), true);
    }
    function stop(){
      active=false;
      mo?.disconnect();
      highlight?.classList.remove('rn-guide-mark');
      card.remove();
      // Keep the active demo and the chosen team/group; remove just the tour flag.
      const url=new URL(location.href);
      url.searchParams.delete('tour');
      history.replaceState(history.state,'',url);
      const destination=visible(highlight)?highlight:host;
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
    go(0, true);
    mo=new MutationObserver((records)=>{
      if(queued || records.every(r=>card.contains(r.target))) return;
      queued=true; requestAnimationFrame(()=>{queued=false;render(false);});
    });
    mo.observe(host,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','open','data-stage']});
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',start,{once:true});
  else start();
})();
