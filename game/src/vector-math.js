// Small 3-vector helpers shared by the flight model, traces and renderer.
// World axes: x = east (along the show axis), y = up, z = north (away from the crowd).

export const v3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
export const add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
export const scale = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
export const addScaled = (a, b, s) => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s });
export const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
export const length = (a) => Math.hypot(a.x, a.y, a.z);
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export function normalize(a) {
  const l = length(a);
  return l > 1e-9 ? { x: a.x / l, y: a.y / l, z: a.z / l } : { x: 0, y: 0, z: 0 };
}
export const lerp = (a, b, t) => a + (b - a) * t;
export const lerpVec = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
export const clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Component of `a` perpendicular to the unit vector `n`. */
export const reject = (a, n) => addScaled(a, n, -dot(a, n));

/** Signed angle (radians) from `a` to `b` about the unit axis `n`. */
export function signedAngle(a, b, n) {
  return Math.atan2(dot(cross(a, b), n), dot(a, b));
}

/** Rotate vector `a` about unit axis `n` by `ang` radians (Rodrigues). */
export function rotateAbout(a, n, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const k = cross(n, a);
  const d = dot(n, a) * (1 - c);
  return { x: a.x * c + k.x * s + n.x * d, y: a.y * c + k.y * s + n.y * d, z: a.z * c + k.z * s + n.z * d };
}

export const MS_TO_KT = 1.943844;
export const M_TO_FT = 3.28084;
export const DEG = Math.PI / 180;

/** Compass heading in degrees (0 = north, 90 = east) of a direction vector. */
export function headingOf(dir) {
  const h = Math.atan2(dir.x, dir.z) / DEG;
  return (h + 360) % 360;
}
