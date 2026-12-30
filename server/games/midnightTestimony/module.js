import { clueCategory, deal, drawBoards } from './cards.js';
import { isInvestigator, isWitness, prepareStart, privateKnowledge } from './roles.js';
import { botAction, botPhrase, botAccusation } from './bots.js';

const clock = { now: Date.now, setTimeout, clearTimeout };
const MAX_POINTERS_PER_ROUND = 2;
const VALID_PRIVATE_MARKS = new Set(['suspect', 'clear', 'pending']);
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

function hasBadge(s, id) {
  return s.roles.has(id) && id !== s.coronerId && !s.used.has(id) && !s.passed.has(id);
}

const isAccusation = phase => phase === 'DISCUSS' || phase === 'FINAL_ACCUSE';
const isHint = phase => phase === 'HINT' || phase === 'REVISE';
const seat = (room, id) => room.players.find(p => p.id === id);

function progress(s, phase) {
  if (phase === 'TRUTH' || phase === 'WITNESS') return [0, 1];
  if (phase === 'HINT') return [s.boards.filter(b => b.optionIndex !== null).length, s.boards.length];
  if (phase === 'REVISE') return [s.changed.size, s.limit];
  if (isAccusation(phase)) return [s.used.size + s.passed.size, s.roles.size - 1];
  return [0, 0];
}

function findTableCard(s, cardId) {
  if (!cardId) return null;
  for (const row of s.table) {
    const w = row.weapons.find(c => c.id === cardId);
    if (w) return { ownerId: row.playerId, cardKind: 'weapon', card: w };
    const c = row.clues.find(item => item.id === cardId);
    if (c) return { ownerId: row.playerId, cardKind: 'clue', card: c };
  }
  return null;
}

function getViewForPlayer(room, id) {
  const s = room.midnight;
  if (!s || room.status === 'lobby') return { midnight: null, serverNow: Date.now() };
  const role = s.roles.get(id);
  const marksMap = s.privateMarks?.get(id);
  const self = role ? {
    role, accused: s.used.has(id), passed: s.passed.has(id),
    canAccuse: isAccusation(room.phase) && hasBadge(s, id),
    ...privateKnowledge(s, role),
    ...(marksMap && marksMap.size > 0 ? { privateMarks: Object.fromEntries(marksMap) } : {})
  } : null;
  if (role === 'coroner' && room.phase === 'REVISE') self.nextBoard = { ...s.reserve[0] };
  const [submittedCount, requiredCount] = progress(s, room.phase);
  return {
    serverNow: s.clock.now(),
    midnight: {
      self, turnId: s.turnId, deadlineAt: s.deadlineAt, round: s.round, coronerId: s.coronerId,
      table: s.table, boards: s.boards.map(b => ({ ...b })), boardHistory: s.history.map(b => ({ ...b })), phrases,
      pointers: (s.pointers || []).map(p => ({ ...p })),
      maxPointersPerRound: MAX_POINTERS_PER_ROUND,
      changedBoardIds: [...s.changed], revisionLimit: s.limit, submittedCount, requiredCount,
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
  s.botDecisions.clear();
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
  s.turnId = room.roundNumber + '-' + (++s.sequence);
  const solved = ['solved', 'witness_missed'].includes(reason);
  ctx.finishGame({
    winnerTeam: solved ? 'investigators' : 'killers', reason,
    logText: solved ? '封存的证词已核实，调查员方胜。' : '钟声掩去了真相，凶手方胜。'
  });
}

// Scheduling is authoritative. The strategy receives only the seat's public
// and private projection, never the room, even when covering a human timeout.
function decide(room, ctx, player, strategy = botAction) {
  const view = { phase: room.phase, me: { id: player.id }, ...getViewForPlayer(room, player.id) };
  const move = strategy(view, ctx.rng);
  if (move) applyAction(room, ctx, player, move.action, move);
}

function fillHints(room, ctx) {
  const s = room.midnight;
  const coroner = seat(room, s.coronerId);
  const phase = room.phase;
  // A single timeout fills all remaining slots and never replays a manual mark.
  s.filling = true;
  try {
    for (let i = 0; i < 6 && room.phase === phase; i++) decide(room, ctx, coroner);
  } finally {
    s.filling = false;
  }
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
  if (s.offlineAt === null || !isHint(room.phase)) return;
  s.offlineJob = later(room, ctx, s.offlineAt + 60000 - s.clock.now(), () => fillHints(room, ctx));
}

function robot(room, ctx, p, ms, strategy = botAction) {
  const s = room.midnight;
  later(room, ctx, Math.min(ms, s.deadlineAt - s.clock.now() - 1), () => {
    if (s.clock.now() >= s.deadlineAt || !p.isBot) return;
    if (strategy === botPhrase && p.lastEmoteAt && s.clock.now() - p.lastEmoteAt < 800) return;
    decide(room, ctx, p, strategy);
  });
}

function scheduleAccusations(room, ctx) {
  if (!isAccusation(room.phase)) return;
  const s = room.midnight;
  const remaining = room.players.filter(p => hasBadge(s, p.id));
  const early = s.round < 3;
  if (early && remaining.some(p => !p.isBot)) return;
  for (const p of remaining) {
    if (!p.isBot || s.botDecisions.has(p.id)) continue;
    s.botDecisions.add(p.id);
    const left = s.deadlineAt - s.clock.now();
    const delay = early ? Math.min(left / 2, Math.max(1, ctx.options.botDelayMs ?? 950) * (1 + ctx.rng() * 2))
      : left * (0.4 + ctx.rng() * 0.5);
    robot(room, ctx, p, delay, early ? botAccusation : botAction);
  }
}

function startBot(room, p, ctx) {
  const s = room.midnight;
  const delay = Math.max(1, ctx.options.botDelayMs ?? 950);
  if (isHint(room.phase) && p.id === s.coronerId) {
    robot(room, ctx, p, delay);
  } else if (['TRUTH', 'WITNESS'].includes(room.phase) && p.id === s.killerId) {
    robot(room, ctx, p, delay * (1 + ctx.rng() * 3));
  } else if (room.phase === 'DISCUSS' && p.id !== s.coronerId) {
    robot(room, ctx, p, (s.deadlineAt - s.clock.now()) * (0.05 + ctx.rng() * 0.25), botPhrase);
  }
}

function onBotTakeover(room, p, ctx) {
  if (p.id === room.midnight.coronerId) onConnectionChange(room, p, ctx);
  startBot(room, p, ctx);
  scheduleAccusations(room, ctx);
}

function enter(room, ctx, phase) {
  const s = room.midnight;
  clearTimers(room);
  room.phase = phase;
  s.turnId = room.roundNumber + '-' + (++s.sequence);
  s.changed.clear();
  s.limit = phase === 'REVISE' ? 4 - s.round : 0;
  const seconds = {
    TRUTH: 60, HINT: 90, DISCUSS: room.settings.discussionSeconds,
    REVISE: 60, FINAL_ACCUSE: 60, WITNESS: 30
  }[phase];
  s.deadlineAt = s.clock.now() + seconds * 1000;
  later(room, ctx, seconds * 1000, () => {
    if (phase === 'TRUTH') return decide(room, ctx, seat(room, s.killerId));
    if (phase === 'WITNESS') return finish(room, ctx, 'witness_missed');
    if (isHint(phase)) return fillHints(room, ctx);
    if (phase === 'FINAL_ACCUSE') {
      for (const id of s.roles.keys()) if (hasBadge(s, id)) s.passed.add(id);
      return finish(room, ctx, 'time_up');
    }
    if (s.round === 3) return enter(room, ctx, 'FINAL_ACCUSE');
    s.round++;
    enter(room, ctx, 'REVISE');
  });
  for (const p of room.players) if (p.isBot && !p.spectator) startBot(room, p, ctx);
  scheduleAccusations(room, ctx);
  if (isHint(phase)) watchCoroner(room, ctx);
}

function startGame(room, ctx, roles) {
  const idOf = role => room.players.find(p => roles.get(p.id) === role)?.id;
  const coronerId = idOf('coroner');
  room.lastCoroner = coronerId;
  room.settings.coronerId = null;
  const timer = ctx.options.midnightClock ?? clock;
  room.midnight = {
    clock: timer, jobs: new Set(), botDecisions: new Set(), offlineAt: seat(room, coronerId).connected ? null : timer.now(),
    roles, coronerId, killerId: idOf('killer'), accompliceId: idOf('accomplice'),
    secondId: idOf('second_witness'), truth: null, witnessGuess: null,
    // Deal in seat order, never in the shuffled role order.
    table: deal(room.players.filter(p => p.id !== coronerId).map(p => p.id), ctx.rng),
    ...drawBoards(ctx.rng), changed: new Set(), sequence: 0, round: 1,
    pointers: [], pointerSeq: 0, privateMarks: new Map(),
    used: new Set(), passed: new Set(), accusations: []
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
  if (room.status !== 'playing') return;
  requireRule(player.id !== room.midnight.coronerId, '验尸官只能放置指示物，不能发言');
  requireRule(room.phase === 'DISCUSS' && !player.spectator);
}

function markBoard(room, ctx, player, params) {
  const s = room.midnight;
  const { boardId, optionIndex, replacementId } = params;
  requireRule(isHint(room.phase) && player.id === s.coronerId);
  const slotIndex = s.boards.findIndex(b => b.id === boardId);
  requireRule(slotIndex >= 0 && Number.isInteger(optionIndex) && optionIndex >= 0 && optionIndex < 6,
    '无效场景选项');
  if (room.phase === 'HINT') {
    requireRule(slotIndex === s.boards.findIndex(b => b.optionIndex === null), '请按顺序放置');
    s.boards[slotIndex] = { ...s.boards[slotIndex], optionIndex };
    if (s.boards.every(b => b.optionIndex !== null)) return enter(room, ctx, 'DISCUSS');
  } else {
    requireRule(boardId !== 'cause', '死因板不能替换');
    requireRule(!s.changed.has(boardId) && s.changed.size < s.limit, '本次不能重复替换同一位置');
    const next = s.reserve[0];
    requireRule(next && (replacementId === undefined || replacementId === next.id), '待换场景板已变化');
    s.history.push({ ...s.boards[slotIndex], slotIndex, replacedInRound: s.round, replacementId: next.id });
    s.boards[slotIndex] = { ...s.reserve.shift(), optionIndex };
    s.changed.add(next.id);
    if (s.changed.size === s.limit) return enter(room, ctx, 'DISCUSS');
  }
  if (player.isBot && !s.filling) startBot(room, player, ctx);
}

function checkExhaustion(room, ctx) {
  const s = room.midnight;
  for (const [id, role] of s.roles) {
    if (isInvestigator(role) && hasBadge(s, id)) return scheduleAccusations(room, ctx);
  }
  finish(room, ctx, 'exhausted');
}

function applyAction(room, ctx, player, action, params) {
  const s = room.midnight;
  const { id } = player;
  const { weaponId, clueId, suspectId, targetId, phraseIndex } = params;
  switch (action) {
    case 'choose_truth':
      requireRule(room.phase === 'TRUTH' && id === s.killerId);
      checkPair(s, id, weaponId, clueId);
      if (s.roles.size === 5) s.clueCategory = clueCategory(s.table, s.boards, clueId, s.secondId, ctx.rng);
      s.truth = { weaponId, clueId };
      return enter(room, ctx, 'HINT');
    case 'mark_board':
      return markBoard(room, ctx, player, params);
    case 'point_card': {
      requireRule(id === s.coronerId, '仅验尸官可放置证物指向标记');
      requireRule(
        room.phase === 'HINT' || room.phase === 'REVISE' || room.phase === 'DISCUSS',
        '当前阶段不能放置证物指向标记'
      );
      const found = findTableCard(s, params.cardId);
      requireRule(found, '请选择桌面上有效的凶器或线索卡');
      const roundPointers = s.pointers.filter(p => p.round === s.round);
      requireRule(roundPointers.length < MAX_POINTERS_PER_ROUND, `本轮最多放置 ${MAX_POINTERS_PER_ROUND} 枚勘验指向标记`);
      requireRule(!roundPointers.some(p => p.cardId === found.card.id), '本轮已指向过该证物卡');
      const entry = {
        seq: ++s.pointerSeq,
        round: s.round,
        cardId: found.card.id,
        cardKind: found.cardKind,
        cardName: found.card.name,
        ownerId: found.ownerId
      };
      s.pointers.push(entry);
      const kindLabel = found.cardKind === 'weapon' ? '凶器' : '线索';
      ctx.addLog(`第 ${s.round} 轮勘验指向：验尸官将标记落于【${kindLabel}·${found.card.name}】。`);
      return;
    }
    case 'mark_card': {
      requireRule(id !== s.coronerId, '验尸官只能放置指示物，不能使用私人标记');
      const found = findTableCard(s, params.cardId);
      requireRule(found, '请选择桌面上有效的证物卡');
      const rawMark = params.mark;
      let playerMarks = s.privateMarks.get(id);
      if (rawMark === null || rawMark === undefined || rawMark === '' || rawMark === 'none') {
        if (playerMarks) {
          playerMarks.delete(found.card.id);
          if (playerMarks.size === 0) s.privateMarks.delete(id);
        }
        return;
      }
      requireRule(VALID_PRIVATE_MARKS.has(rawMark), '无效的私人标记类型');
      if (!playerMarks) {
        playerMarks = new Map();
        s.privateMarks.set(id, playerMarks);
      }
      playerMarks.set(found.card.id, rawMark);
      return;
    }
    case 'accuse': {
      requireRule(isAccusation(room.phase) && hasBadge(s, id));
      requireRule(suspectId !== id && suspectId !== s.coronerId, '只能指控另一名非验尸官玩家');
      checkPair(s, suspectId, weaponId, clueId);
      const correct = suspectId === s.killerId && weaponId === s.truth.weaponId && clueId === s.truth.clueId;
      s.used.add(id);
      s.accusations.push(correct);
      ctx.addLog(correct ? '指控正确。' : '指控错误。');
      if (correct) {
        if ([...s.roles.values()].some(r => r === 'witness')) return enter(room, ctx, 'WITNESS');
        return finish(room, ctx, 'solved');
      }
      return checkExhaustion(room, ctx);
    }
    case 'pass_accusation':
      requireRule(room.phase === 'FINAL_ACCUSE' && hasBadge(s, id));
      s.passed.add(id);
      return checkExhaustion(room, ctx);
    case 'guess_witness':
      requireRule(room.phase === 'WITNESS' && id === s.killerId);
      requireRule(s.roles.has(targetId) && id !== targetId && targetId !== s.coronerId, '请选择有效座位');
      s.witnessGuess = targetId;
      // Per 2026-12-29 rule confirmation: Killer wins ONLY by identifying the Witness; guessing Second Witness loses.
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
  requireRule(payload.turnId === s.turnId && s.clock.now() < s.deadlineAt, '操作已过期');
  if (player.id === s.coronerId) {
    requireRule(action === 'mark_board' || action === 'point_card', '验尸官只能放置指示物，不能发言');
  }
  applyAction(room, ctx, player, action, payload);
  ctx.broadcastOnly();
}

export const midnightModule = {
  id: 'midnight_testimony', name: '午夜证词', badge: '推理', icon: '证', themeClass: 'theme-midnight-testimony',
  subtitle: '六枚蜡印，一次指控。谁的证词藏着谎言？',
  minPlayers: 4, maxPlayers: 10, supportsBots: true, requiresSeatToken: true,
  rulesHtml: '<ul><li>凶手从自己面前选一张凶器和一张线索。验尸官限 90 秒放置六枚指示物，全程禁言。</li>' +
    '<li>讨论三轮。死因板固定，轮间 60 秒分别换两块、一块新板，旧板保留。最后可在 60 秒内指控或放弃。</li>' +
    '<li>除验尸官外每人可指控一次，只能指控他人。调查方徽章全部用完仍未破案，凶手方胜。</li>' +
    '<li>5 人起加入目击者和第二目击者。目击者知道凶手，第二目击者在 5 人局只知道线索类别，6 人起只知道共犯。</li>' +
    '<li>6 人起有共犯。破案后若有目击者，凶手须在 30 秒内找出目击者。只能指认一人，指中第二目击者也算猜错。</li>' +
    '<li>验尸官每轮可在桌面指向最多 2 张凶器或线索卡落章强调；其他玩家可对任意证物打私人标记（仅自己可见）。</li></ul>',
  settingsSchema: [
    { key: 'discussionSeconds', label: '每轮讨论', options: [30, 60, 90, 120, 180, 300].map(value => ({ value, label: value + ' 秒' })) },
    { key: 'muteMode', label: '禁言提示', options: [{ value: true, label: '开' }, { value: false, label: '关' }] }
  ],
  getDefaultSettings: () => ({ discussionSeconds: 90, muteMode: false, coronerId: null }),
  prepareStart, startGame, onBotTakeover, getViewForPlayer, updateSettings, handleAction, validateEmote, clearTimers, onConnectionChange,
  validateRematch(room, player) { requireRule(room.status === 'finished' && !player.spectator); },
  onSeatsChanged(room) {
    if (!room.players.some(p => p.id === room.settings.coronerId)) room.settings.coronerId = null;
  },
  resetToLobby(room) { room.midnight = null; }
};
