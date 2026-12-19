const FRUITS = ['fire', 'ice', 'star', 'moon'];
const COPIES = [5, 3, 3, 2, 1];
const LEVELS = {
  easy:   { min: 900, max: 1400, error: 0.08 },
  normal: { min: 600, max: 900,  error: 0.04 },
  hard:   { min: 350, max: 600,  error: 0.01 }
};
const clock = { now: () => performance.now(), setTimeout, clearTimeout };
const randomMs = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));

function shuffle(cards, rng) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function deal(seats, rng) {
  const deck = FRUITS.flatMap(fruit => COPIES.flatMap((copies, i) =>
    Array.from({ length: copies }, () => ({ fruit, count: i + 1 }))
  ));
  for (const p of seats) {
    p.hand = []; // face down, top at index zero
    p.discard = []; // face up, top at the end
  }
  shuffle(deck, rng).forEach((card, i) => {
    seats[i % seats.length].hand.push({ ...card, id: 'c' + i });
  });
}

function matchingFruits(seats) {
  const totals = new Map();
  for (const p of seats) {
    const card = p.discard.at(-1);
    if (card) totals.set(card.fruit, (totals.get(card.fruit) ?? 0) + card.count);
  }
  // A later top card can still push a running total above five.
  return FRUITS.filter(fruit => totals.get(fruit) === 5);
}

function clearReactions(state) {
  for (const handle of state.reactions) state.clock.clearTimeout(handle);
  state.reactions = [];
}

function clearTimers(room) {
  const state = room.bell;
  if (!state) return;
  clearReactions(state);
  state.clock.clearTimeout(state.turnTimer);
  state.turnTimer = null;
}

function setTurn(room, player, ctx) {
  const state = room.bell;
  state.clock.clearTimeout(state.turnTimer);
  state.turnTimer = null;
  state.current = player;
  if (!player) return;
  const delay = player.isBot ? randomMs(ctx.rng, 800, 1500) : 15000;
  const timer = state.clock.setTimeout(() => {
    if (!ctx.isRoomAlive() || room.status !== 'playing' || room.bell !== state ||
        state.turnTimer !== timer) return;
    flip(room, player, player.isBot ? 'bot' : player.connected ? 'timeout' : 'offline', ctx);
  }, delay);
  state.turnTimer = timer;
}

function after(seats, player) {
  const index = seats.indexOf(player);
  return [...seats.slice(index + 1), ...seats.slice(0, index + 1)];
}

function advance(room, ctx) {
  const state = room.bell;
  const order = after(state.seats, state.lastFlipper);
  const canFlip = p => p.alive && p.hand.length > 0;
  // With no drawable cards, preserve a live five until someone rings.
  if (!order.some(canFlip) && (state.locked || !matchingFruits(state.seats).length)) {
    for (const p of order) p.hand.push(...shuffle(p.discard.splice(0), ctx.rng));
    state.locked = true;
  }
  setTurn(room, order.find(canFlip) ?? null, ctx);
}

function scheduleReactions(room, ctx) {
  const state = room.bell;
  const { flipId, seats } = state;
  const five = matchingFruits(seats).length > 0;
  const level = LEVELS[room.settings.botDifficulty];
  for (const bot of seats) {
    if (!bot.alive || !bot.isBot || (!five && ctx.rng() >= level.error)) continue;
    const delay = randomMs(ctx.rng, level.min, level.max);
    state.reactions.push(state.clock.setTimeout(() => {
      if (!ctx.isRoomAlive() || room.status !== 'playing' || room.bell !== state ||
          state.locked || state.flipId !== flipId) return;
      slap(room, bot, flipId, state.clock.now(), ctx);
    }, delay));
  }
}

function flip(room, player, source, ctx) {
  const state = room.bell;
  if (state.current !== player || !player.hand.length) throw new Error('还没轮到你翻牌');
  clearReactions(state);
  const card = player.hand.shift();
  player.discard.push(card);
  state.lastFlipper = player;
  state.flipId = room.roundNumber + ':' + ++state.sequence;
  state.flippedAt = state.clock.now();
  state.locked = false;
  if (source === 'manual') room.lastActivityAt = Date.now();
  ctx.emitRoom('cardFlipped', {
    flipId: state.flipId, playerId: player.id, card, source, ts: Date.now(),
    deckCount: player.hand.length, discardCount: player.discard.length
  });
  advance(room, ctx);
  if (!state.locked) scheduleReactions(room, ctx);
  ctx.broadcastOnly();
  return { flipId: state.flipId };
}

function finish(room, reason, ctx) {
  const state = room.bell;
  const rankings = state.seats.map(p => ({
    playerId: p.id, nickname: p.nickname, deckCount: p.hand.length,
    discardCount: p.discard.length, totalCount: p.hand.length + p.discard.length
  })).sort((a, b) => b.totalCount - a.totalCount);
  rankings.forEach((entry, i) => {
    const prev = rankings[i - 1];
    entry.rank = prev?.totalCount === entry.totalCount ? prev.rank : i + 1;
  });
  const winnerId = rankings[1].rank === 1 ? null : rankings[0].playerId;
  state.current = null;
  state.locked = true;
  state.result = { reason, winnerId, rankings, ts: Date.now() };
  ctx.finishGame({
    winnerTeam: 'champion', winnerId, reason,
    logText: winnerId ? '🔔 宴会结束，' + rankings[0].nickname + ' 获胜！' : '🔔 宴会结束，并列第一！'
  });
  ctx.emitRoom('gameOver', state.result);
}

function settle(room, ctx) {
  const { seats, flipId } = room.bell;
  for (const p of seats) {
    if (p.alive && !p.hand.length && !p.discard.length) {
      p.alive = false;
      ctx.emitRoom('playerEliminated', { playerId: p.id, flipId, ts: Date.now() });
    }
  }
  if (seats.some(p => p.hand.length + p.discard.length === 56)) {
    finish(room, 'all_cards', ctx);
  } else if (seats.filter(p => p.alive).length === 1) {
    finish(room, 'last_player', ctx);
  }
}

function slap(room, player, flipId, receivedAt, ctx) {
  const state = room.bell;
  if (!flipId || !state.flipId) throw new Error('请提供当前翻牌编号');
  if (flipId !== state.flipId || state.locked) throw new Error('慢了一步');
  if (!player.alive || player.spectator) throw new Error('仅存活玩家可以拍铃');

  // The synchronous Socket.IO handler claims the flip before any event is emitted.
  state.locked = true;
  const ts = Date.now();
  if (!player.isBot) room.lastActivityAt = ts;
  clearReactions(state);
  const early = receivedAt - state.flippedAt < 100;
  const matchedFruits = early ? [] : matchingFruits(state.seats);
  const matchedPlayerIds = state.seats
    .filter(p => matchedFruits.includes(p.discard.at(-1)?.fruit))
    .map(p => p.id);
  const reason = early ? 'early' : matchedFruits.length ? 'five' : 'miss';
  const correct = reason === 'five';
  const penalties = [];
  let collectedCount = 0;
  if (correct) {
    const won = state.seats.flatMap(p => p.discard.splice(0));
    collectedCount = won.length;
    player.hand.push(...shuffle(won, ctx.rng));
  } else {
    for (const other of after(state.seats, player)) {
      if (!player.hand.length) break;
      if (other === player || !other.alive) continue;
      other.hand.push(player.hand.shift());
      penalties.push({ fromPlayerId: player.id, toPlayerId: other.id, count: 1 });
    }
  }
  state.lastBellResult = {
    flipId, playerId: player.id, correct, reason, winnerId: correct ? player.id : null,
    collectedCount, penalties, matchedFruits, matchedPlayerIds, ts
  };
  ctx.emitRoom('bellResult', state.lastBellResult);
  settle(room, ctx);
  if (room.status === 'playing') {
    if (correct) setTurn(room, player, ctx);
    // A miss must not grant a fresh 15 seconds to an unchanged turn.
    else if (!state.current?.hand.length) advance(room, ctx);
  }
  ctx.broadcastOnly();
  return { correct };
}

export const banquetBellModule = {
  id: 'banquet_bell',
  name: '宴会抢铃',
  subtitle: '同种果实刚好五个，抢先拍铃！',
  icon: '🔔',
  badge: '反应',
  themeClass: 'theme-banquet-bell',
  minPlayers: 2,
  maxPlayers: 6,
  supportsBots: true,
  supportsDebug: false,
  rulesHtml: '<ul><li>依次向外翻开一张牌，15 秒未翻会自动代翻。</li>' +
    '<li>所有明牌顶牌中同一种果实刚好五个，先拍铃者收走全部明牌。翻牌后不足 100 毫秒抢拍算错。</li>' +
    '<li>拍错向其他存活者各罚一张暗牌，发完为止。两堆都空才出局。房主可提前按总牌数结算。</li></ul>',
  settingsSchema: [{
    key: 'botDifficulty', label: '电脑难度',
    options: [
      { value: 'easy', label: '简单' },
      { value: 'normal', label: '普通' },
      { value: 'hard', label: '困难' }
    ]
  }],
  getDefaultSettings: () => ({ botDifficulty: 'normal' }),
  updateSettings(room, { botDifficulty }) {
    if (typeof botDifficulty !== 'string' || !Object.hasOwn(LEVELS, botDifficulty)) {
      throw new Error('无效的电脑难度');
    }
    room.settings.botDifficulty = botDifficulty;
    return room.settings;
  },
  clearTimers,
  resetToLobby(room) {
    room.bell = null;
    for (const p of room.players) p.discard = [];
  },
  onPlayerKickedMidGame() {
    throw new Error('本局需保留离线玩家的牌堆，已开启自动翻牌');
  },
  startGame(room, ctx) {
    const seats = room.players.filter(p => !p.spectator);
    room.phase = 'PLAYING';
    room.bell = {
      seats, sequence: 0, flipId: null, locked: true, flippedAt: null,
      current: null, lastFlipper: null, lastBellResult: null, result: null,
      clock: ctx.options.bellClock ?? clock, turnTimer: null, reactions: []
    };
    deal(seats, ctx.rng);
    setTurn(room, seats[0], ctx);
  },
  handleAction(room, player, actionName, payload, ctx) {
    const state = room.bell;
    const receivedAt = state?.clock.now();
    if (room.status !== 'playing') {
      if (actionName === 'slapBell' && room.status === 'finished' && state?.flipId) {
        throw new Error('慢了一步');
      }
      throw new Error('当前没有进行中的对局');
    }
    switch (actionName) {
      case 'flipCard':
        if (payload.flipId !== undefined && payload.flipId !== state.flipId) throw new Error('翻牌编号已过期');
        return flip(room, player, 'manual', ctx);
      case 'slapBell':
        return slap(room, player, payload.flipId, receivedAt, ctx);
      case 'end_game':
        if (player.id !== room.hostId) throw new Error('只有房主可以提前结束');
        finish(room, 'host', ctx);
        ctx.broadcastOnly();
        return;
      default:
        throw new Error('未知抢铃动作');
    }
  },
  getViewForPlayer(room) {
    const state = room.status === 'lobby' ? null : room.bell;
    return {
      currentPlayerId: state?.current?.id ?? null,
      banquetBell: {
        flipId: state?.flipId ?? null,
        lastBellResult: state?.lastBellResult ?? null,
        piles: (state?.seats ?? []).map(p => ({
          playerId: p.id, deckCount: p.hand.length, discardCount: p.discard.length,
          topCard: p.discard.at(-1) ?? null
        })),
        result: state?.result ?? null
      }
    };
  }
};
