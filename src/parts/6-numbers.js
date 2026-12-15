
/* ---------- 04 BY THE NUMBERS — the statistics are the artwork ---------- */
function unitGrid(count, goal, W, H){
  const total = Math.max(goal||0, count);
  if (!total) return null;
  const step = unitStep(total, 120), k = Math.ceil(total/step);
  let best = {s:0, cols:1};
  for (let cols = 1; cols <= k; cols++) { const rows = Math.ceil(k/cols), s = Math.min(W/cols, H/rows); if (s > best.s) best = {s, cols}; }
  const cell = Math.min(46, best.s), dot = cell * .7;
  const html = range(k).map(i=>{ const v = i*step, read = v < count, over = goal && v >= goal;
    return `<i style="width:${dot}px;height:${dot}px;border-radius:50%;${read ? `background:${over?'var(--or)':'var(--ch)'}` : 'box-shadow:inset 0 0 0 3px var(--ch)'}"></i>`; }).join('');
  return {html:`<div style="display:grid;grid-template-columns:repeat(${best.cols},${dot}px);gap:${cell-dot}px">${html}</div>`, caption: step > 1 ? `One dot, ${step} books.` : 'One dot, one book.'};
}
const BN_FMT = {physical:['#1D1E21','#F1EFEA'], ebook:['transparent','#1D1E21'], audio:['#FF5B1F','#1D1E21'], mixed:['#8E8D88','#F1EFEA'], rest:['transparent','#8E8D88']};
const fmtBar = d => { const F = formatRows(d);
  return `<div style="display:flex;height:64px;gap:4px">${F.map(f=>`<i style="flex:${f.count};background:${BN_FMT[f.id][0]};${f.id==='ebook'?'box-shadow:inset 0 0 0 3px #1D1E21':''}${f.id==='rest'?'box-shadow:inset 0 0 0 3px #8E8D88;background-image:repeating-linear-gradient(135deg,transparent 0 10px,rgba(142,141,136,.45) 10px 13px)':''}"></i>`).join('')}</div>
    ${F.every(f=>f.count/F.reduce((a,x)=>a+x.count,0)*936 >= 190)
      ? `<div style="display:flex;gap:4px;margin-top:14px">${F.map(f=>`<div style="flex:${f.count};min-width:0;${f.id==='rest'?'color:#6E6D68':''}"><div style="font-size:38px;font-weight:800">${n(f.count)}</div><div class="m" style="font-size:22px">${e(f.id==='rest' ? 'Not specified' : f.label)} · ${pct(f.pct)}</div></div>`).join('')}</div>`
      : `<div style="display:flex;flex-wrap:wrap;gap:10px 28px;margin-top:16px">${F.map(f=>`<div style="display:flex;align-items:baseline;gap:10px"><b style="width:18px;height:18px;flex:none;align-self:center;background:${BN_FMT[f.id][0]};box-shadow:inset 0 0 0 2px ${f.id==='rest'?'#8E8D88':'#1D1E21'}"></b><span style="font-size:34px;font-weight:800">${n(f.count)}</span><span class="m" style="font-size:22px">${e(f.id==='rest' ? 'Not specified' : f.label)} · ${pct(f.pct)}</span></div>`).join('')}</div>`}`; };
const NUMBERS = [
 (d,c) => { const cols = [d.who && ['Reader', d.reader.name || d.reader.handle], ['Period', d.period.kind === 'month' ? d.period.label : d.period.short], ['Edition', d.period.recapName]].filter(Boolean);
   return `
  <div class="bg" style="background:var(--co);background-image:repeating-linear-gradient(90deg,rgba(255,255,255,.1) 0 1px,transparent 1px 156px);background-position:72px 0"></div>
  ${A('left:56px;top:70px;font-size:540px;color:var(--off)', e(d.period.big), 'n', d.period.big.length > 4 ? fit(950,200) : '')}
  ${d.period.sub ? A('left:72px;top:40px;color:var(--off)', e(d.period.sub), 'm', d.period.kind === 'month' ? '' : fit(930,16)) : ''}
  ${A('left:852px;top:640px;width:156px;height:220px;background:var(--or);clip-path:polygon(0 0,100% 0,100% 100%,50% 76%,0 100%)', '')}
  <div class="hr" style="top:600px;color:var(--off)"></div>
  ${A('left:72px;top:640px;width:740px;font-size:100px;font-weight:800;line-height:.98;letter-spacing:-.025em;color:var(--off)', e(c.cover.headline(d)), '', fitv(400,60))}
  <div class="hr" style="top:1080px;color:rgba(241,239,234,.5);height:1px"></div>
  ${A(`left:72px;top:1104px;width:936px;display:grid;grid-template-columns:repeat(${cols.length},1fr);gap:16px;color:var(--off)`, cols.map(([l,v])=>`<div><div class="m" style="opacity:.8">${l}</div><div${fit(Math.floor((936-16*(cols.length-1))/cols.length)-6,24)} style="font-size:40px;font-weight:600;margin-top:8px;line-height:1.08">${e(v)}</div></div>`).join(''), '', box(936,140))}
  ${A('left:72px;top:1262px;font-size:30px;font-weight:800;color:var(--off)', e(c.brand))}
  ${A('right:72px;top:1266px;color:var(--off)', e(d.reader.name && d.reader.handle ? d.reader.handle : c.cover.tagline(d)), 'm')}`; },

 (d,c) => { const g = unitGrid(d.completed, d.goal, 292, 330), note = c.count.note(d), max = d.goal ? Math.max(d.goal, d.completed) * 1.08 : 1;
   const line = !d.goal ? '' : d.overGoal > 0 ? `of the ${d.period.adj ? d.period.adj + ' ' : ''}goal. ${n(d.overGoal)} ${books(d.overGoal)} past the line.` : d.overGoal === 0 ? 'Reading goal complete. Exactly on the line.' : `of the ${d.period.adj ? d.period.adj + ' ' : ''}goal. ${n(d.remaining)} ${books(d.remaining)} to go.`;
   const lower = d.goal ? `
  ${A('left:72px;top:820px;width:936px', `
    <div style="position:relative;height:70px;background:var(--lg)">
      <div style="position:absolute;left:0;top:0;bottom:0;width:${Math.min(d.completed,d.goal)/max*100}%;background:var(--ch)"></div>
      ${d.overGoal>0?`<div style="position:absolute;left:${d.goal/max*100}%;top:0;bottom:0;width:${d.overGoal/max*100}%;background:var(--or)"></div>`:''}
      <div style="position:absolute;left:${d.goal/max*100}%;top:-18px;bottom:-18px;width:3px;background:var(--ch)"></div></div>
    <div style="position:relative;height:40px;margin-top:22px">${d.goal/max > .16 ? '<span class="m" style="position:absolute;left:0">0</span>' : ''}<span class="m" style="position:absolute;left:${d.goal/max*100}%;transform:translateX(-50%);white-space:nowrap">Goal ${n(d.goal)}</span></div>`)}
  ${A('left:72px;top:950px;font-size:220px;color:var(--or)', n(d.goalPct) + '%', 'n', fit(470,120))}
  ${A('left:570px;top:990px;width:438px;font-size:36px;font-weight:600;line-height:1.15', e(line), '', fitv(170,24))}`
    : d.formats.length ? A('left:72px;top:820px;width:936px', `<div class="m" style="margin-bottom:16px">By format${d.formatsComplete ? '' : ' (partial)'}</div>${fmtBar(d)}`)
    : A('left:72px;top:830px;width:936px', `<div class="m">Period</div><div style="font-size:84px;font-weight:800;letter-spacing:-.02em;line-height:1;margin-top:16px"${fit(936,48)}>${e(d.period.label)}</div>`);
   return `
  <div class="bg" style="background:var(--off)"></div>
  ${A(`left:46px;bottom:800px;font-size:640px`, n(d.completed), 'n', fit(g ? 640 : 936,200))}
  ${g ? A('left:716px;top:96px', g.html, '', box(292,330)) + A('left:716px;top:450px;width:292px', g.caption, 'm') : ''}
  <div class="hr" style="top:610px"></div>
  ${A('left:72px;top:632px;font-size:84px;font-weight:800;letter-spacing:-.02em', `${cap(books(d.completed))} completed.`)}
  ${lower}
  <div class="hr" style="top:1196px;height:1px"></div>
  ${A('left:72px;top:1222px;width:936px', e(note || [c.brand, d.who, d.period.short].filter(Boolean).join(' / ')), 'm', fit(936,18))}`; },

 (d,c) => { const F = formatRows(d), tot = F.reduce((a,f)=>a+f.count,0) || 1, gap = 8, avail = 936 - gap*Math.max(0,F.length-1);
   const ws = F.map(f=>f.count/tot*avail), xs = ws.map((_,i)=>72 + ws.slice(0,i).reduce((a,b)=>a+b,0) + gap*i);
   const P = d.pages > 0, S = audioSide(d), L = listenLine(d), note = c.pages.note(d);
   const idx = id => F.findIndex(f=>f.id===id);
   const pageIds = F.filter(f=>f.id==='physical'||f.id==='ebook');
   const pageSpan = pageIds.reduce((a,f)=>a+ws[idx(f.id)],0) + gap*Math.max(0,pageIds.length-1);
   const pageX = pageIds.length ? xs[idx(pageIds[0].id)] : 72;
   const audSpan = idx('audio') >= 0 ? ws[idx('audio')] : 0, audX = idx('audio') >= 0 ? xs[idx('audio')] : 0;
   const aligned = P && S && d.audio && pageSpan >= 330 && audSpan >= 260 && audX > pageX;
   const pageTag = d.formats.length ? `On the page · ${n(d.onPage)} ${books(d.onPage)}` : 'Physical and digital';
   const audTag = S ? (d.audio ? `Audiobook content${d.formats.length ? ` · ${n(d.inEar)} ${books(d.inEar)}` : ''}` : 'Actual listening time') : '';
   const stat = (x, w, tag, num, unit, col, extra) => A(`left:${x}px;top:170px;width:${w}px;color:var(--off)`, `<div class="m" style="opacity:.85"${fit(w,16)}>${tag}</div><div class="n"${fit(w,60)} style="font-size:170px;margin-top:26px;color:${col}">${num}</div><div style="font-size:42px;font-weight:700;margin-top:14px">${unit}</div>${extra ? `<div class="m" style="margin-top:10px"${fit(w,15)}>${extra}</div>` : ''}`);
   const big = F.length ? 150 : 210;
   const stacked = (tag, num, unit, col) => `<div style="display:flex;align-items:baseline;gap:22px;color:var(--off)"><span class="n"${fit(F.length?620:640,60)} style="font-size:${big}px;color:${col}">${num}</span><span><span style="font-size:42px;font-weight:700;display:block">${unit}</span><span class="m" style="opacity:.85">${tag}</span></span></div>`;
   const stack = [P && stacked(pageTag, n(d.pages), pl(d.pages,'page','pages'), 'var(--off)'), S && stacked(audTag, S.v.num, S.v.unit, 'var(--or)'), L && stacked('Actual listening time', d.listen.num, d.listen.unit, 'var(--off)')].filter(Boolean);
   const sTop = 170, sBottom = F.length ? 480 : (note ? 1100 : 1220);
   return `
  <div class="bg" style="background:var(--co)"></div>
  ${A('left:72px;top:70px;color:var(--off)', e(c.pages.title), 'm')}
  <div class="hr" style="top:120px;color:var(--off)"></div>
  ${aligned ? stat(pageX, pageSpan, pageTag, n(d.pages), pl(d.pages,'page','pages'), 'var(--off)') + stat(audX, Math.max(audSpan, 1008-audX), audTag, d.audio.num, d.audio.unit, 'var(--or)', L ? `+ ${d.listen.num} ${d.listen.unit} of actual listening` : '')
    : stack.length ? A(`left:72px;top:${sTop}px;width:936px;height:${sBottom-sTop}px;display:flex;flex-direction:column;justify-content:${F.length ? 'flex-start' : 'center'};gap:${F.length ? 20 : 56}px`, stack.join(''), '', box(936, sBottom-sTop)) : ''}
  ${F.map((f,i)=>{ const [bg,ink] = BN_FMT[f.id], w = Math.max(20, ws[i]-48); return A(`left:${xs[i]}px;top:${aligned || stack.length ? 510 : 200}px;width:${ws[i]}px;height:${aligned || stack.length ? 580 : 890}px;background:${bg};${f.id==='ebook'?'box-shadow:inset 0 0 0 4px #F1EFEA;':''}${f.id==='rest'?'box-shadow:inset 0 0 0 3px rgba(241,239,234,.6);background-image:repeating-linear-gradient(135deg,transparent 0 12px,rgba(241,239,234,.14) 12px 15px);':''}color:${f.id==='rest'||f.id==='ebook'?'#F1EFEA':ink};padding:${ws[i] < 90 ? 10 : 24}px;display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden`,
      ws[i] < 60 ? '' : `<div class="n"${fit(w,40)} style="font-size:120px">${n(f.count)}</div><div class="m"${fit(w,15)} style="margin-top:12px">${e(f.id==='rest' ? 'Not specified' : cap(pl(f.count,f.one,f.many)))}</div><div class="m"${fit(w,15)} style="opacity:.8">${pct(f.pct)}</div>`); }).join('')}
  ${F.some((f,i)=>ws[i] < 60) ? A('left:72px;top:1098px;width:936px;color:var(--off);opacity:.9;font-size:22px', F.filter((f,i)=>ws[i] < 60).map(f=>`${f.id==='rest'?'Not specified':f.label}: ${n(f.count)} (${pct(f.pct)})`).join(' · '), 'm', fit(936,15)) : ''}
  ${note ? A('left:72px;top:1130px;width:936px;font-size:44px;font-weight:700;line-height:1.08;letter-spacing:-.015em;color:var(--off)', e(note), '', fitv(100,26)) : ''}
  ${A('left:72px;top:1276px;color:var(--off);opacity:.85', [c.brand, d.who, d.period.short].filter(Boolean).map(e).join(' / '), 'm', fit(936,16))}`; },

 (d,c) => { const cols = ['#FF5B1F','#1E44C8','#1D1E21','#8E8D88','#B9B6AE','#5E5D58'], inks = ['#1D1E21','#F1EFEA','#F1EFEA','#1D1E21','#1D1E21','#F1EFEA'], G = genreRows(d), au = d.topAuthor, note = c.type.note(d), lone = !G.length && d.top;
   const N = G.reduce((a,g)=>a+g.count,0) || 1, top = 240, HH = 540, gp = 4, avail = HH - gp*Math.max(0,G.length-1);
   let y = top, ly = 0; const bands = [], labels = [];
   G.forEach((g,i)=>{ const h = g.count/N*avail, rest = g.kind === 'rest', bg = rest ? 'transparent' : cols[Math.min(i, cols.length-1)], ink = rest ? '#1D1E21' : inks[Math.min(i, inks.length-1)];
     bands.push(A(`left:72px;top:${y}px;width:570px;height:${h}px;background:${bg};${rest?'box-shadow:inset 0 0 0 3px #8E8D88;background-image:repeating-linear-gradient(135deg,transparent 0 10px,rgba(142,141,136,.4) 10px 13px);':''}color:${ink};padding:0 22px;display:flex;align-items:center;overflow:hidden`, i===0 && g.kind === 'genre' && h >= 110 ? `<span class="n"${fit(520,50)} style="font-size:${Math.min(150,h*.78)}px">${pct(g.pct)}</span>` : ''));
     const want = y + h/2 - 20, at = Math.max(want, ly); ly = at + 46;
     labels.push(A(`left:672px;top:${at}px;width:336px;display:flex;align-items:baseline;gap:12px`, `<b style="width:18px;height:18px;flex:none;background:${bg};box-shadow:inset 0 0 0 ${rest?2:1}px ${rest?'#8E8D88':'rgba(0,0,0,.2)'}"></b><span${fit(230,22)} style="font-size:28px;font-weight:${g.hero && g.kind==='genre'?800:500}">${e(g.label)}</span><span class="n" style="font-size:46px;margin-left:auto">${n(g.count)}</span>`)); y += h + gp; });
   const at = G.length ? Math.max(846, ly + 60) : lone ? 760 : 250, cellsPer = d.completed <= 60;
   return `
  <div class="bg" style="background:var(--off)"></div>
  ${A('left:72px;top:64px;font-size:132px', e(c.type.headline), 'n', fit(936,70))}
  <div class="hr" style="top:200px"></div>
  ${bands.join('')}${labels.join('')}
  ${lone ? A('left:72px;top:250px;width:936px', `<div class="m">${e(topKind(d))}</div><div class="n"${fit(936,70)} style="font-size:240px;margin-top:24px;color:var(--or)">${e(topText(d))}</div>${d.top.count !== null ? `<div style="height:44px;background:var(--lg);margin-top:34px"><div style="height:100%;width:${d.top.pct}%;background:var(--or)"></div></div><div class="m" style="margin-top:12px">${n(d.top.count)} of ${n(d.completed)} ${books(d.completed)} · ${pct(d.top.pct)}</div>` : ''}`) : ''}
  ${au ? `<div class="hr" style="top:${Math.min(at, 870)-24}px"></div>
  ${A(`left:72px;top:${Math.min(at, 870)}px;width:936px`, `<div class="m">${e(c.type.author)}</div><div class="n"${fit(936,48)} style="font-size:${G.length||lone?96:150}px;margin-top:14px;line-height:.9">${e(au.name)}</div>
     ${au.count ? `<div style="margin-top:22px">${cellsPer ? `<div style="display:flex;gap:4px">${range(d.completed).map(i=>`<i style="flex:1;height:44px;background:${i<au.count?'var(--or)':'var(--lg)'}"></i>`).join('')}</div>` : `<div style="height:44px;background:var(--lg)"><div style="height:100%;width:${au.count/d.completed*100}%;background:var(--or)"></div></div>`}
     <div class="m" style="margin-top:12px">${n(au.count)} of ${n(d.completed)} ${books(d.completed)} · ${pct(au.pct)}</div></div>` : ''}`, '', box(936, 1190-Math.min(at, 870)))}` : ''}
  ${note ? A('left:72px;top:1222px;font-size:42px;font-weight:700;letter-spacing:-.01em', e(note), '', fit(936,26)) : ''}`; },

 (d,c) => { const ins = d.insight, {a,m,b} = twistParts(ins), sup = ins.support, ev = ins.evidence;
   const body = m ? `${e(a)} <span style="color:var(--or)">${e(m)}</span> ${e(b)}` : e(ins.headline);
   const showEv = !!ev && has(ev.part) && has(ev.whole) && ev.whole > 0 && ev.part >= 0;
   let evHTML = '';
   if (showEv) { const {part, whole} = ev, over = part > whole, tot = Math.max(part, whole), p = Math.round(part / whole * 100);
     const bar = over ? `<div style="position:relative;height:90px;background:#3A3B40"><div style="position:absolute;left:0;top:0;bottom:0;width:${whole/tot*100}%;background:var(--off)"></div><div style="position:absolute;left:calc(${whole/tot*100}% + 4px);top:0;bottom:0;right:0;background:var(--or)"></div></div>`
       : whole <= 60 ? `<div style="display:flex;gap:4px">${range(whole).map(i=>`<i style="flex:1;height:90px;background:${i<part?'var(--or)':'#3A3B40'}"></i>`).join('')}</div>`
       : `<div style="height:90px;background:#3A3B40"><div style="height:100%;width:${part/whole*100}%;background:var(--or)"></div></div>`;
     evHTML = `${ev.caption ? A('left:72px;top:830px;color:var(--off);opacity:.8', e(ev.caption), 'm', fit(936,16)) : ''}
  ${A('left:72px;top:880px;width:936px', bar + `<div class="m" style="width:max(${over ? 100 : Math.min(100, part/whole*100)}%,420px);border-top:3px solid var(--or);margin-top:14px;padding-top:10px;color:var(--or)"><span${fit(936,15)}>${e(ev.label || '')} · ${p}%</span></div>`)}`; }
   return `
  <div class="bg" style="background:var(--ch)"></div>
  ${A('left:72px;top:70px;color:var(--or)', `Finding — ${e(c.twist.feature)}`, 'm')}
  ${A('left:72px;top:116px;font-size:38px;font-weight:500;color:var(--off)', e(ins.kicker || `Observed over ${d.period.label}`), '', fit(936,24))}
  <div class="hr" style="top:190px;color:var(--off)"></div>
  ${A(`left:72px;top:250px;width:936px;font-size:150px;white-space:normal;line-height:.9;color:var(--off)`, body, 'n', fitv(showEv ? 540 : sup ? 760 : 900,56))}
  ${evHTML}
  ${sup ? `<div class="hr" style="top:1060px;color:var(--or);height:3px;right:auto;width:160px"></div>
  ${A('left:72px;top:1090px;width:900px;font-size:48px;font-weight:600;line-height:1.15;color:var(--off)', e(sup), '', fitv(150,28))}` : ''}
  ${A('left:72px;top:1276px;color:var(--gr)', [c.brand, d.who].filter(Boolean).map(e).join(' / '), 'm', fit(936,16))}`; },

 (d,c) => { const hd = c.wrap.headline.split(' & ');
   const items = [d.rating.average!==null && {big:rating(d.rating.average), sz:128, extra:`<div style="height:16px;background:var(--lg);margin:22px 0 14px"><div style="height:100%;width:${d.rating.average/d.rating.scale*100}%;background:var(--or)"></div></div>`, lab:`average rating / ${d.rating.scale}`},
     d.goal && {big:`${n(d.goalPct)}%`, sz:112, lab:`of the ${n(d.goal)}-book goal`},
     d.pages > 0 && {big:n(d.pages), sz:112, lab:pl(d.pages,'page read','pages read')},
     d.audio && {big:d.audio.num, sz:112, lab:`${d.audio.unit} of audiobooks`},
     d.listen && {big:d.listen.num, sz:112, lab:`${d.listen.unit} spent listening`},
     d.rating.fiveStar!==null && {big:n(d.rating.fiveStar), sz:112, sq:d.rating.fiveStar, lab:pl(d.rating.fiveStar,'five-star read','five-star reads')}].filter(Boolean);
   const cell = (it, i) => `<div style="border-top:3px solid var(--ch);padding-top:18px;${i>0?'margin-top:46px':''}"><div style="display:flex;align-items:flex-end;gap:14px"><span class="n"${fit(it.sq&&it.sq<=25?160:290,48)} style="font-size:${it.sz}px">${it.big}</span>${it.sq && it.sq<=25 ? `<span style="display:grid;grid-template-columns:repeat(5,14px);gap:5px;padding-bottom:6px">${range(it.sq).map(()=>'<i style="width:14px;height:14px;background:var(--or)"></i>').join('')}</span>`:''}</div>${it.extra||''}<div class="m" style="margin-top:18px">${it.lab}</div></div>`;
   const fav = d.favoriteBook ? `<div style="grid-column:1/-1;border-top:3px solid var(--ch);padding-top:18px;margin-top:46px"><div class="m">Favorite book</div><div${fit(936,30)} style="font-size:56px;font-weight:700;letter-spacing:-.02em;margin-top:10px;line-height:1.05">${e(d.favoriteBook)}</div></div>` : '';
   return `
  <div class="bg" style="background:var(--off)"></div>
  ${A('left:66px;top:60px;font-size:190px', `${e(hd[0])} <span style="color:var(--or)">&amp;</span><br>${e(hd[1])}`, 'n')}
  ${A('left:72px;top:500px;width:936px;display:grid;grid-template-columns:repeat(3,1fr);column-gap:18px', `
     <div style="grid-column:span 2;border-top:3px solid var(--ch);padding-top:18px;height:330px"><div class="n"${fit(600,120)} style="font-size:250px;color:var(--co)">${n(d.completed)}</div><div class="m" style="margin-top:18px">${books(d.completed)} completed</div></div>
     ${items.map((it,i)=>cell(it, i===0?0:1)).join('')}${fav}`, '', box(936,620))}
  ${A('left:0;right:0;top:1150px;height:200px;background:var(--co);color:var(--off);padding:44px 72px;display:flex;justify-content:space-between;align-items:flex-start;gap:24px', `<div style="font-size:52px;font-weight:700;letter-spacing:-.015em;width:640px;line-height:1.05">${e(c.wrap.close)}</div><div class="m" style="text-align:right">${e(c.brand)}<br>${e(d.period.short)}${d.reader.handle ? `<br>${e(d.reader.handle)}` : ''}</div>`)}`; }
];

const SYSTEMS = [
  {id:'remix', slug:'remix', name:'The Remix', mood:'A cultural campaign', cls:'rx', slides:REMIX},
  {id:'literary', slug:'literary-edit', name:'The Literary Edit', mood:'An independent publication', cls:'le', slides:LITERARY},
  {id:'library', slug:'library-club', name:'The Library Club', mood:'A personal reading archive', cls:'lc', slides:LIBRARY},
  {id:'numbers', slug:'by-the-numbers', name:'By the Numbers', mood:'Modernist information design', cls:'bn', slides:NUMBERS}
];
const SYS_FONTS = {remix:['Anton','Familjen Grotesk'], literary:['Instrument Serif','Instrument Sans'], library:['Courier Prime','Caveat','Libre Caslon Text'], numbers:['Archivo','IBM Plex Mono']};
const DECK_OF = d => d.deck || SLIDES.filter(s=>s.ok(d)).map(s=>s.id);
