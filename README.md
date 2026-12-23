# Zyro Local

Zyro Local connects your signed-in ChatGPT tab to your code through a local, OpenAI-compatible chat API. It includes a Node.js relay, a Chromium extension, and a browser playground.

[![Zyro Local homepage with Aiza, the furry mascot between two code brackets](docs/screenshots/home.webp)](docs/screenshots/home.webp)

## Quick start

Requires Node.js 22 or newer and Chrome, Edge, or Brave.

Choose your operating system on the [Zyro setup page](https://zyrolocal.vercel.app/setup/), extract the ZIP, and open Start Zyro. The control panel can start and stop the API, select a browser, create an app shortcut and show recent request activity. Load the folder named **Load this folder in Extensions** once in your browser.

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

| Unlimited API calls | Use in your next |
| --- | --- |
| [![Unlimited API calls section with the relay usage artwork](docs/screenshots/unlimited-api.webp)](docs/screenshots/unlimited-api.webp) | [![Use-case cards bending into an arc around the caption partway through the scroll animation](docs/screenshots/use-cases.webp)](docs/screenshots/use-cases.webp) |

| Get Zyro | API docs |
| --- | --- |
| [![Get Zyro download section with colorful ribbons and a download button](docs/screenshots/get-zyro.webp)](docs/screenshots/get-zyro.webp) | [![API documentation showing the contents sidebar, quick start, and connection check](docs/screenshots/api-docs.webp)](docs/screenshots/api-docs.webp) |

## Call the API

```sh
curl --fail-with-body http://127.0.0.1:8765/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -d '{"model":"zyro-local","messages":[{"role":"user","content":"Explain recursion in one paragraph."}]}'
```

Use `http://127.0.0.1:8765/v1` as the SDK base URL and `zyro-local` as the model. The extension sends prompts through the selected ChatGPT tab. Model access and usage limits follow that signed-in account. The relay listens only on loopback and processes one request at a time.

- [Installation and API reference](outputs/local-chat-bridge/README.md) covers SDKs, attachments, fresh chats, recovery, and browser origins.
- [Development guide](outputs/ZYRO-PROJECT.md) covers the repository layout, website build, packaging, and checks.
