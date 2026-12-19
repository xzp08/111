(() => {
  const socket = io();
  const UI = window.PlatformUI;
  const SFX = window.PlatformSFX;

  const NICKNAME_KEY = 'platform_nickname_v1';
  const SESSION_KEY = 'platform_session_v1';
  const LEGACY_SESSION_KEY = 'bombcat_session_v1';
  const URL_PARAMS = new URLSearchParams(window.location.search);
  const IS_DEBUG_QUERY = URL_PARAMS.get('debug') === '1';

  // ==================== PLATFORM STATE ====================
  let gameCatalog = [];
  let selectedGameId = 'bomb_cat';
  let roomState = null;
  let activeGameClient = null;
  let serverClockOffsetMs = 0;
  let lastFinishedRoundCelebrated = 0;
  let lastQrCodeRendered = '';

  const $ = (id) => document.getElementById(id);

  // ==================== SHARED PLATFORM DOM BINDINGS ====================
  const els = {
    app: $('app'),
    confettiLayer: $('confetti-layer'),

    // Screens
    screenHome: $('screen-home'),
    screenLobby: $('screen-lobby'),
    screenGame: $('screen-game'),

    // Home / Platform Game Hall
    inputNickname: $('input-nickname'),
    inputRoomCode: $('input-room-code'),
    btnJoinRoom: $('btn-join-room'),
    hallCatalogView: $('hall-catalog-view'),
    gameHallGrid: $('game-hall-grid'),
    gameEntryPanel: $('game-entry-panel'),
    btnBackHall: $('btn-back-hall'),
    btnHomeRules: $('btn-home-rules'),
    entryGameIcon: $('entry-game-icon'),
    entryGameTitle: $('entry-game-title'),
    entryGameSubtitle: $('entry-game-subtitle'),
    btnCreateRoom: $('btn-create-room'),

    // Shared Lobby
    lobbyGameBadge: $('lobby-game-badge'),
    lobbyRoomCode: $('lobby-room-code'),
    btnCopyCode: $('btn-copy-code'),
    btnCopyLink: $('btn-copy-link'),
    lobbyQrCard: $('lobby-qr-card'),
    lobbyQrImg: $('lobby-qr-img'),
    btnLobbyLeave: $('btn-lobby-leave'),
    lobbyCountText: $('lobby-count-text'),
    btnAddBot: $('btn-add-bot'),
    btnLobbyRules: $('btn-lobby-rules'),
    lobbySettingsBar: $('lobby-settings-bar'),
    lobbyPlayersGrid: $('lobby-players-grid'),
    btnStartGame: $('btn-start-game'),
    lobbyWaitTip: $('lobby-wait-tip'),

    // Shared Game Frame & Topbar
    btnTopbarCode: $('btn-topbar-code'),
    gameRoomCode: $('game-room-code'),
    gameNameBadge: $('game-name-badge'),
    gameRoundBadge: $('game-round-badge'),
    gameAliveBadge: $('game-alive-badge'),
    topCountdownPill: $('top-countdown-pill'),
    btnSoundToggle: $('btn-sound-toggle'),
    btnGameRules: $('btn-game-rules'),
    btnMobileLog: $('btn-mobile-log'),
    btnGameLeave: $('btn-game-leave'),
    opponentsLayer: $('opponents-layer'),
    selfSeatBadge: $('self-seat-badge'),
    spectatorsPill: $('spectators-pill'),

    // Shared Quick Emotes & Sidebar
    emoteBar: $('emote-bar'),
    btnPhraseToggle: $('btn-phrase-toggle'),
    phrasePopover: $('phrase-popover'),
    sidebarBackdrop: $('sidebar-backdrop'),
    sidebarPanel: $('sidebar-panel'),
    btnCloseSidebar: $('btn-close-sidebar'),
    tabBtnGuide: $('tab-btn-guide'),
    logList: $('log-list'),

    // Shared Modals
    modalGameover: $('modal-gameover'),
    gameoverAvatar: $('gameover-avatar'),
    gameoverTitle: $('gameover-title'),
    gameoverSubtitle: $('gameover-subtitle'),
    gameoverStandings: $('gameover-standings'),
    btnRematch: $('btn-rematch'),
    btnBackLobby: $('btn-back-lobby'),

    modalRules: $('modal-rules'),
    rulesModalTitle: $('rules-modal-title'),
    rulesModalBody: $('rules-modal-body'),
    btnRulesClose: $('btn-rules-close')
  };

  // ==================== STORAGE & SOCKET HELPERS ====================
  function saveNickname(name) {
    try {
      if (name) localStorage.setItem(NICKNAME_KEY, name);
    } catch (_) {}
  }

  function loadNickname() {
    try {
      return localStorage.getItem(NICKNAME_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function saveSession(data) {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(data));
      if (data?.nickname) saveNickname(data.nickname);
    } catch (_) {}
  }

  function loadSession() {
    try {
      const raw =
        sessionStorage.getItem(SESSION_KEY) || sessionStorage.getItem(LEGACY_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function clearSession() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
      sessionStorage.removeItem(LEGACY_SESSION_KEY);
    } catch (_) {}
  }

  function emitAsync(event, payload = {}) {
    return new Promise((resolve) => {
      socket.emit(event, payload, (res) => {
        resolve(res || { ok: false, error: '连接超时，请重试' });
      });
    });
  }

  function emitGameAction(action, payload = {}) {
    return emitAsync('game_action', { action, ...payload });
  }

  function showScreen(name) {
    els.screenHome.classList.toggle('active', name === 'home');
    els.screenLobby.classList.toggle('active', name === 'lobby');
    els.screenGame.classList.toggle('active', name === 'game');
  }

  function openMobileSidebar(open) {
    els.sidebarPanel.classList.toggle('open', open);
    els.sidebarBackdrop.classList.toggle('hidden', !open);
  }

  function updateSoundButton() {
    const enabled = SFX.isEnabled();
    els.btnSoundToggle.textContent = enabled ? '🔊 音效' : '🔇 静音';
    els.btnSoundToggle.classList.toggle('is-muted', !enabled);
  }

  function getSeatAnchorElement(playerId) {
    if (!roomState || !playerId) return null;
    if (roomState.me && roomState.me.id === playerId) return els.selfSeatBadge;
    return els.opponentsLayer.querySelector(`[data-player-id="${playerId}"]`);
  }

  async function kickOfflinePlayer(targetPlayerId) {
    const res = await emitAsync('kick_player', { targetPlayerId });
    if (!res.ok) UI.showToast(res.error, 'danger');
  }

  // ==================== PLATFORM HOST INTERFACE FOR GAME CLIENTS ====================
  const platformHost = {
    getState: () => roomState,
    emitAsync,
    emitGameAction,
    getClockOffset: () => serverClockOffsetMs,
    isDebugQuery: () => IS_DEBUG_QUERY,
    getSeatAnchorElement,
    kickOfflinePlayer
  };

  function initRegisteredGameClients() {
    Object.values(window.GameClients || {}).forEach((client) => {
      if (typeof client.init === 'function') {
        client.init(platformHost);
      }
      if (typeof client.setVisible === 'function') {
        client.setVisible(false);
      }
    });
  }

  function activateGameClient(gameType) {
    const target = (window.GameClients || {})[gameType] || null;
    if (activeGameClient === target) {
      if (activeGameClient?.setVisible) activeGameClient.setVisible(true);
      return activeGameClient;
    }
    Object.values(window.GameClients || {}).forEach((client) => {
      if (typeof client.setVisible === 'function') {
        client.setVisible(client === target);
      }
    });
    activeGameClient = target;
    return activeGameClient;
  }

  // ==================== RULES CONTENT PER GAME ====================
  function getRulesContent(gameId) {
    if (gameId === 'banquet_bell') {
      return {
        title: '🔔 宴会抢铃 · 玩法说明',
        html: `
          <ul>
            <li><strong>2–6 人即时抢铃：</strong>共 56 张原创宴会果实牌（火焰果 / 冰晶果 / 星星果 / 月亮果，每种果实 1–5 个分别 5/3/3/2/1 张），开局均分给所有玩家面朝下放置。</li>
            <li><strong>轮流翻牌：</strong>轮到你时点击暗牌堆或左下角「翻一张牌」将顶牌翻开放到面前弃牌堆（15 秒未翻系统自动代翻）。</li>
            <li><strong>眼疾手快拍金铃：</strong>任何时刻只要<strong>场上所有翻开的顶牌中，任一种果实合计恰好 5 个</strong>，立即拍响金铃（点击大金铃或按<strong>空格键 Space</strong>）！系统不会提前提示。</li>
            <li><strong>拍对与拍错：</strong>最先拍对者收走桌上所有弃牌洗入自己暗牌堆底；拍错（未凑齐 5 个或翻牌后不足 100ms 抢拍）需从暗牌顶向其余存活玩家各罚 1 张牌！</li>
            <li><strong>淘汰与胜利：</strong>暗牌为空但面前仍有弃牌时仍可继续拍铃；两堆牌均清空时出局。仅剩 1 人或有人集齐全部 56 张牌即获胜！</li>
          </ul>
        `
      };
    }

    if (gameId === 'freak_games') {
      return {
        title: '🏆 怪咖运动会 · 玩法说明',
        html: `
          <ul>
            <li><strong>蛇形选秀（2–6 人）：</strong>36 名原创怪咖选手！每批公开 <code>2 × 人数</code> 名选手，按正序→逆序蛇形挑选。3–6 人局选 2 批（每人 4 名）；2 人局选 4 批（每人 8 名）。</li>
            <li><strong>四场大乱斗：</strong>依次在 <strong>平稳 → 狂野 → 平稳 → 狂野</strong> 赛道进行 4 场 30 格竞速。金牌分 <strong>3 / 4 / 4 / 5</strong>，银牌分 <strong>2 / 3 / 3 / 4</strong>，累计总分最高者夺冠！</li>
            <li><strong>秘密派人：</strong>每场开始前秘密派出本场选手（2 人局每场派 2 名，3–6 人局每场派 1 名），全员提交后统一揭晓；派过的选手本届不能重复出场。</li>
            <li><strong>狂野赛道特殊格：</strong>⭐ <strong>星格</strong>（+1 分）、💥 <strong>绊倒格</strong>（跳过下次移动）、⏩ <strong>箭头格</strong>（传送到指定格，注意 19→14 是反向陷阱！）。</li>
            <li><strong>能力结算：</strong>同时触发时当前回合选手优先，其余顺时针。需要选择的交互弹窗限时 30 秒（可在等待室切换 15 秒），超时默认不发动。</li>
          </ul>
        `
      };
    }

    if (gameId === 'avalon') {
      return {
        title: '🛡️ 圆桌骑士（阿瓦隆）· 玩法说明',
        html: `
          <ul>
            <li><strong>阵营对抗（5–10 人）：</strong>玩家秘密分为<strong>正义蓝方</strong>（梅林、派西维尔、忠臣）与<strong>邪恶红方</strong>（莫甘娜、刺客、奥伯伦、爪牙、莫德雷德）。</li>
            <li><strong>视野秘密隔离：</strong>梅林能看到除莫德雷德外的所有坏人；派西维尔能看到梅林与莫甘娜但分不清真假；坏人互相可见（奥伯伦除外，彼此互不可见）；忠臣无视野。</li>
            <li><strong>5 轮任务流程：</strong>每轮由队长按人数表挑选队员 → 全员公开投票赞成/反对（超过半数通过，连续 5 次被否决则坏人直接获胜）→ 出发队员私下投成功/失败（好人只能投成功）。</li>
            <li><strong>任务判定：</strong>出现 1 张失败即任务失败；<strong>7 人及以上第 4 轮任务需 2 张失败才算失败</strong>。结算仅公布成功/失败票数，绝不公布个人投票。</li>
            <li><strong>胜负与刺杀：</strong>先累计 3 次任务失败则坏人立即获胜；先累计 3 次任务成功则进入<strong>刺杀阶段</strong>，刺客指认 1 人——指中梅林则坏人反败为胜，指错则好人获胜！</li>
            <li><strong>每阶段倒计时：</strong>组队 90 秒（超时随机组队）、公投 30 秒（超时默认赞成）、任务投票 30 秒（超时默认成功）。</li>
          </ul>
        `
      };
    }

    return {
      title: '💣 拆弹猫 · 玩法说明',
      html: `
        <ul>
          <li><strong>开局发牌：</strong>每人 1 张【拆除】+ 7 张随机牌；牌堆洗入（玩家数 - 1）张【爆炸猫】与 2 张【拆除】。</li>
          <li><strong>回合流程：</strong>轮到你时可出任意张功能牌，最后必须抽 1 张牌结束回合（打出【跳过】或【攻击】则免抽）。</li>
          <li><strong>倒计时与防卡局：</strong>每回合限时 60 秒（可在等待室切换 30 秒快节奏），超时自动抽 1 张；抽到爆炸猫拆除放回限时 20 秒，超时默认放回牌堆顶部。</li>
          <li><strong>拆弹与出局：</strong>抽到【爆炸猫】时自动使用【拆除】，并秘密选择放回位置；没有【拆除】立即出局！</li>
          <li><strong>攻击叠加：</strong>打出【攻击】结束当前回合，下家待行动次数 = 你当前待行动次数 + 1（可连环反击叠加）。</li>
          <li><strong>否决窗口：</strong>功能牌和猫咪组合触发 5 秒（或 3 秒）否决窗口，所有人可出【否决】；奇数次取消、偶数次恢复（不可否决拆除和爆炸猫）。</li>
          <li><strong>猫咪组合：</strong>2 张相同猫咪可随机偷 1 张牌；3 张相同猫咪可指定牌名索要（对方没有则扑空且组合牌照常消耗）。</li>
          <li><strong>快捷操作：</strong>支持双击单张牌直接打出、右上角一键自动理牌、单人或凑不齐人数时房主可添加 AI 电脑陪玩！</li>
        </ul>
      `
    };
  }

  function openRulesModal(gameId) {
    const targetId = gameId || roomState?.gameType || selectedGameId || 'bomb_cat';
    const info = getRulesContent(targetId);
    els.rulesModalTitle.textContent = info.title;
    els.rulesModalBody.innerHTML = info.html;
    els.modalRules.classList.remove('hidden');
  }

  // ==================== PLATFORM GAME HALL ====================
  async function loadGameCatalog() {
    try {
      const res = await fetch('/api/games');
      const data = await res.json();
      gameCatalog = data.games || [];
    } catch (_) {
      gameCatalog = [
        {
          id: 'bomb_cat',
          name: '拆弹猫',
          subtitle: '4–8 人实时联机桌面卡牌',
          description: '抽牌避雷、否决反制、攻击叠加、猫咪组合，活到最后即获胜。',
          icon: '💣🐱',
          minPlayers: 4,
          maxPlayers: 8,
          comingSoon: false,
          badge: '热门经典'
        }
      ];
    }
    renderGameHall();
  }

  const DOOR_EMBLEM_SVGS = {
    bomb_cat: `<svg viewBox="0 0 80 80" width="66" height="66" fill="none" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="40" cy="50" rx="19" ry="15" fill="#f2cf7e" stroke="#1b1108" stroke-width="3"/>
      <ellipse cx="21" cy="31" rx="7.5" ry="10" transform="rotate(-18 21 31)" fill="#f2cf7e" stroke="#1b1108" stroke-width="2.8"/>
      <ellipse cx="34" cy="22" rx="7" ry="10" transform="rotate(-6 34 22)" fill="#f2cf7e" stroke="#1b1108" stroke-width="2.8"/>
      <ellipse cx="47" cy="22" rx="7" ry="10" transform="rotate(6 47 22)" fill="#f2cf7e" stroke="#1b1108" stroke-width="2.8"/>
      <ellipse cx="59" cy="31" rx="7.5" ry="10" transform="rotate(18 59 31)" fill="#f2cf7e" stroke="#1b1108" stroke-width="2.8"/>
      <circle cx="40" cy="49" r="5" fill="#b83242"/>
    </svg>`,
    avalon: `<svg viewBox="0 0 80 80" width="84" height="84" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="40" cy="40" r="32" stroke="#a8d2ff" stroke-width="3.5" stroke-dasharray="6 4"/>
      <circle cx="40" cy="40" r="24" fill="#132238" stroke="#d8a94b" stroke-width="2.8"/>
      <circle cx="40" cy="40" r="14" stroke="#6eb8ff" stroke-width="1.5" opacity="0.55"/>
      <path d="M40 8 L44 54 L40 72 L36 54 Z" fill="#f1f5f9" stroke="#0c1522" stroke-width="1.6"/>
      <path d="M23 26 H57" stroke="#f2cf7e" stroke-width="6" stroke-linecap="round"/>
      <circle cx="40" cy="11" r="5" fill="#d8a94b" stroke="#0c1522" stroke-width="1.5"/>
      <circle cx="40" cy="26" r="4" fill="#7ec0ff"/>
    </svg>`,
    freak_games: `<svg viewBox="0 0 80 80" width="76" height="76" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="40" cy="40" r="32" fill="#78350f" stroke="#fef08a" stroke-width="3.2"/>
      <path d="M24 22 H56 V34 C56 45 49 52 40 52 C31 52 24 45 24 34 Z" fill="#facc15" stroke="#1c1006" stroke-width="3"/>
      <path d="M24 26 H16 C16 36 20 40 26 40 M56 26 H64 C64 36 60 40 54 40" stroke="#fde047" stroke-width="3.5" stroke-linecap="round"/>
      <rect x="35" y="52" width="10" height="8" fill="#f59e0b" stroke="#1c1006" stroke-width="2.5"/>
      <rect x="27" y="60" width="26" height="6" rx="2" fill="#fef08a" stroke="#1c1006" stroke-width="2.5"/>
      <polygon points="40,26 42.5,32 49,32.5 44,36.5 45.5,43 40,39.5 34.5,43 36,36.5 31,32.5 37.5,32" fill="#fffbeb"/>
    </svg>`,
    banquet_bell: `<svg viewBox="0 0 80 80" width="76" height="76" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="40" cy="40" r="32" fill="#4a0f19" stroke="#fde68a" stroke-width="3.2"/>
      <ellipse cx="40" cy="59" rx="22" ry="6.5" fill="#78350f" stroke="#1a0905" stroke-width="2.5"/>
      <path d="M21 56 C21 37 29 26 40 26 C51 26 59 37 59 56 Z" fill="#facc15" stroke="#1a0905" stroke-width="2.8"/>
      <path d="M28 50 C28 38 33 32 39 30" stroke="#fffbeb" stroke-width="3.5" stroke-linecap="round" opacity="0.8"/>
      <rect x="37" y="19" width="6" height="7" rx="2" fill="#ca8a04" stroke="#1a0905" stroke-width="2"/>
      <ellipse cx="40" cy="18.5" rx="8" ry="3.5" fill="#fef08a" stroke="#1a0905" stroke-width="2.2"/>
      <path d="M16 32 L21 35 M64 32 L59 35 M19 22 L24 26 M61 22 L56 26" stroke="#fde68a" stroke-width="2.5" stroke-linecap="round"/>
    </svg>`,
    locked: `<svg viewBox="0 0 80 80" width="60" height="60" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M24 38 V26 C24 15 56 15 56 26 V38" stroke="#cbd5e1" stroke-width="6.5" stroke-linecap="round"/>
      <rect x="16" y="35" width="48" height="34" rx="6" fill="#9c7a3c" stroke="#1a1206" stroke-width="3.5"/>
      <rect x="21" y="40" width="38" height="24" rx="3" fill="#7d602a" stroke="#d8a94b" stroke-width="1.5"/>
      <circle cx="40" cy="49" r="4.5" fill="#120c04"/>
      <path d="M40 53 V60" stroke="#120c04" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`,
    chains: `<svg class="door-iron-chains" viewBox="0 0 220 220" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M-10 38 L230 198" stroke="#64748b" stroke-width="9" stroke-dasharray="12 7" stroke-linecap="round"/>
      <path d="M-10 38 L230 198" stroke="#0f172a" stroke-width="3" stroke-dasharray="4 15"/>
      <path d="M230 38 L-10 198" stroke="#64748b" stroke-width="9" stroke-dasharray="12 7" stroke-linecap="round"/>
      <path d="M230 38 L-10 198" stroke="#0f172a" stroke-width="3" stroke-dasharray="4 15"/>
    </svg>`
  };

  function renderGameHall() {
    els.gameHallGrid.innerHTML = '';

    gameCatalog.forEach((game) => {
      const doorKind = game.comingSoon
        ? 'door-iron'
        : game.id === 'bomb_cat'
        ? 'door-wood'
        : game.id === 'freak_games'
        ? 'door-stadium'
        : game.id === 'banquet_bell'
        ? 'door-banquet'
        : 'door-stone';
      const emblemSvg = DOOR_EMBLEM_SVGS[game.id] || DOOR_EMBLEM_SVGS.avalon;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `castle-door-tile ${doorKind}${game.comingSoon ? ' coming-soon' : ''}`;
      card.dataset.gameId = game.id;
      card.innerHTML = `
        <div class="door-frame">
          <div class="door-interior-glow"></div>
          <div class="door-leaf">
            ${doorKind === 'door-stone' ? '<div class="door-stone-rivets"></div>' : ''}
            ${doorKind === 'door-iron' ? DOOR_EMBLEM_SVGS.chains : ''}
            <div class="door-strap top"></div>
            <div class="door-strap bot"></div>
            <div class="door-emblem">${emblemSvg}</div>
            <div class="door-ring"></div>
          </div>
          <div class="door-bottom-seam"></div>
        </div>
        <div class="door-plaque">
          <div class="door-plaque-head">
            <h3 class="door-plaque-title">${UI.escapeHtml(game.name)}</h3>
            <span class="door-plaque-badge">${game.minPlayers}–${game.maxPlayers} 人</span>
          </div>
          <p class="door-plaque-desc">${UI.escapeHtml(game.description || game.subtitle || '')}</p>
          <div class="door-plaque-cta">
            ${game.comingSoon ? '⏳ 门扉紧锁 · 敬请期待' : '推门进入大厅 →'}
          </div>
        </div>
      `;

      card.addEventListener('click', () => {
        if (game.comingSoon) {
          UI.showToast(`「${game.name}」的门扉尚未开启，敬请期待！`, 'info', 2600);
          return;
        }
        if (card.classList.contains('door-opening')) return;
        card.classList.add('door-opening');
        SFX.doorOpen?.();
        setTimeout(() => {
          card.classList.remove('door-opening');
          openGameEntryPanel(game.id);
        }, 320);
      });
      els.gameHallGrid.appendChild(card);
    });

    // Locked Iron Gate placeholder card
    const placeholder = document.createElement('div');
    placeholder.className = 'castle-door-tile door-iron coming-soon placeholder-tile';
    placeholder.innerHTML = `
      <div class="door-frame">
        <div class="door-interior-glow"></div>
        <div class="door-leaf">
          ${DOOR_EMBLEM_SVGS.chains}
          <div class="door-strap top"></div>
          <div class="door-strap bot"></div>
          <div class="door-emblem">${DOOR_EMBLEM_SVGS.locked}</div>
          <div class="door-ring"></div>
        </div>
      </div>
      <div class="door-plaque">
        <div class="door-plaque-head">
          <h3 class="door-plaque-title">敬请期待</h3>
          <span class="door-plaque-badge">已上锁</span>
        </div>
        <p class="door-plaque-desc">狼人杀、谁是卧底等更多聚会密室正在建造中，新模块注册即可解锁开门。</p>
        <div class="door-plaque-cta">🔒 铁门紧锁 · 敬请期待</div>
      </div>
    `;
    els.gameHallGrid.appendChild(placeholder);
  }

  function openGameEntryPanel(gameId) {
    const game = gameCatalog.find((g) => g.id === gameId);
    if (!game || game.comingSoon) return;
    selectedGameId = game.id;
    els.entryGameIcon.textContent = game.icon;
    els.entryGameTitle.textContent = game.name;
    els.entryGameSubtitle.textContent = `${game.minPlayers}–${game.maxPlayers} 人 · ${game.subtitle}`;
    els.btnCreateRoom.textContent = `${game.id === 'avalon' ? '🏰' : game.id === 'freak_games' ? '🏆' : game.id === 'banquet_bell' ? '🔔' : '🐾'} 创建「${game.name}」房间`;
    els.hallCatalogView.classList.add('hidden');
    els.gameEntryPanel.classList.remove('hidden');
  }

  function showGameCatalogView() {
    els.gameEntryPanel.classList.add('hidden');
    els.hallCatalogView.classList.remove('hidden');
  }

  // ==================== SHARED ROOM ACTIONS ====================
  async function handleCreateRoom() {
    const nickname = els.inputNickname.value.trim();
    if (!nickname) {
      UI.showToast('请先输入你的昵称', 'warn');
      els.inputNickname.focus();
      return;
    }
    saveNickname(nickname);
    els.btnCreateRoom.disabled = true;
    const res = await emitAsync('create_room', { nickname, gameType: selectedGameId });
    els.btnCreateRoom.disabled = false;
    if (!res.ok) {
      UI.showToast(res.error, 'danger');
      return;
    }
    saveSession({
      roomCode: res.roomCode,
      gameType: res.gameType,
      nickname: res.nickname,
      token: res.token
    });
    UI.showToast(`房间 ${res.roomCode} 创建成功！`, 'success');
  }

  async function handleJoinRoom(overrideCode, overrideNick, overrideToken) {
    const nickname = (overrideNick ?? els.inputNickname.value).trim();
    const roomCode = (overrideCode ?? els.inputRoomCode.value).trim().toUpperCase();
    if (!nickname) {
      UI.showToast('请先输入你的昵称', 'warn');
      els.inputNickname.focus();
      return;
    }
    if (!roomCode || roomCode.length < 4) {
      UI.showToast('请输入 6 位房间码', 'warn');
      els.inputRoomCode.focus();
      return;
    }
    saveNickname(nickname);
    els.btnJoinRoom.disabled = true;
    const res = await emitAsync('join_room', {
      roomCode,
      nickname,
      token: overrideToken || undefined
    });
    els.btnJoinRoom.disabled = false;
    if (!res.ok) {
      UI.showToast(res.error, 'danger');
      return;
    }
    saveSession({
      roomCode: res.roomCode,
      gameType: res.gameType,
      nickname: res.nickname,
      token: res.token
    });
    UI.showToast(
      res.reconnected ? `欢迎回来！已恢复座位与对局状态` : `成功加入房间 ${res.roomCode}`,
      'success'
    );
  }

  async function handleLeaveRoom() {
    await emitAsync('leave_room');
    clearSession();
    Object.values(window.GameClients || {}).forEach((c) => c.resetRoomTracking?.());
    roomState = null;
    lastQrCodeRendered = '';
    els.app.className = 'theme-bomb-cat';
    els.modalGameover.classList.add('hidden');
    UI.stopConfetti(els.confettiLayer);
    openMobileSidebar(false);
    showGameCatalogView();
    showScreen('home');
  }

  async function handleAddBot() {
    els.btnAddBot.disabled = true;
    const res = await emitAsync('add_bot');
    els.btnAddBot.disabled = false;
    if (!res.ok) UI.showToast(res.error, 'danger');
    else UI.showToast(`🤖 ${res.nickname} 加入了房间`, 'info', 2000);
  }

  async function handleRemoveBot(targetPlayerId) {
    const res = await emitAsync('remove_bot', { targetPlayerId });
    if (!res.ok) UI.showToast(res.error, 'danger');
  }

  async function handleUpdateSettings(patch) {
    const res = await emitAsync('update_settings', patch);
    if (!res.ok) UI.showToast(res.error, 'danger');
  }

  async function handleStartGame() {
    const res = await emitAsync('start_game');
    if (!res.ok) UI.showToast(res.error, 'danger');
  }

  async function handleRematch() {
    const res = await emitAsync('rematch');
    if (!res.ok) UI.showToast(res.error, 'danger');
  }

  async function handleReturnToLobby() {
    const res = await emitAsync('return_to_lobby');
    if (!res.ok) UI.showToast(res.error, 'danger');
  }

  // ==================== SHARED LOBBY RENDERER ====================
  function renderLobby(state) {
    const minP = state.minPlayers || 4;
    const maxP = state.maxPlayers || 8;
    const isHost = Boolean(state.me?.isHost);
    const gameIcon = state.gameIcon || '🎲';
    const gameName = state.gameName || '桌游';

    els.app.className = state.themeClass || 'theme-bomb-cat';
    els.lobbyGameBadge.textContent = `${gameIcon} ${gameName}`;
    els.lobbyRoomCode.textContent = state.code;
    els.lobbyCountText.textContent = `当前 ${state.players.length} / ${maxP} 人（至少 ${minP} 人开始）`;

    if (lastQrCodeRendered !== state.code) {
      lastQrCodeRendered = state.code;
      els.lobbyQrImg.src = `/api/qr?code=${encodeURIComponent(state.code)}`;
    }

    const supportsBots = state.supportsBots !== false;
    els.btnAddBot.classList.toggle('hidden', !isHost || !supportsBots);
    els.btnAddBot.disabled = state.players.length >= maxP;

    // Render dynamic game-specific settings bar
    const schema = state.settingsSchema || [];
    const curSettings = state.settings || {};
    els.lobbySettingsBar.innerHTML = '';
    els.lobbySettingsBar.classList.toggle('hidden', schema.length === 0);
    schema.forEach((group) => {
      const wrap = document.createElement('div');
      wrap.className = 'setting-group';
      const label = document.createElement('span');
      label.className = 'setting-label';
      label.textContent = group.label;
      wrap.appendChild(label);

      const seg = document.createElement('div');
      seg.className = 'setting-seg';
      (group.options || []).forEach((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `seg-btn${curSettings[group.key] === opt.value ? ' active' : ''}`;
        btn.textContent = opt.label;
        btn.disabled = !isHost;
        btn.addEventListener('click', () => {
          if (!isHost) return;
          handleUpdateSettings({ [group.key]: opt.value });
        });
        seg.appendChild(btn);
      });
      wrap.appendChild(seg);
      els.lobbySettingsBar.appendChild(wrap);
    });

    // Seats grid (5 columns for 9–10 maxPlayers, 4 columns for <= 8)
    els.lobbyPlayersGrid.classList.toggle('grid-10p', maxP > 8);
    els.lobbyPlayersGrid.innerHTML = '';
    for (let i = 0; i < maxP; i++) {
      const p = state.players[i];
      const div = document.createElement('div');
      if (p) {
        div.className = `lobby-seat${p.isHost ? ' is-host' : ''}${p.isBot ? ' is-bot' : ''}${
          !p.connected ? ' is-offline' : ''
        }`;
        const canKickOffline = isHost && !p.connected && !p.isBot && p.id !== state.me.id;
        const canRemoveBot = isHost && p.isBot;
        div.innerHTML = `
          <div class="seat-avatar avatar-bg-${i % 8}">${p.avatar}</div>
          <div class="seat-name">${UI.escapeHtml(p.nickname)}</div>
          <div class="seat-badges">
            ${p.isHost ? '<span class="mini-tag host">房主</span>' : ''}
            ${p.isBot ? '<span class="mini-tag bot">🤖 AI</span>' : ''}
            ${p.id === state.me?.id ? '<span class="mini-tag me">我</span>' : ''}
            ${!p.connected ? '<span class="mini-tag offline">离线</span>' : ''}
          </div>
          ${canRemoveBot ? `<button class="seat-kick-btn" data-remove-bot="${p.id}">移除电脑</button>` : ''}
          ${canKickOffline ? `<button class="seat-kick-btn" data-kick="${p.id}">踢出</button>` : ''}
        `;
      } else {
        div.className = 'lobby-seat empty';
        div.innerHTML = `
          <div class="seat-avatar" style="opacity:0.45">➕</div>
          <div class="seat-name" style="color:#8f7e6b">空座位 #${i + 1}</div>
        `;
      }
      els.lobbyPlayersGrid.appendChild(div);
    }

    els.lobbyPlayersGrid.querySelectorAll('[data-kick]').forEach((btn) => {
      btn.addEventListener('click', () => kickOfflinePlayer(btn.dataset.kick));
    });
    els.lobbyPlayersGrid.querySelectorAll('[data-remove-bot]').forEach((btn) => {
      btn.addEventListener('click', () => handleRemoveBot(btn.dataset.removeBot));
    });

    if (isHost) {
      els.btnStartGame.classList.remove('hidden');
      els.lobbyWaitTip.classList.add('hidden');
      const canStart = state.players.length >= minP;
      els.btnStartGame.disabled = !canStart;
      els.btnStartGame.textContent = canStart
        ? `🚀 开始「${gameName}」（${state.players.length} 人）`
        : `🚀 至少需要 ${minP} 人才能开始（还差 ${minP - state.players.length} 人）`;
    } else {
      els.btnStartGame.classList.add('hidden');
      els.lobbyWaitTip.classList.remove('hidden');
      els.lobbyWaitTip.textContent =
        state.players.length < minP
          ? `⏳ 等待更多玩家加入（还差 ${minP - state.players.length} 人）...`
          : '⏳ 人数已齐，等待房主点击开始游戏...';
    }
  }

  // ==================== SHARED QUICK PHRASES POPOVER ====================
  function renderQuickPhrases(client) {
    const phrases = client?.phrases || [
      { label: '😱 别炸我！', text: '别炸我！' },
      { label: '👍 干得漂亮', text: '干得漂亮' }
    ];
    els.phrasePopover.innerHTML = '';
    phrases.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'phrase-item';
      btn.textContent = p.label;
      btn.addEventListener('click', async () => {
        els.phrasePopover.classList.add('hidden');
        const res = await emitAsync('send_emote', { emoji: p.text });
        if (!res.ok) UI.showToast(res.error, 'warn', 2000);
      });
      els.phrasePopover.appendChild(btn);
    });
  }

  // ==================== SHARED GAME FRAME RENDERER ====================
  function renderGameFrame(state) {
    els.app.className = state.themeClass || 'theme-bomb-cat';

    els.gameRoomCode.textContent = state.code;
    els.gameNameBadge.textContent = `${state.gameIcon || ''} ${state.gameName || ''}`.trim();
    els.gameRoundBadge.textContent = `第 ${state.roundNumber} 局`;

    const spectators = (state.players || []).filter((p) => p.spectator);
    if (spectators.length > 0) {
      els.spectatorsPill.classList.remove('hidden');
      els.spectatorsPill.textContent = `👀 观战：${spectators.map((s) => s.nickname).join('、')}`;
    } else {
      els.spectatorsPill.classList.add('hidden');
    }

    UI.renderLogList(els.logList, els.btnMobileLog, state.logs || []);

    const client = activateGameClient(state.gameType);
    if (client) {
      if (client.guideTabLabel) {
        els.tabBtnGuide.textContent = client.guideTabLabel;
      }
      renderQuickPhrases(client);
      client.render(state);
    }

    // Shared Game Over Modal
    if (state.status === 'finished') {
      els.modalGameover.classList.remove('hidden');
      if (state.roundNumber > lastFinishedRoundCelebrated) {
        lastFinishedRoundCelebrated = state.roundNumber;
        SFX.win();
      }
      UI.startConfetti(els.confettiLayer);

      const summary = client?.renderGameOverStandings
        ? client.renderGameOverStandings(state)
        : {
            avatar: '🏆',
            title: '对局结束！',
            subtitle: `第 ${state.roundNumber} 局结束`,
            rowsHtml: ''
          };

      els.gameoverAvatar.textContent = summary.avatar;
      els.gameoverTitle.textContent = summary.title;
      els.gameoverSubtitle.textContent = summary.subtitle;
      els.gameoverStandings.innerHTML = summary.rowsHtml;

      const isHost = Boolean(state.me?.isHost);
      els.btnRematch.classList.toggle('hidden', !isHost);
      els.btnBackLobby.classList.toggle('hidden', !isHost);
    } else {
      els.modalGameover.classList.add('hidden');
      UI.stopConfetti(els.confettiLayer);
    }
  }

  function renderAll() {
    if (!roomState) {
      showScreen('home');
      return;
    }
    if (roomState.status === 'lobby') {
      els.modalGameover.classList.add('hidden');
      UI.stopConfetti(els.confettiLayer);
      Object.values(window.GameClients || {}).forEach((c) => c.hideOverlays?.());
      showScreen('lobby');
      renderLobby(roomState);
    } else {
      showScreen('game');
      renderGameFrame(roomState);
    }
  }

  // ==================== SOCKET EVENT LISTENERS ====================
  socket.on('room_state', (state) => {
    if (typeof state.serverNow === 'number') {
      serverClockOffsetMs = state.serverNow - Date.now();
    }
    roomState = state;
    renderAll();
  });

  socket.on('player_emote', ({ playerId, emoji, isPhrase }) => {
    SFX.emote();
    const anchor = getSeatAnchorElement(playerId);
    UI.showEmoteOnSeat(anchor, emoji, isPhrase);
  });

  socket.on('kicked', ({ message }) => {
    clearSession();
    Object.values(window.GameClients || {}).forEach((c) => c.resetRoomTracking?.());
    roomState = null;
    showGameCatalogView();
    showScreen('home');
    UI.showToast(message || '你已被房主移出房间', 'danger', 5000);
  });

  // Forward game-specific real-time FX/private socket events to active client
  const GAME_SOCKET_EVENTS = [
    // Bomb Cat events
    'future_peek',
    'card_played',
    'nope_played',
    'action_cancelled',
    'bomb_defused',
    'player_attacked',
    'card_transferred',
    'card_drawn',
    'bomb_drawn',
    'player_exploded',
    'shield_blocked',
    'private_peek_card',
    'coin_flipped',
    'target_alert',
    'toast_info',
    'toast_warn',
    // Avalon events (Phase 2)
    'avalon_vote_result',
    'avalon_quest_result',
    'avalon_assassinate_result',
    'avalon_phase_change',
    // Freak Games events (Phase 3)
    'fg_event',
    'fg_dice',
    'fg_race_end',
    // Banquet Bell events (Contract 4.5)
    'cardFlipped',
    'bellResult',
    'playerEliminated',
    'gameOver'
  ];

  GAME_SOCKET_EVENTS.forEach((evName) => {
    socket.on(evName, (payload) => {
      if (activeGameClient && typeof activeGameClient.onSocketEvent === 'function') {
        activeGameClient.onSocketEvent(evName, payload);
      }
    });
  });

  socket.on('connect', () => {
    const saved = loadSession();
    if (saved && saved.roomCode && saved.nickname) {
      handleJoinRoom(saved.roomCode, saved.nickname, saved.token);
    }
  });

  socket.on('disconnect', () => {
    if (roomState) {
      UI.showToast('网络连接断开，正在自动重连...', 'warn', 3500);
    }
  });

  // ==================== SHARED PLATFORM DOM EVENT BINDINGS ====================
  els.inputNickname.addEventListener('change', () => {
    saveNickname(els.inputNickname.value.trim());
  });
  els.inputRoomCode.addEventListener('input', () => {
    els.inputRoomCode.value = els.inputRoomCode.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  });
  els.inputRoomCode.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleJoinRoom();
  });

  els.btnBackHall.addEventListener('click', showGameCatalogView);
  els.btnHomeRules.addEventListener('click', () => openRulesModal(selectedGameId));
  els.btnCreateRoom.addEventListener('click', handleCreateRoom);
  els.btnJoinRoom.addEventListener('click', () => handleJoinRoom());

  els.btnCopyCode.addEventListener('click', () => {
    if (roomState) UI.copyText(roomState.code, '房间码');
  });
  els.btnTopbarCode.addEventListener('click', () => {
    if (roomState) UI.copyText(roomState.code, '房间码');
  });
  els.btnCopyLink.addEventListener('click', () => {
    if (!roomState) return;
    const url = `${window.location.origin}/?room=${roomState.code}`;
    UI.copyText(url, '邀请链接');
  });

  els.btnLobbyLeave.addEventListener('click', handleLeaveRoom);
  els.btnGameLeave.addEventListener('click', handleLeaveRoom);
  els.btnAddBot.addEventListener('click', handleAddBot);
  els.btnStartGame.addEventListener('click', handleStartGame);
  els.btnRematch.addEventListener('click', handleRematch);
  els.btnBackLobby.addEventListener('click', handleReturnToLobby);

  els.btnLobbyRules.addEventListener('click', () => openRulesModal(roomState?.gameType));
  els.btnGameRules.addEventListener('click', () => openRulesModal(roomState?.gameType));
  els.btnRulesClose.addEventListener('click', () => els.modalRules.classList.add('hidden'));

  els.btnSoundToggle.addEventListener('click', () => {
    const nowEnabled = SFX.toggle();
    updateSoundButton();
    UI.showToast(nowEnabled ? '🔊 音效已开启' : '🔇 音效已静音', 'info', 1800);
  });

  // Emotes & Phrases
  els.emoteBar.querySelectorAll('.emote-btn[data-emote]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const emoji = btn.dataset.emote;
      const res = await emitAsync('send_emote', { emoji });
      if (!res.ok) UI.showToast(res.error, 'warn', 2000);
    });
  });

  els.btnPhraseToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    els.phrasePopover.classList.toggle('hidden');
  });

  document.addEventListener('click', (e) => {
    if (
      !els.phrasePopover.classList.contains('hidden') &&
      !els.phrasePopover.contains(e.target) &&
      e.target !== els.btnPhraseToggle
    ) {
      els.phrasePopover.classList.add('hidden');
    }
  });

  // Mobile sidebar drawer
  els.btnMobileLog.addEventListener('click', () => openMobileSidebar(true));
  els.btnCloseSidebar.addEventListener('click', () => openMobileSidebar(false));
  els.sidebarBackdrop.addEventListener('click', () => openMobileSidebar(false));

  document.querySelectorAll('.sidebar-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.sidebar-tab').forEach((t) => t.classList.remove('active'));
      document.querySelectorAll('.sidebar-content').forEach((c) => c.classList.remove('active'));
      tab.classList.add('active');
      const target = document.getElementById(`tab-${tab.dataset.tab}`);
      if (target) target.classList.add('active');
    });
  });

  window.addEventListener('resize', () => {
    if (roomState && roomState.status !== 'lobby' && activeGameClient?.render) {
      activeGameClient.render(roomState);
    }
  });

  // ==================== BOOTSTRAP ====================
  updateSoundButton();
  initRegisteredGameClients();
  loadGameCatalog();

  const savedNick = loadNickname();
  const savedSess = loadSession();
  if (savedNick) {
    els.inputNickname.value = savedNick;
  } else if (savedSess?.nickname) {
    els.inputNickname.value = savedSess.nickname;
  }

  const roomFromUrl = URL_PARAMS.get('room');
  if (roomFromUrl) {
    els.inputRoomCode.value = roomFromUrl.toUpperCase().slice(0, 6);
  }
})();
