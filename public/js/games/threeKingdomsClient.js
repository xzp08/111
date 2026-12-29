(() => {
  const UI = window.PlatformUI;
  const SFX = window.PlatformSFX;
  const Art = window.ThreeKingdomsArt;

  const ROLE_NAMES = { lord: '主公', loyalist: '忠臣', rebel: '反贼', spy: '内奸' };
  const SLOT_NAMES = { weapon: '武器', armor: '防具', offHorse: '进攻马', defHorse: '防御马' };
  const ZONE_NAMES = {
    hand: '手牌（随机 1 张）',
    weapon: '武器',
    armor: '防具',
    offHorse: '进攻马',
    defHorse: '防御马',
    detain: '判定区 · 困宴',
    storm: '判定区 · 雷驿'
  };
  const PHASE_LABELS = {
    SELECT_GENERAL: '选将阶段',
    PREPARE: '准备阶段',
    JUDGE: '判定阶段',
    DRAW: '摸牌阶段',
    PLAY: '出牌阶段',
    DISCARD: '弃牌阶段',
    END: '结束阶段',
    RESPOND: '响应阶段',
    COUNTER: '无懈窗口',
    DYING: '濒死求桃',
    HARVEST: '五谷丰登',
    GAME_OVER: '风云落幕'
  };
  const SUIT_ZH = { spade: '黑桃', heart: '红心', club: '梅花', diamond: '方块' };

  // Clockwise elliptical ring positions for 1..7 opponents around the Xuan-paper scroll table
  const RING_COORDS = {
    1: [[50, 14]],
    2: [[22, 22], [78, 22]],
    3: [[13, 52], [50, 13], [87, 52]],
    4: [[12, 62], [25, 14], [75, 14], [88, 62]],
    5: [[11.5, 67], [14, 24], [50, 12], [86, 24], [88.5, 67]],
    6: [[11.5, 69], [11.5, 33], [33, 12], [67, 12], [88.5, 33], [88.5, 69]],
    7: [[11, 71], [10.5, 37], [25, 13], [50, 11], [75, 13], [89.5, 37], [89, 71]]
  };

  window.GameClients = window.GameClients || {};

  window.GameClients.three_kingdoms = {
    id: 'three_kingdoms',
    guideTabLabel: '将录牌鉴',
    phrases: [
      { label: '留一手桃！', text: '留一手桃！' },
      { label: '主公保重！', text: '主公保重！' },
      { label: '这一刀我接了！', text: '这一刀我接了！' },
      { label: '先别急着出无懈', text: '先别急着出无懈' }
    ],

    init(host) {
      this.host = host;
      this.fxTimers = UI.createEffectTimers();
      this.root = document.getElementById('kingdoms-game-root');
      this.gameAliveBadge = document.getElementById('game-alive-badge');
      this.topCountdownPill = document.getElementById('top-countdown-pill');
      this.cardGuideList = document.getElementById('card-guide-list');

      this.visible = false;
      this.shellMounted = false;
      this.guideRendered = false;
      this.refs = null;

      // Static catalog fetched from /api/three-kingdoms
      this.catalog = null;
      this.generalById = {};
      this.cardByType = {};
      this.loadCatalog();

      // Local interactive selection state (private until submitted; strictly constrained by self.legal)
      this.selectedCardId = null;
      this.selectedTargetId = null;
      this.discardIds = new Set();
      this.roleConcealed = false;
      this.inspectSeatId = null;
      this.isBusy = false;

      // Reconnect-safe event & turn trackers
      this.hasSeenState = false;
      this.seenRoundNumber = 0;
      this.lastEventSeq = 0;
      this.lastTurnId = null;
      this.lastPhase = null;
      this.lordBannerShownRound = 0;

      // Countdown ticker
      this.countdownInterval = null;
      this.deadlineAt = null;
      this.lastTickSec = null;
    },

    async loadCatalog() {
      if (this.catalog) return;
      try {
        const res = await fetch('/api/three-kingdoms');
        if (!res.ok) return;
        const data = await res.json();
        this.catalog = data;
        this.generalById = Object.fromEntries((data.generals || []).map((g) => [g.id, g]));
        this.cardByType = Object.fromEntries((data.cards || []).map((c) => [c.type, c]));
        this.guideRendered = false;
        const st = this.host?.getState?.();
        if (this.visible && st?.gameType === 'three_kingdoms') {
          this.renderGuide();
          this.render(st);
        }
      } catch (_) {}
    },

    setVisible(visible) {
      this.visible = Boolean(visible);
      if (this.root) this.root.classList.toggle('hidden', !visible);
      if (!visible) {
        this.stopCountdown();
        this.hideOverlays();
      } else {
        if (this.topCountdownPill) this.topCountdownPill.classList.add('hidden');
        this.loadCatalog();
      }
    },

    hideOverlays() {
      this.fxTimers.clear();
      this.inspectSeatId = null;
      if (this.refs?.arrowLayer) this.refs.arrowLayer.innerHTML = '';
      if (this.refs?.floatLayer) this.refs.floatLayer.innerHTML = '';
      if (this.refs?.stageFx) this.refs.stageFx.innerHTML = '';
      if (this.refs?.roleRevealFx) {
        this.refs.roleRevealFx.classList.add('hidden');
        this.refs.roleRevealFx.innerHTML = '';
      }
      if (this.refs?.inspectModal) {
        this.refs.inspectModal.classList.add('hidden');
        this.refs.inspectModal.innerHTML = '';
      }
    },

    resetRoomTracking() {
      this.stopCountdown();
      this.hideOverlays();
      this.shellMounted = false;
      this.refs = null;
      this.selectedCardId = null;
      this.selectedTargetId = null;
      this.discardIds.clear();
      this.roleConcealed = false;
      this.inspectSeatId = null;
      this.isBusy = false;
      this.hasSeenState = false;
      this.seenRoundNumber = 0;
      this.lastEventSeq = 0;
      this.lastTurnId = null;
      this.lastPhase = null;
      this.lordBannerShownRound = 0;
      this.deadlineAt = null;
      this.lastTickSec = null;
      if (this.root) this.root.innerHTML = '';
    },

    // ==================== SIDEBAR GUIDE TAB ====================
    renderGuide() {
      if (!this.cardGuideList) return;
      if (this.guideRendered && this.cardGuideList.dataset.game === 'three_kingdoms') return;
      this.cardGuideList.dataset.game = 'three_kingdoms';
      this.guideRendered = true;

      const generals = this.catalog?.generals || [];
      const cards = this.catalog?.cards || [];
      const kindNames = { basic: '基本牌', trick: '锦囊牌', delay: '延时锦囊', equipment: '装备牌' };

      this.cardGuideList.innerHTML = `
        <div class="tk-guide-wrap">
          <div class="tk-guide-intro">
            <strong>三国风云 · 身份局图鉴</strong>
            <p>5–8 人谋略对局：主公亮明且体力 +1，其余身份阵亡揭晓。击杀反贼摸 3 张，主公误杀忠臣弃光手牌与装备。</p>
          </div>
          <div class="tk-guide-sec-title">十二武将录</div>
          <div class="tk-guide-generals">
            ${generals
              .map(
                (g) => `
              <div class="tk-guide-gen-row">
                <div class="tk-guide-gen-art">${Art.renderGeneralPortrait(g.id, 'tk-guide-port-svg')}</div>
                <div class="tk-guide-gen-body">
                  <div class="tk-guide-gen-head">
                    <strong>${UI.escapeHtml(g.name)}</strong>
                    <span class="tk-guide-hp">${g.hp} 玉</span>
                    <span class="tk-guide-skill-tag">${UI.escapeHtml(g.skill.name)}</span>
                  </div>
                  <div class="tk-guide-timing">${UI.escapeHtml(g.skill.timing)} · ${UI.escapeHtml(g.skill.limit)}</div>
                  <p>${UI.escapeHtml(g.skill.description)}</p>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
          <div class="tk-guide-sec-title">牌堆图鉴（共 ${cards.reduce((s, c) => s + c.count, 0)} 张）</div>
          <div class="tk-guide-cards">
            ${cards
              .map(
                (c) => `
              <div class="tk-guide-card-row">
                <div class="tk-guide-card-ic">${Art.renderCardArt(c.type, 'tk-guide-card-svg')}</div>
                <div class="tk-guide-card-body">
                  <div class="tk-guide-card-head">
                    <strong>${UI.escapeHtml(c.name)}</strong>
                    <span class="tk-guide-kind">${kindNames[c.kind] || c.kind}${c.range ? ` · 距${c.range}` : ''}</span>
                    <span class="tk-guide-cnt">×${c.count}</span>
                  </div>
                  <p>${UI.escapeHtml(c.description)}</p>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `;
    },

    // ==================== PERSISTENT XUAN-PAPER TABLETOP SHELL ====================
    ensureShell() {
      if (this.shellMounted && this.root?.querySelector('.tk-shell')) return;
      if (!this.root) return;

      this.root.innerHTML = `
        <div class="tk-shell">
          <!-- Static Ink-Wash Mountain Silhouette Backdrop -->
          <svg class="tk-ink-backdrop" viewBox="0 0 1200 320" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 320L0 215Q110 140 230 198T490 165T780 202T1030 148L1200 188V320Z" fill="#d9ccb2" opacity="0.52"/>
            <path d="M0 320L0 250Q160 190 340 232T670 210T980 242L1200 215V320Z" fill="#c7b89a" opacity="0.45"/>
          </svg>

          <!-- Top Scroll Header -->
          <header class="tk-top-ribbon" id="tk-top-ribbon">
            <div class="tk-ribbon-left">
              <span class="tk-phase-seal" id="tk-phase-seal">准备中</span>
              <span class="tk-turn-pill" id="tk-turn-pill">第 1 回合</span>
              <span class="tk-active-copy" id="tk-active-copy">正在整顿军马…</span>
            </div>
            <div class="tk-ribbon-right">
              <span class="tk-pile-chip" id="tk-draw-chip">${Art.renderUiIcon('deck', 'tk-inline-svg')}<span>牌堆 0</span></span>
              <span class="tk-pile-chip" id="tk-discard-chip">${Art.renderUiIcon('scroll', 'tk-inline-svg')}<span>弃牌 0</span></span>
              <span class="tk-timer-seal hidden" id="tk-timer-seal">
                ${Art.renderUiIcon('clock', 'tk-inline-svg')}
                <strong id="tk-timer-text">40s</strong>
              </span>
            </div>
          </header>

          <!-- Circular Ring Tabletop Arena -->
          <section class="tk-arena" id="tk-arena" aria-label="环形座位牌桌">
            <div class="tk-ring-board" id="tk-ring-board">
              <div class="tk-ring-compass" aria-hidden="true">
                <div class="tk-compass-inner"></div>
                <span class="tk-watermark-char">策</span>
              </div>

              <!-- Opponent Seats (Circular Ring on Desktop, Clean Grid/Strip on Mobile) -->
              <div class="tk-opponents-ring" id="tk-opponents-ring"></div>

              <!-- Center Table Hub: Prompt, Market (Harvest), Counter Window & Latest Action -->
              <div class="tk-center-hub" id="tk-center-hub"></div>
            </div>
          </section>

          <!-- Bottom Self Dashboard: Portrait + Jade HP + Equip/Delay + Action Bar + Fan/Swipe Hand -->
          <section class="tk-self-dock" id="tk-self-dock">
            <div class="tk-self-panel" id="tk-self-panel"></div>
            <div class="tk-hand-zone" id="tk-hand-zone">
              <div class="tk-action-bar" id="tk-action-bar"></div>
              <div class="tk-subpicker-bar hidden" id="tk-subpicker-bar"></div>
              <div class="tk-hand-tray" id="tk-hand-tray" aria-label="本人手牌"></div>
            </div>
          </section>

          <!-- Authoritative Overlays: Directional Slash Arrow SVG, Floating Damage/Heal, Stage Stamps, Role Reveal, General Selection, Dying Full-Screen Prompt -->
          <svg class="tk-arrow-layer" id="tk-arrow-layer" aria-hidden="true"></svg>
          <div class="tk-float-layer" id="tk-float-layer" aria-hidden="true"></div>
          <div class="tk-stage-fx" id="tk-stage-fx" aria-live="polite"></div>
          <div class="tk-role-reveal-fx hidden" id="tk-role-reveal-fx" aria-live="assertive"></div>
          <div class="tk-dying-overlay hidden" id="tk-dying-overlay" role="dialog" aria-live="assertive"></div>
          <div class="tk-general-modal hidden" id="tk-general-modal" role="dialog" aria-modal="true"></div>
          <div class="tk-inspect-modal hidden" id="tk-inspect-modal" role="dialog" aria-modal="true"></div>
        </div>
      `;

      this.refs = {
        shell: this.root.querySelector('.tk-shell'),
        phaseSeal: this.root.querySelector('#tk-phase-seal'),
        turnPill: this.root.querySelector('#tk-turn-pill'),
        activeCopy: this.root.querySelector('#tk-active-copy'),
        drawChip: this.root.querySelector('#tk-draw-chip'),
        discardChip: this.root.querySelector('#tk-discard-chip'),
        timerSeal: this.root.querySelector('#tk-timer-seal'),
        timerText: this.root.querySelector('#tk-timer-text'),
        arena: this.root.querySelector('#tk-arena'),
        ringBoard: this.root.querySelector('#tk-ring-board'),
        opponentsRing: this.root.querySelector('#tk-opponents-ring'),
        centerHub: this.root.querySelector('#tk-center-hub'),
        selfPanel: this.root.querySelector('#tk-self-panel'),
        actionBar: this.root.querySelector('#tk-action-bar'),
        subpickerBar: this.root.querySelector('#tk-subpicker-bar'),
        handTray: this.root.querySelector('#tk-hand-tray'),
        arrowLayer: this.root.querySelector('#tk-arrow-layer'),
        floatLayer: this.root.querySelector('#tk-float-layer'),
        stageFx: this.root.querySelector('#tk-stage-fx'),
        roleRevealFx: this.root.querySelector('#tk-role-reveal-fx'),
        dyingOverlay: this.root.querySelector('#tk-dying-overlay'),
        generalModal: this.root.querySelector('#tk-general-modal'),
        inspectModal: this.root.querySelector('#tk-inspect-modal')
      };

      this.refs.inspectModal.addEventListener('click', (e) => {
        if (e.target === this.refs.inspectModal || e.target.closest('[data-close-inspect]')) {
          this.inspectSeatId = null;
          this.refs.inspectModal.classList.add('hidden');
        }
      });

      this.shellMounted = true;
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
      if (!this.visible || !this.deadlineAt || !this.refs?.timerSeal || !this.refs?.timerText) return;
      const nowServer = Date.now() + (this.host?.getClockOffset?.() || 0);
      const remSec = Math.max(0, Math.ceil((this.deadlineAt - nowServer) / 1000));
      this.refs.timerSeal.classList.remove('hidden');
      this.refs.timerText.textContent = `${remSec}s`;
      const urgent = remSec <= 5 && remSec > 0;
      this.refs.timerSeal.classList.toggle('is-urgent', urgent);

      const dyingTimer = this.refs?.dyingOverlay?.querySelector('#tk-dying-sec');
      if (dyingTimer) dyingTimer.textContent = `${remSec}s`;

      if (urgent && this.lastTickSec !== remSec) {
        this.lastTickSec = remSec;
        SFX.tick(remSec <= 3);
      }
    },

    syncCountdown(deadlineAt, phase) {
      const interactivePhases = new Set([
        'SELECT_GENERAL',
        'PLAY',
        'DISCARD',
        'HARVEST',
        'RESPOND',
        'DYING',
        'COUNTER'
      ]);
      const show = typeof deadlineAt === 'number' && interactivePhases.has(phase);
      if (!show) {
        this.stopCountdown();
        this.refs?.timerSeal?.classList.add('hidden');
        return;
      }
      if (this.deadlineAt !== deadlineAt) {
        this.deadlineAt = deadlineAt;
        this.lastTickSec = null;
      }
      this.updateCountdownDisplay();
      if (!this.countdownInterval) {
        this.countdownInterval = setInterval(() => this.updateCountdownDisplay(), 200);
      }
    },

    // ==================== LOOKUP HELPERS ====================
    findPlayer(state, playerId) {
      return (state.players || []).find((p) => p.id === playerId) || null;
    },

    findSeat(tk, playerId) {
      return (tk?.seats || []).find((s) => s.playerId === playerId) || null;
    },

    displayName(state, tk, playerId) {
      const p = this.findPlayer(state, playerId);
      const seat = this.findSeat(tk, playerId);
      const gen = seat?.generalId ? this.generalById[seat.generalId] : null;
      if (gen && p) return `${gen.name}（${p.nickname}）`;
      return p?.nickname || gen?.name || playerId || '未知';
    },

    shortName(state, tk, playerId) {
      const p = this.findPlayer(state, playerId);
      const seat = this.findSeat(tk, playerId);
      const gen = seat?.generalId ? this.generalById[seat.generalId] : null;
      return gen ? gen.name : p?.nickname || playerId || '未知';
    },

    cardDef(type) {
      return this.cardByType[type] || { type, name: type, kind: 'basic', description: '' };
    },

    getSeatDomCenter(playerId) {
      if (!this.refs?.shell || !playerId) return null;
      const el = this.refs.shell.querySelector(`[data-tk-seat="${playerId}"]`);
      if (!el) return null;
      const shellRect = this.refs.shell.getBoundingClientRect();
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      return {
        x: rect.left + rect.width / 2 - shellRect.left,
        y: rect.top + rect.height / 2 - shellRect.top,
        el
      };
    },

    // ==================== AUTHORITATIVE EVENT ANIMATIONS ====================
    drawTargetArrow(sourceId, targetId, cardType, isSecondary = false) {
      if (!this.refs?.arrowLayer || !this.refs?.shell) return;
      const from = this.getSeatDomCenter(sourceId);
      const to = this.getSeatDomCenter(targetId);
      if (!from || !to) return;

      const shellRect = this.refs.shell.getBoundingClientRect();
      this.refs.arrowLayer.setAttribute('viewBox', `0 0 ${shellRect.width} ${shellRect.height}`);

      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy) || 1;
      const midX = (from.x + to.x) / 2;
      const midY = (from.y + to.y) / 2;
      // Gentle calligraphy arc curve perpendicular to line
      const bend = Math.min(64, dist * 0.22) * (isSecondary ? -1 : 1);
      const cx = midX - (dy / dist) * bend;
      const cy = midY + (dx / dist) * bend;

      const angle = Math.atan2(to.y - cy, to.x - cx);
      const tipX = to.x - Math.cos(angle) * 26;
      const tipY = to.y - Math.sin(angle) * 26;
      const headLen = 16;
      const leftX = tipX - headLen * Math.cos(angle - 0.45);
      const leftY = tipY - headLen * Math.sin(angle - 0.45);
      const rightX = tipX - headLen * Math.cos(angle + 0.45);
      const rightY = tipY - headLen * Math.sin(angle + 0.45);

      const isAttack = ['slash', 'duel', 'fire', 'flood', 'borrow'].includes(cardType);
      const strokeColor = isSecondary ? '#be8c32' : isAttack ? '#b52828' : '#2f4c6e';
      const pathId = `tk-arr-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'tk-arrow-group');
      g.innerHTML = `
        <path id="${pathId}" d="M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)}"
          fill="none" stroke="${strokeColor}" stroke-width="${isSecondary ? 3.2 : 4.6}"
          ${isSecondary ? 'stroke-dasharray="9 6"' : ''} stroke-linecap="round" class="tk-arrow-stroke" />
        <polygon points="${tipX.toFixed(1)},${tipY.toFixed(1)} ${leftX.toFixed(1)},${leftY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}"
          fill="${strokeColor}" class="tk-arrow-head" />
        <circle cx="${tipX.toFixed(1)}" cy="${tipY.toFixed(1)}" r="14" fill="none" stroke="${strokeColor}" stroke-width="2.5" class="tk-arrow-ring" />
      `;
      this.refs.arrowLayer.appendChild(g);

      // Highlight target seat briefly
      to.el.classList.add('is-arrow-hit');
      this.fxTimers.after(() => {
        to.el?.classList.remove('is-arrow-hit');
        g.remove();
      }, 1250);
    },

    spawnFloatingNumber(playerId, text, tone = 'damage') {
      if (!this.refs?.floatLayer) return;
      const pos = this.getSeatDomCenter(playerId);
      if (!pos) return;
      const el = document.createElement('div');
      el.className = `tk-float-num is-${tone}`;
      el.textContent = text;
      el.style.left = `${pos.x.toFixed(1)}px`;
      el.style.top = `${(pos.y - 12).toFixed(1)}px`;
      this.refs.floatLayer.appendChild(el);

      if (tone === 'damage') {
        pos.el.classList.remove('is-damage-shake');
        void pos.el.offsetWidth;
        pos.el.classList.add('is-damage-shake');
        this.fxTimers.after(() => pos.el?.classList.remove('is-damage-shake'), 620);
      }
      this.fxTimers.after(() => el.remove(), 1450);
    },

    showStageBanner(html, durationMs = 1900) {
      if (!this.refs?.stageFx) return;
      const item = document.createElement('div');
      item.className = 'tk-stage-callout';
      item.innerHTML = html;
      this.refs.stageFx.replaceChildren(item);
      this.fxTimers.after(() => {
        if (item.parentNode === this.refs?.stageFx) item.remove();
      }, durationMs);
    },

    showRoleRevealBanner(role, title, subtitle, generalId = null) {
      if (!this.refs?.roleRevealFx) return;
      const meta = Art.ROLE_STYLE[role] || Art.ROLE_STYLE.lord;
      this.refs.roleRevealFx.classList.remove('hidden');
      this.refs.roleRevealFx.innerHTML = `
        <div class="tk-reveal-scroll is-role-${role}">
          <div class="tk-reveal-kicker">身份亮明</div>
          <div class="tk-reveal-body">
            ${
              generalId
                ? `<div class="tk-reveal-port">${Art.renderGeneralPortrait(generalId, 'tk-reveal-port-svg')}</div>`
                : ''
            }
            <div class="tk-reveal-stamp-wrap">
              ${Art.renderRoleSeal(role, 'tk-reveal-stamp-svg', true)}
            </div>
            <div class="tk-reveal-copy">
              <strong>${UI.escapeHtml(title)}</strong>
              <span class="tk-reveal-role-lbl">【${meta.name}】</span>
              <p>${UI.escapeHtml(subtitle)}</p>
            </div>
          </div>
        </div>
      `;
      SFX.waxSeal();
      this.fxTimers.after(() => {
        if (this.refs?.roleRevealFx) {
          this.refs.roleRevealFx.classList.add('hidden');
          this.refs.roleRevealFx.innerHTML = '';
        }
      }, 2600);
    },

    processEvents(state, tk) {
      const events = tk.events || [];
      // New match/round resets sequence tracking cleanly
      if (this.seenRoundNumber !== state.roundNumber) {
        this.seenRoundNumber = state.roundNumber;
        this.lastEventSeq = 0;
        if (this.hasSeenState && tk.lordId && this.lordBannerShownRound !== state.roundNumber) {
          this.lordBannerShownRound = state.roundNumber;
          const lordPlayer = this.findPlayer(state, tk.lordId);
          this.fxTimers.after(() => {
            this.showRoleRevealBanner(
              'lord',
              `${lordPlayer?.nickname || '主公'} 亮明主公`,
              '主公先选武将，体力上限与初始体力 +1！'
            );
          }, 120);
        }
      }

      // First render on reconnect: seed lastEventSeq without replaying stale animations
      if (!this.hasSeenState) {
        this.lastEventSeq = events.length > 0 ? events[events.length - 1].seq : 0;
        if (tk.lordId && state.phase === 'SELECT_GENERAL' && this.lordBannerShownRound !== state.roundNumber) {
          this.lordBannerShownRound = state.roundNumber;
          const lordPlayer = this.findPlayer(state, tk.lordId);
          this.fxTimers.after(() => {
            this.showRoleRevealBanner(
              'lord',
              `${lordPlayer?.nickname || '主公'} 亮明主公`,
              '主公亮旗，诸将依次三选一！'
            );
          }, 150);
        }
        return;
      }

      const fresh = events.filter((e) => e.seq > this.lastEventSeq);
      if (fresh.length === 0) return;
      this.lastEventSeq = fresh[fresh.length - 1].seq;

      fresh.forEach((ev, idx) => {
        const stagger = idx * 140;
        this.fxTimers.after(() => {
          if (!this.visible) return;
          if (ev.type === 'play') {
            if (ev.playerId && ev.targetId && ev.playerId !== ev.targetId) {
              this.drawTargetArrow(ev.playerId, ev.targetId, ev.cardType, false);
            }
            if (ev.cardType === 'borrow' && ev.targetId && ev.victimId) {
              this.drawTargetArrow(ev.targetId, ev.victimId, 'slash', true);
            }
            const def = this.cardDef(ev.cardType);
            if (['slash', 'duel', 'arrows', 'borrow'].includes(ev.cardType)) SFX.daggerDrop();
            else SFX.playCard();
            this.showStageBanner(
              `
              <div class="tk-callout-card">
                <span class="tk-callout-ic">${Art.renderCardArt(ev.cardType, 'tk-callout-svg')}</span>
                <div class="tk-callout-text">
                  <strong>${UI.escapeHtml(def.name)}</strong>
                  <span>${UI.escapeHtml(ev.text)}</span>
                </div>
              </div>
            `,
              1700
            );
          } else if (ev.type === 'damage') {
            SFX.questFail();
            if (ev.targetId && ev.amount) {
              this.spawnFloatingNumber(ev.targetId, `-${ev.amount}`, 'damage');
            }
          } else if (ev.type === 'heal') {
            SFX.starDing();
            if (ev.playerId && ev.amount) {
              this.spawnFloatingNumber(ev.playerId, `+${ev.amount}`, 'heal');
            }
          } else if (ev.type === 'dying') {
            SFX.alertWarn();
          } else if (ev.type === 'death') {
            const seat = this.findSeat(tk, ev.playerId);
            const role = seat?.role || 'rebel';
            SFX.nopeSlam();
            this.showRoleRevealBanner(
              role,
              `${this.displayName(state, tk, ev.playerId)} 阵亡`,
              ev.text,
              seat?.generalId || null
            );
          } else if (ev.type === 'judge') {
            SFX.cardFlip();
            const isRed = Art.isRedSuit(ev.suit);
            this.showStageBanner(
              `
              <div class="tk-callout-card is-judge">
                <span class="tk-callout-ic">${Art.renderCardArt(ev.cardType, 'tk-callout-svg')}</span>
                <div class="tk-callout-text">
                  <strong class="${isRed ? 'is-red' : ''}">判定：${SUIT_ZH[ev.suit] || ''}${Art.formatRank(ev.rank)} · ${UI.escapeHtml(this.cardDef(ev.cardType).name)}</strong>
                  <span>${UI.escapeHtml(ev.text)}</span>
                </div>
              </div>
            `,
              2100
            );
          } else if (ev.type === 'cancel') {
            SFX.nopeSlam();
            this.showStageBanner(
              `
              <div class="tk-callout-seal">
                <span class="tk-callout-ic">${Art.renderCardArt('nullify', 'tk-callout-svg')}</span>
                <div>
                  <strong>破谕 · 无懈！</strong>
                  <span>${UI.escapeHtml(ev.text)}</span>
                </div>
              </div>
            `,
              1900
            );
          } else if (ev.type === 'skill' || ev.type === 'armor' || ev.type === 'weapon') {
            SFX.abilityPop();
            this.showStageBanner(
              `<div class="tk-callout-strip">${UI.escapeHtml(ev.text)}</div>`,
              1700
            );
          } else if (ev.type === 'respond') {
            SFX.cardFlipCrisp();
          }
        }, stagger);
      });
    },

    // ==================== MAIN RENDER ====================
    render(state) {
      if (!state || state.gameType !== 'three_kingdoms') return;
      this.ensureShell();
      this.renderGuide();

      const tk = state.threeKingdoms;
      if (!tk) return;

      const phase = state.phase;
      const self = tk.self || null;
      const aliveCount = (tk.seats || []).filter((s) => s.alive).length;
      if (this.gameAliveBadge) {
        this.gameAliveBadge.textContent = `存活 ${aliveCount}/${(tk.seats || []).length}`;
      }

      // Reset selections on turnId or phase change
      if (this.lastTurnId !== tk.turnId || this.lastPhase !== phase) {
        this.selectedCardId = null;
        this.selectedTargetId = null;
        this.discardIds.clear();
        this.isBusy = false;
      }

      // Validate current selection is still legal
      if (this.selectedCardId && self) {
        const stillInHand = (self.hand || []).some((c) => c.id === this.selectedCardId);
        if (!stillInHand) {
          this.selectedCardId = null;
          this.selectedTargetId = null;
        }
      }

      this.syncCountdown(tk.deadlineAt, phase);
      this.renderTopRibbon(state, tk, phase);
      this.renderOpponentsRing(state, tk, self, phase);
      this.renderCenterHub(state, tk, self, phase);
      this.renderSelfDock(state, tk, self, phase);
      this.renderDyingOverlay(state, tk, self, phase);
      this.renderGeneralModal(state, tk, self, phase);

      // Process authoritative events AFTER DOM seats exist so arrow & float coordinates resolve accurately
      this.processEvents(state, tk);

      this.hasSeenState = true;
      this.lastTurnId = tk.turnId;
      this.lastPhase = phase;
    },

    // ==================== TOP RIBBON ====================
    renderTopRibbon(state, tk, phase) {
      this.refs.phaseSeal.textContent = PHASE_LABELS[phase] || phase;
      this.refs.phaseSeal.className = `tk-phase-seal is-phase-${String(phase || '').toLowerCase()}`;
      this.refs.turnPill.textContent =
        tk.turnNumber > 0 ? `第 ${tk.turnNumber} 回合` : '开局选将';

      let copy = '';
      if (phase === 'SELECT_GENERAL') {
        copy = `正在等待 ${this.displayName(state, tk, tk.actorId)} 三选一挑选武将`;
      } else if (phase === 'COUNTER') {
        const cardName = this.cardDef(tk.prompt?.cardType).name;
        copy = `无懈可击窗口：是否抵消「${cardName}」（已表态 ${tk.submittedCount}/${tk.requiredCount}）`;
      } else if (phase === 'DYING') {
        copy = `${this.shortName(state, tk, tk.prompt?.targetId)} 濒死！正向 ${this.shortName(state, tk, tk.actorId)} 求桃`;
      } else if (phase === 'RESPOND') {
        const rMap = {
          slash: '出闪响应杀',
          arrows: '出闪响应万箭',
          duel: '出杀响应决斗',
          borrow: '借刀出杀或交武器',
          flood: '水淹弃装备或受伤'
        };
        copy = `等待 ${this.shortName(state, tk, tk.actorId)} ${rMap[tk.prompt?.reason] || '响应'}`;
      } else if (phase === 'HARVEST') {
        copy = `五谷丰登：等待 ${this.shortName(state, tk, tk.actorId)} 取走 1 张公开牌`;
      } else if (phase === 'GAME_OVER') {
        const winMap = { court: '主忠方胜', rebels: '反贼方胜', spy: '内奸独胜' };
        copy = winMap[tk.winnerTeam] || '战局已定';
      } else if (tk.activeId) {
        copy = `${this.displayName(state, tk, tk.activeId)} 的${PHASE_LABELS[phase] || '回合'}`;
      }
      this.refs.activeCopy.textContent = copy;

      this.refs.drawChip.innerHTML = `${Art.renderUiIcon('deck', 'tk-inline-svg')}<span>牌堆 ${tk.drawCount ?? 0}</span>`;
      this.refs.discardChip.innerHTML = `${Art.renderUiIcon('scroll', 'tk-inline-svg')}<span>弃牌 ${tk.discardCount ?? 0}</span>`;
    },

    // ==================== TARGETING DERIVATION (100% FROM self.legal) ====================
    getTargetingContext(tk, self, phase) {
      const ctx = {
        mode: null, // 'target' | 'zone' | 'borrow_target' | 'borrow_victim' | 'direct'
        validTargetIds: new Set(),
        validVictimIds: new Set(),
        validZones: [],
        optionsForCard: []
      };
      if (phase !== 'PLAY' || !self || !this.selectedCardId) return ctx;
      const opts = (self.legal || []).filter(
        (o) => o.action === 'play_card' && o.cardId === this.selectedCardId
      );
      if (opts.length === 0) return ctx;
      ctx.optionsForCard = opts;

      const hasVictim = opts.some((o) => o.victimId);
      const hasZone = opts.some((o) => o.zone);
      const hasTarget = opts.some((o) => o.targetId);

      if (!hasTarget) {
        ctx.mode = 'direct';
      } else if (hasVictim) {
        if (!this.selectedTargetId) {
          ctx.mode = 'borrow_target';
          opts.forEach((o) => ctx.validTargetIds.add(o.targetId));
        } else {
          ctx.mode = 'borrow_victim';
          opts
            .filter((o) => o.targetId === this.selectedTargetId)
            .forEach((o) => ctx.validVictimIds.add(o.victimId));
        }
      } else if (hasZone) {
        ctx.mode = 'zone';
        opts.forEach((o) => ctx.validTargetIds.add(o.targetId));
        if (this.selectedTargetId) {
          ctx.validZones = opts
            .filter((o) => o.targetId === this.selectedTargetId)
            .map((o) => o.zone);
        }
      } else {
        ctx.mode = 'target';
        opts.forEach((o) => ctx.validTargetIds.add(o.targetId));
      }
      return ctx;
    },

    // ==================== CIRCULAR RING OPPONENT SEATS ====================
    renderOpponentsRing(state, tk, self, phase) {
      const seats = tk.seats || [];
      if (seats.length === 0) return;

      const myId = state.me?.id;
      const isHost = Boolean(state.me?.isHost);
      const isPlaying = state.status === 'playing';
      const myIdx = seats.findIndex((s) => s.playerId === myId);
      const orderedOpponents = [];
      if (myIdx >= 0) {
        for (let off = 1; off < seats.length; off++) {
          orderedOpponents.push(seats[(myIdx + off) % seats.length]);
        }
      } else {
        orderedOpponents.push(...seats);
      }

      const targetCtx = this.getTargetingContext(tk, self, phase);
      const isMobile = window.innerWidth <= 860;
      const coords = RING_COORDS[orderedOpponents.length] || RING_COORDS[7];

      this.refs.opponentsRing.className = `tk-opponents-ring count-${orderedOpponents.length}`;
      this.refs.opponentsRing.innerHTML = orderedOpponents
        .map((seat, idx) => {
          const [x, y] = coords[idx] || [50, 15];
          const player = this.findPlayer(state, seat.playerId);
          const gen = seat.generalId ? this.generalById[seat.generalId] : null;
          const isTurn = tk.activeId === seat.playerId && seat.alive;
          const isActor = tk.actorId === seat.playerId && seat.alive;
          const isLord = seat.playerId === tk.lordId;
          const isTakeover = UI.isBotTakeover(player);
          const canKick = isHost && isPlaying && player && !player.isBot && seat.playerId !== myId;
          const dist = myId && tk.distances?.[myId]?.[seat.playerId];
          const isSelectableTarget =
            (targetCtx.mode === 'target' ||
              targetCtx.mode === 'zone' ||
              targetCtx.mode === 'borrow_target') &&
            targetCtx.validTargetIds.has(seat.playerId);
          const isSelectableVictim =
            targetCtx.mode === 'borrow_victim' && targetCtx.validVictimIds.has(seat.playerId);
          const isPickedSource =
            this.selectedTargetId === seat.playerId &&
            (targetCtx.mode === 'zone' || targetCtx.mode === 'borrow_victim');

          const roleToShow = seat.role || 'hidden';
          const equipHtml = ['weapon', 'armor', 'offHorse', 'defHorse']
            .map((slot) => {
              const card = seat.equipment?.[slot];
              if (!card) return '';
              const def = this.cardDef(card.type);
              const extra = slot === 'weapon' && def.range ? `·${def.range}` : slot === 'offHorse' ? '-1' : slot === 'defHorse' ? '+1' : '';
              return `<span class="tk-eq-tag is-${slot}" title="${SLOT_NAMES[slot]}：${UI.escapeHtml(def.name)}">${Art.renderUiIcon(slot, 'tk-xs-svg')}<span>${UI.escapeHtml(def.name)}${extra}</span></span>`;
            })
            .filter(Boolean)
            .join('');

          const delayHtml = (seat.delays || [])
            .map((d) => {
              const def = this.cardDef(d.type);
              return `<span class="tk-delay-tag is-${d.type}" title="判定区：${UI.escapeHtml(def.name)}">${Art.renderUiIcon(d.type, 'tk-xs-svg')}<span>${UI.escapeHtml(def.name)}</span></span>`;
            })
            .join('');

          const posStyle = isMobile ? '' : `style="left:${x}%;top:${y}%"`;

          return `
            <article
              class="tk-seat-card ${isTurn ? 'is-turn' : ''} ${isActor ? 'is-actor' : ''} ${
                !seat.alive ? 'is-dead' : ''
              } ${isLord ? 'is-lord' : ''} ${
                isSelectableTarget || isSelectableVictim ? 'is-valid-target' : ''
              } ${isPickedSource ? 'is-picked-target' : ''}"
              data-tk-seat="${seat.playerId}"
              data-player-id="${seat.playerId}"
              ${posStyle}
            >
              ${isTurn ? '<span class="tk-seat-flag is-turn">行动中</span>' : isActor ? '<span class="tk-seat-flag is-actor">待响应</span>' : ''}
              ${isSelectableTarget ? '<span class="tk-target-prompt">点选目标</span>' : ''}
              ${isSelectableVictim ? '<span class="tk-target-prompt is-victim">指定攻击目标</span>' : ''}
              ${!seat.alive ? '<div class="tk-dead-seal">阵亡</div>' : ''}

              <div class="tk-seat-top">
                <button type="button" class="tk-seat-port-btn" data-inspect-seat="${seat.playerId}" title="查看武将技能与装备详情">
                  ${Art.renderGeneralPortrait(seat.generalId, 'tk-seat-port-svg')}
                </button>
                <div class="tk-seat-meta">
                  <div class="tk-seat-head-row">
                    <strong class="tk-seat-gen">${UI.escapeHtml(gen ? gen.name : '未选将')}</strong>
                    <span class="tk-seat-role" title="${Art.ROLE_STYLE[roleToShow]?.name || ''}">
                      ${Art.renderRoleSeal(roleToShow, 'tk-mini-seal')}
                    </span>
                  </div>
                  <div class="tk-seat-nick-row">
                    <span class="tk-seat-nick">${UI.escapeHtml(player?.nickname || '')}</span>
                    ${isTakeover ? '<span class="tk-chip is-takeover">电脑接管</span>' : player?.isBot ? '<span class="tk-chip is-bot">电脑</span>' : ''}
                    ${player && !player.connected && !player.isBot ? '<span class="tk-chip is-off">离线</span>' : ''}
                    ${canKick ? `<button type="button" class="tk-kick-btn" data-kick-player="${seat.playerId}">移出</button>` : ''}
                  </div>
                  <div class="tk-seat-hp-row">${Art.renderJadeOrbs(seat.hp, seat.maxHp, true)}</div>
                  <div class="tk-seat-nums">
                    <span class="tk-num-pill">${Art.renderUiIcon('hand', 'tk-xs-svg')}<span>${seat.handCount}</span></span>
                    ${Number.isFinite(dist) ? `<span class="tk-num-pill is-dist">距 ${dist}</span>` : ''}
                    <span class="tk-num-pill">攻 ${seat.range || 1}</span>
                  </div>
                </div>
              </div>

              ${
                equipHtml || delayHtml
                  ? `<div class="tk-seat-zones">${equipHtml}${delayHtml}</div>`
                  : ''
              }
            </article>
          `;
        })
        .join('');

      // Bind host kick buttons
      this.refs.opponentsRing.querySelectorAll('[data-kick-player]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.host.requestKickPlayer(btn.dataset.kickPlayer);
        });
      });

      // Bind seat click for targeting OR inspecting general
      this.refs.opponentsRing.querySelectorAll('.tk-seat-card').forEach((cardEl) => {
        cardEl.addEventListener('click', (e) => {
          if (e.target.closest('[data-kick-player]')) return;
          const sid = cardEl.dataset.tkSeat;
          if (cardEl.classList.contains('is-valid-target')) {
            this.handleSeatTargetClick(state, tk, sid);
            return;
          }
          if (e.target.closest('[data-inspect-seat]')) {
            this.openInspectModal(state, tk, sid);
          }
        });
      });
    },

    // ==================== CENTER TABLE HUB ====================
    renderCenterHub(state, tk, self, phase) {
      const hub = this.refs.centerHub;

      // 1. HARVEST (开仓·五谷) open market cards
      if (phase === 'HARVEST' && (tk.market || []).length > 0) {
        const isMyPick = tk.actorId === state.me?.id;
        hub.innerHTML = `
          <div class="tk-hub-box is-harvest">
            <div class="tk-hub-title">开仓 · 五谷丰登${isMyPick ? '（请点选 1 张牌收入手牌）' : `（等待 ${UI.escapeHtml(this.shortName(state, tk, tk.actorId))} 选牌）`}</div>
            <div class="tk-market-grid">
              ${tk.market
                .map((c) => {
                  const def = this.cardDef(c.type);
                  const red = Art.isRedSuit(c.suit);
                  return `
                    <button type="button" class="tk-market-card ${isMyPick ? 'is-pickable' : ''}" data-take-card="${c.id}" ${isMyPick && !this.isBusy ? '' : 'disabled'}>
                      <div class="tk-card-corner ${red ? 'is-red' : ''}">
                        <span>${Art.formatRank(c.rank)}</span>
                        ${Art.renderSuitSvg(c.suit, 'tk-corner-suit')}
                      </div>
                      <div class="tk-market-art">${Art.renderCardArt(c.type, 'tk-market-svg')}</div>
                      <div class="tk-market-name">${UI.escapeHtml(def.name)}</div>
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>
        `;
        hub.querySelectorAll('[data-take-card]:not(:disabled)').forEach((btn) => {
          btn.addEventListener('click', () => this.submitAction('take_card', { cardId: btn.dataset.takeCard }));
        });
        return;
      }

      // 2. COUNTER (破谕·无懈) 6s response window
      if (phase === 'COUNTER') {
        const cardName = this.cardDef(tk.prompt?.cardType).name;
        const srcName = this.shortName(state, tk, tk.prompt?.sourceId);
        const tgtName = tk.prompt?.targetId ? this.shortName(state, tk, tk.prompt.targetId) : '全场';
        const myNullify = (self?.legal || []).find((o) => o.action === 'respond');
        const canPass = (self?.legal || []).some((o) => o.action === 'pass');

        hub.innerHTML = `
          <div class="tk-hub-box is-counter">
            <div class="tk-hub-title">破谕 · 无懈可击窗口</div>
            <div class="tk-hub-desc">
              <strong>${UI.escapeHtml(srcName)}</strong> 对 <strong>${UI.escapeHtml(tgtName)}</strong> 打出「<strong>${UI.escapeHtml(cardName)}</strong>」
            </div>
            <div class="tk-hub-progress">全桌表态进度：${tk.submittedCount} / ${tk.requiredCount}（保密）</div>
            <div class="tk-hub-btns">
              ${
                self?.passed
                  ? '<span class="tk-passed-note">你已放弃本次无懈，等待其余玩家…</span>'
                  : `
                    ${
                      myNullify
                        ? `<button type="button" class="tk-btn tk-btn-cinnabar" id="tk-btn-counter-play" ${this.isBusy ? 'disabled' : ''}>打出「破谕·无懈」抵消</button>`
                        : ''
                    }
                    ${
                      canPass
                        ? `<button type="button" class="tk-btn tk-btn-ink" id="tk-btn-counter-pass" ${this.isBusy ? 'disabled' : ''}>放弃无懈</button>`
                        : ''
                    }
                  `
              }
            </div>
          </div>
        `;
        hub.querySelector('#tk-btn-counter-play')?.addEventListener('click', () => {
          if (myNullify) this.submitAction('respond', { cardId: myNullify.cardId });
        });
        hub.querySelector('#tk-btn-counter-pass')?.addEventListener('click', () => {
          this.submitAction('pass', {});
        });
        return;
      }

      // 3. Default center chronicle scroll showing latest 3 authoritative public events + active wine/attack indicator
      const recent = (tk.events || []).slice(-3);
      const statusTags = [];
      if (tk.activeId && phase === 'PLAY') {
        statusTags.push(`主动杀 ${tk.attackUsed}/${tk.attackLimit}`);
        if (tk.wine) statusTags.push('已蓄酒（下张杀伤害 +1）');
      }
      hub.innerHTML = `
        <div class="tk-hub-box is-chronicle">
          <div class="tk-hub-title">战局竹简${statusTags.length ? ` · ${statusTags.join(' · ')}` : ''}</div>
          <div class="tk-chronicle-list">
            ${
              recent.length > 0
                ? recent.map((e) => `<div class="tk-chronicle-line">${UI.escapeHtml(e.text)}</div>`).join('')
                : '<div class="tk-chronicle-line">战鼓初鸣，静候诸将落子…</div>'
            }
          </div>
        </div>
      `;
    },

    // ==================== BOTTOM SELF PANEL + ACTION BAR + FAN/SWIPE HAND ====================
    renderSelfDock(state, tk, self, phase) {
      const mySeat = this.findSeat(tk, state.me?.id);
      const targetCtx = this.getTargetingContext(tk, self, phase);

      // 1. Self General Card + Jade HP + Private Role + Equipment + Delays
      if (!self || !mySeat) {
        this.refs.selfPanel.innerHTML = `
          <div class="tk-spectator-box">
            ${Art.renderUiIcon('eye', 'tk-inline-svg')}
            <span>你正在观战《三国风云》，下局开始将自动入座。</span>
          </div>
        `;
        this.refs.actionBar.innerHTML = '';
        this.refs.subpickerBar.classList.add('hidden');
        this.refs.handTray.innerHTML = '';
        return;
      }

      const gen = mySeat.generalId ? this.generalById[mySeat.generalId] : null;
      const isTurn = tk.activeId === mySeat.playerId && mySeat.alive;
      const isActor = tk.actorId === mySeat.playerId && mySeat.alive;
      const isVictimSelectable =
        targetCtx.mode === 'borrow_victim' && targetCtx.validVictimIds.has(mySeat.playerId);

      const equipHtml = ['weapon', 'armor', 'offHorse', 'defHorse']
        .map((slot) => {
          const card = mySeat.equipment?.[slot];
          const def = card ? this.cardDef(card.type) : null;
          const extra =
            card && slot === 'weapon' && def.range
              ? ` · 距${def.range}`
              : card && slot === 'offHorse'
                ? ' (-1)'
                : card && slot === 'defHorse'
                  ? ' (+1)'
                  : '';
          return `
            <div class="tk-self-eq-slot ${card ? 'is-filled' : 'is-empty'}">
              <span class="tk-eq-slot-ic">${Art.renderUiIcon(slot, 'tk-xs-svg')}</span>
              <span class="tk-eq-slot-name">${card ? UI.escapeHtml(def.name) + extra : SLOT_NAMES[slot] + '空'}</span>
            </div>
          `;
        })
        .join('');

      const delayHtml = (mySeat.delays || [])
        .map((d) => {
          const def = this.cardDef(d.type);
          return `<span class="tk-delay-tag is-${d.type}">${Art.renderUiIcon(d.type, 'tk-xs-svg')}<span>${UI.escapeHtml(def.name)}</span></span>`;
        })
        .join('');

      const roleShown = this.roleConcealed && self.role !== 'lord' ? 'hidden' : self.role;

      this.refs.selfPanel.innerHTML = `
        <div class="tk-self-card ${isTurn ? 'is-turn' : ''} ${!mySeat.alive ? 'is-dead' : ''} ${
          isVictimSelectable ? 'is-valid-target' : ''
        }" data-tk-seat="${mySeat.playerId}" data-player-id="${mySeat.playerId}">
          <div class="tk-self-top">
            <button type="button" class="tk-self-port-btn" id="tk-btn-self-inspect" title="点击查看武将完整技能">
              ${Art.renderGeneralPortrait(mySeat.generalId, 'tk-self-port-svg')}
            </button>
            <div class="tk-self-info">
              <div class="tk-self-name-line">
                <strong>${UI.escapeHtml(gen ? gen.name : '待选将')}</strong>
                <button type="button" class="tk-self-role-btn" id="tk-btn-toggle-role" title="点击盖住/翻看本人身份防偷看">
                  ${Art.renderRoleSeal(roleShown, 'tk-mini-seal')}
                  <span>${this.roleConcealed && self.role !== 'lord' ? '已盖住' : ROLE_NAMES[self.role] || ''}</span>
                </button>
              </div>
              <div class="tk-self-hp-line">${Art.renderJadeOrbs(mySeat.hp, mySeat.maxHp, false)}</div>
              ${
                gen
                  ? `<div class="tk-self-skill-brief"><strong>【${UI.escapeHtml(gen.skill.name)}】</strong>${UI.escapeHtml(gen.skill.timing)}</div>`
                  : ''
              }
              <div class="tk-self-meta-line">
                <span>手牌 ${(self.hand || []).length}</span>
                <span>攻距 ${mySeat.range || 1}</span>
                ${tk.activeId === mySeat.playerId && tk.wine ? '<span class="tk-wine-pill">已蓄酒</span>' : ''}
                ${isActor ? '<span class="tk-you-act-pill">轮到你操作</span>' : ''}
              </div>
            </div>
          </div>
          <div class="tk-self-equip-grid">${equipHtml}</div>
          ${delayHtml ? `<div class="tk-self-delays">判定区：${delayHtml}</div>` : ''}
        </div>
      `;

      this.refs.selfPanel.querySelector('#tk-btn-self-inspect')?.addEventListener('click', () => {
        this.openInspectModal(state, tk, mySeat.playerId);
      });
      this.refs.selfPanel.querySelector('#tk-btn-toggle-role')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (self.role === 'lord') return;
        this.roleConcealed = !this.roleConcealed;
        SFX.cardFlip();
        this.render(this.host.getState());
      });
      if (isVictimSelectable) {
        this.refs.selfPanel.querySelector('.tk-self-card')?.addEventListener('click', () => {
          this.handleSeatTargetClick(state, tk, mySeat.playerId);
        });
      }

      // 2. Action Bar & Subpicker Bar (driven strictly by self.legal!)
      this.renderActionControls(state, tk, self, phase, targetCtx);

      // 3. Hand Cards (Fan-spread on desktop, horizontal swipe on mobile portrait)
      this.renderHandCards(state, tk, self, phase);
    },

    renderActionControls(state, tk, self, phase, targetCtx) {
      const bar = this.refs.actionBar;
      const sub = this.refs.subpickerBar;
      const legal = self.legal || [];
      const isActor = tk.actorId === state.me?.id;

      sub.classList.add('hidden');
      sub.innerHTML = '';

      // A. PLAY phase (own turn)
      if (phase === 'PLAY' && isActor) {
        const selectedCard = (self.hand || []).find((c) => c.id === this.selectedCardId);
        const selDef = selectedCard ? this.cardDef(selectedCard.type) : null;
        let promptText = `出牌阶段（主动杀 ${tk.attackUsed}/${tk.attackLimit}）：点选高亮手牌打出，或结束出牌`;
        let primaryBtn = '';

        if (selectedCard && targetCtx.mode === 'direct') {
          promptText = `已选「${selDef.name}」：${selDef.description}`;
          primaryBtn = `<button type="button" class="tk-btn tk-btn-cinnabar" id="tk-btn-play-direct" ${this.isBusy ? 'disabled' : ''}>打出「${UI.escapeHtml(selDef.name)}」</button>`;
        } else if (selectedCard && targetCtx.mode === 'target') {
          promptText = `请点击桌面上红框高亮的合法目标，或从下方快捷选择「${selDef.name}」目标：`;
        } else if (selectedCard && targetCtx.mode === 'zone') {
          promptText = this.selectedTargetId
            ? `请选择要对「${this.shortName(state, tk, this.selectedTargetId)}」施放「${selDef.name}」的牌区：`
            : `请先点选「${selDef.name}」的合法目标座位：`;
        } else if (selectedCard && targetCtx.mode === 'borrow_target') {
          promptText = '假令·借刀（第 1 步）：点选一名持有武器的目标座位';
        } else if (selectedCard && targetCtx.mode === 'borrow_victim') {
          promptText = `假令·借刀（第 2 步）：指定「${this.shortName(state, tk, this.selectedTargetId)}」出杀攻击的对象`;
        }

        bar.innerHTML = `
          <div class="tk-action-copy">${UI.escapeHtml(promptText)}</div>
          <div class="tk-action-btns">
            ${primaryBtn}
            ${
              this.selectedCardId
                ? '<button type="button" class="tk-btn tk-btn-ghost" id="tk-btn-cancel-sel">取消选中</button>'
                : ''
            }
            <button type="button" class="tk-btn tk-btn-ink" id="tk-btn-end-play" ${this.isBusy ? 'disabled' : ''}>结束出牌</button>
          </div>
        `;

        bar.querySelector('#tk-btn-play-direct')?.addEventListener('click', () => {
          this.submitAction('play_card', { cardId: this.selectedCardId });
        });
        bar.querySelector('#tk-btn-cancel-sel')?.addEventListener('click', () => {
          this.selectedCardId = null;
          this.selectedTargetId = null;
          this.render(this.host.getState());
        });
        bar.querySelector('#tk-btn-end-play')?.addEventListener('click', () => {
          this.submitAction('end_play', {});
        });

        // Subpicker chips for effortless desktop & mobile targeting / zone / borrow victim selection
        if (selectedCard && (targetCtx.mode === 'target' || targetCtx.mode === 'borrow_target' || (targetCtx.mode === 'zone' && !this.selectedTargetId))) {
          sub.classList.remove('hidden');
          sub.innerHTML = `
            <span class="tk-sub-label">可选目标：</span>
            ${[...targetCtx.validTargetIds]
              .map(
                (tid) =>
                  `<button type="button" class="tk-sub-chip" data-sub-target="${tid}">${UI.escapeHtml(this.shortName(state, tk, tid))}</button>`
              )
              .join('')}
          `;
          sub.querySelectorAll('[data-sub-target]').forEach((btn) => {
            btn.addEventListener('click', () => this.handleSeatTargetClick(state, tk, btn.dataset.subTarget));
          });
        } else if (selectedCard && targetCtx.mode === 'zone' && this.selectedTargetId) {
          const tgtSeat = this.findSeat(tk, this.selectedTargetId);
          sub.classList.remove('hidden');
          sub.innerHTML = `
            <span class="tk-sub-label">${UI.escapeHtml(this.shortName(state, tk, this.selectedTargetId))} · 选择牌区：</span>
            ${targetCtx.validZones
              .map((z) => {
                let lbl = ZONE_NAMES[z] || z;
                if (tgtSeat?.equipment?.[z]) {
                  lbl = `${SLOT_NAMES[z]}：${this.cardDef(tgtSeat.equipment[z].type).name}`;
                }
                return `<button type="button" class="tk-sub-chip is-zone" data-sub-zone="${z}">${UI.escapeHtml(lbl)}</button>`;
              })
              .join('')}
            <button type="button" class="tk-sub-chip is-back" id="tk-sub-retarget">重选目标</button>
          `;
          sub.querySelectorAll('[data-sub-zone]').forEach((btn) => {
            btn.addEventListener('click', () => {
              this.submitAction('play_card', {
                cardId: this.selectedCardId,
                targetId: this.selectedTargetId,
                zone: btn.dataset.subZone
              });
            });
          });
          sub.querySelector('#tk-sub-retarget')?.addEventListener('click', () => {
            this.selectedTargetId = null;
            this.render(this.host.getState());
          });
        } else if (selectedCard && targetCtx.mode === 'borrow_victim') {
          sub.classList.remove('hidden');
          sub.innerHTML = `
            <span class="tk-sub-label">令其出杀攻击：</span>
            ${[...targetCtx.validVictimIds]
              .map(
                (vid) =>
                  `<button type="button" class="tk-sub-chip is-victim" data-sub-victim="${vid}">${UI.escapeHtml(this.shortName(state, tk, vid))}${vid === state.me?.id ? '（自己）' : ''}</button>`
              )
              .join('')}
            <button type="button" class="tk-sub-chip is-back" id="tk-sub-retarget">重选借刀对象</button>
          `;
          sub.querySelectorAll('[data-sub-victim]').forEach((btn) => {
            btn.addEventListener('click', () => this.handleSeatTargetClick(state, tk, btn.dataset.subVictim));
          });
          sub.querySelector('#tk-sub-retarget')?.addEventListener('click', () => {
            this.selectedTargetId = null;
            this.render(this.host.getState());
          });
        }
        return;
      }

      // B. DISCARD phase
      if (phase === 'DISCARD' && isActor && self.discardCount > 0) {
        const ready = this.discardIds.size === self.discardCount && !this.isBusy;
        bar.innerHTML = `
          <div class="tk-action-copy is-warn">弃牌阶段：请点选 <strong>${self.discardCount}</strong> 张手牌弃置（已选 ${this.discardIds.size}/${self.discardCount}）</div>
          <div class="tk-action-btns">
            <button type="button" class="tk-btn tk-btn-cinnabar" id="tk-btn-confirm-discard" ${ready ? '' : 'disabled'}>确认弃牌</button>
          </div>
        `;
        bar.querySelector('#tk-btn-confirm-discard')?.addEventListener('click', () => {
          this.submitAction('discard', { cardIds: [...this.discardIds] });
        });
        return;
      }

      // C. RESPOND phase (slash/arrows dodge, duel/borrow slash, flood shed_equipment)
      if (phase === 'RESPOND' && isActor) {
        const reason = tk.prompt?.reason;
        if (reason === 'flood') {
          const shedOpts = legal.filter((o) => o.action === 'shed_equipment');
          const mySeat = this.findSeat(tk, state.me?.id);
          bar.innerHTML = `
            <div class="tk-action-copy is-warn">决堤·水淹：选择弃置一件装备抵御，或放弃承受 1 点伤害</div>
            <div class="tk-action-btns">
              ${shedOpts
                .map((o) => {
                  const eqCard = mySeat?.equipment?.[o.zone];
                  const eqName = eqCard ? this.cardDef(eqCard.type).name : SLOT_NAMES[o.zone];
                  return `<button type="button" class="tk-btn tk-btn-gold" data-shed-zone="${o.zone}" ${this.isBusy ? 'disabled' : ''}>弃「${UI.escapeHtml(eqName)}」</button>`;
                })
                .join('')}
              <button type="button" class="tk-btn tk-btn-cinnabar" id="tk-btn-resp-pass" ${this.isBusy ? 'disabled' : ''}>放弃（受 1 点伤害）</button>
            </div>
          `;
          bar.querySelectorAll('[data-shed-zone]').forEach((btn) => {
            btn.addEventListener('click', () => this.submitAction('shed_equipment', { zone: btn.dataset.shedZone }));
          });
          bar.querySelector('#tk-btn-resp-pass')?.addEventListener('click', () => this.submitAction('pass', {}));
          return;
        }

        const firstResp = legal.find((o) => o.action === 'respond');
        const needSlash = reason === 'duel' || reason === 'borrow';
        const needName = needSlash ? '杀' : '闪';
        const passLabel =
          reason === 'borrow' ? '放弃（交出武器）' : '放弃响应（受伤害）';
        const msg =
          reason === 'borrow'
            ? `假令·借刀：请出「杀」攻击 ${this.shortName(state, tk, tk.prompt?.targetId)}，否则交出武器`
            : reason === 'duel'
              ? '阵前·决斗：请打出「杀」应战！'
              : reason === 'arrows'
                ? '覆羽·万箭：请打出「闪」抵挡箭雨！'
                : `遭到 ${this.shortName(state, tk, tk.prompt?.sourceId)} 出「杀」！请打出「闪」抵消`;

        bar.innerHTML = `
          <div class="tk-action-copy is-warn">${UI.escapeHtml(msg)}</div>
          <div class="tk-action-btns">
            ${
              firstResp
                ? `<button type="button" class="tk-btn tk-btn-cinnabar" id="tk-btn-resp-quick" ${this.isBusy ? 'disabled' : ''}>打出「${needName}」</button>`
                : '<span class="tk-no-card-note">手牌中无可用「' + needName + '」</span>'
            }
            <button type="button" class="tk-btn tk-btn-ink" id="tk-btn-resp-pass" ${this.isBusy ? 'disabled' : ''}>${passLabel}</button>
          </div>
        `;
        bar.querySelector('#tk-btn-resp-quick')?.addEventListener('click', () => {
          if (firstResp) this.submitAction('respond', { cardId: firstResp.cardId });
        });
        bar.querySelector('#tk-btn-resp-pass')?.addEventListener('click', () => this.submitAction('pass', {}));
        return;
      }

      // D. Default waiting status
      bar.innerHTML = `
        <div class="tk-action-copy">
          ${
            phase === 'GAME_OVER'
              ? '战局已定，请在结算卷宗中查看胜负结果。'
              : phase === 'DYING'
                ? '濒死求桃进行中，请留意屏幕中央求桃提示…'
                : phase === 'COUNTER'
                  ? '无懈可击窗口开启中，请在牌桌中央表态…'
                  : `等待 ${UI.escapeHtml(this.shortName(state, tk, tk.actorId || tk.activeId))} 行动…`
          }
        </div>
      `;
    },

    renderHandCards(state, tk, self, phase) {
      const hand = self.hand || [];
      const legal = self.legal || [];
      const playableIds = new Set(
        legal
          .filter((o) => o.action === 'play_card' || o.action === 'respond')
          .map((o) => o.cardId)
      );
      const isDiscard = phase === 'DISCARD' && tk.actorId === state.me?.id && self.discardCount > 0;
      const isMobile = window.innerWidth <= 860;

      if (hand.length === 0) {
        this.refs.handTray.innerHTML = '<div class="tk-hand-empty">当前暂无手牌</div>';
        return;
      }

      const n = hand.length;
      const mid = (n - 1) / 2;
      const maxSpanDeg = Math.min(26, n * 3.2);
      const stepDeg = n > 1 ? maxSpanDeg / (n - 1) : 0;

      this.refs.handTray.className = `tk-hand-tray ${isMobile ? 'is-mobile-swipe' : 'is-fan-spread'}`;
      this.refs.handTray.innerHTML = hand
        .map((card, idx) => {
          const def = this.cardDef(card.type);
          const red = Art.isRedSuit(card.suit);
          const canClick = isDiscard || playableIds.has(card.id);
          const isSelected = isDiscard
            ? this.discardIds.has(card.id)
            : this.selectedCardId === card.id;
          const rot = isMobile ? 0 : (idx - mid) * stepDeg;
          const arcY = isMobile ? 0 : Math.abs(idx - mid) * Math.min(5, 16 / Math.max(1, n));
          const fanStyle = isMobile
            ? ''
            : `style="--fan-rot:${rot.toFixed(2)}deg;--fan-y:${arcY.toFixed(1)}px;z-index:${isSelected ? 40 : idx + 2}"`;
          const kindCls = `is-kind-${def.kind || 'basic'}`;

          return `
            <button
              type="button"
              class="tk-hand-card ${kindCls} ${canClick ? 'is-playable' : 'is-dim'} ${
                isSelected ? 'is-selected' : ''
              }"
              data-hand-card="${card.id}"
              title="${UI.escapeHtml(def.name)}：${UI.escapeHtml(def.description)}"
              ${fanStyle}
            >
              <div class="tk-card-corner ${red ? 'is-red' : ''}">
                <span class="tk-card-rank">${Art.formatRank(card.rank)}</span>
                ${Art.renderSuitSvg(card.suit, 'tk-corner-suit')}
              </div>
              <div class="tk-card-art-frame">${Art.renderCardArt(card.type, 'tk-card-art-svg')}</div>
              <div class="tk-card-name">${UI.escapeHtml(def.name)}</div>
              <div class="tk-card-tag">${def.range ? `攻距 ${def.range}` : def.slot === 'armor' ? '防具' : def.slot === 'offHorse' ? '距离 -1' : def.slot === 'defHorse' ? '防御 +1' : def.kind === 'delay' ? '延时' : def.kind === 'trick' ? '锦囊' : '基本'}</div>
              ${isSelected ? '<span class="tk-card-check">选</span>' : ''}
            </button>
          `;
        })
        .join('');

      this.refs.handTray.querySelectorAll('[data-hand-card]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.dataset.handCard;
          if (isDiscard) {
            if (this.discardIds.has(cid)) {
              this.discardIds.delete(cid);
            } else if (this.discardIds.size < self.discardCount) {
              this.discardIds.add(cid);
            }
            SFX.voteCast();
            this.render(this.host.getState());
            return;
          }

          if (!playableIds.has(cid)) return;

          // In RESPOND / COUNTER / DYING: clicking a legal card immediately plays respond!
          if (phase === 'RESPOND' || phase === 'COUNTER' || phase === 'DYING') {
            this.submitAction('respond', { cardId: cid });
            return;
          }

          // In PLAY: clicking already-selected direct card plays it; otherwise selects card
          if (phase === 'PLAY') {
            if (this.selectedCardId === cid) {
              const ctx = this.getTargetingContext(tk, self, phase);
              if (ctx.mode === 'direct') {
                this.submitAction('play_card', { cardId: cid });
              } else {
                this.selectedCardId = null;
                this.selectedTargetId = null;
                this.render(this.host.getState());
              }
              return;
            }
            this.selectedCardId = cid;
            this.selectedTargetId = null;
            SFX.voteCast();
            this.render(this.host.getState());
          }
        });
      });
    },

    handleSeatTargetClick(state, tk, seatId) {
      const self = tk.self;
      if (!self || !this.selectedCardId) return;
      const ctx = this.getTargetingContext(tk, self, state.phase);
      if (ctx.mode === 'target' && ctx.validTargetIds.has(seatId)) {
        this.submitAction('play_card', { cardId: this.selectedCardId, targetId: seatId });
      } else if ((ctx.mode === 'zone' || ctx.mode === 'borrow_target') && ctx.validTargetIds.has(seatId)) {
        this.selectedTargetId = seatId;
        SFX.voteCast();
        this.render(this.host.getState());
      } else if (ctx.mode === 'borrow_victim' && ctx.validVictimIds.has(seatId)) {
        this.submitAction('play_card', {
          cardId: this.selectedCardId,
          targetId: this.selectedTargetId,
          victimId: seatId
        });
      }
    },

    // ==================== FULL-SCREEN DYING RESCUE OVERLAY ====================
    renderDyingOverlay(state, tk, self, phase) {
      const overlay = this.refs.dyingOverlay;
      if (phase !== 'DYING') {
        overlay.classList.add('hidden');
        overlay.innerHTML = '';
        return;
      }

      const dyingId = tk.prompt?.targetId;
      const dyingSeat = this.findSeat(tk, dyingId);
      const isMyTurnToSave = tk.actorId === state.me?.id;
      const isSelfDying = dyingId === state.me?.id;
      const legal = self?.legal || [];
      const rescueCards = legal
        .filter((o) => o.action === 'respond')
        .map((o) => {
          const card = (self?.hand || []).find((c) => c.id === o.cardId);
          return { cardId: o.cardId, type: card?.type || 'peach', card };
        });
      const firstPeach = rescueCards.find((r) => r.type === 'peach');
      const firstWine = rescueCards.find((r) => r.type === 'wine');
      const nowServer = Date.now() + (this.host?.getClockOffset?.() || 0);
      const remSec = tk.deadlineAt ? Math.max(0, Math.ceil((tk.deadlineAt - nowServer) / 1000)) : 10;

      overlay.classList.remove('hidden');
      overlay.classList.toggle('is-actor-fullscreen', isMyTurnToSave);
      overlay.innerHTML = `
        <div class="tk-dying-banner">
          <div class="tk-dying-top-seal">
            <span class="tk-dying-kicker">危在旦夕 · 濒死求桃</span>
            <span class="tk-dying-clock" id="tk-dying-sec">${remSec}s</span>
          </div>
          <div class="tk-dying-main">
            <div class="tk-dying-port">${Art.renderGeneralPortrait(dyingSeat?.generalId, 'tk-dying-port-svg')}</div>
            <div class="tk-dying-copy">
              <strong>${UI.escapeHtml(this.displayName(state, tk, dyingId))} 濒死！</strong>
              <div class="tk-dying-hp">${Art.renderJadeOrbs(dyingSeat?.hp ?? 0, dyingSeat?.maxHp ?? 4, false)}</div>
              <p>${
                isMyTurnToSave
                  ? isSelfDying
                    ? '你正处于濒死状态！可打「桃」或饮「酒」自救，回复至 1 点体力方可脱险。'
                    : `轮到你表态：是否打出「桃」挽救 ${UI.escapeHtml(this.shortName(state, tk, dyingId))}？`
                  : `正向 ${UI.escapeHtml(this.displayName(state, tk, tk.actorId))} 顺位求桃…`
              }</p>
            </div>
          </div>
          ${
            isMyTurnToSave
              ? `
                <div class="tk-dying-actions">
                  ${
                    firstPeach
                      ? `<button type="button" class="tk-btn tk-btn-jade tk-btn-lg" id="tk-btn-dying-peach" ${this.isBusy ? 'disabled' : ''}>${Art.renderUiIcon('peach', 'tk-inline-svg')}<span>出「桃」救治（+1 玉）</span></button>`
                      : ''
                  }
                  ${
                    firstWine
                      ? `<button type="button" class="tk-btn tk-btn-gold tk-btn-lg" id="tk-btn-dying-wine" ${this.isBusy ? 'disabled' : ''}>饮「酒」自救（+1 玉）</button>`
                      : ''
                  }
                  ${
                    !firstPeach && !firstWine
                      ? '<span class="tk-dying-none">你手头没有可用的救命牌</span>'
                      : ''
                  }
                  <button type="button" class="tk-btn tk-btn-ink tk-btn-lg" id="tk-btn-dying-pass" ${this.isBusy ? 'disabled' : ''}>放弃救助</button>
                </div>
              `
              : ''
          }
        </div>
      `;

      overlay.querySelector('#tk-btn-dying-peach')?.addEventListener('click', () => {
        if (firstPeach) this.submitAction('respond', { cardId: firstPeach.cardId });
      });
      overlay.querySelector('#tk-btn-dying-wine')?.addEventListener('click', () => {
        if (firstWine) this.submitAction('respond', { cardId: firstWine.cardId });
      });
      overlay.querySelector('#tk-btn-dying-pass')?.addEventListener('click', () => {
        this.submitAction('pass', {});
      });
    },

    // ==================== SELECT GENERAL (3-PICK-1) MODAL ====================
    renderGeneralModal(state, tk, self, phase) {
      const modal = this.refs.generalModal;
      const candidates = self?.candidates || [];
      if (phase !== 'SELECT_GENERAL' || candidates.length === 0) {
        modal.classList.add('hidden');
        modal.innerHTML = '';
        return;
      }

      const isLord = state.me?.id === tk.lordId;
      modal.classList.remove('hidden');
      modal.innerHTML = `
        <div class="tk-gen-scroll-box">
          <div class="tk-gen-modal-head">
            <span class="tk-gen-role-badge">${Art.renderRoleSeal(self.role, 'tk-mini-seal')}<span>你的身份：${ROLE_NAMES[self.role] || ''}</span></span>
            <h3>请从以下三位武将中择一登坛${isLord ? '（主公体力 +1）' : ''}</h3>
          </div>
          <div class="tk-gen-choices">
            ${candidates
              .map((gid) => {
                const g = this.generalById[gid] || {
                  id: gid,
                  name: gid,
                  hp: 4,
                  skill: { name: '技能', timing: '', limit: '', description: '' }
                };
                const effHp = g.hp + (isLord ? 1 : 0);
                return `
                  <button type="button" class="tk-gen-choice-card" data-choose-gen="${gid}" ${this.isBusy ? 'disabled' : ''}>
                    <div class="tk-gen-choice-port">${Art.renderGeneralPortrait(gid, 'tk-choice-port-svg')}</div>
                    <div class="tk-gen-choice-meta">
                      <div class="tk-gen-choice-name">
                        <strong>${UI.escapeHtml(g.name)}</strong>
                        <span>${Art.renderJadeOrbs(effHp, effHp, true)}</span>
                      </div>
                      <div class="tk-gen-choice-skill">
                        <span class="tk-skill-pill">${UI.escapeHtml(g.skill.name)}</span>
                        <small>${UI.escapeHtml(g.skill.timing)} · ${UI.escapeHtml(g.skill.limit)}</small>
                      </div>
                      <p class="tk-gen-choice-desc">${UI.escapeHtml(g.skill.description)}</p>
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `;

      modal.querySelectorAll('[data-choose-gen]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.submitAction('choose_general', { generalId: btn.dataset.chooseGen });
        });
      });
    },

    // ==================== SEAT / GENERAL DETAIL INSPECT MODAL ====================
    openInspectModal(state, tk, seatId) {
      const seat = this.findSeat(tk, seatId);
      const player = this.findPlayer(state, seatId);
      if (!seat || !this.refs?.inspectModal) return;
      this.inspectSeatId = seatId;
      const gen = seat.generalId ? this.generalById[seat.generalId] : null;
      const roleShown = seat.playerId === state.me?.id ? tk.self?.role : seat.role || 'hidden';

      const eqLines = ['weapon', 'armor', 'offHorse', 'defHorse']
        .map((slot) => {
          const c = seat.equipment?.[slot];
          if (!c) return '';
          const def = this.cardDef(c.type);
          return `<div class="tk-insp-line"><strong>${SLOT_NAMES[slot]} · ${UI.escapeHtml(def.name)}</strong>（${SUIT_ZH[c.suit] || ''}${Art.formatRank(c.rank)}）：${UI.escapeHtml(def.description)}</div>`;
        })
        .filter(Boolean)
        .join('');

      const delayLines = (seat.delays || [])
        .map((c) => {
          const def = this.cardDef(c.type);
          return `<div class="tk-insp-line is-delay"><strong>判定区 · ${UI.escapeHtml(def.name)}</strong>（${SUIT_ZH[c.suit] || ''}${Art.formatRank(c.rank)}）：${UI.escapeHtml(def.description)}</div>`;
        })
        .join('');

      this.refs.inspectModal.classList.remove('hidden');
      this.refs.inspectModal.innerHTML = `
        <div class="tk-inspect-box">
          <div class="tk-inspect-top">
            <div class="tk-inspect-port">${Art.renderGeneralPortrait(seat.generalId, 'tk-inspect-port-svg')}</div>
            <div class="tk-inspect-head">
              <div class="tk-inspect-title">
                <strong>${UI.escapeHtml(gen ? gen.name : '未选将')}</strong>
                <span>${UI.escapeHtml(player?.nickname || '')}</span>
                ${Art.renderRoleSeal(roleShown, 'tk-mini-seal')}
              </div>
              <div class="tk-inspect-hp">${Art.renderJadeOrbs(seat.hp, seat.maxHp, false)}</div>
              <div class="tk-inspect-stats">手牌 ${seat.handCount} 张 · 攻击范围 ${seat.range || 1}</div>
            </div>
          </div>
          ${
            gen
              ? `
                <div class="tk-inspect-skill">
                  <div class="tk-inspect-skill-head">
                    <span class="tk-skill-pill">${UI.escapeHtml(gen.skill.name)}</span>
                    <span>${UI.escapeHtml(gen.skill.timing)} · ${UI.escapeHtml(gen.skill.limit)}</span>
                  </div>
                  <p>${UI.escapeHtml(gen.skill.description)}</p>
                </div>
              `
              : ''
          }
          ${eqLines || delayLines ? `<div class="tk-inspect-zones">${eqLines}${delayLines}</div>` : ''}
          <div class="tk-inspect-foot">
            <button type="button" class="tk-btn tk-btn-ink" data-close-inspect>收起将录</button>
          </div>
        </div>
      `;
    },

    // ==================== C2S ACTION DISPATCH ====================
    async submitAction(action, extra = {}) {
      const st = this.host.getState();
      const turnId = st?.threeKingdoms?.turnId;
      if (this.isBusy || !turnId) return;
      this.isBusy = true;
      const res = await this.host.emitGameAction(action, { turnId, ...extra });
      this.isBusy = false;
      if (!res.ok) {
        UI.showToast(res.error || '当前无法执行此操作', 'danger');
      } else {
        this.selectedCardId = null;
        this.selectedTargetId = null;
        this.discardIds.clear();
      }
      this.render(this.host.getState());
    },

    // ==================== GAME OVER STANDINGS (RESPECTS CONCEALED SURVIVORS!) ====================
    renderGameOverStandings(state) {
      const tk = state.threeKingdoms;
      const teamTitle = {
        court: '主忠方获胜 · 社稷安泰',
        rebels: '反贼方获胜 · 群雄并起',
        spy: '内奸独胜 · 坐收渔利'
      }[tk?.winnerTeam || state.winnerTeam] || '风云落幕';

      const self = tk?.self;
      const selfCopy =
        self && self.won !== null
          ? self.won
            ? `你的阵营（${ROLE_NAMES[self.role] || ''}）赢得本局胜利！`
            : `你的阵营（${ROLE_NAMES[self.role] || ''}）本局惜败。`
          : '第 ' + state.roundNumber + ' 局战罢';

      const rowsHtml = `
        <div class="tk-go-wrap">
          <div class="tk-go-list">
            ${(tk?.seats || [])
              .map((seat) => {
                const player = this.findPlayer(state, seat.playerId);
                const gen = seat.generalId ? this.generalById[seat.generalId] : null;
                const isMe = seat.playerId === state.me?.id;
                // Strictly respect server privacy: only lord, dead seats, or self's private role are shown!
                const knownRole = seat.role || (isMe ? self?.role : null);
                const roleTag = knownRole ? ROLE_NAMES[knownRole] : '存活未亮明';
                return `
                  <div class="tk-go-row ${seat.alive ? 'is-alive' : 'is-dead'} ${isMe ? 'is-me' : ''}">
                    <span class="tk-go-seal">${Art.renderRoleSeal(knownRole || 'hidden', 'tk-mini-seal')}</span>
                    <div class="tk-go-who">
                      <strong>${UI.escapeHtml(gen ? gen.name : '未选将')}</strong>
                      <span>${UI.escapeHtml(player?.nickname || '')}${isMe ? '（你）' : ''}</span>
                    </div>
                    <span class="tk-go-role">${roleTag}</span>
                    <span class="tk-go-status">${seat.alive ? `存活 · ${seat.hp}/${seat.maxHp}玉` : '阵亡'}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
          <p class="tk-go-privacy-note">注：依对局规则，存活的非主公隐藏身份在终局亦保持保密。</p>
        </div>
      `;

      return {
        avatar: '策',
        title: teamTitle,
        subtitle: selfCopy,
        rowsHtml
      };
    }
  };
})();
