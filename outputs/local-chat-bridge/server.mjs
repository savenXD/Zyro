import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';
import { renameSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { makeDownload, platforms, downloadName } from './download.mjs';
import { listFiles } from './site-files.mjs';
import { fileType, fileTypes, inputExtensions, maxFileBytes, maxFiles } from './frontend/app/attachments.mjs';

const host = '127.0.0.1:8765';
const origin = 'http://' + host;
const completionAliases = new Set(['/zyro/gpt-6.2-sol', '/zyro/gpt6.2-sol']);
const model = { id: 'zyro-local', object: 'model', created: 0, owned_by: 'zyro' };
const allowedOrigins = new Set([origin]);
for (const entry of (process.env.ZYRO_ALLOWED_ORIGINS ?? '').split(',').map((value) => value.trim()).filter(Boolean)) {
  const url = new URL(entry);
  if (entry !== url.origin || !['http:', 'https:'].includes(url.protocol) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new Error('ZYRO_ALLOWED_ORIGINS must contain exact loopback origins, such as http://localhost:5173.');
  }
  allowedOrigins.add(entry);
}
const assets = new Map();
const mimeTypes = {
  html: 'text/html', css: 'text/css', js: 'text/javascript', txt: 'text/plain',
  json: 'application/json', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp',
  ico: 'image/x-icon', woff2: 'font/woff2',
};
for (const file of await listFiles('web')) {
  if (file.startsWith('web/downloads/')) continue;
  const name = file.slice('web/'.length);
  const mime = mimeTypes[name.split('.').at(-1)] ?? 'application/octet-stream';
  const body = await readFile(new URL(file, import.meta.url));
  let policy;
  if (mime === 'text/html') {
    const scripts = [...body.toString().matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
      .filter(([, script]) => script)
      .map(([, script]) => "'sha256-" + createHash('sha256').update(script).digest('base64') + "'");
    policy = "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; " +
      "img-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self' " + scripts.join(' ');
  }
  const asset = {
    mime: mime.startsWith('text/') ? mime + '; charset=utf-8' : mime,
    body,
    policy,
  };
  assets.set('/' + name, asset);
  if (name === 'index.html' || name.endsWith('/index.html')) {
    const route = '/' + name.slice(0, -'index.html'.length);
    assets.set(route, asset);
    if (route !== '/') assets.set(route.slice(0, -1), asset);
  }
}
const downloads = new Map();

const jobs = new Map();
const workers = new Map();
const recoveryFile = new URL('.zyro-recovery.json', import.meta.url);
const recoveryTemp = new URL('.zyro-recovery.tmp', import.meta.url);
const resultRetention = 15 * 60_000;
const submissionLease = 75_000;
const unknownSubmission = 'ChatGPT may have received this prompt. Check the conversation before sending it again.';
let activeJob;
const activity = new Map();
const activityBuckets = new Map();
const activityInterval = 5 * 60_000;
let backgroundTabs = false;
let preferredBrowser = 'auto';
let openChatRequested = false;
let lastWorkerBrowser;
const workerReports = new Map();
function activitySeries() {
  const latest = Math.floor(Date.now() / activityInterval) * activityInterval;
  return Array.from({ length: 12 }, (_, index) => {
    const timestamp = latest - (11 - index) * activityInterval;
    return { timestamp, fulfilled: activityBuckets.get(timestamp) ?? 0 };
  });
}
let accepted = 0;
let fulfilled = 0;
let failed = 0;
let uncertain = 0;
const startedAt = Date.now();

function recordActivity(job, state) {
  const previous = job.activityState;
  if (previous === state) return;
  if (!previous && state !== 'queued') return;
  if (previous === 'uncertain') uncertain--;
  job.activityState = state;
  if (state === 'queued') accepted++;
  else if (state === 'done') {
    fulfilled++;
    const timestamp = Math.floor(Date.now() / activityInterval) * activityInterval;
    activityBuckets.set(timestamp, (activityBuckets.get(timestamp) ?? 0) + 1);
    for (const [time] of activityBuckets) if (time < timestamp - 11 * activityInterval) activityBuckets.delete(time);
  }
  else if (state === 'uncertain') uncertain++;
  else if (state === 'error') failed++;
  activity.set(job.id, { id: job.id, state, created: job.created, updated: Date.now() });
  for (const [id] of activity) {
    if (activity.size <= 20) break;
    activity.delete(id);
  }
}
let workerSeen = 0;
let newChatWorkerSeen = 0;
let lastWorkerHadTab = false;
let lastTabStatus;
let attachmentWorkerSeen = 0;
const attachmentRequestLimit = Math.ceil(maxFileBytes / 3) * 4 + 2_000_000;
const expiredFiles = 'The reply files are no longer in the local relay. Open the ChatGPT conversation to download them.';

function isPending(job) {
  return ['queued', 'dispatched', 'running', 'sending', 'submitted'].includes(job.state);
}

function mayHaveSent(job) {
  return ['running', 'sending', 'submitted', 'uncertain'].includes(job.state);
}

function persistRecovery(replacement, now = Date.now()) {
  const entries = [...jobs.values()].filter((job) => job.id !== replacement?.id);
  if (replacement) entries.push(replacement);
  const records = entries.filter((job) => job.recoverable && job.expires > now).map((job) => {
    const { id, idempotencyKey, fingerprint, created, state, expires, deadline, status, text, error, code } = job;
    const attachment_errors = job.attachments?.length ? [...(job.attachment_errors ?? []), expiredFiles] : job.attachment_errors;
    return { id, idempotencyKey, fingerprint, created, state, expires, deadline, status, text, error, code, attachment_errors };
  });
  writeFileSync(recoveryTemp, JSON.stringify(records), { mode: 0o600, flush: true });
  renameSync(recoveryTemp, recoveryFile);
}

const recovered = await readFile(recoveryFile, 'utf8').then(JSON.parse).catch((error) => {
  if (error.code === 'ENOENT') return [];
  throw error;
});
for (const record of recovered) {
  const job = { ...record, recoverable: true };
  const now = Date.now();
  if (!isPending(job) && job.expires <= now) continue;
  if (isPending(job)) {
    if (mayHaveSent(job) && job.expires > now && (job.deadline ?? job.expires) > now) {
      activeJob = job;
    } else if (mayHaveSent(job)) {
      Object.assign(job, { state: 'uncertain', status: 504, error: unknownSubmission,
        code: 'submission_unknown', expires: job.expires + resultRetention });
      if (job.expires <= now) continue;
    } else {
      Object.assign(job, { state: 'error', status: 503, error: 'The relay restarted before Zyro sent the prompt.',
        code: 'not_submitted', expires: job.expires + resultRetention });
      if (job.expires <= now) continue;
    }
  }
  jobs.set(job.id, job);
}

function send(res, status, value, mime = 'application/json; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': mime,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': res.getHeader('Content-Security-Policy') ?? "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
  });
  res.end(Buffer.isBuffer(value) ? value : JSON.stringify(value));
}

function sendJob(res, job) {
  send(res, 200, { state: job.state, text: job.text, error: job.error, code: job.code,
    attachments: job.attachments, attachment_errors: job.attachment_errors });
}

function finish(job, outcome) {
  const completed = { ...job, text: undefined, error: undefined, code: undefined, status: undefined,
    ...outcome, expires: Date.now() + resultRetention };
  if (job.recoverable) persistRecovery(completed);
  Object.assign(job, completed);
  recordActivity(job, outcome.state);
  delete job.prompt;
  delete job.inputFiles;
  // Bound the memory used by binary replies independently of retained text results.
  const withFiles = [...jobs.values()].filter((entry) => entry.attachments?.length);
  for (const entry of withFiles.slice(0, Math.max(0, withFiles.length - 4))) {
    delete entry.attachments;
    entry.attachment_errors = [...(entry.attachment_errors ?? []), expiredFiles];
  }
  if (activeJob === job) activeJob = undefined;
  if (job.waiters) {
    for (const notify of job.waiters) notify();
    delete job.waiters;
  }
}

function waitForResult(job, res, notify, onDisconnect) {
  job.waiters ??= new Set();
  job.waiters.add(notify);
  res.once('close', () => {
    job.waiters?.delete(notify);
    if (!res.writableEnded) onDisconnect?.();
  });
}

function expire() {
  const now = Date.now();
  const stale = [];
  for (const [id, job] of jobs) {
    if (job.expires > now) continue;
    if (job === activeJob) {
      if (mayHaveSent(job)) {
        finish(job, { state: 'uncertain', error: unknownSubmission, code: 'submission_unknown', status: 504 });
      } else {
        finish(job, { state: 'error', error: 'Zyro lost contact with the extension before sending the prompt.',
          code: 'not_submitted', status: 504 });
      }
    } else {
      stale.push(id);
    }
  }
  if (stale.some((id) => jobs.get(id).recoverable)) persistRecovery(undefined, now);
  for (const id of stale) jobs.delete(id);
}

function matchesPreferredBrowser(worker) {
  return preferredBrowser === 'auto' || !worker.browser || worker.browser === preferredBrowser;
}

function lastPreferredWorker() {
  return [...workerReports.values()]
    .filter(matchesPreferredBrowser)
    .reduce((latest, worker) => !latest || worker.seenAt >= latest.seenAt ? worker : latest, undefined);
}

function enqueue(prompt, { newChat = false, idempotencyKey, requestId, inputFiles = [] } = {}) {
  if (!prompt || prompt.length > 16_000) return { status: 400, error: 'Enter up to 16,000 characters.' };
  const recoverable = Boolean(idempotencyKey || requestId);
  const identity = inputFiles.length ? [prompt, newChat, inputFiles] : [prompt, newChat];
  const fingerprint = recoverable ? createHash('sha256').update(JSON.stringify(identity)).digest('hex') : undefined;
  const existing = idempotencyKey ? [...jobs.values()].find((job) => job.idempotencyKey === idempotencyKey)
    : requestId && jobs.get(requestId);
  if (existing) {
    if (existing.fingerprint !== fingerprint) return { status: 409, error: 'This request identifier already belongs to a different prompt.' };
    return { job: existing };
  }
  if (activeJob) return { status: 409, error: 'A prompt is already in progress.' };
  const selectedWorkers = [...workers.values()].filter(matchesPreferredBrowser);
  const selectedSeen = lastPreferredWorker()?.seenAt ?? 0;
  if (!selectedWorkers.length && Date.now() - selectedSeen >= 24_000) {
    return { status: 503, error: 'Open your selected browser with the Zyro Local extension enabled. Zyro can open a ChatGPT tab for you.' };
  }
  if (newChat && Date.now() - newChatWorkerSeen >= 24_000) {
    return { status: 503, error: 'Update and reload the Zyro Local extension, then connect a ChatGPT tab to use fresh chats.' };
  }
  if (inputFiles.length && ![...workers.values()].some((worker) => worker.supportsAttachments) &&
      Date.now() - attachmentWorkerSeen >= 24_000) {
    return { status: 503, error: 'Update and reload Zyro Local to send attachments.' };
  }
  const job = { id: requestId ?? randomUUID(), prompt, inputFiles, newChat, idempotencyKey, fingerprint, recoverable,
    created: Math.floor(Date.now() / 1_000), state: 'queued', expires: Date.now() + 45_000 };
  if (recoverable) persistRecovery(job);
  jobs.set(job.id, job);
  activeJob = job;
  recordActivity(job, 'queued');
  return { job };
}

setInterval(() => {
  try { expire(); } catch (error) { console.error('Could not update Zyro recovery state:', error.message); }
}, 1_000).unref();

function deliver() {
  if (activeJob?.state !== 'queued') return;
  const eligible = [...workers].filter(([, worker]) => matchesPreferredBrowser(worker) &&
    (!activeJob.newChat || worker.supportsNewChat) && (!activeJob.inputFiles.length || worker.supportsAttachments));
  const selected = eligible.find(([, worker]) => worker.hasTab) ?? eligible[0];
  if (!selected) return;
  const [res, worker] = selected;
  const { id, prompt, inputFiles, newChat, recoverable } = activeJob;
  const dispatched = { ...activeJob, state: worker.guarded ? 'dispatched' : 'running',
    expires: Date.now() + (worker.guarded ? (inputFiles.length ? 120_000 : 45_000) : 5 * 60_000) };
  try {
    if (recoverable) persistRecovery(dispatched);
  } catch (error) {
    workers.delete(res);
    send(res, 503, { error: 'Zyro could not save request recovery state.' });
    console.error('Could not save Zyro recovery state:', error.message);
    return;
  }
  workers.delete(res);
  Object.assign(activeJob, dispatched);
  send(res, 200, { id, prompt, attachments: inputFiles.length ? inputFiles : undefined, newChat: newChat || undefined, guarded: worker.guarded || undefined, background: backgroundTabs || undefined });
}

async function json(req, limit = 2_000_000) {
  if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) {
    throw new Error('Expected JSON.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) {
      req.resume();
      throw new Error('Request is too large.');
    }
    chunks.push(chunk);
  }
  const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected an object.');
  return value;
}

function apiError(res, status, message, code = null) {
  const type = status >= 500 ? 'server_error' : 'invalid_request_error';
  send(res, status, { error: { message, type, code, param: null } });
}

function validatedFiles(files, { output = false } = {}) {
  if (files === undefined) return [];
  if (!Array.isArray(files) || files.length > maxFiles) throw new Error('Send up to four attachments.');
  let total = 0;
  return files.map((file) => {
    const name = file?.name;
    const type = typeof name === 'string' && fileType(name);
    if (!type || (!output && type === 'image/webp') || name.length > 180 || /[\\/\x00-\x1f\x7f]/.test(name)) throw new Error('Unsupported attachment filename or type.');
    const parts = typeof file.dataUrl === 'string' && /^data:([^;,]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(file.dataUrl);
    if (!parts || parts[1].toLowerCase() !== type || parts[2].length % 4 !== 0) {
      throw new Error('Attachments need a matching MIME type and a padded base64 data URL.');
    }
    const [, , data] = parts;
    const length = (data.length / 4) * 3 - (data.endsWith('==') ? 2 : Number(data.endsWith('=')));
    total += length;
    if (!length || total > maxFileBytes) throw new Error('Attachments must be nonempty and total at most 10 MiB.');
    return { name, dataUrl: 'data:' + type + ';base64,' + data };
  });
}

function imageFile(url, index) {
  const type = typeof url === 'string' && /^data:(image\/[^;,]+);base64,/.exec(url)?.[1];
  const extension = inputExtensions.find((key) => fileTypes[key] === type);
  if (!extension) throw new Error('Image inputs need an inline PNG, JPEG, or GIF data URL.');
  return { name: 'image-' + (index + 1) + '.' + extension, dataUrl: url };
}

function chatPrompt(body) {
  if (body.model !== model.id) throw new Error('Use the model zyro-local.');
  const supported = new Set(['model', 'messages', 'stream', 'n']);
  for (const field of Object.keys(body)) {
    if (!supported.has(field)) throw new Error('Unsupported request field: ' + field);
  }
  if (body.stream !== undefined && body.stream !== false) throw new Error('Zyro returns a complete reply. Use stream: false.');
  if (body.n !== undefined && body.n !== 1) throw new Error('Zyro returns one reply. Use n: 1.');
  const { messages } = body;
  if (!Array.isArray(messages) || !messages.length) throw new Error('Provide a nonempty messages array.');
  const inputFiles = [];
  const history = messages.map((message, index) => {
    if (!message || !['system', 'developer', 'user', 'assistant'].includes(message.role) ||
        Object.keys(message).some((field) => field !== 'role' && field !== 'content')) {
      throw new Error('Each message must have a supported role and content.');
    }
    let content = message.content;
    if (Array.isArray(content) && index === messages.length - 1 && message.role === 'user') {
      const text = [];
      for (const part of content) {
        if (part?.type === 'text' && typeof part.text === 'string') text.push(part.text);
        else if (part?.type === 'image_url') inputFiles.push(imageFile(part.image_url?.url, inputFiles.length));
        else if (part?.type === 'file') inputFiles.push({ name: part.file?.filename, dataUrl: part.file?.file_data });
        else throw new Error('Use text, image_url, or file content parts in the final user message.');
      }
      content = text.join('\n');
    }
    if (typeof content !== 'string' || !content.trim()) {
      throw new Error('Each message needs nonempty text. Put attachment parts in the final user message.');
    }
    return { role: message.role, content };
  });
  if (history.at(-1).role !== 'user') throw new Error('The final message must have role user.');
  const prompt = history.length === 1 ? history[0].content.trim()
    : 'Use the messages below as context and respond to the final user message.\n\n' + JSON.stringify(history);
  return { prompt, inputFiles: validatedFiles(inputFiles) };
}

async function handleApi(req, res, path, from) {
  if (from !== undefined) {
    if (!allowedOrigins.has(from)) return apiError(res, 403, 'This browser origin is not allowed by Zyro Local.');
    res.setHeader('Access-Control-Allow-Origin', from);
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS' && from &&
      (path === '/v1/models' || path === '/v1/chat/completions')) {
    res.writeHead(204, {
      'Access-Control-Allow-Methods': 'GET, POST',
      'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] ?? 'Content-Type, Authorization, X-Zyro-New-Chat, Idempotency-Key',
    });
    return res.end();
  }
  if (req.method === 'GET' && path === '/v1/models') {
    return send(res, 200, { object: 'list', data: [model] });
  }
  if (req.method !== 'POST' || path !== '/v1/chat/completions') return apiError(res, 404, 'API route not found.');

  const newChat = req.headers['x-zyro-new-chat'];
  if (newChat !== undefined && newChat !== '1') {
    return apiError(res, 400, 'Set X-Zyro-New-Chat to 1, or omit the header to use the selected tab.');
  }
  const idempotencyKey = req.headers['idempotency-key'];
  if (idempotencyKey !== undefined && !/^[\x21-\x7e]{1,128}$/.test(idempotencyKey)) {
    return apiError(res, 400, 'Idempotency-Key must contain 1 to 128 non-space ASCII characters.');
  }
  let input;
  try {
    input = chatPrompt(await json(req, attachmentRequestLimit));
  } catch (error) {
    return apiError(res, 400, error.message);
  }
  if (res.destroyed) return;
  expire();
  const { job, status, error } = enqueue(input.prompt, { newChat: newChat === '1', idempotencyKey, inputFiles: input.inputFiles });
  if (!job) return apiError(res, status, error);

  const respond = () => {
    if (job.state !== 'done') return apiError(res, job.status ?? 502, job.error, job.code);
    return send(res, 200, {
      id: 'chatcmpl-' + job.id,
      object: 'chat.completion',
      created: job.created,
      model: model.id,
      choices: [{ index: 0, message: { role: 'assistant', content: job.text, attachments: job.attachments,
        attachment_errors: job.attachment_errors }, finish_reason: 'stop' }],
    });
  };
  if (!isPending(job)) return respond();
  waitForResult(job, res, respond, () => {
    if (job.state === 'queued' && !job.recoverable) {
      finish(job, { state: 'error', error: 'The API client disconnected before dispatch.' });
    }
  });
  deliver();
}

async function handleRequest(req, res) {
  const path = req.url;
  // The Groq SDK adds /openai/v1 to its configured base URL.
  const sdkPath = path.startsWith('/openai/v1/') ? path.slice('/openai'.length) : path;
  const apiPath = completionAliases.has(sdkPath) ? '/v1/chat/completions' : sdkPath;
  const api = apiPath.startsWith('/v1/');
  if (req.headers.host !== host) {
    if (api) return apiError(res, 403, 'Use the exact local address 127.0.0.1:8765.');
    return send(res, 403, { error: 'Use the exact local address.' });
  }
  const from = req.headers.origin;
  if (api) return handleApi(req, res, apiPath, from);
  const downloadPlatform = platforms.find(platform => path === '/downloads/' + downloadName(platform));
  if (req.method === 'GET' && downloadPlatform) {
    res.setHeader('Content-Disposition', 'attachment; filename="' + downloadName(downloadPlatform) + '"');
    if (!downloads.has(downloadPlatform)) downloads.set(downloadPlatform, await makeDownload(downloadPlatform));
    return send(res, 200, downloads.get(downloadPlatform), 'application/zip');
  }
  const asset = assets.get(path.split('?', 1)[0]);
  if (req.method === 'GET' && asset) {
    if (asset.policy) res.setHeader('Content-Security-Policy', asset.policy);
    return send(res, 200, asset.body, asset.mime);
  }

  const worker = path.startsWith('/worker/');
  const extensionOrigin = /^chrome-extension:\/\/[a-p]{32}$/.test(from ?? '');
  const pageOrigin = from === origin || (!from && req.method === 'GET');
  const expectedOrigin = worker ? !from || extensionOrigin
    : pageOrigin || (path === '/api/status' && extensionOrigin);
  if (req.headers['x-local-chat-bridge'] !== '1' || !expectedOrigin) {
    return send(res, 403, { error: 'Request must come from the local page or extension.' });
  }

  expire();
  if (req.method === 'GET' && path === '/api/desktop-status') {
    return send(res, 200, {
      product: 'zyro-local-relay', startedAt, accepted, fulfilled, failed, uncertain,
      active: Boolean(activeJob),
      recent: [...activity.values()].sort((a, b) => b.updated - a.updated), activity: activitySeries(),
      browser: [...workers.values()].find(worker => worker.browser === preferredBrowser)?.browser ?? lastWorkerBrowser,
      connected: workers.size > 0 || Date.now() - workerSeen < 24_000,
      hasChatTab: workers.size > 0 ? [...workers.values()].some((worker) => worker.hasTab) : lastWorkerHadTab,
      tabStatus: workers.size ? [...workers.values()].find((worker) => worker.hasTab)?.tabStatus : lastTabStatus,
    });
  }
  if (req.method === 'POST' && path === '/api/desktop-preferences') {
    const body = await json(req).catch(() => null);
    if (!body || typeof body.background !== 'boolean' || !['auto','chrome','edge','brave'].includes(body.browser)) {
      return send(res, 400, { error: 'Invalid browser preferences.' });
    }
    backgroundTabs = body.background;
    if (!backgroundTabs) openChatRequested = false;
    preferredBrowser = body.browser;
    return send(res, 200, { updated: true });
  }
  if (req.method === 'POST' && path === '/api/desktop-open-chat') {
    openChatRequested = true;
    const selected = [...workers].find(([, worker]) => worker.backgroundSupport &&
      (preferredBrowser === 'auto' || worker.browser === preferredBrowser));
    if (selected && !activeJob) {
      const [response] = selected;
      workers.delete(response);
      openChatRequested = false;
      send(response, 200, { openChat: true, background: backgroundTabs });
    }
    return send(res, 200, { queued: true });
  }
  if (req.method === 'POST' && path === '/api/desktop-stop') {
    if (activeJob) return send(res, 409, { error: 'A request is in progress. Wait for it to finish before stopping.' });
    res.once('finish', () => {
      server.close();
      server.closeAllConnections();
    });
    return send(res, 200, { stopped: true });
  }
  if (req.method === 'GET' && path === '/api/status') {
    const eligible = [...workers.values()].filter(matchesPreferredBrowser);
    const last = lastPreferredWorker();
    const connected = eligible.length > 0 || Date.now() - (last?.seenAt ?? 0) < 24_000;
    const selected = eligible.length ? eligible.find((worker) => worker.hasTab) : last;
    const hasChatTab = connected && Boolean(selected?.hasTab);
    const tabStatus = selected?.tabStatus;
    return send(res, 200, { connected, hasChatTab, tabStatus: hasChatTab ? tabStatus : undefined,
      jobInProgress: activeJob ? true : undefined });
  }

  if (req.method === 'POST' && path === '/api/jobs') {
    const body = await json(req, attachmentRequestLimit).catch((error) => error);
    if (body instanceof Error) return send(res, 400, { error: body.message });
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const requestId = body.requestId;
    if (requestId !== undefined && (typeof requestId !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requestId))) {
      return send(res, 400, { error: 'Invalid request identifier.' });
    }
    let inputFiles;
    try {
      inputFiles = validatedFiles(body.attachments);
    } catch (error) {
      return send(res, 400, { error: error.message });
    }
    const { job, status, error } = enqueue(prompt, { requestId, inputFiles });
    if (!job) return send(res, status, { error });
    send(res, 202, { id: job.id });
    return deliver();
  }

  if (req.method === 'GET' && path.startsWith('/api/jobs/')) {
    const [jobPath, query] = path.split('?', 2);
    const job = jobs.get(jobPath.slice('/api/jobs/'.length));
    if (!job) return send(res, 404, { error: 'Zyro could not find this request. Check the ChatGPT conversation before sending it again.' });
    if (query === 'wait=1' && isPending(job)) {
      return waitForResult(job, res, () => sendJob(res, job));
    }
    return sendJob(res, job);
  }

  if (req.method === 'GET' && path === '/worker/next') {
    workerSeen = Date.now();
    const supportsNewChat = req.headers['x-zyro-worker-new-chat'] === '1';
    const hasTab = req.headers['x-zyro-worker-has-tab'] !== '0';
    const guarded = req.headers['x-zyro-worker-guarded'] === '1';
    const supportsAttachments = guarded && req.headers['x-zyro-worker-attachments'] === '1';
    const reported = req.headers['x-zyro-worker-tab-status'];
    const tabStatus = hasTab && typeof reported === 'string' && /^[a-z_]{1,24}$/.test(reported) ? reported : undefined;
    const workerBrowser = ['chrome','edge','brave'].includes(req.headers['x-zyro-worker-browser'])
      ? req.headers['x-zyro-worker-browser'] : undefined;
    const backgroundSupport = req.headers['x-zyro-worker-background'] === '1';
    lastWorkerBrowser = workerBrowser;
    lastWorkerHadTab = hasTab;
    lastTabStatus = tabStatus;
    if (supportsNewChat) newChatWorkerSeen = workerSeen;
    if (supportsAttachments) attachmentWorkerSeen = workerSeen;
    const report = { supportsNewChat, hasTab, tabStatus, guarded, supportsAttachments, browser: workerBrowser, backgroundSupport, seenAt: workerSeen };
    workerReports.set(workerBrowser ?? 'legacy', report);
    workers.set(res, report);
    if (openChatRequested && backgroundSupport && !activeJob && (preferredBrowser === 'auto' || workerBrowser === preferredBrowser)) {
      openChatRequested = false;
      workers.delete(res);
      return send(res, 200, { openChat: true, background: backgroundTabs });
    }
    const timeout = setTimeout(() => {
      workers.delete(res);
      send(res, 200, {});
    }, guarded ? 4_000 : 15_000);
    res.on('close', () => {
      clearTimeout(timeout);
      workers.delete(res);
    });
    return deliver();
  }

  if (req.method === 'POST' && ['/worker/submit', '/worker/progress', '/worker/result'].includes(path)) {
    const body = await json(req, path === '/worker/result' ? attachmentRequestLimit : undefined).catch(() => null);
    if (!body) return send(res, 400, { error: 'Expected valid JSON.' });
    const { id, text, error } = body;
    const job = jobs.get(id);
    if (!job || job.state === 'queued') return send(res, 404, { error: 'Request is no longer active.' });
    if (path === '/worker/submit') {
      if (job.state !== 'dispatched') return send(res, 409, { error: 'Submission is no longer available.' });
      const sending = { ...job, state: 'sending', expires: Date.now() + submissionLease, deadline: Date.now() + 5 * 60_000 };
      if (job.recoverable) persistRecovery(sending);
      Object.assign(job, sending);
      return send(res, 200, { allowed: true, validUntil: Date.now() + 10_000 });
    }
    if (path === '/worker/progress') {
      if (job.state !== 'sending' && job.state !== 'submitted') return send(res, 409, {});
      const progress = { ...job, state: body.submitted ? 'submitted' : job.state,
        expires: Math.min(Date.now() + submissionLease, job.deadline) };
      if (job.recoverable) persistRecovery(progress);
      Object.assign(job, progress);
      return send(res, 200, {});
    }
    if (typeof text !== 'string' && typeof error !== 'string') {
      return send(res, 400, { error: 'Expected reply text or an error.' });
    }
    if (job.state === 'dispatched' && typeof error !== 'string') return send(res, 409, { error: 'Submission was not authorized.' });
    if (typeof text === 'string' && (isPending(job) || job.state === 'uncertain')) {
      let attachments;
      let attachment_errors = Array.isArray(body.attachment_errors)
        ? body.attachment_errors.filter((message) => typeof message === 'string').slice(0, maxFiles).map((message) => message.slice(0, 300))
        : [];
      try {
        attachments = validatedFiles(body.attachments, { output: true });
      } catch (error) {
        attachment_errors.push(error.message);
      }
      finish(job, { state: 'done', text, attachments: attachments?.length ? attachments : undefined,
        attachment_errors: attachment_errors.length ? attachment_errors : undefined });
    } else if (typeof error === 'string' && isPending(job)) {
      if (job.state === 'sending' || job.state === 'submitted') {
        finish(job, { state: 'uncertain', error: error + ' ' + unknownSubmission, code: 'submission_unknown' });
      } else {
        finish(job, { state: 'error', error, code: job.state === 'dispatched' ? 'not_submitted' : undefined });
      }
    }
    return send(res, 200, {});
  }

  send(res, 404, { error: 'Page not found.' });
}

const server = createServer((req, res) => {
  void handleRequest(req, res).catch((error) => {
    console.error('Zyro relay request failed:', error.message);
    if (res.headersSent || res.destroyed) return;
    const message = 'The local relay could not complete this request. Check the relay log.';
    if (/^\/(?:openai\/)?v1\//.test(req.url) || completionAliases.has(req.url)) return apiError(res, 500, message);
    send(res, 500, { error: message });
  });
});

server.on('error', async (error) => {
  if (error.code === 'EADDRINUSE') {
    try {
      const response = await fetch(origin + '/api/desktop-status', {
        headers: { 'X-Local-Chat-Bridge': '1' }, signal: AbortSignal.timeout(1500),
      });
      if (response.ok && (await response.json()).product === 'zyro-local-relay') {
        console.log('Zyro is already running at ' + origin + '. Open your Zyro control panel to manage it.');
        return;
      }
      const legacy = await fetch(origin + '/v1/models', { signal: AbortSignal.timeout(1500) });
      if (legacy.ok && (await legacy.json()).data?.some(model => model.id === 'zyro-local')) {
        console.log('An older Zyro relay is already running at ' + origin + '. Stop its terminal before starting the new version.');
        return;
      }
    } catch { /* The port could belong to another application. */ }
    console.error('Another application is using port 8765. Close that application or check http://127.0.0.1:8765 before starting Zyro.');
  } else console.error(error.message);
  process.exitCode = 1;
});
server.listen(8765, '127.0.0.1', () => {
  try {
    rmSync(recoveryTemp, { force: true });
    if (recovered.length) persistRecovery();
  } catch (error) {
    console.error('Could not clean up Zyro recovery state:', error.message);
  }
  console.log('Zyro Local is listening at ' + origin);
  console.log('Open ' + origin + '/setup/ to finish setup. Keep this window open while using Zyro.');
  if (process.argv.includes('--open')) {
    const url = origin + '/setup/#install-extension';
    const [command, args] = process.platform === 'win32' ? ['cmd.exe', ['/d', '/c', 'start', '', url]]
      : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
    const browser = spawn(command, args, { stdio: 'ignore', detached: true, windowsHide: true });
    browser.on('error', () => console.log('Open ' + url + ' in your browser.'));
    browser.unref();
  }
});
