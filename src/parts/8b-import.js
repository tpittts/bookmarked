
/* =====================================================================
   20. PHASE 4.1 — IMPORT AND ENRICHMENT. Lives inside the My Library block: it reads and writes
       library records only, through the same sanitizers, and never touches recap drafts or artwork.

   Metadata provider: Open Library (openlibrary.org), a free public catalogue with documented JSON APIs.
   Requests carry only a title, author, ISBN or Open Library id; never ratings, dates, notes or files.
   Pacing: one request start every 1.1 s (Open Library's guidance for unidentified clients, which
   browsers are: they can't set a User-Agent), results cached on this device for 14 days, identical
   requests shared, 15 s timeout, two retries for temporary failures, cancellable batches.
   Inside the claude.ai artifact viewer (and anywhere a security policy blocks other sites) every
   connection is refused; the app detects that, says so plainly, and everything else keeps working.
   ===================================================================== */
const OLB = 'https://openlibrary.org', OLC = 'https://covers.openlibrary.org';
const NET = {st:'unknown', probe:null, nextAt:0, inflight:new Map(), mem:new Map()};
document.addEventListener('securitypolicyviolation', ev => { if (/openlibrary\.org/.test(String(ev.blockedURI || ''))) NET.st = 'blocked'; });
class NetErr extends Error { constructor(kind, msg){ super(msg || kind); this.kind = kind; } }
const CACHE_MS = 14 * 864e5;
async function cacheGet(k){
  const m = NET.mem.get(k); if (m && Date.now() - m.t < (m.v == null ? 864e5 : CACHE_MS)) return m;
  if (LS.db) { try { const v = await idbReq(tx('cache').get(k)); if (v && Date.now() - v.t < (v.v == null ? 864e5 : CACHE_MS)) { NET.mem.set(k, v); return v; } } catch {} }
  return null;
}
function cacheSet(k, v){ const rec = {t:Date.now(), v}; NET.mem.set(k, rec); if (LS.db) { try { tx('cache', 'readwrite').put(rec, k); } catch {} } }
async function paced(){ const now = Date.now(), at = Math.max(now, NET.nextAt); NET.nextAt = at + 1100; if (at > now) await sleep(at - now); }
async function olRaw(url, kind, signal){
  let tries = 0;
  for (;;) {
    if (signal && signal.aborted) throw new NetErr('cancelled');
    if (NET.st === 'blocked') throw new NetErr('blocked');
    if (navigator.onLine === false) throw new NetErr('offline');
    await paced();
    if (signal && signal.aborted) throw new NetErr('cancelled');
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 15000), onAb = () => ac.abort();
    if (signal) signal.addEventListener('abort', onAb);
    let r;
    try { r = await fetch(url, {signal:ac.signal, credentials:'omit', referrerPolicy:'no-referrer'}); }
    catch {
      clearTimeout(to); if (signal) signal.removeEventListener('abort', onAb);
      if (signal && signal.aborted) throw new NetErr('cancelled');
      await sleep(40);
      if (NET.st === 'blocked') throw new NetErr('blocked');
      if (navigator.onLine === false) throw new NetErr('offline');
      if (++tries > 2) { NET.st = 'down'; throw new NetErr('down'); }
      await sleep(1500 * tries); continue;
    }
    clearTimeout(to); if (signal) signal.removeEventListener('abort', onAb);
    if (r.status === 404) { NET.st = 'ok'; return null; }
    if (r.status === 429 || r.status >= 500) { if (++tries > 2) { NET.st = 'down'; throw new NetErr('down'); } await sleep(Math.min(20, +r.headers.get('Retry-After') || 3 * tries) * 1000); continue; }
    if (!r.ok) throw new NetErr('down');
    NET.st = 'ok';
    return kind === 'blob' ? r.blob() : r.json();
  }
}
async function olGet(path, signal){
  const url = OLB + path, c = await cacheGet(url); if (c) return c.v;
  if (NET.inflight.has(url)) return NET.inflight.get(url);
  const p = olRaw(url, 'json', signal).then(v => { cacheSet(url, v); return v; }).finally(() => NET.inflight.delete(url));
  NET.inflight.set(url, p); return p;
}
function probe(){
  if (NET.st === 'ok' || NET.st === 'blocked') return Promise.resolve(NET.st);
  if (!NET.probe) NET.probe = olRaw(OLB + '/search.json?q=bookmarked&limit=1&fields=key').then(() => 'ok', x => x.kind || 'down').then(v => { setTimeout(() => { NET.probe = null; }, 60000); return v; });
  return NET.probe;
}
const netMsg = k => k === 'blocked' ? 'Online lookup isn’t available here. This page’s security settings block connections to other websites, including Open Library.'
  : k === 'offline' ? 'You’re offline, so Open Library can’t be reached right now.'
  : k === 'cancelled' ? 'Lookup stopped.'
  : 'Open Library didn’t respond. It may be busy, or this page may not be allowed to contact it.';

/* ---------- reading Open Library records: only fields that are really there ---------- */
const SF = 'key,title,subtitle,author_name,first_publish_year,cover_i,edition_count,number_of_pages_median,subject,editions,editions.key,editions.title,editions.isbn,editions.publisher,editions.publish_year,editions.format,editions.cover_i,editions.language';
const yearOf = s => { const m = String(s || '').match(/\b(1[5-9]\d\d|20\d\d)\b/); return m ? +m[1] : null; };
function bindingOf(s){
  const t = String(s || '').toLowerCase(); if (!t.trim()) return '';
  if (/audio|audible|\bcd\b|mp3|cassette|playaway/.test(t)) return 'audiobook';
  if (/kindle|e-?book|nook|electronic|digital|epub|online|e-?text/.test(t)) return 'ebook';
  if (/hard\s?cover|hardback|library binding|board book|cloth|leather/.test(t)) return 'hardcover';
  if (/paper\s?back|mass market|trade paper|soft\s?cover|pocket|perfect/.test(t)) return 'paperback';
  return 'other';
}
const fmtFromBinding = b => b === 'hardcover' || b === 'paperback' ? 'physical' : b === 'ebook' ? 'ebook' : b === 'audiobook' ? 'audiobook' : '';
const goodIsbn = list => { const a = (Array.isArray(list) ? list : [list]).map(isbnDigits); return {i13:a.find(isbn13ok) || '', i10:a.find(isbn10ok) || ''}; };
function parseEdition(j){
  if (!j || typeof j !== 'object') return null;
  const {i13} = goodIsbn(j.isbn_13 || []), {i10} = goodIsbn(j.isbn_10 || []);
  const pages = int(j.number_of_pages, 1, 20000);
  return {key:str(j.key, 60), title:str(j.title, 200), subtitle:str(j.subtitle, 200), pages, publisher:str((j.publishers || [])[0], 120), year:yearOf(j.publish_date),
    binding:bindingOf(j.physical_format), rawFormat:str(j.physical_format, 40), isbn13:i13 || to13(i10), isbn10:i10, cover:(j.covers || []).find(c => +c > 0) || null,
    lang:str(((j.languages || [])[0] || {}).key, 30).split('/').pop(), workKey:str(((j.works || [])[0] || {}).key, 60), series:(Array.isArray(j.series) ? j.series : []).map(x => str(String(x), 120)).filter(Boolean).slice(0, 4)};
}
function parseDoc(d){
  const ed = d.editions && d.editions.docs && d.editions.docs[0];
  const ie = ed ? goodIsbn(ed.isbn || []) : {i13:'', i10:''};
  return {key:str(d.key, 60), title:str(d.title, 200), subtitle:str(d.subtitle, 200), authors:(d.author_name || []).map(a => str(a, 120)).filter(Boolean).slice(0, 8),
    firstYear:int(d.first_publish_year, 0, 9999), cover:+d.cover_i > 0 ? +d.cover_i : null, editions:int(d.edition_count, 0, 1e6) || 0,
    median:int(d.number_of_pages_median, 1, 20000), subjects:(d.subject || []).map(s => str(String(s), 80)).filter(Boolean).slice(0, 40),
    ed:ed ? {key:str(ed.key, 60), title:str(ed.title, 200), isbn13:ie.i13 || to13(ie.i10), isbn10:ie.i10, publisher:str((ed.publisher || [])[0], 120), year:int((ed.publish_year || [])[0], 0, 9999),
      binding:bindingOf((ed.format || [])[0]), cover:+ed.cover_i > 0 ? +ed.cover_i : null, lang:str((ed.language || [])[0], 12)} : null};
}
async function olSearch(params, signal){
  const qs = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const j = await olGet(`/search.json?${qs}&fields=${SF}&limit=10`, signal);
  return (j && Array.isArray(j.docs) ? j.docs : []).map(parseDoc).filter(d => d.key && d.title);
}
/* an exact ISBN: the catalogue's matching edition, with the work's authors and subjects */
async function olByIsbn(isbn, signal){
  const docs = await olSearch({q:'isbn:' + isbn}, signal), doc = docs[0] || null;
  const path = doc && doc.ed && doc.ed.key ? doc.ed.key + '.json' : `/isbn/${isbn}.json`;
  const ed = parseEdition(await olGet(path, signal));
  if (!ed) return null;
  const i = isbnDigits(isbn); if (!(ed.isbn13 === (i.length === 13 ? i : to13(i)) || ed.isbn10 === i)) { if (!ed.isbn13 && !ed.isbn10) ed.isbn13 = i.length === 13 ? i : to13(i); }
  return {doc, ed};
}
async function olEditions(workKey, signal){
  const j = await olGet(`${workKey}/editions.json?limit=50`, signal);
  return {total:j && +j.size || 0, list:(j && Array.isArray(j.entries) ? j.entries : []).map(parseEdition).filter(Boolean)};
}
function rankEditions(list, want = {}){
  const score = z => (want.isbn13 && z.isbn13 === want.isbn13 ? 100 : 0) + (z.lang === 'eng' ? 10 : !z.lang ? 3 : 0) + (z.pages ? 6 : 0) + (z.isbn13 || z.isbn10 ? 4 : 0) + (z.cover ? 3 : 0) + (want.binding && fmtFromBinding(z.binding) === fmtFromBinding(want.binding) ? 5 : 0);
  return list.slice().sort((a, b) => score(b) - score(a) || (b.year || 0) - (a.year || 0));
}

/* ---------- genre suggestions: from subject headings, only when they agree ---------- */
const GENRE_RULES = [
  ['Science fiction', /science[ -]?fiction|sci-?fi|\bspace opera|dystopia|cyberpunk/], ['Fantasy', /fantasy|magic|dragons|wizards/], ['Mystery', /myster|detective|whodunit|crime fiction|private investigators/],
  ['Thriller', /thriller|suspense/], ['Romance', /romance|love stories/], ['Horror', /horror|ghost stories|haunted/], ['Historical fiction', /historical fiction|fiction, historical|history.*fiction/],
  ['Young adult', /young adult|teen|juvenile fiction/], ['Memoir', /memoir|autobiograph|biography/], ['Poetry', /poetry|poems/], ['Graphic novel', /graphic novel|comic/],
  ['Literary fiction', /literary fiction|fiction, literary|fiction \/ literary/], ['Essays', /essays/], ['Humor', /humou?r/], ['True crime', /true crime/], ['Self-help', /self-help|self help/],
  ['History', /^history|\bhistory, /], ['Travel writing', /travel/], ['Philosophy', /philosophy/], ['Classics', /classics|classic literature/]
];
const NOISE = /^(fiction|general|accessible book|protected daisy|in library|large type books|nyt:|new york times|open library|lending library|overdrive|reading level|bestseller)/;
function suggestGenre(subjects){
  const tally = new Map(), terms = new Map();
  (subjects || []).slice(0, 30).forEach(s0 => {
    const s = s0.toLowerCase(); if (NOISE.test(s)) return;
    const w = /^fiction \/ /.test(s) || /^fiction, /.test(s) ? 2 : 1;
    GENRE_RULES.forEach(([g, re]) => { if (re.test(s)) { tally.set(g, (tally.get(g) || 0) + w); if (!terms.has(g)) terms.set(g, []); if (terms.get(g).length < 4) terms.get(g).push(s0); } });
  });
  const top = [...tally.entries()].sort((a, b) => b[1] - a[1]);
  if (!top.length || top[0][1] < 2 || (top[1] && top[1][1] >= top[0][1])) return null;
  return {value:top[0][0], terms:terms.get(top[0][0]), also:top.slice(1).filter(x => x[1] >= 2).map(x => x[0]).slice(0, 2)};
}

/* ---------- covers: fetched as images, resized like uploads, kept on this device ---------- */
const OLCOV = new Map();
async function fetchCover(olId, signal){
  if (!olId) return null;
  if (OLCOV.has(olId)) return OLCOV.get(olId);
  const blob = await olRaw(`${OLC}/b/id/${olId}-L.jpg?default=false`, 'blob', signal);
  if (!blob || blob.size < 1200) return null;
  try { const data = await processCover(new File([blob], 'cover.jpg', {type:blob.type && /^image\//.test(blob.type) ? blob.type : 'image/jpeg'})); OLCOV.set(olId, data); return data; }
  catch { return null; }
}
const coverThumb = (id, w) => id ? `<img src="${OLC}/b/id/${encodeURIComponent(id)}-S.jpg" alt="" loading="lazy" data-fb="${e(hash(w.title) % PALS.length)}">` : '';
/* a thumbnail that fails to load is replaced by the typographic fallback colour: never a broken image */
document.addEventListener('error', ev => { const t = ev.target; if (t && t.tagName === 'IMG' && t.dataset && t.dataset.fb != null) { const [bg] = PALS[+t.dataset.fb] || PALS[0]; const s = document.createElement('span'); s.className = 'th-fb'; s.style.background = bg; t.replaceWith(s); } }, true);

/* =====================================================================
   21. SEARCH-FIRST ADD BOOK — search, pick the book, pick the edition (or say you don't know),
       then only status, format, date and rating. "Add manually" is always one tap away.
   ===================================================================== */
const FIND = {step:'form', tok:0, res:[], work:null, eds:null, all:false, fromIsbn:false, genreOk:''};
const isIsbnQ = q => { const d = isbnDigits(q); return (d.length === 13 && isbn13ok(d)) || (d.length === 10 && isbn10ok(d)) ? d : ''; };
function findStep(step){
  FIND.step = step;
  const s = step === 'search' || step === 'editions';
  $('bk-find').hidden = !s; $('bk-fs').hidden = s; $('bk-save').hidden = s; $('bk-another').hidden = s || ED.mode !== 'new';
  $('bk-card').hidden = !(step === 'form' && ED.mode === 'new' && ED.meta);
}
function findSetup(mode){
  FIND.genreOk = ''; FIND.tok++;
  $('bf-res').innerHTML = ''; $('bf-msg').textContent = ''; $('bk-card').innerHTML = ''; $('bk-netnote').hidden = true;
  if (mode !== 'new') { findStep('form'); return; }
  $('bf-q').value = '';
  if (NET.st === 'blocked') { findStep('form'); $('bk-netnote').hidden = false; return; }
  findStep('search');
  probe().then(st => { if (st === 'blocked' && FIND.step === 'search' && !$('bf-q').value.trim()) { findStep('form'); $('bk-netnote').hidden = false; } });
}
const resLine = (parts) => parts.filter(Boolean).map(e).join(' · ');
async function doFind(){
  const q = $('bf-q').value.trim(); if (!q) { $('bf-q').focus(); return; }
  const tok = ++FIND.tok; $('bf-msg').textContent = 'Searching Open Library…'; $('bf-res').innerHTML = '';
  try {
    const isbn = isIsbnQ(q);
    if (isbn) {
      const hit = await olByIsbn(isbn); if (tok !== FIND.tok) return;
      if (!hit) { $('bf-msg').textContent = 'Open Library has no edition with that ISBN. Check the digits, or add the book manually.'; return; }
      FIND.fromIsbn = true; FIND.work = hit.doc || {key:hit.ed.workKey, title:hit.ed.title, authors:[], subjects:[], cover:null, median:null, editions:1, firstYear:null};
      $('bf-msg').textContent = ''; return pickBook(FIND.work, hit.ed, 'isbn');
    }
    FIND.fromIsbn = false;
    const res = await olSearch({q}); if (tok !== FIND.tok) return;
    FIND.res = res;
    $('bf-msg').textContent = res.length ? `${res.length} ${pl(res.length, 'match', 'matches')} on Open Library. Choose yours.` : 'No matches on Open Library. Check the spelling, try the ISBN, or add the book manually.';
    $('bf-res').innerHTML = res.map((d, i) => `<button type="button" class="bfr" data-i="${i}"><span class="bth">${coverThumb(d.cover, d)}</span><span><b>${e(d.title)}</b>${d.subtitle ? `<small>${e(d.subtitle)}</small>` : ''}<span>${e(d.authors.join(', ') || 'Author unknown')}</span>
      <small>${resLine([d.firstYear && 'First published ' + d.firstYear, d.editions > 1 && `${n(d.editions)} editions`, d.median && `typically about ${n(d.median)} pages`])}</small>
      ${d.ed ? `<small>${resLine([BINDINGS[d.ed.binding], d.ed.publisher, d.ed.year, d.ed.isbn13 && 'ISBN ' + d.ed.isbn13])}</small>` : ''}</span></button>`).join('');
  } catch (x) {
    if (tok !== FIND.tok) return;
    $('bf-msg').textContent = netMsg(x.kind) + ' You can add the book manually.';
    if (x.kind === 'blocked') { $('bk-netnote').hidden = false; }
  }
}
async function showEditions(d){
  FIND.work = d; FIND.all = false; const tok = ++FIND.tok;
  findStep('editions');
  $('bf-msg').textContent = 'Loading editions…'; $('bf-res').innerHTML = '';
  try {
    const {total, list} = await olEditions(d.key); if (tok !== FIND.tok) return;
    FIND.eds = rankEditions(list, {isbn13:d.ed && d.ed.isbn13, binding:d.ed && d.ed.binding});
    FIND.total = total; drawEditions();
  } catch (x) { if (tok !== FIND.tok) return; FIND.eds = []; drawEditions(netMsg(x.kind)); }
}
function edRow(z, i, w){
  return `<button type="button" class="bfr ed" data-e="${i}"><span class="bth">${coverThumb(z.cover, w)}</span><span><b>${e(BINDINGS[z.binding] || (z.rawFormat ? z.rawFormat : 'Format not listed'))}${z.pages ? ` · ${n(z.pages)} pages` : ' · page count not listed'}</b>
    <small>${resLine([z.publisher, z.year, z.lang && z.lang !== 'eng' ? 'Language: ' + z.lang : ''])}</small><small>${z.isbn13 ? 'ISBN ' + e(z.isbn13) : z.isbn10 ? 'ISBN ' + e(z.isbn10) : 'No ISBN listed'}</small></span></button>`;
}
function drawEditions(err){
  const d = FIND.work, list = FIND.eds || [], shown = FIND.all ? list : list.slice(0, 6);
  $('bf-msg').textContent = err ? err + ' You can still use the book without choosing an edition.' : list.length ? `Which edition did you read? ${list.length > 1 ? 'Page counts differ between editions.' : ''}` : 'Open Library lists no editions for this book.';
  $('bf-res').innerHTML = `<div class="bf-bk"><b>${e(d.title)}</b> <span>${e(d.authors.join(', '))}</span> <button type="button" class="link" data-f="back">Not this book</button></div>`
    + `<button type="button" class="bfr unk-ed" data-e="-1"><span class="bth"><span class="th-fb q">?</span></span><span><b>Edition unknown</b><small>I’m not sure which edition. Keep the page count unknown${d.median ? ` (typical length about ${n(d.median)} pages, shown as an estimate)` : ''}.</small></span></button>`
    + shown.map((z, i) => edRow(z, i, d)).join('')
    + (list.length > shown.length ? `<button type="button" class="link" data-f="all">Show all ${list.length} editions</button>` : '');
}
async function pickBook(d, ed, how){
  const tok = ++FIND.tok, at = Date.now(), sug = suggestGenre(d.subjects);
  ED.meta = {at, how, workKey:d.key || (ed && ed.workKey) || '', edKey:ed ? ed.key : '',
    vals:{pages:ed ? ed.pages : null, pubYear:ed ? ed.year : null, isbn13:ed ? ed.isbn13 : '', isbn10:ed ? ed.isbn10 : ''},
    ed:{binding:ed ? ed.binding : '', publisher:ed ? ed.publisher : '', lang:ed ? ed.lang : '', pagesEst:(!ed || !ed.pages) && d.median ? {value:d.median, basis:`Typical across ${n(d.editions || 0)} editions on Open Library`, src:'openlibrary', at} : null},
    work:{subtitle:d.subtitle || (ed && ed.subtitle) || '', firstYear:d.firstYear, subjects:d.subjects || [], olSeries:ed ? ed.series : [], genreSug:sug ? {value:sug.value, terms:sug.terms, src:'openlibrary', at} : null}};
  const title = d.title || (ed && ed.title) || '';
  setV('b-title', title); setV('b-author', d.authors[0] || ''); setV('b-more-auth', d.authors.slice(1, 4).join(', '));
  setV('b-pages', ed && ed.pages); setV('b-pub', ed && ed.year); setV('b-i13', ed && ed.isbn13); setV('b-i10', ed && ed.isbn10);
  const fm = ed && fmtFromBinding(ed.binding); if (fm) $('b-format').value = fm;
  ED.cover = null; panelVis(); drawCoverPrev();
  findStep('form'); drawCard();
  setTimeout(() => { const c = document.querySelector('input[name=b-status]:checked'); c && c.focus(); }, 30);
  const cid = (ed && ed.cover) || (!ed ? d.cover : null);
  if (cid) {
    try { const data = await fetchCover(cid); if (tok !== FIND.tok || !data || !ED.meta) return;
      ED.cover = {act:'set', data, prov:{src:'openlibrary', how:ed ? 'edition-cover' : 'work-cover', id:String(cid), at, ok:false}}; drawCoverPrev(); drawCard(); }
    catch {}
  }
}
function drawCard(){
  const m = ED.meta; if (!m) { $('bk-card').hidden = true; return; }
  const pages = V('b-pages'), ed = m.ed, isb = V('b-i13') || V('b-i10');
  const prev = ED.cover && ED.cover.act === 'set' ? `<span class="cv"><img src="${e(ED.cover.data)}" alt=""></span>` : coverHTML({id:'new', title:V('b-title') || 'Untitled', authors:[V('b-author')]}, null);
  const edLine = m.edKey ? resLine([BINDINGS[ed.binding], pages && `${n(+pages)} pages`, ed.publisher, V('b-pub')]) : 'Edition unknown' + (ed.pagesEst ? ` · typically about ${n(ed.pagesEst.value)} pages (estimate, not saved as your page count)` : '');
  const g = m.work.genreSug;
  $('bk-card').innerHTML = `<div class="bkc">${prev}<div><b>${e(V('b-title'))}</b><span>${e([V('b-author'), V('b-more-auth')].filter(Boolean).join(', ') || 'Author unknown')}</span>
    <small>${edLine}</small>${isb ? `<small>ISBN ${e(isb)}</small>` : ''}
    ${g && !V('b-genre') ? `<small class="sug">Suggested genre: ${e(g.value)} <button type="button" class="link" data-k="genre">Use it</button></small>` : V('b-genre') ? `<small>Genre: ${e(V('b-genre'))}</small>` : ''}
    <span class="bkc-a">${FIND.work && FIND.work.key && !FIND.fromIsbn ? '<button type="button" class="link" data-k="eds">Change edition</button>' : ''}<button type="button" class="link" data-k="again">Not this book</button></span>
    <small class="src">Details from Open Library. Correct anything under Additional details.</small></div></div>`;
  $('bk-card').hidden = false;
}
/* new records made from a search keep where their details came from */
function applyMeta(W, E){
  const m = ED.meta; if (!m) return;
  const same = !m.vals.isbn13 || (E.isbn13 || to13(E.isbn10)) === m.vals.isbn13;
  if (same) {
    if (!E.binding) E.binding = m.ed.binding; if (!E.publisher) E.publisher = m.ed.publisher; if (!E.lang) E.lang = m.ed.lang;
    if (m.edKey) E.ids.openlibrary = m.edKey;
    if (!E.pages && m.ed.pagesEst) E.pagesEst = m.ed.pagesEst;
    const pv = {src:'openlibrary', how:m.how, id:m.edKey || m.workKey, at:m.at, ok:false};
    if (E.binding && m.ed.binding) E.prov.binding = pv; if (E.publisher && m.ed.publisher) E.prov.publisher = pv;
    E.lookup = {res:'found', at:m.at, src:'openlibrary', note:m.how};
  }
  if (m.workKey) W.ids.openlibrary = m.workKey;
  W.meta = cleanMeta({...W.meta, ...m.work});
  if (m.work.genreSug && W.genre !== m.work.genreSug.value) W.genreSug = cleanSug(m.work.genreSug);
}
function metaProv(key, val){
  const m = ED.meta; if (!m || val == null || val === '') return null;
  const mv = key === 'isbn' ? (m.vals.isbn13 || m.vals.isbn10) : m.vals[key];
  return mv != null && mv !== '' && String(mv) === String(val) ? {src:'openlibrary', how:m.how, id:m.edKey || m.workKey, at:m.at, ok:false} : null;
}
const PFIELDS = {pages:z => z.pages, audioMin:z => z.audioMin, pubYear:z => z.pubYear, isbn:z => z.isbn13 || z.isbn10};
function stampEdition(E, before){
  E.prov = E.prov || {};
  for (const k of Object.keys(PFIELDS)) {
    const v = PFIELDS[k](E), b = before ? PFIELDS[k](before) : undefined;
    if (before && v === b) { if (ED.confirm && ED.confirm.has(k) && E.prov[k]) E.prov[k].ok = true; continue; }
    if (v == null || v === '') { delete E.prov[k]; continue; }
    const est = k === 'pages' && before && before.pagesEst && v === before.pagesEst.value;
    E.prov[k] = metaProv(k, v) || (est ? {src:'estimate', how:'accepted', id:'', at:Date.now(), ok:true} : {src:'user', how:'entered', id:'', at:Date.now(), ok:true});
  }
  if (E.pages) E.pagesEst = null;
}
function stampWork(W, before){
  W.prov = W.prov || {};
  if (before && before.genre === W.genre) return;
  if (!W.genre) { delete W.prov.genre; return; }
  W.prov.genre = FIND.genreOk && FIND.genreOk === W.genre ? {src:'openlibrary', how:'suggestion-accepted', id:W.ids.openlibrary || '', at:Date.now(), ok:true} : {src:'user', how:'entered', id:'', at:Date.now(), ok:true};
  if (W.genreSug && W.genreSug.value === W.genre) W.genreSug = null;
}
function userProv(R, r){
  const p = {...(R && R.prov || {})}, now = Date.now();
  ['status', 'format', 'rating', 'finished', 'abandoned'].forEach(k => { if (!R || JSON.stringify(R[k]) !== JSON.stringify(r[k])) p[k] = {src:'user', how:'entered', id:'', at:now, ok:true}; });
  return p;
}
/* quiet notes under the fields an edit panel shows: where a value came from, and any estimate */
const PSRC = {goodreads:'your Goodreads import', storygraph:'your StoryGraph import', csv:'your CSV import', estimate:'the typical length you chose'};
function provText(p){
  if (!p) return '';
  if (p.src === 'openlibrary') return `From Open Library${p.how === 'isbn' ? ', matched by ISBN' : p.how === 'edition-pick' ? ', the edition you chose' : ''}${p.ok ? ' · checked by you' : ''}.`;
  if (PSRC[p.src]) return `From ${PSRC[p.src]}${p.ok ? ' · checked by you' : ''}.`;
  return '';
}
function provNotes(w, ed){
  ED.confirm = new Set();
  const pp = ed && ed.prov && ed.prov.pages, t = provText(pp);
  $('h-pages').innerHTML = ed && !ed.pages && ed.pagesEst ? `Typical length about ${n(ed.pagesEst.value)} pages (${e(ed.pagesEst.basis)}). It isn’t confirmed for your edition, so it isn’t used as your page count. <button type="button" class="link" data-k="useest">Use ${n(ed.pagesEst.value)}</button>`
    : t ? `${e(t)}${pp && !pp.ok ? ' <button type="button" class="link" data-k="okpages">Looks right</button>' : ''}` : '';
  $('h-pages').hidden = !$('h-pages').innerHTML;
  const cp = ed && ed.prov && ed.prov.cover; $('h-cover').textContent = cp && cp.src === 'openlibrary' ? 'Cover from Open Library. Replace or remove it any time.' : ''; $('h-cover').hidden = !$('h-cover').textContent;
  const g = w && w.genreSug && !w.genre ? w.genreSug : null;
  $('h-genre').innerHTML = g ? `Suggested from Open Library subjects: <b>${e(g.value)}</b> <button type="button" class="link" data-k="usegenre">Use it</button>` : w && w.prov && w.prov.genre && w.prov.genre.how === 'suggestion-accepted' ? 'Suggested by Open Library subjects, accepted by you.' : '';
  $('h-genre').hidden = !$('h-genre').innerHTML;
  $('bk-look').hidden = !(w && ed && ED.mode === 'edit');
}
$('bf-go').addEventListener('click', doFind);
$('bf-q').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); doFind(); } });
$('bf-manual').addEventListener('click', () => { FIND.tok++; ED.meta = null; findStep('form'); if (!V('b-title') && $('bf-q').value.trim() && !isIsbnQ($('bf-q').value)) setV('b-title', $('bf-q').value.trim()); else if (isIsbnQ($('bf-q').value)) { const d = isIsbnQ($('bf-q').value); setV(d.length === 13 ? 'b-i13' : 'b-i10', d); } drawCoverPrev(); setTimeout(() => $('b-title').focus(), 30); });
$('bf-res').addEventListener('click', ev => {
  const f = ev.target.closest('[data-f]'); if (f) { if (f.dataset.f === 'back') { findStep('search'); doFind(); } if (f.dataset.f === 'all') { FIND.all = true; drawEditions(); } return; }
  const b = ev.target.closest('.bfr'); if (!b) return;
  if (b.dataset.i != null) { const d = FIND.res[+b.dataset.i]; if (d) showEditions(d); return; }
  if (b.dataset.e != null) { const i = +b.dataset.e; pickBook(FIND.work, i < 0 ? null : (FIND.all ? FIND.eds : FIND.eds.slice(0, 6))[i] || FIND.eds[i], i < 0 ? 'work-only' : 'edition-pick'); }
});
$('bk-card').addEventListener('click', ev => {
  const b = ev.target.closest('[data-k]'); if (!b) return;
  if (b.dataset.k === 'genre' && ED.meta && ED.meta.work.genreSug) { setV('b-genre', ED.meta.work.genreSug.value); FIND.genreOk = ED.meta.work.genreSug.value; drawCard(); }
  if (b.dataset.k === 'eds' && FIND.work) { ED.meta = null; ED.cover = null; showEditions(FIND.work); }
  if (b.dataset.k === 'again') { ED.meta = null; ED.cover = null; fillPanel(null, null, null); findStep('search'); $('bf-q').focus(); }
});
$('bk-fs').addEventListener('click', ev => {
  const b = ev.target.closest('[data-k]'); if (!b) return;
  const W = ED.wid && workOf(MY, ED.wid), R = ED.rid && MY.readings.find(x => x.id === ED.rid), E = R && edOf(MY, R.editionId);
  if (b.dataset.k === 'useest' && E && E.pagesEst) { setV('b-pages', E.pagesEst.value); $('h-pages').textContent = 'Using the typical length. Saving makes it your page count; change it if your edition differs.'; panelVis(); }
  if (b.dataset.k === 'okpages') { ED.confirm.add('pages'); $('h-pages').textContent = provText({...E.prov.pages, ok:true}); }
  if (b.dataset.k === 'usegenre' && W && W.genreSug) { setV('b-genre', W.genreSug.value); FIND.genreOk = W.genreSug.value; $('h-genre').textContent = 'Suggested genre filled in. Save to keep it.'; }
});
$('bk-look').addEventListener('click', () => { const w = ED.wid, r = ED.rid; $('bk').close(); enrichOne(w, r); });
$('bk-form').addEventListener('input', ev => { if (ED.meta && ['b-title', 'b-author', 'b-pages', 'b-genre'].includes(ev.target.id)) drawCard(); });

/* =====================================================================
   22. FIND MISSING DETAILS — single book, chosen books, a reading year, or everything missing.
       Exact ISBN matches fill empty fields automatically; anything uncertain waits in a short
       review list. Nothing the reader entered or confirmed is replaced.
   ===================================================================== */
const ENR = {run:null, res:null, opts:{pages:true, covers:true, ids:true, genre:true, retry:false}, scope:'missing', year:'', sel:null};
const enrTarget = (L, w, ed) => {
  const rs = L.readings.filter(r => r.editionId === ed.id);
  const print = rs.some(r => PRINT(r.format) && r.format !== 'audiobook') && ed.format !== 'audiobook';
  const need = [];
  if (print && !ed.pages && !(ed.prov.pages && ed.prov.pages.src === 'user')) need.push('pages');
  if (!ed.coverId) need.push('covers');
  if (!ed.isbn13 && !ed.isbn10) need.push('ids');
  if (!w.genre && !w.genreSug) need.push('genre');
  return need;
};
function enrCandidates(){
  const L = MY, out = [], seen = new Set(), last = (MY.imports || []).filter(x => !x.undone).slice(-1)[0];
  const lastSet = last ? new Set(last.added.editions.concat(last.changed.filter(c => c.t === 'edition').map(c => c.id))) : null;
  for (const r of L.readings) {
    if (seen.has(r.editionId)) continue;
    const ed = edOf(L, r.editionId), w = workOf(L, r.workId); if (!ed || !w) continue;
    if (ENR.scope === 'year' && !(L.readings.some(x => x.editionId === ed.id && x.finished && String(x.finished.y) === ENR.year))) continue;
    if (ENR.scope === 'import' && !(lastSet && lastSet.has(ed.id))) continue;
    const need = enrTarget(L, w, ed).filter(k => ENR.opts[k]);
    if (!need.length) continue;
    if (!ENR.opts.retry && ed.lookup && ['notfound', 'nomatch'].includes(ed.lookup.res) && Date.now() - ed.lookup.at < 30 * 864e5) continue;
    seen.add(ed.id); out.push({w, ed, need});
  }
  return out;
}
const MAXRUN = 150;
function openEnrich(){
  if (ENR.run) { drawEnrRun(); $('enr').showModal(); return; }
  if (ENR.res) { drawEnrRes(); $('enr').showModal(); return; }
  drawEnrSetup(); $('enr').showModal();
  probe().then(() => { if ($('enr').open && !ENR.run && !ENR.res) drawEnrSetup(); });
}
function standaloneHint(){
  return `<div class="banner warn"><b>Online lookup isn’t available here.</b>This page’s security settings block connections to other websites, so Open Library can’t be reached. Your library, imports and recaps all work normally, and nothing is filled in by guesswork.
    <span class="sa-row">To look books up, open Bookmarked. in your own browser: <button type="button" class="link" data-x="standalone">download the standalone app</button>, open the file, and move your library across with <i>Back up library</i> here and <i>Restore backup</i> there. Covers it finds are saved into your backups, so they come back with you.</span></div>`;
}
function drawEnrSetup(){
  const years = [...new Set(MY.readings.map(r => r.finished && r.finished.y).filter(Boolean))].sort((a, b) => b - a);
  if (!ENR.year && years.length) ENR.year = String(years[0]);
  const cands = enrCandidates(), k = cands.length, hasImp = (MY.imports || []).some(x => !x.undone);
  const mins = Math.max(1, Math.round(Math.min(k, MAXRUN) * 2.6 / 60));
  if (!ENR.sel || ENR.selScope !== ENR.scope + ENR.year) { ENR.sel = new Set(cands.slice(0, MAXRUN).map(c => c.ed.id)); ENR.selScope = ENR.scope + ENR.year; }
  const chosen = cands.filter(c => ENR.sel.has(c.ed.id));
  const NEED = {pages:'page count', covers:'cover', ids:'ISBN', genre:'genre'};
  $('enr-h').textContent = 'Find missing book details';
  $('enr-body').innerHTML = `${NET.st === 'blocked' ? standaloneHint() : ''}
    <p>Bookmarked. looks books up on <a href="https://openlibrary.org" target="_blank" rel="noopener">Open Library</a>, a free public catalogue. It sends only titles, authors and ISBNs, never your ratings, dates or notes. Exact ISBN matches fill in by themselves; anything uncertain is listed for you at the end. Missing details never stop the library or your recaps from working.</p>
    <div class="grp-t">Which books</div>
    <div class="radios col" id="enr-scope">
      <label><input type="radio" name="enr-s" value="missing" ${ENR.scope === 'missing' ? 'checked' : ''}>Every book that’s missing something</label>
      <label><input type="radio" name="enr-s" value="year" ${ENR.scope === 'year' ? 'checked' : ''} ${years.length ? '' : 'disabled'}>Books finished in <select id="enr-year" aria-label="Year finished">${years.map(y => `<option ${String(y) === ENR.year ? 'selected' : ''}>${y}</option>`).join('')}</select> <span class="opt">for an upcoming recap</span></label>
      ${hasImp ? `<label><input type="radio" name="enr-s" value="import" ${ENR.scope === 'import' ? 'checked' : ''}>Books from my last import</label>` : ''}
    </div>
    <div class="grp-t">Look for</div>
    <div class="chks">${[['pages', 'Page counts'], ['covers', 'Covers'], ['ids', 'ISBNs and edition details'], ['genre', 'Genre suggestions']].map(([k2, l]) => `<label class="chk"><input type="checkbox" data-o="${k2}" ${ENR.opts[k2] ? 'checked' : ''}><span>${l}</span></label>`).join('')}
      <label class="chk"><input type="checkbox" data-o="retry" ${ENR.opts.retry ? 'checked' : ''}><span>Try again for books Open Library couldn’t match before</span></label></div>
    <details class="sub" ${k && k <= 12 ? 'open' : ''}><summary>${k ? `${chosen.length} of ${k} ${pl(k, 'book', 'books')} selected` : 'No books need these details'}<span>Choose books</span></summary><div class="inner enr-list">
      ${k ? `<div class="acts-row"><button type="button" class="link" data-x="all">Select all</button><button type="button" class="link" data-x="none">Select none</button></div>` : ''}
      ${cands.slice(0, 400).map(c => `<label class="chk"><input type="checkbox" data-ed="${e(c.ed.id)}" ${ENR.sel.has(c.ed.id) ? 'checked' : ''}><span>${e(c.w.title)}${c.w.authors[0] ? ` <span class="opt">${e(c.w.authors[0])}</span>` : ''}<small>Missing: ${e(c.need.map(x => NEED[x]).join(', '))}</small></span></label>`).join('')}
    </div></details>
    <p class="help">${chosen.length ? `About ${mins} ${pl(mins, 'minute', 'minutes')} for ${Math.min(chosen.length, MAXRUN)} ${pl(chosen.length, 'book', 'books')}: Open Library asks apps to keep to about one request a second, so this runs at that pace in the background while you carry on.${chosen.length > MAXRUN ? ` It does the first ${MAXRUN} now; run it again for the rest.` : ''}` : ''}</p>`;
  $('enr-acts').innerHTML = `<button type="button" class="btn" data-x="close">Close</button><button type="button" class="btn pri" data-x="start" ${chosen.length && NET.st !== 'blocked' ? '' : 'disabled'}>Find details</button>`;
}
function drawEnrRun(){
  const R = ENR.run;
  $('enr-h').textContent = 'Finding book details';
  $('enr-body').innerHTML = `<p>Looking up ${R.total} ${pl(R.total, 'book', 'books')} on Open Library at its requested pace. You can close this and keep using Bookmarked.; it carries on in the background.</p>
    <div class="prog" role="progressbar" aria-valuemin="0" aria-valuemax="${R.total}" aria-valuenow="${R.done}"><i style="width:${R.total ? R.done / R.total * 100 : 0}%"></i></div>
    <p class="help" aria-live="polite">${R.done} of ${R.total} done${R.cur ? ` · now: ${e(R.cur)}` : ''}</p>`;
  $('enr-acts').innerHTML = `<button type="button" class="btn" data-x="cancel">Stop</button><button type="button" class="btn pri" data-x="close">Keep working</button>`;
}
function drawEnrPill(){
  const p = $('lib-enr-pill'); if (!p) return;
  const R = ENR.run; p.hidden = !R || LIBV.src !== 'mine';
  if (R) p.textContent = `Finding details · ${R.done} of ${R.total}`;
}
function summarizeEnr(res){
  const f = res.filled, bits = [f.pages && `${f.pages} ${pl(f.pages, 'page count', 'page counts')}`, f.covers && `${f.covers} ${pl(f.covers, 'cover', 'covers')}`, f.ids && `${f.ids} ${pl(f.ids, 'ISBN', 'ISBNs')}`, f.genre && `${f.genre} genre ${pl(f.genre, 'suggestion', 'suggestions')}`].filter(Boolean);
  return bits.length ? 'Filled in ' + bits.join(', ') + '.' : 'Nothing new could be filled in automatically.';
}
function drawEnrRes(){
  const res = ENR.res, rv = res.review.filter(x => !x.done), gs = res.genres.filter(x => !x.done);
  $('enr-h').textContent = res.err ? 'Lookup stopped' : 'Book details found';
  $('enr-body').innerHTML = `${res.err === 'blocked' ? standaloneHint() : res.err ? `<div class="banner warn"><b>${e(netMsg(res.err))}</b>${res.done ? `What was found before that is saved. ` : ''}Your library is unchanged otherwise and still works normally. Try again later.</div>` : ''}
    <p><b>${e(summarizeEnr(res))}</b> ${res.done} of ${res.total} ${pl(res.total, 'book', 'books')} checked.${res.notfound.length ? ` ${res.notfound.length} ${pl(res.notfound.length, 'wasn’t', 'weren’t')} found on Open Library; ${pl(res.notfound.length, 'it keeps', 'they keep')} unknown details and won’t be looked up again unless you ask.` : ''}</p>
    ${rv.length ? `<div class="grp-t">Needs your choice (${rv.length})</div><p class="help">These matched a book but not a specific edition, so no page count was filled in. Choose the edition you read, or leave it unknown. Skipping is fine.</p><div class="rvq">${rv.map(x => rvItem(x)).join('')}</div>` : ''}
    ${gs.length ? `<div class="grp-t">Suggested genres (${gs.length})</div><p class="help">From Open Library’s subject headings. Use the ones that fit; the rest stay unknown.</p><div class="gsq">${gs.map(x => `<div class="gsr" data-g="${e(x.wid)}"><span><b>${e(x.title)}</b> <span class="opt">${e(x.value)}</span></span><button type="button" class="btn sm" data-x="gyes">Use</button><button type="button" class="link" data-x="gno">Dismiss</button></div>`).join('')}</div>${gs.length > 1 ? '<div class="acts-row"><button type="button" class="btn sm" data-x="gall">Use all suggestions</button></div>' : ''}` : ''}
    ${res.notfound.length ? `<details class="sub"><summary>Not found (${res.notfound.length})<span>Kept as they are</span></summary><div class="inner"><ul class="plain">${res.notfound.slice(0, 200).map(t => `<li>${e(t)}</li>`).join('')}</ul></div></details>` : ''}`;
  $('enr-acts').innerHTML = `<button type="button" class="btn" data-x="again">Look up more books</button><button type="button" class="btn pri" data-x="close">Done</button>`;
}
function rvItem(x){
  const W = workOf(MY, x.wid); if (!W) return '';
  const body = x.eds ? `<div class="rv-eds">${x.eds.slice(0, x.all ? 50 : 5).map((z, i) => edRow(z, i, W)).join('')}${x.eds.length > (x.all ? 50 : 5) ? '<button type="button" class="link" data-x="rall">Show all editions</button>' : ''}</div>`
    : x.works ? `<div class="rv-eds">${x.works.map((d, i) => `<button type="button" class="bfr" data-w="${i}"><span class="bth">${coverThumb(d.cover, d)}</span><span><b>${e(d.title)}</b><span>${e(d.authors.join(', '))}</span><small>${resLine([d.firstYear && 'First published ' + d.firstYear, d.editions > 1 && `${n(d.editions)} editions`])}</small></span></button>`).join('')}</div>` : '';
  return `<div class="rv" data-rv="${e(x.id)}"><div class="rv-h"><span><b>${e(W.title)}</b> <span class="opt">${e(W.authors[0] || '')}</span><small>${e(x.why)}</small></span>
    <span class="acts-row">${!x.eds && !x.works ? '<button type="button" class="btn sm" data-x="reds">Choose edition</button>' : ''}<button type="button" class="link" data-x="runk">Edition unknown</button><button type="button" class="link" data-x="rskip">Skip</button></span></div>${x.err ? `<p class="err">${e(x.err)}</p>` : ''}${body}</div>`;
}

/* apply what a lookup found: empty fields only; user values and confirmed values are never replaced */
async function applyFound(W, E, ed, doc, how, res, signal){
  const at = Date.now(), pv = id => ({src:'openlibrary', how, id:id || '', at, ok:false}), opt = ENR.opts, edId = ed ? ed.key : '';
  const audio = E.format === 'audiobook' || L_readFormats(E).every(f => f === 'audiobook');
  if (ed) {
    if (opt.pages && !audio && ed.pages && !E.pages && !(E.prov.pages && E.prov.pages.src === 'user')) { E.pages = ed.pages; E.prov.pages = pv(edId); E.pagesEst = null; res.filled.pages++; }
    if (opt.ids) {
      let got = false;
      if (!E.isbn13 && ed.isbn13 && how !== 'title') { E.isbn13 = ed.isbn13; got = true; } if (!E.isbn10 && ed.isbn10 && how !== 'title') { E.isbn10 = ed.isbn10; got = true; }
      if (got) { E.prov.isbn = pv(edId); res.filled.ids++; }
      if (!E.publisher && ed.publisher) { E.publisher = ed.publisher; E.prov.publisher = pv(edId); }
      if (E.pubYear == null && ed.year) { E.pubYear = ed.year; E.prov.pubYear = pv(edId); }
      if (!E.binding && ed.binding) { E.binding = ed.binding; E.prov.binding = pv(edId); }
      if (!E.lang && ed.lang) E.lang = ed.lang;
      if (edId) E.ids.openlibrary = edId;
    }
  }
  if (doc) {
    if (doc.key) W.ids.openlibrary = doc.key;
    if (!W.authors.length && doc.authors.length) { W.authors = doc.authors.slice(0, 6); W.prov.authors = pv(doc.key); }
    W.meta = cleanMeta({...W.meta, subtitle:W.meta.subtitle || doc.subtitle, firstYear:W.meta.firstYear ?? doc.firstYear, subjects:doc.subjects, olSeries:ed ? ed.series : W.meta.olSeries});
    if (opt.genre && !W.genre && !W.genreSug) { const g = suggestGenre(doc.subjects); if (g) { W.genreSug = cleanSug({value:g.value, terms:g.terms, src:'openlibrary', at}); res.genres.push({wid:W.id, title:W.title, value:g.value}); res.filled.genre++; } }
    if (!E.pages && !audio && doc.median && !ed) E.pagesEst = {value:doc.median, basis:`Typical across ${n(doc.editions || 0)} editions on Open Library`, src:'openlibrary', at};
  }
  if (opt.covers && !E.coverId) {
    const cid = (ed && ed.cover) || (!ed && doc ? doc.cover : null) || (ed && doc && !ed.cover ? doc.cover : null);
    if (cid) { try { const data = await fetchCover(cid, signal); if (data && !E.coverId) { const id = uid('c'); COVERS[id] = data; E.coverId = id; E.prov.cover = pv(String(cid)); E.prov.cover.how = ed && ed.cover === cid ? 'edition-cover' : 'work-cover'; res.filled.covers++; } } catch (x) { if (x.kind === 'cancelled' || x.kind === 'blocked') throw x; } }
  }
  E.lookup = {res:'found', at, src:'openlibrary', note:how};
  MY.readings.filter(r => r.editionId === E.id).forEach(r => settle(r, E));
}
const L_readFormats = E => MY.readings.filter(r => r.editionId === E.id).map(r => r.format);
const sim = (a, b) => { const x = new Set(norm(a).split(' ').filter(Boolean)), y = new Set(norm(b).split(' ').filter(Boolean)); if (!x.size || !y.size) return 0; let k = 0; x.forEach(t => { if (y.has(t)) k++; }); return k / Math.max(x.size, y.size); };
function scoreDoc(W, d){
  const t = normTitle(W.title) === normTitle(d.title) ? 1 : Math.max(sim(normTitle(W.title), normTitle(d.title)), sim(W.title, d.title + ' ' + d.subtitle));
  const wa = W.authors.map(surname).filter(Boolean), da = d.authors.map(surname).filter(Boolean);
  const a = !wa.length ? .5 : da.some(x => wa.includes(x)) ? 1 : 0;
  return t * .7 + a * .3;
}
async function enrichEdition(W, E, res, signal){
  const isbn = E.isbn13 || E.isbn10;
  if (isbn) {
    const hit = await olByIsbn(isbn, signal);
    if (hit) { await applyFound(W, E, hit.ed, hit.doc, 'isbn', res, signal); return; }
  } else if (E.ids.openlibrary && /^\/books\/OL\d+M$/.test(E.ids.openlibrary)) {
    const ed = parseEdition(await olGet(E.ids.openlibrary + '.json', signal));
    if (ed) { const docs = ed.workKey ? await olSearch({q:`key:${ed.workKey}`}, signal) : []; await applyFound(W, E, ed, docs[0] || null, 'edition-id', res, signal); return; }
  }
  const p = {title:W.title.split(/[:(]/)[0].trim()}; if (W.authors[0]) p.author = W.authors[0];
  const docs = (await olSearch(p, signal)).map(d => ({d, s:scoreDoc(W, d)})).filter(x => x.s >= .75).sort((a, b) => b.s - a.s);
  if (!docs.length) { E.lookup = {res:'notfound', at:Date.now(), src:'openlibrary', note:isbn ? 'isbn and title' : 'title'}; res.notfound.push(W.title); return; }
  const top = docs[0], close = docs.filter(x => x.d.key !== top.d.key && x.s >= top.s - .05);
  if (top.s < .95 || close.length) { E.lookup = {res:'ambiguous', at:Date.now(), src:'openlibrary', note:'several possible books'}; res.review.push({id:uid('q'), wid:W.id, eid:E.id, why:'More than one book on Open Library could be this one. Choose it, then its edition.', works:docs.slice(0, 4).map(x => x.d)}); return; }
  /* the book is known, the edition isn't: covers and subjects are safe to use, page counts are not */
  await applyFound(W, E, null, top.d, 'title', res, signal);
  E.lookup = {res:'ambiguous', at:Date.now(), src:'openlibrary', note:'edition unknown'};
  const audio = E.format === 'audiobook' || L_readFormats(E).every(f => f === 'audiobook');
  if (!E.pages && !audio && ENR.opts.pages) res.review.push({id:uid('q'), wid:W.id, eid:E.id, why:top.d.median ? `Editions differ in length (typically about ${n(top.d.median)} pages). Choose yours to fill in its page count.` : 'Choose your edition to fill in its page count.', work:top.d});
}
async function runEnrich(list){
  const ac = new AbortController(), R = ENR.run = {total:list.length, done:0, cur:'', ac};
  const res = {total:list.length, done:0, filled:{pages:0, covers:0, ids:0, genre:0}, review:[], genres:[], notfound:[], err:''};
  drawEnrRun(); drawEnrPill();
  for (const {w, ed} of list) {
    if (ac.signal.aborted) { res.err = 'cancelled'; break; }
    const W = workOf(MY, w.id), E = edOf(MY, ed.id); if (!W || !E) { R.done++; continue; }
    R.cur = W.title; if ($('enr').open) drawEnrRun(); drawEnrPill();
    try { await enrichEdition(W, E, res, ac.signal); }
    catch (x) { if (['blocked', 'offline', 'cancelled'].includes(x.kind)) { res.err = x.kind; break; } if (x.kind === 'down') { res.err = 'down'; break; } E.lookup = {res:'failed', at:Date.now(), src:'openlibrary', note:''}; }
    R.done++; res.done = R.done; persist();
    if (ENR.run && $('enr').open) drawEnrRun();
  }
  ENR.run = null; ENR.res = res; persist(true); fillFilterOptions(); drawLib(); drawEnrPill();
  if ($('enr').open) drawEnrRes(); else toast(res.err && res.err !== 'cancelled' ? netMsg(res.err) : summarizeEnr(res) + (res.review.length ? ` ${res.review.length} need your choice.` : ''), !!res.err && res.err !== 'cancelled');
}
async function enrichOne(wid, rid){
  const W = workOf(MY, wid), R = MY.readings.find(x => x.id === rid), E = R && edOf(MY, R.editionId);
  if (!W || !E || ENR.run) { if (ENR.run) toast('A lookup is already running. It’ll finish shortly.'); return; }
  ENR.res = null; const keep = ENR.opts; ENR.opts = {pages:true, covers:true, ids:true, genre:true, retry:true};
  $('enr').showModal(); await runEnrich([{w:W, ed:E}]); ENR.opts = keep;
}
async function rvAction(x, act, arg){
  const W = workOf(MY, x.wid), E = edOf(MY, x.eid); if (!W || !E) { x.done = true; return drawEnrRes(); }
  if (act === 'rskip') { x.done = true; return drawEnrRes(); }
  if (act === 'runk') { E.lookup = {res:'nomatch', at:Date.now(), src:'openlibrary', note:'edition unknown, by choice'}; x.done = true; persist(); return drawEnrRes(); }
  if (act === 'rall') { x.all = true; return drawEnrRes(); }
  try {
    if (act === 'reds' || act === 'pickwork') {
      if (act === 'pickwork') { x.work = x.works[arg]; x.works = null; }
      x.err = ''; x.eds = []; drawEnrRes();
      const {list} = await olEditions(x.work.key); x.eds = rankEditions(list, {isbn13:E.isbn13, binding:E.binding || (E.format === 'ebook' ? 'ebook' : '')});
      if (!x.eds.length) x.err = 'Open Library lists no editions for this book. You can leave the edition unknown.';
      return drawEnrRes();
    }
    if (act === 'pick') {
      const ed = x.eds[arg]; if (!ed) return;
      const res = {filled:{pages:0, covers:0, ids:0, genre:0}, genres:[], review:[], notfound:[]};
      const keep = ENR.opts; ENR.opts = {...keep, pages:true, covers:true, ids:true};
      await applyFound(W, E, ed, x.work, 'edition-pick', res); ENR.opts = keep;
      x.done = true; persist(true); drawLib();
      toast(`${W.title}: ${ed.pages ? n(ed.pages) + ' pages from the edition you chose.' : 'edition saved; it doesn’t list a page count.'}`);
      return drawEnrRes();
    }
  } catch (err) { x.err = netMsg(err.kind); drawEnrRes(); }
}
$('enr').addEventListener('click', ev => {
  const b = ev.target.closest('[data-x],.bfr'); if (!b) return;
  const rv = ev.target.closest('[data-rv]'), x = rv && ENR.res && ENR.res.review.find(q => q.id === rv.dataset.rv);
  if (x && b.classList.contains('bfr')) { if (b.dataset.w != null) rvAction(x, 'pickwork', +b.dataset.w); else rvAction(x, 'pick', +b.dataset.e); return; }
  const a = b.dataset.x;
  if (x && ['reds', 'runk', 'rskip', 'rall'].includes(a)) return rvAction(x, a);
  if (a === 'close') $('enr').close();
  if (a === 'standalone') downloadStandalone();
  if (a === 'cancel' && ENR.run) ENR.run.ac.abort();
  if (a === 'all' || a === 'none') { enrCandidates().forEach(c => a === 'all' ? ENR.sel.add(c.ed.id) : ENR.sel.delete(c.ed.id)); drawEnrSetup(); }
  if (a === 'again') { ENR.res = null; ENR.sel = null; drawEnrSetup(); }
  if (a === 'start') { const list = enrCandidates().filter(c => ENR.sel.has(c.ed.id)).slice(0, MAXRUN); if (list.length) { ENR.res = null; runEnrich(list); } }
  const gr = ev.target.closest('[data-g]');
  const useG = wid => { const W = workOf(MY, wid); if (W && W.genreSug && !W.genre) { W.genre = W.genreSug.value; W.prov.genre = {src:'openlibrary', how:'suggestion-accepted', id:W.ids.openlibrary || '', at:Date.now(), ok:true}; W.genreSug = null; } const g = ENR.res.genres.find(q => q.wid === wid); if (g) g.done = true; };
  if (a === 'gyes' && gr) { useG(gr.dataset.g); persist(); fillFilterOptions(); drawLib(); drawEnrRes(); }
  if (a === 'gno' && gr) { const g = ENR.res.genres.find(q => q.wid === gr.dataset.g); if (g) g.done = true; drawEnrRes(); }
  if (a === 'gall') { ENR.res.genres.filter(g => !g.done).forEach(g => useG(g.wid)); persist(); fillFilterOptions(); drawLib(); drawEnrRes(); }
});
$('enr').addEventListener('change', ev => {
  const t = ev.target;
  if (t.name === 'enr-s') { ENR.scope = t.value; drawEnrSetup(); }
  if (t.id === 'enr-year') { ENR.year = t.value; ENR.scope = 'year'; drawEnrSetup(); }
  if (t.dataset.o) { ENR.opts[t.dataset.o] = t.checked; ENR.sel = null; drawEnrSetup(); }
  if (t.dataset.ed) { t.checked ? ENR.sel.add(t.dataset.ed) : ENR.sel.delete(t.dataset.ed); const s = $('enr').querySelector('details.sub summary'); const k = enrCandidates().length; if (s) s.firstChild.textContent = `${ENR.sel.size} of ${k} ${pl(k, 'book', 'books')} selected`; $('enr-acts').querySelector('[data-x=start]').disabled = !ENR.sel.size || NET.st === 'blocked'; }
});
$('lib-enr-pill').addEventListener('click', openEnrich);

/* the standalone app: this same page as one file, for a browser that allows lookups */
async function downloadStandalone(){
  try {
    const [h, f] = await Promise.all([fetch(location.href.split('#')[0], {credentials:'same-origin'}).then(r => r.ok ? r.text() : Promise.reject()), fetch('fonts.js', {credentials:'same-origin'}).then(r => r.ok ? r.text() : Promise.reject())]);
    const tag = '<scr' + 'ipt src="fonts.js"></scr' + 'ipt>', open = '<scr' + 'ipt>', close = '</scr' + 'ipt>';
    if (!h.includes(tag) || !/BM_FONTS/.test(f)) throw new Error();
    const html = h.replace(tag, () => open + f.replace(/<\/(?=script)/gi, '<\\/') + close);
    await deliver(new Blob([html], {type:'text/html'}), 'bookmarked-standalone.html', () => toast('This view can’t save files, so the standalone app can’t be downloaded from here.', true));
  } catch { toast('The standalone app couldn’t be prepared in this view.', true); }
}

/* =====================================================================
   23. CSV IMPORT — Goodreads, StoryGraph and any other spreadsheet. Files are read on this
       device only. Nothing is saved until the reader confirms; every import can be undone.
   ===================================================================== */
const MAXCSV = 30 * 1048576, MAXROWS = 25000;
async function readText(file){
  const buf = new Uint8Array(await file.arrayBuffer());
  if (buf[0] === 0xFF && buf[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf.subarray(2));
  if (buf[0] === 0xFE && buf[1] === 0xFF) return new TextDecoder('utf-16be').decode(buf.subarray(2));
  return new TextDecoder('utf-8').decode(buf).replace(/^﻿/, '');
}
function sniffDelim(text){
  const line = []; let q = false;
  for (let i = 0; i < text.length && i < 20000; i++) { const c = text[i]; if (c === '"') q = !q; else if (!q && (c === '\n' || c === '\r')) break; else if (!q) line.push(c); }
  const counts = [',', ';', '\t', '|'].map(d => [d, line.filter(c => c === d).length]).sort((a, b) => b[1] - a[1]);
  return counts[0][1] ? counts[0][0] : ',';
}
/* RFC 4180: quoted fields, doubled quotes, delimiters and newlines inside quotes, CRLF/LF/CR */
function parseCSV(text, d){
  const rows = []; let row = [], f = '', i = 0, q = false; const L = text.length;
  while (i < L) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i += 2; continue; } q = false; i++; continue; } f += c; i++; continue; }
    if (c === '"' && f === '') { q = true; i++; continue; }
    if (c === d) { row.push(f); f = ''; i++; continue; }
    if (c === '\r' || c === '\n') { row.push(f); f = ''; rows.push(row); row = []; i += c === '\r' && text[i + 1] === '\n' ? 2 : 1; if (rows.length > MAXROWS + 1) break; continue; }
    f += c; i++;
  }
  if (q) return {rows, err:'A quoted value is never closed, so the file looks cut off or damaged.'};
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return {rows:rows.filter(r => r.some(x => x.trim() !== ''))};
}
const H = h => String(h || '').replace(/^﻿/, '').trim().toLowerCase().replace(/\s+/g, ' ');
function detectSource(heads){
  const s = new Set(heads.map(H)), has = k => s.has(k);
  const gr = ['book id', 'exclusive shelf', 'my rating', 'bookshelves', 'number of pages'].filter(has).length;
  const sg = ['read status', 'isbn/uid', 'star rating', 'dates read', 'last date read', 'moods', 'pace'].filter(has).length;
  if (has('title') && gr >= 2 && gr > sg) return 'goodreads';
  if (has('title') && sg >= 2) return 'storygraph';
  return 'generic';
}
const SRC_NAME = {goodreads:'Goodreads', storygraph:'StoryGraph', generic:'Custom CSV'};
/* ---------- value parsers ---------- */
const unwrap = v => String(v == null ? '' : v).trim().replace(/^="?(.*?)"?$/, '$1').trim();
function parseDateStr(v, fmt = 'auto'){
  const s = String(v || '').trim(); if (!s) return {d:null};
  let m = s.match(/^(\d{4})[\/.\-](\d{1,2})(?:[\/.\-](\d{1,2}))?(?:[T ].*)?$/);
  let y, mo, dd;
  if (m) { y = +m[1]; mo = +m[2]; dd = m[3] ? +m[3] : null; }
  else if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/))) {
    const a = +m[1], b = +m[2]; y = +m[3];
    const f = fmt === 'mdy' || fmt === 'dmy' ? fmt : a > 12 ? 'dmy' : b > 12 ? 'mdy' : 'ambiguous';
    if (f === 'ambiguous') { mo = a; dd = b; } else if (f === 'mdy') { mo = a; dd = b; } else { mo = b; dd = a; }
    if (f === 'ambiguous' && a !== b) { const d0 = cleanDate({y, m:mo, d:dd}); return {d:d0, amb:true, bad:!d0}; }
  } else if ((m = s.match(/^(\d{4})$/))) { y = +m[1]; mo = null; dd = null; }
  else { const t = Date.parse(s); if (!isNaN(t) && /[a-z]/i.test(s)) { const x = new Date(t); y = x.getFullYear(); mo = x.getMonth() + 1; dd = /\d{1,2}(st|nd|rd|th)?[, ]/.test(s) ? x.getDate() : null; } else return {d:null, bad:true}; }
  const d = cleanDate({y, m:mo, d:dd});
  return {d, bad:!d};
}
const toInt = v => { const s = unwrap(v).replace(/[,\s]/g, ''); return /^\d+$/.test(s) ? +s : null; };
function parseDur(v, unit = 'auto'){
  const s = String(v || '').trim().toLowerCase(); if (!s) return null;
  let m;
  if ((m = s.match(/^(\d+):(\d{1,2})(?::\d{1,2})?$/))) return +m[1] * 60 + +m[2];
  if ((m = s.match(/^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:ute)?s?)?)?$/)) && (m[1] || m[2])) return Math.round((+m[1] || 0) * 60 + (+m[2] || 0));
  if (/^\d+(\.\d+)?$/.test(s)) return unit === 'h' ? Math.round(+s * 60) : unit === 'min' || +s > 40 ? Math.round(+s) : unit === 'auto' ? null : Math.round(+s);
  return null;
}
function ratingOf(v, scale = 5){
  const s = String(v == null ? '' : v).trim(); if (!s) return {r:null};
  const x = +s.replace(',', '.'); if (!isFinite(x)) return {r:null, bad:true};
  if (x === 0) return {r:null};
  const y = Math.round(x / scale * 5 * 4) / 4;
  const r = cleanRating(y); return {r, bad:r == null};
}
const splitList = v => String(v || '').split(/\s*[,;]\s*/).map(x => x.trim()).filter(Boolean);
function isbnPick(...vals){
  const out = {i13:'', i10:'', bad:''};
  for (const v0 of vals) { const v = isbnDigits(unwrap(v0)); if (!v) continue; if (isbn13ok(v)) out.i13 = out.i13 || v; else if (isbn10ok(v)) out.i10 = out.i10 || v; else out.bad = out.bad || unwrap(v0); }
  if (out.i10 && !out.i13) out.i13 = to13(out.i10);
  if (out.i10 && out.i13 && to13(out.i10) !== out.i13) out.i10 = '';
  return out;
}
const fpOf = o => hash(JSON.stringify(o)).toString(36);
function seriesFromTitle(t){
  const m = String(t).match(/^(.*?)\s*\(([^()]+?),?\s*#(\d+(?:\.\d+)?)\)\s*$/);
  return m ? {title:m[1].trim(), series:{name:m[2].trim(), pos:+m[3]}} : {title:String(t).trim(), series:null};
}
const STATUS_WORDS = [['completed', /^(read|finished|completed?|done|have read)$/], ['reading', /^(currently[- ]?reading|reading|in progress|current|started)$/], ['dnf', /^(dnf|did[- ]?not[- ]?finish|abandoned|dropped|gave up|stopped)$/], ['paused', /^(paused|on[- ]?hold|on[- ]?pause)$/], ['want', /^(to[- ]?read|want[- ]?to[- ]?read|tbr|wishlist|planned?|plan to read)$/]];
const statusOf = v => { const s = String(v || '').trim().toLowerCase(); for (const [k, re] of STATUS_WORDS) if (re.test(s)) return k; return ''; };
const fmtWord = v => { const s = String(v || '').toLowerCase().trim(); if (!s) return ''; if (/mixed|multiple|both/.test(s)) return 'mixed'; if (/^(physical|print|book)$/.test(s)) return 'physical'; return fmtFromBinding(bindingOf(s)); };

/* ---------- adapters: one CSV row in, one normalized item out ---------- */
function slotReadings(base){ return base.map((r, i) => ({...r, slot:r.slot || 'r' + i})); }
function adaptGoodreads(get, row, opt){
  const p = [], raw = get.raw();
  const {title, series} = seriesFromTitle(get('Title'));
  const authors = [get('Author'), ...splitList(get('Additional Authors'))].map(a => a.trim()).filter(Boolean);
  const isb = isbnPick(get('ISBN13'), get('ISBN')); if (isb.bad) p.push(`ISBN “${isb.bad}” isn’t valid, so it was left out`);
  const binding = bindingOf(get('Binding')), gid = unwrap(get('Book Id'));
  const shelf = get('Exclusive Shelf').trim().toLowerCase();
  let st = shelf === 'read' ? 'completed' : shelf === 'currently-reading' ? 'reading' : shelf === 'to-read' ? 'want' : statusOf(shelf.replace(/-/g, ' ')) || (opt.shelfMap[shelf] || '');
  const unresolved = st === 'skip' ? 'skip' : st ? '' : shelf || '(no shelf)';
  const dr = parseDateStr(get('Date Read')); if (dr.bad) p.push(`Date Read “${get('Date Read')}” couldn’t be read`);
  const rc = toInt(get('Read Count')) || 0, rt = ratingOf(get('My Rating'));
  const fmt = opt.useBinding ? fmtFromBinding(binding) || 'unknown' : 'unknown';
  const fmtProv = opt.useBinding && fmtFromBinding(binding) ? {format:{src:'goodreads', how:'binding', id:'', at:0, ok:false}} : {};
  const full = f => ({fullPages:PRINT(f) && f !== 'unknown' && f !== 'mixed' ? true : null, fullAudio:f === 'audiobook' ? true : null});
  const extra = {shelves:splitList(get('Bookshelves')).slice(0, 30), review:get('My Review'), addedAt:(parseDateStr(get('Date Added')).d ? fmtDate(parseDateStr(get('Date Added')).d) : '')};
  const rs = [];
  const done = st === 'completed' ? Math.max(1, rc) : st === 'want' ? rc : rc;
  const earlier = st === 'completed' ? done - 1 : done;
  for (let i = 0; i < earlier; i++) rs.push({slot:'u' + (i + 1), status:'completed', format:'unknown', finished:null, rating:null, reread:i > 0, prov:{}});
  if (st === 'completed') rs.push({slot:'last', status:'completed', format:fmt, finished:dr.d, rating:rt.r, reread:earlier > 0, extra, prov:{...fmtProv, status:{src:'goodreads', how:'shelf', id:'', at:0, ok:false}}, ...full(fmt)});
  else if (st && st !== 'skip' && !(st === 'want' && earlier > 0)) rs.push({slot:'cur', status:st, format:fmt, finished:null, rating:rt.r, reread:earlier > 0, extra, prov:{...fmtProv}});
  if (st === 'completed' && !rs.length) rs.push({slot:'last', status:'completed', format:fmt});
  return {key:'goodreads:' + (gid || fpOf([norm(title), norm(authors[0])])), uid:gid, title, authors, series, problems:p, unresolved, mainStatus:st,
    work:{series, meta:{firstYear:toInt(get('Original Publication Year'))}},
    edition:{format:fmt === 'unknown' ? 'unknown' : fmt, binding, pages:int(toInt(get('Number of Pages')), 1, 20000), publisher:get('Publisher'), pubYear:toInt(get('Year Published')), isbn13:isb.i13, isbn10:isb.i10, ids:{goodreads:gid}},
    readings:rs, raw};
}
function sgDates(v){
  return String(v || '').split(/,\s*/).map(s => s.trim()).filter(Boolean).map(ent => {
    const toks = ent.match(/\d{4}[\/.\-]\d{1,2}[\/.\-]\d{1,2}|\d{4}[\/.\-]\d{1,2}|\d{4}/g) || [];
    const openEnd = /[-–]\s*$/.test(ent);
    const ds = toks.map(t => parseDateStr(t).d);
    if (openEnd || (toks.length === 1 && /^\s*[-–]/.test(ent) === false && /[-–]/.test(ent.replace(toks[0], '')))) return {start:ds[0] || null, end:null, bad:ds.some(x => !x)};
    return toks.length >= 2 ? {start:ds[0], end:ds[ds.length - 1], bad:ds.some(x => !x)} : {start:null, end:ds[0] || null, bad:!ds[0]};
  });
}
function adaptStoryGraph(get, row, opt){
  const p = [], raw = get.raw(), title = get('Title').trim();
  const authors = splitList(get('Authors') || get('Author')).slice(0, 12);
  const idv = unwrap(get('ISBN/UID') || get('ISBN')), isb = isbnPick(idv), uidv = !isb.i13 && !isb.i10 && idv ? idv : '';
  const fw = get('Format').trim().toLowerCase(), binding = fw === 'digital' ? 'ebook' : fw === 'audio' ? 'audiobook' : bindingOf(fw);
  const fmt = fmtFromBinding(binding) || 'unknown';
  const sw = get('Read Status').trim().toLowerCase();
  let st = statusOf(sw.replace(/-/g, ' ')) || opt.shelfMap[sw] || '';
  const unresolved = st === 'skip' ? 'skip' : st ? '' : sw || '(no status)';
  const rt = ratingOf(get('Star Rating')); if (rt.bad) p.push(`Star Rating “${get('Star Rating')}” isn’t between 0.25 and 5`);
  const ents = sgDates(get('Dates Read')); if (ents.some(x => x.bad)) p.push(`Some of “${get('Dates Read')}” couldn’t be read as dates`);
  const ld = parseDateStr(get('Last Date Read')).d, rc = toInt(get('Read Count')) || 0;
  const extra = {moods:splitList(get('Moods')), pace:get('Pace'), tags:splitList(get('Tags')), contributors:get('Contributors'), review:get('Review'), owned:get('Owned?'),
    plotOrCharacter:get('Character- or Plot-Driven?'), strongCharacterDevelopment:get('Strong Character Development?'), loveableCharacters:get('Loveable Characters?'),
    diverseCharacters:get('Diverse Characters?'), flawedCharacters:get('Flawed Characters?'), contentWarnings:get('Content Warnings'), contentWarningDescription:get('Content Warning Description'),
    addedAt:(parseDateStr(get('Date Added')).d ? fmtDate(parseDateStr(get('Date Added')).d) : '')};
  Object.keys(extra).forEach(k => { if (!extra[k] || (Array.isArray(extra[k]) && !extra[k].length)) delete extra[k]; });
  const full = (f, s) => ({fullPages:s === 'completed' && PRINT(f) && f !== 'unknown' && f !== 'mixed' ? true : null, fullAudio:s === 'completed' && f === 'audiobook' ? true : null});
  /* finished readings, oldest first; an open-ended entry is the current reading's start */
  let open = null, fins = [];
  ents.forEach(x => { if (x.end) fins.push(x); else if (x.start) open = x; });
  if (!fins.length && ld && st !== 'want') fins = [{start:null, end:ld}];
  fins.sort((a, b) => dateKey(a.end) - dateKey(b.end));
  const rs = []; const sp = {status:{src:'storygraph', how:'status', id:'', at:0, ok:false}, format:{src:'storygraph', how:'format', id:'', at:0, ok:false}};
  const ended = st === 'dnf' && fins.length ? fins.pop() : null;
  const nDone = st === 'completed' ? Math.max(rc, fins.length, 1) : Math.max(rc - (ended ? 1 : 0), fins.length);
  for (let i = 0; i < nDone - fins.length; i++) rs.push({slot:'u' + (i + 1), status:'completed', format:'unknown', finished:null, rating:null, prov:{}});
  fins.forEach((x, i) => { const last = i === fins.length - 1 && st === 'completed'; rs.push({slot:'d' + dateKey(x.end), status:'completed', format:fmt, finished:x.end, started:x.start, rating:last ? rt.r : null, extra:last ? extra : undefined, prov:sp, ...full(fmt, 'completed')}); });
  if (st === 'dnf') rs.push({slot:'cur', status:'dnf', format:fmt, abandoned:ended ? ended.end : null, started:ended ? ended.start : open && open.start, rating:rt.r, extra, prov:sp});
  else if (st === 'reading' || st === 'paused') rs.push({slot:'cur', status:st, format:fmt, started:open && open.start, rating:rt.r, extra, prov:sp});
  else if (st === 'want' && !rs.length) rs.push({slot:'cur', status:'want', format:fmt, extra, prov:sp});
  rs.forEach((r, i) => { r.reread = i > 0 && r.status !== 'want'; });
  if (st === 'completed' && rs.length && rs[rs.length - 1].rating == null && rt.r != null) rs[rs.length - 1].rating = rt.r;
  return {key:'storygraph:' + (uidv || isb.i13 || fpOf([norm(title), norm(authors[0])])), uid:uidv, title, authors, series:null, problems:p, unresolved, mainStatus:st,
    work:{}, edition:{format:fmt, binding, pages:null, isbn13:isb.i13, isbn10:isb.i10, ids:{storygraph:uidv}}, readings:rs, raw};
}
const GFIELDS = [['title', 'Title', ['title', 'book title', 'book', 'name', 'book name']], ['author', 'Author', ['author', 'authors', 'author name', 'writer', 'author(s)']],
  ['isbn', 'ISBN', ['isbn', 'isbn13', 'isbn-13', 'isbn 13', 'isbn10', 'isbn-10', 'ean']], ['status', 'Status', ['status', 'read status', 'reading status', 'shelf', 'exclusive shelf', 'state']],
  ['format', 'Format', ['format', 'binding', 'medium', 'reading format']], ['started', 'Date started', ['date started', 'started', 'start date', 'start']],
  ['completed', 'Date completed', ['date completed', 'date finished', 'finished', 'completed', 'date read', 'end date', 'read date', 'finish date', 'finished on']],
  ['abandoned', 'Date abandoned', ['date abandoned', 'dnf date', 'date stopped', 'stopped', 'abandoned']], ['rating', 'Rating', ['rating', 'my rating', 'stars', 'star rating', 'score']],
  ['genre', 'Genre', ['genre', 'primary genre', 'category']], ['pages', 'Pages', ['pages', 'page count', 'number of pages', 'num pages', 'length (pages)']],
  ['pagesRead', 'Pages read', ['pages read']], ['audio', 'Audiobook duration', ['audiobook duration', 'audio length', 'duration', 'runtime', 'listening length', 'length']],
  ['listen', 'Actual listening time', ['actual listening time', 'listening time', 'time listened']], ['series', 'Series', ['series', 'series name']],
  ['seriesPos', 'Series position', ['series position', 'series number', 'book number', 'number in series', 'series #', '#']], ['cover', 'Cover URL', ['cover url', 'cover', 'cover image', 'image url', 'image']]];
function autoMap(heads){
  const used = new Set(), map = heads.map(() => '');
  GFIELDS.forEach(([k, , syn]) => { const i = heads.findIndex((h, j) => !used.has(j) && syn.includes(H(h))); if (i >= 0) { map[i] = k; used.add(i); } });
  return map;
}
function adaptGeneric(get, row, opt){
  const p = [], raw = get.raw(), m = f => opt.cols[f] != null ? String(row[opt.cols[f]] ?? '').trim() : '';
  const {title, series:s0} = seriesFromTitle(m('title'));
  const authors = splitList(m('author').replace(/\s+(and|&)\s+/g, ', ')).slice(0, 12);
  const isb = isbnPick(...m('isbn').split(/[\s,;]+/)); if (isb.bad) p.push(`ISBN “${isb.bad}” isn’t valid, so it was left out`);
  const dt = f => { const r = parseDateStr(m(f), opt.dateFmt); if (r.bad) p.push(`${f === 'completed' ? 'Date completed' : f === 'started' ? 'Date started' : 'Date abandoned'} “${m(f)}” couldn’t be read`); if (r.amb) opt.amb++; return r.d; };
  const fin = dt('completed'), ab = dt('abandoned'), sta = dt('started');
  const sw = m('status'); let st = opt.cols.status != null ? statusOf(sw) || opt.shelfMap[sw.toLowerCase()] || '' : opt.defStatus;
  if (!st && opt.cols.status != null && !sw) st = fin ? 'completed' : opt.defStatus;
  const unresolved = st === 'skip' ? 'skip' : st ? '' : sw.toLowerCase();
  const fmt = fmtWord(m('format')) || 'unknown', rt = ratingOf(m('rating'), +opt.scale || 5); if (rt.bad) p.push(`Rating “${m('rating')}” doesn’t fit a ${opt.scale}-point scale`);
  const pages = int(toInt(m('pages')), 1, 20000), pr = toInt(m('pagesRead')), au = parseDur(m('audio'), opt.dur), ls = parseDur(m('listen'), opt.dur);
  if (m('audio') && au == null) p.push(`Audiobook duration “${m('audio')}” couldn’t be read; choose its unit`);
  const series = m('series') ? {name:m('series'), pos:+m('seriesPos') || null} : s0;
  const cover = /^https:\/\//i.test(m('cover')) ? m('cover') : '';
  const r = {slot:'r', status:st, format:fmt, finished:st === 'completed' ? fin : null, abandoned:st === 'dnf' ? ab : null, started:sta, rating:rt.r, pagesRead:pr, listenMin:ls,
    fullPages:st === 'completed' && (fmt === 'physical' || fmt === 'ebook') && pr == null ? true : null, fullAudio:st === 'completed' && fmt === 'audiobook' ? true : null, prov:{status:{src:'csv', how:'column', id:'', at:0, ok:false}}};
  return {key:'csv:' + fpOf([norm(title), norm(authors[0]), isb.i13, dateKey(fin), st]), uid:'', title, authors, series, problems:p, unresolved, mainStatus:st,
    work:{genre:m('genre'), series}, edition:{format:fmt, pages, audioMin:au, isbn13:isb.i13, isbn10:isb.i10, coverUrl:cover, ids:{}}, readings:st && st !== 'skip' ? [r] : [], raw};
}

/* ---------- import state and steps: choose → map (custom only) → review → done ---------- */
const IMP = {step:'choose', file:null, heads:[], rows:[], src:'', srcAuto:'', items:[], opt:null, inc:null, dec:{}, result:null};
const MAPPREF = 'bookmarked:csvmap:v1';
function openImport(){ IMP.step = 'choose'; IMP.result = null; drawImp(); $('imp').showModal(); }
async function takeFile(file){
  if (!file) return;
  if (!/\.(csv|tsv|txt)$/i.test(file.name) && !/csv|text\/plain|tab-separated/.test(file.type)) return impErr('That doesn’t look like a CSV file. Export your library as CSV, then choose that file.');
  if (file.size > MAXCSV) return impErr('That file is over 30 MB, which is larger than a reading-history export should be.');
  if (!file.size) return impErr('That file is empty.');
  let text; try { text = await readText(file); } catch { return impErr('That file couldn’t be read.'); }
  if (/^\s*[{[]/.test(text) && /"kind"\s*:\s*"library-backup"/.test(text.slice(0, 400))) return impErr('That’s a Bookmarked. library backup. Use Restore backup at the bottom of My Library instead.');
  const d = sniffDelim(text), {rows, err} = parseCSV(text, d);
  if (err) return impErr(err);
  if (rows.length < 2) return impErr('That file has no rows under its header, so there’s nothing to import.');
  if (rows.length > MAXROWS + 1) return impErr(`That file has more than ${n(MAXROWS)} rows. Split it into smaller files and import them one at a time.`);
  const heads = rows[0].map(h => String(h).replace(/^﻿/, '').trim());
  if (heads.filter(Boolean).length < 1) return impErr('The first row should name the columns, but it’s blank.');
  IMP.file = file; IMP.delim = d; IMP.heads = heads; IMP.rows = rows.slice(1); IMP.srcAuto = IMP.src = detectSource(heads);
  const pref = (store.get(MAPPREF) || {})[heads.map(H).join('|')];
  IMP.opt = {useBinding:true, readCount:true, shelfMap:{}, cols:{}, dateFmt:'auto', scale:'5', dur:'auto', defStatus:'completed', map:pref ? pref.map : autoMap(heads), ...(pref ? pref.o : {})};
  IMP.dec = {}; IMP.inc = null;
  if (IMP.src === 'generic') { IMP.step = 'map'; drawImp(); } else buildPreview();
}
function impErr(msg){ IMP.step = 'choose'; drawImp(); $('imp-err').textContent = msg; $('imp-err').hidden = false; }
function getter(heads, row){
  const idx = new Map(); heads.forEach((h, i) => { const k = H(h); if (!idx.has(k)) idx.set(k, i); });
  const g = name => { const i = idx.get(H(name)); return i == null ? '' : String(row[i] ?? ''); };
  g.raw = () => { const o = {}; heads.forEach((h, i) => { if (h && !/^(my review|review|private notes)$/i.test(h)) o[h] = String(row[i] ?? '').slice(0, 1000); }); return o; };
  return g;
}
function buildPreview(){
  const o = IMP.opt; o.amb = 0; o.cols = {};
  if (IMP.src === 'generic') o.map.forEach((k, i) => { if (k && o.cols[k] == null) o.cols[k] = i; });
  const ad = IMP.src === 'goodreads' ? adaptGoodreads : IMP.src === 'storygraph' ? adaptStoryGraph : adaptGeneric;
  IMP.items = IMP.rows.map((row, i) => {
    if (row.length < IMP.heads.length - 2 && row.length < 2) return {row:i + 2, bad:'This row has too few columns.'};
    let it; try { it = ad(getter(IMP.heads, row), row, o); } catch { return {row:i + 2, bad:'This row couldn’t be read.'}; }
    it.row = i + 2;
    if (!it.title) { it.bad = 'No title'; return it; }
    if (!o.readCount) it.readings = it.readings.filter(r => !/^u\d/.test(r.slot)).map((r, j, a) => ({...r, reread:false}));
    return it;
  });
  classify(); IMP.step = 'review'; drawImp();
}
/* ---------- matching: repeat imports, cross-platform duplicates, rereads, editions ---------- */
function classify(){
  const byKey = new Map(); MY.readings.forEach(r => { if (r.source && r.source.rowKey) byKey.set(r.source.rowKey, r); });
  const batch = new Map();
  for (const it of IMP.items) {
    if (it.bad || it.unresolved) continue;
    const workC = sanitizeWork({title:it.title, authors:it.authors}), edC = sanitizeEdition(it.edition, 'x');
    const d = findDupes(MY, workC, edC);
    const strong = d.find(x => x.why !== 'Same title and author'), weak = d.find(x => x.why === 'Same title and author');
    it.match = strong ? {wid:strong.work.id, why:strong.why, sure:true} : weak ? {wid:weak.work.id, why:weak.why, sure:false} : null;
    const bk = edC.isbn13 || normTitle(it.title) + '|' + norm(it.authors[0] || '');
    it.batchOf = !it.match && batch.has(bk) ? batch.get(bk) : null; if (!it.match && !batch.has(bk)) batch.set(bk, it.key);
    it.readings.forEach(r => {
      r.rowKey = it.key + '#' + r.slot;
      r.fp = fpOf([r.status, r.format, r.finished, r.abandoned, r.rating, it.edition.pages, it.edition.isbn13]);
      const ex = byKey.get(r.rowKey);
      if (ex) { r.cls = ex.source.fp === r.fp ? 'unchanged' : 'update'; r.exId = ex.id; return; }
      if (it.match) {
        const W = workOf(MY, it.match.wid), rs = readsOf(MY, W.id);
        const same = rs.find(x => x.status === r.status && r.status === 'completed' && x.finished && r.finished && x.finished.y === r.finished.y && (x.finished.m || 0) === (r.finished.m || 0) && (!x.finished.d || !r.finished.d || x.finished.d === r.finished.d));
        if (same) { r.cls = 'same'; r.exId = same.id; return; }
        if (r.status === 'want' && rs.length) { r.cls = 'same'; r.exId = rs[0].id; return; }
        if (r.status === 'completed' && !r.finished && rs.some(x => x.status === 'completed' && !x.finished && x.source.platform !== IMP.src)) { r.cls = 'same'; return; }
        r.cls = it.match.sure ? 'attach' : 'possible'; return;
      }
      r.cls = 'new';
    });
  }
}
const yearOfR = r => r.finished ? r.finished.y : r.abandoned ? r.abandoned.y : null;
function included(it, r){
  const inc = IMP.inc; if (!inc) return true;
  if (!inc.st[r.status]) return false;
  if (r.status === 'completed' || r.status === 'dnf') { const y = yearOfR(r); if (y == null) return inc.undated; return inc.years[y] !== false; }
  return true;
}
function decision(it, r){
  const k = r.rowKey, d = IMP.dec[k];
  if (d) return d;
  return {new:'add', attach:'add', possible:'add', same:'skip', unchanged:'skip', update:'update'}[r.cls] || 'add';
}
function tally(){
  const t = {rows:IMP.items.length, valid:0, invalid:0, unresolved:0, books:{completed:0, reading:0, dnf:0, paused:0, want:0}, reads:0, dupes:0, noDate:0, noPages:0, noIsbn:0,
    new:0, upd:0, same:0, poss:0, conflicts:0, add:0, booksNew:0, ambDates:IMP.opt.amb || 0};
  const shelves = new Map(), years = new Map();
  for (const it of IMP.items) {
    if (it.bad) { t.invalid++; continue; }
    if (it.unresolved) { if (it.unresolved !== 'skip') { t.unresolved++; shelves.set(it.unresolved, (shelves.get(it.unresolved) || 0) + 1); } continue; }
    t.valid++; if (t.books[it.mainStatus] != null) t.books[it.mainStatus]++;
    const rs = it.readings.filter(r => included(it, r));
    it.readings.forEach(r => { if (r.status === 'completed' || r.status === 'dnf') { const y = yearOfR(r); years.set(y == null ? 'undated' : y, (years.get(y == null ? 'undated' : y) || 0) + 1); } });
    if (!rs.length) continue;
    const print = rs.some(r => PRINT(r.format) && r.format !== 'audiobook');
    if (print && !it.edition.pages && it.edition.format !== 'audiobook') t.noPages++;
    if (!it.edition.isbn13 && !it.edition.isbn10) t.noIsbn++;
    let any = false;
    rs.forEach(r => {
      t.reads++;
      if (r.status === 'completed' && !r.finished) t.noDate++;
      const d = decision(it, r);
      if (r.cls === 'unchanged') t.same++; else if (r.cls === 'update') t.upd++; else if (r.cls === 'same') t.dupes++; else if (r.cls === 'possible') t.poss++; else t.new++;
      if (d === 'add') { t.add++; any = true; }
    });
    if (any && !it.match && !it.batchOf) t.booksNew++;
  }
  return {t, shelves, years};
}
const yesno = (b, l) => `<label class="chk"><input type="checkbox" ${b ? 'checked' : ''} data-io="${l[0]}"><span>${l[1]}</span></label>`;
function drawImp(){
  const B = $('imp-body'), A = $('imp-acts');
  $('imp-err').hidden = true;
  if (IMP.step === 'choose') {
    $('imp-h').textContent = 'Import your reading history';
    B.innerHTML = `<p>Bring in the library you already keep. Bookmarked. reads your export on this device; the file isn’t uploaded anywhere. You’ll see everything it found before anything is saved.</p>
      <label class="drop" id="imp-drop"><input type="file" id="imp-file" accept=".csv,.tsv,.txt,text/csv,text/plain"><b>Choose a CSV file</b><span>or drop it here</span></label>
      <div class="howto">
        <div><b>Goodreads</b><span>My Books → Import and export → Export library. Goodreads emails or shows a CSV to download.</span></div>
        <div><b>StoryGraph</b><span>Manage account → Manage your data → Export StoryGraph library.</span></div>
        <div><b>Anything else</b><span>Any spreadsheet saved as CSV with at least a title column. <button type="button" class="link" data-x="tpl">Download a template</button></span></div>
      </div>
      <p class="help">Page counts, covers and genres aren’t needed to import. You can look up what’s missing afterwards with Find missing details.</p>`;
    A.innerHTML = `<button type="button" class="btn" data-x="close">Cancel</button>`;
    return;
  }
  if (IMP.step === 'map') {
    const o = IMP.opt, samp = i => IMP.rows.slice(0, 3).map(r => String(r[i] ?? '').slice(0, 40)).filter(Boolean).join(' · ');
    $('imp-h').textContent = 'Match your columns';
    B.innerHTML = `<p>${IMP.srcAuto === 'generic' ? 'This file doesn’t look like a Goodreads or StoryGraph export, so tell Bookmarked. what each column holds. Only a title is needed; leave anything else as Ignore.' : 'Choose what each column holds.'} <span class="opt">${e(IMP.file.name)}</span></p>
      <div class="mapt">${IMP.heads.map((h, i) => `<label class="mapr"><span><b>${e(h || 'Column ' + (i + 1))}</b><small>${e(samp(i)) || 'empty'}</small></span><select data-col="${i}" aria-label="Bookmarked. field for ${e(h || 'column ' + (i + 1))}"><option value="">Ignore</option>${GFIELDS.map(([k, l]) => `<option value="${k}" ${o.map[i] === k ? 'selected' : ''}>${e(l)}</option>`).join('')}</select></label>`).join('')}</div>
      <div class="row2 mapo">
        <label class="fld"><span class="lab">Dates are written as</span><select data-mo="dateFmt"><option value="auto">Work it out</option><option value="ymd">Year-month-day (2026-03-14)</option><option value="mdy">Month/day/year (03/14/2026)</option><option value="dmy">Day/month/year (14/03/2026)</option></select></label>
        <label class="fld"><span class="lab">Ratings are out of</span><select data-mo="scale"><option value="5">5 stars</option><option value="10">10</option><option value="100">100</option></select></label>
        <label class="fld"><span class="lab">Durations are in</span><select data-mo="dur"><option value="auto">Work it out (11:20, 11h 20m)</option><option value="min">Minutes</option><option value="h">Hours</option></select></label>
        <label class="fld"><span class="lab">Rows without a status are</span><select data-mo="defStatus">${STATUSES.map(s => `<option value="${s.id}">${e(s.label)}</option>`).join('')}</select></label>
      </div>`;
    B.querySelectorAll('[data-mo]').forEach(s => s.value = o[s.dataset.mo]);
    A.innerHTML = `<button type="button" class="btn" data-x="restart">Choose another file</button><button type="button" class="btn pri" data-x="preview" ${o.map.includes('title') ? '' : 'disabled'}>Preview import</button>`;
    if (!o.map.includes('title')) { $('imp-err').textContent = 'Choose which column holds the title.'; $('imp-err').hidden = false; }
    return;
  }
  if (IMP.step === 'review') {
    const {t, shelves, years} = tally(), o = IMP.opt;
    if (!IMP.inc) IMP.inc = {st:{completed:true, reading:true, dnf:true, paused:true, want:true}, years:{}, undated:true};
    const yl = [...years.keys()].filter(y => y !== 'undated').sort((a, b) => b - a);
    const bad = IMP.items.filter(it => it.bad || (it.problems && it.problems.length));
    const poss = IMP.items.filter(it => !it.bad && !it.unresolved && it.readings.some(r => (r.cls === 'possible' || r.cls === 'same') && included(it, r)));
    $('imp-h').textContent = `Review your ${SRC_NAME[IMP.src]} import`;
    B.innerHTML = `<p class="detected">Detected: <b>${SRC_NAME[IMP.src]}</b>${IMP.srcAuto === IMP.src ? ' (from its column names)' : ''} · <span class="opt">${e(IMP.file.name)}</span>
        <label class="inl">Not right? <select data-x2="src" aria-label="Source format">${Object.entries(SRC_NAME).map(([k, v]) => `<option value="${k}" ${k === IMP.src ? 'selected' : ''}>${v}</option>`).join('')}</select></label>${IMP.src === 'generic' ? ' <button type="button" class="link" data-x="remap">Change column matches</button>' : ''}</p>
      <dl class="isum">
        <div><dt>Rows found</dt><dd>${n(t.rows)}</dd></div><div><dt>Ready to import</dt><dd>${n(t.valid)}</dd></div>
        <div><dt>Completed</dt><dd>${n(t.books.completed)}</dd></div><div><dt>Reading now</dt><dd>${n(t.books.reading)}</dd></div><div><dt>Did not finish</dt><dd>${n(t.books.dnf)}</dd></div><div><dt>Paused</dt><dd>${n(t.books.paused)}</dd></div><div><dt>Want to read</dt><dd>${n(t.books.want)}</dd></div>
        <div><dt>Possible duplicates</dt><dd>${n(t.dupes + t.poss + t.same)}</dd></div><div><dt>No finish date</dt><dd>${n(t.noDate)}</dd></div><div><dt>No page count</dt><dd>${n(t.noPages)}</dd></div><div><dt>No ISBN</dt><dd>${n(t.noIsbn)}</dd></div><div><dt>Invalid or unresolved</dt><dd>${n(t.invalid + t.unresolved)}</dd></div>
      </dl>
      ${MY.works.length && (t.same || t.upd || t.dupes) ? `<p class="help rep">Already in your library: <b>${n(t.same)}</b> unchanged, <b>${n(t.upd)}</b> with newer details from this file, <b>${n(t.dupes)}</b> matching a reading you already have. These are skipped or updated, never doubled. Nothing in your library is deleted because it isn’t in this file.</p>` : ''}
      ${shelves.size ? `<div class="banner warn"><b>${n(t.unresolved)} ${pl(t.unresolved, 'book needs', 'books need')} a status.</b>${IMP.src === 'goodreads' ? 'These are on custom shelves, which could mean anything.' : 'These have a status Bookmarked. doesn’t recognize.'} Choose what each one means, or skip it.
        <div class="shmap">${[...shelves.entries()].map(([s, k]) => `<label><span>“${e(s)}” <span class="opt">${k} ${pl(k, 'book', 'books')}</span></span><select data-shelf="${e(s)}"><option value="">Choose…</option>${STATUSES.map(x => `<option value="${x.id}">${e(x.label)}</option>`).join('')}<option value="skip">Don’t import</option></select></label>`).join('')}</div></div>` : ''}
      ${t.ambDates ? `<div class="banner warn"><b>${t.ambDates} ${pl(t.ambDates, 'date', 'dates')} could be read two ways</b>(such as 03/04/2026). They were read as month/day. <button type="button" class="link" data-x="remap">Choose the date format</button></div>` : ''}
      <div class="grp-t">What to import</div>
      <div class="chks">${STATUSES.map(s => `<label class="chk"><input type="checkbox" data-ist="${s.id}" ${IMP.inc.st[s.id] ? 'checked' : ''}><span>${e(s.label)}</span></label>`).join('')}</div>
      ${yl.length ? `<div class="chks yrs">${yl.map(y => `<label class="chk"><input type="checkbox" data-iy="${y}" ${IMP.inc.years[y] !== false ? 'checked' : ''}><span>Finished in ${y} <span class="opt">${years.get(y)}</span></span></label>`).join('')}${years.has('undated') ? `<label class="chk"><input type="checkbox" data-iy="undated" ${IMP.inc.undated ? 'checked' : ''}><span>No finish date <span class="opt">${years.get('undated')}</span></span></label>` : ''}</div>` : ''}
      ${IMP.src === 'goodreads' ? yesno(o.useBinding, ['useBinding', 'Use each book’s Goodreads binding as how I read it (Kindle Edition → Ebook). Goodreads records the edition you shelved, not necessarily how you read it; you can change any book later.']) : ''}
      ${IMP.src !== 'generic' ? yesno(o.readCount, ['readCount', 'Add earlier readings for books read more than once (from Read Count). They have no dates or ratings, because the export doesn’t include them.']) : ''}
      ${poss.length ? `<details class="sub" ${poss.length <= 8 ? 'open' : ''}><summary>Check possible matches (${poss.length})<span>Already chosen for you; change any</span></summary><div class="inner">${poss.slice(0, 300).map(it => possRow(it)).join('')}</div></details>` : ''}
      ${bad.length ? `<details class="sub"><summary>Rows with problems (${bad.length})<span>${t.invalid ? `${t.invalid} can’t be imported; ` : ''}the rest import without the problem value</span></summary><div class="inner"><ul class="plain probs">${bad.slice(0, 300).map(it => `<li><b>Row ${it.row}${it.title ? ': ' + e(it.title) : ''}</b> ${e(it.bad || it.problems.join('; '))}</li>`).join('')}</ul></div></details>` : ''}
      <p class="help">Before a big import you can <button type="button" class="link" data-x="backup">back up your library</button>. Every import can also be undone from Import history.</p>`;
    A.innerHTML = `<button type="button" class="btn" data-x="restart">Choose another file</button><button type="button" class="btn pri" data-x="commit" ${t.add || t.upd ? '' : 'disabled'}>${t.add ? `Import ${n(t.add)} ${pl(t.add, 'reading', 'readings')}` : t.upd ? 'Update existing books' : 'Nothing new to import'}</button>`;
    return;
  }
  if (IMP.step === 'done') {
    const r = IMP.result;
    $('imp-h').textContent = 'Import complete';
    B.innerHTML = `<p><b>${n(r.books)} new ${pl(r.books, 'book', 'books')} and ${n(r.reads)} ${pl(r.reads, 'reading', 'readings')} added.</b>${r.upd ? ` ${n(r.upd)} existing ${pl(r.upd, 'reading', 'readings')} updated.` : ''}${r.skipped ? ` ${n(r.skipped)} skipped as already here.` : ''}${r.conflicts ? ` ${n(r.conflicts)} ${pl(r.conflicts, 'value', 'values')} you’d changed in Bookmarked. ${pl(r.conflicts, 'was', 'were')} kept instead of the file’s.` : ''}</p>
      ${r.noPages || r.noCover ? `<p>${n(r.noPages)} ${pl(r.noPages, 'book has', 'books have')} no page count and ${n(r.noCover)} no cover. That’s fine: they’re saved, and Bookmarked. can look them up for you.</p>` : ''}
      <p class="help">Changed your mind? Undo this import from Import history at the bottom of My Library.</p>`;
    A.innerHTML = `<button type="button" class="btn" data-x="close">Done</button>${r.noPages || r.noCover ? '<button type="button" class="btn pri" data-x="enrich">Find missing details</button>' : ''}`;
  }
}
function possRow(it){
  const W = it.match && workOf(MY, it.match.wid);
  return it.readings.filter(r => (r.cls === 'possible' || r.cls === 'same') && included(it, r)).map(r => {
    const d = decision(it, r), what = `${ST[r.status].label}${r.finished ? ', ' + fmtDate(r.finished) : ''}`;
    return `<div class="pmr"><span><b>${e(it.title)}</b> <span class="opt">${e(it.authors[0] || '')} · ${e(what)}</span><small>${r.cls === 'same' ? `Looks like a reading already in your library${W ? ` (${e(W.title)})` : ''}.` : `Same title and author as ${W ? '“' + e(W.title) + '”' : 'a book'} already here, but no shared ISBN or ID.`}</small></span>
      <select data-dec="${e(r.rowKey)}" aria-label="What to do with ${e(it.title)}"><option value="skip" ${d === 'skip' ? 'selected' : ''}>Skip it</option><option value="add" ${d === 'add' ? 'selected' : ''}>Add to the book already here</option><option value="sep" ${d === 'sep' ? 'selected' : ''}>Keep as a separate book</option></select></div>`;
  }).join('');
}
/* ---------- commit: one undoable import, fields filled by rank, user corrections kept ---------- */
function commitImport(){
  const now = Date.now(), iid = uid('imp'), P = IMP.src === 'generic' ? 'csv' : IMP.src;
  const rec = {id:iid, at:now, platform:P, file:IMP.file.name, counts:{}, added:{works:[], editions:[], readings:[]}, changed:[]};
  const snap = (t, x) => { if (!rec.changed.some(c => c.id === x.id)) rec.changed.push({t, id:x.id, before:JSON.parse(JSON.stringify(x))}); };
  const src = (it, r, first) => ({platform:P, importedAt:new Date(now).toISOString(), externalId:it.uid || '', importId:iid, rowKey:r.rowKey, fp:r.fp, raw:first ? it.raw : undefined});
  const res = {books:0, reads:0, upd:0, skipped:0, conflicts:0, noPages:0, noCover:0};
  const madeByKey = new Map(), pv = how => ({src:P, how, id:'', at:now, ok:false});
  const newEdition = (it, W) => {
    const z = sanitizeEdition({...it.edition, source:{platform:P, importedAt:new Date(now).toISOString(), importId:iid, externalId:it.uid || ''}}, W.id);
    z.prov = {}; if (z.pages) z.prov.pages = pv('import'); if (z.isbn13 || z.isbn10) z.prov.isbn = pv('import'); if (z.publisher) z.prov.publisher = pv('import'); if (z.binding) z.prov.binding = pv('import'); if (z.pubYear != null) z.prov.pubYear = pv('import'); if (z.audioMin) z.prov.audioMin = pv('import');
    MY.editions.push(z); rec.added.editions.push(z.id); return z;
  };
  const fillEdition = (it, E) => {  /* repeat import: fill gaps, replace only lower-ranked automatic values */
    const x = it.edition; let ch = false;
    const can = k => !E.prov[k] || (E.prov[k].src !== 'user' && !E.prov[k].ok && (E.prov[k].src === 'openlibrary' || E.prov[k].src === 'estimate' || E.prov[k].src === P));
    const set = (k, f, v) => { if (v == null || v === '' || E[f] === v) return; if (E[f] == null || E[f] === '' || can(k)) { if (!ch) snap('edition', E); ch = true; E[f] = v; E.prov[k] = pv('import'); } else res.conflicts++; };
    set('pages', 'pages', x.pages); set('publisher', 'publisher', x.publisher); set('pubYear', 'pubYear', x.pubYear); set('binding', 'binding', x.binding);
    if (!E.isbn13 && !E.isbn10 && (x.isbn13 || x.isbn10)) { if (!ch) snap('edition', E); ch = true; E.isbn13 = x.isbn13; E.isbn10 = x.isbn10; E.prov.isbn = pv('import'); }
    ['goodreads', 'storygraph'].forEach(k => { if (x.ids && x.ids[k] && !E.ids[k]) { if (!ch) snap('edition', E); ch = true; E.ids[k] = x.ids[k]; } });
    if (E.pages) { E.pagesEst = null; MY.readings.filter(r => r.editionId === E.id).forEach(r => settle(r, E)); }
    return ch;
  };
  const workFor = it => {
    if (madeByKey.has(it.batchOf || it.key)) return madeByKey.get(it.batchOf || it.key);
    const W = sanitizeWork({title:it.title, authors:it.authors, genre:(it.work.genre || '').slice(0, 40), series:it.work.series || it.series, meta:it.work.meta, source:{platform:P, importedAt:new Date(now).toISOString(), importId:iid, externalId:it.uid || ''}});
    if (W.genre) W.prov.genre = pv('import');
    MY.works.push(W); rec.added.works.push(W.id); res.books++;
    const E = newEdition(it, W); const o = {W, E}; madeByKey.set(it.key, o); return o;
  };
  const addReading = (it, r, W, E, first) => {
    const R = settle(sanitizeReading({...r, source:src(it, r, first)}, W.id, E.id), E);
    R.createdAt = now + MY.readings.length; R.prov = cleanProv(Object.fromEntries(Object.entries(r.prov || {}).map(([k, v]) => [k, {...v, at:now}])));
    if (r.status && !R.prov.status) R.prov.status = pv('import');
    MY.readings.push(R); rec.added.readings.push(R.id); res.reads++;
  };
  for (const it of IMP.items) {
    if (it.bad || it.unresolved) continue;
    const rs = it.readings.filter(r => included(it, r)); if (!rs.length) continue;
    let first = true, touchedCover = false, target = null;
    for (const r of rs) {
      const d = decision(it, r);
      if (r.cls === 'update' && d === 'update') {
        const R = MY.readings.find(x => x.id === r.exId); if (!R) continue;
        const E = edOf(MY, R.editionId), W = workOf(MY, R.workId); let ch = false;
        for (const k of ['status', 'rating', 'finished', 'abandoned', 'format']) {
          const v = r[k] === undefined ? R[k] : r[k]; if (JSON.stringify(v) === JSON.stringify(R[k]) || v == null) continue;
          if (R.prov[k] && R.prov[k].src === 'user') { res.conflicts++; continue; }
          if (!ch) snap('reading', R); ch = true; R[k] = v; R.prov[k] = pv('import');
        }
        if (fillEdition(it, E)) ch = true;
        if (ch) { Object.assign(R, settle(sanitizeReading({...R, source:{...R.source, fp:r.fp}}, R.workId, R.editionId), E)); R.updatedAt = now; res.upd++; } else res.skipped++;
        target = target || {W, E}; continue;
      }
      if (d === 'skip' || d === 'update') { res.skipped++; continue; }
      let W, E;
      if ((r.cls === 'attach' || r.cls === 'possible' || r.cls === 'same') && d === 'add' && it.match) {
        W = workOf(MY, it.match.wid);
        const i13 = it.edition.isbn13, eds = MY.editions.filter(z => z.workId === W.id);
        E = (i13 && eds.find(z => z.isbn13 === i13)) || (target && target.W === W && target.E) || (!i13 && eds.find(z => z.format === it.edition.format && !z.isbn13)) || null;
        if (E) fillEdition(it, E); else E = newEdition(it, W);
        target = {W, E};
        const hasDone = readsOf(MY, W.id).some(x => x.status === 'completed');
        r.reread = r.reread || (r.status !== 'want' && hasDone);
      } else { const o = workFor(it); W = o.W; E = o.E; target = o; }
      addReading(it, r, W, E, first); first = false;
    }
    if (target && rs.some(r => PRINT(r.format) && r.format !== 'audiobook') && !target.E.pages) res.noPages++;
    if (target && !target.E.coverId && !touchedCover) res.noCover++;
    const cu = it.edition.coverUrl; if (cu && target && !target.E.coverUrl) target.E.coverUrl = cu;
  }
  /* readings for the same work keep one original: the earliest completed reading */
  const touched = new Set(rec.added.readings.map(id => MY.readings.find(x => x.id === id).workId));
  touched.forEach(wid => { const rs = readsOf(MY, wid).filter(x => x.status !== 'want').sort(cmpR); if (rs.length && !rs.some(x => !x.reread)) rs[0].reread = false; });
  rec.counts = {books:res.books, readings:res.reads, updated:res.upd, skipped:res.skipped, conflicts:res.conflicts};
  if (res.books || res.reads || res.upd) MY.imports = [...(MY.imports || []), rec].slice(-60);
  if (IMP.src === 'generic') { const all = store.get(MAPPREF) || {}; all[IMP.heads.map(H).join('|')] = {map:IMP.opt.map, o:{dateFmt:IMP.opt.dateFmt, scale:IMP.opt.scale, dur:IMP.opt.dur, defStatus:IMP.opt.defStatus}}; store.set(MAPPREF, all); }
  IMP.result = res; IMP.step = 'done';
  LIBV.src = 'mine'; commitDone(); drawImp();
}

/* ---------- import history and undo ---------- */
function openHistory(){ drawHist(); $('ihist').showModal(); }
function drawHist(){
  const list = (MY.imports || []).slice().reverse();
  $('ih-body').innerHTML = list.length ? `<ul class="plain ihl">${list.map(x => `<li><span><b>${e(SRC_NAME[x.platform === 'csv' ? 'generic' : x.platform] || x.platform)}</b> · ${e(new Date(x.at).toLocaleString([], {month:'short', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit'}))}<small>${e(x.file)} · ${n(x.counts.books || 0)} new ${pl(x.counts.books || 0, 'book', 'books')}, ${n(x.counts.readings || 0)} ${pl(x.counts.readings || 0, 'reading', 'readings')}${x.counts.updated ? `, ${n(x.counts.updated)} updated` : ''}</small></span>${x.undone ? '<span class="opt">Undone</span>' : `<button type="button" class="btn sm" data-undo="${e(x.id)}">Undo</button>`}</li>`).join('')}</ul>` : '<p>No imports yet.</p>';
}
async function undoImport(id){
  const x = (MY.imports || []).find(i => i.id === id); if (!x || x.undone) return;
  const rs = new Set(x.added.readings), edited = MY.readings.filter(r => rs.has(r.id) && r.updatedAt > x.at + 2000).length;
  const later = (MY.imports || []).filter(i => i.at > x.at && !i.undone).length;
  if (!await ask('Undo this import?', `This removes the ${n(x.added.readings.length)} ${pl(x.added.readings.length, 'reading', 'readings')} and ${n(x.added.works.length)} ${pl(x.added.works.length, 'book', 'books')} it added${x.changed.length ? `, and puts back ${n(x.changed.length)} ${pl(x.changed.length, 'record', 'records')} it updated` : ''}.${edited ? ` ${n(edited)} of those readings were edited after the import; the edits go too.` : ''}${later ? ' A later import may have updated some of these books; those updates are undone with them.' : ''} Books you added yourself stay. Back up first if you might want them back.`, 'Undo import')) return;
  MY.readings = MY.readings.filter(r => !rs.has(r.id));
  for (const c of x.changed) {
    const arr = c.t === 'work' ? MY.works : c.t === 'edition' ? MY.editions : MY.readings, i = arr.findIndex(z => z.id === c.id); if (i < 0) continue;
    const b = c.before;
    arr[i] = c.t === 'work' ? sanitizeWork(b) : c.t === 'edition' ? {...sanitizeEdition(b, b.workId), coverId:arr[i].coverId} : settle(sanitizeReading(b, b.workId, b.editionId), edOf(MY, b.editionId) || {});
  }
  const used = new Set(MY.readings.map(r => r.workId));
  MY.works = MY.works.filter(w => used.has(w.id) || !x.added.works.includes(w.id));
  const orphan = MY.works.filter(w => !used.has(w.id));
  orphan.forEach(w => { const ed = MY.editions.find(z => z.workId === w.id); if (ed) MY.readings.push(sanitizeReading({status:'want', format:ed.format}, w.id, ed.id)); });
  x.undone = Date.now();
  commitDone(); drawHist(); toast('Import undone.');
}
$('ih-body').addEventListener('click', ev => { const b = ev.target.closest('[data-undo]'); if (b) undoImport(b.dataset.undo); });
$('ih-close').addEventListener('click', () => $('ihist').close());

/* ---------- import dialog events ---------- */
const TEMPLATE = 'Title,Author,ISBN,Status,Format,Date Started,Date Completed,Date Abandoned,Rating,Genre,Pages,Pages Read,Audiobook Duration,Actual Listening Time,Series,Series Position,Cover URL\r\n'
  + '"Example: replace this row with your first book",Author Name,9780000000002,Completed,Paperback,2026-01-03,2026-01-19,,4.5,Literary fiction,320,,,,,,\r\n';
$('imp').addEventListener('click', async ev => {
  const b = ev.target.closest('[data-x]'); if (!b) return;
  const a = b.dataset.x;
  if (a === 'close') $('imp').close();
  if (a === 'restart') { IMP.step = 'choose'; drawImp(); }
  if (a === 'remap') { IMP.src = 'generic'; IMP.step = 'map'; drawImp(); }
  if (a === 'preview') buildPreview();
  if (a === 'commit') commitImport();
  if (a === 'backup') $('lib-backup').click();
  if (a === 'enrich') { $('imp').close(); ENR.scope = 'import'; ENR.sel = null; openEnrich(); }
  if (a === 'tpl') await deliver(new Blob([TEMPLATE], {type:'text/csv'}), 'bookmarked-import-template.csv', () => { $('imp-err').hidden = false; $('imp-err').textContent = 'This view can’t download files. Copy this into a file named bookmarked-import-template.csv: ' + TEMPLATE.split('\r\n')[0]; });
});
$('imp').addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'imp-file') { const f = t.files && t.files[0]; t.value = ''; takeFile(f); return; }
  if (t.dataset.col != null) { IMP.opt.map[+t.dataset.col] = t.value; if (t.value) IMP.opt.map.forEach((k, i) => { if (i !== +t.dataset.col && k === t.value) IMP.opt.map[i] = ''; }); drawImp(); return; }
  if (t.dataset.mo) { IMP.opt[t.dataset.mo] = t.value; return; }
  if (t.dataset.x2 === 'src') { IMP.src = t.value; IMP.dec = {}; if (t.value === 'generic') { IMP.step = 'map'; drawImp(); } else buildPreview(); return; }
  if (t.dataset.shelf != null) { IMP.opt.shelfMap[t.dataset.shelf] = t.value; buildPreview(); return; }
  if (t.dataset.ist) { IMP.inc.st[t.dataset.ist] = t.checked; drawImp(); return; }
  if (t.dataset.iy) { if (t.dataset.iy === 'undated') IMP.inc.undated = t.checked; else IMP.inc.years[t.dataset.iy] = t.checked; drawImp(); return; }
  if (t.dataset.io) { IMP.opt[t.dataset.io] = t.checked; const inc = IMP.inc; buildPreview(); IMP.inc = inc; drawImp(); return; }
  if (t.dataset.dec) { IMP.dec[t.dataset.dec] = t.value; drawImp(); return; }
});
['dragover', 'drop'].forEach(k => $('imp').addEventListener(k, ev => { const d = ev.target.closest && ev.target.closest('#imp-drop'); if (!d) return; ev.preventDefault(); if (k === 'drop') takeFile(ev.dataTransfer.files && ev.dataTransfer.files[0]); }));

/* ---------- groundwork for Phase 4.2: what the library can honestly say about pages ---------- */
function pageCoverage(L, keep = () => true){
  const out = {reads:0, printReads:0, withPages:0, confirmedPages:0, estimatedPages:0, unknown:0, audioReads:0, withAudio:0};
  for (const r of L.readings) {
    if (r.status !== 'completed' || !keep(r)) continue; out.reads++;
    const ed = edOf(L, r.editionId);
    if (r.format === 'audiobook') { out.audioReads++; if (r.audioDone != null || r.listenMin != null) out.withAudio++; continue; }
    if (!PRINT(r.format) || r.format === 'mixed') continue;
    out.printReads++;
    if (r.pagesRead != null) { out.withPages++; out.confirmedPages += r.pagesRead; } else if (r.fullPages && ed && ed.pagesEst) out.estimatedPages += ed.pagesEst.value; else out.unknown++;
  }
  return out;
}
window.BM_LIBRARY.pageCoverage = (year) => pageCoverage(MY, r => !year || (r.finished && r.finished.y === year));
window.BM_LIBRARY.lookupState = () => NET.st;
