import { createServer } from 'node:http';
import { connect } from 'node:net';
import { spawn } from 'node:child_process';
import { openSync, closeSync, existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { browsers, openBrowser, openControlWindow, openFolder } from './desktop/browser.mjs';
import { createShortcut } from './desktop/shortcut.mjs';

const origin = 'http://127.0.0.1:8766';
const relay = 'http://127.0.0.1:8765';
const settingsFile = new URL('./.zyro-desktop.json', import.meta.url);
const headers = { 'X-Local-Chat-Bridge': '1' };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const validBrowsers = ['auto', 'chrome', 'edge', 'brave'];
let browser = 'auto';
let background = true;
let setupComplete = false;
let shortcutCreated = false;
const bundledExtension = new URL('../Load this folder in Extensions/', import.meta.url);
const extensionFolder = fileURLToPath(existsSync(bundledExtension)
  ? bundledExtension : new URL('./Zyro Browser Extension/', import.meta.url));
try {
  const saved = JSON.parse(await readFile(settingsFile, 'utf8'));
  if (validBrowsers.includes(saved.browser)) browser = saved.browser;
  if (typeof saved.background === 'boolean') background = saved.background;
  setupComplete = saved.setupComplete === true;
  shortcutCreated = saved.shortcutCreated === true;
} catch { /* First launch. */ }
let lastStats;
let relayChild;
let transition;
let message = '';

function savePreferences() {
  return writeFile(settingsFile, JSON.stringify({ browser, background, setupComplete, shortcutCreated }), { mode: 0o600 });
}

async function applyPreferences() {
  const response = await fetch(relay + '/api/desktop-preferences', {
    method: 'POST', headers: { ...headers, Origin: relay, 'Content-Type': 'application/json' },
    body: JSON.stringify({ browser, background }), signal: AbortSignal.timeout(1500),
  });
  if (!response.ok) throw new Error('Reload the current Zyro relay to apply browser preferences.');
}

async function queueChat() {
  if (background) {
    const response = await fetch(relay + '/api/desktop-open-chat', {
      method: 'POST', headers: { ...headers, Origin: relay }, signal: AbortSignal.timeout(1500),
    });
    if (!response.ok) throw new Error('Could not request a background ChatGPT tab.');
  } else await openBrowser(browser, 'https://chatgpt.com/');
}

function portOccupied() {
  return new Promise(resolve => {
    const socket = connect(8765, '127.0.0.1');
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => resolve(false));
    socket.setTimeout(500, () => { socket.destroy(); resolve(true); });
  });
}

async function relayStatus() {
  try {
    const response = await fetch(relay + '/api/desktop-status', { headers, signal: AbortSignal.timeout(1000) });
    if (response.ok) {
      const data = await response.json();
      if (data.product === 'zyro-local-relay') {
        lastStats = data;
        return { state: 'running', stats: data };
      }
    }
    const legacy = await fetch(relay + '/v1/models', { signal: AbortSignal.timeout(1000) });
    if (legacy.ok && (await legacy.json()).data?.some(model => model.id === 'zyro-local')) {
      return { state: 'legacy', stats: lastStats, message: 'An older Zyro relay is running. Stop its terminal, then start here.' };
    }
    return { state: 'blocked', stats: lastStats, message: 'Another application is using port 8765.' };
  } catch {
    if (await portOccupied()) return { state: 'blocked', stats: lastStats, message: 'Another application is using port 8765.' };
    return { state: 'stopped', stats: lastStats };
  }
}

async function startRelay() {
  const current = await relayStatus();
  if (current.state !== 'stopped') return current;
  const log = openSync(new URL('./zyro.log', import.meta.url), 'a');
  try {
    relayChild = spawn(process.execPath, [fileURLToPath(new URL('./server.mjs', import.meta.url))], {
      stdio: ['ignore', log, log], windowsHide: true,
    });
    relayChild.once('error', error => { message = error.message; });
    relayChild.once('exit', () => { relayChild = undefined; });
  } finally { closeSync(log); }
  for (let i = 0; i < 30; i++) {
    await sleep(150);
    const state = await relayStatus();
    if (state.state !== 'stopped') return state;
    if (!relayChild) break;
  }
  throw new Error('Zyro could not start. Check zyro.log inside Zyro Runtime.');
}

async function stopRelay() {
  const current = await relayStatus();
  if (current.state !== 'running') return current;
  const response = await fetch(relay + '/api/desktop-stop', {
    method: 'POST', headers: { ...headers, Origin: relay }, signal: AbortSignal.timeout(2000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  for (let i = 0; i < 20; i++) {
    await sleep(100);
    const state = await relayStatus();
    if (state.state !== 'running') return state;
  }
  throw new Error('The relay is still shutting down. Try again in a moment.');
}

async function changeRelay(action) {
  if (transition) return transition;
  message = '';
  transition = (action === 'start' ? startRelay().then(async result => {
    if (result.state === 'running') await applyPreferences();
    return result;
  }) : stopRelay()).finally(() => { transition = undefined; });
  return transition;
}

const staticFiles = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/icon.png': ['icon.png', 'image/png'],
  '/wordmark.webp': ['wordmark.webp', 'image/webp'],
  '/dm-sans-latin.woff2': ['dm-sans-latin.woff2', 'font/woff2'],
  '/chrome-logo.png': ['chrome-logo.png', 'image/png'],
  '/edge-logo.png': ['edge-logo.png', 'image/png'],
  '/brave-logo.png': ['brave-logo.png', 'image/png'],
};
function send(res, status, value, contentType = 'application/json; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': contentType, 'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'",
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(Buffer.isBuffer(value) ? value : JSON.stringify(value));
}

async function status() {
  const current = await relayStatus();
  const available = browsers();
  return { ...current, product: 'zyro-local-desktop', browser, background, setupComplete, shortcutCreated, extensionFolder, platform: process.platform,
    browsers: Object.keys(available).filter(id => available[id]),
    notice: message, changing: Boolean(transition),
  };
}

async function handle(req, res) {
  if (req.headers.host !== '127.0.0.1:8766') return send(res, 403, { error: 'Use the local control panel.' });
  const staticFile = staticFiles[req.url];
  if (req.method === 'GET' && staticFile) {
    const [file, contentType] = staticFile;
    return send(res, 200, await readFile(new URL('./desktop/' + file, import.meta.url)), contentType);
  }
  if (req.headers['x-zyro-desktop'] !== '1' ||
      (req.method !== 'GET' && req.headers.origin !== origin) ||
      (req.headers.origin && req.headers.origin !== origin)) {
    return send(res, 403, { error: 'Use the local control panel.' });
  }
  if (req.method === 'GET' && req.url === '/status') return send(res, 200, await status());
  if (req.method !== 'POST') return send(res, 404, { error: 'Unknown action.' });
  if (req.url === '/start' || req.url === '/stop') {
    const result = await changeRelay(req.url.slice(1));
    if (req.url === '/start' && result.state === 'running') {
      try { await queueChat(); }
      catch (error) { message = error.message; }
    }
  } else if (req.url === '/shortcut') {
    message = await createShortcut();
    shortcutCreated = true;
    await savePreferences();
  } else if (req.url.startsWith('/browser/')) {
    const selected = req.url.slice('/browser/'.length);
    if (!validBrowsers.includes(selected)) return send(res, 400, { error: 'Unsupported browser.' });
    browser = selected;
    await savePreferences();
    if ((await relayStatus()).state === 'running') await applyPreferences();
    message = '';
  } else if (req.url === '/background/on' || req.url === '/background/off') {
    background = req.url.endsWith('/on');
    await savePreferences();
    if ((await relayStatus()).state === 'running') await applyPreferences();
  } else if (req.url === '/setup/complete' || req.url === '/setup/reset') {
    setupComplete = req.url.endsWith('/complete');
    await savePreferences();
    if (setupComplete && (await relayStatus()).state === 'running') {
      await applyPreferences();
      // The browser session should remain undisturbed in background mode.
      if (background) await queueChat();
    }
  } else if (req.url === '/extension-folder') {
    await openFolder(extensionFolder);
  } else if (req.url === '/chatgpt') {
    await openBrowser(browser, 'https://chatgpt.com/');
  } else if (req.url === '/extensions') {
    const selected = browser === 'auto' ? Object.keys(browsers()).find(id => browsers()[id]) : browser;
    if (!selected) throw new Error('Install Chrome, Edge or Brave first.');
    await openBrowser(selected, selected === 'chrome' ? 'chrome://extensions/' : selected + '://extensions/');
  } else if (req.url === '/playground') {
    await openBrowser(browser, relay + '/playground/');
  } else return send(res, 404, { error: 'Unknown action.' });
  return send(res, 200, await status());
}

const server = createServer((req, res) => {
  void handle(req, res).catch(error => {
    if (!res.headersSent) send(res, 409, { error: error.message });
  });
});

async function openPanel() {
  try { await openControlWindow(browser, origin); }
  catch (error) { console.log(error.message + ' Open ' + origin + ' manually.'); }
}

if (process.argv.includes('--manager')) {
  server.on('error', error => { console.error(error.message); process.exitCode = 1; });
  server.listen(8766, '127.0.0.1', async () => {
    if (!process.argv.includes('--no-start')) {
      try {
        await changeRelay('start');
        if (setupComplete && background) await queueChat();
      } catch (error) { message = error.message; }
    }
  });
} else {
  async function managerReady() {
    try {
      const response = await fetch(origin + '/status', { headers: { 'X-Zyro-Desktop': '1' }, signal: AbortSignal.timeout(1000) });
      return response.ok && (await response.json()).product === 'zyro-local-desktop';
    } catch { return false; }
  }
  if (!await managerReady()) {
    const log = openSync(new URL('./zyro.log', import.meta.url), 'a');
    try {
      const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--manager'], {
        detached: true, stdio: ['ignore', log, log], windowsHide: true,
      });
      child.unref();
    } finally { closeSync(log); }
    for (let i = 0; i < 40 && !await managerReady(); i++) await sleep(100);
  }
  if (!await managerReady()) {
    console.error('Zyro Control could not open (port 8766 may be in use). Check the log in Zyro Runtime.');
    process.exitCode = 1;
  } else {
    console.log('Zyro Control is at ' + origin);
    await openPanel();
  }
}
