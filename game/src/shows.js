// Venues, shows and figure sequences, all as data. Each venue has its own terrain
// (coastline, bay, hills, volcano, forest, town or harbour), its own light (haze and
// palette over the time of day) and its prevailing wind. Each show has its own wind,
// light, crowd, programme, decision moments and special act: the formation pass, the
// ribbon cut, the night show and the dead-stick demo. Programme length trims or extends.

export const VENUES = [
  {
    id: 'selasih',
    name: 'TELUK SELASIH',
    place: 'Coastal airfield · harbour town · runway 09/27',
    volcano: 'GUNUNG RARUM',
    terrain: { coast: [840, 80, 520, 40, 190], bay: { x: 900, width: 700, depth: 240 }, volcanoAz: 38, hills: 1, forest: 0.45, town: { x: 1050, size: 1.2, harbour: true } },
    palette: { sea: '#2d7686', land: '#8b8d4c', beach: '#e8cf9a', haze: '#f0d6b4' },
    wind: { fromDeg: 20, kt: 8 },
    shows: [
      {
        id: 'selasih-1', name: 'Morning Climb-Out', kind: 'COMPULSORY',
        light: 'morning', crowd: 0.55,
        wind: { fromDeg: 20, kt: 6 },
        figures: ['loop', 'slowRoll', 'halfCuban', 'barrelRoll'],
        extra: ['invertedPass', 'loop'],
        oil: 1, fuel: 1,
        decisions: [{ at: 2, kind: 'gust', kt: 14, fromDeg: 350 }],
      },
      {
        id: 'selasih-2', name: 'Noon Crosswind', kind: 'ADVANCED',
        light: 'noon', crowd: 0.75,
        wind: { fromDeg: 345, kt: 12 },
        figures: ['cubanEight', 'knifeEdge', 'humpty', 'fourPointRoll', 'invertedPass'],
        extra: ['slowRoll', 'barrelRoll'],
        oil: 0.95, fuel: 0.9,
        decisions: [{ at: 1, kind: 'gust', kt: 18, fromDeg: 330 }, { at: 3, kind: 'oil' }],
      },
      {
        id: 'selasih-3', name: 'Golden Hour Freestyle', kind: 'FREESTYLE',
        light: 'evening', crowd: 0.9,
        wind: { fromDeg: 60, kt: 9 },
        figures: ['avalanche', 'loop', 'cubanEight', 'slowRoll', 'humpty', 'barrelRoll'],
        extra: ['knifeEdge', 'halfCuban'],
        oil: 0.82, fuel: 0.85,
        decisions: [{ at: 2, kind: 'fatigue', swapTo: 'halfCuban' }, { at: 4, kind: 'oil' }],
      },
      {
        id: 'selasih-4', name: 'Festival Finale', kind: 'UNLIMITED',
        light: 'dusk', crowd: 1,
        wind: { fromDeg: 330, kt: 14 },
        figures: ['cubanEight', 'avalanche', 'humpty', 'knifeEdge', 'fourPointRoll', 'invertedPass', 'loop'],
        extra: ['halfCuban', 'barrelRoll'],
        oil: 0.8, fuel: 0.85,
        decisions: [{ at: 1, kind: 'gust', kt: 20, fromDeg: 320 }, { at: 3, kind: 'fatigue', swapTo: 'slowRoll' }, { at: 5, kind: 'oil' }],
      },
    ],
  },
  {
    id: 'kenari',
    name: 'PULAU KENARI',
    place: 'Island strip · turquoise lagoon · fishing village',
    volcano: 'GUNUNG API KENARI',
    terrain: { coast: [760, 50, 400, 30, 150], volcanoAz: 300, hills: 0.55, forest: 0.2, palms: 2, town: { x: -900, size: 0.9, harbour: true } },
    // The vivid venue: saturated lagoon, green island, little haze.
    // deep: the channel beyond the reef, a darker blue past the turquoise shallows.
    palette: { sea: '#12bdb5', deep: '#0b5a96', land: '#3f9a2a', beach: '#f8e4b0', haze: '#e9e2cc', mix: 0.9, clear: 0.7 },
    wind: { fromDeg: 110, kt: 10 },
    shows: [
      {
        id: 'kenari-1', name: 'Lagoon Formation', kind: 'FORMATION', special: 'formation',
        light: 'morning', crowd: 0.6,
        wind: { fromDeg: 110, kt: 8 },
        figures: ['formationPass', 'loop', 'slowRoll', 'formationPass'],
        extra: ['barrelRoll', 'immelmann'],
        oil: 1, fuel: 1,
        decisions: [{ at: 2, kind: 'gust', kt: 15, fromDeg: 130 }],
      },
      {
        id: 'kenari-2', name: 'Reef Ribbon Cut', kind: 'RIBBON CUT', special: 'ribbon',
        light: 'afternoon', crowd: 0.8,
        wind: { fromDeg: 95, kt: 11 },
        figures: ['immelmann', 'ribbonCut', 'barrelRoll', 'doubleRoll'],
        extra: ['loop', 'invertedPass'],
        oil: 0.95, fuel: 0.95,
        decisions: [{ at: 2, kind: 'oil' }],
      },
      {
        id: 'kenari-3', name: 'Trade-Wind Advanced', kind: 'ADVANCED',
        light: 'evening', crowd: 0.85,
        wind: { fromDeg: 120, kt: 15 },
        figures: ['reverseHalfCuban', 'squareLoop', 'eightPointRoll', 'humpty', 'splitS'],
        extra: ['knifeEdge', 'loop'],
        oil: 0.85, fuel: 0.9,
        decisions: [{ at: 1, kind: 'gust', kt: 19, fromDeg: 140 }, { at: 3, kind: 'fatigue', swapTo: 'halfCuban' }],
      },
      {
        id: 'kenari-4', name: 'Lantern Lagoon Night', kind: 'NIGHT SHOW', special: 'night',
        light: 'night', crowd: 0.95,
        wind: { fromDeg: 100, kt: 6 },
        figures: ['loop', 'barrelRoll', 'cubanEight', 'slowRoll', 'immelmann'],
        extra: ['doubleRoll', 'halfCuban'],
        oil: 0.95, fuel: 0.95,
        decisions: [{ at: 3, kind: 'oil' }],
      },
    ],
  },
  {
    id: 'lembah',
    name: 'LEMBAH HIJAU',
    place: 'Highland strip · forest valley · bay below',
    volcano: 'BUKIT KABUT',
    terrain: { coast: [1500, 180, 700, 70, 260], volcanoAz: 62, hills: 1.8, forest: 0.95, town: { x: -1300, size: 0.7, harbour: false } },
    palette: { sea: '#356c82', land: '#76884a', beach: '#d9c697', haze: '#e3d6c0' },
    wind: { fromDeg: 250, kt: 9 },
    shows: [
      {
        id: 'lembah-1', name: 'Valley Compulsory', kind: 'COMPULSORY',
        light: 'morning', crowd: 0.5,
        wind: { fromDeg: 250, kt: 7 },
        figures: ['loop', 'immelmann', 'slowRoll', 'splitS'],
        extra: ['barrelRoll', 'fourPointRoll'],
        oil: 1, fuel: 1,
        decisions: [{ at: 2, kind: 'gust', kt: 13, fromDeg: 270 }],
      },
      {
        id: 'lembah-2', name: 'Forest Edge Advanced', kind: 'ADVANCED',
        light: 'noon', crowd: 0.7,
        wind: { fromDeg: 235, kt: 12 },
        figures: ['stallTurn', 'fourPointRoll', 'reverseHalfCuban', 'knifeEdge', 'loop'],
        extra: ['doubleRoll', 'halfCuban'],
        oil: 0.9, fuel: 0.9,
        decisions: [{ at: 1, kind: 'fatigue', swapTo: 'humpty' }, { at: 3, kind: 'oil' }],
      },
      {
        id: 'lembah-3', name: 'Mist Freestyle', kind: 'FREESTYLE',
        light: 'evening', crowd: 0.85,
        wind: { fromDeg: 265, kt: 10 },
        figures: ['rollingClimb', 'avalanche', 'squareLoop', 'barrelRoll', 'immelmann', 'eightPointRoll'],
        extra: ['slowRoll', 'invertedPass'],
        oil: 0.85, fuel: 0.85,
        decisions: [{ at: 2, kind: 'gust', kt: 17, fromDeg: 285 }, { at: 4, kind: 'oil' }],
      },
      {
        id: 'lembah-4', name: 'Silent Valley Dead-Stick', kind: 'DEAD-STICK', special: 'deadStick',
        light: 'dusk', crowd: 0.9,
        wind: { fromDeg: 245, kt: 6 },
        figures: ['loop', 'slowRoll', 'halfCuban', 'immelmann'],
        extra: ['barrelRoll', 'invertedPass'],
        oil: 0.95, fuel: 0.9,
        decisions: [{ at: 2, kind: 'oil' }],
      },
    ],
  },
  {
    id: 'tanjung',
    name: 'TANJUNG BATU',
    place: 'Rocky cape · lighthouse point · fishing harbour',
    volcano: null,
    terrain: { coast: [800, 70, 330, 45, 110], bay: { x: 1800, width: 360, depth: 220 }, volcanoAz: null, hills: 1.3, forest: 0.5, lighthouse: { x: -2300 }, town: { x: 1750, size: 1, harbour: true } },
    palette: { sea: '#2b6984', land: '#8e8657', beach: '#cdbb94', haze: '#e7d2b6' },
    wind: { fromDeg: 320, kt: 16 },
    shows: [
      {
        id: 'tanjung-1', name: 'Cape Formation', kind: 'FORMATION', special: 'formation',
        light: 'noon', crowd: 0.7,
        wind: { fromDeg: 320, kt: 14 },
        figures: ['formationPass', 'cubanEight', 'formationPass', 'doubleRoll'],
        extra: ['loop', 'slowRoll'],
        oil: 0.95, fuel: 0.95,
        decisions: [{ at: 1, kind: 'gust', kt: 21, fromDeg: 305 }],
      },
      {
        id: 'tanjung-2', name: 'Gale Unlimited', kind: 'UNLIMITED',
        light: 'morning', crowd: 0.65,
        wind: { fromDeg: 330, kt: 18 },
        figures: ['avalanche', 'stallTurn', 'eightPointRoll', 'humpty', 'reverseHalfCuban', 'knifeEdge'],
        extra: ['invertedPass', 'loop'],
        oil: 0.85, fuel: 0.85,
        decisions: [{ at: 2, kind: 'gust', kt: 24, fromDeg: 345 }, { at: 4, kind: 'fatigue', swapTo: 'halfCuban' }],
      },
      {
        id: 'tanjung-3', name: 'Harbour Ribbon Cut', kind: 'RIBBON CUT', special: 'ribbon',
        light: 'evening', crowd: 0.9,
        wind: { fromDeg: 310, kt: 12 },
        figures: ['loop', 'ribbonCut', 'squareLoop', 'ribbonCut'],
        extra: ['barrelRoll', 'immelmann'],
        oil: 0.9, fuel: 0.9,
        decisions: [{ at: 2, kind: 'oil' }],
      },
      {
        id: 'tanjung-4', name: 'Lighthouse Finale', kind: 'UNLIMITED',
        light: 'dusk', crowd: 1,
        wind: { fromDeg: 315, kt: 15 },
        figures: ['rollingClimb', 'cubanEight', 'avalanche', 'splitS', 'fourPointRoll', 'stallTurn', 'loop'],
        extra: ['doubleRoll', 'halfCuban'],
        oil: 0.8, fuel: 0.85,
        decisions: [{ at: 1, kind: 'gust', kt: 22, fromDeg: 300 }, { at: 3, kind: 'fatigue', swapTo: 'slowRoll' }, { at: 5, kind: 'oil' }],
      },
    ],
  },
  {
    id: 'pelabuhan',
    name: 'KOTA PELABUHAN',
    place: 'Harbour city · breakwater · festival lights',
    volcano: 'GUNUNG API TUA',
    terrain: { coast: [800, 40, 600, 25, 200], bay: { x: -1950, width: 480, depth: 230 }, volcanoAz: 248, hills: 0.8, forest: 0.25, town: { x: -1900, size: 2, harbour: true } },
    palette: { sea: '#2b6278', land: '#88804f', beach: '#dcc597', haze: '#ecd0b0' },
    wind: { fromDeg: 180, kt: 9 },
    shows: [
      {
        id: 'pelabuhan-1', name: 'Breakwater Compulsory', kind: 'COMPULSORY',
        light: 'morning', crowd: 0.8,
        wind: { fromDeg: 180, kt: 8 },
        figures: ['loop', 'fourPointRoll', 'halfCuban', 'invertedPass'],
        extra: ['slowRoll', 'immelmann'],
        oil: 1, fuel: 1,
        decisions: [{ at: 1, kind: 'gust', kt: 15, fromDeg: 200 }],
      },
      {
        id: 'pelabuhan-2', name: 'City Formation', kind: 'FORMATION', special: 'formation',
        light: 'noon', crowd: 0.95,
        wind: { fromDeg: 170, kt: 10 },
        figures: ['formationPass', 'squareLoop', 'formationPass', 'eightPointRoll', 'barrelRoll'],
        extra: ['loop', 'doubleRoll'],
        oil: 0.95, fuel: 0.95,
        decisions: [{ at: 3, kind: 'oil' }],
      },
      {
        id: 'pelabuhan-3', name: 'Sunset Over The Quay', kind: 'FREESTYLE',
        light: 'evening', crowd: 1,
        wind: { fromDeg: 190, kt: 12 },
        figures: ['avalanche', 'rollingClimb', 'cubanEight', 'reverseHalfCuban', 'doubleRoll', 'humpty'],
        extra: ['knifeEdge', 'splitS'],
        oil: 0.85, fuel: 0.85,
        decisions: [{ at: 1, kind: 'fatigue', swapTo: 'halfCuban' }, { at: 4, kind: 'gust', kt: 19, fromDeg: 210 }],
      },
      {
        id: 'pelabuhan-4', name: 'Festival Of Lights', kind: 'NIGHT SHOW', special: 'night',
        light: 'night', crowd: 1,
        wind: { fromDeg: 175, kt: 7 },
        figures: ['loop', 'cubanEight', 'barrelRoll', 'immelmann', 'slowRoll', 'avalanche'],
        extra: ['eightPointRoll', 'halfCuban'],
        oil: 0.95, fuel: 0.9,
        decisions: [{ at: 2, kind: 'gust', kt: 14, fromDeg: 160 }, { at: 4, kind: 'oil' }],
      },
    ],
  },
  {
    id: 'sawah',
    name: 'SAWAH LUAS',
    place: 'Rice terraces · river mouth · village strip',
    volcano: 'GUNUNG SUMBING',
    terrain: { coast: [1050, 90, 800, 45, 230], volcanoAz: 318, hills: 1.1, forest: 0.55, terraces: true, town: { x: 1350, size: 0.8, harbour: false } },
    palette: { sea: '#367584', land: '#94a04e', beach: '#e0cf9c', haze: '#eedbb8' },
    wind: { fromDeg: 60, kt: 8 },
    shows: [
      {
        id: 'sawah-1', name: 'Terrace Ribbon Cut', kind: 'RIBBON CUT', special: 'ribbon',
        light: 'morning', crowd: 0.7,
        wind: { fromDeg: 60, kt: 7 },
        figures: ['slowRoll', 'ribbonCut', 'loop', 'barrelRoll'],
        extra: ['immelmann', 'doubleRoll'],
        oil: 1, fuel: 1,
        decisions: [{ at: 2, kind: 'gust', kt: 14, fromDeg: 80 }],
      },
      {
        id: 'sawah-2', name: 'Harvest Advanced', kind: 'ADVANCED',
        light: 'noon', crowd: 0.75,
        wind: { fromDeg: 45, kt: 11 },
        figures: ['humpty', 'eightPointRoll', 'splitS', 'stallTurn', 'formationPass'],
        extra: ['squareLoop', 'invertedPass'],
        oil: 0.9, fuel: 0.9,
        decisions: [{ at: 1, kind: 'fatigue', swapTo: 'halfCuban' }, { at: 3, kind: 'oil' }],
      },
      {
        id: 'sawah-3', name: 'Engine-Off Harvest Moon', kind: 'DEAD-STICK', special: 'deadStick',
        light: 'evening', crowd: 0.9,
        wind: { fromDeg: 70, kt: 7 },
        figures: ['immelmann', 'barrelRoll', 'squareLoop', 'slowRoll'],
        extra: ['loop', 'halfCuban'],
        oil: 0.95, fuel: 0.9,
        decisions: [{ at: 2, kind: 'gust', kt: 15, fromDeg: 90 }],
      },
      {
        id: 'sawah-4', name: 'Grand Final', kind: 'UNLIMITED',
        light: 'dusk', crowd: 1,
        wind: { fromDeg: 55, kt: 13 },
        figures: ['rollingClimb', 'avalanche', 'cubanEight', 'stallTurn', 'eightPointRoll', 'reverseHalfCuban', 'loop'],
        extra: ['knifeEdge', 'ribbonCut'],
        oil: 0.8, fuel: 0.85,
        decisions: [{ at: 1, kind: 'gust', kt: 21, fromDeg: 35 }, { at: 3, kind: 'fatigue', swapTo: 'humpty' }, { at: 5, kind: 'oil' }],
      },
    ],
  },
];

export const PROGRAMME_LENGTHS = [
  { id: 'short', label: 'SHORT', note: 'first half of the sequence' },
  { id: 'standard', label: 'STANDARD', note: 'the full sequence' },
  { id: 'full', label: 'FULL PROGRAMME', note: 'sequence plus two encore figures' },
];

export const ALL_SHOWS = VENUES.flatMap((v, vi) => v.shows.map((s, si) => ({ ...s, venue: v, venueIndex: vi, index: 0, inVenue: si })))
  .map((s, i) => ({ ...s, index: i }));

/** What each special act means, for the board and the HUD. */
export const SPECIALS = {
  formation: { label: 'FORMATION PASS', note: 'hold the slot on the lead aircraft' },
  ribbon: { label: 'RIBBON CUT', note: 'cut the ribbon between the masts at 80 ft' },
  night: { label: 'NIGHT SHOW', note: 'floodlit smoke, nav lights, lit runway' },
  deadStick: { label: 'DEAD-STICK DEMO', note: 'engine cut at high key, glide it in' },
};

export function showById(id) {
  return ALL_SHOWS.find((s) => s.id === id) ?? ALL_SHOWS[0];
}

/** The figure list actually flown for a programme length. */
export function programmeFigures(show, lengthId) {
  if (lengthId === 'short') return show.figures.slice(0, Math.ceil(show.figures.length / 2));
  if (lengthId === 'full') return [...show.figures, ...show.extra];
  return [...show.figures];
}

/** Sun, sky and haze for a show's time of day. One warm palette: amber sun, teal sea, olive land. */
export const LIGHTS = {
  morning: { sunAz: 80, sunEl: 14, sky: ['#5a83ad', '#b4c3cf', '#f4d9b6'], haze: '#efd8bd', sea: '#3d7183', land: '#828c50', warm: 0.7 },
  // Late afternoon: the sun low in the south-west, long warm shadows across the fields.
  afternoon: { sunAz: 228, sunEl: 21, sky: ['#3a7cc4', '#9ccbe8', '#f4e4c2'], haze: '#eedcbd', sea: '#2a7c92', land: '#7f9a48', warm: 0.8 },
  noon: { sunAz: 200, sunEl: 50, sky: ['#4a78a8', '#9dbcd2', '#e9e0cc'], haze: '#e4dccb', sea: '#2f7386', land: '#869650', warm: 0.35 },
  evening: { sunAz: 255, sunEl: 11, sky: ['#4f6a96', '#cf9f86', '#f8c47c'], haze: '#f1c896', sea: '#3d6278', land: '#8a8248', warm: 1 },
  dusk: { sunAz: 268, sunEl: 4, sky: ['#2f3d68', '#a06c78', '#f39d5a'], haze: '#dc9a74', sea: '#2f4a62', land: '#646545', warm: 1.2 },
  night: { sunAz: 140, sunEl: 32, sky: ['#070b1c', '#14203f', '#3a3552'], haze: '#2b2a40', sea: '#0f1c2c', land: '#26291f', warm: 0.2, night: true },
};

/** The light a show is flown in: its time of day, tinted by its venue's own palette and haze. */
export function showLight(show) {
  const L = LIGHTS[show.light] ?? LIGHTS.evening;
  const p = show.venue?.palette;
  if (!p || L.night) return { ...L, beach: p?.beach ?? '#e6d3a3' };
  const blend = (a, b, t) => {
    const ca = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
    const cb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
    return `#${ca.map((v, i) => Math.round(v + (cb[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
  };
  const m = p.mix ?? 0.6;
  return { ...L, clear: p.clear ?? 0, sea: blend(L.sea, p.sea, m), land: blend(L.land, p.land, m - 0.05), haze: blend(L.haze, p.haze, 0.35), beach: p.beach, deep: p.deep };
}
