// The aircraft as a built machine: a lofted fuselage, tapered low wing, tailplane, fin
// and rudder, bubble canopy with the pilot, spatted gear, smoke nozzle and a spinning
// prop disc, painted in its scheme and lit by the show's sun. Also its ground shadow.

import { css, hazed, lit, mix, rgb } from './color.js';
import { add, clamp, cross, dot, normalize, scale, sub, v3 } from './vector-math.js';

/** Fuselage stations: z (forward), half-width, half-height, centre height. */
const STATIONS = [
  [3.25, 0.12, 0.12, 0.05], [3.05, 0.42, 0.42, 0.04], [2.6, 0.55, 0.56, 0.02], [1.6, 0.58, 0.6, 0.02],
  [0.6, 0.55, 0.6, 0.02], [-0.5, 0.47, 0.52, 0.02], [-1.6, 0.34, 0.4, 0.05], [-2.6, 0.18, 0.28, 0.12], [-3.3, 0.07, 0.2, 0.2],
];
const SIDES = 10;

function quad(list, a, b, c, d, paint) { list.push({ pts: [a, b, c, d], paint }); }
function tri(list, a, b, c, paint) { list.push({ pts: [a, b, c], paint }); }

/** A slab between a root and a tip outline (for wings and tail surfaces). */
function slab(list, root, tip, thick, paintTop, paintBottom, paintEdge) {
  const [r0, r1] = root, [t0, t1] = tip; // leading, trailing points (x, y, z)
  const up = (p, k) => v3(p.x, p.y + thick * k, p.z);
  quad(list, up(r0, 1), up(t0, 0.6), up(t1, 0.6), up(r1, 1), paintTop);
  quad(list, up(r1, -0.6), up(t1, -0.4), up(t0, -0.4), up(r0, -0.6), paintBottom);
  quad(list, up(r0, -0.6), up(t0, -0.4), up(t0, 0.6), up(r0, 1), paintEdge);
  quad(list, up(r1, 1), up(t1, 0.6), up(t1, -0.4), up(r1, -0.6), paintEdge);
  quad(list, up(t0, 0.6), up(t0, -0.4), up(t1, -0.4), up(t1, 0.6), paintEdge);
}

/** Build the model's faces in body coordinates (x right, y up, z forward). */
export function buildAircraftMesh() {
  const F = [];
  const ring = STATIONS.map(([z, hw, hh, yc]) => Array.from({ length: SIDES }, (_, i) => {
    const a = (i / SIDES) * Math.PI * 2;
    return v3(Math.sin(a) * hw, yc + Math.cos(a) * hh, z);
  }));
  for (let s = 0; s < ring.length - 1; s++) {
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      const lower = i >= 3 && i <= 6; // belly band
      const stripeBand = (i === 2 || i === 7) && s >= 1 && s <= 6;
      const paint = s === 0 ? 'spinner' : s === 1 ? 'trim' : stripeBand ? 'stripe' : lower && s >= 2 ? 'belly' : 'base';
      quad(F, ring[s][i], ring[s][j], ring[s + 1][j], ring[s + 1][i], paint);
    }
  }
  const tail = ring[ring.length - 1];
  for (let i = 1; i < SIDES - 1; i++) tri(F, tail[0], tail[i + 1], tail[i], 'trim');

  // Low wing with dihedral, stripes at the tips.
  for (const side of [-1, 1]) {
    const y0 = -0.32, y1 = -0.08;
    const rootL = v3(side * 0.5, y0, 0.95), rootT = v3(side * 0.5, y0, -0.85);
    const midL = v3(side * 2.9, (y0 + y1) / 2 + 0.06, 0.75), midT = v3(side * 2.9, (y0 + y1) / 2 + 0.06, -0.55);
    const tipL = v3(side * 3.8, y1 + 0.06, 0.68), tipT = v3(side * 3.8, y1 + 0.06, -0.42);
    const sw = side > 0 ? (a, b) => [a, b] : (a, b) => [b, a];
    slab(F, sw(rootL, rootT), sw(midL, midT), 0.16, 'base', 'belly', 'base');
    slab(F, sw(midL, midT), sw(tipL, tipT), 0.12, 'stripe', 'stripe', 'trim');
    // Aileron line.
    quad(F, v3(side * 1.6, y0 + 0.14, -0.55), v3(side * 2.9, y0 + 0.2, -0.45), v3(side * 2.9, y0 + 0.2, -0.53), v3(side * 1.6, y0 + 0.14, -0.63), 'trim');
  }
  // Tailplane and fin with a striped rudder.
  for (const side of [-1, 1]) {
    const sw = side > 0 ? (a, b) => [a, b] : (a, b) => [b, a];
    slab(F, sw(v3(side * 0.15, 0.15, -2.55), v3(side * 0.15, 0.15, -3.3)), sw(v3(side * 1.55, 0.15, -2.85), v3(side * 1.55, 0.15, -3.35)), 0.07, 'base', 'belly', 'trim');
  }
  const fin = [v3(0, 0.3, -2.3), v3(0, 1.45, -3.05), v3(0, 1.45, -3.4), v3(0, 0.25, -3.35)];
  for (const s of [-1, 1]) {
    const off = (p) => v3(p.x + s * 0.05, p.y, p.z);
    const f = fin.map(off);
    if (s > 0) { quad(F, f[0], f[1], f[2], f[3], 'trim'); } else { quad(F, f[3], f[2], f[1], f[0], 'trim'); }
    const r = [v3(s * 0.06, 0.3, -3.2), v3(s * 0.06, 1.42, -3.25), v3(s * 0.06, 1.42, -3.42), v3(s * 0.06, 0.25, -3.42)];
    if (s > 0) quad(F, r[0], r[1], r[2], r[3], 'stripe'); else quad(F, r[3], r[2], r[1], r[0], 'stripe');
  }
  // Bubble canopy.
  const cz = [0.9, 0.35, -0.3, -0.95];
  const ch = [0.62, 1.02, 1.04, 0.66];
  const cw = [0.36, 0.44, 0.42, 0.26];
  for (let k = 0; k < 3; k++) {
    const A = (s) => v3(s * cw[k], 0.55, cz[k]), B = (s) => v3(s * cw[k] * 0.55, ch[k], cz[k]);
    const C = (s) => v3(s * cw[k + 1] * 0.55, ch[k + 1], cz[k + 1]), D = (s) => v3(s * cw[k + 1], 0.55, cz[k + 1]);
    quad(F, A(1), B(1), C(1), D(1), 'glass');
    quad(F, D(-1), C(-1), B(-1), A(-1), 'glass');
    quad(F, B(1), B(-1), C(-1), C(1), 'glass');
  }
  quad(F, v3(-cw[0], 0.55, cz[0]), v3(cw[0], 0.55, cz[0]), v3(cw[0] * 0.55, ch[0], cz[0]), v3(-cw[0] * 0.55, ch[0], cz[0]), 'glass');
  // Pilot's helmet.
  const hz = 0.1, hy = 0.86;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, b = ((i + 1) / 6) * Math.PI * 2;
    tri(F, v3(0, hy + 0.17, hz), v3(Math.sin(a) * 0.15, hy, hz + Math.cos(a) * 0.15), v3(Math.sin(b) * 0.15, hy, hz + Math.cos(b) * 0.15), 'helmet');
  }
  // Gear legs and wheel spats.
  for (const side of [-1, 1]) {
    const top = v3(side * 0.9, -0.35, 0.7), foot = v3(side * 1.25, -1.05, 0.75);
    quad(F, top, add(top, v3(0, 0, -0.18)), add(foot, v3(0, 0, -0.18)), foot, 'trim');
    quad(F, add(foot, v3(0, 0, -0.18)), add(top, v3(0, 0, -0.18)), top, foot, 'trim');
    const sx = side * 1.25, sy = -1.15;
    const spat = [v3(sx, sy + 0.2, 1.05), v3(sx + 0.13, sy, 0.55), v3(sx, sy - 0.18, 0.2), v3(sx - 0.13, sy, 0.55)];
    const back = v3(sx, sy + 0.02, 0.1), front = v3(sx, sy + 0.02, 1.15);
    for (let i = 0; i < 4; i++) {
      const a = spat[i], b = spat[(i + 1) % 4];
      tri(F, front, a, b, 'stripe');
      tri(F, back, b, a, 'stripe');
    }
  }
  quad(F, v3(0, -0.1, -3.0), v3(0.02, -0.38, -3.1), v3(-0.02, -0.38, -3.1), v3(0, -0.1, -3.2), 'trim');
  return F;
}

let MESH = null;

/** Draw the aircraft. `f` = flight state; `paint` = {base, stripe, trim, canopy}; `scene` for light. */
export function drawAircraft(ctx, P, f, paint, scene, t) {
  MESH ??= buildAircraftMesh();
  const L = scene.light;
  const sun = scene.sunDir;
  const toWorld = (p) => add(add(add(f.pos, scale(f.right, p.x)), scale(f.up, p.y)), scale(f.fwd, p.z));
  const colors = {
    base: rgb(paint.base), stripe: rgb(paint.stripe), trim: rgb(paint.trim), belly: mix(rgb(paint.base), rgb(paint.trim), 0.15),
    spinner: rgb(paint.stripe), glass: rgb(paint.canopy), helmet: rgb('#e8e2cf'),
  };
  const haze = rgb(L.haze);
  const dist = Math.hypot(f.pos.x - P.cam.pos.x, f.pos.y - P.cam.pos.y, f.pos.z - P.cam.pos.z);
  const faces = [];
  for (const face of MESH) {
    const w = face.pts.map(toWorld);
    let n = normalize(cross(sub(w[1], w[0]), sub(w[2], w[0])));
    if (dot(n, sub(P.cam.pos, w[0])) < 0) n = scale(n, -1); // two-sided: light the side we see
    const s = P.polygon(w);
    if (!s) continue;
    let depth = 0;
    for (const p of s) depth += p.z;
    faces.push({ s, depth: depth / s.length, n, paint: face.paint });
  }
  faces.sort((a, b) => b.depth - a.depth);
  for (const fc of faces) {
    const light = clamp(dot(fc.n, sun), 0, 1);
    const sky = clamp(fc.n.y * 0.5 + 0.5, 0, 1) * 0.25;
    let c = lit(colors[fc.paint], clamp(light + sky, 0, 1), L.warm);
    if (fc.paint === 'glass') {
      const spec = Math.pow(clamp(dot(fc.n, normalize(add(sun, normalize(sub(P.cam.pos, f.pos))))), 0, 1), 6);
      c = mix(c, [255, 246, 225], spec * 0.8 + 0.1);
    }
    c = hazed(c, haze, dist, 9000);
    ctx.fillStyle = css(c, fc.paint === 'glass' ? 0.92 : 1);
    ctx.beginPath();
    ctx.moveTo(fc.s[0].x, fc.s[0].y);
    for (let i = 1; i < fc.s.length; i++) ctx.lineTo(fc.s[i].x, fc.s[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = css(c, 0.9);
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
  drawPropDisc(ctx, P, f, toWorld, t);
}

function drawPropDisc(ctx, P, f, toWorld, t) {
  const pts = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const p = P.project(toWorld(v3(Math.cos(a) * 1.0, 0.04 + Math.sin(a) * 1.0, 3.32)));
    if (!p) return;
    pts.push(p);
  }
  ctx.fillStyle = `rgba(40,40,44,${0.12 + 0.12 * f.throttle})`;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (const p of pts) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(250,230,120,0.35)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Two blurred blade streaks.
  const spin = t * 47;
  ctx.strokeStyle = 'rgba(30,30,34,0.35)';
  ctx.lineWidth = 2.2;
  for (let k = 0; k < 2; k++) {
    const a = spin + k * Math.PI;
    const a1 = P.project(toWorld(v3(Math.cos(a) * 0.95, 0.04 + Math.sin(a) * 0.95, 3.32)));
    const a2 = P.project(toWorld(v3(-Math.cos(a) * 0.95, 0.04 - Math.sin(a) * 0.95, 3.32)));
    if (a1 && a2) { ctx.beginPath(); ctx.moveTo(a1.x, a1.y); ctx.lineTo(a2.x, a2.y); ctx.stroke(); }
  }
}

/** The aircraft's shadow on the ground, cast along the sun. */
export function drawAircraftShadow(ctx, P, f, scene) {
  const s = scene.sunDir;
  if (f.pos.y > 450 || s.y <= 0.02) return;
  const k = f.pos.y / s.y;
  const g = v3(f.pos.x - s.x * k, 0.05, f.pos.z - s.z * k);
  const fwd = normalize(v3(f.fwd.x, 0, f.fwd.z));
  const right = v3(fwd.z, 0, -fwd.x);
  const span = 3.8 * Math.max(0.3, Math.abs(f.up.y));
  const pts = [
    add(g, scale(fwd, 3.2)), add(add(g, scale(fwd, 0.6)), scale(right, span)), add(add(g, scale(fwd, -0.6)), scale(right, span)),
    add(g, scale(fwd, -3.3)), add(add(g, scale(fwd, -0.6)), scale(right, -span)), add(add(g, scale(fwd, 0.6)), scale(right, -span)),
  ];
  const sp = P.polygon(pts);
  if (!sp) return;
  ctx.fillStyle = `rgba(20,25,30,${clamp(0.4 - f.pos.y / 1200, 0.05, 0.4)})`;
  ctx.beginPath();
  ctx.moveTo(sp[0].x, sp[0].y);
  for (const p of sp) ctx.lineTo(p.x, p.y);
  ctx.closePath();
  ctx.fill();
}
