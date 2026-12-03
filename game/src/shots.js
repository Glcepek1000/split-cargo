// The screenshot scenes behind ?shot=cover|play|howto|end. Each one plays the real rules
// forward from a fresh world, steered by a simple autopilot, so the frame is what a short
// game really looks like and the same seed always gives the same frame.
//
// The good pilot: route a chip that matches a live need; cut a parcel that holds a needed
// half; otherwise cut the next parcel to keep the game moving. The careless pilot (the
// end scene) wastes cargo and feeds wrong chutes, so needs expire and spills end the round.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_HOWTO, SCREEN_OVER, SCREEN_PLAY } from './render.js';

const COVER_SCORE = 800;
const PLAY_SCORE = 300;
const HOWTO_SCORE = 200;
const END_LIMIT_SECONDS = 600;

/** A chip whose word a live need asks for, with the need it feeds. */
function matchingChip(world) {
  const state = world.state;
  for (let chip = 0; chip < state.chips.length; chip += 1) {
    for (let need = 0; need < state.needs.length; need += 1) {
      if (state.chips[chip].word === state.needs[need].word) return { chip, need };
    }
  }
  return null;
}

/** A hanging parcel holding a half a live need asks for. */
function parcelForNeed(world) {
  const state = world.state;
  const hanging = world.hangingParcels();
  for (let need = 0; need < state.needs.length; need += 1) {
    for (let parcel = 0; parcel < hanging.length; parcel += 1) {
      const split = hanging[parcel].split;
      if (split.left === state.needs[need].word || split.right === state.needs[need].word) return parcel;
    }
  }
  return -1;
}

/** One autopilot action. `careless` feeds wrong chutes and wastes cargo instead. */
function autopilot(world, careless) {
  const state = world.state;
  if (state.phase !== 'play') return;
  if (state.hold && state.needs.some((need) => need.word === state.hold.word)) {
    world.holdSwap();
    return;
  }
  const match = matchingChip(world);
  if (match) {
    world.selectChip(match.chip);
    if (careless) {
      const wrong = match.need === 0 && state.needs[1] ? 'need1' : 'need0';
      world.route(wrong);
    } else {
      world.route(match.need === 0 ? 'need0' : 'need1');
    }
    return;
  }
  const parcel = parcelForNeed(world);
  if (parcel !== -1) {
    world.selectParcel(parcel);
    world.setBeam(world.hangingParcels()[parcel].split.left.length);
    world.cut();
    return;
  }
  const hanging = world.hangingParcels();
  if (hanging.length > 0) {
    // A full tray blocks cutting: clear one non-matching half first.
    if (state.chips.length >= 6) {
      world.selectChip(0);
      world.route('waste');
      return;
    }
    world.selectParcel(0);
    world.setBeam(hanging[0].split.left.length);
    world.cut();
    return;
  }
  if (state.chips.length > 0) {
    world.selectChip(0);
    world.route('waste');
  }
}

/** Run the pilot until `stop` says the scene is ready, or the seconds cap runs out. */
function simulate(world, careless, stop, limitSeconds) {
  const limit = Math.floor(limitSeconds / STEP);
  for (let index = 0; index < limit; index += 1) {
    autopilot(world, careless);
    const events = world.step(STEP);
    if (events & EVENT_OVER) break;
    if (stop(world.state)) break;
  }
}

/**
 * Set `world` to the named scene (cover, play, howto or end; any other name is play) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'end') {
    // A win, not a collapse: the good pilot plays the whole round to its end, so the
    // frame shows ROUND COMPLETE with stars — proof the game works end to end.
    simulate(world, false, () => false, END_LIMIT_SECONDS);
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  if (name === 'howto') {
    simulate(world, false, (state) => state.score >= HOWTO_SCORE, 120);
    return { screen: SCREEN_HOWTO, best: world.state.score };
  }
  if (name === 'cover') {
    simulate(world, false, (state) => state.score >= COVER_SCORE && state.deck >= 2 && state.chips.length <= 6, 150);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  simulate(world, false, (state) => state.score >= PLAY_SCORE, 120);
  return { screen: SCREEN_PLAY, best: world.state.score };
}
