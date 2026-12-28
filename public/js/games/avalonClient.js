(() => {
  const AVALON_CREST_SVG = `<svg viewBox="0 0 220 220" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="110" cy="110" r="96" stroke="#d8a94b" stroke-width="3" stroke-dasharray="10 6"/>
    <circle cx="110" cy="110" r="82" stroke="#d8a94b" stroke-width="1.5" opacity="0.6"/>
    <!-- Longsword behind chalice -->
    <path d="M110 20 L118 148 L110 198 L102 148 Z" fill="rgba(216,169,75,0.2)" stroke="#d8a94b" stroke-width="3"/>
    <rect x="74" y="54" width="72" height="10" rx="3" fill="rgba(216,169,75,0.28)" stroke="#d8a94b" stroke-width="2.5"/>
    <circle cx="110" cy="24" r="7" fill="#d8a94b"/>
    <!-- Holy Chalice -->
    <path d="M78 86 H142 L134 120 C131 134 122 142 110 142 C98 142 89 134 86 120 Z" fill="rgba(242,207,126,0.18)" stroke="#f2cf7e" stroke-width="3.2"/>
    <path d="M110 142 V166 M88 166 H132" stroke="#f2cf7e" stroke-width="3.5" stroke-linecap="round"/>
  </svg>`;

  const QUEST_CRACK_SVG = `<svg class="quest-crack-svg" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M18 12 L34 32 L28 46 L42 68" stroke="#1f0508" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" opacity="0.72"/>
    <path d="M62 16 L46 38 L54 50 L48 64" stroke="#1f0508" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.62"/>
    <path d="M34 32 L46 38" stroke="#1f0508" stroke-width="2.2" opacity="0.58"/>
  </svg>`;

  const ROLE_GUIDE_META = {
    merlin: { icon: '🧙', name: '梅林', camp: '正义', desc: '看到除莫德雷德外的所有坏人，必须隐藏身份防刺杀。' },
    percival: { icon: '🛡️', name: '派西维尔', camp: '正义', desc: '看到梅林与莫甘娜两人，但分不清谁是谁。' },
    loyal: { icon: '⚔️', name: '亚瑟的忠臣', camp: '正义', desc: '正义阵营骑士，无特殊视野，靠逻辑推理。' },
    morgana: { icon: '🔮', name: '莫甘娜', camp: '邪恶', desc: '邪恶女巫，在派西维尔眼中伪装成梅林。' },
    assassin: { icon: '🗡️', name: '刺客', camp: '邪恶', desc: '好人赢 3 轮任务后，由刺客指认并刺杀梅林反胜。' },
    oberon: { icon: '🦇', name: '奥伯伦', camp: '邪恶', desc: '孤狼坏人：互不可见其他坏人，但梅林能看见他。' },
    minion: { icon: '🔥', name: '莫德雷德的爪牙', camp: '邪恶', desc: '普通坏人，与非奥伯伦坏人互认。' },
    mordred: { icon: '👑', name: '莫德雷德', camp: '邪恶', desc: '邪恶首领，对梅林隐身！' }
  };

  window.GameClients = window.GameClients || {};
  window.GameClients.avalon = {
    id: 'avalon',
    guideTabLabel: '🛡️ 角色图鉴',
    phrases: [
      { label: '🤔 我觉得这队有问题', text: '我觉得这队有问题' },
      { label: '🛡️ 我是好人！', text: '我是好人！' },
      { label: '👑 队长听我说', text: '队长听我说' },
      { label: '👍 这队很稳，赞成！', text: '这队很稳，赞成！' }
    ],

    init(host) {
      this.host = host;
      this.identityRevealed = false;
      this.autoCoverTimerId = null;
      this.autoCoverIntervalId = null;
      this.autoCoverRemainSec = 0;
      this.lastRenderedCardSig = '';
      this.hoveredAssassinateId = null;
      this.selectedTeamIds = [];
      this.selectedAssassinateId = null;
      this.lastProposalKey = '';
      this.questModalDismissedKey = '';
      this.assassinateModalDismissedKey = '';
      this.clockIntervalId = null;
      this.sweepIntervalId = null;
      this.sweepSeatIdx = 0;
      this.lastTickSecond = null;
      this.justFlippedCard = false;
      this.animateShieldReveal = false;

      const $ = (id) => document.getElementById(id);
      this.els = {
        center: $('avalon-table-center'),
        dock: $('avalon-dock-area'),
        modalsMount: $('avalon-modals-mount'),
        assassinVeil: $('avalon-assassin-veil'),
        daggerFx: $('avalon-dagger-fx'),
        opponentsLayer: $('opponents-layer'),
        selfSeatBadge: $('self-seat-badge'),
        topCountdownPill: $('top-countdown-pill'),
        gameAliveBadge: $('game-alive-badge'),
        handHint: $('hand-hint'),
        cardGuideList: $('card-guide-list')
      };

      this.mountModals();
    },

    mountModals() {
      if (!this.els.modalsMount) return;
      this.els.modalsMount.innerHTML = `
        <div id="modal-avalon-quest" class="modal-backdrop hidden">
          <div class="modal-box avalon-modal-box sealed-letter-modal">
            <div class="letter-flap-decor" aria-hidden="true"></div>
            <div id="avalon-wax-seal-fx" class="wax-seal-overlay hidden" aria-hidden="true">
              <div class="wax-seal-disc">🕯️</div>
              <div class="wax-seal-caption">密信已火漆封口...</div>
            </div>
            <div class="modal-emoji-hero">✉️</div>
            <h2 id="avalon-quest-modal-title" class="modal-title">王室任务密信</h2>
            <div style="text-align:center;margin:-2px 0 6px"><span id="avalon-quest-modal-timer" class="avalon-inline-timer">⏱️ 30s</span></div>
            <p id="avalon-quest-modal-sub" class="modal-subtitle">请秘密封入你的任务票（仅公布成功/失败票数，绝不公开个人选择）</p>
            <div class="avalon-quest-cards-row">
              <button id="btn-avalon-quest-success" type="button" class="quest-vote-card card-success">
                <span class="quest-vote-card-icon">🏆</span>
                <span class="quest-vote-card-title">任务成功</span>
                <span class="quest-vote-card-note">以金色圣杯推进正义</span>
              </button>
              <button id="btn-avalon-quest-fail" type="button" class="quest-vote-card card-fail">
                <span class="quest-vote-card-icon">🔥</span>
                <span class="quest-vote-card-title">任务失败</span>
                <span id="avalon-quest-fail-note" class="quest-vote-card-note">仅邪恶阵营可暗中破坏</span>
              </button>
            </div>
            <div class="modal-actions center" style="margin-top:12px">
              <button id="btn-avalon-quest-hide" type="button" class="btn btn-wood btn-sm">暂不封口，先看桌面</button>
            </div>
          </div>
        </div>

        <div id="modal-avalon-assassinate" class="modal-backdrop hidden">
          <div class="modal-box avalon-modal-box">
            <div class="modal-emoji-hero">🗡️</div>
            <h2 class="modal-title">终局刺杀 · 指认梅林</h2>
            <p class="modal-subtitle">正义阵营已完成 3 次任务！刺客请指认 1 名骑士：刺中梅林则邪恶反胜，刺错则正义获胜！</p>
            <div id="avalon-assassinate-grid" class="assassinate-grid"></div>
            <div class="modal-actions center">
              <button id="btn-avalon-assassinate-hide" type="button" class="btn btn-wood">先看看桌面</button>
              <button id="btn-avalon-assassinate-confirm" type="button" class="btn btn-avalon-reject" disabled>🗡️ 确认刺杀</button>
            </div>
          </div>
        </div>

        <!-- Single Role Card Large Preview Modal -->
        <div id="modal-avalon-role-preview" class="modal-backdrop hidden">
          <div class="modal-box avalon-modal-box">
            <h2 id="avalon-preview-title" class="modal-title">角色形象卡</h2>
            <div id="avalon-preview-stage" class="avalon-preview-stage"></div>
            <div class="modal-actions center">
              <button id="btn-avalon-preview-close" type="button" class="btn btn-avalon-navy">关闭</button>
            </div>
          </div>
        </div>

        <!-- All 8 Role Cards Side-by-Side Gallery Modal -->
        <div id="modal-avalon-role-gallery" class="modal-backdrop hidden">
          <div class="modal-box avalon-modal-box avalon-gallery-modal-box">
            <h2 class="modal-title">🛡️ 圆桌骑士 · 全部 8 张角色形象卡</h2>
            <p class="modal-subtitle">正义阵营（金边）3 位 · 邪恶阵营（酒红边）5 位 · 点击任意卡牌查看大图</p>
            <div id="avalon-gallery-grid" class="avalon-gallery-grid"></div>
            <div class="modal-actions center">
              <button id="btn-avalon-gallery-close" type="button" class="btn btn-avalon-navy">关闭总览</button>
            </div>
          </div>
        </div>
      `;

      this.els.modalQuest = document.getElementById('modal-avalon-quest');
      this.els.waxSealFx = document.getElementById('avalon-wax-seal-fx');
      this.els.questModalTimer = document.getElementById('avalon-quest-modal-timer');
      this.els.questModalTitle = document.getElementById('avalon-quest-modal-title');
      this.els.questModalSub = document.getElementById('avalon-quest-modal-sub');
      this.els.btnQuestSuccess = document.getElementById('btn-avalon-quest-success');
      this.els.btnQuestFail = document.getElementById('btn-avalon-quest-fail');
      this.els.questFailNote = document.getElementById('avalon-quest-fail-note');
      this.els.btnQuestHide = document.getElementById('btn-avalon-quest-hide');

      this.els.modalAssassinate = document.getElementById('modal-avalon-assassinate');
      this.els.assassinateGrid = document.getElementById('avalon-assassinate-grid');
      this.els.btnAssassinateHide = document.getElementById('btn-avalon-assassinate-hide');
      this.els.btnAssassinateConfirm = document.getElementById('btn-avalon-assassinate-confirm');
      this.els.modalRolePreview = document.getElementById('modal-avalon-role-preview');
      this.els.previewTitle = document.getElementById('avalon-preview-title');
      this.els.previewStage = document.getElementById('avalon-preview-stage');
      this.els.btnPreviewClose = document.getElementById('btn-avalon-preview-close');
      this.els.modalRoleGallery = document.getElementById('modal-avalon-role-gallery');
      this.els.galleryGrid = document.getElementById('avalon-gallery-grid');
      this.els.btnGalleryClose = document.getElementById('btn-avalon-gallery-close');

      this.els.btnPreviewClose?.addEventListener('click', () => {
        this.els.modalRolePreview.classList.add('hidden');
      });
      this.els.btnGalleryClose?.addEventListener('click', () => {
        this.els.modalRoleGallery.classList.add('hidden');
      });

      this.els.btnQuestSuccess.addEventListener('click', () => this.submitQuestVote(true));
      this.els.btnQuestFail.addEventListener('click', () => this.submitQuestVote(false));
      this.els.btnQuestHide.addEventListener('click', () => {
        const st = this.host.getState();
        this.questModalDismissedKey = this.getPhaseKey(st);
        this.els.modalQuest.classList.add('hidden');
      });

      this.els.btnAssassinateHide.addEventListener('click', () => {
        const st = this.host.getState();
        this.assassinateModalDismissedKey = this.getPhaseKey(st);
        this.els.modalAssassinate.classList.add('hidden');
      });
      this.els.btnAssassinateConfirm.addEventListener('click', () => this.submitAssassinate());
    },

    getPhaseKey(state) {
      const av = state?.avalon;
      if (!av) return '';
      return `${state.roundNumber}_${av.questNumber}_${av.consecutiveRejects}_${state.phase}`;
    },

    setVisible(visible) {
      this.els.center?.classList.toggle('hidden', !visible);
      this.els.dock?.classList.toggle('hidden', !visible);
      if (!visible) {
        this.hideOverlays();
      }
    },

    resetRoomTracking() {
      this.identityRevealed = false;
      this.lastRenderedCardSig = '';
      this.hoveredAssassinateId = null;
      this.selectedTeamIds = [];
      this.selectedAssassinateId = null;
      this.lastProposalKey = '';
      this.questModalDismissedKey = '';
      this.assassinateModalDismissedKey = '';
      this.hideOverlays();
    },

    hideOverlays() {
      this.pendingSeal = null;
      clearTimeout(this.sealTimer);
      clearTimeout(this.daggerTimer);
      clearTimeout(this.voteRevealTimer);
      this.voteRevealTimer = null;
      this.voteRevealHoldUntil = 0;
      this.lastUniformSeatSig = '';
      this.els.waxSealFx?.classList.add('hidden');
      this.els.daggerFx?.classList.add('hidden');
      this.els.btnQuestSuccess.disabled = false;
      this.els.modalQuest?.classList.add('hidden');
      this.els.modalAssassinate?.classList.add('hidden');
      this.els.modalRolePreview?.classList.add('hidden');
      this.els.modalRoleGallery?.classList.add('hidden');
      this.els.assassinVeil?.classList.add('hidden');
      this.stopAssassinSweep();
      this.clearAutoCoverTimer();
      this.clearAssassinSilhouette();
      if (this.clockIntervalId) {
        clearInterval(this.clockIntervalId);
        this.clockIntervalId = null;
      }
    },

    clearAutoCoverTimer() {
      if (this.autoCoverTimerId) {
        clearTimeout(this.autoCoverTimerId);
        this.autoCoverTimerId = null;
      }
      if (this.autoCoverIntervalId) {
        clearInterval(this.autoCoverIntervalId);
        this.autoCoverIntervalId = null;
      }
      this.autoCoverRemainSec = 0;
    },

    startAutoCoverTimer() {
      this.clearAutoCoverTimer();
      this.autoCoverRemainSec = 10;
      const updateTip = () => {
        const el = document.getElementById('avalon-autocover-tip');
        if (el) el.textContent = `🙈 ${this.autoCoverRemainSec}s 后自动盖住（点击立即盖住）`;
      };
      updateTip();
      this.autoCoverIntervalId = setInterval(() => {
        this.autoCoverRemainSec = Math.max(0, this.autoCoverRemainSec - 1);
        updateTip();
      }, 1000);
      this.autoCoverTimerId = setTimeout(() => {
        this.clearAutoCoverTimer();
        if (!this.identityRevealed) return;
        this.identityRevealed = false;
        window.PlatformSFX.cardFlip?.();
        const scene = document.getElementById('avalon-id-card');
        if (scene) scene.classList.remove('is-flipped');
        const st = this.host.getState();
        if (st?.avalon) this.renderSeats(st, st.avalon);
      }, 10000);
    },

    clearAssassinSilhouette() {
      document.querySelectorAll('.assassin-target-silhouette').forEach((el) => el.remove());
    },

    updateAssassinSilhouette(targetId) {
      this.clearAssassinSilhouette();
      if (!targetId) return;
      const seat = this.els.opponentsLayer?.querySelector(`[data-player-id="${targetId}"]`);
      if (!seat) return;
      const sil = document.createElement('div');
      sil.className = 'assassin-target-silhouette';
      sil.textContent = '?';
      seat.appendChild(sil);
    },

    openRolePreview(roleId) {
      const P = window.AvalonPortraits;
      if (!P || !this.els.modalRolePreview) return;
      const meta = P.getRoleMeta(roleId);
      this.els.previewTitle.textContent = `${meta.name} · ${meta.campLabel}`;
      this.els.previewStage.innerHTML = P.renderCardHtml(roleId, { size: 'large' });
      this.els.modalRolePreview.classList.remove('hidden');
    },

    openRoleGallery() {
      const P = window.AvalonPortraits;
      if (!P || !this.els.modalRoleGallery) return;
      this.els.galleryGrid.innerHTML = P.ROLE_ORDER.map((id) =>
        P.renderCardHtml(id, { size: 'gallery', clickable: true })
      ).join('');
      this.els.galleryGrid.querySelectorAll('[data-role-card]').forEach((el) => {
        el.addEventListener('click', () => this.openRolePreview(el.dataset.roleCard));
      });
      this.els.modalRoleGallery.classList.remove('hidden');
      this.els.galleryGrid.scrollTop = 0;
    },

    stopAssassinSweep() {
      if (this.sweepIntervalId) {
        clearInterval(this.sweepIntervalId);
        this.sweepIntervalId = null;
      }
      this.els.opponentsLayer
        ?.querySelectorAll('.assassin-sweep-lit')
        .forEach((el) => el.classList.remove('assassin-sweep-lit'));
    },

    syncAssassinAtmosphere(state, av) {
      const inAssassinate = state.status === 'playing' && state.phase === 'ASSASSINATE';
      this.els.assassinVeil?.classList.toggle('hidden', !inAssassinate);

      if (inAssassinate && av.isAssassin) {
        if (!this.sweepIntervalId) {
          const stepSweep = () => {
            const seats = [...(this.els.opponentsLayer?.querySelectorAll('.opponent-seat') || [])];
            seats.forEach((s) => s.classList.remove('assassin-sweep-lit'));
            if (seats.length > 0) {
              seats[this.sweepSeatIdx % seats.length].classList.add('assassin-sweep-lit');
              this.sweepSeatIdx += 1;
            }
          };
          stepSweep();
          this.sweepIntervalId = setInterval(stepSweep, 650);
        }
      } else {
        this.stopAssassinSweep();
      }
    },

    playDaggerFx() {
      if (!this.els.daggerFx) return;
      this.els.daggerFx.classList.remove('hidden');
      const svg = this.els.daggerFx.querySelector('.falling-dagger-svg');
      if (svg) {
        svg.style.animation = 'none';
        void svg.offsetWidth;
        svg.style.animation = '';
      }
      clearTimeout(this.daggerTimer);
      this.daggerTimer = setTimeout(() => this.els.daggerFx?.classList.add('hidden'), 1000);
    },

    render(state) {
      const av = state?.avalon;
      if (!av) return;

      const propKey = `${state.roundNumber}_${av.questNumber}_${av.consecutiveRejects}_${av.captainId}_${state.phase}`;
      if (state.phase === 'TEAM_PROPOSE' && propKey !== this.lastProposalKey) {
        this.lastProposalKey = propKey;
        this.selectedTeamIds = [];
      } else if (state.phase !== 'TEAM_PROPOSE') {
        this.selectedTeamIds = [];
      }

      // Topbar badge shows score instead of alive count
      this.els.gameAliveBadge.textContent = `正义 ${av.goodScore} : ${av.evilScore} 邪恶`;
      this.els.handHint.textContent =
        state.phase === 'TEAM_PROPOSE'
          ? '队长点击座位或下方骑士名牌挑选队员'
          : state.phase === 'TEAM_VOTE'
            ? '全员秘密投票，投齐或倒计时结束后一起亮盾'
            : state.phase === 'QUEST_VOTE'
              ? '出征队员正在秘密投出任务票'
              : state.phase === 'ASSASSINATE'
                ? '刺客正在锁定真正的梅林！'
                : '本局圆桌骑士已结束';

      this.renderGuide(av);
      this.renderCenter(state, av);
      this.renderSeats(state, av);
      this.renderDock(state, av);
      this.renderModals(state, av);
      this.syncAssassinAtmosphere(state, av);
      this.animateShieldReveal = false;
      this.justFlippedCard = false;

      if (this.clockIntervalId) {
        clearInterval(this.clockIntervalId);
        this.clockIntervalId = null;
      }
      if (state.status === 'playing' && av.phaseTimer) {
        this.updateCountdowns(state);
        this.clockIntervalId = setInterval(() => this.updateCountdowns(this.host.getState()), 200);
      } else {
        this.els.topCountdownPill.classList.add('hidden');
      }
    },

    renderGuide(av) {
      if (!this.els.cardGuideList) return;
      const P = window.AvalonPortraits;
      const summary = av.roleDistributionSummary || [];
      const counts = new Map();
      summary.forEach((r) => counts.set(r.id, (counts.get(r.id) || 0) + 1));
      const roleIds = counts.size > 0 ? Array.from(counts.keys()) : P ? P.ROLE_ORDER : Object.keys(ROLE_GUIDE_META);
      const guideSig = roleIds.map((id) => `${id}:${counts.get(id) || 1}`).join(',');
      if (this.els.cardGuideList.dataset.guideSig === guideSig) return;
      this.els.cardGuideList.dataset.guideSig = guideSig;

      this.els.cardGuideList.innerHTML = `
        <div class="avalon-guide-toolbar">
          <button id="btn-avalon-open-gallery" type="button" class="btn btn-avalon-gold btn-xs btn-block">🖼️ 总览全部 8 张角色卡</button>
        </div>
        <div class="avalon-guide-grid">
          ${roleIds
            .map((id) =>
              P
                ? P.renderCardHtml(id, { size: 'compact', count: counts.get(id) || 0, clickable: true })
                : ''
            )
            .join('')}
        </div>
      `;

      document.getElementById('btn-avalon-open-gallery')?.addEventListener('click', () => this.openRoleGallery());
      this.els.cardGuideList.querySelectorAll('[data-role-card]').forEach((el) => {
        el.addEventListener('click', () => this.openRolePreview(el.dataset.roleCard));
      });
    },

    renderCenter(state, av) {
      const UI = window.PlatformUI;
      const quest = av.currentQuest;
      const isCaptain = Boolean(state.me && av.captainId === state.me.id);

      let bannerClass = 'avalon-phase-banner';
      let bannerText = '准备中...';
      if (state.status === 'finished') {
        bannerClass += state.winnerTeam === 'good' ? ' phase-quest' : ' phase-evil';
        bannerText = state.winnerTeam === 'good' ? '🏆 正义阵营获胜！' : '🔥 邪恶阵营获胜！';
      } else if (state.phase === 'TEAM_PROPOSE') {
        bannerText = isCaptain
          ? `👑 轮到你担任队长！请挑选 ${quest?.requiredSize || 2} 名出征队员`
          : `👑 第 ${av.questNumber} 轮 · 等待队长 ${av.captainName} 挑选 ${quest?.requiredSize || 2} 名队员`;
      } else if (state.phase === 'TEAM_VOTE') {
        bannerText = `🗳️ 全员公投（已投票 ${av.selectedCount || 0}/${
          state.players.filter((p) => !p.spectator).length
        }）`;
      } else if (state.phase === 'QUEST_VOTE') {
        bannerClass += ' phase-quest';
        bannerText = `⛵ 第 ${av.questNumber} 轮任务执行中（已投票 ${av.selectedCount || 0}/${av.proposedTeamIds.length}）`;
      } else if (state.phase === 'ASSASSINATE') {
        bannerClass += ' phase-assassinate';
        bannerText = av.isAssassin
          ? '🗡️ 你是刺客！请指认并刺杀梅林'
          : '🗡️ 终局刺杀阶段 · 等待刺客指认梅林...';
      }

      const speakingText =
        av.speakingOrder && av.speakingOrder.length > 0
          ? `🗣️ 发言顺序：${av.speakingOrder.map((s) => s.nickname).join(' → ')}`
          : '🗣️ 顺时针轮流发言';

      const questMedallionsHtml = (av.quests || [])
        .map((q, idx) => {
          const isCurrent = state.status === 'playing' && idx === av.questIndex;
          const cls = `quest-medallion${q.status !== 'pending' ? ' ' + q.status : ''}${
            isCurrent ? ' current' : ''
          }`;
          const centerVal =
            q.status === 'success'
              ? '✓'
              : q.status === 'fail'
                ? '✕'
                : `${q.requiredSize}人`;
          const subVal =
            q.status !== 'pending'
              ? `${q.successCount}成${q.failCount}败`
              : `第${q.questNumber}轮`;
          return `
            <div class="${cls}" title="第 ${q.questNumber} 轮：需选 ${q.requiredSize} 人${
              q.failsRequired > 1 ? '（需 2 张失败才失败）' : ''
            }">
              ${q.status === 'fail' ? QUEST_CRACK_SVG : ''}
              ${q.failsRequired > 1 ? '<span class="quest-two-fail-badge">2败</span>' : ''}
              <span class="quest-num-tag">Q${q.questNumber}</span>
              <span class="quest-size-num">${centerVal}</span>
              <span class="quest-sub-note">${subVal}</span>
            </div>
          `;
        })
        .join('');

      const rejectSealsHtml = [1, 2, 3, 4, 5]
        .map((n) => {
          const filled = n <= av.consecutiveRejects;
          return `<span class="reject-seal${filled ? ' filled' : ''}${n === 5 ? ' danger-seal' : ''}">${
            filled ? '✕' : n
          }</span>`;
        })
        .join('');

      let ribbonHtml = '';
      if (av.lastVoteResult && state.phase !== 'QUEST_VOTE') {
        const vr = av.lastVoteResult;
        ribbonHtml = `
          <div class="avalon-last-result-ribbon">
            上轮公投${vr.approved ? '✅ 通过' : '❌ 否决'}（赞成 ${vr.approveIds.length} : 反对 ${
              vr.rejectIds.length
            }）· 队伍：${UI.escapeHtml(vr.teamNames.join('、'))}
          </div>
        `;
      } else if (av.lastQuestResult) {
        const qr = av.lastQuestResult;
        ribbonHtml = `
          <div class="avalon-last-result-ribbon">
            第 ${qr.questNumber} 轮任务${qr.result === 'success' ? '🏆 成功' : '🔥 失败'}（成功 ${
              qr.successCount
            } 票 / 失败 ${qr.failCount} 票）
          </div>
        `;
      }

      this.els.center.innerHTML = `
        <div class="avalon-crest-bg" aria-hidden="true">${AVALON_CREST_SVG}</div>
        <div id="avalon-phase-banner" class="${bannerClass}">
          <span>${UI.escapeHtml(bannerText)}</span>
          ${state.status === 'playing' ? '<span id="avalon-inline-timer" class="avalon-inline-timer">⏱️ --s</span>' : ''}
        </div>
        <div class="avalon-quest-board">
          <div class="avalon-score-row">
            <span class="score-good">🛡️ 正义胜利：${av.goodScore} / 3</span>
            <span class="score-evil">🔥 邪恶破坏：${av.evilScore} / 3</span>
          </div>
          <div class="avalon-quests-track">${questMedallionsHtml}</div>
          <div class="avalon-reject-row">
            <span>连续否决（满 5 次邪恶直胜）：${av.consecutiveRejects} / 5</span>
            <span class="reject-seals">${rejectSealsHtml}</span>
          </div>
        </div>
        <div class="avalon-speaking-pill" title="${UI.escapeHtml(speakingText)}">${UI.escapeHtml(speakingText)}</div>
        ${ribbonHtml}
      `;
    },

    renderSeats(state, av) {
      const UI = window.PlatformUI;
      const seatedPlayers = (state.players || []).filter((p) => !p.spectator);
      const isCaptainProposing =
        state.status === 'playing' &&
        state.phase === 'TEAM_PROPOSE' &&
        state.me &&
        av.captainId === state.me.id;

      const isVotingPhase =
        state.status === 'playing' && (state.phase === 'TEAM_VOTE' || state.phase === 'QUEST_VOTE');
      const inVoteRevealShowcase = Date.now() < (this.voteRevealHoldUntil || 0);
      const isUniformVoting = isVotingPhase && !inVoteRevealShowcase;

      const orderMap = new Map((av.speakingOrder || []).map((s) => [s.id, s.order]));
      const knownMap = new Map((av.knownPlayers || []).map((k) => [k.playerId, k]));
      const activeTeamSet = new Set(
        isCaptainProposing ? this.selectedTeamIds : av.proposedTeamIds || []
      );
      const lastApproveSet = new Set(av.lastVoteResult?.approveIds || []);
      const lastRejectSet = new Set(av.lastVoteResult?.rejectIds || []);

      const buildSeatTags = (p) => {
        const tags = [];
        // During active voting (outside unified reveal showcase), keep ALL seats strictly uniform
        if (!isUniformVoting) {
          if (av.captainId === p.id && state.status === 'playing') {
            tags.push('<span class="avalon-seat-tag captain">👑 队长</span>');
          }
          if (activeTeamSet.has(p.id) && state.status === 'playing') {
            tags.push('<span class="avalon-seat-tag team">🛡️ 出征</span>');
          }
          if (av.lastVoteResult && state.status === 'playing') {
            const animCls = this.animateShieldReveal ? ' shield-reveal-anim' : '';
            if (lastApproveSet.has(p.id)) {
              tags.push(`<span class="avalon-seat-tag vote-shield-gold${animCls}">🛡️ 金盾赞成</span>`);
            } else if (lastRejectSet.has(p.id)) {
              tags.push(`<span class="avalon-seat-tag vote-shield-black${animCls}">🛡️ 黑盾反对</span>`);
            }
          }
        }

        // Show private vision ONLY when identity card is flipped open (anti-peek!)
        if (this.identityRevealed && state.status === 'playing' && knownMap.has(p.id)) {
          const k = knownMap.get(p.id);
          tags.push(
            `<span class="avalon-seat-tag ${
              k.tone === 'mystery' ? 'vision-mystery' : 'vision-evil'
            }">${k.tone === 'mystery' ? '❓ 梅/莫' : '👁️ 邪恶'}</span>`
          );
        }

        // On GAME_OVER reveal everyone's true role
        if (state.status === 'finished' && av.revealedRoles?.[p.id]) {
          const r = av.revealedRoles[p.id];
          tags.push(
            `<span class="avalon-seat-tag ${r.camp === 'good' ? 'team' : 'vision-evil'}">${r.icon} ${r.name}</span>`
          );
        }

        if (!isUniformVoting && UI.isBotTakeover(p)) tags.push('<span class="mini-tag takeover">电脑接管</span>');
        if (!isUniformVoting && p.connected === false && !p.isBot) tags.push('<span class="offline-chip">离线</span>');
        return tags;
      };

      // Opponents clockwise from me
      let orderedOpponents = [];
      const myIdx = state.me ? seatedPlayers.findIndex((p) => p.id === state.me.id) : -1;
      if (myIdx !== -1) {
        for (let offset = 1; offset < seatedPlayers.length; offset++) {
          orderedOpponents.push(seatedPlayers[(myIdx + offset) % seatedPlayers.length]);
        }
      } else {
        orderedOpponents = [...seatedPlayers];
      }

      const isMobile = window.innerWidth < 960;
      const coords = UI.getOpponentPositions(orderedOpponents.length, isMobile);

      // Avoid tearing down/flashing opponent seats when selectedCount updates during uniform voting
      const uniformSeatSig = isUniformVoting
        ? JSON.stringify([
            state.phase,
            isMobile,
            this.identityRevealed,
            orderedOpponents.map((p) => [p.id, p.nickname, p.avatar, orderMap.get(p.id) || 0])
          ])
        : '';

      if (!isUniformVoting || uniformSeatSig !== this.lastUniformSeatSig) {
        this.lastUniformSeatSig = uniformSeatSig;
        this.els.opponentsLayer.innerHTML = '';

        orderedOpponents.forEach((p, idx) => {
          const [x, y] = coords[idx] || [50, 15];
          const isCap = !isUniformVoting && av.captainId === p.id && state.status === 'playing';
          const isSel = !isUniformVoting && activeTeamSet.has(p.id) && state.status === 'playing';
          const orderNum = orderMap.get(p.id);
          const canKick =
            !isUniformVoting &&
            state.me?.isHost &&
            state.status === 'playing' &&
            !p.isBot &&
            p.id !== state.me.id;

          const isLit =
            !isUniformVoting &&
            state.status === 'playing' &&
            ((state.phase === 'TEAM_PROPOSE' && isCap) || inVoteRevealShowcase);
          const isDimmed =
            !isUniformVoting &&
            state.status === 'playing' &&
            !isLit &&
            state.phase !== 'ASSASSINATE';

          const seat = document.createElement('div');
          seat.dataset.playerId = p.id;
          seat.className = isUniformVoting
            ? 'opponent-seat seat-voting-uniform'
            : `opponent-seat${isCap ? ' is-captain' : ''}${
                isSel ? ' is-selected-team' : ''
              }${isLit ? ' seat-lit' : ''}${isDimmed ? ' seat-dimmed' : ''}${
                isCaptainProposing ? ' selectable-seat' : ''
              }${!p.connected ? ' offline' : ''}`;
          seat.style.left = `${x}%`;
          seat.style.top = `${y}%`;

          const tags = buildSeatTags(p).filter((t) => !t.includes('avalon-seat-tag captain'));
          if (canKick) {
            tags.push(`<button class="seat-kick-btn" data-kick="${p.id}">移出</button>`);
          }

          const revealCardHtml =
            state.status === 'finished' && av.revealedRoles?.[p.id] && window.AvalonPortraits
              ? (() => {
                  const rr = av.revealedRoles[p.id];
                  const delayMs = idx * 180;
                  return `
                    <div class="seat-role-mini-card camp-${rr.camp}" style="animation-delay:${delayMs}ms" title="${UI.escapeHtml(p.nickname)}：${rr.name}">
                      ${window.AvalonPortraits.getPortraitSvg(rr.id)}
                      <div class="seat-role-mini-label">${rr.name}</div>
                    </div>
                  `;
                })()
              : '';

          seat.innerHTML = `
            ${revealCardHtml}
            ${isCap ? '<div class="captain-pennant">⚑ 队长</div>' : ''}
            <div class="seat-top-row">
              <div class="shield-avatar-wrap"><div class="shield-avatar-inner">${p.avatar}</div></div>
              <div class="seat-info-col">
                <span class="seat-name" title="${UI.escapeHtml(p.nickname)}">${UI.escapeHtml(p.nickname)}</span>
                ${orderNum ? `<span class="avalon-order-pill">🗣️ #${orderNum}</span>` : ''}
              </div>
            </div>
            ${tags.length > 0 ? `<div class="seat-bottom-badges">${tags.join('')}</div>` : ''}
          `;

          if (isCaptainProposing) {
            seat.addEventListener('click', () => this.toggleTeamMember(p.id));
          }

          this.els.opponentsLayer.appendChild(seat);
        });

        this.els.opponentsLayer.querySelectorAll('[data-kick]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.host.kickOfflinePlayer(btn.dataset.kick);
          });
        });
      }

      // Self Seat Badge (remains visually unchanged during voting!)
      if (state.me) {
        const myBgIdx = Math.max(0, state.me.seatIndex || 0) % 8;
        const isMeSel = !isUniformVoting && activeTeamSet.has(state.me.id) && state.status === 'playing';
        const myOrder = orderMap.get(state.me.id);
        const myTags = state.me.spectator
          ? ['<span class="offline-chip">👀 观战（下局入座）</span>']
          : buildSeatTags(state.me);

        this.els.selfSeatBadge.className = `self-seat-badge${
          isUniformVoting ? ' seat-voting-uniform' : ''
        }${isMeSel ? ' is-selected-team' : ''}${isCaptainProposing ? ' selectable-seat' : ''}`;
        this.els.selfSeatBadge.innerHTML = `
          <span class="self-avatar-mini avatar-bg-${myBgIdx}">${state.me.avatar}</span>
          <span>${UI.escapeHtml(state.me.nickname)} (我)</span>
          ${myOrder ? `<span class="avalon-order-pill">🗣️ #${myOrder}</span>` : ''}
          ${myTags.join('')}
        `;
        this.els.selfSeatBadge.onclick = isCaptainProposing
          ? () => this.toggleTeamMember(state.me.id)
          : null;
      }
    },

    renderDock(state, av) {
      const UI = window.PlatformUI;
      const seated = (state.players || []).filter((p) => !p.spectator);
      const me = state.me;
      const role = av.myRole;

      // 1. Personal Flippable 3D Vertical Portrait Identity Card (Anti-peek + 10s auto-cover!)
      const P = window.AvalonPortraits;
      const visionList = av.knownPlayers || [];
      const visionHtml =
        visionList.length > 0
          ? `<span style="font-weight:900;color:#3d2a18">👁️</span>` +
            visionList
              .map(
                (k) =>
                  `<span class="pc-vision-chip ${k.tone === 'mystery' ? 'mystery' : 'evil'}">${UI.escapeHtml(
                    k.nickname
                  )}${k.tone === 'mystery' ? '(梅/莫)' : ''}</span>`
              )
              .join('')
          : '<span class="pc-vision-chip none">👁️ 无特殊视野</span>';

      const cardSig = !role || me?.spectator
        ? 'spectator'
        : `${role.id}|${visionList.map((k) => `${k.playerId}:${k.tag}`).join(',')}`;

      let idCardHtml = '';
      if (!role || me?.spectator) {
        idCardHtml = `
          <div class="avalon-id-flip-scene" id="avalon-id-card">
            <div class="avalon-id-face avalon-id-face-back">
              <div class="id-covered-seal">👀</div>
              <div class="id-covered-title">观战席</div>
              <div class="id-covered-sub">下一局将自动分配骑士身份</div>
            </div>
          </div>
        `;
      } else {
        const frontHtml = P
          ? P.renderCardHtml(role.id, {
              size: 'full',
              visionHtml,
              footerTip: `<span id="avalon-autocover-tip">🙈 ${this.autoCoverRemainSec || 10}s 后自动盖住</span>`
            })
          : '';
        idCardHtml = `
          <div class="avalon-id-flip-scene${this.identityRevealed ? ' is-flipped' : ''}" id="avalon-id-card" title="点击翻开/盖住身份（10秒自动盖住防偷看）">
            <div class="avalon-id-flipper">
              <div class="avalon-id-face avalon-id-face-back">
                <div class="id-covered-seal">🕯️</div>
                <div class="id-covered-title">身份已盖住</div>
                <div class="id-covered-sub">👆 点击翻开查看形象与视野<br/>10 秒无操作自动盖住</div>
              </div>
              <div class="avalon-id-face avalon-id-face-front">
                ${frontHtml}
              </div>
            </div>
          </div>
        `;
      }

      // 2. Phase Action Panel
      let actionHtml = '';
      const quest = av.currentQuest;

      if (state.status === 'finished') {
        actionHtml = `
          <div class="avalon-action-panel">
            <div class="avalon-panel-head">
              <span class="avalon-panel-title">${
                state.winnerTeam === 'good' ? '🏆 正义阵营凯旋！' : '🔥 邪恶阵营获胜！'
              }</span>
            </div>
            <div class="avalon-panel-sub">${UI.escapeHtml(av.winReason || '所有骑士身份已公开')}</div>
          </div>
        `;
      } else if (state.phase === 'TEAM_PROPOSE') {
        const isCaptain = Boolean(me && av.captainId === me.id);
        if (isCaptain) {
          const req = quest?.requiredSize || 2;
          const chipsHtml = seated
            .map((p) => {
              const picked = this.selectedTeamIds.includes(p.id);
              return `
                <button type="button" class="knight-pick-chip${picked ? ' picked' : ''}" data-pick-knight="${p.id}">
                  <span>${p.avatar}</span>
                  <span>${UI.escapeHtml(p.nickname)}${p.id === me.id ? ' (我)' : ''}</span>
                  ${picked ? '<span>✓</span>' : ''}
                </button>
              `;
            })
            .join('');

          actionHtml = `
            <div class="avalon-action-panel">
              <div class="avalon-panel-head">
                <span class="avalon-panel-title">👑 你是本轮队长 · 挑选 ${req} 名出征骑士</span>
                <span class="avalon-panel-sub">已选 <strong>${this.selectedTeamIds.length} / ${req}</strong> 人${
                  quest?.failsRequired > 1 ? ' · 本轮保护：需 2 败才失败' : ''
                }</span>
              </div>
              <div class="avalon-knight-picker">${chipsHtml}</div>
              <div class="avalon-action-row">
                <button id="btn-avalon-clear-team" type="button" class="btn btn-wood btn-sm">清空重选</button>
                <button id="btn-avalon-propose" type="button" class="btn btn-avalon-navy btn-sm" ${
                  this.selectedTeamIds.length !== req ? 'disabled' : ''
                }>🛡️ 确认提名队伍（${this.selectedTeamIds.length}/${req}）</button>
              </div>
            </div>
          `;
        } else {
          actionHtml = `
            <div class="avalon-action-panel">
              <div class="avalon-panel-head">
                <span class="avalon-panel-title">⏳ 等待队长 ${UI.escapeHtml(av.captainName)} 组队</span>
                <span class="avalon-panel-sub">第 ${av.questNumber} 轮需选 ${quest?.requiredSize || 2} 人</span>
              </div>
              <div class="avalon-panel-sub">请按发言顺序讨论，队长提交队伍后全员秘密投票，再一起亮盾。</div>
            </div>
          `;
        }
      } else if (state.phase === 'TEAM_VOTE') {
        const teamNames = (av.proposedTeamIds || [])
          .map((id) => seated.find((p) => p.id === id)?.nickname || '')
          .filter(Boolean)
          .join('、');
        actionHtml = `
          <div class="avalon-action-panel">
            <div class="avalon-panel-head">
              <span class="avalon-panel-title">🗳️ 组队公投 · 提名队伍：${UI.escapeHtml(teamNames)}</span>
              <span class="avalon-panel-sub">半数以上赞成出发；超时默认赞成</span>
            </div>
            ${
              me?.spectator
                ? '<div class="avalon-panel-sub">👀 观战中，等待在座骑士完成投票...</div>'
                : av.hasSelected
                  ? `<div class="avalon-panel-sub avalon-submitted-note">✅ 已提交，等待其他人（已投票 ${av.selectedCount || 0}/${seated.length}）</div>`
                  : `
                    <div class="avalon-action-row">
                      <button id="btn-avalon-approve" type="button" class="btn btn-avalon-approve">🛡️ 举起金盾 · 赞成</button>
                      <button id="btn-avalon-reject" type="button" class="btn btn-avalon-reject">🛡️ 举起黑盾 · 反对</button>
                    </div>
                  `
            }
          </div>
        `;
      } else if (state.phase === 'QUEST_VOTE') {
        const onTeam = Boolean(me && av.proposedTeamIds.includes(me.id));
        actionHtml = `
          <div class="avalon-action-panel">
            <div class="avalon-panel-head">
              <span class="avalon-panel-title">⛵ 第 ${av.questNumber} 轮任务秘密执行中</span>
              <span class="avalon-panel-sub">超时默认投【任务成功】</span>
            </div>
            ${
              onTeam && !av.hasSelected
                ? `
                  <div class="avalon-action-row">
                    <button id="btn-avalon-open-quest-modal" type="button" class="btn btn-avalon-gold">✉️ 打开任务投票卡</button>
                  </div>
                `
                : onTeam && av.hasSelected
                  ? `<div class="avalon-panel-sub avalon-submitted-note">✅ 已提交，等待其他人（已投票 ${av.selectedCount || 0}/${av.proposedTeamIds.length}）</div>`
                  : `<div class="avalon-panel-sub">⏳ 出征队员正在秘密执行任务（已投票 ${av.selectedCount || 0}/${av.proposedTeamIds.length}），请等待结果公布...</div>`
            }
          </div>
        `;
      } else if (state.phase === 'ASSASSINATE') {
        actionHtml = `
          <div class="avalon-action-panel">
            <div class="avalon-panel-head">
              <span class="avalon-panel-title">🗡️ 终局刺杀阶段</span>
              <span class="avalon-panel-sub">正义已成 3 轮任务，邪恶阵营最后反击机会！</span>
            </div>
            ${
              av.isAssassin
                ? `
                  <div class="avalon-action-row">
                    <button id="btn-avalon-open-assassinate" type="button" class="btn btn-avalon-reject">🗡️ 打开刺杀目标面板</button>
                  </div>
                `
                : '<div class="avalon-panel-sub">⏳ 刺客正在从所有骑士中指认梅林，屏住呼吸！</div>'
            }
          </div>
        `;
      }

      // Preserve existing 3D flip card DOM when role/vision unchanged so flip transition stays silky-smooth
      const existingCard = document.getElementById('avalon-id-card');
      const existingActionPanel = this.els.dock.querySelector('.avalon-action-panel');
      if (existingCard && existingActionPanel && this.lastRenderedCardSig === cardSig) {
        existingCard.classList.toggle('is-flipped', this.identityRevealed);
        const temp = document.createElement('div');
        temp.innerHTML = actionHtml.trim();
        existingActionPanel.replaceWith(temp.firstElementChild);
      } else {
        this.lastRenderedCardSig = cardSig;
        this.els.dock.innerHTML = `${idCardHtml}${actionHtml}`;
        const idCard = document.getElementById('avalon-id-card');
        if (idCard && role && !me?.spectator) {
          idCard.addEventListener('click', () => {
            this.identityRevealed = !this.identityRevealed;
            window.PlatformSFX.cardFlip?.();
            idCard.classList.toggle('is-flipped', this.identityRevealed);
            if (this.identityRevealed) {
              this.startAutoCoverTimer();
            } else {
              this.clearAutoCoverTimer();
            }
            const cur = this.host.getState();
            if (cur?.avalon) this.renderSeats(cur, cur.avalon);
          });
        }
      }

      this.els.dock.querySelectorAll('[data-pick-knight]').forEach((btn) => {
        btn.addEventListener('click', () => this.toggleTeamMember(btn.dataset.pickKnight));
      });

      document.getElementById('btn-avalon-clear-team')?.addEventListener('click', () => {
        this.selectedTeamIds = [];
        this.render(this.host.getState());
      });
      document.getElementById('btn-avalon-propose')?.addEventListener('click', () => this.submitTeamProposal());
      document.getElementById('btn-avalon-approve')?.addEventListener('click', () => this.submitTeamVote(true));
      document.getElementById('btn-avalon-reject')?.addEventListener('click', () => this.submitTeamVote(false));
      document.getElementById('btn-avalon-open-quest-modal')?.addEventListener('click', () => {
        this.questModalDismissedKey = '';
        this.renderModals(this.host.getState(), this.host.getState()?.avalon);
      });
      document.getElementById('btn-avalon-open-assassinate')?.addEventListener('click', () => {
        this.assassinateModalDismissedKey = '';
        this.renderModals(this.host.getState(), this.host.getState()?.avalon);
      });
    },

    renderModals(state, av) {
      if (!av) return;
      const UI = window.PlatformUI;
      const key = this.getPhaseKey(state);
      const me = state.me;

      // 1. Private Quest Vote Modal
      const shouldShowQuest =
        state.status === 'playing' &&
        state.phase === 'QUEST_VOTE' &&
        me &&
        !me.spectator &&
        av.proposedTeamIds.includes(me.id) &&
        !av.hasSelected &&
        this.questModalDismissedKey !== key;

      if (shouldShowQuest) {
        const isGood = av.myRole?.camp === 'good';
        this.els.questModalTitle.textContent = `⛵ 第 ${av.questNumber} 轮任务 · 秘密投票`;
        this.els.questModalSub.textContent =
          av.currentQuest?.failsRequired > 1
            ? '本轮有保护机制：需出现 2 张失败才算失败。仅公布票数，不公开个人选择。'
            : '出现 1 张失败即任务失败。仅公布成功/失败票数，绝不公开个人选择。';
        this.els.btnQuestFail.disabled = isGood;
        this.els.questFailNote.textContent = isGood
          ? '正义阵营骑士只能投【任务成功】'
          : '暗中破坏本次任务！';
        this.els.modalQuest.classList.remove('hidden');
      } else {
        this.els.modalQuest.classList.add('hidden');
      }

      // 2. Assassin Modal
      const shouldShowAssassinate =
        state.status === 'playing' &&
        state.phase === 'ASSASSINATE' &&
        av.isAssassin &&
        this.assassinateModalDismissedKey !== key;

      if (shouldShowAssassinate) {
        const seated = (state.players || []).filter((p) => !p.spectator && p.id !== me.id);
        this.els.assassinateGrid.innerHTML = '';
        seated.forEach((p) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `assassinate-target-btn${this.selectedAssassinateId === p.id ? ' selected' : ''}`;
          btn.innerHTML = `<span style="font-size:22px">${p.avatar}</span><span>${UI.escapeHtml(p.nickname)}</span>`;
          btn.addEventListener('mouseenter', () => {
            this.hoveredAssassinateId = p.id;
            this.updateAssassinSilhouette(p.id);
          });
          btn.addEventListener('mouseleave', () => {
            this.hoveredAssassinateId = null;
            this.updateAssassinSilhouette(this.selectedAssassinateId);
          });
          btn.addEventListener('click', () => {
            this.selectedAssassinateId = p.id;
            this.updateAssassinSilhouette(p.id);
            this.els.assassinateGrid.querySelectorAll('.assassinate-target-btn').forEach((b) => b.classList.remove('selected'));
            btn.classList.add('selected');
            this.els.btnAssassinateConfirm.disabled = false;
          });
          this.els.assassinateGrid.appendChild(btn);
        });
        this.els.btnAssassinateConfirm.disabled = !this.selectedAssassinateId;
        this.els.modalAssassinate.classList.remove('hidden');
      } else {
        this.els.modalAssassinate.classList.add('hidden');
      }
    },

    updateCountdowns(state) {
      const av = state?.avalon;
      if (!state || state.status !== 'playing' || !av?.phaseTimer) {
        this.els.topCountdownPill.classList.add('hidden');
        return;
      }
      const nowServer = Date.now() + this.host.getClockOffset();
      const remainSec = Math.max(0, Math.ceil((av.phaseTimer.expiresAt - nowServer) / 1000));
      const urgent = remainSec <= 10;

      const phasePrefix =
        state.phase === 'TEAM_PROPOSE'
          ? '👑 组队'
          : state.phase === 'TEAM_VOTE'
            ? '🗳️ 公投'
            : state.phase === 'QUEST_VOTE'
              ? '⛵ 任务'
              : '🗡️ 刺杀';

      this.els.topCountdownPill.classList.remove('hidden');
      this.els.topCountdownPill.textContent = `${phasePrefix} ${remainSec}s`;
      this.els.topCountdownPill.classList.toggle('countdown-urgent', urgent);

      const inlineTimer = document.getElementById('avalon-inline-timer');
      if (inlineTimer) {
        inlineTimer.textContent = `⏱️ ${remainSec}s`;
        inlineTimer.classList.toggle('countdown-urgent', urgent);
      }

      if (this.els.questModalTimer && state.phase === 'QUEST_VOTE') {
        this.els.questModalTimer.textContent = `⏱️ 剩余 ${remainSec}s（超时默认成功）`;
        this.els.questModalTimer.classList.toggle('countdown-urgent', urgent);
      }

      const tickKey = `${av.phaseTimer.phase}_${remainSec}`;
      if (remainSec > 0 && remainSec <= 10 && this.lastTickSecond !== tickKey) {
        this.lastTickSecond = tickKey;
        window.PlatformSFX.tick(remainSec <= 3);
      }
    },

    toggleTeamMember(playerId) {
      const state = this.host.getState();
      const req = state?.avalon?.currentQuest?.requiredSize || 2;
      const idx = this.selectedTeamIds.indexOf(playerId);
      if (idx !== -1) {
        this.selectedTeamIds.splice(idx, 1);
      } else {
        if (this.selectedTeamIds.length >= req) {
          window.PlatformUI.showToast(`本轮任务最多只能选择 ${req} 名队员`, 'warn', 1800);
          return;
        }
        this.selectedTeamIds.push(playerId);
      }
      window.PlatformSFX.voteCast();
      this.render(state);
    },

    async submitTeamProposal() {
      const res = await this.host.emitGameAction('propose_team', {
        teamIds: [...this.selectedTeamIds]
      });
      if (!res.ok) window.PlatformUI.showToast(res.error, 'danger');
    },

    async submitTeamVote(approve) {
      const btnApprove = document.getElementById('btn-avalon-approve');
      const btnReject = document.getElementById('btn-avalon-reject');
      if (btnApprove) btnApprove.disabled = true;
      if (btnReject) btnReject.disabled = true;
      const res = await this.host.emitGameAction('vote_team', { approve });
      if (!res.ok) {
        if (btnApprove) btnApprove.disabled = false;
        if (btnReject) btnReject.disabled = false;
        window.PlatformUI.showToast(res.error, 'danger');
      }
    },

    async submitQuestVote(success) {
      this.els.btnQuestSuccess.disabled = true;
      this.els.btnQuestFail.disabled = true;
      this.els.waxSealFx?.classList.remove('hidden');

      const seal = this.pendingSeal = Symbol();
      const res = await this.host.emitGameAction('vote_quest', { success });
      if (seal !== this.pendingSeal) return;
      this.sealTimer = setTimeout(() => {
        this.els.waxSealFx?.classList.add('hidden');
        this.els.btnQuestSuccess.disabled = false;
        if (!res.ok) {
          window.PlatformUI.showToast(res.error, 'danger');
        } else {
          this.els.modalQuest.classList.add('hidden');
          window.PlatformUI.showToast('已提交，等待其他人', 'success', 2200);
        }
      }, 420);
    },

    async submitAssassinate() {
      if (!this.selectedAssassinateId) return;
      const res = await this.host.emitGameAction('assassinate', {
        targetPlayerId: this.selectedAssassinateId
      });
      if (!res.ok) {
        window.PlatformUI.showToast(res.error, 'danger');
      } else {
        this.els.modalAssassinate.classList.add('hidden');
        this.selectedAssassinateId = null;
      }
    },

    renderGameOverStandings(state) {
      const UI = window.PlatformUI;
      const av = state.avalon || {};
      const isGoodWin = state.winnerTeam === 'good';
      const revealed = av.revealedRoles || {};

      const rowsHtml = (state.players || [])
        .map((p) => {
          const role = revealed[p.id];
          const isWinner = role && role.camp === state.winnerTeam;
          const roleHtml = role
            ? `<span class="stat-chip" style="background:${
                role.camp === 'good' ? '#dbeafe;color:#1e3a8a' : '#fee2e2;color:#991b1b'
              }">${role.icon} ${role.name}（${role.camp === 'good' ? '正义' : '邪恶'}）</span>`
            : '<span class="stat-chip">👀 观战</span>';
          return `
            <div class="standing-row${isWinner ? ' winner' : ''}">
              <span>${p.avatar} ${UI.escapeHtml(p.nickname)}</span>
              <span class="standing-stats">${roleHtml}</span>
            </div>
          `;
        })
        .join('');

      return {
        avatar: isGoodWin ? '🛡️' : '🗡️',
        title: isGoodWin ? '🏆 正义阵营获胜！' : '🔥 邪恶阵营获胜！',
        subtitle: av.winReason || `第 ${state.roundNumber} 局结束，所有骑士身份已揭晓`,
        rowsHtml
      };
    },

    onSocketEvent(eventName, payload) {
      const UI = window.PlatformUI;
      switch (eventName) {
        case 'avalon_vote_result':
          this.animateShieldReveal = true;
          this.lastUniformSeatSig = '';
          this.voteRevealHoldUntil = Date.now() + 2200;
          clearTimeout(this.voteRevealTimer);
          this.voteRevealTimer = setTimeout(() => {
            this.voteRevealHoldUntil = 0;
            this.lastUniformSeatSig = '';
            const cur = this.host?.getState?.();
            if (cur?.gameType === 'avalon' && cur.avalon) {
              this.renderSeats(cur, cur.avalon);
            }
          }, 2250);
          window.PlatformSFX.shieldReveal?.();
          UI.showToast(
            payload.approved
              ? `🛡️ 全员亮盾：通过（金盾 ${payload.approveIds.length} : 黑盾 ${payload.rejectIds.length}），出征！`
              : `🛡️ 全员亮盾：否决（连续否决 ${payload.rejectStreak}/5）`,
            payload.approved ? 'success' : 'warn',
            3600
          );
          break;
        case 'avalon_quest_result':
          if (payload.result === 'success') {
            window.PlatformSFX.questSuccess();
            UI.showToast(
              `🏆 第 ${payload.questNumber} 轮任务成功！（成功 ${payload.successCount} / 失败 ${payload.failCount}）`,
              'success',
              4200
            );
          } else {
            window.PlatformSFX.questFail();
            UI.showToast(
              `🔥 第 ${payload.questNumber} 轮任务失败！（成功 ${payload.successCount} / 失败 ${payload.failCount}）`,
              'danger',
              4200
            );
          }
          break;
        case 'avalon_assassinate_result':
          this.stopAssassinSweep();
          this.els.assassinVeil?.classList.add('hidden');
          window.PlatformSFX.daggerDrop?.();
          this.playDaggerFx();
          UI.showToast(
            payload.hitMerlin
              ? `🗡️ 刺客刺中梅林（${payload.targetName}）！邪恶阵营反败为胜！`
              : `🛡️ 刺客刺中 ${payload.targetName}（${payload.targetRoleName}），正义阵营守住梅林获胜！`,
            payload.hitMerlin ? 'danger' : 'success',
            5000
          );
          break;
      }
    }
  };
})();
