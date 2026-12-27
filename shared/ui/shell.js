/* IELTS Study · v2 Focus Unified App Shell, Theme, Cloud Status, Toast, Dialog & Shortcuts */
(function initIeltsShell(global) {
  'use strict';

  const THEME_KEY = 'ielts-theme';
  const SIDEBAR_KEY = 'ielts-sidebar';
  const MEDIA_DARK = global.matchMedia ? global.matchMedia('(prefers-color-scheme: dark)') : null;

  function resolveBasePath() {
    const bodyBase = document.body && document.body.dataset ? document.body.dataset.shellBase : '';
    if (bodyBase) return bodyBase.endsWith('/') ? bodyBase : bodyBase + '/';
    const scripts = document.getElementsByTagName('script');
    for (let i = scripts.length - 1; i >= 0; i--) {
      const src = scripts[i].getAttribute('src') || '';
      const idx = src.indexOf('shared/ui/shell.js');
      if (idx >= 0) return src.slice(0, idx) || './';
    }
    return './';
  }

  const ICONS = global.IeltsIcons || { icon: () => '' };
  const ic = (name, size, cls) => ICONS.icon(name, size || 16, cls);

  /* ---- Theme Management (light / dark / system; sepia -> light) ---- */
  function readSavedTheme() {
    try {
      let raw = localStorage.getItem(THEME_KEY);
      if (raw === 'sepia') {
        localStorage.setItem(THEME_KEY, 'light');
        raw = 'light';
      }
      if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
      return 'system';
    } catch (_) {
      return 'system';
    }
  }

  function applyTheme(mode) {
    const clean = (mode === 'light' || mode === 'dark' || mode === 'system') ? mode : 'system';
    try { localStorage.setItem(THEME_KEY, clean); } catch (_) {}
    const isDark = clean === 'dark' || (clean === 'system' && MEDIA_DARK && MEDIA_DARK.matches);
    if (isDark) document.documentElement.dataset.theme = 'dark';
    else delete document.documentElement.dataset.theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isDark ? '#0f1013' : '#f7f8fa');
    document.querySelectorAll('.app-theme-opt').forEach(btn => {
      const active = btn.dataset.themeOpt === clean;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  if (MEDIA_DARK) {
    const onSysChange = () => {
      if (readSavedTheme() === 'system') applyTheme('system');
    };
    if (MEDIA_DARK.addEventListener) MEDIA_DARK.addEventListener('change', onSysChange);
    else if (MEDIA_DARK.addListener) MEDIA_DARK.addListener(onSysChange);
  }

  /* ---- Toast System (max 3) ---- */
  function getToastStack() {
    let stack = document.getElementById('ui-toast-stack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'ui-toast-stack';
      stack.className = 'ui-toast-stack';
      stack.setAttribute('role', 'status');
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
    }
    return stack;
  }

  function toast(message, type, duration) {
    const kind = type || 'info';
    const ms = typeof duration === 'number' ? duration : 3000;
    const stack = getToastStack();
    while (stack.children.length >= 3) stack.firstElementChild.remove();
    const iconName = kind === 'success' ? 'check-circle'
      : kind === 'danger' ? 'alert-circle'
      : kind === 'warning' ? 'alert-triangle'
      : 'info';
    const el = document.createElement('div');
    el.className = `ui-toast ui-toast--${kind}`;
    el.innerHTML = `<span class="ui-toast-icon">${ic(iconName, 16)}</span><span class="ui-toast-msg"></span><button type="button" class="ui-toast-close" aria-label="关闭">${ic('x', 14)}</button>`;
    el.querySelector('.ui-toast-msg').textContent = String(message || '');
    const dismiss = () => { if (el.parentNode) el.remove(); };
    el.querySelector('.ui-toast-close').addEventListener('click', dismiss);
    stack.appendChild(el);
    if (ms > 0) setTimeout(dismiss, ms);
    return dismiss;
  }

  /* ---- Custom Confirm Dialog ---- */
  function confirmDialog(opts) {
    const o = opts || {};
    return new Promise(resolve => {
      const overlay = document.createElement('div');
      overlay.className = 'ui-dialog-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      const btnCls = o.danger ? 'ui-btn ui-btn--danger-solid' : 'ui-btn ui-btn--primary';
      overlay.innerHTML = `
        <div class="ui-dialog">
          <h2 class="ui-dialog-title"></h2>
          <p class="ui-dialog-desc"></p>
          <div class="ui-dialog-actions">
            <button type="button" class="ui-btn ui-btn--secondary" data-dlg-cancel></button>
            <button type="button" class="${btnCls}" data-dlg-ok></button>
          </div>
        </div>
      `;
      overlay.querySelector('.ui-dialog-title').textContent = o.title || '确认操作';
      overlay.querySelector('.ui-dialog-desc').textContent = o.description || '';
      const cancelBtn = overlay.querySelector('[data-dlg-cancel]');
      const okBtn = overlay.querySelector('[data-dlg-ok]');
      cancelBtn.textContent = o.cancelText || '取消';
      okBtn.textContent = o.confirmText || '确认';

      const close = val => {
        document.removeEventListener('keydown', onKey);
        overlay.remove();
        resolve(val);
      };
      const onKey = e => {
        if (e.key === 'Escape') close(false);
      };
      document.addEventListener('keydown', onKey);
      cancelBtn.addEventListener('click', () => close(false));
      okBtn.addEventListener('click', () => close(true));
      overlay.addEventListener('click', e => { if (e.target === overlay) close(false); });
      document.body.appendChild(overlay);
      okBtn.focus();
    });
  }

  /* ---- Shortcuts Help Dialog ---- */
  function showShortcutsDialog() {
    const old = document.getElementById('ui-shortcuts-dialog');
    if (old) old.remove();
    const overlay = document.createElement('div');
    overlay.id = 'ui-shortcuts-dialog';
    overlay.className = 'ui-dialog-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML = `
      <div class="ui-dialog">
        <h2 class="ui-dialog-title">键盘快捷键</h2>
        <p class="ui-dialog-desc">桌面端可直接使用快捷键快速导航和操作。</p>
        <div class="ui-kbd-list">
          <div class="ui-kbd-row"><span>聚焦当前页搜索框</span><kbd class="ui-kbd">/</kbd></div>
          <div class="ui-kbd-row"><span>前往今日总览</span><span><kbd class="ui-kbd">G</kbd> <kbd class="ui-kbd">H</kbd></span></div>
          <div class="ui-kbd-row"><span>前往阅读机考</span><span><kbd class="ui-kbd">G</kbd> <kbd class="ui-kbd">R</kbd></span></div>
          <div class="ui-kbd-row"><span>前往写作课堂</span><span><kbd class="ui-kbd">G</kbd> <kbd class="ui-kbd">W</kbd></span></div>
          <div class="ui-kbd-row"><span>前往雅思口语</span><span><kbd class="ui-kbd">G</kbd> <kbd class="ui-kbd">S</kbd></span></div>
          <div class="ui-kbd-row"><span>关闭弹窗或菜单</span><kbd class="ui-kbd">Esc</kbd></div>
        </div>
        <div class="ui-dialog-actions">
          <button type="button" class="ui-btn ui-btn--secondary" data-close>关闭</button>
        </div>
      </div>
    `;
    const close = () => overlay.remove();
    overlay.querySelector('[data-close]').addEventListener('click', close);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    document.body.appendChild(overlay);
    overlay.querySelector('[data-close]').focus();
  }

  /* ---- Top Progress Bar ---- */
  function setTopProgress(active) {
    let bar = document.getElementById('app-top-progress');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'app-top-progress';
      bar.className = 'app-top-progress';
      document.body.appendChild(bar);
    }
    bar.classList.toggle('is-active', Boolean(active));
  }

  /* ---- Cloud Status & More Menu State ---- */
  const FALLBACK_TOKEN_KEY = 'ielts_reading_bank_token';
  const FALLBACK_REPO_KEY = 'ielts_reading_bank_repo';
  const FALLBACK_DEFAULT_REPO = 'Natsu-1-op/ielts-bank';
  let customMenuItems = [];
  let customCloudHandler = null;
  let lastCloudState = { state: 'disconnected', text: '未连接', shortText: '未连接', detail: '' };

  function readFallbackCloudAuth() {
    try {
      const token = String(localStorage.getItem(FALLBACK_TOKEN_KEY) || '').trim();
      const repo = String(localStorage.getItem(FALLBACK_REPO_KEY) || FALLBACK_DEFAULT_REPO).trim() || FALLBACK_DEFAULT_REPO;
      const repoShort = repo.split('/').pop() || 'ielts-bank';
      return { connected: Boolean(token), repo, repoShort };
    } catch (_) {
      return { connected: false, repo: FALLBACK_DEFAULT_REPO, repoShort: 'ielts-bank' };
    }
  }

  function isCloudAuthenticated() {
    if (global.IeltsBank && typeof global.IeltsBank.isAuthenticated === 'function') {
      return Boolean(global.IeltsBank.isAuthenticated());
    }
    return readFallbackCloudAuth().connected;
  }

  function syncAuthGate() {
    const authed = isCloudAuthenticated();
    if (document.body) document.body.classList.toggle('is-auth-locked', !authed);
    const gate = document.getElementById('app-auth-gate');
    if (gate) gate.hidden = authed;
  }

  function ensureBankClient(basePath) {
    if (global.IeltsBank && typeof global.IeltsBank.showLoginDialog === 'function') {
      return Promise.resolve(global.IeltsBank);
    }
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-ielts-bank-loader="1"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(global.IeltsBank), { once: true });
        existing.addEventListener('error', () => reject(new Error('无法加载私有库连接组件')), { once: true });
        return;
      }
      const s = document.createElement('script');
      s.src = (basePath || resolveBasePath()) + 'shared/github-bank.js?v=4';
      s.dataset.ieltsBankLoader = '1';
      s.onload = () => resolve(global.IeltsBank);
      s.onerror = () => reject(new Error('无法加载私有库连接组件'));
      document.head.appendChild(s);
    });
  }

  async function openLoginFlow(basePath) {
    try {
      const bank = await ensureBankClient(basePath);
      if (!bank || typeof bank.showLoginDialog !== 'function') {
        toast('无法打开连接对话框，请刷新页面重试', 'danger');
        return false;
      }
      const ok = await bank.showLoginDialog();
      if (ok) {
        refreshDefaultCloudStatus();
        syncAuthGate();
        renderMoreMenu(basePath);
        toast('已连接私有库', 'success');
        document.dispatchEvent(new CustomEvent('ielts:cloud-changed', { detail: { connected: true } }));
      }
      return ok;
    } catch (err) {
      toast((err && err.message) || '连接组件加载失败', 'danger');
      return false;
    }
  }

  function deriveShortCloudText(st, fullText, explicitShort) {
    if (explicitShort) return explicitShort;
    if (st === 'ok') return /同步/.test(fullText) ? '已同步' : '已连接';
    if (st === 'syncing') return '同步中';
    if (st === 'err') return '同步失败';
    return '未连接';
  }

  function updateCloudUI(stateObj) {
    const next = Object.assign({}, lastCloudState, stateObj || {});
    const st = next.state;
    const text = next.text || (st === 'ok' ? '已连接' : st === 'syncing' ? '同步中…' : st === 'err' ? '同步失败' : '未连接');
    const shortText = deriveShortCloudText(st, text, stateObj && stateObj.shortText);
    next.text = text;
    next.shortText = shortText;
    lastCloudState = next;

    const topBtn = document.getElementById('app-topbar-cloud');
    if (topBtn) {
      const dot = topBtn.querySelector('.ui-status-dot');
      const lbl = topBtn.querySelector('.app-cloud-label');
      const shortLbl = topBtn.querySelector('.app-cloud-label-short');
      if (dot) {
        dot.className = 'ui-status-dot' + (st === 'ok' ? ' is-ok' : st === 'syncing' ? ' is-syncing' : st === 'err' ? ' is-err' : '');
      }
      if (lbl) lbl.textContent = text;
      if (shortLbl) shortLbl.textContent = shortText;
      topBtn.title = lastCloudState.detail || text;
    }

    const sideBtn = document.getElementById('app-sidebar-cloud');
    if (sideBtn) {
      const dot = sideBtn.querySelector('.ui-status-dot');
      const lbl = sideBtn.querySelector('.app-sidebar-cloud-text');
      if (dot) {
        dot.className = 'ui-status-dot' + (st === 'ok' ? ' is-ok' : st === 'syncing' ? ' is-syncing' : st === 'err' ? ' is-err' : '');
      }
      if (lbl) lbl.textContent = '云端：' + text;
    }
  }

  function refreshDefaultCloudStatus() {
    const bank = global.IeltsBank;
    if (bank) {
      if (bank.isAuthenticated()) {
        const repoShort = bank.getRepo().split('/').pop();
        updateCloudUI({ state: 'ok', text: '已连接', shortText: '已连接', detail: `私有库：${repoShort}` });
      } else {
        updateCloudUI({ state: 'disconnected', text: '未连接', shortText: '未连接', detail: '点击连接 GitHub 私有库' });
      }
      syncAuthGate();
      return;
    }
    const fallback = readFallbackCloudAuth();
    if (fallback.connected) {
      updateCloudUI({ state: 'ok', text: '已连接', shortText: '已连接', detail: `私有库：${fallback.repoShort}` });
    } else {
      updateCloudUI({ state: 'disconnected', text: '未连接', shortText: '未连接', detail: '点击连接 GitHub 私有库' });
    }
    syncAuthGate();
  }

  function renderMoreMenu(basePath) {
    const menu = document.getElementById('app-more-menu');
    if (!menu) return;
    menu.innerHTML = '';

    const items = [];
    customMenuItems.forEach(item => items.push(item));

    if (items.length) items.push({ sep: true });

    items.push({
      label: '题库管理',
      icon: 'folder',
      href: basePath + 'ielts-reading-exam/manage.html',
    });
    items.push({
      label: '键盘快捷键',
      icon: 'keyboard',
      onClick: () => showShortcutsDialog(),
    });

    items.push({ sep: true });
    if (isCloudAuthenticated()) {
      items.push({
        label: '断开私有库连接',
        icon: 'log-out',
        danger: true,
        onClick: async () => {
          const ok = await confirmDialog({
            title: '断开私有库连接',
            description: '将清除本机保存的 GitHub Token，断开后将锁定页面访问，不会删除云端已同步的数据。',
            confirmText: '断开连接',
            danger: true,
          });
          if (!ok) return;
          if (global.IeltsBank && typeof global.IeltsBank.setToken === 'function') {
            global.IeltsBank.setToken('');
          } else {
            try { localStorage.removeItem(FALLBACK_TOKEN_KEY); } catch (_) {}
          }
          refreshDefaultCloudStatus();
          renderMoreMenu(basePath);
          toast('已断开私有库连接', 'info');
          document.dispatchEvent(new CustomEvent('ielts:cloud-changed', { detail: { connected: false } }));
        },
      });
    } else {
      items.push({
        label: '连接私有库',
        icon: 'cloud',
        onClick: () => openLoginFlow(basePath),
      });
    }

    items.forEach(it => {
      if (it.sep) {
        const sep = document.createElement('div');
        sep.className = 'ui-menu-sep';
        menu.appendChild(sep);
        return;
      }
      const el = document.createElement(it.href ? 'a' : 'button');
      el.className = 'ui-menu-item' + (it.danger ? ' is-danger' : '');
      if (it.href) el.href = it.href;
      else el.type = 'button';
      el.innerHTML = `${it.icon ? ic(it.icon, 15) : ''}<span></span>`;
      el.querySelector('span').textContent = it.label;
      if (it.onClick) {
        el.addEventListener('click', () => {
          menu.classList.remove('is-open');
          it.onClick();
        });
      }
      menu.appendChild(el);
    });
  }

  /* ---- Shell Mounting ---- */
  function mountShell() {
    const body = document.body;
    if (!body || body.dataset.shellMounted === '1') return;
    const pageId = body.dataset.shellPage;
    if (!pageId) return;
    body.dataset.shellMounted = '1';

    const basePath = resolveBasePath();
    const pageTitle = body.dataset.shellTitle || document.title.split('·')[0].trim() || '雅思练习';
    const isFull = body.dataset.shellWidth === 'full';

    const NAV_PRIMARY = [
      { id: 'home', label: '今日', icon: 'layout-dashboard', href: basePath },
      { id: 'reading-exam', label: '阅读机考', icon: 'book-open', href: basePath + 'ielts-reading-exam/' },
      { id: 'reading-review', label: '阅读复习', icon: 'book-marked', href: basePath + 'ielts-reading/' },
      { id: 'writing-class', label: '写作课堂', icon: 'pen-line', href: basePath + 'ielts-writing-class/' },
      { id: 'writing-cards', label: '写作词卡', icon: 'layers', href: basePath + 'ielts-writing/' },
      { id: 'speaking-ai', label: '雅思口语', icon: 'mic', href: basePath + 'ielts-speaking-ai/' },
      { id: 'speaking-daily', label: '一天一点', icon: 'headphones', href: basePath + 'ielts-speaking/' },
    ];
    const NAV_SECONDARY = [
      { id: 'manage', label: '题库管理', icon: 'folder', href: basePath + 'ielts-reading-exam/manage.html' },
    ];

    const shell = document.createElement('div');
    shell.className = 'app-shell';
    shell.id = 'app-shell';

    try {
      if (localStorage.getItem(SIDEBAR_KEY) === 'collapsed') {
        shell.classList.add('is-collapsed');
      }
    } catch (_) {}

    const navHtml = NAV_PRIMARY.map(item => `
      <a class="app-nav-item${item.id === pageId ? ' is-active' : ''}" href="${item.href}" title="${item.label}">
        ${ic(item.icon, 18)}
        <span class="app-nav-label">${item.label}</span>
      </a>
    `).join('') + '<div class="app-nav-sep"></div>' + NAV_SECONDARY.map(item => `
      <a class="app-nav-item${item.id === pageId ? ' is-active' : ''}" href="${item.href}" title="${item.label}">
        ${ic(item.icon, 18)}
        <span class="app-nav-label">${item.label}</span>
      </a>
    `).join('');

    const bottomActive = id => {
      if (id === 'home' && pageId === 'home') return ' is-active';
      if (id === 'reading-review' && pageId === 'reading-review') return ' is-active';
      if (id === 'writing-cards' && pageId === 'writing-cards') return ' is-active';
      if (id === 'speaking-ai' && pageId === 'speaking-ai') return ' is-active';
      if (id === 'more' && (pageId === 'reading-exam' || pageId === 'writing-class' || pageId === 'speaking-daily' || pageId === 'manage')) return ' is-active';
      return '';
    };

    const hasDueInMap = map => {
      if (!map || typeof map !== 'object') return false;
      const now = Date.now();
      for (const rec of Object.values(map)) {
        if (rec && typeof rec === 'object' && (rec.reviews > 0 || rec.phase === 'learning') && (rec.due || 0) <= now) return true;
      }
      return false;
    };
    let hasReadingDue = false;
    let hasWritingDue = false;
    try {
      const rs = JSON.parse(localStorage.getItem('ielts.reading.recall.v1') || 'null');
      if (rs && typeof rs === 'object') hasReadingDue = hasDueInMap(rs.progress || rs.legacyProgress);
    } catch (_) {}
    try {
      const ws = JSON.parse(localStorage.getItem('ielts-writing-progress-v1') || 'null');
      hasWritingDue = hasDueInMap(ws);
    } catch (_) {}

    shell.innerHTML = `
      <div class="app-drawer-backdrop" id="app-drawer-backdrop"></div>
      <aside class="app-sidebar" aria-label="主导航">
        <div class="app-sidebar-head">
          <a class="app-brand" href="${basePath}">
            <span class="app-brand-dot">${ic('book-open', 13)}</span>
            <span class="app-brand-text">IELTS Study</span>
          </a>
          <button type="button" class="ui-btn ui-btn--ghost ui-btn--icon ui-btn--sm app-collapse-btn" id="app-collapse-btn" title="折叠侧边栏" aria-label="折叠侧边栏">
            ${ic('panel-left', 16)}
          </button>
        </div>
        <nav class="app-sidebar-nav">${navHtml}</nav>
        <div class="app-sidebar-foot">
          <div class="app-theme-switch" role="group" aria-label="主题切换">
            <button type="button" class="app-theme-opt" data-theme-opt="light" title="浅色">${ic('sun', 14)}</button>
            <button type="button" class="app-theme-opt" data-theme-opt="dark" title="深色">${ic('moon', 14)}</button>
            <button type="button" class="app-theme-opt" data-theme-opt="system" title="跟随系统">${ic('monitor', 14)}</button>
          </div>
          <button type="button" class="app-sidebar-cloud" id="app-sidebar-cloud">
            <span class="ui-status-dot"></span>
            <span class="app-sidebar-cloud-text">云端：未连接</span>
          </button>
        </div>
      </aside>
      <div class="app-main">
        <header class="app-topbar">
          <div class="app-topbar-left">
            <button type="button" class="ui-btn ui-btn--ghost ui-btn--icon ui-btn--sm app-menu-btn" id="app-menu-btn" aria-label="打开导航">
              ${ic('menu', 18)}
            </button>
            <nav class="app-breadcrumb" aria-label="面包屑">
              <a href="${basePath}">雅思</a>
              <span>/</span>
              <span class="app-breadcrumb-cur"></span>
            </nav>
          </div>
          <div class="app-topbar-right" id="app-topbar-right">
            <button type="button" class="ui-cloud-status" id="app-topbar-cloud">
              <span class="ui-status-dot"></span>
              <span class="app-cloud-label">未连接</span>
              <span class="app-cloud-label-short">未连接</span>
            </button>
            <div class="ui-dropdown">
              <button type="button" class="ui-btn ui-btn--ghost ui-btn--icon ui-btn--sm" id="app-more-btn" aria-label="更多操作" aria-haspopup="menu" aria-expanded="false">
                ${ic('more-horizontal', 18)}
              </button>
              <div class="ui-menu" id="app-more-menu" role="menu"></div>
            </div>
          </div>
        </header>
        <section class="app-auth-gate" id="app-auth-gate" aria-label="需要连接私有库" hidden>
          <div class="app-auth-card">
            <div class="app-auth-icon">${ic('lock', 22)}</div>
            <h2 class="app-auth-title">连接私有库</h2>
            <p class="app-auth-desc">输入私有库 Token 解锁</p>
            <button type="button" class="ui-btn ui-btn--primary app-auth-btn" id="app-auth-connect">${ic('cloud', 16)}<span>连接私有库</span></button>
          </div>
        </section>
        <div class="app-content${isFull ? ' app-content--full' : ''}" id="app-content"></div>
      </div>
      <nav class="app-bottom-nav" aria-label="底部导航">
        <div class="app-bottom-nav-inner">
          <a class="app-bottom-tab${bottomActive('home')}" href="${basePath}">${ic('layout-dashboard', 19)}<span>今日</span></a>
          <a class="app-bottom-tab${bottomActive('reading-review')}" href="${basePath}ielts-reading/"><span class="app-bottom-icon">${ic('book-marked', 19)}${hasReadingDue ? '<i class="app-bottom-dot" aria-hidden="true"></i>' : ''}</span><span>背词</span></a>
          <a class="app-bottom-tab${bottomActive('writing-cards')}" href="${basePath}ielts-writing/"><span class="app-bottom-icon">${ic('layers', 19)}${hasWritingDue ? '<i class="app-bottom-dot" aria-hidden="true"></i>' : ''}</span><span>写作卡</span></a>
          <a class="app-bottom-tab${bottomActive('speaking-ai')}" href="${basePath}ielts-speaking-ai/">${ic('mic', 19)}<span>口语</span></a>
          <button type="button" class="app-bottom-tab${bottomActive('more')}" id="app-bottom-more">${ic('menu', 19)}<span>更多</span></button>
        </div>
      </nav>
    `;

    shell.querySelector('.app-breadcrumb-cur').textContent = pageTitle;

    // Move existing non-script, non-portal children into #app-content
    const contentHost = shell.querySelector('#app-content');
    const existingNodes = Array.from(body.childNodes);
    body.insertBefore(shell, body.firstChild);
    existingNodes.forEach(node => {
      if (node === shell) return;
      if (node.nodeType === 1) {
        const tag = node.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'LINK') return;
        if (node.dataset && node.dataset.shellPortal === '1') return;
        if (node.id === 'ib-login-overlay' || node.id === 'ui-toast-stack') return;
      }
      contentHost.appendChild(node);
    });

    // Bind sidebar collapse
    const collapseBtn = shell.querySelector('#app-collapse-btn');
    if (collapseBtn) {
      collapseBtn.addEventListener('click', () => {
        const collapsed = shell.classList.toggle('is-collapsed');
        try { localStorage.setItem(SIDEBAR_KEY, collapsed ? 'collapsed' : 'expanded'); } catch (_) {}
      });
    }

    // Bind mobile drawer
    const backdrop = shell.querySelector('#app-drawer-backdrop');
    const toggleDrawer = open => {
      const next = typeof open === 'boolean' ? open : !shell.classList.contains('is-drawer-open');
      shell.classList.toggle('is-drawer-open', next);
      backdrop.classList.toggle('is-open', next);
    };
    shell.querySelector('#app-menu-btn').addEventListener('click', () => toggleDrawer(true));
    shell.querySelector('#app-bottom-more').addEventListener('click', () => toggleDrawer(true));
    backdrop.addEventListener('click', () => toggleDrawer(false));

    // Bind theme buttons
    shell.querySelectorAll('.app-theme-opt').forEach(btn => {
      btn.addEventListener('click', () => applyTheme(btn.dataset.themeOpt));
    });
    applyTheme(readSavedTheme());

    // Bind more menu
    const moreBtn = shell.querySelector('#app-more-btn');
    const moreMenu = shell.querySelector('#app-more-menu');
    moreBtn.addEventListener('click', e => {
      e.stopPropagation();
      const open = moreMenu.classList.toggle('is-open');
      moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', e => {
      if (!moreMenu.contains(e.target) && e.target !== moreBtn) {
        moreMenu.classList.remove('is-open');
        moreBtn.setAttribute('aria-expanded', 'false');
      }
    });

    // Bind auth gate connect button
    const authConnectBtn = shell.querySelector('#app-auth-connect');
    if (authConnectBtn) {
      authConnectBtn.addEventListener('click', () => openLoginFlow(basePath));
    }

    // Bind cloud status buttons
    const onCloudClick = async () => {
      if (typeof customCloudHandler === 'function' && isCloudAuthenticated()) {
        customCloudHandler();
        return;
      }
      if (isCloudAuthenticated()) {
        const repoShort = global.IeltsBank ? global.IeltsBank.getRepo().split('/').pop() : readFallbackCloudAuth().repoShort;
        toast(`已连接私有库 ${repoShort}`, 'success');
      } else {
        await openLoginFlow(basePath);
      }
    };
    shell.querySelector('#app-topbar-cloud').addEventListener('click', onCloudClick);
    shell.querySelector('#app-sidebar-cloud').addEventListener('click', onCloudClick);

    refreshDefaultCloudStatus();
    renderMoreMenu(basePath);

    global.addEventListener('load', () => {
      if (lastCloudState.state === 'disconnected') refreshDefaultCloudStatus();
      else syncAuthGate();
      renderMoreMenu(basePath);
    });
    global.addEventListener('storage', e => {
      if (!e || e.key === FALLBACK_TOKEN_KEY || e.key === FALLBACK_REPO_KEY || e.key === null) {
        refreshDefaultCloudStatus();
        renderMoreMenu(basePath);
      }
    });
    document.addEventListener('ielts:cloud-changed', () => {
      syncAuthGate();
      renderMoreMenu(basePath);
    });

    // Keyboard shortcuts
    let gPending = false;
    let gTimer = null;
    document.addEventListener('keydown', e => {
      const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
      const editable = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);

      if (e.key === 'Escape') {
        moreMenu.classList.remove('is-open');
        moreBtn.setAttribute('aria-expanded', 'false');
        toggleDrawer(false);
        const sc = document.getElementById('ui-shortcuts-dialog');
        if (sc) sc.remove();
        return;
      }

      if (editable || e.metaKey || e.ctrlKey || e.altKey || document.body.classList.contains('is-auth-locked')) return;

      if (e.key === '/') {
        const search = document.querySelector('input[type="search"], input[data-search], #search-input, #passage-search, #filter-q, .search-input');
        if (search && search.offsetParent !== null) {
          e.preventDefault();
          search.focus();
          if (search.select) search.select();
        }
        return;
      }

      const lower = e.key.toLowerCase();
      if (gPending) {
        gPending = false;
        clearTimeout(gTimer);
        if (lower === 'h') global.location.href = basePath;
        else if (lower === 'r') global.location.href = basePath + 'ielts-reading-exam/';
        else if (lower === 'w') global.location.href = basePath + 'ielts-writing-class/';
        else if (lower === 's') global.location.href = basePath + 'ielts-speaking-ai/';
        else if (lower === 'm') global.location.href = basePath + 'ielts-reading-exam/manage.html';
        return;
      }
      if (lower === 'g') {
        gPending = true;
        clearTimeout(gTimer);
        gTimer = setTimeout(() => { gPending = false; }, 800);
      }
    });
  }

  global.IeltsUI = {
    toast,
    confirm: confirmDialog,
    setTheme: applyTheme,
    getTheme: readSavedTheme,
    setTopProgress,
    setCloudStatus: updateCloudUI,
    refreshCloudStatus: refreshDefaultCloudStatus,
    onCloudClick(fn) { customCloudHandler = fn; },
    registerMoreMenuItems(items) {
      customMenuItems = Array.isArray(items) ? items : [];
      renderMoreMenu(resolveBasePath());
    },
    showShortcutsDialog,
    mountShell,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountShell);
  } else {
    mountShell();
  }
})(typeof window !== 'undefined' ? window : globalThis);
