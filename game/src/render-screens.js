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
import { drawBoardIsland, drawDebriefIsland } from './island-view.js';
import { clamp } from './vector-math.js';

const GOLD = '#ffc23d';
const FONT = 'Arial, sans-serif';
// Cards are dark glass over the live island: dense enough to read, thin enough to see through.
const INK = 'rgba(26,18,12,0.74)';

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

/** Career board. `ui` = {showIndex, lengthIndex, focus:'shows'|'refits', refitIndex, planeIndex, t}. */
export function drawCareerBoard(ctx, W, H, career, ui, plane) {
  const regions = [];
  const sel = ALL_SHOWS[ui.showIndex];
  // The selected show's venue, live, the chosen aircraft circling the box with smoke on.
  // Night shows keep the painted night backdrop.
  if (showLight(sel).night) backdrop(ctx, W, H, sel);
  else drawBoardIsland(ctx, W, H, sel, plane, ui.t ?? 0);
  // Title band with the real counts.
  glass(ctx, 0, 0, W, 72);
  text(ctx, 'PUSARAN', 24, 38, 50, GOLD);
  text(ctx, 'FLY THE FIGURE · THE SMOKE YOU LEAVE IS THE ONLY SCORE', 300, 26, 19, '#fff');
  const nMedals = ALL_SHOWS.length * MEDALS.length;
  text(ctx, `${VENUES.length} VENUES · ${ALL_SHOWS.length} SHOWS · ${FIGURE_IDS.length} FIGURES · ${AIRFRAMES.length} AIRCRAFT · ${REFITS.length} REFITS · ${nMedals} MEDALS · ${PROGRAMME_LENGTHS.length} LENGTHS`, 300, 52, 14, '#f3dcbc');

  // Left: venue tabs (3 x 2) and the venue's four shows.
  const LX = 16, LW = 340;
  VENUES.forEach((v, i) => {
    const x = LX + (i % 3) * 116, y = 82 + Math.floor(i / 3) * 36;
    const hot = v === sel.venue;
    card(ctx, x, y, 108, 30, hot, `venue tab ${v.id}`);
    text(ctx, `${i + 1} ${v.name}`, x + 7, y + 15.5, 12, hot ? GOLD : '#f1e3cc');
    regions.push({ x, y, w: 108, h: 30, action: { type: 'venue', index: i } });
  });
  const venue = sel.venue;
  card(ctx, LX, 154, LW, 40, false, 'venue line');
  text(ctx, venue.place.toUpperCase(), LX + 8, 166, 12, '#f3dcbc');
  const vm = venue.shows.reduce((n, s) => n + (career.medals[s.id]?.length ?? 0), 0);
  text(ctx, `WIND ${String(venue.wind.fromDeg).padStart(3, '0')}° ${venue.wind.kt} KT · MEDALS ${vm}/${venue.shows.length * MEDALS.length}`, LX + 8, 184, 12, '#cfd9e0', 'left', 'normal');
  ALL_SHOWS.forEach((s, i) => {
    if (s.venue !== venue) return;
    const y = 200 + s.inVenue * 102;
    const open = isUnlocked(career, i);
    const hot = i === ui.showIndex;
    card(ctx, LX, y, LW, 96, hot, `show card ${s.id}`);
    text(ctx, `SHOW ${s.inVenue + 1}`, LX + 12, y + 20, 19, hot ? GOLD : '#fff');
    if (s.special) chip(ctx, SPECIALS[s.special].label, LX + 98, y + 20, s.special === 'night' ? '#9fb7ff' : '#ffc23d');
    else text(ctx, s.kind, LX + 98, y + 20, 14, hot ? GOLD : '#cfd9e0');
    text(ctx, s.name.toUpperCase(), LX + 12, y + 44, 15, '#fff');
    text(ctx, `${s.figures.length} FIGURES · WIND ${s.wind.kt} KT · ${s.light.toUpperCase()}`, LX + 12, y + 64, 12, '#cfd9e0', 'left', 'normal');
    const best = career.best[s.id];
    text(ctx, open ? (best ? `BEST ${best}` : 'NOT FLOWN') : 'LOCKED · FLY THE SHOW BEFORE', LX + 12, y + 84, 12, open ? '#9fe3b0' : '#ff9c8f');
    const won = career.medals[s.id] ?? [];
    MEDALS.forEach((m, k) => medalIcon(ctx, LX + LW - 84 + k * 30, y + 54, 12, won.includes(m.id), m.label[0]));
    regions.push({ x: LX, y, w: LW, h: 96, action: { type: 'show', index: i } });
  });

  // Centre: the island stays open above; the programme card sits under it.
  const px = 372, pw = 536, py = 392, ph = 298;
  card(ctx, px, py, pw, ph, false, 'programme');
  text(ctx, `PROGRAMME · ${sel.name.toUpperCase()}`, px + 14, py + 20, 17, GOLD);
  PROGRAMME_LENGTHS.forEach((l, i) => {
    const bx = px + 14 + i * 124, hot = i === ui.lengthIndex;
    card(ctx, bx, py + 36, 116, 28, hot, `button length ${l.id}`);
    text(ctx, l.label, bx + 58, py + 50, 13, hot ? GOLD : '#cfd9e0', 'center');
    regions.push({ x: bx, y: py + 36, w: 116, h: 28, action: { type: 'length', index: i } });
  });
  const ids = programmeFigures(sel, PROGRAMME_LENGTHS[ui.lengthIndex].id);
  const cols = ids.length > 6 ? 4 : 3, rows = Math.ceil(ids.length / cols);
  const cw = (pw - 28 - (cols - 1) * 6) / cols, rh = rows > 2 ? 38 : 50;
  ids.forEach((id, i) => {
    const cx = px + 14 + (i % cols) * (cw + 6), cy = py + 72 + Math.floor(i / cols) * (rh + 6);
    registerBox(`figure card ${id}`, cx, cy, cw, rh);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(cx, cy, cw, rh);
    ctx.fillStyle = 'rgba(10,8,4,0.45)';
    ctx.fillRect(cx + 3, cy + 3, 62, rh - 6);
    figureIcon(ctx, id, cx + 3, cy + 3, 62, rh - 6);
    text(ctx, `${i + 1}. ${FIGURES[id].name.toUpperCase()}`, cx + 70, cy + rh / 2 - 8, 12, '#fff');
    text(ctx, `K ${FIGURES[id].k}`, cx + 70, cy + rh / 2 + 10, 12, GOLD);
  });
  let dy = py + 72 + rows * (rh + 6) + 10;
  if (sel.special) {
    text(ctx, `${SPECIALS[sel.special].label}: ${SPECIALS[sel.special].note.toUpperCase()}`, px + 14, dy, 12, '#9fe3ff');
    dy += 19;
  }
  const asked = (sel.decisions ?? []).filter((d) => d.at < ids.length);
  if (!asked.length) { text(ctx, 'DECISIONS · NONE IN THIS PROGRAMME LENGTH', px + 14, dy, 12, '#9fb0ba'); dy += 19; }
  asked.forEach((d) => {
    const what = d.kind === 'gust' ? `GUST ${d.kt} KT · PUSH OR RESET` : d.kind === 'oil' ? 'SMOKE OIL SHORT · PAINT OR SAVE' : `FATIGUE · FLY OR SWAP TO ${FIGURES[d.swapTo].name.toUpperCase()}`;
    text(ctx, `DECISION BEFORE FIGURE ${d.at + 1}: ${what}`, px + 14, dy, 12, '#efe4d4');
    dy += 19;
  });
  // Briefing in one line, then how the show's three medals are won.
  const kTotal = ids.reduce((n, id) => n + FIGURES[id].k, 0);
  text(ctx, `TOTAL K ${kTotal} · ${sel.light.toUpperCase()} · WIND ${String(sel.wind.fromDeg).padStart(3, '0')}° ${sel.wind.kt} KT · CROWD ${Math.round(sel.crowd * 100)}% · OIL ${Math.round(sel.oil * 100)}% · FUEL ${Math.round(sel.fuel * 100)}%`, px + 14, dy, 12, '#cfd9e0', 'left', 'normal');
  dy += 22;
  const won = career.medals[sel.id] ?? [];
  const medalRules = { clean: 'AVERAGE 7.0+', line: '3 IN 4 ON THE LINE', safe: 'NO SAFETY CALL' };
  MEDALS.forEach((m, i) => {
    const mx = px + 14 + i * 174;
    medalIcon(ctx, mx + 10, dy, 10, won.includes(m.id), m.label[0]);
    text(ctx, medalRules[m.id], mx + 25, dy, 11, '#fff');
  });

  // Right: the hangar.
  const hx = 924, hw = 340;
  card(ctx, hx, 82, hw, 560, false, 'hangar');
  text(ctx, 'HANGAR', hx + 12, 102, 18, GOLD);
  text(ctx, `${career.planes.length}/${AIRFRAMES.length} AIRCRAFT OWNED`, hx + hw - 12, 102, 12, '#cfd9e0', 'right');
  AIRFRAMES.forEach((a, i) => {
    const tx = hx + 10 + i * 81, ty = 116, tw = 77, th = 58;
    const owned = career.planes.includes(a.id);
    const hot = career.plane === a.id || (ui.focus === 'refits' && ui.refitIndex < 0 && ui.planeIndex === i);
    card(ctx, tx, ty, tw, th, hot, `button plane ${a.id}`);
    drawAircraftPortrait(ctx, tx + 2, ty + 2, tw - 4, 38, a);
    text(ctx, owned ? a.name.split(' ')[0] : `${a.cost} CR`, tx + tw / 2, ty + th - 9, 11, owned ? (career.plane === a.id ? GOLD : '#fff') : career.credits >= a.cost ? GOLD : '#ff9c8f', 'center');
    regions.push({ x: tx, y: ty, w: tw, h: th, action: { type: 'plane', index: i } });
  });
  ctx.fillStyle = 'rgba(255,230,190,0.06)';
  ctx.fillRect(hx + 10, 182, hw - 20, 108);
  drawAircraftPortrait(ctx, hx + 10, 182, hw - 20, 108, plane);
  text(ctx, plane.name, hx + 12, 306, 16, '#fff');
  text(ctx, plane.role.toUpperCase(), hx + 12, 324, 11, '#cfd9e0', 'left', 'normal');
  const stat = (label, v, y) => { text(ctx, label, hx + 12, y, 11, '#cfd9e0'); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(hx + 110, y - 4, 210, 8); ctx.fillStyle = GOLD; ctx.fillRect(hx + 110, y - 4, 210 * clamp(v, 0, 1), 8); };
  stat('POWER', plane.staticThrust / 7000, 342);
  stat('ROLL RATE', plane.rollRate / 5, 358);
  stat('SMOKE TANK', plane.smokeCapacity / 60, 374);
  stat('FUEL', plane.fuelCapacity / 210, 390);
  const mine = refitsFor(career.plane);
  const fitted = fittedRefits(career).length;
  text(ctx, `REFITS · ${fitted}/${mine.length} FITTED · ${REFITS.length} IN ALL`, hx + 12, 412, 13, GOLD);
  mine.forEach((r, i) => {
    const y = 424 + i * 35;
    const owned = career.refits.includes(r.id);
    const hot = ui.focus === 'refits' && ui.refitIndex === i;
    card(ctx, hx + 10, y, hw - 20, 31, hot, `button refit ${r.id}`);
    text(ctx, r.group, hx + 18, y + 9, 9, '#d9b98a');
    text(ctx, r.name, hx + 18, y + 22, 12, '#fff');
    text(ctx, owned ? 'FITTED ✓' : `${r.cost} CR`, hx + hw - 18, y + 16, 13, owned ? '#9fe3b0' : career.credits >= r.cost ? GOLD : '#ff9c8f', 'right');
    regions.push({ x: hx + 10, y, w: hw - 20, h: 31, action: { type: 'refit', index: i } });
  });

  // Footer.
  card(ctx, 16, 700, 1248, 84, false, 'footer');
  const open = isUnlocked(career, ui.showIndex);
  card(ctx, 1046, 712, 206, 60, open, 'button fly');
  text(ctx, open ? `FLY SHOW ${sel.inVenue + 1} ▶` : 'LOCKED', 1149, 742, 22, open ? GOLD : '#ff9c8f', 'center');
  regions.push({ x: 1046, y: 712, w: 206, h: 60, action: { type: 'fly' } });
  text(ctx, `CREDITS ${career.credits} CR`, 34, 728, 24, GOLD);
  text(ctx, `MEDALS ${medalCount(career)}/${nMedals} · SHOWS FLOWN ${career.flown}`, 34, 760, 16, '#fff');
  text(ctx, 'KEYS  ↑↓ SHOW · 1–6 VENUE · ←→ LENGTH · TAB HANGAR · ENTER FLY OR BUY', 390, 728, 14, '#efe4d4');
  text(ctx, 'MOUSE  CLICK A VENUE, SHOW, LENGTH, AIRCRAFT OR REFIT', 390, 756, 14, '#efe4d4');
  void tunedAirframe;
  return regions;
}

/** A band of dark glass across the top of the island, for the title. */
function glass(ctx, x, y, w, h) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(20,14,8,0.86)');
  g.addColorStop(1, 'rgba(20,14,8,0.7)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,194,61,0.8)';
  ctx.fillRect(x, y + h - 2, w, 2);
  registerBox('title band', x, y, w, h);
}

// ---------------------------------------------------------------- debrief

/**
 * Debrief after a show, over the island where it was flown: the aircraft where it stopped
 * and the picked figure's two traces hang over the venue, with the cards around them.
 * `ui.pick` = which figure's trace is shown; `ui.before` = bests before this flight.
 * `scene` = the show's scenery (without it the painted backdrop is used).
 */
export function drawDebrief(ctx, W, H, run, ui, freshMedals, career = null, scene = null) {
  const regions = [];
  const s = run.summary;
  const res = run.results;
  const pick = clamp(ui.pick, 0, Math.max(0, res.length - 1));
  const r = res[pick];
  if (scene && !scene.light.night) drawDebriefIsland(ctx, W, H, run, scene, r);
  else backdrop(ctx, W, H, run.show);
  card(ctx, 16, 12, 830, 78, false, 'title');
  text(ctx, `DEBRIEF · ${run.show.venue.name} · SHOW ${run.show.inVenue + 1} · ${run.show.name.toUpperCase()}`, 30, 34, 22, '#fff');
  text(ctx, run.crashed ? 'CRASHED · NO CREDITS' : `TOTAL ${s.total} PTS · +${s.credits} CR${s.deadStick ? ' · DEAD-STICK LANDING ×3' : ''}`, 30, 68, 28, run.crashed ? '#ff5a48' : GOLD);
  // The picked figure: your smoke against the ideal, its score, what cost points, the judges.
  const vx = 16, vy = 100, vw = 420, vh = 470;
  card(ctx, vx, vy, vw, vh, false, 'verdict');
  if (r) {
    text(ctx, `${pick + 1}. ${r.name.toUpperCase()}`, vx + 12, vy + 22, 20, GOLD);
    text(ctx, '··· IDEAL', vx + 12, vy + 44, 12, '#8fe8ff');
    text(ctx, '— YOUR SMOKE · ALSO SHOWN OVER THE ISLAND', vx + 84, vy + 44, 12, '#fff');
    if (r.ideal && !r.missed) drawTraceOverlay(ctx, r, vx + 12, vy + 56, 250, 170);
    else text(ctx, 'NO TRACE: GATE NEVER FLOWN', vx + 137, vy + 140, 14, '#ff9c8f', 'center');
    const sx = vx + 342;
    text(ctx, r.final.toFixed(1), sx, vy + 110, 60, r.voided ? '#ff5a48' : GOLD, 'center');
    text(ctx, r.verdict, sx, vy + 158, 18, '#fff', 'center');
    text(ctx, `+${r.points} PTS · K ${r.k}`, sx, vy + 184, 14, '#cfd9e0', 'center');
    text(ctx, 'WHAT COST POINTS', vx + 12, vy + 246, 13, GOLD);
    (r.losses.length ? r.losses : [{ what: 'NOTHING', pts: 0, detail: 'clean figure' }]).slice(0, 4).forEach((l, i) => {
      text(ctx, `−${l.pts.toFixed(1)}`, vx + 12, vy + 268 + i * 20, 13, '#ff9c8f');
      text(ctx, l.detail.toUpperCase(), vx + 56, vy + 268 + i * 20, 12, '#fff', 'left', 'normal');
    });
    text(ctx, "JUDGES' MARKS", vx + 12, vy + 356, 13, GOLD);
    JUDGE_NAMES.forEach((n, i) => {
      const x = vx + 12 + i * 80;
      ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(x, vy + 368, 74, 70);
      text(ctx, n, x + 37, vy + 384, 12, '#9fb0ba', 'center');
      text(ctx, r.marks[i].toFixed(1), x + 37, vy + 416, 28, '#fff', 'center');
    });
    text(ctx, '← → FIGURE · ENTER CONTINUE', vx + 12, vy + 456, 12, '#cfd9e0');
  } else {
    // Nothing flown: say what happened instead of leaving an empty card.
    text(ctx, 'NO FIGURE FLOWN', vx + vw / 2, vy + 160, 30, '#ff9c8f', 'center');
    text(ctx, s.crashed ? 'The show ended before the first entry gate.' : 'The programme ended before the first entry gate.', vx + vw / 2, vy + 200, 14, '#fff', 'center', 'normal');
    text(ctx, 'Fly the run-in to the gold ring, inside its speed window.', vx + vw / 2, vy + 226, 13, '#cfd9e0', 'center', 'normal');
    text(ctx, 'ENTER CONTINUE · R IN FLIGHT RESTARTS THE SHOW', vx + vw / 2, vy + 456, 12, '#cfd9e0', 'center');
  }

  // Right: every figure, this flight against your best before it, with the delta.
  const fx = 864, fw = 400, fy = 100, fh = 300;
  card(ctx, fx, fy, fw, fh, false, 'figures');
  text(ctx, 'FIGURES · THIS FLIGHT VS YOUR BEST', fx + 12, fy + 20, 15, GOLD);
  const before = ui.before?.figBest ?? {};
  const cols = { name: fx + 12, bar: fx + 172, score: fx + 272, best: fx + 306, delta: fx + 348, pts: fx + fw - 10 };
  text(ctx, 'FIGURE', cols.name, fy + 40, 10, '#9fb0ba');
  text(ctx, 'VS BEST', cols.bar, fy + 40, 10, '#9fb0ba');
  text(ctx, 'NOW', cols.score, fy + 40, 10, '#9fb0ba', 'right');
  text(ctx, 'BEST', cols.best, fy + 40, 10, '#9fb0ba', 'right');
  text(ctx, 'Δ', cols.delta, fy + 40, 10, '#9fb0ba', 'right');
  text(ctx, 'PTS', cols.pts, fy + 40, 10, '#9fb0ba', 'right');
  const all = run.figureIds;
  const rowH = Math.min(28, 150 / Math.max(all.length, 1));
  all.forEach((id, i) => {
    const y = fy + 58 + i * rowH;
    const x = res[i];
    const hot = i === pick;
    if (hot) { ctx.fillStyle = 'rgba(255,194,61,0.2)'; ctx.fillRect(fx + 4, y - rowH / 2 + 1, fw - 8, rowH - 2); }
    const prev = before[id];
    const dim = !x;
    text(ctx, `${i + 1}. ${(x?.name ?? FIGURES[id].name).toUpperCase()}`, cols.name, y, 12, dim ? '#7d8a92' : '#fff');
    // Bar: this flight in gold, the previous best as a white tick.
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(cols.bar, y - 4, 60, 8);
    if (x) { ctx.fillStyle = x.voided || x.missed ? '#ff5a48' : GOLD; ctx.fillRect(cols.bar, y - 4, 60 * (x.final / 10), 8); }
    if (prev != null) { ctx.fillStyle = '#fff'; ctx.fillRect(cols.bar + 60 * (prev / 10) - 1, y - 7, 2, 14); }
    text(ctx, x ? x.final.toFixed(1) : '–', cols.score, y, 13, dim ? '#7d8a92' : GOLD, 'right');
    text(ctx, prev != null ? prev.toFixed(1) : 'NEW', cols.best, y, 11, '#cfd9e0', 'right');
    const delta = x && prev != null ? x.final - prev : null;
    text(ctx, delta == null ? (x ? 'FIRST' : '') : `${delta >= 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)}`, cols.delta, y, 11, delta == null ? '#9fe3ff' : delta >= 0 ? '#9fe3b0' : '#ff9c8f', 'right');
    text(ctx, x ? `+${x.points}` : '—', cols.pts, y, 12, dim ? '#7d8a92' : '#fff', 'right');
    if (x) regions.push({ x: fx + 4, y: y - rowH / 2, w: fw - 8, h: rowH, action: { type: 'pick', index: i } });
  });
  // Best score and medal progress, at the foot of the card.
  const by = fy + 214;
  text(ctx, 'BEST SCORE · MEDAL PROGRESS', fx + 12, by, 12, GOLD);
  const prevBest = ui.before?.best ?? 0;
  const showBest = Math.max(prevBest, run.crashed ? 0 : s.total);
  text(ctx, `SHOW BEST ${showBest}${!run.crashed && s.total > prevBest ? ' · NEW BEST' : ` · THIS FLIGHT ${s.total}`}`, fx + fw - 12, by, 12, !run.crashed && s.total > prevBest ? '#9fe3b0' : '#fff', 'right');
  const venueShows = run.show.venue.shows;
  const vWon = career ? venueShows.reduce((n, x) => n + (career.medals[x.id]?.length ?? 0), 0) : 0;
  const cWon = career ? medalCount(career) : 0;
  const progress = [
    ['THIS SHOW', career ? (career.medals[run.show.id]?.length ?? 0) : MEDALS.filter((m) => m.test(s)).length, MEDALS.length],
    [run.show.venue.name, vWon, venueShows.length * MEDALS.length],
    ['CAREER', cWon, ALL_SHOWS.length * MEDALS.length],
  ];
  progress.forEach(([label, got, of], i) => {
    const y = by + 20 + i * 18;
    text(ctx, label, fx + 12, y, 11, '#cfd9e0');
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(fx + 130, y - 4, 210, 8);
    ctx.fillStyle = '#e8b331'; ctx.fillRect(fx + 130, y - 4, 210 * (got / of), 8);
    text(ctx, `${got}/${of}`, fx + fw - 12, y, 11, '#fff', 'right');
  });

  // Landing and totals.
  const ly = 408;
  card(ctx, fx, ly, fw, 162, false, 'landing');
  const L = s.landing;
  text(ctx, `LANDING · ${L.grade} ${L.score.toFixed(1)}${s.deadStick ? ' · DEAD-STICK' : ''}`, fx + 12, ly + 20, 16, L.grade === 'CRASH' ? '#ff5a48' : GOLD);
  L.lines.slice(0, 5).forEach((l, i) => text(ctx, l, fx + 12, ly + 44 + i * 22, 12, '#fff', 'left', 'normal'));
  text(ctx, `FIGURES ${s.figurePoints}`, fx + fw - 12, ly + 44, 13, '#fff', 'right');
  text(ctx, `SEQUENCE BONUS +${s.bonus}`, fx + fw - 12, ly + 66, 13, s.bonus ? '#9fe3b0' : '#ff9c8f', 'right');
  text(ctx, `LANDING +${s.landingPts}`, fx + fw - 12, ly + 88, 13, '#fff', 'right');
  if (s.ribbons) text(ctx, `RIBBONS CUT ${s.ribbons}`, fx + fw - 12, ly + 110, 13, '#9fe3b0', 'right');
  // Medals won.
  card(ctx, 16, 690, 640, 94, false, 'medals');
  text(ctx, 'MEDALS', 30, 710, 15, GOLD);
  MEDALS.forEach((m, i) => {
    const got = m.test(s);
    medalIcon(ctx, 48 + i * 206, 748, 20, got, m.label[0]);
    text(ctx, m.label, 76 + i * 206, 740, 14, got ? '#fff' : '#9fb0ba');
    text(ctx, got ? (freshMedals.includes(m.id) ? 'NEW!' : 'WON') : 'MISSED', 76 + i * 206, 760, 12, got ? '#9fe3b0' : '#ff9c8f');
  });
  card(ctx, 1044, 704, 220, 70, true, 'button continue');
  text(ctx, 'CONTINUE ▶', 1154, 739, 22, GOLD, 'center');
  regions.push({ x: 1044, y: 704, w: 220, h: 70, action: { type: 'continue' } });
  return regions;
}
