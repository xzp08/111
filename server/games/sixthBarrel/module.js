import {
  HAND_SIZE, SERIES_LIMIT, botCard, cheapestRow, deal, rowPoints, targetRow, validateDeal
} from './rules.js';

const durations = { SELECT: 30000, REVEAL: 900, RESOLVE: 550, CHOOSE_ROW: 15000, DEAL_END: 3000 };
const realClock = { now: Date.now, setTimeout, clearTimeout };

function clearTimers(room) {
  const state = room.barrel;
  if (!state) return;
  for (const job of state.timers) state.clock.clearTimeout(job);
  state.timers.clear();
  state.deadlineAt = null;
}

function schedule(room, ctx, delay, run) {
  const state = room.barrel;
  const job = state.clock.setTimeout(() => {
    if (!state.timers.delete(job) || !ctx.isRoomAlive() || room.status !== 'playing') return;
    run();
    ctx.broadcastOnly();
  }, delay);
  job.unref?.();
  state.timers.add(job);
}

function enter(room, ctx, phase, onTimeout) {
  clearTimers(room);
  room.phase = phase;
  const state = room.barrel;
  state.deadlineAt = state.clock.now() + durations[phase];
  schedule(room, ctx, durations[phase], () => onTimeout(room, ctx));
}

function beginDeal(room, ctx, preset) {
  const s = room.barrel;
  s.dealNumber++;
  s.turn = 0;
  for (const score of s.scores.values()) score.dealPoints = 0;
  s.rows = deal(s.seats, ctx.rng, preset);
  s.seen = new Set(s.rows.flat());
  ctx.addLog('第 ' + s.dealNumber + ' 副牌已发出', 'system');
  beginTurn(room, ctx);
}

function beginTurn(room, ctx) {
  const s = room.barrel;
  s.turn++;
  s.turnId = [room.roundNumber, s.dealNumber, s.turn].join(':');
  s.revealed = [];
  s.placements = [];
  enter(room, ctx, 'SELECT', reveal);
  for (const p of s.seats.filter(p => p.isBot)) {
    schedule(room, ctx, ctx.options.botDelayMs ?? 950, () => {
      const card = botCard(room.settings.botDifficulty, p.hand, s.rows, s.seen, s.seats.length - 1, ctx.rng);
      submit(room, ctx, p, card);
    });
  }
}

function submit(room, ctx, player, card) {
  const s = room.barrel;
  if (s.picks.has(player.id)) throw new Error('本轮已提交');
  if (!player.hand.includes(card)) throw new Error('请从自己的手牌中出牌');
  // No hand mutation, logs, per-seat flags or events until this barrier opens.
  s.picks.set(player.id, card);
  if (s.picks.size === s.seats.length) reveal(room, ctx);
}

function reveal(room, ctx) {
  const s = room.barrel;
  enter(room, ctx, 'REVEAL', resolveNext);
  s.revealed = s.seats.map(p => {
    const card = s.picks.get(p.id) ?? p.hand[Math.floor(ctx.rng() * p.hand.length)];
    p.hand.splice(p.hand.indexOf(card), 1);
    s.seen.add(card);
    return { playerId: p.id, card };
  }).sort((a, b) => a.card - b.card);
  s.picks.clear();
  ctx.addLog('第 ' + s.turn + ' 轮揭晓：' + s.revealed.map(({ playerId, card }) =>
    s.scores.get(playerId).name + ' ' + card).join('、'));
}

function resolveNext(room, ctx) {
  const s = room.barrel;
  const play = s.revealed[s.placements.length];
  if (!play) {
    if (s.turn === HAND_SIZE) finishDeal(room, ctx);
    else beginTurn(room, ctx);
    return;
  }
  const index = targetRow(s.rows, play.card);
  if (index >= 0) {
    place(room, ctx, index, s.rows[index].length === 5 ? 'sixth' : 'append');
    return;
  }
  enter(room, ctx, 'CHOOSE_ROW', () => place(room, ctx, cheapestRow(s.rows), 'timeout'));
  if (s.seats.some(p => p.id === play.playerId && p.isBot)) {
    schedule(room, ctx, ctx.options.botDelayMs ?? 950, () => {
      place(room, ctx, cheapestRow(s.rows), 'choice');
    });
  }
}

function place(room, ctx, rowIndex, kind) {
  const s = room.barrel;
  const play = s.revealed[s.placements.length];
  const row = s.rows[rowIndex];
  const taken = kind === 'append' ? [] : row;
  const points = rowPoints(taken);
  s.rows[rowIndex] = taken.length ? [play.card] : [...row, play.card];
  s.placements.push({ ...play, rowIndex, kind, taken, points });
  const score = s.scores.get(play.playerId);
  score.dealPoints += points;
  score.totalPoints += points;
  if (points) {
    ctx.addLog(score.name + ' 用 ' + play.card + ' 吃下第 ' + (rowIndex + 1) + ' 排，罚 ' + points + ' 分', 'warn');
  }
  enter(room, ctx, 'RESOLVE', resolveNext);
}

function standings(s) {
  let rank = 0;
  return [...s.scores.values()].sort((a, b) => a.totalPoints - b.totalPoints)
    .map((score, i, scores) => {
      if (!i || score.totalPoints !== scores[i - 1].totalPoints) rank = i + 1;
      return { ...score, rank };
    });
}

function finishDeal(room, ctx) {
  const s = room.barrel;
  const scores = standings(s);
  ctx.addLog('第 ' + s.dealNumber + ' 副结算：' +
    scores.map(p => p.name + ' +' + p.dealPoints + '（累计 ' + p.totalPoints + '）').join('、'), 'highlight');
  if (room.settings.mode === 'series' && scores.at(-1).totalPoints < SERIES_LIMIT) {
    enter(room, ctx, 'DEAL_END', beginDeal);
    return;
  }
  const winners = scores.filter(p => p.rank === 1);
  s.winnerIds = winners.map(p => p.playerId);
  ctx.finishGame({
    winnerId: winners.length === 1 ? winners[0].playerId : null,
    winnerTeam: 'champion', reason: room.settings.mode,
    logText: '🏆 ' + winners.map(p => p.name).join('、') +
      (winners.length > 1 ? ' 并列获胜' : ' 获胜') + '，最低罚分 ' + winners[0].totalPoints
  });
}

const settingsSchema = [
  { key: 'mode', label: '赛制', options: [
    { value: 'single', label: '单局' }, { value: 'series', label: '66 分连赛' }
  ] },
  { key: 'botDifficulty', label: '电脑难度', options: [
    { value: 'easy', label: '简单' }, { value: 'normal', label: '普通' }, { value: 'hard', label: '困难' }
  ] }
];

function updateSettings(room, patch) {
  const settings = { ...room.settings };
  for (const [key, value] of Object.entries(patch)) {
    const field = settingsSchema.find(field => field.key === key);
    if (!field?.options.some(opt => opt.value === value)) throw new Error('无效的第六桶设置');
    settings[key] = value;
  }
  room.settings = settings;
  return settings;
}

function startGame(room, ctx) {
  const seats = [...room.players];
  room.barrel = {
    seats, clock: ctx.options.sixthBarrelClock ?? realClock, timers: new Set(),
    dealNumber: 0, picks: new Map(), winnerIds: [],
    scores: new Map(seats.map(p => [p.id, {
      playerId: p.id, name: p.nickname, totalPoints: 0, dealPoints: 0
    }]))
  };
  const preset = room.barrelPreset;
  room.barrelPreset = null;
  beginDeal(room, ctx, preset);
}

function currentPlayerId(room) {
  const s = room.barrel;
  return room.phase === 'CHOOSE_ROW' ? s.revealed[s.placements.length].playerId : null;
}

function handleAction(room, player, action, payload, ctx) {
  if (action === 'debug_deal') {
    if (!this.supportsDebug || room.status !== 'lobby' || room.hostId !== player.id) {
      throw new Error('仅限调试等待室房主预设牌局');
    }
    room.barrelPreset = validateDeal(payload, room.players.length);
    ctx.addLog('调试模式已指定下一副发牌', 'warn');
    ctx.broadcastOnly();
    return;
  }
  const s = room.barrel;
  if (room.status !== 'playing' || player.spectator) throw new Error('仅在局玩家可操作');
  if (payload.turnId !== s.turnId || s.clock.now() >= s.deadlineAt) throw new Error('操作已过期');
  if (action === 'submit_card' && room.phase === 'SELECT') {
    submit(room, ctx, player, payload.card);
  } else if (action === 'choose_row' && currentPlayerId(room) === player.id) {
    const { rowIndex } = payload;
    if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex > 3) throw new Error('请选择有效的排');
    place(room, ctx, rowIndex, 'choice');
  } else {
    throw new Error('当前不能执行该操作');
  }
  ctx.broadcastOnly();
}

function getViewForPlayer(room, playerId) {
  const s = room.status === 'lobby' ? null : room.barrel;
  const me = s?.seats.find(p => p.id === playerId);
  return {
    currentPlayerId: currentPlayerId(room),
    serverNow: s?.clock.now() ?? Date.now(),
    sixthBarrel: {
      debugReady: Boolean(room.barrelPreset),
      dealNumber: s?.dealNumber ?? 0, turn: s?.turn ?? 0,
      turnId: s?.turnId ?? null, deadlineAt: s?.deadlineAt ?? null,
      rows: s?.rows ?? [], rowPoints: s?.rows.map(rowPoints) ?? [],
      myHand: me ? [...me.hand] : [], myCard: s?.picks.get(playerId) ?? null,
      submittedCount: s?.picks.size ?? 0,
      revealed: s?.revealed ?? [], placements: s?.placements ?? [],
      standings: s ? standings(s) : [], winnerIds: s?.winnerIds ?? []
    }
  };
}

export function createSixthBarrelModule(options = {}) {
  const debug = options.sixthBarrelDebug ?? (process.env.SIXTH_BARREL_DEBUG === '1');
  return {
    id: 'sixth_barrel', name: '第六桶', icon: '🛢️', badge: '烧脑',
    themeClass: 'theme-sixth-barrel', subtitle: '按大小排队，别让第六桶落到自己手里！',
    minPlayers: 2, maxPlayers: 10, supportsBots: true, requiresSeatToken: true,
    supportsDebug: process.env.NODE_ENV !== 'production' && debug === true,
    rulesHtml: '<ul><li>每人 10 张，秘密出牌后按从小到大接在比它小且最接近的排尾。</li>' +
      '<li>放第六张时吃掉前五张，比所有排尾都小时自选一排吃掉。吃下的牌计罚分。</li>' +
      '<li>10 轮后最低分获胜。连赛在有人累计至少 66 分的牌局结束时结算，允许并列。</li></ul>',
    settingsSchema, getDefaultSettings: () => ({ mode: 'single', botDifficulty: 'normal' }),
    updateSettings, clearTimers, startGame, handleAction, getViewForPlayer,
    onSeatsChanged(room) { room.barrelPreset = null; },
    resetToLobby(room) { room.barrel = null; },
    onPlayerKickedMidGame() { throw new Error('对局中保留离线座位，超时由服务端代选'); }
  };
}
