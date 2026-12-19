// Turnarounds between figures: from one figure's exit, out past the box end, a turn
// behind the show line (never towards the crowd), and a run-in to the next entry gate.

import { SHOW_AXIS_Z, fromShow } from './display-box.js';
import { clamp, lerp } from './vector-math.js';

const STEP = 10;

function pushLine(pts, a, b, vt) {
  const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / STEP));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    pts.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), vt });
  }
}

/** The run-in at the start of a show: from the holding point straight to the first gate. */
export function runInPath(startPos, gate) {
  const g = fromShow(gate);
  const pts = [{ ...startPos, vt: 74 }];
  const lead = { x: g.x - gate.dir * 260, y: g.y, z: g.z };
  pushLine(pts, startPos, lead, 74);
  pushLine(pts, lead, { x: g.x + gate.dir * 40, y: g.y, z: g.z }, gateSpeed(gate));
  return pts;
}

const gateSpeed = (gate) => (gate.speedWin[0] + gate.speedWin[1]) / 2;

/**
 * From the exit point (world), heading `exitDir` along the axis, to `gate`, which is always
 * flown back the other way (gate.dir = -exitDir): a 180-degree turn behind the show line.
 */
export function turnaroundPath(exitPos, exitDir, gate) {
  const g = fromShow(gate);
  const pts = [{ ...exitPos, vt: 72 }];
  // A low gate (the ribbon cut) is met by letting down through the turn, not in the run-in.
  const cruiseAlt = g.y < 100 ? g.y + 60 : clamp(Math.max(exitPos.y, g.y), 140, 420);
  const R = 175;
  const outX = exitDir * Math.max(exitPos.x * exitDir + 150, 900);
  const outPt = { x: outX, y: lerp(exitPos.y, cruiseAlt, 0.7), z: SHOW_AXIS_Z + 40 };
  pushLine(pts, exitPos, outPt, 72);
  const turnAngles = Math.PI;
  const cz = outPt.z + R; // turn centre lies behind the line, away from the crowd
  const n = Math.round((turnAngles * R) / STEP);
  let last = outPt;
  for (let i = 1; i <= n; i++) {
    const a = (turnAngles * i) / n;
    const p = { x: outX + exitDir * Math.sin(a) * R, y: lerp(outPt.y, cruiseAlt, i / n), z: cz - Math.cos(a) * R, vt: 70 };
    pts.push(p);
    last = p;
  }
  const leadIn = { x: g.x - gate.dir * 300, y: g.y, z: g.z };
  pushLine(pts, last, leadIn, 74);
  pushLine(pts, leadIn, { x: g.x + gate.dir * 40, y: g.y, z: g.z }, gateSpeed(gate));
  return pts;
}
