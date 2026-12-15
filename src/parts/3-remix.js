
/* =====================================================================
   7. DESIGN SYSTEMS — each one reads the same derived record (d) and copy (c)
   ===================================================================== */

/* ---------- 01 THE REMIX — loud cover and climax, quieter middle ---------- */
function rxBars(d){
  const total = Math.max(d.goal || 0, d.completed);
  if (!total) return '';
  const step = unitStep(total, 46), marks = Math.ceil(total / step);
  const gap = marks > 30 ? 4 : 8, bw = Math.min(64, (952 - (marks-1)*gap) / marks);
  const bars = range(marks).map(i => { const v = i*step, read = v < d.completed, over = d.goal && v >= d.goal;
    return `<i style="display:block;flex:none;width:${bw}px;height:${over?150:118}px;${read ? `background:${over?'var(--pink)':'var(--pur)'}` : 'box-shadow:inset 0 0 0 3px var(--pur)'}"></i>`; }).join('');
  const per = step > 1 ? `Each bar: ${step} books` : d.goal ? '' : 'One bar per book';
  let foot;
  if (d.goal) { const gm = Math.ceil(d.goal / step), side = d.overGoal > 0 ? `+${n(d.overGoal)} past the goal` : d.overGoal < 0 ? `${n(-d.overGoal)} to go` : 'Goal complete';
    foot = `<div style="width:${gm*(bw+gap)-gap}px;height:5px;background:var(--pur)"></div><div style="display:flex;justify-content:space-between;gap:20px;padding-top:10px"><span style="white-space:nowrap">Goal: ${n(d.goal)} ${books(d.goal)}${step>1?` · bars of ${step}`:''}</span><span style="color:#B81A5C;white-space:nowrap">${side}</span></div>`; }
  else foot = `<div style="padding-top:10px">${per}</div>`;
  return `<div style="display:flex;align-items:flex-end;gap:${gap}px;height:150px">${bars}</div><div style="margin-top:12px;color:var(--pur);font-weight:700;font-size:30px">${foot}</div>`;
}
const REMIX = [
 (d,c) => { const L = chunk(c.cover.headline(d),[2,1,1,1]), name = d.reader.name, hd = d.reader.handle; return `
  <div class="bg" style="background:var(--pur)"></div>
  <div class="ab vinyl" style="right:-150px;bottom:-150px;width:560px;height:560px"></div>
  ${A('left:830px;top:0', ribbon('#FF3E8E',150,690))}
  ${A('left:64px;top:62px;color:var(--lime)', e(c.brand), 'lab')}
  ${A('left:64px;top:170px', `
    <div class="a"${fit(740,110)} style="font-size:214px;color:var(--paper)">${e(L[0])}</div>
    <div class="a"${fit(690,110)} style="font-size:214px;color:var(--paper);margin-left:70px">${e(L[1])}</div>
    <div class="a" style="font-size:214px;color:var(--lime);display:flex;align-items:center;gap:24px">${e(L[2])}<span style="display:inline-block;width:250px;height:34px;background:var(--pink)"></span></div>
    <div class="a"${fit(760,110)} style="font-size:214px;color:var(--paper)">${e(L[3])}</div>`)}
  ${A(`left:64px;top:${d.who ? 1010 : 1080}px;transform:rotate(-4deg);background:var(--lime);color:var(--pur);padding:14px 22px`, `<div class="a"${fit(600,34)} style="font-size:52px">${e(recapTitle(d))}</div>`)}
  ${A(`left:64px;top:${d.who ? 1146 : 1206}px;width:600px`, `${d.who ? `<div class="a"${fit(590,40)} style="font-size:70px;color:var(--paper)">${e(name || hd)}</div>` : ''}<div style="font-size:38px;font-weight:600;color:var(--lime);margin-top:14px">${e(c.cover.tagline(d))}${name && hd ? `<span style="color:var(--paper);font-weight:500;margin-left:18px;font-size:32px">${e(hd)}</span>` : ''}</div>`)}`; },

 (d,c) => { const note = c.count.note(d), bars = rxBars(d); return `
  <div class="bg" style="background:var(--lime)"></div>
  ${A('left:64px;top:62px;color:var(--pur)', e(c.count.title), 'lab')}
  ${A('right:64px;top:62px;color:var(--pur)', e(c.brand), 'lab')}
  ${A(`left:30px;bottom:${n(d.completed).length >= 4 ? 560 : bars ? 470 : 420}px;font-size:860px;color:var(--pur)`, n(d.completed), 'a', fit(1000,240))}
  ${d.goal ? A(`right:50px;top:${n(d.completed).length >= 4 ? 96 : 470}px;width:${n(d.completed).length >= 4 ? 236 : 280}px;height:${n(d.completed).length >= 4 ? 236 : 280}px;border-radius:50%;background:var(--pink);color:var(--pur);display:grid;place-content:center;text-align:center;transform:rotate(12deg)`,
      d.overGoal === 0 ? `<div class="a" style="font-size:78px;margin:0 auto;line-height:.9">Goal<br>complete</div>` : `<div class="a"${fit(n(d.completed).length >= 4 ? 196 : 230,50)} style="font-size:${n(d.completed).length >= 4 ? 88 : 104}px;margin:0 auto">${n(d.goalPct)}%</div><div style="font-size:${n(d.completed).length >= 4 ? 26 : 30}px;font-weight:700;margin-top:8px">of the goal</div>`) : ''}
  ${A(`left:-20px;top:${bars ? 812 : 862}px;width:1120px;background:var(--pur);color:var(--lime);padding:18px 84px;transform:rotate(-2.5deg)`, `<div class="a" style="font-size:104px">${books(d.completed)} completed.</div>`)}
  ${bars ? A('left:64px;top:990px;width:952px', bars) : ''}
  ${note ? A('left:64px;top:1236px;width:950px;font-size:42px;font-weight:700;color:var(--pur);line-height:1.12', e(note), '', fitv(80,28)) : ''}`; },

 (d,c) => { const P = d.pages > 0, S = audioSide(d), both = P && !!S, note = c.pages.note(d), F = formatRows(d), L = listenLine(d);
   const big = both ? (L ? 210 : 240) : 320;
   const side = (tag, num, unit, extra) => `<div>
     <div style="font-size:34px;font-weight:700;color:var(--lime)">${tag}</div>
     <div class="g"${fit(952,96)} style="font-size:${big}px;color:var(--paper);margin-top:18px">${num}</div>
     <div style="font-size:50px;font-weight:600;color:var(--paper);margin-top:16px;letter-spacing:-.02em">${unit}</div>
     ${extra ? `<div style="font-size:36px;font-weight:600;color:var(--lime);margin-top:12px">${extra}</div>` : ''}</div>`;
   const codes = {physical:'A1', ebook:'A2', audio:'B1', mixed:'AB', rest:'—'};
   const bottom = F.length ? 1010 : (note ? 1220 : 1290);
   return `
  <div class="bg" style="background:var(--pur)"></div>
  ${A('left:930px;top:0', ribbon('#C8F53A',86,200))}
  ${A('left:64px;top:62px;color:var(--lime)', e(c.pages.title), 'lab')}
  ${P || S ? A(`left:64px;top:140px;width:952px;height:${bottom-140}px;display:flex;flex-direction:column;justify-content:center;gap:44px`,
     (P ? side('Side A · On the page', n(d.pages), `${pl(d.pages,'page','pages')} turned`) : '') +
     (both ? `<div style="height:3px;background:var(--lime);flex:none"></div>` : '') +
     (S ? side(`Side ${P?'B':'A'} · ${S.tag}`, S.v.num, S.unit, L) : ''), '', box(952, bottom-140)) : ''}
  ${F.length ? A(`left:64px;top:${P || S ? 1036 : 220}px;width:952px;display:grid;grid-template-columns:repeat(${F.length},1fr);gap:24px;border-top:2px solid rgba(246,243,234,.35);padding-top:26px`, F.map(f=>`
     <div style="${f.kind==='rest'?'opacity:.6':''}"><div style="font-size:28px;font-weight:700;color:var(--lime)">${codes[f.id]||''}</div><div class="g"${fit(Math.floor((952-24*(F.length-1))/F.length),40)} style="font-size:${P || S ? 84 : 150}px;margin-top:8px">${n(f.count)}</div><div style="font-size:${F.length > 3 ? 27 : 32}px;font-weight:600;margin-top:8px;line-height:1.15">${e(cap(pl(f.count,f.one,f.many)))}</div></div>`).join(''), '', box(952, P || S ? 220 : 900)) : ''}
  ${note ? A('left:64px;top:1262px;width:952px;font-size:34px;font-style:italic;font-weight:500;color:var(--lime)', e(note), '', fit(952,24)) : ''}`; },

 (d,c) => { const G = genreRows(d), au = d.topAuthor, note = c.type.note(d), W = 600, max = Math.max(1, ...G.map(g=>g.count));
   const rows = G.map((g,i)=>{ const hero = g.hero && g.kind === 'genre', dim = g.kind !== 'genre';
     return `<div style="display:grid;grid-template-columns:76px ${W}px 1fr;align-items:end;margin-bottom:${hero?30:20}px;column-gap:20px;${dim?'opacity:.6':''}">
       <div style="font-size:${hero?34:30}px;font-weight:700;color:${hero?'var(--lime)':'var(--paper)'};padding-bottom:${hero?22:14}px">${g.kind==='genre' ? '#'+g.rank : ''}</div>
       <div>${hero ? `<div class="a"${fit(W,54)} style="font-size:${G.filter(x=>x.hero).length > 1 ? 96 : 124}px;color:var(--lime);line-height:.96">${e(g.label)}</div>`
                   : `<div${fit(W,26)} style="font-size:44px;font-weight:700;letter-spacing:-.02em">${e(g.label)}</div>`}
         <div style="height:${hero?22:12}px;width:${Math.max(6,g.count/max*W)}px;background:${hero?'var(--lime)':'rgba(246,243,234,.7)'};margin-top:${hero?14:10}px"></div></div>
       <div style="text-align:right;color:${hero?'var(--lime)':'var(--paper)'}"><span class="${hero?'a':'g'}" style="font-size:${hero?96:56}px">${n(g.count)}</span><div style="font-size:${hero?30:26}px;font-weight:600;margin-top:6px">${pct(g.pct)}</div></div>
     </div>`; }).join('');
   const lone = !G.length && d.top;   // top genre named without a count
   const rowsH = G.length ? Math.min(600, G.reduce((a,g)=>a + (g.hero && g.kind==='genre' ? 164 : 104), 0)) : 0;
   const rw = au && au.count ? Math.max(8, Math.min(34, Math.floor(600 / au.count) - 10)) : 0, showR = au && au.count && au.count <= 60;
   const auTop = G.length ? Math.min(818, 214 + rowsH + 40) : lone ? 720 : 300;
   return `
  <div class="bg" style="background:var(--blue)"></div>
  ${A('left:64px;top:56px;font-size:116px;color:var(--lime)', e(c.type.headline), 'a', fit(950,70))}
  ${G.length ? A('left:64px;top:214px;width:952px', rows, '', box(952,580)) : ''}
  ${lone ? A('left:64px;top:250px;width:952px', `<div style="font-size:34px;font-weight:700;color:var(--paper)">${e(topKind(d))}</div><div class="a"${fit(952,70)} style="font-size:190px;color:var(--lime);margin-top:20px">${e(topText(d))}</div>${d.top.count !== null ? `<div style="margin-top:22px;font-size:46px;font-weight:700"><span class="a" style="font-size:96px;color:var(--lime)">${n(d.top.count)}</span> ${books(d.top.count)} · ${pct(d.top.pct)} of the ${d.period.word}</div>` : ''}`) : ''}
  ${au ? A(`left:46px;top:${auTop}px;width:990px;background:var(--tang);color:var(--pur);padding:34px 48px 38px;transform:rotate(-2.5deg)`, `
    <div style="font-size:32px;font-weight:700">${e(c.type.author)}</div>
    <div class="a"${fit(880,60)} style="font-size:118px;margin:12px 0 ${au.count ? 22 : 4}px;line-height:.92">${e(au.name)}</div>
    ${au.count ? `<div style="display:flex;align-items:center;gap:10px">${showR ? range(au.count).map(()=>ribbon('#FF3E8E',rw,Math.round(rw*2.2))).join('') : ''}<span class="a" style="font-size:66px;margin-left:${showR?16:0}px">${n(au.count)} ${books(au.count)}</span></div>${au.pct !== null ? `<div style="font-size:32px;font-weight:700;margin-top:10px">${pct(au.pct)} of the ${d.period.word}’s books</div>` : ''}` : ''}`) : ''}
  ${note ? A('left:64px;top:1236px;font-size:40px;font-weight:700', e(note), '', fit(952,26)) : ''}`; },

 (d,c) => { const ins = d.insight, {a,m,b} = twistParts(ins), sup = ins.support, echo = ins.echo || 'plot twist';
   const lead = m ? 128 : ins.headline.length <= 44 ? 170 : ins.headline.length <= 90 ? 124 : 96;
   return `
  <div class="bg" style="background:var(--ink)"></div>
  ${A('left:-260px;top:-60px;width:1800px;transform:rotate(-9deg);opacity:.5', range(6).map(i=>`<div class="a" style="font-size:250px;color:transparent;-webkit-text-stroke:2px rgba(255,62,142,.5);margin-left:${i%2?-180:0}px">${e(echo)} ${e(echo)} ${e(echo)}</div>`).join(''))}
  ${A('left:64px;top:64px;font-size:60px;color:var(--pink)', e(c.twist.feature), 'a')}
  ${A('left:44px;top:170px;background:var(--lime);color:var(--pur);padding:14px 26px;transform:rotate(-3deg);font-weight:700;font-size:38px', `<div${fit(900,24)}>${e(ins.kicker || cap(d.period.word) + ' in review')}</div>`)}
  ${A(`left:64px;top:330px;width:952px`, `
    ${a ? `<div class="a" style="font-size:${lead}px;color:var(--paper);white-space:normal;line-height:.9">${e(a)}</div>` : ''}
    ${m ? `<div class="a"${fit(952,120)} style="font-size:316px;color:var(--pink);margin-top:22px;line-height:.86">${e(m)}</div>` : ''}
    ${b ? (b.length <= 16 ? `<div class="a"${fit(952,96)} style="font-size:208px;color:var(--lime);line-height:.86">${e(b)}</div>` : `<div class="a" style="font-size:${b.length <= 44 ? 118 : 84}px;color:var(--lime);line-height:.92;white-space:normal;margin-top:14px">${e(b)}</div>`) : ''}`, '', box(952, sup ? 770 : 880))}
  ${sup ? A('left:64px;top:1130px;width:900px;font-size:46px;font-weight:600;line-height:1.16;color:var(--paper)', e(sup), '', fitv(130,28)) : ''}
  ${A('right:64px;top:1272px;color:var(--lime);font-size:26px', e(c.brand), 'lab')}`; },

 (d,c) => { const [w1,w2] = c.wrap.headline.split(/ (?=&)/), dia = '<i class="dia"></i>';
   const t2 = [d.pages > 0 && `${n(d.pages)} ${pl(d.pages,'page','pages')}`, d.audio && `${d.audio.num} audiobook ${d.audio.unit}`, d.listen && `${d.listen.num} ${d.listen.unit} listening`].filter(Boolean);
   const t3 = [d.goal && `${n(d.goalPct)}% of goal`, d.rating.average!==null && `${rating(d.rating.average)} average rating`, d.rating.fiveStar!==null && `${n(d.rating.fiveStar)} five-star ${pl(d.rating.fiveStar,'read','reads')}`].filter(Boolean);
   const fav = d.favoriteBook, by = [d.who, d.period.label].filter(Boolean).join(' · ');
   return `
  <div class="bg" style="background:var(--tang)"></div>
  ${A('left:930px;top:0', ribbon('#2B0F5E',86,250))}
  ${A('left:0;right:0;top:70px;text-align:center', `<div class="a" style="font-size:224px;color:var(--pur)">${e(w1)}</div><div class="a" style="font-size:224px;color:var(--paper)">${e(w2)}</div>`)}
  ${A('left:64px;right:64px;top:490px;display:flex;align-items:center;gap:22px;color:var(--pur);font-weight:700;font-size:30px', `<i style="flex:1;height:3px;background:var(--pur)"></i><span${fit(760,22)}>${e(by)}</span><i style="flex:1;height:3px;background:var(--pur)"></i>`)}
  ${A('left:64px;top:580px;width:952px;text-align:center', `
     <div class="a"${fit(952,120)} style="font-size:214px;color:var(--pur);margin:0 auto">${n(d.completed)} ${books(d.completed)}</div>
     ${t2.length ? `<div class="a" style="font-size:${t2.length > 2 ? 70 : 86}px;color:var(--paper);white-space:normal;line-height:1.02;margin-top:30px">${t2.map(x=>`<span style="white-space:nowrap">${e(x)}</span>`).join(dia)}</div>` : ''}
     ${t3.length ? `<div style="font-size:${t3.length > 2 ? 40 : 46}px;font-weight:700;color:var(--pur);margin-top:30px;letter-spacing:-.02em">${t3.map(x=>`<span style="white-space:nowrap">${e(x)}</span>`).join(dia)}</div>` : ''}
     ${fav ? `<div style="font-size:36px;font-weight:600;color:var(--pur);margin-top:26px"><span style="font-weight:700">Favorite:</span> <i>${e(fav)}</i></div>` : ''}`, '', box(952,580,'top center'))}
  ${A('left:64px;right:64px;top:1186px;text-align:center;font-size:48px;font-weight:700;color:var(--pur);letter-spacing:-.02em', e(c.wrap.close))}
  ${A('left:0;right:0;top:1270px;display:flex;justify-content:center;align-items:center;gap:10px;color:var(--pur);font-size:26px', `${ribbon('#2B0F5E',14,28)}${e(c.brand)}${d.reader.handle ? `<span style="font-weight:500;margin-left:10px">${e(d.reader.handle)}</span>` : ''}`, 'lab')}`; }
];
