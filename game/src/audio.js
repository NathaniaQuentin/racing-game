// Synthesised sound only: an engine hum that follows the car's speed, a
// skid hiss, countdown beeps and a checkpoint chime, all made with the Web
// Audio API. No audio files, no network, and nothing plays until the player
// first interacts (browsers demand a gesture before sound).

/** Make the sound engine. All methods are safe to call before it is unlocked. */
export function makeSound() {
  const sound = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    skidGain: null,
    muted: false,
    unlocked: false,
  };

  /** Create the audio graph on the player's first gesture. */
  sound.unlock = () => {
    if (sound.unlocked) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      sound.ctx = new Ctx();
      sound.master = sound.ctx.createGain();
      sound.master.gain.value = 0.35;
      sound.master.connect(sound.ctx.destination);
      // Engine: two detuned sawtooths through a low-pass filter.
      sound.engineOsc = sound.ctx.createOscillator();
      sound.engineOsc.type = 'sawtooth';
      sound.engineOsc.frequency.value = 60;
      const engineOsc2 = sound.ctx.createOscillator();
      engineOsc2.type = 'sawtooth';
      engineOsc2.frequency.value = 91;
      sound.engineGain = sound.ctx.createGain();
      sound.engineGain.gain.value = 0;
      const filter = sound.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      sound.engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(sound.engineGain);
      sound.engineGain.connect(sound.master);
      sound.engineOsc.start();
      engineOsc2.start();
      sound.engineOsc2 = engineOsc2;
      // Skid: looped white noise, silent until the car slides.
      const noise = sound.ctx.createBuffer(1, sound.ctx.sampleRate, sound.ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const src = sound.ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const band = sound.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1100;
      sound.skidGain = sound.ctx.createGain();
      sound.skidGain.gain.value = 0;
      src.connect(band);
      band.connect(sound.skidGain);
      sound.skidGain.connect(sound.master);
      src.start();
      sound.unlocked = true;
    } catch {
      // No audio in this browser: the game still plays, silently.
      sound.ctx = null;
    }
  };

  /** Follow the car: engine pitch rises with speed, skid hiss with sliding. */
  sound.engine = (speedRatio, sliding, racing) => {
    if (!sound.ctx || sound.muted) return;
    const freq = 55 + speedRatio * 165;
    sound.engineOsc.frequency.setTargetAtTime(freq, sound.ctx.currentTime, 0.06);
    sound.engineOsc2.frequency.setTargetAtTime(freq * 1.494, sound.ctx.currentTime, 0.06);
    sound.engineGain.gain.setTargetAtTime(racing ? 0.05 + speedRatio * 0.09 : 0.015, sound.ctx.currentTime, 0.1);
    sound.skidGain.gain.setTargetAtTime(sliding ? 0.12 : 0, sound.ctx.currentTime, 0.05);
  };

  /** A short beep at `freq` Hz for `seconds`. */
  sound.beep = (freq, seconds, when) => {
    if (!sound.ctx || sound.muted) return;
    const t0 = sound.ctx.currentTime + (when || 0);
    const osc = sound.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.value = freq;
    const gain = sound.ctx.createGain();
    gain.gain.setValueAtTime(0.14, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain);
    gain.connect(sound.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  };

  /** Countdown: three low beeps and a high GO beep. */
  sound.countdown = () => {
    sound.beep(440, 0.16, 0);
    sound.beep(440, 0.16, 0.7);
    sound.beep(440, 0.16, 1.4);
    sound.beep(880, 0.5, 2.1);
  };

  /** Two-note chime for a completed lap. */
  sound.lapChime = () => {
    sound.beep(660, 0.14, 0);
    sound.beep(990, 0.22, 0.12);
  };

  /** A little rising arpeggio for the finish. */
  sound.fanfare = () => {
    sound.beep(523, 0.14, 0);
    sound.beep(659, 0.14, 0.14);
    sound.beep(784, 0.14, 0.28);
    sound.beep(1047, 0.4, 0.42);
  };

  /** A dull thud for scraping the grass edge or a wall. */
  sound.thud = () => {
    if (!sound.ctx || sound.muted) return;
    const t0 = sound.ctx.currentTime;
    const osc = sound.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t0);
    osc.frequency.exponentialRampToValueAtTime(45, t0 + 0.12);
    const gain = sound.ctx.createGain();
    gain.gain.setValueAtTime(0.25, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.14);
    osc.connect(gain);
    gain.connect(sound.master);
    osc.start(t0);
    osc.stop(t0 + 0.16);
  };

  sound.toggleMute = () => {
    sound.muted = !sound.muted;
    if (sound.master) sound.master.gain.value = sound.muted ? 0 : 0.35;
    return sound.muted;
  };

  return sound;
}
