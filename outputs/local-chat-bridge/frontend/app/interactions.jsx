'use client';

import { useEffect, useRef, useState } from 'react';
import Lenis from 'lenis';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowUp, Check, CircleAlert, Copy, Download, MessageSquare, Paperclip, X } from 'lucide-react';
import { controlOrigin, localOrigin } from './local-api';
import { fileType, inputExtensions, maxFileBytes, maxFiles } from './attachments.mjs';
import { clearPendingJob, followPlaygroundJob, getPendingJob, getPlaygroundConnection } from './playground-relay';

export function SmoothScroll({ coast }) {
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    let scroll;
    const sync = () => {
      scroll?.destroy();
      scroll = preference.matches ? null : new Lenis({
        autoRaf: true,
        anchors: true,
        ...(coast ? {
          duration: 1.5,
          easing: (progress) => {
            const remaining = 1 - progress;
            return 1 - (.72 * remaining ** 12 + .28 * remaining ** 3);
          },
          wheelMultiplier: 1.08,
        } : { lerp: .085 }),
        allowNestedScroll: true,
        stopInertiaOnNavigate: true,
      });
      // Update the orbit after Lenis moves the page and before the frame paints.
      if (coast) scroll?.on('scroll', () => ScrollTrigger.update());
    };
    sync();
    preference.addEventListener('change', sync);
    return () => {
      preference.removeEventListener('change', sync);
      scroll?.destroy();
    };
  }, [coast]);
  return null;
}

export function Reveal({ as = 'div', children, delay = 0, ...props }) {
  const reduced = useReducedMotion();
  const Element = motion[as];
  return <Element
    {...props}
    data-reveal
    initial={reduced ? false : { y: 12, opacity: .55 }}
    whileInView={reduced ? undefined : { y: 0, opacity: 1 }}
    transition={{ duration: .44, delay, ease: [0.22, 1, 0.36, 1] }}
    viewport={{ once: true, amount: .12 }}
  >{children}</Element>;
}

export function LegacyLandingLinks() {
  useEffect(() => {
    const routes = { '#test': '/playground/', '#docs': '/docs/', '#fresh-chat': '/docs/#fresh-chat' };
    const target = routes[window.location.hash];
    if (target) window.location.replace(target);
  }, []);
  return null;
}

export function CopyButton({ value, label, buttonText = 'Copy', iconOnly = false }) {
  const [feedback, setFeedback] = useState('');
  const reset = useRef();
  useEffect(() => () => clearTimeout(reset.current), []);
  async function copy() {
    clearTimeout(reset.current);
    try {
      await navigator.clipboard.writeText(value);
      setFeedback('Copied');
    } catch {
      setFeedback('Copy unavailable');
    }
    reset.current = setTimeout(() => setFeedback(''), 1500);
  }
  const Icon = feedback === 'Copied' ? Check : iconOnly && feedback ? CircleAlert : Copy;
  const copyLabel = `Copy ${label}`;
  const accessibleLabel = buttonText === 'Copy' || buttonText === copyLabel ? copyLabel : `${buttonText} · ${copyLabel}`;
  return <button type="button" className="copy-button" onClick={copy} aria-label={accessibleLabel}
    title={iconOnly ? feedback || accessibleLabel : undefined}>
    <Icon size={14} aria-hidden /><span className={iconOnly ? 'sr-only' : undefined} aria-live="polite">{feedback || buttonText}</span>
  </button>;
}

const suggestions = ['Explain recursion.', 'Give me three slogan ideas.', 'Write a tiny Python function.'];

function RecoveryActions({ id, check, dismiss }) {
  return <div className="suggestions">
    <button type="button" onClick={() => void check(id)}>Check for reply</button>
    <button type="button" onClick={dismiss}>Dismiss recovery</button>
  </div>;
}

const emptyFiles = { items: [], error: '' };

function ReplyFile({ attachment }) {
  const [url, setUrl] = useState();
  const type = fileType(attachment.name);
  useEffect(() => {
    if (!type) return;
    const encoded = attachment.dataUrl.split(',', 2)[1];
    if (!encoded) return;
    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
    const localUrl = URL.createObjectURL(new Blob([bytes], { type }));
    setUrl(localUrl);
    return () => URL.revokeObjectURL(localUrl);
  }, [attachment.dataUrl, type]);

  if (!url) return null;
  return <a className="chat-attachment-download" href={url} download={attachment.name}>
    {type.startsWith('image/') && <img src={url} alt="" />}
    <span><Download size={16} aria-hidden />{attachment.name}</span>
  </a>;
}

export function Playground() {
  const [local, setLocal] = useState(false);
  useEffect(() => setLocal(window.location.hostname === '127.0.0.1'), []);
  if (local) return <LocalPlayground />;
  return <section className="playground" aria-labelledby="playground-title">
    <div className="page-shell playground-bar"><h1 id="playground-title">Playground</h1></div>
    <div className="chat-empty">
      <span className="chat-empty-icon"><MessageSquare size={24} aria-hidden /></span>
      <h2>Open Zyro on your computer.</h2>
      <p>Start Zyro Local to send messages through your own ChatGPT browser session.</p>
      <div className="suggestions">
        <a className="action action-solid" href="/setup/">Set up Zyro</a>
        <a className="action action-outline" href={localOrigin + '/playground/'}>Open local Playground</a>
      </div>
    </div>
  </section>;
}

function LocalPlayground() {
  const [prompt, setPrompt] = useState('');
  const [files, setFiles] = useState(emptyFiles);
  const picker = useRef();
  const [connection, setConnection] = useState({ state: 'checking', text: 'Checking connection…' });
  const [turns, setTurns] = useState([]);
  const [recovery, setRecovery] = useState(null);
  const pending = useRef();
  const input = useRef();
  const transcript = useRef();
  const followLatest = useRef(true);
  const latest = turns.at(-1);
  const ready = connection.state === 'ready';
  const setupHref = { disconnected: '/setup/#install-extension', offline: controlOrigin + '/' }[connection.state];
  const setupLink = setupHref && <a className="action action-solid action-small" href={setupHref}
    target={turns.length || connection.state === 'offline' ? '_blank' : undefined} rel="noopener">
    {connection.state === 'offline' ? 'Open Zyro control panel' : 'Connect the API'}
  </a>;
  const emptyMessage = {
    ready: 'Messages go to the ChatGPT tab connected to Zyro.',
    checking: 'Checking for the local relay and browser extension.',
    disconnected: 'Open your ChatGPT browser with the Zyro Local extension enabled. Once it connects, you can send a message here.',
    offline: 'Click Start API in the control panel. If the panel is closed, open Start Zyro from your extracted download first.',
    pending: connection.text,
  }[connection.state];

  useEffect(() => {
    const scroll = transcript.current;
    if (followLatest.current) scroll.scrollTop = scroll.scrollHeight;
  }, [turns.length, latest?.notice]);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function refresh() {
      try {
        const status = await getPlaygroundConnection(controller.signal);
        if (!controller.signal.aborted) setConnection(status);
      } catch {
        if (!controller.signal.aborted) setConnection({ state: 'offline', text: 'Local relay unavailable' });
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 4000);
    }
    void refresh();
    const saved = getPendingJob();
    if (saved) void runJob(saved);
    return () => {
      controller.abort();
      pending.current?.abort();
      clearTimeout(timer);
    };
  }, []);

  function dismissRecovery() {
    clearPendingJob();
    setRecovery(null);
  }

  async function runJob(id, newPrompt, inputFiles = []) {
    if (pending.current && !pending.current.signal.aborted) return;
    const controller = new AbortController();
    pending.current = controller;
    setRecovery(null);
    const started = performance.now();
    const seconds = () => ((performance.now() - started) / 1000).toFixed(1) + ' s';
    const notice = newPrompt ? 'Sending prompt…' : 'Recovering your reply…';
    followLatest.current = true;
    setTurns((current) => {
      const next = { notice, error: undefined, elapsed: '0.0 s', busy: true };
      if (current.at(-1)?.id === id) return [...current.slice(0, -1), { ...current.at(-1), ...next }];
      return [...current, { id, prompt: newPrompt, fileNames: inputFiles.map((file) => file.name), ...next }];
    });
    if (newPrompt) {
      setPrompt('');
      setFiles(emptyFiles);
    }
    const updateRun = (fields) => setTurns((current) => {
      const turn = current.at(-1);
      return turn?.id === id ? [...current.slice(0, -1), { ...turn, ...fields }] : current;
    });
    const timer = setInterval(() => {
      if (!controller.signal.aborted) updateRun({ elapsed: seconds() });
    }, 100);
    try {
      const job = await followPlaygroundJob({
        id, prompt: newPrompt, files: inputFiles, signal: controller.signal,
        onWait: () => updateRun({ notice: 'Waiting for ChatGPT…' }),
        onReconnect: () => updateRun({ notice: 'Recovering your reply…' }),
      });
      if (controller.signal.aborted) return;
      setRecovery(job.recovery ?? null);
      if (job.state === 'done') updateRun({
        text: job.text, attachments: job.attachments, attachmentErrors: job.attachment_errors,
        notice: '', elapsed: seconds(), busy: false,
      });
      else updateRun({ notice: '', error: job.error ?? 'Zyro could not determine the outcome.', elapsed: null, busy: false });
    } catch {
      if (!controller.signal.aborted) updateRun({ notice: '', error: 'Could not check the existing request.', elapsed: null, busy: false });
    } finally {
      clearInterval(timer);
      if (pending.current === controller) pending.current = undefined;
    }
  }

  function send(event) {
    event.preventDefault();
    if (ready && !recovery && prompt.trim()) void runJob(crypto.randomUUID(), prompt.trim(), files.items);
  }

  function addFiles(picked) {
    const incoming = Array.from(picked);
    if (!incoming.length) return;
    setFiles((current) => {
      const items = [...current.items, ...incoming];
      if (incoming.some((file) => !inputExtensions.includes(file.name.split('.').at(-1).toLowerCase()) || !fileType(file.name) || file.size === 0)) {
        return { ...current, error: 'Choose a supported, nonempty image or document.' };
      }
      if (items.length > maxFiles || items.reduce((total, file) => total + file.size, 0) > maxFileBytes) {
        return { ...current, error: 'Attach up to four files totaling 10 MiB.' };
      }
      return { items, error: '' };
    });
  }

  function sendOnEnter(event) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing ||
      !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    event.preventDefault();
    event.currentTarget.form.requestSubmit();
  }

  return <section className="playground" aria-labelledby="playground-title">
    <div className="page-shell playground-bar">
      <h1 id="playground-title">Playground</h1>
      <div className="playground-status">
        <span className="connection" data-state={connection.state} role="status"><i aria-hidden />{connection.text}</span>
        {turns.length > 0 && setupLink}
      </div>
    </div>
    <div className="chat-scroll" ref={transcript} tabIndex={turns.length ? 0 : undefined}
      role={turns.length ? 'region' : undefined} aria-label={turns.length ? 'Conversation history' : undefined} onScroll={(event) => {
      const scroll = event.currentTarget;
      followLatest.current = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 48;
    }}>
      {turns.length === 0 ? <div className="chat-empty">
        <span className="chat-empty-icon"><MessageSquare size={24} aria-hidden /></span>
        <h2>Start a conversation.</h2>
        <p>{emptyMessage}</p>
        {setupLink}
        {ready && <div className="suggestions" role="group" aria-label="Sample prompts">
          {suggestions.map((choice) => <button key={choice} type="button" onClick={() => { setPrompt(choice); input.current?.focus(); }}>{choice}</button>)}
        </div>}
      </div> : <div className="chat-thread" role="log" aria-label="Conversation" aria-relevant="additions">
        <ol role="list">
          {turns.map((turn, index) => <li className="chat-turn" key={index}>
            {turn.prompt && <div className="chat-user">
              <span className="sr-only">You</span>
              <p>{turn.prompt}</p>
              {turn.fileNames?.length > 0 && <ul className="chat-sent-files" aria-label="Sent attachments">
                {turn.fileNames.map((name, i) => <li key={i}><Paperclip size={14} aria-hidden />{name}</li>)}
              </ul>}
            </div>}
            <div className="chat-reply">
              <div className="chat-reply-heading">
                <strong>ChatGPT</strong>
                {turn.elapsed !== null && <span className="response-time" aria-label={turn.busy ? undefined : 'Response time ' + turn.elapsed}>
                  <span id={turn === latest ? 'elapsed' : undefined} aria-hidden={turn.busy || undefined}>{turn.elapsed}</span>
                </span>}
              </div>
              {turn.notice && <p className="chat-notice" role="status">{turn.notice}</p>}
              {turn.error && <p className="chat-error" role="alert">{turn.error}</p>}
              {turn === latest && recovery && <RecoveryActions id={recovery} check={runJob} dismiss={dismissRecovery} />}
              {turn.text && <p className="reply-text" id={turn === latest ? 'reply' : undefined}>{turn.text}</p>}
              {turn.attachments?.length > 0 && <div className="chat-reply-files">
                {turn.attachments.map((attachment, i) => <ReplyFile key={i} attachment={attachment} />)}
              </div>}
              {turn.attachmentErrors?.length > 0 && <ul className="chat-error">
                {turn.attachmentErrors.map((error, i) => <li key={i}>{error}</li>)}
              </ul>}
            </div>
          </li>)}
        </ol>
      </div>}
    </div>

    <div className="chat-compose" hidden={!ready && turns.length === 0 && !prompt && files.items.length === 0}>
      {files.error && <p className="chat-file-error" role="alert">{files.error}</p>}
      <form onSubmit={send} className="chat-composer" onDragOver={(event) => {
        if (event.dataTransfer.types.includes('Files')) event.preventDefault();
      }} onDrop={(event) => {
        if (event.dataTransfer.files.length) {
          event.preventDefault();
          addFiles(event.dataTransfer.files);
        }
      }}>
        {files.items.length > 0 && <ul className="chat-file-list" aria-label="Attachments to send">
          {files.items.map((file, index) => <li key={index}>
            <span title={file.name}>{file.name}</span>
            <button type="button" aria-label={'Remove ' + file.name}
              onClick={() => setFiles({ items: files.items.filter((_, i) => i !== index), error: '' })}><X size={16} aria-hidden /></button>
          </li>)}
        </ul>}
        <input ref={picker} type="file" hidden multiple accept={inputExtensions.map((type) => '.' + type).join(',')}
          onChange={(event) => { addFiles(event.target.files); event.target.value = ''; }} />
        <button type="button" className="chat-attach" aria-label="Attach images or documents" title="Attach images or documents"
          onClick={() => picker.current?.click()}><Paperclip size={19} aria-hidden /></button>
        <label htmlFor="prompt" className="sr-only">Prompt</label>
        <textarea id="prompt" ref={input} value={prompt} onChange={(event) => setPrompt(event.target.value)}
          onKeyDown={sendOnEnter} onPaste={(event) => {
            if (event.clipboardData.files.length) {
              event.preventDefault();
              addFiles(event.clipboardData.files);
              const text = event.clipboardData.getData('text/plain');
              if (text) setPrompt((value) => value + text);
            }
          }} rows={2} maxLength={16000} placeholder="Message ChatGPT…" required />
        <button disabled={!ready || latest?.busy || Boolean(recovery) || !prompt.trim()} type="submit" className="chat-send" aria-label="Send" title="Send">
          <ArrowUp size={20} aria-hidden />
        </button>
      </form>
    </div>
  </section>;
}
