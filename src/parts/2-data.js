<script>
{
/* =====================================================================
   1. RAW INPUT — what the form holds. Every value is the text the reader typed,
      so a blank stays blank (unknown) and is never turned into zero.
   ===================================================================== */
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const NOW = new Date();
const EMPTY = () => ({
  name:'', handle:'', kind:'year', month:String(NOW.getMonth()+1), year:String(NOW.getFullYear()),
  books:'', goal:'', pages:'', audH:'', audM:'', lisH:'', lisM:'',
  fPhysical:'', fEbook:'', fAudio:'', fMixed:'',
  genreMode:'rows', genres:[{name:'',count:''}], topGenre:'', topCount:'',
  author:'', authorCount:'', rating:'', five:'', fav:'',
  twist:'', twistSupport:'', twistEmph:'', twistCite:'',
  rated:'', rereads:'', favAuthor:'', longTitle:'', longPages:''
});
const TEXT_KEYS = Object.keys(EMPTY()).filter(k => k !== 'genres');

/* The Phase 1 demonstration reader, expressed as form input so it runs through the same pipeline. Fictional. */
const DEMO_INPUT = Object.assign(EMPTY(), {
  name:'Alex Morgan', kind:'year', year:'2026',
  books:'42', goal:'40', pages:'12,684', audH:'186', audM:'',
  fPhysical:'18', fEbook:'8', fAudio:'16', fMixed:'0',
  genreMode:'rows', genres:[{name:'Thriller',count:'17'},{name:'Romance',count:'11'},{name:'Historical fiction',count:'8'},{name:'Literary fiction',count:'4'},{name:'Nonfiction',count:'2'}],
  author:'Freida McFadden', authorCount:'8', rating:'4.2', five:'9', fav:'The Silent Patient',
  twist:'You read about fictional murder to relax.', twistSupport:'17 thrillers. Apparently, suspense is your comfort genre.', twistEmph:'murder', twistCite:'genre'
});

const GENRES = ['Thriller','Mystery','Romance','Historical fiction','Literary fiction','Contemporary fiction','Fantasy','Science fiction','Horror','Nonfiction','Biography','Memoir','Self-help','Other'];
const EXAMPLES = [
  {t:'You read about fictional murder to relax.', m:'murder'},
  {t:'Apparently, sleep was optional when the plot was good.', m:'optional'},
  {t:'Three books. Two five-star reads. Quality over quantity.', m:'quality'},
  {t:'My audiobook habit has officially become a lifestyle.', m:'lifestyle'}
];
const FORMATS = [
  {id:'physical', key:'fPhysical', label:'Physical', one:'physical book', many:'physical books'},
  {id:'ebook', key:'fEbook', label:'Ebook', one:'ebook', many:'ebooks'},
  {id:'audio', key:'fAudio', label:'Audiobook', one:'audiobook', many:'audiobooks'},
  {id:'mixed', key:'fMixed', label:'Mixed format', one:'mixed-format book', many:'mixed-format books'}
];

/* =====================================================================
   2. VALIDATION — raw text → checked values. A field with a problem is reported
      beside it and left out of the artwork; nothing is corrected silently.
   ===================================================================== */
const clean = s => String(s ?? '').trim();
function num(s, {whole=true, min=0, max=Infinity, minMsg, maxMsg} = {}){
  const t = clean(s).replace(/,/g, '');
  if (!t) return {v:null};
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return {err:'Enter a number.'};
  const v = Number(t);
  if (v < 0) return {err:'Can’t be negative.'};
  if (whole && !Number.isInteger(v)) return {err:'Use a whole number.'};
  if (v < min) return {err:minMsg || `Use ${min} or more.`};
  if (v > max) return {err:maxMsg || `Use ${max} or less.`};
  return {v};
}
const bookCap = (books, what) => books === null ? Infinity : books;
const capMsg = (books, what) => `Can’t be more than the ${books.toLocaleString('en-US')} ${books === 1 ? 'book' : 'books'} you completed.`;

function validate(raw){
  const err = {}, note = {}, v = {};
  const take = (key, r) => { if (r.err) { err[key] = r.err; v[key] = null; } else v[key] = r.v; return v[key]; };

  /* A — recap */
  v.kind = raw.kind === 'month' ? 'month' : 'year';
  const y = num(raw.year, {min:1900, max:2100, minMsg:'Use a year from 1900 to 2100.', maxMsg:'Use a year from 1900 to 2100.'});
  if (y.v === null && !y.err) err.year = 'Add the year.';
  take('year', y);
  const mo = Number(raw.month); v.month = mo >= 1 && mo <= 12 ? mo : 1;
  v.name = clean(raw.name).replace(/\s+/g, ' ');
  const h = clean(raw.handle).replace(/^@+/, '');
  if (h && !/^[A-Za-z0-9._]{1,30}$/.test(h)) { err.handle = 'Use letters, numbers, periods or underscores only.'; v.handle = ''; } else v.handle = h ? '@' + h : '';

  /* B — activity */
  const books = take('books', num(raw.books));
  if (books === null && !err.books) note.books = 'need';
  const cap = books === null ? Infinity : books, over = { max:cap, maxMsg: books === null ? '' : capMsg(books) };
  take('goal', num(raw.goal, {min:1, minMsg:'A goal needs to be at least 1 book.'}));
  take('pages', num(raw.pages));
  const dur = (hk, mk, ek) => {
    const H = num(raw[hk]), M = num(raw[mk], {max:59, maxMsg:'Minutes run from 0 to 59. Add whole hours above.'});
    if (H.err || M.err) { err[ek] = (H.err ? 'Hours: ' + H.err : '') + (H.err && M.err ? ' ' : '') + (M.err ? 'Minutes: ' + M.err : ''); return null; }
    if (H.v === null && M.v === null) return null;
    return (H.v || 0) * 60 + (M.v || 0);
  };
  v.audioMin = dur('audH', 'audM', 'aud');
  v.listenMin = dur('lisH', 'lisM', 'lis');

  /* formats */
  const fmts = []; let fBad = false;
  FORMATS.forEach(f => { const r = num(raw[f.key], over); if (r.err) { err[f.key] = r.err; fBad = true; } else if (r.v !== null) fmts.push({...f, count:r.v}); });
  v.formats = []; v.formatsComplete = false;
  if (!fBad && fmts.length) {
    const sum = fmts.reduce((a,f)=>a+f.count, 0);
    if (books === null) v.formats = [];
    else if (sum > books) { err.formats = `These add up to ${sum.toLocaleString('en-US')}, more than the ${books.toLocaleString('en-US')} ${books === 1 ? 'book' : 'books'} you completed. They’re left out until they fit.`; }
    else if (fmts.length === 4 && sum !== books) { err.formats = `All four add up to ${sum.toLocaleString('en-US')}, but you completed ${books.toLocaleString('en-US')}. Correct a number, or clear a box to mark the breakdown as partial.`; }
    else { v.formats = fmts; v.formatsComplete = sum === books;
      if (!v.formatsComplete) note.formats = `Partial breakdown: ${sum.toLocaleString('en-US')} of ${books.toLocaleString('en-US')} books have a format. The artwork labels the rest “not specified”.`; }
  }

  /* C — preferences */
  v.genreMode = raw.genreMode === 'top' ? 'top' : 'rows';
  v.genres = []; v.topExplicit = null;
  if (v.genreMode === 'rows') {
    const rows = (raw.genres || []).map((g,i)=>({i, name:clean(g.name).replace(/\s+/g,' '), r:num(g.count, over)}));
    let bad = false; const seen = {};
    rows.forEach(({i,name,r}) => {
      if (!name && !clean(raw.genres[i].count)) return;
      if (r.err) { err['g'+i] = r.err; bad = true; return; }
      if (!name) { err['g'+i] = 'Add a genre name for this count.'; bad = true; return; }
      if (r.v === null) { err['g'+i] = 'Add how many books.'; bad = true; return; }
      const k = name.toLowerCase(); if (seen[k]) { err['g'+i] = `${name} is listed twice.`; bad = true; return; } seen[k] = 1;
      if (r.v > 0) v.genres.push({label:name, count:r.v});
    });
    if (bad) { if (!err.genres) err.genres = 'Fix the rows above. Genres are left out of the artwork until then.'; v.genres = []; }
    else if (v.genres.length && books !== null) {
      const sum = v.genres.reduce((a,g)=>a+g.count, 0);
      if (sum > books) { err.genres = `These add up to ${sum.toLocaleString('en-US')}, more than the ${books.toLocaleString('en-US')} ${books === 1 ? 'book' : 'books'} you completed. Count each book under one main genre.`; v.genres = []; }
      else if (sum < books) note.genres = `Partial breakdown: ${sum.toLocaleString('en-US')} of ${books.toLocaleString('en-US')} books have a genre. The artwork won’t present it as your full mix.`;
    } else if (books === null) v.genres = [];
  } else {
    const name = clean(raw.topGenre).replace(/\s+/g,' ');
    const r = num(raw.topCount, {...over, min:1, minMsg:'Use at least 1, or leave it blank.'});
    if (r.err) err.topCount = r.err;
    else if (r.v !== null && !name) err.topGenre = 'Add the genre name.';
    else if (name && books !== null) { v.topExplicit = {label:name, count:r.v}; }
  }
  const aName = clean(raw.author).replace(/\s+/g,' ');
  const aR = num(raw.authorCount, {...over, min:1, minMsg:'Use at least 1, or leave it blank.'});
  v.author = null;
  if (aR.err) err.authorCount = aR.err;
  else if (aR.v !== null && !aName) err.author = 'Add the author’s name.';
  else if (aName && books !== null) v.author = {name:aName, count:aR.v};
  const rt = num(raw.rating, {whole:false, max:5, maxMsg:'Ratings run from 0 to 5.'});
  if (rt.err) err.rating = rt.err === 'Can’t be negative.' ? 'Ratings run from 0 to 5.' : rt.err; else v.rating = rt.v;
  take('five', num(raw.five, over));
  v.fav = clean(raw.fav).replace(/\s+/g,' ');

  /* D — plot twist */
  v.twist = clean(raw.twist).replace(/\s+/g,' ');
  v.twistSupport = clean(raw.twistSupport).replace(/\s+/g,' ');
  const em = clean(raw.twistEmph).replace(/\s+/g,' ');
  v.twistEmph = '';
  if (em) { if (!v.twist) err.twistEmph = 'Write your realization first.'; else if (!v.twist.toLowerCase().includes(em.toLowerCase())) err.twistEmph = 'This needs to appear in your realization, spelled the same way.'; else v.twistEmph = em; }
  if (!v.twist && v.twistSupport) note.twistSupport = 'Shown only with a realization above.';

  v.twistCite = ['genre','author','format','stars','goal'].includes(raw.twistCite) ? raw.twistCite : '';

  /* E — optional storytelling details (Phase 3) */
  take('rated', num(raw.rated, over));
  if (v.rated !== null && v.five !== null && v.five > v.rated) { err.rated = `Rated books include your ${n(v.five)} five-star ${pl(v.five,'read','reads')}, so this can’t be lower.`; v.rated = null; }
  take('rereads', num(raw.rereads, over));
  v.favAuthor = clean(raw.favAuthor).replace(/\s+/g,' ');
  v.longTitle = clean(raw.longTitle).replace(/\s+/g,' ');
  take('longPages', num(raw.longPages, {min:1, max:20000, minMsg:'Use at least 1 page.', maxMsg:'Use 20,000 pages or fewer.'}));
  if (v.longPages !== null && !v.longTitle) err.longTitle = 'Add the title too.';
  if (v.longTitle && v.longPages === null && !err.longPages) note.longPages = 'Add the page count to use this in your story.';

  /* the recap only exists once the completed-book count is valid */
  if (books !== null) { if (v.rating === undefined) v.rating = null; }
  return {v, err, note, ok: books !== null && !err.books && v.year !== null};
}

/* =====================================================================
   3. RECAP RECORD — checked values → the single source of truth that every slide reads
   ===================================================================== */
function periodOf(v){ return makePeriod(v.kind === 'month' ? {kind:'month', y:v.year, m:v.month} : {kind:'year', y:v.year}); }
/* Phase 4.2: one period record for every recap kind. Month and year produce exactly the Phase 1–4.1 strings.
   from/to are inclusive calendar keys (yyyymmdd integers): no Date objects, so no time-zone shift can move a day. */
const dimOf = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const dk = (y, m, d) => y * 10000 + m * 100 + d;
const md3 = (m, d) => `${MONTHS[m-1].slice(0,3)} ${d}`;
function makePeriod(s){
  const y = s.y, base = {cover:null, tagline:null, big:String(y), hours:null};
  if (s.kind === 'month') { const name = MONTHS[s.m-1];
    return {...base, kind:'month', word:'month', cover:'month', year:y, month:s.m, name, label:`${name} ${y}`, short:`${name.slice(0,3)} ${y}`, slug:name.toLowerCase(),
      tag:`${name} ${y}`, stamp:`${name.slice(0,3)} ${y}`.toUpperCase(), adj:'monthly', edition:'The monthly edition', recapName:'Monthly recap', honours:'Month-end selections',
      title:`${name} ${y} Reading Recap`, file:`${y}-${name.toLowerCase()}`, sub:`${name} / ${String(s.m).padStart(2,'0')}`, from:dk(y,s.m,1), to:dk(y,s.m,dimOf(y,s.m))}; }
  if (s.kind === 'quarter') { const q = s.q, m0 = q*3-2, m1 = q*3;
    return {...base, kind:'quarter', word:'quarter', cover:'quarter', year:y, q, label:`Q${q} ${y}`, short:`Q${q} ${y}`, slug:`q${q}`, tag:`Q${q} ${y}`, stamp:`Q${q} ${y}`, adj:'quarterly',
      edition:'The quarterly edition', recapName:'Quarterly recap', honours:'Quarter-end selections', title:`Q${q} ${y} Reading Recap`, file:`${y}-q${q}`,
      sub:`Q${q} / ${MONTHS[m0-1].slice(0,3)}–${MONTHS[m1-1].slice(0,3)}`, long:`${MONTHS[m0-1]}–${MONTHS[m1-1]} ${y}`, from:dk(y,m0,1), to:dk(y,m1,dimOf(y,m1))}; }
  if (s.kind === 'custom') { const a = s.from, b = s.to, same = a.y === b.y;
    const label = same ? `${md3(a.m,a.d)} – ${md3(b.m,b.d)}, ${b.y}` : `${md3(a.m,a.d)}, ${a.y} – ${md3(b.m,b.d)}, ${b.y}`;
    const short = same ? `${md3(a.m,a.d)}–${md3(b.m,b.d)} ${b.y}` : `${MONTHS[a.m-1].slice(0,3)} ${a.y}–${MONTHS[b.m-1].slice(0,3)} ${b.y}`;
    const p2 = (x) => `${x.y}${String(x.m).padStart(2,'0')}${String(x.d).padStart(2,'0')}`;
    return {...base, kind:'custom', word:'stretch', cover:'chapter', tagline:'A very booked chapter.', year:b.y, big:same ? String(b.y) : `${String(a.y).slice(2)}–${String(b.y).slice(2)}`,
      label, short, slug:'custom', tag:short, stamp:short.toUpperCase(), adj:'', edition:'A special edition', recapName:'Custom-period recap', honours:'Selections',
      title:`${short} Reading Recap`, file:`custom-${p2(a)}-${p2(b)}`, sub:label, from:dk(a.y,a.m,a.d), to:dk(b.y,b.m,b.d)}; }
  if (s.kind === 'all') { const y0 = s.y0 || y, span = y0 && y0 !== y ? `${y0}–${y}` : String(y);
    return {...base, kind:'all', word:'library', cover:'life', tagline:'My reading life, recapped.', year:y, big:y0 && y0 !== y ? `${String(y0).slice(2)}–${String(y).slice(2)}` : String(y),
      label:`All time · ${span}`, short:'All time', slug:'all-time', tag:'All time', stamp:'ALL TIME', adj:'', edition:'The collected edition', recapName:'All-time recap', honours:'Lifetime selections',
      title:'All-Time Reading Recap', file:'all-time', sub:`All time / ${span}`, from:0, to:99999999}; }
  return {...base, kind:'year', word:'year', cover:'year', year:y, label:`January–December ${y}`, short:`Jan–Dec ${y}`, slug:'annual', tag:String(y), stamp:String(y), adj:'annual',
    edition:'The annual edition', recapName:'Annual recap', honours:'Year-end selections', title:`${y} Reading Recap`, file:`${y}-annual`, sub:null, from:dk(y,1,1), to:dk(y,12,31)};
}
function buildRecap(v){
  return {
    reader:{name:v.name, handle:v.handle}, period:periodOf(v),
    completed:v.books, goal:v.goal, pages:v.pages, audioMin:v.audioMin, listenMin:v.listenMin,
    formats:v.formats, formatsComplete:v.formatsComplete,
    genres:v.genres, topExplicit:v.topExplicit, topAuthor:v.author,
    rating:{average:v.rating ?? null, scale:5, fiveStar:v.five},
    favoriteBook:v.fav || null,
    mine: v.twist ? {headline:v.twist, emphasis:v.twistEmph, support:v.twistSupport || null} : null, mineCite:v.twistCite,
    extra:{rated:v.rated ?? null, rereads:v.rereads ?? null, favAuthor:v.favAuthor || null, longTitle:v.longTitle && v.longPages ? v.longTitle : null, longPages:v.longTitle && v.longPages ? v.longPages : null}
  };
}

/* =====================================================================
   4. DERIVED STATISTICS — calculated once here, never inside a slide.
      Missing ≠ zero; no division by zero; percentages are shares of all books completed.
   ===================================================================== */
const has = v => v !== null && v !== undefined && !(typeof v === 'number' && !isFinite(v));
const pctOf = (part, whole) => has(part) && has(whole) && whole > 0 ? part / whole * 100 : null;
const r1 = x => Math.round(x * 10) / 10;
function duration(min){
  if (!has(min)) return null;
  if (min < 60) return {min, hours:min/60, num:n(min), unit:pl(min,'minute','minutes'), short:`${n(min)} min`};
  const h = r1(min / 60);
  return {min, hours:min/60, num:n(h), unit:pl(h,'hour','hours'), short:`${n(h)} ${pl(h,'hr','hrs')}`};
}
function derive(r){
  const C = r.completed;
  const formats = r.formats.filter(f=>f.count > 0).map(f=>({...f, pct:pctOf(f.count, C)}));
  const fSum = r.formats.reduce((a,f)=>a+f.count, 0);
  const f = Object.fromEntries(formats.map(x=>[x.id,x]));
  const genres = r.genres.filter(g=>g.count > 0).map(g=>({...g, pct:pctOf(g.count, C)})).sort((a,b)=>b.count-a.count);
  genres.forEach((g,i)=>{ g.rank = i && g.count === genres[i-1].count ? genres[i-1].rank : i + 1; });
  const gSum = genres.reduce((a,g)=>a+g.count, 0), gRest = r.genres.length ? Math.max(0, C - gSum) : 0;
  let top = null;
  if (r.topExplicit) top = {label:r.topExplicit.label, count:r.topExplicit.count, pct:pctOf(r.topExplicit.count, C), certain:true, explicit:true, tie:[]};
  else if (genres.length) {
    const lead = genres.filter(g=>g.rank === 1), second = genres.find(g=>g.rank > 1);
    const certain = lead.length === 1 && lead[0].count > (second ? second.count : 0) + gRest;
    top = {label:lead[0].label, count:lead[0].count, pct:lead[0].pct, certain, explicit:false, tie:lead.length > 1 ? lead.map(g=>g.label) : []};
  }
  const goal = has(r.goal) && r.goal > 0 ? r.goal : null;
  const au = r.topAuthor ? {...r.topAuthor, pct:pctOf(r.topAuthor.count, C)} : null;
  const rt = r.rating;
  return {
    reader:r.reader, who:r.reader.name || r.reader.handle || '', period:r.period, completed:C, goal,
    goalPct: goal ? Math.round(C / goal * 100) : null,
    overGoal: goal ? C - goal : null,
    remaining: goal ? Math.max(0, goal - C) : null,
    beyond: goal ? Math.max(0, C - goal) : null,
    formats, f, formatsComplete:r.formatsComplete && formats.length > 0, formatRest: r.formats.length ? Math.max(0, C - fSum) : 0,
    genres, genresComplete: genres.length > 0 && gRest === 0, genreRest:gRest, top,
    pages: has(r.pages) ? r.pages : null,
    audio: duration(r.audioMin), listen: duration(r.listenMin),
    onPage: (f.physical?.count||0) + (f.ebook?.count||0),
    inEar: f.audio?.count || 0,
    rating:{average: has(rt.average) ? rt.average : null, scale:rt.scale, fiveStar: has(rt.fiveStar) ? rt.fiveStar : null, fivePct: pctOf(rt.fiveStar, C)},
    topAuthor: au,
    favoriteBook: r.favoriteBook,
    mine: r.mine, mineCite: r.mineCite, extra: r.extra,
    insight: null, story: null, tone: 'funny'
  };
}

/* =====================================================================
   5. CAROUSEL CONTENT — period-aware copy; statements appear only when the data supports them
   ===================================================================== */
const COPY = {
  brand:'Bookmarked.',
  cover:{headline:d=>`My ${d.period.cover || d.period.word} between the covers.`, tagline:d=>d.period.tagline || `A very booked ${d.period.word}.`},
  count:{title:'The final count', note:d=> d.goal && d.completed >= d.goal && d.completed >= 3 ? NOTES[d.completed > d.goal ? 'countOver' : 'countMet'][d.tone || 'funny'] : null},
  pages:{title:'Every page counts', note:d=> d.pages > 0 && d.audio && d.audio.min > 0 ? NOTES.pages[d.tone || 'funny'] : null},
  type:{headline:'You had a type.', note:d=> d.top && d.top.certain && !d.top.tie.length && d.top.count >= 3 && d.top.pct >= 25 ? NOTES.type[d.tone || 'funny'] : null, author:'Most-read author'},
  twist:{feature:'Plot Twist'},
  awards:{title:'The Reading Awards'},
  persona:{title:'Your Reading Personality'},
  wrap:{headline:'Booked & busy.', close:'See you in the next chapter.', figures:d=>`The ${d.period.word} in figures`}
};
const SLIDES = [
  {id:'cover', slug:'cover', name:'The Cover', ok:()=>true},
  {id:'count', slug:'final-count', name:'The Final Count', ok:d=>has(d.completed)},
  {id:'pages', slug:'every-page-counts', name:'Every Page Counts', ok:d=>d.pages > 0 || !!d.audio || !!d.listen || d.formats.length > 0},
  {id:'type', slug:'you-had-a-type', name:'You Had a Type', ok:d=>d.genres.length > 0 || !!d.top || !!d.topAuthor},
  {id:'twist', slug:'plot-twist', name:'Plot Twist', ok:d=>!!d.insight},
  {id:'awards', slug:'reading-awards', name:'The Reading Awards', ok:d=>!!(d.story && d.story.showAwards)},
  {id:'persona', slug:'reading-personality', name:'Your Reading Personality', ok:d=>!!(d.story && d.story.showPersona)},
  {id:'wrap', slug:'thats-a-wrap', name:'That’s a Wrap', ok:()=>true},
  /* Phase 4.2 — optional library-powered templates. They exist only when a recap is built from reading records (d.lib),
     so manual recaps and the demo keep exactly their original eight slides. */
  {id:'books', slug:'books-that-defined-you', name:'The Books That Defined You', lib:true, ok:d=>!!(d.lib && d.lib.hl && d.lib.hl.items.length)},
  {id:'eras', slug:'reading-eras', name:'Your Reading Eras', lib:true, ok:d=>!!(d.lib && d.lib.eras)},
  {id:'between', slug:'between-the-lines', name:'Between the Lines', lib:true, ok:d=>!!(d.lib && d.lib.btl)},
  {id:'extremes', slug:'reading-extremes', name:'Reading Extremes', lib:true, ok:d=>!!(d.lib && d.lib.ext)},
  {id:'unfinished', slug:'unfinished-business', name:'Unfinished Business', lib:true, ok:d=>!!(d.lib && d.lib.dnf && d.lib.dnf.n > 0)},
  {id:'chapters', slug:'in-chapters', name:'A Year in Chapters', lib:true, ok:d=>!!(d.lib && d.lib.tl)}
];
const SLIDE_IX = Object.fromEntries(SLIDES.map((s,i)=>[s.id,i]));
const slideName = (k, d) => SLIDES[k].id === 'chapters' && d && d.lib && d.lib.tl ? d.lib.tl.title : SLIDES[k].name;

/* =====================================================================
   6. HELPERS — formatting, plurals, adaptive units, text fitting
   ===================================================================== */
const e = s => String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n = v => Number(v).toLocaleString('en-US', {maximumFractionDigits:1});
const rating = v => Number(v).toLocaleString('en-US', {maximumFractionDigits:2});
const pct = p => p === null ? '' : p > 0 && p < 1 ? '<1%' : Math.round(p) + '%';
const pct1 = p => p === null ? '' : p.toFixed(1) + '%';
const pl = (k, one, many) => k === 1 ? one : many;
const books = k => pl(k, 'book', 'books');
const A = (st, html, cls='', at='') => `<div class="ab ${cls}" style="${st}"${at}>${html}</div>`;
const fit = (w, min) => ` data-fit="${w},${min}"`;
const fitv = (h, min) => ` data-fitv="${h},${min}"`;
const box = (w, h, o) => ` data-box="${w},${h}"${o?` data-origin="${o}"`:''}`;
const chunk = (text, sizes) => { const w = text.split(' '); let i = 0; return sizes.map((s,k) => w.slice(i, i += (k === sizes.length-1 ? 99 : s)).join(' ')); };
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ',,twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety'.split(',');
const words = v => !Number.isInteger(v) || v >= 100 ? n(v) : v < 20 ? ONES[v] : TENS[Math.floor(v/10)] + (v%10 ? '-' + ONES[v%10] : '');
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const range = k => Array.from({length:Math.max(0,k)}, (_,i)=>i);
const ribbon = (c, w, h) => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block;flex:none"><path d="M0 0H${w}V${h}L${w/2} ${h - w*.36}L0 ${h}Z" fill="${c}"/></svg>`;
const recapTitle = d => d.period.title || (d.period.kind === 'month' ? `${d.period.label} Reading Recap` : `${d.period.year} Reading Recap`);
const unitStep = (total, maxMarks) => { if (total <= maxMarks) return 1; const r = total / maxMarks; return [2,5,10,20,25,50,100,250,500,1000].find(s => s >= r) || Math.ceil(r); };
const twistParts = ins => { const h = ins.headline, m = ins.emphasis || '', i = m ? h.toLowerCase().indexOf(m.toLowerCase()) : -1;
  if (i < 0) return {a:h, m:'', b:''};
  let mm = h.slice(i, i+m.length), b = h.slice(i+m.length).trim();
  if (/^[.!?…,;:]+$/.test(b)) { mm += b; b = ''; }
  return {a:h.slice(0,i).trim(), m:mm, b}; };
const topText = d => d.top.tie.length ? d.top.tie.join(' & ') : d.top.label;
const topKind = d => d.top.tie.length ? 'Tied for the top' : d.top.certain ? 'Top genre' : 'Leading entered genre';
/* Genre rows shared by every system: up to five genres, then “more genres”, then books with no genre entered. */
function genreRows(d, max = 5){
  const G = d.genres.slice(0, max).map(g=>({...g, kind:'genre', hero:g.rank === 1}));
  const extra = d.genres.slice(max);
  if (extra.length) { const c = extra.reduce((a,g)=>a+g.count,0); G.push({label:`${extra.length} more ${pl(extra.length,'genre','genres')}`, count:c, pct:pctOf(c, d.completed), kind:'more'}); }
  if (d.genreRest > 0) G.push({label:d.lib ? 'Genre unknown' : 'Genre not entered', count:d.genreRest, pct:pctOf(d.genreRest, d.completed), kind:'rest'});
  return G;
}
/* Format rows: known formats, plus any books whose format was not given. */
function formatRows(d){
  const F = d.formats.map(f=>({...f, kind:'format'}));
  if (d.formats.length && d.formatRest > 0) F.push({id:'rest', label:'Not specified', one:'book, format not specified', many:'books, format not specified', count:d.formatRest, pct:pctOf(d.formatRest, d.completed), kind:'rest'});
  return F;
}
const audioSide = d => d.audio ? {v:d.audio, unit:`${d.audio.unit} of audiobook content`, tag:'Audiobook content'} : d.listen ? {v:d.listen, unit:`${d.listen.unit} of listening`, tag:'Listening time'} : null;
const listenLine = d => d.audio && d.listen ? `${d.listen.num} ${d.listen.unit} of actual listening` : '';

/* Content-aware fitting, run after every render (sizes are in 1080-wide artwork pixels) */
function fitArt(root){
  root.querySelectorAll('[data-fit]').forEach(el=>{
    const [W, M] = el.dataset.fit.split(',').map(Number);
    if (!el.dataset.fs) el.dataset.fs = parseFloat(getComputedStyle(el).fontSize);
    if (getComputedStyle(el).display === 'inline') el.style.display = 'inline-block';
    let s = +el.dataset.fs, guard = 40;
    Object.assign(el.style, {fontSize:s+'px', whiteSpace:'nowrap', width:'max-content'});
    while (el.scrollWidth > W + 1 && s > M && guard--) { s = Math.max(M, s * Math.min(.97, W / el.scrollWidth)); el.style.fontSize = s + 'px'; }
    if (el.scrollWidth > W + 1) Object.assign(el.style, {whiteSpace:'normal', width:W+'px', overflowWrap:'anywhere'});
  });
  root.querySelectorAll('[data-fitv]').forEach(el=>{
    const [H, M] = el.dataset.fitv.split(',').map(Number);
    if (!el.dataset.fs) el.dataset.fs = parseFloat(getComputedStyle(el).fontSize);
    let s = +el.dataset.fs, guard = 40; el.style.fontSize = s + 'px';
    while (el.scrollHeight > H + 1 && s > M && guard--) { s = Math.max(M, s * .94); el.style.fontSize = s + 'px'; }
  });
  root.querySelectorAll('[data-box]').forEach(el=>{
    const [W, H] = el.dataset.box.split(',').map(Number);
    el.style.transform = '';
    const k = Math.min(1, W / el.scrollWidth, H / el.scrollHeight);
    if (k < 1) { el.style.transformOrigin = el.dataset.origin || 'top left'; el.style.transform = `scale(${k})`; }
  });
}
