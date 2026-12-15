
/* =====================================================================
   8. APPLICATION STATE — one recap at a time; demo and personal input never share storage
   ===================================================================== */
const $ = id => document.getElementById(id);
const KEY = 'bookmarked:draft:v2', PREF = 'bookmarked:prefs:v2';
const store = {
  get(k){ try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
  del(k){ try { localStorage.removeItem(k); return true; } catch { return false; } }
};
const CAN_STORE = (() => { try { localStorage.setItem('bookmarked:t', '1'); localStorage.removeItem('bookmarked:t'); return true; } catch { return false; } })();
const state = {mode:null, s:0, i:0, view:'slide', lb:null, tab:'edit', ftab:'data', editing:null};
const DKEY = 'bookmarked:demo-story:v3';
const blankMine = () => Object.assign(EMPTY(), {story:STORY_EMPTY()});
/* the fictional demo reader's story choices; kept apart from personal drafts */
const DEMO_STORY = () => sanitizeStory({tone:'funny', pick:'mine', awards:{sel:['r:demo-boty','a:goal-crusher','a:author-loyalty'], mine:[{uid:'demo-boty', name:'Book of the Year', winner:'The Silent Patient', note:'Also Alex’s favorite book of the year.'}]}}, true);
let mine = blankMine(), RES = null, D = null, DECK = [], savedAt = null;
let LIBRECAP = null;   /* Phase 4.2: the library recap module (inside the My Library block) installs itself here */
let demoStory = (() => { const x = store.get(DKEY); return x ? sanitizeStory(x, true) : DEMO_STORY(); })();
const storyOf = () => state.mode === 'demo' ? demoStory : state.mode === 'lib' && LIBRECAP ? LIBRECAP.story() : mine.story;
const DEMO_D = derive(buildRecap(validate(DEMO_INPUT).v));
const input = () => state.mode === 'demo' ? DEMO_INPUT : state.mode === 'lib' && LIBRECAP ? LIBRECAP.input() : mine;

function sanitize(src){
  const out = EMPTY(); if (!src || typeof src !== 'object') return out;
  TEXT_KEYS.forEach(k => { if (typeof src[k] === 'string' || typeof src[k] === 'number') out[k] = String(src[k]).slice(0, 200); });
  if (out.kind !== 'month') out.kind = 'year';
  if (out.genreMode !== 'top') out.genreMode = 'rows';
  if (Array.isArray(src.genres)) out.genres = src.genres.slice(0, 20).map(g => ({name:String(g && g.name || '').slice(0,60), count:String(g && g.count != null ? g.count : '').slice(0,12)}));
  if (!out.genres.length) out.genres = [{name:'',count:''}];
  out.story = sanitizeStory(src.story, !!clean(out.twist));   /* Phase 2 drafts have no story: their own Plot Twist stays selected */
  return out;
}
const isBlank = inp => TEXT_KEYS.every(k => ['kind','month','year','genreMode'].includes(k) || !clean(inp[k])) && inp.genres.every(g => !clean(g.name) && !clean(g.count));

/* =====================================================================
   9. RENDERING — one function draws every slide, for the preview and for the export
   ===================================================================== */
const coverStub = () => { if (state.mode === 'lib' && LIBRECAP) return LIBRECAP.stub(); const v = RES ? RES.v : validate(input()).v; return {reader:{name:v.name, handle:v.handle}, who:v.name || v.handle || '', period:periodOf({...v, year: v.year ?? NOW.getFullYear()})}; };
const art = (s, k, d = D, anim = false) => `<div class="art ${SYSTEMS[s].cls}${anim ? ' anim' : ''}">${SYSTEMS[s].slides[k](d, COPY)}</div>`;
const frame = (s, i, anim) => { const k = DECK[i]; return `<button class="frame" data-s="${s}" data-i="${i}" aria-label="Enlarge ${e(SYSTEMS[s].name)}, slide ${i+1} of ${DECK.length}: ${e(slideName(k, D))}">${art(s,k,D,anim)}</button>`; };
const ro = new ResizeObserver(list => { for (const en of list) en.target.style.setProperty('--k', en.target.clientWidth / 1080); });
const mount = root => { root.querySelectorAll('.frame').forEach(f => ro.observe(f)); root.querySelectorAll('.art').forEach(fitArt); };
const refit = () => document.querySelectorAll('#studio .art').forEach(fitArt);

function drawStyles(){
  const d = D || coverStub();
  $('styles').innerHTML = SYSTEMS.map((sys,k)=>`<button class="sty" data-k="${k}" aria-pressed="${k===state.s}"><div class="frame" style="pointer-events:none" aria-hidden="true">${art(k,0,d)}</div><div><b>${e(sys.name)}</b></div></button>`).join('');
  mount($('styles'));
}
function drawTrack(anim){
  if (!D) {
    $('track').innerHTML = state.mode === 'lib' && LIBRECAP ? `<div class="cell"><div class="empty">${LIBRECAP.emptyMsg()}</div></div>` : `<div class="cell"><div class="empty"><b>Your carousel starts here.</b><span>${RES && RES.err.books ? 'Check the number of books completed.' : RES && RES.err.year ? 'Check the year in section A.' : 'Add how many books you completed in section B. Everything else is optional.'}</span></div></div>`;
    $('dots').innerHTML = ''; return;
  }
  $('track').innerHTML = DECK.map((_,i)=>`<div class="cell">${frame(state.s,i,anim)}</div>`).join('');
  $('dots').innerHTML = DECK.map((k,i)=>`<button data-i="${i}" aria-label="Go to slide ${i+1}: ${e(slideName(k, D))}"></button>`).join('');
  mount($('track'));
}
function swapTrack(){ if (!D) return; $('track').querySelectorAll('.frame').forEach((f,i)=>{ f.dataset.s = state.s; f.innerHTML = art(state.s,DECK[i],D,true); f.setAttribute('aria-label',`Enlarge ${SYSTEMS[state.s].name}, slide ${i+1} of ${DECK.length}: ${slideName(DECK[i], D)}`); fitArt(f.firstElementChild); }); }
function drawGrid(){ $('grid').innerHTML = D ? DECK.map((k,i)=>`<figure class="tile ${i===state.i?'on':''}">${frame(state.s,i)}<figcaption><b>${e(slideName(k, D))}</b><span>${i+1} / ${DECK.length}</span></figcaption></figure>`).join('') : ''; mount($('grid')); }
function drawCompare(){ $('compare').innerHTML = D ? SYSTEMS.map((sys,k)=>`<figure class="tile ${k===state.s?'on':''}">${frame(k,state.i)}<figcaption><b>${e(sys.name)}</b><span>${k===state.s?'Selected':''}</span></figcaption></figure>`).join('') : ''; mount($('compare')); }

function labels(){
  const has = !!D && DECK.length > 0;
  $('pname').textContent = has ? slideName(DECK[state.i], D) : 'No slides yet';
  $('pnum').textContent = has ? `${state.i+1} / ${DECK.length} · ${SYSTEMS[state.s].name}` : SYSTEMS[state.s].name;
  $('prev').disabled = !has || state.i === 0; $('next').disabled = !has || state.i === DECK.length-1;
  $('dl').disabled = !has;
  $('dots').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-current', i===state.i));
  $('styles').querySelectorAll('.sty').forEach((b,k)=>b.setAttribute('aria-pressed', k===state.s));
  $('hint').textContent = !has ? '' : state.view==='slide' ? 'Swipe or use the arrow keys to move between slides. Select a slide to enlarge it.'
    : state.view==='grid' ? `The full carousel: ${DECK.length} ${pl(DECK.length,'slide','slides')}. Select any slide to enlarge it.`
    : 'The current slide in all four styles.';
}
function go(i, smooth=true){
  state.i = Math.max(0, Math.min(Math.max(0, DECK.length-1), i));
  const t = $('track');
  if (state.view === 'slide' && D) { state.prog = {i:state.i, t:Date.now()}; t.scrollTo({left: state.i * t.clientWidth, behavior: smooth ? 'smooth' : 'instant'}); }
  if (state.view === 'compare') drawCompare();
  if (state.view === 'grid') $('grid').querySelectorAll('.tile').forEach((f,k)=>f.classList.toggle('on', k===state.i));
  labels();
}
function setSys(k){
  if (k === state.s) return;
  state.s = k;
  if (state.view === 'grid') drawGrid(); else if (state.view === 'compare') drawCompare();
  swapTrack(); labels(); savePrefs(); if (state.mode === 'mine') saveDraft();
}
function setView(v){
  state.view = v;
  ['slide','grid','compare'].forEach(x=>{ $('view-'+x).hidden = x!==v; $('v-'+x).setAttribute('aria-pressed', x===v); });
  if (v==='grid') drawGrid();
  if (v==='compare') drawCompare();
  if (v==='slide') requestAnimationFrame(()=>{ refit(); go(state.i,false); });
  labels();
}
function redrawAll(){ drawStyles(); drawTrack(); if (state.view==='grid') drawGrid(); if (state.view==='compare') drawCompare(); if (state.lb) drawLb(); labels(); }

/* lightbox */
function openLb(s,i){ if (!D) return; state.lb = {s,i}; drawLb(); $('lb').classList.add('open'); $('lbx').focus(); }
function drawLb(){ const {s,i} = state.lb; if (i >= DECK.length) return closeLb(); const k = DECK[i]; $('lbhold').innerHTML = `<div class="frame" style="cursor:default">${art(s,k)}</div>`; mount($('lbhold'));
  $('lbname').textContent = slideName(k, D); $('lbsub').textContent = `${i+1} / ${DECK.length} · ${SYSTEMS[s].name}`;
  $('lbprev').disabled = i===0; $('lbnext').disabled = i===DECK.length-1; }
function lbStep(dl){ const i = state.lb.i + dl; if (i<0 || i>=DECK.length) return; state.lb.i = i; drawLb(); }
function closeLb(){ $('lb').classList.remove('open'); const last = state.lb; state.lb = null; if (last && last.s===state.s && last.i!==state.i) go(last.i,false); }

/* =====================================================================
   10. RECOMPUTE — form input → validation → derived record → active deck → preview
   ===================================================================== */
const ERR_INPUTS = {aud:['f-audH','f-audM'], lis:['f-lisH','f-lisM']};
function showErrors(){
  const {err, note} = RES;
  document.querySelectorAll('#form .err, #fs-mine .err, #story-extras .err').forEach(p => { const k = p.id.slice(2); p.textContent = err[k] || ''; });
  document.querySelectorAll('#form input, #form textarea, #fs-mine input, #fs-mine textarea, #story-extras input').forEach(el => el.removeAttribute('aria-invalid'));
  Object.keys(err).forEach(k => {
    const ids = ERR_INPUTS[k] || (k[0]==='g' && /^g\d+$/.test(k) ? [] : ['f-'+k]);
    ids.forEach(id => $(id) && $(id).setAttribute('aria-invalid','true'));
    if (/^g\d+$/.test(k)) document.querySelectorAll(`[data-row="${k.slice(1)}"]`).forEach(el=>el.setAttribute('aria-invalid','true'));
  });
  $('n-formats').textContent = note.formats || ''; $('n-genres').textContent = note.genres || ''; $('n-longPages').textContent = note.longPages || '';
  const count = Object.keys(err).filter(k => !['genres'].includes(k) || !Object.keys(err).some(x=>/^g\d+$/.test(x))).length;
  $('err-banner').hidden = !count;
  $('err-banner').innerHTML = count ? `<b>${count} ${pl(count,'entry needs','entries need')} a look.</b>Each one is left out of the artwork until it’s fixed, so nothing misleading reaches your slides.` : '';
}
function summaries(){
  const inp = input(), v = RES.v;
  $('sum-a').textContent = [v.kind === 'month' ? `${MONTHS[v.month-1]} ${v.year ?? ''}` : `Annual · ${v.year ?? ''}`, v.name, v.handle].filter(Boolean).join(' · ');
  $('sum-b').textContent = v.books === null ? 'Books completed is required' : [`${n(v.books)} ${books(v.books)}`, v.goal && `goal ${n(v.goal)}`, v.pages !== null && `${n(v.pages)} ${pl(v.pages,'page','pages')}`].filter(Boolean).join(' · ');
  const cBits = [v.genres.length ? `${v.genres.length} ${pl(v.genres.length,'genre','genres')}` : v.topExplicit && 'top genre', v.author && 'author', v.rating !== null && v.rating !== undefined && 'rating', v.five !== null && 'five-star reads', v.fav && 'favorite'].filter(Boolean);
  $('sum-c').textContent = cBits.length ? cBits.join(' · ') : 'Optional · genres, favorite author, ratings';
  const xb = [v.rated !== null && v.rated !== undefined && 'rated books', v.rereads !== null && v.rereads !== undefined && 'rereads', v.favAuthor && 'favorite author', v.longTitle && 'longest book'].filter(Boolean);
  $('sum-extra').textContent = xb.length ? xb.join(' · ') : 'Optional · unlocks more insights';
  $('sum-fmt').textContent = RES.err.formats || FORMATS.some(f=>RES.err[f.key]) ? 'Needs a look' : v.formats.length ? (v.formatsComplete ? 'Complete' : 'Partial') : 'Optional';
  $('c-twist').textContent = inp.twist ? `${clean(inp.twist).length} / 160` : '';
  document.querySelectorAll('.pw').forEach(s => s.textContent = v.kind === 'month' ? 'month' : 'year');
}
function renderCalc(){
  if (!D) { $('calc').innerHTML = `<p class="none">Add the number of books you completed to see your goal progress, shares and slide count.</p>`; return; }
  const rows = [], b = x => `<b>${x}</b>`, P = D.period;
  rows.push(['Recap', `${P.kind==='month' ? 'Monthly' : 'Annual'} · ${e(P.label)}`]);
  rows.push(['Books completed', b(n(D.completed))]);
  if (D.goal) rows.push(['Goal progress', D.completed === 0 ? `${b('0%')} of a ${n(D.goal)}-book goal` : D.overGoal > 0 ? `${b(D.goalPct+'%')} · ${n(D.beyond)} ${books(D.beyond)} beyond the goal of ${n(D.goal)}` : D.overGoal === 0 ? `${b('100%')} · goal complete` : `${b(D.goalPct+'%')} · ${n(D.remaining)} ${books(D.remaining)} to go of ${n(D.goal)}`]);
  if (D.formats.length) rows.push(['Formats', D.formats.map(f=>`${e(f.label)} ${b(pct1(f.pct))}`).join(' · ') + (D.formatsComplete ? '' : ` · <span style="color:var(--mute)">partial: ${n(D.completed - D.formatRest)} of ${n(D.completed)} books</span>`)]);
  if (D.top) rows.push([D.top.explicit ? 'Top genre' : topKind(D), `${b(e(topText(D)))}${D.top.count !== null ? ` · ${n(D.top.count)} ${books(D.top.count)}${D.top.tie.length ? ' each' : ''} · ${b(pct1(D.top.pct))} of books` : ' · count not entered'}`]);
  if (D.genres.length && !D.top.explicit) rows.push(['Genre breakdown', D.genresComplete ? `Complete · all ${n(D.completed)} books` : `Partial · ${n(D.completed - D.genreRest)} of ${n(D.completed)} books`]);
  if (D.topAuthor) rows.push(['Most-read author', `${b(e(D.topAuthor.name))}${D.topAuthor.count ? ` · ${n(D.topAuthor.count)} ${books(D.topAuthor.count)} · ${b(pct1(D.topAuthor.pct))} of books` : ''}`]);
  if (D.rating.average !== null) rows.push(['Average rating', `${b(rating(D.rating.average))} / 5`]);
  if (D.rating.fiveStar !== null) rows.push(['Five-star reads', `${b(n(D.rating.fiveStar))}${D.rating.fivePct !== null ? ` · ${b(pct1(D.rating.fivePct))} of books` : ''}`]);
  const hm = m => `${Math.floor(m/60)} h ${m%60} min`;
  if (D.audio) rows.push(['Audiobook content', `${b(D.audio.num + ' ' + D.audio.unit)} (${hm(D.audio.min)})`]);
  if (D.listen) rows.push(['Listening time', `${b(D.listen.num + ' ' + D.listen.unit)} (${hm(D.listen.min)})`]);
  if (D.pages !== null) rows.push(['Pages read', b(n(D.pages))]);
  const st = D.story, Sx = storyOf(), annual = D.period.kind === 'year';
  const why = {pages:'no usable pages, audio or formats yet', type:'no usable genre or author yet',
    twist: Sx.pick === 'off' ? 'left out in Your story' : st.outdated ? 'the chosen insight no longer fits your numbers' : Sx.pick === 'mine' ? 'no observation written yet' : 'no insight selected',
    awards: Sx.show.awards === 'off' ? 'switched off' : !st.awards.length ? 'no awards selected' : 'shorter carousel for monthly recaps; switch it on in Your story',
    persona: Sx.show.persona === 'off' ? 'switched off' : st.personaOutdated ? 'the chosen personality no longer fits your numbers' : !st.persona ? 'no personality fits your numbers yet' : 'shorter carousel for monthly recaps; switch it on in Your story'};
  rows.push(['Story', [`${TONES.find(t=>t.id===st.tone).name} tone`, st.ins ? `Plot Twist: ${st.ins.source === 'mine' ? 'your own words' : st.ins.source === 'edited' ? `${e(st.ins.name)}, edited` : e(st.ins.name)}` : '', st.persona ? `${e(st.persona.name)}${st.persona.self ? ' (self-declared)' : ''}` : '', st.awards.length ? `${st.awards.length} ${pl(st.awards.length,'award','awards')}` : ''].filter(Boolean).join(' · ')]);
  void annual;
  const off = SLIDES.filter(s=>!s.ok(D));
  rows.push(['Carousel', `${b(DECK.length + ' ' + pl(DECK.length,'slide','slides'))}: ${DECK.map(k=>e(SLIDES[k].name)).join(', ')}${off.length ? `<br><span style="color:var(--mute)">Skipped: ${off.map(s=>`${e(s.name)} (${why[s.id]})`).join('; ')}</span>` : ''}`]);
  $('calc').innerHTML = `<dl>${rows.map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}
function recompute(){
  const prevId = D && DECK.length ? SLIDES[DECK[state.i]].id : null;
  if (state.mode === 'lib' && LIBRECAP) { const b = LIBRECAP.build(storyOf()); RES = b.RES; D = b.D; DECK = b.deck; }
  else {
  RES = validate(input());
  D = RES.ok ? tell(derive(buildRecap(RES.v)), storyOf()) : null;
  DECK = D ? SLIDES.map((s,i)=>i).filter(i=>SLIDES[i].ok(D)) : [];
  }
  if (prevId) {
    const j = DECK.findIndex(k=>SLIDES[k].id===prevId);
    if (j >= 0) state.i = j;
    else { const pk = SLIDES.findIndex(s=>s.id===prevId); let best = 0; DECK.forEach((k,jj)=>{ if (k < pk) best = jj; }); state.i = best; }
  }
  state.i = Math.max(0, Math.min(state.i, DECK.length-1));
  if (state.mode === 'lib') LIBRECAP.draw(); else { showErrors(); summaries(); renderCalc(); }
  drawStory(); redrawAll(); go(state.i, false);
}

/* =====================================================================
   11. THE FORM — plain-language fields, progressive disclosure, live preview
   ===================================================================== */
$('f-month').innerHTML = MONTHS.map((m,i)=>`<option value="${i+1}">${m}</option>`).join('');
$('genre-list').innerHTML = GENRES.map(g=>`<option value="${e(g)}">`).join('');
$('examples').innerHTML = EXAMPLES.map((x,i)=>`<button type="button" data-ex="${i}"><span class="opt" style="margin:0 6px 0 0">Example</span>“${e(x.t)}”</button>`).join('');
function drawGenreRows(){
  const rows = input().genres;
  $('grows').innerHTML = rows.map((g,i)=>`<div><div class="grow"><input type="text" list="genre-list" data-row="${i}" data-col="name" aria-label="Genre ${i+1} name" value="${e(g.name)}" maxlength="40" aria-describedby="e-g${i}"><input type="text" inputmode="numeric" data-row="${i}" data-col="count" aria-label="Books in genre ${i+1}" value="${e(g.count)}" aria-describedby="e-g${i}"><button type="button" class="x" data-del="${i}" aria-label="Remove genre ${i+1}">&#10005;</button></div><p class="err" id="e-g${i}"></p></div>`).join('');
}
function applyVis(){
  const inp = input();
  $('w-month').hidden = inp.kind !== 'month';
  $('w-rows').hidden = inp.genreMode !== 'rows'; $('w-top').hidden = inp.genreMode !== 'top';
}
function fillForm(){
  const inp = input();
  TEXT_KEYS.forEach(k => { const el = $('f-'+k); if (el) el.value = inp[k]; });
  $('f-kind-year').checked = inp.kind !== 'month'; $('f-kind-month').checked = inp.kind === 'month';
  $('f-gm-rows').checked = inp.genreMode !== 'top'; $('f-gm-top').checked = inp.genreMode === 'top';
  drawGenreRows(); applyVis();
}
let tRe, tSave;
function changed(){ clearTimeout(tRe); tRe = setTimeout(recompute, 140); clearTimeout(tSave); tSave = setTimeout(saveDraft, 450); }
function onEdit(ev){
  if (state.mode === 'lib' && LIBRECAP) { LIBRECAP.onEdit(ev); return; }
  if (state.mode !== 'mine') return;
  const t = ev.target;
  if (t.name === 'kind') { mine.kind = t.value; applyVis(); }
  else if (t.name === 'genreMode') { mine.genreMode = t.value; applyVis(); }
  else if (t.dataset.row) mine.genres[+t.dataset.row][t.dataset.col] = t.value;
  else if (t.id && t.id.startsWith('f-') && t.id.slice(2) in mine) mine[t.id.slice(2)] = t.value;
  else return;
  changed();
}
['form','fs-mine','story-extras'].forEach(id => { $(id).addEventListener('input', onEdit); $(id).addEventListener('change', onEdit); });
$('form').addEventListener('submit', ev => ev.preventDefault());
$('add-genre').addEventListener('click', () => { if (mine.genres.length >= 20) return; mine.genres.push({name:'',count:''}); drawGenreRows(); changed(); $('grows').querySelector(`[data-row="${mine.genres.length-1}"]`).focus(); });
$('grows').addEventListener('click', ev => { const b = ev.target.closest('[data-del]'); if (!b || state.mode !== 'mine') return; mine.genres.splice(+b.dataset.del, 1); if (!mine.genres.length) mine.genres.push({name:'',count:''}); drawGenreRows(); changed(); });
$('examples').addEventListener('click', ev => { const b = ev.target.closest('[data-ex]'); if (!b || (state.mode !== 'mine' && state.mode !== 'lib')) return; const x = EXAMPLES[+b.dataset.ex]; if (state.mode === 'lib') { LIBRECAP.setMine({twist:x.t, emph:x.m}); $('f-twist').value = x.t; $('f-twistEmph').value = x.m; $('f-twist').focus(); return; } mine.twist = x.t; mine.twistEmph = x.m; $('f-twist').value = x.t; $('f-twistEmph').value = x.m; $('f-twist').focus(); changed(); });

/* =====================================================================
   12. EXPORT — the slide is re-rendered at full size from the same template, wrapped in SVG
       with its fonts embedded, drawn to a 1080 × 1350 canvas and encoded as PNG
   ===================================================================== */
let DLNS;   // downloads capability: undefined while asking, null when unavailable, 'native' outside Claude
const dlReady = window.claude && typeof window.claude.use === 'function'
  ? Promise.resolve().then(() => window.claude.use('downloads')).then(x => DLNS = x || null, () => DLNS = null)
  : Promise.resolve(DLNS = 'native');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function dlNs(){ if (DLNS === undefined) await Promise.race([dlReady, sleep(5000)]); return DLNS === undefined ? null : DLNS; }
let toastT;
function toast(msg, bad){ const t = $('toast'); t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(()=>t.classList.remove('show'), bad ? 6000 : 3800); }
const artCSS = () => $('art-css').textContent;
const fontCSS = sysId => (window.BM_FONTS || []).filter(f => SYS_FONTS[sysId].includes(f.family)).map(f => f.css).join('\n');
async function renderPNG(s, k){
  if (!window.BM_FONTS) throw new Error('The artwork fonts did not load.');
  if (document.fonts) { await document.fonts.ready; await Promise.all(SYS_FONTS[SYSTEMS[s].id].map(f => document.fonts.load(`40px "${f}"`).catch(()=>null))); }
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;left:0;top:0;width:1080px;height:1350px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1';
  host.innerHTML = `<div class="art export ${SYSTEMS[s].cls}">${SYSTEMS[s].slides[k](D, COPY)}</div>`;
  document.body.appendChild(host);
  try {
    const el = host.firstElementChild; fitArt(el);
    const xml = new XMLSerializer().serializeToString(el);
    const css = (artCSS() + '\n' + fontCSS(SYSTEMS[s].id)).replace(/]]>/g, ']] >');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350"><foreignObject x="0" y="0" width="1080" height="1350"><div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;width:1080px;height:1350px;overflow:hidden;margin:0"><style><![CDATA[${css}]]></style>${xml}</div></foreignObject></svg>`;
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('The browser could not draw this slide.')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
    if (img.decode) await img.decode().catch(()=>{});
    const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1350;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0);
    await sleep(120); ctx.clearRect(0, 0, 1080, 1350); ctx.drawImage(img, 0, 0);   // second pass once embedded fonts are decoded
    return await new Promise((res, rej) => { try { cv.toBlob(b => b ? res(b) : rej(new Error('PNG encoding failed.')), 'image/png'); } catch (x) { rej(new Error('This browser blocks reading the rendered image.')); } });
  } finally { host.remove(); }
}
const fileName = (s, i) => { const p = D.period; return `bookmarked-${p.file}-${SYSTEMS[s].slug}-${String(i+1).padStart(2,'0')}-${SLIDES[DECK[i]].slug}.png`; };
async function deliver(data, name, fallback){
  const ns = await dlNs();
  if (ns && ns !== 'native') {
    try { const r = await ns.save({filename:name, data}); if (r && r.status === 'delivered') toast('Sent.'); else toast(`Saved ${name}`); return true; }
    catch (x) {
      const code = x && x.code;
      if (code === 'declined') { toast('Download cancelled.'); return false; }
      if (code === 'rate_limited') { toast('Another download is waiting for your confirmation.'); return false; }
      if (code === 'host_unavailable') { toast('This app can’t save files. Open Bookmarked. in a browser or on a computer to download.', true); return false; }
    }
  }
  if (ns === 'native') { const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], {type:'application/json'})); const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url), 4000); toast(`Download started: ${name}`); return true; }
  fallback(); return false;
}
let busy = false;
async function exportSlide(s, i){
  if (!D || busy) return;
  if (SLIDES[DECK[i]].id === 'twist' && D.story.warnEdit && !await ask('Check your Plot Twist first?', `Your numbers changed after you edited this headline. The slide’s evidence is current (${D.story.ins.evidence.stmt}), but your wording may not be. Export it anyway?`, 'Export anyway')) return;
  busy = true;
  const name = fileName(s, i), btns = [$('dl'), $('lbdl')];
  btns.forEach(b => { b.disabled = true; b.dataset.t = b.textContent; b.textContent = 'Rendering…'; });
  try {
    const blob = await renderPNG(s, DECK[i]);
    await deliver(blob, name, () => {
      const url = URL.createObjectURL(blob); $('img-out').src = url; $('img-out').alt = `${slideName(DECK[i], D)}, ${SYSTEMS[s].name}, 1080 by 1350 pixels`;
      $('img-p').textContent = `This view doesn’t allow direct downloads. Press and hold the image (or right-click it) and choose Save Image. It’s the full 1080 × 1350 PNG. Suggested name: ${name}`;
      $('imgdlg').showModal();
    });
  } catch (x) { toast(`Couldn’t create the PNG. ${x && x.message ? x.message : ''}`, true); }
  finally { busy = false; btns.forEach(b => { b.textContent = b.dataset.t; }); labels(); $('lbdl').disabled = false; }
}
/* Save to Photos (phones and tablets). A normal download on iPhone lands in Files, which Instagram
   can't pick from, so touch devices render the slides first and then hand them to the system share
   sheet ("Save N Images" puts them in Photos). The share call runs on its own tap, after rendering,
   because iOS only opens the sheet straight from a tap. Where sharing files isn't possible (older
   phones, or a view that blocks it) the same panel shows each full-size PNG to press and hold.
   Computers keep the direct PNG download above. */
const TOUCH = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch (x) { return false; } })();
const canShareFiles = files => { try { return !!(navigator.share && navigator.canShare && navigator.canShare({files})); } catch (x) { return false; } };
const SHARE = TOUCH && canShareFiles([new File([new Blob(['x'], {type:'image/png'})], 'bookmarked.png', {type:'image/png'})]);
let saveFiles = [], saveUrls = [];
function clearSave(){ saveUrls.forEach(u => URL.revokeObjectURL(u)); saveUrls = []; saveFiles = []; $('save-list').innerHTML = ''; }
const holdTip = n => `Press and hold ${n > 1 ? 'each slide' : 'the slide'} and choose Add to Photos (or Save Image). ${n > 1 ? 'Each one is' : 'It’s'} the full 1080 × 1350 PNG.`;
async function saveToPhotos(s, idxs){
  if (!D || busy || !idxs.length) return;
  if (idxs.some(i => SLIDES[DECK[i]].id === 'twist') && D.story.warnEdit && !await ask('Check your Plot Twist first?', `Your numbers changed after you edited this headline. The slide’s evidence is current (${D.story.ins.evidence.stmt}), but your wording may not be. Save it anyway?`, 'Save anyway')) return;
  busy = true; clearSave();
  const n = idxs.length;
  $('save-h').textContent = n > 1 ? 'Save your carousel' : 'Save your slide';
  $('save-share').hidden = true;
  if (!$('savedlg').open) $('savedlg').showModal();
  try {
    for (let j = 0; j < n; j++) {
      const i = idxs[j];
      $('save-p').textContent = n > 1 ? `Preparing slide ${j+1} of ${n}…` : 'Preparing your slide…';
      const blob = await renderPNG(s, DECK[i]);
      const name = fileName(s, i), url = URL.createObjectURL(blob);
      saveFiles.push(new File([blob], name, {type:'image/png'})); saveUrls.push(url);
      const fig = document.createElement('figure');
      fig.innerHTML = `<img alt="${e(slideName(DECK[i], D))}, ${e(SYSTEMS[s].name)}, 1080 by 1350 pixels"><figcaption>${i+1} / ${DECK.length} · ${e(slideName(DECK[i], D))}</figcaption>`;
      fig.firstElementChild.src = url; $('save-list').appendChild(fig);
    }
    const share = SHARE && canShareFiles(saveFiles);
    $('save-share').hidden = !share;
    $('save-share').textContent = n > 1 ? `Save all ${n} to Photos` : 'Save to Photos';
    $('save-p').textContent = share
      ? `Tap ${n > 1 ? `Save all ${n} to Photos` : 'Save to Photos'}, then choose ${n > 1 ? `Save ${n} Images` : 'Save Image'} on the share sheet. You can also press and hold any slide below and choose Add to Photos.`
      : holdTip(n);
    if (share) $('save-share').focus();
  } catch (x) { $('save-p').textContent = `Couldn’t create the ${n > 1 ? 'PNGs' : 'PNG'}. ${x && x.message ? x.message : ''}`; }
  finally { busy = false; }
}
$('save-share').addEventListener('click', async () => {
  if (!saveFiles.length) return;
  try { await navigator.share({files: saveFiles}); }
  catch (x) {
    if (x && x.name === 'AbortError') return;   // the share sheet was closed without choosing anything
    $('save-share').hidden = true;
    $('save-p').textContent = 'Sharing isn’t available in this view. ' + holdTip(saveFiles.length);
  }
});
$('save-close').addEventListener('click', () => $('savedlg').close());
$('savedlg').addEventListener('close', clearSave);
if (TOUCH) { $('dl').textContent = 'Save to Photos'; $('lbdl').textContent = 'Save to Photos'; $('dl').title = 'Save the whole carousel to Photos, or share it'; $('lbdl').title = 'Save this slide to Photos, or share it'; }
$('dl').addEventListener('click', () => TOUCH ? saveToPhotos(state.s, DECK.map((_, i) => i)) : exportSlide(state.s, state.i));
$('lbdl').addEventListener('click', () => state.lb && (TOUCH ? saveToPhotos(state.lb.s, [state.lb.i]) : exportSlide(state.lb.s, state.lb.i)));
$('img-close').addEventListener('click', () => { $('imgdlg').close(); URL.revokeObjectURL($('img-out').src); });

/* =====================================================================
   13. DRAFTS — personal input only, on this device, plus a JSON backup
   ===================================================================== */
const hhmm = t => new Date(t).toLocaleTimeString([], {hour:'numeric', minute:'2-digit'});
function saveStatus(){
  if (state.mode !== 'mine') return;
  $('save-status').textContent = !CAN_STORE ? 'This browser view can’t keep drafts. Use Back up draft to save a copy.' : isBlank(mine) ? 'Your draft saves on this device as you type.' : savedAt ? `Draft saved on this device · ${hhmm(savedAt)}` : '';
}
function saveDraft(){
  if (state.mode !== 'mine' || !CAN_STORE) return saveStatus();
  if (isBlank(mine)) { store.del(KEY); savedAt = null; }
  else if (store.set(KEY, {app:'Bookmarked.', version:3, savedAt:Date.now(), style:SYSTEMS[state.s].id, input:mine})) savedAt = Date.now();
  saveStatus();
}
const savePrefs = () => store.set(PREF, {mode:state.mode, style:SYSTEMS[state.s].id});
function ask(title, body, yes){
  return new Promise(res => { $('ask-h').textContent = title; $('ask-p').textContent = body; $('ask-yes').textContent = yes;
    const dlg = $('ask'); const done = v => { dlg.close(); $('ask-yes').onclick = $('ask-no').onclick = null; res(v); };
    $('ask-yes').onclick = () => done(true); $('ask-no').onclick = () => done(false); dlg.oncancel = () => done(false); dlg.showModal(); });
}
$('reset').addEventListener('click', async () => {
  if (isBlank(mine)) { toast('Your recap is already empty.'); return; }
  if (!await ask('Start over?', 'This clears every field and story choice in your recap on this device. Only a backup file can bring it back. The demo is not affected.', 'Clear my recap')) return;
  mine = blankMine(); store.del(KEY); savedAt = null; state.editing = null; fillForm(); recompute(); saveStatus(); toast('Your recap was cleared.');
});
$('backup').addEventListener('click', async () => {
  if (isBlank(mine)) { toast('Nothing to back up yet.'); return; }
  const v = RES.v, per = v.kind === 'month' ? `${v.year}-${MONTHS[v.month-1].toLowerCase()}` : `${v.year}-annual`;
  const name = `bookmarked-draft-${per}.json`, json = JSON.stringify({app:'Bookmarked.', kind:'draft', version:3, savedAt:new Date().toISOString(), style:SYSTEMS[state.s].id, input:mine}, null, 2);
  await deliver(json, name, () => { $('img-out').removeAttribute('src'); $('img-out').hidden = true; $('img-p').textContent = 'This view doesn’t allow downloads, so your backup is below. Copy it into a note or file named ' + name + '.';
    let ta = $('json-out'); if (!ta) { ta = document.createElement('textarea'); ta.id = 'json-out'; ta.rows = 10; ta.readOnly = true; ta.style.cssText = 'font:13px/1.4 ui-monospace,monospace;margin-top:8px'; $('img-out').after(ta); }
    ta.hidden = false; ta.value = json; $('imgdlg').showModal(); ta.select(); });
});
$('imgdlg').addEventListener('close', () => { $('img-out').hidden = false; const ta = $('json-out'); if (ta) ta.hidden = true; });
const openRestore = () => $('restore-file').click();
$('restore').addEventListener('click', openRestore);
$('restore-file').addEventListener('change', async ev => {
  const file = ev.target.files && ev.target.files[0]; ev.target.value = '';
  if (!file) return;
  let data; try { data = JSON.parse(await file.text()); } catch { toast('That file isn’t a Bookmarked. backup.', true); return; }
  if (!data || typeof data !== 'object' || !data.input || typeof data.input !== 'object') { toast('That file isn’t a Bookmarked. backup.', true); return; }
  if (!isBlank(mine) && !await ask('Replace your current recap?', 'Restoring this backup replaces everything currently in your recap on this device.', 'Replace it')) return;
  mine = sanitize(data.input);
  const k = SYSTEMS.findIndex(x => x.id === data.style); if (k >= 0) state.s = k;
  enter('mine'); saveDraft(); toast('Backup restored.');
});

/* =====================================================================
   14. MODES, EVENTS AND START-UP
   ===================================================================== */
function setTab(t){ state.tab = t; $('studio').dataset.tab = t; $('t-edit').setAttribute('aria-pressed', t==='edit'); $('t-preview').setAttribute('aria-pressed', t==='preview'); if (t === 'preview') requestAnimationFrame(()=>{ refit(); go(state.i,false); }); }
function enter(mode){
  state.mode = mode;
  $('start').hidden = true; $('studio-wrap').hidden = false; $('tools').hidden = false;
  $('m-demo').setAttribute('aria-pressed', mode==='demo'); $('m-mine').setAttribute('aria-pressed', mode==='mine'); $('m-lib').setAttribute('aria-pressed', mode==='lib');
  $('demo-banner').hidden = mode !== 'demo'; $('draft-tools').hidden = mode !== 'mine'; $('err-banner').hidden = true;
  $('studio').dataset.src = mode; $('ft-data-l').textContent = mode === 'lib' ? 'Your library' : 'Your reading';
  $('sx-extra').hidden = mode === 'lib'; $('lib-story').hidden = mode !== 'lib';
  $('fs').disabled = $('fs-mine').disabled = $('story-extras').disabled = mode === 'demo'; $('add-genre').hidden = mode === 'demo'; $('examples').closest('.fld').hidden = mode === 'demo';
  $('aw-add').hidden = mode === 'demo'; state.editing = null;
  ['sec-c'].forEach(id => $(id).open = mode === 'demo' || !isBlank(mine) && $(id).open);
  if (mode === 'demo') { $('sec-a').open = $('sec-b').open = true; }
  if (mode === 'lib') LIBRECAP.enter(); else fillForm();
  setFTab(state.ftab); recompute(); saveStatus(); savePrefs();
  setTab(mode === 'demo' ? 'preview' : 'edit');
}
function setFTab(t){ state.ftab = t; $('pg-data').hidden = t !== 'data' || state.mode === 'lib'; $('pg-lib').hidden = t !== 'data' || state.mode !== 'lib'; $('pg-story').hidden = t !== 'story'; $('ft-data').setAttribute('aria-pressed', t === 'data'); $('ft-story').setAttribute('aria-pressed', t === 'story'); }
$('ft-data').addEventListener('click', () => setFTab('data'));
$('ft-story').addEventListener('click', () => setFTab('story'));
$('go-story').addEventListener('click', () => { setFTab('story'); $('pg-story').scrollIntoView({block:'start', behavior:'smooth'}); });
$('go-mine').addEventListener('click', () => enter('mine'));
$('go-demo').addEventListener('click', () => enter('demo'));
$('m-demo').addEventListener('click', () => state.mode !== 'demo' && enter('demo'));
$('m-mine').addEventListener('click', () => state.mode !== 'mine' && enter('mine'));
$('m-lib').addEventListener('click', () => state.mode !== 'lib' && enter('lib'));
$('go-lib').addEventListener('click', () => enter('lib'));
$('demo-to-mine').addEventListener('click', () => enter('mine'));
$('t-edit').addEventListener('click', () => setTab('edit'));
$('t-preview').addEventListener('click', () => setTab('preview'));
$('styles').addEventListener('click', ev => { const b = ev.target.closest('.sty'); if (b) setSys(+b.dataset.k); });
$('prev').addEventListener('click', ()=>go(state.i-1));
$('next').addEventListener('click', ()=>go(state.i+1));
$('dots').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) go(+b.dataset.i); });
['slide','grid','compare'].forEach(v => $('v-'+v).addEventListener('click', ()=>setView(v)));
document.querySelector('.pane-preview').addEventListener('click', ev => { const f = ev.target.closest('.frame[data-s]'); if (!f) return; const s = +f.dataset.s, i = +f.dataset.i; if (state.view==='grid') { state.i = i; labels(); } openLb(s,i); });
$('lbx').addEventListener('click', closeLb);
$('lbprev').addEventListener('click', ()=>lbStep(-1));
$('lbnext').addEventListener('click', ()=>lbStep(1));
$('lb').addEventListener('click', ev => { if (ev.target === $('lb') || ev.target === $('lbhold')) closeLb(); });
document.addEventListener('keydown', ev => {
  if (document.querySelector('dialog[open]')) return;
  if (state.lb) { if (ev.key==='Escape') closeLb(); if (ev.key==='ArrowLeft') lbStep(-1); if (ev.key==='ArrowRight') lbStep(1); return; }
  if (ev.target.closest && ev.target.closest('input,textarea,select,summary')) return;
  if (state.mode === null || $('studio-wrap').hidden) return;
  if (ev.key==='ArrowLeft') { ev.preventDefault(); go(state.i-1); }
  if (ev.key==='ArrowRight') { ev.preventDefault(); go(state.i+1); }
});
let st; $('track').addEventListener('scroll', () => { clearTimeout(st); st = setTimeout(()=>{ const t = $('track'); if (!t.clientWidth) return; const i = Math.round(t.scrollLeft / t.clientWidth); if (state.prog && Date.now() - state.prog.t < 1500 && i !== state.prog.i) return; state.prog = null; if (i !== state.i && i < DECK.length) { state.i = i; labels(); } }, 90); });
const tro = new ResizeObserver(()=>{ if (state.view==='slide' && $('track').clientWidth) $('track').scrollTo({left: state.i * $('track').clientWidth, behavior:'instant'}); });
tro.observe($('track'));


/* =====================================================================
   15. YOUR STORY — tone, Plot Twist insights, awards, personality. Re-rendered from D.story on every recompute;
       text boxes the reader types in live outside the re-rendered parts, so focus is never lost.
   ===================================================================== */
const mk = (h, em) => { if (!em) return e(h); const i = h.toLowerCase().indexOf(em.toLowerCase()); return i < 0 ? e(h) : e(h.slice(0,i)) + '<mark>' + e(h.slice(i, i+em.length)) + '</mark>' + e(h.slice(i+em.length)); };
const why = (rule, extra) => `<details class="why"><summary>Why this</summary><p>${e(rule)}${extra ? ' ' + e(extra) : ''}</p></details>`;
const radio = (on, act, v, inner, cls = 'ins') => `<div class="${cls}" role="radio" tabindex="0" aria-checked="${on}" data-act="${act}" data-v="${e(v)}"><span class="rd"></span>${inner}</div>`;
const showRow = (k, label, S) => { const annual = D && D.period.kind === 'year';
  return `<div class="showrow"><span class="lab">${label}</span><div class="seg" role="group" aria-label="${label}">${['auto','on','off'].map(x=>`<button type="button" data-act="show" data-k="${k}" data-v="${x}" aria-pressed="${S.show[k]===x}">${x === 'auto' ? 'Auto' : x === 'on' ? 'On' : 'Off'}</button>`).join('')}</div>
    <p>${S.show[k] === 'auto' ? (state.mode === 'lib' ? 'Auto: included when it’s one of the strongest slides for this period.' : annual ? 'Auto: included in annual recaps when there’s something to show.' : 'Auto: left out of monthly recaps to keep the carousel short. Choose On to include it.') : S.show[k] === 'on' ? 'Included whenever there’s something to show.' : 'Left out of the carousel.'}</p></div>`; };
let tStory;
function persistStory(){ if (state.mode === 'demo') store.set(DKEY, demoStory); else if (state.mode === 'lib') LIBRECAP.save(); else { clearTimeout(tSave); tSave = setTimeout(saveDraft, 300); } }
function storyChanged(soon){ persistStory(); if (soon) { clearTimeout(tStory); tStory = setTimeout(recompute, 160); } else recompute(); }

function drawStory(){
  const S = storyOf(), st = D && D.story;
  if (state.mode === 'lib' && LIBRECAP) LIBRECAP.drawStory();
  $('tones').innerHTML = TONES.map(t=>`<button type="button" role="radio" aria-checked="${S.tone===t.id}" data-act="tone" data-v="${t.id}"><b>${t.name}</b><span>${t.hint}</span></button>`).join('');
  $('ft-dot').hidden = !(st && (st.outdated || st.personaOutdated || st.warnEdit));
  if (!D) {
    const msg = `<div class="alert soft"><b>Add your reading first.</b>Your story is built from what you enter in step 1. Only the books completed are required.</div>`;
    $('twist-dyn').innerHTML = msg; $('awards-dyn').innerHTML = ''; $('persona-dyn').innerHTML = ''; $('say-w').hidden = true; $('edit-box').hidden = true; $('fs-mine').hidden = S.pick !== 'mine';
    ['sum-twist','sum-awards','sum-persona'].forEach(id => $(id).textContent = ''); return;
  }
  drawTwist(S, st); drawAwards(S, st); drawPersona(S, st);
}

function drawTwist(S, st){
  const top = st.autoId !== undefined ? st.all.find(i => i.id === st.autoId) : st.sug.find(i => !i.fallback), sel = S.pick === 'auto' ? (top && top.id) : S.pick, list = st.sug.slice();
  const extra = st.all.find(i => i.id === sel); if (extra && !list.includes(extra)) list.unshift(extra);
  let h = '';
  if (st.outdated) h += `<div class="alert"><b>“${e(st.outdated.name)}” no longer fits your numbers.</b>It needs: ${e(st.outdated.rule)} Plot Twist is off the carousel so an outdated claim can’t be exported. Any edits you made are kept in case the numbers change back.<div class="acts-row"><button type="button" class="btn sm pri" data-act="pick" data-v="auto">Use the top suggestion</button>${S.edits[st.outdated.id] && S.edits[st.outdated.id].h ? `<button type="button" class="btn sm" data-act="tomine" data-v="${e(st.outdated.id)}">Keep my edited words as my own</button>` : ''}</div></div>`;
  if (st.warnEdit) h += `<div class="alert"><b>Your numbers changed after you edited this.</b>The evidence now reads: ${e(st.ins.evidence.stmt)}. Check that your wording still holds; you’ll be asked before exporting it.<div class="acts-row"><button type="button" class="btn sm" data-act="resign">It’s still accurate</button><button type="button" class="btn sm" data-act="restore" data-v="${e(st.ins.id)}">Restore generated wording</button></div></div>`;
  if (!top) h += `<div class="alert soft"><b>Not enough for a pattern yet.</b>Patterns start at a few books (most need 5 or more) plus genres, formats, authors, ratings or a goal. Here’s what can be said for certain, or write an observation of your own.</div>`;
  h += `<div class="cards" role="radiogroup" aria-label="Suggested insights">${list.map(i => {
    const r = renderInsight(i, S, D), on = sel === i.id && !['mine','off'].includes(S.pick);
    const chips = `<span class="chip">${e(i.name)}</span>${on && S.pick === 'auto' ? '<span class="chip k">Auto-picked</span>' : ''}${i.fallback ? '<span class="chip">Plain fact</span>' : ''}${r.play ? '<span class="chip w">Creative liberty</span>' : ''}${r.source === 'edited' ? '<span class="chip u">Edited by you</span>' : ''}`;
    const card = radio(on, 'pick', i.id, `<span class="bx"><span class="chips">${chips}</span><span class="hd">${mk(r.headline, r.emphasis)}</span>${r.support ? `<span class="sp">${e(r.support)}</span>` : ''}<div class="evid"><b>Evidence:</b> ${e(i.ev.stmt)}.</div>${why(i.rule, r.play ? 'Creative liberty: this joke goes further than the numbers can show, so treat it as a suggestion rather than a fact.' : '')}</span>`);
    const acts = on ? `<div class="acts-row ins-acts">${r.vn > 1 && r.source !== 'edited' ? `<button type="button" class="btn sm" data-act="vary" data-v="${i.id}">Another wording · ${r.vi + 1} of ${r.vn}</button>` : ''}<button type="button" class="btn sm" data-act="edit" data-v="${i.id}">Edit wording</button>${r.source === 'edited' ? `<button type="button" class="btn sm" data-act="restore" data-v="${i.id}">Restore generated</button>` : ''}</div>` : '';
    return card + acts; }).join('')}</div>`;
  h += `<div class="opts">${radio(S.pick === 'mine', 'pick', 'mine', `Write my own observation<small>Yours, not checked against your numbers</small>`, 'opt-row')}${radio(S.pick === 'off', 'pick', 'off', 'Leave Plot Twist out', 'opt-row')}</div>`;
  $('twist-dyn').innerHTML = h;
  $('fs-mine').hidden = S.pick !== 'mine';
  const cites = CITES(D), cur = input().twistCite;
  $('f-twistCite').innerHTML = `<option value="">No statistic</option>` + cites.map(c => `<option value="${c.id}"${c.id === cur ? ' selected' : ''}>${e(c.label)} · ${e(c.ev.stmt)}</option>`).join('');
  const editing = state.editing && state.editing === sel && !['mine','off'].includes(S.pick) && st.all.some(i => i.id === sel);
  $('edit-box').hidden = !editing;
  $('sum-twist').textContent = S.pick === 'off' ? 'Left out' : st.outdated ? 'Needs a look: insight no longer fits' : !st.ins ? (S.pick === 'mine' ? 'Write your observation' : 'Nothing selected') : st.ins.source === 'mine' ? `Your words: “${st.ins.headline.length > 40 ? st.ins.headline.slice(0,38) + '…' : st.ins.headline}”` : `${st.ins.name} · ${st.ins.source === 'edited' ? 'edited' : 'generated'}`;
}

function drawAwards(S, st){
  const sel = st.sel, full = sel.length >= 3;
  const row = (a, mineA) => { const on = sel.includes(a.key);
    return `<label class="aw${!on && full ? ' off' : ''}"><input type="checkbox" data-act="awsel" data-v="${e(a.key)}"${on ? ' checked' : ''}${!on && full ? ' disabled' : ''}><span><b>${e(a.title)}</b> · ${e(a.winner)}${a.note ? `<span class="sp">${e(a.note)}</span>` : ''}${a.auto ? why(a.rule) : ''}</span>${mineA ? `<button type="button" class="x" data-act="awdel" data-v="${e(a.uid)}" aria-label="Remove ${e(a.title)}">&#10005;</button>` : '<span></span>'}</label>`; };
  let h = showRow('awards', 'Reading Awards slide', S);
  h += `<p class="help" style="margin:2px 0 8px"><b>${st.awards.length} of 3</b> on the slide. Tick up to three.</p>`;
  if (st.staleAwards.length) h += `<div class="alert soft"><b>No longer supported by your numbers:</b> ${e(st.staleAwards.join(', '))}. ${st.staleAwards.length === 1 ? 'It’s' : 'They’re'} off the slide.</div>`;
  h += `<div class="grp">EARNED FROM YOUR NUMBERS</div><div class="cards">${st.awardsAuto.length ? st.awardsAuto.map(a => row(a, false)).join('') : '<p class="help">None yet. Automatic awards need a goal, an author count, ratings, formats or genres.</p>'}</div>`;
  h += `<div class="grp">GIVEN BY YOU</div><div class="cards">${st.awardsMine.length ? st.awardsMine.map(a => row(a, true)).join('') : `<p class="help">${state.mode === 'demo' ? 'The demo has none of its own here.' : 'Subjective awards are yours to give: Bookmarked. never guesses a book’s emotional impact.'}</p>`}</div>`;
  $('awards-dyn').innerHTML = h;
  $('sum-awards').textContent = S.show.awards === 'off' ? 'Slide off' : st.showAwards ? `${st.awards.length} on the slide` : st.awards.length ? 'Off for monthly recaps' : 'Optional';
}

function drawPersona(S, st){
  const P = st.persona, pp = S.persona, el = st.archeElig.slice(0, 5);
  let h = showRow('persona', 'Reading Personality slide', S);
  if (st.personaOutdated) h += `<div class="alert"><b>“${e(st.personaOutdated.name)}” no longer fits your numbers.</b>It needs: ${e(st.personaOutdated.rule)} It’s off the carousel until you choose again.<div class="acts-row"><button type="button" class="btn sm pri" data-act="ppick" data-v="auto">Use the top suggestion</button><button type="button" class="btn sm" data-act="pself" data-v="${e(st.personaOutdated.id)}">Keep it as self-declared</button></div></div>`;
  if (!el.length) h += `<div class="alert soft"><b>No personality fits your numbers yet.</b>Each one needs its own evidence, and most start at 5 completed books. You can still choose one yourself below; the slide will say it’s self-declared.</div>`;
  h += `<div class="cards" role="radiogroup" aria-label="Suggested personalities">${el.map((x,i) => { const on = P && !P.self && P.id === x.id;
    return radio(on, 'ppick', x.id, `<span class="bx"><span class="chips"><span class="chip">${i === 0 ? 'Best match' : 'Also fits'}</span>${on && pp.pick === 'auto' ? '<span class="chip k">Auto-picked</span>' : ''}</span><span class="hd">${e(x.a.name)}</span><span class="sp">${e(typeof x.a.line === 'function' ? x.a.line(x.m) : x.a.line)}</span><div class="evid"><b>Evidence:</b> ${e(x.m.stat)}.</div>${why(x.a.rule, 'A playful editorial classification, not a psychological assessment.')}</span>`); }).join('')}</div>`;
  h += `<div class="opts">${radio(pp.pick === 'off', 'ppick', 'off', 'No personality', 'opt-row')}</div>`;
  h += `<div class="fld" style="margin-top:12px"><label for="p-any">Or choose any personality yourself</label><select id="p-any" data-act="pany"><option value="">Choose…</option>${ARCHETYPES.slice(0, archTotal(D)).map(a => { const ok = st.archeElig.some(x=>x.id===a.id); return `<option value="${a.id}"${P && P.self && P.id === a.id ? ' selected' : ''}>${e(a.name)}${ok ? ' · fits your numbers' : ' · self-declared'}</option>`; }).join('')}</select><p class="help">A personality your numbers don’t support is labelled self-declared on the slide, with no statistics.</p></div>`;
  $('persona-dyn').innerHTML = h;
  $('say-w').hidden = !P;
  if (P) { const L = ARCH_BY[P.id].say[S.tone];
    if (document.activeElement !== $('p-say')) $('p-say').value = P.say;
    $('p-sayreset').hidden = !pp.say;
    $('say-help').innerHTML = pp.say ? 'Your own line. Tone changes won’t rewrite it.' : `Written in the ${e(TONES.find(t=>t.id===S.tone).name)} tone. Edit it to make it yours.${L.length > 1 ? ' <button type="button" class="link" data-act="pvary">Another line</button>' : ''}`; }
  $('sum-persona').textContent = S.show.persona === 'off' ? 'Slide off' : P ? `${P.name}${P.self ? ' (self-declared)' : ''}${st.showPersona ? '' : ' · off for monthly recaps'}` : st.personaOutdated ? 'Needs a look' : 'None fits yet';
}

/* story events */
function onStory(ev){
  const t = ev.target.closest('[data-act]'); if (!t || !D && !['tone'].includes(t.dataset.act)) return;
  if (ev.type === 'keydown' && !(ev.key === 'Enter' || ev.key === ' ')) return;
  if (ev.type === 'keydown') ev.preventDefault();
  if (ev.target.closest('summary') && ev.type === 'click') return;
  const S = storyOf(), act = t.dataset.act, v = t.dataset.v;
  if (act === 'tone') { S.tone = v; }
  else if (act === 'pick') { S.pick = v; if (state.editing !== v) state.editing = null; if (v === 'mine') setTimeout(() => $('f-twist').focus(), 50); }
  else if (act === 'vary') { const k = v + '|' + S.tone; S.vars[k] = (S.vars[k] || 0) + 1; const it = D.story.all.find(i=>i.id===v); if (it) S.vars[k] %= Math.max(1, variantsOf(it, S.tone).length); if (S.pick === 'auto') S.pick = v; }
  else if (act === 'edit') { const it = D.story.all.find(i=>i.id===v); if (!it) return; if (S.pick === 'auto') S.pick = v; const r = renderInsight(it, S, D);
    state.editing = v; $('ed-h').value = r.headline; $('ed-s').value = r.support || ''; $('ed-em').value = r.emphasis || ''; recompute(); $('ed-h').focus(); return; }
  else if (act === 'restore') { delete S.edits[v]; state.editing = null; }
  else if (act === 'resign') { const ins = D.story.ins; if (ins && S.edits[ins.id]) S.edits[ins.id].sig = ins.evidence.stmt; }
  else if (act === 'tomine') { const ed = S.edits[v]; if (state.mode === 'lib' && ed) { LIBRECAP.setMine({twist:ed.h, support:ed.s || '', emph:ed.em || '', cite:''}, true); } if (state.mode === 'mine' && ed) { mine.twist = ed.h; mine.twistSupport = ed.s || ''; mine.twistEmph = ed.em && ed.h.toLowerCase().includes(ed.em.toLowerCase()) ? ed.em : ''; mine.twistCite = ''; fillForm(); } S.pick = 'mine'; }
  else if (act === 'show') { S.show[t.dataset.k] = v; }
  else if (act === 'ppick') { S.persona.pick = v; S.persona.self = false; }
  else if (act === 'pself') { S.persona.pick = v; S.persona.self = true; }
  else if (act === 'pvary') { S.persona.v = (S.persona.v || 0) + 1; }
  else if (act === 'awsel') { if (ev.type !== 'change') return; const sel = (S.awards.sel || D.story.sel).slice(); const i = sel.indexOf(v);
    if (t.checked && i < 0) { if (sel.length >= 3) { t.checked = false; toast('Three awards is the most one slide can hold.'); return; } sel.push(v); } else if (!t.checked && i >= 0) sel.splice(i, 1);
    S.awards.sel = sel; }
  else if (act === 'awdel') { ev.preventDefault(); S.awards.mine = S.awards.mine.filter(m => m.uid !== v); if (S.awards.sel) S.awards.sel = S.awards.sel.filter(k => k !== 'r:' + v); }
  else return;
  storyChanged();
}
$('pg-story').addEventListener('click', ev => { const t = ev.target.closest('[data-act]'); if (t && t.dataset.act !== 'awsel' && t.dataset.act !== 'pany') onStory(ev); });
$('pg-story').addEventListener('keydown', ev => { const t = ev.target.closest('[role=radio][data-act]'); if (t) onStory(ev); });
$('pg-story').addEventListener('change', ev => {
  const t = ev.target;
  if (t.dataset.act === 'awsel') return onStory(ev);
  if (t.id === 'p-any' && t.value) { const S = storyOf(), ok = D.story.archeElig.some(x=>x.id===t.value); S.persona.pick = t.value; S.persona.self = !ok; storyChanged(); }
});
/* manual headline edits: stored per insight, with the evidence they were written against */
['ed-h','ed-s','ed-em'].forEach(id => $(id).addEventListener('input', () => {
  const S = storyOf(), it = D && D.story.all.find(i => i.id === state.editing); if (!it) return;
  S.edits[it.id] = {h:$('ed-h').value.slice(0,160), s:$('ed-s').value.slice(0,180), em:$('ed-em').value.slice(0,40), sig:it.ev.stmt};
  storyChanged(true);
}));
$('ed-done').addEventListener('click', () => { state.editing = null; recompute(); });
$('ed-restore').addEventListener('click', () => { const S = storyOf(); if (state.editing) delete S.edits[state.editing]; state.editing = null; storyChanged(); });
$('p-say').addEventListener('input', () => { storyOf().persona.say = $('p-say').value.slice(0,120); storyChanged(true); });
$('p-sayreset').addEventListener('click', () => { storyOf().persona.say = ''; storyChanged(); });
/* reader-assigned awards */
$('aw-preset').innerHTML = AWARD_PRESETS.map(a => `<option>${e(a)}</option>`).join('') + '<option value="__custom">A custom award…</option>';
$('aw-preset').addEventListener('change', () => { $('aw-custom-w').hidden = $('aw-preset').value !== '__custom'; });
$('aw-addbtn').addEventListener('click', () => {
  if (state.mode !== 'mine' && state.mode !== 'lib') return;
  const name = clean($('aw-preset').value === '__custom' ? $('aw-custom').value : $('aw-preset').value), winner = clean($('aw-winner').value), note = clean($('aw-note').value);
  $('aw-err').textContent = !name ? 'Give the award a name.' : !winner ? 'Add the winner: a book, an author or a moment.' : '';
  if (!name || !winner) return;
  const S = storyOf(), uid = 'r' + Date.now().toString(36);
  S.awards.mine.push({uid, name:name.slice(0,48), winner:winner.slice(0,80), note:note.slice(0,120)});
  const sel = (S.awards.sel || (D ? D.story.sel : [])).slice(); if (sel.length < 3) sel.push('r:' + uid); S.awards.sel = sel;
  $('aw-winner').value = $('aw-note').value = $('aw-custom').value = '';
  storyChanged(); toast(sel.includes('r:' + uid) ? 'Award added to your slide.' : 'Award added. Untick another to put it on the slide.');
});

/* start-up: restore a personal draft if there is one; otherwise offer the two ways in */
const saved = store.get(KEY), prefs = store.get(PREF) || {};
if (saved && saved.input) { mine = sanitize(saved.input); savedAt = saved.savedAt || null; }
const sk = SYSTEMS.findIndex(x => x.id === ((saved && saved.style) || prefs.style)); if (sk >= 0) state.s = sk;
$('covers').innerHTML = SYSTEMS.map((sys,k)=>`<figure><div class="frame">${art(k,0,DEMO_D)}</div><figcaption>${e(sys.name)}</figcaption></figure>`).join('');
const sn = $('start-note'); sn.innerHTML = `Have a backup file? <button class="link" id="start-restore">Restore it</button>`; $('start-restore').addEventListener('click', openRestore);
if (prefs.mode === 'lib' && store.get('bookmarked:librecap:v1')) state.bootLib = true;   /* the library recap module opens it once it has loaded */
else if (!isBlank(mine)) enter('mine');
else if (prefs.mode === 'demo') enter('demo');
else { $('start').hidden = false; mount($('covers')); }
document.fonts && document.fonts.ready.then(() => document.querySelectorAll('.art').forEach(fitArt));
