// The cockpit view: glare on the canopy glass, the canopy frame, and the lit instrument
// panel in the foreground (a glareshield coaming with annunciators and the radio stack over
// the gauge strip the HUD draws). Drawn over the world, under the HUD.

import { fuelFraction, oilFraction } from './fuel-smoke.js';

const TAU = Math.PI * 2;
/** Where the coaming starts at the screen edge and at the centre (its top edge is a curve). */
export const COAMING = { edge: 592, mid: 556 };

/** y of the coaming's top edge at screen x. */
function coamingY(x, W) {
  const t = (x - W / 2) / (W / 2);
  return COAMING.mid + (COAMING.edge - COAMING.mid) * t * t;
}

/** Light on the glass: the sun's bloom and flare when it is ahead, and broad sky streaks. */
function glass(ctx, W, H, P, scene) {
  const sun = scene.light.night ? null : P.projectDir(scene.sunDir);
  ctx.save();
  if (!scene.light.night) {
    // The tinted sun band across the top of the canopy: it turns the glare-washed sky blue.
    const t = ctx.createLinearGradient(0, 0, 0, 330);
    t.addColorStop(0, 'rgba(70,135,215,0.85)');
    t.addColorStop(0.55, 'rgba(120,175,235,0.45)');
    t.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = t;
    ctx.fillRect(0, 0, W, 330);
  }
  ctx.globalCompositeOperation = 'screen';
  if (sun && sun.x > -300 && sun.x < W + 300 && sun.y > -300 && sun.y < H) {
    const g = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, 200);
    g.addColorStop(0, 'rgba(255,226,170,0.32)');
    g.addColorStop(0.25, 'rgba(255,205,140,0.08)');
    g.addColorStop(1, 'rgba(255,200,140,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  // One thin glare streak across the curved glass.
  const g = ctx.createLinearGradient(820, 0, 846, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,250,240,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(820, 40); ctx.lineTo(846, 40); ctx.lineTo(626, 560); ctx.lineTo(600, 560);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** The windscreen post's inner edge (left side, x from the screen edge) at parameter t, 0 at the coaming. */
function postEdge(t, W) {
  const x0 = 64, y0 = coamingY(64, W) - 4, u = 1 - t;
  return { x: u * u * x0 + 2 * u * t * 150 + t * t * 330, y: u * u * y0 + 2 * u * t * 210 + t * t * 30 };
}

/** Points of the post's inner edge between two heights, x shifted by dx (left-side coordinates). */
function edgeBetween(W, yLow, yHigh, dx) {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const p = postEdge(i / 40, W);
    if (p.y <= yLow && p.y >= yHigh) pts.push({ x: p.x + dx, y: p.y });
  }
  return pts;
}

/** Warm panel light rising from the coaming onto whatever was just filled. */
function panelGlow(ctx, x, y, r, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(255,176,80,${a})`);
  g.addColorStop(0.55, `rgba(255,160,70,${a * 0.35})`);
  g.addColorStop(1, 'rgba(255,160,70,0)');
  ctx.fillStyle = g;
  ctx.fill();
}

function placard(ctx, x, y, w, lines, bg = '#d9d2bf', fg = '#1b1a16') {
  const h = 6 + lines.length * 12;
  ctx.fillStyle = '#0b0c0c';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fg;
  ctx.font = 'bold 9px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, x + w / 2, y + 9 + i * 12));
  // Screw heads at the corners.
  ctx.fillStyle = '#6b6a63';
  for (const [sx, sy] of [[x + 3, y + 3], [x + w - 3, y + 3], [x + 3, y + h - 3], [x + w - 3, y + h - 3]]) { ctx.beginPath(); ctx.arc(sx, sy, 1.2, 0, TAU); ctx.fill(); }
}

/**
 * The canopy frame either side of the windscreen: the post, a quarter window behind it, the
 * side rail, a mirror or placards up top, the trim wheel or canopy latch low down, all lit
 * warm from below by the panel lights. Drawn in left-side coordinates, mirrored for the right.
 */
function frame(ctx, W) {
  const winTop = 112, winLow = 468, sill = 22;
  for (const side of [-1, 1]) {
    const X = (x) => (side < 0 ? x : W - x);
    const path = (pts) => { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(X(p.x), p.y) : ctx.moveTo(X(p.x), p.y))); ctx.closePath(); };
    const outline = [{ x: 0, y: coamingY(0, W) - 4 }, ...edgeBetween(W, 999, 0, 0), { x: 360, y: 0 }, { x: 0, y: 0 }];
    // The quarter window: glass between the side rail and the post member.
    const inner = edgeBetween(W, winLow, winTop, -46);
    const win = [{ x: sill, y: winLow }, ...inner, { x: sill, y: 196 }];
    // 1. Painted metal of the frame, with the quarter window cut out of it.
    ctx.save();
    ctx.beginPath();
    outline.forEach((p, i) => (i ? ctx.lineTo(X(p.x), p.y) : ctx.moveTo(X(p.x), p.y)));
    ctx.closePath();
    win.slice().reverse().forEach((p, i) => (i ? ctx.lineTo(X(p.x), p.y) : ctx.moveTo(X(p.x), p.y)));
    ctx.closePath();
    const g = ctx.createLinearGradient(X(0), 0, X(300), 0);
    g.addColorStop(0, '#2b3135'); g.addColorStop(0.6, '#3a4247'); g.addColorStop(1, '#4a5257');
    ctx.fillStyle = g;
    ctx.fill('evenodd');
    ctx.clip('evenodd');
    ctx.beginPath(); ctx.rect(0, 0, W, ctx.canvas.height);
    panelGlow(ctx, X(70), 620, 460, 0.34);
    // The post member's highlight running up its length, and rivets along it.
    ctx.strokeStyle = 'rgba(255,214,160,0.22)'; ctx.lineWidth = 3;
    const mid = edgeBetween(W, 590, 20, -23);
    ctx.beginPath(); mid.forEach((p, i) => (i ? ctx.lineTo(X(p.x), p.y) : ctx.moveTo(X(p.x), p.y))); ctx.stroke();
    ctx.fillStyle = 'rgba(16,18,19,0.8)';
    for (const p of edgeBetween(W, 560, 40, -10).filter((_, i) => i % 2 === 0)) { ctx.beginPath(); ctx.arc(X(p.x), p.y, 1.8, 0, TAU); ctx.fill(); }
    ctx.restore();
    // 2. The quarter window: a faint blue tint, one reflection, a rubber seal and a lit inner lip.
    path(win);
    ctx.fillStyle = 'rgba(150,200,230,0.08)';
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0a0c0d'; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,214,160,0.3)'; ctx.lineWidth = 1.5;
    path(win.map((p) => ({ x: p.x + 4, y: p.y })));
    ctx.stroke();
    ctx.save();
    path(win); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(X(40), 420); ctx.lineTo(X(190), 150); ctx.stroke();
    ctx.restore();
    // 3. The side rail (canopy sill) across the bottom of the quarter window, with rivets.
    ctx.beginPath();
    ctx.moveTo(X(0), winLow + 4); ctx.lineTo(X(postEdge(0.155, W).x), winLow + 4); ctx.lineTo(X(postEdge(0.12, W).x), winLow + 30); ctx.lineTo(X(0), winLow + 30); ctx.closePath();
    const rg = ctx.createLinearGradient(0, winLow + 4, 0, winLow + 30);
    rg.addColorStop(0, '#5b6368'); rg.addColorStop(0.4, '#40474b'); rg.addColorStop(1, '#22272a');
    ctx.fillStyle = rg; ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,140,0.45)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(X(0), winLow + 5); ctx.lineTo(X(postEdge(0.155, W).x), winLow + 5); ctx.stroke();
    ctx.fillStyle = '#1a1d1f';
    for (let x = 10; x < postEdge(0.12, W).x - 6; x += 16) { ctx.beginPath(); ctx.arc(X(x), winLow + 18, 1.8, 0, TAU); ctx.fill(); }
    if (side < 0) {
      // Left: the rear-view mirror on its stalk, and the trim wheel below the rail.
      ctx.fillStyle = '#16191b';
      ctx.fillRect(X(162) - 3, 0, 6, 44);
      ctx.fillStyle = '#0c0e0f';
      ctx.beginPath(); ctx.roundRect(X(96), 40, 144, 52, 10); ctx.fill();
      const mg = ctx.createLinearGradient(0, 45, 0, 87);
      mg.addColorStop(0, '#8fc4ea'); mg.addColorStop(0.55, '#d9e7ee'); mg.addColorStop(0.62, '#6f9a63'); mg.addColorStop(1, '#4d7346');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.roundRect(X(96) + 5, 45, 134, 42, 7); ctx.fill();
      // The fin and tailplane seen in the mirror.
      ctx.fillStyle = '#c8402f';
      ctx.beginPath(); ctx.moveTo(X(96) + 66, 87); ctx.lineTo(X(96) + 74, 58); ctx.lineTo(X(96) + 82, 58); ctx.lineTo(X(96) + 86, 87); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e9e3d6';
      ctx.fillRect(X(96) + 30, 80, 92, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.moveTo(X(96) + 14, 45); ctx.lineTo(X(96) + 40, 45); ctx.lineTo(X(96) + 20, 87); ctx.lineTo(X(96) + 6, 87); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,214,160,0.4)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(X(96), 40, 144, 52, 10); ctx.stroke();
      // Trim wheel, edge on, its ridged rim catching the panel light; a white index on it.
      const tx = 8, ty = winLow + 38, tw = 36, th = 78;
      const tg = ctx.createLinearGradient(tx, 0, tx + tw, 0);
      tg.addColorStop(0, '#15181a'); tg.addColorStop(0.45, '#3c4448'); tg.addColorStop(1, '#101214');
      ctx.fillStyle = '#08090a';
      ctx.beginPath(); ctx.roundRect(tx - 4, ty - 4, tw + 8, th + 8, 6); ctx.fill();
      ctx.fillStyle = tg;
      ctx.beginPath(); ctx.roundRect(tx, ty, tw, th, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(255,190,120,0.35)'; ctx.lineWidth = 1;
      for (let y = ty + 5; y < ty + th - 2; y += 6) { ctx.beginPath(); ctx.moveTo(tx + 3, y); ctx.lineTo(tx + tw - 3, y); ctx.stroke(); }
      ctx.fillStyle = '#f2efe6';
      ctx.fillRect(tx + 2, ty + 34, tw - 4, 4);
      placard(ctx, 46, winLow + 8, 34, ['TRIM'], '#1c2022', '#e6dfcc');
    } else {
      // Right: the placards up top, and the red canopy latch below the rail.
      placard(ctx, X(250), 40, 150, ['VA 135 KT  ·  VNE 220 KT', 'SMOKE OIL: DISPLAY ONLY', 'NO SMOKE OVER THE CROWD']);
      const lx = X(14), ly = winLow + 44;
      ctx.fillStyle = '#08090a';
      ctx.beginPath(); ctx.arc(lx, ly, 9, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#b3261e'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx - 34, ly + 40); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,170,140,0.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lx - 3, ly + 2); ctx.lineTo(lx - 33, ly + 37); ctx.stroke();
      placard(ctx, X(84), winLow + 8, 72, ['CANOPY LOCK'], '#b3261e', '#fff4e6');
    }
    // 4. The lit edge where the post meets the windscreen.
    ctx.strokeStyle = 'rgba(255,214,160,0.45)'; ctx.lineWidth = 2;
    const e = edgeBetween(W, 999, 0, 0);
    ctx.beginPath(); e.forEach((p, i) => (i ? ctx.lineTo(X(p.x), p.y) : ctx.moveTo(X(p.x), p.y))); ctx.stroke();
  }
  // The top bow across the canopy, behind the heading ribbon, with its lit lower edge and rivets.
  const bg = ctx.createLinearGradient(0, 0, 0, 64);
  bg.addColorStop(0, '#22282b'); bg.addColorStop(1, '#3a4246');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 22); ctx.quadraticCurveTo(W / 2, 64, 0, 22); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,160,0.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, 22); ctx.quadraticCurveTo(W / 2, 64, W, 22); ctx.stroke();
}

function lamp(ctx, x, y, w, h, label, on, color) {
  ctx.fillStyle = '#0b0c0c';
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  if (on) {
    ctx.save();
    ctx.shadowColor = color; ctx.shadowBlur = 10;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  } else {
    ctx.fillStyle = '#2a2d2b';
    ctx.fillRect(x, y, w, h);
  }
  ctx.fillStyle = on ? '#14110b' : '#7d827c';
  ctx.font = 'bold 10px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 0.5);
}

function digits(ctx, x, y, w, h, s, color = '#ffb347') {
  ctx.fillStyle = '#080907';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#3a3f3c'; ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.save();
  ctx.shadowColor = color; ctx.shadowBlur = 8;
  ctx.fillStyle = color;
  ctx.font = 'bold 16px "Courier New", monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(s, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

function toggle(ctx, x, y, up, label) {
  ctx.fillStyle = '#0d0f0f';
  ctx.beginPath(); ctx.arc(x, y, 6, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#c9ccc6'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + (up ? -11 : 11)); ctx.stroke();
  ctx.fillStyle = '#d9d2bf';
  ctx.font = 'bold 9px Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y + 19);
}

/** The coaming: glareshield lip, panel lights under it, annunciators and the radio stack. */
function coaming(ctx, W, H, top, run) {
  const bottom = top;
  ctx.beginPath();
  ctx.moveTo(0, coamingY(0, W));
  for (let x = 0; x <= W; x += 32) ctx.lineTo(x, coamingY(x, W));
  ctx.lineTo(W, bottom); ctx.lineTo(0, bottom); ctx.closePath();
  const g = ctx.createLinearGradient(0, COAMING.mid, 0, bottom);
  g.addColorStop(0, '#2c3230'); g.addColorStop(1, '#1d2221');
  ctx.fillStyle = g;
  ctx.fill();
  // The glareshield lip: a dark padded edge, then the panel lights glowing under it.
  ctx.lineWidth = 12; ctx.strokeStyle = '#0d0f10';
  ctx.beginPath();
  for (let x = 0; x <= W; x += 32) (x ? ctx.lineTo(x, coamingY(x, W) + 3) : ctx.moveTo(x, coamingY(x, W) + 3));
  ctx.stroke();
  const glow = ctx.createLinearGradient(0, COAMING.mid + 8, 0, COAMING.mid + 70);
  glow.addColorStop(0, 'rgba(255,176,80,0.32)');
  glow.addColorStop(1, 'rgba(255,176,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 32) (x ? ctx.lineTo(x, coamingY(x, W) + 9) : ctx.moveTo(x, coamingY(x, W) + 9));
  ctx.lineTo(W, bottom); ctx.lineTo(0, bottom); ctx.closePath();
  ctx.fill();

  // Left: the annunciator block.
  const f = run.flight;
  const lamps = [
    ['SMOKE', run.smokeOn, '#7be08f'], ['GATE', run.phase === 'transit', '#ffc23d'], ['FUEL LO', fuelFraction(run.use) < 0.25, '#ffb13b'], ['OIL LO', oilFraction(run.use) < 0.25, '#ffb13b'],
    ['STALL', f.stalled, '#ff5a48'], ['G LIMIT', Math.abs(f.gLoad) > 6, '#ff5a48'], ['TRIM', Boolean(run.trimOn), '#9fd3ff'], ['GEN', true, '#7be08f'],
  ];
  const ax = 28, ay = coamingY(28, W) + 10;
  lamps.forEach(([label, on, color], i) => lamp(ctx, ax + (i % 4) * 64, ay + Math.floor(i / 4) * 24, 58, 18, label, on, color));
  // Right: the radio stack, transponder and switches.
  const rx = W - 300, ry = coamingY(W - 300, W) + 14;
  ctx.fillStyle = '#101312';
  ctx.fillRect(rx - 6, ry - 4, 286, 54);
  ctx.fillStyle = '#9aa39b'; ctx.font = 'bold 9px Arial, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('COM', rx, ry + 4); ctx.fillText('XPDR', rx + 150, ry + 4);
  digits(ctx, rx, ry + 12, 128, 26, '118.300');
  digits(ctx, rx + 150, ry + 12, 82, 26, '7000', '#7be08f');
  ctx.fillStyle = '#7be08f';
  ctx.beginPath(); ctx.arc(rx + 254, ry + 25, 5, 0, TAU); ctx.fill();
  const sy = ry + 58;
  [['MAG', true], ['FUEL', true], ['SMOKE', run.smokeOn], ['STROBE', true], ['NAV', true]].forEach(([l, up], i) => toggle(ctx, rx + 20 + i * 54, sy, up, l));
}

/** The whole cockpit over the world: glass, frame, coaming. */
export function drawCockpit(ctx, W, H, P, scene, run, panelTop) {
  glass(ctx, W, H, P, scene);
  frame(ctx, W);
  coaming(ctx, W, H, panelTop, run);
}
