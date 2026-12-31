(() => {
  const UI = window.PlatformUI;
  const SFX = window.PlatformSFX;
  const Art = window.BanquetBellArt;

  const DIFF_LABELS = {
    easy: '简单电脑',
    normal: '普通电脑',
    hard: '困难电脑'
  };

  // Ergonomic seat coordinates (% inside .bb-long-table) for opponents (self is always at bottom center!)
  function getOpponentCoords(count, isMobile) {
    if (count <= 1) {
      return [{ x: 50, y: isMobile ? 18 : 19 }];
    }
    if (count === 2) {
      return [
        { x: isMobile ? 28 : 26, y: isMobile ? 19 : 20 },
        { x: isMobile ? 72 : 74, y: isMobile ? 19 : 20 }
      ];
    }
    if (count === 3) {
      // Classic 4-player Banquet Table: West / North / East + Self at South
      return [
        { x: isMobile ? 21 : 17, y: 50 },
        { x: 50, y: isMobile ? 17 : 18 },
        { x: isMobile ? 79 : 83, y: 50 }
      ];
    }
    if (count === 4) {
      return [
        { x: isMobile ? 20 : 16, y: 52 },
        { x: isMobile ? 31 : 30, y: isMobile ? 17 : 18 },
        { x: isMobile ? 69 : 70, y: isMobile ? 17 : 18 },
        { x: isMobile ? 80 : 84, y: 52 }
      ];
    }
    // 5 opponents (6-player full room)
    return [
      { x: isMobile ? 19 : 15, y: 58 },
      { x: isMobile ? 24 : 23, y: isMobile ? 18 : 19 },
      { x: 50, y: isMobile ? 15 : 16 },
      { x: isMobile ? 76 : 77, y: isMobile ? 18 : 19 },
      { x: isMobile ? 81 : 85, y: 58 }
    ];
  }

  window.GameClients = window.GameClients || {};

  window.GameClients.banquet_bell = {
    id: 'banquet_bell',
    guideTabLabel: '🔔 果实图鉴',
    phrases: [
      { label: '🔔 刚才手慢了一拍！', text: '刚才手慢了一拍！' },
      { label: '👀 大家数清楚了吗？', text: '大家数清楚了吗？' },
      { label: '😱 差一点就拍错了！', text: '差一点就拍错了！' },
      { label: '⚡ 看我神速拍铃！', text: '看我神速拍铃！' }
    ],

    init(host) {
      this.host = host;
      this.flightTimers = window.PlatformUI.createEffectTimers();
      this.root = document.getElementById('banquet-game-root');
      this.gameAliveBadge = document.getElementById('game-alive-badge');
      this.topCountdownPill = document.getElementById('top-countdown-pill');
      this.cardGuideList = document.getElementById('card-guide-list');

      this.guideRendered = false;
      this.shellMounted = false;
      this.refs = null;
      this.lastKnownTopCards = new Map(); // playerId -> FruitCard snapshot (for post-resolution 5-fruit replay ONLY!)
      this.replayState = null; // { flipId, matchedFruits, matchedPlayerIds, cardsByPlayer, untilTs }
      this.replayTimer = null;
      this.bannerTimer = null;
      this.bellAnimTimer = null;
      this.shakingSeatId = null;
      this.shakeSeatTimer = null;
      this.lastFlippedCardId = null;
      this.justFlippedPlayerId = null;
      this.visible = false;

      this.handleKeyDown = (e) => {
        if (!this.visible) return;
        if (e.code !== 'Space' || e.repeat) return;
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const st = this.host?.getState?.();
        if (!st || st.gameType !== 'banquet_bell' || st.status !== 'playing') return;
        e.preventDefault();
        this.triggerSlapBell();
      };
      window.addEventListener('keydown', this.handleKeyDown);
    },

    setVisible(visible) {
      this.visible = Boolean(visible);
      if (this.root) this.root.classList.toggle('hidden', !visible);
      if (!visible) {
        this.hideOverlays();
      } else if (this.topCountdownPill) {
        this.topCountdownPill.classList.add('hidden');
      }
    },

    hideOverlays() {
      this.flightTimers.clear();
      clearTimeout(this.shakeSeatTimer);
      this.shakingSeatId = null;
      this.root?.querySelector('#bb-result-banner')?.classList.add('hidden');
      this.root?.querySelector('#bb-fx-layer')?.replaceChildren();
      if (this.replayTimer) {
        clearTimeout(this.replayTimer);
        this.replayTimer = null;
      }
      if (this.bannerTimer) {
        clearTimeout(this.bannerTimer);
        this.bannerTimer = null;
      }
      if (this.bellAnimTimer) {
        clearTimeout(this.bellAnimTimer);
        this.bellAnimTimer = null;
      }
      this.replayState = null;
    },

    resetRoomTracking() {
      this.hideOverlays();
      this.shellMounted = false;
      this.refs = null;
      this.lastKnownTopCards.clear();
      this.lastFlippedCardId = null;
      this.justFlippedPlayerId = null;
      this.shakingSeatId = null;
    },

    renderGuide() {
      if (!this.cardGuideList) return;
      if (this.guideRendered && this.cardGuideList.dataset.game === 'banquet_bell') return;
      this.cardGuideList.dataset.game = 'banquet_bell';
      this.guideRendered = true;

      const list = Object.values(Art.FRUITS);
      this.cardGuideList.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:8px;padding:4px;">
          <div style="padding:8px 10px;border-radius:10px;background:rgba(250,204,21,0.12);border:1px solid #d8a94b;font-size:12px;color:#fef3c7;line-height:1.45;">
            <strong>🔔 抢铃铁律：</strong>场上所有玩家翻开的最顶层牌中，<strong>任一种果实合计恰好 5 个</strong>即可立即拍铃（或按空格键）！系统不会在凑齐瞬间提示，全凭眼力与手速。
          </div>
          ${list
            .map(
              (f) => `
            <div style="display:flex;align-items:center;gap:10px;padding:8px;border-radius:10px;background:#fbf3df;color:#23160c;border:2px solid ${f.border};">
              <div style="width:42px;height:42px;flex-shrink:0;">${f.svg}</div>
              <div>
                <div style="font-weight:900;font-size:14px;color:${f.accent};">${f.name}</div>
                <div style="font-size:12px;color:#4e351e;">${f.desc}</div>
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    },

    // ==================== INSTANT TACTILE ACTIONS ====================

    async triggerFlipCard() {
      const state = this.host?.getState?.();
      if (!state || state.gameType !== 'banquet_bell' || state.status !== 'playing') return;
      const bb = state.banquetBell;
      if (!bb || state.currentPlayerId !== state.me?.id) return;

      const btn = this.root?.querySelector('#btn-bb-flip');
      if (btn) {
        btn.classList.add('is-pressed');
        setTimeout(() => btn.classList.remove('is-pressed'), 160);
      }
      // Instant tactile feedback before server returns
      SFX.cardFlipCrisp?.();

      const payload = bb.flipId ? { flipId: bb.flipId } : {};
      const res = await this.host.emitAsync('flipCard', payload);
      if (!res.ok) {
        UI.showToast(res.error || '当前无法翻牌', 'warn', 1800);
      }
    },

    async triggerSlapBell() {
      const state = this.host?.getState?.();
      if (!state || state.gameType !== 'banquet_bell' || state.status !== 'playing') return;
      const me = state.me;
      const bb = state.banquetBell;
      if (!me || me.spectator || !me.alive) return;

      // Instant tactile visual feedback BEFORE waiting for server ack!
      const bellBtn = this.root?.querySelector('#btn-bb-slap-bell');
      const pedestal = this.root?.querySelector('.bb-bell-pedestal');
      if (bellBtn) {
        bellBtn.classList.add('is-pressed');
        setTimeout(() => bellBtn.classList.remove('is-pressed'), 150);
      }
      if (pedestal) {
        pedestal.classList.add('is-local-tap');
        setTimeout(() => pedestal.classList.remove('is-local-tap'), 150);
      }

      if (!bb?.flipId) {
        SFX.bellDull?.();
        UI.showToast('桌上还没翻开任何牌呢！', 'warn', 1600);
        return;
      }

      const res = await this.host.emitAsync('slapBell', { flipId: bb.flipId });
      if (!res.ok && res.error) {
        UI.showToast(res.error, 'warn', 1600);
      }
    },

    // ==================== SOCKET EVENTS (CONTRACT SECTION 4.5) ====================

    onSocketEvent(eventName, payload) {
      if (!payload) return;

      if (eventName === 'cardFlipped') {
        // Clear any old post-resolution replay as soon as a new card flips
        if (this.replayState && this.replayState.flipId !== payload.flipId) {
          this.replayState = null;
        }
        this.lastFlippedCardId = payload.card?.id || null;
        this.justFlippedPlayerId = payload.playerId;
        if (payload.card) {
          this.lastKnownTopCards.set(payload.playerId, payload.card);
        }
        SFX.cardFlipCrisp?.();
        this.animateFlipArc(payload.playerId);
      } else if (eventName === 'bellResult') {
        this.handleBellResultFx(payload);
      } else if (eventName === 'playerEliminated') {
        const st = this.host?.getState?.();
        const p = st?.players?.find((x) => x.id === payload.playerId);
        SFX.bellDull?.();
        if (p) UI.showToast(`💀 ${p.nickname} 两堆牌耗尽，已出局！`, 'danger', 2800);
      } else if (eventName === 'gameOver') {
        SFX.crowdCheer?.();
        const hub = this.root?.querySelector('#bb-center-bell');
        hub?.classList.add('is-victory');
      }
    },

    getCenterRelative(el) {
      const stage = this.root?.querySelector('#bb-fx-layer');
      if (!stage || !el) return null;
      const sr = stage.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      return {
        x: er.left - sr.left + er.width / 2,
        y: er.top - sr.top + er.height / 2
      };
    },

    spawnFlyingCard(fromEl, toEl, opts = {}) {
      const layer = this.root?.querySelector('#bb-fx-layer');
      const from = this.getCenterRelative(fromEl);
      const to = this.getCenterRelative(toEl);
      if (!layer || !from || !to) return;

      const card = document.createElement('div');
      card.className = `bb-flying-card${opts.isPenalty ? ' is-penalty' : ''}`;
      card.style.left = `${from.x}px`;
      card.style.top = `${from.y}px`;
      card.style.transform = `translate3d(0,0,0) scale(${opts.startScale || 0.9}) rotate(${opts.startRot || 0}deg)`;
      layer.appendChild(card);

      requestAnimationFrame(() => {
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        card.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${opts.endScale || 0.85}) rotate(${opts.endRot || 14}deg)`;
        card.style.opacity = '0.15';
      });

      setTimeout(() => card.remove(), 420);
    },

    animateFlipArc(playerId) {
      const seat = this.root?.querySelector(`.bb-seat[data-player-id="${playerId}"]`);
      if (!seat) return;
      const deckEl = seat.querySelector('.bb-deck-slot');
      const discardEl = seat.querySelector('.bb-discard-slot');
      this.spawnFlyingCard(deckEl, discardEl, { startRot: -12, endRot: 6, startScale: 1, endScale: 1.05 });
    },

    animateSlappingHand(playerId) {
      const hand = this.root?.querySelector('#bb-slap-hand');
      const bell = this.root?.querySelector('#bb-center-bell');
      const seat = this.root?.querySelector(`.bb-seat[data-player-id="${playerId}"]`);
      if (!hand || !bell) return;

      let dx = 0;
      let dy = 90;
      if (seat) {
        const sp = this.getCenterRelative(seat);
        const bp = this.getCenterRelative(bell);
        if (sp && bp) {
          dx = Math.max(-140, Math.min(140, (sp.x - bp.x) * 0.72));
          dy = Math.max(-120, Math.min(120, (sp.y - bp.y) * 0.72));
        }
      }
      hand.style.setProperty('--hand-dx', `${dx.toFixed(0)}px`);
      hand.style.setProperty('--hand-dy', `${dy.toFixed(0)}px`);
      hand.classList.remove('is-slapping');
      void hand.offsetWidth;
      hand.classList.add('is-slapping');
    },

    showResultBanner(html, isWrong = false, durationMs = 2400) {
      const banner = this.root?.querySelector('#bb-result-banner');
      if (!banner) return;
      if (this.bannerTimer) clearTimeout(this.bannerTimer);
      banner.innerHTML = html;
      banner.classList.toggle('is-wrong', isWrong);
      banner.classList.remove('hidden');
      this.bannerTimer = setTimeout(() => {
        banner.classList.add('hidden');
        this.bannerTimer = null;
      }, durationMs);
    },

    handleBellResultFx(res) {
      const state = this.host?.getState?.();
      const slapper = state?.players?.find((p) => p.id === res.playerId);
      const slapperName = slapper ? slapper.nickname : '玩家';
      const hub = this.root?.querySelector('#bb-center-bell');

      // 1. Hand slaps inward + subtle whole-table shake
      this.animateSlappingHand(res.playerId);
      if (this.root) {
        this.root.classList.remove('is-table-shake');
        void this.root.offsetWidth;
        this.root.classList.add('is-table-shake');
      }

      if (hub) {
        hub.classList.remove('is-ring-correct', 'is-ring-wrong');
        void hub.offsetWidth;
        hub.classList.add(res.correct ? 'is-ring-correct' : 'is-ring-wrong');
        if (this.bellAnimTimer) clearTimeout(this.bellAnimTimer);
        this.bellAnimTimer = setTimeout(() => {
          hub.classList.remove('is-ring-correct', 'is-ring-wrong');
        }, 950);
      }

      // 2. Correct slap vs Wrong slap
      if (res.correct) {
        SFX.bellCorrect?.();

        // Snapshot contributing 5-fruit cards for post-resolution replay highlight (ONLY AFTER settlement!)
        const cardsByPlayer = {};
        for (const pid of res.matchedPlayerIds || []) {
          const snap = this.lastKnownTopCards.get(pid);
          if (snap) cardsByPlayer[pid] = snap;
        }
        this.replayState = {
          flipId: res.flipId,
          matchedFruits: res.matchedFruits || [],
          matchedPlayerIds: res.matchedPlayerIds || [],
          cardsByPlayer,
          untilTs: Date.now() + 2100
        };
        if (this.replayTimer) clearTimeout(this.replayTimer);
        this.replayTimer = setTimeout(() => {
          this.replayState = null;
          const st = this.host?.getState?.();
          if (st && st.gameType === 'banquet_bell') this.render(st);
        }, 2150);

        // Fly all discard piles into winner's deck!
        const winnerDeck = this.root?.querySelector(`.bb-seat[data-player-id="${res.winnerId}"] .bb-deck-slot`);
        if (winnerDeck) {
          const allDiscards = this.root.querySelectorAll('.bb-seat .bb-discard-slot');
          allDiscards.forEach((discEl, i) => {
            if (!discEl.querySelector('.bb-face-card')) return;
            this.flightTimers.after(() => {
              this.spawnFlyingCard(discEl, winnerDeck, { startRot: -6, endRot: 18 });
            }, 260 + i * 90);
          });
        }

        const fruitIcons = (res.matchedFruits || [])
          .map((fid) => {
            const f = Art.FRUITS[fid];
            return f ? `<span class="bb-result-fruit-mini">${f.svg}</span><strong>5个${f.name}</strong>` : '';
          })
          .join(' + ');
        this.showResultBanner(
          `🔔 ${UI.escapeHtml(slapperName)} 拍铃成功！复盘：${fruitIcons || '凑齐5果'} · 收走 ${res.collectedCount} 张牌！`,
          false,
          2600
        );
      } else {
        SFX.bellDull?.();
        this.shakingSeatId = res.playerId;
        if (this.shakeSeatTimer) clearTimeout(this.shakeSeatTimer);
        this.shakeSeatTimer = setTimeout(() => {
          this.shakingSeatId = null;
        }, 520);
        const slapperSeat = this.root?.querySelector(`.bb-seat[data-player-id="${res.playerId}"]`);
        if (slapperSeat) {
          slapperSeat.classList.remove('is-seat-shake');
          void slapperSeat.offsetWidth;
          slapperSeat.classList.add('is-seat-shake');
        }

        // Fly penalty cards one by one from slapper's deck to each recipient
        const fromDeck = slapperSeat?.querySelector('.bb-deck-slot');
        const penalties = res.penalties || [];
        penalties.forEach((pen, idx) => {
          const toDeck = this.root?.querySelector(`.bb-seat[data-player-id="${pen.toPlayerId}"] .bb-deck-slot`);
          this.flightTimers.after(() => {
            SFX.penaltyFly?.();
            if (fromDeck && toDeck) {
              this.spawnFlyingCard(fromDeck, toDeck, { isPenalty: true, startRot: 8, endRot: -14 });
            }
          }, idx * 140);
        });

        const reasonTxt = res.reason === 'early' ? '抢拍过快（<100ms）' : '场上未凑齐 5 个相同果实';
        this.showResultBanner(
          `❌ ${UI.escapeHtml(slapperName)} 拍错了（${reasonTxt}）！向其余玩家各罚 1 张（共 ${penalties.length} 张）`,
          true,
          2400
        );
      }
    },

    mountShell() {
      if (!this.root || this.shellMounted) return;
      this.shellMounted = true;
      const ico = (name) => (window.PlatformIcons?.inline ? window.PlatformIcons.inline(name) : '');
      this.root.innerHTML = `
        <div class="bb-status-bar">
          <div id="bb-status-main" class="bb-status-main">${ico('bell')}准备中...</div>
          <div class="bb-status-right">
            <span id="bb-diff-pill" class="bb-diff-pill">${ico('bot')}普通电脑</span>
            <button id="btn-bb-end-game" type="button" class="btn btn-danger btn-xs hidden">${ico('flag')}提前结算</button>
          </div>
        </div>

        <div class="bb-table-stage">
          <div class="bb-long-table">
            <div class="bb-table-runner"></div>
            <div class="bb-candle-glow tl"></div>
            <div class="bb-candle-glow tr"></div>
            <div class="bb-candle-glow bl"></div>
            <div class="bb-candle-glow br"></div>

            <!-- Center Golden Bell (Persistent DOM so rock/burst animations never reset on room_state!) -->
            <div id="bb-center-bell" class="bb-center-bell-hub">
              <div class="bb-golden-burst"></div>
              <div class="bb-dull-ring"></div>
              <button id="btn-bb-center-bell" type="button" class="bb-bell-pedestal" data-bb-slap="1" title="拍铃！（快捷键：空格键）">
                <div class="bb-bell-svg-wrap">${Art.GOLDEN_BELL_SVG}</div>
              </button>
              <div id="bb-slap-hand" class="bb-slap-hand" aria-hidden="true">✋</div>
            </div>

            <!-- Seats Layer -->
            <div id="bb-seats-layer" class="bb-seats-layer"></div>

            <!-- Post-Resolution Banner (NEVER shows before settlement!) -->
            <div id="bb-result-banner" class="bb-result-banner hidden"></div>

            <!-- Persistent Flying Cards FX Layer -->
            <div id="bb-fx-layer" class="bb-fx-layer"></div>
          </div>
        </div>

        <!-- Bottom Ergonomic Thumb Control Dock -->
        <div class="bb-control-dock">
          <div class="bb-flip-zone">
            <button id="btn-bb-flip" type="button" class="bb-flip-btn" disabled>🃏 翻一张牌</button>
            <div class="bb-flip-tip">
              轮到你时点击左侧按钮或自己暗牌堆翻牌；<br/>
              任意时刻数到 <strong>5 个相同果实</strong>立即拍右侧金铃（空格键）！
            </div>
          </div>

          <div class="bb-slap-zone">
            <button id="btn-bb-slap-bell" type="button" class="bb-big-bell-btn" data-bb-slap="1">
              <span class="bb-big-bell-icon">${Art.GOLDEN_BELL_SVG}</span>
              <span class="bb-big-bell-text">
                <strong>拍铃！</strong>
                <span>空格 Space</span>
              </span>
            </button>
          </div>
        </div>
      `;

      this.refs = {
        statusMain: this.root.querySelector('#bb-status-main'),
        diffPill: this.root.querySelector('#bb-diff-pill'),
        endGameBtn: this.root.querySelector('#btn-bb-end-game'),
        centerBell: this.root.querySelector('#bb-center-bell'),
        centerBellBtn: this.root.querySelector('#btn-bb-center-bell'),
        seatsLayer: this.root.querySelector('#bb-seats-layer'),
        flipBtn: this.root.querySelector('#btn-bb-flip'),
        slapBtn: this.root.querySelector('#btn-bb-slap-bell')
      };

      this.refs.flipBtn?.addEventListener('click', () => this.triggerFlipCard());
      this.refs.centerBellBtn?.addEventListener('click', () => this.triggerSlapBell());
      this.refs.slapBtn?.addEventListener('click', () => this.triggerSlapBell());
      this.refs.endGameBtn?.addEventListener('click', async () => {
        this.refs.endGameBtn.disabled = true;
        const res = await this.host.emitGameAction('end_game');
        if (!res.ok) {
          UI.showToast(res.error || '无法提前结算', 'danger');
          this.refs.endGameBtn.disabled = false;
        }
      });
    },

    // ==================== MAIN RENDERER ====================

    render(state) {
      if (!this.root || !state?.banquetBell) return;
      this.mountShell();
      const bb = state.banquetBell;
      const me = state.me;
      const isMobile = window.innerWidth <= 900;

      if (this.topCountdownPill) this.topCountdownPill.classList.add('hidden');
      this.renderGuide();

      const seated = (state.players || []).filter((p) => !p.spectator);
      const aliveCount = seated.filter((p) => p.alive).length;
      if (this.gameAliveBadge) {
        this.gameAliveBadge.textContent = `存活 ${aliveCount}/${seated.length}`;
      }

      // Sync latest visible top cards into snapshot map (never clears until next flip/collection)
      const pileByPlayer = new Map();
      for (const pile of bb.piles || []) {
        pileByPlayer.set(pile.playerId, pile);
        if (pile.topCard) {
          this.lastKnownTopCards.set(pile.playerId, pile.topCard);
        }
      }

      // Arrange seats relative to `me` (me at bottom center; opponents clockwise around top/sides)
      const meIdx = me ? seated.findIndex((p) => p.id === me.id) : -1;
      const orderedOpponents = [];
      if (meIdx !== -1) {
        for (let offset = 1; offset < seated.length; offset++) {
          orderedOpponents.push(seated[(meIdx + offset) % seated.length]);
        }
      } else {
        orderedOpponents.push(...seated);
      }
      const oppCoords = getOpponentCoords(orderedOpponents.length, isMobile);

      const seatItems = [];
      if (meIdx !== -1) {
        seatItems.push({ player: seated[meIdx], x: 50, y: isMobile ? 83 : 82, isMe: true });
      }
      orderedOpponents.forEach((p, idx) => {
        const pos = oppCoords[idx] || { x: 50, y: 20 };
        seatItems.push({ player: p, x: pos.x, y: pos.y, isMe: false });
      });

      const curTurnPlayer = seated.find((p) => p.id === state.currentPlayerId) || null;
      const myPile = me ? pileByPlayer.get(me.id) : null;
      const isMyTurn =
        state.status === 'playing' &&
        Boolean(me && !me.spectator && me.alive && state.currentPlayerId === me.id && (myPile?.deckCount || 0) > 0);
      const canSlap =
        state.status === 'playing' && Boolean(me && !me.spectator && me.alive);
      const isHost = Boolean(me?.isHost);
      const diffLabel = DIFF_LABELS[state.settings?.botDifficulty] || '普通电脑';

      const replayActive = this.replayState && Date.now() < this.replayState.untilTs ? this.replayState : null;

      // Render ONLY seats layer so persistent FX / bell animations / flying cards stay uninterrupted!
      const seatsHtml = seatItems
        .map(({ player, x, y, isMe }) => {
          const pile = pileByPlayer.get(player.id) || { deckCount: 0, discardCount: 0, topCard: null };
          const isTurn = state.status === 'playing' && state.currentPlayerId === player.id;
          const isEliminated = !player.alive && !player.spectator;
          const canClickDeck = isMe && isMyTurn;
          const isShaking = this.shakingSeatId === player.id;

          // Deck thickness layers (1..5 visual stacked edges)
          const layers = pile.deckCount > 0 ? Math.min(5, Math.max(1, Math.ceil(pile.deckCount / 4))) : 0;
          let deckInner = '<div class="bb-deck-empty">空牌堆</div>';
          if (pile.deckCount > 0) {
            let stackLayersHtml = '';
            for (let l = layers; l >= 1; l--) {
              stackLayersHtml += `<div class="bb-deck-layer" style="transform:translate(${l * 1.4}px, ${l * 1.8}px);"></div>`;
            }
            deckInner = `
              ${stackLayersHtml}
              <div class="bb-deck-top">
                <span class="bb-deck-top-crest">🔔</span>
                <span class="bb-deck-top-num">${pile.deckCount}</span>
              </div>
            `;
          }

          // Top card (or brief post-resolution replay snapshot of the 5 winning fruits!)
          let cardToShow = pile.topCard;
          let isHighlighted = false;
          if (replayActive && replayActive.matchedPlayerIds.includes(player.id)) {
            if (!cardToShow && replayActive.cardsByPlayer[player.id]) {
              cardToShow = replayActive.cardsByPlayer[player.id];
            }
            isHighlighted = Boolean(cardToShow);
          }
          const justFlipped =
            Boolean(cardToShow && this.justFlippedPlayerId === player.id && cardToShow.id === this.lastFlippedCardId);

          const discardHtml = cardToShow
            ? Art.renderFruitCardHtml(cardToShow, { highlighted: isHighlighted, justFlipped })
            : '<span style="font-size:10px;opacity:0.4;font-weight:700;">弃牌</span>';

          return `
            <div
              class="bb-seat${isTurn ? ' is-current-turn' : ''}${isMe ? ' is-me' : ''}${isEliminated ? ' is-eliminated' : ''}${isShaking ? ' is-seat-shake' : ''}"
              data-player-id="${player.id}"
              style="left:${x}%;top:${y}%;"
            >
              <div class="bb-seat-header">
                ${isTurn ? '<span class="bb-turn-arrow">▼ 翻牌</span>' : ''}
                <span class="bb-seat-identity">${UI.renderAvatar(player, { isMe, size: 'xs', prefix: 'bb' })} ${UI.escapeHtml(player.nickname)}${isMe ? '(我)' : ''}</span>
                <span class="bb-deck-count-badge">剩 ${pile.deckCount}</span>
              </div>
              <div class="bb-seat-piles">
                <div class="bb-deck-slot${canClickDeck ? ' is-clickable' : ''}" ${canClickDeck ? 'data-bb-flip-deck="1" title="点击翻开一张牌"' : ''}>
                  ${deckInner}
                </div>
                <div class="bb-discard-slot">
                  ${discardHtml}
                  ${pile.discardCount > 0 ? `<span class="bb-discard-count-tag">弃 ${pile.discardCount}</span>` : ''}
                </div>
                ${isEliminated ? '<div class="bb-out-stamp">出局</div>' : ''}
              </div>
            </div>
          `;
        })
        .join('');

      const ico = (name) => (window.PlatformIcons?.inline ? window.PlatformIcons.inline(name) : '');
      const statusText =
        state.status === 'finished'
          ? `${ico('trophy')}本局宴会抢铃已结算！`
          : isMyTurn
          ? `${ico('bell')}轮到你翻牌！点击牌堆或左下「翻牌」按钮（随时可拍铃 / 空格）`
          : curTurnPlayer
          ? `${ico('candle')}轮到 ${UI.escapeHtml(curTurnPlayer.nickname)} 翻牌 · 眼疾手快数清 5 个相同果实就拍铃！`
          : `${ico('candle')}场上暗牌已耗尽，等待拍铃或洗牌续局...`;

      if (this.refs) {
        this.refs.statusMain.innerHTML = statusText;
        this.refs.diffPill.innerHTML = `${ico('bot')}${UI.escapeHtml(diffLabel)}`;
        this.refs.endGameBtn.classList.toggle('hidden', !(isHost && state.status === 'playing'));
        this.refs.endGameBtn.disabled = false;
        this.refs.centerBell.classList.toggle('is-victory', state.status === 'finished');
        this.refs.centerBellBtn.disabled = !canSlap;
        this.refs.slapBtn.disabled = !canSlap;
        this.refs.flipBtn.disabled = !isMyTurn;
        this.refs.flipBtn.innerHTML = isMyTurn
          ? `${ico('cards')}翻一张牌`
          : curTurnPlayer
          ? `${ico('hourglass')}等 ${UI.escapeHtml(curTurnPlayer.nickname)}`
          : `${ico('cards')}等待中`;

        this.refs.seatsLayer.innerHTML = seatsHtml;
        this.refs.seatsLayer.querySelector('[data-bb-flip-deck="1"]')?.addEventListener('click', () => {
          this.triggerFlipCard();
        });
      }

      this.justFlippedPlayerId = null;
    },

    renderGameOverStandings(state) {
      const result = state.banquetBell?.result;
      const rankings = result?.rankings || [];
      const winner = state.players?.find((p) => p.id === (result?.winnerId || state.winnerId));
      const reasonMap = {
        all_cards: '独揽全部 56 张宴会果实牌，大获全胜！',
        last_player: '其余宾客全部出局，笑到最后！',
        host: '房主提前结束了宴会，按当前持牌总数结算！'
      };

      const rowsHtml = rankings
        .map(
          (r) => `
          <div class="standing-row${r.rank === 1 ? ' is-winner' : ''}">
            <span class="standing-rank">${r.rank === 1 ? '👑' : `#${r.rank}`}</span>
            <span class="standing-name">${UI.escapeHtml(r.nickname)}</span>
            <span class="standing-stat">暗牌 ${r.deckCount} · 弃牌 ${r.discardCount}</span>
            <span class="standing-score"><strong>共 ${r.totalCount} 张</strong></span>
          </div>
        `
        )
        .join('');

      return {
        avatar: winner?.avatar || '🔔',
        title: winner ? `${winner.nickname} 夺得宴会金铃！` : '宴会平局收官！',
        subtitle: reasonMap[result?.reason] || '本局宴会抢铃结算完成',
        rowsHtml
      };
    }
  };
})();
