
/* =====================================================================
   21. PHASE 4.2 — LIBRARY-POWERED RECAPS: the analytics engine.
       Lives inside the My Library block so it can read records directly; it never writes them.

   Pipeline:  library records → rows (one per reading experience, nothing invented)
              → snapshot (rows that matter for the chosen period, frozen with the time they were read)
              → analyze(snapshot, choices) → A (book-level analytics, with coverage)
              → recap values v → buildRecap → derive → d.lib = A → tell() → curated deck.
   The same derive/tell/templates serve manual recaps, so there is one calculation path to the artwork.

   Attribution rules:
     • The unit is the reading experience: a reread is a second experience of one work.
     • Completed experiences count by completion date; DNFs by abandonment date; nothing else counts.
     • Dates keep their precision. A partial date counts only when its whole possible interval lies
       inside the period; otherwise it is "uncertain" and listed, never assigned. Undated completions
       count only in all-time recaps.
     • Consumption is attributed to the completed experience (labelled "in books completed …"),
       never split across months: there are no session logs and none are invented.
     • Pages: your actual pages → the edition's page count (completed print/ebook/mixed) → an accepted
       estimate (only when you include estimates, and the total is then labelled an estimate) → unknown.
       Audiobook content: consumed duration → edition duration → unknown. Listening time: only what you
       recorded. Pages and hours are never combined, never derived from each other.
   ===================================================================== */
const LR_KEY = 'bookmarked:librecap:v1';
const todayKey = () => { const t = today(); return dk(t.y, t.m, t.d); };
const ivl = x => !x || !x.y ? null : x.d ? [dk(x.y, x.m, x.d), dk(x.y, x.m, x.d)] : x.m ? [dk(x.y, x.m, 1), dk(x.y, x.m, dimOf(x.y, x.m))] : [dk(x.y, 1, 1), dk(x.y, 12, 31)];
function placeIn(x, P){
  if (P.kind === 'all') return 'in';
  const iv = ivl(x); if (!iv) return 'undated';
  if (iv[0] >= P.from && iv[1] <= P.to) return 'in';
  if (iv[1] < P.from || iv[0] > P.to) return 'out';
  return 'uncertain';
}
const keyToDate = k => ({y:Math.floor(k / 10000), m:Math.floor(k / 100) % 100, d:k % 100});
const keyDays = k => { const x = keyToDate(k); return Date.UTC(x.y, x.m - 1, x.d) / 864e5; };
const daysKey = t => { const z = new Date(t * 864e5); return dk(z.getUTCFullYear(), z.getUTCMonth() + 1, z.getUTCDate()); };
const PRINTF = f => f === 'physical' || f === 'ebook' || f === 'mixed';
const AUDF = f => f === 'audiobook' || f === 'mixed';

/* ---------- selection → period ---------- */
const parseISO = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); if (!m) return null; const y = +m[1], mo = +m[2], d = +m[3]; return mo >= 1 && mo <= 12 && d >= 1 && d <= dimOf(y, mo) ? {y, m:mo, d} : null; };
const isoOf = x => `${x.y}-${String(x.m).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`;
function defaultSel(){ const t = today(); return {kind:'year', y:t.y, m:t.m, q:Math.ceil(t.m / 3), from:isoOf({y:t.y, m:1, d:1}), to:isoOf(t)}; }
function periodFor(sel, y0){
  const s = {...defaultSel(), ...sel};
  if (s.kind === 'custom') { const a = parseISO(s.from), b = parseISO(s.to); if (!a || !b || dk(a.y, a.m, a.d) > dk(b.y, b.m, b.d)) return null; return makePeriod({kind:'custom', from:a, to:b}); }
  if (s.kind === 'all') return makePeriod({kind:'all', y:today().y, y0});
  if (s.kind === 'month') return makePeriod({kind:'month', y:s.y, m:s.m});
  if (s.kind === 'quarter') return makePeriod({kind:'quarter', y:s.y, q:s.q});
  return makePeriod({kind:'year', y:s.y});
}
function prevOf(P){
  if (P.kind === 'month') { const m = P.month === 1 ? 12 : P.month - 1, y = P.month === 1 ? P.year - 1 : P.year; return {P:makePeriod({kind:'month', y, m}), word:'last month'}; }
  if (P.kind === 'quarter') { const q = P.q === 1 ? 4 : P.q - 1, y = P.q === 1 ? P.year - 1 : P.year; return {P:makePeriod({kind:'quarter', y, q}), word:'last quarter'}; }
  if (P.kind === 'year') return {P:makePeriod({kind:'year', y:P.year - 1}), word:'last year'};
  return null;
}

/* ---------- records → rows: one per reading experience; unknown stays null ---------- */
function rowOf(L, r){
  const w = workOf(L, r.workId) || {authors:[]}, ed = edOf(L, r.editionId) || {}, f = r.format;
  const cv = ed.coverId && COVERS[ed.coverId] ? ed.coverId : ((L.editions.find(z => z.workId === r.workId && z.coverId && COVERS[z.coverId]) || {}).coverId || null);
  const row = {id:r.id, w:r.workId, t:w.title || 'Untitled', a:(w.authors || []).slice(0, 6), g:w.genre || '', ser:w.series ? {n:w.series.name, p:w.series.pos} : null,
    st:r.status, f, fin:r.finished || null, ab:r.abandoned || null, rt:r.rating == null ? null : r.rating, rr:!!r.reread, cv,
    len:f === 'audiobook' ? null : (ed.pages || null), alen:AUDF(f) ? (ed.audioMin || null) : null,
    pg:null, ps:null, am:null, lm:null};
  if (r.status === 'completed') {
    if (PRINTF(f)) { if (r.pagesRead != null) { row.pg = r.pagesRead; row.ps = r.fullPages && ed.pages && r.pagesRead === ed.pages ? 'edition' : 'read'; }
      else if (ed.pages) { row.pg = ed.pages; row.ps = 'edition'; } else if (ed.pagesEst) { row.pg = ed.pagesEst.value; row.ps = 'est'; } }
    if (AUDF(f)) { const m = r.audioDone != null ? r.audioDone : ed.audioMin || null; if (m) row.am = m; row.lm = r.listenMin == null ? null : r.listenMin; }
  } else { row.ppg = r.pagesRead == null ? null : r.pagesRead; row.pam = r.audioDone == null ? null : r.audioDone; row.plm = r.listenMin == null ? null : r.listenMin; row.epg = ed.pages || null; }
  return row;
}
const allRows = L => L.readings.filter(r => r.status !== 'want').map(r => rowOf(L, r));
const dateOf = x => x.st === 'dnf' ? x.ab : x.fin;

/* the snapshot keeps what this period needs, so a saved recap can be reopened, compared and exported
   exactly as it was calculated, even after the library changes */
function snapshot(L, sel){
  const rows = allRows(L), dated = rows.filter(x => (x.st === 'completed' || x.st === 'dnf') && ivl(dateOf(x)));
  const y0 = dated.length ? Math.min(...dated.map(x => dateOf(x).y)) : null;
  const P = periodFor(sel, y0); if (!P) return null;
  const pv = prevOf(P), keep = [], und = [];
  for (const x of rows) {
    const where = x.st === 'completed' || x.st === 'dnf' ? placeIn(dateOf(x), P) : 'current';
    if (where === 'in' || where === 'uncertain' || where === 'current') { keep.push(x); continue; }
    if (where === 'undated' && x.st === 'completed') { und.push(x); continue; }
    if (pv && (x.st === 'completed') && placeIn(x.fin, pv.P) !== 'out') keep.push(x);
  }
  const libEarliest = dated.length ? Math.min(...dated.map(x => ivl(dateOf(x))[0])) : null;
  const inA = new Set(keep.filter(x => x.st === 'completed').flatMap(x => x.a)), authorFirst = {};
  for (const x of rows) if (x.st === 'completed' && x.fin) for (const a of x.a) if (inA.has(a)) { const k = ivl(x.fin)[0]; if (authorFirst[a] == null || k < authorFirst[a]) authorFirst[a] = k; }
  const S = {at:Date.now(), sel:{...sel}, y0, rows:keep, undated:und.slice(0, 300), undatedN:und.length, meta:{libEarliest, authorFirst, works:L.works.length, readings:L.readings.length, today:todayKey()}};
  S.sig = sigOf(S); return S;
}
const sigOf = S => hash(JSON.stringify([S.rows, S.undatedN, S.undated.map(x => x.id)])).toString(36);

/* ---------- the analysis ---------- */
function analyze(S, o){
  const P = periodFor(S.sel, S.y0), excl = new Set(o.excl || []), A = {P, S};
  const rows = S.rows.map(x => ({...x, where:x.st === 'completed' || x.st === 'dnf' ? placeIn(dateOf(x), P) : 'current'}));
  const E = rows.filter(x => x.st === 'completed' && x.where === 'in' && !excl.has(x.id));
  A.E = E; A.excludedRows = rows.filter(x => x.st === 'completed' && x.where === 'in' && excl.has(x.id));
  A.uncertain = rows.filter(x => x.st === 'completed' && x.where === 'uncertain');
  A.undated = P.kind === 'all' ? [] : S.undated; A.undatedN = P.kind === 'all' ? 0 : S.undatedN;
  A.current = rows.filter(x => x.where === 'current' && (x.st === 'reading' || x.st === 'paused'));
  const C = A.C = E.length;
  /* works and rereads: within one work, every experience beyond the first is a reread, and so is one you flagged */
  const byW = {}; E.forEach(x => (byW[x.w] = byW[x.w] || []).push(x));
  A.works = Object.keys(byW).length;
  A.rereads = Object.values(byW).reduce((t, xs) => t + Math.max(xs.filter(x => x.rr).length, xs.length - 1), 0);
  /* authors: every credited author counts, so author counts can exceed the number of books */
  const au = {}; E.forEach(x => x.a.forEach(a => { au[a] = (au[a] || 0) + 1; }));
  const AU = Object.entries(au).map(([name, count]) => ({name, count})).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  A.authors = AU; A.authorsN = AU.length; A.multiAuthor = E.some(x => x.a.length > 1);
  const topA = AU.length && AU[0].count >= 2 ? AU.filter(a => a.count === AU[0].count) : [];
  A.topAuthor = topA.length === 1 ? topA[0] : null; A.authorTie = topA.length > 1 ? topA : null;
  A.repeatAuthors = AU.filter(a => a.count >= 2);
  const rep = new Set(A.repeatAuthors.map(a => a.name)); A.repeatBooks = E.filter(x => x.a.some(a => rep.has(a))).length; A.repeatShare = C ? A.repeatBooks / C : 0;
  const hist = S.meta.libEarliest != null && S.meta.libEarliest < P.from;
  A.newAuthors = {ok:hist && P.kind !== 'all', of:AU.length, n:AU.filter(a => S.meta.authorFirst[a.name] != null && S.meta.authorFirst[a.name] >= P.from).length};
  /* formats: one primary classification per experience; mixed is its own class */
  const F = {physical:0, ebook:0, audiobook:0, mixed:0, unknown:0}; E.forEach(x => { F[FM[x.f] ? x.f : 'unknown']++; }); A.fmt = F;
  /* pages */
  const app = E.filter(x => PRINTF(x.f)), known = app.filter(x => x.ps === 'read' || x.ps === 'edition'), est = app.filter(x => x.ps === 'est');
  const useEst = o.est !== false && est.length > 0;
  A.pages = {nApp:app.length, nKnown:known.length, known:known.reduce((t, x) => t + x.pg, 0), nEst:est.length, est:est.reduce((t, x) => t + x.pg, 0), useEst,
    nUnknown:app.length - known.length - est.length, unknownFmt:F.unknown};
  A.pages.total = A.pages.known + (useEst ? A.pages.est : 0);
  A.pages.nCounted = known.length + (useEst ? est.length : 0);
  A.pages.complete = app.length > 0 && A.pages.nCounted === app.length && !useEst && F.unknown === 0;
  A.pages.ratio = app.length ? A.pages.nCounted / app.length : 0;
  /* audiobooks: content, listening and average known duration, kept apart */
  const aud = E.filter(x => AUDF(x.f)), ak = aud.filter(x => x.am), lk = aud.filter(x => x.lm != null);
  A.audio = {nApp:aud.length, nKnown:ak.length, min:ak.reduce((t, x) => t + x.am, 0), complete:aud.length > 0 && ak.length === aud.length && F.unknown === 0, avg:ak.length ? Math.round(ak.reduce((t, x) => t + x.am, 0) / ak.length) : null};
  A.listen = {nApp:aud.length, nKnown:lk.length, min:lk.reduce((t, x) => t + x.lm, 0), complete:aud.length > 0 && lk.length === aud.length};
  A.audioOnly = C > 0 && F.audiobook === C;
  /* edition lengths: extremes and averages use the edition's known page count, not consumption */
  const L1 = E.filter(x => x.len && x.f !== 'audiobook'), lenApp = E.filter(x => x.f !== 'audiobook').length;
  A.avgLen = L1.length ? {avg:Math.round(L1.reduce((t, x) => t + x.len, 0) / L1.length), n:L1.length, of:lenApp} : null;
  const byLen = L1.slice().sort((a, b) => b.len - a.len), ALEN = E.filter(x => x.alen).sort((a, b) => b.alen - a.alen);
  const ext = {known:L1.length, of:lenApp, aKnown:ALEN.length, aOf:aud.length, long:byLen[0] || null, short:byLen.length >= 2 && byLen[byLen.length - 1].len < byLen[0].len ? byLen[byLen.length - 1] : null, aLong:ALEN[0] || null};
  ext.lens = byLen.map(x => x.len); ext.alens = ALEN.map(x => x.alen); ext.avg = A.avgLen ? A.avgLen.avg : null;
  ext.longTie = byLen.filter(x => ext.long && x.len === ext.long.len && x.w !== ext.long.w).length;
  A.ext = (ext.known >= 3 && ext.short) || (ext.known >= 2 && ext.short && ext.long.len / ext.short.len >= 1.5) || (ext.aLong && ext.aKnown >= 2) ? ext : null;
  if (A.ext) A.ext.qual = ext.known < ext.of ? `Among ${ext.known} of ${ext.of} books with known page counts` : '';
  A.extAll = ext;
  /* genres: primary genre only, mutually exclusive; unknown kept apart; ties preserved */
  const gm = {}; E.forEach(x => { if (!x.g) return; const g = gm[x.g] = gm[x.g] || {label:x.g, count:0, rated:0, sum:0}; g.count++; if (x.rt != null) { g.rated++; g.sum += x.rt; } });
  const G = Object.values(gm).map(g => ({...g, avg:g.rated ? g.sum / g.rated : null})).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  A.genres = G; A.gUnknown = E.filter(x => !x.g).length;
  A.topGenres = G.length ? G.filter(g => g.count === G[0].count) : [];
  A.gTopCertain = A.topGenres.length === 1 && A.topGenres[0].count > ((G[1] ? G[1].count : 0) + A.gUnknown);
  const elig = G.filter(g => g.rated >= 3).sort((a, b) => b.avg - a.avg);
  A.hiGenre = elig.length && (elig.length === 1 || elig[0].avg > elig[1].avg) ? elig[0] : null;
  /* ratings: personal only, unrated excluded, fractions kept */
  const R = E.filter(x => x.rt != null);
  A.rated = R.length; A.avg = R.length ? R.reduce((t, x) => t + x.rt, 0) / R.length : null;
  A.five = R.filter(x => x.rt === 5).length; A.fivePct = R.length ? A.five / R.length * 100 : null;
  A.fiveGenres = [...new Set(R.filter(x => x.rt === 5).map(x => x.g || ''))];
  A.dist = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, .5].map(s => ({s, k:R.filter(x => x.rt <= s && x.rt > s - .5).length}));
  const top = R.length ? Math.max(...R.map(x => x.rt)) : null;
  A.topRated = top != null ? {rt:top, books:R.filter(x => x.rt === top)} : null;
  A.favPick = o.fav || null;
  /* series: stored series only; installments and completeness are never inferred */
  const sm = {}; E.forEach(x => { if (x.ser && x.ser.n) { const s = sm[x.ser.n] = sm[x.ser.n] || {name:x.ser.n, count:0, pos:[]}; s.count++; if (x.ser.p != null) s.pos.push(x.ser.p); } });
  A.series = Object.values(sm).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  A.topSeries = A.series.length && (A.series.length === 1 || A.series[0].count > A.series[1].count) ? A.series[0] : null;
  /* DNF: by abandonment date, with what was actually consumed; reasons are never guessed */
  const DN = rows.filter(x => x.st === 'dnf' && x.where === 'in' && !excl.has(x.id));
  A.dnf = DN.length ? {n:DN.length, items:DN.slice(0, 6), pages:DN.reduce((t, x) => t + (x.ppg || 0), 0), pagesN:DN.filter(x => x.ppg != null).length, minutes:DN.reduce((t, x) => t + (x.pam || 0), 0), C} : null;
  A.dnfUncertain = rows.filter(x => x.st === 'dnf' && x.where === 'uncertain').length;
  A.timeline = timeline(E, P); A.tl = A.timeline && A.timeline.show ? A.timeline : null;
  A.eras = erasOf(E, P);
  A.btl = between(A, E, P);
  A.prev = compare(S, P, excl);
  A.cov = {dated:C, uncertain:A.uncertain.length, undated:A.undatedN, fmt:C - F.unknown, rated:R.length, genre:C - A.gUnknown, covers:E.filter(x => x.cv && COVERS[x.cv]).length,
    pages:[A.pages.nCounted, A.pages.nApp], audio:[A.audio.nKnown, A.audio.nApp], listen:[A.listen.nKnown, A.listen.nApp]};
  A.hl = highlights(A, E, o);
  return A;
}

/* ---------- reading activity: completions per calendar bucket, only where dates are precise enough ---------- */
function timeline(E, P){
  let unit, B = [];
  const span = P.kind === 'custom' ? keyDays(P.to) - keyDays(P.from) + 1 : 0;
  if (P.kind === 'year') { unit = 'month'; B = MONTHS.map((m, i) => ({key:i + 1, label:m.slice(0, 3), full:m, y:P.year, m:i + 1})); }
  else if (P.kind === 'quarter') { unit = 'month'; B = [0, 1, 2].map(i => { const m = P.q * 3 - 2 + i; return {key:m, label:MONTHS[m - 1].slice(0, 3), full:MONTHS[m - 1], y:P.year, m}; }); }
  else if (P.kind === 'month' || (P.kind === 'custom' && span <= 62)) {
    unit = 'week'; let k = P.from, i = 0;
    while (k <= P.to) { const a = keyDays(k), b = Math.min(keyDays(P.to), a + 6); const x = keyToDate(k), z = keyToDate(daysKey(b));
      B.push({key:i++, from:k, to:daysKey(b), label:x.m === z.m ? `${MONTHS[x.m - 1].slice(0, 3)} ${x.d}–${z.d}` : `${MONTHS[x.m - 1].slice(0, 3)} ${x.d}–${MONTHS[z.m - 1].slice(0, 3)} ${z.d}`, short:`${x.d}–${z.d}`}); k = daysKey(b + 1); }
  }
  else if (P.kind === 'custom') { unit = 'month'; let x = keyToDate(P.from); const z = keyToDate(P.to);
    while (x.y * 100 + x.m <= z.y * 100 + z.m) { B.push({key:x.y * 100 + x.m, label:MONTHS[x.m - 1].slice(0, 3) + (x.y !== z.y || keyToDate(P.from).y !== z.y ? ` ’${String(x.y).slice(2)}` : ''), full:`${MONTHS[x.m - 1]} ${x.y}`, y:x.y, m:x.m}); x = x.m === 12 ? {y:x.y + 1, m:1} : {y:x.y, m:x.m + 1}; } }
  else if (P.kind === 'all') { unit = 'year'; const ys = E.filter(x => x.fin).map(x => x.fin.y); if (!ys.length) return null; for (let y = Math.min(...ys); y <= Math.max(...ys); y++) B.push({key:y, label:String(y), full:String(y), y}); }
  if (!B.length) return null;
  let unplaced = 0;
  B.forEach(b => b.count = 0);
  for (const x of E) {
    const f = x.fin; let b = null;
    if (unit === 'year') b = f ? B.find(z => z.y === f.y) : null;
    else if (unit === 'month') b = f && f.m ? B.find(z => z.y === f.y && z.m === f.m) : null;
    else b = f && f.d ? B.find(z => dk(f.y, f.m, f.d) >= z.from && dk(f.y, f.m, f.d) <= z.to) : null;
    if (b) b.count++; else unplaced++;
  }
  const placed = E.length - unplaced, mx = Math.max(0, ...B.map(b => b.count));
  const peak = mx > 0 ? B.filter(b => b.count === mx) : [];
  let streak = 0, run = 0; B.forEach(b => { run = b.count ? run + 1 : 0; streak = Math.max(streak, run); });
  const active = B.filter(b => b.count > 0), mn = active.length ? Math.min(...active.map(b => b.count)) : 0;
  const title = {year:'A year in chapters', quarter:'A quarter in chapters', month:'A month in chapters', custom:'A stretch in chapters', all:'A life in chapters'}[P.kind];
  const unitWord = unit;
  /* worth a slide: enough placed completions spread over at least two buckets, and weekly views only with exact days */
  const show = placed >= 3 && active.length >= 2 && (unit !== 'week' || unplaced === 0);
  return {unit, unitWord, B, placed, unplaced, max:mx, peak, streak, least:active.length >= 3 ? active.filter(b => b.count === mn) : [], title, show, zeroes:B.filter(b => !b.count).length};
}

/* ---------- eras: dominant genre (or format) per stretch, only with enough classified books ---------- */
function erasOf(E, P){
  let segs = [];
  const mk = (label, span, test) => ({label, span, rows:E.filter(test)});
  if (P.kind === 'year') segs = [1, 2, 3, 4].map(q => mk(`Q${q}`, `${MONTHS[q * 3 - 3].slice(0, 3)}–${MONTHS[q * 3 - 1].slice(0, 3)}`, x => x.fin && x.fin.m && Math.ceil(x.fin.m / 3) === q));
  else if (P.kind === 'quarter') segs = [0, 1, 2].map(i => { const m = P.q * 3 - 2 + i; return mk(MONTHS[m - 1], MONTHS[m - 1].slice(0, 3), x => x.fin && x.fin.m === m); });
  else if (P.kind === 'all') { const ys = [...new Set(E.filter(x => x.fin).map(x => x.fin.y))].sort(); segs = ys.map(y => mk(String(y), String(y), x => x.fin && x.fin.y === y)); }
  else if (P.kind === 'custom') { const T = timeline(E, P); if (T && T.unit === 'month' && T.B.length >= 3) segs = T.B.map(b => mk(b.full, b.label, x => x.fin && x.fin.m && x.fin.y === b.y && x.fin.m === b.m)); }
  if (segs.length < 2) return null;
  const domOf = (rows, key, min, share) => { const k = rows.filter(x => key(x)); if (k.length < 3) return null; const c = {}; k.forEach(x => c[key(x)] = (c[key(x)] || 0) + 1);
    const s = Object.entries(c).sort((a, b) => b[1] - a[1]); if (s[1] && s[1][1] === s[0][1]) return null; return s[0][1] >= min && s[0][1] / k.length >= share ? {key:s[0][0], n:s[0][1], of:k.length} : null; };
  const run = (kind, key, min, share, name) => {
    const per = segs.map(s => ({s, d:domOf(s.rows, key, min, share)})), withD = per.filter(p => p.d);
    if (withD.length < 2) return null;
    const items = [];
    per.forEach((p, i) => { if (!p.d) return; const last = items[items.length - 1];
      if (last && last.key === p.d.key && last.at === i - 1) { last.n += p.d.n; last.of += p.d.of; last.span = `${last.span0}–${p.s.span.split('–').pop()}`; last.segs++; last.at = i; }
      else items.push({key:p.d.key, name:name(p.d.key), n:p.d.n, of:p.d.of, span:p.s.span, span0:p.s.span.split('–')[0], segs:1, at:i}); });
    const distinct = new Set(items.map(x => x.key)).size;
    if (distinct >= 2) return {mode:'shift', kind, items:items.slice(0, 4), unitWord:P.kind === 'year' ? 'quarter' : P.kind === 'all' ? 'year' : 'month', segs:withD.length, segLabels:segs.map(s => s.span), segN:segs.map(s => s.rows.length)};
    if (withD.length >= 3 && withD.length === segs.filter(s => s.rows.length).length) return {mode:'stable', kind, items:[items[0]], unitWord:P.kind === 'year' ? 'quarter' : P.kind === 'all' ? 'year' : 'month', segs:withD.length, segLabels:segs.map(s => s.span), segN:segs.map(s => s.rows.length), withD:per.map(p => !!p.d)};
    return null;
  };
  const eraName = g => `The ${glow(g)} era`, fmtName = f => `The ${f === 'audiobook' ? 'audiobook' : f === 'ebook' ? 'ebook' : f === 'physical' ? 'paper' : 'mixed-format'} era`;
  const g = run('genre', x => x.g || null, 2, .5, eraName);
  if (g && g.mode === 'shift') return g;
  const f = run('format', x => x.f !== 'unknown' ? x.f : null, 3, .6, fmtName);
  if (f && f.mode === 'shift') { f.items.forEach(it => it.key = it.key === 'audiobook' ? 'Audiobooks' : it.key === 'ebook' ? 'Ebooks' : it.key === 'physical' ? 'Physical books' : 'Mixed format'); return f; }
  return g;
}

/* ---------- Between the Lines: most-read group vs highest-rated group ---------- */
function between(A, E, P){
  const C = E.length; if (C < 6 || A.rated / C < .5) return null;
  const groups = (key) => { const m = {}; E.forEach(x => { const k = key(x); if (!k) return; const g = m[k] = m[k] || {label:k, count:0, rated:0, sum:0}; g.count++; if (x.rt != null) { g.rated++; g.sum += x.rt; } });
    return Object.values(m).map(g => ({...g, avg:g.rated ? g.sum / g.rated : null})); };
  const out = [];
  const tryKind = (kind, G, certain, nounOf, label) => {
    const byN = G.slice().sort((a, b) => b.count - a.count); if (!byN.length || (byN[1] && byN[1].count === byN[0].count) || !certain(byN)) return;
    const a = byN[0]; if (a.rated < 3) return;
    const R = G.filter(g => g.rated >= 3).sort((x, y) => y.avg - x.avg); if (!R.length || (R[1] && R[1].avg === R[0].avg)) return;
    const b = R[0]; if (b.label === a.label || b.avg - a.avg < .5) return;
    out.push({kind, gap:b.avg - a.avg, a:{...a, noun:nounOf(a.label)}, b:{...b, noun:nounOf(b.label)}, label, groups:G.map(g => ({label:g.label, count:g.count, rated:g.rated, avg:g.avg}))});
  };
  tryKind('genre', groups(x => x.g), byN => byN[0].count > (byN[1] ? byN[1].count : 0) + A.gUnknown, g => gNoun(g, 2), 'genre');
  const FN = {physical:'physical books', ebook:'ebooks', audiobook:'audiobooks', mixed:'mixed-format reads'};
  tryKind('format', groups(x => x.f !== 'unknown' ? x.f : null), byN => byN[0].count > (byN[1] ? byN[1].count : 0) + A.fmt.unknown, f => FN[f], 'format');
  tryKind('author', groups(x => x.a.length === 1 ? x.a[0] : null), () => true, a => poss(a) + ' books', 'author');
  const T = A.timeline; if (T && T.unit !== 'week') { const seg = x => { if (!x.fin) return null; const b = T.unit === 'year' ? T.B.find(z => z.y === x.fin.y) : x.fin.m ? T.B.find(z => z.y === x.fin.y && z.m === x.fin.m) : null; return b ? (b.full || b.label) : null; };
    tryKind('period', groups(seg), () => true, s => s, 'period'); }
  if (!out.length) return null;
  const B = out.sort((x, y) => y.gap - x.gap)[0], pc = Math.round(B.a.count / C * 100);
  const FL = {physical:'Physical books', ebook:'Ebooks', audiobook:'Audiobooks', mixed:'Mixed-format reads'};
  if (B.kind === 'format') { B.a.label = FL[B.a.label]; B.b.label = FL[B.b.label]; B.groups.forEach(g => g.label = FL[g.label] || g.label); }
  B.support = B.kind === 'genre' ? `${cap(B.a.noun)} accounted for ${pc}% of your books, but ${glow(B.b.label)} received your highest average rating: ${stars(B.b.avg)} against ${stars(B.a.avg)}.`
    : B.kind === 'format' ? `${B.a.label} were ${pc}% of your books, but ${B.b.label.toLowerCase()} got your best average rating: ${stars(B.b.avg)} against ${stars(B.a.avg)}.`
    : B.kind === 'author' ? `${B.a.label} wrote ${pc}% of your books, but ${B.b.label} got your highest average rating: ${stars(B.b.avg)} against ${stars(B.a.avg)}.`
    : `${B.a.label} was your busiest stretch (${n(B.a.count)} books), but ${B.b.label} averaged ${stars(B.b.avg)} stars against ${stars(B.a.avg)}.`;
  B.pc = pc; B.stmtA = `${n(B.a.count)} of ${n(C)} books · ${n(B.a.rated)} rated · avg ${stars(B.a.avg)}`; B.stmtB = `${n(B.b.count)} ${pl(B.b.count, 'book', 'books')} · ${n(B.b.rated)} rated · avg ${stars(B.b.avg)}`;
  B.all = out;
  return B;
}

/* ---------- previous-period comparison: like for like, partial periods date for date ---------- */
function compare(S, P, excl){
  const pv = prevOf(P); if (!pv) return null;
  const now = S.meta.today, partial = P.to > now && P.from <= now;
  let cur = S.rows.filter(x => x.st === 'completed' && !excl.has(x.id) && placeIn(x.fin, P) === 'in');
  let prevRows = S.rows.filter(x => x.st === 'completed' && placeIn(x.fin, pv.P) === 'in');
  let window = '';
  if (partial) { const el = keyDays(now) - keyDays(P.from), cut = daysKey(keyDays(pv.P.from) + el), W = {...pv.P, to:cut}, C2 = {...P, to:now};
    cur = cur.filter(x => placeIn(x.fin, C2) === 'in'); prevRows = prevRows.filter(x => placeIn(x.fin, W) === 'in');
    const a = keyToDate(P.from), b = keyToDate(now); window = `${md3(a.m, a.d)} to ${md3(b.m, b.d)}`; }
  const ok = S.meta.libEarliest != null && S.meta.libEarliest < P.from && prevRows.length > 0;
  return {ok, cur:cur.length, prev:prevRows.length, partial, window, prevLabel:pv.word, curLabel:'this ' + P.word, delta:ok ? cur.length - prevRows.length : null};
}

/* ---------- highlights: books that defined the period. Automatic picks are labelled as ratings, not favorites. ---------- */
function highlights(A, E, o){
  const byId = Object.fromEntries(E.map(x => [x.id, x]));
  const picks = (o.picks || []).map(id => byId[id]).filter(Boolean).slice(0, 5);
  const item = (x, kind) => ({id:x.id, t:x.t, au:x.a.join(' & '), rt:x.rt, cv:x.cv, fav:o.fav === x.id, kind, len:x.len, f:x.f});
  if (picks.length) return {kind:'picks', label:'Chosen by you', items:picks.map(x => item(x, 'pick')), more:0};
  const R = E.filter(x => x.rt != null).sort((a, b) => b.rt - a.rt || dateKey(b.fin) - dateKey(a.fin));
  const five = R.filter(x => x.rt === 5);
  if (five.length) return {kind:'five', label:five.length === 1 ? 'Your five-star read' : 'Your five-star reads', items:five.slice(0, 5).map(x => item(x, 'five')), more:Math.max(0, five.length - 5)};
  if (R.length && R[0].rt >= 4) { const top = R.filter(x => x.rt >= R[0].rt - .5 && x.rt >= 4); return {kind:'top', label:'Your highest-rated reads', items:top.slice(0, 5).map(x => item(x, 'top')), more:Math.max(0, top.length - 5)}; }
  if (E.length && E.length <= 4) return {kind:'all', label:E.length === 1 ? 'The book you finished' : 'Every book you finished', items:E.map(x => item(x, 'all')), more:0};
  return null;
}

/* ---------- choices → the shared recap record ---------- */
function recapValues(A, LR){
  const P = A.P, ov = LR.ov || {}, has0 = k => ov[k] !== undefined && ov[k] !== null && ov[k] !== '';
  const C = A.C, books = has0('books') ? Math.max(C, ov.books) : C;
  const fm = [['physical', 'physical'], ['ebook', 'ebook'], ['audio', 'audiobook'], ['mixed', 'mixed']];
  const formats = A.fmt.unknown === C && !has0('books') ? [] : FORMATS.map(f => ({...f, count:A.fmt[fm.find(x => x[0] === f.id)[1]]})).filter(f => f.count > 0);
  const st = {};
  const pagesShow = A.pages.nApp > 0 && A.pages.nCounted > 0 && A.pages.ratio >= .75;
  const pages = has0('pages') ? ov.pages : pagesShow ? A.pages.total : null;
  st.pages = has0('pages') ? 'override' : !A.pages.nApp ? 'none' : !A.pages.nCounted ? 'unknown' : A.pages.useEst ? 'estimate' : A.pages.complete ? 'library' : pagesShow ? 'incomplete' : 'hidden';
  const audioShow = A.audio.nKnown > 0 && A.audio.nKnown / Math.max(1, A.audio.nApp) >= .75;
  const audioMin = has0('audioMin') ? ov.audioMin : audioShow ? A.audio.min : null;
  st.audio = has0('audioMin') ? 'override' : !A.audio.nApp ? 'none' : !A.audio.nKnown ? 'unknown' : A.audio.complete ? 'library' : audioShow ? 'incomplete' : 'hidden';
  const listenShow = A.listen.nKnown > 0 && A.listen.nKnown / Math.max(1, A.listen.nApp) >= .75;
  const listenMin = has0('listenMin') ? ov.listenMin : listenShow ? A.listen.min : null;
  st.listen = has0('listenMin') ? 'override' : !A.listen.nApp ? 'none' : !A.listen.nKnown ? 'unknown' : A.listen.complete ? 'library' : listenShow ? 'incomplete' : 'hidden';
  const avg = has0('rating') ? ov.rating : A.avg; st.rating = has0('rating') ? 'override' : A.avg == null ? 'none' : A.rated < C ? 'incomplete' : 'library';
  const five = has0('five') ? Math.min(ov.five, books) : A.rated ? A.five : null; st.five = has0('five') ? 'override' : A.rated ? (A.rated < C ? 'incomplete' : 'library') : 'none';
  st.books = has0('books') && ov.books > C ? 'override' : 'library';
  const goal = /^\d+$/.test(String(LR.goal || '').trim()) && +LR.goal > 0 && P.kind !== 'all' ? +LR.goal : null;
  const fav = A.hl && A.hl.items.find(x => x.fav) ? A.hl.items.find(x => x.fav).t : (LR.fav && A.E.find(x => x.id === LR.fav) ? A.E.find(x => x.id === LR.fav).t : '');
  const v = {kind:P.kind === 'month' ? 'month' : 'year', year:P.year, month:P.month || 1, name:clean(LR.name).replace(/\s+/g, ' ').slice(0, 60), handle:(h => h && /^[A-Za-z0-9._]{1,30}$/.test(h) ? '@' + h : '')(clean(LR.handle).replace(/^@+/, '')),
    books, goal, pages, audioMin, listenMin, formats, formatsComplete:formats.length > 0 && A.fmt.unknown === 0 && books === C,
    genreMode:'rows', genres:A.genres.map(g => ({label:g.label, count:g.count})), topExplicit:null,
    author:A.topAuthor ? {name:A.topAuthor.name, count:A.topAuthor.count} : null,
    rating:avg == null ? null : avg, five, fav,
    twist:'', twistSupport:'', twistEmph:'', twistCite:'',
    rated:has0('rating') || has0('five') ? null : (A.rated || null), rereads:A.rereads || null, favAuthor:'', longTitle:'', longPages:null};
  /* the reader's own Plot Twist, written in Your story, lives with the library recap */
  const m = LR.mine || {}; v.twist = clean(m.twist).slice(0, 160); v.twistSupport = clean(m.support).slice(0, 140);
  v.twistEmph = clean(m.emph) && v.twist.toLowerCase().includes(clean(m.emph).toLowerCase()) ? clean(m.emph) : '';
  v.twistCite = ['genre','author','format','stars','goal'].includes(m.cite) ? m.cite : '';
  return {v, st};
}
/* a short qualifier printed on the Every Page Counts slide whenever a library figure is partial, estimated or overridden */
function libNoteOf(A, st, d){
  const inP = {month:`in ${d.period.name}`, quarter:`in ${d.period.short}`, year:`in ${d.period.year}`, custom:'in this stretch', all:''}[d.period.kind];
  const bits = [];
  if (d.pages > 0) bits.push(st.pages === 'override' ? 'Pages: your figure' : st.pages === 'estimate' ? `Pages include ${n(A.pages.nEst)} ${pl(A.pages.nEst, 'estimate', 'estimates')}` : st.pages === 'incomplete' ? `Pages known for ${n(A.pages.nCounted)} of ${n(A.pages.nApp)} reads` : '');
  if (d.audio) bits.push(st.audio === 'override' ? 'Audio: your figure' : st.audio === 'incomplete' ? `Durations for ${n(A.audio.nKnown)} of ${n(A.audio.nApp)} audiobooks` : '');
  if (d.listen && st.listen === 'incomplete') bits.push(`Listening for ${n(A.listen.nKnown)} of ${n(A.listen.nApp)}`);
  const head = d.pages > 0 || d.audio ? `In books completed${inP ? ' ' + inP : ''}` : '';
  return [head, ...bits.filter(Boolean)].filter(Boolean).join(' · ');
}
