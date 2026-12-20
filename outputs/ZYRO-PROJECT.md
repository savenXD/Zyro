# Zyro Local development guide

Zyro is a loopback HTTP relay paired with a Chromium extension. A client sends a request to the relay, the extension submits it in the selected ChatGPT tab, and the relay returns the reply.

## Repository layout

| Path | Purpose |
| --- | --- |
| `outputs/local-chat-bridge/server.mjs` | Node.js relay, API routes, and static site serving |
| `outputs/local-chat-bridge/Zyro Browser Extension/` | Extension popup, background worker, and ChatGPT tab integration |
| `outputs/local-chat-bridge/frontend/` | Frontend source and assets |
| `outputs/local-chat-bridge/web/` | Built static site, checked in so the relay runs immediately after cloning |
| `outputs/local-chat-bridge/desktop.mjs` | Loopback desktop control service, starts and stops the relay |
| `outputs/local-chat-bridge/desktop/` | Control panel, native shortcut helpers and platform launchers |
| `outputs/local-chat-bridge/download.mjs` | Shared ZIP builder used by the relay and packaging script |
| `work/check-zyro-api.mjs`, `work/check-zyro-hero-fold.mjs` | API and browser regression checks |
| `docs/screenshots/` | Live app screenshots for the GitHub README |

## Build and run

From the repository root, using Node.js 22 or newer:

```sh
npm ci --prefix outputs/local-chat-bridge/frontend
npm run build --prefix outputs/local-chat-bridge/frontend
node outputs/local-chat-bridge/desktop.mjs
```

The build refreshes `outputs/local-chat-bridge/web/` and packages the ZIP for the static deployment and the local distribution. Restart a running relay after rebuilding so it loads the new site and download. The homepage, setup, playground, and API docs are served at `http://127.0.0.1:8765/`.

In the original design workspace, `work/zyro-next/` is a separate local working copy and exports to `work/web/`. Keep its changed frontend source files in sync with `outputs/local-chat-bridge/frontend/`. If the relay runs from a separately extracted distribution, sync the installed files and verify that instance independently.

## Package and verify

```sh
node scripts/package.mjs
node work/check-zyro-api.mjs

npm ci --prefix work/site-qa
npx --prefix work/site-qa playwright-core install chromium
node work/check-zyro-hero-fold.mjs
```

The packaging script writes Windows, macOS, Linux and portable ZIPs in `outputs/` and identical static download assets in `web/downloads/` and `frontend/public/downloads/` (plus `frontend/out/downloads/` if present). The archive excludes the static ZIP itself and contains only the built site, runtime files, extension, and start launchers. The hosted site serves the ZIP directly, while the relay can regenerate it from an extracted copy. The browser check requires the `unzip` command, extracts the ZIP to a temporary folder, and exercises navigation, downloads, and a mock playground exchange. Set `ZYRO_CHROMIUM_EXECUTABLE` to use an existing Chromium installation. The API check uses a simulated extension worker and a separate local port. The API and browser checks can run without signing in to ChatGPT.

See the [user and API guide](local-chat-bridge/README.md) for configuration and examples.
