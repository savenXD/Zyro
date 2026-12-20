import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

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
    const args = app ? ['--app=' + url, '--window-size=800,600'] : [url];
    const child = spawn(executable, args, { stdio: 'ignore', detached: true, windowsHide: true });
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}
