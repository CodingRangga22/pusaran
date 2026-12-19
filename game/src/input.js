// Keyboard and mouse, each enough on its own. Keys ramp the stick smoothly; a mouse drag
// flies the stick, the wheel sets the throttle, right-click toggles smoke.
// Pure state in, controls out, so the keyboard check can drive it without a browser.

import { clamp } from './vector-math.js';

export const KEYS = {
  pitchDown: ['KeyW', 'ArrowUp'],
  pitchUp: ['KeyS', 'ArrowDown'],
  rollLeft: ['KeyA', 'ArrowLeft'],
  rollRight: ['KeyD', 'ArrowRight'],
  yawLeft: ['KeyQ'],
  yawRight: ['KeyE'],
  throttleUp: ['ShiftLeft', 'ShiftRight'],
  throttleDown: ['ControlLeft', 'ControlRight'],
  smoke: ['KeyX'],
  flaps: ['Space'],
  trim: ['KeyT'],
  camera: ['KeyC'],
  pause: ['KeyP'],
  restart: ['KeyR'],
  mute: ['KeyM'],
  autopilot: ['KeyO'],
  choiceK: ['KeyK'],
  choiceJ: ['KeyJ'],
  menu: ['Escape'],
  confirm: ['Enter', 'NumpadEnter'],
};

const has = (set, list) => list.some((k) => set.has(k));

export function createInput() {
  return {
    keys: new Set(),
    stick: { pitch: 0, roll: 0, yaw: 0 },
    throttle: 0.72,
    smoke: false,
    flaps: false,
    trim: true, // auto-trim holds 1 g with the stick centred
    mouse: { down: false, x0: 0, y0: 0, x: 0, y: 0 },
    actions: [], // one-shot: camera, pause, restart, mute, autopilot, menu, confirm, J, K, arrows
  };
}

/** A key went down. Toggles and one-shot actions happen here; held keys are read each step. */
export function keyDown(inp, code, repeat = false) {
  if (repeat) return;
  inp.keys.add(code);
  if (KEYS.smoke.includes(code)) inp.smoke = !inp.smoke;
  if (KEYS.flaps.includes(code)) inp.flaps = !inp.flaps;
  if (KEYS.trim.includes(code)) inp.trim = !inp.trim;
  for (const name of ['camera', 'pause', 'restart', 'mute', 'autopilot', 'menu', 'confirm', 'choiceJ', 'choiceK']) {
    if (KEYS[name].includes(code)) inp.actions.push(name);
  }
  if (code.startsWith('Arrow') || code === 'Tab' || /^Digit[1-9]$/.test(code)) inp.actions.push(code);
}

export function keyUp(inp, code) {
  inp.keys.delete(code);
}

export function mouseDown(inp, x, y, button) {
  if (button === 2) { inp.smoke = !inp.smoke; return; }
  inp.mouse = { down: true, x0: x, y0: y, x, y };
}
export function mouseMove(inp, x, y) { inp.mouse.x = x; inp.mouse.y = y; }
export function mouseUp(inp) { inp.mouse.down = false; }
export function wheel(inp, deltaY) { inp.throttle = clamp(inp.throttle - Math.sign(deltaY) * 0.06, 0, 1); }

/** Take and clear the one-shot actions. */
export function takeActions(inp) {
  const a = inp.actions;
  inp.actions = [];
  return a;
}

function ramp(cur, target, dt) {
  const rate = target === 0 ? 7 : Math.sign(target) !== Math.sign(cur) && cur !== 0 ? 9 : 3.2;
  const d = target - cur;
  return cur + clamp(d, -rate * dt, rate * dt);
}

/**
 * Controls for this step. `choice` reports a J/K decision pressed since the last step
 * (it is also kept in actions for menus; flying code consumes it here).
 */
export function readControls(inp, dt, onGround = false) {
  const k = inp.keys;
  const t = { pitch: 0, roll: 0, yaw: 0 };
  if (has(k, KEYS.pitchUp)) t.pitch += 1;
  if (has(k, KEYS.pitchDown)) t.pitch -= 1;
  if (has(k, KEYS.rollRight)) t.roll += 1;
  if (has(k, KEYS.rollLeft)) t.roll -= 1;
  if (has(k, KEYS.yawRight)) t.yaw += 1;
  if (has(k, KEYS.yawLeft)) t.yaw -= 1;
  inp.stick.pitch = ramp(inp.stick.pitch, t.pitch, dt);
  inp.stick.roll = ramp(inp.stick.roll, t.roll, dt);
  inp.stick.yaw = ramp(inp.stick.yaw, t.yaw, dt);
  if (has(k, KEYS.throttleUp)) inp.throttle = clamp(inp.throttle + 0.55 * dt, 0, 1);
  if (has(k, KEYS.throttleDown)) inp.throttle = clamp(inp.throttle - 0.55 * dt, 0, 1);
  let { pitch, roll, yaw } = inp.stick;
  if (inp.mouse.down) {
    // Drag from where the button went down; a small dead zone, then a gentle curve so
    // small drags give fine corrections and a full drag still gives full rate.
    const soft = (d, span) => { const t = clamp(Math.abs(d) - 6, 0, span) / span; return Math.sign(d) * t * (0.35 + 0.65 * t); };
    pitch = soft(inp.mouse.y - inp.mouse.y0, 220);
    roll = soft(inp.mouse.x - inp.mouse.x0, 260);
  }
  const brake = onGround && has(k, KEYS.flaps);
  return { controls: { pitch, roll, yaw, throttle: inp.throttle, flaps: inp.flaps ? 1 : 0, trim: inp.trim ? 1 : 0, brake: brake || (onGround && inp.flaps) }, smoke: inp.smoke };
}
