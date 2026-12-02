// Ember Coast Grand Prix — every number that defines the game: the three coastal
// circuits, the three player cars, the seven rival drivers and the race rules.
// All art is drawn from these values; no asset file is loaded.
export const STEP = 1 / 60;
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const TRACK_HALF = 40;
export const CAR_HALF = 15;
export const LAPS_DEFAULT = 3;
export const KMH = 0.36;
export const BOOST_TIME = 1.5;
export const BOOST_MULT = 1.35;
export const GRID_BACK = 52;
export const GRID_ROW = 62;
export const GRID_SIDE = 20;

/** Speed shown on the HUD, kilometres per hour, from world speed in px/s. */
export function toKmh(speed) {
  return Math.round(speed * KMH);
}

// ---- Circuits ---------------------------------------------------------------
// Control points are [x, y] in world pixels. The track is a closed Catmull-Rom
// spline through them; the first point is the start line, heading east.
export const TRACKS = [
  {
    id: 'ember-bay',
    name: 'Ember Bay Loop',
    place: 'Teluk Bara',
    blurb: 'Fast sweepers round the bay, two hairpins to punish late braking.',
    difficulty: 1,
    sky: '#ff9a4d',
    grass: '#5d8a3c',
    grassDark: '#527a34',
    sand: '#d9b06a',
    water: '#2e6f8e',
    points: [
      [300, 700], [700, 640], [1150, 620], [1600, 660], [1980, 780],
      [2150, 1050], [2050, 1330], [1750, 1450], [1450, 1320], [1300, 1080],
      [1050, 1000], [800, 1150], [550, 1330], [300, 1250], [180, 1000],
    ],
    boosts: [0.22, 0.68],
  },
  {
    id: 'serpent-cliffs',
    name: 'Serpent Cliffs',
    place: 'Tebing Ular',
    blurb: 'A ribbon of S-curves along the cliffs. Grip beats horsepower here.',
    difficulty: 2,
    sky: '#e2703a',
    grass: '#6d7a2e',
    grassDark: '#5f6b28',
    sand: '#c9a35e',
    water: '#274b63',
    points: [
      [420, 790], [800, 700], [1250, 760], [1500, 950], [1350, 1180],
      [1650, 1300], [2050, 1250], [2200, 1000], [2000, 780], [1750, 950],
      [1500, 700], [1100, 600], [700, 700], [520, 1000], [450, 1130],
      [360, 1130], [360, 960],
    ],
    boosts: [0.3, 0.75],
  },
  {
    id: 'harbor-lights',
    name: 'Harbor Lights',
    place: 'Pelabuhan Senja',
    blurb: 'A tight street circuit between the warehouses. Brake early, win late.',
    difficulty: 3,
    sky: '#c65a7a',
    grass: '#4c6b3a',
    grassDark: '#425e32',
    sand: '#b99a5f',
    water: '#1f4a66',
    points: [
      [300, 600], [900, 580], [1500, 600], [2000, 640], [2150, 900],
      [1950, 1100], [1600, 1050], [1500, 1300], [1100, 1420], [800, 1250],
      [700, 1000], [450, 950], [420, 1130], [330, 1230], [250, 1150],
      [200, 980], [200, 750],
    ],
    boosts: [0.18, 0.55],
  },
];

// ---- Cars ------------------------------------------------------------------
// Three silhouettes that play differently: the Dart is fastest and loosest, the
// Kancil grips hardest and tops out lowest, the Bulwark sits between them.
export const CARS = [
  {
    id: 'dart',
    name: 'Comet Dart',
    kind: 'openwheel',
    blurb: 'Open-wheel rocket. Fastest on the straight, tail-happy in corners.',
    color: '#ffcf3d',
    accent: '#20242c',
    topSpeed: 565,
    accel: 330,
    grip: 6.4,
    turn: 2.75,
  },
  {
    id: 'bulwark',
    name: 'Bulwark GT',
    kind: 'coupe',
    blurb: 'Balanced grand tourer. Forgiving, quick everywhere, best nowhere.',
    color: '#e8483f',
    accent: '#2b1210',
    topSpeed: 525,
    accel: 305,
    grip: 7.6,
    turn: 2.55,
  },
  {
    id: 'kancil',
    name: 'Kancil Rally',
    kind: 'hatch',
    blurb: 'Featherweight rally hatch. Slowest top speed, sticks like glue.',
    color: '#2fae6e',
    accent: '#0f2b1d',
    topSpeed: 490,
    accel: 285,
    grip: 9.4,
    turn: 2.9,
  },
];

// ---- Drivers ---------------------------------------------------------------
// Eight cars on the grid: the player starts last, the fastest rival on pole.
// skill scales the AI corner-speed target; lane is the preferred lateral offset.
export const DRIVERS = [
  { name: 'You', color: null, skill: 1.0, lane: 0 },
  { name: 'Rani', color: '#ff5d8f', skill: 0.97, lane: -22 },
  { name: 'Bimo', color: '#7a5cff', skill: 0.95, lane: 20 },
  { name: 'Sari', color: '#ff8a3d', skill: 0.93, lane: -12 },
  { name: 'Dedi', color: '#3ddc84', skill: 0.91, lane: 26 },
  { name: 'Laras', color: '#4dc3ff', skill: 0.89, lane: -26 },
  { name: 'Agus', color: '#c9a227', skill: 0.87, lane: 12 },
  { name: 'Maya', color: '#e06bd8', skill: 0.85, lane: -6 },
];
