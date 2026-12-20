const bridge = 'http://127.0.0.1:8765';
const chatHome = 'https://chatgpt.com/';
const alarm = 'check-chat-bridge';
const actionIcons = {
  idle: { 16: 'zyro-icon-16.png', 32: 'zyro-icon-32.png' },
  active: { 16: 'zyro-on-16.png', 32: 'zyro-on-32.png' },
};
let polling = false;
let reconnectTimer;
let attachmentJob;
const browserIdentity = (async () => {
  if (navigator.userAgent.includes('Edg/')) return 'edge';
  if (typeof navigator.brave?.isBrave === 'function' && await navigator.brave.isBrave().catch(() => false)) return 'brave';
  return 'chrome';
})();

function isChatGPT(url) {
  return typeof url === 'string' && url.startsWith(chatHome);
}

async function request(path, body, signal, tab) {
  const headers = { 'X-Local-Chat-Bridge': '1' };
  if (path === '/worker/next') {
    headers['X-Zyro-Worker-New-Chat'] = '1';
    headers['X-Zyro-Worker-Browser'] = await browserIdentity;
    headers['X-Zyro-Worker-Background'] = '1';
    headers['X-Zyro-Worker-Has-Tab'] = tab ? '1' : '0';
    headers['X-Zyro-Worker-Guarded'] = '1';
    headers['X-Zyro-Worker-Attachments'] = '1';
    if (tab) headers['X-Zyro-Worker-Tab-Status'] = tab.status;
  }
  const timeout = AbortSignal.timeout(body ? 5_000 : 20_000);
  const options = { headers, signal: signal ? AbortSignal.any([timeout, signal]) : timeout };
  if (body) {
    options.method = 'POST';
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const res = await fetch(bridge + path, options);
  if (!res.ok) throw Object.assign(new Error('Local bridge returned HTTP ' + res.status), { status: res.status });
  return res.json();
}

function missingReceiver(error) {
  return error.message.includes('Receiving end does not exist');
}

function tellTab(tabId, message) {
  return chrome.tabs.sendMessage(tabId, message, { frameId: 0 });
}

async function prepareTab(tabId, fresh = false) {
  const tab = await chrome.tabs.get(tabId);
  if (!isChatGPT(tab.url)) throw new Error('Open ChatGPT in the selected tab.');
  if (tab.discarded || tab.frozen) {
    return { ready: false, status: 'tab_suspended', detail: 'Open the selected ChatGPT tab so the browser can resume it.' };
  }
  const probe = { type: 'probe-v2', fresh };
  try {
    const health = await tellTab(tabId, probe);
    if (health?.status) return health;
  } catch (error) {
    if (!missingReceiver(error)) throw error;
  }
  await chrome.scripting.executeScript({ target: { tabId }, files: ['chatgpt.js'] });
  return tellTab(tabId, probe);
}

function oneOffKey(id) {
  return 'oneOffTab:' + id;
}

async function findDefaultTab() {
  const saved = await chrome.storage.session.get(null);
  const tabs = await chrome.tabs.query({ url: chatHome + '*' });
  const manual = tabs.find((tab) => tab.id === saved.tabId);
  if (manual) return manual;

  const available = tabs.filter((tab) => !saved[oneOffKey(tab.id)]);
  const current = available.find((tab) => tab.id === saved.autoTabId);
  if (current) return current;
  available.sort((a, b) => Number(a.discarded || a.frozen || false) - Number(b.discarded || b.frozen || false)
    || (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0));
  const tab = available[0];
  if (tab) await chrome.storage.session.set({ autoTabId: tab.id });
  return tab;
}

async function waitForChatTab(tabId, fresh = false) {
  const deadline = Date.now() + 25_000;
  let detail;
  while (Date.now() < deadline) {
    const current = await chrome.tabs.get(tabId);
    if (isChatGPT(current.url) && (!fresh || new URL(current.url).pathname === '/' && current.status === 'complete')) {
      const health = await prepareTab(tabId, fresh).catch(() => null);
      if (health?.ready) return current;
      detail = health?.detail ?? detail;
      if (['draft', 'generating', 'busy', 'tab_suspended'].includes(health?.status)) throw new Error(detail);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(detail ?? 'The ChatGPT message box did not become available. Check that you are signed in and the tab is awake.');
}

async function openChatTab(windowId, oneOff = false, background = false) {
  const tab = await chrome.tabs.create({ url: chatHome, active: !background, windowId });
  if (oneOff) await chrome.storage.session.set({ [oneOffKey(tab.id)]: true });
  return waitForChatTab(tab.id, true);
}

async function indicate(tabId, active, title = 'Zyro Local') {
  await Promise.all([
    chrome.action.setIcon({ tabId, path: active ? actionIcons.active : actionIcons.idle }),
    chrome.action.setTitle({ tabId, title }),
  ]);
}

async function result(payload) {
  // The relay treats repeated results for the same job as a single completion.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await request('/worker/result', payload);
      return;
    } catch (error) {
      if (error.status === 404 || attempt === 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}

async function readReplyAsset(source, limit) {
  const url = new URL(source);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.oaiusercontent.com') ||
      url.username || url.password || !Number.isSafeInteger(limit) || limit <= 0 || limit > 10 * 1024 * 1024) {
    throw new Error('The reply file is outside Zyro’s download scope.');
  }
  const response = await fetch(url, { credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15_000) });
  if (!response.ok || !response.body) throw new Error('ChatGPT did not provide the file bytes');
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error('reply files exceed 10 MiB total');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let binary = '';
  for (let start = 0; start < size; start += 16_384) {
    binary += String.fromCharCode(...bytes.subarray(start, start + 16_384));
  }
  return { encoded: btoa(binary), mime: response.headers.get('content-type'), name: response.headers.get('content-disposition') };
}

async function poll() {
  if (polling) return;
  clearTimeout(reconnectTimer);
  polling = true;
  let indicatedTabId;
  try {
    while (true) {
      const tab = await findDefaultTab();
      if (indicatedTabId !== undefined && indicatedTabId !== tab?.id) {
        await indicate(indicatedTabId, false).catch(() => {});
      }
      indicatedTabId = tab?.id;
      let health;
      if (tab) {
        health = await prepareTab(tab.id).catch(() => null) ?? { status: 'composer_missing' };
        const title = health.ready ? 'Zyro Local is using this ChatGPT tab.'
          : health.detail ?? 'Waiting for the ChatGPT message box.';
        await indicate(tab.id, health?.ready === true, title).catch(() => {});
      }
      const job = await request('/worker/next', undefined, undefined, health);
      if (job.openChat) {
        if (!tab) {
          const opened = await chrome.tabs.create({ url: chatHome, active: !job.background });
          await chrome.storage.session.set({ autoTabId: opened.id });
        } else if (!job.background) {
          await chrome.tabs.update(tab.id, { active: true });
          await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
        }
        continue;
      }
      if (!job.id) continue;
      try {
        let target = await findDefaultTab();
        const fresh = job.newChat === true || !target;
        if (fresh) {
          target = await openChatTab(target?.windowId, job.newChat === true, job.background === true);
          if (!job.newChat) await chrome.storage.session.set({ autoTabId: target.id });
        } else {
          await waitForChatTab(target.id);
        }
        if (job.attachments?.length && !(await prepareTab(target.id, fresh))?.attachments) {
          throw new Error('Refresh the ChatGPT tab and reload Zyro Local to enable attachments.');
        }
        const message = { type: 'guarded-prompt', id: job.id, prompt: job.prompt, fresh, guarded: job.guarded,
          attachments: job.attachments };
        attachmentJob = { id: job.id, tabId: target.id };
        let ack;
        try {
          ack = await tellTab(target.id, message);
        } catch (error) {
          if (!missingReceiver(error)) throw error;
          await waitForChatTab(target.id, message.fresh);
          ack = await tellTab(target.id, message);
        }
        if (!ack?.accepted) throw new Error(ack?.error || 'The ChatGPT tab did not acknowledge the prompt.');
      } catch (error) {
        if (attachmentJob?.id === job.id) attachmentJob = undefined;
        await result({ id: job.id, error: error.message });
      }
    }
  } catch (error) {
    if (indicatedTabId !== undefined) {
      await indicate(indicatedTabId, false, 'Zyro Local relay disconnected.').catch(() => {});
    }
    console.debug('Local Chat Bridge will reconnect on the next check.', error.message);
    reconnectTimer = setTimeout(poll, 4_000);
  } finally {
    polling = false;
  }
}

async function selectTab(tab) {
  if (tab?.id === undefined || !isChatGPT(tab.url)) throw new Error('Open the ChatGPT tab you want to use first.');
  const previous = await chrome.storage.session.get(['tabId', 'autoTabId']);
  await chrome.storage.session.set({ tabId: tab.id });
  const previousId = previous.tabId ?? previous.autoTabId;
  if (previousId !== undefined && previousId !== tab.id) {
    await indicate(previousId, false).catch(() => {});
  }
  await indicate(tab.id, false, 'Attaching Zyro Local to this ChatGPT tab.');
  await enablePolling();
}

async function popupStatus() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  const selected = await findDefaultTab();
  const relay = await request('/api/status', undefined, AbortSignal.timeout(1_500)).catch(() => null);
  const health = relay?.connected && selected ? await prepareTab(selected.id).catch(() => null) : null;
  return {
    relay: relay !== null,
    connected: relay?.connected === true,
    selected: Boolean(selected),
    ready: health?.ready === true,
    detail: health?.detail,
    busy: relay?.jobInProgress === true,
    canConnect: isChatGPT(tab?.url),
  };
}

async function enablePolling() {
  if (!await chrome.alarms.get(alarm)) await chrome.alarms.create(alarm, { periodInMinutes: 0.5 });
  void poll();
}

chrome.runtime.onInstalled.addListener(() => void enablePolling());
chrome.runtime.onStartup.addListener(() => void enablePolling());
chrome.alarms.onAlarm.addListener(({ name }) => {
  if (name === alarm) void poll();
});

chrome.tabs.onUpdated.addListener(async (id, change, tab) => {
  if (!change.status && !change.url && change.frozen === undefined) return;
  const saved = await chrome.storage.session.get(['tabId', 'autoTabId', oneOffKey(id)]);
  if (id !== saved.tabId && id !== saved.autoTabId && (!isChatGPT(tab.url) || saved[oneOffKey(id)])) return;
  if (!isChatGPT(tab.url)) await indicate(id, false).catch(() => {});
  if (change.url || change.status === 'complete' || change.frozen === false) {
    void poll();
  }
});

chrome.tabs.onRemoved.addListener(async (id) => {
  const saved = await chrome.storage.session.get(['tabId', 'autoTabId', oneOffKey(id)]);
  const removed = [];
  if (saved[oneOffKey(id)]) removed.push(oneOffKey(id));
  if (id === saved.tabId) removed.push('tabId');
  if (id === saved.autoTabId) removed.push('autoTabId');
  if (removed.length) await chrome.storage.session.remove(removed);
  if (id === saved.tabId || id === saved.autoTabId) {
    void poll();
  }
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.url === chrome.runtime.getURL('popup.html')) {
    if (message?.type === 'popup-status') {
      void enablePolling();
      void popupStatus().then(respond, (error) => respond({ error: error.message }));
      return true;
    }
    if (message?.type === 'select-tab') {
      const task = async () => {
        const tab = await chrome.tabs.get(message.tabId);
        await selectTab(tab);
        return { selected: true };
      };
      void task().then(respond, (error) => respond({ error: error.message }));
      return true;
    }
    if (message?.type === 'open-new-chat') {
      const task = async () => {
        const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        const tab = await openChatTab(active?.windowId);
        await selectTab(tab);
        return { selected: true };
      };
      void task().then(respond, (error) => respond({ error: error.message }));
      return true;
    }
    return;
  }
  if (!isChatGPT(sender.url) || sender.frameId !== 0) return;
  const { id, text, error, submitted } = message ?? {};
  if (message?.type === 'reply-asset') {
    if (!attachmentJob || attachmentJob.id !== id || attachmentJob.tabId !== sender.tab?.id) return;
    void readReplyAsset(message.url, message.limit).then(respond, (error) => respond({ error: error.message }));
    return true;
  }
  if (message?.type === 'authorize-submit') {
    void request('/worker/submit', { id }).then(respond, () => respond({ allowed: false }));
    return true;
  }
  if (message?.type === 'job-progress') {
    void request('/worker/progress', { id, submitted }).then(respond, () => respond({}));
    return true;
  }
  if (message?.type !== 'result') return;
  if (attachmentJob?.id === id) attachmentJob = undefined;
  void result({ id, text, error, attachments: message.attachments, attachment_errors: message.attachment_errors }).then(
    () => respond({ delivered: true }),
    (failure) => {
      console.error('Could not return the ChatGPT reply.', failure);
      respond({ delivered: false, expired: failure.status === 404 });
    },
  );
  return true;
});
