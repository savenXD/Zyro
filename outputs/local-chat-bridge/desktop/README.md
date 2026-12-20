# Zyro Local

1. Extract the entire ZIP. Keep the **Zyro Local** folder together.
2. Install [Node.js 22 or newer](https://nodejs.org/en/download) if needed.
3. Double-click **Start Zyro** (Windows or macOS). On Linux, run `sh "Start Zyro.sh"` in this folder if your file manager does not execute scripts.
4. Click **Set up Zyro**, choose your browser and follow the extension installation wizard. Use **Copy folder path** when you click Load unpacked in the browser.
5. Open ChatGPT, sign in, and choose whether new ChatGPT tabs should open in the background. Create an app shortcut if desired.
6. Finish setup. The Home screen shows the API status, request usage, and a copyable integration prompt. The Docs page contains the endpoint and SDK settings.

The local API is **http://127.0.0.1:8765/v1**. The control panel is **http://127.0.0.1:8766**.

Closing the ChatGPT tab or control window does not stop the API. Background mode creates inactive ChatGPT tabs when the extension and browser are running. If the entire browser is closed, open your selected browser again. The extension can open a new ChatGPT tab when necessary. After restarting the computer, open Zyro Local again. Use **Stop** in the control panel to stop the API.

If a launcher does not open, run `node "Zyro Runtime/desktop.mjs"` inside this folder. On macOS you may need to open the unsigned command file from Finder or run it in Terminal. If another program uses port 8765, close that program; Zyro will not stop unrelated applications.

The control panel counts accepted, fulfilled, failed and uncertain jobs for the current API session, without storing prompt or reply content.

[API documentation](https://zyrolocal.vercel.app/docs/) · [Setup guide](https://zyrolocal.vercel.app/setup/)
