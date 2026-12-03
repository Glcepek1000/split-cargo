// The game's rules and state, with no drawing and no browser in it: parcels, the cutting
// beam, the dictionary check, needs, routing, hold, combo, spills and the timer. step() and
// the action functions return what happened as bit flags, so the caller can react (sound,
// announcements) without the world knowing about screens. Nothing here allocates after
// createWorld returns, except the small arrays a cut or a delivery rebuilds.
import { DECK, ROUND, SCORE } from './config.js';
import { SPLITS, WORDS } from './words.js';

export const EVENT_CUT = 1;
export const EVENT_GOOD = 2;
export const EVENT_BAD = 4;
export const EVENT_SPILL = 8;
export const EVENT_OVER = 16;
export const EVENT_WIN = 32;
export const EVENT_JAM = 64;
export const EVENT_HOLD = 128;

/** Shuffle `list` in place with the seeded random. */
function shuffle(list, random) {
  for (let index = list.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    const held = list[index];
    list[index] = list[other];
    list[other] = held;
  }
  return list;
}

export function createWorld(random) {
  const state = {
    score: 0, combo: 0, bestCombo: 0, spills: 0, timeLeft: ROUND.timeSeconds,
    deck: 1, phase: 'play', won: false, stars: 0,
    parcels: [], needs: [], queue: [], chips: [], hold: null,
    selectedParcel: 0, beamPos: 0, selectedChip: 0,
    delivered: 0, wasted: 0, cuts: 0, jams: 0, cleanSplits: 0, wildSplits: 0,
    feedback: { text: 'Cut a parcel, feed the needs.', kind: 'info', until: 0 },
    elapsed: 0,
  };
  // Delivered halves per parcel id, for the clean-split bonus.
  const deliveredByParcel = new Map();

  function say(text, kind) {
    state.feedback = { text, kind, until: state.elapsed + 2.2 };
  }

  function hangingParcels() {
    const start = (state.deck - 1) * DECK.parcels;
    return state.parcels.slice(start, start + DECK.parcels).filter((p) => p.status === 'hanging');
  }

  /** Every half a parcel can produce: its familiar split, plus its alternate split. */
  function halvesOf(parcel) {
    const list = [
      { word: parcel.split.left, job: parcel.split.jobLeft, parcelId: parcel.id },
      { word: parcel.split.right, job: parcel.split.jobRight, parcelId: parcel.id },
    ];
    if (parcel.split.alt) {
      list.push({ word: parcel.split.alt.left, job: parcel.split.alt.jobLeft, parcelId: parcel.id });
      list.push({ word: parcel.split.alt.right, job: parcel.split.alt.jobRight, parcelId: parcel.id });
    }
    return list;
  }

  function drawNeed() {
    while (state.queue.length > 0 && state.needs.length < ROUND.needsActive) {
      const next = state.queue.shift();
      state.needs.push({ word: next.word, job: next.job, parcelId: next.parcelId, ttl: ROUND.needSeconds });
    }
  }

  function reset() {
    const picks = shuffle(SPLITS.slice(), random).slice(0, DECK.total);
    state.parcels = picks.map((split, index) => ({
      id: index, split, status: 'hanging',
      left: split.left, right: split.right,
    }));
    // The need pool: halves of the CURRENT deck's parcels only, shuffled. A need is
    // therefore always answerable from a parcel the player can cut right now (or from
    // cargo / the hold slot) — never from a later deck the player cannot reach yet.
    const firstDeck = state.parcels.slice(0, DECK.parcels);
    const pool = [];
    for (const parcel of firstDeck) pool.push(...halvesOf(parcel));
    state.queue = shuffle(pool, random);
    state.needs = [];
    state.chips = [];
    state.hold = null;
    state.score = 0;
    state.combo = 0;
    state.bestCombo = 0;
    state.spills = 0;
    state.timeLeft = ROUND.timeSeconds;
    state.deck = 1;
    state.phase = 'play';
    state.won = false;
    state.stars = 0;
    state.delivered = 0;
    state.wasted = 0;
    state.cuts = 0;
    state.jams = 0;
    state.cleanSplits = 0;
    state.wildSplits = 0;
    state.selectedParcel = 0;
    state.selectedChip = 0;
    state.elapsed = 0;
    deliveredByParcel.clear();
    drawNeed();
    const first = hangingParcels()[0];
    state.beamPos = first ? first.split.left.length : 1;
    say('Cut a parcel, feed the needs.', 'info');
  }

  function selectParcel(index) {
    const hanging = hangingParcels();
    if (hanging.length === 0) return;
    state.selectedParcel = Math.min(hanging.length - 1, Math.max(0, index));
    const parcel = hanging[state.selectedParcel];
    state.beamPos = parcel.split.left.length;
  }

  function cycleParcel(direction) {
    const hanging = hangingParcels();
    if (hanging.length === 0) return;
    state.selectedParcel = (state.selectedParcel + direction + hanging.length) % hanging.length;
    state.beamPos = hanging[state.selectedParcel].split.left.length;
  }

  function moveBeam(direction) {
    const hanging = hangingParcels();
    const parcel = hanging[state.selectedParcel];
    if (!parcel) return;
    const len = parcel.split.word.length;
    state.beamPos = Math.min(len - 1, Math.max(1, state.beamPos + direction));
  }

  function setBeam(position) {
    const hanging = hangingParcels();
    const parcel = hanging[state.selectedParcel];
    if (!parcel) return;
    const len = parcel.split.word.length;
    state.beamPos = Math.min(len - 1, Math.max(1, position));
  }

  /**
   * Retire exactly one outstanding demand for `word` when its last half is lost
   * (wasted, or sent down the wrong chute): if a live need asks for it, that need is
   * cancelled (no expiry spill later); otherwise one queued entry for it goes. One
   * lost half costs one demand — never a spill now AND a spill at expiry.
   */
  function retireObligation(word) {
    const active = state.needs.findIndex((need) => need.word === word);
    if (active !== -1) {
      state.needs.splice(active, 1);
      drawNeed();
      return 'cancelled';
    }
    const queued = state.queue.findIndex((need) => need.word === word);
    if (queued !== -1) state.queue.splice(queued, 1);
    return 'queued';
  }

  /** Cut the selected parcel at the beam. Both halves must be dictionary words. */
  function cut() {
    if (state.phase !== 'play') return 0;
    if (state.chips.length >= ROUND.trayMax) {
      say(`Tray full (${ROUND.trayMax}) — deliver or waste cargo first.`, 'bad');
      return 0;
    }
    const hanging = hangingParcels();
    const parcel = hanging[state.selectedParcel];
    if (!parcel) return 0;
    const word = parcel.split.word;
    const left = word.slice(0, state.beamPos);
    const right = word.slice(state.beamPos);
    if (!WORDS.has(left) || !WORDS.has(right)) {
      state.jams += 1;
      state.combo = 0;
      state.timeLeft = Math.max(0, state.timeLeft - ROUND.jamSeconds);
      say(`${left} + ${right} are not words — jammed! −${ROUND.jamSeconds}s`, 'bad');
      return EVENT_JAM;
    }
    parcel.status = 'cut';
    state.cuts += 1;
    const split = parcel.split;
    const isAuthored = left === split.left && right === split.right;
    const isAlt = Boolean(split.alt) && left === split.alt.left && right === split.alt.right;
    // A cut at the alternate real split is a WILD SPLIT: worth a bonus, because
    // finding it means reading the letters, not the familiar compound.
    const wild = isAlt;
    if (wild) {
      state.score += SCORE.wildSplit;
      state.wildSplits += 1;
    }
    // The halves this cut did NOT produce can never exist now: retire one demand for
    // each, so no need is ever left asking for a word the cut gave away.
    const produced = new Set([left, right]);
    for (const half of halvesOf(parcel)) {
      if (!produced.has(half.word)) retireObligation(half.word);
    }
    // The halves stay in the need queue: a need for one may still be drawn, and the chip
    // (or the hold slot) can answer it. Only wasting a half removes it from the queue.
    const jobLeft = isAuthored ? split.jobLeft : isAlt ? split.alt.jobLeft : 'Loose cargo';
    const jobRight = isAuthored ? split.jobRight : isAlt ? split.alt.jobRight : 'Loose cargo';
    state.chips.push({ word: left, job: jobLeft, parcelId: parcel.id });
    state.chips.push({ word: right, job: jobRight, parcelId: parcel.id });
    state.selectedChip = state.chips.length - 2;
    say(wild ? `WILD SPLIT! ${word} → ${left} + ${right} +${SCORE.wildSplit}` : `${word} → ${left} + ${right}`, 'good');
    // Deck advances when its last parcel is cut: the next deck's halves join the queue.
    const start = (state.deck - 1) * DECK.parcels;
    const deckDone = state.parcels.slice(start, start + DECK.parcels).every((p) => p.status !== 'hanging');
    if (deckDone && state.deck < DECK.count) {
      state.deck += 1;
      const nextStart = (state.deck - 1) * DECK.parcels;
      const nextHalves = [];
      for (const parcel of state.parcels.slice(nextStart, nextStart + DECK.parcels)) nextHalves.push(...halvesOf(parcel));
      state.queue.push(...shuffle(nextHalves, random));
      state.selectedParcel = 0;
      const next = hangingParcels()[0];
      state.beamPos = next ? next.split.left.length : 1;
      say(`${word} → ${left} + ${right}${wild ? ` WILD SPLIT +${SCORE.wildSplit}` : ''} — deck ${state.deck}!`, 'good');
    } else {
      selectParcel(Math.min(state.selectedParcel, hangingParcels().length - 1));
    }
    return EVENT_CUT;
  }

  function selectChip(index) {
    if (state.chips.length === 0) return;
    state.selectedChip = Math.min(state.chips.length - 1, Math.max(0, index));
  }

  function selectedChip() {
    return state.chips[state.selectedChip] ?? null;
  }

  function cycleChip(direction) {
    if (state.chips.length === 0) return;
    state.selectedChip = (state.selectedChip + direction + state.chips.length) % state.chips.length;
  }

  function spill(reason) {
    state.spills += 1;
    state.combo = 0;
    say(reason, 'bad');
    if (state.spills >= ROUND.spillsMax) {
      state.phase = 'over';
      state.won = false;
      return EVENT_SPILL | EVENT_OVER;
    }
    return EVENT_SPILL;
  }

  /** Route the selected chip: 'need0' | 'need1' | 'waste'. */
  function route(target) {
    if (state.phase !== 'play') return 0;
    const chip = selectedChip();
    if (!chip) return 0;
    if (target === 'waste') {
      state.chips.splice(state.selectedChip, 1);
      state.selectedChip = Math.max(0, Math.min(state.selectedChip, state.chips.length - 1));
      state.wasted += 1;
      // A wasted half can never feed a future need: retire one demand for its word —
      // a live need for it is cancelled instead of left to expire into a spill.
      const retired = retireObligation(chip.word);
      say(retired === 'cancelled' ? `Wasted ${chip.word} — its need is cancelled.` : `${chip.word} to waste.`, retired === 'cancelled' ? 'bad' : 'info');
      return EVENT_BAD | checkRoundEnd();
    }
    const needIndex = target === 'need0' ? 0 : 1;
    const need = state.needs[needIndex];
    if (!need) return 0;
    if (chip.word !== need.word) {
      state.chips.splice(state.selectedChip, 1);
      state.selectedChip = Math.max(0, Math.min(state.selectedChip, state.chips.length - 1));
      state.wasted += 1;
      // The consumed half may have been the other need's answer: retire its demand
      // so the mistake costs one spill, never a spill now plus one at expiry.
      retireObligation(chip.word);
      return spill(`SPILL! ${chip.word} is not ${need.word}.`);
    }
    state.chips.splice(state.selectedChip, 1);
    state.selectedChip = Math.max(0, Math.min(state.selectedChip, state.chips.length - 1));
    state.needs.splice(needIndex, 1);
    state.delivered += 1;
    state.combo += 1;
    state.bestCombo = Math.max(state.bestCombo, state.combo);
    let gained = SCORE.need;
    let extra = '';
    if (state.combo > 0 && state.combo % SCORE.comboStep === 0) {
      gained += SCORE.comboBonus;
      extra = ` COMBO x${state.combo} +${SCORE.comboBonus}`;
    }
    const done = (deliveredByParcel.get(chip.parcelId) ?? 0) + 1;
    deliveredByParcel.set(chip.parcelId, done);
    if (done === 2) {
      gained += SCORE.cleanSplit;
      state.cleanSplits += 1;
      extra += ` CLEAN SPLIT +${SCORE.cleanSplit}`;
    }
    state.score += gained;
    say(`${chip.word} → ${need.job} +${gained}${extra}`, 'good');
    drawNeed();
    return EVENT_GOOD | checkRoundEnd();
  }

  /** Hold one chip for later (one slot; swaps when full). */
  function holdSwap() {
    if (state.phase !== 'play') return 0;
    const chip = selectedChip();
    if (!chip && !state.hold) return 0;
    if (!chip) {
      state.chips.push(state.hold);
      state.hold = null;
      state.selectedChip = state.chips.length - 1;
      return EVENT_HOLD;
    }
    state.chips.splice(state.selectedChip, 1);
    const held = state.hold;
    state.hold = chip;
    if (held) {
      state.chips.splice(state.selectedChip, 0, held);
    } else {
      state.selectedChip = Math.max(0, Math.min(state.selectedChip, state.chips.length - 1));
    }
    say(held ? `Held ${chip.word}, took back ${held.word}.` : `${chip.word} held for later.`, 'info');
    return EVENT_HOLD;
  }

  function checkRoundEnd() {
    const allCut = state.parcels.every((p) => p.status !== 'hanging');
    if (allCut && state.needs.length === 0 && state.chips.length === 0 && !state.hold) {
      state.phase = 'over';
      state.won = true;
      state.stars = state.score >= ROUND.starThree ? 3 : state.score >= ROUND.starTwo ? 2 : 1;
      say(`Round complete! ${state.score} points.`, 'good');
      return EVENT_WIN | EVENT_OVER;
    }
    return 0;
  }

  /** One fixed step: timer and need countdowns. */
  function step(dt) {
    if (state.phase !== 'play') return 0;
    let events = 0;
    state.elapsed += dt;
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      state.phase = 'over';
      state.won = false;
      say("Time! The round is over.", 'bad');
      return EVENT_OVER;
    }
    for (let index = state.needs.length - 1; index >= 0; index -= 1) {
      const need = state.needs[index];
      need.ttl -= dt;
      if (need.ttl <= 0) {
        state.needs.splice(index, 1);
        events |= spill(`Need expired: ${need.word} (${need.job}).`);
        drawNeed();
        if (state.phase !== 'play') break;
      }
    }
    if (state.phase === 'play') events |= checkRoundEnd();
    return events;
  }

  reset();
  return {
    state, reset, selectParcel, cycleParcel, moveBeam, setBeam, cut,
    selectChip, selectedChip, cycleChip, route, holdSwap, step, hangingParcels, drawNeed,
  };
}
