const connect = document.querySelector('#connect');
const newChat = document.querySelector('#new-chat');
const copyUrl = document.querySelector('#copy-url');
const copyUrlLabel = copyUrl.querySelector('span');
const endpoint = document.querySelector('#endpoint-url');
const copyStatus = document.querySelector('#copy-status');
const status = document.querySelector('#status');
const statusDetail = document.querySelector('#status-detail');
const connection = status.closest('.connection');
const feedback = document.querySelector('#feedback');
const infoButton = document.querySelector('#info-button');
const info = infoButton.parentElement;
let selecting = false;
let copyTimer;
let statusTimer;
let statusRevision = 0;

function showStatus(state, message, detail) {
  connection.dataset.state = state;
  if (status.textContent !== message) status.textContent = message;
  if (statusDetail.textContent !== detail) statusDetail.textContent = detail;
}

async function updateStatus() {
  if (selecting) return;
  const revision = ++statusRevision;
  try {
    const state = await chrome.runtime.sendMessage({ type: 'popup-status' });
    if (revision !== statusRevision) return;
    if (state.error) throw new Error(state.error);
    connect.disabled = !state.canConnect;
    if (!state.relay) showStatus('offline', 'Local relay offline', 'Run node server.mjs in the Zyro folder.');
    else if (state.busy) showStatus('pending', 'Prompt in progress', 'Wait for the current Zyro request to finish.');
    else if (state.ready) showStatus('connected', 'ChatGPT connected', 'Your local API is ready to use.');
    else if (!state.connected) showStatus('pending', 'Connecting to the local relay…', 'Zyro is starting the browser connection.');
    else if (!state.selected) showStatus('pending', 'ChatGPT will open on request', 'You can also open a ChatGPT tab below.');
    else showStatus('pending', 'ChatGPT isn’t ready', state.detail ?? 'Check that you’re signed in and the tab is open.');
  } catch (error) {
    if (revision !== statusRevision) return;
    connect.disabled = true;
    showStatus('offline', 'Couldn’t check the connection', error.message);
  } finally {
    if (revision === statusRevision) statusTimer = setTimeout(updateStatus, 2_000);
  }
}

async function selectChat(messageForTab, detail) {
  clearTimeout(statusTimer);
  statusRevision++;
  selecting = true;
  connect.disabled = true;
  newChat.disabled = true;
  feedback.textContent = '';
  showStatus('pending', 'Connecting to ChatGPT…', detail);
  try {
    const result = await chrome.runtime.sendMessage(await messageForTab());
    if (result.error) throw new Error(result.error);
  } catch (error) {
    feedback.textContent = error.message;
  } finally {
    selecting = false;
    newChat.disabled = false;
    void updateStatus();
  }
}

connect.addEventListener('click', () => {
  void selectChat(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return { type: 'select-tab', tabId: tab?.id };
  }, 'Attaching to your current tab.');
});

newChat.addEventListener('click', () => {
  void selectChat(() => ({ type: 'open-new-chat' }), 'Opening a new tab.');
});

copyUrl.addEventListener('click', async () => {
  clearTimeout(copyTimer);
  try {
    await navigator.clipboard.writeText(endpoint.textContent);
    copyUrlLabel.textContent = 'Copied!';
    feedback.textContent = '';
    copyStatus.textContent = 'API URL copied.';
    copyTimer = setTimeout(() => {
      copyUrlLabel.textContent = 'Copy API URL';
      copyStatus.textContent = '';
    }, 1500);
  } catch {
    copyUrlLabel.textContent = 'Copy API URL';
    copyStatus.textContent = '';
    feedback.textContent = 'Select the API URL above to copy it.';
  }
});

const showInfo = () => info.removeAttribute('data-dismissed');
info.addEventListener('pointerenter', showInfo);
infoButton.addEventListener('focus', showInfo);
infoButton.addEventListener('click', showInfo);
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') info.setAttribute('data-dismissed', '');
});

void updateStatus();
