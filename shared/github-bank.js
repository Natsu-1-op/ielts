/* Shared GitHub Private Bank Client for all Natsu-1-op/ielts web apps */
(function initIeltsBank(global) {
  'use strict';

  const DEFAULT_REPO = 'Natsu-1-op/ielts-bank';
  const DEFAULT_BRANCH = 'main';
  const TOKEN_KEY = 'ielts_reading_bank_token';
  const REPO_KEY = 'ielts_reading_bank_repo';

  function getToken() {
    try { return String(localStorage.getItem(TOKEN_KEY) || '').trim(); } catch (_) { return ''; }
  }

  function setToken(token) {
    try {
      const clean = String(token || '').trim();
      if (clean) localStorage.setItem(TOKEN_KEY, clean);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  }

  function getRepo() {
    try {
      const custom = String(localStorage.getItem(REPO_KEY) || '').trim();
      return custom || DEFAULT_REPO;
    } catch (_) {
      return DEFAULT_REPO;
    }
  }

  function setRepo(repo) {
    try {
      localStorage.setItem(REPO_KEY, String(repo || '').trim() || DEFAULT_REPO);
    } catch (_) {}
  }

  function consumeTokenFromHash() {
    try {
      const hash = String(global.location && global.location.hash || '');
      if (!hash || !hash.includes('token=')) return false;
      const params = new URLSearchParams(hash.slice(1));
      const tok = String(params.get('token') || '').trim();
      const repo = String(params.get('repo') || '').trim();
      if (!tok) return false;
      if (repo) setRepo(repo);
      setToken(tok);
      params.delete('token');
      params.delete('repo');
      const nextHash = params.toString();
      const cleanUrl = global.location.pathname + global.location.search + (nextHash ? '#' + nextHash : '');
      global.history.replaceState(null, '', cleanUrl);
      return true;
    } catch (_) {
      return false;
    }
  }

  function encodeRepoPath(relPath) {
    return String(relPath || '')
      .split('/')
      .filter(Boolean)
      .map(seg => encodeURIComponent(seg))
      .join('/');
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  async function apiFetch(relPath, options = {}, tokenOverride = '', repoOverride = '') {
    const token = tokenOverride || getToken();
    if (!token) throw new Error('未连接私有库：请先输入 GitHub Token');
    const repo = repoOverride || getRepo();
    const method = options.method || 'GET';
    const isRead = method === 'GET';
    const url = `https://api.github.com/repos/${repo}/contents/${encodeRepoPath(relPath)}${isRead ? `?ref=${DEFAULT_BRANCH}&_t=${Date.now()}` : ''}`;
    const headers = Object.assign({
      Authorization: `Bearer ${token}`,
      Accept: options.accept || 'application/vnd.github.raw+json',
    }, options.headers || {});
    return fetch(url, {
      method,
      headers,
      body: options.body,
      cache: 'no-store',
    });
  }

  async function fetchText(relPath, tokenOverride = '', repoOverride = '') {
    const resp = await apiFetch(relPath, { accept: 'application/vnd.github.raw+json' }, tokenOverride, repoOverride);
    if (resp.status === 404) return null;
    if (!resp.ok) {
      const msg = await resp.text().catch(() => '');
      throw new Error(`读取 ${relPath} 失败 (HTTP ${resp.status})${msg ? ': ' + msg.slice(0, 120) : ''}`);
    }
    return resp.text();
  }

  async function fetchJson(relPath, tokenOverride = '', repoOverride = '') {
    const text = await fetchText(relPath, tokenOverride, repoOverride);
    if (text === null) return null;
    return JSON.parse(text);
  }

  async function getFileSha(relPath) {
    const clean = String(relPath || '').replace(/^\/+|\/+$/g, '');
    const slash = clean.lastIndexOf('/');
    const parentDir = slash >= 0 ? clean.slice(0, slash) : '';
    const fileName = slash >= 0 ? clean.slice(slash + 1) : clean;
    const repo = getRepo();
    const token = getToken();
    const listUrl = parentDir
      ? `https://api.github.com/repos/${repo}/contents/${encodeRepoPath(parentDir)}?ref=${DEFAULT_BRANCH}&_t=${Date.now()}`
      : `https://api.github.com/repos/${repo}/contents?ref=${DEFAULT_BRANCH}&_t=${Date.now()}`;
    const resp = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      cache: 'no-store',
    });
    if (resp.status === 404) return '';
    if (!resp.ok) {
      throw new Error(`读取 ${relPath} SHA 失败 (HTTP ${resp.status})`);
    }
    const entries = await resp.json();
    if (!Array.isArray(entries)) return '';
    const hit = entries.find(e => e && (e.path === clean || e.name === fileName));
    return String(hit && hit.sha ? hit.sha : '');
  }

  async function putContentBase64(relPath, base64Content, message, attempt = 0) {
    const sha = await getFileSha(relPath);
    const payload = {
      message: message || `sync: update ${relPath}`,
      content: base64Content,
      branch: DEFAULT_BRANCH,
    };
    if (sha) payload.sha = sha;
    const resp = await apiFetch(relPath, {
      method: 'PUT',
      accept: 'application/vnd.github+json',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (resp.status === 409 && attempt < 1) {
      return putContentBase64(relPath, base64Content, message, attempt + 1);
    }
    if (!resp.ok) {
      const err = await resp.text().catch(() => '');
      throw new Error(`写入 ${relPath} 失败 (HTTP ${resp.status})${err ? ': ' + err.slice(0, 140) : ''}`);
    }
    return resp.json();
  }

  async function putText(relPath, text, message) {
    return putContentBase64(relPath, utf8ToBase64(String(text || '')), message);
  }

  async function putJson(relPath, data, message) {
    return putText(relPath, JSON.stringify(data, null, 2) + '\n', message);
  }

  function injectDialogStyles() {
    if (document.getElementById('ielts-bank-dialog-styles')) return;
    const style = document.createElement('style');
    style.id = 'ielts-bank-dialog-styles';
    style.textContent = `
      .ib-overlay {
        position: fixed; inset: 0; z-index: 99999;
        background: rgba(10, 11, 14, .45);
        display: flex; align-items: center; justify-content: center;
        padding: 16px;
        font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
      }
      .ib-card {
        width: 100%; max-width: 440px;
        background: var(--surface, #ffffff); color: var(--text, #111318);
        border: 1px solid var(--border, #e3e5ea);
        border-radius: var(--radius-lg, 12px);
        padding: 24px;
        box-shadow: var(--shadow-lg, 0 16px 40px rgba(16, 18, 24, .16));
      }
      .ib-card h2 {
        margin: 0 0 8px; font-size: 20px; line-height: 28px; font-weight: 600;
        letter-spacing: -0.01em; color: var(--text, #111318);
      }
      .ib-card p { margin: 0 0 14px; font-size: 13px; color: var(--text-2, #4a4f5c); line-height: 1.6; }
      .ib-card code {
        padding: 1px 6px; border-radius: 5px; background: var(--surface-2, #f2f3f5);
        font-size: 12px; color: var(--primary-text, #4b56c0);
        font-family: var(--font-mono, ui-monospace, Menlo, Consolas, monospace);
      }
      .ib-card label { display: block; font-size: 12px; font-weight: 500; margin: 12px 0 6px; color: var(--text-2, #4a4f5c); }
      .ib-input-wrap { position: relative; display: flex; align-items: center; }
      .ib-card input {
        width: 100%; box-sizing: border-box; height: 36px; padding: 0 11px;
        border: 1px solid var(--border-strong, #cfd3da); border-radius: var(--radius, 8px);
        font-size: 14px; outline: none;
        background: var(--surface, #ffffff); color: var(--text, #111318);
        transition: border-color 120ms ease, box-shadow 120ms ease;
      }
      .ib-input-wrap input { padding-right: 54px; }
      .ib-toggle-vis {
        position: absolute; right: 6px; height: 26px; padding: 0 8px;
        border: none; border-radius: 6px; background: transparent;
        color: var(--text-2, #4a4f5c); font-size: 12px; font-weight: 500; cursor: pointer;
      }
      .ib-toggle-vis:hover { background: var(--surface-hover, #eef0f3); color: var(--text, #111318); }
      .ib-card input:focus {
        border-color: var(--primary, #5e6ad2);
        box-shadow: 0 0 0 3px var(--primary-ring, rgba(94, 106, 210, .35));
      }
      .ib-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 20px; }
      .ib-btn {
        height: 34px; padding: 0 14px; border-radius: var(--radius, 8px);
        border: 1px solid var(--border-strong, #cfd3da);
        background: var(--surface, #ffffff); color: var(--text, #111318);
        font-size: 14px; font-weight: 500; cursor: pointer;
        transition: background 120ms ease, transform 120ms ease;
      }
      .ib-btn:hover { background: var(--surface-hover, #eef0f3); }
      .ib-btn:active:not(:disabled) { transform: scale(.98); }
      .ib-btn.primary {
        background: var(--primary, #5e6ad2); border-color: var(--primary, #5e6ad2);
        color: #ffffff;
      }
      .ib-btn.primary:hover { background: var(--primary-hover, #4f5bc4); border-color: var(--primary-hover, #4f5bc4); }
      .ib-btn:disabled { opacity: .45; cursor: not-allowed; }
      .ib-err { margin-top: 8px; font-size: 12px; color: var(--danger, #d6363c); min-height: 16px; }
      @media (max-width: 639px) {
        .ib-overlay { align-items: flex-end; padding: 0; }
        .ib-card { max-width: 100%; border-radius: 12px 12px 0 0; padding-bottom: calc(24px + env(safe-area-inset-bottom, 0px)); }
        .ib-card input { font-size: 16px; height: 44px; }
      }
    `;
    document.head.appendChild(style);
  }

  function showLoginDialog() {
    injectDialogStyles();
    return new Promise(resolve => {
      const old = document.getElementById('ib-login-overlay');
      if (old) old.remove();
      const overlay = document.createElement('div');
      overlay.id = 'ib-login-overlay';
      overlay.className = 'ib-overlay';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.innerHTML = `
        <div class="ib-card">
          <h2>连接雅思私有库</h2>
          <p>输入仅授权 <code>${getRepo()}</code>（<code>Contents: Read and write</code>）的 GitHub Fine-grained Token。连接后可同步阅读机考、口语 AI 与写作课堂。</p>
          <label for="ib-repo">私有仓库</label>
          <input id="ib-repo" type="text" value="${getRepo()}" autocomplete="off">
          <label for="ib-token">GitHub Token</label>
          <div class="ib-input-wrap">
            <input id="ib-token" type="password" placeholder="github_pat_..." autocomplete="off">
            <button type="button" class="ib-toggle-vis" id="ib-toggle-vis">显示</button>
          </div>
          <div id="ib-err" class="ib-err"></div>
          <div class="ib-actions">
            <button type="button" class="ib-btn" id="ib-cancel">取消</button>
            <button type="button" class="ib-btn primary" id="ib-ok">验证并保存</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);
      const repoInput = overlay.querySelector('#ib-repo');
      const tokenInput = overlay.querySelector('#ib-token');
      const toggleVis = overlay.querySelector('#ib-toggle-vis');
      const errEl = overlay.querySelector('#ib-err');
      const okBtn = overlay.querySelector('#ib-ok');
      const cancelBtn = overlay.querySelector('#ib-cancel');
      tokenInput.focus();

      toggleVis.addEventListener('click', () => {
        const showing = tokenInput.type === 'text';
        tokenInput.type = showing ? 'password' : 'text';
        toggleVis.textContent = showing ? '显示' : '隐藏';
      });

      const onKey = e => { if (e.key === 'Escape') close(false); };
      document.addEventListener('keydown', onKey);

      const close = ok => {
        document.removeEventListener('keydown', onKey);
        overlay.remove();
        resolve(ok);
      };
      cancelBtn.addEventListener('click', () => close(false));
      overlay.addEventListener('click', e => { if (e.target === overlay) close(false); });

      async function verify() {
        const repoVal = repoInput.value.trim() || DEFAULT_REPO;
        const tok = tokenInput.value.trim();
        if (!tok) {
          errEl.textContent = '请粘贴 GitHub Token';
          return;
        }
        okBtn.disabled = true;
        okBtn.textContent = '验证中…';
        errEl.textContent = '';
        try {
          const resp = await fetch(`https://api.github.com/repos/${repoVal}`, {
            headers: {
              Authorization: `Bearer ${tok}`,
              Accept: 'application/vnd.github+json',
            },
            cache: 'no-store',
          });
          if (!resp.ok) throw new Error(`仓库验证失败 (HTTP ${resp.status})，请检查 Token 权限`);
          setRepo(repoVal);
          setToken(tok);
          close(true);
        } catch (err) {
          errEl.textContent = err && err.message ? err.message : '验证失败';
          okBtn.disabled = false;
          okBtn.textContent = '验证并保存';
        }
      }

      okBtn.addEventListener('click', verify);
      tokenInput.addEventListener('keydown', e => { if (e.key === 'Enter') verify(); });
    });
  }

  consumeTokenFromHash();

  global.IeltsBank = {
    DEFAULT_REPO,
    getToken,
    setToken,
    getRepo,
    setRepo,
    isAuthenticated: () => Boolean(getToken()),
    consumeTokenFromHash,
    fetchText,
    fetchJson,
    putText,
    putJson,
    showLoginDialog,
  };
})(typeof window !== 'undefined' ? window : globalThis);
