
/* =====================================================================
   22. PHASE 4.2 — LIBRARY-POWERED RECAPS: state, curation and the Create Recap panel.
       The recap keeps its own choices (period, exclusions, recap-only adjustments, highlights,
       story, slide preferences) and a snapshot of the records it was calculated from.
       It never writes to the library: corrections happen in My Library, then you recalculate.
   ===================================================================== */
const pkey = s => s.kind === 'month' ? `m${s.y}-${s.m}` : s.kind === 'quarter' ? `q${s.y}-${s.q}` : s.kind === 'custom' ? `c${s.from}_${s.to}` : s.kind === 'all' ? 'all' : `y${s.y}`;
const LR_SLIDE_IDS = ['pages', 'type', 'twist', 'awards', 'persona', 'books', 'eras', 'between', 'extremes', 'unfinished', 'chapters'];
const LR_BLANK = () => ({v:1, sel:defaultSel(), name:'', handle:'', goals:{}, est:true, excl:[], ov:{}, snap:null, prevSnap:null, story:STORY_EMPTY(), slides:{}, hl:{picks:[], fav:null}, mine:{twist:'', support:'', emph:'', cite:''}, savedAt:null});
function sanitizeLR(x){
  const L = LR_BLANK(); if (!x || typeof x !== 'object') return L;
  const s = x.sel || {}, t = today();
  L.sel = {kind:['month', 'quarter', 'year', 'custom', 'all'].includes(s.kind) ? s.kind : 'year', y:int(s.y, 1900, t.y + 1) || t.y, m:int(s.m, 1, 12) || t.m, q:int(s.q, 1, 4) || Math.ceil(t.m / 3),
    from:parseISO(s.from) ? s.from : L.sel.from, to:parseISO(s.to) ? s.to : L.sel.to};
  L.name = str(x.name, 60); L.handle = str(x.handle, 31);
  if (x.goals && typeof x.goals === 'object') Object.keys(x.goals).slice(0, 200).forEach(k => { const g = int(x.goals[k], 1, 99999); if (g) L.goals[str(k, 40)] = g; });
  L.est = x.est !== false;
  L.excl = Array.isArray(x.excl) ? x.excl.filter(k => typeof k === 'string').slice(0, 5000) : [];
  if (x.ov && typeof x.ov === 'object') Object.keys(x.ov).slice(0, 200).forEach(k => { const o = x.ov[k]; if (!o || typeof o !== 'object') return; const c = {};
    ['books', 'pages', 'audioMin', 'listenMin', 'five'].forEach(f => { const v = int(o[f], 0, 999999); if (v != null) c[f] = v; });
    if (typeof o.rating === 'number' && o.rating >= 0 && o.rating <= 5) c.rating = Math.round(o.rating * 100) / 100;
    if (Object.keys(c).length) L.ov[str(k, 40)] = c; });
  const okSnap = z => z && typeof z === 'object' && Array.isArray(z.rows) && Array.isArray(z.undated) && z.sel && z.meta ? z : null;
  L.snap = okSnap(x.snap); L.prevSnap = okSnap(x.prevSnap);
  L.story = sanitizeStory(x.story, false);
  if (x.slides && typeof x.slides === 'object') LR_SLIDE_IDS.forEach(k => { if (['on', 'off'].includes(x.slides[k])) L.slides[k] = x.slides[k]; });
  const h = x.hl || {}; L.hl = {picks:Array.isArray(h.picks) ? h.picks.filter(k => typeof k === 'string').slice(0, 5) : [], fav:typeof h.fav === 'string' ? h.fav : null};
  const m = x.mine || {}; L.mine = {twist:str(m.twist, 160), support:str(m.support, 140), emph:str(m.emph, 40), cite:str(m.cite, 10)};
  L.savedAt = +x.savedAt || null;
  return L;
}
let LR = sanitizeLR(store.get(LR_KEY));
const LRUI = {adj:null, undOpen:false, libGen:0, sigGen:-1, freshSig:null, A:null, st:null, cur:null, plan:null, afterImport:false, justRecalc:false};
let tLR;
function lrSave(now){
  clearTimeout(tLR);
  const go = () => { LR.savedAt = Date.now(); const ok = store.set(LR_KEY, LR); const el = $('lr-save'); if (el) el.textContent = ok === false ? 'Couldn’t save on this device' : `Saved on this device · ${hhmm(LR.savedAt)}`; };
  if (now) go(); else tLR = setTimeout(go, 300);
}
/* the library tells us when it changes; the recap then offers to recalculate rather than changing under you */
function lrLibChanged(){
  LRUI.libGen++; LRUI.justRecalc = false;
  /* a snapshot that held nothing has nothing to protect: take the new records straight away */
  if (LR.snap && !LR.snap.rows.length && !LR.snap.undatedN) { LR.snap = null; LR.prevSnap = null; }
  if (state.mode === 'lib') { if (!LR.snap) recompute(); else lrDrawPanel(); }
}
const lrHasLib = () => MY.readings.some(r => r.status === 'completed' || r.status === 'dnf');
function lrFreshSig(){
  if (LRUI.sigGen !== LRUI.libGen || !LRUI.freshSig || LRUI.freshSig.k !== pkey(LR.sel)) { const S = snapshot(MY, LR.sel); LRUI.freshSig = {k:pkey(LR.sel), sig:S ? S.sig : null}; LRUI.sigGen = LRUI.libGen; }
  return LRUI.freshSig.sig;
}
function lrEnsureSnap(){
  if (!ready) return null;
  if (!LR.snap || pkey(LR.snap.sel) !== pkey(LR.sel)) { const S = snapshot(MY, LR.sel); if (S) { LR.snap = S; LR.prevSnap = null; lrSave(); } else return null; }
  return LR.snap;
}

/* ---------- curation: which slides tell this period best ---------- */
const LR_ORDER = ['cover', 'count', 'chapters', 'pages', 'type', 'eras', 'books', 'between', 'twist', 'extremes', 'unfinished', 'awards', 'persona', 'wrap'];
const LR_TARGET = {month:7, quarter:8, year:12, custom:8, all:12};
const LR_RANGE = {month:'4–7', quarter:'5–8', year:'8–12', custom:'5–8', all:'8–12'};
const LR_WHYNOT = {pages:'No pages, listening or formats recorded for these books.', type:'No genres or repeat authors recorded for these books.', twist:'No pattern is strong enough to call yet.',
  awards:'No award has a clear winner yet. You can give your own in Reading Awards.', persona:'No reading personality fits these numbers yet.',
  books:'Rate some of these books, or choose highlights below, and this slide appears.', eras:'No clear change in what you read from one stretch to the next.',
  between:'Needs at least 6 books, most of them rated, with a group you read most and a different group you rated at least half a star higher.',
  extremes:'Needs known page counts for books of clearly different lengths, or two audiobooks with known durations.', unfinished:'No books set aside (DNF) in this period.',
  chapters:'Needs at least 3 dated finishes spread across the period. Weekly views need exact days.'};
/* insights that would repeat a dedicated slide already in the carousel */
const LR_COVERS = {btl:'between', 'era-shift':'eras', 'era-stable':'eras', 'extremes-range':'extremes', 'long-books':'extremes', 'dnf-pattern':'unfinished', 'activity-peak':'chapters', 'activity-steady':'chapters', longest:'extremes', 'genre-favorite':'type', 'genre-loyalty':'type'};
/* soft: You Had a Type shows the leading genre, so a genre twist gives way to a different pattern when there is one, but stays if it's the only one */
const LR_SOFT = new Set(['type']);
function lrStrength(id, d){
  const A = d.lib;
  switch (id) {
    case 'pages': return 80; case 'type': return 76; case 'twist': return 70; case 'between': return 74;
    case 'books': return A.hl && (A.hl.kind === 'picks' || A.hl.kind === 'five') ? 68 : A.hl && A.hl.kind === 'top' ? 56 : 42;
    case 'chapters': return d.period.kind === 'year' || d.period.kind === 'all' ? 66 : 54;
    case 'eras': return A.eras && A.eras.mode === 'shift' ? 64 : 48;
    case 'extremes': return 57; case 'unfinished': return A.dnf && A.dnf.n >= 2 ? 52 : 44;
    case 'awards': return d.story.awards.length >= 2 ? 60 : 46; case 'persona': return 58;
  }
  return 0;
}
function lrCurate(d, S){
  const P = d.period, st = d.story, C = d.completed;
  const avail = id => id === 'awards' ? st.awards.length > 0 : id === 'persona' ? !!st.persona : id === 'twist' ? !!d.insight : SLIDES[SLIDE_IX[id]].ok(d);
  let target = LR_TARGET[P.kind] || 8; if (C <= 2) target = Math.min(target, 5); else if (C <= 5) target = Math.min(target, 7);
  const pref = id => id === 'awards' || id === 'persona' ? S.show[id] : (LR.slides[id] || 'auto');
  const plan = {}, chosen = new Set(['cover', 'count', 'wrap']);
  LR_SLIDE_IDS.forEach(id => { plan[id] = {id, pref:pref(id), ok:avail(id)}; });
  LR_SLIDE_IDS.forEach(id => { if (plan[id].ok && plan[id].pref === 'on') chosen.add(id); });
  const auto = LR_SLIDE_IDS.filter(id => plan[id].ok && plan[id].pref === 'auto').sort((a, b) => lrStrength(b, d) - lrStrength(a, d));
  for (const id of auto) { if (chosen.size >= target) break; chosen.add(id); }
  LR_SLIDE_IDS.forEach(id => { const p = plan[id]; p.on = chosen.has(id);
    p.why = !p.ok ? LR_WHYNOT[id] : p.pref === 'off' ? 'Left out by you.' : p.pref === 'on' ? 'Included by you.' : p.on ? 'Picked automatically: there’s enough here to say something real.' : `Left out to keep this ${P.word} at ${target} slides. Choose On to add it.`; });
  return {ids:LR_ORDER.filter(id => chosen.has(id)), plan, target};
}

/* ---------- build: the same validate → buildRecap → derive → tell path as a manual recap ---------- */
const LR_EMPTY_RES = {ok:false, v:{}, err:{}, note:{}};
function lrBuild(story){
  LRUI.A = null; LRUI.st = null; LRUI.plan = null;
  if (!ready) return {RES:LR_EMPTY_RES, D:null, deck:[]};
  const S = lrEnsureSnap(); if (!S) return {RES:LR_EMPTY_RES, D:null, deck:[]};
  const A = analyze(S, {excl:LR.excl, est:LR.est, fav:LR.hl.fav, picks:LR.hl.picks});
  const k = pkey(LR.sel), cfg = {...LR, ov:LR.ov[k] || {}, goal:LR.goals[k] || '', fav:LR.hl.fav};
  const {v, st} = recapValues(A, cfg); LRUI.A = A; LRUI.st = st; LRUI.v = v;
  if (!(v.books > 0)) return {RES:{ok:false, v, err:{}, note:{}}, D:null, deck:[]};
  const r = buildRecap(v); r.period = A.P;
  const d = derive(r); d.lib = A; d.libSt = st; d.coverOf = id => id && COVERS[id] ? COVERS[id] : null; d.libNote = libNoteOf(A, st, d);
  tell(d, story);
  const cur = lrCurate(d, story);
  /* Plot Twist on Auto: skip an insight a dedicated slide in this carousel already makes */
  if (story.pick === 'auto' && d.insight && LR_COVERS[d.insight.id] && cur.ids.includes(LR_COVERS[d.insight.id])) {
    const alt = d.story.sug.find(i => !i.fallback && !(LR_COVERS[i.id] && cur.ids.includes(LR_COVERS[i.id])));
    if (alt) { d.insight = d.story.ins = renderInsight(alt, story, d); d.story.autoId = alt.id; }
    else if (!LR_SOFT.has(LR_COVERS[d.insight.id])) { d.insight = d.story.ins = null; d.story.autoId = null; cur.ids = cur.ids.filter(id => id !== 'twist'); cur.plan.twist.on = false; cur.plan.twist.why = 'The pattern it would show already has its own slide here.'; }
  }
  d.story.showAwards = cur.ids.includes('awards'); d.story.showPersona = cur.ids.includes('persona');
  d.deck = cur.ids; LRUI.plan = cur;
  return {RES:{ok:true, v, err:{}, note:{}}, D:d, deck:cur.ids.map(id => SLIDE_IX[id])};
}

/* ---------- the panel ---------- */
const MON3L = MONTHS.map(m => m.slice(0, 3));
const longDate = k => { const x = keyToDate(k); return `${MONTHS[x.m - 1]} ${x.d}, ${x.y}`; };
const whenAt = t => { const z = new Date(t); return `${MONTHS[z.getMonth()].slice(0, 3)} ${z.getDate()}, ${hhmm(t)}`; };
const fmtH = m => m == null ? '' : m < 60 ? `${n(m)} min` : `${n(Math.round(m / 6) / 10)} hours`;
function lrPeriodHelp(P){
  if (!P) return '';
  if (P.kind === 'all') return 'Every completed book in your library, including books with no finish date.';
  const now = todayKey(), part = P.from <= now && P.to > now;
  return `${longDate(P.from)} to ${longDate(P.to)}, both days included.${part ? ` This ${P.word} isn’t over: books finished through ${longDate(now).replace(/, \d{4}$/, '')} count so far.` : ''} Books count by the date you finished them; set-aside books by the date you stopped.`;
}
function lrDrawPeriod(){
  const s = LR.sel, t = today();
  $('lr-kinds').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === s.kind));
  if (!$('lr-m').options.length) $('lr-m').innerHTML = MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join('');
  const ys = [...new Set(MY.readings.flatMap(r => [r.finished && r.finished.y, r.abandoned && r.abandoned.y]).filter(Boolean).concat([t.y, s.y]))].sort((a, b) => b - a);
  $('lr-y').innerHTML = ys.map(y => `<option value="${y}">${y}</option>`).join('');
  $('lr-m').value = s.m; $('lr-q').value = s.q; $('lr-y').value = s.y; $('lr-from').value = s.from; $('lr-to').value = s.to;
  $('lr-w-m').hidden = s.kind !== 'month'; $('lr-w-q').hidden = s.kind !== 'quarter'; $('lr-w-y').hidden = !['month', 'quarter', 'year'].includes(s.kind);
  $('lr-w-from').hidden = $('lr-w-to').hidden = s.kind !== 'custom';
  const P = periodFor(s, null);
  $('lr-per-err').textContent = s.kind === 'custom' && !P ? 'Choose a start date on or before the end date.' : '';
  $('lr-per-help').textContent = lrPeriodHelp(P);
  $('lr-per-sum').textContent = P ? P.label : '';
}
function lrDrawSnap(){
  const S = LR.snap, el = $('lr-snap'); if (!S || !ready) { el.innerHTML = ''; return; }
  const changed = lrFreshSig() !== S.sig;
  let h = '';
  if (LRUI.justRecalc && LR.prevSnap && !changed) h = `<div class="alert soft"><b>Recalculated from your library as it is now.</b>Your period, adjustments, highlights, story and slide choices were kept. Anything that no longer fits is flagged.<div class="acts-row"><button type="button" class="btn sm" data-lr="undo-recalc">Go back to the earlier version</button></div></div>`;
  else if (changed) h = `<div class="alert"><b>Your library has changed since this recap was calculated.</b>The slides still show the books as they were on ${whenAt(S.at)}, so nothing moves without you. Recalculate to include your changes; your own choices are kept.<div class="acts-row"><button type="button" class="btn sm pri" data-lr="recalc">Recalculate</button></div></div>`;
  el.innerHTML = h;
}
function lrSrcBanner(A){
  const P = A ? A.P : periodFor(LR.sel, null);
  const stamp = LR.snap ? ` Calculated from My Library on ${whenAt(LR.snap.at)}.` : '';
  $('lr-src').innerHTML = `<span class="lr-badge">FROM YOUR LIBRARY</span><b>${A ? `${n(A.C)} ${pl(A.C, 'book', 'books')} completed${P && P.kind !== 'all' ? ' · ' + e(P.label) : ' · all time'}` : 'Your library'}</b><p>Every number comes from your own reading records.${stamp} Your own typed numbers and the demo are kept separately and never mixed in.</p>`;
}
const meter = (a, b) => b ? `<span class="lr-meter" aria-hidden="true"><i style="width:${Math.round(a / b * 100)}%"></i></span>` : '';
function lrDrawCov(A){
  const C = A.C, li = (k, a, b, note, extra = '') => `<li><span class="k">${k}</span><span class="v"><b>${n(a)}</b> of ${n(b)}</span>${meter(a, b)}${note ? `<small>${note}</small>` : ''}${extra}</li>`;
  let h = '<ul class="lr-cov">';
  const unc = A.uncertain.length, und = A.undatedN;
  const dateNote = [unc ? `${n(unc)} ${pl(unc, 'book has a', 'books have a')} partial date that might fall in this ${A.P.word}, so ${pl(unc, 'it isn’t', 'they aren’t')} counted.` : '', und ? `${n(und)} completed ${pl(und, 'book has', 'books have')} no finish date and only count in an all-time recap.` : ''].filter(Boolean).join(' ');
  const undList = (unc || und) ? `<details class="why lr-und"${LRUI.undOpen ? ' open' : ''}><summary>Review ${unc && und ? 'these books' : unc ? 'uncertain dates' : 'undated books'}</summary><p>${[...A.uncertain.map(x => `${e(x.t)} <span class="m">(finished ${e(fmtDate(x.fin))})</span>`), ...A.undated.slice(0, 40).map(x => `${e(x.t)} <span class="m">(no date)</span>`)].join('<br>')}${und > 40 ? `<br>…and ${n(und - 40)} more` : ''}</p><p>Add exact dates in My Library and recalculate to count them.</p></details>` : '';
  h += `<li><span class="k">Books with a finish date in this ${e(A.P.word)}</span><span class="v"><b>${n(C)}</b></span>${dateNote ? `<small>${dateNote}</small>` : ''}${undList}</li>`;
  if (C) {
    h += li('Format recorded', C - A.fmt.unknown, C, A.fmt.unknown ? 'Books without a format are left out of format shares and page totals.' : '');
    h += li('Rated by you', A.rated, C, A.rated < C ? `Averages use only the ${n(A.rated)} rated ${pl(A.rated, 'book', 'books')}.` : '');
    h += li('Genre recorded', C - A.gUnknown, C, A.gUnknown ? `Shown as “genre unknown”, never guessed.` : '');
    if (A.pages.nApp) h += li('Page count known (print and ebook)', A.pages.nKnown, A.pages.nApp, A.pages.nEst ? `${n(A.pages.nEst)} more ${pl(A.pages.nEst, 'has', 'have')} an estimate you accepted${A.pages.useEst ? ', included and labelled' : ', not included'}.` : '');
    if (A.audio.nApp) h += li('Audiobook length known', A.audio.nKnown, A.audio.nApp, '');
    if (A.listen.nApp) h += li('Listening time recorded', A.listen.nKnown, A.listen.nApp, 'Only time you recorded. It’s never worked out from playback speed.');
    h += li('Cover image', A.cov.covers, C, A.cov.covers < C ? 'Slides use designed placeholders for the rest.' : '');
  }
  h += '</ul>';
  const missing = C && (A.pages.nKnown + A.pages.nEst < A.pages.nApp || A.audio.nKnown < A.audio.nApp || A.cov.covers < C);
  h += `<div class="lr-acts">${missing ? '<button type="button" class="btn sm" data-lr="enrich">Find missing details</button>' : ''}<button type="button" class="btn sm" data-lr="tolib">Edit books in My Library</button></div>`;
  if (missing) h += '<p class="help">Optional. Lookups only fill blanks you approve, then come back and recalculate.</p>';
  $('lr-cov').innerHTML = h;
}
const SRC = {library:'', override:'<span class="src ov">Your figure</span>', estimate:'<span class="src es">Includes estimates</span>', incomplete:'<span class="src in">Partial</span>', hidden:'<span class="src in">Not shown</span>'};
function lrDrawStats(A, st, v){
  const C = A.C, k = pkey(LR.sel), ov = LR.ov[k] || {}, P = A.P, inP = P.kind === 'all' ? 'in your library' : `in ${P.label}`;
  const adj = (key, label) => LRUI.adj === key ? `<div class="ovf"><label class="sr" for="lr-ov-in">${label}</label><input type="text" inputmode="decimal" id="lr-ov-in" value="${ov[key] != null ? ov[key] : ''}" maxlength="7"><button type="button" class="btn sm pri" data-lr="ov-apply" data-k="${key}">Use this number</button>${ov[key] != null ? `<button type="button" class="btn sm" data-lr="ov-clear" data-k="${key}">Use library value</button>` : ''}<button type="button" class="link" data-lr="ov-cancel">Cancel</button><p class="err" id="lr-ov-err"></p></div>`
    : `<button type="button" class="adj" data-lr="ov-open" data-k="${key}">${ov[key] != null ? 'Change' : 'Adjust'}</button>`;
  const rows = [];
  const bookSub = [A.works !== C ? `${n(A.works)} unique ${pl(A.works, 'work', 'works')}` : '', A.rereads ? `${n(A.rereads)} ${pl(A.rereads, 'reread', 'rereads')}` : ''].filter(Boolean).join(' · ');
  rows.push(['Books completed', `<b>${n(v.books)}</b>${st.books === 'override' ? SRC.override + `<span class="sub2">${n(C)} from your library plus ${n(v.books - C)} you added for this recap only. Details below cover the ${n(C)} in your library.</span>` : ''}${bookSub ? `<span class="sub2">${bookSub}</span>` : ''}${adj('books', 'Books completed, including any not in your library')}`]);
  if (A.dnf) rows.push(['Set aside (DNF)', `<b>${n(A.dnf.n)}</b><span class="sub2">Counted separately, never as completed.</span>`]);
  rows.push(['Authors', A.authorsN ? `<b>${n(A.authorsN)}</b> ${pl(A.authorsN, 'author', 'authors')}${A.multiAuthor ? '<span class="sub2">Every credited author counts, so co-written books count for each.</span>' : ''}${A.topAuthor ? `<span class="sub2">Most read: ${e(A.topAuthor.name)} (${n(A.topAuthor.count)})</span>` : A.authorTie ? `<span class="sub2">Most read, tied: ${e(listOr(A.authorTie.map(a => a.name)).replace(' or ', ' and '))} (${n(A.authorTie[0].count)} each)</span>` : ''}` : '<span class="none">None recorded</span>']);
  if (A.pages.nApp || ov.pages != null) {
    const p = A.pages, val = v.pages;
    const sub = st.pages === 'override' ? `Your library has ${n(p.known)} recorded pages across ${n(p.nKnown)} of ${n(p.nApp)} print and ebook reads.`
      : st.pages === 'hidden' ? `${n(p.total)} recorded pages across ${n(p.nCounted)} of ${n(p.nApp)} print and ebook reads. Too few are known to put a total on your slides.`
      : st.pages === 'unknown' ? 'No page counts recorded for these books.'
      : `${p.useEst ? `${n(p.known)} recorded + ${n(p.est)} estimated` : `${n(p.total)} recorded pages`} across ${n(p.nCounted)} of ${n(p.nApp)} print and ebook reads${p.unknownFmt ? `; ${n(p.unknownFmt)} ${pl(p.unknownFmt, 'book has', 'books have')} no format` : ''}. Pages in books completed ${inP}.`;
    rows.push(['Pages', `${val != null ? `<b>${n(val)}</b>` : '<span class="none">Not on slides</span>'}${SRC[st.pages] || ''}<span class="sub2">${sub}</span>${adj('pages', 'Pages')}`]);
  }
  if (A.audio.nApp || ov.audioMin != null) {
    const a = A.audio;
    rows.push(['Audiobook length', `${v.audioMin != null ? `<b>${e(fmtH(v.audioMin))}</b>` : '<span class="none">Not on slides</span>'}${SRC[st.audio] || ''}<span class="sub2">${a.nKnown ? `${e(fmtH(a.min))} known across ${n(a.nKnown)} of ${n(a.nApp)} audiobooks.` : 'No durations recorded.'} Never converted into pages.</span>${adj('audioMin', 'Audiobook length in minutes')}`]);
  }
  if (A.listen.nApp || ov.listenMin != null) rows.push(['Listening time', `${v.listenMin != null ? `<b>${e(fmtH(v.listenMin))}</b>` : '<span class="none">Not on slides</span>'}${SRC[st.listen] || ''}<span class="sub2">${A.listen.nKnown ? `Recorded for ${n(A.listen.nKnown)} of ${n(A.listen.nApp)} audiobooks.` : 'Not recorded for these audiobooks.'}</span>${adj('listenMin', 'Listening time in minutes')}`]);
  const F = A.fmt, fl = [['physical', 'physical'], ['ebook', 'ebook'], ['audiobook', 'audio'], ['mixed', 'mixed'], ['unknown', 'unknown']].filter(([k2]) => F[k2]).map(([k2, w]) => `${n(F[k2])} ${w}`);
  if (C) rows.push(['Formats', fl.join(' · ') || '<span class="none">None recorded</span>']);
  rows.push(['Average rating', `${v.rating != null ? `<b>${e(stars(v.rating))}</b> / 5` : '<span class="none">No ratings</span>'}${SRC[st.rating] || ''}<span class="sub2">${A.rated ? `From ${n(A.rated)} of ${n(C)} books you rated. Unrated books are left out, not counted as zero.` : 'Rate books in My Library to see this.'}</span>${A.rated || ov.rating != null ? adj('rating', 'Average rating, 0 to 5') : ''}`]);
  if (A.rated || ov.five != null) rows.push(['Five-star reads', `<b>${n(v.five)}</b>${SRC[st.five] || ''}<span class="sub2">${A.rated ? `${n(A.five)} of ${n(A.rated)} rated (${Math.round(A.fivePct)}%)` : ''}</span>${adj('five', 'Five-star reads')}`]);
  if (A.avgLen) rows.push(['Average length', `<b>${n(A.avgLen.avg)}</b> pages<span class="sub2">Edition page counts, ${A.avgLen.n < A.avgLen.of ? `known for ${n(A.avgLen.n)} of ${n(A.avgLen.of)} books` : 'all known'}.</span>`]);
  if (A.genres.length) { const tg = A.topGenres; rows.push(['Top genre', `${tg.length === 1 ? `<b>${e(tg[0].label)}</b> (${n(tg[0].count)})` : `Tied: ${tg.map(g => `<b>${e(g.label)}</b>`).join(', ')} (${n(tg[0].count)} each)`}${A.gUnknown ? `<span class="sub2">${n(A.gUnknown)} with genre unknown${tg.length === 1 && !A.gTopCertain ? ', so the lead isn’t certain' : ''}.</span>` : ''}`]); }
  if (A.prev && A.prev.ok) rows.push([`Compared with ${e(A.prev.prevLabel)}`, `<b>${n(A.prev.cur)}</b> vs ${n(A.prev.prev)}${A.prev.partial ? `<span class="sub2">Same dates in both: ${e(A.prev.window)}.</span>` : ''}`]);
  else if (A.prev && P.kind !== 'all' && P.kind !== 'custom') rows.push([`Compared with ${e(A.prev.prevLabel)}`, `<span class="none">Not compared: ${A.prev.prev === 0 && A.S.meta.libEarliest != null && A.S.meta.libEarliest < P.from ? `no completed books recorded ${e(A.prev.prevLabel)}` : 'your library has no earlier records to compare with'}.</span>`]);
  if (P.kind !== 'all') rows.push(['Reading goal', v.goal ? `<b>${n(C)}</b> of ${n(v.goal)} (${Math.round(v.books / v.goal * 100)}%)<span class="sub2">Your goal for this ${e(P.word)}. Change it under Name, goal and options.</span>` : '<span class="none">None set for this period</span>']);
  $('lr-stats').innerHTML = `<dl>${rows.map(([k2, h]) => `<dt>${k2}</dt><dd>${h}</dd>`).join('')}</dl>`;
}
function lrDrawRecs(A){
  const S = A.S, P = A.P, ex = new Set(LR.excl);
  const inRows = S.rows.filter(x => (x.st === 'completed' || x.st === 'dnf') && placeIn(dateOf(x), P) === 'in');
  const FMTL = {physical:'Physical', ebook:'Ebook', audiobook:'Audiobook', mixed:'Mixed', unknown:'Format unknown'};
  const pgTxt = x => x.st === 'dnf' ? (x.ppg != null ? `${n(x.ppg)} pages read` : '') : x.pg != null ? `${n(x.pg)} pages${x.ps === 'est' ? ' (estimate)' : x.ps === 'read' ? ' read' : ''}` : x.am ? fmtH(x.am) : PRINTF(x.f) ? 'Pages unknown' : '';
  const row = x => `<tr class="${ex.has(x.id) ? 'off' : ''}"><td><input type="checkbox" data-lrx="${e(x.id)}" ${ex.has(x.id) ? '' : 'checked'} aria-label="Include ${e(x.t)} in this recap"></td>
    <td><span class="t">${e(x.t)}</span>${x.rr ? ' <span class="m">· reread</span>' : ''}<br><span class="m">${e(x.a.join(', ') || 'Author unknown')}${x.g ? ' · ' + e(x.g) : ''}</span></td>
    <td class="m">${x.st === 'dnf' ? 'Set aside ' + e(fmtDate(x.ab)) : e(fmtDate(x.fin))}<br>${e(FMTL[x.f] || '')}${pgTxt(x) ? ' · ' + e(pgTxt(x)) : ''}${x.rt != null ? ` · ${e(stars(x.rt))}★` : ''}</td>
    <td><button type="button" data-lre="${e(x.w)}|${e(x.id)}">Edit</button></td></tr>`;
  const done = inRows.filter(x => x.st === 'completed').sort((a, b) => dateKey(a.fin) - dateKey(b.fin)), dn = inRows.filter(x => x.st === 'dnf');
  let h = `<p class="help">Untick a book to leave it out of this recap only. Your library isn’t changed. To correct a book, edit it in My Library, then recalculate.</p>`;
  h += done.length ? `<table class="lr-recs"><thead><tr><th><span class="sr">Include</span></th><th>Book</th><th>Finished</th><th></th></tr></thead><tbody>${done.map(row).join('')}</tbody></table>` : '<p class="help">No completed books in this period.</p>';
  if (dn.length) h += `<h3 class="lr-sub">Set aside</h3><table class="lr-recs"><tbody>${dn.map(row).join('')}</tbody></table>`;
  if (A.current.length) h += `<p class="help">${n(A.current.length)} ${pl(A.current.length, 'book is', 'books are')} still in progress or paused and ${pl(A.current.length, 'isn’t', 'aren’t')} counted.</p>`;
  $('lr-recs-b').innerHTML = h;
  const nx = A.excludedRows.length + (A.dnf ? 0 : 0);
  $('lr-recs-sum').textContent = `${n(A.C)} counted${nx ? ` · ${n(nx)} left out` : ''}`;
}
function lrDrawMore(A){
  const k = pkey(LR.sel), P = A ? A.P : periodFor(LR.sel, null);
  if (document.activeElement !== $('lr-name')) $('lr-name').value = LR.name;
  if (document.activeElement !== $('lr-handle')) $('lr-handle').value = LR.handle;
  if (document.activeElement !== $('lr-goal')) $('lr-goal').value = LR.goals[k] || '';
  const allT = !P || P.kind === 'all';
  $('lr-goal').disabled = allT;
  $('lr-goal-h').textContent = allT ? 'Goals belong to a month, quarter, year or custom dates. Choose one of those under Period to set a goal.' : 'Books. Only a goal you set is used; Bookmarked. never invents or divides one.';
  $('lr-goal').previousElementSibling.firstChild.textContent = allT ? 'Reading goal' : `Reading goal for ${P.kind === 'custom' ? 'these dates' : P.label}`;
  const others = Object.keys(LR.goals).filter(g => g !== k).length;
  $('lr-goal-sug').innerHTML = others && !LR.goals[k] ? '<p class="help">Goals are kept for each period separately. A yearly goal is never split into months.</p>' : '';
  $('lr-est').checked = LR.est; $('lr-est-w').hidden = !(A && A.pages.nEst);
  $('lr-est-h').textContent = A && A.pages.nEst ? `${n(A.pages.nEst)} ${pl(A.pages.nEst, 'book has', 'books have')} a typical length you accepted in My Library. Included totals are labelled as estimates.` : 'None of these books has an accepted estimate.';
  $('lr-more-sum').textContent = [LR.name || LR.handle ? 'Named' : '', LR.goals[k] ? `Goal ${LR.goals[k]}` : ''].filter(Boolean).join(' · ') || 'Optional';
}
function lrEmptyBody(){
  const P = periodFor(LR.sel, null);
  if (!ready) return '<div class="alert soft"><b>Opening your library…</b></div>';
  if (!lrHasLib()) return `<div class="alert soft"><b>Your library has no finished books yet.</b>Import the reading history you keep elsewhere, add books in My Library, or type your numbers straight in.<div class="acts-row"><button type="button" class="btn sm pri" data-lr="import">Import reading history</button><button type="button" class="btn sm" data-lr="tolib">Open My Library</button><button type="button" class="btn sm" data-lr="mine">Enter my own numbers</button></div></div>`;
  const A = LRUI.A;
  if (!P) return '';
  const unc = A ? A.uncertain.length : 0, und = A ? A.undatedN : 0;
  return `<div class="alert soft"><b>No books finished ${P.kind === 'all' ? 'in your library' : 'in ' + e(P.label)}.</b>${unc ? `${n(unc)} ${pl(unc, 'book has a', 'books have a')} partial date that might fall here. ` : ''}${und ? `${n(und)} ${pl(und, 'book has', 'books have')} no finish date and count only in an all-time recap. ` : ''}Try another period, or add a finish date in My Library.<div class="acts-row"><button type="button" class="btn sm" data-lr="tolib">Open My Library</button>${und ? '<button type="button" class="btn sm" data-lr="alltime">See all time</button>' : ''}</div></div>`;
}
function lrDrawPanel(){
  lrDrawPeriod(); lrDrawSnap();
  const A = LRUI.A, body = $('lr-body');
  lrSrcBanner(A && A.C ? A : null);
  let em = $('lr-empty'); if (!em) { em = document.createElement('div'); em.id = 'lr-empty'; body.before(em); }
  if (!A || !A.C && !(LRUI.v && LRUI.v.books > 0)) { body.hidden = true; em.hidden = false; em.innerHTML = lrEmptyBody(); lrDrawMore(A); return; }
  body.hidden = false; em.hidden = true; em.innerHTML = '';
  lrDrawCov(A); lrDrawStats(A, LRUI.st, LRUI.v); lrDrawRecs(A); lrDrawMore(A);
  $('lr-save').textContent = LR.savedAt ? `Saved on this device · ${hhmm(LR.savedAt)}` : '';
}
/* story-tab sections that only exist for library recaps */
function lrDrawStory(){
  const d = D, plan = LRUI.plan;
  if (!d || !plan) { $('slides-dyn').innerHTML = '<p class="help">Your carousel is chosen once there are books in this period.</p>'; $('hl-dyn').innerHTML = ''; $('sum-slides').textContent = ''; $('sum-hl').textContent = ''; return; }
  const P = d.period, fixed = id => `<div class="sl-row fixed"><b><span class="no2">${String(plan.ids.indexOf(id) + 1).padStart(2, '0')}</span>${e(slideName(SLIDE_IX[id], d))}</b><span class="sp">Always included.</span><div class="seg"></div></div>`;
  let h = `<p class="help">Bookmarked. picks the slides with the most to say for a ${e(P.word)} (usually ${LR_RANGE[P.kind]} slides) and leaves out ones that would repeat each other. Turn any slide on or off.</p>`;
  h += LR_ORDER.map(id => { if (['cover', 'count', 'wrap'].includes(id)) return fixed(id); const p = plan.plan[id];
    const no = p.on ? String(plan.ids.indexOf(id) + 1).padStart(2, '0') : '––';
    return `<div class="sl-row${p.ok ? '' : ' na'}"><b><span class="no2">${no}</span>${e(slideName(SLIDE_IX[id], d))}</b><span class="sp">${e(p.why)}</span>
      <div class="seg" role="group" aria-label="${e(slideName(SLIDE_IX[id], d))}">${['auto', 'on', 'off'].map(x => `<button type="button" data-lrs="${id}" data-v="${x}" aria-pressed="${p.pref === x}"${!p.ok && x === 'on' ? ' disabled' : ''}>${x === 'auto' ? 'Auto' : x === 'on' ? 'On' : 'Off'}</button>`).join('')}</div></div>`; }).join('');
  $('slides-dyn').innerHTML = h;
  $('sum-slides').textContent = `${plan.ids.length} slides`;
  /* highlights */
  const A = d.lib, E = A.E.slice().sort((a, b) => (b.rt ?? -1) - (a.rt ?? -1) || dateKey(b.fin) - dateKey(a.fin));
  const picks = LR.hl.picks.filter(id => E.some(x => x.id === id));
  let g = `<p class="help">${A.hl ? `On the slide now: <b>${e(A.hl.label)}</b>${A.hl.kind === 'picks' ? '' : ', chosen from your ratings. Pick up to five yourself to replace them'}.` : 'Pick up to five books to feature on The Books That Defined You.'} Mark one as your favorite and it’s called that on your slides; nothing else is.</p>`;
  if (A.topRated && A.topRated.books.length > 1 && !LR.hl.fav) g += `<p class="help">${n(A.topRated.books.length)} books share your top rating of ${e(stars(A.topRated.rt))}. Choose a favorite to break the tie on the Highest Rated award.</p>`;
  g += `<div class="cards">${E.slice(0, 60).map(x => { const on = picks.includes(x.id), fav = LR.hl.fav === x.id;
    return `<label class="hl-row"><input type="checkbox" data-lrh="${e(x.id)}" ${on ? 'checked' : ''} ${!on && picks.length >= 5 ? 'disabled' : ''} aria-label="Feature ${e(x.t)}">${coverHTMLRow(x)}<span><b>${e(x.t)}</b><span class="m">${e(x.a.join(', '))}${x.rt != null ? ` · ${e(stars(x.rt))}★` : ' · unrated'}</span></span><button type="button" class="btn sm${fav ? ' pri' : ''}" data-lrf="${e(x.id)}" aria-pressed="${fav}">${fav ? 'Favorite' : 'Make favorite'}</button></label>`; }).join('')}</div>`;
  if (E.length > 60) g += `<p class="help">Showing your 60 highest-rated books of ${n(E.length)}.</p>`;
  if (picks.length) g += `<div class="acts-row"><button type="button" class="link" data-lr="hl-clear">Clear my picks</button></div>`;
  $('hl-dyn').innerHTML = g;
  $('sum-hl').textContent = picks.length ? `${picks.length} chosen` : A.hl ? 'From your ratings' : 'None yet';
}
const coverHTMLRow = x => x.cv && COVERS[x.cv] ? `<span class="cv"><img src="${COVERS[x.cv]}" alt=""></span>` : `<span class="cv" style="background:${PALS[hash(x.t) % PALS.length][0]}"></span>`;

/* ---------- events ---------- */
function lrSetSel(patch){ LR.sel = {...LR.sel, ...patch}; LRUI.adj = null; LRUI.justRecalc = false; lrSave(); recompute(); }
$('lr-kinds').addEventListener('click', ev => { const b = ev.target.closest('button[data-k]'); if (b) lrSetSel({kind:b.dataset.k}); });
$('lr-m').addEventListener('change', () => lrSetSel({m:+$('lr-m').value}));
$('lr-q').addEventListener('change', () => lrSetSel({q:+$('lr-q').value}));
$('lr-y').addEventListener('change', () => lrSetSel({y:+$('lr-y').value}));
['lr-from', 'lr-to'].forEach(id => $(id).addEventListener('change', () => { const a = $('lr-from').value, b = $('lr-to').value;
  if (!parseISO(a) || !parseISO(b) || a > b) { LR.sel = {...LR.sel, from:a || LR.sel.from, to:b || LR.sel.to}; $('lr-per-err').textContent = 'Choose a start date on or before the end date.'; return; }
  lrSetSel({from:a, to:b}); }));
$('lr-name').addEventListener('input', () => { LR.name = $('lr-name').value.slice(0, 60); lrSave(); clearTimeout(tRe); tRe = setTimeout(recompute, 200); });
$('lr-handle').addEventListener('input', () => { const h = $('lr-handle').value.replace(/^@+/, '').trim(); $('lr-handle-err').textContent = h && !/^[A-Za-z0-9._]{1,30}$/.test(h) ? 'Use letters, numbers, periods or underscores only.' : ''; LR.handle = h.slice(0, 31); lrSave(); clearTimeout(tRe); tRe = setTimeout(recompute, 200); });
$('lr-goal').addEventListener('input', () => { const g = $('lr-goal').value.trim(), k = pkey(LR.sel);
  $('lr-goal-err').textContent = g && !/^\d+$/.test(g) ? 'Use a whole number of books.' : g === '0' ? 'A goal needs at least one book.' : '';
  if (!g) delete LR.goals[k]; else if (/^\d+$/.test(g) && +g > 0) LR.goals[k] = Math.min(99999, +g); lrSave(); clearTimeout(tRe); tRe = setTimeout(recompute, 200); });
$('lr-est').addEventListener('change', () => { LR.est = $('lr-est').checked; lrSave(); recompute(); });
$('lr-go-story').addEventListener('click', () => { setFTab('story'); $('pg-story').scrollIntoView({block:'start', behavior:'smooth'}); });
$('lr-to-lib').addEventListener('click', () => showDest('library'));
$('lr-reset').addEventListener('click', async () => {
  if (!await ask('Start this recap over?', 'This clears the period, adjustments, left-out books, highlights, story and slide choices for your library recap on this device. Your library itself isn’t touched.', 'Start over')) return;
  LR = LR_BLANK(); store.del(LR_KEY); LRUI.adj = null; LRUI.justRecalc = false; LIBRECAP.enter(); recompute(); toast('Library recap cleared. Your books are untouched.');
});
$('pg-lib').addEventListener('change', ev => {
  const x = ev.target.closest('[data-lrx]'); if (!x) return;
  const id = x.dataset.lrx, s = new Set(LR.excl); if (x.checked) s.delete(id); else s.add(id); LR.excl = [...s]; lrSave(); recompute();
});
$('pg-lib').addEventListener('click', async ev => {
  const ed = ev.target.closest('[data-lre]'); if (ed) { const [w, r] = ed.dataset.lre.split('|'); if (MY.works.some(z => z.id === w)) openPanel('edit', w, r); else toast('That book is no longer in your library. Recalculate to update this recap.'); return; }
  const b = ev.target.closest('[data-lr]'); if (!b) return;
  const act = b.dataset.lr, k = pkey(LR.sel);
  if (act === 'recalc') { LR.prevSnap = LR.snap; LR.snap = snapshot(MY, LR.sel); LRUI.justRecalc = true; lrSave(); recompute(); toast('Recalculated from your library.'); }
  else if (act === 'undo-recalc') { if (LR.prevSnap) { LR.snap = LR.prevSnap; LR.prevSnap = null; } LRUI.justRecalc = false; lrSave(); recompute(); toast('Back to the earlier version.'); }
  else if (act === 'enrich') openEnrich();
  else if (act === 'tolib') showDest('library');
  else if (act === 'import') { LRUI.afterImport = true; openImport(); }
  else if (act === 'mine') enter('mine');
  else if (act === 'alltime') lrSetSel({kind:'all'});
  else if (act === 'ov-open') { LRUI.adj = b.dataset.k; lrDrawPanel(); const i = $('lr-ov-in'); if (i) i.focus(); }
  else if (act === 'ov-cancel') { LRUI.adj = null; lrDrawPanel(); }
  else if (act === 'ov-clear') { const o = LR.ov[k] || {}; delete o[b.dataset.k]; if (!Object.keys(o).length) delete LR.ov[k]; LRUI.adj = null; lrSave(); recompute(); toast('Back to the value from your library.'); }
  else if (act === 'ov-apply') {
    const f = b.dataset.k, raw = $('lr-ov-in').value.trim(), A = LRUI.A, err = $('lr-ov-err');
    let val = null;
    if (f === 'rating') { const x = Number(raw); if (!(raw !== '' && x >= 0 && x <= 5)) { err.textContent = 'Use a rating from 0 to 5, like 4.25.'; return; } val = Math.round(x * 100) / 100; }
    else { if (!/^\d+$/.test(raw)) { err.textContent = 'Use a whole number.'; return; } val = +raw;
      if (f === 'books' && val < A.C) { err.textContent = `Your library already has ${n(A.C)} books here. To count fewer, untick books under “The books in this recap”.`; return; }
      if (f === 'five' && val > (LRUI.v && LRUI.v.books || A.C)) { err.textContent = 'That’s more five-star reads than books completed.'; return; } }
    LR.ov[k] = {...(LR.ov[k] || {}), [f]:val}; LRUI.adj = null; lrSave(); recompute(); toast('Adjusted for this recap only. Your library is unchanged.');
  }
});
$('pg-lib').addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.id === 'lr-ov-in') { ev.preventDefault(); const b = $('pg-lib').querySelector('[data-lr="ov-apply"]'); if (b) b.click(); } });
$('lr-cov').addEventListener('toggle', ev => { if (ev.target.classList && ev.target.classList.contains('lr-und')) LRUI.undOpen = ev.target.open; }, true);
$('lib-story').addEventListener('click', ev => {
  const s = ev.target.closest('[data-lrs]');
  if (s) { const id = s.dataset.lrs, v = s.dataset.v; if (id === 'awards' || id === 'persona') LR.story.show[id] = v; else if (v === 'auto') delete LR.slides[id]; else LR.slides[id] = v; lrSave(); recompute(); return; }
  const f = ev.target.closest('[data-lrf]');
  if (f) { ev.preventDefault(); LR.hl.fav = LR.hl.fav === f.dataset.lrf ? null : f.dataset.lrf; lrSave(); recompute(); return; }
  const c = ev.target.closest('[data-lr="hl-clear"]'); if (c) { LR.hl.picks = []; lrSave(); recompute(); }
});
$('lib-story').addEventListener('change', ev => {
  const h = ev.target.closest('[data-lrh]'); if (!h) return;
  const id = h.dataset.lrh; let p = LR.hl.picks.filter(x => x !== id); if (h.checked) p.push(id); LR.hl.picks = p.slice(0, 5); lrSave(); recompute();
});
/* the reader's own Plot Twist fields (shared with the manual recap form, stored separately) */
function lrFillMine(){ $('f-twist').value = LR.mine.twist; $('f-twistSupport').value = LR.mine.support; $('f-twistEmph').value = LR.mine.emph; $('f-twistCite').value = LR.mine.cite || ''; }
/* after an import started from Create Recap, go straight to the recap for the most recent year in the library */
$('imp').addEventListener('close', () => {
  if (!LRUI.afterImport) return; LRUI.afterImport = false;
  if (!lrHasLib()) return;
  const ys = MY.readings.filter(r => r.status === 'completed' && r.finished).map(r => r.finished.y);
  if (ys.length) LR.sel = {...LR.sel, kind:'year', y:Math.max(...ys)};
  LR.snap = null; lrSave(); showDest('recap'); enter('lib');
});
$('go-import').addEventListener('click', () => { LRUI.afterImport = true; openImport(); });
['go-lib', 'm-lib'].forEach(id => $(id).addEventListener('click', () => { if (DEST !== 'recap') showDest('recap'); }, true));

/* ---------- install ---------- */
LIBRECAP = {
  build:lrBuild,
  story:() => LR.story,
  input:() => ({}),
  stub:() => { const P = (LRUI.A && LRUI.A.P) || periodFor(LR.sel, null) || makePeriod({kind:'year', y:today().y}); const v = LRUI.v || {name:clean(LR.name), handle:''}; return {reader:{name:v.name, handle:v.handle}, who:v.name || v.handle || '', period:P}; },
  emptyMsg:() => !ready ? '<b>Opening your library…</b>' : !lrHasLib() ? '<b>Your library has no finished books yet.</b><span>Import your reading history or add books in My Library, and your carousel builds itself.</span>' : `<b>No books finished in this period.</b><span>Choose another period on the left, or add finish dates in My Library.</span>`,
  draw:() => { lrDrawPanel(); },
  drawStory:lrDrawStory,
  enter:() => { lrFillMine(); lrDrawPeriod(); $('lr-recs').open = false; },
  save:() => lrSave(),
  onEdit:ev => { const t = ev.target, map = {'f-twist':'twist', 'f-twistSupport':'support', 'f-twistEmph':'emph', 'f-twistCite':'cite'}; if (!map[t.id]) return; LR.mine[map[t.id]] = t.value; lrSave(); clearTimeout(tRe); tRe = setTimeout(recompute, 160); },
  setMine:(o, fill) => { Object.assign(LR.mine, o); if (fill) lrFillMine(); lrSave(); clearTimeout(tRe); tRe = setTimeout(recompute, 160); },
  libChanged:lrLibChanged,
  backupPart:() => { const c = {...LR}; delete c.prevSnap; return c; },
  restorePart:x => { if (!x || typeof x !== 'object') return; LR = sanitizeLR(x); LR.snap = null; LR.prevSnap = null; lrSave(true); },
  boot:() => { if (state.bootLib) { state.bootLib = false; enter('lib'); } else if (state.mode === 'lib') recompute(); },
  _debug:() => ({LR, A:LRUI.A, st:LRUI.st, plan:LRUI.plan, v:LRUI.v})
};
window.BM_LIBRARY.recap = () => ({LR, A:LRUI.A, st:LRUI.st, plan:LRUI.plan && {ids:LRUI.plan.ids, target:LRUI.plan.target, plan:LRUI.plan.plan}, v:LRUI.v, D:D && {deck:D.deck, period:D.period, insight:D.insight && D.insight.id, persona:D.story.persona && D.story.persona.id, awards:D.story.awards.map(a => a.title), sug:D.story.sug.map(i => i.id), libNote:D.libNote}});
}
