import { writeFile } from 'node:fs/promises';
import { makeDownload } from '../outputs/local-chat-bridge/download.mjs';

await writeFile(new URL('../outputs/zyro-local.zip', import.meta.url), await makeDownload());
console.log('Wrote outputs/zyro-local.zip');
