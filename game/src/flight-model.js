// Rigid-body flight model: lift, drag, side force, thrust, stall, spin and g-load.
// Control inputs are stick and rudder deflections in [-1, 1]; the airframe answers with
// angular rates that weaken at low airspeed (prop wash keeps elevator and rudder alive).

import { add, addScaled, clamp, cross, dot, length, normalize, scale, v3 } from './vector-math.js';

export const GRAVITY = 9.81;
const AIR_DENSITY = 1.2;
const REF_SPEED = 62; // m/s at which the controls reach full authority
const PITCH_STABILITY = 2.1; // how hard the nose weathervanes back to the flight path
const YAW_STABILITY = 1.6;
const SIDE_FORCE = 0.55;

/** A new flight state: position, ground velocity and body axes (forward, up, right). */
export function createFlight(plane, pos, headingDeg, speed) {
  const h = (headingDeg * Math.PI) / 180;
  const fwd = v3(Math.sin(h), 0, Math.cos(h));
  const up = v3(0, 1, 0);
  return {
    plane,
    pos: { ...pos },
    vel: scale(fwd, speed),
    fwd,
    up,
    right: cross(up, fwd),
    rates: v3(0, 0, 0), // roll, pitch, yaw rates actually flown (rad/s)
    throttle: 0.7,
    flaps: 0,
    airspeed: speed,
    alpha: 0,
    beta: 0,
    gLoad: 1,
    stalled: false,
    spin: 0, // 0 = none, +1/-1 = spin direction
    spinRecoverTime: 0,
    onGround: false,
    crashed: false,
    rollAccum: 0, // signed radians of roll flown, used for roll elements
  };
}

/**
 * Advance one fixed step. `controls` = {pitch, roll, yaw, throttle, flaps, brake},
 * `env` = {wind (vec), health: {engine, elevator, aileron, rudder, spar}, groundAt(x,z) -> {h, runway}}.
 * Returns a list of event names that happened this step.
 */
export function stepFlight(s, controls, env, dt) {
  const events = [];
  if (s.crashed) return events;
  const p = s.plane;
  const hp = env.health;
  s.throttle = clamp(controls.throttle, 0, 1);
  s.flaps = clamp(controls.flaps ?? 0, 0, 1);

  const air = add(s.vel, scale(env.wind, -1));
  const V = Math.max(length(air), 0.1);
  const vHat = scale(air, 1 / V);
  const qbar = 0.5 * AIR_DENSITY * V * V;
  const alpha = Math.atan2(-dot(air, s.up), dot(air, s.fwd));
  const beta = Math.atan2(dot(air, s.right), dot(air, s.fwd));
  const stallAlpha = p.stallAlpha + 0.05 * s.flaps;

  // Lift coefficient: linear, then a soft collapse past the stall.
  const a = Math.abs(alpha);
  let cl;
  if (a <= stallAlpha) cl = p.clAlpha * a;
  else cl = Math.max(0.35, p.clAlpha * stallAlpha - (a - stallAlpha) * 4.5);
  cl = Math.min(cl, p.clMax + 0.35 * s.flaps) * Math.sign(alpha) * (0.6 + 0.4 * hp.spar);
  cl += 0.35 * s.flaps * (a < stallAlpha ? 1 : 0.3);
  const wasStalled = s.stalled;
  s.stalled = a > stallAlpha && V > 3;
  if (s.stalled && !wasStalled) events.push('stall');

  const liftDir = normalize(addScaled(s.up, vHat, -dot(s.up, vHat)));
  const sideDir = normalize(addScaled(s.right, vHat, -dot(s.right, vHat)));
  const lift = scale(liftDir, qbar * p.wingArea * cl);
  const side = scale(sideDir, -qbar * p.wingArea * SIDE_FORCE * Math.sin(beta));
  const cd = p.cd0 + p.inducedK * cl * cl + 0.9 * beta * beta + 0.05 * s.flaps + (controls.brake && !s.onGround ? 0.03 : 0);
  const drag = scale(vHat, -qbar * p.wingArea * cd);
  const thrustMag = p.staticThrust * s.throttle * hp.engine * clamp(1 - V / p.propSpeed, 0.08, 1);
  const thrust = scale(s.fwd, thrustMag);

  const aero = add(add(lift, side), drag);
  let force = add(aero, thrust);
  force = addScaled(force, v3(0, -1, 0), p.mass * GRAVITY);

  // Ground contact: wheels, friction and brakes, or a crash.
  const ground = env.groundAt(s.pos.x, s.pos.z);
  const wheelHeight = 1.2;
  if (s.onGround) {
    const vf = dot(s.vel, s.fwd);
    const rolling = (controls.brake ? 3.2 : 0.35) * Math.sign(vf);
    force = addScaled(force, s.fwd, -p.mass * rolling);
    if (force.y < 0) force.y = 0;
  }

  const acc = scale(force, 1 / p.mass);
  s.vel = addScaled(s.vel, acc, dt);
  if (s.onGround) {
    s.vel.y = Math.max(0, s.vel.y);
    const hf = normalize(v3(s.fwd.x, 0, s.fwd.z));
    const vf = dot(s.vel, hf);
    s.vel = addScaled(scale(hf, vf), v3(0, 1, 0), s.vel.y); // wheels: no sideways skid
    if (Math.abs(vf) < 0.3 && controls.brake) s.vel = v3(0, s.vel.y, 0);
  }
  s.pos = addScaled(s.pos, s.vel, dt);

  // g-load felt along the pilot's spine.
  s.gLoad = dot(add(aero, thrust), s.up) / (p.mass * GRAVITY);

  // Control authority: airflow over the surfaces, plus prop wash for elevator and rudder.
  const wash = s.throttle * 22 * hp.engine;
  const effRoll = clamp(V / REF_SPEED, 0, 1.15) * hp.aileron;
  const effPitch = clamp((V + wash) / REF_SPEED, 0, 1.15) * hp.elevator;
  const effYaw = clamp((V + wash) / REF_SPEED, 0, 1.15) * hp.rudder;
  const weathervane = clamp(V / REF_SPEED, 0, 1.3);

  let pCmd = controls.roll * p.rollRate * effRoll;
  // Auto-trim (player toggle): trimmed for 1 g wings-level, hands off, the nose holds the angle of attack that carries
  // the weight instead of sinking toward the ground. Inverted or knife-edge, no trim help.
  const qBar = 0.5 * AIR_DENSITY * Math.max(V, 20) ** 2;
  const alphaTrim = clamp((p.mass * GRAVITY * Math.max(0, s.up.y)) / (qBar * p.wingArea * p.clAlpha), 0, p.stallAlpha * 0.6) * (controls.trim ?? 0);
  let qCmd = controls.pitch * p.pitchRate * effPitch - PITCH_STABILITY * (alpha - alphaTrim) * weathervane;
  let rCmd = controls.yaw * p.yawRate * effYaw + YAW_STABILITY * beta * weathervane;

  // Spin: a stalled wing with rudder in autorotates until the pilot unloads and opposes it.
  if (s.spin === 0 && s.stalled && V < 48 && Math.abs(controls.yaw) > 0.55 && controls.pitch > 0.3) {
    s.spin = Math.sign(controls.yaw);
    events.push('spin');
  }
  if (s.spin !== 0) {
    const recovering = controls.pitch <= 0.05 && controls.yaw * s.spin < -0.3;
    s.spinRecoverTime = recovering ? s.spinRecoverTime + dt : Math.max(0, s.spinRecoverTime - dt);
    pCmd = s.spin * 2.6 + controls.roll * 0.3;
    rCmd = s.spin * 1.4;
    qCmd = Math.min(qCmd, -0.25);
    if (s.spinRecoverTime > 0.9) {
      s.spin = 0;
      s.spinRecoverTime = 0;
      events.push('spin-recovered');
    }
  }

  // First-order servo lag towards the commanded rates.
  const lag = 1 - Math.exp(-dt / 0.12);
  s.rates.x += (pCmd - s.rates.x) * lag;
  s.rates.y += (qCmd - s.rates.y) * lag;
  s.rates.z += (rCmd - s.rates.z) * lag;
  if (s.onGround) {
    s.rates.x *= 0.2;
    s.rates.y = Math.max(s.rates.y, 0) * (V > 26 ? 1 : 0.2);
  }

  // Rotate the body axes: roll about fwd, pitch about right, yaw about up.
  const [pr, qr, yr] = [s.rates.x * dt, s.rates.y * dt, s.rates.z * dt];
  let fwd = add(s.fwd, add(scale(s.up, qr), scale(s.right, yr)));
  let up = add(s.up, add(scale(s.fwd, -qr), scale(s.right, pr)));
  fwd = normalize(fwd);
  let right = normalize(cross(up, fwd));
  up = cross(fwd, right);
  s.fwd = fwd;
  s.up = up;
  s.right = right;
  s.rollAccum += pr;

  // Touchdown or impact.
  const gh = ground.h + wheelHeight;
  if (s.pos.y <= gh) {
    const sink = -s.vel.y;
    const bank = Math.acos(clamp(s.up.y, -1, 1));
    const pitch = Math.asin(clamp(s.fwd.y, -1, 1));
    if (!s.onGround) {
      if (ground.runway && sink < 4.2 && bank < 0.3 && pitch > -0.12 && s.up.y > 0) {
        s.onGround = true;
        s.touchdown = { sink, bank, pitch, speed: V, x: s.pos.x, z: s.pos.z };
        events.push('touchdown');
      } else if (!ground.runway && ground.sea === false && sink < 3 && bank < 0.25 && pitch > -0.1 && s.up.y > 0 && V < 40) {
        s.onGround = true;
        s.touchdown = { sink, bank, pitch, speed: V, x: s.pos.x, z: s.pos.z, offField: true };
        events.push('touchdown');
      } else {
        s.crashed = true;
        events.push('crash');
      }
    }
    s.pos.y = gh;
    if (s.vel.y < 0) s.vel.y = 0;
    if (s.onGround) {
      // Wheels settle the attitude level.
      const flatFwd = normalize(v3(s.fwd.x, Math.max(s.fwd.y, 0.02), s.fwd.z));
      s.fwd = normalize(add(scale(s.fwd, 0.9), scale(flatFwd, 0.1)));
      s.right = normalize(cross(v3(0, 1, 0), s.fwd));
      s.up = cross(s.fwd, s.right);
    }
  } else if (s.onGround && s.pos.y > gh + 0.5) {
    s.onGround = false;
  }

  s.airspeed = V;
  s.alpha = alpha;
  s.beta = beta;
  if (V > p.vne) events.push('overspeed');
  return events;
}

/** Bank angle in radians, positive right wing down. */
export function bankAngle(s) {
  return Math.atan2(-s.right.y, s.up.y);
}

/** Pitch angle of the nose above the horizon, radians. */
export function pitchAngle(s) {
  return Math.asin(clamp(s.fwd.y, -1, 1));
}

/** Stall margin in [0, 1]: 1 = far from stall, 0 = at the stall angle. */
export function stallMargin(s) {
  const lim = s.plane.stallAlpha + 0.05 * s.flaps;
  return clamp(1 - Math.abs(s.alpha) / lim, 0, 1);
}
