/* Raid Notes public feedback and explicitly mounted admin inbox. */
(function () {
  'use strict';
  const kinds = Object.freeze({issue:'問題',suggestion:'建議'});
  const features = Object.freeze({
    home:'首頁', timeline:'時間軸筆記', team:'固定團', pool:'揪團',
    bis:'BiS 健檢', guides:'攻略與導覽', profile:'個人設定',
    'shared-notes':'筆記分享與同步', other:'其他'
  });
  const states = Object.freeze({open:'待處理',resolved:'已處理'});
  const valid = (map, key) => Object.prototype.hasOwnProperty.call(map, key);
  const label = (map, key, fallback) => valid(map, key) ? map[key] : fallback;
  const safeId = (value) => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value) ? value : '';
  let volatileId = null;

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
    const host = window.location.hostname;
    const base = ['localhost','127.0.0.1','[::1]','::1',''].includes(host)
      ? 'http://127.0.0.1:8765'
      : 'https://raid-notes-api.laneblossom-dev.workers.dev';
    return base + '/api/usage-summary/feedback';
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
      if (!valid(kinds, kind) || !valid(features, feature) || !title || title.length > 100 || !detail || detail.length > 1200) {
        publicStatus(status, '請選擇類型和功能，並填寫符合長度限制的標題與詳細說明。', 'error');
        return;
      }
      sending = true;
      action.disabled = true;
      form.setAttribute('aria-busy', 'true');
      publicStatus(status, '正在送出…');
      const abort = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = abort ? setTimeout(() => abort.abort(), 12000) : null;
      try {
        const body = {kind, feature, title, detail, browser:browserId()};
        const res = await window.fetch(publicEndpoint(), {
          method:'POST', credentials:'omit', redirect:'error', cache:'no-store',
          referrerPolicy:'no-referrer', headers:{'Content-Type':'application/json'},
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
      '.rn-fb-inbox-state{font-weight:700}'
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
  function mount(root, api) {
    if (!root || typeof root.appendChild !== 'function' || typeof api !== 'function') return null;
    if (root.dataset.rnFeedbackMounted === 'yes') return null;
    root.dataset.rnFeedbackMounted = 'yes';
    installAdminStyle();
    const wrap = el('section', null, 'rn-fb-inbox');
    wrap.setAttribute('aria-label', '問題回報與建議');
    const heading = el('h2', '回饋收件匣');
    const tools = el('div', null, 'rn-fb-inbox-tools');
    const filterLabel = el('label', '狀態');
    const filter = el('select');
    for (const [key, text] of [['all','全部'],...Object.entries(states)]) {
      const option = el('option', text); option.value = key; filter.appendChild(option);
    }
    filterLabel.appendChild(filter);
    const refresh = action('重新載入', () => void load());
    tools.append(filterLabel, refresh);
    const status = el('p', '', 'rn-fb-inbox-status');
    status.setAttribute('role','status'); status.tabIndex = -1;
    const list = el('ul', null, 'rn-fb-inbox-list');
    wrap.append(heading, tools, status, list); root.appendChild(wrap);
    let listData = null, loading = false, writing = false;
    const say = (text) => { status.textContent = text; };
    function render() {
      list.replaceChildren();
      if (!listData) return;
      const visible = listData.filter(row => filter.value === 'all' || row.status === filter.value);
      const empty = visible.length === 0;
      if (empty) list.appendChild(el('li', '目前沒有符合條件的回饋。'));
      for (const row of visible) {
        const id = safeId(row.id);
        const next = row.status === 'resolved' ? 'open' : 'resolved';
        const item = el('li', null, 'rn-fb-inbox-card');
        const header = el('header');
        header.append(el('h3', String(row.title || '（未填標題）')),el('span', label(states,row.status,'未知狀態'),'rn-fb-inbox-state'));
        const description = el('p', String(row.detail || ''), 'rn-fb-inbox-detail');
        const meta = el('div', null, 'rn-fb-inbox-meta');
        const date = fmtTime(row.created);
        meta.append(el('span',label(kinds,row.kind,'其他類型')),el('span',label(features,row.feature,'其他功能')));
        if (date) meta.appendChild(el('span', '收到：' + date));
        if (id) meta.appendChild(el('span', '編號：' + id));
        if (id && valid(states,row.status)) {
          const button = action(next === 'resolved' ? '標為已處理' : '移回待處理', () => void setStatus(row,next,button));
          button.dataset.reportId = id;
          meta.appendChild(button);
        }
        item.append(header,description,meta); list.appendChild(item);
      }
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
    async function setStatus(row, next, button) {
      const id = safeId(row.id);
      if (!id || loading || writing || !valid(states,next)) return;
      writing = true; button.disabled = true; refresh.disabled = true; say('正在更新狀態…');
      try {
        const data = await asJson(await api('/feedback/' + encodeURIComponent(id),{status:next}));
        if (!data || data.status !== next) throw new Error('bad-status');
        row.status = next; render();
        say('已更新為「' + states[next] + '」。');
        const updated = Array.from(list.querySelectorAll('button[data-report-id]')).find(x => x.dataset.reportId === id);
        (updated || status).focus({preventScroll:true});
      } catch (_) { say('未能更新狀態，請重新載入確認。'); }
      finally { writing = false; button.disabled = false; refresh.disabled = false; }
    }
    filter.addEventListener('change',render);
    void load();
    return {refresh:load};
  }
  window.RaidNotesFeedback = Object.freeze({mount});
  const form = document.getElementById('rn-feedback-form');
  if(form){
    const prefill=new URLSearchParams(location.search).get('feature');
    if(prefill&&valid(features,prefill))form.elements.feature.value=prefill;
  }

  if (form) installPublic(form);
})();
