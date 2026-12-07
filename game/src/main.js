// ASTRAEA — Deep Field Survey: the game loop. Wires input, the simulation,
// the renderer and the sound together, and owns the screens (title, play,
// pause, over). With ?shot=start|play|survey|end in the URL it instead stages
// one deterministic scene and draws a single frame, for screenshots.

import { VIEW } from './config.js';
import { createWorld, stepWorld } from './world.js';
import { cameraFor, render, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { consumePress, createInput, endFrame, scanHeld, thrustFromKeys } from './input.js';
import { createAudio, engineHum, playDamage, playGameOver, playPickup, playScanTick, playSurveyed, playVictory, setMuted, unlockAudio } from './audio.js';
import { stageShot, worldForShot } from './shots.js';
import { steerToward } from './world.js';

const BEST_KEY = 'astraea-best-score';
const STEP_MAX = 0.05;

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '1', 10);
const seed = Number.isFinite(seedParam) ? seedParam : 1;
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const statusEl = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();

let state = createWorld(seed);
let screen = SCREEN_TITLE;
let best = 0;
try {
  best = Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
} catch {
  best = 0;
}

function saveBest() {
  if (state.score > best) {
    best = state.score;
    try {
      window.localStorage.setItem(BEST_KEY, String(best));
    } catch {
      // Best score is a nicety; a blocked store must not break the game.
    }
  }
}

/** Convert a click on the canvas (CSS pixels) to a world-space waypoint. */
function clickToWorld(clientX, clientY, camera) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = VIEW.width / Math.max(1, rect.width);
  const scaleY = VIEW.height / Math.max(1, rect.height);
  return {
    x: camera.x + (clientX - rect.left) * scaleX - VIEW.width / 2,
    y: camera.y + (clientY - rect.top) * scaleY - VIEW.height / 2,
  };
}

function restart() {
  state = createWorld(seed);
  screen = SCREEN_PLAY;
  announce('Launched. Survey all eight worlds.');
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function handleEvents(now) {
  for (const event of state.events) {
    if (event.type === 'surveyed') {
      playSurveyed(audio);
      announce(`Surveyed ${event.planet.name}. ${state.surveyedCount} of ${state.planets.length} worlds.`);
    } else if (event.type === 'pickup') {
      playPickup(audio);
    } else if (event.type === 'damage') {
      playDamage(audio);
    } else if (event.type === 'over') {
      saveBest();
      if (state.status === 'won') playVictory(audio);
      else playGameOver(audio);
      announce(state.status === 'won'
        ? `Mission complete. Score ${state.score}.`
        : 'Mission failed.');
    }
  }
}

let lastScanTick = 0;

function frame(now) {
  const dt = Math.min(STEP_MAX, (now - (frame.last ?? now)) / 1000 || 0);
  frame.last = now;

  if (consumePress(input, 'KeyM')) {
    setMuted(audio, !audio.muted);
  }
  if (input.pressed.size > 0) unlockAudio(audio);

  if (screen === SCREEN_TITLE) {
    if (consumePress(input, 'Enter') || consumePress(input, 'NumpadEnter')) restart();
  } else if (screen === SCREEN_PLAY) {
    if (consumePress(input, 'KeyP') || consumePress(input, 'Escape')) {
      screen = SCREEN_PAUSED;
    } else {
      const camera = cameraFor(state);
      // A fresh click sets a nav target; manual thrust overrides it.
      if (input.waypoint?.fresh) {
        input.waypoint.fresh = false;
        state.waypoint = clickToWorld(input.waypoint.clientX, input.waypoint.clientY, camera);
      }
      const keys = thrustFromKeys(input);
      let cmd;
      if (keys.manual) {
        cmd = { tx: keys.tx, ty: keys.ty, scan: scanHeld(input) };
      } else if (state.waypoint) {
        const steer = steerToward(state, state.waypoint.x, state.waypoint.y);
        if (steer.arrived) {
          state.waypoint = null;
          cmd = { tx: 0, ty: 0, scan: scanHeld(input) };
        } else {
          cmd = { tx: steer.tx, ty: steer.ty, scan: scanHeld(input) };
        }
      } else {
        cmd = { tx: 0, ty: 0, scan: scanHeld(input) };
      }
      stepWorld(state, dt, cmd);
      if (state.scanning && now - lastScanTick > 260) {
        lastScanTick = now;
        playScanTick(audio);
      }
      engineHum(audio, state.ship.thrusting);
      handleEvents(now);
      if (state.status !== 'playing') screen = SCREEN_OVER;
    }
  } else if (screen === SCREEN_PAUSED) {
    engineHum(audio, false);
    if (consumePress(input, 'KeyP') || consumePress(input, 'Escape')) screen = SCREEN_PLAY;
  } else if (screen === SCREEN_OVER) {
    engineHum(audio, false);
    if (consumePress(input, 'KeyR') || consumePress(input, 'Enter')) restart();
  }

  render(ctx, state, screen, cameraFor(state), now, best);
  endFrame(input);
  window.__game = { state, screen, best };
  requestAnimationFrame(frame);
}

if (shotName) {
  // Screenshot mode: stage the scene from the real rules and draw one frame.
  const shotWorld = worldForShot(seed);
  const staged = stageShot(shotName, shotWorld);
  state = shotWorld;
  screen = staged.screen;
  best = staged.best;
  render(ctx, state, screen, cameraFor(state), 1200, best);
  window.__game = { state, screen, best };
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}
