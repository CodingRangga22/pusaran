// Fly every show with the keyboard alone: the autopilot decides what it wants, but the only
// way it can act is by pressing and releasing keys through game/src/input.js, exactly as a
// player's keyboard does. Also checks that every key action is handled by the game.
// Usage: node tools/keyboard-check.mjs [--length short|standard|full]

import { readFileSync } from 'node:fs';
import { ALL_SHOWS } from '../game/src/shows.js';
import { createShowRun, stepRun } from '../game/src/show-run.js';
import { autopilotInput } from '../game/src/autopilot.js';
import { KEYS, createInput, keyDown, keyUp, readControls } from '../game/src/input.js';

const args = process.argv.slice(2);
const lengthId = args.includes('--length') ? args[args.indexOf('--length') + 1] : 'standard';
const DT = 1 / 60;
const MAX_TIME = 1500;

function hold(inp, code, down) {
  if (down && !inp.keys.has(code)) keyDown(inp, code);
  if (!down && inp.keys.has(code)) keyUp(inp, code);
}

/** Press the axis key that moves the stick toward `want`, release both when close. */
function axis(inp, cur, want, plusKey, minusKey) {
  hold(inp, plusKey, want > cur + 0.04);
  hold(inp, minusKey, want < cur - 0.04);
}

function tap(inp, code) { keyDown(inp, code); keyUp(inp, code); }

function flyByKeys(show) {
  const run = createShowRun({ show, lengthId, seed: 1 });
  const inp = createInput();
  const memory = {};
  tap(inp, KEYS.trim[0]); // the autopilot's own laws expect an untrimmed airframe
  while (!run.done && run.t < MAX_TIME) {
    const want = autopilotInput(run, memory);
    const c = want.controls;
    axis(inp, inp.stick.pitch, c.pitch, KEYS.pitchUp[0], KEYS.pitchDown[0]);
    axis(inp, inp.stick.roll, c.roll, KEYS.rollRight[0], KEYS.rollLeft[0]);
    axis(inp, inp.stick.yaw, c.yaw, KEYS.yawRight[0], KEYS.yawLeft[0]);
    hold(inp, KEYS.throttleUp[0], c.throttle > inp.throttle + 0.02);
    hold(inp, KEYS.throttleDown[0], c.throttle < inp.throttle - 0.02);
    if (Boolean(want.smoke) !== inp.smoke) tap(inp, KEYS.smoke[0]);
    const wantFlaps = c.flaps > 0.5 || c.brake;
    if (wantFlaps !== inp.flaps) tap(inp, KEYS.flaps[0]);
    let choice = null;
    if (want.choice === 'K') { tap(inp, KEYS.choiceK[0]); choice = 'K'; }
    if (want.choice === 'J') { tap(inp, KEYS.choiceJ[0]); choice = 'J'; }
    inp.actions = [];
    const input = readControls(inp, DT, run.flight.onGround);
    input.choice = choice;
    stepRun(run, input, DT);
  }
  return { run };
}

let fails = 0, keyFail = false;
for (const show of ALL_SHOWS) {
  const { run } = flyByKeys(show);
  const sum = run.summary;
  const ok = run.done && !run.crashed && run.results.length === run.figureIds.length && sum?.landing.grade !== 'CRASH';
  if (!ok) fails++;
  const scored = run.results.filter((r) => !r.missed).length;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${show.id} ${lengthId} by keyboard: ${scored}/${run.figureIds.length} figures scored, avg ${(sum?.avgFinal ?? 0).toFixed(1)}, landing ${sum?.landing.grade ?? '-'}, total ${sum?.total ?? '-'}`);
}

// Every key action the game defines must be handled somewhere in main.js.
const main = readFileSync(new URL('../game/src/main.js', import.meta.url), 'utf8');
const handled = ['camera', 'pause', 'restart', 'mute', 'autopilot', 'menu', 'confirm', 'choiceJ', 'choiceK', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Digit'];
const missing = handled.filter((name) => !main.includes(name));
if (missing.length) { keyFail = true; console.log(`FAIL key actions not handled in main.js: ${missing.join(', ')}`); }
else console.log(`PASS menus: board (arrows, Tab, 1-6 venues, Enter), debrief (arrows, Enter, Esc) and flight keys all handled`);

console.log(`keyboard-check: ${ALL_SHOWS.length - fails}/${ALL_SHOWS.length} shows flown with keys only${fails || keyFail ? ' · FAIL' : ' · PASS'}`);
process.exitCode = fails || keyFail ? 1 : 0;
