import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, rename, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const here = new URL('./', import.meta.url);
const cli = fileURLToPath(new URL('node_modules/next/dist/bin/next', here));
const build = spawnSync(process.execPath, [cli, 'build'], { cwd: here, stdio: 'inherit' });
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

const target = new URL('../web', here);
const staging = await mkdtemp(fileURLToPath(new URL('../.web-export-', here)));
try {
  await cp(new URL('out/', here), staging, { recursive: true });
  await rm(target, { recursive: true, force: true });
  await rename(staging, target);
} finally {
  await rm(staging, { recursive: true, force: true });
}

// The exported site must provide the download even when hosted without Node.
const packageScript = fileURLToPath(new URL('../../../scripts/package.mjs', here));
const packaged = spawnSync(process.execPath, [packageScript], { cwd: here, stdio: 'inherit' });
if (packaged.error) throw packaged.error;
if (packaged.status !== 0) process.exit(packaged.status ?? 1);
