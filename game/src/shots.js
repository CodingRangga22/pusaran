// The shot director: deterministic screenshot scenes from the game's own code.
// Every scene is reached by flying the show with the autopilot from a fixed seed, so
// what the picture shows (scores, smoke, medals, credits) happened in that run.
//   ?shot=cover | decision | verdict | programme  [&seed=N]
// Decision: &hidecard=1 hides the trace card; cam/yaw/pitch/dist work there too.
// Optional tuning for the cover: &show=2&fig=1&at=0.4&cam=chase|orbit&yaw=0.6&pitch=0.2&dist=40
// cam=frame&side=-1&ox=0&oy=0 frames the figure's own plane, the aim slid ox/oy metres;
// &len=2 flies the full programme.

import { autopilotInput } from './autopilot.js';
import { fromShow } from './display-box.js';
import { DEG, MS_TO_KT, clamp, add, addScaled, cross, lerpVec, normalize, scale, sub, v3 } from './vector-math.js';
import { addProblem } from './ui-fit.js';
import { projector, updateCamera } from './camera.js';
import { DRAW_SCALE, tailPoint } from './render-aircraft.js';
import { AIRFRAMES } from './aircraft.js';
import { MEDALS, REFITS, createCareer, refitsFor } from './career.js';
import { FIGURES } from './figure-trace.js';
import { ALL_SHOWS, PROGRAMME_LENGTHS, VENUES } from './shows.js';
import { distanceToGate, stepRun } from './show-run.js';
import { ribbonStrands } from './smoke-trail.js';
import { skyFraction } from './render-world.js';
import { PANEL_H } from './render-hud.js';

// The most sky a world shot may show, as a share of the frame above the gauge strip: the
// picture is the island seen from above and behind, the sky a narrow band over it.
const SKY_MAX = 0.4;

/** Measure the sky in this view; past SKY_MAX the shot fails. Publishes the numbers. */
export function assertGround(state, W, H, where, limit = SKY_MAX) {
  const m = skyFraction(projector(state.cam), state.scene, W, H, H - PANEL_H);
  window.__prev ??= {};
  window.__prev.sky = { pct: Math.round(m.frac * 1000) / 10, horizonY: m.horizonY };
  if (m.frac > limit) addProblem({ text: `sky ${(m.frac * 100).toFixed(1)}%`, box: where, why: `more than ${limit * 100}% of the frame is sky`, over: 0 });
  return m;
}

const DT = 1 / 60;
// The pilot the shot director flies with: &l1=G flies figures with the autopilot's precise
// (L1) tracking at gain G, &slew=S limits throttle travel. Both default off.
let PILOT = {};

/**
 * A human hand on the stick: a fixed wobble on pitch and roll of size `slop` (0 = the
 * autopilot's own clean flying). The judges score what was flown, so a sloppier hand
 * earns real marks in the 8s instead of the autopilot's 10s.
 */
function humanHand(run, input, slop, smokeOn = null, mem = {}) {
  // A pilot may put smoke on between figures (the S key) for the crowd: it costs oil and
  // scores nothing.
  if (smokeOn?.(run)) input = { ...input, smoke: true };
  // &slew=S: a pilot who sets the power and leaves it, moving the throttle at most S per
  // second, which is what the throttle & turn discipline pays for.
  if (PILOT.slew) {
    const want = input.controls.throttle;
    mem.thr ??= want;
    mem.thr += clamp(want - mem.thr, -PILOT.slew * DT, PILOT.slew * DT);
    input = { ...input, controls: { ...input.controls, throttle: mem.thr } };
  }
  if (!slop || run.phase !== 'figure' && run.phase !== 'transit') return input;
  const t = run.t, c = input.controls;
  const w = (a, b, ph) => Math.sin(t * a + ph) * 0.6 + Math.sin(t * b + ph * 1.7) * 0.4;
  return {
    ...input,
    controls: {
      ...c,
      pitch: c.pitch + slop * w(3.7, 6.3, 0.4),
      roll: c.roll + slop * 1.4 * w(2.9, 5.3, 2.1),
    },
  };
}

/** Fly the current show with the autopilot until `until(run)` or the show ends. */
/**
 * A pilot's own turnaround: from the end of figure `fig - 1`, a level turn of radius
 * `radius` metres to side `side` (+1 left, -1 right), instead of the autopilot's run-out and
 * teardrop, so the figure just flown comes round into view ahead.
 */
function wideTurn(fig, radius, side) {
  let c = null, y0 = 0, dir = 1;
  return (run, ahead) => {
    if (run.phase !== 'transit' || run.figIndex !== fig) return null;
    const f = run.flight;
    if (!c) {
      const u = normalize(v3(f.fwd.x, 0, f.fwd.z));
      const n = cross(v3(0, 1, 0), u);
      c = addScaled(f.pos, n, side * radius);
      y0 = f.pos.y;
      dir = -side;
    }
    const a = Math.atan2(f.pos.z - c.z, f.pos.x - c.x) + dir * (ahead / radius);
    return v3(c.x + Math.cos(a) * radius, y0, c.z + Math.sin(a) * radius);
  };
}

function advance(state, until, settleCamera = true, slop = 0, smokeOn = null, steer = null) {
  const run = state.run;
  const mem = { steer, precise: PILOT.l1 };
  let guard = 0;
  while (!run.done && !until(run) && guard++ < 200000) {
    stepRun(run, humanHand(run, autopilotInput(run, mem), slop, smokeOn, mem), DT);
    if (settleCamera) updateCamera(state.cam, run.flight, DT, run.t);
  }
  return run;
}

function flyWhole(k, showIndex, lengthIndex, seed) {
  k.startShow(showIndex, lengthIndex, seed);
  advance(k.state, () => false, false);
  return k.state.run;
}

export function prepareShot(name, seed, k) {
  const q = new URLSearchParams(location.search);
  const num = (key, def) => (q.has(key) ? Number(q.get(key)) : def);
  const { state, ctx, W, H } = k;
  PILOT = { l1: num('l1', 0), slew: num('slew', 0) };

  if (name === 'programme' || name === 'verdict') {
    // A career built from real autopilot runs of the first `flown` shows, then spent in the hangar.
    const career = createCareer();
    const flown = num('flown', 7);
    let last = null, before = null;
    for (let i = 0; i < flown; i++) {
      last = flyWhole(k, i, 1, seed);
      before = { figBest: { ...career.figBest }, best: career.best[last.show.id] ?? 0 };
      k.bankShow(career, last.show.id, last.summary);
    }
    const plane = q.get('plane') ?? 'kepodang';
    k.choosePlane(career, plane);
    for (const r of refitsFor(plane).slice(0, num('refits', 2))) k.buyRefit(career, r.id);
    state.career = career;
    if (name === 'programme') {
      state.ui = { showIndex: num('sel', flown), lengthIndex: 1, focus: 'shows', refitIndex: 0, planeIndex: 0 };
      k.drawCareerBoard(ctx, W, H, career, state.ui, k.currentPlane());
      return;
    }
    const pickId = q.get('pick');
    let run = last;
    if (num('show', -1) >= 0) {
      before = { figBest: { ...career.figBest }, best: career.best[ALL_SHOWS[num('show', 1)].id] ?? 0 };
      run = flyWhole(k, num('show', 1), 1, seed);
      k.bankShow(career, run.show.id, run.summary);
    }
    // Show a figure with a shape to it: a curved figure beats a straight roll on the same score.
    const shaped = (r) => r.final + (r.ideal && spread(r.ideal) > 60 ? 3 : 0) - (r.missed ? 99 : 0);
    const best = run.results.reduce((b, r, i) => (shaped(r) > shaped(run.results[b]) ? i : b), 0);
    state.run = run;
    assertNoTen([...run.results.flatMap((r) => [r.final, ...(r.marks ?? [])]), ...Object.values(before?.figBest ?? {})], 'debrief');
    k.drawDebrief(ctx, W, H, run, { pick: pickId !== null ? Number(pickId) : best, before }, [], career, state.scene);
    return;
  }

  function orbitIfAsked(run) {
    if (q.get('cam') !== 'orbit') return;
    state.cam.mode = 'orbit';
    state.cam.orbit = { yaw: num('yaw', 0.6), pitch: num('pitch', 0.2), dist: num('dist', 40) };
    state.cam.initialised = false;
    updateCamera(state.cam, run.flight, DT, run.t);
    // ox/oy (metres, across and up the view) slide the aim so the aircraft sits off centre;
    // lk turns the view part way toward the figure just flown, so its smoke is in frame.
    const prev = run.results[run.results.length - 1];
    const curve = (prev?.ideal ?? []).map(fromShow);
    const c = curve.length ? scale(curve.reduce((a, p) => add(a, p), v3()), 1 / curve.length) : run.flight.pos;
    if (q.has('ox') || q.has('oy') || q.has('lk')) aim(state.cam, run.flight.pos, lerpVec(run.flight.pos, c, num('lk', 0)));
    if (q.has('fov')) state.cam.fov = num('fov', 62);
    pinIfAsked(run);
  }

  // sx/sy: turn the view so the aircraft lands on that screen pixel (1280 x 800 frame).
  function pinIfAsked(run) {
    if (q.has('sx')) {
      const cam = state.cam;
      const F = 400 / Math.tan(((cam.fov ?? 62) * Math.PI) / 360);
      const d = normalize(sub(run.flight.pos, cam.pos));
      const xc = (num('sx', 640) - 640) / F, yc = (400 - num('sy', 400)) / F;
      const yaw = Math.atan2(d.x, d.z) - Math.atan(xc);
      const pitch = Math.asin(d.y) - Math.atan(yc / Math.hypot(1, xc));
      cam.fwd = v3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      cam.right = normalize(cross(v3(0, 1, 0), cam.fwd));
      cam.up = cross(cam.fwd, cam.right);
    }
  }

  function aim(cam, target, at) {
    const base = normalize(sub(target, cam.pos));
    const bRight = normalize(cross(v3(0, 1, 0), base));
    const bUp = cross(base, bRight);
    const look = add(add(at, scale(bRight, num('ox', 0))), scale(bUp, num('oy', 0)));
    cam.fwd = normalize(sub(look, cam.pos));
    cam.right = normalize(cross(v3(0, 1, 0), cam.fwd));
    cam.up = cross(cam.fwd, cam.right);
  }

  // A framing camera for the cover: set off the figure's plane (yaw from its normal toward
  // the direction of flight, pitch up, dist), looking part way (lk) from the aircraft to the
  // curve already flown, so the smoke behind the aircraft shows the figure.
  // cam=trail: stand on the smoke already laid, `back` metres of trail behind the tail, moved
  // `side` metres off the figure plane (positive toward the crowd) and `up` metres up, and look
  // along the ribbon at the aircraft, so the curve it painted sweeps in from the frame edge.
  function trailIfAsked(run) {
    if (q.get('cam') !== 'trail') return;
    const f = run.flight;
    const strand = run.smoke.puffs ?? [];
    let at = f.pos, walked = 0;
    for (let i = strand.length - 1; i > 0 && walked < num('back', 60); i--) {
      const a = strand[i], b = strand[i - 1];
      walked += Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      at = v3(b.x, b.y, b.z);
    }
    const p0 = run.figure.points[0];
    const across = normalize(sub(fromShow({ ...p0, w: p0.w - 1 }), fromShow(p0)));
    const cam = state.cam;
    cam.mode = 'orbit';
    cam.fov = num('fov', 40);
    cam.pos = add(addScaled(at, across, num('side', 20)), v3(0, num('up', 0), 0));
    cam.fwd = normalize(sub(f.pos, cam.pos));
    cam.right = normalize(cross(v3(0, 1, 0), cam.fwd));
    cam.up = cross(cam.fwd, cam.right);
    pinIfAsked(run);
  }

  // cam=world: the camera `dist` metres from the aircraft toward compass bearing `az` (0 north,
  // 90 east) and `el` degrees up, the aircraft pinned at sx/sy.
  function worldIfAsked(run) {
    if (q.get('cam') !== 'world') return;
    const a = num('az', 240) * DEG, e = num('el', 0) * DEG;
    const cam = state.cam;
    cam.mode = 'orbit';
    cam.fov = num('fov', 60);
    cam.pos = addScaled(run.flight.pos, v3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)), num('dist', 60));
    cam.fwd = normalize(sub(run.flight.pos, cam.pos));
    cam.right = normalize(cross(v3(0, 1, 0), cam.fwd));
    cam.up = cross(cam.fwd, cam.right);
    pinIfAsked(run);
  }

  function frameIfAsked(run) {
    if (q.get('cam') !== 'frame') return;
    const prev = run.results[run.results.length - 1];
    const shown = run.phase === 'figure' ? run.figure.points.slice(0, run.progress + 1) : prev?.ideal ?? [];
    const f = run.flight;
    const curve = shown.map(fromShow);
    const c = curve.length ? scale(curve.reduce((s, p) => add(s, p), v3()), 1 / curve.length) : f.pos;
    // Yaw is measured off the figure plane's normal (side picks which face), so a vertical
    // figure keeps a steady frame while the aircraft points straight up or down.
    const fig = run.phase === 'figure' ? run.figure : prev;
    const p0 = fig?.ideal?.[0] ?? fig?.points?.[0];
    if (!p0) return;
    const along = normalize(sub(fromShow({ ...p0, u: p0.u + 1 }), fromShow(p0)));
    const across = scale(normalize(sub(fromShow({ ...p0, w: p0.w + 1 }), fromShow(p0))), num('side', 1));
    const yaw = num('yaw', 0.6), pitch = num('pitch', 0.1);
    const dir = normalize(add(add(scale(across, Math.cos(yaw)), scale(along, Math.sin(yaw))), v3(0, Math.tan(pitch), 0)));
    const cam = state.cam;
    cam.mode = 'orbit';
    cam.pos = addScaled(f.pos, dir, num('dist', 30));
    // lk looks part way to the curve flown; ox/oy slide the aim off the aircraft.
    aim(cam, f.pos, lerpVec(f.pos, c, num('lk', 0)));
    cam.fov = num('fov', 62);
  }

  // cam=cockpit: the pilot's own view, the head tipped down `tilt` degrees to take in the
  // runway over the coaming; &hudmin=1 keeps the HUD to the flight instruments.
  function cockpitIfAsked(run) {
    if (q.get('cam') !== 'cockpit') return;
    const c = state.cam;
    c.mode = 'cockpit';
    c.initialised = false;
    updateCamera(c, run.flight, DT, run.t);
    const t = num('tilt', 0) * DEG;
    const fwd = normalize(sub(scale(c.fwd, Math.cos(t)), scale(c.up, Math.sin(t))));
    const up = normalize(add(scale(c.up, Math.cos(t)), scale(c.fwd, Math.sin(t))));
    c.fwd = fwd; c.up = up; c.right = normalize(cross(up, fwd));
    if (q.has('fov')) c.fov = num('fov', 74);
    run.hudMin = q.has('hudmin');
    // The decision is the subject: no fading banner from the figure before over the glass.
    if (run.hudMin) run.callouts = [];
  }

  if (name === 'decision') {
    const showIndex = num('show', 1);
    k.startShow(showIndex, 1, seed);
    const run = advance(state, (r) => r.decision && r.t > r.decision.deadline - num('dl', 7.5));
    // The decision box is the subject: hide the trace card that would cover the aircraft.
    if (q.has('hidecard')) run.lastResultAt = -99;
    orbitIfAsked(run);
    cockpitIfAsked(run);
    k.renderFlying(run, state.scene, state.cam);
    assertGateSpeed(run);
    assertNoTen(run.results.flatMap((r) => [r.final, ...r.marks]), 'decision');
    return;
  }

  // Cover: mid-figure, smoke on, the ring and trace in view.
  const showIndex = num('show', 2);
  const fig = num('fig', 1);
  const at = num('at', 0.4);
  k.startShow(showIndex, Math.min(2, num('len', 1)), seed);
  const gd = num('gd', 0);
  if (q.has('back')) { state.cam.chaseBack = num('back', 18); state.cam.chaseUp = num('up', 5); }
  // `after=S`: S seconds into the turnaround before figure `fig` (the figure before it just
  // finished); `relight=R` puts smoke back on for the last R seconds of it.
  let since = null;
  const relight = (r) => q.has('relight') && r.phase === 'transit' && r.figIndex === fig && since !== null && r.t - since >= num('after', 0) - num('relight', 0);
  const run = q.has('after')
    ? advance(state, (r) => {
      if (r.phase !== 'transit' || r.figIndex !== fig) return false;
      since ??= r.t;
      return r.t - since >= num('after', 0);
    }, true, num('slop', 0), relight, q.has('turn') ? wideTurn(fig, num('turn', 380), num('tside', 1)) : null)
    : gd > 0
      ? advance(state, (r) => r.phase === 'transit' && r.figIndex === fig && distanceToGate(r) < gd)
      : advance(state, (r) => r.phase === 'figure' && r.figIndex === fig && r.progress >= at * r.figure.points.length, true, num('slop', 0));
  orbitIfAsked(run);
  frameIfAsked(run);
  trailIfAsked(run);
  worldIfAsked(run);
  // The cover's banner: the figure on screen as the judges mark it right now, so its grade is
  // the judges' average beside it (between figures, the last figure's real result).
  const prev = run.results[run.results.length - 1];
  const live = run.phase === 'figure' && run.live;
  const shown = live ? { ...live, name: run.figure.name } : prev;
  if (shown) {
    run.callouts = [{ text: `${shown.onTheLine ? 'ON THE LINE' : shown.verdict} +${shown.points}`, sub: `${shown.name.toUpperCase()} · ${shown.verdict} ${shown.final.toFixed(1)}`, tone: 'gold', t: run.t - 1, life: 10 }];
    window.__prev = { marks: shown.marks, final: shown.final };
    run.lastResultAt = -99;
  }
  // The cover's counter strip, counted from the game's own data. "Every show proven
  // flyable": tools/autopilot-check.mjs flies all 24 shows at all 3 lengths and
  // tools/keyboard-check.mjs flies all 24 with keys only, before every commit.
  run.strip = `${ALL_SHOWS.length} SHOWS · ${VENUES.length} VENUES · ${Object.keys(FIGURES).length} FIGURES · ${AIRFRAMES.length} AIRCRAFT · ${REFITS.length} REFITS · ${ALL_SHOWS.length * MEDALS.length} MEDALS · EVERY SHOW PROVEN FLYABLE`;
  run.ruleBand = true;
  run.rivalNoMark = true;
  // nosmoke=1 renders the same frame without the ribbon, for the smoke-pixel check.
  run.noSmoke = q.has('nosmoke');
  // &hero=K: the aircraft drawn K times its usual size, so it reads with the whole figure in frame.
  if (q.has('hero')) run.hero = num('hero', 1);
  k.renderFlying(run, state.scene, state.cam);
  assertGround(state, W, H, 'cover');
  assertGateSpeed(run);
  assertNoTen([...(live ? [live.final, ...live.marks] : []), ...(shown ? [shown.final] : [])], 'cover');
  // The tail's screen position, for the smoke-pixel check (tools/smoke-check.py).
  {
    window.__prev ??= {};
    const t = projector(state.cam).project(tailPoint(run.flight, run.plane, DRAW_SCALE * (run.hero ?? 1)).pos);
    if (t) window.__prev.tail = [Math.round(t.x), Math.round(t.y)];
    if (run.phase === 'figure' && run.live) Object.assign(window.__prev, { marks: run.live.marks, final: run.live.final });
  }
  // &framed=M: the whole painted figure (every point of this figure's smoke still visible)
  // must sit inside the frame with M px to spare, or the shot fails.
  if (q.has('framed') && !run.noSmoke) {
    const P = projector(state.cam), m = num('framed', 0);
    const since = run.phase === 'figure' ? run.t - run.figureStart + 0.5 : Infinity;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = 0;
    for (const strand of ribbonStrands(run.smoke, run.t, run.windVec)) {
      for (const p of strand) {
        if (p.alpha < 0.03 || p.age > since) continue;
        const s = P.project(p.pos);
        if (!s) { behind++; continue; }
        x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y);
      }
    }
    const box = [x0, y0, x1, y1].map(Math.round);
    window.__prev.trail = box;
    if (behind || x0 < m || y0 < m || x1 > W - m || y1 > H - m) addProblem({ text: `trail ${box.join(',')}`, box: `frame less ${m} px`, why: behind ? 'trail behind the camera' : 'painted trail runs out of the frame', over: 0 });
  }
  void PROGRAMME_LENGTHS;
}

/**
 * A shot that shows a gate's speed window must show an aircraft that agrees with it: the
 * airspeed inside the window, and no full throttle while still below it.
 */
/** No screenshot shows a perfect 10: a 10 reads as a judge that cannot tell good from great. */
function assertNoTen(values, where) {
  const ten = values.filter((v) => typeof v === 'number' && v >= 9.95);
  if (ten.length) addProblem({ text: `${ten.length} mark(s) of 10`, box: where, why: 'a perfect 10 on a screenshot', over: 0 });
}

function assertGateSpeed(run) {
  if (!run.figure || run.phase !== 'transit') return;
  const [lo, hi] = run.figure.gate.speedWin;
  const v = run.flight.airspeed, thr = run.flight.throttle;
  const kt = (x) => Math.round(x * MS_TO_KT);
  if (v < lo || v > hi) addProblem({ text: `${kt(v)} KT`, box: `gate ${kt(lo)}-${kt(hi)} KT`, why: 'airspeed outside the gate window shown', over: 0 });
  if (thr > 0.97 && v < lo + 5 / MS_TO_KT) addProblem({ text: `THR ${Math.round(thr * 100)}%`, box: `gate ${kt(lo)}-${kt(hi)} KT`, why: 'full throttle while slow for the gate', over: 0 });
}

/** Vertical extent of a trace in its own plane, in metres. */
function spread(points) {
  let lo = Infinity, hi = -Infinity;
  for (const p of points) { lo = Math.min(lo, p.v); hi = Math.max(hi, p.v); }
  return hi - lo;
}
