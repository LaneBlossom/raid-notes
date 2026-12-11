/* Add to the shared sheet editor during assembly. */
(function mountMitText(){
  const anchor=document.getElementById("ed-import");
  if(!anchor)return;
  const launch=el("button",null,"貼文字排減傷");launch.type="button";launch.id="rn-mit-text";anchor.before(launch);
  const dialog=el("dialog","rn-mit-dialog");dialog.setAttribute("aria-labelledby","rn-mit-title");document.body.append(dialog);
  const title=el("h2",null,"貼文字排減傷");title.id="rn-mit-title";
  const help=el("p",null,"每行先寫時間或王的招式，再寫站位和減傷技能。同一招可加多個站位，技能用「＋」分開。");
  const example=el("p","rn-mit-help");
  const input=el("textarea");input.setAttribute("aria-label","貼上減傷文字");input.maxLength=20000;input.rows=6;
  const status=el("p","rn-mit-status");status.setAttribute("aria-live","polite");
  const review=el("div","rn-mit-review");review.hidden=true;
  const actions=el("div","rn-mit-actions");
  const btn=(text,fn,cls)=>{const b=el("button",cls,text);b.type="button";b.onclick=fn;return b};
  const cancel=btn("取消",()=>dialog.close()),read=btn("辨識並預覽",preview,"primary"),apply=btn("確定套用",commit,"primary");apply.disabled=true;
  actions.append(cancel,read,apply);dialog.append(title,help,example,input,status,review,actions);
  let rows=[],controls=[],truncated=false;
  const skills=s=>skillsOf(jobOf(s));
  const label=r=>r.part+" · "+r.time+" "+r.name;
  function field(lbl){
    const lab=el("label"),sel=el("select");lab.append(el("span",null,lbl),sel);return [lab,sel];
  }
  function option(sel,value,text){const o=el("option",null,text);o.value=value;sel.append(o);}
  function empty(){controls=[];review.replaceChildren();review.hidden=true;status.textContent="";apply.disabled=true;}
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
    const parsed=MitText.parse(input.value,rows,SLOTS,skills);truncated=parsed.truncated;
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
        if(!row.value)notes.push(p.choices.length>1?"有多個相符的招式，請選要套用哪一個":"找不到時間或招式，請手動選");
        else if(p.approx&&row.value===p.id)notes.push("對應到附近的時間，請確認");
        if(!slot.value)notes.push("請選站位");
        if(!skill.value)notes.push(p.typed?"未辨識「"+p.typed+"」，請選技能":"請選技能");
        guidance.textContent=notes.join("；");
        block.classList.toggle("needs-review",!ready);update();
      }
      const keepLabel=el("label","rn-mit-keep");keepLabel.append(keep,document.createTextNode("套用這筆"));
      fields.append(rl,sl,kl);block.append(line,fields,guidance,keepLabel);review.append(block);
      controls.push({row,slot,skill,keep});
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
    apply.disabled=!selected;
  }
  function commit(){
    const picks=[];
    for(const x of controls){
      if(!x.keep.checked||!Object.hasOwn(ROWBYID,x.row.value)||!SLOTS.includes(x.slot.value))continue;
      const k=skills(x.slot.value).find(s=>s[0]===x.skill.value);
      if(k)picks.push({id:x.row.value,s:x.slot.value,k:k[0],t:k[2]});
    }
    const {changes,count}=MitText.merge(picks,id=>assignOf(ROWBYID[id]));
    if(count){
      for(const [id,list] of changes)if(list.length!==assignOf(ROWBYID[id]).length)custom.rows[id]=list;
      saveCustom();applyAssign();render();
    }
    dialog.close();toastMsg(count?"已新增 "+count+" 筆減傷":"勾選的減傷已存在，沒有重複加",3000);
  }
})();
