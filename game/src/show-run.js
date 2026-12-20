// One show from run-in to the rollout, as a pure simulation (no DOM): guidance paths,
// entry gates, figure recording and scoring, decision moments, radio calls, landing.
// The browser, the autopilot check and the shot director all drive this same code.

import { airframeById, tunedAirframe } from './aircraft.js';
import { createConsumables, burnConsumables, fuelFraction, oilFraction } from './fuel-smoke.js';
import { createDamage, stepDamage, worstPart } from './damage.js';
import { BOX, fromShow, judgeGatePass, toShow } from './display-box.js';
import { placeFigure, traceLength, FIGURES } from './figure-trace.js';
import { provisionalScore, scoreFigure } from './figure-score.js';
import { createFlight, stepFlight } from './flight-model.js';
import { approachPath, deadStickPath, gradeLanding } from './landing.js';
import { hashSeed } from './random.js';
import { rivalRun } from './rival.js';
import { runInPath, turnaroundPath } from './repositioning.js';
import { programmeFigures } from './shows.js';
import { SMOKE_NOZZLE, createFigureRecord, createSmoke, ageSmoke, laySmoke, recordSample } from './smoke-trail.js';
import { createDiscipline, disciplineGrade, stepDiscipline } from './discipline.js';
import { groundFor } from './terrain.js';
import { createWind, startGust, windAt, crossComponentKt } from './wind.js';
import { MS_TO_KT, addScaled, distance, normalize, sub } from './vector-math.js';

export const AIR_BOSS = 'WULAN · AIR BOSS';
const DECISION_TIME = 9;

export function createShowRun({ show, lengthId = 'standard', planeId = 'layang', refits = [], seed = 1 }) {
  const plane = tunedAirframe(airframeById(planeId), refits);
  const ids = programmeFigures(show, lengthId);
  const first = placeFigure(ids[0], 1);
  const startPos = { x: first.gate.u - 1250, y: first.gate.v, z: fromShow(first.gate).z };
  const run = {
    show, lengthId, plane, seed,
    t: 0,
    flight: createFlight(plane, startPos, 90, 74),
    wind: createWind(show.wind, hashSeed(seed, show.id, 'wind')),
    windVec: { x: 0, y: 0, z: 0 },
    smoke: createSmoke(),
    use: createConsumables(plane, show.fuel, show.oil),
    damage: createDamage(),
    ground: groundFor(show.venue?.terrain ?? undefined),
    engineCut: false,
    ribbonsCut: [],
    figureIds: ids,
    rival: rivalRun(show, ids),
    figIndex: 0,
    figure: first,
    phase: 'transit',
    guide: runInPath(startPos, first.gate),
    guideIndex: 0,
    record: null,
    figureStart: 0,
    transitStart: 0,
    lostTime: 0,
    progress: 0,
    gatePass: null,
    results: [],
    callouts: [],
    radio: { who: AIR_BOSS, line: `${show.name.toUpperCase()}: ${ids.length} figures, box is hot. Smoke on at the gate.`, t: 0 },
    decision: null,
    decisionsMade: [],
    sequenceBonus: true,
    dryFigure: -1,
    smokeOn: false,
    stallWarn: false,
    landing: null,
    landingGrade: null,
    done: false,
    crashed: false,
    summary: null,
    stepCount: 0,
    lastEvents: [],
  };
  maybeRaiseDecision(run);
  return run;
}

const callout = (run, text, sub, tone = 'gold', life = 3.2) => run.callouts.push({ text, sub, tone, t: run.t, life });
const radio = (run, line) => { run.radio = { who: AIR_BOSS, line, t: run.t }; };

/** Smoke oil the remaining figures (from index i) need at a typical 62 m/s. */
function oilNeeded(run, from) {
  let secs = 0;
  for (let i = from; i < run.figureIds.length; i++) secs += traceLength(placeFigure(run.figureIds[i], 1).points) / 62;
  return secs * run.use.smokeFlow;
}

function maybeRaiseDecision(run) {
  const d = (run.show.decisions ?? []).find((x) => x.at === run.figIndex);
  if (!d) return;
  const fig = run.figure;
  if (d.kind === 'gust') {
    const kt = d.kt;
    run.decision = {
      kind: 'gust', kt, fromDeg: d.fromDeg, deadline: run.t + DECISION_TIME, def: kt >= 19 ? 'J' : 'K',
      title: `WIND ${kt} KT CROSS`,
      body: `Gust front crossing the box before ${fig.name.toUpperCase()}.`,
      options: [{ key: 'K', label: 'PUSH', note: 'fly it in the gust, keep the sequence bonus' }, { key: 'J', label: 'RESET', note: 'wait it out, lose the sequence bonus' }],
    };
    radio(run, `Gust ${kt} knots from ${String(d.fromDeg).padStart(3, '0')}. Your call: push or reset.`);
  } else if (d.kind === 'oil') {
    const need = oilNeeded(run, run.figIndex);
    if (run.use.oil >= need) return;
    const left = run.figureIds.length - run.figIndex;
    const laterK = Math.max(0, ...run.figureIds.slice(run.figIndex + 1).map((id) => FIGURES[id].k));
    run.decision = {
      kind: 'oil', deadline: run.t + DECISION_TIME, def: fig.k >= laterK ? 'K' : 'J',
      title: `SMOKE OIL ${Math.round(oilFraction(run.use) * 100)}% · ${left} FIGURES LEFT`,
      body: `Not enough oil to paint them all.`,
      options: [{ key: 'K', label: 'PAINT', note: `smoke the ${fig.name.toLowerCase()}` }, { key: 'J', label: 'SAVE', note: 'fly it dry, keep oil for the finale' }],
    };
    radio(run, `Smoke is getting thin. Paint this one or save it for the finale?`);
  } else if (d.kind === 'fatigue') {
    const w = worstPart(run.damage);
    if (w.health > 0.9) return;
    const swap = FIGURES[d.swapTo];
    run.decision = {
      kind: 'fatigue', swapTo: d.swapTo, deadline: run.t + DECISION_TIME, def: w.health < 0.6 ? 'J' : 'K',
      title: `${w.part.label} ${Math.round(w.health * 100)}%`,
      body: `Fatigue from the pulls so far.`,
      options: [{ key: 'K', label: `FLY ${fig.name.toUpperCase()}`, note: `K ${fig.k}, hard pull` }, { key: 'J', label: `SUBSTITUTE ${swap.name.toUpperCase()}`, note: `K ${swap.k}, easier on the airframe` }],
    };
    radio(run, `Engineering says the ${w.part.label.toLowerCase()} is tired. Fly the ${fig.name.toLowerCase()} or swap it?`);
  }
}

function resolveDecision(run, key) {
  const d = run.decision;
  run.decision = null;
  run.decisionsMade.push({ kind: d.kind, key, figIndex: run.figIndex });
  if (d.kind === 'gust') {
    if (key === 'K') {
      run.pendingGust = { kt: d.kt, fromDeg: d.fromDeg };
      radio(run, 'Pushing. Crab into it and keep it on the line.');
    } else {
      run.sequenceBonus = false;
      radio(run, 'Reset approved. Sequence bonus is gone, the air is yours.');
      callout(run, 'RESET', 'SEQUENCE BONUS LOST', 'red');
    }
  } else if (d.kind === 'oil') {
    if (key === 'J') {
      run.dryFigure = run.figIndex;
      radio(run, 'Flying it dry. The judges will see nothing on this one.');
    } else radio(run, 'Painting it. Make it count.');
  } else if (d.kind === 'fatigue') {
    if (key === 'J') {
      run.figureIds[run.figIndex] = d.swapTo;
      const dir = run.figure.dir;
      run.figure = placeFigure(d.swapTo, dir);
      rebuildTransit(run);
      radio(run, `Substitution noted: ${run.figure.name.toLowerCase()}.`);
    } else radio(run, 'Flying it as briefed. Easy on the pull.');
  }
}

function rebuildTransit(run) {
  const f = run.flight;
  const exitDir = Math.sign(f.vel.x) || 1;
  run.guide = exitDir === -run.figure.dir
    ? turnaroundPath(f.pos, exitDir, run.figure.gate)
    : runInPath(f.pos, run.figure.gate);
  run.guideIndex = 0;
}

/** Move the guide progress forward to the nearest point ahead. */
function advanceGuide(run, points, getPos, idx, window = 60) {
  const p = run.flight.pos;
  let best = idx, bestD = Infinity;
  const end = Math.min(points.length - 1, idx + window);
  for (let i = Math.max(0, idx - 3); i <= end; i++) {
    const q = getPos(points[i]);
    const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2 + (q.z - p.z) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

const showPointPos = (q) => fromShow(q);
const worldPointPos = (q) => q;

function startFigure(run) {
  const f = run.flight;
  const s = toShow(f.pos);
  run.gatePass = judgeGatePass(run.figure.gate, s, f.airspeed);
  run.phase = 'figure';
  run.record = createFigureRecord();
  run.live = null;
  run.disc = createDiscipline();
  run.figureStart = run.t;
  run.progress = 0;
  run.lostTime = 0;
  run.ribbonCut = false;
  run.prevRibbonU = null;
  if (run.pendingGust) {
    startGust(run.wind, run.t + 2, run.pendingGust.kt, run.pendingGust.fromDeg, 16);
    run.pendingGust = null;
  }
  const g = run.gatePass;
  callout(run, g.throughRing && g.speedOk && g.altOk ? 'GATE CLEAN' : 'GATE', `${run.figure.name.toUpperCase()} · ${Math.round(f.airspeed * MS_TO_KT)} KT`, g.throughRing && g.speedOk ? 'gold' : 'amber', 2);
}

function finishFigure(run, missed = false) {
  const fig = run.figure;
  let res;
  if (missed) {
    res = scoreFigure(fig, createFigureRecord(), null, hashSeed(run.seed, run.figIndex, 'judges'));
    res.missed = true;
    res.final = 0; res.points = 0; res.verdict = 'MISSED';
    res.losses = [{ what: 'GATE', pts: 10, detail: 'entry gate never flown' }];
    res.onTheLine = false; res.cleanTrace = false;
  } else {
    res = scoreFigure(fig, run.record, run.gatePass, hashSeed(run.seed, run.figIndex, 'judges'));
    if (run.record.crowdBreach) {
      res.safety = true; res.voided = true; res.final = 0; res.points = 0; res.verdict = 'VOID';
      res.marks = res.marks.map(() => 0);
      res.losses.unshift({ what: 'SAFETY CALL', pts: 10, detail: 'crossed the crowd line' });
    }
  }
  res.dry = run.dryFigure === run.figIndex;
  // Throttle & turn discipline: its grade multiplies the figure's pay.
  if (!missed && run.disc) {
    const pct = run.disc.pct, g = disciplineGrade(pct);
    res.discipline = { pct, grade: g.grade, mult: g.mult };
    res.points = Math.round(res.points * g.mult);
  }
  if (fig.ribbon && !missed && !res.voided) {
    if (run.ribbonCut) { run.ribbonsCut.push(run.figIndex); res.ribbon = 'CUT'; }
    else {
      res.ribbon = 'MISSED';
      res.final = Math.round(res.final * 0.45 * 10) / 10;
      res.points = Math.round(res.points * 0.45);
      res.marks = res.marks.map((m) => Math.round(m * 0.45 * 2) / 2);
      res.losses.unshift({ what: 'RIBBON', pts: 5, detail: 'ribbon not cut between the masts' });
      res.verdict = 'RIBBON MISSED';
    }
  }
  run.results.push(res);
  run.lastResultAt = run.t;
  if (res.voided) callout(run, 'SAFETY CALL', 'FIGURE VOID', 'red', 4);
  else if (res.ribbon === 'CUT') callout(run, `RIBBON CUT +${res.points}`, `${res.verdict} ${res.final.toFixed(1)}`, 'gold', 4.5);
  else if (res.ribbon === 'MISSED') callout(run, 'RIBBON MISSED', `+${res.points} · ${res.final.toFixed(1)}`, 'red', 4);
  else if (res.onTheLine && res.final >= 6) callout(run, `ON THE LINE +${res.points}`, `${fig.name.toUpperCase()} · ${res.verdict} ${res.final.toFixed(1)}`, 'gold', 4.5);
  else callout(run, `${res.verdict} +${res.points}`, `${fig.name.toUpperCase()} · ${res.final.toFixed(1)}`, res.final >= 5 ? 'gold' : 'amber', 4);
  radio(run, res.voided ? 'Safety call. That one does not count.' : res.final >= 7.5 ? 'Lovely shape from the tower. Keep going.' : 'Judges have it. Next figure.');

  run.record = null;
  run.live = null;
  run.figIndex += 1;
  const exitDir = Math.sign(run.flight.vel.x) || fig.exitDir;
  if (run.figIndex < run.figureIds.length) {
    run.figure = placeFigure(run.figureIds[run.figIndex], -exitDir);
    run.guide = turnaroundPath(run.flight.pos, exitDir, run.figure.gate);
    run.guideIndex = 0;
    run.phase = 'transit';
    run.transitStart = run.t;
    maybeRaiseDecision(run);
  } else {
    run.figure = null;
    run.phase = 'approach';
    const deadStick = run.show.special === 'deadStick';
    run.landing = (deadStick ? deadStickPath : approachPath)(run.flight.pos, -exitDir);
    run.guide = run.landing.points;
    run.guideIndex = 0;
    const rw = run.landing.dir > 0 ? '09' : '27';
    if (deadStick) {
      radio(run, `Sequence complete. Climb to high key over runway ${rw}; we cut the engine there.`);
      callout(run, 'DEAD-STICK DEMO', `CLIMB TO HIGH KEY · RUNWAY ${rw}`, 'gold', 4);
    } else {
      radio(run, `Sequence complete. Land runway ${rw}, wind ${Math.round(crossComponentKt(run.windVec))} kt across.`);
      callout(run, 'SEQUENCE COMPLETE', `LAND RUNWAY ${rw}`, 'gold', 4);
    }
  }
}

function finishShow(run) {
  run.done = true;
  const figs = run.results;
  const sum = figs.reduce((n, r) => n + r.points, 0);
  const voids = figs.filter((r) => r.voided || r.missed).length;
  const bonus = run.sequenceBonus && voids === 0 ? Math.round(sum * 0.1) : 0;
  const landingGrade = run.crashed ? gradeLanding(null) : gradeLanding(run.flight.touchdown, run.flight.onGround ? run.flight.pos.x : null, run.landing?.dir ?? 1);
  run.landingGrade = landingGrade;
  const landingPts = Math.round(landingGrade.score * 15 * (run.landing?.deadStick && run.engineCut ? 3 : 1));
  const total = sum + bonus + landingPts;
  const avgFinal = figs.length ? figs.reduce((n, r) => n + r.final, 0) / figs.length : 0;
  run.summary = {
    total, figurePoints: sum, bonus, landingPts,
    credits: run.crashed ? 0 : total,
    avgFinal,
    onTheLineShare: figs.length ? figs.filter((r) => r.onTheLine).length / figs.length : 0,
    safetyCalls: figs.filter((r) => r.safety).length,
    crashed: run.crashed,
    landing: landingGrade,
    deadStick: Boolean(run.landing?.deadStick && run.engineCut),
    ribbons: run.ribbonsCut.length,
    figures: figs.map((r) => ({ id: r.id, final: r.final, missed: Boolean(r.missed) })),
    time: run.t,
  };
}

/**
 * One fixed step. `input` = {controls, smoke: boolean, choice: 'J'|'K'|null}.
 * Returns the events of this step (strings).
 */
export function stepRun(run, input, dt) {
  if (run.done) return [];
  run.t += dt;
  run.stepCount++;
  const f = run.flight;
  const events = [];
  run.windVec = windAt(run.wind, run.t, f.pos.y);
  run.trimOn = Boolean(input.controls?.trim);

  if (run.decision) {
    if (input.choice === 'J' || input.choice === 'K') resolveDecision(run, input.choice);
    else if (run.t >= run.decision.deadline) resolveDecision(run, run.decision.def);
  }

  const health = run.engineCut ? { ...run.damage.health, engine: 0 } : run.damage.health;
  const env = { wind: run.windVec, health, groundAt: run.ground };
  events.push(...stepFlight(f, input.controls, env, dt));
  const wantSmoke = input.smoke && !(run.dryFigure === run.figIndex && run.phase === 'figure') && !f.onGround;
  const burn = burnConsumables(run.use, f.throttle, wantSmoke, dt);
  run.smokeOn = burn.smokeOn;
  events.push(...burn.events);
  laySmoke(run.smoke, addScaled(f.pos, f.fwd, -SMOKE_NOZZLE * (run.plane.shape?.length ?? 1)), run.t, burn.smokeOn);
  if (run.stepCount % 30 === 0) ageSmoke(run.smoke, run.t);
  events.push(...stepDamage(run.damage, f.gLoad, f.airspeed, run.plane.vne, dt));

  // Guidance progress along whichever path is active.
  if (run.phase === 'figure') {
    const g = advanceGuide(run, run.figure.points, showPointPos, run.progress, 40);
    run.progress = g.index;
    run.lostTime = g.dist > 160 ? run.lostTime + dt : 0;
  } else if (run.guide) {
    run.guideIndex = advanceGuide(run, run.guide, worldPointPos, run.guideIndex, 22).index;
  }

  const s = toShow(f.pos);
  if (run.phase === 'transit' && run.figure) {
    const gate = run.figure.gate;
    const ahead = (s.u - gate.u) * gate.dir;
    const prevAhead = run.prevAhead ?? -1;
    if (prevAhead < 0 && ahead >= 0) {
      if (Math.abs(s.v - gate.v) < 260 && Math.abs(s.w - gate.w) < 260 && Math.sign(f.vel.x) === gate.dir) startFigure(run);
    }
    run.prevAhead = ahead;
    if (run.phase === 'transit' && run.t - run.transitStart > 150) {
      callout(run, 'GATE MISSED', run.figure.name.toUpperCase(), 'red');
      finishFigure(run, true);
    }
  } else if (run.phase === 'figure') {
    const rb = run.figure.ribbon;
    if (rb && !run.ribbonCut) {
      const du = (s.u - rb.u) * run.figure.dir;
      if (run.prevRibbonU !== null && run.prevRibbonU < 0 && du >= 0 && Math.abs(s.v - rb.v) <= rb.half && Math.abs(s.w) <= rb.wHalf) run.ribbonCut = true;
      run.prevRibbonU = du;
    }
    if (run.stepCount % 2 === 0) recordSample(run.record, f.pos, run.smokeOn, f.rollAccum, bankOf(f), run.progress);
    stepDiscipline(run.disc, f.throttle, f.rollAccum, dt);
    if (s.w < BOX.wMin) run.record.crowdBreach = true;
    const n = run.figure.points.length;
    // The judges mark as you fly: twice a second, the trace so far against the ideal so far.
    if (run.stepCount % 30 === 0 && run.progress >= 0.2 * n) {
      const r = provisionalScore(run.figure, run.record, run.gatePass, hashSeed(run.seed, run.figIndex, 'judges'), run.progress);
      run.live = { marks: r.marks, final: r.final, points: r.points, verdict: r.verdict, onTheLine: r.onTheLine };
    }
    const maxTime = traceLength(run.figure.points) / 35 + 14;
    if (run.progress >= n - 3 || run.t - run.figureStart > maxTime || run.lostTime > 3) {
      run.prevAhead = undefined;
      finishFigure(run);
    }
  } else if (run.phase === 'approach' && run.landing.deadStick && !run.engineCut && run.guideIndex >= run.landing.cutIndex) {
    run.engineCut = true;
    callout(run, 'ENGINE CUT', 'HIGH KEY · GLIDE IT IN', 'red', 4);
    radio(run, 'Mixture cut, prop is windmilling. Gliding 360, then the final. No go-arounds.');
  }
  if (run.phase === 'approach' && f.onGround) {
    run.phase = 'rollout';
    callout(run, 'TOUCHDOWN', `SINK ${Math.round(f.touchdown.sink * 196.85)} FPM`, 'gold', 3);
  } else if (run.phase === 'rollout' && Math.hypot(f.vel.x, f.vel.z) < 2) {
    finishShow(run);
  }

  for (const e of events) {
    if (e === 'stall') callout(run, 'STALL', 'UNLOAD THE WING', 'red', 1.6);
    else if (e === 'spin') { callout(run, 'SPIN', 'OPPOSITE RUDDER · STICK FORWARD', 'red', 3); radio(run, 'You are spinning. Opposite rudder, stick forward.'); }
    else if (e === 'spin-recovered') callout(run, 'RECOVERED', '', 'gold', 1.5);
    else if (e === 'bingo') { callout(run, 'BINGO FUEL', `${Math.round(fuelFraction(run.use) * 100)}% · LAND AFTER THIS FIGURE`, 'red', 3.5); radio(run, 'Bingo fuel. Finish this one and bring it home.'); }
    else if (e === 'oil-low') callout(run, 'SMOKE OIL LOW', '25% LEFT', 'amber', 2.5);
    else if (e === 'overspeed') { if (!run.overspeedShown || run.t - run.overspeedShown > 3) { run.overspeedShown = run.t; callout(run, 'OVERSPEED', 'POWER OFF · EASE THE PULL', 'red', 1.5); } }
    else if (e.endsWith('-cracked') || e.endsWith('-failing')) callout(run, e.replace('-', ' ').toUpperCase(), 'FATIGUE', 'red', 3);
    else if (e === 'crash') {
      run.crashed = true;
      callout(run, 'CRASH', 'SHOW ENDED', 'red', 9);
      radio(run, 'Crash on the field. Rescue rolling. The show is over.');
    }
  }
  if (run.crashed) finishShow(run);
  // fuel exhaustion: the engine stops; the landing becomes a dead-stick.
  if (run.use.fuel <= 0) run.damage.health.engine = 0.0001;
  run.callouts = run.callouts.filter((c) => run.t - c.t < c.life);
  run.lastEvents = events;
  return events;
}

function bankOf(f) {
  return Math.atan2(-f.right.y, f.up.y);
}

/** Distance from the aircraft to the next gate (metres), or null. */
export function distanceToGate(run) {
  if (!run.figure || run.phase !== 'transit') return null;
  return distance(run.flight.pos, fromShow(run.figure.gate));
}

/** The lead aircraft on a formation pass: on the ideal trace 34 m ahead, 16 m out. */
export function leadPosition(run) {
  if (!run.figure?.lead || (run.phase !== 'figure' && run.phase !== 'transit')) return null;
  const pts = run.figure.points;
  const i = run.phase === 'figure' ? Math.min(pts.length - 2, run.progress + 9) : 6;
  const a = fromShow(pts[i]), b = fromShow(pts[i + 1]);
  const pos = { x: a.x, y: a.y + 2, z: a.z + 16 };
  const fwd = normalize(sub(b, a));
  return { pos, fwd, up: { x: 0, y: 1, z: 0 }, right: normalize({ x: fwd.z, y: 0, z: -fwd.x }), vel: fwd, throttle: 0.7 };
}
