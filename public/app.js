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
  let qrRenderSeq = 0;
  let qrFallbackTimer = null;
  const qrDataUriCache = new Map();
  const qrFetchInFlight = new Map();
  let isStartingGame = false;
  let startGameSafetyTimer = null;
  let lastLobbySettingsSig = '';
  let lastLobbyPlayersSig = '';
  let lastLobbyPlayerIds = new Set();
  let lastLobbyRoomCode = '';
  let pendingKickTargetId = null;
  let lastLeftGameId = '';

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
    btnCreateRoom: $('btn-create-room'),

    // Shared Lobby
    lobbySceneArt: $('lobby-scene-art'),
    lobbySceneBg: $('lobby-scene-bg'),
    lobbySceneMascot: $('lobby-scene-mascot'),
    lobbyHighlights: $('lobby-highlights'),
    lobbyTableEmblem: $('lobby-table-emblem'),
    lobbyTopThumb: $('lobby-top-thumb'),
    lobbyTopTitle: $('lobby-top-title'),
    lobbyTopCountVal: $('lobby-top-count-val'),
    btnLobbyTopLeave: $('btn-lobby-top-leave'),
    btnLobbyMusic: $('btn-lobby-music'),
    btnLobbySfx: $('btn-lobby-sfx'),
    btnLobbyRulesTop: $('btn-lobby-rules-top'),
    lobbyUserAvatar: $('lobby-user-avatar'),
    lobbyUserName: $('lobby-user-name'),
    lobbyGameCover: $('lobby-game-cover'),
    lobbyGameBadge: $('lobby-game-badge'),
    lobbyGamePitch: $('lobby-game-pitch'),
    lobbyRoomCode: $('lobby-room-code'),
    btnCopyCode: $('btn-copy-code'),
    btnCopyLink: $('btn-copy-link'),
    lobbyQrCard: $('lobby-qr-card'),
    lobbyQrImg: $('lobby-qr-img'),
    lobbyQrStatus: $('lobby-qr-status'),
    btnLobbyLeave: $('btn-lobby-leave'),
    lobbyCountText: $('lobby-count-text'),
    lobbyProgressFill: $('lobby-progress-fill'),
    btnAddBot: $('btn-add-bot'),
    btnLobbyRules: $('btn-lobby-rules'),
    lobbySettingsCard: $('lobby-settings-card'),
    lobbySettingsRoleHint: $('lobby-settings-role-hint'),
    lobbySettingsBar: $('lobby-settings-bar'),
    lobbyPlayersGrid: $('lobby-players-grid'),
    btnStartGame: $('btn-start-game'),
    btnStartGameLabel: $('btn-start-game-label'),
    lobbyWaitTip: $('lobby-wait-tip'),
    lobbyWaitTipText: $('lobby-wait-tip-text'),

    // Shared Game Frame & Topbar
    btnTopbarCode: $('btn-topbar-code'),
    gameRoomCode: $('game-room-code'),
    gameNameBadge: $('game-name-badge'),
    gameRoundBadge: $('game-round-badge'),
    gameAliveBadge: $('game-alive-badge'),
    topCountdownPill: $('top-countdown-pill'),
    btnHostRoster: $('btn-host-roster'),
    btnGameMusic: $('btn-game-music'),
    btnSoundToggle: $('btn-sound-toggle'),
    btnGameRules: $('btn-game-rules'),
    btnMobileLog: $('btn-mobile-log'),
    btnGameLeave: $('btn-game-leave'),
    gameUserAvatar: $('game-user-avatar'),
    gameUserName: $('game-user-name'),
    liveTicker: $('pc-live-ticker'),
    btnLiveTickerOpen: $('btn-live-ticker-open'),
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
    btnRulesClose: $('btn-rules-close'),
    btnRulesCloseX: $('btn-rules-close-x'),

    modalHostRoster: $('modal-host-roster'),
    hostRosterList: $('host-roster-list'),
    btnHostRosterClose: $('btn-host-roster-close'),
    btnHostRosterX: $('btn-host-roster-x'),

    modalKickConfirm: $('modal-kick-confirm'),
    kickConfirmDesc: $('kick-confirm-desc'),
    kickConfirmTakeover: $('kick-confirm-takeover'),
    btnKickCancel: $('btn-kick-cancel'),
    btnKickConfirm: $('btn-kick-confirm'),
    btnKickCloseX: $('btn-kick-close-x'),

    modalLeaveConfirm: $('modal-leave-confirm'),
    leaveConfirmTitle: $('leave-confirm-title'),
    leaveConfirmDesc: $('leave-confirm-desc'),
    btnLeaveCancel: $('btn-leave-cancel'),
    btnLeaveConfirm: $('btn-leave-confirm'),
    btnLeaveCloseX: $('btn-leave-close-x'),

    modalKickedNotice: $('modal-kicked-notice'),
    kickedNoticeText: $('kicked-notice-text'),
    btnKickedNoticeClose: $('btn-kicked-notice-close')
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

  function emitAsync(event, payload = {}, timeoutMs = 8000) {
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({ ok: false, error: '连接超时，请重试' });
      }, timeoutMs);
      socket.emit(event, payload, (res) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(res || { ok: false, error: '连接超时，请重试' });
      });
    });
  }

  function clearStartGamePending() {
    isStartingGame = false;
    if (startGameSafetyTimer) {
      clearTimeout(startGameSafetyTimer);
      startGameSafetyTimer = null;
    }
    els.btnStartGame.classList.remove('is-loading');
  }

  function emitGameAction(action, payload = {}) {
    return emitAsync('game_action', { action, ...payload });
  }

  function showScreen(name) {
    const wasLobby = els.screenLobby.classList.contains('active');
    if (name === 'game' && wasLobby) {
      UI.clearNotifications();
    }
    document.body.dataset.screen = name;
    els.screenHome.classList.toggle('active', name === 'home');
    menu.setVisible(name === 'home');
    els.screenLobby.classList.toggle('active', name === 'lobby');
    els.screenGame.classList.toggle('active', name === 'game');
  }

  function openMobileSidebar(open) {
    els.sidebarPanel.classList.toggle('open', open);
    els.sidebarBackdrop.classList.toggle('hidden', !open);
    if (open) {
      const currentLogs = activeGameClient?.getDisplayLogs?.(roomState) ?? roomState?.logs ?? [];
      UI.resetLogUnread?.(currentLogs.length);
      const tc = document.getElementById('pc-live-ticker-count');
      if (tc) tc.textContent = `共 ${currentLogs.length} 条`;
    }
  }

  function syncUserCapsules() {
    const nickname = (roomState?.me?.nickname || els.inputNickname?.value || loadNickname() || '玩家').trim();
    const avatarHtml = UI.renderAvatar({ nickname, isBot: false }, { isMe: true, prefix: 'cap' });
    if (els.lobbyUserName) els.lobbyUserName.textContent = nickname;
    if (els.lobbyUserAvatar) els.lobbyUserAvatar.innerHTML = avatarHtml;
    if (els.gameUserName) els.gameUserName.textContent = nickname;
    if (els.gameUserAvatar) els.gameUserAvatar.innerHTML = avatarHtml;
  }

  function updateSoundButton() {
    const enabled = SFX.isEnabled();
    const iconHtml = window.PlatformIcons?.svg
      ? window.PlatformIcons.svg(enabled ? 'soundOn' : 'soundOff')
      : (enabled ? '开' : '关');
    [els.btnSoundToggle, els.btnLobbySfx].forEach((btn) => {
      if (!btn) return;
      btn.innerHTML = `<span class="pc-icon-wrap">${iconHtml}</span>`;
      btn.classList.toggle('is-muted', !enabled);
      btn.setAttribute('aria-pressed', String(enabled));
      btn.title = enabled ? '关闭音效' : '开启音效';
    });
  }

  function updateMusicButtons(enabledOverride) {
    const enabled =
      typeof enabledOverride === 'boolean'
        ? enabledOverride
        : Boolean(window.PartyMenuAudio?.isMusicEnabled?.());
    const iconHtml = window.PlatformIcons?.svg
      ? window.PlatformIcons.svg(enabled ? 'musicOn' : 'musicOff')
      : (enabled ? '开' : '关');
    [els.btnLobbyMusic, els.btnGameMusic].forEach((btn) => {
      if (!btn) return;
      btn.innerHTML = `<span class="pc-icon-wrap">${iconHtml}</span>`;
      btn.classList.toggle('is-muted', !enabled);
      btn.setAttribute('aria-pressed', String(enabled));
      btn.title = enabled ? '关闭背景音乐' : '开启背景音乐';
    });
  }

  function getSeatAnchorElement(playerId) {
    if (!roomState || !playerId) return null;
    if (roomState.gameType === 'sixth_barrel') {
      return document.querySelector(`#barrel-game-root [data-player-id="${playerId}"]`);
    }
    if (roomState.gameType === 'midnight_testimony') {
      return document.querySelector(`#midnight-game-root [data-player-id="${playerId}"]`);
    }
    if (roomState.gameType === 'all_in_tavern') {
      return document.querySelector(`#tavern-game-root [data-player-id="${playerId}"]`);
    }
    if (roomState.gameType === 'three_kingdoms') {
      return document.querySelector(`#kingdoms-game-root [data-player-id="${playerId}"]`);
    }
    if (roomState.me && roomState.me.id === playerId) return els.selfSeatBadge;
    return els.opponentsLayer.querySelector(`[data-player-id="${playerId}"]`);
  }

  function closeHostRosterModal() {
    els.modalHostRoster?.classList.add('hidden');
  }

  function closeKickConfirmModal() {
    pendingKickTargetId = null;
    els.modalKickConfirm?.classList.add('hidden');
    if (els.btnKickConfirm) els.btnKickConfirm.disabled = false;
  }

  function renderHostRosterModal(state) {
    if (!els.hostRosterList || !state) return;
    const isHost = Boolean(state.me?.isHost);
    const players = state.players || [];
    els.hostRosterList.innerHTML = players
      .map((p) => {
        const isMe = p.id === state.me?.id;
        const isTakeover = UI.isBotTakeover(p);
        const canKick = isHost && !p.isBot && !isMe;
        const badges = [];
        if (p.isHost) badges.push('<span class="roster-badge is-host">房主</span>');
        if (isMe) badges.push('<span class="roster-badge is-me">我</span>');
        if (p.spectator) badges.push('<span class="roster-badge is-spec">观战</span>');
        if (isTakeover) badges.push('<span class="roster-badge is-takeover">电脑接管</span>');
        else if (p.isBot) badges.push('<span class="roster-badge is-bot">电脑</span>');
        else if (!p.connected) badges.push('<span class="roster-badge is-off">离线</span>');
        else badges.push('<span class="roster-badge is-on">在线</span>');
        return `
          <div class="host-roster-row" data-roster-player="${p.id}">
            <div class="host-roster-main">
              ${UI.renderAvatar(p, { isMe, size: 'sm', prefix: 'rost' })}
              <div style="min-width:0">
                <strong class="host-roster-name">${UI.escapeHtml(p.nickname)}</strong>
                <div class="host-roster-badges">${badges.join('')}</div>
              </div>
            </div>
            <div class="host-roster-action">
              ${
                canKick
                  ? `<button type="button" class="btn btn-danger btn-xs" data-roster-kick="${p.id}">移出</button>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    els.hostRosterList.querySelectorAll('[data-roster-kick]').forEach((btn) => {
      btn.addEventListener('click', () => requestKickPlayer(btn.dataset.rosterKick));
    });
  }

  function openHostRosterModal() {
    if (!roomState || !roomState.me?.isHost || roomState.status !== 'playing') return;
    renderHostRosterModal(roomState);
    els.modalHostRoster?.classList.remove('hidden');
  }

  function requestKickPlayer(targetPlayerId) {
    if (!roomState || !roomState.me?.isHost || !targetPlayerId) return;
    const target = (roomState.players || []).find((p) => p.id === targetPlayerId);
    if (!target || target.isBot || target.id === roomState.me.id) return;

    pendingKickTargetId = target.id;
    if (els.kickConfirmDesc) {
      els.kickConfirmDesc.textContent = `确定要将「${target.nickname}」移出房间吗？`;
    }
    const isMidGameSeat = roomState.status === 'playing' && !target.spectator;
    if (els.kickConfirmTakeover) {
      els.kickConfirmTakeover.classList.toggle('hidden', !isMidGameSeat);
    }
    if (els.btnKickConfirm) els.btnKickConfirm.disabled = false;
    els.modalKickConfirm?.classList.remove('hidden');
  }

  async function confirmKickPlayer() {
    const targetPlayerId = pendingKickTargetId;
    if (!targetPlayerId) return;
    if (els.btnKickConfirm) els.btnKickConfirm.disabled = true;
    const res = await emitAsync('kick_player', { targetPlayerId });
    closeKickConfirmModal();
    if (!res.ok) {
      UI.showToast(res.error || '移出玩家失败', 'danger');
    } else {
      UI.showToast('已将该玩家移出房间', 'info', 2500);
    }
  }

  function kickOfflinePlayer(targetPlayerId) {
    requestKickPlayer(targetPlayerId);
  }

  // ==================== PLATFORM HOST INTERFACE FOR GAME CLIENTS ====================
  const platformHost = {
    getState: () => roomState,
    emitAsync,
    emitGameAction,
    getClockOffset: () => serverClockOffsetMs,
    isDebugQuery: () => IS_DEBUG_QUERY,
    getSeatAnchorElement,
    kickOfflinePlayer,
    requestKickPlayer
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
    if (gameId === 'three_kingdoms') {
      return {
        title: '三国风云 · 玩法说明',
        html: `
          <ul>
            <li><strong>5–8 人身份对抗：</strong>主公、忠臣、反贼、内奸四类身份（5 人 1/1/2/1、6 人 1/1/3/1、7 人 1/2/3/1、8 人 1/2/4/1）。开局仅主公亮明，其余身份于阵亡时亮明。</li>
            <li><strong>选将与开局：</strong>主公先选武将，其余顺时针依次三选一（30 秒）；主公体力上限与初始体力额外 +1。每人起手 4 张牌，主公先行动。</li>
            <li><strong>回合流程：</strong>准备 → 判定（按放入顺序判定延时锦囊）→ 摸 2 张 → 出牌（40 秒，默认主动杀 1 次）→ 弃牌（降至当前体力，20 秒）→ 结束。</li>
            <li><strong>距离、装备与锦囊：</strong>距离取存活座位环上较短步数，进攻马 -1、防御马 +1（下限 1）；无武器攻击范围 1。打出锦囊或延时锦囊时开启 6 秒「破谕·无懈」窗口，首次无懈即抵消整张。</li>
            <li><strong>濒死求桃与奖惩：</strong>体力 ≤ 0 时从濒死者本人起顺位求桃（濒死者本人可另用酒自救）。击杀反贼摸 3 张，主公误杀忠臣弃光手牌与装备。</li>
            <li><strong>胜负判定：</strong>反贼与内奸全灭且主公存活则主忠方胜；主公阵亡时仅内奸独活则内奸胜，否则反贼胜。</li>
          </ul>
        `
      };
    }

    if (gameId === 'all_in_tavern') {
      return {
        title: '全押酒馆 · 玩法说明',
        html: `
          <p><strong>声明：虚拟筹码，仅供娱乐。</strong>不涉及任何真实货币、充值或兑换。</p>
          <ul>
            <li><strong>2–8 人八轮对决：</strong>每人开局 100 筹码、0 债务与 2 张随机老千牌（整局用完不补）。</li>
            <li><strong>命运与秘密下注（30 秒）：</strong>每轮先翻开全桌生效的「命运事件」（双倍之夜 / 保险之夜 / 红运当头 / 借贷狂欢 / 冷静之夜 / 绝地翻盘），所有人暗中下注预设档位（10/20/30/50）、自定义整数金额或梭哈全部后同时揭晓；第 8 轮最低下注 20 且固定为双倍之夜。</li>
            <li><strong>逐张翻牌与博弈（15 秒）：</strong>每轮使用 40 张 1–10 点红黑牌堆，起手连翻 2 张，之后每次由仍在场玩家秘密选择「收手」或「继续」并同时揭晓。≤16 点返 0.6×，17 点 1.3×，18 点 1.6×，19 点 2.0×，20 点 3.0×，21 点 5.0×（自动满额结算）；超 21 点则仍在场者爆掉。</li>
            <li><strong>借贷、还债与幽灵注：</strong>筹码不足 10 时可向酒馆老板借 50 筹码（债务 +60），每轮末有债加息 5（借贷狂欢当轮免息），轮间可 1:1 主动还债。破产且拒借者转为观战，可每轮暗下「幽灵注」猜最高收益者赢纪念徽章。</li>
            <li><strong>五种老千牌：</strong>偷看（私看下张点数）、换牌（匿名重换下张）、保险（爆掉只输一半，可与保险之夜叠加）、跟风（复制最高自然收手者的点数结算，爆掉也生效）、逼宫（令一名在场玩家下注强制 +10）。8 轮结束按净资产（筹码 − 债务）排名。</li>
          </ul>
        `
      };
    }

    if (gameId === 'midnight_testimony') {
      return {
        title: '午夜证词 · 玩法说明',
        html: `
          <ul>
            <li><strong>4–10 人验尸房推理：</strong>1 名验尸官、1 名凶手，其余为调查员；5 人起加入 1 名目击者（知晓凶手是谁）与 1 名第二目击者（5 人局知晓真实线索对应的场景板类别，6 人起知晓共犯是谁）；6 人起再加入 1 名共犯（知晓完整真相）。</li>
            <li><strong>桌面证物陈列：</strong>每名非验尸官玩家面前明置 4 张凶器牌与 4 张线索牌；凶手在 60 秒内秘密从自己面前选定 1 张凶器与 1 张线索作为真相。</li>
            <li><strong>验尸官蜡印提示：</strong>验尸官全程静默，90 秒内按序在 6 块场景板落印；第 1 轮讨论后换 2 块新板，第 2 轮讨论后再换 1 块新板（死因板固定不可换，换下的旧板保留在历史区）。</li>
            <li><strong>讨论与最终指控：</strong>共 3 轮讨论 + 60 秒最终指控阶段；除验尸官外每人整局仅限 <strong>1 次正式指控</strong>（只能指控他人），三要素全对立即破案；指控结果只公开对错，不披露单项对错。</li>
            <li><strong>目击者翻盘与胜负：</strong>有目击者时，破案后凶手有 30 秒找出目击者，只能指认一人。指中目击者才能翻盘，指中第二目击者、其他人或超时均由调查方获胜。若调查方徽章耗尽或最终指控结束仍未破案，凶手方获胜。</li>
          </ul>
        `
      };
    }

    if (gameId === 'sixth_barrel') {
      return {
        title: '🛢️ 第六桶 · 玩法说明',
        html: `
          <ul>
            <li><strong>2–10 人酒窖排桶：</strong>1–104 号橡木桶牌，每人发 10 张，酒窖四排木架各先放 1 张作为起始排尾。</li>
            <li><strong>秘密出牌（30 秒）：</strong>每轮所有人暗中选 1 张牌提交，提交期间只显示已提交总人数，不暴露谁已出牌。全员提交后同时亮牌！</li>
            <li><strong>从小到大入排：</strong>亮出的牌按数字从小到大依次放进「排尾小于该牌且差值最小」的那一排。</li>
            <li><strong>第六桶吃排 & 小牌自选排：</strong>若成为某排的<strong>第 6 张</strong>，必须吃下该排前 5 张计罚分，你的牌成为新排头；若你的牌比四排尾牌都小，则进入 15 秒自选排阶段，任选一排吃下！</li>
            <li><strong>罚分与胜负：</strong>55 号 = 7 分，11 的倍数 = 5 分，整十 = 3 分，尾数 5 = 2 分，其余 = 1 分。10 轮后<strong>累计罚分最低者夺冠</strong>；连赛模式下当有人累计满 <strong>66 分</strong>时在该副牌结束时结算（允许并列夺冠）。</li>
          </ul>
        `
      };
    }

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
            <li><strong>四轮密封竞拍（2–6 人）：</strong>每人初始 <strong>100 金币</strong>，4 轮共从 <strong>42 名原创怪咖选手</strong>中竞拍组成 4 人战队！同目标价高者得（平局随机），落选不扣费并立即补选。</li>
            <li><strong>三大赛制模式（等待室可选）：</strong>
              <strong>经典 4 场</strong>（平稳→狂野→平稳→狂野，每场秘密派 1 人）、
              <strong>接力赛</strong>（共 2 场，每场派 2 人先后接力，第 1 棒到 <strong>15 格交棒</strong>，第 2 棒冲刺 30 格）、
              <strong>淘汰大奖赛</strong>（共 5 场，在役选手可重复上场，前 4 场垫底玩家欢送 1 名选手光荣谢幕，第 5 场决出总冠军）。
            </li>
            <li><strong>天气与赛道事件（默认开）：</strong>每场开赛前翻开一张全桌生效的天气卡：晴空万里、顺风（移动 +1）、逆风（移动 -1，最低 0）、暴雨泥泞（星格失效、绊倒翻倍）、冰面滑溜（移动后再滑行 +1 格）、魔法迷雾（概率类能力必中 1 次后失效）。</li>
            <li><strong>秘密道具卡（默认开）：</strong>每人每场开赛前抽 1 张（可跨场保留，上限 2 张）——香蕉皮、弹簧鞋、交换门票、护身符（自动抵挡下次负面效果）、幸运骰、迷魂汤。每轮行动前秘密选择使用与目标，同时揭晓按座位顺序结算！</li>
            <li><strong>42 名机制选手 & 观众竞猜：</strong>新增邮差、乌龟爷爷（恒定 2 且免疫减速/后退）、啦啦队长、影分身、赌徒（50% 翻倍/归零含保底）、园丁（迷香花）、快递员、守门员（终点前 3 格禁超越）与丘比特连心；观战者与已完赛玩家可用虚拟纪念币秘密竞猜冠军赢徽章，不影响比赛排名！</li>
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
            <li><strong>5 轮任务流程：</strong>队长挑选队员 → 全员秘密投票，投齐或超时后统一亮盾（超过半数通过，连续 5 次被否决则坏人直接获胜）→ 出征队员私下投成功或失败，仅公布票数（好人只能投成功）。</li>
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
    const cleanTitle = UI.stripLeadingEmoji ? UI.stripLeadingEmoji(info.title) : info.title;
    const iconHtml = window.PlatformIcons?.svg ? window.PlatformIcons.svg('rules') : '';
    els.rulesModalTitle.innerHTML = `${iconHtml}<span>${UI.escapeHtml(cleanTitle)}</span>`;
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
    menu.setCatalog(gameCatalog);
  }

  function showGameCatalogView(keepGameId) {
    menu.home(keepGameId);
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
    window.PlatformLoading?.show('正在布置游戏房间…');
    const res = await emitAsync('create_room', { nickname, gameType: selectedGameId });
    els.btnCreateRoom.disabled = false;
    if (!res.ok) {
      window.PlatformLoading?.hide();
      UI.showToast(res.error, 'danger');
      return;
    }
    saveSession({
      roomCode: res.roomCode,
      gameType: res.gameType,
      nickname: res.nickname,
      token: res.token
    });
    prefetchLobbyQr(res.roomCode);
    UI.showToast(`房间 ${res.roomCode} 创建成功！`, 'success');
  }

  // Explicitly leaving stops automatic reconnection. Keep the private seat
  // credential in this tab for a later manual return to the same match.
  function avalonSeatKey(code, nickname) {
    return 'avalon_seat:' + code + ':' + nickname;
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
    window.PlatformLoading?.show(`正在进入房间 ${roomCode}…`);
    const key = avalonSeatKey(roomCode, nickname);
    let token = overrideToken;
    try { token ||= sessionStorage.getItem(key) || undefined; } catch (_) {}
    const res = await emitAsync('join_room', { roomCode, nickname, token });
    els.btnJoinRoom.disabled = false;
    if (!res.ok) {
      window.PlatformLoading?.hide();
      UI.showToast(res.error, 'danger');
      return;
    }
    saveSession({
      roomCode: res.roomCode,
      gameType: res.gameType,
      nickname: res.nickname,
      token: res.token
    });
    try { sessionStorage.removeItem(key); } catch (_) {}
    prefetchLobbyQr(res.roomCode);
    UI.showToast(
      res.reconnected ? '欢迎回来！已恢复座位与对局状态' : `成功加入房间 ${res.roomCode}`,
      'success'
    );
  }

  function closeLeaveConfirmModal() {
    els.modalLeaveConfirm?.classList.add('hidden');
  }

  function requestLeaveRoom() {
    if (!roomState) {
      returnHome();
      return;
    }
    const isPlaying = roomState.status === 'playing';
    if (els.leaveConfirmTitle) {
      els.leaveConfirmTitle.textContent = isPlaying ? '确定退出当前对局？' : '确定离开房间？';
    }
    if (els.leaveConfirmDesc) {
      els.leaveConfirmDesc.textContent = isPlaying
        ? '退出后将返回大厅（保留当前所选游戏位置），你仍可凭房间码重新加入恢复座位。'
        : '离开后将返回大厅，并为你保留当前选中的游戏位置。';
    }
    els.modalLeaveConfirm?.classList.remove('hidden');
  }

  async function handleLeaveRoom() {
    closeLeaveConfirmModal();
    lastLeftGameId = roomState?.gameType || selectedGameId || '';
    const tokenProtected =
      roomState?.gameType === 'avalon' ||
      roomState?.gameType === 'sixth_barrel' ||
      roomState?.gameType === 'midnight_testimony' ||
      roomState?.gameType === 'all_in_tavern' ||
      roomState?.gameType === 'three_kingdoms';
    const shouldKeepToken =
      tokenProtected &&
      !roomState?.me?.spectator &&
      (roomState?.status === 'playing' ||
        (roomState?.gameType === 'three_kingdoms' && roomState?.status === 'finished'));
    if (shouldKeepToken) {
      const saved = loadSession();
      if (saved?.token && saved.roomCode === roomState.code && saved.nickname === roomState.me?.nickname) {
        try { sessionStorage.setItem(avalonSeatKey(saved.roomCode, saved.nickname), saved.token); } catch (_) {}
      }
    }
    await emitAsync('leave_room');
    returnHome(lastLeftGameId);
  }

  function clearGamePresentation() {
    activeGameClient?.setVisible(false);
    activeGameClient = null;
    UI.clearNotifications();
    els.modalGameover.classList.add('hidden');
    els.modalRules.classList.add('hidden');
    closeHostRosterModal();
    closeKickConfirmModal();
    closeLeaveConfirmModal();
    els.phrasePopover.classList.add('hidden');
    els.liveTicker?.classList.add('hidden');
    UI.stopConfetti(els.confettiLayer);
    openMobileSidebar(false);
  }

  function returnHome(preserveGameId = '') {
    clearSession();
    clearStartGamePending();
    window.PlatformLoading?.hide();
    lastLobbySettingsSig = '';
    lastLobbyPlayersSig = '';
    lastLobbyPlayerIds = new Set();
    lastLobbyRoomCode = '';
    roomState = null;
    clearGamePresentation();
    Object.values(window.GameClients || {}).forEach((c) => c.resetRoomTracking?.());
    resetLobbyQr();
    els.app.className = 'theme-bomb-cat';
    showGameCatalogView(preserveGameId);
    showScreen('home');
  }

  async function handleAddBot() {
    els.btnAddBot.disabled = true;
    const res = await emitAsync('add_bot');
    els.btnAddBot.disabled = false;
    if (!res.ok) UI.showToast(res.error, 'danger');
    else UI.showToast(`${res.nickname} 已入座`, 'success', 2000);
  }

  async function handleRemoveBot(targetPlayerId) {
    const res = await emitAsync('remove_bot', { targetPlayerId });
    if (!res.ok) UI.showToast(res.error, 'danger');
  }

  async function handleUpdateSettings(patch) {
    const res = await emitAsync('update_settings', patch);
    if (!res.ok) UI.showToast(res.error, 'danger');
    else UI.showToast('房间设置已同步', 'success', 1600);
  }

  async function handleStartGame() {
    if (isStartingGame || !roomState || roomState.status !== 'lobby') return;
    if (!socket.connected) {
      UI.showToast('网络连接恢复中，请稍候再点', 'warn');
      return;
    }
    isStartingGame = true;
    els.btnStartGame.disabled = true;
    els.btnStartGame.classList.add('is-loading');
    els.btnStartGame.classList.remove('is-ready-glow');
    if (els.btnStartGameLabel) els.btnStartGameLabel.textContent = '正在发牌开局…';
    window.PlatformLoading?.show('正在发牌开局…');

    const res = await emitAsync('start_game', {}, 8000);
    if (!res.ok) {
      clearStartGamePending();
      window.PlatformLoading?.hide();
      UI.showToast(res.error || '无法开始游戏，请重试', 'danger');
      if (roomState?.status === 'lobby') renderLobby(roomState);
      return;
    }

    // Safety reset if room_state somehow missed transition out of lobby
    if (startGameSafetyTimer) clearTimeout(startGameSafetyTimer);
    startGameSafetyTimer = setTimeout(() => {
      if (isStartingGame && roomState?.status === 'lobby') {
        clearStartGamePending();
        window.PlatformLoading?.hide();
        renderLobby(roomState);
      }
    }, 4000);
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
  function isLocalHostOrigin() {
    return /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname || '');
  }

  function buildClientQrDataUri(code) {
    if (!code || !window.QuickQR?.toSvgDataUri) return null;
    try {
      const targetUrl = `${window.location.origin}/?room=${encodeURIComponent(code)}`;
      return window.QuickQR.toSvgDataUri(targetUrl, {
        margin: 1,
        dark: '#1f1712',
        light: '#faf4e6'
      });
    } catch (_) {
      return null;
    }
  }

  function fetchServerQrDataUri(code) {
    if (qrDataUriCache.has(code)) return Promise.resolve(qrDataUriCache.get(code));
    if (qrFetchInFlight.has(code)) return qrFetchInFlight.get(code);

    const p = fetch('/api/qr?code=' + encodeURIComponent(code))
      .then((res) => {
        if (!res.ok) throw new Error('QR HTTP ' + res.status);
        return res.text();
      })
      .then((svgText) => {
        if (!svgText || !svgText.includes('<svg')) throw new Error('Invalid QR SVG');
        const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText);
        if (qrDataUriCache.size > 24) qrDataUriCache.clear();
        qrDataUriCache.set(code, uri);
        return uri;
      })
      .finally(() => {
        qrFetchInFlight.delete(code);
      });

    qrFetchInFlight.set(code, p);
    return p;
  }

  function prefetchLobbyQr(code) {
    if (!code) return;
    if (qrDataUriCache.has(code)) return;
    if (!isLocalHostOrigin()) {
      const localUri = buildClientQrDataUri(code);
      if (localUri) {
        if (qrDataUriCache.size > 24) qrDataUriCache.clear();
        qrDataUriCache.set(code, localUri);
        return;
      }
    }
    fetchServerQrDataUri(code).catch(() => {});
  }

  function resetLobbyQr() {
    qrRenderSeq += 1;
    if (qrFallbackTimer) {
      clearTimeout(qrFallbackTimer);
      qrFallbackTimer = null;
    }
    lastQrCodeRendered = '';
    els.lobbyQrImg.onload = els.lobbyQrImg.onerror = null;
    els.lobbyQrImg.removeAttribute('src');
    els.lobbyQrCard.classList.remove('qr-ready');
    els.lobbyQrStatus.textContent = '生成中…';
  }

  function renderLobbyQr(code) {
    if (lastQrCodeRendered === code) return;
    resetLobbyQr();
    lastQrCodeRendered = code;
    const seq = qrRenderSeq;

    // Each room owns its image. A late load from the last room cannot replace it.
    const img = els.lobbyQrImg.cloneNode(false);
    els.lobbyQrImg.replaceWith(img);
    els.lobbyQrImg = img;

    const applyQrUri = (uri) => {
      if (seq !== qrRenderSeq || !uri) return;
      if (qrFallbackTimer) {
        clearTimeout(qrFallbackTimer);
        qrFallbackTimer = null;
      }
      img.onload = () => {
        if (seq !== qrRenderSeq) return;
        els.lobbyQrCard.classList.add('qr-ready');
        els.lobbyQrStatus.textContent = '扫码进房';
      };
      img.onerror = () => {
        if (seq !== qrRenderSeq) return;
        els.lobbyQrStatus.textContent = '请用房号';
      };
      img.src = uri;
      if (img.complete && img.naturalWidth > 0) {
        els.lobbyQrCard.classList.add('qr-ready');
        els.lobbyQrStatus.textContent = '扫码进房';
      }
    };

    // 1. Instant path: cached QR or synchronous client-side QR (~1.5ms) on public/LAN origins
    if (qrDataUriCache.has(code)) {
      applyQrUri(qrDataUriCache.get(code));
      return;
    }
    if (!isLocalHostOrigin()) {
      const instantUri = buildClientQrDataUri(code);
      if (instantUri) {
        if (qrDataUriCache.size > 24) qrDataUriCache.clear();
        qrDataUriCache.set(code, instantUri);
        applyQrUri(instantUri);
        return;
      }
    }

    // 2. Localhost LAN-IP path: fetch /api/qr (usually ~15ms) with strict 320ms fallback (<0.5s cap)
    qrFallbackTimer = setTimeout(() => {
      if (seq !== qrRenderSeq) return;
      const fallbackUri = buildClientQrDataUri(code);
      if (fallbackUri) applyQrUri(fallbackUri);
    }, 320);

    fetchServerQrDataUri(code)
      .then((serverUri) => {
        applyQrUri(serverUri);
      })
      .catch(() => {
        if (seq !== qrRenderSeq) return;
        const fallbackUri = buildClientQrDataUri(code);
        if (fallbackUri) {
          applyQrUri(fallbackUri);
        } else {
          els.lobbyQrStatus.textContent = '请用房间码';
        }
      });
  }

  function renderLobby(state) {
    const minP = state.minPlayers || 4;
    const maxP = state.maxPlayers || 8;
    const isHost = Boolean(state.me?.isHost);
    const meta = window.PlatformGameMeta?.[state.gameType] || {};
    const gameName = state.gameName || meta.name || '桌游';
    const coverSrc = meta.cover || '/images/covers/bomb_cat.webp';

    // Preserve game-scoped reduced-motion modifier class when syncing theme class
    const keepBcReduced =
      state.gameType === 'bomb_cat' && els.app.classList.contains('bc-reduced-motion');
    const keepAvReduced =
      state.gameType === 'avalon' && els.app.classList.contains('av-reduced-motion');
    els.app.className = `${state.themeClass || 'theme-bomb-cat'}${keepBcReduced ? ' bc-reduced-motion' : ''}${keepAvReduced ? ' av-reduced-motion' : ''}`;

    els.screenLobby.dataset.gameType = state.gameType || 'bomb_cat';
    if (els.lobbySceneArt && els.lobbySceneArt.dataset.renderedGame !== state.gameType) {
      els.lobbySceneArt.dataset.renderedGame = state.gameType || 'bomb_cat';
      els.lobbySceneArt.innerHTML = window.PlatformLobbyScenes?.renderBackdropSvg
        ? window.PlatformLobbyScenes.renderBackdropSvg(state.gameType)
        : '';
    }
    if (els.lobbySceneMascot && els.lobbySceneMascot.dataset.renderedGame !== state.gameType) {
      els.lobbySceneMascot.dataset.renderedGame = state.gameType || 'bomb_cat';
      const mascotSvg = window.PartyArt?.mascot ? window.PartyArt.mascot(state.gameType, 'lbscene') : '';
      els.lobbySceneMascot.innerHTML = mascotSvg
        ? `<div class="lobby-mascot-stand">${mascotSvg}<span class="lobby-mascot-tag">${UI.escapeHtml(meta.sceneLabel || gameName)}</span></div>`
        : '';
    }
    if (els.lobbyTableEmblem && els.lobbyTableEmblem.dataset.renderedGame !== state.gameType) {
      els.lobbyTableEmblem.dataset.renderedGame = state.gameType || 'bomb_cat';
      els.lobbyTableEmblem.innerHTML = window.PartyArt?.mascot ? window.PartyArt.mascot(state.gameType, 'lbtbl') : '';
    }
    if (els.lobbyHighlights && els.lobbyHighlights.dataset.renderedGame !== state.gameType) {
      els.lobbyHighlights.dataset.renderedGame = state.gameType || 'bomb_cat';
      const hlList = meta.highlights || [];
      els.lobbyHighlights.innerHTML = hlList
        .map((h) => {
          const ico = window.PlatformIcons?.svg ? window.PlatformIcons.svg(h.icon) : '';
          return `<div class="lobby-highlight-item"><span class="pc-icon-wrap">${ico}</span><span>${UI.escapeHtml(h.text)}</span></div>`;
        })
        .join('');
    }
    if (els.lobbySceneBg && els.lobbySceneBg.getAttribute('src') !== coverSrc) {
      els.lobbySceneBg.setAttribute('src', coverSrc);
    }
    if (els.lobbyTopThumb && els.lobbyTopThumb.getAttribute('src') !== coverSrc) {
      els.lobbyTopThumb.setAttribute('src', coverSrc);
    }
    if (els.lobbyGameCover && els.lobbyGameCover.getAttribute('src') !== coverSrc) {
      els.lobbyGameCover.setAttribute('src', coverSrc);
    }
    if (els.lobbyTopTitle) els.lobbyTopTitle.textContent = gameName;
    if (els.lobbyTopCountVal) els.lobbyTopCountVal.textContent = `${state.players.length} / ${maxP}`;
    els.lobbyGameBadge.textContent = gameName;
    if (els.lobbyGamePitch) els.lobbyGamePitch.textContent = meta.pitch || '叫上朋友一起开一局！';
    els.lobbyRoomCode.textContent = state.code;
    const usersIcon = window.PlatformIcons?.svg ? window.PlatformIcons.svg('users') : '';
    const remainNeed = Math.max(0, minP - state.players.length);
    els.lobbyCountText.innerHTML = `<span class="pc-icon-wrap">${usersIcon}</span><span>已入座 ${state.players.length} / ${maxP} 人${remainNeed > 0 ? `（还差 ${remainNeed} 人开局）` : '（已达开局人数）'}</span>`;
    if (els.lobbyProgressFill) {
      const pct = Math.min(100, Math.round((state.players.length / maxP) * 100));
      els.lobbyProgressFill.style.width = `${pct}%`;
    }
    if (els.lobbySettingsRoleHint) {
      els.lobbySettingsRoleHint.textContent = isHost ? '房主可实时切换' : '仅房主可调整';
    }
    syncUserCapsules();
    updateMusicButtons();
    updateSoundButton();

    renderLobbyQr(state.code);

    const supportsBots = state.supportsBots !== false;
    els.btnAddBot.classList.toggle('hidden', !isHost || !supportsBots);
    els.btnAddBot.disabled = state.players.length >= maxP;
    els.btnAddBot.title = state.players.length >= maxP ? '座位已满' : '添加电脑玩家补位';

    // Render dynamic game-specific settings bar (only rebuild when changed to avoid click-dropping layout shifts)
    const schema = state.settingsSchema || [];
    const curSettings = state.settings || {};
    const showBarrelDebug =
      IS_DEBUG_QUERY && state.supportsDebug && state.gameType === 'sixth_barrel' && isHost;
    const barrelDebugReady = Boolean(state.sixthBarrel?.debugReady);
    const showMidnightCoroner = state.gameType === 'midnight_testimony';
    const hasAnySettings = schema.length > 0 || showBarrelDebug || showMidnightCoroner;
    if (els.lobbySettingsCard) {
      els.lobbySettingsCard.classList.toggle('hidden', !hasAnySettings);
    }
    const settingsSig = JSON.stringify([
      isHost,
      schema,
      curSettings,
      showBarrelDebug,
      barrelDebugReady,
      showMidnightCoroner ? (state.players || []).map((p) => [p.id, p.nickname]) : state.players.length
    ]);
    if (settingsSig !== lastLobbySettingsSig) {
      lastLobbySettingsSig = settingsSig;
      els.lobbySettingsBar.innerHTML = '';
      els.lobbySettingsBar.classList.toggle('hidden', !hasAnySettings);
      schema.forEach((group) => {
        const wrap = document.createElement('div');
        wrap.className = 'setting-group';
        const label = document.createElement('span');
        label.className = 'setting-label';
        label.textContent = UI.stripLeadingEmoji ? UI.stripLeadingEmoji(group.label) : group.label;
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

      if (showMidnightCoroner) {
        const wrap = document.createElement('div');
        wrap.className = 'setting-group';
        const label = document.createElement('span');
        label.className = 'setting-label';
        label.textContent = '验尸官（仅下局）';
        wrap.appendChild(label);

        const seg = document.createElement('div');
        seg.className = 'setting-seg';
        const opts = [
          { value: null, label: '随机分配' },
          ...(state.players || []).map((p) => ({ value: p.id, label: p.nickname }))
        ];
        opts.forEach((opt) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `seg-btn${(curSettings.coronerId || null) === opt.value ? ' active' : ''}`;
          btn.textContent = opt.label;
          btn.disabled = !isHost;
          btn.addEventListener('click', () => {
            if (!isHost) return;
            handleUpdateSettings({ coronerId: opt.value });
          });
          seg.appendChild(btn);
        });
        wrap.appendChild(seg);
        els.lobbySettingsBar.appendChild(wrap);
      }

      if (showBarrelDebug) {
        const dbg = document.createElement('div');
        dbg.className = 'sb-lobby-debug-bar';
        dbg.innerHTML = `
          <span>🧪 调试发牌预设${barrelDebugReady ? '（✅ 已就绪）' : ''}：</span>
          <button type="button" class="btn btn-amber btn-xs" id="btn-sb-debug-preset">预设 5 桶吃排 + 小牌自选排</button>
        `;
        els.lobbySettingsBar.appendChild(dbg);
        dbg.querySelector('#btn-sb-debug-preset')?.addEventListener('click', async () => {
          const count = Math.max(2, state.players.length);
          const hands = Array.from({ length: count }, (_, idx) => {
            if (idx === 0) return [1, 34, 55, 62, 73, 81, 88, 92, 97, 102];
            if (idx === 1) return [36, 46, 57, 64, 74, 82, 89, 93, 98, 103];
            return [];
          });
          const rows = [
            [10, 11, 15, 22, 33],
            [40, 44, 50, 52],
            [65, 68],
            [77]
          ];
          const res = await emitGameAction('debug_deal', { hands, rows });
          if (!res.ok) UI.showToast(res.error || '预设失败', 'danger');
          else UI.showToast('🧪 已预设牌局：第1排满5桶（尾33），手牌含 1（必触发自选排）与 34（第6桶吃排）', 'success', 3500);
        });
      }
    }

    // Round-Table Radial Seat Layout (Desktop: seats hug central round oak table; Mobile: 2-col over tabletop)
    els.lobbyPlayersGrid.classList.toggle('grid-10p', maxP > 8);
    els.lobbyPlayersGrid.dataset.maxSeats = String(maxP);
    const getRoundTableCoords = (total) => {
      const presets = {
        2: [[22, 50], [78, 50]],
        3: [[50, 20], [82, 76], [18, 76]],
        4: [[50, 20], [85, 51], [50, 82], [15, 51]],
        5: [[28, 20], [72, 20], [88, 56], [50, 83], [12, 56]],
        6: [[28, 20], [72, 20], [90, 51], [72, 82], [28, 82], [10, 51]],
        8: [[21, 20], [50, 18], [79, 20], [91, 51], [79, 82], [50, 84], [21, 82], [9, 51]],
        10: [[17, 20], [39, 18], [61, 18], [83, 20], [92, 51], [83, 82], [61, 84], [39, 84], [17, 82], [8, 51]]
      };
      if (presets[total]) return presets[total];
      return Array.from({ length: total }, (_, idx) => {
        const ang = (-Math.PI / 2) + (idx / total) * Math.PI * 2;
        return [Math.round(50 + 41 * Math.cos(ang)), Math.round(51 + 33 * Math.sin(ang))];
      });
    };
    const seatCoords = getRoundTableCoords(maxP);
    const playersSig = JSON.stringify([
      isHost,
      maxP,
      state.me?.id || '',
      (state.players || []).map((p) => [p.id, p.nickname, p.isHost, p.isBot, p.connected])
    ]);
    if (playersSig !== lastLobbyPlayersSig) {
      const sameRoom = lastLobbyRoomCode === state.code;
      const prevIds = sameRoom ? new Set(lastLobbyPlayerIds) : new Set();
      const nextIds = new Set((state.players || []).map((p) => p.id));
      const newlyJoined = sameRoom ? (state.players || []).filter((p) => !prevIds.has(p.id)) : [];
      if (sameRoom && newlyJoined.length > 0) {
        SFX.emote();
        const freshHumans = newlyJoined.filter((p) => !p.isBot && p.id !== state.me?.id);
        if (freshHumans.length === 1) {
          UI.showToast(`${freshHumans[0].nickname} 加入了房间`, 'info', 2200);
        }
      }
      lastLobbyRoomCode = state.code;
      lastLobbyPlayerIds = nextIds;
      lastLobbyPlayersSig = playersSig;

      const svg = (name) => (window.PlatformIcons?.svg ? window.PlatformIcons.svg(name) : '');
      els.lobbyPlayersGrid.innerHTML = '';
      for (let i = 0; i < maxP; i++) {
        const p = state.players[i];
        const [sx, sy] = seatCoords[i] || [50, 50];
        const div = document.createElement('div');
        div.style.setProperty('--seat-x', `${sx}%`);
        div.style.setProperty('--seat-y', `${sy}%`);
        if (p) {
          const isMe = p.id === state.me?.id;
          const isJustJoined = newlyJoined.some((np) => np.id === p.id);
          const canKickHuman = isHost && !p.isBot && !isMe;
          const canRemoveBot = isHost && p.isBot;
          div.className = `lobby-seat${p.isHost ? ' is-host' : ''}${p.isBot ? ' is-bot' : ''}${
            isMe ? ' is-me' : ''
          }${!p.connected ? ' is-offline' : ''}${isJustJoined ? ' seat-just-joined' : ''}${
            canKickHuman || canRemoveBot ? ' is-kickable' : ''
          }`;
          div.dataset.seatPlayerId = p.id;
          div.innerHTML = `
            <div class="seat-avatar">
              ${p.isHost ? `<span class="seat-crown-float">${svg('crown')}</span>` : ''}
              ${UI.renderAvatar(p, { isMe, prefix: 'lb' + i })}
            </div>
            <div class="seat-name" title="${UI.escapeHtml(p.nickname)}">${UI.escapeHtml(p.nickname)}</div>
            <div class="seat-badges">
              ${p.isHost ? `<span class="mini-tag host">${svg('crown')}房主</span>` : ''}
              ${isMe ? '<span class="mini-tag me">我</span>' : ''}
              ${p.isBot ? `<span class="mini-tag bot">${svg('bot')}电脑</span>` : ''}
              ${p.connected ? `<span class="mini-tag ready">${svg('check')}已就绪</span>` : `<span class="mini-tag offline">${svg('offline')}离线</span>`}
            </div>
            ${canRemoveBot ? `<button type="button" class="seat-kick-btn" data-remove-bot="${p.id}" title="移除该电脑玩家">${svg('close')}移除</button>` : ''}
            ${canKickHuman ? `<button type="button" class="seat-kick-btn" data-kick="${p.id}" title="移出该玩家">${svg('kick')}移出</button>` : ''}
          `;
          if (canKickHuman) {
            div.addEventListener('click', (e) => {
              if (e.target.closest('button')) return;
              requestKickPlayer(p.id);
            });
          } else if (canRemoveBot) {
            div.addEventListener('click', (e) => {
              if (e.target.closest('button')) return;
              handleRemoveBot(p.id);
            });
          }
        } else {
          div.className = 'lobby-seat empty';
          div.innerHTML = `
            <div class="seat-empty-silhouette">${svg('seatSilhouette')}</div>
            <div class="seat-empty-pill">等待加入</div>
          `;
        }
        els.lobbyPlayersGrid.appendChild(div);
      }

      els.lobbyPlayersGrid.querySelectorAll('[data-kick]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          requestKickPlayer(btn.dataset.kick);
        });
      });
      els.lobbyPlayersGrid.querySelectorAll('[data-remove-bot]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          handleRemoveBot(btn.dataset.removeBot);
        });
      });
    }

    if (!isHost) {
      closeKickConfirmModal();
    } else if (
      pendingKickTargetId &&
      !(state.players || []).some(
        (p) => p.id === pendingKickTargetId && !p.isBot && p.id !== state.me?.id
      )
    ) {
      closeKickConfirmModal();
    }

    if (isHost) {
      els.btnStartGame.classList.remove('hidden');
      els.lobbyWaitTip.classList.add('hidden');
      const canStart = state.players.length >= minP;
      const setStartLabel = (txt) => {
        if (els.btnStartGameLabel) els.btnStartGameLabel.textContent = txt;
        else els.btnStartGame.textContent = txt;
      };
      if (isStartingGame && canStart) {
        els.btnStartGame.disabled = true;
        els.btnStartGame.classList.add('is-loading');
        els.btnStartGame.classList.remove('is-ready-glow');
        setStartLabel('正在发牌开局…');
      } else {
        if (!canStart && isStartingGame) clearStartGamePending();
        els.btnStartGame.disabled = !canStart;
        els.btnStartGame.classList.remove('is-loading');
        els.btnStartGame.classList.toggle('is-ready-glow', canStart);
        setStartLabel(
          canStart
            ? `开始「${gameName}」（${state.players.length} 人已就绪）`
            : `人数不足 · 至少 ${minP} 人开局（还差 ${minP - state.players.length} 人）`
        );
      }
    } else {
      clearStartGamePending();
      els.btnStartGame.classList.add('hidden');
      els.btnStartGame.classList.remove('is-ready-glow');
      els.lobbyWaitTip.classList.remove('hidden');
      const waitTxt =
        state.players.length < minP
          ? `已就绪 · 还差 ${minP - state.players.length} 人即可开局`
          : '全员已就绪 · 等待房主点击开始游戏…';
      if (els.lobbyWaitTipText) els.lobbyWaitTipText.textContent = waitTxt;
      else els.lobbyWaitTip.textContent = waitTxt;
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
    // Preserve game-scoped reduced-motion modifier class when syncing theme class
    const keepBcReduced =
      state.gameType === 'bomb_cat' && els.app.classList.contains('bc-reduced-motion');
    const keepAvReduced =
      state.gameType === 'avalon' && els.app.classList.contains('av-reduced-motion');
    els.app.className = `${state.themeClass || 'theme-bomb-cat'}${keepBcReduced ? ' bc-reduced-motion' : ''}${keepAvReduced ? ' av-reduced-motion' : ''}`;

    els.gameRoomCode.textContent = state.code;
    els.gameNameBadge.textContent = state.gameName || window.PlatformGameMeta?.[state.gameType]?.name || '';
    els.gameRoundBadge.textContent = `第 ${state.roundNumber} 局`;
    syncUserCapsules();
    updateMusicButtons();
    updateSoundButton();

    const isHostPlaying = Boolean(state.me?.isHost && state.status === 'playing');
    if (els.btnHostRoster) {
      els.btnHostRoster.classList.toggle('hidden', !isHostPlaying);
    }
    if (!isHostPlaying) {
      closeHostRosterModal();
      if (!state.me?.isHost) closeKickConfirmModal();
    } else if (els.modalHostRoster && !els.modalHostRoster.classList.contains('hidden')) {
      renderHostRosterModal(state);
    }
    if (
      pendingKickTargetId &&
      !(state.players || []).some(
        (p) => p.id === pendingKickTargetId && !p.isBot && p.id !== state.me?.id
      )
    ) {
      closeKickConfirmModal();
    }

    const spectators = (state.players || []).filter((p) => p.spectator);
    if (spectators.length > 0) {
      const eyeSvg = window.PlatformIcons?.svg ? window.PlatformIcons.svg('eye') : '';
      els.spectatorsPill.classList.remove('hidden');
      els.spectatorsPill.innerHTML = `${eyeSvg} 观战：${UI.escapeHtml(spectators.map((s) => s.nickname).join('、'))}`;
    } else {
      els.spectatorsPill.classList.add('hidden');
    }

    const client = activateGameClient(state.gameType);
    const logs = client?.getDisplayLogs?.(state) ?? state.logs ?? [];
    UI.renderLogList(
      els.logList,
      els.btnMobileLog,
      logs,
      `${state.code}:${state.roundNumber}`,
      state.players || [],
      state.me?.id || ''
    );

    if (client) {
      if (client.guideTabLabel) {
        const cleanGuide = UI.stripLeadingEmoji ? UI.stripLeadingEmoji(client.guideTabLabel) : client.guideTabLabel;
        const cardsSvg = window.PlatformIcons?.svg ? window.PlatformIcons.svg('cards') : '';
        els.tabBtnGuide.innerHTML = `<span class="pc-icon-wrap">${cardsSvg}</span><span>${UI.escapeHtml(cleanGuide)}</span>`;
      }
      renderQuickPhrases(client);
      client.render(state);
    }

    // Shared Game Over Modal
    if (state.status === 'finished') {
      els.modalGameover.classList.remove('hidden');
      if (state.roundNumber > lastFinishedRoundCelebrated) {
        lastFinishedRoundCelebrated = state.roundNumber;
        if (state.gameType === 'avalon') {
          window.AvalonAudio?.victoryBell?.(state.winnerTeam === 'good');
        } else if (state.gameType === 'sixth_barrel') {
          SFX.barrelCrown();
        } else if (state.gameType !== 'three_kingdoms' && state.gameType !== 'midnight_testimony') {
          SFX.win();
        }
      }
      if (state.gameType === 'bomb_cat') {
        const isLoser =
          Boolean(state.winnerId && state.me && !state.me.spectator && state.winnerId !== state.me.id);
        UI.startConfetti(els.confettiLayer, { mode: isLoser ? 'ash' : 'storybook_win' });
      } else if (state.gameType !== 'midnight_testimony') {
        UI.startConfetti(els.confettiLayer);
      }

      const summary = client?.renderGameOverStandings
        ? client.renderGameOverStandings(state)
        : {
            avatar: '🏆',
            title: '对局结束！',
            subtitle: `第 ${state.roundNumber} 局结束`,
            rowsHtml: ''
          };

      const winnerPlayer = state.winnerId
        ? (state.players || []).find((p) => p.id === state.winnerId)
        : null;
      if (winnerPlayer) {
        els.gameoverAvatar.innerHTML = UI.renderAvatar(winnerPlayer, {
          isMe: winnerPlayer.id === state.me?.id,
          size: 'lg',
          prefix: 'win'
        });
      } else {
        els.gameoverAvatar.innerHTML = window.PlatformIcons?.svg
          ? window.PlatformIcons.svg('trophy')
          : UI.escapeHtml(summary.avatar || '');
      }
      els.gameoverTitle.textContent = UI.stripLeadingEmoji ? UI.stripLeadingEmoji(summary.title) : summary.title;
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
    window.PlatformLoading?.hide();
    if (roomState) menu.trackRound(roomState);
    if (!roomState) {
      showScreen('home');
      return;
    }
    if (roomState.status === 'lobby') {
      if (activeGameClient) clearGamePresentation();
      showScreen('lobby');
      renderLobby(roomState);
    } else {
      clearStartGamePending();
      lastLobbySettingsSig = '';
      lastLobbyPlayersSig = '';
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

  socket.on('player_emote', (payload) => {
    const { playerId, emoji, isPhrase } = payload || {};
    SFX.emote();
    if (activeGameClient && typeof activeGameClient.onSocketEvent === 'function') {
      const handled = activeGameClient.onSocketEvent('player_emote', payload);
      if (handled === true) return;
    }
    const anchor = getSeatAnchorElement(playerId);
    UI.showEmoteOnSeat(anchor, emoji, isPhrase);
  });

  socket.on('kicked', ({ message }) => {
    const msg = message || '你已被房主移出房间';
    returnHome();
    if (els.kickedNoticeText) els.kickedNoticeText.textContent = msg;
    if (els.modalKickedNotice) els.modalKickedNotice.classList.remove('hidden');
    UI.showToast(msg, 'danger', 5500);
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
    'card_effect',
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

  els.btnLobbyLeave.addEventListener('click', requestLeaveRoom);
  els.btnLobbyTopLeave?.addEventListener('click', requestLeaveRoom);
  els.btnGameLeave.addEventListener('click', requestLeaveRoom);
  els.btnLeaveCancel?.addEventListener('click', closeLeaveConfirmModal);
  els.btnLeaveCloseX?.addEventListener('click', closeLeaveConfirmModal);
  els.btnLeaveConfirm?.addEventListener('click', handleLeaveRoom);
  els.modalLeaveConfirm?.addEventListener('click', (e) => {
    if (e.target === els.modalLeaveConfirm) closeLeaveConfirmModal();
  });
  els.btnAddBot.addEventListener('click', handleAddBot);
  els.btnStartGame.addEventListener('click', handleStartGame);
  els.btnRematch.addEventListener('click', handleRematch);
  els.btnBackLobby.addEventListener('click', handleReturnToLobby);

  els.btnLobbyRules.addEventListener('click', () => openRulesModal(roomState?.gameType));
  els.btnLobbyRulesTop?.addEventListener('click', () => openRulesModal(roomState?.gameType));
  els.btnGameRules.addEventListener('click', () => openRulesModal(roomState?.gameType));
  els.btnRulesClose.addEventListener('click', () => els.modalRules.classList.add('hidden'));
  els.btnRulesCloseX?.addEventListener('click', () => els.modalRules.classList.add('hidden'));
  els.modalRules?.addEventListener('click', (e) => {
    if (e.target === els.modalRules) els.modalRules.classList.add('hidden');
  });

  els.btnHostRoster?.addEventListener('click', openHostRosterModal);
  els.btnHostRosterClose?.addEventListener('click', closeHostRosterModal);
  els.btnHostRosterX?.addEventListener('click', closeHostRosterModal);
  els.modalHostRoster?.addEventListener('click', (e) => {
    if (e.target === els.modalHostRoster) closeHostRosterModal();
  });

  els.btnKickCancel?.addEventListener('click', closeKickConfirmModal);
  els.btnKickCloseX?.addEventListener('click', closeKickConfirmModal);
  els.btnKickConfirm?.addEventListener('click', confirmKickPlayer);
  els.modalKickConfirm?.addEventListener('click', (e) => {
    if (e.target === els.modalKickConfirm) closeKickConfirmModal();
  });

  els.btnKickedNoticeClose?.addEventListener('click', () => {
    els.modalKickedNotice?.classList.add('hidden');
  });
  els.modalKickedNotice?.addEventListener('click', (e) => {
    if (e.target === els.modalKickedNotice) els.modalKickedNotice.classList.add('hidden');
  });

  const handleToggleSfx = () => {
    const nowEnabled = SFX.toggle();
    updateSoundButton();
    UI.showToast(nowEnabled ? '音效已开启' : '音效已静音', 'info', 1800);
  };
  els.btnSoundToggle?.addEventListener('click', handleToggleSfx);
  els.btnLobbySfx?.addEventListener('click', handleToggleSfx);

  const handleToggleMusic = () => {
    if (!window.PartyMenuAudio?.toggleMusic) return;
    const nowOn = window.PartyMenuAudio.toggleMusic();
    updateMusicButtons(nowOn);
    UI.showToast(nowOn ? '背景音乐已开启' : '背景音乐已关闭', 'info', 1800);
  };
  els.btnLobbyMusic?.addEventListener('click', handleToggleMusic);
  els.btnGameMusic?.addEventListener('click', handleToggleMusic);

  window.addEventListener('party:profile-change', () => {
    syncUserCapsules();
    if (roomState?.status === 'lobby') {
      lastLobbyPlayersSig = '';
      renderLobby(roomState);
    }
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

  // Collapsible Log & Card Guide Drawer (Desktop + Mobile)
  els.btnMobileLog.addEventListener('click', () => {
    openMobileSidebar(!els.sidebarPanel.classList.contains('open'));
  });
  els.btnLiveTickerOpen?.addEventListener('click', () => openMobileSidebar(true));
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

  const menu = window.mountPartyMenu({
    selectGame(id) { selectedGameId = id; },
    getRulesContent, saveNickname
  });
  window.PartyMenuAudio?.onChange?.((on) => updateMusicButtons(on));
  updateMusicButtons();
  updateSoundButton();
  syncUserCapsules();
  window.PlatformIcons?.hydrate?.(document);
  loadGameCatalog();
})();
