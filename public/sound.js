// The sound of the train, made from noise and a few tones. It goes quiet whenever somebody talks.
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

  function tone(freqs, start, length, type, loud) {
    const g = ctx.createGain(); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500;
    g.gain.setValueAtTime(0, start); g.gain.linearRampToValueAtTime(loud, start + 0.06); g.gain.setValueAtTime(loud, start + length * 0.7); g.gain.linearRampToValueAtTime(0, start + length);
    f.connect(g).connect(out);
    for (const freq of freqs) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.connect(f); o.start(start); o.stop(start + length + 0.05); }
  }
  return {
    pace(value) { pace = value; rumbleGain.gain.setTargetAtTime(value * 0.9, ctx.currentTime, 0.4); },
    quiet(value) { if (value !== quiet) { quiet = value; level(); } },
    mute(value) { muted = value; level(); },
    horn() { const t = ctx.currentTime + 0.05; tone([311, 370, 466], t, 0.55, 'sawtooth', 0.16); tone([311, 370, 466], t + 0.75, 1.3, 'sawtooth', 0.16); },
    chime() { const t = ctx.currentTime + 0.05; [659, 523, 587, 392].forEach((f, i) => tone([f, f * 2], t + i * 0.32, 0.5, 'sine', 0.22)); },
  };
}
