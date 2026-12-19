// Airframe fatigue: hard pulls crack the spar and loosen the control runs, overspeed
// strains the engine and the tail. Each part's health scales what the flight model gets.

import { clamp } from './vector-math.js';

export const PARTS = [
  { id: 'spar', label: 'WING SPAR' },
  { id: 'elevator', label: 'ELEVATOR' },
  { id: 'aileron', label: 'AILERONS' },
  { id: 'rudder', label: 'RUDDER' },
  { id: 'engine', label: 'ENGINE' },
];

const G_FATIGUE_START = 5.2; // g at which fatigue starts to build
const G_LIMIT = 8.5; // g that breaks something at once

export function createDamage(start = {}) {
  const health = {};
  for (const p of PARTS) health[p.id] = clamp(start[p.id] ?? 1, 0.05, 1);
  return { health, fatigue: 0, peakG: 1, overspeedTime: 0, warned: {} };
}

/** Apply one step of g-load and speed. Returns events such as 'spar-cracked'. */
export function stepDamage(d, gLoad, airspeed, vne, dt) {
  const events = [];
  const g = Math.abs(gLoad);
  d.peakG = Math.max(d.peakG, gLoad);
  if (g > G_FATIGUE_START) {
    const over = g - G_FATIGUE_START;
    d.fatigue += over * over * dt * 0.012;
    hurt(d, 'spar', over * dt * 0.006, events);
    hurt(d, 'elevator', over * dt * 0.003, events);
  }
  if (g > G_LIMIT) hurt(d, 'spar', 0.05 * dt * 10, events);
  if (airspeed > vne) {
    d.overspeedTime += dt;
    hurt(d, 'engine', (airspeed - vne) * dt * 0.004, events);
    hurt(d, 'rudder', (airspeed - vne) * dt * 0.003, events);
    hurt(d, 'aileron', (airspeed - vne) * dt * 0.002, events);
  }
  return events;
}

function hurt(d, part, amount, events) {
  const before = d.health[part];
  d.health[part] = clamp(before - amount, 0.05, 1);
  for (const [mark, name] of [[0.75, 'worn'], [0.5, 'cracked'], [0.25, 'failing']]) {
    const key = `${part}-${name}`;
    if (before > mark && d.health[part] <= mark && !d.warned[key]) {
      d.warned[key] = true;
      events.push(key);
    }
  }
}

/** The worst part and its health, for the decision box. */
export function worstPart(d) {
  let worst = PARTS[0], h = 2;
  for (const p of PARTS) if (d.health[p.id] < h) { h = d.health[p.id]; worst = p; }
  return { part: worst, health: h };
}
