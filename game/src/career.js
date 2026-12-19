// The career: credits, medals, aircraft, hangar refits and show unlocks. Pure data in
// and out; main.js saves it to localStorage. Every show has the same three medals, so
// the medal count is shows x 3; every aircraft has its own six refits.

import { AIRFRAMES } from './aircraft.js';
import { ALL_SHOWS } from './shows.js';

export const MEDALS = [
  { id: 'clean', label: 'CLEAN TRACE', test: (r) => r.avgFinal >= 7 },
  { id: 'line', label: 'ON THE LINE', test: (r) => r.onTheLineShare >= 0.75 },
  { id: 'safe', label: 'NO SAFETY CALL', test: (r) => r.safetyCalls === 0 && !r.crashed },
];

/** Six refit slots; each aircraft gets its own version of every slot. */
const SLOTS = [
  { slot: 'smoke-tank', group: 'SMOKE SYSTEM', name: 'Long-range smoke tank', cost: 900, effect: { smokeCapacity: 1.3 } },
  { slot: 'smoke-nozzle', group: 'SMOKE SYSTEM', name: 'Lean smoke nozzle', cost: 700, effect: { smokeFlow: 0.82 } },
  { slot: 'prop', group: 'PROP', name: 'Composite display prop', cost: 1400, effect: { staticThrust: 1.1 } },
  { slot: 'engine', group: 'ENGINE', name: 'High-compression heads', cost: 1800, effect: { staticThrust: 1.07, propSpeed: 1.05 } },
  { slot: 'rigging', group: 'CONTROL RIGGING', name: 'Spade-tab ailerons', cost: 1200, effect: { rollRate: 1.16 } },
  { slot: 'fuel', group: 'FUEL', name: 'Wingtip aux tanks', cost: 800, effect: { fuelCapacity: 1.25, mass: 1.02 } },
];

/** Per-aircraft cost scale and the names that differ by type. */
const PER_PLANE = {
  layang: { k: 1, names: {} },
  camar: { k: 1.15, names: { prop: 'Wide-chord climb prop', fuel: 'Ferry belly tank' } },
  kepodang: { k: 1.35, names: { 'smoke-tank': 'Twin smoke canisters', rigging: 'Carbon aileron spades' } },
  rajawali: { k: 1.6, names: { engine: 'Ported intake and tuned exhaust', 'smoke-nozzle': 'Dual-jet smoke nozzle' } },
};

export const REFITS = AIRFRAMES.flatMap((a) => SLOTS.map((s) => ({
  id: `${a.id}-${s.slot}`,
  plane: a.id,
  slot: s.slot,
  group: s.group,
  name: PER_PLANE[a.id]?.names[s.slot] ?? s.name,
  cost: Math.round((s.cost * (PER_PLANE[a.id]?.k ?? 1)) / 50) * 50,
  effect: s.effect,
})));

export const refitsFor = (planeId) => REFITS.filter((r) => r.plane === planeId);

export function createCareer() {
  return { credits: 0, medals: {}, best: {}, figBest: {}, refits: [], plane: 'layang', planes: ['layang'], flown: 0, version: 2 };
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
  career.figBest ??= {};
  for (const r of summary.figures ?? []) if (!r.missed) career.figBest[r.id] = Math.max(career.figBest[r.id] ?? 0, r.final);
  return fresh;
}

export function buyRefit(career, refitId) {
  const r = REFITS.find((x) => x.id === refitId);
  if (!r || career.refits.includes(refitId) || career.credits < r.cost || !career.planes.includes(r.plane)) return false;
  career.credits -= r.cost;
  career.refits.push(refitId);
  return true;
}

/** Buy an aircraft if it is affordable, or select it if it is already owned. */
export function choosePlane(career, planeId) {
  const a = AIRFRAMES.find((x) => x.id === planeId);
  if (!a) return false;
  if (!career.planes.includes(planeId)) {
    if (career.credits < a.cost) return false;
    career.credits -= a.cost;
    career.planes.push(planeId);
  }
  career.plane = planeId;
  return true;
}

export const fittedRefits = (career, planeId = career.plane) => REFITS.filter((r) => r.plane === planeId && career.refits.includes(r.id));

export function medalCount(career) {
  return Object.values(career.medals).reduce((n, list) => n + list.length, 0);
}

export function loadCareer(text) {
  try {
    const c = JSON.parse(text);
    if (c && c.version === 2) return { ...createCareer(), ...c };
    if (c && c.version === 1) {
      // M1 saves: refits belonged to the only aircraft.
      return { ...createCareer(), ...c, refits: (c.refits ?? []).map((id) => `layang-${id === 'prop-3blade' ? 'prop' : id === 'engine-hc' ? 'engine' : id === 'fuel-aux' ? 'fuel' : id}`).filter((id) => REFITS.some((r) => r.id === id)), version: 2 };
    }
  } catch {
    // a broken save starts a fresh career
  }
  return createCareer();
}
