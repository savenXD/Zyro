import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const mac = {
  chrome: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  edge: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  brave: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
};
const windows = {
  chrome: 'Google/Chrome/Application/chrome.exe',
  edge: 'Microsoft/Edge/Application/msedge.exe',
  brave: 'BraveSoftware/Brave-Browser/Application/brave.exe',
};
const linux = {
  chrome: ['google-chrome-stable', 'google-chrome', 'chromium', 'chromium-browser'],
  edge: ['microsoft-edge-stable', 'microsoft-edge'],
  brave: ['brave-browser', 'brave'],
};

export function browsers() {
  const result = {};
  for (const id of Object.keys(mac)) {
    const candidates = process.platform === 'darwin' ? [mac[id]]
      : process.platform === 'win32'
        ? [process.env.LOCALAPPDATA, process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean).map(base => join(base, windows[id]))
        : (process.env.PATH || '').split(':').flatMap(base => linux[id].map(name => join(base, name)));
    result[id] = candidates.find(path => existsSync(path));
  }
  return result;
}

export function openBrowser(id, url, app = false) {
  const available = browsers();
  const executable = available[id] ?? (id === 'auto' ? Object.values(available).find(Boolean) : undefined);
  if (!executable) {
    if (id !== 'auto' || app) throw new Error('Install Chrome, Edge or Brave, then try again.');
    throw new Error('No supported browser found. Open the URL manually.');
  }
  return new Promise((resolve, reject) => {
    const args = app ? ['--app=' + url, '--window-size=780,540'] : [url];
    const child = spawn(executable, args, { stdio: 'ignore', detached: true, windowsHide: true });
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}

// Use a fixed native window when a system WebKit runtime is available.
// Chromium's app mode remains the fallback on unsupported systems.
export async function openControlWindow(id, url) {
  let command;
  let args;
  if (process.platform === 'linux') {
    const script = fileURLToPath(new URL('./window.py', import.meta.url));
    const python = '/usr/bin/python3';
    if (existsSync(python) && spawnSync(python, [script, '--check'], { stdio: 'ignore' }).status === 0) {
      command = python;
      args = [script, url, fileURLToPath(new URL('./icon.png', import.meta.url))];
    }
  } else if (process.platform === 'darwin') {
    const swift = '/usr/bin/swift';
    if (existsSync(swift) && spawnSync('/usr/bin/xcrun', ['--find', 'swift'], { stdio: 'ignore' }).status === 0) {
      command = swift;
      args = [fileURLToPath(new URL('./window.swift', import.meta.url)), url];
    }
  }
  if (!command) {
    await openBrowser(id, url, true);
    if (process.platform === 'win32') {
      const lock = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File',
        fileURLToPath(new URL('./lock-window.ps1', import.meta.url))], { detached: true, stdio: 'ignore', windowsHide: true });
      lock.once('error', () => {});
      lock.unref();
    }
    return;
  }
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'ignore', detached: true, windowsHide: true });
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}

export async function openFolder(path) {
  const [command, args] = process.platform === 'win32' ? ['explorer.exe', [path]]
    : process.platform === 'darwin' ? ['open', [path]] : ['xdg-open', [path]];
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: 'ignore', detached: true, windowsHide: true });
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}
