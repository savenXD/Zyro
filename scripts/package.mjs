import { access, mkdir, writeFile } from 'node:fs/promises';
import { makeDownload } from '../outputs/local-chat-bridge/download.mjs';

const zip = await makeDownload();
const exported = new URL('../outputs/local-chat-bridge/frontend/out/', import.meta.url);
const exportExists = await access(exported).then(() => true, () => false);
for (const path of [
  '../outputs/zyro-local.zip',
  '../outputs/local-chat-bridge/web/downloads/zyro-local.zip',
  '../outputs/local-chat-bridge/frontend/public/downloads/zyro-local.zip',
  ...(exportExists ? ['../outputs/local-chat-bridge/frontend/out/downloads/zyro-local.zip'] : []),
]) {
  const target = new URL(path, import.meta.url);
  await mkdir(new URL('./', target), { recursive: true });
  await writeFile(target, zip);
}
console.log('Packaged Zyro Local for local and static downloads.');
