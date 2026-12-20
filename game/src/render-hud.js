// The flying HUD: speed tape, altitude tape and heading ribbon with big numbers, the
// show card and figure objectives, judges' marks, fuel / smoke oil / damage, the box
// map, wind and crab, the stall margin, event banners, the decision box, the radio,
// and world-pinned labels. The instrument strip itself is drawn by panel.js.

import { BOX, toShow, RUNWAY } from './display-box.js';
import { BINGO_FRACTION, fuelFraction, oilFraction, smokeSecondsLeft } from './fuel-smoke.js';
import { PARTS } from './damage.js';
import { JUDGE_NAMES } from './figure-score.js';
import { bankAngle, pitchAngle, stallMargin } from './flight-model.js';
import { drawPanel } from './panel.js';
import { crabAngle } from './wind.js';
import { DEG, M_TO_FT, MS_TO_KT, clamp, headingOf, length } from './vector-math.js';
import { fitText, registerBanner, registerBox } from './ui-fit.js';
import { rivalGap } from './rival.js';
import { disciplineGrade } from './discipline.js';

// HUD white is a touch below pure white: the freshest smoke at the tail stays the brightest
// thing on screen, so the eye goes to the aircraft and its ribbon first.
const PAPER = '#eef0f2';

export const PANEL_H = 136;
const GOLD = '#ffc23d';
const INK = 'rgba(26,18,12,0.76)'; // warm dark umber, the same ink as the boards
const FONT = 'Arial, sans-serif';

function text(ctx, s, x, y, size, color = PAPER, align = 'left', weight = 'bold') {
  ctx.fillStyle = color;
  return fitText(ctx, s, x, y, size, align, (px) => `${weight} ${px}px ${FONT}`);
}

function outlined(ctx, s, x, y, size, color, align = 'center') {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size * 0.14);
  ctx.strokeStyle = 'rgba(20,12,4,0.85)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function panelBox(ctx, x, y, w, h, title, name = title ?? 'panel') {
  registerBox(name, x, y, w, h);
  ctx.fillStyle = INK;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,214,140,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (title) {
    ctx.fillStyle = 'rgba(255,194,61,0.16)';
    ctx.fillRect(x, y, w, 22);
    text(ctx, title, x + 8, y + 11.5, 13, GOLD);
  }
}

function bar(ctx, x, y, w, h, frac, color, back = 'rgba(255,255,255,0.12)') {
  ctx.fillStyle = back;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
}

/** Instrument readings shared by the HUD and the panel. */
export function hudReadings(run) {
  const f = run.flight;
  const kt = f.airspeed * MS_TO_KT;
  const engine = run.damage.health.engine;
  return {
    kt,
    ft: f.pos.y * M_TO_FT,
    fpm: f.vel.y * M_TO_FT * 60,
    heading: headingOf(f.fwd),
    pitch: pitchAngle(f) / DEG,
    bank: bankAngle(f) / DEG,
    g: f.gLoad,
    peakG: run.damage.peakG,
    rpm: run.use.fuel > 0 ? 700 + 2000 * f.throttle * engine + Math.min(kt, 200) * 1.5 : 0,
    fuel: fuelFraction(run.use),
    oil: oilFraction(run.use),
    bingo: BINGO_FRACTION,
    oilTemp: 62 + 38 * f.throttle + 55 * (1 - engine) + Math.max(0, 60 - kt) * 0.12,
    trim: clamp(f.alpha * 3, -1, 1),
    strip: run.strip ?? null,
  };
}

// ---------------------------------------------------------------- tapes and ribbon

function speedTape(ctx, x, y, w, h, kt, gateWin) {
  ctx.fillStyle = 'rgba(8,12,18,0.55)';
  ctx.fillRect(x, y, w, h);
  const mid = y + h / 2;
  const pxPer = 3.2;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (gateWin) {
    const a = mid - (gateWin[1] * MS_TO_KT - kt) * pxPer, b = mid - (gateWin[0] * MS_TO_KT - kt) * pxPer;
    ctx.fillStyle = 'rgba(80,220,120,0.35)';
    ctx.fillRect(x + w - 12, a, 12, b - a);
  }
  ctx.fillStyle = 'rgba(200,55,45,0.5)';
  ctx.fillRect(x + w - 6, mid - (56 - kt) * pxPer, 6, 400);
  for (let v = Math.floor((kt - 60) / 10) * 10; v <= kt + 60; v += 5) {
    const yy = mid - (v - kt) * pxPer;
    ctx.strokeStyle = '#e9f1f6'; ctx.lineWidth = v % 10 === 0 ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x + w - (v % 10 === 0 ? 18 : 10), yy); ctx.lineTo(x + w, yy); ctx.stroke();
    // Only labels inside the tape window are drawn (the clip would hide the rest anyway).
    if (v % 20 === 0 && v >= 0 && yy > y + 6 && yy < y + h - 6) text(ctx, String(v), x + w - 22, yy, 16, '#e9f1f6', 'right');
  }
  ctx.restore();
  ctx.fillStyle = '#0b1117';
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 6, mid - 22); ctx.lineTo(x + w - 4, mid - 22); ctx.lineTo(x + w + 8, mid); ctx.lineTo(x + w - 4, mid + 22); ctx.lineTo(x - 6, mid + 22); ctx.closePath();
  ctx.fill(); ctx.stroke();
  text(ctx, String(Math.round(kt)), x + w / 2 + 1, mid + 1, 32, PAPER, 'center');
  ctx.fillStyle = 'rgba(10,12,16,0.72)'; ctx.fillRect(x, y - 24, w, 22);
  text(ctx, 'KT', x + w / 2, y - 12, 16, GOLD, 'center');
}

function altTape(ctx, x, y, w, h, ft, gateAlt) {
  ctx.fillStyle = 'rgba(8,12,18,0.55)';
  ctx.fillRect(x, y, w, h);
  const mid = y + h / 2;
  const pxPer = 0.32;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const deck = BOX.hardDeck * M_TO_FT;
  const deckY = mid - (deck - ft) * pxPer;
  ctx.fillStyle = 'rgba(200,55,45,0.55)';
  ctx.fillRect(x, deckY, 10, 600);
  if (gateAlt) {
    const a = mid - (gateAlt[1] * M_TO_FT - ft) * pxPer, b = mid - (gateAlt[0] * M_TO_FT - ft) * pxPer;
    ctx.fillStyle = 'rgba(80,220,120,0.35)';
    ctx.fillRect(x, a, 12, b - a);
  }
  for (let v = Math.floor((ft - 600) / 50) * 50; v <= ft + 600; v += 50) {
    const yy = mid - (v - ft) * pxPer;
    ctx.strokeStyle = '#e9f1f6'; ctx.lineWidth = v % 100 === 0 ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + (v % 100 === 0 ? 18 : 10), yy); ctx.stroke();
    if (v % 200 === 0 && v >= 0 && yy > y + 6 && yy < y + h - 6) text(ctx, String(v), x + 22, yy, 16, '#e9f1f6', 'left');
  }
  ctx.restore();
  ctx.fillStyle = '#0b1117';
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + w + 6, mid - 22); ctx.lineTo(x + 4, mid - 22); ctx.lineTo(x - 8, mid); ctx.lineTo(x + 4, mid + 22); ctx.lineTo(x + w + 6, mid + 22); ctx.closePath();
  ctx.fill(); ctx.stroke();
  text(ctx, String(Math.round(ft)), x + w / 2 + 2, mid + 1, 30, PAPER, 'center');
  ctx.fillStyle = 'rgba(10,12,16,0.72)'; ctx.fillRect(x, y - 24, w, 22);
  text(ctx, 'ALT FT', x + w / 2, y - 12, 16, GOLD, 'center');
}

function headingRibbon(ctx, cx, y, w, hdg, inset = false) {
  const x0 = cx - w / 2;
  ctx.fillStyle = 'rgba(8,12,18,0.55)';
  ctx.fillRect(x0, y, w, 40);
  const pxPer = 4;
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y, w, 40); ctx.clip();
  for (let d = Math.floor((hdg - 60) / 5) * 5; d <= hdg + 60; d += 5) {
    const xx = cx + (d - hdg) * pxPer;
    const dd = ((d % 360) + 360) % 360;
    ctx.strokeStyle = '#e9f1f6'; ctx.lineWidth = dd % 10 === 0 ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(xx, y + 40); ctx.lineTo(xx, y + 40 - (dd % 10 === 0 ? 12 : 6)); ctx.stroke();
    if (dd % 30 === 0) text(ctx, dd === 0 ? 'N' : dd === 90 ? 'E' : dd === 180 ? 'S' : dd === 270 ? 'W' : String(dd).padStart(3, '0'), xx, y + 15, 15, dd % 90 === 0 ? GOLD : '#e9f1f6', 'center');
  }
  ctx.restore();
  ctx.fillStyle = '#0b1117';
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2;
  // Under the ribbon, or set into it when the rule band takes the row below.
  const ry = inset ? y + 3 : y + 38;
  ctx.fillRect(cx - 38, ry, 76, 34);
  ctx.strokeRect(cx - 38, ry, 76, 34);
  text(ctx, String(Math.round(hdg) % 360).padStart(3, '0') + '°', cx, ry + 18, 26, PAPER, 'center');
}

/** The game's rule, full width under the heading ribbon, in one line of plain words. */
export const RULE_LINES = ['FLY THE FIGURE · THE SMOKE YOU LEAVE IS THE ONLY SCORE'];
function ruleBand(ctx, W, y, h) {
  ctx.fillStyle = 'rgba(26,18,12,0.92)';
  ctx.fillRect(0, y, W, h);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, y, W, 2); ctx.fillRect(0, y + h - 2, W, 2);
  registerBox('rule band', 0, y, W, h);
  text(ctx, RULE_LINES[0], W / 2, y + h / 2 + 1, 28, GOLD, 'center');
}

/**
 * Where every HUD block sits. Two narrow columns (COL_W, about 14% of the frame each) so
 * the world fills the middle: left the programme, rival and discipline; right the judges
 * and fuel / smoke oil. With `run.ruleBand` the heading ribbon tucks up, the rule band takes
 * the row under it and both columns move down.
 */
export const COL_W = 172;
const COL_X = 8;
const ROW_H = 22;
const JUDGES_H = 94;
const RES_H = 98;
function hudLayout(run, W, H) {
  const band = Boolean(run.ruleBand);
  const top = band ? 80 : 0;
  const colW = COL_W, lx = COL_X, rx = W - COL_W - COL_X;
  const oh = 26 + run.figureIds.length * ROW_H + 26;
  const progY = 12 + top;
  const ry = progY + oh + 8;
  const dy = ry + (run.rival ? RIVAL_H + 8 : 0);
  return {
    band, top, colW, lx, rx, oh,
    ribbonY: band ? 4 : 8, bandY: 48, bandH: 38,
    progY, rivalY: ry, discY: dy, radioY: dy + DISC_H + 8,
    judgesY: 12 + top, resY: 12 + top + JUDGES_H + 8,
    // The speed and altitude tapes stand just inside the columns, over the world.
    speedX: lx + colW + 14, altX: W - (lx + colW + 14) - 84,
  };
}

// ---------------------------------------------------------------- columns

/** The show and its programme in one panel: a tick and the credits earned per figure. */
function objectives(ctx, run, x, y, w) {
  const n = run.figureIds.length;
  const h = 26 + n * ROW_H + 26;
  const s = run.show;
  panelBox(ctx, x, y, w, h, `SHOW ${s.inVenue + 1}/${s.venue.shows.length} · ${s.kind}`, 'programme');
  run.figureIds.forEach((id, i) => {
    const yy = y + 36 + i * ROW_H;
    const r = run.results[i];
    const current = i === run.figIndex && !run.done;
    if (current) { ctx.fillStyle = 'rgba(255,194,61,0.2)'; ctx.fillRect(x + 2, yy - 10, w - 4, ROW_H - 2); }
    ctx.strokeStyle = r ? (r.voided || r.missed ? '#ff6b5b' : '#7be08f') : current ? GOLD : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 7, yy - 7, 14, 14);
    if (r && !r.voided && !r.missed) { ctx.beginPath(); ctx.moveTo(x + 10, yy); ctx.lineTo(x + 13.5, yy + 4); ctx.lineTo(x + 19, yy - 5); ctx.stroke(); }
    if (r && (r.voided || r.missed)) { ctx.beginPath(); ctx.moveTo(x + 10, yy - 4); ctx.lineTo(x + 18, yy + 4); ctx.moveTo(x + 18, yy - 4); ctx.lineTo(x + 10, yy + 4); ctx.stroke(); }
    // The credits column first, so the name knows where it has to stop.
    const tag = r ? `+${r.points}` : current && run.phase === 'figure' ? 'NOW' : current ? 'NEXT' : `K${kOf(run, i)}`;
    ctx.font = `bold 13px ${FONT}`;
    const tw = ctx.measureText(tag).width;
    registerBox(`credits ${i}`, x + w - 8 - tw - 2, yy - 8, tw + 4, 16);
    if (r) text(ctx, tag, x + w - 8, yy, 13, r.points > 0 ? GOLD : '#ff8a7a', 'right');
    else text(ctx, tag, x + w - 8, yy, current ? 12 : 12, current ? GOLD : '#8fa2ad', 'right');
    const name = (r?.name ?? (current && run.figure ? run.figure.name : nameOf(run, i))).toUpperCase();
    text(ctx, name, x + 27, yy, 13, current ? PAPER : r ? '#dfe8ee' : '#aab6bf');
  });
  const total = run.results.reduce((a, r) => a + r.points, 0);
  const good = run.results.filter((r) => !r.voided && !r.missed && r.final >= 5).length;
  text(ctx, `GOALS ${good}/${n} · ${total} CR`, x + 8, y + h - 13, 13, '#9fe3b0');
  return h;
}

let FIG = null;
export function setFigureTable(table) { FIG = table; }
const nameOf = (run, i) => FIG?.[run.figureIds[i]]?.name ?? run.figureIds[i];
const kOf = (run, i) => FIG?.[run.figureIds[i]]?.k ?? '';

/** Five judges' marks in a row, the score they make under them. */
function judgesRow(ctx, run, x, y, w) {
  // Mid-figure the judges mark the trace so far; otherwise the last figure flown.
  const live = run.phase === 'figure' && run.live;
  panelBox(ctx, x, y, w, JUDGES_H, live ? 'JUDGES · SO FAR' : 'JUDGES · LAST', 'judges');
  const last = live || run.results[run.results.length - 1];
  const cw = (w - 12) / 5;
  JUDGE_NAMES.forEach((name, i) => {
    const xx = x + 6 + i * cw;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(xx + 1, y + 26, cw - 2, 36);
    text(ctx, name, xx + cw / 2, y + 34, 9, '#9fb0ba', 'center');
    text(ctx, last ? last.marks[i].toFixed(1) : '–', xx + cw / 2, y + 51, 15, PAPER, 'center');
  });
  ctx.fillStyle = 'rgba(255,194,61,0.25)';
  ctx.fillRect(x + 6, y + 66, w - 12, 22);
  text(ctx, 'SCORE', x + 12, y + 77.5, 12, GOLD);
  text(ctx, last ? last.final.toFixed(1) : '–', x + w - 12, y + 77.5, 19, GOLD, 'right');
}

/** Fuel and smoke oil, the two tanks a show is flown on, and the weakest part of the airframe. */
function resources(ctx, run, x, y, w) {
  panelBox(ctx, x, y, w, RES_H, 'FUEL · SMOKE OIL', 'tanks');
  const fuel = fuelFraction(run.use), oil = oilFraction(run.use);
  text(ctx, `FUEL ${Math.round(fuel * 100)}%`, x + 8, y + 34, 14, PAPER);
  text(ctx, `BINGO ${Math.round(BINGO_FRACTION * 100)}`, x + w - 8, y + 34, 11, '#ff9c8f', 'right');
  bar(ctx, x + 8, y + 43, w - 16, 6, fuel, fuel <= BINGO_FRACTION ? '#ff5a48' : '#6fd38a');
  ctx.fillStyle = '#ff5a48'; ctx.fillRect(x + 8 + (w - 16) * BINGO_FRACTION, y + 40, 2, 12);
  text(ctx, `SMOKE OIL ${Math.round(oil * 100)}%`, x + 8, y + 60, 14, PAPER);
  text(ctx, `${Math.round(smokeSecondsLeft(run.use))} S`, x + w - 8, y + 60, 11, '#bfe6ff', 'right');
  bar(ctx, x + 8, y + 69, w - 16, 6, oil, oil < 0.25 ? '#ffb13b' : '#9fd8ff');
  let worst = PARTS[0];
  for (const p of PARTS) if (run.damage.health[p.id] < run.damage.health[worst.id]) worst = p;
  const hv = run.damage.health[worst.id];
  text(ctx, hv > 0.995 ? 'AIRFRAME' : worst.label, x + 8, y + 87, 11, '#dfe8ee');
  bar(ctx, x + 80, y + 83, w - 124, 7, hv, hv > 0.75 ? '#6fd38a' : hv > 0.5 ? '#ffc23d' : '#ff5a48');
  text(ctx, `${Math.round(hv * 100)}%`, x + w - 8, y + 87, 11, PAPER, 'right');
}

/**
 * Wind, crab, g and the stall margin on a tag along the top of the gauge strip (the right
 * twin of the panel-lights tag), so the columns stay narrow.
 */
export const WIND_TAG = { w: 360, h: 22 };
function windTag(ctx, run, W, y) {
  const { w, h } = WIND_TAG;
  const x = W - w - 8, ty = y - h;
  ctx.fillStyle = 'rgba(26,18,12,0.88)';
  ctx.fillRect(x, ty, w, h);
  ctx.strokeStyle = 'rgba(255,214,140,0.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, ty + 0.5, w - 1, h - 1);
  registerBox('wind tag', x, ty, w, h);
  const wv = run.windVec;
  const kt = length(wv) * MS_TO_KT;
  const from = (headingOf(wv) + 180) % 360;
  const crab = crabAngle(run.flight.fwd, run.flight.vel);
  ctx.save();
  ctx.translate(x + 16, ty + h / 2);
  ctx.rotate(-Math.atan2(wv.z, wv.x));
  ctx.strokeStyle = '#bfe6ff'; ctx.fillStyle = '#bfe6ff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(5, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(3, -4); ctx.lineTo(3, 4); ctx.closePath(); ctx.fill();
  ctx.restore();
  text(ctx, `WIND ${Math.round(kt)} KT ${String(Math.round(from)).padStart(3, '0')}° · CRAB ${crab >= 0 ? 'R' : 'L'}${Math.abs(crab).toFixed(0)}°`, x + 30, ty + h / 2 + 1, 12, PAPER);
  const sm = stallMargin(run.flight);
  text(ctx, 'STALL', x + 236, ty + h / 2 + 1, 10, '#9fb0ba');
  bar(ctx, x + 270, ty + 7, w - 280, 8, sm, sm > 0.35 ? '#6fd38a' : sm > 0.15 ? '#ffc23d' : '#ff5a48');
}

// ---------------------------------------------------------------- centre

/** The visible callout and its banner rectangle, or null. */
function calloutBanner(run, W) {
  const list = run.callouts;
  if (!list.length) return null;
  const c = list[list.length - 1];
  const age = run.t - c.t;
  const alpha = clamp(Math.min(age * 6, (c.life - age) * 2), 0, 1);
  if (alpha <= 0) return null;
  if (run.ruleBand) return { c, alpha, x: W / 2 - 230, y: 92, w: 460, h: c.sub ? 80 : 56, ty: 118, size: 40, sub: 18 };
  return { c, alpha, x: W / 2 - 330, y: 128 - 34, w: 660, h: c.sub ? 92 : 68, ty: 128, size: 48, sub: 20 };
}

function callouts(ctx, run, W) {
  const ban = calloutBanner(run, W);
  if (!ban) return;
  const { c, alpha } = ban;
  ctx.save();
  ctx.globalAlpha = alpha;
  const color = c.tone === 'red' ? '#ff5a48' : c.tone === 'amber' ? '#ffb13b' : GOLD;
  const y = ban.ty;
  // A solid plate with a gold rule, not a translucent smear over the sky.
  ctx.fillStyle = 'rgba(26,18,12,0.9)';
  ctx.fillRect(ban.x, ban.y, ban.w, ban.h);
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  ctx.strokeRect(ban.x + 1, ban.y + 1, ban.w - 2, ban.h - 2);
  registerBanner('callout banner', ban.x, ban.y, ban.w, ban.h);
  outlined(ctx, c.text, W / 2, y, ban.size, color);
  if (c.sub) outlined(ctx, c.sub, W / 2, y + ban.size * 0.83, ban.sub, PAPER);
  ctx.restore();
}

function decisionBox(ctx, run, W, H) {
  const d = run.decision;
  if (!d) return;
  const w = 476, h = 156, x = W / 2 - w / 2, y = H - PANEL_H - h - 6;
  ctx.fillStyle = 'rgba(26,18,12,0.9)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);
  registerBox('decision box', x, y, w, h);
  text(ctx, d.title, x + 16, y + 24, 26, '#ff8a5a');
  text(ctx, `${Math.max(0, Math.ceil(d.deadline - run.t))} S`, x + w - 16, y + 24, 22, '#ff5a48', 'right');
  text(ctx, d.body, x + 16, y + 50, 14, '#e7ddd0', 'left', 'normal');
  const buttons = [];
  d.options.forEach((o, i) => {
    const bx = x + 12 + i * (w / 2 - 6), by = y + 64, bw = w / 2 - 18, bh = 80;
    buttons.push({ x: bx, y: by, w: bw, h: bh, key: o.key });
    registerBox(`button ${o.key}`, bx, by, bw, bh);
    ctx.fillStyle = i === 0 ? 'rgba(255,194,61,0.2)' : 'rgba(255,255,255,0.08)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = i === 0 ? GOLD : '#9fb0ba'; ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = i === 0 ? GOLD : '#dfe8ee';
    ctx.fillRect(bx + 8, by + 10, 36, 36);
    text(ctx, o.key, bx + 26, by + 29, 24, '#111', 'center');
    text(ctx, o.label, bx + 54, by + 24, 20, PAPER);
    wrap(ctx, o.note, bx + 10, by + 58, bw - 16, 12, 2);
  });
  return { x, y, w, h, buttons };
}

export const RIVAL_H = 58;
const DISC_H = 58;
const RADIO_H = 74;

/**
 * THROTTLE & TURN DISCIPLINE: the live percentage for the figure being flown (the last
 * figure's between figures), its grade and pay multiplier; throttle setting under it.
 */
function disciplineBox(ctx, run, x, y, w) {
  const f = run.flight;
  panelBox(ctx, x, y, w, DISC_H, null, 'discipline');
  const live = run.phase === 'figure' && run.disc;
  const last = [...run.results].reverse().find((r) => r.discipline)?.discipline;
  const pct = live ? run.disc.pct : last?.pct;
  text(ctx, 'THROTTLE & TURN DISCIPLINE', x + 7, y + 11, 10, GOLD, 'left', 'bold');
  if (pct != null) {
    const g = disciplineGrade(pct);
    const col = g.grade === 'A' ? '#6fd38a' : g.grade === 'B' ? '#bfe6ff' : g.grade === 'C' ? '#ffc23d' : '#ff8a7a';
    text(ctx, `${pct}%`, x + 7, y + 31, 20, PAPER, 'left', 'bold');
    ctx.fillStyle = col; ctx.fillRect(x + 62, y + 21, 22, 20);
    text(ctx, g.grade, x + 73, y + 31.5, 15, '#111', 'center', 'bold');
    text(ctx, `×${g.mult.toFixed(1)}`, x + 90, y + 31, 15, col, 'left', 'bold');
    text(ctx, live ? 'LIVE' : 'LAST', x + w - 7, y + 31, 10, '#9fb0ba', 'right');
  } else {
    text(ctx, 'HOLD POWER AND BANK', x + 7, y + 31, 12, '#b8c4cc');
  }
  const status = [run.engineCut ? 'ENGINE OFF' : '', f.flaps > 0 ? 'FLAPS' : '', run.trimOn && !run.engineCut ? 'TRIM' : ''].filter(Boolean).join(' · ');
  text(ctx, `THR ${Math.round(f.throttle * 100)}%`, x + 7, y + 49, 11, PAPER);
  bar(ctx, x + 60, y + 45, 50, 7, f.throttle, '#ffc23d');
  text(ctx, status || `${Math.round(hudReadings(run).rpm / 10) * 10} RPM`, x + w - 7, y + 49, 11, status ? '#bfe6ff' : '#b8c4cc', 'right');
}

/** The rival display pilot: portrait, name and the live gap after the figures flown so far. */
function rivalBox(ctx, run, x, y, w) {
  const rv = run.rival;
  const g = rivalGap(run);
  if (!rv || !g) return 0;
  panelBox(ctx, x, y, w, RIVAL_H, null, 'rival');
  const R = 20, px = x + 26, py = y + RIVAL_H / 2;
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(R / 26, R / 26);
  ctx.translate(-px, -py);
  ctx.beginPath(); ctx.arc(px, py, 26, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#3b2a3e'; ctx.fillRect(px - 26, py - 26, 52, 52);
  // Shoulders in a flying suit with the team scarf, face, leather helmet, goggles up.
  ctx.fillStyle = '#5a6b4a'; ctx.beginPath(); ctx.ellipse(px, py + 27, 22, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = rv.scarf; ctx.beginPath(); ctx.ellipse(px, py + 17, 11, 5, 0, 0, Math.PI * 2); ctx.fill();
  if (rv.long) { ctx.fillStyle = rv.hair; ctx.beginPath(); ctx.ellipse(px, py + 6, 15, 14, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = rv.skin; ctx.beginPath(); ctx.ellipse(px, py + 2, 11, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6b4127'; ctx.beginPath(); ctx.ellipse(px, py - 6, 13, 10, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(px - 13, py - 6, 4, 12); ctx.fillRect(px + 9, py - 6, 4, 12);
  ctx.fillStyle = '#9fd3e6'; ctx.strokeStyle = '#2a1d15'; ctx.lineWidth = 1.5;
  for (const dx of [-5, 5]) { ctx.beginPath(); ctx.arc(px + dx, py - 9, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = '#1b1410'; ctx.fillRect(px - 5, py + 1, 2, 2); ctx.fillRect(px + 3, py + 1, 2, 2);
  ctx.restore();
  ctx.strokeStyle = rv.scarf; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, R, 0, Math.PI * 2); ctx.stroke();
  const tx = x + 52;
  text(ctx, `RIVAL · ${rv.name}`, tx, y + 12, 12, '#ff9ad5');
  const tone = g.n === 0 ? PAPER : g.gap > 0 ? '#9fe3b0' : g.gap < 0 ? '#ff9c8f' : GOLD;
  const gapLine = g.n === 0 ? `BEST ${rv.total}` : g.gap > 0 ? `AHEAD +${g.gap}` : g.gap < 0 ? `BEHIND −${-g.gap}` : 'LEVEL';
  text(ctx, gapLine, tx, y + 30, 15, tone);
  const rf = run.figure && (run.phase === 'figure' || run.phase === 'transit') ? rv.figures[run.figIndex] : null;
  if (rf) {
    // The ghost's own label: a dashed blue swatch, the rival's mark for this figure.
    ctx.save();
    ctx.setLineDash([6, 4]); ctx.strokeStyle = 'rgba(120,170,255,0.95)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(tx, y + 47); ctx.lineTo(tx + 18, y + 47); ctx.stroke();
    ctx.restore();
    // run.rivalNoMark (cover): name the line without the rival's mark.
    text(ctx, run.rivalNoMark ? 'BEST LINE' : `BEST ${rf.final.toFixed(1)}`, tx + 23, y + 47, 11, '#9cc2ff');
  } else {
    text(ctx, `BEST RUN ${rv.total}`, tx, y + 47, 11, '#b8c4cc', 'left', 'bold');
  }
  return RIVAL_H;
}

function radioBox(ctx, run, x, y, w) {
  const r = run.radio;
  if (!r || run.t - r.t > 9) return;
  panelBox(ctx, x, y, w, RADIO_H, null, 'radio');
  // Portrait: the air boss in her headset.
  const px = x + 22, py = y + 24;
  ctx.save();
  ctx.translate(px, py); ctx.scale(0.62, 0.62); ctx.translate(-px, -py);
  ctx.fillStyle = '#2d4a5e'; ctx.beginPath(); ctx.arc(px, py, 27, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c98e64'; ctx.beginPath(); ctx.ellipse(px, py + 3, 13, 16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d1712'; ctx.beginPath(); ctx.ellipse(px, py - 9, 15, 10, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(px - 15, py - 9, 5, 18);
  ctx.strokeStyle = '#e9e4d8'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(px, py - 2, 17, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  ctx.fillStyle = '#e9e4d8'; ctx.fillRect(px - 20, py - 4, 6, 10); ctx.fillRect(px + 14, py - 4, 6, 10);
  ctx.strokeStyle = '#e9e4d8'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px - 16, py + 6); ctx.quadraticCurveTo(px - 12, py + 18, px - 3, py + 16); ctx.stroke();
  ctx.restore();
  text(ctx, r.who, x + 44, y + 16, 11, GOLD);
  wrap(ctx, `“${r.line}”`, x + 8, y + 44, w - 16, 11, 3);
}

function wrap(ctx, s, x, y, w, size, maxLines) {
  ctx.font = `normal ${size}px ${FONT}`;
  const words = s.split(' ');
  let line = '', n = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > w && line) {
      text(ctx, line, x, y + n * (size + 3), size, PAPER, 'left', 'normal');
      line = word;
      n++;
      if (n >= maxLines) return;
    } else line = test;
  }
  if (line) text(ctx, line, x, y + n * (size + 3), size, PAPER, 'left', 'normal');
}

/** A small card with the last figure's traces overlaid, for a few seconds after it ends. */
function verdictCardVisible(run) {
  const last = run.results[run.results.length - 1];
  if (!last || run.phase === 'figure' || !last.ideal || last.missed) return false;
  return run.t - (run.lastResultAt ?? -99) <= 7;
}

function verdictCard(ctx, run, W) {
  if (!verdictCardVisible(run)) return;
  const last = run.results[run.results.length - 1];
  const w = 300, h = 170, x = W / 2 - w / 2, y = 196;
  panelBox(ctx, x, y, w, h, `${last.name.toUpperCase()} · YOUR SMOKE VS IDEAL`);
  drawTraceOverlay(ctx, last, x + 10, y + 28, 170, h - 36);
  text(ctx, last.final.toFixed(1), x + w - 62, y + 58, 34, GOLD, 'center');
  text(ctx, last.verdict, x + w - 62, y + 86, 13, PAPER, 'center');
  last.losses.slice(0, 2).forEach((l, i) => text(ctx, `−${l.pts.toFixed(1)} ${l.what}`, x + 192, y + 116 + i * 20, 12, '#ff9c8f'));
}

/** Ideal (dotted cyan) and flown smoke (white) in the figure's vertical plane. */
export function drawTraceOverlay(ctx, res, x, y, w, h) {
  const pts = [...res.ideal, ...res.flown];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const p of pts) { u0 = Math.min(u0, p.u); u1 = Math.max(u1, p.u); v0 = Math.min(v0, p.v); v1 = Math.max(v1, p.v); }
  const s = Math.min(w / Math.max(u1 - u0, 1), h / Math.max(v1 - v0, 1)) * 0.92;
  const ox = x + w / 2 - ((u0 + u1) / 2) * s, oy = y + h / 2 + ((v0 + v1) / 2) * s;
  ctx.fillStyle = 'rgba(20,30,40,0.6)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,90,72,0.7)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
  const deckY = oy - BOX.hardDeck * s;
  if (deckY < y + h) { ctx.beginPath(); ctx.moveTo(x, deckY); ctx.lineTo(x + w, deckY); ctx.stroke(); }
  ctx.setLineDash([]);
  ctx.fillStyle = '#8fe8ff';
  for (let i = 0; i < res.ideal.length; i += 2) {
    const p = res.ideal[i];
    ctx.beginPath(); ctx.arc(ox + p.u * s, oy - p.v * s, Math.max(1.4, w / 160), 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(238,240,242,0.95)';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2.5, w / 55);
  let pen = false;
  ctx.beginPath();
  for (const p of res.flown) {
    if (!p.smoke) { pen = false; continue; }
    if (!pen) { ctx.moveTo(ox + p.u * s, oy - p.v * s); pen = true; } else ctx.lineTo(ox + p.u * s, oy - p.v * s);
  }
  ctx.stroke();
}

/** World-pinned label with a leader line. */
export function pinLabel(ctx, at, lines, color = GOLD, W = ctx.canvas.width, banner = null, placed = [], avoid = [], lanes = { side: 292, tapes: 420 }) {
  if (!at) return;
  ctx.font = `bold 15px ${FONT}`;
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16;
  const h = lines.length * 19 + 8;
  // Keep the label in the clear middle of the screen: off the side columns and the tapes,
  // and never under the callout banner (it drops below the banner instead).
  const xFor = (yy, want = at.x) => {
    const nearTapes = yy - h < 570 && yy > 180;
    return clamp(want, (nearTapes ? lanes.tapes : lanes.side) + w / 2, W - (nearTapes ? lanes.tapes : lanes.side) - w / 2);
  };
  const overlaps = (xx, yy, r) => xx - w / 2 < r.x + r.w + 6 && xx + w / 2 > r.x - 6 && yy - h < r.y + r.h + 6 && yy > r.y - 6;
  const underBanner = (yy) => banner && yy - h < banner.y + banner.h + 4 && yy > banner.y - 4;
  const clear = (xx, yy) => yy - h >= 96 && yy <= 580 && !underBanner(yy) && !placed.some((r) => overlaps(xx, yy, r)) && !avoid.some((r) => overlaps(xx, yy, r));
  // Candidates: above the anchor (the usual place), then beside any ring it would cross,
  // then below. A label is never drawn over a ring's stroke or another label: it moves or
  // is left out.
  const cands = [[at.x, at.y - 30]];
  for (const r of avoid) {
    cands.push([at.x, r.y - 10], [r.x + r.w + 12 + w / 2, at.y + h / 2], [r.x - 12 - w / 2, at.y + h / 2], [at.x, r.y + r.h + 10 + h]);
  }
  cands.push([at.x, at.y + 30 + h]);
  if (banner) cands.push([at.x, banner.y + banner.h + 8 + h]);
  let spot = null;
  for (const [cx, cy] of cands) {
    const yy = clamp(cy, 96 + h, 580);
    const xx = xFor(yy, cx);
    if (clear(xx, yy)) { spot = [xx, yy]; break; }
  }
  if (!spot) return;
  const [x, y] = spot;
  placed.push({ x: x - w / 2, y: y - h, w, h });
  // The leader runs from a dot on the thing labelled to the nearest edge of the plate.
  const ex = clamp(at.x, x - w / 2, x + w / 2), ey = clamp(at.y, y - h, y);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(20,14,10,0.7)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(at.x, at.y); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(at.x, at.y); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(at.x, at.y, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(26,18,12,0.92)';
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.strokeStyle = color; ctx.lineWidth = 1.5;
  ctx.strokeRect(x - w / 2, y - h, w, h);
  registerBox(`pin ${lines[0]}`, x - w / 2, y - h, w, h);
  lines.forEach((l, i) => text(ctx, l, x, y - h + 14 + i * 19, 15, i === 0 ? color : PAPER, 'center'));
}

/** The HUD's panels as rectangles (the same layout drawHud uses), for clipping the smoke. */
export function hudPanels(run, W, H) {
  const L = hudLayout(run, W, H);
  const { colW, lx, rx, oh } = L;
  if (run.hudMin) {
    return [{ x: W / 2 - 210, y: L.ribbonY, w: 420, h: 40 }, { x: W / 2 - 38, y: 46, w: 76, h: 34 },
      { x: L.speedX - 6, y: 186, w: 98, h: 326 }, { x: L.altX - 8, y: 186, w: 98, h: 326 }, { x: 0, y: H - PANEL_H, w: W, h: PANEL_H }];
  }
  const rects = [
    { x: lx, y: L.progY, w: colW, h: oh },
    { x: rx, y: L.judgesY, w: colW, h: JUDGES_H }, { x: rx, y: L.resY, w: colW, h: RES_H },
    { x: W / 2 - 210, y: L.ribbonY, w: 420, h: 40 }, { x: W / 2 - 38, y: L.band ? L.ribbonY + 3 : 46, w: 76, h: 34 },
    { x: L.speedX - 6, y: 186, w: 98, h: 326 }, { x: L.altX - 8, y: 186, w: 98, h: 326 }, { x: L.altX, y: 522, w: 84, h: 26 },
    { x: 0, y: H - PANEL_H, w: W, h: PANEL_H }, { x: W - WIND_TAG.w - 8, y: H - PANEL_H - WIND_TAG.h, w: WIND_TAG.w, h: WIND_TAG.h },
  ];
  if (L.band) rects.push({ x: 0, y: L.bandY, w: W, h: L.bandH });
  const ban = calloutBanner(run, W);
  if (ban) rects.push({ x: ban.x, y: ban.y, w: ban.w, h: ban.h });
  if (run.rival) rects.push({ x: lx, y: L.rivalY, w: colW, h: RIVAL_H });
  rects.push({ x: lx, y: L.discY, w: colW, h: DISC_H });
  if (run.radio && run.t - run.radio.t <= 9) rects.push({ x: lx, y: L.radioY, w: colW, h: RADIO_H });
  return rects;
}

/** The whole flying HUD. `view` = {pins: [...]} from the world pass. */
export function drawHud(ctx, run, W, H, view) {
  const r = hudReadings(run);
  const gate = run.figure && run.phase === 'transit' ? run.figure.gate : null;
  const card = verdictCardVisible(run) ? { x0: W / 2 - 160, x1: W / 2 + 160, y0: 186, y1: 376 } : null;
  const banner = calloutBanner(run, W);
  const placed = [];
  const L = hudLayout(run, W, H);
  // The rival's ghost line is labelled in the rival panel; a leader runs from there to the
  // line, drawn before the tapes so it passes behind them.
  // A ghost point hidden under the decision box gets no leader.
  const under = run.decision && view.ghostAt && Math.abs(view.ghostAt.x - W / 2) < 244 && view.ghostAt.y > H - PANEL_H - 168;
  if (view.ghostAt && run.rival && !under && !run.hudMin) {
    const lx0 = L.lx + L.colW, ly = L.rivalY + 47;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(10,24,52,0.6)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(lx0, ly); ctx.lineTo(view.ghostAt.x, view.ghostAt.y); ctx.stroke();
    ctx.strokeStyle = '#9cc2ff'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(lx0, ly); ctx.lineTo(view.ghostAt.x, view.ghostAt.y); ctx.stroke();
    ctx.fillStyle = '#9cc2ff';
    ctx.beginPath(); ctx.arc(view.ghostAt.x, view.ghostAt.y, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  const lanes = { side: L.lx + L.colW + 8, tapes: L.speedX + 92 };
  for (const p of view.pins) {
    // A pin label never sits on the verdict card: the card wins for its few seconds.
    if (card && p.at && p.at.x + 120 > card.x0 && p.at.x - 120 < card.x1 && p.at.y > card.y0 && p.at.y - 80 < card.y1) continue;
    const keep = [...(view.rings ?? []), ...(view.plane ? [view.plane] : [])];
    if (run.ruleBand) keep.push({ x: 0, y: 0, w: W, h: 88 });
    pinLabel(ctx, p.at, p.lines, p.color, W, banner, placed, keep, lanes);
  }
  headingRibbon(ctx, W / 2, L.ribbonY, 420, r.heading, L.band);
  if (L.band) ruleBand(ctx, W, L.bandY, L.bandH);
  speedTape(ctx, L.speedX, 210, 78, 300, r.kt, gate?.speedWin);
  altTape(ctx, L.altX, 210, 84, 300, r.ft, gate?.altWin);
  // Smoke status under the altitude tape (throttle and flaps live in the left column).
  ctx.fillStyle = run.smokeOn ? 'rgba(238,240,242,0.92)' : 'rgba(0,0,0,0.5)';
  ctx.fillRect(L.altX, 522, 84, 26);
  registerBox('smoke status', L.altX, 522, 84, 26);
  text(ctx, run.smokeOn ? 'SMOKE ON' : 'SMOKE OFF', L.altX + 42, 535, 14, run.smokeOn ? '#111' : '#cfd9e0', 'center');
  // Phase line under the heading ribbon.
  const phase = run.phase === 'figure' ? `SCORING FIGURE ${run.figIndex + 1}/${run.figureIds.length} · ${run.figure.name.toUpperCase()} · SMOKE ${run.smokeOn ? 'ON' : 'OFF'}` : run.phase === 'transit' ? `TURNAROUND · GATE ${run.figIndex + 1}/${run.figureIds.length} · ${run.figure.name.toUpperCase()} IN ${Math.round(view.gateDist ?? 0)} M · SMOKE ${run.smokeOn ? 'ON' : 'OFF'}` : run.phase === 'approach' ? 'LANDING · RUNWAY ' + (run.landing?.dir > 0 ? '09' : '27') : run.phase.toUpperCase();
  if (!run.decision) {
    // On a plate, so it reads over smoke and sky alike.
    ctx.font = `bold 15px ${FONT}`;
    const pw = Math.min(ctx.measureText(phase).width + 24, 560);
    ctx.fillStyle = 'rgba(26,18,12,0.7)';
    ctx.fillRect(W / 2 - pw / 2 - 40, H - PANEL_H - 26, pw, 23);
    registerBox('status line', W / 2 - pw / 2 - 40, H - PANEL_H - 26, pw, 23);
    text(ctx, phase, W / 2 - 40, H - PANEL_H - 14, 15, '#dfe8ee', 'center');
  }

  const { colW, lx, rx } = L;
  // run.hudMin (the cockpit shot): flight instruments only, the canopy clear at both sides.
  if (!run.hudMin) {
    objectives(ctx, run, lx, L.progY, colW);
    rivalBox(ctx, run, lx, L.rivalY, colW);
    disciplineBox(ctx, run, lx, L.discY, colW);
    radioBox(ctx, run, lx, L.radioY, colW);
    judgesRow(ctx, run, rx, L.judgesY, colW);
    resources(ctx, run, rx, L.resY, colW);
  }
  verdictCard(ctx, run, W);
  callouts(ctx, run, W);
  const dbox = decisionBox(ctx, run, W, H);
  drawPanel(ctx, 0, H - PANEL_H, W, PANEL_H, r);
  if (!run.hudMin && !run.decision) windTag(ctx, run, W, H - PANEL_H);
  if (run.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H - PANEL_H);
    outlined(ctx, 'PAUSED', W / 2, H / 2 - 40, 64, PAPER);
    outlined(ctx, 'P RESUME · R RESTART · M MUTE · C CAMERA', W / 2, H / 2 + 10, 20, GOLD);
  }
  return { decision: dbox };
}
