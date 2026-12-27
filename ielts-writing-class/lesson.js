'use strict';

const $ = id => document.getElementById(id);
const key = 'ielts-writing-class-v1';
const timerStorageKey = 'ielts-writing-class-timer-v1';
const reasonStorageKey = 'ielts-writing-class-reasons-v1';
const limit = 3_000_000;
let data = {active: '', lessons: {}, drafts: {}};
let timers = {};
let reasonChains = {};
let lesson;
let copyFeedbackTimer;
let timerInterval;
const status = message => { $('status').textContent = message; };

try {
  const storedTimers = JSON.parse(localStorage.getItem(timerStorageKey));
  if (storedTimers && typeof storedTimers === 'object') timers = storedTimers;
} catch {}
try {
  const storedReasons = JSON.parse(localStorage.getItem(reasonStorageKey));
  if (storedReasons && typeof storedReasons === 'object') reasonChains = storedReasons;
} catch {}

function saveReasons() {
  try { localStorage.setItem(reasonStorageKey, JSON.stringify(reasonChains)); } catch {}
}

const FOUR_STEP_TEMPLATE = '1. 立场：\n2. 核心理由：\n3. 为什么成立：\n4. 例子或结果：';

function formatLegacyReasons(arr) {
  if (!Array.isArray(arr) || !arr.some(Boolean)) return '';
  const labels = ['立场', '核心理由', '为什么成立', '例子或结果'];
  return arr.map((v, i) => String(v || '').trim() ? `${i + 1}. ${labels[i] || '要点'}：${String(v).trim()}` : '').filter(Boolean).join('\n');
}

function getOutlineText(lessonId = lesson ? lesson.id : '') {
  if (!lessonId) return '';
  const raw = reasonChains[lessonId];
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) return formatLegacyReasons(raw);
  return '';
}

function readOutlineText() {
  const el = $('outline-input');
  return el ? el.value.trim() : '';
}

function readOutlineLines() {
  const text = readOutlineText();
  return text ? text.split(/\r?\n/).map(s => s.trim()).filter(Boolean) : [];
}

function syncReasonInputs() {
  if (!lesson) return;
  const text = getOutlineText(lesson.id);
  const el = $('outline-input');
  if (el && el.value !== text) el.value = text;
  const panel = $('reason-chain-panel');
  if (panel) panel.open = Boolean(text.trim());
}

function saveTimers() {
  try { localStorage.setItem(timerStorageKey, JSON.stringify(timers)); } catch {}
}

function defaultTimerMode() {
  const last = lesson && lesson.rounds.at(-1);
  const text = (lesson && (last?.next || lesson.task)) || '';
  if (/(?<!\d)40\s*分钟/.test(text)) return 2400;
  if (/(?<!\d)20\s*分钟/.test(text)) return 1200;
  if (/(?<!\d)12\s*分钟/.test(text)) return 720;
  if (/(?<!\d)10\s*分钟/.test(text)) return 600;
  return last ? 0 : 720;
}

function getTimerState(k = lesson ? draftKey() : '') {
  if (!k) return null;
  if (!Object.hasOwn(timers, k)) {
    timers[k] = {modeSec: defaultTimerMode(), elapsedMs: 0, running: false, startedAt: 0, pausedByUser: false, alerted: false};
  }
  return timers[k];
}

function currentElapsedMs(state) {
  if (!state) return 0;
  return state.running && state.startedAt ? state.elapsedMs + Math.max(0, Date.now() - state.startedAt) : state.elapsedMs;
}

function formatClock(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}

function formatDurationCn(ms) {
  const sec = Math.max(1, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return s + ' 秒';
  return s === 0 ? m + ' 分' : m + ' 分 ' + s + ' 秒';
}

function beepTimerDone() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {}
}

function syncTimerUI() {
  const bar = $('timer-bar');
  if (!bar || !lesson) return;
  const state = getTimerState();
  const elapsedMs = currentElapsedMs(state);
  const elapsedSec = Math.floor(elapsedMs / 1000);
  const modeSec = state.modeSec;

  $('timer-preset').value = String(modeSec);
  $('timer-toggle').textContent = state.running ? '暂停' : (elapsedMs > 0 ? '继续' : '开始');

  bar.classList.remove('is-running', 'is-warning', 'is-overtime');
  if (modeSec > 0) {
    const remainingSec = modeSec - elapsedSec;
    if (remainingSec <= 0) {
      const overSec = -remainingSec;
      $('timer-display').textContent = '00:00';
      $('timer-note').textContent = overSec > 0 ? '已到时 · 超时 +' + formatClock(overSec) : '已到时 · 可继续收尾';
      bar.classList.add('is-overtime');
      if (state.running && !state.alerted) {
        state.alerted = true;
        saveTimers();
        beepTimerDone();
        status('限时已到！可继续收尾，总用时仍在记录。');
      }
    } else if (remainingSec <= 30 && elapsedMs > 0) {
      $('timer-display').textContent = formatClock(remainingSec);
      $('timer-note').textContent = '最后 30 秒：扫一遍 E1/E2';
      bar.classList.add('is-warning');
    } else {
      $('timer-display').textContent = formatClock(remainingSec);
      $('timer-note').textContent = state.running
        ? '计时中 · 复制时自动附带用时'
        : (elapsedMs > 0 ? '已暂停 · 已用 ' + formatDurationCn(elapsedMs) : '打字自动开始计时');
      if (state.running) bar.classList.add('is-running');
    }
  } else {
    $('timer-display').textContent = formatClock(elapsedSec);
    $('timer-note').textContent = state.running
      ? '正计时中 · 复制时自动附带用时'
      : (elapsedMs > 0 ? '已暂停 · 正计时' : '打字自动开始计时');
    if (state.running) bar.classList.add('is-running');
  }
}

function startTimer() {
  const state = getTimerState();
  if (!state || state.running) return;
  state.running = true;
  state.startedAt = Date.now();
  state.pausedByUser = false;
  saveTimers();
  syncTimerUI();
}

function pauseTimer(byUser = true) {
  const state = getTimerState();
  if (!state || !state.running) return;
  state.elapsedMs = currentElapsedMs(state);
  state.running = false;
  state.startedAt = 0;
  if (byUser) state.pausedByUser = true;
  saveTimers();
  syncTimerUI();
}

function resetTimer() {
  const state = getTimerState();
  if (!state) return;
  state.elapsedMs = 0;
  state.running = false;
  state.startedAt = 0;
  state.pausedByUser = false;
  state.alerted = false;
  saveTimers();
  syncTimerUI();
}

function timerSummarySuffix() {
  const state = getTimerState();
  if (!state) return '';
  const elapsedMs = currentElapsedMs(state);
  if (elapsedMs < 1000) return '';
  const used = formatDurationCn(elapsedMs);
  if (state.modeSec > 0) {
    const mins = Math.round(state.modeSec / 60);
    const overMs = elapsedMs - state.modeSec * 1000;
    if (overMs >= 1000) return '（用时 ' + used + ' · ' + mins + ' 分钟限时，超时 ' + formatDurationCn(overMs) + '）';
    return '（用时 ' + used + ' · ' + mins + ' 分钟限时）';
  }
  return '（用时 ' + used + ' · 正计时）';
}

function save() {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    window.WritingCloud?.schedule();
    return true;
  } catch {
    status('浏览器暂时无法保存。请保留这一页，或导出本课记录。');
    return false;
  }
}

function string(value, max) {
  return typeof value === 'string' && value.trim() && value.length <= max;
}

function countWords(text) {
  return (text.match(/[A-Za-z0-9]+(?:[’'-][A-Za-z0-9]+)*/g) || []).length;
}

function countSentences(text) {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/[.!?。！？]+/).filter(part => /[A-Za-z0-9\u4e00-\u9fff]/.test(part)).length;
}

function extractJsonText(raw) {
  const text = String(raw || '').trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) return text.slice(start, end + 1);
  return text;
}

function readLesson(raw) {
  if (raw?.version !== 1 || !/^[a-z0-9][a-z0-9-]{0,79}$/.test(raw.id || '') ||
      !string(raw.title, 200) || !string(raw.prompt, 5000) || !string(raw.task, 5000) ||
      !Array.isArray(raw.rounds) || raw.rounds.length > 100) {
    throw new Error('无法读取这份练习文件。');
  }
  const rounds = raw.rounds.map(round => {
    if (!string(round?.draft, 16000) || !string(round.next, 5000) ||
        !Array.isArray(round.notes) || !round.notes.length || round.notes.length > 30) {
      throw new Error('批注需要包含原稿、至少一条反馈和下一步任务。');
    }
    const notes = round.notes.map(note => {
      if (!string(note?.quote, 16000) || !round.draft.includes(note.quote) ||
          !string(note.comment, 5000)) throw new Error('有一条批注找不到对应的原文。');
      return {quote: note.quote, comment: note.comment};
    });
    return {draft: round.draft, notes, next: round.next};
  });
  const normalized = {version: 1, id: raw.id, title: raw.title, prompt: raw.prompt, task: raw.task, rounds};
  if (raw.initialEvidence && typeof raw.initialEvidence === 'object') {
    normalized.initialEvidence = raw.initialEvidence;
  }
  return normalized;
}

function accept(raw) {
  const incoming = readLesson(raw);
  const existing = Object.hasOwn(data.lessons, incoming.id) ? data.lessons[incoming.id] : null;
  const sameRounds = existing && existing.rounds.slice(0, incoming.rounds.length).every(
    (round, i) => JSON.stringify(round) === JSON.stringify(incoming.rounds[i]));
  const sameDrafts = existing && incoming.rounds.length === existing.rounds.length &&
    existing.rounds.every((round, i) => round.draft === incoming.rounds[i].draft);
  if (existing && (
      existing.prompt !== incoming.prompt || existing.task !== incoming.task ||
      (!sameRounds && !sameDrafts)
  )) throw new Error('这份文件与本机已保存的练习内容有冲突，请核对后重新导入。');

  if (!existing || incoming.rounds.length >= existing.rounds.length) data.lessons[incoming.id] = incoming;
  const savedKey = incoming.id + ':' + incoming.rounds.length;
  const previousDraft = existing && data.drafts[incoming.id + ':' + existing.rounds.length];
  if (existing && incoming.rounds.length === existing.rounds.length + 1 &&
      previousDraft && previousDraft !== incoming.rounds.at(-1).draft && !Object.hasOwn(data.drafts, savedKey)) {
    data.drafts[savedKey] = previousDraft;
  }
  const exportedDraft = raw.pending;
  if (string(exportedDraft, 16000) && !Object.hasOwn(data.drafts, savedKey)) {
    data.drafts[savedKey] = exportedDraft;
  }
  if (raw.initialEvidence && typeof raw.initialEvidence.outline === 'string' && raw.initialEvidence.outline.trim()) {
    reasonChains[incoming.id] = raw.initialEvidence.outline.trim();
    saveReasons();
  } else if (raw.initialEvidence && Array.isArray(raw.initialEvidence.reasonChainZh) && raw.initialEvidence.reasonChainZh.some(Boolean)) {
    reasonChains[incoming.id] = formatLegacyReasons(raw.initialEvidence.reasonChainZh);
    saveReasons();
  }
  pauseTimer(false);
  data.active = incoming.id;
  render();
  if (!save()) return false;
  status(existing && incoming.rounds.length < existing.rounds.length
    ? '已打开本课较新的记录。' : incoming.rounds.length ? '已载入最新批注和下一步任务。' : '已载入练习。');
  return true;
}

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function renderRound(round, index) {
  const item = element('details', '', 'card');
  const words = countWords(round.draft);
  const heading = (index === 0 ? '初稿的批注' : '第 ' + index + ' 次改稿的批注') + '（' + words + ' 词）';
  item.append(element('summary', heading));
  item.append(renderOriginal(round), ...renderNotes(round, false));
  item.append(element('p', '当时的下一步\n' + round.next, 'review-task'));
  return item;
}

function renderOriginal(round) {
  const original = element('p', '', 'english record-text');
  original.lang = 'en';
  const quotes = round.notes
    .map(note => ({quote: note.quote, start: round.draft.indexOf(note.quote)}))
    .sort((a, b) => a.start - b.start || b.quote.length - a.quote.length);
  let offset = 0;
  for (const {quote, start} of quotes) {
    if (start < offset) continue;
    original.append(round.draft.slice(offset, start), element('mark', quote));
    offset = start + quote.length;
  }
  original.append(round.draft.slice(offset));
  return original;
}

function renderNotes(round, interactive = true) {
  return round.notes.map((note, index) => {
    const annotation = element('div', '', 'annotation');
    const head = element('div', '', 'annotation-head');
    head.append(element('span', '批注 ' + (index + 1) + '/' + round.notes.length, 'note-index'));
    if (interactive) {
      const badge = element('span', '✓ 已修改', 'note-badge');
      badge.hidden = true;
      head.append(badge);
      annotation.dataset.quote = note.quote;
    }
    const quote = element('blockquote', note.quote);
    quote.lang = 'en';
    annotation.append(head, quote, element('p', note.comment));
    return annotation;
  });
}

function syncAnnotationStates() {
  const notes = [...$('active-notes').querySelectorAll('.annotation[data-quote]')];
  if (!notes.length) {
    $('notes-progress').textContent = '';
    $('notes-progress').classList.remove('is-all-done');
    return;
  }
  const text = $('draft').value;
  let done = 0;
  for (const note of notes) {
    const isModified = !text.includes(note.dataset.quote);
    note.classList.toggle('is-done', isModified);
    const badge = note.querySelector('.note-badge');
    if (badge) badge.hidden = !isModified;
    if (isModified) done++;
  }
  const progress = $('notes-progress');
  const allDone = done === notes.length;
  progress.classList.toggle('is-all-done', allDone);
  progress.textContent = allDone
    ? '✓ 本轮 ' + notes.length + ' 条已全部修改'
    : '已改 ' + done + ' / ' + notes.length + ' 条';
}

function scrollToOffset(textarea, offset) {
  const style = getComputedStyle(textarea);
  const mirror = document.createElement('div');
  mirror.style.cssText = [
    'position:absolute', 'left:-9999px', 'top:0', 'visibility:hidden',
    'white-space:pre-wrap', 'overflow-wrap:break-word',
    'width:' + textarea.clientWidth + 'px',
    'font:' + style.font,
    'line-height:' + style.lineHeight,
    'padding:' + style.padding,
    'border:' + style.borderWidth + ' solid transparent',
    'box-sizing:border-box'
  ].join(';');
  mirror.textContent = textarea.value.slice(0, offset);
  document.body.append(mirror);
  const height = mirror.getBoundingClientRect().height;
  mirror.remove();
  textarea.scrollTop = Math.max(0, height - textarea.clientHeight / 3);
}

function selectQuote(quote) {
  const textarea = $('draft');
  const start = textarea.value.indexOf(quote);
  if (start < 0) return false;
  textarea.focus();
  textarea.setSelectionRange(start, start + quote.length);
  scrollToOffset(textarea, start);
  return true;
}

function draftKey() {
  return lesson.id + ':' + lesson.rounds.length;
}

function copyButtonDefaultText() {
  return lesson && lesson.rounds.length ? '复制改稿发给老师' : '复制初稿发给老师';
}

function updateRestore() {
  const last = lesson && lesson.rounds.at(-1);
  $('restore').hidden = !last || !last.draft || $('draft').value === last.draft;
}

function wordTargetForPreset() {
  const sec = Number($('timer-preset') && $('timer-preset').value || 0);
  if (sec === 1200) return 150;
  if (sec === 2400) return 250;
  return 0;
}

function updateCount() {
  const text = $('draft').value;
  const empty = !text.trim();
  $('copy').disabled = empty;
  if ($('gh-submit-lesson')) $('gh-submit-lesson').disabled = empty;
  const words = countWords(text);
  const sentences = countSentences(text);
  const target = wordTargetForPreset();
  if (target > 0) {
    $('count').textContent = sentences + ' 句 · ' + words + ' / ' + target + ' 词';
    $('count').classList.toggle('is-target-met', words >= target);
  } else {
    $('count').textContent = sentences + ' 句 · ' + words + ' 词';
    $('count').classList.remove('is-target-met');
  }
}

function render() {
  lesson = data.lessons[data.active] || Object.values(data.lessons)[0];
  if (lesson) data.active = lesson.id;
  $('lessons').replaceChildren(...Object.values(data.lessons).map(entry => new Option(entry.title, entry.id)));
  $('lesson-select').hidden = !lesson;
  $('lesson').hidden = !lesson;
  $('export').hidden = !lesson;
  if ($('gh-refresh-lesson')) $('gh-refresh-lesson').hidden = !lesson;
  $('empty').hidden = Boolean(lesson);
  if (!lesson) return;
  $('lessons').value = lesson.id;
  $('title').textContent = lesson.title;
  $('prompt').textContent = lesson.prompt;
  const last = lesson.rounds.at(-1);
  $('task').textContent = last ? last.next : lesson.task;
  $('draft-label').textContent = last ? '我的第 ' + lesson.rounds.length + ' 次改稿' : '我的初稿';
  clearTimeout(copyFeedbackTimer);
  $('copy').textContent = copyButtonDefaultText();
  const nextDraft = data.drafts[draftKey()] ?? last?.draft ?? '';
  if ($('draft').value !== nextDraft) $('draft').value = nextDraft;
  syncReasonInputs();
  updateCount();
  updateRestore();
  $('review').hidden = !last;
  $('review-original').open = false;
  $('active-notes').replaceChildren(...(last ? renderNotes(last, true) : []));
  $('active-original').replaceChildren(...(last ? [renderOriginal(last)] : []));
  syncAnnotationStates();
  syncTimerUI();
  $('history').hidden = !last;
  $('rounds').replaceChildren(...lesson.rounds.map(renderRound).reverse());
}

function openLink() {
  const payload = new URLSearchParams(location.hash.slice(1)).get('lesson');
  if (!payload) return;
  try {
    if (payload.length > limit) throw new Error('练习链接太长，请使用 JSON 文件。');
    if (accept(JSON.parse(payload))) history.replaceState(null, '', location.pathname + location.search);
  } catch (error) {
    status(error instanceof SyntaxError ? '练习链接无法读取，请重新打开老师发给你的链接。' : error.message);
  }
}

try {
  const stored = JSON.parse(localStorage.getItem(key));
  if (stored?.lessons && stored.drafts) data = stored;
} catch {
  status('浏览器未能读取上次的记录。可以重新导入本课文件。');
}

$('lessons').onchange = event => {
  pauseTimer(false);
  data.active = event.target.value;
  render();
  if (save()) status('');
};
$('load').onclick = () => $('file').click();

function importText(text) {
  try {
    if (text.length > limit) throw new Error('这份练习内容太大。');
    const cleaned = extractJsonText(text);
    return accept(JSON.parse(cleaned));
  } catch (error) {
    status(error instanceof SyntaxError ? '请提供有效的练习 JSON（支持直接复制聊天里的代码块）。' : error.message);
    return false;
  }
}

$('paste-clipboard').onclick = async () => {
  if (!navigator.clipboard?.readText) {
    $('paste-panel').open = true;
    $('payload').focus();
    status('请把老师发来的 JSON 粘贴到下方输入框。');
    return;
  }
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) {
      $('paste-panel').open = true;
      $('payload').focus();
      status('剪贴板是空的，请先复制老师发来的 JSON。');
      return;
    }
    if (!importText(text)) {
      $('paste-panel').open = true;
      $('payload').value = text;
      $('payload').focus();
    } else {
      $('paste-panel').open = false;
    }
  } catch {
    $('paste-panel').open = true;
    $('payload').focus();
    status('浏览器未授予剪贴板读取权限，请在下方粘贴。');
  }
};

$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  try {
    if (file.size > limit) throw new Error('这份练习文件太大。');
    importText(await file.text());
  } catch (error) {
    status(error.message);
  } finally {
    $('file').value = '';
  }
};
$('paste').onsubmit = event => {
  event.preventDefault();
  if (!importText($('payload').value)) return;
  $('payload').value = '';
  $('paste-panel').open = false;
};
$('draft').oninput = () => {
  const timerState = getTimerState();
  if (timerState && !timerState.running && timerState.elapsedMs === 0 && !timerState.pausedByUser && $('draft').value.trim()) {
    startTimer();
  }
  data.drafts[draftKey()] = $('draft').value;
  if (save()) status('');
  updateCount();
  updateRestore();
  syncAnnotationStates();
};
$('timer-toggle').onclick = () => {
  const state = getTimerState();
  if (!state) return;
  if (state.running) pauseTimer(true);
  else startTimer();
};
$('timer-reset').onclick = () => {
  resetTimer();
  status('计时已重置。');
};
$('timer-preset').onchange = event => {
  const state = getTimerState();
  if (!state) return;
  state.modeSec = Number(event.target.value) || 0;
  state.alerted = false;
  saveTimers();
  syncTimerUI();
  updateCount();
};
timerInterval = setInterval(syncTimerUI, 250);
$('restore').onclick = () => {
  const last = lesson && lesson.rounds.at(-1);
  if (!last) return;
  $('draft').value = last.draft;
  data.drafts[draftKey()] = last.draft;
  if (save()) updateCount();
  updateRestore();
  syncAnnotationStates();
  status('已恢复为本轮原文，按批注继续改。');
};
$('active-notes').addEventListener('click', event => {
  const note = event.target.closest('.annotation');
  if (!note || !note.dataset.quote) return;
  for (const other of $('active-notes').querySelectorAll('.annotation.is-active')) {
    other.classList.remove('is-active');
  }
  note.classList.add('is-active');
  if (!selectQuote(note.dataset.quote)) {
    $('review-original').open = true;
    status('这句已经修改过了，可在下方「对照上一版原文」查看原句。');
    return;
  }
  if (window.innerWidth < 760) {
    $('editor').scrollIntoView({block: 'center', behavior: 'smooth'});
  }
});
$('editor').onsubmit = async event => {
  event.preventDefault();
  pauseTimer(true);
  const outlineText = readOutlineText();
  const outlineBlock = outlineText ? '写前提纲：\n' + outlineText + '\n\n' : '';
  const context = '练习：' + lesson.id + '\n' + $('draft-label').textContent + timerSummarySuffix() + '\n\n' + outlineBlock;
  try {
    await navigator.clipboard.writeText(context + $('draft').value);
    status('已复制。把草稿粘贴到聊天中，老师就能基于原文批注。');
    $('copy').textContent = '✓ 已复制，去聊天粘贴';
    clearTimeout(copyFeedbackTimer);
    copyFeedbackTimer = setTimeout(() => { $('copy').textContent = copyButtonDefaultText(); }, 2200);
  } catch {
    $('draft').focus();
    $('draft').select();
    status('已选中草稿，请手动复制到聊天中。');
  }
};

if ($('outline-input')) {
  $('outline-input').addEventListener('input', () => {
    if (!lesson) return;
    reasonChains[lesson.id] = $('outline-input').value;
    saveReasons();
  });
}
if ($('outline-tpl-4')) {
  $('outline-tpl-4').addEventListener('click', () => {
    const el = $('outline-input');
    if (!el) return;
    el.value = el.value.trim() ? el.value.trimEnd() + '\n' + FOUR_STEP_TEMPLATE : FOUR_STEP_TEMPLATE;
    if (lesson) { reasonChains[lesson.id] = el.value; saveReasons(); }
    el.focus();
  });
}
if ($('outline-clear')) {
  $('outline-clear').addEventListener('click', () => {
    const el = $('outline-input');
    if (!el) return;
    el.value = '';
    if (lesson) { reasonChains[lesson.id] = ''; saveReasons(); }
    el.focus();
  });
}

async function ensureBankAuth() {
  const bank = window.IeltsBank;
  if (!bank) throw new Error('云端同步模块未加载');
  if (!bank.isAuthenticated()) {
    const ok = await bank.showLoginDialog();
    if (!ok) return null;
  }
  return bank;
}

async function loadLessonFromBank(targetId = '') {
  const bank = await ensureBankAuth();
  if (!bank) return;
  status('正在从私有库加载课程…');
  let lessonId = targetId;
  if (!lessonId) {
    const active = await bank.fetchJson('writing/active-lesson.json');
    if (!active || !active.lessonId) {
      status('云端还没有当前课（老师开新题后会写入 writing/active-lesson.json）。');
      return;
    }
    lessonId = String(active.lessonId).trim();
  }
  const raw = await bank.fetchJson(`writing/lessons/${lessonId}.json`);
  if (!raw) {
    status(`未在云端找到课程 writing/lessons/${lessonId}.json。`);
    return;
  }
  accept(raw);
}

if ($('gh-load-lesson')) {
  $('gh-load-lesson').onclick = async () => {
    const btn = $('gh-load-lesson');
    btn.disabled = true;
    try {
      await loadLessonFromBank('');
    } catch (err) {
      status('云端加载失败：' + (err && err.message ? err.message : err));
    } finally {
      btn.disabled = false;
    }
  };
}

if ($('gh-refresh-lesson')) {
  $('gh-refresh-lesson').onclick = async () => {
    if (!lesson) return;
    const btn = $('gh-refresh-lesson');
    btn.disabled = true;
    try {
      await loadLessonFromBank(lesson.id);
    } catch (err) {
      status('刷新批注失败：' + (err && err.message ? err.message : err));
    } finally {
      btn.disabled = false;
    }
  };
}

if ($('gh-submit-lesson')) {
  $('gh-submit-lesson').onclick = async () => {
    if (!lesson) return;
    const draftText = $('draft').value.trim();
    if (!draftText) return;
    const btn = $('gh-submit-lesson');
    btn.disabled = true;
    pauseTimer(true);
    try {
      const bank = await ensureBankAuth();
      if (!bank) return;
      status('正在提交草稿到私有库…');
      const relPath = `writing/lessons/${lesson.id}.json`;
      const remote = await bank.fetchJson(relPath).catch(() => null);
      const base = (remote && typeof remote === 'object' && remote.id === lesson.id)
        ? remote
        : {version: 1, id: lesson.id, title: lesson.title, prompt: lesson.prompt, task: lesson.task, rounds: lesson.rounds};
      const elapsedMs = currentElapsedMs(getTimerState());
      const elapsedStr = elapsedMs >= 5000 ? formatDurationCn(elapsedMs) : '未计时';
      const nowIso = new Date().toISOString();
      const outlineText = readOutlineText();
      const outlineLines = readOutlineLines();
      const payload = Object.assign({}, base, {
        title: lesson.title,
        prompt: lesson.prompt,
        task: lesson.task,
        rounds: Array.isArray(base.rounds) && base.rounds.length >= lesson.rounds.length ? base.rounds : lesson.rounds,
        pending: draftText,
        pendingMeta: {
          roundIndex: lesson.rounds.length,
          elapsed: elapsedStr,
          wordCount: countWords(draftText),
          submittedAt: nowIso,
        },
      });
      if (lesson.rounds.length === 0 || !payload.initialEvidence) {
        payload.initialEvidence = Object.assign({}, payload.initialEvidence || {}, {
          outline: outlineText || (payload.initialEvidence && payload.initialEvidence.outline) || '',
          reasonChainZh: outlineLines.length ? outlineLines : (payload.initialEvidence && payload.initialEvidence.reasonChainZh) || [],
          elapsed: elapsedStr,
          submittedAt: nowIso,
        });
      }
      await bank.putJson(relPath, payload, `study: writing submit ${lesson.id} round ${lesson.rounds.length}`);
      await bank.putJson('writing/active-lesson.json', {lessonId: lesson.id, updatedAt: nowIso}, `chore: set active writing lesson ${lesson.id}`);
      status('已提交云端 ✓ 现在在聊天里回复「交稿」即可，老师批完点「刷新批注」。');
      btn.textContent = '✓ 已提交云端';
      setTimeout(() => { btn.textContent = '提交云端给老师'; }, 2400);
    } catch (err) {
      status('云端提交失败：' + (err && err.message ? err.message : err));
    } finally {
      updateCount();
    }
  };
}
$('export').onclick = () => {
  const record = {...lesson, pending: $('draft').value};
  const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], {type:'application/json'}));
  const link = element('a');
  link.href = url;
  link.download = lesson.id + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
window.addEventListener('storage', event => {
  if (event.key !== key || !event.newValue) return;
  try {
    const stored = JSON.parse(event.newValue);
    if (stored?.lessons && stored.drafts) {
      data = stored;
      render();
    }
  } catch {}
});
window.addEventListener('hashchange', openLink);
render();
openLink();
