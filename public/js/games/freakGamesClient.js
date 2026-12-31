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

      // New Systems UI State (Weather / Secret Items / Spectator Bet / Catalog)
      this.lastWeatherFlipKey = '';
      this.selectedItemUid = null;
      this.selectedItemTargetId = null;
      this.isSubmittingItem = false;
      this.activeItemPhaseId = null;
      this.selectedSpecTargetId = null;
      this.selectedSpecAmount = 10;
      this.catalogFilter = 'new';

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
        <div id="modal-fg-elim" class="modal-backdrop hidden">
          <div class="modal-box" style="max-width:540px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <h2 class="modal-title" style="margin:0;">💐 淘汰大奖赛 · 掌声欢送</h2>
              <span id="fg-elim-timer" class="fg-timer-pill">30s</span>
            </div>
            <p id="fg-elim-desc" class="modal-subtitle" style="margin-top:6px;">
              感谢每一位全力奔跑的选手！请选择 1 名在役选手光荣谢幕，其余选手将继续征战后续比赛：
            </p>
            <div id="fg-elim-options" class="fg-prompt-options"></div>
          </div>
        </div>
        <div id="modal-fg-catalog" class="modal-backdrop hidden">
          <div class="modal-box fg-catalog-modal-box">
            <div class="fg-catalog-head">
              <h2 class="modal-title" style="margin:0;">🏅 怪咖运动员图鉴（42 名原创选手）</h2>
              <button id="btn-fg-catalog-close" type="button" class="btn btn-wood btn-xs">关闭 ✕</button>
            </div>
            <div id="fg-catalog-tabs" class="fg-catalog-tabs"></div>
            <div id="fg-catalog-grid" class="fg-catalog-grid"></div>
          </div>
        </div>
      `;
      document.getElementById('btn-fg-inspect-close')?.addEventListener('click', () => {
        document.getElementById('modal-fg-inspect')?.classList.add('hidden');
      });
      document.getElementById('btn-fg-catalog-close')?.addEventListener('click', () => {
        document.getElementById('modal-fg-catalog')?.classList.add('hidden');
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
      document.getElementById('modal-fg-elim')?.classList.add('hidden');
      document.getElementById('modal-fg-catalog')?.classList.add('hidden');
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
      this.lastWeatherFlipKey = '';
      this.selectedItemUid = null;
      this.selectedItemTargetId = null;
      this.isSubmittingItem = false;
      this.activeItemPhaseId = null;
      this.selectedSpecTargetId = null;
      this.selectedSpecAmount = 10;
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

      const timerSource = fg.activePrompt || fg.eliminationPick || fg.itemPhase || fg.phaseTimer;
      const sec = this.getRemainSec(timerSource?.expiresAt);
      if (sec === null) {
        if (this.topCountdownPill) this.topCountdownPill.classList.add('hidden');
        return;
      }

      const clk = window.PlatformIcons?.inline ? window.PlatformIcons.inline('clock') : '';
      if (this.topCountdownPill) {
        this.topCountdownPill.classList.remove('hidden');
        this.topCountdownPill.innerHTML = `${clk}<span>${sec}s</span>`;
        this.topCountdownPill.classList.toggle('urgent', sec <= 10);
      }

      const inlineTimer = this.root?.querySelector('#fg-inline-timer');
      if (inlineTimer) {
        inlineTimer.innerHTML = `${clk}<span>${sec}s</span>`;
        inlineTimer.classList.toggle('is-urgent', sec <= 10);
      }

      const itemTimer = this.root?.querySelector('#fg-item-phase-timer');
      if (itemTimer) {
        itemTimer.innerHTML = `${clk}<span>${sec}s</span>`;
        itemTimer.classList.toggle('is-urgent', sec <= 10);
      }

      const auctionTimer = this.auctionRefs?.timerPill;
      if (auctionTimer) {
        auctionTimer.innerHTML = `${clk}<span>${sec}s</span>`;
        auctionTimer.classList.toggle('is-urgent', sec <= 10);
      }

      const promptTimer = document.getElementById('fg-prompt-timer');
      if (promptTimer && fg.activePrompt) {
        promptTimer.innerHTML = `${clk}<span>${sec}s</span>`;
        promptTimer.classList.toggle('is-urgent', sec <= 10);
      }

      const elimTimer = document.getElementById('fg-elim-timer');
      if (elimTimer && fg.eliminationPick) {
        elimTimer.innerHTML = `${clk}<span>${sec}s</span>`;
        elimTimer.classList.toggle('is-urgent', sec <= 10);
      }

      if (sec <= 10 && sec > 0 && sec !== this.lastTickSec) {
        this.lastTickSec = sec;
        const isMyTurn =
          (state.phase === 'AUCTION' && Boolean(fg.auction?.canBid)) ||
          (state.phase === 'LINEUP' && !fg.myLineup) ||
          (state.phase === 'ITEM_PHASE' && Boolean(fg.itemPhase?.canSubmit)) ||
          (state.phase === 'ELIMINATION_PICK' && Boolean(fg.eliminationPick?.isMine)) ||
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

    showWeatherFlipStage(weather, raceNumber, durationMs = 2400, fogNoTarget = false) {
      if (!this.stageOverlay || !weather) return;
      if (this.bannerTimer) clearTimeout(this.bannerTimer);
      SFX.cardFlip?.();
      const svg = P.getWeatherSvg ? P.getWeatherSvg(weather.id, '74px') : '';
      const fogNote =
        weather.id === 'magic_fog' && fogNoTarget
          ? '<div class="fg-wf-note">本场无概率类能力选手，迷雾不产生效果</div>'
          : '';
      this.stageOverlay.innerHTML = `
        <div class="fg-weather-flip-card" style="--wf-accent:${weather.color || '#f59e0b'};">
          <div class="fg-wf-ribbon">第 ${raceNumber || 1} 场 · 天气与赛道事件翻牌</div>
          <div class="fg-wf-body">
            <div class="fg-wf-icon">${svg}</div>
            <div class="fg-wf-text">
              <div class="fg-wf-name">${UI.escapeHtml(weather.name)}</div>
              <div class="fg-wf-short">${UI.escapeHtml(weather.short || '')}</div>
              <div class="fg-wf-desc">${UI.escapeHtml(weather.desc || '')}</div>
              ${fogNote}
            </div>
          </div>
        </div>
      `;
      this.stageOverlay.classList.remove('hidden');
      this.bannerTimer = setTimeout(() => {
        if (this.stageOverlay) this.stageOverlay.classList.add('hidden');
        this.bannerTimer = null;
      }, durationMs);
    },

    showItemStage(ev, durationMs = 2200) {
      if (!this.stageOverlay) return;
      if (this.bannerTimer) clearTimeout(this.bannerTimer);
      const itemSvg = P.getItemSvg ? P.getItemSvg(ev.itemId, '62px') : '';
      const isTargeted = Boolean(ev.targetRunnerId && ev.actorRunnerId && ev.targetRunnerId !== ev.actorRunnerId);
      const actorSvg = ev.actorRacerId ? P.getPortraitSvg(ev.actorRacerId, '50px') : '';
      const targetSvg = ev.targetRacerId ? P.getPortraitSvg(ev.targetRacerId, '50px') : '';
      const blockBadge = ev.blocked
        ? `<div class="fg-item-stage-stamp">护身符 / 免疫挡下！</div>`
        : '';

      if (ev.kind === 'item_block') {
        SFX.shieldBlock?.();
        this.stageOverlay.innerHTML = `
          <div class="fg-item-stage-card is-blocked">
            <div class="fg-item-stage-top">护身符自动触发</div>
            <div class="fg-item-stage-flow">
              <div class="fg-item-stage-icon">${P.getItemSvg ? P.getItemSvg('amulet', '64px') : ''}</div>
              ${ev.racerId ? `<div class="fg-item-stage-actor">${P.getPortraitSvg(ev.racerId, '52px')}</div>` : ''}
            </div>
            <div class="fg-item-stage-title">${UI.escapeHtml(ev.title || '护身符自动抵挡！')}</div>
            <div class="fg-item-stage-desc">${UI.escapeHtml(ev.desc || '')}</div>
          </div>
        `;
      } else {
        if (ev.blocked) SFX.shieldBlock?.();
        else SFX.abilityPop?.();
        this.stageOverlay.innerHTML = `
          <div class="fg-item-stage-card${ev.blocked ? ' is-blocked' : ''}">
            <div class="fg-item-stage-top">道具结算演出 · ${UI.escapeHtml(ev.itemName || '道具')}</div>
            <div class="fg-item-stage-flow">
              <div class="fg-item-stage-who">
                ${actorSvg ? `<div class="fg-item-stage-actor">${actorSvg}</div>` : ''}
                <span>${UI.escapeHtml(ev.actorName || '')}</span>
              </div>
              <div class="fg-item-stage-arrow">
                <div class="fg-item-stage-icon">${itemSvg}</div>
                <span class="fg-item-arrow-shaft">${isTargeted ? '━━▶' : '✦'}</span>
              </div>
              ${
                isTargeted
                  ? `<div class="fg-item-stage-who">
                      ${targetSvg ? `<div class="fg-item-stage-actor is-target">${targetSvg}</div>` : ''}
                      <span>${UI.escapeHtml(ev.targetName || '')}</span>
                    </div>`
                  : ''
              }
            </div>
            ${blockBadge}
            <div class="fg-item-stage-desc">${UI.escapeHtml(ev.desc || '')}</div>
          </div>
        `;
      }

      this.stageOverlay.classList.remove('hidden');
      this.bannerTimer = setTimeout(() => {
        if (this.stageOverlay) this.stageOverlay.classList.add('hidden');
        this.bannerTimer = null;
      }, durationMs);
    },

    showRelayHandoffStage(ev, durationMs = 2300) {
      if (!this.stageOverlay) return;
      if (this.bannerTimer) clearTimeout(this.bannerTimer);
      SFX.crowdCheer?.();
      const fromSvg = ev.fromRacerId ? P.getPortraitSvg(ev.fromRacerId, '54px') : '';
      const toSvg = ev.toRacerId ? P.getPortraitSvg(ev.toRacerId, '54px') : '';
      this.stageOverlay.innerHTML = `
        <div class="fg-relay-stage-card">
          <div class="fg-relay-stage-top">第 15 格 · 接力交棒！</div>
          <div class="fg-item-stage-flow">
            <div class="fg-item-stage-who">
              <div class="fg-item-stage-actor">${fromSvg}</div>
              <span>第一棒 · ${UI.escapeHtml(ev.fromRacerName || '')}</span>
            </div>
            <div class="fg-relay-baton-bridge">
              <div class="fg-relay-baton-bar"></div>
              <span>交棒 ▶</span>
            </div>
            <div class="fg-item-stage-who">
              <div class="fg-item-stage-actor is-leg2">${toSvg}</div>
              <span>第二棒 · ${UI.escapeHtml(ev.toRacerName || '')}</span>
            </div>
          </div>
          <div class="fg-item-stage-desc">${UI.escapeHtml(ev.desc || '')}</div>
        </div>
      `;
      this.stageOverlay.classList.remove('hidden');
      this.bannerTimer = setTimeout(() => {
        if (this.stageOverlay) this.stageOverlay.classList.add('hidden');
        this.bannerTimer = null;
      }, durationMs);
    },

    showGamblerStage(ev, durationMs = 1900) {
      if (!this.stageOverlay) return;
      if (this.bannerTimer) clearTimeout(this.bannerTimer);
      SFX.coinFlip?.();
      this.stageOverlay.innerHTML = `
        <div class="fg-gambler-stage-card ${ev.hit ? 'is-win' : 'is-zero'}">
          <div class="fg-stage-art">${P.getPortraitSvg(ev.racerId || 'gambler')}</div>
          <div>
            <div class="fg-gambler-badge">${ev.hit ? '×2 翻倍成功！' : '0 步归零（下次保底）'}</div>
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
      const bannerMs = Math.round((ev.kind === 'finish' ? 1600 : 1150) / speed);

      if (ev.kind === 'weather' && ev.weather) {
        const fogNoTarget = state?.freakGames?.magicFogHasTarget === false;
        this.showWeatherFlipStage(ev.weather, ev.raceNumber || state?.freakGames?.raceNumber, Math.round(2400 / speed), fogNoTarget);
        await this.waitMs(Math.round(950 / speed));
        return;
      }

      if (ev.kind === 'item_use' || ev.kind === 'item_block') {
        this.activeAnimRunnerId = ev.actorRunnerId || ev.runnerId || null;
        this.showItemStage(ev, Math.round(2100 / speed));
        if (ev.anim === 'swap' && !ev.blocked && ev.actorRunnerId && ev.targetRunnerId) {
          const aEl = this.runnerEls.get(ev.actorRunnerId)?.actor;
          const bEl = this.runnerEls.get(ev.targetRunnerId)?.actor;
          if (!fastAnim && aEl && bEl) {
            aEl.classList.add('is-warp-in');
            bEl.classList.add('is-warp-in');
            await this.waitMs(Math.round(260 / speed));
            this.visualPos.set(ev.actorRunnerId, ev.toPos);
            this.visualPos.set(ev.targetRunnerId, ev.fromPos);
            aEl.classList.remove('is-warp-in');
            bEl.classList.remove('is-warp-in');
            aEl.classList.add('is-warp-out');
            bEl.classList.add('is-warp-out');
            await this.waitMs(Math.round(320 / speed));
            aEl.classList.remove('is-warp-out');
            bEl.classList.remove('is-warp-out');
          } else {
            this.visualPos.set(ev.actorRunnerId, ev.toPos);
            this.visualPos.set(ev.targetRunnerId, ev.fromPos);
          }
        }
        if (ev.targetRunnerId && ev.blocked) {
          this.spawnActorPop(ev.targetRunnerId, '护身符抵挡!', 'good');
        } else if (ev.actorRunnerId) {
          this.spawnActorPop(ev.actorRunnerId, `${ev.itemName || '道具'}!`, 'good');
        }
        await this.waitMs(Math.round(1050 / speed));
        return;
      }

      if (ev.kind === 'relay_handoff') {
        this.activeAnimRunnerId = ev.runnerId || null;
        this.visualPos.set(ev.runnerId, ev.pos ?? 15);
        this.showRelayHandoffStage(ev, Math.round(2200 / speed));
        if (ev.runnerId) {
          this.spawnActorPop(ev.runnerId, `交棒→${ev.toRacerName || '二棒'}!`, 'good');
        }
        await this.waitMs(Math.round(1100 / speed));
        return;
      }

      if (ev.kind === 'gambler_result') {
        this.activeAnimRunnerId = ev.runnerId || null;
        this.showGamblerStage(ev, Math.round(1800 / speed));
        if (ev.runnerId) {
          this.spawnActorPop(ev.runnerId, ev.hit ? '×2 翻倍!' : '0 步归零!', ev.hit ? 'good' : 'warn');
        }
        await this.waitMs(Math.round(820 / speed));
        return;
      }

      if (ev.kind === 'elimination_farewell') {
        SFX.crowdCheer?.();
        this.showStageBanner({ ...ev, tone: 'gold' }, Math.round(2200 / speed));
        await this.waitMs(Math.round(900 / speed));
        return;
      }

      if (ev.anim === 'cupid_sync') {
        const partnerId = ev.targetRunnerId;
        this.activeAnimRunnerId = ev.runnerId || partnerId;
        SFX.abilityPop?.();
        this.showStageBanner(ev, bannerMs);
        if (ev.runnerId) this.spawnActorPop(ev.runnerId, `❤ 平均步数 +${ev.steps || 1}`, 'good');
        if (partnerId) {
          this.spawnActorPop(partnerId, `❤ 平均步数 +${ev.steps || 1}`, 'good');
          if (typeof ev.fromPos === 'number' && typeof ev.toPos === 'number') {
            if (this.mountedMode === 'race' && this.runnerEls.has(partnerId)) {
              await this.animateRunnerStepByStep(partnerId, ev.fromPos, ev.toPos, speed, fastAnim);
            } else {
              this.visualPos.set(partnerId, ev.toPos);
            }
          }
        }
        return;
      }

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

      // 1b. Update Cupid heart-chain SVG connecting the two linked runners (never obscures track!)
      const cupidSvg = this.stageRefs?.cupidSvg;
      if (cupidSvg) {
        if (fg.cupidLink) {
          const idxA = fg.runners.findIndex((r) => r.id === fg.cupidLink.aId);
          const idxB = fg.runners.findIndex((r) => r.id === fg.cupidLink.bId);
          if (idxA !== -1 && idxB !== -1) {
            const rA = fg.runners[idxA];
            const rB = fg.runners[idxB];
            const laneCount = Math.max(1, fg.runners.length);
            const trackH = Math.max(120, vpH * 0.7);
            const x1 = tileToX(this.visualPos.has(rA.id) ? this.visualPos.get(rA.id) : rA.pos);
            const x2 = tileToX(this.visualPos.has(rB.id) ? this.visualPos.get(rB.id) : rB.pos);
            const y1 = ((7 + ((idxA + 0.5) / laneCount) * 86) / 100) * trackH;
            const y2 = ((7 + ((idxB + 0.5) / laneCount) * 86) / 100) * trackH;
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2 - 14;
            cupidSvg.setAttribute('viewBox', `0 0 ${WORLD_W} ${Math.round(trackH)}`);
            cupidSvg.innerHTML = `
              <path d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}"
                fill="none" stroke="#fb7185" stroke-width="3.2" stroke-dasharray="7 5" opacity="0.82" />
              <g transform="translate(${(mx - 10).toFixed(1)}, ${(my - 10).toFixed(1)})">
                <circle cx="10" cy="10" r="10" fill="#be123c" stroke="#fef08a" stroke-width="1.8" opacity="0.92"/>
                <path d="M10 15.2 C10 15.2 4.5 11.4 4.5 7.9 C4.5 6.1 5.9 4.8 7.5 4.8 C8.6 4.8 9.5 5.4 10 6.3 C10.5 5.4 11.4 4.8 12.5 4.8 C14.1 4.8 15.5 6.1 15.5 7.9 C15.5 11.4 10 15.2 10 15.2 Z" fill="#fef08a"/>
              </g>
            `;
          } else {
            cupidSvg.innerHTML = '';
          }
        } else if (cupidSvg.childElementCount > 0) {
          cupidSvg.innerHTML = '';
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

    openCatalogModal(catalog, initialFilter = null) {
      const list = catalog || this.host?.getState?.()?.freakGames?.racersCatalog || [];
      if (!list.length) return;
      if (initialFilter) this.catalogFilter = initialFilter;
      const modal = document.getElementById('modal-fg-catalog');
      const tabsEl = document.getElementById('fg-catalog-tabs');
      const gridEl = document.getElementById('fg-catalog-grid');
      if (!modal || !tabsEl || !gridEl) return;

      const NEW_IDS = new Set([
        'postman',
        'grandpa_turtle',
        'cheer_captain',
        'shadow_clone',
        'gambler',
        'gardener',
        'courier',
        'goalkeeper',
        'cupid',
        'shadow'
      ]);
      const filters = [
        { id: 'new', label: `✨ 新机制/升级 (${list.filter((r) => NEW_IDS.has(r.id)).length})` },
        { id: 'all', label: `全部 (${list.length})` },
        { id: 'move', label: '🏃 移动' },
        { id: 'disrupt', label: '💥 干扰' },
        { id: 'dice', label: '🎲 骰子' },
        { id: 'special', label: '⭐ 得分/特殊' }
      ];

      const renderCatalogContent = () => {
        tabsEl.innerHTML = filters
          .map(
            (f) =>
              `<button type="button" class="fg-cat-tab${this.catalogFilter === f.id ? ' is-active' : ''}" data-cat-filter="${f.id}">${f.label}</button>`
          )
          .join('');
        tabsEl.querySelectorAll('[data-cat-filter]').forEach((btn) => {
          btn.addEventListener('click', () => {
            this.catalogFilter = btn.dataset.catFilter;
            renderCatalogContent();
          });
        });

        const filtered =
          this.catalogFilter === 'all'
            ? list
            : this.catalogFilter === 'new'
              ? list.filter((r) => NEW_IDS.has(r.id))
              : list.filter((r) => r.category === this.catalogFilter);

        gridEl.innerHTML = filtered
          .map((r) => P.renderRacerCardHtml(r, { disabled: false }))
          .join('');
        gridEl.querySelectorAll('.fg-racer-card').forEach((card) => {
          card.addEventListener('click', () => {
            const found = list.find((x) => x.id === card.dataset.racerId);
            if (found) this.openInspectModal(found);
          });
        });
      };

      renderCatalogContent();
      modal.classList.remove('hidden');
    },

    renderGuide(catalog) {
      if (!this.cardGuideList || !Array.isArray(catalog)) return;
      const sig = `freak_games_${catalog.length}`;
      if (this.guideRendered && this.cardGuideList.dataset.game === sig) return;
      this.cardGuideList.dataset.game = sig;
      this.guideRendered = true;
      this.cardGuideList.innerHTML = `
        <div style="padding:4px 4px 6px;">
          <button id="btn-fg-open-full-catalog" type="button" class="btn btn-amber btn-xs" style="width:100%;">
            🏅 打开 42 名运动员大图图鉴
          </button>
        </div>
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
      this.cardGuideList.querySelector('#btn-fg-open-full-catalog')?.addEventListener('click', () => {
        this.openCatalogModal(catalog, 'new');
      });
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
      const inRace =
        state.phase === 'RACE_TURN' ||
        state.phase === 'PRE_RACE' ||
        state.phase === 'ITEM_PHASE' ||
        state.phase === 'ABILITY_PROMPT';
      return `
        <div class="fg-debug-bar">
          <strong>🛠️ 调试</strong>
          ${[1, 2, 3, 4, 5, 6]
            .map((n) => `<button type="button" class="btn btn-debug btn-xs" data-fg-debug-roll="${n}">骰=${n}</button>`)
            .join('')}
          ${fg.forcedRollsCount > 0 ? `<span style="color:#fde047;">队列:${fg.forcedRollsCount}</span>` : ''}
          <button type="button" class="btn btn-debug btn-xs" data-fg-debug-weather="rain_mud">🌧️暴雨</button>
          <button type="button" class="btn btn-debug btn-xs" data-fg-debug-weather="icy_track">❄️冰面</button>
          <button type="button" class="btn btn-debug btn-xs" data-fg-debug-weather="tailwind">💨顺风</button>
          <button type="button" class="btn btn-debug btn-xs" data-fg-debug-weather="magic_fog">🌫️迷雾</button>
          <button type="button" class="btn btn-debug btn-xs" data-fg-debug-item="spring_item">🎁弹簧鞋</button>
          <button type="button" class="btn btn-debug btn-xs" data-fg-debug-item="banana_item">🎁香蕉皮</button>
          <button type="button" class="btn btn-debug btn-xs" data-fg-debug-item="amulet">🎁护身符</button>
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
          const modeLabel = fg.raceMode === 'relay' ? '接力赛 · ' : fg.raceMode === 'elimination' ? '淘汰大奖赛 · ' : '';
          this.gameAliveBadge.textContent = `${modeLabel}第 ${fg.raceNumber}/${fg.totalRaces} 场 · ${fg.track?.name || ''}`;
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

      // Reset local item selection whenever a new ITEM_PHASE starts
      if (state.phase === 'ITEM_PHASE' && fg.itemPhase && this.activeItemPhaseId !== fg.itemPhase.id) {
        this.activeItemPhaseId = fg.itemPhase.id;
        this.selectedItemUid = null;
        this.selectedItemTargetId = null;
        this.isSubmittingItem = false;
      }

      const isAuctionPhase =
        (state.phase === 'AUCTION' || state.phase === 'AUCTION_REVEAL') && Boolean(fg.auction);

      const isRaceScene =
        (state.phase === 'PRE_RACE' ||
          state.phase === 'ITEM_PHASE' ||
          state.phase === 'RACE_TURN' ||
          state.phase === 'ABILITY_PROMPT' ||
          state.phase === 'ELIMINATION_PICK' ||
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
      this.renderEliminationModal(state, fg);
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
          const isMeRunner = r.ownerId === meId;
          const legTag = fg.raceMode === 'relay' ? `<span class="fg-leg-chip">${r.leg === 2 ? '2棒' : '1棒'}</span>` : '';
          return `
            <div
              class="fg-runner-actor is-idle${isMeRunner ? ' is-me-runner' : ''}"
              data-runner-id="${r.id}"
              style="left:${tileToX(initPos)}px;top:${lanePct.toFixed(1)}%;--owner-color:${color};--lane-scale:${laneScale};z-index:${10 + idx};"
              title="点击查看 ${UI.escapeHtml(r.name)} 能力卡"
            >
              <div class="fg-actor-turn-arrow">▼</div>
              <div class="fg-actor-medal"></div>
              <div class="fg-actor-nameplate${isMeRunner ? ' is-me' : ''}">
                <span class="fg-actor-owner-dot"></span>
                ${isMeRunner ? '<span class="fg-me-pill">我</span>' : ''}
                ${legTag}
                <span class="fg-actor-name-text">${UI.escapeHtml(r.name)}·${UI.escapeHtml(r.ownerName)}</span>
                <span class="fg-actor-status-icons"></span>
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
              class="fg-minimap-dot${r.ownerId === meId ? ' is-me' : ''}"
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
          const isMeRunner = r.ownerId === meId;
          return `
            <div
              class="fg-rank-row${isMeRunner ? ' is-me-row' : ''}"
              data-rank-runner="${r.id}"
              style="--owner-color:${color};transform:translateY(${(r.liveRank - 1) * RANK_ROW_H}px);"
            >
              <span class="fg-rank-num">#${r.liveRank}</span>
              <span class="fg-rank-avatar">${P.getPortraitSvg(r.racerId)}</span>
              <div class="fg-rank-meta">
                <div class="fg-rank-name">${UI.escapeHtml(r.name)}${isMeRunner ? ' <em class="fg-me-pill">我</em>' : ''}</div>
                <div class="fg-rank-owner">${UI.escapeHtml(r.ownerName)}${fg.raceMode === 'relay' ? ` · 第${r.leg || 1}棒` : ''}</div>
              </div>
              <span class="fg-rank-pos">${r.pos}/30</span>
            </div>
          `;
        })
        .join('');

      const relayArchHtml =
        fg.raceMode === 'relay'
          ? `
            <div class="fg-relay-arch" style="left:${tileToX(15)}px;">
              <div class="fg-relay-arch-tag">🏃 15 格交棒区</div>
              <div class="fg-relay-arch-line"></div>
            </div>
          `
          : '';

      this.root.innerHTML = `
        <div id="fg-hud-mount" class="fg-hud-bar">${this.buildHudHtml(state, fg, meId)}</div>
        <div id="fg-debug-mount">${showDebug ? this.renderDebugBarHtml(state, fg) : ''}</div>
        <div class="fg-phase-banner">
          <div class="fg-phase-left">
            <div id="fg-phase-title" class="fg-phase-title"></div>
            <div id="fg-phase-sub" class="fg-phase-sub"></div>
          </div>
          <div class="fg-phase-tools">
            <button id="fg-weather-badge" type="button" class="fg-weather-badge hidden" title="点击查看当前天气效果"></button>
            <button id="btn-fg-open-catalog" type="button" class="fg-tool-btn" title="查看全部 42 名怪咖运动员图鉴">🏅 图鉴</button>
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
                  <div id="fg-flowers-layer" class="fg-flowers-layer"></div>
                  <div class="fg-start-line" style="left:${tileToX(0)}px;"></div>
                  <div class="fg-finish-line" style="left:${tileToX(TRACK_TILES)}px;"></div>
                </div>

                ${relayArchHtml}

                <div class="fg-finish-arch" style="left:${tileToX(TRACK_TILES)}px;">
                  <div class="fg-arch-header">🏆 终点拱门</div>
                  <div class="fg-arch-ribbon"></div>
                  <div class="fg-arch-pillars">
                    <div class="fg-arch-pillar"></div>
                    <div class="fg-arch-pillar"></div>
                  </div>
                </div>

                <div id="fg-dust-layer" class="fg-dust-layer"></div>
                <div class="fg-runners-layer">
                  <svg id="fg-cupid-svg" class="fg-cupid-svg" aria-hidden="true"></svg>
                  ${runnersHtml}
                </div>
              </div>

              <!-- Dynamic Track Weather Atmosphere Layer -->
              <div id="fg-weather-fx" class="fg-weather-fx" aria-hidden="true"></div>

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

          <!-- Secret Item Selection Panel (Visible ONLY during ITEM_PHASE) -->
          <div id="fg-item-phase-panel" class="fg-item-phase-panel hidden"></div>

          <!-- Spectator / Finished Player Secret Betting Bar -->
          <div id="fg-spectator-bet-bar" class="fg-spectator-bet-bar hidden"></div>

          <!-- Bottom Turn Info, Held Items & Dice Action Bar -->
          <div class="fg-race-controls">
            <div class="fg-turn-info">
              <div id="fg-turn-avatar" class="fg-turn-avatar"></div>
              <div>
                <div id="fg-turn-name" style="font-size:14px;font-weight:900;"></div>
                <div id="fg-turn-desc" style="font-size:11.5px;color:#d6cbb3;max-width:440px;"></div>
              </div>
            </div>
            <div id="fg-items-bar" class="fg-items-bar hidden"></div>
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
        weatherBadge: this.root.querySelector('#fg-weather-badge'),
        weatherFx: this.root.querySelector('#fg-weather-fx'),
        catalogBtn: this.root.querySelector('#btn-fg-open-catalog'),
        flowersLayer: this.root.querySelector('#fg-flowers-layer'),
        cupidSvg: this.root.querySelector('#fg-cupid-svg'),
        itemPhasePanel: this.root.querySelector('#fg-item-phase-panel'),
        itemsBar: this.root.querySelector('#fg-items-bar'),
        spectatorBetBar: this.root.querySelector('#fg-spectator-bet-bar'),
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
        fastAnimBtn: this.root.querySelector('#btn-fg-fastanim'),
        lastFlowersSig: '',
        lastItemPanelSig: '',
        lastSpecBetSig: ''
      };

      this.runnerEls.clear();
      this.root.querySelectorAll('.fg-runner-actor').forEach((actor) => {
        const rid = actor.dataset.runnerId;
        const rObj = fg.runners.find((x) => x.id === rid);
        this.runnerEls.set(rid, {
          actor,
          racerId: rObj?.racerId || '',
          head: actor.querySelector('.fg-actor-head'),
          nameText: actor.querySelector('.fg-actor-name-text'),
          legChip: actor.querySelector('.fg-leg-chip'),
          statusIcons: actor.querySelector('.fg-actor-status-icons'),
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
          avatar: row.querySelector('.fg-rank-avatar'),
          name: row.querySelector('.fg-rank-name'),
          owner: row.querySelector('.fg-rank-owner'),
          pos: row.querySelector('.fg-rank-pos')
        });
        row.addEventListener('click', () => this.focusRunner(rid, true));
      });

      this.stageRefs.weatherBadge?.addEventListener('click', () => {
        const st = this.host?.getState?.();
        const w = st?.freakGames?.weather;
        if (w) {
          this.showWeatherFlipStage(w, st.freakGames.raceNumber, 2800, st.freakGames.magicFogHasTarget === false);
        }
      });

      this.stageRefs.catalogBtn?.addEventListener('click', () => {
        const st = this.host?.getState?.();
        this.openCatalogModal(st?.freakGames?.racersCatalog, 'new');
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

      // Persistent Top Weather Badge & Track Weather Atmosphere FX
      if (refs.weatherBadge) {
        if (fg.weather) {
          const fogNote =
            fg.weather.id === 'magic_fog' && fg.magicFogHasTarget === false ? ' · 无目标' : '';
          refs.weatherBadge.classList.remove('hidden');
          refs.weatherBadge.style.setProperty('--wf-accent', fg.weather.color || '#f59e0b');
          refs.weatherBadge.innerHTML = `${P.getWeatherSvg ? P.getWeatherSvg(fg.weather.id, '20px') : ''}<span><strong>${UI.escapeHtml(fg.weather.name)}</strong> · ${UI.escapeHtml(fg.weather.short || '')}${fogNote}</span>`;
        } else {
          refs.weatherBadge.classList.add('hidden');
        }
      }
      if (refs.weatherFx) {
        refs.weatherFx.className = fg.weather ? `fg-weather-fx weather-${fg.weather.id}` : 'fg-weather-fx';
      }

      // Render Gardener Flowers reactively on track ground
      if (refs.flowersLayer) {
        const flowersSig = (fg.flowers || []).map((f) => `${f.id}:${f.pos}`).join(',');
        if (refs.lastFlowersSig !== flowersSig) {
          refs.lastFlowersSig = flowersSig;
          refs.flowersLayer.innerHTML = (fg.flowers || [])
            .map(
              (f) => `
              <div class="fg-flower-marker" style="left:${tileToX(f.pos)}px;" title="${UI.escapeHtml(f.ownerName)} 种下的迷香花（踩中停 1 回合）">
                ${P.getFlowerSvg ? P.getFlowerSvg('28px') : '🌸'}
                <span class="fg-flower-tag">迷香花</span>
              </div>
            `
            )
            .join('');
        }
      }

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

      const modeTag =
        fg.raceMode === 'relay' ? '【接力赛】' : fg.raceMode === 'elimination' ? '【淘汰大奖赛】' : '';
      refs.phaseTitle.textContent = `${isWild ? '🔥' : '🌿'} 第 ${fg.raceNumber}/${fg.totalRaces} 场${modeTag} · ${track.name}（🥇+${fg.medals.gold} / 🥈+${fg.medals.silver}）`;
      refs.phaseSub.textContent =
        state.phase === 'RACE_RESULT'
          ? '🏁 本场冲线完成！查看颁奖结算面板'
          : state.phase === 'ELIMINATION_PICK' && fg.eliminationPick
          ? `💐 淘汰大奖赛欢送环节：等待 ${fg.eliminationPick.playerName} 选择光荣谢幕的选手...`
          : state.phase === 'ITEM_PHASE' && fg.itemPhase
          ? `🎒 秘密道具阶段：已提交 ${fg.itemPhase.submittedCount}/${fg.itemPhase.requiredCount} 人（全员选完后同时揭晓）`
          : state.phase === 'ABILITY_PROMPT' && fg.activePrompt
          ? `⏳ 等待 ${fg.activePrompt.playerName} 响应【${fg.activePrompt.title}】...`
          : isMyTurn
          ? `👉 轮到你的【${curRunner.name}】！点击下方掷骰前进！${myOracleNotes ? ` · ${myOracleNotes}` : ''}`
          : `⏳ 当前行动：${curRunner?.name || ''}（${curRunner?.ownerName || ''}）${myOracleNotes ? ` · ${myOracleNotes}` : ''}`;

      // Update each runner actor state, Relay Leg 2 hot-swap, minimap dot highlight, and animated rank row
      for (const r of fg.runners) {
        const entry = this.runnerEls.get(r.id);
        const dot = this.minimapDotEls.get(r.id);
        const rankEntry = this.rankRowEls.get(r.id);
        const isMeRunner = r.ownerId === meId;

        if (entry) {
          // Relay Leg 1 -> Leg 2 hot-swap portrait & name cleanly!
          if (entry.racerId !== r.racerId) {
            entry.racerId = r.racerId;
            if (entry.head) entry.head.innerHTML = P.getPortraitSvg(r.racerId);
            if (entry.nameText) entry.nameText.textContent = `${r.name}·${r.ownerName}`;
            if (dot) dot.innerHTML = P.getPortraitSvg(r.racerId);
            if (rankEntry?.avatar) rankEntry.avatar.innerHTML = P.getPortraitSvg(r.racerId);
            if (rankEntry?.name) {
              rankEntry.name.innerHTML = `${UI.escapeHtml(r.name)}${isMeRunner ? ' <em class="fg-me-pill">我</em>' : ''}`;
            }
          }
          if (entry.legChip && fg.raceMode === 'relay') {
            entry.legChip.textContent = r.leg === 2 ? '2棒' : '1棒';
            entry.legChip.classList.toggle('is-leg2', r.leg === 2);
          }
          if (entry.statusIcons) {
            const tags = [];
            if (r.bananaHalfNext) tags.push('<span class="fg-st-tag warn" title="香蕉皮：下回合移动减半">减半</span>');
            if (r.springItemBoost > 0) tags.push('<span class="fg-st-tag good" title="弹簧鞋：本回合移动 +3">+3</span>');
            if (r.luckyDiceItem) tags.push('<span class="fg-st-tag good" title="幸运骰：本回合双骰取高">双骰</span>');
            if (r.abilitySilenced) tags.push('<span class="fg-st-tag warn" title="迷魂汤：本回合能力失效">沉默</span>');
            if (r.cheerBoostActive) tags.push('<span class="fg-st-tag gold" title="啦啦队长鼓舞：每回合 +1">鼓舞+1</span>');
            entry.statusIcons.innerHTML = tags.join('');
          }
          // During ITEM_PHASE, all seats stay uniform (no active turn highlight leakage)
          entry.actor.classList.toggle('is-current', state.phase !== 'ITEM_PHASE' && Boolean(r.isCurrent));
          entry.actor.classList.toggle('is-tripped', Boolean(r.tripped));
          entry.actor.classList.toggle('is-jinxed', Boolean(r.jinxed));
          if (!entry.actor.classList.contains('is-running')) {
            entry.actor.classList.toggle('is-idle', !r.tripped);
          }
          entry.medal.textContent = r.finishRank === 1 ? '🥇' : r.finishRank === 2 ? '🥈' : '';
        }

        if (dot) {
          dot.classList.toggle('is-current', state.phase !== 'ITEM_PHASE' && Boolean(r.isCurrent));
        }

        if (rankEntry) {
          rankEntry.row.style.transform = `translateY(${(r.liveRank - 1) * RANK_ROW_H}px)`;
          rankEntry.row.classList.toggle('is-active', state.phase !== 'ITEM_PHASE' && Boolean(r.isCurrent));
          rankEntry.row.classList.toggle('is-finished', Boolean(r.finished));
          rankEntry.num.textContent = r.finishRank === 1 ? '🥇' : r.finishRank === 2 ? '🥈' : `#${r.liveRank}`;
          if (rankEntry.owner) {
            rankEntry.owner.textContent = `${r.ownerName}${fg.raceMode === 'relay' ? ` · 第${r.leg || 1}棒` : ''}`;
          }
          const stIcon = r.tripped ? '💫' : r.jinxed ? '🐦' : r.bananaHalfNext ? '🍌' : r.abilitySilenced ? '🌀' : '';
          rankEntry.pos.textContent = r.finished ? '终点' : `${r.pos}/30${stIcon}`;
        }
      }

      // Render Secret Item Selection Panel, Held Items Bar, and Spectator Betting Bar
      this.renderItemPhasePanel(state, fg);
      this.renderHeldItemsBar(state, fg);
      this.renderSpectatorBetBar(refs.spectatorBetBar, state, fg);

      // Bottom turn card & dice button
      if (curRunner) {
        refs.turnAvatar.innerHTML = P.getPortraitSvg(curRunner.racerId);
        refs.turnName.innerHTML = `${UI.escapeHtml(curRunner.name)} <span style="font-size:12px;color:#fde68a;">(${UI.escapeHtml(curRunner.ownerName)})</span>${
          curRunner.ownerId === meId ? ' <span class="fg-me-pill">我</span>' : ''
        } ${
          curRunner.copiedFromName
            ? `<span class="fg-mini-pill bonus">复制:${UI.escapeHtml(curRunner.copiedFromName)}</span>`
            : ''
        }`;
        refs.turnDesc.textContent = curRunner.effectiveDesc || '';
      }
      refs.diceFace.textContent = fg.lastDice ? String(fg.lastDice.value) : '?';
      refs.rollBtn.disabled = !isMyTurn;
      refs.rollBtn.textContent =
        state.phase === 'ITEM_PHASE'
          ? '秘密道具选择中...'
          : isMyTurn
          ? '🎲 掷骰前进！'
          : '等待行动...';

      // Slide-out Race Podium Panel on RACE_RESULT
      if (state.phase === 'RACE_RESULT' && fg.lastRaceSummary) {
        const s = fg.lastRaceSummary;
        const bonusHtml = (s.bonusNotes || []).length
          ? `<div style="margin:6px 0;padding:7px 10px;background:rgba(250,204,21,0.14);border-radius:8px;border:1px solid #facc15;font-size:12px;">
              ${s.bonusNotes.map((n) => `<div>${UI.escapeHtml(n)}</div>`).join('')}
            </div>`
          : '';
        const farewellHtml = s.eliminatedFarewell
          ? `<div class="fg-podium-farewell">💐 掌声欢送：感谢 <strong>${UI.escapeHtml(s.eliminatedFarewell.ownerName)}</strong> 的【<strong>${UI.escapeHtml(s.eliminatedFarewell.racerName)}</strong>】精彩拼搏，光荣谢幕！</div>`
          : '';
        const specHtml = (s.spectatorResults || []).length
          ? `<div class="fg-podium-spec">
              <div style="font-weight:900;color:#fde68a;margin-bottom:3px;">🎭 观众竞猜结算（纯纪念币，不影响排名）</div>
              ${s.spectatorResults
                .map(
                  (sr) =>
                    `<div>${UI.escapeHtml(sr.bettorName)} 猜 ${UI.escapeHtml(sr.targetName)}（${sr.amount}币）→ ${
                      sr.hit ? `<strong style="color:#86efac;">猜中！+${sr.payout} 纪念币 +1 徽章</strong>` : '遗憾落空'
                    }</div>`
                )
                .join('')}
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
            ${farewellHtml}
            ${specHtml}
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

    renderHeldItemsBar(state, fg) {
      const bar = this.stageRefs?.itemsBar;
      if (!bar) return;
      if (state.settings?.itemsEnabled === false || state.me?.spectator) {
        bar.classList.add('hidden');
        return;
      }
      const items = fg.myItems || [];
      bar.classList.remove('hidden');
      if (items.length === 0) {
        bar.innerHTML = '<span class="fg-items-empty">🎒 我的道具：空（下场开赛前补 1 张）</span>';
        return;
      }
      bar.innerHTML = `
        <span class="fg-items-lbl">🎒 道具(${items.length}/2)</span>
        ${items
          .map(
            (it) => `
            <div class="fg-held-item-chip${it.passive ? ' is-passive' : ''}" title="${UI.escapeHtml(it.desc)}">
              ${P.getItemSvg ? P.getItemSvg(it.id, '24px') : ''}
              <div>
                <div class="fg-held-item-name">${UI.escapeHtml(it.name)}${it.passive ? '<em>自动护体</em>' : ''}</div>
                <div class="fg-held-item-short">${UI.escapeHtml(it.short || '')}</div>
              </div>
            </div>
          `
          )
          .join('')}
      `;
    },

    renderItemPhasePanel(state, fg) {
      const panel = this.stageRefs?.itemPhasePanel;
      if (!panel) return;
      const ip = fg.itemPhase;
      if (state.phase !== 'ITEM_PHASE' || !ip) {
        panel.classList.add('hidden');
        if (this.stageRefs) this.stageRefs.lastItemPanelSig = '';
        return;
      }
      panel.classList.remove('hidden');

      const usableItems = (fg.myItems || []).filter((it) => !it.passive);
      const activeItem = usableItems.find((it) => it.uid === this.selectedItemUid) || null;
      const meId = state.me?.id;
      const myRunner = (fg.runners || []).find((r) => r.ownerId === meId && !r.finished);
      const validTargets = (fg.runners || []).filter((r) => !r.finished && r.id !== myRunner?.id);

      const sig = JSON.stringify([
        ip.id,
        ip.submittedCount,
        ip.requiredCount,
        ip.canSubmit,
        ip.mySelection,
        this.selectedItemUid,
        this.selectedItemTargetId,
        this.isSubmittingItem,
        usableItems.map((i) => i.uid),
        validTargets.map((t) => `${t.id}:${t.pos}`)
      ]);
      if (this.stageRefs.lastItemPanelSig === sig) return;
      this.stageRefs.lastItemPanelSig = sig;

      if (!ip.canSubmit) {
        const msg = ip.mySelection
          ? ip.mySelection.use
            ? `✅ 已秘密选择使用道具，等待其余玩家（已提交 ${ip.submittedCount}/${ip.requiredCount} 人，全员选完同时揭晓）`
            : `✅ 已选择本回合不使用道具，等待其余玩家（已提交 ${ip.submittedCount}/${ip.requiredCount} 人）`
          : `🔒 秘密道具阶段进行中：已提交 ${ip.submittedCount}/${ip.requiredCount} 人（全员同时揭晓）`;
        panel.innerHTML = `
          <div class="fg-ip-head">
            <span class="fg-ip-title">🎒 秘密道具阶段 · 已提交 ${ip.submittedCount}/${ip.requiredCount} 人</span>
            <span id="fg-item-phase-timer" class="fg-timer-pill">⏱️ 15s</span>
          </div>
          <div class="fg-ip-locked">${UI.escapeHtml(msg)}</div>
        `;
        return;
      }

      const cardsHtml = usableItems
        .map((it) => {
          const isSel = it.uid === this.selectedItemUid;
          return `
            <button type="button" class="fg-ip-card${isSel ? ' is-selected' : ''}" data-pick-item="${it.uid}">
              <div class="fg-ip-card-svg">${P.getItemSvg ? P.getItemSvg(it.id, '40px') : ''}</div>
              <div class="fg-ip-card-info">
                <div class="fg-ip-card-name">${UI.escapeHtml(it.name)}</div>
                <div class="fg-ip-card-desc">${UI.escapeHtml(it.desc)}</div>
              </div>
            </button>
          `;
        })
        .join('');

      const targetPickerHtml =
        activeItem && activeItem.needsTarget
          ? `
            <div class="fg-ip-targets">
              <span class="fg-ip-targets-lbl">🎯 选择目标选手：</span>
              <div class="fg-ip-targets-row">
                ${validTargets
                  .map(
                    (t) => `
                    <button type="button" class="fg-ip-target-btn${this.selectedItemTargetId === t.id ? ' is-selected' : ''}" data-pick-item-target="${t.id}">
                      ${P.getPortraitSvg(t.racerId, '26px')}
                      <span>${UI.escapeHtml(t.name)}（${UI.escapeHtml(t.ownerName)} · ${t.pos}格）</span>
                    </button>
                  `
                  )
                  .join('')}
              </div>
            </div>
          `
          : '';

      const canConfirm =
        Boolean(activeItem) && (!activeItem.needsTarget || Boolean(this.selectedItemTargetId)) && !this.isSubmittingItem;

      panel.innerHTML = `
        <div class="fg-ip-head">
          <span class="fg-ip-title">🎒 秘密选择是否使用道具（已提交 ${ip.submittedCount}/${ip.requiredCount} 人，全员同时揭晓）</span>
          <span id="fg-item-phase-timer" class="fg-timer-pill">⏱️ 15s</span>
        </div>
        <div class="fg-ip-cards-row">${cardsHtml}</div>
        ${targetPickerHtml}
        <div class="fg-ip-actions">
          <button id="btn-fg-item-confirm" type="button" class="btn btn-primary" ${canConfirm ? '' : 'disabled'}>
            ${activeItem ? `✨ 确认秘密使用【${UI.escapeHtml(activeItem.name)}】` : '👆 请点选上方道具'}
          </button>
          <button id="btn-fg-item-skip" type="button" class="btn btn-wood" ${this.isSubmittingItem ? 'disabled' : ''}>
            保留道具 · 本回合不用
          </button>
        </div>
      `;

      panel.querySelectorAll('[data-pick-item]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const uid = btn.dataset.pickItem;
          this.selectedItemUid = this.selectedItemUid === uid ? null : uid;
          const found = usableItems.find((i) => i.uid === this.selectedItemUid);
          if (found?.needsTarget) {
            if (!validTargets.some((t) => t.id === this.selectedItemTargetId)) {
              this.selectedItemTargetId = validTargets[0]?.id || null;
            }
          } else {
            this.selectedItemTargetId = null;
          }
          SFX.voteCast?.();
          this.renderItemPhasePanel(this.host.getState(), this.host.getState().freakGames);
        });
      });

      panel.querySelectorAll('[data-pick-item-target]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectedItemTargetId = btn.dataset.pickItemTarget;
          SFX.voteCast?.();
          this.renderItemPhasePanel(this.host.getState(), this.host.getState().freakGames);
        });
      });

      panel.querySelector('#btn-fg-item-confirm')?.addEventListener('click', async () => {
        if (!activeItem || this.isSubmittingItem) return;
        this.isSubmittingItem = true;
        const res = await this.host.emitGameAction('submit_item_action', {
          use: true,
          itemUid: activeItem.uid,
          targetRunnerId: activeItem.needsTarget ? this.selectedItemTargetId : null
        });
        this.isSubmittingItem = false;
        if (!res.ok) {
          UI.showToast(res.error || '提交道具失败', 'danger');
          this.renderItemPhasePanel(this.host.getState(), this.host.getState().freakGames);
        } else {
          SFX.bidLock?.();
        }
      });

      panel.querySelector('#btn-fg-item-skip')?.addEventListener('click', async () => {
        if (this.isSubmittingItem) return;
        this.isSubmittingItem = true;
        const res = await this.host.emitGameAction('submit_item_action', { use: false });
        this.isSubmittingItem = false;
        if (!res.ok) {
          UI.showToast(res.error || '跳过失败', 'danger');
          this.renderItemPhasePanel(this.host.getState(), this.host.getState().freakGames);
        }
      });
    },

    renderSpectatorBetBar(container, state, fg) {
      if (!container) return;
      const sb = fg.spectatorBet;
      if (!sb || !sb.enabled) {
        container.classList.add('hidden');
        return;
      }
      const shouldShow = sb.canBet || Boolean(sb.myBet) || (Array.isArray(sb.revealed) && sb.revealed.length > 0);
      if (!shouldShow) {
        container.classList.add('hidden');
        return;
      }
      container.classList.remove('hidden');

      const targets = sb.targets || [];
      if (!this.selectedSpecTargetId || !targets.some((t) => t.id === this.selectedSpecTargetId)) {
        this.selectedSpecTargetId = targets[0]?.id || null;
      }

      const sig = JSON.stringify([
        sb.submittedCount,
        sb.canBet,
        sb.myBet,
        sb.myCoins,
        sb.myBadges,
        sb.revealed,
        this.selectedSpecTargetId,
        this.selectedSpecAmount
      ]);
      if (container === this.stageRefs?.spectatorBetBar && this.stageRefs.lastSpecBetSig === sig) return;
      if (container === this.stageRefs?.spectatorBetBar) this.stageRefs.lastSpecBetSig = sig;

      let bodyHtml = '';
      if (sb.canBet) {
        bodyHtml = `
          <div class="fg-spec-pick-row">
            ${targets
              .map(
                (t) => `
                <button type="button" class="fg-spec-btn${this.selectedSpecTargetId === t.id ? ' is-selected' : ''}" data-spec-target="${t.id}">
                  ${t.avatar} ${UI.escapeHtml(t.nickname)}
                </button>
              `
              )
              .join('')}
          </div>
          <div class="fg-spec-amt-row">
            ${(sb.betAmounts || [10, 20, 50])
              .map(
                (amt) => `
                <button type="button" class="fg-spec-amt${this.selectedSpecAmount === amt ? ' is-selected' : ''}" data-spec-amt="${amt}" ${sb.myCoins < amt ? 'disabled' : ''}>
                  ${amt} 币
                </button>
              `
              )
              .join('')}
            <button id="btn-fg-spec-submit" type="button" class="btn btn-amber btn-xs" ${!this.selectedSpecTargetId || sb.myCoins < this.selectedSpecAmount ? 'disabled' : ''}>
              🔒 秘密竞猜冠军
            </button>
          </div>
        `;
      } else if (sb.myBet) {
        const t = targets.find((x) => x.id === sb.myBet.targetPlayerId);
        bodyHtml = `<div class="fg-spec-locked">✅ 已秘密押注 <strong>${UI.escapeHtml(t?.nickname || '选手')}</strong>（${sb.myBet.amount} 纪念币），全员开赛同时揭晓！</div>`;
      }

      const revealedHtml =
        Array.isArray(sb.revealed) && sb.revealed.length > 0
          ? `<div class="fg-spec-revealed">📣 已揭晓竞猜：${sb.revealed
              .map((r) => `${UI.escapeHtml(r.bettorName)}→${UI.escapeHtml(r.targetName)}(${r.amount}币)`)
              .join(' · ')}</div>`
          : '';

      container.innerHTML = `
        <div class="fg-spec-head">
          <span>🎭 观众竞猜（纯纪念币，不影响比赛排名）· 秘密已提交 ${sb.submittedCount} 人</span>
          <span>🪙 ${sb.myCoins} 纪念币 · 🏅 ${sb.myBadges} 徽章</span>
        </div>
        ${bodyHtml}
        ${revealedHtml}
      `;

      container.querySelectorAll('[data-spec-target]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectedSpecTargetId = btn.dataset.specTarget;
          this.renderSpectatorBetBar(container, this.host.getState(), this.host.getState().freakGames);
        });
      });
      container.querySelectorAll('[data-spec-amt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectedSpecAmount = Number(btn.dataset.specAmt);
          this.renderSpectatorBetBar(container, this.host.getState(), this.host.getState().freakGames);
        });
      });
      container.querySelector('#btn-fg-spec-submit')?.addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        const res = await this.host.emitGameAction('submit_spectator_bet', {
          targetPlayerId: this.selectedSpecTargetId,
          amount: this.selectedSpecAmount
        });
        if (!res.ok) {
          UI.showToast(res.error || '竞猜提交失败', 'danger');
          e.currentTarget.disabled = false;
        } else {
          SFX.bidLock?.();
          UI.showToast('🔒 秘密竞猜已锁定！', 'success', 1800);
        }
      });
    },

    renderEliminationModal(state, fg) {
      const modal = document.getElementById('modal-fg-elim');
      if (!modal) return;
      const ep = fg.eliminationPick;
      if (state.phase !== 'ELIMINATION_PICK' || !ep || !ep.isMine) {
        modal.classList.add('hidden');
        return;
      }
      const optsEl = document.getElementById('fg-elim-options');
      if (optsEl) {
        optsEl.innerHTML = (ep.options || [])
          .map(
            (opt) => `
            <button type="button" class="fg-prompt-opt fg-elim-opt" data-elim-racer="${UI.escapeHtml(opt.racerId)}">
              <div class="fg-prompt-opt-art">${P.getPortraitSvg(opt.racerId)}</div>
              <div style="flex:1;">
                <div class="fg-prompt-opt-title">${UI.escapeHtml(opt.name)}</div>
                <div class="fg-prompt-opt-desc">${UI.escapeHtml(opt.desc || '')}</div>
              </div>
              <span class="fg-elim-farewell-btn">💐 掌声欢送</span>
            </button>
          `
          )
          .join('');
        optsEl.querySelectorAll('[data-elim-racer]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            btn.disabled = true;
            const res = await this.host.emitGameAction('eliminate_racer', {
              racerId: btn.dataset.elimRacer
            });
            if (!res.ok) {
              UI.showToast(res.error || '操作失败', 'danger');
              btn.disabled = false;
            }
          });
        });
      }
      modal.classList.remove('hidden');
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
      const ico = (name) => (window.PlatformIcons?.inline ? window.PlatformIcons.inline(name) : '');
      this.root.innerHTML = `
        <div class="fg-auction-shell">
          <header class="fg-auction-topbar">
            <div class="fg-auction-budget-group">
              <div id="fg-budget-anchor" class="fg-budget-pill">
                <span class="fg-bp-icon">${ico('coin')}</span>
                <span class="fg-bp-label">预算</span>
                <strong id="fg-auc-budget" class="fg-bp-val">100</strong>
                <span id="fg-auc-reserve" class="fg-bp-sub">保底留3</span>
              </div>
              <div id="fg-auc-round-pill" class="fg-round-pill">第 1/4 轮 · 剩 3 轮</div>
              <span id="fg-auc-attempt-chip" class="fg-attempt-chip">${ico('gavel')}首拍</span>
            </div>
            <div class="fg-auction-top-right">
              <span id="fg-auc-progress" class="fg-progress-pill">${ico('lock')}已出价 0/0 人</span>
              <span id="fg-auc-timer" class="fg-timer-pill">${ico('clock')}30s</span>
            </div>
          </header>

          <div class="fg-auction-roster-bar">
            <span id="fg-auc-roster-label" class="fg-roster-bar-lbl">${ico('bag')}已竞得 (0/4)</span>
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
              <span id="fg-bid-target-lbl" class="fg-bid-target-lbl">${ico('target')}请先点选上方选手</span>
              <div class="fg-bid-amount-readout">
                <span>出价</span>
                <strong id="fg-bid-amount-num">10</strong>
                <span>${ico('coin')}金币</span>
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
            <button id="fg-btn-submit-bid" type="button" class="fg-btn-submit-bid btn btn-primary">${ico('gavel')}确认密封出价</button>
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

        const ico = (name) => (window.PlatformIcons?.inline ? window.PlatformIcons.inline(name) : '');
        const targetRacer = (a.revealed || []).find((r) => r.id === this.selectedAuctionRacerId);
        refs.targetLbl.innerHTML = targetRacer
          ? `${ico('target')}已选目标：<strong>${UI.escapeHtml(targetRacer.name)}</strong>（上限 ${a.maxBid} 金币）`
          : `${ico('target')}请先点选上方一名候选选手`;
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
        refs.btnSubmit.innerHTML = this.isSubmittingBid
          ? `${ico('hourglass')}提交出价中…`
          : targetRacer
            ? `${ico('gavel')}确认出价：${UI.escapeHtml(targetRacer.name)} · ${this.auctionBidAmount} 金币`
            : `${ico('target')}请先点选选手`;
      } else {
        const ico = (name) => (window.PlatformIcons?.inline ? window.PlatformIcons.inline(name) : '');
        headRow.classList.add('hidden');
        controlsRow.classList.add('hidden');
        refs.btnSubmit.classList.add('hidden');
        refs.lockedMsg.classList.remove('hidden');

        if (isReveal && a.result) {
          const myRes = a.result.bids.find((b) => b.playerId === state.me?.id);
          if (myRes?.won) {
            const wonRacer = (state.freakGames?.racersCatalog || []).find((r) => r.id === myRes.racerId);
            refs.lockedMsg.className = 'fg-bid-locked-msg is-won';
            refs.lockedMsg.innerHTML = `${ico('trophy')}竞拍成功！你以 ${myRes.amount} 金币将【${UI.escapeHtml(wonRacer?.name || '选手')}】收入阵容！`;
          } else if (myRes) {
            refs.lockedMsg.className = 'fg-bid-locked-msg is-lost';
            refs.lockedMsg.innerHTML = `${ico('transfer')}本次出价 ${myRes.amount} 金币落选（金币未扣），即将进入补选！`;
          } else {
            refs.lockedMsg.className = 'fg-bid-locked-msg';
            refs.lockedMsg.innerHTML = a.result.remainingCount > 0
              ? `${ico('gavel')}揭晓完成 · 尚有 ${a.result.remainingCount} 名玩家即将进入补选…`
              : `${ico('gavel')}本轮全员竞得 · 即将进入下一阶段…`;
          }
        } else if (a.myBid) {
          const targetRacer = (a.revealed || []).find((r) => r.id === a.myBid.racerId);
          refs.lockedMsg.className = 'fg-bid-locked-msg is-submitted';
          refs.lockedMsg.innerHTML = `${ico('success')}已密封出价：${UI.escapeHtml(targetRacer?.name || '选手')} · ${a.myBid.amount} 金币 · 等待其余玩家（已出价 ${a.submittedCount}/${a.eligibleCount} 人）`;
        } else if (state.me?.spectator) {
          refs.lockedMsg.className = 'fg-bid-locked-msg';
          refs.lockedMsg.innerHTML = `${ico('eye')}观战中 · 当前竞拍进度：已出价 ${a.submittedCount}/${a.eligibleCount} 人`;
        } else {
          refs.lockedMsg.className = 'fg-bid-locked-msg is-won';
          refs.lockedMsg.innerHTML = `${ico('success')}本轮你已成功竞得选手，正在等待落选玩家补选（已出价 ${a.submittedCount}/${a.eligibleCount} 人）`;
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

      // 1. Sticky Top Budget, Rounds & Progress HUD (Unified SVG micro-icons, ZERO raw emoji!)
      const ico = (name) => (window.PlatformIcons?.inline ? window.PlatformIcons.inline(name) : '');
      refs.budgetVal.textContent = a.myBudget === null ? '观战' : `${a.myBudget}`;
      refs.reserveSub.textContent =
        a.myBudget === null
          ? ''
          : remainRounds > 0
            ? `留${a.reserve}保底 · 上限${a.canBid ? a.maxBid : 0}`
            : `终轮可全下`;
      refs.roundPill.textContent = `第 ${a.round}/${a.totalRounds} 轮 · 剩 ${remainRounds} 轮`;
      refs.attemptChip.innerHTML = isReveal
        ? `${ico('gavel')}揭晓中`
        : isRebid
          ? `${ico('transfer')}补选 #${a.attempt - 1}`
          : `${ico('gavel')}首拍`;
      refs.attemptChip.className = `fg-attempt-chip${isRebid ? ' is-rebid' : ''}${isReveal ? ' is-reveal' : ''}`;
      refs.progressPill.innerHTML = isReveal
        ? `${ico('megaphone')}全员亮价 (${a.result.bids.length} 人)`
        : `${ico('lock')}已出价 ${a.submittedCount}/${a.eligibleCount} 人`;

      // 2. Permanent My Roster Bar (Unified illustrated empty state matching Records Wall!)
      const myRoster = fg.myRoster || [];
      refs.rosterLabel.innerHTML = `${ico('bag')}已竞得 (${myRoster.length}/${a.totalRounds})`;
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
        : UI.renderEmptyState
          ? UI.renderEmptyState({
              icon: 'bag',
              title: '小队席位还空着呢',
              desc: '手握 100 金币，点选下方怪咖出价抢下你的第一位王牌！',
              compact: true
            })
          : '<span class="fg-roster-empty">小队席位还空着呢 · 手握 100 金币竞拍 4 名选手</span>';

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
              <span class="fg-auc-seat-av">${UI.renderAvatar(p, { isMe, size: 'sm', prefix: 'fgauc' })}</span>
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
                  ? `${ico('dice')}平局抽中 · -${b.amount} 金币`
                  : `${ico('trophy')}竞得成功 · -${b.amount} 金币`
                : b.tied
                  ? `${ico('scale')}平局落选 · 进入补选`
                  : `${ico('transfer')}落选 · 进入补选`;
              return `
                <div class="fg-rev-bid-card ${b.won ? 'is-won' : 'is-lost'}" data-fg-reveal-bid="${b.playerId}" data-fg-reveal-racer="${b.racerId}" style="animation-delay:${idx * 70}ms">
                  <div class="fg-rev-bidder">
                    <span class="fg-rev-bidder-id">${UI.renderAvatar(player || { nickname: '玩家' }, { isMe: b.playerId === meId, size: 'xs', prefix: 'fgrv' })} ${UI.escapeHtml(player?.nickname || '玩家')}${b.playerId === meId ? ' (我)' : ''}</span>
                    <strong class="fg-rev-price">${ico('coin')}${b.amount}</strong>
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
                  <span class="fg-rev-unsold-lbl">${ico('transfer')}下次补选候选（${unsoldRacers.length} 名）：</span>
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
            ? `${ico('transfer')}<strong>补选第 ${a.attempt - 1} 次</strong>：你上轮未竞得，请从余下 ${a.revealed.length} 名选手中重新秘密出价（已出价 ${a.submittedCount}/${a.eligibleCount} 人）`
            : a.myBid
              ? `${ico('transfer')}<strong>补选第 ${a.attempt - 1} 次</strong>：已锁定你的补选出价，等待其他落选玩家（已出价 ${a.submittedCount}/${a.eligibleCount} 人）`
              : `${ico('success')}<strong>补选进行中（第 ${a.attempt - 1} 次）</strong>：你本轮已竞得选手，正在等待 ${a.eligibleCount} 名落选玩家完成补选（已出价 ${a.submittedCount}/${a.eligibleCount} 人）`
          : `${ico('gavel')}<strong>第 ${a.round}/${a.totalRounds} 轮密封竞拍</strong>：点选目标选手并在下方设定出价，全员提交后同时亮价！<span class="fg-notice-sub">同目标价高者得（平局随机），每轮须为后续轮次各保留 1 金币</span>`;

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
      if (state.phase === 'LINEUP') {
        const visible = logs.filter(({ text }) =>
          !/已(?:经)?\s*(?:秘密\s*)?提交|提交了(?:本场)?(?:出战名单|阵容)/.test(text)
        );
        visible.push({ time: '', tone: 'info', text: this.lineupProgress(state) });
        return visible;
      }
      if (state.phase === 'ITEM_PHASE' && state.freakGames?.itemPhase) {
        const ip = state.freakGames.itemPhase;
        return [
          ...logs,
          { time: '', tone: 'info', text: `秘密道具选择进度：已提交 ${ip.submittedCount} / ${ip.requiredCount} 人` }
        ];
      }
      return logs;
    },

    renderLineupHtml(state, fg, meId) {
      const submitted = Boolean(fg.myLineup);
      const selected = submitted ? fg.myLineup : this.selectedLineupIds;
      const isElimMode = fg.raceMode === 'elimination';
      const isRelay = fg.raceMode === 'relay';

      const cardsHtml = (fg.myRoster || [])
        .map((r) => {
          const isLockedOut = Boolean(r.eliminated) || (!isElimMode && Boolean(r.used));
          const selIdx = selected.indexOf(r.racerId);
          return P.renderRacerCardHtml(r, {
            used: !isElimMode && r.used,
            eliminated: Boolean(r.eliminated),
            relayLeg: isRelay && selIdx !== -1 ? selIdx + 1 : 0,
            selected: selIdx !== -1,
            disabled: submitted || isLockedOut,
            satOutLastRace: !isLockedOut && r.racerId === 'benchwarmer' && r.satOutLastRace,
            showInspect: true
          });
        })
        .join('');

      const statusHtml = `<span class="fg-sub-tag">🔒 ${UI.escapeHtml(this.lineupProgress(state))}</span>`;
      const weatherStripHtml = fg.weather
        ? `
          <div class="fg-lineup-weather" style="--wf-accent:${fg.weather.color || '#f59e0b'};">
            ${P.getWeatherSvg ? P.getWeatherSvg(fg.weather.id, '32px') : ''}
            <div>
              <div class="fg-lw-title">本场天气事件：<strong>${UI.escapeHtml(fg.weather.name)}</strong>（${UI.escapeHtml(fg.weather.short || '')}）</div>
              <div class="fg-lw-desc">${UI.escapeHtml(fg.weather.desc || '')}</div>
            </div>
            <button id="btn-fg-lineup-weather-flip" type="button" class="fg-tool-btn">🃏 看天气卡</button>
          </div>
        `
        : '';

      const myItemsHtml =
        state.settings?.itemsEnabled !== false && !state.me?.spectator && (fg.myItems || []).length > 0
          ? `
            <div class="fg-lineup-items-strip">
              <span class="fg-items-lbl">🎒 本场手头道具（${fg.myItems.length}/2）：</span>
              ${fg.myItems
                .map(
                  (it) => `
                  <span class="fg-held-item-chip${it.passive ? ' is-passive' : ''}" title="${UI.escapeHtml(it.desc)}">
                    ${P.getItemSvg ? P.getItemSvg(it.id, '22px') : ''}
                    <strong>${UI.escapeHtml(it.name)}</strong> · ${UI.escapeHtml(it.short || '')}
                  </span>
                `
                )
                .join('')}
            </div>
          `
          : '';

      const modeHint = isRelay
        ? '接力赛模式：按先后点选 <strong>2 名</strong>选手（第 1 棒跑 0→15 格交棒，第 2 棒冲刺 15→30 格）'
        : isElimMode
          ? '淘汰大奖赛（共 5 场）：所有在役选手均可重复派战！请秘密选择 <strong>1 名</strong>出战'
          : `请秘密选择 <strong>${fg.picksPerRace} 名</strong>未出战选手`;

      return `
        <div class="fg-phase-banner">
          <div>
            <div class="fg-phase-title">🔒 秘密派人 · 第 ${fg.raceNumber}/${fg.totalRaces} 场【${fg.track.name}】</div>
            <div class="fg-phase-sub">
              本场奖牌：🥇 +${fg.medals.gold} 分 / 🥈 +${fg.medals.silver} 分 · ${modeHint}
              ${fg.lastGoldRacerName ? ` · 上场金牌能力：<strong>${UI.escapeHtml(fg.lastGoldRacerName)}</strong>` : ''}
            </div>
          </div>
          <div class="fg-phase-tools">
            <button id="btn-fg-lineup-catalog" type="button" class="fg-tool-btn">🏅 图鉴</button>
            <span id="fg-inline-timer" class="fg-timer-pill">⏱️ 30s</span>
          </div>
        </div>
        ${weatherStripHtml}
        ${myItemsHtml}
        <div id="fg-lineup-spec-bet" class="fg-spectator-bet-bar hidden"></div>
        <div class="fg-cards-grid">${cardsHtml}</div>
        <div class="fg-lineup-footer">
          <div class="fg-submit-status">${statusHtml}</div>
          ${
            state.me?.spectator
              ? '<span class="fg-sub-tag is-ready">👀 观战席 · 可在上方秘密参与冠军竞猜</span>'
              : `<button
                  id="btn-fg-submit-lineup"
                  type="button"
                  class="btn btn-primary btn-lg"
                  ${submitted || selected.length !== fg.picksPerRace ? 'disabled' : ''}
                >
                  ${submitted ? '✅ 已秘密提交，等待其他玩家...' : `🚀 确认派出（${selected.length}/${fg.picksPerRace}）`}
                </button>`
          }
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
      container.querySelectorAll('[data-fg-debug-weather]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const weatherId = btn.dataset.fgDebugWeather;
          const res = await this.host.emitGameAction('debug_action', { cmd: 'set_weather', weatherId });
          if (!res.ok) UI.showToast(res.error, 'danger');
        });
      });
      container.querySelectorAll('[data-fg-debug-item]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const itemId = btn.dataset.fgDebugItem;
          const res = await this.host.emitGameAction('debug_action', { cmd: 'give_item', itemId });
          if (!res.ok) UI.showToast(res.error, 'danger');
          else UI.showToast(`🛠️ 已发放道具`, 'info', 1400);
        });
      });
    },

    bindNonRaceEvents(state, fg) {
      const catalog = fg.racersCatalog || [];

      this.root.querySelector('#btn-fg-lineup-catalog')?.addEventListener('click', () => {
        this.openCatalogModal(catalog, 'new');
      });

      this.root.querySelector('#btn-fg-lineup-weather-flip')?.addEventListener('click', () => {
        if (fg.weather) {
          this.showWeatherFlipStage(fg.weather, fg.raceNumber, 2800, fg.magicFogHasTarget === false);
        }
      });

      const specContainer = this.root.querySelector('#fg-lineup-spec-bet');
      if (specContainer) {
        this.renderSpectatorBetBar(specContainer, state, fg);
      }

      this.root.querySelectorAll('[data-inspect-racer]').forEach((el) => {
        el.addEventListener('click', (e) => {
          if (el.tagName === 'BUTTON') e.stopPropagation();
          const found = catalog.find((x) => x.id === el.dataset.inspectRacer);
          this.openInspectModal(found);
        });
      });

      if (state.phase === 'LINEUP' && !fg.myLineup) {
        this.root.querySelectorAll('.fg-racer-card:not(.is-used):not(.is-disabled)').forEach((card) => {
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
      const fg = state.freakGames || {};
      const standings = fg.standings || [];
      const champ = standings[0];
      const modeName =
        fg.raceMode === 'relay'
          ? '接力赛（双棒）'
          : fg.raceMode === 'elimination'
            ? '淘汰大奖赛（5 场）'
            : '经典四场大乱斗';
      const rowsHtml = standings
        .map(
          (s, idx) => `
          <div class="standing-row${idx === 0 ? ' is-winner' : ''}">
            <span class="standing-rank">${idx === 0 ? '👑' : `#${idx + 1}`}</span>
            <span class="standing-name">${s.avatar} ${UI.escapeHtml(s.nickname)}</span>
            <span class="standing-stat">🥇${s.gold} 🥈${s.silver}${s.spectatorBadges ? ` · 🎭×${s.spectatorBadges}` : ''}</span>
            <span class="standing-score"><strong>${s.score} 分</strong></span>
          </div>
        `
        )
        .join('');
      return {
        avatar: champ?.avatar || '🏆',
        title: `${champ ? `${champ.nickname} ` : ''}荣膺怪咖总冠军！`,
        subtitle: `${modeName}落幕 · 总分 ${champ?.score || 0} 分（🥇${champ?.gold || 0} 🥈${champ?.silver || 0}）`,
        rowsHtml
      };
    }
  };
})();
