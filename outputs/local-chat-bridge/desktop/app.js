const $ = id => document.getElementById(id);
let busy = false;
let current;
const headers = { 'X-Zyro-Desktop': '1' };

async function request(path, method = 'GET') {
  const response = await fetch(path, { method, headers });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}
function render(data) {
  current = data;
  const running = data.state === 'running';
  const stats = data.stats || {};
  $('status').textContent = { running: 'API running', stopped: 'API stopped', blocked: 'Port in use', legacy: 'Older relay' }[data.state] || 'Checking…';
  $('status').dataset.state = data.state;
  $('signal').dataset.state = data.state;
  $('description').textContent = data.message || (running ? 'Ready for requests.' : 'Start the API when you need it.');
  $('start').hidden = running;
  $('stop').hidden = !running;
  $('start').disabled = busy || data.changing || data.state !== 'stopped';
  $('stop').disabled = busy || data.changing || !running || Boolean(stats.active);
  $('playground').disabled = !running || busy;
  const connected = running && stats.connected;
  $('connection').textContent = connected ? (stats.hasChatTab && stats.tabStatus === 'ready' ? 'Ready' : 'Extension active') : 'Disconnected';
  $('connection').dataset.state = connected ? 'ready' : 'offline';
  $('connection-detail').textContent = !running ? 'Start the API to connect.' : !connected ? 'Load the browser extension once.' : stats.hasChatTab ? (stats.tabStatus === 'ready' ? 'ChatGPT is ready.' : 'Check your ChatGPT tab.') : 'Open ChatGPT to connect.';
  if (document.activeElement !== $('browser')) $('browser').value = data.browser;
  for (const id of ['chrome','edge','brave']) $('browser').querySelector('option[value="' + id + '"]').disabled = !data.browsers.includes(id);
  for (const id of ['accepted','fulfilled','failed']) $(id).textContent = stats[id] || 0;
  $('active').textContent = stats.active && running ? 'In progress' : stats.uncertain ? stats.uncertain + ' need checking' : stats.accepted ? 'Idle' : 'No requests yet';
  $('recent').replaceChildren(...(stats.recent || []).map(item => {
    const row = document.createElement('li');
    const label = document.createElement('b');
    label.textContent = { queued:'Accepted',done:'Fulfilled',error:'Failed',uncertain:'Check ChatGPT' }[item.state] || item.state;
    const time = document.createElement('time');
    time.textContent = new Date(item.updated).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});
    row.append(label,time);
    return row;
  }));
}
async function refresh() {
  try { if (!busy) render(await request('/status')); }
  catch { $('status').textContent = 'Control offline'; }
}
async function action(path) {
  if (busy) return;
  busy = true;
  if (current) render(current);
  $('notice').textContent = '';
  try {
    const data = await request(path, 'POST');
    if (data.notice) $('notice').textContent = data.notice;
    render(data);
  } catch (error) { $('notice').textContent = error.message; }
  finally { busy = false; await refresh(); }
}
for (const id of ['start','stop','chatgpt','extensions','shortcut','playground']) $(id).addEventListener('click', () => action('/' + id));
$('browser').addEventListener('change', () => action('/browser/' + $('browser').value));
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText('http://127.0.0.1:8765/v1'); $('copy').textContent = 'Copied'; setTimeout(() => $('copy').textContent = 'Copy', 1200); }
  catch { $('notice').textContent = 'Please copy the API URL manually.'; }
});
void refresh();
setInterval(refresh, 1800);
