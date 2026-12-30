// Original Horror-Noir Procedural Web Audio Engine for 《午夜证词》
// 100% original synthesized Web Audio: rainy midnight ambience + distant thunder, dossier paper flip,
// heavy wax pointer stamp, lonely minor low-piano single notes during discussion, accelerating heartbeat,
// pocket-watch accusation ticks, and dark low-bass string truth reveal. Zero external copyrighted samples.
(() => {
  'use strict';

  const STORAGE_KEY = 'midnight_testimony_audio_prefs_v1';
  const DEFAULT_PREFS = {
    rainEnabled: true,
    rainVolume: 0.46,
    sfxEnabled: true,
    sfxVolume: 0.78,
    scoreEnabled: true,
    scoreVolume: 0.72
  };

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const parsed = JSON.parse(raw);
      return {
        rainEnabled: parsed.rainEnabled !== false,
        rainVolume: typeof parsed.rainVolume === 'number' ? Math.max(0, Math.min(1, parsed.rainVolume)) : DEFAULT_PREFS.rainVolume,
        sfxEnabled: parsed.sfxEnabled !== false,
        sfxVolume: typeof parsed.sfxVolume === 'number' ? Math.max(0, Math.min(1, parsed.sfxVolume)) : DEFAULT_PREFS.sfxVolume,
        scoreEnabled: parsed.scoreEnabled !== false,
        scoreVolume: typeof parsed.scoreVolume === 'number' ? Math.max(0, Math.min(1, parsed.scoreVolume)) : DEFAULT_PREFS.scoreVolume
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
  let rainBus = null;
  let sfxBus = null;
  let scoreBus = null;
  let reverbNode = null;
  let reverbGain = null;
  let pinkNoiseBuf = null;
  let whiteNoiseBuf = null;

  let rainSource = null;
  let rainLfo = null;
  let thunderTimer = null;
  let raindropTimer = null;
  let pianoTimer = null;
  let heartbeatTimer = null;

  let unlocked = false;
  let screenActive = false;
  let pianoActive = false;
  let heartbeatMode = 'off'; // 'off' | 'slow' | 'fast'
  let pianoCursor = 0;

  // Polyphony & cooldown limiter prevents clipping/distortion on rapid interactions
  const MAX_CONCURRENT_SFX = 10;
  let activeSfxVoices = 0;
  const lastCueAt = new Map();
  const cueHistory = [];

  // Haunting D-minor / A-minor low piano single notes (Hz)
  const NOIR_PIANO_NOTES = [110.0, 130.81, 146.83, 164.81, 123.47, 103.83, 146.83, 98.0];

  function isPlatformEnabled() {
    if (window.PlatformSFX && typeof window.PlatformSFX.isEnabled === 'function') {
      return window.PlatformSFX.isEnabled();
    }
    return true;
  }

  function effectiveMuted() {
    return !isPlatformEnabled();
  }

  function logCue(name, meta = null) {
    cueHistory.push({ name, meta, ts: Date.now() });
    if (cueHistory.length > 120) cueHistory.shift();
  }

  function createHallReverb(audioCtx, durationSec = 2.2, decay = 2.5) {
    const sr = audioCtx.sampleRate;
    const len = Math.floor(sr * durationSec);
    const buf = audioCtx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        const early = i < sr * 0.05 ? (i % 409 === 0 ? 0.55 : 0.14) : 1;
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
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + w * 0.12) * 1.15));
    }
    return buf;
  }

  function createWhiteNoiseBuffer(audioCtx, sec = 1.5) {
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
      compressor.ratio.value = 10;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.18;

      masterGain = ctx.createGain();
      masterGain.gain.value = effectiveMuted() ? 0 : 1;

      rainBus = ctx.createGain();
      sfxBus = ctx.createGain();
      scoreBus = ctx.createGain();

      reverbNode = ctx.createConvolver();
      reverbNode.buffer = createHallReverb(ctx, 2.2, 2.5);
      reverbGain = ctx.createGain();
      reverbGain.gain.value = 0.36;

      pinkNoiseBuf = createPinkNoiseBuffer(ctx, 3.0);
      whiteNoiseBuf = createWhiteNoiseBuffer(ctx, 1.5);

      rainBus.connect(compressor);
      sfxBus.connect(compressor);
      scoreBus.connect(compressor);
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
    const muted = effectiveMuted();
    const active = screenActive && !document.hidden;
    const setG = (node, val) => {
      if (!node) return;
      if (immediate) node.gain.setValueAtTime(val, t);
      else node.gain.setTargetAtTime(val, t, 0.05);
    };
    setG(masterGain, muted ? 0 : 1);
    setG(rainBus, !muted && active && prefs.rainEnabled ? prefs.rainVolume * 0.52 : 0);
    setG(sfxBus, !muted && prefs.sfxEnabled ? prefs.sfxVolume : 0);
    setG(scoreBus, !muted && active && prefs.scoreEnabled ? prefs.scoreVolume * 0.85 : 0);
  }

  function acquireSfxSlot(cueKey, minIntervalMs = 50, holdMs = 360) {
    if (effectiveMuted() || !prefs.sfxEnabled) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = lastCueAt.get(cueKey) || 0;
    if (now - prev < minIntervalMs) return false;
    if (activeSfxVoices >= MAX_CONCURRENT_SFX) return false;
    lastCueAt.set(cueKey, now);
    activeSfxVoices++;
    setTimeout(() => {
      activeSfxVoices = Math.max(0, activeSfxVoices - 1);
    }, holdMs);
    return true;
  }

  function sendToReverb(node, amount = 0.35) {
    if (!ctx || !reverbNode || amount <= 0) return;
    const send = ctx.createGain();
    send.gain.value = amount;
    node.connect(send);
    send.connect(reverbNode);
  }

  function synthFilteredNoise(dest, startTime, opts = {}) {
    if (!ctx || !pinkNoiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = opts.white ? whiteNoiseBuf : pinkNoiseBuf;
    src.loop = opts.dur > 1.4;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.freqStart || 1000, startTime);
    if (opts.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.freqEnd), startTime + (opts.dur || 0.2));
    }
    filter.Q.value = opts.q || 1.2;

    const g = ctx.createGain();
    const dur = opts.dur || 0.2;
    const atk = opts.attack || 0.015;
    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(opts.vol || 0.25, startTime + atk);
    g.gain.exponentialRampToValueAtTime(0.0008, startTime + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    if (opts.sendRev) sendToReverb(g, opts.sendRev);

    src.start(startTime);
    src.stop(startTime + dur + 0.05);
  }

  // ==================== 1. RAIN + DISTANT THUNDER AMBIENT ====================
  function stopRainAmbient() {
    if (thunderTimer) {
      clearTimeout(thunderTimer);
      thunderTimer = null;
    }
    if (raindropTimer) {
      clearInterval(raindropTimer);
      raindropTimer = null;
    }
    if (rainSource) {
      try { rainSource.stop(); } catch (_) {}
      rainSource = null;
    }
    if (rainLfo) {
      try { rainLfo.stop(); } catch (_) {}
      rainLfo = null;
    }
  }

  function playDistantThunder(forceBus = null) {
    logCue('playDistantThunder');
    const c = ensureContext();
    if (!c || effectiveMuted()) return;
    const dest = forceBus || rainBus;
    if (!dest) return;
    const t = c.currentTime;
    // Deep rolling distant manor thunder rumble through stone hall reverb
    synthFilteredNoise(dest, t, {
      dur: 2.6,
      vol: 0.42,
      filterType: 'lowpass',
      freqStart: 220,
      freqEnd: 56,
      q: 1.4,
      attack: 0.14,
      sendRev: 0.65
    });
    synthFilteredNoise(dest, t + 0.48, {
      dur: 1.85,
      vol: 0.28,
      filterType: 'lowpass',
      freqStart: 155,
      freqEnd: 46,
      q: 1.1,
      attack: 0.22,
      sendRev: 0.58
    });
  }

  function scheduleNextThunder() {
    if (thunderTimer) clearTimeout(thunderTimer);
    if (!screenActive || !prefs.rainEnabled || effectiveMuted() || document.hidden) return;
    const waitMs = 11500 + Math.floor(Math.random() * 9500);
    thunderTimer = setTimeout(() => {
      if (!screenActive || !prefs.rainEnabled || effectiveMuted() || document.hidden) return;
      playDistantThunder(rainBus);
      scheduleNextThunder();
    }, waitMs);
  }

  function startRainAmbient() {
    if (!screenActive || !prefs.rainEnabled || effectiveMuted() || document.hidden) return;
    const c = ensureContext();
    if (!c || !pinkNoiseBuf) return;
    if (rainSource) return;

    try {
      const src = c.createBufferSource();
      src.buffer = pinkNoiseBuf;
      src.loop = true;

      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 260;

      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1650;

      // Subtle rain-wind gust modulation across windowpane
      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.11;
      lfoGain.gain.value = 420;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);

      const bedGain = c.createGain();
      bedGain.gain.value = 0.34;

      src.connect(hp);
      hp.connect(lp);
      lp.connect(bedGain);
      bedGain.connect(rainBus);

      src.start();
      lfo.start();
      rainSource = src;
      rainLfo = lfo;

      // Subtle windowpane raindrop droplets
      raindropTimer = setInterval(() => {
        if (!screenActive || !prefs.rainEnabled || effectiveMuted() || document.hidden || !ctx) return;
        if (Math.random() > 0.58) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const f = 1400 + Math.random() * 1600;
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.55, now + 0.035);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.025, now + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0005, now + 0.045);
        osc.connect(g);
        g.connect(rainBus);
        osc.start(now);
        osc.stop(now + 0.055);
      }, 380);

      scheduleNextThunder();
    } catch (_) {}
  }

  // ==================== 2. DOSSIER PAPER FLIP (翻档案纸声) ====================
  function playPaperFlip() {
    logCue('playPaperFlip');
    if (!acquireSfxSlot('paperFlip', 60, 260)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Crisp manila folder page rustle + soft cardstock fold
    synthFilteredNoise(sfxBus, t, {
      white: true,
      dur: 0.14,
      vol: 0.24,
      filterType: 'bandpass',
      freqStart: 2800,
      freqEnd: 1100,
      q: 1.7,
      attack: 0.012,
      sendRev: 0.15
    });
    synthFilteredNoise(sfxBus, t + 0.06, {
      dur: 0.11,
      vol: 0.16,
      filterType: 'highpass',
      freqStart: 1650,
      q: 1.1,
      attack: 0.01,
      sendRev: 0.1
    });
  }

  // ==================== 3. POINTER WAX STAMP (指向印章声) ====================
  function playPointerStamp() {
    logCue('playPointerStamp');
    if (!acquireSfxSlot('pointerStamp', 110, 620)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Heavy mahogany stamp slam on oak desk + wax press + dark stone room echo
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(142, t);
    osc.frequency.exponentialRampToValueAtTime(36, t + 0.24);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.56, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);
    osc.connect(g);
    g.connect(sfxBus);
    sendToReverb(g, 0.45);
    osc.start(t);
    osc.stop(t + 0.38);

    // Crisp wax-seal contact snap
    synthFilteredNoise(sfxBus, t, {
      white: true,
      dur: 0.075,
      vol: 0.34,
      filterType: 'bandpass',
      freqStart: 1850,
      freqEnd: 620,
      q: 1.6,
      attack: 0.003,
      sendRev: 0.28
    });
    // Subtle dark low chime resonance confirming the evidence pin
    const chime = c.createOscillator();
    const cg = c.createGain();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(220, t + 0.03);
    cg.gain.setValueAtTime(0.0001, t + 0.03);
    cg.gain.linearRampToValueAtTime(0.11, t + 0.05);
    cg.gain.exponentialRampToValueAtTime(0.0008, t + 0.65);
    chime.connect(cg);
    cg.connect(sfxBus);
    sendToReverb(cg, 0.55);
    chime.start(t + 0.03);
    chime.stop(t + 0.7);
  }

  // ==================== 4. DISCUSSION LOW PIANO SINGLE NOTES (讨论低沉钢琴单音) ====================
  function playPianoNote(freqOverride = null, forceSfx = false) {
    logCue('playPianoNote');
    const c = ensureContext();
    if (!c || effectiveMuted()) return;
    if (!forceSfx && !prefs.scoreEnabled) return;
    const dest = forceSfx ? sfxBus : scoreBus;
    if (!dest) return;
    const t = c.currentTime;
    const freq = freqOverride || NOIR_PIANO_NOTES[pianoCursor++ % NOIR_PIANO_NOTES.length];

    // Warm dark felt-hammer upright piano: fundamental + soft 2nd & 3rd partials
    [
      [1, 0.22, 2.8, 'triangle'],
      [2, 0.08, 1.9, 'sine'],
      [3, 0.032, 1.1, 'sine']
    ].forEach(([mult, vol, dur, type]) => {
      const osc = c.createOscillator();
      const lp = c.createBiquadFilter();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq * mult, t);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1100, t);
      lp.frequency.exponentialRampToValueAtTime(340, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
      osc.connect(lp);
      lp.connect(g);
      g.connect(dest);
      sendToReverb(g, 0.62);
      osc.start(t);
      osc.stop(t + dur + 0.08);
    });
  }

  function stopPianoLoop() {
    if (pianoTimer) {
      clearTimeout(pianoTimer);
      pianoTimer = null;
    }
  }

  function scheduleNextPianoNote() {
    stopPianoLoop();
    if (!screenActive || !pianoActive || !prefs.scoreEnabled || effectiveMuted() || document.hidden) return;
    const delayMs = 4200 + Math.floor(Math.random() * 2800);
    pianoTimer = setTimeout(() => {
      if (!screenActive || !pianoActive || !prefs.scoreEnabled || effectiveMuted() || document.hidden) return;
      playPianoNote();
      scheduleNextPianoNote();
    }, delayMs);
  }

  function setPianoMode(enabled) {
    const next = Boolean(enabled);
    if (pianoActive === next) return;
    pianoActive = next;
    logCue('setPianoMode', { enabled: next });
    if (!next) {
      stopPianoLoop();
    } else if (screenActive && unlocked && prefs.scoreEnabled && !effectiveMuted() && !document.hidden) {
      playPianoNote();
      scheduleNextPianoNote();
    }
  }

  // ==================== 5. HEARTBEAT (指认阶段心跳加速) ====================
  function triggerSingleHeartbeat(intense = false, forceSfx = false) {
    const c = ensureContext();
    if (!c || effectiveMuted()) return;
    if (!forceSfx && !prefs.scoreEnabled) return;
    const dest = forceSfx ? sfxBus : scoreBus;
    if (!dest) return;
    const t = c.currentTime;
    const volScale = intense ? 0.52 : 0.34;
    // Lub (primary thump) + Dub (secondary thump 195ms later)
    [
      [0, 62, 30, volScale],
      [0.195, 52, 26, volScale * 0.72]
    ].forEach(([off, f0, f1, v]) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, t + off);
      osc.frequency.exponentialRampToValueAtTime(f1, t + off + 0.14);
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.linearRampToValueAtTime(v, t + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + off + 0.22);
      osc.connect(g);
      g.connect(dest);
      osc.start(t + off);
      osc.stop(t + off + 0.25);
    });
  }

  function stopHeartbeatLoop() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function startHeartbeatLoop() {
    stopHeartbeatLoop();
    if (!screenActive || heartbeatMode === 'off' || !prefs.scoreEnabled || effectiveMuted() || document.hidden) return;
    const fast = heartbeatMode === 'fast';
    triggerSingleHeartbeat(fast);
    heartbeatTimer = setInterval(() => {
      if (!screenActive || heartbeatMode === 'off' || !prefs.scoreEnabled || effectiveMuted() || document.hidden) {
        stopHeartbeatLoop();
        return;
      }
      triggerSingleHeartbeat(heartbeatMode === 'fast');
    }, fast ? 630 : 1040);
  }

  function setHeartbeatState(mode) {
    const normalized = mode === 'fast' || mode === 'slow' ? mode : 'off';
    if (heartbeatMode === normalized) return;
    heartbeatMode = normalized;
    logCue('setHeartbeatState', { mode: normalized });
    if (normalized === 'off') {
      stopHeartbeatLoop();
    } else if (screenActive && unlocked && prefs.scoreEnabled && !effectiveMuted() && !document.hidden) {
      startHeartbeatLoop();
    }
  }

  // ==================== 6. ACCUSATION COUNTDOWN TICK (指认倒计时滴答) ====================
  function playClockTick(urgent = false) {
    logCue('playClockTick', { urgent });
    if (!acquireSfxSlot('clockTick', 140, 140)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Crisp antique brass pocket-watch escapement click
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = urgent ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(urgent ? 1320 : 980, t);
    osc.frequency.exponentialRampToValueAtTime(urgent ? 680 : 520, t + 0.038);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(urgent ? 0.28 : 0.19, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.06);
    osc.connect(g);
    g.connect(sfxBus);
    sendToReverb(g, 0.16);
    osc.start(t);
    osc.stop(t + 0.075);

    synthFilteredNoise(sfxBus, t, {
      white: true,
      dur: 0.025,
      vol: urgent ? 0.18 : 0.11,
      filterType: 'highpass',
      freqStart: 3200,
      q: 1.5,
      attack: 0.002
    });
  }

  // ==================== 7. TRUTH REVEAL LOW BASS STRINGS (真相揭晓低音弦乐) ====================
  function playTruthRevealStrings(investigatorsWon = true) {
    logCue('playTruthRevealStrings', { investigatorsWon });
    if (!acquireSfxSlot('truthStrings', 250, 2600)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Dark bowed contrabass + cello swell
    const chord = investigatorsWon
      ? [73.42, 110.0, 146.83, 185.0] // D2 - A2 - D3 - F#3 somber dawn resolution
      : [73.42, 87.31, 103.83, 138.59]; // D2 - F2 - Ab2 - C#3 chilling noir dread

    chord.forEach((freq, idx) => {
      [-4, 4].forEach((detuneCents) => {
        const osc = c.createOscillator();
        const lp = c.createBiquadFilter();
        const g = c.createGain();
        osc.type = idx < 2 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        osc.detune.setValueAtTime(detuneCents, t);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(240, t);
        lp.frequency.linearRampToValueAtTime(investigatorsWon ? 760 : 540, t + 1.15);
        lp.frequency.exponentialRampToValueAtTime(260, t + 2.75);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.11 : 0.075, t + 0.65);
        g.gain.setValueAtTime(idx === 0 ? 0.1 : 0.068, t + 1.75);
        g.gain.exponentialRampToValueAtTime(0.0008, t + 2.95);
        osc.connect(lp);
        lp.connect(g);
        g.connect(sfxBus);
        sendToReverb(g, 0.72);
        osc.start(t);
        osc.stop(t + 3.05);
      });
    });
  }

  function playMarkClick(mark = 'suspect') {
    logCue('playMarkClick', { mark });
    if (!acquireSfxSlot('markClick', 40, 140)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    const freqMap = { suspect: 540, pending: 440, clear: 310, none: 260 };
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqMap[mark] || 420, t);
    osc.frequency.exponentialRampToValueAtTime((freqMap[mark] || 420) * 0.68, t + 0.055);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.075);
    osc.connect(g);
    g.connect(sfxBus);
    osc.start(t);
    osc.stop(t + 0.085);
    synthFilteredNoise(sfxBus, t, { white: true, dur: 0.03, vol: 0.12, filterType: 'bandpass', freqStart: 2400, q: 2.0, attack: 0.002 });
  }

  function playAccuseGavel() {
    logCue('playAccuseGavel');
    if (!acquireSfxSlot('accuseGavel', 120, 620)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.48, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
    osc.connect(g);
    g.connect(sfxBus);
    sendToReverb(g, 0.42);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  // ==================== LIFECYCLE, UNLOCK & MIXER API ====================
  function unlock() {
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
    if (!unlocked) {
      unlocked = true;
      try {
        // 1-sample silent buffer reliably unlocks iOS Safari / mobile Chrome Web Audio
        const silent = c.createBuffer(1, 1, c.sampleRate);
        const src = c.createBufferSource();
        src.buffer = silent;
        src.connect(c.destination);
        src.start(0);
      } catch (_) {}
    }
    syncBusGains();
    if (screenActive && !effectiveMuted() && !document.hidden) {
      if (prefs.rainEnabled) startRainAmbient();
      if (pianoActive && prefs.scoreEnabled) scheduleNextPianoNote();
      if (heartbeatMode !== 'off' && prefs.scoreEnabled) startHeartbeatLoop();
    }
  }

  function setActive(active) {
    const next = Boolean(active);
    if (screenActive === next) return;
    screenActive = next;
    if (!screenActive) {
      pianoActive = false;
      heartbeatMode = 'off';
      stopRainAmbient();
      stopPianoLoop();
      stopHeartbeatLoop();
      syncBusGains();
    } else {
      syncBusGains();
      if (unlocked && !effectiveMuted() && !document.hidden) {
        if (prefs.rainEnabled) startRainAmbient();
      }
    }
  }

  function updatePrefs(patch = {}) {
    if (typeof patch.rainEnabled === 'boolean') prefs.rainEnabled = patch.rainEnabled;
    if (typeof patch.rainVolume === 'number') prefs.rainVolume = Math.max(0, Math.min(1, patch.rainVolume));
    if (typeof patch.sfxEnabled === 'boolean') prefs.sfxEnabled = patch.sfxEnabled;
    if (typeof patch.sfxVolume === 'number') prefs.sfxVolume = Math.max(0, Math.min(1, patch.sfxVolume));
    if (typeof patch.scoreEnabled === 'boolean') prefs.scoreEnabled = patch.scoreEnabled;
    if (typeof patch.scoreVolume === 'number') prefs.scoreVolume = Math.max(0, Math.min(1, patch.scoreVolume));
    savePrefs(prefs);
    unlock();
    syncBusGains();
    if (!prefs.rainEnabled || effectiveMuted() || !screenActive || document.hidden) {
      stopRainAmbient();
    } else {
      startRainAmbient();
    }
    if (!prefs.scoreEnabled || effectiveMuted() || !screenActive || document.hidden) {
      stopPianoLoop();
      stopHeartbeatLoop();
    } else {
      if (pianoActive) scheduleNextPianoNote();
      if (heartbeatMode !== 'off') startHeartbeatLoop();
    }
    return getPrefs();
  }

  function getPrefs() {
    return {
      ...prefs,
      platformMuted: effectiveMuted(),
      unlocked,
      screenActive,
      pianoActive,
      heartbeatMode,
      contextState: ctx ? ctx.state : 'uninitialized'
    };
  }

  function audition(cueId) {
    unlock();
    switch (cueId) {
      case 'rain':
        playDistantThunder(sfxBus);
        break;
      case 'paper':
        playPaperFlip();
        break;
      case 'stamp':
        playPointerStamp();
        break;
      case 'piano':
        playPianoNote(null, true);
        break;
      case 'heartbeat':
        logCue('auditionHeartbeat');
        triggerSingleHeartbeat(true, true);
        break;
      case 'tick':
        playClockTick(true);
        break;
      case 'strings':
        playTruthRevealStrings(false);
        break;
      default:
        playMarkClick('suspect');
    }
  }

  // Passive first-gesture unlock & visibility / global mute listeners
  const onFirstGesture = () => {
    if (screenActive) unlock();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('touchstart', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
    window.addEventListener('platform:sound-toggle', () => {
      syncBusGains();
      if (effectiveMuted()) {
        stopRainAmbient();
        stopPianoLoop();
        stopHeartbeatLoop();
      } else if (screenActive && unlocked && !document.hidden) {
        if (prefs.rainEnabled) startRainAmbient();
        if (pianoActive && prefs.scoreEnabled) scheduleNextPianoNote();
        if (heartbeatMode !== 'off' && prefs.scoreEnabled) startHeartbeatLoop();
      }
    });
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      syncBusGains();
      if (document.hidden) {
        stopRainAmbient();
        stopPianoLoop();
        stopHeartbeatLoop();
      } else if (screenActive && unlocked && !effectiveMuted()) {
        if (prefs.rainEnabled) startRainAmbient();
        if (pianoActive && prefs.scoreEnabled) scheduleNextPianoNote();
        if (heartbeatMode !== 'off' && prefs.scoreEnabled) startHeartbeatLoop();
      }
    });
  }

  window.MidnightAudio = {
    unlock,
    setActive,
    setPianoMode,
    setHeartbeatState,
    getPrefs,
    updatePrefs,
    getCueHistory: () => cueHistory.slice(),
    clearCueHistory: () => {
      cueHistory.length = 0;
    },
    audition,
    playDistantThunder,
    playPaperFlip,
    playPointerStamp,
    playPianoNote,
    playClockTick,
    playTruthRevealStrings,
    playMarkClick,
    playAccuseGavel
  };
})();
