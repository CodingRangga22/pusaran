// Chase and cockpit cameras, with lead, smoothing and shake, and the perspective
// projector every renderer uses to put world points on the screen.

import { add, addScaled, clamp, cross, dot, lerpVec, normalize, scale, sub, v3 } from './vector-math.js';

export function createCamera(width, height) {
  return {
    mode: 'chase', // 'chase' | 'cockpit' | 'orbit'
    pos: v3(0, 200, 0),
    fwd: v3(1, 0, 0),
    up: v3(0, 1, 0),
    right: v3(0, 0, -1),
    fov: 62,
    width,
    height,
    shake: 0,
    orbit: { yaw: 0.6, pitch: 0.25, dist: 34 },
    chaseBack: 18,
    chaseUp: 5,
    initialised: false,
  };
}

/** Follow the aircraft. `dt` smooths the chase; `t` drives shake. */
export function updateCamera(cam, flight, dt, t) {
  const f = flight;
  if (cam.mode === 'cockpit') {
    cam.pos = addScaled(addScaled(f.pos, f.up, 0.95), f.fwd, -0.4);
    cam.fwd = f.fwd;
    cam.up = f.up;
    cam.fov = 74;
  } else {
    let want;
    let look;
    if (cam.mode === 'orbit') {
      const o = cam.orbit;
      const back = normalize(v3(-f.fwd.x, 0, -f.fwd.z));
      const side = cross(v3(0, 1, 0), back);
      const dir = normalize(add(add(scale(back, Math.cos(o.yaw)), scale(side, Math.sin(o.yaw))), v3(0, Math.tan(o.pitch), 0)));
      want = addScaled(f.pos, dir, o.dist);
      look = f.pos;
    } else {
      // Behind and above, in a frame that follows the flight path but only half the bank.
      const vel = normalize(f.vel);
      const upBlend = normalize(add(scale(f.up, 0.55), v3(0, 0.45, 0)));
      want = addScaled(addScaled(f.pos, vel, -cam.chaseBack), upBlend, cam.chaseUp);
      look = addScaled(f.pos, vel, 14);
    }
    const k = cam.initialised ? 1 - Math.exp(-dt * 6) : 1;
    cam.pos = lerpVec(cam.pos, want, k);
    const fwd = normalize(sub(look, cam.pos));
    const upHint = cam.mode === 'orbit' ? v3(0, 1, 0) : normalize(add(scale(f.up, 0.35), v3(0, 0.65, 0)));
    const right = normalize(cross(upHint, fwd));
    cam.fwd = fwd;
    cam.right = right;
    cam.up = cross(fwd, right);
    cam.fov = 62;
  }
  if (cam.mode === 'cockpit') cam.right = normalize(cross(cam.up, cam.fwd));
  cam.initialised = true;

  // Shake from g-load, the stall buffet and the ground roll.
  const buffet = (f.stalled ? 0.5 : 0) + clamp((Math.abs(f.gLoad) - 4) * 0.06, 0, 0.3) + (f.onGround ? clamp(f.airspeed / 120, 0, 0.25) : 0);
  cam.shake = buffet;
  if (buffet > 0) {
    const s = buffet * 0.12;
    cam.pos = add(cam.pos, v3(Math.sin(t * 47) * s, Math.sin(t * 59 + 1) * s, Math.sin(t * 53 + 2) * s));
  }
  return cam;
}

/** The projector for this frame: world point -> {x, y, z} on screen, or null behind the camera. */
export function projector(cam) {
  const focal = (cam.height / 2) / Math.tan(((cam.fov * Math.PI) / 180) / 2);
  const cx = cam.width / 2, cy = cam.height / 2;
  const { pos, fwd, right, up } = cam;
  const near = 0.5;
  const toCam = (p) => {
    const d = sub(p, pos);
    return { x: dot(d, right), y: dot(d, up), z: dot(d, fwd) };
  };
  const fromCam = (c) => ({ x: cx + (focal * c.x) / c.z, y: cy - (focal * c.y) / c.z, z: c.z });
  return {
    focal, cx, cy, near, cam,
    toCam,
    fromCam,
    project(p) {
      const c = toCam(p);
      if (c.z < near) return null;
      return fromCam(c);
    },
    /** A direction at infinity (sky, skyline, sun). */
    projectDir(d) {
      const c = { x: dot(d, right), y: dot(d, up), z: dot(d, fwd) };
      if (c.z < 0.02) return null;
      return fromCam(c);
    },
    /** Project a world polygon, clipped against the near plane. Returns screen points or null. */
    polygon(points) {
      const cs = points.map(toCam);
      const out = [];
      for (let i = 0; i < cs.length; i++) {
        const a = cs[i], b = cs[(i + 1) % cs.length];
        const ain = a.z >= near, bin = b.z >= near;
        if (ain) out.push(a);
        if (ain !== bin) {
          const t = (near - a.z) / (b.z - a.z);
          out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: near });
        }
      }
      if (out.length < 3) return null;
      return out.map(fromCam);
    },
    depth(p) {
      return dot(sub(p, pos), fwd);
    },
  };
}
