/* Raid Notes public feedback and explicitly mounted admin inbox. */
(function () {
  'use strict';
  const pageFeature=document.currentScript?.dataset.feedbackFeature;
  const kinds = Object.freeze({issue:'問題',suggestion:'建議'});
  const features = Object.freeze({
    home:'首頁', timeline:'時間軸筆記', team:'固定團', pool:'揪團',
    bis:'BiS 健檢', guides:'攻略與導覽', profile:'個人設定',
    'shared-notes':'筆記分享與同步', other:'其他'
  });
  const origins=Object.freeze({guest:'未登入訪客','signed-in':'已登入',unknown:'未分類／舊紀錄'});
  const valid = (map, key) => Object.prototype.hasOwnProperty.call(map, key);
  const label = (map, key, fallback) => valid(map, key) ? map[key] : fallback;
  const safeId = (value) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value) ? value : '';
  let volatileId = null;
  // A5：回報附上網站版本（build-src commit 前 7 碼）和頁面檔名（不含 ? 之後）。讀不到就不帶。
  let versionAsk = null;
  function siteVersion() {
    versionAsk = versionAsk || window.fetch('build-info.json', {cache:'no-cache', credentials:'omit'})
      .then(r => r.ok ? r.json() : null).then(j => { const c = String(j && j.source && j.source.commit || '').slice(0, 7); return /^[0-9a-f]{7}$/.test(c) ? c : null; })
      .catch(() => null);
    return Promise.race([versionAsk, new Promise(r => setTimeout(() => r(null), 1500))]);
  }
  const pageFile = () => { const f = location.pathname.split('/').pop() || 'index.html'; return /^[a-z0-9][a-z0-9-]{0,39}\.html$/.test(f) ? f : null; };

  function taiwanDay() {
    return new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  }
  function browserId() {
    const day = taiwanDay(), storageKey = 'rn-feedback-client';
    try {
      const previous = JSON.parse(window.localStorage.getItem(storageKey) || 'null');
      if (previous && previous.day === day && /^[0-9a-f]{32}$/.test(previous.id)) return previous.id;
    } catch (_) { /* Private modes may block storage. Stay in memory. */ }
    if (volatileId && volatileId.day === day) return volatileId.id;
    if (!window.crypto || typeof window.crypto.getRandomValues !== 'function') throw new Error('secure-random-unavailable');
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    const id = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    volatileId = {day, id};
    try { window.localStorage.setItem(storageKey, JSON.stringify(volatileId)); } catch (_) { /* in-memory fallback */ }
    return id;
  }
  function publicEndpoint() {
    const base = /*rn-api-root*/(()=>{let o='';try{o=localStorage.getItem('raid-notes-api')||''}catch{}const h=location.hostname;return o.replace(/\/+$/,'')||(h===''||h==='localhost'||h.endsWith('.localhost')||h==='[::1]'||/^(127|10)\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(h)?'':'https://raid-notes-api.laneblossom-dev.workers.dev')})();
    return base ? base + '/api/usage-summary/feedback' : '';
  }
  function publicStatus(node, message, state) {
    if (!node) return;
    node.dataset.state = state || '';
    node.textContent = message;
    if (state === 'ok' || state === 'error') node.focus({preventScroll:true});
  }
  function installPublic(form) {
    const action = form.querySelector('button[type="submit"]');
    const status = form.querySelector('.rn-fb-status');
    if (!action || !status) return;
    let sending = false;
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (sending) return;
      const data = new FormData(form);
      const kind = String(data.get('kind') || '');
      const feature = String(data.get('feature') || '');
      const title = String(data.get('title') || '').trim();
      const detail = String(data.get('detail') || '').trim();
      const contact=String(data.get('contact')||'').trim();
      if (!valid(kinds, kind) || !valid(features, feature) || !title || title.length > 100 || !detail || detail.length > 1200 || contact.length > 64) {
        publicStatus(status, '請選擇類型和功能，並填寫符合長度限制的標題與詳細說明。', 'error');
        return;
      }
      if (!publicEndpoint()) {
        publicStatus(status, '本機預覽未連後端，這次沒有送出；內容還在。');
        return;
      }
      sending = true;
      action.disabled = true;
      form.setAttribute('aria-busy', 'true');
      publicStatus(status, '正在送出…');
      const abort = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = abort ? setTimeout(() => abort.abort(), 12000) : null;
      try {
        const version = await siteVersion(), page = pageFile();
        const body = {kind, feature, title, detail, browser:browserId(),...(contact?{contact}:{}),...(version?{version}:{}),...(page?{page}:{})};
        const headers={'Content-Type':'application/json'};
        try{
          const code=JSON.parse(localStorage.getItem('raid-notes-sched')||'null')?.me?.code;
          if(typeof code==='string'&&code.length<=1500&&/^[A-Za-z0-9._-]+$/.test(code))headers.Authorization='Bearer '+code;
        }catch(_){}
        const res = await window.fetch(publicEndpoint(), {
          method:'POST', credentials:'omit', redirect:'error', cache:'no-store',
          referrerPolicy:'no-referrer', headers,
          body:JSON.stringify(body), ...(abort ? {signal:abort.signal} : {})
        });
        if (!res.ok) {
          publicStatus(status, res.status === 429
            ? '今天的送出次數已達上限。請明天再試。'
            : res.status >= 400 && res.status < 500
              ? '目前無法送出，請確認內容後再試。'
              : '目前無法連線，內容已保留，請稍後再試。', 'error');
          return;
        }
        const result = await res.json();
        const id = safeId(result && result.id);
        if (!id) throw new Error('no-reference');
        form.reset();
        publicStatus(status, '已收到你的回饋。回報編號：' + id, 'ok');
      } catch (_) {
        publicStatus(status, '未能確認送出結果，內容已保留。重新送出前，可以先稍等一下。', 'error');
      } finally {
        if (timer !== null) clearTimeout(timer);
        sending = false;
        form.removeAttribute('aria-busy');
        action.disabled = false;
      }
    });
    action.disabled = false;
  }

  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function action(text, fn) {
    const node = el('button', text);
    node.type = 'button';
    node.addEventListener('click', fn);
    return node;
  }
  function fmtTime(value) {
    if (value == null || value === '') return '';
    const numeric = typeof value === 'number' || /^\d{10,13}$/.test(String(value));
    const millis = numeric ? Number(value) * (Number(value) < 1e12 ? 1000 : 1) : String(value);
    const date = new Date(millis);
    if (!Number.isFinite(date.getTime())) return '';
    return new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(date);
  }
  function installAdminStyle() {
    if (document.getElementById('rn-feedback-admin-style')) return;
    const css = el('style', [
      '.rn-fb-inbox{display:grid;gap:12px;min-width:0}',
      '.rn-fb-inbox :is(h2,h3,p){margin:0}',
      '.rn-fb-inbox [hidden]{display:none!important}',
      '.rn-fb-inbox-tools{display:flex;flex-wrap:wrap;align-items:center;gap:9px}',
      '.rn-fb-inbox-tools label{display:inline-flex;align-items:center;gap:7px}',
      '.rn-fb-inbox :is(button,select){font:inherit;min-height:36px;padding:3px 9px}',
      '.rn-fb-inbox :is(button,select):focus-visible{outline:2px solid currentColor;outline-offset:2px}',
      '.rn-fb-inbox-list{display:grid;gap:9px;padding:0;margin:0;list-style:none}',
      '.rn-fb-inbox-card{padding:11px;border:1px solid var(--line,#7b8b9f);border-radius:8px;min-width:0}',
      '.rn-fb-inbox-card header,.rn-fb-inbox-meta{display:flex;flex-wrap:wrap;align-items:center;gap:4px 9px}',
      '.rn-fb-inbox-card h3{font-size:1rem;overflow-wrap:anywhere}',
      '.rn-fb-inbox-card .rn-fb-inbox-detail{margin-block:7px;white-space:pre-wrap;overflow-wrap:anywhere}',
      '.rn-fb-inbox-meta,.rn-fb-inbox-status{font-size:.875rem;overflow-wrap:anywhere}',
      '.rn-fb-inbox-state{font-weight:700}',
      '.rn-fb-inbox-counts{font-weight:700}',
      '.rn-fb-inbox-pri{font-size:.875rem;padding:0 6px;border:1px solid currentColor;border-radius:4px}',
      '.rn-fb-pri-high{font-weight:700}',
      '.rn-fb-inbox-edit{display:flex;flex-wrap:wrap;align-items:center;gap:7px 12px;margin-top:8px}',
      '.rn-fb-inbox-edit label,.rn-fb-outside label{display:inline-flex;align-items:center;gap:6px;font-size:.875rem}',
      '.rn-fb-inbox-edit input{font:inherit;min-height:36px;padding:3px 8px;min-width:12em;max-width:100%}',
      '.rn-fb-inbox-ask{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;padding:8px;border:1px dashed currentColor;border-radius:6px}',
      '.rn-fb-outside form{display:grid;gap:8px;margin-top:8px;max-width:40rem}',
      '.rn-fb-outside label{display:grid;gap:4px}',
      '.rn-fb-outside :is(input,textarea){font:inherit;padding:6px 8px;min-height:36px}',
      '.rn-fb-outside summary{cursor:pointer;padding:8px 0}',
      '.rn-fb-inbox :is(input,textarea):focus-visible{outline:2px solid currentColor;outline-offset:2px}'
    ].join('\n'));
    css.id = 'rn-feedback-admin-style';
    document.head.appendChild(css);
  }
  async function asJson(value) {
    if (value && typeof value.json === 'function') {
      if (!value.ok) throw new Error('bad-response');
      return value.json();
    }
    return value;
  }
  // A5：收件匣能分階段、分類、排優先、寫一行備註，另可手動記站外回報（巴哈、Discord…）。
  const stages = Object.freeze({open:'新回報',checking:'確認中',planned:'已排入',resolved:'已上線／已處理',wontfix:'不處理'});
  const categories = Object.freeze({bug:'錯誤',hard:'難用',content:'內容錯誤',idea:'功能建議',other:'其他'});
  const priorities = Object.freeze({high:'高',mid:'中',low:'低'});
  const sources = Object.freeze({site:'站內表單',baha:'巴哈',discord:'Discord',other:'其他站外'});
  const closed = s => s === 'resolved' || s === 'wontfix';
  function pick(labelText, map, value, blank) {
    const wrap = el('label', labelText), s = el('select');
    if (blank) { const o = el('option', blank); o.value = ''; s.append(o); }
    for (const [k, t] of Object.entries(map)) { const o = el('option', t); o.value = k; s.append(o); }
    s.value = value == null ? '' : value; wrap.append(s); return [wrap, s];
  }
  function mount(root, api) {
    if (!root || typeof root.appendChild !== 'function' || typeof api !== 'function') return null;
    if (root.dataset.rnFeedbackMounted === 'yes') return null;
    root.dataset.rnFeedbackMounted = 'yes';
    installAdminStyle();
    const wrap = el('section', null, 'rn-fb-inbox');
    wrap.setAttribute('aria-label', '問題回報與建議');
    const heading = el('h2', '回饋收件匣');
    const counts = el('p', '', 'rn-fb-inbox-counts');
    const tools = el('div', null, 'rn-fb-inbox-tools');
    const [stageLabel, filter] = pick('階段', {active:'未結案', all:'全部', ...stages}, 'active');
    const [sourceLabel, sourceFilter] = pick('來源', {all:'全部來源', ...sources}, 'all');
    const [catLabel, catFilter] = pick('分類', {all:'全部分類', none:'未分類', ...categories}, 'all');
    const refresh = action('重新載入', () => void load());
    tools.append(stageLabel, sourceLabel, catLabel, refresh);
    const status = el('p', '', 'rn-fb-inbox-status');
    status.setAttribute('role','status'); status.tabIndex = -1;
    const list = el('ul', null, 'rn-fb-inbox-list');
    const add = outsideForm();
    wrap.append(heading, counts, tools, add, status, list); root.appendChild(wrap);
    let listData = null, loading = false, writing = false;
    const say = (text) => { status.textContent = text; };
    function outsideForm() {
      const box = el('details', null, 'rn-fb-outside'), f = el('form');
      box.append(el('summary', '記一則站外回報（巴哈、Discord）'));
      const [s1, src] = pick('來源', {baha:sources.baha, discord:sources.discord, other:sources.other}, 'baha');
      const [s2, kind] = pick('類型', kinds, 'issue');
      const [s3, feat] = pick('功能', features, 'other');
      const t = el('label', '摘要'), ti = el('input'); ti.maxLength = 100; ti.required = true; ti.placeholder = '例：BiS 想要兩套並排比較'; t.append(ti);
      const d = el('label', '內容'), di = el('textarea'); di.maxLength = 1200; di.required = true; di.rows = 3; di.placeholder = '寫重點就好，不用貼對方帳號或連結'; d.append(di);
      const go = el('button', '加入收件匣'); go.type = 'submit';
      f.append(s1, s2, s3, t, d, el('p', '只記摘要，不記對方帳號。', 'rn-fb-inbox-meta'), go); box.append(f);
      f.addEventListener('submit', async ev => {
        ev.preventDefault(); if (writing) return; writing = true; go.disabled = true; say('正在加入…');
        try {
          const r = await asJson(await api('/feedback/manual', {source:src.value, kind:kind.value, feature:feat.value, title:ti.value, detail:di.value}));
          if (!r || !safeId(r.id)) throw new Error('bad');
          f.reset(); box.open = false; writing = false; await load(); say('已加入站外回報。');
        } catch (e) { say(e && e.message && !/^bad/.test(e.message) ? e.message : '未能加入，內容還在，請再試一次。'); }
        finally { writing = false; go.disabled = false; }
      });
      return box;
    }
    function render() {
      list.replaceChildren();
      if (!listData) return;
      const open = listData.filter(r => !closed(r.status));
      counts.textContent = '新回報 ' + listData.filter(r => r.status === 'open').length + ' 則・未結案高優先 ' + open.filter(r => r.priority === 'high').length + ' 則・未結案共 ' + open.length + ' 則';
      const visible = listData.filter(row => (filter.value === 'all' || (filter.value === 'active' ? !closed(row.status) : row.status === filter.value))
        && (sourceFilter.value === 'all' || (row.source || 'site') === sourceFilter.value)
        && (catFilter.value === 'all' || (catFilter.value === 'none' ? !row.category : row.category === catFilter.value)));
      if (!visible.length) list.appendChild(el('li', '目前沒有符合條件的回饋。'));
      for (const row of visible) list.appendChild(card(row));
    }
    function card(row) {
      const id = safeId(row.id);
      const item = el('li', null, 'rn-fb-inbox-card'); item.dataset.reportId = id;
      const header = el('header');
      header.append(el('h3', String(row.title || '（未填標題）')), el('span', label(stages, row.status, '未知階段'), 'rn-fb-inbox-state'));
      if (row.priority) header.append(el('span', '優先度：' + label(priorities, row.priority, '—'), 'rn-fb-inbox-pri rn-fb-pri-' + row.priority));
      const meta = el('div', null, 'rn-fb-inbox-meta');
      meta.append(el('span', label(sources, row.source || 'site', '站內表單')), el('span', label(kinds, row.kind, '其他類型')), el('span', label(features, row.feature, '其他功能')));
      if ((row.source || 'site') === 'site') meta.append(el('span', label(origins, row.origin, origins.unknown)));
      if (row.page) meta.append(el('span', '頁面：' + row.page));
      if (row.version) meta.append(el('span', '版本：' + row.version));
      const date = fmtTime(row.created); if (date) meta.append(el('span', '收到：' + date));
      if (id) meta.append(el('span', '編號：' + id));
      const details = el('details');
      details.append(el('summary', row.contact ? '查看內容與聯絡方式' : '查看內容'), el('p', String(row.detail || ''), 'rn-fb-inbox-detail'),
        el('p', row.contact ? '回覆聯絡方式：' + row.contact : (row.source || 'site') === 'site' ? '未留聯絡方式' : '站外回報不記聯絡方式', 'rn-fb-inbox-meta'));
      const edit = el('div', null, 'rn-fb-inbox-edit');
      const [l1, stage] = pick('階段', stages, row.status);
      const [l2, cat] = pick('分類', categories, row.category, '未分類');
      const [l3, pri] = pick('優先度', priorities, row.priority, '未定');
      const nl = el('label', '備註'), note = el('input'); note.maxLength = 200; note.value = row.note || ''; note.placeholder = '一行內部備註'; nl.append(note);
      const keep = action('存備註', () => void save({note: note.value.trim()}));
      const ask = el('div', null, 'rn-fb-inbox-ask'); ask.hidden = true; ask.setAttribute('role', 'group');
      edit.append(l1, l2, l3, nl, keep);
      const controls = [stage, cat, pri, note, keep];
      async function save(change) {
        if (!id || writing || loading) return;
        writing = true; controls.forEach(c => c.disabled = true); say('正在更新…');
        try {
          const body = {status: change.status || row.status, ...change};
          const data = await asJson(await api('/feedback/' + encodeURIComponent(id), body));
          if (!data || data.status !== body.status) throw new Error('bad');
          Object.assign(row, change); if (closed(row.status)) row.contact = null;
          writing = false; render(); say('已更新「' + String(row.title || '').slice(0, 20) + '」。');
          const again = list.querySelector('li[data-report-id="' + id + '"] select'); (again || status).focus({preventScroll:true});
        } catch (_) { say('未能更新，請重新載入確認。'); stage.value = row.status; cat.value = row.category || ''; pri.value = row.priority || ''; }
        finally { writing = false; controls.forEach(c => c.disabled = false); }
      }
      stage.addEventListener('change', () => {
        // 結案會清掉聯絡方式（不能復原）：有聯絡方式時先在這裡確認一次。
        if (closed(stage.value) && row.contact) {
          ask.replaceChildren(el('span', '改成「' + stages[stage.value] + '」會清掉聯絡方式（' + row.contact + '），之後不能復原。'),
            action('確定', () => { ask.hidden = true; void save({status: stage.value}); }),
            action('先不要', () => { ask.hidden = true; stage.value = row.status; stage.focus(); }));
          ask.hidden = false; ask.querySelector('button').focus(); return;
        }
        void save({status: stage.value});
      });
      cat.addEventListener('change', () => void save({category: cat.value || null}));
      pri.addEventListener('change', () => void save({priority: pri.value || null}));
      note.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); keep.click(); } });
      item.append(header, meta, edit, ask, details);
      return item;
    }
    async function load() {
      if (loading || writing) return;
      loading = true; refresh.disabled = true; say('正在載入…');
      try {
        const data = await asJson(await api('/feedback'));
        if (!data || !Array.isArray(data.reports)) throw new Error('bad-list');
        listData = data.reports.filter(row => row && typeof row === 'object');
        render(); say('共 ' + listData.length + ' 筆回饋。');
      } catch (_) { say('載入失敗，請重新載入。'); }
      finally { loading = false; refresh.disabled = false; }
    }
    filter.addEventListener('change', render); sourceFilter.addEventListener('change', render); catFilter.addEventListener('change', render);
    void load();
    return {refresh:load};
  }
  // A single trusted template serves both the fallback page and the native dialog.
  const publicFormHtml = `<form id="rn-feedback-form" method="post" aria-describedby="rn-feedback-privacy">
  <fieldset><legend>回饋類型（必填）</legend><div class="rn-fb-kinds">
   <label><input type="radio" name="kind" value="issue" required> 回報問題</label>
   <label><input type="radio" name="kind" value="suggestion"> 提出建議</label>
  </div></fieldset>
  <label class="rn-fb-field"><span class="rn-fb-label">哪個功能？（必填）</span><select name="feature" required>
   <option value="" selected disabled>請選擇功能</option>
   <option value="home">首頁</option><option value="timeline">時間軸筆記</option>
   <option value="team">固定團</option><option value="pool">揪團</option>
   <option value="bis">BiS 健檢</option><option value="guides">攻略與導覽</option>
   <option value="profile">個人設定</option><option value="shared-notes">筆記分享與同步</option>
   <option value="other">其他</option>
  </select></label>
  <label class="rn-fb-field"><span class="rn-fb-label">標題（必填）</span><input name="title" maxlength="100" required autocomplete="off" aria-describedby="rn-feedback-title-limit">
   <small id="rn-feedback-title-limit">最多 100 字</small>
  </label>
  <label class="rn-fb-field"><span class="rn-fb-label">詳細說明（必填）</span><textarea name="detail" rows="6" maxlength="1200" required aria-describedby="rn-feedback-detail-limit"></textarea>
   <small id="rn-feedback-detail-limit">最多 1200 字。回報問題時，可寫下你做了什麼、看到什麼、原本預期什麼。</small>
  </label>
  <label class="rn-fb-field"><span class="rn-fb-label">回覆聯絡方式（選填）</span><input name="contact" maxlength="64" autocomplete="off" placeholder="例如遊戲 ID 或 Discord 名稱"></label>
  <p id="rn-feedback-privacy" class="rn-fb-note">請勿填入同步碼、隊伍邀請碼、含有私密資料的網址或其他個資。聯絡方式只有站方管理員看得到。系統只記「已登入／未登入」、防濫送代碼與你填寫的內容，不會保存你的帳號、同步碼、網址或附件。</p>
  <div class="rn-fb-foot">
   <button type="submit" disabled>送出回饋</button>
   <p class="rn-fb-status" role="status" aria-atomic="true" tabindex="-1"></p>
  </div>
 </form>`;
  function publicForm(host, prefill) {
    const template = document.createElement('template');
    template.innerHTML = publicFormHtml;
    const form = template.content.firstElementChild;
    if (valid(features,prefill)) {
      for(const option of form.elements.feature.options)option.defaultSelected=option.value===prefill;
      form.elements.feature.value=prefill;
    }
    host.append(form);installPublic(form);return form;
  }
  function openDialog(feature,restore){
    let dialog=document.querySelector('.rn-fb-dialog');
    if(dialog?.open)return;
    if(!dialog){
      dialog=el('dialog',null,'rn-fb-dialog');dialog.setAttribute('aria-labelledby','rn-fb-dialog-title');
      const header=el('header'),title=el('h2','問題回報與建議'),close=action('關閉',()=>{if(!dialog.querySelector('[aria-busy=true]'))dialog.close()});
      title.id='rn-fb-dialog-title';header.append(title,close);dialog.append(header);
      const style=el('style',`
.rnu-p .rn-fb-launch{display:flex;align-items:center;width:100%;box-sizing:border-box;margin-top:10px;padding:8px 10px;border-radius:8px;font:inherit;font-size:.875rem;min-height:36px}
.rn-fb-dialog{width:min(540px,calc(100% - 24px));max-height:min(86dvh,700px);overflow:auto;box-sizing:border-box;padding:16px;color:var(--fg,CanvasText);background:var(--panel,Canvas);font:16px/1.45 system-ui,"Noto Sans TC",sans-serif;border:1px solid var(--line,currentColor);border-top:3px solid var(--accent,currentColor);border-radius:12px}
.rn-fb-dialog::backdrop{background:#0008}
.rn-fb-dialog>header,.rn-fb-dialog .rn-fb-kinds,.rn-fb-dialog .rn-fb-foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px}
.rn-fb-dialog>header{justify-content:space-between;margin-bottom:12px}
.rn-fb-dialog h2,.rn-fb-dialog p{margin:0}.rn-fb-dialog h2{font-size:1.2rem}
.rn-fb-dialog form,.rn-fb-dialog .rn-fb-field{display:grid;gap:10px}.rn-fb-dialog .rn-fb-field{gap:3px}
.rn-fb-dialog fieldset{margin:0;padding:0;border:0;min-width:0}.rn-fb-dialog legend,.rn-fb-dialog .rn-fb-label{font-weight:700}
.rn-fb-dialog .rn-fb-kinds label{display:inline-flex;gap:5px;align-items:center;min-height:38px}
.rn-fb-dialog .rn-fb-field :is(input,select,textarea),.rn-fb-dialog button{font:inherit;color:inherit;background:var(--bg,var(--panel,Canvas));padding:6px 8px;border:1px solid var(--line,currentColor);border-radius:6px;min-height:36px;box-sizing:border-box}
.rn-fb-dialog .rn-fb-field :is(input,select,textarea){width:100%}.rn-fb-dialog textarea{resize:vertical;min-height:96px}
.rn-fb-dialog button{cursor:pointer}.rn-fb-dialog button[type=submit]{border-color:var(--accent,currentColor);font-weight:700}
.rn-fb-dialog :focus-visible{outline:2px solid var(--accent,currentColor);outline-offset:2px}
.rn-fb-dialog .rn-fb-note,.rn-fb-dialog small{color:var(--muted,currentColor);font-size:.875rem}
.rn-fb-dialog .rn-fb-status{overflow-wrap:anywhere}.rn-fb-dialog .rn-fb-status[data-state=error]{color:var(--bad,currentColor)}
@media(pointer:coarse){.rn-fb-dialog button,.rn-fb-dialog .rn-fb-kinds label,.rn-fb-dialog .rn-fb-field :is(input,select){min-height:44px}}
html[data-skin=pixel] .rn-fb-dialog,html[data-skin=future] .rn-fb-dialog{border-radius:2px}
`);
      document.head.append(style);document.body.append(dialog);
      const form=publicForm(dialog,feature);form.elements.detail.rows=4;
      dialog.addEventListener('cancel',e=>{if(form.getAttribute('aria-busy')==='true')e.preventDefault()});
    }
    dialog.onclose=()=>{if(restore?.isConnected)restore.focus({preventScroll:true})};
    dialog.showModal();
    dialog.querySelector('header button').focus();
  }
  document.addEventListener('click',event=>{
    const trigger=event.target.closest?.('a[href]:not([data-feedback-fallback])');
    if(!trigger||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const url=new URL(trigger.href,location.href);
    if(url.origin!==location.origin||url.pathname!==new URL('feedback.html',location.href).pathname)return;
    const chip=trigger.closest('.rnu'), fallback=chip?.querySelector('.rnu-b');
    if(typeof HTMLDialogElement==='undefined'||!HTMLDialogElement.prototype.showModal)return;
    event.preventDefault();
    const requested=url.searchParams.get('feature');
    const feature=valid(features,requested)?requested:valid(features,pageFeature)?pageFeature:'other';
    chip?.classList.remove('open');fallback?.setAttribute('aria-expanded','false');
    openDialog(feature,fallback||trigger);
  });
  window.RaidNotesFeedback = Object.freeze({mount});
  const host=document.getElementById('rn-feedback-page');
  if(host)publicForm(host,new URLSearchParams(location.search).get('feature'));
})();
