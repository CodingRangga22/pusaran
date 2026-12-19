// The screens around the flying: the career board (six venues, the selected venue's four
// shows with medals, the programme with every figure's drawn icon, the hangar with the
// four aircraft drawn from their 3D models and each one's six refits) and the debrief
// (your smoke against the ideal, judges' marks, what cost points, per-figure deltas
// against your best, medal progress, landing, credits). Each draw returns the clickable
// regions so the mouse can drive every screen; every card registers for the fit check.

import { AIRFRAMES, tunedAirframe } from './aircraft.js';
import { MEDALS, REFITS, fittedRefits, isUnlocked, medalCount, refitsFor } from './career.js';
import { FIGURES, FIGURE_IDS, placeFigure } from './figure-trace.js';
import { JUDGE_NAMES } from './figure-score.js';
import { ALL_SHOWS, PROGRAMME_LENGTHS, SPECIALS, VENUES, programmeFigures, showLight } from './shows.js';
import { drawTraceOverlay } from './render-hud.js';
import { drawAircraftPortrait } from './render-aircraft.js';
import { fitText, registerBox } from './ui-fit.js';
import { clamp } from './vector-math.js';

const GOLD = '#ffc23d';
const FONT = 'Arial, sans-serif';
const INK = 'rgba(26,18,12,0.8)';

function text(ctx, s, x, y, size, color = '#fff', align = 'left', weight = 'bold') {
  ctx.fillStyle = color;
  return fitText(ctx, s, x, y, size, align, (px) => `${weight} ${px}px ${FONT}`);
}

function card(ctx, x, y, w, h, hot = false, name = 'card') {
  registerBox(name, x, y, w, h);
  ctx.fillStyle = hot ? 'rgba(255,194,61,0.18)' : INK;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = hot ? GOLD : 'rgba(255,214,140,0.3)';
  ctx.lineWidth = hot ? 3 : 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

/** The venue's own sky, sea and skyline behind the boards. */
function backdrop(ctx, W, H, show) {
  const L = showLight(show);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, L.sky[0]);
  g.addColorStop(0.55, L.sky[1]);
  g.addColorStop(0.78, L.sky[2]);
  g.addColorStop(0.8, L.sea);
  g.addColorStop(1, '#1d2420');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const T = show.venue.terrain;
  ctx.fillStyle = 'rgba(60,52,60,0.5)';
  ctx.beginPath();
  ctx.moveTo(0, H * 0.79);
  for (let x = 0; x <= W; x += 20) ctx.lineTo(x, H * 0.79 - 18 * T.hills * (1.2 + Math.sin(x / 90) + 0.5 * Math.sin(x / 37)));
  ctx.lineTo(W, H * 0.79); ctx.closePath(); ctx.fill();
  if (T.volcanoAz != null) {
    ctx.beginPath();
    ctx.moveTo(760, H * 0.79); ctx.lineTo(960, H * 0.5); ctx.lineTo(985, H * 0.505); ctx.lineTo(1010, H * 0.5); ctx.lineTo(1240, H * 0.79); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 26; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(330, 330, 190, 0.2, Math.PI * 1.9); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- figure icons

/** A tiny side-view aircraft glyph, `mode` 'upright' | 'inverted' | 'knife'. */
function planeGlyph(ctx, x, y, s, angle, mode, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (mode === 'inverted') ctx.scale(1, -1);
  ctx.fillStyle = color;
  if (mode === 'knife') {
    // Seen from behind on its side: wings vertical, fin horizontal.
    ctx.fillRect(-s * 0.12, -s, s * 0.24, s * 2);
    ctx.beginPath(); ctx.arc(0, 0, s * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(0, -s * 0.08, s * 0.7, s * 0.16);
  } else {
    ctx.beginPath();
    ctx.ellipse(0, 0, s, s * 0.24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-s * 0.8, 0); ctx.lineTo(-s * 1.05, -s * 0.6); ctx.lineTo(-s * 0.7, -s * 0.6); ctx.lineTo(-s * 0.45, 0); ctx.closePath(); ctx.fill();
    ctx.fillRect(-s * 0.15, s * 0.1, s * 0.6, s * 0.14);
    ctx.fillStyle = 'rgba(30,40,60,0.8)';
    ctx.beginPath(); ctx.ellipse(s * 0.2, -s * 0.22, s * 0.28, s * 0.14, 0, Math.PI, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

/**
 * A figure's icon, drawn the way display pilots sketch them: the ideal trace in its
 * vertical plane, a dot at the entry, an arrowhead at the exit, roll arrows (with point
 * ticks for hesitation rolls), an aircraft glyph for knife-edge and inverted holds, the
 * lead aircraft for a formation pass and the masts and ribbon for a ribbon cut.
 */
export function figureIcon(ctx, id, x, y, w, h, color = '#8fe8ff') {
  const fig = placeFigure(id, 1);
  const def = FIGURES[id];
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  const X = (p) => p.u + p.w * 0.4;
  for (const p of fig.points) { u0 = Math.min(u0, X(p)); u1 = Math.max(u1, X(p)); v0 = Math.min(v0, p.v); v1 = Math.max(v1, p.v); }
  const flat = v1 - v0 < 40;
  const s = Math.min((w - 12) / (u1 - u0), (h - 10) / Math.max(v1 - v0, 60));
  const ox = x + w / 2 - ((u0 + u1) / 2) * s, oy = y + (flat ? h * 0.62 : h / 2) + ((v0 + v1) / 2) * s;
  const at = (p) => ({ x: ox + X(p) * s, y: oy - p.v * s });
  // Ground line for low figures.
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // Under-stroke for contrast, then the trace.
  for (const [lw, c] of [[5, 'rgba(10,8,4,0.7)'], [2.6, color]]) {
    ctx.strokeStyle = c; ctx.lineWidth = lw;
    ctx.beginPath();
    fig.points.forEach((p, i) => { const q = at(p); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
    ctx.stroke();
  }
  // Element marks.
  for (const req of fig.reqs) {
    const mid = Math.round((req.from + req.to) / 2);
    const a = at(fig.points[Math.max(0, mid - 1)]), b = at(fig.points[Math.min(fig.points.length - 1, mid + 1)]);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const m = at(fig.points[mid]);
    if (req.kind === 'roll') {
      const n = Math.max(1, Math.ceil(req.turns));
      for (let k = 0; k < n; k++) {
        const t = n === 1 ? 0.5 : (k + 0.5) / n;
        const q = at(fig.points[Math.round(req.from + (req.to - req.from) * t)]);
        ctx.save();
        ctx.translate(q.x, q.y); ctx.rotate(ang);
        ctx.strokeStyle = GOLD; ctx.fillStyle = GOLD; ctx.lineWidth = 2;
        const half = req.turns - k < 1 && req.turns % 1 !== 0;
        ctx.beginPath(); ctx.moveTo(-3, half ? 0 : 7); ctx.lineTo(3, -9); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(3, -9); ctx.lineTo(-1.5, -5); ctx.lineTo(4.5, -4); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      if (req.points) {
        for (let k = 1; k < req.points; k++) {
          const q = at(fig.points[Math.round(req.from + ((req.to - req.from) * k) / req.points)]);
          ctx.fillStyle = '#fff';
          ctx.fillRect(q.x - 1, q.y - 4, 2, 8);
        }
      }
    } else if (req.kind === 'hold') {
      planeGlyph(ctx, m.x, m.y - (req.bank === 180 ? 0 : 0), 9, ang, req.bank === 180 ? 'inverted' : 'knife', '#fff');
    }
  }
  if (def.lead) {
    // Lead and wingman: two aircraft in echelon on the line.
    const q = at(fig.points[Math.round(fig.points.length * 0.55)]);
    planeGlyph(ctx, q.x + 10, q.y - 9, 8, 0, 'upright', '#f7c531');
    planeGlyph(ctx, q.x - 10, q.y + 1, 8, 0, 'upright', '#fff');
  }
  if (def.ribbon) {
    const q = at(fig.points[Math.round(fig.points.length / 2)]);
    ctx.strokeStyle = '#e9e2d0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(q.x - 7, q.y + 14); ctx.lineTo(q.x - 7, q.y - 8); ctx.moveTo(q.x + 7, q.y + 14); ctx.lineTo(q.x + 7, q.y - 8); ctx.stroke();
    ctx.strokeStyle = '#e0473a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(q.x - 7, q.y - 4); ctx.lineTo(q.x + 7, q.y - 4); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,190,150,0.7)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + 4, q.y + 14); ctx.lineTo(x + w - 4, q.y + 14); ctx.stroke();
  }
  // Entry dot and exit arrowhead.
  const e0 = at(fig.points[0]);
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(e0.x, e0.y, 3.4, 0, Math.PI * 2); ctx.fill();
  const n = fig.points.length;
  const p1 = at(fig.points[n - 1]), p0 = at(fig.points[n - 4]);
  const ea = Math.atan2(p1.y - p0.y, p1.x - p0.x);
  ctx.save();
  ctx.translate(p1.x, p1.y); ctx.rotate(ea);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-6, -5); ctx.lineTo(-6, 5); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
}

function medalIcon(ctx, x, y, r, won, label) {
  ctx.fillStyle = won ? '#e8b331' : 'rgba(255,255,255,0.12)';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = won ? '#fff1b8' : 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = `bold ${r * 0.95}px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = won ? '#3a2600' : 'rgba(255,255,255,0.5)';
  ctx.fillText(label, x, y + 1);
}

function chip(ctx, s, x, y, color) {
  ctx.font = `bold 11px ${FONT}`;
  const w = ctx.measureText(s).width + 12;
  ctx.fillStyle = color;
  ctx.fillRect(x, y - 9, w, 18);
  registerBox(`chip ${s}`, x, y - 9, w, 18);
  text(ctx, s, x + 6, y + 0.5, 11, '#1a120c');
  return w;
}

// ---------------------------------------------------------------- career board

/** Career board. `ui` = {showIndex, lengthIndex, focus:'shows'|'refits', refitIndex, planeIndex}. */
export function drawCareerBoard(ctx, W, H, career, ui, plane) {
  const regions = [];
  const sel = ALL_SHOWS[ui.showIndex];
  backdrop(ctx, W, H, sel);
  // Title with the real counts.
  text(ctx, 'PUSARAN', 28, 46, 60, GOLD);
  text(ctx, 'FLY THE FIGURE · THE SMOKE YOU LEAVE IS THE ONLY SCORE', 330, 34, 20, '#fff');
  const nMedals = ALL_SHOWS.length * MEDALS.length;
  text(ctx, `${VENUES.length} VENUES · ${ALL_SHOWS.length} SHOWS · ${FIGURE_IDS.length} FIGURES · ${AIRFRAMES.length} AIRCRAFT · ${REFITS.length} REFITS · ${nMedals} MEDALS · ${PROGRAMME_LENGTHS.length} PROGRAMME LENGTHS`, 330, 62, 15, '#f3dcbc');

  // Venue tabs: a 3 x 2 grid.
  VENUES.forEach((v, i) => {
    const x = 20 + (i % 3) * 135, y = 84 + Math.floor(i / 3) * 36;
    const hot = v === sel.venue;
    card(ctx, x, y, 130, 32, hot, `venue tab ${v.id}`);
    text(ctx, `${i + 1} ${v.name}`, x + 8, y + 16.5, 13, hot ? GOLD : '#f1e3cc');
    regions.push({ x, y, w: 130, h: 32, action: { type: 'venue', index: i } });
  });
  const venue = sel.venue;
  text(ctx, venue.place.toUpperCase(), 22, 170, 13, '#f3dcbc');
  const vm = venue.shows.reduce((n, s) => n + (career.medals[s.id]?.length ?? 0), 0);
  text(ctx, `WIND ${String(venue.wind.fromDeg).padStart(3, '0')}° ${venue.wind.kt} KT · MEDALS ${vm}/${venue.shows.length * MEDALS.length}`, 22, 190, 13, '#cfd9e0', 'left', 'normal');
  ALL_SHOWS.forEach((s, i) => {
    if (s.venue !== venue) return;
    const y = 204 + s.inVenue * 122;
    const open = isUnlocked(career, i);
    const hot = i === ui.showIndex;
    card(ctx, 20, y, 400, 116, hot, `show card ${s.id}`);
    text(ctx, `SHOW ${s.inVenue + 1}`, 34, y + 22, 22, hot ? GOLD : '#fff');
    if (s.special) chip(ctx, SPECIALS[s.special].label, 132, y + 22, s.special === 'night' ? '#9fb7ff' : '#ffc23d');
    else text(ctx, s.kind, 132, y + 22, 16, hot ? GOLD : '#cfd9e0');
    text(ctx, s.name.toUpperCase(), 34, y + 50, 17, '#fff');
    text(ctx, `${s.figures.length} FIGURES · WIND ${s.wind.kt} KT · ${s.light.toUpperCase()}`, 34, y + 74, 13, '#cfd9e0', 'left', 'normal');
    const best = career.best[s.id];
    text(ctx, open ? (best ? `BEST ${best}` : 'NOT FLOWN') : 'LOCKED · FLY THE SHOW BEFORE', 34, y + 98, 13, open ? '#9fe3b0' : '#ff9c8f');
    const won = career.medals[s.id] ?? [];
    MEDALS.forEach((m, k) => medalIcon(ctx, 314 + k * 34, y + 60, 14, won.includes(m.id), m.label[0]));
    regions.push({ x: 20, y, w: 400, h: 116, action: { type: 'show', index: i } });
  });

  // Programme column.
  const px = 440, pw = 430;
  card(ctx, px, 84, pw, 596, false, 'programme');
  text(ctx, `PROGRAMME · ${sel.name.toUpperCase()}`, px + 16, 108, 20, GOLD);
  PROGRAMME_LENGTHS.forEach((l, i) => {
    const bx = px + 16 + i * 136, hot = i === ui.lengthIndex;
    card(ctx, bx, 126, 128, 34, hot, `button length ${l.id}`);
    text(ctx, l.label, bx + 64, 143, 14, hot ? GOLD : '#cfd9e0', 'center');
    regions.push({ x: bx, y: 126, w: 128, h: 34, action: { type: 'length', index: i } });
  });
  const ids = programmeFigures(sel, PROGRAMME_LENGTHS[ui.lengthIndex].id);
  const cols = 2, cw = (pw - 40) / cols, rh = ids.length > 8 ? 54 : 64;
  ids.forEach((id, i) => {
    const cx = px + 16 + (i % cols) * (cw + 8), cy = 172 + Math.floor(i / cols) * (rh + 6);
    registerBox(`figure card ${id}`, cx, cy, cw, rh);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(cx, cy, cw, rh);
    ctx.fillStyle = 'rgba(10,8,4,0.45)';
    ctx.fillRect(cx + 3, cy + 3, 78, rh - 6);
    figureIcon(ctx, id, cx + 3, cy + 3, 78, rh - 6);
    text(ctx, `${i + 1}. ${FIGURES[id].name.toUpperCase()}`, cx + 88, cy + rh / 2 - 10, 13, '#fff');
    text(ctx, `K ${FIGURES[id].k}`, cx + 88, cy + rh / 2 + 11, 13, GOLD);
  });
  let dy = 172 + Math.ceil(ids.length / cols) * (rh + 6) + 10;
  if (sel.special) {
    text(ctx, `${SPECIALS[sel.special].label}: ${SPECIALS[sel.special].note.toUpperCase()}`, px + 16, dy + 6, 13, '#9fe3ff');
    dy += 24;
  }
  text(ctx, 'DECISIONS IN THIS SHOW', px + 16, dy + 8, 14, GOLD);
  const asked = (sel.decisions ?? []).filter((d) => d.at < ids.length);
  if (!asked.length) text(ctx, 'NONE IN THIS PROGRAMME LENGTH', px + 16, dy + 30, 13, '#9fb0ba', 'left', 'normal');
  asked.forEach((d, i) => {
    const what = d.kind === 'gust' ? `GUST ${d.kt} KT · PUSH OR RESET` : d.kind === 'oil' ? 'SMOKE OIL SHORT · PAINT OR SAVE' : `FATIGUE · FLY OR SWAP TO ${FIGURES[d.swapTo].name.toUpperCase()}`;
    text(ctx, `BEFORE FIGURE ${d.at + 1}: ${what}`, px + 16, dy + 30 + i * 20, 13, '#efe4d4', 'left', 'normal');
  });
  // Briefing: the show's numbers and how its three medals are won, down to the card's foot.
  const by = Math.max(dy + 40 + Math.max(asked.length, 1) * 20, 470);
  const kTotal = ids.reduce((n, id) => n + FIGURES[id].k, 0);
  ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(px + 10, by, pw - 20, 664 - by);
  text(ctx, 'BRIEFING', px + 18, by + 16, 14, GOLD);
  const brief = [
    ['TOTAL K', `${kTotal}`], ['LIGHT', sel.light.toUpperCase()], ['WIND', `${String(sel.wind.fromDeg).padStart(3, '0')}° ${sel.wind.kt} KT`],
    ['CROWD', `${Math.round(sel.crowd * 100)}%`], ['SMOKE OIL', `${Math.round(sel.oil * 100)}%`], ['FUEL', `${Math.round(sel.fuel * 100)}%`],
  ];
  brief.forEach(([k, v], i) => {
    const bx = px + 18 + (i % 3) * 136, yy = by + 40 + Math.floor(i / 3) * 22;
    text(ctx, k, bx, yy, 11, '#9fb0ba');
    text(ctx, v, bx + 128, yy, 13, '#fff', 'right');
  });
  const won = career.medals[sel.id] ?? [];
  const medalRules = { clean: 'AVERAGE 7.0 OR BETTER', line: '3 IN 4 FIGURES ON THE LINE', safe: 'NO SAFETY CALL, NO CRASH' };
  MEDALS.forEach((m, i) => {
    const yy = by + 96 + i * 24;
    if (yy > 652) return;
    medalIcon(ctx, px + 30, yy, 10, won.includes(m.id), m.label[0]);
    text(ctx, m.label, px + 48, yy, 12, '#fff');
    text(ctx, medalRules[m.id], px + pw - 18, yy, 12, '#cfd9e0', 'right', 'normal');
  });

  // Hangar column.
  const hx = 890, hw = 370;
  card(ctx, hx, 84, hw, 596, false, 'hangar');
  text(ctx, 'HANGAR', hx + 16, 108, 20, GOLD);
  text(ctx, `${career.planes.length}/${AIRFRAMES.length} AIRCRAFT OWNED`, hx + hw - 16, 108, 13, '#cfd9e0', 'right');
  AIRFRAMES.forEach((a, i) => {
    const tx = hx + 12 + i * 87, ty = 124, tw = 82, th = 62;
    const owned = career.planes.includes(a.id);
    const hot = career.plane === a.id || (ui.focus === 'refits' && ui.refitIndex < 0 && ui.planeIndex === i);
    card(ctx, tx, ty, tw, th, hot, `button plane ${a.id}`);
    drawAircraftPortrait(ctx, tx + 2, ty + 2, tw - 4, 40, a);
    text(ctx, owned ? a.name.split(' ')[0] : `${a.cost} CR`, tx + tw / 2, ty + th - 10, 11, owned ? (career.plane === a.id ? GOLD : '#fff') : career.credits >= a.cost ? GOLD : '#ff9c8f', 'center');
    regions.push({ x: tx, y: ty, w: tw, h: th, action: { type: 'plane', index: i } });
  });
  ctx.fillStyle = 'rgba(255,230,190,0.06)';
  ctx.fillRect(hx + 12, 194, hw - 24, 140);
  drawAircraftPortrait(ctx, hx + 12, 194, hw - 24, 140, plane);
  text(ctx, plane.name, hx + 16, 348, 18, '#fff');
  text(ctx, plane.role.toUpperCase(), hx + 16, 368, 12, '#cfd9e0', 'left', 'normal');
  const stat = (label, v, y) => { text(ctx, label, hx + 16, y, 12, '#cfd9e0'); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(hx + 130, y - 5, 220, 10); ctx.fillStyle = GOLD; ctx.fillRect(hx + 130, y - 5, 220 * clamp(v, 0, 1), 10); };
  stat('POWER', plane.staticThrust / 7000, 388);
  stat('ROLL RATE', plane.rollRate / 5, 406);
  stat('SMOKE TANK', plane.smokeCapacity / 60, 424);
  stat('FUEL', plane.fuelCapacity / 210, 442);
  const mine = refitsFor(career.plane);
  const fitted = fittedRefits(career).length;
  text(ctx, `REFITS · ${fitted}/${mine.length} FITTED · ${REFITS.length} IN ALL`, hx + 16, 466, 14, GOLD);
  mine.forEach((r, i) => {
    const y = 478 + i * 33;
    const owned = career.refits.includes(r.id);
    const hot = ui.focus === 'refits' && ui.refitIndex === i;
    card(ctx, hx + 12, y, hw - 24, 30, hot, `button refit ${r.id}`);
    text(ctx, r.group, hx + 20, y + 9, 9, '#d9b98a');
    text(ctx, r.name, hx + 20, y + 21, 12, '#fff');
    text(ctx, owned ? 'FITTED ✓' : `${r.cost} CR`, hx + hw - 20, y + 15, 13, owned ? '#9fe3b0' : career.credits >= r.cost ? GOLD : '#ff9c8f', 'right');
    regions.push({ x: hx + 12, y, w: hw - 24, h: 30, action: { type: 'refit', index: i } });
  });

  // Footer.
  card(ctx, 20, 700, 1240, 84, false, 'footer');
  const open = isUnlocked(career, ui.showIndex);
  card(ctx, 1040, 712, 206, 60, open, 'button fly');
  text(ctx, open ? `FLY SHOW ${sel.inVenue + 1} ▶` : 'LOCKED', 1143, 742, 22, open ? GOLD : '#ff9c8f', 'center');
  regions.push({ x: 1040, y: 712, w: 206, h: 60, action: { type: 'fly' } });
  text(ctx, `CREDITS ${career.credits} CR`, 40, 728, 24, GOLD);
  text(ctx, `MEDALS ${medalCount(career)}/${nMedals} · SHOWS FLOWN ${career.flown}`, 40, 760, 16, '#fff');
  text(ctx, 'KEYS  ↑↓ SHOW · 1–6 VENUE · ←→ LENGTH · TAB HANGAR · ENTER FLY OR BUY', 390, 728, 14, '#efe4d4');
  text(ctx, 'MOUSE  CLICK A VENUE, SHOW, LENGTH, AIRCRAFT OR REFIT', 390, 756, 14, '#efe4d4');
  void tunedAirframe;
  return regions;
}

// ---------------------------------------------------------------- debrief

/** Debrief after a show. `ui.pick` = which figure's trace is shown large; `ui.before` = bests before this flight. */
export function drawDebrief(ctx, W, H, run, ui, freshMedals, career = null) {
  const regions = [];
  backdrop(ctx, W, H, run.show);
  const s = run.summary;
  text(ctx, `DEBRIEF · ${run.show.venue.name} · SHOW ${run.show.inVenue + 1} · ${run.show.name.toUpperCase()}`, 28, 40, 26, '#fff');
  text(ctx, run.crashed ? 'CRASHED · NO CREDITS' : `TOTAL ${s.total} PTS · +${s.credits} CR${s.deadStick ? ' · DEAD-STICK LANDING ×3' : ''}`, 28, 80, 32, run.crashed ? '#ff5a48' : GOLD);
  const res = run.results;
  const pick = clamp(ui.pick, 0, Math.max(0, res.length - 1));
  const r = res[pick];
  // Big overlay of the picked figure.
  card(ctx, 20, 110, 720, 520, false, 'verdict');
  if (r) {
    text(ctx, `${pick + 1}. ${r.name.toUpperCase()}`, 36, 136, 26, GOLD);
    text(ctx, 'IDEAL', 470, 136, 16, '#8fe8ff');
    text(ctx, '— YOUR SMOKE', 530, 136, 16, '#fff');
    if (r.ideal && !r.missed) drawTraceOverlay(ctx, r, 36, 156, 450, 330);
    else text(ctx, 'NO TRACE: GATE NEVER FLOWN', 260, 320, 22, '#ff9c8f', 'center');
    text(ctx, r.final.toFixed(1), 612, 230, 86, r.voided ? '#ff5a48' : GOLD, 'center');
    text(ctx, r.verdict, 612, 290, 22, '#fff', 'center');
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

  // Every figure: this flight against your best before it, with the delta.
  const fx = 760, fw = 500;
  card(ctx, fx, 110, fw, 400, false, 'figures');
  text(ctx, 'FIGURES · THIS FLIGHT VS YOUR BEST', fx + 16, 132, 18, GOLD);
  const before = ui.before?.figBest ?? {};
  const cols = { name: fx + 16, bar: fx + 222, score: fx + 352, best: fx + 396, delta: fx + 444, pts: fx + fw - 12 };
  text(ctx, 'FIGURE', cols.name, 154, 11, '#9fb0ba');
  text(ctx, 'THIS VS BEST', cols.bar, 154, 11, '#9fb0ba');
  text(ctx, 'NOW', cols.score, 154, 11, '#9fb0ba', 'right');
  text(ctx, 'BEST', cols.best, 154, 11, '#9fb0ba', 'right');
  text(ctx, 'Δ', cols.delta, 154, 11, '#9fb0ba', 'right');
  text(ctx, 'PTS', cols.pts, 154, 11, '#9fb0ba', 'right');
  const all = run.figureIds;
  const rowH = Math.min(42, 214 / Math.max(all.length, 1));
  all.forEach((id, i) => {
    const y = 176 + i * rowH;
    const x = res[i];
    const hot = i === pick;
    if (hot) { ctx.fillStyle = 'rgba(255,194,61,0.18)'; ctx.fillRect(fx + 4, y - rowH / 2 + 1, fw - 8, rowH - 2); }
    const prev = before[id];
    const dim = !x;
    text(ctx, `${i + 1}. ${(x?.name ?? FIGURES[id].name).toUpperCase()}`, cols.name, y, 13, dim ? '#7d8a92' : '#fff');
    // Bar: this flight in gold, the previous best as a white tick.
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(cols.bar, y - 4, 110, 8);
    if (x) { ctx.fillStyle = x.voided || x.missed ? '#ff5a48' : GOLD; ctx.fillRect(cols.bar, y - 4, 110 * (x.final / 10), 8); }
    if (prev != null) { ctx.fillStyle = '#fff'; ctx.fillRect(cols.bar + 110 * (prev / 10) - 1, y - 7, 2, 14); }
    text(ctx, x ? x.final.toFixed(1) : '–', cols.score, y, 14, dim ? '#7d8a92' : GOLD, 'right');
    text(ctx, prev != null ? prev.toFixed(1) : 'NEW', cols.best, y, 12, '#cfd9e0', 'right');
    const delta = x && prev != null ? x.final - prev : null;
    text(ctx, delta == null ? (x ? 'FIRST' : '') : `${delta >= 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)}`, cols.delta, y, 12, delta == null ? '#9fe3ff' : delta >= 0 ? '#9fe3b0' : '#ff9c8f', 'right');
    text(ctx, x ? `+${x.points}` : 'NOT FLOWN', cols.pts, y, 13, dim ? '#7d8a92' : '#fff', 'right');
    if (x) regions.push({ x: fx + 4, y: y - rowH / 2, w: fw - 8, h: rowH, action: { type: 'pick', index: i } });
  });
  // Best score and medal progress, anchored to the bottom of the card.
  const by = 402;
  ctx.fillStyle = 'rgba(255,255,255,0.06)'; ctx.fillRect(fx + 8, by - 8, fw - 16, 110);
  text(ctx, 'BEST SCORE · MEDAL PROGRESS', fx + 16, by + 6, 13, GOLD);
  const prevBest = ui.before?.best ?? 0;
  const showBest = Math.max(prevBest, run.crashed ? 0 : s.total);
  text(ctx, `SHOW BEST ${showBest}${!run.crashed && s.total > prevBest ? ' · NEW BEST' : ` · THIS FLIGHT ${s.total}`}`, fx + 16, by + 28, 13, !run.crashed && s.total > prevBest ? '#9fe3b0' : '#fff');
  const venueShows = run.show.venue.shows;
  const vWon = career ? venueShows.reduce((n, x) => n + (career.medals[x.id]?.length ?? 0), 0) : 0;
  const cWon = career ? medalCount(career) : 0;
  const progress = [
    ['THIS SHOW', career ? (career.medals[run.show.id]?.length ?? 0) : MEDALS.filter((m) => m.test(s)).length, MEDALS.length],
    [run.show.venue.name, vWon, venueShows.length * MEDALS.length],
    ['CAREER', cWon, ALL_SHOWS.length * MEDALS.length],
  ];
  progress.forEach(([label, got, of], i) => {
    const y = by + 52 + i * 18;
    text(ctx, label, fx + 16, y, 11, '#cfd9e0');
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(fx + 150, y - 4, 260, 8);
    ctx.fillStyle = '#e8b331'; ctx.fillRect(fx + 150, y - 4, 260 * (got / of), 8);
    text(ctx, `${got}/${of}`, fx + fw - 16, y, 12, '#fff', 'right');
  });

  // Landing and totals.
  card(ctx, fx, 520, fw, 160, false, 'landing');
  const L = s.landing;
  text(ctx, `LANDING · ${L.grade} ${L.score.toFixed(1)}${s.deadStick ? ' · DEAD-STICK' : ''}`, fx + 16, 544, 18, L.grade === 'CRASH' ? '#ff5a48' : GOLD);
  L.lines.slice(0, 5).forEach((l, i) => text(ctx, l, fx + 16, 570 + i * 21, 13, '#fff', 'left', 'normal'));
  text(ctx, `FIGURES ${s.figurePoints}`, fx + fw - 16, 570, 14, '#fff', 'right');
  text(ctx, `SEQUENCE BONUS +${s.bonus}`, fx + fw - 16, 592, 14, s.bonus ? '#9fe3b0' : '#ff9c8f', 'right');
  text(ctx, `LANDING +${s.landingPts}`, fx + fw - 16, 614, 14, '#fff', 'right');
  if (s.ribbons) text(ctx, `RIBBONS CUT ${s.ribbons}`, fx + fw - 16, 636, 14, '#9fe3b0', 'right');
  // Medals won.
  card(ctx, 20, 644, 720, 140, false, 'medals');
  text(ctx, 'MEDALS', 36, 668, 18, GOLD);
  MEDALS.forEach((m, i) => {
    const got = m.test(s);
    medalIcon(ctx, 60 + i * 230, 720, 24, got, m.label[0]);
    text(ctx, m.label, 92 + i * 230, 712, 15, got ? '#fff' : '#9fb0ba');
    text(ctx, got ? (freshMedals.includes(m.id) ? 'NEW!' : 'WON') : 'MISSED', 92 + i * 230, 734, 13, got ? '#9fe3b0' : '#ff9c8f');
  });
  card(ctx, 1040, 700, 220, 70, true, 'button continue');
  text(ctx, 'CONTINUE ▶', 1150, 735, 22, GOLD, 'center');
  regions.push({ x: 1040, y: 700, w: 220, h: 70, action: { type: 'continue' } });
  return regions;
}
