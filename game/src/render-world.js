// The world in one warm painterly style, built per venue from its terrain data: graded
// sky with sun or moon and stars, clouds, a skyline of hills and the venue's volcano, the
// sea with its lagoon, surf and glint, the coastline and beach, fields or rice terraces,
// forest, a town or harbour with boats and a breakwater, a lighthouse, the airfield with
// its numbered runway, hangars and tower, the crowd line, depth haze toward the horizon,
// and at night the runway, town and harbour lights. Also the ribbon masts and the smoke.

import { BOX, CROWD_LINE_Z, RUNWAY, SHOW_AXIS_Z, fromShow } from './display-box.js';
import { DEFAULT_TERRAIN, coastZ } from './terrain.js';
import { showLight } from './shows.js';
import { makeRng, hashSeed } from './random.js';
import { css, hazed as hazedRaw, mix, rgb, shade } from './color.js';

// A clear-air venue (light.clear) carries its colours further before the haze takes them.
let HAZE_K = 1;
const hazed = (c, haze, dist, scale) => hazedRaw(c, haze, dist * HAZE_K, scale);
import { DEG, clamp, normalize, smoothstep, v3 } from './vector-math.js';

const FAR = 28000;

/** Static scenery for a show, built once from its seed, its venue's terrain and its light. */
export function createScene(show, seed) {
  const light = showLight(show);
  const T = show.venue?.terrain ?? DEFAULT_TERRAIN;
  const coast = (x) => coastZ(x, T);
  const rng = makeRng(hashSeed(seed, show.venue?.id ?? 'venue', 'scene'));
  const az = light.sunAz * DEG, el = light.sunEl * DEG;
  const sunDir = normalize(v3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)));
  const land = rgb(light.land);
  const town = T.town ? { ...T.town, z: coast(T.town.x) - 70 } : null;
  const nearTown = (x, z, pad = 0) => town && Math.abs(x - town.x) < 260 * town.size + pad && z > town.z - 240 * town.size - pad;
  const airfield = (x, z) => (Math.abs(x) < 1050 && z > 90 && z < 640) || (Math.abs(x) < 950 && z > -260 && z < 120);
  // A clear-air venue keeps its fields green (gardens, palms, rice) rather than harvest tan.
  const fieldTints = T.terraces
    ? [[0.9, 1.12, 0.85], [0.8, 1.05, 0.95], [1.0, 1.18, 0.8], [0.85, 1.0, 1.05], [1.1, 1.15, 0.75]]
    : light.clear
      ? [[0.85, 1.08, 0.75], [1.0, 1.15, 0.6], [0.62, 0.86, 0.62], [1.45, 1.18, 0.55], [0.8, 1.02, 0.85], [0.95, 1.2, 0.7], [0.5, 0.72, 0.55], [2.6, 1.08, 0.75], [1.7, 1.25, 0.6]]
      : [[0.95, 1.05, 0.8], [1.15, 1.05, 0.7], [0.85, 0.95, 0.75], [1.25, 1.1, 0.75], [0.8, 0.9, 0.7], [1.05, 1.12, 0.85]];
  const fields = [];
  for (let x = -4200; x < 4200; x += 300) {
    for (let z = -3000; z < 1600; z += 260) {
      const cx = x + 150, cz = z + 130;
      if (cz > coast(cx) - 90) continue;
      if (airfield(cx, cz) || nearTown(cx, cz, 60)) continue;
      const t = rng.pick(fieldTints);
      const jitter = rng.range(-30, 30);
      fields.push({
        pts: [v3(x + 8, 0, z + 8 + jitter * 0.3), v3(x + 292, 0, z + 8), v3(x + 292, 0, z + 252), v3(x + 8, 0, z + 252 - jitter * 0.3)],
        color: [land[0] * t[0], land[1] * t[1], land[2] * t[2]],
        rows: T.terraces ? true : rng.chance(0.35),
        terrace: Boolean(T.terraces),
      });
    }
  }
  // Forest: irregular dark patches with a stipple of crowns, density from the terrain.
  const forests = [];
  const nForest = Math.round(10 + 70 * (T.forest ?? 0.4));
  for (let i = 0; i < nForest; i++) {
    const cx = rng.range(-5200, 5200), cz = rng.range(-3600, 1400);
    const r = rng.range(140, 420);
    if (cz + r > coast(cx) - 60 || airfield(cx, cz) || Math.hypot(cx, cz - 300) < 1100 || nearTown(cx, cz, r)) continue;
    const pts = [];
    const n = 11;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const rr = r * rng.range(0.65, 1.1);
      pts.push(v3(cx + Math.cos(a) * rr * 1.4, 0.01, cz + Math.sin(a) * rr));
    }
    const crowns = Array.from({ length: 70 }, () => {
      const a = rng.range(0, Math.PI * 2), d = Math.sqrt(rng.next()) * r * 0.85;
      return { x: cx + Math.cos(a) * d * 1.4, z: cz + Math.sin(a) * d, r: rng.range(7, 13), tone: rng.range(0.7, 1.25) };
    });
    forests.push({ pts, crowns, cx, cz, tone: rng.range(0.85, 1.05) });
  }
  const objects = [];
  const okTree = (x, z) => z < coast(x) - 40 && !airfield(x, z) && !nearTown(x, z, 20);
  const nTrees = Math.round(260 + 420 * (T.forest ?? 0.4));
  for (let i = 0; i < nTrees; i++) {
    const cluster = { x: rng.range(-3800, 3800), z: rng.range(-2800, 1300) };
    const n = rng.int(5) + 1;
    for (let j = 0; j < n; j++) {
      const x = cluster.x + rng.range(-45, 45), z = cluster.z + rng.range(-45, 45);
      if (okTree(x, z)) objects.push({ kind: 'tree', pos: v3(x, 0, z), r: rng.range(5, 9), h: rng.range(9, 15), tone: rng.range(0.75, 1.1) });
    }
  }
  // Palms along the shore.
  const palmStep = 50 / (T.palms ?? 1);
  for (let x = -2600; x < 2600; x += rng.range(palmStep * 0.6, palmStep * 1.4)) {
    const z = coast(x) - rng.range(30, 60);
    if (!(Math.abs(x) < 1050 && z < 640) && !nearTown(x, z)) objects.push({ kind: 'palm', pos: v3(x, 0, z), h: rng.range(11, 16), lean: rng.range(-0.3, 0.3) });
  }
  // Town or harbour: whitewashed houses with terracotta roofs, a quay, boats, a breakwater.
  const lights = [];
  if (town) {
    const roofs = ['#c8432b', '#d9622f', '#b23a28', '#d4962c', '#e07a32'];
    const walls = ['#f1e6d2', '#e9d9bd', '#f4efe4', '#dcc7a6', '#efd9b4'];
    const nHouses = Math.round(70 * town.size);
    for (let i = 0; i < nHouses; i++) {
      const x = town.x + rng.range(-240, 240) * town.size;
      const z = coast(x) - rng.range(45, 260 * town.size);
      if (airfield(x, z)) continue;
      const w = rng.range(12, 22), d = rng.range(10, 16), h = rng.range(5, 10) * (rng.chance(0.15) ? 1.8 : 1);
      objects.push({ kind: 'house', pos: v3(x, 0, z), w, d, h, color: rng.pick(walls), roof: rng.pick(roofs) });
      if (rng.chance(0.6)) lights.push({ x, y: h * 0.5, z: z - d / 2, c: '255,196,120', r: 5 });
    }
    objects.push({ kind: 'mosque', pos: v3(town.x + 40 * town.size, 0, coast(town.x + 40) - 150 * town.size) });
    if (town.harbour) {
      const qz = coast(town.x);
      objects.push({ kind: 'quay', pos: v3(town.x, 0, qz), len: 260 * town.size });
      objects.push({ kind: 'breakwater', pos: v3(town.x - 160 * town.size, 0, qz), len: 300 + 120 * town.size });
      for (let i = 0; i < Math.round(14 * town.size); i++) {
        const bx = town.x + rng.range(-180, 180) * town.size, bz = qz + rng.range(30, 200);
        objects.push({ kind: 'boat', pos: v3(bx, 0, bz), len: rng.range(9, 18), heading: rng.range(-0.4, 0.4), color: rng.pick(['#c0392b', '#2d6fb0', '#f2c230', '#1f8a70', '#f4efe4']) });
        lights.push({ x: bx, y: 2, z: bz, c: '255,220,150', r: 4 });
      }
    }
  }
  if (T.lighthouse) objects.push({ kind: 'lighthouse', pos: v3(T.lighthouse.x, 0, coast(T.lighthouse.x) - 30) });
  const hangarColors = ['#d6cbb8', '#c9bfae', '#ddd2bf', '#c2b8a6'];
  for (let i = 0; i < 4; i++) {
    objects.push({ kind: 'hangar', pos: v3(220 + i * 125, 0, 520), w: 96, d: 64, h: 24, color: hangarColors[i], label: `${i + 1}` });
  }
  objects.push({ kind: 'tower', pos: v3(80, 0, 470) });
  objects.push({ kind: 'sock', pos: v3(-560, 0, 345) });
  const crowdColors = ['#d8473a', '#f1c24b', '#3b6fb6', '#f4f1e8', '#2f9a6a', '#e07b39', '#8a4fa0', '#1d2a3a'];
  const people = [];
  const density = show.crowd ?? 0.8;
  for (let row = 0; row < 9; row++) {
    for (let x = -520; x <= 520; x += 2.4) {
      if (rng.next() > density) continue;
      people.push({ x: x + rng.range(-0.9, 0.9), z: CROWD_LINE_Z - 6 - row * 3.2 + rng.range(-0.8, 0.8), c: rgb(rng.pick(crowdColors)), h: rng.range(1.5, 1.9) });
    }
  }
  for (let i = 0; i < 9; i++) objects.push({ kind: 'tent', pos: v3(-440 + i * 110, 0, -36), w: 18, d: 12, h: 7, color: ['#f4f0e6', '#c93b30', '#2d5d9f'][i % 3] });
  for (let i = 0; i < 140; i++) objects.push({ kind: 'car', pos: v3(rng.range(-600, 600), 0, rng.range(-150, -80)), color: rng.pick(['#cfd5d8', '#a63a2c', '#26466e', '#e8e4da', '#2b2f33', '#c9a347']) });
  // Night lights: runway edges, apron, crowd lanterns.
  for (let x = -RUNWAY.halfLength; x <= RUNWAY.halfLength; x += 50) for (const side of [-1, 1]) lights.push({ x, y: 0.5, z: RUNWAY.z + side * (RUNWAY.halfWidth + 2), c: '255,236,180', r: 3.5 });
  for (let x = -520; x <= 520; x += 26) lights.push({ x, y: 4, z: CROWD_LINE_Z - 4, c: ['255,120,80', '255,210,90', '120,200,255'][Math.abs(Math.round(x / 26)) % 3], r: 5 });
  const clouds = [];
  for (let i = 0; i < (light.night ? 5 : 12); i++) {
    const a = rng.range(0, Math.PI * 2), d = rng.range(3500, 9000);
    clouds.push({ pos: v3(Math.sin(a) * d, rng.range(900, 1700), Math.cos(a) * d), puffs: Array.from({ length: 5 }, () => ({ dx: rng.range(-260, 260), dy: rng.range(-40, 80), r: rng.range(140, 300) })) });
  }
  const stars = light.night ? Array.from({ length: 260 }, () => {
    const a = rng.range(0, Math.PI * 2), e = Math.asin(rng.range(0.05, 1));
    return { d: v3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), r: rng.range(0.6, 1.8), a: rng.range(0.4, 1) };
  }) : [];
  // Roads in the field grid's gaps (every third column, every fourth row) and lone trees
  // along them, from their own stream so the rest of the scene stays as it was.
  const rr = makeRng(hashSeed(seed, show.venue?.id ?? 'venue', 'roads'));
  const onLand = (x, z) => z < coast(x) - 40 && !airfield(x, z) && !nearTown(x, z, 30);
  const roads = [];
  for (let x = -3900; x <= 3900; x += 900) {
    for (let z = -3000; z < 1600; z += 130) if (onLand(x, z) && onLand(x, z + 130)) roads.push({ a: v3(x, 0.06, z), b: v3(x, 0.06, z + 130), w: 8 });
  }
  for (let z = -2480; z < 1600; z += 1040) {
    for (let x = -4200; x < 4200; x += 150) if (onLand(x, z) && onLand(x + 150, z)) roads.push({ a: v3(x, 0.06, z), b: v3(x + 150, 0.06, z), w: 8 });
  }
  const trees = [];
  for (const r of roads) {
    const along = v3(r.b.x - r.a.x, 0, r.b.z - r.a.z);
    const n = Math.hypot(along.x, along.z);
    for (let t = 0; t < n; t += 26) {
      if (!rr.chance(0.55)) continue;
      const side = rr.chance(0.5) ? 1 : -1;
      const ox = (-along.z / n) * side * (9 + rr.range(0, 4)), oz = (along.x / n) * side * (9 + rr.range(0, 4));
      const x = r.a.x + (along.x / n) * t + ox, z = r.a.z + (along.z / n) * t + oz;
      if (onLand(x, z)) trees.push({ x, z, h: rr.range(9, 15), r: rr.range(3.5, 6), tone: rr.range(0.8, 1.2) });
    }
  }
  // Farmsteads among the fields: little clusters of whitewashed houses under red and ochre
  // roofs, from their own stream so the scenery above stays as it was.
  const rf = makeRng(hashSeed(seed, show.venue?.id ?? 'venue', 'farms'));
  const farmRoofs = ['#c8432b', '#d4962c', '#b23a28', '#e07a32', '#c95a2c'];
  for (let i = 0; i < 70; i++) {
    const cx = rf.range(-3200, 3200), cz = rf.range(-2200, 900);
    const n = rf.int(4) + 2;
    for (let j = 0; j < n; j++) {
      const x = cx + rf.range(-40, 40), z = cz + rf.range(-30, 30);
      const w = rf.range(10, 18), d = rf.range(8, 13), h = rf.range(4, 7);
      const roof = rf.pick(farmRoofs);
      if (onLand(x, z) && Math.hypot(x, z - 300) > 420) objects.push({ kind: 'house', pos: v3(x, 0, z), w, d, h, color: rf.pick(['#f1e6d2', '#f4efe4', '#e9d9bd']), roof });
    }
  }
  return { show, light, T, coast, sunDir, fields, forests, objects, people, clouds, stars, lights, seed, roads, trees };
}

// ---------------------------------------------------------------- sky and skyline

function horizon(P) {
  const yaw = Math.atan2(P.cam.fwd.x, P.cam.fwd.z);
  const pts = [];
  for (let k = -85; k <= 85; k += 5) {
    const a = yaw + k * DEG;
    const s = P.projectDir(v3(Math.sin(a), 0, Math.cos(a)));
    if (s) pts.push(s);
  }
  if (pts.length < 2) return null;
  const A = pts[0], B = pts[pts.length - 1];
  let nx = -(B.y - A.y), ny = B.x - A.x;
  const l = Math.hypot(nx, ny) || 1;
  nx /= l; ny /= l;
  const up = P.projectDir(normalize(v3(Math.sin(yaw), 0.25, Math.cos(yaw))));
  const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  if (up && (up.x - mid.x) * nx + (up.y - mid.y) * ny > 0) { nx = -nx; ny = -ny; }
  // (nx, ny) now points from the sky towards the ground.
  return { A, B, mid, nx, ny };
}

function drawSky(ctx, P, scene, W, H) {
  const L = scene.light;
  const [zen, midC, hor] = L.sky.map(rgb);
  const hz = horizon(P);
  if (!hz) {
    ctx.fillStyle = css(P.cam.fwd.y > 0 ? zen : rgb(L.land));
    ctx.fillRect(0, 0, W, H);
    return null;
  }
  // Clear air keeps the sky blue nearly to the horizon; the warm band is a thin rim.
  const c = L.clear ?? 0;
  const span = 900 - 380 * c;
  const g = ctx.createLinearGradient(hz.mid.x - hz.nx * span, hz.mid.y - hz.ny * span, hz.mid.x, hz.mid.y);
  g.addColorStop(0, css(zen));
  g.addColorStop(0.55 + 0.2 * c, css(mix(midC, zen, 0.35 * c)));
  g.addColorStop(0.92 + 0.05 * c, css(hor));
  g.addColorStop(1, css(mix(hor, rgb(L.haze), 0.5)));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  if (L.night) {
    // Stars, then the moon with its halo.
    for (const st of scene.stars) {
      const p = P.projectDir(st.d);
      if (!p || p.x < -2 || p.x > W + 2 || p.y < -2 || p.y > H) continue;
      ctx.fillStyle = `rgba(235,235,255,${st.a})`;
      ctx.fillRect(p.x, p.y, st.r, st.r);
    }
    const m = P.projectDir(scene.sunDir);
    if (m) {
      const glow = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, 160);
      glow.addColorStop(0, 'rgba(230,230,255,0.5)');
      glow.addColorStop(0.15, 'rgba(180,190,240,0.18)');
      glow.addColorStop(1, 'rgba(180,190,240,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(m.x - 170, m.y - 170, 340, 340);
      ctx.fillStyle = '#f3f0e2';
      ctx.beginPath(); ctx.arc(m.x, m.y, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(160,160,170,0.35)';
      ctx.beginPath(); ctx.arc(m.x - 4, m.y - 2, 3, 0, Math.PI * 2); ctx.arc(m.x + 4, m.y + 4, 2, 0, Math.PI * 2); ctx.fill();
    }
    return hz;
  }
  // Sun glow and disk.
  const s = P.projectDir(scene.sunDir);
  if (s) {
    const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 380);
    glow.addColorStop(0, 'rgba(255,240,205,0.95)');
    glow.addColorStop(0.08, 'rgba(255,214,150,0.55)');
    glow.addColorStop(0.4, `rgba(255,180,120,${0.18 * L.warm})`);
    glow.addColorStop(1, 'rgba(255,180,120,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(s.x - 400, s.y - 400, 800, 800);
    ctx.fillStyle = 'rgba(255,250,232,1)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  return hz;
}

function drawClouds(ctx, P, scene) {
  const L = scene.light;
  const lightC = L.night ? [70, 74, 100] : mix([255, 252, 245], rgb('#ffd6a0'), 0.35 * L.warm);
  // In clear air the shaded side stays a warm cream, so no grey sits in the sky.
  const shadowC = L.night ? [30, 34, 54] : L.clear ? mix(lightC, [236, 206, 172], 0.6) : mix(rgb(L.sky[1]), [90, 100, 130], 0.4);
  const list = scene.clouds.map((c) => ({ c, d: P.depth(c.pos) })).filter((x) => x.d > 100).sort((a, b) => b.d - a.d);
  for (const { c } of list) {
    for (const puff of c.puffs) {
      const p = P.project(v3(c.pos.x + puff.dx, c.pos.y + puff.dy, c.pos.z));
      if (!p) continue;
      const r = (puff.r * P.focal) / p.z;
      if (r < 2) continue;
      const g = ctx.createRadialGradient(p.x - r * 0.2, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
      g.addColorStop(0, css(lightC, 0.75));
      g.addColorStop(0.55, css(mix(lightC, shadowC, 0.45), 0.45));
      g.addColorStop(1, css(shadowC, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function inArc(a, lo, hi) {
  const x = ((a % 360) + 360) % 360;
  return x >= lo && x <= hi;
}
function volcanoEl(a, az) {
  let d = a - az;
  d = ((d + 540) % 360) - 180;
  const half = 16;
  if (Math.abs(d) > half) return 0.4 + 0.3 * Math.sin(a * 0.2);
  const t = 1 - Math.abs(d) / half;
  let e = 0.4 + 6.2 * Math.pow(t, 1.6);
  if (Math.abs(d) < 1.2) e -= 0.35 * (1 - Math.abs(d) / 1.2); // crater notch
  return e;
}

/** Elevation profile (degrees) of each skyline layer by azimuth, scaled by the venue's hills. */
function skylineLayers(T) {
  const H = T.hills ?? 1;
  const layers = [
    // Farthest: a pale range of headlands, nearly lost in the haze.
    { tone: 0.78, fade: 0.88, el: (a) => H * (1.1 + 0.6 * Math.sin(a * 0.05 + 2.2) + 0.4 * Math.sin(a * 0.17 + 0.4) + 0.25 * Math.abs(Math.sin(a * 0.6))) },
    { tone: 0.62, fade: 0.75, el: (a) => H * (0.7 + 0.5 * Math.sin(a * 0.07) + 0.35 * Math.sin(a * 0.19 + 1) + 0.2 * Math.sin(a * 0.43)) },
    // Nearer headlands: steep-ended spurs that step out of the haze.
    { tone: 0.5, fade: 0.42, el: (a) => { const k = Math.sin(a * 0.045 + 0.8); return k > 0.35 ? H * (0.25 + 1.3 * (k - 0.35) + 0.15 * Math.sin(a * 0.7)) : -1; } },
    { tone: 0.7, fade: 0.55, el: (a) => (inArc(a, 120, 280) ? H * (1.7 + 0.9 * Math.sin(a * 0.11) + 0.6 * Math.sin(a * 0.31 + 2) + 0.3 * Math.sin(a * 0.9)) : -1) },
  ];
  if (T.volcanoAz != null) layers.push({ tone: 0.66, fade: 0.38, volcano: T.volcanoAz, el: (a) => volcanoEl(a, T.volcanoAz) });
  return layers;
}

function drawSkyline(ctx, P, scene) {
  const L = scene.light;
  const yaw = Math.atan2(P.cam.fwd.x, P.cam.fwd.z) / DEG;
  const hazeC = rgb(L.haze);
  const base = mix(rgb(L.sky[0]), rgb('#5a5a58'), 0.5);
  for (const layer of skylineLayers(scene.T)) {
    const top = [], bottom = [];
    for (let k = -95; k <= 95; k += 1.5) {
      const a = yaw + k;
      const e = layer.el(a);
      const ar = a * DEG;
      const t = P.projectDir(normalize(v3(Math.sin(ar) * Math.cos(e * DEG), Math.sin(e * DEG), Math.cos(ar) * Math.cos(e * DEG))));
      const b = P.projectDir(normalize(v3(Math.sin(ar), -0.05, Math.cos(ar))));
      if (t && b) { top.push(t); bottom.push(b); }
    }
    if (top.length < 2) continue;
    const fade = layer.fade * (1 - 0.7 * (L.clear ?? 0));
    const col = layer.volcano != null && L.clear ? mix(rgb('#5b5046'), hazeC, fade) : mix(shade(base, layer.tone * 1.25), hazeC, fade);
    // Each range fades into the haze toward its foot, so the layers read one behind another.
    const yTop = Math.min(...top.map((p) => p.y)), yFoot = Math.max(...bottom.map((p) => p.y));
    const gr = ctx.createLinearGradient(0, yTop, 0, yFoot);
    gr.addColorStop(0, css(col));
    gr.addColorStop(1, css(mix(col, hazeC, layer.volcano != null ? 0.35 : 0.6)));
    ctx.fillStyle = yFoot > yTop + 1 ? gr : css(col);
    ctx.beginPath();
    ctx.moveTo(top[0].x, top[0].y);
    for (const p of top) ctx.lineTo(p.x, p.y);
    for (let i = bottom.length - 1; i >= 0; i--) ctx.lineTo(bottom[i].x, bottom[i].y);
    ctx.closePath();
    ctx.fill();
    if (layer.volcano != null) drawVolcanoDetail(ctx, P, scene, col, layer.volcano);
  }
}

function drawVolcanoDetail(ctx, P, scene, col, VAZ) {
  const L = scene.light;
  const at = (az, el) => P.projectDir(normalize(v3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG))));
  // Sunlit flank and gullies.
  const sunSide = Math.sin((L.sunAz - VAZ) * DEG) > 0 ? 1 : -1;
  const peak = at(VAZ, 6.4);
  const foot = at(VAZ + sunSide * 15, 0.3);
  const footIn = at(VAZ + sunSide * 3, 0.3);
  if (peak && foot && footIn) {
    ctx.fillStyle = css(mix(col, rgb(L.clear ? '#f59a4e' : '#f2a964'), L.clear ? 0.62 : 0.22 * L.warm + 0.05));
    ctx.beginPath();
    ctx.moveTo(peak.x, peak.y);
    ctx.lineTo(foot.x, foot.y);
    ctx.lineTo(footIn.x, footIn.y);
    ctx.closePath();
    ctx.fill();
  }
  // The flank away from the sun in shade.
  const shadeFoot = at(VAZ - sunSide * 15, 0.3);
  const shadeIn = at(VAZ - sunSide * 2, 0.3);
  if (peak && shadeFoot && shadeIn) {
    ctx.fillStyle = css(mix(col, rgb(L.night ? '#0c0c14' : '#2e2622'), 0.38));
    ctx.beginPath();
    ctx.moveTo(peak.x, peak.y);
    ctx.lineTo(shadeFoot.x, shadeFoot.y);
    ctx.lineTo(shadeIn.x, shadeIn.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = css(shade(col, 0.82), 0.6);
  ctx.lineWidth = 1.2;
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    const a = at(VAZ + i * 0.5, 5.8 - Math.abs(i) * 0.25);
    const b = at(VAZ + i * 2.6, 0.8);
    if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  // Plume drifting from the crater (a red glow at night).
  for (let i = 0; i < 7; i++) {
    const p = at(VAZ + i * 1.3, 6.6 + i * 0.75);
    if (!p) continue;
    const r = 10 + i * 7;
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    const c = L.night ? '255,120,70' : '235,228,220';
    g.addColorStop(0, `rgba(${c},${(L.night ? 0.35 : 0.5) - i * 0.05})`);
    g.addColorStop(1, `rgba(${c},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- ground

function fillPoly(ctx, P, pts, color, alpha = 1) {
  const s = P.polygon(pts);
  if (!s) return false;
  ctx.fillStyle = typeof color === 'string' ? color : css(color, alpha);
  ctx.beginPath();
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
  ctx.fill();
  return true;
}

function coastline(scene, x0, x1, step, off = 0) {
  const base = scene.T.coast[0];
  const pts = [];
  for (let x = x0; x <= x1; x += step) pts.push(v3(x, 0, (Math.abs(x) < 6000 ? scene.coast(x) : base) + off));
  return pts;
}

/** A cheap deterministic hash in [0, 1) for scattering texture. */
const hash01 = (a, b) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

function drawGround(ctx, P, scene, hz) {
  const L = scene.light;
  const cam = P.cam.pos;
  const base = scene.T.coast[0];
  const land = rgb(L.land), sea = rgb(L.sea), haze = rgb(L.haze);
  // Sea, then land over it up to the coast.
  // A venue with a channel (L.deep): dark blue open water, the sea colour over the reef flat,
  // then turquoise shallows and pale sand-bottom water at the beach.
  const deep = L.deep && !L.night ? rgb(L.deep) : null;
  fillPoly(ctx, P, [v3(-FAR, 0, base - 500), v3(FAR, 0, base - 500), v3(FAR, 0, FAR), v3(-FAR, 0, FAR)], hazed(deep ?? sea, haze, 3000));
  const near = coastline(scene, -6000, 6000, 60);
  const band = (from, to, color, alpha) => {
    for (let i = 0; i < near.length - 1; i++) {
      const a = near[i], b = near[i + 1];
      const d = Math.hypot(a.x - cam.x, a.z - cam.z);
      if (d > 9000) continue;
      // Wobble the outer edge so the reef line is not ruled.
      const wa = to > 300 ? 60 * Math.sin(a.x / 170) + 35 * Math.sin(a.x / 61) : 0, wb = to > 300 ? 60 * Math.sin(b.x / 170) + 35 * Math.sin(b.x / 61) : 0;
      fillPoly(ctx, P, [v3(a.x, 0, a.z + from), v3(b.x, 0, b.z + from), v3(b.x, 0, b.z + to + wb), v3(a.x, 0, a.z + to + wa)], hazed(color, haze, d), alpha);
    }
  };
  if (deep) {
    band(0, 620, sea, 0.55);
    band(0, 420, sea, 0.7);
    band(0, 190, mix(sea, rgb('#58ead6'), 0.5), 0.75);
    band(0, 60, mix(sea, rgb('#c9f4e4'), 0.55), 0.7);
  } else {
    // Shallows and lagoon: a lighter band of sea along the shore.
    band(0, 140, mix(sea, rgb(L.night ? '#1d3040' : '#5fc2bc'), 0.45), 0.55);
  }
  // Wave crests: short light dashes across the near sea.
  if (!L.night) {
    ctx.strokeStyle = css(hazed(mix(sea, [255, 255, 255], 0.45), haze, 1500), 0.55);
    ctx.lineWidth = 1.2;
    for (let gx = Math.floor((cam.x - 3000) / 90) * 90; gx < cam.x + 3000; gx += 90) {
      for (let row = 0; row < 26; row++) {
        const z = scene.coast(gx) + 60 + row * 70 + hash01(gx, row) * 40;
        const x = gx + hash01(row, gx) * 60;
        const d = Math.hypot(x - cam.x, z - cam.z);
        if (d > 3200) continue;
        const a = P.project(v3(x, 0, z)), b = P.project(v3(x + 22, 0, z + 2));
        if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
    }
  }
  fillPoly(ctx, P, [v3(-FAR, 0, -FAR), v3(FAR, 0, -FAR), v3(FAR, 0, base), v3(6000, 0, base), ...near.slice().reverse(), v3(-6000, 0, base), v3(-FAR, 0, base)], hazed(land, haze, 2500));
  // Beach and surf.
  const beach = rgb(L.night ? '#4a4638' : L.beach ?? '#e6d3a3');
  for (let i = 0; i < near.length - 1; i++) {
    const a = near[i], b = near[i + 1];
    const d = Math.hypot(a.x - cam.x, a.z - cam.z);
    if (d > 9000) continue;
    fillPoly(ctx, P, [v3(a.x, 0, a.z - 30), v3(b.x, 0, b.z - 30), v3(b.x, 0, b.z + 4), v3(a.x, 0, a.z + 4)], hazed(beach, haze, d));
    fillPoly(ctx, P, [v3(a.x, 0, a.z + 4), v3(b.x, 0, b.z + 4), v3(b.x, 0, b.z + 16), v3(a.x, 0, a.z + 16)], hazed(rgb(L.night ? '#6a7280' : '#f4f6f0'), haze, d), 0.8);
    // A channel venue: a second, broken line of surf where the swell breaks on the reef.
    if (deep && hash01(a.x, 7) > 0.3) {
      const r0 = 410 + 60 * Math.sin(a.x / 170) + 35 * Math.sin(a.x / 61), r1 = 410 + 60 * Math.sin(b.x / 170) + 35 * Math.sin(b.x / 61);
      fillPoly(ctx, P, [v3(a.x, 0, a.z + r0 - 4), v3(b.x, 0, b.z + r1 - 4), v3(b.x, 0, b.z + r1 + 7), v3(a.x, 0, a.z + r0 + 7)], hazed(rgb('#e6f4ef'), haze, d), 0.55);
    }
  }
  // Fields (or rice terraces), far first.
  const fs = scene.fields.map((f) => ({ f, d: Math.hypot(f.pts[0].x + 150 - cam.x, f.pts[0].z + 130 - cam.z) })).filter((x) => x.d < 9000).sort((a, b) => b.d - a.d);
  for (const { f, d } of fs) {
    if (fillPoly(ctx, P, f.pts, hazed(f.color, haze, d)) && f.rows && d < 2200) {
      ctx.strokeStyle = f.terrace ? css(mix(hazed(f.color, haze, d), [200, 230, 220], 0.35), 0.7) : css(shade(hazed(f.color, haze, d), 0.85), 0.5);
      ctx.lineWidth = f.terrace ? 1.4 : 1;
      const n = f.terrace ? 9 : 6;
      for (let k = 1; k < n; k++) {
        const t = k / n;
        const a = f.terrace ? P.project(v3(f.pts[0].x, 0, f.pts[0].z + 244 * t)) : P.project(v3(f.pts[0].x + 284 * t, 0, f.pts[0].z));
        const b = f.terrace ? P.project(v3(f.pts[1].x, 0, f.pts[0].z + 244 * t + 12 * Math.sin(k))) : P.project(v3(f.pts[0].x + 284 * t, 0, f.pts[2].z));
        if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
    }
  }
  drawFieldTexture(ctx, P, scene, fs, haze);
  drawRoads(ctx, P, scene, haze);
  drawForests(ctx, P, scene);
  drawTrees(ctx, P, scene, haze);
  drawGlitter(ctx, P, scene);
  // Sun glint on the sea (moon path at night).
  const g = P.projectDir(normalize(v3(scene.sunDir.x, -scene.sunDir.y * 0.6, scene.sunDir.z)));
  if (g) {
    const grd = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, 260);
    grd.addColorStop(0, L.night ? 'rgba(200,210,255,0.3)' : `rgba(255,236,200,${0.55 * (0.5 + 0.5 * L.warm)})`);
    grd.addColorStop(1, 'rgba(255,236,200,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, 300, 40, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawAirfield(ctx, P, scene);
  // Depth haze in three bands, each reaching down to the ground it covers (8, 3.5 and
  // 1.4 km out), stacked so the air is lightest at the horizon and clears toward the camera.
  if (hz) {
    // A clear-air venue keeps its colour to the horizon; so does the view through the canopy.
    const k = (1 - 0.6 * (L.clear ?? 0)) * (P.cam.mode === 'cockpit' ? 0.45 : 1);
    const h = Math.max(cam.y, 4);
    const ex = hz.B.x - hz.A.x, ey = hz.B.y - hz.A.y;
    const el = Math.hypot(ex, ey) || 1;
    const ux = (ex / el) * 4000, uy = (ey / el) * 4000;
    for (const [d, a] of [[8000, 0.5], [3500, 0.26], [1400, 0.14]]) {
      const off = clamp((P.focal * h) / d, 10, 640);
      const grd = ctx.createLinearGradient(hz.mid.x, hz.mid.y, hz.mid.x + hz.nx * off, hz.mid.y + hz.ny * off);
      const top = L.night ? a * 0.45 : a * k;
      grd.addColorStop(0, css(haze, top));
      grd.addColorStop(0.7, css(haze, top * 0.75));
      grd.addColorStop(1, css(haze, 0));
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.moveTo(hz.mid.x - ux - hz.nx * 2, hz.mid.y - uy - hz.ny * 2);
      ctx.lineTo(hz.mid.x + ux - hz.nx * 2, hz.mid.y + uy - hz.ny * 2);
      ctx.lineTo(hz.mid.x + ux + hz.nx * off, hz.mid.y + uy + hz.ny * off);
      ctx.lineTo(hz.mid.x - ux + hz.nx * off, hz.mid.y - uy + hz.ny * off);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/**
 * Texture on the fields up close: mown stripes on the plain ones and a dark hedgerow along
 * two edges, all laid in the ground plane so they converge toward the horizon.
 */
function drawFieldTexture(ctx, P, scene, fs, haze) {
  if (scene.light.night) return;
  for (const { f, d } of fs) {
    if (d > 2600) continue;
    const [p0, p1, p2, p3] = f.pts;
    if (!f.rows) {
      const n = 5;
      for (let k = 0; k < n; k += 2) {
        const t0 = k / n, t1 = (k + 1) / n;
        const lerp = (a, b, t) => v3(a.x + (b.x - a.x) * t, 0.03, a.z + (b.z - a.z) * t);
        fillPoly(ctx, P, [lerp(p0, p1, t0), lerp(p0, p1, t1), lerp(p3, p2, t1), lerp(p3, p2, t0)], hazed(mix(f.color, [235, 240, 190], 0.3), haze, d), 0.28);
      }
    }
    const hedge = hazed(shade(f.color, 0.55), haze, d);
    for (const [a, b] of [[p0, p1], [p1, p2]]) {
      const nx = b.z - a.z, nz = -(b.x - a.x), l = Math.hypot(nx, nz) || 1;
      const w = 3.5;
      fillPoly(ctx, P, [v3(a.x, 0.04, a.z), v3(b.x, 0.04, b.z), v3(b.x + (nx / l) * w, 0.04, b.z + (nz / l) * w), v3(a.x + (nx / l) * w, 0.04, a.z + (nz / l) * w)], hedge, 0.8);
    }
  }
}

/** Country roads in the field grid: pale tracks with a darker verge, far first. */
function drawRoads(ctx, P, scene, haze) {
  const cam = P.cam.pos;
  const L = scene.light;
  const road = rgb(L.night ? '#3a3a36' : '#cbbf9e'), verge = rgb(L.night ? '#22261c' : '#6f7446');
  const list = (scene.roads ?? []).map((r) => ({ r, d: Math.hypot((r.a.x + r.b.x) / 2 - cam.x, (r.a.z + r.b.z) / 2 - cam.z) })).filter((x) => x.d < 7000).sort((a, b) => b.d - a.d);
  for (const { r, d } of list) {
    const dx = r.b.x - r.a.x, dz = r.b.z - r.a.z, l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l, nz = dx / l;
    const quad = (w, y) => [v3(r.a.x + nx * w, y, r.a.z + nz * w), v3(r.b.x + nx * w, y, r.b.z + nz * w), v3(r.b.x - nx * w, y, r.b.z - nz * w), v3(r.a.x - nx * w, y, r.a.z - nz * w)];
    if (d < 2500) fillPoly(ctx, P, quad(r.w * 0.9, 0.05), hazed(verge, haze, d), 0.6);
    fillPoly(ctx, P, quad(r.w * 0.5, 0.06), hazed(road, haze, d));
  }
}

/** Lone trees along the roads, sized by distance, each with a soft shadow away from the sun. */
function drawTrees(ctx, P, scene, haze) {
  const cam = P.cam.pos;
  const L = scene.light, s = scene.sunDir;
  const leaf = rgb(L.night ? '#1a2216' : '#3f6a2c');
  const k = L.night ? 0 : Math.min(2.2, 1 / Math.max(0.25, s.y));
  const list = (scene.trees ?? []).map((t) => ({ t, d: Math.hypot(t.x - cam.x, t.z - cam.z) })).filter((x) => x.d < 3600).sort((a, b) => b.d - a.d);
  for (const { t, d } of list) {
    const base = P.project(v3(t.x, 0, t.z));
    if (!base) continue;
    const scale = P.focal / base.z;
    const r = t.r * scale;
    if (r < 0.5) continue;
    if (k) {
      // Soft shadow: a blurred ellipse on the ground, cast down-sun by the tree's height.
      const sh = P.project(v3(t.x - s.x * k * t.h * 0.6, 0, t.z - s.z * k * t.h * 0.6));
      if (sh) {
        const sr = Math.max(1, r * 1.25);
        const g = ctx.createRadialGradient(sh.x, sh.y, 0, sh.x, sh.y, sr);
        g.addColorStop(0, 'rgba(18,30,14,0.38)');
        g.addColorStop(1, 'rgba(18,30,14,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(sh.x, sh.y, sr, sr * 0.5, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    const top = P.project(v3(t.x, t.h, t.z));
    if (!top) continue;
    if (r > 1.5) {
      ctx.strokeStyle = css(hazed([84, 62, 40], haze, d));
      ctx.lineWidth = Math.max(1, r * 0.22);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y + r * 0.6); ctx.stroke();
    }
    const dark = hazed(shade(leaf, 0.7 * t.tone), haze, d), light = hazed(mix(shade(leaf, 1.25 * t.tone), [217, 194, 122], 0.2 * L.warm), haze, d);
    ctx.fillStyle = css(dark);
    ctx.beginPath(); ctx.ellipse(top.x, top.y, r, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = css(light);
    ctx.beginPath(); ctx.ellipse(top.x - r * 0.25, top.y - r * 0.22, r * 0.62, r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  }
}

/**
 * Sun glitter: sparkles on the water wherever the sea mirrors the sun into the camera,
 * scattered by the waves, so a bright broken path runs from under the sun toward the viewer.
 */
function drawGlitter(ctx, P, scene) {
  const s = scene.sunDir, cam = P.cam.pos, L = scene.light;
  if (s.y <= 0.01 || cam.y < 3) return;
  const rng = makeRng(hashSeed(scene.seed, 'glitter'));
  const az = Math.atan2(s.x, s.z);
  const sigma = 0.09; // wave slope spread, radians
  // Lit paint stays under the frame's brightest white (the smoke at the tail).
  const col = L.night ? [205, 214, 250] : [250, 232, 196];
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 2600; i++) {
    const a = az + (rng.next() - 0.5) * 0.9;
    const dist = 30 * Math.pow(400, rng.next());
    const tw = rng.next();
    const x = cam.x + Math.sin(a) * dist, z = cam.z + Math.cos(a) * dist;
    if (z < scene.coast(x) + 10) continue;
    const vx = x - cam.x, vy = -cam.y, vz = z - cam.z, vl = Math.hypot(vx, vy, vz);
    const c = (vx * s.x - vy * s.y + vz * s.z) / vl; // the view ray mirrored, against the sun
    const ang = Math.acos(clamp(c, -1, 1));
    const g = Math.exp(-(ang * ang) / (2 * sigma * sigma));
    if (g < 0.05) continue;
    const p = P.project(v3(x, 0, z));
    if (!p) continue;
    const len = clamp((6 * P.focal) / p.z, 1.2, 16);
    ctx.strokeStyle = css(col, Math.min(0.92, g * (0.3 + 0.7 * tw)));
    ctx.lineWidth = clamp((1.1 * P.focal) / p.z, 0.8, 2.6);
    ctx.beginPath(); ctx.moveTo(p.x - len / 2, p.y); ctx.lineTo(p.x + len / 2, p.y); ctx.stroke();
  }
  ctx.restore();
}

/** Forest patches: a dark canopy with a stipple of sunlit and shaded crowns up close. */
function drawForests(ctx, P, scene) {
  const L = scene.light;
  const cam = P.cam.pos;
  const haze = rgb(L.haze);
  const leaf = rgb(L.night ? '#1a2216' : '#3d5a2a');
  const list = scene.forests.map((f) => ({ f, d: Math.hypot(f.cx - cam.x, f.cz - cam.z) })).filter((x) => x.d < 11000).sort((a, b) => b.d - a.d);
  for (const { f, d } of list) {
    const c = hazed(shade(leaf, f.tone), haze, d);
    if (!fillPoly(ctx, P, f.pts, c)) continue;
    if (d > 4200) continue;
    const lightC = hazed(mix(shade(leaf, 1.3), rgb('#d9c27a'), 0.25 * L.warm), haze, d);
    const darkC = hazed(shade(leaf, 0.62), haze, d);
    // The forest edge: a rim of crowns along the outline, shaded below and lit on top.
    if (d < 3200) {
      for (let i = 0; i < f.pts.length; i++) {
        const A = f.pts[i], B = f.pts[(i + 1) % f.pts.length];
        const n = Math.max(1, Math.floor(Math.hypot(B.x - A.x, B.z - A.z) / 13));
        for (let j = 0; j < n; j++) {
          const t = (j + 0.5) / n, h = Math.sin((i * 7 + j) * 12.9898) * 0.5 + 0.5;
          const p = P.project(v3(A.x + (B.x - A.x) * t, 3 + 3 * h, A.z + (B.z - A.z) * t));
          if (!p) continue;
          const r = ((6 + 4 * h) * P.focal) / p.z;
          if (r < 0.8) continue;
          ctx.fillStyle = css(darkC);
          ctx.beginPath(); ctx.ellipse(p.x, p.y + r * 0.3, r, r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = css(h > 0.5 ? lightC : mix(lightC, darkC, 0.4));
          ctx.beginPath(); ctx.ellipse(p.x - r * 0.15, p.y - r * 0.12, r * 0.7, r * 0.48, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    for (const k of f.crowns) {
      const p = P.project(v3(k.x, 2, k.z));
      if (!p) continue;
      const r = (k.r * P.focal) / p.z;
      if (r < 0.7) continue;
      ctx.fillStyle = css(darkC);
      ctx.beginPath(); ctx.ellipse(p.x, p.y + r * 0.25, r, r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = css(k.tone > 1 ? lightC : mix(lightC, darkC, 0.5));
      ctx.beginPath(); ctx.ellipse(p.x - r * 0.2, p.y - r * 0.1, r * 0.62, r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** Seven-segment digits laid on the runway, in local (along, across) metres. */
const SEGMENTS = { 0: 'abcfed', 2: 'abged', 7: 'abc', 9: 'abcfgd' };
function digitQuads(ch, ox, oz, dir) {
  const L = 18, Wd = 7, T = 1.6;
  const seg = {
    a: [L - T, L, 0, Wd], g: [L / 2 - T / 2, L / 2 + T / 2, 0, Wd], d: [0, T, 0, Wd],
    b: [L / 2, L, Wd - T, Wd], c: [0, L / 2, Wd - T, Wd], f: [L / 2, L, 0, T], e: [0, L / 2, 0, T],
  };
  return [...(SEGMENTS[ch] ?? '')].map((k) => {
    const [a0, a1, c0, c1] = seg[k];
    const P = (al, ac) => v3(ox + dir * al, 0.05, oz - dir * (ac - Wd / 2));
    return [P(a0, c0), P(a1, c0), P(a1, c1), P(a0, c1)];
  });
}

function drawAirfield(ctx, P, scene) {
  const haze = rgb(scene.light.haze);
  const camD = (x, z) => Math.hypot(x - P.cam.pos.x, z - P.cam.pos.z);
  const zc = RUNWAY.z, hl = RUNWAY.halfLength, hw = RUNWAY.halfWidth;
  const grass = shade(rgb(scene.light.land), 1.08);
  fillPoly(ctx, P, [v3(-1000, 0, 130), v3(1000, 0, 130), v3(1000, 0, 600), v3(-1000, 0, 600)], hazed(grass, haze, camD(0, 300)));
  // Mown grass: long light and dark stripes along the runway, over the field and the crowd
  // enclosure, so the near ground reads as cut turf rather than one flat green.
  if (!scene.light.night) {
    for (let z = -250, k = 0; z < 600; z += 22, k++) {
      if (z > 110 && z < 135) continue;
      const tone = k % 2 ? mix(grass, [236, 246, 170], 0.2) : shade(grass, 0.86);
      fillPoly(ctx, P, [v3(-1000, 0.01, z), v3(1000, 0.01, z), v3(1000, 0.01, z + 11), v3(-1000, 0.01, z + 11)], hazed(tone, haze, camD(0, z)), 0.55);
    }
  }
  // Apron, taxiway and runway.
  fillPoly(ctx, P, [v3(160, 0.02, 395), v3(700, 0.02, 395), v3(700, 0.02, 490), v3(160, 0.02, 490)], hazed(rgb('#9c9a92'), haze, camD(400, 440)));
  fillPoly(ctx, P, [v3(-hl, 0.02, 352), v3(hl, 0.02, 352), v3(hl, 0.02, 366), v3(-hl, 0.02, 366)], hazed(rgb('#5d5f60'), haze, camD(0, 360)));
  for (const x of [-hl + 40, 0, hl - 40]) fillPoly(ctx, P, [v3(x - 8, 0.02, zc + hw), v3(x + 8, 0.02, zc + hw), v3(x + 8, 0.02, 366), v3(x - 8, 0.02, 366)], hazed(rgb('#5d5f60'), haze, camD(x, 340)));
  fillPoly(ctx, P, [v3(-hl, 0.03, zc - hw), v3(hl, 0.03, zc - hw), v3(hl, 0.03, zc + hw), v3(-hl, 0.03, zc + hw)], hazed(rgb('#46494b'), haze, camD(0, zc)));
  const white = hazed(rgb('#f2f0ea'), haze, camD(0, zc));
  const paint = (pts) => fillPoly(ctx, P, pts, white);
  for (let x = -hl + 90; x < hl - 90; x += 60) paint([v3(x, 0.05, zc - 0.6), v3(x + 30, 0.05, zc - 0.6), v3(x + 30, 0.05, zc + 0.6), v3(x, 0.05, zc + 0.6)]);
  paint([v3(-hl, 0.05, zc - hw + 0.5), v3(hl, 0.05, zc - hw + 0.5), v3(hl, 0.05, zc - hw + 1.3), v3(-hl, 0.05, zc - hw + 1.3)]);
  paint([v3(-hl, 0.05, zc + hw - 1.3), v3(hl, 0.05, zc + hw - 1.3), v3(hl, 0.05, zc + hw - 0.5), v3(-hl, 0.05, zc + hw - 0.5)]);
  for (const end of [-1, 1]) {
    const x0 = end * hl;
    for (let k = 0; k < 8; k++) {
      const z = zc - hw + 3 + k * 4.2 + (k >= 4 ? 2 : 0);
      paint([v3(x0 - end * 6, 0.05, z), v3(x0 - end * 36, 0.05, z), v3(x0 - end * 36, 0.05, z + 1.8), v3(x0 - end * 6, 0.05, z + 1.8)]);
    }
    // Touchdown zone bars.
    for (const off of [150, 300]) {
      for (const side of [-1, 1]) {
        const z = zc + side * 7;
        paint([v3(x0 - end * off, 0.05, z - 1.5), v3(x0 - end * (off + 22), 0.05, z - 1.5), v3(x0 - end * (off + 22), 0.05, z + 1.5), v3(x0 - end * off, 0.05, z + 1.5)]);
      }
    }
    // Runway numbers: 09 at the west end (read flying east), 27 at the east end.
    const label = end < 0 ? '09' : '27';
    const dir = -end;
    const ox = x0 + dir * 48;
    for (let i = 0; i < 2; i++) for (const q of digitQuads(label[i], ox, zc + dir * (i === 0 ? 5 : -5), dir)) paint(q);
  }
  // Show axis carried beyond the runway, and the box markers.
  const axisC = hazed(rgb('#f7f4ea'), haze, 900);
  for (let x = -BOX.uMax - 300; x < BOX.uMax + 300; x += 50) {
    if (Math.abs(x) < hl + 5) continue;
    fillPoly(ctx, P, [v3(x, 0.05, SHOW_AXIS_Z - 1.2), v3(x + 25, 0.05, SHOW_AXIS_Z - 1.2), v3(x + 25, 0.05, SHOW_AXIS_Z + 1.2), v3(x, 0.05, SHOW_AXIS_Z + 1.2)], axisC);
  }
  const orange = hazed(rgb('#f26b1d'), haze, 800);
  for (const u of [BOX.uMin, 0, BOX.uMax]) {
    for (const w of [BOX.wMin, BOX.wMax]) {
      const c = fromShow({ u, v: 0, w });
      const s = u === 0 ? 14 : 10;
      fillPoly(ctx, P, [v3(c.x, 0.06, c.z - s), v3(c.x + s, 0.06, c.z), v3(c.x, 0.06, c.z + s), v3(c.x - s, 0.06, c.z)], orange);
    }
  }
  // Crowd-line fence, painted show-centre "T".
  const tC = fromShow({ u: 0, v: 0, w: BOX.wMin });
  fillPoly(ctx, P, [v3(-40, 0.06, tC.z - 3), v3(40, 0.06, tC.z - 3), v3(40, 0.06, tC.z + 3), v3(-40, 0.06, tC.z + 3)], axisC);
  fillPoly(ctx, P, [v3(-3, 0.06, tC.z), v3(3, 0.06, tC.z), v3(3, 0.06, tC.z + 60), v3(-3, 0.06, tC.z + 60)], axisC);
  fillPoly(ctx, P, [v3(-560, 0.04, CROWD_LINE_Z - 1), v3(560, 0.04, CROWD_LINE_Z - 1), v3(560, 0.04, CROWD_LINE_Z + 1), v3(-560, 0.04, CROWD_LINE_Z + 1)], hazed(rgb('#e0d9c4'), haze, 700));
  fillPoly(ctx, P, [v3(-560, 0.03, CROWD_LINE_Z - 45), v3(560, 0.03, CROWD_LINE_Z - 45), v3(560, 0.03, CROWD_LINE_Z - 1), v3(-560, 0.03, CROWD_LINE_Z - 1)], hazed(rgb('#8f8f63'), haze, 700));
  // The crowd line along the show axis: a red and white barrier with the crowd packed behind
  // it in bright blocks of colour, readable from the air.
  const crowd = ['#d8473a', '#f1c24b', '#3b6fb6', '#f4f1e8', '#2f9a6a', '#e07b39'];
  for (let row = 0; row < 3; row++) {
    for (let x = -540; x < 540; x += 12) {
      const k = Math.abs(Math.round(x / 12) * 7 + row * 3) % crowd.length;
      const z0 = CROWD_LINE_Z - 4 - row * 9;
      fillPoly(ctx, P, [v3(x, 0.05, z0 - 7), v3(x + 11, 0.05, z0 - 7), v3(x + 11, 0.05, z0), v3(x, 0.05, z0)], hazed(rgb(crowd[k]), haze, 700), 0.85);
    }
  }
  for (let x = -560; x < 560; x += 10) {
    const red = Math.round(x / 10) % 2 === 0;
    fillPoly(ctx, P, [v3(x, 0, CROWD_LINE_Z - 1.5), v3(x + 10, 0, CROWD_LINE_Z - 1.5), v3(x + 10, 2.2, CROWD_LINE_Z - 1.5), v3(x, 2.2, CROWD_LINE_Z - 1.5)], hazed(rgb(red ? '#d8302a' : '#f6f2ea'), haze, 700));
  }
}

// ---------------------------------------------------------------- objects

/**
 * A soft shadow on the ground or water: the footprint (half sizes hx, hz, turned by `rot`)
 * swept away from the sun by an object of height h.
 */
function groundShadow(ctx, P, scene, c, hx, hz, h, rot, dist) {
  if (dist > 3500 || scene.light.night) return;
  const s = scene.sunDir, k = Math.min(3, 1 / Math.max(0.25, s.y)) * h;
  const ox = -s.x * k, oz = -s.z * k;
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const foot = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => [c.x + a * cr - b * sr, c.z + a * sr + b * cr]);
  // The hull of the footprint and its swept copy, as one polygon: the corners ordered by angle.
  const all = [...foot, ...foot.map(([x, z]) => [x + ox, z + oz])];
  const mx = all.reduce((a, p) => a + p[0], 0) / 8, mz = all.reduce((a, p) => a + p[1], 0) / 8;
  const hull = [];
  for (const p of all.sort((p, q) => Math.atan2(p[1] - mz, p[0] - mx) - Math.atan2(q[1] - mz, q[0] - mx))) {
    while (hull.length >= 2) {
      const [a, b] = [hull[hull.length - 2], hull[hull.length - 1]];
      if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 0) hull.pop(); else break;
    }
    hull.push(p);
  }
  // Soft-edged: blurred more the nearer it is.
  ctx.save();
  ctx.filter = `blur(${clamp(500 / dist, 0.4, 3).toFixed(1)}px)`;
  fillPoly(ctx, P, hull.map(([x, z]) => v3(x, 0.08, z)), [24, 30, 22], 0.32);
  ctx.restore();
}

function box(ctx, P, scene, c, w, d, h, color, dist, roof, roofColor = '#7f8a8f') {
  const haze = rgb(scene.light.haze);
  const base = rgb(color);
  const sun = scene.sunDir;
  const x0 = c.x - w / 2, x1 = c.x + w / 2, z0 = c.z - d / 2, z1 = c.z + d / 2;
  const faces = [
    { pts: [v3(x0, 0, z0), v3(x1, 0, z0), v3(x1, h, z0), v3(x0, h, z0)], n: v3(0, 0, -1) },
    { pts: [v3(x1, 0, z1), v3(x0, 0, z1), v3(x0, h, z1), v3(x1, h, z1)], n: v3(0, 0, 1) },
    { pts: [v3(x0, 0, z1), v3(x0, 0, z0), v3(x0, h, z0), v3(x0, h, z1)], n: v3(-1, 0, 0) },
    { pts: [v3(x1, 0, z0), v3(x1, 0, z1), v3(x1, h, z1), v3(x1, h, z0)], n: v3(1, 0, 0) },
  ];
  const cam = P.cam.pos;
  for (const f of faces) {
    const toCam = (cam.x - f.pts[0].x) * f.n.x + (cam.z - f.pts[0].z) * f.n.z;
    if (toCam <= 0) continue;
    const k = 0.55 + 0.6 * Math.max(0, f.n.x * sun.x + f.n.z * sun.z);
    fillPoly(ctx, P, f.pts, hazed(shade(base, k), haze, dist));
  }
  const rh = roof ?? 0;
  if (rh > 0) {
    const rc = rgb(roofColor);
    fillPoly(ctx, P, [v3(x0, h, z0), v3(x1, h, z0), v3(x1, h + rh, c.z), v3(x0, h + rh, c.z)], hazed(shade(rc, 0.75 + 0.5 * Math.max(0, -sun.z)), haze, dist));
    fillPoly(ctx, P, [v3(x0, h, z1), v3(x1, h, z1), v3(x1, h + rh, c.z), v3(x0, h + rh, c.z)], hazed(shade(rc, 0.75 + 0.5 * Math.max(0, sun.z)), haze, dist));
  } else {
    fillPoly(ctx, P, [v3(x0, h, z0), v3(x1, h, z0), v3(x1, h, z1), v3(x0, h, z1)], hazed(shade(base, 1.08), haze, dist));
  }
}

function shadowOf(ctx, P, scene, pos, r, h) {
  const s = scene.sunDir;
  const len = Math.min(h / Math.max(Math.tan(Math.asin(s.y)), 0.08), h * 9);
  const dx = -s.x / Math.hypot(s.x, s.z) * len, dz = -s.z / Math.hypot(s.x, s.z) * len;
  const pts = [v3(pos.x - r * 0.7, 0.02, pos.z), v3(pos.x + r * 0.7, 0.02, pos.z), v3(pos.x + dx + r * 0.4, 0.02, pos.z + dz), v3(pos.x + dx - r * 0.4, 0.02, pos.z + dz)];
  fillPoly(ctx, P, pts, 'rgba(30,35,40,0.22)');
}

function drawObjects(ctx, P, scene) {
  const haze = rgb(scene.light.haze);
  const cam = P.cam.pos;
  const items = [];
  for (const o of scene.objects) {
    const d = Math.hypot(o.pos.x - cam.x, o.pos.z - cam.z);
    if (d > 6500) continue;
    const z = P.depth(o.pos);
    if (z < -60) continue;
    items.push({ o, d, z });
  }
  items.sort((a, b) => b.z - a.z);
  for (const { o, d } of items) if (d < 2500 && (o.kind === 'tree' || o.kind === 'palm' || o.kind === 'hangar' || o.kind === 'tower')) shadowOf(ctx, P, scene, o.pos, o.kind === 'hangar' ? 40 : o.r ?? 4, o.h ?? (o.kind === 'tower' ? 24 : 12));
  let peopleDrawn = false;
  for (const { o, d, z } of items) {
    if (!peopleDrawn && z < P.depth(v3(0, 0, CROWD_LINE_Z - 20))) { drawPeople(ctx, P, scene); peopleDrawn = true; }
    if (o.kind === 'tree') {
      const base = P.project(o.pos);
      const top = P.project(v3(o.pos.x, o.h, o.pos.z));
      if (!base || !top) continue;
      const r = (o.r * P.focal) / base.z;
      if (r < 0.6) continue;
      const leaf = hazed(shade(rgb('#3f5a2c'), o.tone), haze, d);
      ctx.fillStyle = css(hazed(rgb('#4a3826'), haze, d));
      ctx.fillRect(base.x - r * 0.12, top.y, r * 0.24, base.y - top.y);
      ctx.fillStyle = css(leaf);
      ctx.beginPath();
      ctx.ellipse(top.x, top.y + r * 0.3, r, r * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = css(mix(leaf, rgb('#d9c27a'), 0.25 * scene.light.warm + 0.1));
      ctx.beginPath();
      ctx.ellipse(top.x - r * 0.25, top.y, r * 0.55, r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (o.kind === 'palm') {
      const base = P.project(o.pos);
      const top = P.project(v3(o.pos.x + o.lean * o.h * 0.4, o.h, o.pos.z));
      if (!base || !top) continue;
      const s = P.focal / base.z;
      if (s * 6 < 0.6) continue;
      ctx.strokeStyle = css(hazed(rgb('#6b5236'), haze, d));
      ctx.lineWidth = Math.max(0.6, s * 0.5);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      ctx.strokeStyle = css(hazed(rgb('#3d6a35'), haze, d));
      ctx.lineWidth = Math.max(0.6, s * 0.8);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.quadraticCurveTo(top.x + Math.cos(a) * s * 3, top.y - s * 1.5, top.x + Math.cos(a) * s * 5, top.y + s * 1.5 + Math.abs(Math.sin(a)) * s);
        ctx.stroke();
      }
    } else if (o.kind === 'hangar') {
      box(ctx, P, scene, o.pos, o.w, o.d, o.h, o.color, d, 7);
      // Doors facing the runway.
      const doorC = hazed(rgb('#3d4b55'), haze, d);
      if (cam.z < o.pos.z - o.d / 2) fillPoly(ctx, P, [v3(o.pos.x - o.w * 0.4, 0, o.pos.z - o.d / 2 - 0.1), v3(o.pos.x + o.w * 0.4, 0, o.pos.z - o.d / 2 - 0.1), v3(o.pos.x + o.w * 0.4, o.h * 0.8, o.pos.z - o.d / 2 - 0.1), v3(o.pos.x - o.w * 0.4, o.h * 0.8, o.pos.z - o.d / 2 - 0.1)], doorC);
    } else if (o.kind === 'tower') {
      box(ctx, P, scene, o.pos, 9, 9, 20, '#d8d2c2', d);
      box(ctx, P, scene, v3(o.pos.x, 20, o.pos.z), 12, 12, 0.01, '#33424c', d);
      const glass = [v3(o.pos.x - 6, 20, o.pos.z - 6), v3(o.pos.x + 6, 20, o.pos.z - 6), v3(o.pos.x + 6, 25, o.pos.z - 6), v3(o.pos.x - 6, 25, o.pos.z - 6)];
      fillPoly(ctx, P, glass, hazed(rgb('#5d8fae'), haze, d));
      box(ctx, P, scene, v3(o.pos.x, 25, o.pos.z), 13, 13, 1.2, '#e9e4d8', d);
    } else if (o.kind === 'house') {
      groundShadow(ctx, P, scene, o.pos, o.w / 2, o.d / 2, o.h + Math.min(o.w, o.d) * 0.35, 0, d);
      box(ctx, P, scene, o.pos, o.w, o.d, o.h, o.color, d, Math.min(o.w, o.d) * 0.35, o.roof);
    } else if (o.kind === 'mosque') {
      box(ctx, P, scene, o.pos, 26, 26, 12, '#efe6d4', d);
      const top = P.project(v3(o.pos.x, 12, o.pos.z));
      if (top) {
        const r = (11 * P.focal) / top.z;
        ctx.fillStyle = css(hazed(rgb('#3f8f7a'), haze, d));
        ctx.beginPath(); ctx.ellipse(top.x, top.y, r, r * 0.9, 0, Math.PI, Math.PI * 2); ctx.fill();
      }
      box(ctx, P, scene, v3(o.pos.x + 18, 0, o.pos.z), 4, 4, 30, '#f4efe4', d);
    } else if (o.kind === 'quay') {
      fillPoly(ctx, P, [v3(o.pos.x - o.len / 2, 0.3, o.pos.z - 8), v3(o.pos.x + o.len / 2, 0.3, o.pos.z - 8), v3(o.pos.x + o.len / 2, 0.3, o.pos.z + 14), v3(o.pos.x - o.len / 2, 0.3, o.pos.z + 14)], hazed(rgb('#b9b2a2'), haze, d));
      for (let k = -2; k <= 2; k++) box(ctx, P, scene, v3(o.pos.x + k * o.len * 0.2, 0, o.pos.z - 26), 30, 16, 7, k % 2 ? '#c9563c' : '#3f7fa8', d);
    } else if (o.kind === 'breakwater') {
      const w = 7;
      fillPoly(ctx, P, [v3(o.pos.x - w, 0.4, o.pos.z), v3(o.pos.x + w, 0.4, o.pos.z), v3(o.pos.x + w + 40, 0.4, o.pos.z + o.len), v3(o.pos.x - w + 40, 0.4, o.pos.z + o.len)], hazed(rgb('#8f877a'), haze, d));
      box(ctx, P, scene, v3(o.pos.x + 40, 0, o.pos.z + o.len), 4, 4, 9, '#d8463a', d);
    } else if (o.kind === 'boat') {
      const c = o.pos, L2 = o.len / 2, ch = Math.cos(o.heading), sh = Math.sin(o.heading);
      const at = (a, b, y = 0.4) => v3(c.x + a * ch - b * sh, y, c.z + a * sh + b * ch);
      groundShadow(ctx, P, scene, c, L2, 2.4, 3.2, o.heading, d);
      fillPoly(ctx, P, [at(-L2, -2.2), at(L2 * 0.6, -2.2), at(L2, 0), at(L2 * 0.6, 2.2), at(-L2, 2.2)], hazed(rgb(o.color), haze, d));
      box(ctx, P, scene, at(-L2 * 0.3, 0, 0), o.len * 0.3, 2.6, 2.2, '#f4efe4', d);
    } else if (o.kind === 'lighthouse') {
      for (let k = 0; k < 6; k++) box(ctx, P, scene, v3(o.pos.x, k * 6, o.pos.z), 8 - k * 0.6, 8 - k * 0.6, 6, k % 2 ? '#c8372d' : '#f4f1e8', d);
      box(ctx, P, scene, v3(o.pos.x, 36, o.pos.z), 5, 5, 3, '#2a2f33', d);
      const lamp = P.project(v3(o.pos.x, 38, o.pos.z));
      if (lamp) {
        const r = Math.max(6, (14 * P.focal) / lamp.z);
        const g = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, r);
        g.addColorStop(0, 'rgba(255,240,190,0.95)'); g.addColorStop(1, 'rgba(255,240,190,0)');
        ctx.fillStyle = g; ctx.fillRect(lamp.x - r, lamp.y - r, r * 2, r * 2);
      }
    } else if (o.kind === 'tent') {
      const c = o.pos, w = o.w / 2, dd = o.d / 2;
      const col = rgb(o.color);
      fillPoly(ctx, P, [v3(c.x - w, 0, c.z - dd), v3(c.x + w, 0, c.z - dd), v3(c.x + w, o.h, c.z), v3(c.x - w, o.h, c.z)], hazed(shade(col, 0.95), haze, d));
      fillPoly(ctx, P, [v3(c.x - w, 0, c.z + dd), v3(c.x + w, 0, c.z + dd), v3(c.x + w, o.h, c.z), v3(c.x - w, o.h, c.z)], hazed(shade(col, 0.7), haze, d));
    } else if (o.kind === 'car') {
      box(ctx, P, scene, o.pos, 4.2, 1.9, 1.4, o.color, d);
    } else if (o.kind === 'sock') {
      const base = P.project(o.pos), top = P.project(v3(o.pos.x, 9, o.pos.z));
      if (!base || !top) continue;
      ctx.strokeStyle = '#ddd'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      const tip = P.project(v3(o.pos.x + 5, 8.6, o.pos.z + 2));
      if (tip) { ctx.strokeStyle = '#f26b1d'; ctx.lineWidth = Math.max(2, (1.6 * P.focal) / base.z); ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(tip.x, tip.y); ctx.stroke(); }
    }
  }
  if (!peopleDrawn) drawPeople(ctx, P, scene);
}

function drawPeople(ctx, P, scene) {
  const haze = rgb(scene.light.haze);
  const cam = P.cam.pos;
  const d0 = Math.hypot(cam.x, cam.z - CROWD_LINE_Z);
  if (d0 > 5000) return;
  const list = scene.people;
  for (let i = 0; i < list.length; i++) {
    const q = list[i];
    const p = P.project(v3(q.x, 0, q.z));
    if (!p) continue;
    const s = P.focal / p.z;
    const h = q.h * s;
    if (h < 0.5) {
      if (i % 3) continue;
      ctx.fillStyle = css(hazed(q.c, haze, d0));
      ctx.fillRect(p.x, p.y - 1, 1.2, 1);
      continue;
    }
    ctx.fillStyle = css(hazed(q.c, haze, d0));
    ctx.fillRect(p.x - h * 0.18, p.y - h, Math.max(1, h * 0.36), h * 0.8);
    ctx.fillStyle = css(hazed(rgb('#d9a77f'), haze, d0));
    ctx.fillRect(p.x - h * 0.12, p.y - h * 1.12, Math.max(1, h * 0.24), h * 0.2);
  }
}

// ---------------------------------------------------------------- show furniture

/** The entry ring: a glowing gold ring facing along the show axis, with its label. */
export function drawGate(ctx, P, gate, label, active) {
  const c = fromShow(gate);
  const pts = [];
  // The gate to fly never shrinks below a readable mark on screen, however far off it is.
  const c0 = P.project(c);
  const R = active && c0 ? Math.max(gate.radius, (30 * c0.z) / P.focal) : gate.radius;
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const p = P.project(v3(c.x, c.y + Math.cos(a) * R, c.z + Math.sin(a) * R));
    pts.push(p);
  }
  const ctr = P.project(c);
  if (!ctr) return null;
  const w = clamp((3.2 * P.focal) / ctr.z, 2.5, 16);
  ctx.save();
  ctx.lineCap = 'round';
  for (const [lw, col] of [[w * 2.6, active ? 'rgba(255,196,60,0.25)' : 'rgba(255,220,150,0.12)'], [w, active ? '#ffc23d' : 'rgba(255,214,140,0.7)'], [w * 0.35, '#fff3c4']]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.beginPath();
    let pen = false;
    for (const p of pts) {
      if (!p) { pen = false; continue; }
      if (!pen) { ctx.moveTo(p.x, p.y); pen = true; } else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }
  ctx.restore();
  const top = P.project(v3(c.x, c.y + R + 6, c.z));
  // The ring's screen box, glow included, so labels can keep clear of its stroke.
  const seen = pts.filter(Boolean);
  const xs = seen.map((p) => p.x), ys = seen.map((p) => p.y);
  const pad = w * 1.3;
  const box = seen.length ? { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad, w: Math.max(...xs) - Math.min(...xs) + 2 * pad, h: Math.max(...ys) - Math.min(...ys) + 2 * pad } : null;
  return top ? { x: top.x, y: top.y, label, box } : null;
}

/**
 * The ideal trace: a dashed cyan line along the figure, bright ahead of the aircraft and
 * faint behind it. Returns a point on the line a little ahead, for its "IDEAL LINE" label.
 */
export function drawIdealTrace(ctx, P, figure, progress, keepOff = null) {
  const pts = figure.points;
  const proj = pts.map((q) => {
    const p = P.project(fromShow(q));
    return p && p.z > 10 ? p : null; // close to the camera the line would balloon
  });
  ctx.save();
  ctx.lineCap = 'round';
  const step = 2;
  for (let i = 0; i + step < pts.length; i += step * 2) {
    const A = proj[i], B = proj[i + step];
    if (!A || !B) continue;
    const ahead = i >= progress;
    const w = clamp((0.7 * P.focal) / ((A.z + B.z) / 2), 1.5, 4);
    ctx.strokeStyle = ahead ? 'rgba(20,60,80,0.35)' : 'rgba(20,60,80,0.12)';
    ctx.lineWidth = w + 2;
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
    ctx.strokeStyle = ahead ? 'rgba(170,240,255,0.95)' : 'rgba(170,240,255,0.3)';
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke();
  }
  ctx.restore();
  const W = ctx.canvas.width, H = ctx.canvas.height;
  // Label the line ahead of the aircraft if it is on screen, else wherever it shows.
  const order = [];
  for (let i = Math.floor(progress) + 20; i < pts.length; i += 2) order.push(i);
  for (let i = Math.min(pts.length - 1, Math.floor(progress) + 19); i >= 0; i -= 2) order.push(i);
  for (const i of order) {
    const p = proj[i];
    if (p && p.x > 430 && p.x < W - 430 && p.y > 200 && p.y < H - 230 && farFrom(p, keepOff)) return { x: p.x, y: p.y };
  }
  return null;
}

/** True if screen point p is outside the circle keepOff {x, y, r} (or there is none). */
const farFrom = (p, k) => !k || Math.hypot(p.x - k.x, p.y - k.y) > k.r;

/**
 * The rival's best line through the figure: a faint pink ghost beside the ideal trace,
 * thin and continuous so it never reads as the dashed line you are scored against.
 * Returns a point on it for its label, or null.
 */
export function drawGhostTrace(ctx, P, points, keepOff = null) {
  // The rival's past run as ONE clean dashed line: of the stretches that stay on screen and
  // clear of the camera, only the longest is drawn, so it never breaks into scribbles.
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const runs = [];
  let cur = [];
  for (const q of points) {
    const p = P.project(fromShow(q));
    if (p && p.z > 30 && p.x > -40 && p.x < W + 40 && p.y > -40 && p.y < H + 40) cur.push(p);
    else if (cur.length) { runs.push(cur); cur = []; }
  }
  if (cur.length) runs.push(cur);
  const len = (r) => r.reduce((a, p, i) => a + (i ? Math.hypot(p.x - r[i - 1].x, p.y - r[i - 1].y) : 0), 0);
  const line = runs.reduce((best, r) => (len(r) > len(best) ? r : best), []);
  if (line.length < 2) return null;
  ctx.save();
  ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
  ctx.setLineDash([12, 9]);
  for (const [lw, col] of [[4.5, 'rgba(10,24,52,0.35)'], [2.4, 'rgba(120,170,255,0.95)']]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw;
    ctx.beginPath();
    line.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  }
  ctx.restore();
  let best = null;
  for (const p of line) {
    if (p.x > 420 && p.x < W - 420 && p.y > 200 && p.y < H - 150 && farFrom(p, keepOff) && (!best || p.x < best.x)) best = { x: p.x, y: p.y };
  }
  return best;
}

/** The ribbon-cut masts: two poles across the line with a striped ribbon, or its cut ends. */
export function drawRibbon(ctx, P, figure, cut, scene) {
  const rb = figure.ribbon;
  const haze = rgb(scene.light.haze);
  const poleH = rb.v + 10;
  const sides = [-(rb.wHalf + 4), rb.wHalf + 4];
  const d = Math.hypot(P.cam.pos.x - rb.u, P.cam.pos.z - SHOW_AXIS_Z);
  for (const w of sides) {
    const c = fromShow({ u: rb.u, v: 0, w });
    const base = P.project(c), top = P.project(v3(c.x, poleH, c.z));
    if (!base || !top) continue;
    ctx.strokeStyle = css(hazed(rgb('#f4efe4'), haze, d));
    ctx.lineWidth = Math.max(2, (0.6 * P.focal) / base.z);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    ctx.fillStyle = '#c8372d';
    const r = Math.max(2.5, (1 * P.focal) / top.z);
    ctx.beginPath(); ctx.arc(top.x, top.y, r, 0, Math.PI * 2); ctx.fill();
  }
  // The ribbon: red and white bands, fluttering; two hanging ends once it is cut.
  const at = (w, k) => P.project(fromShow({ u: rb.u + Math.sin(k * 9 + w * 0.2) * 0.8, v: rb.v + 1.5 * Math.sin(w * 0.25) - (cut ? Math.abs(w - (w > 0 ? sides[1] : sides[0])) * 0.55 : 0), w }));
  const spans = cut ? [[sides[0], sides[0] * 0.45], [sides[1] * 0.45, sides[1]]] : [[sides[0], sides[1]]];
  for (const [w0, w1] of spans) {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = at(w0 + ((w1 - w0) * i) / n, i), b = at(w0 + ((w1 - w0) * (i + 1)) / n, i + 1);
      if (!a || !b) continue;
      ctx.strokeStyle = i % 2 ? '#f6f1e6' : '#d23a2c';
      ctx.lineWidth = Math.max(3, (1.6 * P.focal) / a.z);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
}

let smokeLayer = null;
let shadeLayer = null;

/**
 * Display smoke as soft puffs, not a stroke. Every puff is one pre-rendered sprite (white
 * #FFF8F0, solid over the inner 45% of its radius, falling to clear at the rim), drawn with
 * drawImage, scaled and turned along the path; no gradient is built per frame.
 * Puffs sit 0.8 r / 2 apart along the screen path (two to a segment one radius long).
 * Along the trail, age a runs from 0 at the tail to 1 at the oldest end: radius 7 -> 34 px,
 * alpha 0.95 (1 - a)^0.6. Smooth noise pushes each puff across the path by up to 11 px x a
 * and varies its radius +-15%, so the line is crisp at the aircraft and wanders and frays as it
 * ages. The same puffs, tinted warm grey, go 3 px down-sun at 0.22 alpha under the white for a shaded
 * underside; over the oldest 20% every third puff is dropped and alpha halved again, so the
 * end breaks into wisps. The figure being scored always spans the newest 40% of a, where the
 * puffs stay tight and dense so its shape reads at 250 px.
 */
export const SMOKE = {
  r0: 7, r1: 34, alpha: 0.95, power: 0.6, wander: 11, ragged: 0.15, perSeg: 2,
  color: '#FFF8F0', shadow: '#E6D9CB', shadowAlpha: 0.22, shadowPx: 3, wisps: 0.8, figure: 0.4, hotPx: 36,
};

const SPRITE_R = 64;
let sprite = null;
/** The one puff sprite, rendered once. */
function puffSprite() {
  if (sprite) return sprite;
  const s = SPRITE_R * 2;
  sprite = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(s, s) : Object.assign(document.createElement('canvas'), { width: s, height: s });
  const g = sprite.getContext('2d');
  const grd = g.createRadialGradient(SPRITE_R, SPRITE_R, 0, SPRITE_R, SPRITE_R, SPRITE_R);
  const [r, gr, b] = rgb(SMOKE.color);
  // Solid core over the inner 45%, then an eased fall to nothing at the rim.
  for (let k = 0; k <= 12; k++) {
    const t = k / 12;
    const edge = t <= 0.45 ? 1 : (1 - (t - 0.45) / 0.55) ** 1.8;
    grd.addColorStop(t, `rgba(${r},${gr},${b},${edge.toFixed(3)})`);
  }
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  return sprite;
}

/** Smooth noise in [-1, 1]: three incommensurate sines, steady from frame to frame. */
const noise = (x) => 0.5 * Math.sin(x * 1.7) + 0.3 * Math.sin(x * 3.1 + 1.3) + 0.2 * Math.sin(x * 5.3 + 0.7);

/**
 * `hold` (seconds): smoke younger than this belongs to the figure still being scored; it is
 * mapped onto the newest 40% of the trail's age, the rest of the trail onto the older 60%.
 * `tail`: the drawn tail while smoke is on, so the newest strand ends exactly there.
 * Drawn into the world, above the terrain and under the aircraft; clipped away from the HUD
 * panels in `clip`, which are drawn over it.
 */
export function drawSmoke(ctx, P, strands, scene, clip = [], tail = null, hold = 0) {
  strands = strands.map((s) => s.slice());
  if (tail) {
    // The strand still being laid: drop what the sim laid ahead of the tail, end on the tail.
    let s = strands[strands.length - 1];
    if (!s || s[s.length - 1].age > 0.6) { s = []; strands.push(s); }
    const ahead = (q) => (q.pos.x - tail.pos.x) * tail.fwd.x + (q.pos.y - tail.pos.y) * tail.fwd.y + (q.pos.z - tail.pos.z) * tail.fwd.z > -0.5;
    while (s.length && ahead(s[s.length - 1])) s.pop();
    const born = s.length ? s[s.length - 1].born + s[s.length - 1].age : 0;
    s.push({ pos: tail.pos, width: 0, alpha: 1, age: 0, born, tail: true });
  }
  const W = ctx.canvas.width, H = ctx.canvas.height;
  if (!smokeLayer || smokeLayer.width !== W || smokeLayer.height !== H) {
    smokeLayer = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
    shadeLayer = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  }
  const img = puffSprite();
  // Age across the whole trail: the scored figure on [0, 0.4], older smoke on [0.4, 1].
  let oldest = 0;
  for (const s of strands) for (const q of s) oldest = Math.max(oldest, q.age);
  const ageOf = (age) => {
    if (hold > 0 && oldest > hold) return age <= hold ? SMOKE.figure * (age / hold) : SMOKE.figure + (1 - SMOKE.figure) * ((age - hold) / (oldest - hold));
    return oldest > 0 ? age / oldest : 0;
  };
  // Puffs: walk each projected strand and lay a puff every 0.8 r / perSeg px of path, so a
  // segment one radius long holds perSeg overlapping puffs and the core never shows a gap.
  const puffs = [];
  const step = (a) => (0.8 * (SMOKE.r0 + (SMOKE.r1 - SMOKE.r0) * a)) / SMOKE.perSeg;
  for (const strand of strands) {
    const n = strand.length;
    if (n < 2) continue;
    const fade = strand[n - 1].tail ? 1 : clamp(1 - strand[n - 1].age / 60, 0, 1) ** 1.2;
    if (fade <= 0.01) continue;
    const hot = Boolean(strand[n - 1].tail);
    let prev = null, next = 0, k = 0; // next: path px from prev to the next puff
    for (let i = 0; i < n; i++) {
      const q = strand[i];
      const p = P.project(q.pos);
      if (!p || p.z < 1) { prev = null; next = 0; continue; }
      if (prev && i < n - 1 && Math.hypot(p.x - prev.x, p.y - prev.y) < 2) continue;
      const cur = { x: p.x, y: p.y, z: p.z, a: ageOf(q.age), born: q.born ?? 0 };
      if (prev) {
        const dx = cur.x - prev.x, dy = cur.y - prev.y, len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len, ang = Math.atan2(dy, dx);
        let d = next;
        while (d <= len) {
          const t = d / len;
          const a = prev.a + (cur.a - prev.a) * t;
          const nz = noise((prev.born + (cur.born - prev.born) * t) * 2.3);
          const r = (SMOKE.r0 + (SMOKE.r1 - SMOKE.r0) * a) * (1 + SMOKE.ragged * nz) * (0.35 + 0.65 * fade);
          let alpha = SMOKE.alpha * (1 - a) ** SMOKE.power * fade * smoothstep(3, 12, prev.z + (cur.z - prev.z) * t);
          d += step(a);
          k++;
          if (a > SMOKE.wisps) { if (k % 3 === 2) continue; alpha *= 0.5; }
          if (alpha < 0.01) continue;
          const off = nz * SMOKE.wander * a;
          puffs.push({ x: prev.x + dx * t + nx * off, y: prev.y + dy * t + ny * off, r, alpha, ang, hot });
        }
        next = d - len;
      }
      prev = cur;
    }
  }
  if (!puffs.length) return;
  // The nozzle's last few px are white-hot: the freshest smoke is the brightest thing.
  if (tail) {
    let back = 0;
    for (let i = puffs.length - 1; i > 0 && back < SMOKE.hotPx && puffs[i].hot; i--) {
      puffs[i].heat = 1 - back / SMOKE.hotPx;
      back += Math.hypot(puffs[i].x - puffs[i - 1].x, puffs[i].y - puffs[i - 1].y);
    }
  }
  // Down-sun on screen: the sun's direction, reversed, projected at the newest smoke.
  let sx = 0, sy = SMOKE.shadowPx;
  const last = strands.findLast((st) => st.length);
  const at = tail ? tail.pos : last[last.length - 1].pos;
  const c = P.project(at);
  const d = c && P.project({ x: at.x - scene.sunDir.x * 20, y: at.y - scene.sunDir.y * 20, z: at.z - scene.sunDir.z * 20 });
  if (c && d) { const l = Math.hypot(d.x - c.x, d.y - c.y); if (l > 0.5) { sx = ((d.x - c.x) / l) * SMOKE.shadowPx; sy = ((d.y - c.y) / l) * SMOKE.shadowPx; } }
  const sc = smokeLayer.getContext('2d');
  const stamp = (q, dx, dy, alpha) => {
    sc.globalAlpha = Math.min(1, alpha);
    sc.setTransform(Math.cos(q.ang), Math.sin(q.ang), -Math.sin(q.ang), Math.cos(q.ang), q.x + dx, q.y + dy);
    const s = q.r / SPRITE_R;
    sc.drawImage(img, -q.r * 1.15, -q.r, 2 * SPRITE_R * s * 1.15, 2 * SPRITE_R * s);
  };
  ctx.save();
  if (clip.length) {
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    for (const r of clip) { ctx.moveTo(r.x, r.y); ctx.lineTo(r.x, r.y + r.h); ctx.lineTo(r.x + r.w, r.y + r.h); ctx.lineTo(r.x + r.w, r.y); ctx.closePath(); }
    ctx.clip('evenodd');
  }
  // White layer: every puff stamped once, then the hot nozzle added on top to pure white.
  sc.setTransform(1, 0, 0, 1, 0, 0);
  sc.globalCompositeOperation = 'source-over';
  sc.clearRect(0, 0, W, H);
  for (const q of puffs) stamp(q, 0, 0, q.alpha);
  sc.globalCompositeOperation = 'lighter';
  for (const q of puffs) if (q.heat > 0) stamp(q, 0, 0, 0.12 * q.heat);
  sc.globalCompositeOperation = 'source-over';
  sc.setTransform(1, 0, 0, 1, 0, 0);
  sc.globalAlpha = 1;
  // Shadow: the same puffs tinted warm grey, laid 3 px down-sun under the white.
  const tc = shadeLayer.getContext('2d');
  tc.globalCompositeOperation = 'copy';
  tc.drawImage(smokeLayer, 0, 0);
  tc.globalCompositeOperation = 'source-in';
  tc.fillStyle = SMOKE.shadow;
  tc.fillRect(0, 0, W, H);
  tc.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = SMOKE.shadowAlpha;
  ctx.drawImage(shadeLayer, sx, sy);
  ctx.globalAlpha = 1;
  ctx.drawImage(smokeLayer, 0, 0);
  ctx.restore();
}

/** Night: runway edge lights, crowd lanterns, town windows and harbour lights, with glow. */
function drawNightGround(ctx, P, scene) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const l of scene.lights) {
    const p = P.project(v3(l.x, l.y, l.z));
    if (!p) continue;
    const r = clamp((l.r * P.focal) / p.z, 1.5, 22);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.4);
    g.addColorStop(0, `rgba(${l.c},0.95)`);
    g.addColorStop(0.3, `rgba(${l.c},0.35)`);
    g.addColorStop(1, `rgba(${l.c},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(p.x - r * 2.4, p.y - r * 2.4, r * 4.8, r * 4.8);
  }
  ctx.restore();
}

/**
 * How much of the frame is sky, for the shot check: the world is drawn twice off screen,
 * once as sky and clouds only and once whole; a sampled pixel counts as sky where the two
 * agree and it lies above the horizon. Returns the fraction of rows 0..`bottom` and the
 * horizon's screen row at the frame centre.
 */
export function skyFraction(P, scene, W, H, bottom = H, step = 4) {
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c.getContext('2d'); };
  const a = make(), b = make();
  HAZE_K = 1 - 0.65 * (scene.light.clear ?? 0);
  drawSky(a, P, scene, W, H);
  drawClouds(a, P, scene);
  drawWorld(b, P, scene, W, H);
  const pa = a.getImageData(0, 0, W, bottom).data, pb = b.getImageData(0, 0, W, bottom).data;
  const hz = horizon(P);
  const above = (x, y) => hz && (x - hz.mid.x) * hz.nx + (y - hz.mid.y) * hz.ny < 0;
  let sky = 0, n = 0;
  for (let y = step / 2; y < bottom; y += step) {
    for (let x = step / 2; x < W; x += step) {
      n++;
      const i = (Math.floor(y) * W + Math.floor(x)) * 4;
      const same = Math.abs(pa[i] - pb[i]) + Math.abs(pa[i + 1] - pb[i + 1]) + Math.abs(pa[i + 2] - pb[i + 2]) < 6;
      if (same && above(x, y)) sky++;
    }
  }
  // The horizon row at the frame's centre column.
  const hy = hz ? hz.mid.y - ((W / 2 - hz.mid.x) * hz.nx) / (hz.ny || 1e-6) : null;
  return { frac: sky / n, horizonY: hy == null ? null : Math.round(hy) };
}

/** Everything behind the aircraft: sky, skyline, ground, airfield, scenery, night lights. */
export function drawWorld(ctx, P, scene, W, H) {
  HAZE_K = 1 - 0.65 * (scene.light.clear ?? 0);
  const hz = drawSky(ctx, P, scene, W, H);
  drawClouds(ctx, P, scene);
  drawSkyline(ctx, P, scene);
  drawGround(ctx, P, scene, hz);
  drawObjects(ctx, P, scene);
  if (scene.light.night) drawNightGround(ctx, P, scene);
}
