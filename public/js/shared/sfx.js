(() => {
  const SFX_KEY = 'platform_sfx_enabled_v1';
  let soundEnabled = true;
  try {
    const saved = localStorage.getItem(SFX_KEY) ?? localStorage.getItem('bombcat_sfx_enabled_v1');
    if (saved === '0') soundEnabled = false;
  } catch (_) {}

  let audioCtx = null;
  function getAudioCtx() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = 'sine', volume = 0.12, delay = 0, slideTo = null) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    } catch (_) {}
  }

  function playNoiseBurst(duration, volume = 0.16, delay = 0, filterFreq = 800) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      const sampleRate = ctx.sampleRate;
      const length = Math.floor(sampleRate * duration);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.45));
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = filterFreq;
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(ctx.currentTime + delay);
    } catch (_) {}
  }

  // Only cellar cues use the menu's stored effects level. The platform's
  // in-room mute switch always takes precedence. Default level is 50/100.
  function cellarCue(play) {
    return () => {
      if (!soundEnabled) return;
      let level = 1;
      try {
        const prefs = JSON.parse(localStorage.getItem('party_prefs'));
        if (prefs?.fx === false) return;
        if (Number.isFinite(prefs?.sounds)) level = Math.min(100, prefs.sounds) / 50;
      } catch (_) {}
      if (level > 0) play(level);
    };
  }

  window.PlatformSFX = {
    isEnabled() {
      return soundEnabled;
    },
    toggle() {
      soundEnabled = !soundEnabled;
      try {
        localStorage.setItem(SFX_KEY, soundEnabled ? '1' : '0');
      } catch (_) {}
      try {
        window.dispatchEvent(new CustomEvent('platform:sound-toggle', { detail: { enabled: soundEnabled } }));
      } catch (_) {}
      if (soundEnabled) this.emote();
      return soundEnabled;
    },
    deal() {
      playNoiseBurst(0.06, 0.08, 0, 1800);
      playTone(420, 0.05, 'triangle', 0.07, 0);
    },
    playCard() {
      playNoiseBurst(0.07, 0.09, 0, 1600);
      playTone(480, 0.08, 'triangle', 0.12, 0, 660);
    },
    drawCard() {
      playNoiseBurst(0.06, 0.08, 0, 2000);
      playTone(540, 0.08, 'sine', 0.1, 0.02, 720);
    },
    nopeSlam() {
      playNoiseBurst(0.22, 0.24, 0, 320);
      playTone(135, 0.24, 'triangle', 0.26, 0, 42);
      playTone(310, 0.16, 'sawtooth', 0.12, 0.02, 180);
    },
    attack() {
      playTone(720, 0.09, 'square', 0.1, 0, 520);
      playTone(980, 0.13, 'square', 0.11, 0.08, 660);
    },
    bomb() {
      playNoiseBurst(0.65, 0.3, 0, 420);
      playTone(150, 0.45, 'sawtooth', 0.22, 0, 36);
      playTone(92, 0.55, 'square', 0.18, 0.08, 30);
    },
    defuseRelief() {
      playNoiseBurst(0.07, 0.16, 0, 3400);
      playTone(900, 0.05, 'square', 0.08, 0.02, 420);
      playTone(523, 0.16, 'sine', 0.12, 0.15, 659);
      playTone(659, 0.22, 'triangle', 0.13, 0.26, 784);
      playNoiseBurst(0.32, 0.07, 0.28, 900);
    },
    voteCast() {
      playTone(580, 0.07, 'triangle', 0.1, 0, 720);
    },
    questSuccess() {
      playTone(523, 0.12, 'triangle', 0.13, 0);
      playTone(659, 0.14, 'triangle', 0.13, 0.1);
      playTone(784, 0.22, 'triangle', 0.15, 0.2);
    },
    questFail() {
      playTone(260, 0.18, 'sawtooth', 0.14, 0, 180);
      playTone(185, 0.28, 'sawtooth', 0.16, 0.16, 110);
    },
    emote() {
      playTone(680, 0.06, 'sine', 0.08, 0);
      playTone(880, 0.07, 'sine', 0.08, 0.05);
    },
    tick(urgentLow = false) {
      playTone(urgentLow ? 1050 : 840, 0.045, 'sine', 0.08, 0);
    },
    win() {
      playTone(523, 0.13, 'triangle', 0.14, 0);
      playTone(659, 0.13, 'triangle', 0.14, 0.11);
      playTone(784, 0.13, 'triangle', 0.14, 0.22);
      playTone(1046, 0.3, 'triangle', 0.16, 0.33);
    },
    doorOpen() {
      // Low heavy wooden/stone creak + soft warm chime
      playNoiseBurst(0.28, 0.14, 0, 420);
      playTone(145, 0.26, 'sawtooth', 0.08, 0, 98);
      playTone(220, 0.22, 'triangle', 0.07, 0.06, 175);
      playTone(392, 0.18, 'sine', 0.06, 0.18, 523);
    },
    cardFlip() {
      // Crisp parchment rustle
      playNoiseBurst(0.09, 0.13, 0, 2400);
      playTone(620, 0.06, 'triangle', 0.07, 0.01, 440);
    },
    shieldReveal() {
      // Metallic shield clank reveal
      playNoiseBurst(0.11, 0.15, 0, 1400);
      playTone(310, 0.16, 'triangle', 0.14, 0, 220);
      playTone(520, 0.14, 'square', 0.06, 0.03, 410);
      playTone(740, 0.12, 'sine', 0.06, 0.06, 620);
    },
    waxSeal() {
      // Heavy muffled thud pressing warm wax seal
      playNoiseBurst(0.12, 0.18, 0, 520);
      playTone(125, 0.18, 'sine', 0.2, 0, 58);
      playTone(290, 0.08, 'triangle', 0.07, 0.05, 190);
    },
    daggerDrop() {
      // Sharp blade whoosh + resonant steel strike
      playNoiseBurst(0.16, 0.22, 0, 3800);
      playTone(1180, 0.14, 'sawtooth', 0.08, 0, 340);
      playNoiseBurst(0.18, 0.26, 0.14, 720);
      playTone(165, 0.34, 'triangle', 0.22, 0.14, 52);
    },
    alertWarn() {
      playTone(760, 0.09, 'square', 0.11, 0, 880);
      playTone(760, 0.09, 'square', 0.11, 0.12, 880);
    },
    shieldBlock() {
      playNoiseBurst(0.14, 0.18, 0, 1900);
      playTone(440, 0.18, 'triangle', 0.16, 0, 880);
      playTone(660, 0.24, 'sine', 0.14, 0.06, 990);
    },
    coinFlip() {
      playTone(1320, 0.06, 'sine', 0.1, 0, 1760);
      playTone(1540, 0.06, 'sine', 0.09, 0.09, 2090);
      playTone(1760, 0.16, 'triangle', 0.12, 0.18, 1320);
    },
    diceRoll() {
      playNoiseBurst(0.06, 0.12, 0, 2200);
      playTone(340, 0.04, 'triangle', 0.09, 0, 480);
      playNoiseBurst(0.05, 0.1, 0.07, 2500);
      playTone(460, 0.04, 'triangle', 0.09, 0.07, 620);
      playTone(680, 0.08, 'triangle', 0.12, 0.14, 520);
    },
    abilityPop() {
      playTone(520, 0.08, 'triangle', 0.13, 0, 780);
      playTone(780, 0.14, 'sine', 0.12, 0.07, 1040);
    },
    footstep() {
      playNoiseBurst(0.035, 0.055, 0, 620);
      playTone(150, 0.03, 'triangle', 0.04, 0, 95);
    },
    starDing() {
      playTone(880, 0.09, 'sine', 0.12, 0, 1175);
      playTone(1318, 0.16, 'triangle', 0.11, 0.06, 1760);
    },
    tripBonk() {
      playNoiseBurst(0.11, 0.16, 0, 480);
      playTone(260, 0.14, 'sawtooth', 0.13, 0, 95);
      playTone(520, 0.08, 'sine', 0.07, 0.12, 420);
    },
    portalWarp() {
      playTone(280, 0.18, 'sine', 0.12, 0, 960);
      playTone(960, 0.18, 'triangle', 0.11, 0.14, 420);
    },
    crowdCheer() {
      playNoiseBurst(0.55, 0.16, 0, 1400);
      playNoiseBurst(0.5, 0.14, 0.18, 1900);
      playTone(523, 0.12, 'triangle', 0.14, 0);
      playTone(659, 0.12, 'triangle', 0.14, 0.09);
      playTone(784, 0.14, 'triangle', 0.15, 0.18);
      playTone(1046, 0.28, 'triangle', 0.17, 0.28);
    },
    bellRing() {
      // Crisp bright metallic golden service bell chime
      playNoiseBurst(0.03, 0.12, 0, 4200);
      playTone(1175, 0.55, 'sine', 0.16, 0);
      playTone(2349, 0.42, 'sine', 0.1, 0);
      playTone(3520, 0.24, 'triangle', 0.05, 0);
    },
    bellCorrect() {
      // Shimmering golden success chord after crisp bell
      this.bellRing();
      playTone(659, 0.14, 'triangle', 0.12, 0.06);
      playTone(880, 0.16, 'triangle', 0.13, 0.13);
      playTone(1318, 0.3, 'sine', 0.14, 0.2);
    },
    bellDull() {
      // Muted dull thud when slapping incorrectly
      playNoiseBurst(0.14, 0.2, 0, 340);
      playTone(172, 0.22, 'sawtooth', 0.14, 0, 118);
      playTone(148, 0.24, 'triangle', 0.15, 0.02, 92);
    },
    cardFlipCrisp() {
      playNoiseBurst(0.055, 0.11, 0, 2600);
      playTone(520, 0.055, 'triangle', 0.09, 0, 740);
    },
    penaltyFly() {
      playNoiseBurst(0.06, 0.08, 0, 1500);
      playTone(360, 0.09, 'sine', 0.09, 0, 220);
    },
    barrelThud() {
      // Heavy hollow oak barrel thud landing onto wooden rack
      playNoiseBurst(0.11, 0.19, 0, 420);
      playTone(138, 0.16, 'triangle', 0.2, 0, 68);
      playTone(235, 0.08, 'sine', 0.09, 0.02, 160);
    },
    barrelTumble() {
      // Cascading row of wooden barrels rolling/tumbling off the rack
      playNoiseBurst(0.18, 0.22, 0, 480);
      playTone(160, 0.14, 'triangle', 0.18, 0, 82);
      playNoiseBurst(0.16, 0.2, 0.11, 560);
      playTone(132, 0.16, 'sawtooth', 0.12, 0.11, 64);
      playNoiseBurst(0.2, 0.18, 0.23, 390);
      playTone(104, 0.22, 'triangle', 0.16, 0.23, 52);
    },
    barrelSelect: cellarCue(v => {
      // Fingertip tapping a small wooden tile.
      playNoiseBurst(0.026, 0.038 * v, 0, 2250);
      playTone(585, 0.052, 'triangle', 0.046 * v, 0, 380);
      playTone(920, 0.032, 'sine', 0.018 * v);
    }),
    barrelSubmit: cellarCue(v => {
      // Tile down, then a short latch click.
      playNoiseBurst(0.07, 0.065 * v, 0, 840);
      playTone(275, 0.10, 'triangle', 0.065 * v, 0, 149);
      playTone(780, 0.046, 'sine', 0.038 * v, 0.06, 550);
    }),
    barrelReveal: cellarCue(v => {
      // One group flip, irrespective of player count.
      playNoiseBurst(0.11, 0.047 * v, 0, 1600);
      playNoiseBurst(0.086, 0.055 * v, 0.046, 3500);
      playTone(400, 0.076, 'triangle', 0.047 * v, 0.094, 235);
    }),
    barrelLand: cellarCue(v => {
      // Hollow oak impact with a short metallic hoop resonance.
      playNoiseBurst(0.088, 0.072 * v, 0, 810);
      playTone(185, 0.15, 'triangle', 0.084 * v, 0, 95);
      playTone(337, 0.12, 'sine', 0.04 * v, 0.008, 250);
      playTone(1095, 0.105, 'sine', 0.013 * v, 0.018);
    }),
    barrelSpill: cellarCue(v => {
      // Accelerating knocks followed by a splash and rising bubbles.
      for (const [delay, pitch] of [[0, 238], [0.082, 194], [0.146, 142]]) {
        playNoiseBurst(0.075, 0.068 * v, delay, 720);
        playTone(pitch, 0.108, 'triangle', 0.075 * v, delay, pitch / 2);
      }
      playNoiseBurst(0.255, 0.088 * v, 0.167, 2600);
      playNoiseBurst(0.165, 0.054 * v, 0.24, 1300);
      playTone(345, 0.081, 'sine', 0.04 * v, 0.20, 780);
      playTone(525, 0.072, 'sine', 0.032 * v, 0.268, 1230);
      playTone(462, 0.064, 'sine', 0.024 * v, 0.357, 1020);
    }),
    barrelTick: cellarCue(v => {
      playNoiseBurst(0.018, 0.022 * v, 0, 2400);
      playTone(985, 0.046, 'sine', 0.034 * v, 0, 760);
    }),
    barrelCrown: cellarCue(v => {
      // Struck brass, simultaneous partials with different decay lengths.
      playNoiseBurst(0.032, 0.04 * v, 0, 3500);
      playTone(752, 0.62, 'sine', 0.071 * v);
      playTone(1509, 0.42, 'sine', 0.031 * v);
      playTone(2077, 0.19, 'sine', 0.016 * v);
      playTone(3026, 0.085, 'sine', 0.01 * v);
    }),
    barrelCreak: cellarCue(v => {
      // Subtle wooden rack strain warning
      playTone(210, 0.14, 'sawtooth', 0.055 * v, 0, 178);
      playTone(186, 0.12, 'triangle', 0.05 * v, 0.09, 224);
    }),
    auctionGavel() {
      // Two crisp wooden auction gavel knocks on mahogany block
      playNoiseBurst(0.08, 0.22, 0, 620);
      playTone(190, 0.11, 'triangle', 0.22, 0, 95);
      playNoiseBurst(0.09, 0.24, 0.18, 680);
      playTone(215, 0.14, 'triangle', 0.24, 0.18, 92);
    },
    coinSpend() {
      // Bright metallic gold coin clink cascade
      playTone(1480, 0.09, 'sine', 0.12, 0, 1980);
      playTone(1980, 0.11, 'triangle', 0.11, 0.06, 2640);
      playTone(2340, 0.16, 'sine', 0.1, 0.12, 2960);
    },
    bidLock() {
      // Sealed bid envelope lock click
      playNoiseBurst(0.05, 0.1, 0, 1800);
      playTone(520, 0.07, 'triangle', 0.11, 0, 680);
    },
    chipStack() {
      // Crisp clay/brass virtual chip clatter
      playNoiseBurst(0.04, 0.09, 0, 3200);
      playTone(1680, 0.06, 'sine', 0.1, 0, 1420);
      playTone(2120, 0.07, 'triangle', 0.08, 0.045, 1840);
    },
    allInFanfare() {
      // Dramatic tavern brass chord + heavy table slam for All-In!
      playNoiseBurst(0.16, 0.24, 0, 460);
      playTone(146, 0.24, 'triangle', 0.24, 0, 74);
      playTone(440, 0.16, 'triangle', 0.14, 0.04);
      playTone(554, 0.18, 'triangle', 0.14, 0.1);
      playTone(659, 0.3, 'triangle', 0.16, 0.16);
    }
  };
})();
