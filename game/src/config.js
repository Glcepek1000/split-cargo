// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One round: 12 parcels in 3 decks of 4. */
export const DECK = { parcels: 4, count: 3, total: 12 };

export const SCORE = {
  need: 100,
  cleanSplit: 60,
  comboStep: 3,
  comboBonus: 50,
  /** Cutting a parcel at its alternate real split instead of the familiar one. */
  wildSplit: 40,
};

export const ROUND = {
  timeSeconds: 180,
  spillsMax: 3,
  needSeconds: 25,
  jamSeconds: 5,
  needsActive: 2,
  needsPreview: 2,
  holdSlots: 1,
  /** Cargo halves the tray holds; a full tray blocks cutting until cargo is routed. */
  trayMax: 6,
  starTwo: 1800,
  starThree: 2600,
};

export const PALETTE = {
  backdrop: '#101623',
  sky: '#182234',
  panel: '#232f45',
  panelEdge: '#3a4a68',
  parcel: '#2c3d5e',
  parcelEdge: '#5b7bb0',
  beam: '#ffd166',
  chip: '#f2c94c',
  chipEdge: '#8a6d1f',
  need: '#4fc3f7',
  needDone: '#58d68d',
  waste: '#e5534b',
  hold: '#b388ff',
  text: '#eef1f5',
  muted: '#9aa7bd',
  good: '#58d68d',
  bad: '#ff6b61',
  gold: '#ffd166',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'split-cargo.best';
