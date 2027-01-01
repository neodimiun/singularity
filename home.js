/* Singularity Tracker: the home page. The date, the wait chart and the "how the date has moved" chart.
 *
 * Two SVG charts drawn from data/main_chart.json through omega.js; no other data and no library. Blue is what happened,
 * amber is the estimate. The numbers typed here are layout only.
 */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const hero = $('hm-hero');
  if (!hero || !window.SingularityOmega || !window.fetch) return;

  const DAY = 864e5, YRD = 365.2425;
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const isoMs = (s) => Date.parse(s + 'T00:00:00Z');
  const parts = (t) => { const d = new Date(t); return { y: d.getUTCFullYear(), m: MON[d.getUTCMonth()], d: d.getUTCDate() }; };
  const fmt = (t) => { const p = parts(t); return p.m + ' ' + p.d + ', ' + p.y; };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const lerp = (a, b, k) => a + (b - a) * k;
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  // a wait in days, in words
  function span(d) {
    if (d < 14) return plural(Math.max(1, Math.round(d)), 'day');
    if (d < 60) return plural(Math.round(d / 7), 'week');
    if (d < 700) return plural(Math.round(d / 30.44), 'month');
    const y = d / YRD;
    return y < 10 ? (Math.round(y * 10) / 10) + ' years' : years(y) + ' years';
  }
  function years(y) {
    const r = (v) => Number(v.toPrecision(2)).toLocaleString('en-US');
    return y >= 1e9 ? r(y / 1e9) + ' billion' : y >= 1e6 ? r(y / 1e6) + ' million' : r(y);
  }

  fetch('data/main_chart.json', { cache: 'no-cache' }).then((r) => {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(run).catch((e) => {
    hero.dataset.state = 'none';
    $('hm-date').textContent = 'The date could not be loaded.';
    if (window.console) console.warn('home:', e);
  });

  function run(D) {
    const OM = window.SingularityOmega(D);
    const list = (D.card_range && D.card_range.reference_list) || (D.lists && D.lists.default);
    const o = OM.of(list), dated = OM.omegaDated(o);
    renderDate(o, dated);
    const wait = D.lists && D.lists[list] && D.kurzweil && D.kurzweil.rows ? waitChart(D, OM, list, dated ? o : null) : null;
    if (!wait) $('hm-wait').hidden = true;
    if (!renderWatch(D)) $('hm-watch').hidden = true;
    const moved = o && o.trail.length > 2 ? movedChart(D, o) : null;
    if (!moved) $('hm-moved').hidden = true;
    window.__home = { o, wait, moved };
  }

  function renderDate(o, dated) {
    hero.dataset.state = dated ? 'ok' : 'none';
    $('hm-date').textContent = dated ? fmt(o.tm) : 'No date right now';
    if (!dated || !o.cal) return;
    const a = parts(o.tlo), b = parts(o.thi);
    $('hm-range').innerHTML = '<span>Fitted estimate, updated weekly.</span> <span>Rough 50% range: ' + (a.y === b.y ? a.m : a.m + ' ' + a.y) + ' to ' + b.m + ' ' + b.y + ' (provisional)</span>';
  }

  /* ------------------------------------------------------------ dates to watch
   * A listed day is its registry row's date minus a fixed number of days (site/watch_panel.py), so a refit never moves it. */
  function renderWatch(D) {
    const w = D.watch;
    if (!w || w.status !== 'ok') return false;
    const T0 = isoMs(D.today), rows = (D.track_record && D.track_record.rows) || [], h = w.half_width_days;
    const range = (t) => {
      const a = parts(t - h * DAY), b = parts(t + h * DAY);
      return a.m + ' ' + a.d + (a.m === b.m ? '\u2013' : ' \u2013 ' + b.m + ' ') + b.d;
    };
    const next = w.upcoming.map((u) => {
      const r = rows.find((q) => q.pred_id === u.pred_id);
      return r ? { t: isoMs(r.point) - u.days_before * DAY, u } : null;
    }).filter(Boolean).sort((a, b) => a.t - b.t);
    $('hm-watch-list').innerHTML = next.map(({ t, u }) => {
      const away = Math.round((t - h * DAY - T0) / DAY);
      return '<li><b>' + range(t) + '</b><span>' + (away > 0 ? 'in ' + plural(away, 'day') : 'now') + ' (est.)</span>' + dip(u.dip, h) + '</li>';
    }).join('');
    const last = w.past[w.past.length - 1], el = $('hm-watch-last');
    if (last) {
      el.textContent = 'Last one, ' + range(isoMs(last.day)) + ': ' + plural(last.big, 'big AI release') + (last.settled ? '' : ' so far') + (last.names.length ? ' (' + last.names.join(', ') + ')' : '')
        + '. Three ordinary days bring ' + last.usual + ' on average.';
      el.hidden = false;
    }
    return next.length > 0 || !!last;
  }
  // the wave around one marked day (left to right in time), its window shaded
  function dip(v, h) {
    const W = 260, H = 64, mid = (v.length - 1) / 2, lo = Math.min.apply(null, v), hi = Math.max.apply(null, v) - lo || 1;
    const X = (i) => i / (v.length - 1) * W, Y = (q) => 6 + (1 - (q - lo) / hi) * (H - 14), half = (h + 0.5) / (v.length - 1) * W;
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><rect x="' + (X(mid) - half).toFixed(1) + '" width="' + (2 * half).toFixed(1) + '" height="' + H + '"/><path d="'
      + v.map((q, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(q).toFixed(1)).join('') + '"/></svg>';
  }

  /* A chart frame: an SVG redrawn at the box's width, one details card, pointer and arrow keys over the points.
   * draw(W, narrow) returns { html, pts: [{ x, y, k (heading), t (lines) }], label } */
  function frame(host, draw) {
    host.innerHTML = '<svg tabindex="0" role="img"></svg><div class="hm-tip" role="status" hidden></div>';
    const svg = host.firstChild, tip = host.lastChild;
    let cur = null, sel = -1, W = 0;
    function render() {
      W = Math.floor(host.clientWidth);
      if (!W) return;
      cur = draw(W, W < 620);
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + cur.h);
      svg.setAttribute('width', W); svg.setAttribute('height', cur.h);
      svg.setAttribute('aria-label', cur.label);
      svg.innerHTML = cur.html + '<circle class="ring" r="9" hidden></circle>';
      select(-1);
    }
    function select(i) {
      sel = i;
      const p = cur.pts[i], ring = svg.lastChild;
      tip.hidden = !p;
      if (!p) { ring.setAttribute('hidden', ''); return; }
      ring.removeAttribute('hidden'); ring.setAttribute('cx', p.x); ring.setAttribute('cy', p.y);
      tip.innerHTML = '<b>' + esc(p.k) + '</b>' + p.t.map((l) => '<span>' + esc(l) + '</span>').join('');
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = Math.max(0, Math.min(W - tw, p.x - tw / 2)) + 'px';
      tip.style.top = (p.y - th - 16 < 0 ? p.y + 16 : p.y - th - 16) + 'px';
    }
    function near(e) {
      const r = svg.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      let best = -1, bd = e.pointerType === 'touch' ? 34 : 22;
      cur.pts.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = i; } });
      return best;
    }
    svg.addEventListener('pointermove', (e) => { if (cur && e.pointerType !== 'touch') { const i = near(e); if (i !== sel) select(i); } });
    svg.addEventListener('pointerleave', (e) => { if (cur && e.pointerType !== 'touch') select(-1); });
    svg.addEventListener('click', (e) => { if (cur) select(near(e)); });
    svg.addEventListener('blur', () => { if (cur) select(-1); });
    svg.addEventListener('keydown', (e) => {
      if (!cur || !cur.pts.length) return;
      const n = cur.pts.length, step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (step) { e.preventDefault(); select(sel < 0 ? (step > 0 ? 0 : n - 1) : (sel + step + n) % n); } else if (e.key === 'Escape') select(-1);
    });
    if (window.ResizeObserver) new ResizeObserver(() => { if (Math.floor(host.clientWidth) !== W) render(); }).observe(host);
    render();
    return { render, select, get points() { return cur ? cur.pts : []; } };
  }

  // greedy labels: each takes the first free spot around its dot, or is left out
  function labeller(W, pts) {
    const taken = pts.map((p) => [p.x - 4, p.y - 4, p.x + 4, p.y + 4]);
    const free = (b) => b[0] >= 0 && b[2] <= W && !taken.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    return {
      block: (x0, y0, x1, y1) => taken.push([x0, y0, x1, y1]),
      put(p, text, cls) {
        const w = text.length * 7 + 4;
        for (const [dx, dy, a] of [[0, -11, 'middle'], [9, 4, 'start'], [-9, 4, 'end'], [0, 20, 'middle'], [7, -8, 'start'], [-7, -8, 'end']]) {
          const x = p.x + dx, x0 = a === 'middle' ? x - w / 2 : a === 'start' ? x : x - w, b = [x0, p.y + dy - 11, x0 + w, p.y + dy + 3];
          if (!free(b)) continue;
          taken.push(b);
          return '<text class="' + cls + '" x="' + x.toFixed(1) + '" y="' + (p.y + dy).toFixed(1) + '" text-anchor="' + a + '">' + esc(text) + '</text>';
        }
        return '';
      },
    };
  }

  /* ------------------------------------------------------------ the wait for the next big leap */
  function waitChart(D, OM, list, o) {
    const T0 = isoMs(D.today), dOf = (iso) => (isoMs(iso) - T0) / DAY;
    const days = {};
    D.lists[list].rows.filter((r) => r.used !== false).forEach((r) => (days[r.date] = days[r.date] || []).push(r.model));
    const ds = Object.keys(days).sort();
    const AI = ds.map((day, i) => {
      const open = i === ds.length - 1, g = open ? Math.max(1, -dOf(day)) : dOf(ds[i + 1]) - dOf(day), name = days[day].join(' + ');
      return { d: dOf(day), g, open, name, short: days[day][0], k: name, t: [fmt(isoMs(day)), open ? span(g) + ' so far, next one not out yet' : 'Next one: ' + span(g) + ' later'] };
    });
    const KZ = D.kurzweil.rows.map((r) => ({
      d: -r.years_before_today * YRD, g: r.time_to_next_event_years * YRD, old: true, name: r.label, short: r.label, rank: r.key ? r.label_rank : 99, k: r.label,
      t: ['About ' + years(r.years_before_today) + ' years ago', 'Next leap: ' + span(r.time_to_next_event_years * YRD) + ' later'],
    }));
    const fit = o ? OM.fitFor(list) : null, F = fit && !fit.none ? fit : null;
    const lo = o && o.cal ? (o.tlo - T0) / DAY : null, hi = o && o.cal ? (o.thi - T0) / DAY : null;
    const zero = F ? F.tsD : 60;   // the day the wait hits zero; without a date, only a spacer after today
    // two views of the same points: x is plain time in the AI era, and log time before the date for all of history
    const V = {
      ai: { d0: AI[0].d - 45, d1: Math.max(zero, hi || 0) + 40, gMax: 1500, ticks: [[0, '0'], [1, '1 day'], [7, '1 week'], [30.44, '1 month'], [YRD, '1 year']] },
      all: { gMax: 6e9 * YRD, ticks: [[1, '1 day'], [YRD, '1 year'], [1e3 * YRD, '1K yrs'], [1e6 * YRD, '1M yrs'], [1e9 * YRD, '1B yrs']] },
    };
    const U0 = Math.log(6e9 * YRD), U1 = Math.log(Math.max(8, zero * 0.12));
    let view = 'ai', mix = 0, raf = 0;   // mix: 0 = AI era, 1 = all of history

    const fr = frame($('hm-wait-plot'), draw);
    function draw(W, N) {
      const H = N ? 330 : 440, L = N ? 52 : 72, R = 12, T = 22, B = 34, PW = W - L - R, PH = H - T - B;
      const xa = (d) => L + Math.max(-0.4, (d - V.ai.d0) / (V.ai.d1 - V.ai.d0)) * PW;
      const xh = (d) => L + (U0 - Math.log(Math.max(1e-6, zero - d))) / (U0 - U1) * PW;
      const yIn = (v, g) => T + (1 - Math.log1p(g) / Math.log1p(v.gMax)) * PH;   // log(1 + days): even steps, and a real zero
      const X = (d) => (mix === 0 ? xa(d) : mix === 1 ? xh(d) : lerp(xa(d), Math.min(W + 40, xh(d)), mix));
      const Y = (g) => lerp(yIn(V.ai, g), yIn(V.all, g), mix);
      const still = mix === 0 || mix === 1, v = mix < 0.5 ? V.ai : V.all, floor = T + PH;
      let s = '<defs><clipPath id="hm-clip"><rect x="' + L + '" y="0" width="' + (W - L) + '" height="' + (floor + 1) + '"/></clipPath></defs>';
      v.ticks.forEach(([g, lab]) => {
        const y = Y(g).toFixed(1);
        s += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '"/><text class="ax" x="' + (L - 8) + '" y="' + (+y + 4) + '" text-anchor="end">' + lab + '</text>';
      });
      if (mix === 0) {
        for (let y = parts(T0 + V.ai.d0 * DAY).y + 1; ; y++) {
          const d = (Date.UTC(y, 0, 1) - T0) / DAY; if (d > V.ai.d1) break;
          if (!N || xa(d) + 14 < W) s += '<text class="ax" x="' + xa(d).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle">' + (N ? '\u2019' + String(y).slice(2) : y) + '</text>';
        }
      } else if (mix === 1) {
        (N ? [1e9, 1e6, 1e3, 10] : [1e9, 1e7, 1e5, 1e3, 100, 10, 1]).forEach((y) => {
          const lab = y >= 1e9 ? '1 billion' : y >= 1e6 ? years(y) : y.toLocaleString('en-US');
          s += '<text class="ax" x="' + xh(-y * YRD).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle">' + lab + (y === 1e9 && !N ? ' years ago' : '') + '</text>';
        });
      }
      const xT = X(0);
      if (lo != null && mix === 0) s += '<rect class="band" x="' + xa(lo).toFixed(1) + '" y="' + T + '" width="' + (xa(hi) - xa(lo)).toFixed(1) + '" height="' + PH + '"/>';
      s += '<line class="today" x1="' + xT.toFixed(1) + '" x2="' + xT.toFixed(1) + '" y1="' + T + '" y2="' + floor + '"/><text class="now" x="' + xT.toFixed(1) + '" y="' + (T - 8) + '" text-anchor="middle">Today</text>';
      if (F) {
        const seg = (from, to, cls) => {
          let p = '';
          for (let i = 0; i <= 90; i++) {
            const u = lerp(Math.log(zero - from), Math.log(Math.max(1e-3, zero - to)), i / 90), d = zero - Math.exp(u), y = Y(F.g(d));
            p += (p ? 'L' : 'M') + X(d).toFixed(1) + ' ' + y.toFixed(1);
          }
          return '<path class="' + cls + '" d="' + p + '"/>';
        };
        s += '<g clip-path="url(#hm-clip)">' + seg(-4e9 * YRD, 0, 'trend') + seg(0, zero, 'trend dash') + '</g>';
      }
      const all = KZ.concat(AI).map((p) => ({ p, x: X(p.d), y: Y(p.g) })).filter((q) => q.x >= L && q.x <= W && q.y <= floor + 2);
      s += '<g clip-path="url(#hm-clip)">' + all.map((q) => '<circle class="' + (q.p.old ? 'old' : q.p.open ? 'ai open' : 'ai') + '" cx="' + q.x.toFixed(1) + '" cy="' + q.y.toFixed(1) + '" r="' + (N ? 3.6 : 4.4) + '"/>').join('') + '</g>';
      const pts = all.map((q) => ({ x: q.x, y: q.y, k: q.p.k, t: q.p.t }));
      if (still) {
        const lab = labeller(W, pts);
        lab.block(xT - 24, 0, xT + 24, T);
        if (F && mix === 0) {
          const xz = xa(zero);
          s += '<circle class="zero" cx="' + xz.toFixed(1) + '" cy="' + floor + '" r="' + (N ? 5 : 6) + '"/>';
          if (lo != null) s += '<text class="est" x="' + ((xa(lo) + xa(hi)) / 2).toFixed(1) + '" y="' + (T + 18) + '" text-anchor="middle">' + (xa(hi) - xa(lo) > 90 ? 'Rough range' : 'Range') + '</text>';
          pts.push({ x: xz, y: floor, k: fmt(o.tm), t: ['Where the trend hits zero', 'An estimate, not a forecast'] });
        }
        if (F && mix === 1 && !N) s += '<text class="est" x="' + (W - R) + '" y="' + (floor - 12) + '" text-anchor="end">' + fmt(o.tm) + ' (est.)</text>';
        const order = mix === 1 ? all.filter((q) => q.p.old).sort((a, b) => a.p.rank - b.p.rank).slice(0, N ? 7 : 14)
          : [all[all.length - 1]].concat(all.slice(0, -1).sort((a, b) => b.p.g - a.p.g).slice(0, N ? 5 : 12));
        order.forEach((q, i) => {
          s += lab.put(q, q.p.short, q.p.old ? 'lab old' : 'lab');
          if (i === 0) lab.block(xT - 3, T, xT + 3, floor);   // only the latest model's name may cross the Today line
        });
      }
      return { html: s, pts, h: H, label: (view === 'ai' ? 'The wait for the next big AI model since ' + parts(T0 + AI[0].d * DAY).y : 'The wait for the next leap, from the first life on Earth to today')
        + '. ' + plural(all.length, 'dot') + '; the latest waits are ' + AI.slice(-4, -1).map((p) => span(p.g)).join(', ') + '.' + (F ? ' The trend hits zero on ' + fmt(o.tm) + ', an estimate.' : '') };
    }
    function key() {
      $('hm-wait-key').innerHTML = (view === 'ai' ? '<i class="dot"></i>Each dot is a big AI model. <b>Lower = the next one came sooner.</b>'
        : '<i class="dot old"></i>Purple: leaps picked by Ray Kurzweil, from the first life on. <i class="dot"></i>Blue: AI models. <b>Lower = the next one came sooner.</b>')
        + (F ? ' <i class="dash"></i>The trend, and where it hits zero.' : '');
    }
    function show(next) {
      if (next === view) return;
      view = next; key();
      document.querySelectorAll('#hm-view button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
      const to = view === 'all' ? 1 : 0, from = mix, t0 = performance.now(), ms = REDUCED ? 1 : 900;
      cancelAnimationFrame(raf);
      (function step(t) {
        const q = Math.min(1, Math.max(0, (t - t0) / ms)), e = q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2;
        mix = q === 1 ? to : lerp(from, to, e);
        fr.render();
        if (q < 1) raf = requestAnimationFrame(step);
      })(t0);
    }
    $('hm-view').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) show(b.dataset.view); });
    key();
    return { frame: fr, show, view: () => view, settled: () => mix === (view === 'all' ? 1 : 0), fit: F };
  }

  /* ------------------------------------------------------------ how the date has moved */
  function movedChart(D, o) {
    const tr = o.trail.filter((q) => !q.up && !q.low), T0 = isoMs(D.today), gone = tr.filter((q) => q.passed).length;
    const later = tr[tr.length - 1].tp > tr[0].tp;
    $('hm-moved-key').innerHTML = '<i class="line"></i>The date this method gives for each week since ' + parts(tr[0].tr).m + ' ' + parts(tr[0].tr).y
      + ', worked out afterwards. ' + (later ? '<b>It keeps sliding later:</b> ' : '') + gone + ' of ' + tr.length + ' of those dates have already gone by. A date worth trusting would hold still.';
    return frame($('hm-moved-plot'), (W, N) => {
      const H = N ? 260 : 320, L = N ? 60 : 72, R = N ? 10 : 24, T = 30, B = 34, PW = W - L - R, PH = H - T - B;
      const x0 = tr[0].tr, x1 = Math.max(T0, tr[tr.length - 1].tr), ys = tr.map((q) => q.tp);
      const y0 = Math.min.apply(null, ys) - 20 * DAY, y1 = Math.max(T0, Math.max.apply(null, ys)) + 20 * DAY;
      const X = (t) => L + (t - x0) / (x1 - x0) * PW, Y = (t) => T + (y1 - t) / (y1 - y0) * PH;
      const yT = Y(T0 + DAY / 2), z = tr[tr.length - 1], zx = X(z.tr), zy = Y(z.tp);
      let s = '<rect class="past" x="' + L + '" y="' + yT.toFixed(1) + '" width="' + PW + '" height="' + (T + PH - yT).toFixed(1) + '"/>';
      for (let y = parts(y0).y; y <= parts(y1).y; y++) [0, 6].forEach((m) => {
        const t = Date.UTC(y, m, 1), lab = MON[m] + ' ' + (N ? '\u2019' + String(y).slice(2) : y);
        if (t >= y0 && t <= y1 && Math.abs(Y(t) - yT) > 12) s += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(t).toFixed(1) + '" y2="' + Y(t).toFixed(1) + '"/><text class="ax" x="' + (L - 8) + '" y="' + (Y(t) + 4).toFixed(1) + '" text-anchor="end">' + lab + '</text>';
        if (t >= x0 && t <= x1 && X(t) < W - 24 && X(t) > L + 20) s += '<text class="ax" x="' + X(t).toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle">' + lab + '</text>';
      });
      s += '<line class="today" x1="' + L + '" x2="' + (W - R) + '" y1="' + yT.toFixed(1) + '" y2="' + yT.toFixed(1) + '"/><text class="now" x="' + (L - 8) + '" y="' + (yT + 4).toFixed(1) + '" text-anchor="end">Today</text>';
      s += '<text class="now" x="' + (W - R - 8) + '" y="' + (T + PH - 12) + '" text-anchor="end">Already gone by</text>';
      const pts = tr.map((q) => ({ x: X(q.tr), y: Y(q.tp), k: 'With the data up to ' + fmt(q.tr) + ': ' + fmt(q.tp) + (q.passed ? '' : ' (est.)'), t: [q.passed ? 'That day has gone by' : Math.round((q.tp - T0) / DAY) + ' days from now'] }));
      s += '<path class="trend solid" d="' + pts.map((p, i) => (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join('') + '"/>';
      s += '<circle class="zero" cx="' + zx + '" cy="' + zy + '" r="5"/><text class="est" x="' + (zx + 4) + '" y="' + (zy - 12) + '" text-anchor="end">Now: ' + fmt(z.tp) + ' (est.)</text>';
      return { html: s, pts, h: H, label: 'The date named week by week. First ' + fmt(tr[0].tp) + ', now ' + fmt(z.tp) + '. ' + gone + ' of ' + tr.length + ' dates have already gone by.' };
    });
  }
})();
