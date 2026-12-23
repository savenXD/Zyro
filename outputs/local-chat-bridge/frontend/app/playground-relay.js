import { fileType } from './attachments.mjs';

const recoveryKey = 'zyro-playground-request';
const tabBlockers = {
  draft: 'Save or clear your ChatGPT draft',
  generating: 'ChatGPT is finishing a reply',
  busy: 'Zyro is handling a prompt in this tab',
  tab_suspended: 'Open the selected ChatGPT tab to resume it',
  composer_missing: 'Open ChatGPT and sign in to show the message box',
  composer_disabled: 'Check why the ChatGPT message box is unavailable',
};

async function request(path, { body, timeout = 7000, signal } = {}) {
  const headers = { 'X-Local-Chat-Bridge': '1' };
  const timeoutSignal = AbortSignal.timeout(timeout);
  const options = { headers, signal: signal ? AbortSignal.any([timeoutSignal, signal]) : timeoutSignal };
  if (body) {
    headers['Content-Type'] = 'application/json';
    options.method = 'POST';
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status });
  return data;
}

export async function getPlaygroundConnection(signal) {
  const { connected, hasChatTab, tabStatus, jobInProgress } = await request('/api/status', { signal });
  if (!connected) return { state: 'disconnected', text: 'Browser extension disconnected' };
  if (jobInProgress) return { state: 'pending', text: 'Zyro is handling a prompt' };
  if (!hasChatTab) return { state: 'ready', text: 'Ready · Zyro will open ChatGPT' };
  if (tabStatus === 'ready' || tabStatus === undefined) return { state: 'ready', text: 'ChatGPT tab connected' };
  return { state: 'pending', text: tabBlockers[tabStatus] ?? 'Waiting to check the ChatGPT composer' };
}

export function getPendingJob() {
  try { return sessionStorage.getItem(recoveryKey); } catch { return null; }
}

function rememberJob(id) {
  try { sessionStorage.setItem(recoveryKey, id); } catch { /* Recovery still works on this page. */ }
}

export function clearPendingJob() {
  try { sessionStorage.removeItem(recoveryKey); } catch { /* Storage may be disabled. */ }
}

function encodeFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({
      name: file.name,
      dataUrl: 'data:' + fileType(file.name) + ';base64,' + reader.result.split(',')[1],
    });
    reader.onerror = () => reject(new Error('Could not read ' + file.name + '.'));
    reader.readAsDataURL(file);
  });
}

export async function followPlaygroundJob({ id, prompt, files = [], signal, onWait, onReconnect }) {
  let attachments;
  if (files.length) {
    try {
      attachments = await Promise.all(files.map(encodeFile));
    } catch (error) {
      return { error: error.message };
    }
    signal.throwIfAborted();
  }
  rememberJob(id);
  if (prompt) {
    try {
      const created = await request('/api/jobs', { body: { prompt, requestId: id, attachments }, signal });
      signal.throwIfAborted();
      id = created.id;
      rememberJob(id);
      onWait();
    } catch (error) {
      signal.throwIfAborted();
      if ((error.status >= 400 && error.status < 500) || error.status === 503) {
        clearPendingJob();
        return { error: error.message };
      }
      onReconnect();
    }
  }

  for (let attempt = 0; ; attempt++) {
    try {
      const job = await request('/api/jobs/' + id + '?wait=1', { timeout: 360_000, signal });
      signal.throwIfAborted();
      if (job.state === 'uncertain') return { ...job, recovery: id };
      clearPendingJob();
      return job;
    } catch (error) {
      signal.throwIfAborted();
      if (error.status === 404) {
        clearPendingJob();
        return { error: error.message };
      }
      if (attempt === 3) {
        return { recovery: id, error: 'The connection was interrupted. Check for the existing reply.' };
      }
      onReconnect();
      await new Promise((resolve) => setTimeout(resolve, 1_500));
    }
  }
}
