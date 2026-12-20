// Grading a figure from its smoke: shape match, size, centring, axis drift, smoke
// coverage, roll and hold elements, entry gate and the hard deck. Five ground judges
// each give a mark to the half point; the middle three are averaged.

import { BOX } from './display-box.js';
import { makeRng } from './random.js';
import { clamp } from './vector-math.js';

const WEIGHTS = { shape: 0.38, size: 0.12, centre: 0.15, axis: 0.15, cover: 0.2 };
const JUDGE_CURVE = 2; // quality squared: judges deduct steeply, as on a real panel
export const JUDGE_NAMES = ['ARI', 'MAYA', 'TOMO', 'IRA', 'SENA'];

function nearest(points, p) {
  let best = Infinity, idx = 0;
  for (let i = 0; i < points.length; i++) {
    const q = points[i];
    const d = (q.u - p.u) ** 2 + (q.v - p.v) ** 2 + (q.w - p.w) ** 2;
    if (d < best) { best = d; idx = i; }
  }
  return { d: Math.sqrt(best), idx };
}

function centroid(points) {
  const c = { u: 0, v: 0, w: 0 };
  for (const p of points) { c.u += p.u; c.v += p.v; c.w += p.w; }
  const n = Math.max(points.length, 1);
  return { u: c.u / n, v: c.v / n, w: c.w / n };
}

/**
 * The centre of a line as drawn, each stretch weighted by its length: smoke laid slowly over
 * the top of a loop is denser in time but no heavier on the page, so it must not pull the
 * judges' alignment toward it.
 */
function lineCentroid(points) {
  if (points.length < 2) return centroid(points);
  const c = { u: 0, v: 0, w: 0 };
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const l = Math.hypot(b.u - a.u, b.v - a.v, b.w - a.w);
    c.u += l * (a.u + b.u) / 2; c.v += l * (a.v + b.v) / 2; c.w += l * (a.w + b.w) / 2;
    total += l;
  }
  if (total < 1e-6) return centroid(points);
  return { u: c.u / total, v: c.v / total, w: c.w / total };
}

function extent(points) {
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
  for (const p of points) { a = Math.min(a, p.u); b = Math.max(b, p.u); c = Math.min(c, p.v); d = Math.max(d, p.v); }
  return Math.hypot(b - a, d - c);
}

/** Check each roll or hold element against the samples flown in its stretch of trace. */
function judgeElements(figure, samples) {
  return figure.reqs.map((req) => {
    const seg = samples.filter((s) => s.i >= req.from && s.i <= req.to);
    if (seg.length < 4) return { req, ok: false, why: 'element not flown' };
    if (req.kind === 'roll') {
      const turned = Math.abs(seg[seg.length - 1].roll - seg[0].roll) / (Math.PI * 2);
      const ok = Math.abs(turned - req.turns) <= Math.max(0.2, req.turns * 0.3);
      return { req, ok, why: ok ? '' : `rolled ${Math.round(turned * 360)}° of ${req.turns * 360}°` };
    }
    const target = (req.bank * Math.PI) / 180;
    const held = seg.filter((s) => Math.abs(Math.abs(s.bank) - target) < 0.45).length / seg.length;
    const ok = held >= 0.6;
    return { req, ok, why: ok ? '' : `held ${req.bank === 180 ? 'inverted' : 'knife-edge'} ${Math.round(held * 100)}%` };
  });
}

/**
 * Score a flown figure. `gatePass` from judgeGatePass, `seed` for the judges' spread.
 * Returns marks, the final score out of 10, points, what cost points, and both traces.
 */
export function scoreFigure(figure, record, gatePass, seed) {
  const all = record.samples;
  const smoked = all.filter((s) => s.smoke);
  const ideal = figure.points;
  const losses = [];
  const result = { id: figure.id, name: figure.name, k: figure.k, ideal, flown: all, losses, safety: false, voided: false };

  const deck = figure.minAlt ?? BOX.hardDeck; // a ribbon cut is flown under a low-level waiver
  if (record.minAlt < deck) {
    result.safety = true;
    result.voided = true;
    losses.push({ what: 'SAFETY CALL', pts: 10, detail: `below hard deck (${Math.round(record.minAlt)} m)` });
  }

  let shapeQ = 0, sizeQ = 0, centreQ = 0, axisQ = 0, coverQ = 0;
  let drift = 0, du = 0, ratio = 0, chamfer = 0;
  if (smoked.length >= 6) {
    const ci = lineCentroid(ideal), cf = lineCentroid(smoked);
    const shift = { u: cf.u - ci.u, v: cf.v - ci.v, w: cf.w - ci.w };
    const aligned = smoked.map((s) => ({ u: s.u - shift.u, v: s.v - shift.v, w: s.w - shift.w }));
    let sum = 0, covered = 0;
    for (const p of ideal) {
      const d = nearest(aligned, p).d;
      sum += d;
      if (nearest(smoked, p).d < 32) covered++;
    }
    let back = 0;
    for (const s of aligned) back += nearest(ideal, s).d;
    chamfer = 0.5 * (sum / ideal.length + back / aligned.length);
    shapeQ = clamp(1 - chamfer / (0.1 * figure.size), 0, 1);
    ratio = extent(smoked) / Math.max(extent(ideal), 1);
    sizeQ = clamp(1 - Math.abs(Math.log(ratio)) * 2.2, 0, 1);
    du = cf.u - ci.u;
    centreQ = clamp(1 - Math.abs(du) / 260, 0, 1);
    for (const s of smoked) drift += Math.abs(s.w - ideal[nearest(ideal, s).idx].w);
    drift /= smoked.length;
    axisQ = clamp(1 - drift / 45, 0, 1);
    coverQ = covered / ideal.length;
  }

  const parts = { shape: shapeQ, size: sizeQ, centre: centreQ, axis: axisQ, cover: coverQ };
  let base = 0;
  // Judges deduct steeply: a term at 0.95 is already half a mark down, as on a real panel.
  for (const [k, q] of Object.entries(parts)) base += WEIGHTS[k] * q ** JUDGE_CURVE * 10;
  const lossText = {
    shape: `trace off shape (${Math.round(chamfer)} m avg)`,
    size: `flown ${Math.round(ratio * 100)}% of ideal size`,
    centre: `${Math.abs(Math.round(du))} m ${du > 0 ? 'east' : 'west'} of centre`,
    axis: `drifted ${Math.round(drift)} m off the line`,
    cover: smoked.length < 6 ? 'no smoke: judges saw nothing' : `smoke covered ${Math.round(coverQ * 100)}%`,
  };
  for (const [k, q] of Object.entries(parts)) {
    const pts = WEIGHTS[k] * (1 - q ** JUDGE_CURVE) * 10;
    if (pts >= 0.2) losses.push({ what: k.toUpperCase(), pts, detail: lossText[k] });
  }

  const elements = judgeElements(figure, all);
  for (const e of elements) if (!e.ok) { base -= 1.5; losses.push({ what: 'ELEMENT', pts: 1.5, detail: e.why }); }
  if (gatePass) {
    if (!gatePass.throughRing) { base -= 1; losses.push({ what: 'GATE', pts: 1, detail: `missed entry ring by ${Math.round(gatePass.miss)} m` }); }
    if (!gatePass.speedOk) { base -= 0.5; losses.push({ what: 'GATE', pts: 0.5, detail: 'entry speed outside window' }); }
    if (!gatePass.altOk) { base -= 0.5; losses.push({ what: 'GATE', pts: 0.5, detail: 'entry height outside window' }); }
  }
  const lowAndClean = !result.safety && record.minAlt < deck + 30 && figure.bottom < deck + 80;
  if (lowAndClean) base += 0.5;
  if (result.voided) base = 0;
  base = clamp(base, 0, 10);

  const rng = makeRng(seed);
  const marks = JUDGE_NAMES.map(() => (result.voided ? 0 : clamp(Math.round((base + rng.range(-0.7, 0.7)) * 2) / 2, 0, 10)));
  const sorted = [...marks].sort((a, b) => a - b);
  const final = (sorted[1] + sorted[2] + sorted[3]) / 3;
  losses.sort((a, b) => b.pts - a.pts);

  Object.assign(result, {
    parts, marks, final, elements, lowAndClean,
    points: Math.round(final * figure.k * 2.5),
    onTheLine: axisQ >= 0.7 && centreQ >= 0.6,
    cleanTrace: shapeQ >= 0.62 && coverQ >= 0.7,
    verdict: result.voided ? 'VOID' : final >= 8.5 ? 'GOLD TRACE' : final >= 7 ? 'CLEAN' : final >= 5 ? 'PASSABLE' : 'RAGGED',
  });
  return result;
}

/**
 * The judges' marks so far, mid-figure: the trace flown up to guidance index `upTo` against
 * the ideal up to the same index, with only the elements that lie wholly behind it.
 */
export function provisionalScore(figure, record, gatePass, seed, upTo) {
  const part = { ...figure, points: figure.points.slice(0, upTo + 1), reqs: figure.reqs.filter((r) => r.to <= upTo) };
  return scoreFigure(part, record, gatePass, seed);
}
