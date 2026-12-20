# Zyro Local

1. Extract the entire ZIP. Keep the **Zyro Local** folder together.
2. Install [Node.js 22 or newer](https://nodejs.org/en/download) if needed.
3. Double-click **Start Zyro** (Windows or macOS). On Linux, run `sh "Start Zyro.sh"` in this folder if your file manager does not execute scripts.
4. In the Zyro control panel, choose Chrome, Edge, or Brave. Click **Extensions**, turn on Developer mode, click Load unpacked, and choose **Load this folder in Extensions**.
5. Click **Open ChatGPT**, sign in in that same browser profile, and check the connection in Zyro.
6. Click **Create app shortcut** to add Zyro Local to your computer's app launcher. Keep this folder in the same location.

The local API is **http://127.0.0.1:8765/v1**. The control panel is **http://127.0.0.1:8766**.

Closing the ChatGPT tab or control window does not stop the API. The extension can open a new ChatGPT tab when necessary. After restarting the computer, open Zyro Local again. Use **Stop** in the control panel to stop the API.

If a launcher does not open, run `node "Zyro Runtime/desktop.mjs"` inside this folder. On macOS you may need to open the unsigned command file from Finder or run it in Terminal. If another program uses port 8765, close that program; Zyro will not stop unrelated applications.

The control panel counts accepted, fulfilled, failed and uncertain jobs for the current API session, without storing prompt or reply content.

[API documentation](https://zyrolocal.vercel.app/docs/) · [Setup guide](https://zyrolocal.vercel.app/setup/)
