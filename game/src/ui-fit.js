// Text that fits: every panel, card and button registers its box for the frame, and
// every label is measured against the box it sits in. A label is shrunk (down to 72% of
// its size) to stay inside its box; if it still spills out of its box, or runs into a box
// it does not belong to (a button beside it), the frame records an overflow problem.
// The shot director publishes the problems, and tools/overflow-check.mjs fails on any.

let boxes = [];
let problems = [];
let banners = [];
let texts = [];
let actors = [];
let solids = [];
const PAD = 3;

/** Start a new frame: forget last frame's boxes and problems. */
export function resetFit() {
  boxes = [];
  problems = [];
  banners = [];
  texts = [];
  actors = [];
  solids = [];
}

/** The aircraft (or another actor) on screen: no panel, tape, label or banner may touch it,
 *  and no part of it may run off the frame. */
export function registerActor(name, box, W, H) {
  if (!box) return;
  actors.push({ name, ...box });
  if (box.x < 0 || box.y < 0 || box.x + box.w > W || box.y + box.h > H) problems.push({ text: name, box: 'screen', why: 'is cut by the frame edge', over: 0 });
}

/** A layout or staging check that failed outside the text fitting (shots publish it). */
export function addProblem(p) {
  problems.push(p);
}

/** A HUD panel or tape that has no text box of its own (tapes, heading ribbon, gauge strip). */
export function registerSolid(name, x, y, w, h) {
  solids.push({ name, x, y, w, h });
}

/**
 * A banner (the gold callout) drawn over the scene: nothing may sit under it. Every box
 * and every label of the frame that overlaps a banner is an overflow problem.
 */
export function registerBanner(name, x, y, w, h) {
  banners.push({ name, x, y, w, h });
}

/** A panel, card or button the text inside it must stay within. */
export function registerBox(name, x, y, w, h) {
  boxes.push({ name, x, y, w, h });
}

const inside = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

/** The smallest registered box that holds a point. */
function containerAt(x, y) {
  let best = null;
  for (const b of boxes) if (inside(b, x, y) && (!best || b.w * b.h < best.w * best.h)) best = b;
  return best;
}

function bounds(ctx, s, x, y, size, align) {
  const w = ctx.measureText(s).width;
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  return { x: x0, y: y - size * 0.55, w, h: size * 1.1 };
}

/**
 * Draw `s` at (x, y) (textBaseline middle) in its container, shrinking it to fit.
 * `font(size)` builds the font string. Returns the size used.
 */
export function fitText(ctx, s, x, y, size, align, font) {
  s = String(s);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.font = font(size);
  const box = containerAt(x, y);
  let used = size;
  if (box) {
    let room = align === 'center' ? 2 * Math.min(x - box.x, box.x + box.w - x) - 2 * PAD
      : align === 'right' ? x - box.x - PAD : box.x + box.w - x - PAD;
    // A sibling box on the same row (a badge, a button) ends the room on that side.
    for (const o of boxes) {
      if (o === box || inside(o, x, y) || o.y > y + size * 0.5 || o.y + o.h < y - size * 0.5) continue;
      if (align === 'left' && o.x > x) room = Math.min(room, o.x - x - PAD);
      if (align === 'right' && o.x + o.w < x) room = Math.min(room, x - o.x - o.w - PAD);
    }
    let w = ctx.measureText(s).width;
    while (w > room && used > size * 0.72) {
      used -= 0.5;
      ctx.font = font(used);
      w = ctx.measureText(s).width;
    }
    const b = bounds(ctx, s, x, y, used, align);
    if (b.x < box.x || b.x + b.w > box.x + box.w + 0.5) problems.push({ text: s, box: box.name, why: 'spills out of its box', over: Math.round(Math.max(box.x - b.x, b.x + b.w - box.x - box.w)) });
    for (const o of boxes) {
      if (o === box || inside(o, x, y) || !overlaps(b, o)) continue;
      problems.push({ text: s, box: box.name, why: `runs into ${o.name}`, over: 0 });
    }
  } else {
    const b = bounds(ctx, s, x, y, used, align);
    if (b.x < 0 || b.x + b.w > ctx.canvas.width) problems.push({ text: s, box: 'screen', why: 'off the screen edge', over: 0 });
  }
  texts.push({ text: s, b: bounds(ctx, s, x, y, used, align) });
  ctx.fillText(s, x, y);
  return used;
}

/** This frame's problems, with anything under a banner added. */
export function fitProblems() {
  const out = problems.slice();
  for (const a of actors) {
    for (const o of [...boxes, ...solids, ...banners]) if (overlaps(a, o)) out.push({ text: a.name, box: o.name, why: 'touches the aircraft', over: 0 });
  }
  for (const ban of banners) {
    for (const o of boxes) if (overlaps(o, ban)) out.push({ text: o.name, box: ban.name, why: 'sits under the banner', over: 0 });
    for (const t of texts) if (overlaps(t.b, ban)) out.push({ text: t.text, box: ban.name, why: 'sits under the banner', over: 0 });
  }
  return out;
}
