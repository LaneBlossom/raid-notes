const lootUI={team:'',tier:'m5',week:'all',floor:'all',member:'',data:null,load:0,edit:null,saving:false,sticker:'',move:null,matrixPage:0,paintQueue:[],painting:false};
const lootTierByRaid=raid=>{const m=/^m(\d+)s$/.exec(raid||'');return m?(+m[1]<=4?'m1':+m[1]<=8?'m5':'m9'):'m5'};
const lootFloorName=(n,tier=lootUI.tier)=>'M'+(+tier.slice(1)+n-1)+'S';
const lootName=(uid,fallback='')=>{const m=team()?.members.find(x=>x.uid===uid);return m?nameOf(m):fallback||''};
const lootOption=(value,name,selected)=>`<option value="${esc(value)}"${String(value)===String(selected)?' selected':''}>${esc(name)}</option>`;
const lootKey=(tid,tier)=>'raid-notes-loot-demo:'+tid+':'+tier;
const lootFloorOptions=selected=>Array.from({length:4},(_,i)=>lootOption(i+1,lootFloorName(i+1),selected)).join('');
const lootPath=(tid,tier)=>'/api/teams/'+encodeURIComponent(tid)+'/loot/'+tier;
function loadLoot(){
  const {team:tid,tier}=lootUI,id=++lootUI.load;
  lootUI.data=null;lootUI.move=null;lootUI.paintQueue.length=0;$('#lootStatus').textContent='正在載入裝備分配…';$('#lootMatrix').innerHTML='';$('#lootList').innerHTML='';$('#lootAdd').hidden=true;$('#lootHistory').textContent='';
  if(!CLOUD){
    let record;
    try{record=JSON.parse(localStorage.getItem(lootKey(tid,tier))||'null')}catch{}
    lootUI.data=record||{revision:0,entries:[]};
    lootUI.data.canEdit=canConf(team());drawLoot();return;
  }
  api('GET',lootPath(tid,tier)).then(data=>{
    if(id===lootUI.load&&db.cur===tid&&lootUI.tier===tier){lootUI.data=data;drawLoot()}
  }).catch(err=>{if(id===lootUI.load)$('#lootStatus').textContent=err.message||'無法載入分配表'});
}
function renderLoot(){
  const t=team();
  if(!t)return;
  if(lootUI.team!==db.cur){
    Object.assign(lootUI,{team:db.cur,tier:t.savage?.tier||lootTierByRaid(t.raid),sticker:'',matrixPage:0,week:'all',floor:'all',member:''});
    $('#lootTier').value=lootUI.tier;loadLoot();return;
  }
  if(lootUI.data)drawLoot();
}
function drawLoot(){
  if(!lootUI.data||db.cur!==lootUI.team)return;
  drawLootMatrix();
  const d=lootUI.data, rows=d.entries, weeks=[...new Set(rows.map(r=>r.week))].sort((a,b)=>b-a);
  const ppl=new Map(team().members.map(m=>[m.uid,nameOf(m)]));
  for(const r of rows)if(r.got&&!ppl.has(r.got))ppl.set(r.got,r.gotName||r.got);
  $('#lootWeek').innerHTML=lootOption('all','所有週次',lootUI.week)+weeks.map(w=>lootOption(w,'第 '+w+' 週',lootUI.week)).join('');
  if(![...$('#lootWeek').options].some(o=>o.value===lootUI.week))lootUI.week='all';
  $('#lootWeek').value=lootUI.week;
  $('#lootFloor').innerHTML=lootOption('all','全部層數',lootUI.floor)+lootFloorOptions(lootUI.floor);
  $('#lootMember').innerHTML=lootOption('','請選團員',lootUI.member)+[...ppl].map(([uid,name])=>lootOption(uid,name,lootUI.member)).join('');
  $('#lootAdd').hidden=!d.canEdit;
  $('#lootStatus').textContent=rows.length?'已記錄 '+rows.length+' 筆。'+(!d.canEdit?'你可以查看，分配由團長或副團長編輯。':''):'這個階段還沒記錄掉落。';
  const show=rows.filter(r=>(lootUI.week==='all'||String(r.week)===lootUI.week)&&(lootUI.floor==='all'||String(r.floor)===lootUI.floor))
    .sort((a,b)=>b.week-a.week||a.floor-b.floor);
  $('#lootList').innerHTML=show.map(r=>`<div class="loot-row">
    <span class="loot-item"><b>${esc(r.item)}</b><small>第 ${r.week} 週・${lootFloorName(r.floor)}${r.note?'・'+esc(r.note):''}</small></span>
    <span class="loot-to"><small>預定給誰</small><span>${esc(lootName(r.plan,r.planName)||(r.roll?'Roll':'未安排'))}</span></span>
    <span class="loot-to"><small>實際誰拿</small><span class="${r.got?'loot-got':'loot-none'}">${esc(lootName(r.got,r.gotName)||'尚未領取')}</span></span>
    ${d.canEdit?`<span class="loot-actions"><button type="button" data-loot-edit="${esc(r.id)}">編輯</button><button type="button" data-loot-delete="${esc(r.id)}">移除</button></span>`:''}
  </div>`).join('')||'<p class="hint">沒有符合這個篩選條件的紀錄。</p>';
  const got=rows.filter(r=>r.got&&r.got===lootUI.member).sort((a,b)=>b.week-a.week||a.floor-b.floor);
  $('#lootHistory').innerHTML=lootUI.member?(got.length?`共領取 ${got.length} 件<ul>${got.map(r=>`<li>第 ${r.week} 週・${lootFloorName(r.floor)}・${esc(r.item)}</li>`).join('')}</ul>`:'還沒有實際領取的紀錄。'):'只計已記錄實際領取的掉落，不含預定。';
}
function editLoot(row){
  const d=lootUI.data;
  if(!d?.canEdit||lootUI.saving)return;
  lootUI.edit={id:row?.id||null,team:lootUI.team,tier:lootUI.tier};
  const members=team().members;
  const options=(blank,uid,stored)=>lootOption('',blank,uid)+
    (uid&&!members.some(m=>m.uid===uid)?lootOption(uid,stored||uid,uid):'')+
    members.map(m=>lootOption(m.uid,nameOf(m),uid)).join('');
  $('#lootFormTitle').textContent=row?'編輯掉落':'新增掉落';
  $('#lootEntryWeek').value=row?.week||(lootUI.week==='all'?Math.max(1,...d.entries.map(r=>r.week)):+lootUI.week);
  $('#lootEntryFloor').innerHTML=lootFloorOptions(row?.floor||(lootUI.floor==='all'?1:+lootUI.floor));
  $('#lootItem').value=row?.item||'';
  $('#lootPlan').innerHTML=options('未安排',row?.plan,row?.planName);
  $('#lootGot').innerHTML=options('尚未領取',row?.got,row?.gotName);
  $('#lootNote').value=row?.note||'';$('#lootFormStatus').textContent='';
  $('#lootDlg').showModal();
}
async function saveLoot(entries){
  const {team:tid,tier,data}=lootUI;
  if(!data?.canEdit||lootUI.saving)return false;
  lootUI.saving=true;$('#lootSave').disabled=true;
  try{
    let next;
    if(CLOUD)next=await api('PUT',lootPath(tid,tier),{revision:data.revision,entries});
    else{
      next={revision:data.revision+1,entries,canEdit:true};
      localStorage.setItem(lootKey(tid,tier),JSON.stringify(next));
    }
    if(lootUI.team===tid&&lootUI.tier===tier){lootUI.data=next;drawLoot()}
    toast('裝備分配已儲存',true);return true;
  }catch(err){
    const msg=err.message||'儲存失敗';
    if($('#lootDlg').open)$('#lootFormStatus').textContent=msg;else toast(msg);
    if(err.status===409&&lootUI.team===tid&&lootUI.tier===tier)loadLoot();
    return false;
  }finally{lootUI.saving=false;$('#lootSave').disabled=false;if(lootUI.paintQueue.length)queueMicrotask(drainMatrixPaint)}
}
$('#lootTier').addEventListener('change',e=>{
  Object.assign(lootUI,{tier:e.target.value,week:'all',floor:'all',member:'',sticker:'',matrixPage:0});loadLoot();
});
for(const [name,id] of [['week','lootWeek'],['floor','lootFloor'],['member','lootMember']])
  $('#'+id).addEventListener('change',e=>{lootUI[name]=e.target.value;drawLoot()});
$('#lootAdd').addEventListener('click',()=>editLoot(null));
$('#lootClose').addEventListener('click',()=>$('#lootDlg').close());
$('#lootList').addEventListener('click',async e=>{
  const b=e.target.closest('[data-loot-edit],[data-loot-delete]');
  if(!b||!lootUI.data?.canEdit)return;
  const r=lootUI.data.entries.find(row=>row.id===(b.dataset.lootEdit||b.dataset.lootDelete));
  if(!r)return;
  if(b.dataset.lootEdit)editLoot(r);
  else if(confirm('移除「'+r.item+'」這筆分配紀錄？'))await saveLoot(lootUI.data.entries.filter(row=>row.id!==r.id));
});
$('#lootForm').addEventListener('submit',async e=>{
  e.preventDefault();
  const edit=lootUI.edit;
  if(lootUI.saving||!edit||edit.team!==lootUI.team||edit.tier!==lootUI.tier||!lootUI.data)return;
  const item=$('#lootItem').value.trim();if(!item){$('#lootFormStatus').textContent='請填掉落項目';return}
  const plan=$('#lootPlan').value,got=$('#lootGot').value;
  let record={id:edit.id||crypto.randomUUID(),item,week:+$('#lootEntryWeek').value,floor:+$('#lootEntryFloor').value,
    plan,got,planName:plan?$('#lootPlan').selectedOptions[0]?.textContent||'':'',gotName:got?$('#lootGot').selectedOptions[0]?.textContent||'':'',
    note:$('#lootNote').value.trim(),...(!plan&&lootUI.data.entries.find(r=>r.id===edit.id)?.roll?{roll:true}:{})};
  if(edit.id&&!lootUI.data.entries.some(r=>r.id===edit.id)){$('#lootFormStatus').textContent='這筆紀錄已被移除，請關閉後重新新增。';return}
  const old=lootUI.data.entries.find(r=>r.id===edit.id),snapshot=lootUI.data;
  if(directWeapon(record)&&record.got){
    record=await classifyDirectWeapon(record,old);
    if(!record||lootUI.data!==snapshot)return;
  }
  const entries=edit.id?lootUI.data.entries.map(r=>r.id===edit.id?record:r):[...lootUI.data.entries,record];
  if(await saveLoot(afterWeaponDrop(entries,record,old)))$('#lootDlg').close();
});

// First matrix template follows the four columns of the user's M5–M8 sheet.
const LOOT_MATRIX_M5=[
  ['項鍊','耳環','手鐲','戒指'],
  ['頭盔','手套','鞋子','硬化藥','神典石'],
  ['衣服','褲子','強化纖維','強化藥'],
  ['武器','直武','坐騎']
];
const matrixColumns=()=>lootUI.tier==='m5'?LOOT_MATRIX_M5:null;
const matrixOrder=['MT','ST','H1','H2','D1','D2','D3','D4'];
const matrixRank=m=>{const i=matrixOrder.indexOf(m.slot);return i>=0?i:90+Math.max(0,comp().indexOf(m.slot))};
const matrixMembers=()=>[...(team()?.members||[])].sort((a,b)=>matrixRank(a)-matrixRank(b)||nameOf(a).localeCompare(nameOf(b),'zh-TW'));
const matrixRole=m=>({t:'tank',h:'heal',d:'dps'}[ROLE(m?.slot||'SUB')]||'other');
function matrixRecord(rows,w,f,item){return rows.find(r=>r.week===w&&r.floor===f&&r.item===item)}
const weaponBox=r=>r.floor===4&&['武器','武器箱'].includes(r.item);
const directWeapon=r=>r?.floor===4&&r.item==='直武';
const raidWeapon=r=>directWeapon(r)&&!!r.got&&r.weaponMatch==='current';
const weaponMatchText=r=>r?.weaponMatch==='current'?'團本職業直武':r?.weaponMatch==='other'?'其他職業直武':'職業未確認';
async function classifyDirectWeapon(record,old,force=false){
  if(!directWeapon(record)||!record.got)return record;
  const saved=old?.got===record.got&&['current','other'].includes(old?.weaponMatch)?old.weaponMatch:null;
  const match=!force&&saved?saved:await chooseWeaponMatch(record.got,record.gotName,saved);
  return match?{...record,weaponMatch:match}:null;
}
const weaponUpgrade=r=>r.floor===3&&r.item==='強化藥';
const rosterForWeapons=()=>matrixMembers().filter(m=>['t','h','d'].includes(ROLE(m.slot))).sort((a,b)=>Number(ROLE(b.slot)==='d')-Number(ROLE(a.slot)==='d')||matrixRank(a)-matrixRank(b));
function afterWeaponDrop(rows,record,old){
  if(lootUI.tier!=='m5'||!raidWeapon(record)||(raidWeapon(old)&&record.got===old.got&&record.week===old.week))return rows;
  const upcoming=rows.filter(r=>weaponBox(r)&&r.week>=record.week&&r.plan&&!r.got&&!r.roll).sort((a,b)=>a.week-b.week);
  if(!upcoming.some(r=>r.plan===record.got))return rows;
  const blocked=new Set(rows.flatMap(r=>weaponBox(r)?[r.got||(r.week<record.week?r.plan:'')]:raidWeapon(r)?[r.got]:[]).filter(Boolean));
  const names=new Map(rosterForWeapons().map(m=>[m.uid,nameOf(m)]));
  const queue=[];
  for(const uid of [...upcoming.map(r=>r.plan),...names.keys()]){if(!blocked.has(uid)&&names.has(uid)&&!queue.includes(uid))queue.push(uid)}
  const moved=new Map(upcoming.map((r,i)=>[r.id,queue[i]||'']));
  return rows.flatMap(r=>{
    if(!moved.has(r.id))return [r];
    const uid=moved.get(r.id);
    return uid||r.note?[{...r,plan:uid,planName:names.get(uid)||''}]:[];
  });
}
function drawLootMatrix(){
  const el=$('#lootMatrix'), cols=matrixColumns(),d=lootUI.data;
  if(!cols){el.innerHTML='<p class="hint">固定掉落格目前先提供 M5～M8。其他組別仍可新增掉落與查看詳細紀錄。</p>';return}
  const start=1+lootUI.matrixPage*8,end=Math.min(99,start+7),members=matrixMembers(),byId=new Map(members.map(m=>[m.uid,m]));
  const track=(w,f,item,first)=>{
    const r=matrixRecord(d.entries,w,f,item), attr=w+'|'+f+'|'+item;
    const m=byId.get(r?.got||r?.plan);
    const who=lootName(r?.got||r?.plan,r?.gotName||r?.planName)||'';
    const status=r?.got?'已領取':r?.roll?'Roll':'預定';
    const cls=(r?.got?'claimed':r?.roll?'rolling':r?.plan?'planned':'')+' loot-role-'+matrixRole(m);
    const content=who?jav(m?.job)+esc(m?.slot||who):r?.roll?'Roll':'—';
    let tip=who?who+'・'+status+(d.canEdit?'（點一下'+(r.got?'取消已領':'標記已領')+'）':''):r?.roll?'Roll，點一下記錄誰拿到':'第 '+w+' 週・'+item;
    if(directWeapon(r)&&r.got)tip=who+'・'+weaponMatchText(r)+(d.canEdit?'（點一下可核對職業）':'');
    const movable=d.canEdit&&!r?.got&&!!(r?.plan||r?.roll);
    const marker=r?.got?'<span class="matrix-stamp" aria-hidden="true">CLAIMED</span>':'';
    const button=d.canEdit?'<button type="button" class="matrix-slot" data-matrix-slot="'+esc(attr)+'" title="'+esc(tip)+'" aria-label="'+esc('第'+w+'週 '+lootFloorName(f)+' '+item+' '+tip)+'"'+
      (movable?' draggable="true" data-matrix-move="'+esc(r.id)+'" aria-keyshortcuts="M"':'')+(who?' aria-pressed="'+!!r.got+'"':'')+'>'+content+'</button>':
      (who||r?.roll?'<span title="'+esc(tip)+'">'+content+'</span>':'—');
    const clear=movable?'<button type="button" class="matrix-clear" data-matrix-clear="'+esc(r.id)+'" aria-label="'+esc('移除第'+w+'週 '+item+'的標籤')+'" title="移除標籤">×</button>':'';
    return '<td data-loot-cell="'+esc(attr)+'" class="'+cls+(first?' floor-start':'')+(lootUI.move?.id===r?.id&&movable?' moving-source':'')+'">'+
      (movable||marker?'<span class="matrix-tag">'+button+clear+marker+'</span>':button)+'</td>';
  };
  const left=el.querySelector('.loot-matrix-scroll')?.scrollLeft||0;
  el.innerHTML=(d.canEdit?'<p class="hint">拖曳標籤分配，或先選上方一張再連點多格。已放的標籤能再拖到別格；手機可長按後點目的格。點格內標籤標記已領，小 × 移除未領標籤。</p><p class="matrix-move-status" role="status">'+esc(lootSelectionLabel())+'</p><div class="loot-stickers" role="group" aria-label="成員標籤">'+
    members.map(m=>'<button type="button" draggable="true" class="loot-role-'+matrixRole(m)+'" data-loot-sticker="'+esc(m.uid)+'" aria-pressed="'+(lootUI.sticker===m.uid)+'">'+jav(m.job)+'<strong>'+esc(m.slot)+'</strong> '+esc(nameOf(m))+'</button>').join('')+'<button type="button" draggable="true" class="loot-roll" data-loot-sticker="roll" aria-pressed="'+(lootUI.sticker==='roll')+'">Roll</button><button type="button" data-matrix-stop aria-keyshortcuts="Escape"'+(!lootUI.sticker&&!lootUI.move?' disabled':'')+'>取消選取</button></div><div class="loot-suggest"><button type="button" class="pri" data-matrix-suggest>套用建議分配</button><small>只填這 8 週的空格：強化藥優先給 D1／D2，跳過已排武器的團員；直武手填。</small></div>':'')+
    '<div class="loot-matrix-pager"><button type="button" data-matrix-page="-1"'+(!lootUI.matrixPage?' disabled':'')+'>前 8 週</button><b>第 '+start+'～'+end+' 週</b><button type="button" data-matrix-page="1"'+(end>=99?' disabled':'')+'>後 8 週</button></div>'+
    '<div class="loot-matrix-scroll" tabindex="0" aria-label="逐週裝備表，可左右捲動"><table class="loot-matrix"><thead><tr><th rowspan="2" scope="col">週次</th>'+
    cols.map((items,i)=>'<th class="floor-start" colspan="'+items.length+'" scope="colgroup">'+lootFloorName(i+1)+'</th>').join('')+
    '</tr><tr>'+cols.flatMap(items=>items.map((item,i)=>'<th'+(i===0?' class="floor-start"':'')+' scope="col">'+esc(item)+'</th>')).join('')+'</tr></thead><tbody>'+
    Array.from({length:end-start+1},(_,i)=>{const w=start+i;return '<tr><th scope="row">第 '+w+' 週</th>'+cols.map((items,f)=>items.map((item,i)=>track(w,f+1,item,i===0)).join('')).join('')+'</tr>'}).join('')+
    '</tbody><tfoot><tr><th scope="row">本頁已領</th>'+cols.map((items,f)=>items.map((item,i)=>'<td'+(i===0?' class="floor-start"':'')+'>'+d.entries.filter(r=>r.got&&r.floor===f+1&&r.item===item&&r.week>=start&&r.week<=end).length+'</td>').join('')).join('')+'</tr></tfoot></table></div>';
  el.querySelector('.loot-matrix-scroll').scrollLeft=left;
}
async function matrixAssign(attr,uid){
  const [w,f,item]=attr.split('|'),week=Number(w),floor=Number(f);
  const d=lootUI.data,m=matrixMembers().find(m=>m.uid===uid);
  if(!d?.canEdit||(!m&&uid!=='roll')||!Number.isInteger(week)||week<1||week>99||!matrixColumns()?.[floor-1]?.includes(item))return;
  const r=matrixRecord(d.entries,week,floor,item);
  if(r?.got){toast('這格已領取。要改預定人選，請先取消已領或用詳細紀錄更正。');return}
  if(uid==='roll'&&r?.roll)return;
  if(uid!=='roll'&&r?.plan===uid)return;
  if(uid!=='roll'&&weaponBox({floor,item})&&d.entries.some(x=>raidWeapon(x)&&x.got===uid)){
    toast(nameOf(m)+' 已有直武，不再排武器箱。');return
  }
  const base=r||{id:crypto.randomUUID(),week,floor,item,note:'',got:'',gotName:''};
  if(directWeapon(base)&&uid!=='roll'){
    const n=await classifyDirectWeapon({...base,plan:'',planName:'',roll:false,got:uid,gotName:nameOf(m)},r);
    if(!n||lootUI.data!==d)return;
    return saveLoot(afterWeaponDrop(r?d.entries.map(x=>x.id===r.id?n:x):[...d.entries,n],n,r));
  }
  if(r?.roll&&uid!=='roll'){
    const result={...base,got:uid,gotName:nameOf(m)};
    return saveLoot(afterWeaponDrop(d.entries.map(x=>x.id===r.id?result:x),result,r));
  }
  if(r?.plan&&!confirm('要把「'+item+'」改成 '+(uid==='roll'?'Roll':nameOf(m))+'？'))return;
  const n=uid==='roll'?{...base,plan:'',planName:'',roll:true}:{...base,plan:uid,planName:nameOf(m),roll:false};
  return saveLoot(r?d.entries.map(x=>x.id===r.id?n:x):[...d.entries,n]);
}
const matrix=$('#lootMatrix');
const rollPicker=document.createElement('dialog');
rollPicker.className='loot-roll-picker';
rollPicker.setAttribute('aria-label','選擇 Roll 得主');
matrix.after(rollPicker);
let rollTarget=null;
function openRollPicker(b,r){
  if(rollPicker.open||lootUI.saving)return;
  const people=matrixMembers();
  if(!people.length){toast('沒有可選的團員。');return}
  const anchor=b.getBoundingClientRect();
  rollTarget={id:r.id,attr:b.dataset.matrixSlot,team:lootUI.team,tier:lootUI.tier};
  rollPicker.innerHTML='<div class="loot-stickers">'+people.map(m=>
    '<button type="button" class="loot-role-'+matrixRole(m)+'" data-roll-winner="'+esc(m.uid)+'">'+
    jav(m.job)+'<strong>'+esc(m.slot)+'</strong> '+esc(nameOf(m))+'</button>').join('')+'</div>';
  rollPicker.showModal();
  const size=rollPicker.getBoundingClientRect(),left=Math.min(anchor.left,innerWidth-size.width-8);
  const top=anchor.bottom+size.height+6<=innerHeight-8?anchor.bottom+6:anchor.top-size.height-6;
  rollPicker.style.left=Math.max(8,left)+'px';rollPicker.style.top=Math.max(8,top)+'px';
  rollPicker.querySelector('button')?.focus({preventScroll:true});
}
rollPicker.addEventListener('close',()=>{rollTarget=null});
rollPicker.addEventListener('click',async e=>{
  const b=e.target.closest('[data-roll-winner]');
  if(!b){
    const q=rollPicker.getBoundingClientRect();
    if(e.target===rollPicker&&(e.clientX<q.left||e.clientX>q.right||e.clientY<q.top||e.clientY>q.bottom))rollPicker.close();
    return;
  }
  if(lootUI.saving||!lootUI.data?.canEdit)return;
  const target=rollTarget;
  const r=lootUI.data.entries.find(r=>r.id===target?.id);
  if(!r?.roll||r.got||target.team!==lootUI.team||target.tier!==lootUI.tier||[r.week,r.floor,r.item].join('|')!==target.attr){
    rollPicker.close();toast('Roll 格已變更，請重新選一次。');return;
  }
  const uid=b.dataset.rollWinner;rollPicker.close();
  await matrixAssign(target.attr,uid);
});

const weaponQuestion=document.createElement('dialog');
weaponQuestion.className='loot-weapon-question';
weaponQuestion.setAttribute('aria-labelledby','lootWeaponQuestionTitle');
matrix.after(weaponQuestion);
let weaponAnswer=null,resolveWeapon=null;
function chooseWeaponMatch(uid,fallback,previous){
  if(resolveWeapon||weaponQuestion.open)return Promise.resolve(null);
  const person=matrixMembers().find(x=>x.uid===uid),job=person?.job||'';
  const name=lootName(uid,fallback);
  weaponAnswer=null;
  weaponQuestion.innerHTML='<h3 id="lootWeaponQuestionTitle">這把是團本用的職業嗎？</h3><p>'+esc(name)+(job?'・這場用 '+esc(job):'')+'</p>'+
    '<div class="loot-weapon-options"><button type="button" class="pri" data-weapon-answer="current">團本職業'+(job?'（'+esc(job)+'）':'')+'</button>'+
    '<button type="button" data-weapon-answer="other">其他職業</button><button type="button" data-weapon-answer="cancel">取消</button></div>'+
    (previous?'<p class="hint">目前：'+esc(weaponMatchText({weaponMatch:previous}))+'</p>':'');
  const result=new Promise(resolve=>{resolveWeapon=resolve});
  weaponQuestion.showModal();
  weaponQuestion.querySelector('[data-weapon-answer="cancel"]').focus({preventScroll:true});
  return result;
}
weaponQuestion.addEventListener('click',e=>{
  const b=e.target.closest('[data-weapon-answer]');if(!b)return;
  weaponAnswer=b.dataset.weaponAnswer==='cancel'?null:b.dataset.weaponAnswer;
  weaponQuestion.close();
});
weaponQuestion.addEventListener('close',()=>{
  const r=resolveWeapon;resolveWeapon=null;r?.(weaponAnswer);weaponAnswer=null;
});
const lootMime='application/x-raidnotes-loot',moveMime='application/x-raidnotes-loot-move';
const moveFrom=b=>({id:b.dataset.matrixMove,from:b.dataset.matrixSlot,team:lootUI.team,tier:lootUI.tier});
const moveStatus='選一格移入；有未領標籤的格子會互換。';
function lootSelectionLabel(){
  if(lootUI.move)return moveStatus;
  if(!lootUI.sticker)return '';
  const m=matrixMembers().find(x=>x.uid===lootUI.sticker);
  return '已選「'+(lootUI.sticker==='roll'?'Roll':m?m.slot+' '+nameOf(m):'團員')+'」，可連點多格。';
}
function paintLootSelection(){
  matrix.querySelectorAll('[data-loot-sticker]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.lootSticker===lootUI.sticker)));
  matrix.querySelectorAll('[data-matrix-move]').forEach(n=>n.closest('td').classList.toggle('moving-source',lootUI.move?.id===n.dataset.matrixMove));
  const stop=matrix.querySelector('[data-matrix-stop]');if(stop)stop.disabled=!lootUI.sticker&&!lootUI.move;
  const status=matrix.querySelector('.matrix-move-status');if(status)status.textContent=lootSelectionLabel();
}
function pickLootMove(move){lootUI.move=move;lootUI.sticker='';paintLootSelection()}
function queueMatrixAssign(attr,uid){
  if(!uid||!lootUI.data?.canEdit)return;
  lootUI.paintQueue.push({team:lootUI.team,tier:lootUI.tier,attr,uid});
  void drainMatrixPaint();
}
async function drainMatrixPaint(){
  if(lootUI.saving||lootUI.painting)return;
  lootUI.painting=true;
  try{
    while(lootUI.paintQueue.length){
      const job=lootUI.paintQueue.shift();
      if(job.team!==lootUI.team||job.tier!==lootUI.tier||!lootUI.data?.canEdit)continue;
      if(await matrixAssign(job.attr,job.uid)===false){lootUI.paintQueue.length=0;break}
    }
  }finally{lootUI.painting=false}
}
function lootCoords(attr){
  const [w,f,item]=String(attr||'').split('|'),week=+w,floor=+f;
  if(!Number.isInteger(week)||week<1||week>99||!matrixColumns()?.[floor-1]?.includes(item))return null;
  return {week,floor,item};
}
async function matrixMove(move,attr){
  const d=lootUI.data,to=lootCoords(attr);
  if(!d?.canEdit||lootUI.saving||!move||!to||move.team!==lootUI.team||move.tier!==lootUI.tier||move.from===attr)return;
  const a=d.entries.find(r=>r.id===move.id);
  if(!a||a.got||!(a.plan||a.roll)||[a.week,a.floor,a.item].join('|')!==move.from){toast('標籤已變更，請重新選一次。');pickLootMove(null);return}
  const b=matrixRecord(d.entries,to.week,to.floor,to.item);
  if(b?.got){toast('這格已領取，請選還沒領的格子。');return}
  const blocksBox=(r,cell)=>r?.plan&&weaponBox(cell)&&d.entries.some(x=>raidWeapon(x)&&x.got===r.plan);
  if(blocksBox(a,to)||blocksBox(b,a)){toast('已拿到直武的團員不能再分配武器箱。');return}
  const src={week:a.week,floor:a.floor,item:a.item,note:a.note||''};
  let moved={...a,...to,note:b?.note||''};
  if(directWeapon(moved)&&moved.plan){
    moved=await classifyDirectWeapon({...moved,got:moved.plan,gotName:moved.planName,plan:'',planName:'',roll:false},null);
    if(!moved||lootUI.data!==d)return;
  }
  const next=d.entries.filter(r=>r.id!==a.id&&r.id!==b?.id);
  next.push(moved);
  if(b?.plan||b?.roll)next.push({...b,...src});
  else if(src.note)next.push({...src,id:b?.id||crypto.randomUUID(),plan:'',planName:'',got:'',gotName:''});
  if(next.length>480){toast('分配表已滿，請先整理紀錄。');return}
  if(await saveLoot(afterWeaponDrop(next,moved,null))){pickLootMove(null);drawLootMatrix()}
}
const readyLoot=td=>td&&!td.classList.contains('claimed');
const clearLootTarget=()=>matrix.querySelectorAll('.drop-ready').forEach(x=>x.classList.remove('drop-ready'));
matrix.addEventListener('dragstart',e=>{
  const b=e.target.closest('[data-matrix-move],[data-loot-sticker]');
  if(!b||!lootUI.data?.canEdit||lootUI.saving)return;
  pickLootMove(null);
  if(b.dataset.matrixMove){e.dataTransfer.setData(moveMime,JSON.stringify(moveFrom(b)));e.dataTransfer.effectAllowed='move'}
  else {e.dataTransfer.setData(lootMime,b.dataset.lootSticker);e.dataTransfer.effectAllowed='copy'}
});
matrix.addEventListener('dragover',e=>{
  const td=e.target.closest('[data-loot-cell]'),types=e.dataTransfer.types;
  if(!types.includes(moveMime)&&!types.includes(lootMime))return;
  clearLootTarget();
  if(readyLoot(td)){e.preventDefault();e.dataTransfer.dropEffect=types.includes(moveMime)?'move':'copy';td.classList.add('drop-ready')}
});
matrix.addEventListener('dragleave',e=>{const td=e.target.closest('[data-loot-cell]');if(td&&!td.contains(e.relatedTarget))td.classList.remove('drop-ready')});
matrix.addEventListener('dragend',clearLootTarget);
matrix.addEventListener('drop',e=>{
  const td=e.target.closest('[data-loot-cell]'),types=e.dataTransfer.types;
  if(!td||(!types.includes(moveMime)&&!types.includes(lootMime)))return;
  e.preventDefault();clearLootTarget();
  if(types.includes(moveMime)){
    let move;try{move=JSON.parse(e.dataTransfer.getData(moveMime))}catch{return}
    void matrixMove(move,td.dataset.lootCell);
  }else queueMatrixAssign(td.dataset.lootCell,e.dataTransfer.getData(lootMime));
});
matrix.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&(lootUI.move||lootUI.sticker)){pickLootMove(null);return}
  const b=e.target.closest('[data-matrix-move]');
  if(b&&e.key.toLowerCase()==='m'&&lootUI.data?.canEdit&&!lootUI.saving){e.preventDefault();pickLootMove(moveFrom(b))}
});
let lootTouch=null,lootTouchTimer,lootIgnoreClick=null;
const stopLootTouch=()=>{clearTimeout(lootTouchTimer);lootTouch=null;clearLootTarget()};
matrix.addEventListener('touchstart',e=>{
  const b=e.target.closest('[data-matrix-move]'),t=e.touches[0];
  if(!b||e.touches.length!==1||!lootUI.data?.canEdit||lootUI.saving)return;
  stopLootTouch();
  lootTouch={move:moveFrom(b),x:t.clientX,y:t.clientY,armed:false};
  lootTouchTimer=setTimeout(()=>{if(lootTouch){lootTouch.armed=true;pickLootMove(lootTouch.move)}},360);
},{passive:true});
matrix.addEventListener('touchmove',e=>{
  const d=lootTouch,t=e.touches[0];if(!d||!t)return;
  if(!d.armed){if(Math.hypot(t.clientX-d.x,t.clientY-d.y)>9)stopLootTouch();return}
  if(e.cancelable)e.preventDefault();
  clearLootTarget();
  const td=document.elementFromPoint(t.clientX,t.clientY)?.closest('[data-loot-cell]');
  if(matrix.contains(td)&&readyLoot(td))td.classList.add('drop-ready');
},{passive:false});
matrix.addEventListener('touchend',e=>{
  const d=lootTouch,t=e.changedTouches[0];if(!d)return;
  stopLootTouch();if(!d.armed||!t)return;
  if(e.cancelable)e.preventDefault();
  lootIgnoreClick={id:d.move.id,until:Date.now()+500};
  const td=document.elementFromPoint(t.clientX,t.clientY)?.closest('[data-loot-cell]');
  if(matrix.contains(td)&&td.dataset.lootCell!==d.move.from)void matrixMove(d.move,td.dataset.lootCell);
  else if(!td&&Math.hypot(t.clientX-d.x,t.clientY-d.y)>9)pickLootMove(null);
});
matrix.addEventListener('touchcancel',()=>{if(lootTouch?.armed)pickLootMove(null);stopLootTouch()});
matrix.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b||!lootUI.data)return;
  if(b.dataset.matrixPage){lootUI.matrixPage=Math.max(0,Math.min(12,lootUI.matrixPage+Number(b.dataset.matrixPage)));drawLootMatrix();return}
  if(!lootUI.data.canEdit)return;
  if(lootIgnoreClick?.id&&lootIgnoreClick.id===b.dataset.matrixMove&&Date.now()<lootIgnoreClick.until)return;
  if(b.hasAttribute('data-matrix-stop')){pickLootMove(null);return}
  if(b.dataset.lootSticker){
    lootUI.move=null;
    lootUI.sticker=lootUI.sticker===b.dataset.lootSticker?'':b.dataset.lootSticker;
    paintLootSelection();
    return;
  }
  if(b.dataset.matrixSlot&&lootUI.sticker){queueMatrixAssign(b.dataset.matrixSlot,lootUI.sticker);return}
  if(lootUI.saving)return;
  if(b.dataset.matrixClear){
    const d=lootUI.data,r=d.entries.find(x=>x.id===b.dataset.matrixClear);
    if(lootUI.move?.id===r?.id)pickLootMove(null);
    if(r&&!r.got)await saveLoot(d.entries.flatMap(x=>x.id!==r.id?[x]:x.note?[{...x,plan:'',planName:'',roll:false}]:[]));
    return;
  }
  if(b.dataset.matrixSlot){
    const [w,f,item]=b.dataset.matrixSlot.split('|');
    if(lootUI.move){if(lootUI.move.from===b.dataset.matrixSlot)pickLootMove(null);else await matrixMove(lootUI.move,b.dataset.matrixSlot);return}
    const r=matrixRecord(lootUI.data.entries,+w,+f,item);
    if(r?.roll&&!r.got){openRollPicker(b,r);return}
    if(directWeapon(r)&&(r.got||r.plan)){
      const snapshot=lootUI.data,uid=r.got||r.plan;
      const n=await classifyDirectWeapon({...r,got:uid,gotName:lootName(uid,r.gotName||r.planName),plan:'',planName:'',roll:false},r,true);
      if(!n||lootUI.data!==snapshot||r.got&&r.weaponMatch===n.weaponMatch)return;
      await saveLoot(afterWeaponDrop(snapshot.entries.map(x=>x.id===r.id?n:x),n,r));return;
    }
    if(!r?.got&&!r?.plan){if(r)editLoot(r);else toast('先選上方的團員名牌，再點這一格。');return}
    const n={...r,got:r.got?'':r.plan,gotName:r.got?'':lootName(r.plan,r.planName)};
    await saveLoot(afterWeaponDrop(lootUI.data.entries.map(x=>x.id===r.id?n:x),n,r));return;
  }
  if(b.hasAttribute('data-matrix-suggest'))await matrixSuggest();
});
async function matrixSuggest(){
  const d=lootUI.data,cols=matrixColumns(),members=matrixMembers().filter(m=>['t','h','d'].includes(ROLE(m.slot)));
  if(!d?.canEdit||!cols||!members.length)return toast('還沒有可分配的正式站位。');
  const rows=d.entries.slice(),start=1+lootUI.matrixPage*8,end=Math.min(99,start+7),add=[];
  const given=(r,uid)=>(r.got||r.plan)===uid;
  for(let w=start;w<=end;w++)for(let f=1;f<=cols.length;f++)for(const item of cols[f-1]){
    if(item==='直武'||weaponUpgrade({floor:f,item})||matrixRecord(rows,w,f,item)||rows.length>=480)continue;
    if(item==='坐騎'){
      const r={id:crypto.randomUUID(),week:w,floor:f,item,plan:'',planName:'',note:'',got:'',gotName:'',roll:true};
      add.push(r);rows.push(r);continue;
    }
    const coffer=weaponBox({floor:f,item});
    const pool=coffer?rosterForWeapons().filter(m=>!rows.some(r=>(weaponBox(r)&&given(r,m.uid))||(raidWeapon(r)&&r.got===m.uid))):
      members.filter(m=>!rows.some(r=>r.floor===f&&r.item===item&&given(r,m.uid)));
    if(!pool.length)continue;
    const gear=r=>r.item!=='坐騎';
    const weight=m=>rows.filter(r=>given(r,m.uid)&&(item==='坐騎'?!gear(r):gear(r))).length;
    if(!coffer)pool.sort((a,b)=>weight(a)-weight(b)||(item==='坐騎'?0:Number(ROLE(b.slot)==='d')-Number(ROLE(a.slot)==='d'))||matrixRank(a)-matrixRank(b));
    const m=pool[0],r={id:crypto.randomUUID(),week:w,floor:f,item,plan:m.uid,planName:nameOf(m),note:'',got:'',gotName:''};
    add.push(r);rows.push(r);
  }
  // Schedule weapon coffers first so that a same-week coffer and ester do not go to the same player.
  const drug=cols[2].find(item=>weaponUpgrade({floor:3,item}));
  const firstDps=m=>/^D[12]$/.test(m.slot)?0:ROLE(m.slot)==='d'?1:2;
  const priority=[...members].sort((a,b)=>firstDps(a)-firstDps(b)||matrixRank(a)-matrixRank(b));
  if(drug)for(let w=start;w<=end&&rows.length<480;w++){
    if(matrixRecord(rows,w,3,drug))continue;
    const m=priority.find(m=>!rows.some(r=>(weaponUpgrade(r)&&given(r,m.uid))||
      (raidWeapon(r)&&r.got===m.uid)||(weaponBox(r)&&(r.got===m.uid||(r.week<=w&&r.plan===m.uid)))));
    if(!m)continue;
    const r={id:crypto.randomUUID(),week:w,floor:3,item:drug,plan:m.uid,planName:nameOf(m),note:'',got:'',gotName:''};
    add.push(r);rows.push(r);
  }
  if(!add.length)return toast('這 8 週沒有需要再排的空格。');
  if(!confirm('套用第 '+start+'～'+end+' 週的 '+add.length+' 筆建議？已有的分配不會改，也不會標記已領。'))return;
  await saveLoot(rows);
}
