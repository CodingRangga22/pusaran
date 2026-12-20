// The aircraft as a built machine: a slim lofted fuselage with a spinner, a big tapered
// low wing in the type's paint scheme, tailplane, fin and striped rudder, a framed canopy
// with the pilot, gear struts and wheel spats, a smoke nozzle and a prop disc. It is lit
// by the show's sun plus a camera-side key and a rim light, haloed so it never reads as a
// dark blob against the ground, and drawn 1.8x its true size so the judges can see it.
// Also: its ground shadow, the formation lead, night nav lights, and the hangar portrait.

import { css, hazed, lit, mix, rgb, shade } from './color.js';

const PAINT_MAX = 234; // luminance ceiling for lit paint
import { add, clamp, cross, dot, normalize, scale, sub, v3 } from './vector-math.js';

/** Display scale: the aircraft is drawn larger than life so it reads in every shot. */
export const DRAW_SCALE = 1.8;

/** Fuselage stations: z (forward), half-width, half-height, centre height. */
const STATIONS = [
  [3.42, 0.03, 0.03, 0.06], [3.28, 0.2, 0.2, 0.06], [3.05, 0.4, 0.42, 0.05], [2.6, 0.5, 0.54, 0.03], [1.6, 0.52, 0.58, 0.02],
  [0.6, 0.49, 0.57, 0.02], [-0.5, 0.42, 0.5, 0.03], [-1.6, 0.3, 0.38, 0.07], [-2.6, 0.16, 0.27, 0.14], [-3.3, 0.06, 0.2, 0.22],
];
const SIDES = 12;

function quad(list, a, b, c, d, paint) { list.push({ pts: [a, b, c, d], paint }); }
function tri(list, a, b, c, paint) { list.push({ pts: [a, b, c], paint }); }
const lerp3 = (a, b, t) => v3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);

/** A slab between a root and a tip outline, its top split into painted panels. */
function slab(list, root, tip, thick, topPaint, bottomPaint, edgePaint, spanCuts = 1, chordCuts = 1) {
  const [r0, r1] = root, [t0, t1] = tip; // leading, trailing points (x, y, z)
  const up = (p, k) => v3(p.x, p.y + thick * k, p.z);
  for (let i = 0; i < spanCuts; i++) {
    for (let j = 0; j < chordCuts; j++) {
      const s0 = i / spanCuts, s1 = (i + 1) / spanCuts, c0 = j / chordCuts, c1 = (j + 1) / chordCuts;
      const P = (s, c) => { const l = lerp3(r0, t0, s), tr = lerp3(r1, t1, s); return lerp3(l, tr, c); };
      const k = (s) => 1 - 0.4 * s;
      const paint = typeof topPaint === 'function' ? topPaint(i, j) : topPaint;
      quad(list, up(P(s0, c0), k(s0)), up(P(s1, c0), k(s1)), up(P(s1, c1), k(s1)), up(P(s0, c1), k(s0)), paint);
    }
  }
  quad(list, up(r1, -0.6), up(t1, -0.4), up(t0, -0.4), up(r0, -0.6), bottomPaint);
  quad(list, up(r0, -0.6), up(t0, -0.4), up(t0, 0.6), up(r0, 1), edgePaint);
  quad(list, up(r1, 1), up(t1, 0.6), up(t1, -0.4), up(r1, -0.6), edgePaint);
  quad(list, up(t0, 0.6), up(t0, -0.4), up(t1, -0.4), up(t1, 0.6), edgePaint);
}

/** Paint for wing-top panel (i spanwise from root, j chordwise) by scheme. */
function wingPaint(scheme) {
  if (scheme === 'checker') return (i, j) => (i >= 2 ? ((i + j) % 2 ? 'stripe' : 'trim') : 'base');
  if (scheme === 'chevron') return (i, j) => (i === 3 || (i === 1 && j === 0) ? 'stripe' : 'base');
  return (i) => (i % 2 ? 'stripe' : 'base'); // sunburst: rays from the root to the tip
}

/** Build the model's faces in body coordinates (x right, y up, z forward). */
export function buildAircraftMesh(shape = {}, scheme = 'sunburst') {
  const L = shape.length ?? 1, SP = shape.span ?? 1, CH = shape.chord ?? 1, TL = shape.tail ?? 1;
  const F = [];
  const ring = STATIONS.map(([z, hw, hh, yc]) => Array.from({ length: SIDES }, (_, i) => {
    const a = (i / SIDES) * Math.PI * 2;
    return v3(Math.sin(a) * hw, yc + Math.cos(a) * hh, z * L);
  }));
  for (let s = 0; s < ring.length - 1; s++) {
    for (let i = 0; i < SIDES; i++) {
      const j = (i + 1) % SIDES;
      const lower = i >= 4 && i <= 8; // belly band
      const stripeBand = (i === 3 || i === 9) && s >= 2 && s <= 7;
      const paint = s <= 1 ? 'spinner' : s === 2 ? 'cowl' : stripeBand ? 'stripe' : lower && s >= 3 ? 'belly' : 'base';
      quad(F, ring[s][i], ring[s][j], ring[s + 1][j], ring[s + 1][i], paint);
    }
  }
  const tail = ring[ring.length - 1];
  for (let i = 1; i < SIDES - 1; i++) tri(F, tail[0], tail[i + 1], tail[i], 'trim');

  // Big low wing with dihedral, painted top panels, darker underside, striped tips.
  const wp = wingPaint(scheme);
  for (const side of [-1, 1]) {
    const y0 = -0.3, y1 = -0.06;
    const half = 3.8 * SP;
    const rootL = v3(side * 0.45, y0, 1.0 * CH), rootT = v3(side * 0.45, y0, -0.95 * CH);
    const tipL = v3(side * half, y1 + 0.08, 0.66 * CH), tipT = v3(side * half, y1 + 0.08, -0.46 * CH);
    const sw = side > 0 ? (a, b) => [a, b] : (a, b) => [b, a];
    slab(F, sw(rootL, rootT), sw(tipL, tipT), 0.16, wp, 'under', 'trim', 4, 2);
    // Aileron hinge line.
    const ha = v3(side * half * 0.45, y0 + 0.17, -0.55 * CH), hb = v3(side * half * 0.95, y1 + 0.16, -0.3 * CH);
    quad(F, ha, hb, add(hb, v3(0, 0, -0.07)), add(ha, v3(0, 0, -0.07)), 'trim');
  }
  // Tailplane, fin and a striped rudder.
  for (const side of [-1, 1]) {
    const sw = side > 0 ? (a, b) => [a, b] : (a, b) => [b, a];
    slab(F, sw(v3(side * 0.15, 0.17, -2.55 * L), v3(side * 0.15, 0.17, -3.3 * L)), sw(v3(side * 1.6 * TL, 0.17, -2.9 * L), v3(side * 1.6 * TL, 0.17, -3.35 * L)), 0.07, side > 0 ? 'base' : 'base', 'under', 'stripe');
  }
  const fin = [v3(0, 0.32, -2.3 * L), v3(0, 1.5 * TL, -3.0 * L), v3(0, 1.5 * TL, -3.38 * L), v3(0, 0.25, -3.35 * L)];
  for (const s of [-1, 1]) {
    const f = fin.map((p) => v3(p.x + s * 0.05, p.y, p.z));
    if (s > 0) quad(F, f[0], f[1], f[2], f[3], 'base'); else quad(F, f[3], f[2], f[1], f[0], 'base');
    const r = [v3(s * 0.06, 0.3, -3.18 * L), v3(s * 0.06, 1.48 * TL, -3.24 * L), v3(s * 0.06, 1.48 * TL, -3.44 * L), v3(s * 0.06, 0.25, -3.44 * L)];
    if (s > 0) quad(F, r[0], r[1], r[2], r[3], 'stripe'); else quad(F, r[3], r[2], r[1], r[0], 'stripe');
    const cap = [v3(s * 0.065, 1.25 * TL, -3.08 * L), v3(s * 0.065, 1.5 * TL, -3.0 * L), v3(s * 0.065, 1.5 * TL, -3.44 * L), v3(s * 0.065, 1.25 * TL, -3.44 * L)];
    if (s > 0) quad(F, cap[0], cap[1], cap[2], cap[3], 'trim'); else quad(F, cap[3], cap[2], cap[1], cap[0], 'trim');
  }
  // Bubble canopy with a frame: long for the tandem two-seater, short for single seats.
  const tandem = shape.canopy === 'tandem';
  const cz = tandem ? [1.0, 0.4, -0.35, -1.15] : [0.8, 0.3, -0.2, -0.75];
  const ch = [0.6, 1.04, 1.06, 0.64];
  const cw = [0.36, 0.44, 0.42, 0.24];
  for (let k = 0; k < 3; k++) {
    const A = (s) => v3(s * cw[k], 0.55, cz[k]), B = (s) => v3(s * cw[k] * 0.55, ch[k], cz[k]);
    const C = (s) => v3(s * cw[k + 1] * 0.55, ch[k + 1], cz[k + 1]), D = (s) => v3(s * cw[k + 1], 0.55, cz[k + 1]);
    quad(F, A(1), B(1), C(1), D(1), 'glass');
    quad(F, D(-1), C(-1), B(-1), A(-1), 'glass');
    quad(F, B(1), B(-1), C(-1), C(1), 'glass');
  }
  quad(F, v3(-cw[0], 0.55, cz[0]), v3(cw[0], 0.55, cz[0]), v3(cw[0] * 0.55, ch[0], cz[0]), v3(-cw[0] * 0.55, ch[0], cz[0]), 'glass');
  // Frame hoops and the sill rail.
  for (const k of [0, 2]) {
    for (const s of [-1, 1]) {
      const a = v3(s * cw[k] * 1.02, 0.55, cz[k]), b = v3(s * cw[k] * 0.57, ch[k] + 0.02, cz[k]);
      quad(F, a, b, add(b, v3(0, 0, -0.07)), add(a, v3(0, 0, -0.07)), 'frame');
    }
    quad(F, v3(-cw[k] * 0.57, ch[k] + 0.02, cz[k]), v3(cw[k] * 0.57, ch[k] + 0.02, cz[k]), v3(cw[k] * 0.57, ch[k] + 0.02, cz[k] - 0.07), v3(-cw[k] * 0.57, ch[k] + 0.02, cz[k] - 0.07), 'frame');
  }
  for (const s of [-1, 1]) quad(F, v3(s * 0.45, 0.53, cz[0]), v3(s * 0.45, 0.53, cz[3]), v3(s * 0.45, 0.6, cz[3]), v3(s * 0.45, 0.6, cz[0]), 'frame');
  // Pilot's helmet (and the second seat in a tandem).
  for (const hz of tandem ? [0.25, -0.6] : [0.05]) {
    const hy = 0.86;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2, b = ((i + 1) / 6) * Math.PI * 2;
      tri(F, v3(0, hy + 0.17, hz), v3(Math.sin(a) * 0.15, hy, hz + Math.cos(a) * 0.15), v3(Math.sin(b) * 0.15, hy, hz + Math.cos(b) * 0.15), 'helmet');
    }
  }
  // Gear: swept struts and wheel spats.
  for (const side of [-1, 1]) {
    const top = v3(side * 0.8, -0.35, 0.75), foot = v3(side * 1.3, -1.1, 0.85);
    const w = 0.1;
    quad(F, top, add(top, v3(0, 0, -0.24)), add(foot, v3(0, 0, -0.2)), foot, 'strut');
    quad(F, add(top, v3(-w * side, 0, -0.12)), add(top, v3(w * side, 0, -0.12)), add(foot, v3(w * side, 0, -0.1)), add(foot, v3(-w * side, 0, -0.1)), 'strut');
    const sx = side * 1.3, sy = -1.2;
    const spat = [v3(sx, sy + 0.22, 1.12), v3(sx + 0.15, sy, 0.6), v3(sx, sy - 0.2, 0.22), v3(sx - 0.15, sy, 0.6)];
    const back = v3(sx, sy + 0.02, 0.1), front = v3(sx, sy + 0.02, 1.22);
    for (let i = 0; i < 4; i++) {
      const a = spat[i], b = spat[(i + 1) % 4];
      tri(F, front, a, b, 'stripe');
      tri(F, back, b, a, 'stripe');
    }
  }
  // Tailwheel and the smoke nozzle under the tail.
  quad(F, v3(0, -0.08, -3.0 * L), v3(0.03, -0.4, -3.12 * L), v3(-0.03, -0.4, -3.12 * L), v3(0, -0.08, -3.22 * L), 'strut');
  quad(F, v3(-0.06, -0.2, -2.7 * L), v3(0.06, -0.2, -2.7 * L), v3(0.06, -0.2, -3.05 * L), v3(-0.06, -0.2, -3.05 * L), 'frame');
  return F;
}

const MESHES = new Map();
function meshFor(plane) {
  const key = `${plane.id ?? 'x'}:${plane.paint?.scheme ?? 'sunburst'}`;
  if (!MESHES.has(key)) MESHES.set(key, buildAircraftMesh(plane.shape, plane.paint?.scheme));
  return MESHES.get(key);
}

/**
 * Draw the aircraft. `f` = flight state (pos, fwd, up, right, throttle); `plane` = airframe
 * with shape and paint; `scene` for light. `engineOff` stops the prop.
 */
/** World position of the end of the drawn tail, where the smoke ribbon starts. */
export function tailPoint(f, plane, S = DRAW_SCALE) {
  const L = plane.shape?.length ?? 1;
  // The last fuselage station: z -3.3 L, centre 0.22 up (STATIONS above).
  return { pos: add(add(f.pos, scale(f.fwd, -3.3 * L * S)), scale(f.up, 0.22 * S)), fwd: f.fwd };
}

export function drawAircraft(ctx, P, f, plane, scene, t, engineOff = false, sizeScale = DRAW_SCALE) {
  const mesh = meshFor(plane);
  const paint = plane.paint;
  const L = scene.light;
  const sun = scene.sunDir;
  const S = sizeScale;
  const toWorld = (p) => add(add(add(f.pos, scale(f.right, p.x * S)), scale(f.up, p.y * S)), scale(f.fwd, p.z * S));
  const colors = {
    base: rgb(paint.base), stripe: rgb(paint.stripe), trim: rgb(paint.trim), belly: mix(rgb(paint.base), rgb(paint.trim), 0.2),
    under: mix(rgb(paint.base), rgb(paint.trim), 0.35), cowl: mix(rgb(paint.trim), rgb(paint.base), 0.25),
    spinner: rgb(paint.stripe), glass: rgb(paint.canopy), helmet: rgb('#e8e2cf'), frame: rgb('#2a2a2e'), strut: rgb('#3a3d42'),
  };
  const haze = rgb(L.haze);
  const night = Boolean(L.night);
  const viewDir = normalize(sub(P.cam.pos, f.pos));
  // A camera-side key light raked from above, so the side we see is never in full shadow.
  const key = normalize(add(add(scale(viewDir, 0.55), scale(P.cam.right, 0.6)), v3(0, 0.7, 0)));
  const rimC = night ? [255, 214, 160] : mix(rgb(L.sky[2]), [255, 244, 225], 0.5);
  const dist = Math.hypot(f.pos.x - P.cam.pos.x, f.pos.y - P.cam.pos.y, f.pos.z - P.cam.pos.z);
  const faces = [];
  for (const face of mesh) {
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
  // The prop sits at the nose: seen from behind, the body hides it, so it is drawn first;
  // seen from ahead it is drawn last, clipped out of the canopy so the glass stays clear.
  const blades = plane.shape?.blades ?? 2, len = plane.shape?.length ?? 1;
  const propBehind = dot(f.fwd, viewDir) < 0;
  if (propBehind) drawProp(ctx, P, f, toWorld, t, engineOff, blades, len, []);
  // Halo pass: a soft light outline around the whole machine, so it separates from the ground.
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = night ? 'rgba(255,220,170,0.28)' : 'rgba(234,229,218,0.5)';
  ctx.lineWidth = clamp((0.25 * P.focal) / Math.max(dist, 1), 2, 6);
  for (const fc of faces) {
    ctx.beginPath();
    ctx.moveTo(fc.s[0].x, fc.s[0].y);
    for (let i = 1; i < fc.s.length; i++) ctx.lineTo(fc.s[i].x, fc.s[i].y);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
  for (const fc of faces) {
    const sunL = clamp(dot(fc.n, sun), 0, 1) * (night ? 0.25 : 0.75);
    const keyL = clamp(dot(fc.n, key), 0, 1) * (night ? 0.55 : 0.4);
    const sky = clamp(fc.n.y * 0.5 + 0.5, 0, 1) * 0.22;
    let c = lit(colors[fc.paint], clamp(0.22 + sunL + keyL + sky, 0, 1.15), L.warm);
    // Rim light where the surface turns away from the camera.
    const rim = Math.pow(1 - Math.abs(dot(fc.n, viewDir)), 2.2);
    c = mix(c, rimC, rim * 0.55);
    if (fc.paint === 'glass') {
      const spec = Math.pow(clamp(dot(fc.n, normalize(add(sun, viewDir))), 0, 1), 6);
      c = mix(mix(c, [150, 200, 230], 0.25), [255, 246, 225], spec * 0.8 + 0.12);
    }
    c = hazed(c, haze, dist, 9000);
    // The brightest paint stays under the freshest smoke, which is the one white-hot thing.
    const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    if (lum > PAINT_MAX) c = c.map((v) => v * (PAINT_MAX / lum));
    ctx.fillStyle = css(c, fc.paint === 'glass' ? 0.94 : 1);
    ctx.beginPath();
    ctx.moveTo(fc.s[0].x, fc.s[0].y);
    for (let i = 1; i < fc.s.length; i++) ctx.lineTo(fc.s[i].x, fc.s[i].y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = css(shade(c, 0.92), 0.9);
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
  if (!propBehind) drawProp(ctx, P, f, toWorld, t, engineOff, blades, len, faces.filter((fc) => fc.paint === 'glass').map((fc) => fc.s));
  // Screen box of the airframe (prop disc included), for the layout assert.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const fc of faces) for (const p of fc.s) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const p = P.project(toWorld(v3(Math.cos(a), 0.06 + Math.sin(a), 3.36 * len)));
    if (p) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  }
  return faces.length ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

function drawProp(ctx, P, f, toWorld, t, engineOff, blades, L, keepClear) {
  const hub = 3.36 * L, R = 1.0, N = 48;
  const ring = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const p = P.project(toWorld(v3(Math.cos(a) * R, 0.06 + Math.sin(a) * R, hub)));
    if (!p) return;
    ring.push(p);
  }
  ctx.save();
  if (keepClear.length) {
    // Everything but the canopy glass.
    const W = ctx.canvas.width, H = ctx.canvas.height;
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    for (const poly of keepClear) {
      ctx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
      ctx.closePath();
    }
    ctx.clip('evenodd');
  }
  ctx.lineCap = 'round';
  if (!engineOff) {
    // The spinning disc: barely there, a thin rim, and the blade tips smeared into
    // motion-blurred arcs that fade behind each tip.
    ctx.beginPath();
    ctx.moveTo(ring[0].x, ring[0].y);
    for (const p of ring) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,250,240,0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,236,226,0.32)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.filter = 'blur(1.2px)';
    const spin = t * 47;
    const arcLen = Math.round(N * 0.3);
    for (let k = 0; k < blades; k++) {
      const a = spin + (k * Math.PI * 2) / blades;
      const i0 = Math.round((((a / (Math.PI * 2)) % 1) + 1) % 1 * N);
      for (let j = 0; j < arcLen; j++) {
        const A = ring[(i0 - j + N) % N], B = ring[(i0 - j - 1 + N) % N];
        const fade = 1 - j / arcLen;
        ctx.strokeStyle = `rgba(255,214,110,${0.55 * fade * fade})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
      }
    }
    ctx.filter = 'none';
  } else {
    // Engine off: the blades stand still, tips painted yellow.
    for (let k = 0; k < blades; k++) {
      const a = 0.4 + (k * Math.PI * 2) / blades;
      const tipP = P.project(toWorld(v3(Math.cos(a) * R * 0.97, 0.06 + Math.sin(a) * R * 0.97, hub)));
      const rootP = P.project(toWorld(v3(Math.cos(a) * 0.15, 0.06 + Math.sin(a) * 0.15, hub)));
      const tp2 = P.project(toWorld(v3(Math.cos(a) * R * 0.8, 0.06 + Math.sin(a) * R * 0.8, hub)));
      if (!tipP || !rootP) continue;
      ctx.strokeStyle = '#26272a';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(rootP.x, rootP.y); ctx.lineTo(tipP.x, tipP.y); ctx.stroke();
      if (tp2) { ctx.strokeStyle = '#ffd34d'; ctx.beginPath(); ctx.moveTo(tp2.x, tp2.y); ctx.lineTo(tipP.x, tipP.y); ctx.stroke(); }
    }
  }
  ctx.restore();
}

/** The aircraft's shadow on the ground, cast along the sun, softened with height. */
export function drawAircraftShadow(ctx, P, f, scene, S = DRAW_SCALE) {
  const s = scene.sunDir;
  if (f.pos.y > 700 || s.y <= 0.02) return;
  const k = f.pos.y / s.y;
  const g = v3(f.pos.x - s.x * k, 0.05, f.pos.z - s.z * k);
  const fwd = normalize(v3(f.fwd.x, 0, f.fwd.z));
  const right = v3(fwd.z, 0, -fwd.x);
  const span = 3.8 * S * Math.max(0.3, Math.abs(f.up.y));
  const L = 3.3 * S;
  const pts = [
    add(g, scale(fwd, L)), add(add(g, scale(fwd, 0.5 * S)), scale(right, span)), add(add(g, scale(fwd, -0.7 * S)), scale(right, span)),
    add(g, scale(fwd, -L * 0.75)), add(add(g, scale(fwd, -L)), scale(right, 1.6 * S)), add(add(g, scale(fwd, -L)), scale(right, -1.6 * S)),
    add(g, scale(fwd, -L * 0.75)), add(add(g, scale(fwd, -0.7 * S)), scale(right, -span)), add(add(g, scale(fwd, 0.5 * S)), scale(right, -span)),
  ];
  const sp = P.polygon(pts);
  if (!sp) return;
  const a = clamp(0.42 - f.pos.y / 1400, 0.08, 0.42);
  ctx.save();
  // The sun is a disc, not a point: the higher the aircraft, the softer its shadow's edge.
  const near = P.project(g);
  ctx.filter = `blur(${clamp((f.pos.y / 40) * (near ? Math.min(1, 300 / near.z) : 1), 0.8, 5).toFixed(1)}px)`;
  for (const [lw, alpha] of [[6, a * 0.35], [0, a]]) {
    ctx.fillStyle = `rgba(20,22,26,${alpha})`;
    ctx.strokeStyle = `rgba(20,22,26,${alpha})`;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(sp[0].x, sp[0].y);
    for (const p of sp) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fill();
    if (lw) ctx.stroke();
  }
  ctx.restore();
}

const LEAD = {
  id: 'lead', shape: { span: 1, length: 1, chord: 1, tail: 1, canopy: 'single', blades: 3 },
  paint: { base: '#f7c531', stripe: '#1b1b1f', trim: '#c0392b', canopy: '#1d2c3c', scheme: 'checker' },
};

/** The formation lead: the team's yellow single-seater, flying the ideal line. */
export function drawLeadAircraft(ctx, P, lead, scene, t) {
  drawAircraftShadow(ctx, P, lead, scene);
  drawAircraft(ctx, P, lead, LEAD, scene, t);
}

/** Night: red and green wingtip lights, the white tail light and the strobe, with glow. */
export function drawNightLights(ctx, P, f, t, cockpit = false) {
  if (cockpit) return;
  const S = DRAW_SCALE;
  const at = (x, y, z) => P.project(add(add(add(f.pos, scale(f.right, x * S)), scale(f.up, y * S)), scale(f.fwd, z * S)));
  const strobe = (t * 1.3) % 1 < 0.08;
  const lights = [
    { p: at(-3.8, 0.05, 0.6), c: '255,60,50', r: 18 },
    { p: at(3.8, 0.05, 0.6), c: '60,255,120', r: 18 },
    { p: at(0, 1.5, -3.4), c: '255,255,255', r: 14 },
  ];
  if (strobe) lights.push({ p: at(0, -0.5, 0), c: '255,255,255', r: 60 });
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lights) {
    if (!l.p) continue;
    const g = ctx.createRadialGradient(l.p.x, l.p.y, 0, l.p.x, l.p.y, l.r);
    g.addColorStop(0, `rgba(${l.c},0.95)`);
    g.addColorStop(0.25, `rgba(${l.c},0.45)`);
    g.addColorStop(1, `rgba(${l.c},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(l.p.x - l.r, l.p.y - l.r, l.r * 2, l.r * 2);
  }
  ctx.restore();
}

/**
 * The hangar portrait: the same 3D model as in flight, seen from the front quarter and
 * slightly above, under warm hangar light, centred in the box (x, y, w, h).
 */
export function drawAircraftPortrait(ctx, x, y, w, h, plane, yaw = -0.62) {
  const PS = Math.min(1.45, (1.45 * h) / (w * 0.42));
  const target = v3(0, 0, 0);
  const dist = 16;
  const pos = v3(Math.sin(yaw) * dist, 4.6, Math.cos(yaw) * dist);
  const fwd = normalize(sub(target, pos));
  const right = normalize(cross(v3(0, 1, 0), fwd));
  const up = cross(fwd, right);
  const cx = x + w / 2, cy = y + h / 2 + 4;
  const focal = w * 1.38;
  const toCam = (p) => { const d = sub(p, pos); return { x: dot(d, right), y: dot(d, up), z: dot(d, fwd) }; };
  const fromCam = (c) => ({ x: cx + (focal * c.x) / c.z, y: cy - (focal * c.y) / c.z, z: c.z });
  const P = {
    focal, cam: { pos, fwd, right, up },
    project: (p) => { const c = toCam(p); return c.z < 0.5 ? null : fromCam(c); },
    polygon: (pts) => pts.map((p) => fromCam(toCam(p))),
  };
  const f = { pos: v3(0, 0, 0), fwd: v3(1, 0, 0), up: v3(0, 1, 0), right: v3(0, 0, -1), throttle: 0.55 };
  // Floor shadow under the aircraft.
  ctx.save();
  const sh = P.project(v3(0, -1.32 * PS, 0));
  if (sh) {
    const g = ctx.createRadialGradient(sh.x, sh.y, 0, sh.x, sh.y, w * 0.45);
    g.addColorStop(0, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(sh.x, sh.y, w * 0.45, h * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  const scene = { light: { haze: '#f0d8b8', sky: ['#4a5c78', '#c9a27e', '#f6d4a6'], warm: 0.8 }, sunDir: normalize(v3(0.3, 0.8, -0.5)) };
  drawAircraft(ctx, P, f, plane, scene, 0.37, false, PS);
}
