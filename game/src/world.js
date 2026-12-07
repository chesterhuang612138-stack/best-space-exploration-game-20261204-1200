// The simulation: one star chart, one ship, and everything that can happen
// to it. No drawing and no input here — step() takes a thrust command and a
// scan flag, advances the world, and reports what happened as events.

import { HAZARDS, PICKUPS, PLANETS, SCAN, SHIP, STATIONS, WORLD } from './config.js';
import { mulberry32, range } from './random.js';

export const EVENT_SURVEYED = 1;
export const EVENT_PICKUP = 2;
export const EVENT_DAMAGE = 4;
export const EVENT_REFUEL = 8;
export const EVENT_OVER = 16;

const TAU = Math.PI * 2;

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** A fresh world for `seed`: the same seed always builds the same chart. */
export function createWorld(seed = 1) {
  const rng = mulberry32(seed);
  const planets = PLANETS.map((p) => ({ ...p, surveyed: false, scanProgress: 0 }));
  const asteroids = [];
  for (let i = 0; i < HAZARDS.asteroids; i += 1) {
    // Keep the lanes near home and the waystations clear.
    let x = 0;
    let y = 0;
    let clear = false;
    while (!clear) {
      x = range(rng, 200, WORLD.width - 200);
      y = range(rng, 200, WORLD.height - 200);
      clear = distance(x, y, 1900, 1750) > 500
        && distance(x, y, 3850, 2900) > 500
        && distance(x, y, WORLD.starX, WORLD.starY) > WORLD.flareRadius + 120
        && planets.every((p) => distance(x, y, p.x, p.y) > p.radius + 160);
    }
    const angle = range(rng, 0, TAU);
    asteroids.push({
      x, y,
      radius: range(rng, 12, 30),
      vx: Math.cos(angle) * range(rng, 8, HAZARDS.asteroidSpeed),
      vy: Math.sin(angle) * range(rng, 8, HAZARDS.asteroidSpeed),
      spin: range(rng, -0.6, 0.6),
      rot: range(rng, 0, TAU),
      verts: Array.from({ length: 9 }, (_, k) => range(rng, 0.72, 1.18) * (k % 2 === 0 ? 1 : 0.92)),
    });
  }
  const pickups = [];
  const scatter = (kind, count) => {
    for (let i = 0; i < count; i += 1) {
      let x = 0;
      let y = 0;
      let clear = false;
      while (!clear) {
        x = range(rng, 250, WORLD.width - 250);
        y = range(rng, 250, WORLD.height - 250);
        clear = distance(x, y, WORLD.starX, WORLD.starY) > WORLD.flareRadius + 100
          && planets.every((p) => distance(x, y, p.x, p.y) > p.radius + 90);
      }
      pickups.push({ kind, x, y, active: true, bob: range(rng, 0, TAU) });
    }
  };
  scatter('fuel', PICKUPS.fuelCells);
  scatter('repair', PICKUPS.repairKits);
  scatter('cache', PICKUPS.dataCaches);

  const drones = [];
  for (let i = 0; i < HAZARDS.drones; i += 1) {
    const anchor = planets[3 + i * 2] ?? planets[planets.length - 1];
    drones.push({
      x: anchor.x + range(rng, -260, 260),
      y: anchor.y + range(rng, -260, 260),
      vx: 0, vy: 0,
      cooldown: 0,
      retreat: 0,
      homeX: anchor.x, homeY: anchor.y,
    });
  }

  // Three parallax star layers and a few nebula blobs, fixed per seed.
  const stars = [0.25, 0.5, 0.85].map((parallax, layer) => {
    const count = 90 + layer * 60;
    return Array.from({ length: count }, () => ({
      x: range(rng, 0, WORLD.width),
      y: range(rng, 0, WORLD.height),
      r: range(rng, 0.6, 1.6 + layer * 0.7),
      tw: range(rng, 0, TAU),
      parallax,
    }));
  });
  const nebulae = Array.from({ length: 7 }, () => ({
    x: range(rng, 300, WORLD.width - 300),
    y: range(rng, 300, WORLD.height - 300),
    radius: range(rng, 260, 520),
    hue: pickHue(rng),
  }));

  return {
    seed,
    time: 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    lostReason: null, // 'destroyed' | 'stranded'
    score: 0,
    credits: 0,
    surveyedCount: 0,
    ship: {
      x: 1900, y: 1560, vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: SHIP.fuelMax, hull: SHIP.hullMax, thrusting: false,
      impactCooldown: 0, // seconds until another bump can hurt the hull
    },
    planets,
    stations: STATIONS.map((s) => ({ ...s })),
    asteroids,
    drones,
    pickups,
    stars,
    nebulae,
    log: [{ t: 0, text: 'ASTRAEA launched from Waystation Kestrel. Survey all 8 worlds.' }],
    events: [],
    strandedTimer: 0,
    inFlare: false,
    docked: false,
    scanning: null, // planet id being scanned, or null
  };
}

function pickHue(rng) {
  const hues = [222, 265, 190, 320, 28];
  return hues[Math.floor(rng() * hues.length)];
}

/** Append a line to the discovery log, newest last, capped at 40 entries. */
export function addLog(state, text) {
  state.log.push({ t: state.time, text });
  if (state.log.length > 40) state.log.shift();
}

export function formatLogTime(entry) {
  return formatTime(entry.t);
}

/**
 * Arrive-style steering: thrust toward (x, y), braking as the target nears.
 * Returns { tx, ty } in [-1, 1] plus `arrived` when close and slow.
 */
export function steerToward(state, x, y) {
  const ship = state.ship;
  const dx = x - ship.x;
  const dy = y - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { tx: 0, ty: 0, arrived: true };
  const want = Math.min(SHIP.maxSpeed, dist * 1.1);
  const dvx = (dx / dist) * want - ship.vx;
  const dvy = (dy / dist) * want - ship.vy;
  const mag = Math.hypot(dvx, dvy);
  if (mag < 1) return { tx: 0, ty: 0, arrived: dist < 46 && Math.hypot(ship.vx, ship.vy) < 40 };
  return { tx: dvx / mag, ty: dvy / mag, arrived: false };
}

function damageShip(state, amount, cause) {
  const ship = state.ship;
  if (state.status !== 'playing' || amount <= 0) return;
  ship.hull = Math.max(0, ship.hull - amount);
  state.events.push({ type: 'damage', amount, cause });
  if (ship.hull <= 0) {
    state.status = 'lost';
    state.lostReason = 'destroyed';
    state.events.push({ type: 'over' });
    addLog(state, `ASTRAEA destroyed — ${cause}. Mission failed.`);
  }
}

/**
 * Advance the world by `dt` seconds. `cmd` is { tx, ty, scan } where tx/ty
 * is a thrust direction in [-1, 1] and scan is a held-to-scan flag.
 * Returns a bitmask of EVENT_* flags for this step.
 */
export function stepWorld(state, dt, cmd) {
  state.events = [];
  if (state.status !== 'playing') return 0;
  const ship = state.ship;
  state.time += dt;
  ship.impactCooldown = Math.max(0, (ship.impactCooldown ?? 0) - dt);
  let events = 0;

  // --- thrust and drift -------------------------------------------------
  const mag = Math.hypot(cmd.tx, cmd.ty);
  const thrusting = mag > 0.05 && ship.fuel > 0;
  ship.thrusting = thrusting;
  if (thrusting) {
    const nx = cmd.tx / Math.max(1, mag);
    const ny = cmd.ty / Math.max(1, mag);
    ship.vx += nx * SHIP.thrust * dt;
    ship.vy += ny * SHIP.thrust * dt;
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelBurn * dt);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 1) ship.angle = Math.atan2(ship.vy, ship.vx);
  }
  const damp = Math.exp(-SHIP.drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(SHIP.radius, Math.min(WORLD.width - SHIP.radius, ship.x));
  ship.y = Math.max(SHIP.radius, Math.min(WORLD.height - SHIP.radius, ship.y));
  if ((ship.x === SHIP.radius || ship.x === WORLD.width - SHIP.radius) && Math.abs(ship.vx) > 60) {
    ship.vx *= -0.4;
  }
  if ((ship.y === SHIP.radius || ship.y === WORLD.height - SHIP.radius) && Math.abs(ship.vy) > 60) {
    ship.vy *= -0.4;
  }

  // --- the star: flare ring burns, the surface kills ---------------------
  const starDist = distance(ship.x, ship.y, WORLD.starX, WORLD.starY);
  state.inFlare = starDist < WORLD.flareRadius && starDist > WORLD.starRadius;
  if (state.inFlare) {
    damageShip(state, WORLD.flareDamage * dt, 'caught in a solar flare');
    if (state.status !== 'playing') return EVENT_OVER | EVENT_DAMAGE;
  }
  if (starDist < WORLD.starRadius + SHIP.radius) {
    const push = (WORLD.starRadius + SHIP.radius - starDist) || 1;
    ship.x += ((ship.x - WORLD.starX) / starDist) * push;
    ship.y += ((ship.y - WORLD.starY) / starDist) * push;
    damageShip(state, 30 * dt, 'grazed the star Helion');
    if (state.status !== 'playing') return EVENT_OVER | EVENT_DAMAGE;
  }

  // --- planets: bump, or scan -------------------------------------------
  state.scanning = null;
  for (const planet of state.planets) {
    const d = distance(ship.x, ship.y, planet.x, planet.y);
    const minDist = planet.radius + SHIP.radius;
    if (d < minDist) {
      const nx = (ship.x - planet.x) / (d || 1);
      const ny = (ship.y - planet.y) / (d || 1);
      ship.x = planet.x + nx * minDist;
      ship.y = planet.y + ny * minDist;
      const into = -(ship.vx * nx + ship.vy * ny);
      if (into > 220 && ship.impactCooldown <= 0) {
        damageShip(state, Math.min(8, (into - 220) / 12), `hard impact on ${planet.name}`);
        ship.impactCooldown = 0.8;
        events |= EVENT_DAMAGE;
      }
      ship.vx -= nx * into * 1.4;
      ship.vy -= ny * into * 1.4;
      if (state.status !== 'playing') return EVENT_OVER | events;
    }
    if (!planet.surveyed && d < SCAN.range + planet.radius && cmd.scan && ship.fuel > 0) {
      state.scanning = planet.id;
      planet.scanProgress += dt / SCAN.seconds;
      if (planet.scanProgress >= 1) {
        planet.surveyed = true;
        planet.scanProgress = 1;
        state.surveyedCount += 1;
        state.score += planet.points;
        state.credits += 25;
        ship.fuel = Math.max(0, ship.fuel - SHIP.scanCost);
        events |= EVENT_SURVEYED;
        state.events.push({ type: 'surveyed', planet });
        addLog(state, `Surveyed ${planet.name} — ${planet.kind}. ${planet.blurb} (+${planet.points} pts)`);
        if (state.surveyedCount === state.planets.length) {
          state.status = 'won';
          events |= EVENT_OVER;
          state.events.push({ type: 'over' });
          addLog(state, `All 8 worlds surveyed in ${formatTime(state.time)}. Mission complete!`);
          return events;
        }
      }
    } else if (!planet.surveyed) {
      planet.scanProgress = Math.max(0, planet.scanProgress - dt / (SCAN.seconds * 2));
    }
  }

  // --- waystations: slow, free refuel while docked -----------------------
  state.docked = false;
  for (const station of state.stations) {
    if (distance(ship.x, ship.y, station.x, station.y) < SHIP.dockRadius) {
      state.docked = true;
      if (ship.fuel < SHIP.fuelMax) {
        ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + SHIP.refuelRate * dt);
        events |= EVENT_REFUEL;
        state.events.push({ type: 'refuel', station });
      }
    }
  }

  // --- asteroids drift and hit hard --------------------------------------
  for (const rock of state.asteroids) {
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.spin * dt;
    if (rock.x < -40) rock.x = WORLD.width + 40;
    if (rock.x > WORLD.width + 40) rock.x = -40;
    if (rock.y < -40) rock.y = WORLD.height + 40;
    if (rock.y > WORLD.height + 40) rock.y = -40;
    const d = distance(ship.x, ship.y, rock.x, rock.y);
    if (d < rock.radius + SHIP.radius) {
      const nx = (ship.x - rock.x) / (d || 1);
      const ny = (ship.y - rock.y) / (d || 1);
      ship.x = rock.x + nx * (rock.radius + SHIP.radius + 1);
      ship.y = rock.y + ny * (rock.radius + SHIP.radius + 1);
      const hitSpeed = Math.abs(ship.vx * nx + ship.vy * ny) + 60;
      if (ship.impactCooldown <= 0) {
        damageShip(state, HAZARDS.asteroidDamage * Math.min(1.6, hitSpeed / 160), 'asteroid strike');
        ship.impactCooldown = 0.8;
        events |= EVENT_DAMAGE;
      }
      rock.vx -= nx * 60;
      rock.vy -= ny * 60;
      if (state.status !== 'playing') return EVENT_OVER | events;
    }
  }

  // --- pirate drones: they chase, they bump ------------------------------
  for (const drone of state.drones) {
    drone.cooldown = Math.max(0, drone.cooldown - dt);
    drone.retreat = Math.max(0, drone.retreat - dt);
    const d = distance(ship.x, ship.y, drone.x, drone.y);
    const home = distance(drone.x, drone.y, drone.homeX, drone.homeY);
    let ax = 0;
    let ay = 0;
    if (drone.retreat > 0) {
      // After a ram the drone breaks off and drifts home, giving the
      // player a window to finish a scan or escape.
      if (home > 60) {
        ax = (drone.homeX - drone.x) / home;
        ay = (drone.homeY - drone.y) / home;
      }
    } else if (d < HAZARDS.droneAggro) {
      ax = (ship.x - drone.x) / (d || 1);
      ay = (ship.y - drone.y) / (d || 1);
    } else if (home > 60) {
      ax = (drone.homeX - drone.x) / home;
      ay = (drone.homeY - drone.y) / home;
    }
    drone.vx += ax * HAZARDS.droneSpeed * dt * 2;
    drone.vy += ay * HAZARDS.droneSpeed * dt * 2;
    drone.vx *= Math.exp(-1.2 * dt);
    drone.vy *= Math.exp(-1.2 * dt);
    drone.x += drone.vx * dt;
    drone.y += drone.vy * dt;
    if (d < SHIP.radius + 16 && drone.cooldown <= 0) {
      drone.cooldown = HAZARDS.droneCooldown;
      drone.retreat = HAZARDS.droneRetreat;
      damageShip(state, HAZARDS.droneDamage, 'pirate drone rammed the hull');
      events |= EVENT_DAMAGE;
      const nx = (ship.x - drone.x) / (d || 1);
      const ny = (ship.y - drone.y) / (d || 1);
      ship.vx += nx * 140;
      ship.vy += ny * 140;
      if (state.status !== 'playing') return EVENT_OVER | events;
    }
  }

  // --- pickups ------------------------------------------------------------
  for (const item of state.pickups) {
    if (!item.active) continue;
    item.bob += dt * 2;
    if (distance(ship.x, ship.y, item.x, item.y) < PICKUPS.pickupRadius + SHIP.radius) {
      item.active = false;
      events |= EVENT_PICKUP;
      if (item.kind === 'fuel') {
        ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + PICKUPS.fuelValue);
        state.events.push({ type: 'pickup', kind: 'fuel', value: PICKUPS.fuelValue });
        addLog(state, `Salvaged a fuel cell (+${PICKUPS.fuelValue} fuel).`);
      } else if (item.kind === 'repair') {
        ship.hull = Math.min(SHIP.hullMax, ship.hull + PICKUPS.repairValue);
        state.events.push({ type: 'pickup', kind: 'repair', value: PICKUPS.repairValue });
        addLog(state, `Salvaged a repair kit (+${PICKUPS.repairValue} hull).`);
      } else {
        state.credits += PICKUPS.cacheValue;
        state.events.push({ type: 'pickup', kind: 'cache', value: PICKUPS.cacheValue });
        addLog(state, `Recovered a lost data cache (+${PICKUPS.cacheValue} credits).`);
      }
    }
  }

  // --- out of fuel: drift, then stranded ----------------------------------
  if (ship.fuel <= 0 && Math.hypot(ship.vx, ship.vy) < 14) {
    state.strandedTimer += dt;
    if (state.strandedTimer > 2.5) {
      state.status = 'lost';
      state.lostReason = 'stranded';
      events |= EVENT_OVER;
      state.events.push({ type: 'over' });
      addLog(state, 'Fuel exhausted. ASTRAEA drifts, silent, between the stars.');
      return events;
    }
  } else {
    state.strandedTimer = 0;
  }

  return events;
}
