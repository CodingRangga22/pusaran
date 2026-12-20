// Boot, the show loop and the state machine: career board -> flying -> debrief.
// Fixed 60 Hz simulation steps, one render per frame, keyboard or mouse alone.

import { AIRFRAMES, airframeById, tunedAirframe } from './aircraft.js';
import { createAudio, setMuted, startAudio, updateAudio } from './audio.js';
import { autopilotInput } from './autopilot.js';
import { createCamera, projector, updateCamera } from './camera.js';
import { bankShow, buyRefit, choosePlane, createCareer, fittedRefits, isUnlocked, loadCareer, refitsFor } from './career.js';
import { RUNWAY } from './display-box.js';
import { FIGURES, placeFigure } from './figure-trace.js';
import { createInput, keyDown, keyUp, mouseDown, mouseMove, mouseUp, readControls, takeActions, wheel } from './input.js';
import { drawCockpit } from './render-cockpit.js';
import { DRAW_SCALE, drawAircraft, drawAircraftShadow, drawLeadAircraft, drawNightLights, tailPoint } from './render-aircraft.js';
import { PANEL_H, drawHud, hudPanels, setFigureTable } from './render-hud.js';
import { drawCareerBoard, drawDebrief } from './render-screens.js';
import { createScene, drawGate, drawGhostTrace, drawIdealTrace, drawRibbon, drawSmoke, drawWorld } from './render-world.js';
import { ghostPoints } from './rival.js';
import { ALL_SHOWS, PROGRAMME_LENGTHS } from './shows.js';
import { distanceToGate, createShowRun, leadPosition, stepRun } from './show-run.js';
import { ribbonStrands } from './smoke-trail.js';
import { prepareShot } from './shots.js';
import { fitProblems, registerActor, registerSolid, resetFit } from './ui-fit.js';
import { MS_TO_KT, M_TO_FT } from './vector-math.js';

const W = 1280, H = 800, DT = 1 / 60;
const SAVE_KEY = 'pusaran-career-v2';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;
setFigureTable(FIGURES);

const params = new URLSearchParams(location.search);
const state = {
  mode: 'board',
  career: loadSaved(),
  ui: { showIndex: 0, lengthIndex: 1, focus: 'shows', refitIndex: 0, planeIndex: 0 },
  debrief: { pick: 0 },
  fresh: [],
  run: null,
  scene: null,
  cam: createCamera(W, H),
  inp: createInput(),
  audio: createAudio(),
  autopilot: false,
  apMemory: {},
  regions: [],
  acc: 0,
  last: 0,
};

function loadSaved() {
  try { return loadCareer(localStorage.getItem(SAVE_KEY) ?? localStorage.getItem('pusaran-career-v1') ?? ''); } catch { return createCareer(); }
}
function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state.career)); } catch { /* private mode: no save */ }
}

function currentPlane() {
  return tunedAirframe(airframeById(state.career.plane), fittedRefits(state.career));
}

export function startShow(showIndex, lengthIndex, seed = 1) {
  const show = ALL_SHOWS[showIndex];
  state.run = createShowRun({ show, lengthId: PROGRAMME_LENGTHS[lengthIndex].id, planeId: state.career.plane, refits: fittedRefits(state.career), seed });
  state.scene = createScene(show, seed);
  state.cam = createCamera(W, H);
  state.inp.smoke = false;
  state.inp.throttle = 0.72;
  state.apMemory = {};
  state.mode = 'flying';
}

function finishShow() {
  const run = state.run;
  state.debrief.before = { figBest: { ...(state.career.figBest ?? {}) }, best: state.career.best[run.show.id] ?? 0 };
  state.fresh = run.crashed ? [] : bankShow(state.career, run.show.id, run.summary);
  save();
  state.debrief.pick = 0;
  state.mode = 'debrief';
}

// ---------------------------------------------------------------- input wiring

const toCanvas = (e) => {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
};
addEventListener('keydown', (e) => {
  startAudio(state.audio);
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  keyDown(state.inp, e.code, e.repeat);
});
addEventListener('keyup', (e) => keyUp(state.inp, e.code));
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  startAudio(state.audio);
  const p = toCanvas(e);
  if (state.mode !== 'flying') { if (e.button === 0) click(p); return; }
  const hit = state.regions.find((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  if (hit && e.button === 0) { state.inp.actions.push(hit.action); return; }
  mouseDown(state.inp, p.x, p.y, e.button);
});
addEventListener('mousemove', (e) => { const p = toCanvas(e); mouseMove(state.inp, p.x, p.y); });
addEventListener('mouseup', () => mouseUp(state.inp));
canvas.addEventListener('wheel', (e) => { e.preventDefault(); wheel(state.inp, e.deltaY); }, { passive: false });

function click(p) {
  const hit = state.regions.find((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  if (!hit) return;
  const a = hit.action;
  if (state.mode === 'board') {
    if (a.type === 'show') { state.ui.showIndex = a.index; state.ui.focus = 'shows'; }
    else if (a.type === 'length') state.ui.lengthIndex = a.index;
    else if (a.type === 'refit') { state.ui.focus = 'refits'; state.ui.refitIndex = a.index; if (buyRefit(state.career, refitsFor(state.career.plane)[a.index].id)) save(); }
    else if (a.type === 'plane') { state.ui.focus = 'refits'; state.ui.refitIndex = -1; state.ui.planeIndex = a.index; if (choosePlane(state.career, AIRFRAMES[a.index].id)) save(); }
    else if (a.type === 'venue') { state.ui.showIndex = ALL_SHOWS.findIndex((s) => s.venueIndex === a.index); state.ui.focus = 'shows'; }
    else if (a.type === 'fly' && isUnlocked(state.career, state.ui.showIndex)) startShow(state.ui.showIndex, state.ui.lengthIndex);
  } else if (state.mode === 'debrief') {
    if (a.type === 'pick') state.debrief.pick = a.index;
    else if (a.type === 'continue') state.mode = 'board';
  }
}

function boardKeys(actions) {
  const ui = state.ui;
  for (const a of actions) {
    const onPlanes = ui.focus === 'refits' && ui.refitIndex < 0;
    if (a === 'ArrowUp') { if (ui.focus === 'shows') ui.showIndex = Math.max(0, ui.showIndex - 1); else ui.refitIndex = Math.max(-1, ui.refitIndex - 1); }
    else if (a === 'ArrowDown') { if (ui.focus === 'shows') ui.showIndex = Math.min(ALL_SHOWS.length - 1, ui.showIndex + 1); else ui.refitIndex = Math.min(refitsFor(state.career.plane).length - 1, ui.refitIndex + 1); }
    else if (a === 'ArrowLeft') { if (onPlanes) ui.planeIndex = Math.max(0, ui.planeIndex - 1); else ui.lengthIndex = Math.max(0, ui.lengthIndex - 1); }
    else if (a === 'ArrowRight') { if (onPlanes) ui.planeIndex = Math.min(AIRFRAMES.length - 1, ui.planeIndex + 1); else ui.lengthIndex = Math.min(PROGRAMME_LENGTHS.length - 1, ui.lengthIndex + 1); }
    else if (a === 'Tab') ui.focus = ui.focus === 'shows' ? 'refits' : 'shows';
    else if (/^Digit[1-6]$/.test(a)) { const v = Number(a.slice(5)) - 1; ui.showIndex = ALL_SHOWS.findIndex((s) => s.venueIndex === v); ui.focus = 'shows'; }
    else if (a === 'confirm') {
      if (onPlanes) { if (choosePlane(state.career, AIRFRAMES[ui.planeIndex].id)) save(); }
      else if (ui.focus === 'refits') { if (buyRefit(state.career, refitsFor(state.career.plane)[ui.refitIndex].id)) save(); }
      else if (isUnlocked(state.career, ui.showIndex)) startShow(ui.showIndex, ui.lengthIndex);
    } else if (a === 'mute') setMuted(state.audio, !state.audio.muted);
  }
}

function debriefKeys(actions) {
  const n = state.run.results.length;
  for (const a of actions) {
    if (a === 'ArrowLeft' || a === 'ArrowUp') state.debrief.pick = Math.max(0, state.debrief.pick - 1);
    else if (a === 'ArrowRight' || a === 'ArrowDown') state.debrief.pick = Math.min(n - 1, state.debrief.pick + 1);
    else if (a === 'confirm' || a === 'menu') state.mode = 'board';
  }
}

// ---------------------------------------------------------------- flying

function flyStep() {
  const run = state.run;
  const actions = takeActions(state.inp);
  let choice = null;
  for (const a of actions) {
    const name = typeof a === 'string' ? a : a.type;
    if (name === 'camera') state.cam.mode = state.cam.mode === 'chase' ? 'cockpit' : 'chase';
    else if (name === 'pause') run.paused = !run.paused;
    else if (name === 'restart') { startShow(run.show.index, PROGRAMME_LENGTHS.findIndex((l) => l.id === run.lengthId)); return; }
    else if (name === 'mute') setMuted(state.audio, !state.audio.muted);
    else if (name === 'autopilot') state.autopilot = !state.autopilot;
    else if (name === 'menu') { state.mode = 'board'; return; }
    else if (name === 'choiceJ' || (a.type === 'choice' && a.key === 'J')) choice = 'J';
    else if (name === 'choiceK' || (a.type === 'choice' && a.key === 'K')) choice = 'K';
    else if ((name === 'confirm' || name === 'debrief') && run.done) { finishShow(); return; }
  }
  if (run.paused) return;
  let input;
  if (state.autopilot) {
    input = autopilotInput(run, state.apMemory);
    if (choice) input.choice = choice;
  } else {
    input = readControls(state.inp, DT, run.flight.onGround);
    input.choice = choice;
  }
  stepRun(run, input, DT);
}

/** Draw a flying frame. Exported for the shot director. */
export function renderFlying(run, scene, cam) {
  const P = projector(cam);
  drawWorld(ctx, P, scene, W, H);
  // run.hero (shot director only): draw the aircraft larger than life, smoke on its tail.
  const S = DRAW_SCALE * (run.hero ?? 1);
  drawAircraftShadow(ctx, P, run.flight, scene, S);
  const pins = [];
  const rings = [];
  let ghostAt = null;
  // The gate of the figure in hand (ahead in the turnaround, behind once entered, where the
  // smoke starts) and the next gate, dimmer.
  if (run.figure) {
    if (run.phase === 'transit' || run.phase === 'figure') {
      const g = run.figure.gate;
      const at = drawGate(ctx, P, g, '', true);
      if (at?.box) rings.push(at.box);
      const kt = g.speedWin.map((v) => Math.round(v * MS_TO_KT));
      const ft = g.altWin.map((v) => Math.round(v * M_TO_FT));
      if (at) pins.push({ at, lines: [`GATE ${run.figIndex + 1}/${run.figureIds.length} · ${run.figure.name.toUpperCase()}`, `${kt[0]}–${kt[1]} KT · ${ft[0]}–${ft[1]} FT`] });
      const me = P.project(run.flight.pos);
      const keepOff = me ? { x: me.x, y: me.y, r: 190 } : null;
      const ideal = drawIdealTrace(ctx, P, run.figure, run.phase === 'figure' ? run.progress : 0, keepOff);
      // The next gate is drawn dim; its name and windows live in the side column.
      const next = nextGatePreview(run);
      if (next) {
        const at = drawGate(ctx, P, next.gate, '', false);
        if (at?.box) rings.push(at.box);
      }
      // The rival's best line through this figure: their past run, one dashed blue line.
      const rf = run.rival?.figures[run.figIndex];
      const ghost = rf ? drawGhostTrace(ctx, P, ghostPoints(run.figure, rf), keepOff) : null;
      // The dashed cyan line and the ghost are labelled last, so the gate labels win any clash.
      if (ideal) pins.push({ at: ideal, lines: ['IDEAL LINE'], color: '#aaf0ff' });
      if (ghost) ghostAt = ghost;
    }
  }
  if (run.phase === 'approach') {
    const dir = run.landing.dir;
    const thr = { x: -dir * RUNWAY.halfLength, y: 0, z: RUNWAY.z };
    const at = P.project(thr);
    const d = Math.hypot(run.flight.pos.x - thr.x, run.flight.pos.z - thr.z);
    const glideY = Math.max(0, (run.landing.aim - run.flight.pos.x) * dir * Math.tan((3.5 * Math.PI) / 180));
    const dev = run.flight.pos.y - glideY;
    const onSlope = Math.abs(dev) < 15 ? 'ON GLIDESLOPE' : dev > 0 ? 'HIGH' : 'LOW';
    if (at) pins.push({ at, lines: [`RUNWAY ${dir > 0 ? '09' : '27'}`, `${(d / 1852).toFixed(1)} NM · ${onSlope}`] });
  }
  if (run.figure?.ribbon) drawRibbon(ctx, P, run.figure, run.ribbonCut, scene);
  const lead = leadPosition(run);
  if (lead) drawLeadAircraft(ctx, P, lead, scene, run.t);
  if (!run.noSmoke) drawSmoke(ctx, P, ribbonStrands(run.smoke, run.t, run.windVec), scene, hudPanels(run, W, H), run.smokeOn && cam.mode !== 'cockpit' ? tailPoint(run.flight, run.plane, S) : null, run.phase === 'figure' ? run.t - run.figureStart + 0.5 : 0);
  const plane = cam.mode !== 'cockpit' ? drawAircraft(ctx, P, run.flight, run.plane, scene, run.t, run.engineCut, S) : null;
  if (scene.light.night) drawNightLights(ctx, P, run.flight, run.t, cam.mode === 'cockpit');
  if (cam.mode === 'cockpit') {
    // Through the glass the world reads as bright daylight: more contrast and colour than the
    // hazy chase view, before the canopy and panel are drawn over it.
    if (!scene.light.night) {
      ctx.save();
      ctx.filter = 'contrast(1.35) saturate(1.6)';
      ctx.drawImage(ctx.canvas, 0, 0);
      ctx.restore();
    }
    drawCockpit(ctx, W, H, P, scene, run, H - PANEL_H);
  }
  const view = { pins, rings, plane, ghostAt, next: nextGateInfo(run), gateDist: distanceToGate(run), lead: Boolean(lead) };
  const hud = drawHud(ctx, run, W, H, view);
  // Layout assert: the aircraft clear of every panel, tape and label, and inside the frame.
  hudPanels(run, W, H).forEach((r, i) => registerSolid(`hud panel ${i}`, r.x, r.y, r.w, r.h));
  registerActor('aircraft', plane, W, H);
  state.aircraftBox = plane;
  state.regions = [];
  if (hud.decision && run.decision) {
    for (const b of hud.decision.buttons) state.regions.push({ x: b.x, y: b.y, w: b.w, h: b.h, action: { type: 'choice', key: b.key } });
  }
  if (state.autopilot) {
    ctx.fillStyle = 'rgba(255,194,61,0.9)';
    ctx.fillRect(W / 2 - 80, H - PANEL_H - 30, 160, 24);
    ctx.fillStyle = '#111'; ctx.font = 'bold 15px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('AUTOPILOT · O', W / 2, H - PANEL_H - 18);
  }
  if (run.done) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(W / 2 - 260, 330, 520, 110);
    ctx.fillStyle = run.crashed ? '#ff5a48' : '#ffc23d'; ctx.font = 'bold 40px Arial'; ctx.textAlign = 'center';
    ctx.fillText(run.crashed ? 'CRASH · SHOW OVER' : `${run.summary.landing.grade}`, W / 2, 372);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 18px Arial';
    ctx.fillText('ENTER OR CLICK · DEBRIEF', W / 2, 415);
    state.regions.push({ x: W / 2 - 260, y: 330, w: 520, h: 110, action: { type: 'debrief' } });
  }
}

let previewCache = { key: '', fig: null };
/** The entry gate of the figure after this one, placed the way the sequence will fly it. */
/** The next gate to fly, for the side column: the one ahead in a turnaround, else the next figure's. */
function nextGateInfo(run) {
  if (!run.figure || (run.phase !== 'transit' && run.phase !== 'figure')) return null;
  const fig = run.phase === 'transit' ? run.figure : nextGatePreview(run);
  if (!fig) return null;
  const n = run.figIndex + (run.phase === 'transit' ? 1 : 2);
  return {
    n, of: run.figureIds.length, name: fig.name.toUpperCase(),
    kt: fig.gate.speedWin.map((v) => Math.round(v * MS_TO_KT)),
    ft: fig.gate.altWin.map((v) => Math.round(v * M_TO_FT)),
  };
}

function nextGatePreview(run) {
  if (run.phase !== 'figure' || run.figIndex + 1 >= run.figureIds.length) return null;
  const key = `${run.show.id}:${run.figIndex}:${run.figureIds[run.figIndex + 1]}`;
  if (previewCache.key !== key) previewCache = { key, fig: placeFigure(run.figureIds[run.figIndex + 1], -run.figure.exitDir) };
  return previewCache.fig;
}

// ---------------------------------------------------------------- loop

function frame(ts) {
  resetFit();
  const dt = Math.min(0.1, (ts - (state.last || ts)) / 1000);
  state.last = ts;
  if (state.mode === 'flying') {
    state.acc += dt;
    let n = 0;
    while (state.acc >= DT && n < 6 && state.mode === 'flying') { flyStep(); state.acc -= DT; n++; }
  }
  if (state.mode === 'flying') {
    updateCamera(state.cam, state.run.flight, dt, state.run.t);
    renderFlying(state.run, state.scene, state.cam);
    updateAudio(state.audio, state.run, !state.run.paused);
  } else if (state.mode === 'board') {
    boardKeys(takeActions(state.inp));
    state.regions = drawCareerBoard(ctx, W, H, state.career, state.ui, currentPlane());
    updateAudio(state.audio, null, false);
  } else if (state.mode === 'debrief') {
    debriefKeys(takeActions(state.inp));
    if (state.mode === 'debrief') state.regions = drawDebrief(ctx, W, H, state.run, state.debrief, state.fresh, state.career);
  }
  requestAnimationFrame(frame);
}

function fit() {
  const s = params.has('shot') ? 1 : Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = `${W * s}px`;
  canvas.style.height = `${H * s}px`;
}
addEventListener('resize', fit);
fit();

if (params.has('shot')) {
  prepareShot(params.get('shot'), Number(params.get('seed') ?? 1), {
    state, W, H, ctx, renderFlying, startShow, drawCareerBoard, drawDebrief, currentPlane, bankShow, buyRefit, choosePlane,
  });
  const fit = fitProblems();
  const report = document.createElement('pre');
  report.id = 'fit-report';
  report.style.display = 'none';
  report.textContent = JSON.stringify(fit);
  if (state.aircraftBox) report.dataset.aircraft = JSON.stringify(state.aircraftBox);
  if (window.__prev) report.dataset.prev = JSON.stringify(window.__prev);
  document.body.appendChild(report);
  document.title = `SHOT READY · FIT ${fit.length}`;
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}

