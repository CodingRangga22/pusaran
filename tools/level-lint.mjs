// Lint the show data: every show reachable and flyable, every figure with an ideal trace
// that fits the display box. Prints one line per problem and a summary; exits 1 on any.
// Usage: node tools/level-lint.mjs

import { ALL_SHOWS, LIGHTS, PROGRAMME_LENGTHS, SPECIALS, VENUES, programmeFigures } from '../game/src/shows.js';
import { coastZ } from '../game/src/terrain.js';
import { FIGURES, FIGURE_IDS, placeFigure, traceLength } from '../game/src/figure-trace.js';
import { BOX } from '../game/src/display-box.js';
import { REFITS, MEDALS, createCareer, isUnlocked, bankShow } from '../game/src/career.js';
import { AIRFRAMES } from '../game/src/aircraft.js';

const problems = [];
const fail = (where, what) => problems.push(`${where}: ${what}`);

// Figures: each one placed both ways has a trace, an entry gate, and stays in the box.
for (const id of FIGURE_IDS) {
  for (const dir of [1, -1]) {
    const f = placeFigure(id, dir);
    const where = `figure ${id} dir ${dir}`;
    if (!f.points || f.points.length < 10) { fail(where, 'no ideal trace'); continue; }
    if (traceLength(f.points) < 100) fail(where, 'trace shorter than 100 m');
    if (!f.gate || !f.gate.speedWin || !f.gate.altWin) fail(where, 'no entry gate');
    else if (f.gate.speedWin[0] >= f.gate.speedWin[1]) fail(where, 'empty speed window');
    for (const p of f.points) {
      if (p.u < BOX.uMin || p.u > BOX.uMax || p.w < BOX.wMin || p.w > BOX.wMax) { fail(where, `leaves the box at u=${p.u.toFixed(0)} w=${p.w.toFixed(0)}`); break; }
      if (p.v < (f.minAlt ?? BOX.hardDeck)) { fail(where, `below the hard deck at ${p.v.toFixed(0)} m`); break; }
      if (p.v > BOX.top) { fail(where, `above the box top at ${p.v.toFixed(0)} m`); break; }
    }
    if (!(f.k > 0)) fail(where, 'no K factor');
  }
}

// Shows: known figures, every length non-empty, decisions pointing at real figures.
const showIds = new Set();
for (const show of ALL_SHOWS) {
  const where = `show ${show.id}`;
  if (showIds.has(show.id)) fail(where, 'duplicate id');
  showIds.add(show.id);
  for (const id of [...show.figures, ...show.extra]) if (!FIGURES[id]) fail(where, `unknown figure ${id}`);
  for (const len of PROGRAMME_LENGTHS) {
    const figs = programmeFigures(show, len.id);
    if (figs.length < 2) fail(where, `${len.id} programme has ${figs.length} figures`);
    for (const d of show.decisions ?? []) {
      if (d.at >= figs.length && len.id !== 'short') fail(where, `${len.id}: decision ${d.kind} at figure ${d.at + 1} of ${figs.length}`);
      if (d.swapTo && !FIGURES[d.swapTo]) fail(where, `decision swaps to unknown figure ${d.swapTo}`);
    }
  }
  if (!(show.oil > 0) || !(show.fuel > 0)) fail(where, 'no fuel or smoke oil load');
}

// Venues: own terrain, palette and wind; the coast stays clear of the airfield.
const venueLooks = new Set();
for (const v of VENUES) {
  const where = `venue ${v.id}`;
  if (!v.terrain?.coast || !v.palette || !v.wind) { fail(where, 'missing terrain, palette or wind'); continue; }
  for (let x = -1100; x <= 1100; x += 25) if (coastZ(x, v.terrain) < 640) { fail(where, `coast cuts the airfield at x=${x}`); break; }
  venueLooks.add(JSON.stringify([v.terrain.coast, v.palette.sea, v.palette.land, v.wind]));
  if (v.shows.length !== 4) fail(where, `${v.shows.length} shows, expected 4`);
}
if (venueLooks.size !== VENUES.length) fail('venues', 'two venues share terrain, palette and wind');
// Special acts: each one exists, and its show really carries it.
for (const key of Object.keys(SPECIALS)) if (!ALL_SHOWS.some((s) => s.special === key)) fail(`special ${key}`, 'no show flies it');
for (const show of ALL_SHOWS) {
  const where = `show ${show.id}`;
  if (!LIGHTS[show.light]) fail(where, `unknown light ${show.light}`);
  if (show.special === 'formation' && !show.figures.some((id) => FIGURES[id].lead)) fail(where, 'formation show without a formation pass');
  if (show.special === 'ribbon' && !show.figures.some((id) => FIGURES[id].ribbon)) fail(where, 'ribbon show without a ribbon cut');
  if (show.special === 'night' && !LIGHTS[show.light].night) fail(where, 'night show flown in daylight');
}

// Reachability: banking each show in order unlocks the next.
const career = createCareer();
ALL_SHOWS.forEach((show, i) => {
  if (!isUnlocked(career, i)) fail(`show ${show.id}`, 'not reachable from the career board');
  bankShow(career, show.id, { total: 100, credits: 100, avgFinal: 5, onTheLineShare: 0, safetyCalls: 0, crashed: false });
});

// Content counts, as the title claims them.
const counts = {
  venues: VENUES.length, shows: ALL_SHOWS.length, figures: FIGURE_IDS.length,
  aircraft: AIRFRAMES.length, refits: REFITS.length, medals: ALL_SHOWS.length * MEDALS.length,
  lengths: PROGRAMME_LENGTHS.length,
};

for (const p of problems) console.log(`FAIL ${p}`);
console.log(`level-lint: ${problems.length ? `${problems.length} problem(s)` : 'PASS'} · ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')}`);
process.exitCode = problems.length ? 1 : 0;
