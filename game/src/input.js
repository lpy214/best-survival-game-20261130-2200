// Keyboard and pointer input for Embervale. Held keys give a movement vector;
// one-shot presses (swing, eat, cook, build, pause, confirm) are queued as bit
// flags and taken once by the loop, so a press between two frames is never lost
// and never counted twice. The mouse position is tracked in field coordinates
// so the player can aim the axe with the pointer.

export const ACTION_SWING = 1;
export const ACTION_EAT = 2;
export const ACTION_COOK = 4;
export const ACTION_BUILD_CAMPFIRE = 8;
export const ACTION_BUILD_SPIKES = 16;
export const ACTION_BUILD_WALL = 32;
export const ACTION_PAUSE = 64;
export const ACTION_CONFIRM = 128;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);

export function createInput(canvas, toField) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let actions = 0;
  // Where the pointer is, in field coordinates; null until the mouse moves.
  let mouse = null;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (event.code === 'Space') {
      // Space both starts the game (title / game-over screens) and swings the
      // axe (in play); the loop tells the two apart by the screen it is on.
      if (!event.repeat) actions |= ACTION_SWING | ACTION_CONFIRM;
    } else if (event.code === 'KeyE') {
      if (!event.repeat) actions |= ACTION_EAT;
    } else if (event.code === 'KeyC') {
      if (!event.repeat) actions |= ACTION_COOK;
    } else if (event.code === 'Digit1') {
      if (!event.repeat) actions |= ACTION_BUILD_CAMPFIRE;
    } else if (event.code === 'Digit2') {
      if (!event.repeat) actions |= ACTION_BUILD_SPIKES;
    } else if (event.code === 'Digit3') {
      if (!event.repeat) actions |= ACTION_BUILD_WALL;
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'Enter') {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
  });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = toField(event.clientX - rect.left, event.clientY - rect.top);
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = toField(event.clientX - rect.left, event.clientY - rect.top);
    // A click both starts the game and swings the axe; the loop tells the two
    // apart by the screen it is on.
    actions |= ACTION_SWING | ACTION_CONFIRM;
  });

  return {
    /** Movement vector, each component -1, 0 or 1. */
    move() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** The pointer's field position, or null before the mouse has moved. */
    pointer() {
      return mouse;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
