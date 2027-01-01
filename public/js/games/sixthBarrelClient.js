(() => {
  const UI = window.PlatformUI;
  const SFX = window.PlatformSFX;
  const Art = window.SixthBarrelArt;

  const SERIES_LIMIT = 66;

  function fanPosition(index, count, prefix) {
    const mid = (count - 1) / 2;
    const offset = (index - mid) / Math.max(mid, 1);
    return `--${prefix}tilt:${(offset * 9).toFixed(2)}deg;--${prefix}drop:${(offset ** 2 * 10).toFixed(2)}%;`;
  }

  window.GameClients = window.GameClients || {};

  window.GameClients.sixth_barrel = {
    id: 'sixth_barrel',
    guideTabLabel: '罚分图鉴',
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

      this.clearPresentation();
    },

    clearPresentation() {
      this.landing = false;
      this.shownStandings = null;
      this.selectedCard = null;
      this.isSubmitting = false;
      this.isChoosingRow = false;
      this.frame = null;
      this.countdownInterval = null;
      this.deadlineAt = null;
      this.lastTickSec = null;
      this.cache = {};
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
      this.landing = false;
      this.refs?.fxLayer.replaceChildren();
      this.root?.querySelectorAll('.is-targeted,.is-landing,.is-hit,.is-flying,.is-flipping,.is-turning').forEach(el => {
        el.classList.remove('is-targeted', 'is-landing', 'is-hit', 'is-flying', 'is-flipping', 'is-turning');
      });
    },

    resetRoomTracking() {
      this.stopCountdown();
      this.hideOverlays();
      this.clearPresentation();
      this.shellMounted = false;
      this.refs = null;
      this.root?.replaceChildren();
    },

    // Never reset seat animations, scroll position or focus on progress-only updates.
    paint(part, key, draw) {
      if (this.cache[part] === key) return;
      this.refs[part].innerHTML = draw();
      this.cache[part] = key;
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
            <strong>第六桶</strong>
            每人 10 张牌，每轮秘密出 1 张同时亮牌，按数字<strong>从小到大</strong>接在「比它小且最接近」的排尾。
            放入<strong>第 6 张</strong>时吃掉前 5 张计罚分；若牌比四排尾牌都小，则自选一排吃下！<strong>罚分越低越稳赢</strong>。
          </div>
          ${samples
            .map(
              (s) => `
            <div class="sb-guide-item">
              <div class="sb-guide-mini">${Art.renderBarrelCardHtml(s.num, { size: 'xs' })}</div>
              <div class="sb-guide-info">
                <div class="sb-guide-title">${Art.wine} ${s.pts} 罚分 · ${Art.getPenaltyTier(s.pts).label}</div>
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
        <div class="sb-scene">
          <header class="sb-top-hud">
            <div class="sb-turn"><strong id="sb-deal-badge"></strong><small id="sb-mode-badge"></small></div>
            <div class="sb-call"><h2 id="sb-phase-banner"></h2><span id="sb-phase-detail"></span></div>
            <div class="sb-clock"><div id="sb-timer-box" class="hidden">${Art.glass}<b id="sb-timer-text"></b></div></div>
          </header>
          <section id="sb-players-strip" class="sb-players-strip" aria-label="座位、累计罚分与手牌数"></section>
          <div id="sb-cellar-stage">
            <section id="sb-racks-grid" class="sb-racks-grid" aria-label="四排酒桶架"></section>
            <section id="sb-deal-end-overlay" class="hidden" aria-label="本副结算"></section>
          </div>
          <div class="sb-table">
            <section id="sb-reveal-stage" class="hidden" aria-label="本轮揭晓"></section>
            <section id="sb-hand-dock" aria-label="我的手牌">
              <div id="sb-hand-fan" class="sb-hand-fan"></div>
              <div class="sb-hand-toolbar">
                <div class="sb-quick-emotes" aria-label="快捷表情">
                  ${['😂','😱','🛢️','👍'].map((icon,i)=>`<button type="button" data-sb-emote="${icon}" aria-label="${['大笑','惊恐','酒桶','赞'][i]}">${icon}</button>`).join('')}
                </div>
                <span id="sb-hand-status" aria-live="polite"></span>
                <button id="sb-btn-confirm" class="btn btn-primary" type="button" disabled>确认出牌</button>
              </div>
            </section>
          </div>
          <div id="sb-fx-layer" aria-hidden="true"></div>
        </div>`;
      this.refs = {};
      for (const el of this.root.querySelectorAll('[id^="sb-"]')) {
        const key = el.id.slice(3).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        this.refs[key] = el;
      }
      // Keep the selected button in place so two deliberate taps work on touch
      // devices as well as Enter/Space. Double-click must not send a third action.
      this.refs.handFan.addEventListener('click', e => {
        const btn = e.target.closest('[data-sb-card]');
        const st = this.host.getState();
        if (!btn || this.isSubmitting || st?.phase !== 'SELECT' || st.sixthBarrel.myCard != null) return;
        const n = Number(btn.dataset.sbCard);
        if (this.selectedCard === n) return this.submitSelectedCard();
        this.selectedCard = n;
        SFX.barrelSelect();
        this.renderHand(st);
      });
      this.refs.btnConfirm.addEventListener('click', () => this.submitSelectedCard());
      this.refs.racksGrid.addEventListener('click', e => {
        const btn = e.target.closest('[data-sb-choose-row]');
        if (btn) this.chooseRow(Number(btn.dataset.sbChooseRow));
      });
      this.root.querySelectorAll('[data-sb-emote]').forEach(btn => {
        btn.addEventListener('click', async () => {
          const res = await this.host.emitAsync('send_emote', { emoji: btn.dataset.sbEmote });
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
        SFX.barrelSubmit();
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
      this.refs.timerFill.style.transform = `scaleY(${pct / 100})`;
      this.refs.timerBase.style.transform = `scaleY(${1 - pct / 100})`;
      this.refs.timerBox.classList.toggle('is-urgent', isUrgent && remainSec > 0);

      if (phase === 'CHOOSE_ROW' && st.currentPlayerId === st.me?.id && remainSec > 0 && remainSec !== this.lastTickSec) {
        this.lastTickSec = remainSec;
        SFX.barrelTick();
      }
    },

    renderTopHud(state, seated) {
      const { sixthBarrel: sb, phase } = state;
      const series = state.settings?.mode === 'series';
      const { dealBadge, modeBadge, phaseBanner, phaseDetail, timerBox } = this.refs;
      this.gameAliveBadge.textContent = `${seated.length} 人局 · ${series ? '66 分连赛' : '单局'}`;
      dealBadge.textContent = `第 ${sb.turn} 轮`;
      modeBadge.textContent = series ? `第 ${sb.dealNumber} 副` : '共 10 轮';
      let title = '', detail = '';
      if (phase === 'SELECT') {
        title = '秘密出牌';
        detail = `已提交 ${sb.submittedCount}/${seated.length} 人`;
      } else if (phase === 'REVEAL') {
        title = '同时揭晓';
        detail = '按牌号从小到大入排';
      } else if (phase === 'CHOOSE_ROW') {
        const owner = seated.find(p => p.id === state.currentPlayerId);
        const mine = state.currentPlayerId === state.me.id;
        title = mine ? '请选择一排' : `${owner?.nickname || '玩家'}正在选排`;
        detail = mine ? '收走整排，计入罚分' : '';
      } else if (phase === 'RESOLVE') {
        const move = sb.placements.at(-1);
        title = move.taken.length ? (move.kind === 'sixth' ? '第六桶！' : '收走整排') : '酒桶入架';
        const who = seated.find(p => p.id === move.playerId)?.nickname;
        detail = `${who} · ${move.card} 号 → 第 ${move.rowIndex + 1} 排${move.points ? `  +${move.points} 分` : ''}`;
      } else {
        title = phase === 'DEAL_END' ? `第 ${sb.dealNumber} 副结算` : '酒窖荣誉榜';
        detail = '累计罚分越少，名次越高';
      }
      phaseBanner.textContent = title;
      phaseDetail.textContent = detail;
      if (['SELECT','CHOOSE_ROW','DEAL_END'].includes(phase) && sb.deadlineAt) {
        this.startCountdown(sb.deadlineAt,phase);
      } else {
        this.stopCountdown();
        timerBox.classList.add('hidden');
      }
    },

    renderPlayersStrip(state, seated) {
      const scores = new Map(state.sixthBarrel.standings.map(s => [s.playerId, s.totalPoints]));
      const series = state.settings?.mode === 'series';
      // No selection, online state, event timestamp or submitted count is a
      // seat dependency. Each seat keeps its own node until public details change.
      const strip = this.refs.playersStrip;
      strip.style.setProperty('--players', seated.length);
      strip.style.setProperty('--columns', Math.min(5, seated.length));
      strip.style.setProperty('--medium', seated.length > 6 ? Math.ceil(seated.length / 2) : seated.length);
      strip.classList.toggle('sb-many',seated.length > 5);
      const order = seated.map(p => p.id).join('|');
      if (order !== this.cache.order) {
        strip.replaceChildren(...seated.map(p => {
          const seat = document.createElement('div');
          seat.className = 'sb-seat-pill';
          seat.dataset.playerId = p.id;
          return seat;
        }));
        this.cache.order = order;
      }
      seated.forEach((p,i) => {
        const el = strip.children[i];
        const pts = scores.get(p.id) ?? 0;
        const isMe = p.id === state.me.id;
        const key = JSON.stringify([p.id,p.nickname,p.avatar,isMe,p.isBot,series]);
        if (el._identity !== key) {
          el._identity = key;
          el.innerHTML = `<div class="sb-seat-avatar">${UI.renderAvatar(p, { isMe, prefix: 'sb' + i })}</div>
            <div class="sb-seat-info">
              <span class="sb-seat-name">${UI.escapeHtml(p.nickname)}${isMe ? ' · 我' : ''}</span>
              <div class="sb-seat-numbers">${Art.wine}<b class="sb-seat-pts"></b><small class="sb-seat-hand"></small></div>
              ${series ? '<div class="sb-meter" title="66 分终点线"><i></i></div>' : ''}
            </div>`;
        }
        if (el.dataset.total !== String(pts)) el.dataset.total = pts;
        if (el.dataset.hand !== String(p.handCount)) el.dataset.hand = p.handCount;
        const score = el.querySelector('.sb-seat-pts');
        const hand = el.querySelector('.sb-seat-hand');
        if (score.textContent !== `${pts} 分`) score.textContent = `${pts} 分`;
        if (hand.textContent !== `${p.handCount} 张`) hand.textContent = `${p.handCount} 张`;
        if (series) el.querySelector('.sb-meter i').style.width = this.seriesWidth(pts);
      });
    },

    renderHand(state) {
      const sb = state.sixthBarrel;
      const { handDock, handFan, handStatus, btnConfirm } = this.refs;
      const select = state.phase === 'SELECT';
      handDock.classList.toggle('hidden', !select);
      const watching = !!state.me.spectator;
      const locked = sb.myCard != null;
      const selected = this.selectedCard;
      const hand = sb.myHand;
      const hidden = !select || watching || locked;
      // Throw away the entire face subtree on lock, including data-sb-card and title.
      const key = !select ? 'off' : watching ? 'watch' : locked ? 'locked' : hand.join(',');
      this.paint('handFan',key,() => {
        if (!select) return '';
        if (watching) return '<strong class="sb-note">观战席 · 等待统一揭晓</strong>';
        if (locked) return `<div class="sb-chosen-back" role="img" aria-label="已提交的牌背">${Art.renderBarrelCardBackSvg()}</div>`;
        const half = hand.length > 5 ? Math.ceil(hand.length / 2) : hand.length;
        return hand.map((card,i) => {
          // Two smaller fans share the thumb zone on narrow portrait screens.
          const narrow = i < half ? fanPosition(i,half,'narrow-')
            : fanPosition(i-half,hand.length-half,'narrow-');
          return Art.renderBarrelCardHtml(card,{
            size:'hand', interactive:true,
            style:fanPosition(i,hand.length,'') + narrow
          });
        }).join('');
      });
      handFan.classList.toggle('sb-two-lines',!hidden && hand.length > 5);
      handFan.style.setProperty('--across',hand.length > 5 ? Math.ceil(hand.length / 2) : hand.length);
      for (const el of handFan.querySelectorAll('[data-sb-card]')) {
        const active = selected === Number(el.dataset.sbCard);
        el.classList.toggle('is-selected',active);
        el.setAttribute('aria-pressed',String(active));
      }
      btnConfirm.classList.toggle('hidden',hidden);
      btnConfirm.disabled = hidden || this.isSubmitting || selected == null;
      btnConfirm.textContent = this.isSubmitting ? '提交中' : '确认出牌';
      handStatus.textContent = !select ? '' : watching || locked
        ? `已提交 ${sb.submittedCount}/${state.players.filter(p => !p.spectator).length} 人`
        : selected == null ? '选一张，再点一次出牌' : `${selected} 号 · 罚 ${Art.cardPenalty(selected)} 分`;
    },

    renderRacks(state) {
      const { rows, rowPoints } = state.sixthBarrel;
      const choosing = state.phase === 'CHOOSE_ROW';
      const mine = choosing && state.currentPlayerId === state.me.id;
      const mode = mine ? 'pick' : choosing ? 'wait' : 'public';
      const tag = mine ? 'button' : 'div';
      this.paint('racksGrid',JSON.stringify([rows,rowPoints,mode]),() => rows.map((row,i) => {
        const danger = row.length === 5;
        const slots = Array.from({length:6},(_,j)=>{
          const tail = j === row.length-1;
          return `<span class="sb-slot-cell${tail ? ' is-tail-slot' : ''}">
            ${row[j] ? Art.renderBarrelCardHtml(row[j]) : j === 5
              ? `<span class="sb-sixth">${danger ? '吃排' : 'Ⅵ'}</span>` : ''}
          </span>`;
        }).join('');
        const points = rowPoints[i];
        const label = mine ? `type="button" data-sb-choose-row="${i}" aria-label="收走第 ${i+1} 排，罚 ${points} 分"` : '';
        return `<${tag} class="sb-rack-row${danger ? ' is-danger-5' : ''}" data-sb-row="${i}" ${label}>
          <span class="sb-rack-meta">
            <span class="sb-rack-num">第 ${i+1} 排</span><b class="sb-rack-count">${row.length}/5 桶</b>
          </span>
          <span class="sb-rack-slots">${slots}</span>
          <span class="sb-rack-label">
            <span class="sb-rack-tail">尾牌 <b class="sb-tail-val">${row.at(-1)}</b></span>
            ${mode === 'wait' ? '' : `<span class="sb-rack-pts">${mine ? '罚 ' : Art.wine}${points} 分</span>`}
          </span>
        </${tag}>`;
      }).join(''));
    },

    renderReveal(state, flip) {
      const { revealed, placements, turnId } = state.sixthBarrel;
      const stage = this.refs.revealStage;
      const show = state.phase === 'REVEAL' || state.phase === 'RESOLVE';
      const choose = state.phase === 'CHOOSE_ROW';
      stage.classList.toggle('hidden', !show && !choose);
      if (!show) {
        const msg = choose && state.currentPlayerId === state.me.id
          ? `${revealed[placements.length].card} 号低于全部尾牌，点选一排收走` : '';
        this.paint('revealStage','wait'+msg,()=>msg ? `<div class="sb-note">${msg}</div>` : '');
        return;
      }
      this.paint('revealStage',turnId,() => {
        const names = new Map(state.players.map(p => [p.id,p.nickname]));
        return revealed.map(({playerId,card}) => `
          <div class="sb-reveal-item" data-sb-reveal-card="${card}">
            <div class="sb-coin">
              ${Art.renderBarrelCardHtml(card,{size:'open'})}
              <span class="sb-closed">${Art.renderBarrelCardBackSvg()}</span>
            </div>
            <span class="sb-owner">${UI.escapeHtml(names.get(playerId))}</span>
          </div>`).join('');
      });
      stage.classList.toggle('sb-two-lines',revealed.length > 5);
      stage.style.setProperty('--across',revealed.length > 5 ? Math.ceil(revealed.length/2) : revealed.length);
      // One parent class, one animation timeline and no per-seat delays.
      if (flip) {
        stage.classList.add('is-flipping');
        SFX.barrelReveal();
      }
      for (const [i,el] of Array.from(stage.children).entries()) {
        el.classList.toggle('is-resolved',i < placements.length - (this.landing ? 1 : 0));
      }
    },

    fly(node, from, to, duration, delay = 0) {
      const layer = this.refs.fxLayer;
      const box = layer.getBoundingClientRect();
      const src = from.getBoundingClientRect(), dst = to.getBoundingClientRect();
      node.style.left = `${src.left + src.width / 2 - box.left}px`;
      node.style.top = `${src.top + src.height / 2 - box.top}px`;
      node.style.setProperty('--dx', `${dst.left + dst.width / 2 - src.left - src.width / 2}px`);
      node.style.setProperty('--dy', `${dst.top + dst.height / 2 - src.top - src.height / 2}px`);
      node.style.animationDuration = `${duration}ms`;
      node.style.animationDelay = `${delay}ms`;
      layer.append(node);
      this.fxTimers.after(() => node.remove(), duration + delay);
    },

    spill(row, move) {
      const { playersStrip } = this.refs;
      const score = Array.from(playersStrip.children).find(el =>
        el.dataset.playerId === move.playerId)?.querySelector('.sb-seat-pts');
      const old = row.querySelectorAll('.sb-barrel-card');
      if (score) {
        const pop = document.createElement('div');
        pop.className = 'sb-penalty-float';
        pop.textContent = `+${move.points} 分`;
        this.fly(pop,row,score,255);
        this.fxTimers.after(()=>score.classList.add('is-turning'),135);
      }
      old.forEach((el,i) => {
        const tumble = document.createElement('div');
        tumble.className = 'sb-tumbling-barrel';
        tumble.style.width = `${el.getBoundingClientRect().width}px`;
        tumble.style.setProperty('--toss',`${(i % 2 ? 1 : -1) * (20 + 7*i)}px`);
        tumble.style.setProperty('--spin',`${(i % 2 ? 1 : -1) * (92 + 27*i)}deg`);
        tumble.append(el.cloneNode(true));
        this.fly(tumble,el,el,234,i*9);
        for (let k=0;k<4;k++) {
          const splash = document.createElement('i');
          splash.className = 'sb-wine-splash';
          splash.style.setProperty('--x',`${(k-1.5)*29}px`);
          splash.style.setProperty('--y',`${k===1 || k===2 ? -38 : -14}px`);
          this.fly(splash,el,el,222,k*11);
        }
      });
    },

    // Use only the destination supplied by the server. Leave the previous
    // tail in view for the lead-in, then commit this snapshot on impact.
    animatePlacement(state, move) {
      const { racksGrid, revealStage } = this.refs;
      const row = racksGrid.children[move.rowIndex];
      const item = revealStage.querySelector(`[data-sb-reveal-card="${move.card}"]`);
      const slots = row.querySelectorAll('.sb-slot-cell');
      const target = move.kind === 'sixth' ? slots[5] : move.taken.length
        ? slots[0] : slots[state.sixthBarrel.rows[move.rowIndex].length - 1];
      row.classList.add('is-targeted');
      item.classList.add('is-flying');
      const flyer = document.createElement('div');
      flyer.className = 'sb-flying-barrel';
      flyer.style.width = `${Math.min(target.clientWidth*.87, target.clientHeight*.71)}px`;
      flyer.innerHTML = Art.renderBarrelCardHtml(move.card);
      this.fly(flyer,item.querySelector('.sb-coin'),target,156,94);
      this.fxTimers.after(() => {
        this.landing = false;
        item.classList.add('is-resolved');
        item.classList.remove('is-flying');
        if (move.taken.length) this.spill(row,move);
        this.renderRacks(state);
        const landed = racksGrid.children[move.rowIndex];
        landed.classList.add(move.taken.length ? 'is-hit' : 'is-landing');
        this.soundForMove(state,move);
      },250);
    },

    soundForMove(state,move) {
      SFX.barrelLand();
      if (move.taken.length) SFX.barrelSpill();
      if (state.sixthBarrel.rows[move.rowIndex].length === 5) SFX.barrelCreak();
    },

    render(state) {
      if (!state || state.gameType !== 'sixth_barrel' || !state.sixthBarrel) return;
      this.mountShell();
      this.renderGuide();
      const sb = state.sixthBarrel;
      const prev = this.frame;
      const num = sb.placements.length;
      const newTurn = prev?.turn !== sb.turnId;
      const change = newTurn || prev.phase !== state.phase || prev.num !== num;
      const interrupted = this.landing;
      if (change) {
        this.hideOverlays();
        this.lastTickSec = null;
        this.selectedCard = null;
      }
      if (newTurn) {
        let motion;
        try { motion = JSON.parse(localStorage.getItem('party_prefs'))?.motion; } catch {}
        this.still = motion === false || matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.root.classList.toggle('sb-still',this.still);
      }
      const flip = !newTurn && prev.phase === 'SELECT' && state.phase === 'REVEAL';
      const move = !newTurn && !interrupted && state.phase === 'RESOLVE' && prev.num + 1 === num
        ? sb.placements.at(-1) : null;
      const seated = state.players.filter(p => !p.spectator);
      this.frame = { turn: sb.turnId, phase: state.phase, num };
      this.root.dataset.phase = state.phase;
      this.renderTopHud(state,seated);
      this.renderPlayersStrip(state,seated);
      this.renderHand(state);
      if (move) this.landing = !this.still && !document.hidden;
      this.renderReveal(state,flip);
      this.renderDealEndOverlay(state);
      if (move && this.landing) this.animatePlacement(state,move);
      if (!this.landing) {
        this.renderRacks(state);
        if (move) this.soundForMove(state,move);
      }
    },

    seriesWidth(value) {
      return `${Math.min(100,100*value/SERIES_LIMIT)}%`;
    },

    scoreBoard(state,final) {
      const series = state.settings.mode === 'series';
      const sb = state.sixthBarrel;
      const seats = new Map(state.players.map(p=>[p.id,p]));
      const animate = !this.still && (!final || this.shownStandings !== sb.turnId);
      if (final) this.shownStandings = sb.turnId;
      return `<div class="sb-honours${animate ? ' sb-present' : ''}">
        ${series ? '<div class="sb-finish">累计罚分 · 66 分终点线</div>' : ''}
        ${sb.standings.map((score,i)=>{
          const p = seats.get(score.playerId);
          const won = final && sb.winnerIds.includes(score.playerId);
          return `<div class="sb-honour${won ? ' sb-champion' : ''}" style="--order:${i}">
            <b class="sb-rank">${score.rank}</b>
            <span class="sb-honour-avatar">${p ? UI.renderAvatar(p,{isMe:p.id===state.me.id,prefix:'sbwin'+i}) : ''}</span>
            <span class="sb-honour-name">${UI.escapeHtml(score.name)}</span>
            ${series ? `<span class="sb-measure"><small>本副 +${score.dealPoints}</small><span class="sb-meter">
              <i style="width:${this.seriesWidth(score.totalPoints)}"></i></span></span>` : ''}
            <strong>${Art.wine}${score.totalPoints} 分</strong>
          </div>`;
        }).join('')}
      </div>`;
    },

    renderDealEndOverlay(state) {
      const show = state.phase === 'DEAL_END';
      this.refs.dealEndOverlay.classList.toggle('hidden',!show);
      this.refs.racksGrid.classList.toggle('hidden',show);
      this.paint('dealEndOverlay',show ? state.sixthBarrel.turnId : '',()=>show
        ? `${this.scoreBoard(state,false)}<p>尚未达到 66 分，即将发下一副牌</p>` : '');
    },

    renderGameOverStandings(state) {
      const sb = state.sixthBarrel;
      const winners = sb.standings.filter(s => sb.winnerIds.includes(s.playerId));
      const names = winners.map(s=>s.name).join('、');
      const series = state.settings.mode === 'series';
      return {
        title: `${names}${winners.length>1 ? ' 并列加冕' : ' 荣获酒窖之王'}`,
        subtitle: `${series ? `66 分连赛 · 共 ${sb.dealNumber} 副` : '单局结算'} · 最低罚分 ${winners[0]?.totalPoints ?? 0} 分`,
        rowsHtml: this.scoreBoard(state,true)
      };
    }
  };
})();
