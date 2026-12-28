import {
  ALLOWED_EMOTES,
  ALLOWED_PHRASES,
  AVATAR_POOL,
  BOT_NAMES,
  ROOM_CODE_CHARS,
  formatTime,
  generateId
} from './constants.js';

const banName = name => name.normalize('NFKC').trim().toLowerCase();

function nextHost(room, departing) {
  const index = room.players.indexOf(departing);
  const order = [...room.players.slice(index + 1), ...room.players.slice(0, index)]
    .filter(p => !p.isBot);
  return order.find(p => p.connected && !p.spectator) ?? order.find(p => p.connected) ?? order[0];
}

function cancelHostTransfer(room) {
  if (room.hostTimer == null) return;
  clearTimeout(room.hostTimer);
  room.hostTimer = null;
}

// If all humans disconnected there was no online successor. Hand the room
// back to a seated human without displacing an already active host.
function restoreHost(room, player) {
  if (player.id === room.hostId) return cancelHostTransfer(room);
  if (player.spectator || room.hostTimer != null || room.players.some(p => p.id === room.hostId && p.connected && !p.isBot)) return;
  room.hostId = player.id;
}

function releaseTakeovers(room, game) {
  if (!room.players.some(p => p.takeover)) return;
  room.players = room.players.filter(p => !p.takeover);
  game.onSeatsChanged?.(room);
}

export class PlatformManager {
  constructor(registry, options = {}) {
    this.registry = registry;
    this.rooms = new Map();
    this.socketToPlayer = new Map(); // socketId -> { roomCode, playerId }
    this.options = options;
    this.rng = options.rng ?? Math.random;
    this.onBroadcast = options.onBroadcast ?? (() => {});
    this.onPrivateEvent = options.onPrivateEvent ?? (() => {});
    this.onRoomEvent = options.onRoomEvent ?? (() => {});
  }

  getGameModule(roomOrGameId) {
    const id = typeof roomOrGameId === 'string' ? roomOrGameId : roomOrGameId?.gameType;
    const mod = this.registry.get(id);
    if (!mod) throw new Error(`未知游戏类型: ${id}`);
    return mod;
  }

  createGameContext(room) {
    return {
      rng: this.rng,
      options: this.options,
      addLog: (text, tone = 'info') => this.addLog(room, text, tone),
      broadcast: () => this.broadcastAndSchedule(room),
      broadcastOnly: () => this.onBroadcast(room),
      refreshPlayer: (playerId) =>
        this.onPrivateEvent(playerId, 'room_state', this.getViewForPlayer(room, playerId)),
      emitPrivate: (playerId, eventName, payload) =>
        this.onPrivateEvent(playerId, eventName, payload),
      emitRoom: (eventName, payload) => this.onRoomEvent(room, eventName, payload),
      finishGame: (winnerOrPayload) => this.finishGame(room, winnerOrPayload),
      isRoomAlive: () => this.rooms.get(room.code) === room
    };
  }

  generateRoomCode() {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += ROOM_CODE_CHARS[Math.floor(this.rng() * ROOM_CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('无法生成房间码，请重试');
  }

  normalizeNickname(nickname) {
    const clean = String(nickname || '').trim();
    if (!clean) throw new Error('请输入昵称');
    if (clean.length > 14) throw new Error('昵称最多 14 个字符');
    return clean;
  }

  normalizeRoomCode(code) {
    const clean = String(code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(clean)) {
      throw new Error('请输入 6 位有效房间码');
    }
    return clean;
  }

  pickAvatar(room) {
    const used = new Set(room.players.map((p) => p.avatar));
    const available = AVATAR_POOL.filter((a) => !used.has(a));
    const pool = available.length > 0 ? available : AVATAR_POOL;
    return pool[Math.floor(this.rng() * pool.length)];
  }

  addLog(room, text, tone = 'info') {
    room.lastActivityAt = Date.now();
    room.logSeq += 1;
    room.logs.push({
      id: room.logSeq,
      time: formatTime(),
      text,
      tone
    });
    if (room.logs.length > 120) {
      room.logs.splice(0, room.logs.length - 120);
    }
  }

  clearAllTimers(room) {
    cancelHostTransfer(room);
    this.clearGameTimers(room);
  }

  clearGameTimers(room) {
    const mod = this.registry.get(room.gameType);
    if (mod?.clearTimers) {
      mod.clearTimers(room);
    }
  }

  broadcastAndSchedule(room) {
    this.onBroadcast(room);
    if (!this.rooms.has(room.code) || room.status !== 'playing') return;
    const mod = this.registry.get(room.gameType);
    if (mod?.scheduleBotStep) {
      mod.scheduleBotStep(room, this.createGameContext(room));
    }
  }

  // ==================== SHARED ROOM & PLAYER LIFECYCLE ====================
  createRoom(socketId, rawNickname, gameType = 'bomb_cat', browserSession = null) {
    const game = this.getGameModule(gameType);
    if (game.comingSoon) {
      throw new Error(`「${game.name}」即将上线，敬请期待！`);
    }

    const nickname = this.normalizeNickname(rawNickname);
    this.detachSocket(socketId);

    const code = this.generateRoomCode();
    const defaultSettings = game.getDefaultSettings
      ? game.getDefaultSettings(this.options)
      : { ...(game.defaultSettings || {}) };

    const room = {
      code,
      gameType: game.id,
      status: 'lobby', // 'lobby' | 'playing' | 'finished'
      phase: 'LOBBY',
      hostId: null,
      players: [],
      removed: { sockets: new Set(), tokens: new Set(), names: new Set(), sessions: new Set() },
      settings: defaultSettings,
      winnerId: null,
      winnerTeam: null,
      roundNumber: 0,
      logs: [],
      logSeq: 0,
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
      finishedAt: null
    };

    if (game.initRoom) {
      game.initRoom(room, this.options);
    }

    const player = {
      id: generateId('p'),
      token: generateId('tok'),
      browserSession,
      socketId,
      nickname,
      avatar: this.pickAvatar(room),
      seatIndex: 0,
      alive: true,
      spectator: false,
      isBot: false,
      connected: true,
      lastEmoteAt: 0,
      hand: []
    };

    room.players.push(player);
    room.hostId = player.id;
    this.rooms.set(code, room);
    this.socketToPlayer.set(socketId, { roomCode: code, playerId: player.id });
    this.addLog(
      room,
      `${player.avatar} ${player.nickname} 创建了【${game.name}】房间 ${code}`,
      'system'
    );

    this.onBroadcast(room);
    return { room, player, reconnected: false };
  }

  joinRoom(socketId, rawRoomCode, rawNickname, sessionToken = null, browserSession = null) {
    const code = this.normalizeRoomCode(rawRoomCode);
    const nickname = this.normalizeNickname(rawNickname);
    const room = this.rooms.get(code);
    if (!room) {
      throw new Error(`房间 ${code} 不存在，请检查房间码`);
    }
    const game = this.getGameModule(room);

    const existing = room.players.find((p) => p.nickname === nickname);
    const tokenMatches = Boolean(sessionToken && existing?.token === sessionToken && !existing.isBot);
    const removed = room.removed;
    // A valid different seat may share a browser (two tabs). A removed socket
    // or revoked token cannot use even that exception.
    if (removed.sockets.has(socketId) || removed.tokens.has(sessionToken) ||
        (!tokenMatches && (removed.names.has(banName(nickname)) || removed.sessions.has(browserSession)))) {
      throw new Error('你已被房主移出本房间，本房间内不能重新加入');
    }
    if (existing) {
      if (existing.isBot) {
        throw new Error('该昵称已被电脑玩家占用，请换一个昵称');
      }
      // A nickname alone must not grant access to another player's private state.
      const hasPrivateState = room.status === 'playing' || (game.protectFinishedSeat && room.status === 'finished');
      if ((room.gameType === 'avalon' || game.requiresSeatToken) && hasPrivateState && !existing.spectator &&
          existing.socketId !== socketId && !tokenMatches) {
        throw new Error(`请在原标签页恢复${game.name}座位，或换一个昵称观战`);
      }
      if (!existing.connected || tokenMatches || existing.socketId === socketId) {
        if (existing.socketId !== socketId) this.detachSocket(socketId);
        if (existing.socketId && existing.socketId !== socketId) {
          this.socketToPlayer.delete(existing.socketId);
        }
        existing.socketId = socketId;
        existing.browserSession = browserSession ?? existing.browserSession;
        existing.connected = true;
        restoreHost(room, existing);
        game.onConnectionChange?.(room, existing, this.createGameContext(room));
        this.socketToPlayer.set(socketId, { roomCode: code, playerId: existing.id });
        this.addLog(room, `${existing.avatar} ${existing.nickname} 重连回到房间`, 'system');
        this.onBroadcast(room);
        return { room, player: existing, reconnected: true };
      }
      throw new Error('该昵称已在房间中在线，请更换昵称或等待原连接断开');
    }

    if (room.players.length >= game.maxPlayers) {
      throw new Error(`房间已满（最多 ${game.maxPlayers} 人）`);
    }

    this.detachSocket(socketId);

    const isLateSpectator = room.status === 'playing';
    const player = {
      id: generateId('p'),
      token: generateId('tok'),
      browserSession,
      socketId,
      nickname,
      avatar: this.pickAvatar(room),
      seatIndex: isLateSpectator ? -1 : room.players.length,
      alive: !isLateSpectator,
      spectator: isLateSpectator,
      isBot: false,
      connected: true,
      lastEmoteAt: 0,
      hand: []
    };

    room.players.push(player);
    restoreHost(room, player);
    if (!isLateSpectator) game.onSeatsChanged?.(room);
    this.socketToPlayer.set(socketId, { roomCode: code, playerId: player.id });
    if (isLateSpectator) {
      this.addLog(
        room,
        `👀 ${player.avatar} ${player.nickname} 加入观战（下一局将自动入座）`,
        'system'
      );
    } else {
      this.addLog(room, `${player.avatar} ${player.nickname} 加入了房间`, 'system');
    }

    this.onBroadcast(room);
    return { room, player, reconnected: false };
  }

  addBot(socketId) {
    const { room, player } = this.getContextBySocket(socketId);
    const game = this.getGameModule(room);
    if (!game.supportsBots) {
      throw new Error('当前游戏不支持电脑补位');
    }
    if (room.hostId !== player.id) {
      throw new Error('只有房主可以添加电脑玩家');
    }
    if (room.status !== 'lobby') {
      throw new Error('只能在等待室添加电脑玩家');
    }
    if (room.players.length >= game.maxPlayers) {
      throw new Error(`房间已满（最多 ${game.maxPlayers} 人）`);
    }

    const usedNames = new Set(room.players.map((p) => p.nickname));
    let botName = BOT_NAMES.find((n) => !usedNames.has(n));
    if (!botName) {
      let idx = 1;
      while (usedNames.has(`电脑·${idx}号`)) idx++;
      botName = `电脑·${idx}号`;
    }

    const bot = {
      id: generateId('bot'),
      token: generateId('btok'),
      socketId: null,
      nickname: botName,
      avatar: this.pickAvatar(room),
      seatIndex: room.players.length,
      alive: true,
      spectator: false,
      isBot: true,
      connected: true,
      lastEmoteAt: 0,
      hand: []
    };

    room.players.push(bot);
    game.onSeatsChanged?.(room);
    this.addLog(room, `🤖 房主添加了电脑玩家 ${bot.avatar} ${bot.nickname}`, 'system');
    this.onBroadcast(room);
    return bot;
  }

  removeBot(socketId, targetPlayerId) {
    const { room, player } = this.getContextBySocket(socketId);
    if (room.hostId !== player.id) {
      throw new Error('只有房主可以移除电脑玩家');
    }
    if (room.status === 'playing') {
      throw new Error('对局进行中无法移除电脑玩家');
    }
    const target = room.players.find((p) => p.id === targetPlayerId);
    if (!target || !target.isBot) {
      throw new Error('目标不是电脑玩家');
    }
    this.removePlayerRecord(room, target.id, `🤖 房主移除了电脑玩家 ${target.nickname}`);
  }

  updateSettings(socketId, payload = {}) {
    const { room, player } = this.getContextBySocket(socketId);
    const game = this.getGameModule(room);
    if (room.hostId !== player.id) {
      throw new Error('只有房主可以调整房间设置');
    }
    if (room.status !== 'lobby') {
      throw new Error('只能在等待室调整房间设置');
    }
    if (!game.updateSettings) {
      throw new Error('该游戏没有可调整的房间设置');
    }
    const result = game.updateSettings(room, payload, this.createGameContext(room));
    this.onBroadcast(room);
    return result;
  }

  // A dropped connection (including refresh) is not an explicit leave_room.
  // Keep this room timer independent of phase changes and game settlement.
  deferHostTransfer(room, player) {
    if (!room.players.some(p => !p.isBot && p.connected)) return cancelHostTransfer(room);
    if (player.id !== room.hostId) return;
    cancelHostTransfer(room);
    const timer = setTimeout(() => {
      if (room.hostTimer !== timer || this.rooms.get(room.code) !== room) return;
      room.hostTimer = null;
      if (player.connected || room.hostId !== player.id) return;
      const successor = nextHost(room, player);
      if (!successor?.connected) return;
      room.hostId = successor.id;
      this.onBroadcast(room);
    }, this.options.disconnectTimeoutMs ?? 60000);
    timer.unref?.();
    room.hostTimer = timer;
  }

  detachSocket(socketId) {
    const binding = this.socketToPlayer.get(socketId);
    if (!binding) return;
    this.socketToPlayer.delete(socketId);
    const room = this.rooms.get(binding.roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === binding.playerId);
    if (player && player.socketId === socketId) {
      player.connected = false;
      player.socketId = null;
      this.deferHostTransfer(room, player);
      this.getGameModule(room).onConnectionChange?.(room, player, this.createGameContext(room));
      this.addLog(room, `${player.avatar} ${player.nickname} 断开了连接`, 'warn');
      this.onBroadcast(room);
    }
  }

  handleDisconnect(socketId) {
    this.detachSocket(socketId);
  }

  leaveRoom(socketId) {
    const binding = this.socketToPlayer.get(socketId);
    if (!binding) return;
    const room = this.rooms.get(binding.roomCode);
    this.socketToPlayer.delete(socketId);
    if (!room) return;

    const idx = room.players.findIndex((p) => p.id === binding.playerId);
    if (idx === -1) return;
    const player = room.players[idx];

    if (room.status === 'playing' && !player.spectator) {
      player.connected = false;
      player.socketId = null;
      if (room.hostId === player.id) {
        const successor = nextHost(room, player);
        if (!successor) {
          this.clearAllTimers(room);
          this.rooms.delete(room.code);
          return;
        }
        room.hostId = successor.id;
      }
      if (!room.players.some(p => !p.isBot && p.connected)) cancelHostTransfer(room);
      this.getGameModule(room).onConnectionChange?.(room, player, this.createGameContext(room));
      this.addLog(room, `${player.avatar} ${player.nickname} 暂时离开了牌桌`, 'warn');
      this.onBroadcast(room);
      return;
    }

    this.removePlayerRecord(room, player.id, `${player.nickname} 离开了房间`);
  }

  kickPlayer(socketId, targetPlayerId) {
    const { room, player } = this.getContextBySocket(socketId);
    const game = this.getGameModule(room);

    if (room.hostId !== player.id) {
      throw new Error('只有当前房主可以移出玩家');
    }
    if (targetPlayerId === player.id) {
      throw new Error('不能踢出自己');
    }
    const target = room.players.find((p) => p.id === targetPlayerId);
    if (!target) {
      throw new Error('目标玩家不存在');
    }
    if (target.isBot) {
      if (room.status !== 'playing') {
        this.removePlayerRecord(room, target.id, `🤖 房主移除了电脑玩家 ${target.nickname}`);
        return;
      }
      throw new Error('对局进行中无法踢出电脑玩家');
    }
    if (target.socketId) {
      this.onPrivateEvent(target.id, 'kicked', { message: '你已被房主移出房间' });
      room.removed.sockets.add(target.socketId);
      this.socketToPlayer.delete(target.socketId);
    }
    if (target.browserSession) room.removed.sessions.add(target.browserSession);
    room.removed.names.add(banName(target.nickname));
    room.removed.tokens.add(target.token);
    target.socketId = null;
    target.token = null;
    target.browserSession = null;
    const log = target.nickname + '已被房主移出';
    if (room.status !== 'playing' || target.spectator) {
      this.removePlayerRecord(room, target.id, log);
      return;
    }

    // Do not rebuild the game or move the seat: the same id owns its private
    // cards and any sealed action. A replacement is retired before the next deal.
    target.isBot = true;
    target.connected = true;
    target.takeover = true;
    this.addLog(room, log, 'system');
    game.onBotTakeover?.(room, target, this.createGameContext(room));
    this.broadcastAndSchedule(room);
  }

  removePlayerRecord(room, playerId, logText) {
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;
    const game = this.getGameModule(room);
    const removed = room.players[idx];
    const successor = room.hostId === playerId ? nextHost(room, removed) : null;
    if (removed.socketId) {
      this.socketToPlayer.delete(removed.socketId);
    }

    const currentId =
      room.status === 'playing' && typeof room.currentPlayerIndex === 'number'
        ? room.players[room.currentPlayerIndex]?.id
        : null;
    room.players.splice(idx, 1);
    if (!removed.spectator) game.onSeatsChanged?.(room);

    let seat = 0;
    for (const p of room.players) {
      if (!p.spectator) {
        p.seatIndex = seat++;
      }
    }

    const remainingHumans = room.players.filter((p) => !p.isBot);
    if (room.players.length === 0 || remainingHumans.length === 0) {
      this.clearAllTimers(room);
      this.rooms.delete(room.code);
      return;
    }

    if (!remainingHumans.some(p => p.connected)) cancelHostTransfer(room);
    if (currentId) {
      const nextCurIdx = room.players.findIndex((p) => p.id === currentId);
      if (nextCurIdx !== -1) room.currentPlayerIndex = nextCurIdx;
    }

    if (room.hostId === removed.id) {
      room.hostId = successor.id;
      this.addLog(
        room,
        `${logText}，${successor.nickname} 成为新房主`,
        'system'
      );
    } else {
      this.addLog(room, logText, 'system');
    }

    if (room.status === 'finished' && room.players.filter(p => !p.takeover).length < game.minPlayers) {
      releaseTakeovers(room, game);
      room.players.forEach((p, i) => { p.seatIndex = i; p.spectator = false; });
      room.status = 'lobby';
      room.phase = 'LOBBY';
      room.winnerId = null;
      room.winnerTeam = null;
    }

    this.onBroadcast(room);
  }

  getContextBySocket(socketId) {
    const binding = this.socketToPlayer.get(socketId);
    if (!binding) throw new Error('你当前不在任何房间中');
    const room = this.rooms.get(binding.roomCode);
    if (!room) throw new Error('房间不存在');
    const player = room.players.find((p) => p.id === binding.playerId);
    if (!player || player.socketId !== socketId || player.isBot) throw new Error('玩家信息不存在');
    return { room, player };
  }

  startGame(socketId, { isRematch = false } = {}) {
    const { room, player } = this.getContextBySocket(socketId);
    const game = this.getGameModule(room);

    if (!isRematch && room.hostId !== player.id) {
      throw new Error('只有房主可以开始游戏');
    }
    if (isRematch) game.validateRematch?.(room, player);
    if (room.status === 'playing') {
      throw new Error('对局已经在进行中');
    }
    const nextPlayers = room.players.filter(p => !p.takeover);
    if (nextPlayers.length < game.minPlayers) {
      throw new Error(
        `至少需要 ${game.minPlayers} 名玩家才能开始【${game.name}】（当前 ${nextPlayers.length} 人）`
      );
    }
    if (nextPlayers.length > game.maxPlayers) {
      throw new Error(`【${game.name}】最多支持 ${game.maxPlayers} 名玩家`);
    }

    // Validate the complete assignment before entering play or changing any
    // seat. A bad role plan must leave the lobby/previous result recoverable.
    const ctx = this.createGameContext(room);
    const plan = game.prepareStart?.({ ...room, players: nextPlayers }, ctx);
    this.clearGameTimers(room);
    releaseTakeovers(room, game);
    room.status = 'playing';
    room.finishedAt = null;
    room.lastActivityAt = Date.now();
    room.roundNumber += 1;
    room.winnerId = null;
    room.winnerTeam = null;

    room.players.forEach((p, idx) => {
      p.seatIndex = idx;
      p.alive = true;
      p.spectator = false;
    });

    game.startGame(room, ctx, plan);
    this.broadcastAndSchedule(room);
    return room;
  }

  returnToLobby(socketId) {
    const { room } = this.getContextBySocket(socketId);
    const game = this.getGameModule(room);
    if (room.status !== 'finished') {
      throw new Error('只能在游戏结束后返回等待室');
    }
    this.clearGameTimers(room);
    releaseTakeovers(room, game);
    room.status = 'lobby';
    room.phase = 'LOBBY';
    room.winnerId = null;
    room.winnerTeam = null;
    room.players.forEach((p, idx) => {
      p.seatIndex = idx;
      p.alive = true;
      p.spectator = false;
      p.hand = [];
    });
    if (game.resetToLobby) {
      game.resetToLobby(room);
    }
    this.addLog(room, '🏠 房间已返回等待室，可调整玩家或房间设置', 'system');
    this.onBroadcast(room);
    return room;
  }

  finishGame(room, outcome) {
    this.clearGameTimers(room);
    room.status = 'finished';
    room.phase = 'GAME_OVER';
    room.finishedAt = Date.now();
    room.lastActivityAt = Date.now();

    // Supports both single-winner player object (Bomb Cat) and team victory object (Avalon)
    if (outcome && typeof outcome === 'object' && outcome.winnerTeam) {
      room.winnerId = outcome.winnerId || null;
      room.winnerTeam = outcome.winnerTeam;
      if (outcome.logText) {
        this.addLog(room, outcome.logText, 'highlight');
      }
      this.onRoomEvent(room, 'game_over', {
        winnerId: room.winnerId,
        winnerTeam: room.winnerTeam,
        reason: outcome.reason || ''
      });
    } else {
      const winner = outcome || null;
      room.winnerId = winner ? winner.id : null;
      room.winnerTeam = null;
      this.addLog(
        room,
        `🏆 游戏结束！${winner ? `${winner.avatar} ${winner.nickname}` : '无人'} 活到了最后，获得胜利！`,
        'highlight'
      );
      this.onRoomEvent(room, 'game_over', {
        winnerId: room.winnerId,
        winnerName: winner?.nickname || '',
        winnerAvatar: winner?.avatar || '🏆'
      });
    }
  }

  sendEmote(socketId, content) {
    const { room, player } = this.getContextBySocket(socketId);
    this.getGameModule(room).validateEmote?.(room, player);
    const isEmoji = ALLOWED_EMOTES.includes(content);
    const isPhrase = ALLOWED_PHRASES.includes(content);
    if (!isEmoji && !isPhrase) {
      throw new Error('不支持的表情或快捷短语');
    }
    const now = Date.now();
    if (now - (player.lastEmoteAt || 0) < 800) {
      throw new Error('发送太快了，请稍等片刻');
    }
    player.lastEmoteAt = now;
    this.onRoomEvent(room, 'player_emote', {
      playerId: player.id,
      nickname: player.nickname,
      avatar: player.avatar,
      emoji: content,
      isPhrase,
      ts: now
    });
  }

  dispatchGameAction(socketId, actionName, payload = {}) {
    const { room, player } = this.getContextBySocket(socketId);
    const game = this.getGameModule(room);
    return game.handleAction(
      room,
      player,
      actionName,
      payload,
      this.createGameContext(room)
    );
  }

  // Compatibility helpers for Bomb Cat direct calls & existing tests
  playCards(socketId, payload = {}) {
    return this.dispatchGameAction(socketId, 'play_cards', payload);
  }
  playNope(socketId, cardId = null) {
    return this.dispatchGameAction(socketId, 'play_nope', { cardId });
  }
  giveFavorCard(socketId, cardId) {
    return this.dispatchGameAction(socketId, 'give_favor_card', { cardId });
  }
  drawCard(socketId) {
    return this.dispatchGameAction(socketId, 'draw_card', {});
  }
  defuseBomb(socketId, position) {
    return this.dispatchGameAction(socketId, 'defuse_bomb', { position });
  }
  debugAction(socketId, action) {
    return this.dispatchGameAction(socketId, 'debug_action', { action });
  }
  startTurnTimer(room) {
    const game = this.getGameModule(room);
    if (game.startTurnTimer) {
      game.startTurnTimer(room, this.createGameContext(room));
    }
  }

  sweepStaleRooms(now = Date.now()) {
    const emptyTtl = this.options.emptyRoomTtlMs ?? 30 * 60 * 1000;
    const finishedTtl = this.options.finishedRoomTtlMs ?? 60 * 60 * 1000;
    const finishedEmptyTtl = Math.min(emptyTtl, 15 * 60 * 1000);
    const idleLobbyTtl = this.options.idleLobbyTtlMs ?? 4 * 60 * 60 * 1000;
    let removedCount = 0;

    for (const [code, room] of this.rooms.entries()) {
      const connectedHumans = room.players.filter((p) => !p.isBot && p.connected).length;
      const lastAct = room.lastActivityAt || room.createdAt || now;
      const idleMs = now - lastAct;
      const finishedMs = room.finishedAt ? now - room.finishedAt : 0;

      const shouldRemove =
        room.players.length === 0 ||
        (connectedHumans === 0 && idleMs >= emptyTtl) ||
        (room.status === 'finished' && finishedMs >= (connectedHumans === 0 ? finishedEmptyTtl : finishedTtl)) ||
        (room.status === 'lobby' && idleMs >= idleLobbyTtl);

      if (shouldRemove) {
        this.clearAllTimers(room);
        for (const [sid, binding] of this.socketToPlayer.entries()) {
          if (binding.roomCode === code) {
            this.socketToPlayer.delete(sid);
          }
        }
        this.rooms.delete(code);
        removedCount += 1;
      }
    }
    return removedCount;
  }

  getViewForPlayer(room, playerId) {
    const game = this.getGameModule(room);
    const me = room.players.find((p) => p.id === playerId) || null;

    const baseView = {
      code: room.code,
      gameType: game.id,
      gameName: game.name,
      gameIcon: game.icon || '🎲',
      themeClass: game.themeClass || '',
      status: room.status,
      phase: room.phase,
      roundNumber: room.roundNumber,
      hostId: room.hostId,
      winnerId: room.winnerId,
      winnerTeam: room.winnerTeam,
      minPlayers: game.minPlayers,
      maxPlayers: game.maxPlayers,
      supportsBots: Boolean(game.supportsBots),
      supportsDebug: Boolean(game.supportsDebug),
      settings: { ...room.settings },
      settingsSchema: game.settingsSchema || [],
      me: me
        ? {
            id: me.id,
            nickname: me.nickname,
            avatar: me.avatar,
            seatIndex: me.seatIndex,
            alive: me.alive,
            spectator: me.spectator,
            isBot: Boolean(me.isBot),
            isHost: room.hostId === me.id
          }
        : null,
      players: room.players.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        avatar: p.avatar,
        seatIndex: p.seatIndex,
        alive: p.alive,
        spectator: p.spectator,
        isBot: Boolean(p.isBot),
        connected: p.connected,
        isHost: room.hostId === p.id,
        handCount: Array.isArray(p.hand) ? p.hand.length : 0
      })),
      logs: room.logs
    };

    const gameView = game.getViewForPlayer
      ? game.getViewForPlayer(room, playerId)
      : {};

    return {
      ...baseView,
      ...gameView
    };
  }
}
