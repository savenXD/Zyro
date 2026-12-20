const $ = id => document.getElementById(id);
const headers = { 'X-Zyro-Desktop': '1' };
const screens = ['welcome','wizard','dashboard','docs','settings'];
const integrationPrompt = 'Use my local Zyro OpenAI-compatible API at http://127.0.0.1:8765/v1 (same computer). Model: zyro-local. API key: zyro-local (placeholder). Send POST /v1/chat/completions with a messages array and stream: false. Read choices[0].message.content from the JSON response. Guide me if you need to verify the relay or browser connection.';
let current;
let screen;
let step = 0;
let selectedBrowser;
let busy = false;
let noticeTimer;

async function request(path, method = 'GET') {
  const response = await fetch(path, { method, headers });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function showScreen(name) {
  screen = name;
  for (const id of screens) $(id).hidden = id !== name;
  $('navigation').hidden = !['dashboard','docs','settings'].includes(name);
  for (const id of ['home','docs','settings']) {
    const active = id === (name === 'dashboard' ? 'home' : name);
    if (active) $('nav-' + id).setAttribute('aria-current','page');
    else $('nav-' + id).removeAttribute('aria-current');
  }
  window.scrollTo(0,0);
}

function showStep(index) {
  step = index;
  showScreen('wizard');
  for (const [i,id] of ['step-browser','step-extension','step-preferences'].entries()) $(id).hidden = i !== index;
  $('step-label').textContent = 'Step ' + (index+1) + ' of 3';
  document.querySelectorAll('.steps i').forEach((element,i) => element.dataset.active = String(i <= index));
  if (current) render(current);
}

function notify(message) {
  clearTimeout(noticeTimer);
  $('notice').textContent = message || '';
  if (message) noticeTimer = setTimeout(() => $('notice').textContent = '', 5000);
}

async function copy(value, message) {
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(value);
    else {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.setAttribute('aria-hidden', 'true');
      document.body.append(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      textarea.remove();
      if (!copied) throw new Error();
    }
    notify(message || 'Copied to clipboard.');
  } catch {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      document.body.append(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      textarea.remove();
      if (!copied) throw new Error();
      notify(message || 'Copied to clipboard.');
    } catch { notify('Clipboard unavailable. Try again from the app.'); }
  }
}

function renderChart(series) {
  const values = Array.from({length:12},(_,i)=>Number(series?.[i]?.fulfilled)||0);
  const max = Math.max(1,...values);
  const points = values.map((value,index)=>({x:index*300/(values.length-1),y:61-value*52/max}));
  let line = 'M' + points[0].x + ' ' + points[0].y;
  for(let i=1;i<points.length;i++){
    const previous=points[i-1], next=points[i], middle=(previous.x+next.x)/2;
    line += ' C'+middle+' '+previous.y+' '+middle+' '+next.y+' '+next.x+' '+next.y;
  }
  $('chart-line').setAttribute('d',line);
  $('chart-area').setAttribute('d',line+' L300 68 L0 68 Z');
  $('usage-chart').setAttribute('aria-label','Fulfilled requests over the last hour: '+values.join(', '));
}

function render(data) {
  current = data;
  if (!screen) {
    if (data.setupComplete) showScreen('dashboard');
    else showScreen('welcome');
  }
  const running = data.state === 'running';
  const stats = data.stats || {};
  const matching = !stats.browser || data.browser === 'auto' || stats.browser === data.browser;
  const connected = running && stats.connected && matching;
  $('status').textContent = {running:'API is running',stopped:'API is stopped',blocked:'Port is in use',legacy:'Older relay running'}[data.state] || 'Checking…';
  $('power-orbit').dataset.state = data.state;
  $('description').textContent = data.message || (running ? (connected?'Ready for requests.':'Waiting for your browser connection.') : 'Start Zyro when you need it.');
  $('start').hidden = running;
  $('stop').hidden = !running;
  $('start').disabled = busy || data.changing || data.state !== 'stopped';
  $('stop').disabled = busy || data.changing || !running || Boolean(stats.active);
  $('playground').disabled = !running || busy;
  $('connection').textContent = connected ? (stats.tabStatus === 'ready' ? 'ChatGPT connected' : 'Extension connected') : 'Browser disconnected';
  $('connection').dataset.connected = String(Boolean(connected));
  $('extension-detected').textContent = connected ? 'Extension detected' : 'Waiting for extension…';
  $('extension-detected').dataset.connected = String(Boolean(connected));
  $('extension-next').disabled = busy || !connected;
  $('settings-extension').textContent = connected ? 'Extension connected.' : 'Load or reload the extension.';
  $('connection-detail').textContent = stats.active ? 'Request in progress' : data.background ? 'Background tabs enabled' : 'Closing the window keeps Zyro running';
  if (!selectedBrowser) selectedBrowser = data.browser !== 'auto' ? data.browser : data.browsers[0];
  for (const button of document.querySelectorAll('.browser-option')) {
    const id = button.dataset.browser;
    const enabled = data.browsers.includes(id);
    button.disabled = !enabled || busy;
    button.setAttribute('aria-pressed', String(selectedBrowser === id));
  }
  $('choose-browser').disabled = busy || !data.browsers.includes(selectedBrowser);
  if (document.activeElement !== $('browser')) $('browser').value = data.browser;
  for (const id of ['chrome','edge','brave']) $('browser').querySelector('option[value="' + id + '"]').disabled = !data.browsers.includes(id);
  for (const id of ['background','setup-background']) {
    $(id).checked = data.background;
    $(id).disabled = busy;
  }
  $('setup-shortcut').textContent = data.shortcutCreated ? 'Shortcut created ✓' : 'Create shortcut';
  $('shortcut').textContent = data.shortcutCreated ? 'Recreate shortcut' : 'Create shortcut';
  for (const id of ['accepted','fulfilled','failed']) $(id).textContent = stats[id] || 0;
  $('active').textContent = stats.active && running ? 'In progress' : stats.uncertain ? stats.uncertain + ' need checking' : stats.accepted ? 'Idle' : 'No activity yet';
  renderChart(stats.activity);
}

async function refresh() {
  if (busy) return;
  try { render(await request('/status')); }
  catch { if (screen === 'dashboard') $('status').textContent = 'Control offline'; }
}

async function action(path) {
  if (busy) return false;
  busy = true;
  if (current) render(current);
  try {
    const data = await request(path,'POST');
    if (data.notice) notify(data.notice);
    render(data);
    return true;
  } catch(error) { notify(error.message); return false; }
  finally { busy = false; await refresh(); }
}

$('begin').addEventListener('click',()=>showStep(0));
$('back').addEventListener('click',()=>step===0?showScreen('welcome'):showStep(step-1));
for(const button of document.querySelectorAll('.browser-option')) button.addEventListener('click',()=>{selectedBrowser=button.dataset.browser;render(current);});
$('choose-browser').addEventListener('click', async () => {
  if (!await action('/browser/'+selectedBrowser)) return;
  showStep(1);
  if ($('extension-next').disabled) await action('/extensions');
});
$('open-extensions').addEventListener('click',()=>action('/extensions'));
$('copy-folder').addEventListener('click',()=>copy(current.extensionFolder,'Extension folder path copied.'));
$('show-folder').addEventListener('click',()=>action('/extension-folder'));
$('extension-next').addEventListener('click',()=>showStep(2));
$('extension-later').addEventListener('click',()=>showStep(2));
$('sign-in').addEventListener('click',()=>action('/chatgpt'));
for(const id of ['background','setup-background']) $(id).addEventListener('change',()=>action('/background/'+($(id).checked?'on':'off')));
$('setup-shortcut').addEventListener('click',()=>action('/shortcut'));
$('shortcut').addEventListener('click',()=>action('/shortcut'));
$('finish-setup').addEventListener('click',async()=>{if(await action('/setup/complete')) showScreen('dashboard');});
$('reset-setup').addEventListener('click',async()=>{if(await action('/setup/reset')) showStep(0);});
$('nav-home').addEventListener('click',()=>showScreen('dashboard'));
$('nav-docs').addEventListener('click',()=>showScreen('docs'));
$('nav-settings').addEventListener('click',()=>showScreen('settings'));
$('dashboard-docs').addEventListener('click',()=>showScreen('docs'));
for(const button of document.querySelectorAll('.back-home')) button.addEventListener('click',()=>showScreen('dashboard'));
$('browser').addEventListener('change',()=>action('/browser/'+$('browser').value));
$('settings-extensions').addEventListener('click',()=>action('/extensions'));
for(const id of ['start','stop','playground']) $(id).addEventListener('click',()=>action('/'+id));
$('copy-prompt').addEventListener('click',()=>copy(integrationPrompt,'Integration prompt copied.'));
for(const button of document.querySelectorAll('[data-copy]')) button.addEventListener('click',()=>copy(button.dataset.copy));
function pinHelp() {
  const platform = current?.platform;
  $('pin-instructions').textContent = platform === 'win32'
    ? 'Create the shortcut, then search for Zyro Local in Start. Right-click it and choose Pin to taskbar.'
    : platform === 'darwin'
      ? 'Create the shortcut, open Zyro Local from Applications, then choose Options → Keep in Dock.'
      : 'Create the shortcut, search for Zyro Local in your applications, then right-click and select Add to Favorites or Pin.';
  $('pin-dialog').showModal();
}
$('pin').addEventListener('click',pinHelp);
$('setup-pin').addEventListener('click',pinHelp);
$('close-pin').addEventListener('click',()=>$('pin-dialog').close());
void refresh();
setInterval(refresh,1500);
