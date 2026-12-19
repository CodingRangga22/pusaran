// The rival: every venue has a home display pilot whose best run of each show is on the
// board before you fly. Their marks come from the show's own seed (so they never change),
// are scored with the same formula as yours (final x K x 2.5), and their best line for
// each figure is the ideal trace bent by how far off they flew, drawn as a dashed blue ghost.
// No DOM here: the HUD and the world renderer read what this returns.

import { FIGURES } from './figure-trace.js';
import { hashSeed, makeRng } from './random.js';

/** One rival per venue: name, callsign line and portrait colours. */
export const RIVALS = {
  selasih: { name: 'ARUM', full: 'ARUM PRAMESTI', team: 'SELASIH AERO CLUB', skin: '#b97f57', hair: '#1b1410', scarf: '#d8473a', long: true },
  kenari: { name: 'BAYU', full: 'BAYU SAMUDRA', team: 'KENARI REEF FLYERS', skin: '#a8714c', hair: '#221a14', scarf: '#2fa3a8', long: false },
  lembah: { name: 'DEWI', full: 'DEWI LARASATI', team: 'LEMBAH GLIDING CLUB', skin: '#c48d66', hair: '#2a1d15', scarf: '#6c9a3e', long: true },
  tanjung: { name: 'GALANG', full: 'GALANG PRASETYO', team: 'TANJUNG GALE TEAM', skin: '#9c6743', hair: '#15110e', scarf: '#f1c24b', long: false },
  pelabuhan: { name: 'INDAH', full: 'INDAH MAHARANI', team: 'PELABUHAN CITY WINGS', skin: '#bd8761', hair: '#3a2418', scarf: '#8a4fa0', long: true },
  sawah: { name: 'RAKA', full: 'RAKA WIBISANA', team: 'SAWAH HARVEST FLIGHT', skin: '#a26d48', hair: '#1d1611', scarf: '#e07b39', long: false },
};

/** The rival's best run of a show over the figures being flown. */
export function rivalRun(show, figureIds) {
  const pilot = RIVALS[show.venue?.id] ?? RIVALS.selasih;
  const rng = makeRng(hashSeed('rival', show.id));
  // Later shows at a venue are harder, and the home pilot is better at them too.
  const skill = 7.5 + 0.22 * (show.inVenue ?? 0);
  const figures = figureIds.map((id) => {
    const k = FIGURES[id]?.k ?? 10;
    const final = Math.round(Math.min(9.7, Math.max(5.2, skill + rng.range(-1.0, 0.8))) * 10) / 10;
    // How the line wanders: the further off, the bigger the bend.
    const amp = (10 - final) * 2.2;
    return { id, final, points: Math.round(final * k * 2.5), amp, f1: rng.range(0.6, 1.4), f2: rng.range(0.8, 1.8), p1: rng.range(0, 6.28), p2: rng.range(0, 6.28) };
  });
  return { ...pilot, figures, total: figures.reduce((a, f) => a + f.points, 0) };
}

/** Points the rival had after the same number of figures you have flown. */
export function rivalGap(run) {
  const rv = run.rival;
  if (!rv) return null;
  const n = run.results.length;
  const mine = run.results.reduce((a, r) => a + r.points, 0);
  const theirs = rv.figures.slice(0, n).reduce((a, f) => a + f.points, 0);
  const gap = mine - theirs;
  const line = n === 0 ? `${rv.name}'S BEST RUN · ${rv.total} PTS`
    : gap > 0 ? `LEADING ${rv.name} BY ${gap} PTS`
      : gap < 0 ? `TRAILING ${rv.name} BY ${-gap} PTS` : `LEVEL WITH ${rv.name}`;
  return { n, mine, theirs, gap, line };
}

/** The rival's best line through a figure: the ideal trace in show coordinates, bent. */
export function ghostPoints(figure, rf) {
  const pts = figure.points;
  const n = Math.max(1, pts.length - 1);
  return pts.map((q, i) => {
    const s = i / n;
    // Pinned at the gate, then wandering across and up and down.
    const grow = Math.min(1, s * 6);
    return {
      u: q.u,
      v: q.v + grow * rf.amp * 0.7 * Math.sin(s * rf.f2 * Math.PI + rf.p2),
      w: q.w + grow * rf.amp * Math.sin(s * rf.f1 * Math.PI + rf.p1),
    };
  });
}
