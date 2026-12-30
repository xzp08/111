// Original Procedural Guofeng Battlefield Audio Engine + Pre-generated Local MP3 Voice Pipeline for 《三国风云》
// Zero runtime browser speechSynthesis, zero online APIs, zero copyrighted assets, zero impact on other platform games.
(() => {
  'use strict';

  const PREF_KEY = 'tk_audio_prefs_v1';
  const Voices = typeof window !== 'undefined' ? window.ThreeKingdomsVoices || null : null;

  // Pentatonic D minor / Shang-Yu scale frequencies (Hz) for authentic dark Guofeng battlefield timbre
  const PENTA = {
    D2: 73.42,
    A2: 110.0,
    C3: 130.81,
    D3: 146.83,
    E3: 164.81,
    F3: 174.61,
    G3: 196.0,
    A3: 220.0,
    C4: 261.63,
    D4: 293.66,
    E4: 329.63,
    F4: 349.23,
    G4: 392.0,
    A4: 440.0,
    C5: 523.25,
    D5: 587.33,
    E5: 659.25,
    A5: 880.0
  };

  function loadPrefs() {
    const defaults = {
      bgmEnabled: true,
      bgmVolume: 0.45,
      sfxEnabled: true,
      sfxVolume: 0.72,
      voiceEnabled: true,
      voiceVolume: 0.85
    };
    try {
      const raw = localStorage.getItem(PREF_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        bgmEnabled: parsed.bgmEnabled !== false,
        bgmVolume: Math.max(0, Math.min(1, Number(parsed.bgmVolume ?? defaults.bgmVolume))),
        sfxEnabled: parsed.sfxEnabled !== false,
        sfxVolume: Math.max(0, Math.min(1, Number(parsed.sfxVolume ?? defaults.sfxVolume))),
        voiceEnabled: parsed.voiceEnabled !== false,
        voiceVolume: Math.max(0, Math.min(1, Number(parsed.voiceVolume ?? defaults.voiceVolume)))
      };
    } catch (_) {
      return defaults;
    }
  }

  function savePrefs(p) {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(p));
    } catch (_) {}
  }

  // ==================== ENGINE STATE ====================
  const prefs = loadPrefs();
  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let bgmGain = null;
  let bgmDuckGain = null;
  let sfxGain = null;
  let sfxDuckGain = null;
  let voiceBusGain = null;
  let hbGain = null;
  let reverbNode = null;
  let reverbGain = null;
  let noiseBuffer = null;

  let unlocked = false;
  let screenActive = false;
  let intenseMode = false;
  let bgmTimer = null;
  let bgmNextTime = 0;
  let bgmStep = 0;
  let windNode = null;
  let windGain = null;

  let heartbeatMode = 'off'; // 'off' | 'low' | 'dying'
  let hbTimer = null;

  let voiceDuckTimer = null;
  let activeVoiceSource = null;
  let activeVoicePriority = 0;
  let activeVoiceStartedAt = 0;
  let voicePlayToken = 0;
  const voiceBufferCache = new Map();
  const voicePendingFetch = new Map();
  const missingVoiceUrls = new Set();
  let voiceManifest = null; // { available: Set<string>, loaded: boolean }
  let voiceManifestPromise = null;

  let activeSfxCount = 0;
  const MAX_CONCURRENT_SFX = 10;
  const lastCueAt = new Map();
  const cueHistory = []; // Lightweight ring log for diagnostics / automated verification

  function isPlatformMuted() {
    return window.PlatformSFX && typeof window.PlatformSFX.isEnabled === 'function'
      ? !window.PlatformSFX.isEnabled()
      : false;
  }

  function effectiveMuted() {
    return isPlatformMuted();
  }

  function logCue(name, meta = {}) {
    cueHistory.push({ name, ts: Date.now(), muted: effectiveMuted(), ...meta });
    if (cueHistory.length > 80) cueHistory.shift();
  }

  // ==================== WEB AUDIO GRAPH INITIALIZATION ====================
  function createImpulseResponse(audioCtx, durationSec = 1.65, decay = 2.6) {
    const sr = audioCtx.sampleRate;
    const len = Math.floor(sr * durationSec);
    const buf = audioCtx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const env = Math.pow(1 - i / len, decay);
        // Subtle early reflections + diffuse stone-hall tail
        const early = i < sr * 0.04 ? (i % 347 === 0 ? 0.65 : 0.15) : 1;
        data[i] = (Math.random() * 2 - 1) * env * early;
      }
    }
    return buf;
  }

  function createNoiseBuffer(audioCtx) {
    const len = Math.floor(audioCtx.sampleRate * 2.5);
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    // Warm pink-ish battlefield noise
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    return buf;
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();

      // Master Limiter prevents clipping/distortion on overlapping battle SFX
      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -13;
      compressor.knee.value = 12;
      compressor.ratio.value = 12;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.16;

      masterGain = ctx.createGain();
      masterGain.gain.value = effectiveMuted() ? 0 : 1;

      bgmGain = ctx.createGain();
      bgmDuckGain = ctx.createGain();
      bgmDuckGain.gain.value = 1;

      sfxGain = ctx.createGain();
      sfxDuckGain = ctx.createGain();
      sfxDuckGain.gain.value = 1;

      voiceBusGain = ctx.createGain();
      hbGain = ctx.createGain();

      reverbNode = ctx.createConvolver();
      reverbNode.buffer = createImpulseResponse(ctx, 1.75, 2.7);
      reverbGain = ctx.createGain();
      reverbGain.gain.value = 0.34;

      noiseBuffer = createNoiseBuffer(ctx);

      bgmGain.connect(bgmDuckGain);
      bgmDuckGain.connect(compressor);

      sfxGain.connect(sfxDuckGain);
      sfxDuckGain.connect(compressor);

      reverbNode.connect(reverbGain);
      reverbGain.connect(compressor);

      voiceBusGain.connect(compressor);
      hbGain.connect(compressor);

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
    const setG = (node, val) => {
      if (!node) return;
      if (immediate) {
        node.gain.setValueAtTime(val, t);
      } else {
        node.gain.setTargetAtTime(val, t, 0.04);
      }
    };
    setG(masterGain, muted ? 0 : 1);
    setG(bgmGain, !muted && prefs.bgmEnabled && screenActive && !document.hidden ? prefs.bgmVolume * 0.65 : 0);
    setG(sfxGain, !muted && prefs.sfxEnabled ? prefs.sfxVolume : 0);
    setG(voiceBusGain, !muted && prefs.voiceEnabled ? prefs.voiceVolume : 0);
    setG(hbGain, !muted && prefs.sfxEnabled && screenActive && !document.hidden ? prefs.sfxVolume * 0.72 : 0);
  }

  // ==================== FIRST-INTERACTION UNLOCK (MOBILE SAFARI / CHROME) ====================
  function unlock() {
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    if (!unlocked) {
      unlocked = true;
      try {
        // Silent 1-sample buffer reliably unlocks iOS WebKit AudioContext
        const silent = c.createBuffer(1, 1, c.sampleRate);
        const src = c.createBufferSource();
        src.buffer = silent;
        src.connect(c.destination);
        src.start(0);
      } catch (_) {}
    }
    syncBusGains();
    if (screenActive && prefs.bgmEnabled && !effectiveMuted() && !document.hidden) {
      startBgmInternal();
    }
    if (screenActive && heartbeatMode !== 'off' && !effectiveMuted() && !document.hidden) {
      startHeartbeatInternal();
    }
  }

  if (typeof window !== 'undefined') {
    const onFirstGesture = () => {
      unlock();
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('touchstart', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });
    document.addEventListener('visibilitychange', () => {
      syncBusGains();
      if (document.hidden) {
        stopBgmTimerOnly();
        stopHeartbeatTimerOnly();
        stopActiveVoice();
      } else if (screenActive && unlocked && !effectiveMuted()) {
        if (prefs.bgmEnabled) startBgmInternal();
        if (heartbeatMode !== 'off') startHeartbeatInternal();
      }
    });
    window.addEventListener('platform:sound-toggle', () => {
      syncBusGains();
      if (effectiveMuted()) {
        stopBgmTimerOnly();
        stopHeartbeatTimerOnly();
        stopActiveVoice();
      } else if (screenActive && unlocked) {
        if (prefs.bgmEnabled) startBgmInternal();
        if (heartbeatMode !== 'off') startHeartbeatInternal();
      }
    });
  }

  // ==================== VOICE DUCKING & POLYPHONY THROTTLE ====================
  function releaseVoiceDuck() {
    if (voiceDuckTimer) {
      clearTimeout(voiceDuckTimer);
      voiceDuckTimer = null;
    }
    if (!ctx || !bgmDuckGain || !sfxDuckGain) return;
    const now = ctx.currentTime;
    bgmDuckGain.gain.cancelScheduledValues(now);
    sfxDuckGain.gain.cancelScheduledValues(now);
    bgmDuckGain.gain.setTargetAtTime(1.0, now, 0.24);
    sfxDuckGain.gain.setTargetAtTime(1.0, now, 0.18);
  }

  function duckForVoice(durationMs = 2100) {
    if (!ctx || !bgmDuckGain || !sfxDuckGain) return;
    const t = ctx.currentTime;
    bgmDuckGain.gain.cancelScheduledValues(t);
    sfxDuckGain.gain.cancelScheduledValues(t);
    // Voice takes priority: smoothly duck BGM to 24% and SFX to 60%
    bgmDuckGain.gain.setTargetAtTime(0.24, t, 0.04);
    sfxDuckGain.gain.setTargetAtTime(0.6, t, 0.04);

    if (voiceDuckTimer) clearTimeout(voiceDuckTimer);
    voiceDuckTimer = setTimeout(() => {
      voiceDuckTimer = null;
      releaseVoiceDuck();
    }, Math.max(700, Math.min(6000, durationMs)));
  }

  function stopActiveVoice() {
    voicePlayToken++;
    if (activeVoiceSource) {
      try {
        activeVoiceSource.onended = null;
        activeVoiceSource.stop();
      } catch (_) {}
      activeVoiceSource = null;
    }
    activeVoicePriority = 0;
    activeVoiceStartedAt = 0;
    releaseVoiceDuck();
  }

  function acquireSfxSlot(key, cooldownMs = 75, durationMs = 450) {
    if (effectiveMuted() || !prefs.sfxEnabled) return false;
    const now = performance.now();
    const prev = lastCueAt.get(key) || 0;
    if (now - prev < cooldownMs) return false;
    if (activeSfxCount >= MAX_CONCURRENT_SFX) return false;
    lastCueAt.set(key, now);
    activeSfxCount++;
    setTimeout(() => {
      activeSfxCount = Math.max(0, activeSfxCount - 1);
    }, durationMs);
    return true;
  }

  // ==================== LOW-LEVEL SYNTHESIS PRIMITIVES ====================
  function synthDrum(dest, time, { pitch = 112, endPitch = 38, dur = 0.42, vol = 0.55, click = 0.2, sendRev = 0.22 } = {}) {
    if (!ctx || !dest) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endPitch), time + dur * 0.72);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc.connect(gain);
    gain.connect(dest);
    if (sendRev > 0 && reverbNode) {
      const rs = ctx.createGain();
      rs.gain.value = sendRev;
      gain.connect(rs);
      rs.connect(reverbNode);
    }
    osc.start(time);
    osc.stop(time + dur + 0.03);

    // Drumstick skin impact transient
    if (click > 0 && noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 340;
      bp.Q.value = 1.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(vol * click, time);
      ng.gain.exponentialRampToValueAtTime(0.0008, time + 0.065);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(dest);
      src.start(time);
      src.stop(time + 0.08);
    }
  }

  function synthPluck(dest, time, freq, { dur = 0.9, vol = 0.16, bright = 2400, pipa = false, sendRev = 0.35 } = {}) {
    if (!ctx || !dest) return;
    // Layered triangle + sawtooth through resonant decaying lowpass gives realistic Guzheng / Pipa pluck!
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = pipa ? 'sawtooth' : 'triangle';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * (pipa ? 2.003 : 2.0), time);
    if (!pipa) {
      // Subtle expressive guzheng pitch bend on attack
      osc1.frequency.setValueAtTime(freq * 0.992, time);
      osc1.frequency.exponentialRampToValueAtTime(freq, time + 0.05);
    }

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = pipa ? 3.2 : 1.8;
    filter.frequency.setValueAtTime(bright, time);
    filter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.4), time + dur * 0.85);

    const g1 = ctx.createGain();
    const g2 = ctx.createGain();
    g1.gain.value = 0.78;
    g2.gain.value = pipa ? 0.36 : 0.22;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(filter);
    g2.connect(filter);
    filter.connect(env);
    env.connect(dest);

    if (sendRev > 0 && reverbNode) {
      const rs = ctx.createGain();
      rs.gain.value = sendRev;
      env.connect(rs);
      rs.connect(reverbNode);
    }
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.04);
    osc2.stop(time + dur + 0.04);
  }

  function synthHorn(dest, time, freq, { dur = 1.15, vol = 0.16, slideFrom = null, sendRev = 0.55 } = {}) {
    if (!ctx || !dest) return;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    const startF = slideFrom || freq * 0.94;
    osc1.frequency.setValueAtTime(startF, time);
    osc1.frequency.exponentialRampToValueAtTime(freq, time + Math.min(0.22, dur * 0.28));
    osc2.frequency.setValueAtTime(startF * 0.5, time);
    osc2.frequency.exponentialRampToValueAtTime(freq * 0.5, time + Math.min(0.22, dur * 0.28));

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2.4;
    lp.frequency.setValueAtTime(freq * 1.8, time);
    lp.frequency.linearRampToValueAtTime(freq * 4.2, time + dur * 0.35);
    lp.frequency.exponentialRampToValueAtTime(freq * 1.5, time + dur);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + Math.min(0.16, dur * 0.22));
    env.gain.setValueAtTime(vol * 0.88, time + dur * 0.68);
    env.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(env);
    env.connect(dest);
    if (sendRev > 0 && reverbNode) {
      const rs = ctx.createGain();
      rs.gain.value = sendRev;
      env.connect(rs);
      rs.connect(reverbNode);
    }
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.05);
    osc2.stop(time + dur + 0.05);
  }

  function synthFilteredNoise(dest, time, { dur = 0.25, vol = 0.25, filterType = 'bandpass', freqStart = 1800, freqEnd = 600, q = 1.6, attack = 0.015, sendRev = 0.2 } = {}) {
    if (!ctx || !dest || !noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = dur > 2.0;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), time);
    if (freqEnd && freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), time + dur);
    }

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + attack);
    env.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    src.connect(filter);
    filter.connect(env);
    env.connect(dest);
    if (sendRev > 0 && reverbNode) {
      const rs = ctx.createGain();
      rs.gain.value = sendRev;
      env.connect(rs);
      rs.connect(reverbNode);
    }
    const offset = Math.random() * 0.6;
    src.start(time, offset);
    src.stop(time + dur + 0.04);
  }

  function synthGong(dest, time, { base = 185, dur = 1.5, vol = 0.34, sendRev = 0.6 } = {}) {
    if (!ctx || !dest) return;
    // Inharmonic bronze partials create an authentic Chinese opera/battlefield brass gong!
    const ratios = [1.0, 1.41, 1.98, 2.74, 3.62, 4.91];
    ratios.forEach((r, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(base * r, time);
      osc.frequency.exponentialRampToValueAtTime(base * r * 0.985, time + dur);
      const g = ctx.createGain();
      const pv = vol / (i + 1.15);
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(pv, time + 0.012 + i * 0.006);
      g.gain.exponentialRampToValueAtTime(0.0007, time + dur * (1 - i * 0.1));
      osc.connect(g);
      g.connect(dest);
      if (sendRev > 0 && reverbNode && i < 3) {
        const rs = ctx.createGain();
        rs.gain.value = sendRev * 0.5;
        g.connect(rs);
        rs.connect(reverbNode);
      }
      osc.start(time);
      osc.stop(time + dur + 0.05);
    });
    synthFilteredNoise(dest, time, { dur: 0.18, vol: vol * 0.45, filterType: 'bandpass', freqStart: 2200, freqEnd: 900, q: 2.2, attack: 0.005, sendRev: 0.3 });
  }

  // ==================== 1. SEAMLESS GUOFENG BATTLEFIELD BGM (NORMAL + INTENSE LAYER) ====================
  // 16-step bar in solemn battlefield 4/4 (step = 0.31s => ~96 BPM, switches to frantic half-step fills in intense mode)
  const STEP_SEC = 0.31;
  const MELODY_BARS = [
    [PENTA.D4, 0, PENTA.F4, 0, PENTA.E4, 0, PENTA.D4, PENTA.C4, PENTA.A3, 0, 0, PENTA.C4, PENTA.D4, 0, 0, 0],
    [PENTA.A4, 0, PENTA.G4, 0, PENTA.F4, 0, PENTA.E4, PENTA.D4, PENTA.C4, 0, PENTA.D4, 0, PENTA.A3, 0, 0, 0],
    [PENTA.D4, 0, PENTA.E4, PENTA.F4, PENTA.A4, 0, PENTA.G4, 0, PENTA.F4, 0, PENTA.E4, PENTA.D4, PENTA.E4, 0, 0, 0],
    [PENTA.F4, 0, PENTA.E4, 0, PENTA.D4, 0, PENTA.C4, PENTA.A3, PENTA.D3, 0, PENTA.A3, 0, PENTA.D4, 0, 0, 0]
  ];
  const PIPA_ACCENTS = [0, 0, 0, PENTA.A4, 0, 0, PENTA.D5, 0, 0, PENTA.C5, 0, 0, 0, PENTA.A4, PENTA.G4, 0];

  function startWindBed() {
    if (!ctx || !bgmGain || !noiseBuffer || windNode) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 380;
      bp.Q.value = 2.8;

      // Gentle slow wind sweep LFO
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.11;
      lfoGain.gain.value = 170;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);

      const g = ctx.createGain();
      g.gain.value = 0.065;

      src.connect(bp);
      bp.connect(g);
      g.connect(bgmGain);
      src.start();
      lfo.start();
      windNode = { src, lfo };
      windGain = g;
    } catch (_) {}
  }

  function stopWindBed() {
    if (!windNode) return;
    try {
      windNode.src.stop();
      windNode.lfo.stop();
    } catch (_) {}
    windNode = null;
    windGain = null;
  }

  function scheduleBgmStep(stepIdx, time) {
    if (!ctx || !bgmGain) return;
    const bar = Math.floor(stepIdx / 16) % MELODY_BARS.length;
    const beat = stepIdx % 16;

    // A. Deep Battlefield War Drums (normal solemn pulse vs. intense double-time urgent drums!)
    if (beat === 0) {
      synthDrum(bgmGain, time, { pitch: 102, endPitch: 36, dur: 0.56, vol: intenseMode ? 0.52 : 0.36, click: 0.22, sendRev: 0.26 });
    } else if (beat === 8) {
      synthDrum(bgmGain, time, { pitch: 96, endPitch: 38, dur: 0.44, vol: intenseMode ? 0.42 : 0.24, click: 0.16, sendRev: 0.2 });
    } else if (beat === 14 && (bar % 2 === 1 || intenseMode)) {
      synthDrum(bgmGain, time, { pitch: 122, endPitch: 50, dur: 0.24, vol: intenseMode ? 0.34 : 0.18, click: 0.25, sendRev: 0.15 });
    }

    // Intense tension layer (Lord turn / Dying / Counter / Low HP): rapid urgent war-drum roll + rim clacks
    if (intenseMode) {
      if (beat % 2 === 0 && beat !== 0 && beat !== 8) {
        synthDrum(bgmGain, time, { pitch: 118, endPitch: 48, dur: 0.24, vol: 0.26, click: 0.28, sendRev: 0.14 });
      }
      if (beat % 4 === 3) {
        // Urgent 16th-note double war-drum flam
        synthDrum(bgmGain, time, { pitch: 130, endPitch: 58, dur: 0.16, vol: 0.22, click: 0.32, sendRev: 0.1 });
        synthDrum(bgmGain, time + STEP_SEC * 0.5, { pitch: 138, endPitch: 60, dur: 0.15, vol: 0.24, click: 0.35, sendRev: 0.1 });
      }
      if (beat === 0) {
        // Low ominous bowed drone chord on intense bars
        synthHorn(bgmGain, time, bar % 2 === 0 ? PENTA.D3 : PENTA.C3, { dur: STEP_SEC * 8, vol: 0.085, slideFrom: PENTA.D3 * 0.99, sendRev: 0.4 });
      }
    }

    // B. Guzheng (古筝) dark pentatonic theme
    const note = MELODY_BARS[bar][beat];
    if (note) {
      synthPluck(bgmGain, time, note, { dur: 1.25, vol: 0.135, bright: 2100, pipa: false, sendRev: 0.42 });
      // Subtle lower octave drone pluck on bar start
      if (beat === 0) {
        synthPluck(bgmGain, time + 0.025, note * 0.5, { dur: 1.8, vol: 0.11, bright: 1100, pipa: false, sendRev: 0.35 });
      }
    }

    // C. Pipa (琵琶) sharp ornamental accents (more active during intense layer!)
    const pipaNote = PIPA_ACCENTS[beat];
    if (pipaNote && (intenseMode || bar % 2 === 1)) {
      synthPluck(bgmGain, time, pipaNote, { dur: 0.42, vol: intenseMode ? 0.115 : 0.075, bright: 3200, pipa: true, sendRev: 0.28 });
      if (intenseMode) {
        synthPluck(bgmGain, time + STEP_SEC * 0.5, pipaNote, { dur: 0.3, vol: 0.085, bright: 3400, pipa: true, sendRev: 0.2 });
      }
    }

    // D. Distant Desolate Battlefield Horn (远处号角) every 4 bars
    if (bar === 0 && beat === 10) {
      synthHorn(bgmGain, time, PENTA.A3, { dur: 1.85, vol: 0.095, slideFrom: PENTA.G3, sendRev: 0.72 });
    } else if (bar === 2 && beat === 12) {
      synthHorn(bgmGain, time, PENTA.D4, { dur: 1.6, vol: 0.085, slideFrom: PENTA.C4, sendRev: 0.72 });
    }
  }

  function pumpBgm() {
    if (!ctx || !screenActive || !prefs.bgmEnabled || effectiveMuted() || document.hidden) return;
    while (bgmNextTime < ctx.currentTime + 0.22) {
      scheduleBgmStep(bgmStep, bgmNextTime);
      bgmNextTime += STEP_SEC;
      bgmStep = (bgmStep + 1) % 64;
    }
  }

  function startBgmInternal() {
    if (!ctx || !screenActive || !prefs.bgmEnabled || effectiveMuted() || document.hidden) return;
    startWindBed();
    syncBusGains();
    if (!bgmTimer) {
      bgmNextTime = ctx.currentTime + 0.06;
      pumpBgm();
      bgmTimer = setInterval(pumpBgm, 85);
    }
  }

  function stopBgmTimerOnly() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
    stopWindBed();
  }

  // ==================== 4b. LOW-HP / DYING CONTINUOUS HEARTBEAT ====================
  function triggerHeartbeatPulse() {
    if (!ctx || !hbGain || !screenActive || effectiveMuted() || !prefs.sfxEnabled || document.hidden) return;
    const t = ctx.currentTime + 0.02;
    const loud = heartbeatMode === 'dying' ? 0.54 : 0.34;
    // Lub (primary ventricular beat)
    synthDrum(hbGain, t, { pitch: 72, endPitch: 34, dur: 0.18, vol: loud, click: 0.04, sendRev: 0.08 });
    // Dub (secondary beat ~190ms later)
    synthDrum(hbGain, t + 0.19, { pitch: 62, endPitch: 30, dur: 0.16, vol: loud * 0.74, click: 0.03, sendRev: 0.06 });
  }

  function startHeartbeatInternal() {
    stopHeartbeatTimerOnly();
    if (!ctx || heartbeatMode === 'off' || !screenActive || effectiveMuted() || !prefs.sfxEnabled || document.hidden) return;
    triggerHeartbeatPulse();
    const intervalMs = heartbeatMode === 'dying' ? 620 : 880;
    hbTimer = setInterval(triggerHeartbeatPulse, intervalMs);
  }

  function stopHeartbeatTimerOnly() {
    if (hbTimer) {
      clearInterval(hbTimer);
      hbTimer = null;
    }
  }

  // ==================== 2. CARD & TRICK SFX ====================
  function playSlash() {
    logCue('playSlash');
    if (!acquireSfxSlot('slash', 80, 520)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // 1. Metallic unsheathe ring (刀剑出鞘)
    const unsheathe = c.createOscillator();
    const ug = c.createGain();
    unsheathe.type = 'sawtooth';
    unsheathe.frequency.setValueAtTime(1650, t);
    unsheathe.frequency.exponentialRampToValueAtTime(3400, t + 0.09);
    const uhp = c.createBiquadFilter();
    uhp.type = 'highpass';
    uhp.frequency.value = 1800;
    ug.gain.setValueAtTime(0.0001, t);
    ug.gain.linearRampToValueAtTime(0.16, t + 0.015);
    ug.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
    unsheathe.connect(uhp);
    uhp.connect(ug);
    ug.connect(sfxGain);
    unsheathe.start(t);
    unsheathe.stop(t + 0.16);
    // 2. Sweeping blade whoosh (破空斩击)
    synthFilteredNoise(sfxGain, t + 0.05, { dur: 0.24, vol: 0.48, filterType: 'bandpass', freqStart: 3600, freqEnd: 420, q: 1.5, attack: 0.012, sendRev: 0.28 });
    // 3. Heavy cleave impact thump
    synthDrum(sfxGain, t + 0.14, { pitch: 175, endPitch: 46, dur: 0.26, vol: 0.42, click: 0.4, sendRev: 0.25 });
  }

  function playDodge() {
    logCue('playDodge');
    if (!acquireSfxSlot('dodge', 80, 380)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Swift billowing silk cloak whoosh (衣袂破空)
    synthFilteredNoise(sfxGain, t, { dur: 0.24, vol: 0.38, filterType: 'bandpass', freqStart: 950, freqEnd: 3200, q: 2.2, attack: 0.02, sendRev: 0.32 });
    synthFilteredNoise(sfxGain, t + 0.07, { dur: 0.18, vol: 0.26, filterType: 'highpass', freqStart: 2400, freqEnd: 1100, q: 1.2, attack: 0.01, sendRev: 0.25 });
    synthPluck(sfxGain, t + 0.03, PENTA.E5, { dur: 0.22, vol: 0.08, bright: 3200, pipa: true, sendRev: 0.3 });
  }

  function playPeach() {
    logCue('playPeach');
    if (!acquireSfxSlot('peach', 100, 750)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // 1. Crisp juicy peach crunch (清脆咬桃)
    synthFilteredNoise(sfxGain, t, { dur: 0.075, vol: 0.34, filterType: 'bandpass', freqStart: 2800, freqEnd: 1500, q: 2.0, attack: 0.005, sendRev: 0.1 });
    synthFilteredNoise(sfxGain, t + 0.09, { dur: 0.065, vol: 0.24, filterType: 'bandpass', freqStart: 2400, freqEnd: 1300, q: 2.0, attack: 0.005, sendRev: 0.1 });
    // 2. Luminous jade healing chime cascade (回血铃音)
    [PENTA.A4, PENTA.C5, PENTA.E5, PENTA.A5].forEach((freq, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + 0.14 + i * 0.075);
      g.gain.setValueAtTime(0.0001, t + 0.14 + i * 0.075);
      g.gain.linearRampToValueAtTime(0.18 - i * 0.02, t + 0.155 + i * 0.075);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.65 + i * 0.08);
      osc.connect(g);
      g.connect(sfxGain);
      if (reverbNode) {
        const rs = c.createGain();
        rs.gain.value = 0.45;
        g.connect(rs);
        rs.connect(reverbNode);
      }
      osc.start(t + 0.14 + i * 0.075);
      osc.stop(t + 0.72 + i * 0.08);
    });
  }

  function playWine() {
    logCue('playWine');
    if (!acquireSfxSlot('wine', 100, 820)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // 1. Ceramic jar cork pop (酒坛开启)
    synthDrum(sfxGain, t, { pitch: 320, endPitch: 540, dur: 0.09, vol: 0.34, click: 0.3, sendRev: 0.15 });
    // 2. Glug-glug heroic gulp + pouring liquid (豪饮)
    [0.12, 0.26, 0.4].forEach((off, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220 + i * 38, t + off);
      osc.frequency.exponentialRampToValueAtTime(420 + i * 45, t + off + 0.085);
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.linearRampToValueAtTime(0.24, t + off + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.1);
      osc.connect(g);
      g.connect(sfxGain);
      osc.start(t + off);
      osc.stop(t + off + 0.12);
    });
    // 3. Fiery war-qi surge
    synthFilteredNoise(sfxGain, t + 0.44, { dur: 0.32, vol: 0.22, filterType: 'bandpass', freqStart: 520, freqEnd: 1400, q: 1.5, attack: 0.04, sendRev: 0.3 });
    synthDrum(sfxGain, t + 0.48, { pitch: 118, endPitch: 44, dur: 0.32, vol: 0.36, click: 0.15, sendRev: 0.25 });
  }

  function playFire() {
    logCue('playFire');
    if (!acquireSfxSlot('fire', 120, 950)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Blazing fire eruption + crackling embers (火攻火焰)
    synthFilteredNoise(sfxGain, t, { dur: 0.85, vol: 0.5, filterType: 'bandpass', freqStart: 280, freqEnd: 1100, q: 0.9, attack: 0.04, sendRev: 0.35 });
    synthDrum(sfxGain, t + 0.03, { pitch: 96, endPitch: 32, dur: 0.5, vol: 0.45, click: 0.25, sendRev: 0.3 });
    for (let i = 0; i < 6; i++) {
      synthFilteredNoise(sfxGain, t + 0.12 + i * 0.09, { dur: 0.045, vol: 0.22, filterType: 'highpass', freqStart: 3200 + i * 260, q: 2.0, attack: 0.004, sendRev: 0.15 });
    }
  }

  function playFlood() {
    logCue('playFlood');
    if (!acquireSfxSlot('flood', 120, 1050)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Surging tidal flood wave roar (水淹波浪)
    synthFilteredNoise(sfxGain, t, { dur: 1.0, vol: 0.52, filterType: 'lowpass', freqStart: 320, freqEnd: 1600, q: 1.4, attack: 0.18, sendRev: 0.45 });
    synthFilteredNoise(sfxGain, t + 0.32, { dur: 0.72, vol: 0.38, filterType: 'bandpass', freqStart: 1400, freqEnd: 260, q: 1.1, attack: 0.06, sendRev: 0.45 });
    synthDrum(sfxGain, t + 0.22, { pitch: 84, endPitch: 30, dur: 0.65, vol: 0.42, click: 0.12, sendRev: 0.35 });
  }

  function playArrows() {
    logCue('playArrows');
    if (!acquireSfxSlot('arrows', 120, 980)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Dense whistling arrow volley rain (万箭箭雨破空)
    for (let i = 0; i < 8; i++) {
      const off = i * 0.085;
      synthFilteredNoise(sfxGain, t + off, { dur: 0.18, vol: 0.28, filterType: 'bandpass', freqStart: 4200 - i * 160, freqEnd: 1100, q: 3.4, attack: 0.01, sendRev: 0.26 });
      if (i % 2 === 1) {
        synthDrum(sfxGain, t + off + 0.11, { pitch: 190, endPitch: 75, dur: 0.09, vol: 0.18, click: 0.4, sendRev: 0.12 });
      }
    }
  }

  function playDuel() {
    logCue('playDuel');
    if (!acquireSfxSlot('duel', 120, 820)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Crossed steel blades clashing twice + dramatic war drum (决斗双剑交击)
    [0, 0.24].forEach((off, idx) => {
      const base = idx === 0 ? 1420 : 1680;
      [1, 1.53, 2.27, 3.12].forEach((r, j) => {
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(base * r, t + off);
        osc.frequency.exponentialRampToValueAtTime(base * r * 0.96, t + off + 0.38);
        g.gain.setValueAtTime(0.0001, t + off);
        g.gain.linearRampToValueAtTime(0.18 / (j + 1), t + off + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0008, t + off + 0.42);
        osc.connect(g);
        g.connect(sfxGain);
        if (reverbNode && j < 2) {
          const rs = c.createGain();
          rs.gain.value = 0.4;
          g.connect(rs);
          rs.connect(reverbNode);
        }
        osc.start(t + off);
        osc.stop(t + off + 0.45);
      });
      synthFilteredNoise(sfxGain, t + off, { dur: 0.09, vol: 0.36, filterType: 'highpass', freqStart: 2800, q: 1.5, attack: 0.004, sendRev: 0.22 });
    });
    synthDrum(sfxGain, t + 0.24, { pitch: 132, endPitch: 44, dur: 0.38, vol: 0.44, click: 0.3, sendRev: 0.3 });
  }

  function playNullify() {
    logCue('playNullify');
    if (!acquireSfxSlot('nullify', 160, 1100)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Resonant dramatic battlefield bronze gong slam (无懈铜锣一响)
    synthGong(sfxGain, t, { base: 205, dur: 1.45, vol: 0.46, sendRev: 0.62 });
    synthDrum(sfxGain, t, { pitch: 118, endPitch: 38, dur: 0.4, vol: 0.4, click: 0.25, sendRev: 0.25 });
  }

  function playCounterWindowGong() {
    logCue('playCounterWindowGong');
    if (!acquireSfxSlot('counterGong', 220, 1150)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Authoritative war-court gong announcing the 6s Nullify window (无懈窗口出现铜锣声)
    synthGong(sfxGain, t, { base: 245, dur: 1.28, vol: 0.42, sendRev: 0.58 });
    synthDrum(sfxGain, t + 0.02, { pitch: 128, endPitch: 48, dur: 0.3, vol: 0.32, click: 0.25, sendRev: 0.22 });
  }

  function playEquip(cardType = 'weapon') {
    logCue('playEquip', { cardType });
    if (!acquireSfxSlot('equip', 90, 560)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Crisp metallic armor/weapon clank (装备金属铿锵)
    [820, 1340, 2120].forEach((freq, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t + i * 0.045);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, t + 0.35 + i * 0.045);
      g.gain.setValueAtTime(0.0001, t + i * 0.045);
      g.gain.linearRampToValueAtTime(0.18 - i * 0.03, t + 0.008 + i * 0.045);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.38 + i * 0.045);
      osc.connect(g);
      g.connect(sfxGain);
      if (reverbNode) {
        const rs = c.createGain();
        rs.gain.value = 0.32;
        g.connect(rs);
        rs.connect(reverbNode);
      }
      osc.start(t + i * 0.045);
      osc.stop(t + 0.42 + i * 0.045);
    });
    synthFilteredNoise(sfxGain, t, { dur: 0.09, vol: 0.3, filterType: 'bandpass', freqStart: 2600, freqEnd: 1400, q: 2.2, attack: 0.004, sendRev: 0.18 });
    // Subtle rhythmic hoofbeats for mounts
    if (cardType === 'courser' || cardType === 'guard') {
      synthDrum(sfxGain, t + 0.12, { pitch: 185, endPitch: 75, dur: 0.09, vol: 0.24, click: 0.4 });
      synthDrum(sfxGain, t + 0.21, { pitch: 170, endPitch: 68, dur: 0.09, vol: 0.22, click: 0.4 });
    }
  }

  function playJudge(cardType = '') {
    logCue('playJudge', { cardType });
    if (!acquireSfxSlot('judge', 100, 620)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Crisp card flip snap + solemn judgment war drum (判定翻牌+鼓点)
    synthFilteredNoise(sfxGain, t, { dur: 0.08, vol: 0.28, filterType: 'highpass', freqStart: 2200, q: 1.4, attack: 0.005, sendRev: 0.15 });
    synthDrum(sfxGain, t + 0.11, { pitch: 126, endPitch: 44, dur: 0.42, vol: 0.44, click: 0.3, sendRev: 0.32 });
    if (cardType === 'storm') {
      synthFilteredNoise(sfxGain, t + 0.16, { dur: 0.55, vol: 0.44, filterType: 'lowpass', freqStart: 1800, freqEnd: 140, q: 1.0, attack: 0.01, sendRev: 0.55 });
    }
  }

  function playTrickOther(cardType) {
    logCue('playTrick', { cardType });
    if (!acquireSfxSlot(`trick_${cardType}`, 90, 620)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    if (cardType === 'demolish') {
      // Cracking timber snap (断栈拆桥)
      synthFilteredNoise(sfxGain, t, { dur: 0.22, vol: 0.4, filterType: 'bandpass', freqStart: 1400, freqEnd: 420, q: 1.6, attack: 0.006, sendRev: 0.25 });
      synthDrum(sfxGain, t + 0.08, { pitch: 165, endPitch: 52, dur: 0.24, vol: 0.38, click: 0.45, sendRev: 0.2 });
    } else if (cardType === 'steal') {
      // Quick nimble cloth-rustle + jade clink (探囊顺手)
      synthFilteredNoise(sfxGain, t, { dur: 0.12, vol: 0.26, filterType: 'bandpass', freqStart: 2400, freqEnd: 1200, q: 2.0, attack: 0.008 });
      synthPluck(sfxGain, t + 0.08, PENTA.D5, { dur: 0.32, vol: 0.15, bright: 3200, pipa: true, sendRev: 0.3 });
    } else if (cardType === 'garden') {
      // Warm gentle guzheng pentatonic sweep (归春桃园)
      [PENTA.D4, PENTA.F4, PENTA.A4, PENTA.C5, PENTA.D5].forEach((freq, i) => {
        synthPluck(sfxGain, t + i * 0.07, freq, { dur: 0.9, vol: 0.15, bright: 2600, sendRev: 0.45 });
      });
    } else if (cardType === 'harvest') {
      // Granary bronze bell + joyful chord (开仓五谷)
      [PENTA.D4, PENTA.A4, PENTA.D5].forEach((freq, i) => {
        synthPluck(sfxGain, t + i * 0.08, freq, { dur: 0.75, vol: 0.16, bright: 2800, pipa: true, sendRev: 0.38 });
      });
    } else if (cardType === 'detain') {
      // Heavy bronze padlock clasp (困宴)
      synthDrum(sfxGain, t, { pitch: 150, endPitch: 58, dur: 0.22, vol: 0.34, click: 0.4 });
      synthGong(sfxGain, t + 0.06, { base: 290, dur: 0.55, vol: 0.2, sendRev: 0.35 });
    } else if (cardType === 'storm') {
      // Distant ominous thunder roll (雷驿)
      synthFilteredNoise(sfxGain, t, { dur: 0.65, vol: 0.38, filterType: 'lowpass', freqStart: 720, freqEnd: 120, q: 1.2, attack: 0.04, sendRev: 0.55 });
    } else if (cardType === 'borrow') {
      playSlash();
    } else {
      synthPluck(sfxGain, t, PENTA.A4, { dur: 0.45, vol: 0.16, bright: 2400, sendRev: 0.3 });
    }
  }

  function playCardByType(cardType) {
    if (!cardType) return;
    if (cardType === 'slash') return playSlash();
    if (cardType === 'dodge') return playDodge();
    if (cardType === 'peach') return playPeach();
    if (cardType === 'wine') return playWine();
    if (cardType === 'fire') return playFire();
    if (cardType === 'flood') return playFlood();
    if (cardType === 'arrows') return playArrows();
    if (cardType === 'duel') return playDuel();
    if (cardType === 'nullify') return playNullify();
    if (['twin', 'hook', 'breaker', 'pike', 'bow', 'scale', 'mirror', 'courser', 'guard'].includes(cardType)) {
      return playEquip(cardType);
    }
    return playTrickOther(cardType);
  }

  // ==================== 4. STATUS SFX (DAMAGE, DYING, DEATH, VICTORY, DEFEAT) ====================
  function playDamage(amount = 1) {
    logCue('playDamage', { amount });
    if (!acquireSfxSlot('damage', 90, 520)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Heavy body impact + synthesized low muffled grunt (掉血闷哼)
    synthDrum(sfxGain, t, { pitch: 108, endPitch: 34, dur: 0.32, vol: Math.min(0.6, 0.42 + amount * 0.08), click: 0.35, sendRev: 0.22 });
    const grunt = c.createOscillator();
    const form = c.createBiquadFilter();
    const gg = c.createGain();
    grunt.type = 'sawtooth';
    grunt.frequency.setValueAtTime(148, t + 0.02);
    grunt.frequency.exponentialRampToValueAtTime(84, t + 0.24);
    form.type = 'bandpass';
    form.frequency.setValueAtTime(420, t + 0.02);
    form.Q.value = 3.2;
    gg.gain.setValueAtTime(0.0001, t + 0.02);
    gg.gain.linearRampToValueAtTime(0.24, t + 0.055);
    gg.gain.exponentialRampToValueAtTime(0.0008, t + 0.26);
    grunt.connect(form);
    form.connect(gg);
    gg.connect(sfxGain);
    grunt.start(t + 0.02);
    grunt.stop(t + 0.28);
  }

  function playHeal() {
    logCue('playHeal');
    // Avoid doubling immediately on top of playPeach
    const lastPeach = lastCueAt.get('peach') || 0;
    if (performance.now() - lastPeach < 260) return;
    if (!acquireSfxSlot('heal', 110, 580)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    [PENTA.A4, PENTA.D5, PENTA.E5].forEach((freq, i) => {
      synthPluck(sfxGain, t + i * 0.07, freq, { dur: 0.65, vol: 0.16, bright: 3000, sendRev: 0.4 });
    });
  }

  function playDyingAlarm() {
    logCue('playDyingAlarm');
    if (!acquireSfxSlot('dyingAlarm', 300, 900)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Urgent three-beat battlefield alarm war drums + dark horn stab (濒死警报鼓)
    [0, 0.18, 0.36].forEach((off, i) => {
      synthDrum(sfxGain, t + off, { pitch: 118 + i * 10, endPitch: 36, dur: 0.34, vol: 0.52, click: 0.35, sendRev: 0.34 });
    });
    synthHorn(sfxGain, t + 0.1, PENTA.F3, { dur: 0.72, vol: 0.18, slideFrom: PENTA.E3, sendRev: 0.5 });
  }

  function playDyingTick(urgent = false) {
    logCue('playDyingTick', { urgent });
    if (!acquireSfxSlot('dyingTick', 150, 200)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Tense wooden-drum countdown tick for rescue prompt (求桃倒计时滴答)
    synthDrum(sfxGain, t, { pitch: urgent ? 240 : 185, endPitch: 95, dur: 0.11, vol: urgent ? 0.32 : 0.22, click: 0.45, sendRev: 0.15 });
  }

  function playDeathBell() {
    logCue('playDeathBell');
    if (!acquireSfxSlot('deathBell', 260, 1800)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Deep solemn temple funeral bell toll (死亡钟声)
    const partials = [1.0, 2.0, 2.41, 3.01, 4.18];
    const base = 130.8;
    partials.forEach((r, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * r, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.28 / (i + 1), t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0007, t + 2.1 - i * 0.26);
      osc.connect(g);
      g.connect(sfxGain);
      if (reverbNode && i < 3) {
        const rs = c.createGain();
        rs.gain.value = 0.62;
        g.connect(rs);
        rs.connect(reverbNode);
      }
      osc.start(t);
      osc.stop(t + 2.2);
    });
    synthDrum(sfxGain, t, { pitch: 94, endPitch: 32, dur: 0.65, vol: 0.42, click: 0.18, sendRev: 0.45 });
  }

  function playVictoryFanfare() {
    logCue('playVictoryFanfare');
    if (!acquireSfxSlot('gameover', 400, 2200)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Majestic triumph brass horns + victorious war drum cadence + golden gong (胜利凯旋号角)
    synthDrum(sfxGain, t, { pitch: 112, endPitch: 38, dur: 0.42, vol: 0.46, click: 0.3, sendRev: 0.3 });
    synthDrum(sfxGain, t + 0.22, { pitch: 120, endPitch: 42, dur: 0.3, vol: 0.38, click: 0.3, sendRev: 0.28 });
    synthDrum(sfxGain, t + 0.42, { pitch: 108, endPitch: 36, dur: 0.6, vol: 0.54, click: 0.35, sendRev: 0.4 });
    synthHorn(sfxGain, t + 0.04, PENTA.D4, { dur: 0.38, vol: 0.22, slideFrom: PENTA.C4, sendRev: 0.55 });
    synthHorn(sfxGain, t + 0.36, PENTA.F4, { dur: 0.35, vol: 0.23, slideFrom: PENTA.E4, sendRev: 0.55 });
    synthHorn(sfxGain, t + 0.66, PENTA.A4, { dur: 1.25, vol: 0.27, slideFrom: PENTA.G4, sendRev: 0.65 });
    synthHorn(sfxGain, t + 0.68, PENTA.D4, { dur: 1.2, vol: 0.18, slideFrom: PENTA.D4, sendRev: 0.55 });
    synthGong(sfxGain, t + 0.66, { base: 245, dur: 1.6, vol: 0.32, sendRev: 0.55 });
  }

  function playDefeatDirge() {
    logCue('playDefeatDirge');
    if (!acquireSfxSlot('gameover', 400, 2400)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Somber nasal reed Chinese Suona lament + slowing fading war drum (失败低沉唢呐/鼓衰)
    const suonaNotes = [
      { f: PENTA.A4, off: 0.05, dur: 0.45 },
      { f: PENTA.G4, off: 0.52, dur: 0.42 },
      { f: PENTA.F4, off: 0.96, dur: 0.48 },
      { f: PENTA.D4, off: 1.46, dur: 0.95 }
    ];
    suonaNotes.forEach(({ f, off, dur }) => {
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 0.985, t + off);
      osc.frequency.exponentialRampToValueAtTime(f, t + off + 0.08);
      // Expressive mournful vibrato on final sustained note
      if (dur > 0.7) {
        const vib = c.createOscillator();
        const vg = c.createGain();
        vib.frequency.value = 5.2;
        vg.gain.value = 4.5;
        vib.connect(vg);
        vg.connect(osc.frequency);
        vib.start(t + off + 0.15);
        vib.stop(t + off + dur);
      }
      // Nasal double-reed bandpass formant
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f * 2.1;
      bp.Q.value = 3.6;

      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t + off);
      g.gain.linearRampToValueAtTime(0.24, t + off + 0.07);
      g.gain.setValueAtTime(0.2, t + off + dur * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0008, t + off + dur);

      osc.connect(bp);
      bp.connect(g);
      g.connect(sfxGain);
      if (reverbNode) {
        const rs = c.createGain();
        rs.gain.value = 0.58;
        g.connect(rs);
        rs.connect(reverbNode);
      }
      osc.start(t + off);
      osc.stop(t + off + dur + 0.05);
    });
    // Fading, slowing low war drums (鼓衰)
    synthDrum(sfxGain, t + 0.04, { pitch: 96, endPitch: 34, dur: 0.52, vol: 0.42, click: 0.16, sendRev: 0.4 });
    synthDrum(sfxGain, t + 0.68, { pitch: 88, endPitch: 32, dur: 0.58, vol: 0.3, click: 0.12, sendRev: 0.45 });
    synthDrum(sfxGain, t + 1.48, { pitch: 78, endPitch: 28, dur: 0.75, vol: 0.2, click: 0.08, sendRev: 0.52 });
  }

  // ==================== 5. UI SFX ====================
  function uiWoodClick() {
    logCue('uiWoodClick');
    if (!acquireSfxSlot('uiClick', 45, 140)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Crisp solid rosewood plaque knock (按钮木牌敲击)
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.055);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.24, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.075);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(t);
    osc.stop(t + 0.09);
    synthFilteredNoise(sfxGain, t, { dur: 0.032, vol: 0.16, filterType: 'bandpass', freqStart: 1900, q: 2.4, attack: 0.003, sendRev: 0.08 });
  }

  function selectGeneralDrum() {
    logCue('selectGeneralDrum');
    if (!acquireSfxSlot('selectGen', 140, 680)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Commanding single war-drum strike + bronze shimmer (选将战鼓一击)
    synthDrum(sfxGain, t, { pitch: 118, endPitch: 34, dur: 0.62, vol: 0.56, click: 0.36, sendRev: 0.42 });
    synthPluck(sfxGain, t + 0.04, PENTA.D4, { dur: 0.7, vol: 0.14, bright: 2600, sendRev: 0.42 });
  }

  function turnStartHorn() {
    logCue('turnStartHorn');
    if (!acquireSfxSlot('turnHorn', 280, 900)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Noble battlefield war-horn turn cue (回合开始号角)
    synthHorn(sfxGain, t, PENTA.A3, { dur: 0.78, vol: 0.17, slideFrom: PENTA.G3, sendRev: 0.52 });
    synthDrum(sfxGain, t, { pitch: 108, endPitch: 42, dur: 0.32, vol: 0.28, click: 0.2, sendRev: 0.22 });
  }

  function myTurnCue() {
    logCue('myTurnCue');
    if (!acquireSfxSlot('myTurn', 280, 700)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Crisp bronze chime + double wood-drum alert (轮到自己提示音)
    synthPluck(sfxGain, t, PENTA.A4, { dur: 0.48, vol: 0.2, bright: 3200, pipa: true, sendRev: 0.38 });
    synthPluck(sfxGain, t + 0.11, PENTA.D5, { dur: 0.65, vol: 0.22, bright: 3600, pipa: false, sendRev: 0.44 });
    synthDrum(sfxGain, t + 0.1, { pitch: 138, endPitch: 52, dur: 0.24, vol: 0.3, click: 0.28, sendRev: 0.22 });
  }

  function countdownTick(urgent = false) {
    logCue('countdownTick', { urgent });
    if (!acquireSfxSlot('tick', 150, 140)) return;
    const c = ensureContext();
    if (!c) return;
    const t = c.currentTime;
    // Sharp wooden/bronze last-5s tick (倒计时最后 5 秒滴答)
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = urgent ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(urgent ? 1140 : 880, t);
    osc.frequency.exponentialRampToValueAtTime(urgent ? 720 : 620, t + 0.05);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(urgent ? 0.26 : 0.18, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.075);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(t);
    osc.stop(t + 0.09);
  }

  // ==================== 3. LOCAL PRE-GENERATED MP3 GENERAL VOICES (ZERO speechSynthesis) ====================
  function resolveVoice(generalId, actionKind = 'skill', seed = 0) {
    const catalog = Voices || (typeof window !== 'undefined' ? window.ThreeKingdomsVoices : null);
    if (!catalog || typeof catalog.resolveVoiceCue !== 'function') return null;
    return catalog.resolveVoiceCue(generalId, actionKind, seed);
  }

  function ensureVoiceManifest() {
    if (voiceManifest) return Promise.resolve(voiceManifest);
    if (voiceManifestPromise) return voiceManifestPromise;
    if (typeof fetch !== 'function') {
      voiceManifest = { loaded: false, available: null };
      return Promise.resolve(voiceManifest);
    }
    const base = (Voices || (typeof window !== 'undefined' ? window.ThreeKingdomsVoices : null))?.BASE_URL || '/audio/voices';
    voiceManifestPromise = fetch(`${base}/manifest.json`, { cache: 'no-cache' })
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.available)) {
          voiceManifest = {
            loaded: true,
            version: data.version || 1,
            available: new Set(data.available)
          };
        } else {
          voiceManifest = { loaded: false, version: 1, available: null };
        }
        return voiceManifest;
      })
      .catch(() => {
        voiceManifest = { loaded: false, available: null };
        return voiceManifest;
      })
      .finally(() => {
        voiceManifestPromise = null;
      });
    return voiceManifestPromise;
  }

  function isVoiceListedAvailable(cue, opts = {}) {
    if (opts.overrideUrl) return true;
    if (!voiceManifest || !voiceManifest.loaded || !voiceManifest.available) return true;
    if (!cue?.generalId || !cue?.actionKey) return false;
    return voiceManifest.available.has(`${cue.generalId}/${cue.actionKey}`);
  }

  async function loadVoiceBuffer(url) {
    if (!url || missingVoiceUrls.has(url)) return null;
    if (voiceBufferCache.has(url)) return voiceBufferCache.get(url);
    if (voicePendingFetch.has(url)) return voicePendingFetch.get(url);

    const c = ensureContext();
    if (!c || typeof fetch !== 'function') return null;

    const promise = (async () => {
      try {
        const res = await fetch(url, { cache: 'force-cache' });
        if (!res || !res.ok) {
          missingVoiceUrls.add(url);
          return null;
        }
        const arrayBuf = await res.arrayBuffer();
        if (!arrayBuf || arrayBuf.byteLength < 64) {
          missingVoiceUrls.add(url);
          return null;
        }
        const decoded = await c.decodeAudioData(arrayBuf.slice(0));
        if (!decoded) {
          missingVoiceUrls.add(url);
          return null;
        }
        // Cap in-memory cache cleanly (84 files max, keep up to 96)
        if (voiceBufferCache.size > 96) {
          const oldest = voiceBufferCache.keys().next().value;
          if (oldest) voiceBufferCache.delete(oldest);
        }
        voiceBufferCache.set(url, decoded);
        return decoded;
      } catch (_) {
        // Silent graceful degradation: never throw, never emit noisy errors, never fall back to speechSynthesis
        missingVoiceUrls.add(url);
        return null;
      } finally {
        voicePendingFetch.delete(url);
      }
    })();

    voicePendingFetch.set(url, promise);
    return promise;
  }

  function playDecodedVoiceBuffer(buffer, cue, myToken) {
    if (!buffer || !ctx || !voiceBusGain) return;
    if (myToken !== voicePlayToken) return;
    if (effectiveMuted() || !prefs.voiceEnabled || document.hidden) return;

    // Stop any previous active line cleanly so voices never overlap muddily
    if (activeVoiceSource) {
      try {
        activeVoiceSource.onended = null;
        activeVoiceSource.stop();
      } catch (_) {}
      activeVoiceSource = null;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    // Clean dry vocal bus + subtle battlefield stone-hall ambiance send
    src.connect(voiceBusGain);
    if (reverbNode) {
      const revSend = ctx.createGain();
      revSend.gain.value = cue.actionKey === 'death' ? 0.22 : 0.14;
      src.connect(revSend);
      revSend.connect(reverbNode);
    }

    const durMs = Math.max(700, Math.round((buffer.duration || 2.0) * 1000) + 180);
    duckForVoice(durMs);

    activeVoiceSource = src;
    activeVoicePriority = cue.priority || 1;
    activeVoiceStartedAt = performance.now();

    src.onended = () => {
      if (activeVoiceSource === src) {
        activeVoiceSource = null;
        activeVoicePriority = 0;
        activeVoiceStartedAt = 0;
        releaseVoiceDuck();
      }
    };

    try {
      src.start(0);
    } catch (_) {
      activeVoiceSource = null;
      releaseVoiceDuck();
    }
  }

  function playVoiceUrl(url, cue, opts = {}) {
    if (!url) return false;
    // Requirement 5: mobile first-gesture unlock guard — silently skip audio before first user gesture!
    if (!unlocked) {
      logCue('voiceSkipped', { reason: 'locked', url, generalId: cue?.generalId, actionKey: cue?.actionKey });
      return false;
    }
    if (effectiveMuted() || !prefs.voiceEnabled || (typeof document !== 'undefined' && document.hidden)) {
      logCue('voiceSkipped', { reason: 'muted', url, generalId: cue?.generalId, actionKey: cue?.actionKey });
      return false;
    }
    if (missingVoiceUrls.has(url)) {
      logCue('voiceMissing', { url, generalId: cue?.generalId, actionKey: cue?.actionKey });
      return false;
    }

    // Respect priority so a trailing slash/dodge never cuts off an active death/skill line
    const now = performance.now();
    const prio = cue?.priority || 1;
    if (!opts.force && activeVoiceSource && activeVoicePriority > prio && now - activeVoiceStartedAt < 2200) {
      logCue('voiceSkipped', { reason: 'lower_priority', url, generalId: cue?.generalId, actionKey: cue?.actionKey });
      return false;
    }

    const c = ensureContext();
    if (!c) return false;

    const myToken = ++voicePlayToken;
    const cached = voiceBufferCache.get(url);
    if (cached) {
      playDecodedVoiceBuffer(cached, cue || { priority: prio }, myToken);
      return true;
    }

    ensureVoiceManifest().then(() => {
      if (myToken !== voicePlayToken) return;
      if (!isVoiceListedAvailable(cue, opts)) {
        // Silent graceful degradation: skip unrecorded voice cleanly without firing 404 console spam
        logCue('voiceMissing', { url, generalId: cue?.generalId, actionKey: cue?.actionKey, viaManifest: true });
        return;
      }
      const fetchUrl =
        !opts.overrideUrl && voiceManifest?.version ? `${url}?v=${voiceManifest.version}` : url;
      loadVoiceBuffer(fetchUrl).then((buf) => {
        if (!buf) {
          logCue('voiceMissing', { url, generalId: cue?.generalId, actionKey: cue?.actionKey });
          return;
        }
        playDecodedVoiceBuffer(buf, cue || { priority: prio }, myToken);
      });
    });
    return true;
  }

  function speakGeneral(generalId, actionKind = 'skill', seed = 0, opts = {}) {
    const cue = resolveVoice(generalId, actionKind, seed);
    if (!cue) return null;

    const url = opts.overrideUrl || cue.url;
    logCue('speakGeneral', {
      generalId: cue.generalId,
      actionKey: cue.actionKey,
      actionKind: cue.actionKind,
      url,
      text: cue.text,
      unlocked,
      voiceEnabled: prefs.voiceEnabled
    });

    playVoiceUrl(url, cue, opts);
    return cue.text;
  }

  function auditionVoice(generalId, actionKey = 'slash') {
    unlock();
    const cue = resolveVoice(generalId || 'guanyu', actionKey, 0);
    if (!cue) return null;
    logCue('auditionVoice', {
      generalId: cue.generalId,
      actionKey: cue.actionKey,
      url: cue.url,
      text: cue.text
    });
    playVoiceUrl(cue.url, cue, { force: true });
    return cue;
  }

  function preloadGeneralVoices(generalId) {
    if (!unlocked || !generalId) return;
    const catalog = Voices || (typeof window !== 'undefined' ? window.ThreeKingdomsVoices : null);
    if (!catalog?.GENERALS?.[generalId]) return;
    ensureVoiceManifest().then(() => {
      ['slash', 'dodge', 'peach', 'skill_1'].forEach((k) => {
        if (!isVoiceListedAvailable({ generalId, actionKey: k })) return;
        const url = catalog.getVoiceUrl(generalId, k);
        if (!voiceBufferCache.has(url) && !missingVoiceUrls.has(url)) {
          loadVoiceBuffer(url);
        }
      });
    });
  }

  // ==================== PUBLIC LIFECYCLE & MIXER CONTROLS ====================
  function setActive(active) {
    const next = Boolean(active);
    if (screenActive === next) return;
    screenActive = next;
    if (!screenActive) {
      intenseMode = false;
      heartbeatMode = 'off';
      stopBgmTimerOnly();
      stopHeartbeatTimerOnly();
      stopActiveVoice();
      syncBusGains();
    } else {
      syncBusGains();
      if (unlocked && !effectiveMuted() && !document.hidden) {
        if (prefs.bgmEnabled) startBgmInternal();
        if (heartbeatMode !== 'off') startHeartbeatInternal();
      }
    }
  }

  function setBattleIntensity(isIntense) {
    const next = Boolean(isIntense);
    if (intenseMode === next) return;
    intenseMode = next;
    logCue('setBattleIntensity', { intense: next });
    if (windGain && ctx) {
      windGain.gain.setTargetAtTime(next ? 0.095 : 0.065, ctx.currentTime, 0.25);
    }
  }

  function setHeartbeatState(mode) {
    const normalized = mode === 'dying' || mode === 'low' ? mode : 'off';
    if (heartbeatMode === normalized) return;
    heartbeatMode = normalized;
    logCue('setHeartbeatState', { mode: normalized });
    if (normalized === 'off') {
      stopHeartbeatTimerOnly();
    } else if (screenActive && unlocked && !effectiveMuted() && !document.hidden) {
      startHeartbeatInternal();
    }
  }

  function updatePrefs(patch = {}) {
    if (typeof patch.bgmEnabled === 'boolean') prefs.bgmEnabled = patch.bgmEnabled;
    if (typeof patch.bgmVolume === 'number') prefs.bgmVolume = Math.max(0, Math.min(1, patch.bgmVolume));
    if (typeof patch.sfxEnabled === 'boolean') prefs.sfxEnabled = patch.sfxEnabled;
    if (typeof patch.sfxVolume === 'number') prefs.sfxVolume = Math.max(0, Math.min(1, patch.sfxVolume));
    if (typeof patch.voiceEnabled === 'boolean') prefs.voiceEnabled = patch.voiceEnabled;
    if (typeof patch.voiceVolume === 'number') prefs.voiceVolume = Math.max(0, Math.min(1, patch.voiceVolume));
    savePrefs(prefs);
    unlock();
    syncBusGains();
    if (!prefs.bgmEnabled || effectiveMuted()) {
      stopBgmTimerOnly();
    } else if (screenActive && !document.hidden) {
      startBgmInternal();
    }
    if (!prefs.sfxEnabled || effectiveMuted() || heartbeatMode === 'off') {
      stopHeartbeatTimerOnly();
    } else if (screenActive && !document.hidden) {
      startHeartbeatInternal();
    }
    if (!prefs.voiceEnabled || effectiveMuted()) {
      stopActiveVoice();
    }
    return getPrefs();
  }

  function getPrefs() {
    return {
      ...prefs,
      platformMuted: effectiveMuted(),
      unlocked,
      screenActive,
      intenseMode,
      heartbeatMode,
      contextState: ctx ? ctx.state : 'uninitialized'
    };
  }

  function audition(cueId, generalId = null) {
    unlock();
    const catalog = Voices || (typeof window !== 'undefined' ? window.ThreeKingdomsVoices : null);
    const validGen = generalId && catalog?.GENERALS?.[generalId] ? generalId : null;
    switch (cueId) {
      case 'slash':
        playSlash();
        return null;
      case 'dodge':
        playDodge();
        return null;
      case 'peach':
        playPeach();
        return null;
      case 'wine':
        playWine();
        return null;
      case 'fire':
        playFire();
        return null;
      case 'flood':
        playFlood();
        return null;
      case 'arrows':
        playArrows();
        return null;
      case 'duel':
        playDuel();
        return null;
      case 'nullify':
        playNullify();
        return null;
      case 'equip':
        playEquip('weapon');
        return null;
      case 'judge':
        playJudge('storm');
        return null;
      case 'damage':
        playDamage(1);
        return null;
      case 'dying':
        playDyingAlarm();
        return null;
      case 'death':
        playDeathBell();
        return speakGeneral(validGen || 'guanyu', 'death', 0, { force: true });
      case 'skill':
        return speakGeneral(validGen || 'zhugeliang', 'skill_1', 0, { force: true });
      case 'victory':
        playVictoryFanfare();
        return speakGeneral(validGen || 'liubei', 'victory', 0, { force: true });
      case 'defeat':
        playDefeatDirge();
        return null;
      default:
        uiWoodClick();
        return null;
    }
  }

  function getVoiceDiagnostics() {
    return {
      unlocked,
      cachedCount: voiceBufferCache.size,
      availableCount: voiceManifest?.loaded && voiceManifest.available ? voiceManifest.available.size : null,
      manifestLoaded: Boolean(voiceManifest?.loaded),
      missingUrls: [...missingVoiceUrls],
      activePlaying: Boolean(activeVoiceSource),
      usesSpeechSynthesis: false
    };
  }

  // Warm voice manifest passively once on load (tiny 200B JSON, zero audio decode)
  if (typeof window !== 'undefined') {
    ensureVoiceManifest();
  }

  window.ThreeKingdomsAudio = {
    get GENERAL_VOICES() {
      const catalog = Voices || (typeof window !== 'undefined' ? window.ThreeKingdomsVoices : null);
      return catalog ? catalog.GENERALS : {};
    },
    unlock,
    setActive,
    setBattleIntensity,
    setHeartbeatState,
    getPrefs,
    updatePrefs,
    getCueHistory: () => cueHistory.slice(),
    clearCueHistory: () => {
      cueHistory.length = 0;
    },
    getVoiceDiagnostics,
    preloadGeneralVoices,
    stopActiveVoice,
    audition,
    auditionVoice,
    // Card & Trick SFX
    playCardByType,
    playSlash,
    playDodge,
    playPeach,
    playWine,
    playFire,
    playFlood,
    playArrows,
    playDuel,
    playNullify,
    playCounterWindowGong,
    playEquip,
    playJudge,
    playTrickOther,
    // Status SFX
    playDamage,
    playHeal,
    playDyingAlarm,
    playDyingTick,
    playDeathBell,
    playVictoryFanfare,
    playDefeatDirge,
    // UI SFX
    uiWoodClick,
    selectGeneralDrum,
    turnStartHorn,
    myTurnCue,
    countdownTick,
    // Local MP3 Character Voices
    speakGeneral
  };
})();
