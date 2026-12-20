// Live island views behind the boards. The career board shows the selected show's venue
// from a high chase camera, the chosen aircraft circling the box with its smoke on; the
// debrief shows the venue after the landing, the aircraft on the runway, and the figure
// you picked hanging over the island as two traces: your smoke (white) and the ideal
// (cyan dots). Both are drawn with the flying renderers, so the boards sit on the game.

import { createCamera, projector } from './camera.js';
import { fromShow } from './display-box.js';
import { DRAW_SCALE, drawAircraft, drawAircraftShadow } from './render-aircraft.js';
import { createScene, drawSmoke, drawWorld } from './render-world.js';
import { DEG, add, cross, normalize, scale, sub, v3 } from './vector-math.js';

/**
 * A camera `dist` metres from `target` toward compass bearing `az` (0 north) and `el`
 * degrees up, turned so the target lands on screen pixel (sx, sy).
 */
export function islandCamera(target, { az, el, dist, fov = 66, sx = 640, sy = 400 }, W, H) {
  const cam = createCamera(W, H);
  cam.mode = 'orbit';
  cam.fov = fov;
  const a = az * DEG, e = el * DEG;
  cam.pos = add(target, scale(v3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), dist));
  const F = (H / 2) / Math.tan((fov * DEG) / 2);
  const d = normalize(sub(target, cam.pos));
  const xc = (sx - W / 2) / F, yc = (H / 2 - sy) / F;
  const yaw = Math.atan2(d.x, d.z) - Math.atan(xc);
  const pitch = Math.asin(d.y) - Math.atan(yc / Math.hypot(1, xc));
  cam.fwd = v3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  cam.right = normalize(cross(v3(0, 1, 0), cam.fwd));
  cam.up = cross(cam.fwd, cam.right);
  return cam;
}

let sceneCache = { key: '', scene: null };
/** The venue scenery for a show, built once per show (the board redraws every frame). */
export function sceneFor(show, seed = 1) {
  const key = `${show.id}:${seed}`;
  if (sceneCache.key !== key) sceneCache = { key, scene: createScene(show, seed) };
  return sceneCache.scene;
}

/**
 * A 3D polyline as a soft white ribbon: a dark under-stroke, then the smoke. With `fade`
 * the oldest end is thinner and fainter, in a few stretches each stroked as one path (so
 * no round caps overlap into beads).
 */
function ribbon3d(ctx, P, pts, widthNear, color = '238,240,242', fade = true) {
  const scr = pts.map((p) => P.project(p));
  const pieces = fade ? 5 : 1;
  const per = Math.ceil((scr.length - 1) / pieces);
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const pass of [0, 1]) {
    for (let k0 = 0; k0 < pieces; k0++) {
      const seg = scr.slice(k0 * per, Math.min(scr.length, (k0 + 1) * per + 1)).filter(Boolean);
      if (seg.length < 2) continue;
      const k = fade ? (k0 + 1) / pieces : 1;
      const z = seg[seg.length - 1].z;
      const w = Math.max(1.5, (widthNear * P.focal) / z) * (0.35 + 0.65 * k);
      ctx.strokeStyle = pass ? `rgba(${color},${0.3 + 0.65 * k})` : `rgba(20,30,30,${0.2 * k})`;
      ctx.lineWidth = pass ? w : w + 3;
      ctx.beginPath();
      seg.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * The aircraft on the board: a lazy orbit of the display box at 260 m, banked into the
 * turn, its smoke laid round the circle behind it. `t` in seconds turns it slowly.
 */
export function boardFlight(t) {
  const R = 330, cx = 0, cz = 330, y = 260;
  const ang = 2.3 + t * 0.12;
  const pos = v3(cx + Math.cos(ang) * R, y, cz + Math.sin(ang) * R);
  const fwd = normalize(v3(-Math.sin(ang), 0, Math.cos(ang)));
  const inward = normalize(v3(cx - pos.x, 0, cz - pos.z));
  const bank = 35 * DEG;
  const up = normalize(add(scale(v3(0, 1, 0), Math.cos(bank)), scale(inward, Math.sin(bank))));
  const right = normalize(cross(up, fwd));
  const trail = [];
  for (let k = 40; k >= 0; k--) {
    const a = ang - k * 0.045;
    trail.push(v3(cx + Math.cos(a) * R, y - 1.5 + k * 0.05, cz + Math.sin(a) * R));
  }
  return { flight: { pos, fwd, up, right, vel: scale(fwd, 60), throttle: 0.7, airspeed: 60, onGround: false }, trail };
}

/** The board's island: the selected show's venue, the aircraft circling with smoke on. */
export function drawBoardIsland(ctx, W, H, show, plane, t = 0) {
  const scene = sceneFor(show);
  const { flight, trail } = boardFlight(t);
  const cam = islandCamera(flight.pos, { az: 150, el: 34, dist: 520, fov: 66, sx: 640, sy: 300 }, W, H);
  const P = projector(cam);
  drawWorld(ctx, P, scene, W, H);
  drawAircraftShadow(ctx, P, flight, scene, DRAW_SCALE * 9);
  // The same puff smoke the show draws: point k back along the circle is k x 0.375 s old.
  const strand = trail.map((pos, i) => ({ pos, age: (trail.length - 1 - i) * 0.375, born: t - (trail.length - 1 - i) * 0.375 }));
  drawSmoke(ctx, P, [strand], scene);
  return drawAircraft(ctx, P, flight, plane, scene, t, false, DRAW_SCALE * 9);
}

/** The centre of a recorded trace, in world coordinates. */
function centreOf(points) {
  const c = points.reduce((s, p) => ({ u: s.u + p.u, v: s.v + p.v, w: s.w + p.w }), { u: 0, v: 0, w: 0 });
  const n = Math.max(1, points.length);
  return fromShow({ u: c.u / n, v: c.v / n, w: c.w / n });
}

/**
 * The debrief's island: the venue after the show, the aircraft where it stopped, and the
 * picked figure flown over it (white: your smoke; cyan dots: the ideal), so the trace
 * comparison is seen where it was flown.
 */
export function drawDebriefIsland(ctx, W, H, run, scene, res) {
  const flight = run.flight;
  const pts = res && !res.missed && res.flown?.length ? res.flown : null;
  // Frame the figure and the parked aircraft together: aim between them.
  const fig = pts ? centreOf(pts) : flight.pos;
  const target = v3(fig.x * 0.6 + flight.pos.x * 0.4, fig.y * 0.55, fig.z * 0.6 + flight.pos.z * 0.4);
  const cam = islandCamera(target, { az: 160, el: 36, dist: 1150, fov: 62, sx: 670, sy: 380 }, W, H);
  const P = projector(cam);
  drawWorld(ctx, P, scene, W, H);
  if (pts) {
    // The ideal: cyan dots along the figure as it should have been flown.
    ctx.fillStyle = 'rgba(143,232,255,0.95)';
    ctx.strokeStyle = 'rgba(10,30,40,0.5)'; ctx.lineWidth = 1;
    for (let i = 0; i < res.ideal.length; i += 2) {
      const s = P.project(fromShow(res.ideal[i]));
      if (!s) continue;
      const r = Math.max(2, (2.6 * P.focal) / s.z);
      ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // Your smoke: each stretch flown with smoke on, as a ribbon.
    let run3 = [];
    const flush = () => { if (run3.length > 1) ribbon3d(ctx, P, run3, 5, '238,240,242', false); run3 = []; };
    for (const p of pts) { if (p.smoke) run3.push(fromShow(p)); else flush(); }
    flush();
  }
  const S = DRAW_SCALE * 9;
  drawAircraftShadow(ctx, P, flight, scene, S);
  const box = drawAircraft(ctx, P, flight, run.plane, scene, run.t, run.engineCut, S);
  return { P, plane: box, figure: pts ? P.project(fig) : null };
}
