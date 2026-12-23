import { CopyButton } from '../interactions';
import { completionUrl, localOrigin } from '../local-api';
import { SiteFrame } from '../site-frame';
import './docs.css';

export const metadata = { title: 'Docs · Zyro Local', description: 'Install Zyro and connect your project to the local ChatGPT API.' };

const endpoint = localOrigin + '/v1';
const playgroundUrl = localOrigin + '/playground/';
const shellContinuation = String.fromCharCode(92);
const curl = [
  'curl --fail-with-body ' + endpoint + '/chat/completions ' + shellContinuation,
  "  -H 'Content-Type: application/json' " + shellContinuation,
  "  -d '{",
  '    "model": "zyro-local",',
  '    "messages": [',
  '      {"role": "user", "content": "Explain recursion."}',
  '    ]',
  "  }'",
].join('\n');

const javascript = `import OpenAI from 'openai';

const zyro = new OpenAI({
  baseURL: '${endpoint}',
  apiKey: 'zyro-local',
  maxRetries: 0,
  timeout: 360_000,
});

const reply = await zyro.chat.completions.create({
  model: 'zyro-local',
  messages: [{ role: 'user', content: 'Explain recursion.' }],
  stream: false,
});

console.log(reply.choices[0].message.content);`;

const attachmentExample = `import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { randomUUID } from 'node:crypto';

const [screenshot, document] = await Promise.all([
  readFile('screenshot.png'),
  readFile('brief.pdf'),
]);

const requestId = randomUUID();
const response = await fetch('${endpoint}/chat/completions', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Idempotency-Key': requestId,
  },
  body: JSON.stringify({
    model: 'zyro-local',
    stream: false,
    messages: [{
      role: 'user',
      content: [
        { type: 'text', text: 'Compare these files and create a short PDF summary.' },
        { type: 'image_url', image_url: {
          url: 'data:image/png;base64,' + screenshot.toString('base64'),
        }},
        { type: 'file', file: {
          filename: 'brief.pdf',
          file_data: 'data:application/pdf;base64,' + document.toString('base64'),
        }},
      ],
    }],
  }),
  signal: AbortSignal.timeout(360_000),
});

const body = await response.json();
if (!response.ok) throw new Error(body.error.message);
const message = body.choices[0].message;
console.log(message.content);
for (const file of message.attachments ?? []) {
  const bytes = Buffer.from(file.dataUrl.split(',', 2)[1], 'base64');
  await writeFile(basename(file.name), bytes, { flag: 'wx' });
}
for (const warning of message.attachment_errors ?? []) console.warn(warning);`;

const contract = `Zyro Local integration contract
Relay: ${localOrigin} (loopback only; same computer as ChatGPT)
Endpoint: POST /v1/chat/completions; models: GET /v1/models
Request: application/json; model zyro-local; stream false; n 1.
Roles: system, developer, user, assistant. Use nonempty text and end with a
user message. Roles are forwarded as text context through the selected tab.
Final user content can be
an array with text plus image_url or file parts. Use inline base64 data URLs.
image_url.image_url.url is the image data URL. file.file contains filename
and file_data. Send a matching MIME type; max 4 files / 10 MiB total.
Read choices[0].message.content; it can be empty for a file-only reply.
Optional message.attachments: [{ name, dataUrl }]. Decode base64 for downloads.
Optional message.attachment_errors: string[]; keep the text when a file fails.
One request at a time; wait for completion. Allow up to 360 seconds client-side.
Headers: Idempotency-Key for a stable request id; X-Zyro-New-Chat: 1 for a new tab.
Treat network errors or submission_unknown as ambiguous. Never auto-resubmit
with a new key. Check the selected ChatGPT tab before retrying.
Use a local backend or explicitly allow the exact browser development origin.
No live stream, tools, remote input URLs, or upload-by-file-id.`;

const sections = [
  ['setup', 'Quick start'],
  ['check-connection', 'Check your connection'],
  ['first-request', 'Send your first request'],
  ['api-settings', 'API settings'],
  ['javascript', 'JavaScript example'],
  ['attachments', 'Images and documents'],
  ['integration-contract', 'Website integration contract'],
  ['fresh-chat', 'Choose a conversation'],
  ['browser-apps', 'Browser apps'],
  ['troubleshooting', 'Troubleshooting'],
];

function Example({ title, label, children }) {
  return <figure className="docs-example">
    <figcaption><span>{title}</span><CopyButton value={children} label={label} /></figcaption>
    <pre><code>{children}</code></pre>
  </figure>;
}

export default function DocsPage() {
  return <SiteFrame current="/docs/">
    <div className="docs-page" id="docs">
      <div className="page-shell docs-layout">
        <header className="docs-intro">
          <p className="docs-kicker">Zyro Local documentation</p>
          <h1>Connect a project.</h1>
          <p>Zyro serves an OpenAI-compatible Chat Completions endpoint on your computer. The browser extension sends prompts through your signed-in ChatGPT tab and returns the completed reply and any available files.</p>
        </header>

        <nav className="docs-contents" aria-label="On this page">
          <h2>On this page</h2>
          <ul>
            {sections.map(([id, label]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}
          </ul>
        </nav>

        <article className="docs-article">
          <section id="setup">
            <h2>Quick start</h2>
            <ol>
              <li>Install Node.js 22 or newer. <a href="/setup/">Download Zyro Local</a> for your operating system and unzip it.</li>
              <li>Open <strong>Start Zyro</strong> and click <strong>Set up Zyro</strong>. On Linux, run <code>sh "Start Zyro.sh"</code> from the extracted folder.</li>
              <li>In Chrome, Edge, or Brave, open Extensions, turn on Developer mode, and choose <strong>Load unpacked</strong>. Select <strong>Load this folder in Extensions</strong> from the extracted download.</li>
              <li>Open ChatGPT and sign in using that browser profile. In Zyro’s control panel, click <strong>Start API</strong> if the API is stopped.</li>
            </ol>
            <p>See the <a href="/setup/#setup-help">manual setup guide</a> for browser-specific extension addresses and the desktop launch command.</p>
          </section>

          <section id="check-connection">
            <h2>Check your connection</h2>
            <p>Open the <a href={playgroundUrl}>local Playground</a>. When it says <strong>ChatGPT tab connected</strong>, send a short prompt to test the whole connection. If the extension is connected with no tab open, Zyro can open one when you send.</p>
            <p>If you see <strong>Connect the API</strong>, follow the setup link. Keep your selected browser open with the extension enabled. The Playground checks the connection automatically.</p>
            <p>To check the relay from a terminal, run the command below. A response listing <code>zyro-local</code> confirms the relay is running. A Playground reply confirms the browser can send prompts.</p>
            <Example title="cURL · List models" label="relay check">{'curl --fail-with-body ' + endpoint + '/models'}</Example>
          </section>

          <section id="first-request">
            <h2>Send your first request</h2>
            <p>Run this command in Bash or a compatible shell on the same computer as the relay. Read the completed answer in <code>choices[0].message.content</code>.</p>
            <Example title="cURL · Chat completion" label="cURL request">{curl}</Example>
            <p>Send <code>stream: false</code> or omit it. Zyro returns one complete text response. The attachment API can return files alongside the text. The relay does not stream tokens or accept tool calls.</p>
          </section>

          <section id="api-settings">
            <h2>API settings</h2>
            <p>Use the base URL with an SDK and the complete endpoint for a raw HTTP request. The <code>zyro-local</code> model name routes your request to the selected ChatGPT tab. Choose the actual model in that tab.</p>
            <dl className="docs-settings">
              <div><dt>OpenAI-compatible base URL</dt><dd><code>{endpoint}</code><CopyButton value={endpoint} label="OpenAI base URL" /></dd></div>
              <div><dt>Groq SDK base URL</dt><dd><code>{localOrigin}</code><CopyButton value={localOrigin} label="Groq base URL" /></dd></div>
              <div><dt>Direct completion URL · POST</dt><dd><code>{completionUrl}</code><CopyButton value={completionUrl} label="direct endpoint" /></dd></div>
              <div><dt>Model</dt><dd><code>zyro-local</code></dd></div>
              <div><dt>API key</dt><dd>Use the placeholder <code>zyro-local</code> if your SDK requires a value.</dd></div>
            </dl>
          </section>

          <section id="javascript">
            <h2>JavaScript example</h2>
            <p>Install the <code>openai</code> package in your Node.js project, then point the client at the local base URL. The longer timeout gives ChatGPT time to finish, and disabling automatic retries avoids sending the same prompt twice after an interruption.</p>
            <Example title="JavaScript · OpenAI client" label="JavaScript example">{javascript}</Example>
          </section>

          <section id="attachments">
            <h2>Send and receive images and documents</h2>
            <p>In the <a href={playgroundUrl}>local Playground</a>, use the paperclip, drop files onto the composer, or paste an image. Add a prompt explaining what to do with the files. If ChatGPT returns a file Zyro can read, the reply shows a download link and previews supported images.</p>
            <p>Through the API, give the final user message a <code>content</code> array. Include a <code>text</code> part plus the image or document parts. Use base64 data URLs. Earlier messages continue to use text strings.</p>
            <dl className="docs-settings">
              <div><dt>Image input</dt><dd><code>type: "image_url"</code> with <code>image_url.url</code>. Supports PNG, JPEG, and non-animated GIF.</dd></div>
              <div><dt>Document input</dt><dd><code>type: "file"</code> with <code>file.filename</code> and <code>file.file_data</code>. Supports PDF, DOCX, TXT, Markdown, CSV, TSV, XLSX, and PPTX.</dd></div>
              <div><dt>Attachment limits</dt><dd>Up to four files and 10 MiB total in each direction. A file must be nonempty with a matching filename extension and MIME type. The selected ChatGPT account and model may apply their own upload limits.</dd></div>
            </dl>
            <p>Run this example from a local Node.js backend. It sends a PNG and PDF, then saves any attachments returned with the reply.</p>
            <Example title="JavaScript · Send and save files" label="attachment example">{attachmentExample}</Example>
            <h3>Reply format and file lifetime</h3>
            <p>Read the text at <code>choices[0].message.content</code>. For a file-only reply it can be an empty string. When available, <code>choices[0].message.attachments</code> contains objects with <code>name</code> and <code>dataUrl</code>. This field is a Zyro extension to Chat Completions.</p>
            <p>Some ChatGPT downloads are available only through a control inside the conversation. If Zyro can see a file but cannot retrieve it, <code>attachment_errors</code> lists the problem. Keep the text reply, show the warning, and let the user open the ChatGPT tab to retrieve the file. Save returned files promptly. The relay keeps files for up to 15 minutes, across the four most recent replies with files, and clears them on restart.</p>
            <p>For a website, decode the data URL into a Blob and offer a named download, or render validated image types in a preview. Revoke any object URL when it is no longer in use. Treat filenames and reply text as untrusted user content.</p>
          </section>

          <section id="integration-contract">
            <h2>Website integration contract</h2>
            <p>Give this contract to a coding agent building against Zyro. It includes the request and reply fields, retry behavior, and local browser access rules.</p>
            <Example title="Integration contract" label="integration contract">{contract}</Example>
            <h3>Errors and retries</h3>
            <dl className="docs-troubleshooting">
              <dt>HTTP 400 · Invalid request</dt>
              <dd>Check supported fields, message roles, attachment types and size. Fix the request before trying again.</dd>
              <dt>HTTP 403 · Origin rejected</dt>
              <dd>Use the exact relay host and register the website’s exact loopback origin if calling from a browser.</dd>
              <dt>HTTP 409 · Busy or idempotency conflict</dt>
              <dd>Wait for an active request to finish. An idempotency key can only be reused with the same prompt, files, and chat mode.</dd>
              <dt>HTTP 503 · Relay or extension unavailable</dt>
              <dd>Check the browser extension and ChatGPT tab. Reload the extension after updating to send files.</dd>
              <dt>HTTP 504, or a network interruption</dt>
              <dd>If the error code is <code>submission_unknown</code> or the connection dropped after sending, inspect the ChatGPT conversation before trying again. Reuse the same <code>Idempotency-Key</code> and request body to check the existing operation.</dd>
            </dl>
          </section>

          <section id="fresh-chat">
            <h2>Choose a conversation</h2>
            <p>By default, requests continue in the ChatGPT tab Zyro found or the one you selected. To switch conversations, open the tab you want and choose <strong>Use this tab</strong> in the extension popup.</p>
            <p>To isolate a single API request, send <code>X-Zyro-New-Chat: 1</code>. Zyro opens a new visible ChatGPT tab for that request. Later default requests still use the selected tab. To change the default, use <strong>New ChatGPT tab</strong> in the popup.</p>
          </section>

          <section id="browser-apps">
            <h2>Browser apps</h2>
            <p>You can call the relay through your app’s local backend. For direct requests from a browser development server, set <code>ZYRO_ALLOWED_ORIGINS</code> before starting Zyro. Use exact loopback origins, such as <code>http://localhost:5173</code>, separated by commas if you have more than one.</p>
            <p>The relay listens only on this computer. The selected ChatGPT tab sends messages to ChatGPT through your signed-in session, and the conversation is handled by ChatGPT as usual.</p>
          </section>

          <section id="troubleshooting">
            <h2>Troubleshooting</h2>
            <dl className="docs-troubleshooting">
              <dt>Connection refused</dt>
              <dd><a href="/setup/#start-api">Start the API</a> in the Zyro control panel. Check that your project uses <code>{localOrigin}</code> for the relay host and port.</dd>
              <dt>Extension disconnected · HTTP 503</dt>
              <dd>Open the browser selected in the Zyro control panel and enable the extension in your ChatGPT profile. Reload the extension from Manage Extensions after updating it.</dd>
              <dt>ChatGPT cannot accept messages</dt>
              <dd>Open the selected tab, sign in if needed, and check the message box. Save or clear any unsent draft and wait for any active ChatGPT reply to finish.</dd>
              <dt>Another prompt is running · HTTP 409</dt>
              <dd>Zyro handles one request at a time across the Playground and API. Wait for it to finish before sending another.</dd>
            </dl>
          </section>
        </article>
      </div>
    </div>
  </SiteFrame>;
}
