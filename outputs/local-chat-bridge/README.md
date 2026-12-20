# Zyro Local

Use ChatGPT in Chrome as a local text API for your own projects. Each installation uses the ChatGPT session in that Chrome profile. The relay listens only on `127.0.0.1`.

## Set up on each computer

1. Extract the ZIP and open the `local-chat-bridge` folder. Install Node.js 22 or newer if needed. On Windows double-click `Start Zyro.cmd`, on macOS double-click `Start Zyro.command`, or on Linux run `sh "Start Zyro.sh"` in that folder. You can also run `node server.mjs` in a terminal inside the extracted folder (or `outputs/local-chat-bridge` in a checkout). Keep it running. The relay has no dependencies to install.
2. Open `chrome://extensions/` in Chrome, `edge://extensions/` in Edge, or `brave://extensions/` in Brave. Enable **Developer mode**, choose **Load unpacked**, and select **Zyro Browser Extension** inside the extracted **local-chat-bridge** folder.
3. Sign in at `https://chatgpt.com/` in the same browser profile. Zyro automatically picks an open ChatGPT tab. If there is none, the next request opens a visible tab and uses it as the default.
4. Open **Zyro Local** in the Extensions menu and click **Copy API URL**. To pick a conversation, open its tab and click **Use this ChatGPT tab**. Click **+** to open and select a new ChatGPT tab. SDK settings are listed below.

The visual setup guide is at `http://127.0.0.1:8765/setup/`. To update an earlier installation, replace the extracted project files and restart `node server.mjs`. If your browser was using the old **extension** folder, remove that entry from Manage Extensions and load **Zyro Browser Extension**. For later updates, click **Reload** on the extension card.

## Use it in a project

| Setting | Value |
| --- | --- |
| Base URL | `http://127.0.0.1:8765/v1` |
| Base URL for the Groq SDK | `http://127.0.0.1:8765` |
| Chat endpoint | `POST /v1/chat/completions` |
| Model | `zyro-local` |
| API key | Optional. Use the placeholder `zyro-local` if the SDK requires a value. |

For an agent adding this to a project, give it the base URL, model name, and endpoint from the table. Tell it to use the OpenAI Chat Completions request format with `stream: false` and to read `choices[0].message.content`. The project’s process and the relay need to run on the same computer.

### curl

```sh
curl --fail-with-body http://127.0.0.1:8765/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -d '{"model":"zyro-local","messages":[{"role":"user","content":"What is encapsulation?"}]}'
```

### JavaScript with an OpenAI-compatible client

Install `openai` in your project if it does not already have a compatible client.

```js
import OpenAI from 'openai';

const zyro = new OpenAI({
  baseURL: 'http://127.0.0.1:8765/v1',
  apiKey: 'zyro-local',
  maxRetries: 0,
  timeout: 360_000,
});

const result = await zyro.chat.completions.create({
  model: 'zyro-local',
  messages: [{ role: 'user', content: 'What is encapsulation?' }],
  stream: false,
});

console.log(result.choices[0].message.content);
```

To recover from a dropped connection, send an `Idempotency-Key` header with a unique value for each new prompt. With the SDK, pass `{ headers: { 'Idempotency-Key': requestId } }` as the second argument to `create()`. If the connection drops, repeat the same request with the same key to get the existing result. Keep the message body and fresh-chat setting the same. A different key starts a new request.

Zyro returns `not_submitted` when it knows it never authorized the send. If it returns `submission_unknown`, check the ChatGPT conversation before starting a new request. You can check the original result again with the same key. Automatic retries are disabled in the example so a client call without a key cannot silently send a second prompt.

If your project already uses `groq-sdk`, keep its client and configure it with `new Groq({ baseURL: 'http://127.0.0.1:8765', apiKey: 'zyro-local', maxRetries: 0, timeout: 360_000 })`. Use the same `zyro-local` model and chat completion call.

## Start a fresh ChatGPT conversation

By default, requests continue in the ChatGPT tab Zyro detected or the one you selected. If neither exists, the request opens a tab and makes it the default. If the default tab is closed, Zyro looks for another open ChatGPT tab before opening one itself.

To send a one-off prompt without the earlier conversation, use the same endpoint and add `X-Zyro-New-Chat: 1`. Chrome opens a visible ChatGPT tab and keeps it open. Requests without the header continue in the default tab.

```sh
curl --fail-with-body http://127.0.0.1:8765/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -H 'X-Zyro-New-Chat: 1' \
  -d '{"model":"zyro-local","messages":[{"role":"user","content":"Write a two-line welcome message."}]}'
```

With the OpenAI or Groq JavaScript SDK, pass `{ headers: { 'X-Zyro-New-Chat': '1' } }` as the second argument to `chat.completions.create()`. Send just the current user message if you want to omit earlier turns from the request. In the popup, **New ChatGPT tab** opens a fresh chat and makes it the selected tab for later default requests.

### Browser-based projects

The easiest setup is to call Zyro from your project’s local backend. To call it directly from a browser development server, set `ZYRO_ALLOWED_ORIGINS` before starting Zyro. Use a comma-separated list of exact loopback origins, for example `http://localhost:5173`. Give access only to local apps you want using your selected ChatGPT conversation.

## Send and receive images and documents

Reload the Zyro Local extension after updating. In the Playground, use the paperclip, drop files onto the composer, or paste an image, then add a prompt. Returned images can be previewed and reply files downloaded from the conversation.

For the API, use a final user message with a `content` array. Add a `text` part and one or more `image_url` parts with inline base64 data URLs, or `file` parts with `file.filename` and `file.file_data`. Earlier messages still use text strings. Supported files are PNG, JPEG, non-animated GIF, PDF, DOCX, TXT, Markdown, CSV, TSV, XLSX, and PPTX. Send up to four files totaling 10 MiB. ChatGPT may apply its own upload limits.

Read `choices[0].message.content` for text. Zyro may also return `choices[0].message.attachments` as an array of `{ name, dataUrl }` objects and `attachment_errors` for files it could not retrieve. Some downloads are available only inside the ChatGPT tab. Reply files are held in relay memory for recent results. Save them before restarting the relay.

The local API guide at `http://127.0.0.1:8765/docs/#attachments` includes copyable request and download examples, MIME and size limits, and a website integration contract.

## API behavior

- `GET /v1/models` lists `zyro-local`. Chat completions accept text and attachments and return a completed reply. Streaming, tools, sampling options, and token usage are outside this API.
- A single user message is sent as typed. Multiple text messages are included together as context in one prompt. The roles in that context do not change ChatGPT’s instruction hierarchy.
- Calls share the conversation you selected in Chrome, so previous turns there can influence later replies. The `zyro-local` model name points to that tab. Choose the actual ChatGPT model in Chrome. For separate projects, select a separate ChatGPT conversation when switching between them.
- The relay handles one request at a time across the API and the local chat page. An overlapping request returns HTTP `409`. A disconnected extension returns `503`. Keep Chrome open while a request runs.
- The placeholder key is not a secret. Programs on the same computer can call the API. The relay blocks other browser origins by default and never listens on a LAN address.
- The relay and extension communicate on your computer. The selected ChatGPT tab still sends the prompt over the internet using your existing ChatGPT session. Results are available for 15 minutes. For Playground and API requests with an `Idempotency-Key`, the relay also saves recovery status and replies in `.zyro-recovery.json` in the relay folder. It stores a fingerprint in place of the original request body. ChatGPT handles its conversation history as usual.

## Rebuild the website

The ZIP includes the static Next.js export, so the relay can serve it with `node server.mjs`. To work on the frontend source, run `npm ci --prefix frontend`, then `npm run build --prefix frontend`. The build replaces the generated `web` folder. Restart the relay to load the new export.

The ChatGPT integration uses the official [OpenAI Blossom](https://openai.com/brand/). The mark belongs to OpenAI. DM Sans, Barlow Condensed, Bricolage Grotesque, and Outfit are distributed under the SIL Open Font License. Their license texts are in `frontend/public/assets/`.

Use `/playground/` for the browser tester and `/docs/` for setup and API examples. The homepage’s model cards are illustrative. The models a relay can use are determined by the signed-in ChatGPT account and the selected tab.
