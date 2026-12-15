// Bookmarked. — production deploy check
//
// Runs the production build (dist/) in headless Chrome, served with the exact response headers from
// vercel.json, and checks everything the beta deployment depends on. Open Library is never contacted:
// requests are answered from recorded real responses in tests/fixtures/openlibrary/, and cover
// requests and the *.us.archive.org host that live covers redirect to are answered with a placeholder
// image, so the Content-Security-Policy is exercised for every host the app talks to. All test data is fictional.
//
// Usage:  npm run build && npm run test:deploy
// Needs Google Chrome installed (set CHROME_PATH if it isn't found automatically).
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const HERE = import.meta.dirname, FX = join(HERE, 'fixtures'), OLF = join(FX, 'openlibrary');
const PORT = 4174, APP = `http://localhost:${PORT}/`;
const OUT = mkdtempSync(join(tmpdir(), 'bookmarked-check-'));
const read = f => JSON.parse(readFileSync(join(OLF, f), 'utf8'));
const EDS = read('works-OL21745884W-editions.json');
const COVER = readFileSync(join(HERE, '..', 'public', 'icon-512.png'));
const results = [];
const ok = (name, cond, info = '') => { results.push(cond); console.log(`${cond ? 'PASS' : 'FAIL'} — ${name}${!cond && info ? ' — ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const pngSize = f => { const b = readFileSync(f); return b.toString('ascii', 1, 4) === 'PNG' ? [b.readUInt32BE(16), b.readUInt32BE(20)] : null; };

async function olRoute(route, mode) {
  const u = new URL(route.request().url()), H = { 'access-control-allow-origin': '*' };
  if (mode === 'down') return route.fulfill({ status: 503, headers: H, body: 'busy' });
  const json = o => route.fulfill({ status: 200, contentType: 'application/json', headers: H, body: JSON.stringify(o) });
  // Live covers.openlibrary.org answers with a redirect to an *.us.archive.org server; the CSP allows both
  // hosts, and the check in section 3 calls the archive host directly to prove it.
  if (u.hostname === 'covers.openlibrary.org' || u.hostname.endsWith('archive.org')) return route.fulfill({ status: 200, contentType: 'image/png', headers: H, body: COVER });
  const p = u.pathname, q = (u.searchParams.get('q') || '').toLowerCase(), t = (u.searchParams.get('title') || '').toLowerCase();
  if (p === '/search.json') {
    if (q === 'isbn:9780593135204') return json(read('search-isbn-9780593135204.json'));
    if (q.includes('hail mary') || t.includes('hail mary') || q === 'bookmarked') return json(read('search-project-hail-mary.json'));
    return json({ numFound: 0, docs: [] });
  }
  if (p === '/isbn/9780593135204.json' || p === '/books/OL30036715M.json') return json(read('books-OL30036715M.json'));
  if (p === '/works/OL21745884W/editions.json') return json(EDS);
  const m = p.match(/^\/books\/(OL\d+M)\.json$/); if (m) { const e = EDS.entries.find(x => x.key === '/books/' + m[1]); if (e) return json(e); }
  return route.fulfill({ status: 404, contentType: 'application/json', headers: H, body: '{"error":"notfound"}' });
}
const libRecord = pg => pg.evaluate(() => new Promise(res => { const r = indexedDB.open('bookmarked-library'); r.onsuccess = () => { try { const q = r.result.transaction('lib').objectStore('lib').get('personal'); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch { res(null); } }; r.onerror = () => res(null); }));

const server = spawn(process.execPath, [join(HERE, 'serve.mjs'), join(HERE, '..', 'dist'), String(PORT)], { stdio: 'ignore' });
await wait(700);
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
const errors = [], cspViolations = [];
const watch = pg => {
  pg.on('pageerror', e => errors.push(e.message));
  pg.on('console', m => { if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) cspViolations.push(m.text()); });
  pg.on('dialog', d => d.dismiss());
};
async function newPage(mode = 'fixtures', opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1360, height: 950 }, acceptDownloads: true, ...opts });
  await ctx.route(/openlibrary\.org|archive\.org/, r => olRoute(r, mode));
  const pg = await ctx.newPage(); watch(pg); pg.setDefaultTimeout(10000);
  return { ctx, pg };
}

try {
  /* 1. The app loads on its own, with its identity, fonts and assets */
  let { ctx, pg } = await newPage();
  const resp = await pg.goto(APP); await pg.waitForTimeout(900);
  ok('page loads (HTTP 200) with the production security headers', resp.status() === 200 && /connect-src/.test(resp.headers()['content-security-policy'] || ''));
  ok('browser title', (await pg.title()) === 'Bookmarked. — Your reading life, recapped.');
  const meta = await pg.evaluate(() => ({ d: document.querySelector('meta[name=description]')?.content, og: document.querySelector('meta[property="og:image"]')?.content, tw: document.querySelector('meta[name="twitter:card"]')?.content, icon: document.querySelector('link[rel=icon]')?.href }));
  ok('description, social sharing and favicon tags present', meta.d && meta.og && meta.tw === 'summary_large_image' && meta.icon, meta);
  for (const a of ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'og-image.png', 'site.webmanifest', 'fonts.js', 'robots.txt']) {
    const r = await pg.request.get(APP + a); ok(`asset served: /${a}`, r.status() === 200);
  }
  const fonts = await pg.evaluate(async () => { await document.fonts.ready; const fams = [...new Set(window.BM_FONTS.map(f => f.family))]; return fams.map(f => [f, document.fonts.check(`40px "${f}"`)]); });
  ok(`all ${fonts.length} artwork font families load`, fonts.length === 10 && fonts.every(f => f[1]), fonts);
  ok('Beta designation shown discreetly in the header', await pg.isVisible('.mark .beta'));
  ok('local-storage and backup notice shown', /saved only in this browser/.test(await pg.textContent('#sitefoot')) && /don’t sync/.test(await pg.textContent('#sitefoot')));

  /* 2. Starts with an empty personal library; the demo is clearly separate */
  ok('first visit shows the start screen', await pg.isVisible('#go-lib') && await pg.isVisible('#go-demo'));
  ok('personal library starts empty', (await libRecord(pg)) === null || (await libRecord(pg)).works.length === 0);
  await pg.click('#dest-lib'); await pg.waitForTimeout(300);
  ok('My Library opens empty, with the browser-storage note', /saves in this browser/.test(await pg.textContent('#lib-save')));
  await pg.click('#go-demo').catch(() => {});
  await pg.click('#dest-recap'); await pg.waitForTimeout(200);
  if (await pg.isVisible('#go-demo')) await pg.click('#go-demo'); else await pg.click('#m-demo');
  await pg.waitForTimeout(700);
  ok('fictional demo recap available (Alex Morgan)', /Alex Morgan/.test(await pg.textContent('#studio')));
  ok('demo never writes to the personal library', (await libRecord(pg)) === null || (await libRecord(pg)).works.length === 0);
  await ctx.close();

  /* 3. External book search and metadata enrichment, through the production CSP */
  ({ ctx, pg } = await newPage());
  await pg.goto(APP); await pg.waitForTimeout(700); await pg.click('#dest-lib'); await pg.waitForTimeout(200);
  await pg.click('#lib-add'); await pg.waitForTimeout(300);
  await pg.fill('#bf-q', 'project hail mary andy weir'); await pg.press('#bf-q', 'Enter');
  const found = await pg.waitForSelector('#bf-res .bfr', { timeout: 15000 }).then(() => true, () => false);
  ok('book search returns Open Library results', found && /Project Hail Mary/.test(await pg.textContent('#bf-res')));
  await pg.click('#bf-res .bfr >> nth=0'); await pg.waitForSelector('#bf-res .bfr.ed', { timeout: 15000 });
  await pg.click('#bf-res .bfr.ed:has-text("9780593135204")'); await pg.waitForTimeout(2000);
  ok('edition fills page count and ISBN', (await pg.inputValue('#b-pages')) === '496' && (await pg.inputValue('#b-i13')) === '9780593135204');
  const arch = await pg.evaluate(() => fetch('https://ia600505.us.archive.org/fixture/cover.jpg', { credentials: 'omit' }).then(r => r.status, e => 'blocked: ' + e.message));
  ok('CSP allows the archive.org host that live cover images redirect to', arch === 200, arch);
  ok('cover image retrieved and rendered', await pg.isVisible('#bk-card .cv img') && await pg.$eval('#bk-card .cv img', i => i.complete && i.naturalWidth > 0));
  await pg.click('#bk-save'); await pg.waitForTimeout(600);
  await pg.click('#lib-add'); await pg.waitForTimeout(200); await pg.click('#bf-manual');
  await pg.fill('#b-title', 'Project Hail Mary'); await pg.fill('#b-author', 'Andy Weir'); await pg.click('#bk-save'); await pg.waitForTimeout(300);
  const dup = await pg.isVisible('#dup'); if (dup) { const btn = await pg.$('#dup button.pri, #dup [data-a=new], #dup button:has-text("Add")'); if (btn) await btn.click(); await pg.waitForTimeout(300); }
  await pg.click('#lib-enr'); await pg.waitForTimeout(500);
  const canStart = await pg.isEnabled('#enr [data-x=start]').catch(() => false);
  if (canStart) { await pg.click('#enr [data-x=start]'); const t0 = Date.now(); while (Date.now() - t0 < 60000 && !/found|stopped|nothing/i.test(await pg.textContent('#enr-h'))) await wait(500); }
  ok('metadata enrichment runs and finishes', canStart && /found/i.test(await pg.textContent('#enr-h')), await pg.textContent('#enr-h'));
  await pg.click('#enr [data-x=close]').catch(() => {});
  ok('no Content-Security-Policy violations', cspViolations.length === 0, cspViolations.slice(0, 3));
  await ctx.close();

  /* 4. CSV import, persistence, automatic recap, PNG download, JSON backup and restore */
  ({ ctx, pg } = await newPage());
  await pg.goto(APP); await pg.waitForTimeout(700); await pg.click('#dest-lib'); await pg.waitForTimeout(200);
  await pg.click('#lib-imp'); await pg.setInputFiles('#imp-file', join(FX, 'goodreads-representative.csv')); await pg.waitForTimeout(600);
  ok('Goodreads CSV detected', /Detected: Goodreads/.test(await pg.textContent('#imp-body')));
  await pg.selectOption('[data-shelf="owned-unread"]', 'want').catch(() => {}); await pg.waitForTimeout(300);
  await pg.click('#imp [data-x=commit]'); await pg.waitForTimeout(700);
  ok('CSV import completes', /new books/.test(await pg.textContent('#imp-body')));
  await pg.click('#imp [data-x=close]');
  await pg.click('#lib-imp'); await pg.setInputFiles('#imp-file', join(FX, 'storygraph-representative.csv')); await pg.waitForTimeout(600);
  ok('StoryGraph CSV detected', /StoryGraph/.test(await pg.textContent('#imp-body')));
  await pg.click('#imp [data-x=close]').catch(() => {});
  const before = (await libRecord(pg)).works.length;
  await pg.reload(); await pg.waitForTimeout(900);
  ok('library persists after reload (IndexedDB)', (await libRecord(pg)).works.length === before && before >= 9, before);
  // backup
  await pg.click('#dest-lib'); await pg.waitForTimeout(300);
  await pg.click('#lib-backup'); await pg.waitForTimeout(300);
  const [bdl] = await Promise.all([pg.waitForEvent('download'), pg.click('#lbk-go')]);
  const bpath = join(OUT, bdl.suggestedFilename()); await bdl.saveAs(bpath);
  const bk = JSON.parse(readFileSync(bpath, 'utf8'));
  ok('JSON backup downloads with every book', bk.kind === 'library-backup' && bk.works.length === before, bdl.suggestedFilename());
  // automatic recap from the library
  await pg.click('#dest-recap'); await pg.waitForTimeout(300);
  if (await pg.isVisible('#go-lib')) await pg.click('#go-lib'); else await pg.click('#m-lib');
  await pg.waitForTimeout(800);
  await pg.selectOption('#lr-y', '2026').catch(() => {}); await pg.waitForTimeout(700);
  const rc = await pg.evaluate(() => { const x = window.BM_LIBRARY.recap(); return { deck: x.D && x.D.deck, books: x.v && x.v.books }; });
  ok('automatic recap builds a deck from the library', rc.deck && rc.deck.length >= 6 && rc.books > 0, rc);
  const [pdl] = await Promise.all([pg.waitForEvent('download', { timeout: 20000 }), pg.click('#dl')]);
  const ppath = join(OUT, pdl.suggestedFilename()); await pdl.saveAs(ppath);
  const dim = pngSize(ppath);
  ok('slide downloads as a 1080 × 1350 PNG', dim && dim[0] === 1080 && dim[1] === 1350 && statSync(ppath).size > 20000, [pdl.suggestedFilename(), dim]);
  await ctx.close();
  // restore into a fresh browser profile
  ({ ctx, pg } = await newPage());
  await pg.goto(APP); await pg.waitForTimeout(700); await pg.click('#dest-lib'); await pg.waitForTimeout(200);
  await pg.setInputFiles('#lib-file', bpath); await pg.waitForTimeout(400);
  if (await pg.isVisible('#ask-yes')) { await pg.click('#ask-yes'); await pg.waitForTimeout(600); }
  ok('JSON backup restores into an empty browser', ((await libRecord(pg)) || { works: [] }).works.length === before);
  await ctx.close();

  /* 5. Network failures are handled gracefully */
  for (const mode of ['down', 'offline']) {
    ({ ctx, pg } = await newPage(mode));
    await pg.goto(APP); await pg.waitForTimeout(700); await pg.click('#dest-lib'); await pg.waitForTimeout(200);
    if (mode === 'offline') await ctx.setOffline(true);
    await pg.click('#lib-add'); await pg.waitForTimeout(300);
    await pg.fill('#bf-q', 'project hail mary'); await pg.press('#bf-q', 'Enter');
    await pg.waitForTimeout(mode === 'down' ? 12000 : 6000);
    const msg = (await pg.textContent('#bf-msg')) + ' ' + ((await pg.isVisible('#bk-netnote')) ? await pg.textContent('#bk-netnote') : '');
    ok(`Open Library ${mode}: clear message, manual entry still available`, /didn’t respond|offline|can’t|isn’t available/i.test(msg) && await pg.isVisible('#bf-manual'), msg.trim().slice(0, 160));
    await ctx.close();
  }

  /* 6. Mobile */
  ({ ctx, pg } = await newPage('fixtures', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }));
  await pg.goto(APP); await pg.waitForTimeout(800);
  const over = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok('phone (390 px): no horizontal overflow on the start screen', over <= 0, over);
  await pg.click('#dest-lib'); await pg.waitForTimeout(300);
  ok('phone (390 px): no horizontal overflow in My Library', (await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 0);
  await ctx.close();

  ok('no page errors', errors.length === 0, errors.slice(0, 3));
} catch (x) {
  ok('check run completed', false, x.message.split('\n')[0]);
} finally {
  await browser.close(); server.kill();
}
const pass = results.filter(Boolean).length;
console.log(`\n${pass} of ${results.length} passed`);
process.exit(pass === results.length ? 0 : 1);
