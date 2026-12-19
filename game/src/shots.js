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
import { add, addScaled, cross, lerpVec, normalize, scale, sub, v3 } from './vector-math.js';
import { updateCamera } from './camera.js';
import { AIRFRAMES } from './aircraft.js';
import { MEDALS, REFITS, createCareer, refitsFor } from './career.js';
import { FIGURES } from './figure-trace.js';
import { ALL_SHOWS, PROGRAMME_LENGTHS, VENUES } from './shows.js';
import { distanceToGate, stepRun } from './show-run.js';

const DT = 1 / 60;

/**
 * A human hand on the stick: a fixed wobble on pitch and roll of size `slop` (0 = the
 * autopilot's own clean flying). The judges score what was flown, so a sloppier hand
 * earns real marks in the 8s instead of the autopilot's 10s.
 */
function humanHand(run, input, slop) {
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
function advance(state, until, settleCamera = true, slop = 0) {
  const run = state.run;
  const mem = {};
  let guard = 0;
  while (!run.done && !until(run) && guard++ < 200000) {
    stepRun(run, humanHand(run, autopilotInput(run, mem), slop), DT);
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
    k.drawDebrief(ctx, W, H, run, { pick: pickId !== null ? Number(pickId) : best, before }, [], career);
    return;
  }

  function orbitIfAsked(run) {
    if (q.get('cam') !== 'orbit') return;
    state.cam.mode = 'orbit';
    state.cam.orbit = { yaw: num('yaw', 0.6), pitch: num('pitch', 0.2), dist: num('dist', 40) };
    state.cam.initialised = false;
    updateCamera(state.cam, run.flight, DT, run.t);
    // ox/oy (metres, across and up the view) slide the aim so the aircraft sits off centre.
    if (q.has('ox') || q.has('oy')) aim(state.cam, run.flight.pos, run.flight.pos);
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

  if (name === 'decision') {
    const showIndex = num('show', 1);
    k.startShow(showIndex, 1, seed);
    const run = advance(state, (r) => r.decision && r.t > r.decision.deadline - num('dl', 7.5));
    // The decision box is the subject: hide the trace card that would cover the aircraft.
    if (q.has('hidecard')) run.lastResultAt = -99;
    orbitIfAsked(run);
    k.renderFlying(run, state.scene, state.cam);
    return;
  }

  // Cover: mid-figure, smoke on, the ring and trace in view.
  const showIndex = num('show', 2);
  const fig = num('fig', 1);
  const at = num('at', 0.4);
  k.startShow(showIndex, Math.min(2, num('len', 1)), seed);
  const gd = num('gd', 0);
  if (q.has('back')) { state.cam.chaseBack = num('back', 18); state.cam.chaseUp = num('up', 5); }
  const run = gd > 0
    ? advance(state, (r) => r.phase === 'transit' && r.figIndex === fig && distanceToGate(r) < gd)
    : advance(state, (r) => r.phase === 'figure' && r.figIndex === fig && r.progress >= at * r.figure.points.length, true, num('slop', 0));
  orbitIfAsked(run);
  frameIfAsked(run);
  // Keep the previous figure's real result banner on screen for the cover.
  const prev = run.results[run.results.length - 1];
  if (prev) {
    run.callouts = [{ text: `${prev.onTheLine ? 'ON THE LINE' : prev.verdict} +${prev.points}`, sub: `${prev.name.toUpperCase()} · ${prev.verdict} ${prev.final.toFixed(1)}`, tone: 'gold', t: run.t - 1, life: 10 }];
    window.__prev = { marks: prev.marks, final: prev.final };
    run.lastResultAt = -99;
  }
  // The cover's counter strip, counted from the game's own data: a smoke trace is one
  // scored figure in one show's standard programme.
  const traces = ALL_SHOWS.reduce((a, s) => a + s.figures.length, 0);
  run.strip = `${ALL_SHOWS.length} SHOWS · ${VENUES.length} VENUES · ${Object.keys(FIGURES).length} FIGURES · ${traces} SMOKE TRACES · ${AIRFRAMES.length} AIRCRAFT · ${REFITS.length} REFITS · ${ALL_SHOWS.length * MEDALS.length} MEDALS`;
  k.renderFlying(run, state.scene, state.cam);
  void PROGRAMME_LENGTHS;
}

/** Vertical extent of a trace in its own plane, in metres. */
function spread(points) {
  let lo = Infinity, hi = -Infinity;
  for (const p of points) { lo = Math.min(lo, p.v); hi = Math.max(hi, p.v); }
  return hi - lo;
}
