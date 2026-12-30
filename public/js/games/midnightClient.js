(() => {
  const UI = window.PlatformUI;
  const SFX = window.PlatformSFX;
  const Art = window.MidnightArt;
  const MTA = window.MidnightAudio;

  const AUTO_COVER_MS = 10000;
  const MARK_META = {
    suspect: { label: '怀疑', short: '疑', cls: 'is-mark-suspect' },
    clear: { label: '排除', short: '排', cls: 'is-mark-clear' },
    pending: { label: '待定', short: '待', cls: 'is-mark-pending' }
  };
  const MARK_CYCLE = ['suspect', 'clear', 'pending', null];

  window.GameClients = window.GameClients || {};

  window.GameClients.midnight_testimony = {
    id: 'midnight_testimony',
    guideTabLabel: '档案说明',
    phrases: [],

    init(host) {
      this.host = host;
      this.fxTimers = UI.createEffectTimers();
      this.root = document.getElementById('midnight-game-root');
      this.gameAliveBadge = document.getElementById('game-alive-badge');
      this.topCountdownPill = document.getElementById('top-countdown-pill');
      this.cardGuideList = document.getElementById('card-guide-list');

      this.visible = false;
      this.shellMounted = false;
      this.guideRendered = false;
      this.refs = null;

      // Static 120-card forensic dossier catalog fetched from /api/midnight
      this.catalog = null;
      this.detailByCardId = {};
      this.loadCatalog();

      // Local interactive selections (strictly private until explicit submit)
      this.truthWeaponId = null;
      this.truthClueId = null;
      this.reviseOldBoardId = null;
      this.reviseOptionIndex = null;
      this.pendingPointerCardId = null;
      this.quickMarkMode = false; // false = click opens dossier (or picks accuse), true = quick-cycle private mark
      this.accuseSuspectId = null;
      this.accuseWeaponId = null;
      this.accuseClueId = null;
      this.witnessTargetId = null;
      this.audioMixerOpen = false;
      this.summaryCollapsed = false;
      this.isBusy = false;

      // Identity card 3D flip + 10s auto-cover state
      this.idRevealed = false;
      this.idCoverDeadline = 0;
      this.idCoverInterval = null;

      // Dossier flip-open modal state
      this.zoomCard = null;

      // Reconnect-safe state diff trackers
      this.hasSeenState = false;
      this.lastTurnId = null;
      this.lastPhase = null;
      this.lastRound = null;
      this.lastNextBoardId = null;
      this.lastBoardIndices = new Map();
      this.justStampedBoards = new Map();
      this.lastPointerSeq = 0;
      this.justPointedCardId = null;
      this.lastAccusationsLen = 0;
      this.gameoverSoundRound = 0;

      // Live discussion speech bubbles & feed (survives room_state re-renders!)
      this.activePhrases = new Map();
      this.recentSpeeches = [];
      this.speechSeq = 0;

      // Countdown ticker
      this.countdownInterval = null;
      this.deadlineAt = null;
      this.lastTickSec = null;
    },

    async loadCatalog() {
      if (this.catalog) return;
      try {
        const res = await fetch('/api/midnight');
        if (!res.ok) return;
        const data = await res.json();
        this.catalog = data;
        const map = {};
        for (const w of data.weapons || []) map[w.id] = { kind: 'weapon', ...w };
        for (const c of data.clues || []) map[c.id] = { kind: 'clue', ...c };
        this.detailByCardId = map;
        if (this.zoomCard) {
          this.renderZoomDialog();
        }
      } catch (_) {}
    },

    setVisible(visible) {
      this.visible = Boolean(visible);
      if (this.root) this.root.classList.toggle('hidden', !visible);
      if (MTA) MTA.setActive(this.visible);
      if (!visible) {
        this.audioMixerOpen = false;
        this.refs?.audioPopover?.classList.add('hidden');
        this.stopCountdown();
        this.clearIdAutoCover();
        this.hideOverlays();
      } else {
        if (this.topCountdownPill) this.topCountdownPill.classList.add('hidden');
        this.loadCatalog();
      }
    },

    hideOverlays() {
      this.fxTimers.clear();
      this.zoomCard = null;
      if (this.refs?.accuseStage) {
        this.refs.accuseStage.classList.add('hidden');
        this.refs.accuseStage.innerHTML = '';
      }
      if (this.refs?.spotlightStage) {
        this.refs.spotlightStage.classList.add('hidden');
        this.refs.spotlightStage.innerHTML = '';
      }
      if (this.refs?.revealStage) {
        this.refs.revealStage.classList.add('hidden');
        this.refs.revealStage.innerHTML = '';
      }
      if (this.refs?.zoomModal) {
        this.refs.zoomModal.classList.add('hidden');
      }
    },

    resetRoomTracking() {
      this.stopCountdown();
      this.clearIdAutoCover();
      this.hideOverlays();
      this.shellMounted = false;
      this.refs = null;
      this.truthWeaponId = null;
      this.truthClueId = null;
      this.reviseOldBoardId = null;
      this.reviseOptionIndex = null;
      this.pendingPointerCardId = null;
      this.quickMarkMode = false;
      this.accuseSuspectId = null;
      this.accuseWeaponId = null;
      this.accuseClueId = null;
      this.witnessTargetId = null;
      this.audioMixerOpen = false;
      this.summaryCollapsed = false;
      this.isBusy = false;
      this.idRevealed = false;
      this.hasSeenState = false;
      this.lastTurnId = null;
      this.lastPhase = null;
      this.lastRound = null;
      this.lastNextBoardId = null;
      this.lastBoardIndices = new Map();
      this.justStampedBoards = new Map();
      this.lastPointerSeq = 0;
      this.justPointedCardId = null;
      this.lastAccusationsLen = 0;
      this.gameoverSoundRound = 0;
      this.activePhrases = new Map();
      this.recentSpeeches = [];
      this.speechSeq = 0;
      this.deadlineAt = null;
      this.lastTickSec = null;
      if (MTA) MTA.setActive(false);
      if (this.root) this.root.innerHTML = '';
    },

    // ==================== SIDEBAR GUIDE TAB ====================
    renderGuide() {
      if (!this.cardGuideList) return;
      if (this.guideRendered && this.cardGuideList.dataset.game === 'midnight_testimony') return;
      this.cardGuideList.dataset.game = 'midnight_testimony';
      this.guideRendered = true;

      const roles = ['coroner', 'killer', 'investigator', 'witness', 'second_witness', 'accomplice'];
      this.cardGuideList.innerHTML = `
        <div class="mt-guide-wrap">
          <div class="mt-guide-intro">
            <strong>午夜证词 · 凶案卷宗指南</strong>
            <p>验尸官通过 6 块午夜场景板蜡印与每轮最多 2 枚「证物指向标记」（凶器与线索同等适用）传递推理方向。点击任意证物可翻开详细档案并打上私人标记（怀疑 / 排除 / 待定，仅自己可见）。</p>
          </div>
          <div class="mt-guide-roles">
            ${roles
              .map((r) => {
                const meta = Art.ROLE_META[r];
                return `
                  <div class="mt-guide-role-card is-${meta.team}">
                    <div class="mt-guide-role-icon">${Art.renderRoleCrestSvg(r)}</div>
                    <div class="mt-guide-role-body">
                      <div class="mt-guide-role-head">
                        <strong>${meta.name}</strong>
                        <span class="mt-guide-team-tag">${meta.teamLabel}</span>
                      </div>
                      <p>${meta.summary}</p>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
          <div class="mt-guide-note">
            <strong>胜负要点：</strong>4 人为验尸官+凶手+2 调查员；5 人起加入「目击者」与「第二目击者」；6–10 人再加「共犯」。破案后若有目击者，凶手 30 秒内<strong>仅指中「目击者」方可翻盘，猜「第二目击者」判负</strong>！
          </div>
        </div>
      `;
    },

    // ==================== PERSISTENT MIDNIGHT CRIME-SCENE SHELL ====================
    ensureShell() {
      if (this.shellMounted && this.root?.querySelector('.mt-shell')) return;
      if (!this.root) return;

      this.root.innerHTML = `
        <div class="mt-shell">
          <!-- Midnight Rainy Window Shadow & Subtle Desk-Lamp Atmosphere -->
          <div class="mt-rain-window-layer" aria-hidden="true">
            <div class="mt-window-mullion left"></div>
            <div class="mt-window-mullion right"></div>
            <div class="mt-rain-streaks"></div>
            <div class="mt-lamp-halo"></div>
            <div class="mt-heartbeat-vignette"></div>
          </div>

          <header class="mt-stage-banner" id="mt-stage-banner">
            <div class="mt-banner-left">
              <span class="mt-phase-tag" id="mt-phase-tag">准备中</span>
              <div class="mt-banner-copy">
                <div class="mt-banner-title" id="mt-banner-title">午夜证词 · 勘验档案室</div>
                <div class="mt-banner-sub" id="mt-banner-sub">正在整理案发现场档案…</div>
              </div>
            </div>
            <div class="mt-banner-right">
              <span class="mt-mute-pill hidden" id="mt-mute-pill">
                ${Art.renderUiIcon('mute', 'mt-inline-svg')}
                <span>禁言提示：验尸官不可语音或文字提示</span>
              </span>
              <span class="mt-round-pill" id="mt-round-pill">第 1 / 3 轮</span>
              <span class="mt-progress-pill" id="mt-progress-pill">进度 0 / 0</span>
              <span class="mt-accuse-count-pill" id="mt-accuse-count-pill">已指控 0 次</span>
              <div class="mt-audio-ctl-wrap">
                <button type="button" class="mt-audio-btn" id="mt-btn-audio-mixer" title="午夜证词雨夜与档案音效混音台">
                  ${Art.renderUiIcon('sound', 'mt-xs-svg')}
                  <span>案卷声效</span>
                </button>
                <div class="mt-audio-popover hidden" id="mt-audio-popover" role="dialog" aria-label="午夜证词音效混音台"></div>
              </div>
              <span class="mt-timer-pill hidden" id="mt-timer-pill">
                ${Art.renderUiIcon('clock', 'mt-inline-svg')}
                <strong id="mt-timer-text">60s</strong>
              </span>
            </div>
          </header>

          <div class="mt-chamber-scroll" id="mt-chamber-scroll">
            <section class="mt-boards-section" aria-label="六块午夜场景板">
              <div class="mt-section-bar">
                <div class="mt-section-heading">
                  ${Art.renderUiIcon('seal', 'mt-inline-svg')}
                  <span>法医勘验场景板 · 六室卷宗</span>
                  <span class="mt-section-hint" id="mt-boards-hint">验尸官蜡印是全桌公开勘验线索</span>
                </div>
                <div class="mt-coroner-bar-actions" id="mt-coroner-bar-actions"></div>
              </div>
              <div class="mt-revise-next-box hidden" id="mt-revise-next-box"></div>
              <div class="mt-boards-grid" id="mt-boards-grid"></div>
              <div class="mt-history-section hidden" id="mt-history-section" aria-label="已换下的历史旧板">
                <div class="mt-history-bar">
                  <span class="mt-history-heading">
                    ${Art.renderUiIcon('history', 'mt-inline-svg')}
                    <span>已替换的旧场景板（历史记录，原蜡印永久保留）</span>
                  </span>
                  <span class="mt-history-count" id="mt-history-count"></span>
                </div>
                <div class="mt-history-grid" id="mt-history-grid"></div>
              </div>
            </section>

            <!-- Per-Round Pointing & Board Summary Ledger (shown in DISCUSS / FINAL_ACCUSE / REVISE / WITNESS) -->
            <section class="mt-summary-section hidden" id="mt-summary-section" aria-label="每轮勘验指向汇总表"></section>

            <section class="mt-table-section" aria-label="长桌证物陈列">
              <div class="mt-section-bar">
                <div class="mt-section-heading">
                  ${Art.renderUiIcon('clue', 'mt-inline-svg')}
                  <span>橡木证物台 · 全员档案陈列</span>
                  <span class="mt-section-hint" id="mt-table-hint">点击任意证物翻开详尽档案与私人标记</span>
                </div>
                <div class="mt-table-bar-right">
                  <div class="mt-quick-mark-bar hidden" id="mt-quick-mark-bar"></div>
                  <div class="mt-coroner-plaque" id="mt-coroner-plaque"></div>
                </div>
              </div>
              <div class="mt-pointer-confirm-bar hidden" id="mt-pointer-confirm-bar"></div>
              <div class="mt-table-grid" id="mt-table-grid"></div>
            </section>
          </div>

          <section class="mt-bottom-dock" id="mt-bottom-dock">
            <div class="mt-id-card-dock" id="mt-id-card-dock">
              <button type="button" class="mt-id-card-btn" id="mt-id-card-btn" aria-pressed="false" title="点击翻开/盖住秘密身份卡">
                <div class="mt-id-card-inner" id="mt-id-card-inner">
                  <div class="mt-id-face mt-id-back">
                    <div class="mt-id-back-art">${Art.renderCardBackSvg('mt-id-back-svg')}</div>
                    <div class="mt-id-back-title">机密身份卷宗</div>
                    <div class="mt-id-back-tip">点击翻看（10 秒后自动盖住）</div>
                  </div>
                  <div class="mt-id-face mt-id-front" id="mt-id-front"></div>
                </div>
              </button>
            </div>

            <div class="mt-action-panel" id="mt-action-panel"></div>
          </section>

          <div class="mt-fx-layer" id="mt-fx-layer" aria-live="polite">
            <div class="mt-spotlight-stage hidden" id="mt-spotlight-stage"></div>
            <div class="mt-accuse-stage hidden" id="mt-accuse-stage"></div>
            <div class="mt-reveal-stage hidden" id="mt-reveal-stage"></div>
          </div>

          <div class="mt-zoom-backdrop hidden" id="mt-zoom-modal" role="dialog" aria-modal="true">
            <div class="mt-zoom-card-dialog" id="mt-zoom-dialog"></div>
          </div>
        </div>
      `;

      this.refs = {
        shell: this.root.querySelector('.mt-shell'),
        phaseTag: this.root.querySelector('#mt-phase-tag'),
        bannerTitle: this.root.querySelector('#mt-banner-title'),
        bannerSub: this.root.querySelector('#mt-banner-sub'),
        mutePill: this.root.querySelector('#mt-mute-pill'),
        roundPill: this.root.querySelector('#mt-round-pill'),
        progressPill: this.root.querySelector('#mt-progress-pill'),
        accuseCountPill: this.root.querySelector('#mt-accuse-count-pill'),
        audioBtn: this.root.querySelector('#mt-btn-audio-mixer'),
        audioPopover: this.root.querySelector('#mt-audio-popover'),
        timerPill: this.root.querySelector('#mt-timer-pill'),
        timerText: this.root.querySelector('#mt-timer-text'),
        boardsHint: this.root.querySelector('#mt-boards-hint'),
        coronerBarActions: this.root.querySelector('#mt-coroner-bar-actions'),
        reviseNextBox: this.root.querySelector('#mt-revise-next-box'),
        boardsGrid: this.root.querySelector('#mt-boards-grid'),
        historySection: this.root.querySelector('#mt-history-section'),
        historyCount: this.root.querySelector('#mt-history-count'),
        historyGrid: this.root.querySelector('#mt-history-grid'),
        summarySection: this.root.querySelector('#mt-summary-section'),
        tableHint: this.root.querySelector('#mt-table-hint'),
        quickMarkBar: this.root.querySelector('#mt-quick-mark-bar'),
        coronerPlaque: this.root.querySelector('#mt-coroner-plaque'),
        pointerConfirmBar: this.root.querySelector('#mt-pointer-confirm-bar'),
        tableGrid: this.root.querySelector('#mt-table-grid'),
        idCardBtn: this.root.querySelector('#mt-id-card-btn'),
        idCardInner: this.root.querySelector('#mt-id-card-inner'),
        idFront: this.root.querySelector('#mt-id-front'),
        actionPanel: this.root.querySelector('#mt-action-panel'),
        spotlightStage: this.root.querySelector('#mt-spotlight-stage'),
        accuseStage: this.root.querySelector('#mt-accuse-stage'),
        revealStage: this.root.querySelector('#mt-reveal-stage'),
        zoomModal: this.root.querySelector('#mt-zoom-modal'),
        zoomDialog: this.root.querySelector('#mt-zoom-dialog')
      };

      this.refs.idCardBtn.addEventListener('click', () => this.toggleIdentityCard());
      this.refs.zoomModal.addEventListener('click', (e) => {
        if (e.target === this.refs.zoomModal || e.target.closest('[data-close-zoom]')) {
          this.closeZoomModal();
        }
      });

      // Audio mixer popover toggle + click-through protection
      this.refs.audioBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        MTA?.unlock?.();
        this.audioMixerOpen = !this.audioMixerOpen;
        this.renderAudioMixer();
      });
      this.refs.audioPopover?.addEventListener('click', (e) => e.stopPropagation());
      this.refs.shell.addEventListener('click', (e) => {
        MTA?.unlock?.();
        if (
          this.audioMixerOpen &&
          !e.target.closest('#mt-audio-popover') &&
          !e.target.closest('#mt-btn-audio-mixer')
        ) {
          this.audioMixerOpen = false;
          this.refs.audioPopover?.classList.add('hidden');
        }
      });
      window.addEventListener('platform:sound-toggle', () => {
        if (this.visible) this.renderAudioMixer();
      });

      this.shellMounted = true;
    },

    // ==================== HORROR-NOIR AUDIO MIXER POPOVER ====================
    renderAudioMixer() {
      if (!this.refs?.audioPopover || !this.refs?.audioBtn || !MTA) return;
      const p = MTA.getPrefs();
      const allMuted = p.platformMuted || (!p.rainEnabled && !p.sfxEnabled && !p.scoreEnabled);
      this.refs.audioBtn.classList.toggle('is-muted', allMuted);
      this.refs.audioBtn.classList.toggle('is-open', this.audioMixerOpen);
      const labelSpan = this.refs.audioBtn.querySelector('span');
      if (labelSpan) labelSpan.textContent = allMuted ? '声效·静' : '案卷声效';

      if (!this.audioMixerOpen) {
        this.refs.audioPopover.classList.add('hidden');
        return;
      }

      const auditions = [
        ['rain', '雨夜远雷'],
        ['paper', '翻档案纸'],
        ['stamp', '指向印章'],
        ['piano', '低沉钢琴'],
        ['heartbeat', '指认心跳'],
        ['tick', '怀表滴答'],
        ['strings', '真相弦乐']
      ];

      this.refs.audioPopover.classList.remove('hidden');
      this.refs.audioPopover.innerHTML = `
        <div class="mt-audio-head">
          <strong>午夜案卷声景</strong>
          <span class="mt-audio-status">${p.heartbeatMode === 'fast' ? '心跳加速中' : p.pianoActive ? '雨夜钢琴' : '雨夜环境'}</span>
        </div>
        ${p.platformMuted ? '<div class="mt-audio-muted-warn">顶部全局「静音」已开启，点击下方或顶部按钮恢复</div>' : ''}
        <div class="mt-audio-rows">
          <div class="mt-audio-row">
            <button type="button" class="mt-audio-toggle ${p.rainEnabled && !p.platformMuted ? 'is-on' : ''}" data-mt-toggle="rainEnabled">雨雷</button>
            <input type="range" min="0" max="100" value="${Math.round(p.rainVolume * 100)}" data-mt-vol="rainVolume" aria-label="雨声雷声背景音量" />
            <span class="mt-audio-pct">${Math.round(p.rainVolume * 100)}%</span>
          </div>
          <div class="mt-audio-row">
            <button type="button" class="mt-audio-toggle ${p.sfxEnabled && !p.platformMuted ? 'is-on' : ''}" data-mt-toggle="sfxEnabled">档案</button>
            <input type="range" min="0" max="100" value="${Math.round(p.sfxVolume * 100)}" data-mt-vol="sfxVolume" aria-label="翻纸印章滴答音量" />
            <span class="mt-audio-pct">${Math.round(p.sfxVolume * 100)}%</span>
          </div>
          <div class="mt-audio-row">
            <button type="button" class="mt-audio-toggle ${p.scoreEnabled && !p.platformMuted ? 'is-on' : ''}" data-mt-toggle="scoreEnabled">乐章</button>
            <input type="range" min="0" max="100" value="${Math.round(p.scoreVolume * 100)}" data-mt-vol="scoreVolume" aria-label="钢琴心跳弦乐音量" />
            <span class="mt-audio-pct">${Math.round(p.scoreVolume * 100)}%</span>
          </div>
        </div>
        <div class="mt-audio-audition">
          <div class="mt-audio-aud-title">恐怖推理音效逐项试听</div>
          <div class="mt-audio-aud-grid">
            ${auditions.map(([id, lbl]) => `<button type="button" class="mt-aud-btn" data-mt-aud="${id}">${lbl}</button>`).join('')}
          </div>
        </div>
      `;

      this.refs.audioPopover.querySelectorAll('[data-mt-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.mtToggle;
          MTA.unlock();
          if (p.platformMuted && SFX?.toggle) {
            SFX.toggle();
            const topBtn = document.getElementById('btn-sound-toggle');
            if (topBtn) {
              topBtn.textContent = '🔊 音效';
              topBtn.classList.remove('is-muted');
            }
            MTA.updatePrefs({ [key]: true });
          } else {
            MTA.updatePrefs({ [key]: !MTA.getPrefs()[key] });
          }
          MTA.playMarkClick('pending');
          this.renderAudioMixer();
        });
      });

      this.refs.audioPopover.querySelectorAll('[data-mt-vol]').forEach((input) => {
        input.addEventListener('input', () => {
          const key = input.dataset.mtVol;
          const val = Number(input.value) / 100;
          MTA.updatePrefs({ [key]: val });
          const pct = input.nextElementSibling;
          if (pct) pct.textContent = `${Math.round(val * 100)}%`;
        });
      });

      this.refs.audioPopover.querySelectorAll('[data-mt-aud]').forEach((btn) => {
        btn.addEventListener('click', () => {
          MTA.audition(btn.dataset.mtAud);
        });
      });
    },

    // ==================== IDENTITY CARD 3D FLIP + 10S AUTO-COVER ====================
    toggleIdentityCard() {
      const state = this.host?.getState?.();
      if (!state?.midnight?.self) return;
      if (this.idRevealed) {
        this.coverIdentityCard(true);
      } else {
        this.revealIdentityCard();
      }
    },

    revealIdentityCard() {
      this.idRevealed = true;
      this.idCoverDeadline = Date.now() + AUTO_COVER_MS;
      if (MTA) MTA.playPaperFlip();
      else SFX.cardFlip();
      this.syncIdentityFlipClasses();
      this.startIdAutoCoverTimer();
    },

    coverIdentityCard(playSound = false) {
      if (!this.idRevealed && !this.idCoverInterval) return;
      this.idRevealed = false;
      this.idCoverDeadline = 0;
      this.clearIdAutoCover();
      if (playSound) {
        if (MTA) MTA.playPaperFlip();
        else SFX.cardFlip();
      }
      this.syncIdentityFlipClasses();
    },

    clearIdAutoCover() {
      if (this.idCoverInterval) {
        clearInterval(this.idCoverInterval);
        this.idCoverInterval = null;
      }
    },

    startIdAutoCoverTimer() {
      this.clearIdAutoCover();
      this.idCoverInterval = setInterval(() => {
        if (!this.idRevealed) {
          this.clearIdAutoCover();
          return;
        }
        const remMs = this.idCoverDeadline - Date.now();
        if (remMs <= 0) {
          this.coverIdentityCard(false);
          return;
        }
        const timerEl = this.refs?.idFront?.querySelector('.mt-id-autocover-sec');
        if (timerEl) {
          timerEl.textContent = `${Math.ceil(remMs / 1000)}s 后自动盖住`;
        }
      }, 250);
    },

    syncIdentityFlipClasses() {
      if (!this.refs?.idCardBtn || !this.refs?.idCardInner) return;
      this.refs.idCardBtn.setAttribute('aria-pressed', this.idRevealed ? 'true' : 'false');
      this.refs.idCardInner.classList.toggle('is-flipped', this.idRevealed);
    },

    // ==================== ARCHIVE DOSSIER FLIP-OPEN DETAIL MODAL ====================
    openZoomModal(card, type, ownerId, ownerName) {
      if (!this.refs?.zoomModal || !this.refs?.zoomDialog || !card) return;
      this.zoomCard = { card, type, ownerId, ownerName };
      this.loadCatalog();
      this.renderZoomDialog(true);
      this.refs.zoomModal.classList.remove('hidden');
      if (MTA) MTA.playPaperFlip();
      else SFX.cardFlip();
    },

    renderZoomDialog(animateFlip = false) {
      if (!this.zoomCard || !this.refs?.zoomDialog) return;
      const { card, type, ownerId, ownerName } = this.zoomCard;
      const state = this.host?.getState?.();
      const mt = state?.midnight;
      const self = mt?.self || null;
      const phase = state?.phase;
      const isWeapon = type === 'weapon';
      const detail = this.detailByCardId[card.id]?.detail || null;
      const exhibitCode = `${isWeapon ? 'EX-W' : 'EX-C'}${String(card.id || '').slice(1).padStart(2, '0')}`;
      const myMark = self?.privateMarks?.[card.id] || null;
      const cardPointers = (mt?.pointers || []).filter((p) => p.cardId === card.id);

      const canPrivateMark = Boolean(self && self.role !== 'coroner' && state?.status === 'playing');
      const canCoronerPoint = Boolean(
        self?.role === 'coroner' &&
          ['HINT', 'REVISE', 'DISCUSS'].includes(phase) &&
          (mt?.pointers || []).filter((p) => p.round === mt.round).length < (mt?.maxPointersPerRound || 2) &&
          !(mt?.pointers || []).some((p) => p.round === mt.round && p.cardId === card.id)
      );
      const canFillAccuse = Boolean(
        (phase === 'DISCUSS' || phase === 'FINAL_ACCUSE') &&
          self?.canAccuse &&
          ownerId &&
          ownerId !== state?.me?.id &&
          ownerId !== mt?.coronerId
      );

      const fieldsHtml = detail
        ? isWeapon
          ? `
            <div class="mt-dossier-field"><span>外观特征</span><p>${UI.escapeHtml(detail.appearance)}</p></div>
            <div class="mt-dossier-field"><span>伤口特征</span><p>${UI.escapeHtml(detail.wound)}</p></div>
            <div class="mt-dossier-field"><span>可能作案方式</span><p>${UI.escapeHtml(detail.method)}</p></div>
            <div class="mt-dossier-field"><span>容易留下的痕迹</span><p>${UI.escapeHtml(detail.traces)}</p></div>
          `
          : `
            <div class="mt-dossier-field"><span>现场状态</span><p>${UI.escapeHtml(detail.sceneState)}</p></div>
            <div class="mt-dossier-field"><span>能证明什么</span><p>${UI.escapeHtml(detail.proves)}</p></div>
            <div class="mt-dossier-field is-caution"><span>不能单独证明</span><p>${UI.escapeHtml(detail.cannotProve)}</p></div>
          `
        : '<div class="mt-dossier-loading">正在调阅验尸房原始卷宗…</div>';

      const markControlsHtml = canPrivateMark
        ? `
          <div class="mt-dossier-marks">
            <span class="mt-dossier-marks-lbl">${Art.renderUiIcon('tag', 'mt-xs-svg')} 私人推理笔记（仅你可见）：</span>
            <div class="mt-dossier-marks-btns">
              ${['suspect', 'clear', 'pending']
                .map((mk) => {
                  const m = MARK_META[mk];
                  return `<button type="button" class="mt-mark-pill ${m.cls} ${myMark === mk ? 'is-active' : ''}" data-dossier-mark="${mk}">${m.label}</button>`;
                })
                .join('')}
              ${
                myMark
                  ? '<button type="button" class="mt-mark-pill is-mark-clear-btn" data-dossier-mark="none">清除</button>'
                  : ''
              }
            </div>
          </div>
        `
        : '';

      const pointerTagsHtml =
        cardPointers.length > 0
          ? `<div class="mt-dossier-pointed-banner">${Art.renderPointerTackSvg('mt-dossier-tack-svg')}<span>验尸官已在 ${cardPointers.map((p) => `第 ${p.round} 轮`).join('、')}将勘验指向落于此证物</span></div>`
          : '';

      this.refs.zoomDialog.innerHTML = `
        <div class="mt-dossier-folder is-${type} ${animateFlip ? 'is-flip-opening' : ''}">
          <div class="mt-dossier-tab-strip">
            <span class="mt-dossier-code">${exhibitCode} · ${isWeapon ? '凶器证物卷宗' : '现场线索卷宗'}</span>
            <span class="mt-dossier-owner">陈列席位：${UI.escapeHtml(ownerName || '长桌')}</span>
            <button type="button" class="mt-dossier-x" data-close-zoom aria-label="合上卷宗">✕</button>
          </div>
          <div class="mt-dossier-body">
            <div class="mt-dossier-photo-col">
              <div class="mt-dossier-polaroid is-${type}">
                <span class="mt-polaroid-clip" aria-hidden="true"></span>
                <div class="mt-dossier-photo-frame">${Art.renderCardIcon(card.id, 'mt-zoom-svg')}</div>
                <div class="mt-dossier-photo-caption">
                  <strong>${UI.escapeHtml(card.name)}</strong>
                  <small>${exhibitCode}</small>
                </div>
              </div>
              ${pointerTagsHtml}
            </div>
            <div class="mt-dossier-text-col">
              <div class="mt-dossier-title-row">
                <h3>${UI.escapeHtml(card.name)}</h3>
                <span class="mt-dossier-kind-stamp is-${type}">${isWeapon ? '凶器档案' : '线索档案'}</span>
              </div>
              <div class="mt-dossier-fields">${fieldsHtml}</div>
            </div>
          </div>
          ${markControlsHtml}
          <div class="mt-dossier-foot">
            ${
              canCoronerPoint
                ? `<button type="button" class="mt-btn mt-btn-crimson" id="mt-dossier-point-btn">${Art.renderUiIcon('pin', 'mt-btn-svg')}<span>将勘验标记指向此${isWeapon ? '凶器' : '线索'}</span></button>`
                : ''
            }
            ${
              canFillAccuse
                ? `<button type="button" class="mt-btn mt-btn-gold" id="mt-dossier-accuse-fill">${Art.renderUiIcon('gavel', 'mt-btn-svg')}<span>填入正式指控</span></button>`
                : ''
            }
            <button type="button" class="mt-btn mt-btn-ghost" data-close-zoom>合上卷宗</button>
          </div>
        </div>
      `;

      this.refs.zoomDialog.querySelectorAll('[data-dossier-mark]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const mk = btn.dataset.dossierMark;
          const nextMark = mk === 'none' || mk === myMark ? null : mk;
          this.submitPrivateMark(mt.turnId, card.id, nextMark);
        });
      });

      this.refs.zoomDialog.querySelector('#mt-dossier-point-btn')?.addEventListener('click', () => {
        this.closeZoomModal();
        this.submitPointCard(mt.turnId, card.id);
      });

      this.refs.zoomDialog.querySelector('#mt-dossier-accuse-fill')?.addEventListener('click', () => {
        if (this.accuseSuspectId !== ownerId) {
          this.accuseSuspectId = ownerId;
          this.accuseWeaponId = null;
          this.accuseClueId = null;
        }
        if (isWeapon) this.accuseWeaponId = card.id;
        else this.accuseClueId = card.id;
        MTA?.playMarkClick?.('suspect');
        this.closeZoomModal();
        this.render(this.host.getState());
      });
    },

    closeZoomModal() {
      this.zoomCard = null;
      this.refs?.zoomModal?.classList.add('hidden');
      if (MTA) MTA.playPaperFlip();
    },

    // ==================== COUNTDOWN SYNC ====================
    stopCountdown() {
      if (this.countdownInterval) {
        clearInterval(this.countdownInterval);
        this.countdownInterval = null;
      }
      this.deadlineAt = null;
      this.lastTickSec = null;
    },

    updateCountdownDisplay() {
      if (!this.visible || !this.deadlineAt || !this.refs?.timerPill || !this.refs?.timerText) return;
      const nowServer = Date.now() + (this.host?.getClockOffset?.() || 0);
      const remSec = Math.max(0, Math.ceil((this.deadlineAt - nowServer) / 1000));
      this.refs.timerPill.classList.remove('hidden');
      this.refs.timerText.textContent = `${remSec}s`;
      const isWitness = this.lastPhase === 'WITNESS';
      const urgent = remSec <= 10 && remSec > 0;
      this.refs.timerPill.classList.toggle('is-urgent', urgent || isWitness);
      if ((urgent || (isWitness && remSec > 0)) && this.lastTickSec !== remSec) {
        this.lastTickSec = remSec;
        if (MTA) MTA.playClockTick(remSec <= 5 || isWitness);
        else SFX.tick(remSec <= 5);
      }
    },

    syncCountdown(deadlineAt) {
      const nextDeadline = typeof deadlineAt === 'number' ? deadlineAt : null;
      if (!nextDeadline) {
        this.stopCountdown();
        this.refs?.timerPill?.classList.add('hidden');
        return;
      }
      if (this.deadlineAt !== nextDeadline) {
        this.deadlineAt = nextDeadline;
        this.lastTickSec = null;
      }
      this.updateCountdownDisplay();
      if (!this.countdownInterval) {
        this.countdownInterval = setInterval(() => this.updateCountdownDisplay(), 200);
      }
    },

    // ==================== DRAMATIC STAGE PERFORMANCES ====================
    // 1. Coroner Pointing Full-Table Darkening + Spotlight + Wax Stamp Slam
    triggerPointSpotlight(pointer, state) {
      if (!this.refs?.spotlightStage || !pointer) return;
      const stage = this.refs.spotlightStage;
      const ownerPlayer = this.findPlayer(state, pointer.ownerId);
      const isWeapon = pointer.cardKind === 'weapon';
      const exhibitCode = `${isWeapon ? 'EX-W' : 'EX-C'}${String(pointer.cardId || '').slice(1).padStart(2, '0')}`;

      if (MTA) MTA.playPointerStamp();
      else SFX.waxSeal();

      // Also spotlight & scroll the physical card on the table
      const cardEl = this.refs.tableGrid?.querySelector(`[data-card-id="${pointer.cardId}"]`);
      if (cardEl) {
        cardEl.classList.add('is-spotlight-target');
        this.fxTimers.after(() => cardEl.classList.remove('is-spotlight-target'), 2800);
      }

      stage.classList.remove('hidden');
      stage.innerHTML = `
        <div class="mt-spotlight-cone" aria-hidden="true"></div>
        <div class="mt-spotlight-dossier is-${pointer.cardKind}">
          <div class="mt-spotlight-kicker">第 ${pointer.round} 轮 · 验尸官勘验指向</div>
          <div class="mt-spotlight-polaroid is-${pointer.cardKind}">
            <div class="mt-spotlight-photo">${Art.renderCardIcon(pointer.cardId, 'mt-spotlight-svg')}</div>
            <div class="mt-spotlight-stamp-seal">${Art.renderPointerTackSvg('mt-spotlight-tack-svg')}<span>指向</span></div>
          </div>
          <div class="mt-spotlight-card-title">【${isWeapon ? '凶器' : '线索'} · ${UI.escapeHtml(pointer.cardName)}】</div>
          <div class="mt-spotlight-sub">${exhibitCode} · 陈列于「${UI.escapeHtml(ownerPlayer?.nickname || '桌面')}」面前 · 已同步记入卷宗汇总表</div>
        </div>
      `;

      this.fxTimers.after(() => {
        if (!this.refs?.spotlightStage) return;
        this.refs.spotlightStage.classList.add('hidden');
        this.refs.spotlightStage.innerHTML = '';
      }, 2600);
    },

    // 2. Formal Accusation Verdict Performance
    triggerAccusationStage(correct) {
      if (!this.refs?.accuseStage) return;
      const stage = this.refs.accuseStage;
      stage.classList.remove('hidden');
      stage.innerHTML = `
        <div class="mt-accuse-dossier is-checking">
          <div class="mt-accuse-kicker">正式指控 · 档案核验</div>
          <div class="mt-accuse-icon">${Art.renderUiIcon('gavel', 'mt-accuse-stage-svg')}</div>
          <div class="mt-accuse-verdict">正在比对凶手、凶器与线索…</div>
          <div class="mt-accuse-note">结果仅公开对错，不披露单项匹配与指控者</div>
        </div>
      `;
      if (MTA) MTA.playAccuseGavel();
      else SFX.auctionGavel();

      this.fxTimers.after(() => {
        if (!this.visible || !this.refs?.accuseStage) return;
        if (correct) MTA?.playTruthRevealStrings?.(true);
        else MTA?.playPointerStamp?.();
        stage.innerHTML = `
          <div class="mt-accuse-dossier ${correct ? 'is-correct' : 'is-wrong'}">
            <div class="mt-accuse-kicker">验尸房核验结论</div>
            <div class="mt-accuse-stamp-badge ${correct ? 'is-correct' : 'is-wrong'}">
              ${Art.renderUiIcon(correct ? 'check' : 'cross', 'mt-verdict-svg')}
              <span>${correct ? '指控成立' : '指控错误'}</span>
            </div>
            <div class="mt-accuse-verdict">${
              correct ? '三要素完全吻合，案情告破！' : '证词存在偏差，该玩家失去指控资格'
            }</div>
            <div class="mt-accuse-note">${
              correct ? '真相已浮出水面' : '不公开具体错误项，请继续推理'
            }</div>
          </div>
        `;
      }, 750);

      this.fxTimers.after(() => {
        if (!this.refs?.accuseStage) return;
        this.refs.accuseStage.classList.add('hidden');
        this.refs.accuseStage.innerHTML = '';
      }, 3200);
    },

    // 3. Truth & Witness Settlement Finale Performance
    triggerTruthRevealStage(state, mt) {
      if (!this.refs?.revealStage || !mt?.reveal) return;
      const reveal = mt.reveal;
      const invWon = state.winnerTeam === 'investigators';
      const killerPlayer = this.findPlayer(state, reveal.killerId);
      const wName = this.findCardName(mt, reveal.truth?.weaponId);
      const cName = this.findCardName(mt, reveal.truth?.clueId);
      const witnessPid = Object.entries(reveal.roles || {}).find(([, r]) => r === 'witness')?.[0];
      const witnessPlayer = witnessPid ? this.findPlayer(state, witnessPid) : null;
      const guessedPlayer = reveal.witnessGuess ? this.findPlayer(state, reveal.witnessGuess) : null;
      const guessedRole = reveal.witnessGuess ? reveal.roles?.[reveal.witnessGuess] : null;

      let witnessLine = '';
      if (reveal.reason === 'witness_found') {
        witnessLine = `凶手精准指认目击者「${guessedPlayer?.nickname || ''}」，暗影翻盘！`;
      } else if (reveal.reason === 'witness_missed') {
        witnessLine = guessedPlayer
          ? `凶手误指「${guessedPlayer.nickname}（${Art.ROLE_META[guessedRole]?.name || ''}）」，真目击者「${witnessPlayer?.nickname || ''}」逃过一劫！`
          : `凶手超时未指认，真目击者「${witnessPlayer?.nickname || ''}」全身而退！`;
      }

      const stage = this.refs.revealStage;
      stage.classList.remove('hidden');
      stage.innerHTML = `
        <div class="mt-reveal-finale-box ${invWon ? 'is-inv-win' : 'is-killer-win'}">
          <div class="mt-reveal-finale-kicker">午夜结案 · 真相揭晓</div>
          <h3 class="mt-reveal-finale-title">${invWon ? '迷雾散尽 · 真相阵营胜' : '雨夜吞声 · 暗影阵营胜'}</h3>
          <div class="mt-reveal-finale-cards">
            <div class="mt-finale-card is-killer">
              <span>真凶</span>
              <div>${Art.renderRoleCrestSvg('killer', 'mt-finale-svg')}</div>
              <strong>${UI.escapeHtml(killerPlayer?.nickname || '未知')}</strong>
            </div>
            <div class="mt-finale-card is-weapon">
              <span>真实凶器</span>
              <div>${Art.renderCardIcon(reveal.truth?.weaponId, 'mt-finale-svg')}</div>
              <strong>${UI.escapeHtml(wName || '—')}</strong>
            </div>
            <div class="mt-finale-card is-clue">
              <span>关键线索</span>
              <div>${Art.renderCardIcon(reveal.truth?.clueId, 'mt-finale-svg')}</div>
              <strong>${UI.escapeHtml(cName || '—')}</strong>
            </div>
          </div>
          ${witnessLine ? `<div class="mt-reveal-finale-witness">${UI.escapeHtml(witnessLine)}</div>` : ''}
        </div>
      `;
      this.fxTimers.after(() => {
        if (!this.refs?.revealStage) return;
        this.refs.revealStage.classList.add('hidden');
        this.refs.revealStage.innerHTML = '';
      }, 3400);
    },

    // ==================== REAL-TIME SOCKET EVENTS ====================
    onSocketEvent(eventName, payload) {
      if (eventName !== 'player_emote' || !payload?.playerId || !payload?.emoji) return false;
      const now = Date.now();
      const nick = payload.nickname || this.findPlayer(this.host?.getState?.(), payload.playerId)?.nickname || '玩家';
      const d = new Date(payload.ts || now);
      const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;

      this.activePhrases.set(payload.playerId, {
        nickname: nick,
        text: payload.emoji,
        expiresAt: now + 4500
      });
      this.recentSpeeches.push({
        id: ++this.speechSeq,
        playerId: payload.playerId,
        nickname: nick,
        text: payload.emoji,
        time: timeStr
      });
      if (this.recentSpeeches.length > 6) {
        this.recentSpeeches.splice(0, this.recentSpeeches.length - 6);
      }

      this.fxTimers.after(() => {
        const cur = this.activePhrases.get(payload.playerId);
        if (cur && cur.expiresAt <= Date.now() + 50) {
          this.activePhrases.delete(payload.playerId);
          const st = this.host?.getState?.();
          if (this.visible && st?.gameType === 'midnight_testimony') {
            this.render(st);
          }
        }
      }, 4600);

      const st = this.host?.getState?.();
      if (this.visible && st?.gameType === 'midnight_testimony') {
        this.render(st);
      }
      return true;
    },

    // ==================== HELPERS ====================
    findPlayer(state, playerId) {
      return (state?.players || []).find((p) => p.id === playerId) || null;
    },

    findCardInfo(mt, cardId) {
      if (!mt || !cardId) return null;
      for (const entry of mt.table || []) {
        const w = (entry.weapons || []).find((x) => x.id === cardId);
        if (w) return { card: w, kind: 'weapon', ownerId: entry.playerId };
        const c = (entry.clues || []).find((x) => x.id === cardId);
        if (c) return { card: c, kind: 'clue', ownerId: entry.playerId };
      }
      return null;
    },

    findCardName(mt, cardId) {
      return this.findCardInfo(mt, cardId)?.card?.name || cardId || '';
    },

    // ==================== MAIN RENDER ====================
    render(state) {
      if (!state || state.gameType !== 'midnight_testimony') return;
      this.ensureShell();
      this.renderGuide();

      const mt = state.midnight;
      if (!mt) return;

      const phase = state.phase;
      const self = mt.self || null;
      const seated = (state.players || []).filter((p) => !p.spectator);

      if (this.gameAliveBadge) {
        this.gameAliveBadge.textContent = `在座 ${seated.length} 人`;
      }

      const nextBoardId = self?.nextBoard?.id || null;
      if (this.lastPhase !== phase) {
        this.reviseOldBoardId = null;
        this.reviseOptionIndex = null;
        this.pendingPointerCardId = null;
        if (phase !== 'DISCUSS' && phase !== 'FINAL_ACCUSE') {
          this.accuseSuspectId = null;
          this.accuseWeaponId = null;
          this.accuseClueId = null;
        }
        this.witnessTargetId = null;
        if (phase === 'TRUTH') {
          this.truthWeaponId = null;
          this.truthClueId = null;
          this.activePhrases.clear();
          this.recentSpeeches = [];
          this.lastPointerSeq = 0;
          this.coverIdentityCard(false);
        }
        if (this.hasSeenState && phase === 'WITNESS') {
          if (MTA) MTA.playDistantThunder();
          else SFX.daggerDrop();
        }
        this.isBusy = false;
      } else if (this.lastTurnId !== mt.turnId) {
        this.isBusy = false;
      }

      if (this.lastNextBoardId !== nextBoardId) {
        this.reviseOldBoardId = null;
        this.reviseOptionIndex = null;
        this.lastNextBoardId = nextBoardId;
      }

      if (
        this.accuseSuspectId &&
        (this.accuseSuspectId === state.me?.id || this.accuseSuspectId === mt.coronerId)
      ) {
        this.accuseSuspectId = null;
        this.accuseWeaponId = null;
        this.accuseClueId = null;
      }

      // Detect newly stamped / swapped scene boards (reconnect-safe)
      const now = Date.now();
      for (const [bId, exp] of this.justStampedBoards.entries()) {
        if (exp <= now) this.justStampedBoards.delete(bId);
      }
      let newlyStamped = false;
      (mt.boards || []).forEach((b) => {
        const prev = this.lastBoardIndices.get(b.id);
        if (this.hasSeenState && b.optionIndex !== null && prev !== b.optionIndex) {
          this.justStampedBoards.set(b.id, now + 900);
          newlyStamped = true;
        }
        this.lastBoardIndices.set(b.id, b.optionIndex);
      });
      if (newlyStamped) {
        this.isBusy = false;
        if (MTA) MTA.playPointerStamp();
        else SFX.waxSeal();
      }

      // Detect newly pointed evidence card (Coroner pointing spotlight!)
      const ptrList = mt.pointers || [];
      const latestPtr = ptrList.length > 0 ? ptrList[ptrList.length - 1] : null;
      let freshPointer = null;
      if (!this.hasSeenState) {
        this.lastPointerSeq = latestPtr ? latestPtr.seq : 0;
      } else if (latestPtr && latestPtr.seq > this.lastPointerSeq) {
        this.lastPointerSeq = latestPtr.seq;
        freshPointer = latestPtr;
        this.justPointedCardId = latestPtr.cardId;
        this.pendingPointerCardId = null;
        this.fxTimers.after(() => {
          if (this.justPointedCardId === latestPtr.cardId) this.justPointedCardId = null;
        }, 2800);
      }

      // Detect new formal accusation (reconnect-safe)
      const accList = mt.accusations || [];
      if (this.hasSeenState && accList.length > this.lastAccusationsLen) {
        const latest = accList[accList.length - 1];
        this.triggerAccusationStage(Boolean(latest?.correct));
      }
      this.lastAccusationsLen = accList.length;

      // Heartbeat visual vignette state
      this.refs?.shell?.classList.toggle('is-heartbeat-fast', phase === 'WITNESS');
      this.refs?.shell?.classList.toggle('is-heartbeat-slow', phase === 'FINAL_ACCUSE');

      // Sync MidnightAudio continuous ambience, low piano, heartbeat & truth reveal strings
      if (MTA) {
        MTA.setActive(this.visible);
        MTA.setPianoMode(phase === 'DISCUSS');
        MTA.setHeartbeatState(phase === 'WITNESS' ? 'fast' : phase === 'FINAL_ACCUSE' ? 'slow' : 'off');
        if (phase === 'GAME_OVER' && this.gameoverSoundRound !== state.roundNumber) {
          this.gameoverSoundRound = state.roundNumber;
          MTA.playTruthRevealStrings(state.winnerTeam === 'investigators');
          if (this.hasSeenState && mt.reveal) {
            this.triggerTruthRevealStage(state, mt);
          }
        }
      }

      this.hasSeenState = true;
      this.lastTurnId = mt.turnId;
      this.lastPhase = phase;
      this.lastRound = mt.round;

      this.syncCountdown(mt.deadlineAt);
      this.renderStageBanner(state, mt, self, phase);
      this.renderAudioMixer();
      this.renderBoards(state, mt, self, phase);
      this.renderRoundSummary(state, mt, self, phase);
      this.renderTable(state, mt, self, phase);
      this.renderIdentityCard(state, mt, self);
      this.renderActionPanel(state, mt, self, phase);

      // Update expanded dossier modal if currently open (e.g., after toggling private mark)
      if (this.zoomCard && !this.refs.zoomModal.classList.contains('hidden')) {
        this.renderZoomDialog(false);
      }

      // Trigger Coroner Pointing Spotlight AFTER table DOM is rendered
      if (freshPointer) {
        this.triggerPointSpotlight(freshPointer, state);
      }
    },

    renderStageBanner(state, mt, self, phase) {
      const role = self?.role || null;
      const submitted = mt.submittedCount || 0;
      const required = mt.requiredCount || 0;
      const roundNum = mt.round || 1;
      const changedLen = (mt.changedBoardIds || []).length;
      const revLimit = mt.revisionLimit || 0;

      const phaseInfo = {
        TRUTH: {
          tag: '秘密定案',
          title: role === 'killer' ? '凶手请秘密选定真相' : '凶手正在暗中选定真相',
          sub:
            role === 'killer'
              ? '从你面前的证物中挑选 1 件凶器与 1 条线索，他人无法看到你的操作'
              : `已提交进度：${submitted} / ${required || 1}（全员座位外观保密）`,
          progress: `已提交 ${submitted}/${required || 1}`
        },
        HINT: {
          tag: '法医布线索',
          title: role === 'coroner' ? '验尸官请按序落印，并可指向证物卡' : '验尸官正在布设 6 块场景板',
          sub:
            role === 'coroner'
              ? `已完成 ${submitted} / ${required || 6} 块场景板；也可直接点选桌上任意凶器或线索卡落章指向`
              : `已完成 ${submitted} / ${required || 6} 块场景板，蜡印与证物指向全桌公开`,
          progress: `已落印 ${submitted}/${required || 6}`
        },
        DISCUSS: {
          tag: `讨论 ${roundNum} / 3`,
          title: `第 ${roundNum} 轮讨论与正式指控`,
          sub:
            role === 'coroner'
              ? '验尸官禁言静默，但可点选桌上凶器或线索卡落章指向（每轮最多 2 枚）'
              : '点击任意证物翻阅档案与打私人标记；对照每轮指向汇总表推理并指控',
          progress: `徽章已用 ${submitted}/${required}`
        },
        REVISE: {
          tag: `轮间换板（将进第 ${roundNum} 轮）`,
          title:
            role === 'coroner'
              ? `验尸官请替换 ${revLimit} 块场景板`
              : `验尸官正在替换场景板（将进入第 ${roundNum} 轮讨论）`,
          sub: `死因板固定不可换；换下的旧板保留在历史区（已完成 ${changedLen} / ${revLimit} 块）`,
          progress: `已换板 ${submitted}/${required}`
        },
        FINAL_ACCUSE: {
          tag: '最终指控',
          title: '最终指控阶段（最后 60 秒）',
          sub:
            role === 'coroner'
              ? '验尸官静默等待全员完成最后指控或放弃'
              : '三轮讨论已结束！尚有指控徽章的玩家可发起正式指控或选择放弃',
          progress: `已完成 ${submitted}/${required}`
        },
        WITNESS: {
          tag: '翻盘指认',
          title:
            role === 'killer'
              ? '案情已破！指认「目击者」即可绝地翻盘'
              : '案情已破！凶手正在最后指认目击者',
          sub:
            role === 'killer'
              ? '30 秒内仅指中「目击者」方可翻盘，猜「第二目击者」或其他人将判负！'
              : '心跳加速！凶手仅指中「目击者」（猜第二目击者判负）才能反败为胜',
          progress: `指认进度 ${submitted}/${required || 1}`
        },
        GAME_OVER: {
          tag: '真相大白',
          title:
            state.winnerTeam === 'investigators'
              ? '真相阵营获胜 · 悬案告破'
              : '暗影阵营获胜 · 凶手脱身',
          sub: '下方桌面与结案卷宗已揭晓全部身份、真实凶器与关键线索',
          progress: '已结案'
        }
      }[phase] || {
        tag: '进行中',
        title: '午夜证词',
        sub: '',
        progress: `进度 ${submitted}/${required}`
      };

      this.refs.phaseTag.textContent = phaseInfo.tag;
      this.refs.phaseTag.className = `mt-phase-tag is-phase-${String(phase || '').toLowerCase()}`;
      this.refs.bannerTitle.textContent = phaseInfo.title;
      this.refs.bannerSub.textContent = phaseInfo.sub;

      this.refs.mutePill.classList.toggle('hidden', !state.settings?.muteMode);
      this.refs.roundPill.textContent = `第 ${roundNum} / 3 轮`;
      this.refs.progressPill.textContent = phaseInfo.progress;
      this.refs.accuseCountPill.textContent = `已指控 ${(mt.accusations || []).length} 次`;
    },

    // ==================== 6 ATMOSPHERIC SCENE BOARDS ====================
    renderBoards(state, mt, self, phase) {
      const boards = mt.boards || [];
      const history = mt.boardHistory || [];
      const isCoroner = self?.role === 'coroner';
      const changedIds = new Set(mt.changedBoardIds || []);
      const revisionLimit = mt.revisionLimit || 0;
      const remainingRevisions = Math.max(0, revisionLimit - changedIds.size);
      const nextHintBoard = phase === 'HINT' ? boards.find((b) => b.optionIndex === null) : null;
      const nextReviseBoard = isCoroner && phase === 'REVISE' ? self?.nextBoard || null : null;

      // Determine which boards belong to the current round's focus highlight
      const roundReplacedIds = new Set(
        history.filter((h) => h.replacedInRound === mt.round).map((h) => h.replacementId)
      );

      if (
        this.reviseOldBoardId &&
        (this.reviseOldBoardId === 'cause' ||
          changedIds.has(this.reviseOldBoardId) ||
          !boards.some((b) => b.id === this.reviseOldBoardId))
      ) {
        this.reviseOldBoardId = null;
      }

      if (isCoroner && phase === 'HINT' && nextHintBoard) {
        this.refs.boardsHint.textContent = `请按顺序为「${nextHintBoard.name}」点选 1 项盖下蜡印`;
        this.refs.coronerBarActions.innerHTML = `<span class="mt-coroner-guide-pill">当前待盖章：${UI.escapeHtml(nextHintBoard.name)}</span>`;
      } else if (isCoroner && phase === 'REVISE' && nextReviseBoard) {
        this.refs.boardsHint.textContent = `请先点选下方一块可替换的旧板，再在新板落印（还需换 ${remainingRevisions} 块）`;
        this.refs.coronerBarActions.innerHTML = `<span class="mt-coroner-guide-pill">本轮待换板：${remainingRevisions} / ${revisionLimit}</span>`;
      } else {
        this.refs.boardsHint.textContent = '六间凶案现场独立配图；当前轮新落印场景高亮标识';
        this.refs.coronerBarActions.innerHTML = '';
      }

      if (nextReviseBoard && remainingRevisions > 0) {
        const pickedOld = boards.find((b) => b.id === this.reviseOldBoardId) || null;
        const canConfirmRevise = Boolean(
          pickedOld && this.reviseOptionIndex !== null && !this.isBusy
        );
        this.refs.reviseNextBox.classList.remove('hidden');
        this.refs.reviseNextBox.innerHTML = `
          <div class="mt-revise-next-head">
            <div class="mt-revise-next-title">
              ${Art.renderUiIcon('swap', 'mt-inline-svg')}
              <strong>待换入的新场景板：</strong>
              <span class="mt-board-emblem">${Art.renderBoardIcon(nextReviseBoard.id)}</span>
              <span class="mt-revise-new-name">${UI.escapeHtml(nextReviseBoard.name)}</span>
            </div>
            <div class="mt-revise-steps-meta">
              <span class="mt-step-chip ${pickedOld ? 'is-done' : 'is-active'}">1. 要换下的旧板：${
                pickedOld ? UI.escapeHtml(pickedOld.name) : '请点击下方一块旧板'
              }</span>
              <span class="mt-step-chip ${this.reviseOptionIndex !== null ? 'is-done' : ''}">2. 新板落印：${
                this.reviseOptionIndex !== null
                  ? UI.escapeHtml(nextReviseBoard.options[this.reviseOptionIndex] || '')
                  : '点选下方新选项'
              }</span>
            </div>
          </div>
          <div class="mt-revise-next-options">
            ${(nextReviseBoard.options || [])
              .map((optText, optIdx) => {
                const isPicked = this.reviseOptionIndex === optIdx;
                return `
                  <button
                    type="button"
                    class="mt-board-opt is-clickable ${isPicked ? 'is-marked' : ''}"
                    data-revise-opt="${optIdx}"
                    ${this.isBusy ? 'disabled' : ''}
                  >
                    <span class="mt-opt-label">${UI.escapeHtml(optText)}</span>
                    ${isPicked ? `<span class="mt-wax-seal">${Art.renderWaxSealSvg()}</span>` : ''}
                  </button>
                `;
              })
              .join('')}
          </div>
          <div class="mt-revise-next-foot">
            <span class="mt-revise-tip">「死因」板固定不可换；确认后旧板将连同原蜡印移入历史区</span>
            <button type="button" class="mt-btn mt-btn-crimson mt-btn-sm" id="mt-btn-confirm-revise" ${
              canConfirmRevise ? '' : 'disabled'
            }>确认替换并落下蜡印</button>
          </div>
        `;

        this.refs.reviseNextBox.querySelectorAll('[data-revise-opt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            this.reviseOptionIndex = Number(btn.dataset.reviseOpt);
            MTA?.playMarkClick?.('pending');
            this.render(this.host.getState());
          });
        });
        this.refs.reviseNextBox
          .querySelector('#mt-btn-confirm-revise')
          ?.addEventListener('click', () => {
            if (!this.reviseOldBoardId || this.reviseOptionIndex === null) return;
            this.submitMarkBoard(
              mt.turnId,
              this.reviseOldBoardId,
              this.reviseOptionIndex,
              nextReviseBoard.id
            );
          });
      } else {
        this.refs.reviseNextBox.classList.add('hidden');
        this.refs.reviseNextBox.innerHTML = '';
      }

      const now = Date.now();
      this.refs.boardsGrid.innerHTML = boards
        .map((board, idx) => {
          const roomMeta = Art.SCENE_ROOMS[idx] || Art.SCENE_ROOMS[0];
          const placed = board.optionIndex !== null && board.optionIndex !== undefined;
          const isNextHint = Boolean(isCoroner && phase === 'HINT' && nextHintBoard?.id === board.id);
          const isCauseLocked = board.id === 'cause';
          const wasChanged = changedIds.has(board.id);
          const isCurrentRoundFocus =
            isNextHint ||
            wasChanged ||
            (mt.round > 1 && roundReplacedIds.has(board.id)) ||
            (mt.round === 1 && placed && phase === 'DISCUSS' && idx === 0);
          const isReplaceable = Boolean(
            nextReviseBoard && remainingRevisions > 0 && !isCauseLocked && !wasChanged
          );
          const isPickedForReplace = isReplaceable && this.reviseOldBoardId === board.id;
          const isSlamming = (this.justStampedBoards.get(board.id) || 0) > now;

          let headerBadge = '';
          if (isNextHint) headerBadge = '<span class="mt-board-badge is-next">请落印</span>';
          else if (wasChanged || (mt.round > 1 && roundReplacedIds.has(board.id))) {
            headerBadge = `<span class="mt-board-badge is-changed">第${mt.round}轮焦点</span>`;
          } else if (isPickedForReplace) {
            headerBadge = '<span class="mt-board-badge is-replace-picked">待换下</span>';
          } else if (isCoroner && phase === 'REVISE' && isCauseLocked) {
            headerBadge = `<span class="mt-board-badge is-locked">${Art.renderUiIcon('lock', 'mt-xs-svg')} 固定</span>`;
          } else if (isReplaceable) {
            headerBadge = '<span class="mt-board-badge is-replaceable">点选换下</span>';
          } else if (isCurrentRoundFocus) {
            headerBadge = '<span class="mt-board-badge is-round-focus">本轮焦点</span>';
          }

          return `
            <article class="mt-board-card is-room-${roomMeta.id} ${placed ? 'is-placed' : 'is-unplaced'} ${
              isNextHint ? 'is-coroner-active' : ''
            } ${isCurrentRoundFocus ? 'is-current-round' : ''} ${
              isReplaceable ? 'is-coroner-revisable' : ''
            } ${isPickedForReplace ? 'is-replace-selected' : ''} ${wasChanged ? 'is-revised' : ''}" data-board-id="${board.id}" ${
              isReplaceable ? 'role="button" tabindex="0"' : ''
            }>
              <div class="mt-board-scene-bg" aria-hidden="true">
                ${Art.renderSceneBackdrop(idx, 'mt-scene-bg-svg')}
                <div class="mt-board-scene-scrim"></div>
              </div>
              <div class="mt-board-tack left" aria-hidden="true"></div>
              <div class="mt-board-tack right" aria-hidden="true"></div>
              <header class="mt-board-header">
                <span class="mt-board-room-tag">${roomMeta.name}</span>
                <span class="mt-board-emblem">${Art.renderBoardIcon(board.id)}</span>
                <h3 class="mt-board-title">${UI.escapeHtml(board.name)}</h3>
                ${headerBadge}
              </header>
              <div class="mt-board-options">
                ${(board.options || [])
                  .map((optText, optIdx) => {
                    const isMarked = board.optionIndex === optIdx;
                    const clickable = isNextHint && !placed;
                    return `
                      <button
                        type="button"
                        class="mt-board-opt ${isMarked ? 'is-marked' : ''} ${
                          clickable ? 'is-clickable' : ''
                        }"
                        data-board-id="${board.id}"
                        data-opt-index="${optIdx}"
                        ${clickable && !this.isBusy ? '' : 'disabled'}
                      >
                        <span class="mt-opt-label">${UI.escapeHtml(optText)}</span>
                        ${
                          isMarked
                            ? `<span class="mt-wax-seal ${isSlamming ? 'is-slam' : ''}" aria-label="已盖蜡印">${Art.renderWaxSealSvg()}</span>`
                            : ''
                        }
                      </button>
                    `;
                  })
                  .join('')}
              </div>
              ${
                !placed && !isNextHint
                  ? '<div class="mt-board-wait-overlay"><span>等待验尸官</span></div>'
                  : ''
              }
            </article>
          `;
        })
        .join('');

      this.refs.boardsGrid.querySelectorAll('.mt-board-opt.is-clickable').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.submitMarkBoard(mt.turnId, btn.dataset.boardId, Number(btn.dataset.optIndex));
        });
      });

      this.refs.boardsGrid.querySelectorAll('.mt-board-card.is-coroner-revisable').forEach((cardEl) => {
        const pick = () => {
          this.reviseOldBoardId = cardEl.dataset.boardId;
          MTA?.playMarkClick?.('pending');
          this.render(this.host.getState());
        };
        cardEl.addEventListener('click', pick);
        cardEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            pick();
          }
        });
      });

      if (history.length > 0) {
        this.refs.historySection.classList.remove('hidden');
        this.refs.historyCount.textContent = `共 ${history.length} 块旧板`;
        this.refs.historyGrid.innerHTML = history
          .map((oldBoard, hIdx) => {
            const roundTag = oldBoard.replacedInRound
              ? `第 ${oldBoard.replacedInRound} 轮前换下`
              : `旧板 #${hIdx + 1}`;
            return `
              <article class="mt-board-card mt-history-card" data-history-board-id="${oldBoard.id}">
                <header class="mt-board-header">
                  <span class="mt-board-emblem">${Art.renderBoardIcon(oldBoard.id)}</span>
                  <h4 class="mt-board-title">${UI.escapeHtml(oldBoard.name)}</h4>
                  <span class="mt-board-badge is-history">${roundTag}</span>
                </header>
                <div class="mt-board-options">
                  ${(oldBoard.options || [])
                    .map((optText, optIdx) => {
                      const isMarked = oldBoard.optionIndex === optIdx;
                      return `
                        <div class="mt-board-opt ${isMarked ? 'is-marked' : ''}">
                          <span class="mt-opt-label">${UI.escapeHtml(optText)}</span>
                          ${
                            isMarked
                              ? `<span class="mt-wax-seal" aria-label="原蜡印位置">${Art.renderWaxSealSvg()}</span>`
                              : ''
                          }
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </article>
            `;
          })
          .join('');
      } else {
        this.refs.historySection.classList.add('hidden');
        this.refs.historyGrid.innerHTML = '';
      }
    },

    // ==================== PER-ROUND POINTING & CLUE SUMMARY LEDGER ====================
    renderRoundSummary(state, mt, self, phase) {
      const box = this.refs?.summarySection;
      if (!box) return;
      const show = ['DISCUSS', 'REVISE', 'FINAL_ACCUSE', 'WITNESS', 'GAME_OVER'].includes(phase);
      if (!show) {
        box.classList.add('hidden');
        box.innerHTML = '';
        return;
      }

      const pointers = mt.pointers || [];
      const history = mt.boardHistory || [];
      const activeBoards = mt.boards || [];
      const maxRound = Math.max(mt.round || 1, ...pointers.map((p) => p.round || 1));

      // Personal private mark tally (strictly from own self.privateMarks)
      const myMarks = self?.privateMarks || {};
      const markCounts = { suspect: 0, clear: 0, pending: 0 };
      Object.values(myMarks).forEach((m) => {
        if (markCounts[m] !== undefined) markCounts[m]++;
      });

      const roundsRows = [];
      for (let r = 1; r <= maxRound; r++) {
        const rPtrs = pointers.filter((p) => p.round === r);
        const rSwaps = history.filter((h) => h.replacedInRound === r);
        const rAddedIds = new Set(rSwaps.map((h) => h.replacementId));
        const rClues =
          r === 1
            ? activeBoards
                .filter((b) => b.optionIndex !== null && !history.some((h) => h.replacementId === b.id))
                .concat(history.filter((h) => h.replacedInRound === 2))
                .slice(0, 6)
            : activeBoards
                .filter((b) => rAddedIds.has(b.id))
                .concat(history.filter((h) => rAddedIds.has(h.id)));

        const ptrChips =
          rPtrs.length > 0
            ? rPtrs
                .map((p) => {
                  const owner = this.findPlayer(state, p.ownerId);
                  return `
                    <button type="button" class="mt-summary-ptr-chip is-${p.cardKind}" data-summary-card="${p.cardId}">
                      ${Art.renderUiIcon('pin', 'mt-xs-svg')}
                      <span>${p.cardKind === 'weapon' ? '凶器' : '线索'}·${UI.escapeHtml(p.cardName)}</span>
                      <em>(${UI.escapeHtml(owner?.nickname || '')})</em>
                    </button>
                  `;
                })
                .join('')
            : '<span class="mt-summary-empty">本轮尚无证物指向标记</span>';

        const boardSummaryText =
          rClues.length > 0
            ? rClues
                .filter((b) => b.optionIndex !== null && b.optionIndex !== undefined)
                .map((b) => `${b.name}:${b.options?.[b.optionIndex] || ''}`)
                .join(' · ')
            : '待验尸官补充';

        roundsRows.push(`
          <div class="mt-summary-row ${r === mt.round ? 'is-current' : ''}">
            <div class="mt-summary-round-col">第 ${r} 轮</div>
            <div class="mt-summary-ptrs-col">${ptrChips}</div>
            <div class="mt-summary-boards-col" title="${UI.escapeHtml(boardSummaryText)}">${UI.escapeHtml(boardSummaryText)}</div>
          </div>
        `);
      }

      box.classList.remove('hidden');
      box.innerHTML = `
        <div class="mt-summary-card">
          <div class="mt-summary-head">
            <div class="mt-section-heading">
              ${Art.renderUiIcon('ledger', 'mt-inline-svg')}
              <span>每轮勘验指向汇总表</span>
              <span class="mt-section-hint">点击指向词条可直接翻阅证物档案</span>
            </div>
            <div class="mt-summary-head-right">
              ${
                self && self.role !== 'coroner'
                  ? `<span class="mt-my-notes-tally">私人笔记：<b>疑 ${markCounts.suspect}</b> · <b>排 ${markCounts.clear}</b> · <b>待 ${markCounts.pending}</b></span>`
                  : ''
              }
              <button type="button" class="mt-summary-toggle-btn" id="mt-btn-toggle-summary">${
                this.summaryCollapsed ? '展开汇总 ▾' : '收起 ▴'
              }</button>
            </div>
          </div>
          ${
            this.summaryCollapsed
              ? ''
              : `
                <div class="mt-summary-table">
                  <div class="mt-summary-row is-head">
                    <div class="mt-summary-round-col">轮次</div>
                    <div class="mt-summary-ptrs-col">验尸官指向证物（凶器 / 线索）</div>
                    <div class="mt-summary-boards-col">当轮场景板提示</div>
                  </div>
                  ${roundsRows.join('')}
                </div>
              `
          }
        </div>
      `;

      box.querySelector('#mt-btn-toggle-summary')?.addEventListener('click', () => {
        this.summaryCollapsed = !this.summaryCollapsed;
        MTA?.playPaperFlip?.();
        this.render(this.host.getState());
      });

      box.querySelectorAll('[data-summary-card]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const info = this.findCardInfo(mt, btn.dataset.summaryCard);
          if (!info) return;
          const owner = this.findPlayer(state, info.ownerId);
          this.openZoomModal(info.card, info.kind, info.ownerId, owner?.nickname || '');
        });
      });
    },

    // ==================== OAK EVIDENCE TABLE (PHOTOS, POINTERS & PRIVATE MARKS) ====================
    renderTable(state, mt, self, phase) {
      const coroner = this.findPlayer(state, mt.coronerId);
      const isMeCoroner = state.me?.id === mt.coronerId;
      const isHost = Boolean(state.me?.isHost);
      const isPlaying = state.status === 'playing';
      const isAccusePhase = phase === 'DISCUSS' || phase === 'FINAL_ACCUSE';
      const isKillerTruthPick = phase === 'TRUTH' && self?.role === 'killer';
      const isAccusePick = isAccusePhase && Boolean(self?.canAccuse);
      const isCoronerPointPhase = isMeCoroner && ['HINT', 'REVISE', 'DISCUSS'].includes(phase);
      const isReveal = phase === 'GAME_OVER' && mt.reveal;
      const privateTruth = self?.truth || null;
      const privateKillerId = self?.killerId || null;
      const privateAccompliceId = self?.accompliceId || null;
      const myPrivateMarks = self?.privateMarks || {};

      const allPointers = mt.pointers || [];
      const roundPointers = allPointers.filter((p) => p.round === mt.round);
      const maxPtrs = mt.maxPointersPerRound || 2;
      const remPointers = Math.max(0, maxPtrs - roundPointers.length);

      const pointersByCard = new Map();
      allPointers.forEach((p) => {
        if (!pointersByCard.has(p.cardId)) pointersByCard.set(p.cardId, []);
        pointersByCard.get(p.cardId).push(p);
      });

      // Clear stale pending pointer if already pointed or out of budget
      if (
        this.pendingPointerCardId &&
        (!isCoronerPointPhase ||
          remPointers <= 0 ||
          roundPointers.some((p) => p.cardId === this.pendingPointerCardId))
      ) {
        this.pendingPointerCardId = null;
      }

      // Quick private-mark mode switch for non-coroner seated players
      if (self && !isMeCoroner && isPlaying && !isKillerTruthPick) {
        this.refs.quickMarkBar.classList.remove('hidden');
        this.refs.quickMarkBar.innerHTML = `
          <button type="button" class="mt-mode-pill ${this.quickMarkMode ? 'is-on' : ''}" id="mt-btn-quick-mark" title="开启后点击证物卡可快速循环切换：怀疑 → 排除 → 待定 → 清除（仅自己可见）">
            ${Art.renderUiIcon('tag', 'mt-xs-svg')}
            <span>${this.quickMarkMode ? '快捷私人标记：开（点击切换）' : '快捷私人标记：关（点卡看档案）'}</span>
          </button>
        `;
        this.refs.quickMarkBar.querySelector('#mt-btn-quick-mark')?.addEventListener('click', () => {
          this.quickMarkMode = !this.quickMarkMode;
          MTA?.playMarkClick?.('pending');
          this.render(this.host.getState());
        });
      } else {
        this.refs.quickMarkBar.classList.add('hidden');
        this.refs.quickMarkBar.innerHTML = '';
      }

      // Coroner unified weapon/clue card pointing confirm bar
      if (isCoronerPointPhase) {
        const pendingInfo = this.pendingPointerCardId ? this.findCardInfo(mt, this.pendingPointerCardId) : null;
        const pendingOwner = pendingInfo ? this.findPlayer(state, pendingInfo.ownerId) : null;
        this.refs.pointerConfirmBar.classList.remove('hidden');
        this.refs.pointerConfirmBar.innerHTML = pendingInfo
          ? `
            <div class="mt-ptr-bar-inner is-ready">
              <div class="mt-ptr-bar-copy">
                ${Art.renderPointerTackSvg('mt-ptr-mini-tack')}
                <span>已高亮选中【<strong>${pendingInfo.kind === 'weapon' ? '凶器' : '线索'} · ${UI.escapeHtml(pendingInfo.card.name)}</strong>】（${UI.escapeHtml(pendingOwner?.nickname || '')} 面前）</span>
              </div>
              <div class="mt-ptr-bar-btns">
                <button type="button" class="mt-btn mt-btn-ghost mt-btn-sm" id="mt-btn-cancel-point">取消</button>
                <button type="button" class="mt-btn mt-btn-crimson mt-btn-sm" id="mt-btn-confirm-point" ${this.isBusy ? 'disabled' : ''}>
                  ${Art.renderUiIcon('pin', 'mt-btn-svg')}
                  <span>确认落章指向（本轮剩 ${remPointers} 次）</span>
                </button>
              </div>
            </div>
          `
          : `
            <div class="mt-ptr-bar-inner">
              <div class="mt-ptr-bar-copy">
                ${Art.renderUiIcon('pin', 'mt-inline-svg')}
                <span><strong>验尸官证物指向（凶器与线索同等适用）</strong>：${
                  remPointers > 0
                    ? `点选下方任意一张凶器卡或线索卡高亮并确认，聚光灯与印章将全桌同步演出（第 ${mt.round} 轮剩余 ${remPointers}/${maxPtrs} 次）`
                    : `第 ${mt.round} 轮 2 次证物指向已用完，下轮将刷新`
                }</span>
              </div>
            </div>
          `;
        this.refs.pointerConfirmBar.querySelector('#mt-btn-cancel-point')?.addEventListener('click', () => {
          this.pendingPointerCardId = null;
          this.render(this.host.getState());
        });
        this.refs.pointerConfirmBar.querySelector('#mt-btn-confirm-point')?.addEventListener('click', () => {
          if (this.pendingPointerCardId) this.submitPointCard(mt.turnId, this.pendingPointerCardId);
        });
      } else {
        this.refs.pointerConfirmBar.classList.add('hidden');
        this.refs.pointerConfirmBar.innerHTML = '';
      }

      // Coroner plaque
      if (coroner) {
        const coronerTakeover = UI.isBotTakeover(coroner);
        const canKickCoroner = isHost && isPlaying && !coroner.isBot && !isMeCoroner;
        this.refs.coronerPlaque.innerHTML = `
          <div class="mt-coroner-seat ${isAccusePick ? 'is-ineligible-coroner' : ''}" data-player-id="${coroner.id}">
            <span class="mt-coroner-crest">${Art.renderRoleCrestSvg('coroner', 'mt-mini-crest')}</span>
            <span class="mt-coroner-label">本局验尸官</span>
            <strong class="mt-coroner-name">${UI.escapeHtml(coroner.nickname)}${isMeCoroner ? '（你）' : ''}</strong>
            ${coronerTakeover ? '<span class="mt-takeover-chip">电脑接管</span>' : coroner.isBot ? '<span class="mt-seat-chip">电脑</span>' : ''}
            ${!coroner.connected && !coroner.isBot ? '<span class="mt-offline-tag">离线</span>' : ''}
            ${isAccusePhase ? '<span class="mt-ineligible-tag">不可指控</span>' : ''}
            ${
              canKickCoroner
                ? `<button type="button" class="mt-kick-btn" data-kick-player="${coroner.id}" title="移出该玩家">移出</button>`
                : ''
            }
          </div>
        `;
        this.refs.coronerPlaque.querySelector('[data-kick-player]')?.addEventListener('click', (e) => {
          e.stopPropagation();
          this.host.requestKickPlayer(coroner.id);
        });
      } else {
        this.refs.coronerPlaque.innerHTML = '';
      }

      if (isKillerTruthPick) {
        this.refs.tableHint.textContent = '仅你可见：点选自己面前的 1 件凶器 + 1 条线索锁定真相';
      } else if (isCoronerPointPhase && remPointers > 0) {
        this.refs.tableHint.textContent = '验尸官可直接点选任意凶器或线索卡高亮并确认指向；点放大镜查阅详情';
      } else if (this.quickMarkMode) {
        this.refs.tableHint.textContent = '快捷私人标记模式：点任意证物循环标记「怀疑 → 排除 → 待定 → 清除」（仅自己可见）';
      } else {
        this.refs.tableHint.textContent = '点击任意证物翻开详尽档案并打私人标记；全员座位外观保密一致';
      }

      const nowMs = Date.now();
      for (const [pid, info] of this.activePhrases.entries()) {
        if (info.expiresAt <= nowMs) this.activePhrases.delete(pid);
      }

      const tableEntries = mt.table || [];
      this.refs.tableGrid.innerHTML = tableEntries
        .map((entry, idx) => {
          const player = this.findPlayer(state, entry.playerId);
          const pName = player?.nickname || `玩家 ${idx + 1}`;
          const isMe = state.me?.id === entry.playerId;
          const activeSpeech = this.activePhrases.get(entry.playerId);
          const isTakeover = UI.isBotTakeover(player);
          const canKick = isHost && isPlaying && player && !player.isBot && !isMe;
          const isMyTruthZone = isKillerTruthPick && isMe;
          const isAccuseSuspect = isAccusePick && !isMe && this.accuseSuspectId === entry.playerId;
          const isSelfIneligibleAccuse = isAccusePick && isMe;
          const revealedRole = isReveal ? mt.reveal.roles?.[entry.playerId] : null;
          const isRevealedKiller = isReveal && mt.reveal.killerId === entry.playerId;
          const isPrivateKiller = !isReveal && privateKillerId === entry.playerId;
          const isPrivateAccomplice = !isReveal && privateAccompliceId === entry.playerId;

          const renderCardTile = (card, kind) => {
            const isWeapon = kind === 'weapon';
            const exhibitCode = `${isWeapon ? 'W' : 'C'}${String(card.id || '').slice(1).padStart(2, '0')}`;
            const pickedForTruth =
              isMyTruthZone && (isWeapon ? this.truthWeaponId === card.id : this.truthClueId === card.id);
            const pickedForAccuse =
              isAccuseSuspect && (isWeapon ? this.accuseWeaponId === card.id : this.accuseClueId === card.id);
            const isPendingPointer = isCoronerPointPhase && this.pendingPointerCardId === card.id;
            const ptrHits = pointersByCard.get(card.id) || [];
            const isPointed = ptrHits.length > 0;
            const latestCardPtr = isPointed ? ptrHits[ptrHits.length - 1] : null;
            const myMarkKey = myPrivateMarks[card.id] || null;
            const myMarkMeta = myMarkKey ? MARK_META[myMarkKey] : null;
            const isKnownTruth =
              (!isReveal &&
                privateKillerId === entry.playerId &&
                privateTruth &&
                (isWeapon ? privateTruth.weaponId === card.id : privateTruth.clueId === card.id)) ||
              (isRevealedKiller &&
                mt.reveal.truth &&
                (isWeapon ? mt.reveal.truth.weaponId === card.id : mt.reveal.truth.clueId === card.id));

            const pickable =
              isMyTruthZone ||
              (isCoronerPointPhase && remPointers > 0 && !roundPointers.some((p) => p.cardId === card.id)) ||
              this.quickMarkMode;

            return `
              <div
                class="mt-evidence-card is-${kind} ${pickable ? 'is-pickable' : ''} ${
                  pickedForTruth ? 'is-truth-selected' : ''
                } ${pickedForAccuse ? 'is-accuse-selected' : ''} ${
                  isPendingPointer ? 'is-pointer-pending' : ''
                } ${isPointed ? 'is-coroner-pointed' : ''} ${
                  this.justPointedCardId === card.id ? 'is-spotlight-target' : ''
                } ${myMarkMeta ? myMarkMeta.cls : ''} ${isKnownTruth ? 'is-known-truth' : ''}"
                data-player-id="${entry.playerId}"
                data-card-id="${card.id}"
                data-card-kind="${kind}"
                data-card-name="${UI.escapeHtml(card.name)}"
                data-owner-name="${UI.escapeHtml(pName)}"
                role="button"
                tabindex="0"
              >
                <span class="mt-photo-tag-code">${exhibitCode}</span>
                <div class="mt-card-art-box">${Art.renderCardIcon(card.id)}</div>
                <div class="mt-card-title">${UI.escapeHtml(card.name)}</div>
                ${
                  isPointed
                    ? `<span class="mt-pointed-pin" title="验尸官第 ${latestCardPtr.round} 轮勘验指向">${Art.renderPointerTackSvg('mt-pin-xs')}<span>R${latestCardPtr.round}指向</span></span>`
                    : ''
                }
                ${
                  myMarkMeta
                    ? `<span class="mt-private-mark-tag ${myMarkMeta.cls}" title="私人标记（仅你可见）：${myMarkMeta.label}">${myMarkMeta.label}</span>`
                    : ''
                }
                ${isKnownTruth ? '<span class="mt-truth-pin">真相</span>' : ''}
                ${pickedForTruth ? '<span class="mt-pick-pin">已选</span>' : ''}
                ${pickedForAccuse ? '<span class="mt-accuse-pin">指控</span>' : ''}
                ${isPendingPointer ? '<span class="mt-pending-ptr-pin">待指向</span>' : ''}
                <button
                  type="button"
                  class="mt-card-zoom-btn"
                  data-zoom-card="${card.id}"
                  title="翻开证物详尽档案"
                  aria-label="翻开 ${UI.escapeHtml(card.name)} 详细档案"
                >${Art.renderUiIcon('zoom', 'mt-zoom-mini-svg')}</button>
              </div>
            `;
          };

          const uniformBadge = isPlaying
            ? `<span class="mt-uniform-badge" title="全员统一的指控徽章标识（不透露剩余与否）">${Art.renderUiIcon('badge', 'mt-xs-svg')}<span>徽章</span></span>`
            : '';

          let roleOrIntelTag = '';
          if (isReveal && revealedRole) {
            roleOrIntelTag = `<span class="mt-reveal-role-pill is-${Art.ROLE_META[revealedRole]?.team || 'investigators'}">${
              Art.ROLE_META[revealedRole]?.name || revealedRole
            }</span>`;
          } else if (isPrivateKiller) {
            roleOrIntelTag = '<span class="mt-private-intel-pill">你的视野：凶手</span>';
          } else if (isPrivateAccomplice) {
            roleOrIntelTag = '<span class="mt-private-intel-pill is-accomplice">你的视野：共犯</span>';
          }

          return `
            <article
              class="mt-seat-panel ${isMyTruthZone ? 'is-killer-truth-zone' : ''} ${
                isAccuseSuspect ? 'is-accuse-suspect' : ''
              } ${isSelfIneligibleAccuse ? 'is-self-no-accuse' : ''} ${
                isRevealedKiller ? 'is-revealed-killer' : ''
              }"
              data-player-id="${entry.playerId}"
            >
              ${
                activeSpeech
                  ? `<div class="mt-speech-bubble" role="status">${Art.renderUiIcon('speech', 'mt-xs-svg')}<span>${UI.escapeHtml(activeSpeech.text)}</span></div>`
                  : ''
              }
              <header class="mt-seat-head">
                <div class="mt-seat-identity">
                  <span class="mt-seat-monogram">${UI.escapeHtml((pName || '?').slice(0, 1))}</span>
                  <strong class="mt-seat-name">${UI.escapeHtml(pName)}${isMe ? '（你）' : ''}</strong>
                  ${isTakeover ? '<span class="mt-takeover-chip">电脑接管</span>' : player?.isBot ? '<span class="mt-seat-chip">电脑</span>' : ''}
                  ${player && !player.connected && !player.isBot ? '<span class="mt-offline-tag">离线</span>' : ''}
                </div>
                <div class="mt-seat-tags">
                  ${uniformBadge}
                  ${isSelfIneligibleAccuse ? '<span class="mt-ineligible-tag">不可指控自己</span>' : ''}
                  ${roleOrIntelTag}
                  ${
                    canKick
                      ? `<button type="button" class="mt-kick-btn" data-kick-player="${entry.playerId}" title="移出该玩家">移出</button>`
                      : ''
                  }
                </div>
              </header>

              <div class="mt-cards-lane">
                <div class="mt-lane-label is-weapon">
                  ${Art.renderUiIcon('weapon', 'mt-lane-svg')}
                  <span>凶器</span>
                </div>
                <div class="mt-cards-row">
                  ${(entry.weapons || []).map((w) => renderCardTile(w, 'weapon')).join('')}
                </div>
              </div>

              <div class="mt-cards-lane">
                <div class="mt-lane-label is-clue">
                  ${Art.renderUiIcon('clue', 'mt-lane-svg')}
                  <span>线索</span>
                </div>
                <div class="mt-cards-row">
                  ${(entry.clues || []).map((c) => renderCardTile(c, 'clue')).join('')}
                </div>
              </div>
            </article>
          `;
        })
        .join('');

      this.refs.tableGrid.querySelectorAll('[data-kick-player]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.host.requestKickPlayer(btn.dataset.kickPlayer);
        });
      });

      this.refs.tableGrid.querySelectorAll('.mt-evidence-card').forEach((cardEl) => {
        const activate = (e) => {
          const cardObj = { id: cardEl.dataset.cardId, name: cardEl.dataset.cardName };
          const kind = cardEl.dataset.cardKind;
          const ownerId = cardEl.dataset.playerId;
          const ownerName = cardEl.dataset.ownerName;

          if (e.target?.closest?.('.mt-card-zoom-btn')) {
            e.stopPropagation();
            this.openZoomModal(cardObj, kind, ownerId, ownerName);
            return;
          }

          // Killer truth selection (only own cards during TRUTH)
          if (isKillerTruthPick && ownerId === state.me?.id) {
            if (kind === 'weapon') this.truthWeaponId = cardObj.id;
            else this.truthClueId = cardObj.id;
            MTA?.playMarkClick?.('suspect');
            this.render(this.host.getState());
            return;
          }

          // Coroner unified pointing selection (BOTH weapons & clues!)
          if (isCoronerPointPhase && remPointers > 0 && !roundPointers.some((p) => p.cardId === cardObj.id)) {
            this.pendingPointerCardId = this.pendingPointerCardId === cardObj.id ? null : cardObj.id;
            MTA?.playMarkClick?.('pending');
            this.render(this.host.getState());
            return;
          }

          // Quick private mark cycling mode for non-coroner seated players
          if (this.quickMarkMode && self && !isMeCoroner && isPlaying) {
            const cur = myPrivateMarks[cardObj.id] || null;
            const nextIdx = (MARK_CYCLE.indexOf(cur) + 1) % MARK_CYCLE.length;
            this.submitPrivateMark(mt.turnId, cardObj.id, MARK_CYCLE[nextIdx]);
            return;
          }

          // Default: flip open the full forensic dossier modal (which also offers Private Marks & Fill Accusation!)
          this.openZoomModal(cardObj, kind, ownerId, ownerName);
        };

        cardEl.addEventListener('click', activate);
        cardEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            activate(e);
          }
        });
      });
    },

    renderIdentityCard(state, mt, self) {
      if (!self) {
        this.refs.idCardBtn.disabled = true;
        this.refs.idFront.innerHTML = `<div class="mt-id-spectator">观战席位 · 仅可浏览公开桌面</div>`;
        return;
      }

      this.refs.idCardBtn.disabled = false;
      const meta = Art.ROLE_META[self.role] || Art.ROLE_META.investigator;
      const killerPlayer = self.killerId ? this.findPlayer(state, self.killerId) : null;
      const accomplicePlayer = self.accompliceId ? this.findPlayer(state, self.accompliceId) : null;
      const weaponName = self.truth?.weaponId ? this.findCardName(mt, self.truth.weaponId) : '';
      const clueName = self.truth?.clueId ? this.findCardName(mt, self.truth.clueId) : '';

      const ruleText = self.roleText || meta.summary;

      let intelHtml = '';
      if (self.killerId && killerPlayer) {
        intelHtml += `<div class="mt-id-intel-line"><strong>凶手：</strong>${UI.escapeHtml(killerPlayer.nickname)}</div>`;
      }
      if (self.accompliceId && accomplicePlayer) {
        intelHtml += `<div class="mt-id-intel-line"><strong>共犯：</strong>${UI.escapeHtml(accomplicePlayer.nickname)}</div>`;
      }
      if (self.clueCategory) {
        intelHtml += `<div class="mt-id-intel-line"><strong>真实线索类别：</strong>${UI.escapeHtml(self.clueCategory)}</div>`;
      }
      if (weaponName && clueName) {
        intelHtml += `<div class="mt-id-intel-line"><strong>真相：</strong>${UI.escapeHtml(weaponName)} ＋ ${UI.escapeHtml(clueName)}</div>`;
      } else if (self.role === 'witness') {
        intelHtml += `<div class="mt-id-intel-line">你知道凶手是谁，但不知道凶器与线索</div>`;
      } else if (self.role === 'second_witness' && !self.clueCategory && !self.accompliceId) {
        intelHtml += `<div class="mt-id-intel-line">等待凶手选定真相后显示线索类别</div>`;
      } else if (self.role === 'coroner' && !self.truth) {
        intelHtml += `<div class="mt-id-intel-line">等待凶手选定真相后显示</div>`;
      }

      const remSec = this.idRevealed
        ? Math.max(1, Math.ceil((this.idCoverDeadline - Date.now()) / 1000))
        : 10;

      this.refs.idFront.className = `mt-id-face mt-id-front is-${meta.team}`;
      this.refs.idFront.innerHTML = `
        <div class="mt-id-front-top">
          <div class="mt-id-crest-wrap">${Art.renderRoleCrestSvg(self.role, 'mt-id-crest-svg')}</div>
          <div class="mt-id-headings">
            <span class="mt-id-team">${meta.teamLabel}</span>
            <strong class="mt-id-role-name">${meta.name}</strong>
          </div>
        </div>
        <p class="mt-id-rule">${UI.escapeHtml(ruleText)}</p>
        ${intelHtml ? `<div class="mt-id-intel-box">${intelHtml}</div>` : ''}
        <div class="mt-id-front-foot">
          <span class="mt-id-autocover-sec">${remSec}s 后自动盖住</span>
          <span>点击盖住</span>
        </div>
      `;
      this.syncIdentityFlipClasses();
    },

    renderActionPanel(state, mt, self, phase) {
      const panel = this.refs.actionPanel;
      if (!self) {
        panel.innerHTML = `
          <div class="mt-panel-notice">
            ${Art.renderUiIcon('eye', 'mt-panel-svg')}
            <div>
              <strong>你正在观战本局《午夜证词》</strong>
              <p>下局开始时将自动入座参与推理。</p>
            </div>
          </div>
        `;
        return;
      }

      if (phase === 'TRUTH') {
        if (self.role === 'killer') {
          const wName = this.truthWeaponId ? this.findCardName(mt, this.truthWeaponId) : '未选择';
          const cName = this.truthClueId ? this.findCardName(mt, this.truthClueId) : '未选择';
          const ready = Boolean(this.truthWeaponId && this.truthClueId && !this.isBusy);
          panel.innerHTML = `
            <div class="mt-killer-truth-bar">
              <div class="mt-truth-status">
                <strong>凶手秘密选定真相（仅你可见）</strong>
                <div class="mt-truth-picks">
                  <span class="mt-pick-chip ${this.truthWeaponId ? 'is-set' : ''}">凶器：${UI.escapeHtml(wName)}</span>
                  <span class="mt-pick-chip ${this.truthClueId ? 'is-set' : ''}">线索：${UI.escapeHtml(cName)}</span>
                </div>
              </div>
              <button type="button" class="mt-btn mt-btn-crimson" id="mt-btn-confirm-truth" ${ready ? '' : 'disabled'}>
                锁定真相并交给验尸官
              </button>
            </div>
          `;
          panel.querySelector('#mt-btn-confirm-truth')?.addEventListener('click', () => {
            this.submitChooseTruth(mt.turnId);
          });
        } else {
          panel.innerHTML = `
            <div class="mt-panel-notice">
              ${Art.renderUiIcon('lantern', 'mt-panel-svg')}
              <div>
                <strong>凶手正在暗中选定凶器与线索</strong>
                <p>已提交进度：${mt.submittedCount || 0} / ${mt.requiredCount || 1}。你可以先翻开左下角卷宗查看身份，或点击桌上证物预先浏览档案。</p>
              </div>
            </div>
          `;
        }
        return;
      }

      if (phase === 'HINT' || phase === 'REVISE') {
        const isCoroner = self.role === 'coroner';
        const nextBoard = (mt.boards || []).find((b) => b.optionIndex === null);
        const remRev = Math.max(0, (mt.revisionLimit || 0) - (mt.changedBoardIds || []).length);
        panel.innerHTML = `
          <div class="mt-panel-notice ${isCoroner ? 'is-coroner-turn' : ''}">
            ${Art.renderUiIcon('seal', 'mt-panel-svg')}
            <div>
              <strong>${
                isCoroner
                  ? phase === 'HINT'
                    ? `请点击上方「${nextBoard ? nextBoard.name : ''}」场景板盖下蜡印（亦可在桌面指向证物卡）`
                    : `请在上方选择 1 块旧板替换为「${self.nextBoard?.name || '新板'}」并落印（还需换 ${remRev} 块）`
                  : phase === 'HINT'
                    ? `验尸官正在逐一勘验 6 块场景板（${mt.submittedCount || 0} / ${mt.requiredCount || 6}）…`
                    : `验尸官正在替换场景板补充线索（${mt.submittedCount || 0} / ${mt.requiredCount || 1}）…`
              }</strong>
              <p>${
                isCoroner
                  ? '凶器与线索卡采用同一套点选高亮确认指向交互；可随时翻看左下角身份卷宗核对真相。'
                  : '可趁此时点击桌上任意凶器或线索卡翻开详细档案并打上私人笔记（仅自己可见）。'
              }</p>
            </div>
          </div>
        `;
        return;
      }

      if (phase === 'DISCUSS' || phase === 'FINAL_ACCUSE') {
        if (self.role === 'coroner') {
          const roundPtrs = (mt.pointers || []).filter((p) => p.round === mt.round).length;
          const maxPtrs = mt.maxPointersPerRound || 2;
          panel.innerHTML = `
            <div class="mt-panel-notice is-coroner-mute">
              ${Art.renderUiIcon('mute', 'mt-panel-svg')}
              <div>
                <strong>${
                  phase === 'FINAL_ACCUSE' ? '最终指控 · 验尸官静默旁听中' : '验尸官静默旁听 · 可落章指向证物'
                }</strong>
                <p>${
                  phase === 'FINAL_ACCUSE'
                    ? `当前全桌进度：${mt.submittedCount || 0} / ${mt.requiredCount || 0}，验尸官不发言不指控。`
                    : `讨论阶段你不能发言或发短语，但可点选桌上凶器/线索卡高亮确认指向（本轮已用 ${roundPtrs}/${maxPtrs} 次）。`
                }</p>
              </div>
            </div>
          `;
          return;
        }

        const isFinal = phase === 'FINAL_ACCUSE';
        const seated = (state.players || []).filter((p) => !p.spectator);
        const suspectEntry = this.accuseSuspectId
          ? (mt.table || []).find((e) => e.playerId === this.accuseSuspectId) || null
          : null;
        const suspectPlayer = this.accuseSuspectId ? this.findPlayer(state, this.accuseSuspectId) : null;
        const wName = this.accuseWeaponId ? this.findCardName(mt, this.accuseWeaponId) : '未选';
        const cName = this.accuseClueId ? this.findCardName(mt, this.accuseClueId) : '未选';
        const accuseReady = Boolean(
          self.canAccuse &&
            this.accuseSuspectId &&
            this.accuseWeaponId &&
            this.accuseClueId &&
            !this.isBusy
        );

        const myBadgeHtml = self.canAccuse
          ? `<span class="mt-my-badge is-active">${Art.renderUiIcon('badge', 'mt-inline-svg')}<span>我的指控徽章：可用（剩 1 次）</span></span>`
          : `<span class="mt-my-badge is-spent">${Art.renderUiIcon('cross', 'mt-inline-svg')}<span>${
              self.passed
                ? '我的指控徽章：已放弃'
                : self.accused
                  ? '我的指控徽章：已用完（仍可讨论）'
                  : '当前不可发起指控'
            }</span></span>`;

        const suspectChipsHtml = seated
          .map((p) => {
            const isCoronerSeat = p.id === mt.coronerId;
            const isSelfSeat = p.id === state.me?.id;
            const disabled = isCoronerSeat || isSelfSeat || !self.canAccuse || this.isBusy;
            const picked = !disabled && this.accuseSuspectId === p.id;
            const reasonTag = isCoronerSeat
              ? '（验尸官·不可选）'
              : isSelfSeat
                ? '（自己·不可选）'
                : '';
            return `
              <button
                type="button"
                class="mt-suspect-chip ${picked ? 'is-picked' : ''} ${
                  isCoronerSeat || isSelfSeat ? 'is-ineligible' : ''
                }"
                data-suspect-id="${p.id}"
                ${disabled ? 'disabled' : ''}
              >${UI.escapeHtml(p.nickname)}${reasonTag}</button>
            `;
          })
          .join('');

        const cardPickersHtml =
          self.canAccuse && suspectEntry
            ? `
              <div class="mt-accuse-card-pickers">
                <div class="mt-accuse-picker-row">
                  <span class="mt-picker-lbl is-weapon">2. 选凶器：</span>
                  <div class="mt-picker-chips">
                    ${(suspectEntry.weapons || [])
                      .map(
                        (w) => `
                          <button type="button" class="mt-mini-card-chip is-weapon ${
                            this.accuseWeaponId === w.id ? 'is-picked' : ''
                          }" data-pick-weapon="${w.id}">${UI.escapeHtml(w.name)}</button>
                        `
                      )
                      .join('')}
                  </div>
                </div>
                <div class="mt-accuse-picker-row">
                  <span class="mt-picker-lbl is-clue">3. 选线索：</span>
                  <div class="mt-picker-chips">
                    ${(suspectEntry.clues || [])
                      .map(
                        (c) => `
                          <button type="button" class="mt-mini-card-chip is-clue ${
                            this.accuseClueId === c.id ? 'is-picked' : ''
                          }" data-pick-clue="${c.id}">${UI.escapeHtml(c.name)}</button>
                        `
                      )
                      .join('')}
                  </div>
                </div>
              </div>
            `
            : self.canAccuse
              ? `<div class="mt-accuse-guide-line">步骤：点选嫌疑人 → 选其 1 件凶器 → 选其 1 条线索 → 确认指控（也可在证物展开档案中一键「填入正式指控」）</div>`
              : '';

        const accuseSectionHtml = `
          <div class="mt-accuse-permanent ${self.canAccuse ? '' : 'is-spent'}">
            <div class="mt-accuse-perm-head">
              ${myBadgeHtml}
              <div class="mt-accuse-perm-right">
                <span class="mt-progress-inline">全桌已提交 ${mt.submittedCount || 0} / ${mt.requiredCount || 0}</span>
                ${
                  isFinal && self.canAccuse
                    ? `<button type="button" class="mt-btn mt-btn-ghost mt-btn-sm" id="mt-btn-pass-accuse" ${
                        this.isBusy ? 'disabled' : ''
                      }>放弃指控</button>`
                    : ''
                }
              </div>
            </div>
            ${
              self.canAccuse
                ? `
                  <div class="mt-suspect-row">
                    <span class="mt-picker-lbl">1. 嫌疑人：</span>
                    <div class="mt-suspect-chips">${suspectChipsHtml}</div>
                  </div>
                  ${cardPickersHtml}
                  <div class="mt-accuse-submit-row">
                    <div class="mt-accuse-summary">
                      <span class="mt-step-chip ${suspectPlayer ? 'is-done' : ''}">嫌疑人：${UI.escapeHtml(suspectPlayer?.nickname || '待选')}</span>
                      <span class="mt-step-chip ${this.accuseWeaponId ? 'is-done' : ''}">凶器：${UI.escapeHtml(wName)}</span>
                      <span class="mt-step-chip ${this.accuseClueId ? 'is-done' : ''}">线索：${UI.escapeHtml(cName)}</span>
                    </div>
                    <div class="mt-accuse-btns">
                      ${
                        this.accuseSuspectId
                          ? '<button type="button" class="mt-btn mt-btn-ghost mt-btn-sm" id="mt-btn-accuse-reset">清空</button>'
                          : ''
                      }
                      <button type="button" class="mt-btn mt-btn-crimson mt-btn-sm" id="mt-btn-accuse-submit" ${
                        accuseReady ? '' : 'disabled'
                      }>
                        ${Art.renderUiIcon('gavel', 'mt-btn-svg')}
                        <span>确认正式指控</span>
                      </button>
                    </div>
                  </div>
                `
                : ''
            }
          </div>
        `;

        const latestSpeeches = this.recentSpeeches.slice(-3);
        const speechFeedHtml =
          latestSpeeches.length > 0
            ? `
              <div class="mt-speech-feed" aria-label="本轮发言记录">
                ${latestSpeeches
                  .map(
                    (sp) => `
                      <div class="mt-speech-feed-item">
                        <span class="mt-speech-who">${UI.escapeHtml(sp.nickname)}</span>
                        <span class="mt-speech-txt">「${UI.escapeHtml(sp.text)}」</span>
                      </div>
                    `
                  )
                  .join('')}
              </div>
            `
            : '';

        const phrasesHtml =
          phase === 'DISCUSS'
            ? `
              <div class="mt-phrases-block">
                <div class="mt-phrases-label">
                  ${Art.renderUiIcon('speech', 'mt-inline-svg')}
                  <span>快捷发言短语</span>
                </div>
                ${speechFeedHtml}
                <div class="mt-phrases-strip" aria-label="讨论快捷短语">
                  ${(mt.phrases || [])
                    .map(
                      (text, idx) => `
                        <button type="button" class="mt-phrase-btn" data-phrase-idx="${idx}">
                          ${Art.renderUiIcon('speech', 'mt-phrase-svg')}
                          <span>${UI.escapeHtml(text)}</span>
                        </button>
                      `
                    )
                    .join('')}
                </div>
              </div>
            `
            : `<div class="mt-final-note">最终指控阶段心跳加剧：请尽快完成正式指控或放弃（超时自动放弃）。</div>`;

        panel.innerHTML = `
          <div class="mt-discuss-dock">
            ${accuseSectionHtml}
            ${phrasesHtml}
          </div>
        `;

        panel.querySelectorAll('[data-suspect-id]:not(:disabled)').forEach((btn) => {
          btn.addEventListener('click', () => {
            const sid = btn.dataset.suspectId;
            if (this.accuseSuspectId !== sid) {
              this.accuseSuspectId = sid;
              this.accuseWeaponId = null;
              this.accuseClueId = null;
            }
            MTA?.playMarkClick?.('suspect');
            this.render(this.host.getState());
          });
        });
        panel.querySelectorAll('[data-pick-weapon]').forEach((btn) => {
          btn.addEventListener('click', () => {
            this.accuseWeaponId = btn.dataset.pickWeapon;
            MTA?.playMarkClick?.('suspect');
            this.render(this.host.getState());
          });
        });
        panel.querySelectorAll('[data-pick-clue]').forEach((btn) => {
          btn.addEventListener('click', () => {
            this.accuseClueId = btn.dataset.pickClue;
            MTA?.playMarkClick?.('suspect');
            this.render(this.host.getState());
          });
        });
        panel.querySelector('#mt-btn-accuse-reset')?.addEventListener('click', () => {
          this.accuseSuspectId = null;
          this.accuseWeaponId = null;
          this.accuseClueId = null;
          this.render(this.host.getState());
        });
        panel.querySelector('#mt-btn-accuse-submit')?.addEventListener('click', () => {
          this.submitAccuse(mt.turnId);
        });
        panel.querySelector('#mt-btn-pass-accuse')?.addEventListener('click', () => {
          this.submitPassAccusation(mt.turnId);
        });
        panel.querySelectorAll('.mt-phrase-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            this.submitDiscussPhrase(mt.turnId, Number(btn.dataset.phraseIdx));
          });
        });
        return;
      }

      if (phase === 'WITNESS') {
        if (self.role === 'killer') {
          const candidates = (mt.table || []).filter((e) => e.playerId !== state.me?.id);
          panel.innerHTML = `
            <div class="mt-witness-dock">
              <div class="mt-witness-head">
                <strong>案情已被识破！仅指中「目击者」方可翻盘（猜第二目击者判负）：</strong>
              </div>
              <div class="mt-witness-targets">
                ${candidates
                  .map((e) => {
                    const p = this.findPlayer(state, e.playerId);
                    const picked = this.witnessTargetId === e.playerId;
                    return `
                      <button type="button" class="mt-witness-pick-btn ${picked ? 'is-picked' : ''}" data-witness-id="${e.playerId}">
                        ${UI.escapeHtml(p?.nickname || e.playerId)}
                      </button>
                    `;
                  })
                  .join('')}
              </div>
              <button type="button" class="mt-btn mt-btn-crimson" id="mt-btn-witness-submit" ${
                this.witnessTargetId && !this.isBusy ? '' : 'disabled'
              }>
                确认指认目击者
              </button>
            </div>
          `;
          panel.querySelectorAll('.mt-witness-pick-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              this.witnessTargetId = btn.dataset.witnessId;
              MTA?.playMarkClick?.('suspect');
              this.render(this.host.getState());
            });
          });
          panel.querySelector('#mt-btn-witness-submit')?.addEventListener('click', () => {
            this.submitGuessWitness(mt.turnId);
          });
        } else {
          panel.innerHTML = `
            <div class="mt-panel-notice is-witness-alert">
              ${Art.renderUiIcon('eye', 'mt-panel-svg')}
              <div>
                <strong>案情告破！凶手正在最后指认目击者…</strong>
                <p>凶手必须在 30 秒内精准指认「目击者」才能反败为胜（猜中第二目击者或其他人则调查员方胜）！</p>
              </div>
            </div>
          `;
        }
        return;
      }

      panel.innerHTML = `
        <div class="mt-panel-notice">
          ${Art.renderUiIcon('seal', 'mt-panel-svg')}
          <div>
            <strong>本局《午夜证词》已结案</strong>
            <p>所有人的真实身份、凶器与线索已在桌面及结算卷宗中揭晓。</p>
          </div>
        </div>
      `;
    },

    // ==================== C2S ACTION SUBMISSIONS ====================
    async submitChooseTruth(turnId) {
      if (this.isBusy || !this.truthWeaponId || !this.truthClueId) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('choose_truth', {
        turnId,
        weaponId: this.truthWeaponId,
        clueId: this.truthClueId
      });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '提交真相失败', 'danger');
      } else {
        if (MTA) MTA.playPointerStamp();
        else SFX.waxSeal();
      }
      this.render(this.host.getState());
    },

    async submitMarkBoard(turnId, boardId, optionIndex, replacementId) {
      if (this.isBusy) return;
      this.isBusy = true;
      const payload = { turnId, boardId, optionIndex };
      if (replacementId) payload.replacementId = replacementId;
      const res = await this.host.emitGameAction('mark_board', payload);
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '放置指示物失败', 'danger');
      } else {
        this.reviseOldBoardId = null;
        this.reviseOptionIndex = null;
      }
      this.render(this.host.getState());
    },

    async submitPointCard(turnId, cardId) {
      if (this.isBusy || !cardId) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('point_card', { turnId, cardId });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '放置指向标记失败', 'danger');
      } else {
        this.pendingPointerCardId = null;
      }
      this.render(this.host.getState());
    },

    async submitPrivateMark(turnId, cardId, mark) {
      if (this.isBusy || !cardId) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('mark_card', { turnId, cardId, mark });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '私人标记更新失败', 'warn', 1800);
      } else {
        MTA?.playMarkClick?.(mark || 'none');
      }
      this.render(this.host.getState());
    },

    async submitAccuse(turnId) {
      if (this.isBusy || !this.accuseSuspectId || !this.accuseWeaponId || !this.accuseClueId) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('accuse', {
        turnId,
        suspectId: this.accuseSuspectId,
        weaponId: this.accuseWeaponId,
        clueId: this.accuseClueId
      });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '提交指控失败', 'danger');
      } else {
        this.accuseSuspectId = null;
        this.accuseWeaponId = null;
        this.accuseClueId = null;
      }
      this.render(this.host.getState());
    },

    async submitPassAccusation(turnId) {
      if (this.isBusy) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('pass_accusation', { turnId });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '放弃指控失败', 'danger');
      } else {
        this.accuseSuspectId = null;
        this.accuseWeaponId = null;
        this.accuseClueId = null;
        UI.showToast('已放弃本次指控', 'info', 2000);
      }
      this.render(this.host.getState());
    },

    async submitGuessWitness(turnId) {
      if (this.isBusy || !this.witnessTargetId) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('guess_witness', {
        turnId,
        targetId: this.witnessTargetId
      });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '指认目击者失败', 'danger');
      }
      this.render(this.host.getState());
    },

    async submitDiscussPhrase(turnId, phraseIndex) {
      const res = await this.host.emitGameAction('discuss', { turnId, phraseIndex });
      if (!res.ok) UI.showToast(res.error || '发送短语失败', 'warn', 2000);
    },

    // ==================== GAME OVER TRUTH REVEAL ====================
    renderGameOverStandings(state) {
      const mt = state.midnight;
      const reveal = mt?.reveal;
      const invWon = state.winnerTeam === 'investigators';
      const reasonMap = {
        solved: '调查员准确指认凶手、凶器与线索，悬案告破！',
        witness_found: '案情虽已识破，但凶手在最后关头精准找出了「目击者」，暗影阵营绝地翻盘！',
        witness_missed: '调查员成功破案，凶手未能找出真正的「目击者」，真相阵营守住胜局！',
        exhausted: '调查方指控徽章均已耗尽，凶手成功逍遥法外！',
        time_up: '最终指控时间耗尽仍无人破案，凶手在午夜雨声中全身而退！'
      };

      const killerPlayer = reveal?.killerId ? this.findPlayer(state, reveal.killerId) : null;
      const weaponId = reveal?.truth?.weaponId || '';
      const clueId = reveal?.truth?.clueId || '';
      const weaponName = this.findCardName(mt, weaponId);
      const clueName = this.findCardName(mt, clueId);

      let witnessHtml = '';
      if (reveal?.reason === 'witness_found' || reveal?.reason === 'witness_missed') {
        const guessedPlayer = reveal.witnessGuess ? this.findPlayer(state, reveal.witnessGuess) : null;
        const guessedRole = reveal.witnessGuess ? reveal.roles?.[reveal.witnessGuess] : null;
        const trueWitnessEntry = Object.entries(reveal.roles || {}).find(([, r]) => r === 'witness');
        const trueWitnessPlayer = trueWitnessEntry ? this.findPlayer(state, trueWitnessEntry[0]) : null;
        const hit = reveal.reason === 'witness_found';
        witnessHtml = `
          <div class="mt-reveal-witness-box ${hit ? 'is-hit' : 'is-miss'}">
            <div class="mt-reveal-witness-title">
              ${Art.renderUiIcon('eye', 'mt-inline-svg')}
              <span>目击者翻盘环节 · ${hit ? '指中目击者！凶手反胜' : '未中目击者！调查员获胜'}</span>
            </div>
            <div class="mt-reveal-witness-detail">
              ${
                guessedPlayer
                  ? `凶手指认了 <strong>${UI.escapeHtml(guessedPlayer.nickname)}</strong>（${Art.ROLE_META[guessedRole]?.name || ''}）；`
                  : '凶手超时未指认；'
              }
              本局目击者为 <strong>${UI.escapeHtml(trueWitnessPlayer?.nickname || '无')}</strong>（猜第二目击者不计翻盘）。
            </div>
          </div>
        `;
      }

      const seated = (state.players || []).filter((p) => !p.spectator);
      const rolesHtml = seated
        .map((p) => {
          const role = reveal?.roles?.[p.id] || 'investigator';
          const meta = Art.ROLE_META[role] || Art.ROLE_META.investigator;
          const isKiller = p.id === reveal?.killerId;
          return `
            <div class="mt-reveal-role-row is-${meta.team} ${isKiller ? 'is-killer-row' : ''}">
              <span class="mt-reveal-role-crest">${Art.renderRoleCrestSvg(role, 'mt-mini-crest')}</span>
              <span class="mt-reveal-player-name">${UI.escapeHtml(p.nickname)}${
                p.id === state.me?.id ? '（你）' : ''
              }</span>
              <span class="mt-reveal-role-tag">${meta.name}</span>
              <span class="mt-reveal-team-tag">${meta.teamLabel}</span>
            </div>
          `;
        })
        .join('');

      return {
        avatar: invWon ? '证' : '影',
        title: invWon ? '真相阵营获胜！' : '暗影阵营获胜！',
        subtitle: reasonMap[reveal?.reason] || `第 ${state.roundNumber} 局结案`,
        rowsHtml: `
          <div class="mt-gameover-dossier">
            <div class="mt-truth-reveal-banner">
              <div class="mt-truth-killer-block">
                <div class="mt-truth-kicker">真凶揭晓</div>
                <div class="mt-truth-killer-card">
                  ${Art.renderRoleCrestSvg('killer', 'mt-reveal-killer-crest')}
                  <div>
                    <strong>${UI.escapeHtml(killerPlayer?.nickname || '未知')}</strong>
                    <span>潜伏于长桌的真凶</span>
                  </div>
                </div>
              </div>
              <div class="mt-truth-cards-pair">
                <div class="mt-truth-mini-card is-weapon">
                  <span class="mt-truth-mini-type">真实凶器</span>
                  <div class="mt-truth-mini-art">${Art.renderCardIcon(weaponId, 'mt-truth-mini-svg')}</div>
                  <strong>${UI.escapeHtml(weaponName || '—')}</strong>
                </div>
                <div class="mt-truth-mini-card is-clue">
                  <span class="mt-truth-mini-type">关键线索</span>
                  <div class="mt-truth-mini-art">${Art.renderCardIcon(clueId, 'mt-truth-mini-svg')}</div>
                  <strong>${UI.escapeHtml(clueName || '—')}</strong>
                </div>
              </div>
            </div>
            ${witnessHtml}
            <div class="mt-reveal-roles-grid">${rolesHtml}</div>
          </div>
        `
      };
    }
  };
})();
