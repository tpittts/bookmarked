/* =====================================================================
   PHASE 4.2 SLIDES — six library-powered templates, each art-directed separately in all four systems:
   The Books That Defined You · Your Reading Eras · Between the Lines · Reading Extremes ·
   Unfinished Business · A Year in Chapters (its title follows the period).
   They read d.lib (book-level analytics from the library recap) and never appear in manual recaps or the demo.
   Covers come from the reader's own stored images as data URLs, so exports never depend on a network;
   a book without one gets a designed fallback in the system's own language.
   ===================================================================== */
const hs42 = s => [...String(s)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
const dTxt = x => !x ? '' : x.d ? `${MONTHS[x.m - 1].slice(0, 3)} ${x.d}, ${x.y}` : x.m ? `${MONTHS[x.m - 1].slice(0, 3)} ${x.y}` : String(x.y);
const hrs42 = m => m < 60 ? `${n(m)} min` : `${n(Math.round(m / 6) / 10)} hrs`;
const hrsLong = m => m < 60 ? `${n(m)} minutes` : `${n(Math.round(m / 6) / 10)} hours`;
const byl42 = x => x.au != null ? x.au : (x.a || []).join(' & ');
const dnfProg = x => x.ppg != null && x.epg ? `${n(x.ppg)} of ${n(x.epg)} pages` : x.ppg != null ? `${n(x.ppg)} pages in` : x.pam ? `${hrs42(x.pam)} in` : 'Progress not recorded';
/* a cover: the reader's image at a 2:3 frame (cropped, never stretched), or the system's own fallback */
const cover42 = (d, x, w, h, fb, st = '') => { const src = d.coverOf ? d.coverOf(x.cv) : null;
  return src ? `<div style="width:${w}px;height:${h}px;overflow:hidden;flex:none;position:relative;${st}"><img src="${src}" alt="" style="display:block;width:100%;height:100%;object-fit:cover"></div>` : fb(x, w, h, st); };
const rated42 = x => x.rt == null ? 'Unrated' : `${stars(x.rt)} / 5`;

/* ---------- fallbacks: a typographic cover in each system's language ---------- */
const rxFB = (x, w, h, st) => { const P = [['#FF3E8E', '#2B0F5E'], ['#2E4BFF', '#F6F3EA'], ['#C8F53A', '#2B0F5E'], ['#2B0F5E', '#C8F53A'], ['#F6F3EA', '#2B0F5E']][hs42(x.t) % 5], s = w / 300;
  return `<div style="width:${w}px;height:${h}px;flex:none;position:relative;overflow:hidden;background:${P[0]};color:${P[1]};padding:${26*s}px ${22*s}px;${st}">
    <div style="position:absolute;right:${-60*s}px;bottom:${-60*s}px;width:${220*s}px;height:${220*s}px;border-radius:50%;box-shadow:inset 0 0 0 ${18*s}px ${P[1]};opacity:.35"></div>
    <div class="a" style="font-size:${64*s}px;line-height:.9;white-space:normal;overflow-wrap:anywhere"${fitv(h*.62, 18*s)}>${e(x.t)}</div>
    <div style="position:absolute;left:${22*s}px;right:${22*s}px;bottom:${24*s}px;font-weight:700;font-size:${20*s}px"><span${fit(w - 44*s, 9)}>${e(byl42(x))}</span></div></div>`; };
const leFB = (x, w, h, st) => { const P = [['#6E1F2B', '#F3EEE3'], ['#5C5D2E', '#F3EEE3'], ['#DDD4C5', '#1B1915'], ['#F1D3C6', '#6E1F2B']][hs42(x.t) % 4], s = w / 300;
  return `<div style="width:${w}px;height:${h}px;flex:none;position:relative;background:${P[0]};color:${P[1]};${st}">
    <div style="position:absolute;inset:${14*s}px;border:1px solid currentColor;opacity:.7"></div>
    <div style="position:absolute;left:${28*s}px;right:${28*s}px;top:${h*.2}px;text-align:center">
      <div class="s" style="font-size:${48*s}px;line-height:1.02;font-style:italic"${fitv(h*.46, 14*s)}>${e(x.t)}</div>
      <div style="width:${40*s}px;height:1px;background:currentColor;margin:${18*s}px auto"></div>
      <div style="font-size:${15*s}px;letter-spacing:.14em;text-transform:uppercase"><span${fit(w - 60*s, 8)}>${e(byl42(x))}</span></div></div></div>`; };
const lcFB = (x, w, h, st) => { const P = ['#2F4A3A', '#24345A', '#A84722', '#6B4A2B', '#3A3028'][hs42(x.t) % 5], s = w / 300;
  return `<div style="width:${w}px;height:${h}px;flex:none;position:relative;background:${P};color:#E4C98A;background-image:repeating-linear-gradient(90deg,rgba(255,255,255,.04) 0 2px,transparent 2px 5px);box-shadow:inset ${10*s}px 0 0 rgba(0,0,0,.25);${st}">
    <div style="position:absolute;left:${30*s}px;right:${24*s}px;top:${40*s}px;border-top:${2*s}px solid currentColor;border-bottom:${2*s}px solid currentColor;padding:${16*s}px 0;text-align:center">
      <div class="c" style="font-size:${34*s}px;line-height:1.12"${fitv(h*.42, 12*s)}>${e(x.t)}</div></div>
    <div style="position:absolute;left:${30*s}px;right:${24*s}px;bottom:${34*s}px;text-align:center;font-size:${17*s}px"><span${fit(w - 60*s, 8)}>${e(byl42(x))}</span></div>
    <div style="position:absolute;left:50%;bottom:${-2*s}px;width:${90*s}px;height:${40*s}px;margin-left:${-45*s}px;background:#F8F1DF;color:#231E19;font-size:${15*s}px;display:grid;place-items:center">${e(String(hs42(x.t) % 900 + 100))}</div></div>`; };
const bnFB = (x, w, h, st) => { const s = w / 300, k = hs42(x.t) % 3, col = ['var(--or)', 'var(--co)', 'var(--ch)'][k];
  return `<div style="width:${w}px;height:${h}px;flex:none;position:relative;background:#E6E3DC;color:var(--ch);overflow:hidden;${st}">
    <div style="position:absolute;left:0;right:0;top:0;height:${h*.38}px;background:${col}"></div>
    <div style="position:absolute;left:${20*s}px;top:${h*.38 - 66*s}px;width:${110*s}px;height:${110*s}px;border-radius:50%;background:#E6E3DC;box-shadow:0 0 0 ${10*s}px ${col}"></div>
    <div style="position:absolute;left:${20*s}px;right:${20*s}px;top:${h*.38 + 66*s}px;font-weight:800;font-stretch:80%;font-size:${44*s}px;line-height:.96;letter-spacing:-.02em"${fitv(h*.5 - 110*s, 13*s)}>${e(x.t)}</div>
    <div class="m" style="position:absolute;left:${20*s}px;right:${20*s}px;bottom:${18*s}px;font-size:${15*s}px"><span${fit(w - 40*s, 8)}>${e(byl42(x))}</span></div></div>`; };

/* ======================= THE REMIX ======================= */
const rxFoot = (c, d) => A('left:64px;top:1272px;width:952px;display:flex;justify-content:space-between;color:var(--pur);font-size:26px;font-weight:700', `<span>${e(c.brand)}</span><span${fit(600,18)}>${e(d.reader.handle || d.who || '')}</span>`);

const rxBooks = (d,c) => { const H = d.lib.hl, X = H.items, k = X.length, rot = [-7, 5, -3, 6, -4];
  const cw = k === 1 ? 400 : k === 2 ? 380 : k === 3 ? 300 : 250, ch = cw * 1.5, step = k > 1 ? Math.min(cw + 30, (952 - cw) / (k - 1)) : 0, x0 = 64 + (952 - (cw + step * (k - 1))) / 2;
  const sticker = (i, x) => `<div class="a" style="position:absolute;left:-22px;top:-22px;width:84px;height:84px;border-radius:50%;background:${x.fav ? 'var(--lime)' : 'var(--pink)'};color:var(--pur);display:grid;place-items:center;font-size:44px;line-height:1">${i + 1}</div>`;
  const sleeves = X.map((x, i) => A(`left:${k === 1 ? 64 : x0 + i * step}px;top:${440 + (k > 1 ? (i % 2) * 40 : 0)}px;transform:rotate(${k === 1 ? -4 : rot[i]}deg);box-shadow:0 26px 44px rgba(43,15,94,.45)`, cover42(d, x, cw, ch, rxFB) + sticker(i, x))).join('');
  const track = (x, i) => `<div style="display:flex;gap:18px;align-items:baseline;border-top:3px solid var(--pur);padding:8px 0 6px">
      <span class="a" style="font-size:${k < 3 ? 52 : 40}px;color:var(--paper);width:46px;flex:none">${i + 1}</span>
      <span style="font-weight:700;font-size:${k < 3 ? 42 : 34}px;letter-spacing:-.01em"${fit(k > 3 ? 470 : 520, 18)}>${e(x.t)}</span>
      <span style="font-size:26px;font-weight:500"${fit(250, 14)}>${e(byl42(x))}</span>
      <span style="margin-left:auto;font-weight:700;font-size:28px;white-space:nowrap">${x.fav ? 'Favorite · ' : ''}${e(rated42(x))}</span></div>`;
  const solo = X[0];
  return `
  <div class="bg" style="background:var(--tang)"></div>
  ${A('left:64px;top:62px;color:var(--pur)', `${e(c.brand)} · ${e(d.period.tag)}`, 'lab', fit(620,20))}
  ${A('left:64px;top:112px', `<div class="a" style="font-size:128px;color:var(--pur)">The books that</div><div class="a" style="font-size:128px;color:var(--paper);display:flex;align-items:center;gap:26px">defined you.<span style="display:inline-block;width:150px;height:26px;background:var(--pur)"></span></div>`, '', box(952, 230))}
  ${A('right:64px;top:62px;background:var(--pur);color:var(--lime);padding:8px 16px;font-weight:700;font-size:24px;transform:rotate(3deg)', `<span${fit(330,14)}>${e(H.label.toUpperCase())}</span>`)}
  ${sleeves}
  ${k === 1 ? A('left:520px;top:470px;width:496px;color:var(--pur)', `
      <div style="font-size:30px;font-weight:700;text-transform:uppercase">${solo.fav ? 'Your favorite' : e(H.label)}</div>
      <div class="a" style="font-size:120px;margin-top:16px;white-space:normal;line-height:.9"${fitv(330, 50)}>${e(solo.t)}</div>
      <div style="font-size:36px;font-weight:600;margin-top:22px"${fitv(90, 22)}>${e(byl42(solo))}</div>
      <div class="a" style="font-size:96px;color:var(--paper);margin-top:30px">${e(rated42(solo))}</div>`, '', box(496, 640))
    : A(`left:64px;top:${470 + ch + 40}px;width:952px;color:var(--pur)`, X.map(track).join('') + (H.more ? `<div style="font-size:24px;font-weight:700;padding-top:6px">+${n(H.more)} more not shown</div>` : ''), '', box(952, 1250 - (470 + ch + 40)))}
  ${rxFoot(c, d)}`; };

const rxEras = (d,c) => { const E = d.lib.eras, X = E.items, k = X.length, stable = E.mode === 'stable';
  const cols = [['var(--lime)', 'var(--pur)'], ['var(--pink)', 'var(--pur)'], ['var(--tang)', 'var(--pur)'], ['var(--blue)', 'var(--paper)']];
  const top = 430, H = 1190 - top, gap = 26, h = (H - gap * (k - 1)) / k, big = stable ? 150 : k === 2 ? 128 : k === 3 ? 104 : 84;
  const what = E.kind === 'genre' ? 'books with a genre' : 'books';
  const band = (it, i) => A(`left:-40px;top:${top + i * (h + gap)}px;width:1160px;height:${h}px;background:${cols[i][0]};color:${cols[i][1]};transform:rotate(-3deg);padding:0 104px;display:flex;flex-direction:column;justify-content:center`,
    `<div style="font-size:${k > 3 ? 24 : 30}px;font-weight:700;letter-spacing:.02em;text-transform:uppercase">${stable ? `Every ${e(E.unitWord)} with enough books` : e(it.span)}</div>
     <div class="a"${fit(900, 44)} style="font-size:${big}px;margin-top:10px">${e(it.name)}</div>
     <div style="font-size:${k > 3 ? 24 : 30}px;font-weight:600;margin-top:10px">${stable ? `${e(it.key)} led ${n(E.segs)} of ${n(E.segLabels.length)} ${e(E.unitWord)}s` : `${n(it.n)} of ${n(it.of)} ${what}`}</div>`);
  return `
  <div class="bg" style="background:var(--pur)"></div>
  ${A('left:64px;top:62px;color:var(--lime)', e(c.brand), 'lab')}
  ${A('right:64px;top:62px;color:var(--lime)', e(d.period.tag), 'lab', fit(400,18))}
  ${A('left:64px;top:122px', stable ? `<div class="a" style="font-size:118px;color:var(--paper)">One era,</div><div class="a" style="font-size:170px;color:var(--lime)">all the way.</div>` : `<div class="a" style="font-size:118px;color:var(--paper)">Your reading</div><div class="a" style="font-size:170px;color:var(--lime);display:flex;align-items:center;gap:26px">eras.<span style="display:inline-block;width:230px;height:30px;background:var(--pink)"></span></div>`, '', box(952, 280))}
  ${X.map(band).join('')}
  ${A('left:64px;top:1262px;width:952px;display:flex;justify-content:space-between;color:var(--paper);font-size:24px;font-weight:600', `<span>${e(c.brand)}</span><span${fit(700,14)}>Most-finished ${e(E.kind)} by ${e(E.unitWord)} · eras are playful labels</span>`)}`; };

const rxBetween = (d,c) => { const B = d.lib.btl, T = btlText(d);
  return `
  <div class="bg" style="background:linear-gradient(158deg,var(--lime) 0 56%,var(--pink) 56% 100%)"></div>
  ${A('left:64px;top:62px;color:var(--pur)', 'Between the lines', 'lab')}
  ${A('right:64px;top:62px;color:var(--pur)', e(d.period.tag), 'lab', fit(400,18))}
  ${A('left:64px;top:124px;width:952px;font-size:136px;color:var(--pur);white-space:normal;line-height:.88', e(T.head), 'a', fitv(330, 60))}
  ${A('left:64px;top:520px;width:640px;color:var(--pur)', `
     <span style="display:inline-block;background:var(--pur);color:var(--lime);font-weight:700;font-size:26px;padding:6px 14px">MOST READ</span>
     <div class="a"${fit(640,50)} style="font-size:150px;margin-top:18px">${e(B.a.label)}</div>
     <div style="font-size:32px;font-weight:700;margin-top:14px"${fit(640,18)}>${e(B.stmtA)}</div>`, '', box(640, 330))}
  <div class="ab" style="right:96px;top:560px;width:220px;height:180px">
    <i style="position:absolute;left:0;top:44px;width:220px;height:34px;background:var(--pur)"></i><i style="position:absolute;left:0;top:104px;width:220px;height:34px;background:var(--pur)"></i>
    <i style="position:absolute;left:94px;top:-10px;width:34px;height:200px;background:var(--pink);transform:rotate(28deg)"></i></div>
  ${A('right:64px;top:830px;width:700px;text-align:right;color:var(--pur)', `
     <span style="display:inline-block;background:var(--pur);color:var(--pink);font-weight:700;font-size:26px;padding:6px 14px">RATED HIGHEST</span>
     <div class="a"${fit(700,50)} style="font-size:150px;margin:18px 0 0 auto;color:var(--paper)">${e(B.b.label)}</div>
     <div style="font-size:32px;font-weight:700;margin:14px 0 0 auto"${fit(700,18)}>${e(B.stmtB)}</div>`, '', box(700, 300))}
  ${A('left:64px;top:1150px;width:952px;font-size:32px;font-weight:600;line-height:1.18;color:var(--pur)', e(B.support), '', fitv(104,20))}
  ${rxFoot(c, d)}`; };

const rxExtremes = (d,c) => { const X = d.lib.ext, au = X.aLong;
  const rows = [X.long && {tag:'Longest', x:X.long, v:X.long.len, col:'var(--pink)', tc:'var(--pur)'}, X.short && {tag:'Shortest', x:X.short, v:X.short.len, col:'var(--blue)', tc:'var(--paper)'}].filter(Boolean);
  const mx = rows.length ? rows[0].v : 1, k = rows.length, aTop = au ? (k ? 960 : 360) : 0, rh = k ? ((au ? 930 : 1220) - 330) / k : 0;
  const row = (r, i) => A(`left:64px;top:${330 + i * rh}px;width:952px;color:var(--pur)`, `
     <div style="display:flex;align-items:center;gap:16px"><div style="height:${k === 1 && !au ? 150 : 112}px;width:${Math.max(220, r.v / mx * 952)}px;background:${r.col};color:${r.tc};display:flex;align-items:center;padding:0 24px"><span class="a" style="font-size:${k === 1 && !au ? 120 : 92}px">${n(r.v)}</span><span class="a" style="font-size:40px;margin-left:14px">pages</span></div></div>
     <div style="font-size:28px;font-weight:700;margin-top:18px;text-transform:uppercase">${r.tag}</div>
     <div class="a"${fit(952,40)} style="font-size:${k === 1 && !au ? 120 : 80}px;margin-top:6px">${e(r.x.t)}</div>
     <div style="font-size:30px;font-weight:600;margin-top:8px"${fit(952,18)}>${e(r.x.a.join(' & '))}</div>`, '', box(952, rh - 16));
  return `
  <div class="bg" style="background:var(--paper)"></div>
  ${A('left:930px;top:0', ribbon('#FF3E8E',86,200))}
  ${A('left:64px;top:62px;color:var(--pur)', `${e(c.brand)} · ${e(d.period.tag)}`, 'lab', fit(800,18))}
  ${A('left:64px;top:118px;font-size:170px;color:var(--pur)', `Extremes<span style="color:var(--pink)">.</span>`, 'a')}
  ${rows.map(row).join('')}
  ${au ? A(`left:0;right:0;top:${aTop}px;height:${1240 - aTop}px;background:var(--pur);color:var(--paper);padding:34px 64px`, `
     <div style="font-size:28px;font-weight:700;color:var(--lime);text-transform:uppercase">Longest listen</div>
     <div style="display:flex;align-items:baseline;justify-content:space-between;gap:24px;margin-top:10px"><div class="a"${fit(600,40)} style="font-size:${k ? 84 : 140}px">${e(au.t)}</div><div class="a" style="font-size:${k ? 96 : 160}px;color:var(--lime);flex:none">${e(hrs42(au.alen))}</div></div>
     <div style="font-size:28px;font-weight:600;margin-top:10px"${fit(952,16)}>${e(au.a.join(' & '))}${X.aKnown < X.aOf ? ` · durations known for ${n(X.aKnown)} of ${n(X.aOf)} audiobooks` : ''}</div>`, '', box(1080, 1240 - aTop)) : ''}
  ${A('left:64px;top:1272px;width:952px;display:flex;justify-content:space-between;color:var(--pur);font-size:24px;font-weight:700', `<span>${e(c.brand)}</span><span${fit(760,14)}>${e(X.qual || (X.known ? `All ${n(X.known)} page counts known` : ''))}</span>`)}`; };

const rxUnfinished = (d,c) => { const U = d.lib.dnf, X = U.items.slice(0, 4), more = U.n - X.length;
  const row = x => `<div style="border-top:3px solid var(--lime);padding:14px 0 12px">
     <div style="display:flex;justify-content:space-between;align-items:baseline;gap:20px"><span class="a"${fit(640,28)} style="font-size:${X.length === 1 ? 96 : 62}px;color:var(--paper)">${e(x.t)}</span><span style="font-size:28px;font-weight:700;color:var(--lime);white-space:nowrap">${e(dnfProg(x))}</span></div>
     <div style="font-size:26px;font-weight:500;color:var(--paper);margin-top:6px;opacity:.85"${fit(952,14)}>${e(x.a.join(' & '))}${x.ab ? ` · set aside ${e(dTxt(x.ab))}` : ''}</div></div>`;
  return `
  <div class="bg" style="background:var(--ink)"></div>
  ${A('left:930px;top:0', ribbon('#C8F53A',86,200))}
  ${A('left:64px;top:62px;color:var(--lime)', 'Unfinished business', 'lab')}
  ${A(`left:40px;top:130px;font-size:${U.n < 10 ? 560 : 440}px;color:var(--pink);line-height:.86`, n(U.n), 'a', fit(940,200))}
  ${A('left:64px;top:650px', `<div class="a"${fit(952,60)} style="font-size:130px;color:var(--paper)">${pl(U.n, 'book', 'books')} set aside.</div>`)}
  ${A('left:64px;top:784px;width:952px;font-size:34px;font-weight:600;color:var(--lime)', 'No reasons recorded, so none given. Not every book has to make the cut.', '', fitv(84,20))}
  ${A('left:64px;top:900px;width:952px', X.map(row).join('') + (more > 0 ? `<div style="font-size:26px;font-weight:700;color:var(--lime);padding-top:8px">+${n(more)} more</div>` : ''), '', box(952, 340))}
  ${A('left:64px;top:1272px;width:952px;display:flex;justify-content:space-between;color:var(--lime);font-size:26px;font-weight:700', `<span>${e(c.brand)}</span><span${fit(700,16)}>${n(U.C)} finished · ${n(U.n)} set aside · ${e(d.period.short)}</span>`)}`; };

const rxChapters = (d,c) => { const T = d.lib.tl, B = T.B, nb = B.length, gap = nb > 20 ? 4 : nb > 8 ? 12 : 24, bw = (952 - gap * (nb - 1)) / nb, Hh = 460, base = 1010;
  const peak = new Set(T.peak.map(b => b.key)), W = T.title.split(' ');
  const lab = b => T.unit === 'week' ? b.short : b.label;
  const every = nb > 24 ? Math.ceil(nb / 12) : 1;
  const bars = B.map((b, i) => { const h = b.count ? Math.max(14, b.count / T.max * Hh) : 0, x = 64 + i * (bw + gap), on = peak.has(b.key);
    return `${h ? `<div class="ab" style="left:${x}px;top:${base - h}px;width:${bw}px;height:${h}px;background:${on ? 'var(--lime)' : 'var(--pur)'}"></div>` : ''}
      ${b.count && bw >= 26 ? A(`left:${x}px;top:${base - h - Math.min(64, bw * .9) - 10}px;width:${bw}px;text-align:center;font-size:${Math.min(64, bw * .9)}px;color:var(--pur)`, n(b.count), 'a') : ''}
      ${i % every === 0 ? A(`left:${x}px;top:${base + 18}px;width:${Math.max(bw, 30)}px;text-align:center;font-size:${Math.min(34, Math.max(16, bw * .5))}px;color:var(--pur)`, `<span${fit(Math.max(bw, 30), 10)}>${e(lab(b))}</span>`, 'a') : ''}`; }).join('');
  const pk = T.peak.length > 3 ? `${T.peak.length} ${T.unit}s` : listOr(T.peak.map(b => b.label)).replace(' and ', ' & ');
  return `
  <div class="bg" style="background:var(--pink)"></div>
  ${A('left:64px;top:62px;color:var(--pur)', `${e(c.brand)} · ${e(d.period.tag)}`, 'lab', fit(800,18))}
  ${A('left:64px;top:118px', `<div class="a" style="font-size:132px;color:var(--pur)">${e(W.slice(0, 2).join(' '))}</div><div class="a" style="font-size:132px;color:var(--paper)">${e(W.slice(2).join(' '))}.</div>`, '', box(952, 240))}
  ${bars}
  <div class="ab" style="left:64px;top:${base}px;width:952px;height:5px;background:var(--pur)"></div>
  ${A('left:64px;top:1096px;color:var(--pur);font-size:64px', `Peak: ${e(pk)}<span style="color:var(--paper)"> · ${n(T.max)} ${pl(T.max, 'book', 'books')}${T.peak.length > 1 ? ' each' : ''}</span>`, 'a', fit(952,26))}
  ${A('left:64px;top:1186px;width:952px;font-size:28px;font-weight:600;color:var(--pur)', T.unplaced ? `${n(T.unplaced)} ${pl(T.unplaced, 'finish has', 'finishes have')} no ${T.unit === 'week' ? 'exact day' : T.unit} on record, so ${pl(T.unplaced, 'it isn’t', 'they aren’t')} on the chart.` : `Every finish on the chart, by the ${e(T.unit)} it happened.`, '', fitv(70,18))}
  ${rxFoot(c, d)}`; };

/* ======================= THE LITERARY EDIT ======================= */
const leBooks = (d,c) => { const H = d.lib.hl, X = H.items, k = X.length, lead = X[0];
  const favTag = x => x.fav ? `<div class="sm" style="color:var(--bur);font-style:italic;margin-top:6px">The reader’s favorite</div>` : '';
  const body = k === 1
    ? `${A('left:72px;top:330px;box-shadow:0 1px 0 var(--ink),18px 22px 0 -4px var(--st)', cover42(d, lead, 400, 600, leFB))}
       ${A('left:520px;top:340px;width:488px', `<div class="sm" style="text-transform:uppercase;letter-spacing:.14em;color:var(--ol)">${e(H.label)}</div>
         <div class="s" style="font-size:104px;line-height:1;margin-top:18px;letter-spacing:-.015em"${fitv(330, 44)}><i>${e(lead.t)}</i></div>
         <div class="sm" style="font-size:30px;margin-top:20px"${fit(488,18)}>${e(byl42(lead))}</div>${favTag(lead)}
         <div style="width:120px;height:1px;background:var(--bur);margin:34px 0 22px"></div>
         <div class="s" style="font-size:150px;color:var(--bur);line-height:.9">${lead.rt == null ? '—' : e(stars(lead.rt))}</div>
         <div class="sm" style="color:var(--ol)">${lead.rt == null ? 'Unrated' : 'out of five, your rating'}</div>`, '', box(488, 800))}`
    : (() => { const rh = Math.min(300, 860 / k), th = Math.min(k === 2 ? 240 : 150, rh - 40), tw = th / 1.5;
        return `${A('left:72px;top:330px;box-shadow:16px 20px 0 -4px var(--st)', cover42(d, lead, 340, 510, leFB))}
          ${A('left:72px;top:868px;width:340px', `<span style="color:var(--ol)">Pictured:</span> <i>${e(lead.t)}</i>`, 'sm', fitv(70,16))}
          ${A('left:456px;top:330px;width:552px', X.map((x, i) => `<div style="height:${rh}px;border-top:1px solid rgba(27,25,21,.45);padding-top:16px;display:grid;grid-template-columns:72px ${i ? tw + 'px ' : ''}minmax(0,1fr);column-gap:18px;align-items:start">
              <div class="s" style="font-size:62px;color:var(--bur);line-height:.9"><i>${['I','II','III','IV','V'][i]}</i></div>
              ${i ? cover42(d, x, tw, th, leFB) : ''}
              <div style="min-width:0"><div class="s" style="font-size:${k > 3 ? 40 : k === 2 ? 60 : 48}px;line-height:1.02"${fitv(rh * .5, 22)}><i>${e(x.t)}</i></div>
                <div class="sm" style="font-size:23px;margin-top:8px"${fit(i ? 552 - 90 - tw : 462, 14)}>${e(byl42(x))} · ${e(rated42(x))}</div>${favTag(x)}</div></div>`).join(''), '', box(552, 870))}`; })();
  return `
  ${A('left:72px;top:66px', 'The Selection', 'k')}
  ${A('right:72px;top:76px', `${e(H.label)}, ${e(d.period.short)}`, 'sm', fit(560,18))}
  <div class="rule" style="top:134px"></div>
  ${A('left:72px;top:160px;font-size:120px;letter-spacing:-.025em', `The books that <i style="color:var(--bur)">defined</i> you`, 's', fit(936,60))}
  ${body}
  ${A('left:72px;top:1196px;width:936px;color:var(--ol)', H.kind === 'picks' ? 'Selected by the reader.' : `Selected from your own ratings, not marked as favorites.${H.more ? ` ${n(H.more)} more five-star ${pl(H.more, 'read', 'reads')} not shown.` : ''}`, 'sm', fit(936,16))}
  ${leFolio(leNo(d,'books'), 'The Selection')}`; };

const leEras = (d,c) => { const E = d.lib.eras, X = E.items, k = X.length, stable = E.mode === 'stable', rh = Math.min(190, 600 / k), S = E.segLabels;
  const owner = S.map((_, j) => X.findIndex(it => j >= it.at - it.segs + 1 && j <= it.at));
  const tint = ['var(--bur)', 'var(--ol)', '#9A6B5B', 'var(--ink)'];
  const what = E.kind === 'genre' ? 'books with a genre' : 'books';
  return `
  ${A('left:72px;top:66px', 'The Eras', 'k')}
  ${A('right:72px;top:76px', `Contents, ${e(d.period.short)}`, 'sm', fit(560,18))}
  <div class="rule" style="top:134px"></div>
  ${A('left:72px;top:160px;font-size:120px;letter-spacing:-.025em', stable ? `One long <i style="color:var(--bur)">chapter</i>` : `Your reading <i style="color:var(--bur)">eras</i>`, 's', fit(936,60))}
  ${A('left:72px;top:330px;width:936px', `<div class="sm" style="text-transform:uppercase;letter-spacing:.14em;color:var(--ol);margin-bottom:14px">Contents</div>` + X.map((it, i) => `<div style="height:${rh}px;border-top:1px solid rgba(27,25,21,.45);padding-top:18px;display:grid;grid-template-columns:130px minmax(0,1fr) auto;column-gap:20px;align-items:baseline">
      <div class="s" style="font-size:${Math.min(96, rh * .55)}px;color:${tint[i]};line-height:.9"><i>${['I','II','III','IV'][i]}</i></div>
      <div style="min-width:0"><div class="s" style="font-size:${Math.min(70, rh * .38)}px;line-height:1.02"${fit(600,30)}>${e(it.name)}</div>
        <div class="sm" style="font-size:24px;margin-top:8px;color:var(--ol)">${stable ? `Led ${n(E.segs)} of ${n(S.length)} ${e(E.unitWord)}s` : `${n(it.n)} of ${n(it.of)} ${what}`}</div></div>
      <div class="s" style="font-size:${Math.min(54, rh * .3)}px;color:var(--bur);white-space:nowrap"><i>${stable ? 'throughout' : e(it.span)}</i></div></div>`).join(''), '', box(936, 690))}
  ${A('left:72px;top:1048px;width:936px', `<div class="sm" style="font-size:22px;color:var(--ol);margin-bottom:10px">The ${e(d.period.word)}, ${e(E.unitWord)} by ${e(E.unitWord)}</div>
    <div style="display:flex;gap:6px">${S.map((s, j) => `<div style="flex:1;min-width:0"><div style="height:22px;background:${owner[j] >= 0 ? tint[owner[j]] : 'var(--st)'}"></div><div class="sm" style="font-size:20px;margin-top:8px;text-align:center"><span${fit(Math.max(30, 936 / S.length - 10), 10)}>${e(s)}</span></div></div>`).join('')}</div>`, '', box(936, 130))}
  ${A('left:72px;top:1196px;width:936px;color:var(--ol)', `The ${e(E.kind)} you finished most each ${e(E.unitWord)}, where at least three books had one. A playful label, nothing more.`, 'sm', fit(936,14))}
  ${leFolio(leNo(d,'eras'), 'The Eras')}`; };

const leBetween = (d,c) => { const B = d.lib.btl, T = btlText(d);
  const col = (lab, g, big, unit, stmt) => `<div class="sm" style="text-transform:uppercase;letter-spacing:.14em;color:var(--ol)">${lab}</div>
     <div class="s"${fit(420,36)} style="font-size:80px;line-height:1.04;margin-top:12px">${e(g.label)}</div>
     <div style="display:flex;align-items:baseline;gap:12px;margin-top:10px"><span class="s" style="font-size:136px;color:var(--bur);line-height:.95"><i>${big}</i></span><span class="sm">${unit}</span></div>
     <div class="sm" style="font-size:23px;margin-top:10px;color:var(--ol)"${fitv(70,14)}>${e(stmt)}</div>`;
  return `
  ${A('left:72px;top:66px', 'Between the Lines', 'k')}
  ${A('right:72px;top:76px', e(d.period.short), 'sm', fit(560,18))}
  <div class="rule" style="top:134px"></div>
  ${A('left:50px;top:118px;font-size:380px;color:var(--bur);line-height:1', '“', 's')}
  ${A('left:72px;top:290px;width:936px;font-size:112px;line-height:1.02;letter-spacing:-.02em', `<i>${e(T.head)}</i>`, 's', fitv(350,52))}
  <div class="rule" style="top:676px"></div>
  ${A('left:72px;top:706px;width:440px', col('Read most', B.a, n(B.a.count), pl(B.a.count, 'book', 'books'), B.stmtA), '', box(440, 340))}
  <div class="ab" style="left:540px;top:706px;width:1px;height:330px;background:rgba(27,25,21,.45)"></div>
  ${A('left:576px;top:706px;width:432px', col('Rated highest', B.b, e(stars(B.b.avg)), 'average', B.stmtB), '', box(432, 340))}
  <div class="rule" style="top:1072px"></div>
  ${A('left:72px;top:1094px;width:936px;font-size:36px;line-height:1.2', e(B.support), 's', fitv(120,20))}
  ${leFolio(leNo(d,'between'), 'Between the Lines')}`; };

const leExtremes = (d,c) => { const X = d.lib.ext, au = X.aLong, cols = [X.long && ['The longest', X.long, 'var(--bur)'], X.short && ['The shortest', X.short, 'var(--ol)']].filter(Boolean);
  const base = au ? 960 : 1130, maxH = au ? 540 : 700, mx = cols.length ? cols[0][1].len : 1;
  const colH = (x, i) => { const [lab, b, tint] = x, h = Math.max(60, b.len / mx * maxH), left = i ? 560 : 72;
    return `<div class="ab" style="left:${left}px;top:${base - h}px;width:104px;height:${h}px;background:${tint}"><div style="position:absolute;left:10px;right:10px;top:16px;height:1px;background:rgba(243,238,227,.6)"></div><div style="position:absolute;left:10px;right:10px;bottom:16px;height:1px;background:rgba(243,238,227,.6)"></div></div>
      ${A(`left:${left + 134}px;top:${Math.min(base - h, base - 360)}px;width:${i ? 314 : 330}px`, `<div class="sm" style="text-transform:uppercase;letter-spacing:.14em;color:var(--ol)">${lab}</div>
        <div class="s" style="font-size:56px;line-height:1.02;margin-top:12px"${fitv(180,26)}><i>${e(b.t)}</i></div>
        <div class="sm" style="font-size:23px;margin-top:8px"${fit(i ? 314 : 330,14)}>${e(b.a.join(' & '))}</div>
        <div style="display:flex;align-items:baseline;gap:10px;margin-top:14px"><span class="s" style="font-size:110px;color:${tint};line-height:.95">${n(b.len)}</span><span class="sm">pages</span></div>`, '', box(i ? 314 : 330, 360))}`; };
  return `
  ${A('left:72px;top:66px', 'The Extremes', 'k')}
  ${A('right:72px;top:76px', e(X.qual || `Every page count known, ${d.period.short}`), 'sm', fit(560,16))}
  <div class="rule" style="top:134px"></div>
  ${A('left:72px;top:160px;font-size:120px;letter-spacing:-.025em', `Reading at <i style="color:var(--bur)">length</i>`, 's', fit(936,60))}
  ${cols.map(colH).join('')}
  ${cols.length ? `<div class="rule" style="top:${base}px"></div>` : ''}
  ${au ? A(`left:72px;top:${cols.length ? 1000 : 360}px;width:936px`, `<div class="sm" style="text-transform:uppercase;letter-spacing:.14em;color:var(--ol)">The longest listen</div>
     <div style="display:flex;justify-content:space-between;align-items:baseline;gap:24px;margin-top:10px"><div style="min-width:0"><div class="s"${fit(600,30)} style="font-size:${cols.length ? 60 : 110}px"><i>${e(au.t)}</i></div><div class="sm" style="font-size:23px;margin-top:6px"${fit(600,14)}>${e(au.a.join(' & '))}${X.aKnown < X.aOf ? ` · among ${n(X.aKnown)} of ${n(X.aOf)} with known durations` : ''}</div></div>
     <div class="s" style="font-size:${cols.length ? 96 : 150}px;color:var(--bur);white-space:nowrap">${e(hrsLong(au.alen))}</div></div>`, '', box(936, cols.length ? 200 : 600)) : ''}
  ${leFolio(leNo(d,'extremes'), 'The Extremes')}`; };

const leUnfinished = (d,c) => { const U = d.lib.dnf, X = U.items.slice(0, 4), more = U.n - X.length, sup = ['¹','²','³','⁴'];
  return `
  ${A('left:72px;top:66px', 'Unfinished Business', 'k')}
  ${A('right:72px;top:76px', e(d.period.short), 'sm', fit(560,18))}
  <div class="rule" style="top:134px"></div>
  ${A('left:72px;top:160px;font-size:120px;letter-spacing:-.025em', `Set <i style="color:var(--bur)">aside</i>`, 's')}
  ${A('left:64px;top:300px;font-size:380px;color:var(--bur);line-height:1', `<i>${n(U.n)}</i>`, 's')}
  ${A('left:420px;top:380px;width:588px;font-size:52px;line-height:1.12', `${pl(U.n, 'book', 'books')} you chose not to finish, set beside ${n(U.C)} you did.`, 's', fitv(240,28))}
  ${A('left:420px;top:640px;width:588px;color:var(--ol)', 'No reasons recorded, so none are given here.', 'sm', fit(588,16))}
  <div class="rule" style="top:740px"></div>
  ${A('left:72px;top:766px;width:936px', X.map((x, i) => `<div style="display:grid;grid-template-columns:44px minmax(0,1fr);column-gap:10px;margin-bottom:26px">
      <div class="s" style="font-size:52px;color:var(--bur);line-height:1">${sup[i]}</div>
      <div style="min-width:0"><div class="s" style="font-size:${X.length <= 2 ? 72 : 46}px;line-height:1.05"${fit(890,24)}><i>${e(x.t)}</i></div>
      <div class="sm" style="font-size:${X.length <= 2 ? 28 : 23}px;margin-top:6px"${fit(890,14)}>${e(x.a.join(' & '))}${x.ab ? `. Set aside ${e(dTxt(x.ab))}` : ''}. ${e(dnfProg(x))}.</div></div></div>`).join('') + (more > 0 ? `<div class="sm" style="color:var(--ol)">And ${n(more)} more.</div>` : ''), '', box(936, 440))}
  ${leFolio(leNo(d,'unfinished'), 'Unfinished Business')}`; };

const leChapters = (d,c) => { const T = d.lib.tl, B = T.B, nb = B.length, peak = new Set(T.peak.map(b => b.key));
  const head = e(T.title).replace(/chapters$/, '<i style="color:var(--bur)">chapters</i>');
  const lab = b => T.unit === 'week' ? b.label : (b.full || b.label);
  const rows = nb <= 14;
  const rh = Math.min(64, 790 / nb), bw = 470;
  const list = rows ? B.map(b => { const on = peak.has(b.key);
      return `<div style="height:${rh}px;display:grid;grid-template-columns:300px ${bw}px minmax(0,1fr);column-gap:18px;align-items:center;border-top:1px solid rgba(27,25,21,.25)">
        <div class="s" style="font-size:${Math.min(42, rh * .66)}px;${on ? 'color:var(--bur)' : ''}"${fit(300,16)}>${on ? `<i>${e(lab(b))}</i>` : e(lab(b))}</div>
        <div style="height:${Math.max(6, rh * .2)}px;width:${b.count ? Math.max(8, b.count / T.max * bw) : 0}px;background:${on ? 'var(--bur)' : 'var(--ink)'}"></div>
        <div class="s" style="font-size:${Math.min(40, rh * .62)}px;text-align:right;${b.count ? '' : 'color:var(--st)'}">${b.count ? n(b.count) : '—'}</div></div>`; }).join('')
    : `<div style="display:flex;align-items:flex-end;gap:4px;height:700px">${B.map(b => `<div style="flex:1;min-width:0;height:${b.count ? Math.max(8, b.count / T.max * 620) : 2}px;background:${peak.has(b.key) ? 'var(--bur)' : 'var(--ink)'}"></div>`).join('')}</div>
       <div style="display:flex;justify-content:space-between;margin-top:12px" class="sm"><span>${e(B[0].label)}</span><span>${e(B[nb - 1].label)}</span></div>`;
  const pk = T.peak.length > 3 ? `${n(T.peak.length)} ${T.unit}s tied` : listOr(T.peak.map(lab));
  return `
  ${A('left:72px;top:66px', 'The Chapters', 'k')}
  ${A('right:72px;top:76px', `Books finished, ${e(d.period.short)}`, 'sm', fit(560,18))}
  <div class="rule" style="top:134px"></div>
  ${A('left:72px;top:160px;font-size:120px;letter-spacing:-.025em', head, 's', fit(936,60))}
  ${A('left:72px;top:330px;width:936px', list, '', box(936, 800))}
  ${A('left:72px;top:1150px;width:936px;font-size:38px;line-height:1.15', `The busiest: <i style="color:var(--bur)">${e(pk)}</i>, ${n(T.max)} ${pl(T.max, 'book', 'books')}${T.peak.length > 1 ? ' each' : ''}.${T.unplaced ? ` ${n(T.unplaced)} more ${pl(T.unplaced, 'has', 'have')} no ${T.unit === 'week' ? 'exact day' : T.unit} on record.` : ''}`, 's', fitv(70,20))}
  ${leFolio(leNo(d,'chapters'), 'The Chapters')}`; };

/* ======================= THE LIBRARY CLUB ======================= */
const lcFoot = (c, right, dark) => `${A(`left:96px;top:1262px;font-size:26px;color:${dark ? 'var(--cr)' : 'var(--dk)'}`, `${e(c.brand)} Library Club`)}${A(`right:96px;top:1262px;font-size:26px;color:${dark ? 'var(--cr)' : 'var(--dk)'}`, `<span${fit(560,16)}>${e(right)}</span>`)}`;
const tape = (w, r) => `<i style="position:absolute;left:50%;top:-22px;width:${Math.min(150, w * .55)}px;height:44px;margin-left:${-Math.min(150, w * .55) / 2}px;background:rgba(217,190,136,.72);transform:rotate(${r}deg);box-shadow:0 1px 2px rgba(0,0,0,.12)"></i>`;

const lcBooks = (d,c) => { const H = d.lib.hl, X = H.items, k = X.length;
  const SL = {2:[330, [[110,330,-3],[620,380,2.5]]], 3:[268, [[90,330,-3],[406,372,2],[722,326,-1.5]]], 4:[214, [[96,306,-3],[566,320,2],[334,790,1.5],[800,770,-2]]], 5:[206, [[70,306,-3],[390,336,2],[712,300,-1.5],[230,790,1.5],[572,800,-2]]]};
  if (k === 1) { const x = X[0];
    return `
  <div class="bg paper"></div>
  ${A('left:96px;top:88px;font-size:86px;line-height:1.02;color:var(--fo);font-style:italic', 'The books that defined you', 'c', fit(880,44))}
  ${A('left:100px;top:206px;font-size:27px;color:var(--dk)', `${e(H.label)} · ${e(d.period.short)}`, '', fit(880,16))}
  ${A('left:110px;top:330px;transform:rotate(-2.5deg);box-shadow:0 18px 30px rgba(40,25,10,.3)', cover42(d, x, 380, 570, lcFB) + tape(380, -4))}
  ${A('left:540px;top:400px;width:450px;padding:36px 40px;transform:rotate(1.5deg);background-image:linear-gradient(transparent 96px,rgba(168,71,34,.6) 96px 99px,transparent 99px),repeating-linear-gradient(transparent 0 47px,rgba(36,52,90,.14) 47px 49px);background-position:0 0,0 140px', `
     <div style="font-size:22px;font-weight:700;color:var(--dk)">STAFF PICK · NO. 01</div>
     <div class="h"${fitv(200,40)} style="font-size:76px;color:var(--na);margin-top:24px;line-height:1">${e(x.t)}</div>
     <div style="font-size:26px;margin-top:16px"${fit(370,14)}>${e(byl42(x))}</div>
     <div style="font-size:26px;margin-top:10px;color:var(--ru);font-weight:700">${e(rated42(x))}</div>`, 'card')}
  ${x.fav ? A('left:640px;top:920px;transform:rotate(-8deg);font-size:34px', 'Favorite', 'stamp') : ''}
  ${lcFoot(c, H.kind === 'picks' ? 'Reader’s selection' : 'Selected by rating')}`; }
  const [w, P] = SL[k], h = w * 1.5;
  return `
  <div class="bg paper"></div>
  ${A('left:96px;top:88px;font-size:86px;line-height:1.02;color:var(--fo);font-style:italic', 'The books that defined you', 'c', fit(880,44))}
  ${A('left:100px;top:206px;font-size:27px;color:var(--dk)', `${e(H.label)} · ${e(d.period.short)}`, '', fit(880,16))}
  ${X.map((x, i) => { const [l, t, r] = P[i];
    return A(`left:${l}px;top:${t}px;width:${w}px;transform:rotate(${r}deg)`, `<div style="position:relative;box-shadow:0 14px 24px rgba(40,25,10,.3)">${cover42(d, x, w, h, lcFB)}${tape(w, r > 0 ? -5 : 4)}</div>
      <div class="card" style="margin-top:14px;padding:12px 14px 10px;position:relative">
        <div class="h"${fit(w - 28, 18)} style="font-size:${k > 3 ? 36 : 42}px;color:var(--na);line-height:1">${e(x.t)}</div>
        <div style="font-size:${k > 3 ? 18 : 21}px;margin-top:6px;display:flex;justify-content:space-between;gap:8px"><span${fit(w - 120, 10)}>${e(byl42(x))}</span><b style="color:var(--ru);white-space:nowrap">${e(x.rt == null ? '—' : stars(x.rt) + '/5')}</b></div>
        ${x.fav ? `<div class="stamp" style="position:absolute;right:-10px;top:-30px;font-size:18px;padding:3px 8px;transform:rotate(-8deg)">Favorite</div>` : ''}</div>`); }).join('')}
  ${H.more ? A('left:100px;top:1220px;font-size:22px;color:var(--dk)', `+${n(H.more)} more on the five-star shelf`) : ''}
  ${lcFoot(c, H.kind === 'picks' ? 'Reader’s selection' : 'Selected by rating')}`; };

const lcEras = (d,c) => { const E = d.lib.eras, X = E.items, stable = E.mode === 'stable', k = X.length, rh = Math.min(190, 560 / k), ch = Math.min(860, 330 + k * rh);
  const what = E.kind === 'genre' ? 'SECTION' : 'FORMAT';
  return `
  <div class="bg paper"></div>
  ${A('left:90px;top:84px;font-size:90px;line-height:1.02;color:var(--fo);font-style:italic', 'Your reading eras', 'c', fit(880,44))}
  ${A('left:94px;top:204px;font-size:27px;color:var(--dk)', `Circulation report · ${e(d.period.short)}`, '', fit(880,16))}
  ${A(`left:90px;top:300px;width:900px;height:${ch}px;padding:40px 48px;transform:rotate(-.8deg);background-image:repeating-linear-gradient(transparent 0 51px,rgba(36,52,90,.12) 51px 53px);background-position:0 140px`, `
     <div style="display:grid;grid-template-columns:190px minmax(0,1fr) 150px;column-gap:18px;font-size:22px;font-weight:700;color:var(--dk);border-bottom:3px solid rgba(168,71,34,.6);padding-bottom:12px"><span>PERIOD</span><span>MOST BORROWED ${what}</span><span style="text-align:right">VOLUMES</span></div>
     ${X.map(it => `<div style="height:${rh}px;display:grid;grid-template-columns:190px minmax(0,1fr) 150px;column-gap:18px;align-items:center;border-bottom:2px solid rgba(36,52,90,.25)">
        <span style="font-size:28px"${fit(190,14)}>${stable ? 'ALL ' + e(E.unitWord.toUpperCase()) + 'S' : e(it.span.toUpperCase())}</span>
        <span class="h"${fit(470,30)} style="font-size:${Math.min(76, rh * .5)}px;color:var(--na);line-height:1">${e(it.name)}</span>
        <span style="font-size:32px;text-align:right;font-weight:700">${stable ? `${n(E.segs)}/${n(E.segLabels.length)}` : `${n(it.n)}/${n(it.of)}`}</span></div>`).join('')}
     <div style="font-size:22px;line-height:1.5;color:var(--dk);margin-top:22px"${fitv(110,14)}>NOTE: ${stable ? `Same ${E.kind} led every ${e(E.unitWord)} with enough books. Volumes = ${e(E.unitWord)}s led.` : `Volumes = books of that ${e(E.kind)} / books with a ${e(E.kind)} finished in the period. A ${e(E.unitWord)} needs three classified books to count.`}</div>
     <i style="position:absolute;left:50%;bottom:26px;width:44px;height:44px;margin-left:-22px;border-radius:50%;background:#E6DBC2;box-shadow:inset 0 3px 6px rgba(0,0,0,.35)"></i>`, 'card')}
  ${A(`left:620px;top:${300 + ch - 120}px;transform:rotate(-7deg);font-size:30px;text-align:center;line-height:1.05;background:rgba(248,241,223,.6)`, stable ? 'Same section<br><span style="font-size:22px">all along</span>' : `Section change<br><span style="font-size:22px">${e(d.period.stamp)}</span>`, 'stamp')}
  ${lcFoot(c, 'Eras are playful labels')}`; };

const lcBetween = (d,c) => { const B = d.lib.btl, T = btlText(d);
  const line = (k2, v) => `<div style="display:grid;grid-template-columns:140px minmax(0,1fr);border-bottom:2px solid rgba(36,52,90,.2);padding:8px 0;font-size:27px"><b>${k2}</b><span${fit(620,14)}>${v}</span></div>`;
  return `
  <div class="bg paper" style="background-color:var(--na);background-blend-mode:multiply"></div>
  ${A('left:86px;top:120px;width:908px;height:1060px;padding:46px 54px;transform:rotate(-1deg);background-image:repeating-linear-gradient(transparent 0 51px,rgba(36,52,90,.1) 51px 53px);background-position:0 420px', `
     <div style="display:flex;justify-content:space-between;font-weight:700;font-size:28px;letter-spacing:.12em;border-bottom:4px double rgba(168,71,34,.7);padding-bottom:12px"><span>INTER-LIBRARY MEMO</span><span style="color:var(--ru)">No. ${e(String(hs42(B.a.label + B.b.label) % 900 + 100))}</span></div>
     ${line('TO:', e(d.who || 'The reader'))}${line('RE:', `Most read vs. rated highest (${e(B.label)})`)}${line('PERIOD:', e(d.period.short))}
     <div class="h"${fitv(250,40)} style="font-size:86px;color:var(--na);line-height:1;margin-top:34px">${e(T.head)}</div>
     <div style="font-size:28px;line-height:1.6;margin-top:26px"${fitv(300,16)}><b>MOST READ:</b> ${e(B.a.label)}. ${e(B.stmtA)}.<br><b>RATED HIGHEST:</b> ${e(B.b.label)}. ${e(B.stmtB)}.<br><span style="color:var(--dk)">${e(B.support)}</span></div>`, 'card')}
  ${A('left:640px;top:1000px;transform:rotate(-9deg);font-size:40px;background:rgba(248,241,223,.6)', 'Noted', 'stamp')}
  ${lcFoot(c, 'Between the lines', true)}`; };

const lcExtremes = (d,c) => { const X = d.lib.ext, au = X.aLong, S = [X.long && ['THICKEST', X.long, '#24345A'], X.short && ['SLIMMEST', X.short, '#A84722']].filter(Boolean);
  const shelf = 930, sh = 560, mx = S.length ? S[0][1].len : 1;
  let x = 130;
  const spines = S.map(([lab, b, col]) => { const w = Math.max(44, Math.round(b.len / mx * 240)), fs = Math.min(42, w * .5), l = x; x += w + 26;
    return `<div class="ab" style="left:${l}px;top:${shelf - sh}px;width:${w}px;height:${sh}px;background:${col};box-shadow:inset 8px 0 0 rgba(0,0,0,.22),inset -4px 0 0 rgba(255,255,255,.08),4px 0 8px rgba(0,0,0,.2);background-image:linear-gradient(transparent 40px,rgba(228,201,138,.85) 40px 44px,transparent 44px calc(100% - 48px),rgba(228,201,138,.85) calc(100% - 48px) calc(100% - 44px),transparent calc(100% - 44px))">
      <div class="c" style="position:absolute;left:50%;top:50%;width:${sh - 120}px;margin-left:${-(sh - 120) / 2}px;text-align:center;transform:translateY(-50%) rotate(-90deg);font-size:${fs}px;color:#E4C98A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${e(b.t)}</div></div>`; }).join('');
  const card = ([lab, b], i) => A(`left:${Math.max(x + 30, 560)}px;top:${shelf - sh + i * 290}px;width:${1000 - Math.max(x + 30, 560)}px;padding:22px 26px;transform:rotate(${i ? 1.2 : -1}deg)`, `
     <div style="font-size:22px;font-weight:700;color:var(--ru)">${lab} ON THE SHELF</div>
     <div class="h"${fitv(120,30)} style="font-size:58px;color:var(--na);line-height:1;margin-top:10px">${e(b.t)}</div>
     <div style="font-size:22px;margin-top:8px"${fit(380,12)}>${e(b.a.join(' & '))}</div>
     <div style="font-size:30px;font-weight:700;margin-top:8px">${n(b.len)} p.</div>`, 'card');
  return `
  <div class="bg paper"></div>
  ${A('left:96px;top:88px;font-size:90px;line-height:1.02;color:var(--fo);font-style:italic', 'Reading extremes', 'c', fit(880,44))}
  ${A('left:100px;top:206px;font-size:27px;color:var(--dk)', e(X.qual || `Collection survey · ${d.period.short}`), '', fit(880,14))}
  ${S.length ? spines + `<div class="ab" style="left:90px;right:90px;top:${shelf}px;height:34px;background:var(--to);box-shadow:0 10px 14px rgba(40,25,10,.3)"></div>` + S.map(card).join('') + A(`left:130px;top:${shelf + 50}px;font-size:20px;color:var(--dk)`, 'Spine width drawn to page count') : ''}
  ${au ? A(`left:${S.length ? 130 : 110}px;top:${S.length ? 1030 : 360}px;width:${S.length ? 820 : 860}px;padding:22px 30px;transform:rotate(-.8deg)`, `
     <div style="font-size:22px;font-weight:700;color:var(--ru)">LONGEST AUDIOBOOK${X.aKnown < X.aOf ? ` · ${n(X.aKnown)} OF ${n(X.aOf)} DURATIONS ON FILE` : ''}</div>
     <div style="display:flex;justify-content:space-between;align-items:baseline;gap:20px;margin-top:8px"><span class="h"${fit(500,30)} style="font-size:${S.length ? 58 : 100}px;color:var(--na)">${e(au.t)}</span><b style="font-size:${S.length ? 40 : 70}px;white-space:nowrap">${e(hrs42(au.alen))}</b></div>
     <div style="font-size:22px;margin-top:4px"${fit(740,12)}>${e(au.a.join(' & '))}</div>`, 'card') : ''}
  ${lcFoot(c, d.period.short)}`; };

const lcUnfinished = (d,c) => { const U = d.lib.dnf, X = U.items.slice(0, 4), more = U.n - X.length, k = X.length, sh = Math.min(k === 1 ? 300 : k === 2 ? 260 : 200, (640 - 24 * (k - 1)) / k), rot = [-1.4, 1, -.6, 1.3], fz = sh / 200;
  return `
  <div class="bg paper"></div>
  ${A('left:96px;top:88px;font-size:90px;line-height:1.02;color:var(--fo);font-style:italic', 'Returned early', 'c', fit(880,44))}
  ${A('left:100px;top:206px;font-size:27px;color:var(--dk)', `${n(U.n)} ${pl(U.n, 'book', 'books')} set aside · ${n(U.C)} finished · ${e(d.period.short)}`, '', fit(880,14))}
  ${X.map((x, i) => A(`left:${110 + (i % 2) * 30}px;top:${300 + i * (sh + 24)}px;width:830px;height:${sh}px;padding:20px 30px;background:#F2E6B8;transform:rotate(${rot[i]}deg);box-shadow:0 8px 18px rgba(40,25,10,.22);background-image:repeating-linear-gradient(transparent 0 37px,rgba(36,52,90,.14) 37px 39px);background-position:0 60px`, `
     <div style="display:flex;justify-content:space-between;font-size:20px;font-weight:700;color:var(--dk)"><span>DATE DUE SLIP</span><span>${e(x.f === 'audiobook' ? 'AUDIO' : x.f === 'ebook' ? 'E-EDITION' : 'VOLUME')}</span></div>
     <div style="font-size:${Math.round(34 * fz)}px;font-weight:700;margin-top:${Math.round(12 * fz)}px"${fit(520,16)}>${e(x.t.toUpperCase())}</div>
     <div style="font-size:${Math.round(22 * Math.min(1.3, fz))}px;margin-top:4px"${fit(520,12)}>${e(x.a.join(' & '))}</div>
     <div class="h" style="font-size:${Math.round(42 * fz)}px;color:var(--na);margin-top:6px"${fit(520,20)}>${e(dnfProg(x))}</div>
     <div class="stamp" style="position:absolute;right:34px;top:${sh / 2 - 44 * Math.min(1.3, fz)}px;font-size:${Math.round(24 * Math.min(1.3, fz))}px;text-align:center;line-height:1.1;transform:rotate(-7deg)">Returned<br>${e(x.ab ? dTxt(x.ab).toUpperCase() : 'UNDATED')}</div>`)).join('')}
  ${A('left:150px;top:990px;width:780px;padding:26px 34px;transform:rotate(.8deg);background-image:repeating-linear-gradient(transparent 0 43px,rgba(36,52,90,.12) 43px 45px);background-position:0 70px', `
     <div style="font-size:22px;font-weight:700;color:var(--ru);border-bottom:3px solid rgba(168,71,34,.5);padding-bottom:8px">CIRCULATION SUMMARY · ${e(d.period.short.toUpperCase())}</div>
     <div class="lead" style="font-size:28px;margin-top:14px"><span>Returned finished</span><i></i><b>${n(U.C)}</b></div>
     <div class="lead" style="font-size:28px;margin-top:6px"><span>Returned early</span><i></i><b>${n(U.n)}</b></div>
     <div style="font-size:20px;margin-top:14px;color:var(--dk)">${more > 0 ? `+${n(more)} more slips on file. ` : ''}No reasons on file. None assumed.</div>`, 'card')}
  ${lcFoot(c, 'Unfinished business')}`; };

const lcChapters = (d,c) => { const T = d.lib.tl, B = T.B, nb = B.length, peak = new Set(T.peak.map(b => b.key)), rh = Math.min(64, 720 / nb), marks = T.max <= 14;
  const lab = b => (T.unit === 'week' ? b.label : (b.full || b.label)).toUpperCase();
  const mw = Math.min(30, 420 / Math.max(1, T.max) - 6);
  return `
  <div class="bg paper"></div>
  ${A('left:96px;top:88px;font-size:90px;line-height:1.02;color:var(--fo);font-style:italic', e(T.title), 'c', fit(880,44))}
  ${A('left:100px;top:206px;font-size:27px;color:var(--dk)', `Date-due card · books returned finished · ${e(d.period.short)}`, '', fit(880,14))}
  ${A('left:96px;top:290px;width:888px;height:900px;padding:32px 40px;transform:rotate(.6deg)', `
     <div style="display:grid;grid-template-columns:230px minmax(0,1fr);font-size:22px;font-weight:700;color:var(--dk);border-bottom:3px solid rgba(168,71,34,.6);padding-bottom:10px"><span>${e(T.unit.toUpperCase())}</span><span>STAMPED</span></div>
     ${B.map(b => `<div style="height:${rh}px;display:grid;grid-template-columns:230px minmax(0,1fr) auto;align-items:center;border-bottom:2px solid rgba(36,52,90,.18)">
        <span style="font-size:${Math.min(26, rh * .5)}px"${fit(220,10)}>${e(lab(b))}</span>
        <span style="display:flex;gap:6px;align-items:center">${marks ? Array.from({length:b.count}, (_, j) => `<i style="display:block;width:${mw}px;height:${Math.min(36, rh * .6)}px;border:3px solid var(--ru);opacity:.85;transform:rotate(${(j % 3) - 1}deg)"></i>`).join('') : `<i style="display:block;height:${Math.min(26, rh * .45)}px;width:${b.count / T.max * 460}px;background:var(--ru);opacity:.85"></i>`}${b.count ? `<b style="font-size:${Math.min(24, rh * .45)}px;margin-left:8px">${n(b.count)}</b>` : ''}</span>
        <span class="h" style="font-size:${Math.min(38, rh * .7)}px;color:var(--na)">${peak.has(b.key) && T.peak.length <= 3 ? 'busiest!' : ''}</span></div>`).join('')}
     <div style="font-size:21px;line-height:1.5;color:var(--dk);margin-top:16px"${fitv(70,12)}>${T.unplaced ? `${n(T.unplaced)} ${pl(T.unplaced, 'book', 'books')} returned without a ${T.unit === 'week' ? 'full date' : T.unit} stamped, not shown. ` : ''}Each mark is one finished book.</div>`, 'card')}
  ${lcFoot(c, `${n(T.placed)} stamped`)}`; };

/* ======================= BY THE NUMBERS ======================= */
const bnFoot = (c, d) => `<div class="hr" style="top:1214px;height:1px"></div>${A('left:72px;top:1240px;width:936px', [c.brand, d.who, d.period.short].filter(Boolean).map(e).join(' / '), 'm', fit(936,16))}`;
const bnHead = (title, right) => `${A('left:72px;top:64px;font-size:132px', title, 'n', fit(580,60))}${A('right:72px;top:98px;text-align:right;font-size:22px;max-width:330px', right, 'm', fitv(64,12))}<div class="hr" style="top:200px"></div>`;

const bnBooks = (d,c) => { const H = d.lib.hl, X = H.items, k = X.length;
  const bar = x => x.rt == null ? `<div class="m" style="font-size:20px;color:var(--gr);margin-top:12px">Unrated</div>` : `<div style="display:flex;align-items:center;gap:14px;margin-top:12px"><div style="position:relative;flex:1;height:18px;background:var(--lg)"><div style="position:absolute;left:0;top:0;bottom:0;width:${x.rt / 5 * 100}%;background:${x.rt === 5 ? 'var(--or)' : 'var(--ch)'}"></div></div><span class="m" style="font-size:22px;white-space:nowrap">${e(stars(x.rt))} / 5</span></div>`;
  if (k === 1) { const x = X[0];
    return `<div class="bg" style="background:var(--off)"></div>
  ${bnHead(`Defining<span style="color:var(--or)">.</span>`, `${e(H.label)}<br>1 book`)}
  ${A('left:72px;top:250px', cover42(d, x, 440, 660, bnFB))}
  ${A('left:560px;top:250px;width:448px', `<div class="m">${x.fav ? 'Favorite' : '01'}</div>
     <div class="n" style="font-size:300px;color:var(--or);margin-top:20px">${x.rt == null ? '—' : e(stars(x.rt))}</div>
     <div class="m" style="margin-top:16px">${x.rt == null ? 'Unrated' : 'Rating / 5'}</div>
     <div style="font-size:64px;font-weight:800;letter-spacing:-.025em;line-height:1;margin-top:60px"${fitv(200,28)}>${e(x.t)}</div>
     <div class="m" style="margin-top:14px"${fit(448,14)}>${e(byl42(x))}</div>`, '', box(448, 900))}
  ${A('left:72px;top:1150px;width:936px;color:var(--gr)', H.kind === 'picks' ? 'Chosen by the reader' : 'Selected from personal ratings, not marked as favorite', 'm', fit(936,14))}
  ${bnFoot(c, d)}`; }
  const top = 240, rh = (1130 - top) / k, th = Math.min(200, rh - 28), tw = th / 1.5;
  return `<div class="bg" style="background:var(--off)"></div>
  ${bnHead(`Defining<span style="color:var(--or)">.</span>`, `${e(H.label)}<br>${n(k)} books${H.more ? ` + ${n(H.more)}` : ''}`)}
  ${X.map((x, i) => A(`left:72px;top:${top + i * rh}px;width:936px;height:${rh - 14}px;display:grid;grid-template-columns:120px ${tw}px minmax(0,1fr);column-gap:28px;align-items:center;${i ? 'border-top:2px solid var(--ch);padding-top:12px' : ''}`,
    `<div class="n" style="font-size:${Math.min(120, rh * .6)}px;color:${x.fav ? 'var(--or)' : 'var(--ch)'}">${String(i + 1).padStart(2, '0')}</div>
     ${cover42(d, x, tw, th, bnFB)}
     <div style="min-width:0"><div class="m" style="font-size:20px;color:${x.fav ? 'var(--or)' : 'var(--gr)'}">${x.fav ? 'Favorite' : H.kind === 'picks' ? 'Chosen' : 'By rating'}</div>
       <div style="font-size:${k > 3 ? 46 : 56}px;font-weight:800;letter-spacing:-.025em;line-height:1;margin-top:6px"${fit(560,24)}>${e(x.t)}</div>
       <div class="m" style="font-size:22px;margin-top:8px"${fit(560,12)}>${e(byl42(x))}</div>${bar(x)}</div>`, '', box(936, rh - 14))).join('')}
  ${A('left:72px;top:1150px;width:936px;color:var(--gr)', H.kind === 'picks' ? 'Chosen by the reader' : 'Selected from personal ratings. Not marked as favorites unless chosen.', 'm', fit(936,14))}
  ${bnFoot(c, d)}`; };

const bnEras = (d,c) => { const E = d.lib.eras, X = E.items, k = X.length, S = E.segLabels, ns = S.length, stable = E.mode === 'stable';
  const L = 72, W = 936, cw = W / ns, top = 300, rh = Math.min(280, 620 / k), cols = ['var(--co)', 'var(--or)', 'var(--ch)', 'var(--gr)'];
  const grid = S.map((_, j) => `<div class="ab" style="left:${L + j * cw}px;top:${top}px;width:1px;height:${rh * k + 20}px;background:var(--lg)"></div>`).join('');
  const rows = X.map((it, i) => { const st = stable ? 0 : it.at - it.segs + 1, sp = stable ? ns : it.segs, y = top + i * rh;
    const bars = stable ? S.map((_, j) => `<div class="ab" style="left:${L + j * cw + 4}px;top:${y + rh * .42}px;width:${cw - 8}px;height:${rh * .38}px;${E.withD[j] ? `background:${cols[0]}` : `background:repeating-linear-gradient(45deg,var(--lg) 0 6px,transparent 6px 12px)`}"></div>`).join('')
      : `<div class="ab" style="left:${L + st * cw + 4}px;top:${y + rh * .42}px;width:${sp * cw - 8}px;height:${rh * .38}px;background:${cols[i]}"></div>`;
    return `${A(`left:${L}px;top:${y + 10}px;width:${W}px;display:flex;justify-content:space-between;align-items:baseline;gap:20px`, `<span style="font-size:${Math.min(52, rh * .26)}px;font-weight:800;letter-spacing:-.02em"${fit(680,22)}>${e(it.name)}</span><span class="m" style="font-size:22px;white-space:nowrap">${stable ? `${n(E.segs)}/${n(ns)} ${e(E.unitWord)}s` : `${n(it.n)}/${n(it.of)}`}</span>`)}${bars}`; }).join('');
  const ay = top + rh * k + 30;
  return `<div class="bg" style="background:var(--off)"></div>
  ${bnHead(`Eras<span style="color:var(--or)">.</span>`, `${e(E.kind === 'genre' ? 'Genre' : 'Format')} by ${e(E.unitWord)}<br>${e(d.period.short)}`)}
  ${grid}${rows}
  <div class="hr" style="top:${ay}px;height:2px"></div>
  ${S.map((s, j) => A(`left:${L + j * cw}px;top:${ay + 14}px;width:${cw}px;text-align:center`, `<div${fit(cw - 6, 10)} style="font-size:22px">${e(s)}</div><div style="font-size:18px;color:var(--gr);margin-top:4px">${n(E.segN[j])} bk</div>`, 'm')).join('')}
  ${A('left:72px;top:1120px;width:936px;color:var(--gr)', `Era = the leading ${e(E.kind)} in a ${e(E.unitWord)} with 3+ classified books; neighbors with the same leader merge.${stable ? ' Hatched: too few books to call.' : ''}`, 'm', fitv(80,14))}
  ${bnFoot(c, d)}`; };

const bnBetween = (d,c) => { const B = d.lib.btl, T = btlText(d), G = B.groups.filter(g => g.rated > 0);
  const L = 160, Tp = 540, W = 820, Hh = 440, mxC = Math.max(...G.map(g => g.count)) || 1, cMax = Math.max(4, Math.ceil(mxC * 1.15));
  const lo = Math.max(0, Math.floor((Math.min(...G.map(g => g.avg)) - .5) * 2) / 2), yr = 5 - lo || 1;
  const X = v => L + v / cMax * W, Y = v => Tp + (5 - v) / yr * Hh;
  const ticksY = []; for (let v = lo; v <= 5.001; v += yr > 2 ? 1 : .5) ticksY.push(v);
  const ticksX = []; const sx = cMax > 12 ? Math.ceil(cMax / 6) : cMax > 6 ? 2 : 1; for (let v = 0; v <= cMax; v += sx) ticksX.push(v);
  const pt = g => { const isA = g.label === B.a.label, isB = g.label === B.b.label, r = isA || isB ? 22 : 14, col = isA ? 'var(--or)' : isB ? 'var(--co)' : 'var(--ch)';
    return `<div class="ab" style="left:${X(g.count) - r}px;top:${Y(g.avg) - r}px;width:${r * 2}px;height:${r * 2}px;border-radius:50%;${g.rated >= 3 ? `background:${col}` : `box-shadow:inset 0 0 0 3px ${col}`}"></div>`; };
  const tag = (g, col, txt) => { const x = X(g.count), right = x > L + W * .6;
    return A(`${right ? `right:${1080 - x + 34}px;text-align:right` : `left:${x + 34}px`};top:${Y(g.avg) - 26}px;color:${col}`, `<div style="font-size:30px;font-weight:800"${fit(420,16)}>${e(g.label)}</div><div class="m" style="font-size:20px">${e(txt)}</div>`); };
  return `<div class="bg" style="background:var(--off)"></div>
  ${bnHead(`Read <span style="color:var(--or)">vs</span> rated.`, `${e(B.label[0].toUpperCase() + B.label.slice(1))}s with ratings<br>${e(d.period.short)}`)}
  ${A('left:72px;top:232px;width:936px;font-size:58px;font-weight:800;letter-spacing:-.025em;line-height:1.02', e(T.head), '', fitv(130,30))}
  ${ticksY.map(v => `<div class="ab" style="left:${L}px;top:${Y(v)}px;width:${W}px;height:1px;background:var(--lg)"></div>${A(`left:72px;top:${Y(v) - 14}px;width:70px;text-align:right`, (Math.round(v * 10) / 10).toFixed(1), 'm', '')}`).join('')}
  <div class="ab" style="left:${L}px;top:${Tp}px;width:2px;height:${Hh}px;background:var(--ch)"></div><div class="ab" style="left:${L}px;top:${Tp + Hh}px;width:${W}px;height:2px;background:var(--ch)"></div>
  ${ticksX.map(v => A(`left:${X(v) - 30}px;top:${Tp + Hh + 10}px;width:60px;text-align:center`, n(v), 'm')).join('')}
  ${A(`left:${L}px;top:${Tp + Hh + 48}px`, 'Books completed', 'm')}${A(`left:72px;top:${Tp - 44}px`, 'Average rating', 'm')}
  ${G.map(pt).join('')}
  ${tag(B.a, 'var(--or)', `Most read · avg ${stars(B.a.avg)}`)}${tag(B.b, 'var(--co)', `Rated highest · ${n(B.b.count)} ${pl(B.b.count, 'book', 'books')}`)}
  ${A('left:72px;top:1086px;width:936px;font-size:28px;font-weight:600;line-height:1.2', e(B.support), '', fitv(70,16))}
  ${A('left:72px;top:1166px;width:936px;color:var(--gr)', 'Filled: 3+ rated books. Hollow: fewer, shown but not compared.', 'm', fit(936,12))}
  ${bnFoot(c, d)}`; };

const bnExtremes = (d,c) => { const X = d.lib.ext, au = X.aLong, lens = X.lens || [], mx = lens.length ? Math.max(...lens) : 1, L = 72, W = 936, ay = 470;
  const px = v => L + v / mx * W;
  const ticks = lens.map(v => `<div class="ab" style="left:${px(v) - 1}px;top:${ay - 40}px;width:3px;height:80px;background:var(--gr);opacity:.55"></div>`).join('');
  const mark = (b, col, up) => b ? `<div class="ab" style="left:${px(b.len) - 4}px;top:${up ? ay - 100 : ay - 40}px;width:8px;height:140px;background:${col}"></div>` : '';
  const stat = (lab, b, col, left) => b ? A(`left:${left}px;top:620px;width:440px`, `<div class="m" style="color:${col}">${lab}</div><div class="n" style="font-size:200px;color:${col};margin-top:10px">${n(b.len)}</div><div class="m" style="margin-top:8px">pages</div>
     <div style="font-size:44px;font-weight:800;letter-spacing:-.02em;line-height:1.02;margin-top:22px"${fitv(96,22)}>${e(b.t)}</div><div class="m" style="font-size:21px;margin-top:8px"${fit(440,12)}>${e(b.a.join(' & '))}</div>`, '', box(440, 420)) : '';
  return `<div class="bg" style="background:var(--off)"></div>
  ${bnHead(`Range<span style="color:var(--or)">.</span>`, lens.length ? `Edition page counts<br>${n(X.known)}/${n(X.of)} known` : `Audiobook durations<br>${n(X.aKnown)}/${n(X.aOf)} known`)}
  ${lens.length ? `${ticks}<div class="ab" style="left:${L}px;top:${ay}px;width:${W}px;height:2px;background:var(--ch)"></div>${mark(X.long, 'var(--or)', true)}${mark(X.short, 'var(--co)', false)}
    ${X.avg ? `<div class="ab" style="left:${px(X.avg)}px;top:${ay - 70}px;width:0;height:140px;border-left:3px dashed var(--ch)"></div>${A(`left:${Math.min(px(X.avg) + 10, 860)}px;top:${ay + 50}px`, `avg ${n(X.avg)}`, 'm')}` : ''}
    ${A(`left:${L}px;top:${ay + 50}px`, '0', 'm')}${A(`right:72px;top:${ay - 140}px`, `${n(mx)} pages`, 'm')}
    ${A(`left:${L}px;top:270px;width:${W}px;color:var(--gr)`, `Each tick is one book with a known page count${lens.length < X.of ? `; ${n(X.of - lens.length)} more unknown` : ''}`, 'm', fit(W,12))}
    ${stat('Longest', X.long, 'var(--or)', 72)}${stat('Shortest', X.short, 'var(--co)', 568)}` : ''}
  ${au ? A(`left:72px;top:${lens.length ? 1060 : 300}px;width:936px;${lens.length ? 'border-top:2px solid var(--ch);padding-top:18px;' : ''}display:flex;justify-content:space-between;align-items:flex-end;gap:24px`, `<div style="min-width:0"><div class="m">Longest audiobook</div><div style="font-size:${lens.length ? 44 : 90}px;font-weight:800;letter-spacing:-.02em;margin-top:8px"${fit(600,22)}>${e(au.t)}</div><div class="m" style="font-size:21px;margin-top:6px"${fit(600,12)}>${e(au.a.join(' & '))}</div></div>
     <div class="n" style="font-size:${lens.length ? 120 : 260}px;color:var(--or)">${e(hrs42(au.alen))}</div>`, '', box(936, lens.length ? 140 : 600)) : ''}
  ${bnFoot(c, d)}`; };

const bnUnfinished = (d,c) => { const U = d.lib.dnf, tot = U.C + U.n, per = tot > 180 ? Math.ceil(tot / 180) : 1, cells = Math.ceil(U.C / per) + Math.ceil(U.n / per);
  const colsN = cells > 90 ? 20 : cells > 40 ? 15 : cells > 12 ? 10 : 6, sz = Math.min(150, (936 - (colsN - 1) * 8) / colsN), fin = Math.ceil(U.C / per);
  const X = U.items.slice(0, 3), more = U.n - X.length, wy = 260, rowsN = Math.ceil(cells / colsN), wh = rowsN * (sz + 8);
  const sq = Array.from({length:cells}, (_, i) => `<i style="display:block;width:${sz}px;height:${sz}px;background:${i < fin ? 'var(--ch)' : 'var(--or)'}"></i>`).join('');
  const ly = Math.min(760, wy + wh + 70);
  return `<div class="bg" style="background:var(--off)"></div>
  ${bnHead(`Unfinished<span style="color:var(--or)">.</span>`, `${n(U.n)} set aside<br>${n(U.C)} finished`)}
  ${A(`left:72px;top:${wy}px;width:936px;display:flex;flex-wrap:wrap;gap:8px`, sq, '', box(936, 440))}
  ${A(`left:72px;top:${Math.min(wy + wh + 14, 716)}px;width:936px;display:flex;gap:34px`, `<span><i style="display:inline-block;width:18px;height:18px;background:var(--ch);margin-right:10px"></i>Finished</span><span><i style="display:inline-block;width:18px;height:18px;background:var(--or);margin-right:10px"></i>Set aside</span>${per > 1 ? `<span>1 square = ${per} books</span>` : ''}`, 'm')}
  ${A(`left:72px;top:${ly}px;width:936px`, X.map(x => { const p = x.ppg != null && x.epg ? Math.min(1, x.ppg / x.epg) : null;
     return `<div style="border-top:2px solid var(--ch);padding:14px 0 16px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:20px"><span style="font-size:${X.length === 1 ? 64 : 40}px;font-weight:800;letter-spacing:-.02em"${fit(600,20)}>${e(x.t)}</span><span class="m" style="font-size:20px;white-space:nowrap">${e(x.ab ? dTxt(x.ab) : 'No date')}</span></div>
       <div class="m" style="font-size:20px;margin-top:4px"${fit(936,12)}>${e(x.a.join(' & '))} · ${e(dnfProg(x))}</div>
       ${p != null ? `<div style="position:relative;height:16px;background:var(--lg);margin-top:10px;height:${X.length === 1 ? 40 : 16}px"><div style="position:absolute;left:0;top:0;bottom:0;width:${p * 100}%;background:var(--or)"></div></div>` : ''}</div>`; }).join('') + (more > 0 ? `<div class="m">+${n(more)} more</div>` : ''), '', box(936, 1190 - ly))}
  ${bnFoot(c, d)}`; };

const bnChapters = (d,c) => { const T = d.lib.tl, B = T.B, nb = B.length, peak = new Set(T.peak.map(b => b.key));
  const L = 150, W = 858, top = 330, Hh = 520, base = top + Hh, gap = nb > 20 ? 4 : 12, bw = (W - gap * (nb - 1)) / nb;
  const step = T.max > 10 ? Math.ceil(T.max / 5) : T.max > 5 ? 2 : 1, ticks = []; for (let v = 0; v <= T.max; v += step) ticks.push(v);
  const Y = v => base - v / T.max * Hh, every = nb > 16 ? Math.ceil(nb / 12) : 1;
  const lab = b => T.unit === 'week' ? b.short : b.label;
  const active = B.filter(b => b.count).length;
  const stat = (k2, v, s) => `<div style="min-width:0"><div class="m" style="font-size:22px;color:var(--gr)">${k2}</div><div class="n" style="font-size:96px;margin-top:6px"${fit(290,40)}>${v}</div><div class="m" style="font-size:20px;margin-top:6px"${fit(290,10)}>${s}</div></div>`;
  return `<div class="bg" style="background:var(--off)"></div>
  ${bnHead(e(T.title[0].toUpperCase() + T.title.slice(1)) + `<span style="color:var(--or)">.</span>`, `Books finished per ${e(T.unit)}<br>${e(d.period.short)}`)}
  ${ticks.map(v => `<div class="ab" style="left:${L}px;top:${Y(v)}px;width:${W}px;height:1px;background:var(--lg)"></div>${A(`left:72px;top:${Y(v) - 16}px;width:60px;text-align:right`, n(v), 'm')}`).join('')}
  ${B.map((b, i) => { const h = b.count / T.max * Hh, x = L + i * (bw + gap), on = peak.has(b.key);
    return `${b.count ? `<div class="ab" style="left:${x}px;top:${base - h}px;width:${bw}px;height:${h}px;background:${on ? 'var(--or)' : 'var(--ch)'}"></div>` : ''}
      ${b.count && bw >= 34 ? A(`left:${x}px;top:${base - h - 54}px;width:${bw}px;text-align:center;font-size:${Math.min(48, bw * .7)}px;color:${on ? 'var(--or)' : 'var(--ch)'}`, n(b.count), 'n') : ''}
      ${i % every === 0 ? A(`left:${x - 10}px;top:${base + 14}px;width:${bw + 20}px;text-align:center;font-size:${Math.min(22, Math.max(14, bw * .4))}px`, `<span${fit(bw + 20, 9)}>${e(lab(b))}</span>`, 'm') : ''}`; }).join('')}
  <div class="ab" style="left:${L}px;top:${base}px;width:${W}px;height:3px;background:var(--ch)"></div>
  ${A('left:72px;top:950px;width:936px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:32px;border-top:2px solid var(--ch);padding-top:20px', stat('Peak', `${n(T.max)}`, T.peak.length > 3 ? `${n(T.peak.length)} ${T.unit}s tied` : listOr(T.peak.map(b => T.unit === 'week' ? b.label : (b.full || b.label)))) + stat(`Active ${T.unit}s`, `${n(active)}/${n(nb)}`, `with at least one finish`) + stat('Longest run', n(T.streak), `consecutive ${pl(T.streak, T.unit, T.unit + 's')} with a finish`), '', box(936, 200))}
  ${A('left:72px;top:1166px;width:936px;color:var(--gr)', T.unplaced ? `${n(T.unplaced)} ${pl(T.unplaced, 'finish', 'finishes')} without a ${T.unit === 'week' ? 'full date' : T.unit} not charted. Gaps mean nothing recorded, not no reading.` : 'Gaps mean nothing recorded, not no reading.', 'm', fit(936,12))}
  ${bnFoot(c, d)}`; };

/* append after That’s a Wrap, matching the SLIDES order (books, eras, between, extremes, unfinished, chapters) */
REMIX.push(rxBooks, rxEras, rxBetween, rxExtremes, rxUnfinished, rxChapters);
LITERARY.push(leBooks, leEras, leBetween, leExtremes, leUnfinished, leChapters);
LIBRARY.push(lcBooks, lcEras, lcBetween, lcExtremes, lcUnfinished, lcChapters);
NUMBERS.push(bnBooks, bnEras, bnBetween, bnExtremes, bnUnfinished, bnChapters);
