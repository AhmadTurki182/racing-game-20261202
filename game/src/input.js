// Keyboard and mouse input. Held keys give throttle and steering; one-shot presses
// (start, restart, pause, mute) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. The mouse steers too:
// the car turns toward the pointer, and holding the button floors the throttle.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let mouseDown = false;
  let mouseX = 0;
  let mouseY = 0;
  let mouseSeen = false;
  let actions = 0;

  function press(event, set) {
    if (UP.has(event.code)) up = set;
    else if (DOWN.has(event.code)) down = set;
    else if (LEFT.has(event.code)) left = set;
    else if (RIGHT.has(event.code)) right = set;
    else return false;
    return true;
  }

  window.addEventListener('keydown', (event) => {
    if (press(event, true)) event.preventDefault();
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
      event.preventDefault();
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    }
  });
  window.addEventListener('keyup', (event) => {
    press(event, false);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    up = false;
    down = false;
    left = false;
    right = false;
    mouseDown = false;
  });

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
    mouseSeen = true;
  }
  canvas.addEventListener('pointerdown', (event) => {
    pointerPosition(event);
    mouseDown = true;
    actions |= ACTION_CONFIRM;
  });
  canvas.addEventListener('pointermove', pointerPosition);
  window.addEventListener('pointerup', () => {
    mouseDown = false;
  });

  return {
    /** Throttle -1..1: keys up/down, or the held mouse button flooring it. */
    throttle() {
      if (mouseDown) return 1;
      return (up ? 1 : 0) - (down ? 1 : 0);
    },
    /** Steering -1..1 from the keys, or toward the pointer when the mouse is held. */
    steer(carAngle, carX, carY) {
      const keys = (right ? 1 : 0) - (left ? 1 : 0);
      if (keys !== 0 || !mouseDown || !mouseSeen) return keys;
      const dx = mouseX - carX;
      const dy = mouseY - carY;
      if (Math.hypot(dx, dy) < 24) return 0;
      let want = Math.atan2(dy, dx) - carAngle;
      while (want > Math.PI) want -= 2 * Math.PI;
      while (want < -Math.PI) want += 2 * Math.PI;
      return Math.max(-1, Math.min(1, want * 2.2));
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
