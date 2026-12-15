
/* ---------- 02 THE LITERARY EDIT — one publication, six spreads ---------- */
const leFolio = (no, title, dark) => `
  <div class="rule" style="top:1232px;${dark?'background:rgba(243,238,227,.5)':''}"></div>
  ${A(`left:72px;right:72px;top:1252px;display:flex;justify-content:space-between;${dark?'color:var(--iv)':''}`, `<span>Bookmarked.</span><span>${e(title)} <span style="margin-left:14px;font-variant-numeric:tabular-nums">${no}</span></span>`, 'sm')}`;
const leNo = (d, id) => String(DECK_OF(d).indexOf(id) + 1).padStart(2, '0');
const LITERARY = [
 (d,c) => { const L = chunk(c.cover.headline(d),[2,1,2]); return `
  ${A('left:72px;top:58px;font-size:196px;letter-spacing:-.025em', e(c.brand), 's')}
  ${A('left:992px;top:0', ribbon('#6E1F2B',30,250))}
  <div class="rule" style="top:300px"></div>
  ${A('left:72px;right:72px;top:314px;display:flex;justify-content:space-between;gap:24px', `<span${fit(600,18)}>The ${e(recapTitle(d))}</span><span>${e(d.period.edition)}</span>`, 'sm')}
  <div class="rule" style="top:364px"></div>
  ${A('left:72px;top:470px;font-size:176px;line-height:.95;letter-spacing:-.02em', `<i${fit(936,100)}>${e(L[0])}</i><div${fit(936,100)}>${e(L[1])}</div><i${fit(936,100)} style="display:block">${e(L[2])}</i>`, 's')}
  ${A('left:700px;top:1010px;width:308px;border-top:1px solid var(--bur);padding-top:18px;font-size:46px;color:var(--bur);line-height:1.05', `<i>${e(c.cover.tagline(d))}</i>`, 's')}
  ${d.who ? A('left:72px;top:1040px;width:560px', `<div class="sm" style="color:var(--ol)">A reading life by</div><div class="s"${fit(560,40)} style="font-size:64px;margin-top:10px"><i>${e(d.reader.name || d.reader.handle)}</i></div>${d.reader.name && d.reader.handle ? `<div class="sm" style="margin-top:8px">${e(d.reader.handle)}</div>` : ''}`) : ''}
  <div class="rule" style="top:1232px"></div>
  ${A('left:72px;right:72px;top:1252px;display:flex;justify-content:space-between;gap:24px', `<span>${e(d.period.label)}</span><span>01</span>`, 'sm')}`; },

 (d,c) => { const note = c.count.note(d), total = Math.max(d.goal||0, d.completed), step = unitStep(total, 60), marks = total ? Math.ceil(total/step) : 0;
   const ticks = range(marks).map(i => { const v = i*step, read = v < d.completed, over = d.goal && v >= d.goal;
     return `<i style="display:block;width:2px;height:${over?56:(i%5==4?40:24)}px;background:${!read?'#B9AE9A':over?'var(--bur)':'var(--ink)'}"></i>`; }).join('');
   const gx = d.goal ? (Math.ceil(d.goal/step)-1)/Math.max(1,marks-1)*100 : null;
   const fl = d.formats.map(f=>`${n(f.count)} ${pl(f.count,f.one,f.many)}`);
   const side = d.goal
     ? (d.overGoal > 0 ? `Set out to read ${words(d.goal)}. Finished with ${words(d.overGoal)} to spare: <b style="font-weight:600">${n(d.goalPct)}%</b> of the goal.`
        : d.overGoal === 0 ? `Set out to read ${words(d.goal)}. Reading goal complete: <b style="font-weight:600">100%</b>.`
        : `${cap(words(d.completed))} of ${words(d.goal)} ${books(d.goal)} completed: <b style="font-weight:600">${n(d.goalPct)}%</b> of the goal, with ${words(d.remaining)} to go.`)
     : fl.length ? (fl.length > 1 ? fl.slice(0,-1).join(', ') + ' and ' + fl.slice(-1) : fl[0]) + (d.formatsComplete ? '.' : ', among others.') : d.completed === 0 ? `No books finished in ${e(d.period.label)}.` : `Read in ${e(d.period.label)}.`;
   return `
  ${A('left:72px;top:66px', e(c.count.title), 'k')}
  ${A('right:72px;top:76px', [d.who, d.period.short].filter(Boolean).map(e).join(', '), 'sm', fit(560,18))}
  <div class="rule" style="top:134px"></div>
  ${A(`left:34px;bottom:${n(d.completed).includes(',') ? 520 : 476}px;font-size:920px;line-height:.82;letter-spacing:-.04em;color:var(--bur)`, n(d.completed), 's', fit(1010,300))}
  ${A('left:72px;top:900px;width:520px;font-size:76px;line-height:1', `${cap(words(d.completed))} ${books(d.completed)}, <i>read.</i>`, 's', fitv(170,44))}
  ${A('left:630px;top:906px;width:378px;font-size:29px;line-height:1.42', side, '', fitv(170,22))}
  ${marks ? A('left:72px;top:1066px;width:936px', `
    <div style="display:flex;align-items:flex-end;justify-content:${marks>1?'space-between':'flex-start'};height:56px">${ticks}</div>
    <div style="position:relative;height:30px;font-size:23px;margin-top:8px">${gx!==null?`<span style="position:absolute;left:${gx}%;transform:translateX(${gx>85?'-100%':gx<8?'0':'-50%'})">goal</span>`:''}<span style="position:absolute;${gx!==null && gx>60 ? 'left:0' : 'right:0'};opacity:.85">${step>1?`one mark: ${step} books`:(d.goal?'':'one mark per book')}</span></div>`) : ''}
  ${note ? A('left:72px;top:1178px;width:936px;font-size:40px', `<i>${e(note)}</i>`, 's', fit(936,26)) : ''}
  ${leFolio(leNo(d,'count'), 'The Final Count')}`; },

 (d,c) => { const note = c.pages.note(d), P = d.pages > 0, S = audioSide(d), both = P && !!S, F = formatRows(d), L = listenLine(d);
   const y0 = note ? 420 : F.length ? 210 : 330;
   const col = (num, unit, w, extra) => `<div class="s"${fit(w,80)} style="font-size:${both?176:250}px;letter-spacing:-.03em">${num}</div><div class="sm" style="margin-top:18px;font-size:30px">${unit}</div>${extra ? `<div class="s" style="margin-top:12px;font-size:36px;color:var(--bur)"><i>${extra}</i></div>` : ''}`;
   const rows = F.map(f=>`<div class="row" style="padding:${F.length > 3 ? 12 : 16}px 0 ${F.length > 3 ? 8 : 12}px;${f.kind==='rest'?'opacity:.65':''}"><span class="s" style="font-size:48px;flex:1">${e(cap(f.kind==='rest' ? 'Format not specified' : f.many))}</span><span class="sm" style="color:var(--ol);font-size:27px">${pct(f.pct)}</span><span class="s" style="font-size:56px;min-width:100px;text-align:right">${n(f.count)}</span></div>`).join('') + '<div class="row"></div>';
   const sH = both ? 400 : P || S ? 440 : 0;
   return `
  <div class="bg" style="background:var(--st)"></div>
  ${A('left:72px;top:66px', e(c.pages.title), 'k')}
  <div class="rule" style="top:134px"></div>
  ${note ? A('left:72px;top:176px;width:900px;font-size:70px;line-height:1.04', e(note), 's', fitv(200,40)) : ''}
  ${both ? `
    ${A(`left:72px;top:${y0}px;width:430px`, col(n(d.pages), `${pl(d.pages,'page','pages')}, in print and on screen`, 430))}
    <div class="ab" style="left:539px;top:${y0-10}px;width:1px;height:330px;background:var(--ink)"></div>
    ${A(`left:509px;top:${y0+118}px;width:62px;height:62px;background:var(--st);display:grid;place-items:center;font-size:58px;color:var(--bur)`, '<i>&amp;</i>', 's')}
    ${A(`left:590px;top:${y0}px;width:418px`, col(S.v.num, S.unit, 418, L))}`
  : P || S ? A(`left:72px;top:${y0}px;width:936px`, P ? col(n(d.pages), `${pl(d.pages,'page','pages')}, in print and on screen`, 936) : col(S.v.num, S.unit, 936, L)) : ''}
  ${F.length ? `
  ${A(`left:72px;top:${sH ? y0+sH : 200}px;font-size:44px`, `<i>${d.completed < 3 ? 'By format:' : `Of the ${words(d.completed)}:`}</i>`, 's')}
  ${A(`left:72px;top:${sH ? y0+sH+70 : 270}px;width:936px`, rows, '', box(936, 1210 - (sH ? y0+sH+70 : 270)))}` : ''}
  ${leFolio(leNo(d,'pages'), 'Every Page Counts')}`; },

 (d,c) => { const cols = ['#6E1F2B','#5C5D2E','#B4A890','#1B1915','#857D70','#A39A8A'], G = genreRows(d), au = d.topAuthor, note = c.type.note(d), lone = !G.length && d.top;
   const colOf = (g,i) => g.kind === 'rest' ? 'transparent' : cols[Math.min(i, cols.length-1)];
   const at = G.length ? Math.min(900, 450 + G.length*74 + 90) : lone ? 760 : 380;
   return `
  ${A('left:72px;top:66px', 'Preferences', 'k')}
  <div class="rule" style="top:134px"></div>
  ${A('left:72px;top:160px;font-size:150px;letter-spacing:-.02em', `<i>${e(c.type.headline)}</i>`, 's')}
  ${G.length ? `
  ${A('left:72px;top:372px;width:936px;height:44px;display:flex;gap:4px', G.map((g,i)=>`<i style="flex:${g.count};background:${colOf(g,i)};${g.kind==='rest'?'box-shadow:inset 0 0 0 1px rgba(27,25,21,.45);background-image:repeating-linear-gradient(135deg,transparent 0 8px,rgba(27,25,21,.18) 8px 10px)':''}"></i>`).join(''))}
  ${A('left:72px;top:450px;width:936px', G.map((g,i)=>{ const hero = g.hero && g.kind === 'genre';
     return `<div class="row" style="padding:12px 0 8px;${g.kind==='rest'?'opacity:.7':''}"><span class="s" style="width:110px;flex:none;font-size:${hero?66:54}px;color:${hero?'var(--bur)':'var(--ink)'}">${n(g.count)}</span><span class="s" style="flex:1;font-size:${hero?52:44}px">${hero?`<i${fit(680,28)} style="display:block">${e(g.label)}</i>`:`<span${fit(680,28)}>${e(g.label)}</span>`}</span><span class="sm" style="flex:none">${pct(g.pct)}</span></div>`; }).join(''), '', box(936,420))}` : ''}
  ${lone ? A('left:72px;top:400px;width:936px;border-top:1px solid var(--ink);padding-top:26px', `<div class="sm" style="color:var(--ol)">${e(topKind(d))}</div><div class="s"${fit(936,60)} style="font-size:170px;margin-top:14px;color:var(--bur);letter-spacing:-.02em"><i>${e(topText(d))}</i></div>${d.top.count !== null ? `<div class="s" style="font-size:42px;margin-top:6px">${cap(words(d.top.count))} of the ${words(d.completed)}, or ${pct(d.top.pct)}.</div>` : ''}`) : ''}
  ${au ? A(`left:72px;top:${at}px;width:936px;border-top:1px solid var(--ink);padding-top:26px`, `
     <div class="sm" style="color:var(--ol)">${e(c.type.author)}</div>
     <div class="s"${fit(936,56)} style="font-size:${G.length||lone?100:150}px;margin:10px 0 8px;letter-spacing:-.02em"><i>${e(au.name)}</i></div>
     ${au.count ? `<div class="s" style="font-size:42px">${cap(words(au.count))} of the ${words(d.completed)}${au.pct !== null ? `, or ${pct(au.pct)}` : ''}.</div>` : ''}`, '', box(936, 1210-at)) : ''}
  ${note ? A('left:72px;top:1172px;width:936px;font-size:40px;color:var(--bur)', `<i>— ${e(note)}</i>`, 's', fit(936,26)) : ''}
  ${leFolio(leNo(d,'type'), 'You Had a Type')}`; },

 (d,c) => { const ins = d.insight, {a,m,b} = twistParts(ins), sup = ins.support, star = sup ? `<sup style="font-size:.5em;vertical-align:.9em;margin-left:4px">*</sup>` : '';
   const body = m ? `${e(a)} <i style="color:var(--rose)">${e(m)}</i> ${e(b)}` : e(ins.headline);
   return `
  <div class="bg" style="background:var(--bur)"></div>
  ${A('right:-40px;bottom:-330px;font-size:1100px;color:var(--iv);opacity:.07', '*', 's')}
  ${A('left:72px;top:66px;color:var(--iv)', e(c.twist.feature), 'k')}
  ${A('right:72px;top:80px;color:var(--iv);opacity:.85', ins.kicker ? e(ins.kicker) : `An observation, ${e(d.period.short)}`, 'sm', fit(560,18))}
  <div class="rule" style="top:134px;background:rgba(243,238,227,.5)"></div>
  ${A(`left:72px;top:240px;width:936px;font-size:148px;line-height:.98;letter-spacing:-.025em;color:var(--iv)`, body + star, 's', fitv(sup ? 800 : 900,60))}
  ${sup ? `${A('left:72px;top:1080px;width:120px;height:1px;background:var(--iv)','')}
  ${A('left:72px;top:1104px;width:880px;font-size:42px;line-height:1.2;color:var(--iv)', `* ${e(sup)}`, 's', fitv(110,26))}` : ''}
  ${leFolio(leNo(d,'twist'), 'Plot Twist', true)}`; },

 (d,c) => { const [w1,w2] = c.wrap.headline.split(' & ');
   const rows = [['Books completed', n(d.completed)], d.goal && ['Reading goal', `${n(d.goalPct)}%<span style="font-size:.55em"> of ${n(d.goal)}</span>`], d.pages > 0 && ['Pages read', n(d.pages)],
     d.audio && ['Audiobook content', `${d.audio.num}<span style="font-size:.55em"> ${d.audio.unit}</span>`], d.listen && ['Time spent listening', `${d.listen.num}<span style="font-size:.55em"> ${d.listen.unit}</span>`],
     d.rating.average!==null && ['Average rating', `${rating(d.rating.average)}<span style="font-size:.55em"> / ${d.rating.scale}</span>`], d.rating.fiveStar!==null && ['Five-star reads', n(d.rating.fiveStar)]].filter(Boolean), many = rows.length + (d.favoriteBook ? 2 : 0) > 5;
   return `
  ${A('left:560px;top:-60px;font-size:780px;color:var(--bur);line-height:1', '<i>&amp;</i>', 's')}
  ${A('left:72px;top:120px;font-size:190px;letter-spacing:-.03em', e(w1), 's')}
  ${A(`left:72px;top:${many ? 400 : 520}px;font-size:190px;letter-spacing:-.03em`, `<i>${e(w2)}</i>`, 's')}
  ${A(`left:72px;top:${many ? 624 : 742}px`, e(c.wrap.figures(d)), 'k')}
  ${A(`left:72px;top:${many ? 682 : 800}px;width:936px`, rows.map(([l,v])=>`<div class="row" style="padding:9px 0 5px;justify-content:space-between"><span class="s" style="flex:none;font-size:40px">${l}</span><span class="s" style="font-size:52px;text-align:right">${v}</span></div>`).join('') + (d.favoriteBook ? `<div class="row" style="padding:9px 0 5px;display:block"><span class="s" style="font-size:40px">Favorite</span><div class="s"${fitv(110,30)} style="font-size:48px;line-height:1.08;margin-top:4px"><i>${e(d.favoriteBook)}</i></div></div>` : '') + '<div class="row"></div>', '', box(936, many ? 468 : 350,'top right'))}
  ${A('left:72px;top:1172px;font-size:42px', `<i>${e(c.wrap.close)}</i>`, 's')}
  ${leFolio(leNo(d,'wrap'), 'Colophon')}`; }
];
