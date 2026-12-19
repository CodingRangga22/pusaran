// Ideal traces for each figure, built from lines, arcs and helices in the vertical
// plane of the show axis, then placed in show-axis space (u along, v up, w out).

import { DEG } from './vector-math.js';

const STEP = 4; // metres between trace points

/** Collects points in local figure space: s forward, h up, w out from the crowd. */
function builder() {
  const pts = [{ s: 0, h: 0, w: 0 }];
  const reqs = [];
  let theta = 0; // flight-path angle in the vertical plane
  const last = () => pts[pts.length - 1];
  const api = {
    line(len, req) {
      const from = pts.length - 1;
      const n = Math.max(1, Math.round(len / STEP));
      const p0 = last();
      for (let i = 1; i <= n; i++) {
        const d = (len * i) / n;
        pts.push({ s: p0.s + Math.cos(theta) * d, h: p0.h + Math.sin(theta) * d, w: p0.w });
      }
      if (req) reqs.push({ ...req, from, to: pts.length - 1 });
      return api;
    },
    arc(radius, sweepDeg, req) {
      const from = pts.length - 1;
      const sweep = sweepDeg * DEG;
      const n = Math.max(2, Math.round((Math.abs(sweep) * radius) / STEP));
      const p0 = last();
      const side = Math.sign(sweep); // +1 pulls the path anticlockwise (nose up when upright)
      const cx = p0.s - Math.sin(theta) * radius * side;
      const ch = p0.h + Math.cos(theta) * radius * side;
      for (let i = 1; i <= n; i++) {
        const t = theta + (sweep * i) / n;
        pts.push({ s: cx + Math.sin(t) * radius * side, h: ch - Math.cos(t) * radius * side, w: p0.w });
      }
      theta += sweep;
      if (req) reqs.push({ ...req, from, to: pts.length - 1 });
      return api;
    },
    helix(len, radius, turns, req) {
      const from = pts.length - 1;
      const n = Math.max(8, Math.round(Math.hypot(len, turns * 2 * Math.PI * radius) / STEP));
      const p0 = last();
      for (let i = 1; i <= n; i++) {
        const f = i / n;
        const ph = f * turns * Math.PI * 2;
        pts.push({ s: p0.s + len * f, h: p0.h + radius * (1 - Math.cos(ph)), w: p0.w + radius * Math.sin(ph) });
      }
      if (req) reqs.push({ ...req, from, to: pts.length - 1 });
      return api;
    },
    done: () => ({ pts, reqs, exitTheta: theta }),
  };
  return api;
}

const ROLL = (turns = 1) => ({ kind: 'roll', turns });
const HOLD = (bankDeg) => ({ kind: 'hold', bank: bankDeg });

/**
 * Figure catalogue. `entry` = gate speed window (m/s) and altitude (m); `k` = difficulty.
 * `build()` returns local points; placeFigure() centres the figure on the box.
 */
export const FIGURES = {
  loop: {
    name: 'Inside Loop', k: 10, entrySpeed: [68, 86], entryAlt: 150,
    build: () => builder().line(90).arc(115, 360).line(90).done(),
  },
  cubanEight: {
    name: 'Cuban Eight', k: 18, entrySpeed: [70, 88], entryAlt: 150,
    build: () => { const R = 105; return builder().line(60).arc(R, 225).line(2 * R, ROLL(0.5)).arc(R, -270).line(2 * R, ROLL(0.5)).arc(R, 45).line(70).done(); },
  },
  halfCuban: {
    name: 'Half Cuban', k: 9, entrySpeed: [68, 86], entryAlt: 160,
    build: () => { const R = 105; return builder().line(80).arc(R, 225).line(1.6 * R, ROLL(0.5)).arc(R, -45).line(120).done(); },
  },
  humpty: {
    name: 'Humpty Bump', k: 14, entrySpeed: [74, 92], entryAlt: 170,
    build: () => builder().line(80).arc(90, 90).line(120).arc(46, 180).line(95, ROLL(0.5)).arc(105, -90).line(100).done(),
  },
  barrelRoll: {
    name: 'Barrel Roll', k: 8, entrySpeed: [62, 82], entryAlt: 200,
    build: () => builder().line(140).helix(330, 55, 1).line(140).done(),
  },
  slowRoll: {
    name: 'Slow Roll', k: 10, entrySpeed: [62, 84], entryAlt: 180,
    build: () => builder().line(140).line(380, ROLL(1)).line(140).done(),
  },
  fourPointRoll: {
    name: 'Four-Point Roll', k: 12, entrySpeed: [64, 84], entryAlt: 170,
    build: () => builder().line(140).line(400, { kind: 'roll', turns: 1, points: 4 }).line(140).done(),
  },
  avalanche: {
    name: 'Avalanche', k: 16, entrySpeed: [72, 90], entryAlt: 150,
    build: () => builder().line(90).arc(118, 150).arc(118, 60, ROLL(1)).arc(118, 150).line(90).done(),
  },
  knifeEdge: {
    name: 'Knife-Edge Pass', k: 12, entrySpeed: [66, 90], entryAlt: 130,
    build: () => builder().line(120).line(420, HOLD(90)).line(120).done(),
  },
  invertedPass: {
    name: 'Inverted Pass', k: 9, entrySpeed: [62, 88], entryAlt: 120,
    build: () => builder().line(120).line(460, HOLD(180)).line(120).done(),
  },
  immelmann: {
    name: 'Immelmann', k: 11, entrySpeed: [72, 90], entryAlt: 150,
    build: () => builder().line(90).arc(105, 180).line(110, ROLL(0.5)).line(60).done(),
  },
  splitS: {
    name: 'Split-S', k: 9, entrySpeed: [60, 80], entryAlt: 330,
    build: () => builder().line(60).line(90, ROLL(0.5)).arc(105, -180).line(100).done(),
  },
  stallTurn: {
    name: 'Stall Turn', k: 13, entrySpeed: [74, 92], entryAlt: 160,
    build: () => builder().line(80).arc(85, 90).line(120).arc(30, 180).line(120).arc(95, -90).line(100).done(),
  },
  reverseHalfCuban: {
    name: 'Reverse Half Cuban', k: 9, entrySpeed: [66, 84], entryAlt: 150,
    build: () => builder().line(80).arc(70, 45).line(150, ROLL(0.5)).arc(100, -225).line(100).done(),
  },
  eightPointRoll: {
    name: 'Eight-Point Roll', k: 14, entrySpeed: [66, 86], entryAlt: 170,
    build: () => builder().line(130).line(440, { kind: 'roll', turns: 1, points: 8 }).line(130).done(),
  },
  doubleRoll: {
    name: 'Double Roll', k: 12, entrySpeed: [64, 86], entryAlt: 180,
    build: () => builder().line(120).line(440, ROLL(2)).line(120).done(),
  },
  squareLoop: {
    name: 'Square Loop', k: 13, entrySpeed: [72, 90], entryAlt: 150,
    build: () => { const R = 50, L = 110; return builder().line(90).arc(R, 90).line(L).arc(R, 90).line(L).arc(R, 90).line(L).arc(R, 90).line(90).done(); },
  },
  rollingClimb: {
    name: 'Rolling Climb', k: 15, entrySpeed: [76, 94], entryAlt: 160,
    build: () => builder().line(80).arc(85, 90).line(170, ROLL(1)).arc(32, 180).line(120).arc(95, -90).line(100).done(),
  },
  formationPass: {
    name: 'Formation Pass', k: 8, entrySpeed: [62, 82], entryAlt: 110, lead: true,
    build: () => builder().line(130).line(480).line(130).done(),
  },
  ribbonCut: {
    name: 'Ribbon Cut', k: 10, entrySpeed: [56, 76], entryAlt: 25, minAlt: 12, ribbon: { v: 25, half: 9, wHalf: 28 },
    build: () => builder().line(160).line(420).line(160).done(),
  },
};

export const FIGURE_IDS = Object.keys(FIGURES);

/**
 * Place a figure in show-axis space: centred on the box, flown in direction `dir`
 * (+1 east, -1 west), entering at its entry altitude plus `altOffset`.
 * Returns {id, points:[{u,v,w}], reqs, dir, exitDir, gate, centerU, size}.
 */
export function placeFigure(id, dir, altOffset = 0) {
  const fig = FIGURES[id];
  const { pts, reqs, exitTheta } = fig.build();
  let sMin = Infinity, sMax = -Infinity, hMin = Infinity, hMax = -Infinity;
  for (const p of pts) {
    sMin = Math.min(sMin, p.s); sMax = Math.max(sMax, p.s);
    hMin = Math.min(hMin, p.h); hMax = Math.max(hMax, p.h);
  }
  const sMid = (sMin + sMax) / 2;
  const v0 = fig.entryAlt + altOffset;
  const points = pts.map((p) => ({ u: dir * (p.s - sMid), v: v0 + p.h, w: p.w }));
  const exitDir = Math.cos(exitTheta) >= 0 ? dir : -dir;
  const size = Math.hypot(sMax - sMin, hMax - hMin, 1);
  const gate = {
    u: points[0].u, v: points[0].v, w: 0, dir,
    radius: 26,
    speedWin: fig.entrySpeed,
    altWin: [v0 - 25, v0 + 25],
  };
  return {
    id, name: fig.name, k: fig.k, points, reqs, dir, exitDir, gate, size, top: v0 + hMax, bottom: v0 + hMin,
    lead: Boolean(fig.lead), ribbon: fig.ribbon ? { ...fig.ribbon, u: 0 } : null, minAlt: fig.minAlt ?? null,
  };
}

/** Total length of a polyline of show-axis points. */
export function traceLength(points) {
  let l = 0;
  for (let i = 1; i < points.length; i++) l += Math.hypot(points[i].u - points[i - 1].u, points[i].v - points[i - 1].v, points[i].w - points[i - 1].w);
  return l;
}
