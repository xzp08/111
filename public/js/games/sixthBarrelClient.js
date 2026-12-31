(() => {
  const UI = window.PlatformUI;
  const SFX = window.PlatformSFX;
  const Art = window.SixthBarrelArt;

  const SERIES_LIMIT = 66;

  window.GameClients = window.GameClients || {};

  window.GameClients.sixth_barrel = {
    id: 'sixth_barrel',
    guideTabLabel: '🛢️ 罚分图鉴',
    phrases: [
      { label: '😱 千万别是第六桶！', text: '千万别是第六桶！' },
      { label: '😈 这排谁来接盘？', text: '这排谁来接盘？' },
      { label: '🤯 55 号诅咒桶来了！', text: '55 号诅咒桶来了！' },
      { label: '🍻 稳住，分最低才赢！', text: '稳住，分最低才赢！' }
    ],

    init(host) {
      this.host = host;
      this.fxTimers = UI.createEffectTimers();
      this.root = document.getElementById('barrel-game-root');
      this.gameAliveBadge = document.getElementById('game-alive-badge');
      this.topCountdownPill = document.getElementById('top-countdown-pill');
      this.cardGuideList = document.getElementById('card-guide-list');

      this.visible = false;
      this.shellMounted = false;
      this.guideRendered = false;
      this.refs = null;

      // Local selection state (never leaked until confirm)
      this.selectedCard = null;
      this.isSubmitting = false;
      this.isChoosingRow = false;

      // State-diff tracking for reconnect-safe FX & audio
      this.hasSeenState = false;
      this.lastTurnId = null;
      this.lastDealNumber = 0;
      this.lastPhase = null;
      this.lastPlacementsLen = 0;
      this.lastRowsSnapshot = [];
      this.lastJustPlaced = null; // { rowIndex, card, untilTs }
      this.lastDangerRowsKey = '';

      // Countdown ticker
      this.countdownInterval = null;
      this.deadlineAt = null;
      this.countdownTotalMs = 30000;
      this.lastTickSec = null;

      // Emotes inside cellar hand dock
      this.boundEmotes = false;
    },

    setVisible(visible) {
      this.visible = Boolean(visible);
      if (this.root) this.root.classList.toggle('hidden', !visible);
      if (!visible) {
        this.stopCountdown();
        this.hideOverlays();
      } else if (this.topCountdownPill) {
        this.topCountdownPill.classList.add('hidden');
      }
    },

    hideOverlays() {
      this.fxTimers.clear();
      this.root?.classList.remove('is-cellar-shake');
      this.refs?.fxLayer?.replaceChildren();
    },

    resetRoomTracking() {
      this.stopCountdown();
      this.hideOverlays();
      this.shellMounted = false;
      this.refs = null;
      this.selectedCard = null;
      this.isSubmitting = false;
      this.isChoosingRow = false;
      this.hasSeenState = false;
      this.lastTurnId = null;
      this.lastDealNumber = 0;
      this.lastPhase = null;
      this.lastPlacementsLen = 0;
      this.lastRowsSnapshot = [];
      this.lastJustPlaced = null;
      this.lastDangerRowsKey = '';
      this.deadlineAt = null;
      this.lastTickSec = null;
      if (this.root) this.root.innerHTML = '';
    },

    renderGuide() {
      if (!this.cardGuideList) return;
      if (this.guideRendered && this.cardGuideList.dataset.game === 'sixth_barrel') return;
      this.cardGuideList.dataset.game = 'sixth_barrel';
      this.guideRendered = true;

      const samples = [
        { num: 55, pts: 7, rule: '唯一 55 号 · 诅咒酒王（最高罚分！）' },
        { num: 33, pts: 5, rule: '11 的倍数（11、22、33…99，不含 55）' },
        { num: 40, pts: 3, rule: '整十数（10、20、30…100）' },
        { num: 25, pts: 2, rule: '个位为 5 的数（5、15、25…95，不含 55）' },
        { num: 17, pts: 1, rule: '其余普通橡木桶（1 罚分）' }
      ];

      this.cardGuideList.innerHTML = `
        <div class="sb-guide-wrap">
          <div class="sb-guide-intro">
            <strong>🛢️ 第六桶核心铁律：</strong>
            每人 10 张牌，每轮秘密出 1 张同时亮牌，按数字<strong>从小到大</strong>接在「比它小且最接近」的排尾。
            放入<strong>第 6 张</strong>时吃掉前 5 张计罚分；若牌比四排尾牌都小，则自选一排吃下！<strong>罚分越低越稳赢</strong>。
          </div>
          ${samples
            .map(
              (s) => `
            <div class="sb-guide-item">
              <div class="sb-guide-mini">${Art.renderBarrelCardHtml(s.num, { size: 'xs' })}</div>
              <div class="sb-guide-info">
                <div class="sb-guide-title">💧 ${s.pts} 罚分 · ${Art.getPenaltyTier(s.pts).label}</div>
                <div class="sb-guide-desc">${s.rule}</div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    },

    mountShell() {
      if (!this.root || this.shellMounted) return;
      this.shellMounted = true;
      this.root.innerHTML = `
        <div class="sb-cellar-bg" aria-hidden="true">
          <div class="sb-arch sb-arch-1"></div>
          <div class="sb-arch sb-arch-2"></div>
          <div class="sb-arch sb-arch-3"></div>
          <div class="sb-torch sb-torch-l"></div>
          <div class="sb-torch sb-torch-r"></div>
        </div>

        <header class="sb-top-hud">
          <div class="sb-hud-left">
            <span id="sb-deal-badge" class="sb-pill sb-pill-deal">第 1 副 · 第 1/10 轮</span>
            <span id="sb-mode-badge" class="sb-pill sb-pill-mode">单局</span>
          </div>
          <div id="sb-phase-banner" class="sb-phase-banner">准备开始…</div>
          <div id="sb-timer-box" class="sb-timer-box hidden">
            <span id="sb-timer-text" class="sb-timer-text">30s</span>
            <div class="sb-timer-track"><div id="sb-timer-fill" class="sb-timer-fill"></div></div>
          </div>
        </header>

        <section id="sb-players-strip" class="sb-players-strip" aria-label="玩家积分与座位"></section>

        <div id="sb-cellar-stage" class="sb-cellar-stage">
          <section id="sb-reveal-stage" class="sb-reveal-stage hidden" aria-label="本轮亮牌队列"></section>
          <section id="sb-racks-grid" class="sb-racks-grid" aria-label="四排酒桶架"></section>
          <div id="sb-deal-end-overlay" class="sb-deal-end-overlay hidden"></div>
          <div id="sb-fx-layer" class="sb-fx-layer" aria-hidden="true"></div>
        </div>

        <section id="sb-hand-dock" class="sb-hand-dock" aria-label="我的手牌">
          <div class="sb-hand-toolbar">
            <div class="sb-hand-meta">
              <span id="sb-hand-count" class="sb-hand-count">手牌 0 张</span>
              <span id="sb-hand-status" class="sb-hand-status">请选择 1 张酒桶牌</span>
            </div>
            <div class="sb-hand-actions">
              <div class="sb-quick-emotes" aria-label="快捷表情">
                <button type="button" class="sb-emote-btn" data-sb-emote="😂" title="大笑">😂</button>
                <button type="button" class="sb-emote-btn" data-sb-emote="😱" title="惊恐">😱</button>
                <button type="button" class="sb-emote-btn" data-sb-emote="🛢️" title="酒桶">🛢️</button>
                <button type="button" class="sb-emote-btn" data-sb-emote="👍" title="赞">👍</button>
              </div>
              <button id="sb-btn-confirm" type="button" class="sb-btn-confirm" disabled>🔒 请先点选卡牌</button>
            </div>
          </div>
          <div id="sb-hand-fan" class="sb-hand-fan"></div>
        </section>
      `;

      this.refs = {
        dealBadge: this.root.querySelector('#sb-deal-badge'),
        modeBadge: this.root.querySelector('#sb-mode-badge'),
        phaseBanner: this.root.querySelector('#sb-phase-banner'),
        timerBox: this.root.querySelector('#sb-timer-box'),
        timerText: this.root.querySelector('#sb-timer-text'),
        timerFill: this.root.querySelector('#sb-timer-fill'),
        playersStrip: this.root.querySelector('#sb-players-strip'),
        cellarStage: this.root.querySelector('#sb-cellar-stage'),
        revealStage: this.root.querySelector('#sb-reveal-stage'),
        racksGrid: this.root.querySelector('#sb-racks-grid'),
        dealEndOverlay: this.root.querySelector('#sb-deal-end-overlay'),
        fxLayer: this.root.querySelector('#sb-fx-layer'),
        handDock: this.root.querySelector('#sb-hand-dock'),
        handCount: this.root.querySelector('#sb-hand-count'),
        handStatus: this.root.querySelector('#sb-hand-status'),
        btnConfirm: this.root.querySelector('#sb-btn-confirm'),
        handFan: this.root.querySelector('#sb-hand-fan')
      };

      // Delegated hand card selection & double-click confirm
      this.refs.handFan.addEventListener('click', (e) => {
        const cardEl = e.target.closest('[data-sb-card]');
        if (!cardEl || cardEl.classList.contains('is-disabled')) return;
        const cardNum = Number(cardEl.dataset.sbCard);
        if (!Number.isInteger(cardNum)) return;
        const st = this.host.getState();
        if (!st || st.phase !== 'SELECT' || st.sixthBarrel?.myCard != null) return;
        this.selectedCard = this.selectedCard === cardNum ? null : cardNum;
        SFX.cardFlipCrisp?.();
        this.renderHand(st);
      });

      this.refs.handFan.addEventListener('dblclick', (e) => {
        const cardEl = e.target.closest('[data-sb-card]');
        if (!cardEl || cardEl.classList.contains('is-disabled')) return;
        const cardNum = Number(cardEl.dataset.sbCard);
        if (!Number.isInteger(cardNum)) return;
        const st = this.host.getState();
        if (!st || st.phase !== 'SELECT' || st.sixthBarrel?.myCard != null) return;
        this.selectedCard = cardNum;
        this.submitSelectedCard();
      });

      // Confirm button
      this.refs.btnConfirm.addEventListener('click', () => {
        this.submitSelectedCard();
      });

      // Delegated rack click during CHOOSE_ROW
      this.refs.racksGrid.addEventListener('click', (e) => {
        const rowEl = e.target.closest('[data-sb-choose-row]');
        if (!rowEl) return;
        const rowIndex = Number(rowEl.dataset.sbChooseRow);
        if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex > 3) return;
        this.chooseRow(rowIndex);
      });

      // Quick emotes inside cellar dock
      this.root.querySelectorAll('[data-sb-emote]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const emoji = btn.dataset.sbEmote;
          if (!emoji) return;
          const res = await this.host.emitAsync('send_emote', { emoji });
          if (!res.ok) UI.showToast(res.error || '发送失败', 'warn', 1800);
        });
      });
    },

    async submitSelectedCard() {
      const st = this.host.getState();
      const sb = st?.sixthBarrel;
      if (!st || !sb || st.phase !== 'SELECT' || sb.myCard != null) return;
      if (this.selectedCard == null || this.isSubmitting) return;
      const card = this.selectedCard;
      this.isSubmitting = true;
      this.renderHand(st);
      const res = await this.host.emitGameAction('submit_card', {
        turnId: sb.turnId,
        card
      });
      this.isSubmitting = false;
      if (!res.ok) {
        UI.showToast(res.error || '出牌失败', 'danger', 2200);
        this.renderHand(this.host.getState() || st);
      } else {
        SFX.playCard();
      }
    },

    async chooseRow(rowIndex) {
      const st = this.host.getState();
      const sb = st?.sixthBarrel;
      if (!st || !sb || st.phase !== 'CHOOSE_ROW') return;
      if (st.currentPlayerId !== st.me?.id || this.isChoosingRow) return;
      this.isChoosingRow = true;
      const res = await this.host.emitGameAction('choose_row', {
        turnId: sb.turnId,
        rowIndex
      });
      this.isChoosingRow = false;
      if (!res.ok) {
        UI.showToast(res.error || '选排失败', 'danger', 2200);
      }
    },

    startCountdown(deadlineAt, phase) {
      this.deadlineAt = typeof deadlineAt === 'number' ? deadlineAt : null;
      this.countdownTotalMs =
        phase === 'CHOOSE_ROW' ? 15000 : phase === 'DEAL_END' ? 3000 : 30000;
      this.updateCountdownUi();
      if (!this.countdownInterval) {
        this.countdownInterval = setInterval(() => this.updateCountdownUi(), 120);
      }
    },

    stopCountdown() {
      if (this.countdownInterval) {
        clearInterval(this.countdownInterval);
        this.countdownInterval = null;
      }
      this.deadlineAt = null;
      this.lastTickSec = null;
    },

    updateCountdownUi() {
      if (!this.refs) return;
      const st = this.host?.getState?.();
      const phase = st?.phase;
      const showTimer =
        this.visible &&
        this.deadlineAt != null &&
        (phase === 'SELECT' || phase === 'CHOOSE_ROW' || phase === 'DEAL_END');
      this.refs.timerBox.classList.toggle('hidden', !showTimer);
      if (!showTimer) return;

      const now = Date.now() + (this.host?.getClockOffset?.() || 0);
      const remainMs = Math.max(0, this.deadlineAt - now);
      const remainSec = Math.ceil(remainMs / 1000);
      const pct = Math.max(0, Math.min(100, (remainMs / this.countdownTotalMs) * 100));
      const isUrgent = phase === 'CHOOSE_ROW' ? remainSec <= 5 : remainSec <= 10;

      this.refs.timerText.textContent = `${remainSec}s`;
      this.refs.timerFill.style.width = `${pct}%`;
      this.refs.timerBox.classList.toggle('is-urgent', isUrgent && remainSec > 0);

      if (isUrgent && remainSec > 0 && remainSec !== this.lastTickSec && phase !== 'DEAL_END') {
        this.lastTickSec = remainSec;
        SFX.tick(remainSec <= 3);
      }
    },

    triggerCellarShake(heavy = false) {
      if (!this.root) return;
      this.root.classList.remove('is-cellar-shake', 'is-cellar-shake-heavy');
      void this.root.offsetWidth;
      this.root.classList.add(heavy ? 'is-cellar-shake-heavy' : 'is-cellar-shake');
      this.fxTimers.after(() => {
        this.root?.classList.remove('is-cellar-shake', 'is-cellar-shake-heavy');
      }, heavy ? 480 : 320);
    },

    spawnFloatingPenalty(targetEl, points, extraText = '') {
      if (!this.refs?.fxLayer || !this.refs?.cellarStage || !targetEl) return;
      const stageRect = this.refs.cellarStage.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      if (!stageRect.width || !targetRect.width) return;

      const x = targetRect.left - stageRect.left + targetRect.width * 0.5;
      const y = targetRect.top - stageRect.top + targetRect.height * 0.35;

      const pop = document.createElement('div');
      pop.className = 'sb-penalty-float';
      pop.style.left = `${x}px`;
      pop.style.top = `${y}px`;
      pop.innerHTML = `<span class="sb-pf-pts">+${points} 罚分</span>${
        extraText ? `<span class="sb-pf-sub">${UI.escapeHtml(extraText)}</span>` : ''
      }`;
      this.refs.fxLayer.appendChild(pop);
      this.fxTimers.after(() => pop.remove(), 1450);
    },

    spawnSeatPenaltyPopup(playerId, points) {
      const seatEl = this.refs?.playersStrip?.querySelector(`[data-player-id="${playerId}"]`);
      if (!seatEl) return;
      seatEl.classList.remove('is-penalty-hit');
      void seatEl.offsetWidth;
      seatEl.classList.add('is-penalty-hit');
      const pop = document.createElement('div');
      pop.className = 'sb-seat-penalty-pop';
      pop.textContent = `+${points} 罚分`;
      seatEl.appendChild(pop);
      this.fxTimers.after(() => {
        pop.remove();
        seatEl.classList.remove('is-penalty-hit');
      }, 1500);
    },

    playFlightAndTumbleFx(placement, state) {
      if (!this.refs?.fxLayer || !this.refs?.cellarStage) return;
      const stageRect = this.refs.cellarStage.getBoundingClientRect();
      if (!stageRect.width) return;

      const rowEl = this.refs.racksGrid.querySelector(`[data-sb-row="${placement.rowIndex}"]`);
      const slotsEl = rowEl?.querySelector('.sb-rack-slots');
      const revealEl = this.refs.revealStage.querySelector(`[data-sb-reveal-card="${placement.card}"]`);

      // 1. Flight animation from revealed stage tile to target row slot
      if (rowEl && slotsEl) {
        const targetCards = slotsEl.querySelectorAll('.sb-slot-cell');
        const rowLenNow = (state.sixthBarrel?.rows?.[placement.rowIndex] || []).length;
        const destSlotIdx = placement.taken.length > 0 ? 0 : Math.max(0, Math.min(4, rowLenNow - 1));
        const destEl = targetCards[destSlotIdx] || slotsEl;

        const destRect = destEl.getBoundingClientRect();
        const startRect = revealEl
          ? revealEl.getBoundingClientRect()
          : {
              left: stageRect.left + stageRect.width * 0.5 - 32,
              top: stageRect.top + 16,
              width: 64,
              height: 82
            };

        const flyer = document.createElement('div');
        flyer.className = 'sb-flying-barrel';
        flyer.innerHTML = Art.renderBarrelCardHtml(placement.card, { size: 'sm' });
        const sx = startRect.left - stageRect.left + startRect.width * 0.5 - 30;
        const sy = startRect.top - stageRect.top + startRect.height * 0.5 - 38;
        const dx = destRect.left - stageRect.left + destRect.width * 0.5 - 30;
        const dy = destRect.top - stageRect.top + destRect.height * 0.5 - 38;
        flyer.style.setProperty('--sx', `${sx}px`);
        flyer.style.setProperty('--sy', `${sy}px`);
        flyer.style.setProperty('--dx', `${dx}px`);
        flyer.style.setProperty('--dy', `${dy}px`);
        this.refs.fxLayer.appendChild(flyer);
        this.fxTimers.after(() => flyer.remove(), 460);
      }

      // 2. If a row was taken (6th barrel / forced choice / timeout), tumble all taken barrels off the rack!
      if (placement.taken && placement.taken.length > 0 && rowEl) {
        const owner = (state.players || []).find((p) => p.id === placement.playerId);
        const ownerName = owner ? owner.nickname : '玩家';
        const rowRect = rowEl.getBoundingClientRect();
        const slotsRect = (slotsEl || rowEl).getBoundingClientRect();

        placement.taken.forEach((takenCard, idx) => {
          const tumbler = document.createElement('div');
          tumbler.className = 'sb-tumbling-barrel';
          tumbler.innerHTML = Art.renderBarrelCardHtml(takenCard, { size: 'sm' });
          const startX =
            slotsRect.left -
            stageRect.left +
            (slotsRect.width / 6) * idx +
            6;
          const startY = rowRect.top - stageRect.top + 6;
          const driftX = 85 + idx * 38 + (idx % 2 === 0 ? 18 : -12);
          const driftY = 72 + idx * 14;
          const spin = 210 + idx * 65;
          tumbler.style.left = `${startX}px`;
          tumbler.style.top = `${startY}px`;
          tumbler.style.setProperty('--tx', `${driftX}px`);
          tumbler.style.setProperty('--ty', `${driftY}px`);
          tumbler.style.setProperty('--rot', `${spin}deg`);
          tumbler.style.animationDelay = `${idx * 48}ms`;
          this.refs.fxLayer.appendChild(tumbler);
          this.fxTimers.after(() => tumbler.remove(), 1250 + idx * 50);
        });

        const reasonTag =
          placement.kind === 'sixth'
            ? `${ownerName} 触发第 6 桶吃排！`
            : `${ownerName} 吃下第 ${placement.rowIndex + 1} 排`;
        this.spawnFloatingPenalty(rowEl, placement.points, reasonTag);
        this.spawnSeatPenaltyPopup(placement.playerId, placement.points);
        this.triggerCellarShake(true);
        SFX.barrelTumble?.();
        SFX.drawCard();
      } else {
        this.triggerCellarShake(false);
        SFX.barrelThud?.();
        SFX.playCard();
      }
    },

    processStateDiffs(state) {
      const sb = state.sixthBarrel;
      if (!sb) return;

      // Reconnect / initial snapshot mount: hydrate tracking silently without replaying historical FX/audio
      if (!this.hasSeenState) {
        this.hasSeenState = true;
        this.lastDealNumber = sb.dealNumber || 0;
        this.lastTurnId = sb.turnId || null;
        this.lastPhase = state.phase;
        this.lastPlacementsLen = (sb.placements || []).length;
        this.lastRowsSnapshot = (sb.rows || []).map((r) => [...r]);
        this.lastDangerRowsKey = (sb.rows || []).map((r) => (r.length >= 5 ? '1' : '0')).join('');
        return;
      }

      // New deal started -> clear hand selection & play deal SFX
      if (sb.dealNumber !== this.lastDealNumber) {
        this.lastDealNumber = sb.dealNumber;
        this.selectedCard = null;
        this.lastPlacementsLen = 0;
        if (sb.dealNumber > 0) SFX.deal();
      }

      // New turn started -> clear local selection
      if (sb.turnId !== this.lastTurnId) {
        this.lastTurnId = sb.turnId;
        this.selectedCard = null;
        this.lastPlacementsLen = 0;
      }

      // Entered REVEAL -> crisp card reveal SFX
      if (state.phase === 'REVEAL' && this.lastPhase !== 'REVEAL') {
        SFX.cardFlip();
      }

      // Entered CHOOSE_ROW for me -> alert warn + subtle vibrate
      if (
        state.phase === 'CHOOSE_ROW' &&
        this.lastPhase !== 'CHOOSE_ROW' &&
        state.currentPlayerId === state.me?.id
      ) {
        SFX.alertWarn();
        if (navigator.vibrate) {
          try { navigator.vibrate([120, 60, 120]); } catch (_) {}
        }
      }

      // New placements resolved -> animate flight, barrel landing thud, and row-take tumble!
      const placements = sb.placements || [];
      if (placements.length > this.lastPlacementsLen) {
        const latest = placements[placements.length - 1];
        this.lastJustPlaced = {
          rowIndex: latest.rowIndex,
          card: latest.card,
          untilTs: Date.now() + 650
        };
        // Trigger after DOM paints the updated racks
        this._pendingPlacementFx = latest;
      }

      // Newly reached 5-card danger rack -> subtle wooden creak sound
      const dangerKey = (sb.rows || []).map((r) => (r.length >= 5 ? '1' : '0')).join('');
      if (dangerKey !== this.lastDangerRowsKey) {
        for (let i = 0; i < 4; i++) {
          if (dangerKey[i] === '1' && this.lastDangerRowsKey[i] !== '1') {
            SFX.barrelCreak?.();
            break;
          }
        }
        this.lastDangerRowsKey = dangerKey;
      }

      this.lastPhase = state.phase;
      this.lastPlacementsLen = placements.length;
      this.lastRowsSnapshot = (sb.rows || []).map((r) => [...r]);
    },

    renderPlayersStrip(state) {
      const sb = state.sixthBarrel;
      const seated = (state.players || []).filter((p) => !p.spectator);
      const standingsById = new Map((sb.standings || []).map((s) => [s.playerId, s]));
      const isSeries = state.settings?.mode === 'series';
      const isSelect = state.phase === 'SELECT';
      const isChoose = state.phase === 'CHOOSE_ROW';
      const meId = state.me?.id;

      // CRITICAL: During SELECT, every seat has 100% uniform styling — zero per-seat submitted status!
      this.refs.playersStrip.innerHTML = seated
        .map((p, idx) => {
          const score = standingsById.get(p.id) || { totalPoints: 0, dealPoints: 0, rank: 1 };
          const isMe = p.id === meId;
          const isChooser = isChoose && state.currentPlayerId === p.id;
          const pct66 = isSeries ? Math.min(100, Math.round((score.totalPoints / SERIES_LIMIT) * 100)) : 0;
          const over66 = isSeries && score.totalPoints >= SERIES_LIMIT;

          // Keep classes uniform during SELECT (no is-submitted / no dimming!)
          const seatClasses = [
            'sb-seat-pill',
            isChooser ? 'is-choosing' : '',
            !isSelect && !p.connected && !p.isBot ? 'is-offline' : ''
          ]
            .filter(Boolean)
            .join(' ');

          return `
            <div class="${seatClasses}" data-player-id="${p.id}">
              <div class="sb-seat-avatar">${UI.renderAvatar(p, { isMe, prefix: 'sb' + idx })}</div>
              <div class="sb-seat-info">
                <div class="sb-seat-name-row">
                  <span class="sb-seat-name">${UI.escapeHtml(p.nickname)}</span>
                  ${isMe ? '<span class="sb-tag-me">我</span>' : ''}
                  ${UI.isBotTakeover(p) ? '<span class="sb-tag-bot">电脑接管</span>' : p.isBot ? '<span class="sb-tag-bot">AI</span>' : ''}
                  ${isChooser ? '<span class="sb-tag-choosing">选排中</span>' : ''}
                </div>
                <div class="sb-seat-score-row">
                  <span class="sb-seat-pts${over66 ? ' is-over' : ''}">💧 ${score.totalPoints} 分</span>
                  ${
                    isSeries
                      ? `<span class="sb-seat-66-track" title="66 分连赛终点线"><span class="sb-seat-66-fill${
                          over66 ? ' is-over' : ''
                        }" style="width:${pct66}%"></span></span><span class="sb-seat-66-cap">/66</span>`
                      : ''
                  }
                </div>
              </div>
            </div>
          `;
        })
        .join('');
    },

    renderRevealStage(state) {
      const sb = state.sixthBarrel;
      const showReveal =
        (state.phase === 'REVEAL' || state.phase === 'RESOLVE' || state.phase === 'CHOOSE_ROW') &&
        (sb.revealed || []).length > 0;

      this.refs.revealStage.classList.toggle('hidden', !showReveal);
      if (!showReveal) {
        this.refs.revealStage.innerHTML = '';
        return;
      }

      const playersById = new Map((state.players || []).map((p) => [p.id, p]));
      const placements = sb.placements || [];
      const placedCount = placements.length;
      const isRevealPhase = state.phase === 'REVEAL';

      const headerText = isRevealPhase
        ? '📣 全员亮牌 · 按牌号从小到大结算'
        : state.phase === 'CHOOSE_ROW'
          ? `⚠️ 等待选排（第 ${placedCount + 1}/${sb.revealed.length} 张）`
          : `🛢️ 逐张入排中（已落位 ${placedCount}/${sb.revealed.length}）`;

      this.refs.revealStage.innerHTML = `
        <div class="sb-reveal-header">${headerText}</div>
        <div class="sb-reveal-strip">
          ${sb.revealed
            .map((item, idx) => {
              const p = playersById.get(item.playerId);
              const placement = placements[idx];
              const isResolved = idx < placedCount;
              const isActive =
                !isRevealPhase &&
                ((state.phase === 'CHOOSE_ROW' && idx === placedCount) ||
                  (state.phase === 'RESOLVE' && idx === placedCount - 1));
              const isFlipEnter = isRevealPhase;
              const tileClasses = [
                'sb-reveal-item',
                isResolved ? 'is-resolved' : '',
                isActive ? 'is-active' : '',
                isFlipEnter ? 'is-flip-open' : ''
              ]
                .filter(Boolean)
                .join(' ');
              const badge = placement
                ? placement.taken.length > 0
                  ? `<span class="sb-rev-tag is-ate">吃第${placement.rowIndex + 1}排 +${placement.points}</span>`
                  : `<span class="sb-rev-tag is-ok">→ 第${placement.rowIndex + 1}排</span>`
                : state.phase === 'CHOOSE_ROW' && idx === placedCount
                  ? '<span class="sb-rev-tag is-choose">选排中</span>'
                  : '<span class="sb-rev-tag is-wait">待入排</span>';

              return `
                <div class="${tileClasses}" data-sb-reveal-card="${item.card}">
                  <div class="sb-reveal-owner">${p?.avatar || '👤'} ${UI.escapeHtml(p?.nickname || '玩家')}</div>
                  ${Art.renderBarrelCardHtml(item.card, { size: 'sm' })}
                  ${badge}
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    },

    renderRacks(state) {
      const sb = state.sixthBarrel;
      const rows = sb.rows || [];
      const rowPtsArr = sb.rowPoints || [];
      const isMyChoose = state.phase === 'CHOOSE_ROW' && state.currentPlayerId === state.me?.id;
      const minRowPts = rowPtsArr.length ? Math.min(...rowPtsArr) : 0;
      const now = Date.now();

      this.refs.racksGrid.classList.toggle('is-choose-mode', isMyChoose);

      this.refs.racksGrid.innerHTML = rows
        .map((row, rowIndex) => {
          const count = row.length;
          const tail = row[count - 1];
          const pts = rowPtsArr[rowIndex] ?? 0;
          const isDanger5 = count >= 5;
          const isCheapest = isMyChoose && pts === minRowPts;

          const rowClasses = [
            'sb-rack-row',
            isDanger5 ? 'is-danger-5' : '',
            isMyChoose ? 'is-selectable' : '',
            isCheapest ? 'is-cheapest-hint' : ''
          ]
            .filter(Boolean)
            .join(' ');

          const slotsHtml = [];
          for (let slot = 0; slot < 6; slot++) {
            const card = row[slot];
            if (slot === 5) {
              slotsHtml.push(`
                <div class="sb-slot-cell sb-slot-sixth${isDanger5 ? ' is-armed' : ''}">
                  <span class="sb-sixth-num">6</span>
                  <span class="sb-sixth-lbl">${isDanger5 ? '必吃排!' : '第6桶'}</span>
                </div>
              `);
            } else if (card !== undefined) {
              const isTail = slot === count - 1;
              const justPlaced =
                this.lastJustPlaced &&
                now < this.lastJustPlaced.untilTs &&
                this.lastJustPlaced.rowIndex === rowIndex &&
                this.lastJustPlaced.card === card;
              slotsHtml.push(`
                <div class="sb-slot-cell is-filled${isTail ? ' is-tail-slot' : ''}">
                  ${Art.renderBarrelCardHtml(card, { size: 'rack', isTail, justPlaced })}
                </div>
              `);
            } else {
              slotsHtml.push(`
                <div class="sb-slot-cell is-empty">
                  <span class="sb-slot-idx">${slot + 1}</span>
                </div>
              `);
            }
          }

          return `
            <div class="${rowClasses}" data-sb-row="${rowIndex}" ${
              isMyChoose ? `data-sb-choose-row="${rowIndex}" role="button" tabindex="0"` : ''
            }>
              <div class="sb-rack-meta">
                <div class="sb-rack-title-line">
                  <span class="sb-rack-num">第 ${rowIndex + 1} 排</span>
                  <span class="sb-rack-count${isDanger5 ? ' is-danger' : ''}">${count}/5 桶</span>
                </div>
                <div class="sb-rack-tail-box">
                  <span class="sb-tail-lbl">尾牌</span>
                  <strong class="sb-tail-val">${tail ?? '—'}</strong>
                </div>
                <div class="sb-rack-pts-row">
                  <span class="sb-rack-pts">💧 ${pts} 分</span>
                  ${isDanger5 ? '<span class="sb-danger-badge">⚠️ 满5桶</span>' : ''}
                </div>
              </div>

              <div class="sb-rack-shelf">
                <div class="sb-rack-slots">${slotsHtml.join('')}</div>
                <div class="sb-shelf-plank" aria-hidden="true"></div>
              </div>

              ${
                isMyChoose
                  ? `<div class="sb-choose-cta">
                      <span>👇 吃下此排</span>
                      <strong>+${pts} 罚分</strong>
                      ${isCheapest ? '<em class="sb-cheap-chip">最低罚分</em>' : ''}
                    </div>`
                  : ''
              }
            </div>
          `;
        })
        .join('');
    },

    renderDealEndOverlay(state) {
      const sb = state.sixthBarrel;
      const show = state.phase === 'DEAL_END';
      this.refs.dealEndOverlay.classList.toggle('hidden', !show);
      if (!show) {
        this.refs.dealEndOverlay.innerHTML = '';
        return;
      }
      const isSeries = state.settings?.mode === 'series';
      const list = sb.standings || [];
      this.refs.dealEndOverlay.innerHTML = `
        <div class="sb-deal-end-card">
          <div class="sb-deal-end-title">🛢️ 第 ${sb.dealNumber} 副结算完成</div>
          <div class="sb-deal-end-sub">${
            isSeries ? `66 分连赛：尚未触及 66 分终点线，3 秒后发下一副牌…` : '即将进入最终结算…'
          }</div>
          <div class="sb-deal-end-list">
            ${list
              .map((row) => {
                const pct = Math.min(100, Math.round((row.totalPoints / SERIES_LIMIT) * 100));
                return `
                  <div class="sb-deal-row">
                    <span class="sb-dr-rank">#${row.rank}</span>
                    <span class="sb-dr-name">${UI.escapeHtml(row.name)}</span>
                    <span class="sb-dr-add">本副 +${row.dealPoints}</span>
                    <div class="sb-dr-bar-wrap">
                      <div class="sb-dr-bar-fill" style="width:${pct}%"></div>
                    </div>
                    <strong class="sb-dr-total">${row.totalPoints}${isSeries ? ' / 66' : ' 分'}</strong>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    },

    renderHand(state) {
      const sb = state.sixthBarrel;
      const me = state.me;
      const isSpectator = Boolean(me?.spectator);
      const seatedCount = (state.players || []).filter((p) => !p.spectator).length;
      const hand = sb.myHand || [];
      const lockedCard = sb.myCard;
      const isSelect = state.phase === 'SELECT';

      // Clear invalid selection if card is no longer in hand
      if (this.selectedCard != null && !hand.includes(this.selectedCard)) {
        this.selectedCard = null;
      }

      this.refs.handCount.textContent = isSpectator ? '观战中' : `手牌 ${hand.length} 张`;

      const ico = (name) => (window.PlatformIcons?.inline ? window.PlatformIcons.inline(name) : '');
      if (isSpectator) {
        this.refs.handStatus.textContent =
          isSelect
            ? `秘密出牌中（已提交 ${sb.submittedCount}/${seatedCount} 人）`
            : '正在观看酒窖对局';
        this.refs.btnConfirm.disabled = true;
        this.refs.btnConfirm.innerHTML = `${ico('eye')}观战席`;
        this.refs.handFan.innerHTML = `<div class="sb-spectator-note">${ico('eye')}你当前为观战席，下局自动入座参与酒窖对局</div>`;
        return;
      }

      if (isSelect) {
        if (lockedCard != null) {
          this.refs.handStatus.innerHTML = `${ico('success')}已锁定 #${lockedCard} · 等待其他人（已提交 ${sb.submittedCount}/${seatedCount} 人）`;
          this.refs.btnConfirm.disabled = true;
          this.refs.btnConfirm.classList.add('is-locked');
          this.refs.btnConfirm.innerHTML = `${ico('success')}已提交 #${lockedCard} (${sb.submittedCount}/${seatedCount})`;
        } else if (this.selectedCard != null) {
          const pts = Art.cardPenalty(this.selectedCard);
          this.refs.handStatus.textContent = `已选中 #${this.selectedCard}（${pts} 罚分）· 点确认按钮或双击出牌`;
          this.refs.btnConfirm.disabled = this.isSubmitting;
          this.refs.btnConfirm.classList.remove('is-locked');
          this.refs.btnConfirm.innerHTML = this.isSubmitting
            ? `${ico('hourglass')}提交中…`
            : `${ico('lock')}确认出牌 (#${this.selectedCard})`;
        } else {
          this.refs.handStatus.textContent = `秘密选 1 张牌提交（已提交 ${sb.submittedCount}/${seatedCount} 人）`;
          this.refs.btnConfirm.disabled = true;
          this.refs.btnConfirm.classList.remove('is-locked');
          this.refs.btnConfirm.innerHTML = `${ico('lock')}请先点选卡牌`;
        }
      } else {
        this.refs.btnConfirm.disabled = true;
        this.refs.btnConfirm.classList.remove('is-locked');
        if (state.phase === 'CHOOSE_ROW' && state.currentPlayerId === me?.id) {
          this.refs.handStatus.innerHTML = `${ico('warn')}请在上方四排酒桶架中选择一排吃下！`;
          this.refs.btnConfirm.innerHTML = `${ico('target')}请在上方选排`;
        } else if (state.phase === 'REVEAL' || state.phase === 'RESOLVE') {
          this.refs.handStatus.innerHTML = `${ico('barrel')}正在亮牌与逐张入排结算…`;
          this.refs.btnConfirm.innerHTML = `${ico('hourglass')}结算中…`;
        } else {
          this.refs.handStatus.textContent = '等待下一轮开始…';
          this.refs.btnConfirm.innerHTML = `${ico('hourglass')}等待中…`;
        }
      }

      const n = hand.length;
      const mid = (n - 1) / 2;
      this.refs.handFan.innerHTML = hand
        .map((cardNum, idx) => {
          const rel = n > 1 ? idx - mid : 0;
          const angle = Math.max(-14, Math.min(14, rel * 2.5));
          const lift = Math.abs(rel) * Math.abs(rel) * 1.15;
          const isLockedThis = lockedCard === cardNum;
          const isSelectedThis = lockedCard == null && this.selectedCard === cardNum;
          const isDisabled = !isSelect || lockedCard != null;
          return Art.renderBarrelCardHtml(cardNum, {
            size: 'hand',
            interactive: true,
            selected: isSelectedThis,
            locked: isLockedThis,
            disabled: isDisabled && !isLockedThis,
            style: `--fan-rot:${angle.toFixed(1)}deg;--fan-drop:${lift.toFixed(1)}px;--fan-z:${idx + 1};`
          });
        })
        .join('');
    },

    renderTopHud(state) {
      const sb = state.sixthBarrel;
      const seated = (state.players || []).filter((p) => !p.spectator);
      const isSeries = state.settings?.mode === 'series';
      const me = state.me;

      if (this.gameAliveBadge) {
        this.gameAliveBadge.textContent = isSeries
          ? `🛢️ 第 ${sb.dealNumber} 副 · 第 ${sb.turn}/10 轮 · 66分连赛`
          : `🛢️ 第 ${sb.turn}/10 轮 · ${seated.length} 人局`;
      }

      this.refs.dealBadge.textContent = `第 ${sb.dealNumber || 1} 副 · 第 ${sb.turn || 1}/10 轮`;
      this.refs.modeBadge.textContent = isSeries ? '🏁 66 分连赛' : '🛢️ 单局模式';

      const banner = this.refs.phaseBanner;
      banner.classList.remove('is-choose-me', 'is-reveal', 'is-submitted');

      if (state.phase === 'SELECT') {
        if (me && !me.spectator && sb.myCard != null) {
          banner.classList.add('is-submitted');
          banner.textContent = `✅ 已提交，等待其他人 · 已提交 ${sb.submittedCount}/${seated.length} 人`;
        } else {
          banner.textContent = `🃏 秘密出牌阶段 · 已提交 ${sb.submittedCount}/${seated.length} 人`;
        }
      } else if (state.phase === 'REVEAL') {
        banner.classList.add('is-reveal');
        banner.textContent = '📣 全员亮牌！即将按牌号从小到大依次入排';
      } else if (state.phase === 'RESOLVE') {
        banner.classList.add('is-reveal');
        const cur = (sb.placements || []).at(-1);
        if (cur) {
          const p = seated.find((x) => x.id === cur.playerId);
          banner.textContent =
            cur.taken.length > 0
              ? `💥 ${p?.nickname || '玩家'} 打出 #${cur.card} 吃下第 ${cur.rowIndex + 1} 排（+${cur.points} 罚分）！`
              : `🛢️ ${p?.nickname || '玩家'} 打出 #${cur.card} → 落位第 ${cur.rowIndex + 1} 排`;
        } else {
          banner.textContent = '🛢️ 正在按牌号顺序依次入排…';
        }
      } else if (state.phase === 'CHOOSE_ROW') {
        const chooser = seated.find((x) => x.id === state.currentPlayerId);
        const lowPlay = (sb.revealed || [])[(sb.placements || []).length];
        if (state.currentPlayerId === me?.id) {
          banner.classList.add('is-choose-me');
          banner.textContent = `⚠️ 你的牌 #${lowPlay?.card ?? ''} 比四排尾牌都小！请在 15 秒内点击吃下一排`;
        } else {
          banner.textContent = `⏳ ${chooser?.nickname || '玩家'} 正在选排…`;
        }
      } else if (state.phase === 'DEAL_END') {
        banner.textContent = `📊 第 ${sb.dealNumber} 副结算完成 · 准备进入下一副`;
      } else if (state.phase === 'GAME_OVER') {
        banner.textContent = '👑 本局已结束 · 罚分最低者加冕！';
      }

      if (
        (state.phase === 'SELECT' || state.phase === 'CHOOSE_ROW' || state.phase === 'DEAL_END') &&
        sb.deadlineAt
      ) {
        this.startCountdown(sb.deadlineAt, state.phase);
      } else {
        this.stopCountdown();
        this.refs.timerBox.classList.add('hidden');
      }
    },

    render(state) {
      if (!state || state.gameType !== 'sixth_barrel' || !state.sixthBarrel) return;
      this.mountShell();
      this.renderGuide();

      this._pendingPlacementFx = null;
      this.processStateDiffs(state);

      this.root?.classList.toggle(
        'is-compact-dock',
        state.phase === 'REVEAL' || state.phase === 'RESOLVE' || state.phase === 'CHOOSE_ROW'
      );

      this.renderTopHud(state);
      this.renderPlayersStrip(state);
      this.renderRevealStage(state);
      this.renderRacks(state);
      this.renderDealEndOverlay(state);
      this.renderHand(state);

      if (this._pendingPlacementFx) {
        const latest = this._pendingPlacementFx;
        this._pendingPlacementFx = null;
        requestAnimationFrame(() => this.playFlightAndTumbleFx(latest, state));
      }
    },

    renderGameOverStandings(state) {
      const sb = state.sixthBarrel || {};
      const standings = sb.standings || [];
      const winnerIds = sb.winnerIds || [];
      const isSeries = state.settings?.mode === 'series';
      const playersById = new Map((state.players || []).map((p) => [p.id, p]));
      const winners = standings.filter((s) => winnerIds.includes(s.playerId));
      const primaryWinner = winners[0] || standings[0];
      const winnerPlayer = primaryWinner ? playersById.get(primaryWinner.playerId) : null;

      const title =
        winners.length > 1
          ? `👑 ${winners.map((w) => w.name).join('、')} 并列加冕！`
          : `👑 ${primaryWinner?.name || '冠军'} 荣获酒窖之王！`;

      const subtitle = isSeries
        ? `66 分连赛 · 共 ${sb.dealNumber || 1} 副牌 · 最低罚分 ${primaryWinner?.totalPoints ?? 0} 分`
        : `单局结算 · 罚分最低获胜（${primaryWinner?.totalPoints ?? 0} 分）`;

      const rowsHtml = `
        ${
          isSeries
            ? `<div class="sb-go-series-banner">🏁 66 分连赛终点线（达到 66 分触发终局，累计罚分越低名次越高）</div>`
            : ''
        }
        ${standings
          .map((row, idx) => {
            const p = playersById.get(row.playerId);
            const isWin = winnerIds.includes(row.playerId);
            const pct = isSeries ? Math.min(100, Math.round((row.totalPoints / SERIES_LIMIT) * 100)) : 0;
            const over66 = isSeries && row.totalPoints >= SERIES_LIMIT;
            const medal = row.rank === 1 ? '👑' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : `#${row.rank}`;
            return `
              <div class="standing-row sb-go-row${isWin ? ' is-winner sb-go-champ' : ''}" style="animation-delay:${
                idx * 90
              }ms">
                <span class="sb-go-left">
                  <span class="sb-go-medal">${medal}</span>
                  <span>${p?.avatar || '🛢️'} ${UI.escapeHtml(row.name)}${
                    row.playerId === state.me?.id ? '（我）' : ''
                  }</span>
                </span>
                <span class="sb-go-right">
                  ${
                    isSeries
                      ? `<span class="sb-go-bar-wrap">
                           <span class="sb-go-bar-fill${over66 ? ' is-over' : ''}" style="width:${pct}%"></span>
                           <span class="sb-go-finish-mark" title="66分终点线"></span>
                         </span>
                         <span class="sb-go-deal">本副 +${row.dealPoints}</span>`
                      : ''
                  }
                  <strong class="sb-go-pts${over66 ? ' is-over' : ''}">💧 ${row.totalPoints} 分</strong>
                </span>
              </div>
            `;
          })
          .join('')}
      `;

      return {
        avatar: winnerPlayer?.avatar || '🛢️',
        title,
        subtitle,
        rowsHtml
      };
    }
  };
})();
