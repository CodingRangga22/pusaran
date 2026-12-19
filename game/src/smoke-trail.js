// Smoke: the trail the judges score. Two jobs here:
// 1. the painted ribbon in the world (drifts with the wind, spreads and fades with age);
// 2. the recorded polyline of each figure in show-axis coordinates, smoke on or off.

import { toShow } from './display-box.js';
import { addScaled, clamp, distance } from './vector-math.js';

const PUFF_SPACING = 3.2; // metres between ribbon points
const LIFETIME = 75; // seconds before a puff has gone
const BIRTH_WIDTH = 2.4; // metres
const SPREAD = 0.11; // metres of width gained per second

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
 * Ribbon segments for drawing: each {a, b, width, alpha} in world space, with the wind's
 * drift applied by age. Thick and opaque when fresh, wide and thin when old.
 */
export function ribbonSegments(smoke, t, wind) {
  const segs = [];
  const P = smoke.puffs;
  let prev = null;
  for (let i = 0; i < P.length; i++) {
    const q = P[i];
    const age = t - q.born;
    const pos = addScaled(q, wind, age * 0.9);
    pos.y += age * 0.15; // warm smoke lifts a little
    if (prev && !q.start) {
      const width = BIRTH_WIDTH + age * SPREAD * 10 * (1 - Math.exp(-age / 6));
      const alpha = clamp(1 - age / LIFETIME, 0, 1) ** 1.4 * clamp(age * 4, 0.35, 1);
      segs.push({ a: prev, b: pos, width, alpha, age });
    }
    prev = pos;
  }
  return segs;
}

/**
 * The ribbon as continuous strands for drawing: each strand is a list of
 * {pos, width, alpha, age}, oldest first, freshest (at the nozzle) last. Width grows
 * with age from a narrow tip at the nozzle; alpha fades with age.
 */
export function ribbonStrands(smoke, t, wind) {
  const strands = [];
  let cur = null;
  for (const q of smoke.puffs) {
    if (q.start || !cur) { cur = []; strands.push(cur); }
    const age = t - q.born;
    const pos = addScaled(q, wind, age * 0.9);
    pos.y += age * 0.15; // warm smoke lifts a little
    const width = BIRTH_WIDTH * (0.35 + 0.65 * clamp(age / 1.2, 0, 1)) + age * SPREAD * 10 * (1 - Math.exp(-age / 6));
    const alpha = clamp(1 - age / LIFETIME, 0, 1) ** 1.6;
    cur.push({ pos, width, alpha, age });
  }
  return strands.filter((s) => s.length >= 2);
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
