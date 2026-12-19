// Airframes: mass, wing, power, roll rate, smoke capacity and paint. Pure data plus a
// helper that folds hangar refits into the numbers the flight model reads.

export const AIRFRAMES = [
  {
    id: 'layang',
    name: 'LAYANG LX-2',
    role: 'Two-seat display monoplane',
    cost: 0,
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
    shape: { span: 1, length: 1, chord: 1, tail: 1, canopy: 'tandem', blades: 2 },
    paint: { base: '#f2efe6', stripe: '#c8372d', trim: '#1f3d6b', canopy: '#24384f', scheme: 'sunburst' },
  },
  {
    id: 'camar',
    name: 'CAMAR C-4',
    role: 'Long-wing smoke trainer',
    cost: 1500,
    mass: 760, wingArea: 11.6, span: 8.6, length: 6.9,
    clAlpha: 5.4, clMax: 1.4, stallAlpha: 0.27, cd0: 0.027, inducedK: 0.068,
    staticThrust: 4050, propSpeed: 118, rollRate: 2.9, pitchRate: 1.45, yawRate: 0.85, vne: 104,
    fuelCapacity: 140, fuelBurn: 1.0, smokeCapacity: 46, smokeFlow: 0.3,
    shape: { span: 1.13, length: 1.04, chord: 1.08, tail: 1.08, canopy: 'tandem', blades: 2 },
    paint: { base: '#f4f1e8', stripe: '#1f8a8a', trim: '#24425c', canopy: '#2a4660', scheme: 'chevron' },
  },
  {
    id: 'kepodang',
    name: 'KEPODANG K-1',
    role: 'Single-seat unlimited monoplane',
    cost: 3500,
    mass: 640, wingArea: 9.9, span: 7.4, length: 6.3,
    clAlpha: 5.1, clMax: 1.38, stallAlpha: 0.27, cd0: 0.027, inducedK: 0.078,
    staticThrust: 5100, propSpeed: 130, rollRate: 4.4, pitchRate: 1.75, yawRate: 1.0, vne: 118,
    fuelCapacity: 110, fuelBurn: 1.15, smokeCapacity: 32, smokeFlow: 0.28,
    shape: { span: 0.97, length: 0.95, chord: 1.02, tail: 1.1, canopy: 'single', blades: 3 },
    paint: { base: '#f7c531', stripe: '#1b1b1f', trim: '#c0392b', canopy: '#1d2c3c', scheme: 'checker' },
  },
  {
    id: 'rajawali',
    name: 'RAJAWALI R-300',
    role: 'Heavy six-cylinder show plane',
    cost: 6000,
    mass: 860, wingArea: 11.2, span: 8.1, length: 7.1,
    clAlpha: 5.2, clMax: 1.36, stallAlpha: 0.26, cd0: 0.029, inducedK: 0.072,
    staticThrust: 6100, propSpeed: 136, rollRate: 3.8, pitchRate: 1.6, yawRate: 0.95, vne: 124,
    fuelCapacity: 165, fuelBurn: 1.35, smokeCapacity: 44, smokeFlow: 0.32,
    shape: { span: 1.07, length: 1.08, chord: 1.05, tail: 1.05, canopy: 'single', blades: 3 },
    paint: { base: '#8f1f24', stripe: '#f1e6cf', trim: '#2a2a2e', canopy: '#1c2a38', scheme: 'sunburst' },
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
