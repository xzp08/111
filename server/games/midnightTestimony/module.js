import { boards, deal, shuffle } from './cards.js';
import { botAction, botPhrase } from './bots.js';

const clock = { now: Date.now, setTimeout, clearTimeout };
const phrases = [
  '先别急着指控。', '也许凶器只是个幌子。', '地点提示可能有别的含义。',
  '再看看死因和现场的关系。', '我更相信时间提示。', '大家对照一下桌上的线索。'
];

function requireRule(valid, message = '当前不能执行此操作') {
  if (!valid) throw new Error(message);
}

function updateSettings(room, patch) {
  const next = { ...room.settings };
  for (const key of Object.keys(next)) {
    if (Object.hasOwn(patch, key)) next[key] = patch[key];
  }
  requireRule(next.coronerId === null || room.players.some(p => p.id === next.coronerId), '验尸官须在座');
  requireRule(Number.isInteger(next.discussionSeconds) && next.discussionSeconds >= 30 &&
    next.discussionSeconds <= 300, '讨论时间须为 30–300 整秒');
  requireRule(typeof next.muteMode === 'boolean', '请设置禁言提示开关');
  room.settings = next;
  return next;
}

function canAccuse(s, id) {
  return ['investigator', 'witness'].includes(s.roles.get(id)) && !s.used.has(id);
}

function getViewForPlayer(room, id) {
  const s = room.midnight;
  if (!s || room.status === 'lobby') return { midnight: null, serverNow: Date.now() };
  const role = s.roles.get(id);
  const self = role ? {
    role, accused: s.used.has(id), canAccuse: room.phase === 'DISCUSS' && canAccuse(s, id)
  } : null;
  if (['coroner', 'killer', 'accomplice', 'witness'].includes(role)) {
    self.killerId = s.killerId;
    if (role !== 'witness' && s.truth) self.truth = { ...s.truth };
  }
  // Deliberate allowlist. No role or selection dependent seat decoration.
  return {
    serverNow: s.clock.now(),
    midnight: {
      self, turnId: s.turnId, deadlineAt: s.deadlineAt, round: s.round, coronerId: s.coronerId,
      table: s.table, boards: s.boards.map(b => ({ ...b })), phrases,
      changedBoardIds: [...s.changed], revisionLimit: s.limit, submittedCount: Number(!!s.truth),
      accusations: s.accusations.map(correct => ({ correct })),
      reveal: room.status === 'finished' ? {
        roles: Object.fromEntries(s.roles), killerId: s.killerId, truth: { ...s.truth },
        reason: s.reason, witnessGuess: s.witnessGuess
      } : null
    }
  };
}

function clearTimers(room) {
  const s = room.midnight;
  if (!s) return;
  for (const job of s.jobs) s.clock.clearTimeout(job);
  s.jobs.clear();
  s.offlineJob = null;
  s.deadlineAt = null;
}

function later(room, ctx, delay, action) {
  const s = room.midnight;
  const job = s.clock.setTimeout(() => {
    if (!s.jobs.delete(job) || room.midnight !== s || room.status !== 'playing' || !ctx.isRoomAlive()) return;
    action();
    ctx.broadcastOnly();
  }, Math.max(0, delay));
  job.unref?.();
  s.jobs.add(job);
  return job;
}

function finish(room, ctx, reason) {
  const s = room.midnight;
  s.reason = reason;
  const solved = ['solved', 'witness_missed'].includes(reason);
  ctx.finishGame({
    winnerTeam: solved ? 'investigators' : 'killers', reason,
    logText: solved ? '封存的证词已核实，调查员方胜。' : '钟声掩去了真相，凶手方胜。'
  });
}

function decide(room, ctx, player, phrase = false) {
  const view = { phase: room.phase, me: { id: player.id }, ...getViewForPlayer(room, player.id) };
  const move = phrase ? botPhrase(view, ctx.rng) : botAction(view, ctx.rng);
  if (move) applyAction(room, ctx, player, move.action, move);
}

function onConnectionChange(room, player, ctx) {
  const s = room.midnight;
  if (room.status !== 'playing' || player.id !== s.coronerId) return;
  s.offlineAt = player.connected ? null : s.clock.now();
  watchCoroner(room, ctx);
}

function watchCoroner(room, ctx) {
  const s = room.midnight;
  if (s.offlineJob != null) {
    s.clock.clearTimeout(s.offlineJob);
    s.jobs.delete(s.offlineJob);
    s.offlineJob = null;
  }
  if (s.offlineAt === null || !['HINT', 'REVISE'].includes(room.phase)) return;
  s.offlineJob = later(room, ctx, s.offlineAt + 60000 - s.clock.now(), () => {
    const coroner = room.players.find(p => p.id === s.coronerId);
    const phase = room.phase;
    while (!coroner.connected && room.phase === phase) decide(room, ctx, coroner);
  });
}

function enter(room, ctx, phase) {
  const s = room.midnight;
  clearTimers(room);
  room.phase = phase;
  s.turnId = room.roundNumber + '-' + (++s.sequence);
  s.changed.clear();
  s.limit = phase === 'REVISE' ? 4 - s.round : 0;
  const delay = Math.max(1, ctx.options.botDelayMs ?? 950);
  const killer = room.players.find(p => p.id === s.killerId);
  const timed = (ms, action) => {
    s.deadlineAt = s.clock.now() + ms;
    later(room, ctx, ms, action);
  };
  const robot = (p, ms, phrase = false) => later(room, ctx, ms, () => {
    if (s.deadlineAt == null || s.clock.now() < s.deadlineAt) decide(room, ctx, p, phrase);
  });
  if (phase === 'TRUTH' || phase === 'WITNESS') {
    timed(60000, () => phase === 'TRUTH' ? decide(room, ctx, killer) : finish(room, ctx, 'witness_missed'));
    if (killer.isBot) robot(killer, delay * (1 + ctx.rng() * 3));
  } else if (phase === 'DISCUSS') {
    const duration = room.settings.discussionSeconds * 1000;
    timed(duration, () => {
      if (s.round === 3) return finish(room, ctx, 'time_up');
      s.round++;
      enter(room, ctx, 'REVISE');
    });
    for (const p of room.players) {
      if (!p.isBot || p.id === s.coronerId || p.spectator) continue;
      robot(p, duration * (0.05 + ctx.rng() * 0.25), true);
      // Every non-host bot gets the same decision slot, even if it cannot accuse.
      if (s.botRound.get(p.id) === s.round) robot(p, duration * (0.4 + ctx.rng() * 0.5));
    }
  } else {
    const coroner = room.players.find(p => p.id === s.coronerId);
    if (coroner.isBot) robot(coroner, delay);
    watchCoroner(room, ctx);
  }
}

function startGame(room, ctx) {
  const order = shuffle(room.players, ctx.rng);
  const previous = room.players.findIndex(p => p.id === room.lastCoroner);
  const coroner = order.find(p => p.id === room.settings.coronerId) ??
    (previous >= 0 ? room.players[(previous + 1) % order.length] : order.find(p => !p.isBot)) ?? order[0];
  room.lastCoroner = coroner.id;
  room.settings.coronerId = null;
  const pool = order.filter(p => p !== coroner);
  const killer = pool.find(p => !p.isBot) ?? pool[0];
  const others = pool.filter(p => p !== killer);
  const roles = new Map(room.players.map(p => [p.id, 'investigator']));
  roles.set(coroner.id, 'coroner');
  roles.set(killer.id, 'killer');
  if (order.length >= 6) roles.set(others[0].id, 'witness');
  if (order.length >= 8) roles.set(others[1].id, 'accomplice');
  const timer = ctx.options.midnightClock ?? clock;
  room.midnight = {
    clock: timer, jobs: new Set(), offlineAt: coroner.connected ? null : timer.now(),
    roles, coronerId: coroner.id, killerId: killer.id, truth: null, witnessGuess: null,
    // Deal in seat order, never in the shuffled role order.
    table: deal(room.players.filter(p => p !== coroner).map(p => p.id), ctx.rng),
    boards: boards.map(b => ({ ...b })), changed: new Set(), sequence: 0, round: 1,
    used: new Set(), accusations: [],
    botRound: new Map(pool.filter(p => p.isBot).map(p => [p.id, 1 + Math.floor(ctx.rng() * 3)]))
  };
  ctx.addLog('午夜钟声响起，证物已摆上长桌。');
  enter(room, ctx, 'TRUTH');
}

function checkPair(s, seatId, weaponId, clueId) {
  const row = s.table.find(t => t.playerId === seatId);
  requireRule(row && row.weapons.some(c => c.id === weaponId) && row.clues.some(c => c.id === clueId),
    '请选择同一嫌疑人面前的凶器和线索');
}

function validateEmote(room, player) {
  if (room.status === 'playing') {
    requireRule(room.phase === 'DISCUSS' && !player.spectator && player.id !== room.midnight.coronerId);
  }
}

function applyAction(room, ctx, player, action, params) {
  const s = room.midnight;
  const { id } = player;
  const { weaponId, clueId, suspectId, optionIndex, boardId, targetId, phraseIndex } = params;
  switch (action) {
    case 'choose_truth':
      requireRule(room.phase === 'TRUTH' && id === s.killerId);
      checkPair(s, id, weaponId, clueId);
      s.truth = { weaponId, clueId };
      return enter(room, ctx, 'HINT');
    case 'mark_board': {
      requireRule(['HINT', 'REVISE'].includes(room.phase) && id === s.coronerId);
      const board = s.boards.find(b => b.id === boardId);
      requireRule(board && Number.isInteger(optionIndex) && optionIndex >= 0 && optionIndex < 6, '无效场景选项');
      if (room.phase === 'HINT') {
        requireRule(board === s.boards.find(b => b.optionIndex === null), '请按顺序放置');
      } else {
        requireRule(!s.changed.has(boardId) && board.optionIndex !== optionIndex, '须更换尚未修改的板及位置');
        s.changed.add(boardId);
      }
      board.optionIndex = optionIndex;
      if (room.phase === 'HINT' ? s.boards.every(b => b.optionIndex !== null) : s.changed.size === s.limit) {
        return enter(room, ctx, 'DISCUSS');
      }
      if (player.isBot) later(room, ctx, Math.max(1, ctx.options.botDelayMs ?? 950), () => decide(room, ctx, player));
      return;
    }
    case 'finish_revision':
      requireRule(room.phase === 'REVISE' && id === s.coronerId);
      return enter(room, ctx, 'DISCUSS');
    case 'accuse': {
      requireRule(room.phase === 'DISCUSS' && canAccuse(s, id));
      checkPair(s, suspectId, weaponId, clueId);
      const correct = suspectId === s.killerId && weaponId === s.truth.weaponId && clueId === s.truth.clueId;
      s.used.add(id);
      s.accusations.push(correct);
      ctx.addLog(correct ? '指控正确。' : '指控错误。');
      if (correct) {
        if ([...s.roles.values()].includes('witness')) return enter(room, ctx, 'WITNESS');
        return finish(room, ctx, 'solved');
      }
      if (![...s.roles.keys()].some(pid => canAccuse(s, pid))) return finish(room, ctx, 'exhausted');
      return;
    }
    case 'guess_witness':
      requireRule(room.phase === 'WITNESS' && id === s.killerId);
      requireRule(s.roles.has(targetId) && id !== targetId && targetId !== s.coronerId, '请选择有效座位');
      s.witnessGuess = targetId;
      return finish(room, ctx, s.roles.get(targetId) === 'witness' ? 'witness_found' : 'witness_missed');
    case 'discuss': {
      validateEmote(room, player);
      requireRule(Number.isInteger(phraseIndex) && phraseIndex >= 0 && phraseIndex < phrases.length);
      const ts = s.clock.now();
      requireRule(!player.lastEmoteAt || ts - player.lastEmoteAt >= 800, '发言过快');
      player.lastEmoteAt = ts;
      ctx.emitRoom('player_emote', {
        playerId: id, nickname: player.nickname, avatar: player.avatar, emoji: phrases[phraseIndex], isPhrase: true, ts
      });
      return;
    }
    default: throw new Error('未知操作');
  }
}

function handleAction(room, player, action, payload, ctx) {
  const s = room.midnight;
  requireRule(room.status === 'playing' && !player.spectator && s.roles.has(player.id));
  requireRule(payload.turnId === s.turnId && (s.deadlineAt == null || s.clock.now() < s.deadlineAt), '操作已过期');
  applyAction(room, ctx, player, action, payload);
  ctx.broadcastOnly();
}

export const midnightModule = {
  id: 'midnight_testimony', name: '午夜证词', badge: '推理', icon: '证', themeClass: 'theme-midnight-testimony',
  subtitle: '六枚蜡印，一次指控。谁的证词藏着谎言？',
  minPlayers: 4, maxPlayers: 10, supportsBots: true, requiresSeatToken: true,
  rulesHtml: '<ul><li>凶手从自己面前各选一张凶器与线索。验尸官只用六块场景板提示。</li>' +
    '<li>讨论三轮，轮间可改两块、再改一块。调查员和目击者每人只能指控一次，须猜中人和两张牌。</li>' +
    '<li>六人起有目击者，破案后凶手猜中目击者即可翻盘。八人起共犯知道答案。机会或时间耗尽则凶手方胜。</li></ul>',
  settingsSchema: [
    { key: 'discussionSeconds', label: '每轮讨论', options: [30, 60, 90, 120, 180, 300].map(value => ({ value, label: value + ' 秒' })) },
    { key: 'muteMode', label: '禁言提示', options: [{ value: true, label: '开' }, { value: false, label: '关' }] }
  ],
  getDefaultSettings: () => ({ discussionSeconds: 90, muteMode: false, coronerId: null }),
  startGame, getViewForPlayer, updateSettings, handleAction, validateEmote, clearTimers, onConnectionChange,
  validateRematch(room, player) { requireRule(room.status === 'finished' && !player.spectator); },
  onSeatsChanged(room) {
    if (!room.players.some(p => p.id === room.settings.coronerId)) room.settings.coronerId = null;
  },
  resetToLobby(room) { room.midnight = null; },
  onPlayerKickedMidGame() { throw new Error('本局保留离线座位'); }
};
