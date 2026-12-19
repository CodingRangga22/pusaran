// The display box: its bounds, hard deck, show axis and entry gates, plus the
// mapping between world coordinates and show-axis coordinates (u along, v up, w out).

import { clamp } from './vector-math.js';

export const SHOW_AXIS_Z = 300; // the show line runs east-west along the runway centreline
export const CROWD_LINE_Z = 40;
export const BOX = {
  uMin: -620,
  uMax: 620,
  wMin: -170, // towards the crowd
  wMax: 230,
  hardDeck: 60, // metres: below this inside a figure is a safety call
  top: 950,
};
export const RUNWAY = { halfLength: 700, halfWidth: 18, z: SHOW_AXIS_Z, touchdownZone: 260 };

export const toShow = (p) => ({ u: p.x, v: p.y, w: p.z - SHOW_AXIS_Z });
export const fromShow = (s) => ({ x: s.u, y: s.v, z: s.w + SHOW_AXIS_Z });

/** True when a show-axis point is inside the box (above the deck, below the top). */
export function insideBox(s) {
  return s.u >= BOX.uMin && s.u <= BOX.uMax && s.w >= BOX.wMin && s.w <= BOX.wMax && s.v >= BOX.hardDeck && s.v <= BOX.top;
}

/** Which box limit a point breaks, or null. */
export function boxBreach(s) {
  if (s.v < BOX.hardDeck) return 'hard-deck';
  if (s.v > BOX.top) return 'box-top';
  if (s.w < BOX.wMin) return 'crowd-line';
  if (s.u < BOX.uMin - 150 || s.u > BOX.uMax + 150) return 'box-end';
  return null;
}

/**
 * An entry gate: a ring in the sky at a show-axis point, facing along `dir` (+1 east, -1 west),
 * with a speed window (m/s) and altitude window (m).
 */
export function makeGate(u, v, dir, speedWin, altWin) {
  return { u, v, w: 0, dir, radius: 26, speedWin, altWin };
}

/** How a pass through a gate was flown: inside the ring? inside both windows? */
export function judgeGatePass(gate, s, airspeed) {
  const miss = Math.hypot(s.v - gate.v, s.w - gate.w);
  return {
    throughRing: miss <= gate.radius * 1.6,
    speedOk: airspeed >= gate.speedWin[0] && airspeed <= gate.speedWin[1],
    altOk: s.v >= gate.altWin[0] && s.v <= gate.altWin[1],
    miss: clamp(miss, 0, 999),
  };
}
