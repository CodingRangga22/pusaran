// Throttle & turn discipline: how steadily throttle and bank were held through a figure.
// Judges like a figure flown on a still hand: power set and left, roll rates started and
// stopped cleanly. Every fixed step adds how far the throttle moved beyond a calm rate and
// how sharply the roll rate changed; the live percentage, its grade and the pay multiplier
// come from the running means. No DOM here: the run steps it and the HUD reads it.

const CALM_THROTTLE = 0.25; // throttle travel per second that costs nothing
const THROTTLE_SCALE = 0.15; // excess travel per second that halves the throttle term
const ROLL_SCALE = 6; // mean roll-rate change (rad/s per s) that halves the bank term

/** A fresh tally for one figure. */
export function createDiscipline() {
  return { time: 0, thrWork: 0, rollWork: 0, lastThr: null, lastRoll: null, lastRate: null, pct: 100 };
}

/** One fixed step: `throttle` 0..1 and `rollAccum`, the continuous roll angle in radians. */
export function stepDiscipline(d, throttle, rollAccum, dt) {
  if (d.lastThr !== null) {
    d.thrWork += Math.max(0, Math.abs(throttle - d.lastThr) / dt - CALM_THROTTLE) * dt;
    const rate = (rollAccum - d.lastRoll) / dt;
    if (d.lastRate !== null) d.rollWork += Math.abs(rate - d.lastRate);
    d.lastRate = rate;
    d.time += dt;
  }
  d.lastThr = throttle;
  d.lastRoll = rollAccum;
  d.pct = disciplinePct(d);
  return d.pct;
}

/** 0..100: throttle term weighted 0.4, bank term 0.6. */
export function disciplinePct(d) {
  if (d.time < 0.5) return 100;
  const thrQ = 1 / (1 + d.thrWork / d.time / THROTTLE_SCALE);
  const bankQ = 1 / (1 + d.rollWork / d.time / ROLL_SCALE);
  return Math.round(100 * (0.4 * thrQ + 0.6 * bankQ));
}

/** Grade and pay multiplier for a percentage. */
export function disciplineGrade(pct) {
  if (pct >= 90) return { grade: 'A', mult: 1.2 };
  if (pct >= 75) return { grade: 'B', mult: 1.1 };
  if (pct >= 60) return { grade: 'C', mult: 1.0 };
  return { grade: 'D', mult: 0.9 };
}
