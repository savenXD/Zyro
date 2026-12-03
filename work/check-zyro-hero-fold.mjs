import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from './site-qa/node_modules/playwright-core/index.mjs';

const workspace = fileURLToPath(new URL('../', import.meta.url));
const temp = await mkdtemp(join(tmpdir(), 'zyro-site-qa-'));
execFileSync('unzip', ['-q', join(workspace, 'outputs/zyro-local.zip'), '-d', temp]);
const server = join(temp, 'local-chat-bridge/server.mjs');
await writeFile(server, (await readFile(server, 'utf8')).replaceAll('8765', '18769'));
const child = spawn(process.execPath, [server], { stdio: ['ignore', 'pipe', 'inherit'] });
const exited = once(child, 'exit');
const ready = once(child.stdout, 'data');
const origin = 'http://127.0.0.1:18769';
const headers = { 'X-Local-Chat-Bridge': '1' };

let browser;
try {
  await Promise.race([ready, exited.then(() => { throw new Error('Extracted server did not start.'); })]);
  browser = await chromium.launch({
    executablePath: process.env.ZYRO_CHROMIUM_EXECUTABLE,
    headless: true,
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text() + ' ' + message.location().url);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) console.log('HTTP', response.status(), response.url());
  });
  await page.goto(origin);
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => document.fonts.check('600 48px "DM Sans"')), true);
  assert.equal(await page.getByRole('textbox').count(), 0);
  const hero = page.getByRole('region', { name: 'Turn your ChatGPT into an API.' });
  const heading = hero.getByRole('heading', { level: 1, name: 'Turn your ChatGPT into an API.' });
  await heading.waitFor();
  await hero.getByText('Send prompts from your code and get replies from your signed-in ChatGPT session through a local, OpenAI-compatible endpoint.', { exact: true }).waitFor();
  assert.equal(await heading.evaluate((el) => getComputedStyle(el).animationName), 'zyro-enter');
  await heading.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
  const letters = heading.locator('.hero-word').first().locator('.hero-letter');
  await letters.nth(1).hover();
  await page.waitForFunction(() => {
    const [before, hovered, after, rest] = [...document.querySelectorAll('.hero-word:first-child .hero-letter > span')].map(
      (el) => parseFloat(getComputedStyle(el).translate.split(' ')[1]) || 0,
    );
    return hovered < before && hovered < after && before < 0 && after < 0 && rest === 0;
  });
  await page.mouse.move(0, 0);
  await page.waitForFunction(() => ![...document.querySelectorAll('.hero-letter > span')].some(
    (el) => getComputedStyle(el).translate !== 'none',
  ));
  await page.waitForFunction(() => document.querySelector('.hero-artwork')?.naturalWidth === 1650);
  await page.waitForFunction(() => document.querySelector('.hero-rocket')?.naturalWidth > 0);
  assert.equal(await hero.locator('svg.hero-coin').count(), 1);
  assert.ok(await page.locator('.marketing').evaluate((node) => node.getBoundingClientRect().top >= innerHeight));
  assert.equal(await hero.locator('.hero-endpoint code').textContent(), 'https://…/zyro/gpt-6.2-sol');
  await hero.getByRole('img', { name: 'ChatGPT', exact: true }).waitFor();
  assert.equal(await hero.locator('h1').evaluate((el) => getComputedStyle(el).fontFamily.includes('Outfit')), true);
  await page.screenshot({ path: join(workspace, 'work/zyro-new-hero-desktop.png') });
  await hero.getByRole('link', { name: 'Steal API' }).click();
  await page.waitForURL('**/setup/');
  await page.getByRole('heading', { name: 'Get your Zyro API.' }).waitFor();
  assert.equal(await page.locator('.setup-steps > li').count(), 5);
  for (const [name, address] of [['Google Chrome', 'chrome'], ['Microsoft Edge', 'edge'], ['Brave', 'brave']]) {
    const copyAddress = page.getByRole('button', { name: `Copy ${name} extensions address` });
    assert.equal(await copyAddress.locator('svg').count(), 1);
    assert.equal(await copyAddress.locator('span').evaluate((node) => node.getBoundingClientRect().width), 1);
    await copyAddress.click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), `${address}://extensions/`);
  }
  await page.getByRole('button', { name: 'Copy relay command' }).click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'node server.mjs');
  const popup = page.getByRole('group', { name: 'Example Zyro Local extension popup' });
  await popup.getByRole('button', { name: /Copy API URL/ }).click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await popup.locator('code').textContent());
  const setupDownloadEvent = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download Zyro Local' }).click();
  const setupDownload = await setupDownloadEvent;
  const manifest = execFileSync('unzip', ['-p', await setupDownload.path(),
    'local-chat-bridge/Zyro Browser Extension/manifest.json'], { encoding: 'utf8' });
  assert.equal(JSON.parse(manifest).action.default_popup, 'popup.html');
  await page.goto(origin);

  await page.getByRole('heading', { name: 'Frontier models.' }).waitFor();
  await page.getByText('GPT 6.2 Sol', { exact: true }).waitFor();
  await page.getByText('GPT 6 Luna', { exact: true }).waitFor();
  await page.getByRole('heading', { level: 2, name: 'Unlimited API calls.' }).waitFor();
  const cases = page.getByRole('region', { name: 'Use in your next -' });
  const cards = cases.getByRole('listitem');
  const cardCount = 8;
  assert.equal(await cards.count(), cardCount);
  for (const title of ['Hackathon prototype', 'Passion project', 'Workflow automation',
    'Study companion', 'Inbox helper', 'Data explorer', 'Code reviewer', 'Meeting notes']) {
    assert.equal(await cases.getByRole('heading', { name: title }).count(), 1);
  }
  const orbit = cases.locator('.case-track[data-orbit]');
  const gallery = orbit.locator('.case-gallery');
  const captionWords = gallery.locator('.case-caption-word');
  assert.equal(await gallery.locator('.case-caption .sr-only').textContent(),
    'Bring ChatGPT into the tools you build. From quick prototypes to everyday workflows, use the same local API to put your ideas to work.');
  await orbit.waitFor();
  const { start, end } = await orbit.evaluate((track) => {
    const bounds = track.getBoundingClientRect();
    return { start: scrollY + bounds.top - innerHeight * .13, end: scrollY + bounds.bottom - innerHeight * .88 };
  });
  const scrollOrbit = async (progress) => {
    await page.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), start + (end - start) * progress);
    await page.waitForFunction((expected) => {
      const stage = document.querySelector('.case-gallery');
      return Math.abs(Number(stage.style.getPropertyValue('--case-progress')) - expected) < .003;
    }, Math.max(0, Math.min(1, progress)));
  };
  const visibleSurfaces = orbit.locator('.case-surface:not([hidden])');
  const centerCard = async (index) => {
    const rect = await cards.nth(index).boundingBox();
    assert.ok(Math.abs(rect.x + rect.width / 2 - 720) < 2, 'Card is centered for reading.');
    assert.ok(Math.abs(rect.width / rect.height - 1.5) < .01, 'Card has a 3:2 landscape ratio.');
    assert.ok(rect.y >= 0 && rect.y + rect.height <= 1000, 'The whole card is readable.');
    return rect;
  };
  const checkInwardGaps = async (frontCards) => {
    const geometry = await visibleSurfaces.evaluateAll((surfaces) => surfaces.map((surface) => {
      const strips = [...surface.children];
      const bounds = strips.map(strip => strip.getBoundingClientRect());
      const depth = (strip) => new DOMMatrixReadOnly(getComputedStyle(strip).transform).m43;
      return {
        index: [...surface.closest('.case-grid').querySelectorAll(':scope > .case-card')].indexOf(surface.parentElement),
        left: Math.min(...bounds.map(rect => rect.left)),
        right: Math.max(...bounds.map(rect => rect.right)),
        leftDepth: depth(strips[0]),
        centerDepth: depth(strips[Math.floor(strips.length / 2)]),
        rightDepth: depth(strips.at(-1)),
        edgeTurn: Math.abs(new DOMMatrixReadOnly(getComputedStyle(strips[0]).transform).m13),
      };
    }).sort((a, b) => a.left - b.left));
    for (const card of geometry.filter(({ edgeTurn }) => edgeTurn > .04)) {
      assert.ok(card.leftDepth < card.centerDepth && card.rightDepth < card.centerDepth,
        'Both card edges bend toward the orbit center.');
    }
    const front = geometry.filter(({ index }) => frontCards.includes(index));
    for (let index = 1; index < front.length; index++) {
      assert.ok(front[index].left - front[index - 1].right > 12, 'Foreground cards have a visible gap.');
    }
  };

  const steps = await orbit.evaluate((track) => Number(track.style.getPropertyValue('--case-steps')));
  const readingStop = (index) => 1 + index;
  const pose = (index) => cards.nth(index).evaluate((card) => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(card).transform);
    const strips = [...card.querySelectorAll('.case-strip')];
    return { x: matrix.m41, z: matrix.m43, facing: matrix.m33, flat: strips.every(strip =>
      new DOMMatrixReadOnly(getComputedStyle(strip).transform).m13 === 0) };
  });
  const firstSurface = cards.first().locator('.case-surface');
  const entryBounds = [];
  for (const progress of [.008, .018, .026, .032, .036, .04, .045, .054]) {
    await scrollOrbit(progress * 9.25 / steps);
    assert.equal(await visibleSurfaces.count(), 1);
    if (progress <= .032) assert.equal((await pose(0)).flat, true, 'The paper enters as a flat surface.');
    entryBounds.push(await firstSurface.locator('.case-strip').evaluateAll((strips) => {
      const bounds = strips.map(strip => strip.getBoundingClientRect());
      return { left: Math.min(...bounds.map(rect => rect.left)), right: Math.max(...bounds.map(rect => rect.right)) };
    }));
  }
  assert.ok(entryBounds[0].right < 0 && entryBounds.some(({ left, right }) => left < 0 && right > 0),
    `The first card enters from the left edge: ${JSON.stringify(entryBounds)}`);
  const edgeTurn = () => firstSurface.locator('.case-strip').first().evaluate((strip) =>
    Math.abs(new DOMMatrixReadOnly(getComputedStyle(strip).transform).m13));
  await scrollOrbit(.071 * 9.25 / steps);
  assert.ok(await edgeTurn() > .12, 'The entering card curls lightly after crossing the edge.');

  await scrollOrbit(readingStop(0) / steps);
  const firstCenter = await centerCard(0);
  assert.equal(await captionWords.first().evaluate(word => getComputedStyle(word).opacity), '0');
  assert.equal(await gallery.evaluate((node) => getComputedStyle(node).position), 'static');
  await scrollOrbit((readingStop(0) + .27) / steps);
  const firstTurn = await pose(0);
  assert.ok(firstTurn.x > 85 && Math.abs(firstTurn.z) < 1, 'The first card moves sideways before it recedes.');
  assert.equal((await pose(1)).flat, true, 'The next card also enters flat.');
  await scrollOrbit((readingStop(0) + .44) / steps);
  assert.ok(await edgeTurn() > .065, 'The bend is visible on the front half of the orbit.');
  await scrollOrbit((readingStop(0) + 2) / steps);
  assert.ok((await pose(0)).z < -340, 'The orbit carries the card farther into the background.');
  assert.equal((await pose(0)).flat, false);
  assert.ok(await edgeTurn() < .31, 'Even at the deepest bend the card retains a shallow silhouette.');

  for (let index = 0; index < cardCount; index++) {
    const frontImage = cards.nth(index).locator('.case-face-front img').first();
    const backImage = cards.nth(index).locator('.case-face-back img').first();
    assert.equal(await backImage.getAttribute('src'), await frontImage.getAttribute('src'));
    await scrollOrbit((readingStop(index) - .12) / steps);
    assert.ok((await pose(index)).x < -20, 'The card still moves on its approach to center.');
    await scrollOrbit(readingStop(index) / steps);
    await centerCard(index);
    await checkInwardGaps([index - 1, index, index + 1]);
    await scrollOrbit((readingStop(index) + .12) / steps);
    assert.ok((await pose(index)).x > 20, 'The card continues through center without a hold.');
    if (index === cardCount - 1) break;
    for (const transition of [.35, .5, .65]) {
      await scrollOrbit((readingStop(index) + transition) / steps);
      await checkInwardGaps([index, index + 1]);
    }
  }
  await scrollOrbit(.27);
  const firstWordOpacity = () => captionWords.first().evaluate(word => Number(getComputedStyle(word).opacity));
  const partialReveal = await firstWordOpacity();
  assert.ok(partialReveal > .2 && partialReveal < .6);
  assert.equal(await captionWords.last().evaluate(word => getComputedStyle(word).opacity), '0');
  await captionWords.first().evaluate(word => new Promise(resolve => requestAnimationFrame(() => {
    requestAnimationFrame(() => resolve(getComputedStyle(word).filter));
  })));
  assert.equal(await firstWordOpacity(), partialReveal, 'The mist stops changing when scrolling stops.');
  await scrollOrbit(.24);
  assert.ok(await firstWordOpacity() < partialReveal, 'Scrolling back returns the word to the mist.');
  await scrollOrbit(.71);
  assert.ok(await captionWords.evaluateAll(words => words.every(word => {
    const style = getComputedStyle(word);
    return style.opacity === '1' && style.filter === 'blur(0px)';
  })));
  const captionLayer = await gallery.locator('.case-caption').evaluate(caption => {
    const cards = [...caption.parentElement.querySelectorAll('.case-card:has(.case-surface:not([hidden]))')];
    return { caption: Number(getComputedStyle(caption).zIndex), cards: cards.map(card => Number(getComputedStyle(card).zIndex)) };
  });
  assert.ok(captionLayer.cards.some(layer => layer > captionLayer.caption));
  assert.ok(captionLayer.cards.some(layer => layer < captionLayer.caption));
  const captionMotion = () => gallery.locator('.case-caption').evaluate(caption => {
    const style = getComputedStyle(caption);
    return { opacity: Number(style.opacity), y: new DOMMatrixReadOnly(style.transform).m42 };
  });
  const fullCaption = await captionMotion();
  await scrollOrbit(.8);
  const departingCaption = await captionMotion();
  assert.ok(departingCaption.y < fullCaption.y - 20 && departingCaption.opacity > 0 && departingCaption.opacity < 1,
    'The caption rises and fades as the orbit opens out.');
  await scrollOrbit(.86);
  assert.equal((await captionMotion()).opacity, 0);
  assert.ok(await visibleSurfaces.count() > 2, 'The caption disappears while several cards are still present.');

  await scrollOrbit(readingStop(cardCount - 1) / steps);
  await page.waitForFunction(() => [...document.querySelectorAll('.case-art img')].every((img) => img.naturalWidth));
  await page.screenshot({ path: join(workspace, 'work/zyro-cases-desktop.png') });
  const lastCenter = await centerCard(cardCount - 1);
  assert.ok(Math.abs(lastCenter.x - firstCenter.x) < 2);
  const caption = await gallery.locator('.case-caption').boundingBox();
  assert.ok(caption.y + caption.height < lastCenter.y, 'The caption leaves room above the centered card.');
  const rise = firstCenter.y - lastCenter.y;
  assert.ok(rise > 65 && rise < 140, 'The gallery moves upward without drifting too far.');
  const lastCard = cardCount - 1;
  let turnedOnscreen = false;
  for (const progress of [.94, .95, .96, .97, .98, .99]) {
    await scrollOrbit(progress);
    const exit = await cards.last().locator('.case-surface').boundingBox();
    if ((await pose(lastCard)).facing < -.25 && exit.x > 1440 * .7 && exit.x < 1440) {
      const exitCenter = exit.y + exit.height / 2;
      assert.ok(exitCenter > 445 && exitCenter < 565, 'The right-edge exit stays near mid-screen.');
      turnedOnscreen = true;
    }
  }
  assert.ok(turnedOnscreen, 'The departing card rotates to show its back before it leaves the right edge.');
  const exitTop = (await gallery.boundingBox()).y;
  await scrollOrbit(1.04);
  assert.ok((await gallery.boundingBox()).y < exitTop - 20);
  await page.waitForFunction(() => !document.querySelector('.case-surface:not([hidden])'));
  await scrollOrbit(readingStop(1) / steps);
  await centerCard(1);

  await scrollOrbit(.52 / steps);
  await page.mouse.move(720, 500);
  await page.evaluate(() => {
    window.wheelTrace = new Promise(resolve => {
      window.addEventListener('wheel', () => {
        const start = performance.now();
        const initial = scrollY;
        const gallery = document.querySelector('.case-gallery');
        const samples = [];
        const sample = (now) => {
          samples.push({ time: now - start, distance: scrollY - initial, top: gallery.getBoundingClientRect().top });
          if (now - start < 1600) requestAnimationFrame(sample);
          else resolve(samples);
        };
        requestAnimationFrame(sample);
      }, { once: true });
    });
  });
  await page.mouse.wheel(0, 360);
  const wheelTrace = await page.evaluate(() => window.wheelTrace);
  const distanceAt = (time) => wheelTrace.find(sample => sample.time >= time).distance;
  assert.ok(distanceAt(150) > 175, 'Wheel motion starts briskly.');
  assert.ok(distanceAt(1000) - distanceAt(500) > 10, 'Wheel motion continues to coast.');
  assert.ok(distanceAt(1550) - distanceAt(1350) < 2, 'Wheel motion settles on its own.');
  assert.ok((await pose(0)).x > 20, 'Wheel input carries the first card through its center point.');
  assert.ok(wheelTrace.slice(1).every(({ top }, index) => top <= wheelTrace[index].top + .1),
    'The gallery never jumps back down during a downward wheel scroll.');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await cases.locator('.case-track:not([data-orbit])').waitFor();
  assert.equal(await cases.locator('.case-surface').count(), 0);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.case-caption-word')).opacity === '1');
  assert.equal(await cards.count(), cardCount);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await orbit.waitFor();
  assert.equal(await cases.locator('.case-surface').count(), cardCount);

  const free = page.getByRole('region', { name: 'Free forever.' });
  const freeIntro = free.locator('.free-intro');
  await page.locator('#free-forever[data-scroll-reveal] .free-intro').waitFor({ state: 'attached' });
  assert.ok(await free.evaluate(section => section.previousElementSibling.id === 'use-cases' &&
    section.nextElementSibling.id === 'get-zyro'));
  const revealFree = async (progress) => {
    await free.evaluate((section, progress) => {
      const track = section.querySelector('.free-track');
      const top = track.getBoundingClientRect().top + scrollY;
      scrollTo({ top: top - innerHeight + track.offsetHeight * progress, behavior: 'instant' });
    }, progress);
    await page.waitForFunction(progress =>
      Math.abs(Number(document.querySelector('.free-intro').style.getPropertyValue('--free-progress')) - progress) < .004,
    progress);
    return freeIntro.evaluate(intro => Number(getComputedStyle(intro).clipPath.match(/circle\(([\d.]+)px/)?.[1]));
  };
  const title = free.getByRole('heading', { name: 'Free forever.' });
  const art = free.locator('.free-art');
  const waitForTitle = () => title.evaluate(heading =>
    Promise.all(heading.getAnimations().map(animation => animation.finished.catch(() => {}))));
  const earlyCircle = await revealFree(.38);
  await waitForTitle();
  assert.ok(await freeIntro.evaluate((intro, radius) =>
    parseFloat(intro.style.getPropertyValue('--free-center')) >= radius - 1, earlyCircle));
  const hiddenTitle = await title.boundingBox();
  assert.ok(hiddenTitle.x >= 1440, 'Only the circle is visible at first.');
  const almostFullCircle = await revealFree(.57);
  await waitForTitle();
  const enteringTitle = await title.boundingBox();
  assert.ok(enteringTitle.x < 1440 && enteringTitle.x > 720);
  assert.ok((await art.first().boundingBox()).y >= 1000, 'The title gets its own beat before the first picture.');
  const fullCircle = await revealFree(.82);
  assert.ok(earlyCircle > 0 && almostFullCircle > earlyCircle && fullCircle > almostFullCircle);
  assert.ok(await freeIntro.evaluate((intro, radius) => {
    const bounds = intro.getBoundingClientRect();
    return bounds.top <= 2 && bounds.bottom >= innerHeight &&
      radius >= Math.hypot(intro.clientWidth / 2, intro.clientHeight * .58);
  }, fullCircle));
  const movingTitle = await title.boundingBox();
  await waitForTitle();
  const centeredTitle = await title.boundingBox();
  assert.ok(movingTitle.x > centeredTitle.x + 8, 'A fast scroll still shows an intermediate title position.');
  assert.ok(Math.abs(centeredTitle.x + centeredTitle.width / 2 - 720) < 85);
  assert.ok(Math.abs(centeredTitle.y + centeredTitle.height / 2 - 500) < 100);

  await revealFree(1);
  await waitForTitle();
  const settledTitle = await title.boundingBox();
  const firstFrame = await art.first().boundingBox();
  const firstGap = firstFrame.y - settledTitle.y - settledTitle.height;
  assert.ok(firstGap > 0 && firstGap < 370, 'The first image follows the headline without overlapping it.');

  assert.equal(await art.count(), 2);
  const artTrace = async (index, screenTop) => art.nth(index).evaluate((frame, screenTop) => {
    scrollTo({top:scrollY + frame.getBoundingClientRect().top - screenTop,behavior:'instant'});
  }, screenTop);
  for (let index = 0; index < 2; index++) {
    const image = art.nth(index).locator('img');
    await image.evaluate(img => img.decode());
    assert.ok(await image.evaluate(img => img.naturalHeight === img.naturalWidth * 1.5));
    assert.equal(await art.nth(index).locator('.free-corners i').count(), 4);
    await artTrace(index, 770);
    await page.waitForFunction((index) => Number(document.querySelectorAll('.free-pair')[index].style.getPropertyValue('--free-pan')) > 0,
      index);
    const offset = await art.nth(index).evaluate(frame => frame.getBoundingClientRect().y - frame.previousElementSibling.getBoundingClientRect().y);
    const firstPan = await image.evaluate(img => new DOMMatrixReadOnly(getComputedStyle(img).transform).m42);
    await artTrace(index, 360);
    await page.waitForFunction((index) => Number(document.querySelectorAll('.free-pair')[index].style.getPropertyValue('--free-pan')) > .3,
      index);
    assert.ok(await image.evaluate(img => new DOMMatrixReadOnly(getComputedStyle(img).transform).m42) > firstPan);
    assert.ok(await art.nth(index).evaluate((frame, offset) =>
      Math.abs(frame.getBoundingClientRect().y - frame.previousElementSibling.getBoundingClientRect().y - offset) < 1, offset));
  }
  assert.ok(await free.evaluate(section => {
    const last = section.querySelector('.free-pair:last-child .free-art').getBoundingClientRect();
    const gap = section.nextElementSibling.getBoundingClientRect().top - last.bottom;
    return gap > innerHeight * .15 && gap < innerHeight * .3;
  }), 'Get Zyro follows the last picture after a short gap.');
  await revealFree(.27);
  assert.ok(await freeIntro.evaluate(intro => Number(intro.style.getPropertyValue('--free-opening')) < .5));

  await page.getByRole('heading', { name: 'Get Zyro.' }).waitFor();
  const ribbons = page.locator('main > #get-zyro:last-child > .get-ribbons:has(+ .get-bottom)');
  assert.equal(await ribbons.count(), 1);
  assert.equal(await ribbons.locator('.get-track').count(), 2);
  assert.equal(await ribbons.locator('.get-cutout').count(), 3);
  await page.screenshot({ path: join(workspace, 'work/zyro-desktop.png'), fullPage: true });

  const navigation = page.getByRole('navigation', { name: 'Main navigation' });
  assert.equal(await navigation.getByRole('link', { name: 'Steal API' }).count(), 1);
  await navigation.getByRole('link', { name: 'Docs', exact: true }).click();
  await page.waitForURL('**/docs/');
  await page.getByRole('heading', { name: 'Connect a project.', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Copy Groq base URL' }).click();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'http://127.0.0.1:8765');

  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Download', exact: true }).click();
  const download = await downloadEvent;
  assert.equal(download.suggestedFilename(), 'zyro-local.zip');
  execFileSync('unzip', ['-tq', await download.path()]);

  const next = fetch(origin + '/worker/next', { headers: { ...headers, 'X-Zyro-Worker-Tab-Status': 'ready' } }).then((res) => res.json());
  await navigation.getByRole('link', { name: 'Playground', exact: true }).click();
  await page.waitForURL('**/playground/');
  await page.getByText('ChatGPT tab connected', { exact: true }).waitFor();
  await page.getByRole('textbox', { name: 'Prompt' }).fill('Is the playground connected?');
  await page.getByRole('button', { name: 'Send' }).click();
  const job = await next;
  assert.equal(job.prompt, 'Is the playground connected?');
  await page.getByText('Waiting for ChatGPT…', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('Recovering your reply…', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('zyro-playground-request')), job.id);
  await new Promise((resolve) => setTimeout(resolve, 250));
  await fetch(origin + '/worker/result', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: job.id, text: 'Verified test reply.' }),
  });
  await page.getByText('Verified test reply.', { exact: true }).waitFor();
  const elapsed = await page.locator('#elapsed').textContent();
  assert.match(elapsed, /^\d+\.\d s$/);
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(await page.locator('#elapsed').textContent(), elapsed);

  for (const width of [390, 320]) {
    const mobile = await context.newPage({ viewport: { width, height: 844 } });
    await mobile.setViewportSize({ width, height: 844 });
    await mobile.emulateMedia({ reducedMotion: 'reduce' });
    await mobile.goto(origin);
    await mobile.evaluate(() => document.fonts.ready);
    await mobile.locator('.hero-endpoint').waitFor();
    assert.equal(await mobile.locator('.get-track-1').evaluate((el) => getComputedStyle(el).animationName), 'none');
    assert.ok(await mobile.locator('.hero-endpoint').evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight));
    assert.equal(await mobile.locator('#hero-title').evaluate((el) => el.scrollWidth <= el.clientWidth), true);
    assert.equal(await mobile.locator('#hero-title').evaluate((el) => getComputedStyle(el).animationName), 'none');
    await mobile.waitForFunction(() => document.querySelector('.hero-artwork')?.naturalWidth === 1650);
    assert.ok(await mobile.locator('.hero-art').evaluate((el) => el.getBoundingClientRect().top < innerHeight));
    const endpoint = await mobile.locator('.hero-endpoint').boundingBox();
    for (const sticker of await mobile.locator('.hero-sticker').all()) {
      assert.ok((await sticker.boundingBox()).y > endpoint.y + endpoint.height);
    }
    assert.ok(await mobile.locator('.hero-endpoint code').evaluate((el) =>
      el.scrollWidth <= el.clientWidth && el.offsetHeight < 2 * parseFloat(getComputedStyle(el).lineHeight)));

    const mobileCards = await mobile.locator('.case-card').evaluateAll((items) =>
      items.map((item) => item.getBoundingClientRect().toJSON()));
    assert.equal(mobileCards.length, cardCount);
    assert.ok(mobileCards.every(card => Math.abs(card.width / card.height - 1.5) < .01));
    assert.equal(await mobile.locator('.case-track[data-orbit]').count(), 0);
    assert.ok(mobileCards.every((card, index) =>
      index === 0 || card.top >= mobileCards[index - 1].bottom && card.left === mobileCards[0].left));

    if (width === 390) await mobile.screenshot({ path: join(workspace, 'work/zyro-new-hero-mobile.png') });

    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (width === 390) {
      const mobileCases = mobile.getByRole('region', { name: 'Use in your next -' });
      await mobileCases.scrollIntoViewIfNeeded();
      await mobile.waitForFunction(() => [...document.querySelectorAll('.case-art img')].every((img) => img.naturalWidth));
      await mobileCases.screenshot({ path: join(workspace, 'work/zyro-cases-mobile.png') });
      await mobile.screenshot({ path: join(workspace, 'work/zyro-mobile.png'), fullPage: true });
    }
    const mobileFree = mobile.getByRole('region', { name: 'Free forever.' });
    await mobileFree.scrollIntoViewIfNeeded();
    const mobileFreeArt = mobileFree.locator('.free-art');
    assert.equal(await mobileFreeArt.count(), 2);
    for (const frame of await mobileFreeArt.all()) {
      await frame.locator('img').evaluate(img => img.decode());
      const noteIsBelow = await frame.evaluate(node => node.previousElementSibling.getBoundingClientRect().top >= node.getBoundingClientRect().bottom);
      assert.ok(noteIsBelow);
    }
    assert.equal(await mobileFree.locator('.free-intro').evaluate(intro => getComputedStyle(intro).clipPath), 'none');
    await mobile.goto(origin + '/setup/');
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await mobile.close();
  }
  assert.deepEqual(errors, []);
  console.log('Passed: extracted package, illustrated hero, use-case layout, navigation, copy, downloads, mock playground round trip, and 320/390px layouts.');
} finally {
  await browser?.close();
  if (child.exitCode === null && child.signalCode === null) child.kill();
  await exited;
  await rm(temp, { recursive: true, force: true });
}
