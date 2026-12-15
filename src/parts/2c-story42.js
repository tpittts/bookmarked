/* =====================================================================
   PHASE 4.2 STORY EXTENSIONS — book-level observations for recaps built from reading records.
   Everything here reads d.lib (set only by the library recap builder), so manual recaps and the
   demo see exactly the Phase 3 engine. Same rules as before: deterministic, rule-based, offline,
   every factual line carries its evidence, thresholds are editorial product rules.
   ===================================================================== */
const ARCH_BASE_N = ARCHETYPES.length;
const archTotal = d => d && d.lib ? ARCHETYPES.length : ARCH_BASE_N;
const perIn = d => ({month:`in ${d.period.name || d.period.label}`, quarter:`in ${d.period.short}`, year:`in ${d.period.year}`, custom:'in this stretch', all:'across your library'})[d.period.kind] || `in ${d.period.label}`;
const r2 = x => Math.round(x * 100) / 100;
const stars = x => rating(r2(x));
const listOr = a => a.length <= 1 ? (a[0] || '') : a.slice(0,-1).join(', ') + ' and ' + a[a.length-1];

/* existing insights whose wording assumes a complete total: in a library recap they wait for complete coverage */
(() => {
  const guard = (id, bad) => { const x = INSIGHT_BY[id]; if (!x) return; const t = x.test; x.test = d => d.lib && bad(d.lib, d) ? null : t(d); };
  guard('pages-total', L => !L.pages.complete);
  guard('pages-per-book', () => true);                 /* replaced by the library's own length insight below */
  guard('audio-hours', L => !L.audio.complete);
  guard('listen-vs-content', L => !L.audio.complete || !L.listen.complete);
  guard('listen-hours', L => !L.listen.complete);
  guard('volume', (L, d) => d.period.kind !== 'year');
  const rr = INSIGHT_BY['rereads'], ev0 = rr.ev;
  rr.ev = (d, f) => d.lib ? {...ev0(d, f), stmt:`${n(f.r)} of ${n(d.completed)} completed reading experiences were rereads, from your library`} : ev0(d, f);
})();

/* ---------- Between the Lines: headline copy per relationship and tone ---------- */
const BTL_COPY = {
  genre:{funny:['Most read doesn’t mean most loved.', 'You date thrillers. You marry historical fiction.'], savage:['You keep picking one genre and loving another.', 'Your shelf and your ratings disagree.'], reflective:['What you reached for, and what moved you most.'], editorial:['Volume and affection, measured separately.']},
  format:{funny:['Your favorite format isn’t your usual one.'], savage:['You read one way. You rate another.'], reflective:['The format you used most wasn’t the one you rated highest.'], editorial:['Most-used format, best-rated format: not the same.']},
  author:{funny:['Your most-read author isn’t your top-rated one.'], savage:['Loyalty and ratings went separate ways.'], reflective:['The author you returned to most wasn’t the one you rated highest.'], editorial:['Most-read author, highest-rated author: two different names.']},
  period:{funny:['Your busiest stretch wasn’t your best one.'], savage:['More books didn’t mean better books.'], reflective:['Your busiest reading wasn’t your best-rated reading.'], editorial:['Peak volume and peak ratings fell apart.']}
};
/* genre labels in copy: generic headline placeholders swapped for the reader's real genres */
function btlText(d){
  const B = d.lib && d.lib.btl; if (!B) return null;
  const L = BTL_COPY[B.kind][d.tone] || BTL_COPY[B.kind].funny;
  let h = L[0];
  if (B.kind === 'genre' && d.tone === 'funny' && L[1] && famOf(B.a.label) === 'suspense' && famOf(B.b.label) === 'historical') h = L[1];
  return {head:h, support:B.support};
}

/* ---------- new insights (all need d.lib) ---------- */
const NEW_INSIGHTS = [
 {id:'btl', cat:'between', name:'Between the Lines', base:96,
  rule:'Your most-read group and your highest-rated group differ: each needs at least 3 rated reading experiences, rating coverage of at least half your completed books, and an average gap of at least 0.5 stars.',
  test:d => { const B = d.lib && d.lib.btl; return B ? {B, sc:Math.min(6, B.gap * 4)} : null; },
  ev:(d,f) => ({stmt:f.B.support, label:`${stars(f.B.b.avg)} vs ${stars(f.B.a.avg)} stars`, caption:`Between the lines, ${d.period.short}`, part:f.B.a.count, whole:d.completed}),
  v:{
   funny:[f => ({h:`Most read: ${glow(f.B.a.label)}. Most loved: ${glow(f.B.b.label)}.`, em:'Most loved:', s:f.B.support}),
          f => ({h:'Most read doesn’t mean most loved.', em:'most loved', s:f.B.support})],
   savage:[f => ({h:`${cap(f.B.a.noun)} got your time. ${cap(f.B.b.noun)} got your stars.`, em:'your stars', s:f.B.support})],
   reflective:[f => ({h:`You reached for ${f.B.a.noun}, but ${f.B.b.noun} moved you most.`, em:'moved you most', s:f.B.support})],
   editorial:[f => ({h:`Read most: ${glow(f.B.a.label)}. Rated highest: ${glow(f.B.b.label)}.`, em:'Rated highest:', s:f.B.support})]
  }},

 {id:'era-shift', cat:'era', name:'Reading eras', base:88,
  rule:'At least two different dominant genres (or formats) across the period, each covering at least half of 3 or more classified books in its stretch.',
  test:d => { const E = d.lib && d.lib.eras; return E && E.mode === 'shift' ? {E, a:E.items[0], b:E.items[E.items.length-1], k:E.items.length, sc:E.items.length} : null; },
  ev:(d,f) => ({stmt:f.E.items.map(x => `${x.span}: ${x.key}, ${x.n} of ${x.of} classified books`).join(' · '), num:f.k, label:`${f.k} eras`, caption:`Eras, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`You started in your ${glow(f.a.key)} era and ended in your ${glow(f.b.key)} era.`, em:`${glow(f.b.key)} era`, s:`${f.a.span}: ${f.a.n} of ${f.a.of}. ${f.b.span}: ${f.b.n} of ${f.b.of}.`})],
   savage:[f => ({h:`${cap(glow(f.a.key))} had a moment. Then ${glow(f.b.key)} took over.`, em:'took over', s:`${f.a.span}: ${f.a.n} of ${f.a.of} classified books. ${f.b.span}: ${f.b.n} of ${f.b.of}.`})],
   reflective:[f => ({h:`Your reading moved from ${glow(f.a.key)} to ${glow(f.b.key)}.`, em:'moved', s:`${f.a.span}: ${f.a.n} of ${f.a.of}. ${f.b.span}: ${f.b.n} of ${f.b.of}.`})],
   editorial:[f => ({h:`${Wc(f.k)} reading eras, in order.`, em:'eras', s:f.E.items.map(x => `${x.span}: ${x.key}`).join(' → ') + '.'})]
  }},

 {id:'era-stable', cat:'era', name:'One steady era', base:66,
  rule:'The same genre led every stretch of the period that had at least 3 classified books, across at least three stretches.',
  test:d => { const E = d.lib && d.lib.eras; return E && E.mode === 'stable' ? {E, g:E.items[0].key, k:E.segs, sc:E.segs} : null; },
  ev:(d,f) => ({stmt:`${f.g} led all ${f.k} ${f.E.unitWord}s with enough classified books`, num:f.k, label:`${f.k} of ${f.k} ${f.E.unitWord}s`, caption:`Eras, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`No eras. Just ${glow(f.g)}, all the way through.`, em:'all the way through', s:`${cap(glow(f.g))} led every ${f.E.unitWord} with enough books to tell.`})],
   savage:[f => ({h:`You were offered a plot twist. You chose ${glow(f.g)} again.`, em:'again', s:`${cap(glow(f.g))} led all ${Wd(f.k)} ${f.E.unitWord}s.`})],
   reflective:[f => ({h:`Your taste held steady: ${glow(f.g)}, ${f.E.unitWord} after ${f.E.unitWord}.`, em:'held steady', s:`${cap(glow(f.g))} led all ${Wd(f.k)} ${f.E.unitWord}s with enough classified books.`})],
   editorial:[f => ({h:`One era, start to finish: ${glow(f.g)}.`, em:'One era', s:`The leading genre in all ${Wd(f.k)} ${f.E.unitWord}s.`})]
  }},

 {id:'series-run', cat:'series', name:'Series devotion', base:84,
  rule:'At least 3 completed reading experiences from one series in the period (2 in a monthly recap), using the series stored in your library.',
  test:d => { const S = d.lib && d.lib.topSeries, min = d.period.kind === 'month' ? 2 : 3; return S && S.count >= min ? {S:S.name, k:S.count, p:S.count/d.completed*100, sc:S.count} : null; },
  ev:(d,f) => ({stmt:`${f.S}: ${n(f.k)} of ${n(d.completed)} completed reading experiences`, part:f.k, whole:d.completed, label:`${n(f.k)} from ${f.S}`, caption:`Series, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`You moved into ${f.S} and stopped paying rent elsewhere.`, em:'stopped paying rent', play:true, s:`${n(f.k)} of your ${n(f.C)} books came from ${f.S}.`}),
          f => ({h:`${Wc(f.k)} trips to the same fictional world.`, em:'same fictional world', s:`${f.S}: ${n(f.k)} of ${n(f.C)} completed books.`})],
   savage:[f => ({h:`${f.S}: ${Wd(f.k)} installments. Other worlds were available.`, em:'Other worlds', s:`${pct(f.p)} of your completed reading.`})],
   reflective:[f => ({h:`You stayed a while in ${f.S}.`, em:'stayed a while', s:`${n(f.k)} of your ${n(f.C)} completed books belonged to the series.`})],
   editorial:[f => ({h:`${f.S}, ${Wd(f.k)} times over.`, em:`${Wd(f.k)} times over`, s:`${n(f.k)} of ${n(f.C)} completed books in the ${f.per}.`})]
  }},

 {id:'five-genre', cat:'rating2', name:'Where the five stars went', base:80,
  rule:'At least 3 five-star reads, all from one genre.',
  test:d => { const L = d.lib; if (!L || L.five < 3) return null; const G = L.fiveGenres; return G.length === 1 && G[0] ? {g:G[0], k:L.five, sc:L.five} : null; },
  ev:(d,f) => ({stmt:`All ${n(f.k)} five-star reads were ${f.g}`, part:f.k, whole:f.k, label:`${n(f.k)} of ${n(f.k)} five-star reads`, caption:`Five-star reads, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`Every five-star read was ${gNoun(f.g,2)}. Coincidence? No.`, em:'No.', s:`All ${n(f.k)} of your five-star ratings went to ${gNoun(f.g,2)}.`})],
   savage:[f => ({h:`Five stars: ${glow(f.g)} only. Everyone else, try again.`, em:'try again', s:`${n(f.k)} five-star reads, one genre.`})],
   reflective:[f => ({h:`Your highest ratings all lived in ${glow(f.g)}.`, em:glow(f.g), s:`All ${n(f.k)} five-star reads.`})],
   editorial:[f => ({h:`All ${Wd(f.k)} five-star reads: ${glow(f.g)}.`, em:glow(f.g), s:'One genre, every top rating.'})]
  }},

 {id:'compare-prev', cat:'compare', name:'Compared with last time', base:74,
  rule:'Your library has recorded completions before this period and in the matching previous period; the change is at least 3 books and at least 25%. Partial periods are compared date for date.',
  test:d => { const p = d.lib && d.lib.prev; if (!p || !p.ok) return null; const diff = p.cur - p.prev; return Math.abs(diff) >= 3 && Math.abs(diff) / p.prev >= .25 ? {p, diff, up:diff > 0, sc:Math.min(5, Math.abs(diff)/2)} : null; },
  ev:(d,f) => ({stmt:`${f.p.curLabel}: ${n(f.p.cur)} recorded completions; ${f.p.prevLabel}: ${n(f.p.prev)}${f.p.partial ? ` (both counted ${f.p.window})` : ''}`, part:Math.min(f.p.cur, f.p.prev), whole:Math.max(f.p.cur, f.p.prev), label:`${n(f.p.cur)} vs ${n(f.p.prev)}`, caption:`Compared, ${d.period.short}`}),
  v:{
   funny:[f => f.up ? {h:`${Wc(f.p.cur)} books, up from ${Wd(f.p.prev)}. Someone found more time.`, em:'more time', s:`${cap(f.p.curLabel)} vs ${f.p.prevLabel}${f.p.partial ? `, ${f.p.window}` : ''}.`} : {h:`${Wc(f.p.cur)} books, down from ${Wd(f.p.prev)}. Quality control, probably.`, em:'Quality control', play:true, s:`${cap(f.p.curLabel)} vs ${f.p.prevLabel}${f.p.partial ? `, ${f.p.window}` : ''}.`}],
   savage:[f => f.up ? {h:`You beat your own record by ${Wd(f.diff)}.`, em:'your own record', s:`${n(f.p.cur)} vs ${n(f.p.prev)} recorded completions${f.p.partial ? `, ${f.p.window}` : ''}.`} : {h:`${Wc(-f.diff)} fewer books than ${f.p.prevLabel}. Noted.`, em:'Noted.', s:`${n(f.p.cur)} vs ${n(f.p.prev)} recorded completions${f.p.partial ? `, ${f.p.window}` : ''}.`}],
   reflective:[f => ({h:f.up ? `You finished more than ${f.p.prevLabel}.` : `A quieter stretch than ${f.p.prevLabel}.`, em:f.up ? 'more' : 'quieter', s:`${n(f.p.cur)} recorded completions, against ${n(f.p.prev)}${f.p.partial ? `, ${f.p.window}` : ''}.`})],
   editorial:[f => ({h:`${n(f.p.cur)} books, against ${n(f.p.prev)} ${f.p.prevLabel}.`, em:`${n(f.p.cur)} books`, s:`A change of ${f.diff > 0 ? '+' : ''}${n(f.diff)}${f.p.partial ? `, counted ${f.p.window}` : ''}.`})]
  }},

 {id:'new-authors', cat:'author2', name:'New names', base:70,
  rule:'At least 4 distinct authors, recorded history before this period, and at least half the authors appearing in your recorded library for the first time.',
  test:d => { const x = d.lib && d.lib.newAuthors; return x && x.ok && x.of >= 4 && x.n / x.of >= .5 ? {k:x.n, of:x.of, p:x.n/x.of*100, sc:x.n/2} : null; },
  ev:(d,f) => ({stmt:`${n(f.k)} of ${n(f.of)} authors read ${perIn(d)} were new to your recorded library`, part:f.k, whole:f.of, label:`${n(f.k)} new authors`, caption:`Authors, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`${Wc(f.k)} authors you’d never logged before. Making friends.`, em:'Making friends.', s:`${n(f.k)} of ${n(f.of)} authors were new to your recorded library.`})],
   savage:[f => ({h:'Your old favorites were left on read.', em:'left on read', play:true, s:`${n(f.k)} of ${n(f.of)} authors were new to your recorded library.`})],
   reflective:[f => ({h:'Most of the voices you read were new to your shelves.', em:'new', s:`${n(f.k)} of ${n(f.of)} authors appear in your recorded library for the first time.`})],
   editorial:[f => ({h:`${Wc(f.k)} new names in ${Wd(f.of)}.`, em:'new names', s:'Authors appearing in your recorded library for the first time.'})]
  }},

 {id:'repeat-authors', cat:'author2', name:'Repeat authors', base:64,
  rule:'At least 3 different authors with 2 or more completed reading experiences each in the period.',
  test:d => { const R = d.lib && d.lib.repeatAuthors; return R && R.length >= 3 ? {R, k:R.length, sc:R.length} : null; },
  ev:(d,f) => ({stmt:f.R.slice(0,5).map(a => `${a.name} ×${a.count}`).join(' · '), num:f.k, label:`${f.k} repeat authors`, caption:`Authors, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`${Wc(f.k)} authors got a second date.`, em:'second date', s:`${listAnd(f.R.slice(0,3).map(a=>a.name))}${f.k > 3 ? ' and more' : ''}.`})],
   savage:[f => ({h:`You don’t do one-book stands.`, em:'one-book stands', s:`${f.k} authors with two or more books: ${listAnd(f.R.slice(0,3).map(a=>a.name))}${f.k > 3 ? ', …' : ''}.`})],
   reflective:[f => ({h:`You went back to ${Wd(f.k)} authors more than once.`, em:'more than once', s:`${listAnd(f.R.slice(0,3).map(a=>`${a.name} (${a.count})`))}.`})],
   editorial:[f => ({h:`${Wc(f.k)} authors, read twice or more.`, em:'twice or more', s:f.R.slice(0,4).map(a=>`${a.name} ${a.count}`).join(' · ') + '.'})]
  }},

 {id:'activity-peak', cat:'activity', name:'Busiest stretch', base:62,
  rule:'One recorded period clearly led: at least 3 completions and more than any other.',
  test:d => { const T = d.lib && d.lib.tl; if (!T || T.peak.length !== 1) return null; const b = T.peak[0]; return b.count >= 3 && T.placed >= 5 ? {b, T, p:b.count/T.placed*100, sc:b.count/2} : null; },
  ev:(d,f) => ({stmt:`${f.b.label}: ${n(f.b.count)} of ${n(f.T.placed)} completions with a known ${f.T.unitWord}`, part:f.b.count, whole:f.T.placed, label:`${n(f.b.count)} in ${f.b.label}`, caption:`Activity, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`${f.b.label} was your reading season.`, em:f.b.label, s:`${n(f.b.count)} books finished, more than any other ${f.T.unitWord}.`})],
   savage:[f => ({h:`${f.b.label}: ${Wd(f.b.count)} books. Did you sleep?`, em:'Did you sleep?', play:true, s:`Your busiest ${f.T.unitWord} by recorded completions.`})],
   reflective:[f => ({h:`${f.b.label} was when the pages turned fastest.`, em:f.b.label, s:`${n(f.b.count)} recorded completions, your busiest ${f.T.unitWord}.`})],
   editorial:[f => ({h:`Busiest ${f.T.unitWord}: ${f.b.label}, with ${Wd(f.b.count)} books.`, em:f.b.label, s:`${pct(f.p)} of completions with a known ${f.T.unitWord}.`})]
  }},

 {id:'activity-steady', cat:'activity', name:'Steady reading', base:58,
  rule:'An annual recap with recorded completions in at least 6 consecutive months.',
  test:d => { const T = d.lib && d.lib.tl; return T && T.unit === 'month' && d.period.kind === 'year' && T.streak >= 6 ? {k:T.streak, T, sc:T.streak/3} : null; },
  ev:(d,f) => ({stmt:`Recorded completions in ${n(f.k)} consecutive months`, num:f.k, label:`${f.k} months in a row`, caption:`Activity, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`${Wc(f.k)} months in a row with a finished book.`, em:'in a row', s:'Consistency, but make it fiction.'})],
   savage:[f => ({h:`${Wc(f.k)} straight months. No days off from the plot.`, em:'No days off', play:true, s:`Recorded completions in ${n(f.k)} consecutive months.`})],
   reflective:[f => ({h:'Your reading kept a steady rhythm.', em:'steady rhythm', s:`At least one finished book in ${n(f.k)} consecutive months.`})],
   editorial:[f => ({h:`${Wc(f.k)} consecutive months of finished books.`, em:'consecutive', s:'Measured by recorded completion dates.'})]
  }},

 {id:'extremes-range', cat:'length', name:'Long and short', base:63,
  rule:'At least 3 completed books with known edition page counts, and the longest is at least two and a half times the shortest.',
  test:d => { const X = d.lib && d.lib.ext; if (!X || !X.long || !X.short || X.known < 3) return null; const k = X.long.len / X.short.len; return k >= 2.5 ? {X, k:Math.round(k*10)/10, sc:Math.min(4, k)} : null; },
  ev:(d,f) => ({stmt:`Longest: ${f.X.long.t}, ${n(f.X.long.len)} pages. Shortest: ${f.X.short.t}, ${n(f.X.short.len)} pages${f.X.known < f.X.of ? `. Among ${f.X.known} of ${f.X.of} books with known page counts` : ''}`, label:`${n(f.X.long.len)} / ${n(f.X.short.len)} pages`, caption:`Edition lengths, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`Your longest read could hold ${Wd(Math.floor(f.k))} of your shortest.`, em:`${Wd(Math.floor(f.k))} of your shortest`, s:`${f.X.long.t}: ${n(f.X.long.len)} pages. ${f.X.short.t}: ${n(f.X.short.len)}.`})],
   savage:[f => ({h:`${n(f.X.long.len)} pages one day, ${n(f.X.short.len)} the next. Pick a lane.`, em:'Pick a lane.', s:`${f.X.long.t} and ${f.X.short.t}.`})],
   reflective:[f => ({h:'You made room for doorstoppers and quick reads alike.', em:'alike', s:`From ${n(f.X.short.len)} pages (${f.X.short.t}) to ${n(f.X.long.len)} (${f.X.long.t}).`})],
   editorial:[f => ({h:`From ${n(f.X.short.len)} pages to ${n(f.X.long.len)}.`, em:`${n(f.X.long.len)}`, s:`${f.X.short.t} to ${f.X.long.t}.`})]
  }},

 {id:'long-books', cat:'length', name:'Long books', base:60,
  rule:'At least 4 completed books with known edition page counts, covering at least 60% of print and digital reads, averaging 420 pages or more.',
  test:d => { const a = d.lib && d.lib.avgLen; return a && a.n >= 4 && a.n / Math.max(1, a.of) >= .6 && a.avg >= 420 ? {a, sc:(a.avg-420)/40} : null; },
  ev:(d,f) => ({stmt:`Average known edition length ${n(f.a.avg)} pages, across ${f.a.n} of ${f.a.of} books`, num:f.a.avg, label:`${n(f.a.avg)} pages a book`}),
  v:{
   funny:[f => ({h:'You like a book that could stop a door.', em:'stop a door', s:`About ${n(f.a.avg)} pages a book, across ${f.a.n} with known lengths.`})],
   savage:[f => ({h:`${n(f.a.avg)} pages on average. Novellas need not apply.`, em:'need not apply', s:`Across ${f.a.n} books with known lengths.`})],
   reflective:[f => ({h:'You gave your time to long books.', em:'long books', s:`An average of ${n(f.a.avg)} pages, across ${f.a.n} books with known lengths.`})],
   editorial:[f => ({h:`An average of ${n(f.a.avg)} pages a book.`, em:n(f.a.avg), s:`Across ${f.a.n} of ${f.a.of} books with known edition lengths.`})]
  }},

 {id:'dnf-pattern', cat:'dnf', name:'Closed early', base:52,
  rule:'At least 2 books marked did-not-finish with abandonment dates in the period. Reasons are never guessed.',
  test:d => { const x = d.lib && d.lib.dnf; return x && x.n >= 2 ? {k:x.n, sc:x.n/2} : null; },
  ev:(d,f) => ({stmt:`${n(f.k)} books marked did-not-finish ${perIn(d)}, alongside ${n(d.completed)} completed`, part:f.k, whole:f.k + d.completed, label:`${n(f.k)} set aside`, caption:`Finished and not, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`${Wc(f.k)} books didn’t make the final cut. Life’s short.`, em:'Life’s short.', s:`${n(f.k)} did-not-finish, ${n(f.C)} finished.`})],
   savage:[f => ({h:`${Wc(f.k)} books got shown the door.`, em:'the door', s:`${n(f.k)} did-not-finish, ${n(f.C)} finished. No regrets on record.`})],
   reflective:[f => ({h:'You let some books go, and kept reading.', em:'let some books go', s:`${n(f.k)} set aside, ${n(f.C)} finished.`})],
   editorial:[f => ({h:`${Wc(f.k)} set aside, ${Wd(f.C)} finished.`, em:'set aside', s:'Abandoned books are counted separately.'})]
  }}
];
NEW_INSIGHTS.forEach(x => { INSIGHTS.push(x); INSIGHT_BY[x.id] = x; });

/* ---------- new reading archetypes (library recaps only) ---------- */
const NEW_ARCH = [
 {id:'series-devotee', name:'The Series Devotee', pri:.92, line:'One fictional series took a big share of your reading.',
  rule:'A library recap with at least 3 books from one stored series making up 30% or more of completed reading experiences. A completed series is never inferred.',
  m:d => { const S = d.lib && d.lib.topSeries; if (!S || S.count < 3) return null; const p = S.count / d.completed * 100; return {label:'Top series share', v:p, t:30, fmt:pct(p), tfmt:'30%', stat:`${S.name}: ${n(S.count)} of ${n(d.completed)} books (${fmtP(p)})`}; },
  say:{funny:['Your bookmark has a permanent address.'], savage:['Other series exist. You’ve heard rumors.'], reflective:['You liked to stay a while in one world.'], editorial:['Devoted to a single series.']}},
 {id:'literary-loyalist', name:'The Literary Loyalist', pri:.82, line:'Most of your reading came from authors you read more than once.',
  rule:'A library recap with at least 6 completed books, and half or more of them by authors you read at least twice in the period.',
  m:d => { const L = d.lib; if (!L || d.completed < 6) return null; const p = L.repeatShare * 100; return {label:'Books by repeat authors', v:p, t:50, fmt:pct(p), tfmt:'50%', stat:`${n(L.repeatBooks)} of ${n(d.completed)} books by authors read twice or more`}; },
  say:{funny:['Once an author earns your trust, they keep it.'], savage:['New authors have to audition. Most don’t.'], reflective:['You kept returning to writers you already trusted.'], editorial:['Loyal to its authors.']}},
 {id:'world-traveler', name:'The Fictional World Traveler', pri:.8, line:'Your reading crossed several different fictional series.',
  rule:'A library recap with completed books from at least 4 different stored series.',
  m:d => { const L = d.lib; if (!L) return null; const k = L.series.length; return k ? {label:'Series visited', v:k, t:4, fmt:String(k), tfmt:'4', stat:`${k} different series: ${L.series.slice(0,3).map(s=>s.name).join(', ')}${k > 3 ? '…' : ''}`} : null; },
  say:{funny:['Your passport has stamps from worlds that don’t exist.'], savage:['Commitment? You prefer a series sampler.'], reflective:['You moved between many invented worlds.'], editorial:['Well traveled, in fiction.']}},
 {id:'genre-chameleon', name:'The Genre Chameleon', pri:.86, line:'Your leading genre changed as the period went on.',
  rule:'A library recap with at least two distinct reading eras, each backed by at least 3 classified books.',
  m:d => { const E = d.lib && d.lib.eras; if (!E || E.mode !== 'shift' || E.kind !== 'genre') return null; const k = new Set(E.items.map(x=>x.key)).size; return {label:'Distinct genre eras', v:k, t:2, fmt:String(k), tfmt:'2', stat:E.items.map(x=>`${x.span}: ${x.key}`).join(' → ')}; },
  say:{funny:['You change genres like seasons.'], savage:['Loyal to a genre? For a quarter, maybe.'], reflective:['Your reading changed color as the months went by.'], editorial:['A reader in transition.']}},
 {id:'long-book-enthusiast', name:'The Long-Book Enthusiast', pri:.8, line:'Your books ran long.',
  rule:'A library recap with at least 4 books with known edition lengths, covering 60% of print and digital reads, averaging 420 pages or more.',
  m:d => { const a = d.lib && d.lib.avgLen; if (!a || a.n < 4 || a.n / Math.max(1, a.of) < .6) return null; return {label:'Average known length', v:a.avg, t:420, fmt:`${n(a.avg)} pp`, tfmt:'420 pp', stat:`${n(a.avg)} pages on average, ${a.n} of ${a.of} books with known lengths`}; },
  say:{funny:['You see a 600-page book and think: finally.'], savage:['Short books? Never heard of them.'], reflective:['You gave your attention to long books.'], editorial:['Long-form, by preference.']}}
];
NEW_ARCH.forEach(a => { ARCHETYPES.push(a); ARCH_BY[a.id] = a; });

/* ---------- new objective awards (library recaps only). Subjective awards stay the reader’s own. ---------- */
const NEW_AWARDS = [
 {id:'top-rated', title:'Highest Rated', rule:'The completed book with your highest personal rating. When several tie, you choose the winner from the tied books in Highlights.',
  test:d => { const T = d.lib && d.lib.topRated; if (!T || !T.books.length || T.rt < 4) return null; const fav = d.lib.favPick && T.books.find(b => b.id === d.lib.favPick);
    if (T.books.length === 1) return {winner:T.books[0].t, note:`${stars(T.rt)} stars. Your top rating ${perIn(d)}.`, score:72};
    if (fav) return {winner:fav.t, note:`Your pick from ${n(T.books.length)} books tied at ${stars(T.rt)} stars.`, score:72};
    return {winner:`${n(T.books.length)}-way tie`, note:`${n(T.books.length)} books at ${stars(T.rt)} stars. Choose your winner in Highlights.`, score:40}; }},
 {id:'longest-book', title:'Longest Book', rule:'The completed book with the highest known edition page count.',
  test:d => { const X = d.lib && d.lib.ext; return X && X.long && X.known >= 2 ? {winner:X.long.t, note:`${n(X.long.len)} pages${X.known < X.of ? `, the longest of ${X.known} books with known lengths` : ''}.`, num:X.long.len, score:66} : null; }},
 {id:'shortest-book', title:'Shortest Book', rule:'The completed book with the lowest known edition page count.',
  test:d => { const X = d.lib && d.lib.ext; return X && X.short && X.known >= 3 ? {winner:X.short.t, note:`${n(X.short.len)} pages${X.known < X.of ? `, the shortest of ${X.known} books with known lengths` : ''}.`, num:X.short.len, score:50} : null; }},
 {id:'longest-audio', title:'Longest Audiobook', rule:'The completed audiobook with the longest known running time.',
  test:d => { const X = d.lib && d.lib.ext; return X && X.aLong ? {winner:X.aLong.t, note:`${fmtMinLong(X.aLong.alen)} of running time${X.aKnown < X.aOf ? `, the longest of ${X.aKnown} with known durations` : ''}.`, num:X.aLong.alen, score:60} : null; }},
 {id:'most-read-series', title:'Most-Read Series', rule:'At least 2 completed books from one stored series.',
  test:d => { const S = d.lib && d.lib.topSeries; return S && S.count >= 2 ? {winner:S.name, note:`${n(S.count)} ${books(S.count)} ${perIn(d)}.`, part:S.count, whole:d.completed, score:64} : null; }},
 {id:'active-month', title:'Most Active Reading Month', rule:'The month with the most recorded completions, in a quarterly or annual recap. Ties are shown as ties.',
  test:d => { const T = d.lib && d.lib.tl; if (!T || T.unit !== 'month' || !T.peak.length || T.peak[0].count < 2 || T.peak.length > 3) return null;
    return {winner:listAnd(T.peak.map(b => b.full || b.label)), note:T.peak.length > 1 ? `Tied at ${n(T.peak[0].count)} finished books each.` : `${n(T.peak[0].count)} finished books, more than any other month.`, num:T.peak[0].count, score:56}; }}
];
const fmtMinLong = m => m < 60 ? `${m} minutes` : `${r1(m/60)} hours`;
NEW_AWARDS.forEach(a => AWARDS_AUTO.push(a));
