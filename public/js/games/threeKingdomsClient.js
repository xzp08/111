(() => {
  const UI = window.PlatformUI;
  const SFX = window.PlatformSFX;
  const Art = window.ThreeKingdomsArt;
  const TKV = window.ThreeKingdomsVoices;
  const TKA = window.ThreeKingdomsAudio;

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
    SELECT_GENERAL: '点将登坛',
    PREPARE: '准备阶段',
    JUDGE: '判定阶段',
    DRAW: '摸牌阶段',
    PLAY: '出牌阶段',
    DISCARD: '弃牌阶段',
    END: '结束阶段',
    RESPOND: '应敌响应',
    COUNTER: '无懈窗口',
    DYING: '濒死求桃',
    HARVEST: '五谷丰登',
    GAME_OVER: '风云落幕'
  };
  const SUIT_ZH = { spade: '黑桃', heart: '红心', club: '梅花', diamond: '方块' };

  const TRICK_THEATER_META = {
    flood: { title: '决堤 · 水淹', cls: 'is-fx-flood' },
    arrows: { title: '覆羽 · 万箭', cls: 'is-fx-arrows' },
    fire: { title: '炽焰 · 火攻', cls: 'is-fx-fire' },
    garden: { title: '芳菲 · 桃园', cls: 'is-fx-garden' },
    harvest: { title: '开仓 · 五谷', cls: 'is-fx-harvest' },
    duel: { title: '阵前 · 决斗', cls: 'is-fx-duel' }
  };

  // Clockwise elliptical coordinates around the full-width war-table for 1..7 portrait cards
  // Top arc sits cleanly at y=29–30% so top portrait cards + war-flags never clip under the status ribbon (5–8 players)
  const RING_COORDS = {
    1: [[50, 31]],
    2: [[27, 31], [73, 31]],
    3: [[13, 66], [50, 30], [87, 66]],
    4: [[11.5, 67], [28.5, 30], [71.5, 30], [88.5, 67]],
    5: [[10.5, 69], [19.5, 30], [50, 29], [80.5, 30], [89.5, 69]],
    6: [[9.5, 70], [16, 30], [39, 29], [61, 29], [84, 30], [90.5, 70]],
    7: [[8.5, 70], [13.5, 30], [32, 29], [50, 29], [68, 29], [86.5, 30], [91.5, 70]]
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

      this.catalog = null;
      this.generalById = {};
      this.cardByType = {};
      this.loadCatalog();

      // Local interactive UI selection (private until submitted; strictly constrained by self.legal)
      this.selectedCardId = null;
      this.selectedTargetId = null;
      this.discardIds = new Set();
      this.roleConcealed = false;
      this.inspectSeatId = null;
      this.selfSkillExpanded = false;
      this.expandedSkillSeatId = null;
      this.isBusy = false;

      // Authoritative reconnect-safe event & HP shatter trackers
      this.hasSeenState = false;
      this.seenRoundNumber = 0;
      this.lastEventSeq = 0;
      this.lastTurnId = null;
      this.lastPhase = null;
      this.lastCounterTurnId = null;
      this.counterDurationMs = 6000;
      this.lordBannerShownRound = 0;
      this.gameoverSoundRound = 0;
      this.lastActorId = null;
      this.audioMixerOpen = false;
      this.auditionGeneralId = null;
      this.lastAuditionPreview = '';
      this.prevHpBySeat = {};
      this.prevAliveBySeat = {};
      this.justDiedSeatIds = new Set();
      this.activeShowcaseEl = null;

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
      if (TKA) TKA.setActive(this.visible);
      if (!visible) {
        this.audioMixerOpen = false;
        this.refs?.audioPopover?.classList.add('hidden');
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
      this.expandedSkillSeatId = null;
      this.activeShowcaseEl = null;
      if (this.refs?.arrowLayer) this.refs.arrowLayer.innerHTML = '';
      if (this.refs?.flightLayer) this.refs.flightLayer.innerHTML = '';
      if (this.refs?.cardShowcase) this.refs.cardShowcase.innerHTML = '';
      if (this.refs?.floatLayer) this.refs.floatLayer.innerHTML = '';
      if (this.refs?.theaterLayer) this.refs.theaterLayer.innerHTML = '';
      if (this.refs?.stageFx) this.refs.stageFx.innerHTML = '';
      if (this.refs?.voiceLayer) this.refs.voiceLayer.innerHTML = '';
      if (this.refs?.skillPopover) {
        this.refs.skillPopover.classList.add('hidden');
        this.refs.skillPopover.innerHTML = '';
      }
      if (this.refs?.dyingFlashLayer) this.refs.dyingFlashLayer.classList.remove('is-flashing');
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
      this.selfSkillExpanded = false;
      this.expandedSkillSeatId = null;
      this.isBusy = false;
      this.hasSeenState = false;
      this.seenRoundNumber = 0;
      this.lastEventSeq = 0;
      this.lastTurnId = null;
      this.lastPhase = null;
      this.lastCounterTurnId = null;
      this.counterDurationMs = 6000;
      this.lordBannerShownRound = 0;
      this.gameoverSoundRound = 0;
      this.lastActorId = null;
      this.audioMixerOpen = false;
      this.auditionGeneralId = null;
      this.lastAuditionPreview = '';
      this.prevHpBySeat = {};
      this.prevAliveBySeat = {};
      this.justDiedSeatIds = new Set();
      this.activeShowcaseEl = null;
      if (TKA) TKA.setActive(false);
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
            <strong>三国风云 · 将录牌鉴</strong>
            <p>5–8 人身份谋略对局：主公亮明且体力 +1，其余身份阵亡翻令揭晓。击杀反贼摸 3 张，主公误杀忠臣弃光手牌与装备。</p>
          </div>
          <div class="tk-guide-sec-title">十二名将录</div>
          <div class="tk-guide-generals">
            ${generals
              .map((g) => {
                const fst = Art.GENERAL_STYLE[g.id] || { faction: '群', factionKey: 'qun' };
                return `
                  <div class="tk-guide-gen-row is-fac-${fst.factionKey}">
                    <div class="tk-guide-gen-art">${Art.renderGeneralPortrait(g.id, 'tk-guide-port-media')}</div>
                    <div class="tk-guide-gen-body">
                      <div class="tk-guide-gen-head">
                        <span class="tk-guide-fac is-fac-${fst.factionKey}">${fst.faction}</span>
                        <strong>${UI.escapeHtml(g.name)}</strong>
                        <span class="tk-guide-hp">${g.hp} 勾玉</span>
                        <span class="tk-guide-skill-tag">${Art.renderSkillIcon(g.id, 'tk-skill-xs-ic')}${UI.escapeHtml(g.skill.name)}</span>
                      </div>
                      <div class="tk-guide-timing">${UI.escapeHtml(g.skill.timing)} · ${UI.escapeHtml(g.skill.limit)}</div>
                      <p>${UI.escapeHtml(g.skill.description)}</p>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
          <div class="tk-guide-sec-title">军资牌鉴（共 ${cards.reduce((s, c) => s + c.count, 0)} 张）</div>
          <div class="tk-guide-cards">
            ${cards
              .map(
                (c) => `
              <div class="tk-guide-card-row">
                <div class="tk-guide-card-ic">${Art.renderCardArt(c.type, 'tk-guide-card-media')}</div>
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

    // ==================== DARK WOOD WAR-TABLE SHELL ====================
    ensureShell() {
      if (this.shellMounted && this.root?.querySelector('.tk-shell')) return;
      if (!this.root) return;

      this.root.innerHTML = `
        <div class="tk-shell">
          <!-- Distant Ink Mountains & Beacon Tower Silhouette Layer -->
          <div class="tk-mountain-horizon" aria-hidden="true">
            <svg viewBox="0 0 1400 220" preserveAspectRatio="none">
              <path d="M0 220 L0 128 Q140 58 280 112 T580 78 T890 118 T1180 62 L1400 105 V220 Z" fill="#120c08" opacity="0.58"/>
              <path d="M0 220 L0 164 Q210 102 420 146 T840 122 T1240 148 L1400 132 V220 Z" fill="#0d0906" opacity="0.72"/>
              <!-- Distant beacon towers -->
              <path d="M254 92 H268 L272 118 H250 Z M252 84 H270 V92 H252 Z" fill="#1c130c"/>
              <path d="M1126 62 H1144 L1149 94 H1121 Z M1123 52 H1147 V62 H1123 Z" fill="#1c130c"/>
              <circle cx="261" cy="79" r="4" fill="#d96b27" opacity="0.65"/>
              <circle cx="1135" cy="46" r="5" fill="#e67a2e" opacity="0.7"/>
            </svg>
          </div>

          <!-- Military Tent Command Banner Status Ribbon -->
          <header class="tk-top-ribbon" id="tk-top-ribbon">
            <div class="tk-ribbon-left">
              <span class="tk-phase-seal" id="tk-phase-seal">整军待发</span>
              <span class="tk-turn-pill" id="tk-turn-pill">第 1 回合</span>
              <span class="tk-active-copy" id="tk-active-copy">正在整顿军马…</span>
            </div>
            <div class="tk-ribbon-right">
              <span class="tk-pile-chip" id="tk-draw-chip">${Art.renderUiIcon('deck', 'tk-inline-svg')}<span>牌堆 0</span></span>
              <span class="tk-pile-chip" id="tk-discard-chip">${Art.renderUiIcon('scroll', 'tk-inline-svg')}<span>弃牌 0</span></span>
              <div class="tk-audio-ctl-wrap">
                <button type="button" class="tk-audio-btn" id="tk-btn-audio-mixer" title="战乐、音效与武将语音音量控制">战乐</button>
                <div class="tk-audio-popover hidden" id="tk-audio-popover" role="dialog" aria-label="三国风云音律混音台"></div>
              </div>
              <span class="tk-timer-seal hidden" id="tk-timer-seal">
                ${Art.renderUiIcon('clock', 'tk-inline-svg')}
                <strong id="tk-timer-text">40s</strong>
              </span>
            </div>
          </header>

          <!-- Carved Dark-Wood War Table Arena -->
          <section class="tk-arena" id="tk-arena" aria-label="三国风云牌桌">
            <div class="tk-ring-board" id="tk-ring-board">
              <!-- Battlefield Atmosphere Layer: War Map Contours, Distant Beacon Fires & Live Turn Compass -->
              <div class="tk-battlefield-atmosphere" aria-hidden="true">
                <svg class="tk-warmap-svg" viewBox="0 0 1200 520" preserveAspectRatio="xMidYMid slice">
                  <defs>
                    <radialGradient id="tk-map-glow" cx="50%" cy="48%" r="54%">
                      <stop offset="0%" stop-color="#c99542" stop-opacity="0.16"/>
                      <stop offset="68%" stop-color="#69421c" stop-opacity="0.06"/>
                      <stop offset="100%" stop-color="#0d0805" stop-opacity="0"/>
                    </radialGradient>
                  </defs>
                  <rect width="1200" height="520" fill="url(#tk-map-glow)"/>
                  <!-- Campaign Map Latitude/Longitude Grid -->
                  <g stroke="#d4a352" stroke-width="0.9" opacity="0.13">
                    <line x1="0" y1="130" x2="1200" y2="130" stroke-dasharray="5 9"/>
                    <line x1="0" y1="260" x2="1200" y2="260" stroke-dasharray="5 9"/>
                    <line x1="0" y1="390" x2="1200" y2="390" stroke-dasharray="5 9"/>
                    <line x1="240" y1="0" x2="240" y2="520" stroke-dasharray="5 9"/>
                    <line x1="600" y1="0" x2="600" y2="520" stroke-dasharray="5 9"/>
                    <line x1="960" y1="0" x2="960" y2="520" stroke-dasharray="5 9"/>
                  </g>
                  <!-- Winding Yellow & Yangtze Ink Rivers -->
                  <path d="M-20 185 Q180 142 355 198 T710 176 T1040 218 L1220 192" fill="none" stroke="#c99b49" stroke-width="2.2" opacity="0.22"/>
                  <path d="M-20 358 Q210 315 415 352 T820 326 T1220 374" fill="none" stroke="#c99b49" stroke-width="1.8" opacity="0.18"/>
                  <!-- Ink Topographic Mountain Ranges -->
                  <path d="M120 165 L155 112 L188 158 L224 102 L262 165 M910 150 L952 96 L992 146 L1035 88 L1076 150" fill="none" stroke="#d9ab57" stroke-width="1.6" opacity="0.2"/>
                  <path d="M210 422 L248 378 L286 418 M880 432 L924 382 L968 428" fill="none" stroke="#d9ab57" stroke-width="1.4" opacity="0.16"/>
                  <!-- Ancient War-Map Corner Brass Brackets -->
                  <path d="M18 46 V18 H46 M1154 18 H1182 V46 M18 474 V502 H46 M1154 502 H1182 V474" fill="none" stroke="#d9a94e" stroke-width="2.4" opacity="0.34"/>
                  <!-- Cardinal Markers -->
                  <g font-family="'Ma Shan Zheng','Noto Serif SC',serif" font-size="22" fill="#e0b562" opacity="0.24" text-anchor="middle">
                    <text x="600" y="34">北</text>
                    <text x="600" y="502">南</text>
                    <text x="34" y="268">西</text>
                    <text x="1166" y="268">东</text>
                  </g>
                </svg>

                <!-- Distant Flickering Beacon Watchtower Fires (烽火氛围) -->
                <div class="tk-beacon-fire is-left">
                  <span class="tk-beacon-glow"></span>
                  <span class="tk-beacon-flame"></span>
                  <span class="tk-beacon-spark s1"></span>
                  <span class="tk-beacon-spark s2"></span>
                </div>
                <div class="tk-beacon-fire is-right">
                  <span class="tk-beacon-glow"></span>
                  <span class="tk-beacon-flame"></span>
                  <span class="tk-beacon-spark s1"></span>
                  <span class="tk-beacon-spark s2"></span>
                </div>

                <!-- Central Bronze Medallion + Live Rotating Turn Pointer Arrow -->
                <div class="tk-table-medallion" id="tk-turn-compass">
                  <svg class="tk-medallion-svg" viewBox="0 0 360 360">
                    <circle cx="180" cy="180" r="164" fill="none" stroke="#c99b49" stroke-width="1.6" stroke-dasharray="6 6" opacity="0.36"/>
                    <circle cx="180" cy="180" r="144" fill="none" stroke="#c99b49" stroke-width="2.4" opacity="0.3"/>
                    <circle cx="180" cy="180" r="108" fill="none" stroke="#c99b49" stroke-width="1.2" opacity="0.24"/>
                    <path d="M180 20 L189 44 H171 Z M180 340 L189 316 H171 Z M20 180 L44 189 V171 Z M340 180 L316 189 V171 Z" fill="#c99b49" opacity="0.35"/>
                    <text x="180" y="216" text-anchor="middle" font-family="'Ma Shan Zheng','Noto Serif SC',serif" font-size="112" fill="#d9ab57" opacity="0.18">汉</text>
                  </svg>
                  <div class="tk-turn-pointer hidden" id="tk-turn-pointer">
                    <svg class="tk-turn-pointer-svg" viewBox="0 0 120 340">
                      <defs>
                        <linearGradient id="tk-spear-grad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stop-color="#fff0b8"/>
                          <stop offset="35%" stop-color="#e8a93e"/>
                          <stop offset="100%" stop-color="#9e2a1f" stop-opacity="0.18"/>
                        </linearGradient>
                      </defs>
                      <polygon points="60,8 78,48 66,42 66,142 54,142 54,42 42,48" fill="url(#tk-spear-grad)" stroke="#ffe599" stroke-width="1.6"/>
                      <circle cx="60" cy="170" r="14" fill="#3b2314" stroke="#f0c869" stroke-width="2.6"/>
                      <circle cx="60" cy="170" r="5" fill="#ffe599"/>
                    </svg>
                  </div>
                  <div class="tk-turn-compass-tag hidden" id="tk-turn-pointer-label"></div>
                </div>
              </div>

              <!-- Opponent Portrait Cards -->
              <div class="tk-opponents-ring" id="tk-opponents-ring"></div>

              <!-- Center Hub: Harvest Market, Counter Window (with Countdown Ring), or 3-Line Bamboo Chronicle -->
              <div class="tk-center-hub" id="tk-center-hub"></div>
            </div>
          </section>

          <!-- Bottom Self Command Panel + Physical Hand Cards -->
          <section class="tk-self-dock" id="tk-self-dock">
            <div class="tk-self-panel" id="tk-self-panel"></div>
            <div class="tk-hand-zone" id="tk-hand-zone">
              <div class="tk-action-bar" id="tk-action-bar"></div>
              <div class="tk-subpicker-bar hidden" id="tk-subpicker-bar"></div>
              <div class="tk-hand-tray" id="tk-hand-tray" aria-label="本人手牌"></div>
            </div>
          </section>

          <!-- Authoritative Combat, Trick Theater, Center Card Showcase, Flight, Float, Role-Flip & Dying Layers -->
          <div class="tk-dying-flash-layer" id="tk-dying-flash-layer" aria-hidden="true"></div>
          <div class="tk-theater-layer" id="tk-theater-layer" aria-hidden="true"></div>
          <svg class="tk-arrow-layer" id="tk-arrow-layer" aria-hidden="true"></svg>
          <div class="tk-flight-layer" id="tk-flight-layer" aria-hidden="true"></div>
          <div class="tk-card-showcase" id="tk-card-showcase" aria-hidden="true"></div>
          <div class="tk-float-layer" id="tk-float-layer" aria-hidden="true"></div>
          <div class="tk-voice-layer" id="tk-voice-layer" aria-live="polite"></div>
          <div class="tk-stage-fx" id="tk-stage-fx" aria-live="polite"></div>
          <div class="tk-skill-popover hidden" id="tk-skill-popover" role="dialog" aria-label="武将技能全文"></div>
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
        audioBtn: this.root.querySelector('#tk-btn-audio-mixer'),
        audioPopover: this.root.querySelector('#tk-audio-popover'),
        timerSeal: this.root.querySelector('#tk-timer-seal'),
        timerText: this.root.querySelector('#tk-timer-text'),
        arena: this.root.querySelector('#tk-arena'),
        ringBoard: this.root.querySelector('#tk-ring-board'),
        turnCompass: this.root.querySelector('#tk-turn-compass'),
        turnPointer: this.root.querySelector('#tk-turn-pointer'),
        turnPointerLabel: this.root.querySelector('#tk-turn-pointer-label'),
        opponentsRing: this.root.querySelector('#tk-opponents-ring'),
        centerHub: this.root.querySelector('#tk-center-hub'),
        selfPanel: this.root.querySelector('#tk-self-panel'),
        actionBar: this.root.querySelector('#tk-action-bar'),
        subpickerBar: this.root.querySelector('#tk-subpicker-bar'),
        handTray: this.root.querySelector('#tk-hand-tray'),
        dyingFlashLayer: this.root.querySelector('#tk-dying-flash-layer'),
        theaterLayer: this.root.querySelector('#tk-theater-layer'),
        arrowLayer: this.root.querySelector('#tk-arrow-layer'),
        flightLayer: this.root.querySelector('#tk-flight-layer'),
        cardShowcase: this.root.querySelector('#tk-card-showcase'),
        floatLayer: this.root.querySelector('#tk-float-layer'),
        voiceLayer: this.root.querySelector('#tk-voice-layer'),
        stageFx: this.root.querySelector('#tk-stage-fx'),
        skillPopover: this.root.querySelector('#tk-skill-popover'),
        roleRevealFx: this.root.querySelector('#tk-role-reveal-fx'),
        dyingOverlay: this.root.querySelector('#tk-dying-overlay'),
        generalModal: this.root.querySelector('#tk-general-modal'),
        inspectModal: this.root.querySelector('#tk-inspect-modal')
      };

      this.refs.skillPopover?.addEventListener('click', (e) => {
        if (e.target.closest('[data-close-skill-pop]')) {
          this.closeSkillPopover();
        }
        e.stopPropagation();
      });

      this.refs.inspectModal.addEventListener('click', (e) => {
        if (e.target === this.refs.inspectModal || e.target.closest('[data-close-inspect]')) {
          this.inspectSeatId = null;
          this.refs.inspectModal.classList.add('hidden');
        }
      });

      // Delegated wooden plaque click SFX on Three Kingdoms interactive buttons
      this.refs.shell.addEventListener('click', (e) => {
        if (!TKA) return;
        TKA.unlock();
        if (e.target.closest('.tk-audition-btn')) return;
        if (
          e.target.closest(
            '.tk-btn, .tk-sub-chip, .tk-self-role-btn, .tk-audio-btn, .tk-audio-toggle-btn, .tk-market-card.is-pickable, .tk-gen-choice-card'
          )
        ) {
          TKA.uiWoodClick();
        }
      });

      // Audio mixer popover toggle & outside-click close
      this.refs.audioBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.audioMixerOpen = !this.audioMixerOpen;
        this.renderAudioMixer();
      });
      this.refs.audioPopover?.addEventListener('click', (e) => {
        e.stopPropagation();
      });
      this.refs.shell.addEventListener('click', (e) => {
        if (
          this.audioMixerOpen &&
          !e.target.closest('#tk-audio-popover') &&
          !e.target.closest('#tk-btn-audio-mixer')
        ) {
          this.audioMixerOpen = false;
          this.refs.audioPopover?.classList.add('hidden');
        }
        if (
          this.expandedSkillSeatId &&
          !e.target.closest('#tk-skill-popover') &&
          !e.target.closest('[data-expand-skill]')
        ) {
          this.closeSkillPopover();
        }
      });
      window.addEventListener('platform:sound-toggle', () => {
        if (this.visible) this.renderAudioMixer();
      });

      this.shellMounted = true;
    },

    renderAudioMixer() {
      if (!this.refs?.audioPopover || !this.refs?.audioBtn || !TKA) return;
      const p = TKA.getPrefs();
      const allMuted = p.platformMuted || (!p.bgmEnabled && !p.sfxEnabled && !p.voiceEnabled);
      this.refs.audioBtn.classList.toggle('is-muted', allMuted);
      this.refs.audioBtn.classList.toggle('is-open', this.audioMixerOpen);
      this.refs.audioBtn.textContent = allMuted ? '战乐·静' : p.intenseMode ? '战乐·急' : '战乐';

      if (!this.audioMixerOpen) {
        this.refs.audioPopover.classList.add('hidden');
        return;
      }

      const auditionItems = [
        ['slash', '刀斩'],
        ['dodge', '闪避'],
        ['peach', '回桃'],
        ['wine', '饮酒'],
        ['fire', '火攻'],
        ['flood', '水淹'],
        ['arrows', '万箭'],
        ['duel', '决斗'],
        ['nullify', '无懈'],
        ['equip', '装备'],
        ['judge', '判定'],
        ['damage', '受创'],
        ['dying', '濒死'],
        ['death', '丧钟'],
        ['victory', '凯旋'],
        ['defeat', '鼓衰']
      ];

      const st = this.host?.getState?.();
      const mySeat = st?.threeKingdoms ? this.findSeat(st.threeKingdoms, st.me?.id) : null;
      const order = TKV?.GENERAL_ORDER || [];
      if (!this.auditionGeneralId || !TKV?.GENERALS?.[this.auditionGeneralId]) {
        this.auditionGeneralId =
          mySeat?.generalId && TKV?.GENERALS?.[mySeat.generalId] ? mySeat.generalId : order[1] || 'guanyu';
      }
      const activeVoiceGen = TKV?.GENERALS?.[this.auditionGeneralId] || null;
      const voiceActionItems = [
        ['slash', '出杀'],
        ['dodge', '出闪'],
        ['peach', '回桃'],
        ['skill_1', '将技一'],
        ['skill_2', '将技二'],
        ['death', '阵亡'],
        ['victory', '凯旋']
      ];

      const voiceDiag = TKA.getVoiceDiagnostics ? TKA.getVoiceDiagnostics() : null;
      const availCount = voiceDiag && typeof voiceDiag.availableCount === 'number' ? voiceDiag.availableCount : null;
      const voiceSectionTitle =
        availCount === 0
          ? '武将台词声线（待接入高表现力配音 · 缺文件静默降级）'
          : availCount && availCount > 0
            ? `武将独立声线试听（已接入 ${availCount} 条原声）`
            : '武将独立声线试听（12 将 · 本地原声）';

      this.refs.audioPopover.classList.remove('hidden');
      this.refs.audioPopover.innerHTML = `
        <div class="tk-audio-head">
          <strong>古风战场音律</strong>
          <span class="tk-audio-layer-tag ${p.intenseMode ? 'is-intense' : ''}">${p.intenseMode ? '紧张层 · 急鼓' : '常态层 · 战鼓古筝'}</span>
        </div>
        ${p.platformMuted ? '<div class="tk-audio-muted-warn">顶部全局「静音」已开启，点击下方或顶部按钮恢复</div>' : ''}
        <div class="tk-audio-rows">
          <div class="tk-audio-row">
            <button type="button" class="tk-audio-toggle-btn ${p.bgmEnabled && !p.platformMuted ? 'is-on' : ''}" data-tk-toggle="bgmEnabled">配乐</button>
            <input type="range" min="0" max="100" value="${Math.round(p.bgmVolume * 100)}" data-tk-vol="bgmVolume" aria-label="战场配乐音量" />
            <span class="tk-audio-pct">${Math.round(p.bgmVolume * 100)}%</span>
          </div>
          <div class="tk-audio-row">
            <button type="button" class="tk-audio-toggle-btn ${p.sfxEnabled && !p.platformMuted ? 'is-on' : ''}" data-tk-toggle="sfxEnabled">音效</button>
            <input type="range" min="0" max="100" value="${Math.round(p.sfxVolume * 100)}" data-tk-vol="sfxVolume" aria-label="兵器与状态音效音量" />
            <span class="tk-audio-pct">${Math.round(p.sfxVolume * 100)}%</span>
          </div>
          <div class="tk-audio-row">
            <button type="button" class="tk-audio-toggle-btn ${p.voiceEnabled && !p.platformMuted ? 'is-on' : ''}" data-tk-toggle="voiceEnabled">台词</button>
            <input type="range" min="0" max="100" value="${Math.round(p.voiceVolume * 100)}" data-tk-vol="voiceVolume" aria-label="武将台词语音音量" />
            <span class="tk-audio-pct">${Math.round(p.voiceVolume * 100)}%</span>
          </div>
        </div>
        ${
          activeVoiceGen
            ? `
          <div class="tk-audio-voices">
            <div class="tk-audio-aud-title">${voiceSectionTitle}</div>
            <div class="tk-voice-picker-row">
              <select id="tk-voice-gen-select" class="tk-voice-select" aria-label="选择试听武将">
                ${order
                  .map((gid) => {
                    const g = TKV.GENERALS[gid];
                    return `<option value="${gid}" ${gid === this.auditionGeneralId ? 'selected' : ''}>${UI.escapeHtml(g.name)}（${UI.escapeHtml(g.faction)} · ${UI.escapeHtml(g.skillName)}）</option>`;
                  })
                  .join('')}
              </select>
              <span class="tk-voice-profile-tag">${UI.escapeHtml(activeVoiceGen.profile.badge)}</span>
            </div>
            <div class="tk-voice-aud-grid">
              ${voiceActionItems
                .map(([key, lbl]) => `<button type="button" class="tk-audition-btn is-voice-btn" data-tk-voice-aud="${key}">${lbl}</button>`)
                .join('')}
            </div>
            <div class="tk-voice-preview-line" id="tk-voice-preview-line">
              ${
                this.lastAuditionPreview
                  ? UI.escapeHtml(this.lastAuditionPreview)
                  : availCount === 0
                    ? `当前未内置机械 TTS；接入「${UI.escapeHtml(activeVoiceGen.name)}」情感配音 MP3 后即自动发声（现静默展示台词气泡）`
                    : `点击动作试听「${UI.escapeHtml(activeVoiceGen.name)}」独立配音（自动压低配乐）`
              }
            </div>
          </div>
        `
            : ''
        }
        <div class="tk-audio-audition">
          <div class="tk-audio-aud-title">战场兵器与状态音效</div>
          <div class="tk-audio-aud-grid">
            ${auditionItems.map(([id, lbl]) => `<button type="button" class="tk-audition-btn" data-tk-aud="${id}">${lbl}</button>`).join('')}
          </div>
        </div>
      `;

      this.refs.audioPopover.querySelectorAll('[data-tk-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.tkToggle;
          TKA.unlock();
          if (p.platformMuted && SFX?.toggle) {
            SFX.toggle();
            const topBtn = document.getElementById('btn-sound-toggle');
            if (topBtn) {
              const svgHtml = window.PlatformIcons?.svg ? window.PlatformIcons.svg('soundOn') : '开';
              topBtn.innerHTML = `<span class="pc-icon-wrap">${svgHtml}</span>`;
              topBtn.classList.remove('is-muted');
            }
            TKA.updatePrefs({ [key]: true });
            TKA.uiWoodClick();
          } else {
            const nextVal = !TKA.getPrefs()[key];
            TKA.updatePrefs({ [key]: nextVal });
            if (nextVal) TKA.uiWoodClick();
          }
          this.renderAudioMixer();
        });
      });

      this.refs.audioPopover.querySelectorAll('[data-tk-vol]').forEach((input) => {
        input.addEventListener('input', () => {
          const key = input.dataset.tkVol;
          const val = Number(input.value) / 100;
          TKA.updatePrefs({ [key]: val });
          const pct = input.nextElementSibling;
          if (pct) pct.textContent = `${Math.round(val * 100)}%`;
        });
      });

      this.refs.audioPopover.querySelector('#tk-voice-gen-select')?.addEventListener('change', (e) => {
        this.auditionGeneralId = e.target.value;
        this.lastAuditionPreview = '';
        TKA.unlock();
        this.renderAudioMixer();
      });

      this.refs.audioPopover.querySelectorAll('[data-tk-voice-aud]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const actionKey = btn.dataset.tkVoiceAud;
          const cue = TKA.auditionVoice ? TKA.auditionVoice(this.auditionGeneralId, actionKey) : null;
          if (cue?.text) {
            this.lastAuditionPreview = `${cue.generalName}·${cue.actionLabel}：「${cue.text}」`;
            const prevEl = this.refs.audioPopover?.querySelector('#tk-voice-preview-line');
            if (prevEl) prevEl.textContent = this.lastAuditionPreview;
            this.spawnVoiceBubble(st?.me?.id || null, cue.text, cue.actionKind, `${cue.generalName} · ${cue.actionLabel}`);
          }
        });
      });

      this.refs.audioPopover.querySelectorAll('[data-tk-aud]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cue = btn.dataset.tkAud;
          const stNow = this.host?.getState?.();
          const mySeatNow = stNow?.threeKingdoms ? this.findSeat(stNow.threeKingdoms, stNow.me?.id) : null;
          const spokenLine = TKA.audition(cue, mySeatNow?.generalId || this.auditionGeneralId || null);
          if (spokenLine) {
            const gName = TKV?.GENERALS?.[mySeatNow?.generalId || this.auditionGeneralId]?.name || '';
            this.spawnVoiceBubble(stNow?.me?.id || null, spokenLine, cue === 'death' ? 'death' : cue === 'victory' ? 'victory' : 'skill', gName);
          }
        });
      });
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
      const remMs = Math.max(0, this.deadlineAt - nowServer);
      const remSec = Math.max(0, Math.ceil(remMs / 1000));
      this.refs.timerSeal.classList.remove('hidden');
      this.refs.timerText.textContent = `${remSec}s`;
      const urgent = remSec <= 5 && remSec > 0;
      this.refs.timerSeal.classList.toggle('is-urgent', urgent);

      const dyingTimer = this.refs?.dyingOverlay?.querySelector('#tk-dying-sec');
      if (dyingTimer) dyingTimer.textContent = `${remSec}s`;

      // Live SVG circular countdown ring inside Counter (无懈) Window
      const counterRing = this.refs?.centerHub?.querySelector('#tk-counter-ring-prog');
      const counterSec = this.refs?.centerHub?.querySelector('#tk-counter-sec');
      const counterWrap = this.refs?.centerHub?.querySelector('.tk-counter-ring-wrap');
      if (counterRing && counterSec) {
        const totalMs = Math.max(1000, this.counterDurationMs || 6000);
        const ratio = Math.max(0, Math.min(1, remMs / totalMs));
        const circ = 138.23; // 2 * PI * 22
        counterRing.style.strokeDashoffset = String((circ * (1 - ratio)).toFixed(2));
        counterSec.textContent = `${remSec}`;
        counterWrap?.classList.toggle('is-urgent', remSec <= 3 && remSec > 0);
      }

      const isDying = this.lastPhase === 'DYING';
      const isCounter = this.lastPhase === 'COUNTER';
      if ((urgent || ((isDying || isCounter) && remSec > 0)) && this.lastTickSec !== remSec) {
        this.lastTickSec = remSec;
        if (TKA) {
          if (isDying) TKA.playDyingTick(remSec <= 3);
          else TKA.countdownTick(remSec <= 3);
        } else {
          SFX.tick(remSec <= 3);
        }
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
        if (phase === 'COUNTER') {
          const nowServer = Date.now() + (this.host?.getClockOffset?.() || 0);
          const span = Math.max(1500, deadlineAt - nowServer);
          this.counterDurationMs = Math.min(10000, Math.max(6000, span));
        }
      }
      this.updateCountdownDisplay();
      if (!this.countdownInterval) {
        this.countdownInterval = setInterval(() => this.updateCountdownDisplay(), 140);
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

    // ==================== AUTHORITATIVE COMBAT, SHOWCASE & COMPASS ANIMATIONS ====================
    updateTurnCompass(state, tk) {
      const ptr = this.refs?.turnPointer;
      const lbl = this.refs?.turnPointerLabel;
      const compass = this.refs?.turnCompass;
      if (!ptr || !lbl || !compass || !this.refs?.shell) return;

      const focusId = tk?.activeId || tk?.actorId || null;
      if (!focusId || state?.phase === 'GAME_OVER' || state?.phase === 'SELECT_GENERAL') {
        ptr.classList.add('hidden');
        lbl.classList.add('hidden');
        return;
      }

      const compassRect = compass.getBoundingClientRect();
      const shellRect = this.refs.shell.getBoundingClientRect();
      const cx = compassRect.left + compassRect.width / 2 - shellRect.left;
      const cy = compassRect.top + compassRect.height / 2 - shellRect.top;
      const targetPos = this.getSeatDomCenter(focusId);

      let deg = 180;
      if (targetPos) {
        deg = (Math.atan2(targetPos.y - cy, targetPos.x - cx) * 180) / Math.PI + 90;
      } else if (focusId === state?.me?.id) {
        deg = 180;
      }

      ptr.classList.remove('hidden');
      ptr.style.transform = `translate(-50%, -50%) rotate(${deg.toFixed(1)}deg)`;
      lbl.classList.remove('hidden');
      const isMe = focusId === state?.me?.id;
      lbl.classList.toggle('is-self-turn', isMe);
      lbl.textContent = isMe ? '当前回合 · 你' : `当前回合 · ${this.shortName(state, tk, focusId)}`;
    },

    triggerDyingRedFlash() {
      const layer = this.refs?.dyingFlashLayer;
      if (!layer) return;
      layer.classList.remove('is-flashing');
      void layer.offsetWidth;
      layer.classList.add('is-flashing');
      this.fxTimers.after(() => layer.classList.remove('is-flashing'), 950);
    },

    closeSkillPopover() {
      this.expandedSkillSeatId = null;
      if (this.refs?.skillPopover) {
        this.refs.skillPopover.classList.add('hidden');
        this.refs.skillPopover.innerHTML = '';
      }
    },

    openSkillPopover(state, tk, seatId) {
      const pop = this.refs?.skillPopover;
      if (!pop || !this.refs?.shell) return;
      if (this.expandedSkillSeatId === seatId && !pop.classList.contains('hidden')) {
        this.closeSkillPopover();
        return;
      }
      const seat = this.findSeat(tk, seatId);
      const gen = seat?.generalId ? this.generalById[seat.generalId] : null;
      if (!seat || !gen) return;

      this.expandedSkillSeatId = seatId;
      const fst = Art.GENERAL_STYLE[seat.generalId] || { faction: '将', factionKey: 'none' };
      pop.className = `tk-skill-popover is-fac-${fst.factionKey}`;
      pop.innerHTML = `
        <div class="tk-skill-pop-head">
          <span class="tk-skill-pop-ic">${Art.renderSkillIcon(seat.generalId, 'tk-skill-lg-ic')}</span>
          <div class="tk-skill-pop-titles">
            <strong>${UI.escapeHtml(gen.name)} · 【${UI.escapeHtml(gen.skill.name)}】</strong>
            <span>${UI.escapeHtml(gen.skill.timing)} · ${UI.escapeHtml(gen.skill.limit)}</span>
          </div>
          <button type="button" class="tk-skill-pop-close" data-close-skill-pop aria-label="收起技能说明">✕</button>
        </div>
        <p class="tk-skill-pop-desc">${UI.escapeHtml(gen.skill.description)}</p>
      `;

      // Position gracefully near the seat inside the shell without clipping
      const shellRect = this.refs.shell.getBoundingClientRect();
      const seatPos = this.getSeatDomCenter(seatId);
      const isMobile = window.innerWidth <= 860;
      if (isMobile || !seatPos) {
        pop.style.left = '50%';
        pop.style.top = '50%';
        pop.style.transform = 'translate(-50%, -50%)';
      } else {
        const clampedX = Math.max(168, Math.min(shellRect.width - 168, seatPos.x));
        const preferBelow = seatPos.y < shellRect.height * 0.45;
        const clampedY = preferBelow
          ? Math.min(shellRect.height - 96, seatPos.y + 108)
          : Math.max(110, seatPos.y - 108);
        pop.style.left = `${clampedX.toFixed(1)}px`;
        pop.style.top = `${clampedY.toFixed(1)}px`;
        pop.style.transform = 'translate(-50%, -50%)';
      }
      if (TKA) TKA.uiWoodClick();
    },

    // 2-stage center card showcase: fly from caster -> dwell 1.0s at center stage -> fly to discard pile
    enqueueCardShowcase(ev, state, tk) {
      if (!this.refs?.cardShowcase || !this.refs?.shell || !ev?.cardType) return;
      const shellRect = this.refs.shell.getBoundingClientRect();
      const from = this.getSeatDomCenter(ev.playerId) || { x: shellRect.width / 2, y: shellRect.height * 0.78 };
      const isCounterOpen = state?.phase === 'COUNTER' || this.lastPhase === 'COUNTER';
      const hasTopCenter = this.refs.ringBoard?.classList.contains('has-top-center');
      const center = isCounterOpen
        ? {
            x: hasTopCenter ? Math.max(120, shellRect.width * 0.24) : shellRect.width / 2,
            y: Math.max(118, shellRect.height * 0.26)
          }
        : { x: shellRect.width / 2, y: Math.max(122, shellRect.height * 0.34) };

      let discardPos = { x: shellRect.width - 120, y: 26 };
      if (this.refs.discardChip) {
        const dRect = this.refs.discardChip.getBoundingClientRect();
        if (dRect.width > 0) {
          discardPos = {
            x: dRect.left + dRect.width / 2 - shellRect.left,
            y: dRect.top + dRect.height / 2 - shellRect.top
          };
        }
      }

      // If a prior card is currently dwelling at center, send it directly into the discard pile now
      if (this.activeShowcaseEl && this.activeShowcaseEl.parentNode === this.refs.cardShowcase) {
        const prev = this.activeShowcaseEl;
        prev.classList.remove('is-dwelling');
        prev.classList.add('is-to-discard');
        this.fxTimers.after(() => prev.remove(), 380);
      }

      const def = this.cardDef(ev.cardType);
      const actorName = ev.playerId ? this.shortName(state, tk, ev.playerId) : '';
      const targetName =
        ev.targetId && ev.targetId !== ev.playerId ? this.shortName(state, tk, ev.targetId) : '';
      const subCopy = targetName ? `${actorName} → ${targetName}` : actorName || '战场出牌';
      const hasRank = ev.suit && ev.rank;
      const isRed = hasRank ? Art.isRedSuit(ev.suit) : false;

      const el = document.createElement('div');
      el.className = `tk-showcase-card is-kind-${def.kind || 'basic'}`;
      el.style.setProperty('--sc-x0', `${from.x.toFixed(1)}px`);
      el.style.setProperty('--sc-y0', `${from.y.toFixed(1)}px`);
      el.style.setProperty('--sc-x1', `${center.x.toFixed(1)}px`);
      el.style.setProperty('--sc-y1', `${center.y.toFixed(1)}px`);
      el.style.setProperty('--sc-x2', `${discardPos.x.toFixed(1)}px`);
      el.style.setProperty('--sc-y2', `${discardPos.y.toFixed(1)}px`);

      el.innerHTML = `
        <span class="tk-showcase-inner-border" aria-hidden="true"></span>
        ${
          hasRank
            ? `<div class="tk-showcase-corner ${isRed ? 'is-red' : ''}"><span>${Art.formatRank(ev.rank)}</span>${Art.renderSuitSvg(ev.suit, 'tk-corner-suit')}</div>`
            : ''
        }
        <div class="tk-showcase-art">${Art.renderCardArt(ev.cardType, 'tk-showcase-art-media')}</div>
        <div class="tk-showcase-plaque">${UI.escapeHtml(def.name)}</div>
        <div class="tk-showcase-sub">${UI.escapeHtml(subCopy)}</div>
      `;

      this.refs.cardShowcase.appendChild(el);
      this.activeShowcaseEl = el;

      // Stage 1: fly into center (0..260ms), Stage 2: dwell full 1000ms (260..1260ms)
      requestAnimationFrame(() => {
        el.classList.add('is-dwelling');
      });

      // Stage 3: fly into discard pile after 1.0s dwell (260ms enter + 1000ms dwell = 1260ms)
      this.fxTimers.after(() => {
        if (!el.parentNode) return;
        el.classList.remove('is-dwelling');
        el.classList.add('is-to-discard');
        if (this.activeShowcaseEl === el) this.activeShowcaseEl = null;
        if (this.refs?.discardChip) {
          this.refs.discardChip.classList.remove('is-pile-bump');
          void this.refs.discardChip.offsetWidth;
          this.refs.discardChip.classList.add('is-pile-bump');
        }
      }, 1260);

      this.fxTimers.after(() => {
        if (el.parentNode) el.remove();
      }, 1680);
    },

    spawnFlyingCard(sourceId, targetId, cardType) {
      if (!this.refs?.flightLayer || !this.refs?.shell) return;
      const from = this.getSeatDomCenter(sourceId);
      const shellRect = this.refs.shell.getBoundingClientRect();
      const to = targetId
        ? this.getSeatDomCenter(targetId)
        : { x: shellRect.width / 2, y: shellRect.height * 0.44 };
      if (!from || !to) return;

      const def = this.cardDef(cardType);
      const el = document.createElement('div');
      el.className = `tk-flying-card is-fly-${cardType || 'basic'}`;
      el.style.setProperty('--fx-x0', `${from.x.toFixed(1)}px`);
      el.style.setProperty('--fx-y0', `${from.y.toFixed(1)}px`);
      el.style.setProperty('--fx-x1', `${to.x.toFixed(1)}px`);
      el.style.setProperty('--fx-y1', `${to.y.toFixed(1)}px`);
      el.innerHTML = `
        <div class="tk-fly-art">${Art.renderCardArt(cardType, 'tk-fly-art-media')}</div>
        <div class="tk-fly-name">${UI.escapeHtml(def.name)}</div>
      `;
      this.refs.flightLayer.appendChild(el);
      this.fxTimers.after(() => el.remove(), 980);
    },

    drawBladeTrajectory(sourceId, targetId, cardType, isSecondary = false) {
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
      const bend = Math.min(72, dist * 0.24) * (isSecondary ? -1 : 1);
      const cx = midX - (dy / dist) * bend;
      const cy = midY + (dx / dist) * bend;

      // Exact quadratic bezier midpoint t=0.5 for card-name tag
      const labelX = 0.25 * from.x + 0.5 * cx + 0.25 * to.x;
      const labelY = 0.25 * from.y + 0.5 * cy + 0.25 * to.y;
      const cardTag = String(this.cardDef(cardType).name || cardType || '').split('·').pop();

      const angle = Math.atan2(to.y - cy, to.x - cx);
      const tipX = to.x - Math.cos(angle) * 28;
      const tipY = to.y - Math.sin(angle) * 28;
      const headLen = 19;
      const leftX = tipX - headLen * Math.cos(angle - 0.44);
      const leftY = tipY - headLen * Math.sin(angle - 0.44);
      const rightX = tipX - headLen * Math.cos(angle + 0.44);
      const rightY = tipY - headLen * Math.sin(angle + 0.44);

      const isSlash = cardType === 'slash';
      const isAttack = ['slash', 'duel', 'fire', 'flood', 'borrow'].includes(cardType);
      const strokeColor = isSecondary ? '#e8ba54' : isAttack ? '#d62f29' : '#4a85bf';
      const pillW = Math.max(44, cardTag.length * 16 + 18);
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', `tk-arrow-group ${isSlash ? 'is-blade-slash' : ''}`);
      g.innerHTML = `
        <path d="M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)}"
          fill="none" stroke="${isSlash ? '#ffcf6b' : strokeColor}" stroke-width="${isSlash ? 11 : 6.5}" opacity="0.42"
          stroke-linecap="round" class="tk-blade-trail" />
        <path d="M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)}"
          fill="none" stroke="${strokeColor}" stroke-width="${isSlash ? 5.2 : 4.4}"
          ${isSecondary ? 'stroke-dasharray="9 6"' : ''} stroke-linecap="round" class="tk-arrow-stroke" />
        <polygon points="${tipX.toFixed(1)},${tipY.toFixed(1)} ${leftX.toFixed(1)},${leftY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}"
          fill="${isSlash ? '#ffe399' : strokeColor}" stroke="${strokeColor}" stroke-width="1.5" class="tk-arrow-head" />
        <g class="tk-arrow-badge">
          <rect x="${(labelX - pillW / 2).toFixed(1)}" y="${(labelY - 12).toFixed(1)}" width="${pillW}" height="24" rx="5"
            fill="#24150d" stroke="${isAttack ? '#f0b868' : '#8bc4f5'}" stroke-width="1.6" />
          <text x="${labelX.toFixed(1)}" y="${(labelY + 5).toFixed(1)}" text-anchor="middle"
            font-family="'Ma Shan Zheng','Noto Serif SC',serif" font-size="15" fill="#fff4d6">${UI.escapeHtml(cardTag)}</text>
        </g>
        ${
          isSlash
            ? `
              <path d="M ${(to.x - 42).toFixed(1)} ${(to.y - 34).toFixed(1)} Q ${to.x.toFixed(1)} ${(to.y - 4).toFixed(1)} ${(to.x + 46).toFixed(1)} ${(to.y + 36).toFixed(1)}"
                fill="none" stroke="#fff2c2" stroke-width="6.5" stroke-linecap="round" class="tk-blade-cut" />
              <path d="M ${(to.x - 42).toFixed(1)} ${(to.y - 34).toFixed(1)} Q ${to.x.toFixed(1)} ${(to.y - 4).toFixed(1)} ${(to.x + 46).toFixed(1)} ${(to.y + 36).toFixed(1)}"
                fill="none" stroke="#d92626" stroke-width="2.6" stroke-linecap="round" class="tk-blade-cut" />
            `
            : `<circle cx="${tipX.toFixed(1)}" cy="${tipY.toFixed(1)}" r="16" fill="none" stroke="${strokeColor}" stroke-width="2.5" class="tk-arrow-ring" />`
        }
      `;
      this.refs.arrowLayer.appendChild(g);

      to.el.classList.add('is-arrow-hit');
      this.fxTimers.after(() => {
        to.el?.classList.remove('is-arrow-hit');
        g.remove();
      }, 1500);
    },

    spawnDodgeAfterimage(playerId) {
      if (!this.refs?.floatLayer) return;
      const pos = this.getSeatDomCenter(playerId);
      if (!pos) return;
      const el = document.createElement('div');
      el.className = 'tk-dodge-fx';
      el.style.left = `${pos.x.toFixed(1)}px`;
      el.style.top = `${pos.y.toFixed(1)}px`;
      el.innerHTML = `
        <span class="tk-dodge-ghost g1"></span>
        <span class="tk-dodge-ghost g2"></span>
        <span class="tk-dodge-callig">闪！</span>
      `;
      this.refs.floatLayer.appendChild(el);
      pos.el.classList.remove('is-dodge-dash');
      void pos.el.offsetWidth;
      pos.el.classList.add('is-dodge-dash');
      this.fxTimers.after(() => {
        pos.el?.classList.remove('is-dodge-dash');
        el.remove();
      }, 1050);
    },

    spawnHealAura(playerId, amount) {
      if (!this.refs?.floatLayer) return;
      const pos = this.getSeatDomCenter(playerId);
      if (!pos) return;
      const aura = document.createElement('div');
      aura.className = 'tk-heal-fx';
      aura.style.left = `${pos.x.toFixed(1)}px`;
      aura.style.top = `${pos.y.toFixed(1)}px`;
      aura.innerHTML = `<span class="tk-heal-ring"></span><span class="tk-heal-num">+${amount}</span>`;
      this.refs.floatLayer.appendChild(aura);
      this.fxTimers.after(() => aura.remove(), 1400);
    },

    spawnFloatingNumber(playerId, text, tone = 'damage') {
      if (!this.refs?.floatLayer) return;
      const pos = this.getSeatDomCenter(playerId);
      if (!pos) return;
      const el = document.createElement('div');
      el.className = `tk-float-num is-${tone}`;
      el.textContent = text;
      el.style.left = `${pos.x.toFixed(1)}px`;
      el.style.top = `${(pos.y - 10).toFixed(1)}px`;
      this.refs.floatLayer.appendChild(el);

      if (tone === 'damage') {
        pos.el.classList.remove('is-damage-shake');
        void pos.el.offsetWidth;
        pos.el.classList.add('is-damage-shake');
        this.refs.shell?.classList.remove('is-screen-tremor');
        void this.refs.shell?.offsetWidth;
        this.refs.shell?.classList.add('is-screen-tremor');
        this.fxTimers.after(() => {
          pos.el?.classList.remove('is-damage-shake');
          this.refs.shell?.classList.remove('is-screen-tremor');
        }, 620);
      }
      this.fxTimers.after(() => el.remove(), 1450);
    },

    spawnTrickTheater(cardType, subtitle = '') {
      if (!this.refs?.theaterLayer) return;
      const meta = TRICK_THEATER_META[cardType];
      if (!meta) return;

      let particlesHtml = '';
      if (cardType === 'arrows') {
        particlesHtml = Array.from({ length: 12 }, (_, i) => {
          const left = 6 + i * 8;
          const delay = (i % 5) * 0.08;
          return `<span class="tk-fx-arrow" style="left:${left}%;animation-delay:${delay}s"></span>`;
        }).join('');
      } else if (cardType === 'flood') {
        particlesHtml = '<div class="tk-fx-wave w1"></div><div class="tk-fx-wave w2"></div>';
      } else if (cardType === 'fire') {
        particlesHtml = Array.from({ length: 14 }, (_, i) => {
          const left = 5 + i * 7;
          const delay = (i % 4) * 0.1;
          return `<span class="tk-fx-ember" style="left:${left}%;animation-delay:${delay}s"></span>`;
        }).join('');
      } else if (cardType === 'garden') {
        particlesHtml = Array.from({ length: 14 }, (_, i) => {
          const left = 6 + i * 7;
          const delay = (i % 5) * 0.12;
          return `<span class="tk-fx-petal" style="left:${left}%;animation-delay:${delay}s"></span>`;
        }).join('');
      } else if (cardType === 'harvest') {
        particlesHtml = Array.from({ length: 12 }, (_, i) => {
          const left = 8 + i * 7.5;
          const delay = (i % 4) * 0.1;
          return `<span class="tk-fx-grain" style="left:${left}%;animation-delay:${delay}s"></span>`;
        }).join('');
      } else if (cardType === 'duel') {
        particlesHtml = '<span class="tk-fx-clash c1"></span><span class="tk-fx-clash c2"></span>';
      }

      const scene = document.createElement('div');
      scene.className = `tk-theater-scene ${meta.cls}`;
      scene.innerHTML = `
        <div class="tk-theater-particles">${particlesHtml}</div>
        <div class="tk-theater-banner">
          <strong>${meta.title}</strong>
          ${subtitle ? `<span>${UI.escapeHtml(subtitle)}</span>` : ''}
        </div>
      `;
      this.refs.theaterLayer.replaceChildren(scene);
      this.fxTimers.after(() => {
        if (scene.parentNode === this.refs?.theaterLayer) scene.remove();
      }, 1750);
    },

    spawnVoiceBubble(playerId, lineText, kind = 'skill', speakerLabel = '') {
      if (!this.refs?.voiceLayer || !lineText) return;
      const pos = this.getSeatDomCenter(playerId);
      const shellRect = this.refs.shell?.getBoundingClientRect?.();
      const x = pos ? Math.max(115, Math.min((shellRect?.width || 600) - 115, pos.x)) : (shellRect?.width || 600) / 2;
      const y = pos ? Math.max(76, pos.y - 68) : 160;
      const el = document.createElement('div');
      el.className = `tk-voice-bubble is-voice-${kind}`;
      el.style.left = `${x.toFixed(1)}px`;
      el.style.top = `${y.toFixed(1)}px`;
      el.innerHTML = `${
        speakerLabel ? `<span class="tk-voice-speaker">${UI.escapeHtml(speakerLabel)}</span>` : ''
      }<span class="tk-voice-quote">「${UI.escapeHtml(lineText)}」</span>`;
      this.refs.voiceLayer.appendChild(el);
      this.fxTimers.after(() => el.remove(), kind === 'death' || kind === 'victory' ? 2900 : 2350);
    },

    triggerEventVoice(tk, playerId, actionKind, seq = 0) {
      if (!TKA || !playerId) return;
      const seat = this.findSeat(tk, playerId);
      if (!seat?.generalId) return;
      const line = TKA.speakGeneral(seat.generalId, actionKind, seq);
      if (!line) return;
      const gen = TKV?.GENERALS?.[seat.generalId];
      const actionTag =
        actionKind === 'skill' && gen?.skillName
          ? `${gen.name} · ${gen.skillName}`
          : gen?.name
            ? `${gen.name} · ${TKV?.ACTION_LABELS?.[actionKind] || ''}`
            : '';
      this.spawnVoiceBubble(playerId, line, actionKind, actionTag);
    },

    pickAuthoritativeVictorSeat(tk) {
      const seats = tk?.seats || [];
      if (!seats.length) return null;
      const team = tk.winnerTeam;
      if (team === 'court') {
        const lord = seats.find((s) => s.playerId === tk.lordId && s.generalId && s.alive);
        if (lord) return lord;
        const loyal = seats.find((s) => (s.role === 'lord' || s.role === 'loyalist') && s.generalId && s.alive);
        if (loyal) return loyal;
      } else if (team === 'rebels') {
        const reb = seats.find((s) => s.role === 'rebel' && s.generalId && s.alive);
        if (reb) return reb;
      } else if (team === 'spy') {
        const spy = seats.find((s) => s.role === 'spy' && s.generalId && s.alive);
        if (spy) return spy;
      }
      return seats.find((s) => s.alive && s.generalId) || seats.find((s) => s.generalId) || null;
    },

    showStageBanner(html, durationMs = 1800) {
      if (!this.refs?.stageFx) return;
      const item = document.createElement('div');
      item.className = 'tk-stage-callout';
      item.innerHTML = html;
      this.refs.stageFx.replaceChildren(item);
      this.fxTimers.after(() => {
        if (item.parentNode === this.refs?.stageFx) item.remove();
      }, durationMs);
    },

    // 3D Flipping Imperial Role Token Reveal (死亡身份令牌翻转亮明 / 主公登坛)
    showRoleRevealBanner(role, title, subtitle, generalId = null, isFlipReveal = true) {
      if (!this.refs?.roleRevealFx) return;
      const meta = Art.ROLE_STYLE[role] || Art.ROLE_STYLE.lord;
      const fst = generalId ? Art.GENERAL_STYLE[generalId] : null;
      this.refs.roleRevealFx.classList.remove('hidden');
      this.refs.roleRevealFx.innerHTML = `
        <div class="tk-reveal-scroll is-role-${role}">
          <div class="tk-reveal-kicker">${isFlipReveal ? '阵亡亮令 · 身份揭晓' : '主公登坛 · 亮明金令'}</div>
          <div class="tk-reveal-body">
            ${
              generalId
                ? `<div class="tk-reveal-port ${fst ? `is-fac-${fst.factionKey}` : ''}">${Art.renderGeneralPortrait(generalId, 'tk-reveal-port-media')}</div>`
                : ''
            }
            <div class="tk-token-flip-stage">
              <div class="tk-token-flip-card ${isFlipReveal ? 'is-flipping' : 'is-slamming'}">
                <div class="tk-token-face is-back">
                  ${Art.renderRoleToken('hidden', 'tk-reveal-token-svg')}
                </div>
                <div class="tk-token-face is-front">
                  ${Art.renderRoleToken(role, 'tk-reveal-token-svg')}
                </div>
              </div>
            </div>
            <div class="tk-reveal-copy">
              <strong>${UI.escapeHtml(title)}</strong>
              <span class="tk-reveal-role-lbl">【${meta.name}】</span>
              <p>${UI.escapeHtml(subtitle)}</p>
            </div>
          </div>
        </div>
      `;
      if (TKA) TKA.selectGeneralDrum();
      else SFX.waxSeal();
      this.fxTimers.after(() => {
        if (this.refs?.roleRevealFx) {
          this.refs.roleRevealFx.classList.add('hidden');
          this.refs.roleRevealFx.innerHTML = '';
        }
      }, 2800);
    },

    processEvents(state, tk) {
      const events = tk.events || [];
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
              '主公先选武将，体力上限与初始体力 +1！',
              null,
              false
            );
          }, 120);
        }
      }

      // First render on reconnect: seed sequence so stale past events never replay
      if (!this.hasSeenState) {
        this.lastEventSeq = events.length > 0 ? events[events.length - 1].seq : 0;
        if (tk.lordId && state.phase === 'SELECT_GENERAL' && this.lordBannerShownRound !== state.roundNumber) {
          this.lordBannerShownRound = state.roundNumber;
          const lordPlayer = this.findPlayer(state, tk.lordId);
          this.fxTimers.after(() => {
            this.showRoleRevealBanner(
              'lord',
              `${lordPlayer?.nickname || '主公'} 亮明主公`,
              '主公亮旗，诸将依次三选一！',
              null,
              false
            );
          }, 150);
        }
        return;
      }

      const fresh = events.filter((e) => e.seq > this.lastEventSeq);
      if (fresh.length === 0) return;
      this.lastEventSeq = fresh[fresh.length - 1].seq;

      // Determine highest-priority voice action per player in this event batch so e.g. Guan Yu red slash + skill doesn't stutter
      const batchTopVoicePrio = new Map();
      fresh.forEach((ev) => {
        if (!ev.playerId) return;
        let prio = 0;
        if (ev.type === 'death') prio = 5;
        else if (ev.type === 'skill') prio = 3;
        else if ((ev.type === 'play' || ev.type === 'respond') && ev.cardType === 'peach') prio = 2;
        else if (
          (ev.type === 'play' && ev.cardType === 'slash') ||
          (ev.type === 'respond' && (ev.cardType === 'slash' || ev.cardType === 'dodge'))
        ) {
          prio = 1;
        }
        if (prio > (batchTopVoicePrio.get(ev.playerId) || 0)) {
          batchTopVoicePrio.set(ev.playerId, prio);
        }
      });

      fresh.forEach((ev, idx) => {
        const stagger = idx * 145;
        this.fxTimers.after(() => {
          if (!this.visible) return;
          if (ev.type === 'general') {
            TKA?.selectGeneralDrum();
          } else if (ev.type === 'turn') {
            TKA?.turnStartHorn();
          } else if (ev.type === 'play') {
            if (ev.playerId && ev.cardType) {
              this.enqueueCardShowcase(ev, state, tk);
            }
            if (ev.playerId && ev.targetId && ev.playerId !== ev.targetId) {
              this.drawBladeTrajectory(ev.playerId, ev.targetId, ev.cardType, false);
            }
            if (ev.cardType === 'borrow' && ev.targetId && ev.victimId) {
              this.drawBladeTrajectory(ev.targetId, ev.victimId, 'slash', true);
            }
            if (TRICK_THEATER_META[ev.cardType]) {
              this.spawnTrickTheater(ev.cardType, ev.text);
            }
            const def = this.cardDef(ev.cardType);
            if (TKA) TKA.playCardByType(ev.cardType);
            else SFX.playCard();
            if (ev.cardType === 'slash' && (batchTopVoicePrio.get(ev.playerId) || 0) <= 1) {
              this.triggerEventVoice(tk, ev.playerId, 'slash', ev.seq);
            } else if (ev.cardType === 'peach' && (batchTopVoicePrio.get(ev.playerId) || 0) <= 2) {
              this.triggerEventVoice(tk, ev.playerId, 'peach', ev.seq);
            }
            this.showStageBanner(
              `
              <div class="tk-callout-card">
                <span class="tk-callout-ic">${Art.renderCardArt(ev.cardType, 'tk-callout-media')}</span>
                <div class="tk-callout-text">
                  <strong>${UI.escapeHtml(def.name)}</strong>
                  <span>${UI.escapeHtml(ev.text)}</span>
                </div>
              </div>
            `,
              1750
            );
          } else if (ev.type === 'respond') {
            if (TKA) TKA.playCardByType(ev.cardType);
            else SFX.cardFlipCrisp();
            if (ev.playerId && ev.cardType) {
              this.enqueueCardShowcase(ev, state, tk);
            }
            if (ev.cardType === 'dodge' && ev.playerId) {
              this.spawnDodgeAfterimage(ev.playerId);
              if ((batchTopVoicePrio.get(ev.playerId) || 0) <= 1) {
                this.triggerEventVoice(tk, ev.playerId, 'dodge', ev.seq);
              }
            } else if (ev.cardType === 'slash' && ev.playerId) {
              if (ev.targetId && ev.playerId !== ev.targetId) {
                this.drawBladeTrajectory(ev.playerId, ev.targetId, 'slash', false);
              }
              if ((batchTopVoicePrio.get(ev.playerId) || 0) <= 1) {
                this.triggerEventVoice(tk, ev.playerId, 'slash', ev.seq);
              }
            } else if (ev.cardType === 'peach' && ev.playerId) {
              if ((batchTopVoicePrio.get(ev.playerId) || 0) <= 2) {
                this.triggerEventVoice(tk, ev.playerId, 'peach', ev.seq);
              }
            }
          } else if (ev.type === 'damage') {
            if (TKA) TKA.playDamage(ev.amount || 1);
            else SFX.questFail();
            if (ev.targetId && ev.amount) {
              this.spawnFloatingNumber(ev.targetId, `-${ev.amount}`, 'damage');
            }
          } else if (ev.type === 'heal') {
            if (TKA) TKA.playHeal();
            else SFX.starDing();
            if (ev.playerId && ev.amount) {
              this.spawnHealAura(ev.playerId, ev.amount);
            }
          } else if (ev.type === 'dying') {
            this.triggerDyingRedFlash();
            if (TKA) TKA.playDyingAlarm();
            else SFX.alertWarn();
          } else if (ev.type === 'death') {
            const seat = this.findSeat(tk, ev.playerId);
            const role = seat?.role || 'rebel';
            if (ev.playerId) {
              const deadEl = this.refs?.shell?.querySelector(`[data-tk-seat="${ev.playerId}"]`);
              if (deadEl) {
                deadEl.classList.remove('is-death-flipping');
                void deadEl.offsetWidth;
                deadEl.classList.add('is-death-flipping');
              }
            }
            if (TKA) {
              TKA.playDeathBell();
              this.triggerEventVoice(tk, ev.playerId, 'death', ev.seq);
            } else {
              SFX.nopeSlam();
            }
            this.showRoleRevealBanner(
              role,
              `${this.displayName(state, tk, ev.playerId)} 阵亡`,
              ev.text,
              seat?.generalId || null,
              true
            );
          } else if (ev.type === 'judge') {
            if (TKA) TKA.playJudge(ev.cardType);
            else SFX.cardFlip();
            const isRed = Art.isRedSuit(ev.suit);
            this.showStageBanner(
              `
              <div class="tk-callout-card is-judge">
                <span class="tk-callout-ic">${Art.renderCardArt(ev.cardType, 'tk-callout-media')}</span>
                <div class="tk-callout-text">
                  <strong class="${isRed ? 'is-red' : ''}">判定：${SUIT_ZH[ev.suit] || ''}${Art.formatRank(ev.rank)} · ${UI.escapeHtml(this.cardDef(ev.cardType).name)}</strong>
                  <span>${UI.escapeHtml(ev.text)}</span>
                </div>
              </div>
            `,
              2100
            );
          } else if (ev.type === 'cancel') {
            if (TKA) TKA.playNullify();
            else SFX.nopeSlam();
            this.showStageBanner(
              `
              <div class="tk-callout-seal">
                <span class="tk-callout-ic">${Art.renderCardArt('nullify', 'tk-callout-media')}</span>
                <div>
                  <strong>破谕 · 无懈！</strong>
                  <span>${UI.escapeHtml(ev.text)}</span>
                </div>
              </div>
            `,
              1950
            );
          } else if (ev.type === 'skill') {
            if (TKA) {
              this.triggerEventVoice(tk, ev.playerId, 'skill', ev.seq);
            } else {
              SFX.abilityPop();
            }
            this.showStageBanner(
              `<div class="tk-callout-strip">${UI.escapeHtml(ev.text)}</div>`,
              1850
            );
          } else if (ev.type === 'armor' || ev.type === 'weapon') {
            if (TKA) TKA.playEquip(ev.cardType);
            else SFX.abilityPop();
            this.showStageBanner(
              `<div class="tk-callout-strip">${UI.escapeHtml(ev.text)}</div>`,
              1700
            );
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

      // Reset HP & alive tracking on fresh match round so initial deal never plays shatter/flip
      if (this.seenRoundNumber !== state.roundNumber) {
        this.prevHpBySeat = {};
        this.prevAliveBySeat = {};
        this.justDiedSeatIds.clear();
        this.selfSkillExpanded = false;
        this.closeSkillPopover();
      }

      // Detect newly fallen seats to trigger 3D death-card flip & ash-gray transition
      if (this.hasSeenState) {
        (tk.seats || []).forEach((s) => {
          if (this.prevAliveBySeat[s.playerId] === true && s.alive === false) {
            this.justDiedSeatIds.add(s.playerId);
            this.fxTimers.after(() => this.justDiedSeatIds.delete(s.playerId), 1250);
          }
        });
      }

      if (this.lastTurnId !== tk.turnId || this.lastPhase !== phase) {
        this.selectedCardId = null;
        this.selectedTargetId = null;
        this.discardIds.clear();
        this.isBusy = false;
      }

      if (this.selectedCardId && self) {
        const stillInHand = (self.hand || []).some((c) => c.id === this.selectedCardId);
        if (!stillInHand) {
          this.selectedCardId = null;
          this.selectedTargetId = null;
        }
      }

      this.refs?.shell?.classList.toggle('is-dying-alert', phase === 'DYING');

      this.syncCountdown(tk.deadlineAt, phase);
      this.renderTopRibbon(state, tk, phase);
      this.renderOpponentsRing(state, tk, self, phase);
      this.renderCenterHub(state, tk, self, phase);
      this.renderSelfDock(state, tk, self, phase);
      this.renderDyingOverlay(state, tk, self, phase);
      this.renderGeneralModal(state, tk, self, phase);
      this.updateCountdownDisplay();
      this.updateTurnCompass(state, tk);

      // Snapshot HP & alive AFTER rendering shatter/death-flip diffs
      const nextHpMap = {};
      const nextAliveMap = {};
      (tk.seats || []).forEach((s) => {
        if (typeof s.hp === 'number') nextHpMap[s.playerId] = s.hp;
        nextAliveMap[s.playerId] = Boolean(s.alive);
      });
      this.prevHpBySeat = nextHpMap;
      this.prevAliveBySeat = nextAliveMap;

      // Process authoritative events AFTER DOM seats exist
      this.processEvents(state, tk);

      // Sync continuous battlefield BGM tension, low-HP heartbeat, counter gong, own-turn prompt & victory/defeat audio
      if (TKA) {
        TKA.setActive(this.visible);
        const mySeat = this.findSeat(tk, state.me?.id);
        const isLordTurn = Boolean(tk.activeId && tk.lordId && tk.activeId === tk.lordId && phase !== 'GAME_OVER');
        const isSelfLow = Boolean(mySeat && mySeat.alive && mySeat.hp <= 1 && phase !== 'GAME_OVER');
        const isIntense = phase === 'DYING' || phase === 'COUNTER' || isLordTurn || isSelfLow;
        TKA.setBattleIntensity(phase === 'GAME_OVER' ? false : isIntense);
        TKA.setHeartbeatState(phase === 'DYING' ? 'dying' : isSelfLow ? 'low' : 'off');

        // Resonant bronze gong when Counter (无懈) window newly opens
        if (this.hasSeenState && phase === 'COUNTER' && this.lastCounterTurnId !== tk.turnId) {
          this.lastCounterTurnId = tk.turnId;
          TKA.playCounterWindowGong();
        } else if (phase !== 'COUNTER') {
          this.lastCounterTurnId = null;
        }

        // My-turn prompt chime when control newly lands on me
        const isMyActionNow =
          Boolean(state.me?.id) &&
          tk.actorId === state.me.id &&
          ['PLAY', 'RESPOND', 'DYING', 'HARVEST', 'DISCARD'].includes(phase);
        if (
          this.hasSeenState &&
          isMyActionNow &&
          (this.lastActorId !== state.me.id || this.lastTurnId !== tk.turnId)
        ) {
          TKA.myTurnCue();
        }

        // Warm local MP3 buffer cache for own general once unlocked
        if (mySeat?.generalId && TKA.preloadGeneralVoices) {
          TKA.preloadGeneralVoices(mySeat.generalId);
        }

        // Game Over victory horn vs defeat suona/fading drum + authoritative winning general victory line
        if (phase === 'GAME_OVER' && this.gameoverSoundRound !== state.roundNumber) {
          this.gameoverSoundRound = state.roundNumber;
          if (self && self.won === false) {
            TKA.playDefeatDirge();
          } else {
            TKA.playVictoryFanfare();
          }
          const victorSeat = this.pickAuthoritativeVictorSeat(tk);
          if (victorSeat?.generalId) {
            const roundSeed = state.roundNumber || 1;
            this.fxTimers.after(() => {
              if (!this.visible) return;
              this.triggerEventVoice(tk, victorSeat.playerId, 'victory', roundSeed);
            }, 680);
          }
        }
        this.renderAudioMixer();
      }

      this.hasSeenState = true;
      this.lastTurnId = tk.turnId;
      this.lastPhase = phase;
      this.lastActorId = tk.actorId || null;
    },

    // ==================== TOP COMMAND RIBBON ====================
    renderTopRibbon(state, tk, phase) {
      this.refs.phaseSeal.textContent = PHASE_LABELS[phase] || phase;
      this.refs.phaseSeal.className = `tk-phase-seal is-phase-${String(phase || '').toLowerCase()}`;
      this.refs.turnPill.textContent =
        tk.turnNumber > 0 ? `第 ${tk.turnNumber} 回合` : '点将登坛';

      let copy = '';
      if (phase === 'SELECT_GENERAL') {
        copy = `静候 ${this.displayName(state, tk, tk.actorId)} 三选一登坛`;
      } else if (phase === 'COUNTER') {
        const cardName = this.cardDef(tk.prompt?.cardType).name;
        copy = `无懈可击窗口：是否抵消「${cardName}」（已表态 ${tk.submittedCount}/${tk.requiredCount}）`;
      } else if (phase === 'DYING') {
        copy = `${this.shortName(state, tk, tk.prompt?.targetId)} 濒死！正向 ${this.shortName(state, tk, tk.actorId)} 急求桃救`;
      } else if (phase === 'RESPOND') {
        const rMap = {
          slash: '出闪抵御杀',
          arrows: '出闪抵御万箭',
          duel: '出杀应战决斗',
          borrow: '借刀出杀或交兵器',
          flood: '水淹弃装备或受伤'
        };
        copy = `静候 ${this.shortName(state, tk, tk.actorId)} ${rMap[tk.prompt?.reason] || '响应'}`;
      } else if (phase === 'HARVEST') {
        copy = `五谷丰登：静候 ${this.shortName(state, tk, tk.actorId)} 择牌入囊`;
      } else if (phase === 'GAME_OVER') {
        const winMap = { court: '主忠方大胜', rebels: '反贼方大胜', spy: '内奸独胜' };
        copy = winMap[tk.winnerTeam] || '战局已定';
      } else if (tk.activeId) {
        copy = `${this.displayName(state, tk, tk.activeId)} · ${PHASE_LABELS[phase] || '回合'}`;
      }
      this.refs.activeCopy.textContent = copy;

      this.refs.drawChip.innerHTML = `${Art.renderUiIcon('deck', 'tk-inline-svg')}<span>牌堆 ${tk.drawCount ?? 0}</span>`;
      this.refs.discardChip.innerHTML = `${Art.renderUiIcon('scroll', 'tk-inline-svg')}<span>弃牌 ${tk.discardCount ?? 0}</span>`;
    },

    // ==================== TARGETING DERIVATION (100% FROM self.legal) ====================
    getTargetingContext(tk, self, phase) {
      const ctx = {
        mode: null,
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

    // ==================== WEAPON RACK RENDERER (兵器架格位：装备小图而非文字) ====================
    renderWeaponRack(seat, isSelf = false) {
      const slots = ['weapon', 'armor', 'offHorse', 'defHorse'];
      return `
        <div class="tk-weapon-rack ${isSelf ? 'is-self-rack' : ''}" aria-label="兵器架装备区">
          ${slots
            .map((slot) => {
              const card = seat.equipment?.[slot];
              if (!card) {
                return `
                  <span class="tk-rack-slot is-empty" title="${SLOT_NAMES[slot]}：空置">
                    ${Art.renderUiIcon(slot, 'tk-rack-ghost-ic')}
                  </span>
                `;
              }
              const def = this.cardDef(card.type);
              const badge =
                slot === 'weapon' && def.range
                  ? `距${def.range}`
                  : slot === 'offHorse'
                    ? '-1'
                    : slot === 'defHorse'
                      ? '+1'
                      : '甲';
              return `
                <span class="tk-rack-slot is-filled is-slot-${slot}" title="${SLOT_NAMES[slot]} · ${UI.escapeHtml(def.name)}：${UI.escapeHtml(def.description)}">
                  ${Art.renderCardArt(card.type, 'tk-rack-art-media')}
                  <em class="tk-rack-badge">${badge}</em>
                </span>
              `;
            })
            .join('')}
        </div>
      `;
    },

    // ==================== OPPONENT PORTRAIT CARDS AROUND WAR-TABLE ====================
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
      const hasTopCenterSeat = [1, 3, 5, 7].includes(orderedOpponents.length);
      this.refs.ringBoard?.classList.toggle('has-top-center', hasTopCenterSeat);

      this.refs.opponentsRing.className = `tk-opponents-ring count-${orderedOpponents.length}`;
      this.refs.opponentsRing.innerHTML = orderedOpponents
        .map((seat, idx) => {
          const [x, y] = coords[idx] || [50, 30];
          const player = this.findPlayer(state, seat.playerId);
          const gen = seat.generalId ? this.generalById[seat.generalId] : null;
          const fst = (seat.generalId && Art.GENERAL_STYLE[seat.generalId]) || {
            faction: '将',
            factionKey: 'none'
          };
          const isTurn = tk.activeId === seat.playerId && seat.alive;
          const isActor = tk.actorId === seat.playerId && seat.alive;
          const isLord = seat.playerId === tk.lordId;
          const isTakeover = UI.isBotTakeover(player);
          const canKick = isHost && isPlaying && player && !player.isBot && seat.playerId !== myId;
          const dist = myId && tk.distances?.[myId]?.[seat.playerId];
          const prevHp = this.hasSeenState ? this.prevHpBySeat[seat.playerId] : null;
          const isJustDied = this.justDiedSeatIds.has(seat.playerId);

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
          const delayHtml = (seat.delays || [])
            .map((d) => {
              const def = this.cardDef(d.type);
              return `<span class="tk-delay-tag is-${d.type}" title="判定区：${UI.escapeHtml(def.name)}">${Art.renderUiIcon(d.type, 'tk-xs-svg')}<span>${UI.escapeHtml(def.name.split('·')[0])}</span></span>`;
            })
            .join('');

          const posStyle = isMobile ? '' : `style="left:${x}%;top:${y}%"`;

          return `
            <article
              class="tk-seat-card is-fac-${fst.factionKey} ${isTurn ? 'is-turn' : ''} ${
                isActor ? 'is-actor' : ''
              } ${!seat.alive ? 'is-dead' : ''} ${isJustDied ? 'is-death-flipping' : ''} ${isLord ? 'is-lord' : ''} ${
                isSelectableTarget || isSelectableVictim ? 'is-valid-target' : ''
              } ${isPickedSource ? 'is-picked-target' : ''}"
              data-tk-seat="${seat.playerId}"
              data-player-id="${seat.playerId}"
              ${posStyle}
            >
              ${isTurn ? '<span class="tk-war-flag is-turn"><i></i>行动</span>' : isActor ? '<span class="tk-war-flag is-actor"><i></i>应敌</span>' : ''}
              ${isSelectableTarget ? '<span class="tk-target-prompt">点选目标</span>' : ''}
              ${isSelectableVictim ? '<span class="tk-target-prompt is-victim">指定出杀</span>' : ''}
              ${!seat.alive ? '<div class="tk-dead-seal">阵亡</div>' : ''}

              <!-- Half-Body Portrait Hero Frame -->
              <div class="tk-seat-portrait-stage" data-inspect-seat="${seat.playerId}" title="点击查看武将技能与装备详情">
                ${Art.renderGeneralPortrait(seat.generalId, 'tk-seat-port-media')}
                <div class="tk-port-vignette"></div>

                <!-- Top-left Faction Emblem + Calligraphy Name -->
                <div class="tk-port-topleft">
                  <span class="tk-fac-stamp is-fac-${fst.factionKey}">${fst.faction}</span>
                  <div class="tk-port-nameplate">
                    <strong class="tk-seat-gen">${UI.escapeHtml(gen ? gen.name : '未选将')}</strong>
                    <span class="tk-seat-nick">${UI.escapeHtml(player?.nickname || '')}</span>
                  </div>
                </div>

                <!-- Top-right Imperial Role Token -->
                <span class="tk-seat-token-hang" title="${Art.ROLE_STYLE[roleToShow]?.name || ''}">
                  ${Art.renderRoleToken(roleToShow, 'tk-mini-token')}
                </span>

                <!-- Delay Seals hanging top-bottom-left if present -->
                ${delayHtml ? `<div class="tk-port-delays">${delayHtml}</div>` : ''}

                <!-- Bottom overlay plate inside portrait: Skill Icon Button + Crimson Magatama HP + Counts -->
                <div class="tk-port-footer">
                  <div class="tk-port-skill-row">
                    ${
                      gen
                        ? `<button type="button" class="tk-port-skill-pill" data-expand-skill="${seat.playerId}" title="点击展开「${UI.escapeHtml(gen.skill.name)}」全文">${Art.renderSkillIcon(seat.generalId, 'tk-skill-mini-ic')}<span>${UI.escapeHtml(gen.skill.name)}</span><em>▾</em></button>`
                        : ''
                    }
                    ${isTakeover ? '<span class="tk-chip is-takeover">托管</span>' : player?.isBot ? '<span class="tk-chip is-bot">电脑</span>' : ''}
                    ${player && !player.connected && !player.isBot ? '<span class="tk-chip is-off">离线</span>' : ''}
                    ${canKick ? `<button type="button" class="tk-kick-btn" data-kick-player="${seat.playerId}">移出</button>` : ''}
                  </div>
                  <div class="tk-seat-hp-row">${Art.renderGouyuHp(seat.hp, seat.maxHp, true, prevHp)}</div>
                  <div class="tk-seat-nums">
                    <span class="tk-num-pill" title="手牌数">${Art.renderUiIcon('hand', 'tk-xs-svg')}<b>${seat.handCount}</b></span>
                    ${Number.isFinite(dist) ? `<span class="tk-num-pill is-dist" title="与你的距离">距${dist}</span>` : ''}
                    <span class="tk-num-pill" title="攻击范围">攻${seat.range || 1}</span>
                  </div>
                </div>
              </div>

              <!-- Carved Weapon Rack (Equipment Art Icons) -->
              ${this.renderWeaponRack(seat, false)}
            </article>
          `;
        })
        .join('');

      this.refs.opponentsRing.querySelectorAll('[data-kick-player]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.host.requestKickPlayer(btn.dataset.kickPlayer);
        });
      });

      this.refs.opponentsRing.querySelectorAll('[data-expand-skill]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openSkillPopover(state, tk, btn.dataset.expandSkill);
        });
      });

      this.refs.opponentsRing.querySelectorAll('.tk-seat-card').forEach((cardEl) => {
        cardEl.addEventListener('click', (e) => {
          if (e.target.closest('[data-kick-player]') || e.target.closest('[data-expand-skill]')) return;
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

    // ==================== CENTER WAR-TABLE HUB (3-LINE BAMBOO CHRONICLE) ====================
    renderCenterHub(state, tk, self, phase) {
      const hub = this.refs.centerHub;

      if (phase === 'HARVEST' && (tk.market || []).length > 0) {
        const isMyPick = tk.actorId === state.me?.id;
        hub.innerHTML = `
          <div class="tk-hub-box is-harvest">
            <div class="tk-hub-title">开仓 · 五谷丰登${isMyPick ? '（点选 1 张收入手牌）' : `（静候 ${UI.escapeHtml(this.shortName(state, tk, tk.actorId))} 择牌）`}</div>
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
                      <div class="tk-market-art">${Art.renderCardArt(c.type, 'tk-market-media')}</div>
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

      if (phase === 'COUNTER') {
        const cardName = this.cardDef(tk.prompt?.cardType).name;
        const srcName = this.shortName(state, tk, tk.prompt?.sourceId);
        const tgtName = tk.prompt?.targetId ? this.shortName(state, tk, tk.prompt.targetId) : '全场';
        const myNullify = (self?.legal || []).find((o) => o.action === 'respond');
        const canPass = (self?.legal || []).some((o) => o.action === 'pass');
        const reqCnt = Math.max(1, Number(tk.requiredCount) || 0);
        const subCnt = Math.max(0, Math.min(reqCnt, Number(tk.submittedCount) || 0));
        const nowServer = Date.now() + (this.host?.getClockOffset?.() || 0);
        const remMs = tk.deadlineAt ? Math.max(0, tk.deadlineAt - nowServer) : 6000;
        const remSec = Math.max(0, Math.ceil(remMs / 1000));
        const ratio = Math.max(0, Math.min(1, remMs / Math.max(1000, this.counterDurationMs || 6000)));
        const initOffset = (138.23 * (1 - ratio)).toFixed(2);

        // Privacy-strict anonymous medallions: shows exact submittedCount checkmarks without leaking WHO submitted or WHO holds Nullify
        const sealsHtml = Array.from({ length: reqCnt }, (_, i) => {
          const done = i < subCnt;
          return `
            <span class="tk-counter-seal ${done ? 'is-checked' : ''}" title="${done ? '已有 1 席完成表态（保密）' : '等待表态'}">
              ${done ? Art.renderUiIcon('check', 'tk-check-svg') : '<i></i>'}
            </span>
          `;
        }).join('');

        hub.innerHTML = `
          <div class="tk-hub-box is-counter">
            <div class="tk-counter-top">
              <div class="tk-counter-ring-wrap ${remSec <= 3 && remSec > 0 ? 'is-urgent' : ''}" aria-label="无懈窗口倒计时">
                <svg class="tk-counter-ring-svg" viewBox="0 0 54 54">
                  <circle class="tk-counter-ring-bg" cx="27" cy="27" r="22" />
                  <circle class="tk-counter-ring-prog" id="tk-counter-ring-prog" cx="27" cy="27" r="22"
                    stroke-dasharray="138.23" stroke-dashoffset="${initOffset}" />
                </svg>
                <span class="tk-counter-sec" id="tk-counter-sec">${remSec}</span>
              </div>
              <div class="tk-counter-copy">
                <div class="tk-hub-title">破谕 · 无懈可击窗口</div>
                <div class="tk-hub-desc">
                  <strong>${UI.escapeHtml(srcName)}</strong> 对 <strong>${UI.escapeHtml(tgtName)}</strong> 施放「<strong>${UI.escapeHtml(cardName)}</strong>」
                </div>
              </div>
            </div>
            <div class="tk-counter-seals-row">
              <div class="tk-counter-seals">${sealsHtml}</div>
              <span class="tk-hub-progress">已表态 ${subCnt}/${reqCnt}（保密不泄牌）</span>
            </div>
            <div class="tk-hub-btns">
              ${
                self?.passed
                  ? `<span class="tk-passed-note">${Art.renderUiIcon('check', 'tk-xs-svg')} 你已表态，静候其余席位…</span>`
                  : `
                    ${
                      myNullify
                        ? `<button type="button" class="tk-btn tk-btn-cinnabar" id="tk-btn-counter-play" ${this.isBusy ? 'disabled' : ''}>打出「破谕·无懈」抵消</button>`
                        : ''
                    }
                    ${
                      canPass
                        ? `<button type="button" class="tk-btn tk-btn-wood" id="tk-btn-counter-pass" ${this.isBusy ? 'disabled' : ''}>放弃无懈</button>`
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

      // Default center bamboo chronicle: latest 3 authoritative battle events
      const recent = (tk.events || []).slice(-3);
      const statusTags = [];
      if (tk.activeId && phase === 'PLAY') {
        statusTags.push(`杀 ${tk.attackUsed}/${tk.attackLimit}`);
        if (tk.wine) statusTags.push('蓄酒 +1 伤');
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

    // ==================== BOTTOM SELF COMMAND PANEL + PHYSICAL CARDS ====================
    renderSelfDock(state, tk, self, phase) {
      const mySeat = this.findSeat(tk, state.me?.id);
      const targetCtx = this.getTargetingContext(tk, self, phase);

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
      const fst = (mySeat.generalId && Art.GENERAL_STYLE[mySeat.generalId]) || {
        faction: '将',
        factionKey: 'none'
      };
      const isTurn = tk.activeId === mySeat.playerId && mySeat.alive;
      const isActor = tk.actorId === mySeat.playerId && mySeat.alive;
      const prevHp = this.hasSeenState ? this.prevHpBySeat[mySeat.playerId] : null;
      const isVictimSelectable =
        targetCtx.mode === 'borrow_victim' && targetCtx.validVictimIds.has(mySeat.playerId);

      const delayHtml = (mySeat.delays || [])
        .map((d) => {
          const def = this.cardDef(d.type);
          return `<span class="tk-delay-tag is-${d.type}">${Art.renderUiIcon(d.type, 'tk-xs-svg')}<span>${UI.escapeHtml(def.name)}</span></span>`;
        })
        .join('');

      const roleShown = this.roleConcealed && self.role !== 'lord' ? 'hidden' : self.role;
      const selfJustDied = this.justDiedSeatIds.has(mySeat.playerId);
      const selfCounterChecked = phase === 'COUNTER' && Boolean(self.passed);

      this.refs.selfPanel.innerHTML = `
        <div class="tk-self-card is-fac-${fst.factionKey} ${isTurn ? 'is-turn' : ''} ${
          !mySeat.alive ? 'is-dead' : ''
        } ${selfJustDied ? 'is-death-flipping' : ''} ${isVictimSelectable ? 'is-valid-target' : ''}" data-tk-seat="${mySeat.playerId}" data-player-id="${mySeat.playerId}">
          ${isTurn ? '<span class="tk-war-flag is-turn"><i></i>你的回合</span>' : isActor ? '<span class="tk-war-flag is-actor"><i></i>请你响应</span>' : ''}
          ${
            selfCounterChecked
              ? `<span class="tk-self-checked-badge" title="你已完成本次无懈表态">${Art.renderUiIcon('check', 'tk-xs-svg')}<span>已表态</span></span>`
              : ''
          }
          <div class="tk-self-main">
            <button type="button" class="tk-self-port-frame is-fac-${fst.factionKey}" id="tk-btn-self-inspect" title="点击查看武将完整详情与装备">
              ${Art.renderGeneralPortrait(mySeat.generalId, 'tk-self-port-media')}
              <span class="tk-fac-stamp is-fac-${fst.factionKey}">${fst.faction}</span>
              <span class="tk-self-port-name">${UI.escapeHtml(gen ? gen.name : '待选将')}</span>
            </button>

            <div class="tk-self-info">
              <div class="tk-self-top-row">
                <button type="button" class="tk-self-role-btn" id="tk-btn-toggle-role" title="点击盖住/翻看本人身份防偷看">
                  ${Art.renderRoleToken(roleShown, 'tk-self-token-svg')}
                  <span>${this.roleConcealed && self.role !== 'lord' ? '秘令已盖' : ROLE_NAMES[self.role] || ''}</span>
                </button>
                <div class="tk-self-stats-pills">
                  <span class="tk-num-pill">${Art.renderUiIcon('hand', 'tk-xs-svg')}<b>${(self.hand || []).length}</b></span>
                  <span class="tk-num-pill">攻${mySeat.range || 1}</span>
                </div>
              </div>

              <div class="tk-self-hp-line">${Art.renderGouyuHp(mySeat.hp, mySeat.maxHp, false, prevHp)}</div>

              ${
                gen
                  ? `
                    <div class="tk-self-skill-wrap ${this.selfSkillExpanded ? 'is-expanded' : ''}">
                      <button type="button" class="tk-self-skill-brief" id="tk-btn-toggle-self-skill" aria-expanded="${this.selfSkillExpanded ? 'true' : 'false'}">
                        ${Art.renderSkillIcon(mySeat.generalId, 'tk-skill-mini-ic')}
                        <span class="tk-self-skill-text">
                          <strong>【${UI.escapeHtml(gen.skill.name)}】</strong>${UI.escapeHtml(gen.skill.description)}
                        </span>
                        <em class="tk-skill-toggle-lbl">${this.selfSkillExpanded ? '收起 ▴' : '全文 ▾'}</em>
                      </button>
                      ${
                        this.selfSkillExpanded
                          ? `
                            <div class="tk-self-skill-full">
                              <div class="tk-self-skill-full-head">
                                ${Art.renderSkillIcon(mySeat.generalId, 'tk-skill-lg-ic')}
                                <div>
                                  <strong>【${UI.escapeHtml(gen.skill.name)}】</strong>
                                  <span>${UI.escapeHtml(gen.skill.timing)} · ${UI.escapeHtml(gen.skill.limit)}</span>
                                </div>
                              </div>
                              <p>${UI.escapeHtml(gen.skill.description)}</p>
                            </div>
                          `
                          : ''
                      }
                    </div>
                  `
                  : '<div class="tk-self-skill-brief is-placeholder">三选一登坛后亮明武将技</div>'
              }

              <div class="tk-self-status-line">
                ${tk.activeId === mySeat.playerId && tk.wine ? '<span class="tk-wine-pill">已蓄酒 · 下杀+1伤</span>' : ''}
                ${delayHtml ? `<span class="tk-self-delays">${delayHtml}</span>` : ''}
              </div>

              <!-- Self Carved Weapon Rack -->
              ${this.renderWeaponRack(mySeat, true)}
            </div>
          </div>
        </div>
      `;

      this.refs.selfPanel.querySelector('#tk-btn-self-inspect')?.addEventListener('click', () => {
        this.openInspectModal(state, tk, mySeat.playerId);
      });
      this.refs.selfPanel.querySelector('#tk-btn-toggle-self-skill')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selfSkillExpanded = !this.selfSkillExpanded;
        if (TKA) TKA.uiWoodClick();
        this.render(this.host.getState());
      });
      this.refs.selfPanel.querySelector('#tk-btn-toggle-role')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (self.role === 'lord') return;
        this.roleConcealed = !this.roleConcealed;
        if (TKA) TKA.uiWoodClick();
        else SFX.cardFlip();
        this.render(this.host.getState());
      });
      if (isVictimSelectable) {
        this.refs.selfPanel.querySelector('.tk-self-card')?.addEventListener('click', () => {
          this.handleSeatTargetClick(state, tk, mySeat.playerId);
        });
      }

      this.renderActionControls(state, tk, self, phase, targetCtx);
      this.renderHandCards(state, tk, self, phase);
    },

    renderActionControls(state, tk, self, phase, targetCtx) {
      const bar = this.refs.actionBar;
      const sub = this.refs.subpickerBar;
      const legal = self.legal || [];
      const isActor = tk.actorId === state.me?.id;

      sub.classList.add('hidden');
      sub.innerHTML = '';

      if (phase === 'PLAY' && isActor) {
        const selectedCard = (self.hand || []).find((c) => c.id === this.selectedCardId);
        const selDef = selectedCard ? this.cardDef(selectedCard.type) : null;
        let promptText = `出牌阶段（杀 ${tk.attackUsed}/${tk.attackLimit}）：点选亮牌出击，或结束出牌`;
        let primaryBtn = '';

        if (selectedCard && targetCtx.mode === 'direct') {
          promptText = `已选「${selDef.name}」：${selDef.description}`;
          primaryBtn = `<button type="button" class="tk-btn tk-btn-cinnabar" id="tk-btn-play-direct" ${this.isBusy ? 'disabled' : ''}>打出「${UI.escapeHtml(selDef.name)}」</button>`;
        } else if (selectedCard && targetCtx.mode === 'target') {
          promptText = `请点选桌上金红高亮的武将立绘，或下方快捷目标施放「${selDef.name}」`;
        } else if (selectedCard && targetCtx.mode === 'zone') {
          promptText = this.selectedTargetId
            ? `请为「${this.shortName(state, tk, this.selectedTargetId)}」择定「${selDef.name}」作用牌区：`
            : `请先点选「${selDef.name}」的合法目标：`;
        } else if (selectedCard && targetCtx.mode === 'borrow_target') {
          promptText = '假令·借刀（其一）：点选一名持有武器的目标武将';
        } else if (selectedCard && targetCtx.mode === 'borrow_victim') {
          promptText = `假令·借刀（其二）：指定「${this.shortName(state, tk, this.selectedTargetId)}」出杀攻击的对象`;
        }

        bar.innerHTML = `
          <div class="tk-action-copy">${UI.escapeHtml(promptText)}</div>
          <div class="tk-action-btns">
            ${primaryBtn}
            ${
              this.selectedCardId
                ? '<button type="button" class="tk-btn tk-btn-wood" id="tk-btn-cancel-sel">取消选牌</button>'
                : ''
            }
            <button type="button" class="tk-btn tk-btn-bronze" id="tk-btn-end-play" ${this.isBusy ? 'disabled' : ''}>结束出牌</button>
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

        if (
          selectedCard &&
          (targetCtx.mode === 'target' ||
            targetCtx.mode === 'borrow_target' ||
            (targetCtx.mode === 'zone' && !this.selectedTargetId))
        ) {
          sub.classList.remove('hidden');
          sub.innerHTML = `
            <span class="tk-sub-label">点选目标：</span>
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
            <span class="tk-sub-label">${UI.escapeHtml(this.shortName(state, tk, this.selectedTargetId))} · 选定牌区：</span>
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
            <button type="button" class="tk-sub-chip is-back" id="tk-sub-retarget">重选对象</button>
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

      if (phase === 'DISCARD' && isActor && self.discardCount > 0) {
        const ready = this.discardIds.size === self.discardCount && !this.isBusy;
        bar.innerHTML = `
          <div class="tk-action-copy is-warn">弃牌阶段：请择选 <strong>${self.discardCount}</strong> 张手牌弃置（已选 ${this.discardIds.size}/${self.discardCount}）</div>
          <div class="tk-action-btns">
            <button type="button" class="tk-btn tk-btn-cinnabar" id="tk-btn-confirm-discard" ${ready ? '' : 'disabled'}>确认弃牌</button>
          </div>
        `;
        bar.querySelector('#tk-btn-confirm-discard')?.addEventListener('click', () => {
          this.submitAction('discard', { cardIds: [...this.discardIds] });
        });
        return;
      }

      if (phase === 'RESPOND' && isActor) {
        const reason = tk.prompt?.reason;
        if (reason === 'flood') {
          const shedOpts = legal.filter((o) => o.action === 'shed_equipment');
          const mySeat = this.findSeat(tk, state.me?.id);
          bar.innerHTML = `
            <div class="tk-action-copy is-warn">决堤·水淹：弃置一件装备抵御，或承受 1 点伤害</div>
            <div class="tk-action-btns">
              ${shedOpts
                .map((o) => {
                  const eqCard = mySeat?.equipment?.[o.zone];
                  const eqName = eqCard ? this.cardDef(eqCard.type).name : SLOT_NAMES[o.zone];
                  return `<button type="button" class="tk-btn tk-btn-bronze" data-shed-zone="${o.zone}" ${this.isBusy ? 'disabled' : ''}>弃「${UI.escapeHtml(eqName)}」</button>`;
                })
                .join('')}
              <button type="button" class="tk-btn tk-btn-cinnabar" id="tk-btn-resp-pass" ${this.isBusy ? 'disabled' : ''}>放弃（受 1 点伤）</button>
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
        const passLabel = reason === 'borrow' ? '放弃（交出兵器）' : '放弃响应（受伤害）';
        const msg =
          reason === 'borrow'
            ? `假令·借刀：请出「杀」攻击 ${this.shortName(state, tk, tk.prompt?.targetId)}，否则交出兵器`
            : reason === 'duel'
              ? '阵前·决斗：请打出「杀」应战！'
              : reason === 'arrows'
                ? '覆羽·万箭：请打出「闪」抵挡箭雨！'
                : `遭到 ${this.shortName(state, tk, tk.prompt?.sourceId)} 出「杀」！请打出「闪」避让`;

        bar.innerHTML = `
          <div class="tk-action-copy is-warn">${UI.escapeHtml(msg)}</div>
          <div class="tk-action-btns">
            ${
              firstResp
                ? `<button type="button" class="tk-btn tk-btn-bronze" id="tk-btn-resp-quick" ${this.isBusy ? 'disabled' : ''}>打出「${needName}」</button>`
                : `<span class="tk-no-card-note">手牌中无可用「${needName}」</span>`
            }
            <button type="button" class="tk-btn tk-btn-cinnabar" id="tk-btn-resp-pass" ${this.isBusy ? 'disabled' : ''}>${passLabel}</button>
          </div>
        `;
        bar.querySelector('#tk-btn-resp-quick')?.addEventListener('click', () => {
          if (firstResp) this.submitAction('respond', { cardId: firstResp.cardId });
        });
        bar.querySelector('#tk-btn-resp-pass')?.addEventListener('click', () => this.submitAction('pass', {}));
        return;
      }

      bar.innerHTML = `
        <div class="tk-action-copy">
          ${
            phase === 'GAME_OVER'
              ? '战局已定，请在结算卷宗中查阅胜负。'
              : phase === 'DYING'
                ? '濒死求桃进行中，请留意军令求救提示…'
                : phase === 'COUNTER'
                  ? '无懈可击窗口开启中，请在案几中央表态…'
                  : `静候 ${UI.escapeHtml(this.shortName(state, tk, tk.actorId || tk.activeId))} 行动…`
          }
        </div>
      `;
    },

    // ==================== PHYSICAL XUAN-PAPER GILDED HAND CARDS ====================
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
        this.refs.handTray.innerHTML = '<div class="tk-hand-empty">囊中暂无手牌</div>';
        return;
      }

      const n = hand.length;
      const mid = (n - 1) / 2;
      const maxSpanDeg = Math.min(22, n * 3.1);
      const stepDeg = n > 1 ? maxSpanDeg / (n - 1) : 0;
      // Adaptive centered spread: generous breathing room for 1..5 cards, smooth overlap for dense 6..12+ hands
      const fanOverlapPx = n <= 4 ? 8 : n <= 6 ? -8 : -Math.min(38, 8 + (n - 6) * 6);

      this.refs.handTray.className = `tk-hand-tray ${isMobile ? 'is-mobile-swipe' : 'is-fan-spread'}`;
      this.refs.handTray.style.setProperty('--fan-overlap', `${fanOverlapPx}px`);
      this.refs.handTray.innerHTML = hand
        .map((card, idx) => {
          const def = this.cardDef(card.type);
          const red = Art.isRedSuit(card.suit);
          const canClick = isDiscard || playableIds.has(card.id);
          const isSelected = isDiscard
            ? this.discardIds.has(card.id)
            : this.selectedCardId === card.id;
          const rot = isMobile ? 0 : (idx - mid) * stepDeg;
          const arcY = isMobile ? 0 : Math.pow(Math.abs(idx - mid), 1.25) * Math.min(5.2, 18 / Math.max(1, n));
          const fanStyle = isMobile
            ? ''
            : `style="--fan-rot:${rot.toFixed(2)}deg;--fan-y:${arcY.toFixed(1)}px;z-index:${isSelected ? 40 : idx + 2}"`;
          const kindCls = `is-kind-${def.kind || 'basic'}`;
          const subTag = def.range
            ? `距${def.range}`
            : def.slot === 'armor'
              ? '防具'
              : def.slot === 'offHorse'
                ? '-1马'
                : def.slot === 'defHorse'
                  ? '+1马'
                  : def.kind === 'delay'
                    ? '延时'
                    : def.kind === 'trick'
                      ? '锦囊'
                      : '基本';

          const cardLabel = String(def.name || '').replace(/\s*·\s*/g, '·');
          const isLongName = cardLabel.length >= 4;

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
              <span class="tk-card-inner-frame" aria-hidden="true"></span>
              <div class="tk-card-corner ${red ? 'is-red' : ''}">
                <span class="tk-card-rank">${Art.formatRank(card.rank)}</span>
                ${Art.renderSuitSvg(card.suit, 'tk-corner-suit')}
              </div>
              <span class="tk-card-kind-chip">${subTag}</span>
              <div class="tk-card-art-frame">${Art.renderCardArt(card.type, 'tk-card-art-media')}</div>
              <div class="tk-card-name-plaque">
                <span class="tk-card-name ${isLongName ? 'is-long-name' : ''}">${UI.escapeHtml(cardLabel)}</span>
              </div>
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
            if (TKA) TKA.uiWoodClick();
            else SFX.voteCast();
            this.render(this.host.getState());
            return;
          }

          if (!playableIds.has(cid)) return;

          if (phase === 'RESPOND' || phase === 'COUNTER' || phase === 'DYING') {
            this.submitAction('respond', { cardId: cid });
            return;
          }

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
            if (TKA) TKA.uiWoodClick();
            else SFX.voteCast();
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
        if (TKA) TKA.uiWoodClick();
        else SFX.voteCast();
        this.render(this.host.getState());
      } else if (ctx.mode === 'borrow_victim' && ctx.validVictimIds.has(seatId)) {
        this.submitAction('play_card', {
          cardId: this.selectedCardId,
          targetId: this.selectedTargetId,
          victimId: seatId
        });
      }
    },

    // ==================== FULL-SCREEN DYING RESCUE OVERLAY (濒死红边脉冲 + 求桃倒计时) ====================
    renderDyingOverlay(state, tk, self, phase) {
      const overlay = this.refs.dyingOverlay;
      if (phase !== 'DYING') {
        overlay.classList.add('hidden');
        overlay.innerHTML = '';
        return;
      }
      // Clear lingering attack arrows so dying overlay & HP badge stay unobstructed
      if (this.refs?.arrowLayer) this.refs.arrowLayer.innerHTML = '';

      const dyingId = tk.prompt?.targetId;
      const dyingSeat = this.findSeat(tk, dyingId);
      const fst = (dyingSeat?.generalId && Art.GENERAL_STYLE[dyingSeat.generalId]) || { factionKey: 'none' };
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
        <div class="tk-dying-pulse-border" aria-hidden="true"></div>
        <div class="tk-dying-banner">
          <div class="tk-dying-top-seal">
            <span class="tk-dying-kicker">危在旦夕 · 濒死求桃</span>
            <span class="tk-dying-clock" id="tk-dying-sec">${remSec}s</span>
          </div>
          <div class="tk-dying-main">
            <div class="tk-dying-port is-fac-${fst.factionKey}">${Art.renderGeneralPortrait(dyingSeat?.generalId, 'tk-dying-port-media')}</div>
            <div class="tk-dying-copy">
              <strong>${UI.escapeHtml(this.displayName(state, tk, dyingId))} 濒死！</strong>
              <div class="tk-dying-hp">${Art.renderGouyuHp(dyingSeat?.hp ?? 0, dyingSeat?.maxHp ?? 4, false)}</div>
              <p>${
                isMyTurnToSave
                  ? isSelfDying
                    ? '你正身陷绝境！可打「桃」或饮「酒」自救，回复至 1 勾玉方可脱险。'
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
                      ? `<button type="button" class="tk-btn tk-btn-jade tk-btn-lg" id="tk-btn-dying-peach" ${this.isBusy ? 'disabled' : ''}>${Art.renderUiIcon('peach', 'tk-inline-svg')}<span>出「桃」救治（+1 勾玉）</span></button>`
                      : ''
                  }
                  ${
                    firstWine
                      ? `<button type="button" class="tk-btn tk-btn-bronze tk-btn-lg" id="tk-btn-dying-wine" ${this.isBusy ? 'disabled' : ''}>饮「酒」自救（+1 勾玉）</button>`
                      : ''
                  }
                  ${
                    !firstPeach && !firstWine
                      ? '<span class="tk-dying-none">你囊中暂未备有救命牌</span>'
                      : ''
                  }
                  <button type="button" class="tk-btn tk-btn-cinnabar tk-btn-lg" id="tk-btn-dying-pass" ${this.isBusy ? 'disabled' : ''}>放弃救助</button>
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

    // ==================== SELECT GENERAL (3-PICK-1 HALF-BODY PORTRAIT CARDS) ====================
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
            <span class="tk-gen-role-badge">
              ${Art.renderRoleToken(self.role, 'tk-modal-token-svg')}
              <span>你的身份：<b>${ROLE_NAMES[self.role] || ''}</b></span>
            </span>
            <h3>点将登坛 · 择一统军${isLord ? '（主公体力 +1）' : ''}</h3>
          </div>
          <div class="tk-gen-choices">
            ${candidates
              .map((gid) => {
                const g = this.generalById[gid] || {
                  id: gid,
                  name: gid,
                  hp: 4,
                  skill: { name: '武将技', timing: '', limit: '', description: '' }
                };
                const fst = Art.GENERAL_STYLE[gid] || { faction: '群', factionKey: 'qun' };
                const effHp = g.hp + (isLord ? 1 : 0);
                return `
                  <button type="button" class="tk-gen-choice-card is-fac-${fst.factionKey}" data-choose-gen="${gid}" ${this.isBusy ? 'disabled' : ''}>
                    <div class="tk-gen-choice-hero">
                      ${Art.renderGeneralPortrait(gid, 'tk-choice-port-media')}
                      <div class="tk-port-vignette"></div>
                      <span class="tk-fac-stamp is-fac-${fst.factionKey}">${fst.faction}</span>
                      <div class="tk-choice-hero-title">
                        <strong>${UI.escapeHtml(g.name)}</strong>
                        <div class="tk-choice-hp">${Art.renderGouyuHp(effHp, effHp, true)}</div>
                      </div>
                    </div>
                    <div class="tk-gen-choice-meta">
                      <div class="tk-gen-choice-skill">
                        <span class="tk-skill-pill">${Art.renderSkillIcon(gid, 'tk-skill-mini-ic')}${UI.escapeHtml(g.skill.name)}</span>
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
      const fst = (seat.generalId && Art.GENERAL_STYLE[seat.generalId]) || { faction: '将', factionKey: 'none' };
      const roleShown = seat.playerId === state.me?.id ? tk.self?.role : seat.role || 'hidden';

      const eqLines = ['weapon', 'armor', 'offHorse', 'defHorse']
        .map((slot) => {
          const c = seat.equipment?.[slot];
          if (!c) return '';
          const def = this.cardDef(c.type);
          return `
            <div class="tk-insp-line">
              <span class="tk-insp-thumb">${Art.renderCardArt(c.type, 'tk-insp-thumb-media')}</span>
              <div><strong>${SLOT_NAMES[slot]} · ${UI.escapeHtml(def.name)}</strong>（${SUIT_ZH[c.suit] || ''}${Art.formatRank(c.rank)}）：${UI.escapeHtml(def.description)}</div>
            </div>
          `;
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
        <div class="tk-inspect-box is-fac-${fst.factionKey}">
          <div class="tk-inspect-top">
            <div class="tk-inspect-port is-fac-${fst.factionKey}">${Art.renderGeneralPortrait(seat.generalId, 'tk-inspect-port-media')}</div>
            <div class="tk-inspect-head">
              <div class="tk-inspect-title">
                <span class="tk-fac-stamp is-fac-${fst.factionKey}">${fst.faction}</span>
                <strong>${UI.escapeHtml(gen ? gen.name : '未选将')}</strong>
                <span>${UI.escapeHtml(player?.nickname || '')}</span>
                ${Art.renderRoleToken(roleShown, 'tk-mini-token')}
              </div>
              <div class="tk-inspect-hp">${Art.renderGouyuHp(seat.hp, seat.maxHp, false)}</div>
              <div class="tk-inspect-stats">手牌 ${seat.handCount} 张 · 攻击范围 ${seat.range || 1}</div>
            </div>
          </div>
          ${
            gen
              ? `
                <div class="tk-inspect-skill">
                  <div class="tk-inspect-skill-head">
                    <span class="tk-skill-pill">${Art.renderSkillIcon(seat.generalId, 'tk-skill-mini-ic')}${UI.escapeHtml(gen.skill.name)}</span>
                    <span>${UI.escapeHtml(gen.skill.timing)} · ${UI.escapeHtml(gen.skill.limit)}</span>
                  </div>
                  <p>${UI.escapeHtml(gen.skill.description)}</p>
                </div>
              `
              : ''
          }
          ${eqLines || delayLines ? `<div class="tk-inspect-zones">${eqLines}${delayLines}</div>` : ''}
          <div class="tk-inspect-foot">
            <button type="button" class="tk-btn tk-btn-wood" data-close-inspect>收起将录</button>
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

    // ==================== GAME OVER STANDINGS (RESPECTS SERVER PRIVACY) ====================
    renderGameOverStandings(state) {
      const tk = state.threeKingdoms;
      const teamTitle =
        {
          court: '主忠方大胜 · 社稷安泰',
          rebels: '反贼方大胜 · 群雄并起',
          spy: '内奸独胜 · 坐收渔利'
        }[tk?.winnerTeam || state.winnerTeam] || '风云落幕';

      const self = tk?.self;
      const selfCopy =
        self && self.won !== null
          ? self.won
            ? `你的阵营（${ROLE_NAMES[self.role] || ''}）赢得本局大胜！`
            : `你的阵营（${ROLE_NAMES[self.role] || ''}）本局惜败。`
          : '第 ' + state.roundNumber + ' 局战罢';

      const rowsHtml = `
        <div class="tk-go-wrap">
          <div class="tk-go-list">
            ${(tk?.seats || [])
              .map((seat) => {
                const player = this.findPlayer(state, seat.playerId);
                const gen = seat.generalId ? this.generalById[seat.generalId] : null;
                const fst = (seat.generalId && Art.GENERAL_STYLE[seat.generalId]) || { factionKey: 'none' };
                const isMe = seat.playerId === state.me?.id;
                const knownRole = seat.role || (isMe ? self?.role : null);
                const roleTag = knownRole ? ROLE_NAMES[knownRole] : '存活未亮明';
                return `
                  <div class="tk-go-row ${seat.alive ? 'is-alive' : 'is-dead'} ${isMe ? 'is-me' : ''} is-fac-${fst.factionKey}">
                    <span class="tk-go-port">${Art.renderGeneralPortrait(seat.generalId, 'tk-go-port-media')}</span>
                    <span class="tk-go-seal">${Art.renderRoleToken(knownRole || 'hidden', 'tk-go-token-svg')}</span>
                    <div class="tk-go-who">
                      <strong>${UI.escapeHtml(gen ? gen.name : '未选将')}</strong>
                      <span>${UI.escapeHtml(player?.nickname || '')}${isMe ? '（你）' : ''}</span>
                    </div>
                    <span class="tk-go-role">${roleTag}</span>
                    <span class="tk-go-status">${seat.alive ? `存活 · ${seat.hp}/${seat.maxHp}勾玉` : '阵亡'}</span>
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
