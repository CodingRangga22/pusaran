// Venues, shows and figure sequences. Shows are data: each has its own wind, light,
// crowd, programme and decision moments. Programme length trims or extends a sequence.

export const VENUES = [
  {
    id: 'selasih',
    name: 'TELUK SELASIH',
    place: 'Coastal airfield · runway 09/27',
    volcano: 'GUNUNG RARUM',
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
];

export const PROGRAMME_LENGTHS = [
  { id: 'short', label: 'SHORT', note: 'first half of the sequence' },
  { id: 'standard', label: 'STANDARD', note: 'the full sequence' },
  { id: 'full', label: 'FULL PROGRAMME', note: 'sequence plus two encore figures' },
];

export const ALL_SHOWS = VENUES.flatMap((v, vi) => v.shows.map((s, si) => ({ ...s, venue: v, venueIndex: vi, index: si })));

export function showById(id) {
  return ALL_SHOWS.find((s) => s.id === id) ?? ALL_SHOWS[0];
}

/** The figure list actually flown for a programme length. */
export function programmeFigures(show, lengthId) {
  if (lengthId === 'short') return show.figures.slice(0, Math.ceil(show.figures.length / 2));
  if (lengthId === 'full') return [...show.figures, ...show.extra];
  return [...show.figures];
}

/** Sun, sky and haze for a show's light. */
export const LIGHTS = {
  morning: { sunAz: 80, sunEl: 14, sky: ['#5d86b8', '#a9c4dc', '#f3dcc0'], haze: '#e9d8c4', sea: '#3f6f8f', land: '#7d8f55', warm: 0.6 },
  noon: { sunAz: 200, sunEl: 52, sky: ['#3f72b0', '#8fb6dc', '#dbe7ef'], haze: '#cfdde6', sea: '#2f6d93', land: '#7f9a52', warm: 0.25 },
  evening: { sunAz: 255, sunEl: 11, sky: ['#4b6b9e', '#c99c8a', '#f6c27e'], haze: '#efc597', sea: '#3d5f7e', land: '#86804a', warm: 1 },
  dusk: { sunAz: 268, sunEl: 4, sky: ['#2c3c6b', '#9a6a7e', '#f29a5c'], haze: '#d99877', sea: '#2d4664', land: '#5f6444', warm: 1.2 },
};
