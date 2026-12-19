// The instrument strip: ten backlit round gauges on a worn panel — airspeed, attitude,
// altimeter, vertical speed, heading, g-meter, tachometer, fuel, smoke oil, oil temp —
// with chipped bezels, glass glare, coloured arcs, a trim tab and the panel-lights tag.

import { clamp } from './vector-math.js';

// HUD white is a touch below pure white: the freshest smoke at the tail stays the brightest
// thing on screen, so the eye goes to the aircraft and its ribbon first.
const INK = '#eef0f2';

const TAU = Math.PI * 2;

function bezel(ctx, x, y, r, seed) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.2, x, y, r * 1.12);
  g.addColorStop(0, '#5c6266');
  g.addColorStop(0.7, '#2b2f32');
  g.addColorStop(1, '#151719');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, TAU); ctx.fill();
  // Chips and wear on the bezel ring.
  ctx.strokeStyle = 'rgba(190,186,170,0.55)';
  ctx.lineWidth = 1.6;
  for (let k = 0; k < 3; k++) {
    const a = ((seed * 2.39 + k * 2.1) % TAU);
    ctx.beginPath(); ctx.arc(x, y, r * 1.07, a, a + 0.12 + 0.08 * k); ctx.stroke();
  }
  const face = ctx.createRadialGradient(x, y - r * 0.15, r * 0.05, x, y, r);
  face.addColorStop(0, '#22282b');
  face.addColorStop(0.85, '#111517');
  face.addColorStop(1, '#070909');
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  // Panel lights: a warm backlight bleeding in from the rim.
  const glow = ctx.createRadialGradient(x, y, r * 0.55, x, y, r);
  glow.addColorStop(0, 'rgba(255,190,110,0)');
  glow.addColorStop(1, 'rgba(255,170,90,0.22)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
}

function glare(ctx, x, y, r) {
  const g = ctx.createLinearGradient(x - r, y - r, x + r * 0.2, y + r * 0.2);
  g.addColorStop(0, 'rgba(255,255,255,0.22)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.32, r * 0.75, r * 0.45, -0.6, 0, TAU); ctx.fill();
  for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    ctx.fillStyle = '#3a3f42';
    ctx.beginPath(); ctx.arc(x + dx * r * 1.0, y + dy * r * 1.0, 3.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#111'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + dx * r - 2, y + dy * r); ctx.lineTo(x + dx * r + 2, y + dy * r); ctx.stroke();
  }
}

/** Ticks and numbers around a dial from a0 to a1 (radians, clockwise from up). */
function dial(ctx, x, y, r, a0, a1, lo, hi, major, minor, fmt, arcs = []) {
  const ang = (v) => a0 + ((v - lo) / (hi - lo)) * (a1 - a0) - Math.PI / 2;
  for (const [v0, v1, col] of arcs) {
    ctx.strokeStyle = col;
    ctx.lineWidth = r * 0.09;
    ctx.beginPath(); ctx.arc(x, y, r * 0.86, ang(v0), ang(v1)); ctx.stroke();
  }
  ctx.strokeStyle = '#f1ede0';
  for (let v = lo; v <= hi + 1e-6; v += minor) {
    const isMajor = Math.abs(((v - lo) / major) - Math.round((v - lo) / major)) < 1e-6;
    const a = ang(v);
    ctx.lineWidth = isMajor ? 2.2 : 1;
    const r0 = isMajor ? r * 0.72 : r * 0.8;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ctx.lineTo(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92); ctx.stroke();
    if (isMajor && fmt) {
      ctx.fillStyle = '#f1ede0';
      ctx.font = `bold ${Math.round(r * 0.2)}px Arial, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(fmt(v), x + Math.cos(a) * r * 0.57, y + Math.sin(a) * r * 0.55);
    }
  }
  return ang;
}

function needle(ctx, x, y, r, a, len = 0.82, color = '#f7f3e6', width = 3.2) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * r * 0.16, y - Math.sin(a) * r * 0.16); ctx.lineTo(x + Math.cos(a) * r * len, y + Math.sin(a) * r * len); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#2c2f31';
  ctx.beginPath(); ctx.arc(x, y, r * 0.1, 0, TAU); ctx.fill();
  ctx.fillStyle = '#9a9c98';
  ctx.beginPath(); ctx.arc(x, y, r * 0.045, 0, TAU); ctx.fill();
}

function label(ctx, x, y, r, _name, value, dx = 0, dy = 0.42) {
  // The name is on the placard under the face; inside the face only the digital reading.
  if (value) {
    ctx.fillStyle = INK;
    ctx.font = `bold ${Math.round(r * 0.25)}px Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(value, x + dx * r, y + r * (dy + 0.27));
  }
}

/** An engraved placard under a gauge face, the way a real panel is labelled. */
function placard(ctx, x, y, text) {
  ctx.font = 'bold 11px Arial, sans-serif';
  const w = Math.max(44, ctx.measureText(text).width + 12);
  ctx.fillStyle = '#0f1110';
  ctx.fillRect(x - w / 2, y, w, 14);
  ctx.strokeStyle = 'rgba(190,170,120,0.45)'; ctx.lineWidth = 1;
  ctx.strokeRect(x - w / 2 + 0.5, y + 0.5, w - 1, 13);
  ctx.fillStyle = '#efd7a6';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 7.5);
}

export const GAUGE_NAMES = ['AIRSPEED', 'ATT', 'ALT FT', 'VSI', 'HDG', 'G', 'RPM', 'FUEL', 'SMOKE OIL', 'OIL °C'];

function attitude(ctx, x, y, r, pitchDeg, bankDeg) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r * 0.95, 0, TAU); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate((-bankDeg * Math.PI) / 180);
  const off = clamp(pitchDeg, -60, 60) * (r / 45);
  ctx.fillStyle = '#3f7cc0'; ctx.fillRect(-r * 2, -r * 2 + off, r * 4, r * 2);
  ctx.fillStyle = '#8a5a2e'; ctx.fillRect(-r * 2, off, r * 4, r * 2);
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 2, off); ctx.lineTo(r * 2, off); ctx.stroke();
  ctx.lineWidth = 1.2;
  for (const p of [-20, -10, 10, 20]) {
    const yy = off - p * (r / 45);
    ctx.beginPath(); ctx.moveTo(-r * (Math.abs(p) === 10 ? 0.22 : 0.35), yy); ctx.lineTo(r * (Math.abs(p) === 10 ? 0.22 : 0.35), yy); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#ffb13b'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - r * 0.5, y); ctx.lineTo(x - r * 0.18, y); ctx.lineTo(x - r * 0.1, y + r * 0.1); ctx.moveTo(x + r * 0.5, y); ctx.lineTo(x + r * 0.18, y); ctx.lineTo(x + r * 0.1, y + r * 0.1); ctx.stroke();
  ctx.fillStyle = '#ffb13b'; ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
  // Bank scale.
  ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
  for (const b of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) {
    const a = (b * Math.PI) / 180 - Math.PI / 2;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.84, y + Math.sin(a) * r * 0.84); ctx.lineTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95); ctx.stroke();
  }
}

function compass(ctx, x, y, r, heading) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((-heading * Math.PI) / 180);
  ctx.strokeStyle = '#f1ede0';
  for (let d = 0; d < 360; d += 10) {
    const a = (d * Math.PI) / 180 - Math.PI / 2;
    const major = d % 30 === 0;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * r * (major ? 0.72 : 0.8), Math.sin(a) * r * (major ? 0.72 : 0.8)); ctx.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); ctx.stroke();
    if (major) {
      ctx.save();
      ctx.rotate((d * Math.PI) / 180);
      ctx.fillStyle = d % 90 === 0 ? '#ffb13b' : '#f1ede0';
      ctx.font = `bold ${Math.round(r * 0.22)}px Arial, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(d === 0 ? 'N' : d === 90 ? 'E' : d === 180 ? 'S' : d === 270 ? 'W' : String(d / 10), 0, -r * 0.55);
      ctx.restore();
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffb13b';
  ctx.beginPath(); ctx.moveTo(x, y - r * 0.98); ctx.lineTo(x - 5, y - r * 0.82); ctx.lineTo(x + 5, y - r * 0.82); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffb13b'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(x, y - r * 0.3); ctx.lineTo(x, y + r * 0.3); ctx.moveTo(x - r * 0.22, y - r * 0.05); ctx.lineTo(x + r * 0.22, y - r * 0.05); ctx.stroke();
}

/** The whole strip. `d` = instrument readings (see render-hud.js hudReadings). */
export function drawPanel(ctx, x, y, w, h, d) {
  // Worn panel plate.
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#3b4340');
  g.addColorStop(0.08, '#2a302e');
  g.addColorStop(1, '#1a1e1d');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(x, y, w, 3);
  ctx.strokeStyle = 'rgba(160,150,120,0.18)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) { const sx = x + ((i * 97) % w); ctx.beginPath(); ctx.moveTo(sx, y + 6 + (i % 5) * 20); ctx.lineTo(sx + 14 + (i % 3) * 6, y + 9 + (i % 5) * 20); ctx.stroke(); }
  // Tag.
  ctx.fillStyle = '#12100c';
  ctx.fillRect(x + 12, y - 20, 290, 22);
  ctx.fillStyle = '#ffcf7a';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('INSTRUMENTS · PANEL LIGHTS ON', x + 22, y - 9);
  ctx.fillStyle = '#ffb13b';
  ctx.beginPath(); ctx.arc(x + 292, y - 9, 4, 0, TAU); ctx.fill();

  const n = 10;
  // Faces, a placard row under them, then the bottom band (d.strip, when there is one).
  const r = Math.min(h * 0.34, (w / n) * 0.42);
  const cy = y + 9 + r;
  const step = w / n;
  const cxAt = (i) => x + step * (i + 0.5);

  // 1 airspeed (kt)
  let cx = cxAt(0);
  bezel(ctx, cx, cy, r, 1);
  let ang = dial(ctx, cx, cy, r, -2.25, 2.25, 0, 240, 40, 10, (v) => (v === 0 ? '' : String(v)), [[56, 110, '#3aa655'], [110, 200, '#d9b23a'], [200, 240, '#c8372d']]);
  needle(ctx, cx, cy, r, ang(clamp(d.kt, 0, 240)), 0.85, INK);
  label(ctx, cx, cy, r, 'AIRSPEED', `${Math.round(d.kt)}`);
  glare(ctx, cx, cy, r);
  // 2 attitude
  cx = cxAt(1);
  bezel(ctx, cx, cy, r, 2);
  attitude(ctx, cx, cy, r, d.pitch, d.bank);
  glare(ctx, cx, cy, r);
  // 3 altimeter (ft), two hands
  cx = cxAt(2);
  bezel(ctx, cx, cy, r, 3);
  dial(ctx, cx, cy, r, 0, TAU * 0.999, 0, 1000, 100, 20, (v) => (v === 1000 ? '' : String(v / 100)));
  needle(ctx, cx, cy, r, ((d.ft % 1000) / 1000) * TAU - Math.PI / 2, 0.86, INK, 2.6);
  needle(ctx, cx, cy, r, ((d.ft % 10000) / 10000) * TAU - Math.PI / 2, 0.55, '#ffb13b', 4.2);
  label(ctx, cx, cy, r, 'ALT ×100 FT', '', 0, -0.27);
  glare(ctx, cx, cy, r);
  // 4 VSI (fpm)
  cx = cxAt(3);
  bezel(ctx, cx, cy, r, 4);
  ang = dial(ctx, cx, cy, r, -1.5 * Math.PI + 0.25, 0.5 * Math.PI - 0.25, -4000, 4000, 1000, 500, (v) => String(Math.abs(v / 1000)));
  needle(ctx, cx, cy, r, ang(clamp(d.fpm, -4000, 4000)), 0.85, INK);
  label(ctx, cx, cy, r, 'VSI', '', 0.5, 0);
  glare(ctx, cx, cy, r);
  // 5 heading
  cx = cxAt(4);
  bezel(ctx, cx, cy, r, 5);
  compass(ctx, cx, cy, r, d.heading);
  glare(ctx, cx, cy, r);
  // 6 g-meter with peak hand
  cx = cxAt(5);
  bezel(ctx, cx, cy, r, 6);
  ang = dial(ctx, cx, cy, r, -2.25, 2.25, -4, 10, 2, 1, (v) => String(v), [[-4, -2, '#c8372d'], [5, 7, '#d9b23a'], [7, 10, '#c8372d']]);
  needle(ctx, cx, cy, r, ang(clamp(d.peakG, -4, 10)), 0.7, '#e0693a', 2);
  needle(ctx, cx, cy, r, ang(clamp(d.g, -4, 10)), 0.85, INK);
  label(ctx, cx, cy, r, 'G', d.g.toFixed(1));
  glare(ctx, cx, cy, r);
  // 7 tachometer
  cx = cxAt(6);
  bezel(ctx, cx, cy, r, 7);
  ang = dial(ctx, cx, cy, r, -2.25, 2.25, 0, 3000, 500, 100, (v) => String(v / 100), [[1800, 2700, '#3aa655'], [2700, 3000, '#c8372d']]);
  needle(ctx, cx, cy, r, ang(clamp(d.rpm, 0, 3000)), 0.85, INK);
  label(ctx, cx, cy, r, 'RPM', `${Math.round(d.rpm / 10) * 10}`);
  glare(ctx, cx, cy, r);
  // 8 fuel
  cx = cxAt(7);
  bezel(ctx, cx, cy, r, 8);
  ang = dial(ctx, cx, cy, r, -2.1, 2.1, 0, 100, 25, 5, (v) => (v === 0 ? 'E' : v === 100 ? 'F' : ''), [[0, d.bingo * 100, '#c8372d'], [d.bingo * 100, 100, '#3aa655']]);
  needle(ctx, cx, cy, r, ang(d.fuel * 100), 0.85, INK);
  label(ctx, cx, cy, r, 'FUEL %', `${Math.round(d.fuel * 100)}`);
  glare(ctx, cx, cy, r);
  // 9 smoke oil
  cx = cxAt(8);
  bezel(ctx, cx, cy, r, 9);
  ang = dial(ctx, cx, cy, r, -2.1, 2.1, 0, 100, 25, 5, (v) => (v === 0 ? 'E' : v === 100 ? 'F' : ''), [[0, 25, '#d9b23a']]);
  needle(ctx, cx, cy, r, ang(d.oil * 100), 0.85, '#bfe6ff');
  label(ctx, cx, cy, r, 'SMOKE OIL', `${Math.round(d.oil * 100)}`);
  glare(ctx, cx, cy, r);
  // 10 oil temperature
  cx = cxAt(9);
  bezel(ctx, cx, cy, r, 10);
  ang = dial(ctx, cx, cy, r, -2.1, 2.1, 40, 140, 20, 10, (v) => String(v), [[60, 110, '#3aa655'], [110, 125, '#d9b23a'], [125, 140, '#c8372d']]);
  needle(ctx, cx, cy, r, ang(clamp(d.oilTemp, 40, 140)), 0.85, INK);
  label(ctx, cx, cy, r, 'OIL °C', `${Math.round(d.oilTemp)}`);
  glare(ctx, cx, cy, r);

  for (let i = 0; i < n; i++) placard(ctx, cxAt(i), cy + r + 4, GAUGE_NAMES[i]);
  if (d.strip) {
    ctx.fillStyle = '#0c0d0c';
    ctx.fillRect(x, y + h - 15, w, 15);
    ctx.fillStyle = '#ffcf7a';
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    // Small caps by spacing: the strip reads as one engraved line.
    ctx.fillText(d.strip.split('').join('\u200a'), x + w / 2, y + h - 7);
  }

  // Trim tab indicator on the plate edge.
  const tx = x + w - 10, ty = y + 14;
  ctx.fillStyle = '#0f1211'; ctx.fillRect(tx - 6, ty, 6, h - 44);
  ctx.fillStyle = '#ffb13b'; ctx.fillRect(tx - 9, ty + (h - 44) * (0.5 - d.trim * 0.4) - 2, 12, 4);
}
