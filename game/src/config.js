// Embervale — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day (daylight + night) in seconds. Daylight is the first DAY_FRACTION of it. */
export const DAY_SECONDS = 75;
export const DAY_FRACTION = 0.6;
/** Survive this many full days (dawns) to win. */
export const DAYS_TO_WIN = 5;

export const PLAYER = {
  radius: 16,
  speed: 210,
  /** Seconds between axe swings. */
  swingCooldown: 0.45,
  /** How far the axe reaches, in pixels from the player's centre. */
  reach: 72,
  /** Half-angle of the swing cone, in radians. */
  swingArc: 1.1,
  invulnerable: 0.8,
};

export const VITALS = {
  maxHp: 100,
  maxHunger: 100,
  /** Hunger lost per second. */
  hungerDrain: 0.55,
  /** HP lost per second while starving (hunger at zero). */
  starveDps: 2.5,
  /** HP regained per second while standing in a campfire's warmth. */
  campfireHeal: 2,
  berryHunger: 20,
  cookedHunger: 50,
  cookedHeal: 12,
};

export const GATHER = {
  /** Hits to fell a tree / break a rock / strip a bush. */
  treeHits: 3,
  rockHits: 3,
  bushHits: 1,
  treeWood: 3,
  rockStone: 2,
  bushBerries: 2,
  /** Seconds before a stripped berry bush grows berries again. */
  bushRegrow: 25,
};

/** What each building costs and does. */
export const BUILD = {
  campfire: { wood: 5, stone: 2, radius: 34, lightRadius: 200, repelRadius: 175, healRadius: 140 },
  spikes: { wood: 3, stone: 1, radius: 26, damage: 40 },
  wall: { wood: 4, stone: 0, radius: 30, hp: 60 },
};

export const WOLF = {
  radius: 14,
  hp: 40,
  /** Base speed; grows a little each day. */
  speed: 118,
  speedPerDay: 7,
  biteDamage: 8,
  biteCooldown: 1.0,
  /** How many spawn when night falls on day N: 1 + N. */
  spawnBase: 1,
  axeDamage: 25,
  meatDrop: 2,
};

export const WOLF_COUNT_PER_NIGHT = (day) => WOLF.spawnBase + day;

export const POOL = {
  trees: 11,
  rocks: 7,
  bushes: 7,
  /** Wolves alive at once, at most. */
  wolves: 12,
  pickups: 24,
  particles: 160,
};

export const PALETTE = {
  backdrop: '#0d1410',
  grass: '#3d6b35',
  grassDark: '#33592c',
  grassLight: '#4a7d3e',
  dirt: '#6b5233',
  dirtLight: '#7d6240',
  pine: '#1f4d2a',
  pineLight: '#2c6b3a',
  trunk: '#5a3d24',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berry: '#c94f5e',
  bush: '#2f6b2f',
  player: '#e8b64c',
  playerDark: '#8a6a2f',
  wolf: '#5d5d6e',
  wolfDark: '#33333d',
  wolfEye: '#ff5a4e',
  fire: '#ff9a2e',
  fireCore: '#ffd23e',
  wall: '#7a5a34',
  spikes: '#c9c9cf',
  meat: '#b06a5a',
  text: '#f2ede0',
  muted: '#b8b39a',
  hp: '#e5534b',
  hunger: '#f2a93c',
  panel: '#1d241c',
  panelEdge: '#3d4a38',
  night: '#0a1030',
};

/** System font stack for canvas text; no webfont is fetched. */
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'embervale.best';

/** Points that make up the final score. */
export const SCORE = {
  perDay: 500,
  perKill: 100,
  perWood: 5,
  perStone: 5,
  winBonus: 2000,
  perHpLeft: 5,
};
