// The shot director: deterministic screenshot scenes from the game's own code.
// Every scene is reached by flying the show with the autopilot from a fixed seed, so
// what the picture shows (scores, smoke, medals, credits) happened in that run.
//   ?shot=cover | decision | verdict | programme  [&seed=N]
// Decision: &hidecard=1 hides the trace card; cam/yaw/pitch/dist work there too.
// Optional tuning for the cover: &show=2&fig=1&at=0.4&cam=chase|orbit&yaw=0.6&pitch=0.2&dist=40

import { autopilotInput } from './autopilot.js';
import { updateCamera } from './camera.js';
import { createCareer, refitsFor } from './career.js';
import { ALL_SHOWS, PROGRAMME_LENGTHS } from './shows.js';
import { distanceToGate, stepRun } from './show-run.js';

const DT = 1 / 60;

/** Fly the current show with the autopilot until `until(run)` or the show ends. */
function advance(state, until, settleCamera = true) {
  const run = state.run;
  const mem = {};
  let guard = 0;
  while (!run.done && !until(run) && guard++ < 200000) {
    stepRun(run, autopilotInput(run, mem), DT);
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
    : advance(state, (r) => r.phase === 'figure' && r.figIndex === fig && r.progress >= at * r.figure.points.length);
  orbitIfAsked(run);
  // Keep the previous figure's real result banner on screen for the cover.
  const prev = run.results[run.results.length - 1];
  if (prev) {
    run.callouts = [{ text: `${prev.onTheLine ? 'ON THE LINE' : prev.verdict} +${prev.points}`, sub: `${prev.name.toUpperCase()} · ${prev.verdict} ${prev.final.toFixed(1)}`, tone: 'gold', t: run.t - 1, life: 10 }];
    run.lastResultAt = -99;
  }
  k.renderFlying(run, state.scene, state.cam);
  void PROGRAMME_LENGTHS;
}

/** Vertical extent of a trace in its own plane, in metres. */
function spread(points) {
  let lo = Infinity, hi = -Infinity;
  for (const p of points) { lo = Math.min(lo, p.v); hi = Math.max(hi, p.v); }
  return hi - lo;
}
