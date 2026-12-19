// The ground the aircraft can touch, per venue: a coastal plain, the sea beyond a
// coastline shaped by the venue's terrain data, and the runway surface. Scenery height
// (hills, the volcano) lives in the renderer's skyline, far outside the display box.

import { RUNWAY } from './display-box.js';

/** The terrain used when a caller has no venue (the first venue's coast). */
export const DEFAULT_TERRAIN = { coast: [820, 110, 520, 55, 190] };

/** z of the coastline at a given x for a venue terrain: the sea lies north of it. */
export function coastZ(x, T = DEFAULT_TERRAIN) {
  const [base, a1, p1, a2, p2] = T.coast;
  let z = base + a1 * Math.sin(x / p1) + a2 * Math.sin(x / p2 + 1.3);
  if (T.bay) z -= T.bay.depth * Math.exp(-(((x - T.bay.x) / T.bay.width) ** 2)); // harbour bay
  return z;
}

/** What lies under (x, z): height, whether it is runway, whether it is sea. */
export function groundAt(x, z, T = DEFAULT_TERRAIN) {
  const runway = Math.abs(x) <= RUNWAY.halfLength && Math.abs(z - RUNWAY.z) <= RUNWAY.halfWidth;
  const sea = z > coastZ(x, T);
  return { h: 0, runway, sea };
}

/** A ground lookup bound to one venue's terrain, for the flight model. */
export const groundFor = (T) => (x, z) => groundAt(x, z, T);
