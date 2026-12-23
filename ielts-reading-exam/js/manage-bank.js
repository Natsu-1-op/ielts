/* Online manager for Natsu-1-op/ielts-bank reading catalog */
(function initManageBank() {
  'use strict';

  const bank = window.__GITHUB_BANK__;
  const statusEl = document.getElementById('status');
  const countLabel = document.getElementById('countLabel');
  const tableBody = document.getElementById('examTable');
  const searchInput = document.getElementById('searchInput');
  const catFilter = document.getElementById('catFilter');
  const freqFilter = document.getElementById('freqFilter');
  const monthFilter = document.getElementById('monthFilter');
  const editModal = document.getElementById('editModal');

  let manifest = {};
  let explManifest = {};
  let editingId = '';

  function setStatus(text, tone = '') {
    statusEl.textContent = text;
    statusEl.dataset.tone = tone;
  }

  function extractJsonFromText(rawText, fallbackId = '') {
    const trimmed = String(rawText || '').trim();
    if (!trimmed) throw new Error('内容为空');
    if (trimmed.startsWith('{')) {
      return { id: fallbackId, payload: JSON.parse(trimmed) };
    }
    // Support registered JS files: __READING_*_DATA__.register("id", { ... });
    const match = trimmed.match(/\.register\s*\(\s*["']([^"']+)["']\s*,\s*(\{[\s\S]*\})\s*\)\s*;?\s*\}\s*\)\s*\(/);
    if (match) {
      return { id: fallbackId || match[1], payload: JSON.parse(match[2]) };
    }
    const generic = trimmed.match(/\.register\s*\(\s*["']([^"']+)["']\s*,\s*(\{[\s\S]*\})\s*\)/);
    if (generic) {
      return { id: fallbackId || generic[1], payload: JSON.parse(generic[2]) };
    }
    throw new Error('无法解析为 JSON 或 register(...) JS 格式');
  }

  function normalizeFreq(val) {
    const s = String(val || '').trim();
    if (/^high$/i.test(s)) return '高频';
    if (/^medium$/i.test(s)) return '中频';
    if (/^low$/i.test(s)) return '低频';
    return s;
  }

  function freqBadgeClass(freq) {
    if (freq === '高频') return 'high';
    if (freq === '中频') return 'medium';
    if (freq === '低频') return 'low';
    return '';
  }

  function renderTable() {
    const q = searchInput.value.trim().toLowerCase();
    const cat = catFilter.value;
    const freq = freqFilter.value;
    const month = monthFilter.value.trim().toLowerCase();

    const rows = Object.entries(manifest)
      .filter(([id, item]) => {
        if (!item || typeof item !== 'object') return false;
        if (cat && item.category !== cat) return false;
        if (freq && normalizeFreq(item.frequency) !== freq) return false;
        if (month && !String(item.frequencyMonth || '').toLowerCase().includes(month)) return false;
        if (q && !id.toLowerCase().includes(q) && !String(item.title || '').toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => a[0].localeCompare(b[0]));

    countLabel.textContent = String(rows.length);
    tableBody.innerHTML = '';
    for (const [id, item] of rows) {
      const tr = document.createElement('tr');
      const freqText = normalizeFreq(item.frequency);
      tr.innerHTML = `
        <td><code></code></td>
        <td></td>
        <td></td>
        <td><span class="pill ${freqBadgeClass(freqText)}"></span></td>
        <td></td>
        <td><button type="button" data-edit="${id}">编辑标签</button></td>
      `;
      tr.children[0].firstChild.textContent = id;
      tr.children[1].textContent = item.title || '';
      tr.children[2].textContent = item.category || '';
      tr.children[3].firstChild.textContent = freqText || '-';
      tr.children[4].textContent = item.frequencyMonth || '-';
      tableBody.appendChild(tr);
    }
  }

  tableBody.addEventListener('click', e => {
    const btn = e.target.closest('[data-edit]');
    if (btn && btn.dataset.edit) openEdit(btn.dataset.edit);
  });

  function openEdit(id) {
    editingId = id;
    const item = manifest[id] || {};
    document.getElementById('editIdLabel').textContent = id;
    document.getElementById('editTitle').value = item.title || '';
    document.getElementById('editCat').value = item.category || 'P1';
    document.getElementById('editFreq').value = normalizeFreq(item.frequency) || '高频';
    document.getElementById('editMonth').value = item.frequencyMonth || '';
    editModal.hidden = false;
  }

  async function loadAll() {
    if (!bank.isAuthenticated()) {
      await bank.showLoginModal(false);
    }
    setStatus('正在从 GitHub 拉取最新目录…');
    try {
      manifest = await bank.fetchRawJson('reading/manifest.json') || {};
      explManifest = await bank.fetchRawJson('reading/explanations-manifest.json') || {};
      renderTable();
      setStatus(`已连接 ${bank.getRepo()} · 共 ${Object.keys(manifest).length} 篇题目`, 'ok');
    } catch (err) {
      setStatus(`读取失败：${err.message || err}`, 'err');
    }
  }

  document.getElementById('refreshBtn').addEventListener('click', loadAll);
  [searchInput, monthFilter].forEach(el => el.addEventListener('input', renderTable));
  [catFilter, freqFilter].forEach(el => el.addEventListener('change', renderTable));
  document.getElementById('cancelEditBtn').addEventListener('click', () => { editModal.hidden = true; });

  document.getElementById('editForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!editingId || !manifest[editingId]) return;
    const btn = document.getElementById('saveEditBtn');
    btn.disabled = true;
    try {
      manifest[editingId] = Object.assign({}, manifest[editingId], {
        title: document.getElementById('editTitle').value.trim(),
        category: document.getElementById('editCat').value,
        frequency: document.getElementById('editFreq').value,
        frequencyMonth: document.getElementById('editMonth').value.trim(),
      });
      await bank.putJson('reading/manifest.json', manifest, `chore: update metadata for ${editingId}`);
      if (typeof bank.invalidateCache === 'function') bank.invalidateCache();
      editModal.hidden = true;
      renderTable();
      setStatus(`已保存并推送 ${editingId} 的标签，所有设备刷新即生效。`, 'ok');
    } catch (err) {
      setStatus(`保存失败：${err.message || err}`, 'err');
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById('uploadForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = document.getElementById('uploadBtn');
    btn.disabled = true;
    try {
      const examFile = document.getElementById('examFile').files[0];
      const explFile = document.getElementById('explFile').files[0];
      const mediaFiles = Array.from(document.getElementById('mediaFiles').files || []);
      const rawText = examFile ? await examFile.text() : document.getElementById('examText').value;
      const customId = document.getElementById('uploadId').value.trim();
      const freq = document.getElementById('uploadFreq').value;
      const month = document.getElementById('uploadMonth').value.trim();

      const fallbackId = customId || (examFile ? examFile.name.replace(/\.(json|js)$/i, '') : '');
      const parsed = extractJsonFromText(rawText, fallbackId);
      const examId = String(customId || (parsed.payload && parsed.payload.examId) || parsed.id || '').trim();
      if (!examId) throw new Error('未能识别 examId，请填写「自定义题目 ID」');

      setStatus(`正在上传题目 ${examId}…`);
      await bank.putJson(`reading/exams/${examId}.json`, parsed.payload, `feat: add/update reading exam ${examId}`);

      for (const mf of mediaFiles) {
        setStatus(`正在上传配图 ${mf.name}…`);
        await bank.putFile(`reading/media/${mf.name}`, mf, `feat: upload reading media ${mf.name}`);
      }

      if (explFile) {
        const explText = await explFile.text();
        const parsedExpl = extractJsonFromText(explText, examId);
        setStatus(`正在上传解析 ${examId}…`);
        await bank.putJson(`reading/explanations/${examId}.json`, parsedExpl.payload, `feat: add/update explanation ${examId}`);
        const em = (parsedExpl.payload && parsedExpl.payload.meta) || {};
        explManifest[examId] = {
          examId,
          dataKey: examId,
          title: em.title || examId,
          file: `reading/explanations/${examId}.json`,
        };
        await bank.putJson('reading/explanations-manifest.json', explManifest, `chore: update explanations manifest for ${examId}`);
      }

      const meta = (parsed.payload && parsed.payload.meta) || {};
      manifest[examId] = Object.assign({}, manifest[examId] || {}, {
        examId,
        dataKey: examId,
        title: meta.title || (manifest[examId] && manifest[examId].title) || examId,
        category: meta.category || (manifest[examId] && manifest[examId].category) || 'P1',
        frequency: freq || normalizeFreq(meta.frequency),
        frequencyMonth: month || meta.frequencyMonth || (manifest[examId] && manifest[examId].frequencyMonth) || '',
        hasHtml: true,
        hasPdf: false,
        sourceKind: 'generated-reading',
        file: `reading/exams/${examId}.json`,
      });
      await bank.putJson('reading/manifest.json', manifest, `chore: update manifest for ${examId}`);
      if (typeof bank.invalidateCache === 'function') bank.invalidateCache();
      renderTable();
      document.getElementById('uploadForm').reset();
      setStatus(`上传成功：${examId} 已写入 ${bank.getRepo()}，机考首页刷新即可使用。`, 'ok');
    } catch (err) {
      setStatus(`上传失败：${err.message || err}`, 'err');
    } finally {
      btn.disabled = false;
    }
  });

  loadAll();
})();
