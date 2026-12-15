
/* =====================================================================
   PHASE 3 SLIDES — The Reading Awards and Your Reading Personality, one composition per design system.
   Each reads d.story.awards / d.story.persona; none shares a layout with another system.
   ===================================================================== */
const restOf = name => name.replace(/^The /, '');
const archNo = P => String(ARCHETYPES.findIndex(a => a.id === P.id) + 1).padStart(2, '0');
const romans = ['I','II','III'];
const evPct = a => has(a.part) && has(a.whole) && a.whole > 0 ? Math.round(a.part / a.whole * 100) : null;

/* ---------- THE REMIX ---------- */
const rxAwards = (d,c) => { const Aw = d.story.awards, k = Aw.length, cols = ['#FF3E8E','#2E4BFF','#FF7A1C'], top = 410, H = 1200 - top, h = H / k;
  const big = k === 1 ? 176 : k === 2 ? 132 : 104;
  const rosette = (col, i) => `<div style="position:relative;width:124px;height:180px">
      <svg width="124" height="180" viewBox="0 0 124 180" style="position:absolute;left:0;top:0"><path d="M34 84 L20 178 L44 160 L58 180 L62 90Z M90 84 L104 178 L80 160 L66 180 L62 90Z" fill="${col}" opacity=".75"/><circle cx="62" cy="62" r="60" fill="${col}"/><circle cx="62" cy="62" r="44" fill="none" stroke="#F6F3EA" stroke-width="4" stroke-dasharray="7 6"/></svg>
      <div class="a" style="position:absolute;left:0;top:22px;width:124px;text-align:center;font-size:66px;color:#F6F3EA">${i+1}</div></div>`;
  const block = (a, i) => A(`left:64px;top:${top + i*h}px;width:952px;height:${h - 24}px;display:grid;grid-template-columns:124px 1fr;column-gap:34px;align-items:start;${i ? 'border-top:3px solid var(--pur);padding-top:22px' : ''}`,
    `${rosette(cols[i], i)}<div style="min-width:0">
       <div style="font-size:30px;font-weight:700;letter-spacing:.02em;color:${i === 1 ? 'var(--blue)' : '#C2125F'};text-transform:uppercase"><span${fit(790,20)}>${e(a.title)}</span></div>
       <div class="a"${fit(790,56)} style="font-size:${big}px;color:var(--pur);margin-top:10px;line-height:.92">${e(a.winner)}</div>
       ${a.note ? `<div${fitv(k === 3 ? 72 : 110, 22)} style="font-size:${k === 3 ? 30 : 34}px;font-weight:500;color:var(--pur);margin-top:12px;line-height:1.18">${e(a.note)}</div>` : ''}
       ${!a.auto ? `<div style="font-size:24px;font-weight:700;color:#7A6E8F;margin-top:8px">Reader’s pick</div>` : ''}</div>`, '', box(952, h - 24));
  return `
  <div class="bg" style="background:var(--paper)"></div>
  ${A('left:930px;top:0', ribbon('#2B0F5E',86,220))}
  ${A('left:64px;top:62px;color:var(--pur)', `${e(c.brand)} · ${e(d.period.tag)}`, 'lab', fit(820,20))}
  ${A('left:64px;top:112px', `<div class="a" style="font-size:132px;color:var(--pur)">The reading</div><div class="a" style="font-size:132px;color:var(--pink);display:flex;align-items:center;gap:26px">Awards.<span style="display:inline-block;width:200px;height:26px;background:var(--lime)"></span></div>`)}
  ${k === 1 ? (a => A(`left:64px;top:${top}px;width:952px;height:${H - 24}px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center`,
      `<div style="transform:scale(1.9);transform-origin:center;margin:90px 0 120px">${rosette(cols[0], 0)}</div>
       <div style="font-size:34px;font-weight:700;letter-spacing:.02em;color:#C2125F;text-transform:uppercase"><span${fit(900,20)}>${e(a.title)}</span></div>
       <div class="a"${fit(940,60)} style="font-size:176px;color:var(--pur);margin-top:12px;line-height:.92">${e(a.winner)}</div>
       ${a.note ? `<div${fitv(120, 24)} style="font-size:38px;font-weight:500;color:var(--pur);margin-top:18px;line-height:1.18;max-width:860px">${e(a.note)}</div>` : ''}
       ${!a.auto ? `<div style="font-size:26px;font-weight:700;color:#7A6E8F;margin-top:10px">Reader’s pick</div>` : ''}`, '', box(952, H - 24)))(Aw[0]) : Aw.map(block).join('')}
  ${A('left:64px;top:1262px;width:952px;display:flex;justify-content:space-between;color:var(--pur);font-size:26px;font-weight:700', `<span>${e(c.brand)}</span><span${fit(600,18)}>${e(d.reader.handle || d.who || '')}</span>`)}`; };

const rxPersona = (d,c) => { const P = d.story.persona, W = restOf(P.name).split(' ');
  return `
  <div class="bg" style="background:var(--pink)"></div>
  ${A('left:832px;top:0', ribbon('#2B0F5E',160,600))}
  ${A('left:64px;top:62px;color:var(--pur)', e(c.persona.title), 'lab')}
  ${A('left:64px;top:150px;font-size:96px;color:var(--paper)', 'You are the', 'a')}
  ${A('left:64px;top:262px;width:740px', W.map(w => `<div class="a"${fit(740,90)} style="font-size:206px;color:var(--pur);line-height:.88">${e(w)}</div>`).join(''), '', box(740, 520))}
  ${A('left:44px;top:830px;background:var(--lime);color:var(--pur);padding:16px 26px;transform:rotate(-3deg);font-weight:700;font-size:36px;max-width:780px', `<div${fit(720,20)}>${e(P.self ? 'Self-declared. No statistics required.' : P.stat)}</div>`)}
  ${A('left:64px;top:962px;width:700px;font-size:42px;font-weight:600;line-height:1.16;color:var(--pur)', e(P.line), '', fitv(150,26))}
  ${A('left:64px;top:1128px;width:700px;font-size:38px;font-weight:600;font-style:italic;line-height:1.16;color:var(--paper)', `“${e(P.say)}”`, '', fitv(100,24))}
  ${A('left:806px;top:968px;width:224px;height:224px;border-radius:50%;background:var(--pur);color:var(--lime);display:grid;place-content:center;text-align:center;transform:rotate(10deg)', `<div style="font-size:23px;font-weight:700">Reader type</div><div class="a" style="font-size:100px;margin:6px auto 2px">${archNo(P)}</div><div style="font-size:23px;font-weight:700">of ${archTotal(d)}</div>`)}
  ${A('left:64px;top:1272px;color:var(--pur);font-size:26px', `${e(c.brand)}${d.who ? `<span style="font-weight:500;margin-left:14px">${e(d.who)}</span>` : ''}`, 'lab', fit(940,18))}`; };

/* ---------- THE LITERARY EDIT ---------- */
const leAwards = (d,c) => { const Aw = d.story.awards, k = Aw.length, top = 360, h = (1190 - top) / k, win = k === 1 ? 104 : k === 2 ? 86 : 70;
  return `
  <div class="bg" style="background:var(--rose)"></div>
  ${A('left:72px;top:66px', 'The Honours', 'k')}
  ${A('right:72px;top:76px', `${e(d.period.honours)}, ${e(d.period.short)}`, 'sm', fit(560,18))}
  <div class="rule" style="top:134px"></div>
  ${A('left:72px;top:160px;font-size:128px;letter-spacing:-.025em', `The reading <i style="color:var(--bur)">awards</i>`, 's', fit(936,70))}
  ${k === 1 ? (a => A(`left:72px;top:${top}px;width:936px;height:${h}px;border-top:1px solid rgba(27,25,21,.45);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center`,
      `<div class="s" style="font-size:200px;line-height:.9;color:var(--bur)"><i>I</i></div>
       <div class="sm" style="text-transform:uppercase;letter-spacing:.16em;font-size:24px;color:var(--ol);margin-top:30px"><span${fit(860,16)}>${e(a.title)}</span></div>
       <div class="s"${fit(900,44)} style="font-size:120px;line-height:1.02;margin-top:16px;letter-spacing:-.015em"><i>${e(a.winner)}</i></div>
       <div style="width:120px;height:1px;background:var(--bur);margin:34px 0 28px"></div>
       ${a.note ? `<div class="s"${fitv(150, 26)} style="font-size:42px;line-height:1.2;max-width:820px">${e(a.note)}</div>` : ''}
       <div class="sm" style="font-size:23px;margin-top:16px;color:var(--ol)">${a.auto ? 'From the record' : 'The reader’s selection'}</div>`, '', box(936, h)))(Aw[0]) : Aw.map((a,i) => A(`left:72px;top:${top + i*h}px;width:936px;height:${h}px;border-top:1px solid rgba(27,25,21,.45);padding-top:22px;display:grid;grid-template-columns:150px 1fr;column-gap:18px`,
    `<div class="s" style="font-size:${k === 1 ? 170 : 120}px;line-height:.9;color:var(--bur)"><i>${romans[i]}</i></div>
     <div style="min-width:0"><div class="sm" style="text-transform:uppercase;letter-spacing:.14em;font-size:23px;color:var(--ol)"><span${fit(760,16)}>${e(a.title)}</span></div>
     <div class="s"${fit(768,38)} style="font-size:${win}px;line-height:1.02;margin-top:10px;letter-spacing:-.015em"><i>${e(a.winner)}</i></div>
     ${a.note ? `<div class="s"${fitv(k === 3 ? 84 : 120, 24)} style="font-size:36px;line-height:1.18;margin-top:10px">${e(a.note)}</div>` : ''}
     <div class="sm" style="font-size:22px;margin-top:8px;color:var(--ol)">${a.auto ? 'From the record' : 'The reader’s selection'}</div></div>`, '', box(936, h))).join('')}
  ${leFolio(leNo(d,'awards'), 'The Honours')}`; };

const lePersona = (d,c) => { const P = d.story.persona, W = restOf(P.name).split(' '), line = P.line, cap0 = line[0], rest = line.slice(1);
  return `
  ${A('left:72px;top:66px', 'The Profile', 'k')}
  ${A('right:72px;top:76px', `A reader profile, ${e(d.period.short)}`, 'sm', fit(560,18))}
  <div class="rule" style="top:134px"></div>
  ${A('left:72px;top:170px;width:936px', `<div class="s" style="font-size:112px;color:var(--bur)"><i>The</i></div>${W.map((w,i) => `<div class="s"${fit(936,80)} style="font-size:196px;line-height:.96;letter-spacing:-.025em">${i === W.length-1 ? `<i>${e(w)}</i>` : e(w)}</div>`).join('')}`, '', box(936, 540))}
  <div class="rule" style="top:736px"></div>
  ${A('left:72px;top:770px;width:500px', `<span class="s" style="float:left;font-size:156px;line-height:.76;color:var(--bur);margin:8px 8px 0 0">${e(cap0)}</span><span class="s" style="font-size:44px;line-height:1.2">${e(rest)}</span>`, '', fitv(280, 26))}
  <div class="ab" style="left:600px;top:770px;width:1px;height:280px;background:rgba(27,25,21,.45)"></div>
  ${A('left:636px;top:770px;width:372px', P.self
     ? `<div class="sm" style="color:var(--ol)">On the record</div><div class="s" style="font-size:84px;color:var(--bur);margin-top:6px"><i>Self-declared</i></div><div class="sm" style="margin-top:10px;font-size:25px;line-height:1.35">Chosen by the reader. No statistics apply.</div>`
     : `<div class="sm" style="color:var(--ol)">${e(P.metric.label)}</div><div class="s"${fit(372,60)} style="font-size:150px;color:var(--bur);letter-spacing:-.03em;line-height:1;margin-top:6px">${e(P.metric.fmt)}</div><div class="sm"${fitv(110,18)} style="margin-top:10px;font-size:25px;line-height:1.35">${e(P.stat)}</div>`, '', box(372, 290))}
  ${A('left:72px;top:1082px;width:120px;height:1px;background:var(--bur)', '')}
  ${A('left:72px;top:1100px;width:936px;font-size:50px;line-height:1.1;color:var(--bur)', `<i>“${e(P.say)}”</i>`, 's', fitv(118, 28))}
  ${leFolio(leNo(d,'persona'), 'The Profile')}`; };

/* ---------- THE LIBRARY CLUB ---------- */
const lcAwards = (d,c) => { const Aw = d.story.awards, k = Aw.length, gap = 34, h = k === 1 ? 500 : Math.min(330, (1210 - 300 - gap*(k-1)) / k), top = k === 1 ? 430 : 300, rot = [-1.6, 1.3, -.9], lx = [96, 124, 86];
  return `
  <div class="bg paper" style="background-color:var(--to);background-blend-mode:multiply"></div>
  ${A('left:96px;top:88px;font-size:92px;line-height:1.02;color:var(--cr);font-style:italic', 'Reading distinctions', 'c', fit(880,50))}
  ${A('left:100px;top:210px;font-size:27px;color:var(--cr)', `Awarded ${e(d.period.short)} · ${e(c.brand)} Library Club`, '', fit(880,18))}
  ${Aw.map((a,i) => A(`left:${lx[i]}px;top:${top + i*(h+gap)}px;width:870px;height:${h}px;padding:30px 44px 24px;transform:rotate(${rot[i]}deg);background-image:repeating-linear-gradient(transparent 0 47px,rgba(36,52,90,.16) 47px 49px);background-position:0 70px`,
    `<i style="position:absolute;left:50%;top:-14px;width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#D9694A,#8A2E14);box-shadow:0 4px 6px rgba(0,0,0,.35)"></i>
     <div style="display:flex;justify-content:space-between;gap:20px;font-weight:700;font-size:24px;border-bottom:3px solid rgba(168,71,34,.55);padding-bottom:10px"><span${fit(560,16)}>${e(a.title.toUpperCase())}</span><span style="color:var(--dk);flex:none">NO. ${String(i+1).padStart(2,'0')}</span></div>
     <div class="h"${fit(780,40)} style="font-size:${k === 1 ? 140 : 84}px;color:var(--na);margin-top:${k === 1 ? 30 : 12}px;line-height:1">${e(a.winner)}</div>
     ${a.note ? `<div${fitv(k === 3 ? 66 : k === 1 ? 150 : 120, 18)} style="font-size:${k === 1 ? 34 : 26}px;line-height:1.4;margin-top:${k === 1 ? 22 : 8}px;color:var(--dk);width:${k === 1 ? 700 : 600}px">${e(a.note)}</div>` : ''}
     ${k === 1 && a.auto ? `<div${fitv(110, 16)} style="font-size:24px;line-height:1.45;margin-top:22px;color:var(--dk);width:560px;opacity:.85">CRITERIA: ${e(a.rule)}</div>` : ''}
     ${a.auto ? `<div class="stamp" style="position:absolute;right:34px;bottom:24px;font-size:22px;padding:4px 12px;transform:rotate(-6deg)">On record</div>` : `<div class="h" style="position:absolute;right:40px;bottom:16px;font-size:40px;color:var(--ru);transform:rotate(-4deg)">reader’s pick</div>`}`, 'card', box(870, h))).join('')}
  ${A('left:96px;top:1262px;font-size:26px;color:var(--cr)', `${e(c.brand)} Library Club`)}
  ${A('right:96px;top:1262px;font-size:26px;color:var(--cr)', e(c.awards.title))}`; };

const lcPersona = (d,c) => { const P = d.story.persona, W = restOf(P.name).split(' '), head = `${W[W.length-1]}, The${W.length > 1 ? ' ' + W.slice(0,-1).join(' ') : ''}.`.toUpperCase();
  const code = W[W.length-1].replace(/[^A-Za-z]/g,'').slice(0,3).toUpperCase();
  return `
  <div class="bg paper"></div>
  ${A('left:90px;top:84px;font-size:96px;line-height:1.02;color:var(--fo);font-style:italic', 'Reader<br>classification', 'c')}
  ${A('left:94px;top:300px;font-size:27px;color:var(--dk)', `Catalogued ${e(d.period.short)}${d.who ? ` · Borrower: ${e(d.who)}` : ''}`, '', fit(880,18))}
  ${A('left:90px;top:370px;width:900px;height:640px;padding:40px 56px;background-image:linear-gradient(transparent 108px,rgba(168,71,34,.6) 108px 111px,transparent 111px),repeating-linear-gradient(transparent 0 51px,rgba(36,52,90,.14) 51px 53px);background-position:0 0,0 150px', `
    <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:24px;color:var(--dk)"><span>CALL NO. <b style="font-size:38px;color:var(--na);margin-left:10px">028.9 ${e(code)}</b></span><span>TYPE ${archNo(P)} OF ${archTotal(d)}</span></div>
    <div style="font-weight:700;font-size:44px;margin-top:44px;letter-spacing:.01em"><span${fit(788,24)}>${e(head)}</span></div>
    <div${fitv(170,20)} style="font-size:34px;line-height:1.6;margin-top:12px">${e(P.line)}</div>
    <div${fitv(110,18)} style="font-size:28px;line-height:1.55;margin-top:14px;color:var(--dk)"><b style="color:#231E19">NOTE:</b> ${e(P.self ? 'Self-classified by the reader. No statistics apply.' : P.stat)}</div>
    ${P.also.length ? `<div${fitv(84,16)} style="font-size:24px;line-height:1.5;margin-top:10px;color:var(--dk)"><b style="color:#231E19">SEE ALSO:</b> ${e(P.self ? 'Your numbers suggest ' : '')}${e(P.also.join('; '))}</div>` : ''}
    <i style="position:absolute;left:50%;bottom:26px;width:44px;height:44px;margin-left:-22px;border-radius:50%;background:#E6DBC2;box-shadow:inset 0 3px 6px rgba(0,0,0,.35)"></i>`, 'card')}
  ${A('left:690px;top:892px;transform:rotate(-8deg);font-size:34px;text-align:center;line-height:1.05;background:rgba(248,241,223,.55)', `${P.self ? 'Self-filed' : 'Classified'}<br><span style="font-size:24px">${e(d.period.stamp)}</span>`, 'stamp')}
  ${A('left:96px;top:1060px;width:880px;font-size:60px;color:var(--na);transform:rotate(-1.5deg)', e(P.say), 'h', fitv(150,34))}
  ${A('left:96px;top:1262px;font-size:26px;color:var(--dk)', `${e(c.brand)} Library Club`)}`; };

/* ---------- BY THE NUMBERS ---------- */
const bnAwards = (d,c) => { const Aw = d.story.awards, k = Aw.length, top = 236, h = (1200 - top) / k;
  const meter = a => { const p = evPct(a); if (p === null) return '';
    const over = a.part > a.whole, tot = Math.max(a.part, a.whole);
    return `<div style="position:relative;height:30px;background:var(--lg);margin-top:18px"><div style="position:absolute;left:0;top:0;bottom:0;width:${Math.min(a.part,a.whole)/tot*100}%;background:var(--ch)"></div>${over ? `<div style="position:absolute;left:${a.whole/tot*100}%;top:0;bottom:0;right:0;background:var(--or)"></div><div style="position:absolute;left:${a.whole/tot*100}%;top:-10px;bottom:-10px;width:3px;background:var(--ch)"></div>` : `<div style="position:absolute;left:0;top:0;bottom:0;width:${a.part/tot*100}%;background:var(--or)"></div>`}</div>
      <div class="m" style="margin-top:10px;font-size:22px"><span${fit(740,14)}>${n(a.part)} of ${n(a.whole)} · ${p}%</span></div>`; };
  return `
  <div class="bg" style="background:var(--off)"></div>
  ${A('left:72px;top:64px;font-size:132px', `Awards<span style="color:var(--or)">.</span>`, 'n')}
  ${A('right:72px;top:96px;text-align:right', `${e(d.period.short)}<br>${k} ${k === 1 ? 'award' : 'awards'}`, 'm')}
  <div class="hr" style="top:200px"></div>
  ${Aw.map((a,i) => { const big = k === 1, mid = k === 2;
    return A(`left:72px;top:${top + i*h}px;width:936px;height:${h - 20}px;display:grid;grid-template-columns:${big ? 260 : 170}px 1fr;column-gap:26px;align-content:${big ? 'center' : 'start'};${i ? 'border-top:3px solid var(--ch);padding-top:24px' : ''}`,
    `<div class="n" style="font-size:${big ? 280 : 128}px;color:var(--or);line-height:.8">${String(i+1).padStart(2,'0')}</div>
     <div style="min-width:0"><div class="m" style="display:flex;justify-content:space-between;gap:16px"><span${fit(560,15)}>${e(a.title)}</span><span style="color:${a.auto ? 'var(--co)' : 'var(--gr)'};flex:none">${a.auto ? 'Measured' : 'Reader’s choice'}</span></div>
     <div${fit(big ? 650 : 740,32)} style="font-size:${big ? 112 : mid ? 80 : 68}px;font-weight:800;letter-spacing:-.025em;line-height:1;margin-top:12px">${e(a.winner)}</div>
     ${a.auto ? meter(a) : ''}
     ${a.note && (big || mid || !a.auto || evPct(a) === null) ? `<div${fitv(k === 3 ? 70 : big ? 200 : 130, 20)} style="font-size:${big ? 40 : 32}px;font-weight:600;line-height:1.18;margin-top:${big ? 28 : 14}px">${e(a.note)}</div>` : ''}
     ${a.auto && k < 3 ? `<div class="m" style="margin-top:${big ? 26 : 14}px;font-size:21px;color:var(--gr)"${fitv(big ? 90 : 60, 14)}>Criteria: ${e(a.rule)}</div>` : ''}</div>`, '', box(936, h - 20)); }).join('')}
  <div class="hr" style="top:1214px;height:1px"></div>
  ${A('left:72px;top:1240px;width:936px', [c.brand, d.who, d.period.short].filter(Boolean).map(e).join(' / '), 'm', fit(936,16))}`; };

const bnPersona = (d,c) => { const P = d.story.persona, W = restOf(P.name).split(' ');
  let rows = P.self ? [] : P.tested.filter(x => x.m);
  if (!P.self && !rows.some(x => x.id === P.id)) rows = [P.tested.find(x=>x.id===P.id), ...rows].filter(Boolean);
  rows = rows.slice(0, 4);
  const few = rows.length <= 2;
  const row = x => { const m = x.m, mx = Math.max(m.v, m.t) * 1.18 || 1, chosen = x.id === P.id;
    return `<div style="margin-bottom:${few ? 44 : 30}px">
      <div style="display:flex;align-items:baseline;gap:14px"><b style="width:18px;height:18px;flex:none;align-self:center;background:${chosen ? 'var(--or)' : x.ok ? 'var(--ch)' : 'transparent'};box-shadow:inset 0 0 0 2px var(--ch)"></b><span${fit(520,20)} style="font-size:${few ? 40 : 32}px;font-weight:${chosen ? 800 : 600}">${e(restOf(x.a.name))}</span><span class="m" style="margin-left:auto;font-size:21px;white-space:nowrap">${e(m.label)} ${e(m.fmt)} / ${m.lower ? '≤' : '≥'} ${e(m.tfmt.replace(' or less',''))}</span></div>
      ${few ? `<div class="m" style="font-size:21px;color:var(--gr);margin-top:8px">${e(m.stat)}</div>` : ''}
      <div style="position:relative;height:${few ? 40 : 22}px;background:var(--lg);margin-top:${few ? 14 : 10}px"><div style="position:absolute;left:0;top:0;bottom:0;width:${Math.min(100, m.v/mx*100)}%;background:${chosen ? 'var(--or)' : x.ok ? 'var(--ch)' : 'var(--gr)'}"></div><div style="position:absolute;left:${m.t/mx*100}%;top:-8px;bottom:-8px;width:3px;background:var(--ch)"></div></div></div>`; };
  return `
  <div class="bg" style="background:var(--off)"></div>
  ${A('left:72px;top:70px', 'Reader classification', 'm')}
  ${A('right:72px;top:70px', `Type ${archNo(P)} / ${archTotal(d)}`, 'm')}
  ${A('left:66px;top:120px;width:940px', `<div class="n" style="font-size:96px;color:var(--or)">The</div>${W.map(w => `<div class="n"${fit(940,70)} style="font-size:158px;line-height:.86">${e(w)}</div>`).join('')}`, '', box(940, 400))}
  <div class="hr" style="top:548px"></div>
  ${P.self
    ? `${A('left:72px;top:580px;width:936px;font-size:64px;font-weight:800;line-height:1.02;letter-spacing:-.02em', e(P.line), '', fitv(260,32))}
       ${A('left:72px;top:880px;width:936px', `<div class="m">Criteria tested: none</div><div style="font-size:40px;font-weight:600;margin-top:12px">Self-declared. This classification was chosen by the reader, not measured.</div>`, '', box(936,220))}`
    : `${A('left:72px;top:572px', 'Criteria tested · measured / threshold', 'm')}
       ${A('left:72px;top:632px;width:936px', rows.map(row).join(''), '', box(936, few ? 330 : 430))}
       ${few ? A(`left:72px;top:${rows.length === 1 ? 830 : 960}px;width:936px;font-size:${rows.length === 1 ? 64 : 48}px;font-weight:800;line-height:1.04;letter-spacing:-.02em`, e(P.line), '', fitv(rows.length === 1 ? 330 : 210,24))
             : A('left:72px;top:1080px;width:936px;font-size:40px;font-weight:700;line-height:1.1;letter-spacing:-.01em', e(P.line), '', fitv(92,24))}`}
  <div class="hr" style="top:1196px;height:1px"></div>
  ${A('left:72px;top:1222px;width:936px', `“${e(P.say)}”`, 'm', fit(936,16))}`; };

/* slot the two new templates between Plot Twist and That’s a Wrap, matching SLIDES order */
REMIX.splice(5, 0, rxAwards, rxPersona);
LITERARY.splice(5, 0, leAwards, lePersona);
LIBRARY.splice(5, 0, lcAwards, lcPersona);
NUMBERS.splice(5, 0, bnAwards, bnPersona);
