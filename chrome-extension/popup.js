const $ = (id) => document.getElementById(id);
const els = {
  setupView: $('setup-view'),
  chatView: $('chat-view'),
  url: $('cfg-url'),
  username: $('cfg-username'),
  password: $('cfg-password'),
  token: $('cfg-token'),
  save: $('save-settings'),
  test: $('test-connection'),
  back: $('back-to-chat'),
  setupStatus: $('setup-status'),
  serverLabel: $('server-label'),
  openSettings: $('open-settings'),
  openDashboard: $('open-dashboard'),
  openDashboardFooter: $('open-dashboard-footer'),
  askInput: $('ask-input'),
  sendBtn: $('send-btn'),
  chatStatus: $('chat-status'),
  answerWrap: $('answer-wrap'),
  answerMeta: $('answer-meta'),
  answerText: $('answer-text'),
  footerEndpoint: $('footer-endpoint'),
};

let config = null;
let sending = false;
let activeJobId = null;
let pollTimer = null;
let pollStartedAt = 0;

function normalizeUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  return s.replace(/\/+$/, '');
}

function prettyServer(url) {
  try { return new URL(url).host; } catch { return url || 'Not configured'; }
}

function setStatus(el, message, kind = '') {
  el.textContent = message || '';
  el.className = 'status' + (kind ? ' ' + kind : '');
}

function showSetup() {
  els.chatView.classList.add('hidden');
  els.setupView.classList.remove('hidden');
  els.back.classList.toggle('hidden', !config?.url);
  setStatus(els.setupStatus, '');
}

function showChat() {
  els.setupView.classList.add('hidden');
  els.chatView.classList.remove('hidden');
  els.serverLabel.textContent = prettyServer(config?.url);
  els.openDashboard.classList.toggle('hidden', !config?.url);
  els.openDashboardFooter.classList.toggle('hidden', !config?.url);
  setTimeout(() => els.askInput.focus(), 20);
}

async function loadConfig() {
  const stored = await chrome.storage.local.get(['hermesDisplayConfig']);
  config = stored.hermesDisplayConfig || null;
  if (config) {
    els.url.value = config.url || '';
    els.username.value = config.username || '';
    els.password.value = config.password || '';
    els.token.value = config.token || '';
    showChat();
  } else {
    showSetup();
  }
}

function readSetupConfig() {
  return {
    url: normalizeUrl(els.url.value),
    username: els.username.value.trim(),
    password: els.password.value,
    token: els.token.value.trim(),
  };
}

async function saveConfig(silent = false) {
  const next = readSetupConfig();
  if (!next.url) {
    setStatus(els.setupStatus, 'Enter the Hermes Display server URL first.', 'err');
    return false;
  }
  config = next;
  await chrome.storage.local.set({ hermesDisplayConfig: config });
  if (!silent) setStatus(els.setupStatus, 'Saved.', 'ok');
  return true;
}

els.save.addEventListener('click', async () => {
  const ok = await saveConfig(false);
  if (ok) {
    els.serverLabel.textContent = prettyServer(config.url);
    const test = await chrome.runtime.sendMessage({ type: 'HERMES_TEST', config });
    if (test?.ok) {
      setStatus(els.setupStatus, `Saved & connected as ${test.user} (${test.method}).`, 'ok');
      setTimeout(showChat, 350);
    } else if (test?.error) {
      setStatus(els.setupStatus, `Saved. ${test.error}`, 'err');
    }
  }
});

els.test.addEventListener('click', async () => {
  const current = readSetupConfig();
  if (!current.url) {
    setStatus(els.setupStatus, 'Enter the server URL first.', 'err');
    return;
  }
  els.test.disabled = true;
  setStatus(els.setupStatus, 'Testing connection…');
  try {
    const test = await chrome.runtime.sendMessage({ type: 'HERMES_TEST', config: current });
    if (test?.ok) setStatus(els.setupStatus, `Connected as ${test.user} (${test.method}).`, 'ok');
    else setStatus(els.setupStatus, test?.error || 'Connection failed.', 'err');
  } finally {
    els.test.disabled = false;
  }
});

els.back.addEventListener('click', () => {
  if (config?.url) showChat();
  else showSetup();
});

els.openSettings.addEventListener('click', () => {
  if (config) {
    els.url.value = config.url || '';
    els.username.value = config.username || '';
    els.password.value = config.password || '';
    els.token.value = config.token || '';
  }
  showSetup();
});

function openDashboard() {
  if (config?.url) chrome.tabs.create({ url: config.url + '/' });
}
els.openDashboard.addEventListener('click', openDashboard);
els.openDashboardFooter.addEventListener('click', openDashboard);

async function saveAnswerToSession(query, answer, meta) {
  try {
    await chrome.storage.session.set({ hermesLastAnswer: { query, answer, meta } });
  } catch { /* session storage optional */ }
}

async function loadAnswerFromSession() {
  try {
    const stored = await chrome.storage.session.get(['hermesLastAnswer']);
    const last = stored.hermesLastAnswer;
    if (last?.answer) {
      showAnswer(last.answer, last.meta || 'Last answer');
    }
  } catch { /* optional */ }
}

function showAnswer(answer, meta) {
  els.answerWrap.classList.remove('hidden');
  els.answerMeta.textContent = meta || 'Hermes replied';
  els.answerText.textContent = answer || '(Hermes replied without text)';
  els.answerWrap.scrollTop = 0;
}

function stopPolling() {
  if (pollTimer) clearTimeout(pollTimer);
  pollTimer = null;
}

async function clearActiveJob() {
  activeJobId = null;
  stopPolling();
  try { await chrome.storage.local.remove(['hermesActiveJob']); } catch { /* optional */ }
}

async function pollActiveJob(jobId) {
  if (!config?.url) return;
  if (activeJobId !== jobId) {
    stopPolling();
    activeJobId = jobId;
    pollStartedAt = Date.now();
  }
  const elapsed = Math.max(0, Math.round((Date.now() - pollStartedAt) / 1000));
  setStatus(els.chatStatus, elapsed > 2 ? `Still working in the background… ${elapsed}s — the TV board is updating.` : 'Still working in the background… you can close this popup.');
  let res;
  try {
    res = await chrome.runtime.sendMessage({ type: 'HERMES_POLL', jobId });
  } catch (err) {
    res = { ok: false, done: false, status: 'network', error: err?.message || 'Extension error.' };
  }
  if (activeJobId !== jobId) return; // a newer query replaced this poll
  if (res?.ok && res.done) {
    const meta = res.revision != null ? `Hermes replied · board rev ${res.revision}` : 'Hermes replied';
    showAnswer(res.answer, meta);
    setStatus(els.chatStatus, 'Done — sent and your TV dashboard is updated.', 'ok');
    await saveAnswerToSession(res.query || '', res.answer, meta);
    await clearActiveJob();
    return;
  }
  if (res?.done) {
    const msg = res.error || 'The query failed.';
    setStatus(els.chatStatus, msg, 'err');
    await clearActiveJob();
    if (/Authentication failed|401/i.test(msg)) showSetup();
    return;
  }
  // Pending or transient network error: keep polling while the popup stays open.
  if (!res?.ok && res?.error) {
    setStatus(els.chatStatus, `Still working — connection hiccup, retrying… (${res.error})`);
  }
  pollTimer = setTimeout(() => pollActiveJob(jobId), 2500);
}

async function resumeActiveJob() {
  if (!config?.url) return;
  try {
    const stored = await chrome.storage.local.get(['hermesActiveJob']);
    const job = stored.hermesActiveJob;
    if (job?.jobId) {
      pollStartedAt = Number(job.startedAt) || Date.now();
      els.answerWrap.classList.add('hidden');
      setStatus(els.chatStatus, 'Resuming background task…');
      pollActiveJob(job.jobId);
    }
  } catch { /* optional */ }
}

async function sendQuery() {
  if (sending) return;
  const query = els.askInput.value.trim();
  if (!query) {
    els.askInput.focus();
    return;
  }
  if (!config?.url) {
    showSetup();
    return;
  }
  sending = true;
  els.sendBtn.disabled = true;
  els.sendBtn.textContent = '…';
  setStatus(els.chatStatus, 'Sending to Hermes Display… the TV board is updating.');
  els.answerWrap.classList.add('hidden');
  try {
    const res = await chrome.runtime.sendMessage({ type: 'HERMES_ASK', query });
    if (res?.ok && res.done) {
      els.askInput.value = '';
      const meta = res.revision != null ? `Hermes replied · board rev ${res.revision}` : 'Hermes replied';
      showAnswer(res.answer, meta);
      setStatus(els.chatStatus, 'Sent — your TV dashboard is updating.', 'ok');
      await saveAnswerToSession(query, res.answer, meta);
      await clearActiveJob();
    } else if (res?.ok && res.pending && res.jobId) {
      els.askInput.value = '';
      const job = { jobId: res.jobId, query, startedAt: Date.now() };
      try { await chrome.storage.local.set({ hermesActiveJob: job }); } catch { /* optional */ }
      setStatus(els.chatStatus, 'Sent — working in the background. You can close this popup; the TV board updates automatically.', 'ok');
      activeJobId = null;
      pollActiveJob(res.jobId);
    } else {
      const msg = res?.error || 'Request failed.';
      setStatus(els.chatStatus, msg, 'err');
    }
  } catch (err) {
    setStatus(els.chatStatus, err?.message || 'Extension error.', 'err');
  } finally {
    sending = false;
    els.sendBtn.disabled = false;
    els.sendBtn.textContent = 'Send';
    els.askInput.focus();
  }
}

els.sendBtn.addEventListener('click', sendQuery);
els.askInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendQuery();
  }
});

loadConfig().then(async () => {
  await loadAnswerFromSession();
  await resumeActiveJob();
});
