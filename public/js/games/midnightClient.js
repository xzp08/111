(() => {
  const UI = window.PlatformUI;
  const SFX = window.PlatformSFX;
  const Art = window.MidnightArt;

  const AUTO_COVER_MS = 10000;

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

      // Local interactive selections (strictly private until explicit submit)
      this.truthWeaponId = null;
      this.truthClueId = null;
      this.accuseMode = false;
      this.accuseSuspectId = null;
      this.accuseWeaponId = null;
      this.accuseClueId = null;
      this.witnessTargetId = null;
      this.isBusy = false;

      // Identity card 3D flip + 10s auto-cover state
      this.idRevealed = false;
      this.idCoverDeadline = 0;
      this.idCoverInterval = null;

      // Card zoom modal state
      this.zoomCard = null; // { card, type, ownerName }

      // Reconnect-safe state diff trackers
      this.hasSeenState = false;
      this.lastTurnId = null;
      this.lastPhase = null;
      this.lastRound = null;
      this.lastBoardIndices = new Map();
      this.justStampedBoards = new Map(); // boardId -> expireTs
      this.lastAccusationsLen = 0;

      // Countdown ticker
      this.countdownInterval = null;
      this.deadlineAt = null;
      this.lastTickSec = null;
    },

    setVisible(visible) {
      this.visible = Boolean(visible);
      if (this.root) this.root.classList.toggle('hidden', !visible);
      if (!visible) {
        this.stopCountdown();
        this.clearIdAutoCover();
        this.hideOverlays();
      } else if (this.topCountdownPill) {
        this.topCountdownPill.classList.add('hidden');
      }
    },

    hideOverlays() {
      this.fxTimers.clear();
      this.zoomCard = null;
      if (this.refs?.accuseStage) {
        this.refs.accuseStage.classList.add('hidden');
        this.refs.accuseStage.innerHTML = '';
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
      this.accuseMode = false;
      this.accuseSuspectId = null;
      this.accuseWeaponId = null;
      this.accuseClueId = null;
      this.witnessTargetId = null;
      this.isBusy = false;
      this.idRevealed = false;
      this.hasSeenState = false;
      this.lastTurnId = null;
      this.lastPhase = null;
      this.lastRound = null;
      this.lastBoardIndices = new Map();
      this.justStampedBoards = new Map();
      this.lastAccusationsLen = 0;
      this.deadlineAt = null;
      this.lastTickSec = null;
      if (this.root) this.root.innerHTML = '';
    },

    // ==================== SIDEBAR GUIDE TAB ====================
    renderGuide() {
      if (!this.cardGuideList) return;
      if (this.guideRendered && this.cardGuideList.dataset.game === 'midnight_testimony') return;
      this.cardGuideList.dataset.game = 'midnight_testimony';
      this.guideRendered = true;

      const roles = ['coroner', 'killer', 'investigator', 'witness', 'accomplice'];
      this.cardGuideList.innerHTML = `
        <div class="mt-guide-wrap">
          <div class="mt-guide-intro">
            <strong>午夜证词 · 验尸房档案</strong>
            <p>验尸官通过 6 块场景板上的红色蜡印传递线索，调查员结合每人面前的 4 张凶器与 4 张线索进行推理。每人整局仅限 <strong>1 次正式指控</strong>，三要素全对即可破案！</p>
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
            <strong>人数配置：</strong>4–5 人为验尸官+凶手+调查员；6–7 人加入「目击者」；8–10 人再加入「共犯」。
          </div>
        </div>
      `;
    },

    // ==================== PERSISTENT MORTUARY SHELL ====================
    ensureShell() {
      if (this.shellMounted && this.root?.querySelector('.mt-shell')) return;
      if (!this.root) return;

      this.root.innerHTML = `
        <div class="mt-shell">
          <div class="mt-wall-sconce left" aria-hidden="true">${Art.renderUiIcon('lantern', 'mt-sconce-svg')}</div>
          <div class="mt-wall-sconce right" aria-hidden="true">${Art.renderUiIcon('lantern', 'mt-sconce-svg')}</div>

          <header class="mt-stage-banner" id="mt-stage-banner">
            <div class="mt-banner-left">
              <span class="mt-phase-tag" id="mt-phase-tag">准备中</span>
              <div class="mt-banner-copy">
                <div class="mt-banner-title" id="mt-banner-title">午夜证词 · 验尸房</div>
                <div class="mt-banner-sub" id="mt-banner-sub">正在整理案发现场档案…</div>
              </div>
            </div>
            <div class="mt-banner-right">
              <span class="mt-mute-pill hidden" id="mt-mute-pill">
                ${Art.renderUiIcon('mute', 'mt-inline-svg')}
                <span>禁言提示：验尸官不可语音或文字提示</span>
              </span>
              <span class="mt-round-pill" id="mt-round-pill">第 1 / 3 轮</span>
              <span class="mt-accuse-count-pill" id="mt-accuse-count-pill">指控 0 次</span>
              <span class="mt-timer-pill hidden" id="mt-timer-pill">
                ${Art.renderUiIcon('clock', 'mt-inline-svg')}
                <strong id="mt-timer-text">60s</strong>
              </span>
            </div>
          </header>

          <div class="mt-chamber-scroll" id="mt-chamber-scroll">
            <section class="mt-boards-section" aria-label="六块场景板">
              <div class="mt-section-bar">
                <div class="mt-section-heading">
                  ${Art.renderUiIcon('seal', 'mt-inline-svg')}
                  <span>法医勘验场景板</span>
                  <span class="mt-section-hint" id="mt-boards-hint">验尸官蜡印是全桌唯一公开线索</span>
                </div>
                <div class="mt-coroner-bar-actions" id="mt-coroner-bar-actions"></div>
              </div>
              <div class="mt-boards-grid" id="mt-boards-grid"></div>
            </section>

            <section class="mt-table-section" aria-label="长桌证物陈列">
              <div class="mt-section-bar">
                <div class="mt-section-heading">
                  ${Art.renderUiIcon('clue', 'mt-inline-svg')}
                  <span>橡木长桌 · 全员证物陈列</span>
                  <span class="mt-section-hint" id="mt-table-hint">点击任意卡牌可放大查看详情</span>
                </div>
                <div class="mt-coroner-plaque" id="mt-coroner-plaque"></div>
              </div>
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
            <div class="mt-accuse-stage hidden" id="mt-accuse-stage"></div>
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
        accuseCountPill: this.root.querySelector('#mt-accuse-count-pill'),
        timerPill: this.root.querySelector('#mt-timer-pill'),
        timerText: this.root.querySelector('#mt-timer-text'),
        boardsHint: this.root.querySelector('#mt-boards-hint'),
        coronerBarActions: this.root.querySelector('#mt-coroner-bar-actions'),
        boardsGrid: this.root.querySelector('#mt-boards-grid'),
        tableHint: this.root.querySelector('#mt-table-hint'),
        coronerPlaque: this.root.querySelector('#mt-coroner-plaque'),
        tableGrid: this.root.querySelector('#mt-table-grid'),
        idCardBtn: this.root.querySelector('#mt-id-card-btn'),
        idCardInner: this.root.querySelector('#mt-id-card-inner'),
        idFront: this.root.querySelector('#mt-id-front'),
        actionPanel: this.root.querySelector('#mt-action-panel'),
        accuseStage: this.root.querySelector('#mt-accuse-stage'),
        zoomModal: this.root.querySelector('#mt-zoom-modal'),
        zoomDialog: this.root.querySelector('#mt-zoom-dialog')
      };

      this.refs.idCardBtn.addEventListener('click', () => this.toggleIdentityCard());
      this.refs.zoomModal.addEventListener('click', (e) => {
        if (e.target === this.refs.zoomModal || e.target.closest('[data-close-zoom]')) {
          this.closeZoomModal();
        }
      });

      this.shellMounted = true;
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
      SFX.cardFlip();
      this.syncIdentityFlipClasses();
      this.startIdAutoCoverTimer();
    },

    coverIdentityCard(playSound = false) {
      if (!this.idRevealed && !this.idCoverInterval) return;
      this.idRevealed = false;
      this.idCoverDeadline = 0;
      this.clearIdAutoCover();
      if (playSound) SFX.cardFlip();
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

    // ==================== CARD ZOOM MODAL ====================
    openZoomModal(card, type, ownerName) {
      if (!this.refs?.zoomModal || !this.refs?.zoomDialog || !card) return;
      this.zoomCard = { card, type, ownerName };
      const typeLabel = type === 'weapon' ? '凶器牌' : '线索牌';
      this.refs.zoomDialog.innerHTML = `
        <div class="mt-zoom-card-frame is-${type}">
          <div class="mt-zoom-head">
            <span class="mt-zoom-type">${typeLabel}</span>
            <span class="mt-zoom-owner">${UI.escapeHtml(ownerName || '')} 面前</span>
          </div>
          <div class="mt-zoom-art">${Art.renderCardIcon(card.id, 'mt-zoom-svg')}</div>
          <div class="mt-zoom-name">${UI.escapeHtml(card.name)}</div>
          <div class="mt-zoom-foot">
            <button type="button" class="mt-btn mt-btn-gold" data-close-zoom>收起证物</button>
          </div>
        </div>
      `;
      this.refs.zoomModal.classList.remove('hidden');
      SFX.cardFlip();
    },

    closeZoomModal() {
      this.zoomCard = null;
      this.refs?.zoomModal?.classList.add('hidden');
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

    syncCountdown(deadlineAt) {
      this.deadlineAt = typeof deadlineAt === 'number' ? deadlineAt : null;
      if (!this.deadlineAt) {
        this.stopCountdown();
        this.refs?.timerPill?.classList.add('hidden');
        return;
      }
      const update = () => {
        if (!this.visible || !this.deadlineAt || !this.refs?.timerPill) return;
        const nowServer = Date.now() + (this.host?.getClockOffset?.() || 0);
        const remSec = Math.max(0, Math.ceil((this.deadlineAt - nowServer) / 1000));
        this.refs.timerPill.classList.remove('hidden');
        this.refs.timerText.textContent = `${remSec}s`;
        const urgent = remSec <= 10 && remSec > 0;
        this.refs.timerPill.classList.toggle('is-urgent', urgent);
        if (urgent && this.lastTickSec !== remSec) {
          this.lastTickSec = remSec;
          SFX.tick(remSec <= 5);
        }
      };
      update();
      if (!this.countdownInterval) {
        this.countdownInterval = setInterval(update, 250);
      }
    },

    // ==================== ACCUSATION STAGE OVERLAY ====================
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
      SFX.auctionGavel();

      this.fxTimers.after(() => {
        if (!this.visible || !this.refs?.accuseStage) return;
        if (correct) SFX.questSuccess();
        else SFX.questFail();
        stage.innerHTML = `
          <div class="mt-accuse-dossier ${correct ? 'is-correct' : 'is-wrong'}">
            <div class="mt-accuse-kicker">验尸房核验结论</div>
            <div class="mt-accuse-stamp-badge ${correct ? 'is-correct' : 'is-wrong'}">
              ${Art.renderUiIcon(correct ? 'check' : 'cross', 'mt-verdict-svg')}
              <span>${correct ? '指控成立' : '指控错误'}</span>
            </div>
            <div class="mt-accuse-verdict">${
              correct ? '三要素完全吻合，案情告破！' : '证词存在偏差，该调查员失去指控资格'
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

    // ==================== HELPERS ====================
    findPlayer(state, playerId) {
      return (state.players || []).find((p) => p.id === playerId) || null;
    },

    findCardName(mt, cardId) {
      if (!mt || !cardId) return '';
      for (const entry of mt.table || []) {
        for (const w of entry.weapons || []) {
          if (w.id === cardId) return w.name;
        }
        for (const c of entry.clues || []) {
          if (c.id === cardId) return c.name;
        }
      }
      return cardId;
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

      // Update topbar alive badge cleanly (seated player count)
      if (this.gameAliveBadge) {
        this.gameAliveBadge.textContent = `在座 ${seated.length} 人`;
      }

      // Reset local selections on turn/phase change
      if (this.lastTurnId !== mt.turnId || this.lastPhase !== phase) {
        if (this.lastPhase !== phase) {
          this.accuseMode = false;
          this.accuseSuspectId = null;
          this.accuseWeaponId = null;
          this.accuseClueId = null;
          this.witnessTargetId = null;
          if (phase === 'TRUTH') {
            this.truthWeaponId = null;
            this.truthClueId = null;
            this.coverIdentityCard(false);
          }
          if (this.hasSeenState && phase === 'WITNESS') {
            SFX.daggerDrop();
          }
        }
        this.isBusy = false;
      }

      // Detect newly stamped / moved scene boards (reconnect-safe)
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
        SFX.waxSeal();
      }

      // Detect new formal accusation (reconnect-safe)
      const accList = mt.accusations || [];
      if (this.hasSeenState && accList.length > this.lastAccusationsLen) {
        const latest = accList[accList.length - 1];
        this.triggerAccusationStage(Boolean(latest?.correct));
      }
      this.lastAccusationsLen = accList.length;

      this.hasSeenState = true;
      this.lastTurnId = mt.turnId;
      this.lastPhase = phase;
      this.lastRound = mt.round;

      this.syncCountdown(mt.deadlineAt);
      this.renderStageBanner(state, mt, self, phase);
      this.renderBoards(state, mt, self, phase);
      this.renderTable(state, mt, self, phase);
      this.renderIdentityCard(state, mt, self);
      this.renderActionPanel(state, mt, self, phase);
    },

    renderStageBanner(state, mt, self, phase) {
      const role = self?.role || null;
      const placedCount = (mt.boards || []).filter((b) => b.optionIndex !== null).length;
      const phaseInfo = {
        TRUTH: {
          tag: '秘密定案',
          title: role === 'killer' ? '凶手请秘密选定真相' : '凶手正在暗中选定真相',
          sub:
            role === 'killer'
              ? '从你面前的证物中挑选 1 件凶器与 1 条线索，他人无法看到你的操作'
              : `凶手提交进度：${mt.submittedCount || 0} / 1（全员座位外观保密）`
        },
        HINT: {
          tag: '法医布线索',
          title: role === 'coroner' ? '验尸官请按序落下蜡封印章' : '验尸官正在布设场景板线索',
          sub: `已完成 ${placedCount} / 6 块场景板，蜡印位置全桌公开`
        },
        DISCUSS: {
          tag: `第 ${mt.round || 1} 轮讨论`,
          title:
            this.accuseMode
              ? '正在准备正式指控（选嫌疑人 → 凶器 → 线索）'
              : '自由讨论与正式指控',
          sub:
            role === 'coroner'
              ? '验尸官全程保持静默，认真倾听调查员们的推理'
              : '对照 6 块场景板蜡印推理真相；每人整局仅有 1 次正式指控机会'
        },
        REVISE: {
          tag: '追加提示',
          title: role === 'coroner' ? '验尸官可替换场景板蜡印' : '验尸官正在调整场景板提示',
          sub: `本轮最多可更换 ${mt.revisionLimit || 0} 块场景板（已换 ${(mt.changedBoardIds || []).length} 块）`
        },
        WITNESS: {
          tag: '目击者翻盘',
          title:
            role === 'killer'
              ? '案情已破！指认目击者即可绝地翻盘'
              : '案情已破！凶手正在最后指认目击者',
          sub:
            role === 'killer'
              ? '你有 1 次机会在下方指认谁是目击者，猜中则暗影阵营反败为胜'
              : '若凶手成功识破目击者，暗影阵营将反败为胜！'
        },
        GAME_OVER: {
          tag: '真相大白',
          title:
            state.winnerTeam === 'investigators'
              ? '真相阵营获胜 · 悬案告破'
              : '暗影阵营获胜 · 凶手脱身',
          sub: '下方桌面已高亮真实凶手、凶器与关键线索'
        }
      }[phase] || {
        tag: '进行中',
        title: '午夜证词',
        sub: ''
      };

      this.refs.phaseTag.textContent = phaseInfo.tag;
      this.refs.phaseTag.className = `mt-phase-tag is-phase-${String(phase || '').toLowerCase()}`;
      this.refs.bannerTitle.textContent = phaseInfo.title;
      this.refs.bannerSub.textContent = phaseInfo.sub;

      this.refs.mutePill.classList.toggle('hidden', !state.settings?.muteMode);
      this.refs.roundPill.textContent = `第 ${mt.round || 1} / 3 轮`;
      this.refs.accuseCountPill.textContent = `已指控 ${(mt.accusations || []).length} 次`;
    },

    renderBoards(state, mt, self, phase) {
      const boards = mt.boards || [];
      const isCoroner = self?.role === 'coroner';
      const changedIds = new Set(mt.changedBoardIds || []);
      const revisionLimit = mt.revisionLimit || 0;
      const remainingRevisions = Math.max(0, revisionLimit - changedIds.size);
      const nextHintBoard = phase === 'HINT' ? boards.find((b) => b.optionIndex === null) : null;

      // Top bar coroner action controls
      if (isCoroner && phase === 'HINT' && nextHintBoard) {
        this.refs.boardsHint.textContent = `请为「${nextHintBoard.name}」选择 1 项盖下蜡印`;
        this.refs.coronerBarActions.innerHTML = `<span class="mt-coroner-guide-pill">当前待盖章：${UI.escapeHtml(nextHintBoard.name)}</span>`;
      } else if (isCoroner && phase === 'REVISE') {
        this.refs.boardsHint.textContent = `可点选未修改过的场景板更换蜡印（还可换 ${remainingRevisions} 块）`;
        this.refs.coronerBarActions.innerHTML = `
          <span class="mt-coroner-guide-pill">剩余可改：${remainingRevisions} / ${revisionLimit}</span>
          <button type="button" class="mt-btn mt-btn-gold mt-btn-sm" id="mt-btn-finish-revise" ${this.isBusy ? 'disabled' : ''}>提前结束修改</button>
        `;
        this.refs.coronerBarActions
          .querySelector('#mt-btn-finish-revise')
          ?.addEventListener('click', () => this.submitFinishRevision(mt.turnId));
      } else {
        this.refs.boardsHint.textContent = '验尸官蜡印是全桌唯一公开信息通道';
        this.refs.coronerBarActions.innerHTML = '';
      }

      const now = Date.now();
      this.refs.boardsGrid.innerHTML = boards
        .map((board, idx) => {
          const placed = board.optionIndex !== null && board.optionIndex !== undefined;
          const isNextHint = Boolean(isCoroner && phase === 'HINT' && nextHintBoard?.id === board.id);
          const isRevisable = Boolean(
            isCoroner && phase === 'REVISE' && remainingRevisions > 0 && !changedIds.has(board.id)
          );
          const wasChanged = changedIds.has(board.id);
          const isSlamming = (this.justStampedBoards.get(board.id) || 0) > now;

          return `
            <article class="mt-board-card ${placed ? 'is-placed' : 'is-unplaced'} ${
              isNextHint ? 'is-coroner-active' : ''
            } ${isRevisable ? 'is-coroner-revisable' : ''} ${wasChanged ? 'is-revised' : ''}" data-board-id="${board.id}">
              <div class="mt-board-tack left" aria-hidden="true"></div>
              <div class="mt-board-tack right" aria-hidden="true"></div>
              <header class="mt-board-header">
                <span class="mt-board-num">0${idx + 1}</span>
                <span class="mt-board-emblem">${Art.renderBoardIcon(board.id)}</span>
                <h3 class="mt-board-title">${UI.escapeHtml(board.name)}</h3>
                ${wasChanged ? '<span class="mt-board-badge is-changed">本轮已改</span>' : ''}
                ${isNextHint ? '<span class="mt-board-badge is-next">请盖章</span>' : ''}
              </header>
              <div class="mt-board-options">
                ${(board.options || [])
                  .map((optText, optIdx) => {
                    const isMarked = board.optionIndex === optIdx;
                    const clickable = (isNextHint && !placed) || (isRevisable && !isMarked);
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
        btn.addEventListener('click', () => {
          const boardId = btn.dataset.boardId;
          const optionIndex = Number(btn.dataset.optIndex);
          this.submitMarkBoard(mt.turnId, boardId, optionIndex);
        });
      });
    },

    renderTable(state, mt, self, phase) {
      const coroner = this.findPlayer(state, mt.coronerId);
      const isMeCoroner = state.me?.id === mt.coronerId;
      this.refs.coronerPlaque.innerHTML = coroner
        ? `
          <div class="mt-coroner-seat" data-player-id="${coroner.id}">
            <span class="mt-coroner-crest">${Art.renderRoleCrestSvg('coroner', 'mt-mini-crest')}</span>
            <span class="mt-coroner-label">本局验尸官</span>
            <strong class="mt-coroner-name">${UI.escapeHtml(coroner.nickname)}${isMeCoroner ? '（你）' : ''}</strong>
            ${!coroner.connected && !coroner.isBot ? '<span class="mt-offline-tag">离线</span>' : ''}
          </div>
        `
        : '';

      const isKillerTruthPick = phase === 'TRUTH' && self?.role === 'killer';
      const isAccusePick = phase === 'DISCUSS' && self?.canAccuse && this.accuseMode;
      const isReveal = phase === 'GAME_OVER' && mt.reveal;
      const privateTruth = self?.truth || null;
      const privateKillerId = self?.killerId || null;

      if (isKillerTruthPick) {
        this.refs.tableHint.textContent = '仅你可见：点选自己面前的 1 件凶器 + 1 条线索锁定真相';
      } else if (isAccusePick) {
        this.refs.tableHint.textContent = '指控模式：点击同一名嫌疑人面前的 1 件凶器 + 1 条线索';
      } else {
        this.refs.tableHint.textContent = '点击任意卡牌可放大查看详情；所有座位外观保持一致';
      }

      const tableEntries = mt.table || [];
      this.refs.tableGrid.innerHTML = tableEntries
        .map((entry, idx) => {
          const player = this.findPlayer(state, entry.playerId);
          const pName = player?.nickname || `玩家 ${idx + 1}`;
          const isMe = state.me?.id === entry.playerId;
          const isMyTruthZone = isKillerTruthPick && isMe;
          const isAccuseSuspect = isAccusePick && this.accuseSuspectId === entry.playerId;
          const revealedRole = isReveal ? mt.reveal.roles?.[entry.playerId] : null;
          const isRevealedKiller = isReveal && mt.reveal.killerId === entry.playerId;
          const isPrivateKiller = !isReveal && privateKillerId === entry.playerId;

          const renderCardTile = (card, kind) => {
            const isWeapon = kind === 'weapon';
            const pickedForTruth =
              isMyTruthZone && (isWeapon ? this.truthWeaponId === card.id : this.truthClueId === card.id);
            const pickedForAccuse =
              isAccuseSuspect && (isWeapon ? this.accuseWeaponId === card.id : this.accuseClueId === card.id);
            const isKnownTruth =
              (!isReveal &&
                privateKillerId === entry.playerId &&
                privateTruth &&
                (isWeapon ? privateTruth.weaponId === card.id : privateTruth.clueId === card.id)) ||
              (isRevealedKiller &&
                mt.reveal.truth &&
                (isWeapon ? mt.reveal.truth.weaponId === card.id : mt.reveal.truth.clueId === card.id));

            const pickable = isMyTruthZone || isAccusePick;
            return `
              <div
                class="mt-evidence-card is-${kind} ${pickable ? 'is-pickable' : ''} ${
                  pickedForTruth ? 'is-truth-selected' : ''
                } ${pickedForAccuse ? 'is-accuse-selected' : ''} ${
                  isKnownTruth ? 'is-known-truth' : ''
                }"
                data-player-id="${entry.playerId}"
                data-card-id="${card.id}"
                data-card-kind="${kind}"
                data-card-name="${UI.escapeHtml(card.name)}"
                data-owner-name="${UI.escapeHtml(pName)}"
                role="button"
                tabindex="0"
              >
                <div class="mt-card-art-box">${Art.renderCardIcon(card.id)}</div>
                <div class="mt-card-title">${UI.escapeHtml(card.name)}</div>
                ${isKnownTruth ? '<span class="mt-truth-pin">真相</span>' : ''}
                ${pickedForTruth ? '<span class="mt-pick-pin">已选</span>' : ''}
                ${pickedForAccuse ? '<span class="mt-accuse-pin">指控</span>' : ''}
                <button
                  type="button"
                  class="mt-card-zoom-btn"
                  data-zoom-card="${card.id}"
                  title="放大查看"
                  aria-label="放大查看 ${UI.escapeHtml(card.name)}"
                >${Art.renderUiIcon('zoom', 'mt-zoom-mini-svg')}</button>
              </div>
            `;
          };

          const seatRoleBadge = isReveal && revealedRole
            ? `<span class="mt-reveal-role-pill is-${Art.ROLE_META[revealedRole]?.team || 'investigators'}">${
                Art.ROLE_META[revealedRole]?.name || revealedRole
              }</span>`
            : isPrivateKiller
              ? '<span class="mt-private-intel-pill">你的视野：凶手</span>'
              : '';

          return `
            <article
              class="mt-seat-panel ${isMyTruthZone ? 'is-killer-truth-zone' : ''} ${
                isAccuseSuspect ? 'is-accuse-suspect' : ''
              } ${isRevealedKiller ? 'is-revealed-killer' : ''}"
              data-player-id="${entry.playerId}"
            >
              <header class="mt-seat-head">
                <div class="mt-seat-identity">
                  <span class="mt-seat-monogram">${UI.escapeHtml((pName || '?').slice(0, 1))}</span>
                  <strong class="mt-seat-name">${UI.escapeHtml(pName)}${isMe ? '（你）' : ''}</strong>
                  ${player?.isBot ? '<span class="mt-seat-chip">电脑</span>' : ''}
                  ${player && !player.connected && !player.isBot ? '<span class="mt-offline-tag">离线</span>' : ''}
                </div>
                <div class="mt-seat-tags">
                  ${seatRoleBadge}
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

      // Bind card interactions
      this.refs.tableGrid.querySelectorAll('.mt-evidence-card').forEach((cardEl) => {
        const activate = (e) => {
          const cardObj = { id: cardEl.dataset.cardId, name: cardEl.dataset.cardName };
          const kind = cardEl.dataset.cardKind;
          const ownerId = cardEl.dataset.playerId;
          const ownerName = cardEl.dataset.ownerName;

          if (e.target?.closest?.('.mt-card-zoom-btn')) {
            e.stopPropagation();
            this.openZoomModal(cardObj, kind, ownerName);
            return;
          }

          // Killer truth selection (only own cards during TRUTH)
          if (isKillerTruthPick && ownerId === state.me?.id) {
            if (kind === 'weapon') this.truthWeaponId = cardObj.id;
            else this.truthClueId = cardObj.id;
            SFX.voteCast();
            this.render(this.host.getState());
            return;
          }

          // Investigator accusation selection
          if (isAccusePick) {
            if (this.accuseSuspectId !== ownerId) {
              this.accuseSuspectId = ownerId;
              this.accuseWeaponId = null;
              this.accuseClueId = null;
            }
            if (kind === 'weapon') this.accuseWeaponId = cardObj.id;
            else this.accuseClueId = cardObj.id;
            SFX.voteCast();
            this.render(this.host.getState());
            return;
          }

          // Default: enlarge card for clear reading
          this.openZoomModal(cardObj, kind, ownerName);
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
        this.refs.idFront.innerHTML = `
          <div class="mt-id-spectator">观战席位 · 仅可浏览公开桌面</div>
        `;
        return;
      }

      this.refs.idCardBtn.disabled = false;
      const meta = Art.ROLE_META[self.role] || Art.ROLE_META.investigator;
      const killerPlayer = self.killerId ? this.findPlayer(state, self.killerId) : null;
      const weaponName = self.truth?.weaponId ? this.findCardName(mt, self.truth.weaponId) : '';
      const clueName = self.truth?.clueId ? this.findCardName(mt, self.truth.clueId) : '';

      let intelHtml = '';
      if (self.killerId && killerPlayer) {
        intelHtml += `<div class="mt-id-intel-line"><strong>凶手：</strong>${UI.escapeHtml(killerPlayer.nickname)}</div>`;
      }
      if (weaponName && clueName) {
        intelHtml += `<div class="mt-id-intel-line"><strong>真相：</strong>${UI.escapeHtml(weaponName)} ＋ ${UI.escapeHtml(clueName)}</div>`;
      } else if (self.role === 'witness') {
        intelHtml += `<div class="mt-id-intel-line">凶器与线索未知，切勿暴露自己</div>`;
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
        <p class="mt-id-rule">${meta.summary}</p>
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

      // 1. TRUTH phase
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
                <p>当前提交进度：${mt.submittedCount || 0} / 1。你可以先翻开左下角卷宗查看自己的身份。</p>
              </div>
            </div>
          `;
        }
        return;
      }

      // 2. HINT / REVISE phase
      if (phase === 'HINT' || phase === 'REVISE') {
        const isCoroner = self.role === 'coroner';
        const nextBoard = (mt.boards || []).find((b) => b.optionIndex === null);
        panel.innerHTML = `
          <div class="mt-panel-notice ${isCoroner ? 'is-coroner-turn' : ''}">
            ${Art.renderUiIcon('seal', 'mt-panel-svg')}
            <div>
              <strong>${
                isCoroner
                  ? phase === 'HINT'
                    ? `请点击上方「${nextBoard ? nextBoard.name : ''}」场景板盖下蜡印`
                    : `可点击上方任意未修改场景板更换蜡印（剩余 ${Math.max(
                        0,
                        (mt.revisionLimit || 0) - (mt.changedBoardIds || []).length
                      )} 块）`
                  : phase === 'HINT'
                    ? '验尸官正在逐一勘验 6 块场景板…'
                    : '验尸官正在根据讨论情况补充修改场景板提示…'
              }</strong>
              <p>${
                isCoroner
                  ? '可随时翻开左下角身份卷宗核对真相；请勿语音或打字提示。'
                  : '仔细观察蜡印落下的位置与变化，它们是破案的唯一线索。'
              }</p>
            </div>
          </div>
        `;
        return;
      }

      // 3. DISCUSS phase
      if (phase === 'DISCUSS') {
        if (self.role === 'coroner') {
          panel.innerHTML = `
            <div class="mt-panel-notice is-coroner-mute">
              ${Art.renderUiIcon('mute', 'mt-panel-svg')}
              <div>
                <strong>验尸官静默旁听中</strong>
                <p>讨论阶段你不能发言、指控或发送快捷短语；讨论结束后可修改场景板蜡印追加提示。</p>
              </div>
            </div>
          `;
          return;
        }

        const suspect = this.accuseSuspectId ? this.findPlayer(state, this.accuseSuspectId) : null;
        const wName = this.accuseWeaponId ? this.findCardName(mt, this.accuseWeaponId) : '待选';
        const cName = this.accuseClueId ? this.findCardName(mt, this.accuseClueId) : '待选';
        const accuseReady = Boolean(
          this.accuseSuspectId && this.accuseWeaponId && this.accuseClueId && !this.isBusy
        );

        const accuseControlsHtml = self.canAccuse
          ? this.accuseMode
            ? `
              <div class="mt-accuse-builder">
                <div class="mt-accuse-steps">
                  <span class="mt-step-chip ${suspect ? 'is-done' : 'is-active'}">1. 嫌疑人：${UI.escapeHtml(suspect?.nickname || '点选证物')}</span>
                  <span class="mt-step-chip ${this.accuseWeaponId ? 'is-done' : ''}">2. 凶器：${UI.escapeHtml(wName)}</span>
                  <span class="mt-step-chip ${this.accuseClueId ? 'is-done' : ''}">3. 线索：${UI.escapeHtml(cName)}</span>
                </div>
                <div class="mt-accuse-btns">
                  <button type="button" class="mt-btn mt-btn-ghost mt-btn-sm" id="mt-btn-accuse-cancel">取消</button>
                  <button type="button" class="mt-btn mt-btn-crimson mt-btn-sm" id="mt-btn-accuse-submit" ${accuseReady ? '' : 'disabled'}>
                    ${Art.renderUiIcon('gavel', 'mt-btn-svg')}
                    <span>确认正式指控</span>
                  </button>
                </div>
              </div>
            `
            : `
              <div class="mt-accuse-ready-bar">
                <button type="button" class="mt-btn mt-btn-crimson" id="mt-btn-accuse-start">
                  ${Art.renderUiIcon('gavel', 'mt-btn-svg')}
                  <span>发起正式指控（剩 1 次）</span>
                </button>
              </div>
            `
          : `
            <div class="mt-accuse-spent-badge">
              ${Art.renderUiIcon('cross', 'mt-inline-svg')}
              <span>${self.accused ? '正式指控资格已用完（仍可讨论）' : '本身份不可发起正式指控'}</span>
            </div>
          `;

        const phrasesHtml = (mt.phrases || [])
          .map(
            (text, idx) => `
              <button type="button" class="mt-phrase-btn" data-phrase-idx="${idx}">
                ${Art.renderUiIcon('speech', 'mt-phrase-svg')}
                <span>${UI.escapeHtml(text)}</span>
              </button>
            `
          )
          .join('');

        panel.innerHTML = `
          <div class="mt-discuss-dock">
            <div class="mt-discuss-top">${accuseControlsHtml}</div>
            <div class="mt-phrases-strip" aria-label="讨论快捷短语">${phrasesHtml}</div>
          </div>
        `;

        panel.querySelector('#mt-btn-accuse-start')?.addEventListener('click', () => {
          this.accuseMode = true;
          this.accuseSuspectId = null;
          this.accuseWeaponId = null;
          this.accuseClueId = null;
          this.render(this.host.getState());
        });
        panel.querySelector('#mt-btn-accuse-cancel')?.addEventListener('click', () => {
          this.accuseMode = false;
          this.accuseSuspectId = null;
          this.accuseWeaponId = null;
          this.accuseClueId = null;
          this.render(this.host.getState());
        });
        panel.querySelector('#mt-btn-accuse-submit')?.addEventListener('click', () => {
          this.submitAccuse(mt.turnId);
        });
        panel.querySelectorAll('.mt-phrase-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            this.submitDiscussPhrase(mt.turnId, Number(btn.dataset.phraseIdx));
          });
        });
        return;
      }

      // 4. WITNESS counter-attack phase
      if (phase === 'WITNESS') {
        if (self.role === 'killer') {
          const candidates = (mt.table || []).filter((e) => e.playerId !== state.me?.id);
          panel.innerHTML = `
            <div class="mt-witness-dock">
              <div class="mt-witness-head">
                <strong>案情已被调查员识破！指认谁是「目击者」即可翻盘：</strong>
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
              SFX.voteCast();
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
                <p>如果凶手猜中谁是目击者，暗影阵营将反败为胜！</p>
              </div>
            </div>
          `;
        }
        return;
      }

      // 5. GAME_OVER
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
        SFX.waxSeal();
      }
      this.render(this.host.getState());
    },

    async submitMarkBoard(turnId, boardId, optionIndex) {
      if (this.isBusy) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('mark_board', {
        turnId,
        boardId,
        optionIndex
      });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '放置指示物失败', 'danger');
      }
      this.render(this.host.getState());
    },

    async submitFinishRevision(turnId) {
      if (this.isBusy) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('finish_revision', { turnId });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '结束修改失败', 'danger');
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
        this.accuseMode = false;
        this.accuseSuspectId = null;
        this.accuseWeaponId = null;
        this.accuseClueId = null;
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
        witness_found: '案情虽已识破，但凶手在最后关头精准指认了目击者，暗影阵营绝地翻盘！',
        witness_missed: '调查员成功破案，凶手未能找出目击者，真相阵营守住胜局！',
        exhausted: '所有调查员的指控次数均已耗尽，凶手成功逍遥法外！',
        time_up: '三轮讨论耗尽仍无人破案，凶手在午夜钟声中全身而退！'
      };

      const killerPlayer = reveal?.killerId ? this.findPlayer(state, reveal.killerId) : null;
      const weaponId = reveal?.truth?.weaponId || '';
      const clueId = reveal?.truth?.clueId || '';
      const weaponName = this.findCardName(mt, weaponId);
      const clueName = this.findCardName(mt, clueId);

      let witnessHtml = '';
      if (reveal?.witnessGuess) {
        const guessedPlayer = this.findPlayer(state, reveal.witnessGuess);
        const realWitnessId = Object.keys(reveal.roles || {}).find((pid) => reveal.roles[pid] === 'witness');
        const realWitness = realWitnessId ? this.findPlayer(state, realWitnessId) : null;
        const hit = reveal.reason === 'witness_found';
        witnessHtml = `
          <div class="mt-reveal-witness-box ${hit ? 'is-hit' : 'is-miss'}">
            <div class="mt-reveal-witness-title">
              ${Art.renderUiIcon('eye', 'mt-inline-svg')}
              <span>目击者翻盘环节 · ${hit ? '指认命中！凶手反胜' : '指认落空！调查员获胜'}</span>
            </div>
            <div class="mt-reveal-witness-detail">
              凶手指认了 <strong>${UI.escapeHtml(guessedPlayer?.nickname || '未知')}</strong>；
              真正目击者为 <strong>${UI.escapeHtml(realWitness?.nickname || '未知')}</strong>。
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
