// Keyboard and mouse, in one place: held keys as a set, a click queue the
// menus consume, and a helper that turns the driving keys into a car input.

/** Keys that drive the car, and the menu keys. */
export const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  nitro: ['ShiftLeft', 'ShiftRight'],
  pause: ['KeyP', 'Escape'],
  mute: ['KeyM'],
  confirm: ['Enter', 'Space'],
};

/** Make the input state and attach its listeners to the window. */
export function makeInput() {
  const input = {
    held: new Set(),
    pressed: new Set(),
    clicks: [],
    mouse: { x: 0, y: 0 },
  };

  window.addEventListener('keydown', (event) => {
    const all = Object.values(KEYS).flat();
    if (all.includes(event.code)) event.preventDefault();
    if (!event.repeat) input.pressed.add(event.code);
    input.held.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    input.held.delete(event.code);
  });
  window.addEventListener('blur', () => {
    input.held.clear();
  });
  window.addEventListener('mousemove', (event) => {
    input.mouse.x = event.clientX;
    input.mouse.y = event.clientY;
  });
  window.addEventListener('mousedown', (event) => {
    input.clicks.push({ x: event.clientX, y: event.clientY, button: event.button });
  });
  return input;
}

/** Was any of these codes pressed since the last frame? */
export function pressedAny(input, codes) {
  return codes.some((c) => input.pressed.has(c));
}

/** Is any of these codes held right now? */
export function heldAny(input, codes) {
  return codes.some((c) => input.held.has(c));
}

/** Clear the per-frame pressed set and click queue; call once a frame. */
export function endFrame(input) {
  input.pressed.clear();
  input.clicks.length = 0;
}

/**
 * Turn the driving keys into a car input: { steer, throttle, brake, nitro }.
 * An autopilot may override it (the screenshot stager drives this way).
 */
export function driveInput(input) {
  const steer = (heldAny(input, KEYS.right) ? 1 : 0) - (heldAny(input, KEYS.left) ? 1 : 0);
  return {
    steer,
    throttle: heldAny(input, KEYS.up) ? 1 : 0,
    brake: heldAny(input, KEYS.down) ? 1 : 0,
    nitro: heldAny(input, KEYS.nitro),
  };
}
