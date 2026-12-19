// Fuel burn and smoke oil. Neither refills during a show: smoke is spent where it is
// painted, fuel sets how many extra passes remain before bingo.

import { clamp } from './vector-math.js';

export const BINGO_FRACTION = 0.18; // fuel needed to fly the landing pattern

export function createConsumables(plane, fuelFraction = 1, smokeFraction = 1) {
  return {
    fuel: plane.fuelCapacity * fuelFraction,
    fuelCapacity: plane.fuelCapacity,
    oil: plane.smokeCapacity * smokeFraction,
    oilCapacity: plane.smokeCapacity,
    smokeFlow: plane.smokeFlow,
  };
}

/** Burn fuel for `dt` seconds at `throttle`; spend oil if smoke is on. Returns {smokeOn, events}. */
export function burnConsumables(c, throttle, smokeWanted, dt) {
  const events = [];
  const lpm = 0.25 + 1.55 * throttle; // litres per minute, scaled to a short show
  const before = c.fuel / c.fuelCapacity;
  c.fuel = Math.max(0, c.fuel - (lpm / 60) * dt * 6);
  const after = c.fuel / c.fuelCapacity;
  if (before > BINGO_FRACTION && after <= BINGO_FRACTION) events.push('bingo');
  if (before > 0 && after <= 0) events.push('fuel-out');
  let smokeOn = false;
  if (smokeWanted && c.oil > 0) {
    const was = c.oil / c.oilCapacity;
    c.oil = Math.max(0, c.oil - c.smokeFlow * dt);
    smokeOn = true;
    if (was > 0.25 && c.oil / c.oilCapacity <= 0.25) events.push('oil-low');
    if (c.oil <= 0) events.push('oil-out');
  }
  return { smokeOn, events };
}

export const fuelFraction = (c) => clamp(c.fuel / c.fuelCapacity, 0, 1);
export const oilFraction = (c) => clamp(c.oil / c.oilCapacity, 0, 1);

/** Seconds of smoke left at the full flow rate. */
export const smokeSecondsLeft = (c) => c.oil / c.smokeFlow;
