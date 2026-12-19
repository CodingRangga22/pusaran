// Smoke: the trail the judges score. Two jobs here:
// 1. the painted ribbon in the world (drifts with the wind, spreads and fades with age);
// 2. the recorded polyline of each figure in show-axis coordinates, smoke on or off.

import { toShow } from './display-box.js';
import { addScaled, clamp, distance } from './vector-math.js';

const PUFF_SPACING = 3.2; // metres between ribbon points
const LIFETIME = 75; // seconds before a puff has gone
const BIRTH_WIDTH = 2.4; // metres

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
 * {pos, width, alpha, age}, oldest first, freshest (at the nozzle) last. It follows the
 * flown path (the wind only nudges it), is widest just behind the tail and tapers and
 * fades as it ages.
 */
export function ribbonStrands(smoke, t, wind) {
  const strands = [];
  let cur = null;
  for (const q of smoke.puffs) {
    if (q.start || !cur) { cur = []; strands.push(cur); }
    const age = t - q.born;
    const pos = addScaled(q, wind, age * 0.22);
    pos.y += age * 0.05; // warm smoke lifts a little
    const plume = 0.7 + 0.3 * clamp(age / 0.12, 0, 1); // swells out of the nozzle, full just behind the tail
    const taper = 1 - 0.6 * clamp(age / 30, 0, 1) ** 0.7; // then thins with age
    const width = BIRTH_WIDTH * plume * taper;
    const alpha = clamp(1 - age / LIFETIME, 0, 1) ** 1.3;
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
