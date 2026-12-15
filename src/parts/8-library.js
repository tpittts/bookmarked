
/* =====================================================================
   16. MY LIBRARY (Phase 4.0) — an independent module. It reads nothing from the recap
       engine and writes nothing to it: recap drafts, demo recap and artwork are untouched.

   Data model (schema 1), normalized behind a simple book form:
     work     — the literary work: title, authors[], genres, series, external ids
     edition  — a specific edition of a work: format, page count, audio length, ISBNs, cover
     reading  — one reading experience: status, format, dates (partial precision), rating,
                consumption, reread flag, and the source it came from (manual, demo, or a future import)
   Unknown stays null. Dates are {y, m, d} with m/d null when not known; a null date is unknown.
   ===================================================================== */
{
const LIB_SCHEMA = 2;   /* 2 = Phase 4.1: provenance, bibliographic edition fields, estimates, import history */
const LIB_IDB = 'bookmarked-library', LIB_LS = 'bookmarked:library:v1', LIB_PREF = 'bookmarked:libprefs:v1', NAV_PREF = 'bookmarked:nav:v1';
const STATUSES = [
  {id:'completed', label:'Completed', short:'Completed', cls:'completed'},
  {id:'reading', label:'Currently reading', short:'Reading now', cls:'reading'},
  {id:'dnf', label:'Did not finish', short:'DNF', cls:'dnf'},
  {id:'paused', label:'Paused', short:'Paused', cls:'paused'},
  {id:'want', label:'Want to read', short:'Want to read', cls:'want'}
];
const LFORMATS = [
  {id:'physical', label:'Physical book'}, {id:'ebook', label:'Ebook'}, {id:'audiobook', label:'Audiobook'}, {id:'mixed', label:'Mixed format'}, {id:'unknown', label:'Unknown'}
];
const ST = Object.fromEntries(STATUSES.map(s => [s.id, s])), FM = Object.fromEntries(LFORMATS.map(f => [f.id, f]));
const MON3 = MONTHS.map(m => m.slice(0, 3));
const PRINT = f => f === 'physical' || f === 'ebook' || f === 'mixed' || f === 'unknown';
const AUDIO = f => f === 'audiobook' || f === 'mixed' || f === 'unknown';

/* Future import targets. Not used to import anything in Phase 4.0: these document how each
   platform's export columns land in the model, and `ingest` below is the single entry point
   that manual entry already uses and a CSV importer will call in Phase 4.1. */
const IMPORT_MAP = {
  goodreads: {'Book Id':'edition.ids.goodreads', 'Title':'work.title', 'Author':'work.authors[0]', 'Additional Authors':'work.authors[1..]',
    'ISBN':'edition.isbn10', 'ISBN13':'edition.isbn13', 'My Rating':'reading.rating (0 = unrated)', 'Binding':'reading.format', 'Number of Pages':'edition.pages',
    'Year Published':'edition.pubYear', 'Date Read':'reading.finished', 'Date Added':'reading.source.addedAt', 'Exclusive Shelf':'reading.status',
    'Bookshelves':'reading.extra.shelves', 'My Review':'reading.extra.review', 'Read Count':'additional readings (dates unknown)'},
  storygraph: {'Title':'work.title', 'Authors':'work.authors', 'Contributors':'reading.extra.contributors', 'ISBN/UID':'edition.isbn13 | edition.ids.storygraph',
    'Format':'reading.format', 'Read Status':'reading.status', 'Last Date Read':'reading.finished', 'Dates Read':'one reading per date range',
    'Read Count':'additional readings (dates unknown)', 'Star Rating':'reading.rating (quarter stars)', 'Moods':'reading.extra.moods', 'Pace':'reading.extra.pace',
    'Tags':'reading.extra.tags', 'Review':'reading.extra.review'}
};

const uid = p => p + '_' + (crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '').slice(0, 16) : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
const blankLib = () => ({schema:LIB_SCHEMA, works:[], editions:[], readings:[], imports:[]});
/* one entry per CSV import: what it added and what it changed, so it can be undone */
function cleanImport(x){
  if (!x || typeof x !== 'object' || !str(x.id, 40)) return null;
  const ids = a => (Array.isArray(a) ? a : []).slice(0, 50000).map(v => str(v, 60)).filter(Boolean);
  const cnt = {}; if (x.counts && typeof x.counts === 'object') for (const k of Object.keys(x.counts).slice(0, 20)) { const v = int(x.counts[k], 0, 1e7); if (v != null) cnt[str(k, 20)] = v; }
  return {id:str(x.id, 40), at:+x.at || 0, platform:str(x.platform, 30), file:str(x.file, 160), counts:cnt, undone:+x.undone || 0,
    added:{works:ids(x.added && x.added.works), editions:ids(x.added && x.added.editions), readings:ids(x.added && x.added.readings)},
    changed:(Array.isArray(x.changed) ? x.changed : []).slice(0, 50000).filter(c => c && typeof c === 'object' && ['work', 'edition', 'reading'].includes(c.t) && str(c.id, 60) && c.before && typeof c.before === 'object').map(c => ({t:c.t, id:str(c.id, 60), before:c.before}))};
}
const str = (v, max = 200) => typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' && isFinite(v) ? String(v).slice(0, max) : '';
const int = (v, lo, hi) => { const x = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? +v : NaN; return Number.isInteger(x) && x >= lo && x <= hi ? x : null; };
const today = () => { const d = new Date(); return {y:d.getFullYear(), m:d.getMonth() + 1, d:d.getDate()}; };
const dim = (y, m) => new Date(y, m, 0).getDate();
const dateKey = d => d ? d.y * 10000 + (d.m || 0) * 100 + (d.d || 0) : -1;
const fmtDate = d => !d ? '' : d.d ? `${MON3[d.m - 1]} ${d.d}, ${d.y}` : d.m ? `${MON3[d.m - 1]} ${d.y}` : String(d.y);
const fmtMin = m => m == null ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`;
/* a partial date is valid when each known part is real and it isn't in the future */
function cleanDate(d){
  if (!d || typeof d !== 'object') return null;
  const y = int(d.y, 1000, 9999); if (y === null) return null;
  const m = d.m == null ? null : int(d.m, 1, 12); const dd = m === null || d.d == null ? null : int(d.d, 1, dim(y, m));
  const t = today(), out = {y, m, d:dd};
  return dateKey(out) > dateKey(t) && !(y === t.y && (m === null || m === t.m) && dd === null) ? null : out;
}
const cleanRating = r => { const x = typeof r === 'number' ? r : typeof r === 'string' && r.trim() ? +r : NaN; return isFinite(x) && x >= .25 && x <= 5 && Math.abs(x * 4 - Math.round(x * 4)) < 1e-9 ? Math.round(x * 4) / 4 : null; };

/* ---------- ISBNs and duplicate detection ---------- */
const isbnDigits = s => String(s || '').toUpperCase().replace(/[\s-]/g, '');
function isbn10ok(s){ if (!/^\d{9}[\dX]$/.test(s)) return false; let t = 0; for (let i = 0; i < 10; i++) t += (s[i] === 'X' ? 10 : +s[i]) * (10 - i); return t % 11 === 0; }
function isbn13ok(s){ if (!/^\d{13}$/.test(s)) return false; let t = 0; for (let i = 0; i < 13; i++) t += +s[i] * (i % 2 ? 3 : 1); return t % 10 === 0; }
function to13(s10){ if (!isbn10ok(s10)) return ''; const b = '978' + s10.slice(0, 9); let t = 0; for (let i = 0; i < 12; i++) t += +b[i] * (i % 2 ? 3 : 1); return b + ((10 - t % 10) % 10); }
const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const normTitle = s => norm(String(s || '').split(/[:(]/)[0]).replace(/^(the|a|an) /, '');
function findDupes(L, w, ed, skipWork){
  const out = [], t = normTitle(w.title), au = new Set(w.authors.map(norm).filter(Boolean));
  const i13 = ed.isbn13 || to13(ed.isbn10);
  for (const x of L.works) {
    if (x.id === skipWork) continue;
    const eds = L.editions.filter(z => z.workId === x.id);
    let why = '';
    if (i13 && eds.some(z => (z.isbn13 || to13(z.isbn10)) === i13)) why = 'Same ISBN';
    else if (ed.ids.goodreads && eds.some(z => z.ids.goodreads === ed.ids.goodreads)) why = 'Same Goodreads ID';
    else if (ed.ids.storygraph && eds.some(z => z.ids.storygraph === ed.ids.storygraph)) why = 'Same StoryGraph ID';
    else if (t && normTitle(x.title) === t) { const xa = x.authors.map(norm).filter(Boolean); if (!au.size || !xa.length || xa.some(a => au.has(a))) why = 'Same title and author'; }
    if (why) out.push({work:x, why});
  }
  return out;
}

/* ---------- ingest: the one way records enter a library (manual entry, demo, future CSV) ---------- */
/* rec = {title, authors[], genre, genres2[], series:{name,pos}, edition:{format,pages,audioMin,isbn10,isbn13,pubYear,edition,ids,coverId},
          readings:[{status, format, finished, abandoned, rating, pagesRead, fullPages, audioDone, fullAudio, listenMin, reread}], source} */
function sanitizeWork(w){
  const authors = (Array.isArray(w.authors) ? w.authors : [w.authors]).map(a => str(a, 120)).filter(Boolean).slice(0, 12);
  const s = w.series && typeof w.series === 'object' && str(w.series.name, 120) ? {name:str(w.series.name, 120), pos:(() => { const p = +w.series.pos; return isFinite(p) && p >= 0 && p <= 999 && w.series.pos !== '' && w.series.pos != null ? p : null; })()} : null;
  return {id:str(w.id, 60) || uid('w'), title:str(w.title, 200), authors, genre:str(w.genre, 40), genres2:(Array.isArray(w.genres2) ? w.genres2 : []).map(g => str(g, 40)).filter(Boolean).slice(0, 8),
    series:s, ids:cleanIds(w.ids), source:cleanSource(w.source), prov:cleanProv(w.prov), meta:cleanMeta(w.meta), genreSug:cleanSug(w.genreSug),
    createdAt:+w.createdAt || Date.now(), updatedAt:+w.updatedAt || Date.now()};
}
/* provenance: where a value came from (user, an import, a metadata provider, an estimate), how it was
   matched, when, and whether the reader confirmed it. Enrichment only fills empty fields and never
   replaces a value whose source is the reader. */
function cleanProv(o){
  const out = {};
  if (o && typeof o === 'object') for (const k of Object.keys(o).slice(0, 24)) { const p = o[k]; if (!p || typeof p !== 'object') continue; const src = str(p.src, 30); if (!src) continue;
    out[str(k, 24)] = {src, how:str(p.how, 30), id:str(p.id, 80), at:+p.at || 0, ok:p.ok === true}; }
  return out;
}
function cleanMeta(m){
  const out = {};
  if (!m || typeof m !== 'object') return out;
  if (str(m.subtitle, 200)) out.subtitle = str(m.subtitle, 200);
  const fy = int(m.firstYear, 0, today().y + 2); if (fy != null) out.firstYear = fy;
  if (Array.isArray(m.subjects)) out.subjects = m.subjects.slice(0, 40).map(x => str(String(x), 80)).filter(Boolean);
  if (Array.isArray(m.olSeries)) out.olSeries = m.olSeries.slice(0, 6).map(x => str(String(x), 120)).filter(Boolean);
  return out;
}
function cleanSug(g){ return g && typeof g === 'object' && str(g.value, 40) ? {value:str(g.value, 40), terms:(Array.isArray(g.terms) ? g.terms : []).slice(0, 8).map(x => str(String(x), 80)), src:str(g.src, 30), at:+g.at || 0} : null; }
const BINDINGS = {hardcover:'Hardcover', paperback:'Paperback', ebook:'Ebook', audiobook:'Audiobook', other:'Other format'};
function cleanIds(o){ const out = {}; if (o && typeof o === 'object') for (const k of Object.keys(o).slice(0, 12)) { const v = str(o[k], 80); if (v) out[str(k, 30)] = v; } return {goodreads:'', storygraph:'', ...out}; }
function cleanSource(s){
  if (!s || typeof s !== 'object') return {platform:'manual'};
  const out = {platform:str(s.platform, 30) || 'manual'};
  if (s.importedAt) out.importedAt = str(String(s.importedAt), 40);
  if (s.externalId) out.externalId = str(String(s.externalId), 80);
  if (s.importId) out.importId = str(String(s.importId), 40);
  if (s.rowKey) out.rowKey = str(String(s.rowKey), 120);
  if (s.fp) out.fp = str(String(s.fp), 40);
  if (s.raw && typeof s.raw === 'object') { out.raw = {}; for (const k of Object.keys(s.raw).slice(0, 80)) out.raw[str(k, 60)] = str(String(s.raw[k] ?? ''), 4000); }
  return out;
}
function sanitizeEdition(x, workId){
  const f = FM[x.format] ? x.format : 'unknown';
  const i10 = isbnDigits(x.isbn10), i13 = isbnDigits(x.isbn13);
  return {id:str(x.id, 60) || uid('e'), workId, format:f, pages:int(x.pages, 1, 20000), audioMin:int(x.audioMin, 1, 12000),
    isbn10:isbn10ok(i10) ? i10 : '', isbn13:isbn13ok(i13) ? i13 : '', pubYear:int(x.pubYear, 0, today().y + 2), edition:str(x.edition, 120),
    ids:cleanIds(x.ids), coverId:str(x.coverId, 60) || null, source:cleanSource(x.source), createdAt:+x.createdAt || Date.now(),
    binding:BINDINGS[x.binding] ? x.binding : '', publisher:str(x.publisher, 120), lang:str(x.lang, 12),
    pagesEst:x.pagesEst && typeof x.pagesEst === 'object' && int(x.pagesEst.value, 1, 20000) ? {value:int(x.pagesEst.value, 1, 20000), basis:str(x.pagesEst.basis, 160), src:str(x.pagesEst.src, 30), at:+x.pagesEst.at || 0} : null,
    coverUrl:/^https:\/\/[^\s"'<>]{4,400}$/.test(String(x.coverUrl || '')) ? String(x.coverUrl) : '',
    lookup:x.lookup && typeof x.lookup === 'object' && str(x.lookup.res, 20) ? {res:str(x.lookup.res, 20), at:+x.lookup.at || 0, src:str(x.lookup.src, 30), note:str(x.lookup.note, 160)} : null,
    prov:cleanProv(x.prov)};
}
function sanitizeReading(r, workId, editionId){
  const status = ST[r.status] ? r.status : 'completed', format = FM[r.format] ? r.format : 'unknown';
  const out = {id:str(r.id, 60) || uid('r'), workId, editionId, status, format,
    finished:status === 'completed' ? cleanDate(r.finished) : null, abandoned:status === 'dnf' ? cleanDate(r.abandoned) : null,
    rating:cleanRating(r.rating), reread:!!r.reread,
    pagesRead:null, fullPages:null, audioDone:null, fullAudio:null, listenMin:null,
    started:status === 'want' ? null : cleanDate(r.started), prov:cleanProv(r.prov),
    source:cleanSource(r.source), extra:{}, createdAt:+r.createdAt || Date.now(), updatedAt:+r.updatedAt || Date.now()};
  if (status === 'completed' || status === 'dnf') {
    if (PRINT(format)) { out.fullPages = status === 'completed' && r.fullPages === true ? true : null; out.pagesRead = int(r.pagesRead, 0, 20000); }
    if (AUDIO(format)) { out.fullAudio = status === 'completed' && r.fullAudio === true ? true : null; out.audioDone = int(r.audioDone, 0, 12000); }
  }
  if (AUDIO(format) && status !== 'want') out.listenMin = int(r.listenMin, 1, 12000);
  if (r.extra && typeof r.extra === 'object') for (const k of Object.keys(r.extra).slice(0, 40)) { const v = r.extra[k]; out.extra[str(k, 40)] = Array.isArray(v) ? v.slice(0, 40).map(x => str(String(x), 200)) : str(String(v ?? ''), 4000); }
  return out;
}
/* full pages/audio confirmed: the figure read equals the edition's, and nothing is inferred beyond that */
function settle(r, ed){
  if (r.fullPages && ed.pages) r.pagesRead = ed.pages;
  if (r.fullAudio && ed.audioMin) r.audioDone = ed.audioMin;
  if (r.pagesRead != null && ed.pages && r.pagesRead > ed.pages) r.pagesRead = ed.pages;
  if (r.audioDone != null && ed.audioMin && r.audioDone > ed.audioMin) r.audioDone = ed.audioMin;
  return r;
}
function ingest(L, rec){
  const w = sanitizeWork(rec); L.works.push(w);
  const ed = sanitizeEdition({...(rec.edition || {}), source:rec.source}, w.id); L.editions.push(ed);
  (rec.readings && rec.readings.length ? rec.readings : [{}]).forEach((r, i) => {
    const rd = settle(sanitizeReading({format:ed.format, ...r, source:rec.source}, w.id, ed.id), ed);
    rd.createdAt = w.createdAt + i; L.readings.push(rd);
  });
  return w;
}
/* restore or load: sanitize every record and keep only consistent references */
function sanitizeLib(src){
  const L = blankLib(), rep = {dropped:0};
  if (!src || typeof src !== 'object') return {L, rep};
  const works = Array.isArray(src.works) ? src.works : [], eds = Array.isArray(src.editions) ? src.editions : [], rds = Array.isArray(src.readings) ? src.readings : [];
  const wid = new Set();
  for (const w of works) { if (!w || typeof w !== 'object') { rep.dropped++; continue; } const x = sanitizeWork(w); if (!x.title || wid.has(x.id)) { rep.dropped++; continue; } wid.add(x.id); L.works.push(x); }
  const eid = new Map();
  for (const z of eds) { if (!z || !wid.has(z.workId) || eid.has(z.id)) { rep.dropped++; continue; } const x = sanitizeEdition(z, z.workId); eid.set(x.id, x); L.editions.push(x); }
  const rid = new Set();
  for (const r of rds) { if (!r || !wid.has(r.workId) || !eid.has(r.editionId) || eid.get(r.editionId).workId !== r.workId || rid.has(r.id)) { rep.dropped++; continue; } const x = settle(sanitizeReading(r, r.workId, r.editionId), eid.get(r.editionId)); rid.add(x.id); L.readings.push(x); }
  /* a work must keep at least one reading */
  const has = new Set(L.readings.map(r => r.workId));
  L.works.filter(w => !has.has(w.id)).forEach(w => { const ed = L.editions.find(z => z.workId === w.id); if (ed) L.readings.push(sanitizeReading({status:'want', format:ed.format}, w.id, ed.id)); else { rep.dropped++; L.works.splice(L.works.indexOf(w), 1); } });
  L.imports = (Array.isArray(src.imports) ? src.imports : []).slice(-60).map(cleanImport).filter(Boolean);
  return {L, rep};
}

/* ---------- the demo shelf: fictional books and authors, built fresh in memory, never saved ---------- */
function buildDemo(){
  const L = blankLib(), S = {platform:'demo'};
  let t = Date.UTC(2026, 0, 2);
  const B = (title, authors, genre, edition, readings, more = {}) => { const w = ingest(L, {title, authors, genre, edition, readings, source:S, createdAt:(t += 86400000 * 9), ...more}); return w; };
  B('The Lantern Keeper’s Daughter', ['Mara Ellison'], 'Literary fiction', {format:'physical', pages:384, pubYear:2024}, [{status:'completed', finished:{y:2026, m:3, d:14}, rating:4.5, fullPages:true}]);
  B('Salt & Static', ['Theo Vance'], 'Science fiction', {format:'audiobook', audioMin:680}, [{status:'completed', finished:{y:2026, m:1}, rating:4.25, fullAudio:true, listenMin:455}]);
  B('A Quiet Kind of Murder', ['Priya Nandakumar'], 'Mystery', {format:'ebook', pages:312}, [{status:'completed', finished:{y:2025, m:11, d:2}, rating:4, fullPages:true}], {series:{name:'The Fenwick Files', pos:1}});
  B('Low Tide at Fenwick', ['Priya Nandakumar'], 'Mystery', {format:'ebook', pages:296}, [{status:'completed', finished:{y:2026, m:7, d:19}, rating:3.75, fullPages:true}], {series:{name:'The Fenwick Files', pos:2}});
  B('Orchard Hours', ['Celeste Bramwell'], 'Romance', {format:'physical', pages:298}, [{status:'completed'}]);
  B('Ninety Miles of Weather', ['Jonah Reyes'], 'Travel writing', {format:'physical', pages:420}, [{status:'dnf', abandoned:{y:2026, m:5}, pagesRead:140}], {genres2:['Nonfiction']});
  B('The Glass Cartographer', ['Ines Okafor'], 'Fantasy', {format:'mixed', pages:512, audioMin:1120}, [{status:'reading'}], {series:{name:'Winterlight', pos:2}});
  B('Every Small Hour', ['Lena Hartwell'], '', {format:'unknown'}, [{status:'want'}]);
  B('Bright Ruin', ['Callum Achebe-Price', 'Sofie Lindqvist'], 'Thriller', {format:'audiobook', audioMin:530}, [{status:'completed', finished:{y:2026, m:9, d:3}, rating:3.5, fullAudio:true}]);
  B('The Small Gods of Kitchen Tables', ['Ada Moreno'], 'Essays', {format:'ebook', pages:224}, [{status:'completed', finished:{y:2026}, rating:4.75, fullPages:true}], {genres2:['Nonfiction']});
  B('Ferryman', ['Rhys Calloway'], 'Horror', {format:'physical', pages:356}, [{status:'paused'}]);
  B('How to Leave a Party', ['Noor Haddad'], 'Humor', {format:'audiobook', audioMin:390}, [{status:'dnf', audioDone:130, listenMin:95}], {genres2:['Memoir']});
  B('Midsummer Ledger', ['Mara Ellison'], 'Historical fiction', {format:'physical', pages:466}, [{status:'completed', finished:{y:2026, m:8, d:22}, rating:5, fullPages:true}]);
  B('Starling Season', ['Bea Whitcombe'], 'Romance', {format:'ebook', pages:340}, [{status:'completed', finished:{y:2024, m:2, d:10}, rating:3.25, fullPages:true}, {status:'completed', rating:3.5, fullPages:true, reread:true}]);
  B('The Archivist of Lost Winters', ['Ines Okafor'], 'Fantasy', {format:'physical', pages:448}, [{status:'completed', finished:{y:2025, m:12, d:30}, rating:4.5, fullPages:true}], {series:{name:'Winterlight', pos:1}});
  B('Paper Moons', ['Ruth Kowalczyk'], 'Poetry', {format:'physical', pages:96}, [{status:'completed', finished:{y:2026, m:4, d:5}, fullPages:true}]);
  /* a reread in another format: same work, new audiobook edition, separate date, rating and consumption */
  const w = L.works.find(x => x.title === 'A Quiet Kind of Murder'), ed = sanitizeEdition({format:'audiobook', audioMin:545, source:S}, w.id); L.editions.push(ed);
  L.readings.push(settle(sanitizeReading({status:'completed', format:'audiobook', finished:{y:2026, m:6}, rating:4.5, fullAudio:true, listenMin:390, reread:true, source:S, createdAt:t += 86400000}, w.id, ed.id), ed));
  return L;
}

/* ---------- persistence: IndexedDB (records + covers), localStorage fallback, memory as last resort ---------- */
const LS = {mode:'memory', db:null, savedAt:null, err:''};
const idbReq = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
function idbOpen(){
  return new Promise((res, rej) => {
    let r; try { r = indexedDB.open(LIB_IDB, 2); } catch (x) { rej(x); return; }
    r.onupgradeneeded = () => { const db = r.result; ['lib', 'covers', 'cache'].forEach(n => { if (!db.objectStoreNames.contains(n)) db.createObjectStore(n); }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
    setTimeout(() => rej(new Error('timeout')), 4000);
  });
}
const tx = (st, mode = 'readonly') => LS.db.transaction(st, mode).objectStore(st);
async function loadPersonal(){
  try {
    if (!window.indexedDB) throw new Error('none');
    LS.db = await idbOpen(); LS.mode = 'idb';
    const rec = await idbReq(tx('lib').get('personal'));
    const keys = await idbReq(tx('covers').getAllKeys()), vals = await idbReq(tx('covers').getAll());
    keys.forEach((k, i) => { if (typeof vals[i] === 'string') COVERS[k] = vals[i]; });
    LS.savedAt = rec && rec.savedAt || null;
    return rec ? sanitizeLib(rec).L : blankLib();
  } catch {
    LS.db = null;
    try { localStorage.setItem('bookmarked:t', '1'); localStorage.removeItem('bookmarked:t'); LS.mode = 'local'; } catch { LS.mode = 'memory'; return blankLib(); }
    const rec = store.get(LIB_LS);
    if (rec && rec.covers && typeof rec.covers === 'object') Object.keys(rec.covers).forEach(k => { if (typeof rec.covers[k] === 'string' && rec.covers[k].startsWith('data:image/')) COVERS[k] = rec.covers[k]; });
    LS.savedAt = rec && rec.savedAt || null;
    return rec ? sanitizeLib(rec).L : blankLib();
  }
}
let tLib;
function persist(now){ clearTimeout(tLib); if (now) return writeLib(); tLib = setTimeout(writeLib, 250); }
async function writeLib(){
  const rec = {app:'Bookmarked.', kind:'library', schema:LIB_SCHEMA, savedAt:Date.now(), works:MY.works, editions:MY.editions, readings:MY.readings, imports:MY.imports || []};
  LS.err = '';
  try {
    if (LS.mode === 'idb') {
      await idbReq(tx('lib', 'readwrite').put(rec, 'personal'));
      const used = usedCovers(MY), st = tx('covers', 'readwrite'), keys = await idbReq(st.getAllKeys());
      const st2 = tx('covers', 'readwrite');
      for (const k of keys) if (!used.has(k)) st2.delete(k);
      for (const k of used) if (COVERS[k] && !keys.includes(k)) st2.put(COVERS[k], k);
    } else if (LS.mode === 'local') {
      const covers = {}; usedCovers(MY).forEach(k => { if (COVERS[k]) covers[k] = COVERS[k]; });
      if (!store.set(LIB_LS, {...rec, covers}) && !store.set(LIB_LS, rec)) throw new Error('full');
      if (Object.keys(covers).length && JSON.stringify(store.get(LIB_LS).covers || {}) === '{}') LS.err = 'covers';
    } else return saveNote();
    LS.savedAt = rec.savedAt;
  } catch (x) { LS.err = 'write'; }
  saveNote();
}
const usedCovers = L => new Set(L.editions.map(z => z.coverId).filter(Boolean));
function saveNote(){
  const n0 = MY.works.length;
  $('lib-save').textContent = LS.err === 'write' ? 'Couldn’t save the latest change on this device. Back up your library now so nothing is lost.'
    : LS.err === 'covers' ? 'Books are saved, but this browser ran out of room for cover images. Back up to keep them.'
    : LS.mode === 'memory' ? 'This browser view can’t keep your library after you close it. Back up before you leave.'
    : !n0 ? 'Your library saves in this browser, on this device, as you go. It doesn’t sync to your other devices.'
    : `Saved in this browser${LS.savedAt ? ' · ' + new Date(LS.savedAt).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'}) : ''}. It doesn’t sync to other devices, and clearing this browser’s site data would erase it, so keep a backup.`;
  $('lib-save').style.color = LS.err ? 'var(--err)' : '';
  const warn = LS.mode === 'memory' ? '<b>Your library can’t be kept in this browser view.</b>Books you add work normally until you close the page. Use Back up library to save a file you can restore later.'
    : '';
  $('lib-store-note').hidden = !warn || LIBV.src !== 'mine'; $('lib-store-note').innerHTML = warn;
}

/* ---------- covers: validated, resized to fit 600 × 900, re-encoded as JPEG ---------- */
const COVERS = {};
async function processCover(file){
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('Choose a JPEG, PNG, WebP or GIF image.');
  if (file.size > 15 * 1024 * 1024) throw new Error('That image is over 15 MB. Choose a smaller one.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('That file couldn’t be read as an image.')); img.src = url; });
    const w0 = img.naturalWidth, h0 = img.naturalHeight;
    if (w0 < 80 || h0 < 80) throw new Error('That image is too small to use as a cover (under 80 pixels).');
    const k = Math.min(1, 600 / w0, 900 / h0), w = Math.round(w0 * k), h = Math.round(h0 * k);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
    let data = cv.toDataURL('image/jpeg', .85);
    if (data.length > 480000) data = cv.toDataURL('image/jpeg', .7);
    if (!data.startsWith('data:image/jpeg')) throw new Error('This browser couldn’t process the image.');
    return data;
  } finally { URL.revokeObjectURL(url); }
}
const PALS = [['#6B2D2A', '#F3E6D3'], ['#2F4A3A', '#EFE7D6'], ['#C8902E', '#231C14'], ['#2E4057', '#EDE6DA'], ['#E8C9B9', '#3A2620'], ['#A9B79A', '#1F2A1E'], ['#2A2826', '#E9E1D2'], ['#B5573B', '#FBEDE2'], ['#D8D0BF', '#2A2622'], ['#4B3A5A', '#F0E6EE']];
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
function coverHTML(w, coverId){
  if (coverId && COVERS[coverId]) return `<span class="cv"><img src="${e(COVERS[coverId])}" alt=""></span>`;
  const h = hash(w.id + w.title), [bg, ink] = PALS[h % PALS.length];
  return `<span class="cv" aria-hidden="true"><span class="fb v${(h >> 4) % 3}" style="--fbg:${bg};--fin:${ink}"><b>${e(w.title || 'Untitled')}</b><i></i><span>${e(w.authors[0] || '')}</span></span></span>`;
}

/* ---------- derived views of a library ---------- */
const readsOf = (L, wid) => L.readings.filter(r => r.workId === wid);
const edOf = (L, id) => L.editions.find(z => z.id === id);
const workOf = (L, id) => L.works.find(w => w.id === id);
/* order of readings: want-to-read first, then the original reading before rereads, then by date (undated by when added) */
const rkey = r => [r.status === 'want' ? 0 : 1, r.reread ? 1 : 0, dateKey(r.finished || r.abandoned), r.createdAt];
const cmpR = (a, b) => { const x = rkey(a), y = rkey(b); for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
const latest = rs => rs.slice().sort(cmpR).pop();
function coverFor(L, w, r){ const ed = r && edOf(L, r.editionId); if (ed && ed.coverId && COVERS[ed.coverId]) return ed.coverId; const any = L.editions.find(z => z.workId === w.id && z.coverId && COVERS[z.coverId]); return any ? any.coverId : null; }
function counts(L){
  return {books:L.works.length, completed:L.readings.filter(r => r.status === 'completed').length,
    reading:L.readings.filter(r => r.status === 'reading').length, dnf:L.readings.filter(r => r.status === 'dnf').length,
    rereads:L.readings.filter(r => r.reread && r.status !== 'want').length};
}
const starsHTML = r => r == null ? '' : `<span class="stars" aria-label="${r} out of 5 stars"><s style="--p:${r / 5 * 100}%" aria-hidden="true">★★★★★</s>${String(r)}</span>`;
const sttHTML = s => `<span class="stt ${ST[s].cls}">${e(ST[s].short)}</span>`;
const sortTitle = t => norm(t).replace(/^(the|a|an) /, '');
const surname = a => { const p = norm(a).split(' '); return p[p.length - 1] || ''; };

/* ---------- view state ---------- */
const lp = store.get(LIB_PREF) || {};
const LIBV = {src:lp.src === 'demo' ? 'demo' : 'mine', view:lp.view === 'list' ? 'list' : 'shelf', sort:['added', 'completed', 'title', 'author', 'rating', 'pages'].includes(lp.sort) ? lp.sort : 'added', q:'', f:{status:'', format:'', genre:'', rating:'', year:'', month:'', miss:''}, filtOpen:false};
const saveLibPrefs = () => store.set(LIB_PREF, {src:LIBV.src, view:LIBV.view, sort:LIBV.sort});
let MY = blankLib(), DEMO = null, ready = false;
const LIBA = () => LIBV.src === 'demo' ? (DEMO || (DEMO = buildDemo())) : MY;
const RO = () => LIBV.src === 'demo';

function matchReading(L, r){
  const f = LIBV.f;
  if (f.status && r.status !== f.status) return false;
  if (f.format && r.format !== f.format) return false;
  if (f.rating) { const x = r.rating; if (f.rating === 'none' ? x != null : f.rating === 'lt3' ? !(x != null && x < 3) : !(x != null && x >= +f.rating)) return false; }
  if (f.year) { const d = r.finished; if (f.year === 'unknown' ? !(r.status === 'completed' && !d) : !(d && d.y === +f.year)) return false; }
  if (f.month) { const d = r.finished; if (!(d && d.m === +f.month)) return false; }
  return true;
}
function matchWork(w){
  const q = norm(LIBV.q); if (!q) return true;
  return [w.title, ...w.authors, w.series && w.series.name].some(x => norm(x).includes(q));
}
/* missing details: a normal condition, offered as a filter and never as a warning on the shelf */
function missingOf(L, w, r, ed){
  const m = [];
  if (PRINT(r.format) && r.format !== 'unknown' && !ed.pages) m.push('pages');
  if (!coverFor(L, w, r)) m.push('cover');
  if (!ed.isbn13 && !ed.isbn10 && !ed.ids.openlibrary) m.push('edition');
  if (!w.genre) m.push('genre');
  return m;
}
function matchMissing(L, w, r, ed){ const k = LIBV.f.miss; return !k || (k === 'any' ? missingOf(L, w, r, ed).some(x => x !== 'genre') : missingOf(L, w, r, ed).includes(k)); }
function matchGenre(w){ const g = LIBV.f.genre; return !g || w.genre === g || w.genres2.includes(g); }
/* filtering only selects what is shown; it never changes a record */
function results(){
  const L = LIBA(), rows = [];
  for (const w of L.works) {
    if (!matchWork(w) || !matchGenre(w)) continue;
    for (const r of readsOf(L, w.id)) { const ed = edOf(L, r.editionId); if (matchReading(L, r) && matchMissing(L, w, r, ed)) rows.push({w, r, ed}); }
  }
  const S = LIBV.sort, by = {
    added:(a, b) => b.r.createdAt - a.r.createdAt,
    completed:(a, b) => dateKey(b.r.finished) - dateKey(a.r.finished) || b.r.createdAt - a.r.createdAt,
    title:(a, b) => sortTitle(a.w.title).localeCompare(sortTitle(b.w.title)) || cmpR(a.r, b.r),
    author:(a, b) => surname(a.w.authors[0]).localeCompare(surname(b.w.authors[0])) || (!a.w.authors[0]) - (!b.w.authors[0]) || sortTitle(a.w.title).localeCompare(sortTitle(b.w.title)),
    rating:(a, b) => (b.r.rating ?? -1) - (a.r.rating ?? -1) || sortTitle(a.w.title).localeCompare(sortTitle(b.w.title)),
    pages:(a, b) => (b.ed.pages ?? -1) - (a.ed.pages ?? -1) || sortTitle(a.w.title).localeCompare(sortTitle(b.w.title))
  };
  if (S === 'author') rows.sort((a, b) => (!a.w.authors[0]) - (!b.w.authors[0]) || by.author(a, b)); else rows.sort(by[S]);
  return rows;
}
/* shelf: one card per book, in the order of its first matching reading, showing its latest matching reading */
function shelfItems(rows){
  const m = new Map();
  for (const x of rows) { const o = m.get(x.w.id); if (!o) m.set(x.w.id, {w:x.w, rs:[x.r]}); else o.rs.push(x.r); }
  return [...m.values()].map(o => ({w:o.w, r:latest(o.rs)}));
}

function fillFilterOptions(){
  const L = LIBA(), keep = (id, opts) => { const el = $(id), v = el.value; el.innerHTML = opts.map(([val, lab]) => `<option value="${e(val)}">${e(lab)}</option>`).join(''); el.value = opts.some(o => o[0] === v) ? v : ''; LIBV.f[id.slice(3)] = el.value; };
  keep('lf-status', [['', 'Any status'], ...STATUSES.map(s => [s.id, s.label])]);
  keep('lf-format', [['', 'Any format'], ...LFORMATS.map(f => [f.id, f.label])]);
  const genres = [...new Set(L.works.flatMap(w => [w.genre, ...w.genres2]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  keep('lf-genre', [['', 'Any genre'], ...genres.map(g => [g, g])]);
  keep('lf-rating', [['', 'Any rating'], ['5', '5 stars'], ['4', '4 stars and up'], ['3', '3 stars and up'], ['lt3', 'Below 3 stars'], ['none', 'Unrated']]);
  const years = [...new Set(L.readings.map(r => r.finished && r.finished.y).filter(Boolean))].sort((a, b) => b - a);
  keep('lf-year', [['', 'Any year'], ...years.map(y => [String(y), String(y)]), ['unknown', 'Date unknown']]);
  keep('lf-month', [['', 'Any month'], ...MONTHS.map((m, i) => [String(i + 1), m])]);
  keep('lf-miss', [['', 'Show everything'], ['any', 'Page count, cover or edition'], ['pages', 'Page count unknown'], ['cover', 'No cover'], ['edition', 'Edition unknown'], ['genre', 'Genre unknown']]);
  $('lib-genres').innerHTML = [...new Set([...genres, 'Fantasy', 'Literary fiction', 'Mystery', 'Romance', 'Science fiction', 'Thriller', 'Historical fiction', 'Horror', 'Nonfiction', 'Memoir', 'Poetry', 'Young adult'])].map(g => `<option value="${e(g)}">`).join('');
}

function drawLib(){
  if (!ready) return;
  const L = LIBA(), ro = RO(), c = counts(L);
  $('ls-mine').setAttribute('aria-pressed', !ro); $('ls-demo').setAttribute('aria-pressed', ro);
  $('lib-h').textContent = ro ? 'Demo shelf' : 'My Library';
  $('lib-lede').textContent = ro ? 'Alex Morgan’s shelf: sixteen made-up books that show every status, format, partial date, quarter-star rating and reread the library handles.' : 'The books behind your recaps. Add what you’ve read, keep it tidy, and it stays ready for the recaps to come.';
  $('lib-demo-note').hidden = !ro; $('lib-add').hidden = $('lib-imp').hidden = ro; $('lib-enr').hidden = ro || !MY.works.length;
  $('lib-hist').hidden = ro || !(MY.imports || []).length; drawEnrPill();
  $('lib-backup').hidden = $('lib-restore').hidden = ro; $('lib-save').hidden = ro;
  saveNote();
  const C = [['books', c.books, pl(c.books, 'book', 'books')], ['completed', c.completed, 'completed ' + pl(c.completed, 'read', 'reads')], ['reading', c.reading, 'reading now'], ['dnf', c.dnf, 'did not finish'], ['rereads', c.rereads, pl(c.rereads, 'reread', 'rereads')]];
  $('lib-counts').innerHTML = C.map(([k, v, lab]) => `<div><dt>${e(lab)}</dt><dd>${v}</dd></div>`).join('');
  const empty = !L.works.length;
  $('lib-counts').hidden = $('lib-body').hidden = empty; $('lib-empty').hidden = !empty;
  if (empty) {
    $('lib-empty').innerHTML = `<b>Your shelf is ready for its first book.</b><p>Add books as you finish them, or bring in the reading history you already keep elsewhere. The library is optional: you can still create a recap by typing your numbers in, without adding a single book here.</p><div class="acts-row" style="justify-content:center;margin-top:6px"><button class="btn pri" data-lx="add">+ Add your first book</button><button class="btn" data-lx="import">Import from Goodreads or StoryGraph</button><button class="btn" data-lx="demo">Browse the demo shelf</button><button class="btn" data-lx="restore">Restore a backup</button></div>`;
    return;
  }
  const fc = Object.values(LIBV.f).filter(Boolean).length;
  $('lib-fcount').hidden = !fc; $('lib-fcount').textContent = fc;
  $('lib-fbtn').setAttribute('aria-expanded', LIBV.filtOpen); $('lib-filt').hidden = !LIBV.filtOpen;
  $('lv-shelf').setAttribute('aria-pressed', LIBV.view === 'shelf'); $('lv-list').setAttribute('aria-pressed', LIBV.view === 'list');
  $('lib-sort').value = LIBV.sort;
  const rows = results(), items = shelfItems(rows), any = fc || LIBV.q.trim();
  const nb = items.length, nr = rows.length;
  $('lib-res').textContent = !nr ? (any ? 'No books match.' : '') : LIBV.view === 'shelf' ? `${nb} ${pl(nb, 'book', 'books')}${any ? ` of ${L.works.length}` : ''}` : `${nr} ${pl(nr, 'reading', 'readings')} across ${nb} ${pl(nb, 'book', 'books')}`;
  $('lib-clear').hidden = !any;
  $('lib-shelf').hidden = LIBV.view !== 'shelf'; $('lib-list').hidden = LIBV.view !== 'list';
  if (!nr) {
    $('lib-shelf').hidden = $('lib-list').hidden = true;
    $('lib-empty').hidden = false;
    $('lib-empty').innerHTML = `<b>Nothing on this shelf matches.</b><p>${LIBV.q.trim() ? `No title, author or series contains “${e(LIBV.q.trim())}”${fc ? ' with these filters' : ''}.` : 'No reading matches every filter you’ve chosen.'} Your books are all still here.</p><div class="acts-row" style="justify-content:center;margin-top:6px"><button class="btn" data-lx="clear">Clear search and filters</button></div>`;
    return;
  }
  if (LIBV.view === 'shelf') {
    $('lib-shelf').innerHTML = items.map(({w, r}) => {
      const n0 = readsOf(L, w.id).filter(x => x.status !== 'want').length;
      return `<button class="bk" data-w="${e(w.id)}" data-r="${e(r.id)}" aria-label="${e(w.title)}${w.authors[0] ? ' by ' + e(w.authors[0]) : ''}, ${e(ST[r.status].label)}${r.rating != null ? ', rated ' + r.rating : ''}">${coverHTML(w, coverFor(L, w, r))}<b class="t">${e(w.title)}</b><span class="a">${e(w.authors.join(', ') || 'Author unknown')}</span><span class="mt">${sttHTML(r.status)}${starsHTML(r.rating)}${n0 > 1 ? `<span class="tagx">Read ${n0}×</span>` : ''}</span></button>`;
    }).join('');
  } else {
    $('lib-rows').innerHTML = rows.map(({w, r, ed}) => {
      const len = PRINT(r.format) && ed.pages ? `${n(ed.pages)} pp` : PRINT(r.format) && ed.pagesEst && r.format !== 'audiobook' ? `<span class="unk" title="Typical page count, not confirmed for your edition">~${n(ed.pagesEst.value)} pp est.</span>` : '', alen = AUDIO(r.format) && ed.audioMin ? fmtMin(ed.audioMin) : '';
      const miss = !ro && missingOf(L, w, r, ed).some(x => x === 'pages' || x === 'cover');
      const sub = [w.series && `${w.series.name}${w.series.pos != null ? ' #' + w.series.pos : ''}`, r.reread && 'Reread'].filter(Boolean).join(' · ');
      return `<tr data-w="${e(w.id)}" data-r="${e(r.id)}"><td class="th" data-l="Cover">${coverHTML(w, coverFor(L, w, r))}</td><td class="ti" data-l="Title"><b>${e(w.title)}</b>${sub ? `<small>${e(sub)}</small>` : ''}</td><td data-l="Author">${e(w.authors.join(', ')) || '<span class="unk">Unknown</span>'}</td><td data-l="Genre">${e(w.genre)}</td><td data-l="Status">${sttHTML(r.status)}</td><td data-l="Format">${e(FM[r.format].label)}</td><td class="num" data-l="Length">${[len, alen].filter(Boolean).join(' · ') || (PRINT(r.format) && r.format !== 'unknown' && !ro ? '<span class="unk">Pages unknown</span>' : '')}</td><td class="num" data-l="Finished">${r.status === 'completed' ? (r.finished ? e(fmtDate(r.finished)) : '<span class="unk">Date unknown</span>') : r.status === 'dnf' && r.abandoned ? 'Stopped ' + e(fmtDate(r.abandoned)) : ''}</td><td data-l="Rating">${starsHTML(r.rating)}</td><td class="rx" data-l="">${ro ? '<button type="button" data-act="open">View</button>' : `${miss ? '<button type="button" data-act="find">Find details</button>' : ''}<button type="button" data-act="open">Edit</button><button type="button" data-act="del">Delete</button>`}</td></tr>`;
    }).join('');
  }
}
function setSrc(s){ LIBV.src = s; LIBV.q = ''; $('lib-q').value = ''; Object.keys(LIBV.f).forEach(k => LIBV.f[k] = ''); fillFilterOptions(); saveLibPrefs(); drawLib(); }
function clearFilters(){ LIBV.q = ''; $('lib-q').value = ''; Object.keys(LIBV.f).forEach(k => { LIBV.f[k] = ''; $('lf-' + k).value = ''; }); drawLib(); }

/* =====================================================================
   17. BOOK PANEL — add, edit, add reread, delete. One form; the model stays behind it.
   ===================================================================== */
const ED = {mode:'new', wid:null, rid:null, cover:null /* {act:'set', data} | {act:'remove'} */, last:{status:'completed', format:'physical'}};
const opt = (v, l) => `<option value="${e(v)}">${e(l)}</option>`;
$('b-status').innerHTML = STATUSES.map(s => `<label><input type="radio" name="b-status" value="${s.id}">${e(s.label)}</label>`).join('');
$('b-format').innerHTML = LFORMATS.map(f => opt(f.id, f.label)).join('');
['b-fm', 'b-am'].forEach(id => $(id).innerHTML = opt('', 'Month') + MONTHS.map((m, i) => opt(String(i + 1), m)).join(''));
$('b-rating').innerHTML = opt('', 'Unrated') + Array.from({length:20}, (_, i) => 5 - i * .25).map(v => opt(String(v), `${'★'.repeat(Math.floor(v))}${v % 1 ? ' ' + ({.25:'¼', .5:'½', .75:'¾'})[v % 1] : ''}  ${v}`)).join('');
const V = id => $(id).value.trim();
const setV = (id, v) => { $(id).value = v == null ? '' : String(v); };
const status = () => (document.querySelector('input[name=b-status]:checked') || {}).value || 'completed';
function setDate(p, d){ setV(`b-${p}y`, d && d.y); setV(`b-${p}m`, d && d.m); setV(`b-${p}d`, d && d.d); }
function setDur(p, m){ setV(`b-${p}h`, m == null ? '' : Math.floor(m / 60)); setV(`b-${p}m`, m == null ? '' : m % 60); }

function fillPanel(w, ed, r){
  setV('b-title', w ? w.title : ''); setV('b-author', w ? w.authors[0] || '' : ''); setV('b-more-auth', w ? w.authors.slice(1).join(', ') : '');
  setV('b-genre', w && w.genre); setV('b-genre2', w ? w.genres2.join(', ') : ''); setV('b-series', w && w.series ? w.series.name : ''); setV('b-spos', w && w.series ? w.series.pos : '');
  const st = r ? r.status : ED.last.status, fm = r ? r.format : ed ? ed.format : ED.last.format;
  document.querySelectorAll('input[name=b-status]').forEach(x => x.checked = x.value === st);
  $('b-format').value = fm; setV('b-rating', r && r.rating);
  setDate('f', r && r.finished); setDate('a', r && r.abandoned);
  setV('b-pages', ed && ed.pages); setV('b-pread', r && !r.fullPages ? r.pagesRead : '');
  $('b-pfull').checked = r ? !!r.fullPages : st === 'completed';
  setDur('al', ed && ed.audioMin); $('b-afull').checked = r ? !!r.fullAudio : st === 'completed';
  setDur('ad', r && !r.fullAudio ? r.audioDone : null); setDur('ls', r && r.listenMin);
  setV('b-pub', ed && ed.pubYear); setV('b-ed', ed && ed.edition); setV('b-i10', ed && ed.isbn10); setV('b-i13', ed && ed.isbn13);
  setV('b-gr', ed && ed.ids.goodreads); setV('b-sg', ed && ed.ids.storygraph);
  ED.cover = null;
  document.querySelectorAll('#bk .err').forEach(p => p.textContent = ''); document.querySelectorAll('#bk [aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
  $('bk-err').hidden = true;
  panelVis(); drawCoverPrev();
}
function panelVis(){
  const st = status(), fm = $('b-format').value, done = st === 'completed', part = done || st === 'dnf';
  $('w-fin').hidden = !done; $('w-ab').hidden = st !== 'dnf';
  const pr = PRINT(fm), au = AUDIO(fm);
  $('w-pages').hidden = !pr; $('w-pfull').hidden = !(pr && done);
  $('w-pread').hidden = !(pr && part) || (done && $('b-pfull').checked);
  $('w-alen').hidden = !au; $('w-afull').hidden = !(au && done);
  $('w-adone').hidden = !(au && part) || (done && $('b-afull').checked);
  $('w-lis').hidden = !au || st === 'want';
  const pg = V('b-pages'); $('t-pfull').textContent = pg && /^\d+$/.test(pg) ? `I read the whole edition (${n(+pg)} pages)` : 'I read the whole edition';
  $('l-adone').firstChild.textContent = st === 'dnf' ? 'Audiobook content you got through' : 'Audiobook content you heard';
}
function currentCoverId(){ const w = ED.wid && workOf(MY, ED.wid), r = ED.rid && MY.readings.find(x => x.id === ED.rid); return w ? (r ? (edOf(MY, r.editionId) || {}).coverId : coverFor(MY, w, latest(readsOf(MY, w.id)))) : null; }
function drawCoverPrev(){
  const L = ED.mode === 'view' ? LIBA() : MY;
  const w = {id:ED.wid || 'new', title:V('b-title') || 'Untitled', authors:[V('b-author')]};
  let id = null;
  if (ED.cover && ED.cover.act === 'set') { COVERS.__pending = ED.cover.data; id = '__pending'; }
  else if (!(ED.cover && ED.cover.act === 'remove')) id = ED.mode === 'view' ? coverFor(L, workOf(L, ED.wid), L.readings.find(x => x.id === ED.rid)) : currentCoverId();
  $('b-cvprev').innerHTML = coverHTML(w, id);
  $('b-cvdel').hidden = !id;
  $('b-cvpick').textContent = id ? 'Replace cover' : 'Upload cover';
}

function openPanel(mode, wid, rid){
  ED.mode = mode; ED.wid = wid || null; ED.rid = rid || null;
  const L = mode === 'view' ? LIBA() : MY, w = wid && workOf(L, wid);
  const rs = w ? readsOf(L, w.id).sort(cmpR) : [];
  let r = rid && rs.find(x => x.id === rid); if (w && !r && mode !== 'reread') { r = latest(rs); ED.rid = r && r.id; }
  const ed = r ? edOf(L, r.editionId) : w ? edOf(L, latest(rs).editionId) : null;
  $('bk-kick').textContent = mode === 'new' ? 'New book' : mode === 'reread' ? 'New reading' : mode === 'view' ? 'Demo shelf · fictional' : rs.length > 1 ? `Reading ${rs.indexOf(r) + 1} of ${rs.length}` : 'Edit book';
  $('bk-h').textContent = mode === 'new' ? 'Add a book' : w.title;
  fillPanel(w, ed, mode === 'reread' ? null : r);
  ED.meta = null; findSetup(mode); provNotes(mode === 'view' || mode === 'reread' ? null : w, mode === 'reread' ? null : ed);
  if (mode === 'reread') {
    document.querySelectorAll('input[name=b-status]').forEach(x => x.checked = x.value === 'completed');
    $('b-pfull').checked = $('b-afull').checked = true; ['f', 'a'].forEach(p => setDate(p, null)); panelVis();
  }
  $('bk-histw').hidden = !w || rs.length < 2 && mode !== 'reread';
  if (w) $('bk-hist').innerHTML = rs.map((x, i) => `<button type="button" data-hr="${e(x.id)}" aria-current="${x.id === ED.rid && mode !== 'reread'}"><span>${e(i === 0 && !x.reread ? 'First reading' : x.reread ? 'Reread' : 'Reading')} · ${e(FM[x.format].label)}</span>${starsHTML(x.rating) || '<span></span>'}<small>${e(ST[x.status].label)}${x.status === 'completed' ? ' · ' + (x.finished ? fmtDate(x.finished) : 'date unknown') : ''}</small></button>`).join('') + (mode === 'reread' ? `<button type="button" aria-current="true"><span>New reread</span><span></span><small>Not saved yet</small></button>` : '');
  const ro = mode === 'view';
  $('bk-fs').disabled = ro; $('b-cvpick').hidden = ro; if (ro) $('b-cvdel').hidden = true;
  $('bk-save').hidden = ro; $('bk-another').hidden = mode !== 'new';
  $('bk-reread').hidden = mode !== 'edit'; $('bk-delw').hidden = mode !== 'edit'; $('bk-delr').hidden = !(mode === 'edit' && rs.length > 1);
  $('bk-save').textContent = mode === 'new' ? 'Save' : mode === 'reread' ? 'Save reread' : 'Save changes';
  $('bk-more').open = ro || (mode !== 'new' && !!(ed && (ed.pages || ed.audioMin || ed.coverId) || w && (w.genre || w.series)));
  if (!$('bk').open) $('bk').showModal();
  $('bk').querySelector('.pnl-b').scrollTop = 0;
  if (!ro) setTimeout(() => (mode === 'new' ? (FIND.step === 'search' ? $('bf-q') : $('b-title')) : mode === 'reread' ? document.querySelector('input[name=b-status]:checked') : $('b-title')).focus(), 30);
}

/* read, validate and normalize the panel; every error names its field */
function readPanel(){
  const err = {}, st = status(), fm = $('b-format').value, done = st === 'completed', part = done || st === 'dnf';
  const title = V('b-title'); if (!title) err.title = 'Add a title to save this book.';
  const num = (id, k, lo, hi, msg) => { const v = V(id); if (!v) return null; if (!/^\d+$/.test(v) || +v < lo || +v > hi) { err[k] = msg; return null; } return +v; };
  const dur = (p, k, label) => { const h = V(`b-${p}h`), m = V(`b-${p}m`); if (!h && !m) return null;
    if ((h && !/^\d+$/.test(h)) || (m && !/^\d+$/.test(m)) || +m > 59 || +h > 199) { err[k] = `Enter ${label} as whole hours and minutes (0–59).`; return null; }
    const t = (+h || 0) * 60 + (+m || 0); if (!t) { err[k] = `${label[0].toUpperCase() + label.slice(1)} can’t be zero. Leave it blank if you don’t know.`; return null; } return t; };
  const date = (p, k, label) => { const y = V(`b-${p}y`), m = V(`b-${p}m`), d = V(`b-${p}d`); if (!y && !m && !d) return null;
    if (!y) { err[k] = `Add the year ${label}. Leave every part blank if you don’t know it.`; return null; }
    if (!/^\d{4}$/.test(y) || +y < 1000) { err[k] = 'Enter a four-digit year.'; return null; }
    if (d && !m) { err[k] = 'Choose the month too, or leave the day blank.'; return null; }
    if (d && (!/^\d{1,2}$/.test(d) || +d < 1 || +d > dim(+y, +m))) { err[k] = `${MONTHS[m - 1]} ${y} doesn’t have a day ${d}.`; return null; }
    const out = {y:+y, m:m ? +m : null, d:d ? +d : null}, t = today();
    if (out.y > t.y || (out.y === t.y && out.m && out.m > t.m) || (out.y === t.y && out.m === t.m && out.d && out.d > t.d)) { err[k] = 'That date is in the future.'; return null; }
    return out; };
  const w = {title, authors:[V('b-author'), ...V('b-more-auth').split(/[,;]/)].map(s => s.trim()).filter(Boolean), genre:V('b-genre'),
    genres2:V('b-genre2').split(/[,;]/).map(s => s.trim()).filter(Boolean).filter((g, i, a) => a.indexOf(g) === i && g !== V('b-genre'))};
  const sp = V('b-spos'); if (sp && !(/^\d{1,3}(\.\d{1,2})?$/.test(sp))) err.spos = 'Use a number, such as 2 or 2.5.';
  w.series = V('b-series') ? {name:V('b-series'), pos:sp && !err.spos ? +sp : null} : null;
  if (!V('b-series') && sp && !err.spos) err.spos = 'Add the series name too.';
  const ed = {format:fm, pages:PRINT(fm) ? num('b-pages', 'pages', 1, 20000, 'Enter a page count between 1 and 20,000.') : null,
    audioMin:AUDIO(fm) ? dur('al', 'alen', 'the audiobook length') : null, pubYear:num('b-pub', 'pub', 0, today().y + 2, 'Enter a year, such as 2019.'),
    edition:V('b-ed'), isbn10:isbnDigits(V('b-i10')), isbn13:isbnDigits(V('b-i13')), ids:{goodreads:V('b-gr'), storygraph:V('b-sg')}};
  if (ed.isbn10 && !isbn10ok(ed.isbn10)) err.i10 = 'That isn’t a valid ISBN-10. Check the digits, or leave it blank.';
  if (ed.isbn13 && !isbn13ok(ed.isbn13)) err.i13 = 'That isn’t a valid ISBN-13. Check the digits, or leave it blank.';
  if (ed.isbn10 && ed.isbn13 && !err.i10 && !err.i13 && to13(ed.isbn10) !== ed.isbn13) err.i13 = 'This ISBN-13 belongs to a different edition than the ISBN-10.';
  const r = {status:st, format:fm, rating:cleanRating(V('b-rating')), finished:done ? date('f', 'fin', 'you finished') : null, abandoned:st === 'dnf' ? date('a', 'ab', 'you stopped') : null,
    fullPages:PRINT(fm) && done && $('b-pfull').checked ? true : null, fullAudio:AUDIO(fm) && done && $('b-afull').checked ? true : null,
    pagesRead:null, audioDone:null, listenMin:AUDIO(fm) && st !== 'want' ? dur('ls', 'lis', 'listening time') : null};
  if (PRINT(fm) && part && !r.fullPages) { r.pagesRead = num('b-pread', 'pread', 0, 20000, 'Enter the pages you read as a whole number.'); if (r.pagesRead != null && ed.pages && r.pagesRead > ed.pages) err.pread = `That’s more than this edition’s ${n(ed.pages)} pages.`; }
  if (AUDIO(fm) && part && !r.fullAudio) { r.audioDone = dur('ad', 'adone', 'the content you heard'); if (r.audioDone != null && ed.audioMin && r.audioDone > ed.audioMin) err.adone = `That’s longer than the ${fmtMin(ed.audioMin)} audiobook.`; }
  /* "read the whole thing" is kept even while the length is unknown: pages read stay unknown until the
     edition's page count is known (typed, imported or looked up), then follow it. The box stays visible. */
  return {err, w, ed, r};
}
function showPanelErrors(err){
  const map = {title:['b-title'], fin:['b-fy', 'b-fm', 'b-fd'], ab:['b-ay', 'b-am', 'b-ad'], pages:['b-pages'], pread:['b-pread'], alen:['b-alh', 'b-alm'], adone:['b-adh', 'b-adm'], lis:['b-lsh', 'b-lsm'], spos:['b-spos'], pub:['b-pub'], i10:['b-i10'], i13:['b-i13']};
  document.querySelectorAll('#bk .err').forEach(p => { if (p.id !== 'e-b-cover') p.textContent = ''; }); document.querySelectorAll('#bk [aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
  const ks = Object.keys(err);
  ks.forEach(k => { const p = $('e-b-' + k); if (p) p.textContent = err[k]; (map[k] || []).forEach(id => $(id).setAttribute('aria-invalid', 'true')); });
  if (ks.some(k => !['title', 'fin', 'ab'].includes(k))) $('bk-more').open = true;
  $('bk-err').hidden = !ks.length; $('bk-err').innerHTML = ks.length ? `<b>${ks.length} ${pl(ks.length, 'entry needs', 'entries need')} a look.</b>Nothing was saved yet.` : '';
  if (ks.length) { const f = $(map[ks[0]][0]); f && f.focus(); }
  return !ks.length;
}

/* edition handling: reuse an identical edition, update one used only here, otherwise branch a new one */
const edSig = z => JSON.stringify([z.format, z.pages, z.audioMin, z.isbn10, z.isbn13, z.pubYear, z.edition, z.ids.goodreads, z.ids.storygraph]);
function placeCover(edRec, prevCoverId){
  if (ED.cover && ED.cover.act === 'set') { const id = uid('c'); COVERS[id] = ED.cover.data; edRec.coverId = id; edRec.prov = {...edRec.prov, cover:ED.cover.prov || {src:'user', how:'upload', id:'', at:Date.now(), ok:true}}; }
  else if (ED.cover && ED.cover.act === 'remove') { edRec.coverId = null; if (edRec.prov) delete edRec.prov.cover; }
  else edRec.coverId = prevCoverId || null;
}
/* bibliographic details the form doesn't show travel with the edition, unless its ISBN changed
   (then it is a different edition and the old publisher, binding and lookup no longer apply) */
function carryBib(from, to){
  const same = !(to.isbn13 || to.isbn10) || ((from.isbn13 || to13(from.isbn10)) === (to.isbn13 || to13(to.isbn10)));
  if (same) { ['binding', 'publisher', 'lang', 'coverUrl'].forEach(k => { if (!to[k]) to[k] = from[k]; }); to.lookup = from.lookup; if (from.ids.openlibrary && !to.ids.openlibrary) to.ids.openlibrary = from.ids.openlibrary; }
  if (!to.pages && from.pagesEst && same) to.pagesEst = from.pagesEst;
  to.prov = {...from.prov, ...to.prov};
  if (!same) ['isbn', 'publisher', 'binding'].forEach(k => { if (to.prov[k] && to.prov[k].src !== 'user') delete to.prov[k]; });
  return to;
}
function resolveEdition(w, base, vals, solo){
  const cand = sanitizeEdition(vals, w.id), prev = base ? base.coverId : null;
  if (base) carryBib(base, cand);
  if (base && (solo || (edSig(base) === edSig(cand) && !ED.cover))) {
    if (edSig(base) !== edSig(cand)) Object.assign(base, {...cand, id:base.id, workId:base.workId, createdAt:base.createdAt, source:base.source, coverId:base.coverId});
    placeCover(base, prev); return base;
  }
  placeCover(cand, prev); MY.editions.push(cand); return cand;
}
function pruneEditions(){
  const used = new Set(MY.readings.map(r => r.editionId));
  MY.editions = MY.editions.filter(z => used.has(z.id));
  const keep = usedCovers(MY); Object.keys(COVERS).forEach(k => { if (k !== '__pending' && !keep.has(k)) delete COVERS[k]; });
}

function save(another){
  if (ED.mode === 'view') return;
  const {err, w, ed, r} = readPanel();
  if (!showPanelErrors(err)) return;
  if (ED.mode === 'new') {
    const ws = sanitizeWork(w), probe = sanitizeEdition(ed, 'x');
    const d = findDupes(MY, ws, probe);
    if (d.length) return askDupe(d, choice => commitNew(choice, d[0].work, w, ed, r, another));
    return commitNew('separate', null, w, ed, r, another);
  }
  const W = workOf(MY, ED.wid); if (!W) return;
  const wB = JSON.parse(JSON.stringify(W));
  Object.assign(W, sanitizeWork({...W, ...w, id:W.id, createdAt:W.createdAt, ids:W.ids, source:W.source}), {updatedAt:Date.now()});
  if (ED.mode === 'reread') {
    const rs = readsOf(MY, W.id), base = edOf(MY, latest(rs).editionId);
    const eB = JSON.parse(JSON.stringify(base));
    const E = resolveEdition(W, base, {...ed, coverId:null}, false);
    stampWork(W, wB); stampEdition(E, eB);
    MY.readings.push(settle(sanitizeReading({...r, reread:true, prov:userProv(null, r)}, W.id, E.id), E));
    finish(`Reread of ${W.title} added.`, W.id);
  } else {
    const R = MY.readings.find(x => x.id === ED.rid); if (!R) return;
    const base = edOf(MY, R.editionId), solo = MY.readings.filter(x => x.editionId === base.id).length === 1, eB = JSON.parse(JSON.stringify(base));
    const E = resolveEdition(W, base, {...ed, ids:{...base.ids, ...ed.ids}}, solo);
    stampWork(W, wB); stampEdition(E, eB);
    Object.assign(R, settle(sanitizeReading({...R, ...r, id:R.id, reread:R.reread, createdAt:R.createdAt, source:R.source, extra:R.extra, started:R.started, prov:userProv(R, r), updatedAt:Date.now()}, W.id, E.id), E));
    finish(`${W.title} updated.`, W.id);
  }
}
function commitNew(choice, match, w, ed, r, another){
  if (choice === 'back') return;
  if (choice === 'dup') { toast('Not saved: it’s already in your library.'); if (another) resetForNext(); else $('bk').close(); return; }
  let W;
  if (choice === 'separate') {
    const prev = ED.cover; W = ingest(MY, {...w, edition:{...ed, coverId:null}, readings:[{...r, prov:userProv(null, r)}], source:{platform:ED.meta ? 'search' : 'manual'}});
    const E = edOf(MY, readsOf(MY, W.id)[0].editionId); ED.cover = prev; placeCover(E, null);
    applyMeta(W, E); stampWork(W, null); stampEdition(E, null);
  } else {
    W = match;
    const base = edOf(MY, latest(readsOf(MY, W.id)).editionId);
    const eB = JSON.parse(JSON.stringify(base));
    const E = choice === 'reread' ? resolveEdition(W, base, {...ed, ids:{...ed.ids}}, false) : (() => { const x = sanitizeEdition(ed, W.id); placeCover(x, null); MY.editions.push(x); return x; })();
    if (E !== base) { applyMeta(W, E); stampEdition(E, null); } else stampEdition(E, eB);
    MY.readings.push(settle(sanitizeReading({...r, reread:choice === 'reread', prov:userProv(null, r)}, W.id, E.id), E));
  }
  ED.last = {status:r.status, format:r.format};
  const msg = choice === 'reread' ? `Added as a reread of ${W.title}.` : choice === 'edition' ? `Added as another edition of ${W.title}.` : `${W.title} added.`;
  if (another) { commitDone(); toast(msg + ' Ready for the next one.'); resetForNext(); } else finish(msg, W.id);
}
function commitDone(){ delete COVERS.__pending; pruneEditions(); persist(true); fillFilterOptions(); drawLib(); if (LIBRECAP) LIBRECAP.libChanged(); }
function finish(msg, wid){ commitDone(); $('bk').close(); toast(msg); }
function resetForNext(){ ED.wid = ED.rid = null; ED.cover = null; ED.meta = null; fillPanel(null, null, null); provNotes(null, null); $('bk-more').open = false; findSetup('new'); $('bk').querySelector('.pnl-b').scrollTop = 0; }

function askDupe(list, cb){
  const one = list[0].work;
  $('dup-p').textContent = list.length === 1 ? 'There’s already a book in your library that looks like this one. What is the one you’re adding?' : `${list.length} books in your library look like this one. What is the one you’re adding? A reread or edition is added to the first.`;
  $('dup-list').innerHTML = list.slice(0, 4).map(x => `<li><b>${e(x.work.title)}</b>${x.work.authors[0] ? ' by ' + e(x.work.authors[0]) : ''} <span class="opt">${e(x.why)}</span></li>`).join('');
  const dlg = $('dup');
  dlg.onclick = ev => { const b = ev.target.closest('[data-c]'); if (!b) return; dlg.close(); dlg.onclick = null; cb(b.dataset.c); };
  dlg.oncancel = () => { dlg.onclick = null; cb('back'); };
  dlg.showModal();
}

async function delReading(rid){
  const R = MY.readings.find(x => x.id === rid); if (!R) return;
  const W = workOf(MY, R.workId), rs = readsOf(MY, W.id);
  if (rs.length === 1) return delWork(W.id);
  if (!await ask('Delete this reading?', `This removes one reading of ${W.title} (${ST[R.status].label.toLowerCase()}${R.finished ? ', ' + fmtDate(R.finished) : ''}). The book and its other ${rs.length - 1 === 1 ? 'reading stay' : 'readings stay'}. Only a backup can bring it back.`, 'Delete reading')) return false;
  MY.readings = MY.readings.filter(x => x.id !== rid);
  if (R.reread === false) { const next = readsOf(MY, W.id).sort(cmpR)[0]; if (next) next.reread = false; }
  commitDone(); toast('Reading deleted.'); return true;
}
async function delWork(wid){
  const W = workOf(MY, wid); if (!W) return;
  const k = readsOf(MY, wid).length;
  if (!await ask(`Delete ${W.title}?`, `This removes the book${k > 1 ? ` and all ${k} of its readings` : ''}${usedCovers({editions:MY.editions.filter(z => z.workId === wid)}).size ? ', and its cover' : ''} from your library on this device. Only a backup can bring it back.`, 'Delete book')) return false;
  MY.works = MY.works.filter(w => w.id !== wid); MY.readings = MY.readings.filter(r => r.workId !== wid);
  commitDone(); toast(`${W.title} deleted.`); return true;
}

/* =====================================================================
   18. LIBRARY BACKUP AND RESTORE — one JSON file, validated before anything is replaced
   ===================================================================== */
const libJSON = withCovers => {
  const covers = {}; if (withCovers) usedCovers(MY).forEach(k => { if (COVERS[k]) covers[k] = COVERS[k]; });
  return JSON.stringify({app:'Bookmarked.', kind:'library-backup', schema:LIB_SCHEMA, exportedAt:new Date().toISOString(), coversIncluded:!!withCovers,
    counts:counts(MY), works:MY.works, editions:MY.editions, readings:MY.readings, imports:MY.imports || [], covers, librecap:LIBRECAP ? LIBRECAP.backupPart() : undefined}, null, 1);
};
$('lib-backup').addEventListener('click', () => {
  if (!MY.works.length) { toast('Your library is empty, so there’s nothing to back up yet.'); return; }
  const nc = usedCovers(MY).size, bytes = [...usedCovers(MY)].reduce((t, k) => t + (COVERS[k] || '').length, 0);
  $('lbk-p').textContent = `Saves all ${MY.works.length} ${pl(MY.works.length, 'book', 'books')} and ${MY.readings.length} ${pl(MY.readings.length, 'reading', 'readings')}, with every date, rating and detail, to a file you keep, with your library recap choices. Recaps typed by hand are backed up separately in Create Recap.`;
  $('lbk-cov').checked = true; $('lbk-cov').disabled = !nc;
  $('lbk-size').textContent = nc ? `(${nc} ${pl(nc, 'cover', 'covers')}, about ${Math.max(.1, bytes / 1048576).toFixed(1)} MB)` : '(no covers uploaded)';
  $('lbk').showModal();
});
$('lbk-no').addEventListener('click', () => $('lbk').close());
$('lbk-go').addEventListener('click', async () => {
  const withCovers = $('lbk-cov').checked && !$('lbk-cov').disabled; $('lbk').close();
  const d = new Date(), name = `bookmarked-library-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`, json = libJSON(withCovers);
  await deliver(json, name, () => {
    $('img-out').removeAttribute('src'); $('img-out').hidden = true;
    $('img-p').textContent = `This view doesn’t allow downloads, so your library backup is below. Copy all of it into a file named ${name}.${withCovers ? ' It includes your cover images, so it’s long.' : ''}`;
    let ta = $('json-out'); if (!ta) { ta = document.createElement('textarea'); ta.id = 'json-out'; ta.rows = 10; ta.readOnly = true; ta.style.cssText = 'font:13px/1.4 ui-monospace,monospace;margin-top:8px'; $('img-out').after(ta); }
    ta.hidden = false; ta.value = json; $('imgdlg').querySelector('h2').textContent = 'Your library backup'; $('imgdlg').showModal(); ta.select();
  });
});
$('imgdlg').addEventListener('close', () => { $('imgdlg').querySelector('h2').textContent = 'Save your slide'; });
const openLibRestore = () => $('lib-file').click();
$('lib-restore').addEventListener('click', openLibRestore);
$('lib-file').addEventListener('change', async ev => {
  const file = ev.target.files && ev.target.files[0]; ev.target.value = '';
  if (!file) return;
  if (file.size > 200 * 1024 * 1024) { toast('That file is too large to be a Bookmarked. library backup.', true); return; }
  let data; try { data = JSON.parse(await file.text()); } catch { toast('That file isn’t valid JSON, so it can’t be a library backup.', true); return; }
  const v = validateBackup(data); if (v.error) { toast(v.error, true); return; }
  const {L, rep, covers, nc} = v;
  const body = `This backup${data.exportedAt ? ' from ' + new Date(data.exportedAt).toLocaleDateString([], {month:'long', day:'numeric', year:'numeric'}) : ''} holds ${L.works.length} ${pl(L.works.length, 'book', 'books')} and ${L.readings.length} ${pl(L.readings.length, 'reading', 'readings')}${nc ? `, with ${nc} ${pl(nc, 'cover', 'covers')}` : data.coversIncluded === false ? ', without cover images' : ''}.${rep.dropped ? ` ${rep.dropped} damaged ${pl(rep.dropped, 'entry', 'entries')} will be skipped.` : ''} ${MY.works.length ? `Restoring replaces the ${MY.works.length} ${pl(MY.works.length, 'book', 'books')} in your library now. Back up first if you might want them.` : 'Your library is empty, so nothing is replaced.'}${data.librecap ? ' Your library recap choices in this backup are restored too.' : ''} Recaps typed by hand aren’t affected.`;
  if (!await ask(MY.works.length ? 'Replace your library?' : 'Restore this library?', body, MY.works.length ? 'Replace my library' : 'Restore')) return;
  Object.keys(COVERS).forEach(k => delete COVERS[k]); Object.assign(COVERS, covers);
  if (data.librecap && LIBRECAP) LIBRECAP.restorePart(data.librecap);
  MY = L; LIBV.src = 'mine'; clearFilters(); commitDone(); saveLibPrefs(); showDest('library');
  toast(`Library restored: ${L.works.length} ${pl(L.works.length, 'book', 'books')}.`);
});
function validateBackup(data){
  if (!data || typeof data !== 'object' || Array.isArray(data)) return {error:'That file isn’t a Bookmarked. library backup.'};
  if (data.kind === 'draft' || data.input) return {error:'That’s a recap draft backup. Restore it from Create Recap instead.'};
  if (data.app !== 'Bookmarked.' || data.kind !== 'library-backup') return {error:'That file isn’t a Bookmarked. library backup.'};
  if (typeof data.schema !== 'number' || data.schema < 1) return {error:'This backup has no schema version, so it can’t be checked safely.'};
  if (data.schema > LIB_SCHEMA) return {error:'This backup was made by a newer version of Bookmarked. and can’t be restored here.'};
  if (!Array.isArray(data.works) || !Array.isArray(data.editions) || !Array.isArray(data.readings)) return {error:'This backup is missing its books, so nothing was restored.'};
  const {L, rep} = sanitizeLib(data);
  if (!L.works.length && data.works.length) return {error:'None of the books in this backup could be read, so nothing was restored.'};
  const covers = {}; let nc = 0;
  if (data.covers && typeof data.covers === 'object') for (const k of Object.keys(data.covers)) { const v = data.covers[k]; if (typeof v === 'string' && /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 3e6) { covers[k] = v; } }
  L.editions.forEach(z => { if (z.coverId && !covers[z.coverId]) z.coverId = null; else if (z.coverId) nc++; });
  nc = usedCovers(L).size;
  return {L, rep, covers, nc};
}

/* =====================================================================
   19. DESTINATIONS — My Library and Create Recap. The recap studio is shown exactly as it was left.
   ===================================================================== */
let DEST = 'recap';
function showDest(d, fromHash){
  DEST = d === 'library' ? 'library' : 'recap';
  const lib = DEST === 'library';
  $('dest-lib').setAttribute('aria-current', lib ? 'page' : 'false'); $('dest-recap').setAttribute('aria-current', lib ? 'false' : 'page');
  $('lib').hidden = !lib;
  if (lib) { $('start').hidden = true; $('studio-wrap').hidden = true; $('tools').hidden = true; if (state.lb) closeLb(); drawLib(); }
  else if (state.mode === null) { $('start').hidden = false; $('studio-wrap').hidden = true; $('tools').hidden = true; mount($('covers')); }
  else { $('start').hidden = true; $('studio-wrap').hidden = false; $('tools').hidden = false; requestAnimationFrame(() => { refit(); if (state.view === 'slide') go(state.i, false); }); }
  store.set(NAV_PREF, {dest:DEST});
  const h = lib ? '#library' : '#recap';
  if (!fromHash && location.hash !== h) { try { history.replaceState(null, '', h); } catch {} }
  document.fonts && document.fonts.ready.then(() => document.querySelectorAll('.art').forEach(fitArt));
}
/* entering the recap studio from anywhere returns to Create Recap */
['go-mine', 'go-demo', 'm-demo', 'm-mine', 'demo-to-mine'].forEach(id => $(id).addEventListener('click', () => { if (DEST !== 'recap') showDest('recap'); }, true));
$('dest-lib').addEventListener('click', () => showDest('library'));
$('dest-recap').addEventListener('click', () => showDest('recap'));
window.addEventListener('hashchange', () => { if (location.hash === '#library') showDest('library', true); else if (location.hash === '#recap') showDest('recap', true); });

/* library events */
$('ls-mine').addEventListener('click', () => setSrc('mine'));
$('ls-demo').addEventListener('click', () => setSrc('demo'));
$('lib-add').addEventListener('click', () => openPanel('new'));
$('lib-imp').addEventListener('click', () => openImport());
$('lib-enr').addEventListener('click', () => openEnrich());
$('lib-hist').addEventListener('click', () => openHistory());
$('lib-fbtn').addEventListener('click', () => { LIBV.filtOpen = !LIBV.filtOpen; drawLib(); });
let tQ; $('lib-q').addEventListener('input', () => { clearTimeout(tQ); tQ = setTimeout(() => { LIBV.q = $('lib-q').value; drawLib(); }, 120); });
['status', 'format', 'genre', 'rating', 'year', 'month', 'miss'].forEach(k => $('lf-' + k).addEventListener('change', () => { LIBV.f[k] = $('lf-' + k).value; drawLib(); }));
$('lib-sort').addEventListener('change', () => { LIBV.sort = $('lib-sort').value; saveLibPrefs(); drawLib(); });
$('lv-shelf').addEventListener('click', () => { LIBV.view = 'shelf'; saveLibPrefs(); drawLib(); });
$('lv-list').addEventListener('click', () => { LIBV.view = 'list'; saveLibPrefs(); drawLib(); });
$('lib-clear').addEventListener('click', clearFilters);
$('lib-empty').addEventListener('click', ev => { const b = ev.target.closest('[data-lx]'); if (!b) return; const x = b.dataset.lx;
  if (x === 'add') openPanel('new'); if (x === 'import') openImport(); if (x === 'demo') setSrc('demo'); if (x === 'restore') openLibRestore(); if (x === 'clear') clearFilters(); });
$('lib-shelf').addEventListener('click', ev => { const b = ev.target.closest('.bk'); if (b) openPanel(RO() ? 'view' : 'edit', b.dataset.w, b.dataset.r); });
$('lib-rows').addEventListener('click', async ev => { const tr = ev.target.closest('tr[data-w]'); if (!tr) return; const b = ev.target.closest('[data-act]');
  if (b && b.dataset.act === 'find' && !RO()) { enrichOne(tr.dataset.w, tr.dataset.r); return; }
  if (b && b.dataset.act === 'del' && !RO()) { const R = MY.readings.find(x => x.id === tr.dataset.r); if (R) { readsOf(MY, R.workId).length > 1 ? await delReading(R.id) : await delWork(R.workId); } return; }
  openPanel(RO() ? 'view' : 'edit', tr.dataset.w, tr.dataset.r); });
/* panel events */
$('bk-form').addEventListener('submit', ev => { ev.preventDefault(); save(false); });
$('bk-another').addEventListener('click', () => save(true));
$('bk-x').addEventListener('click', () => $('bk').close());
$('bk').addEventListener('close', () => { delete COVERS.__pending; ED.cover = null; });
$('bk').addEventListener('click', ev => { if (ev.target === $('bk')) $('bk').close(); });
$('bk-form').addEventListener('change', ev => { if (ev.target.name === 'b-status' || ['b-format', 'b-pfull', 'b-afull'].includes(ev.target.id)) panelVis(); });
$('bk-form').addEventListener('input', ev => { if (ev.target.id === 'b-pages') panelVis(); if ((ev.target.id === 'b-title' || ev.target.id === 'b-author') && !(ED.cover && ED.cover.act === 'set') && !currentCoverId()) drawCoverPrev(); });
$('bk-hist').addEventListener('click', ev => { const b = ev.target.closest('[data-hr]'); if (b) openPanel(ED.mode === 'view' ? 'view' : 'edit', ED.wid, b.dataset.hr); });
$('bk-reread').addEventListener('click', () => openPanel('reread', ED.wid));
$('bk-delr').addEventListener('click', async () => { if (await delReading(ED.rid)) $('bk').close(); });
$('bk-delw').addEventListener('click', async () => { if (await delWork(ED.wid)) $('bk').close(); });
$('b-cvpick').addEventListener('click', () => $('b-cvfile').click());
$('b-cvdel').addEventListener('click', () => { ED.cover = {act:'remove'}; delete COVERS.__pending; drawCoverPrev(); });
$('b-cvfile').addEventListener('change', async ev => {
  const f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (!f) return;
  $('e-b-cover').textContent = '';
  try { ED.cover = {act:'set', data:await processCover(f)}; drawCoverPrev(); }
  catch (x) { $('e-b-cover').textContent = x.message; }
});

/* start-up: load the personal library, then honour the remembered destination */
(async () => {
  MY = await loadPersonal();
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch {}
  ready = true; fillFilterOptions();
  if (LIBRECAP) LIBRECAP.boot();
  const np = store.get(NAV_PREF) || {};
  const want = location.hash === '#library' ? 'library' : location.hash === '#recap' ? 'recap' : np.dest;
  if (want === 'library') showDest('library'); else { $('dest-recap').setAttribute('aria-current', 'page'); drawLib(); }
})();
window.BM_LIBRARY = {schema:LIB_SCHEMA, importMap:IMPORT_MAP};

