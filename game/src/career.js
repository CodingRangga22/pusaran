// The career: credits, medals, hangar refits and show unlocks. Pure data in and out;
// main.js saves it to localStorage.

import { ALL_SHOWS } from './shows.js';

export const MEDALS = [
  { id: 'clean', label: 'CLEAN TRACE', test: (r) => r.avgFinal >= 7 },
  { id: 'line', label: 'ON THE LINE', test: (r) => r.onTheLineShare >= 0.75 },
  { id: 'safe', label: 'NO SAFETY CALL', test: (r) => r.safetyCalls === 0 && !r.crashed },
];

export const REFITS = [
  { id: 'smoke-tank', group: 'SMOKE SYSTEM', name: 'Long-range smoke tank', cost: 900, effect: { smokeCapacity: 1.3 } },
  { id: 'smoke-nozzle', group: 'SMOKE SYSTEM', name: 'Lean smoke nozzle', cost: 700, effect: { smokeFlow: 0.82 } },
  { id: 'prop-3blade', group: 'PROP', name: 'Three-blade display prop', cost: 1400, effect: { staticThrust: 1.12 } },
  { id: 'engine-hc', group: 'ENGINE', name: 'High-compression heads', cost: 1800, effect: { staticThrust: 1.08, propSpeed: 1.05 } },
  { id: 'rigging', group: 'CONTROL RIGGING', name: 'Spade-tab ailerons', cost: 1200, effect: { rollRate: 1.18 } },
  { id: 'fuel-aux', group: 'FUEL', name: 'Wingtip aux tanks', cost: 800, effect: { fuelCapacity: 1.25, mass: 1.02 } },
  { id: 'paint-sunrise', group: 'PAINT', name: 'Sunrise scheme', cost: 400, effect: { paint: { base: '#f5e6c8', stripe: '#e0662f', trim: '#7a2a24' } } },
];

export function createCareer() {
  return { credits: 0, medals: {}, best: {}, refits: [], flown: 0, version: 1 };
}

/** Shows open to fly: the first, then each one after a show already flown. */
export function isUnlocked(career, showIndex) {
  if (showIndex === 0) return true;
  return Boolean(career.best[ALL_SHOWS[showIndex - 1].id]);
}

/** Medals a finished show earns from its summary. */
export function medalsFor(summary) {
  return MEDALS.filter((m) => m.test(summary)).map((m) => m.id);
}

/** Bank a show's result: credits, medals, best score. Returns the new medals won. */
export function bankShow(career, showId, summary) {
  career.credits += summary.credits;
  career.flown += 1;
  const got = medalsFor(summary);
  const had = career.medals[showId] ?? [];
  const fresh = got.filter((m) => !had.includes(m));
  career.medals[showId] = [...new Set([...had, ...got])];
  career.best[showId] = Math.max(career.best[showId] ?? 0, summary.total);
  return fresh;
}

export function buyRefit(career, refitId) {
  const r = REFITS.find((x) => x.id === refitId);
  if (!r || career.refits.includes(refitId) || career.credits < r.cost) return false;
  career.credits -= r.cost;
  career.refits.push(refitId);
  return true;
}

export const fittedRefits = (career) => REFITS.filter((r) => career.refits.includes(r.id));

export function medalCount(career) {
  return Object.values(career.medals).reduce((n, list) => n + list.length, 0);
}

export function loadCareer(text) {
  try {
    const c = JSON.parse(text);
    if (c && c.version === 1) return { ...createCareer(), ...c };
  } catch {
    // a broken save starts a fresh career
  }
  return createCareer();
}
