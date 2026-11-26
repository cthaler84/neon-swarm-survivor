// Procedural Web Audio synth engine — zero external files, instant dopamine audio
window.NeonAudio = (() => {
  let ctx = null;
  let master = null;
  let sfxGain = null;
  let musicGain = null;
  let sfxEnabled = true;
  let musicEnabled = true;
  let musicTimer = null;
  let stepIdx = 0;
  let bossIntensity = false;
  let xpComboNote = 0;
  let lastXpTime = 0;
  let lastShotTime = 0;

  // Lush synthwave pentatonic scale (C5 -> C7)
  const XP_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 1760.0];
  // Driving darkwave bass progression (A minor -> F -> G -> E)
  const BASS_SEQ = [
    110, 110, 220, 110, 110, 164.81, 110, 196,
    87.31, 87.31, 174.61, 87.31, 98, 98, 196, 130.81
  ];

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);

      sfxGain = ctx.createGain();
      sfxGain.gain.value = sfxEnabled ? 0.72 : 0;
      sfxGain.connect(master);

      musicGain = ctx.createGain();
      musicGain.gain.value = musicEnabled ? 0.24 : 0;
      musicGain.connect(master);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function startMusic() {
    if (musicTimer) return;
    ensure();
    musicTimer = setInterval(() => {
      if (!ctx || !musicEnabled || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const freq = BASS_SEQ[stepIdx % BASS_SEQ.length];
      const mult = bossIntensity ? 1.0 : 1.0;

      // Sub pulse bass
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq * 0.5 * mult, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(bossIntensity ? 680 : 420, now);
      filt.frequency.exponentialRampToValueAtTime(140, now + 0.14);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.24, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

      osc.connect(filt);
      filt.connect(g);
      g.connect(musicGain);
      osc.start(now);
      osc.stop(now + 0.18);

      // Subtle sparkling arp on off-beats
      if (stepIdx % 2 === 1) {
        const arp = ctx.createOscillator();
        const ag = ctx.createGain();
        arp.type = 'triangle';
        const arpFreq = freq * (bossIntensity ? 4 : 2);
        arp.frequency.setValueAtTime(arpFreq, now);
        ag.gain.setValueAtTime(0.001, now);
        ag.gain.linearRampToValueAtTime(0.06, now + 0.01);
        ag.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        arp.connect(ag);
        ag.connect(musicGain);
        arp.start(now);
        arp.stop(now + 0.15);
      }
      stepIdx++;
    }, 185);
  }

  function duckMusic(ducked) {
    if (!ctx || !musicGain) return;
    const target = !musicEnabled ? 0 : (ducked ? 0.08 : 0.24);
    musicGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
  }

  function setBossMode(active) {
    bossIntensity = active;
  }

  function toggleSfx() {
    sfxEnabled = !sfxEnabled;
    if (ctx && sfxGain) sfxGain.gain.setTargetAtTime(sfxEnabled ? 0.72 : 0, ctx.currentTime, 0.04);
    return sfxEnabled;
  }

  function toggleMusic() {
    musicEnabled = !musicEnabled;
    if (ctx && musicGain) musicGain.gain.setTargetAtTime(musicEnabled ? 0.24 : 0, ctx.currentTime, 0.06);
    return musicEnabled;
  }

  function tone(type, f1, f2, dur, vol, delay = 0) {
    if (!sfxEnabled) return;
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, now);
    if (f2 !== f1) osc.frequency.exponentialRampToValueAtTime(Math.max(24, f2), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  function noiseBurst(dur, vol, cutoff = 1200) {
    if (!sfxEnabled) return;
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    const len = Math.floor(ac.sampleRate * dur);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    const src = ac.createBufferSource();
    src.buffer = buf;
    const filt = ac.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(cutoff, now);
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(sfxGain);
    src.start(now);
  }

  return {
    unlock() {
      ensure();
      startMusic();
    },
    toggleSfx,
    toggleMusic,
    duckMusic,
    setBossMode,

    shoot(evolved = false) {
      const t = performance.now();
      if (t - lastShotTime < 55) return;
      lastShotTime = t;
      tone('triangle', evolved ? 980 : 720, evolved ? 260 : 210, 0.065, 0.11);
    },
    lightning() {
      tone('sawtooth', 1480, 320, 0.09, 0.11);
      noiseBurst(0.06, 0.09, 3400);
    },
    missile() {
      tone('sine', 240, 520, 0.12, 0.1);
      noiseBurst(0.08, 0.06, 1500);
    },
    blackHolePop() {
      tone('sine', 190, 38, 0.38, 0.34);
      noiseBurst(0.28, 0.24, 650);
    },
    nova() {
      tone('sine', 340, 95, 0.22, 0.18);
    },
    dash() {
      tone('sine', 320, 960, 0.14, 0.18);
      noiseBurst(0.11, 0.12, 2600);
    },
    enemyPop(big = false) {
      if (big) {
        tone('sawtooth', 180, 48, 0.22, 0.24);
        noiseBurst(0.18, 0.2, 900);
      } else {
        tone('triangle', 260 + Math.random() * 140, 95, 0.075, 0.12);
      }
    },
    bossExplosion() {
      tone('sawtooth', 160, 28, 0.75, 0.42);
      noiseBurst(0.65, 0.36, 750);
      tone('triangle', 523.25, 1046.5, 0.35, 0.18, 0.18);
    },
    playerHit() {
      tone('sawtooth', 150, 55, 0.24, 0.28);
      noiseBurst(0.18, 0.22, 600);
    },
    xpPickup() {
      const now = performance.now();
      if (now - lastXpTime < 340) {
        xpComboNote = Math.min(XP_NOTES.length - 1, xpComboNote + 1);
      } else {
        xpComboNote = 0;
      }
      lastXpTime = now;
      const f = XP_NOTES[xpComboNote];
      tone('sine', f, f * 1.03, 0.11, 0.15);
    },
    magnetSweep() {
      [440, 554.37, 659.25, 880].forEach((f, i) => tone('sine', f, f * 1.06, 0.18, 0.16, i * 0.055));
    },
    levelUp() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone('triangle', f, f, 0.24, 0.2, i * 0.07));
    },
    bossWarning() {
      tone('sawtooth', 110, 92, 0.45, 0.25, 0);
      tone('sawtooth', 110, 92, 0.45, 0.25, 0.35);
    }
  };
})();
