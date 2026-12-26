// The sound of the train, made from noise and a few tones. It goes quiet whenever somebody talks.
import { download } from './again.js';
export function trainSound(ctx) {
  const out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < data.length; i++) { brown = (brown + (Math.random() * 2 - 1) * 0.05) / 1.02; data[i] = brown * 3; }

  const rumble = ctx.createBufferSource(); rumble.buffer = noise; rumble.loop = true;
  const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 260;
  const rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0;
  rumble.connect(low).connect(rumbleGain).connect(out); rumble.start();

  let pace = 0; let quiet = false; let muted = false; let next = 0;
  const level = () => out.gain.setTargetAtTime(muted ? 0 : quiet ? 0.05 : 0.3, ctx.currentTime, 0.25);
  function knock(at, strength) {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 150 + strength * 90; band.Q.value = 1.4;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(strength, at + 0.006); g.gain.exponentialRampToValueAtTime(0.001, at + 0.13);
    s.connect(band).connect(g).connect(out); s.start(at, Math.random()); s.stop(at + 0.2);
  }
  setInterval(() => {
    if (pace < 0.15 || muted || ctx.state !== 'running') { next = 0; return; }
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.4) {
      // Dhak-dhak ... dhak-dhak
      for (const [offset, strength] of [[0, 1], [0.13, 0.75], [0.36, 0.9], [0.49, 0.65]]) knock(next + offset / pace, strength * 1.5);
      next += 1.15 / pace;
    }
  }, 150);

  // The scream is loaded early, so that it is ready when the lights go out. `coach` is how a long metal coach echoes.
  let scream = null; download('/sounds/scream.mp3').then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((b) => { scream = b; }).catch((err) => console.warn('No scream', err));
  const coach = ctx.createBuffer(2, ctx.sampleRate * 1.3, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = coach.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2; }

  function tone(freqs, start, length, type, loud) {
    const g = ctx.createGain(); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500;
    g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(loud, start + 0.06); g.gain.setValueAtTime(loud, start + length * 0.7); g.gain.linearRampToValueAtTime(0, start + length);
    f.connect(g).connect(out);
    for (const freq of freqs) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.connect(f); o.start(start); o.stop(start + length + 0.05); }
  }
  // Filtered noise that swells and fades: thunder, or a blow in the dark.
  function rush(start, length, freq, loud, attack = 0.04) {
    const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(loud, start + attack); g.gain.exponentialRampToValueAtTime(0.001, start + length);
    s.connect(f).connect(g).connect(out); s.start(start, Math.random()); s.stop(start + length + 0.05);
  }
  return {
    thunder() { const t = ctx.currentTime + 0.35 + Math.random() * 0.8; rush(t, 2.6, 190, 2.6, 0.12); rush(t + 0.5, 2.2, 120, 2, 0.3); },
    // A struggle in the dark, then a recorded scream that echoes down the coach.
    scream() {
      const t = ctx.currentTime + 0.05; rush(t, 0.3, 340, 3.2, 0.01); rush(t + 0.42, 0.35, 240, 3.6, 0.01);
      if (!scream || muted) return;
      const s = ctx.createBufferSource(); s.buffer = scream; s.playbackRate.value = 0.9; const near = ctx.createGain(); near.gain.value = 0.85;
      const far = ctx.createConvolver(); far.buffer = coach; const tail = ctx.createGain(); tail.gain.value = 0.7;
      s.connect(near).connect(ctx.destination); s.connect(far).connect(tail).connect(ctx.destination); s.start(t + 0.85);
      out.gain.setTargetAtTime(0.06, t + 0.8, 0.05); out.gain.setTargetAtTime(0.3, t + 1.72, 0.08); // the train is drowned out for a moment
      rush(t + 1.75, 0.6, 170, 3.4, 0.01); // somebody falls
    },
    // Dun, dun, DUNNN.
    sting() { const t = ctx.currentTime + 0.05; tone([147, 220, 294], t, 0.32, 'sawtooth', 0.15); tone([139, 208, 277], t + 0.42, 0.32, 'sawtooth', 0.15); tone([98, 147, 185, 233], t + 0.84, 1.7, 'sawtooth', 0.17); },
    pace(value) { pace = value; rumbleGain.gain.setTargetAtTime(value * 0.9, ctx.currentTime, 0.4); },
    quiet(value) { if (value !== quiet) { quiet = value; level(); } },
    mute(value) { muted = value; level(); },
    horn() { const t = ctx.currentTime + 0.05; tone([311, 370, 466], t, 0.55, 'sawtooth', 0.16); tone([311, 370, 466], t + 0.75, 1.3, 'sawtooth', 0.16); },
    chime() { const t = ctx.currentTime + 0.05; [659, 523, 587, 392].forEach((f, i) => tone([f, f * 2], t + i * 0.32, 0.5, 'sine', 0.22)); },
  };
}
