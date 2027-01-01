/* Singularity Tracker: the omega date and its curve, shared by the home page (home.js) and the charts (main_chart.js).
 *
 * SingularityOmega(D), D = data/main_chart.json. Every date is read from track_record, the registered refits; fitFor
 * only redraws the curve that belongs to a date already registered. No date or year is typed here.
 */
window.SingularityOmega = function (D) {
  'use strict';
  const DAY = 864e5, YRD = 365.2425;
  const ok = (b) => !!b && b.status === 'ok';
  const isoMs = (s) => Date.parse(s + 'T00:00:00Z');
  const TODAY_ISO = D.today, T0 = isoMs(TODAY_ISO), TODAY_MS = T0 + DAY / 2;
  const dOf = (iso) => (isoMs(iso) - T0) / DAY;   // days relative to today (negative = past)
  const TRK = D.track_record && D.track_record.status === 'ok' && Array.isArray(D.track_record.rows) && D.track_record.rows.length ? D.track_record : null;
  // the one guard for every place that names a list's latest fitted date: bounded (a missing flag is not) and not pinned
  // ('upper' or 'lower'; 'none' or a missing value is not pinned)
  const omegaDated = (o) => !!(o && o.last && o.pinned !== 'upper' && o.pinned !== 'lower' && o.last.bounded === true);
  const by = {};
  if (TRK) TRK.rows.forEach((r) => { if (r.method === 'calendar') (by[r.list] = by[r.list] || []).push(r); });
  Object.keys(by).forEach((k) => by[k].sort((a, b) => (a.refit_date < b.refit_date ? -1 : a.refit_date > b.refit_date ? 1 : 0)));
  const mid = (iso) => isoMs(iso) + DAY / 2;
  // the card's range (owner's decision, #31): the calibrated 50% band from the rolling backtest's held-out
  // errors (results/predictions/calibrated_range.json, via card_range): the list's last release on or before the refit
  // day plus the time the fit said remained, times card_range.bands['50'].lower_mult / upper_mult. Null (no range is
  // shown and no band is drawn: there is no fallback to the fit's own claimed 95% range) when card_range is missing,
  // the fit is pinned, or the list has no rows.
  const CAL = ok(D.card_range) ? D.card_range : null;
  function calBand(list, last) {
    const L = D.lists && D.lists[list], b = CAL && CAL.bands && CAL.bands['50'], b8 = CAL && CAL.bands && CAL.bands['80'];
    if (!b || !L || !L.rows || last.pinned !== 'none') return null;
    let tl = null;
    L.rows.forEach((r) => { if (r.used === true && r.date < last.refit_date && (tl == null || r.date > tl)) tl = r.date; });   // the rows the fit read: releases dated before the refit
    if (!tl) return null;
    const t0 = mid(tl), R = mid(last.point) - t0;
    if (!(R > 0)) return null;
    const at = (m) => t0 + Math.round(R * m / DAY) * DAY;
    return { lo: at(b.lower_mult), hi: at(b.upper_mult), lo80: b8 ? at(b8.lower_mult) : null, hi80: b8 ? at(b8.upper_mult) : null, tl };
  }
  function of(list) {
    const rows = by[list]; if (!rows || !rows.length) return null;
    const last = rows[rows.length - 1];
    const sm = (TRK.summaries || []).find((s) => s.list === list && s.method === 'calendar');
    const passed = rows.filter((r) => r.point < TODAY_ISO).length, cal = calBand(list, last);
    return {
      list, rows, last, passed, share: passed / rows.length, pinned: last.pinned,
      tp: mid(last.point), tr: mid(last.refit_date), cal,
      tm: mid(last.point), date: last.point,   // the omega date (see above)
      tlo: cal ? Math.max(cal.lo, TODAY_MS) : null,   // a calibrated band never starts before today ('now'); no band without one
      thi: cal ? cal.hi : null,
      r: sm && typeof sm.r === 'number' && isFinite(sm.r) ? sm.r : null,
      trail: rows.map((r) => ({ r, tr: mid(r.refit_date), tp: mid(r.point), tm: mid(r.point), date: r.point, passed: r.point < TODAY_ISO, up: r.pinned === 'upper', low: r.pinned === 'lower' })),
    };
  }
  // the latest right edge any list's band reaches (an unbounded range counts the time the fit said remained again)
  function end() {
    let m = 0;
    Object.keys(by).forEach((k) => { const o = of(k); if (!o || o.pinned === 'upper') return; m = Math.max(m, o.cal ? o.thi : o.tp); });
    return m || null;
  }
  // least squares of ys on 1, x (and x^2 when deg is 2), x centred for conditioning; [a, b, c] in uncentred x (c = 0
  // for deg 1), or null when the normal equations are singular
  function lsq(xs, ys, deg) {
    const n = xs.length, k = deg + 1, m = xs.reduce((q, v) => q + v, 0) / n;
    const A = Array.from({ length: k }, () => new Array(k + 1).fill(0));
    for (let i = 0; i < n; i++) {
      const x = xs[i] - m, pw = [1, x, x * x];
      for (let r = 0; r < k; r++) { for (let q = 0; q < k; q++) A[r][q] += pw[r] * pw[q]; A[r][k] += pw[r] * ys[i]; }
    }
    for (let q = 0; q < k; q++) {   // Gauss-Jordan with partial pivoting
      let pv = q; for (let r = q + 1; r < k; r++) if (Math.abs(A[r][q]) > Math.abs(A[pv][q])) pv = r;
      if (Math.abs(A[pv][q]) < 1e-12) return null;
      [A[q], A[pv]] = [A[pv], A[q]];
      for (let r = 0; r < k; r++) if (r !== q) { const f = A[r][q] / A[q][q]; for (let w = q; w <= k; w++) A[r][w] -= f * A[q][w]; }
    }
    const v = A.map((row, r) => row[k] / row[r]), b = v[1], c = deg === 2 ? v[2] : 0;
    return [v[0] - b * m + c * m * m, b - 2 * c * m, c];
  }
  const KZ = () => D.kurzweil.rows.map((r) => ({ d: -r.years_before_today * YRD, g: r.time_to_next_event_years * YRD }));
  // best-fit curve (owner's request, #31; quadratic since #80): least squares of ln(wait) on u = ln(time left to the
  // list's date) and u^2, as the registered fit (quadfit.fitq: c <= 0, else the straight line). None for a list
  // without a dated fit.
  function fitFor(list) {
    let o;
    try { o = of(list); } catch (e) { return undefined; }   // unreadable: try again on the next frame
    if (!omegaDated(o) || !D.lists || !D.lists[list]) return { list, none: true };
    const tsD = dOf(o.date);
    // the rows the registered fit reads (data/curated/v6.csv)
    const ds = [...new Set(D.lists[list].rows.filter((r) => r.used !== false).map((r) => r.date))].sort();
    const fpts = ds.slice(0, -1).map((day, i) => ({ d: dOf(day), g: dOf(ds[i + 1]) - dOf(day) }));
    const xs = [], ys = [];
    for (const p of KZ().concat(fpts)) {
      const u = tsD - p.d; if (!(u > 0) || !(p.g > 0)) continue;
      xs.push(Math.log(u)); ys.push(Math.log(p.g));
    }
    const n = xs.length;
    if (n < 5) return { list, none: true };
    // the curve bends down to zero wait at the date (c <= 0); a curve that would turn back up is the straight line
    const q2 = lsq(xs, ys, 2), cf = q2 && q2[2] <= 0 ? q2 : lsq(xs, ys, 1);
    if (!cf) return { list, none: true };
    const [a, b, c] = cf;
    return { list, tsD, a, b, c, n, point: o.date, g: (d) => { const u = Math.log(tsD - d); return Math.exp(a + b * u + c * u * u); } };
  }
  return { TRK, omegaDated, of, end, fitFor, lists: () => Object.keys(by) };
};
