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
  ctx.globalCompositeOperation = 'screen';
  if (sun && sun.x > -300 && sun.x < W + 300 && sun.y > -300 && sun.y < H) {
    const g = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, 320);
    g.addColorStop(0, 'rgba(255,226,170,0.5)');
    g.addColorStop(0.2, 'rgba(255,205,140,0.16)');
    g.addColorStop(1, 'rgba(255,200,140,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Flare ghosts along the line from the sun through the centre of the glass.
    const cx = W / 2, cy = H * 0.42;
    for (const [k, r, a] of [[0.55, 26, 0.16], [0.9, 12, 0.22], [1.35, 44, 0.1], [1.7, 18, 0.14]]) {
      const x = sun.x + (cx - sun.x) * k * 2 * 0.5, y = sun.y + (cy - sun.y) * k;
      const gg = ctx.createRadialGradient(x, y, 0, x, y, r);
      gg.addColorStop(0, `rgba(190,230,255,${a})`);
      gg.addColorStop(1, 'rgba(190,230,255,0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
  }
  // Streaks of reflected sky across the curved glass.
  for (const [x0, w, a] of [[170, 120, 0.09], [330, 40, 0.07], [880, 150, 0.06], [1090, 50, 0.08]]) {
    const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(235,245,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, 0); ctx.lineTo(x0 + w, 0);
    ctx.lineTo(x0 + w - 260, H); ctx.lineTo(x0 - 260, H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

/** The canopy frame: two windscreen posts rising from the coaming into the top bow. */
function frame(ctx, W) {
  const post = (side) => {
    const x0 = side < 0 ? 0 : W, s = -side; // s points into the screen
    ctx.beginPath();
    ctx.moveTo(x0, coamingY(x0, W) - 4);
    ctx.lineTo(x0 + s * 64, coamingY(x0 + s * 64, W) - 4);
    ctx.quadraticCurveTo(x0 + s * 150, 210, x0 + s * 330, 30);
    ctx.lineTo(x0 + s * 360, 0);
    ctx.lineTo(x0, 0);
    ctx.closePath();
  };
  for (const side of [-1, 1]) {
    post(side);
    const g = ctx.createLinearGradient(side < 0 ? 0 : W, 0, side < 0 ? 200 : W - 200, 0);
    g.addColorStop(0, '#0c0e0f'); g.addColorStop(0.75, '#1d2225'); g.addColorStop(1, '#2a3034');
    ctx.fillStyle = g;
    ctx.fill();
    // A lit edge where the post meets the glass.
    ctx.strokeStyle = 'rgba(255,214,160,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath();
    const x0 = side < 0 ? 0 : W, s = -side;
    ctx.moveTo(x0 + s * 64, coamingY(x0 + s * 64, W) - 4);
    ctx.quadraticCurveTo(x0 + s * 150, 210, x0 + s * 330, 30);
    ctx.stroke();
  }
  // The top bow across the canopy, behind the heading ribbon.
  ctx.fillStyle = '#15191b';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 22); ctx.quadraticCurveTo(W / 2, 64, 0, 22); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,160,0.25)'; ctx.lineWidth = 1.5;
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
