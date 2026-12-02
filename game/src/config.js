// Every tuning number, colour, track shape and car in one place.
// Meridian Rush is a top-down 2D racer: the world is a fixed 1600x1000 plane,
// the renderer scales a camera view of it to the window, so no rule below
// depends on the screen size.

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in a race, and the championship points for 1st..4th. */
export const LAPS = 4;
export const POINTS = [25, 18, 15, 12];
/** Credits paid for finishing 1st..4th, plus 10 per clean lap. */
export const CREDITS = [120, 90, 60, 40];

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the career (credits, upgrades, unlocks, standings) is kept between visits. */
export const SAVE_KEY = 'meridian-rush.career.v1';

/** The three circuits of the Meridian Rush championship, in unlock order. */
export const TRACKS = [
  {
    id: 'harbor',
    name: 'Harbor Loop',
    tag: 'Fast sweepers, one late hairpin — learn the ropes here.',
    difficulty: 1,
    laps: 4,
    roadWidth: 128,
    // Closed loop of control points; track.js samples a Catmull-Rom spline through them.
    points: [
      [300, 300], [800, 170], [1250, 250], [1410, 500],
      [1250, 770], [800, 860], [350, 790], [190, 520],
    ],
    grass: '#3f7a44',
    grassDark: '#356b3a',
    sand: '#c9a86a',
  },
  {
    id: 'canyon',
    name: 'Canyon Switchbacks',
    tag: 'S-curves that punish late braking. Brake early, carry speed.',
    difficulty: 2,
    laps: 4,
    roadWidth: 118,
    points: [
      [280, 420], [520, 210], [900, 250], [1090, 420],
      [900, 560], [1260, 700], [1080, 860], [700, 830],
      [420, 770], [250, 620],
    ],
    grass: '#8a6a3f',
    grassDark: '#7a5c36',
    sand: '#d8c08a',
  },
  {
    id: 'docks',
    name: 'Neon Docks',
    tag: 'A night street circuit: tight hairpins, walls close, no mercy.',
    difficulty: 3,
    laps: 4,
    roadWidth: 112,
    points: [
      [300, 250], [700, 170], [1100, 210], [1360, 380],
      [1150, 520], [1390, 700], [1000, 840], [650, 790],
      [850, 600], [550, 520], [300, 660], [210, 450],
    ],
    grass: '#232a3d',
    grassDark: '#1d2334',
    sand: '#4a4f63',
  },
];

/** The four cars on the grid. Each plays differently: top speed, punch, grip. */
export const CARS = [
  {
    id: 'azzura', name: 'Azzura SR', driver: 'You', color: '#22d3ee', dark: '#0e7490',
    topSpeed: 310, accel: 220, grip: 1.0, handling: 1.0, isPlayer: true,
  },
  {
    id: 'vex', name: 'Vex GT', driver: 'Vex', color: '#f43f5e', dark: '#9f1239',
    topSpeed: 325, accel: 200, grip: 0.92, handling: 0.94, isPlayer: false,
  },
  {
    id: 'koda', name: 'Koda R', driver: 'Koda', color: '#f59e0b', dark: '#92400e',
    topSpeed: 300, accel: 250, grip: 1.02, handling: 0.98, isPlayer: false,
  },
  {
    id: 'nyx', name: 'Nyx S', driver: 'Nyx', color: '#a78bfa', dark: '#5b21b6',
    topSpeed: 315, accel: 215, grip: 1.08, handling: 1.1, isPlayer: false,
  },
];

/** Garage upgrades: three rungs each, bought with race credits. */
export const UPGRADES = [
  {
    id: 'engine', name: 'Engine', blurb: '+6% top speed, +5% acceleration per level',
    costs: [80, 160, 280],
  },
  {
    id: 'tyres', name: 'Tyres', blurb: '+8% grip and cornering per level',
    costs: [80, 160, 280],
  },
  {
    id: 'nitro', name: 'Nitro Kit', blurb: '+25% nitro tank and faster refill per level',
    costs: [80, 160, 280],
  },
];
export const MAX_UPGRADE_LEVEL = 3;

/** Nitro: tank size at level 0, drain and refill rates. */
export const NITRO = { tank: 100, drain: 38, regen: 9, boostAccel: 1.8, boostTop: 1.32 };

export const PALETTE = {
  asphalt: '#3b4048',
  asphaltDark: '#33373f',
  edgeLine: '#e8e6df',
  centreDash: '#f2c94c',
  kerbRed: '#d43d2a',
  kerbWhite: '#f2efe6',
  hudPanel: 'rgba(12, 16, 24, 0.78)',
  hudText: '#f2f5f7',
  hudMuted: '#9aa5b1',
  accent: '#22d3ee',
  gold: '#f2c94c',
  panel: '#141a24',
  panelEdge: '#2a3444',
  text: '#eef1f5',
  muted: '#8b93a3',
  danger: '#f43f5e',
  ok: '#4ade80',
};
