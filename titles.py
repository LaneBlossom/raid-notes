# 稱號：揪團、團練、個人設定共用
JS = r"""/* 稱號（揪團、團練、個人設定共用） */
window.RNT=(()=>{const KIND=j=>['騎士','戰士','暗黑騎士','絕槍戰士'].includes(j)?'T':['白魔法師','占星術士'].includes(j)?'P':['學者','賢者'].includes(j)?'B':'D';
const SUB=j=>{const k=KIND(j);if(k!=='D')return k;return ['武僧','龍騎士','忍者','武士','釤鐮客','蝰蛇劍士'].includes(j)?'M':['吟遊詩人','機工士','舞者'].includes(j)?'R':'C'};
const SUBN={T:'坦',P:'純補',B:'盾補',M:'近戰',R:'遠程',C:'法系'};
const ONE={'騎士':'給你一對翅膀','戰士':'自己奶自己','暗黑騎士':'大劍就是浪漫','絕槍戰士':'子彈打不完','白魔法師':'無情投石機','學者':'仙女才是本體','占星術士':'再吵不發牌','賢者':'浮游炮駕駛員',
 '武僧':'阿就打不到','龍騎士':'跳跳虎','忍者':'結印到抽筋','武士':'Hasaki!','釤鐮客':'死神本人','蝰蛇劍士':'魔豆嗨壓酷！','吟遊詩人':'街頭藝人','機工士':'窩檸！窩檸！','舞者':'舞伴死了就改嫁',
 '黑魔法師':'移動是什麼','召喚師':'我的蠻神有點大','赤魔法師':'赤菩薩','繪靈法師':'慧玲法師'};
/* 稱號：c=類別(T坦 H補 D輸出 A全能 J單一職業)、top=最高級 */
function titlesOf(js,tp){js=[...new Set((js||[]).filter(Boolean))];const k={};js.forEach(j=>{const x=SUB(j);k[x]=(k[x]||0)+1});const p={tp},out=[];
  const add=(id,n,c,d,top,f)=>out.push({id,n,c,d,top:!!top,f:f||id});
  add('sprout','豆芽初見','N','新手、剛開始打，請多指教');
  js.forEach(j=>{const id=oneId(j);if(id)add(id,ONE[j]||j,'J','已登記職業：'+(window.RNNames?RNNames.label(j):j),0,id)});
  if((k.T||0)===4){add('tank','護國神盾','T','四坦都會');if(p.tp==='any')add('tank2','真・護國神盾','T','四坦都會，MT、ST 都敢打',1)}
  const P2=(k.P||0)===2,B2=(k.B||0)===2;
  if(P2)add('pure','血條保母','H','白魔、占星都會');if(B2)add('shield','預防勝於治療','H','學者、賢者都會');
  if(k.P&&k.B&&!(P2&&B2))add('both','人間活菩薩','H','純補、盾補都會');if(P2&&B2)add('heal4','救世主','H','四補都會',1);
  const dc=['M','R','C'].filter(x=>k[x]).length;
  if((k.M||0)>=2)add('melee2','再貪一下','D','近戰會 2 隻以上');if((k.M||0)===6)add('melee','專精千年殺','D','近戰 6 隻全會');if((k.R||0)===3)add('range','你不要過來啊','D','遠程 3 隻全會');if((k.C||0)===4)add('caster','愛讀SB條','D','法系 4 隻全會');
  if((k.M||0)+(k.R||0)+(k.C||0)===13)add('dps13','包C戰神','D','13 隻輸出全會',1);else if(dc===3)add('dps3','三路精通','D','近戰、遠程、法系都會');else if(dc===2)add('dps2','我其實挺猛?','D','輸出會兩類（近戰、遠程、法系）');
  const H=k.P||k.B,D=dc>0;
  if(['T','P','B','M','R','C'].every(x=>k[x]))add('crys','水晶公','A','坦、純補、盾補、近戰、遠程、法系全都會',1);else if(k.T&&H&&D)add('crys1','小水晶公','A','坦、補、輸出都會');
  return out}
const crysMiss=js=>{const k=new Set((js||[]).map(SUB));return ['T','P','B','M','R','C'].filter(x=>!k.has(x)).map(x=>SUBN[x])};
const titleOf=(js,tp,id)=>id?titlesOf(js,tp).find(t=>t.id===resolve(id,js))||null:null;
const TC={T:'#2563eb',H:'#16a34a',D:'#dc2626',A:'#eab308',J:'#7c3aed',N:'#65a30d'};
const JCO={'騎士':'pld','戰士':'war','暗黑騎士':'drk','絕槍戰士':'gnb','白魔法師':'whm','學者':'sch','占星術士':'ast','賢者':'sge','武僧':'mnk','龍騎士':'drg','忍者':'nin','武士':'sam','釤鐮客':'rpr','蝰蛇劍士':'vpr','吟遊詩人':'brd','機工士':'mch','舞者':'dnc','黑魔法師':'blm','召喚師':'smn','赤魔法師':'rdm','繪靈法師':'pct'};
const oneId=j=>Object.hasOwn(JCO,j)?'one-'+JCO[j]:null;
const resolve=(id,js)=>id==='one'?oneId(js?.[0])||'one':id;
const normalize=(ids,js)=>[...new Set((ids||[]).map(id=>resolve(id,js)))].slice(0,MAX);
/* 有畫好的徽章圖就用圖，沒有才用簡易向量 */
function badge(t,sz){sz=sz||19;if(t.f)return `<img class="bdg" src="img/badges/${t.f}.webp" width="${sz}" height="${sz}" alt="" loading="lazy">`;return vbadge(t,sz)}
function vbadge(t,sz){const c=TC[t.c];
  const g={T:'<path d="M8 3.2l3.6 1.3v3c0 2.4-1.6 4.1-3.6 5-2-.9-3.6-2.6-3.6-5v-3z"/>',H:'<path d="M6.8 3.8h2.4v3h3v2.4h-3v3H6.8v-3h-3V6.8h3z"/>',D:'<path d="M11.8 3.2l1 1-5.6 5.6.9.9-.8.8-.9-.9-1.6 1.6-1-1 1.6-1.6-.9-.9.8-.8.9.9z"/>',A:'<path d="M8 2.6l3.2 4.2L8 13.4 4.8 6.8z"/>',N:'<rect x="7.3" y="7.6" width="1.4" height="5.6" rx=".7"/><path d="M7.9 8.6C5.4 8.8 3.6 7.2 3.5 4.6c2.5-.2 4.3 1.4 4.4 4zM8.1 7.6c.1-2.2 1.7-3.6 3.9-3.4-.1 2.1-1.8 3.5-3.9 3.4z"/>',J:'<path d="M8 3.4l1.4 2.9 3.2.4-2.3 2.2.6 3.2L8 10.6l-2.9 1.5.6-3.2-2.3-2.2 3.2-.4z"/>'}[t.c];
  return t.top?`<svg width="${sz}" height="${sz}" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.5" fill="${c}"/><g fill="#fff">${g}</g></svg>`
    :`<svg width="${sz}" height="${sz}" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.9" fill="#fff" stroke="${c}" stroke-width="1.2"/><g fill="${c}">${g}</g></svg>`}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tag=(t,txt)=>t?`<span class="ttl" title="${esc(t.n)}：${esc(t.d)}"${txt?'':` role="img" aria-label="${esc(t.n)}"`}>${badge(t)}${txt?`<span class="ttx ${t.c}">${esc(t.n)}</span>`:''}</span>`:'';
const MAX=3;
const idsOf=p=>normalize(Array.isArray(p&&p.titles)?p.titles:(p&&p.title?[p.title]:[]),p?.main?[p.main]:p?.jobs);
const tags=(js,tp,ids,txt)=>{const ts=(ids||[]).map(id=>titleOf(js,tp,id)).filter(Boolean);return ts.map((t,i)=>tag(t,txt&&i===0)).join('')};
const memberName=(name,js,tp,ids,custom='')=>{
  const ts=(ids||[]).map(id=>titleOf(js,tp,id)).filter(Boolean);
  if(!ts.length&&!custom)return esc(name);
  const selected=custom||ts[0].n;
  const group=custom?`<li><span class="rn-badge-group">群組</span>${esc(custom)}</li>`:'';
  const all=ts.map(t=>`<li>${badge(t,20)}<span>${esc(t.n)}</span></li>`).join('');
  return `<span class="rn-member-name-wrap"><button class="rn-member-name" type="button" aria-expanded="false" aria-controls="rn-badge-card"><span class="rn-member-name-label">${esc(name)}</span><span class="rn-member-primary">${esc(selected)}</span></button><template class="rn-member-badges"><b>${esc(name)}</b><ul>${group}${all}</ul></template></span>`;
};
let badgeCard=null,activeMember=null,pinned=false,closeBadgeTimer;
const memberTrigger=e=>e?.closest?.('.rn-member-name');
const observer=new MutationObserver(()=>{if(activeMember&&!activeMember.isConnected)hideBadgeCard()});
function hideBadgeCard(){
  clearTimeout(closeBadgeTimer);observer.disconnect();
  if(activeMember)activeMember.setAttribute('aria-expanded','false');
  if(badgeCard)badgeCard.hidden=true;
  activeMember=null;pinned=false;
}
function showBadgeCard(button,pin=false){
  if(pinned&&!pin)return;
  clearTimeout(closeBadgeTimer);
  const contents=button.parentElement.querySelector('template.rn-member-badges');
  if(!contents)return;
  if(!badgeCard){
    badgeCard=document.createElement('div');badgeCard.id='rn-badge-card';badgeCard.hidden=true;badgeCard.setAttribute('role','region');badgeCard.setAttribute('aria-label','玩家稱號');
    document.body.append(badgeCard);
  }
  if(activeMember&&activeMember!==button)activeMember.setAttribute('aria-expanded','false');
  activeMember=button;pinned=pin;button.setAttribute('aria-expanded','true');
  badgeCard.replaceChildren(contents.content.cloneNode(true));badgeCard.hidden=false;
  const r=button.getBoundingClientRect(),x=Math.min(r.left,innerWidth-badgeCard.offsetWidth-8);
  const y=r.bottom+4+badgeCard.offsetHeight<=innerHeight-8?r.bottom+4:r.top-badgeCard.offsetHeight-4;
  badgeCard.style.left=Math.max(8,x)+'px';
  badgeCard.style.top=Math.max(8,y)+'px';
  observer.observe(document.body,{childList:true,subtree:true});
}
const keepBadge=e=>{const n=e.relatedTarget;return activeMember&&n&&(activeMember.contains(n)||badgeCard?.contains(n))};
document.addEventListener('pointerover',e=>{
  if(e.pointerType!=='mouse')return;
  const b=memberTrigger(e.target);
  if(b&&!b.contains(e.relatedTarget))showBadgeCard(b);
  if(badgeCard?.contains(e.target))clearTimeout(closeBadgeTimer);
});
document.addEventListener('pointerout',e=>{
  if(e.pointerType!=='mouse'||pinned||!activeMember||keepBadge(e))return;
  if(activeMember.contains(e.target)||badgeCard?.contains(e.target))closeBadgeTimer=setTimeout(hideBadgeCard,140);
});
document.addEventListener('focusin',e=>{const b=memberTrigger(e.target);if(b&&b.matches(':focus-visible'))showBadgeCard(b);else if(activeMember&&!pinned&&!badgeCard?.contains(e.target))hideBadgeCard()});
document.addEventListener('click',e=>{
  const b=memberTrigger(e.target);
  if(b){if(pinned&&activeMember===b)hideBadgeCard();else showBadgeCard(b,true)}
  else if(activeMember&&!badgeCard?.contains(e.target))hideBadgeCard();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&activeMember)hideBadgeCard()});
addEventListener('resize',hideBadgeCard);
addEventListener('scroll',e=>{if(activeMember&&!(e.target instanceof Node&&badgeCard?.contains(e.target)))hideBadgeCard()},true);
const toggle=(ids,id)=>{ids=(ids||[]).slice();const i=ids.indexOf(id);if(i>=0){ids.splice(i,1);return {ids}}if(ids.length>=MAX)return {ids,full:true};ids.push(id);return {ids}};
/* 挑稱號的按鈕：已選的標 1、2、3，第一個是主要稱號 */
const picker=(js,tp,ids)=>{const all=titlesOf(js,tp);ids=normalize(ids,js).filter(id=>all.some(t=>t.id===id));return all.map(t=>{const n=ids.indexOf(t.id);return `<button type="button" data-ttl="${t.id}" title="${esc(t.d)}" class="${n>=0?'on':''}">${n>=0?`<b class="tn">${n===0?'主':n+1}</b>`:''}${badge(t,22)}${esc(t.n)}</button>`}).join('')};
return {titlesOf,titleOf,crysMiss,badge,tag,tags,memberName,idsOf,normalize,toggle,picker,MAX,SUBN};})();
"""
CSS = r""".bdg{display:inline-block;vertical-align:middle;border-radius:50%}
.ttl{display:inline-flex;align-items:center;gap:2px;vertical-align:-3px;margin-left:3px;flex:none}
.ttx{font-size:.66rem;font-weight:800;padding:0 5px;border-radius:5px;white-space:nowrap;margin-left:4px;vertical-align:1px}
.ttx.T{color:#1d4ed8;background:color-mix(in srgb,#2563eb 12%,transparent)}.ttx.H{color:#15803d;background:color-mix(in srgb,#16a34a 12%,transparent)}.ttx.D{color:#b91c1c;background:color-mix(in srgb,#dc2626 11%,transparent)}.ttx.A{color:#a16207;background:color-mix(in srgb,#eab308 18%,transparent)}.ttx.J{color:#6d28d9;background:color-mix(in srgb,#7c3aed 11%,transparent)}.tn{display:inline-flex;align-items:center;justify-content:center;min-width:16px;height:16px;border-radius:8px;background:var(--accent,#3b6fd8);color:#fff;font-size:.62rem;padding:0 3px}
.ttx.N{color:#4d7c0f;background:color-mix(in srgb,#65a30d 14%,transparent)}

.rn-member-name-wrap{display:inline-block;max-width:100%;vertical-align:middle;min-width:0}
html body main :is(#wk,#mem) button.rn-member-name,
html body main :is(#wk,#mem) button.rn-member-name:hover{
  all:unset;box-sizing:border-box;display:block;max-width:100%;min-height:28px;padding:2px 1px;
  border-radius:4px;cursor:pointer;color:var(--fg);text-align:start;
}
main button.rn-member-name:is(:hover,:focus-visible,[aria-expanded=true]) .rn-member-name-label{text-decoration:underline;text-underline-offset:2px}
main button.rn-member-name:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.rn-member-name-label{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}
.rn-member-primary{display:block;color:var(--muted);font-size:.69rem;line-height:1.2;white-space:normal;overflow-wrap:anywhere}
#rn-badge-card[hidden]{display:none}
#rn-badge-card{
  position:fixed;z-index:2147483000;box-sizing:border-box;width:max-content;max-width:min(260px,calc(100vw - 16px));
  border:1px solid var(--accent);border-radius:8px;background:var(--surface);color:var(--fg);
  box-shadow:0 5px 18px #0004;padding:9px 12px;font-size:.8rem;line-height:1.35;overflow-wrap:anywhere;
}
#rn-badge-card ul{list-style:none;padding:0;margin:6px 0 0;display:grid;gap:4px}
#rn-badge-card li{display:flex;align-items:center;gap:6px;min-height:20px}
#rn-badge-card li img{flex:none}
.rn-badge-group{font-size:.68rem;color:var(--muted);flex:none}
@media(pointer:coarse){html body main :is(#wk,#mem) button.rn-member-name{min-height:36px}}
"""
