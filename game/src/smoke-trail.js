// Smoke: the trail the judges score. Two jobs here:
// 1. the painted ribbon in the world (drifts with the wind, spreads and fades with age);
// 2. the recorded polyline of each figure in show-axis coordinates, smoke on or off.

import { toShow } from './display-box.js';
import { addScaled, clamp, distance } from './vector-math.js';

const PUFF_SPACING = 3.2; // metres between ribbon points
const LIFETIME = 75; // seconds before a puff has gone
const BIRTH_WIDTH = 2.4; // metres
const FADE = 60; // seconds over which the painted ribbon fades to nothing
const END_FADE = 2; // seconds of smoke at a strand's oldest end that thin away to nothing
/** Metres behind the aircraft's centre where the drawn tail ends: smoke leaves from there. */
export const SMOKE_NOZZLE = 5.9; // 3.3 x the 1.8 drawing scale

export function createSmoke() {
  return { puffs: [], lastPos: null, on: false, broken: true };
}

/** Lay smoke behind the aircraft while `on`; a gap starts a new ribbon. */
export function laySmoke(smoke, pos, t, on) {
  smoke.on = on;
  if (!on) {
    smoke.broken = true;
    smoke.lastPos = null;
    return;
  }
  if (smoke.lastPos && distance(smoke.lastPos, pos) < PUFF_SPACING) return;
  smoke.puffs.push({ x: pos.x, y: pos.y, z: pos.z, born: t, start: smoke.broken });
  smoke.broken = false;
  smoke.lastPos = { ...pos };
}

/** Drop puffs that have faded out. */
export function ageSmoke(smoke, t) {
  let cut = 0;
  while (cut < smoke.puffs.length && t - smoke.puffs[cut].born > LIFETIME) cut++;
  if (cut > 0) {
    smoke.puffs.splice(0, cut);
    if (smoke.puffs.length) smoke.puffs[0].start = true;
  }
}

/**
 * The ribbon as continuous strands for drawing: each strand is a list of
 * {pos, width, alpha, age, born}, oldest first, freshest (at the nozzle) last. It follows the
 * flown path (the wind only nudges it), is widest and opaque at the tail and narrows and
 * fades to nothing as it ages.
 */
export function ribbonStrands(smoke, t, wind) {
  const strands = [];
  let cur = null;
  for (const q of smoke.puffs) {
    if (q.start || !cur) { cur = []; strands.push(cur); }
    const age = t - q.born;
    const pos = addScaled(q, wind, age * 0.22);
    pos.y += age * 0.05; // warm smoke lifts a little
    // Dense and opaque at the tail; with age it spreads and thins out, to nothing. On screen
    // the band still narrows away from the tail (drawSmoke never lets it widen going back).
    const width = BIRTH_WIDTH * (1 + age / 8);
    const alpha = clamp(1 - age / FADE, 0, 1) ** 1.2;
    cur.push({ pos, width, alpha, age, born: q.born });
  }
  // The oldest end of every strand thins and fades to nothing instead of stopping square.
  for (const s of strands) {
    const oldest = s[0]?.age ?? 0;
    const span = Math.max(0.1, Math.min(END_FADE, 0.75 * (oldest - s[s.length - 1].age)));
    for (const p of s) {
      const k = clamp((oldest - p.age) / span, 0, 1);
      p.width *= 0.3 + 0.7 * k;
      p.alpha *= k;
    }
  }
  // A strand of one puff is kept while fresh: drawSmoke joins it to the tail.
  return strands.filter((s) => s.length >= 2 || s[s.length - 1].age < 0.6);
}

/** A figure's recorded flight: show-axis samples with smoke state and attitude. */
export function createFigureRecord() {
  return { samples: [], minAlt: Infinity, rollAtStart: null };
}

export function recordSample(rec, pos, smokeOn, rollAccum, bank, progressIndex) {
  const s = toShow(pos);
  rec.samples.push({ u: s.u, v: s.v, w: s.w, smoke: smokeOn, roll: rollAccum, bank, i: progressIndex });
  rec.minAlt = Math.min(rec.minAlt, s.v);
}
