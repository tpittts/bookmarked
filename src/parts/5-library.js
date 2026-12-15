
/* ---------- 03 THE LIBRARY CLUB — the reader's archive, one document per slide ---------- */
function tally(count, W, H){
  const step = count > 150 ? unitStep(count, 150) : 1, marks = Math.ceil(count/step), g = Math.ceil(marks/5);
  if (!g) return {svg:'', step:1};
  let best = {s:0, per:1};
  for (let per = 1; per <= g; per++) { const s = Math.min(1.1, W/(per*124), H/(Math.ceil(g/per)*128)); if (s > best.s) best = {s, per}; }
  const {s, per} = best, r = seeded(42); let p = '';
  range(g).forEach(k=>{ const x0 = (k%per)*124 + 12, y0 = Math.floor(k/per)*128 + 10, m = Math.min(5, marks-k*5);
    range(Math.min(m,4)).forEach(j=>{ const x = x0 + j*20 + (r()-.5)*4; p += `<path d="M${x} ${y0+r()*6} L${x+(r()-.5)*7} ${y0+96+r()*6}"/>`; });
    if (m === 5) p += `<path d="M${x0-10} ${y0+78} L${x0+80} ${y0+20+r()*8}"/>`; });
  const w = per*124, h = Math.ceil(g/per)*128;
  return {svg:`<svg width="${w*s}" height="${h*s}" viewBox="0 0 ${w} ${h}" style="display:block" fill="none" stroke="#24345A" stroke-width="7" stroke-linecap="round">${p}</svg>`, step};
}
const LIBRARY = [
 (d,c) => { const L = chunk(c.cover.headline(d),[2,1,2]); return `
  <div class="bg paper" style="background-color:var(--fo);background-blend-mode:multiply"></div>
  ${A('left:120px;top:150px;width:840px;height:920px;padding:34px', `
    <div style="height:100%;border:3px solid var(--na);outline:1px solid var(--na);outline-offset:-12px;display:flex;flex-direction:column;align-items:center;padding:70px 60px 60px;text-align:center">
      <div class="c" style="font-size:32px;letter-spacing:.32em;color:var(--to)">EX LIBRIS</div>
      <div style="margin:26px 0 30px">${ribbon('#A84722',22,48)}</div>
      <div class="c" style="font-size:94px;line-height:1.04;font-style:italic;color:var(--fo);${d.who ? '' : 'margin:auto 0'}">${L.map(l=>`<div${fit(640,60)} style="margin:0 auto">${e(l)}</div>`).join('')}</div>
      ${d.who ? `<div style="font-size:26px;margin-top:auto;color:var(--dk)">this record belongs to</div>
      <div style="border-bottom:2px solid var(--na);width:100%;padding:6px 0 4px"><div class="h"${fit(640,52)} style="font-size:104px;color:var(--na);margin:0 auto">${e(d.reader.name || d.reader.handle)}</div></div>
      ${d.reader.name && d.reader.handle ? `<div style="font-size:26px;margin-top:12px;color:var(--dk)">${e(d.reader.handle)}</div>` : ''}` : ''}
    </div>`, 'card')}
  ${A('left:640px;top:96px;transform:rotate(-6deg);font-size:30px;background:var(--card);text-align:center;line-height:1.15', `<div${fit(330,18)} style="margin:0 auto;font-size:40px">${e(d.period.tag)}</div><div style="font-size:22px">Reading recap</div>`, 'stamp')}
  ${A('left:120px;top:1150px;font-size:66px;color:var(--cr);transform:rotate(-2deg)', e(c.cover.tagline(d)), 'h')}
  ${A('left:120px;top:1260px;font-size:27px;font-weight:700;color:var(--cr)', e(c.brand))}
  ${A('right:120px;top:1262px;font-size:26px;color:var(--cr)', 'Library Club')}`; },

 (d,c) => { const note = c.count.note(d), t = tally(d.completed, 780, d.completed > 150 ? 250 : 300);
   const leads = [d.goal && ['GOAL', n(d.goal)], ['READ', n(d.completed)], d.goal && ['OF GOAL', n(d.goalPct)+'%']].filter(Boolean);
   const aside = d.goal ? (d.overGoal > 0 ? `+${n(d.overGoal)} over goal!` : d.overGoal < 0 ? `${n(d.remaining)} to go` : 'goal complete!') : '';
   return `
  <div class="bg paper"></div>
  ${A('left:100px;top:110px;width:880px;height:1040px;background-image:repeating-linear-gradient(transparent 0 63px,rgba(36,52,90,.28) 63px 65px);background-position:0 150px', `
    <div style="padding:40px 50px 0;display:flex;justify-content:space-between;font-weight:700;font-size:30px"><span>BORROWING RECORD</span><span>${e(d.period.short.toUpperCase())}</span></div>
    ${d.who ? `<div style="padding:8px 50px 0;font-size:27px;color:var(--dk)"><span${fit(760,18)}>Borrower: ${e(d.who)}</span></div>` : ''}
    <div style="position:absolute;left:150px;top:0;bottom:0;width:2px;background:rgba(168,71,34,.45)"></div>
    <div style="position:absolute;left:60px;top:224px">${t.svg}${t.step>1?`<div class="h" style="font-size:40px;color:var(--na);margin-top:6px">each mark = ${t.step} books</div>`:''}</div>
    <div style="position:absolute;left:60px;top:${leads.length>1?560:640}px;width:350px;font-size:32px;line-height:2.1">${leads.map(([k,v])=>`<div class="lead">${k} <i></i> ${v}</div>`).join('')}</div>
    <div class="stamp" style="position:absolute;left:470px;top:520px;transform:rotate(-7deg);text-align:center;padding:4px 30px 18px"><div${fit(380,120)} style="font-size:330px;line-height:.95;letter-spacing:-.04em;margin:0 auto">${n(d.completed)}</div><div style="font-size:36px">${books(d.completed)} completed</div></div>
    ${note ? `<div class="h" style="position:absolute;left:60px;top:924px;width:780px;font-size:58px;color:var(--na);transform:rotate(-1.5deg)">${e(note)}</div>` : ''}`, 'card')}
  ${A('left:100px;top:1236px;font-size:26px;color:var(--dk)', `${e(c.brand)} Library Club`)}
  ${aside ? A('right:100px;top:1218px;font-size:50px;color:var(--ru);transform:rotate(-3deg)', e(aside), 'h') : ''}`; },

 (d,c) => { const note = c.pages.note(d), P = d.pages > 0, F = formatRows(d), max = Math.max(1, ...F.map(f=>f.count));
   const boxes = [P && ['PAGES READ', n(d.pages), 'print + ebook'], d.audio && ['AUDIOBOOK CONTENT', d.audio.short, 'total running time'], d.listen && ['LISTENING TIME', d.listen.short, 'time actually spent']].filter(Boolean);
   const tw = boxes.length ? Math.floor((812 - 16*(boxes.length-1)) / boxes.length) : 0;
   const total = ([head, num, sub]) => `<div style="border:4px solid var(--na);padding:22px ${boxes.length>2?18:26}px;width:${tw}px;color:var(--na)"><div style="font-weight:700;font-size:${boxes.length>2?22:26}px">${head}</div><div${fit(tw-(boxes.length>2?44:60),40)} style="font-weight:700;font-size:${boxes.length>2?92:118}px;line-height:1.1;letter-spacing:-.04em;margin-top:16px">${num}</div><div style="font-size:${boxes.length>2?22:26}px;margin-top:6px;color:var(--dk)">${sub}</div></div>`;
   const rp = F.length > 3 ? 16 : 24;
   return `
  <div class="bg paper" style="background-color:var(--na);background-blend-mode:multiply"></div>
  ${A('left:70px;top:76px;width:940px;height:1194px;padding:54px 64px', `
    <div style="display:flex;justify-content:space-between;align-items:baseline"><div style="font-weight:700;font-size:46px;letter-spacing:.02em">CIRCULATION REPORT</div>${ribbon('#A84722',20,44)}</div>
    <div style="font-size:27px;color:var(--dk);margin-top:12px;line-height:1.5">${d.who ? `<div${fit(800,18)}>Borrower: ${e(d.who)}</div>` : ''}<div>Period: ${e(d.period.label)}</div></div>
    <div style="border-top:3px double var(--dk);border-bottom:1px solid var(--dk);height:7px;margin:26px 0 18px"></div>
    <div data-box="812,${note ? 820 : 900}">
    ${F.length ? `<div style="display:grid;grid-template-columns:300px 110px 1fr;font-weight:700;font-size:24px;color:var(--dk);padding-bottom:10px"><span>FORMAT</span><span style="text-align:right">ITEMS</span><span style="padding-left:34px">${d.formatsComplete ? 'SHARE' : ''}</span></div>
    ${F.map(f=>`<div style="display:grid;grid-template-columns:300px 110px 1fr;align-items:center;font-size:${F.length > 3 ? 34 : 38}px;padding:${rp}px 0;border-top:1px dashed rgba(35,30,25,.35);${f.kind==='rest'?'color:var(--dk)':''}"><span${fit(290,22)}>${e(f.kind==='rest' ? 'NOT SPECIFIED' : f.label.toUpperCase())}</span><b style="text-align:right">${n(f.count)}</b><span style="padding-left:34px;display:flex;align-items:center;gap:14px"><i style="display:block;height:24px;width:${Math.max(4,f.count/max*70)}%;background:${f.kind==='rest'?'transparent;border:2px dashed var(--na)':'var(--na)'}"></i><span style="font-size:24px">${pct(f.pct)}</span></span></div>`).join('')}` : ''}
    ${boxes.length ? `<div style="display:flex;gap:16px;margin-top:${F.length ? 64 : 30}px">${boxes.map(total).join('')}</div>` : ''}
    ${note ? `<div class="h" style="font-size:66px;color:var(--ru);margin-top:60px;transform:rotate(-1.5deg);width:800px">${e(note)}</div>` : ''}
    </div>
    <div style="position:absolute;left:64px;right:64px;bottom:40px;display:flex;justify-content:space-between;font-size:24px;color:var(--dk)"><span>${e(c.brand)} Library Club</span><span>${e(c.pages.title)}</span></div>`, 'card')}`; },

 (d,c) => { const r = seeded(7), cols = ['#A84722','#24345A','#2F4A3A','#6B4A2B','#7E8470','#9A7B5B'], G = genreRows(d), au = d.topAuthor, note = c.type.note(d), lone = !G.length && d.top;
   const colOf = (g,i) => g.kind === 'rest' ? '#CDBF9F' : cols[Math.min(i, cols.length-1)];
   const unit = unitStep(G.reduce((a,g)=>a+g.count,0), 160), N = G.reduce((a,g)=>a+Math.ceil(g.count/unit),0), avail = 900 - (G.length-1)*12, sw = Math.max(3, Math.min(N < 12 ? 40 : 19, avail/Math.max(1,N) - 2)), gp = sw < 6 ? 1 : 2;
   let x = 0, spines = '';
   G.forEach((g,gi)=>{ range(Math.ceil(g.count/unit)).forEach(()=>{ const h = 220 + r()*100; spines += `<i style="position:absolute;left:${x}px;bottom:0;width:${sw}px;height:${h}px;background:${colOf(g,gi)};${sw>10 && g.kind!=='rest'?'background-image:linear-gradient(transparent 22px,rgba(248,241,223,.55) 22px 25px,transparent 25px 32px,rgba(248,241,223,.55) 32px 35px,transparent 35px);':''}${g.kind==='rest'?'outline:1px dashed rgba(58,48,40,.5);outline-offset:-1px;':''}border-radius:1px 1px 0 0"></i>`; x += sw + gp; }); x += 12; });
   const card = (head, name, sub, big) => `<div style="font-size:24px;font-weight:700;color:var(--dk)">${head}</div><div class="h"${fit(big?540:330,40)} style="font-size:${big?110:68}px;color:var(--na);margin:10px 0 8px">${e(name)}</div>${sub ? `<div style="font-weight:700;font-size:30px">${sub}</div>` : ''}`;
   const auSub = au && au.count ? `${n(au.count)} ${books(au.count)}${au.pct !== null ? ` · ${pct(au.pct)}` : ''}` : '';
   const head = d.top && G.length ? (d.top.tie.length ? `A tie at the top: ${n(d.top.count)} each ↓` : `${n(d.top.count)} of ${n(d.completed)} — about ${pct(d.top.pct)} ↓`) : '';
   return `
  <div class="bg paper"></div>
  ${A('left:90px;top:90px;font-size:100px;line-height:1.02;color:var(--fo);font-style:italic', 'You had<br>a type.', 'c')}
  ${A('left:94px;top:318px;font-size:27px;color:var(--dk)', `Subject index, ${e(d.period.short)}`)}
  ${au ? (G.length || lone ? A('left:610px;top:96px;width:390px;padding:26px 30px;transform:rotate(3deg)', card('AUTHOR INDEX', au.name, auSub, false), 'card') : A('left:200px;top:460px;width:680px;padding:46px 56px;transform:rotate(2deg)', card('AUTHOR INDEX', au.name, auSub, true), 'card')) : ''}
  ${lone ? A('left:160px;top:520px;width:760px;padding:46px 56px;transform:rotate(-2deg)', card(d.top.certain ? 'SUBJECT HEADING · MOST BORROWED' : 'SUBJECT HEADING', topText(d), d.top.count !== null ? `${n(d.top.count)} ${books(d.top.count)} · ${pct(d.top.pct)} of the ${d.period.word}` : '', true), 'card') : ''}
  ${G.length ? `
  ${A('left:96px;top:392px;font-size:50px;color:var(--ru);transform:rotate(-2deg)', `${head}${unit>1?`  (each spine = ${unit} books)`:''}`, 'h', fit(880,30))}
  ${A(`left:${(1080-x+12)/2}px;top:470px;width:${x}px;height:320px`, spines)}
  ${A('left:70px;top:790px;width:940px;height:22px;background:var(--to);box-shadow:0 8px 14px rgba(60,35,15,.25)', '')}
  ${A('left:90px;top:856px;width:900px;padding:24px 40px;font-size:30px;line-height:1.72', G.map((g,i)=>`<div class="lead"><b style="display:inline-block;width:20px;height:20px;background:${colOf(g,i)};flex:none;transform:translateY(2px);${g.kind==='rest'?'outline:1px dashed var(--dk)':''}"></b><span${fit(560,18)}>${e(g.label).toUpperCase()}</span><i></i>${n(g.count)}<span style="width:90px;text-align:right;flex:none;color:var(--dk)">${pct(g.pct)}</span></div>`).join(''), 'card', box(900,340))}` : ''}
  ${note ? A('left:90px;top:1224px;font-size:56px;color:var(--fo);transform:rotate(-1deg)', e(note), 'h') : ''}`; },

 (d,c) => { const ins = d.insight, {a,m,b} = twistParts(ins), sup = ins.support;
   const ul = `<svg style="position:absolute;left:-6px;right:-6px;bottom:-.16em;width:calc(100% + 12px);height:.36em" viewBox="0 0 100 10" preserveAspectRatio="none"><path d="M2 7 C25 2 55 10 98 4" stroke="#A84722" stroke-width="2.4" fill="none" stroke-linecap="round" vector-effect="non-scaling-stroke" style="stroke-width:8px"/></svg>`;
   const body = m ? `${e(a)} <span style="position:relative">${e(m)}${ul}</span> ${e(b)}` : e(ins.headline);
   return `
  <div class="bg paper" style="background-color:var(--fo);background-blend-mode:multiply"></div>
  ${A('left:60px;top:96px;width:400px;height:100px;background:var(--man);border-radius:14px 14px 0 0;padding:22px 30px;font-weight:700;font-size:30px;color:#3A2A18;white-space:nowrap', ins.fileNo !== null && ins.fileNo !== undefined ? `FILE NO. ${n(ins.fileNo)}` : `CASE FILE · ${e(d.period.stamp)}`)}
  ${A('left:60px;top:170px;width:960px;height:1060px;background:var(--man);border-radius:0 14px 6px 6px;box-shadow:0 16px 40px rgba(0,0,0,.3)', '')}
  ${A('left:110px;top:236px;width:860px;height:920px;transform:rotate(-1.2deg);padding:56px 64px', `
    <div style="font-size:28px;color:var(--dk);border-bottom:2px solid rgba(35,30,25,.3);padding-bottom:18px"><span${fit(730,18)}>RE: ${e(ins.kicker || (d.who ? `${d.who}, ${d.period.short}` : d.period.label))}</span></div>
    <div${fitv(sup?440:640,40)} style="font-weight:700;font-size:86px;line-height:1.1;margin-top:56px;letter-spacing:-.02em">${body}</div>
    ${sup ? `<svg style="position:absolute;left:96px;top:620px" width="90" height="110" viewBox="0 0 90 110"><path d="M70 100 C20 90 10 50 30 12 M30 12 L16 34 M30 12 L46 30" stroke="#24345A" stroke-width="5" fill="none" stroke-linecap="round"/></svg>
    <div class="h"${fitv(250,38)} style="position:absolute;left:196px;top:650px;width:600px;font-size:64px;color:var(--na);transform:rotate(-3deg)">${e(sup)}</div>` : ''}`, 'card')}
  ${A('left:680px;top:200px;transform:rotate(9deg);font-size:48px', e(c.twist.feature), 'stamp')}
  ${A('left:60px;top:1266px;font-size:26px;color:var(--cr)', `${e(c.brand)} Library Club`)}`; },

 (d,c) => { const rows = [['Books completed',n(d.completed)], d.goal && ['Of goal',`${n(d.goalPct)}%`], d.pages > 0 && ['Pages read',n(d.pages)], d.audio && ['Audiobook content',d.audio.short],
     d.listen && ['Listening time',d.listen.short], d.rating.average!==null && ['Avg. rating',`${rating(d.rating.average)}/${d.rating.scale}`], d.rating.fiveStar!==null && ['Five-star reads',n(d.rating.fiveStar)]].filter(Boolean);
   const fav = d.favoriteBook, lh = rows.length > 6 ? 1.8 : 2.02, RH = Math.min(1150, 660 + rows.length*69 + (fav ? 150 : 0)), RT = Math.round((1240 - RH) / 2);
   return `
  <div class="bg paper" style="background-color:#D9CCAE;background-blend-mode:multiply"></div>
  ${A(`left:170px;top:${RT}px;width:740px;height:${RH}px;padding:50px 60px;display:flex;flex-direction:column;-webkit-mask:radial-gradient(circle 9px at 50% 0,transparent 98%,#000) 0 0/28px 100%;mask:radial-gradient(circle 9px at 50% 0,transparent 98%,#000) 0 0/28px 100%`, `
    <div style="text-align:center;font-weight:700;font-size:28px">${e(c.brand).toUpperCase()} LIBRARY CLUB</div>
    <div style="text-align:center;font-size:25px;color:var(--dk);margin-top:8px">RETURN RECEIPT · ${e(d.period.short.toUpperCase())}</div>
    <div style="border-top:3px dashed rgba(35,30,25,.45);margin:30px 0"></div>
    <div class="c" style="text-align:center;font-style:italic;font-size:${rows.length + (fav?1:0) > 7 ? 92 : 110}px;line-height:1.02;color:var(--fo)">${e(c.wrap.headline).replace(' &amp; ',' &amp;<br>')}</div>
    <div style="border-top:3px dashed rgba(35,30,25,.45);margin:${fav || rows.length > 6 ? 26 : 36}px 0 18px"></div>
    <div data-box="620,${fav ? 520 : 600}"><div style="font-size:34px;line-height:${lh}">${rows.map(([l,v])=>`<div class="lead">${l.toUpperCase()}<i></i><b>${v}</b></div>`).join('')}</div>
    ${fav ? `<div style="font-size:26px;color:var(--dk);margin-top:14px">FAVORITE TITLE</div><div class="c"${fitv(110,30)} style="font-style:italic;font-size:44px;line-height:1.15;color:var(--fo);margin-top:4px">${e(fav)}</div>` : ''}</div>
    <div style="margin-top:auto;border-top:3px dashed rgba(35,30,25,.45);margin-bottom:22px;padding-top:0"></div>
    <div class="h" style="text-align:center;font-size:58px;color:var(--na)">${e(c.wrap.close)}</div>`, 'card')}
  ${A(`left:740px;top:${RT + RH - 40}px;transform:rotate(-11deg);font-size:34px;text-align:center;line-height:1.05;background:rgba(248,241,223,.6)`, `All returned<br><span style="font-size:27px">${e(d.period.stamp)}</span>`, 'stamp')}
  ${A('left:170px;top:1262px;width:540px;font-size:26px;color:var(--dk)', `<span${fit(540,18)} style="display:block">${[d.who, d.period.short].filter(Boolean).map(e).join(' · ')}</span>`)}`; }
];
