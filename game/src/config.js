// Lumen Circuit — every tuning number, colour and the track's shape in one place.
// The world is a fixed 1280x760 logical area and the whole circuit fits on screen at once,
// so one screenshot shows the track, the cars, the lap counter and the finish line together.

export const WORLD = { width: 1280, height: 760 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race. */
export const TOTAL_LAPS = 3;

/**
 * The circuit's spine, in order, driven clockwise. A sweeping bottom straight, a fast
 * right-hand sweeper, an S-section across the top, and a tight hairpin down the left side.
 * Catmull-Rom smooths these points into the centreline in track.js.
 */
export const TRACK_POINTS = [
  { x: 280, y: 610 },
  { x: 640, y: 650 },
  { x: 980, y: 620 },
  { x: 1120, y: 500 },
  { x: 1140, y: 360 },
  { x: 1020, y: 250 },
  { x: 860, y: 260 },
  { x: 760, y: 170 },
  { x: 560, y: 180 },
  { x: 420, y: 280 },
  { x: 330, y: 380 },
  { x: 200, y: 420 },
  { x: 230, y: 540 },
];

export const TRACK = {
  /** Half the asphalt's width, in pixels. */
  halfWidth: 56,
  /** How many samples the smoothed centreline is cut into. */
  samples: 1400,
  /** Kerb stripes painted along each edge. */
  kerb: 10,
};

/** The four cars on the grid: the player first, then three rivals. */
export const DRIVERS = [
  { name: 'You', short: 'YOU', colour: '#ffcf3f', accent: '#1c2733', topSpeed: 432, skill: 1.0 },
  { name: 'Mira Sol', short: 'MIR', colour: '#e5534b', accent: '#ffffff', topSpeed: 424, skill: 0.985 },
  { name: 'Kip Vane', short: 'KIP', colour: '#4fc3f7', accent: '#10202e', topSpeed: 418, skill: 0.97 },
  { name: 'Dara Quinn', short: 'DAR', colour: '#7ee081', accent: '#10261a', topSpeed: 412, skill: 0.955 },
];

export const CAR = {
  length: 34,
  width: 18,
  /** Engine acceleration, px/s^2. */
  accel: 300,
  /** Braking deceleration, px/s^2. */
  brake: 560,
  /** Reversing top speed, px/s. */
  reverseTop: 130,
  /** Steering rate at full speed, rad/s; softer when slow. */
  steerRate: 2.9,
  /** Drag on asphalt, per second. */
  drag: 0.35,
  /** Extra drag and the speed cap when a car leaves the asphalt. */
  offTrackDrag: 1.6,
  offTrackTop: 185,
};

export const RACE = {
  /** Countdown beats, in seconds, before GO. */
  countdown: [3, 2, 1],
  /** How far ahead, in pixels, an AI driver aims on the centreline. */
  aiLookahead: 150,
  /** How far ahead, in pixels, the player autopilot (screenshots only) aims. */
  shotLookahead: 120,
};

export const PALETTE = {
  grass: '#2e7d46',
  grassDark: '#2a7040',
  grassLight: '#358a4e',
  asphalt: '#3a3f47',
  asphaltEdge: '#2b2f36',
  kerbRed: '#d8443c',
  kerbWhite: '#f2f0e8',
  startLine: '#f8f8f8',
  centreLine: '#e8c33c',
  hudPanel: 'rgba(12, 18, 26, 0.82)',
  hudText: '#f2f5f8',
  hudMuted: '#9aa7b4',
  hudAccent: '#ffcf3f',
  tree: '#1d5c31',
  treeLight: '#2a7a42',
  stand: '#8a5a2b',
  standRoof: '#c94f43',
  spark: '#ffd76a',
  smoke: 'rgba(220, 220, 220, 0.55)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'lumen-circuit.best';
