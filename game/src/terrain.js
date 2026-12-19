// The ground the aircraft can touch: a flat coastal plain, the sea beyond the coast,
// and the runway surface. Scenery height (hills, the volcano) lives in the renderer's
// skyline and is far outside the display box.

import { RUNWAY } from './display-box.js';

/** z of the coastline at a given x: the sea lies north of it. */
export function coastZ(x) {
  return 860 + 120 * Math.sin(x / 520) + 60 * Math.sin(x / 190 + 1.3);
}

/** What lies under (x, z): height, whether it is runway, whether it is sea. */
export function groundAt(x, z) {
  const runway = Math.abs(x) <= RUNWAY.halfLength && Math.abs(z - RUNWAY.z) <= RUNWAY.halfWidth;
  const sea = z > coastZ(x);
  return { h: 0, runway, sea };
}
