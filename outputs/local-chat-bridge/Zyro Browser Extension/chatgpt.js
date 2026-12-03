(() => {
  if (globalThis.localChatBridgeProtocolV2) return;
  globalThis.localChatBridgeProtocolV2 = true;

  const editorSelector = [
    '#prompt-textarea',
    '[contenteditable="true"][data-testid="prompt-textarea"]',
    'form [contenteditable="true"][role="textbox"][aria-label="Ask ChatGPT"]',
  ].join(', ');
  const sendSelector = [
    'button[data-testid="send-button"]',
    'button[aria-label="Send prompt"]',
    'button[type="submit"][aria-label="Send"]',
  ].join(', ');
  const stopSelector = [
    'button[data-testid="stop-button"]',
    'button[aria-label="Stop generating"]',
    'button[aria-label="Stop streaming"]',
    'button[aria-label="Stop response"]',
    'form button[aria-label="Stop"]',
  ].join(', ');
  let busy = false;

  const normalize = (value) => value.replace(/\s+/g, ' ').trim();

  function waitForChange(ms) {
    return new Promise((resolve) => {
      const observer = new MutationObserver(settle);
      const timeout = setTimeout(settle, ms);
      observer.observe(document.body ?? document.documentElement, {
        subtree: true, childList: true, characterData: true, attributes: true,
        attributeFilter: ['aria-label', 'disabled', 'aria-disabled', 'data-talvt-turn-state'],
      });
      function settle() {
        clearTimeout(timeout);
        observer.disconnect();
        resolve();
      }
    });
  }

  function visible(selector, root = document) {
    return [...root.querySelectorAll(selector)].find((node) => node.getClientRects().length);
  }

  function messages(role) {
    const selector = role === 'user'
      ? '[data-user-message-bubble="true"]'
      : '[data-response-body]';
    const currentLayout = [...document.querySelectorAll(selector)];
    if (currentLayout.length) return currentLayout;
    return [...document.querySelectorAll('main [data-message-author-role="' + role + '"]')];
  }

  function freshChat() {
    return location.pathname === '/' && !messages('user').length && !messages('assistant').length;
  }

  function key(node) {
    return node.getAttribute('data-message-id')
      || node.getAttribute('data-response-body')
      || node.closest('[data-chatgpt-search-message-ids]')?.getAttribute('data-chatgpt-search-message-ids')
      || node;
  }

  function promptText(node) {
    const body = node.querySelector('[data-search-result-target], [data-thread-reading-passage]') ?? node;
    return normalize(body.innerText ?? body.textContent);
  }

  function insert(editor, prompt) {
    if (editor instanceof HTMLTextAreaElement) {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(editor, prompt);
      editor.dispatchEvent(new InputEvent('input', { bubbles: true, data: prompt }));
    } else if (editor.isContentEditable) {
      if (editor.classList.contains('ProseMirror')) {
        // ProseMirror can insert from a paste event without the tab's window being focused.
        const data = new DataTransfer();
        data.setData('text/plain', prompt);
        editor.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data }));
      }
      if (!normalize(editor.innerText)) {
        editor.focus();
        const range = document.createRange();
        range.selectNodeContents(editor);
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        document.execCommand('insertText', false, prompt);
      }
    }
    if (normalize(editor.value ?? editor.innerText) !== normalize(prompt)) {
      throw new Error('The prompt could not be entered in the ChatGPT composer.');
    }
  }

  function composerRoot(editor) {
    return editor.closest('#thread-bottom') ?? editor.closest('form') ?? editor.parentElement;
  }

  function attachmentControls(editor) {
    const root = composerRoot(editor);
    const selectors = [
      'button[aria-label^="Remove file" i]', 'button[aria-label^="Remove image" i]',
      'button[aria-label^="Remove attachment" i]', 'button[title^="Remove file" i]',
      'button[data-testid*="remove-attachment" i]', 'button[data-testid*="remove-file" i]',
    ];
    return [...root.querySelectorAll(selectors.join(','))].filter((node) => node.getClientRects().length);
  }

  function accepts(input, file) {
    const tokens = input.accept.toLowerCase().split(',').map((token) => token.trim()).filter(Boolean);
    return !tokens.length || tokens.some((token) =>
      token === file.type || file.name.toLowerCase().endsWith(token) && token.startsWith('.') ||
      token.endsWith('/*') && file.type.startsWith(token.slice(0, -1)));
  }

  async function attach(editor, attachments) {
    const data = new DataTransfer();
    for (const { name, dataUrl } of attachments) {
      const [header, encoded] = dataUrl.split(',', 2);
      const type = header.slice(5, -7);
      const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
      data.items.add(new File([bytes], name, { type }));
    }
    const files = [...data.files];
    const inputs = [...document.querySelectorAll('input[type="file"]:not([disabled])')];
    const usable = (input) => (input.multiple || files.length === 1) && files.every((file) => accepts(input, file));
    const input = inputs.find((node) => composerRoot(editor).contains(node) && usable(node)) ??
      inputs.find((node) => /^upload-(files|photos|file-input)$/.test(node.id) && usable(node));

    if (input) {
      input.files = data.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      editor.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }));
    }

    const deadline = Date.now() + 55_000;
    while (Date.now() < deadline) {
      const current = visible(editorSelector);
      if (current && attachmentControls(current).length === files.length) return current;
      await waitForChange(200);
    }
    throw new Error('ChatGPT did not confirm all attachments. Check the ChatGPT composer before retrying.');
  }

  const outputExtensions = {
    'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp',
    'application/pdf': 'pdf', 'text/plain': 'txt', 'text/markdown': 'md', 'text/csv': 'csv',
    'text/tab-separated-values': 'tsv',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  };
  const outputLimit = 10 * 1024 * 1024;

  function fileUrl(source, image) {
    let url;
    try { url = new URL(source, location.href); } catch { return null; }
    if (url.protocol === 'blob:' && url.origin === location.origin) return url;
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (url.hostname.endsWith('.oaiusercontent.com')) return url;
    if (url.origin === location.origin && /^\/(?:backend-api\/(?:estuary\/)?(?:content|files?)(?:\/|$)|api\/files?\/)/.test(url.pathname)) {
      return url;
    }
    if (image && url.origin === location.origin && url.pathname.startsWith('/files/')) return url;
    return null;
  }

  function replyFiles(answers) {
    const candidates = new Map();
    for (const node of answers) {
      const body = node.closest('[data-message-author-role="assistant"]') ?? node;
      for (const link of body.querySelectorAll('a[href]')) {
        const filename = link.getAttribute('download') || link.innerText.trim();
        const url = fileUrl(link.href, false);
        if (url || link.protocol === 'sandbox:') candidates.set(link.href, { url, filename });
      }
      for (const image of body.querySelectorAll('img')) {
        const url = fileUrl(image.currentSrc || image.src, true);
        if (url && !candidates.has(url.href)) candidates.set(url.href, { url, filename: image.alt });
      }
    }
    return [...candidates.values()];
  }

  function readDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  async function replyAsset(url, remaining, id, signal) {
    const response = await fetch(url, { credentials: 'same-origin', redirect: 'error', signal }).catch(() => null);
    if (response?.ok && response.body) {
      const reader = response.body.getReader();
      const chunks = [];
      let length = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > remaining) {
          await reader.cancel();
          throw new Error('reply files exceed 10 MiB total');
        }
        chunks.push(value);
      }
      return { chunks, length, mime: response.headers.get('content-type'), name: response.headers.get('content-disposition') };
    }
    if (!url.hostname.endsWith('.oaiusercontent.com')) throw new Error('ChatGPT did not provide the file bytes');
    const asset = await chrome.runtime.sendMessage({ type: 'reply-asset', id, url: url.href, limit: remaining });
    if (!asset || asset.error) throw new Error(asset?.error ?? 'the browser could not download the file');
    const bytes = Uint8Array.from(atob(asset.encoded), (character) => character.charCodeAt(0));
    return { chunks: [bytes], length: bytes.byteLength, mime: asset.mime, name: asset.name };
  }

  function cleanName(name) {
    return name.replace(/[\\/\x00-\x1f\x7f]/g, '_').slice(0, 140).trim();
  }

  async function downloadReplyFiles(candidates, id) {
    const attachments = [];
    const attachment_errors = [];
    let remaining = outputLimit;
    const signal = AbortSignal.timeout(20_000);
    for (const [index, { url, filename }] of candidates.slice(0, 4).entries()) {
      const label = cleanName(filename || 'File ' + (index + 1));
      try {
        if (!url) throw new Error('this file is available only in the ChatGPT conversation');
        const asset = await replyAsset(url, remaining, id, signal);
        const type = asset.mime?.split(';')[0].toLowerCase();
        const headerName = asset.name?.match(/filename="?([^";]+)"?/i)?.[1];
        const nameHint = headerName ? cleanName(headerName) : label;
        const namedExtension = nameHint.split('.').at(-1)?.toLowerCase();
        const extension = Object.hasOwn(outputExtensions, type) ? outputExtensions[type] : undefined;
        const suffix = namedExtension === 'jpeg' ? 'jpg' : namedExtension;
        const namedType = Object.keys(outputExtensions).find((key) => outputExtensions[key] === suffix);
        if (!extension && !(type === 'application/octet-stream' && namedType)) throw new Error('unsupported reply file type');
        if (!asset.length) throw new Error('the file is empty');
        const name = suffix === extension || !extension ? nameHint : 'chatgpt-' + (index + 1) + '.' + extension;
        const dataUrl = await readDataUrl(new Blob(asset.chunks, { type: extension ? type : namedType }));
        attachments.push({ name, dataUrl });
        remaining -= asset.length;
      } catch (error) {
        attachment_errors.push(label + ': ' + error.message + '.');
      }
    }
    if (candidates.length > 4) attachment_errors.push('ChatGPT returned more than four files.');
    return { attachments, attachment_errors };
  }

  function answerText(node) {
    const selector = '[data-markdown-text-style="assistant-message"], .markdown';
    const blocks = [...node.querySelectorAll(selector)].filter(
      (block) => !block.parentElement.closest(selector),
    );
    if (blocks.length) return blocks.map((block) => block.innerText.trim()).filter(Boolean).join('\n\n');
    return node.innerText.trim();
  }

  function composerHealth(editor, fresh) {
    if (!editor) return { status: 'composer_missing', detail: 'Open ChatGPT and sign in to show the message box.' };
    if (fresh && !freshChat()) return { status: 'not_fresh', detail: 'The new ChatGPT tab is no longer a fresh conversation.' };
    if (visible(stopSelector)) return { status: 'generating', detail: 'Wait for ChatGPT to finish its current reply.' };
    const editable = editor instanceof HTMLTextAreaElement ? !editor.disabled && !editor.readOnly : editor.isContentEditable;
    if (!editable || editor.getAttribute('aria-disabled') === 'true') {
      return { status: 'composer_disabled', detail: 'Open ChatGPT and check why its message box is unavailable.' };
    }
    if (normalize(editor.value ?? editor.innerText) || attachmentControls(editor).length) {
      return { status: 'draft', detail: 'Save or clear your draft in ChatGPT before using Zyro.' };
    }
    return { status: 'ready' };
  }

  async function ask({ id, prompt, fresh, guarded, attachments = [] }, progress) {
    let editor = visible(editorSelector);
    for (let attempt = 0; !editor && attempt < 20; attempt++) {
      await waitForChange(200);
      editor = visible(editorSelector);
    }
    const health = composerHealth(editor, fresh);
    if (health.status !== 'ready') throw new Error(health.detail);

    const previousUsers = new Set(messages('user').map(key));
    const previousAnswers = new Set(messages('assistant').map(key));
    if (attachments.length) editor = await attach(editor, attachments);
    if (normalize(editor.value ?? editor.innerText)) throw new Error('The ChatGPT composer changed before Zyro could enter the prompt.');
    insert(editor, prompt);

    let send;
    for (let attempt = 0; attempt < (attachments.length ? 150 : 30); attempt++) {
      const form = (visible(editorSelector) ?? editor).closest('form');
      send = visible(sendSelector, form ?? document);
      if (send && !send.disabled && send.getAttribute('aria-disabled') !== 'true') break;
      send = undefined;
      await waitForChange(100);
    }
    if (!send) throw new Error('ChatGPT did not enable its Send button. Check the prompt in the ChatGPT tab.');
    if (guarded) {
      const grant = await chrome.runtime.sendMessage({ type: 'authorize-submit', id });
      if (!grant?.allowed || !Number.isFinite(grant.validUntil) || Date.now() >= grant.validUntil) {
        throw new Error('The relay could not authorize sending. The prompt is still in the ChatGPT composer.');
      }
      const current = visible(editorSelector);
      if (!current || normalize(current.value ?? current.innerText) !== normalize(prompt) ||
          attachmentControls(current).length !== attachments.length ||
          !send.isConnected || send.disabled || send.getAttribute('aria-disabled') === 'true' ||
          (fresh && !freshChat()) || visible(stopSelector)) {
        throw new Error('The ChatGPT composer changed before Zyro could send.');
      }
    }
    send.click();
    progress('sending');

    const start = Date.now();
    const expectedText = normalize(prompt);
    let lastText = '';
    let stableSince = 0;
    let streaming = false;
    let submitted = false;
    while (Date.now() - start < 260_000) {
      await waitForChange(300);
      const newUsers = messages('user').filter((node) => !previousUsers.has(key(node)));
      const expected = newUsers.find((node) => promptText(node) === expectedText);
      if (expected && newUsers.at(-1) !== expected) {
        throw new Error('Another message was sent in the ChatGPT tab while the bridge was waiting.');
      }
      if (!expected) {
        if (Date.now() - start > 30_000) throw new Error('ChatGPT did not show the submitted prompt. Check the conversation before retrying.');
        continue;
      }
      if (!submitted) {
        submitted = true;
        progress('submitted');
      }

      const turn = expected.closest('[data-talvt-turn-state]');
      const answers = messages('assistant').filter((node) =>
        !previousAnswers.has(key(node)) &&
        (expected.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        (!turn || node.closest('[data-talvt-turn-state]') === turn));
      const text = answers.map(answerText).filter(Boolean).join('\n\n');
      const turnStates = answers.map((node) =>
        node.closest('[data-talvt-turn-state]')?.getAttribute('data-talvt-turn-state'));
      const generating = Boolean(visible(stopSelector)) ||
        turnStates.some((state) => state && state !== 'complete');
      const completed = turnStates.length > 0 && turnStates.every((state) => state === 'complete');
      streaming ||= generating;
      if (text !== lastText || generating) {
        lastText = text;
        stableSince = Date.now();
      }
      const files = replyFiles(answers);
      const material = text || files.length;
      if (material && !stableSince) stableSince = Date.now();
      if (material && !generating && (completed || Date.now() - stableSince >= (streaming ? 1_200 : 3_000))) {
        return files.length ? { text, ...await downloadReplyFiles(files, id) } : { text };
      }
    }
    throw new Error('ChatGPT did not finish a text reply in time. Check the conversation before retrying.');
  }

  async function returnResult(id, outcome) {
    const deadline = Date.now() + 60_000;
    while (Date.now() < deadline) {
      const result = await chrome.runtime.sendMessage({ type: 'result', id, ...outcome }).catch(() => null);
      if (result?.delivered || result?.expired) return;
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
    console.error('Zyro Local could not return the ChatGPT result.');
  }

  chrome.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message?.type === 'probe-v2') {
      const health = busy ? { status: 'busy', detail: 'Zyro is already handling a prompt in this tab.' }
        : composerHealth(visible(editorSelector), message.fresh);
      respond({ ...health, ready: health.status === 'ready', attachments: true });
      return;
    }
    if (message?.type !== 'guarded-prompt') return;
    if (busy) {
      respond({ accepted: false, error: 'The ChatGPT tab is still handling a prompt.' });
      return;
    }
    busy = true;
    respond({ accepted: true });
    let heartbeat;
    function progress(state) {
      if (!message.guarded) return;
      clearInterval(heartbeat);
      const sendProgress = () => {
        void chrome.runtime.sendMessage({ type: 'job-progress', id: message.id, submitted: state === 'submitted' })
          .catch(() => {});
      };
      sendProgress();
      heartbeat = setInterval(sendProgress, 15_000);
    }
    void ask(message, progress).then(
      (outcome) => outcome,
      (error) => ({ error: error.message }),
    ).then((outcome) => {
      clearInterval(heartbeat);
      busy = false;
      return returnResult(message.id, outcome);
    }).catch((error) => console.error('Local Chat Bridge:', error));
  });
})();
