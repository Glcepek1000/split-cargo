// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between five screens: attract (a live autopilot demo), play,
// how-to, paused and game over.
//
// ?seed=N fixes the parcel shuffle. ?shot=cover|play|howto|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, FIELD, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_BAD, EVENT_CUT, EVENT_GOOD, EVENT_HOLD, EVENT_JAM,
  EVENT_OVER, EVENT_SPILL, EVENT_WIN,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_CUT, ACTION_HOLD, ACTION_HOWTO, ACTION_NEXT_CHIP,
  ACTION_NEXT_PARCEL, ACTION_PAUSE, ACTION_PREV_PARCEL, ACTION_ROUTE0,
  ACTION_ROUTE1, ACTION_WASTE, createInput,
} from './input.js';
import { createRenderer, hitAt, SCREEN_ATTRACT, SCREEN_HOWTO, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY } from './render.js';
import { stageShot } from './shots.js';
import { createSound } from './sound.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;
/** Steps between autopilot actions in the attract demo, so it reads as real play. */
const ATTRACT_EVERY = 18;
/** Milliseconds between beam steps while a direction key is held. */
const BEAM_REPEAT_MS = 130;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const view = renderer.view;
    return {
      x: ((clientX - rect.left) * ratio - view.x) / view.scale,
      y: ((clientY - rect.top) * ratio - view.y) / view.scale,
    };
  });
  let screen = SCREEN_ATTRACT;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let attractStep = 0;
  let beamRepeatAt = 0;
  let previousScreen = SCREEN_PLAY;

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM' && !event.repeat) {
      const muted = sound.toggleMute();
      status.textContent = muted ? 'Sound off.' : 'Sound on.';
    }
  });

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    attractStep = 0;
    screen = SCREEN_PLAY;
    sound.unlock();
    announce('Playing. Cut a parcel, feed the needs.');
  }

  function endGame(won) {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (won) sound.win();
    announce(won ? `Round complete. Score ${world.state.score}.` : `Round over. Score ${world.state.score}. Best ${best}.`);
  }

  function playEventSounds(events) {
    if (events & EVENT_WIN) return; // endGame plays the win jingle.
    if (events & EVENT_SPILL) sound.spill();
    else if (events & EVENT_GOOD) sound.good();
    else if (events & EVENT_CUT) sound.cut();
    else if (events & EVENT_JAM) sound.jam();
    else if (events & EVENT_HOLD) sound.hold();
    else if (events & EVENT_BAD) sound.bad();
  }

  function handleClick(point) {
    if (!point) return;
    const hit = hitAt(point.x, point.y, world.state);
    if (hit.kind === 'howto') {
      if (screen === SCREEN_HOWTO) screen = previousScreen;
      else {
        previousScreen = screen;
        screen = SCREEN_HOWTO;
      }
      return;
    }
    if (screen === SCREEN_ATTRACT) {
      startGame();
      return;
    }
    if (screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    sound.unlock();
    if (hit.kind === 'parcel') {
      world.selectParcel(hit.index);
      world.setBeam(hit.position);
    } else if (hit.kind === 'cut') {
      const events = world.cut();
      playEventSounds(events);
      if (events & EVENT_OVER) endGame(Boolean(events & EVENT_WIN));
    } else if (hit.kind === 'chip') {
      world.selectChip(hit.index);
    } else if (hit.kind === 'chute') {
      const target = ['need0', 'need1', 'waste', 'hold'][hit.index];
      let events = 0;
      if (target === 'hold') events = world.holdSwap();
      else events = world.route(target);
      playEventSounds(events);
      if (events & EVENT_OVER) endGame(Boolean(events & EVENT_WIN));
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (click) handleClick(click);
    // One frame can batch several one-shot presses (two keys within 16 ms): handle
    // each flag in turn and never drop a batched flag behind an early return.
    if (actions & ACTION_HOWTO) {
      if (screen === SCREEN_HOWTO) screen = previousScreen;
      else if (screen === SCREEN_PLAY || screen === SCREEN_ATTRACT || screen === SCREEN_PAUSED) {
        previousScreen = screen;
        screen = SCREEN_HOWTO;
      }
    }
    if (screen === SCREEN_ATTRACT) {
      if (actions & (ACTION_CONFIRM | ACTION_CUT)) startGame();
      return;
    }
    if (screen === SCREEN_OVER) {
      if (actions & (ACTION_CONFIRM | ACTION_CUT)) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM | ACTION_CUT)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_CUT) {
      const events = world.cut();
      playEventSounds(events);
      if (events & EVENT_OVER) {
        endGame(Boolean(events & EVENT_WIN));
        return;
      }
    }
    if (actions & ACTION_HOLD) {
      const events = world.holdSwap();
      playEventSounds(events);
    }
    if (actions & ACTION_ROUTE0) {
      const events = world.route('need0');
      playEventSounds(events);
      if (events & EVENT_OVER) {
        endGame(Boolean(events & EVENT_WIN));
        return;
      }
    }
    if (actions & ACTION_ROUTE1) {
      const events = world.route('need1');
      playEventSounds(events);
      if (events & EVENT_OVER) {
        endGame(Boolean(events & EVENT_WIN));
        return;
      }
    }
    if (actions & ACTION_WASTE) {
      const events = world.route('waste');
      playEventSounds(events);
      if (events & EVENT_OVER) {
        endGame(Boolean(events & EVENT_WIN));
        return;
      }
    }
    if (actions & ACTION_NEXT_CHIP) world.cycleChip(1);
    if (actions & ACTION_NEXT_PARCEL) world.cycleParcel(1);
    if (actions & ACTION_PREV_PARCEL) world.cycleParcel(-1);
  }

  function step(now) {
    // The beam steers while a direction key is held, on a repeat timer.
    const direction = input.beamDirection();
    if (direction !== 0 && now >= beamRepeatAt) {
      world.moveBeam(direction);
      beamRepeatAt = now + BEAM_REPEAT_MS;
    } else if (direction === 0) {
      beamRepeatAt = 0;
    }
    if (screen === SCREEN_ATTRACT) {
      attractStep += 1;
      if (attractStep % ATTRACT_EVERY === 0) {
        // The demo pilot: same rules, slowed down — route a match, else cut a parcel.
        const state = world.state;
        let acted = false;
        for (let chip = 0; chip < state.chips.length && !acted; chip += 1) {
          for (let need = 0; need < state.needs.length && !acted; need += 1) {
            if (state.chips[chip].word === state.needs[need].word) {
              world.selectChip(chip);
              world.route(need === 0 ? 'need0' : 'need1');
              acted = true;
            }
          }
        }
        if (!acted) {
          const hanging = world.hangingParcels();
          for (let parcel = 0; parcel < hanging.length && !acted; parcel += 1) {
            const split = hanging[parcel].split;
            if (state.needs.some((need) => need.word === split.left || need.word === split.right)) {
              world.selectParcel(parcel);
              world.setBeam(split.left.length);
              world.cut();
              acted = true;
            }
          }
        }
        if (!acted && world.hangingParcels().length > 0) {
          // A full tray blocks cutting: clear one half first.
          if (world.state.chips.length >= 6) {
            world.selectChip(0);
            world.route('waste');
          } else {
            world.selectParcel(0);
            world.setBeam(world.hangingParcels()[0].split.left.length);
            world.cut();
          }
        }
        if (world.state.phase !== 'play') world.reset();
      }
    }
    if (screen === SCREEN_PLAY || screen === SCREEN_ATTRACT) {
      const events = world.step(STEP);
      playEventSounds(events);
      if (events & EVENT_OVER) {
        if (screen === SCREEN_PLAY) endGame(Boolean(events & EVENT_WIN));
        else world.reset();
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY || screen === SCREEN_ATTRACT) {
      while (accumulator >= STEP && (screen === SCREEN_PLAY || screen === SCREEN_ATTRACT)) {
        step(now);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting needs expire unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Split Cargo. Press Space or click to play. Press question mark for how to play.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
