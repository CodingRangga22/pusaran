// The autopilot that flies every show unseen: pure-pursuit guidance along the active
// path (figure trace, turnaround or landing pattern), bank-to-turn steering, alpha
// feed-forward on the elevator, coordinated rudder, roll and hold elements, energy throttle.
// It drives the same controls a pilot does, so the checks prove the game is flyable.

import { fromShow, toShow } from './display-box.js';
import { GRAVITY } from './flight-model.js';
import { add, addScaled, clamp, cross, dot, length, normalize, reject, rotateAbout, scale, signedAngle, sub, v3 } from './vector-math.js';

const AIR_DENSITY = 1.2;
const SIDE_FORCE = 0.55;

/** Active guidance: world-space points ahead of the aircraft and the speed wanted. */
function guidance(run) {
  if (run.phase === 'figure') {
    const pts = run.figure.points;
    return { pts, i: run.progress, pos: fromShow, vt: 72, figure: true };
  }
  return { pts: run.guide, i: run.guideIndex, pos: (q) => q, vt: null, figure: false };
}

/** Point `ahead` metres along the path from index i. */
function lookahead(g, ahead) {
  let i = g.i;
  let left = ahead;
  let p = g.pos(g.pts[i]);
  while (i < g.pts.length - 1 && left > 0) {
    const q = g.pos(g.pts[i + 1]);
    const d = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z);
    if (d >= left) {
      const t = left / d;
      return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, z: p.z + (q.z - p.z) * t, src: g.pts[i + 1] };
    }
    left -= d;
    p = q;
    i++;
  }
  // Past the end: keep going straight along the last segment.
  const a = g.pos(g.pts[Math.max(0, g.pts.length - 2)]);
  const b = g.pos(g.pts[g.pts.length - 1]);
  const dir = normalize(sub(b, a));
  return { ...addScaled(b, dir, left), src: g.pts[g.pts.length - 1] };
}

/** The element (roll or hold) active at the current figure progress, if any. */
function activeElement(run) {
  if (run.phase !== 'figure') return null;
  return run.figure.reqs.find((r) => run.progress >= r.from && run.progress <= r.to) ?? null;
}

/** Controls {pitch, roll, yaw, throttle, flaps, brake} plus smoke and decision choice. */
export function autopilotInput(run, memory = {}) {
  const f = run.flight;
  const p = run.plane;
  const g = guidance(run);
  const V = Math.max(f.airspeed, 5);
  const gs = length(f.vel);
  const vHat = normalize(f.vel);
  const ahead = clamp(gs * 0.62, 20, 60);
  // memory.steer, when given, picks the point to fly at instead (a pilot's own line in transit).
  const target = memory.steer?.(run, ahead) ?? lookahead(g, ahead);
  const d = normalize(sub(target, f.pos));
  const landing = run.phase === 'approach' || run.phase === 'rollout';
  if (landing) return { controls: patternControls(run, g), smoke: false, choice: null };

  // Desired acceleration: turn the velocity towards the target at the current speed.
  const k = 1.5;
  // memory.precise: the L1 law (a = 2 V^2 sin(eta) / L), which holds a circle of any radius
  // larger than half the lookahead, where plain pursuit cuts every loop short.
  let aDes = scale(sub(scale(d, gs), f.vel), k);
  if (memory.precise && g.figure) {
    const side = reject(d, vHat);
    const s = dot(d, vHat) > 0 ? length(side) : 1;
    const L = Math.max(length(sub(target, f.pos)), 1);
    aDes = add(scale(normalize(side), (memory.precise * gs * gs * s) / L), scale(vHat, k * gs * (dot(d, vHat) - 1)));
  }
  const aAero = add(aDes, v3(0, GRAVITY, 0));
  const aPerp = reject(aAero, vHat);
  const need = length(aPerp);

  // Roll: point the lift (canopy) where the turn needs it, or fly the active element.
  const el = activeElement(run);
  let upWant;
  const levelUp = normalize(reject(v3(0, 1, 0), f.fwd));
  if (el && el.kind === 'hold') {
    upWant = el.bank === 180 ? scale(levelUp, -1) : rotateAbout(levelUp, f.fwd, -Math.PI / 2);
  } else if (need > 2.5) {
    upWant = normalize(aPerp);
    if (need < 6) upWant = normalize(add(scale(upWant, need - 2.5), scale(f.up, 6 - need)));
  } else {
    upWant = f.up;
  }
  let roll;
  if (el && el.kind === 'roll') {
    memory.rollStart ??= f.rollAccum;
    const done = Math.abs(f.rollAccum - memory.rollStart) / (Math.PI * 2);
    roll = done < el.turns ? 0.85 : clamp(-2.4 * signedAngle(f.up, levelUp, f.fwd), -1, 1);
  } else {
    memory.rollStart = undefined;
    roll = clamp(-2.6 * signedAngle(f.up, upWant, f.fwd) - 0.12 * f.rates.x, -1, 1);
  }

  // Elevator: feed-forward the alpha and pitch rate the needed lift asks for.
  const qbar = 0.5 * AIR_DENSITY * V * V;
  const alphaLim = (p.stallAlpha + 0.05 * f.flaps) * 0.86;
  const aMax = (qbar * p.wingArea * p.clAlpha * alphaLim) / p.mass; // most the wing can give now
  const aUp = clamp(dot(aPerp, f.up), -aMax * 0.6, aMax);
  const alphaReq = clamp((aUp * p.mass) / (qbar * p.wingArea * p.clAlpha), -alphaLim, alphaLim);
  const wv = clamp(V / 62, 0, 1.3);
  const effPitch = clamp((V + f.throttle * 22) / 62, 0.1, 1.15) * run.damage.health.elevator;
  const qWant = aUp / V + 2.1 * alphaReq * wv + 3 * (alphaReq - f.alpha);
  const pitch = clamp(qWant / (p.pitchRate * effPitch), -1, 1);

  // Rudder: coordinate the turn, or hold the side force a knife-edge needs.
  const aSide = dot(aPerp, f.right);
  const betaReq = clamp((-aSide * p.mass) / (qbar * p.wingArea * SIDE_FORCE), -0.45, 0.45);
  const effYaw = clamp((V + f.throttle * 22) / 62, 0.1, 1.15) * run.damage.health.rudder;
  const rWant = aSide / V - 1.6 * betaReq * wv + 2.5 * (f.beta - betaReq);
  const yawLim = el && el.kind === 'hold' && el.bank === 90 ? 1 : 0.5;
  const yaw = clamp(rWant / (p.yawRate * effYaw), -yawLim, yawLim);

  // Throttle: hold the wanted speed, add power climbing, chop it diving or near Vne.
  let vt = target.src?.vt ?? g.vt ?? 72;
  if (g.figure) vt = 74;
  let throttle = clamp(0.5 + 0.09 * (vt - V) + 1.3 * d.y, 0, 1);
  if (V > p.vne * 0.9) throttle = 0;
  const flaps = 0, brake = false;

  // Smoke: on through every figure (unless flying it dry), off otherwise.
  const smoke = run.phase === 'figure' && run.dryFigure !== run.figIndex;

  // Decisions: the safer, honest choice by a fixed rule.
  let choice = null;
  if (run.decision && run.t > run.decision.deadline - DECIDE_AFTER) choice = run.decision.def;

  return { controls: { pitch, roll, yaw, throttle, flaps, brake }, smoke, choice };
}

const DECIDE_AFTER = 6;

/**
 * The landing pattern, flown gently: heading hold with bank limited to 30 degrees,
 * a vertical-speed hold onto the path's height, a 40 m/s final with flaps, a flare
 * in the last metres, then brakes on the rollout.
 */
function patternControls(run, g) {
  const f = run.flight;
  const p = run.plane;
  const V = Math.max(f.airspeed, 5);
  const target = lookahead(g, clamp(V * 2.2, 70, 140));
  const toGo = Math.abs(f.pos.x - run.landing.aim);
  const pastKeys = run.landing.finalIndex == null || run.guideIndex >= run.landing.finalIndex - 2;
  const onFinal = pastKeys && Math.abs(f.pos.z - 300) < 70 && toGo < 1600 && Math.sign(f.vel.x) === run.landing.dir;
  const flaps = onFinal ? 1 : 0;
  if (f.onGround) {
    const steer = clamp((300 - f.pos.z) * 0.05 * run.landing.dir, -0.5, 0.5);
    return { pitch: 0, roll: 0, yaw: steer, throttle: 0, flaps: 1, brake: true };
  }

  // Lateral: bank towards the target's bearing.
  const want = Math.atan2(target.x - f.pos.x, target.z - f.pos.z);
  const track = Math.atan2(f.vel.x, f.vel.z);
  let err = want - track;
  while (err > Math.PI) err -= 2 * Math.PI;
  while (err < -Math.PI) err += 2 * Math.PI;
  const bankLim = f.pos.y < 20 ? 0.12 : 0.6;
  const bankWant = clamp(err * 1.6, -bankLim, bankLim);
  const bank = Math.atan2(-f.right.y, f.up.y);
  const roll = clamp(2.2 * (bankWant - bank) - 0.25 * f.rates.x, -1, 1);

  // Vertical: hold the sink rate that meets the path's height at the lookahead point.
  const horiz = Math.max(Math.hypot(target.x - f.pos.x, target.z - f.pos.z), 20);
  let vyWant = clamp(((target.y - f.pos.y) / horiz) * V, run.engineCut ? -7.5 : -5, 4);
  const height = f.pos.y - 1.2;
  if (onFinal && height < 7) vyWant = Math.max(vyWant, -0.5 - height * 0.18); // flare
  const aVert = clamp(1.2 * (vyWant - f.vel.y), -3, 3);
  const aUp = (GRAVITY + aVert) / Math.max(Math.cos(bank), 0.5);
  const qbar = 0.5 * AIR_DENSITY * V * V;
  const alphaLim = (p.stallAlpha + 0.05 * flaps) * 0.8;
  const clNeed = (aUp * p.mass) / (qbar * p.wingArea) - 0.35 * flaps;
  const alphaReq = clamp(clNeed / p.clAlpha, -alphaLim, alphaLim);
  const wv = clamp(V / 62, 0, 1.3);
  const effPitch = clamp((V + f.throttle * 22) / 62, 0.1, 1.15) * run.damage.health.elevator;
  const qWant = (aUp - GRAVITY * Math.cos(Math.asin(clamp(f.fwd.y, -1, 1)))) / V + 2.1 * alphaReq * wv + 3 * (alphaReq - f.alpha);
  const pitch = clamp(qWant / (p.pitchRate * effPitch), -1, 1);
  const yaw = clamp(2.5 * f.beta / (p.yawRate * clamp(V / 62, 0.3, 1)), -0.4, 0.4);

  const speedWant = onFinal ? 40 : 46;
  let throttle = clamp(0.32 + 0.12 * (speedWant - V) + 0.05 * (vyWant - f.vel.y), 0, 1);
  if (onFinal && height < 4) throttle = 0;
  return { pitch, roll, yaw, throttle, flaps, brake: false };
}

/** Signed cross-track error (m) from the active figure trace, for the HUD. */
export function crossTrack(run) {
  if (run.phase !== 'figure') return 0;
  const s = toShow(run.flight.pos);
  const q = run.figure.points[run.progress];
  return s.w - q.w;
}

