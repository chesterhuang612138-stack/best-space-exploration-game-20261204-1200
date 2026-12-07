// ASTRAEA — Deep Field Survey: tuning constants and the star chart.
// Every number that shapes how the game feels lives here, so balance can be
// changed without touching the simulation or the renderer.

export const VIEW = { width: 1280, height: 800 };

export const WORLD = {
  width: 5200,
  height: 3800,
  starX: 2600,
  starY: 1900,
  starRadius: 170,
  flareRadius: 430, // inside this ring the star's flares chew hull
  flareDamage: 6, // hull per second inside the flare ring
};

export const SHIP = {
  radius: 14,
  thrust: 300, // px/s^2
  drag: 0.35, // velocity damping per second
  maxSpeed: 340,
  fuelMax: 100,
  fuelBurn: 5.5, // fuel per second of thrust
  hullMax: 100,
  scanCost: 2, // fuel spent to complete one survey
  refuelRate: 16, // fuel per second while docked at a waystation
  dockRadius: 210,
};

export const SCAN = {
  range: 300, // must be this close to a planet to scan it
  seconds: 2.5, // hold-to-scan time for one planet
};

// The eight worlds worth reaching. Distance from home is the difficulty:
// far worlds pay more survey points but cost more fuel to reach.
export const PLANETS = [
  { id: 'virelia', name: 'Virelia', kind: 'Ocean world', x: 1450, y: 1150, radius: 64, color: '#2e86ff', glow: '#7db8ff', points: 120, blurb: 'Endless blue seas under a thin sky — a second home, maybe.' },
  { id: 'keth', name: 'Keth-9', kind: 'Desert world', x: 3600, y: 950, radius: 56, color: '#d99a3d', glow: '#f2c078', points: 140, blurb: 'Dune seas and buried ruins. Something glints below the sand.' },
  { id: 'solmaris', name: 'Solmaris', kind: 'Ringed giant', x: 4200, y: 2350, radius: 96, color: '#c98f5f', glow: '#e8b98a', points: 200, blurb: 'A gas giant wearing a ring of captured ice. Its moons whisper.' },
  { id: 'nyx', name: 'Nyx', kind: 'Ice world', x: 900, y: 2900, radius: 58, color: '#9fd8ef', glow: '#d6f2ff', points: 160, blurb: 'Frozen methane plains. Lights move under the ice at night.' },
  { id: 'ember', name: 'Ember', kind: 'Volcanic world', x: 2750, y: 3050, radius: 52, color: '#e04a2f', glow: '#ff8a5c', points: 180, blurb: 'Lava rivers braid the dark side. The ground itself is warm.' },
  { id: 'thalassa', name: 'Thalassa', kind: 'Jungle world', x: 4750, y: 1300, radius: 62, color: '#3fae5a', glow: '#8be0a4', points: 190, blurb: 'Canopy from pole to pole. The air tastes of rain and spores.' },
  { id: 'cinder', name: 'Cinder', kind: 'Barren rock', x: 620, y: 1750, radius: 44, color: '#8a8f98', glow: '#c3c8d1', points: 100, blurb: 'A scarred rock, pocked by old impacts. Quiet. Too quiet.' },
  { id: 'aurelia', name: 'Aurelia', kind: 'Crystal world', x: 3300, y: 3400, radius: 60, color: '#b678e8', glow: '#d9aef7', points: 220, blurb: 'Spires of singing crystal catch the starlight and throw it back.' },
];

export const STATIONS = [
  { id: 'kestrel', name: 'Waystation Kestrel', x: 1900, y: 1750 },
  { id: 'oriel', name: 'Waystation Oriel', x: 3850, y: 2900 },
];

export const HAZARDS = {
  asteroids: 26,
  asteroidSpeed: 26,
  asteroidDamage: 14, // hull lost on a hard hit
  drones: 3,
  droneSpeed: 150,
  droneAggro: 560,
  droneDamage: 8,
  droneCooldown: 2.5, // seconds between drone hits
  droneRetreat: 4, // seconds a drone backs off to its home world after a ram
};

export const PICKUPS = {
  fuelCells: 7, // +28 fuel each
  fuelValue: 28,
  repairKits: 4, // +22 hull each
  repairValue: 22,
  dataCaches: 5, // +60 credits each
  cacheValue: 60,
  pickupRadius: 26,
};

export const SCORE = {
  surveyBonus: 0, // points come from the planet itself
  strandedPenalty: 0,
};
