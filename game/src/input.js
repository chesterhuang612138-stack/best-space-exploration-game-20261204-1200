// Keyboard and mouse input: one object the game loop reads every frame.
// Arrow keys and WASD thrust, E or Space scans, P pauses, M mutes, R restarts,
// Enter starts. Clicking the star chart sets a navigation waypoint.

export const KEY_THRUST = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    waypoint: null, // { x, y } in world coordinates, or null
    pressed: new Set(), // keys pressed since last read, for one-shot actions
    mouse: { x: 0, y: 0, inside: false },
  };

  function codeOf(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) input.pressed.add(codeOf(event));
    input.keys.add(codeOf(event));
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(codeOf(event));
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
    input.mouse.inside = true;
  });
  canvas.addEventListener('mouseleave', () => {
    input.mouse.inside = false;
  });
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
    input.waypoint = { clientX: input.mouse.x, clientY: input.mouse.y, fresh: true };
  });

  return input;
}

/** Thrust vector from the keys held this frame, each component in [-1, 1]. */
export function thrustFromKeys(input) {
  let tx = 0;
  let ty = 0;
  for (const code of input.keys) {
    const dir = KEY_THRUST[code];
    if (dir) {
      tx += dir[0];
      ty += dir[1];
    }
  }
  const mag = Math.hypot(tx, ty);
  if (mag > 1) {
    tx /= mag;
    ty /= mag;
  }
  return { tx, ty, manual: mag > 0 };
}

/** True while E or Space is held (hold-to-scan). */
export function scanHeld(input) {
  return input.keys.has('KeyE') || input.keys.has('Space');
}

/** Consume a one-shot key press (Enter, P, M, R, Escape) if it happened. */
export function consumePress(input, code) {
  if (input.pressed.has(code)) {
    input.pressed.delete(code);
    return true;
  }
  return false;
}

/** Clear one-shot presses at the end of each frame. */
export function endFrame(input) {
  input.pressed.clear();
}
