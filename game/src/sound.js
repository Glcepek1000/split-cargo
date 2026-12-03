// WebAudio synth sounds only: no audio files, no network. Each effect is a short
// oscillator envelope; the context is created on the first user gesture (browsers block
// audio before that) and stays muted until then.
export function createSound() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(frequency, duration, type, volume, when = 0, slideTo = 0) {
    const audio = ensure();
    if (!audio || muted) return;
    if (audio.state === 'suspended') void audio.resume();
    const start = audio.currentTime + when;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo > 0) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  return {
    /** Unlock audio from a user gesture; safe to call any time. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    get muted() {
      return muted;
    },
    cut() {
      tone(1400, 0.09, 'triangle', 0.16, 0, 700);
      tone(900, 0.07, 'square', 0.06, 0.02, 500);
    },
    good() {
      tone(523, 0.12, 'sine', 0.18);
      tone(659, 0.12, 'sine', 0.18, 0.07);
      tone(784, 0.18, 'sine', 0.18, 0.14);
    },
    bad() {
      tone(220, 0.22, 'sawtooth', 0.1, 0, 110);
    },
    spill() {
      tone(330, 0.16, 'sawtooth', 0.12, 0, 90);
      tone(165, 0.3, 'sawtooth', 0.12, 0.14, 60);
    },
    jam() {
      tone(140, 0.14, 'square', 0.1, 0, 90);
      tone(140, 0.14, 'square', 0.08, 0.16, 90);
    },
    hold() {
      tone(440, 0.1, 'triangle', 0.12);
      tone(587, 0.12, 'triangle', 0.12, 0.08);
    },
    win() {
      tone(523, 0.14, 'sine', 0.18);
      tone(659, 0.14, 'sine', 0.18, 0.12);
      tone(784, 0.14, 'sine', 0.18, 0.24);
      tone(1047, 0.3, 'sine', 0.2, 0.36);
    },
  };
}
