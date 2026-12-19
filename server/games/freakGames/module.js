import { generateId } from '../../platform/constants.js';
import {
  EGG_ABILITY_POOL,
  RACE_MEDAL_POINTS,
  RACE_TRACK_TYPES,
  RACER_MAP,
  RACERS,
  TOTAL_RACES,
  TRACK_LENGTH,
  getTrackDefinition,
  shuffleArray
} from './racers.js';

const DEFAULT_PROMPT_TIMEOUT_MS = 30000;
const RACE_RESULT_TIMEOUT_MS = 25000;
const NON_COPIABLE_ABILITIES = new Set(['twins', 'mystery_egg', 'oracle']);
const PRE_RACE_PASSIVES = new Set(['sisyphus', 'rocket_duck', 'jinx_crow']);

function createInitialState() {
  return {
    scores: new Map(), // playerId -> number
    goldCounts: new Map(), // playerId -> number
    silverCounts: new Map(), // playerId -> number
    rosters: new Map(), // playerId -> [{ racerId, used, satOutLastRace, pickedBatch }]
    draft: null, // { pool, batchIndex, totalBatches, batchSize, revealed, pickOrder, pickCursor }
    raceIndex: 0, // 0..3
    track: getTrackDefinition(RACE_TRACK_TYPES[0]),
    picksPerRace: 1,
    lineupSubmissions: new Map(), // playerId -> racerId[] (PRIVATE until all submit)
    runners: [],
    currentRunnerIdx: 0,
    finishOrder: [], // runnerId[]
    lastGoldRacerId: null,
    lastGoldRacerName: null,
    oraclePredictions: new Map(), // runnerId -> predictedRunnerId (PRIVATE until RACE_RESULT)
    turnCtx: null, // { runnerId, rawRoll, roll, gamblerGuess, rerolled }
    pendingQueue: [], // [{ kind, runnerId, data }]
    afterQueueStep: null,
    activePrompt: null, // { id, playerId, runnerId, abilityId, title, desc, kind, options, defaultChoice, expiresAt, durationMs }
    phaseTimer: null, // { phase, expiresAt, durationMs }
    lastDice: null, // { runnerId, runnerName, ownerName, value, rawValue, rerolled, ts }
    lastRaceSummary: null,
    raceHistory: [],
    eventSeq: 0,
    forcedRolls: [], // debug queue
    timers: {
      phase: null,
      prompt: null,
      bot: null
    }
  };
}

function getSeatedPlayers(room) {
  return room.players.filter((p) => !p.spectator);
}

function clearTimer(timers, key) {
  if (timers && timers[key]) {
    clearTimeout(timers[key]);
    timers[key] = null;
  }
}

function clearPhaseAndPromptTimers(room) {
  const fg = room.fg;
  if (!fg) return;
  clearTimer(fg.timers, 'phase');
  clearTimer(fg.timers, 'prompt');
  fg.phaseTimer = null;
}

function emitEvent(room, ctx, payload) {
  const fg = room.fg;
  fg.eventSeq += 1;
  ctx.emitRoom('fg_event', {
    seq: fg.eventSeq,
    ts: Date.now(),
    ...payload
  });
}

function addScore(room, playerId, delta) {
  const fg = room.fg;
  const prev = fg.scores.get(playerId) || 0;
  const next = Math.max(0, prev + delta);
  fg.scores.set(playerId, next);
  return next - prev;
}

function getRunner(fg, runnerId) {
  return fg.runners.find((r) => r.id === runnerId) || null;
}

function getRunnerLabel(runner) {
  const def = RACER_MAP[runner.racerId];
  return `${def ? def.name : runner.racerId}（${runner.ownerName}）`;
}

function getAbilityName(abilityId) {
  return RACER_MAP[abilityId]?.name || abilityId;
}

function getRunnersInPriorityOrder(fg, startIdx = fg.currentRunnerIdx) {
  const len = fg.runners.length;
  if (len === 0) return [];
  const list = [];
  for (let i = 0; i < len; i++) {
    list.push(fg.runners[(startIdx + i) % len]);
  }
  return list;
}

function getLeaderUnfinishedPos(fg) {
  let max = 0;
  for (const r of fg.runners) {
    if (!r.finished && r.pos > max) max = r.pos;
  }
  return max;
}

function getMinUnfinishedPos(fg) {
  let min = TRACK_LENGTH;
  for (const r of fg.runners) {
    if (!r.finished && r.pos < min) min = r.pos;
  }
  return min;
}

function abilitiesOn(room) {
  return room.settings?.abilitiesEnabled !== false;
}

function getPromptTimeout(room, ctx) {
  return room.settings?.promptTimeoutMs ?? ctx.options?.fgPromptTimeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
}

function getBotDelay(room, ctx) {
  const base = ctx.options?.botDelayMs ?? 950;
  // Preserve tiny test delays verbatim
  if (base < 100) return base;
  if (room.phase === 'RACE_TURN' || room.phase === 'ABILITY_PROMPT') {
    if (room.settings?.fastAnim) return Math.min(base, 550);
    const speed = Number(room.settings?.animSpeed) === 2 ? 2 : 1;
    return Math.round((base * 1.6) / speed);
  }
  return Math.min(base, 750);
}

function rollD6(fg, ctx) {
  if (fg.forcedRolls.length > 0) {
    const forced = fg.forcedRolls.shift();
    if (forced >= 1 && forced <= 6) return forced;
  }
  return Math.floor(ctx.rng() * 6) + 1;
}

function triggerCactusPalIfApplicable(room, target, ctx) {
  if (!abilitiesOn(room)) return;
  if (!target.finished && target.effectiveAbility === 'cactus_pal') {
    addScore(room, target.ownerId, 1);
    emitEvent(room, ctx, {
      kind: 'ability',
      racerId: target.racerId,
      abilityId: 'cactus_pal',
      runnerId: target.id,
      title: `🌵 ${getRunnerLabel(target)}`,
      desc: '被推拉扎人！仙人掌君反手 +1 分！',
      tone: 'good'
    });
    ctx.addLog(`🌵 ${getRunnerLabel(target)} 触发【仙人掌君】，+1 分！`, 'info');
  }
}

function setPhaseTimer(room, ctx, durationMs, onExpire) {
  const fg = room.fg;
  clearTimer(fg.timers, 'phase');
  const token = generateId('fgp');
  const expiresAt = Date.now() + durationMs;
  fg.phaseTimer = { token, phase: room.phase, expiresAt, durationMs };
  fg.timers.phase = setTimeout(() => {
    if (!ctx.isRoomAlive() || room.status !== 'playing') return;
    if (!fg.phaseTimer || fg.phaseTimer.token !== token) return;
    fg.phaseTimer = null;
    fg.timers.phase = null;
    onExpire();
  }, durationMs);
}

// ==================== PHASE 1: SNAKE DRAFT ====================

function buildSnakeOrder(players) {
  const forward = players.map((p) => p.id);
  const backward = [...forward].reverse();
  return [...forward, ...backward];
}

function startDraftBatch(room, ctx, batchIndex) {
  const fg = room.fg;
  const seated = getSeatedPlayers(room);
  const batchSize = seated.length * 2;
  const revealed = fg.draft.pool.splice(0, batchSize);
  fg.draft.batchIndex = batchIndex;
  fg.draft.batchSize = batchSize;
  fg.draft.revealed = revealed;
  fg.draft.pickOrder = buildSnakeOrder(seated);
  fg.draft.pickCursor = 0;

  room.phase = 'DRAFT';
  const curId = fg.draft.pickOrder[0];
  const curPlayer = seated.find((p) => p.id === curId);
  ctx.addLog(
    `📋 选秀第 ${batchIndex + 1}/${fg.draft.totalBatches} 批公开 ${batchSize} 名选手，请 ${curPlayer?.nickname || ''} 率先挑选！`,
    'system'
  );
  scheduleDraftTimer(room, ctx);
}

function scheduleDraftTimer(room, ctx) {
  const fg = room.fg;
  if (room.phase !== 'DRAFT' || !fg.draft) return;
  const curPlayerId = fg.draft.pickOrder[fg.draft.pickCursor];
  if (!curPlayerId) return;
  const timeout = getPromptTimeout(room, ctx);
  setPhaseTimer(room, ctx, timeout, () => {
    if (room.phase !== 'DRAFT' || !fg.draft) return;
    const activeId = fg.draft.pickOrder[fg.draft.pickCursor];
    if (activeId !== curPlayerId) return;
    const autoRacer = fg.draft.revealed[0];
    if (autoRacer) {
      performDraftPick(room, activeId, autoRacer, ctx, true);
    }
  });
}

function performDraftPick(room, playerId, racerId, ctx, isAuto = false) {
  const fg = room.fg;
  if (room.phase !== 'DRAFT' || !fg.draft) {
    throw new Error('当前不是选秀阶段');
  }
  const expectedId = fg.draft.pickOrder[fg.draft.pickCursor];
  if (playerId !== expectedId) {
    throw new Error('还没轮到你选秀');
  }
  const idx = fg.draft.revealed.indexOf(racerId);
  if (idx === -1) {
    throw new Error('该选手不在当前可选池中');
  }

  fg.draft.revealed.splice(idx, 1);
  const roster = fg.rosters.get(playerId) || [];
  roster.push({
    racerId,
    used: false,
    satOutLastRace: false,
    pickedBatch: fg.draft.batchIndex + 1
  });
  fg.rosters.set(playerId, roster);

  const player = room.players.find((p) => p.id === playerId);
  const def = RACER_MAP[racerId];
  ctx.addLog(
    `🏅 ${player?.avatar || ''} ${player?.nickname || ''} ${isAuto ? '（超时自动）' : ''}选中了【${def?.name || racerId}】`,
    'info'
  );

  fg.draft.pickCursor += 1;
  clearPhaseAndPromptTimers(room);

  if (fg.draft.pickCursor >= fg.draft.pickOrder.length) {
    if (fg.draft.batchIndex + 1 < fg.draft.totalBatches) {
      startDraftBatch(room, ctx, fg.draft.batchIndex + 1);
    } else {
      fg.draft = null;
      ctx.addLog('✅ 全员选秀完成！准备进入第 1 场秘密派人。', 'highlight');
      beginLineupPhase(room, ctx);
    }
  } else {
    scheduleDraftTimer(room, ctx);
  }

  ctx.broadcast();
}

// ==================== PHASE 2: SECRET LINEUP ====================

function beginLineupPhase(room, ctx) {
  const fg = room.fg;
  clearPhaseAndPromptTimers(room);
  const seated = getSeatedPlayers(room);
  fg.picksPerRace = seated.length === 2 ? 2 : 1;
  fg.track = getTrackDefinition(RACE_TRACK_TYPES[fg.raceIndex] || 'calm');
  fg.lineupSubmissions = new Map();
  fg.runners = [];
  fg.finishOrder = [];
  fg.oraclePredictions = new Map();
  fg.activePrompt = null;
  fg.pendingQueue = [];
  fg.afterQueueStep = null;
  fg.turnCtx = null;
  fg.lastDice = null;
  fg.lastRaceSummary = null;

  room.phase = 'LINEUP';
  const medals = RACE_MEDAL_POINTS[fg.raceIndex];
  ctx.addLog(
    `🏁 第 ${fg.raceIndex + 1}/${TOTAL_RACES} 场【${fg.track.name}】（金牌 +${medals.gold} / 银牌 +${medals.silver}）开始秘密派人（每人派 ${fg.picksPerRace} 名）！`,
    'system'
  );

  setPhaseTimer(room, ctx, getPromptTimeout(room, ctx), () => {
    if (room.phase !== 'LINEUP') return;
    for (const p of getSeatedPlayers(room)) {
      if (!fg.lineupSubmissions.has(p.id)) {
        const unused = (fg.rosters.get(p.id) || []).filter((e) => !e.used);
        const pick = unused.slice(0, fg.picksPerRace).map((e) => e.racerId);
        fg.lineupSubmissions.set(p.id, pick);
      }
    }
    ctx.addLog('⏱️ 派人超时，系统已为未提交玩家自动派出选手。', 'warn');
    revealLineupAndStartPreRace(room, ctx);
    ctx.broadcast();
  });
}

function submitLineup(room, playerId, racerIds, ctx) {
  const fg = room.fg;
  if (room.phase !== 'LINEUP') {
    throw new Error('当前不是派人阶段');
  }
  const seated = getSeatedPlayers(room);
  if (!seated.some((p) => p.id === playerId)) {
    throw new Error('观战者无法派人');
  }
  if (!Array.isArray(racerIds) || racerIds.length !== fg.picksPerRace) {
    throw new Error(`本场必须派出 ${fg.picksPerRace} 名选手`);
  }
  const unique = new Set(racerIds);
  if (unique.size !== racerIds.length) {
    throw new Error('不能重复派出同一名选手');
  }
  const roster = fg.rosters.get(playerId) || [];
  for (const rid of racerIds) {
    const entry = roster.find((e) => e.racerId === rid && !e.used);
    if (!entry) {
      throw new Error('只能派出你阵容中尚未出战过的选手');
    }
  }

  fg.lineupSubmissions.set(playerId, [...racerIds]);
  const player = room.players.find((p) => p.id === playerId);
  ctx.addLog(`🔒 ${player?.avatar || ''} ${player?.nickname || ''} 已秘密提交本场出战名单`, 'info');

  if (fg.lineupSubmissions.size >= seated.length) {
    clearPhaseAndPromptTimers(room);
    revealLineupAndStartPreRace(room, ctx);
  }
  ctx.broadcast();
}

function revealLineupAndStartPreRace(room, ctx) {
  const fg = room.fg;
  const seated = getSeatedPlayers(room);
  const runners = [];

  // Interleave rounds for 2p so turns alternate P1_a, P2_a, P1_b, P2_b
  for (let slot = 0; slot < fg.picksPerRace; slot++) {
    for (const p of seated) {
      const picks = fg.lineupSubmissions.get(p.id) || [];
      const rid = picks[slot];
      if (!rid) continue;
      const roster = fg.rosters.get(p.id) || [];
      const entry = roster.find((e) => e.racerId === rid && !e.used);
      if (entry) entry.used = true;

      runners.push({
        id: generateId('rn'),
        ownerId: p.id,
        ownerName: p.nickname,
        ownerAvatar: p.avatar,
        racerId: rid,
        effectiveAbility: rid,
        copiedFromName: null,
        pos: 0,
        tripped: false,
        justRecoveredFromTrip: false,
        jinxed: false,
        rerollUsed: false,
        crossedHalf: false,
        satOutLastRace: Boolean(entry?.satOutLastRace),
        finished: false,
        finishRank: null
      });
    }
  }

  fg.runners = runners;
  fg.currentRunnerIdx = fg.raceIndex % Math.max(1, runners.length);
  fg.lineupSubmissions = new Map();

  const lineupText = runners.map((r) => `${RACER_MAP[r.racerId]?.name || r.racerId}(${r.ownerName})`).join('、');
  ctx.addLog(`📣 阵容揭晓！本场参赛：${lineupText}`, 'highlight');
  emitEvent(room, ctx, {
    kind: 'race_start',
    raceNumber: fg.raceIndex + 1,
    trackType: fg.track.type,
    title: `🏁 第 ${fg.raceIndex + 1} 场 · ${fg.track.name}`,
    desc: `参赛选手：${lineupText}`,
    tone: 'gold'
  });

  room.phase = 'PRE_RACE';
  if (!abilitiesOn(room)) {
    beginRunnerTurn(room, ctx);
    return;
  }

  // Enqueue PRE_RACE abilities in priority order (currentRunnerIdx first, then clockwise)
  const ordered = getRunnersInPriorityOrder(fg, fg.currentRunnerIdx);
  fg.pendingQueue = [];
  for (const r of ordered) {
    if (
      r.effectiveAbility === 'twins' ||
      r.effectiveAbility === 'sisyphus' ||
      r.effectiveAbility === 'rocket_duck' ||
      r.effectiveAbility === 'mystery_egg' ||
      r.effectiveAbility === 'oracle' ||
      r.effectiveAbility === 'jinx_crow'
    ) {
      fg.pendingQueue.push({ kind: `pre_${r.effectiveAbility}`, runnerId: r.id });
    }
  }
  fg.afterQueueStep = 'start_turn';
  drainQueue(room, ctx);
}

// ==================== UNIFIED ABILITY QUEUE & PROMPTS ====================

function openPrompt(room, ctx, promptSpec) {
  const fg = room.fg;
  clearPhaseAndPromptTimers(room);
  const durationMs = getPromptTimeout(room, ctx);
  const id = generateId('prm');
  const expiresAt = Date.now() + durationMs;
  fg.activePrompt = {
    id,
    ...promptSpec,
    expiresAt,
    durationMs
  };
  room.phase = 'ABILITY_PROMPT';

  fg.timers.prompt = setTimeout(() => {
    if (!ctx.isRoomAlive() || room.status !== 'playing') return;
    if (!fg.activePrompt || fg.activePrompt.id !== id) return;
    resolvePromptChoice(room, id, promptSpec.defaultChoice, ctx, true);
    ctx.broadcast();
  }, durationMs);
}

function drainQueue(room, ctx) {
  const fg = room.fg;
  while (fg.pendingQueue.length > 0) {
    if (room.phase === 'RACE_RESULT' || room.status !== 'playing') return;
    const task = fg.pendingQueue.shift();
    const paused = executeQueueTask(room, task, ctx);
    if (paused) return;
  }

  const nextStep = fg.afterQueueStep;
  fg.afterQueueStep = null;
  if (!nextStep) return;

  switch (nextStep) {
    case 'start_turn':
      beginRunnerTurn(room, ctx);
      break;
    case 'prompt_roll':
      enterRollWait(room, ctx);
      break;
    case 'resolve_after_roll':
      resolveAfterRoll(room, ctx);
      break;
    case 'after_land':
      enqueueAfterMove(room, ctx);
      break;
    case 'end_turn':
      finishRunnerTurn(room, ctx);
      break;
    default:
      break;
  }
}

function executeQueueTask(room, task, ctx) {
  const fg = room.fg;
  const runner = getRunner(fg, task.runnerId);
  if (!runner) return false;
  if (runner.finished && task.kind !== 'on_finish') return false;

  switch (task.kind) {
    case 'pre_twins': {
      if (!abilitiesOn(room) || runner.effectiveAbility !== 'twins') return false;
      const targetId = fg.lastGoldRacerId;
      if (!targetId || NON_COPIABLE_ABILITIES.has(targetId) || !RACER_MAP[targetId]) {
        emitEvent(room, ctx, {
          kind: 'ability',
          racerId: runner.racerId,
          abilityId: 'twins',
          runnerId: runner.id,
          title: `👯 ${getRunnerLabel(runner)}`,
          desc: '双胞胎暂无可复制的金牌能力。',
          tone: 'info'
        });
        return false;
      }
      runner.effectiveAbility = targetId;
      runner.copiedFromName = RACER_MAP[targetId].name;
      emitEvent(room, ctx, {
        kind: 'ability',
        racerId: runner.racerId,
        abilityId: 'twins',
        runnerId: runner.id,
        title: `👯 ${getRunnerLabel(runner)}`,
        desc: `复制了上场金牌能力【${runner.copiedFromName}】！`,
        tone: 'gold'
      });
      ctx.addLog(`👯 ${getRunnerLabel(runner)} 触发【双胞胎】，复制了【${runner.copiedFromName}】的能力！`, 'highlight');
      if (PRE_RACE_PASSIVES.has(targetId)) {
        fg.pendingQueue.unshift({ kind: `pre_${targetId}`, runnerId: runner.id });
      }
      return false;
    }

    case 'pre_sisyphus': {
      if (!abilitiesOn(room) || runner.effectiveAbility !== 'sisyphus') return false;
      addScore(room, runner.ownerId, 4);
      emitEvent(room, ctx, {
        kind: 'ability',
        racerId: runner.racerId,
        abilityId: 'sisyphus',
        runnerId: runner.id,
        title: `🪨 ${getRunnerLabel(runner)}`,
        desc: '西西弗斯赛前先拿 +4 分！（注意别掷出 6！）',
        tone: 'good'
      });
      ctx.addLog(`🪨 ${getRunnerLabel(runner)} 触发【西西弗斯】，赛前获得 +4 分！`, 'highlight');
      return false;
    }

    case 'pre_rocket_duck': {
      if (!abilitiesOn(room) || runner.effectiveAbility !== 'rocket_duck') return false;
      runner.pos = 3;
      emitEvent(room, ctx, {
        kind: 'ability',
        anim: 'move',
        fromPos: 0,
        toPos: 3,
        racerId: runner.racerId,
        abilityId: 'rocket_duck',
        runnerId: runner.id,
        title: `🚀 ${getRunnerLabel(runner)}`,
        desc: '火箭鸭点火抢跑！直接从第 3 格起跑！',
        tone: 'good'
      });
      ctx.addLog(`🚀 ${getRunnerLabel(runner)} 触发【火箭鸭】，抢跑至第 3 格！`, 'info');
      return false;
    }

    case 'pre_mystery_egg': {
      if (!abilitiesOn(room) || runner.effectiveAbility !== 'mystery_egg') return false;
      const choices = shuffleArray(EGG_ABILITY_POOL, ctx.rng).slice(0, 3);
      openPrompt(room, ctx, {
        playerId: runner.ownerId,
        runnerId: runner.id,
        abilityId: 'mystery_egg',
        kind: 'egg_pick',
        title: '🥚 蛋 · 孵化三选一',
        desc: `请为 ${getRunnerLabel(runner)} 选择一个本场生效的能力：`,
        options: choices.map((cid) => ({
          value: cid,
          label: RACER_MAP[cid]?.name || cid,
          desc: RACER_MAP[cid]?.desc || '',
          racerId: cid
        })),
        defaultChoice: choices[0]
      });
      return true;
    }

    case 'pre_oracle': {
      if (!abilitiesOn(room) || runner.effectiveAbility !== 'oracle') return false;
      openPrompt(room, ctx, {
        playerId: runner.ownerId,
        runnerId: runner.id,
        abilityId: 'oracle',
        kind: 'oracle_pick',
        title: '🔮 预言家 · 秘密预测冠军',
        desc: `猜中本场第 1 名将在结算时额外获得 +${RACE_MEDAL_POINTS[fg.raceIndex].silver} 银牌分：`,
        options: fg.runners.map((r) => ({
          value: r.id,
          label: getRunnerLabel(r),
          desc: RACER_MAP[r.effectiveAbility]?.desc || '',
          racerId: r.racerId
        })),
        defaultChoice: runner.id
      });
      return true;
    }

    case 'pre_jinx_crow': {
      if (!abilitiesOn(room) || runner.effectiveAbility !== 'jinx_crow') return false;
      const targets = fg.runners.filter((r) => r.id !== runner.id);
      if (targets.length === 0) return false;
      openPrompt(room, ctx, {
        playerId: runner.ownerId,
        runnerId: runner.id,
        abilityId: 'jinx_crow',
        kind: 'jinx_pick',
        title: '🐦 乌鸦嘴 · 指定诅咒目标',
        desc: '选择 1 名对手，令其下一次掷骰结果 -2（最低为 1）：',
        options: [
          ...targets.map((t) => ({
            value: t.id,
            label: getRunnerLabel(t),
            desc: '下次掷骰 -2',
            racerId: t.racerId
          })),
          { value: 'skip', label: '不发动', desc: '保留善意，不诅咒任何人' }
        ],
        defaultChoice: 'skip'
      });
      return true;
    }

    case 'turn_gambler': {
      if (!abilitiesOn(room) || runner.effectiveAbility !== 'gambler') return false;
      openPrompt(room, ctx, {
        playerId: runner.ownerId,
        runnerId: runner.id,
        abilityId: 'gambler',
        kind: 'gambler_guess',
        title: '🎰 赌徒 · 掷骰前猜奇偶',
        desc: '猜对本次移动 +2，猜错 -1（不发动则正常移动）：',
        options: [
          { value: 'odd', label: '押奇数（1/3/5）', desc: '猜对 +2 / 猜错 -1' },
          { value: 'even', label: '押偶数（2/4/6）', desc: '猜对 +2 / 猜错 -1' },
          { value: 'skip', label: '本回合不押注', desc: '稳妥正常掷骰' }
        ],
        defaultChoice: 'skip'
      });
      return true;
    }

    case 'after_roll_lucky_star': {
      if (!abilitiesOn(room) || runner.effectiveAbility !== 'lucky_star' || runner.rerollUsed) {
        return false;
      }
      const curRoll = fg.turnCtx?.rawRoll;
      openPrompt(room, ctx, {
        playerId: runner.ownerId,
        runnerId: runner.id,
        abilityId: 'lucky_star',
        kind: 'lucky_reroll',
        title: `🍀 幸运儿 · 掷出了 ${curRoll} 点`,
        desc: '每场限一次：是否重掷这颗骰子？',
        options: [
          { value: 'reroll', label: '🎲 立即重掷！', desc: '放弃当前点数，再掷一次' },
          { value: 'keep', label: `保留 ${curRoll} 点`, desc: '留着机会下次再用' }
        ],
        defaultChoice: 'keep'
      });
      return true;
    }

    case 'land_portal_cat': {
      const exits = [...new Set(fg.track.arrows.map((a) => a.to))];
      if (exits.length === 0) return false;
      const defaultExit = task.data?.defaultTo ?? exits[0];
      openPrompt(room, ctx, {
        playerId: runner.ownerId,
        runnerId: runner.id,
        abilityId: 'portal_cat',
        kind: 'portal_pick',
        title: '🌀 传送门 · 自选箭头出口',
        desc: '你踩中了箭头格！选择任意一个箭头出口传送：',
        options: exits.map((pos) => ({
          value: String(pos),
          label: `传送至第 ${pos} 格`,
          desc: pos > runner.pos ? `前进 +${pos - runner.pos} 格` : `后退 ${pos - runner.pos} 格`
        })),
        defaultChoice: String(defaultExit)
      });
      return true;
    }

    case 'after_magnet_monster': {
      if (!abilitiesOn(room) || runner.effectiveAbility !== 'magnet_monster') return false;
      const targets = fg.runners.filter(
        (t) => t.id !== runner.id && !t.finished && t.pos > runner.pos && t.pos <= runner.pos + 3
      );
      if (targets.length === 0) return false;
      openPrompt(room, ctx, {
        playerId: runner.ownerId,
        runnerId: runner.id,
        abilityId: 'magnet_monster',
        kind: 'magnet_pick',
        title: '🧲 磁铁怪 · 磁力拉扯',
        desc: `将前方 3 格内的 1 名选手拉到自己身后（第 ${Math.max(0, runner.pos - 1)} 格）：`,
        options: [
          ...targets.map((t) => ({
            value: t.id,
            label: `${getRunnerLabel(t)}（第 ${t.pos} 格）`,
            desc: `拉回至第 ${Math.max(0, runner.pos - 1)} 格`,
            racerId: t.racerId
          })),
          { value: 'skip', label: '不发动', desc: '放过他们' }
        ],
        defaultChoice: 'skip'
      });
      return true;
    }

    case 'after_exchange_student': {
      if (!abilitiesOn(room) || runner.effectiveAbility !== 'exchange_student') return false;
      const others = fg.runners.filter((t) => t.id !== runner.id && !t.finished);
      if (others.length === 0) return false;
      openPrompt(room, ctx, {
        playerId: runner.ownerId,
        runnerId: runner.id,
        abilityId: 'exchange_student',
        kind: 'exchange_pick',
        title: '🎒 交换生 · 随机换位',
        desc: `你当前在第 ${runner.pos} 格，是否与场上随机 1 名未完赛选手交换位置？`,
        options: [
          { value: 'swap', label: '🔀 立即随机换位！', desc: '与随机 1 名其他选手互换格子' },
          { value: 'skip', label: '不交换', desc: '留在原地' }
        ],
        defaultChoice: 'skip'
      });
      return true;
    }

    default:
      return false;
  }
}

function resolvePromptChoice(room, promptId, rawChoice, ctx, isAuto = false) {
  const fg = room.fg;
  const prompt = fg.activePrompt;
  if (!prompt || prompt.id !== promptId) {
    throw new Error('该交互弹窗已失效');
  }
  const choice = String(rawChoice ?? prompt.defaultChoice);
  const valid = prompt.options.some((o) => String(o.value) === choice);
  const finalChoice = valid ? choice : String(prompt.defaultChoice);

  clearPhaseAndPromptTimers(room);
  fg.activePrompt = null;
  const runner = getRunner(fg, prompt.runnerId);

  if (runner && !runner.finished) {
    switch (prompt.kind) {
      case 'egg_pick': {
        runner.effectiveAbility = finalChoice;
        runner.copiedFromName = RACER_MAP[finalChoice]?.name || finalChoice;
        emitEvent(room, ctx, {
          kind: 'ability',
          racerId: runner.racerId,
          abilityId: 'mystery_egg',
          runnerId: runner.id,
          title: `🥚 ${getRunnerLabel(runner)}`,
          desc: `蛋孵化出了【${runner.copiedFromName}】的能力！`,
          tone: 'gold'
        });
        ctx.addLog(`🥚 ${getRunnerLabel(runner)} 孵化选择了【${runner.copiedFromName}】！`, 'highlight');
        if (finalChoice === 'rocket_duck') {
          fg.pendingQueue.unshift({ kind: 'pre_rocket_duck', runnerId: runner.id });
        }
        break;
      }

      case 'oracle_pick': {
        fg.oraclePredictions.set(runner.id, finalChoice);
        ctx.emitPrivate(runner.ownerId, 'toast_info', {
          message: `🔮 你已秘密预测【${getRunnerLabel(getRunner(fg, finalChoice) || runner)}】为冠军`
        });
        ctx.addLog(`🔮 ${getRunnerLabel(runner)} 完成了秘密冠军预言`, 'info');
        break;
      }

      case 'jinx_pick': {
        if (finalChoice !== 'skip') {
          const target = getRunner(fg, finalChoice);
          if (target) {
            target.jinxed = true;
            emitEvent(room, ctx, {
              kind: 'ability',
              racerId: runner.racerId,
              abilityId: 'jinx_crow',
              runnerId: runner.id,
              title: `🐦 ${getRunnerLabel(runner)}`,
              desc: `乌鸦嘴诅咒了 ${getRunnerLabel(target)}，下次掷骰 -2！`,
              tone: 'warn'
            });
            ctx.addLog(`🐦 ${getRunnerLabel(runner)} 诅咒了 ${getRunnerLabel(target)}（下次掷骰 -2）`, 'warn');
          }
        }
        break;
      }

      case 'gambler_guess': {
        if (fg.turnCtx && (finalChoice === 'odd' || finalChoice === 'even')) {
          fg.turnCtx.gamblerGuess = finalChoice;
          const label = finalChoice === 'odd' ? '奇数' : '偶数';
          emitEvent(room, ctx, {
            kind: 'ability',
            racerId: runner.racerId,
            abilityId: 'gambler',
            runnerId: runner.id,
            title: `🎰 ${getRunnerLabel(runner)}`,
            desc: `赌徒押注本回合掷出【${label}】！`,
            tone: 'info'
          });
          ctx.addLog(`🎰 ${getRunnerLabel(runner)} 押注了【${label}】`, 'info');
        }
        break;
      }

      case 'lucky_reroll': {
        if (finalChoice === 'reroll' && fg.turnCtx && !runner.rerollUsed) {
          runner.rerollUsed = true;
          const nextRoll = rollD6(fg, ctx);
          const oldRoll = fg.turnCtx.rawRoll;
          fg.turnCtx.rawRoll = nextRoll;
          fg.turnCtx.roll = nextRoll;
          fg.turnCtx.rerolled = true;
          fg.lastDice = {
            runnerId: runner.id,
            runnerName: RACER_MAP[runner.racerId]?.name || runner.racerId,
            ownerName: runner.ownerName,
            value: nextRoll,
            rawValue: nextRoll,
            rerolled: true,
            ts: Date.now()
          };
          ctx.emitRoom('fg_dice', fg.lastDice);
          emitEvent(room, ctx, {
            kind: 'ability',
            racerId: runner.racerId,
            abilityId: 'lucky_star',
            runnerId: runner.id,
            title: `🍀 ${getRunnerLabel(runner)}`,
            desc: `幸运重掷！${oldRoll} 点 → 改掷出 ${nextRoll} 点！`,
            tone: 'gold'
          });
          ctx.addLog(`🍀 ${getRunnerLabel(runner)} 触发【幸运儿】重掷：${oldRoll} → ${nextRoll} 点！`, 'highlight');
        }
        break;
      }

      case 'portal_pick': {
        const dest = Number(finalChoice);
        if (Number.isFinite(dest) && dest >= 0 && dest < TRACK_LENGTH) {
          const from = runner.pos;
          runner.pos = dest;
          emitEvent(room, ctx, {
            kind: 'ability',
            anim: 'teleport',
            fromPos: from,
            toPos: dest,
            racerId: runner.racerId,
            abilityId: 'portal_cat',
            runnerId: runner.id,
            title: `🌀 ${getRunnerLabel(runner)}`,
            desc: `任意门开启！从第 ${from} 格传送至第 ${dest} 格！`,
            tone: 'gold'
          });
          ctx.addLog(`🌀 ${getRunnerLabel(runner)} 触发【传送门】，传送至第 ${dest} 格！`, 'highlight');
        }
        break;
      }

      case 'magnet_pick': {
        if (finalChoice !== 'skip') {
          const target = getRunner(fg, finalChoice);
          if (target && !target.finished && target.pos > runner.pos && target.pos <= runner.pos + 3) {
            const oldPos = target.pos;
            target.pos = Math.max(0, runner.pos - 1);
            emitEvent(room, ctx, {
              kind: 'ability',
              anim: 'move',
              targetRunnerId: target.id,
              fromPos: oldPos,
              toPos: target.pos,
              racerId: runner.racerId,
              abilityId: 'magnet_monster',
              runnerId: runner.id,
              title: `🧲 ${getRunnerLabel(runner)}`,
              desc: `把 ${getRunnerLabel(target)} 从第 ${oldPos} 格拉到第 ${target.pos} 格！`,
              tone: 'warn'
            });
            ctx.addLog(`🧲 ${getRunnerLabel(runner)} 将 ${getRunnerLabel(target)} 拉回至第 ${target.pos} 格！`, 'warn');
            triggerCactusPalIfApplicable(room, target, ctx);
          }
        }
        break;
      }

      case 'exchange_pick': {
        if (finalChoice === 'swap') {
          const others = fg.runners.filter((t) => t.id !== runner.id && !t.finished);
          if (others.length > 0) {
            const target = others[Math.floor(ctx.rng() * others.length)];
            const aPos = runner.pos;
            const bPos = target.pos;
            runner.pos = bPos;
            target.pos = aPos;
            emitEvent(room, ctx, {
              kind: 'ability',
              anim: 'swap',
              targetRunnerId: target.id,
              fromPos: aPos,
              toPos: bPos,
              racerId: runner.racerId,
              abilityId: 'exchange_student',
              runnerId: runner.id,
              title: `🎒 ${getRunnerLabel(runner)}`,
              desc: `与 ${getRunnerLabel(target)} 互换位置！（${aPos} ⇄ ${bPos}）`,
              tone: 'gold'
            });
            ctx.addLog(
              `🎒 ${getRunnerLabel(runner)} 触发【交换生】，与 ${getRunnerLabel(target)} 互换位置（${aPos} ⇄ ${bPos}）！`,
              'highlight'
            );
          }
        }
        break;
      }

      default:
        break;
    }
  }

  if (isAuto) {
    ctx.addLog(`⏱️ 交互超时，已按默认选项继续。`, 'warn');
  }

  drainQueue(room, ctx);
}

// ==================== PHASE 3: RACE TURN LOOP ====================

function beginRunnerTurn(room, ctx) {
  const fg = room.fg;
  clearPhaseAndPromptTimers(room);

  if (fg.finishOrder.length >= 2) {
    concludeRace(room, ctx);
    return;
  }

  // Ensure currentRunnerIdx points to an unfinished runner
  const len = fg.runners.length;
  let found = -1;
  for (let i = 0; i < len; i++) {
    const idx = (fg.currentRunnerIdx + i) % len;
    if (!fg.runners[idx].finished) {
      found = idx;
      break;
    }
  }
  if (found === -1) {
    concludeRace(room, ctx);
    return;
  }
  fg.currentRunnerIdx = found;
  const runner = fg.runners[found];
  fg.turnCtx = {
    runnerId: runner.id,
    rawRoll: null,
    roll: null,
    gamblerGuess: null,
    rerolled: false
  };

  // Tripped check: skip next move!
  if (runner.tripped) {
    runner.tripped = false;
    runner.justRecoveredFromTrip = true;
    emitEvent(room, ctx, {
      kind: 'trip',
      racerId: runner.racerId,
      runnerId: runner.id,
      title: `💫 ${getRunnerLabel(runner)} 绊倒爬起`,
      desc: '因处于绊倒状态，跳过本次移动！',
      tone: 'warn'
    });
    ctx.addLog(`💫 ${getRunnerLabel(runner)} 处于绊倒状态，跳过本回合移动`, 'warn');
    finishRunnerTurn(room, ctx);
    return;
  }

  // TURN_START abilities
  if (abilitiesOn(room) && runner.effectiveAbility === 'gambler') {
    fg.pendingQueue = [{ kind: 'turn_gambler', runnerId: runner.id }];
    fg.afterQueueStep = 'prompt_roll';
    drainQueue(room, ctx);
    return;
  }

  enterRollWait(room, ctx);
}

function enterRollWait(room, ctx) {
  const fg = room.fg;
  const runner = fg.runners[fg.currentRunnerIdx];
  room.phase = 'RACE_TURN';
  setPhaseTimer(room, ctx, getPromptTimeout(room, ctx), () => {
    if (room.phase !== 'RACE_TURN') return;
    if (fg.runners[fg.currentRunnerIdx]?.id !== runner.id) return;
    performRoll(room, runner.ownerId, ctx, true);
  });
}

function performRoll(room, playerId, ctx, isAuto = false) {
  const fg = room.fg;
  if (room.phase !== 'RACE_TURN') {
    throw new Error('当前不是掷骰阶段');
  }
  const runner = fg.runners[fg.currentRunnerIdx];
  if (!runner || runner.ownerId !== playerId) {
    throw new Error('还没轮到你的选手掷骰');
  }
  clearPhaseAndPromptTimers(room);

  const rawRoll = rollD6(fg, ctx);
  fg.turnCtx.rawRoll = rawRoll;
  fg.turnCtx.roll = rawRoll;
  fg.lastDice = {
    runnerId: runner.id,
    runnerName: RACER_MAP[runner.racerId]?.name || runner.racerId,
    ownerName: runner.ownerName,
    value: rawRoll,
    rawValue: rawRoll,
    rerolled: false,
    ts: Date.now()
  };
  ctx.emitRoom('fg_dice', fg.lastDice);
  emitEvent(room, ctx, {
    kind: 'dice',
    racerId: runner.racerId,
    runnerId: runner.id,
    value: rawRoll,
    title: `🎲 ${getRunnerLabel(runner)} 掷出 ${rawRoll} 点`,
    desc: isAuto ? '超时自动掷骰' : '准备向前冲刺！',
    tone: 'info'
  });
  ctx.addLog(`🎲 ${getRunnerLabel(runner)} ${isAuto ? '（超时自动）' : ''}掷出了 ${rawRoll} 点`, 'turn');

  if (abilitiesOn(room) && runner.effectiveAbility === 'lucky_star' && !runner.rerollUsed) {
    fg.pendingQueue = [{ kind: 'after_roll_lucky_star', runnerId: runner.id }];
    fg.afterQueueStep = 'resolve_after_roll';
    drainQueue(room, ctx);
    ctx.broadcast();
    return;
  }

  resolveAfterRoll(room, ctx);
  ctx.broadcast();
}

function resolveAfterRoll(room, ctx) {
  const fg = room.fg;
  const runner = fg.runners[fg.currentRunnerIdx];
  if (!runner || runner.finished) {
    finishRunnerTurn(room, ctx);
    return;
  }

  const abOn = abilitiesOn(room);

  // Jinx crow (-2 min 1)
  if (runner.jinxed) {
    runner.jinxed = false;
    const before = fg.turnCtx.roll;
    fg.turnCtx.roll = Math.max(1, before - 2);
    emitEvent(room, ctx, {
      kind: 'ability',
      racerId: 'jinx_crow',
      abilityId: 'jinx_crow',
      runnerId: runner.id,
      title: `🐦 乌鸦嘴应验！`,
      desc: `${getRunnerLabel(runner)} 点数 ${before} → ${fg.turnCtx.roll}！`,
      tone: 'warn'
    });
    ctx.addLog(`🐦 乌鸦嘴生效！${getRunnerLabel(runner)} 点数 ${before} → ${fg.turnCtx.roll}`, 'warn');
  }

  const roll = fg.turnCtx.roll;

  // OTHER_TURN: cheerleader (when any OTHER runner rolls 6)
  if (abOn && roll === 6) {
    for (const other of getRunnersInPriorityOrder(fg, fg.currentRunnerIdx)) {
      if (other.id !== runner.id && !other.finished && other.effectiveAbility === 'cheerleader') {
        addScore(room, other.ownerId, 1);
        emitEvent(room, ctx, {
          kind: 'ability',
          racerId: other.racerId,
          abilityId: 'cheerleader',
          runnerId: other.id,
          title: `📣 ${getRunnerLabel(other)}`,
          desc: '有人掷出 6！啦啦队欢呼 +1 分！',
          tone: 'good'
        });
        ctx.addLog(`📣 ${getRunnerLabel(other)} 触发【啦啦队】，+1 分！`, 'info');
      }
    }
  }

  // AFTER_ROLL: snail_express
  if (abOn && runner.effectiveAbility === 'snail_express' && (roll === 1 || roll === 2)) {
    addScore(room, runner.ownerId, 1);
    emitEvent(room, ctx, {
      kind: 'ability',
      racerId: runner.racerId,
      abilityId: 'snail_express',
      runnerId: runner.id,
      title: `🐌 ${getRunnerLabel(runner)}`,
      desc: `慢工出细活（掷出 ${roll}），+1 分！`,
      tone: 'good'
    });
    ctx.addLog(`🐌 ${getRunnerLabel(runner)} 触发【快递蜗牛】，+1 分！`, 'info');
  }

  // AFTER_ROLL: sisyphus rolls 6 -> back to 0 and -1 score
  if (abOn && runner.effectiveAbility === 'sisyphus' && roll === 6) {
    const oldPos = runner.pos;
    runner.pos = 0;
    addScore(room, runner.ownerId, -1);
    emitEvent(room, ctx, {
      kind: 'ability',
      anim: 'move',
      fromPos: oldPos,
      toPos: 0,
      racerId: runner.racerId,
      abilityId: 'sisyphus',
      runnerId: runner.id,
      title: `🪨 ${getRunnerLabel(runner)} 巨石滚落！`,
      desc: `掷出 6！从第 ${oldPos} 格滚回起点 0 格，并扣 1 分！`,
      tone: 'danger'
    });
    ctx.addLog(`🪨 ${getRunnerLabel(runner)} 掷出 6，滚回起点并 -1 分！`, 'danger');
    finishRunnerTurn(room, ctx);
    return;
  }

  // BEFORE_MOVE: calculate steps
  let steps = roll;
  const ab = runner.effectiveAbility;
  const mods = [];

  if (abOn) {
    if (ab === 'unlucky_egg' && roll === 1) {
      steps = 6;
      mods.push('倒霉蛋(1→6)');
    }
    if (ab === 'spring_shoes' && roll % 2 === 0) {
      steps += 2;
      mods.push('弹簧鞋(+2)');
    }
    if (ab === 'pogo_frog' && roll === 4) {
      steps += 1;
      mods.push('蹦蹦蛙(+1)');
    }
    if (ab === 'bubble_crab' && roll === 3) {
      steps += 1;
      mods.push('泡泡蟹(+1)');
    }
    if (ab === 'disco_owl' && roll % 2 === 1) {
      steps += 1;
      mods.push('迪斯科猫头鹰(+1)');
    }
    if (ab === 'gambler' && fg.turnCtx.gamblerGuess) {
      const hit = (roll % 2 === 1 && fg.turnCtx.gamblerGuess === 'odd') ||
        (roll % 2 === 0 && fg.turnCtx.gamblerGuess === 'even');
      if (hit) {
        steps += 2;
        mods.push('赌徒猜中(+2)');
      } else {
        steps = Math.max(1, steps - 1);
        mods.push('赌徒猜错(-1)');
      }
    }
    if (ab === 'grandpa_turtle') {
      steps = 3;
      mods.length = 0;
      mods.push('乌龟爷爷(固定3)');
    }
    if (ab === 'swift_rabbit') {
      steps += 1;
      mods.push('疾风兔(+1)');
    }
    if (ab === 'benchwarmer' && runner.satOutLastRace) {
      steps += 2;
      mods.push('替补(+2)');
    }
    if (ab === 'sleepy_bear' && runner.justRecoveredFromTrip) {
      steps += 3;
      mods.push('瞌睡熊睡醒(+3)');
    }
    if (ab === 'rubber_band') {
      const leader = getLeaderUnfinishedPos(fg);
      const bonus = Math.min(4, Math.floor(Math.max(0, leader - runner.pos) / 4));
      if (bonus > 0) {
        steps += bonus;
        mods.push(`橡皮筋(+${bonus})`);
      }
    }
    if (ab === 'wind_kite') {
      const minPos = getMinUnfinishedPos(fg);
      if (runner.pos === minPos) {
        steps += 2;
        mods.push('纸鸢小子(+2)');
      }
    }
    if (
      runner.pos >= 27 &&
      runner.pos <= 29 &&
      fg.runners.some((o) => o.id !== runner.id && !o.finished && o.effectiveAbility === 'goalkeeper')
    ) {
      steps = Math.max(1, steps - 1);
      mods.push('守门员阻挡(-1)');
    }
  }
  runner.justRecoveredFromTrip = false;

  if (mods.length > 0) {
    emitEvent(room, ctx, {
      kind: 'ability',
      racerId: runner.racerId,
      abilityId: ab,
      runnerId: runner.id,
      title: `⚡ ${getRunnerLabel(runner)} 移动 ${steps} 格`,
      desc: `触发修正：${mods.join(' · ')}`,
      tone: 'good'
    });
    ctx.addLog(`⚡ ${getRunnerLabel(runner)} 移动修正：${mods.join('，')} → 共前进 ${steps} 格`, 'info');
  }

  // Execute movement
  const oldPos = runner.pos;
  let newPos = oldPos + steps;

  // Passing triggers (clockwise priority starting at currentRunnerIdx)
  if (abOn) {
    for (const other of getRunnersInPriorityOrder(fg, fg.currentRunnerIdx)) {
      if (other.id === runner.id || other.finished) continue;
      // Banana peel: other runner sits at a tile strictly after oldPos and <= newPos
      if (other.effectiveAbility === 'banana_peel' && other.pos > oldPos && other.pos <= newPos) {
        if (!runner.tripped) {
          runner.tripped = true;
          emitEvent(room, ctx, {
            kind: 'ability',
            anim: 'trip',
            targetRunnerId: runner.id,
            racerId: other.racerId,
            abilityId: 'banana_peel',
            runnerId: other.id,
            title: `🍌 踩到香蕉皮！`,
            desc: `${getRunnerLabel(runner)} 经过 ${getRunnerLabel(other)}，滑倒绊倒！`,
            tone: 'warn'
          });
          ctx.addLog(`🍌 ${getRunnerLabel(runner)} 经过【香蕉皮】${getRunnerLabel(other)}，被绊倒！`, 'warn');
        }
      }
      // Giant baby: strictly overtaken (other.pos >= oldPos && other.pos < newPos, ignoring both on 0)
      if (
        other.effectiveAbility === 'giant_baby' &&
        other.pos >= oldPos &&
        other.pos < newPos &&
        !(oldPos === 0 && other.pos === 0)
      ) {
        newPos = Math.max(0, newPos - 1);
        emitEvent(room, ctx, {
          kind: 'ability',
          racerId: other.racerId,
          abilityId: 'giant_baby',
          runnerId: other.id,
          title: `👶 巨婴哭闹！`,
          desc: `${getRunnerLabel(runner)} 超过 ${getRunnerLabel(other)}，被哭声震退 1 格！`,
          tone: 'warn'
        });
        ctx.addLog(`👶 ${getRunnerLabel(other)} 触发【巨婴】，令 ${getRunnerLabel(runner)} 后退 1 格！`, 'warn');
      }
    }
  }

  runner.pos = Math.min(TRACK_LENGTH, newPos);
  emitEvent(room, ctx, {
    kind: 'move',
    anim: 'move',
    runnerId: runner.id,
    racerId: runner.racerId,
    fromPos: oldPos,
    toPos: runner.pos,
    steps: Math.max(0, runner.pos - oldPos)
  });

  // Confetti bee: first time crossing tile 15
  if (abOn && ab === 'confetti_bee' && oldPos < 15 && runner.pos >= 15 && !runner.crossedHalf) {
    runner.crossedHalf = true;
    addScore(room, runner.ownerId, 1);
    emitEvent(room, ctx, {
      kind: 'ability',
      racerId: runner.racerId,
      abilityId: 'confetti_bee',
      runnerId: runner.id,
      title: `🎉 ${getRunnerLabel(runner)}`,
      desc: '首次越过半程（第 15 格），礼花庆祝 +1 分！',
      tone: 'good'
    });
    ctx.addLog(`🎉 ${getRunnerLabel(runner)} 触发【礼花蜂】，+1 分！`, 'info');
  }

  // Check finish line
  if (runner.pos >= TRACK_LENGTH) {
    runner.finished = true;
    fg.finishOrder.push(runner.id);
    runner.finishRank = fg.finishOrder.length;
    const medals = RACE_MEDAL_POINTS[fg.raceIndex];

    if (runner.finishRank === 1) {
      addScore(room, runner.ownerId, medals.gold);
      fg.goldCounts.set(runner.ownerId, (fg.goldCounts.get(runner.ownerId) || 0) + 1);
      fg.lastGoldRacerId = runner.effectiveAbility;
      fg.lastGoldRacerName = getAbilityName(runner.effectiveAbility);
      emitEvent(room, ctx, {
        kind: 'finish',
        racerId: runner.racerId,
        runnerId: runner.id,
        rank: 1,
        title: `🥇 ${getRunnerLabel(runner)} 冲线夺金！`,
        desc: `获得本场金牌 +${medals.gold} 分！`,
        tone: 'gold'
      });
      ctx.addLog(`🥇 ${getRunnerLabel(runner)} 率先冲线，获得金牌 +${medals.gold} 分！`, 'highlight');
    } else if (runner.finishRank === 2) {
      addScore(room, runner.ownerId, medals.silver);
      fg.silverCounts.set(runner.ownerId, (fg.silverCounts.get(runner.ownerId) || 0) + 1);
      emitEvent(room, ctx, {
        kind: 'finish',
        racerId: runner.racerId,
        runnerId: runner.id,
        rank: 2,
        title: `🥈 ${getRunnerLabel(runner)} 冲线夺银！`,
        desc: `获得本场银牌 +${medals.silver} 分！本场比赛结束！`,
        tone: 'gold'
      });
      ctx.addLog(`🥈 ${getRunnerLabel(runner)} 第二冲线，获得银牌 +${medals.silver} 分！`, 'highlight');
      concludeRace(room, ctx);
      return;
    }
    finishRunnerTurn(room, ctx);
    return;
  }

  // ON_LAND: roadblock (others cannot stop on roadblock's tile)
  if (abOn && runner.pos > 0) {
    const blocker = fg.runners.find(
      (o) => o.id !== runner.id && !o.finished && o.effectiveAbility === 'roadblock' && o.pos === runner.pos
    );
    if (blocker) {
      const beforeBounce = runner.pos;
      runner.pos = Math.max(0, runner.pos - 1);
      emitEvent(room, ctx, {
        kind: 'ability',
        anim: 'move',
        targetRunnerId: runner.id,
        fromPos: beforeBounce,
        toPos: runner.pos,
        racerId: blocker.racerId,
        abilityId: 'roadblock',
        runnerId: blocker.id,
        title: `🚧 撞上路障！`,
        desc: `${getRunnerLabel(blocker)} 挡住去路，${getRunnerLabel(runner)} 弹回第 ${runner.pos} 格！`,
        tone: 'warn'
      });
      ctx.addLog(`🚧 ${getRunnerLabel(runner)} 撞上【路障】${getRunnerLabel(blocker)}，弹回 1 格！`, 'warn');
    }
  }

  // ON_LAND: bulldozer (push all other unfinished runners on same tile back 2)
  if (abOn && ab === 'bulldozer' && runner.pos > 0) {
    const victims = fg.runners.filter((o) => o.id !== runner.id && !o.finished && o.pos === runner.pos);
    if (victims.length > 0) {
      const names = [];
      for (const v of victims) {
        v.pos = Math.max(0, v.pos - 2);
        names.push(getRunnerLabel(v));
        triggerCactusPalIfApplicable(room, v, ctx);
      }
      emitEvent(room, ctx, {
        kind: 'ability',
        racerId: runner.racerId,
        abilityId: 'bulldozer',
        runnerId: runner.id,
        title: `🚜 ${getRunnerLabel(runner)} 推土横扫！`,
        desc: `将 ${names.join('、')} 全部推退 2 格！`,
        tone: 'warn'
      });
      ctx.addLog(`🚜 ${getRunnerLabel(runner)} 触发【推土机】，推退 ${names.join('、')} 2 格！`, 'warn');
    }
  }

  // ON_LAND: Wild track special tiles (active even if abilities disabled!)
  fg.pendingQueue = [];
  if (fg.track.stars.includes(runner.pos)) {
    addScore(room, runner.ownerId, 1);
    emitEvent(room, ctx, {
      kind: 'tile',
      anim: 'star',
      tilePos: runner.pos,
      scoreDelta: 1,
      racerId: runner.racerId,
      runnerId: runner.id,
      title: `⭐ 踩中星格！`,
      desc: `${getRunnerLabel(runner)} 获得 +1 分！`,
      tone: 'good'
    });
    ctx.addLog(`⭐ ${getRunnerLabel(runner)} 到达星格（第 ${runner.pos} 格），+1 分！`, 'info');
    if (abOn && ab === 'scavenger') {
      addScore(room, runner.ownerId, 1);
      emitEvent(room, ctx, {
        kind: 'ability',
        anim: 'star',
        tilePos: runner.pos,
        scoreDelta: 1,
        racerId: runner.racerId,
        abilityId: 'scavenger',
        runnerId: runner.id,
        title: `🧲 ${getRunnerLabel(runner)}`,
        desc: '拾荒者额外再捡 +1 分！',
        tone: 'good'
      });
      ctx.addLog(`🎒 ${getRunnerLabel(runner)} 触发【拾荒者】，额外 +1 分！`, 'info');
    }
  } else if (fg.track.trips.includes(runner.pos)) {
    if (abOn && ab === 'iron_dwarf') {
      const beforeBack = runner.pos;
      runner.pos = Math.max(0, runner.pos - 1);
      emitEvent(room, ctx, {
        kind: 'ability',
        anim: 'move',
        fromPos: beforeBack,
        toPos: runner.pos,
        racerId: runner.racerId,
        abilityId: 'iron_dwarf',
        runnerId: runner.id,
        title: `🥾 ${getRunnerLabel(runner)}`,
        desc: '铁靴防滑！免疫绊倒，仅后退 1 格！',
        tone: 'info'
      });
      ctx.addLog(`🥾 ${getRunnerLabel(runner)} 触发【铁靴矮人】，免疫绊倒格，后退 1 格！`, 'info');
    } else {
      runner.tripped = true;
      emitEvent(room, ctx, {
        kind: 'tile',
        anim: 'trip',
        targetRunnerId: runner.id,
        racerId: runner.racerId,
        runnerId: runner.id,
        title: `💥 踩中绊倒格！`,
        desc: `${getRunnerLabel(runner)} 跳过下一次移动！`,
        tone: 'warn'
      });
      ctx.addLog(`💥 ${getRunnerLabel(runner)} 踩中绊倒格（第 ${runner.pos} 格），下次跳过移动！`, 'warn');
    }
  } else {
    const arrow = fg.track.arrows.find((a) => a.from === runner.pos);
    if (arrow) {
      if (abOn && ab === 'portal_cat') {
        fg.pendingQueue.push({ kind: 'land_portal_cat', runnerId: runner.id, data: { defaultTo: arrow.to } });
      } else {
        const from = runner.pos;
        runner.pos = arrow.to;
        const dir = arrow.to > from ? '飞跃前进' : '反向折返';
        emitEvent(room, ctx, {
          kind: 'tile',
          anim: 'teleport',
          fromPos: from,
          toPos: arrow.to,
          racerId: runner.racerId,
          runnerId: runner.id,
          title: `🔀 踩中箭头格！`,
          desc: `${getRunnerLabel(runner)} ${dir}：第 ${from} 格 → 第 ${arrow.to} 格！`,
          tone: arrow.to > from ? 'gold' : 'warn'
        });
        ctx.addLog(`🔀 ${getRunnerLabel(runner)} 触发箭头格：${from} → ${arrow.to} 格！`, 'info');
      }
    }
  }

  if (fg.pendingQueue.length > 0) {
    fg.afterQueueStep = 'after_land';
    drainQueue(room, ctx);
    return;
  }

  enqueueAfterMove(room, ctx);
}

function enqueueAfterMove(room, ctx) {
  const fg = room.fg;
  const runner = fg.runners[fg.currentRunnerIdx];
  if (!runner || runner.finished || !abilitiesOn(room)) {
    finishRunnerTurn(room, ctx);
    return;
  }

  fg.pendingQueue = [];
  if (runner.effectiveAbility === 'magnet_monster') {
    fg.pendingQueue.push({ kind: 'after_magnet_monster', runnerId: runner.id });
  }
  if (runner.effectiveAbility === 'exchange_student') {
    fg.pendingQueue.push({ kind: 'after_exchange_student', runnerId: runner.id });
  }

  if (fg.pendingQueue.length > 0) {
    fg.afterQueueStep = 'end_turn';
    drainQueue(room, ctx);
    return;
  }
  finishRunnerTurn(room, ctx);
}

function finishRunnerTurn(room, ctx) {
  const fg = room.fg;
  if (fg.finishOrder.length >= 2) {
    concludeRace(room, ctx);
    return;
  }

  const mover = fg.runners[fg.currentRunnerIdx];

  // OTHER_TURN: shadow (trails 1 behind current leader, cap 29)
  if (abilitiesOn(room) && mover) {
    const leaderPos = getLeaderUnfinishedPos(fg);
    if (leaderPos > 0) {
      const targetPos = Math.min(TRACK_LENGTH - 1, leaderPos - 1);
      for (const other of getRunnersInPriorityOrder(fg, fg.currentRunnerIdx)) {
        if (other.id !== mover.id && !other.finished && other.effectiveAbility === 'shadow') {
          if (other.pos < targetPos) {
            const oldPos = other.pos;
            other.pos = targetPos;
            emitEvent(room, ctx, {
              kind: 'ability',
              racerId: other.racerId,
              abilityId: 'shadow',
              runnerId: other.id,
              title: `👤 ${getRunnerLabel(other)} 暗影潜行`,
              desc: `从第 ${oldPos} 格悄然跟到第一名身后（第 ${targetPos} 格）！`,
              tone: 'info'
            });
            ctx.addLog(`👤 ${getRunnerLabel(other)} 触发【影子】，潜行至第 ${targetPos} 格！`, 'info');
          }
        }
      }
    }
  }

  // Advance to next unfinished runner
  fg.currentRunnerIdx = (fg.currentRunnerIdx + 1) % Math.max(1, fg.runners.length);
  beginRunnerTurn(room, ctx);
}

// ==================== PHASE 4: RACE RESULT & CHAMPIONSHIP ====================

function concludeRace(room, ctx) {
  const fg = room.fg;
  clearPhaseAndPromptTimers(room);
  fg.activePrompt = null;
  fg.pendingQueue = [];
  fg.afterQueueStep = null;

  const medals = RACE_MEDAL_POINTS[fg.raceIndex];
  const goldRunner = getRunner(fg, fg.finishOrder[0]);
  const silverRunner = getRunner(fg, fg.finishOrder[1]);
  const bonusNotes = [];
  const oracleReveals = [];

  // ON_FINISH abilities
  if (abilitiesOn(room)) {
    for (const r of fg.runners) {
      if (fg.oraclePredictions.has(r.id)) {
        const predId = fg.oraclePredictions.get(r.id);
        const predRunner = getRunner(fg, predId);
        const hit = Boolean(goldRunner && predId === goldRunner.id);
        oracleReveals.push({
          oracleLabel: getRunnerLabel(r),
          predictedLabel: predRunner ? getRunnerLabel(predRunner) : '未知',
          hit
        });
        if (hit) {
          addScore(room, r.ownerId, medals.silver);
          bonusNotes.push(`🔮 ${getRunnerLabel(r)} 预言冠军命中！+${medals.silver} 分`);
          ctx.addLog(`🔮 ${getRunnerLabel(r)} 预言命中冠军【${getRunnerLabel(goldRunner)}】，额外 +${medals.silver} 分！`, 'highlight');
        } else {
          ctx.addLog(`🔮 ${getRunnerLabel(r)} 预言了 ${predRunner ? getRunnerLabel(predRunner) : '未知'}，遗憾落空`, 'info');
        }
      }
      if (r.effectiveAbility === 'mirror_fox' && r.finishRank === 2) {
        addScore(room, r.ownerId, 1);
        bonusNotes.push(`🦊 ${getRunnerLabel(r)} 银牌偷分 +1`);
        ctx.addLog(`🦊 ${getRunnerLabel(r)} 触发【镜面狐】，+1 分！`, 'info');
      }
      if (r.effectiveAbility === 'gold_piggy' && !r.finishRank) {
        addScore(room, r.ownerId, 1);
        bonusNotes.push(`🐷 ${getRunnerLabel(r)} 未获奖牌安慰 +1`);
        ctx.addLog(`🐷 ${getRunnerLabel(r)} 触发【存钱猪】，+1 分！`, 'info');
      }
    }
  }

  // Mark remaining unused roster entries as satOutLastRace = true for next race's benchwarmer
  for (const [, roster] of fg.rosters.entries()) {
    for (const entry of roster) {
      if (!entry.used) {
        entry.satOutLastRace = true;
      }
    }
  }

  const summary = {
    raceNumber: fg.raceIndex + 1,
    totalRaces: TOTAL_RACES,
    trackType: fg.track.type,
    trackName: fg.track.name,
    goldPoints: medals.gold,
    silverPoints: medals.silver,
    gold: goldRunner
      ? {
          runnerId: goldRunner.id,
          racerId: goldRunner.racerId,
          racerName: RACER_MAP[goldRunner.racerId]?.name || goldRunner.racerId,
          ownerId: goldRunner.ownerId,
          ownerName: goldRunner.ownerName,
          ownerAvatar: goldRunner.ownerAvatar
        }
      : null,
    silver: silverRunner
      ? {
          runnerId: silverRunner.id,
          racerId: silverRunner.racerId,
          racerName: RACER_MAP[silverRunner.racerId]?.name || silverRunner.racerId,
          ownerId: silverRunner.ownerId,
          ownerName: silverRunner.ownerName,
          ownerAvatar: silverRunner.ownerAvatar
        }
      : null,
    bonusNotes,
    oracleReveals,
    isFinalRace: fg.raceIndex + 1 >= TOTAL_RACES
  };

  fg.lastRaceSummary = summary;
  fg.raceHistory.push(summary);
  room.phase = 'RACE_RESULT';
  ctx.emitRoom('fg_race_end', summary);

  setPhaseTimer(room, ctx, RACE_RESULT_TIMEOUT_MS, () => {
    if (room.phase !== 'RACE_RESULT') return;
    advanceAfterRaceResult(room, ctx);
  });
}

function getStandings(room) {
  const fg = room.fg;
  return getSeatedPlayers(room)
    .map((p) => ({
      id: p.id,
      nickname: p.nickname,
      avatar: p.avatar,
      isBot: Boolean(p.isBot),
      seatIndex: p.seatIndex,
      score: fg.scores.get(p.id) || 0,
      gold: fg.goldCounts.get(p.id) || 0,
      silver: fg.silverCounts.get(p.id) || 0
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.gold !== a.gold) return b.gold - a.gold;
      if (b.silver !== a.silver) return b.silver - a.silver;
      return a.seatIndex - b.seatIndex;
    });
}

function advanceAfterRaceResult(room, ctx) {
  const fg = room.fg;
  if (room.phase !== 'RACE_RESULT') return;
  clearPhaseAndPromptTimers(room);

  if (fg.raceIndex + 1 >= TOTAL_RACES) {
    const standings = getStandings(room);
    const champ = standings[0];
    ctx.finishGame({
      winnerTeam: 'champion',
      winnerId: champ?.id || null,
      reason: `四场总分 ${champ?.score || 0} 分（🥇${champ?.gold || 0} 🥈${champ?.silver || 0}）夺得总冠军！`,
      logText: `🏆 怪咖运动会落幕！${champ?.avatar || ''} ${champ?.nickname || ''} 以 ${champ?.score || 0} 分荣膺本届总冠军！`
    });
    ctx.broadcastOnly();
    return;
  }

  fg.raceIndex += 1;
  beginLineupPhase(room, ctx);
  ctx.broadcast();
}

// ==================== MODULE EXPORT ====================

export const freakGamesModule = {
  id: 'freak_games',
  name: '怪咖运动会',
  subtitle: '2–6 人蛇形选秀欢乐竞速',
  description: '36 名原创怪咖选手、蛇形选秀、秘密派人与四场平稳/狂野赛道大乱斗，累计总分夺冠！',
  icon: '🏆🏃',
  badge: '2–6 人 · 欢乐竞速',
  minPlayers: 2,
  maxPlayers: 6,
  themeClass: 'theme-freak-games',
  comingSoon: false,
  supportsBots: true,
  supportsDebug: true,
  settingsSchema: [
    {
      key: 'abilitiesEnabled',
      label: '✨ 选手能力',
      options: [
        { value: true, label: '开启（完整欢乐版）' },
        { value: false, label: '关闭（纯骰子竞速）' }
      ]
    },
    {
      key: 'promptTimeoutMs',
      label: '⏱️ 操作限时',
      options: [
        { value: 30000, label: '标准 30 秒' },
        { value: 15000, label: '快速 15 秒' }
      ]
    },
    {
      key: 'fastAnim',
      label: '🎬 跑动动画',
      options: [
        { value: false, label: '标准（逐格跑动）' },
        { value: true, label: '快速模式（跳过跑动）' }
      ]
    }
  ],

  getDefaultSettings(options = {}) {
    return {
      abilitiesEnabled: options.fgAbilitiesEnabled ?? true,
      promptTimeoutMs: options.fgPromptTimeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS,
      fastAnim: false,
      animSpeed: 1
    };
  },

  updateSettings(room, patch = {}) {
    if (patch.abilitiesEnabled !== undefined) {
      room.settings.abilitiesEnabled = Boolean(patch.abilitiesEnabled);
    }
    if (patch.promptTimeoutMs !== undefined) {
      const val = Number(patch.promptTimeoutMs);
      if (val !== 15000 && val !== 30000) {
        throw new Error('仅支持 15 秒或 30 秒限时');
      }
      room.settings.promptTimeoutMs = val;
    }
    if (patch.fastAnim !== undefined) {
      room.settings.fastAnim = Boolean(patch.fastAnim);
    }
    if (patch.animSpeed !== undefined) {
      room.settings.animSpeed = Number(patch.animSpeed) === 2 ? 2 : 1;
    }
    return room.settings;
  },

  initRoom(room) {
    room.fg = createInitialState();
  },

  clearTimers(room) {
    const fg = room.fg;
    if (!fg || !fg.timers) return;
    clearTimer(fg.timers, 'phase');
    clearTimer(fg.timers, 'prompt');
    clearTimer(fg.timers, 'bot');
    fg.phaseTimer = null;
  },

  resetToLobby(room) {
    this.clearTimers(room);
    room.fg = createInitialState();
  },

  startGame(room, ctx) {
    this.clearTimers(room);
    const fg = createInitialState();
    room.fg = fg;

    const seated = getSeatedPlayers(room);
    for (const p of seated) {
      fg.scores.set(p.id, 0);
      fg.goldCounts.set(p.id, 0);
      fg.silverCounts.set(p.id, 0);
      fg.rosters.set(p.id, []);
    }

    const pool = shuffleArray(
      RACERS.map((r) => r.id),
      ctx.rng
    );
    const totalBatches = seated.length === 2 ? 4 : 2;
    fg.draft = {
      pool,
      batchIndex: 0,
      totalBatches,
      batchSize: seated.length * 2,
      revealed: [],
      pickOrder: [],
      pickCursor: 0
    };

    ctx.addLog(
      `🏟️ 《怪咖运动会》第 ${room.roundNumber} 届开幕！${seated.length} 名选手进入蛇形选秀（共 ${totalBatches} 批，每人 ${totalBatches * 2} 名选手）`,
      'highlight'
    );
    startDraftBatch(room, ctx, 0);
  },

  handleAction(room, player, actionName, payload = {}, ctx) {
    if (room.status !== 'playing') {
      throw new Error('当前对局未在进行中');
    }
    if (player.spectator) {
      throw new Error('观战者无法操作');
    }
    const fg = room.fg;
    room.lastActivityAt = Date.now();

    switch (actionName) {
      case 'draft_pick':
        performDraftPick(room, player.id, payload.racerId, ctx, false);
        return { ok: true };

      case 'submit_lineup':
        submitLineup(room, player.id, payload.racerIds, ctx);
        return { ok: true };

      case 'roll_dice':
        performRoll(room, player.id, ctx, false);
        return { ok: true };

      case 'respond_prompt': {
        if (room.phase !== 'ABILITY_PROMPT' || !fg.activePrompt) {
          throw new Error('当前没有待确认的能力弹窗');
        }
        if (fg.activePrompt.playerId !== player.id) {
          throw new Error('该弹窗不属于你');
        }
        resolvePromptChoice(room, fg.activePrompt.id, payload.choice, ctx, false);
        ctx.broadcast();
        return { ok: true };
      }

      case 'next_race': {
        if (room.phase !== 'RACE_RESULT') {
          throw new Error('当前不是赛后结算阶段');
        }
        if (room.hostId !== player.id) {
          throw new Error('请等待房主点击进入下一场');
        }
        advanceAfterRaceResult(room, ctx);
        return { ok: true };
      }

      case 'set_fast_anim': {
        if (room.hostId !== player.id) {
          throw new Error('只有房主可以切换快速模式');
        }
        room.settings.fastAnim = Boolean(payload.enabled);
        ctx.addLog(
          `🎬 房主已${room.settings.fastAnim ? '开启【快速模式】（跳过跑动动画，保留能力播报）' : '关闭【快速模式】（恢复逐格跑动演出）'}`,
          'system'
        );
        ctx.broadcastOnly();
        return { ok: true, fastAnim: room.settings.fastAnim };
      }

      case 'set_anim_speed': {
        if (room.hostId !== player.id) {
          throw new Error('只有房主可以切换电脑演出速度');
        }
        room.settings.animSpeed = Number(payload.speed) === 2 ? 2 : 1;
        ctx.broadcastOnly();
        return { ok: true, animSpeed: room.settings.animSpeed };
      }

      case 'debug_action': {
        if (room.hostId !== player.id) {
          throw new Error('只有房主可以使用调试指令');
        }
        return this.handleDebugAction(room, payload, ctx);
      }

      default:
        throw new Error(`未知操作: ${actionName}`);
    }
  },

  handleDebugAction(room, payload, ctx) {
    const fg = room.fg;
    const cmd = payload.action || payload.cmd;
    switch (cmd) {
      case 'force_roll': {
        const val = Number(payload.value);
        if (!Number.isInteger(val) || val < 1 || val > 6) {
          throw new Error('骰子点数必须为 1–6');
        }
        fg.forcedRolls.push(val);
        ctx.addLog(`🛠️ [调试] 已锁定下一次骰子点数为 ${val}`, 'system');
        ctx.broadcastOnly();
        return { ok: true, value: val };
      }
      case 'set_runner_ability': {
        const runner = getRunner(fg, payload.runnerId);
        if (!runner) throw new Error('找不到目标选手');
        if (!RACER_MAP[payload.abilityId]) throw new Error('未知能力 ID');
        runner.racerId = payload.abilityId;
        runner.effectiveAbility = payload.abilityId;
        runner.copiedFromName = null;
        ctx.broadcastOnly();
        return { ok: true };
      }
      case 'set_runner_pos': {
        const runner = getRunner(fg, payload.runnerId);
        if (!runner) throw new Error('找不到目标选手');
        runner.pos = Math.max(0, Math.min(TRACK_LENGTH - 1, Number(payload.pos) || 0));
        ctx.broadcastOnly();
        return { ok: true };
      }
      case 'set_last_gold': {
        fg.lastGoldRacerId = payload.abilityId || null;
        fg.lastGoldRacerName = payload.abilityId ? getAbilityName(payload.abilityId) : null;
        ctx.broadcastOnly();
        return { ok: true };
      }
      case 'set_sat_out': {
        const runner = getRunner(fg, payload.runnerId);
        if (!runner) throw new Error('找不到目标选手');
        runner.satOutLastRace = Boolean(payload.value);
        ctx.broadcastOnly();
        return { ok: true };
      }
      case 'set_track': {
        fg.track = getTrackDefinition(payload.trackType === 'wild' ? 'wild' : 'calm');
        ctx.broadcastOnly();
        return { ok: true };
      }
      case 'set_current_runner': {
        const idx = fg.runners.findIndex((r) => r.id === payload.runnerId);
        if (idx === -1) throw new Error('找不到目标选手');
        fg.currentRunnerIdx = idx;
        ctx.broadcastOnly();
        return { ok: true };
      }
      case 'auto_finish_draft': {
        while (room.phase === 'DRAFT' && fg.draft) {
          const curId = fg.draft.pickOrder[fg.draft.pickCursor];
          const pick = fg.draft.revealed[0];
          if (!curId || !pick) break;
          performDraftPick(room, curId, pick, ctx, true);
        }
        return { ok: true };
      }
      case 'spread_demo': {
        if (fg.runners.length >= 2) {
          fg.track = getTrackDefinition('wild');
          fg.runners[0].pos = 23;
          fg.runners[1].pos = 14;
          for (let i = 2; i < fg.runners.length; i++) {
            fg.runners[i].pos = Math.min(3, i - 1);
          }
          fg.currentRunnerIdx = 0;
          ctx.broadcastOnly();
        }
        return { ok: true };
      }
      case 'finish_demo': {
        if (fg.runners.length >= 2) {
          fg.runners[0].pos = 28;
          fg.runners[0].finished = false;
          fg.runners[0].finishRank = null;
          fg.runners[1].pos = 27;
          fg.runners[1].finished = false;
          fg.runners[1].finishRank = null;
          fg.finishOrder = [];
          fg.currentRunnerIdx = 0;
          ctx.broadcastOnly();
        }
        return { ok: true };
      }
      default:
        throw new Error(`未知调试指令: ${cmd}`);
    }
  },

  scheduleBotStep(room, ctx) {
    const fg = room.fg;
    if (!fg || room.status !== 'playing') return;
    clearTimer(fg.timers, 'bot');

    const delay = getBotDelay(room, ctx);
    const schedule = (fn) => {
      fg.timers.bot = setTimeout(() => {
        fg.timers.bot = null;
        if (!ctx.isRoomAlive() || room.status !== 'playing') return;
        try {
          fn();
        } catch (_) {}
      }, delay);
    };

    if (room.phase === 'DRAFT' && fg.draft) {
      const curId = fg.draft.pickOrder[fg.draft.pickCursor];
      const cur = room.players.find((p) => p.id === curId);
      if (cur && cur.isBot && fg.draft.revealed.length > 0) {
        schedule(() => {
          const pick = fg.draft.revealed[Math.floor(ctx.rng() * fg.draft.revealed.length)];
          if (pick) performDraftPick(room, cur.id, pick, ctx, false);
        });
      }
      return;
    }

    if (room.phase === 'LINEUP') {
      const pendingBot = getSeatedPlayers(room).find(
        (p) => p.isBot && !fg.lineupSubmissions.has(p.id)
      );
      if (pendingBot) {
        schedule(() => {
          const unused = (fg.rosters.get(pendingBot.id) || []).filter((e) => !e.used);
          const picks = shuffleArray(unused, ctx.rng)
            .slice(0, fg.picksPerRace)
            .map((e) => e.racerId);
          submitLineup(room, pendingBot.id, picks, ctx);
        });
      }
      return;
    }

    if (room.phase === 'RACE_TURN') {
      const runner = fg.runners[fg.currentRunnerIdx];
      const owner = runner ? room.players.find((p) => p.id === runner.ownerId) : null;
      if (owner && owner.isBot) {
        schedule(() => performRoll(room, owner.id, ctx, false));
      }
      return;
    }

    if (room.phase === 'ABILITY_PROMPT' && fg.activePrompt) {
      const owner = room.players.find((p) => p.id === fg.activePrompt.playerId);
      if (owner && owner.isBot) {
        const prompt = fg.activePrompt;
        schedule(() => {
          if (fg.activePrompt?.id !== prompt.id) return;
          const choice = pickBotPromptChoice(room, prompt, ctx);
          resolvePromptChoice(room, prompt.id, choice, ctx, false);
          ctx.broadcast();
        });
      }
    }
  },

  getViewForPlayer(room, playerId) {
    const fg = room.fg || createInitialState();
    const seated = getSeatedPlayers(room);
    const standings = getStandings(room);

    const draftView =
      room.phase === 'DRAFT' && fg.draft
        ? {
            batchIndex: fg.draft.batchIndex,
            totalBatches: fg.draft.totalBatches,
            batchSize: fg.draft.batchSize,
            revealed: fg.draft.revealed.map((id) => RACER_MAP[id]).filter(Boolean),
            pickOrder: fg.draft.pickOrder.map((pid) => {
              const p = seated.find((x) => x.id === pid);
              return { id: pid, nickname: p?.nickname || '', avatar: p?.avatar || '🤖' };
            }),
            pickCursor: fg.draft.pickCursor,
            currentPickerId: fg.draft.pickOrder[fg.draft.pickCursor] || null,
            direction: fg.draft.pickCursor < seated.length ? 'forward' : 'reverse'
          }
        : null;

    const myRoster = (fg.rosters.get(playerId) || []).map((e) => ({
      ...e,
      ...(RACER_MAP[e.racerId] || {})
    }));

    const rosterCounts = {};
    for (const p of seated) {
      const r = fg.rosters.get(p.id) || [];
      rosterCounts[p.id] = { total: r.length, unused: r.filter((e) => !e.used).length };
    }

    // Active runner ranking (finished first by rank, then pos desc, then seat order)
    const rankings = fg.runners
      .map((r, idx) => ({ id: r.id, idx, finished: r.finished, finishRank: r.finishRank, pos: r.pos }))
      .sort((a, b) => {
        if (a.finished && b.finished) return a.finishRank - b.finishRank;
        if (a.finished) return -1;
        if (b.finished) return 1;
        if (b.pos !== a.pos) return b.pos - a.pos;
        return a.idx - b.idx;
      })
      .map((x) => x.id);

    const runnersView = fg.runners.map((r, idx) => {
      const base = RACER_MAP[r.racerId] || {};
      const eff = RACER_MAP[r.effectiveAbility] || base;
      const ownerSeat = seated.find((p) => p.id === r.ownerId)?.seatIndex ?? idx;
      return {
        id: r.id,
        laneIndex: idx,
        ownerSeatIndex: ownerSeat,
        ownerId: r.ownerId,
        ownerName: r.ownerName,
        ownerAvatar: r.ownerAvatar,
        racerId: r.racerId,
        name: base.name || r.racerId,
        category: base.category || 'special',
        rarity: base.rarity || 'common',
        color: base.color || '#d8a94b',
        desc: base.desc || '',
        effectiveAbility: r.effectiveAbility,
        effectiveName: eff.name || r.effectiveAbility,
        effectiveDesc: eff.desc || '',
        copiedFromName: r.copiedFromName,
        pos: r.pos,
        tripped: r.tripped,
        jinxed: r.jinxed,
        rerollUsed: r.rerollUsed,
        satOutLastRace: r.satOutLastRace,
        finished: r.finished,
        finishRank: r.finishRank,
        isCurrent: room.phase === 'RACE_TURN' && idx === fg.currentRunnerIdx,
        liveRank: rankings.indexOf(r.id) + 1
      };
    });

    const myOraclePredictions = {};
    for (const r of fg.runners) {
      if (r.ownerId === playerId && fg.oraclePredictions.has(r.id)) {
        myOraclePredictions[r.id] = fg.oraclePredictions.get(r.id);
      }
    }

    const activePromptView = fg.activePrompt
      ? {
          id: fg.activePrompt.id,
          playerId: fg.activePrompt.playerId,
          isMine: fg.activePrompt.playerId === playerId,
          playerName: room.players.find((p) => p.id === fg.activePrompt.playerId)?.nickname || '',
          runnerId: fg.activePrompt.runnerId,
          abilityId: fg.activePrompt.abilityId,
          kind: fg.activePrompt.kind,
          title: fg.activePrompt.title,
          desc: fg.activePrompt.desc,
          options: fg.activePrompt.playerId === playerId ? fg.activePrompt.options : [],
          expiresAt: fg.activePrompt.expiresAt,
          durationMs: fg.activePrompt.durationMs
        }
      : null;

    return {
      serverNow: Date.now(),
      freakGames: {
        raceIndex: fg.raceIndex,
        raceNumber: fg.raceIndex + 1,
        totalRaces: TOTAL_RACES,
        track: fg.track,
        medals: RACE_MEDAL_POINTS[fg.raceIndex] || RACE_MEDAL_POINTS[0],
        allMedalPoints: RACE_MEDAL_POINTS,
        allTrackTypes: RACE_TRACK_TYPES,
        picksPerRace: fg.picksPerRace,
        lastGoldRacerName: fg.lastGoldRacerName,
        draft: draftView,
        myRoster,
        rosterCounts,
        submittedPlayerIds: [...fg.lineupSubmissions.keys()],
        myLineup: fg.lineupSubmissions.get(playerId) || null,
        runners: runnersView,
        currentRunnerId: fg.runners[fg.currentRunnerIdx]?.id || null,
        finishOrder: fg.finishOrder,
        myOraclePredictions,
        activePrompt: activePromptView,
        phaseTimer: fg.phaseTimer,
        lastDice: fg.lastDice,
        lastRaceSummary: fg.lastRaceSummary,
        raceHistory: fg.raceHistory,
        standings,
        forcedRollsCount: fg.forcedRolls.length,
        racersCatalog: RACERS
      }
    };
  }
};

function pickBotPromptChoice(room, prompt, ctx) {
  const fg = room.fg;
  switch (prompt.kind) {
    case 'egg_pick':
    case 'oracle_pick':
      return prompt.options[Math.floor(ctx.rng() * prompt.options.length)]?.value || prompt.defaultChoice;
    case 'jinx_pick':
    case 'magnet_pick':
      return prompt.options[0]?.value || 'skip';
    case 'gambler_guess':
      return ctx.rng() < 0.5 ? 'odd' : 'even';
    case 'lucky_reroll':
      return (fg.turnCtx?.rawRoll || 6) <= 2 ? 'reroll' : 'keep';
    case 'portal_pick': {
      let best = prompt.options[0];
      for (const opt of prompt.options) {
        if (Number(opt.value) > Number(best.value)) best = opt;
      }
      return best?.value || prompt.defaultChoice;
    }
    case 'exchange_pick': {
      const me = getRunner(fg, prompt.runnerId);
      const leader = getLeaderUnfinishedPos(fg);
      return me && leader - me.pos >= 6 ? 'swap' : 'skip';
    }
    default:
      return prompt.defaultChoice;
  }
}
