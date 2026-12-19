// Wind field over the display box: a steady wind from the show's forecast, a slow
// seeded wander, and scripted gusts that raise the push-or-reset decision.

import { makeRng } from './random.js';
import { DEG, MS_TO_KT, clamp, headingOf, normalize, v3 } from './vector-math.js';

/** Build the wind for a show: `fromDeg` is where the wind blows from, `kt` its speed. */
export function createWind(forecast, seed) {
  const rng = makeRng(seed);
  const waves = Array.from({ length: 3 }, () => ({ f: rng.range(0.03, 0.11), ph: rng.range(0, Math.PI * 2), a: rng.range(0.15, 0.35) }));
  return {
    fromDeg: forecast.fromDeg,
    baseKt: forecast.kt,
    gustKt: forecast.gustKt ?? 0,
    waves,
    gust: null, // {start, length, kt, fromDeg}
  };
}

/** Start a gust now (used by the show's decision moments). */
export function startGust(wind, t, kt, fromDeg, length = 14) {
  wind.gust = { start: t, length, kt, fromDeg };
}

/** Wind velocity vector (m/s, the direction air moves) at time t. Altitude adds a little shear. */
export function windAt(wind, t, alt = 200) {
  let wander = 0;
  for (const w of wind.waves) wander += Math.sin(t * w.f * Math.PI * 2 + w.ph) * w.a;
  let kt = wind.baseKt * (1 + 0.25 * wander) * (0.8 + 0.2 * clamp(alt / 300, 0, 1.5));
  let from = wind.fromDeg + wander * 8;
  let vec = fromVector(from, kt);
  const g = wind.gust;
  if (g && t >= g.start && t <= g.start + g.length) {
    const k = Math.sin(((t - g.start) / g.length) * Math.PI);
    const gv = fromVector(g.fromDeg, g.kt * k);
    vec = v3(vec.x + gv.x, 0, vec.z + gv.z);
  }
  return vec;
}

function fromVector(fromDeg, kt) {
  const to = (fromDeg + 180) * DEG;
  const ms = kt / MS_TO_KT;
  return v3(Math.sin(to) * ms, 0, Math.cos(to) * ms);
}

/** Crab angle in degrees between where the nose points and where the aircraft tracks. */
export function crabAngle(fwd, groundVel) {
  const h = headingOf(fwd);
  const tr = headingOf(normalize(groundVel));
  let d = tr - h;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

/** Cross-wind component (kt) across the show axis, positive blowing towards the crowd. */
export function crossComponentKt(vec) {
  return -vec.z * MS_TO_KT;
}
