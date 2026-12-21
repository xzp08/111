(() => {
  const UI = window.PlatformUI;
  const SFX = window.PlatformSFX;
  const P = window.FreakPortraits;

  const TILE_PX = 68;
  const START_X = 92;
  const TRACK_TILES = 30;
  const WORLD_W = START_X + TRACK_TILES * TILE_PX + 140;
  const DEFAULT_ZOOM = 1.3;
  const MIN_ZOOM = 0.5;
  const MAX_ZOOM = 2.0;
  const ZOOM_STEP = 0.1;
  const RANK_ROW_H = 44;
  const OWNER_COLORS = ['#38bdf8', '#f97316', '#22c55e', '#e879f9', '#facc15', '#fb7185'];
  const LOW_POWER_KEY = 'fg_low_power_v1';
  const SPEED_KEY = 'fg_anim_speed_v1';
  const ZOOM_PREF_KEY = 'fg_zoom_pref_v1';
  const FULLSCREEN_PREF_KEY = 'fg_fullscreen_pref_v1';

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function tileToX(pos) {
    return START_X + Math.max(0, Math.min(TRACK_TILES, pos)) * TILE_PX;
  }

  function loadBoolPref(key, fallback = false) {
    try {
      const v = localStorage.getItem(key);
      if (v === '1') return true;
      if (v === '0') return false;
    } catch (_) {}
    return fallback;
  }

  function saveBoolPref(key, val) {
    try {
      localStorage.setItem(key, val ? '1' : '0');
    } catch (_) {}
  }

  function loadSpeedPref() {
    try {
      return localStorage.getItem(SPEED_KEY) === '2' ? 2 : 1;
    } catch (_) {
      return 1;
    }
  }

  function loadZoomPref() {
    try {
      const raw = localStorage.getItem(ZOOM_PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const z = Number(parsed?.zoom);
        const mode = parsed?.viewMode === 'overview' ? 'overview' : 'follow';
        return {
          zoom: Number.isFinite(z) ? clamp(Math.round(z * 100) / 100, MIN_ZOOM, MAX_ZOOM) : DEFAULT_ZOOM,
          viewMode: mode
        };
      }
    } catch (_) {}
    return { zoom: DEFAULT_ZOOM, viewMode: 'follow' };
  }

  function saveZoomPref(zoom, viewMode) {
    try {
      const safeZoom = clamp(Math.round(Number(zoom) * 100) / 100, MIN_ZOOM, MAX_ZOOM);
      const safeMode = viewMode === 'overview' ? 'overview' : 'follow';
      localStorage.setItem(ZOOM_PREF_KEY, JSON.stringify({ zoom: safeZoom, viewMode: safeMode }));
    } catch (_) {}
  }

  window.GameClients = window.GameClients || {};

  window.GameClients.freak_games = {
    id: 'freak_games',
    guideTabLabel: '🏅 选手图鉴',
    phrases: [
      { label: '🎲 给我出个 6！', text: '给我出个 6！' },
      { label: '🍌 谁放的香蕉皮！', text: '谁放的香蕉皮！' },
      { label: '🚀 冲呀第一名！', text: '冲呀第一名！' },
      { label: '😱 别换我位置！', text: '别换我位置！' }
    ],

    init(host) {
      this.host = host;
      this.root = document.getElementById('freak-game-root');
      this.stageOverlay = document.getElementById('freak-stage-overlay');
      this.modalsMount = document.getElementById('freak-modals-mount');
      this.topCountdownPill = document.getElementById('top-countdown-pill');
      this.gameAliveBadge = document.getElementById('game-alive-badge');
      this.cardGuideList = document.getElementById('card-guide-list');

      this.selectedLineupIds = [];
      this.lastLineupRaceKey = '';
      this.guideRendered = false;
      this.clockInterval = null;
      this.lastTickSec = null;

      // Sealed Auction UI State (Presentation-only; server is authoritative)
      this.auctionRefs = null;
      this.auctionFxTimers = UI.createEffectTimers();
      this.activeAuctionId = null;
      this.selectedAuctionRacerId = null;
      this.auctionBidAmount = 10;
      this.isSubmittingBid = false;
      this.lastRevealedAuctionId = null;
      this.hasSeenAuctionState = false;
      this.lastAuctionCardsSig = '';
      this.lastAuctionRevealSig = '';
      this.lastAuctionBudget = null;

      // Presentation preferences
      this.lowPower = loadBoolPref(LOW_POWER_KEY, false);
      this.localSpeed = loadSpeedPref(); // 1 or 2
      const savedZoom = loadZoomPref();
      this.userZoom = savedZoom.zoom; // 0.5 .. 2.0 (default 1.3)
      this.viewMode = savedZoom.viewMode; // 'follow' | 'free' | 'overview'
      this.fullscreenPref = loadBoolPref(FULLSCREEN_PREF_KEY, false);
      this.pendingFullscreenRestore = this.fullscreenPref;
      this.isFullscreenActive = false;

      // Persistent Horizontal Stadium State
      this.mountedMode = null; // 'race' | 'other'
      this.mountedRaceKey = '';
      this.visualPos = new Map(); // runnerId -> float tile 0..30
      this.runnerEls = new Map(); // runnerId -> DOM refs
      this.minimapDotEls = new Map();
      this.rankRowEls = new Map();
      this.stageRefs = null;

      // Camera & Interaction State
      this.camX = 0; // world pixel at viewport center
      this.camYRatio = 0.62; // normalized Y focus (0..1 of viewport height)
      this.camZoom = this.userZoom;
      this.camInitialized = false;
      this.lastTransform = { tx: 0, ty: 0, zoom: this.userZoom, vpW: 800, vpH: 340 };
      this.manualFocusRunnerId = null;
      this.manualFocusUntil = 0;
      this.wasMyTurn = false;
      this.suppressClickUntil = 0;
      this.dragState = null;
      this.pinchState = null;
      this.boundGlobalCleanup = null;
      this.rafId = null;
      this.lastRafTs = 0;

      // Sequential Animation Queue (Dice -> Step-by-step Run -> Tile/Ability FX -> Finish)
      this.animQueue = [];
      this.isPlayingAnim = false;
      this.activeAnimRunnerId = null;
      this.bannerTimer = null;
      this.diceTimer = null;
      this.lastOffscreenSig = '';

      this.bindFullscreenListener();
      this.mountModals();
    },

    mountModals() {
      if (!this.modalsMount) return;
      this.modalsMount.innerHTML = `
        <div id="modal-fg-inspect" class="modal-backdrop hidden">
          <div class="modal-box" style="max-width:380px;">
            <div id="fg-inspect-body"></div>
            <div class="modal-actions center" style="margin-top:12px;">
              <button id="btn-fg-inspect-close" type="button" class="btn btn-primary">关闭</button>
            </div>
          </div>
        </div>
        <div id="modal-fg-prompt" class="modal-backdrop hidden">
          <div class="modal-box" style="max-width:440px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <h2 id="fg-prompt-title" class="modal-title" style="margin:0;">能力触发</h2>
              <span id="fg-prompt-timer" class="fg-timer-pill">30s</span>
            </div>
            <p id="fg-prompt-desc" class="modal-subtitle" style="margin-top:6px;"></p>
            <div id="fg-prompt-options" class="fg-prompt-options"></div>
          </div>
        </div>
      `;
      document.getElementById('btn-fg-inspect-close')?.addEventListener('click', () => {
        document.getElementById('modal-fg-inspect')?.classList.add('hidden');
      });
    },

    setVisible(visible) {
      if (this.root) this.root.classList.toggle('hidden', !visible);
      if (!visible) {
        this.hideOverlays();
      } else {
        this.startClock();
      }
    },

    hideOverlays() {
      document.getElementById('modal-fg-inspect')?.classList.add('hidden');
      document.getElementById('modal-fg-prompt')?.classList.add('hidden');
      if (this.stageOverlay) {
        this.stageOverlay.classList.add('hidden');
        this.stageOverlay.replaceChildren();
      }
      this.stageRefs?.centerDiceWrap?.classList.add('hidden');
      this.auctionFxTimers?.clear();
      this.auctionRefs?.fxLayer?.replaceChildren();
      this.stopClock();
      this.stopCameraLoop();
      this.detachViewportListeners();
      this.exitSceneFullscreen(false);
      this.cancelAnimWait?.();
      this.cancelAnimWait = null;
      this.animQueue = [];
      this.isPlayingAnim = false;
      this.activeAnimRunnerId = null;
      if (this.bannerTimer) {
        clearTimeout(this.bannerTimer);
        this.bannerTimer = null;
      }
      if (this.diceTimer) {
        clearInterval(this.diceTimer);
        this.diceTimer = null;
      }
    },

    resetRoomTracking() {
      this.hideOverlays();
      this.selectedLineupIds = [];
      this.lastLineupRaceKey = '';
      this.mountedMode = null;
      this.mountedRaceKey = '';
      this.auctionRefs = null;
      this.activeAuctionId = null;
      this.selectedAuctionRacerId = null;
      this.auctionBidAmount = 10;
      this.isSubmittingBid = false;
      this.lastRevealedAuctionId = null;
      this.hasSeenAuctionState = false;
      this.lastAuctionCardsSig = '';
      this.lastAuctionRevealSig = '';
      this.lastAuctionBudget = null;
      this.visualPos.clear();
      this.runnerEls.clear();
      this.minimapDotEls.clear();
      this.rankRowEls.clear();
      this.stageRefs = null;
      this.camInitialized = false;
      this.manualFocusRunnerId = null;
      this.manualFocusUntil = 0;
      this.wasMyTurn = false;
      this.dragState = null;
      this.pinchState = null;
    },

    startClock() {
      this.stopClock();
      this.clockInterval = setInterval(() => this.updateCountdowns(), 250);
    },

    stopClock() {
      if (this.clockInterval) {
        clearInterval(this.clockInterval);
        this.clockInterval = null;
      }
    },

    startCameraLoop() {
      if (this.rafId) return;
      this.lastRafTs = performance.now();
      const step = (ts) => {
        const dt = Math.min(50, Math.max(8, ts - this.lastRafTs));
        this.lastRafTs = ts;
        this.tickCameraAndSprites(dt);
        this.rafId = requestAnimationFrame(step);
      };
      this.rafId = requestAnimationFrame(step);
    },

    stopCameraLoop() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    },

    getRemainSec(expiresAt) {
      if (!expiresAt) return null;
      const offset = this.host?.getClockOffset ? this.host.getClockOffset() : 0;
      const now = Date.now() + offset;
      return Math.max(0, Math.ceil((expiresAt - now) / 1000));
    },

    updateCountdowns() {
      const state = this.host?.getState?.();
      if (!state || state.gameType !== 'freak_games' || state.status !== 'playing') {
        if (this.topCountdownPill) this.topCountdownPill.classList.add('hidden');
        return;
      }
      const fg = state.freakGames;
      if (!fg) return;

      const timerSource = fg.activePrompt || fg.phaseTimer;
      const sec = this.getRemainSec(timerSource?.expiresAt);
      if (sec === null) {
        if (this.topCountdownPill) this.topCountdownPill.classList.add('hidden');
        return;
      }

      if (this.topCountdownPill) {
        this.topCountdownPill.classList.remove('hidden');
        this.topCountdownPill.textContent = `⏱️ ${sec}s`;
        this.topCountdownPill.classList.toggle('urgent', sec <= 10);
      }

      const inlineTimer = this.root?.querySelector('#fg-inline-timer');
      if (inlineTimer) {
        inlineTimer.textContent = `⏱️ ${sec}s`;
        inlineTimer.classList.toggle('is-urgent', sec <= 10);
      }

      const auctionTimer = this.auctionRefs?.timerPill;
      if (auctionTimer) {
        auctionTimer.textContent = `⏱️ ${sec}s`;
        auctionTimer.classList.toggle('is-urgent', sec <= 10);
      }

      const promptTimer = document.getElementById('fg-prompt-timer');
      if (promptTimer && fg.activePrompt) {
        promptTimer.textContent = `⏱️ ${sec}s`;
        promptTimer.classList.toggle('is-urgent', sec <= 10);
      }

      if (sec <= 10 && sec > 0 && sec !== this.lastTickSec) {
        this.lastTickSec = sec;
        const isMyTurn =
          (state.phase === 'AUCTION' && Boolean(fg.auction?.canBid)) ||
          (state.phase === 'LINEUP' && !fg.myLineup) ||
          (state.phase === 'RACE_TURN' && fg.runners.some((r) => r.isCurrent && r.ownerId === state.me?.id)) ||
          (state.phase === 'ABILITY_PROMPT' && fg.activePrompt?.isMine);
        if (isMyTurn) SFX.tick?.(sec <= 3);
      }
    },

    getEffectiveSpeed(state) {
      const s = state || this.host?.getState?.();
      const roomSpeed = Number(s?.settings?.animSpeed) === 2 ? 2 : 1;
      return Math.max(this.localSpeed, roomSpeed);
    },

    isFastAnimEnabled(state) {
      const s = state || this.host?.getState?.();
      return Boolean(s?.settings?.fastAnim);
    },

    // ==================== SOCKET EVENTS & SEQUENTIAL ANIMATION QUEUE ====================

    onSocketEvent(eventName, payload) {
      if (eventName === 'fg_event' && payload) {
        if (payload.kind === 'auction_reveal' && payload.result) {
          this.triggerAuctionRevealFxIfNeeded(payload.result, this.host?.getState?.());
          return;
        }
        this.animQueue.push(payload);
        if (this.animQueue.length > 24) {
          // Keep newest events & snap older visual positions cleanly
          this.animQueue.splice(0, this.animQueue.length - 16);
        }
        if (!this.isPlayingAnim) {
          this.processAnimQueue();
        }
      } else if (eventName === 'fg_race_end') {
        SFX.crowdCheer?.();
      } else if (eventName === 'toast_info' && payload?.message) {
        UI.showToast(payload.message, 'info', 3000);
      } else if (eventName === 'toast_warn' && payload?.message) {
        UI.showToast(payload.message, 'warn', 3000);
      }
    },

    async processAnimQueue() {
      if (this.isPlayingAnim) return;
      this.isPlayingAnim = true;
      const queue = this.animQueue;

      while (queue.length > 0) {
        const ev = queue.shift();
        const state = this.host?.getState?.();
        if (!state || state.gameType !== 'freak_games') break;

        try {
          await this.playSingleAnimEvent(ev, state);
        } catch (_) {}
        // An old animation must never consume the next room's events.
        if (queue !== this.animQueue) return;
      }

      this.isPlayingAnim = false;
      this.activeAnimRunnerId = null;

      // Guarantee 100% authoritative sync with server tile positions after queue finishes
      const latest = this.host?.getState?.();
      if (latest?.freakGames?.runners) {
        this.syncVisualPositionsFromState(latest.freakGames.runners);
      }
    },

    waitMs(ms) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this.cancelAnimWait = null;
          resolve();
        }, Math.max(16, ms));
        this.cancelAnimWait = () => {
          clearTimeout(timer);
          reject(new DOMException('Animation stopped', 'AbortError'));
        };
      });
    },

    showStageBanner(ev, durationMs) {
      if (!this.stageOverlay || !ev.title) return;
      if (this.bannerTimer) clearTimeout(this.bannerTimer);
      const artHtml = ev.racerId
        ? `<div class="fg-stage-art">${P.getPortraitSvg(ev.racerId)}</div>`
        : '';
      this.stageOverlay.innerHTML = `
        <div class="fg-stage-card tone-${ev.tone || 'info'}">
          ${artHtml}
          <div>
            <div class="fg-stage-title">${UI.escapeHtml(ev.title || '')}</div>
            <div class="fg-stage-desc">${UI.escapeHtml(ev.desc || '')}</div>
          </div>
        </div>
      `;
      this.stageOverlay.classList.remove('hidden');
      this.bannerTimer = setTimeout(() => {
        if (this.stageOverlay) this.stageOverlay.classList.add('hidden');
        this.bannerTimer = null;
      }, durationMs);
    },

    showCenterDice(value, label, speed) {
      const refs = this.stageRefs;
      if (!refs?.centerDiceWrap) return Promise.resolve();
      const wrap = refs.centerDiceWrap;
      const cube = refs.centerDiceCube;
      const lbl = refs.centerDiceLabel;

      wrap.classList.remove('hidden');
      lbl.textContent = label || '掷骰中...';
      cube.classList.remove('is-locked');
      cube.classList.add('is-tumbling');
      SFX.diceRoll?.();

      // Cycle random faces briefly while tumbling
      let ticks = 0;
      this.diceTimer = setInterval(() => {
        ticks++;
        cube.textContent = String(((ticks * 2 + value) % 6) + 1);
      }, 65);

      const tumbleMs = Math.round(360 / speed);
      const holdMs = Math.round(420 / speed);

      return this.waitMs(tumbleMs).then(async () => {
        clearInterval(this.diceTimer);
        this.diceTimer = null;
        cube.classList.remove('is-tumbling');
        cube.classList.add('is-locked');
        cube.textContent = String(value);
        await this.waitMs(holdMs);
        wrap.classList.add('hidden');
      });
    },

    spawnActorPop(runnerId, text, tone = '') {
      const entry = this.runnerEls.get(runnerId);
      if (!entry?.actor) return;
      const pop = document.createElement('div');
      pop.className = `fg-actor-pop${tone ? ` tone-${tone}` : ''}`;
      pop.textContent = text;
      entry.actor.appendChild(pop);
      setTimeout(() => pop.remove(), 1200);
    },

    spawnDustAt(pos, laneIdx, laneCount) {
      if (this.lowPower || !this.stageRefs?.dustLayer) return;
      const dust = document.createElement('div');
      dust.className = 'fg-dust-puff';
      const yPct = ((laneIdx + 0.72) / Math.max(1, laneCount)) * 100;
      dust.style.left = `${tileToX(pos) - 18}px`;
      dust.style.top = `${yPct}%`;
      this.stageRefs.dustLayer.appendChild(dust);
      setTimeout(() => dust.remove(), 460);
    },

    spawnArenaConfetti() {
      if (this.lowPower || !this.stageRefs?.confettiLayer) return;
      const layer = this.stageRefs.confettiLayer;
      const colors = ['#facc15', '#ef4444', '#38bdf8', '#22c55e', '#f97316', '#e879f9'];
      for (let i = 0; i < 36; i++) {
        const piece = document.createElement('div');
        piece.className = 'fg-conf-piece';
        piece.style.left = `${Math.random() * 100}%`;
        piece.style.background = colors[i % colors.length];
        piece.style.animationDelay = `${(Math.random() * 0.45).toFixed(2)}s`;
        layer.appendChild(piece);
        setTimeout(() => piece.remove(), 2600);
      }
    },

    async animateRunnerStepByStep(runnerId, fromPos, toPos, speed, fastAnim) {
      const entry = this.runnerEls.get(runnerId);
      const state = this.host?.getState?.();
      const runners = state?.freakGames?.runners || [];
      const runnerObj = runners.find((r) => r.id === runnerId);
      const laneIdx = runnerObj?.laneIndex ?? 0;
      const laneCount = runners.length || 4;

      this.activeAnimRunnerId = runnerId;
      this.visualPos.set(runnerId, fromPos);

      if (fastAnim || fromPos === toPos || !entry?.actor) {
        this.visualPos.set(runnerId, toPos);
        return;
      }

      const delta = toPos - fromPos;
      const totalTiles = Math.abs(delta);
      const dir = delta > 0 ? 1 : -1;
      const msPerTile = Math.max(95, Math.round(250 / speed));

      entry.actor.classList.remove('is-idle', 'is-tripped');
      entry.actor.classList.add('is-running');
      if (dir < 0) entry.actor.classList.add('is-facing-left');

      const queue = this.animQueue;
      for (let step = 0; step < totalTiles; step++) {
        const segStart = fromPos + step * dir;
        const segEnd = segStart + dir;
        const t0 = performance.now();
        SFX.footstep?.();
        this.spawnDustAt(segStart, laneIdx, laneCount);

        await new Promise((resolve) => {
          const frame = (now) => {
            if (queue !== this.animQueue) return resolve();
            const p = Math.min(1, (now - t0) / msPerTile);
            this.visualPos.set(runnerId, segStart + (segEnd - segStart) * p);
            if (p < 1) requestAnimationFrame(frame);
            else resolve();
          };
          requestAnimationFrame(frame);
        });
        if (queue !== this.animQueue) return;
      }

      this.visualPos.set(runnerId, toPos);
      entry.actor.classList.remove('is-running', 'is-facing-left');
      entry.actor.classList.add('is-idle');
    },

    async playSingleAnimEvent(ev, state) {
      const speed = this.getEffectiveSpeed(state);
      const fastAnim = this.isFastAnimEnabled(state);
      const bannerMs = Math.round((ev.kind === 'finish' ? 1600 : 1050) / speed);

      if (ev.kind === 'dice') {
        this.activeAnimRunnerId = ev.runnerId || null;
        if (!fastAnim && this.stageRefs?.centerDiceWrap) {
          await this.showCenterDice(ev.value, ev.title, speed);
        } else {
          SFX.diceRoll?.();
        }
        return;
      }

      if (ev.kind === 'move' || ev.anim === 'move') {
        const targetId = ev.targetRunnerId || ev.runnerId;
        if (ev.title) {
          SFX.abilityPop?.();
          this.showStageBanner(ev, bannerMs);
          if (ev.runnerId) this.spawnActorPop(ev.runnerId, ev.title.split(' ')[0] + ' 发动!', 'warn');
        }
        if (targetId && typeof ev.fromPos === 'number' && typeof ev.toPos === 'number') {
          if (this.mountedMode === 'race' && this.runnerEls.has(targetId)) {
            await this.animateRunnerStepByStep(targetId, ev.fromPos, ev.toPos, speed, fastAnim);
          } else {
            this.visualPos.set(targetId, ev.toPos);
          }
        }
        return;
      }

      if (ev.anim === 'star') {
        this.activeAnimRunnerId = ev.runnerId || null;
        SFX.starDing?.();
        this.spawnActorPop(ev.runnerId, `⭐ +${ev.scoreDelta || 1} 分!`, 'good');
        this.showStageBanner(ev, bannerMs);
        await this.waitMs(Math.round(520 / speed));
        return;
      }

      if (ev.anim === 'trip' || ev.kind === 'trip') {
        const victimId = ev.targetRunnerId || ev.runnerId;
        this.activeAnimRunnerId = victimId;
        SFX.tripBonk?.();
        const entry = this.runnerEls.get(victimId);
        if (entry?.actor) {
          entry.actor.classList.remove('is-idle', 'is-running');
          entry.actor.classList.add('is-tripped');
        }
        this.spawnActorPop(victimId, '💫 绊倒!', 'warn');
        this.showStageBanner(ev, bannerMs);
        await this.waitMs(Math.round(620 / speed));
        return;
      }

      if (ev.anim === 'teleport') {
        const rid = ev.runnerId;
        this.activeAnimRunnerId = rid;
        SFX.portalWarp?.();
        this.showStageBanner(ev, bannerMs);
        const entry = this.runnerEls.get(rid);
        if (entry?.actor && !fastAnim) {
          this.visualPos.set(rid, ev.fromPos);
          this.spawnActorPop(rid, '🌀 传送!', 'portal');
          entry.actor.classList.add('is-warp-in');
          await this.waitMs(Math.round(270 / speed));
          this.visualPos.set(rid, ev.toPos);
          entry.actor.classList.remove('is-warp-in');
          entry.actor.classList.add('is-warp-out');
          await this.waitMs(Math.round(310 / speed));
          entry.actor.classList.remove('is-warp-out');
        } else {
          this.visualPos.set(rid, ev.toPos);
          await this.waitMs(Math.round(350 / speed));
        }
        return;
      }

      if (ev.anim === 'swap') {
        const aId = ev.runnerId;
        const bId = ev.targetRunnerId;
        this.activeAnimRunnerId = aId;
        SFX.portalWarp?.();
        this.showStageBanner(ev, bannerMs);
        const aEl = this.runnerEls.get(aId)?.actor;
        const bEl = this.runnerEls.get(bId)?.actor;
        if (!fastAnim && aEl && bEl) {
          aEl.classList.add('is-warp-in');
          bEl.classList.add('is-warp-in');
          await this.waitMs(Math.round(260 / speed));
          this.visualPos.set(aId, ev.toPos);
          this.visualPos.set(bId, ev.fromPos);
          aEl.classList.remove('is-warp-in');
          bEl.classList.remove('is-warp-in');
          aEl.classList.add('is-warp-out');
          bEl.classList.add('is-warp-out');
          await this.waitMs(Math.round(300 / speed));
          aEl.classList.remove('is-warp-out');
          bEl.classList.remove('is-warp-out');
        } else {
          if (aId) this.visualPos.set(aId, ev.toPos);
          if (bId) this.visualPos.set(bId, ev.fromPos);
          await this.waitMs(Math.round(350 / speed));
        }
        return;
      }

      if (ev.kind === 'finish') {
        this.activeAnimRunnerId = ev.runnerId || null;
        this.visualPos.set(ev.runnerId, TRACK_TILES);
        SFX.crowdCheer?.();
        this.spawnArenaConfetti();
        this.spawnActorPop(ev.runnerId, ev.rank === 1 ? '🥇 金牌!' : '🥈 银牌!', 'good');
        this.showStageBanner(ev, bannerMs);
        await this.waitMs(Math.round(950 / speed));
        return;
      }

      // Generic ability / race_start banner
      if (ev.kind === 'ability') {
        SFX.abilityPop?.();
        if (ev.runnerId) {
          const icon = (ev.title || '⚡').split(' ')[0];
          this.spawnActorPop(ev.runnerId, `${icon} 技能!`, ev.tone === 'warn' ? 'warn' : 'good');
        }
      }
      this.showStageBanner(ev, bannerMs);
      await this.waitMs(Math.round(520 / speed));
    },

    // ==================== FULLSCREEN, ZOOM, PAN & PINCH CONTROLS ====================

    getFullscreenElement() {
      return document.fullscreenElement || document.webkitFullscreenElement || null;
    },

    bindFullscreenListener() {
      if (this._fsBound) return;
      this._fsBound = true;
      this.usingNativeFullscreen = false;
      const onFsChange = () => {
        const fsEl = this.getFullscreenElement();
        if (fsEl) {
          this.usingNativeFullscreen = true;
          if (this.mountedMode === 'race') {
            this.isFullscreenActive = true;
            document.body.classList.add('fg-scene-fullscreen');
            this.updateZoomHud();
          }
          return;
        }
        if (this.usingNativeFullscreen) {
          this.usingNativeFullscreen = false;
          if (this.isFullscreenActive && this.mountedMode === 'race') {
            // User explicitly exited native fullscreen (e.g. Esc key)
            this.fullscreenPref = false;
            this.pendingFullscreenRestore = false;
            saveBoolPref(FULLSCREEN_PREF_KEY, false);
          }
          this.isFullscreenActive = false;
          document.body.classList.remove('fg-scene-fullscreen');
          this.updateZoomHud();
        }
      };
      const onKeyDown = (e) => {
        if (e.key === 'Escape' && this.isFullscreenActive && !this.usingNativeFullscreen) {
          this.exitSceneFullscreen(true);
        }
      };
      document.addEventListener('fullscreenchange', onFsChange);
      document.addEventListener('webkitfullscreenchange', onFsChange);
      document.addEventListener('keydown', onKeyDown);
    },

    enterSceneFullscreen() {
      const target = document.documentElement;
      const req = target.requestFullscreen || target.webkitRequestFullscreen;
      this.fullscreenPref = true;
      this.pendingFullscreenRestore = false;
      saveBoolPref(FULLSCREEN_PREF_KEY, true);

      // Apply immersive fullscreen layout immediately so UI responds even if browser blocks/delays Fullscreen API
      this.isFullscreenActive = true;
      document.body.classList.add('fg-scene-fullscreen');
      this.updateZoomHud();

      if (typeof req === 'function') {
        try {
          const maybePromise = req.call(target);
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise
              .then(() => {
                this.usingNativeFullscreen = Boolean(this.getFullscreenElement());
              })
              .catch(() => {
                this.usingNativeFullscreen = false;
              });
          } else {
            this.usingNativeFullscreen = Boolean(this.getFullscreenElement());
          }
        } catch (_) {
          this.usingNativeFullscreen = false;
        }
      }
      return true;
    },

    exitSceneFullscreen(updatePref = true) {
      if (updatePref) {
        this.fullscreenPref = false;
        this.pendingFullscreenRestore = false;
        saveBoolPref(FULLSCREEN_PREF_KEY, false);
      }
      const hadNative = Boolean(this.getFullscreenElement());
      this.usingNativeFullscreen = false;
      this.isFullscreenActive = false;
      document.body.classList.remove('fg-scene-fullscreen');
      if (hadNative) {
        const exitFn = document.exitFullscreen || document.webkitExitFullscreen;
        if (typeof exitFn === 'function') {
          try {
            const p = exitFn.call(document);
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (_) {}
        }
      }
      this.updateZoomHud();
    },

    toggleSceneFullscreen() {
      if (this.isFullscreenActive) {
        this.exitSceneFullscreen(true);
      } else {
        this.enterSceneFullscreen();
      }
    },

    getOverviewZoom(vpW) {
      if (!vpW || vpW <= 0) return 0.36;
      return clamp((vpW - 12) / WORLD_W, 0.14, 1.0);
    },

    setZoom(nextZoom, anchorX = null, anchorY = null, pauseFollow = false) {
      const z = clamp(Math.round(Number(nextZoom) * 100) / 100, MIN_ZOOM, MAX_ZOOM);
      if (!Number.isFinite(z)) return;

      const vp = this.stageRefs?.viewport;
      const vpW = vp?.clientWidth || this.lastTransform.vpW || 800;
      const vpH = vp?.clientHeight || this.lastTransform.vpH || 340;
      const { tx, ty, zoom: oldZoom } = this.lastTransform;
      const vx = anchorX === null ? vpW / 2 : anchorX;
      const vy = anchorY === null ? vpH / 2 : anchorY;

      // Anchor world point under (vx, vy)
      const wx = (vx - tx) / (oldZoom || 1);
      const wyRatio = (vy - ty) / (vpH * Math.max(1, oldZoom || 1));

      const scaledW = WORLD_W * z;
      const desiredTx = vx - wx * z;
      const clampedTx =
        scaledW <= vpW ? (vpW - scaledW) / 2 : clamp(desiredTx, vpW - scaledW, 0);
      this.camX = (vpW / 2 - clampedTx) / z;

      if (z >= 1.0) {
        const desiredTy = vy - wyRatio * vpH * z;
        const clampedTy = clamp(desiredTy, vpH - vpH * z, 0);
        this.camYRatio = (vpH / 2 - clampedTy) / (vpH * z);
      } else {
        this.camYRatio = 0.62;
      }

      this.userZoom = z;
      this.camZoom = z;
      this.camInitialized = true;

      if (pauseFollow) {
        this.viewMode = 'free';
        this.manualFocusRunnerId = null;
      } else if (this.viewMode === 'overview') {
        this.viewMode = 'follow';
      }

      saveZoomPref(this.userZoom, this.viewMode);
      this.updateZoomHud();
    },

    setViewMode(mode) {
      if (mode === 'overview') {
        this.viewMode = 'overview';
        this.manualFocusRunnerId = null;
        saveZoomPref(this.userZoom, 'overview');
      } else if (mode === 'follow') {
        this.viewMode = 'follow';
        this.manualFocusRunnerId = null;
        saveZoomPref(this.userZoom, 'follow');
      } else if (mode === 'free') {
        this.viewMode = 'free';
        this.manualFocusRunnerId = null;
      }
      this.updateZoomHud();
    },

    applyDirectPan(nextTx, nextTy) {
      const { zoom, vpW, vpH } = this.lastTransform;
      if (!zoom || !vpW) return;
      const scaledW = WORLD_W * zoom;
      const clampedTx =
        scaledW <= vpW ? (vpW - scaledW) / 2 : clamp(nextTx, vpW - scaledW, 0);
      this.camX = (vpW / 2 - clampedTx) / zoom;

      if (zoom >= 1.0 && vpH > 0) {
        const clampedTy = clamp(nextTy, vpH - vpH * zoom, 0);
        this.camYRatio = (vpH / 2 - clampedTy) / (vpH * zoom);
      }
    },

    updateZoomHud() {
      const refs = this.stageRefs;
      if (!refs) return;
      const pct = Math.round(this.userZoom * 100);
      if (refs.zoomSlider && document.activeElement !== refs.zoomSlider) {
        refs.zoomSlider.value = String(pct);
      }
      if (refs.zoomPct) {
        refs.zoomPct.textContent = this.viewMode === 'overview' ? '全景' : `${pct}%`;
      }
      if (refs.zoomOutBtn) {
        refs.zoomOutBtn.disabled = this.viewMode !== 'overview' && this.userZoom <= MIN_ZOOM + 0.001;
      }
      if (refs.zoomInBtn) {
        refs.zoomInBtn.disabled = this.viewMode !== 'overview' && this.userZoom >= MAX_ZOOM - 0.001;
      }
      if (refs.overviewBtn) {
        refs.overviewBtn.classList.toggle('is-active', this.viewMode === 'overview');
      }
      if (refs.followBtn) {
        refs.followBtn.classList.toggle('is-active', this.viewMode === 'follow');
        refs.followBtn.classList.toggle('is-paused', this.viewMode === 'free');
      }
      if (refs.fullscreenBtn) {
        refs.fullscreenBtn.classList.toggle('is-active', this.isFullscreenActive);
        refs.fullscreenBtn.classList.toggle(
          'is-pending',
          !this.isFullscreenActive && this.pendingFullscreenRestore
        );
        refs.fullscreenBtn.textContent = this.isFullscreenActive
          ? '⛶ 退出'
          : this.pendingFullscreenRestore
          ? '⛶ 恢复全屏'
          : '⛶ 全屏';
      }
    },

    detachViewportListeners() {
      if (typeof this.boundGlobalCleanup === 'function') {
        this.boundGlobalCleanup();
        this.boundGlobalCleanup = null;
      }
      this.dragState = null;
      this.pinchState = null;
    },

    bindViewportInteractions() {
      this.detachViewportListeners();
      const vp = this.stageRefs?.viewport;
      if (!vp) return;

      const isHudTarget = (target) =>
        Boolean(
          target?.closest?.('.fg-zoom-hud, .fg-offscreen-col, .fg-podium-slideover, .fg-center-dice-wrap')
        );

      // 1. Mouse Wheel Zoom anchored at cursor position
      const onWheel = (e) => {
        if (isHudTarget(e.target)) return;
        e.preventDefault();
        const rect = vp.getBoundingClientRect();
        const vx = e.clientX - rect.left;
        const vy = e.clientY - rect.top;
        const baseZoom = this.viewMode === 'overview' ? this.camZoom : this.userZoom;
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        const nextZoom = clamp(Math.round(baseZoom * factor * 100) / 100, MIN_ZOOM, MAX_ZOOM);
        this.setZoom(nextZoom, vx, vy, true);
      };

      // 2. Mouse Left-Drag Pan
      const onMouseDown = (e) => {
        if (e.button !== 0 || isHudTarget(e.target)) return;
        this.dragState = {
          startX: e.clientX,
          startY: e.clientY,
          startTx: this.lastTransform.tx,
          startTy: this.lastTransform.ty,
          moved: false
        };
      };

      const onMouseMove = (e) => {
        if (!this.dragState) return;
        const dx = e.clientX - this.dragState.startX;
        const dy = e.clientY - this.dragState.startY;
        if (!this.dragState.moved && Math.hypot(dx, dy) > 5) {
          this.dragState.moved = true;
          vp.classList.add('is-dragging');
          if (this.viewMode !== 'free') {
            this.setViewMode('free');
          }
        }
        if (this.dragState.moved) {
          this.applyDirectPan(this.dragState.startTx + dx, this.dragState.startTy + dy);
        }
      };

      const onMouseUp = () => {
        if (!this.dragState) return;
        if (this.dragState.moved) {
          this.suppressClickUntil = Date.now() + 260;
        }
        vp.classList.remove('is-dragging');
        this.dragState = null;
      };

      // 3. Touch 1-Finger Drag Pan + 2-Finger Pinch Zoom
      const onTouchStart = (e) => {
        if (isHudTarget(e.target)) return;
        if (e.touches.length >= 2) {
          e.preventDefault();
          const rect = vp.getBoundingClientRect();
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          const dist = Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
          const mx = (t0.clientX + t1.clientX) / 2 - rect.left;
          const my = (t0.clientY + t1.clientY) / 2 - rect.top;
          const { tx, ty, zoom, vpH } = this.lastTransform;
          const baseZoom = zoom || this.userZoom;
          this.dragState = null;
          this.pinchState = {
            active: true,
            initDist: dist,
            initZoom: baseZoom,
            wx: (mx - tx) / baseZoom,
            wyRatio: (my - ty) / ((vpH || rect.height || 255) * Math.max(1, baseZoom))
          };
          if (this.viewMode !== 'free') {
            this.setViewMode('free');
          }
        } else if (e.touches.length === 1) {
          const t = e.touches[0];
          this.pinchState = null;
          this.dragState = {
            startX: t.clientX,
            startY: t.clientY,
            startTx: this.lastTransform.tx,
            startTy: this.lastTransform.ty,
            moved: false
          };
        }
      };

      const onTouchMove = (e) => {
        if (e.touches.length >= 2 && this.pinchState?.active) {
          e.preventDefault();
          const rect = vp.getBoundingClientRect();
          const t0 = e.touches[0];
          const t1 = e.touches[1];
          const dist = Math.max(10, Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY));
          const mx = (t0.clientX + t1.clientX) / 2 - rect.left;
          const my = (t0.clientY + t1.clientY) / 2 - rect.top;
          const nextZoom = clamp(
            Math.round(this.pinchState.initZoom * (dist / this.pinchState.initDist) * 100) / 100,
            MIN_ZOOM,
            MAX_ZOOM
          );
          const vpW = vp.clientWidth || rect.width || 360;
          const vpH = vp.clientHeight || rect.height || 255;
          const scaledW = WORLD_W * nextZoom;
          const desiredTx = mx - this.pinchState.wx * nextZoom;
          const clampedTx =
            scaledW <= vpW ? (vpW - scaledW) / 2 : clamp(desiredTx, vpW - scaledW, 0);
          this.camX = (vpW / 2 - clampedTx) / nextZoom;
          if (nextZoom >= 1.0) {
            const desiredTy = my - this.pinchState.wyRatio * vpH * nextZoom;
            const clampedTy = clamp(desiredTy, vpH - vpH * nextZoom, 0);
            this.camYRatio = (vpH / 2 - clampedTy) / (vpH * nextZoom);
          } else {
            this.camYRatio = 0.62;
          }
          this.userZoom = nextZoom;
          this.camZoom = nextZoom;
          this.camInitialized = true;
          this.viewMode = 'free';
          this.updateZoomHud();
        } else if (e.touches.length === 1 && this.dragState) {
          const t = e.touches[0];
          const dx = t.clientX - this.dragState.startX;
          const dy = t.clientY - this.dragState.startY;
          if (!this.dragState.moved && Math.hypot(dx, dy) > 5) {
            this.dragState.moved = true;
            vp.classList.add('is-dragging');
            if (this.viewMode !== 'free') {
              this.setViewMode('free');
            }
          }
          if (this.dragState.moved) {
            e.preventDefault();
            this.applyDirectPan(this.dragState.startTx + dx, this.dragState.startTy + dy);
          }
        }
      };

      const onTouchEnd = (e) => {
        if (this.pinchState?.active && e.touches.length < 2) {
          this.pinchState = null;
          this.suppressClickUntil = Date.now() + 260;
          saveZoomPref(this.userZoom, this.viewMode);
          if (e.touches.length === 1) {
            const t = e.touches[0];
            this.dragState = {
              startX: t.clientX,
              startY: t.clientY,
              startTx: this.lastTransform.tx,
              startTy: this.lastTransform.ty,
              moved: false
            };
          }
        }
        if (e.touches.length === 0) {
          if (this.dragState?.moved) {
            this.suppressClickUntil = Date.now() + 260;
          }
          vp.classList.remove('is-dragging');
          this.dragState = null;
          this.pinchState = null;
        }
      };

      // 4. Optional one-shot fullscreen preference restore on first user gesture
      const onRestoreFsGesture = (e) => {
        if (!this.pendingFullscreenRestore || this.isFullscreenActive) return;
        if (e.target?.closest?.('#btn-fg-fullscreen')) return;
        this.pendingFullscreenRestore = false;
        this.enterSceneFullscreen();
      };

      vp.addEventListener('wheel', onWheel, { passive: false });
      vp.addEventListener('mousedown', onMouseDown);
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
      vp.addEventListener('touchstart', onTouchStart, { passive: false });
      vp.addEventListener('touchmove', onTouchMove, { passive: false });
      vp.addEventListener('touchend', onTouchEnd);
      vp.addEventListener('touchcancel', onTouchEnd);
      if (this.root && this.pendingFullscreenRestore) {
        this.root.addEventListener('click', onRestoreFsGesture, { capture: true, once: true });
      }

      this.boundGlobalCleanup = () => {
        vp.removeEventListener('wheel', onWheel);
        vp.removeEventListener('mousedown', onMouseDown);
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        vp.removeEventListener('touchstart', onTouchStart);
        vp.removeEventListener('touchmove', onTouchMove);
        vp.removeEventListener('touchend', onTouchEnd);
        vp.removeEventListener('touchcancel', onTouchEnd);
        if (this.root) {
          this.root.removeEventListener('click', onRestoreFsGesture, { capture: true });
        }
      };
    },

    // ==================== CAMERA FOLLOW, DYNAMIC ZOOM & OFFSCREEN INDICATORS ====================

    syncVisualPositionsFromState(runners) {
      for (const r of runners) {
        this.visualPos.set(r.id, r.pos);
      }
    },

    focusRunner(runnerId, openCard = true) {
      this.manualFocusRunnerId = runnerId;
      this.manualFocusUntil = Date.now() + 3800;
      if (this.viewMode === 'free') {
        this.viewMode = 'follow';
        this.updateZoomHud();
      }
      if (openCard) {
        const state = this.host?.getState?.();
        const r = state?.freakGames?.runners?.find((x) => x.id === runnerId);
        const def = state?.freakGames?.racersCatalog?.find((x) => x.id === r?.racerId);
        if (def) this.openInspectModal(def);
      }
    },

    tickCameraAndSprites(dt) {
      const state = this.host?.getState?.();
      if (!state || state.gameType !== 'freak_games' || !this.stageRefs) return;
      const fg = state.freakGames;
      if (!fg || !fg.runners || fg.runners.length === 0) return;

      const { viewport, world, offLeft, offRight, minimapCamBox } = this.stageRefs;
      const vpW = viewport.clientWidth;
      const vpH = viewport.clientHeight;
      if (vpW <= 0 || vpH <= 0) return;

      // 1. Update every runner sprite left position & minimap dot
      for (const r of fg.runners) {
        const vPos = this.visualPos.has(r.id) ? this.visualPos.get(r.id) : r.pos;
        const entry = this.runnerEls.get(r.id);
        if (entry?.actor) {
          entry.actor.style.left = `${tileToX(vPos)}px`;
        }
        const dot = this.minimapDotEls.get(r.id);
        if (dot) {
          dot.style.left = `${(Math.max(0, Math.min(TRACK_TILES, vPos)) / TRACK_TILES) * 100}%`;
        }
      }

      // 2. Determine focus runner, target zoom & camera position
      const now = Date.now();
      let focusId = null;
      if (this.manualFocusRunnerId && now < this.manualFocusUntil) {
        focusId = this.manualFocusRunnerId;
      } else if (this.activeAnimRunnerId) {
        focusId = this.activeAnimRunnerId;
      } else {
        focusId = fg.currentRunnerId || fg.runners[0]?.id;
      }
      const focusIdx = Math.max(
        0,
        fg.runners.findIndex((r) => r.id === focusId)
      );
      const focusRunner = fg.runners[focusIdx] || fg.runners[0];
      const focusPos = this.visualPos.has(focusRunner.id)
        ? this.visualPos.get(focusRunner.id)
        : focusRunner.pos;

      const laneCount = Math.max(1, fg.runners.length);
      const focusLanePct = (7 + ((focusIdx + 0.5) / laneCount) * 86) / 100;
      const focusYRatio = 0.3 + 0.7 * focusLanePct;

      const targetZoom =
        this.viewMode === 'overview' ? this.getOverviewZoom(vpW) : this.userZoom;
      const targetWorldX =
        this.viewMode === 'overview' ? WORLD_W / 2 : tileToX(focusPos);
      const targetYRatio = this.viewMode === 'overview' ? 0.5 : focusYRatio;

      if (!this.camInitialized) {
        this.camX = targetWorldX;
        this.camYRatio = targetYRatio;
        this.camZoom = targetZoom;
        this.camInitialized = true;
      } else if (!this.dragState?.moved && !this.pinchState?.active) {
        const lerp = 1 - Math.exp(-dt * 0.0095);
        this.camZoom += (targetZoom - this.camZoom) * lerp;
        if (this.viewMode === 'follow' || this.viewMode === 'overview') {
          this.camX += (targetWorldX - this.camX) * lerp;
          this.camYRatio += (targetYRatio - this.camYRatio) * lerp;
        }
      }

      // 3. Strictly clamp world inside viewport bounds (zero edge gaps!)
      const scaledW = WORLD_W * this.camZoom;
      let translateX;
      if (scaledW <= vpW) {
        translateX = (vpW - scaledW) / 2;
        this.camX = WORLD_W / 2;
      } else {
        const minTranslateX = vpW - scaledW;
        translateX = clamp(vpW / 2 - this.camX * this.camZoom, minTranslateX, 0);
        this.camX = (vpW / 2 - translateX) / this.camZoom;
      }

      let translateY = 0;
      if (this.camZoom < 1.0) {
        world.style.height = `${(100 / this.camZoom).toFixed(2)}%`;
        translateY = 0;
      } else {
        world.style.height = '100%';
        const minTranslateY = Math.min(0, vpH - vpH * this.camZoom);
        translateY = clamp(vpH / 2 - this.camYRatio * vpH * this.camZoom, minTranslateY, 0);
        this.camYRatio = (vpH / 2 - translateY) / (vpH * this.camZoom);
      }

      this.lastTransform = { tx: translateX, ty: translateY, zoom: this.camZoom, vpW, vpH };
      world.style.setProperty('--cam-zoom', this.camZoom.toFixed(4));
      world.style.transform = `translate3d(${translateX.toFixed(1)}px, ${translateY.toFixed(1)}px, 0) scale(${this.camZoom.toFixed(4)})`;

      // 4. Update Minimap Camera Viewport Box (fixed minimap unaffected by zoom)
      if (minimapCamBox) {
        const visLeftX = (0 - translateX) / this.camZoom;
        const visRightX = (vpW - translateX) / this.camZoom;
        const leftTile = clamp((visLeftX - START_X) / TILE_PX, 0, TRACK_TILES);
        const rightTile = clamp((visRightX - START_X) / TILE_PX, 0, TRACK_TILES);
        minimapCamBox.style.left = `${(leftTile / TRACK_TILES) * 100}%`;
        minimapCamBox.style.width = `${Math.max(5, ((rightTile - leftTile) / TRACK_TILES) * 100)}%`;
      }

      // 5. Update Offscreen Edge Indicators (Left & Right) dynamically on zoom/pan
      const leftList = [];
      const rightList = [];
      const refTile =
        this.viewMode === 'follow'
          ? focusPos
          : clamp((this.camX - START_X) / TILE_PX, 0, TRACK_TILES);

      if (this.viewMode !== 'overview') {
        for (const r of fg.runners) {
          const vPos = this.visualPos.has(r.id) ? this.visualPos.get(r.id) : r.pos;
          const screenX = tileToX(vPos) * this.camZoom + translateX;
          const distFromRef = Math.round(Math.abs(vPos - refTile));
          if (screenX < 24) {
            leftList.push({ r, vPos: Math.round(vPos), dist: distFromRef });
          } else if (screenX > vpW - 24) {
            rightList.push({ r, vPos: Math.round(vPos), dist: distFromRef });
          }
        }
      }

      const sig =
        leftList.map((x) => `${x.r.id}:${x.vPos}:${x.dist}`).join(',') +
        '|' +
        rightList.map((x) => `${x.r.id}:${x.vPos}:${x.dist}`).join(',');

      if (sig !== this.lastOffscreenSig) {
        this.lastOffscreenSig = sig;
        offLeft.innerHTML = leftList
          .slice(0, 3)
          .map(({ r, dist }) => {
            const color = OWNER_COLORS[(r.ownerSeatIndex || 0) % OWNER_COLORS.length];
            return `<button type="button" class="fg-offscreen-pill" data-focus-runner="${r.id}" style="--owner-color:${color};">
              <span>◀</span>${P.getPortraitSvg(r.racerId)}<span>${UI.escapeHtml(r.name)} · 距${dist}格</span>
            </button>`;
          })
          .join('');
        offRight.innerHTML = rightList
          .slice(0, 3)
          .map(({ r, dist }) => {
            const color = OWNER_COLORS[(r.ownerSeatIndex || 0) % OWNER_COLORS.length];
            return `<button type="button" class="fg-offscreen-pill" data-focus-runner="${r.id}" style="--owner-color:${color};">
              <span>${UI.escapeHtml(r.name)} · 距${dist}格</span>${P.getPortraitSvg(r.racerId)}<span>▶</span>
            </button>`;
          })
          .join('');

        offLeft.querySelectorAll('[data-focus-runner]').forEach((b) => {
          b.addEventListener('click', () => this.focusRunner(b.dataset.focusRunner, true));
        });
        offRight.querySelectorAll('[data-focus-runner]').forEach((b) => {
          b.addEventListener('click', () => this.focusRunner(b.dataset.focusRunner, true));
        });
      }
    },

    // ==================== INSPECT MODAL & SIDEBAR GUIDE ====================

    openInspectModal(racer) {
      if (!racer) return;
      const body = document.getElementById('fg-inspect-body');
      const modal = document.getElementById('modal-fg-inspect');
      if (!body || !modal) return;
      body.innerHTML = P.renderRacerCardHtml(racer, { disabled: true });
      const card = body.querySelector('.fg-racer-card');
      if (card) {
        card.style.cursor = 'default';
        const art = card.querySelector('.fg-card-art');
        if (art) {
          art.style.width = '180px';
          art.style.height = '180px';
        }
      }
      modal.classList.remove('hidden');
    },

    renderGuide(catalog) {
      if (!this.cardGuideList || !Array.isArray(catalog)) return;
      if (this.guideRendered && this.cardGuideList.dataset.game === 'freak_games') return;
      this.cardGuideList.dataset.game = 'freak_games';
      this.guideRendered = true;
      this.cardGuideList.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr;gap:8px;padding:4px;">
          ${catalog
            .map(
              (r) => `
            <div class="fg-prompt-opt" data-guide-racer="${r.id}" style="padding:7px 9px;">
              <div class="fg-prompt-opt-art">${P.getPortraitSvg(r.id)}</div>
              <div>
                <div class="fg-prompt-opt-title">${UI.escapeHtml(r.name)} <span style="font-size:11px;color:#9a3412;">[${UI.escapeHtml(r.timing || '')}]</span></div>
                <div class="fg-prompt-opt-desc">${UI.escapeHtml(r.desc || '')}</div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      `;
      this.cardGuideList.querySelectorAll('[data-guide-racer]').forEach((el) => {
        el.addEventListener('click', () => {
          const found = catalog.find((x) => x.id === el.dataset.guideRacer);
          this.openInspectModal(found);
        });
      });
    },

    // ==================== MAIN RENDER ROUTER ====================

    buildHudHtml(state, fg, meId) {
      const scheduleHtml = (fg.allMedalPoints || [])
        .map((m, idx) => {
          const tType = fg.allTrackTypes[idx];
          const isCur =
            idx === fg.raceIndex &&
            state.status === 'playing' &&
            state.phase !== 'AUCTION' &&
            state.phase !== 'AUCTION_REVEAL';
          const isDone = idx < fg.raceHistory.length;
          return `
            <div class="fg-race-pill${isCur ? ' is-active' : ''}${isDone ? ' is-done' : ''}">
              <span>R${idx + 1} ${tType === 'wild' ? '🔥狂野' : '🌿平稳'}</span>
              <span>🥇${m.gold} 🥈${m.silver}</span>
            </div>
          `;
        })
        .join('');

      const standingsHtml = (fg.standings || [])
        .map(
          (s, i) => `
          <div class="fg-score-chip${s.id === meId ? ' is-me' : ''}">
            <span>${i === 0 && s.score > 0 ? '👑' : `${i + 1}.`}</span>
            <span>${s.avatar} ${UI.escapeHtml(s.nickname)}</span>
            <span class="fg-pts">${s.score}分</span>
            <span class="fg-medals">🥇${s.gold} 🥈${s.silver}</span>
          </div>
        `
        )
        .join('');

      return `
        <div class="fg-race-schedule">${scheduleHtml}</div>
        <div class="fg-standings-strip">${standingsHtml}</div>
      `;
    },

    renderDebugBarHtml(state, fg) {
      const isWild = fg.track?.type === 'wild';
      const inRace = state.phase === 'RACE_TURN' || state.phase === 'PRE_RACE' || state.phase === 'ABILITY_PROMPT';
      return `
        <div class="fg-debug-bar">
          <strong>🛠️ 调试</strong>
          ${[1, 2, 3, 4, 5, 6]
            .map((n) => `<button type="button" class="btn btn-debug btn-xs" data-fg-debug-roll="${n}">骰=${n}</button>`)
            .join('')}
          ${fg.forcedRollsCount > 0 ? `<span style="color:#fde047;">队列:${fg.forcedRollsCount}</span>` : ''}
          ${inRace ? `<button type="button" class="btn btn-debug btn-xs" data-fg-debug-track="${isWild ? 'calm' : 'wild'}">${isWild ? '🌿 切平稳' : '🔥 切狂野'}</button>` : ''}
          ${inRace ? `<button type="button" class="btn btn-debug btn-xs" data-fg-debug-cmd="spread_demo">📏 拉开差距</button>` : ''}
          ${inRace ? `<button type="button" class="btn btn-debug btn-xs" data-fg-debug-cmd="finish_demo">🏁 近终点</button>` : ''}
        </div>
      `;
    },

    render(state) {
      if (!this.root || !state?.freakGames) return;
      const fg = state.freakGames;
      const meId = state.me?.id;
      const isHost = Boolean(state.me?.isHost);
      const showDebug = isHost && this.host.isDebugQuery?.();

      this.root.classList.toggle('fg-low-power', this.lowPower);

      if (this.gameAliveBadge) {
        if ((state.phase === 'AUCTION' || state.phase === 'AUCTION_REVEAL') && fg.auction) {
          const a = fg.auction;
          this.gameAliveBadge.textContent = `🔨 密封竞拍 · 第 ${a.round}/${a.totalRounds} 轮${a.attempt > 1 ? ` · 补选 #${a.attempt - 1}` : ''}`;
        } else {
          this.gameAliveBadge.textContent = `第 ${fg.raceNumber}/${fg.totalRaces} 场 · ${fg.track?.name || ''}`;
        }
      }

      if (fg.racersCatalog) {
        this.renderGuide(fg.racersCatalog);
      }

      const lineupKey = `${state.roundNumber}_${fg.raceIndex}`;
      if (state.phase === 'LINEUP' && this.lastLineupRaceKey !== lineupKey) {
        this.lastLineupRaceKey = lineupKey;
        this.selectedLineupIds = [];
      }

      const isAuctionPhase =
        (state.phase === 'AUCTION' || state.phase === 'AUCTION_REVEAL') && Boolean(fg.auction);

      const isRaceScene =
        (state.phase === 'PRE_RACE' ||
          state.phase === 'RACE_TURN' ||
          state.phase === 'ABILITY_PROMPT' ||
          state.phase === 'RACE_RESULT' ||
          state.status === 'finished') &&
        Array.isArray(fg.runners) &&
        fg.runners.length > 0;

      if (isAuctionPhase) {
        this.stopCameraLoop();
        this.detachViewportListeners();
        this.exitSceneFullscreen(false);
        this.mountedRaceKey = '';
        this.stageRefs = null;
        this.renderPersistentAuctionScene(state, fg, meId);
      } else if (isRaceScene) {
        this.auctionRefs = null;
        this.auctionFxTimers?.clear();
        this.renderPersistentRaceScene(state, fg, meId, isHost, showDebug);
      } else {
        this.stopCameraLoop();
        this.detachViewportListeners();
        this.exitSceneFullscreen(false);
        this.mountedMode = 'other';
        this.mountedRaceKey = '';
        this.stageRefs = null;
        this.auctionRefs = null;
        this.auctionFxTimers?.clear();

        const hudHtml = `<div class="fg-hud-bar">${this.buildHudHtml(state, fg, meId)}</div>`;
        const debugHtml = showDebug ? this.renderDebugBarHtml(state, fg) : '';
        const mainHtml = this.renderLineupHtml(state, fg, meId);

        this.root.innerHTML = `${hudHtml}${debugHtml}${mainHtml}`;
        this.bindNonRaceEvents(state, fg);
      }

      this.renderPromptModal(state, fg);
      this.updateCountdowns();
    },

    // ==================== PERSISTENT HORIZONTAL STADIUM RENDERER ====================

    renderPersistentRaceScene(state, fg, meId, isHost, showDebug) {
      const raceKey = `${state.roundNumber}_${fg.raceIndex}_${fg.track.type}_${fg.runners.length}_${showDebug ? 'd' : 'n'}`;
      const needsMount = this.mountedMode !== 'race' || this.mountedRaceKey !== raceKey || !this.stageRefs;

      if (needsMount) {
        this.mountedMode = 'race';
        this.mountedRaceKey = raceKey;
        this.camInitialized = false;
        this.lastOffscreenSig = '';
        this.syncVisualPositionsFromState(fg.runners);
        this.mountStadiumDom(state, fg, meId, isHost, showDebug);
        this.startCameraLoop();
      } else if (!this.isPlayingAnim && this.animQueue.length === 0) {
        // Keep authoritative positions locked when no animation is in flight
        this.syncVisualPositionsFromState(fg.runners);
      }

      this.updateStadiumReactiveDom(state, fg, meId, isHost, showDebug);
    },

    mountStadiumDom(state, fg, meId, isHost, showDebug) {
      const track = fg.track;
      const isWild = track.type === 'wild';
      const laneCount = Math.max(1, fg.runners.length);

      // Build lane dividers
      let lanesHtml = '';
      for (let i = 0; i < laneCount; i++) {
        const topPct = (i / laneCount) * 100;
        const hPct = 100 / laneCount;
        lanesHtml += `<div class="fg-lane-strip" style="top:${topPct}%;height:${hPct}%;"></div>`;
      }

      // Build vertical grid lines & every-5 distance signposts
      let gridHtml = '';
      for (let t = 0; t <= TRACK_TILES; t++) {
        const x = tileToX(t);
        const isMajor = t % 5 === 0;
        gridHtml += `<div class="fg-grid-line${isMajor ? ' is-major' : ''}" style="left:${x}px;"></div>`;
        if (isMajor) {
          const label =
            t === 0 ? '🚩 0 起点' : t === 15 ? '🎯 15 半程' : t === 30 ? '🏆 30 终点' : `${t} 格`;
          gridHtml += `<div class="fg-signpost${t === 30 ? ' is-finish-sign' : ''}" style="left:${x}px;">${label}</div>`;
        }
      }

      // Wild track ground decals
      let wildHtml = '';
      if (isWild) {
        for (const s of track.stars) {
          wildHtml += `
            <div class="fg-ground-mark mark-star" style="left:${tileToX(s)}px;">
              <span class="fg-mark-badge">⭐ +1分</span>
              <span style="font-size:22px;">⭐</span>
              <span style="font-size:22px;">⭐</span>
            </div>
          `;
        }
        for (const tr of track.trips) {
          wildHtml += `
            <div class="fg-ground-mark mark-trip" style="left:${tileToX(tr)}px;">
              <span class="fg-mark-badge">🍌 绊倒</span>
              <span style="font-size:22px;">🍌</span>
              <span style="font-size:20px;">💥</span>
            </div>
          `;
        }
        for (const ar of track.arrows) {
          const dirTxt = ar.to > ar.from ? `⏩→${ar.to}` : `⏪→${ar.to}`;
          wildHtml += `
            <div class="fg-ground-mark mark-arrow" style="left:${tileToX(ar.from)}px;">
              <span class="fg-mark-badge">🌀 ${dirTxt}</span>
              <div class="fg-portal-swirl"></div>
              <div class="fg-portal-swirl"></div>
            </div>
          `;
        }
      }

      // Minimap ticks & wild markers
      let minimapTicksHtml = '';
      for (let t = 0; t <= TRACK_TILES; t += 5) {
        const pct = (t / TRACK_TILES) * 100;
        minimapTicksHtml += `<span class="fg-minimap-tick" style="left:${pct}%;">${t === 30 ? '🏁30' : t}</span>`;
      }
      if (isWild) {
        for (const s of track.stars) {
          minimapTicksHtml += `<span class="fg-minimap-special" style="left:${(s / TRACK_TILES) * 100}%;">⭐</span>`;
        }
        for (const tr of track.trips) {
          minimapTicksHtml += `<span class="fg-minimap-special" style="left:${(tr / TRACK_TILES) * 100}%;">🍌</span>`;
        }
        for (const ar of track.arrows) {
          minimapTicksHtml += `<span class="fg-minimap-special" style="left:${(ar.from / TRACK_TILES) * 100}%;">🌀</span>`;
        }
      }

      // Runner character sprites (sized & spaced cleanly so 6 lanes never overlap or clip!)
      const laneScale = laneCount >= 6 ? 0.84 : laneCount === 5 ? 0.9 : 1;
      const runnersHtml = fg.runners
        .map((r, idx) => {
          const lanePct = 7 + ((idx + 0.5) / laneCount) * 86;
          const color = OWNER_COLORS[(r.ownerSeatIndex ?? idx) % OWNER_COLORS.length];
          const initPos = this.visualPos.has(r.id) ? this.visualPos.get(r.id) : r.pos;
          return `
            <div
              class="fg-runner-actor is-idle"
              data-runner-id="${r.id}"
              style="left:${tileToX(initPos)}px;top:${lanePct.toFixed(1)}%;--owner-color:${color};--lane-scale:${laneScale};z-index:${10 + idx};"
              title="点击查看 ${UI.escapeHtml(r.name)} 能力卡"
            >
              <div class="fg-actor-turn-arrow">▼</div>
              <div class="fg-actor-medal"></div>
              <div class="fg-actor-nameplate">
                <span class="fg-actor-owner-dot"></span>
                <span>${UI.escapeHtml(r.name)}·${UI.escapeHtml(r.ownerName)}</span>
              </div>
              <div class="fg-dizzy-stars">⭐💫⭐</div>
              <div class="fg-actor-jinx">🐦</div>
              <div class="fg-actor-rig">
                <div class="fg-actor-head">${P.getPortraitSvg(r.racerId)}</div>
                <div class="fg-actor-torso">
                  <div class="fg-limb fg-arm-l"></div>
                  <div class="fg-limb fg-arm-r"></div>
                  <div class="fg-limb fg-leg-l"></div>
                  <div class="fg-limb fg-leg-r"></div>
                </div>
              </div>
              <div class="fg-actor-ring"></div>
              <div class="fg-actor-shadow"></div>
            </div>
          `;
        })
        .join('');

      // Minimap runner dots
      const minimapDotsHtml = fg.runners
        .map((r, idx) => {
          const color = OWNER_COLORS[(r.ownerSeatIndex ?? idx) % OWNER_COLORS.length];
          const initPos = this.visualPos.has(r.id) ? this.visualPos.get(r.id) : r.pos;
          return `
            <button
              type="button"
              class="fg-minimap-dot"
              data-minimap-runner="${r.id}"
              style="left:${(initPos / TRACK_TILES) * 100}%;border-color:${color};"
              title="跳转查看 ${UI.escapeHtml(r.name)}（${UI.escapeHtml(r.ownerName)}）"
            >${P.getPortraitSvg(r.racerId)}</button>
          `;
        })
        .join('');

      // Animated live ranking rows (persistent DOM positioned by translateY)
      const rankRowsHtml = fg.runners
        .map((r, idx) => {
          const color = OWNER_COLORS[(r.ownerSeatIndex ?? idx) % OWNER_COLORS.length];
          return `
            <div
              class="fg-rank-row"
              data-rank-runner="${r.id}"
              style="--owner-color:${color};transform:translateY(${(r.liveRank - 1) * RANK_ROW_H}px);"
            >
              <span class="fg-rank-num">#${r.liveRank}</span>
              <span class="fg-rank-avatar">${P.getPortraitSvg(r.racerId)}</span>
              <div class="fg-rank-meta">
                <div class="fg-rank-name">${UI.escapeHtml(r.name)}</div>
                <div class="fg-rank-owner">${UI.escapeHtml(r.ownerName)}</div>
              </div>
              <span class="fg-rank-pos">${r.pos}/30</span>
            </div>
          `;
        })
        .join('');

      this.root.innerHTML = `
        <div id="fg-hud-mount" class="fg-hud-bar">${this.buildHudHtml(state, fg, meId)}</div>
        <div id="fg-debug-mount">${showDebug ? this.renderDebugBarHtml(state, fg) : ''}</div>
        <div class="fg-phase-banner">
          <div>
            <div id="fg-phase-title" class="fg-phase-title"></div>
            <div id="fg-phase-sub" class="fg-phase-sub"></div>
          </div>
          <div class="fg-phase-tools">
            <button id="btn-fg-speed" type="button" class="fg-tool-btn" title="切换演出速度 1x / 2x">⚡ 1x</button>
            <button id="btn-fg-lowpower" type="button" class="fg-tool-btn" title="关闭观众动画和尘土特效，适配低端机">🎨 特效开</button>
            ${isHost ? `<button id="btn-fg-fastanim" type="button" class="fg-tool-btn" title="房主开关：跳过跑动动画直接到位，保留能力播报">🎬 快速:关</button>` : ''}
            <span id="fg-inline-timer" class="fg-timer-pill">⏱️ 30s</span>
          </div>
        </div>

        <div class="fg-race-shell">
          <!-- Top Mini Progress Bar -->
          <div class="fg-minimap-bar">
            <div class="fg-minimap-rail">
              <div id="fg-minimap-cam-box" class="fg-minimap-cam-box" aria-hidden="true"></div>
              ${minimapTicksHtml}
              ${minimapDotsHtml}
            </div>
          </div>

          <!-- Split Area: Side-Scrolling Stadium + Live Animated Rankings -->
          <div class="fg-arena-split">
            <div id="fg-stadium-viewport" class="fg-stadium-viewport">
              <div id="fg-stadium-world" class="fg-stadium-world${isWild ? ' is-wild' : ''}" style="width:${WORLD_W}px;">
                <div class="fg-courtyard-bg">
                  <div class="fg-stone-stands">
                    <div class="fg-battlements"></div>
                    <div class="fg-bunting"></div>
                    <div class="fg-crowd-layer back"></div>
                    <div class="fg-crowd-layer"></div>
                    <div class="fg-balustrade"></div>
                  </div>
                </div>

                <div class="fg-track-ground">
                  ${lanesHtml}
                  ${gridHtml}
                  ${wildHtml}
                  <div class="fg-start-line" style="left:${tileToX(0)}px;"></div>
                  <div class="fg-finish-line" style="left:${tileToX(TRACK_TILES)}px;"></div>
                </div>

                <div class="fg-finish-arch" style="left:${tileToX(TRACK_TILES)}px;">
                  <div class="fg-arch-header">🏆 终点拱门</div>
                  <div class="fg-arch-ribbon"></div>
                  <div class="fg-arch-pillars">
                    <div class="fg-arch-pillar"></div>
                    <div class="fg-arch-pillar"></div>
                  </div>
                </div>

                <div id="fg-dust-layer" class="fg-dust-layer"></div>
                <div class="fg-runners-layer">${runnersHtml}</div>
              </div>

              <!-- Central Tumbling Dice Overlay -->
              <div id="fg-center-dice-wrap" class="fg-center-dice-wrap hidden">
                <div id="fg-center-dice-cube" class="fg-center-dice-cube">6</div>
                <div id="fg-center-dice-label" class="fg-center-dice-label">掷骰中...</div>
              </div>

              <!-- Offscreen Edge Indicators -->
              <div id="fg-offscreen-left" class="fg-offscreen-col left"></div>
              <div id="fg-offscreen-right" class="fg-offscreen-col right"></div>

              <!-- Fixed-Scale Camera Zoom, View Mode & Fullscreen HUD (Bottom-Right) -->
              <div id="fg-zoom-hud" class="fg-zoom-hud" role="toolbar" aria-label="视角缩放控制">
                <button id="btn-fg-view-overview" type="button" class="fg-zhud-btn" title="全景模式：整条赛道同框">全景</button>
                <button id="btn-fg-view-follow" type="button" class="fg-zhud-btn" title="跟随当前行动选手">跟随</button>
                <span class="fg-zhud-sep" aria-hidden="true"></span>
                <button id="btn-fg-zoom-out" type="button" class="fg-zhud-step" title="缩小" aria-label="缩小">−</button>
                <input
                  id="fg-zoom-slider"
                  class="fg-zhud-slider"
                  type="range"
                  min="50"
                  max="200"
                  step="5"
                  value="${Math.round(this.userZoom * 100)}"
                  aria-label="缩放比例"
                />
                <button id="btn-fg-zoom-in" type="button" class="fg-zhud-step" title="放大" aria-label="放大">+</button>
                <span id="fg-zoom-pct" class="fg-zhud-pct">${Math.round(this.userZoom * 100)}%</span>
                <span class="fg-zhud-sep" aria-hidden="true"></span>
                <button id="btn-fg-fullscreen" type="button" class="fg-zhud-btn fg-zhud-fs" title="全屏显示赛道场景">⛶ 全屏</button>
              </div>

              <!-- Arena Confetti Layer -->
              <div id="fg-arena-confetti" class="fg-arena-confetti"></div>

              <!-- Slide-Out Race Podium Panel -->
              <div id="fg-podium-slideover" class="fg-podium-slideover hidden"></div>
            </div>

            <!-- Live Animated Rankings Sidebar -->
            <aside class="fg-ranking-panel">
              <div class="fg-ranking-head">
                <span>🏅 实时名次</span>
                <span style="font-size:10px;opacity:0.8;">点击看能力</span>
              </div>
              <div id="fg-ranking-list" class="fg-ranking-list" style="min-height:${laneCount * RANK_ROW_H + 8}px;">
                <div style="height:${laneCount * RANK_ROW_H}px;pointer-events:none;"></div>
                ${rankRowsHtml}
              </div>
            </aside>
          </div>

          <!-- Bottom Turn Info & Dice Action Bar -->
          <div class="fg-race-controls">
            <div class="fg-turn-info">
              <div id="fg-turn-avatar" class="fg-turn-avatar"></div>
              <div>
                <div id="fg-turn-name" style="font-size:14px;font-weight:900;"></div>
                <div id="fg-turn-desc" style="font-size:11.5px;color:#d6cbb3;max-width:440px;"></div>
              </div>
            </div>
            <div class="fg-dice-box">
              <div id="fg-dice-face" class="fg-dice-face">?</div>
              <button id="btn-fg-roll-dice" type="button" class="fg-roll-btn" disabled>等待行动...</button>
            </div>
          </div>
        </div>
      `;

      // Cache DOM references
      this.stageRefs = {
        hud: this.root.querySelector('#fg-hud-mount'),
        debugMount: this.root.querySelector('#fg-debug-mount'),
        phaseTitle: this.root.querySelector('#fg-phase-title'),
        phaseSub: this.root.querySelector('#fg-phase-sub'),
        viewport: this.root.querySelector('#fg-stadium-viewport'),
        world: this.root.querySelector('#fg-stadium-world'),
        dustLayer: this.root.querySelector('#fg-dust-layer'),
        confettiLayer: this.root.querySelector('#fg-arena-confetti'),
        centerDiceWrap: this.root.querySelector('#fg-center-dice-wrap'),
        centerDiceCube: this.root.querySelector('#fg-center-dice-cube'),
        centerDiceLabel: this.root.querySelector('#fg-center-dice-label'),
        offLeft: this.root.querySelector('#fg-offscreen-left'),
        offRight: this.root.querySelector('#fg-offscreen-right'),
        minimapCamBox: this.root.querySelector('#fg-minimap-cam-box'),
        overviewBtn: this.root.querySelector('#btn-fg-view-overview'),
        followBtn: this.root.querySelector('#btn-fg-view-follow'),
        zoomOutBtn: this.root.querySelector('#btn-fg-zoom-out'),
        zoomInBtn: this.root.querySelector('#btn-fg-zoom-in'),
        zoomSlider: this.root.querySelector('#fg-zoom-slider'),
        zoomPct: this.root.querySelector('#fg-zoom-pct'),
        fullscreenBtn: this.root.querySelector('#btn-fg-fullscreen'),
        podium: this.root.querySelector('#fg-podium-slideover'),
        turnAvatar: this.root.querySelector('#fg-turn-avatar'),
        turnName: this.root.querySelector('#fg-turn-name'),
        turnDesc: this.root.querySelector('#fg-turn-desc'),
        diceFace: this.root.querySelector('#fg-dice-face'),
        rollBtn: this.root.querySelector('#btn-fg-roll-dice'),
        speedBtn: this.root.querySelector('#btn-fg-speed'),
        lowPowerBtn: this.root.querySelector('#btn-fg-lowpower'),
        fastAnimBtn: this.root.querySelector('#btn-fg-fastanim')
      };

      this.runnerEls.clear();
      this.root.querySelectorAll('.fg-runner-actor').forEach((actor) => {
        const rid = actor.dataset.runnerId;
        this.runnerEls.set(rid, {
          actor,
          medal: actor.querySelector('.fg-actor-medal')
        });
        actor.addEventListener('click', () => {
          if (Date.now() < this.suppressClickUntil) return;
          this.focusRunner(rid, true);
        });
      });

      this.minimapDotEls.clear();
      this.root.querySelectorAll('.fg-minimap-dot').forEach((dot) => {
        const rid = dot.dataset.minimapRunner;
        this.minimapDotEls.set(rid, dot);
        dot.addEventListener('click', () => this.focusRunner(rid, true));
      });

      this.rankRowEls.clear();
      this.root.querySelectorAll('.fg-rank-row').forEach((row) => {
        const rid = row.dataset.rankRunner;
        this.rankRowEls.set(rid, {
          row,
          num: row.querySelector('.fg-rank-num'),
          pos: row.querySelector('.fg-rank-pos')
        });
        row.addEventListener('click', () => this.focusRunner(rid, true));
      });

      // Bind persistent stadium controls
      this.stageRefs.rollBtn?.addEventListener('click', async () => {
        this.stageRefs.rollBtn.disabled = true;
        const res = await this.host.emitGameAction('roll_dice');
        if (!res.ok) {
          UI.showToast(res.error, 'danger');
          this.stageRefs.rollBtn.disabled = false;
        }
      });

      this.stageRefs.speedBtn?.addEventListener('click', () => {
        this.localSpeed = this.localSpeed === 1 ? 2 : 1;
        try {
          localStorage.setItem(SPEED_KEY, String(this.localSpeed));
        } catch (_) {}
        const st = this.host?.getState?.();
        if (st?.me?.isHost) {
          this.host.emitGameAction('set_anim_speed', { speed: this.localSpeed });
        }
        this.updateToolButtons(st);
        UI.showToast(`⚡ 演出速度已切换为 ${this.localSpeed}x`, 'info', 1400);
      });

      this.stageRefs.lowPowerBtn?.addEventListener('click', () => {
        this.lowPower = !this.lowPower;
        saveBoolPref(LOW_POWER_KEY, this.lowPower);
        this.root.classList.toggle('fg-low-power', this.lowPower);
        this.updateToolButtons(this.host?.getState?.());
        UI.showToast(
          this.lowPower ? '🔋 省电模式已开（关闭观众动画与尘土特效）' : '🎨 已恢复完整观众与尘土特效',
          'info',
          1800
        );
      });

      this.stageRefs.fastAnimBtn?.addEventListener('click', async () => {
        const st = this.host?.getState?.();
        const nextVal = !Boolean(st?.settings?.fastAnim);
        const res = await this.host.emitGameAction('set_fast_anim', { enabled: nextVal });
        if (!res.ok) UI.showToast(res.error, 'danger');
      });

      // Bind Zoom / Overview / Follow / Fullscreen HUD buttons
      this.stageRefs.overviewBtn?.addEventListener('click', () => {
        this.setViewMode('overview');
      });

      this.stageRefs.followBtn?.addEventListener('click', () => {
        this.setViewMode('follow');
      });

      this.stageRefs.zoomOutBtn?.addEventListener('click', () => {
        const base = this.viewMode === 'overview' ? this.userZoom : this.userZoom;
        this.setZoom(base - ZOOM_STEP, null, null, false);
      });

      this.stageRefs.zoomInBtn?.addEventListener('click', () => {
        const base = this.viewMode === 'overview' ? this.userZoom : this.userZoom;
        this.setZoom(base + ZOOM_STEP, null, null, false);
      });

      this.stageRefs.zoomSlider?.addEventListener('input', (e) => {
        const val = Number(e.target.value) / 100;
        this.setZoom(val, null, null, false);
      });

      this.stageRefs.fullscreenBtn?.addEventListener('click', () => {
        this.toggleSceneFullscreen();
      });

      this.bindViewportInteractions();
      this.updateZoomHud();
      this.bindDebugButtons(this.stageRefs.debugMount);
    },

    updateToolButtons(state) {
      if (!this.stageRefs) return;
      const spd = this.getEffectiveSpeed(state);
      if (this.stageRefs.speedBtn) {
        this.stageRefs.speedBtn.textContent = `⚡ ${spd}x`;
        this.stageRefs.speedBtn.classList.toggle('is-on', spd === 2);
      }
      if (this.stageRefs.lowPowerBtn) {
        this.stageRefs.lowPowerBtn.textContent = this.lowPower ? '🔋 省电:开' : '🎨 特效:开';
        this.stageRefs.lowPowerBtn.classList.toggle('is-on', this.lowPower);
      }
      if (this.stageRefs.fastAnimBtn) {
        const fast = this.isFastAnimEnabled(state);
        this.stageRefs.fastAnimBtn.textContent = fast ? '🎬 快速:开' : '🎬 快速:关';
        this.stageRefs.fastAnimBtn.classList.toggle('is-on', fast);
      }
    },

    updateStadiumReactiveDom(state, fg, meId, isHost, showDebug) {
      const refs = this.stageRefs;
      if (!refs) return;

      refs.hud.innerHTML = this.buildHudHtml(state, fg, meId);
      if (showDebug && refs.debugMount) {
        refs.debugMount.innerHTML = this.renderDebugBarHtml(state, fg);
        this.bindDebugButtons(refs.debugMount);
      }
      this.updateToolButtons(state);

      const track = fg.track;
      const isWild = track.type === 'wild';
      const curRunner = fg.runners.find((r) => r.id === fg.currentRunnerId) || fg.runners[0];
      const isMyTurn = state.phase === 'RACE_TURN' && curRunner && curRunner.ownerId === meId;

      // Resume auto-follow automatically when local player's turn starts after free panning
      if (!this.wasMyTurn && isMyTurn && this.viewMode === 'free') {
        this.viewMode = 'follow';
        this.manualFocusRunnerId = null;
        saveZoomPref(this.userZoom, 'follow');
        this.updateZoomHud();
      }
      this.wasMyTurn = isMyTurn;

      const myOracleNotes = Object.entries(fg.myOraclePredictions || {})
        .map(([, predId]) => {
          const target = fg.runners.find((r) => r.id === predId);
          return target ? `🔮 你的预言：${target.name}(${target.ownerName})` : '';
        })
        .filter(Boolean)
        .join(' · ');

      refs.phaseTitle.textContent = `${isWild ? '🔥' : '🌿'} 第 ${fg.raceNumber}/${fg.totalRaces} 场 · ${track.name}（🥇+${fg.medals.gold} / 🥈+${fg.medals.silver}）`;
      refs.phaseSub.textContent =
        state.phase === 'RACE_RESULT'
          ? '🏁 本场冲线完成！查看颁奖结算面板'
          : state.phase === 'ABILITY_PROMPT' && fg.activePrompt
          ? `⏳ 等待 ${fg.activePrompt.playerName} 响应【${fg.activePrompt.title}】...`
          : isMyTurn
          ? `👉 轮到你的【${curRunner.name}】！点击下方掷骰前进！${myOracleNotes ? ` · ${myOracleNotes}` : ''}`
          : `⏳ 当前行动：${curRunner?.name || ''}（${curRunner?.ownerName || ''}）${myOracleNotes ? ` · ${myOracleNotes}` : ''}`;

      // Update each runner actor state, minimap dot highlight, and animated rank row translateY
      for (const r of fg.runners) {
        const entry = this.runnerEls.get(r.id);
        if (entry) {
          entry.actor.classList.toggle('is-current', Boolean(r.isCurrent));
          entry.actor.classList.toggle('is-tripped', Boolean(r.tripped));
          entry.actor.classList.toggle('is-jinxed', Boolean(r.jinxed));
          if (!entry.actor.classList.contains('is-running')) {
            entry.actor.classList.toggle('is-idle', !r.tripped);
          }
          entry.medal.textContent = r.finishRank === 1 ? '🥇' : r.finishRank === 2 ? '🥈' : '';
        }

        const dot = this.minimapDotEls.get(r.id);
        if (dot) {
          dot.classList.toggle('is-current', Boolean(r.isCurrent));
        }

        const rankEntry = this.rankRowEls.get(r.id);
        if (rankEntry) {
          rankEntry.row.style.transform = `translateY(${(r.liveRank - 1) * RANK_ROW_H}px)`;
          rankEntry.row.classList.toggle('is-active', Boolean(r.isCurrent));
          rankEntry.row.classList.toggle('is-finished', Boolean(r.finished));
          rankEntry.num.textContent = r.finishRank === 1 ? '🥇' : r.finishRank === 2 ? '🥈' : `#${r.liveRank}`;
          const stIcon = r.tripped ? '💫' : r.jinxed ? '🐦' : '';
          rankEntry.pos.textContent = r.finished ? '终点' : `${r.pos}/30${stIcon}`;
        }
      }

      // Bottom turn card & dice button
      if (curRunner) {
        refs.turnAvatar.innerHTML = P.getPortraitSvg(curRunner.racerId);
        refs.turnName.innerHTML = `${UI.escapeHtml(curRunner.name)} <span style="font-size:12px;color:#fde68a;">(${UI.escapeHtml(curRunner.ownerName)})</span> ${
          curRunner.copiedFromName
            ? `<span class="fg-mini-pill bonus">复制:${UI.escapeHtml(curRunner.copiedFromName)}</span>`
            : ''
        }`;
        refs.turnDesc.textContent = curRunner.effectiveDesc || '';
      }
      refs.diceFace.textContent = fg.lastDice ? String(fg.lastDice.value) : '?';
      refs.rollBtn.disabled = !isMyTurn;
      refs.rollBtn.textContent = isMyTurn ? '🎲 掷骰前进！' : '等待行动...';

      // Slide-out Race Podium Panel on RACE_RESULT
      if (state.phase === 'RACE_RESULT' && fg.lastRaceSummary) {
        const s = fg.lastRaceSummary;
        const bonusHtml = (s.bonusNotes || []).length
          ? `<div style="margin:6px 0;padding:7px 10px;background:rgba(250,204,21,0.14);border-radius:8px;border:1px solid #facc15;font-size:12px;">
              ${s.bonusNotes.map((n) => `<div>${UI.escapeHtml(n)}</div>`).join('')}
            </div>`
          : '';
        refs.podium.innerHTML = `
          <div>
            <div style="font-size:16px;font-weight:900;color:#fde047;margin-bottom:6px;">
              🏆 第 ${s.raceNumber}/${s.totalRaces} 场【${s.trackName}】颁奖台
            </div>
            <div class="fg-podium-row">
              ${
                s.gold
                  ? `<div class="fg-podium-card gold">
                      <div style="font-size:16px;font-weight:900;">🥇 金牌 +${s.goldPoints}分</div>
                      ${P.getPortraitSvg(s.gold.racerId)}
                      <div style="font-size:14px;font-weight:900;">${UI.escapeHtml(s.gold.racerName)}</div>
                      <div style="font-size:11px;color:#5a3e22;">${s.gold.ownerAvatar} ${UI.escapeHtml(s.gold.ownerName)}</div>
                    </div>`
                  : ''
              }
              ${
                s.silver
                  ? `<div class="fg-podium-card silver">
                      <div style="font-size:16px;font-weight:900;">🥈 银牌 +${s.silverPoints}分</div>
                      ${P.getPortraitSvg(s.silver.racerId)}
                      <div style="font-size:14px;font-weight:900;">${UI.escapeHtml(s.silver.racerName)}</div>
                      <div style="font-size:11px;color:#5a3e22;">${s.silver.ownerAvatar} ${UI.escapeHtml(s.silver.ownerName)}</div>
                    </div>`
                  : ''
              }
            </div>
            ${bonusHtml}
          </div>
          <div style="text-align:center;margin-top:8px;">
            ${
              isHost
                ? `<button id="btn-fg-next-race" type="button" class="btn btn-primary btn-block">${s.isFinalRace ? '👑 揭晓本届总冠军！' : `➡️ 进入第 ${s.raceNumber + 1} 场秘密派人`}</button>`
                : `<div style="font-size:12px;color:#fde68a;font-weight:700;">⏳ 等待房主继续下一场...</div>`
            }
          </div>
        `;
        refs.podium.classList.remove('hidden');
        refs.podium.querySelector('#btn-fg-next-race')?.addEventListener('click', async (e) => {
          e.currentTarget.disabled = true;
          const res = await this.host.emitGameAction('next_race');
          if (!res.ok) {
            UI.showToast(res.error, 'danger');
            e.currentTarget.disabled = false;
          }
        });
      } else {
        refs.podium.classList.add('hidden');
      }
    },

    // ==================== SEALED RACER AUCTION (PERSISTENT SHELL) ====================

    renderPersistentAuctionScene(state, fg, meId) {
      const a = fg.auction;
      if (!a) return;

      // Reconnect guard: if initial snapshot is already AUCTION_REVEAL, suppress replay FX
      if (!this.hasSeenAuctionState) {
        this.hasSeenAuctionState = true;
        this.lastAuctionBudget = typeof a.myBudget === 'number' ? a.myBudget : null;
        if (state.phase === 'AUCTION_REVEAL' && a.result?.auctionId) {
          this.lastRevealedAuctionId = a.result.auctionId;
        }
      }

      // Reset per-attempt local target & clamp bid amount when a new auctionId opens
      if (this.activeAuctionId !== a.auctionId) {
        this.activeAuctionId = a.auctionId;
        this.isSubmittingBid = false;
        this.lastAuctionCardsSig = '';
        this.lastAuctionRevealSig = '';
        if (a.myBid) {
          this.selectedAuctionRacerId = a.myBid.racerId;
          this.auctionBidAmount = a.myBid.amount;
        } else {
          if (!a.revealed.some((r) => r.id === this.selectedAuctionRacerId)) {
            this.selectedAuctionRacerId = a.revealed[0]?.id || null;
          }
          const defaultAmt = Math.min(a.maxBid || 1, Math.max(1, Math.round((a.myBudget || 10) / Math.max(1, a.totalRounds - a.round + 1))));
          this.auctionBidAmount = Math.max(1, Math.min(a.maxBid || 1, defaultAmt));
        }
      } else if (a.canBid && a.maxBid > 0) {
        this.auctionBidAmount = Math.max(1, Math.min(a.maxBid, this.auctionBidAmount));
        if (this.selectedAuctionRacerId && !a.revealed.some((r) => r.id === this.selectedAuctionRacerId)) {
          this.selectedAuctionRacerId = a.revealed[0]?.id || null;
        }
      }

      if (this.mountedMode !== 'auction' || !this.auctionRefs) {
        this.mountedMode = 'auction';
        this.mountAuctionDom();
      }

      this.updateAuctionDom(state, fg, meId);

      // Budget floating delta popup when myBudget drops after winning a bid
      if (typeof a.myBudget === 'number' && typeof this.lastAuctionBudget === 'number' && a.myBudget !== this.lastAuctionBudget) {
        const delta = a.myBudget - this.lastAuctionBudget;
        this.spawnAuctionCoinFloat(this.auctionRefs?.budgetAnchor, delta);
      }
      if (typeof a.myBudget === 'number') {
        this.lastAuctionBudget = a.myBudget;
      }

      if (state.phase === 'AUCTION_REVEAL' && a.result) {
        this.triggerAuctionRevealFxIfNeeded(a.result, state);
      }
    },

    mountAuctionDom() {
      this.root.innerHTML = `
        <div class="fg-auction-shell">
          <header class="fg-auction-topbar">
            <div class="fg-auction-budget-group">
              <div id="fg-budget-anchor" class="fg-budget-pill">
                <span class="fg-bp-icon">💰</span>
                <span class="fg-bp-label">预算</span>
                <strong id="fg-auc-budget" class="fg-bp-val">100</strong>
                <span id="fg-auc-reserve" class="fg-bp-sub">保底留3</span>
              </div>
              <div id="fg-auc-round-pill" class="fg-round-pill">第 1/4 轮 · 剩 3 轮</div>
              <span id="fg-auc-attempt-chip" class="fg-attempt-chip">🔨 首拍</span>
            </div>
            <div class="fg-auction-top-right">
              <span id="fg-auc-progress" class="fg-progress-pill">🔒 已出价 0/0 人</span>
              <span id="fg-auc-timer" class="fg-timer-pill">⏱️ 30s</span>
            </div>
          </header>

          <div class="fg-auction-roster-bar">
            <span id="fg-auc-roster-label" class="fg-roster-bar-lbl">🎒 已竞得 (0/4)</span>
            <div id="fg-auc-roster-list" class="fg-roster-mini-list"></div>
          </div>

          <section id="fg-auc-seats" class="fg-auction-seats" aria-label="竞拍座位"></section>

          <div id="fg-auc-stage" class="fg-auction-stage">
            <div id="fg-auc-notice" class="fg-auction-notice"></div>
            <div id="fg-auc-cards" class="fg-auction-cards-wrap"></div>
            <div id="fg-auc-reveal" class="fg-reveal-board hidden"></div>
          </div>

          <section id="fg-auc-dock" class="fg-auction-bid-dock" aria-label="出价控制台">
            <div class="fg-bid-dock-head">
              <span id="fg-bid-target-lbl" class="fg-bid-target-lbl">🎯 请先点选上方选手</span>
              <div class="fg-bid-amount-readout">
                <span>出价</span>
                <strong id="fg-bid-amount-num">10</strong>
                <span>金币</span>
              </div>
            </div>
            <div class="fg-bid-controls-row">
              <input id="fg-bid-slider" class="fg-bid-slider" type="range" min="1" max="97" value="10" />
              <div id="fg-bid-presets" class="fg-bid-presets">
                <button type="button" class="fg-preset-btn" data-bid-preset="1">1</button>
                <button type="button" class="fg-preset-btn" data-bid-preset="5">5</button>
                <button type="button" class="fg-preset-btn" data-bid-preset="10">10</button>
                <button type="button" class="fg-preset-btn" data-bid-preset="20">20</button>
                <button type="button" class="fg-preset-btn is-allin" data-bid-preset="max">全下</button>
              </div>
            </div>
            <button id="fg-btn-submit-bid" type="button" class="fg-btn-submit-bid">🔨 确认密封出价</button>
            <div id="fg-bid-locked-msg" class="fg-bid-locked-msg hidden"></div>
          </section>

          <div id="fg-auc-fx-layer" class="fg-auction-fx-layer" aria-hidden="true"></div>
        </div>
      `;

      const q = (sel) => this.root.querySelector(sel);
      this.auctionRefs = {
        shell: q('.fg-auction-shell'),
        budgetAnchor: q('#fg-budget-anchor'),
        budgetVal: q('#fg-auc-budget'),
        reserveSub: q('#fg-auc-reserve'),
        roundPill: q('#fg-auc-round-pill'),
        attemptChip: q('#fg-auc-attempt-chip'),
        progressPill: q('#fg-auc-progress'),
        timerPill: q('#fg-auc-timer'),
        rosterLabel: q('#fg-auc-roster-label'),
        rosterList: q('#fg-auc-roster-list'),
        seats: q('#fg-auc-seats'),
        stage: q('#fg-auc-stage'),
        notice: q('#fg-auc-notice'),
        cardsWrap: q('#fg-auc-cards'),
        revealBoard: q('#fg-auc-reveal'),
        dock: q('#fg-auc-dock'),
        targetLbl: q('#fg-bid-target-lbl'),
        amountNum: q('#fg-bid-amount-num'),
        slider: q('#fg-bid-slider'),
        presets: q('#fg-bid-presets'),
        btnSubmit: q('#fg-btn-submit-bid'),
        lockedMsg: q('#fg-bid-locked-msg'),
        fxLayer: q('#fg-auc-fx-layer')
      };

      // Delegated racer card select & inspect inside cardsWrap
      this.auctionRefs.cardsWrap.addEventListener('click', (e) => {
        const inspectBtn = e.target.closest('[data-inspect-racer]');
        if (inspectBtn) {
          e.stopPropagation();
          const st = this.host?.getState?.();
          const found = (st?.freakGames?.racersCatalog || []).find((x) => x.id === inspectBtn.dataset.inspectRacer);
          if (found) this.openInspectModal(found);
          return;
        }
        const card = e.target.closest('.fg-racer-card[data-racer-id]');
        if (!card) return;
        const st = this.host?.getState?.();
        const a = st?.freakGames?.auction;
        if (!a || st.phase !== 'AUCTION' || !a.canBid) return;
        this.selectedAuctionRacerId = card.dataset.racerId;
        SFX.voteCast?.();
        this.syncAuctionSelectionVisuals(a);
        this.updateAuctionBidDock(st, a);
      });

      // Delegated inspect inside roster bar & reveal board
      this.auctionRefs.rosterList.addEventListener('click', (e) => {
        const chip = e.target.closest('[data-inspect-racer]');
        if (!chip) return;
        const st = this.host?.getState?.();
        const found = (st?.freakGames?.racersCatalog || []).find((x) => x.id === chip.dataset.inspectRacer);
        if (found) this.openInspectModal(found);
      });

      // Slider input (no full re-render!)
      this.auctionRefs.slider.addEventListener('input', () => {
        const st = this.host?.getState?.();
        const a = st?.freakGames?.auction;
        if (!a || !a.canBid) return;
        this.auctionBidAmount = Math.max(1, Math.min(a.maxBid, Number(this.auctionRefs.slider.value) || 1));
        this.updateAuctionBidDock(st, a);
      });

      // Quick amount presets: 1 / 5 / 10 / 20 / 全下(maxBid)
      this.auctionRefs.presets.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-bid-preset]');
        if (!btn || btn.disabled) return;
        const st = this.host?.getState?.();
        const a = st?.freakGames?.auction;
        if (!a || !a.canBid || a.maxBid < 1) return;
        const raw = btn.dataset.bidPreset;
        this.auctionBidAmount = raw === 'max' ? a.maxBid : Math.min(a.maxBid, Number(raw) || 1);
        SFX.cardFlipCrisp?.();
        this.updateAuctionBidDock(st, a);
      });

      // Confirm sealed bid
      this.auctionRefs.btnSubmit.addEventListener('click', () => {
        this.submitAuctionBid();
      });
    },

    async submitAuctionBid() {
      const st = this.host?.getState?.();
      const a = st?.freakGames?.auction;
      if (!a || st.phase !== 'AUCTION' || !a.canBid || this.isSubmittingBid) return;
      if (!this.selectedAuctionRacerId) {
        UI.showToast('请先点选一位竞拍目标选手', 'warn', 2000);
        return;
      }
      const amount = Math.max(1, Math.min(a.maxBid, Math.round(Number(this.auctionBidAmount) || 1)));
      this.isSubmittingBid = true;
      this.updateAuctionBidDock(st, a);
      const res = await this.host.emitGameAction('submit_bid', {
        auctionId: a.auctionId,
        racerId: this.selectedAuctionRacerId,
        amount
      });
      this.isSubmittingBid = false;
      if (!res.ok) {
        UI.showToast(res.error || '出价失败', 'danger', 2600);
        const latest = this.host?.getState?.();
        if (latest?.freakGames?.auction) this.updateAuctionBidDock(latest, latest.freakGames.auction);
      } else {
        SFX.bidLock?.();
      }
    },

    syncAuctionSelectionVisuals(a) {
      if (!this.auctionRefs?.cardsWrap) return;
      const pickedId = a.myBid ? a.myBid.racerId : this.selectedAuctionRacerId;
      this.auctionRefs.cardsWrap.querySelectorAll('.fg-racer-card[data-racer-id]').forEach((card) => {
        const rid = card.dataset.racerId;
        const isSel = rid === pickedId && (a.canBid || Boolean(a.myBid));
        card.classList.toggle('is-selected', isSel);
        card.classList.toggle('is-bid-locked', Boolean(a.myBid && rid === a.myBid.racerId));
        let badge = card.querySelector('.fg-bid-card-badge');
        if (a.myBid && rid === a.myBid.racerId) {
          if (!badge) {
            badge = document.createElement('div');
            badge.className = 'fg-bid-card-badge is-locked';
            card.appendChild(badge);
          }
          badge.className = 'fg-bid-card-badge is-locked';
          badge.textContent = `🔒 已出 ${a.myBid.amount} 金币`;
        } else if (isSel) {
          if (!badge) {
            badge = document.createElement('div');
            badge.className = 'fg-bid-card-badge';
            card.appendChild(badge);
          }
          badge.className = 'fg-bid-card-badge';
          badge.textContent = '🎯 竞拍目标';
        } else if (badge) {
          badge.remove();
        }
      });
    },

    updateAuctionBidDock(state, a) {
      const refs = this.auctionRefs;
      if (!refs) return;
      const isAuction = state.phase === 'AUCTION';
      const isReveal = state.phase === 'AUCTION_REVEAL';
      const controlsRow = refs.dock.querySelector('.fg-bid-controls-row');
      const headRow = refs.dock.querySelector('.fg-bid-dock-head');

      if (isAuction && a.canBid && a.maxBid >= 1) {
        headRow.classList.remove('hidden');
        controlsRow.classList.remove('hidden');
        refs.btnSubmit.classList.remove('hidden');
        refs.lockedMsg.classList.add('hidden');

        const targetRacer = (a.revealed || []).find((r) => r.id === this.selectedAuctionRacerId);
        refs.targetLbl.innerHTML = targetRacer
          ? `🎯 已选目标：<strong>${UI.escapeHtml(targetRacer.name)}</strong>（上限 ${a.maxBid} 金币）`
          : '👆 请先点选上方一名候选选手';
        refs.amountNum.textContent = String(this.auctionBidAmount);

        refs.slider.min = '1';
        refs.slider.max = String(a.maxBid);
        refs.slider.value = String(this.auctionBidAmount);
        refs.slider.disabled = this.isSubmittingBid;

        refs.presets.querySelectorAll('[data-bid-preset]').forEach((btn) => {
          const raw = btn.dataset.bidPreset;
          if (raw === 'max') {
            btn.textContent = `全下(${a.maxBid})`;
            btn.disabled = this.isSubmittingBid || a.maxBid < 1;
            btn.classList.toggle('is-active', this.auctionBidAmount === a.maxBid);
          } else {
            const v = Number(raw);
            btn.disabled = this.isSubmittingBid || v > a.maxBid;
            btn.classList.toggle('is-active', this.auctionBidAmount === v);
          }
        });

        refs.btnSubmit.disabled = !targetRacer || this.isSubmittingBid;
        refs.btnSubmit.textContent = this.isSubmittingBid
          ? '⏳ 提交出价中…'
          : targetRacer
            ? `🔨 确认出价：${targetRacer.name} · ${this.auctionBidAmount} 金币`
            : '👆 请先点选选手';
      } else {
        headRow.classList.add('hidden');
        controlsRow.classList.add('hidden');
        refs.btnSubmit.classList.add('hidden');
        refs.lockedMsg.classList.remove('hidden');

        if (isReveal && a.result) {
          const myRes = a.result.bids.find((b) => b.playerId === state.me?.id);
          if (myRes?.won) {
            const wonRacer = (state.freakGames?.racersCatalog || []).find((r) => r.id === myRes.racerId);
            refs.lockedMsg.className = 'fg-bid-locked-msg is-won';
            refs.lockedMsg.textContent = `🏆 竞拍成功！你以 ${myRes.amount} 金币将【${wonRacer?.name || '选手'}】收入阵容！`;
          } else if (myRes) {
            refs.lockedMsg.className = 'fg-bid-locked-msg is-lost';
            refs.lockedMsg.textContent = `🔄 本次出价 ${myRes.amount} 金币落选（金币未扣），即将进入补选！`;
          } else {
            refs.lockedMsg.className = 'fg-bid-locked-msg';
            refs.lockedMsg.textContent = a.result.remainingCount > 0
              ? `🔨 揭晓完成 · 尚有 ${a.result.remainingCount} 名玩家即将进入补选…`
              : '🔨 本轮全员竞得 · 即将进入下一阶段…';
          }
        } else if (a.myBid) {
          const targetRacer = (a.revealed || []).find((r) => r.id === a.myBid.racerId);
          refs.lockedMsg.className = 'fg-bid-locked-msg is-submitted';
          refs.lockedMsg.textContent = `✅ 已密封出价：${targetRacer?.name || '选手'} · ${a.myBid.amount} 金币 · 等待其余玩家（已出价 ${a.submittedCount}/${a.eligibleCount} 人）`;
        } else if (state.me?.spectator) {
          refs.lockedMsg.className = 'fg-bid-locked-msg';
          refs.lockedMsg.textContent = `👀 观战中 · 当前竞拍进度：已出价 ${a.submittedCount}/${a.eligibleCount} 人`;
        } else {
          refs.lockedMsg.className = 'fg-bid-locked-msg is-won';
          refs.lockedMsg.textContent = `✅ 本轮你已成功竞得选手，正在等待落选玩家补选（已出价 ${a.submittedCount}/${a.eligibleCount} 人）`;
        }
      }
    },

    updateAuctionDom(state, fg, meId) {
      const refs = this.auctionRefs;
      const a = fg.auction;
      if (!refs || !a) return;

      const remainRounds = Math.max(0, a.totalRounds - a.round);
      const isRebid = a.attempt > 1;
      const isReveal = state.phase === 'AUCTION_REVEAL' && Boolean(a.result);

      // 1. Sticky Top Budget, Rounds & Progress HUD
      refs.budgetVal.textContent = a.myBudget === null ? '观战' : `${a.myBudget}`;
      refs.reserveSub.textContent =
        a.myBudget === null
          ? ''
          : remainRounds > 0
            ? `留${a.reserve}保底 · 上限${a.canBid ? a.maxBid : 0}`
            : `终轮可全下`;
      refs.roundPill.textContent = `第 ${a.round}/${a.totalRounds} 轮 · 剩 ${remainRounds} 轮`;
      refs.attemptChip.textContent = isReveal
        ? '🔨 揭晓中'
        : isRebid
          ? `🔄 补选 #${a.attempt - 1}`
          : '🔨 首拍';
      refs.attemptChip.className = `fg-attempt-chip${isRebid ? ' is-rebid' : ''}${isReveal ? ' is-reveal' : ''}`;
      refs.progressPill.textContent = isReveal
        ? `📣 全员亮价 (${a.result.bids.length} 人)`
        : `🔒 已出价 ${a.submittedCount}/${a.eligibleCount} 人`;

      // 2. Permanent My Roster Bar
      const myRoster = fg.myRoster || [];
      refs.rosterLabel.textContent = `🎒 已竞得 (${myRoster.length}/${a.totalRounds})`;
      refs.rosterList.innerHTML = myRoster.length
        ? myRoster
            .map(
              (r) => `
            <button type="button" class="fg-roster-mini-chip" data-inspect-racer="${r.racerId}" title="第 ${r.pickedBatch || '?'} 轮竞得 · 点击查看">
              ${P.getPortraitSvg(r.racerId)}
              <span>${UI.escapeHtml(r.name)}</span>
              <em class="fg-roster-round-tag">R${r.pickedBatch || ''}</em>
            </button>
          `
            )
            .join('')
        : '<span class="fg-roster-empty">尚未竞得选手 · 每人 100 金币竞拍 4 名选手</span>';

      // 3. Uniform Player Seats Strip (STRICTLY IDENTICAL during AUCTION — zero per-seat bid markers!)
      const seated = (state.players || []).filter((p) => !p.spectator);
      const rosterCounts = fg.rosterCounts || {};
      const revealBidsById = isReveal
        ? new Map((a.result.bids || []).map((b) => [b.playerId, b]))
        : null;

      refs.seats.innerHTML = seated
        .map((p) => {
          const count = rosterCounts[p.id]?.total ?? 0;
          const isMe = p.id === meId;
          const revBid = revealBidsById?.get(p.id);
          // During AUCTION: ZERO class differences between submitted and unsubmitted players!
          const seatCls = [
            'fg-auc-seat',
            isReveal && revBid?.won ? 'is-reveal-winner' : '',
            isReveal && revBid && !revBid.won ? 'is-reveal-loser' : ''
          ]
            .filter(Boolean)
            .join(' ');
          return `
            <div class="${seatCls}" data-fg-auction-seat="${p.id}">
              <span class="fg-auc-seat-av">${p.avatar}</span>
              <div class="fg-auc-seat-meta">
                <div class="fg-auc-seat-name">${UI.escapeHtml(p.nickname)}${isMe ? '<span class="fg-auc-me-tag">我</span>' : ''}</div>
                <div class="fg-auc-seat-count">阵容 ${count}/${a.totalRounds}</div>
              </div>
              ${
                isReveal && revBid
                  ? `<span class="fg-auc-seat-res ${revBid.won ? 'is-win' : 'is-lose'}">${
                      revBid.won ? `🏆 -${revBid.amount}💰` : `落选`
                    }</span>`
                  : ''
              }
            </div>
          `;
        })
        .join('');

      // 4. Central Notice Banner + Revealed Cards vs Reveal Board
      if (isReveal) {
        const res = a.result;
        refs.notice.className = `fg-auction-notice ${res.remainingCount > 0 ? 'is-rebid' : 'is-success'}`;
        refs.notice.innerHTML = res.remainingCount > 0
          ? `🔨 第 ${res.round} 轮${res.attempt > 1 ? `补选 #${res.attempt - 1}` : '首拍'}揭晓！<strong>${res.remainingCount} 名落选玩家即将进入补选</strong>（同目标最高者得，平局随机抽签）`
          : `🎉 第 ${res.round} 轮竞拍全部成交！即将进入${res.round < a.totalRounds ? `第 ${res.round + 1} 轮竞拍` : '第一场秘密派人'}…`;

        refs.cardsWrap.classList.add('hidden');
        refs.revealBoard.classList.remove('hidden');

        const revSig = `${res.auctionId}_${res.bids.length}`;
        if (this.lastAuctionRevealSig !== revSig) {
          this.lastAuctionRevealSig = revSig;
          const playersById = new Map(seated.map((p) => [p.id, p]));
          const catalogById = new Map((fg.racersCatalog || []).map((r) => [r.id, r]));

          const bidsHtml = res.bids
            .map((b, idx) => {
              const player = playersById.get(b.playerId);
              const racer = catalogById.get(b.racerId);
              const rarity = P.RARITY_META[racer?.rarity] || P.RARITY_META.common;
              const statusText = b.won
                ? b.tied
                  ? `🎲 平局抽中 · -${b.amount} 金币`
                  : `🏆 竞得成功 · -${b.amount} 金币`
                : b.tied
                  ? '⚖️ 平局落选 · 进入补选'
                  : '🔄 落选 · 进入补选';
              return `
                <div class="fg-rev-bid-card ${b.won ? 'is-won' : 'is-lost'}" data-fg-reveal-bid="${b.playerId}" data-fg-reveal-racer="${b.racerId}" style="animation-delay:${idx * 70}ms">
                  <div class="fg-rev-bidder">
                    <span>${player?.avatar || '👤'} ${UI.escapeHtml(player?.nickname || '玩家')}${b.playerId === meId ? ' (我)' : ''}</span>
                    <strong class="fg-rev-price">💰 ${b.amount}</strong>
                  </div>
                  <div class="fg-rev-racer">
                    <div class="fg-rev-portrait">${P.getPortraitSvg(b.racerId)}</div>
                    <div class="fg-rev-racer-info">
                      <div class="fg-rev-racer-name">${UI.escapeHtml(racer?.name || b.racerId)} <span style="color:${rarity.color};font-size:11px;">${rarity.label}</span></div>
                      <div class="fg-rev-racer-desc">${UI.escapeHtml(racer?.desc || '')}</div>
                    </div>
                  </div>
                  <div class="fg-rev-outcome ${b.won ? 'is-won' : 'is-lost'}">${statusText}</div>
                </div>
              `;
            })
            .join('');

          const wonSet = new Set(res.bids.filter((b) => b.won).map((b) => b.racerId));
          const unsoldRacers = (a.revealed || []).filter((r) => !wonSet.has(r.id));
          const unsoldHtml =
            res.remainingCount > 0 && unsoldRacers.length > 0
              ? `
                <div class="fg-rev-unsold-strip">
                  <span class="fg-rev-unsold-lbl">🔄 下次补选候选（${unsoldRacers.length} 名）：</span>
                  ${unsoldRacers
                    .map(
                      (r) =>
                        `<span class="fg-rev-unsold-chip">${P.getPortraitSvg(r.id, '22px')} ${UI.escapeHtml(r.name)}</span>`
                    )
                    .join('')}
                </div>
              `
              : '';

          refs.revealBoard.innerHTML = `<div class="fg-rev-bids-grid">${bidsHtml}</div>${unsoldHtml}`;
        }
      } else {
        refs.cardsWrap.classList.remove('hidden');
        refs.revealBoard.classList.add('hidden');
        refs.notice.className = `fg-auction-notice${isRebid ? ' is-rebid' : ''}`;
        refs.notice.innerHTML = isRebid
          ? a.canBid
            ? `🔄 <strong>补选第 ${a.attempt - 1} 次</strong>：你上轮未竞得，请从余下 ${a.revealed.length} 名选手中重新秘密出价（已出价 ${a.submittedCount}/${a.eligibleCount} 人）`
            : a.myBid
              ? `🔄 <strong>补选第 ${a.attempt - 1} 次</strong>：已锁定你的补选出价，等待其他落选玩家（已出价 ${a.submittedCount}/${a.eligibleCount} 人）`
              : `✅ <strong>补选进行中（第 ${a.attempt - 1} 次）</strong>：你本轮已竞得选手，正在等待 ${a.eligibleCount} 名落选玩家完成补选（已出价 ${a.submittedCount}/${a.eligibleCount} 人）`
          : `🔨 <strong>第 ${a.round}/${a.totalRounds} 轮密封竞拍</strong>：点选目标选手并在下方设定出价，全员提交后同时亮价！<span class="fg-notice-sub">同目标价高者得（平局随机），每轮须为后续轮次各保留 1 金币</span>`;

        const cardsSig = `${a.auctionId}_${a.revealed.map((r) => r.id).join(',')}_${a.canBid ? '1' : '0'}`;
        if (this.lastAuctionCardsSig !== cardsSig) {
          this.lastAuctionCardsSig = cardsSig;
          refs.cardsWrap.innerHTML = (a.revealed || [])
            .map((r) =>
              P.renderRacerCardHtml(r, {
                disabled: !a.canBid && !a.myBid,
                showInspect: true
              })
            )
            .join('');
        }
        this.syncAuctionSelectionVisuals(a);
      }

      this.updateAuctionBidDock(state, a);
    },

    spawnAuctionCoinFloat(anchorEl, delta) {
      const fxLayer = this.auctionRefs?.fxLayer;
      const shell = this.auctionRefs?.shell;
      if (!fxLayer || !shell || !anchorEl || !delta) return;
      const shellRect = shell.getBoundingClientRect();
      const targetRect = anchorEl.getBoundingClientRect();
      if (!shellRect.width || !targetRect.width) return;

      const el = document.createElement('div');
      el.className = `fg-coin-float ${delta < 0 ? 'is-spend' : 'is-gain'}`;
      el.textContent = `${delta > 0 ? '+' : ''}${delta} 金币`;
      el.style.left = `${targetRect.left - shellRect.left + targetRect.width * 0.5}px`;
      el.style.top = `${targetRect.top - shellRect.top + 8}px`;
      fxLayer.appendChild(el);
      this.auctionFxTimers.after(() => el.remove(), 1450);
    },

    triggerAuctionRevealFxIfNeeded(result, state) {
      if (!result?.auctionId || this.lastRevealedAuctionId === result.auctionId) return;
      this.lastRevealedAuctionId = result.auctionId;

      SFX.auctionGavel?.();
      const winners = (result.bids || []).filter((b) => b.won);
      if (winners.length > 0) {
        this.auctionFxTimers.after(() => SFX.coinSpend?.(), 240);
      }

      // Run card flight + floating coin text right after reveal DOM paints
      requestAnimationFrame(() => {
        const refs = this.auctionRefs;
        if (!refs?.fxLayer || !refs?.shell) return;
        const shellRect = refs.shell.getBoundingClientRect();
        if (!shellRect.width) return;
        const catalogById = new Map((state?.freakGames?.racersCatalog || []).map((r) => [r.id, r]));

        winners.forEach((b, idx) => {
          const seatEl = refs.seats.querySelector(`[data-fg-auction-seat="${b.playerId}"]`);
          const bidEl = refs.revealBoard.querySelector(`[data-fg-reveal-bid="${b.playerId}"]`);
          if (seatEl) {
            this.auctionFxTimers.after(() => {
              this.spawnAuctionCoinFloat(seatEl, -b.amount);
            }, 180 + idx * 110);
          }
          if (seatEl && bidEl) {
            const fromRect = bidEl.getBoundingClientRect();
            const toRect = seatEl.getBoundingClientRect();
            const racer = catalogById.get(b.racerId);
            const flyer = document.createElement('div');
            flyer.className = 'fg-auction-fly-card';
            flyer.innerHTML = `${P.getPortraitSvg(b.racerId, '46px')}<span>${UI.escapeHtml(racer?.name || '')}</span>`;
            const sx = fromRect.left - shellRect.left + fromRect.width * 0.5 - 32;
            const sy = fromRect.top - shellRect.top + fromRect.height * 0.5 - 34;
            const dx = toRect.left - shellRect.left + toRect.width * 0.5 - 32;
            const dy = toRect.top - shellRect.top + toRect.height * 0.5 - 34;
            flyer.style.setProperty('--sx', `${sx}px`);
            flyer.style.setProperty('--sy', `${sy}px`);
            flyer.style.setProperty('--dx', `${dx}px`);
            flyer.style.setProperty('--dy', `${dy}px`);
            flyer.style.animationDelay = `${160 + idx * 120}ms`;
            refs.fxLayer.appendChild(flyer);
            this.auctionFxTimers.after(() => flyer.remove(), 1100 + idx * 120);
          }
        });
      });
    },

    // ==================== LINEUP RENDERER (PRESERVED) ====================

    lineupProgress(state) {
      const fg = state.freakGames;
      const total = fg.totalLineupCount ?? state.players.filter(p => !p.spectator).length;
      return `秘密派人进度：已提交 ${fg.submittedCount ?? 0} / ${total} 人`;
    },

    getDisplayLogs(state) {
      const logs = state.logs || [];
      if (state.phase !== 'LINEUP') return logs;
      // Legacy rooms can still carry named submission entries. Never render
      // those rows or their timestamps, even briefly, in either log drawer.
      const visible = logs.filter(({ text }) =>
        !/已(?:经)?\s*(?:秘密\s*)?提交|提交了(?:本场)?(?:出战名单|阵容)/.test(text)
      );
      visible.push({ time: '', tone: 'info', text: this.lineupProgress(state) });
      return visible;
    },

    renderLineupHtml(state, fg, meId) {
      const submitted = Boolean(fg.myLineup);
      const selected = submitted ? fg.myLineup : this.selectedLineupIds;

      const cardsHtml = (fg.myRoster || [])
        .map((r) =>
          P.renderRacerCardHtml(r, {
            used: r.used,
            selected: selected.includes(r.racerId),
            disabled: submitted || r.used,
            satOutLastRace: !r.used && r.racerId === 'benchwarmer' && r.satOutLastRace,
            showInspect: true
          })
        )
        .join('');

      const statusHtml = `<span class="fg-sub-tag">🔒 ${UI.escapeHtml(this.lineupProgress(state))}</span>`;

      return `
        <div class="fg-phase-banner">
          <div>
            <div class="fg-phase-title">🔒 秘密派人 · 第 ${fg.raceNumber}/${fg.totalRaces} 场【${fg.track.name}】</div>
            <div class="fg-phase-sub">
              本场奖牌：🥇 +${fg.medals.gold} 分 / 🥈 +${fg.medals.silver} 分 · 请秘密选择 <strong>${fg.picksPerRace} 名</strong>未出战选手
              ${fg.lastGoldRacerName ? ` · 上场金牌能力：<strong>${UI.escapeHtml(fg.lastGoldRacerName)}</strong>` : ''}
            </div>
          </div>
          <span id="fg-inline-timer" class="fg-timer-pill">⏱️ 30s</span>
        </div>
        <div class="fg-cards-grid">${cardsHtml}</div>
        <div class="fg-lineup-footer">
          <div class="fg-submit-status">${statusHtml}</div>
          <button
            id="btn-fg-submit-lineup"
            type="button"
            class="btn btn-primary btn-lg"
            ${submitted || selected.length !== fg.picksPerRace ? 'disabled' : ''}
          >
            ${submitted ? '✅ 已秘密提交，等待其他玩家...' : `🚀 确认派出（${selected.length}/${fg.picksPerRace}）`}
          </button>
        </div>
      `;
    },

    renderPromptModal(state, fg) {
      const modal = document.getElementById('modal-fg-prompt');
      if (!modal) return;
      const p = fg.activePrompt;
      if (state.phase !== 'ABILITY_PROMPT' || !p || !p.isMine) {
        modal.classList.add('hidden');
        return;
      }

      document.getElementById('fg-prompt-title').textContent = p.title || '能力选择';
      document.getElementById('fg-prompt-desc').textContent = p.desc || '';
      const optsEl = document.getElementById('fg-prompt-options');
      optsEl.innerHTML = (p.options || [])
        .map(
          (opt) => `
          <button type="button" class="fg-prompt-opt" data-fg-choice="${UI.escapeHtml(String(opt.value))}">
            ${opt.racerId ? `<div class="fg-prompt-opt-art">${P.getPortraitSvg(opt.racerId)}</div>` : ''}
            <div>
              <div class="fg-prompt-opt-title">${UI.escapeHtml(opt.label)}</div>
              ${opt.desc ? `<div class="fg-prompt-opt-desc">${UI.escapeHtml(opt.desc)}</div>` : ''}
            </div>
          </button>
        `
        )
        .join('');

      optsEl.querySelectorAll('[data-fg-choice]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          const res = await this.host.emitGameAction('respond_prompt', {
            choice: btn.dataset.fgChoice
          });
          if (!res.ok) {
            UI.showToast(res.error, 'danger');
            btn.disabled = false;
          }
        });
      });

      modal.classList.remove('hidden');
    },

    bindDebugButtons(container) {
      if (!container) return;
      container.querySelectorAll('[data-fg-debug-roll]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const value = Number(btn.dataset.fgDebugRoll);
          const res = await this.host.emitGameAction('debug_action', { cmd: 'force_roll', value });
          if (!res.ok) UI.showToast(res.error, 'danger');
          else UI.showToast(`🛠️ 已锁定下次骰子为 ${value}`, 'info', 1400);
        });
      });
      container.querySelectorAll('[data-fg-debug-cmd]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const cmd = btn.dataset.fgDebugCmd;
          const res = await this.host.emitGameAction('debug_action', { cmd });
          if (!res.ok) UI.showToast(res.error, 'danger');
        });
      });
      container.querySelectorAll('[data-fg-debug-track]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const trackType = btn.dataset.fgDebugTrack;
          const res = await this.host.emitGameAction('debug_action', { cmd: 'set_track', trackType });
          if (!res.ok) UI.showToast(res.error, 'danger');
        });
      });
    },

    bindNonRaceEvents(state, fg) {
      const catalog = fg.racersCatalog || [];

      this.root.querySelectorAll('[data-inspect-racer]').forEach((el) => {
        el.addEventListener('click', (e) => {
          if (el.tagName === 'BUTTON') e.stopPropagation();
          const found = catalog.find((x) => x.id === el.dataset.inspectRacer);
          this.openInspectModal(found);
        });
      });

      if (state.phase === 'LINEUP' && !fg.myLineup) {
        this.root.querySelectorAll('.fg-racer-card:not(.is-used)').forEach((card) => {
          card.addEventListener('click', () => {
            const rid = card.dataset.racerId;
            if (!rid) return;
            const idx = this.selectedLineupIds.indexOf(rid);
            if (idx !== -1) {
              this.selectedLineupIds.splice(idx, 1);
            } else {
              if (this.selectedLineupIds.length >= fg.picksPerRace) {
                this.selectedLineupIds.shift();
              }
              this.selectedLineupIds.push(rid);
            }
            SFX.voteCast?.();
            this.render(state);
          });
        });

        this.root.querySelector('#btn-fg-submit-lineup')?.addEventListener('click', async (e) => {
          e.currentTarget.disabled = true;
          const res = await this.host.emitGameAction('submit_lineup', {
            racerIds: [...this.selectedLineupIds]
          });
          if (!res.ok) {
            UI.showToast(res.error, 'danger');
            e.currentTarget.disabled = false;
          }
        });
      }

      this.bindDebugButtons(this.root);
    },

    renderGameOverStandings(state) {
      const standings = state.freakGames?.standings || [];
      const champ = standings[0];
      const rowsHtml = standings
        .map(
          (s, idx) => `
          <div class="standing-row${idx === 0 ? ' is-winner' : ''}">
            <span class="standing-rank">${idx === 0 ? '👑' : `#${idx + 1}`}</span>
            <span class="standing-name">${s.avatar} ${UI.escapeHtml(s.nickname)}</span>
            <span class="standing-stat">🥇${s.gold} 🥈${s.silver}</span>
            <span class="standing-score"><strong>${s.score} 分</strong></span>
          </div>
        `
        )
        .join('');
      return {
        avatar: champ?.avatar || '🏆',
        title: `${champ ? `${champ.nickname} ` : ''}荣膺怪咖总冠军！`,
        subtitle: `四场平稳/狂野赛道落幕 · 总分 ${champ?.score || 0} 分（🥇${champ?.gold || 0} 🥈${champ?.silver || 0}）`,
        rowsHtml
      };
    }
  };
})();
