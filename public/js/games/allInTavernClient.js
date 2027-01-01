(() => {
  'use strict';

  const UI = window.PlatformUI || {
    escapeHtml: (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    createEffectTimers: () => ({ after: () => 0, cancel: () => {}, clear: () => {} }),
    showToast: () => {},
    isBotTakeover: () => false,
    renderAvatar: (p) => String(p?.nickname || '?').slice(0, 1)
  };
  const SFX = window.PlatformSFX || {
    tick: () => {}, cardFlip: () => {}, cardFlipCrisp: () => {}, chipStack: () => {},
    allInFanfare: () => {}, coinSpend: () => {}, win: () => {}, questFail: () => {},
    barrelThud: () => {}, starDing: () => {}, bidLock: () => {}, shieldBlock: () => {}
  };
  const Art = window.AllInTavernArt || {
    TRICK_META: {},
    FATE_VISUAL_META: {},
    renderPlayingCard: () => '',
    renderCardBack: () => '',
    renderDenomChip: () => '',
    renderChipIcon: () => '',
    renderBetStack: () => '',
    renderFateIcon: () => '',
    renderFateThumb: () => '',
    renderFateCardHtml: () => '',
    renderTrickIcon: () => '',
    renderKeeperMascot: () => '',
    renderTavernKeeperSvg: () => '',
    renderAleMugSvg: () => '',
    renderIouSvg: () => '',
    renderBustCrossSvg: () => '',
    renderUiIcon: () => ''
  };
  const getAudio = () => window.AllInTavernAudio || null;

  const PHASE_DURATIONS = {
    BET: 30000,
    BET_REVEAL: 1300,
    DRAW: 850,
    DECIDE: 15000,
    CHOICE_REVEAL: 1250,
    BREAK: 12000
  };

  const REDUCED_MOTION_KEY = 'tavern_reduced_motion_v1';
  function readReducedMotion() {
    try {
      const v = localStorage.getItem(REDUCED_MOTION_KEY);
      if (v === '1') return true;
      if (v === '0') return false;
    } catch (_) {}
    return false;
  }
  function saveReducedMotion(val) {
    try { localStorage.setItem(REDUCED_MOTION_KEY, val ? '1' : '0'); } catch (_) {}
  }

  // Round-table radial coordinates (% inside .tv-table-arena) for 2..8 players on desktop
  // Flank seats hug outer wood rim, leaving left bar counter (Keeper), center green baize (Cards),
  // top-center (Brass Counter), and upper-right wall (Oak Drawers) 100% clear with ZERO overlap!
  function getSeatCoords(count) {
    const map = {
      1: [[50, 88]],
      2: [[16, 76], [84, 76]],
      3: [[11, 66], [50, 88], [89, 66]],
      4: [[9, 48], [26, 87], [74, 87], [91, 48]],
      5: [[8, 46], [20, 86], [50, 89], [80, 86], [92, 46]],
      6: [[8, 44], [11, 78], [36, 89], [64, 89], [89, 78], [92, 44]],
      7: [[7, 38], [8, 70], [26, 89], [50, 90], [74, 89], [92, 70], [93, 38]],
      8: [[7, 38], [7, 67], [21, 88], [40, 89], [60, 89], [79, 88], [93, 67], [93, 38]]
    };
    return map[Math.min(8, Math.max(1, count))] || map[8];
  }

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
      this.root = typeof document !== 'undefined' ? document.getElementById('tavern-game-root') : null;
      this.gameAliveBadge = typeof document !== 'undefined' ? document.getElementById('game-alive-badge') : null;
      this.topCountdownPill = typeof document !== 'undefined' ? document.getElementById('top-countdown-pill') : null;
      this.cardGuideList = typeof document !== 'undefined' ? document.getElementById('card-guide-list') : null;

      this.visible = false;
      this.shellMounted = false;
      this.guideRendered = false;
      this.refs = null;

      // Local interactive state
      this.isBusy = false;
      this.reducedMotion = readReducedMotion();
      this.pressureCardId = null;
      this.stagedBet = 10;
      this.stagedBetEdited = false;
      this.keypadOpen = false;
      this.keypadBuffer = '';
      this.allInConfirmOpen = false;
      this.activeDrawer = null; // null | 'payout' | 'rank'
      this.fateModalOpen = false;
      this.trickDetailType = null;
      this.roundPnlDismissedFor = null;
      this.betDockSig = null;

      // Keeper mood & speech bubble (5 distinct poses: focus / deal / smug / shock / cheer)
      this.keeperMood = 'focus';
      this.renderedKeeperMood = null;
      this.keeperHoldUntil = 0;
      this.keeperLine = '欢迎光临地窖酒馆！虚拟筹码，落座开玩！';

      // Reconnect-safe diff trackers
      this.hasSeenState = false;
      this.lastRound = 0;
      this.lastPhase = null;
      this.lastTurnId = null;
      this.lastCardsLen = 0;
      this.lastTotalBeforeDraw = 0;
      this.lastSwapCount = 0;
      this.lastPressuresLen = 0;
      this.lastRevealsLen = 0;
      this.justStoppedIds = new Set();
      this.justBustedIds = new Set();
      this.justFlippedIdx = -1;
      this.slowMoFlip = false;

      // Session match stats (observed strictly from server results for Settlement Podium highlights)
      this.matchStats = {
        maxBet: 0,
        maxBetBy: '',
        bestProfit: 0,
        bestProfitBy: '',
        bustCounts: {},
        allInCount: 0,
        recordedRounds: new Set()
      };

      // Countdown ring
      this.countdownInterval = null;
      this.deadlineAt = null;
      this.countdownTotalMs = 30000;
      this.lastTickSec = null;
    },

    setVisible(visible) {
      this.visible = Boolean(visible);
      if (this.root) this.root.classList.toggle('hidden', !visible);
      getAudio()?.syncAmbient?.(this.visible);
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
      this.allInConfirmOpen = false;
      this.fateModalOpen = false;
      this.trickDetailType = null;
      this.refs?.allInModal?.classList?.add('hidden');
      this.refs?.detailModal?.classList?.add('hidden');
    },

    resetRoomTracking() {
      this.stopCountdown();
      this.hideOverlays();
      this.shellMounted = false;
      this.refs = null;
      this.isBusy = false;
      this.pressureCardId = null;
      this.stagedBet = 10;
      this.stagedBetEdited = false;
      this.keypadOpen = false;
      this.keypadBuffer = '';
      this.allInConfirmOpen = false;
      this.activeDrawer = null;
      this.fateModalOpen = false;
      this.trickDetailType = null;
      this.roundPnlDismissedFor = null;
      this.betDockSig = null;
      this.keeperMood = 'focus';
      this.renderedKeeperMood = null;
      this.keeperHoldUntil = 0;
      this.keeperLine = '欢迎光临地窖酒馆！虚拟筹码，落座开玩！';
      this.hasSeenState = false;
      this.lastRound = 0;
      this.lastPhase = null;
      this.lastTurnId = null;
      this.lastCardsLen = 0;
      this.lastTotalBeforeDraw = 0;
      this.lastSwapCount = 0;
      this.lastPressuresLen = 0;
      this.lastRevealsLen = 0;
      this.justStoppedIds.clear();
      this.justBustedIds.clear();
      this.justFlippedIdx = -1;
      this.slowMoFlip = false;
      this.matchStats = {
        maxBet: 0, maxBetBy: '', bestProfit: 0, bestProfitBy: '',
        bustCounts: {}, allInCount: 0, recordedRounds: new Set()
      };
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

      const tricks = Object.entries(Art.TRICK_META || {});
      const fates = Object.entries(Art.FATE_VISUAL_META || {});
      this.cardGuideList.innerHTML = `
        <div class="tv-guide-wrap">
          <div class="tv-guide-notice">
            ${Art.renderUiIcon('info', 'tv-inline-svg')}
            <strong>虚拟筹码，仅供娱乐</strong>
          </div>
          <div class="tv-guide-box">
            <strong>核心流程（共 8 轮）</strong>
            <p>开局每人 100 筹码、0 债务与 2 张老千牌。每轮公开命运事件 → 30 秒秘密下注 → 连续翻出 2 张起手牌 → 每次 15 秒秘密选择「收手」或「继续」。总点数超 21 则仍在场者爆掉；达到 21 自动满额结算！</p>
            <p>16 点及以下收手返 0.6 倍。17 点起，双倍之夜只翻盈利，绝地翻盘给本轮开局筹码最少者加 1 倍。返还含本金，向下取整。</p>
          </div>
          <div class="tv-guide-box">
            <strong>六种命运之夜</strong>
            <div class="tv-guide-tricks">
              ${fates.map(([id, m]) => `
                <div class="tv-guide-trick-row">
                  <span class="tv-guide-trick-ic">${Art.renderFateThumb ? Art.renderFateThumb(id, 'tv-guide-fate-thumb') : Art.renderFateIcon(id, 'tv-mini-svg')}</span>
                  <div><strong>${m.title} · ${m.badge}</strong><span>${m.detail}</span></div>
                </div>
              `).join('')}
            </div>
          </div>
          <div class="tv-guide-box">
            <strong>五种老千牌（整局不补）</strong>
            <div class="tv-guide-tricks">
              ${tricks.map(([type, meta]) => `
                <div class="tv-guide-trick-row">
                  <span class="tv-guide-trick-ic">${Art.renderTrickIcon(type, 'tv-mini-svg')}</span>
                  <div><strong>${meta.name}</strong><span>${meta.detail || meta.short}</span></div>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    },

    // ==================== PERSISTENT TAVERN SHELL ====================
    ensureShell() {
      if (this.shellMounted && this.root?.querySelector('.tv-shell')) return;
      if (!this.root) return;

      const ico = (name) => (window.PlatformIcons?.svg ? window.PlatformIcons.svg(name) : '');
      this.root.innerHTML = `
        <div class="tv-shell${this.reducedMotion ? ' tv-reduced-motion' : ''}">
          <!-- Illustrated Castle Cellar Tavern Scene Backdrop (WebP <= 400KB + CSS Fallback) -->
          <div class="tv-scene-bg-layer" aria-hidden="true">
            <img id="tv-scene-bg-img" class="tv-scene-bg-img" src="/images/tavern/scene-table.webp" alt="" draggable="false" />
            <div class="tv-scene-vignette"></div>
            <div class="tv-hearth-shimmer"></div>
          </div>

          <!-- Compact Tavern Top Strip (Round / Fate Card Button / Drawers / Audio & Motion) -->
          <header class="tv-top-strip">
            <div class="tv-top-left">
              <span class="tv-round-badge" id="tv-round-badge">第 1 / 8 轮</span>
              <button type="button" class="btn btn-secondary btn-xs tv-fate-pill" id="tv-fate-pill" title="点击查看命运事件卡详情"></button>
              <span class="tv-virtual-notice" id="tv-virtual-notice">虚拟筹码，仅供娱乐</span>
            </div>
            <div class="tv-top-right">
              <span class="tv-phase-pill" id="tv-phase-pill">准备中</span>
              <button type="button" class="btn btn-secondary btn-xs tv-drawer-btn" id="tv-btn-payout-drawer" title="展开完整赔率表">
                <span class="pc-icon-wrap">${Art.renderUiIcon('ladder', 'tv-xs-svg')}</span><span>赔率</span>
              </button>
              <button type="button" class="btn btn-secondary btn-xs tv-drawer-btn" id="tv-btn-rank-drawer" title="查看酒馆筹码木牌榜">
                <span class="pc-icon-wrap">${Art.renderUiIcon('rank', 'tv-xs-svg')}</span><span>榜单</span>
              </button>
              <button type="button" class="btn btn-secondary btn-xs tv-tool-btn hide-xs" id="tv-btn-ambient" title="开关酒馆壁炉环境声"></button>
              <button type="button" class="btn btn-secondary btn-xs tv-tool-btn hide-xs" id="tv-btn-motion" title="开关减少动效"></button>
              <div class="tv-timer-ring-wrap hidden" id="tv-timer-ring-wrap" aria-label="阶段倒计时">
                <svg class="tv-ring-svg" viewBox="0 0 44 44">
                  <circle class="tv-ring-track" cx="22" cy="22" r="18"/>
                  <circle class="tv-ring-fill" id="tv-ring-fill" cx="22" cy="22" r="18"/>
                </svg>
                <span class="tv-ring-num" id="tv-ring-num">30</span>
              </div>
            </div>
          </header>

          <!-- Main Tavern Playable Stage (Bar Keeper + Green Baize Table + Radial Seats) -->
          <div class="tv-stage-wrap" id="tv-stage-wrap">
            <!-- Tavern Keeper Mascot Hosting Behind the Bar Counter (4 Illustrated Poses + Bar Rail) -->
            <div class="tv-keeper-host" id="tv-keeper-host">
              <div class="tv-keeper-podium">
                <div class="tv-keeper-avatar" id="tv-keeper-avatar"></div>
                <div class="tv-keeper-bar-rail" aria-hidden="true"></div>
              </div>
              <div class="tv-keeper-bubble" id="tv-keeper-bubble">欢迎光临地窖酒馆！</div>
            </div>

            <!-- Central Sculpted Table Play Area -->
            <div class="tv-table-arena" id="tv-table-arena">
              <!-- Top-Center Brass Counter & Risk Bar (ALWAYS visible — NEVER covered by overlays or Keeper!) -->
              <div class="tv-top-counter-bar" id="tv-gauge-wrap">
                <div class="tv-brass-counter" id="tv-brass-counter">
                  <span class="tv-brass-label">桌面点数</span>
                  <strong class="tv-gauge-total" id="tv-gauge-total">0 点</strong>
                  <span class="tv-live-mult-badge" id="tv-live-mult-badge">×0.6</span>
                </div>
                <div class="tv-gauge-compact">
                  <div class="tv-gauge-status" id="tv-gauge-status">等待翻牌</div>
                  <div class="tv-gauge-track">
                    <div class="tv-zone tv-zone-safe"><span>≤16</span></div>
                    <div class="tv-zone tv-zone-warm"><span>17–20</span></div>
                    <div class="tv-zone tv-zone-gold"><span>21</span></div>
                    <div class="tv-zone tv-zone-bust"><span>爆</span></div>
                    <div class="tv-gauge-pointer" id="tv-gauge-pointer" style="left:0%"></div>
                  </div>
                </div>
              </div>

              <!-- Green Baize Tabletop Center: Deck + Played Physical Cards + Chip Pot (Directly on the felt!) -->
              <div class="tv-felt-center" id="tv-felt-center">
                <div class="tv-center-stage">
                  <div class="tv-deck-box" id="tv-deck-box">
                    <div class="tv-deck-pile">
                      <div class="tv-deck-layer l2"></div>
                      <div class="tv-deck-layer l1"></div>
                      <div class="tv-deck-top">${Art.renderCardBack('tv-deck-card-svg')}</div>
                    </div>
                    <span class="tv-deck-caption" id="tv-deck-caption">余 40 张</span>
                  </div>

                  <div class="tv-cards-zone" id="tv-cards-zone"></div>

                  <div class="tv-pot-box" id="tv-pot-box">
                    <div class="tv-pot-chips" id="tv-pot-chips">${Art.renderChipIcon('gold', 'tv-pot-chip-svg')}</div>
                    <div class="tv-pot-meta">
                      <span class="tv-pot-label" id="tv-pot-label">桌面总注</span>
                      <strong class="tv-pot-amount" id="tv-pot-amount">0</strong>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Radial Around-the-Table Player Seats -->
              <div class="tv-seats-grid" id="tv-seats-grid"></div>
            </div>

            <!-- Collapsible Side Drawer: Full Payout Ladder (Hidden by Default — Clean Table!) -->
            <aside class="tv-side-drawer hidden" id="tv-payout-drawer" aria-label="完整赔付倍率表">
              <div class="tv-drawer-head">
                <strong>完整赔付倍率表</strong>
                <button type="button" class="pc-modal-close tv-drawer-close" data-close-drawer aria-label="关闭">${ico('close')}</button>
              </div>
              <div class="tv-payout-board" id="tv-payout-board"></div>
            </aside>

            <!-- Collapsible Side Drawer: Wooden Plaque Leaderboard (No Spreadsheet Lines!) -->
            <aside class="tv-side-drawer hidden" id="tv-rank-drawer" aria-label="酒馆筹码木牌榜">
              <div class="tv-drawer-head">
                <strong>酒馆筹码木牌榜</strong>
                <button type="button" class="pc-modal-close tv-drawer-close" data-close-drawer aria-label="关闭">${ico('close')}</button>
              </div>
              <div class="tv-rank-plaques" id="tv-rank-plaques"></div>
            </aside>
          </div>

          <!-- Bar-Counter Bottom Dock (Balance / Current Bet / Potential Payout + Physical Chips + Actions) -->
          <section class="tv-bottom-dock" id="tv-bottom-dock">
            <div class="tv-self-strip" id="tv-self-strip"></div>
            <div class="tv-actions-row" id="tv-actions-row"></div>
          </section>

          <!-- Chip Flight & Drama FX Layers (Persistent across room_state updates!) -->
          <div class="tv-chip-flight-layer" id="tv-chip-flight-layer" aria-hidden="true"></div>
          <div class="tv-fx-layer" id="tv-fx-layer" aria-live="polite"></div>

          <!-- All-In 2-Step Confirmation Modal (Unified Platform Cream-Wood Modal Style) -->
          <div class="modal-backdrop hidden tv-local-modal" id="tv-allin-modal" role="dialog" aria-modal="true">
            <div class="modal-box modal-danger tv-confirm-box">
              <button type="button" class="pc-modal-close" id="tv-allin-close" aria-label="关闭">${ico('close')}</button>
              <div class="tv-confirm-art">${Art.renderChipIcon('crimson', 'tv-confirm-chip-svg')}</div>
              <h2 class="modal-title" id="tv-allin-title">全押 100 筹码？</h2>
              <p class="modal-subtitle" id="tv-allin-desc">确认后将押上你本轮全部可用筹码，赢则满载而归、爆牌则血本无归！</p>
              <div class="modal-actions center">
                <button type="button" class="btn btn-secondary" id="tv-allin-cancel">再想想</button>
                <button type="button" class="btn btn-danger" id="tv-allin-confirm">确认全押梭哈</button>
              </div>
            </div>
          </div>

          <!-- Fate Card / Trick Card Detail Inspection Modal -->
          <div class="modal-backdrop hidden tv-local-modal" id="tv-detail-modal" role="dialog" aria-modal="true">
            <div class="modal-box tv-detail-box">
              <button type="button" class="pc-modal-close" id="tv-detail-close" aria-label="关闭">${ico('close')}</button>
              <div id="tv-detail-body"></div>
            </div>
          </div>
        </div>
      `;

      const q = (sel) => this.root.querySelector(sel);
      this.refs = {
        shell: q('.tv-shell'),
        sceneBgImg: q('#tv-scene-bg-img'),
        roundBadge: q('#tv-round-badge'),
        fatePill: q('#tv-fate-pill'),
        virtualNotice: q('#tv-virtual-notice'),
        phasePill: q('#tv-phase-pill'),
        btnPayoutDrawer: q('#tv-btn-payout-drawer'),
        btnRankDrawer: q('#tv-btn-rank-drawer'),
        btnAmbient: q('#tv-btn-ambient'),
        btnMotion: q('#tv-btn-motion'),
        timerWrap: q('#tv-timer-ring-wrap'),
        ringFill: q('#tv-ring-fill'),
        ringNum: q('#tv-ring-num'),
        stageWrap: q('#tv-stage-wrap'),
        keeperHost: q('#tv-keeper-host'),
        keeperAvatar: q('#tv-keeper-avatar'),
        keeperBubble: q('#tv-keeper-bubble'),
        tableArena: q('#tv-table-arena'),
        feltCenter: q('#tv-felt-center'),
        brassCounter: q('#tv-brass-counter'),
        gaugeTotal: q('#tv-gauge-total'),
        liveMultBadge: q('#tv-live-mult-badge'),
        gaugeStatus: q('#tv-gauge-status'),
        gaugePointer: q('#tv-gauge-pointer'),
        deckBox: q('#tv-deck-box'),
        deckCaption: q('#tv-deck-caption'),
        cardsZone: q('#tv-cards-zone'),
        potBox: q('#tv-pot-box'),
        potChips: q('#tv-pot-chips'),
        potLabel: q('#tv-pot-label'),
        potAmount: q('#tv-pot-amount'),
        seatsGrid: q('#tv-seats-grid'),
        payoutDrawer: q('#tv-payout-drawer'),
        payoutBoard: q('#tv-payout-board'),
        rankDrawer: q('#tv-rank-drawer'),
        rankPlaques: q('#tv-rank-plaques'),
        selfStrip: q('#tv-self-strip'),
        actionsRow: q('#tv-actions-row'),
        chipFlight: q('#tv-chip-flight-layer'),
        stageFx: q('#tv-fx-layer'),
        allInModal: q('#tv-allin-modal'),
        allInTitle: q('#tv-allin-title'),
        allInDesc: q('#tv-allin-desc'),
        allInCancel: q('#tv-allin-cancel'),
        allInClose: q('#tv-allin-close'),
        allInConfirm: q('#tv-allin-confirm'),
        detailModal: q('#tv-detail-modal'),
        detailClose: q('#tv-detail-close'),
        detailBody: q('#tv-detail-body')
      };

      // Graceful image fallback (never white screen!)
      this.refs.sceneBgImg?.addEventListener('error', () => {
        this.refs?.shell?.classList?.add('is-bg-fallback');
      });
      this.refs.sceneBgImg?.addEventListener('load', () => {
        this.refs?.shell?.classList?.remove('is-bg-fallback');
      });

      // Audio unlock on first tavern gesture
      this.refs.shell?.addEventListener('pointerdown', () => {
        getAudio()?.unlock?.();
        getAudio()?.syncAmbient?.(this.visible);
      }, { passive: true });

      // Side drawers (Payout Ladder / Wooden Plaque Leaderboard)
      this.refs.btnPayoutDrawer?.addEventListener('click', () => this.toggleDrawer('payout'));
      this.refs.btnRankDrawer?.addEventListener('click', () => this.toggleDrawer('rank'));
      this.root.querySelectorAll('[data-close-drawer]').forEach((b) => {
        b.addEventListener('click', () => this.toggleDrawer(null));
      });

      // Ambient & Reduced-motion toggles
      this.refs.btnAmbient?.addEventListener('click', () => {
        const on = getAudio()?.toggleAmbient?.(this.visible);
        this.syncToolbarButtons();
        UI.showToast(on ? '酒馆壁炉环境声已开启' : '酒馆壁炉环境声已关闭', 'info', 1800);
      });
      this.refs.btnMotion?.addEventListener('click', () => {
        this.reducedMotion = !this.reducedMotion;
        saveReducedMotion(this.reducedMotion);
        this.refs?.shell?.classList?.toggle('tv-reduced-motion', this.reducedMotion);
        this.syncToolbarButtons();
        UI.showToast(this.reducedMotion ? '已开启减少动效模式' : '已恢复完整酒馆演出动效', 'info', 1800);
      });

      // Click Fate Card pill -> open illustrated Fate Detail Modal
      this.refs.fatePill?.addEventListener('click', () => {
        const ev = this.host?.getState?.()?.tavern?.event;
        if (!ev) return;
        this.openDetailModal(Art.renderFateCardHtml(ev, { large: true }));
      });
      this.refs.detailClose?.addEventListener('click', () => this.closeDetailModal());
      this.refs.detailModal?.addEventListener('click', (e) => {
        if (e.target === this.refs.detailModal) this.closeDetailModal();
      });

      // All-In 2-Step Confirmation Modal
      const closeAllIn = () => {
        this.allInConfirmOpen = false;
        this.refs?.allInModal?.classList?.add('hidden');
      };
      this.refs.allInCancel?.addEventListener('click', closeAllIn);
      this.refs.allInClose?.addEventListener('click', closeAllIn);
      this.refs.allInModal?.addEventListener('click', (e) => {
        if (e.target === this.refs.allInModal) closeAllIn();
      });
      this.refs.allInConfirm?.addEventListener('click', () => {
        const st = this.host?.getState?.();
        const turnId = st?.tavern?.turnId;
        closeAllIn();
        if (turnId) {
          getAudio()?.allInConfirm?.();
          this.submitBet(turnId, 'all');
        }
      });

      this.syncToolbarButtons();
      this.updateKeeperDisplay();
      this.shellMounted = true;
    },

    syncToolbarButtons() {
      const ico = (name) => (window.PlatformIcons?.inline ? window.PlatformIcons.inline(name) : '');
      if (this.refs?.btnAmbient) {
        const on = getAudio() ? getAudio().isAmbientEnabled() : true;
        this.refs.btnAmbient.innerHTML = `${ico('flame')}环境声: ${on ? '开' : '关'}`;
        this.refs.btnAmbient.setAttribute('aria-pressed', String(on));
      }
      if (this.refs?.btnMotion) {
        this.refs.btnMotion.innerHTML = this.reducedMotion
          ? `${ico('feather')}减动效: 开`
          : `${ico('spark')}动效: 开`;
        this.refs.btnMotion.setAttribute('aria-pressed', String(this.reducedMotion));
      }
      this.refs?.btnPayoutDrawer?.classList?.toggle('is-drawer-active', this.activeDrawer === 'payout');
      this.refs?.btnRankDrawer?.classList?.toggle('is-drawer-active', this.activeDrawer === 'rank');
    },

    toggleDrawer(which) {
      this.activeDrawer = this.activeDrawer === which ? null : which;
      this.refs?.payoutDrawer?.classList?.toggle('hidden', this.activeDrawer !== 'payout');
      this.refs?.rankDrawer?.classList?.toggle('hidden', this.activeDrawer !== 'rank');
      this.syncToolbarButtons();
    },

    openDetailModal(html) {
      if (!this.refs?.detailModal || !this.refs?.detailBody) return;
      this.refs.detailBody.innerHTML = html;
      this.refs.detailModal.classList.remove('hidden');
    },

    closeDetailModal() {
      this.refs?.detailModal?.classList?.add('hidden');
    },

    setKeeperMood(mood, line, revertMs = 3400, { priority = 1 } = {}) {
      // Strictly synchronize pose with dramatic speech text (NEVER text-only desync!)
      let resolved = mood === 'idle' ? 'focus' : (mood || 'focus');
      if (line && /(吃惊|全押|梭哈|屏息|心跳|换了牌|贪牌)/.test(line)) {
        resolved = 'shock';
        priority = Math.max(priority, 2);
      } else if (line && /(爆牌|欠条|借入|逼宫)/.test(line)) {
        resolved = 'smug';
        priority = Math.max(priority, 2);
      } else if (line && /(满贯|欢呼|落幕|收手|双倍之夜)/.test(line)) {
        resolved = 'cheer';
        priority = Math.max(priority, 2);
      }

      const now = Date.now();
      // Do not allow a routine low-priority tick to stomp a high-priority reaction mid-hold!
      if (priority < 2 && now < this.keeperHoldUntil) {
        if (line) {
          this.keeperLine = line;
          if (this.refs?.keeperBubble) this.refs.keeperBubble.textContent = line;
        }
        return;
      }

      this.keeperMood = resolved;
      if (priority >= 2) {
        this.keeperHoldUntil = now + Math.min(2600, revertMs > 0 ? revertMs : 2600);
      }
      if (line) this.keeperLine = line;
      this.updateKeeperDisplay();

      // Mirror keeper short commentary into top in-flow live ticker when active
      if (line && typeof document !== 'undefined') {
        const ticker = document.getElementById('pc-live-ticker');
        const tickerText = document.getElementById('pc-live-ticker-text');
        if (ticker && tickerText && this.visible) {
          tickerText.innerHTML = `<span class="tv-ticker-keeper-tag">掌柜</span>${UI.escapeHtml(line)}`;
          ticker.classList.remove('hidden');
        }
      }
      if (resolved !== 'focus' && revertMs > 0) {
        const tokenPose = resolved;
        this.fxTimers.after(() => {
          if (this.keeperMood === tokenPose) {
            this.keeperMood = 'focus';
            this.keeperHoldUntil = 0;
            this.updateKeeperDisplay();
          }
        }, revertMs);
      }
    },

    updateKeeperDisplay() {
      if (!this.refs?.keeperAvatar) return;
      const targetMood = this.keeperMood === 'idle' ? 'focus' : (this.keeperMood || 'focus');
      if (this.renderedKeeperMood !== targetMood) {
        this.renderedKeeperMood = targetMood;
        this.refs.keeperAvatar.innerHTML = Art.renderKeeperMascot(targetMood);
        const fig = this.refs.keeperAvatar.querySelector?.('.tv-keeper-figure');
        if (fig && !this.reducedMotion) {
          fig.classList.add('is-pose-pop');
          this.fxTimers.after(() => fig.classList.remove('is-pose-pop'), 380);
        }
      }
      if (this.refs.keeperBubble) {
        this.refs.keeperBubble.textContent = this.keeperLine;
      }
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
        this.refs?.timerWrap?.classList?.add('hidden');
        return;
      }

      const circ = 2 * Math.PI * 18;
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

    // ==================== DRAMA PERFORMANCES (SKIPPABLE, SERVER-EVENT DRIVEN) ====================
    showStageBanner(html, durationMs = 2100, { skippable = true, persistent = false } = {}) {
      if (!this.refs?.stageFx) return;
      const el = document.createElement('div');
      el.className = 'tv-fx-popup';
      el.innerHTML = `${html}${skippable ? '<button type="button" class="btn btn-secondary btn-xs tv-fx-skip-btn" data-skip-fx>跳过</button>' : ''}`;
      el.querySelector('[data-skip-fx]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        el.remove();
      });
      this.refs.stageFx.replaceChildren(el);
      if (!persistent) {
        this.fxTimers.after(() => {
          if (el.parentNode === this.refs?.stageFx) el.remove();
        }, this.reducedMotion ? Math.min(1100, durationMs) : durationMs);
      }
    },

    playFateFlip(event, round, isFinale) {
      if (!event) return;
      getAudio()?.flipCard?.();
      const isDouble = event.id === 'double';
      if (isDouble && !this.reducedMotion) {
        getAudio()?.doubleShake?.();
        this.triggerTableShake();
      }
      this.setKeeperMood(
        isDouble ? 'cheer' : 'deal',
        isFinale ? '第 8 轮终局双倍之夜！押上全部勇气吧！' : `第 ${round} 轮揭开【${event.name}】！`
      );
      this.showStageBanner(
        `
        <div class="tv-fate-stage-wrap ${isFinale ? 'is-finale' : ''}">
          <div class="tv-fate-stage-kicker">${
            isFinale ? '最终决胜 · 第 8 轮双倍之夜' : `第 ${round} 轮 · 命运卡牌翻开`
          }</div>
          ${Art.renderFateCardHtml(event, { large: true })}
        </div>
      `,
        2150
      );
    },

    triggerTableShake() {
      if (this.reducedMotion || !this.refs?.tableArena) return;
      this.refs.tableArena.classList.remove('tv-table-shake');
      void this.refs.tableArena.offsetWidth;
      this.refs.tableArena.classList.add('tv-table-shake');
      this.fxTimers.after(() => this.refs?.tableArena?.classList?.remove('tv-table-shake'), 520);
    },

    playAllInBanner(names) {
      getAudio()?.allInConfirm?.();
      this.triggerTableShake();
      const first = names[0] || '赌客';
      this.setKeeperMood('shock', `${names.join('、')} 全押梭哈了！全桌屏息！`, 3600);
      this.showStageBanner(
        `
        <div class="tv-allin-stage-banner">
          <div class="tv-allin-kicker">孤注一掷 · 全场屏息</div>
          <div class="tv-allin-main">
            ${Art.renderChipIcon('crimson', 'tv-allin-chip-svg')}
            <span>全押梭哈！</span>
            ${Art.renderChipIcon('crimson', 'tv-allin-chip-svg')}
          </div>
          <div class="tv-allin-who">${UI.escapeHtml(names.join('、'))} 押上了全部筹码！（${UI.escapeHtml(first)} 好胆色！）</div>
        </div>
      `,
        2100
      );
    },

    playKeeperLoan(borrowerLabel) {
      getAudio()?.borrowPouch?.();
      this.setKeeperMood('smug', `${borrowerLabel} 签了酒馆欠条，掌柜奉上 50 筹码！`, 3200);
      this.showStageBanner(
        `
        <div class="tv-keeper-stage-card">
          <div class="tv-keeper-art">${Art.renderKeeperMascot('smug', 'tv-keeper-big-svg')}</div>
          <div class="tv-keeper-copy">
            <span class="tv-keeper-kicker">酒馆掌柜递出钱袋</span>
            <strong>${UI.escapeHtml(borrowerLabel)} 借入 +50 筹码</strong>
            <span class="tv-keeper-debt">贴上红色欠条：债务 +60</span>
          </div>
        </div>
      `,
        2100
      );
    },

    playSwapAlert() {
      getAudio()?.flipCard?.();
      this.refs?.deckBox?.classList?.remove('is-shuffling');
      void this.refs?.deckBox?.offsetWidth;
      this.refs?.deckBox?.classList?.add('is-shuffling');
      this.setKeeperMood('shock', '嘘……刚才有人趁烛影摇晃换了牌！', 2800);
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
        1800
      );
    },

    playPressureAlert(targetName, amount) {
      getAudio()?.doubleShake?.();
      this.triggerTableShake();
      this.setKeeperMood('smug', `${targetName} 被老千逼宫，被迫再加 ${amount} 筹码！`, 3000);
      this.showStageBanner(
        `
        <div class="tv-event-toast-card is-pressure">
          ${Art.renderTrickIcon('pressure', 'tv-toast-svg')}
          <div>
            <strong>逼宫生效 · 筹码加注！</strong>
            <span>${UI.escapeHtml(targetName)} 被迫追加下注 +${amount} 筹码</span>
          </div>
        </div>
      `,
        1850
      );
    },

    playJackpot21() {
      getAudio()?.jackpot21?.();
      this.setKeeperMood('cheer', '21 点满贯！酒馆欢呼，掌柜掏光钱箱啦！', 4000);
      const confetti = typeof document !== 'undefined' ? document.getElementById('confetti-layer') : null;
      if (confetti && !this.reducedMotion) {
        UI.startConfetti?.(confetti, { mode: 'storybook_win' });
        this.fxTimers.after(() => UI.stopConfetti?.(confetti), 2500);
      }
      this.showStageBanner(
        `
        <div class="tv-allin-stage-banner is-jackpot">
          <div class="tv-allin-kicker">酒馆沸腾 · 完美 21 点</div>
          <div class="tv-allin-main">
            ${Art.renderUiIcon('crown', 'tv-allin-chip-svg')}
            <span>21 点满贯达成！</span>
            ${Art.renderUiIcon('crown', 'tv-allin-chip-svg')}
          </div>
          <div class="tv-allin-who">所有仍在场玩家按最高倍率收走巨额筹码！</div>
        </div>
      `,
        2300
      );
    },

    playBustDrama(bustedNames) {
      getAudio()?.bustCrash?.();
      this.triggerTableShake();
      this.setKeeperMood('smug', `爆牌啦！${bustedNames.slice(0, 2).join('、')} 的筹码归酒馆保管！`, 3400);
      this.showStageBanner(
        `
        <div class="tv-bust-stage-stamp">
          ${Art.renderBustCrossSvg('tv-bust-big-cross')}
          <div>
            <strong>超过 21 点 · 爆牌！</strong>
            <span>${UI.escapeHtml(bustedNames.join('、'))} 仍在场被震出局，筹码由掌柜收走</span>
          </div>
        </div>
      `,
        1900
      );
    },

    showRoundPnlBoard(state, tv) {
      const results = tv.results || [];
      if (!results.length) return;
      const pnlKey = `${tv.round}_${tv.turnId}`;
      if (this.roundPnlDismissedFor === pnlKey) return;

      const winners = results.filter((r) => r.profit > 0).map((r) => r.playerId);
      const losers = results.filter((r) => r.profit < 0).map((r) => r.playerId);
      if (winners.length > 0) {
        getAudio()?.payoutCoins?.();
        this.fxTimers.after(() => this.flyChipsBetweenPotAndSeats(winners, 'toSeats'), 120);
      }
      if (losers.length > 0) {
        this.fxTimers.after(() => this.flyChipsBetweenPotAndSeats(losers, 'toBar'), 180);
      }

      const rowsHtml = results
        .map((r) => {
          const p = this.findPlayer(state, r.playerId);
          const name = p?.nickname || r.playerId;
          const isWin = r.profit > 0;
          const isLoss = r.profit < 0;
          const sign = r.profit > 0 ? '+' : '';
          return `
            <div class="tv-pnl-row ${isWin ? 'is-win' : isLoss ? 'is-loss' : 'is-even'}">
              <div class="tv-pnl-who">
                ${UI.renderAvatar(p || { nickname: name }, { isMe: r.playerId === state.me?.id, size: 'xs', prefix: 'pnl' })}
                <strong>${UI.escapeHtml(name)}</strong>
                ${r.paidAt != null ? `<span class="tv-pnl-at">${r.paidAt}点</span>` : '<span class="tv-pnl-at is-bust">爆</span>'}
              </div>
              <div class="tv-pnl-nums">
                <strong class="tv-pnl-delta">${sign}${r.profit}</strong>
                ${r.bonus > 0 ? `<span class="tv-pnl-tag">红+${r.bonus}</span>` : ''}
                ${r.interest > 0 ? `<span class="tv-pnl-tag is-int">息-${r.interest}</span>` : ''}
              </div>
            </div>
          `;
        })
        .join('');

      this.showStageBanner(
        `
        <div class="tv-pnl-card ${results.length > 4 ? 'is-two-col' : ''}">
          <div class="tv-pnl-head">
            <strong>第 ${tv.round} 轮 · 酒馆盈亏牌</strong>
            <span>桌面点数 ${tv.total || 0} 点</span>
          </div>
          <div class="tv-pnl-list">${rowsHtml}</div>
        </div>
      `,
        4600,
        { skippable: true }
      );
      this.refs?.stageFx?.querySelector('[data-skip-fx]')?.addEventListener('click', () => {
        this.roundPnlDismissedFor = pnlKey;
      });
    },

    flyChipsBetweenPotAndSeats(playerIds, mode = 'toPot', denomColor = 'gold') {
      if (this.reducedMotion) return;
      if (!this.refs?.chipFlight || !this.refs?.potBox || !this.refs?.shell) return;
      const shellRect = this.refs.shell.getBoundingClientRect();
      const potRect = this.refs.potBox.getBoundingClientRect();
      const barRect = this.refs.keeperHost?.getBoundingClientRect() || potRect;
      const potX = potRect.left + potRect.width / 2 - shellRect.left;
      const potY = potRect.top + potRect.height / 2 - shellRect.top;
      const barX = barRect.left + barRect.width / 2 - shellRect.left;
      const barY = barRect.top + barRect.height / 2 - shellRect.top;

      playerIds.forEach((pid, i) => {
        const seatEl = this.refs.seatsGrid?.querySelector(`[data-player-id="${pid}"]`);
        if (!seatEl) return;
        const sRect = seatEl.getBoundingClientRect();
        const sx = sRect.left + sRect.width / 2 - shellRect.left;
        const sy = sRect.top + sRect.height / 2 - shellRect.top;

        let startX = sx, startY = sy, endX = potX, endY = potY;
        let color = denomColor;
        if (mode === 'toSeats') {
          startX = potX; startY = potY; endX = sx; endY = sy; color = 'gold';
        } else if (mode === 'toBar') {
          startX = sx; startY = sy; endX = barX; endY = barY; color = 'crimson';
        }

        const chip = document.createElement('div');
        chip.className = `tv-flying-chip is-mode-${mode}`;
        chip.innerHTML = Art.renderChipIcon(color, 'tv-fly-svg');
        chip.style.left = `${startX}px`;
        chip.style.top = `${startY}px`;
        chip.style.setProperty('--dx', `${endX - startX}px`);
        chip.style.setProperty('--dy', `${endY - startY}px`);
        chip.style.animationDelay = `${i * 55}ms`;
        this.refs.chipFlight.appendChild(chip);
        this.fxTimers.after(() => chip.remove(), 840 + i * 55);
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

    // Single authoritative source of truth shared by BOTH the central brass counter
    // AND the bottom potential-payout bar — guaranteed identical in every phase!
    getLiveMultiplierInfo(state, tv, phase) {
      const myId = state.me?.id;
      const total = tv.total || 0;
      const insuredNight = tv.event?.id === 'insurance';
      let bustHint = insuredNight || tv.self?.insured ? '返50%' : '不返注';
      if (insuredNight && tv.self?.insured) bustHint = '返75%';
      const myRes = (tv.results || []).find((r) => r.playerId === myId) || null;
      if (tv.self?.following) {
        if (!myRes) bustHint = '跟风待定';
        else if (myRes.stopAt == null && myRes.paidAt != null) bustHint = `按${myRes.paidAt}点`;
      }

      if (total === 0 || phase === 'BET' || phase === 'BET_REVEAL') {
        const r17 = this.effectiveMultiplier(17, tv, myId);
        const r21 = this.effectiveMultiplier(21, tv, myId);
        const badgeText =
          r17 != null && r21 != null
            ? `×${r17.toFixed(1)}~×${r21.toFixed(1)}`
            : '×1.3~×5.0';
        return {
          badgeText,
          badgeTone: '',
          bustHint,
          calcPayout: (bet) =>
            bet > 0 && r17 != null && r21 != null
              ? `${Math.floor(bet * r17)}~${Math.floor(bet * r21)}`
              : '0'
        };
      }

      if (total > 21) {
        return {
          badgeText: bustHint,
          badgeTone: 'is-bust',
          bustHint,
          calcPayout: (bet) => {
            if (myRes) return String(myRes.payout);
            if (bet <= 0) return '0';
            if (bustHint === '返75%') return String(Math.floor((3 * bet) / 4));
            if (bustHint === '返50%') return String(Math.floor(bet / 2));
            return '0';
          }
        };
      }

      // Active or settled 1..21 points (DRAW, DECIDE, CHOICE_REVEAL, BREAK, GAME_OVER)
      const curMult = this.effectiveMultiplier(total, tv, myId);
      return {
        badgeText: curMult == null ? '—' : `×${curMult.toFixed(1)}`,
        badgeTone: total === 21 ? 'is-gold' : total >= 17 ? 'is-warm' : '',
        bustHint,
        calcPayout: (bet) => {
          if (myRes && (phase === 'BREAK' || phase === 'GAME_OVER')) return String(myRes.payout);
          return bet > 0 && curMult != null ? String(Math.floor(bet * curMult)) : '0';
        }
      };
    },

    // Viewer-anchored payout & multiplier readout sharing the EXACT same effectiveMultiplier & server rules!
    // Once viewer locks in (stopped) or busts, bottom potential payout FREEZES to their locked/busted return
    // and NEVER drifts upward as the table continues drawing!
    getSelfPayoutInfo(state, tv, phase, activeBet) {
      const myId = state.me?.id;
      const mySeat = (tv.seats || []).find((s) => s.playerId === myId) || null;
      const myRes = (tv.results || []).find((r) => r.playerId === myId) || null;
      const tableInfo = this.getLiveMultiplierInfo(state, tv, phase);

      // 1. Viewer ALREADY STOPPED / LOCKED (including 21-point auto-stop!) -> FREEZE!
      if (mySeat && mySeat.status === 'stopped' && mySeat.stopAt != null) {
        if (tv.self?.following) {
          if (myRes && myRes.paidAt != null) {
            const fm = this.effectiveMultiplier(myRes.paidAt, tv, myId);
            return {
              label: '已锁定返还',
              payoutText: String(myRes.payout),
              badgeText: fm != null ? `跟风 ×${fm.toFixed(1)}` : `按${myRes.paidAt}点`,
              badgeTone: 'is-locked',
              isLocked: true,
              lockedPoints: myRes.paidAt
            };
          }
          return {
            label: '跟风待定',
            payoutText: '待定',
            badgeText: '已锁定 · 跟风待定',
            badgeTone: 'is-locked',
            isLocked: true,
            lockedPoints: mySeat.stopAt
          };
        }

        const lockedPts = mySeat.stopAt;
        const lockedMult = this.effectiveMultiplier(lockedPts, tv, myId);
        const lockedPayout =
          myRes != null
            ? myRes.payout
            : activeBet > 0 && lockedMult != null
              ? Math.floor(activeBet * lockedMult)
              : 0;
        return {
          label: phase === 'BREAK' || phase === 'GAME_OVER' ? '本轮返还' : '已锁定赔付',
          payoutText: String(lockedPayout),
          badgeText:
            lockedMult != null
              ? `已锁定 ×${lockedMult.toFixed(1)}`
              : `已锁定 ${lockedPts}点`,
          badgeTone: lockedPts === 21 ? 'is-gold is-locked' : 'is-locked',
          isLocked: true,
          lockedPoints: lockedPts
        };
      }

      // 2. Viewer BUSTED -> Strictly 0 (or exact server insured / follow return)!
      if (mySeat && mySeat.status === 'bust') {
        if (tv.self?.following) {
          if (myRes && myRes.paidAt != null) {
            const fm = this.effectiveMultiplier(myRes.paidAt, tv, myId);
            return {
              label: '跟风返还',
              payoutText: String(myRes.payout),
              badgeText: fm != null ? `跟风 ×${fm.toFixed(1)}` : `按${myRes.paidAt}点`,
              badgeTone: 'is-locked',
              isLocked: true,
              lockedPoints: myRes.paidAt
            };
          }
          return {
            label: '跟风待定',
            payoutText: '待定',
            badgeText: '已爆牌 · 跟风待定',
            badgeTone: 'is-bust',
            isLocked: true,
            lockedPoints: null
          };
        }

        let bustPayout = 0;
        if (myRes != null) {
          bustPayout = myRes.payout;
        } else if (activeBet > 0) {
          if (tableInfo.bustHint === '返75%') bustPayout = Math.floor((3 * activeBet) / 4);
          else if (tableInfo.bustHint === '返50%') bustPayout = Math.floor(activeBet / 2);
        }
        return {
          label: '已爆牌返还',
          payoutText: String(bustPayout),
          badgeText: tableInfo.bustHint === '不返注' ? '已爆牌 · 0×' : `已爆牌 · ${tableInfo.bustHint}`,
          badgeTone: 'is-bust',
          isLocked: true,
          lockedPoints: null
        };
      }

      // 3. Viewer NOT locked yet (waiting / active) -> Follows table counter 100% identically!
      return {
        label: phase === 'BREAK' || phase === 'GAME_OVER' ? '本轮返还' : '潜在赔付',
        payoutText: tableInfo.calcPayout(activeBet),
        badgeText: tableInfo.badgeText,
        badgeTone: tableInfo.badgeTone,
        isLocked: false,
        lockedPoints: null
      };
    },

    recordRoundStats(state, tv) {
      if (!tv || !Array.isArray(tv.results) || !tv.results.length) return;
      if (this.matchStats.recordedRounds.has(tv.round)) return;
      this.matchStats.recordedRounds.add(tv.round);

      (tv.seats || []).forEach((s) => {
        if (s.allIn) this.matchStats.allInCount += 1;
        if ((s.bet || 0) > this.matchStats.maxBet) {
          this.matchStats.maxBet = s.bet;
          this.matchStats.maxBetBy = this.findPlayer(state, s.playerId)?.nickname || '';
        }
      });
      tv.results.forEach((r) => {
        if (r.profit > this.matchStats.bestProfit) {
          this.matchStats.bestProfit = r.profit;
          this.matchStats.bestProfitBy = this.findPlayer(state, r.playerId)?.nickname || '';
        }
        if (r.stopAt == null && r.bet > 0) {
          this.matchStats.bustCounts[r.playerId] = (this.matchStats.bustCounts[r.playerId] || 0) + 1;
        }
      });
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

      // Swap scene backdrop cleanly between Table Scene and Finale Bar Settlement Scene
      if (this.refs?.sceneBgImg) {
        const targetBg = phase === 'GAME_OVER'
          ? '/images/tavern/scene-settlement.webp'
          : '/images/tavern/scene-table.webp';
        if (this.refs.sceneBgImg.getAttribute('src') !== targetBg) {
          this.refs.sceneBgImg.setAttribute('src', targetBg);
        }
      }

      // Strict per-round state reset so zero badges, overlays, or timers ever bleed across rounds!
      if (this.hasSeenState && tv.round !== this.lastRound) {
        this.fxTimers.clear();
        if (this.refs?.stageFx) this.refs.stageFx.replaceChildren();
        if (this.refs?.chipFlight) this.refs.chipFlight.replaceChildren();
        this.justStoppedIds.clear();
        this.justBustedIds.clear();
        this.justFlippedIdx = -1;
        this.slowMoFlip = false;
        this.pressureCardId = null;
        this.roundPnlDismissedFor = null;
        this.stagedBetEdited = false;
        this.keypadOpen = false;
        this.keypadBuffer = '';
        this.allInConfirmOpen = false;
        this.keeperHoldUntil = 0;
        this.refs?.allInModal?.classList?.add('hidden');
        this.betDockSig = null;
      }

      // Reset transient betting controls when turn or phase changes
      if (this.lastTurnId !== tv.turnId || this.lastPhase !== phase) {
        this.isBusy = false;
        if (phase !== 'DECIDE') this.pressureCardId = null;
        if (this.lastTurnId !== tv.turnId || phase !== 'BET') {
          this.stagedBetEdited = false;
          this.keypadOpen = false;
          this.keypadBuffer = '';
          this.allInConfirmOpen = false;
          this.refs?.allInModal?.classList?.add('hidden');
          this.betDockSig = null;
        }
      }

      // Sync default stagedBet to server minimum (clamped to self.chips) on new BET phase
      if (phase === 'BET' && tv.self && !this.stagedBetEdited) {
        this.stagedBet = Math.min(tv.self.chips || 0, tv.minimum || 10);
      }

      this.justStoppedIds.clear();
      this.justBustedIds.clear();
      this.justFlippedIdx = -1;
      this.slowMoFlip = false;

      if (phase === 'BREAK' || phase === 'GAME_OVER') {
        this.recordRoundStats(state, tv);
      }

      if (this.hasSeenState) {
        // 1. New round -> Fate Event illustrated card flip (Double -> cheer, others -> focus)
        if (tv.round !== this.lastRound) {
          this.playFateFlip(tv.event, tv.round, tv.round === tv.totalRounds);
        }

        // 1b. Entering DECIDE -> Switch resting Keeper to attentive 'focus' pose if not holding a dramatic reaction
        if (phase === 'DECIDE' && this.lastPhase !== 'DECIDE') {
          this.setKeeperMood('focus', `当前 ${tv.total || 0} 点，收手还是继续？掌柜盯着呢！`, 0, { priority: 1 });
        }

        // 2. BET_REVEAL -> Physical chips fly to pot + Double Night double-fly + All-In / Borrow drama
        if (phase === 'BET_REVEAL' && this.lastPhase !== 'BET_REVEAL') {
          const bettors = (tv.seats || []).filter((s) => s.bet > 0);
          if (bettors.length > 0) {
            getAudio()?.betStack?.();
            this.fxTimers.after(() => this.flyChipsBetweenPotAndSeats(bettors.map((s) => s.playerId), 'toPot', 'gold'), 35);
            if (tv.event?.id === 'double') {
              getAudio()?.doubleShake?.();
              this.triggerTableShake();
              this.fxTimers.after(() => this.flyChipsBetweenPotAndSeats(bettors.map((s) => s.playerId), 'toPot', 'crimson'), 190);
            }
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
          } else if (bettors.length > 0) {
            const potSum = bettors.reduce((acc, s) => acc + (s.bet || 0), 0);
            this.setKeeperMood('deal', `全员亮注！桌面总注已堆到 ${potSum} 筹码！`);
          }
        }

        // 3. New card flipped -> Deal & 3D flip + Comeback/high-stakes slow-motion + heartbeat!
        if ((tv.cards || []).length > this.lastCardsLen) {
          this.justFlippedIdx = tv.cards.length - 1;
          const topCard = tv.cards[this.justFlippedIdx];
          const isHighSuspense =
            !this.reducedMotion &&
            this.lastCardsLen >= 2 &&
            (tv.event?.id === 'comeback' || this.lastTotalBeforeDraw >= 17);
          this.slowMoFlip = isHighSuspense;

          if (isHighSuspense) {
            getAudio()?.comebackHeartbeat?.();
            this.setKeeperMood('shock', '心跳加速！慢动作翻开关键一牌…', 2200);
          } else {
            getAudio()?.dealCard?.();
            this.fxTimers.after(() => getAudio()?.flipCard?.(), 110);
          }

          if (tv.event?.id === 'red' && topCard?.color === 'red') {
            this.fxTimers.after(() => getAudio()?.payoutCoins?.(), 220);
          }
          if (tv.total === 21) {
            this.fxTimers.after(() => this.playJackpot21(), isHighSuspense ? 480 : 120);
          } else if (tv.total > 21) {
            const busted = (tv.seats || []).filter((s) => s.status === 'bust');
            busted.forEach((s) => this.justBustedIds.add(s.playerId));
            const bNames = busted.map((s) => this.findPlayer(state, s.playerId)?.nickname || '玩家');
            this.fxTimers.after(() => {
              this.playBustDrama(bNames);
              if (busted.length > 0) {
                this.flyChipsBetweenPotAndSeats(busted.map((s) => s.playerId), 'toBar', 'crimson');
              }
            }, isHighSuspense ? 520 : 140);
          } else if (!isHighSuspense) {
            this.setKeeperMood('deal', `翻出 ${topCard?.value || '?'} 点，桌面累计 ${tv.total} 点！`, 2400);
          }
        }

        // 4. CHOICE_REVEAL -> Wooden stop stamp slam + keeper nod
        if ((tv.reveals || []).length > this.lastRevealsLen) {
          const latest = tv.reveals[tv.reveals.length - 1];
          const stoppedNow = (latest?.choices || [])
            .filter((c) => c.choice === 'stop')
            .map((c) => c.playerId);
          stoppedNow.forEach((id) => this.justStoppedIds.add(id));
          if (stoppedNow.length > 0) {
            getAudio()?.stopPlaque?.();
            const sNames = stoppedNow.map((id) => this.findPlayer(state, id)?.nickname || '玩家');
            this.setKeeperMood('cheer', `${sNames.slice(0, 2).join('、')} 拍木牌收手，稳妥落袋！`, 2600);
          } else {
            this.setKeeperMood('shock', '全员继续贪牌！酒馆气氛拉满！', 2200);
          }
        }

        // 5. BREAK -> Pop Round P&L Parchment Card + flying payout chips!
        if (phase === 'BREAK' && this.lastPhase !== 'BREAK') {
          this.showRoundPnlBoard(state, tv);
        }

        // 6. Anonymous Swap trick
        if ((tv.swapCount || 0) > this.lastSwapCount) {
          this.playSwapAlert();
        }

        // 7. Pressure trick
        if ((tv.pressures || []).length > this.lastPressuresLen) {
          const lastP = tv.pressures[tv.pressures.length - 1];
          const tName = this.findPlayer(state, lastP.targetId)?.nickname || '玩家';
          this.playPressureAlert(tName, lastP.amount);
          this.fxTimers.after(() => this.flyChipsBetweenPotAndSeats([lastP.targetId], 'toPot', 'crimson'), 50);
        }

        // 8. GAME_OVER -> Cheerful finale mood
        if (phase === 'GAME_OVER' && this.lastPhase !== 'GAME_OVER') {
          getAudio()?.jackpot21?.();
          this.setKeeperMood('cheer', '八轮激战圆满落幕！冠军请上吧台领奖！', 0);
        }
      } else {
        if (phase === 'BET' && tv.event) {
          this.playFateFlip(tv.event, tv.round, tv.round === tv.totalRounds);
        }
      }

      this.hasSeenState = true;
      this.lastRound = tv.round;
      this.lastPhase = phase;
      this.lastTurnId = tv.turnId;
      this.lastCardsLen = (tv.cards || []).length;
      this.lastTotalBeforeDraw = tv.total || 0;
      this.lastSwapCount = tv.swapCount || 0;
      this.lastPressuresLen = (tv.pressures || []).length;
      this.lastRevealsLen = (tv.reveals || []).length;

      this.syncCountdown(tv.deadlineAt, phase);
      this.renderTopStrip(state, tv, phase);
      this.renderPointsGauge(tv, phase);
      this.renderCenterStage(tv, phase);
      this.renderSeats(state, tv, phase);
      this.renderPayoutBoard(state, tv);
      this.renderRankPlaques(state, tv);
      this.renderBottomDock(state, tv, phase);
    },

    renderTopStrip(state, tv, phase) {
      const isFinale = tv.round === tv.totalRounds;
      this.refs.roundBadge.textContent = isFinale
        ? `第 ${tv.round}/${tv.totalRounds} 轮 · 决胜`
        : `第 ${tv.round}/${tv.totalRounds} 轮`;
      this.refs.roundBadge.classList.toggle('is-finale', isFinale);
      this.refs.virtualNotice.textContent = tv.notice || '虚拟筹码，仅供娱乐';

      if (tv.event) {
        const meta = Art.FATE_VISUAL_META?.[tv.event.id] || {};
        this.refs.fatePill.innerHTML = `
          <span class="tv-fate-mini-ic">${Art.renderFateThumb ? Art.renderFateThumb(tv.event.id, 'tv-fate-thumb') : Art.renderFateIcon(tv.event.id, 'tv-mini-svg')}</span>
          <strong>${UI.escapeHtml(tv.event.name)}</strong>
          ${meta.badge ? `<span class="tv-fate-mini-badge">${UI.escapeHtml(meta.badge)}</span>` : ''}
        `;
      }

      const phaseNames = {
        BET: `秘密下注 ${tv.submittedCount}/${tv.requiredCount}`,
        BET_REVEAL: '统一亮注',
        DRAW: '发牌中',
        DECIDE: `收手或继续 ${tv.submittedCount}/${tv.requiredCount}`,
        CHOICE_REVEAL: '同时亮牌',
        BREAK: '本轮结算',
        GAME_OVER: '酒吧颁奖'
      };
      this.refs.phasePill.textContent = phaseNames[phase] || phase;
      this.refs.phasePill.className = `tv-phase-pill is-phase-${String(phase || '').toLowerCase()}`;
    },

    renderPointsGauge(tv, phase) {
      const total = tv.total || 0;
      let pct = 0;
      if (total <= 16) pct = (total / 16) * 55;
      else if (total <= 20) pct = 55 + ((total - 16) / 4) * 27;
      else if (total === 21) pct = 86.5;
      else pct = 95.5;

      if (this.refs.gaugePointer?.style) {
        this.refs.gaugePointer.style.left = `${pct.toFixed(1)}%`;
      }
      this.refs.gaugeTotal.textContent = `${total} 点`;
      const stateCls = total > 21 ? 'is-bust' : total === 21 ? 'is-gold' : total >= 17 ? 'is-warm' : '';
      this.refs.gaugeTotal.className = `tv-gauge-total ${stateCls}`;
      this.refs.brassCounter?.classList?.toggle('is-warm', total >= 17 && total < 21);
      this.refs.brassCounter?.classList?.toggle('is-gold', total === 21);
      this.refs.brassCounter?.classList?.toggle('is-bust', total > 21);

      if (phase === 'BET' || phase === 'BET_REVEAL') {
        this.refs.gaugeStatus.textContent = `最低下注 ${tv.minimum} 筹码`;
      } else if (tv.self?.following && phase === 'DECIDE') {
        this.refs.gaugeStatus.textContent = '跟风生效，结算时确定倍率';
      } else if (total > 21) {
        this.refs.gaugeStatus.textContent = '超过 21 点 · 仍在场者爆牌！';
      } else if (total === 21) {
        this.refs.gaugeStatus.textContent = '21 点满贯 · 最高倍率结算！';
      } else if (total >= 17) {
        this.refs.gaugeStatus.textContent = `距 21 差 ${21 - total} 点`;
      } else {
        this.refs.gaugeStatus.textContent = `收手返六成 · 距 17 差 ${17 - total} 点`;
      }
    },

    renderCenterStage(tv, phase) {
      const cards = tv.cards || [];
      this.refs.deckCaption.textContent = `余 ${Math.max(0, 40 - cards.length)} 张`;

      if (cards.length === 0) {
        this.refs.cardsZone.innerHTML = `
          <div class="tv-cards-empty">
            <span>${
              phase === 'BET'
                ? `等待全员秘密下注（${tv.submittedCount} / ${tv.requiredCount}）`
                : '筹码已堆上绿呢桌，即将翻出起手 2 张牌…'
            }</span>
          </div>
        `;
      } else {
        this.refs.cardsZone.innerHTML = cards
          .map((c, idx) => {
            const isNew = idx === this.justFlippedIdx;
            const flipCls = isNew
              ? this.slowMoFlip
                ? 'is-slowmo-flip'
                : 'is-flip-in'
              : '';
            const redBonusTag =
              tv.event?.id === 'red' && c.color === 'red'
                ? '<span class="tv-red-bonus-tag">+5</span>'
                : '';
            return `
              <div class="tv-played-card ${flipCls} is-${c.color}">
                ${Art.renderPlayingCard(c, 'tv-played-card-svg')}
                ${redBonusTag}
              </div>
            `;
          })
          .join('');
      }

      const potTotal = (tv.seats || []).reduce((sum, s) => sum + (s.bet || 0), 0);
      if (phase === 'BET') {
        this.refs.potLabel.textContent = '暗注人数';
        this.refs.potAmount.textContent = `${tv.submittedCount}/${tv.requiredCount}`;
        if (this.refs.potChips) this.refs.potChips.innerHTML = Art.renderChipIcon('gold', 'tv-pot-chip-svg');
      } else {
        this.refs.potLabel.textContent = '桌面总注';
        this.refs.potAmount.textContent = `${potTotal}`;
        if (this.refs.potChips) {
          this.refs.potChips.innerHTML = Art.renderBetStack(potTotal, potTotal >= 80, 'tv-pot-chip-svg');
        }
      }
    },

    renderSeats(state, tv, phase) {
      const myId = state.me?.id;
      const isHost = Boolean(state.me?.isHost);
      const isPlaying = state.status === 'playing';
      const comebackSet = new Set(tv.comebackIds || []);
      const resultsByPlayer = new Map((tv.results || []).map((r) => [r.playerId, r]));
      const isSecretPhase = phase === 'BET' || phase === 'DECIDE';
      // Double-night seat badge ONLY displayed once bets are active in a Double Night round (never bleeds into next round's BET!)
      const isDoubleNightSeat = tv.event?.id === 'double' && phase !== 'BET';
      const isComebackRound = tv.event?.id === 'comeback';
      const seats = tv.seats || [];
      const coords = getSeatCoords(seats.length);

      // Seat highlighting: NEVER flash yellow boxes on all 4 seats at once!
      // Only YOUR own seat gets breathing highlight when awaiting YOUR submission, then switches to a crisp checkmark once submitted.
      // Other active seats remain calm & uniform during sealed phases (zero timing tells / zero privacy leak).
      const selfPending = tv.self?.pending ?? null;

      this.refs.seatsGrid.className = `tv-seats-grid count-${Math.min(8, seats.length)}`;
      this.refs.seatsGrid.innerHTML = seats
        .map((seat, idx) => {
          const p = this.findPlayer(state, seat.playerId);
          const name = p?.nickname || seat.playerId;
          const isMe = seat.playerId === myId;
          const isTakeover = UI.isBotTakeover(p);
          const canKick = isHost && isPlaying && p && !p.isBot && !isMe;
          const [sx, sy] = coords[idx] || [50, 82];

          const chips = seat.chips;
          const debt = seat.debt;
          const res = resultsByPlayer.get(seat.playerId);
          const isStopped = seat.status === 'stopped';
          const isBust = seat.status === 'bust';
          const isGhost = seat.status === 'ghost';
          const isActive = seat.status === 'active';
          const isComeback = isComebackRound && comebackSet.has(seat.playerId) && !isGhost;

          const isMyTurnToAct =
            isMe &&
            selfPending === null &&
            ((phase === 'BET' && seat.status === 'waiting') || (phase === 'DECIDE' && isActive));
          const isMySubmitted =
            isMe &&
            selfPending !== null &&
            ((phase === 'BET' && seat.status === 'waiting') || (phase === 'DECIDE' && isActive));

          // Fixed-height single-line per-seat points & status row (NEVER wraps or jumps between phases!)
          let ptsRowHtml = '';
          if (isGhost) {
            ptsRowHtml = `<span class="tv-seat-pts is-ghost">观战 —</span><div class="tv-ghost-plaque">${Art.renderUiIcon('ghost', 'tv-xs-svg')}<span>观战</span></div>`;
          } else if (isStopped) {
            const slam = this.justStoppedIds.has(seat.playerId) ? 'is-slam' : '';
            const stopPts = seat.stopAt != null ? seat.stopAt : tv.total;
            ptsRowHtml = `<div class="tv-stop-plaque is-full ${slam}">已收手 · 锁 ${stopPts} 点</div>`;
          } else if (isBust) {
            const slam = this.justBustedIds.has(seat.playerId) ? 'is-slam' : '';
            ptsRowHtml = `<div class="tv-bust-plaque is-full ${slam}">${Art.renderBustCrossSvg('tv-xs-svg')}<span>已爆牌 · ${tv.total}点</span></div>`;
          } else if (phase === 'BET' || phase === 'BET_REVEAL' || (tv.total || 0) === 0) {
            const betStatusPill = isMyTurnToAct
              ? '<span class="tv-act-pill is-turn">待你下注</span>'
              : isMySubmitted
                ? `<span class="tv-act-pill is-done">${Art.renderUiIcon('check', 'tv-xxs-svg')}<span>已提交</span></span>`
                : phase === 'BET'
                  ? '<span class="tv-act-pill is-calm">暗投中</span>'
                  : '';
            ptsRowHtml = `<span class="tv-seat-pts is-hidden-pts">点数 ？</span>${betStatusPill}`;
          } else {
            const decStatusPill = isMyTurnToAct
              ? '<span class="tv-act-pill is-turn">待你抉择</span>'
              : isMySubmitted
                ? `<span class="tv-act-pill is-done">${Art.renderUiIcon('check', 'tv-xxs-svg')}<span>已提交</span></span>`
                : phase === 'DECIDE' && isActive
                  ? '<span class="tv-act-pill is-calm">同步抉择</span>'
                  : '';
            ptsRowHtml = `<span class="tv-seat-pts is-live">当前 ${tv.total} 点</span>${decStatusPill}`;
          }

          let betPill = '';
          if (phase !== 'BET' && seat.bet > 0) {
            betPill = `
              <span class="tv-seat-bet ${seat.allIn ? 'is-allin' : ''}" title="本轮下注 ${seat.bet} 筹码">
                ${Art.renderBetStack(seat.bet, seat.allIn, 'tv-seat-stack-ic')}
                <span>${seat.allIn ? `全押 ${seat.bet}` : `${seat.bet}`}</span>
              </span>
            `;
          }

          let resultLine = '';
          if (res && (phase === 'BREAK' || phase === 'GAME_OVER')) {
            const sign = res.profit >= 0 ? '+' : '';
            const cls = res.profit > 0 ? 'is-pos' : res.profit < 0 ? 'is-neg' : 'is-even';
            resultLine = `<div class="tv-seat-result ${cls}">${sign}${res.profit}</div>`;
          }

          return `
            <article
              class="tv-seat ${isMe ? 'is-me' : ''} ${isStopped ? 'is-stopped' : ''} ${
                isBust ? 'is-bust' : ''
              } ${isGhost ? 'is-ghost' : ''} ${isSecretPhase ? 'is-secret-uniform' : ''} ${
                isMyTurnToAct ? 'is-my-turn' : ''
              } ${isMySubmitted ? 'is-self-submitted' : ''}"
              style="--sx:${sx}%;--sy:${sy}%"
              data-player-id="${seat.playerId}"
            >
              ${debt > 0 ? `<div class="tv-iou-note" title="债务 ${debt} 筹码">${Art.renderIouSvg('tv-iou-ic')}<span>欠${debt}</span></div>` : ''}
              <div class="tv-seat-top">
                <span class="tv-seat-avatar">${UI.renderAvatar(p || { nickname: name }, { isMe, size: 'sm', prefix: 'tvs' + idx })}</span>
                <div class="tv-seat-id">
                  <div class="tv-seat-name-row">
                    <strong class="tv-seat-name">${UI.escapeHtml(name)}</strong>
                    ${canKick ? `<button type="button" class="btn btn-danger btn-xs tv-kick-btn" data-kick-player="${seat.playerId}" title="移出该玩家">移出</button>` : ''}
                  </div>
                  <div class="tv-seat-subtags">
                    ${isMe ? '<span class="tv-tag-me">我</span>' : ''}
                    ${isTakeover ? '<span class="tv-tag-takeover">电脑接管</span>' : p?.isBot ? '<span class="tv-tag-bot">电脑</span>' : ''}
                    ${isDoubleNightSeat && !isGhost ? '<span class="tv-tag-double">双倍</span>' : ''}
                    ${isComeback ? '<span class="tv-tag-comeback">17+1×</span>' : ''}
                  </div>
                </div>
              </div>

              <div class="tv-seat-stats">
                <span class="tv-seat-chips" title="可用筹码">
                  ${Art.renderChipIcon('emerald', 'tv-xs-svg')}
                  <strong>${chips}</strong>
                </span>
                ${betPill}
                ${seat.bonus > 0 ? `<span class="tv-seat-bonus">红+${seat.bonus}</span>` : ''}
              </div>

              <div class="tv-seat-pts-row">
                ${ptsRowHtml}
              </div>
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
      const multInfo = this.getLiveMultiplierInfo(state, tv, state.phase);
      const bustHint = multInfo.bustHint;

      // Sync the concise live multiplier badge on the central brass counter using the EXACT same source as bottom strip!
      if (this.refs.liveMultBadge) {
        this.refs.liveMultBadge.textContent = multInfo.badgeText;
        this.refs.liveMultBadge.className = `tv-live-mult-badge ${multInfo.badgeTone}`;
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
          <strong>当前赔率</strong>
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

    renderRankPlaques(state, tv) {
      if (!this.refs?.rankPlaques) return;
      const myId = state.me?.id;
      const sorted = [...(tv.seats || [])].sort((a, b) => (b.chips - b.debt) - (a.chips - a.debt));
      this.refs.rankPlaques.innerHTML = sorted
        .map((s, idx) => {
          const p = this.findPlayer(state, s.playerId);
          const name = p?.nickname || s.playerId;
          const net = s.chips - s.debt;
          return `
            <div class="tv-wood-plaque ${idx === 0 ? 'is-leader' : ''} ${s.playerId === myId ? 'is-me' : ''}">
              <span class="tv-wp-rank">#${idx + 1}</span>
              ${UI.renderAvatar(p || { nickname: name }, { isMe: s.playerId === myId, size: 'xs', prefix: 'rk' + idx })}
              <div class="tv-wp-info">
                <strong>${UI.escapeHtml(name)}</strong>
                <span>筹码 ${s.chips}${s.debt > 0 ? ` · 欠 ${s.debt}` : ''}</span>
              </div>
              <strong class="tv-wp-net ${net < 0 ? 'is-neg' : ''}">${net}</strong>
            </div>
          `;
        })
        .join('');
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
          valid: false, empty: false,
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
      const myId = state.me?.id;

      if (!self || !mySeat) {
        this.betDockSig = null;
        this.refs.selfStrip.innerHTML = `<span class="tv-spectator-label">观战席位 · ${UI.escapeHtml(tv.notice)}</span>`;
        this.refs.actionsRow.innerHTML = `<div class="tv-dock-wait">你正在观战本局《全押酒馆》，下局开始自动入座。</div>`;
        return;
      }

      // Compute the 3 big side-by-side numbers (余额 / 当前注 / 潜在赔付或已锁定赔付 + 倍率徽章)
      // Uses the EXACT SAME effectiveMultiplier & server rules as the central brass counter,
      // AND freezes cleanly once viewer locks in (stopped) or busts!
      const activeBet =
        phase === 'BET'
          ? (typeof self.pending === 'number' ? self.pending : self.pending === 'all' ? self.chips : this.stagedBet)
          : (mySeat.bet || 0);
      const selfPay = this.getSelfPayoutInfo(state, tv, phase, activeBet);
      const potReturn = selfPay.payoutText;
      const multBadgeText = selfPay.badgeText;

      const buffsHtml = [
        self.peek !== null
          ? `<span class="tv-priv-pill is-peek">${Art.renderTrickIcon('peek', 'tv-xs-svg')}<span>偷看下张：${self.peek}点</span></span>`
          : '',
        self.insured
          ? `<span class="tv-priv-pill is-insure">${Art.renderTrickIcon('insurance', 'tv-xs-svg')}<span>保险生效</span></span>`
          : '',
        self.following
          ? `<span class="tv-priv-pill is-follow">${Art.renderTrickIcon('follow', 'tv-xs-svg')}<span>跟风生效</span></span>`
          : '',
        self.debt > 0
          ? `<span class="tv-priv-pill is-loan">${Art.renderIouSvg('tv-xs-svg')}<span>欠债 ${self.debt}</span></span>`
          : ''
      ].filter(Boolean).join('');

      const lockIconHtml = selfPay.isLocked && mySeat.status === 'stopped'
        ? Art.renderUiIcon('lock', 'tv-xxs-svg')
        : '';

      this.refs.selfStrip.innerHTML = `
        <div class="tv-bar-trio">
          <div class="tv-trio-cell">
            <span class="tv-trio-lbl">余额</span>
            <strong class="tv-trio-val is-gold">${self.chips}</strong>
          </div>
          <div class="tv-trio-cell">
            <span class="tv-trio-lbl">当前注</span>
            <strong class="tv-trio-val" id="tv-trio-bet">${activeBet}</strong>
          </div>
          <div class="tv-trio-cell ${selfPay.isLocked ? 'is-locked-cell' : ''}">
            <span class="tv-trio-lbl" id="tv-trio-pay-lbl">${lockIconHtml}${selfPay.label}</span>
            <strong class="tv-trio-val ${mySeat.status === 'bust' ? 'is-bust-val' : 'is-emerald'}" id="tv-trio-payout">${potReturn}</strong>
          </div>
          <span class="tv-mult-pill-big ${selfPay.badgeTone}" id="tv-bottom-mult-badge">${multBadgeText}${selfPay.lockedPoints != null ? `（${selfPay.lockedPoints}点）` : ''}</span>
        </div>
        ${buffsHtml ? `<div class="tv-self-buffs">${buffsHtml}</div>` : ''}
      `;

      const panel = this.refs.actionsRow;

      // 1. BET PHASE — Tactile Bar-Counter Betting Console (Physical Chip Stackers + Slider + In-Game Keypad + 2-Step All-In!)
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
              <span>等待其他赌客提交（${tv.submittedCount} / ${tv.requiredCount}），座位保持统一外观、不提前泄密</span>
            </div>
          `;
          return;
        }

        const betDockSig = JSON.stringify([
          tv.turnId, self.chips, tv.minimum, tv.round, tv.totalRounds,
          this.isBusy, this.keypadOpen
        ]);
        if (this.betDockSig === betDockSig && panel.querySelector?.('#tv-bet-slider')) {
          this.syncBarBetReadout(tv, self, myId);
          return;
        }
        this.betDockSig = betDockSig;

        const minBet = tv.minimum || 10;
        const canNormalBet = self.chips >= minBet && !this.isBusy;
        const allInDisabled = self.chips <= 0 || this.isBusy;
        const denoms = [1, 5, 10, 20, 50];

        const borrowBtn =
          self.chips < 10
            ? `<button type="button" class="btn btn-secondary btn-sm" id="tv-btn-borrow" ${this.isBusy ? 'disabled' : ''}>${Art.renderUiIcon('pouch', 'tv-xs-svg')}<span>借 50（欠 60）</span></button>`
            : '';
        const spectateBtn =
          self.chips === 0
            ? `<button type="button" class="btn btn-secondary btn-sm" data-bet="spectate" ${this.isBusy ? 'disabled' : ''}>${Art.renderUiIcon('ghost', 'tv-xs-svg')}<span>拒借转观战</span></button>`
            : '';

        const keypadHtml = this.keypadOpen
          ? `
            <div class="tv-ingame-keypad" id="tv-ingame-keypad" role="group" aria-label="游戏内数字键盘">
              ${['1','2','3','4','5','6','7','8','9','清空','0','⌫'].map((k) =>
                `<button type="button" class="btn btn-secondary btn-xs tv-kp-key" data-kp="${k}">${k}</button>`
              ).join('')}
            </div>
          `
          : '';

        panel.innerHTML = `
          <div class="tv-bar-bet-console">
            <div class="tv-chip-tray">
              ${denoms.map((d) => `
                <button type="button" class="tv-chip-token-btn" data-add-chip="${d}" ${!canNormalBet ? 'disabled' : ''} title="叠加 +${d} 筹码">
                  ${Art.renderDenomChip(d, 'tv-chip-btn-svg')}
                </button>
              `).join('')}
              <button type="button" class="btn btn-secondary btn-xs tv-chip-reset-btn" id="tv-btn-bet-min" ${!canNormalBet ? 'disabled' : ''}>最低(${minBet})</button>
              <button type="button" class="btn btn-secondary btn-xs tv-chip-reset-btn" id="tv-btn-toggle-keypad" ${!canNormalBet ? 'disabled' : ''} title="打开游戏内数字键盘">
                ${Art.renderUiIcon('keypad', 'tv-xs-svg')}<span>键盘</span>
              </button>
            </div>

            <div class="tv-slider-bar">
              <div class="tv-amount-plaque" id="tv-amount-plaque" title="当前下注金额">
                <span class="tv-ap-lbl">下注</span>
                <strong id="tv-staged-num">${this.stagedBet}</strong>
              </div>
              <input id="tv-bet-slider" class="tv-bet-slider" type="range"
                min="${canNormalBet ? minBet : 0}"
                max="${Math.max(minBet, self.chips)}"
                step="1"
                value="${Math.max(minBet, Math.min(self.chips, this.stagedBet))}"
                ${canNormalBet ? '' : 'disabled'}
              />
              <div class="tv-bet-submit-pair">
                <button type="button" id="tv-btn-confirm-bet" class="btn btn-primary btn-sm" ${!canNormalBet ? 'disabled' : ''}>
                  确认下注
                </button>
                <button type="button" id="tv-btn-open-allin" class="btn btn-danger btn-sm" ${allInDisabled ? 'disabled' : ''}>
                  全押 (${self.chips})
                </button>
              </div>
            </div>
            <div id="tv-bet-error" class="tv-custom-bet-error hidden" role="alert"></div>
            ${keypadHtml}
            ${borrowBtn || spectateBtn ? `<div class="tv-loan-row">${borrowBtn}${spectateBtn}</div>` : ''}
          </div>
        `;

        // Wire physical chip stacker buttons (tap to add!)
        panel.querySelectorAll('[data-add-chip]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const add = Number(btn.dataset.addChip) || 0;
            const base = this.stagedBetEdited ? this.stagedBet : 0;
            this.stagedBetEdited = true;
            this.keypadBuffer = '';
            this.stagedBet = Math.min(self.chips, base + add);
            getAudio()?.chipClink?.();
            btn.classList.remove('is-pop');
            void btn.offsetWidth;
            btn.classList.add('is-pop');
            this.syncBarBetReadout(tv, self, myId);
          });
        });

        panel.querySelector('#tv-btn-bet-min')?.addEventListener('click', () => {
          this.stagedBetEdited = true;
          this.keypadBuffer = '';
          this.stagedBet = Math.min(self.chips, minBet);
          getAudio()?.chipClink?.();
          this.syncBarBetReadout(tv, self, myId);
        });

        panel.querySelector('#tv-btn-toggle-keypad')?.addEventListener('click', () => {
          this.keypadOpen = !this.keypadOpen;
          this.keypadBuffer = '';
          this.betDockSig = null;
          this.renderBottomDock(state, tv, phase);
        });

        panel.querySelectorAll('[data-kp]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const k = btn.dataset.kp;
            this.stagedBetEdited = true;
            if (k === '清空') {
              this.keypadBuffer = '';
              this.stagedBet = 0;
            } else if (k === '⌫') {
              this.keypadBuffer = this.keypadBuffer.slice(0, -1);
              this.stagedBet = this.keypadBuffer ? Number(this.keypadBuffer) : 0;
            } else {
              if (this.keypadBuffer.length < 5) {
                this.keypadBuffer = (this.keypadBuffer + k).replace(/^0+(\d)/, '$1');
                this.stagedBet = Number(this.keypadBuffer);
              }
            }
            getAudio()?.chipClink?.();
            this.syncBarBetReadout(tv, self, myId);
          });
        });

        const slider = panel.querySelector('#tv-bet-slider');
        slider?.addEventListener('input', () => {
          this.stagedBetEdited = true;
          this.keypadBuffer = '';
          this.stagedBet = Number(slider.value) || minBet;
          this.syncBarBetReadout(tv, self, myId);
        });

        panel.querySelector('#tv-btn-confirm-bet')?.addEventListener('click', () => {
          const check = this.validateCustomBet(String(this.stagedBet), tv, self);
          if (check.valid && !this.isBusy) {
            this.submitBet(tv.turnId, check.amount);
          } else if (check.error) {
            UI.showToast(check.error, 'warn', 2200);
          }
        });

        // All-In opens 2-step confirmation modal ("全押 X 筹码？")
        panel.querySelector('#tv-btn-open-allin')?.addEventListener('click', () => {
          if (allInDisabled) return;
          this.allInConfirmOpen = true;
          if (this.refs?.allInTitle) this.refs.allInTitle.textContent = `全押 ${self.chips} 筹码？`;
          if (this.refs?.allInDesc) {
            this.refs.allInDesc.textContent =
              self.chips < minBet
                ? `你当前剩余 ${self.chips} 筹码（不足最低下注 ${minBet}），确认全押剩余筹码继续拼搏吗？`
                : `确认押上全部 ${self.chips} 筹码孤注一掷吗？赢则满载而归，爆牌则输掉本轮全部下注。`;
          }
          this.refs?.allInModal?.classList?.remove('hidden');
        });

        panel.querySelector('#tv-btn-borrow')?.addEventListener('click', () => {
          this.submitBorrow(tv.turnId);
        });
        panel.querySelector('[data-bet="spectate"]')?.addEventListener('click', () => {
          this.submitBet(tv.turnId, 'spectate');
        });

        this.syncBarBetReadout(tv, self, myId);
        return;
      }

      this.betDockSig = null;

      // 2. DECIDE PHASE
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
                ${activeSeats.map((s) => {
                  const name = this.findPlayer(state, s.playerId)?.nickname || s.playerId;
                  return `<button type="button" class="btn btn-secondary btn-xs" data-ghost-target="${s.playerId}" ${this.isBusy ? 'disabled' : ''}>${UI.escapeHtml(name)}</button>`;
                }).join('')}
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
              ? `你已在 ${mySeat.stopAt} 点收手落袋，等待其余赌客抉择…`
              : '等待本轮结算…'
          }</div>`;
          return;
        }

        const mult = this.effectiveMultiplier(tv.total || 0, tv, myId);
        // Preserve exact text pattern "收手 (1.6×)" / "收手（跟风）" asserted by test/allInTavern.test.js!
        const stopLabel = `收手${self.following ? '（跟风）' : mult == null ? '' : ' (' + mult.toFixed(1) + '×)'}`;

        const choiceHtml =
          self.pending !== null
            ? `
              <div class="tv-dock-submitted is-compact">
                <strong>已秘密选择：${self.pending === 'stop' ? '收手落袋' : '继续翻牌'}</strong>
                <span>等待全员揭晓（${tv.submittedCount}/${tv.requiredCount}），揭晓前仍可打老千牌</span>
              </div>
            `
            : `
              <div class="tv-decide-pair">
                <button type="button" class="btn btn-primary tv-decide-btn is-stop" id="tv-btn-stop" ${this.isBusy ? 'disabled' : ''}>
                  ${Art.renderUiIcon('stop', 'tv-big-ic')}
                  <span>${stopLabel}</span>
                </button>
                <button type="button" class="btn btn-danger tv-decide-btn is-continue" id="tv-btn-continue" ${this.isBusy ? 'disabled' : ''}>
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
                ${tricks.map((card) => {
                  const meta = Art.TRICK_META[card.type] || { name: card.name, short: '' };
                  const isPressPicking = this.pressureCardId === card.id;
                  return `
                    <button
                      type="button"
                      class="tv-trick-card-btn ${isPressPicking ? 'is-picking' : ''}"
                      data-trick-id="${card.id}"
                      data-trick-type="${card.type}"
                      title="${meta.detail || meta.short}"
                      ${this.isBusy ? 'disabled' : ''}
                    >
                      ${Art.renderTrickIcon(card.type, 'tv-trick-ic')}
                      <span class="tv-trick-copy">
                        <strong>${UI.escapeHtml(card.name)}</strong>
                        <small>${meta.short}</small>
                      </span>
                    </button>
                  `;
                }).join('')}
              </div>
            `
            : `<div class="tv-tricks-empty">老千牌已用完</div>`;

        let pressurePickerHtml = '';
        if (this.pressureCardId) {
          const targets = (tv.seats || []).filter(
            (s) => s.playerId !== myId && s.status === 'active' && s.chips > 0
          );
          pressurePickerHtml = `
            <div class="tv-pressure-bar">
              <span>选择「逼宫」目标（强制 +10 筹码）：</span>
              ${
                targets.length > 0
                  ? targets.map((t) => {
                      const name = this.findPlayer(state, t.playerId)?.nickname || t.playerId;
                      return `<button type="button" class="btn btn-danger btn-xs" data-pressure-target="${t.playerId}">${UI.escapeHtml(name)}（余 ${t.chips}）</button>`;
                    }).join('')
                  : '<span class="tv-pressure-none">当前没有可追加筹码的其他在场玩家</span>'
              }
              <button type="button" class="btn btn-secondary btn-xs" id="tv-btn-cancel-pressure">取消</button>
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

        panel.querySelector('#tv-btn-stop')?.addEventListener('click', () => this.submitDecide(tv.turnId, 'stop'));
        panel.querySelector('#tv-btn-continue')?.addEventListener('click', () => this.submitDecide(tv.turnId, 'continue'));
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

      // 3. BREAK PHASE (1:1 Debt Repayment)
      if (phase === 'BREAK') {
        const maxRepay = Math.min(self.chips, self.debt);
        const myRes = (tv.results || []).find((r) => r.playerId === myId);
        const resCopy = myRes
          ? `本轮净收益 ${myRes.profit >= 0 ? '+' : ''}${myRes.profit}（返还 ${myRes.payout}${
              myRes.bonus ? ` + 红运 ${myRes.bonus}` : ''
            }${myRes.interest ? ` · 利息 +${myRes.interest}` : ''}）`
          : '本轮已结算，即将翻开下一轮命运事件';

        if (maxRepay > 0) {
          const steps = [10, 20, 50].filter((n) => n < maxRepay);
          panel.innerHTML = `
            <div class="tv-break-dock">
              <div class="tv-break-summary">${resCopy}</div>
              <div class="tv-repay-row">
                <span class="tv-repay-label">主动还债（1:1 抵扣，可还 ${maxRepay}）：</span>
                ${steps.map((n) => `<button type="button" class="btn btn-secondary btn-xs" data-repay="${n}" ${this.isBusy ? 'disabled' : ''}>还 ${n}</button>`).join('')}
                <button type="button" class="btn btn-primary btn-xs" data-repay="${maxRepay}" ${this.isBusy ? 'disabled' : ''}>全额还清 (${maxRepay})</button>
              </div>
            </div>
          `;
          panel.querySelectorAll('[data-repay]').forEach((btn) => {
            btn.addEventListener('click', () => this.submitRepay(tv.turnId, Number(btn.dataset.repay)));
          });
        } else {
          panel.innerHTML = `<div class="tv-dock-wait">${resCopy} · 即将开启下一轮…</div>`;
        }
        return;
      }

      // 4. Transitional / Game Over
      const waitMsg = {
        BET_REVEAL: '筹码飞上绿呢桌，正在统一亮注…',
        DRAW: '酒馆掌柜正在翻牌…',
        CHOICE_REVEAL: '全员同时揭晓收手与继续…',
        GAME_OVER: '8 轮激战落幕，请移步吧台颁奖台！'
      }[phase] || '请稍候…';
      panel.innerHTML = `<div class="tv-dock-wait">${waitMsg}</div>`;
    },

    syncBarBetReadout(tv, self, myId) {
      const panel = this.refs?.actionsRow;
      if (!panel) return;
      const numEl = panel.querySelector?.('#tv-staged-num');
      const slider = panel.querySelector?.('#tv-bet-slider');
      const confirmBtn = panel.querySelector?.('#tv-btn-confirm-bet');
      const errEl = panel.querySelector?.('#tv-bet-error');
      const trioBet = this.refs?.selfStrip?.querySelector?.('#tv-trio-bet');
      const trioPay = this.refs?.selfStrip?.querySelector?.('#tv-trio-payout');

      const check = this.validateCustomBet(String(this.stagedBet), tv, self);
      if (numEl) numEl.textContent = String(this.stagedBet);
      if (trioBet) trioBet.textContent = String(this.stagedBet);
      if (trioPay) {
        const st = this.host?.getState?.() || { me: { id: myId }, phase: 'BET' };
        const multInfo = this.getLiveMultiplierInfo(st, tv, 'BET');
        trioPay.textContent = multInfo.calcPayout(this.stagedBet);
      }
      if (slider && check.valid) slider.value = String(this.stagedBet);
      if (confirmBtn) {
        confirmBtn.disabled = !check.valid || this.isBusy;
        confirmBtn.textContent = check.valid ? `确认下注 (${this.stagedBet})` : '确认下注';
      }
      if (errEl) {
        if (!check.valid && check.error && this.stagedBetEdited) {
          errEl.textContent = check.error;
          errEl.classList.remove('hidden');
        } else {
          errEl.textContent = '';
          errEl.classList.add('hidden');
        }
      }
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
        this.stagedBetEdited = false;
        this.keypadOpen = false;
        this.keypadBuffer = '';
        this.betDockSig = null;
        if (amount !== 'all') getAudio()?.betStack?.();
        const myId = this.host.getState()?.me?.id;
        if (myId && amount !== 'spectate') {
          this.flyChipsBetweenPotAndSeats([myId], 'toPot', amount === 'all' ? 'crimson' : 'gold');
        }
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
        if (choice === 'stop') getAudio()?.stopPlaque?.();
        else getAudio()?.chipClink?.();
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
        getAudio()?.payoutCoins?.();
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
        getAudio()?.flipCard?.();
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
        getAudio()?.chipClink?.();
      }
      this.render(this.host.getState());
    },

    // ==================== FINAL BAR PODIUM SETTLEMENT ====================
    renderGameOverStandings(state) {
      const tv = state.tavern;
      const standings = tv?.standings || [];
      const winners = (tv?.winnerIds || []).map(
        (id) => this.findPlayer(state, id)?.nickname || id
      );

      // Top-3 podium ordering: [2nd, 1st, 3rd]
      const top3 = standings.slice(0, 3);
      const podiumOrder = top3.length === 3 ? [top3[1], top3[0], top3[2]] : top3;
      const podiumHtml = podiumOrder
        .map((row) => {
          const p = this.findPlayer(state, row.playerId);
          const name = p?.nickname || row.playerId;
          const placeCls = row.rank === 1 ? 'is-first' : row.rank === 2 ? 'is-second' : 'is-third';
          return `
            <div class="tv-podium-slot ${placeCls}">
              ${row.rank === 1 ? `<div class="tv-podium-crown">${Art.renderUiIcon('crown', 'tv-podium-crown-svg')}</div>` : ''}
              <div class="tv-podium-avatar">${UI.renderAvatar(p || { nickname: name }, { isMe: row.playerId === state.me?.id, size: 'md', prefix: 'pod' + row.rank })}</div>
              <strong class="tv-podium-name">${UI.escapeHtml(name)}</strong>
              <span class="tv-podium-net ${row.net < 0 ? 'is-neg' : ''}">净资产 ${row.net}</span>
              <div class="tv-podium-step">
                <span>#${row.rank}</span>
                ${Art.renderBetStack(Math.max(10, row.chips), row.rank === 1, 'tv-podium-chips')}
              </div>
            </div>
          `;
        })
        .join('');

      const totalBusts = Object.values(this.matchStats.bustCounts || {}).reduce((a, b) => a + b, 0);
      const statsChipsHtml = `
        <div class="tv-go-stats-bar">
          <div class="tv-go-stat-pill"><span>本局最大单注</span><strong>${this.matchStats.maxBet > 0 ? `${this.matchStats.maxBet}（${UI.escapeHtml(this.matchStats.maxBetBy)}）` : '—'}</strong></div>
          <div class="tv-go-stat-pill"><span>单轮最高净赚</span><strong>${this.matchStats.bestProfit > 0 ? `+${this.matchStats.bestProfit}（${UI.escapeHtml(this.matchStats.bestProfitBy)}）` : '—'}</strong></div>
          <div class="tv-go-stat-pill"><span>全场爆牌次数</span><strong>${totalBusts} 次</strong></div>
        </div>
      `;

      const rowsHtml = `
        <div class="tv-gameover-wrap">
          <div class="tv-go-podium-scene">
            <img class="tv-go-podium-bg" src="/images/tavern/scene-settlement.webp" alt="" onerror="this.style.display='none'" />
            <div class="tv-go-podium-scrim"></div>
            <div class="tv-go-podium-keeper">${Art.renderKeeperMascot('cheer')}</div>
            <div class="tv-go-podium-row">${podiumHtml}</div>
          </div>
          ${statsChipsHtml}
          <div class="tv-go-notice">${UI.escapeHtml(tv?.notice || '虚拟筹码，仅供娱乐')}</div>
          <div class="tv-go-table">
            ${standings.map((row, idx) => {
              const p = this.findPlayer(state, row.playerId);
              const name = p?.nickname || row.playerId;
              const isChamp = row.rank === 1;
              const isNeg = row.net < 0;
              const busts = this.matchStats.bustCounts?.[row.playerId] || 0;
              return `
                <div class="tv-go-row ${isChamp ? 'is-champ' : ''} ${isNeg ? 'is-neg-debt' : ''}">
                  <span class="tv-go-rank">#${row.rank}</span>
                  ${UI.renderAvatar(p || { nickname: name }, { isMe: row.playerId === state.me?.id, size: 'xs', prefix: 'go' + idx })}
                  <div class="tv-go-name-col">
                    <strong>${UI.escapeHtml(name)}${row.playerId === state.me?.id ? '（你）' : ''}</strong>
                    ${row.label ? `<span class="tv-go-debt-stamp">${UI.escapeHtml(row.label)}</span>` : ''}
                    ${row.badges > 0 ? `<span class="tv-go-badge-chip">幽灵徽章 ×${row.badges}</span>` : ''}
                    ${busts > 0 ? `<span class="tv-go-bust-chip">爆牌 ${busts} 次</span>` : ''}
                  </div>
                  <div class="tv-go-nums">
                    <span>筹码 ${row.chips}</span>
                    <span class="${row.debt > 0 ? 'has-debt' : ''}">债务 ${row.debt}</span>
                    <strong class="tv-go-net ${isNeg ? 'is-neg' : ''}">净 ${row.net}</strong>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;

      return {
        avatar: '押',
        title: winners.length > 1 ? `并列酒馆大赢家：${winners.join('、')}` : `酒馆大赢家：${winners[0] || '冠军'}`,
        subtitle: `8 轮落幕 · 按净资产（筹码 − 债务）颁奖`,
        rowsHtml
      };
    }
  };
})();
