// The world in one painterly style: graded sky, sun and clouds, a skyline of hills and
// the volcano cone, the sea with its glint, the coast, fields, the airfield with its
// numbered runway, hangars and tower, the crowd line, trees, and the display box markers.

import { BOX, CROWD_LINE_Z, RUNWAY, SHOW_AXIS_Z, fromShow } from './display-box.js';
import { coastZ } from './terrain.js';
import { LIGHTS } from './shows.js';
import { makeRng, hashSeed } from './random.js';
import { css, hazed, mix, rgb, shade } from './color.js';
import { DEG, clamp, normalize, smoothstep, v3 } from './vector-math.js';

const FAR = 28000;

/** Static scenery for a show, built once from its seed and light. */
export function createScene(show, seed) {
  const light = LIGHTS[show.light] ?? LIGHTS.evening;
  const rng = makeRng(hashSeed(seed, show.venue?.id ?? 'venue', 'scene'));
  const az = light.sunAz * DEG, el = light.sunEl * DEG;
  const sunDir = normalize(v3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)));
  const land = rgb(light.land);
  const fieldTints = [[0.95, 1.05, 0.8], [1.15, 1.05, 0.7], [0.85, 0.95, 0.75], [1.25, 1.1, 0.75], [0.8, 0.9, 0.7], [1.05, 1.12, 0.85]];
  const fields = [];
  for (let x = -4200; x < 4200; x += 300) {
    for (let z = -3000; z < 1200; z += 260) {
      const cx = x + 150, cz = z + 130;
      if (cz > coastZ(cx) - 90) continue;
      if (Math.abs(cx) < 1000 && cz > 120 && cz < 600) continue; // airfield grass is drawn separately
      if (Math.abs(cx) < 900 && cz > -220 && cz < 120) continue; // crowd enclosure
      const t = rng.pick(fieldTints);
      const jitter = rng.range(-30, 30);
      fields.push({
        pts: [v3(x + 8, 0, z + 8 + jitter * 0.3), v3(x + 292, 0, z + 8), v3(x + 292, 0, z + 252), v3(x + 8, 0, z + 252 - jitter * 0.3)],
        color: [land[0] * t[0], land[1] * t[1], land[2] * t[2]],
        rows: rng.chance(0.35),
      });
    }
  }
  const objects = [];
  const okTree = (x, z) => z < coastZ(x) - 40 && !(Math.abs(x) < 1050 && z > 90 && z < 620) && !(Math.abs(x) < 950 && z > -260 && z < 110);
  for (let i = 0; i < 520; i++) {
    const cluster = { x: rng.range(-3800, 3800), z: rng.range(-2800, 900) };
    const n = rng.int(5) + 1;
    for (let j = 0; j < n; j++) {
      const x = cluster.x + rng.range(-45, 45), z = cluster.z + rng.range(-45, 45);
      if (okTree(x, z)) objects.push({ kind: 'tree', pos: v3(x, 0, z), r: rng.range(5, 9), h: rng.range(9, 15), tone: rng.range(0.75, 1.1) });
    }
  }
  // Palms along the shore.
  for (let x = -2600; x < 2600; x += rng.range(30, 70)) {
    const z = coastZ(x) - rng.range(30, 60);
    if (!(Math.abs(x) < 1050 && z < 620)) objects.push({ kind: 'palm', pos: v3(x, 0, z), h: rng.range(11, 16), lean: rng.range(-0.3, 0.3) });
  }
  const hangarColors = ['#c9cfd2', '#b8c3c9', '#d4cdbd', '#aebfc4'];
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
  const clouds = [];
  for (let i = 0; i < 12; i++) {
    const a = rng.range(0, Math.PI * 2), d = rng.range(3500, 9000);
    clouds.push({ pos: v3(Math.sin(a) * d, rng.range(900, 1700), Math.cos(a) * d), puffs: Array.from({ length: 5 }, () => ({ dx: rng.range(-260, 260), dy: rng.range(-40, 80), r: rng.range(140, 300) })) });
  }
  return { show, light, sunDir, fields, objects, people, clouds, seed };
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
  const g = ctx.createLinearGradient(hz.mid.x - hz.nx * 900, hz.mid.y - hz.ny * 900, hz.mid.x, hz.mid.y);
  g.addColorStop(0, css(zen));
  g.addColorStop(0.55, css(midC));
  g.addColorStop(0.92, css(hor));
  g.addColorStop(1, css(mix(hor, rgb(L.haze), 0.5)));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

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
  const lightC = mix([255, 252, 245], rgb('#ffd6a0'), 0.35 * L.warm);
  const shadowC = mix(rgb(L.sky[1]), [90, 100, 130], 0.4);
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

/** Elevation profile (degrees) of each skyline layer by azimuth (degrees). */
const SKYLINE = [
  { tone: 0.62, fade: 0.75, el: (a) => 0.7 + 0.5 * Math.sin(a * 0.07) + 0.35 * Math.sin(a * 0.19 + 1) + 0.2 * Math.sin(a * 0.43) },
  { tone: 0.7, fade: 0.55, el: (a) => (inArc(a, 120, 280) ? 1.7 + 0.9 * Math.sin(a * 0.11) + 0.6 * Math.sin(a * 0.31 + 2) + 0.3 * Math.sin(a * 0.9) : -1) },
  { tone: 0.66, fade: 0.38, volcano: true, el: (a) => volcanoEl(a) },
];
const VOLCANO_AZ = 292;
function inArc(a, lo, hi) {
  const x = ((a % 360) + 360) % 360;
  return x >= lo && x <= hi;
}
function volcanoEl(a) {
  let d = a - VOLCANO_AZ;
  d = ((d + 540) % 360) - 180;
  const half = 16;
  if (Math.abs(d) > half) return 0.4 + 0.3 * Math.sin(a * 0.2);
  const t = 1 - Math.abs(d) / half;
  let e = 0.4 + 6.2 * Math.pow(t, 1.6);
  if (Math.abs(d) < 1.2) e -= 0.35 * (1 - Math.abs(d) / 1.2); // crater notch
  return e;
}

function drawSkyline(ctx, P, scene) {
  const L = scene.light;
  const yaw = Math.atan2(P.cam.fwd.x, P.cam.fwd.z) / DEG;
  const hazeC = rgb(L.haze);
  const base = mix(rgb(L.sky[0]), rgb('#4a5a66'), 0.5);
  for (const layer of SKYLINE) {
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
    const col = mix(shade(base, layer.tone * 1.25), hazeC, layer.fade);
    ctx.fillStyle = css(col);
    ctx.beginPath();
    ctx.moveTo(top[0].x, top[0].y);
    for (const p of top) ctx.lineTo(p.x, p.y);
    for (let i = bottom.length - 1; i >= 0; i--) ctx.lineTo(bottom[i].x, bottom[i].y);
    ctx.closePath();
    ctx.fill();
    if (layer.volcano) drawVolcanoDetail(ctx, P, scene, col);
  }
}

function drawVolcanoDetail(ctx, P, scene, col) {
  const L = scene.light;
  const at = (az, el) => P.projectDir(normalize(v3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG))));
  // Sunlit flank and gullies.
  const sunSide = Math.sin((L.sunAz - VOLCANO_AZ) * DEG) > 0 ? 1 : -1;
  const peak = at(VOLCANO_AZ, 6.4);
  const foot = at(VOLCANO_AZ + sunSide * 15, 0.3);
  const footIn = at(VOLCANO_AZ + sunSide * 3, 0.3);
  if (peak && foot && footIn) {
    ctx.fillStyle = css(mix(col, rgb('#ffcf99'), 0.22 * L.warm + 0.05));
    ctx.beginPath();
    ctx.moveTo(peak.x, peak.y);
    ctx.lineTo(foot.x, foot.y);
    ctx.lineTo(footIn.x, footIn.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = css(shade(col, 0.82), 0.6);
  ctx.lineWidth = 1.2;
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    const a = at(VOLCANO_AZ + i * 0.5, 5.8 - Math.abs(i) * 0.25);
    const b = at(VOLCANO_AZ + i * 2.6, 0.8);
    if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  // Plume drifting from the crater.
  for (let i = 0; i < 7; i++) {
    const p = at(VOLCANO_AZ + i * 1.3, 6.6 + i * 0.75);
    if (!p) continue;
    const r = 10 + i * 7;
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, `rgba(235,228,220,${0.5 - i * 0.05})`);
    g.addColorStop(1, 'rgba(235,228,220,0)');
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

function coastline(x0, x1, step, off = 0) {
  const pts = [];
  for (let x = x0; x <= x1; x += step) pts.push(v3(x, 0, (Math.abs(x) < 6000 ? coastZ(x) : 860) + off));
  return pts;
}

function drawGround(ctx, P, scene, hz, W, H) {
  const L = scene.light;
  const cam = P.cam.pos;
  const land = rgb(L.land), sea = rgb(L.sea), haze = rgb(L.haze);
  // Sea, then land over it up to the coast.
  fillPoly(ctx, P, [v3(-FAR, 0, 700), v3(FAR, 0, 700), v3(FAR, 0, FAR), v3(-FAR, 0, FAR)], hazed(sea, haze, 3000));
  const near = coastline(-6000, 6000, 60);
  fillPoly(ctx, P, [v3(-FAR, 0, -FAR), v3(FAR, 0, -FAR), v3(FAR, 0, 860), v3(6000, 0, 860), ...near.slice().reverse(), v3(-6000, 0, 860), v3(-FAR, 0, 860)], hazed(land, haze, 2500));
  // Beach and surf.
  for (let i = 0; i < near.length - 1; i++) {
    const a = near[i], b = near[i + 1];
    const d = Math.hypot(a.x - cam.x, a.z - cam.z);
    if (d > 9000) continue;
    fillPoly(ctx, P, [v3(a.x, 0, a.z - 26), v3(b.x, 0, b.z - 26), v3(b.x, 0, b.z + 4), v3(a.x, 0, a.z + 4)], hazed(rgb('#e6d3a3'), haze, d));
    fillPoly(ctx, P, [v3(a.x, 0, a.z + 4), v3(b.x, 0, b.z + 4), v3(b.x, 0, b.z + 14), v3(a.x, 0, a.z + 14)], hazed(rgb('#eef3ee'), haze, d), 0.75);
  }
  // Fields, far first.
  const fs = scene.fields.map((f) => ({ f, d: Math.hypot(f.pts[0].x + 150 - cam.x, f.pts[0].z + 130 - cam.z) })).filter((x) => x.d < 9000).sort((a, b) => b.d - a.d);
  for (const { f, d } of fs) {
    if (fillPoly(ctx, P, f.pts, hazed(f.color, haze, d)) && f.rows && d < 1800) {
      ctx.strokeStyle = css(shade(hazed(f.color, haze, d), 0.85), 0.5);
      ctx.lineWidth = 1;
      for (let k = 1; k < 6; k++) {
        const t = k / 6;
        const a = P.project(v3(f.pts[0].x + 284 * t, 0, f.pts[0].z));
        const b = P.project(v3(f.pts[0].x + 284 * t, 0, f.pts[2].z));
        if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
    }
  }
  // Sun glint on the sea.
  const g = P.projectDir(normalize(v3(scene.sunDir.x, -scene.sunDir.y * 0.6, scene.sunDir.z)));
  if (g) {
    const grd = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, 260);
    grd.addColorStop(0, `rgba(255,236,200,${0.55 * (0.5 + 0.5 * L.warm)})`);
    grd.addColorStop(1, 'rgba(255,236,200,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, 300, 40, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawAirfield(ctx, P, scene);
  // Distance haze over the ground near the horizon.
  if (hz) {
    const grd = ctx.createLinearGradient(hz.mid.x, hz.mid.y, hz.mid.x + hz.nx * 170, hz.mid.y + hz.ny * 170);
    grd.addColorStop(0, css(haze, 0.8));
    grd.addColorStop(0.35, css(haze, 0.35));
    grd.addColorStop(1, css(haze, 0));
    ctx.fillStyle = grd;
    const ex = hz.B.x - hz.A.x, ey = hz.B.y - hz.A.y;
    const el = Math.hypot(ex, ey) || 1;
    const ux = (ex / el) * 4000, uy = (ey / el) * 4000;
    ctx.beginPath();
    ctx.moveTo(hz.mid.x - ux - hz.nx * 2, hz.mid.y - uy - hz.ny * 2);
    ctx.lineTo(hz.mid.x + ux - hz.nx * 2, hz.mid.y + uy - hz.ny * 2);
    ctx.lineTo(hz.mid.x + ux + hz.nx * 400, hz.mid.y + uy + hz.ny * 400);
    ctx.lineTo(hz.mid.x - ux + hz.nx * 400, hz.mid.y - uy + hz.ny * 400);
    ctx.closePath();
    ctx.fill();
  }
  void W; void H;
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
}

// ---------------------------------------------------------------- objects

function box(ctx, P, scene, c, w, d, h, color, dist, roof) {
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
    const rc = shade(rgb('#7f8a8f'), 1);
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
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const p = P.project(v3(c.x, c.y + Math.cos(a) * gate.radius, c.z + Math.sin(a) * gate.radius));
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
  const top = P.project(v3(c.x, c.y + gate.radius + 6, c.z));
  return top ? { x: top.x, y: top.y, label } : null;
}

/** The ideal trace as a dotted ghost, brighter near the aircraft's progress. */
export function drawIdealTrace(ctx, P, figure, progress) {
  const pts = figure.points;
  for (let i = 0; i < pts.length; i += 3) {
    const p = P.project(fromShow(pts[i]));
    if (!p) continue;
    const r = clamp((0.9 * P.focal) / p.z, 1.6, 6);
    const ahead = i >= progress;
    ctx.fillStyle = ahead ? 'rgba(170,240,255,0.92)' : 'rgba(170,240,255,0.35)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The smoke ribbon: a soft shaded underlayer, then the bright core, fading with age. */
export function drawSmoke(ctx, P, segments, scene) {
  const warm = mix([248, 248, 246], rgb('#ffd8b0'), 0.25 * scene.light.warm);
  const shadowC = mix(rgb(scene.light.sky[1]), [120, 120, 130], 0.5);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const proj = [];
  for (const s of segments) {
    const a = P.project(s.a), b = P.project(s.b);
    if (!a || !b) continue;
    const z = (a.z + b.z) / 2;
    const w = (s.width * P.focal) / z;
    if (w < 0.4) continue;
    // Smoke the camera is flying through would fill the screen: thin it out up close.
    const near = smoothstep(3, 22, z);
    if (near <= 0.02) continue;
    proj.push({ a, b, w: Math.min(w, 150), alpha: s.alpha * near });
  }
  for (const s of proj) {
    ctx.strokeStyle = css(shadowC, 0.22 * s.alpha);
    ctx.lineWidth = s.w * 1.5;
    ctx.beginPath(); ctx.moveTo(s.a.x, s.a.y + s.w * 0.12); ctx.lineTo(s.b.x, s.b.y + s.w * 0.12); ctx.stroke();
  }
  for (const s of proj) {
    ctx.strokeStyle = css(warm, 0.78 * s.alpha);
    ctx.lineWidth = s.w;
    ctx.beginPath(); ctx.moveTo(s.a.x, s.a.y); ctx.lineTo(s.b.x, s.b.y); ctx.stroke();
  }
  for (const s of proj) {
    if (s.w < 3) continue;
    ctx.strokeStyle = css([255, 255, 255], 0.5 * s.alpha);
    ctx.lineWidth = s.w * 0.35;
    ctx.beginPath(); ctx.moveTo(s.a.x, s.a.y - s.w * 0.18); ctx.lineTo(s.b.x, s.b.y - s.w * 0.18); ctx.stroke();
  }
  ctx.restore();
}

/** Everything behind the aircraft: sky, skyline, ground, airfield, scenery. */
export function drawWorld(ctx, P, scene, W, H) {
  const hz = drawSky(ctx, P, scene, W, H);
  drawClouds(ctx, P, scene);
  drawSkyline(ctx, P, scene);
  drawGround(ctx, P, scene, hz, W, H);
  drawObjects(ctx, P, scene);
}
