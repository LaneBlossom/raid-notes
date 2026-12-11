const lootUI={team:'',tier:'m5',week:'all',floor:'all',member:'',data:null,load:0,edit:null,saving:false,sticker:'',matrixPage:0};
const lootTierByRaid=raid=>{const m=/^m(\d+)s$/.exec(raid||'');return m?(+m[1]<=4?'m1':+m[1]<=8?'m5':'m9'):'m5'};
const lootFloorName=(n,tier=lootUI.tier)=>'M'+(+tier.slice(1)+n-1)+'S';
const lootName=(uid,fallback='')=>{const m=team()?.members.find(x=>x.uid===uid);return m?nameOf(m):fallback||''};
const lootOption=(value,name,selected)=>`<option value="${esc(value)}"${String(value)===String(selected)?' selected':''}>${esc(name)}</option>`;
const lootKey=(tid,tier)=>'raid-notes-loot-demo:'+tid+':'+tier;
const lootFloorOptions=selected=>Array.from({length:4},(_,i)=>lootOption(i+1,lootFloorName(i+1),selected)).join('');
const lootPath=(tid,tier)=>'/api/teams/'+encodeURIComponent(tid)+'/loot/'+tier;
function loadLoot(){
  const {team:tid,tier}=lootUI,id=++lootUI.load;
  lootUI.data=null;$('#lootStatus').textContent='正在載入裝備分配…';$('#lootMatrix').innerHTML='';$('#lootList').innerHTML='';$('#lootAdd').hidden=true;$('#lootHistory').textContent='';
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
    <span class="loot-to"><small>預定給誰</small><span>${esc(lootName(r.plan,r.planName)||'未安排')}</span></span>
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
  }finally{lootUI.saving=false;$('#lootSave').disabled=false}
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
  const record={id:edit.id||crypto.randomUUID(),item,week:+$('#lootEntryWeek').value,floor:+$('#lootEntryFloor').value,
    plan,got,planName:plan?$('#lootPlan').selectedOptions[0]?.textContent||'':'',gotName:got?$('#lootGot').selectedOptions[0]?.textContent||'':'',
    note:$('#lootNote').value.trim()};
  if(edit.id&&!lootUI.data.entries.some(r=>r.id===edit.id)){$('#lootFormStatus').textContent='這筆紀錄已被移除，請關閉後重新新增。';return}
  const entries=edit.id?lootUI.data.entries.map(r=>r.id===edit.id?record:r):[...lootUI.data.entries,record];
  if(await saveLoot(entries))$('#lootDlg').close();
});

// First matrix template follows the four columns of the user's M5–M8 sheet.
const LOOT_MATRIX_M5=[
  ['項鍊','耳環','手鐲','戒指'],
  ['頭盔','手套','鞋子','硬化藥','神典石'],
  ['衣服','褲子','強化纖維','強化藥'],
  ['武器','直武','坐騎']
];
const matrixColumns=()=>lootUI.tier==='m5'?LOOT_MATRIX_M5:null;
const matrixMembers=()=>team()?.members||[];
function matrixRecord(rows,w,f,item){return rows.find(r=>r.week===w&&r.floor===f&&r.item===item)}
function drawLootMatrix(){
  const el=$('#lootMatrix'), cols=matrixColumns(),d=lootUI.data;
  if(!cols){el.innerHTML='<p class="hint">固定掉落格目前先提供 M5～M8。其他組別仍可新增掉落與查看詳細紀錄。</p>';return}
  const start=1+lootUI.matrixPage*8,end=Math.min(99,start+7);
  const track=(w,f,item)=>{
    const r=matrixRecord(d.entries,w,f,item), attr=w+'|'+f+'|'+item;
    const m=matrixMembers().find(m=>m.uid===(r?.got||r?.plan));
    const who=lootName(r?.got||r?.plan,r?.gotName||r?.planName)||'';
    const status=r?.got?'已領取':'預定';
    return '<td data-loot-cell="'+esc(attr)+'" class="'+(r?.got?'claimed':r?.plan?'planned':'')+'">'+
      (d.canEdit?'<button type="button" class="matrix-slot" data-matrix-slot="'+esc(attr)+'" title="'+esc(who?who+'・'+status:'第 '+w+' 週・'+item)+'" aria-label="'+esc('第 '+w+' 週 '+lootFloorName(f)+' '+item+(who?' '+who+' '+status:''))+'">'+
        (who?jav(m?.job)+esc(m?.slot||who):'—')+'</button>':(who?'<span title="'+esc(who+'・'+status)+'">'+jav(m?.job)+esc(m?.slot||who)+(r?.got?' ✓':'')+'</span>':'—'))+
      (d.canEdit&&r&&(r.plan||r.got)?'<button type="button" class="matrix-tick" data-matrix-check="'+esc(r.id)+'" aria-label="'+(r.got?'取消已領取':'標記已領取')+'" aria-pressed="'+!!r.got+'" title="'+(r.got?'取消已領取':'標記已領取')+'">'+(r.got?'✓':'○')+'</button>':'')+'</td>';
  };
  const left=el.querySelector('.loot-matrix-scroll')?.scrollLeft||0;
  el.innerHTML=(d.canEdit?'<p class="hint">拖團員名牌進物品格，或先點名牌再點格子。分配後點圓圈確認已領取。</p><div class="loot-stickers" role="group" aria-label="團員名牌">'+
    matrixMembers().map(m=>'<button type="button" draggable="true" data-loot-sticker="'+esc(m.uid)+'" aria-pressed="'+(lootUI.sticker===m.uid)+'">'+jav(m.job)+'<strong>'+esc(m.slot)+'</strong> '+esc(nameOf(m))+'</button>').join('')+'</div>':'')+
    '<div class="loot-matrix-pager"><button type="button" data-matrix-page="-1"'+(!lootUI.matrixPage?' disabled':'')+'>前 8 週</button><b>第 '+start+'～'+end+' 週</b><button type="button" data-matrix-page="1"'+(end>=99?' disabled':'')+'>後 8 週</button></div>'+
    '<div class="loot-matrix-scroll" tabindex="0" aria-label="逐週裝備表，可左右捲動"><table class="loot-matrix"><thead><tr><th rowspan="2" scope="col">週次</th>'+
    cols.map((items,i)=>'<th colspan="'+items.length+'" scope="colgroup">'+lootFloorName(i+1)+'</th>').join('')+
    '</tr><tr>'+cols.flat().map(item=>'<th scope="col">'+esc(item)+'</th>').join('')+'</tr></thead><tbody>'+
    Array.from({length:end-start+1},(_,i)=>{const w=start+i;return '<tr><th scope="row">第 '+w+' 週</th>'+cols.map((items,f)=>items.map(item=>track(w,f+1,item)).join('')).join('')+'</tr>'}).join('')+
    '</tbody><tfoot><tr><th scope="row">本頁已領</th>'+cols.map((items,f)=>items.map(item=>'<td>'+d.entries.filter(r=>r.got&&r.floor===f+1&&r.item===item&&r.week>=start&&r.week<=end).length+'</td>').join('')).join('')+'</tr></tfoot></table></div>';
  el.querySelector('.loot-matrix-scroll').scrollLeft=left;
}
async function matrixAssign(attr,uid){
  const [w,f,item]=attr.split('|'),week=Number(w),floor=Number(f);
  const d=lootUI.data,m=matrixMembers().find(m=>m.uid===uid);
  if(!d?.canEdit||!m||!Number.isInteger(week)||week<1||week>99||!matrixColumns()?.[floor-1]?.includes(item))return;
  const r=matrixRecord(d.entries,week,floor,item);
  if(r?.got){toast('這格已領取。要改預定人選，請先取消勾選或用詳細紀錄更正。');return}
  if(r?.plan===uid)return;
  if(r?.plan&&!confirm('把「'+item+'」改預定給 '+nameOf(m)+'？'))return;
  const n={...(r||{id:crypto.randomUUID(),week,floor,item,note:'',got:'',gotName:''}),plan:uid,planName:nameOf(m)};
  if(await saveLoot(r?d.entries.map(x=>x.id===r.id?n:x):[...d.entries,n])){lootUI.sticker='';drawLootMatrix()}
}
const matrix=$('#lootMatrix');
matrix.addEventListener('dragstart',e=>{
  const b=e.target.closest('[data-loot-sticker]');if(!b||!lootUI.data?.canEdit)return;
  e.dataTransfer.setData('application/x-raidnotes-loot',b.dataset.lootSticker);e.dataTransfer.effectAllowed='copy';
});
matrix.addEventListener('dragover',e=>{
  const td=e.target.closest('[data-loot-cell]');
  if(td&&e.dataTransfer.types.includes('application/x-raidnotes-loot')){e.preventDefault();e.dataTransfer.dropEffect='copy';td.classList.add('drop-ready')}
});
matrix.addEventListener('dragleave',e=>{const td=e.target.closest('[data-loot-cell]');if(td&&!td.contains(e.relatedTarget))td.classList.remove('drop-ready')});
matrix.addEventListener('dragend',()=>matrix.querySelectorAll('.drop-ready').forEach(x=>x.classList.remove('drop-ready')));
matrix.addEventListener('drop',e=>{
  const td=e.target.closest('[data-loot-cell]');if(!td)return;
  e.preventDefault();td.classList.remove('drop-ready');matrixAssign(td.dataset.lootCell,e.dataTransfer.getData('application/x-raidnotes-loot'));
});
matrix.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b||!lootUI.data)return;
  if(b.dataset.matrixPage){lootUI.matrixPage=Math.max(0,Math.min(12,lootUI.matrixPage+Number(b.dataset.matrixPage)));drawLootMatrix();return}
  if(!lootUI.data.canEdit||lootUI.saving)return;
  if(b.dataset.lootSticker){
    lootUI.sticker=lootUI.sticker===b.dataset.lootSticker?'':b.dataset.lootSticker;
    matrix.querySelectorAll('[data-loot-sticker]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.lootSticker===lootUI.sticker)));
    return;
  }
  if(b.dataset.matrixSlot){
    const [w,f,item]=b.dataset.matrixSlot.split('|');
    if(lootUI.sticker){matrixAssign(b.dataset.matrixSlot,lootUI.sticker);return}
    const r=matrixRecord(lootUI.data.entries,+w,+f,item);
    if(r)editLoot(r);else toast('先選上方的團員名牌，再點這一格。');
    return;
  }
  const r=lootUI.data.entries.find(r=>r.id===b.dataset.matrixCheck);
  if(!r)return;
  if(r.got&&!confirm('取消這筆「已領取」？預定人選會保留。'))return;
  const n={...r,got:r.got?'':r.plan,gotName:r.got?'':lootName(r.plan,r.planName)};
  if(n.got||r.got)await saveLoot(lootUI.data.entries.map(x=>x.id===r.id?n:x));
});
