// The screens around the flying: the career board (venue, shows with medals, the
// programme with every figure's ideal trace, the hangar and refits) and the debrief
// (your smoke against the ideal, judges' marks, what cost points, landing, credits).
// Each draw returns the clickable regions so the mouse can drive every screen.

import { AIRFRAMES } from './aircraft.js';
import { MEDALS, REFITS, isUnlocked, medalCount } from './career.js';
import { FIGURES, FIGURE_IDS, placeFigure } from './figure-trace.js';
import { JUDGE_NAMES } from './figure-score.js';
import { ALL_SHOWS, LIGHTS, PROGRAMME_LENGTHS, VENUES, programmeFigures } from './shows.js';
import { drawTraceOverlay } from './render-hud.js';
import { clamp } from './vector-math.js';

const GOLD = '#ffc23d';
const FONT = 'Arial, sans-serif';

function text(ctx, s, x, y, size, color = '#fff', align = 'left', weight = 'bold') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function card(ctx, x, y, w, h, hot = false) {
  ctx.fillStyle = hot ? 'rgba(255,194,61,0.16)' : 'rgba(10,16,24,0.78)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = hot ? GOLD : 'rgba(255,214,140,0.3)';
  ctx.lineWidth = hot ? 3 : 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function backdrop(ctx, W, H, light) {
  const L = LIGHTS[light] ?? LIGHTS.evening;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, L.sky[0]);
  g.addColorStop(0.55, L.sky[1]);
  g.addColorStop(0.78, L.sky[2]);
  g.addColorStop(0.8, L.sea);
  g.addColorStop(1, '#1d2d3c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Volcano silhouette and a painted smoke loop behind the boards.
  ctx.fillStyle = 'rgba(70,70,90,0.55)';
  ctx.beginPath();
  ctx.moveTo(760, H * 0.79); ctx.lineTo(960, H * 0.5); ctx.lineTo(985, H * 0.505); ctx.lineTo(1010, H * 0.5); ctx.lineTo(1240, H * 0.79); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 26; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(330, 330, 190, 0.2, Math.PI * 1.9); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, W, H);
}

/** A figure's ideal trace as a small icon. */
export function figureIcon(ctx, id, x, y, w, h, color = '#8fe8ff') {
  const fig = placeFigure(id, 1);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const p of fig.points) { u0 = Math.min(u0, p.u + p.w * 0.4); u1 = Math.max(u1, p.u + p.w * 0.4); v0 = Math.min(v0, p.v); v1 = Math.max(v1, p.v); }
  const s = Math.min(w / (u1 - u0), h / Math.max(v1 - v0, 60)) * 0.9;
  const ox = x + w / 2 - ((u0 + u1) / 2) * s, oy = y + h / 2 + ((v0 + v1) / 2) * s;
  ctx.strokeStyle = color; ctx.lineWidth = 2.4; ctx.lineJoin = 'round';
  ctx.beginPath();
  fig.points.forEach((p, i) => { const px = ox + (p.u + p.w * 0.4) * s, py = oy - p.v * s; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
  ctx.stroke();
  const e = fig.points[fig.points.length - 1];
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(ox + fig.points[0].u * s, oy - fig.points[0].v * s, 3, 0, Math.PI * 2); ctx.fill();
  void e;
}

function medalIcon(ctx, x, y, r, won, label) {
  ctx.fillStyle = won ? '#e8b331' : 'rgba(255,255,255,0.12)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = won ? '#fff1b8' : 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, label, x, y + 1, r * 0.95, won ? '#3a2600' : 'rgba(255,255,255,0.5)', 'center');
}

function planeProfile(ctx, x, y, s, paint) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = paint.base;
  ctx.beginPath();
  ctx.moveTo(-60, -4); ctx.quadraticCurveTo(-20, -14, 30, -12); ctx.lineTo(52, -8); ctx.lineTo(58, 0); ctx.lineTo(52, 6); ctx.quadraticCurveTo(0, 10, -60, 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = paint.stripe;
  ctx.fillRect(-50, -3, 92, 4);
  ctx.fillStyle = paint.trim;
  ctx.beginPath(); ctx.moveTo(-62, -2); ctx.lineTo(-70, -26); ctx.lineTo(-56, -26); ctx.lineTo(-46, -6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = paint.canopy;
  ctx.beginPath(); ctx.ellipse(8, -14, 14, 7, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = paint.trim;
  ctx.fillRect(-12, 4, 34, 4);
  ctx.strokeStyle = '#222'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(18, 6); ctx.lineTo(24, 20); ctx.stroke();
  ctx.fillStyle = paint.stripe;
  ctx.beginPath(); ctx.ellipse(24, 21, 8, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(60,60,60,0.35)';
  ctx.beginPath(); ctx.ellipse(60, 0, 3, 22, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Career board. `ui` = {showIndex, lengthIndex, focus:'shows'|'refits', refitIndex}. */
export function drawCareerBoard(ctx, W, H, career, ui, plane) {
  const regions = [];
  const sel = ALL_SHOWS[ui.showIndex];
  backdrop(ctx, W, H, sel.light);
  // Title with the real counts.
  text(ctx, 'PUSARAN', 28, 46, 60, GOLD);
  text(ctx, 'FLY THE FIGURE · THE SMOKE YOU LEAVE IS THE ONLY SCORE', 330, 36, 20, '#fff');
  const nMedals = ALL_SHOWS.length * MEDALS.length;
  text(ctx, `${VENUES.length} VENUE · ${ALL_SHOWS.length} SHOWS · ${FIGURE_IDS.length} FIGURES · ${AIRFRAMES.length} AIRCRAFT · ${REFITS.length} REFITS · ${nMedals} MEDALS · ${PROGRAMME_LENGTHS.length} PROGRAMME LENGTHS`, 330, 62, 15, '#cfe3ee');
  // Shows column.
  const venue = sel.venue;
  text(ctx, `VENUE · ${venue.name}`, 28, 110, 22, '#fff');
  text(ctx, venue.place, 28, 134, 14, '#cfd9e0', 'left', 'normal');
  ALL_SHOWS.forEach((s, i) => {
    const y = 152 + i * 122;
    const open = isUnlocked(career, i);
    const hot = i === ui.showIndex;
    card(ctx, 20, y, 400, 112, hot);
    text(ctx, `SHOW ${i + 1}`, 34, y + 22, 24, hot ? GOLD : '#fff');
    text(ctx, s.kind, 140, y + 22, 18, hot ? GOLD : '#cfd9e0');
    text(ctx, s.name.toUpperCase(), 34, y + 50, 17, '#fff');
    text(ctx, `${s.figures.length} FIGURES · WIND ${s.wind.kt} KT · ${s.light.toUpperCase()}`, 34, y + 74, 14, '#cfd9e0', 'left', 'normal');
    const best = career.best[s.id];
    text(ctx, open ? (best ? `BEST ${best}` : 'NOT FLOWN') : 'LOCKED · FLY THE SHOW ABOVE', 34, y + 96, 14, open ? '#9fe3b0' : '#ff9c8f');
    const won = career.medals[s.id] ?? [];
    MEDALS.forEach((m, k) => medalIcon(ctx, 300 + k * 38, y + 32, 15, won.includes(m.id), m.label[0]));
    text(ctx, 'MEDALS', 338, y + 62, 11, '#9fb0ba', 'center');
    regions.push({ x: 20, y, w: 400, h: 112, action: { type: 'show', index: i } });
  });
  // Programme column.
  const px = 440, pw = 430;
  card(ctx, px, 92, pw, 588);
  text(ctx, `PROGRAMME · SHOW ${ui.showIndex + 1}`, px + 16, 116, 22, GOLD);
  PROGRAMME_LENGTHS.forEach((l, i) => {
    const bx = px + 16 + i * 136, hot = i === ui.lengthIndex;
    card(ctx, bx, 136, 128, 34, hot);
    text(ctx, l.label, bx + 64, 153, 14, hot ? GOLD : '#cfd9e0', 'center');
    regions.push({ x: bx, y: 136, w: 128, h: 34, action: { type: 'length', index: i } });
  });
  const ids = programmeFigures(sel, PROGRAMME_LENGTHS[ui.lengthIndex].id);
  const cols = 2, cw = (pw - 40) / cols, rh = ids.length > 8 ? 52 : 62;
  ids.forEach((id, i) => {
    const cx = px + 16 + (i % cols) * (cw + 8), cy = 182 + Math.floor(i / cols) * (rh + 6);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(cx, cy, cw, rh);
    figureIcon(ctx, id, cx + 4, cy + 4, 70, rh - 8);
    text(ctx, `${i + 1}. ${FIGURES[id].name.toUpperCase()}`, cx + 80, cy + rh / 2 - 9, 13, '#fff');
    text(ctx, `K ${FIGURES[id].k}`, cx + 80, cy + rh / 2 + 11, 13, GOLD);
  });
  const dy = 182 + Math.ceil(ids.length / cols) * (rh + 6) + 8;
  text(ctx, 'DECISIONS IN THIS SHOW', px + 16, dy + 8, 14, GOLD);
  const asked = (sel.decisions ?? []).filter((d) => d.at < ids.length);
  if (!asked.length) text(ctx, 'NONE IN THIS PROGRAMME LENGTH', px + 16, dy + 30, 13, '#9fb0ba', 'left', 'normal');
  asked.forEach((d, i) => {
    const what = d.kind === 'gust' ? `GUST ${d.kt} KT · PUSH OR RESET` : d.kind === 'oil' ? 'SMOKE OIL SHORT · PAINT OR SAVE' : `FATIGUE · FLY OR SUBSTITUTE ${FIGURES[d.swapTo].name.toUpperCase()}`;
    text(ctx, `BEFORE FIGURE ${d.at + 1}: ${what}`, px + 16, dy + 30 + i * 20, 13, '#dfe8ee', 'left', 'normal');
  });
  // Hangar column.
  const hx = 890, hw = 370;
  card(ctx, hx, 92, hw, 588);
  text(ctx, 'HANGAR', hx + 16, 116, 22, GOLD);
  planeProfile(ctx, hx + hw / 2, 170, 2.2, plane.paint);
  text(ctx, plane.name, hx + 16, 222, 18, '#fff');
  const stat = (label, v, y) => { text(ctx, label, hx + 16, y, 13, '#cfd9e0'); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(hx + 140, y - 5, 200, 10); ctx.fillStyle = GOLD; ctx.fillRect(hx + 140, y - 5, 200 * clamp(v, 0, 1), 10); };
  stat('POWER', plane.staticThrust / 5500, 246);
  stat('ROLL RATE', plane.rollRate / 4.5, 266);
  stat('SMOKE TANK', plane.smokeCapacity / 50, 286);
  stat('FUEL', plane.fuelCapacity / 160, 306);
  text(ctx, `REFITS · ${career.refits.length}/${REFITS.length} FITTED`, hx + 16, 336, 16, GOLD);
  REFITS.forEach((r, i) => {
    const y = 352 + i * 44;
    const owned = career.refits.includes(r.id);
    const hot = ui.focus === 'refits' && ui.refitIndex === i;
    card(ctx, hx + 12, y, hw - 24, 40, hot);
    text(ctx, r.group, hx + 22, y + 13, 11, '#9fb0ba');
    text(ctx, r.name, hx + 22, y + 29, 14, '#fff');
    text(ctx, owned ? 'FITTED ✓' : `${r.cost} CR`, hx + hw - 22, y + 20, 14, owned ? '#9fe3b0' : career.credits >= r.cost ? GOLD : '#ff9c8f', 'right');
    regions.push({ x: hx + 12, y, w: hw - 24, h: 40, action: { type: 'refit', index: i } });
  });
  // Footer.
  card(ctx, 20, 700, 1240, 84);
  text(ctx, `CREDITS ${career.credits} CR`, 40, 728, 24, GOLD);
  text(ctx, `MEDALS ${medalCount(career)}/${nMedals} · SHOWS FLOWN ${career.flown}`, 40, 760, 16, '#fff');
  text(ctx, '↑↓ SHOW · ←→ LENGTH · TAB HANGAR · ENTER FLY / BUY · MOUSE: CLICK ANYTHING', 420, 742, 15, '#cfd9e0');
  const open = isUnlocked(career, ui.showIndex);
  card(ctx, 1040, 712, 206, 60, open);
  text(ctx, open ? `FLY SHOW ${ui.showIndex + 1} ▶` : 'LOCKED', 1143, 742, 22, open ? GOLD : '#ff9c8f', 'center');
  regions.push({ x: 1040, y: 712, w: 206, h: 60, action: { type: 'fly' } });
  return regions;
}

/** Debrief after a show. `ui.pick` = which figure's trace is shown large. */
export function drawDebrief(ctx, W, H, run, ui, freshMedals) {
  const regions = [];
  backdrop(ctx, W, H, run.show.light);
  const s = run.summary;
  text(ctx, `DEBRIEF · SHOW ${run.show.index + 1} · ${run.show.name.toUpperCase()}`, 28, 40, 28, '#fff');
  text(ctx, run.crashed ? 'CRASHED · NO CREDITS' : `TOTAL ${s.total} PTS · +${s.credits} CR`, 28, 80, 34, run.crashed ? '#ff5a48' : GOLD);
  const res = run.results;
  const pick = clamp(ui.pick, 0, Math.max(0, res.length - 1));
  const r = res[pick];
  // Big overlay of the picked figure.
  card(ctx, 20, 110, 720, 520);
  if (r) {
    text(ctx, `${pick + 1}. ${r.name.toUpperCase()}`, 36, 136, 26, GOLD);
    text(ctx, 'IDEAL', 470, 136, 16, '#8fe8ff');
    text(ctx, '— YOUR SMOKE', 530, 136, 16, '#fff');
    if (r.ideal && !r.missed) drawTraceOverlay(ctx, r, 36, 156, 450, 330);
    else text(ctx, 'NO TRACE: GATE NEVER FLOWN', 260, 320, 22, '#ff9c8f', 'center');
    text(ctx, r.final.toFixed(1), 612, 230, 86, r.voided ? '#ff5a48' : GOLD, 'center');
    text(ctx, r.verdict, 612, 290, 24, '#fff', 'center');
    text(ctx, `+${r.points} PTS · K ${r.k}`, 612, 324, 18, '#cfd9e0', 'center');
    text(ctx, 'WHAT COST POINTS', 500, 370, 15, GOLD);
    (r.losses.length ? r.losses : [{ what: 'NOTHING', pts: 0, detail: 'clean figure' }]).slice(0, 5).forEach((l, i) => {
      text(ctx, `−${l.pts.toFixed(1)}`, 500, 396 + i * 24, 15, '#ff9c8f');
      text(ctx, l.detail.toUpperCase(), 548, 396 + i * 24, 12, '#fff', 'left', 'normal');
    });
    text(ctx, "JUDGES' MARKS", 36, 512, 15, GOLD);
    JUDGE_NAMES.forEach((n, i) => {
      const x = 36 + i * 88;
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(x, 526, 80, 88);
      text(ctx, n, x + 40, 546, 14, '#9fb0ba', 'center');
      text(ctx, r.marks[i].toFixed(1), x + 40, 588, 34, '#fff', 'center');
    });
    text(ctx, '← → FIGURE · ENTER CONTINUE', 500, 600, 14, '#cfd9e0');
  } else {
    // Nothing flown: say what happened instead of leaving an empty card.
    text(ctx, 'NO FIGURE FLOWN', 380, 300, 40, '#ff9c8f', 'center');
    text(ctx, s.crashed ? 'The show ended before the first entry gate.' : 'The programme ended before the first entry gate.', 380, 346, 18, '#fff', 'center', 'normal');
    text(ctx, 'Fly the run-in to the gold ring, inside its speed window.', 380, 376, 16, '#cfd9e0', 'center', 'normal');
    text(ctx, 'ENTER CONTINUE · R IN FLIGHT RESTARTS THE SHOW', 380, 600, 14, '#cfd9e0', 'center');
  }
  // Table of every figure.
  card(ctx, 760, 110, 500, 400);
  text(ctx, 'FIGURES', 776, 134, 20, GOLD);
  res.forEach((x, i) => {
    const y = 160 + i * 30;
    const hot = i === pick;
    if (hot) { ctx.fillStyle = 'rgba(255,194,61,0.18)'; ctx.fillRect(764, y - 13, 492, 28); }
    text(ctx, `${i + 1}. ${x.name.toUpperCase()}`, 776, y, 15, '#fff');
    text(ctx, x.verdict, 1010, y, 13, x.voided || x.missed ? '#ff9c8f' : '#cfd9e0');
    text(ctx, x.final.toFixed(1), 1150, y, 16, GOLD, 'right');
    text(ctx, `+${x.points}`, 1244, y, 15, '#fff', 'right');
    regions.push({ x: 764, y: y - 13, w: 492, h: 28, action: { type: 'pick', index: i } });
  });
  run.figureIds.slice(res.length).forEach((id, j) => {
    const y = 160 + (res.length + j) * 30;
    text(ctx, `${res.length + j + 1}. ${FIGURES[id].name.toUpperCase()}`, 776, y, 15, '#7d8a92');
    text(ctx, 'NOT FLOWN', 1010, y, 13, '#7d8a92');
    text(ctx, '+0', 1244, y, 15, '#7d8a92', 'right');
  });
  // Landing and totals.
  card(ctx, 760, 520, 500, 160);
  const L = s.landing;
  text(ctx, `LANDING · ${L.grade} ${L.score.toFixed(1)}`, 776, 544, 20, L.grade === 'CRASH' ? '#ff5a48' : GOLD);
  L.lines.slice(0, 5).forEach((l, i) => text(ctx, l, 776, 570 + i * 21, 13, '#fff', 'left', 'normal'));
  text(ctx, `FIGURES ${s.figurePoints}`, 1244, 570, 14, '#fff', 'right');
  text(ctx, `SEQUENCE BONUS +${s.bonus}`, 1244, 592, 14, s.bonus ? '#9fe3b0' : '#ff9c8f', 'right');
  text(ctx, `LANDING +${s.landingPts}`, 1244, 614, 14, '#fff', 'right');
  // Medals won.
  card(ctx, 20, 644, 720, 140);
  text(ctx, 'MEDALS', 36, 668, 18, GOLD);
  MEDALS.forEach((m, i) => {
    const got = m.test(s);
    medalIcon(ctx, 60 + i * 230, 720, 24, got, m.label[0]);
    text(ctx, m.label, 92 + i * 230, 712, 15, got ? '#fff' : '#9fb0ba');
    text(ctx, got ? (freshMedals.includes(m.id) ? 'NEW!' : 'WON') : 'MISSED', 92 + i * 230, 734, 13, got ? '#9fe3b0' : '#ff9c8f');
  });
  card(ctx, 1040, 700, 220, 70, true);
  text(ctx, 'CONTINUE ▶', 1150, 735, 22, GOLD, 'center');
  regions.push({ x: 1040, y: 700, w: 220, h: 70, action: { type: 'continue' } });
  return regions;
}
