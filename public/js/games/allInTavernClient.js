(() => {
  const UI = window.PlatformUI;
  const SFX = window.PlatformSFX;
  const Art = window.AllInTavernArt;

  const PHASE_DURATIONS = {
    BET: 30000,
    BET_REVEAL: 1300,
    DRAW: 850,
    DECIDE: 15000,
    CHOICE_REVEAL: 1250,
    BREAK: 12000
  };

  window.GameClients = window.GameClients || {};

  window.GameClients.all_in_tavern = {
    id: 'all_in_tavern',
    guideTabLabel: '酒馆规则',
    phrases: [
      { label: '收手保平安！', text: '收手保平安！' },
      { label: '再翻一张就 21！', text: '再翻一张就 21！' },
      { label: '全押梭哈，拼了！', text: '全押梭哈，拼了！' },
      { label: '别爆啊千万别爆！', text: '别爆啊千万别爆！' }
    ],

    init(host) {
      this.host = host;
      this.fxTimers = UI.createEffectTimers();
      this.root = document.getElementById('tavern-game-root');
      this.gameAliveBadge = document.getElementById('game-alive-badge');
      this.topCountdownPill = document.getElementById('top-countdown-pill');
      this.cardGuideList = document.getElementById('card-guide-list');

      this.visible = false;
      this.shellMounted = false;
      this.guideRendered = false;
      this.refs = null;

      // Local transient UI states
      this.isBusy = false;
      this.pressureCardId = null; // when choosing target for pressure trick
      this.customBetText = '';
      this.betDockSig = null;

      // Reconnect-safe diff trackers
      this.hasSeenState = false;
      this.lastRound = 0;
      this.lastPhase = null;
      this.lastTurnId = null;
      this.lastCardsLen = 0;
      this.lastSwapCount = 0;
      this.lastPressuresLen = 0;
      this.lastRevealsLen = 0;
      this.justStoppedIds = new Set();
      this.justBustedIds = new Set();
      this.justFlippedIdx = -1;

      // Countdown ring ticker
      this.countdownInterval = null;
      this.deadlineAt = null;
      this.countdownTotalMs = 30000;
      this.lastTickSec = null;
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
      if (this.refs?.stageFx) this.refs.stageFx.replaceChildren();
      if (this.refs?.chipFlight) this.refs.chipFlight.replaceChildren();
    },

    resetRoomTracking() {
      this.stopCountdown();
      this.hideOverlays();
      this.shellMounted = false;
      this.refs = null;
      this.isBusy = false;
      this.pressureCardId = null;
      this.customBetText = '';
      this.betDockSig = null;
      this.hasSeenState = false;
      this.lastRound = 0;
      this.lastPhase = null;
      this.lastTurnId = null;
      this.lastCardsLen = 0;
      this.lastSwapCount = 0;
      this.lastPressuresLen = 0;
      this.lastRevealsLen = 0;
      this.justStoppedIds.clear();
      this.justBustedIds.clear();
      this.justFlippedIdx = -1;
      this.deadlineAt = null;
      this.lastTickSec = null;
      if (this.root) this.root.innerHTML = '';
    },

    // ==================== SIDEBAR GUIDE TAB ====================
    renderGuide() {
      if (!this.cardGuideList) return;
      if (this.guideRendered && this.cardGuideList.dataset.game === 'all_in_tavern') return;
      this.cardGuideList.dataset.game = 'all_in_tavern';
      this.guideRendered = true;

      const tricks = Object.entries(Art.TRICK_META);
      this.cardGuideList.innerHTML = `
        <div class="tv-guide-wrap">
          <div class="tv-guide-notice">
            ${Art.renderUiIcon('info', 'tv-inline-svg')}
            <strong>虚拟筹码，仅供娱乐</strong>
          </div>
          <div class="tv-guide-box">
            <strong>核心流程（共 8 轮）</strong>
            <p>开局每人 100 筹码、0 债务与 2 张老千牌。每轮公开命运事件 → 30 秒秘密下注 → 连续翻出 2 张起手牌 → 每次 15 秒秘密选择「收手」或「继续」。总点数超 21 则仍在场者爆掉；达到 21 自动满额结算！</p>
            <p>16 点及以下收手只返六成。17 点起，双倍之夜只翻倍盈利，绝地翻盘给本轮开局筹码最少者加 1 倍。返还含本金，向下取整。</p>
          </div>
          <div class="tv-guide-box">
            <strong>借贷与债务</strong>
            <p>下注前筹码不足 10 可向酒馆老板借 50 筹码（债务 +60）；每轮末有债加息 5（借贷狂欢轮借的免当轮息）；轮间可 1:1 主动还债。终局按「筹码 − 债务」排名。</p>
          </div>
          <div class="tv-guide-box">
            <strong>五种老千牌（整局不补）</strong>
            <p>爆掉时，保险牌或保险之夜可返还一半下注，两者叠加可返还 75%，向下取整。跟风会按本轮收益最高的收手者的点数结算，即使自己爆掉也有效。无人收手时按原结果结算。</p>
            <div class="tv-guide-tricks">
              ${tricks
                .map(
                  ([type, meta]) => `
                <div class="tv-guide-trick-row">
                  <span class="tv-guide-trick-ic">${Art.renderTrickIcon(type, 'tv-mini-svg')}</span>
                  <div>
                    <strong>${meta.name}</strong>
                    <span>${meta.short}</span>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>
          </div>
        </div>
      `;
    },

    // ==================== PERSISTENT TAVERN SHELL ====================
    ensureShell() {
      if (this.shellMounted && this.root?.querySelector('.tv-shell')) return;
      if (!this.root) return;

      this.root.innerHTML = `
        <div class="tv-shell">
          <header class="tv-top-strip">
            <div class="tv-top-left">
              <span class="tv-round-badge" id="tv-round-badge">第 1 / 8 轮</span>
              <div class="tv-fate-pill" id="tv-fate-pill"></div>
              <span class="tv-virtual-notice" id="tv-virtual-notice">虚拟筹码，仅供娱乐</span>
            </div>
            <div class="tv-top-right">
              <span class="tv-phase-pill" id="tv-phase-pill">准备中</span>
              <div class="tv-timer-ring-wrap hidden" id="tv-timer-ring-wrap" aria-label="阶段倒计时">
                <svg class="tv-ring-svg" viewBox="0 0 44 44">
                  <circle class="tv-ring-track" cx="22" cy="22" r="18"/>
                  <circle class="tv-ring-fill" id="tv-ring-fill" cx="22" cy="22" r="18"/>
                </svg>
                <span class="tv-ring-num" id="tv-ring-num">30</span>
              </div>
            </div>
          </header>

          <div class="tv-main-grid">
            <div class="tv-table-col">
              <div class="tv-table-frame">
                <div class="tv-table-baize">
                  <div class="tv-table-mug" aria-hidden="true">${Art.renderAleMugSvg('tv-prop-mug')}</div>

                  <!-- 0–21 Points Risk Gauge -->
                  <div class="tv-gauge-wrap" id="tv-gauge-wrap">
                    <div class="tv-gauge-head">
                      <span class="tv-gauge-label">当前桌面点数</span>
                      <strong class="tv-gauge-total" id="tv-gauge-total">0 点</strong>
                      <span class="tv-gauge-status" id="tv-gauge-status">等待翻牌</span>
                    </div>
                    <div class="tv-gauge-track">
                      <div class="tv-zone tv-zone-safe"><span>≤16 返六成</span></div>
                      <div class="tv-zone tv-zone-warm"><span>17–20 递增</span></div>
                      <div class="tv-zone tv-zone-gold"><span>21</span></div>
                      <div class="tv-zone tv-zone-bust"><span>爆</span></div>
                      <div class="tv-gauge-pointer" id="tv-gauge-pointer" style="left:0%"></div>
                    </div>
                    <div class="tv-gauge-ticks">
                      <span style="left:0%">0</span>
                      <span style="left:27.5%">8</span>
                      <span style="left:55%">16</span>
                      <span style="left:68.5%">18</span>
                      <span style="left:82%">20</span>
                      <span class="is-gold" style="left:86.5%">21</span>
                      <span class="is-bust" style="left:95.5%">22+</span>
                    </div>
                  </div>

                  <!-- Center Draw Deck + Drawn Cards + Chip Pot -->
                  <div class="tv-center-stage">
                    <div class="tv-deck-box" id="tv-deck-box">
                      <div class="tv-deck-pile">
                        <div class="tv-deck-layer l2"></div>
                        <div class="tv-deck-layer l1"></div>
                        <div class="tv-deck-top">${Art.renderCardBack('tv-deck-card-svg')}</div>
                      </div>
                      <span class="tv-deck-caption" id="tv-deck-caption">牌组 40 张</span>
                    </div>

                    <div class="tv-cards-zone" id="tv-cards-zone"></div>

                    <div class="tv-pot-box" id="tv-pot-box">
                      <div class="tv-pot-chips">${Art.renderChipIcon('gold', 'tv-pot-chip-svg')}</div>
                      <div class="tv-pot-meta">
                        <span class="tv-pot-label" id="tv-pot-label">桌面总注</span>
                        <strong class="tv-pot-amount" id="tv-pot-amount">0</strong>
                      </div>
                    </div>
                  </div>

                  <!-- Seats Around the Tavern Table -->
                  <div class="tv-seats-grid" id="tv-seats-grid"></div>
                </div>
              </div>
            </div>

            <!-- Persistent Side Payout Multiplier Ladder -->
            <aside class="tv-payout-board" id="tv-payout-board" aria-label="赔付倍率表"></aside>
          </div>

          <!-- Bottom Self Balance + Phase Actions + Tricks Dock -->
          <section class="tv-bottom-dock" id="tv-bottom-dock">
            <div class="tv-self-strip" id="tv-self-strip"></div>
            <div class="tv-actions-row" id="tv-actions-row"></div>
          </section>

          <!-- Persistent FX Overlay Layer (never cleared by room_state!) -->
          <div class="tv-chip-flight-layer" id="tv-chip-flight-layer" aria-hidden="true"></div>
          <div class="tv-fx-layer" id="tv-fx-layer" aria-live="polite"></div>
        </div>
      `;

      this.refs = {
        shell: this.root.querySelector('.tv-shell'),
        roundBadge: this.root.querySelector('#tv-round-badge'),
        fatePill: this.root.querySelector('#tv-fate-pill'),
        virtualNotice: this.root.querySelector('#tv-virtual-notice'),
        phasePill: this.root.querySelector('#tv-phase-pill'),
        timerWrap: this.root.querySelector('#tv-timer-ring-wrap'),
        ringFill: this.root.querySelector('#tv-ring-fill'),
        ringNum: this.root.querySelector('#tv-ring-num'),
        gaugeTotal: this.root.querySelector('#tv-gauge-total'),
        gaugeStatus: this.root.querySelector('#tv-gauge-status'),
        gaugePointer: this.root.querySelector('#tv-gauge-pointer'),
        deckBox: this.root.querySelector('#tv-deck-box'),
        deckCaption: this.root.querySelector('#tv-deck-caption'),
        cardsZone: this.root.querySelector('#tv-cards-zone'),
        potBox: this.root.querySelector('#tv-pot-box'),
        potLabel: this.root.querySelector('#tv-pot-label'),
        potAmount: this.root.querySelector('#tv-pot-amount'),
        seatsGrid: this.root.querySelector('#tv-seats-grid'),
        payoutBoard: this.root.querySelector('#tv-payout-board'),
        selfStrip: this.root.querySelector('#tv-self-strip'),
        actionsRow: this.root.querySelector('#tv-actions-row'),
        chipFlight: this.root.querySelector('#tv-chip-flight-layer'),
        stageFx: this.root.querySelector('#tv-fx-layer')
      };

      this.shellMounted = true;
    },

    // ==================== COUNTDOWN RING ====================
    stopCountdown() {
      if (this.countdownInterval) {
        clearInterval(this.countdownInterval);
        this.countdownInterval = null;
      }
      this.deadlineAt = null;
      this.lastTickSec = null;
    },

    syncCountdown(deadlineAt, phase) {
      this.deadlineAt = typeof deadlineAt === 'number' ? deadlineAt : null;
      this.countdownTotalMs = PHASE_DURATIONS[phase] || 15000;
      const showRing =
        Boolean(this.deadlineAt) &&
        (phase === 'BET' || phase === 'DECIDE' || phase === 'BREAK');

      if (!showRing) {
        this.stopCountdown();
        this.refs?.timerWrap?.classList.add('hidden');
        return;
      }

      const circ = 2 * Math.PI * 18; // ~113.097
      const update = () => {
        if (!this.visible || !this.deadlineAt || !this.refs?.timerWrap) return;
        const nowServer = Date.now() + (this.host?.getClockOffset?.() || 0);
        const remMs = Math.max(0, this.deadlineAt - nowServer);
        const remSec = Math.ceil(remMs / 1000);
        const frac = Math.max(0, Math.min(1, remMs / this.countdownTotalMs));

        this.refs.timerWrap.classList.remove('hidden');
        this.refs.ringNum.textContent = `${remSec}`;
        this.refs.ringFill.style.strokeDasharray = `${circ}`;
        this.refs.ringFill.style.strokeDashoffset = `${circ * (1 - frac)}`;

        const urgent = remSec <= 5 && remSec > 0;
        this.refs.timerWrap.classList.toggle('is-urgent', urgent);
        if (urgent && this.lastTickSec !== remSec) {
          this.lastTickSec = remSec;
          SFX.tick(remSec <= 3);
        }
      };
      update();
      if (!this.countdownInterval) {
        this.countdownInterval = setInterval(update, 180);
      }
    },

    // ==================== STAGE PERFORMANCES (FX) ====================
    showStageBanner(html, durationMs = 2000) {
      if (!this.refs?.stageFx) return;
      const el = document.createElement('div');
      el.className = 'tv-fx-popup';
      el.innerHTML = html;
      this.refs.stageFx.replaceChildren(el);
      this.fxTimers.after(() => {
        if (el.parentNode === this.refs?.stageFx) el.remove();
      }, durationMs);
    },

    playFateFlip(event, round, isFinale) {
      if (!event) return;
      SFX.cardFlip();
      this.showStageBanner(
        `
        <div class="tv-fate-stage-card ${isFinale ? 'is-finale' : ''}">
          <div class="tv-fate-stage-kicker">${
            isFinale ? '最终决胜 · 第 8 轮命运事件' : `第 ${round} 轮 · 命运翻牌`
          }</div>
          <div class="tv-fate-stage-art">${Art.renderFateIcon(event.id, 'tv-fate-big-svg')}</div>
          <div class="tv-fate-stage-name">${UI.escapeHtml(event.name)}</div>
          <div class="tv-fate-stage-desc">${UI.escapeHtml(event.description)}</div>
        </div>
      `,
        2200
      );
    },

    playAllInBanner(names) {
      SFX.allInFanfare();
      this.showStageBanner(
        `
        <div class="tv-allin-stage-banner">
          <div class="tv-allin-kicker">孤注一掷 · 全场屏息</div>
          <div class="tv-allin-main">
            ${Art.renderChipIcon('crimson', 'tv-allin-chip-svg')}
            <span>全押梭哈！</span>
            ${Art.renderChipIcon('crimson', 'tv-allin-chip-svg')}
          </div>
          <div class="tv-allin-who">${UI.escapeHtml(names.join('、'))} 押上了全部筹码！</div>
        </div>
      `,
        2100
      );
    },

    playKeeperLoan(borrowerLabel) {
      SFX.coinSpend();
      this.showStageBanner(
        `
        <div class="tv-keeper-stage-card">
          <div class="tv-keeper-art">${Art.renderTavernKeeperSvg('tv-keeper-big-svg')}</div>
          <div class="tv-keeper-copy">
            <span class="tv-keeper-kicker">酒馆老板递出钱袋</span>
            <strong>${UI.escapeHtml(borrowerLabel)} 借入 +50 筹码</strong>
            <span class="tv-keeper-debt">贴上红色欠条：债务 +60</span>
          </div>
        </div>
      `,
        2200
      );
    },

    playSwapAlert() {
      SFX.cardFlipCrisp();
      this.refs?.deckBox?.classList.remove('is-shuffling');
      void this.refs?.deckBox?.offsetWidth;
      this.refs?.deckBox?.classList.add('is-shuffling');
      this.showStageBanner(
        `
        <div class="tv-event-toast-card is-swap">
          ${Art.renderTrickIcon('swap', 'tv-toast-svg')}
          <div>
            <strong>暗流涌动！有人换了牌</strong>
            <span>下一张待翻牌已被匿名调换，旧偷看情报已失效</span>
          </div>
        </div>
      `,
        1900
      );
    },

    playPressureAlert(targetName, amount) {
      SFX.chipStack();
      this.showStageBanner(
        `
        <div class="tv-event-toast-card is-pressure">
          ${Art.renderTrickIcon('pressure', 'tv-toast-svg')}
          <div>
            <strong>逼宫生效！</strong>
            <span>${UI.escapeHtml(targetName)} 被迫追加下注 +${amount} 筹码</span>
          </div>
        </div>
      `,
        1900
      );
    },

    playJackpot21() {
      SFX.win();
      this.showStageBanner(
        `
        <div class="tv-allin-stage-banner is-jackpot">
          <div class="tv-allin-kicker">酒馆沸腾 · 完美落点</div>
          <div class="tv-allin-main">
            ${Art.renderUiIcon('crown', 'tv-allin-chip-svg')}
            <span>21 点满贯结算！</span>
            ${Art.renderUiIcon('crown', 'tv-allin-chip-svg')}
          </div>
          <div class="tv-allin-who">所有仍在场玩家按最高倍率收走巨额筹码！</div>
        </div>
      `,
        2200
      );
    },

    flyChipsFromSeats(playerIds, reverseToDealer = false) {
      if (!this.refs?.chipFlight || !this.refs?.potBox || !this.refs?.shell) return;
      const shellRect = this.refs.shell.getBoundingClientRect();
      const potRect = this.refs.potBox.getBoundingClientRect();
      const potX = potRect.left + potRect.width / 2 - shellRect.left;
      const potY = potRect.top + potRect.height / 2 - shellRect.top;

      playerIds.forEach((pid, i) => {
        const seatEl = this.refs.seatsGrid?.querySelector(`[data-player-id="${pid}"]`);
        if (!seatEl) return;
        const sRect = seatEl.getBoundingClientRect();
        const sx = sRect.left + sRect.width / 2 - shellRect.left;
        const sy = sRect.top + sRect.height / 2 - shellRect.top;

        const chip = document.createElement('div');
        chip.className = `tv-flying-chip ${reverseToDealer ? 'is-bust-sweep' : ''}`;
        chip.innerHTML = Art.renderChipIcon(reverseToDealer ? 'crimson' : 'gold', 'tv-fly-svg');
        chip.style.left = `${sx}px`;
        chip.style.top = `${sy}px`;
        chip.style.setProperty('--dx', `${potX - sx}px`);
        chip.style.setProperty('--dy', `${potY - sy}px`);
        chip.style.animationDelay = `${i * 55}ms`;
        this.refs.chipFlight.appendChild(chip);

        this.fxTimers.after(() => chip.remove(), 820 + i * 55);
      });
    },

    // ==================== HELPERS ====================
    findPlayer(state, pid) {
      return (state.players || []).find((p) => p.id === pid) || null;
    },

    effectiveMultiplier(points, tv, myId) {
      const clamped = Math.min(21, Math.max(16, points));
      const row = tv.payouts?.find((r) => r.points === clamped);
      return tv.comebackIds?.includes(myId) ? row?.comebackMultiplier : row?.roundMultiplier;
    },

    // ==================== MAIN RENDER ====================
    render(state) {
      if (!state || state.gameType !== 'all_in_tavern') return;
      this.ensureShell();
      this.renderGuide();

      const tv = state.tavern;
      if (!tv) return;

      const phase = state.phase;
      const seated = (state.players || []).filter((p) => !p.spectator);
      if (this.gameAliveBadge) {
        const activeCnt = (tv.seats || []).filter((s) => s.status !== 'ghost').length;
        this.gameAliveBadge.textContent = `在座 ${activeCnt}/${seated.length}`;
      }

      // Reset busy / targeting / custom bet input when turn or phase changes
      if (this.lastTurnId !== tv.turnId || this.lastPhase !== phase) {
        this.isBusy = false;
        if (phase !== 'DECIDE') this.pressureCardId = null;
        if (this.lastTurnId !== tv.turnId || phase !== 'BET') {
          this.customBetText = '';
          this.betDockSig = null;
        }
      }

      // Reconnect-safe animations driven strictly by server state transitions
      this.justStoppedIds.clear();
      this.justBustedIds.clear();
      this.justFlippedIdx = -1;

      if (this.hasSeenState) {
        // 1. New round -> Fate Event flip card演出
        if (tv.round !== this.lastRound) {
          this.playFateFlip(tv.event, tv.round, tv.round === tv.totalRounds);
        }

        // 2. BET_REVEAL -> Chips fly into pot, All-In banner, Borrowed keeper vignette
        if (phase === 'BET_REVEAL' && this.lastPhase !== 'BET_REVEAL') {
          const bettors = (tv.seats || []).filter((s) => s.bet > 0);
          if (bettors.length > 0) {
            SFX.chipStack();
            this.fxTimers.after(() => this.flyChipsFromSeats(bettors.map((s) => s.playerId), false), 40);
          }
          const allInNames = bettors
            .filter((s) => s.allIn)
            .map((s) => this.findPlayer(state, s.playerId)?.nickname || '玩家');
          const borrowedNames = (tv.seats || [])
            .filter((s) => s.borrowed)
            .map((s) => this.findPlayer(state, s.playerId)?.nickname || '玩家');
          if (allInNames.length > 0) {
            this.playAllInBanner(allInNames);
          } else if (borrowedNames.length > 0) {
            this.playKeeperLoan(borrowedNames.join('、'));
          }
        }

        // 3. New card flipped -> 3D flip + sound + red bonus / 21 jackpot / bust sweep
        if ((tv.cards || []).length > this.lastCardsLen) {
          this.justFlippedIdx = tv.cards.length - 1;
          const topCard = tv.cards[this.justFlippedIdx];
          SFX.cardFlipCrisp();
          if (tv.event?.id === 'red' && topCard?.color === 'red') {
            this.fxTimers.after(() => SFX.starDing(), 160);
          }
          if (tv.total === 21) {
            this.playJackpot21();
          } else if (tv.total > 21) {
            const busted = (tv.seats || []).filter((s) => s.status === 'bust').map((s) => s.playerId);
            busted.forEach((id) => this.justBustedIds.add(id));
            SFX.questFail();
            if (busted.length > 0) {
              this.fxTimers.after(() => this.flyChipsFromSeats(busted, true), 120);
            }
          }
        }

        // 4. CHOICE_REVEAL -> newly stopped seats slam wooden plaque
        if ((tv.reveals || []).length > this.lastRevealsLen) {
          const latest = tv.reveals[tv.reveals.length - 1];
          const stoppedNow = (latest?.choices || [])
            .filter((c) => c.choice === 'stop')
            .map((c) => c.playerId);
          stoppedNow.forEach((id) => this.justStoppedIds.add(id));
          if (stoppedNow.length > 0) SFX.barrelThud();
        }

        // 5. Anonymous Swap trick
        if ((tv.swapCount || 0) > this.lastSwapCount) {
          this.playSwapAlert();
        }

        // 6. Pressure trick
        if ((tv.pressures || []).length > this.lastPressuresLen) {
          const lastP = tv.pressures[tv.pressures.length - 1];
          const tName = this.findPlayer(state, lastP.targetId)?.nickname || '玩家';
          this.playPressureAlert(tName, lastP.amount);
          this.fxTimers.after(() => this.flyChipsFromSeats([lastP.targetId], false), 50);
        }
      } else {
        // First time rendering active game in round 1 BET -> brief fate reveal
        if (phase === 'BET' && tv.event) {
          this.playFateFlip(tv.event, tv.round, tv.round === tv.totalRounds);
        }
      }

      this.hasSeenState = true;
      this.lastRound = tv.round;
      this.lastPhase = phase;
      this.lastTurnId = tv.turnId;
      this.lastCardsLen = (tv.cards || []).length;
      this.lastSwapCount = tv.swapCount || 0;
      this.lastPressuresLen = (tv.pressures || []).length;
      this.lastRevealsLen = (tv.reveals || []).length;

      this.syncCountdown(tv.deadlineAt, phase);
      this.renderTopStrip(state, tv, phase);
      this.renderPointsGauge(tv, phase);
      this.renderCenterStage(tv, phase);
      this.renderSeats(state, tv, phase);
      this.renderPayoutBoard(state, tv);
      this.renderBottomDock(state, tv, phase);
    },

    renderTopStrip(state, tv, phase) {
      const isFinale = tv.round === tv.totalRounds;
      this.refs.roundBadge.textContent = isFinale
        ? `第 ${tv.round} / ${tv.totalRounds} 轮 · 决胜局`
        : `第 ${tv.round} / ${tv.totalRounds} 轮`;
      this.refs.roundBadge.classList.toggle('is-finale', isFinale);
      this.refs.virtualNotice.textContent = tv.notice || '虚拟筹码，仅供娱乐';

      if (tv.event) {
        this.refs.fatePill.innerHTML = `
          <span class="tv-fate-mini-ic">${Art.renderFateIcon(tv.event.id, 'tv-mini-svg')}</span>
          <strong>${UI.escapeHtml(tv.event.name)}</strong>
          <span class="tv-fate-mini-desc">${UI.escapeHtml(tv.event.description)}</span>
        `;
      }

      const phaseNames = {
        BET: `秘密下注 (${tv.submittedCount}/${tv.requiredCount})`,
        BET_REVEAL: '统一亮注',
        DRAW: '发牌中',
        DECIDE: `收手或继续 (${tv.submittedCount}/${tv.requiredCount})`,
        CHOICE_REVEAL: '同时亮牌',
        BREAK: '轮间结算与还债',
        GAME_OVER: '酒馆打烊'
      };
      this.refs.phasePill.textContent = phaseNames[phase] || phase;
      this.refs.phasePill.className = `tv-phase-pill is-phase-${String(phase || '').toLowerCase()}`;
    },

    renderPointsGauge(tv, phase) {
      const total = tv.total || 0;
      // Scale mapping: 0..16 maps to 0..55%, 16..20 maps to 55..82%, 20..21 maps to 82..91%, >21 maps to 95.5%
      let pct = 0;
      if (total <= 16) pct = (total / 16) * 55;
      else if (total <= 20) pct = 55 + ((total - 16) / 4) * 27;
      else if (total === 21) pct = 86.5;
      else pct = 95.5;

      this.refs.gaugePointer.style.left = `${pct.toFixed(1)}%`;
      this.refs.gaugeTotal.textContent = `${total} 点`;
      this.refs.gaugeTotal.className = `tv-gauge-total ${
        total > 21 ? 'is-bust' : total === 21 ? 'is-gold' : total >= 17 ? 'is-warm' : ''
      }`;

      if (phase === 'BET' || phase === 'BET_REVEAL') {
        this.refs.gaugeStatus.textContent = `本轮最低下注 ${tv.minimum} 筹码`;
      } else if (tv.self?.following && phase === 'DECIDE') {
        this.refs.gaugeStatus.textContent = '跟风生效，结算时确定倍率';
      } else if (total > 21) {
        this.refs.gaugeStatus.textContent = '超过 21 点！仍在场者爆掉！';
      } else if (total === 21) {
        this.refs.gaugeStatus.textContent = '21 点完美满贯！自动最高赔付';
      } else if (total >= 17) {
        this.refs.gaugeStatus.textContent = `收手有赚（距 21 还差 ${21 - total} 点）`;
      } else {
        this.refs.gaugeStatus.textContent = `收手只返六成（距 17 还差 ${17 - total} 点）`;
      }
    },

    renderCenterStage(tv, phase) {
      const cards = tv.cards || [];
      this.refs.deckCaption.textContent = `牌组余 ${Math.max(0, 40 - cards.length)} 张`;

      if (cards.length === 0) {
        this.refs.cardsZone.innerHTML = `
          <div class="tv-cards-empty">
            <span>${
              phase === 'BET'
                ? `等待全员秘密下注（${tv.submittedCount} / ${tv.requiredCount}）`
                : '筹码已堆上赌桌，即将连续翻出 2 张起手牌…'
            }</span>
          </div>
        `;
      } else {
        this.refs.cardsZone.innerHTML = cards
          .map((c, idx) => {
            const isNew = idx === this.justFlippedIdx;
            const redBonusTag =
              tv.event?.id === 'red' && c.color === 'red'
                ? '<span class="tv-red-bonus-tag">+5</span>'
                : '';
            return `
              <div class="tv-played-card ${isNew ? 'is-flip-in' : ''} is-${c.color}">
                ${Art.renderPlayingCard(c, 'tv-played-card-svg')}
                ${redBonusTag}
              </div>
            `;
          })
          .join('');
      }

      const potTotal = (tv.seats || []).reduce((sum, s) => sum + (s.bet || 0), 0);
      if (phase === 'BET') {
        this.refs.potLabel.textContent = '暗注进度';
        this.refs.potAmount.textContent = `${tv.submittedCount}/${tv.requiredCount}`;
      } else {
        this.refs.potLabel.textContent = '桌面总注';
        this.refs.potAmount.textContent = `${potTotal}`;
      }
    },

    renderSeats(state, tv, phase) {
      const myId = state.me?.id;
      const isHost = Boolean(state.me?.isHost);
      const isPlaying = state.status === 'playing';
      const comebackSet = new Set(tv.comebackIds || []);
      const resultsByPlayer = new Map((tv.results || []).map((r) => [r.playerId, r]));
      const isSecretPhase = phase === 'BET' || phase === 'DECIDE';

      this.refs.seatsGrid.className = `tv-seats-grid count-${Math.min(8, (tv.seats || []).length)}`;
      this.refs.seatsGrid.innerHTML = (tv.seats || [])
        .map((seat) => {
          const p = this.findPlayer(state, seat.playerId);
          const name = p?.nickname || seat.playerId;
          const isMe = seat.playerId === myId;
          const isTakeover = UI.isBotTakeover(p);
          const canKick = isHost && isPlaying && p && !p.isBot && !isMe;
          const myBetLocked =
            isMe && phase === 'BET' && tv.self?.pending !== null && tv.self?.pending !== 'spectate';
          // In BET phase, keep all public seats uniform on openingChips/openingDebt (server already does this);
          // for self, never reveal amount on the seat before BET_REVEAL.
          const chips = seat.chips;
          const debt = seat.debt;
          const res = resultsByPlayer.get(seat.playerId);
          const isStopped = seat.status === 'stopped';
          const isBust = seat.status === 'bust';
          const isGhost = seat.status === 'ghost';
          const isComeback = comebackSet.has(seat.playerId) && !isGhost;

          let statusPlaque = '';
          if (isStopped) {
            const slam = this.justStoppedIds.has(seat.playerId) ? 'is-slam' : '';
            statusPlaque = `<div class="tv-stop-plaque ${slam}">收手 · ${seat.stopAt}点</div>`;
          } else if (isBust) {
            statusPlaque = `
              <div class="tv-bust-plaque">爆掉</div>
              <div class="tv-bust-smoke" aria-hidden="true"><span></span><span></span><span></span></div>
            `;
          } else if (isGhost) {
            statusPlaque = `<div class="tv-ghost-plaque">${Art.renderUiIcon('ghost', 'tv-xs-svg')}<span>破产观战</span></div>`;
          }

          let betPill = '';
          if (phase !== 'BET' && seat.bet > 0) {
            betPill = `
              <span class="tv-seat-bet ${seat.allIn ? 'is-allin' : ''}">
                ${Art.renderChipIcon(seat.allIn ? 'crimson' : 'gold', 'tv-xs-svg')}
                <span>${seat.allIn ? `梭哈 ${seat.bet}` : `注 ${seat.bet}`}</span>
              </span>
            `;
          } else if (myBetLocked) {
            betPill = `<span class="tv-seat-bet is-locked">已下注</span>`;
          }

          let resultLine = '';
          if (res && (phase === 'BREAK' || phase === 'GAME_OVER')) {
            const sign = res.profit >= 0 ? '+' : '';
            const cls = res.profit > 0 ? 'is-pos' : res.profit < 0 ? 'is-neg' : 'is-even';
            resultLine = `
              <div class="tv-seat-result ${cls}">
                <span>本轮 ${sign}${res.profit}</span>
                ${res.interest > 0 ? `<span class="tv-res-int">息-${res.interest}</span>` : ''}
                ${res.ghostHit ? `<span class="tv-res-ghost">幽灵注命中!</span>` : ''}
              </div>
            `;
          }

          return `
            <article
              class="tv-seat ${isMe ? 'is-me' : ''} ${isStopped ? 'is-stopped' : ''} ${
                isBust ? 'is-bust' : ''
              } ${isGhost ? 'is-ghost' : ''} ${isSecretPhase ? 'is-secret-uniform' : ''}"
              data-player-id="${seat.playerId}"
            >
              ${
                debt > 0
                  ? `<div class="tv-iou-note" title="债务 ${debt} 筹码">${Art.renderIouSvg('tv-iou-ic')}<span>欠 ${debt}</span></div>`
                  : ''
              }
              <div class="tv-seat-top">
                <span class="tv-seat-monogram">${UI.escapeHtml(name.slice(0, 1))}</span>
                <div class="tv-seat-id">
                  <div class="tv-seat-name-row">
                    <strong class="tv-seat-name">${UI.escapeHtml(name)}</strong>
                    ${
                      canKick
                        ? `<button type="button" class="tv-kick-btn" data-kick-player="${seat.playerId}" title="移出该玩家">移出</button>`
                        : ''
                    }
                  </div>
                  <div class="tv-seat-subtags">
                    ${isMe ? '<span class="tv-tag-me">我</span>' : ''}
                    ${isTakeover ? '<span class="tv-tag-takeover">电脑接管</span>' : p?.isBot ? '<span class="tv-tag-bot">电脑</span>' : ''}
                    ${p && !p.connected && !p.isBot ? '<span class="tv-tag-off">离线</span>' : ''}
                    ${isComeback ? '<span class="tv-tag-comeback">17点起+1×</span>' : ''}
                    ${seat.badges > 0 ? `<span class="tv-tag-badge">徽章×${seat.badges}</span>` : ''}
                  </div>
                </div>
              </div>

              <div class="tv-seat-stats">
                <span class="tv-seat-chips">
                  ${Art.renderChipIcon('emerald', 'tv-xs-svg')}
                  <strong>${chips}</strong>
                </span>
                ${betPill}
                ${seat.bonus > 0 ? `<span class="tv-seat-bonus">红+${seat.bonus}</span>` : ''}
              </div>

              ${statusPlaque}
              ${resultLine}
            </article>
          `;
        })
        .join('');

      this.refs.seatsGrid.querySelectorAll('[data-kick-player]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.host.requestKickPlayer(btn.dataset.kickPlayer);
        });
      });
    },

    renderPayoutBoard(state, tv) {
      const myId = state.me?.id;
      const total = tv.total || 0;
      const isDouble = tv.event?.id === 'double';
      const isComebackMe =
        tv.event?.id === 'comeback' && (tv.comebackIds || []).includes(myId);
      const activeTier = total === 0 ? null : total > 21 ? 'bust' : Math.min(21, Math.max(16, total));
      const insuredNight = tv.event?.id === 'insurance';
      let bustHint = insuredNight || tv.self?.insured ? '返50%' : '不返注';
      if (insuredNight && tv.self?.insured) bustHint = '返75%';
      if (tv.self?.following) {
        const result = tv.results?.find((r) => r.playerId === myId);
        if (!result) bustHint = '跟风待定';
        else if (result.stopAt == null && result.paidAt != null) bustHint = `按${result.paidAt}点`;
      }

      const rows = (tv.payouts || []).map((row) => {
        const eff = this.effectiveMultiplier(row.points, tv, myId);
        const label = row.points === 16 ? '≤16 点' : `${row.points} 点`;
        const isCurrent = activeTier === row.points;
        return `
          <div class="tv-payout-row ${isCurrent ? 'is-current' : ''} ${
            row.points === 21 ? 'is-jackpot-row' : ''
          }">
            <span class="tv-pay-pts">${label}</span>
            <strong class="tv-pay-mult">${eff == null ? '—' : eff.toFixed(1) + '×'}</strong>
          </div>
        `;
      });

      this.refs.payoutBoard.innerHTML = `
        <div class="tv-payout-head">
          <strong>赔付倍率表</strong>
          ${isDouble ? '<span class="tv-pay-mod is-double">盈利 ×2</span>' : ''}
          ${isComebackMe ? '<span class="tv-pay-mod is-comeback">17点起 +1×</span>' : ''}
        </div>
        <div class="tv-payout-list">
          ${rows.join('')}
          <div class="tv-payout-row is-bust-row ${activeTier === 'bust' ? 'is-current' : ''}">
            <span class="tv-pay-pts">&gt;21 点</span>
            <strong class="tv-pay-mult">${bustHint}</strong>
          </div>
        </div>
      `;
    },

    validateCustomBet(rawText, tv, self) {
      const trimmed = String(rawText ?? '').trim();
      if (!trimmed) {
        return { valid: false, empty: true, error: '', amount: null };
      }
      if (self.chips <= 0) {
        return { valid: false, empty: false, error: '当前筹码为 0，请先借款或选择观战', amount: null };
      }
      if (self.chips < tv.minimum) {
        return {
          valid: false,
          empty: false,
          error: `筹码不足本轮最低下注（${tv.minimum} 筹码），请选「全押梭哈」`,
          amount: null
        };
      }
      if (!/^\d+$/.test(trimmed)) {
        return { valid: false, empty: false, error: '请输入正整数下注金额', amount: null };
      }
      const num = Number(trimmed);
      if (!Number.isSafeInteger(num) || num <= 0) {
        return { valid: false, empty: false, error: '请输入有效的正整数金额', amount: null };
      }
      if (num < tv.minimum) {
        return { valid: false, empty: false, error: `低于本轮最低下注（${tv.minimum} 筹码）`, amount: null };
      }
      if (num > self.chips) {
        return { valid: false, empty: false, error: `超过本人筹码上限（${self.chips} 筹码）`, amount: null };
      }
      return { valid: true, empty: false, error: '', amount: num };
    },

    renderBottomDock(state, tv, phase) {
      const self = tv.self;
      const mySeat = (tv.seats || []).find((s) => s.playerId === state.me?.id) || null;

      if (!self || !mySeat) {
        this.betDockSig = null;
        this.refs.selfStrip.innerHTML = `<span class="tv-spectator-label">观战席位 · ${UI.escapeHtml(tv.notice)}</span>`;
        this.refs.actionsRow.innerHTML = `<div class="tv-dock-wait">你正在观战本局《全押酒馆》，下局开始自动入座。</div>`;
        return;
      }

      const net = self.chips - self.debt;
      const buffsHtml = [
        self.peek !== null
          ? `<span class="tv-priv-pill is-peek">${Art.renderTrickIcon('peek', 'tv-xs-svg')}<span>偷看下张：${self.peek} 点</span></span>`
          : '',
        self.insured
          ? `<span class="tv-priv-pill is-insure">${Art.renderTrickIcon('insurance', 'tv-xs-svg')}<span>保险生效中</span></span>`
          : '',
        self.following
          ? `<span class="tv-priv-pill is-follow">${Art.renderTrickIcon('follow', 'tv-xs-svg')}<span>跟风生效中</span></span>`
          : '',
        self.borrowed && phase === 'BET'
          ? `<span class="tv-priv-pill is-loan">${Art.renderIouSvg('tv-xs-svg')}<span>本轮已借 +50（欠 +60）</span></span>`
          : ''
      ]
        .filter(Boolean)
        .join('');

      this.refs.selfStrip.innerHTML = `
        <div class="tv-self-balances">
          <span class="tv-bal-item is-chips">${Art.renderChipIcon('gold', 'tv-xs-svg')}我的筹码：<strong>${self.chips}</strong></span>
          <span class="tv-bal-item ${self.debt > 0 ? 'is-debt' : ''}">${Art.renderIouSvg('tv-xs-svg')}债务：<strong>${self.debt}</strong></span>
          <span class="tv-bal-item ${net < 0 ? 'is-neg' : 'is-net'}">净资产：<strong>${net}</strong></span>
        </div>
        <div class="tv-self-buffs">${buffsHtml}</div>
      `;

      const panel = this.refs.actionsRow;

      // 1. BET phase
      if (phase === 'BET') {
        if (mySeat.status === 'ghost') {
          this.betDockSig = null;
          panel.innerHTML = `<div class="tv-dock-wait">你已转入破产观战，待翻牌进入决策阶段即可下「幽灵注」赢取纪念徽章！</div>`;
          return;
        }
        if (self.pending !== null) {
          this.betDockSig = null;
          const pendText =
            self.pending === 'all'
              ? '全押梭哈'
              : self.pending === 'spectate'
                ? '放弃借贷转观战'
                : `${self.pending} 筹码`;
          panel.innerHTML = `
            <div class="tv-dock-submitted">
              <strong>已秘密锁定：${pendText}</strong>
              <span>等待其他赌客提交（${tv.submittedCount} / ${tv.requiredCount}），座位仅显示已下注、不暴露金额</span>
            </div>
          `;
          return;
        }

        // Preserve live custom input & focus when another player submits a bet in the same turnId
        const betDockSig = JSON.stringify([
          tv.turnId,
          self.chips,
          tv.minimum,
          tv.betOptions,
          tv.round,
          tv.totalRounds,
          this.isBusy
        ]);
        if (this.betDockSig === betDockSig && panel.querySelector?.('#tv-custom-bet-input')) {
          return;
        }
        this.betDockSig = betDockSig;

        const isFinale = tv.round === tv.totalRounds;
        const canCustom = self.chips >= tv.minimum && !this.isBusy;
        const boundsText =
          self.chips >= tv.minimum
            ? `最低 ${tv.minimum} 筹码${isFinale ? '（决胜轮最低 20）' : ''} · 上限 ${self.chips} 筹码`
            : self.chips > 0
              ? `筹码 ${self.chips} 低于最低下注 ${tv.minimum}，仅可选择「全押梭哈」`
              : `当前筹码为 0，请先向老板借款或转观战`;

        const fixedBtns = (tv.betOptions || [])
          .map((amt) => {
            const ok = self.chips >= amt && !this.isBusy;
            return `<button type="button" class="tv-bet-btn" data-bet="${amt}" ${ok ? '' : 'disabled'}>下注 ${amt}</button>`;
          })
          .join('');

        const allInDisabled = self.chips <= 0 || this.isBusy;
        const borrowBtn =
          self.chips < 10
            ? `<button type="button" class="tv-borrow-btn" id="tv-btn-borrow" ${
                this.isBusy ? 'disabled' : ''
              }>${Art.renderUiIcon('pouch', 'tv-btn-ic')}<span>向老板借 50（欠 60）</span></button>`
            : '';
        const spectateBtn =
          self.chips === 0
            ? `<button type="button" class="tv-ghost-opt-btn" data-bet="spectate" ${
                this.isBusy ? 'disabled' : ''
              }>${Art.renderUiIcon('ghost', 'tv-btn-ic')}<span>拒借转观战（幽灵注）</span></button>`
            : '';

        panel.innerHTML = `
          <div class="tv-bet-dock">
            <div class="tv-bet-buttons">
              ${fixedBtns}
              <button type="button" class="tv-bet-btn is-allin" data-bet="all" ${
                allInDisabled ? 'disabled' : ''
              }>全押梭哈 (${self.chips})</button>
            </div>
            <div class="tv-custom-bet-wrap">
              <div class="tv-custom-bet-head">
                <label class="tv-custom-bet-label" for="tv-custom-bet-input">自定义下注</label>
                <span class="tv-custom-bet-bounds" id="tv-custom-bet-bounds">${boundsText}</span>
              </div>
              <div class="tv-custom-bet-row">
                <input
                  id="tv-custom-bet-input"
                  class="tv-custom-bet-input"
                  type="text"
                  inputmode="numeric"
                  pattern="[0-9]*"
                  autocomplete="off"
                  placeholder="${canCustom ? `输入 ${tv.minimum}–${self.chips} 的整数` : '当前不可自定义金额'}"
                  ${canCustom ? '' : 'disabled'}
                />
                <button type="button" id="tv-btn-custom-bet" class="tv-custom-bet-confirm" disabled>
                  确认下注
                </button>
              </div>
              <div id="tv-custom-bet-error" class="tv-custom-bet-error hidden" role="alert"></div>
            </div>
            ${borrowBtn || spectateBtn ? `<div class="tv-loan-row">${borrowBtn}${spectateBtn}</div>` : ''}
          </div>
        `;

        const customInput = panel.querySelector('#tv-custom-bet-input');
        const customBtn = panel.querySelector('#tv-btn-custom-bet');
        const customErr = panel.querySelector('#tv-custom-bet-error');

        const syncCustomValidation = () => {
          const val = customInput?.value ?? '';
          this.customBetText = val;
          const check = this.validateCustomBet(val, tv, self);
          if (customBtn) customBtn.disabled = !check.valid || this.isBusy;
          if (customInput) customInput.classList.toggle('is-invalid', !check.empty && !check.valid);
          if (customErr) {
            if (!check.empty && !check.valid) {
              customErr.textContent = check.error;
              customErr.classList.remove('hidden');
            } else {
              customErr.textContent = '';
              customErr.classList.add('hidden');
            }
          }
          return check;
        };

        if (customInput) {
          customInput.value = this.customBetText;
          syncCustomValidation();
          customInput.addEventListener('input', syncCustomValidation);
          customInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              const check = syncCustomValidation();
              if (check.valid && !this.isBusy) {
                this.submitBet(tv.turnId, check.amount);
              }
            }
          });
        }
        customBtn?.addEventListener('click', () => {
          const check = syncCustomValidation();
          if (check.valid && !this.isBusy) {
            this.submitBet(tv.turnId, check.amount);
          }
        });

        panel.querySelectorAll('[data-bet]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const raw = btn.dataset.bet;
            const amount = raw === 'all' || raw === 'spectate' ? raw : Number(raw);
            this.submitBet(tv.turnId, amount);
          });
        });
        panel.querySelector('#tv-btn-borrow')?.addEventListener('click', () => {
          this.submitBorrow(tv.turnId);
        });
        return;
      }

      this.betDockSig = null;

      // 2. DECIDE phase
      if (phase === 'DECIDE') {
        if (mySeat.status === 'ghost') {
          const activeSeats = (tv.seats || []).filter((s) => s.status === 'active');
          if (self.ghostTargetId) {
            const tName = this.findPlayer(state, self.ghostTargetId)?.nickname || '玩家';
            panel.innerHTML = `
              <div class="tv-dock-submitted">
                <strong>已下幽灵注：看好 ${UI.escapeHtml(tName)} 本轮收益最高</strong>
                <span>猜中即可赢得酒馆纪念徽章！</span>
              </div>
            `;
            return;
          }
          panel.innerHTML = `
            <div class="tv-ghost-dock">
              <span class="tv-ghost-prompt">幽灵注：猜本轮哪位在场玩家净收益最高（猜中得纪念徽章）</span>
              <div class="tv-ghost-targets">
                ${activeSeats
                  .map((s) => {
                    const name = this.findPlayer(state, s.playerId)?.nickname || s.playerId;
                    return `<button type="button" class="tv-ghost-target-btn" data-ghost-target="${s.playerId}" ${
                      this.isBusy ? 'disabled' : ''
                    }>${UI.escapeHtml(name)}</button>`;
                  })
                  .join('')}
              </div>
            </div>
          `;
          panel.querySelectorAll('[data-ghost-target]').forEach((btn) => {
            btn.addEventListener('click', () => this.submitGhostBet(tv.turnId, btn.dataset.ghostTarget));
          });
          return;
        }

        if (mySeat.status !== 'active') {
          panel.innerHTML = `<div class="tv-dock-wait">${
            mySeat.status === 'stopped'
              ? `你已在 ${mySeat.stopAt} 点收手，等待其余玩家抉择…`
              : '等待本轮结算…'
          }</div>`;
          return;
        }

        const mult = this.effectiveMultiplier(tv.total || 0, tv, state.me?.id);
        const choiceHtml =
          self.pending !== null
            ? `
              <div class="tv-dock-submitted is-compact">
                <strong>已秘密选择：${self.pending === 'stop' ? '收手落袋' : '继续贪牌'}</strong>
                <span>等待揭晓（${tv.submittedCount}/${tv.requiredCount}），揭晓前仍可打出老千牌</span>
              </div>
            `
            : `
              <div class="tv-decide-pair">
                <button type="button" class="tv-decide-btn is-stop" id="tv-btn-stop" ${
                  this.isBusy ? 'disabled' : ''
                }>
                  ${Art.renderUiIcon('stop', 'tv-big-ic')}
                  <span>收手${self.following ? '（跟风）' : mult == null ? '' : ' (' + mult.toFixed(1) + '×)'}</span>
                </button>
                <button type="button" class="tv-decide-btn is-continue" id="tv-btn-continue" ${
                  this.isBusy ? 'disabled' : ''
                }>
                  ${Art.renderUiIcon('go', 'tv-big-ic')}
                  <span>继续翻牌</span>
                </button>
              </div>
            `;

        const tricks = self.tricks || [];
        const tricksHtml =
          tricks.length > 0
            ? `
              <div class="tv-tricks-dock">
                <span class="tv-tricks-label">老千牌：</span>
                ${tricks
                  .map((card) => {
                    const meta = Art.TRICK_META[card.type] || { name: card.name, short: '' };
                    const isPressPicking = this.pressureCardId === card.id;
                    return `
                      <button
                        type="button"
                        class="tv-trick-btn ${isPressPicking ? 'is-picking' : ''}"
                        data-trick-id="${card.id}"
                        data-trick-type="${card.type}"
                        title="${meta.short}"
                        ${this.isBusy ? 'disabled' : ''}
                      >
                        ${Art.renderTrickIcon(card.type, 'tv-trick-ic')}
                        <span class="tv-trick-copy">
                          <strong>${UI.escapeHtml(card.name)}</strong>
                          <small>${meta.short}</small>
                        </span>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            `
            : `<div class="tv-tricks-empty">本局老千牌已用完</div>`;

        let pressurePickerHtml = '';
        if (this.pressureCardId) {
          const targets = (tv.seats || []).filter(
            (s) => s.playerId !== state.me?.id && s.status === 'active' && s.chips > 0
          );
          pressurePickerHtml = `
            <div class="tv-pressure-bar">
              <span>选择「逼宫」目标（令其下注 +10）：</span>
              ${
                targets.length > 0
                  ? targets
                      .map((t) => {
                        const name = this.findPlayer(state, t.playerId)?.nickname || t.playerId;
                        return `<button type="button" class="tv-pressure-target-btn" data-pressure-target="${t.playerId}">${UI.escapeHtml(name)}（余 ${t.chips}）</button>`;
                      })
                      .join('')
                  : '<span class="tv-pressure-none">当前没有可追加筹码的其他在场玩家</span>'
              }
              <button type="button" class="tv-pressure-cancel" id="tv-btn-cancel-pressure">取消</button>
            </div>
          `;
        }

        panel.innerHTML = `
          <div class="tv-decide-dock">
            ${choiceHtml}
            ${tricksHtml}
            ${pressurePickerHtml}
          </div>
        `;

        panel.querySelector('#tv-btn-stop')?.addEventListener('click', () => {
          this.submitDecide(tv.turnId, 'stop');
        });
        panel.querySelector('#tv-btn-continue')?.addEventListener('click', () => {
          this.submitDecide(tv.turnId, 'continue');
        });
        panel.querySelectorAll('[data-trick-id]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const cardId = btn.dataset.trickId;
            const type = btn.dataset.trickType;
            if (type === 'pressure') {
              this.pressureCardId = this.pressureCardId === cardId ? null : cardId;
              this.render(this.host.getState());
            } else {
              this.submitTrick(tv.turnId, cardId, null, type);
            }
          });
        });
        panel.querySelectorAll('[data-pressure-target]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const cardId = this.pressureCardId;
            this.pressureCardId = null;
            this.submitTrick(tv.turnId, cardId, btn.dataset.pressureTarget, 'pressure');
          });
        });
        panel.querySelector('#tv-btn-cancel-pressure')?.addEventListener('click', () => {
          this.pressureCardId = null;
          this.render(this.host.getState());
        });
        return;
      }

      // 3. BREAK phase (repay debt between rounds)
      if (phase === 'BREAK') {
        const maxRepay = Math.min(self.chips, self.debt);
        const myRes = (tv.results || []).find((r) => r.playerId === state.me?.id);
        const resCopy = myRes
          ? `本轮净收益 ${myRes.profit >= 0 ? '+' : ''}${myRes.profit}（返还 ${myRes.payout}${
              myRes.bonus ? ` + 红运 ${myRes.bonus}` : ''
            }${myRes.interest ? ` · 利息 +${myRes.interest}` : ''}）`
          : '本轮已结算，即将开启下一轮';

        if (maxRepay > 0) {
          const steps = [10, 20, 50].filter((n) => n < maxRepay);
          panel.innerHTML = `
            <div class="tv-break-dock">
              <div class="tv-break-summary">${resCopy}</div>
              <div class="tv-repay-row">
                <span class="tv-repay-label">主动还债（1:1 抵扣，可还 ${maxRepay}）：</span>
                ${steps
                  .map(
                    (n) =>
                      `<button type="button" class="tv-repay-btn" data-repay="${n}" ${
                        this.isBusy ? 'disabled' : ''
                      }>还 ${n}</button>`
                  )
                  .join('')}
                <button type="button" class="tv-repay-btn is-full" data-repay="${maxRepay}" ${
            this.isBusy ? 'disabled' : ''
          }>全额还清 (${maxRepay})</button>
              </div>
            </div>
          `;
          panel.querySelectorAll('[data-repay]').forEach((btn) => {
            btn.addEventListener('click', () => this.submitRepay(tv.turnId, Number(btn.dataset.repay)));
          });
        } else {
          panel.innerHTML = `<div class="tv-dock-wait">${resCopy} · 即将翻开下一轮命运事件…</div>`;
        }
        return;
      }

      // 4. Transitional / Game Over
      const waitMsg = {
        BET_REVEAL: '筹码堆上赌桌，正在揭晓全场下注…',
        DRAW: '庄家正在翻开牌面…',
        CHOICE_REVEAL: '全场同时揭晓收手与继续抉择…',
        GAME_OVER: '8 轮激战落幕，酒馆已按净资产揭晓最终榜！'
      }[phase] || '请稍候…';
      panel.innerHTML = `<div class="tv-dock-wait">${waitMsg}</div>`;
    },

    // ==================== C2S ACTION SUBMISSIONS ====================
    async submitBet(turnId, amount) {
      if (this.isBusy) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('bet', { turnId, amount });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '下注失败', 'danger');
      } else {
        this.customBetText = '';
        this.betDockSig = null;
        SFX.bidLock();
        const myId = this.host.getState()?.me?.id;
        if (myId && amount !== 'spectate') this.flyChipsFromSeats([myId], false);
      }
      this.render(this.host.getState());
    },

    async submitDecide(turnId, choice) {
      if (this.isBusy) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('decide', { turnId, choice });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '提交选择失败', 'danger');
      } else {
        SFX.bidLock();
      }
      this.render(this.host.getState());
    },

    async submitBorrow(turnId) {
      if (this.isBusy) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('borrow', { turnId });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '借款失败', 'danger');
      } else {
        this.playKeeperLoan('你');
      }
      this.render(this.host.getState());
    },

    async submitRepay(turnId, amount) {
      if (this.isBusy) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('repay', { turnId, amount });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '还债失败', 'danger');
      } else {
        SFX.coinSpend();
        UI.showToast(`已偿还 ${amount} 债务`, 'success', 2000);
      }
      this.render(this.host.getState());
    },

    async submitTrick(turnId, cardId, targetId, type) {
      if (this.isBusy || !cardId) return;
      this.isBusy = true;
      const payload = { turnId, cardId };
      if (targetId) payload.targetId = targetId;
      const res = await this.host.emitGameAction('use_trick', payload);
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '使用老千牌失败', 'danger');
      } else if (type === 'peek') {
        SFX.cardFlip();
      } else if (type === 'insurance' || type === 'follow') {
        SFX.shieldBlock();
      }
      this.render(this.host.getState());
    },

    async submitGhostBet(turnId, targetId) {
      if (this.isBusy || !targetId) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction('ghost_bet', { turnId, targetId });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '幽灵注失败', 'danger');
      } else {
        SFX.bidLock();
      }
      this.render(this.host.getState());
    },

    // ==================== GAME OVER STANDINGS ====================
    renderGameOverStandings(state) {
      const tv = state.tavern;
      const standings = tv?.standings || [];
      const winners = (tv?.winnerIds || []).map(
        (id) => this.findPlayer(state, id)?.nickname || id
      );

      const rowsHtml = `
        <div class="tv-gameover-wrap">
          <div class="tv-go-notice">${UI.escapeHtml(tv?.notice || '虚拟筹码，仅供娱乐')}</div>
          <div class="tv-go-table">
            ${standings
              .map((row) => {
                const p = this.findPlayer(state, row.playerId);
                const name = p?.nickname || row.playerId;
                const isChamp = row.rank === 1;
                const isNeg = row.net < 0;
                return `
                  <div class="tv-go-row ${isChamp ? 'is-champ' : ''} ${isNeg ? 'is-neg-debt' : ''}">
                    <span class="tv-go-rank">#${row.rank}</span>
                    <div class="tv-go-name-col">
                      <strong>${UI.escapeHtml(name)}${row.playerId === state.me?.id ? '（你）' : ''}</strong>
                      ${row.label ? `<span class="tv-go-debt-stamp">${UI.escapeHtml(row.label)}</span>` : ''}
                      ${row.badges > 0 ? `<span class="tv-go-badge-chip">幽灵徽章 ×${row.badges}</span>` : ''}
                    </div>
                    <div class="tv-go-nums">
                      <span>筹码 ${row.chips}</span>
                      <span class="${row.debt > 0 ? 'has-debt' : ''}">债务 ${row.debt}</span>
                      <strong class="tv-go-net ${isNeg ? 'is-neg' : ''}">净 ${row.net}</strong>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;

      return {
        avatar: '押',
        title: winners.length > 1 ? `并列酒馆大赢家：${winners.join('、')}` : `酒馆大赢家：${winners[0] || '冠军'}`,
        subtitle: `8 轮落幕 · 按净资产（筹码 − 债务）结算`,
        rowsHtml
      };
    }
  };
})();
