// Tiny synthesised sound effects: a few oscillator blips through WebAudio, no
// audio files. The context is created lazily on the first user gesture (or the
// first sound), so the page stays silent until the player interacts.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context === null) {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        context = new AudioContext();
      } catch {
        context = null;
      }
    }
    if (context !== null && context.state === 'suspended') context.resume();
    return context;
  }

  function blip(frequency, duration, type, volume, slideTo) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    const now = ctx.currentTime;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (slideTo !== undefined) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  return {
    chop() { blip(190, 0.09, 'square', 0.08, 90); },
    pickup() { blip(660, 0.12, 'sine', 0.1, 990); },
    eat() { blip(420, 0.14, 'sine', 0.09, 300); },
    build() { blip(240, 0.16, 'triangle', 0.12, 480); },
    hurt() { blip(140, 0.25, 'sawtooth', 0.14, 60); },
    wolfDie() { blip(320, 0.3, 'sawtooth', 0.1, 70); },
    night() { blip(98, 0.6, 'sine', 0.1, 65); },
    win() {
      blip(523, 0.18, 'sine', 0.1);
      setTimeout(() => blip(659, 0.18, 'sine', 0.1), 160);
      setTimeout(() => blip(784, 0.3, 'sine', 0.1), 320);
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
  };
}
