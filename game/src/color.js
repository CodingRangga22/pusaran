// Colour helpers for the painterly look: parse, mix, shade, and haze by distance.

const cache = new Map();

export function rgb(hex) {
  let c = cache.get(hex);
  if (!c) {
    const h = hex.replace('#', '');
    c = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    cache.set(hex, c);
  }
  return c;
}

export const css = (c, a = 1) => (a >= 1 ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})` : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`);

export function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function shade(c, k) {
  return [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
}

/** Warm the light side and cool the dark side, by how lit a surface is (0..1). */
export function lit(base, light, warmth, sunColor = [255, 214, 160], skyColor = [120, 150, 200]) {
  const amb = mix(shade(base, 0.42), mix(shade(base, 0.42), skyColor, 0.12), 1);
  const sun = mix(base, mix(base, sunColor, 0.35 * warmth), 1);
  return mix(amb, shade(sun, 1.05), light);
}

/** Fade a colour into the haze with distance (metres). */
export function hazed(c, haze, dist, scale = 5200) {
  const t = 1 - Math.exp(-dist / scale);
  return mix(c, haze, Math.min(0.92, t));
}
