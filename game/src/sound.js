// Synthesised WebAudio: engine hum, skid noise, countdown beeps and a
// finish fanfare. No audio files, no network. The context is created on the
// first user gesture; M toggles mute.
export function createSound() {
  const sound = {
    ctx: null,
    muted: false,
    engine: null,
    engineGain: null,
    skid: null,
    skidGain: null,
    started: false,
  };
  sound.ensure = () => {
    if (sound.ctx || typeof window === 'undefined' || !window.AudioContext) return;
    const ctx = new window.AudioContext();
    sound.ctx = ctx;
    // Engine: sawtooth through a lowpass, pitch follows speed.
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 620;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    sound.engine = osc;
    sound.engineGain = gain;
    // Skid: looped noise through a bandpass.
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    const sg = ctx.createGain();
    sg.gain.value = 0;
    noise.connect(bp);
    bp.connect(sg);
    sg.connect(ctx.destination);
    noise.start();
    sound.skidGain = sg;
    sound.started = true;
  };
  sound.setEngine = (ratio, drifting) => {
    if (!sound.ctx || sound.muted) {
      if (sound.engineGain) sound.engineGain.gain.value = 0;
      if (sound.skidGain) sound.skidGain.gain.value = 0;
      return;
    }
    sound.engine.frequency.value = 52 + ratio * 165;
    sound.engineGain.gain.value = 0.045 + ratio * 0.05;
    sound.skidGain.gain.value = drifting ? 0.06 : 0;
  };
  sound.tone = (freq, dur, type = 'sine', vol = 0.12, when = 0) => {
    if (!sound.ctx || sound.muted) return;
    const t0 = sound.ctx.currentTime + when;
    const o = sound.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = sound.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(sound.ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  };
  sound.beep = (high) => sound.tone(high ? 880 : 440, 0.18, 'sine', 0.14);
  sound.lap = () => {
    sound.tone(660, 0.12, 'sine', 0.12);
    sound.tone(990, 0.2, 'sine', 0.12, 0.12);
  };
  sound.wall = () => sound.tone(140, 0.15, 'sawtooth', 0.1);
  sound.boost = () => {
    sound.tone(520, 0.15, 'sine', 0.1);
    sound.tone(780, 0.2, 'sine', 0.1, 0.1);
  };
  sound.fanfare = () => {
    [523, 659, 784, 1047].forEach((f, i) => sound.tone(f, 0.28, 'triangle', 0.14, i * 0.14));
  };
  sound.toggleMute = () => {
    sound.muted = !sound.muted;
    if (sound.muted) sound.setEngine(0, false);
    return sound.muted;
  };
  return sound;
}
