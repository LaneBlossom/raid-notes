const lootUI={team:'',tier:'m5',week:'all',floor:'all',member:'',data:null,load:0,edit:null,saving:false,sticker:'',move:null,matrixPage:0,paintQueue:[],painting:false};
const lootTierByRaid=raid=>{const m=/^m(\d+)s$/.exec(raid||'');return m?(+m[1]<=4?'m1':+m[1]<=8?'m5':'m9'):'m5'};
const teamHasLoot=t=>!!t&&(raidOf(t.raid)?.cat==='零式'||['m1','m5','m9'].includes(t.savage?.tier));
const teamLootTier=t=>teamHasLoot(t)?t.savage?.tier||lootTierByRaid(t.raid):'';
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
  const target=teamLootTier(t);
  if(!target)return;
  if(lootUI.team!==db.cur||lootUI.raidTier!==target){
    Object.assign(lootUI,{team:db.cur,raidTier:target,tier:target,sticker:'',matrixPage:0,week:'all',floor:'all',member:''});
    $('#lootTier').value=lootUI.tier;loadLoot();return;
  }
  if(lootUI.data)drawLoot();
}
function drawLoot(){
  if(!lootUI.data||db.cur!==lootUI.team)return;
  if(PAGE==='bis'){renderBisPage();return}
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
async function saveLoot(entries, recommendation){
  const {team:tid,tier,data}=lootUI;
  if(!data?.canEdit||lootUI.saving)return false;
  lootUI.saving=true;$('#lootSave').disabled=true;
  try{
    let next;
    if(CLOUD)next=await api('PUT',lootPath(tid,tier),{revision:data.revision,entries,...(recommendation?{recommendation}:{})});
    else{
      next={revision:data.revision+1,entries,canEdit:true,recommendation:recommendation||data.recommendation};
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
const lootRoster=()=>matrixMembers().filter(m=>['t','h','d'].includes(ROLE(m.slot)));
const lootConfig=(d=lootUI.data)=>d?.recommendation||{firstClear:[null,null,null,null],teamDps:null,gains:{}};
const lootGainKey=(f,item)=>f+':'+item;
const lootDpsItem=item=>!['坐騎','直武'].includes(item);
const lootReady=(c,w,f)=>Number.isInteger(c.firstClear?.[f-1])&&w>=c.firstClear[f-1];
// Traditional Chinese gear planner references for the M5–M8 raid/tome gearing pool.
const LOOT_BIS_GUIDE='https://cycleapple.github.io/xiv-tc-battle-guide/savage/cruiser/gearing/';
const LOOT_M5_LEVELS={tome:750,augmented:760,raid:760,weapon:765};
const LOOT_BIS_SLOTS=['項鍊','耳環','手鐲','戒指','頭盔','手套','鞋子','衣服','褲子','武器'];
const LOOT_M5_BIS={"騎士":[["2.5・坦克通用","fQMqI2vj7nD8Lfxwh6fyonxyacuiZHrDd5H1a7ixwJcq0k7cUhWUHorrylP2F97pWiy","3132113311"]],"戰士":[["2.5・坦克通用","fQMqI2vj7nD8Lfxwh6fyonxyacuiZHrDd5H1a7ixwJcq0k7cUhWUHorrylP2F97pWiy","3132113311"]],"暗黑騎士":[["2.5・坦克通用","fQMqI2vj7nD8Lfxwh6fyonxyacuiZHrDd5H1a7ixwJcq0k7cUhWUHorrylP2F97pWiy","3132113311"]],"絕槍戰士":[["2.5・坦克通用","fQMqI2vj7nD8Lfxwh6fyonxyacuiZHrDd5H1a7ixwJcq0k7cUhWUHorrylP2F97pWiy","3132113311"]],"白魔法師":[["2.45・白魔／賢者","fEMbbszs5RiBTkc4dROCQKZbyrDeearZTFP4VSy6BJGyTZh23Zf4TnOyPbYjVfMjHCi","1312331131"],["2.4・4治療通用","fEMbbszs5RiEc84dAWHEPfQZ9yH6UnOJhjb0W3raOX56GoCrcyPEyKZqtbZbPJrd7YO","1332331131"]],"學者":[["2.31","gfXxzNnkiAgzVsPIrtMJ06d5Is4SqYnHvmsdcAdnzPUnLI0XZUg60OSljIS5U9WgMiy","1312131131"],["2.4・4治療通用","fEMbbszs5RiEc84dAWHEPfQZ9yH6UnOJhjb0W3raOX56GoCrcyPEyKZqtbZbPJrd7YO","1332331131"]],"占星術士":[["2.4・4治療通用","fEMbbszs5RiEc84dAWHEPfQZ9yH6UnOJhjb0W3raOX56GoCrcyPEyKZqtbZbPJrd7YO","1332331131"]],"賢者":[["2.45・白魔／賢者","fEMbbszs5RiBTkc4dROCQKZbyrDeearZTFP4VSy6BJGyTZh23Zf4TnOyPbYjVfMjHCi","1312331131"],["2.4・4治療通用","fEMbbszs5RiEc84dAWHEPfQZ9yH6UnOJhjb0W3raOX56GoCrcyPEyKZqtbZbPJrd7YO","1332331131"]],"武僧":[["1.94","fEMbblp2lOEu1WNzy0SoNgvoBBHPRoJ8pK9ChwrQU8yWRAbcxfCDjT8KRDButqNmBF8","1332311131"],["1.94","fEMbblp2lOEu2n9k7ogEz0fO57Uk4Nc5GH7I81fdpuiaYpJgApTMli2P1TxpC0r67Cq","1332311131"]],"龍騎士":[["2.5","fEMbblp2lOEtrOYWo4WDgtv71xcfQlwM9uMFmfN4xOHUPMeGjOM2ZDqoqxooa2Y4h0G","1312131311"]],"忍者":[["2.12","fEu1JnPkIQb1zM317o5w5Fee3IKX9UXg0ui3v9BfwIkppdDzqpywN6X1MpgwDwKjJ2q","1332331131"]],"武士":[["2.14","fEMbblp2lOEtrOYWo4WDgtv71xcgcvBjRZfnwltqh63gu2N8QYbbmmrt2tZUZnpGLgq","1312311131"],["2.17","fEMbblp2lOEtrOYWo4WDgttrndhVCR1EDaA3jBF7AiPHx4pVu56BsVo59hBip23QnL8","1312311131"]],"釤鐮客":[["2.5","fEMbblp2lOEtrOYWo4WDgtv71xcfQlwM9uMFmfN4xOHUPMeGjOM2ZDqoqxooa42LKB4","1312131311"]],"蝰蛇劍士":[["2.12","fEu1JnPkIQb1zM317o5w5Fee3IKX9UXg0ui3v9BfwIkppdDzqpywN6X1MpgwDxvXDBk","1332331131"],["2.08","fEu1JnPkIQb1zM317o5w5Fee3IKX9UXg0E74zGzefetd1DNhGRXkA05IujnUERtUTRY","1332331111"],["2.08","fEu1JnRZHE1FjaPKaIvAch1xrY7LzfYaAQ8p8kA3UyKnY1xCBqs3YrUuFBWMcR8gWxo","1332331131"]],"吟遊詩人":[["2.5","fEu1JnPkIQb1zM317o5w5Fee3IKX9UXftBL9ds6Cj5AscOO3fnF4kKEgU52BcEJt8si","1332131311"]],"機工士":[["2.5","fEu1JnPkIQb1zM317o5w5Fee3IKX9UXftBL9ds6Cj5AscOO3fnF4kKEgU52BcFgOSfs","1332131311"]],"舞者":[["2.5","fEu1JnPkIQb1zM317o5w5Fee3IKX9UXftBL9ds6Cj5AscOO3fnF4kKEgU52BcFEDPwS","1332131311"]],"黑魔法師":[["978/2.43","fQMqIgSHGXhqpKvJrXv7uuvc19z3rrr3cISytaxvnsSIxIB0GUWzBlbNXkauKD8t0zY","3112133311"],["3191/2.17","fED6o28wB8bWRC22p5eLHX1ZZLzLAPdb0zDSl0VTlgYvkmmTOCSu0LDaBHgwtlqVNq6","1332311131"]],"召喚師":[["2.48","fQMqIgSHGXhsa7YfVCdwlPHXLFYXlKVuYN6e1TPMIPgqzIBLXfuotZx4MaOl7QdIRmq","3112133311"]],"赤魔法師":[["2.5","fQMqIgSHGXhqpKvJrXv7uurQIvKpJjGH4JJIuaM9xKud87zYyIBdyCQVr8QAEtPVrCe","3112133311"],["2.48","fQMqIgSHGXhsa7YfVCdwlPHXLFYXlKVuYN6e1TPMIPgqzIBLXfuotZx4MaOl7QL4B9A","3112133311"]],"繪靈法師":[["2.5","fQMqIgSHGXhqpKvJrXv7uurQIvKpJjGH4JJIuaM9xKud87zYyIBdyCQVr8QAEuivN9w","3112133311"],["2.48","fQMqIgSHGXhsa7YfVCdwlPHXLFYXlKVuYN6e1TPMIPgqzIBLXfuotZx4MaOl7RdEWGS","3112133311"]]};
const LOOT_M5_PROG={"騎士":[["2.5","5lB2lXGyoxMeQYmUjAtTWWwJ6xuJhDq8JfYFTHFAlIDBFlPwBNpMAtRNdKUuhjKLkRwOiu1PdBVR1syXskWHnxGoSmi0S",[[750,1],[740,4],[740,4],[750,1,740,4],[740,4],[740,4],[740,4],[740,4],[740,4],[745,1]]],["2.5","diENrrTAgvzYxdSyGTnS9Wm1rwWndnK1uVPKyn05OtaOf55Jiv6VEqV26cnLwPS4LSHPnRTZemgGXADiKg0wDssS6D1KTl4q",[[740,4],[740,4],[740,4],[740,4,740,4],[740,4],[740,4],[740,4],[750,1],[740,4],[745,1]]]],"戰士":[["2.5","5lB2lXGyoxMeQYmUjAtTWWwJ6xuJhDq8JfYFTHFAlIDBFlPwBNpMAtRNdKUuhjKLkRwOiu1PdBVR1syXskWHnxGoSmi0S",[[750,1],[740,4],[740,4],[750,1,740,4],[740,4],[740,4],[740,4],[740,4],[740,4],[745,1]]],["2.5","diENrrTAgvzYxdSyGTnS9Wm1rwWndnK1uVPKyn05OtaOf55Jiv6VEqV26cnLwPS4LSHPnRTZemgGXADiKg0wDssS6D1KTl4q",[[740,4],[740,4],[740,4],[740,4,740,4],[740,4],[740,4],[740,4],[750,1],[740,4],[745,1]]]],"暗黑騎士":[["2.5","5lB2lXGyoxMeQYmUjAtTWWwJ6xuJhDq8JfYFTHFAlIDBFlPwBNpMAtRNdKUuhjKLkRwOiu1PdBVR1syXskWHnxGoSmi0S",[[750,1],[740,4],[740,4],[750,1,740,4],[740,4],[740,4],[740,4],[740,4],[740,4],[745,1]]],["2.5","diENrrTAgvzYxdSyGTnS9Wm1rwWndnK1uVPKyn05OtaOf55Jiv6VEqV26cnLwPS4LSHPnRTZemgGXADiKg0wDssS6D1KTl4q",[[740,4],[740,4],[740,4],[740,4,740,4],[740,4],[740,4],[740,4],[750,1],[740,4],[745,1]]]],"絕槍戰士":[["2.5","5lB2lXGyoxMeQYmUjAtTWWwJ6xuJhDq8JfYFTHFAlIDBFlPwBNpMAtRNdKUuhjKLkRwOiu1PdBVR1syXskWHnxGoSmi0S",[[750,1],[740,4],[740,4],[750,1,740,4],[740,4],[740,4],[740,4],[740,4],[740,4],[745,1]]],["2.5","diENrrTAgvzYxdSyGTnS9Wm1rwWndnK1uVPKyn05OtaOf55Jiv6VEqV26cnLwPS4LSHPnRTZemgGXADiKg0wDssS6D1KTl4q",[[740,4],[740,4],[740,4],[740,4,740,4],[740,4],[740,4],[740,4],[750,1],[740,4],[745,1]]]],"白魔法師":[["2.45","5EnlJRh5NIxiqe0IXUrIir6vT5WuEqqkmQoz7qy7NCeQYJlDQgN4peQJC6HcKWUujoVC5WuzQ54GBALPtcNk5DALdF9km",[[740,4],[750,1],[740,4],[740,4,740,4],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]],["2.4","1Jj0MrZ4e8NXeDyeFIhktXpU6lcLnuSqNPlXod0YuV42guyEgBgPfymMdbVkZTaxqV5C0nCjkmSdzj9pCEvhRs5DE",[[740,4],[750,1],[740,4],[740,4,740,15],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]]],"學者":[["2.31","1ORwXcYoL64d4ySgIh6EjQufvdlNlstPoNEWZiEWUIukFveNGZMvMsYCDTKdHUyyjKKAiZ8aZagDzFs5hbPKrDbUa",[[740,4],[750,1],[740,4],[740,4,740,15],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]],["2.4","1Jj0MrZ4e8NXeDyeFIhktXpU6lcLnuSqNPlXod0YuV42guyEgBgPfymMdbVkZTaxqV5C0nCjkmSdzj9pCEvhRs5DE",[[740,4],[750,1],[740,4],[740,4,740,15],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]]],"占星術士":[["2.4","1Jj0MrZ4e8NXeDyeFIhktXpU6lcLnuSqNPlXod0YuV42guyEgBgPfymMdbVkZTaxqV5C0nCjkmSdzj9pCEvhRs5DE",[[740,4],[750,1],[740,4],[740,4,740,15],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]]],"賢者":[["2.45","5EnlJRh5NIxiqe0IXUrIir6vT5WuEqqkmQoz7qy7NCeQYJlDQgN4peQJC6HcKWUujoVC5WuzQ54GBALPtcNk5DALdF9km",[[740,4],[750,1],[740,4],[740,4,740,4],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]],["2.4","1Jj0MrZ4e8NXeDyeFIhktXpU6lcLnuSqNPlXod0YuV42guyEgBgPfymMdbVkZTaxqV5C0nCjkmSdzj9pCEvhRs5DE",[[740,4],[750,1],[740,4],[740,4,740,15],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]]],"武僧":[["1.94","dS01MMJR4MvHmXW65RZyA0jAjpny23qVzs6PSRNxTUrEVpBCbK0J9SAAB0p6P0aoQfWV5T8I4KMicdDbTvVEtNjQbkU3TR0u",[[740,4],[740,4],[740,4],[740,4,740,4],[740,4],[740,4],[740,4],[740,4],[750,1],[745,1]]],["1.94","dS01MMJR4TDVKuYBSk3cM8xh8XmyuDVZxUEirkNzI2VYNwGh028ifhoOL9vrPp682VmCHyV4Dowu3tF7zEn6M0cS8QwbewOe",[[740,4],[740,4],[740,4],[750,1,740,4],[740,4],[740,4],[740,4],[740,4],[740,4],[760,3]]]],"龍騎士":[["2.5","2qqchvKjPeZX7YBI9oGAD0pSWrTNcYCgVojbNWLuTgZBk5kAKg809wOzKnebbD3bWcpwvbyA3jJvXR5sY1oUfYK1bM",[[740,4],[750,1],[740,4],[740,4,750,1],[740,4],[740,4],[740,1],[740,4],[740,4],[745,1]]],["2.5","5v4rdlNnJgrprR1VH10u2MmNumCkOJhXYFM48AomPqKVLSac0ZJiuexnzVchhIQ3EUMhMgM2JYmkqQ02jdELki4I9jw5w",[[740,4],[750,1],[740,4],[740,4,740,4],[740,4],[740,4],[740,1],[740,4],[740,4],[760,3]]]],"忍者":[["2.12","1ApIKAg3GXoTQc9sNKUfabEX7hfaYiQFzpbK7jLVgpJt9ph6b1y3KjacagyTJ1o7IJB4HsNMhqlBQnN91f5NIWwCe",[[740,15],[750,1],[750,1],[740,4,740,4],[740,4],[740,4],[740,4],[740,4],[740,4],[745,1]]],["2.12","3WKwJJwSVgUgc1SoeIy46IgaoyN6ZKDzh6huIJAJ3T6aJJCWMxsRaxIBGJJlf2Qb7u60DQSied3hKQ83FyFgq3YxOGga",[[740,15],[750,1],[740,4],[740,4,740,4],[740,4],[740,4],[740,4],[740,4],[740,4],[760,3]]]],"武士":[["2.14","dGdCrefeAgQVvcymc7DBy2SFUQocqGef699JASXlknOtblbstAfepsAWTIGdlbdU2R94xlvlAS4jGiQYXSjBVHDFmFblNr9k",[[740,4],[740,4],[740,4],[740,4,740,4],[740,4],[740,4],[740,4],[740,4],[750,1],[745,1]]],["2.14","f0kESjIPrOmv02DcjDG2LE1IQuPfmw3q6FcClAV2Q3YSOYVyivtWXohbgYfVeNVbNU9Cw6ltug2OkF75izrKALD1K9w3YL4i",[[740,4],[740,4],[740,4],[740,4,750,1],[740,4],[740,4],[740,4],[740,4],[740,4],[760,3]]]],"釤鐮客":[["2.5","2qqchvKjPeZX7YBI9oGAD0pSWrTNcYCgVojbNWLuTgZBk5kAKg809wOzKnebbD3bWcpwvbyA3jJvXR5sY1oUh3ruMa",[[740,4],[750,1],[740,4],[740,4,750,1],[740,4],[740,4],[740,1],[740,4],[740,4],[745,1]]],["2.5","5v4rdlNnJgrprR1VH10u2MmNumCkOJhXYFM48AomPqKVLSac0ZJiuexnzVchhIQ3EUMhMgM2JYmkqQ02jdELki4Je0ZFU",[[740,4],[750,1],[740,4],[740,4,740,4],[740,4],[740,4],[740,1],[740,4],[740,4],[760,3]]]],"蝰蛇劍士":[["2.12","1ApIKAg3GXoTQc9sNKUfabEX7hfaYiQFzpbK7jLVgpJt9ph6b1y3KjacagyTJ1o7IJB4HsNMhqlBQnN91f5OuArb8",[[740,15],[750,1],[750,1],[740,4,740,4],[740,4],[740,4],[740,4],[740,4],[740,4],[745,1]]],["2.12","3WKwJJwSVgUgc1SoeIy46IgaoyN6ZKDzh6huIJAJ3T6aJJCWMxsRaxIBGJJlf2Qb7u60DQSied3hKQ83FyFgq3ZjsAP4",[[740,15],[750,1],[740,4],[740,4,740,4],[740,4],[740,4],[740,4],[740,4],[740,4],[760,3]]],["2.08","5lB2lXGypAUdWixGPWDXgp1YhVOQNVMuQsXUOGfpHiAEvEIpebh1qTeVvNSOdtVIPYLU1CXaksjKu1vq9ihl50VCkWk4C",[[740,4],[750,1],[750,1],[740,4,740,4],[740,4],[740,4],[740,4],[740,4],[740,4],[745,1]]],["2.08","diENrrTAjfKbYZKe8C2vWnT7706w5CIUc5hnnv8pEkPfJGILoEiDqDBhrCOphA2bwinJ1CIhDkiyKqg2j05HPwQKhPzpLDIy",[[740,4],[750,1],[740,4],[740,4,740,4],[740,4],[740,4],[740,4],[740,4],[740,4],[760,3]]]],"吟遊詩人":[["2.5","1N3FJth7L1lneHBrDU48a6uehSvK87DzILHdIvRS04c6upBmccN9ZqVaOVznEPCrhxzdlGHKVlwZY9JCei6qbeLh8",[[740,15],[750,1],[740,4],[740,4,750,1],[740,4],[740,4],[740,4],[740,4],[740,4],[745,1]]]],"機工士":[["2.5","1N3FJth7L1lneHBrDU48a6uehSvK87DzILHdIvRS04c6upBmccN9ZqVaOVznEPCrhxzdlGHKVlwZY9JCei6qIAv4i",[[740,15],[750,1],[740,4],[740,4,750,1],[740,4],[740,4],[740,4],[740,4],[740,4],[745,1]]]],"舞者":[["2.5","1N3FJth7L1lneHBrDU48a6uehSvK87DzILHdIvRS04c6upBmccN9ZqVaOVznEPCrhxzdlGHKVlwZY9JCei6r6pslI",[[740,15],[750,1],[740,4],[740,4,750,1],[740,4],[740,4],[740,4],[740,4],[740,4],[745,1]]]],"黑魔法師":[["1068/2.42","5lB2lXGyqHkuRaYZrrJooTu7C5JzYQkqnSTBvn7a5wipV3je9jWX6f82AOrjj7MCXgw2k05Ozp7endKjBy1ZK9QlGpPPg",[[750,1],[740,4],[740,4],[740,4,740,4],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]],["3096/2.18","2gXeTdjhe0dYrOayTbEtXEk8gWjbeOp7vOzoFO23rgjjTULeCxMHyKwyyEOpCOTAnQC4u7kmdWQbGOEIu1YpGr3K9g",[[740,4],[740,4],[750,1],[740,4,740,4],[750,1],[740,4],[740,4],[740,1],[740,4],[745,1]]]],"召喚師":[["2.48","5lB2lXGyqHkuRaYZrrJooTu7C5JzYQkqnSTBvn7a5wipV3je9jWX6f82AOrjj7MCXgw2k05Ozp7endKjBy1ZK9QlLbdIu",[[750,1],[740,4],[740,4],[740,4,740,4],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]]],"赤魔法師":[["2.5","5lB2lXGyqHkuRaYZrrJooTu7C5JzYQkqnSTBvn7a5wipV3je9jWX6f82AO7AG73XXyP0ewog5d1d6PePha1ZYkj57rb6u",[[750,1],[740,4],[740,4],[740,4,740,4],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]],["2.48","5lB2lXGyqHkuRaYZrrJooTu7C5JzYQkqnSTBvn7a5wipV3je9jWX6f82AOrjj7MCXgw2k05Ozp7endKjBy1ZK9QmiwXvE",[[750,1],[740,4],[740,4],[740,4,740,4],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]]],"繪靈法師":[["2.5","5lB2lXGyqHkuRaYZrrJooTu7C5JzYQkqnSTBvn7a5wipV3je9jWX6f82AO7AG73XXyP0ewog5d1d6PePha1ZYkj5A1wDM",[[750,1],[740,4],[740,4],[740,4,740,4],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]],["2.48","5lB2lXGyqHkuRaYZrrJooTu7C5JzYQkqnSTBvn7a5wipV3je9jWX6f82AOrjj7MCXgw2k05Ozp7endKjBy1ZK9QmL7j2W",[[750,1],[740,4],[740,4],[740,4,740,4],[740,4],[750,1],[740,4],[740,4],[740,4],[745,1]]]]};
const teamBuildKey=tid=>'rn.bis.team-return:'+tid;
// 實穿 stored by 存回固定團: bis-compare.html (a new tab) writes localStorage; bis-check.html (same tab) writes sessionStorage.
function teamReturn(tid){
  for(const s of [()=>localStorage,()=>sessionStorage]){try{const row=JSON.parse(s().getItem(teamBuildKey(tid))||'null');if(row)return row;}catch{}}
  return null;
}
function clearTeamReturn(tid){for(const s of [()=>localStorage,()=>sessionStorage]){try{s().removeItem(teamBuildKey(tid));}catch{}}}
// The compare tab stores 實穿 while this tab stays open: show 同步 N 件到本團 right away (storage event), or when this
// tab is shown again; redraw only when what is waiting changed.
let teamReturnSig=null;
function followTeamReturn(){const tid=lootUI.team;if(!tid)return;const sig=JSON.stringify(teamReturn(tid));if(sig!==teamReturnSig&&lootUI.data)drawLoot();}
window.addEventListener('storage',e=>{if(lootUI.team&&(e.key===null||e.key===teamBuildKey(lootUI.team)))followTeamReturn();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')followTeamReturn();});
const bisJobCode=job=>BIS_TW_JOB_CODES[Object.keys(LOOT_M5_BIS).indexOf(job)];
function indexedBisGear(job,chosen){
  const code=bisJobCode(job),list=BIS_TW_MELDS[chosen?.[1]],shared=BIS_TW_SHARED_WEAPONS[chosen?.[1]+'|'+code];
  if(!list||!code)return [];
  const keys=[[41759,41772],[41758,41771],[41760,41773],[41768,41781],[41769,41782],[41761,41774],[41757,41770]];
  return list.map((raw,i)=>{
    const [id,m]=shared&&i<2?shared[i]:raw;
    const slot=i===0?0:i===1?6:i<=6?i-1:code==='PLD'?i:i-1;
    return id&&(i!==1||code==='PLD')?[slot,id,(m||[]).map(([s,g])=>keys[s]?.[g-11]||0),null,'']:null;
  });
}
function teamGoalQuery(job,index){
 const set=LOOT_M5_BIS[job]?.[index],p=indexedBisGear(job,set).filter(Boolean);
 return p.length===(bisJobCode(job)==='PLD'?12:11)?JSON.stringify(p):'';
}
function ownGearingParams(tid){
 return {teamGear:tid,...(!CLOUD?{demo:1,...(tid==='t-gear-demo'?{gearDemo:1}:{})}:{})};
}
function teamBuildURL(build,extra={}){
  const u=new URL(bisCheckHref('m5',''),location.href);
  u.searchParams.set('job',build.j);
  for(const [k,v] of Object.entries(extra))u.searchParams.set(k,v);
  const s=JSON.stringify(build), b=Array.from(new TextEncoder().encode(s),c=>String.fromCharCode(c)).join('');
  u.hash='rn-bis='+btoa(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return u.href;
}
function lootCandidateParts(job,variant,item){
  const picked=LOOT_M5_BIS[job]?.[variant],i=LOOT_BIS_SLOTS.indexOf(item),list=indexedBisGear(job,picked);
  if(i<0)return [];
  return (BIS_EQUIP_INDICES[i]||[]).map(i=>list[i]).filter(row=>row&&[1,2].includes(BIS_TW_ITEMS[row[1]]?.[4]));
}
function ownCurrentBuild(m,c){
  const row=c.builds?.[m.uid];
  return row?.job===m.job&&row.build?.j===bisJobCode(m.job)?row.build:null;
}
function lootTryLink(m,c,item){
  const build=ownCurrentBuild(m,c),v=lootProfile(m,c);
  const picked=LOOT_M5_BIS[m.job]?.[v],list=indexedBisGear(m.job,picked),i=LOOT_BIS_SLOTS.indexOf(item);
  const link=rows=>teamBuildURL(build,{lootTrial:JSON.stringify(rows),teamGoal:teamGoalQuery(m.job,v),...(m.uid===db.me.id?{...ownGearingParams(lootUI.team),ownLoot:1}:{} )});
  let target=lootCandidateParts(m.job,v,item);
  if(i<0){
    const indices=item==='硬化藥'?[7,8,9,10,11]:item==='強化纖維'?[2,3,4,5,6]:[];
    target=indices.map(i=>list[i]).filter(row=>row&&BIS_TW_ITEMS[row[1]]?.[4]===3&&
      build?.p.some(r=>r[0]===row[0]&&BIS_TW_ITEMS[r[1]]?.[1]===750&&BIS_TW_ITEMS[row[1]][0]==='改良型'+BIS_TW_ITEMS[r[1]][0]));
    return build&&target.length?target.map(r=>'<a href="'+esc(link([r]))+'" target="_blank" rel="noopener noreferrer" title="'+esc(BIS_TW_ITEMS[r[1]][0])+'">試穿 '+esc(BIS_TW_ITEMS[r[1]][0].replace(/^改良型王國傳奇/,''))+' ↗</a>').join(' · '):'';
  }
  return build&&target.length?'<a href="'+esc(link(target))+'" target="_blank" rel="noopener noreferrer">試穿比較 ↗</a>':'';
}
function lootBis(job,item,variant=0){
  const slot=LOOT_BIS_SLOTS.indexOf(item),set=LOOT_M5_BIS[job]?.[variant];
  if(slot<0)return {kind:'material',label:'依強化目標'};
  if(!set)return {kind:'unknown',label:'尚未核對'};
  const [speed,code,sources]=set,source=sources[slot],kind=source==='3'?'tome':'raid';
  return {kind,tome:source!=='1',label:source==='2'?'零式＋強化神典石各一':kind==='raid'?'零式 BiS':'強化神典石 BiS',
    speed,url:'https://cycleapple.github.io/xiv-tc-gear/?s='+code};
}
const lootProfile=(m,c)=>{const p=c.profiles?.[m.uid];return p?.job===m.job&&LOOT_M5_BIS[m.job]?.[p.variant]?p.variant:0};
function lootCandidates(rows,w,f,item,config,includeAll=false){
  const estimates=config.gains?.[lootGainKey(f,item)]||{};
  const occupants=rows.filter(r=>r.week<=w||r.got);
  const record=matrixRecord(rows,w,f,item);
  return lootRoster().map(m=>{
    const own=occupants.filter(r=>(r.got||r.plan)===m.uid&&r.id!==record?.id);
    const same=rows.some(r=>r.id!==record?.id&&r.floor===f&&r.item===item&&(r.got||r.plan)===m.uid);
    const hasBox=rows.some(r=>r.id!==record?.id&&weaponBox(r)&&(r.got||r.plan)===m.uid);
    const hasCurrent=own.some(raidWeapon);
    const blocked=weaponBox({floor:f,item})?(hasBox||hasCurrent):weaponUpgrade({floor:f,item})?
      (same||hasCurrent||own.some(weaponBox)):same;
    const estimate=estimates[m.uid];
    // An estimate entered for a former job does not follow the member to a new job.
    const variant=lootProfile(m,config);
    const gain=estimate&&estimate.job===(m.job||'')&&(estimate.variant??0)===variant?estimate.dps:null;
    const bis=lootBis(m.job,item,variant);
    const current=lootUI.tier==='m5'?ownCurrentBuild(m,config):null;
    const ids=lootCandidateParts(m.job,variant,item).map(r=>r[1]);
    const owned=!!ids.length&&ids.every(id=>current?.p.some(r=>r[1]===id));
    const picked=config.profiles?.[m.uid]?.job===m.job;
    return {m,blocked:blocked||owned,owned,gain,bis,picked};
  }).filter(x=>includeAll||(!x.blocked&&x.gain>0&&['raid','material'].includes(x.bis.kind)))
    .sort((a,b)=>Number(a.blocked)-Number(b.blocked)||Number(!['raid','material'].includes(a.bis.kind))-Number(!['raid','material'].includes(b.bis.kind))||(b.gain??-1)-(a.gain??-1)||matrixRank(a.m)-matrixRank(b.m));
}
const rosterForWeapons=()=>lootCandidates([],1,4,'武器',lootConfig(),true).map(x=>x.m);
function afterWeaponDrop(rows,record,old){
  if(lootUI.tier!=='m5'||!raidWeapon(record)||(raidWeapon(old)&&record.got===old.got&&record.week===old.week))return rows;
  const upcoming=rows.filter(r=>weaponBox(r)&&r.week>=record.week&&r.plan&&!r.got&&!r.roll).sort((a,b)=>a.week-b.week);
  if(!upcoming.some(r=>r.plan===record.got))return rows;
  const blocked=new Set(rows.flatMap(r=>weaponBox(r)?[r.got||(r.week<record.week?r.plan:'')]:raidWeapon(r)?[r.got]:[]).filter(Boolean));
  const names=new Map(rosterForWeapons().map(m=>[m.uid,nameOf(m)]));
  const queue=[];
  for(const uid of [...upcoming.map(r=>r.plan),...lootCandidates(rows,record.week,4,'武器',lootConfig()).map(x=>x.m.uid)]){if(!blocked.has(uid)&&names.has(uid)&&!queue.includes(uid))queue.push(uid)}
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
    if(!r&&!lootReady(lootConfig(d),w,f))tip+='・未到首通週，不會推薦';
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
  const bookReady=d.canEdit?lootRoster().filter(m=>lootBookAdvice(m,d.entries,lootConfig(d)).some(x=>x.ready)).length:0;
  el.innerHTML=(d.canEdit?'<p class="hint">拖曳標籤分配，或先選上方一張再連點多格。已放的標籤能再拖到別格；手機可長按後點目的格。點格內標籤標記已領，小 × 移除未領標籤。</p><p class="matrix-move-status" role="status">'+esc(lootSelectionLabel())+'</p><div class="loot-stickers" role="group" aria-label="成員標籤">'+
    members.map(m=>'<button type="button" draggable="true" class="loot-role-'+matrixRole(m)+'" data-loot-sticker="'+esc(m.uid)+'" aria-pressed="'+(lootUI.sticker===m.uid)+'">'+jav(m.job)+'<strong>'+esc(m.slot)+'</strong> '+esc(nameOf(m))+'</button>').join('')+'<button type="button" draggable="true" class="loot-roll" data-loot-sticker="roll" aria-pressed="'+(lootUI.sticker==='roll')+'">Roll</button><button type="button" data-matrix-stop aria-keyshortcuts="Escape"'+(!lootUI.sticker&&!lootUI.move?' disabled':'')+'>取消選取</button></div><div class="loot-suggest"><button type="button" data-loot-config>通關週次與團隊 DPS</button><button type="button" data-loot-books>斷章兌換'+(bookReady?' <b class="loot-books-badge">'+bookReady+' 人可換</b>':'')+'</button><button type="button" class="pri" data-matrix-suggest>套用建議分配</button><small>先設定首通週；點空格比較候選人。只填有增傷資料的空格，不動已排或已領。</small></div>':'')+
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
  weaponQuestion.innerHTML='<h3 id="lootWeaponQuestionTitle">這把是團本用的職業嗎？</h3><p>'+esc(name)+(job?'・這場用 '+esc(JN(job)):'')+'</p>'+
    '<div class="loot-weapon-options"><button type="button" class="pri" data-weapon-answer="current">團本職業'+(job?'（'+esc(JN(job))+'）':'')+'</button>'+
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
  if(b.hasAttribute('data-loot-config')){openLootEstimate();return}
  if(b.hasAttribute('data-loot-books')){openLootBooks();return}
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
    if(!r?.got&&!r?.plan){if(lootDpsItem(item))openLootEstimate({w:+w,f:+f,item});else if(r)editLoot(r);else toast('先選上方的團員名牌，再點這一格。');return}
    const n={...r,got:r.got?'':r.plan,gotName:r.got?'':lootName(r.plan,r.planName)};
    await saveLoot(afterWeaponDrop(lootUI.data.entries.map(x=>x.id===r.id?n:x),n,r));return;
  }
  if(b.hasAttribute('data-matrix-suggest'))await matrixSuggest();
});
// One small preview for the selected item; no guessed percentages when loadouts are unknown.
const lootEstimateDialog=document.createElement('dialog');
lootEstimateDialog.className='loot-weapon-question loot-estimate-dialog';
lootEstimateDialog.setAttribute('aria-labelledby','lootEstimateTitle');
matrix.after(lootEstimateDialog);
let lootEstimateTarget=null;
const lootPct=(gain,teamDps)=>!teamDps||gain==null?'未估算':gain===0?'0%':gain/teamDps<.0001?'< 0.01%':'+'+(gain/teamDps*100).toFixed(2)+'%';
function openLootEstimate(target=null){
  const d=lootUI.data,c=lootConfig(d);
  if(!d?.canEdit||lootEstimateDialog.open)return;
  lootEstimateTarget={target,team:lootUI.team,tier:lootUI.tier,revision:d.revision};
  const field=(name,val,label,min,max,step=1)=>'<input name="'+esc(name)+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+(val??'')+'" aria-label="'+esc(label)+'" inputmode="decimal">';
  const base='<label>全隊基準 DPS '+field('teamDps',c.teamDps,'全隊基準 DPS',1,1000000,.01)+'</label>';
  let body;
  if(target){
    const {w,f,item}=target;
    const candidates=lootCandidates(d.entries,w,f,item,c,true);
    body='<p class="hint">'+(lootReady(c,w,f)?'':'尚未到這層的首通週，不會自動分配。')+
      '依各團員的畢業目標；神典石部位不當作零式畢業需求。</p>'+base+
      '<div class="loot-estimate-scroll"><table><thead><tr><th>隊員／職業</th><th>部位 BiS</th><th>個人增加 DPS</th><th>全隊提升</th></tr></thead><tbody>'+
      candidates.map(({m,gain,blocked,bis,owned,picked})=>'<tr><th scope="row">'+esc(nameOf(m))+'<small>'+esc(m.job?JN(m.job):'未設定職業')+'</small></th><td>'+(bis.url?'<a href="'+esc(bis.url)+'" target="_blank" rel="noopener noreferrer" title="'+esc('繁中配裝器・'+bis.speed)+'">'+esc(bis.label)+'</a>':esc(bis.label))+(picked?'':' <small>預設基準</small>')+(lootTryLink(m,c,item)?'<small>'+lootTryLink(m,c,item)+'</small>':'')+'</td><td>'+
        (owned?'已穿目標裝':blocked?'已排或已有同類升級':!['raid','material'].includes(bis.kind)?'—':field('gain:'+m.uid,gain,nameOf(m)+' 個人增加 DPS',0,100000,.01))+
        '</td><td data-loot-pct>'+esc(blocked||!['raid','material'].includes(bis.kind)?'不列入':lootPct(gain,c.teamDps))+'</td></tr>').join('')+
      '</tbody></table></div><small>全隊提升＝個人增加 DPS ÷ 全隊基準 DPS。可填模擬換裝前後的差；不知道就留白。強化素材請用實際要強化的那件裝估算。</small>';
  }else{
    body='<p class="hint">填各層第一次打通的週次。留白代表還沒通關，不會先占裝。</p><div class="loot-estimate-floors">'+
      Array.from({length:4},(_,i)=>'<label>'+lootFloorName(i+1)+' '+field('floor:'+i,c.firstClear?.[i],lootFloorName(i+1)+' 首通週',1,99)+'</label>').join('')+
      '</div>'+base+'<p class="hint">全隊基準 DPS 可用同一場戰鬥的總 DPS。未填仍可比較增加多少 DPS，但不顯示百分比。</p>';
  }
  lootEstimateDialog.innerHTML='<form><h3 id="lootEstimateTitle">'+esc(target?('第 '+target.w+' 週・'+lootFloorName(target.f)+' '+target.item):'首通週與全隊基準')+
    '</h3>'+body+'<div class="loot-weapon-options"><button type="submit" class="pri">儲存</button><button type="button" data-estimate-close>關閉</button></div></form>';
  lootEstimateDialog.showModal();
}
lootEstimateDialog.addEventListener('click',e=>{
  if(e.target.closest('[data-estimate-close]'))lootEstimateDialog.close();
});
lootEstimateDialog.addEventListener('input',()=>{
  const total=lootEstimateDialog.querySelector('[name="teamDps"]');
  const candidates=[...lootEstimateDialog.querySelectorAll('tbody tr')].filter(tr=>tr.querySelector('input'));
  for(const tr of candidates){
    const input=tr.querySelector('input');
    tr.querySelector('[data-loot-pct]').textContent=lootPct(input.value!==''&&input.validity.valid?input.valueAsNumber:null,total.validity.valid?total.valueAsNumber:null);
  }
  const best=Math.max(0,...candidates.map(tr=>+(tr.querySelector('input').value)||0));
  for(const tr of candidates)tr.classList.toggle('loot-estimate-best',best>0&&+tr.querySelector('input').value===best);
});
lootEstimateDialog.addEventListener('submit',async e=>{
  e.preventDefault();
  const d=lootUI.data,x=lootEstimateTarget;
  if(!x||!d?.canEdit||x.team!==lootUI.team||x.tier!==lootUI.tier||x.revision!==d.revision||lootUI.saving)return;
  const form=e.target,read=k=>{const input=form.elements.namedItem(k);return input?.value!==''&&input?.validity.valid?input.valueAsNumber:null};
  const current=lootConfig(d),config={...current,teamDps:read('teamDps')};
  if(x.target){
    const key=lootGainKey(x.target.f,x.target.item),gains={...current.gains?.[key]};
    for(const {m,blocked,bis} of lootCandidates(d.entries,x.target.w,x.target.f,x.target.item,current,true)){
      if(blocked||!['raid','material'].includes(bis.kind))continue;
      const dps=read('gain:'+m.uid);
      if(dps==null)delete gains[m.uid];else gains[m.uid]={job:m.job||'',variant:lootProfile(m,current),dps};
    }
    config.gains={...current.gains,[key]:gains};
  }else config.firstClear=Array.from({length:4},(_,i)=>read('floor:'+i));
  if(await saveLoot(d.entries,config))lootEstimateDialog.close();
});
const LOOT_BOOK_TYPES=[
  {id:'fiber',name:'防具纖維',stock:'page3',page:3,cost:4,slots:['衣服','褲子','頭盔','手套','鞋子']},
  {id:'glaze',name:'飾品硬化藥',stock:'page2',page:2,cost:3,slots:['項鍊','耳環','手鐲','戒指']},
  {id:'weapon',name:'武器強化藥',stock:'page3',page:3,cost:4,slots:['武器']}
];
const lootBookDialog=document.createElement('dialog');
lootBookDialog.className='loot-weapon-question loot-estimate-dialog loot-book-dialog';
lootBookDialog.setAttribute('aria-labelledby','lootBooksTitle');
matrix.after(lootBookDialog);
let lootBookTarget=null;
function lootBookSlots(person,rows,policy,config){
  const job=person.job||'';
  const finished=rows.some(r=>r.got===person.uid&&(weaponBox(r)||raidWeapon(r)));
  return LOOT_BOOK_TYPES.filter(x=>x.id!=='weapon'||(policy==='weapon-ok'&&!finished)).map(type=>{
    const slots=type.slots.filter(item=>item==='武器'||lootBis(job,item,lootProfile(person,config)).tome);
    return {...type,slots};
  });
}
function lootBookAdvice(person,rows,config){
  const record=config.books?.[person.uid]||{},policy=config.bookPolicy||'fiber';
  return lootBookSlots(person,rows,policy,config).map(type=>{
    const balance=record[type.stock],known=Number.isInteger(balance);
    const candidates=type.slots.filter(item=>record.job===person.job&&Object.hasOwn(record.owned||{},item))
      .map(item=>({item,gain:(record.variant??0)===lootProfile(person,config)?record.owned[item]:null})).sort((a,b)=>(b.gain??-1)-(a.gain??-1));
    const positive=candidates.filter(x=>x.gain>0),unknown=candidates.filter(x=>x.gain===null);
    return {...type,balance,known,ready:known&&balance>=type.cost,
      best:positive[0]||null,unknown};
  });
}
function lootBookSummary(m,d,c){
  const a=lootBookAdvice(m,d.entries,c);
  return a.filter(x=>x.ready).map(x=>x.name+'：'+(x.best?'已比較部位先升'+x.best.item:x.unknown.length?'可升 '+x.unknown.map(z=>z.item).join('／')+'，尚無增傷比較':'可兌換，沒有已登記的強化目標')).join('；');
}
function openLootBooks(){
  const d=lootUI.data;
  if(!d?.canEdit||!lootRoster().length||lootBookDialog.open)return;
  lootBookTarget={team:lootUI.team,tier:lootUI.tier,revision:d.revision,config:structuredClone(lootConfig(d)),uid:lootRoster()[0].uid};
  drawLootBooks();
  lootBookDialog.showModal();
}
function drawLootBooks(){
  const {config:c,uid}=lootBookTarget,d=lootUI.data,people=lootRoster(),m=people.find(x=>x.uid===uid);
  const r=c.books?.[uid]||{},slots=lootBookSlots(m,d.entries,c.bookPolicy||'fiber',c);
  const saved=item=>r.job===m.job&&Object.hasOwn(r.owned||{},item);
  const amount=(name,value,label,max,step=1,min=0)=>'<input type="number" name="'+esc(name)+'" value="'+(value??'')+'" min="'+min+'" max="'+max+'" step="'+step+'" inputmode="decimal" aria-label="'+esc(label)+'">';
  lootBookDialog.innerHTML='<form><h3 id="lootBooksTitle">這週可以換什麼？</h3>'+
    '<label>本團第 3 頁用途 <select name="bookPolicy">'+lootOption('fiber','留給防具纖維，不推薦武器藥',c.bookPolicy||'fiber')+lootOption('weapon-ok','防具纖維或武器藥',c.bookPolicy)+'</select></label>'+
    '<div class="loot-books-ready" aria-live="polite"></div>'+
    '<label>隊員 <select name="bookMember">'+people.map(x=>lootOption(x.uid,nameOf(x)+'・'+(x.job?JN(x.job):'未填職業'),uid)).join('')+'</select></label>'+
    '<div class="loot-estimate-floors"><label>第 2 頁餘額 '+amount('page2',r.page2,'第 2 頁斷章餘額',999)+'</label><label>第 3 頁餘額 '+amount('page3',r.page3,'第 3 頁斷章餘額',999)+'</label></div>'+
    '<p class="hint">填實際剩餘本數，留白不是 0。勾選手上有、還沒強化的當版神典石裝；想比較順序可填換裝增加的 DPS。</p>'+
    '<div class="loot-estimate-scroll">'+slots.map(t=>'<fieldset><legend>'+esc(t.name+'｜第 '+t.page+' 頁 ×'+t.cost)+'</legend>'+
      (t.slots.length?t.slots.map(item=>'<div class="loot-book-slot"><label><input type="checkbox" name="'+esc('owned:'+item)+'"'+(saved(item)?' checked':'')+'>'+esc(item)+'</label>'+
      amount('gain:'+item,saved(item)&&(r.variant??0)===lootProfile(m,c)?r.owned[item]:null,item+'預估 DPS 增加',100000,.01)+'</div>').join(''):'<small>這職業沒有已核對的部位。</small>')+
      '</fieldset>').join('')+'</div>'+
    '<small>同一本斷章不能重複花。7.3 防具纖維／飾品硬化藥也能用狩獵戰利品或古錢換，可先留斷章。<br>'+
    '<a href="https://www.ffxiv.com.tw/web/special/patchnote_log/patch_7.2_notes.html" target="_blank" rel="noopener noreferrer">斷章兌換</a>・<a href="https://www.ffxiv.com.tw/web/special/patchnote_log/patch_7.3_notes.html" target="_blank" rel="noopener noreferrer">7.3 替代管道</a></small>'+
    '<div class="loot-weapon-options"><button type="submit" class="pri">儲存</button><button type="button" data-books-close>關閉</button></div></form>';
  updateLootBooksSummary();
}
function recordLootBookForm(readPolicy=true){
  const x=lootBookTarget,form=lootBookDialog.querySelector('form');
  if(!x||!form)return;
  const c=x.config,m=lootRoster().find(p=>p.uid===x.uid);
  if(!m)return;
  const read=n=>{const input=form.elements.namedItem(n);return input?.value!==''&&input?.validity.valid?input.valueAsNumber:null};
  const previous=c.books?.[x.uid];
  const owned={...(previous?.job===m.job?previous.owned:{})};
  for(const input of form.querySelectorAll('input[type="checkbox"]')){
    const item=input.name.slice(6);
    if(input.checked)owned[item]=read('gain:'+item);
    else delete owned[item];
  }
  c.books={...c.books,[x.uid]:{job:m.job||'',variant:lootProfile(m,c),page2:read('page2'),page3:read('page3'),owned}};
  if(readPolicy)c.bookPolicy=form.elements.namedItem('bookPolicy').value;
}
function updateLootBooksSummary(){
  const c=lootBookTarget.config,d=lootUI.data,ready=lootRoster().flatMap(m=>{
    const summary=lootBookSummary(m,d,c);return summary?['<li><b>'+esc(nameOf(m))+'</b> '+esc(summary)+'</li>']:[];
  });
  lootBookDialog.querySelector('.loot-books-ready').innerHTML=ready.length?'<ul>'+ready.join('')+'</ul>':'<p class="hint">還沒有已登記、可兌換的斷章餘額。</p>';
}
lootBookDialog.addEventListener('input',e=>{
  const n=e.target.name||'';
  if(n==='bookPolicy'||n==='bookMember')return;
  recordLootBookForm();updateLootBooksSummary();
});
lootBookDialog.addEventListener('change',e=>{
  const n=e.target.name;
  if(n!=='bookMember'&&n!=='bookPolicy')return;
  recordLootBookForm();
  if(n==='bookMember')lootBookTarget.uid=e.target.value;
  drawLootBooks();
});
lootBookDialog.addEventListener('click',e=>{if(e.target.closest('[data-books-close]'))lootBookDialog.close()});
lootBookDialog.addEventListener('submit',async e=>{
  e.preventDefault();
  const d=lootUI.data,x=lootBookTarget;
  if(!x||!d?.canEdit||x.team!==lootUI.team||x.tier!==lootUI.tier||x.revision!==d.revision||lootUI.saving)return;
  recordLootBookForm();
  if(await saveLoot(d.entries,x.config))lootBookDialog.close();
});
function lootRecommendations(d,start,end,cols){
  const c=lootConfig(d),rows=d.entries.slice(),add=[];
  const put=(w,f,item)=>{
    if(!lootReady(c,w,f)||item==='直武'||matrixRecord(rows,w,f,item)||rows.length>=480)return;
    const eligible=lootCandidates(rows,w,f,item,c,true).filter(x=>!x.blocked&&x.picked&&x.bis.kind==='raid');
    const m=item==='坐騎'?null:lootCandidates(rows,w,f,item,c)[0]?.m||(eligible.length===1?eligible[0].m:null);
    if(!m&&item!=='坐騎')return;
    const r={id:crypto.randomUUID(),week:w,floor:f,item,plan:m?.uid||'',planName:m?nameOf(m):'',note:'',got:'',gotName:'',...(!m?{roll:true}:{})};
    add.push(r);rows.push(r);
  };
  for(let w=start;w<=end;w++){
    // Reserve this week's coffer before considering the alternative tome weapon upgrade.
    for(const item of cols[3])put(w,4,item);
    for(let f=1;f<4;f++)for(const item of cols[f-1])put(w,f,item);
  }
  return {rows,add};
}
async function matrixSuggest(){
  const d=lootUI.data,cols=matrixColumns();
  if(!d?.canEdit||!cols||!lootRoster().length)return toast('還沒有可分配的正式站位。');
  if(!lootConfig(d).firstClear?.some(w=>Number.isInteger(w))){openLootEstimate();return}
  const start=1+lootUI.matrixPage*8,end=Math.min(99,start+7);
  const {rows,add}=lootRecommendations(d,start,end,cols);
  if(!add.length)return toast('這 8 週沒有可推薦的空格。可點空格填寫增傷估算。');
  if(!confirm('套用第 '+start+'～'+end+' 週的 '+add.length+' 筆建議？已排與已領的分配不會改。'))return;
  await saveLoot(rows);
}

// Only explicitly version-checked sets are offered; do not redirect to a later live-patch set.
const BIS_RAID_REFERENCE={
  m1:{label:'繁中高難攻略・輕量級配裝',href:'https://cycleapple.github.io/xiv-tc-battle-guide/savage/light/gearing/'},
  ucob:{忍者:{label:'忍者・無發光武器',href:'https://etro.gg/gearset/fb4a1090-3fa8-4980-b58b-0cf7926a3c10'}},
  uwu:{忍者:{label:'忍者・無發光武器',href:'https://etro.gg/gearset/55fa7f84-f900-4d26-81a7-e9483c71a220'}},
  tea:{
    忍者:{label:'忍者・無發光武器',href:'https://etro.gg/gearset/f1dd990d-bf0d-4c24-91e2-7f1d0819696f',
      relic:'https://etro.gg/gearset/cbdfa82d-dafd-419b-9413-870f14849998'},
    舞者:{label:'舞者・絕亞同步配裝',href:'https://www.thebalanceffxiv.com/jobs/ranged/dancer/faq/#what-is-bis-for-old-ultimate-fights',syncPlan:{
      min:595,gcd:'2.50',stats:'暴擊 ＋ 信念或直擊',
      weapon:'義武最終階段（i535）',points:'暴擊 184／信念 184／直擊 99／技速 0',
      alternative:'手上有 i665 曼武：選暴擊、信念為主，直擊為第三屬性。沒有光武：用 i595 以上、原生帶暴擊＋信念或直擊的武器先打。'
    }}
  },
  dsr:{忍者:{label:'忍者・6.55 配裝',href:'https://etro.gg/gearset/5914d3fa-14eb-494c-92be-5e05e12e08d9'}},
  top:{忍者:{label:'忍者・6.55 配裝',href:'https://etro.gg/gearset/9f28fd54-55fe-4814-aee1-f19e419d95d0'}},
  fru:{忍者:{label:'忍者・7.3 配裝',href:'https://xivgear.app/?page=sl%7C5ff3583f-d784-4249-9e6d-2819e5e7b35f'}}
};
const bisScope=t=>t?(teamLootTier(t)||raidOf(t.raid)?.id||'unset'):'m5';
const bisCheckHref=(scope,job)=>{
  const code=bisJobCode(job);
  return 'bis-compare.html?duty='+encodeURIComponent(scope==='m5'?'cruiser':scope)+(code?'&job='+encodeURIComponent(code):'');
};
const bisCheckLink=(scope,job)=>'<a class="pri" href="'+esc(bisCheckHref(scope,job))+'">逐格比較這個職業的配裝 →</a>';

const teamHasBis=t=>!!t&&(bisScope(t)==='m5'||!!BIS_RAID_REFERENCE[bisScope(t)]?.href||
  Object.values(BIS_RAID_REFERENCE[bisScope(t)]||{}).some(x=>!!x?.href));
const bisCoveredJobs=sources=>Object.keys(sources||{}).filter(j=>!!sources[j]?.href);
const BIS_NIN_SOURCE='https://www.thebalanceffxiv.com/jobs/melee/ninja/best-in-slot/';
// 繁中服 version: assemble.py writes it here from the BiS data (bis-check.html dutyConfig.tc.patch, the value bis-core reads
// as TC_PATCH), so this page and the BiS pages show one number; the patch notes page of that version, as on the BiS pages.
const BIS_TC_PATCH='7.3';
const BIS_TW_PATCH='<a href="https://www.ffxiv.com.tw/web/special/dawntrail/patch_'+BIS_TC_PATCH.replace('.','_')+'/" target="_blank" rel="noopener noreferrer">繁中服目前版本：'+BIS_TC_PATCH+'</a>';
const BIS_TEA_SYNC_RULE='https://www.thebalanceffxiv.com/jobs/melee/dragoon/best-in-slot/#tea-bis';
const bisSourceLink=(url,label)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'">'+esc(label)+' ↗</a>';
function renderBisSynced(scope,job,source){
  if(scope!=='tea')return '';
  const rule='<p class="hint">Lv.80／裝等 475 同步。被降裝等的裝備不計魔晶石；恰好不被壓裝等的舊裝請依原配裝表比對。</p>';
  if(!source.syncPlan)return '<div class="bis-sync"><div><h2>防具與飾品</h2><p>同部位、同步後數值相同就可替換。一般 i595 以上的裝備可壓滿兩條原生副屬性；仍要照這套的部位屬性和 GCD 比對。</p></div>'+
    (source.relic?'<div><h2>武器</h2><p><b>首選：</b>依 '+bisSourceLink(source.relic,'義武配裝與配點')+'。<br><b>沒有義武：</b>看下方無光武方案；未通關可先用原作者建議的 Asphodelos 武器。</p></div>':'')+'</div>'+rule;
  const p=source.syncPlan;
  return '<div class="bis-sync"><div><h2>'+esc(JN(job))+'・防具與飾品</h2><p><b>i'+p.min+' 以上</b> ・目標 GCD <b>'+esc(p.gcd)+'</b></p>'+
    '<p>頭、身、手、腿、腳和飾品：選原生 <b>'+esc(p.stats)+'</b>。同部位同步後數值一樣就能換，不必為了名字重刷。</p></div>'+
    '<div><h2>武器</h2><p><b>首選：</b>'+esc(p.weapon)+'<br>'+esc(p.points)+'</p><p><b>替代：</b>'+esc(p.alternative)+'</p></div></div>'+rule+
    '<p><a href="bis-quick.html?duty=tea">放一張截圖，看該換哪件 →</a></p><p class="hint">參考來源：'+bisSourceLink(source.href,'The Balance 舞者')+' ・ '+bisSourceLink(BIS_TEA_SYNC_RULE,'i595 同步門檻')+'</p>';
}
const bisView={job:'',phase:'end',variant:0,weekPage:0,roster:null,team:'',showNames:false,showMelds:false};
const bisPanel=$('#bisPanel');
if(bisPanel){const match=location.hash.match(/^#t=([\w-]+)$/);if(match&&db.teams[match[1]])db.cur=match[1]}
const bisPlanLabel=(job,i,list)=>{const once=list.filter(x=>x[0]===list[i][0]).length===1;
  return (job==='黑魔法師'&&list===LOOT_M5_BIS[job]?(i?'高詠速・':'通用・'):'')+
    list[i][0]+(once?'':'（方案 '+(i+1)+'）');
};
const BIS_EQUIP_INDICES=[[8],[7],[9],[10,11],[2],[4],[6],[3],[5],[0,1]];
const BIS_MATERIA_STATS=['暴擊','直擊','信念','技能速度','詠唱速度','堅韌','信仰'];
const BIS_MATERIA_NAMES=['武略','神眼','雄略','戰技','詠唱','剛柔','信力'];
const BIS_MATERIA_GRADES={11:['拾壹型',18],12:['拾貳型',54]};
const bisLevel=(name,ilvl)=>name+'（品級 '+ilvl+'）';
const bisProgSource=(ilvl,acq)=>{
  const {tome,augmented}=LOOT_M5_LEVELS;
  return acq===4?'製作裝':ilvl===740?'普通團本':ilvl===745?'極本武器':ilvl===tome?'當版神典石裝':ilvl===augmented&&acq===3?'強化神典石裝':'其他';
};
function bisTip(main,tip,cls,w){
  const id='bis-tip-'+w;
  return '<span class="bis-tip-box"><button type="button" class="bis-tip '+cls+'" aria-describedby="'+id+
    '" aria-expanded="false" data-bis-tip>'+esc(main)+'</button><span class="bis-tooltip" role="tooltip" id="'+id+'">'+esc(tip)+'</span></span>';
}
function bisEquipmentName(i,slot,phase){
  const [,level,,,acquisition]=BIS_TW_ITEMS[i];
  if(phase==='prog')return bisLevel(bisProgSource(level,acquisition),level);
  if(slot===9)return bisLevel('零式武器',level);
  return bisLevel(acquisition===3?'強化神典石裝':'零式裝',level);
}
function bisGearPart(slot,k,entry,phase){
  const [id,melds]=entry,meta=BIS_TW_ITEMS[id];
  if(!meta)return '';
  const [name,,safe]=meta, desc=bisEquipmentName(id,slot,phase);
  const kind=name.startsWith('天選冠軍')?'bis-raid':'';
  const key=slot+'-'+k;
  let extra='';
  if(bisView.showMelds){
    if(melds===null)extra='<small class="bis-meld-note">共用配裝未列此職的武器鑲嵌</small>';
    else if(!melds.length)extra='<small class="bis-meld-note">'+(safe?'這套未配置魔晶石':'沒有魔晶石洞')+'</small>';
    else extra='<div class="bis-melds">'+melds.map(([stat,grade],j)=>{
      const [suffix,value]=BIS_MATERIA_GRADES[grade],over=j>=safe,kind=over?'禁斷':'安全洞';
      return bisTip(BIS_MATERIA_STATS[stat]+' +'+value,kind+'・'+BIS_MATERIA_NAMES[stat]+'魔晶石'+suffix+'（第 '+grade+' 階）',over?'bis-overmeld':'bis-safe-meld',key+'-meld-'+j);
    }).join('')+'</div>';
  }
  const sub=BIS_EQUIP_INDICES[slot].length>1?(slot===3?(k===0?'左戒・':'右戒・'):k===1?'盾牌・':''):'';
  return '<div class="bis-part">'+bisTip(sub+desc,name+'・'+desc,'bis-item-label '+kind,key)+
    (bisView.showNames?'<small class="bis-item-full">'+esc(name)+'</small>':'')+extra+'</div>';
}
function bisPieceDetails(activeJob,chosen,phase,slot){
  const key=chosen[1],items=BIS_TW_MELDS[key];
  const jobCode=BIS_TW_JOB_CODES[Object.keys(LOOT_M5_BIS).indexOf(activeJob)];
  const shared=BIS_TW_SHARED_WEAPONS[key+'|'+jobCode],idx=BIS_EQUIP_INDICES[slot];
  if(!items)return '';
  return idx.map((j,k)=>bisGearPart(slot,k,shared&&j<2?shared[j]:items[j],phase)).join('');
}
let profileSaving=false;
function myTeamGear(mine,d,c,teamHash){
 if(!mine||!LOOT_M5_BIS[mine.job]?.length)return '<p class="hint">在團隊設定出戰職業後，就能選自己的畢業目標。</p>';
 const code=bisJobCode(mine.job),tid=db.cur,build=ownCurrentBuild(mine,c),profile=c.profiles?.[mine.uid],variant=profile?.job===mine.job&&LOOT_M5_BIS[mine.job]?.[profile.variant]?profile.variant:null;
 let pending=null;
 const row=teamReturn(tid);teamReturnSig=JSON.stringify(row);if(row?.d==='cruiser'&&row.j===code&&row.p?.length)pending=row;
 // 配裝比較 opens in a new tab, so this page (and the team's state in it) stays where it was.
 const check='bis-compare.html?'+new URLSearchParams({duty:'cruiser',job:code,teamGear:tid,...(variant!==null?{teamGoal:teamGoalQuery(mine.job,variant)}:{})});
 return '<section class="bis-self-plan"><h3>我的出戰配裝</h3><form id="bisSelfForm"><label>畢業目標 <select name="goal">'+
  lootOption('','尚未選擇',variant??'')+LOOT_M5_BIS[mine.job].map((_,i)=>lootOption(i,bisPlanLabel(mine.job,i,LOOT_M5_BIS[mine.job]),variant??'')).join('')+
  '</select></label> <button type="submit" class="pri">儲存目標</button></form><div class="bis-controls"><a href="'+esc(check)+'" target="_blank" rel="noopener">在逐格比較編輯我的實穿 ↗</a>'+
  (pending?'<button type="button" data-bis-share-worn>同步 '+pending.p.length+' 件到本團</button>':'')+
  (build?'<small>本團已同步 '+build.p.length+' 件</small> <button type="button" data-bis-revoke-worn>取消分享</button>':'')+
  '</div>'+ (pending?'<small>只有這個團隊的成員看得到。</small>':'')+'<p role="status" id="bisSelfStatus"></p></section>';
}
async function writeMyGear({variant=null,mode='goal'}={}){
 const mine=lootRoster().find(m=>m.uid===db.me.id),d=lootUI.data,tid=lootUI.team;
 if(!d||!mine||profileSaving)return;
 const body={job:mine.job,variant,revision:d.revision};
 if(mode==='share'){
   body.build=teamReturn(tid);
   if(body.build?.j!==bisJobCode(mine.job)||!body.build.p?.length)return;
 }else if(mode==='revoke')body.build=null;
 profileSaving=true;
 try{
  let next;
  if(CLOUD)next=await api('PUT','/api/teams/'+encodeURIComponent(tid)+'/loot-profile/m5',body);
  else{
    const c=lootConfig(d),profiles={...c.profiles},builds={...c.builds};
    if(variant!==null)profiles[mine.uid]={job:mine.job,variant};
    if(mode==='share')builds[mine.uid]={job:mine.job,build:body.build};
    if(mode==='revoke')delete builds[mine.uid];
    next={...d,revision:d.revision+1,recommendation:{...c,profiles,builds}};
    localStorage.setItem(lootKey(tid,'m5'),JSON.stringify(next));
  }
  if(mode==='share')clearTeamReturn(tid);
  if(lootUI.team===tid){lootUI.data=next;bisView.roster=null;drawLoot();}
  toast(mode==='goal'?'已儲存畢業目標':mode==='share'?'已同步實穿到本團':'已取消分享實穿',true);
 }catch(err){if(err.status===409&&lootUI.team===tid)loadLoot();toast(err.message||'更新配裝失敗');}
 finally{profileSaving=false;}
}
bisPanel?.addEventListener('submit',e=>{
 if(e.target.id!=='bisSelfForm')return;
 e.preventDefault();
 const v=e.target.elements.goal.value;
 if(v==='')return toast('先選一套畢業目標。');
 void writeMyGear({variant:Number(v)});
});
function renderBisPage(){
  if(!bisPanel)return;
  const t=team(),tid=t?db.cur:'',tier=teamLootTier(t),raid=raidOf(t?.raid);
  const scope=bisScope(t),hasBis=!t||teamHasBis(t);
  const changed=bisView.team!==tid||bisView.scope!==scope;
  if(changed){
    Object.assign(bisView,{team:tid,scope,job:'',phase:'end',variant:0,weekPage:0,roster:null});
    if(t&&scope==='m5'){
      Object.assign(lootUI,{team:tid,tier:'m5',sticker:'',matrixPage:0,week:'all',floor:'all',member:''});
      $('#lootTier').value='m5';loadLoot();
      if(!CLOUD)return; // demo load is synchronous and already rendered
    }else{lootUI.load++;lootUI.data=null}
  }
  const teamHash=t?'#t='+encodeURIComponent(tid):'';
  const schedTab=(view,label,icon)=>'<a data-bis-nav href="'+esc('sched.html?view='+view+(CLOUD?'':'&demo')+(db.cur==='t-gear-demo'?'&gearDemo=1':'')+teamHash)+'"><i class="ic ic-'+icon+'" aria-hidden="true"></i> '+label+'</a>';
  const tabs='<nav class="vtabs'+(tier?'':' no-loot')+(hasBis?'':' no-bis')+'" aria-label="固定團分頁">'+schedTab('week','週顯示','users')+
    schedTab('month','月顯示','cal')+(tier?schedTab('loot','裝備分配','book'):'')+
    (hasBis?'<a aria-current="page" href="'+esc('bis.html'+(CLOUD?'':'?demo'+(db.cur==='t-gear-demo'?'&gearDemo=1':''))+teamHash)+'"><i class="ic ic-book" aria-hidden="true"></i> 本團配裝</a>':'')+'</nav>';
  if(!hasBis){bisPanel.innerHTML=tabs+'<p class="hint">這個副本尚無已收錄配裝，請回團隊週表。</p>';return}
  const teamOptions=Object.entries(db.teams||{}).filter(([,x])=>teamHasBis(x)).map(([id,x])=>lootOption(id,x.name,tid)).join('');
  const teamSelect=teamOptions?'<label>團隊 <select id="bisTeam">'+lootOption('','不顯示團隊',tid)+teamOptions+'</select></label>':'';
  const d=lootUI.data,c=lootConfig(d),people=lootRoster();
  const mine=people.find(m=>m.uid===db.me.id);
  const job=bisView.job||mine?.job||prof().main||'武士';
  const activeJob=LOOT_M5_BIS[job]?job:'武士';
  const jobOptions=Object.keys(LOOT_M5_BIS).map(j=>lootOption(j,JN(j),activeJob)).join('');
  if(scope!=='m5'){
    const title=tier?tierText(tier):raid?raid.name:'尚未設定副本';
    bisPanel.innerHTML=tabs+'<h1>本團配裝</h1><p class="hint bis-patch">'+BIS_TW_PATCH+' ・ <strong>適用副本：'+esc(title)+'</strong></p>'+
      '<section class="bis-card"><div class="bis-controls">'+teamSelect+'<label>職業 <select id="bisJob">'+jobOptions+'</select></label>'+
      '</div><p>'+bisCheckLink(scope,activeJob)+'</p>'+
      '<p class="hint">帶入目前副本與職業。可套用參考配裝、試穿替代裝備，或比較自己的同步後數值。</p></section>';
    return;
  }
  const list=(bisView.phase==='end'?LOOT_M5_BIS:LOOT_M5_PROG)[activeJob]||[];
  const variant=bisView.job?bisView.variant:mine?.job===activeJob?lootProfile(mine,c):0;
  const index=list[variant]?variant:0,chosen=list[index];
  const draft=bisView.roster||c.profiles||{};
  const slotOrder=[9,4,7,5,8,6,1,0,2,3];
  const plans=(lo,hi)=>{
    if(!d)return '讀取團隊分配中…';
    const {add}=lootRecommendations(d,lo,hi,LOOT_MATRIX_M5);
    const q=[...d.entries,...add].filter(r=>r.week>=lo&&r.week<=hi&&(r.got||r.plan||r.roll));
    if(!q.length)return '這幾週還沒有可列出的安排。先在裝備分配設定首通週並填增傷估算。';
    return Array.from({length:hi-lo+1},(_,i)=>{const w=lo+i;
      const a=q.filter(r=>r.week===w).sort((a,b)=>a.floor-b.floor);
      return a.length?'<li><b>第 '+w+' 週</b><ul>'+a.map(r=>{
        const isNew=add.includes(r),p=people.find(m=>m.uid===(r.got||r.plan));
        const est=isNew&&p?c.gains?.[lootGainKey(r.floor,r.item)]?.[p.uid]?.dps:null;
        return '<li>'+esc(lootFloorName(r.floor,'m5')+' '+r.item)+'・'+esc(lootName(r.got||r.plan,r.gotName||r.planName)||(r.roll?'Roll':'未定'))+
          ' <small>'+esc(r.got?'已領':isNew?(est>0&&c.teamDps?'建議 '+lootPct(est,c.teamDps):'建議'):'已排')+'</small></li>';
      }).join('')+'</ul></li>':'';
    }).join('').replace(/^/,'<ul class="bis-plan">')+'</ul>';
  };
  const first=1+bisView.weekPage*8,last=Math.min(99,first+7);
  bisPanel.innerHTML=tabs+'<h1>本團配裝</h1>'+
    '<p class="hint bis-patch">'+BIS_TW_PATCH+' ・ <strong>配裝適用：中重量級零式（M5～M8）</strong><br>本頁沿用該層 7.2 的零式／神典石配裝；不適用於 M9～M12。</p>'+
    '<div class="bis-layout"><section class="bis-card"><h2>職業配裝</h2><div class="bis-controls">'+
    '<label>職業 <select id="bisJob">'+jobOptions+'</select></label><label>階段 <select id="bisPhase">'+
    lootOption('end','畢業 BiS',bisView.phase)+lootOption('prog','開荒過渡',bisView.phase)+'</select></label>'+
    '<label>GCD／套裝 <select id="bisVariant">'+list.map((_,i)=>lootOption(i,bisPlanLabel(activeJob,i,list),index)).join('')+'</select></label></div>'+
    '<div class="bis-controls bis-detail-controls"><label><input type="checkbox" id="bisNames"'+(bisView.showNames?' checked':'')+'> 裝備全名</label>'+
    '<label><input type="checkbox" id="bisMelds"'+(bisView.showMelds?' checked':'')+'> 魔晶石</label></div>'+
    (bisView.showMelds?'<div class="bis-meld-legend"><span class="bis-safe-meld">安全洞</span><span class="bis-overmeld">禁斷</span><small>數值是魔晶石標示，實際加成受裝備屬性上限影響。</small></div>':'')+
    (chosen?'<dl class="bis-pieces'+(bisView.showNames||bisView.showMelds?' bis-pieces-expanded':'')+'">'+slotOrder.map(i=>
      '<div><dt>'+esc(LOOT_BIS_SLOTS[i])+'</dt><dd>'+bisPieceDetails(activeJob,chosen,bisView.phase,i)+'</dd></div>'
    ).join('')+'</dl><p><a target="_blank" rel="noopener noreferrer" href="https://cycleapple.github.io/xiv-tc-gear/?s='+esc(chosen[1])+'">完整配裝與魔晶石 ↗</a></p>':
    '<p>這個職業沒有可顯示的開荒套裝。</p>')+
    '<p>'+(bisView.phase==='prog'&&chosen?(()=>{const code=bisJobCode(activeJob),rows=indexedBisGear(activeJob,chosen).filter(Boolean);
      const build={v:1,d:'cruiser',j:code,n:'開荒・'+activeJob,g:'author',c:'',p:rows};
      return rows.length?'<a class="pri" href="'+esc(teamBuildURL(build,{progStart:1,...(t&&mine?.job===activeJob?{...ownGearingParams(tid),...(c.profiles?.[mine.uid]?.job===mine.job?{teamGoal:teamGoalQuery(mine.job,lootProfile(mine,c))}:{})}:{})}))+'">試用開荒配裝 →</a>':bisCheckLink(scope,activeJob);
    })():bisCheckLink(scope,activeJob))+'</p>'+
    '<p class="hint">團隊分裝只採畢業套裝。武器以這期零式武器為準；有些套裝只差魔晶石或搭配職業。</p></section>'+
    '<section class="bis-card"><h2>整隊配裝</h2>'+
    teamSelect+(t&&d?myTeamGear(mine,d,c,teamHash):'')+
    (!t?'<p class="hint">加入固定團後，可以看整隊採用的套裝。</p>':!d?'<p class="hint">正在讀取團隊配裝…</p>':
    '<div class="bis-roster"><div class="bis-roster-head" aria-hidden="true"><span>隊員</span><span>職業</span><span>畢業套裝</span></div>'+people.filter(m=>LOOT_M5_BIS[m.job]?.length).map(m=>{
      const sets=LOOT_M5_BIS[m.job],v=lootProfile(m,{profiles:draft});
      return '<div><b>'+esc(m.slot+' '+nameOf(m))+'</b><span>'+esc(m.job?JN(m.job):'未填職業')+'</span>'+
        (sets&&d.canEdit?'<select aria-label="'+esc(nameOf(m)+' 的畢業套裝')+'" data-bis-profile="'+esc(m.uid)+'">'+
          sets.map((_,i)=>lootOption(i,bisPlanLabel(m.job,i,sets),v)).join('')+'</select>':
          '<small>'+esc(sets?bisPlanLabel(m.job,v,sets):'未設定')+'</small>')+'</div>';
    }).join('')+'</div>'+
    (d.canEdit?'<button type="button" class="pri" id="bisSave"'+(!bisView.roster?' disabled':'')+'>儲存整隊配裝</button>':'')+
    '<p class="hint">變更套裝後，舊版的增傷估算不會拿來排序，已排或已領的裝備不會更動。</p>')+'</section>'+
    (t?'<section class="bis-card bis-order"><h2>整隊拿裝順序</h2><p class="hint">先看各層首通週，再依選定的畢業套裝篩選。知道換裝增傷才排，不用 D1／D2 當名次。</p>'+
      '<div class="bis-controls"><button type="button" data-bis-week="-1"'+(first===1?' disabled':'')+'>前 8 週</button><b>第 '+first+'～'+last+' 週</b><button type="button" data-bis-week="1"'+(last===99?' disabled':'')+'>後 8 週</button></div>'+
      '<div class="bis-order-list">'+(bisView.roster?'<p class="hint">先儲存整隊配裝，才能更新這裡的建議。</p>':'')+plans(first,last)+'</div></section>':'')+
    '</div><p class="hint">資料：<a target="_blank" rel="noopener noreferrer" href="'+LOOT_BIS_GUIDE+'">FF14 繁中高難攻略・配裝推薦</a>。</p>';
}
bisPanel?.addEventListener('change',e=>{
  const el=e.target,id=el.id;
  if(el.closest('#bisSelfForm'))return;
  if(id==='bisTeam'){
    if(bisView.roster&&!confirm('還有未儲存的團隊配裝。要放棄並切換嗎？')){el.value=bisView.team;return}
    db.cur=el.value||null;
    history.replaceState(null,'',location.pathname+location.search+(db.cur?'#t='+encodeURIComponent(db.cur):''));
  }
  const defaultJob=bisView.job||lootRoster().find(m=>m.uid===db.me.id)?.job||prof().main||'武士';
  if(id==='bisJob')Object.assign(bisView,{job:el.value,variant:0});
  if(id==='bisPhase')Object.assign(bisView,{job:defaultJob,phase:el.value,variant:0});
  if(id==='bisNames'||id==='bisMelds'){
    bisView[id==='bisNames'?'showNames':'showMelds']=el.checked;
    renderBisPage();$('#'+id)?.focus({preventScroll:true});return;
  }
  if(id==='bisVariant')Object.assign(bisView,{job:defaultJob,variant:+el.value});
  if(el.dataset.bisProfile){
    const m=lootRoster().find(x=>x.uid===el.dataset.bisProfile);
    if(!m||!LOOT_M5_BIS[m.job]?.[+el.value])return;
    bisView.roster={...(bisView.roster||lootConfig().profiles),[m.uid]:{job:m.job,variant:+el.value}};
  }
  renderBisPage();
});
const closeBisTips=except=>bisPanel?.querySelectorAll('[data-bis-tip][aria-expanded="true"]').forEach(b=>{if(b!==except)b.setAttribute('aria-expanded','false')});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.bis-tip-box'))closeBisTips()});
bisPanel?.addEventListener('keydown',e=>{if(e.key==='Escape')closeBisTips()});
bisPanel?.addEventListener('click',async e=>{
  if(e.target.closest('.vtabs a')&&bisView.roster&&!confirm('還有未儲存的團隊配裝。要放棄並離開嗎？')){e.preventDefault();return}
  const b=e.target.closest('button');if(!b)return;
  if(b.hasAttribute('data-bis-tip')){
    const open=b.getAttribute('aria-expanded')==='true';
    closeBisTips(b);b.setAttribute('aria-expanded',String(!open));return;
  }
  if(b.hasAttribute('data-bis-share-worn')){await writeMyGear({mode:'share'});return;}
  if(b.hasAttribute('data-bis-revoke-worn')){await writeMyGear({mode:'revoke'});return;}
  if(b.dataset.bisWeek){bisView.weekPage=Math.max(0,Math.min(12,bisView.weekPage+Number(b.dataset.bisWeek)));renderBisPage();return}
  const d=lootUI.data;
  if(b.id!=='bisSave'||!d?.canEdit||!bisView.roster||lootUI.saving)return;
  const draft=bisView.roster;
  bisView.roster=null;
  if(!await saveLoot(d.entries,{...lootConfig(d),profiles:draft})){bisView.roster=draft;renderBisPage()}
});
if(PAGE==='sched'){
  const requestedView=new URLSearchParams(location.search).get('view');
  if(['month','loot'].includes(requestedView))addEventListener('load',()=>{
    if(team()&&(requestedView!=='loot'||teamHasLoot(team()))){listMode=false;$('[data-view="'+requestedView+'"]')?.click()}
  },{once:true});
}
