import { access, mkdir, writeFile } from 'node:fs/promises';
import { makeDownload, platforms, downloadName } from '../outputs/local-chat-bridge/download.mjs';

const exported = new URL('../outputs/local-chat-bridge/frontend/out/', import.meta.url);
const exportExists = await access(exported).then(() => true, () => false);
for (const platform of platforms) {
  const name = downloadName(platform);
  const zip = await makeDownload(platform);
  const directories = [
    '../outputs/',
    '../outputs/local-chat-bridge/web/downloads/',
    '../outputs/local-chat-bridge/frontend/public/downloads/',
    ...(exportExists ? ['../outputs/local-chat-bridge/frontend/out/downloads/'] : []),
  ];
  for (const directory of directories) {
    const target = new URL(directory + name, import.meta.url);
    await mkdir(new URL('./', target), { recursive: true });
    await writeFile(target, zip);
  }
}
console.log('Packaged Windows, macOS, Linux and portable Zyro downloads.');
