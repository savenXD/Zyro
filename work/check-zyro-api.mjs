import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const temp = await mkdtemp(join(tmpdir(), 'zyro-local-qa-'));
const source = new URL('../outputs/local-chat-bridge/', import.meta.url);
await cp(source, temp, { recursive: true });
const entry = join(temp, 'server.mjs');
const port = 18767;
const relay = 'http://127.0.0.1:' + port;
const dev = 'http://localhost:5173';
await writeFile(entry, (await readFile(entry, 'utf8')).replaceAll('8765', String(port)));
const child = spawn(process.execPath, [entry], {
  env: { ...process.env, ZYRO_ALLOWED_ORIGINS: dev },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const exiting = once(child, 'exit');
const up = once(child.stdout, 'data');
const bridge = { 'X-Local-Chat-Bridge': '1' };
const post = (data, headers = {}, signal) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(data),
  signal,
});
const fetchAt = (path, options) => fetch(relay + path, options);
const worker = (fresh = false) => fetchAt('/worker/next', {
  headers: fresh ? { ...bridge, 'X-Zyro-Worker-New-Chat': '1' } : bridge,
}).then((res) => res.json());
const result = (id, data) => fetchAt('/worker/result', post({ id, ...data }, bridge));
const prompt = { model: 'zyro-local', messages: [{ role: 'user', content: 'Test one' }] };
const completion = (data, headers, signal) => fetchAt('/v1/chat/completions', post(data, headers, signal));

try {
  await Promise.race([up, exiting.then(() => { throw new Error('Relay did not start'); })]);
  const listing = await fetchAt('/v1/models').then((res) => res.json());
  assert.equal(listing.data[0].id, 'zyro-local');
  assert.equal((await completion(prompt)).status, 503);
  assert.equal((await completion(prompt, { Origin: 'https://outside.example' })).status, 403);
  const preflight = await fetchAt('/v1/chat/completions', {
    method: 'OPTIONS',
    headers: { Origin: dev, 'Access-Control-Request-Headers': 'content-type,authorization' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), dev);
  assert.equal((await completion({ ...prompt, stream: true })).status, 400);
  assert.equal((await completion({ ...prompt, model: 'different' })).status, 400);

  const preferences = (browser) => fetchAt('/api/desktop-preferences',
    post({ browser, background: false }, { ...bridge, Origin: relay }));
  assert.equal((await preferences('edge')).status, 200);
  const chromePoll = fetchAt('/worker/next', {
    headers: { ...bridge, 'X-Zyro-Worker-Browser': 'chrome', 'X-Zyro-Worker-Guarded': '1' },
  });
  await chromePoll;
  const edgeStatus = await fetchAt('/api/status', { headers: bridge }).then((response) => response.json());
  assert.equal(edgeStatus.connected, false);
  assert.equal(edgeStatus.hasChatTab, false);
  assert.equal((await completion(prompt)).status, 503);
  assert.equal((await preferences('auto')).status, 200);

  const next = worker();
  const response = completion(prompt);
  const first = await next;
  assert.equal(first.prompt, 'Test one');
  assert.equal((await completion(prompt)).status, 409);
  assert.equal((await result(first.id, { text: 'Test answer' })).status, 200);
  const received = await response;
  assert.equal(received.status, 200);
  const reply = await received.json();
  assert.equal(reply.object, 'chat.completion');
  assert.equal(reply.model, 'zyro-local');
  assert.equal(reply.choices[0].message.content, 'Test answer');

  const nextHistory = worker();
  const history = completion({
    ...prompt,
    messages: [
      { role: 'system', content: 'Be brief' },
      { role: 'assistant', content: 'First answer' },
      ...prompt.messages,
    ],
  }, { Origin: dev, Authorization: 'Bearer zyro-local' });
  const second = await nextHistory;
  assert.match(second.prompt, /"role":"system","content":"Be brief"/);
  assert.match(second.prompt, /"role":"assistant","content":"First answer"/);
  await result(second.id, { error: 'Test worker failure' });
  const failed = await history;
  assert.equal(failed.status, 502);
  assert.equal(failed.headers.get('access-control-allow-origin'), dev);
  assert.equal((await failed.json()).error.message, 'Test worker failure');

  const pageWorker = worker();
  const page = fetchAt('/api/jobs', post({ prompt: 'Existing UI' }, { ...bridge, Origin: relay }));
  const pageJob = await pageWorker;
  assert.equal(pageJob.prompt, 'Existing UI');
  const pageResponse = await page;
  assert.equal(pageResponse.status, 202);
  const pageId = (await pageResponse.json()).id;
  assert.equal(pageJob.id, pageId);
  const pageReply = fetchAt('/api/jobs/' + pageId + '?wait=1', { headers: bridge });
  await result(pageId, { text: 'Existing UI response' });
  assert.equal((await (await pageReply).json()).text, 'Existing UI response');

  for (const [name, module, baseURL] of [
    ['OpenAI', process.env.ZYRO_TEST_SDK, relay + '/v1'],
    ['Groq', process.env.ZYRO_TEST_GROQ, relay],
  ]) {
    if (!module) continue;
    const { default: SDK } = await import(module);
    const client = new SDK({ baseURL, apiKey: 'zyro-local', maxRetries: 0 });
    assert.equal((await client.models.list()).data[0].id, 'zyro-local');
    const nextSdk = worker();
    const sdk = client.chat.completions.create({ ...prompt, stream: false });
    const sdkJob = await nextSdk;
    assert.equal(sdkJob.prompt, 'Test one');
    await result(sdkJob.id, { text: 'SDK response' });
    assert.equal((await sdk).choices[0].message.content, 'SDK response');
    const nextFresh = worker(true);
    for (let i = 0; i < 10; i++) {
      if ((await fetchAt('/api/status', { headers: bridge }).then((response) => response.json())).connected) break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    const freshCall = client.chat.completions.create({ ...prompt, stream: false }, {
      headers: { 'X-Zyro-New-Chat': '1' },
    });
    const freshJob = await nextFresh;
    assert.equal(freshJob.newChat, true);
    await result(freshJob.id, { text: 'Fresh SDK response' });
    assert.equal((await freshCall).choices[0].message.content, 'Fresh SDK response');
    console.log('Passed: official ' + name + ' JavaScript SDK model listing, default completion, and fresh-chat header.');
  }
  console.log('Passed: model listing, credentials-free chat completion, validation, origin checks, concurrency, conversation context, worker errors, and existing UI.');
} finally {
  child.kill();
  await exiting;
  await rm(temp, { recursive: true, force: true });
}
