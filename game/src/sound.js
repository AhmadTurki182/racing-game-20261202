// All sound is synthesized with WebAudio: an engine hum that follows the player's speed,
// a scrape when the car rubs the wall, beeps for the countdown and checkpoints, and a
// little fanfare at the finish. Nothing is loaded from a file. Audio starts only after
// the first user gesture, as browsers require.

export function createSound() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let noiseSource = null;
  let noiseGain = null;
  let muted = false;
  let started = false;

  function ensure() {
    if (started) return context;
    started = true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      // Looping white noise, kept silent until a skid or scrape needs it.
      const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      noiseSource = context.createBufferSource();
      noiseSource.buffer = buffer;
      noiseSource.loop = true;
      const noiseFilter = context.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 900;
      noiseGain = context.createGain();
      noiseGain.gain.value = 0;
      noiseSource.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(context.destination);
      noiseSource.start();
    } catch {
      context = null;
    }
    return context;
  }

  /** Call from any user gesture so the audio context is allowed to start. */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function beep(frequency, seconds, type, volume, when = 0) {
    if (muted || !context) return;
    try {
      const t = context.currentTime + when;
      const osc = context.createOscillator();
      osc.type = type;
      osc.frequency.value = frequency;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      osc.connect(gain);
      gain.connect(context.destination);
      osc.start(t);
      osc.stop(t + seconds + 0.05);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    unlock,
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (noiseGain) noiseGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** The engine follows speed 0..1 and whether the car is off the asphalt. */
    engine(speedRatio, offTrack, racing) {
      if (muted || !context || !engineOsc || !engineGain) return;
      const target = racing ? 0.045 + speedRatio * 0.075 : 0;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + speedRatio * 165 + (offTrack ? 14 : 0), context.currentTime, 0.08);
    },
    /** Continuous scrape while the car rubs a wall or slides sideways. */
    scrape(amount) {
      if (muted || !context || !noiseGain) return;
      noiseGain.gain.setTargetAtTime(Math.min(0.12, amount * 0.12), context.currentTime, 0.05);
    },
    countdown(final) {
      beep(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.16);
    },
    checkpoint() {
      beep(660, 0.12, 'sine', 0.14);
      beep(990, 0.16, 'sine', 0.12, 0.09);
    },
    lap() {
      beep(523, 0.14, 'triangle', 0.18);
      beep(784, 0.22, 'triangle', 0.18, 0.12);
    },
    finish() {
      [523, 659, 784, 1047].forEach((note, i) => beep(note, 0.34, 'triangle', 0.18, i * 0.13));
    },
    bump() {
      beep(140, 0.12, 'sawtooth', 0.12);
    },
  };
}
