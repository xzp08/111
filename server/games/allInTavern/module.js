import {
  NOTICE, FATES, ROUNDS, demand, newDeck, newSeat, resetSeat, borrow, repay,
  validateBet, revealBet, turnCard, playTrick, settle, rankings
} from './rules.js';
import { botBet, botChoice, botTrick, STYLES } from './bots.js';
import { getViewForPlayer } from './view.js';

const realClock = { now: Date.now, setTimeout, clearTimeout };
const delays = { BET: 30000, BET_REVEAL: 1300, DRAW: 850, DECIDE: 15000, CHOICE_REVEAL: 1250, BREAK: 12000 };

function clearTimers(room) {
  const s = room.tavern;
  if (!s) return;
  for (const job of s.jobs) s.clock.clearTimeout(job);
  s.jobs.clear();
  s.deadlineAt = null;
}

function schedule(room, ctx, ms, run) {
  const s = room.tavern;
  const job = s.clock.setTimeout(() => {
    if (!s.jobs.delete(job) || room.tavern !== s || room.status !== 'playing' || !ctx.isRoomAlive()) return;
    run();
    ctx.broadcastOnly();
  }, ms);
  job.unref?.();
  s.jobs.add(job);
}

function nextTurnId(room) {
  return room.roundNumber + '-' + (++room.tavern.sequence);
}

function enter(room, ctx, phase, next) {
  const s = room.tavern;
  clearTimers(room);
  room.phase = phase;
  s.turnId = nextTurnId(room);
  s.pending.clear();
  const status = phase === 'BET' ? 'waiting' : phase === 'DECIDE' ? 'active' : null;
  s.eligible = status ? s.seats.filter(p => p.status === status) : [];
  const duration = status && !s.eligible.length ? 0 : delays[phase];
  s.deadlineAt = s.clock.now() + duration;
  schedule(room, ctx, duration, () => next(room, ctx));
  // Schedule exactly once per phase. Public broadcasts must not reset clocks.
  for (const p of s.eligible) if (s.styles.has(p.playerId)) scheduleBot(room, ctx, p);
}

function scheduleBot(room, ctx, p) {
  const s = room.tavern;
  if (!s.eligible.includes(p) || s.pending.has(p.playerId)) return;
  const remaining = s.deadlineAt - s.clock.now();
  if (remaining <= 1) return; // Keep the existing timeout.
  const wait = Math.min(remaining - 1, Math.max(1, Math.round(s.botDelay * (1 + ctx.rng() * 3))));
  schedule(room, ctx, wait, () => {
    if (s.clock.now() < s.deadlineAt && !s.pending.has(p.playerId)) botMove(room, ctx, p);
  });
}

function assignStyle(room, styles, id) {
  const style = room.settings.botStyle;
  styles.set(id, style === 'mixed' ? STYLES[styles.size % STYLES.length] : style);
}

function onBotTakeover(room, player, ctx) {
  const s = room.tavern;
  assignStyle(room, s.styles, player.id);
  scheduleBot(room, ctx, s.seats.find(p => p.playerId === player.id));
}

function newRound(room, ctx) {
  const s = room.tavern;
  s.round++;
  for (const p of s.seats) resetSeat(p);
  const active = s.seats.filter(p => p.status !== 'ghost');
  const lowest = Math.min(...active.map(p => p.chips));
  const finale = s.round === ROUNDS;
  const event = finale ? FATES.find(e => e.id === 'double') : FATES[Math.floor(ctx.rng() * FATES.length)];
  Object.assign(s, {
    event, betOptions: finale ? [20, 30, 50] : [10, 20, 30, 50],
    comebackIds: event.id === 'comeback' ? active.filter(p => p.chips === lowest).map(p => p.playerId) : [],
    deck: newDeck(ctx.rng), cards: [], total: 0, reveals: [], results: [], pressures: [], swapCount: 0
  });
  ctx.addLog('第 ' + s.round + ' 轮 · ' + event.name, 'system');
  enter(room, ctx, 'BET', revealBets);
}

function revealBets(room, ctx) {
  const s = room.tavern;
  for (const p of s.eligible) {
    const fallback = p.chips === 0 ? 'spectate' : Math.min(p.chips, s.betOptions[0]);
    revealBet(p, s.pending.get(p.playerId) ?? fallback);
  }
  enter(room, ctx, 'BET_REVEAL', drawOrEnd);
}

function drawOrEnd(room, ctx) {
  const s = room.tavern;
  if (!s.seats.some(p => p.status === 'active')) return finishRound(room, ctx);
  turnCard(s);
  enter(room, ctx, 'DRAW', () => {
    if (s.total >= 21) return finishRound(room, ctx);
    if (s.cards.length < 2) return drawOrEnd(room, ctx);
    enter(room, ctx, 'DECIDE', revealChoices);
  });
}

function revealChoices(room, ctx) {
  const s = room.tavern;
  // Fixed seat order, independent of submission order and of timeout handling.
  const choices = s.eligible.map(p => {
    const choice = s.pending.get(p.playerId) ?? 'stop';
    if (choice === 'stop') {
      p.status = 'stopped';
      p.stopAt = s.total;
    }
    p.peek = null;
    return { playerId: p.playerId, choice };
  });
  s.reveals.push({ total: s.total, choices });
  enter(room, ctx, 'CHOICE_REVEAL', drawOrEnd);
}

function finishRound(room, ctx) {
  const s = room.tavern;
  s.results = settle(s);
  ctx.addLog('第 ' + s.round + ' 轮结算，桌面 ' + s.total + ' 点。');
  if (s.round === ROUNDS) {
    // finishGame switches directly to GAME_OVER rather than calling enter.
    s.turnId = nextTurnId(room);
    s.standings = rankings(s.seats);
    s.winnerIds = s.standings.filter(r => r.rank === 1).map(r => r.playerId);
    ctx.finishGame({
      winnerTeam: 'champion', winnerId: s.winnerIds.length === 1 ? s.winnerIds[0] : null,
      reason: 'net_assets', logText: '酒馆打烊，按净资产揭晓名次。'
    });
    return;
  }
  enter(room, ctx, 'BREAK', newRound);
  for (const p of s.seats) {
    const style = s.styles.get(p.playerId);
    if (style && style !== 'wild' && p.debt && p.chips >= p.debt + 20) {
      schedule(room, ctx, Math.min(3000, s.botDelay), () => repay(p, p.debt));
    }
  }
}

function submit(room, ctx, p, value) {
  const s = room.tavern;
  demand(s.eligible.includes(p) && !s.pending.has(p.playerId), '本阶段不可再次提交');
  if (room.phase === 'BET') validateBet(p, value, s.betOptions);
  else demand(value === 'stop' || value === 'continue', '请选择收手或继续');
  s.pending.set(p.playerId, value);
  if (s.pending.size === s.eligible.length) {
    if (room.phase === 'BET') revealBets(room, ctx);
    else revealChoices(room, ctx);
  }
}

function trick(room, ctx, p, args) {
  const s = room.tavern;
  const swaps = s.swapCount;
  const visible = playTrick(s, p, args.cardId, args.targetId, ctx.rng);
  if (s.swapCount !== swaps) ctx.addLog('有人换了牌');
  return visible;
}

function botMove(room, ctx, p) {
  const s = room.tavern;
  const id = p.playerId;
  const style = s.styles.get(id);
  const view = () => getViewForPlayer(room, id).tavern;
  if (room.phase === 'BET') {
    const { chips } = view().self;
    if (chips < 10 && (style === 'wild' || !chips || style === 'analyst')) borrow(p);
    submit(room, ctx, p, botBet(view(), id, style, ctx.rng));
    return;
  }
  // Consume tricks through the same checks as human players. The bot may
  // see the top card only after spending its own peek.
  for (let i = 0; i < 2; i++) {
    const move = botTrick(view(), id, style, ctx.rng);
    if (!move) break;
    trick(room, ctx, p, move);
  }
  submit(room, ctx, p, botChoice(view(), id, style));
}

function handleAction(room, player, action, args, ctx) {
  const s = room.tavern;
  demand(room.status === 'playing' && !player.spectator);
  const p = s.seats.find(seat => seat.playerId === player.id);
  demand(p && args.turnId === s.turnId && s.clock.now() < s.deadlineAt, '操作已过期');
  let visible = true;
  switch (action) {
    case 'bet':
      demand(room.phase === 'BET');
      submit(room, ctx, p, args.amount);
      break;
    case 'decide':
      demand(room.phase === 'DECIDE');
      submit(room, ctx, p, args.choice);
      break;
    case 'borrow':
      demand(room.phase === 'BET' && !s.pending.has(player.id));
      borrow(p);
      visible = false;
      break;
    case 'repay':
      demand(room.phase === 'BREAK');
      repay(p, args.amount);
      break;
    case 'use_trick':
      demand(room.phase === 'DECIDE');
      visible = trick(room, ctx, p, args);
      break;
    case 'ghost_bet':
      demand(room.phase === 'DECIDE' && p.status === 'ghost' && p.ghostTargetId === null);
      demand(s.seats.some(t => t.playerId === args.targetId && t.status === 'active'), '请选择在场玩家');
      p.ghostTargetId = args.targetId;
      visible = false;
      break;
    default: throw new Error('未知酒馆操作');
  }
  if (visible) ctx.broadcastOnly();
  else ctx.refreshPlayer(player.id);
}

function startGame(room, ctx, clock) {
  const styles = new Map();
  for (const p of room.players.filter(p => p.isBot)) {
    assignStyle(room, styles, p.id);
  }
  room.tavern = {
    seats: room.players.map(p => newSeat(p.id, ctx.rng)), styles,
    clock, jobs: new Set(), sequence: 0, botDelay: ctx.options.botDelayMs ?? 950,
    round: 0, pending: new Map(), standings: [], winnerIds: []
  };
  newRound(room, ctx);
}

export function createTavernModule(options = {}) {
  return {
    id: 'all_in_tavern', name: '全押酒馆', subtitle: '收手还是再翻一张？' + NOTICE,
    badge: '欢乐', icon: '押', themeClass: 'theme-all-in-tavern', minPlayers: 2, maxPlayers: 8,
    supportsBots: true, requiresSeatToken: true,
    rulesHtml: '<p>' + NOTICE + '</p><ul><li>每人 100 筹码和两张老千牌。每轮先看命运，再秘密下注。</li>' +
      '<li>可按快捷面额或自定义整数下注，最低 10，最后一轮 20。不能超过余额，余额不够最低额只能梭哈剩余筹码。</li>' +
      '<li>起手两张，每次决定收手或继续。21 点自动结算，超过 21 只有继续者爆掉。</li>' +
      '<li>16 点及以下只返 0.6 倍。17–21 点依次返 1.3、1.6、2、3、5 倍，含本金，向下取整。</li>' +
      '<li>17 点起，双倍之夜只翻倍盈利，绝地翻盘给开局筹码最低者加 1 倍。</li>' +
      '<li>不足 10 可借 50 欠 60，轮末有债加息 5。破产拒借可猜幽灵注赢徽章。</li>' +
      '<li>第八轮至少押 20，固定双倍之夜。按筹码减债务排名。</li></ul>',
    settingsSchema: [{
      key: 'botStyle', label: '电脑性格',
      options: ['mixed', ...STYLES].map((value, i) => ({ value, label: ['混合', '保守', '疯狗', '算计'][i] }))
    }],
    getDefaultSettings: () => ({ botStyle: 'mixed' }),
    updateSettings(room, patch) {
      demand(['mixed', ...STYLES].includes(patch.botStyle), '请选择电脑性格');
      room.settings.botStyle = patch.botStyle;
      return { ...room.settings };
    },
    startGame(room, ctx) { startGame(room, ctx, options.tavernClock ?? realClock); },
    clearTimers, handleAction, getViewForPlayer,
    validateRematch(room, player) { demand(room.status === 'finished' && !player.spectator); },
    resetToLobby(room) { room.tavern = null; },
    onBotTakeover
  };
}
