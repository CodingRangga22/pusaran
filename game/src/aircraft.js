// Airframes: mass, wing, power, roll rate, smoke capacity and paint. Pure data plus a
// helper that folds hangar refits into the numbers the flight model reads.

export const AIRFRAMES = [
  {
    id: 'layang',
    name: 'LAYANG LX-2',
    role: 'Two-seat display monoplane',
    mass: 720, // kg, with pilot
    wingArea: 10.4, // m^2
    span: 7.6, // m
    length: 6.6,
    clAlpha: 5.2, // per radian
    clMax: 1.35,
    stallAlpha: 0.26, // radians
    cd0: 0.028,
    inducedK: 0.075,
    staticThrust: 4300, // N
    propSpeed: 125, // m/s at which the prop stops pulling
    rollRate: 3.4, // rad/s at full aileron
    pitchRate: 1.55,
    yawRate: 0.9,
    vne: 112, // m/s, never exceed
    fuelCapacity: 120, // litres
    fuelBurn: 1.1, // litres per minute per percent throttle / 100 scaling below
    smokeCapacity: 36, // litres of smoke oil
    smokeFlow: 0.3, // litres per second with smoke on
    paint: { base: '#f2efe6', stripe: '#c8372d', trim: '#1f3d6b', canopy: '#24384f' },
  },
];

export function airframeById(id) {
  return AIRFRAMES.find((a) => a.id === id) ?? AIRFRAMES[0];
}

/** The airframe with each fitted refit's changes applied (multipliers and additions). */
export function tunedAirframe(base, refits = []) {
  const plane = { ...base, paint: { ...base.paint } };
  for (const refit of refits) {
    for (const [key, change] of Object.entries(refit.effect ?? {})) {
      if (key === 'paint') Object.assign(plane.paint, change);
      else if (typeof change === 'number' && typeof plane[key] === 'number') plane[key] *= change;
    }
  }
  return plane;
}
