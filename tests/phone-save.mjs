// Bookmarked. — Save to Photos check (phones)
//
// Headless Chrome on Linux has no Web Share, so navigator.share / canShare are stubbed to record what the
// app hands over. This proves the app renders every slide, offers one "Save all" tap, passes real
// 1080 × 1350 PNG files, and falls back to press-and-hold images when sharing is unavailable or refused.
// It cannot prove what the iPhone share sheet does with the files: that needs a real device.
// Usage: npm run build && node tests/phone-save.mjs
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const HERE = import.meta.dirname, PORT = 4175, APP = `http://localhost:${PORT}/`;
const results = [];
const ok = (name, cond, info = '') => { results.push(cond); console.log(`${cond ? 'PASS' : 'FAIL'} — ${name}${!cond && info !== '' ? ' — ' + JSON.stringify(info) : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const server = spawn(process.execPath, [join(HERE, 'serve.mjs'), join(HERE, '..', 'dist'), String(PORT)], { stdio: 'ignore' });
await wait(700);
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const errors = [];

// share: 'ok' (sheet opens), 'blocked' (NotAllowedError, as inside an embedded view), 'cancel' (AbortError), 'none' (no Web Share)
async function phone(share, opts = PHONE) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(mode => {
    window.__shared = [];
    if (mode === 'none') { try { delete Navigator.prototype.share; delete Navigator.prototype.canShare; } catch {} return; }
    navigator.canShare = d => !!(d && d.files && d.files.length && d.files.every(f => f.type === 'image/png'));
    navigator.share = async d => {
      if (mode === 'blocked') throw new DOMException('blocked', 'NotAllowedError');
      if (mode === 'cancel') throw new DOMException('cancelled', 'AbortError');
      for (const f of d.files) { const b = await createImageBitmap(f); window.__shared.push({ name: f.name, type: f.type, size: f.size, w: b.width, h: b.height }); }
    };
  }, share);
  const pg = await ctx.newPage(); pg.on('pageerror', e => errors.push(e.message)); pg.on('dialog', d => d.dismiss()); pg.setDefaultTimeout(15000);
  await pg.goto(APP); await pg.waitForTimeout(600);
  if (await pg.isVisible('#go-demo')) await pg.click('#go-demo'); else await pg.click('#m-demo');
  await pg.waitForTimeout(500);
  if (await pg.isVisible('#t-preview')) { await pg.click('#t-preview'); await pg.waitForTimeout(400); }
  return { ctx, pg };
}
const deckLen = pg => pg.evaluate(() => document.querySelectorAll('#dots button').length);
const ready = pg => pg.waitForFunction(() => /Tap |Press and hold|Couldn/.test(document.getElementById('save-p').textContent));

// 1. Phone with Web Share: whole carousel in one tap
let { ctx, pg } = await phone('ok');
const n = await deckLen(pg);
ok('phone: preview button reads "Save to Photos"', (await pg.textContent('#dl')).trim() === 'Save to Photos', await pg.textContent('#dl'));
ok('phone: no horizontal overflow in the carousel view', (await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0);
await pg.click('#dl'); await ready(pg);
ok('phone: every slide is rendered in the save panel', (await pg.locator('#save-list img').count()) === n && n >= 6, n);
ok('phone: one "Save all" button is offered', await pg.isVisible('#save-share') && (await pg.textContent('#save-share')) === `Save all ${n} to Photos`, await pg.textContent('#save-share'));
await pg.click('#save-share'); await pg.waitForTimeout(800);
const shared = await pg.evaluate(() => window.__shared);
ok('share sheet receives every slide as a 1080 × 1350 PNG', shared.length === n && shared.every(f => f.type === 'image/png' && f.w === 1080 && f.h === 1350 && f.size > 20000 && /^bookmarked-.*\.png$/.test(f.name)), shared.map(f => [f.name, f.w, f.h]));
ok('files keep slide order', shared.every((f, i) => f.name.includes('-' + String(i + 1).padStart(2, '0') + '-')), shared.map(f => f.name));
await pg.click('#save-close'); await pg.waitForTimeout(200);
ok('closing the panel clears the rendered images', (await pg.locator('#save-list img').count()) === 0);
// single slide from the enlarged view
await pg.evaluate(() => { window.__shared = []; }); await pg.locator('#track .frame').first().click(); await pg.waitForTimeout(400);
ok('enlarged slide button reads "Save to Photos"', (await pg.textContent('#lbdl')).trim() === 'Save to Photos');
await pg.click('#lbdl'); await ready(pg);
ok('enlarged slide saves just that slide', (await pg.locator('#save-list img').count()) === 1 && (await pg.textContent('#save-share')) === 'Save to Photos');
await pg.click('#save-share'); await pg.waitForTimeout(500);
ok('single slide reaches the share sheet', (await pg.evaluate(() => window.__shared.length)) === 1);
await ctx.close();

// 2. Sharing blocked (as inside an embedded viewer): press-and-hold fallback
({ ctx, pg } = await phone('blocked'));
await pg.click('#dl'); await ready(pg); await pg.click('#save-share'); await pg.waitForTimeout(300);
ok('blocked share falls back to press-and-hold images', !(await pg.isVisible('#save-share')) && /Press and hold each slide/.test(await pg.textContent('#save-p')) && (await pg.locator('#save-list img').count()) >= 6, await pg.textContent('#save-p'));
await ctx.close();

// 3. User closes the share sheet: nothing changes
({ ctx, pg } = await phone('cancel'));
await pg.click('#dl'); await ready(pg); await pg.click('#save-share'); await pg.waitForTimeout(300);
ok('cancelling the share sheet keeps the button for another try', await pg.isVisible('#save-share'));
await ctx.close();

// 4. Phone without Web Share: images to press and hold, no download
({ ctx, pg } = await phone('none'));
let downloaded = false; pg.on('download', () => { downloaded = true; });
await pg.click('#dl'); await ready(pg); await pg.waitForTimeout(300);
ok('no Web Share: press-and-hold images, no share button, no download', !(await pg.isVisible('#save-share')) && /Press and hold/.test(await pg.textContent('#save-p')) && (await pg.locator('#save-list img').count()) >= 6 && !downloaded);
const sz = await pg.evaluate(() => { const i = document.querySelector('#save-list img'); return [i.naturalWidth, i.naturalHeight]; });
ok('press-and-hold images are full size', sz[0] === 1080 && sz[1] === 1350, sz);
await ctx.close();

// 5. Computer: unchanged PNG download, even if the browser supports Web Share
({ ctx, pg } = await phone('ok', { viewport: { width: 1360, height: 950 }, acceptDownloads: true }));
ok('computer: button still reads "Download PNG"', (await pg.textContent('#dl')).trim() === 'Download PNG');
const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 20000 }), pg.click('#dl')]);
ok('computer: one click downloads the PNG, no share sheet', /\.png$/.test(dl.suggestedFilename()) && (await pg.evaluate(() => window.__shared.length)) === 0, dl.suggestedFilename());
await ctx.close();

ok('no page errors', errors.length === 0, errors);
await browser.close(); server.kill();
const pass = results.filter(Boolean).length;
console.log(`\n${pass} of ${results.length} passed`);
process.exit(pass === results.length ? 0 : 1);
