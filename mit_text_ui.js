/* Add to the shared sheet editor during assembly. */
(function mountMitText(){
  const anchor=document.getElementById("ed-import");
  if(!anchor)return;
  const launch=el("button","rn-mit-launch","貼文字排減傷");launch.type="button";launch.id="rn-mit-text";launch.setAttribute("aria-haspopup","dialog");
  const editButton=document.getElementById("edit-btn"),displayControls=editButton?.closest(".controls");
  if(displayControls&&editButton){
    // 工具列放在時間軸正上方（編輯面板之前），捲動時黏在頂欄下；「編輯減傷」是主按鈕
    const entry=el("section","rn-edit-entry");entry.setAttribute("aria-label","減傷筆記");
    const slot=el("div","rn-edit-entry-slot");slot.dataset.notePicker="";slot.hidden=true; // 預留：之後「選哪一份／新增一份」
    const methods=el("div","rn-edit-entry-actions");methods.append(editButton,launch);
    entry.append(slot,methods);
    const target=document.getElementById("edbar")||document.getElementById("tl");
    (target&&target.parentElement===displayControls.parentElement?target:displayControls).before(entry);
    const header=document.querySelector("body > header.gn, header.gn");
    // 黏在「頂欄」和「顯示設定列」（兩者本來就會黏住）的下緣，不互相蓋住
    let queued=false;
    const stick=()=>{queued=false;let top=0;
      for(const box of [header,displayControls]){if(!box)continue;const s=getComputedStyle(box);if(s.position!=="sticky"&&s.position!=="fixed")continue;const r=box.getBoundingClientRect();if(r.bottom>0&&r.top<=parseFloat(s.top||"0")+1)top=Math.max(top,r.bottom);}
      entry.style.setProperty("--rn-edit-top",Math.round(top+6)+"px")};
    const later=()=>{if(!queued){queued=true;requestAnimationFrame(stick)}};
    stick();addEventListener("resize",later);addEventListener("scroll",later,{passive:true});header?.addEventListener("transitionend",later);
    // 分享連結由別的模組插在編輯鈕後面；移到最後，讓 Tab 順序和畫面順序一致
    const tail=()=>{const share=document.getElementById("rn-share-link");if(share&&share.parentElement===methods&&methods.lastElementChild!==share)methods.append(share)};
    new MutationObserver(tail).observe(methods,{childList:true});tail();
    // 還沒選視角時，原本的點擊會捲到「開始前先設定一下」；這裡再把焦點移到第一個選項，鍵盤和讀屏也能直接選
    editButton.addEventListener("click",()=>{setTimeout(()=>{
      const setup=document.getElementById("setup");
      if(editButton.getAttribute("aria-pressed")!=="true"&&setup&&!setup.classList.contains("mini"))setup.querySelector("button")?.focus({preventScroll:true});
    },0)});
  }else anchor.before(launch);
  const dialog=el("dialog","rn-mit-dialog");dialog.setAttribute("aria-labelledby","rn-mit-title");document.body.append(dialog);
  const title=el("h2",null,"貼文字排減傷");title.id="rn-mit-title";
  const help=el("p",null,"每行先寫時間或王的招式，再寫站位和減傷技能。可用 P2、P3 分段；同一招可寫多個站位。括號和補充說明會保留給你對照。");
  const example=el("p","rn-mit-help");
  const input=el("textarea");input.setAttribute("aria-label","貼上減傷文字");input.maxLength=20000;input.rows=6;
  const status=el("p","rn-mit-status");status.setAttribute("aria-live","polite");
  const review=el("div","rn-mit-review");review.hidden=true;
  const extra=el("details","rn-mit-help");extra.hidden=true;
  const pressOption=el("label","rn-mit-keep");const press=el("input");press.type="checkbox";
  pressOption.append(press,document.createTextNode("帶入原文按鍵時間（不覆蓋既有）"));pressOption.hidden=true;
  const actions=el("div","rn-mit-actions");
  const btn=(text,fn,cls)=>{const b=el("button",cls,text);b.type="button";b.onclick=fn;return b};
  const cancel=btn("取消",()=>dialog.close()),read=btn("辨識並預覽",preview,"primary"),apply=btn("確定套用",commit,"primary");apply.disabled=true;apply.hidden=true;read.classList.add("primary");
  const inputActions=el("div","rn-mit-input-actions");inputActions.append(read);
  actions.append(cancel,apply);dialog.append(title,help,example,input,inputActions,status,extra,review,pressOption,actions);
  let rows=[],controls=[],truncated=false;
  const file=location.pathname.split('/').pop()||'';
  const fight=/^tea(?:-blank)?\.html$/.test(file)?'tea':/^m8s(?:-blank|-tour)?\.html$/.test(file)?'m8s':'';
  const fmt=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  const skills=s=>skillsOf(jobOf(s));
  const label=r=>r.part+" · "+r.time+" "+r.name;
  function field(lbl){
    const lab=el("label"),sel=el("select");lab.append(el("span",null,lbl),sel);return [lab,sel];
  }
  function option(sel,value,text){const o=el("option",null,text);o.value=value;sel.append(o);}
  function empty(){controls=[];review.replaceChildren();review.hidden=true;extra.hidden=true;pressOption.hidden=true;press.checked=false;status.textContent="";apply.disabled=true;apply.hidden=true;read.classList.add("primary");}
  input.addEventListener("input",empty);
  launch.onclick=()=>{
    let part='';
    rows=data.flatMap(g=>{part=g.part||part;return g.rows.map(r=>({id:r._id,time:r.t,name:shortName(r),full:r.m,part}));});
    const r=rows.find(x=>/^\d+:\d+$/.test(x.time)&&x.name.length<35);
    const tank=SLOTS.includes('ST')?'ST':SLOTS[0];
    const sk=skills(tank).find(x=>x[2]==='team')?.[0]||skills(tank)[0]?.[0]||"雪仇";
    example.textContent=r?"例如： "+r.time+" "+tank+" "+sk+"，或「"+r.name+" → "+tank+" "+sk+"」。":"例如：02:15 ST 雪仇";
    input.value="";empty();dialog.showModal();input.focus();
  };
  function preview(){
    empty();
    if(!input.value.trim()){status.textContent="先貼上要整理的文字。";return;}
    const parsed=MitText.parse(input.value,rows,SLOTS,skills,{fight});truncated=parsed.truncated;
    if(parsed.notes.length){extra.replaceChildren(el("summary",null,"原文補充說明（"+parsed.notes.length+" 則，不自動套用）"),...parsed.notes.map(x=>el("p",null,x)));extra.hidden=false}
    pressOption.hidden=!parsed.some(x=>x.time!==null);
    if(!parsed.length){status.textContent="還沒有讀到減傷技能，請在時間或招式後面加上站位與技能。";return;}
    for(const p of parsed){
      const block=el("div","rn-mit-row"),line=el("div","rn-mit-raw",p.raw),fields=el("div","rn-mit-fields");
      const keep=el("input");keep.type="checkbox";
      const [rl,row]=field("時間軸");const [sl,slot]=field("站位");const [kl,skill]=field("技能");
      option(row,"","選時間軸上的一招");
      const candidates=new Set(p.choices.map(x=>x.id));
      for(const r of [...p.choices,...rows.filter(x=>!candidates.has(x.id))])option(row,r.id,label(r));
      row.value=p.id;
      option(slot,"","選站位");for(const s of SLOTS)option(slot,s,slotLabel(s));
      slot.value=p.s||"";
      const guidance=el("small","rn-mit-help");
      function setSkills(val){
        skill.replaceChildren();option(skill,"","選技能");
        if(slot.value)for(const k of skills(slot.value))option(skill,k[0],k[0]+(k[2]==="team"?"（團減）":"（個人）"));
        skill.value=val||"";skill.disabled=!slot.value;
      }
      function check(reset=false){
        const ready=!!(row.value&&slot.value&&skill.value);
        keep.disabled=!ready;
        if(!ready)keep.checked=false;
        else if(reset)keep.checked=true;
        const notes=[];
        if(!row.value)notes.push(p.choices.length?"請確認並選要套用的招式":"找不到時間或招式，請手動選");
        else if(p.approx&&row.value===p.id)notes.push("對應到附近的時間，請確認");
        if(!slot.value)notes.push("請選站位");
        if(!skill.value){
          const other=p.typed&&typeof JOBS==='object'?Object.keys(JOBS).filter(j=>MitText.skillFor(p.typed,skillsOf(j))):[];
          notes.push(other.length&&slot.value?"「"+p.typed+"」屬於"+other.map(j=>JOBS[j].n).join("／")+"，與 "+slot.value+" 的隊伍職業不符；請先核對隊伍職業。":p.typed?"未辨識「"+p.typed+"」，請選技能":"請選技能");
        }
        if(p.hint)notes.push(p.hint);
        if(p.time!==null)notes.push("原文時間 "+fmt(p.time));
        if(p.remarks.length)notes.push(p.remarks.join("；"));
        guidance.textContent=notes.join("；");
        block.classList.toggle("needs-review",!ready);update();
      }
      const keepLabel=el("label","rn-mit-keep");keepLabel.append(keep,document.createTextNode("套用這筆"));
      fields.append(rl,sl,kl);block.append(line,fields,guidance,keepLabel);review.append(block);
      controls.push({row,slot,skill,keep,time:p.time});
      setSkills(p.k);check(true);
      row.onchange=skill.onchange=()=>check(true);
      slot.onchange=()=>{const prev=skill.value;setSkills(prev||p.k);check(true)};
      keep.onchange=update;
    }
    review.hidden=false;update();
  }
  function update(){
    const selected=controls.filter(x=>x.keep.checked).length;
    const unresolved=controls.filter(x=>x.keep.disabled).length;
    status.textContent=controls.length?"已勾 "+selected+" 筆"+(unresolved?"，另有 "+unresolved+" 筆待確認，未補齊的不會套用。":"。")+"只新增減傷，不覆蓋原本的內容。"+(truncated?" 一次最多預覽 160 筆，剩下的請分批貼上。":""):"";
    apply.disabled=!selected;apply.hidden=!selected;read.classList.toggle("primary",!selected);
  }
  function commit(){
    const picks=[],times=new Map();
    for(const x of controls){
      if(!x.keep.checked||!Object.hasOwn(ROWBYID,x.row.value)||!SLOTS.includes(x.slot.value))continue;
      const k=skills(x.slot.value).find(s=>s[0]===x.skill.value);
      if(k){
        picks.push({id:x.row.value,s:x.slot.value,k:k[0],t:k[2]});
        if(press.checked&&x.time!==null){
          if(!times.has(x.row.value))times.set(x.row.value,new Set());
          times.get(x.row.value).add(fmt(x.time));
        }
      }
    }
    const {changes,count}=MitText.merge(picks,id=>assignOf(ROWBYID[id]));
    let pressCount=0;
    for(const [id,t] of times)if(t.size===1&&!Object.hasOwn(custom.press,id)&&!ROWBYID[id].press){custom.press[id]=[...t][0];pressCount++}
    if(count||pressCount){
      for(const [id,list] of changes)if(list.length!==assignOf(ROWBYID[id]).length)custom.rows[id]=list;
      saveCustom();applyAssign();render();
    }
    dialog.close();toastMsg(count||pressCount?"已新增 "+count+" 筆減傷"+(pressCount?"，帶入 "+pressCount+" 個按鍵時間":""):"勾選的減傷已存在，沒有重複加",3000);
  }
})();
