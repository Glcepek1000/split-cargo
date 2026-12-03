// Keyboard and pointer input. One-shot presses (cut, route, hold, pause) are queued as bit
// flags and taken once by the loop, so a press between two frames is never lost and never
// counted twice. Held keys steer the beam. Pointer clicks arrive as logical field points
// (the renderer scales the canvas); the loop hit-tests them.

export const ACTION_CONFIRM = 1;
export const ACTION_CUT = 2;
export const ACTION_PAUSE = 4;
export const ACTION_HOWTO = 8;
export const ACTION_HOLD = 16;
export const ACTION_ROUTE0 = 32;
export const ACTION_ROUTE1 = 64;
export const ACTION_WASTE = 128;
export const ACTION_NEXT_CHIP = 256;
export const ACTION_NEXT_PARCEL = 512;
export const ACTION_PREV_PARCEL = 1024;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CUT = new Set(['Enter', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const HOWTO = new Set(['Slash', 'F1']);
const HOLD = new Set(['KeyH']);
const ROUTE0 = new Set(['Digit1', 'Numpad1']);
const ROUTE1 = new Set(['Digit2', 'Numpad2']);
const WASTE = new Set(['Digit3', 'Numpad3']);
const NEXT_CHIP = new Set(['Tab']);
const NEXT_PARCEL = new Set(['ArrowDown']);
const PREV_PARCEL = new Set(['ArrowUp']);

export function createInput(canvas, toLogical) {
  let left = false;
  let right = false;
  let actions = 0;
  let click = null;

  function press(code, event) {
    if (LEFT.has(code)) left = true;
    else if (RIGHT.has(code)) right = true;
    else if (CUT.has(code)) actions |= ACTION_CUT;
    else if (PAUSE.has(code)) actions |= ACTION_PAUSE;
    else if (HOWTO.has(code)) actions |= ACTION_HOWTO;
    else if (HOLD.has(code)) actions |= ACTION_HOLD;
    else if (ROUTE0.has(code)) actions |= ACTION_ROUTE0;
    else if (ROUTE1.has(code)) actions |= ACTION_ROUTE1;
    else if (WASTE.has(code)) actions |= ACTION_WASTE;
    else if (NEXT_CHIP.has(code)) actions |= ACTION_NEXT_CHIP;
    else if (NEXT_PARCEL.has(code)) actions |= ACTION_NEXT_PARCEL;
    else if (PREV_PARCEL.has(code)) actions |= ACTION_PREV_PARCEL;
    else return false;
    event.preventDefault();
    return true;
  }

  window.addEventListener('keydown', (event) => {
    if (!event.repeat) press(event.code, event);
    else if (LEFT.has(event.code) || RIGHT.has(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    click = toLogical(event.clientX, event.clientY);
    actions |= ACTION_CONFIRM;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    beamDirection() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last pointer click in logical field coordinates, or null. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
