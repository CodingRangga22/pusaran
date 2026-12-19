// The graded landing that ends every show: the approach path to the runway and the
// touchdown grade (sink rate, centreline, touchdown zone, bank, speed, rollout).

import { RUNWAY, SHOW_AXIS_Z } from './display-box.js';
import { M_TO_FT, MS_TO_KT, clamp } from './vector-math.js';

/**
 * Pattern waypoints (world coordinates) from the current position to touchdown on the
 * runway, landing in direction `dir` (+1 = runway 09 heading east, -1 = runway 27).
 */
export function approachPath(from, dir) {
  const thr = -dir * RUNWAY.halfLength; // threshold x
  const aim = thr + dir * RUNWAY.touchdownZone;
  const pts = [];
  const downwindZ = SHOW_AXIS_Z + 660;
  const finalStart = thr - dir * 1300;
  // Climb out ahead and away from the crowd onto a downwind leg flown opposite to the
  // landing direction, then a curved base onto a long final.
  pts.push({ x: from.x, y: from.y, z: from.z });
  pts.push({ x: from.x - dir * 350, y: Math.max(from.y, 160), z: from.z + 120 });
  pts.push({ x: from.x - dir * 750, y: 170, z: downwindZ });
  pts.push({ x: finalStart + dir * 50, y: 150, z: downwindZ });
  for (let i = 1; i <= 16; i++) {
    const a = (i / 16) * Math.PI;
    pts.push({ x: finalStart - dir * Math.sin(a) * 330, y: 150 - i * 3, z: SHOW_AXIS_Z + 330 + Math.cos(a) * 330 });
  }
  // Final: a 3.5 degree glidepath to the aim point, then the flare and rollout.
  const glide = Math.tan((3.5 * Math.PI) / 180);
  const startY = (aim - finalStart) * dir * glide;
  for (let i = 0; i <= 40; i++) {
    const x = finalStart + ((aim - finalStart) * i) / 40;
    pts.push({ x, y: Math.max(1.6, ((aim - x) * dir) * glide) + (i === 0 ? 0 : 0), z: SHOW_AXIS_Z });
  }
  for (let i = 1; i <= 20; i++) pts.push({ x: aim + dir * i * 20, y: 0.8, z: SHOW_AXIS_Z });
  return { points: resamplePath(pts, 10), dir, threshold: thr, aim, glideStartY: startY };
}

/** Re-space a polyline of world points every `step` metres, keeping extra fields of the later point. */
export function resamplePath(pts, step) {
  const out = [{ ...pts[0] }];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / step));
    for (let j = 1; j <= n; j++) {
      const t = j / n;
      out.push({ ...b, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
    }
  }
  return out;
}

/** Grade a touchdown. Returns {grade, score, lines:[...], credits}. */
export function gradeLanding(td, rolloutStopX, dir) {
  if (!td) return { grade: 'CRASH', score: 0, credits: 0, lines: ['NO LANDING · AIRFRAME LOST'] };
  const thr = -dir * RUNWAY.halfLength;
  const aim = thr + dir * RUNWAY.touchdownZone;
  const fpm = td.sink * M_TO_FT * 60;
  const along = (td.x - aim) * dir;
  const offCl = td.z - SHOW_AXIS_Z;
  const sinkQ = clamp(1 - (td.sink - 0.6) / 2.6, 0, 1);
  const zoneQ = clamp(1 - Math.abs(along) / 260, 0, 1);
  const clQ = clamp(1 - Math.abs(offCl) / RUNWAY.halfWidth, 0, 1);
  const bankQ = clamp(1 - Math.abs(td.bank) / 0.25, 0, 1);
  const speedKt = td.speed * MS_TO_KT;
  const speedQ = clamp(1 - Math.abs(speedKt - 62) / 30, 0, 1);
  const stopped = rolloutStopX !== null && Math.abs(rolloutStopX) <= RUNWAY.halfLength;
  const score = td.offField ? 2 : 10 * (0.32 * sinkQ + 0.24 * zoneQ + 0.2 * clQ + 0.12 * bankQ + 0.12 * speedQ) - (stopped ? 0 : 1.5);
  const s = clamp(score, 0, 10);
  const grade = s >= 8.5 ? 'GREASED' : s >= 7 ? 'FIRM BUT FAIR' : s >= 5 ? 'ARRIVED' : 'HEAVY';
  const lines = [
    `SINK ${Math.round(fpm)} FPM`,
    `${Math.abs(Math.round(along))} M ${along >= 0 ? 'PAST' : 'SHORT OF'} AIM POINT`,
    `${Math.abs(offCl).toFixed(1)} M OFF CENTRELINE`,
    `TOUCHDOWN ${Math.round(speedKt)} KT · BANK ${Math.round((td.bank * 180) / Math.PI)}°`,
    stopped ? 'STOPPED ON THE RUNWAY' : 'RAN OFF THE END',
  ];
  return { grade, score: Math.round(s * 10) / 10, lines, credits: Math.round(s * 40) };
}
