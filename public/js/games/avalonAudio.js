// Original Medieval Hall Procedural Web Audio Engine for 《圆桌骑士》 (Avalon)
// 100% original synthesized Web Audio: low-volume crackle torch ambience (independently toggleable),
// parchment card deal/flip, shield vote reveal, banner rise/fall, quest success herald horn,
// quest fail shield shatter, assassination dagger strike, and victory/defeat cathedral bells.
// Zero external copyrighted samples; first-gesture mobile unlock; synced with platform mute.
(() => {
  'use strict';

  const STORAGE_KEY = 'avalon_audio_prefs_v1';
  const DEFAULT_PREFS = {
    ambientEnabled: true,
    sfxEnabled: true,
    ambientVolume: 0.34,
    sfxVolume: 0.78
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const parsed = JSON.parse(raw);
      return {
        ambientEnabled: parsed.ambientEnabled !== false,
        sfxEnabled: parsed.sfxEnabled !== false,
        ambientVolume:
          typeof parsed.ambientVolume === 'number'
            ? Math.max(0, Math.min(1, parsed.ambientVolume))
            : DEFAULT_PREFS.ambientVolume,
        sfxVolume:
          typeof parsed.sfxVolume === 'number'
            ? Math.max(0, Math.min(1, parsed.sfxVolume))
            : DEFAULT_PREFS.sfxVolume
      };
    } catch (_) {
      return { ...DEFAULT_PREFS };
    }
  }

  function savePrefs(p) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    } catch (_) {}
  }

  const prefs = loadPrefs();
  let ctx = null;
  let compressor = null;
  let masterGain = null;
  let ambientBus = null;
  let sfxBus = null;
  let reverbNode = null;
  let reverbGain = null;
  let pinkNoiseBuf = null;
  let whiteNoiseBuf = null;

  let torchSource = null;
  let torchLfo = null;
  let crackleTimer = null;

  let unlocked = false;
  let screenActive = false;
  let activeVoices = 0;
  const MAX_VOICES = 12;
  const lastCueAt = new Map();

  function isPlatformEnabled() {
    if (window.PlatformSFX && typeof window.PlatformSFX.isEnabled === 'function') {
      return window.PlatformSFX.isEnabled();
    }
    return true;
  }

  function isEffectivelyMuted() {
    return !isPlatformEnabled();
  }

  function createStoneHallReverb(audioCtx, durationSec = 2.1, decay = 2.4) {
    const sr = audioCtx.sampleRate;
    const len = Math.floor(sr * durationSec);
    const buf = audioCtx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        const early = i < sr * 0.045 ? (i % 383 === 0 ? 0.55 : 0.16) : 1;
        data[i] = (Math.random() * 2 - 1) * env * early;
      }
    }
    return buf;
  }

  function createPinkNoiseBuffer(audioCtx, sec = 3.0) {
    const len = Math.floor(audioCtx.sampleRate * sec);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      b3 = 0.850 * b3 + w * 0.064;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + w * 0.11) * 1.1));
    }
    return buf;
  }

  function createWhiteNoiseBuffer(audioCtx, sec = 1.4) {
    const len = Math.floor(audioCtx.sampleRate * sec);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 14;
      compressor.ratio.value = 9;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.18;

      masterGain = ctx.createGain();
      masterGain.gain.value = isEffectivelyMuted() ? 0 : 1;

      ambientBus = ctx.createGain();
      sfxBus = ctx.createGain();

      reverbNode = ctx.createConvolver();
      reverbNode.buffer = createStoneHallReverb(ctx, 2.0, 2.4);
      reverbGain = ctx.createGain();
      reverbGain.gain.value = 0.32;

      pinkNoiseBuf = createPinkNoiseBuffer(ctx, 3.0);
      whiteNoiseBuf = createWhiteNoiseBuffer(ctx, 1.4);

      ambientBus.connect(compressor);
      sfxBus.connect(compressor);
      reverbNode.connect(reverbGain);
      reverbGain.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      syncBusGains(true);
      return ctx;
    } catch (_) {
      ctx = null;
      return null;
    }
  }

  function syncBusGains(immediate = false) {
    if (!ctx || !masterGain) return;
    const t = ctx.currentTime;
    const muted = isEffectivelyMuted();
    const active = screenActive && !document.hidden;
    const setG = (node, val) => {
      if (!node) return;
      if (immediate) node.gain.setValueAtTime(val, t);
      else node.gain.setTargetAtTime(val, t, 0.06);
    };
    setG(masterGain, muted ? 0 : 1);
    setG(ambientBus, !muted && active && prefs.ambientEnabled ? prefs.ambientVolume * 0.44 : 0);
    setG(sfxBus, !muted && prefs.sfxEnabled ? prefs.sfxVolume : 0);
  }

  function acquireSlot(key, minGapMs = 45, holdMs = 340) {
    if (isEffectivelyMuted() || !prefs.sfxEnabled) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - (lastCueAt.get(key) || 0) < minGapMs) return false;
    if (activeVoices >= MAX_VOICES) return false;
    lastCueAt.set(key, now);
    activeVoices++;
    setTimeout(() => {
      activeVoices = Math.max(0, activeVoices - 1);
    }, holdMs);
    return true;
  }

  function sendReverb(node, amount = 0.3) {
    if (!ctx || !reverbNode || amount <= 0) return;
    const g = ctx.createGain();
    g.gain.value = amount;
    node.connect(g);
    g.connect(reverbNode);
  }

  function synthNoise(dest, startTime, opts = {}) {
    if (!ctx || !pinkNoiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = opts.white ? whiteNoiseBuf : pinkNoiseBuf;
    src.loop = (opts.dur || 0.2) > 1.3;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.freqStart || 1000, startTime);
    if (opts.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.freqEnd),
        startTime + (opts.dur || 0.2)
      );
    }
    filter.Q.value = opts.q || 1.2;

    const g = ctx.createGain();
    const dur = opts.dur || 0.2;
    const atk = opts.attack || 0.012;
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(opts.vol || 0.22, startTime + atk);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    if (opts.rev) sendReverb(g, opts.rev);

    src.start(startTime);
    src.stop(startTime + dur + 0.05);
  }

  function synthTone(dest, startTime, opts = {}) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = opts.type || 'triangle';
    osc.frequency.setValueAtTime(opts.freq || 440, startTime);
    if (opts.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(25, opts.freqEnd),
        startTime + (opts.dur || 0.2)
      );
    }

    let out = osc;
    if (opts.lpFreq) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(opts.lpFreq, startTime);
      if (opts.lpEnd) {
        lp.frequency.exponentialRampToValueAtTime(Math.max(80, opts.lpEnd), startTime + (opts.dur || 0.2));
      }
      osc.connect(lp);
      out = lp;
    }

    const g = ctx.createGain();
    const dur = opts.dur || 0.22;
    const atk = opts.attack || 0.014;
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(opts.vol || 0.16, startTime + atk);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);

    out.connect(g);
    g.connect(dest);
    if (opts.rev) sendReverb(g, opts.rev);

    osc.start(startTime);
    osc.stop(startTime + dur + 0.06);
  }

  // ==================== 1. TORCH CRACKLE & HALL AMBIENCE ====================
  function stopTorchAmbient() {
    if (crackleTimer) {
      clearTimeout(crackleTimer);
      crackleTimer = null;
    }
    if (torchSource) {
      try { torchSource.stop(); } catch (_) {}
      torchSource = null;
    }
    if (torchLfo) {
      try { torchLfo.stop(); } catch (_) {}
      torchLfo = null;
    }
  }

  function scheduleCrackle() {
    if (crackleTimer) clearTimeout(crackleTimer);
    if (!screenActive || !prefs.ambientEnabled || isEffectivelyMuted() || document.hidden || !ctx) return;
    const nextMs = 650 + Math.random() * 1900;
    crackleTimer = setTimeout(() => {
      crackleTimer = null;
      if (!screenActive || !prefs.ambientEnabled || isEffectivelyMuted() || document.hidden || !ctx) return;
      const t = ctx.currentTime;
      // Gentle dry pine-wood torch spark pop
      const pops = Math.random() < 0.35 ? 2 : 1;
      for (let i = 0; i < pops; i++) {
        synthNoise(ambientBus, t + i * 0.045, {
          white: true,
          filterType: 'bandpass',
          freqStart: 2200 + Math.random() * 1800,
          q: 3.2,
          dur: 0.024 + Math.random() * 0.018,
          attack: 0.002,
          vol: 0.085 + Math.random() * 0.06,
          rev: 0.14
        });
      }
      scheduleCrackle();
    }, nextMs);
  }

  function startTorchAmbient() {
    if (!unlocked || !screenActive || !prefs.ambientEnabled || isEffectivelyMuted() || document.hidden) return;
    const c = ensureContext();
    if (!c) return;
    if (!torchSource) {
      const src = c.createBufferSource();
      src.buffer = pinkNoiseBuf;
      src.loop = true;

      // Warm flickering flame rumble (low-mid band)
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 175;
      bp.Q.value = 0.7;

      const lfo = c.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.42;
      const lfoGain = c.createGain();
      lfoGain.gain.value = 38;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);

      const g = c.createGain();
      g.gain.value = 0.48;

      src.connect(bp);
      bp.connect(g);
      g.connect(ambientBus);

      src.start();
      lfo.start();
      torchSource = src;
      torchLfo = lfo;
    }
    syncBusGains();
    scheduleCrackle();
  }

  // ==================== 2. MEDIEVAL ROUND TABLE SFX ====================
  function playCardDeal() {
    if (!unlocked || !acquireSlot('deal', 55, 160)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    synthNoise(sfxBus, t, {
      white: true,
      filterType: 'bandpass',
      freqStart: 2200,
      freqEnd: 1100,
      q: 1.5,
      dur: 0.085,
      attack: 0.005,
      vol: 0.16,
      rev: 0.15
    });
    synthTone(sfxBus, t, { type: 'triangle', freq: 340, freqEnd: 240, dur: 0.07, vol: 0.07 });
  }

  function playCardFlip() {
    if (!unlocked || !acquireSlot('flip', 60, 180)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    synthNoise(sfxBus, t, {
      white: true,
      filterType: 'bandpass',
      freqStart: 2800,
      freqEnd: 1400,
      q: 1.6,
      dur: 0.1,
      attack: 0.004,
      vol: 0.19,
      rev: 0.2
    });
    synthTone(sfxBus, t + 0.015, { type: 'triangle', freq: 620, freqEnd: 410, dur: 0.08, vol: 0.09 });
  }

  function playNightFall() {
    if (!unlocked || !acquireSlot('night', 400, 900)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Soft mysterious castle hall low fifth swell
    synthTone(sfxBus, t, { type: 'sine', freq: 146.83, dur: 0.9, attack: 0.18, vol: 0.14, rev: 0.48 });
    synthTone(sfxBus, t + 0.08, { type: 'triangle', freq: 220.0, lpFreq: 520, dur: 0.82, attack: 0.2, vol: 0.09, rev: 0.5 });
  }

  function playSelectKnight() {
    if (!unlocked || !acquireSlot('pick', 45, 130)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    synthTone(sfxBus, t, { type: 'triangle', freq: 520, freqEnd: 640, dur: 0.07, vol: 0.11, rev: 0.14 });
    synthNoise(sfxBus, t, { filterType: 'highpass', freqStart: 1800, dur: 0.03, vol: 0.08 });
  }

  function playSealEnvelope() {
    if (!unlocked || !acquireSlot('seal', 80, 260)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    synthNoise(sfxBus, t, { filterType: 'lowpass', freqStart: 560, dur: 0.11, vol: 0.2, rev: 0.18 });
    synthTone(sfxBus, t, { type: 'sine', freq: 135, freqEnd: 62, dur: 0.16, vol: 0.2 });
    synthTone(sfxBus, t + 0.04, { type: 'triangle', freq: 310, freqEnd: 210, dur: 0.09, vol: 0.08 });
  }

  function playShieldReveal() {
    if (!unlocked || !acquireSlot('shield', 180, 480)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Synchronized metallic heraldic shield clank + brass shimmer
    synthNoise(sfxBus, t, { white: true, filterType: 'bandpass', freqStart: 1900, freqEnd: 900, q: 2.2, dur: 0.14, vol: 0.24, rev: 0.35 });
    synthTone(sfxBus, t, { type: 'triangle', freq: 293.66, freqEnd: 220, dur: 0.22, vol: 0.18, rev: 0.32 });
    synthTone(sfxBus, t + 0.035, { type: 'sawtooth', freq: 587.33, lpFreq: 1800, dur: 0.2, vol: 0.08, rev: 0.36 });
    synthTone(sfxBus, t + 0.07, { type: 'sine', freq: 880, dur: 0.26, vol: 0.07, rev: 0.4 });
  }

  function playBannerRise() {
    if (!unlocked || !acquireSlot('bannerRise', 180, 620)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Cloth banner snap + uplifting royal fifth
    synthNoise(sfxBus, t, { filterType: 'bandpass', freqStart: 620, freqEnd: 1350, q: 1.0, dur: 0.18, vol: 0.18, rev: 0.25 });
    const notes = [392.0, 493.88, 587.33];
    notes.forEach((f, idx) => {
      synthTone(sfxBus, t + 0.06 + idx * 0.075, {
        type: 'sawtooth',
        freq: f,
        lpFreq: 1550,
        dur: 0.28,
        attack: 0.02,
        vol: 0.11,
        rev: 0.38
      });
    });
  }

  function playBannerFall() {
    if (!unlocked || !acquireSlot('bannerFall', 180, 560)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    synthNoise(sfxBus, t, { filterType: 'lowpass', freqStart: 780, freqEnd: 240, dur: 0.22, vol: 0.2, rev: 0.28 });
    synthTone(sfxBus, t + 0.04, { type: 'triangle', freq: 246.94, freqEnd: 164.81, dur: 0.32, vol: 0.17, rev: 0.34 });
    synthTone(sfxBus, t + 0.14, { type: 'sine', freq: 130.81, freqEnd: 92.5, dur: 0.36, vol: 0.16, rev: 0.36 });
  }

  function playQuestSuccessHorn() {
    if (!unlocked || !acquireSlot('questWin', 350, 1200)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Noble medieval herald horn triad (D4 -> F#4 -> A4 -> D5)
    const seq = [
      { f: 293.66, at: 0, dur: 0.24 },
      { f: 369.99, at: 0.14, dur: 0.24 },
      { f: 440.0, at: 0.28, dur: 0.28 },
      { f: 587.33, at: 0.44, dur: 0.68 }
    ];
    seq.forEach((n) => {
      synthTone(sfxBus, t + n.at, {
        type: 'sawtooth',
        freq: n.f,
        lpFreq: 1650,
        lpEnd: 950,
        dur: n.dur,
        attack: 0.032,
        vol: 0.14,
        rev: 0.46
      });
      synthTone(sfxBus, t + n.at, {
        type: 'triangle',
        freq: n.f * 0.5,
        dur: n.dur,
        attack: 0.025,
        vol: 0.1,
        rev: 0.35
      });
    });
  }

  function playQuestFailShatter() {
    if (!unlocked || !acquireSlot('questFail', 350, 1100)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Heavy shield crack + splintering shards + dark minor low swell
    synthNoise(sfxBus, t, { white: true, filterType: 'bandpass', freqStart: 1200, freqEnd: 260, q: 0.9, dur: 0.32, vol: 0.28, rev: 0.42 });
    synthTone(sfxBus, t, { type: 'sawtooth', freq: 146.83, freqEnd: 65.41, lpFreq: 520, dur: 0.48, vol: 0.22, rev: 0.44 });
    [0.05, 0.12, 0.2].forEach((dt, idx) => {
      synthNoise(sfxBus, t + dt, {
        white: true,
        filterType: 'highpass',
        freqStart: 2400 + idx * 500,
        dur: 0.08,
        attack: 0.003,
        vol: 0.16 - idx * 0.03,
        rev: 0.36
      });
    });
    synthTone(sfxBus, t + 0.18, { type: 'sawtooth', freq: 155.56, lpFreq: 420, dur: 0.65, attack: 0.04, vol: 0.15, rev: 0.52 });
  }

  function playAssassinRise() {
    if (!unlocked || !acquireSlot('assRise', 350, 1000)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    synthTone(sfxBus, t, { type: 'sawtooth', freq: 110, freqEnd: 103.83, lpFreq: 380, dur: 0.95, attack: 0.22, vol: 0.18, rev: 0.55 });
    synthNoise(sfxBus, t + 0.15, { white: true, filterType: 'bandpass', freqStart: 2600, freqEnd: 4200, q: 3.5, dur: 0.26, vol: 0.12, rev: 0.32 });
  }

  function playDaggerStrike() {
    if (!unlocked || !acquireSlot('dagger', 300, 950)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Sharp steel draw + plunge impact
    synthNoise(sfxBus, t, { white: true, filterType: 'bandpass', freqStart: 4200, freqEnd: 1600, q: 2.2, dur: 0.15, vol: 0.24, rev: 0.3 });
    synthTone(sfxBus, t, { type: 'sawtooth', freq: 1240, freqEnd: 320, lpFreq: 2400, dur: 0.14, vol: 0.1, rev: 0.3 });
    synthNoise(sfxBus, t + 0.13, { filterType: 'lowpass', freqStart: 640, dur: 0.24, vol: 0.28, rev: 0.45 });
    synthTone(sfxBus, t + 0.13, { type: 'triangle', freq: 175, freqEnd: 48, dur: 0.42, vol: 0.24, rev: 0.48 });
  }

  function playBellToll(fundamental, at, vol = 0.18, dur = 1.65) {
    if (!ctx) return;
    // Classic bronze cathedral bell inharmonic partials
    const partials = [
      { mult: 0.5, v: 0.5, d: dur * 1.1 },
      { mult: 1.0, v: 1.0, d: dur },
      { mult: 1.183, v: 0.42, d: dur * 0.72 },
      { mult: 1.506, v: 0.3, d: dur * 0.56 },
      { mult: 2.0, v: 0.36, d: dur * 0.5 }
    ];
    partials.forEach((p) => {
      synthTone(sfxBus, at, {
        type: 'sine',
        freq: fundamental * p.mult,
        dur: p.d,
        attack: 0.008,
        vol: vol * p.v,
        rev: 0.58
      });
    });
  }

  function playVictoryBell(isGoodWin) {
    if (!unlocked || !acquireSlot('winBell', 500, 1800)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    if (isGoodWin) {
      // Bright celebratory golden castle bells + horn chord
      playBellToll(349.23, t, 0.17, 1.5);
      playBellToll(440.0, t + 0.26, 0.16, 1.55);
      playBellToll(523.25, t + 0.52, 0.19, 1.9);
      synthTone(sfxBus, t + 0.54, { type: 'sawtooth', freq: 349.23, lpFreq: 1350, dur: 1.1, attack: 0.08, vol: 0.11, rev: 0.5 });
    } else {
      // Somber low bronze knell + ominous dark brass drone
      playBellToll(146.83, t, 0.21, 1.9);
      playBellToll(138.59, t + 0.58, 0.2, 2.0);
      synthTone(sfxBus, t + 0.12, { type: 'sawtooth', freq: 73.42, lpFreq: 280, dur: 1.75, attack: 0.18, vol: 0.18, rev: 0.55 });
    }
  }

  function playTick(urgent = false) {
    if (!unlocked || !acquireSlot('tick', 200, 120)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    synthTone(sfxBus, t, {
      type: 'sine',
      freq: urgent ? 1020 : 820,
      dur: 0.055,
      attack: 0.004,
      vol: urgent ? 0.11 : 0.075
    });
  }

  // ==================== LIFECYCLE & USER GESTURE UNLOCK ====================
  function unlock() {
    if (unlocked) {
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    unlocked = true;
    ensureContext();
    if (screenActive) startTorchAmbient();
  }

  ['pointerdown', 'keydown', 'touchstart'].forEach((evt) => {
    window.addEventListener(evt, unlock, { capture: true, passive: true });
  });

  document.addEventListener('visibilitychange', () => {
    syncBusGains();
    if (document.hidden) stopTorchAmbient();
    else if (screenActive && prefs.ambientEnabled) startTorchAmbient();
  });

  window.addEventListener('platform:sound-toggle', () => {
    syncBusGains();
    if (isEffectivelyMuted()) stopTorchAmbient();
    else if (screenActive && prefs.ambientEnabled) startTorchAmbient();
  });

  window.AvalonAudio = {
    getPrefs: () => ({ ...prefs }),
    isAmbientEnabled: () => Boolean(prefs.ambientEnabled),
    isSfxEnabled: () => Boolean(prefs.sfxEnabled),
    toggleAmbient() {
      prefs.ambientEnabled = !prefs.ambientEnabled;
      savePrefs(prefs);
      syncBusGains();
      if (prefs.ambientEnabled && screenActive) startTorchAmbient();
      else stopTorchAmbient();
      return prefs.ambientEnabled;
    },
    toggleSfx() {
      prefs.sfxEnabled = !prefs.sfxEnabled;
      savePrefs(prefs);
      syncBusGains();
      return prefs.sfxEnabled;
    },
    setActive(active) {
      screenActive = Boolean(active);
      syncBusGains();
      if (screenActive && unlocked && prefs.ambientEnabled) startTorchAmbient();
      else stopTorchAmbient();
    },
    unlock,
    dealCard: playCardDeal,
    cardFlip: playCardFlip,
    nightFall: playNightFall,
    selectKnight: playSelectKnight,
    sealEnvelope: playSealEnvelope,
    shieldReveal: playShieldReveal,
    bannerRise: playBannerRise,
    bannerFall: playBannerFall,
    questSuccessHorn: playQuestSuccessHorn,
    questFailShatter: playQuestFailShatter,
    assassinRise: playAssassinRise,
    daggerStrike: playDaggerStrike,
    victoryBell: playVictoryBell,
    tick: playTick
  };
})();
