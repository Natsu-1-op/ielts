/* GitHub Private Bank Adapter for Online IELTS Reading Exam (IELTS Atlas shell) */
(function initGithubBankClient(global) {
  'use strict';

  const DEFAULT_REPO = 'Natsu-1-op/ielts-bank';
  const DEFAULT_BRANCH = 'main';
  const TOKEN_KEY = 'ielts_reading_bank_token';
  const REPO_KEY = 'ielts_reading_bank_repo';
  const LAST_CHECKSUM_KEY = 'ielts_reading_bank_last_checksum';
  const LAST_SYNC_AT_KEY = 'ielts_reading_bank_last_sync_at';
  const UPLOADED_ATTEMPTS_KEY = 'ielts_reading_bank_uploaded_attempts';
  const MANIFEST_CACHE_KEY = 'ielts_reading_bank_manifest_cache_v1';
  const EXPL_MANIFEST_CACHE_KEY = 'ielts_reading_bank_expl_manifest_cache_v1';
  const CACHE_TTL_MS = 5 * 60 * 1000;

  const state = {
    manifest: null,
    explManifest: null,
    manifestPromise: null,
    explManifestPromise: null,
    mediaUrlCache: new Map(),
    examInflight: new Map(),
    explInflight: new Map(),
    syncing: false,
    syncTimer: null,
    suppressAutoSync: false,
    barEl: null,
    statusEl: null,
    readyResolve: null,
    readyPromise: null,
  };

  function getToken() {
    try { return String(localStorage.getItem(TOKEN_KEY) || '').trim(); } catch (_) { return ''; }
  }

  function setToken(token) {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, String(token).trim());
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

  function readSessionCache(key) {
    try {
      const raw = sessionStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.at || Date.now() - parsed.at > CACHE_TTL_MS) return null;
      return parsed.data || null;
    } catch (_) {
      return null;
    }
  }

  function writeSessionCache(key, data) {
    try {
      sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), data }));
    } catch (_) {}
  }

  function invalidateCache() {
    state.manifest = null;
    state.explManifest = null;
    state.manifestPromise = null;
    state.explManifestPromise = null;
    try {
      sessionStorage.removeItem(MANIFEST_CACHE_KEY);
      sessionStorage.removeItem(EXPL_MANIFEST_CACHE_KEY);
    } catch (_) {}
  }

  function formatClock(isoStr) {
    try {
      const d = isoStr ? new Date(isoStr) : new Date();
      if (Number.isNaN(d.getTime())) return '';
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    } catch (_) {
      return '';
    }
  }

  function setRepo(repo) {
    try {
      const clean = String(repo || '').trim() || DEFAULT_REPO;
      localStorage.setItem(REPO_KEY, clean);
    } catch (_) {}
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

  async function apiFetch(relPath, options = {}, tokenOverride = '') {
    const token = tokenOverride || getToken();
    if (!token) throw new Error('未登录：缺少 GitHub 访问令牌');
    const repo = getRepo();
    const method = options.method || 'GET';
    const isRead = method === 'GET';
    const url = `https://api.github.com/repos/${repo}/contents/${encodeRepoPath(relPath)}${isRead ? `?ref=${DEFAULT_BRANCH}&_t=${Date.now()}` : ''}`;
    const headers = Object.assign({
      'Authorization': `Bearer ${token}`,
      'Accept': options.accept || 'application/vnd.github.raw+json',
    }, options.headers || {});
    const resp = await fetch(url, {
      method,
      headers,
      body: options.body,
      cache: 'no-store',
    });
    return resp;
  }

  async function fetchRawJson(relPath, tokenOverride = '') {
    const resp = await apiFetch(relPath, { accept: 'application/vnd.github.raw+json' }, tokenOverride);
    if (resp.status === 404) return null;
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      throw new Error(`读取 ${relPath} 失败 (HTTP ${resp.status})${errText ? ': ' + errText.slice(0, 120) : ''}`);
    }
    return resp.json();
  }

  async function fetchRawBlobUrl(relPath) {
    if (state.mediaUrlCache.has(relPath)) return state.mediaUrlCache.get(relPath);
    const resp = await apiFetch(relPath, { accept: 'application/vnd.github.raw+json' });
    if (!resp.ok) return '';
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    state.mediaUrlCache.set(relPath, url);
    return url;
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
      message: message || `chore: update ${relPath}`,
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
      throw new Error(`写入 ${relPath} 失败 (HTTP ${resp.status})${err ? ': ' + err.slice(0, 160) : ''}`);
    }
    return resp.json();
  }

  async function putJson(relPath, data, message, options = {}) {
    const jsonText = options && options.compact
      ? JSON.stringify(data)
      : (JSON.stringify(data, null, 2) + '\n');
    return putContentBase64(relPath, utf8ToBase64(jsonText), message);
  }

  async function putFile(relPath, file, message) {
    const buf = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < buf.length; i += chunk) {
      binary += String.fromCharCode.apply(null, buf.subarray(i, i + chunk));
    }
    return putContentBase64(relPath, btoa(binary), message);
  }

  function normalizeManifestEntries(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [id, item] of Object.entries(raw)) {
      if (!item || typeof item !== 'object') continue;
      const dataKey = String(item.dataKey || item.examId || id);
      out[id] = Object.assign({}, item, {
        examId: String(item.examId || id),
        dataKey,
        hasHtml: true,
        script: item.script || `./${dataKey}.js`,
      });
    }
    return out;
  }

  async function ensureManifest() {
    if (state.manifest) return state.manifest;
    if (!state.manifestPromise) {
      state.manifestPromise = (async () => {
        const cached = readSessionCache(MANIFEST_CACHE_KEY);
        const normalized = cached
          ? normalizeManifestEntries(cached)
          : normalizeManifestEntries(await fetchRawJson('reading/manifest.json'));
        if (!cached && Object.keys(normalized).length) {
          writeSessionCache(MANIFEST_CACHE_KEY, normalized);
        }
        state.manifest = normalized;
        if (typeof global.__REBUILD_READING_MANIFEST__ === 'function') {
          global.__REBUILD_READING_MANIFEST__(normalized);
        } else {
          global.__READING_EXAM_MANIFEST__ = normalized;
        }
        return normalized;
      })().catch(err => {
        state.manifestPromise = null;
        throw err;
      });
    }
    return state.manifestPromise;
  }

  async function ensureExplanationManifest() {
    if (state.explManifest) return state.explManifest;
    if (!state.explManifestPromise) {
      state.explManifestPromise = (async () => {
        const cached = readSessionCache(EXPL_MANIFEST_CACHE_KEY);
        const normalized = cached && typeof cached === 'object'
          ? cached
          : (await fetchRawJson('reading/explanations-manifest.json')) || {};
        if (!cached && Object.keys(normalized).length) {
          writeSessionCache(EXPL_MANIFEST_CACHE_KEY, normalized);
        }
        state.explManifest = normalized;
        global.__READING_EXPLANATION_MANIFEST__ = normalized;
        return normalized;
      })().catch(err => {
        state.explManifestPromise = null;
        throw err;
      });
    }
    return state.explManifestPromise;
  }

  async function rewriteMediaUrlsInHtml(html) {
    if (!html || typeof html !== 'string' || !html.includes('media/')) return html;
    const matches = Array.from(new Set(html.match(/media\/[A-Za-z0-9._-]+/g) || []));
    if (!matches.length) return html;
    let out = html;
    for (const rel of matches) {
      const blobUrl = await fetchRawBlobUrl(`reading/${rel}`).catch(() => '');
      if (blobUrl) {
        out = out.split(`"${rel}"`).join(`"${blobUrl}"`).split(`'${rel}'`).join(`'${blobUrl}'`);
      }
    }
    return out;
  }

  async function rewriteExamMedia(dataset) {
    if (!dataset || typeof dataset !== 'object') return dataset;
    const clone = JSON.parse(JSON.stringify(dataset));
    if (clone.passage && Array.isArray(clone.passage.blocks)) {
      for (const blk of clone.passage.blocks) {
        if (blk && typeof blk.html === 'string') {
          blk.html = await rewriteMediaUrlsInHtml(blk.html);
        }
      }
    }
    if (Array.isArray(clone.questionGroups)) {
      for (const grp of clone.questionGroups) {
        if (grp && typeof grp.bodyHtml === 'string') {
          grp.bodyHtml = await rewriteMediaUrlsInHtml(grp.bodyHtml);
        }
        if (grp && typeof grp.leadHtml === 'string') {
          grp.leadHtml = await rewriteMediaUrlsInHtml(grp.leadHtml);
        }
      }
    }
    return clone;
  }

  async function ensureExamDataset(dataKey) {
    const key = String(dataKey || '').trim();
    if (!key) throw new Error('reading_exam_key_missing');
    const registry = global.__READING_EXAM_DATA__;
    if (registry && typeof registry.has === 'function' && registry.has(key)) {
      return registry.get(key);
    }
    if (state.examInflight.has(key)) return state.examInflight.get(key);
    const p = (async () => {
      const manifest = await ensureManifest();
      const entry = manifest[key];
      const filePath = (entry && entry.file) || `reading/exams/${key}.json`;
      const raw = await fetchRawJson(filePath);
      if (!raw) throw new Error(`reading_exam_dataset_missing:${key}`);
      const ready = await rewriteExamMedia(raw);
      if (registry && typeof registry.register === 'function') {
        registry.register(key, ready);
      }
      return ready;
    })().finally(() => {
      state.examInflight.delete(key);
    });
    state.examInflight.set(key, p);
    return p;
  }

  async function ensureExplanation(examId) {
    const key = String(examId || '').trim();
    if (!key) return null;
    const registry = global.__READING_EXPLANATION_DATA__;
    if (registry && typeof registry.has === 'function' && registry.has(key)) {
      return registry.get(key);
    }
    if (state.explInflight.has(key)) return state.explInflight.get(key);
    const p = (async () => {
      const manifest = await ensureExplanationManifest().catch(() => ({}));
      const entry = manifest[key] || Object.values(manifest).find(e => e && (e.examId === key || e.dataKey === key));
      const dataKey = (entry && entry.dataKey) || key;
      if (registry && typeof registry.has === 'function' && registry.has(dataKey)) {
        return registry.get(dataKey);
      }
      const filePath = (entry && entry.file) || `reading/explanations/${dataKey}.json`;
      const raw = await fetchRawJson(filePath).catch(() => null);
      if (!raw) return null;
      if (registry && typeof registry.register === 'function') {
        registry.register(dataKey, raw);
      }
      return raw;
    })().finally(() => {
      state.explInflight.delete(key);
    });
    state.explInflight.set(key, p);
    return p;
  }

  function getUploadedAttemptsSet() {
    try {
      const arr = JSON.parse(localStorage.getItem(UPLOADED_ATTEMPTS_KEY) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_) {
      return new Set();
    }
  }

  function saveUploadedAttemptsSet(set) {
    try {
      localStorage.setItem(UPLOADED_ATTEMPTS_KEY, JSON.stringify(Array.from(set).slice(-1000)));
    } catch (_) {}
  }

  function setStatus(text, tone = '') {
    if (!state.statusEl) return;
    state.statusEl.textContent = text;
    state.statusEl.dataset.tone = tone;
  }

  async function pullAndMergeProgress() {
    if (!global.AppData || !global.AppData.backups) return false;
    setStatus('正在拉取云端进度…', 'busy');
    const remote = await fetchRawJson('reading/progress/appdata-backup.json');
    if (!remote || !remote.data) {
      setStatus(`云端已连接 · ${Object.keys(state.manifest || {}).length} 篇`, 'ok');
      return false;
    }
    const lastChecksum = (() => {
      try { return localStorage.getItem(LAST_CHECKSUM_KEY) || ''; } catch (_) { return ''; }
    })();
    if (remote.checksum && remote.checksum === lastChecksum) {
      const clock = formatClock((() => { try { return localStorage.getItem(LAST_SYNC_AT_KEY) || ''; } catch (_) { return ''; } })());
      setStatus(`云端已同步${clock ? ' ' + clock : ''} · ${Object.keys(state.manifest || {}).length} 篇`, 'ok');
      return false;
    }
    state.suppressAutoSync = true;
    try {
      const preview = await global.AppData.backups.previewImport(remote.data, { practiceMode: 'merge' });
      const res = await global.AppData.backups.commitImport(preview.id, {
        operationId: `gh_pull_${Date.now()}`,
        confirmDestructive: preview.destructive === true,
      });
      if (res && res.committed) {
        if (remote.checksum) {
          try { localStorage.setItem(LAST_CHECKSUM_KEY, remote.checksum); } catch (_) {}
        }
        try { localStorage.setItem(LAST_SYNC_AT_KEY, new Date().toISOString()); } catch (_) {}
        setStatus(`已合并云端进度 · ${Object.keys(state.manifest || {}).length} 篇`, 'ok');
        return true;
      }
    } catch (err) {
      console.warn('[GithubBank] pull merge failed:', err);
      setStatus('合并云端进度失败，保留本机数据', 'warn');
    } finally {
      setTimeout(() => { state.suppressAutoSync = false; }, 1500);
    }
    return false;
  }

  function safeFilenamePart(str) {
    return String(str || 'exam').replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'exam';
  }

  async function uploadNewAttempts() {
    if (!global.AppData || !global.AppData.practice) return 0;
    let records = [];
    try {
      if (typeof global.AppData.practice.list === 'function') {
        const res = await global.AppData.practice.list({ projection: 'full' }).catch(() => null);
        records = Array.isArray(res) ? res : (Array.isArray(res && res.records) ? res.records : []);
        if (!records.length) {
          const light = await global.AppData.practice.list({ projection: 'light' }).catch(() => null);
          records = Array.isArray(light) ? light : (Array.isArray(light && light.records) ? light.records : []);
        }
      }
    } catch (_) {}
    if (!records.length) return 0;
    const uploaded = getUploadedAttemptsSet();
    let count = 0;
    for (const rec of records) {
      const id = String(rec && (rec.id || rec.recordId || rec.sessionId) || '').trim();
      if (!id || uploaded.has(id)) continue;
      const tsRaw = rec.timestamp || rec.completedAt || rec.date || new Date().toISOString();
      const d = new Date(tsRaw);
      const pad = n => String(n).padStart(2, '0');
      const stamp = Number.isNaN(d.getTime())
        ? `${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`
        : `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
      const examId = safeFilenamePart(rec.examId || rec.passageId || 'reading');
      const shortId = safeFilenamePart(id).slice(-8);
      const relPath = `reading/attempts/${stamp}_${examId}_${shortId}.json`;
      await putJson(relPath, rec, `study: reading attempt ${examId} (${stamp})`);
      uploaded.add(id);
      saveUploadedAttemptsSet(uploaded);
      count += 1;
    }
    return count;
  }

  async function pushProgress(reason = 'manual') {
    if (state.syncing || !getToken() || !global.AppData || !global.AppData.backups) return;
    state.syncing = true;
    setStatus('正在同步到 GitHub…', 'busy');
    try {
      const snapshot = await global.AppData.backups.export();
      const lastChecksum = (() => {
        try { return localStorage.getItem(LAST_CHECKSUM_KEY) || ''; } catch (_) { return ''; }
      })();
      if (snapshot && snapshot.checksum && snapshot.checksum !== lastChecksum) {
        const envelope = {
          updatedAt: new Date().toISOString(),
          reason,
          checksum: snapshot.checksum,
          data: snapshot,
        };
        await putJson('reading/progress/appdata-backup.json', envelope, `sync: reading progress (${reason})`, { compact: true });
        try { localStorage.setItem(LAST_CHECKSUM_KEY, snapshot.checksum); } catch (_) {}
      }
      const attemptCount = await uploadNewAttempts().catch(() => 0);
      const syncedAt = new Date().toISOString();
      try { localStorage.setItem(LAST_SYNC_AT_KEY, syncedAt); } catch (_) {}
      const n = Object.keys(state.manifest || {}).length;
      const clock = formatClock(syncedAt);
      const suffix = attemptCount > 0 ? `（新传 ${attemptCount} 条）` : '';
      setStatus(`云端已同步${clock ? ' ' + clock : ''} · ${n} 篇${suffix}`, 'ok');
    } catch (err) {
      console.warn('[GithubBank] push failed:', err);
      setStatus(`同步失败：${err.message || err}`, 'warn');
    } finally {
      state.syncing = false;
    }
  }

  function scheduleAutoPush(reason) {
    if (state.suppressAutoSync || !getToken()) return;
    clearTimeout(state.syncTimer);
    state.syncTimer = setTimeout(() => {
      state.syncTimer = null;
      pushProgress(reason);
    }, 1500);
  }

  function injectStyles() {
    if (document.getElementById('gh-bank-styles')) return;
    const style = document.createElement('style');
    style.id = 'gh-bank-styles';
    style.textContent = `
      .gh-bank-overlay {
        position: fixed; inset: 0; z-index: 99999;
        background: rgba(247, 245, 240, 0.95);
        backdrop-filter: blur(8px);
        display: flex; align-items: center; justify-content: center;
        padding: 20px; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", sans-serif;
      }
      .gh-bank-card {
        width: 100%; max-width: 440px; background: #ffffff;
        border: 1px solid #e6e1d6; border-top: 3px solid #b81c24; border-radius: 12px;
        padding: 26px 26px 22px; box-shadow: 0 12px 32px rgba(26, 29, 35, .1);
        color: #1a1d23;
      }
      .gh-bank-card h2 {
        margin: 0 0 8px; font-size: 20px; font-weight: 700; letter-spacing: .03em;
        font-family: "Songti SC", "Noto Serif SC", "Source Han Serif SC", "STSong", Georgia, serif;
      }
      .gh-bank-card p { margin: 0 0 14px; font-size: 13px; color: #4e5562; line-height: 1.6; }
      .gh-bank-card code { padding: 1px 5px; border-radius: 4px; background: #f1eee6; color: #004b8d; font-size: 12px; }
      .gh-bank-card label { display: block; font-size: 12px; font-weight: 600; margin: 12px 0 6px; color: #4e5562; }
      .gh-bank-card input {
        width: 100%; box-sizing: border-box; padding: 10px 12px;
        border: 1px solid #d6d0c2; border-radius: 8px; font-size: 14px; outline: none;
        background: #ffffff; color: #1a1d23;
      }
      .gh-bank-card input:focus { border-color: #004b8d; box-shadow: 0 0 0 3px rgba(0,75,141,.12); }
      .gh-bank-btn {
        margin-top: 16px; width: 100%; padding: 11px 16px; border: 0; border-radius: 8px;
        background: #004b8d; color: #fff; font-size: 14px; font-weight: 600; cursor: pointer;
      }
      .gh-bank-btn:hover:not(:disabled) { background: #003a70; }
      .gh-bank-btn:disabled { opacity: .6; cursor: not-allowed; }
      .gh-bank-err { margin-top: 10px; font-size: 12px; color: #b81c24; min-height: 16px; }
      .gh-bank-bar {
        position: fixed; right: 16px; bottom: 16px; z-index: 9990;
        display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
        background: rgba(255,255,255,.94); backdrop-filter: blur(8px);
        border: 1px solid #e6e1d6; border-radius: 999px;
        padding: 6px 12px; box-shadow: 0 6px 18px rgba(26,29,35,.08);
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Segoe UI", sans-serif;
        font-size: 12px; color: #1a1d23;
      }
      .gh-bank-status[data-tone="ok"] { color: #2e7562; font-weight: 600; }
      .gh-bank-status[data-tone="busy"] { color: #004b8d; }
      .gh-bank-status[data-tone="warn"] { color: #b81c24; font-weight: 600; }
      .gh-bank-bar button, .gh-bank-bar a {
        border: 1px solid #d6d0c2; background: #f7f5f0; color: #4e5562;
        border-radius: 6px; padding: 4px 10px; font-size: 12px;
        text-decoration: none; cursor: pointer; line-height: 1.3;
      }
      .gh-bank-bar button:hover, .gh-bank-bar a:hover { background: #e7eef6; border-color: #004b8d; color: #004b8d; }
      .gh-bank-bar button.danger { color: #b81c24; }
      .pdf-unavailable-state, .exam-item-pdf-unavailable { display: none !important; }
    `;
    document.head.appendChild(style);
  }

  function showLoginModal(isExamSubpage = false) {
    injectStyles();
    return new Promise(resolve => {
      const existing = document.getElementById('gh-bank-login');
      if (existing) existing.remove();
      const overlay = document.createElement('div');
      overlay.id = 'gh-bank-login';
      overlay.className = 'gh-bank-overlay';
      overlay.innerHTML = `
        <div class="gh-bank-card">
          <h2>雅思阅读机考 · 私有题库登录</h2>
          <p>公开站点不含任何题目。请输入仅授权 <code>${getRepo()}</code>（<code>Contents: Read and write</code>）的 GitHub Fine-grained Token；登录一次本机长期免登。</p>
          <label for="gh-bank-repo-input">题库仓库</label>
          <input id="gh-bank-repo-input" type="text" value="${getRepo()}" autocomplete="off">
          <label for="gh-bank-token-input">GitHub Token</label>
          <input id="gh-bank-token-input" type="password" placeholder="github_pat_..." autocomplete="off">
          <button id="gh-bank-submit" class="gh-bank-btn" type="button">验证并进入</button>
          <div id="gh-bank-err" class="gh-bank-err"></div>
          ${isExamSubpage ? '<p style="margin-top:10px"><a href="../../../" style="color:#1d4ed8;font-size:12px;">← 返回阅读机考首页</a></p>' : ''}
        </div>
      `;
      document.body.appendChild(overlay);
      const repoInput = overlay.querySelector('#gh-bank-repo-input');
      const tokenInput = overlay.querySelector('#gh-bank-token-input');
      const btn = overlay.querySelector('#gh-bank-submit');
      const errEl = overlay.querySelector('#gh-bank-err');
      tokenInput.focus();

      async function verify() {
        const repoVal = repoInput.value.trim() || DEFAULT_REPO;
        const tok = tokenInput.value.trim();
        if (!tok) {
          errEl.textContent = '请粘贴 GitHub Token';
          return;
        }
        btn.disabled = true;
        btn.textContent = '验证中…';
        errEl.textContent = '';
        setRepo(repoVal);
        try {
          const manifest = normalizeManifestEntries(await fetchRawJson('reading/manifest.json', tok));
          if (!Object.keys(manifest).length) {
            throw new Error('未找到 reading/manifest.json，请检查仓库与权限');
          }
          setToken(tok);
          state.manifest = manifest;
          state.manifestPromise = Promise.resolve(manifest);
          overlay.remove();
          resolve(manifest);
        } catch (err) {
          errEl.textContent = err && err.message ? err.message : '验证失败，请检查 Token 权限';
          btn.disabled = false;
          btn.textContent = '验证并进入';
        }
      }

      btn.addEventListener('click', verify);
      tokenInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') verify();
      });
    });
  }

  function formatMinutes(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}′${String(r).padStart(2, '0')}″`;
  }

  function extractWrongLines(comp) {
    if (!comp || typeof comp !== 'object') return [];
    const items = [];
    for (const [k, v] of Object.entries(comp)) {
      if (!v || typeof v !== 'object' || v.isCorrect === true) continue;
      const qid = v.questionId || k.split('::').pop() || k;
      const ua = (v.userAnswer == null || v.userAnswer === '') ? '（空）' : String(v.userAnswer);
      const ca = v.correctAnswer == null ? '?' : String(v.correctAnswer);
      const qt = v.questionType ? ` [${v.questionType}]` : '';
      items.push(`${qid}: 选「${ua}」→ 正解「${ca}」${qt}`);
    }
    return items;
  }

  function buildReadingTriageMarkdown(rec) {
    const lines = [];
    const when = String(rec.completedAt || rec.timestamp || rec.date || '').slice(0, 16).replace('T', ' ');
    const correct = rec.correctAnswers ?? (rec.scoreInfo && rec.scoreInfo.correct) ?? '?';
    const total = rec.totalQuestions ?? (rec.scoreInfo && rec.scoreInfo.total) ?? '?';
    const pct = rec.percentage != null ? `${Math.round(Number(rec.percentage))}%` : (rec.accuracy != null ? `${Math.round(Number(rec.accuracy) * 100)}%` : '');
    lines.push(`## 阅读机考 AI 体检包`);
    lines.push(`- 标题：${rec.title || rec.examId || '阅读练习'} | 时间：${when}`);
    lines.push(`- 总分：${correct}/${total}${pct ? ` (${pct})` : ''} | 总用时：${formatMinutes(rec.duration)}`);

    if (Array.isArray(rec.suiteEntries) && rec.suiteEntries.length) {
      lines.push(`- 套题分篇：`);
      rec.suiteEntries.forEach((se, idx) => {
        const sc = (se.scoreInfo && se.scoreInfo.correct != null) ? `${se.scoreInfo.correct}/${se.scoreInfo.total}` : (se.browseScore || '');
        const leftPct = se.readingTiming && se.readingTiming.leftRatio != null
          ? ` | #left 纯读 ${Math.round(se.readingTiming.leftRatio * 100)}%` : '';
        lines.push(`  - P${idx + 1}《${se.title || se.examId}》(${se.examId})：${sc} | 用时 ${formatMinutes(se.duration)}${leftPct}`);
        const wrongs = extractWrongLines(se.answerComparison);
        if (wrongs.length) lines.push(`    - 错题(${wrongs.length})：${wrongs.join('；')}`);
      });
    } else {
      const wrongs = extractWrongLines(rec.answerComparison);
      if (wrongs.length) {
        lines.push(`- 错题(${wrongs.length})：`);
        wrongs.forEach(w => lines.push(`  - ${w}`));
      } else {
        lines.push(`- 错题：0 题`);
      }
    }

    if (rec.questionTypeErrorCounts && typeof rec.questionTypeErrorCounts === 'object') {
      const pairs = Object.entries(rec.questionTypeErrorCounts).filter(([, c]) => Number(c) > 0);
      if (pairs.length) {
        lines.push(`- 题型错数：${pairs.map(([t, c]) => `${t}=${c}`).join(', ')}`);
      }
    }
    return lines.join('\n');
  }

  async function copyLatestTriagePack() {
    if (!global.AppData || !global.AppData.practice || typeof global.AppData.practice.list !== 'function') {
      setStatus('本地记录尚未就绪', 'warn');
      return;
    }
    try {
      const full = await global.AppData.practice.list({ projection: 'full' }).catch(() => null);
      let records = Array.isArray(full) ? full : (Array.isArray(full && full.records) ? full.records : []);
      if (!records.length) {
        const light = await global.AppData.practice.list({ projection: 'light' }).catch(() => null);
        records = Array.isArray(light) ? light : (Array.isArray(light && light.records) ? light.records : []);
      }
      if (!records.length) {
        setStatus('还没有可复制的做题记录', 'warn');
        return;
      }
      records.sort((a, b) => Date.parse(b.completedAt || b.timestamp || b.date || 0) - Date.parse(a.completedAt || a.timestamp || a.date || 0));
      const md = buildReadingTriageMarkdown(records[0]);
      await navigator.clipboard.writeText(md);
      setStatus('已复制最新 AI 体检包 ✓', 'ok');
    } catch (err) {
      setStatus(`复制体检包失败：${err && err.message ? err.message : err}`, 'warn');
    }
  }

  function initQuestThemeToggle() {
    const btn = document.getElementById('quest-theme-btn');
    const label = document.getElementById('quest-theme-label');
    if (!btn || btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    const modes = [
      { id: '', label: '纸本' },
      { id: 'sepia', label: '护眼' },
      { id: 'dark', label: '夜间' },
    ];
    function apply(id) {
      if (id) document.documentElement.dataset.theme = id;
      else delete document.documentElement.dataset.theme;
      try {
        if (id) localStorage.setItem('ielts-theme', id);
        else localStorage.removeItem('ielts-theme');
      } catch (_) {}
      const hit = modes.find(m => m.id === id) || modes[0];
      if (label) label.textContent = hit.label;
    }
    apply(document.documentElement.dataset.theme || '');
    btn.addEventListener('click', () => {
      const cur = document.documentElement.dataset.theme || '';
      const idx = modes.findIndex(m => m.id === cur);
      apply(modes[(idx + 1) % modes.length].id);
    });
  }

  function mountSyncBar() {
    initQuestThemeToggle();
    if (document.getElementById('gh-bank-bar')) return;
    injectStyles();
    const bar = document.createElement('div');
    bar.id = 'gh-bank-bar';
    bar.className = 'gh-bank-bar';
    bar.innerHTML = `
      <span class="gh-bank-status" id="gh-bank-status">正在连接…</span>
      <button type="button" id="gh-bank-triage-btn">复制 AI 体检包</button>
      <button type="button" id="gh-bank-sync-btn">同步进度</button>
      <a href="./manage.html">题库管理</a>
      <a href="../">雅思总览</a>
      <button type="button" class="danger" id="gh-bank-logout-btn">退出</button>
    `;
    const slot = document.getElementById('gh-bank-slot');
    (slot || document.body).appendChild(bar);
    state.barEl = bar;
    state.statusEl = bar.querySelector('#gh-bank-status');

    bar.querySelector('#gh-bank-triage-btn').addEventListener('click', copyLatestTriagePack);
    bar.querySelector('#gh-bank-sync-btn').addEventListener('click', async () => {
      invalidateCache();
      await ensureManifest().catch(() => {});
      await ensureExplanationManifest().catch(() => {});
      await pullAndMergeProgress().catch(() => {});
      await pushProgress('manual');
    });
    bar.querySelector('#gh-bank-logout-btn').addEventListener('click', () => {
      if (!confirm('确认清除本机保存的 GitHub Token 并退出登录？（本地未同步记录不会删除）')) return;
      setToken('');
      location.reload();
    });
  }

  async function bootMainPage() {
    try {
      const lic = document.getElementById('license-modal');
      if (lic) lic.remove();
    } catch (_) {}
    mountSyncBar();
    if (!getToken()) {
      setStatus('等待登录', 'warn');
      await showLoginModal(false);
    }
    setStatus('正在加载题库目录…', 'busy');
    try {
      const manifest = await ensureManifest();
      await ensureExplanationManifest().catch(() => ({}));
      if (typeof global.__REBUILD_READING_MANIFEST__ === 'function') {
        global.__REBUILD_READING_MANIFEST__(manifest);
      }
      setStatus(`云端已连接 · ${Object.keys(manifest).length} 篇`, 'ok');

      // Wait briefly for AppData to become ready before syncing progress
      const waitAppData = async () => {
        for (let i = 0; i < 40; i++) {
          if (global.AppData && global.AppData.backups) {
            if (global.AppData.ready) await global.AppData.ready.catch(() => {});
            return true;
          }
          await new Promise(r => setTimeout(r, 250));
        }
        return false;
      };
      if (await waitAppData()) {
        await pullAndMergeProgress().catch(() => {});
        if (typeof global.AppData.backups.onDataCommitted === 'function') {
          global.AppData.backups.onDataCommitted(() => scheduleAutoPush('auto'));
        }
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden' && state.syncTimer) {
            clearTimeout(state.syncTimer);
            state.syncTimer = null;
            pushProgress('hide');
          }
        });
        // Re-ensure exam list renders after any delayed UI boot
        if (typeof global.loadExamList === 'function') {
          try { global.loadExamList(global.completeExamIndex); } catch (_) {}
        }
      }
    } catch (err) {
      console.error('[GithubBank] boot failed:', err);
      setStatus(`加载失败：${err.message || err}`, 'warn');
      if (String(err.message || '').includes('401')) {
        setToken('');
        await showLoginModal(false);
        location.reload();
      }
    }
  }

  consumeTokenFromHash();

  const isUnifiedExamPage = /reading-practice-unified\.html/i.test(global.location?.pathname || '');
  const isManagePage = /manage\.html/i.test(global.location?.pathname || '');

  global.__GITHUB_BANK__ = {
    getToken,
    setToken,
    getRepo,
    setRepo,
    invalidateCache,
    fetchRawJson,
    putJson,
    putFile,
    ensureManifest,
    ensureExplanationManifest,
    ensureExamDataset,
    ensureExplanation,
    pushProgress,
    pullAndMergeProgress,
    showLoginModal,
    isAuthenticated: () => Boolean(getToken()),
  };

  if (isManagePage) {
    // manage-bank.js controls its own UI
    return;
  }

  if (isUnifiedExamPage) {
    if (!getToken()) {
      const promptLogin = () => showLoginModal(true).then(() => location.reload());
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', promptLogin, { once: true });
      } else {
        promptLogin();
      }
    }
    return;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootMainPage, { once: true });
  } else {
    bootMainPage();
  }
})(typeof window !== 'undefined' ? window : globalThis);
