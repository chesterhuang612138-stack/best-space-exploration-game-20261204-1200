// The screenshot scenes behind ?shot=start|play|survey|end. Each one plays
// the real rules forward from a fresh world, steered by a simple autopilot
// (fly to the nearest unsurveyed world, hold position and scan it; detour to
// a waystation when fuel runs low), so every frame is what a real game looks
// like and the same seed always gives the same frame.

import { SCAN, WORLD } from './config.js';
import { createWorld, stepWorld, steerToward } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;
const START_SECONDS = 6;
const PLAY_SECONDS = 46;
const SURVEY_SECONDS = 30;
const END_LIMIT_SECONDS = 600;

/**
 * Steer toward (tx, ty), skirting any world, the star, or a nearby asteroid
 * that lies on the straight line there: aim at a point beside the obstacle
 * instead, so the ship never flies through a planet it is not visiting or
 * into a rock it could have dodged. Asteroids drift, so only ones close to
 * the ship count, and they need less clearance than a world.
 */
function steerLeg(state, tx, ty, skipPlanetId) {
  const ship = state.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const len = Math.hypot(dx, dy) || 1;
  const obstacles = state.planets
    .filter((p) => p.id !== skipPlanetId)
    .map((p) => ({ x: p.x, y: p.y, radius: p.radius, clear: 230 }));
  obstacles.push({ x: WORLD.starX, y: WORLD.starY, radius: WORLD.flareRadius, clear: 230 });
  for (const rock of state.asteroids) {
    if (Math.hypot(rock.x - ship.x, rock.y - ship.y) > 300) continue;
    obstacles.push({ x: rock.x, y: rock.y, radius: rock.radius, clear: 70, band: 45 });
  }
  for (const obstacle of obstacles) {
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((obstacle.x - ship.x) * dx + (obstacle.y - ship.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = ship.x + dx * t;
    const cy = ship.y + dy * t;
    // Worlds and the star need a wide berth; a rock only counts when it
    // sits almost on the leg, and the dodge is a small sidestep, so the
    // autopilot does not burn its fuel on wide swerves.
    const band = obstacle.band ?? 90;
    if (Math.hypot(obstacle.x - cx, obstacle.y - cy) < obstacle.radius + band) {
      const nx = -dy / len;
      const ny = dx / len;
      const side = Math.sign((ship.x - obstacle.x) * nx + (ship.y - obstacle.y) * ny) || 1;
      return steerToward(state,
        obstacle.x + nx * side * (obstacle.radius + obstacle.clear),
        obstacle.y + ny * side * (obstacle.radius + obstacle.clear));
    }
  }
  return steerToward(state, tx, ty);
}

/**
 * The autopilot, as a closure with one piece of memory: once it decides to
 * refuel it stays docked until the tank is nearly full (95), instead of
 * leaving at the low-fuel threshold and shuttling back and forth.
 */
function makeAutopilot() {
  let refueling = false;
  return function autopilot(state) {
    const ship = state.ship;
    if (refueling || ship.fuel < 40) {
      refueling = ship.fuel < 95;
      let best = null;
      let bestDist = Infinity;
      for (const station of state.stations) {
        const d = Math.hypot(ship.x - station.x, ship.y - station.y);
        if (d < bestDist) {
          bestDist = d;
          best = station;
        }
      }
      if (best) {
        const steer = steerLeg(state, best.x, best.y, null);
        return { tx: steer.tx, ty: steer.ty, scan: false };
      }
    }
    let planet = null;
    let planetDist = Infinity;
    // A battered hull detours for the nearest repair kit first: a player
    // who ignores the salvage does not survive the belt.
    if (ship.hull < 50) {
      let kit = null;
      let kitDist = Infinity;
      for (const item of state.pickups) {
        if (!item.active || item.kind !== 'repair') continue;
        const d = Math.hypot(ship.x - item.x, ship.y - item.y);
        if (d < kitDist) {
          kitDist = d;
          kit = item;
        }
      }
      if (kit && kitDist < 2000) {
        const steer = steerLeg(state, kit.x, kit.y, null);
        return { tx: steer.tx, ty: steer.ty, scan: false };
      }
    }
    for (const candidate of state.planets) {
      if (candidate.surveyed) continue;
      const d = Math.hypot(ship.x - candidate.x, ship.y - candidate.y);
      if (d < planetDist) {
        planetDist = d;
        planet = candidate;
      }
    }
    if (!planet) return { tx: 0, ty: 0, scan: false };
    if (planetDist < SCAN.range + planet.radius) {
      // Hold station ~200px off the surface and scan: steering at the hold
      // point brakes the ship instead of letting it drift into the planet.
      const d = planetDist || 1;
      const holdX = planet.x + ((ship.x - planet.x) / d) * (planet.radius + 200);
      const holdY = planet.y + ((ship.y - planet.y) / d) * (planet.radius + 200);
      const steer = steerToward(state, holdX, holdY);
      return { tx: steer.tx, ty: steer.ty, scan: true };
    }
    const steer = steerLeg(state, planet.x, planet.y, planet.id);
    return { tx: steer.tx, ty: steer.ty, scan: false };
  };
}

function runSeconds(state, seconds, drive) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (state.status !== 'playing') break;
    stepWorld(state, STEP, drive(state));
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Scenes: start (title over a drifting ship), play (mid-survey, log filling),
 * survey (a scan ring half-drawn around a world), end (mission complete).
 */
export function stageShot(name, world) {
  const drive = makeAutopilot();
  if (name === 'survey') {
    runSeconds(world, SURVEY_SECONDS, drive);
    // Stop mid-scan of the next world so the scan ring is visible.
    const target = world.planets.find((p) => !p.surveyed);
    if (target && world.status === 'playing') {
      world.ship.x = target.x - (target.radius + 180);
      world.ship.y = target.y;
      world.ship.vx = 0;
      world.ship.vy = 0;
      for (let i = 0; i < Math.floor(1.4 / STEP); i += 1) {
        stepWorld(world, STEP, { tx: 0, ty: 0, scan: true });
      }
    }
    return { screen: SCREEN_PLAY, best: world.score };
  }
  if (name === 'play') {
    runSeconds(world, PLAY_SECONDS, drive);
    return { screen: world.status === 'playing' ? SCREEN_PLAY : SCREEN_OVER, best: world.score };
  }
  if (name === 'end') {
    runSeconds(world, END_LIMIT_SECONDS, drive);
    return { screen: SCREEN_OVER, best: world.score };
  }
  runSeconds(world, START_SECONDS, () => ({ tx: 0, ty: 0.12, scan: false }));
  return { screen: SCREEN_TITLE, best: 0 };
}

/** A fresh world for a shot (createWorld is pure, so staging is repeatable). */
export function worldForShot(seed) {
  return createWorld(seed);
}
