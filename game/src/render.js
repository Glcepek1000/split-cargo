// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. Flat shapes and canvas text: HUD,
// hanging parcels with the cutting beam, the dictionary preview, chips, needs, chutes,
// hold slot, feedback banner, and the how-to / paused / over panels.
import { FIELD, FONT, PALETTE, ROUND } from './config.js';

export const SCREEN_ATTRACT = 'attract';
export const SCREEN_PLAY = 'play';
export const SCREEN_HOWTO = 'howto';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Geometry the renderer and the click hit-test share. */
export const LAYOUT = {
  parcels: { x: 24, y: 84, w: 222, h: 116, gap: 12 },
  beamLine: { x: 24, y: 208, w: 700, h: 30 },
  cutButton: { x: 748, y: 204, w: 200, h: 38 },
  chips: { x: 24, y: 252, w: 150, h: 62, gap: 10, perRow: 6 },
  feedback: { x: 24, y: 652, w: 1232, h: 44 },
  chutes: { x: 24, y: 392, w: 222, h: 128, gap: 12 },
  needs: { x: 964, y: 84, w: 292, h: 436 },
  hints: { x: 24, y: 560, w: 1232, h: 84 },
  howtoButton: { x: 1120, y: 10, w: 136, h: 44 },
};

const HOWTO_LINES = [
  'THE TWIST: cut one compound word into TWO real words.',
  'Both halves must be real — then feed each half to the need it matches.',
  '',
  'HOW TO PLAY',
  '1. Pick a parcel (click or Up / Down). Move the gold beam with Left / Right.',
  '2. Press Enter to cut. A wrong cut jams: the halves are not words, -5s.',
  '   Some parcels hide a second real split — a WILD SPLIT pays +40.',
  '3. Route each half: click a chip, then 1 = Need 1, 2 = Need 2, 3 = Waste.',
  '   The tray holds 6 halves — a full tray blocks cutting, so route or waste.',
  '4. H holds one half for later. A wrong chute is a SPILL. 3 spills end the round.',
  '5. Needs expire! A need that runs out is a SPILL. Both halves fed = CLEAN SPLIT +60.',
  '',
  'SCORE: need +100, every 3rd delivery in a row +50, clean split +60, wild split +40.',
  'Round: 12 parcels, 3 decks, 180 seconds. Stars at 1800 / 2600 points.',
];

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function plain(value, x, y, size, color, align) {
    if (!fonts.has(-size)) fonts.set(-size, `${size}px ${FONT}`);
    context.font = fonts.get(-size);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function box(x, y, w, h, fill, edge) {
    context.fillStyle = fill;
    context.fillRect(x, y, w, h);
    if (edge) {
      context.strokeStyle = edge;
      context.lineWidth = 2;
      context.strokeRect(x + 1, y + 1, w - 2, h - 2);
    }
  }

  function parcelRect(index) {
    const p = LAYOUT.parcels;
    return { x: p.x + index * (p.w + p.gap), y: p.y, w: p.w, h: p.h };
  }

  function chipRect(index) {
    const c = LAYOUT.chips;
    const row = Math.floor(index / c.perRow);
    const col = index % c.perRow;
    return { x: c.x + col * (c.w + c.gap), y: c.y + row * (c.h + c.gap), w: c.w, h: c.h };
  }

  function chuteRect(index) {
    const c = LAYOUT.chutes;
    return { x: c.x + index * (c.w + c.gap), y: c.y, w: c.w, h: c.h };
  }

  function drawHud(state, best) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(0, 0, FIELD.width, 64);
    text('SPLIT CARGO', 24, 42, 30, PALETTE.gold, 'left');
    text(`SCORE ${state.score}`, 300, 42, 26, PALETTE.text, 'left');
    text(state.combo >= 2 ? `COMBO x${state.combo}` : 'COMBO —', 500, 42, 26, state.combo >= 2 ? PALETTE.gold : PALETTE.muted, 'left');
    text(`DECK ${state.deck}/3`, 660, 42, 26, PALETTE.text, 'left');
    const time = Math.max(0, Math.ceil(state.timeLeft));
    const mm = Math.floor(time / 60);
    const ss = String(time % 60).padStart(2, '0');
    text(`${mm}:${ss}`, 780, 42, 26, time <= 30 ? PALETTE.bad : PALETTE.text, 'left');
    // Spills: three drops, filled while still safe.
    for (let index = 0; index < ROUND.spillsMax; index += 1) {
      const x = 900 + index * 34;
      context.fillStyle = index < ROUND.spillsMax - state.spills ? PALETTE.need : PALETTE.waste;
      context.beginPath();
      context.arc(x + 12, 34, 11, 0, Math.PI * 2);
      context.fill();
      context.fillRect(x + 4, 34, 16, 10);
    }
    plain(`BEST ${best}`, 1010, 42, 20, PALETTE.muted, 'left');
    const b = LAYOUT.howtoButton;
    box(b.x, b.y, b.w, b.h, PALETTE.panelEdge, PALETTE.gold);
    text('HOW TO ?', b.x + b.w / 2, b.y + 30, 22, PALETTE.text, 'center');
  }

  function drawParcels(state) {
    const deckStart = (state.deck - 1) * 4;
    const deckParcels = state.parcels.slice(deckStart, deckStart + 4).filter((p) => p.status === 'hanging');
    for (let index = 0; index < deckParcels.length; index += 1) {
      const parcel = deckParcels[index];
      const r = parcelRect(index);
      const selected = index === state.selectedParcel;
      box(r.x, r.y, r.w, r.h, PALETTE.parcel, selected ? PALETTE.gold : PALETTE.parcelEdge);
      plain(`PARCEL ${index + 1}`, r.x + 12, r.y + 24, 15, PALETTE.muted, 'left');
      const word = parcel.split.word;
      const size = Math.min(34, Math.floor(196 / (word.length * 0.62)));
      text(word, r.x + r.w / 2, r.y + 74, size, PALETTE.text, 'center');
      if (selected) {
        // Letter cells + the gold beam at the cut position.
        const cellW = (r.w - 24) / word.length;
        const top = r.y + r.h - 26;
        context.strokeStyle = PALETTE.beam;
        context.lineWidth = 3;
        const beamX = r.x + 12 + state.beamPos * cellW;
        context.beginPath();
        context.moveTo(beamX, r.y + 88);
        context.lineTo(beamX, top + 14);
        context.stroke();
        context.fillStyle = PALETTE.beam;
        context.beginPath();
        context.moveTo(beamX - 7, r.y + 88);
        context.lineTo(beamX + 7, r.y + 88);
        context.lineTo(beamX, r.y + 98);
        context.closePath();
        context.fill();
        for (let letter = 0; letter < word.length; letter += 1) {
          context.strokeStyle = PALETTE.panelEdge;
          context.lineWidth = 1;
          context.strokeRect(r.x + 12 + letter * cellW, r.y + 88, cellW, 16);
        }
      } else {
        plain('click to pick', r.x + r.w / 2, r.y + 104, 14, PALETTE.muted, 'center');
      }
    }
    // Dictionary preview of the cut at the beam.
    const selected = deckParcels[state.selectedParcel];
    if (selected) {
      const word = selected.split.word;
      const left = word.slice(0, state.beamPos);
      const right = word.slice(state.beamPos);
      plain(`CUT PREVIEW:  ${left}  +  ${right}   (Enter to cut)`, LAYOUT.beamLine.x, LAYOUT.beamLine.y + 21, 18, PALETTE.text, 'left');
      const b = LAYOUT.cutButton;
      box(b.x, b.y, b.w, b.h, PALETTE.gold, PALETTE.chipEdge);
      text('✂  CUT', b.x + b.w / 2, b.y + 27, 22, '#101623', 'center');
    }
  }

  function drawChips(state) {
    plain(`CARGO ${state.chips.length}/6 — click a half, then a chute below`, LAYOUT.chips.x, LAYOUT.chips.y - 6, 15, PALETTE.muted, 'left');
    for (let index = 0; index < state.chips.length; index += 1) {
      const chip = state.chips[index];
      const r = chipRect(index);
      const selected = index === state.selectedChip;
      const wanted = state.needs.some((need) => need.word === chip.word);
      box(r.x, r.y, r.w, r.h, wanted ? '#3d5a2e' : PALETTE.chip, selected ? PALETTE.gold : PALETTE.chipEdge);
      const size = Math.min(26, Math.floor(140 / (chip.word.length * 0.62)));
      text(chip.word, r.x + r.w / 2, r.y + 34, size, '#101623', 'center');
      plain(wanted ? '★ wanted' : chip.job, r.x + r.w / 2, r.y + 54, 13, '#101623', 'center');
    }
    if (state.chips.length === 0) {
      plain('No cargo yet — cut a parcel above.', LAYOUT.chips.x, LAYOUT.chips.y + 34, 18, PALETTE.muted, 'left');
    }
  }

  function drawChutes(state) {
    const labels = [
      { title: 'NEED 1  [1]', color: PALETTE.need, target: 'need0' },
      { title: 'NEED 2  [2]', color: PALETTE.need, target: 'need1' },
      { title: 'WASTE  [3]', color: PALETTE.waste, target: 'waste' },
      { title: 'HOLD  [H]', color: PALETTE.hold, target: 'hold' },
    ];
    for (let index = 0; index < 4; index += 1) {
      const r = chuteRect(index);
      const label = labels[index];
      box(r.x, r.y, r.w, r.h, PALETTE.panel, label.color);
      text(label.title, r.x + r.w / 2, r.y + 30, 20, label.color, 'center');
      if (index < 2) {
        const need = state.needs[index];
        if (need) {
          text(need.word, r.x + r.w / 2, r.y + 70, 30, PALETTE.text, 'center');
          plain(need.job, r.x + r.w / 2, r.y + 96, 15, PALETTE.muted, 'center');
          const ttlW = (r.w - 24) * Math.max(0, need.ttl / ROUND.needSeconds);
          context.fillStyle = PALETTE.panelEdge;
          context.fillRect(r.x + 12, r.y + r.h - 16, r.w - 24, 8);
          context.fillStyle = need.ttl < 8 ? PALETTE.bad : PALETTE.needDone;
          context.fillRect(r.x + 12, r.y + r.h - 16, ttlW, 8);
        } else {
          plain('— filled —', r.x + r.w / 2, r.y + 70, 18, PALETTE.muted, 'center');
        }
      } else if (index === 2) {
        plain('Safe. No points,', r.x + r.w / 2, r.y + 66, 15, PALETTE.muted, 'center');
        plain('no spill.', r.x + r.w / 2, r.y + 88, 15, PALETTE.muted, 'center');
      } else {
        if (state.hold) {
          text(state.hold.word, r.x + r.w / 2, r.y + 70, 30, PALETTE.text, 'center');
          plain(state.hold.job, r.x + r.w / 2, r.y + 96, 15, PALETTE.muted, 'center');
        } else {
          plain('Empty slot.', r.x + r.w / 2, r.y + 70, 18, PALETTE.muted, 'center');
        }
      }
    }
  }

  function drawNeeds(state) {
    const p = LAYOUT.needs;
    box(p.x, p.y, p.w, p.h, PALETTE.panel, PALETTE.panelEdge);
    text('NEEDS', p.x + 16, p.y + 34, 24, PALETTE.need, 'left');
    let y = p.y + 52;
    for (let index = 0; index < ROUND.needsActive; index += 1) {
      const need = state.needs[index];
      box(p.x + 12, y, p.w - 24, 96, '#1b2740', need ? PALETTE.need : PALETTE.panelEdge);
      if (need) {
        text(need.word, p.x + 24, y + 38, 30, PALETTE.text, 'left');
        plain(need.job, p.x + 24, y + 66, 16, PALETTE.muted, 'left');
        plain(`${Math.ceil(need.ttl)}s`, p.x + p.w - 24, y + 38, 20, need.ttl < 8 ? PALETTE.bad : PALETTE.text, 'right');
        const ttlW = (p.w - 48) * Math.max(0, need.ttl / ROUND.needSeconds);
        context.fillStyle = PALETTE.panelEdge;
        context.fillRect(p.x + 24, y + 82, p.w - 48, 8);
        context.fillStyle = need.ttl < 8 ? PALETTE.bad : PALETTE.needDone;
        context.fillRect(p.x + 24, y + 82, ttlW, 8);
      } else {
        plain('— done —', p.x + 24, y + 44, 18, PALETTE.muted, 'left');
      }
      y += 108;
    }
    text('NEXT UP', p.x + 16, y + 28, 20, PALETTE.muted, 'left');
    for (let index = 0; index < ROUND.needsPreview; index += 1) {
      const next = state.queue[index];
      plain(next ? `${next.word} — ${next.job}` : '—', p.x + 16, y + 56 + index * 26, 16, PALETTE.text, 'left');
    }
    const cut = state.parcels.filter((parcel) => parcel.status !== 'hanging').length;
    y = p.y + p.h - 56;
    plain(`Parcels cut ${cut}/12 · Delivered ${state.delivered}`, p.x + 16, y, 14, PALETTE.muted, 'left');
    plain(`Wasted ${state.wasted} · Jams ${state.jams} · Best combo x${state.bestCombo}`, p.x + 16, y + 22, 14, PALETTE.muted, 'left');
  }

  function drawFeedback(state) {
    if (state.elapsed > state.feedback.until) return;
    const f = LAYOUT.feedback;
    const color = state.feedback.kind === 'good' ? PALETTE.good : state.feedback.kind === 'bad' ? PALETTE.bad : PALETTE.text;
    context.fillStyle = 'rgba(16, 22, 35, 0.92)';
    context.fillRect(f.x, f.y, f.w, f.h);
    context.strokeStyle = color;
    context.lineWidth = 2;
    context.strokeRect(f.x + 1, f.y + 1, f.w - 2, f.h - 2);
    text(state.feedback.text, f.x + f.w / 2, f.y + 30, 22, color, 'center');
  }

  function drawHints() {
    const h = LAYOUT.hints;
    box(h.x, h.y, h.w, h.h, PALETTE.panel, PALETTE.panelEdge);
    plain('THE TWIST: cut one word into TWO real words — both halves must feed a need. A half in the wrong chute is a SPILL.', h.x + 16, h.y + 28, 18, PALETTE.gold, 'left');
    plain('Arrows move the beam  ·  Enter cuts  ·  Tab picks cargo  ·  1 / 2 feed a need  ·  3 wastes  ·  H holds  ·  P pauses  ·  M mutes', h.x + 16, h.y + 58, 17, PALETTE.muted, 'left');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 760;
    const height = 120 + lines.length * 30 + 70;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    box(x, y, width, height, PALETTE.panel, accent ?? PALETTE.panelEdge);
    text(title, FIELD.width / 2, y + 62, 40, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      plain(lines[index], FIELD.width / 2, y + 108 + index * 30, 19, index === 0 ? PALETTE.gold : PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 22, PALETTE.gold, 'center');
  }

  /** Paint one frame: the field, the HUD, the game, then a panel for the screen. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.sky;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawHud(state, best);
    drawParcels(state);
    drawChips(state);
    drawChutes(state);
    drawNeeds(state);
    drawFeedback(state);
    drawHints();
    if (screen === SCREEN_ATTRACT) {
      context.fillStyle = 'rgba(16, 22, 35, 0.9)';
      context.fillRect(0, 64, FIELD.width, 20);
      text('✦ AUTOPILOT DEMO — press SPACE or click to take over ✦', FIELD.width / 2, 79, 17, PALETTE.gold, 'center');
    } else if (screen === SCREEN_HOWTO) {
      context.fillStyle = 'rgba(16, 22, 35, 0.72)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawPanel('HOW TO PLAY — SPLIT CARGO', HOWTO_LINES, 'Press ? or click HOW TO ? to close', PALETTE.gold);
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The parcels will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const stars = '★'.repeat(state.stars) + '☆'.repeat(3 - state.stars);
      const lines = [
        state.won ? 'Round complete — every parcel cut!' : state.spills >= ROUND.spillsMax ? 'Three spills — the round is over.' : "Time's up!",
        `${stars}`,
        `Score ${state.score}   Best ${best}   Delivered ${state.delivered}   Clean splits ${state.cleanSplits}`,
        `Wasted ${state.wasted}   Jams ${state.jams}   Wild splits ${state.wildSplits}   Best combo x${state.bestCombo}`,
      ];
      drawPanel(state.won ? 'ROUND COMPLETE!' : 'ROUND OVER', lines, 'Press Space or click to play again', state.won ? PALETTE.good : PALETTE.bad);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, view };
}

/** Map a logical point (in 1280x720 field space) to what was clicked. */
export function hitAt(x, y, state) {
  const inside = (r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  const b = LAYOUT.howtoButton;
  if (inside(b)) return { kind: 'howto' };
  const deckStart = (state.deck - 1) * 4;
  const deckParcels = state.parcels.slice(deckStart, deckStart + 4).filter((p) => p.status === 'hanging');
  for (let index = 0; index < deckParcels.length; index += 1) {
    const p = LAYOUT.parcels;
    const r = { x: p.x + index * (p.w + p.gap), y: p.y, w: p.w, h: p.h };
    if (inside(r)) {
      const parcel = deckParcels[index];
      const cellW = (r.w - 24) / parcel.split.word.length;
      const position = Math.min(parcel.split.word.length - 1, Math.max(1, Math.floor((x - (r.x + 12)) / cellW) + 1));
      return { kind: 'parcel', index, position };
    }
  }
  const cb = LAYOUT.cutButton;
  if (inside(cb)) return { kind: 'cut' };
  for (let index = 0; index < state.chips.length; index += 1) {
    const c = LAYOUT.chips;
    const row = Math.floor(index / c.perRow);
    const col = index % c.perRow;
    const r = { x: c.x + col * (c.w + c.gap), y: c.y + row * (c.h + c.gap), w: c.w, h: c.h };
    if (inside(r)) return { kind: 'chip', index };
  }
  for (let index = 0; index < 4; index += 1) {
    const c = LAYOUT.chutes;
    const r = { x: c.x + index * (c.w + c.gap), y: c.y, w: c.w, h: c.h };
    if (inside(r)) return { kind: 'chute', index };
  }
  return { kind: 'none' };
}
