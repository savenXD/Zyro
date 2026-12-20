# Zyro Local

Zyro Local connects your signed-in ChatGPT tab to your code through a local, OpenAI-compatible chat API. It includes a Node.js relay, a Chromium extension, and a browser playground.

## Quick start

Requires Node.js 22 or newer and Chrome, Edge, or Brave.

Download the ZIP from the [Zyro setup page](https://zyro-zeta-five.vercel.app/setup/), extract it, and double-click the included `Start Zyro.cmd` on Windows or `Start Zyro.command` on macOS. On Linux, run `sh "Start Zyro.sh"` in the extracted folder. The relay has no package install. Follow the setup guide to load the extension once and test the local Playground.

For a developer checkout:

```sh
git clone https://github.com/savenXD/Zyro.git
cd Zyro/outputs/local-chat-bridge
node server.mjs
```

1. Open [Zyro Local](http://127.0.0.1:8765/) and follow the [setup guide](http://127.0.0.1:8765/setup/).
2. In your browser’s extensions page, enable **Developer mode**, select **Load unpacked**, and choose the `Zyro Browser Extension` folder inside `local-chat-bridge`.
3. Sign in to ChatGPT in that browser profile. Open the [playground](http://127.0.0.1:8765/playground/) to try a prompt.

The checkout includes the built website. The relay itself needs no package install. While it’s running, the [ZIP download](http://127.0.0.1:8765/downloads/zyro-local.zip) gives you a standalone copy.

## Screenshots

### Homepage

![Zyro Local homepage showing the local API and setup button](docs/screenshots/home.webp)

### Playground

![Zyro Local playground with its prompt composer and relay connection status](docs/screenshots/playground.webp)

### Setup guide

![Zyro Local setup guide with the download and installation steps](docs/screenshots/setup.webp)

## Call the API

```sh
curl --fail-with-body http://127.0.0.1:8765/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -d '{"model":"zyro-local","messages":[{"role":"user","content":"Explain recursion in one paragraph."}]}'
```

Use `http://127.0.0.1:8765/v1` as the SDK base URL and `zyro-local` as the model. The extension sends prompts through the selected ChatGPT tab. Model access and usage limits follow that signed-in account. The relay listens only on loopback and processes one request at a time.

- [Installation and API reference](outputs/local-chat-bridge/README.md) covers SDKs, attachments, fresh chats, recovery, and browser origins.
- [Development guide](outputs/ZYRO-PROJECT.md) covers the repository layout, website build, packaging, and checks.
