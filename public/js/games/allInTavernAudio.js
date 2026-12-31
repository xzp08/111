// Standalone Procedural Web Audio Sound Engine for 《全押酒馆》
// 100% original synthesized tavern cellar ambience (hearth crackle + warm cellar resonance)
// & 12 bespoke sound effects (deal, flip, chip clink, bet stack, all-in confirm, stop wood stamp,
// double shake, comeback heartbeat, bust shatter, 21 fanfare, payout coins, borrow coin bag).
// Strictly respects platform SFX/Music mute & Hall volume preferences; unlocks cleanly on mobile gesture.
(() => {
  'use strict';

  const PREF_KEY = 'tavern_audio_prefs_v1';

  function loadPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(PREF_KEY) || '{}');
      return {
        ambient: raw.ambient !== false
      };
    } catch (_) {
      return { ambient: true };
    }
  }

  function savePrefs(p) {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (_) {}
  }

  function readHallVolumes() {
    try {
      const raw = JSON.parse(localStorage.getItem('party_prefs') || '{}');
      const fxPct = typeof raw.sounds === 'number' ? raw.sounds : 50;
      const bgPct = typeof raw.volume === 'number' ? raw.volume : 35;
      const fxOn = raw.fx !== false;
      const musicOn = raw.music !== false;
      return {
        sfxGain: fxOn ? Math.max(0.15, Math.min(1, fxPct / 65)) : 0,
        ambGain: musicOn ? Math.max(0.08, Math.min(0.45, (bgPct / 100) * 0.45)) : 0
      };
    } catch (_) {
      return { sfxGain: 0.75, ambGain: 0.16 };
    }
  }

  const prefs = loadPrefs();
  let ctx = null;
  let noiseBuf = null;
  let ambRunning = false;
  let ambNodes = null;
  let crackleTimer = null;
  let lastTriggerAt = {};

  function getCtx() {
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function getNoiseBuffer(ac) {
    if (noiseBuf && noiseBuf.sampleRate === ac.sampleRate) return noiseBuf;
    const len = ac.sampleRate * 2;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    noiseBuf = buf;
    return buf;
  }

  function isMutedGlobally() {
    return Boolean(window.PlatformSFX && typeof window.PlatformSFX.isEnabled === 'function' && !window.PlatformSFX.isEnabled());
  }

  function canPlaySfx(tag, cooldownMs = 35) {
    if (isMutedGlobally()) return false;
    const { sfxGain } = readHallVolumes();
    if (sfxGain <= 0.01) return false;
    const now = performance.now();
    if (lastTriggerAt[tag] && now - lastTriggerAt[tag] < cooldownMs) return false;
    lastTriggerAt[tag] = now;
    return true;
  }

  function masterSfxVol() {
    return readHallVolumes().sfxGain;
  }

  function tone(ac, { type = 'sine', freq = 440, endFreq = null, start = 0, dur = 0.16, gain = 0.16, q = 1, filterFreq = null }) {
    const t0 = ac.currentTime + start;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    const v = Math.max(0.0001, gain * masterSfxVol());
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + Math.min(0.015, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (filterFreq) {
      const f = ac.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(filterFreq, t0);
      f.Q.setValueAtTime(q, t0);
      osc.connect(f);
      f.connect(g);
    } else {
      osc.connect(g);
    }
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst(ac, { start = 0, dur = 0.1, gain = 0.14, freq = 1200, filterType = 'bandpass', q = 1.4 }) {
    const t0 = ac.currentTime + start;
    const src = ac.createBufferSource();
    src.buffer = getNoiseBuffer(ac);
    const flt = ac.createBiquadFilter();
    flt.type = filterType;
    flt.frequency.setValueAtTime(freq, t0);
    flt.Q.setValueAtTime(q, t0);
    const g = ac.createGain();
    const v = Math.max(0.0001, gain * masterSfxVol());
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(v, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(ac.destination);
    src.start(t0, Math.random() * 1.2, dur + 0.03);
  }

  // ==================== COZY TAVERN CELLAR AMBIENT (HEARTH + SOFT CELLAR WARMTH) ====================
  function startAmbient() {
    if (ambRunning || !prefs.ambient || isMutedGlobally()) return;
    const { ambGain } = readHallVolumes();
    if (ambGain <= 0.01) return;
    const ac = getCtx();
    if (!ac) return;
    try {
      const src = ac.createBufferSource();
      src.buffer = getNoiseBuffer(ac);
      src.loop = true;

      const lowpass = ac.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.setValueAtTime(290, ac.currentTime);

      const master = ac.createGain();
      master.gain.setValueAtTime(0.0001, ac.currentTime);
      master.gain.linearRampToValueAtTime(ambGain * 0.24, ac.currentTime + 1.0);

      src.connect(lowpass);
      lowpass.connect(master);
      master.connect(ac.destination);
      src.start();
      ambNodes = { src, master };
      ambRunning = true;

      // Gentle fireplace crackle pops + occasional distant glass chime
      crackleTimer = setInterval(() => {
        if (!ambRunning || isMutedGlobally() || !prefs.ambient) return;
        const ac2 = getCtx();
        if (!ac2 || ac2.state !== 'running') return;
        if (Math.random() < 0.65) {
          noiseBurst(ac2, { dur: 0.025 + Math.random() * 0.03, gain: 0.035, freq: 1800 + Math.random() * 2400, q: 3.2 });
        }
        if (Math.random() < 0.12) {
          tone(ac2, { type: 'sine', freq: 1420 + Math.random() * 320, dur: 0.12, gain: 0.016 });
        }
      }, 950);
    } catch (_) {}
  }

  function stopAmbient() {
    ambRunning = false;
    if (crackleTimer) {
      clearInterval(crackleTimer);
      crackleTimer = null;
    }
    if (ambNodes) {
      try {
        ambNodes.src.stop();
        ambNodes.master.disconnect();
      } catch (_) {}
      ambNodes = null;
    }
  }

  function syncAmbient(isGameVisible) {
    if (isGameVisible && prefs.ambient && !isMutedGlobally()) startAmbient();
    else stopAmbient();
  }

  function toggleAmbient(isGameVisible = true) {
    prefs.ambient = !prefs.ambient;
    savePrefs(prefs);
    syncAmbient(isGameVisible);
    return prefs.ambient;
  }

  // ==================== 12 BESPOKE TAVERN SFX ====================
  function dealCard() {
    if (!canPlaySfx('deal', 50)) return;
    const ac = getCtx(); if (!ac) return;
    noiseBurst(ac, { dur: 0.09, gain: 0.16, freq: 1900, filterType: 'bandpass', q: 1.2 });
    tone(ac, { type: 'triangle', freq: 240, endFreq: 130, dur: 0.07, gain: 0.08 });
  }

  function flipCard() {
    if (!canPlaySfx('flip', 50)) return;
    const ac = getCtx(); if (!ac) return;
    noiseBurst(ac, { dur: 0.065, gain: 0.18, freq: 2600, q: 1.5 });
    tone(ac, { type: 'triangle', freq: 520, endFreq: 760, start: 0.02, dur: 0.08, gain: 0.11 });
  }

  function chipClink() {
    if (!canPlaySfx('clink', 30)) return;
    const ac = getCtx(); if (!ac) return;
    const base = 2450 + Math.random() * 340;
    tone(ac, { type: 'sine', freq: base, dur: 0.07, gain: 0.13 });
    tone(ac, { type: 'triangle', freq: base * 1.48, start: 0.015, dur: 0.06, gain: 0.09 });
  }

  function betStack() {
    if (!canPlaySfx('bet', 60)) return;
    const ac = getCtx(); if (!ac) return;
    [0, 0.045, 0.095].forEach((d, i) => {
      tone(ac, { type: 'sine', freq: 2100 + i * 260, start: d, dur: 0.08, gain: 0.12 });
      tone(ac, { type: 'triangle', freq: 180 + i * 20, start: d, dur: 0.06, gain: 0.09 });
    });
  }

  function allInConfirm() {
    if (!canPlaySfx('allin', 150)) return;
    const ac = getCtx(); if (!ac) return;
    // Heavy clay stack slam + warm tavern brass triad
    tone(ac, { type: 'triangle', freq: 140, endFreq: 68, dur: 0.24, gain: 0.24 });
    noiseBurst(ac, { dur: 0.11, gain: 0.16, freq: 1100, q: 1.1 });
    [293.66, 369.99, 440, 587.33].forEach((f, i) => {
      tone(ac, { type: 'sawtooth', freq: f, start: 0.05 + i * 0.045, dur: 0.32, gain: 0.09, filterFreq: 1400, q: 1.2 });
    });
  }

  function stopPlaque() {
    if (!canPlaySfx('stop', 80)) return;
    const ac = getCtx(); if (!ac) return;
    // Solid oak wood stamp slam on green felt
    tone(ac, { type: 'triangle', freq: 195, endFreq: 74, dur: 0.13, gain: 0.26 });
    noiseBurst(ac, { dur: 0.06, gain: 0.17, freq: 620, filterType: 'lowpass', q: 0.8 });
    tone(ac, { type: 'sine', freq: 523.25, start: 0.06, dur: 0.14, gain: 0.11 });
  }

  function doubleShake() {
    if (!canPlaySfx('double', 120)) return;
    const ac = getCtx(); if (!ac) return;
    tone(ac, { type: 'sawtooth', freq: 110, endFreq: 165, dur: 0.28, gain: 0.14, filterFreq: 480, q: 1.5 });
    [330, 440, 659.25].forEach((f, i) => {
      tone(ac, { type: 'triangle', freq: f, start: 0.06 + i * 0.05, dur: 0.22, gain: 0.12 });
    });
  }

  function comebackHeartbeat() {
    if (!canPlaySfx('hb', 220)) return;
    const ac = getCtx(); if (!ac) return;
    // Suspenseful slow-motion lub-dub heartbeat
    tone(ac, { type: 'sine', freq: 78, endFreq: 42, start: 0, dur: 0.16, gain: 0.28 });
    tone(ac, { type: 'sine', freq: 66, endFreq: 38, start: 0.2, dur: 0.19, gain: 0.22 });
    tone(ac, { type: 'sine', freq: 82, endFreq: 44, start: 0.56, dur: 0.16, gain: 0.26 });
    tone(ac, { type: 'sine', freq: 68, endFreq: 38, start: 0.76, dur: 0.2, gain: 0.2 });
  }

  function bustCrash() {
    if (!canPlaySfx('bust', 160)) return;
    const ac = getCtx(); if (!ac) return;
    noiseBurst(ac, { dur: 0.22, gain: 0.22, freq: 1600, q: 0.9 });
    tone(ac, { type: 'sawtooth', freq: 240, endFreq: 72, dur: 0.36, gain: 0.18, filterFreq: 680 });
    tone(ac, { type: 'triangle', freq: 185, endFreq: 55, start: 0.08, dur: 0.34, gain: 0.17 });
  }

  function jackpot21() {
    if (!canPlaySfx('jackpot', 200)) return;
    const ac = getCtx(); if (!ac) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      tone(ac, { type: 'triangle', freq: f, start: i * 0.075, dur: 0.34, gain: 0.16 });
      tone(ac, { type: 'sine', freq: f * 2, start: i * 0.075 + 0.02, dur: 0.22, gain: 0.06 });
    });
    // Warm tavern applause / cheer burst
    noiseBurst(ac, { start: 0.15, dur: 0.45, gain: 0.1, freq: 1450, filterType: 'bandpass', q: 0.7 });
  }

  function payoutCoins() {
    if (!canPlaySfx('coins', 120)) return;
    const ac = getCtx(); if (!ac) return;
    for (let i = 0; i < 6; i++) {
      tone(ac, {
        type: 'sine',
        freq: 2200 + i * 240 + Math.random() * 140,
        start: i * 0.055,
        dur: 0.11,
        gain: 0.11
      });
    }
  }

  function borrowPouch() {
    if (!canPlaySfx('borrow', 120)) return;
    const ac = getCtx(); if (!ac) return;
    tone(ac, { type: 'triangle', freq: 135, endFreq: 68, dur: 0.16, gain: 0.22 });
    [0.05, 0.11, 0.17].forEach((d, i) => {
      tone(ac, { type: 'sine', freq: 1980 + i * 280, start: d, dur: 0.09, gain: 0.1 });
    });
  }

  function unlock() {
    getCtx();
  }

  window.AllInTavernAudio = {
    unlock,
    isAmbientEnabled: () => prefs.ambient,
    toggleAmbient,
    syncAmbient,
    stopAmbient,
    dealCard,
    flipCard,
    chipClink,
    betStack,
    allInConfirm,
    stopPlaque,
    doubleShake,
    comebackHeartbeat,
    bustCrash,
    jackpot21,
    payoutCoins,
    borrowPouch
  };
})();
