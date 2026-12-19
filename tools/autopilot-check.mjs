// Fly every show, at every programme length, with the autopilot and no human input.
// Passes when every show finishes with a landing, no crash, and every figure is scored.
// Usage: node tools/autopilot-check.mjs [--show id] [--length id] [--verbose]

import { ALL_SHOWS, PROGRAMME_LENGTHS } from '../game/src/shows.js';
import { createShowRun, stepRun } from '../game/src/show-run.js';
import { autopilotInput } from '../game/src/autopilot.js';

const args = process.argv.slice(2);
const only = args.includes('--show') ? args[args.indexOf('--show') + 1] : null;
const onlyLen = args.includes('--length') ? args[args.indexOf('--length') + 1] : null;
const verbose = args.includes('--verbose');
const DT = 1 / 60;
const MAX_TIME = 1500;

export function flyShow(show, lengthId, seed = 1, pilot = autopilotInput) {
  const run = createShowRun({ show, lengthId, seed });
  const memory = {};
  let minStall = 1, stalls = 0;
  while (!run.done && run.t < MAX_TIME) {
    const input = pilot(run, memory);
    const ev = stepRun(run, input, DT);
    if (ev.includes('stall')) stalls++;
  }
  return { run, stalls, minStall };
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1].endsWith('autopilot-check.mjs')) {
  let fails = 0, flown = 0;
  for (const show of ALL_SHOWS) {
    if (only && show.id !== only) continue;
    for (const len of PROGRAMME_LENGTHS) {
      if (onlyLen && len.id !== onlyLen) continue;
      const { run, stalls } = flyShow(show, len.id);
      flown++;
      const sum = run.summary;
      const ok = run.done && !run.crashed && run.results.length === run.figureIds.length && sum.landing.grade !== 'CRASH';
      if (!ok) fails++;
      const figs = run.results.map((r) => `${r.id}:${r.final.toFixed(1)}${r.voided ? 'V' : ''}${r.missed ? 'M' : ''}`).join(' ');
      console.log(`${ok ? 'PASS' : 'FAIL'} ${show.id} ${len.id.padEnd(8)} t=${Math.round(run.t)}s total=${sum?.total ?? '-'} land=${sum?.landing.grade ?? '-'}(${sum?.landing.score ?? '-'}) stalls=${stalls} oil=${Math.round(run.use.oil)} fuel=${Math.round(run.use.fuel)} | ${figs}`);
      if (verbose) {
        for (const r of run.results) console.log(`   ${r.name.padEnd(16)} ${r.final.toFixed(2)} ${r.verdict} parts=${Object.entries(r.parts ?? {}).map(([k, v]) => `${k}:${v.toFixed(2)}`).join(' ')} ${r.losses.slice(0, 3).map((l) => l.detail).join('; ')}`);
        if (sum) console.log(`   landing: ${sum.landing.lines.join(' | ')}`);
        console.log(`   decisions: ${run.decisionsMade.map((d) => `${d.kind}@${d.figIndex}=${d.key}`).join(', ')}  peakG=${run.damage.peakG.toFixed(1)} health=${Object.entries(run.damage.health).map(([k, v]) => `${k}:${v.toFixed(2)}`).join(' ')}`);
      }
    }
  }
  console.log(`${flown - fails}/${flown} shows flown and scored by the autopilot`);
  process.exitCode = fails ? 1 : 0;
}
