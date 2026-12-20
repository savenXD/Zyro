import assert from 'node:assert/strict';
import { chromium } from './site-qa/node_modules/playwright-core/index.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const temp = await mkdtemp(join(tmpdir(), 'Zyro desktop test '));
const control = 'http://127.0.0.1:18766';
const relay = 'http://127.0.0.1:18765';
const desktopHeaders = { 'X-Zyro-Desktop': '1', Origin: control };
const relayHeaders = { 'X-Local-Chat-Bridge': '1' };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let child;
let browser;
try {
  const zip = resolve('outputs/zyro-local-linux.zip');
  execFileSync('unzip', ['-q', zip, '-d', temp]);
  const runtime = join(temp, 'Zyro Local', 'Zyro Runtime');
  const panel = join(runtime, 'desktop.mjs');
  for (const file of [panel, join(runtime, 'server.mjs'), join(runtime, 'desktop/app.js')]) {
    await writeFile(file, (await readFile(file, 'utf8')).replaceAll('8765', '18765').replaceAll('8766', '18766'));
  }
  const fakeBrowser = join(temp, 'google-chrome-stable');
  await writeFile(fakeBrowser, '#!/bin/sh\nprintf "%s\\n" "$@" >> "$ZYRO_BROWSER_TRACE"\n', { mode: 0o755 });
  child = spawn(process.execPath, [panel, '--manager', '--no-start'], {
    env: { ...process.env, PATH: temp + ':' + process.env.PATH, ZYRO_BROWSER_TRACE: join(temp,'browser.log'), XDG_DATA_HOME: join(temp, 'apps') },
    stdio: 'inherit',
  });
  async function status() {
    return (await fetch(control + '/status', { headers: desktopHeaders })).json();
  }
  for (let i = 0; i < 40; i++) {
    try { if ((await status()).product === 'zyro-local-desktop') break; } catch {}
    await sleep(100);
  }
  assert.equal((await status()).state, 'stopped');
  assert.equal((await fetch(control + '/start', {method:'POST',headers:{...desktopHeaders,Origin:'https://outside.example'}})).status,403);
  browser = await chromium.launch({executablePath:process.env.ZYRO_CHROMIUM_EXECUTABLE || '/usr/bin/google-chrome',headless:true});
  const page = await browser.newPage({viewport:{width:800,height:600}});
  await page.goto(control);
  await page.getByRole('button',{name:'Start API'}).click();
  await page.getByText('API running',{exact:true}).waitFor();
  assert.equal((await status()).stats.product,'zyro-local-relay');
  assert.equal((await fetch(relay+'/v1/models')).status,200);
  const double = spawn(process.execPath, [join(temp,'Zyro Local','Zyro Runtime','server.mjs')], {stdio:['ignore','pipe','inherit']});
  const doubleExited = once(double, 'exit');
  const output=await once(double.stdout,'data');
  assert.match(output[0].toString(), /already running/);
  const doubleExit = await doubleExited;
  assert.equal(doubleExit[0],0);
  const worker = fetch(relay+'/worker/next', {headers:relayHeaders}).then(response=>response.json());
  const pending = fetch(relay+'/v1/chat/completions', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'zyro-local',messages:[{role:'user',content:'Desktop test'}]})});
  const job=await worker;
  assert.equal((await status()).stats.accepted,1);
  assert.equal((await fetch(control+'/stop',{method:'POST',headers:desktopHeaders})).status,409);
  await fetch(relay+'/worker/result',{method:'POST',headers:{...relayHeaders,'Content-Type':'application/json'},body:JSON.stringify({id:job.id,text:'Mock answer'})});
  assert.equal((await pending).status,200);
  assert.equal((await status()).stats.fulfilled,1);
  await page.waitForFunction(()=>document.getElementById('fulfilled').textContent==='1');
  await page.getByRole('button',{name:'Create app shortcut'}).click();
  await page.getByText('Zyro Local was added to your app launcher.',{exact:true}).last().waitFor();
  assert.match(await readFile(join(temp,'apps/applications/zyro-local.desktop'),'utf8'),/Name=Zyro Local/);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => document.fonts.check('600 16px "DM Sans"')), true);
  await page.screenshot({path:'work/zyro-control-panel.png',fullPage:true});
  await page.getByRole('button',{name:'Stop',exact:false}).click();
  await page.getByText('API stopped',{exact:true}).waitFor();
  assert.equal((await status()).state,'stopped');
  assert.equal((await status()).stats.fulfilled,1);
  assert.match(await readFile(join(temp,'browser.log'),'utf8'),/https:\/\/chatgpt.com/);
  console.log('Passed: extracted desktop, port reuse, start/stop, origin protection, browser launch, request counts, activity, shortcut.');
} finally {
  await browser?.close();
  try { await fetch(control+'/stop',{method:'POST',headers:desktopHeaders}); } catch {}
  if(child && child.exitCode===null){child.kill(); await once(child,'exit');}
  await rm(temp,{recursive:true,force:true});
}
