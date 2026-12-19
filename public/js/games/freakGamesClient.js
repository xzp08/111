(() => {
  const UI = window.PlatformUI;
  const SFX = window.PlatformSFX;
  const P = window.FreakPortraits;

  const TILE_PX = 96;
  const START_X = 110;
  const TRACK_TILES = 30;
  const WORLD_W = START_X + TRACK_TILES * TILE_PX + 210;
  const RANK_ROW_H = 44;
  const OWNER_COLORS = ['#38bdf8', '#f97316', '#22c55e', '#e879f9', '#facc15', '#fb7185'];
  const LOW_POWER_KEY = 'fg_low_power_v1';
  const SPEED_KEY = 'fg_anim_speed_v1';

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

      // Presentation preferences
      this.lowPower = loadBoolPref(LOW_POWER_KEY, false);
      this.localSpeed = loadSpeedPref(); // 1 or 2

      // Persistent Horizontal Stadium State
      this.mountedMode = null; // 'race' | 'other'
      this.mountedRaceKey = '';
      this.visualPos = new Map(); // runnerId -> float tile 0..30
      this.runnerEls = new Map(); // runnerId -> DOM refs
      this.minimapDotEls = new Map();
      this.rankRowEls = new Map();
      this.stageRefs = null;

      // Camera State
      this.camX = 0; // world pixel at viewport center
      this.camZoom = 1;
      this.camInitialized = false;
      this.manualFocusRunnerId = null;
      this.manualFocusUntil = 0;
      this.rafId = null;
      this.lastRafTs = 0;

      // Sequential Animation Queue (Dice -> Step-by-step Run -> Tile/Ability FX -> Finish)
      this.animQueue = [];
      this.isPlayingAnim = false;
      this.activeAnimRunnerId = null;
      this.bannerTimer = null;
      this.diceTimer = null;
      this.lastOffscreenSig = '';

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
      this.stopClock();
      this.stopCameraLoop();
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
      this.visualPos.clear();
      this.runnerEls.clear();
      this.minimapDotEls.clear();
      this.rankRowEls.clear();
      this.stageRefs = null;
      this.camInitialized = false;
      this.manualFocusRunnerId = null;
      this.manualFocusUntil = 0;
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

      const promptTimer = document.getElementById('fg-prompt-timer');
      if (promptTimer && fg.activePrompt) {
        promptTimer.textContent = `⏱️ ${sec}s`;
        promptTimer.classList.toggle('is-urgent', sec <= 10);
      }

      if (sec <= 10 && sec > 0 && sec !== this.lastTickSec) {
        this.lastTickSec = sec;
        const isMyTurn =
          (state.phase === 'DRAFT' && fg.draft?.currentPickerId === state.me?.id) ||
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

    // ==================== CAMERA FOLLOW, DYNAMIC ZOOM & OFFSCREEN INDICATORS ====================

    syncVisualPositionsFromState(runners) {
      for (const r of runners) {
        this.visualPos.set(r.id, r.pos);
      }
    },

    focusRunner(runnerId, openCard = true) {
      this.manualFocusRunnerId = runnerId;
      this.manualFocusUntil = Date.now() + 3800;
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

      const { viewport, world, offLeft, offRight } = this.stageRefs;
      const vpW = viewport.clientWidth;
      if (vpW <= 0) return;

      // 1. Update every runner sprite left position & minimap dot
      let minPos = TRACK_TILES;
      let maxPos = 0;
      for (const r of fg.runners) {
        const vPos = this.visualPos.has(r.id) ? this.visualPos.get(r.id) : r.pos;
        if (!r.finished) {
          if (vPos < minPos) minPos = vPos;
          if (vPos > maxPos) maxPos = vPos;
        }
        const entry = this.runnerEls.get(r.id);
        if (entry?.actor) {
          entry.actor.style.left = `${tileToX(vPos)}px`;
        }
        const dot = this.minimapDotEls.get(r.id);
        if (dot) {
          dot.style.left = `${(Math.max(0, Math.min(TRACK_TILES, vPos)) / TRACK_TILES) * 100}%`;
        }
      }
      if (minPos > maxPos) {
        minPos = 0;
        maxPos = TRACK_TILES;
      }

      // 2. Determine focus runner & target zoom
      const now = Date.now();
      let focusId = null;
      if (this.manualFocusRunnerId && now < this.manualFocusUntil) {
        focusId = this.manualFocusRunnerId;
      } else if (this.activeAnimRunnerId) {
        focusId = this.activeAnimRunnerId;
      } else {
        focusId = fg.currentRunnerId || fg.runners[0]?.id;
      }
      const focusRunner = fg.runners.find((r) => r.id === focusId) || fg.runners[0];
      const focusPos = this.visualPos.has(focusRunner.id)
        ? this.visualPos.get(focusRunner.id)
        : focusRunner.pos;

      const spreadTiles = Math.max(0, maxPos - minPos);
      const minZoom = vpW < 520 ? 0.64 : 0.72;
      let targetZoom = 1.0;
      if (spreadTiles > 5) {
        const neededWidth = (spreadTiles + 4.5) * TILE_PX;
        targetZoom = Math.max(minZoom, Math.min(1.0, vpW / neededWidth));
      }

      // If everyone fits in view at targetZoom (and user isn't manually inspecting one), frame midpoint!
      const canFitAll = (spreadTiles + 3.2) * TILE_PX * targetZoom <= vpW;
      const isManual = this.manualFocusRunnerId && now < this.manualFocusUntil;
      const targetWorldCenterX =
        canFitAll && !isManual && !this.activeAnimRunnerId
          ? tileToX((minPos + maxPos) / 2)
          : tileToX(focusPos);

      // Clamp camera inside world bounds
      const halfViewWorld = vpW / (2 * targetZoom);
      const minCamX = halfViewWorld;
      const maxCamX = Math.max(minCamX, WORLD_W - halfViewWorld);
      const clampedTargetX = Math.max(minCamX, Math.min(maxCamX, targetWorldCenterX));

      if (!this.camInitialized) {
        this.camX = clampedTargetX;
        this.camZoom = targetZoom;
        this.camInitialized = true;
      } else {
        const lerp = 1 - Math.exp(-dt * 0.0085);
        this.camX += (clampedTargetX - this.camX) * lerp;
        this.camZoom += (targetZoom - this.camZoom) * lerp;
      }

      // Clamp camera strictly inside world bounds so ZERO dark-blue edge gaps ever appear!
      const rawTranslateX = vpW / 2 - this.camX * this.camZoom;
      const minTranslateX = Math.min(0, vpW - WORLD_W * this.camZoom);
      const translateX = Math.min(0, Math.max(minTranslateX, rawTranslateX));
      world.style.height = `${(100 / this.camZoom).toFixed(2)}%`;
      world.style.transform = `translate3d(${translateX.toFixed(1)}px, 0, 0) scale(${this.camZoom.toFixed(4)})`;

      // 3. Update Offscreen Edge Indicators (Left & Right)
      const leftList = [];
      const rightList = [];
      for (const r of fg.runners) {
        const vPos = this.visualPos.has(r.id) ? this.visualPos.get(r.id) : r.pos;
        const screenX = tileToX(vPos) * this.camZoom + translateX;
        const distFromFocus = Math.round(Math.abs(vPos - focusPos));
        if (screenX < 24) {
          leftList.push({ r, vPos: Math.round(vPos), dist: distFromFocus });
        } else if (screenX > vpW - 24) {
          rightList.push({ r, vPos: Math.round(vPos), dist: distFromFocus });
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
          const isCur = idx === fg.raceIndex && state.status === 'playing' && state.phase !== 'DRAFT';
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
          ${state.phase === 'DRAFT' ? `<button type="button" class="btn btn-debug btn-xs" data-fg-debug-cmd="auto_finish_draft">⏭️ 自动选秀</button>` : ''}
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
        this.gameAliveBadge.textContent = `第 ${fg.raceNumber}/${fg.totalRaces} 场 · ${fg.track?.name || ''}`;
      }

      if (fg.racersCatalog) {
        this.renderGuide(fg.racersCatalog);
      }

      const lineupKey = `${state.roundNumber}_${fg.raceIndex}`;
      if (state.phase === 'LINEUP' && this.lastLineupRaceKey !== lineupKey) {
        this.lastLineupRaceKey = lineupKey;
        this.selectedLineupIds = [];
      }

      const isRaceScene =
        (state.phase === 'PRE_RACE' ||
          state.phase === 'RACE_TURN' ||
          state.phase === 'ABILITY_PROMPT' ||
          state.phase === 'RACE_RESULT' ||
          state.status === 'finished') &&
        Array.isArray(fg.runners) &&
        fg.runners.length > 0;

      if (isRaceScene) {
        this.renderPersistentRaceScene(state, fg, meId, isHost, showDebug);
      } else {
        this.stopCameraLoop();
        this.mountedMode = 'other';
        this.mountedRaceKey = '';
        this.stageRefs = null;

        const hudHtml = `<div class="fg-hud-bar">${this.buildHudHtml(state, fg, meId)}</div>`;
        const debugHtml = showDebug ? this.renderDebugBarHtml(state, fg) : '';
        const mainHtml =
          state.phase === 'DRAFT'
            ? this.renderDraftHtml(state, fg, meId)
            : this.renderLineupHtml(state, fg, meId);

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
        actor.addEventListener('click', () => this.focusRunner(rid, true));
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

    // ==================== DRAFT & LINEUP RENDERERS (PRESERVED) ====================

    renderDraftHtml(state, fg, meId) {
      const d = fg.draft;
      if (!d) return '';
      const isMyPick = d.currentPickerId === meId;
      const curPicker = d.pickOrder[d.pickCursor];
      const dirLabel = d.direction === 'forward' ? '正序 →' : '← 逆序';

      const snakeHtml = d.pickOrder
        .map((node, i) => {
          const cls = i < d.pickCursor ? ' is-done' : i === d.pickCursor ? ' is-current' : '';
          return `<span class="fg-snake-node${cls}">${node.avatar} ${UI.escapeHtml(node.nickname)}</span>`;
        })
        .join('<span style="opacity:0.45;">›</span>');

      const cardsHtml = d.revealed
        .map((r) => P.renderRacerCardHtml(r, { disabled: !isMyPick, showInspect: true }))
        .join('');

      const myRosterHtml = (fg.myRoster || [])
        .map(
          (r) => `
          <div class="fg-roster-mini-chip" data-inspect-racer="${r.racerId}" style="cursor:pointer;">
            ${P.getPortraitSvg(r.racerId)}
            <span>${UI.escapeHtml(r.name)}</span>
          </div>
        `
        )
        .join('');

      return `
        <div class="fg-phase-banner">
          <div>
            <div class="fg-phase-title">📋 蛇形选秀 · 第 ${d.batchIndex + 1}/${d.totalBatches} 批（${dirLabel}）</div>
            <div class="fg-phase-sub">
              ${isMyPick ? '👉 轮到你了！点击下方任意一名选手加入你的阵容' : `⏳ 等待 ${UI.escapeHtml(curPicker?.nickname || '')} 挑选选手...`}
            </div>
          </div>
          <span id="fg-inline-timer" class="fg-timer-pill">⏱️ 30s</span>
        </div>
        <div class="fg-snake-strip">${snakeHtml}</div>
        <div class="fg-cards-grid">${cardsHtml}</div>
        <div class="fg-roster-tray">
          <div class="fg-tray-title">🎒 我已选中的阵容（${fg.myRoster.length} / ${d.totalBatches * 2}）</div>
          <div class="fg-roster-mini-list">${myRosterHtml || '<span style="opacity:0.65;font-size:12px;">尚未挑选选手</span>'}</div>
        </div>
      `;
    },

    renderLineupHtml(state, fg, meId) {
      const submitted = Boolean(fg.myLineup);
      const selected = submitted ? fg.myLineup : this.selectedLineupIds;
      const seated = (state.players || []).filter((p) => !p.spectator);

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

      const statusHtml = seated
        .map((p) => {
          const ready = fg.submittedPlayerIds.includes(p.id);
          return `<span class="fg-sub-tag${ready ? ' is-ready' : ''}">${p.avatar} ${UI.escapeHtml(p.nickname)} ${ready ? '✅ 已锁定' : '⏳ 思考中'}</span>`;
        })
        .join('');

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

      if (state.phase === 'DRAFT' && fg.draft?.currentPickerId === state.me?.id) {
        this.root.querySelectorAll('.fg-racer-card:not(.is-disabled)').forEach((card) => {
          card.addEventListener('click', async () => {
            const racerId = card.dataset.racerId;
            if (!racerId) return;
            SFX.playCard?.();
            const res = await this.host.emitGameAction('draft_pick', { racerId });
            if (!res.ok) UI.showToast(res.error, 'danger');
          });
        });
      }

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
