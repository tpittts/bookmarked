
/* =====================================================================
   STORYTELLING ENGINE (Phase 3) — deterministic, rule-based, offline.
   Layers, in order:
     derived statistics (d)            → from derive(), unchanged
     pattern detection + eligibility   → INSIGHTS[i].test / ARCHETYPES[i].m + ok / AWARDS_AUTO[i].test
     prioritisation                    → score, then one insight per category
     commentary variants × tone        → INSIGHTS[i].v[tone], ARCHETYPES[i].say[tone]
     reader choices + manual overrides → story state S (tone, pick, vars, edits, persona, awards)
     slide content                     → tell(d, S) puts d.insight, d.story on the record
   Every design system reads the same d.insight / d.story; each draws it its own way.
   Thresholds are editorial product rules, not population statistics.
   ===================================================================== */
const TONES = [
  {id:'funny', name:'Funny', hint:'Clever, playful, conversational'},
  {id:'savage', name:'Savage', hint:'Affectionately sarcastic'},
  {id:'reflective', name:'Reflective', hint:'Thoughtful and understated'},
  {id:'editorial', name:'Editorial', hint:'Polished, publication-style'}
];
const TONE_IDS = TONES.map(t=>t.id);
const KICKER = {funny:'A slightly concerning realization.', savage:'We need to talk.', reflective:'Something worth noticing.', editorial:'An observation.'};

/* tone-aware supporting notes on the original slides; Funny is the approved Phase 1.1 copy */
const NOTES = {
  countOver:{funny:'Apparently, “just one more chapter” was a lifestyle.', savage:'The goal didn’t stand a chance.', reflective:'Goal met, and then some.', editorial:'Goal met, and then some.'},
  countMet:{funny:'Apparently, “just one more chapter” was a lifestyle.', savage:'Exactly on target. Show-off.', reflective:'The goal you set, met.', editorial:'Goal met, precisely.'},
  pages:{funny:'Some stories were turned. Others were listened to.', savage:'Pages and headphones both pulled their weight.', reflective:'Some stories were turned. Others were listened to.', editorial:'Some stories were turned. Others were listened to.'},
  type:{funny:'When you find your type, you commit.', savage:'Commitment issues? Not with genres.', reflective:'You know what you reach for.', editorial:'A clear favorite, by the numbers.'}
};

/* ---------- small helpers ---------- */
const fmtP = p => p === null ? '' : (Math.round(p*10)/10 % 1 === 0 ? Math.round(p) : (Math.round(p*10)/10).toFixed(1)) + '%';
const Wd = v => words(v), Wc = v => cap(words(v));
const poss = s => /s$/i.test(s) ? s + '’' : s + '’s';
const glow = s => /[A-Z]/.test(s.slice(1)) ? s : s.toLowerCase();
const FRACS = [[1/2,'half'],[1/3,'a third'],[2/3,'two-thirds'],[1/4,'a quarter'],[3/4,'three-quarters'],[1/5,'a fifth'],[2/5,'two-fifths'],[3/5,'three-fifths'],[4/5,'four-fifths'],[9/10,'nine-tenths']];
const fracWord = p => { const x = FRACS.find(([f]) => Math.abs(f*100 - p) <= 1); return x ? x[1] : null; };
/* a genre label → a natural plural noun phrase ("Thriller" → "thrillers", "Fantasy" → "fantasy books") */
function gNoun(label, k){
  const l = glow(label), one = k === 1;
  const M = [[/^thrillers?$/i,'thriller','thrillers'],[/^myster(y|ies)$/i,'mystery','mysteries'],[/^romances?$/i,'romance novel','romance novels'],[/^memoirs?$/i,'memoir','memoirs'],[/^biograph(y|ies)$/i,'biography','biographies'],[/^novels?$/i,'novel','novels'],[/^classics?$/i,'classic','classics'],[/^graphic novels?$/i,'graphic novel','graphic novels'],[/^essays?$/i,'essay collection','essay collections'],[/^westerns?$/i,'western','westerns'],[/^cozy myster(y|ies)$/i,'cozy mystery','cozy mysteries']];
  const m = M.find(([r]) => r.test(label));
  return m ? (one ? m[1] : m[2]) : `${l} ${one ? 'book' : 'books'}`;
}
/* genre families, used only for genre-flavoured archetypes and clearly-labelled creative variants */
const FAMILY = {
  nonfiction:/non-?fiction|biograph|memoir|\bhistory\b|true crime|self-help|self help|essay|philosoph|politic|business|psycholog|science(?! fiction)|popular science|journalism|travel/i,
  suspense:/thriller|myster|crime|suspense|detective|noir|whodunit/i,
  romance:/romance|romantic|rom-?com|love stor/i,
  speculative:/fantasy|science fiction|sci-?fi|\bsf\b|dystopi|speculative|space opera/i,
  horror:/horror|gothic/i,
  historical:/historical/i,
  literary:/literary|classic/i
};
const famOf = label => Object.keys(FAMILY).find(k => FAMILY[k].test(label)) || null;
const famShare = (d, fam) => { if (!d.genres.length) return null; const G = d.genres.filter(g => famOf(g.label) === fam); return G.length ? {count:G.reduce((a,g)=>a+g.count,0), labels:G.map(g=>g.label)} : null; };
const listAnd = a => a.length <= 1 ? (a[0] || '') : a.slice(0,-1).join(', ') + ' and ' + a[a.length-1];

/* the basis for five-star statements: rated books when the reader gave that number, otherwise completed books */
const starBase = d => { const R = d.extra.rated; return R !== null && R > 0 ? {n:R, rated:true, word:pl(R,'rated book','rated books')} : {n:d.completed, rated:false, word:books(d.completed)}; };
/* average pages per book is only calculable when every book's format is known and none are mixed or audio-only */
const pagesPerBook = d => { if (!(d.pages > 0) || !d.formatsComplete || (d.f.mixed && d.f.mixed.count > 0)) return null; const k = d.onPage; return k >= 3 ? {k, avg:Math.round(d.pages / k)} : null; };

/* =====================================================================
   INSIGHTS — each: id (stable), cat (one per category in suggestions), name, rule (shown to the reader),
   test(d) → facts | null, ev(d,f) → evidence, v[tone] → wording variants (null when a variant doesn't fit the facts).
   A variant: h headline · s supporting statement · em word to emphasise · echo (Remix background) · k kicker · play (creative liberty)
   ===================================================================== */
const INSIGHTS = [
 {id:'genre-loyalty', cat:'genre', name:'Genre loyalty', base:90,
  rule:'At least 5 completed books, a known count for the top genre, and that one genre makes up 60% or more of all completed books.',
  test:d => { const t = d.top; if (!t || t.count === null || !t.certain || t.tie.length || d.completed < 5) return null; return t.pct >= 60 ? {g:t.label, k:t.count, p:t.pct, sc:(t.pct-60)/4} : null; },
  ev:(d,f) => ({stmt:`${f.g}: ${n(f.k)} of ${n(d.completed)} completed books (${fmtP(f.p)})`, part:f.k, whole:d.completed, label:`${n(f.k)} ${gNoun(f.g,f.k)}`, caption:`Reading material, ${d.period.short}`}),
  v:{
   funny:[
    f => ({h:'Your comfort zone has exactly one genre in it.', em:'one genre', s:`${cap(gNoun(f.g,f.k))} made up ${pct(f.p)} of your reading: ${n(f.k)} of ${n(f.C)} books.`}),
    f => ({h:`${cap(glow(f.g))} wasn’t a phase. It was ${pct(f.p)} of your ${f.per}.`, em:pct(f.p), echo:glow(f.g), s:`${n(f.k)} of ${n(f.C)} completed books.`}),
    f => famOf(f.g) === 'suspense' ? {h:'Your comfort genre requires a crime scene.', em:'crime scene', echo:'relax', play:true, s:`${n(f.k)} ${gNoun(f.g,f.k)} out of ${n(f.C)} books. Not every one had a body in it, probably.`}
      : famOf(f.g) === 'romance' ? {h:'Your comfort genre requires a meet-cute.', em:'meet-cute', play:true, s:`${n(f.k)} ${gNoun(f.g,f.k)} out of ${n(f.C)} books.`}
      : famOf(f.g) === 'speculative' ? {h:'Your comfort reads come with a map in the front.', em:'map', play:true, s:`${n(f.k)} ${gNoun(f.g,f.k)} out of ${n(f.C)} books.`}
      : famOf(f.g) === 'horror' ? {h:'Your idea of unwinding has a body count.', em:'body count', play:true, s:`${n(f.k)} ${gNoun(f.g,f.k)} out of ${n(f.C)} books.`}
      : famOf(f.g) === 'nonfiction' ? {h:'Your idea of a page-turner has footnotes.', em:'footnotes', play:true, s:`${n(f.k)} ${gNoun(f.g,f.k)} out of ${n(f.C)} books.`}
      : null ],
   savage:[
    f => ({h:`${Wc(f.k)} ${gNoun(f.g,f.k)}. ${Wc(f.C-f.k)} of anything else.`, em:'anything else', s:`${cap(gNoun(f.g,f.k))} took ${pct(f.p)} of your completed books.`}),
    f => ({h:`Every genre auditioned. ${cap(glow(f.g))} got ${pct(f.p)} of the parts.`, em:pct(f.p), echo:'auditioned', s:`${n(f.k)} of ${n(f.C)} completed books.`}),
    f => ({h:`Range was not on this ${f.per}’s reading list.`, em:'Range', s:`${n(f.k)} of your ${n(f.C)} books were ${gNoun(f.g,2)}.`})],
   reflective:[
    f => ({h:`You kept coming back to ${gNoun(f.g,2)}.`, em:gNoun(f.g,2), s:`${cap(gNoun(f.g,f.k))} made up ${n(f.k)} of your ${n(f.C)} completed books, or ${pct(f.p)}.`}),
    f => ({h:'Most of your reading lived in one genre.', em:'one genre', s:`${n(f.k)} of ${n(f.C)} books were ${gNoun(f.g,2)} (${pct(f.p)}).`})],
   editorial:[
    f => ({h:`${cap(glow(f.g))} accounted for ${fracWord(f.p) || pct(f.p)} of the ${f.per}’s reading.`, em:fracWord(f.p) || pct(f.p), s:`${n(f.k)} of ${n(f.C)} completed books, a clear majority.`}),
    f => ({h:`A ${f.per} defined by ${glow(f.g)}.`, em:glow(f.g), s:`${Wc(f.k)} of ${Wd(f.C)} completed books, or ${pct(f.p)}.`})]
  }},

 {id:'genre-favorite', cat:'genre', name:'Favorite genre', base:72,
  rule:'At least 8 completed books; one genre clearly leads with 4 or more books and 30–59% of all completed books.',
  test:d => { const t = d.top; if (!t || t.count === null || !t.certain || t.tie.length || d.completed < 8 || t.count < 4) return null; if (t.pct < 30 || t.pct >= 60) return null;
    const second = d.genres.find(g => g.rank > 1); return {g:t.label, k:t.count, p:t.pct, second:second ? second.count : 0, sc:(t.pct-30)/6}; },
  ev:(d,f) => ({stmt:`${f.g}: ${n(f.k)} of ${n(d.completed)} completed books (${fmtP(f.p)}), more than any other genre`, part:f.k, whole:d.completed, label:`${n(f.k)} ${gNoun(f.g,f.k)}`, caption:`Reading material, ${d.period.short}`}),
  v:{
   funny:[
    f => ({h:`${cap(glow(f.g))} got the window seat.`, em:'window seat', s:`${cap(gNoun(f.g,f.k))} led your reading: ${n(f.k)} of ${n(f.C)} books, or ${pct(f.p)}.`}),
    f => famOf(f.g) === 'suspense' ? {h:'You read about fictional murder to relax.', em:'murder', echo:'relax', play:true, s:`${n(f.k)} ${gNoun(f.g,f.k)}. Apparently, suspense is your comfort genre.`} : null,
    f => ({h:`${cap(gNoun(f.g,f.k))}: ${n(f.k)}. Everything else: ${n(f.C-f.k)}. Nobody’s counting.`, em:'counting', s:`${cap(glow(f.g))} was your most-read genre, at ${pct(f.p)} of completed books.`})],
   savage:[
    f => f.second * 1.5 <= f.k ? {h:`${cap(glow(f.g))} won. It wasn’t close.`, em:'It wasn’t close.', s:`${n(f.k)} ${gNoun(f.g,f.k)}; no other genre reached ${n(f.second + 1)}.`} : null,
    f => ({h:`${Wc(f.k)} ${gNoun(f.g,f.k)}. The other genres can take a number.`, em:'take a number', s:`${pct(f.p)} of your completed books, more than any other genre.`})],
   reflective:[
    f => ({h:`${cap(glow(f.g))} was the thread running through your ${f.per}.`, em:glow(f.g), s:`${n(f.k)} of ${n(f.C)} books, more than any other genre.`}),
    f => ({h:`You leaned toward ${glow(f.g)}, without closing the door on the rest.`, em:glow(f.g), s:`${n(f.k)} of ${n(f.C)} books were ${gNoun(f.g,2)} (${pct(f.p)}).`})],
   editorial:[
    f => ({h:`${cap(glow(f.g))} led the ${f.per}, at ${pct(f.p)} of all reading.`, em:pct(f.p), s:`${Wc(f.k)} of ${Wd(f.C)} completed books.`}),
    f => ({h:`The leading genre: ${glow(f.g)}.`, em:glow(f.g), s:`${n(f.k)} of ${n(f.C)} completed books (${pct(f.p)}).`})]
  }},

 {id:'genre-diversity', cat:'genre', name:'Genre range', base:86,
  rule:'A complete genre breakdown, at least 10 completed books, at least 5 genres, and no genre above 40% of completed books.',
  test:d => { if (!d.genresComplete || d.completed < 10 || d.genres.length < 5) return null; const mx = Math.max(...d.genres.map(g=>g.pct)); return mx <= 40 ? {G:d.genres.length, mx, sc:(40-mx)/5 + d.genres.length - 5} : null; },
  ev:(d,f) => ({stmt:`${f.G} genres across ${n(d.completed)} completed books; the largest is ${fmtP(f.mx)}`, num:f.G, label:`${f.G} genres`, caption:`Genres, ${d.period.short}`}),
  v:{
   funny:[
    f => ({h:'Your reading has commitment issues, in the best way.', em:'commitment issues', s:`${f.G} genres, and none took more than ${pct(f.mx)} of your ${n(f.C)} books.`}),
    f => ({h:'You treated the genre shelf like a tasting menu.', em:'tasting menu', s:`${n(f.C)} books across ${f.G} genres.`})],
   savage:[
    f => ({h:`${Wc(f.G)} genres. Zero loyalty.`, em:'Zero loyalty.', s:`No genre got more than ${pct(f.mx)} of your ${n(f.C)} books.`}),
    f => ({h:'Picking a favorite genre was apparently optional.', em:'optional', s:`${f.G} genres, none above ${pct(f.mx)}.`})],
   reflective:[
    f => ({h:'You let your reading wander.', em:'wander', s:`${n(f.C)} books across ${f.G} genres, with none above ${pct(f.mx)}.`}),
    f => ({h:`Your reading made room for ${Wd(f.G)} different genres.`, em:`${Wd(f.G)} different genres`, s:`The largest share was ${pct(f.mx)} of ${n(f.C)} books.`})],
   editorial:[
    f => ({h:`A ${f.per} of range: ${Wd(f.G)} genres, no runaway favorite.`, em:'range', s:`The largest genre accounted for ${pct(f.mx)} of ${n(f.C)} books.`}),
    f => ({h:'Breadth over depth.', em:'Breadth', s:`${f.G} genres; none above ${pct(f.mx)} of the ${f.per}’s ${n(f.C)} books.`})]
  }},

 {id:'author-loyalty', cat:'author', name:'Author loyalty', base:92,
  rule:'At least 5 completed books, at least 3 by your most-read author, and that author accounts for 40% or more of completed books.',
  test:d => { const a = d.topAuthor; if (!a || !a.count || d.completed < 5 || a.count < 3) return null; return a.pct >= 40 ? {A:a.name, k:a.count, p:a.pct, sc:(a.pct-40)/4} : null; },
  ev:(d,f) => ({stmt:`${f.A}: ${n(f.k)} of ${n(d.completed)} completed books (${fmtP(f.p)})`, part:f.k, whole:d.completed, label:`${n(f.k)} by ${f.A}`, caption:`Bylines, ${d.period.short}`}),
  v:{
   funny:[
    f => ({h:`${f.A} owes you a loyalty card.`, em:'loyalty card', s:`${n(f.k)} of your ${n(f.C)} books were by ${f.A}. That’s ${pct(f.p)}.`}),
    f => ({h:`${f.A} has a reserved seat on your shelf.`, em:'reserved seat', s:`${n(f.k)} of ${n(f.C)} completed books (${pct(f.p)}).`})],
   savage:[
    f => ({h:`${Wc(f.C)} books. ${Wc(f.k)} by the same person.`, em:'the same person', s:`${f.A} wrote ${pct(f.p)} of your reading.`}),
    f => ({h:'Other authors exist. You checked, briefly.', em:'briefly', s:`${n(f.k)} of ${n(f.C)} books were by ${f.A} (${pct(f.p)}).`})],
   reflective:[
    f => ({h:`You returned to ${poss(f.A)} work more than any other.`, em:f.A, s:`${n(f.k)} of your ${n(f.C)} completed books, or ${pct(f.p)}.`}),
    f => ({h:`${Wc(f.k)} books, one author: ${f.A}.`, em:f.A, s:`${pct(f.p)} of everything you finished.`})],
   editorial:[
    f => ({h:`${poss(f.A)} work accounted for ${fracWord(f.p) || pct(f.p)} of your reading.`, em:fracWord(f.p) || pct(f.p), s:`${n(f.k)} of ${n(f.C)} completed books (${fmtP(f.p)}).`}),
    f => ({h:`The author of the ${f.per}: ${f.A}.`, em:f.A, s:`${n(f.k)} of ${n(f.C)} completed books.`})]
  }},

 {id:'author-regular', cat:'author', name:'Most-read author', base:70,
  rule:'At least 8 completed books and at least 3 by your most-read author, below the 40% loyalty threshold.',
  test:d => { const a = d.topAuthor; if (!a || !a.count || d.completed < 8 || a.count < 3 || a.pct >= 40) return null; return {A:a.name, k:a.count, p:a.pct, sc:a.count/3}; },
  ev:(d,f) => ({stmt:`${f.A}: ${n(f.k)} of ${n(d.completed)} completed books (${fmtP(f.p)})`, part:f.k, whole:d.completed, label:`${n(f.k)} by ${f.A}`, caption:`Bylines, ${d.period.short}`}),
  v:{
   funny:[
    f => ({h:`${f.A} was basically on retainer.`, em:'on retainer', s:`${n(f.k)} of your ${n(f.C)} books were by ${f.A} (${pct(f.p)}).`}),
    f => ({h:`You and ${f.A} had a standing arrangement.`, em:'standing arrangement', s:`${Wc(f.k)} books this ${f.per}.`})],
   savage:[
    f => ({h:`${f.A}: ${Wd(f.k)} books. Someone’s a regular.`, em:'regular', s:`${pct(f.p)} of your ${n(f.C)} completed books.`})],
   reflective:[
    f => ({h:`${f.A} was the author you returned to most.`, em:f.A, s:`${n(f.k)} of your ${n(f.C)} books.`})],
   editorial:[
    f => ({h:`${f.A}, ${Wd(f.k)} times over.`, em:`${Wd(f.k)} times over`, s:`The ${f.per}’s most-read author: ${n(f.k)} of ${n(f.C)} books.`})]
  }},

 {id:'format-audio', cat:'format', name:'Audio-first', base:85,
  rule:'At least 5 completed books, and audiobooks make up 70% or more of them.',
  test:d => { const x = d.f.audio; if (!x || d.completed < 5 || x.pct < 70) return null; return {k:x.count, p:x.pct, other:d.completed - x.count, h:d.audio ? d.audio.num : null, sc:(x.pct-70)/3}; },
  ev:(d,f) => ({stmt:`Audiobooks: ${n(f.k)} of ${n(d.completed)} completed books (${fmtP(f.p)})`, part:f.k, whole:d.completed, label:`${n(f.k)} audiobooks`, caption:`Formats, ${d.period.short}`}),
  v:{
   funny:[
    f => ({h:'Your ears did most of the reading.', em:'ears', s:`${n(f.k)} of your ${n(f.C)} books were audiobooks (${pct(f.p)}).`}),
    f => ({h:'Your headphones deserve a co-reader credit.', em:'co-reader credit', s:`${pct(f.p)} of your completed books were audiobooks.`})],
   savage:[
    f => ({h:'Reading? You mostly listened.', em:'listened', s:`${n(f.k)} of ${n(f.C)} completed books were audiobooks.`}),
    f => f.other > 0 ? {h:`${Wc(f.k)} audiobooks. Paper was rarely consulted.`, em:'rarely consulted', s:`${n(f.other)} of ${n(f.C)} books came in another format.`} : {h:`${Wc(f.k)} audiobooks. Paper was not consulted.`, em:'not consulted', s:`Every one of your ${n(f.C)} books was an audiobook.`}],
   reflective:[
    f => ({h:'Most of your stories reached you by ear.', em:'by ear', s:`${n(f.k)} of ${n(f.C)} books were audiobooks.`}),
    f => ({h:`You listened your way through the ${f.per}.`, em:'listened', s:`${pct(f.p)} of your completed books were audiobooks.`})],
   editorial:[
    f => ({h:`An audio-first ${f.per}.`, em:'audio-first', s:`Audiobooks made up ${n(f.k)} of ${n(f.C)} completed books (${pct(f.p)}).`}),
    f => ({h:`${Wc(f.k)} of ${Wd(f.C)} books, by ear.`, em:'by ear', s:`Audiobooks: ${pct(f.p)} of the ${f.per}’s reading.`})]
  }},

 {id:'format-physical', cat:'format', name:'Print-first', base:80,
  rule:'At least 5 completed books, and physical books make up 70% or more of them.',
  test:d => { const x = d.f.physical; if (!x || d.completed < 5 || x.pct < 70) return null; return {k:x.count, p:x.pct, other:d.completed - x.count, sc:(x.pct-70)/3}; },
  ev:(d,f) => ({stmt:`Physical books: ${n(f.k)} of ${n(d.completed)} completed books (${fmtP(f.p)})`, part:f.k, whole:d.completed, label:`${n(f.k)} physical books`, caption:`Formats, ${d.period.short}`}),
  v:{
   funny:[
    f => ({h:'You and paper are still very much together.', em:'paper', s:`${n(f.k)} of your ${n(f.C)} books were physical copies (${pct(f.p)}).`}),
    f => f.other > 0 ? {h:'Screens tried. Paper won.', em:'Paper won.', s:`${n(f.k)} physical books, ${n(f.other)} in other formats.`} : null],
   savage:[
    f => ({h:`${Wc(f.k)} physical books. Your shelves would like a word.`, em:'a word', s:`${pct(f.p)} of your completed books were in print.`})],
   reflective:[
    f => ({h:'You kept your reading in print.', em:'in print', s:`${n(f.k)} of ${n(f.C)} books were physical copies.`}),
    f => ({h:'Most of your stories had pages you could turn.', em:'pages', s:`${pct(f.p)} of your completed books were physical books.`})],
   editorial:[
    f => ({h:`A print-first ${f.per}.`, em:'print-first', s:`Physical books: ${n(f.k)} of ${n(f.C)} (${pct(f.p)}).`}),
    f => ({h:`Paper, ${Wd(f.k)} times out of ${Wd(f.C)}.`, em:'Paper', s:`${pct(f.p)} of the ${f.per}’s reading was in print.`})]
  }},

 {id:'format-ebook', cat:'format', name:'Screen-first', base:80,
  rule:'At least 5 completed books, and ebooks make up 70% or more of them.',
  test:d => { const x = d.f.ebook; if (!x || d.completed < 5 || x.pct < 70) return null; return {k:x.count, p:x.pct, sc:(x.pct-70)/3}; },
  ev:(d,f) => ({stmt:`Ebooks: ${n(f.k)} of ${n(d.completed)} completed books (${fmtP(f.p)})`, part:f.k, whole:d.completed, label:`${n(f.k)} ebooks`, caption:`Formats, ${d.period.short}`}),
  v:{
   funny:[
    f => ({h:'Your e-reader worked overtime.', em:'overtime', s:`${n(f.k)} of your ${n(f.C)} books were ebooks (${pct(f.p)}).`})],
   savage:[
    f => ({h:`${Wc(f.k)} ebooks. Paper was a rumor.`, em:'a rumor', s:`${pct(f.p)} of your completed books were on a screen.`})],
   reflective:[
    f => ({h:'Most of your reading happened on a screen.', em:'screen', s:`${n(f.k)} of ${n(f.C)} books were ebooks.`})],
   editorial:[
    f => ({h:`A digital-first ${f.per}.`, em:'digital-first', s:`Ebooks: ${n(f.k)} of ${n(f.C)} completed books (${pct(f.p)}).`})]
  }},

 {id:'format-mix', cat:'format', name:'Format range', base:60,
  rule:'At least 6 completed books, and three or more formats each account for at least 15% of them.',
  test:d => { if (d.completed < 6) return null; const F = d.formats.filter(f=>f.pct >= 15); if (F.length < 3) return null; return {F:F.map(f=>({many:f.many, one:f.one, k:f.count, p:f.pct, id:f.id})), sc:Math.min(...F.map(f=>f.pct))/10}; },
  ev:(d,f) => ({stmt:f.F.map(x=>`${cap(x.many)}: ${n(x.k)} (${fmtP(x.p)})`).join(' · '), num:f.F.length, label:`${f.F.length} formats`, caption:`Formats, ${d.period.short}`}),
  v:{
   funny:[
    f => f.F.length === 3 && ['physical','ebook','audio'].every(id=>f.F.some(x=>x.id===id)) ? {h:'Paper, screen, headphones: you used all three.', em:'all three', s:f.F.map(x=>`${n(x.k)} ${pl(x.k,x.one,x.many)}`).join(', ') + '.'} : null,
    f => ({h:'Format loyalty was not on the agenda.', em:'not on the agenda', s:f.F.map(x=>`${pct(x.p)} ${x.many}`).join(', ') + '.'})],
   savage:[
    f => ({h:`You couldn’t pick a format, so you picked ${Wd(f.F.length)}.`, em:Wd(f.F.length), s:f.F.map(x=>`${n(x.k)} ${pl(x.k,x.one,x.many)}`).join(', ') + '.'})],
   reflective:[
    f => ({h:'Your reading moved easily between formats.', em:'between formats', s:f.F.map(x=>`${n(x.k)} ${pl(x.k,x.one,x.many)}`).join(', ') + '.'})],
   editorial:[
    f => ({h:`A ${f.per} in ${Wd(f.F.length)} formats.`, em:`${Wd(f.F.length)} formats`, s:f.F.map(x=>`${cap(x.many)} ${pct(x.p)}`).join(' · ') + '.'})]
  }},

 {id:'goal-exceeded', cat:'goal', name:'Goal exceeded', base:80,
  rule:'A reading goal was set, and completed books are above it.',
  test:d => d.goal && d.completed > d.goal ? {goal:d.goal, over:d.overGoal, gp:d.goalPct, sc:Math.min(10, (d.goalPct-100)/5)} : null,
  ev:(d,f) => ({stmt:`${n(d.completed)} books against a goal of ${n(f.goal)}: ${n(f.gp)}% of goal, ${n(f.over)} beyond it`, part:d.completed, whole:f.goal, over:true, label:`${n(d.completed)} of ${n(f.goal)}`, caption:`Goal progress, ${d.period.short}`}),
  v:{
   funny:[
    f => ({h:'Your reading goal was more of a suggestion.', em:'suggestion', s:`${n(f.C)} books against a goal of ${n(f.goal)}: ${n(f.gp)}% of the goal.`}),
    f => ({h:`The goal said ${n(f.goal)}. You heard “minimum.”`, em:'“minimum.”', s:`${n(f.over)} ${books(f.over)} past the line.`}),
    f => f.gp >= 150 ? {h:'You didn’t meet your goal. You lapped it.', em:'lapped it.', s:`${n(f.C)} books against a goal of ${n(f.goal)}: ${n(f.gp)}%.`} : null],
   savage:[
    f => ({h:`The goal was ${n(f.goal)}. It never stood a chance.`, em:'never stood a chance.', s:`You finished ${n(f.C)}, ${n(f.over)} more than planned.`}),
    f => ({h:'Next time, maybe aim higher.', em:'aim higher', s:`${n(f.gp)}% of a ${n(f.goal)}-book goal.`})],
   reflective:[
    f => ({h:'You went past the goal you set for yourself.', em:'past', s:`${n(f.C)} books against a goal of ${n(f.goal)}: ${n(f.gp)}% of what you planned.`}),
    f => ({h:`The goal was ${Wd(f.goal)}. You kept reading anyway.`, em:'kept reading', s:`${n(f.over)} ${books(f.over)} beyond the goal.`})],
   editorial:[
    f => ({h:`Goal: ${n(f.goal)}. Final count: ${n(f.C)}.`, em:'Final count:', s:`${n(f.gp)}% of the reading goal.`}),
    f => ({h:`${n(f.gp)}% of the reading goal, with ${Wd(f.over)} to spare.`, em:`${n(f.gp)}%`, s:`${n(f.C)} books completed against a goal of ${n(f.goal)}.`})]
  }},

 {id:'goal-met', cat:'goal', name:'Goal complete', base:78,
  rule:'A reading goal was set, and completed books equal it exactly.',
  test:d => d.goal && d.completed === d.goal ? {goal:d.goal, sc:2} : null,
  ev:(d,f) => ({stmt:`${n(d.completed)} of ${n(f.goal)} books: 100% of goal`, part:d.completed, whole:f.goal, label:`${n(d.completed)} of ${n(f.goal)}`, caption:`Goal progress, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`Goal: ${n(f.goal)}. Books: ${n(f.goal)}. Precision reading.`, em:'Precision', s:'Not one book more, not one book less.'})],
   savage:[f => ({h:`Exactly ${n(f.goal)}. You read to the letter of the contract.`, em:'letter of the contract', s:`${n(f.goal)} of ${n(f.goal)}. Not one more.`})],
   reflective:[f => ({h:'You reached the goal you set for yourself.', em:'reached', s:`${n(f.goal)} of ${n(f.goal)} books.`})],
   editorial:[f => ({h:`Goal complete: ${n(f.goal)} of ${n(f.goal)}.`, em:'complete', s:'Exactly on target.'})]
  }},

 {id:'goal-progress', cat:'goal', name:'Goal progress', base:45,
  rule:'A reading goal was set, at least 1 book was completed, and the goal is not yet reached.',
  test:d => d.goal && d.completed >= 1 && d.completed < d.goal ? {goal:d.goal, gp:d.goalPct, rem:d.remaining, sc:d.goalPct/25} : null,
  ev:(d,f) => ({stmt:`${n(d.completed)} of ${n(f.goal)} books: ${n(f.gp)}% of goal`, part:d.completed, whole:f.goal, label:`${n(d.completed)} of ${n(f.goal)}`, caption:`Goal progress, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`${n(f.gp)}% of the way there. The goal will keep.`, em:'will keep', s:`${n(f.C)} of ${n(f.goal)} books.`}),
          f => ({h:'Some goals are more of a direction.', em:'direction', s:`${n(f.C)} of ${n(f.goal)} books, ${n(f.gp)}% of the goal.`})],
   savage:[f => ({h:`${Wc(f.C)} ${books(f.C)} in. The goal can wait.`, em:'can wait', s:`${n(f.gp)}% of a ${n(f.goal)}-book goal.`})],
   reflective:[f => ({h:`${Wc(f.C)} ${books(f.C)} toward a goal of ${Wd(f.goal)}.`, em:'toward', s:`${n(f.gp)}% of your goal.`}),
               f => ({h:`Every one of these ${Wd(f.C)} ${books(f.C)} counted.`, em:'counted', s:`${n(f.C)} of ${n(f.goal)} books toward your goal.`})],
   editorial:[f => ({h:`${n(f.gp)}% of the reading goal.`, em:`${n(f.gp)}%`, s:`${n(f.C)} of ${n(f.goal)} books completed.`})]
  }},

 {id:'stars-selective', cat:'rating', name:'Selective five stars', base:88,
  rule:'At least 10 completed books (and at least 10 rated books, if you gave that number), with five-star reads at 10% or less of them.',
  test:d => { const five = d.rating.fiveStar; if (five === null || d.completed < 10) return null; const b = starBase(d); if (b.rated && b.n < 10) return null; const p = five / b.n * 100; return p <= 10 ? {five, b, p, avg:d.rating.average, sc:(10-p)/2} : null; },
  ev:(d,f) => ({stmt:`${n(f.five)} five-star ${pl(f.five,'read','reads')} out of ${n(f.b.n)} ${f.b.word} (${fmtP(f.p)})${f.b.rated ? '' : '. Rating coverage not entered, so this is a share of completed books'}`, part:f.five, whole:f.b.n, label:`${n(f.five)} five-star ${pl(f.five,'read','reads')}`, caption:`Ratings, ${d.period.short}`}),
  v:{
   funny:[
    f => ({h:'Five stars? You’re not handing those out.', em:'not handing those out', s:`${n(f.five)} of ${n(f.b.n)} ${f.b.word} got five stars (${pct(f.p)}).`}),
    f => ({h:'Your five-star rating is basically a lifetime achievement award.', em:'lifetime achievement award', s:`Only ${n(f.five)} of ${n(f.b.n)} ${f.b.word} earned one.`})],
   savage:[
    f => f.b.rated ? {h:`${Wc(f.b.n)} books auditioned. ${f.five === 0 ? 'None' : Wc(f.five)} got the part.`, em:'got the part.', echo:'auditioned', s:`${n(f.five)} five-star ${pl(f.five,'rating','ratings')} out of ${n(f.b.n)} rated books.`} : null,
    f => ({h:`Tough room. ${f.five === 0 ? 'No' : Wc(f.five)} five-star ${pl(f.five,'read','reads')}.`, em:'Tough room.', s:`Out of ${n(f.b.n)} ${f.b.word}.${f.avg !== null ? ` Average rating: ${rating(f.avg)}.` : ''}`})],
   reflective:[
    f => ({h:'You saved five stars for very few books.', em:'very few', s:`${n(f.five)} of ${n(f.b.n)} ${f.b.word} (${pct(f.p)}).`}),
    f => ({h:`Five stars meant something this ${f.per}.`, em:'meant something', s:`${n(f.five)} five-star ${pl(f.five,'read','reads')} out of ${n(f.b.n)} ${f.b.word}.`})],
   editorial:[
    f => ({h:`A discerning ${f.per}: ${pct(f.p)} five-star ratings.`, em:'discerning', s:`${n(f.five)} of ${n(f.b.n)} ${f.b.word}.${f.avg !== null ? ` Average rating ${rating(f.avg)}.` : ''}`}),
    f => ({h:`${Wc(f.five)} five-star ${pl(f.five,'read','reads')} in ${Wd(f.b.n)} ${f.b.word}.`, em:'five-star', s:`${fmtP(f.p)} of the ${f.per}’s ${f.b.rated ? 'ratings' : 'books'}.`})]
  }},

 {id:'stars-generous', cat:'rating', name:'Generous five stars', base:75,
  rule:'At least 5 books in the rating base, and five-star reads at 40% or more of them.',
  test:d => { const five = d.rating.fiveStar; if (five === null) return null; const b = starBase(d); if (b.n < 5) return null; const p = five / b.n * 100; return p >= 40 ? {five, b, p, sc:(p-40)/6} : null; },
  ev:(d,f) => ({stmt:`${n(f.five)} five-star ${pl(f.five,'read','reads')} out of ${n(f.b.n)} ${f.b.word} (${fmtP(f.p)})`, part:f.five, whole:f.b.n, label:`${n(f.five)} five-star reads`, caption:`Ratings, ${d.period.short}`}),
  v:{
   funny:[f => ({h:'Your five-star shelf is getting crowded.', em:'crowded', s:`${n(f.five)} of ${n(f.b.n)} ${f.b.word} got five stars (${pct(f.p)}).`})],
   savage:[f => ({h:`${pct(f.p)} five-star ratings. Standards: flexible.`, em:'flexible', s:`${n(f.five)} of ${n(f.b.n)} ${f.b.word}.`})],
   reflective:[f => ({h:'A lot of books earned your highest rating.', em:'highest rating', s:`${n(f.five)} of ${n(f.b.n)} ${f.b.word} (${pct(f.p)}).`})],
   editorial:[f => ({h:`${cap(fracWord(f.p) || pct(f.p))} of the ${f.per}’s books earned five stars.`, em:'five stars', s:`${n(f.five)} of ${n(f.b.n)} ${f.b.word}.`})]
  }},

 {id:'rating-high', cat:'rating', name:'High average rating', base:60,
  rule:'An average rating of 4.2 or higher, with at least 5 books in the rating base.',
  test:d => { const a = d.rating.average; return a !== null && a >= 4.2 && starBase(d).n >= 5 ? {avg:a, sc:(a-4.2)*5} : null; },
  ev:(d,f) => ({stmt:`Average rating: ${rating(f.avg)} out of 5`, num:f.avg, label:`${rating(f.avg)} / 5`, caption:`Ratings, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`A ${rating(f.avg)} average. Your books should be flattered.`, em:'flattered', s:`Average rating: ${rating(f.avg)} out of 5.`})],
   savage:[f => ({h:`${rating(f.avg)} out of 5. Either you chose well or you’re a soft touch.`, em:'soft touch', s:`Average rating across the ${f.per}.`})],
   reflective:[f => ({h:'By your own measure, you chose well.', em:'chose well', s:`An average rating of ${rating(f.avg)} out of 5.`})],
   editorial:[f => ({h:`An average rating of ${rating(f.avg)} out of 5.`, em:rating(f.avg), s:`Across ${n(f.C)} completed books.`})]
  }},

 {id:'rating-low', cat:'rating', name:'Tough average rating', base:55,
  rule:'An average rating of 3.2 or lower, with at least 5 books in the rating base.',
  test:d => { const a = d.rating.average; return a !== null && a <= 3.2 && starBase(d).n >= 5 ? {avg:a, sc:(3.2-a)*5} : null; },
  ev:(d,f) => ({stmt:`Average rating: ${rating(f.avg)} out of 5`, num:f.avg, label:`${rating(f.avg)} / 5`, caption:`Ratings, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`A ${rating(f.avg)} average. Authors, brace yourselves.`, em:'brace yourselves', s:`Average rating: ${rating(f.avg)} out of 5.`})],
   savage:[f => ({h:`${rating(f.avg)} out of 5. The books had to earn it.`, em:'earn it', s:`Average rating across ${n(f.C)} books.`})],
   reflective:[f => ({h:'Your ratings were careful and measured.', em:'measured', s:`An average of ${rating(f.avg)} out of 5.`})],
   editorial:[f => ({h:`A critical ${f.per}: an average of ${rating(f.avg)}.`, em:'critical', s:'Out of 5.'})]
  }},

 {id:'volume', cat:'volume', name:'Reading volume', base:40,
  rule:'An annual recap with at least 12 completed books. The monthly average is a straight division by 12.',
  test:d => d.period.kind === 'year' && d.completed >= 12 ? {pm:Math.round(d.completed/12*10)/10, sc:d.completed/24} : null,
  ev:(d,f) => ({stmt:`${n(d.completed)} completed books ÷ 12 months = ${n(f.pm)} a month on average`, num:d.completed, label:`${n(d.completed)} books`}),
  v:{
   funny:[f => ({h:`You averaged ${n(f.pm)} ${f.pm===1?'book':'books'} a month.`, em:n(f.pm), s:`${n(f.C)} completed books across the year.`})],
   savage:[f => ({h:`${Wc(f.C)} books. Some people call that a hobby.`, em:'hobby', s:`About ${n(f.pm)} a month, on average.`})],
   reflective:[f => ({h:`${Wc(f.C)} books, one at a time.`, em:'one at a time', s:`An average of ${n(f.pm)} a month.`})],
   editorial:[f => ({h:`${n(f.C)} books: ${n(f.pm)} a month, on average.`, em:`${n(f.C)} books`, s:'Completed books divided across twelve months.'})]
  }},

 {id:'pages-total', cat:'pages', name:'Page count', base:50,
  rule:'At least 1,000 pages read.',
  test:d => d.pages >= 1000 ? {pg:d.pages, ppb:pagesPerBook(d), sc:Math.min(4, d.pages/5000)} : null,
  ev:(d,f) => ({stmt:`${n(f.pg)} pages read${f.ppb ? `, across ${n(f.ppb.k)} print and ebooks` : ''}`, num:f.pg, label:`${n(f.pg)} pages`}),
  v:{
   funny:[f => ({h:`${n(f.pg)} pages. Your bookmark has been busy.`, em:'bookmark', s:f.ppb ? `About ${n(f.ppb.avg)} pages per print or ebook.` : 'In print and on screen.'})],
   savage:[f => ({h:`${n(f.pg)} pages. Casual.`, em:'Casual.', s:f.ppb ? `Roughly ${n(f.ppb.avg)} per print or ebook.` : 'Physical and digital pages combined.'})],
   reflective:[f => ({h:`Page by page, it added up to ${n(f.pg)}.`, em:n(f.pg), s:'Physical and digital pages combined.'})],
   editorial:[f => ({h:`${n(f.pg)} pages across the ${f.per}.`, em:n(f.pg), s:f.ppb ? `An average of ${n(f.ppb.avg)} pages per print or ebook.` : 'In print and on screen.'})]
  }},

 {id:'pages-per-book', cat:'pages', name:'Book length', base:58,
  rule:'Every book’s format is known, none are mixed-format, at least 3 were print or ebook, and the average is 400+ or 220 or fewer pages per print or ebook.',
  test:d => { const x = pagesPerBook(d); if (!x || (x.avg < 400 && x.avg > 220)) return null; return {...x, pg:d.pages, long:x.avg >= 400, sc:x.avg >= 400 ? (x.avg-400)/50 : (220-x.avg)/30}; },
  ev:(d,f) => ({stmt:`${n(f.pg)} pages ÷ ${n(f.k)} print and ebooks = about ${n(f.avg)} pages each`, num:f.avg, label:`${n(f.avg)} pages a book`}),
  v:{
   funny:[f => f.long ? {h:'You like a book with some heft.', em:'heft', s:`About ${n(f.avg)} pages per print or ebook.`} : {h:'Short, sharp and finished.', em:'finished', s:`About ${n(f.avg)} pages per print or ebook.`}],
   savage:[f => f.long ? {h:`${n(f.avg)} pages a book. You don’t do novellas.`, em:'novellas', s:`${n(f.pg)} pages across ${n(f.k)} print and ebooks.`} : {h:`${n(f.avg)} pages a book. Efficient.`, em:'Efficient.', s:`${n(f.pg)} pages across ${n(f.k)} print and ebooks.`}],
   reflective:[f => ({h:f.long ? 'You gave your time to long books.' : 'You favored shorter books.', em:f.long ? 'long books' : 'shorter books', s:`About ${n(f.avg)} pages per print or ebook.`})],
   editorial:[f => ({h:`An average of ${n(f.avg)} pages a book.`, em:n(f.avg), s:`${n(f.pg)} pages across ${n(f.k)} print and ebooks.`})]
  }},

 {id:'audio-hours', cat:'audio', name:'Audiobook content', base:62,
  rule:'At least 20 hours of audiobook content (the books’ running time, not listening time).',
  test:d => d.audio && d.audio.hours >= 20 ? {hr:d.audio.num, days:Math.round(d.audio.hours/24*10)/10, ls:d.listen, sc:Math.min(4, d.audio.hours/50)} : null,
  ev:(d,f) => ({stmt:`${f.hr} hours of audiobook content (total running time)${f.ls ? `; actual listening time ${f.ls.num} ${f.ls.unit}` : ''}`, num:d.audio.hours, label:`${f.hr} hours`}),
  v:{
   funny:[f => ({h:`${f.hr} hours of audiobooks. That’s ${n(f.days)} days of narration, end to end.`, em:`${n(f.days)} days`, s:f.ls ? `Actual listening time: ${f.ls.num} ${f.ls.unit}.` : 'Total running time of the audiobooks you finished.'})],
   savage:[f => ({h:`${f.hr} hours of narration. The narrators should send a card.`, em:'send a card', s:f.ls ? `You spent ${f.ls.num} ${f.ls.unit} actually listening.` : 'Total running time of the audiobooks you finished.'})],
   reflective:[f => ({h:`${f.hr} hours of stories, told aloud.`, em:'told aloud', s:f.ls ? `Actual listening time: ${f.ls.num} ${f.ls.unit}.` : 'The total running time of the audiobooks you finished.'})],
   editorial:[f => ({h:`${f.hr} hours of audiobook content.`, em:`${f.hr} hours`, s:`${n(f.days)} days of running time, end to end.${f.ls ? ` Listening time: ${f.ls.num} ${f.ls.unit}.` : ''}`})]
  }},

 {id:'listen-vs-content', cat:'listening', name:'Listening vs. running time', base:64,
  rule:'Both audiobook content duration and actual listening time were entered, and listening time is shorter.',
  test:d => d.audio && d.listen && d.listen.min > 0 && d.listen.min < d.audio.min ? {a:d.audio, l:d.listen, saved:Math.round((d.audio.min - d.listen.min)/6)/10, sc:3} : null,
  ev:(d,f) => ({stmt:`Audiobook content ${f.a.num} ${f.a.unit}; actual listening ${f.l.num} ${f.l.unit}; difference ${n(f.saved)} hours`, num:f.l.hours, label:`${f.l.num} of ${f.a.num} hours`}),
  v:{
   funny:[f => ({h:`You fit ${f.a.num} hours of audiobooks into ${f.l.num} hours.`, em:`${f.l.num} hours`, s:`Listening time came in ${n(f.saved)} hours under the books’ total running time.`}),
          f => ({h:'Somewhere, a narrator is speaking very quickly.', em:'very quickly', play:true, s:`${f.a.num} hours of audiobooks, ${f.l.num} hours of actual listening.`})],
   savage:[f => ({h:`${f.a.num} hours of audiobooks. ${f.l.num} hours of your time. Efficient.`, em:'Efficient.', s:`${n(f.saved)} hours under the total running time.`})],
   reflective:[f => ({h:`${f.l.num} hours of listening carried you through ${f.a.num} hours of stories.`, em:`${f.l.num} hours`, s:'Running time and listening time, measured separately.'})],
   editorial:[f => ({h:`${f.l.num} hours of listening, ${f.a.num} hours of content.`, em:`${f.l.num} hours`, s:`A difference of ${n(f.saved)} hours between running time and time spent listening.`})]
  }},

 {id:'listen-hours', cat:'listening', name:'Listening time', base:52,
  rule:'At least 10 hours of actual listening time, with no audiobook content duration entered.',
  test:d => d.listen && !d.audio && d.listen.hours >= 10 ? {l:d.listen, sc:Math.min(3, d.listen.hours/40)} : null,
  ev:(d,f) => ({stmt:`Actual listening time: ${f.l.num} ${f.l.unit}`, num:f.l.hours, label:`${f.l.num} hours`}),
  v:{
   funny:[f => ({h:`${f.l.num} hours of listening. Your ears clocked overtime.`, em:'overtime', s:'Time actually spent listening to audiobooks.'})],
   savage:[f => ({h:`${f.l.num} hours of being read to. No notes.`, em:'No notes.', s:'Actual listening time.'})],
   reflective:[f => ({h:`${f.l.num} hours spent listening.`, em:`${f.l.num} hours`, s:'Time actually spent with audiobooks.'})],
   editorial:[f => ({h:`${f.l.num} hours of actual listening time.`, em:`${f.l.num} hours`, s:`Across the ${f.per}.`})]
  }},

 {id:'rereads', cat:'personal', name:'Rereads', base:64,
  rule:'You entered at least 1 reread.',
  test:d => d.extra.rereads >= 1 ? {r:d.extra.rereads, sc:Math.min(3, d.extra.rereads)} : null,
  ev:(d,f) => ({stmt:`${n(f.r)} of ${n(d.completed)} completed books were rereads (your number)`, part:f.r, whole:d.completed, label:`${n(f.r)} ${pl(f.r,'reread','rereads')}`, caption:`Rereads, ${d.period.short}`}),
  v:{
   funny:[f => ({h:`${Wc(f.r)} ${pl(f.r,'reread','rereads')}. You knew how ${pl(f.r,'it','they')} ended and went back anyway.`, em:'went back anyway', s:`${n(f.r)} of your ${n(f.C)} books were rereads.`})],
   savage:[f => ({h:`${Wc(f.r)} ${pl(f.r,'reread','rereads')}. New books were available, for the record.`, em:'for the record', s:`${n(f.r)} of ${n(f.C)} completed books.`})],
   reflective:[f => ({h:`Some books were worth a second visit.`, em:'second visit', s:`${n(f.r)} of your ${n(f.C)} books were rereads.`})],
   editorial:[f => ({h:`${Wc(f.r)} ${pl(f.r,'reread','rereads')} among ${Wd(f.C)} books.`, em:pl(f.r,'reread','rereads'), s:'Returning titles, by choice.'})]
  }},

 {id:'fav-vs-most', cat:'personal', name:'Favorite vs. most-read', base:66,
  rule:'You named a favorite author who is different from your most-read author.',
  test:d => { const F = d.extra.favAuthor, a = d.topAuthor; return F && a && F.toLowerCase() !== a.name.toLowerCase() ? {F, A:a.name, ak:a.count, sc:2} : null; },
  ev:(d,f) => ({stmt:`Favorite author (your answer): ${f.F}. Most-read author: ${f.A}${f.ak ? `, ${n(f.ak)} ${books(f.ak)}` : ''}`, label:f.A}),
  v:{
   funny:[f => ({h:`Your favorite author is ${f.F}. Your most-read author is ${f.A}. Interesting.`, em:'Interesting.', s:'Two different names. Make of that what you will.'})],
   savage:[f => ({h:`You call ${f.F} your favorite. ${f.A} got the hours.`, em:'got the hours', s:f.ak ? `${f.A}: ${n(f.ak)} ${books(f.ak)} this ${f.per}.` : `${f.A} was your most-read author.`})],
   reflective:[f => ({h:'Your favorite author and your most-read author were not the same person.', em:'not the same person', s:`Favorite: ${f.F}. Most-read: ${f.A}.`})],
   editorial:[f => ({h:`Favorite: ${f.F}. Most-read: ${f.A}.`, em:'Most-read:', s:'Affection and volume, measured separately.'})]
  }},

 {id:'longest', cat:'personal', name:'Longest book', base:56,
  rule:'You entered your longest book and its page count.',
  test:d => d.extra.longTitle && d.extra.longPages ? {T:d.extra.longTitle, lp:d.extra.longPages, sc:Math.min(3, d.extra.longPages/300)} : null,
  ev:(d,f) => ({stmt:`Longest book (your entry): ${f.T}, ${n(f.lp)} pages`, num:f.lp, label:`${n(f.lp)} pages`}),
  v:{
   funny:[f => ({h:`${n(f.lp)} pages of ${f.T}. You saw it through.`, em:'saw it through', s:`Your longest book of the ${f.per}.`})],
   savage:[f => ({h:`${f.T}: ${n(f.lp)} pages, finished.`, em:'finished', s:`The longest book of your ${f.per}.`})],
   reflective:[f => ({h:`The longest book you finished: ${f.T}.`, em:'longest', s:`${n(f.lp)} pages.`})],
   editorial:[f => ({h:`The longest read of the ${f.per}: ${f.T}.`, em:'longest read', s:`${n(f.lp)} pages.`})]
  }},

 {id:'tally', cat:'volume', name:'The count', base:10, fallback:true,
  rule:'Always available once you add your completed books. A plain statement of the facts, not a pattern.',
  test:d => d.completed >= 1 ? {pg:d.pages > 0 ? d.pages : null, sc:0} : null,
  ev:(d,f) => ({stmt:`${n(d.completed)} completed ${books(d.completed)}${f.pg ? `, ${n(f.pg)} pages` : ''}`, num:d.completed, label:`${n(d.completed)} ${books(d.completed)}`}),
  v:{
   funny:[f => ({h:f.C === 1 ? 'One book, finished. It counts.' : `${Wc(f.C)} books, finished. They all count.`, em:f.C === 1 ? 'It counts.' : 'They all count.', s:f.pg ? `${n(f.pg)} pages, start to finish.` : `Read in ${f.label}.`})],
   savage:[f => ({h:f.C === 1 ? 'One book. Fully committed.' : `${Wc(f.C)} books. No notes.`, em:f.C === 1 ? 'Fully committed.' : 'No notes.', s:f.pg ? `${n(f.pg)} pages.` : `Read in ${f.label}.`})],
   reflective:[f => ({h:`${Wc(f.C)} ${books(f.C)}, start to finish.`, em:'start to finish', s:f.pg ? `${n(f.pg)} pages.` : `Read in ${f.label}.`})],
   editorial:[f => ({h:`${f.label}: ${n(f.C)} ${books(f.C)} completed.`, em:`${n(f.C)} ${books(f.C)}`, s:f.pg ? `${n(f.pg)} pages.` : 'The complete record.'})]
  }}
];
const INSIGHT_BY = Object.fromEntries(INSIGHTS.map(x=>[x.id,x]));

/* evaluate every insight against the record: eligible ones carry facts, evidence and scored order */
function detect(d){
  const base = {C:d.completed, per:d.period.word, label:d.period.label};
  return INSIGHTS.map(x => { let f = null; try { f = x.test(d); } catch (err) { f = null; }
    if (!f) return null; f = {...base, ...f};
    return {x, id:x.id, cat:x.cat, name:x.name, rule:x.rule, fallback:!!x.fallback, f, ev:x.ev(d, f), score:x.base + (f.sc || 0)}; })
    .filter(Boolean).sort((a,b)=>b.score - a.score);
}
/* up to five suggestions, one per category; the plain fallback only when little else applies */
function suggest(all){
  const out = [], seen = {};
  all.filter(i=>!i.fallback).forEach(i => { if (out.length < 5 && !seen[i.cat]) { seen[i.cat] = 1; out.push(i); } });
  if (out.length < 2) { const fb = all.find(i=>i.fallback); if (fb) out.push(fb); }
  return out;
}
/* the wording variants that apply to these facts, for one tone */
const variantsOf = (it, tone) => it.x.v[tone].map(fn => { try { return fn(it.f); } catch (err) { return null; } }).filter(v => v && v.h);
const autoEcho = (h, em) => { const w = h.replace(/[“”"’'.,!?:;…]+/g,' ').trim().split(/\s+/).filter(x => x.length > 2 && (!em || !em.toLowerCase().includes(x.toLowerCase()))); return w.length ? w[w.length-1].toLowerCase() : 'plot twist'; };

/* =====================================================================
   READER ARCHETYPES — playful editorial classifications, not psychological assessments.
   m(d) → measured metric (or null when the data can't measure it); eligible when value ≥ threshold and ok(d) holds.
   ===================================================================== */
const famMetric = (fam, label) => d => { if (d.completed < 5) return null; const s = famShare(d, fam); if (!s && !d.genres.length) return null; const k = s ? s.count : 0, p = k / d.completed * 100;
  return {label, v:p, t:40, fmt:pct(p), tfmt:'40%', stat:s ? `${listAnd(s.labels)}: ${n(k)} of ${n(d.completed)} books (${fmtP(p)})` : ''}; };
const ARCHETYPES = [
 {id:'suspicious-bookworm', name:'The Suspicious Bookworm', pri:1, line:'Thrillers, mysteries and crime made up a large share of your reading.',
  rule:'At least 5 completed books, with thriller, mystery, crime or suspense genres together at 40% or more.', m:famMetric('suspense','Suspense genres'),
  say:{funny:['Your reading list is a lineup of suspects.','Statistically, someone in your books did it.'], savage:['You trust no narrator. Your numbers back that up.','Half your reading involved a crime. Noted.'], reflective:['You were drawn, again and again, to stories with something to solve.'], editorial:['A reader of suspense, first and foremost.']}},
 {id:'literary-romantic', name:'The Literary Romantic', pri:1, line:'Romance made up a large share of your reading.',
  rule:'At least 5 completed books, with romance genres together at 40% or more.', m:famMetric('romance','Romance genres'),
  say:{funny:['Your shelf runs on yearning.','You know how it ends. You read it anyway.'], savage:['Fictional love lives: thriving. Yours: not our business.'], reflective:['Love stories made up a large part of your reading.'], editorial:['Romance, front and center.']}},
 {id:'world-hopper', name:'The World-Hopper', pri:1, line:'Fantasy and science fiction made up a large share of your reading.',
  rule:'At least 5 completed books, with fantasy or science fiction together at 40% or more.', m:famMetric('speculative','Speculative genres'),
  say:{funny:['Your passport is fictional and very full.'], savage:['Reality was invited. It mostly declined.'], reflective:['Much of your reading took place somewhere else entirely.'], editorial:['Speculative fiction led the way.']}},
 {id:'curious-intellectual', name:'The Curious Intellectual', pri:1, line:'Nonfiction made up a large share of your reading.',
  rule:'At least 5 completed books, with nonfiction genres (memoir, biography, history, science and similar) together at 40% or more.', m:famMetric('nonfiction','Nonfiction genres'),
  say:{funny:['You read for fun. Allegedly, it was also educational.'], savage:['Fiction called. You were busy learning things.'], reflective:['Real-world subjects made up much of your reading.'], editorial:['Nonfiction, by a wide margin.']}},
 {id:'genre-loyalist', name:'The Genre Loyalist', pri:.95, line:'One genre made up most of your reading.',
  rule:'At least 5 completed books, and a single genre at 60% or more of them.',
  ok:d => d.top.certain && !d.top.tie.length,
  m:d => { const t = d.top; if (!t || t.count === null || d.completed < 5) return null; return {label:'Top genre share', v:t.pct, t:60, fmt:pct(t.pct), tfmt:'60%', stat:`${t.label}: ${n(t.count)} of ${n(d.completed)} books (${fmtP(t.pct)})`}; },
  say:{funny:['You know what you like, and you like it a lot.','Variety is a spice. You prefer one flavor.'], savage:['Variety is for other people.'], reflective:['Your reading had a clear center of gravity.'], editorial:['Defined, decisively, by a single genre.']}},
 {id:'literary-explorer', name:'The Literary Explorer', pri:.9, line:'Your reading ranged across many genres, with no single favorite in charge.',
  rule:'A complete genre breakdown, at least 10 books, at least 5 genres, and none above 40%.',
  ok:d => d.genresComplete && Math.max(...d.genres.map(g=>g.pct)) <= 40,
  m:d => { if (!d.genres.length || d.completed < 10) return null; const mx = Math.max(...d.genres.map(g=>g.pct));
    return {label:'Genres read', v:d.genres.length, t:5, fmt:String(d.genres.length), tfmt:'5', stat:`${d.genres.length} genres; the largest at ${fmtP(mx)}`}; },
  say:{funny:['You treat genres like a sampler platter.'], savage:['Loyal to no genre. Curious about all of them.'], reflective:['Your reading ranged widely, with no single genre in charge.'], editorial:['Range over routine.']}},
 {id:'author-devotee', name:'The Author Devotee', pri:.95, line:'One author’s books made up a large share of your reading.',
  rule:'At least 5 completed books, at least 3 by your most-read author, and that author at 40% or more.',
  ok:d => d.topAuthor.count >= 3,
  m:d => { const a = d.topAuthor; if (!a || !a.count || d.completed < 5) return null; return {label:'Most-read author share', v:a.pct, t:40, fmt:pct(a.pct), tfmt:'40%', stat:`${a.name}: ${n(a.count)} of ${n(d.completed)} books (${fmtP(a.pct)})`}; },
  say:{funny:['Somewhere, an author’s royalty statement thanks you.'], savage:['Other authors are available. Apparently.'], reflective:['One author’s work ran through your reading.'], editorial:['One byline, again and again.']}},
 {id:'audiobook-athlete', name:'The Audiobook Athlete', pri:.85, line:'Most of your books reached you as audiobooks.',
  rule:'At least 5 completed books with audiobooks at 60% or more. If no formats were entered: at least 150 hours of audiobook content in a year (25 in a month).',
  line:m => m.label === 'Audiobook content' ? 'Your finished audiobooks added up to a serious amount of running time.' : 'Most of your books reached you as audiobooks.',
  m:d => { const x = d.f.audio, hT = d.period.kind === 'year' ? 150 : 25;
    const share = x && d.completed >= 5 ? {label:'Audiobook share', v:x.pct, t:60, fmt:pct(x.pct), tfmt:'60%', stat:`Audiobooks: ${n(x.count)} of ${n(d.completed)} books (${fmtP(x.pct)})`} : null;
    const hrs = d.audio && !d.formats.length ? {label:'Audiobook content', v:d.audio.hours, t:hT, fmt:`${d.audio.num} h`, tfmt:`${hT} h`, stat:`${d.audio.num} hours of audiobook content`} : null;
    if (share && hrs) return share.v/share.t >= hrs.v/hrs.t ? share : hrs; return share || hrs; },
  say:{funny:['Your ears did the heavy lifting.'], savage:['Turning pages is for people without headphones.'], reflective:['Many of your stories arrived as voices.'], editorial:['Read aloud, at length.']}},
 {id:'format-shifter', name:'The Format Shifter', pri:.7, line:'Your reading moved between three or more formats.',
  rule:'At least 6 completed books, with three or more formats each at 15% or more.',
  m:d => { if (d.completed < 6 || !d.formats.length) return null; const F = d.formats.filter(f=>f.pct >= 15); return {label:'Formats at 15%+', v:F.length, t:3, fmt:String(F.length), tfmt:'3', stat:d.formats.map(f=>`${cap(f.many)} ${pct(f.pct)}`).join(' · ')}; },
  say:{funny:['Paper, screen, earbuds. You don’t discriminate.'], savage:['Couldn’t pick a format. Didn’t try.'], reflective:['Your reading moved easily between formats.'], editorial:['Fluent in every format.']}},
 {id:'goal-crusher', name:'The Goal Crusher', pri:.7, line:'You set a reading goal and finished above it.',
  rule:'A reading goal of at least 3 books, and completed books above it.',
  m:d => d.goal && d.goal >= 3 ? {label:'Goal progress', v:d.completed / d.goal * 100, t:100, strict:true, fmt:`${n(d.goalPct)}%`, tfmt:'over 100%', stat:`${n(d.completed)} books against a goal of ${n(d.goal)} (${n(d.goalPct)}%)`} : null,
  say:{funny:['Treats a reading goal as a warm-up.'], savage:['The goal was a suggestion. You ignored it, upward.'], reflective:['You set a goal and went past it.'], editorial:['Goal exceeded. Next.']}},
 {id:'five-star-curator', name:'The Five-Star Curator', pri:.9, line:'You gave five stars to very few books.',
  rule:'At least 10 books (and 10 rated, if given), with five-star reads at 10% or less.',
  m:d => { const five = d.rating.fiveStar; if (five === null || d.completed < 10) return null; const b = starBase(d); if (b.rated && b.n < 10) return null; const p = five/b.n*100;
    return {label:'Five-star share', v:p, t:10, lower:true, fmt:fmtP(p), tfmt:'10% or less', stat:`${n(five)} five-star ${pl(five,'read','reads')} out of ${n(b.n)} ${b.word} (${fmtP(p)})`}; },
  say:{funny:['Your five stars are a members-only club.'], savage:['Plenty auditioned. Very few made the cut.'], reflective:['You kept your highest praise for very few books.'], editorial:['Five stars, rarely awarded.']}},
 {id:'reluctant-critic', name:'The Reluctant Critic', pri:.8, line:'Your average rating sat on the careful side.',
  rule:'An average rating of 3.5 or lower, with at least 10 books in the rating base.',
  m:d => { const a = d.rating.average; if (a === null || starBase(d).n < 10) return null; return {label:'Average rating', v:a, t:3.5, lower:true, fmt:rating(a), tfmt:'3.5 or less', stat:`Average rating ${rating(a)} out of 5`}; },
  say:{funny:['Every book gets a fair trial. Few walk out with five stars.'], savage:['The books had to work for it.'], reflective:['Your ratings were careful and measured.'], editorial:['A measured hand with the stars.']}},
 {id:'enthusiast', name:'The Enthusiast', pri:.75, line:'A large share of your books earned five stars.',
  rule:'At least 5 books in the rating base, with five-star reads at 40% or more.',
  m:d => { const five = d.rating.fiveStar; if (five === null) return null; const b = starBase(d); if (b.n < 5) return null; const p = five/b.n*100; return {label:'Five-star share', v:p, t:40, fmt:fmtP(p), tfmt:'40%', stat:`${n(five)} of ${n(b.n)} ${b.word} got five stars (${fmtP(p)})`}; },
  say:{funny:['Five stars? Plenty to go around.'], savage:['Your standards are… welcoming.'], reflective:['You found a lot to admire.'], editorial:['Generous, by the numbers.']}},
 {id:'page-marathoner', name:'The Page Marathoner', pri:.7, line:'Your page count ran long.',
  rule:'At least 15,000 pages in a year (1,500 in a month), or an average of 400+ pages per print or ebook.',
  m:d => { if (!(d.pages > 0)) return null; const T = d.period.kind === 'year' ? 15000 : 1500, x = pagesPerBook(d);
    const tot = {label:'Pages read', v:d.pages, t:T, fmt:n(d.pages), tfmt:n(T), stat:`${n(d.pages)} pages read`};
    const avg = x ? {label:'Pages per print/ebook', v:x.avg, t:400, fmt:n(x.avg), tfmt:'400', stat:`About ${n(x.avg)} pages per print or ebook`} : null;
    return avg && avg.v/avg.t > tot.v/tot.t ? avg : tot; },
  say:{funny:['Your bookmark has done serious mileage.'], savage:['Your thumbs would like a word.'], reflective:['Page after page, it added up.'], editorial:['Cover to cover, at length.']}},
 {id:'comfort-rereader', name:'The Comfort Rereader', pri:.8, line:'You went back to books you’d already read.',
  rule:'At least 3 rereads, or rereads at 20% or more of completed books.',
  m:d => { const r = d.extra.rereads; if (r === null) return null; const p = r / d.completed * 100; return {label:'Rereads', v:r, t:p >= 20 ? r : 3, fmt:String(r), tfmt:p >= 20 ? '20% of books' : '3', stat:`${n(r)} of ${n(d.completed)} books were rereads (${fmtP(p)})`}; },
  say:{funny:['New books are fine. Old friends are better.'], savage:['You’ve read the ending. You went back anyway.'], reflective:['Some books were worth returning to.'], editorial:['Rereading, by choice.']}},
 {id:'paper-purist', name:'The Paper Purist', pri:.65, line:'Almost all of your reading was in print.',
  rule:'At least 5 completed books, with physical books at 80% or more.',
  m:d => { const x = d.f.physical; if (!x || d.completed < 5) return null; return {label:'Physical share', v:x.pct, t:80, fmt:pct(x.pct), tfmt:'80%', stat:`Physical books: ${n(x.count)} of ${n(d.completed)} (${fmtP(x.pct)})`}; },
  say:{funny:['Still turning actual pages.'], savage:['Screens? Never met them.'], reflective:['You kept your reading on paper.'], editorial:['Print, almost exclusively.']}},
 {id:'digital-reader', name:'The Digital Reader', pri:.65, line:'Almost all of your reading happened on a screen.',
  rule:'At least 5 completed books, with ebooks at 80% or more.',
  m:d => { const x = d.f.ebook; if (!x || d.completed < 5) return null; return {label:'Ebook share', v:x.pct, t:80, fmt:pct(x.pct), tfmt:'80%', stat:`Ebooks: ${n(x.count)} of ${n(d.completed)} (${fmtP(x.pct)})`}; },
  say:{funny:['Your e-reader is your most loyal companion.'], savage:['Paper is a rumor you’ve heard about.'], reflective:['Your reading lived on a screen.'], editorial:['Digital, almost exclusively.']}}
];
const ARCH_BY = Object.fromEntries(ARCHETYPES.map(a=>[a.id,a]));
const meets = m => !!m && (m.lower ? m.v <= m.t : m.strict ? m.v > m.t : m.v >= m.t);
function archetypesFor(d){
  return ARCHETYPES.map((a,i) => { let m = null; try { m = a.m(d); } catch (err) { m = null; }
    const ok = meets(m) && (!a.ok || !!a.ok(d)), strength = !m ? 0 : m.lower ? Math.min(.5, (m.t - m.v) / Math.max(m.t, 1)) : Math.min(.5, m.v / m.t - 1);
    return {a, id:a.id, i, m, ok, score:a.pri + strength}; });
}

/* =====================================================================
   AUTOMATIC AWARDS — objective, rule-based. Reader awards are written by the reader.
   ===================================================================== */
const AWARDS_AUTO = [
 {id:'goal-crusher', title:'Goal Crusher', rule:'Completed books above your reading goal.',
  test:d => d.goal && d.completed > d.goal ? {winner:`${n(d.goalPct)}% of goal`, note:`${n(d.completed)} books against a goal of ${n(d.goal)}.`, part:d.completed, whole:d.goal, over:true, score:90} : null},
 {id:'goal-achieved', title:'Goal Achieved', rule:'Completed books exactly equal to your reading goal.',
  test:d => d.goal && d.completed === d.goal ? {winner:`${n(d.goal)} of ${n(d.goal)}`, note:'Right on target.', part:d.completed, whole:d.goal, score:85} : null},
 {id:'author-loyalty', title:'Author Loyalty Award', rule:'At least 3 books by your most-read author.',
  test:d => { const a = d.topAuthor; return a && a.count >= 3 ? {winner:a.name, note:`${n(a.count)} ${books(a.count)}, ${pct(a.pct)} of the ${d.period.word}’s reading.`, part:a.count, whole:d.completed, score:70 + a.pct/2} : null; }},
 {id:'genre-explorer', title:'Genre Explorer', rule:'At least 5 genres in your breakdown.',
  test:d => d.genres.length >= 5 ? {winner:`${d.genres.length} genres`, note:`Across ${n(d.completed)} completed books.`, num:d.genres.length, score:60 + d.genres.length} : null},
 {id:'five-star-club', title:'The Five-Star Club', rule:'At least one five-star read.',
  test:d => { const five = d.rating.fiveStar; if (!five) return null; const b = starBase(d); return {winner:`${n(five)} ${pl(five,'member','members')}`, note:`${n(five)} of ${n(b.n)} ${b.word} earned five stars.`, part:five, whole:b.n, score:55 + Math.min(20, five)}; }},
 {id:'audiobook-champion', title:'Audiobook Champion', rule:'Audiobooks at 50% or more of at least 4 books, or 100+ hours of audiobook content in a year (15 in a month).',
  test:d => { const x = d.f.audio, hT = d.period.kind === 'year' ? 100 : 15;
    if (x && d.completed >= 4 && x.pct >= 50) return {winner:`${n(x.count)} audiobooks`, note:`${pct(x.pct)} of your books${d.audio ? `, ${d.audio.num} hours of content` : ''}.`, part:x.count, whole:d.completed, score:75};
    if (d.audio && d.audio.hours >= hT) return {winner:`${d.audio.num} hours`, note:'Of audiobook content (total running time).', num:d.audio.hours, score:65};
    return null; }},
 {id:'format-favorite', title:'Format Favorite', rule:'At least 3 books with formats entered, and one format clearly ahead of the others.',
  test:d => { if (d.completed < 3 || d.formats.length < 2) return null; const F = [...d.formats].sort((a,b)=>b.count-a.count); if (F[0].count <= F[1].count + d.formatRest) return null;
    return {winner:cap(F[0].many), note:`${n(F[0].count)} of ${n(d.completed)} books (${pct(F[0].pct)}).`, part:F[0].count, whole:d.completed, score:50}; }}
];
const AWARD_PRESETS = ['Book of the Year','Book of the Month','The Emotional Damage Award','The Sleep Thief','Best Plot Twist','The Roman Empire','The Overhyped Award','The Unexpected Favorite','The Biggest Disappointment','The Comfort Read','The Book I Won’t Stop Recommending'];
function awardsFor(d){ return AWARDS_AUTO.map(a => { let r = null; try { r = a.test(d); } catch (err) { r = null; } return r ? {...r, id:a.id, key:'a:'+a.id, title:a.title, rule:a.rule, auto:true} : null; }).filter(Boolean).sort((a,b)=>b.score-a.score); }

/* =====================================================================
   STORY STATE — what the reader chose. Older drafts without it get these defaults.
   ===================================================================== */
const STORY_EMPTY = () => ({tone:'funny', pick:'auto', vars:{}, edits:{}, persona:{pick:'auto', self:false, v:0, say:''}, awards:{sel:null, mine:[]}, show:{awards:'auto', persona:'auto'}});
function sanitizeStory(src, hasTwist){
  const S = STORY_EMPTY(); if (!src || typeof src !== 'object') { if (hasTwist) S.pick = 'mine'; return S; }
  const str = (x, max) => typeof x === 'string' ? x.slice(0, max) : '';
  if (TONE_IDS.includes(src.tone)) S.tone = src.tone;
  if (typeof src.pick === 'string' && (['auto','mine','off'].includes(src.pick) || INSIGHT_BY[src.pick])) S.pick = src.pick;
  if (src.vars && typeof src.vars === 'object') Object.keys(src.vars).slice(0,200).forEach(k => { const v = src.vars[k]; if (Number.isInteger(v) && v >= 0 && v < 20) S.vars[k] = v; });
  if (src.edits && typeof src.edits === 'object') Object.keys(src.edits).forEach(k => { const x = src.edits[k]; if (INSIGHT_BY[k] && x && typeof x === 'object') S.edits[k] = {h:str(x.h,160), s:str(x.s,180), em:str(x.em,40), sig:str(x.sig,300)}; });
  const P = src.persona || {}; S.persona = {pick:typeof P.pick === 'string' && (['auto','off'].includes(P.pick) || ARCH_BY[P.pick]) ? P.pick : 'auto', self:!!P.self, v:Number.isInteger(P.v) && P.v >= 0 && P.v < 10 ? P.v : 0, say:str(P.say,120)};
  const Aw = src.awards || {};
  S.awards.mine = Array.isArray(Aw.mine) ? Aw.mine.slice(0,12).map((m,i)=>({uid:str(m && m.uid, 20) || 'r'+i+Date.now().toString(36), name:str(m && m.name,48), winner:str(m && m.winner,80), note:str(m && m.note,120)})) : [];
  S.awards.sel = Array.isArray(Aw.sel) ? Aw.sel.filter(k => typeof k === 'string' && (k.startsWith('a:') || k.startsWith('r:'))).slice(0,3) : null;
  const sh = src.show || {}; ['awards','persona'].forEach(k => { if (['auto','on','off'].includes(sh[k])) S.show[k] = sh[k]; });
  return S;
}

/* =====================================================================
   TELL — combine the record with the reader's choices into slide content
   ===================================================================== */
const evSig = ev => ev ? ev.stmt : '';
function renderInsight(it, S, d){
  const tone = S.tone, V = variantsOf(it, tone), vi = (S.vars[it.id + '|' + tone] || 0) % Math.max(1, V.length), v = V[vi] || V[0];
  const ed = S.edits[it.id], edited = !!(ed && (ed.h || ed.s));
  const head = edited && ed.h ? ed.h : v.h, sup = edited ? (ed.s || '') : v.s, em = edited ? (ed.em || '') : (v.em || '');
  const ev = it.ev, stale = edited && ed.sig && ed.sig !== evSig(ev);
  return {id:it.id, cat:it.cat, name:it.name, rule:it.rule, headline:head, support:sup || null, emphasis:em && head.toLowerCase().includes(em.toLowerCase()) ? em : '',
    echo:(!edited && v.echo) || autoEcho(head, em), kicker:v.k || KICKER[tone], evidence:ev, fileNo:Number.isInteger(ev.part) ? ev.part : null,
    source:edited ? 'edited' : 'auto', play:!!v.play && !edited, vi, vn:V.length, gen:v, staleEdit:stale};
}
const CITES = d => {
  const out = [];
  if (d.top && d.top.count !== null) out.push({id:'genre', label:`Top genre: ${d.top.label}`, ev:{stmt:`${d.top.label}: ${n(d.top.count)} of ${n(d.completed)} books (${fmtP(d.top.pct)})`, part:d.top.count, whole:d.completed, label:`${n(d.top.count)} ${gNoun(d.top.label, d.top.count)}`, caption:`Reading material, ${d.period.short}`}});
  if (d.topAuthor && d.topAuthor.count) out.push({id:'author', label:`Most-read author: ${d.topAuthor.name}`, ev:{stmt:`${d.topAuthor.name}: ${n(d.topAuthor.count)} of ${n(d.completed)} books`, part:d.topAuthor.count, whole:d.completed, label:`${n(d.topAuthor.count)} by ${d.topAuthor.name}`, caption:`Bylines, ${d.period.short}`}});
  if (d.formats.length) { const F = [...d.formats].sort((a,b)=>b.count-a.count)[0]; out.push({id:'format', label:`Top format: ${F.label}`, ev:{stmt:`${cap(F.many)}: ${n(F.count)} of ${n(d.completed)} books`, part:F.count, whole:d.completed, label:`${n(F.count)} ${pl(F.count,F.one,F.many)}`, caption:`Formats, ${d.period.short}`}}); }
  if (d.rating.fiveStar !== null) { const b = starBase(d); out.push({id:'stars', label:'Five-star reads', ev:{stmt:`${n(d.rating.fiveStar)} five-star reads of ${n(b.n)} ${b.word}`, part:d.rating.fiveStar, whole:b.n, label:`${n(d.rating.fiveStar)} five-star reads`, caption:`Ratings, ${d.period.short}`}}); }
  if (d.goal) out.push({id:'goal', label:'Reading goal', ev:{stmt:`${n(d.completed)} of ${n(d.goal)} books (${n(d.goalPct)}%)`, part:d.completed, whole:d.goal, over:d.completed > d.goal, label:`${n(d.completed)} of ${n(d.goal)}`, caption:`Goal progress, ${d.period.short}`}});
  return out;
};
function tell(d, S){
  S = S || STORY_EMPTY(); d.tone = S.tone;
  const all = detect(d), sug = suggest(all), st = {tone:S.tone, all, sug, outdated:null, personaOutdated:null, staleAwards:[]};
  /* Plot Twist */
  let ins = null;
  if (S.pick === 'mine') { const m = d.mine; if (m) { const cite = CITES(d).find(c => c.id === d.mineCite);
      ins = {...m, id:'mine', source:'mine', kicker:KICKER[S.tone], echo:m.echoWord || autoEcho(m.headline, m.emphasis), evidence:cite ? cite.ev : null, fileNo:cite && Number.isInteger(cite.ev.part) ? cite.ev.part : null}; } }
  else if (S.pick === 'auto') { const top = sug.find(i => !i.fallback); if (top) ins = renderInsight(top, S, d); }
  else if (S.pick !== 'off') { const it = all.find(i => i.id === S.pick); if (it) ins = renderInsight(it, S, d); else st.outdated = {id:S.pick, name:INSIGHT_BY[S.pick] ? INSIGHT_BY[S.pick].name : S.pick, rule:INSIGHT_BY[S.pick] ? INSIGHT_BY[S.pick].rule : ''}; }
  d.insight = ins; st.ins = ins;
  /* Reading personality */
  const AR = archetypesFor(d), elig = AR.filter(x=>x.ok).sort((a,b)=>b.score-a.score); st.arche = AR; st.archeElig = elig;
  let P = null; const pp = S.persona;
  const build = (x, self) => { const a = x.a, L = a.say[S.tone], say = pp.say || L[(pp.v || 0) % L.length];
    return {id:a.id, name:a.name, line:typeof a.line === 'function' ? a.line(x.m || {}) : a.line, rule:a.rule, self, metric:self ? null : x.m, stat:self ? null : x.m.stat, say, sayEdited:!!pp.say, also:elig.filter(y=>y.id!==a.id).slice(0,3).map(y=>y.a.name), tested:AR.filter(y=>y.m).sort((p,q)=>(q.ok-p.ok) || (q.score-p.score)).slice(0,5)}; };
  if (pp.pick === 'auto') { if (elig[0]) P = build(elig[0], false); }
  else if (pp.pick !== 'off') { const x = AR.find(y=>y.id===pp.pick); if (x && x.ok) P = build(x, false); else if (x && pp.self) P = build(x, true); else st.personaOutdated = {id:pp.pick, name:ARCH_BY[pp.pick] ? ARCH_BY[pp.pick].name : pp.pick, rule:ARCH_BY[pp.pick] ? ARCH_BY[pp.pick].rule : ''}; }
  st.persona = P;
  /* Reading awards (max three on the slide) */
  const AA = awardsFor(d); st.awardsAuto = AA;
  const mineA = S.awards.mine.filter(m => clean(m.name) && clean(m.winner)).map(m => ({key:'r:'+m.uid, uid:m.uid, title:clean(m.name), winner:clean(m.winner), note:clean(m.note) || null, auto:false}));
  st.awardsMine = mineA;
  const sel = S.awards.sel || AA.slice(0,2).map(a=>a.key), pool = Object.fromEntries([...AA, ...mineA].map(a=>[a.key,a]));
  st.sel = sel; st.staleAwards = sel.filter(k => k.startsWith('a:') && !pool[k]).map(k => (AWARDS_AUTO.find(a=>'a:'+a.id===k) || {title:k}).title);
  st.awards = sel.map(k => pool[k]).filter(Boolean).slice(0,3);
  /* slide inclusion: Auto = on for annual recaps, off for monthly; the reader can force either */
  const annual = d.period.kind === 'year', want = k => S.show[k] === 'on' || (S.show[k] === 'auto' && annual);
  st.showPersona = want('persona') && !!P; st.showAwards = want('awards') && st.awards.length > 0;
  st.warnEdit = !!(ins && ins.staleEdit);
  d.story = st;
  return d;
}
