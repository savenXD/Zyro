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
const browserHeaders = { ...relayHeaders, 'X-Zyro-Worker-Browser':'chrome', 'X-Zyro-Worker-Background':'1' };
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
  child = spawn(process.execPath, [panel, '--manager'], {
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
  for(let i=0;i<40 && (await status()).state!=='running';i++) await sleep(100);
  assert.equal((await status()).state, 'running');
  assert.equal((await fetch(control + '/start', {method:'POST',headers:{...desktopHeaders,Origin:'https://outside.example'}})).status,403);
  browser = await chromium.launch({executablePath:process.env.ZYRO_CHROMIUM_EXECUTABLE || '/usr/bin/google-chrome',headless:true});
  const context = await browser.newContext({viewport:{width:780,height:540}});
  await context.grantPermissions(['clipboard-read','clipboard-write'],{origin:control});
  const page = await context.newPage();
  await page.goto(control);
  await page.getByRole('heading',{name:'Welcome to Zyro.'}).waitFor();
  await page.screenshot({path:'work/zyro-welcome.png'});
  await page.getByRole('button',{name:'Set up Zyro'}).click();
  await page.getByRole('button',{name:/Chrome/}).click();
  await page.getByRole('button',{name:/Continue/}).click();
  await page.getByRole('heading',{name:'Connect your browser.'}).waitFor();
  await page.locator('#extension-detected').filter({ hasText: 'Browser not connected' }).waitFor();
  assert.equal(await page.locator('#extension-folder-path').textContent(), join(temp, 'Zyro Local', 'Load this folder in Extensions') + '/');
  assert.ok(await page.locator('#step-extension').getByText('Keep your browser open in the background', { exact: false }).isVisible());
  await page.getByRole('button',{name:'Open Extensions'}).click();
  await page.screenshot({path:'work/zyro-extension-setup.png'});
  const openChat = fetch(relay+'/worker/next',{headers:browserHeaders}).then(response=>response.json());
  await page.getByText('Extension detected',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Finish setup'}).click();
  await page.getByText('API is running',{exact:true}).waitFor();
  await page.locator('#power-orbit[data-tone=waiting]').waitFor();
  assert.equal((await status()).setupComplete,true);
  assert.equal((await status()).background,true);
  const command = await openChat;
  if (command.openChat) assert.equal(command.background,true);
  else {
    const queued = await fetch(relay+'/worker/next',{headers:browserHeaders}).then(response=>response.json());
    assert.deepEqual(queued,{openChat:true,background:true});
  }
  await page.reload();
  await page.getByText('API is running',{exact:true}).waitFor();
  assert.equal(await page.locator('#welcome').isVisible(),false);
  assert.equal((await status()).stats.product,'zyro-local-relay');
  assert.equal((await fetch(relay+'/v1/models')).status,200);
  const double = spawn(process.execPath, [join(temp,'Zyro Local','Zyro Runtime','server.mjs')], {stdio:['ignore','pipe','inherit']});
  const doubleExited = once(double, 'exit');
  const output=await once(double.stdout,'data');
  assert.match(output[0].toString(), /already running/);
  const doubleExit = await doubleExited;
  assert.equal(doubleExit[0],0);
  const worker = fetch(relay+'/worker/next', {headers:{...browserHeaders,'X-Zyro-Worker-Tab-Status':'ready'}}).then(response=>response.json());
  await page.locator('#power-orbit[data-tone=ready]').waitFor();
  const pending = fetch(relay+'/v1/chat/completions', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'zyro-local',messages:[{role:'user',content:'Desktop test'}]})});
  const job=await worker;
  assert.equal(job.background,true);
  assert.equal((await status()).stats.accepted,1);
  assert.equal((await fetch(control+'/stop',{method:'POST',headers:desktopHeaders})).status,409);
  await fetch(relay+'/worker/result',{method:'POST',headers:{...relayHeaders,'Content-Type':'application/json'},body:JSON.stringify({id:job.id,text:'Mock answer'})});
  assert.equal((await pending).status,200);
  assert.equal((await status()).stats.fulfilled,1);
  await page.waitForFunction(()=>document.getElementById('fulfilled').textContent==='1');
  assert.equal((await status()).stats.activity.reduce((sum,bucket)=>sum+bucket.fulfilled,0),1);
  await page.waitForFunction(()=>!document.getElementById('notice').textContent);
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:'work/zyro-dashboard-preview.png'});
  await page.getByRole('button',{name:'Docs',exact:true}).click();
  await page.getByText('http://127.0.0.1:8765/v1',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Home',exact:true}).click();
  await page.getByRole('button',{name:'Copy integration prompt'}).click();
  await page.getByText('Integration prompt copied.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('button',{name:'Create shortcut'}).click();
  await page.getByText('Zyro Local was added to your app launcher.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Pin to taskbar'}).click();
  await page.getByRole('heading',{name:'Pin Zyro Local'}).waitFor();
  await page.getByRole('button',{name:'Done'}).click();
  await page.getByRole('button',{name:'Home',exact:true}).click();
  assert.match(await readFile(join(temp,'apps/applications/zyro-local.desktop'),'utf8'),/Name=Zyro Local/);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => document.fonts.check('600 16px "DM Sans"')), true);
  await page.screenshot({path:'work/zyro-control-panel.png',fullPage:true});
  await page.getByRole('button',{name:'Stop',exact:false}).click();
  await page.getByText('API is stopped',{exact:true}).waitFor();
  assert.equal((await status()).state,'stopped');
  assert.equal((await status()).stats.fulfilled,1);
  await page.locator('#power-orbit[data-tone=offline]').waitFor();
  await page.locator('#connection').filter({hasText:'Browser not connected'}).waitFor();
  assert.match(await readFile(join(temp,'browser.log'),'utf8'),/chrome:\/\/extensions/);
  console.log('Passed: onboarding, remembered setup, background tab command, port reuse, start/stop, docs, prompt copy, activity chart, shortcut and pin guide.');
} finally {
  await browser?.close();
  try { await fetch(control+'/stop',{method:'POST',headers:desktopHeaders}); } catch {}
  if(child && child.exitCode===null){child.kill(); await once(child,'exit');}
  await rm(temp,{recursive:true,force:true});
}
