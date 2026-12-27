import { auctionView, botBid, newAuction, openBidding, recordBid, settleBids } from './auction.js';
import { generateId } from '../../platform/constants.js';
import {
  ELIM_MEDAL_POINTS,
  ELIM_TOTAL_RACES,
  ELIM_TRACK_TYPES,
  ITEMS,
  ITEM_MAP,
  MAX_ITEMS_HAND,
  PROBABILITY_ABILITIES,
  RELAY_HANDOFF_POS,
  RELAY_MEDAL_POINTS,
  RELAY_TOTAL_RACES,
  RELAY_TRACK_TYPES,
  SPECTATOR_BET_AMOUNTS,
  SPECTATOR_START_COINS,
  WEATHERS,
  WEATHER_MAP,
  drawRandomItem,
  pickBotItemDecision
} from './extras.js';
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
const ITEM_PHASE_TIMEOUT_MS = 15000;
const RACE_RESULT_TIMEOUT_MS = 25000;
const NON_COPIABLE_ABILITIES = new Set(['twins', 'mystery_egg', 'oracle', 'shadow_clone', 'cupid']);
const PRE_RACE_PASSIVES = new Set(['sisyphus', 'rocket_duck', 'jinx_crow']);

function getModeConfig(room) {
  const mode = room.settings?.raceMode || 'classic';
  if (mode === 'relay') {
    return {
      mode: 'relay',
      totalRaces: RELAY_TOTAL_RACES,
      trackTypes: RELAY_TRACK_TYPES,
      medalPoints: RELAY_MEDAL_POINTS,
      picksPerRace: 2
    };
  }
  if (mode === 'elimination') {
    return {
      mode: 'elimination',
      totalRaces: ELIM_TOTAL_RACES,
      trackTypes: ELIM_TRACK_TYPES,
      medalPoints: ELIM_MEDAL_POINTS,
      picksPerRace: 1
    };
  }
  return {
    mode: 'classic',
    totalRaces: TOTAL_RACES,
    trackTypes: RACE_TRACK_TYPES,
    medalPoints: RACE_MEDAL_POINTS,
    picksPerRace: 1
  };
}

function createInitialState() {
  return {
    scores: new Map(), // playerId -> number
    goldCounts: new Map(), // playerId -> number
    silverCounts: new Map(), // playerId -> number
    rosters: new Map(), // playerId -> [{ racerId, used, eliminated, satOutLastRace, pickedBatch }]
    itemHands: new Map(), // playerId -> Item[] (max 2, carried across races)
    nextRaceCheerOwners: new Set(), // ownerIds carrying cheer_captain buff to next race
    spectatorWallet: new Map(), // playerId -> { coins, badges }
    spectatorBets: new Map(), // playerId -> { targetPlayerId, amount } (PRIVATE until reveal)
    spectatorBetsRevealed: null, // revealed list after lineup reveal
    auction: null,
    raceIndex: 0,
    track: getTrackDefinition(RACE_TRACK_TYPES[0]),
    weather: null, // { id, name, short, desc, color } | null
    forcedWeatherId: null, // debug
    flowers: [], // [{ id, pos, ownerRunnerId, ownerName }]
    cupidLink: null, // { aId, bId, aName, bName, bonusA, bonusB }
    picksPerRace: 1,
    lineupSubmissions: new Map(), // playerId -> racerId[] (PRIVATE until all submit)
    runners: [],
    currentRunnerIdx: 0,
    cycleStartIdx: 0,
    turnsTakenInCycle: 0,
    finishOrder: [], // runnerId[]
    lastGoldRacerId: null,
    lastGoldRacerName: null,
    oraclePredictions: new Map(), // runnerId -> predictedRunnerId (PRIVATE until RACE_RESULT)
    turnCtx: null, // { runnerId, rawRoll, roll, gamblerChoice, rerolled }
    itemPhase: null, // { id, eligibleOwnerIds: string[], selections: Map, expiresAt, durationMs }
    pendingQueue: [],
    afterQueueStep: null,
    activePrompt: null,
    eliminationPick: null, // { playerId, runnerName, expiresAt, durationMs }
    phaseTimer: null,
    lastDice: null,
    lastRaceSummary: null,
    raceHistory: [],
    eventSeq: 0,
    forcedRolls: [],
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

function weatherOn(room) {
  return room.settings?.weatherEnabled !== false;
}

function itemsOn(room) {
  return room.settings?.itemsEnabled !== false;
}

function spectatorBetOn(room) {
  return room.settings?.spectatorBetEnabled !== false;
}

function runnerAbilityActive(room, runner) {
  return abilitiesOn(room) && runner && !runner.finished && !runner.abilitySilenced;
}

function isImmuneToSlowOrKnockback(room, runner) {
  return runnerAbilityActive(room, runner) && runner.effectiveAbility === 'grandpa_turtle';
}

function getPromptTimeout(room, ctx) {
  return room.settings?.promptTimeoutMs ?? ctx.options?.fgPromptTimeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS;
}

function getItemTimeout(room, ctx) {
  return ctx.options?.fgItemTimeoutMs ?? Math.min(getPromptTimeout(room, ctx), ITEM_PHASE_TIMEOUT_MS);
}

function getBotDelay(room, ctx) {
  const base = ctx.options?.botDelayMs ?? 950;
  if (base < 100) return base;
  if (room.phase === 'RACE_TURN' || room.phase === 'ABILITY_PROMPT' || room.phase === 'ITEM_PHASE') {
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

function ensureWallet(fg, playerId) {
  if (!fg.spectatorWallet.has(playerId)) {
    fg.spectatorWallet.set(playerId, { coins: SPECTATOR_START_COINS, badges: 0 });
  }
  return fg.spectatorWallet.get(playerId);
}

// Auto-trigger Amulet (护身符) whenever a negative effect hits runner
function consumeAmuletIfAvailable(room, runner, sourceLabel, ctx) {
  if (!itemsOn(room) || !runner || runner.finished) return false;
  const fg = room.fg;
  const hand = fg.itemHands.get(runner.ownerId) || [];
  const idx = hand.findIndex((it) => it.id === 'amulet');
  if (idx === -1) return false;
  hand.splice(idx, 1);
  emitEvent(room, ctx, {
    kind: 'item_block',
    itemId: 'amulet',
    itemName: '护身符',
    runnerId: runner.id,
    racerId: runner.racerId,
    targetRunnerId: runner.id,
    title: '护身符自动抵挡！',
    desc: `${getRunnerLabel(runner)} 的【护身符】发出金光，免疫了【${sourceLabel}】！`,
    tone: 'gold'
  });
  ctx.addLog(`护身符触发：${getRunnerLabel(runner)} 免疫了【${sourceLabel}】！`, 'highlight');
  return true;
}

function triggerCactusPalIfApplicable(room, target, ctx) {
  if (!runnerAbilityActive(room, target)) return;
  if (target.effectiveAbility === 'cactus_pal') {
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

// ==================== PHASE 1: SEALED AUCTION ====================

function startBidding(room, ctx) {
  const a = room.fg.auction;
  openBidding(a, ctx.rng);
  room.phase = 'AUCTION';
  const title = a.attempt === 1 ? '密封竞拍' : `第 ${a.attempt - 1} 次补选`;
  ctx.addLog(`🔨 第 ${a.round}/${TOTAL_RACES} 轮${title}，${a.eligible.length} 人出价。`, 'system');
  setPhaseTimer(room, ctx, getPromptTimeout(room, ctx), () => revealBids(room, ctx));
}

function revealBids(room, ctx) {
  const fg = room.fg;
  const a = fg.auction;
  clearTimer(fg.timers, 'bot');
  clearPhaseAndPromptTimers(room);
  room.phase = 'AUCTION_REVEAL';
  const result = settleBids(a, fg.rosters, ctx.rng);
  // Ensure every roster entry has eliminated: false
  for (const roster of fg.rosters.values()) {
    for (const entry of roster) {
      if (entry.eliminated === undefined) entry.eliminated = false;
    }
  }
  ctx.addLog(`🔨 揭晓！${result.bids.length - result.remainingCount} 名选手成交，${result.remainingCount} 人需补选。`, 'highlight');
  emitEvent(room, ctx, { kind: 'auction_reveal', result });

  function advance() {
    if (a.eligible.length || a.round < TOTAL_RACES) {
      startBidding(room, ctx);
    } else {
      fg.auction = null;
      ctx.addLog('✅ 竞拍完成，每人获得 4 名选手。剩余金币作废。', 'highlight');
      beginLineupPhase(room, ctx);
    }
    ctx.broadcast();
  }
  const duration = ctx.options.fgAuctionRevealMs ?? 2200;
  if (duration === 0) return advance();
  setPhaseTimer(room, ctx, duration, advance);
  ctx.broadcastOnly();
}

function submitBid(room, ctx, playerId, payload) {
  const fg = room.fg;
  if (room.phase !== 'AUCTION' || !fg.phaseTimer || Date.now() >= fg.phaseTimer.expiresAt) {
    throw new Error('当前竞拍已截止');
  }
  recordBid(fg.auction, playerId, payload);
  if (fg.auction.bids.size === fg.auction.eligible.length) revealBids(room, ctx);
  else ctx.broadcastOnly();
}

// ==================== PHASE 2: WEATHER, ITEMS DRAW & SECRET LINEUP ====================

function getAvailableRoster(room, playerId) {
  const fg = room.fg;
  const mode = getModeConfig(room).mode;
  const roster = fg.rosters.get(playerId) || [];
  if (mode === 'elimination') {
    return roster.filter((e) => !e.eliminated);
  }
  return roster.filter((e) => !e.used && !e.eliminated);
}

function beginLineupPhase(room, ctx) {
  const fg = room.fg;
  clearPhaseAndPromptTimers(room);
  const cfg = getModeConfig(room);
  const seated = getSeatedPlayers(room);

  fg.picksPerRace = cfg.picksPerRace;
  fg.track = getTrackDefinition(cfg.trackTypes[fg.raceIndex] || 'calm');
  fg.lineupSubmissions = new Map();
  fg.spectatorBets = new Map();
  fg.spectatorBetsRevealed = null;
  fg.runners = [];
  fg.flowers = [];
  fg.cupidLink = null;
  fg.finishOrder = [];
  fg.oraclePredictions = new Map();
  fg.activePrompt = null;
  fg.itemPhase = null;
  fg.eliminationPick = null;
  fg.pendingQueue = [];
  fg.afterQueueStep = null;
  fg.turnCtx = null;
  fg.lastDice = null;
  fg.lastRaceSummary = null;
  fg.turnsTakenInCycle = 0;

  // Flip Weather Event before race starts
  if (weatherOn(room)) {
    if (fg.forcedWeatherId && WEATHER_MAP[fg.forcedWeatherId]) {
      fg.weather = { ...WEATHER_MAP[fg.forcedWeatherId] };
      fg.forcedWeatherId = null;
    } else {
      fg.weather = { ...WEATHERS[Math.floor(ctx.rng() * WEATHERS.length)] };
    }
    emitEvent(room, ctx, {
      kind: 'weather',
      weather: fg.weather,
      raceNumber: fg.raceIndex + 1,
      title: `天气事件 · ${fg.weather.name}`,
      desc: fg.weather.desc,
      tone: fg.weather.id === 'sunny' ? 'info' : 'gold'
    });
  } else {
    fg.weather = null;
  }

  // Draw 1 Item Card per seated player before each race (carry over, max 2)
  if (itemsOn(room)) {
    for (const p of seated) {
      if (!fg.itemHands.has(p.id)) fg.itemHands.set(p.id, []);
      const hand = fg.itemHands.get(p.id);
      if (hand.length < MAX_ITEMS_HAND) {
        hand.push(drawRandomItem(ctx.rng, generateId));
      }
    }
  }

  room.phase = 'LINEUP';
  const medals = cfg.medalPoints[fg.raceIndex] || RACE_MEDAL_POINTS[0];
  const modeTag = cfg.mode === 'relay' ? '【接力赛】' : cfg.mode === 'elimination' ? '【淘汰大奖赛】' : '';
  const weatherLog = fg.weather ? ` · 天气【${fg.weather.name}】` : '';
  ctx.addLog(
    `🏁 第 ${fg.raceIndex + 1}/${cfg.totalRaces} 场${modeTag}【${fg.track.name}】${weatherLog}（金牌 +${medals.gold} / 银牌 +${medals.silver}）开始秘密派人（每人派 ${fg.picksPerRace} 名）！`,
    'system'
  );

  setPhaseTimer(room, ctx, getPromptTimeout(room, ctx), () => {
    if (room.phase !== 'LINEUP') return;
    for (const p of getSeatedPlayers(room)) {
      if (!fg.lineupSubmissions.has(p.id)) {
        const avail = getAvailableRoster(room, p.id);
        const pick = avail.slice(0, fg.picksPerRace).map((e) => e.racerId);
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
  const avail = getAvailableRoster(room, playerId);
  for (const rid of racerIds) {
    if (!avail.some((e) => e.racerId === rid)) {
      throw new Error('只能派出你阵容中当前可用的选手');
    }
  }

  // Keep the log unchanged until reveal. Even anonymous per-pick entries leak timing.
  fg.lineupSubmissions.set(playerId, [...racerIds]);

  if (fg.lineupSubmissions.size >= seated.length) {
    clearPhaseAndPromptTimers(room);
    revealLineupAndStartPreRace(room, ctx);
  }
  ctx.broadcast();
}

function submitSpectatorBet(room, player, payload, ctx) {
  const fg = room.fg;
  if (!spectatorBetOn(room)) {
    throw new Error('本房间未开启观众竞猜');
  }
  const seated = getSeatedPlayers(room);
  const myRunners = fg.runners.filter((r) => r.ownerId === player.id);
  const canBetInLineup = room.phase === 'LINEUP' && (player.spectator || !seated.some((p) => p.id === player.id));
  const canBetFinished =
    (room.phase === 'RACE_TURN' || room.phase === 'ITEM_PHASE' || room.phase === 'ABILITY_PROMPT') &&
    fg.finishOrder.length < 2 &&
    (player.spectator || (myRunners.length > 0 && myRunners.every((r) => r.finished)));

  if (!canBetInLineup && !canBetFinished) {
    throw new Error('仅观战者或本场已完赛/未参赛玩家可参与竞猜');
  }
  if (fg.spectatorBets.has(player.id)) {
    throw new Error('本场已提交竞猜');
  }

  const targetPlayerId = String(payload.targetPlayerId || '');
  const amount = Number(payload.amount);
  if (!SPECTATOR_BET_AMOUNTS.includes(amount)) {
    throw new Error(`请选择有效竞猜面额（${SPECTATOR_BET_AMOUNTS.join('/')}）`);
  }
  const targetSeat = seated.find((p) => p.id === targetPlayerId);
  if (!targetSeat) {
    throw new Error('请选择本场参赛玩家作为竞猜目标');
  }
  const wallet = ensureWallet(fg, player.id);
  if (wallet.coins < amount) {
    throw new Error('纪念币不足，请选择更小面额');
  }

  // Secret submission: NO log, NO leak to other players!
  wallet.coins -= amount;
  fg.spectatorBets.set(player.id, { targetPlayerId, amount });
  ctx.broadcastOnly();
}

function makeRunnerObj(p, rid, entry, partnerRacerId = null, cheerCarry = false) {
  return {
    id: generateId('rn'),
    ownerId: p.id,
    ownerName: p.nickname,
    ownerAvatar: p.avatar,
    racerId: rid,
    effectiveAbility: rid,
    copiedFromName: null,
    pos: 0,
    leg: 1,
    relayPartnerRacerId: partnerRacerId,
    tripped: false,
    tripTurns: 0,
    justRecoveredFromTrip: false,
    jinxed: false,
    rerollUsed: false,
    crossedHalf: false,
    satOutLastRace: Boolean(entry?.satOutLastRace),
    finished: false,
    finishRank: null,
    // New mechanism caps & states
    shadowTriggers: 0,
    shadowBonusUsed: 0,
    postmanTriggers: 0,
    gamblerBonusUsed: 0,
    gamblerZeroStreak: 0,
    gardenerFlowersLeft: 2,
    courierUses: 0,
    goalkeeperBlocks: 0,
    cheerBoostActive: cheerCarry,
    cheerBonusUsed: 0,
    fogUsed: false,
    probAbilityDisabled: false,
    // Item status effects
    bananaHalfNext: false,
    springItemBoost: 0,
    luckyDiceItem: false,
    abilitySilenced: false
  };
}

function revealLineupAndStartPreRace(room, ctx) {
  const fg = room.fg;
  const cfg = getModeConfig(room);
  const seated = getSeatedPlayers(room);
  const runners = [];

  // Reveal spectator bets simultaneously when race starts (no names in log!)
  if (fg.spectatorBets.size > 0) {
    fg.spectatorBetsRevealed = [...fg.spectatorBets.entries()].map(([bettorId, b]) => ({
      bettorId,
      bettorName: room.players.find((p) => p.id === bettorId)?.nickname || '观众',
      targetPlayerId: b.targetPlayerId,
      targetName: seated.find((p) => p.id === b.targetPlayerId)?.nickname || '选手',
      amount: b.amount
    }));
    emitEvent(room, ctx, {
      kind: 'spectator_reveal',
      bets: fg.spectatorBetsRevealed,
      title: '观众竞猜同时揭晓！',
      desc: `共 ${fg.spectatorBetsRevealed.length} 位观众锁定了冠军预测（不影响比赛排名）`,
      tone: 'info'
    });
  }

  for (const p of seated) {
    const picks = fg.lineupSubmissions.get(p.id) || [];
    const firstId = picks[0];
    if (!firstId) continue;
    const roster = fg.rosters.get(p.id) || [];
    const entry1 = roster.find((e) => e.racerId === firstId && !e.eliminated && (cfg.mode === 'elimination' || !e.used));
    if (entry1 && cfg.mode !== 'elimination') entry1.used = true;

    let partnerId = null;
    if (cfg.mode === 'relay' && picks[1]) {
      partnerId = picks[1];
      const entry2 = roster.find((e) => e.racerId === partnerId && !e.used && !e.eliminated);
      if (entry2) entry2.used = true;
    }

    const cheerCarry = fg.nextRaceCheerOwners.has(p.id);
    if (cheerCarry) fg.nextRaceCheerOwners.delete(p.id);
    runners.push(makeRunnerObj(p, firstId, entry1, partnerId, cheerCarry));
  }

  fg.runners = runners;
  fg.currentRunnerIdx = fg.raceIndex % Math.max(1, runners.length);
  fg.cycleStartIdx = fg.currentRunnerIdx;
  fg.turnsTakenInCycle = 0;
  fg.lineupSubmissions = new Map();
  room.phase = 'PRE_RACE';

  const lineupText = runners
    .map((r) => {
      const n1 = RACER_MAP[r.racerId]?.name || r.racerId;
      const n2 = r.relayPartnerRacerId ? `→${RACER_MAP[r.relayPartnerRacerId]?.name || r.relayPartnerRacerId}` : '';
      return `${n1}${n2}(${r.ownerName})`;
    })
    .join('、');
  ctx.addLog(`📣 阵容揭晓！本场参赛：${lineupText}`, 'highlight');
  emitEvent(room, ctx, {
    kind: 'race_start',
    raceNumber: fg.raceIndex + 1,
    trackType: fg.track.type,
    weather: fg.weather,
    raceMode: cfg.mode,
    title: `🏁 第 ${fg.raceIndex + 1} 场 · ${fg.track.name}`,
    desc: `参赛选手：${lineupText}`,
    tone: 'gold'
  });

  if (!abilitiesOn(room)) {
    enterCycleOrTurn(room, ctx);
    return;
  }

  // Enqueue PRE_RACE abilities in priority order
  const ordered = getRunnersInPriorityOrder(fg, fg.currentRunnerIdx);
  fg.pendingQueue = [];
  for (const r of ordered) {
    if (
      r.effectiveAbility === 'twins' ||
      r.effectiveAbility === 'shadow_clone' ||
      r.effectiveAbility === 'sisyphus' ||
      r.effectiveAbility === 'rocket_duck' ||
      r.effectiveAbility === 'mystery_egg' ||
      r.effectiveAbility === 'oracle' ||
      r.effectiveAbility === 'jinx_crow' ||
      r.effectiveAbility === 'cupid'
    ) {
      fg.pendingQueue.push({ kind: `pre_${r.effectiveAbility}`, runnerId: r.id });
    }
  }
  fg.afterQueueStep = 'start_cycle';
  drainQueue(room, ctx);
}

// ==================== SECRET SIMULTANEOUS ITEM PHASE ====================

function getUsableItemOwners(room) {
  const fg = room.fg;
  if (!itemsOn(room)) return [];
  const eligible = [];
  for (const r of fg.runners) {
    if (r.finished) continue;
    const hand = fg.itemHands.get(r.ownerId) || [];
    if (hand.some((it) => !it.passive) && !eligible.includes(r.ownerId)) {
      eligible.push(r.ownerId);
    }
  }
  return eligible;
}

function enterCycleOrTurn(room, ctx) {
  const fg = room.fg;
  if (fg.finishOrder.length >= 2) {
    concludeRace(room, ctx);
    return;
  }
  const eligibleOwners = getUsableItemOwners(room);
  if (eligibleOwners.length > 0 && fg.turnsTakenInCycle === 0) {
    openItemPhase(room, ctx, eligibleOwners);
    return;
  }
  beginRunnerTurn(room, ctx);
}

function openItemPhase(room, ctx, eligibleOwnerIds) {
  const fg = room.fg;
  clearPhaseAndPromptTimers(room);
  const durationMs = getItemTimeout(room, ctx);
  const id = generateId('itmp');
  const expiresAt = Date.now() + durationMs;
  fg.itemPhase = {
    id,
    eligibleOwnerIds: [...eligibleOwnerIds],
    selections: new Map(),
    expiresAt,
    durationMs
  };
  room.phase = 'ITEM_PHASE';

  setPhaseTimer(room, ctx, durationMs, () => {
    if (room.phase !== 'ITEM_PHASE' || fg.itemPhase?.id !== id) return;
    resolveItemPhase(room, ctx);
    ctx.broadcast();
  });
}

function submitItemAction(room, playerId, payload = {}, ctx) {
  const fg = room.fg;
  if (room.phase !== 'ITEM_PHASE' || !fg.itemPhase) {
    throw new Error('当前不是秘密道具阶段');
  }
  if (!fg.itemPhase.eligibleOwnerIds.includes(playerId)) {
    throw new Error('当前没有可使用的主动道具');
  }
  if (fg.itemPhase.selections.has(playerId)) {
    throw new Error('本回合已完成道具选择');
  }

  const use = Boolean(payload.use);
  if (!use) {
    fg.itemPhase.selections.set(playerId, { use: false });
  } else {
    const hand = fg.itemHands.get(playerId) || [];
    const item = hand.find((it) => it.uid === payload.itemUid);
    if (!item) throw new Error('未找到该道具卡');
    if (item.passive) throw new Error('护身符会在遭遇负面效果时自动触发，无需手动打出');

    const myRunner = fg.runners.find((r) => r.ownerId === playerId && !r.finished);
    let targetRunnerId = null;
    if (item.needsTarget) {
      const target = getRunner(fg, payload.targetRunnerId);
      if (!target || target.finished || target.id === myRunner?.id) {
        throw new Error('请选择一名未完赛的其他选手作为目标');
      }
      targetRunnerId = target.id;
    }
    fg.itemPhase.selections.set(playerId, {
      use: true,
      itemUid: item.uid,
      itemId: item.id,
      targetRunnerId
    });
  }

  // Strictly secret until all eligible submit (NO per-player log!)
  if (fg.itemPhase.selections.size >= fg.itemPhase.eligibleOwnerIds.length) {
    resolveItemPhase(room, ctx);
  }
  ctx.broadcast();
}

function resolveItemPhase(room, ctx) {
  const fg = room.fg;
  if (!fg.itemPhase) return;
  const phaseData = fg.itemPhase;
  clearPhaseAndPromptTimers(room);
  fg.itemPhase = null;

  // Resolve simultaneously in fixed seat order!
  const seated = getSeatedPlayers(room);
  for (const p of seated) {
    if (!phaseData.eligibleOwnerIds.includes(p.id)) continue;
    const sel = phaseData.selections.get(p.id) || { use: false };
    if (!sel.use) continue;

    const hand = fg.itemHands.get(p.id) || [];
    const idx = hand.findIndex((it) => it.uid === sel.itemUid);
    if (idx === -1) continue;
    const item = hand[idx];
    const actor = fg.runners.find((r) => r.ownerId === p.id && !r.finished);
    if (!actor) continue;

    hand.splice(idx, 1);

    if (item.id === 'spring_item') {
      actor.springItemBoost += 3;
      emitEvent(room, ctx, {
        kind: 'item_use',
        itemId: item.id,
        itemName: item.name,
        actorRunnerId: actor.id,
        actorRacerId: actor.racerId,
        actorName: getRunnerLabel(actor),
        targetRunnerId: actor.id,
        targetName: getRunnerLabel(actor),
        blocked: false,
        title: `${getRunnerLabel(actor)} 使用【弹簧鞋】`,
        desc: '本回合移动距离额外 +3 格！',
        tone: 'good'
      });
      ctx.addLog(`道具揭晓：${getRunnerLabel(actor)} 使用【弹簧鞋】，本回合移动 +3！`, 'highlight');
    } else if (item.id === 'lucky_dice') {
      actor.luckyDiceItem = true;
      emitEvent(room, ctx, {
        kind: 'item_use',
        itemId: item.id,
        itemName: item.name,
        actorRunnerId: actor.id,
        actorRacerId: actor.racerId,
        actorName: getRunnerLabel(actor),
        targetRunnerId: actor.id,
        targetName: getRunnerLabel(actor),
        blocked: false,
        title: `${getRunnerLabel(actor)} 使用【幸运骰】`,
        desc: '本回合掷两颗骰子并取较高点数！',
        tone: 'good'
      });
      ctx.addLog(`道具揭晓：${getRunnerLabel(actor)} 使用【幸运骰】，本回合重掷取高！`, 'highlight');
    } else {
      const target = getRunner(fg, sel.targetRunnerId);
      if (!target || target.finished) continue;

      if (consumeAmuletIfAvailable(room, target, `${item.name}（来自 ${getRunnerLabel(actor)}）`, ctx)) {
        emitEvent(room, ctx, {
          kind: 'item_use',
          itemId: item.id,
          itemName: item.name,
          actorRunnerId: actor.id,
          actorRacerId: actor.racerId,
          actorName: getRunnerLabel(actor),
          targetRunnerId: target.id,
          targetRacerId: target.racerId,
          targetName: getRunnerLabel(target),
          blocked: true,
          title: `${getRunnerLabel(actor)} → ${getRunnerLabel(target)}`,
          desc: `使用【${item.name}】，但被对手的护身符挡下了！`,
          tone: 'gold'
        });
        continue;
      }

      if (item.id === 'banana_item') {
        if (isImmuneToSlowOrKnockback(room, target)) {
          emitEvent(room, ctx, {
            kind: 'item_use',
            itemId: item.id,
            itemName: item.name,
            actorRunnerId: actor.id,
            actorRacerId: actor.racerId,
            actorName: getRunnerLabel(actor),
            targetRunnerId: target.id,
            targetRacerId: target.racerId,
            targetName: getRunnerLabel(target),
            blocked: true,
            title: `${getRunnerLabel(actor)} → ${getRunnerLabel(target)}`,
            desc: '扔出【香蕉皮】，但乌龟爷爷免疫减速！',
            tone: 'info'
          });
        } else {
          target.bananaHalfNext = true;
          emitEvent(room, ctx, {
            kind: 'item_use',
            itemId: item.id,
            itemName: item.name,
            actorRunnerId: actor.id,
            actorRacerId: actor.racerId,
            actorName: getRunnerLabel(actor),
            targetRunnerId: target.id,
            targetRacerId: target.racerId,
            targetName: getRunnerLabel(target),
            blocked: false,
            title: `${getRunnerLabel(actor)} → ${getRunnerLabel(target)}`,
            desc: '甩出【香蕉皮】！目标下回合移动距离减半！',
            tone: 'warn'
          });
          ctx.addLog(`道具揭晓：${getRunnerLabel(actor)} 对 ${getRunnerLabel(target)} 使用【香蕉皮】（下回合移动减半）！`, 'warn');
        }
      } else if (item.id === 'swap_ticket') {
        const aPos = actor.pos;
        const bPos = target.pos;
        actor.pos = bPos;
        target.pos = aPos;
        emitEvent(room, ctx, {
          kind: 'item_use',
          anim: 'swap',
          itemId: item.id,
          itemName: item.name,
          actorRunnerId: actor.id,
          actorRacerId: actor.racerId,
          actorName: getRunnerLabel(actor),
          targetRunnerId: target.id,
          targetRacerId: target.racerId,
          targetName: getRunnerLabel(target),
          fromPos: aPos,
          toPos: bPos,
          blocked: false,
          title: `${getRunnerLabel(actor)} ⇄ ${getRunnerLabel(target)}`,
          desc: `使用【交换门票】！双方互换位置（${aPos} ⇄ ${bPos}）！`,
          tone: 'gold'
        });
        ctx.addLog(`道具揭晓：${getRunnerLabel(actor)} 使用【交换门票】与 ${getRunnerLabel(target)} 互换位置（${aPos}⇄${bPos}）！`, 'highlight');
      } else if (item.id === 'dizzy_soup') {
        target.abilitySilenced = true;
        emitEvent(room, ctx, {
          kind: 'item_use',
          itemId: item.id,
          itemName: item.name,
          actorRunnerId: actor.id,
          actorRacerId: actor.racerId,
          actorName: getRunnerLabel(actor),
          targetRunnerId: target.id,
          targetRacerId: target.racerId,
          targetName: getRunnerLabel(target),
          blocked: false,
          title: `${getRunnerLabel(actor)} → ${getRunnerLabel(target)}`,
          desc: '灌下【迷魂汤】！目标本回合选手能力失效！',
          tone: 'warn'
        });
        ctx.addLog(`道具揭晓：${getRunnerLabel(actor)} 对 ${getRunnerLabel(target)} 使用【迷魂汤】（本回合能力失效）！`, 'warn');
      }
    }
  }

  beginRunnerTurn(room, ctx);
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
    if (room.phase === 'RACE_RESULT' || room.phase === 'ELIMINATION_PICK' || room.status !== 'playing') return;
    const task = fg.pendingQueue.shift();
    const paused = executeQueueTask(room, task, ctx);
    if (paused) return;
  }

  const nextStep = fg.afterQueueStep;
  fg.afterQueueStep = null;
  if (!nextStep) return;

  switch (nextStep) {
    case 'start_cycle':
      enterCycleOrTurn(room, ctx);
      break;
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
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'twins') return false;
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

    case 'pre_shadow_clone': {
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'shadow_clone') return false;
      const candidates = fg.runners.filter(
        (o) =>
          o.id !== runner.id &&
          !o.finished &&
          !NON_COPIABLE_ABILITIES.has(o.effectiveAbility) &&
          RACER_MAP[o.effectiveAbility]
      );
      if (candidates.length === 0) {
        runner.effectiveAbility = 'swift_rabbit';
        runner.copiedFromName = '疾风兔(兜底)';
        emitEvent(room, ctx, {
          kind: 'ability',
          racerId: runner.racerId,
          abilityId: 'shadow_clone',
          runnerId: runner.id,
          title: `${getRunnerLabel(runner)}`,
          desc: '影分身未找到可复制的对手，化作疾风身法（移动 +1）！',
          tone: 'info'
        });
        return false;
      }
      const picked = candidates[Math.floor(ctx.rng() * candidates.length)];
      runner.effectiveAbility = picked.effectiveAbility;
      runner.copiedFromName = RACER_MAP[picked.effectiveAbility]?.name || picked.effectiveAbility;
      emitEvent(room, ctx, {
        kind: 'ability',
        racerId: runner.racerId,
        abilityId: 'shadow_clone',
        runnerId: runner.id,
        targetRunnerId: picked.id,
        title: `${getRunnerLabel(runner)} · 影分身`,
        desc: `开赛复制了对手 ${getRunnerLabel(picked)} 的【${runner.copiedFromName}】能力！`,
        tone: 'gold'
      });
      ctx.addLog(`影分身触发：${getRunnerLabel(runner)} 复制了【${runner.copiedFromName}】的能力！`, 'highlight');
      if (PRE_RACE_PASSIVES.has(runner.effectiveAbility)) {
        fg.pendingQueue.unshift({ kind: `pre_${runner.effectiveAbility}`, runnerId: runner.id });
      }
      return false;
    }

    case 'pre_cupid': {
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'cupid') return false;
      const targets = fg.runners.filter((o) => o.id !== runner.id && !o.finished);
      if (targets.length === 0) return false;
      openPrompt(room, ctx, {
        playerId: runner.ownerId,
        runnerId: runner.id,
        abilityId: 'cupid',
        kind: 'cupid_pick',
        title: '丘比特 · 射出连心箭',
        desc: '选择 1 名对手与你连心：任一方移动时，两人按平均步数同步前进（单场连带上限 6 格）：',
        options: targets.map((t) => ({
          value: t.id,
          label: getRunnerLabel(t),
          desc: '连心同步移动',
          racerId: t.racerId
        })),
        defaultChoice: targets[0].id
      });
      return true;
    }

    case 'pre_sisyphus': {
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'sisyphus') return false;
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
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'rocket_duck') return false;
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
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'mystery_egg') return false;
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
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'oracle') return false;
      const cfg = getModeConfig(room);
      const medals = cfg.medalPoints[fg.raceIndex] || RACE_MEDAL_POINTS[0];
      openPrompt(room, ctx, {
        playerId: runner.ownerId,
        runnerId: runner.id,
        abilityId: 'oracle',
        kind: 'oracle_pick',
        title: '🔮 预言家 · 秘密预测冠军',
        desc: `猜中本场第 1 名将在结算时额外获得 +${medals.silver} 银牌分：`,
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
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'jinx_crow') return false;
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
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'gambler') return false;
      if (runner.probAbilityDisabled || runner.gamblerBonusUsed >= 6) return false;
      const fogHint =
        fg.weather?.id === 'magic_fog' && !runner.fogUsed
          ? '【魔法迷雾生效：本次押注必定翻倍，之后本场失效】'
          : runner.gamblerZeroStreak >= 1
            ? '【保底生效：上次归零，本次押注必定翻倍！】'
            : '50% 步数翻倍（单场额外上限 +6 格），50% 步数归零';
      openPrompt(room, ctx, {
        playerId: runner.ownerId,
        runnerId: runner.id,
        abilityId: 'gambler',
        kind: 'gambler_choice',
        title: '赌徒 · 翻倍还是归零？',
        desc: fogHint,
        options: [
          { value: 'gamble', label: '孤注一掷！（翻倍 / 归零）', desc: fogHint },
          { value: 'skip', label: '稳妥不赌', desc: '按正常骰子点数前进' }
        ],
        defaultChoice: 'skip'
      });
      return true;
    }

    case 'turn_courier': {
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'courier') return false;
      if (runner.courierUses >= 2) return false;
      if (!itemsOn(room)) return false;
      const hand = fg.itemHands.get(runner.ownerId) || [];
      const others = getSeatedPlayers(room).filter((p) => p.id !== runner.ownerId);
      if (hand.length === 0 || others.length === 0) return false;
      const options = [];
      for (const it of hand) {
        for (const other of others) {
          options.push({
            value: `${it.uid}|${other.id}`,
            label: `送【${it.name}】给 ${other.nickname}`,
            desc: '送出后立刻补抽 1 张新道具'
          });
        }
      }
      options.push({ value: 'skip', label: '本回合不寄送', desc: '保留当前道具卡' });
      openPrompt(room, ctx, {
        playerId: runner.ownerId,
        runnerId: runner.id,
        abilityId: 'courier',
        kind: 'courier_gift',
        title: '快递员 · 送礼换新卡',
        desc: `可把 1 张道具卡送给任意玩家，并立刻补抽 1 张新卡（本场剩余 ${2 - runner.courierUses} 次）：`,
        options,
        defaultChoice: 'skip'
      });
      return true;
    }

    case 'after_roll_lucky_star': {
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'lucky_star' || runner.rerollUsed) {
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
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'magnet_monster') return false;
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
      if (!runnerAbilityActive(room, runner) || runner.effectiveAbility !== 'exchange_student') return false;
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
      case 'cupid_pick': {
        const target = getRunner(fg, finalChoice);
        if (target && target.id !== runner.id) {
          fg.cupidLink = {
            aId: runner.id,
            bId: target.id,
            aName: getRunnerLabel(runner),
            bName: getRunnerLabel(target),
            bonusA: 0,
            bonusB: 0
          };
          emitEvent(room, ctx, {
            kind: 'ability',
            anim: 'cupid_link',
            racerId: runner.racerId,
            abilityId: 'cupid',
            runnerId: runner.id,
            targetRunnerId: target.id,
            title: '丘比特连心！',
            desc: `${getRunnerLabel(runner)} 与 ${getRunnerLabel(target)} 缔结连心锁链，任一方移动将按平均步数同步前进！`,
            tone: 'gold'
          });
          ctx.addLog(`丘比特连心：${getRunnerLabel(runner)} ❤ ${getRunnerLabel(target)} 同步前进！`, 'highlight');
        }
        break;
      }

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
            if (!consumeAmuletIfAvailable(room, target, '乌鸦嘴诅咒', ctx)) {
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
        }
        break;
      }

      case 'gambler_choice': {
        if (fg.turnCtx && finalChoice === 'gamble') {
          fg.turnCtx.gamblerChoice = 'gamble';
        }
        break;
      }

      case 'courier_gift': {
        if (finalChoice !== 'skip') {
          const [itemUid, targetOwnerId] = finalChoice.split('|');
          const myHand = fg.itemHands.get(runner.ownerId) || [];
          const idx = myHand.findIndex((it) => it.uid === itemUid);
          const recipient = room.players.find((p) => p.id === targetOwnerId && !p.spectator);
          if (idx !== -1 && recipient) {
            const [gifted] = myHand.splice(idx, 1);
            if (!fg.itemHands.has(recipient.id)) fg.itemHands.set(recipient.id, []);
            fg.itemHands.get(recipient.id).push(gifted);
            const fresh = drawRandomItem(ctx.rng, generateId);
            myHand.push(fresh);
            runner.courierUses += 1;
            emitEvent(room, ctx, {
              kind: 'ability',
              racerId: runner.racerId,
              abilityId: 'courier',
              runnerId: runner.id,
              title: `${getRunnerLabel(runner)} · 快递送达`,
              desc: `将【${gifted.name}】送给了 ${recipient.nickname}，并补抽了 1 张新道具！`,
              tone: 'good'
            });
            ctx.addLog(`快递员触发：${getRunnerLabel(runner)} 送出【${gifted.name}】给 ${recipient.nickname} 并抽了新道具！`, 'info');
          }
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
            if (isImmuneToSlowOrKnockback(room, target)) {
              emitEvent(room, ctx, {
                kind: 'ability',
                racerId: target.racerId,
                abilityId: 'grandpa_turtle',
                runnerId: target.id,
                title: `${getRunnerLabel(target)} 稳如泰山`,
                desc: '乌龟爷爷免疫磁铁怪的拉扯！',
                tone: 'info'
              });
            } else if (!consumeAmuletIfAvailable(room, target, '磁铁怪拉扯', ctx)) {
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
        }
        break;
      }

      case 'exchange_pick': {
        if (finalChoice === 'swap') {
          const others = fg.runners.filter((t) => t.id !== runner.id && !t.finished);
          if (others.length > 0) {
            const target = others[Math.floor(ctx.rng() * others.length)];
            if (!consumeAmuletIfAvailable(room, target, '交换生换位', ctx)) {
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
    gamblerChoice: null,
    rerolled: false
  };

  // Tripped check (supports rain_mud 2-turn trip!)
  if (runner.tripped || runner.tripTurns > 0) {
    const rem = Math.max(1, runner.tripTurns) - 1;
    runner.tripTurns = rem;
    runner.tripped = rem > 0;
    if (!runner.tripped) runner.justRecoveredFromTrip = true;
    emitEvent(room, ctx, {
      kind: 'trip',
      racerId: runner.racerId,
      runnerId: runner.id,
      title: `💫 ${getRunnerLabel(runner)} 绊倒受阻`,
      desc: rem > 0 ? '暴雨泥泞陷得太深！跳过本回合（还需再停 1 回合）！' : '因处于绊倒状态，跳过本次移动！',
      tone: 'warn'
    });
    ctx.addLog(`💫 ${getRunnerLabel(runner)} 处于绊倒状态，跳过本回合移动`, 'warn');
    finishRunnerTurn(room, ctx);
    return;
  }

  // TURN_START abilities
  const startQueue = [];
  if (runnerAbilityActive(room, runner)) {
    if (runner.effectiveAbility === 'gambler' && !runner.probAbilityDisabled && runner.gamblerBonusUsed < 6) {
      startQueue.push({ kind: 'turn_gambler', runnerId: runner.id });
    }
    if (runner.effectiveAbility === 'courier' && runner.courierUses < 2 && itemsOn(room)) {
      const hand = fg.itemHands.get(runner.ownerId) || [];
      if (hand.length > 0 && getSeatedPlayers(room).length > 1) {
        startQueue.push({ kind: 'turn_courier', runnerId: runner.id });
      }
    }
  }
  if (startQueue.length > 0) {
    fg.pendingQueue = startQueue;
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

  let rawRoll = rollD6(fg, ctx);
  let luckyDesc = null;
  if (runner.luckyDiceItem) {
    runner.luckyDiceItem = false;
    const secondRoll = rollD6(fg, ctx);
    const best = Math.max(rawRoll, secondRoll);
    luckyDesc = `幸运骰双掷：${rawRoll} 与 ${secondRoll} → 取高点 ${best}！`;
    rawRoll = best;
  }

  fg.turnCtx.rawRoll = rawRoll;
  fg.turnCtx.roll = rawRoll;
  fg.lastDice = {
    runnerId: runner.id,
    runnerName: RACER_MAP[runner.racerId]?.name || runner.racerId,
    ownerName: runner.ownerName,
    value: rawRoll,
    rawValue: rawRoll,
    rerolled: Boolean(luckyDesc),
    ts: Date.now()
  };
  ctx.emitRoom('fg_dice', fg.lastDice);
  emitEvent(room, ctx, {
    kind: 'dice',
    racerId: runner.racerId,
    runnerId: runner.id,
    value: rawRoll,
    title: `🎲 ${getRunnerLabel(runner)} 掷出 ${rawRoll} 点`,
    desc: luckyDesc || (isAuto ? '超时自动掷骰' : '准备向前冲刺！'),
    tone: luckyDesc ? 'gold' : 'info'
  });
  ctx.addLog(`🎲 ${getRunnerLabel(runner)} ${isAuto ? '（超时自动）' : ''}掷出了 ${rawRoll} 点${luckyDesc ? `（${luckyDesc}）` : ''}`, 'turn');

  if (runnerAbilityActive(room, runner) && runner.effectiveAbility === 'lucky_star' && !runner.rerollUsed) {
    fg.pendingQueue = [{ kind: 'after_roll_lucky_star', runnerId: runner.id }];
    fg.afterQueueStep = 'resolve_after_roll';
    drainQueue(room, ctx);
    ctx.broadcast();
    return;
  }

  resolveAfterRoll(room, ctx);
  ctx.broadcast();
}

function handleFinishCheck(room, runner, ctx) {
  const fg = room.fg;
  const cfg = getModeConfig(room);

  // Relay mode: Leg 1 hands off to Leg 2 at tile 15!
  if (cfg.mode === 'relay' && runner.leg === 1 && runner.pos >= RELAY_HANDOFF_POS && runner.relayPartnerRacerId) {
    const oldRacerId = runner.racerId;
    const oldName = RACER_MAP[oldRacerId]?.name || oldRacerId;
    const nextRacerId = runner.relayPartnerRacerId;
    const nextName = RACER_MAP[nextRacerId]?.name || nextRacerId;
    const leg1WasCheerCaptain = runnerAbilityActive(room, runner) && runner.effectiveAbility === 'cheer_captain';

    runner.leg = 2;
    runner.pos = RELAY_HANDOFF_POS;
    runner.racerId = nextRacerId;
    runner.effectiveAbility = nextRacerId;
    runner.copiedFromName = null;
    runner.relayPartnerRacerId = null;
    runner.rerollUsed = false;
    runner.tripped = false;
    runner.tripTurns = 0;
    runner.shadowTriggers = 0;
    runner.shadowBonusUsed = 0;
    runner.postmanTriggers = 0;
    runner.gamblerBonusUsed = 0;
    runner.gamblerZeroStreak = 0;
    runner.gardenerFlowersLeft = 2;
    runner.courierUses = 0;
    runner.goalkeeperBlocks = 0;
    if (leg1WasCheerCaptain) runner.cheerBoostActive = true;

    emitEvent(room, ctx, {
      kind: 'relay_handoff',
      runnerId: runner.id,
      fromRacerId: oldRacerId,
      fromRacerName: oldName,
      toRacerId: nextRacerId,
      toRacerName: nextName,
      racerId: nextRacerId,
      ownerName: runner.ownerName,
      pos: RELAY_HANDOFF_POS,
      title: `接力交棒！${oldName} → ${nextName}`,
      desc: `${runner.ownerName} 的第二棒【${nextName}】在第 ${RELAY_HANDOFF_POS} 格接棒冲刺！${leg1WasCheerCaptain ? '（继承啦啦队长每回合 +1 鼓舞！）' : ''}`,
      tone: 'gold'
    });
    ctx.addLog(`接力交棒：${runner.ownerName} 的【${oldName}】在第 15 格交棒给【${nextName}】！`, 'highlight');
    return 'handoff';
  }

  // Standard finish line (pos >= 30)
  if (runner.pos >= TRACK_LENGTH) {
    runner.pos = TRACK_LENGTH;
    runner.finished = true;
    fg.finishOrder.push(runner.id);
    runner.finishRank = fg.finishOrder.length;
    const medals = cfg.medalPoints[fg.raceIndex] || RACE_MEDAL_POINTS[0];

    // Cheer Captain finished -> buff same owner's remaining/next teammates!
    if (abilitiesOn(room) && runner.effectiveAbility === 'cheer_captain') {
      fg.nextRaceCheerOwners.add(runner.ownerId);
      for (const mate of fg.runners) {
        if (mate.id !== runner.id && mate.ownerId === runner.ownerId && !mate.finished) {
          mate.cheerBoostActive = true;
        }
      }
      emitEvent(room, ctx, {
        kind: 'ability',
        racerId: runner.racerId,
        abilityId: 'cheer_captain',
        runnerId: runner.id,
        title: `${getRunnerLabel(runner)} · 啦啦队长助威`,
        desc: '完赛高呼！同主人队友后续每回合移动 +1 格（上限 +6 格）！',
        tone: 'gold'
      });
    }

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
      return 'gold';
    }
    if (runner.finishRank === 2) {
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
      return 'silver';
    }
  }
  return 'none';
}

function resolveAfterRoll(room, ctx) {
  const fg = room.fg;
  const runner = fg.runners[fg.currentRunnerIdx];
  if (!runner || runner.finished) {
    finishRunnerTurn(room, ctx);
    return;
  }

  const abActive = runnerAbilityActive(room, runner);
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
      if (other.id !== runner.id && runnerAbilityActive(room, other) && other.effectiveAbility === 'cheerleader') {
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
  if (abActive && runner.effectiveAbility === 'snail_express' && (roll === 1 || roll === 2)) {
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
  if (abActive && runner.effectiveAbility === 'sisyphus' && roll === 6) {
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
  const immuneSlow = isImmuneToSlowOrKnockback(room, runner);

  if (abActive) {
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
    if (ab === 'courier' && !itemsOn(room) && runner.courierUses === 0) {
      runner.courierUses = 1;
      steps += 2;
      mods.push('快递员冲刺(+2)');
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
    // Gambler 50% double / 50% zero (with Magic Fog guarantee-once + pity floor + 6-tile race cap!)
    if (ab === 'gambler' && fg.turnCtx.gamblerChoice === 'gamble' && !runner.probAbilityDisabled) {
      const fogHit = fg.weather?.id === 'magic_fog' && !runner.fogUsed;
      const pityHit = runner.gamblerZeroStreak >= 1;
      const hit = fogHit || pityHit || ctx.rng() < 0.5;
      if (fogHit) {
        runner.fogUsed = true;
        runner.probAbilityDisabled = true;
      }
      if (hit) {
        const extra = Math.min(steps, Math.max(0, 6 - runner.gamblerBonusUsed));
        steps += extra;
        runner.gamblerBonusUsed += extra;
        runner.gamblerZeroStreak = 0;
        mods.push(`赌徒翻倍(+${extra})`);
        emitEvent(room, ctx, {
          kind: 'gambler_result',
          hit: true,
          racerId: runner.racerId,
          abilityId: 'gambler',
          runnerId: runner.id,
          title: `赌徒翻倍大成功！`,
          desc: `${getRunnerLabel(runner)} 押注成功，额外前进 +${extra} 格！${fogHit ? '（魔法迷雾必中已消耗）' : ''}`,
          tone: 'gold'
        });
      } else {
        steps = 0;
        runner.gamblerZeroStreak += 1;
        mods.push('赌徒归零(0)');
        emitEvent(room, ctx, {
          kind: 'gambler_result',
          hit: false,
          racerId: runner.racerId,
          abilityId: 'gambler',
          runnerId: runner.id,
          title: `赌徒归零爆冷！`,
          desc: `${getRunnerLabel(runner)} 本回合步数归零（下次押注触发保底翻倍）！`,
          tone: 'danger'
        });
      }
    }
    if (ab === 'grandpa_turtle') {
      steps = 2;
      mods.length = 0;
      mods.push('乌龟爷爷(恒定2·免减速)');
    }
  }

  // Cheer Captain teammate boost (+1/turn, cap 6/race)
  if (runner.cheerBoostActive && runner.cheerBonusUsed < 6 && !immuneSlow) {
    steps += 1;
    runner.cheerBonusUsed += 1;
    mods.push('啦啦队长鼓舞(+1)');
  }

  // Item card boosts / slowdowns
  if (runner.springItemBoost > 0) {
    const b = runner.springItemBoost;
    runner.springItemBoost = 0;
    if (!immuneSlow) {
      steps += b;
      mods.push(`弹簧鞋道具(+${b})`);
    }
  }
  if (runner.bananaHalfNext) {
    runner.bananaHalfNext = false;
    if (!immuneSlow) {
      steps = Math.floor(steps / 2);
      mods.push('香蕉皮减速(减半)');
    }
  }

  // Weather movement modifiers (tailwind +1, headwind -1 min 0)
  if (fg.weather?.id === 'tailwind' && !immuneSlow) {
    steps += 1;
    mods.push('顺风(+1)');
  } else if (fg.weather?.id === 'headwind' && !immuneSlow) {
    steps = Math.max(0, steps - 1);
    mods.push('逆风(-1)');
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

  // Cupid heart-link synchronized average movement!
  let cupidPartner = null;
  if (abOn && fg.cupidLink && steps > 0) {
    const { aId, bId } = fg.cupidLink;
    if (runner.id === aId || runner.id === bId) {
      const pId = runner.id === aId ? bId : aId;
      const partner = getRunner(fg, pId);
      if (partner && !partner.finished) {
        cupidPartner = partner;
        const avgSteps = Math.max(1, Math.floor(steps / 2));
        const usedKey = runner.id === aId ? 'bonusB' : 'bonusA';
        const partnerDelta = Math.min(avgSteps, Math.max(0, 6 - fg.cupidLink[usedKey]));
        steps = avgSteps;
        if (partnerDelta > 0) {
          fg.cupidLink[usedKey] += partnerDelta;
          const pOld = partner.pos;
          partner.pos = Math.min(TRACK_LENGTH - 1, partner.pos + partnerDelta);
          emitEvent(room, ctx, {
            kind: 'ability',
            anim: 'cupid_sync',
            racerId: 'cupid',
            abilityId: 'cupid',
            runnerId: runner.id,
            targetRunnerId: partner.id,
            fromPos: pOld,
            toPos: partner.pos,
            steps: partnerDelta,
            title: `连心同步 · 平均步数 +${avgSteps}`,
            desc: `${getRunnerLabel(runner)} 与 ${getRunnerLabel(partner)} 心有灵犀，同步前进！`,
            tone: 'gold'
          });
        }
      }
    }
  }

  // Execute movement
  const oldPos = runner.pos;
  let newPos = oldPos + steps;

  // Upgraded Goalkeeper: when goalkeeper is in 27..29, trailing opponents CANNOT overtake him (same tile OK, max 3 blocks)
  if (abOn && !immuneSlow && steps > 0) {
    for (const gk of getRunnersInPriorityOrder(fg, fg.currentRunnerIdx)) {
      if (
        gk.id !== runner.id &&
        runnerAbilityActive(room, gk) &&
        gk.effectiveAbility === 'goalkeeper' &&
        gk.pos >= 27 &&
        gk.pos <= 29 &&
        gk.goalkeeperBlocks < 3 &&
        oldPos < gk.pos &&
        newPos > gk.pos
      ) {
        if (!consumeAmuletIfAvailable(room, runner, '守门员拦门', ctx)) {
          newPos = gk.pos;
          gk.goalkeeperBlocks += 1;
          emitEvent(room, ctx, {
            kind: 'ability',
            racerId: gk.racerId,
            abilityId: 'goalkeeper',
            runnerId: gk.id,
            targetRunnerId: runner.id,
            title: `守门员死守球门！`,
            desc: `${getRunnerLabel(gk)} 拦住 ${getRunnerLabel(runner)}，无法超越，停在第 ${gk.pos} 格！`,
            tone: 'warn'
          });
          ctx.addLog(`守门员触发：${getRunnerLabel(gk)} 拦住 ${getRunnerLabel(runner)} 停在第 ${gk.pos} 格！`, 'warn');
        }
      }
    }
  }

  // Passing triggers (clockwise priority starting at currentRunnerIdx)
  if (abOn && newPos > oldPos) {
    // Postman passing bonus: each passed unfinished runner gives BOTH +1 tile (max 3 triggers/race)
    if (abActive && ab === 'postman' && runner.postmanTriggers < 3) {
      let extraSelf = 0;
      for (const other of getRunnersInPriorityOrder(fg, fg.currentRunnerIdx)) {
        if (runner.postmanTriggers >= 3) break;
        if (other.id !== runner.id && !other.finished && other.pos > oldPos && other.pos <= newPos) {
          runner.postmanTriggers += 1;
          extraSelf += 1;
          const oOld = other.pos;
          other.pos = Math.min(TRACK_LENGTH - 1, other.pos + 1);
          emitEvent(room, ctx, {
            kind: 'ability',
            anim: 'move',
            racerId: runner.racerId,
            abilityId: 'postman',
            runnerId: runner.id,
            targetRunnerId: other.id,
            fromPos: oOld,
            toPos: other.pos,
            title: `邮差顺路送信！`,
            desc: `${getRunnerLabel(runner)} 经过 ${getRunnerLabel(other)}，双方各 +1 格！（${runner.postmanTriggers}/3）`,
            tone: 'good'
          });
          ctx.addLog(`邮差触发：${getRunnerLabel(runner)} 经过 ${getRunnerLabel(other)}，双方各 +1 格！`, 'info');
        }
      }
      newPos += extraSelf;
    }

    // Gardener flowers along path
    const remainingFlowers = [];
    let steppedFlower = false;
    for (const fl of fg.flowers) {
      if (!steppedFlower && fl.ownerRunnerId !== runner.id && fl.pos > oldPos && fl.pos <= newPos) {
        steppedFlower = true;
        if (!consumeAmuletIfAvailable(room, runner, '园丁迷香花', ctx)) {
          runner.tripped = true;
          runner.tripTurns = Math.max(runner.tripTurns, 1);
          emitEvent(room, ctx, {
            kind: 'ability',
            anim: 'trip',
            racerId: 'gardener',
            abilityId: 'gardener',
            runnerId: fl.ownerRunnerId,
            targetRunnerId: runner.id,
            title: `踩到园丁迷香花！`,
            desc: `${getRunnerLabel(runner)} 踩中第 ${fl.pos} 格的花朵，下回合暂停 1 回合！`,
            tone: 'warn'
          });
          ctx.addLog(`园丁迷香花生效：${getRunnerLabel(runner)} 踩中第 ${fl.pos} 格花朵，下回合暂停！`, 'warn');
        }
      } else {
        remainingFlowers.push(fl);
      }
    }
    fg.flowers = remainingFlowers;

    for (const other of getRunnersInPriorityOrder(fg, fg.currentRunnerIdx)) {
      if (other.id === runner.id || !runnerAbilityActive(room, other)) continue;
      // Banana peel racer
      if (other.effectiveAbility === 'banana_peel' && other.pos > oldPos && other.pos <= newPos) {
        if (!runner.tripped && !consumeAmuletIfAvailable(room, runner, '香蕉皮选手', ctx)) {
          runner.tripped = true;
          runner.tripTurns = Math.max(runner.tripTurns, 1);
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
      // Giant baby
      if (
        other.effectiveAbility === 'giant_baby' &&
        other.pos >= oldPos &&
        other.pos < newPos &&
        !(oldPos === 0 && other.pos === 0)
      ) {
        if (!immuneSlow && !consumeAmuletIfAvailable(room, runner, '巨婴哭闹', ctx)) {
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
  if (abActive && ab === 'confetti_bee' && oldPos < 15 && runner.pos >= 15 && !runner.crossedHalf) {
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

  // Check Relay Handoff or Finish Line
  const finRes = handleFinishCheck(room, runner, ctx);
  if (finRes === 'silver') {
    concludeRace(room, ctx);
    return;
  }
  if (finRes === 'gold' || finRes === 'handoff') {
    finishRunnerTurn(room, ctx);
    return;
  }

  // ON_LAND: roadblock
  if (abOn && runner.pos > 0 && !immuneSlow) {
    const blocker = fg.runners.find(
      (o) => o.id !== runner.id && runnerAbilityActive(room, o) && o.effectiveAbility === 'roadblock' && o.pos === runner.pos
    );
    if (blocker && !consumeAmuletIfAvailable(room, runner, '路障拦截', ctx)) {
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

  // ON_LAND: bulldozer
  if (abActive && ab === 'bulldozer' && runner.pos > 0) {
    const victims = fg.runners.filter((o) => o.id !== runner.id && !o.finished && o.pos === runner.pos);
    if (victims.length > 0) {
      const names = [];
      for (const v of victims) {
        if (isImmuneToSlowOrKnockback(room, v)) continue;
        if (consumeAmuletIfAvailable(room, v, '推土机撞退', ctx)) continue;
        v.pos = Math.max(0, v.pos - 2);
        names.push(getRunnerLabel(v));
        triggerCactusPalIfApplicable(room, v, ctx);
      }
      if (names.length > 0) {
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
  }

  // ON_LAND: Wild track special tiles
  fg.pendingQueue = [];
  if (fg.track.stars.includes(runner.pos)) {
    if (fg.weather?.id === 'rain_mud') {
      emitEvent(room, ctx, {
        kind: 'tile',
        racerId: runner.racerId,
        runnerId: runner.id,
        title: '暴雨冲毁星格',
        desc: `暴雨泥泞下第 ${runner.pos} 格星格失效，未能得分。`,
        tone: 'info'
      });
    } else {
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
      if (abActive && ab === 'scavenger') {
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
    }
  } else if (fg.track.trips.includes(runner.pos)) {
    if (consumeAmuletIfAvailable(room, runner, '绊倒格', ctx)) {
      // Blocked cleanly!
    } else if (abActive && ab === 'iron_dwarf') {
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
      const turns = fg.weather?.id === 'rain_mud' ? 2 : 1;
      runner.tripped = true;
      runner.tripTurns = Math.max(runner.tripTurns, turns);
      emitEvent(room, ctx, {
        kind: 'tile',
        anim: 'trip',
        targetRunnerId: runner.id,
        racerId: runner.racerId,
        runnerId: runner.id,
        title: turns === 2 ? '暴雨绊倒（双倍）！' : `💥 踩中绊倒格！`,
        desc:
          turns === 2
            ? `${getRunnerLabel(runner)} 陷入泥潭，连续跳过 2 回合！`
            : `${getRunnerLabel(runner)} 跳过下一次移动！`,
        tone: 'warn'
      });
      ctx.addLog(`💥 ${getRunnerLabel(runner)} 踩中绊倒格（第 ${runner.pos} 格），跳过 ${turns} 回合！`, 'warn');
    }
  } else {
    const arrow = fg.track.arrows.find((a) => a.from === runner.pos);
    if (arrow) {
      if (abActive && ab === 'portal_cat') {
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

  // Weather: Icy Track -> slide +1 tile after move (does NOT trigger tile effects; reaching finish counts!)
  if (fg.weather?.id === 'icy_track' && !runner.finished && fg.pendingQueue.length === 0 && steps > 0) {
    const beforeSlide = runner.pos;
    runner.pos = Math.min(TRACK_LENGTH, runner.pos + 1);
    emitEvent(room, ctx, {
      kind: 'weather_slide',
      anim: 'move',
      runnerId: runner.id,
      racerId: runner.racerId,
      fromPos: beforeSlide,
      toPos: runner.pos,
      title: '冰面滑溜 +1 格',
      desc: `${getRunnerLabel(runner)} 在冰面上多滑行 1 格至第 ${runner.pos} 格！`,
      tone: 'info'
    });
    const slideFin = handleFinishCheck(room, runner, ctx);
    if (slideFin === 'silver') {
      concludeRace(room, ctx);
      return;
    }
    if (slideFin === 'gold' || slideFin === 'handoff') {
      finishRunnerTurn(room, ctx);
      return;
    }
  }

  // Gardener: plant flower 1 tile behind self after moving (max 2/race)
  if (abActive && ab === 'gardener' && runner.gardenerFlowersLeft > 0 && runner.pos > 0 && !runner.finished) {
    const fPos = Math.max(0, runner.pos - 1);
    if (fPos > 0 && !fg.flowers.some((f) => f.pos === fPos)) {
      runner.gardenerFlowersLeft -= 1;
      fg.flowers.push({
        id: generateId('flw'),
        pos: fPos,
        ownerRunnerId: runner.id,
        ownerName: runner.ownerName
      });
      emitEvent(room, ctx, {
        kind: 'ability',
        racerId: runner.racerId,
        abilityId: 'gardener',
        runnerId: runner.id,
        tilePos: fPos,
        title: `${getRunnerLabel(runner)} 种下迷香花`,
        desc: `在第 ${fPos} 格种下一朵迷香花（剩余 ${runner.gardenerFlowersLeft} 朵）！`,
        tone: 'good'
      });
      ctx.addLog(`园丁触发：${getRunnerLabel(runner)} 在第 ${fPos} 格种下迷香花！`, 'info');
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
  if (!runner || !runnerAbilityActive(room, runner)) {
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
  if (mover) {
    mover.abilitySilenced = false; // Dizzy soup expires after target's turn!
  }

  // OTHER_TURN: Shadow (NERFED: max +3 per chase, max 2 triggers / 6 tiles total per race, cap tile 29)
  if (abilitiesOn(room) && mover) {
    const leaderPos = getLeaderUnfinishedPos(fg);
    if (leaderPos > 2) {
      for (const other of getRunnersInPriorityOrder(fg, fg.currentRunnerIdx)) {
        if (
          other.id !== mover.id &&
          runnerAbilityActive(room, other) &&
          other.effectiveAbility === 'shadow' &&
          other.shadowTriggers < 2 &&
          other.shadowBonusUsed < 6 &&
          leaderPos - other.pos > 2
        ) {
          const idealTarget = Math.min(TRACK_LENGTH - 1, leaderPos - 1);
          const stepCap = Math.min(3, 6 - other.shadowBonusUsed);
          const delta = Math.min(stepCap, idealTarget - other.pos);
          if (delta > 0) {
            const oldPos = other.pos;
            other.pos += delta;
            other.shadowTriggers += 1;
            other.shadowBonusUsed += delta;
            emitEvent(room, ctx, {
              kind: 'ability',
              anim: 'move',
              fromPos: oldPos,
              toPos: other.pos,
              racerId: other.racerId,
              abilityId: 'shadow',
              runnerId: other.id,
              title: `👤 ${getRunnerLabel(other)} 暗影追近`,
              desc: `潜行追赶 +${delta} 格至第 ${other.pos} 格（本场 ${other.shadowTriggers}/2 次）！`,
              tone: 'info'
            });
            ctx.addLog(`👤 ${getRunnerLabel(other)} 触发【影子】潜行 +${delta} 格至第 ${other.pos} 格！`, 'info');
          }
        }
      }
    }
  }

  fg.turnsTakenInCycle += 1;
  fg.currentRunnerIdx = (fg.currentRunnerIdx + 1) % Math.max(1, fg.runners.length);

  // Trigger new secret Item Phase at the start of each full cycle if eligible owners have items!
  const unfinishedCount = fg.runners.filter((r) => !r.finished).length;
  if (fg.turnsTakenInCycle >= Math.max(1, unfinishedCount)) {
    fg.turnsTakenInCycle = 0;
    enterCycleOrTurn(room, ctx);
    return;
  }

  beginRunnerTurn(room, ctx);
}

// ==================== PHASE 4: ELIMINATION, SPECTATOR PAYOUT & RACE RESULT ====================

function concludeRace(room, ctx) {
  const fg = room.fg;
  const cfg = getModeConfig(room);
  clearPhaseAndPromptTimers(room);
  fg.activePrompt = null;
  fg.itemPhase = null;
  fg.pendingQueue = [];
  fg.afterQueueStep = null;

  const medals = cfg.medalPoints[fg.raceIndex] || RACE_MEDAL_POINTS[0];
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

  // Settle Spectator Bets (purely commemorative coins + badge, ZERO effect on scores/standings!)
  const spectatorResults = [];
  if (goldRunner && fg.spectatorBets.size > 0) {
    for (const [bettorId, b] of fg.spectatorBets.entries()) {
      const hit = b.targetPlayerId === goldRunner.ownerId;
      const wallet = ensureWallet(fg, bettorId);
      const payout = hit ? b.amount * 2 : 0;
      if (hit) {
        wallet.coins += payout;
        wallet.badges += 1;
      }
      spectatorResults.push({
        bettorId,
        bettorName: room.players.find((p) => p.id === bettorId)?.nickname || '观众',
        targetName: room.players.find((p) => p.id === b.targetPlayerId)?.nickname || '选手',
        amount: b.amount,
        payout,
        hit
      });
    }
  }

  // Mark remaining unused roster entries as satOutLastRace = true for next race's benchwarmer
  for (const [, roster] of fg.rosters.entries()) {
    for (const entry of roster) {
      if (!entry.used && !entry.eliminated) {
        entry.satOutLastRace = true;
      }
    }
  }

  const summary = {
    raceNumber: fg.raceIndex + 1,
    totalRaces: cfg.totalRaces,
    raceMode: cfg.mode,
    weather: fg.weather,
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
    spectatorResults,
    eliminatedFarewell: null,
    isFinalRace: fg.raceIndex + 1 >= cfg.totalRaces
  };

  fg.lastRaceSummary = summary;
  fg.raceHistory.push(summary);

  // Elimination Grand Prix: Races 1..4 last-place owner picks 1 racer to retire warmly!
  if (cfg.mode === 'elimination' && !summary.isFinalRace) {
    const sorted = [...fg.runners].sort((a, b) => {
      if (a.finished && b.finished) return a.finishRank - b.finishRank;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.pos - a.pos;
    });
    const lastRunner = sorted[sorted.length - 1];
    if (lastRunner) {
      const avail = getAvailableRoster(room, lastRunner.ownerId);
      if (avail.length >= 2) {
        const durationMs = getPromptTimeout(room, ctx);
        fg.eliminationPick = {
          playerId: lastRunner.ownerId,
          playerName: lastRunner.ownerName,
          options: avail.map((e) => ({
            racerId: e.racerId,
            name: RACER_MAP[e.racerId]?.name || e.racerId,
            desc: RACER_MAP[e.racerId]?.desc || ''
          })),
          expiresAt: Date.now() + durationMs,
          durationMs
        };
        room.phase = 'ELIMINATION_PICK';
        setPhaseTimer(room, ctx, durationMs, () => {
          if (room.phase !== 'ELIMINATION_PICK' || !fg.eliminationPick) return;
          applyEliminationChoice(room, lastRunner.ownerId, avail[avail.length - 1].racerId, ctx);
          ctx.broadcast();
        });
        return;
      }
    }
  }

  enterRaceResultPhase(room, ctx);
}

function applyEliminationChoice(room, playerId, racerId, ctx) {
  const fg = room.fg;
  if (room.phase !== 'ELIMINATION_PICK' || !fg.eliminationPick || fg.eliminationPick.playerId !== playerId) {
    throw new Error('当前无需由你选择欢送选手');
  }
  const roster = fg.rosters.get(playerId) || [];
  const entry = roster.find((e) => e.racerId === racerId && !e.eliminated);
  if (!entry) throw new Error('请选择阵容中仍在役的选手');

  clearPhaseAndPromptTimers(room);
  entry.eliminated = true;
  const rName = RACER_MAP[racerId]?.name || racerId;
  const ownerName = fg.eliminationPick.playerName;
  fg.eliminationPick = null;

  const farewell = {
    ownerId: playerId,
    ownerName,
    racerId,
    racerName: rName
  };
  if (fg.lastRaceSummary) fg.lastRaceSummary.eliminatedFarewell = farewell;

  emitEvent(room, ctx, {
    kind: 'elimination_farewell',
    racerId,
    racerName: rName,
    ownerName,
    title: `掌声欢送 · ${rName}`,
    desc: `感谢 ${ownerName} 麾下的【${rName}】全力拼搏，带着掌声光荣谢幕！`,
    tone: 'gold'
  });
  ctx.addLog(`💐 淘汰大奖赛欢送：感谢 ${ownerName} 的【${rName}】精彩拼搏，光荣谢幕！`, 'highlight');
  enterRaceResultPhase(room, ctx);
}

function enterRaceResultPhase(room, ctx) {
  const fg = room.fg;
  room.phase = 'RACE_RESULT';
  ctx.emitRoom('fg_race_end', fg.lastRaceSummary);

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
      silver: fg.silverCounts.get(p.id) || 0,
      spectatorBadges: fg.spectatorWallet.get(p.id)?.badges || 0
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
  const cfg = getModeConfig(room);
  if (room.phase !== 'RACE_RESULT') return;
  clearPhaseAndPromptTimers(room);

  if (fg.raceIndex + 1 >= cfg.totalRaces) {
    const standings = getStandings(room);
    const champ = standings[0];
    ctx.finishGame({
      winnerTeam: 'champion',
      winnerId: champ?.id || null,
      reason: `${cfg.totalRaces} 场总分 ${champ?.score || 0} 分（🥇${champ?.gold || 0} 🥈${champ?.silver || 0}）夺得总冠军！`,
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
  subtitle: '2–6 人密封竞拍欢乐竞速 · 天气道具接力全面升级',
  description: '42 名原创怪咖选手、密封竞拍、天气事件、道具卡、接力赛与淘汰大奖赛，累计总分夺冠！',
  icon: '🏆🏃',
  badge: '2–6 人 · 欢乐竞速',
  minPlayers: 2,
  maxPlayers: 6,
  themeClass: 'theme-freak-games',
  comingSoon: false,
  supportsBots: true,
  supportsDebug: true,
  requiresSeatToken: true,
  onPlayerKickedMidGame() {
    throw new Error('运动会保留离线座位，超时由服务端代选');
  },
  settingsSchema: [
    {
      key: 'raceMode',
      label: '赛制模式',
      options: [
        { value: 'classic', label: '经典 4 场' },
        { value: 'relay', label: '接力赛（双棒）' },
        { value: 'elimination', label: '淘汰大奖赛（5 场）' }
      ]
    },
    {
      key: 'weatherEnabled',
      label: '天气事件',
      options: [
        { value: true, label: '开启（默认）' },
        { value: false, label: '关闭' }
      ]
    },
    {
      key: 'itemsEnabled',
      label: '道具卡',
      options: [
        { value: true, label: '开启（默认）' },
        { value: false, label: '关闭' }
      ]
    },
    {
      key: 'spectatorBetEnabled',
      label: '观众竞猜',
      options: [
        { value: true, label: '开启（纪念币）' },
        { value: false, label: '关闭' }
      ]
    },
    {
      key: 'botDifficulty',
      label: '竞拍电脑难度',
      options: [
        { value: 'easy', label: '简单' },
        { value: 'normal', label: '普通' },
        { value: 'hard', label: '困难' }
      ]
    },
    {
      key: 'abilitiesEnabled',
      label: '选手能力',
      options: [
        { value: true, label: '开启（完整欢乐版）' },
        { value: false, label: '关闭（纯骰子竞速）' }
      ]
    },
    {
      key: 'promptTimeoutMs',
      label: '操作限时',
      options: [
        { value: 30000, label: '标准 30 秒' },
        { value: 15000, label: '快速 15 秒' }
      ]
    },
    {
      key: 'fastAnim',
      label: '跑动动画',
      options: [
        { value: false, label: '标准（逐格跑动）' },
        { value: true, label: '快速模式（跳过跑动）' }
      ]
    }
  ],

  getDefaultSettings(options = {}) {
    return {
      raceMode: options.fgRaceMode ?? 'classic',
      weatherEnabled: options.fgWeatherEnabled ?? true,
      itemsEnabled: options.fgItemsEnabled ?? true,
      spectatorBetEnabled: options.fgSpectatorBetEnabled ?? true,
      botDifficulty: 'normal',
      abilitiesEnabled: options.fgAbilitiesEnabled ?? true,
      promptTimeoutMs: options.fgPromptTimeoutMs ?? DEFAULT_PROMPT_TIMEOUT_MS,
      fastAnim: false,
      animSpeed: 1
    };
  },

  updateSettings(room, patch = {}) {
    if (patch.raceMode !== undefined) {
      if (!['classic', 'relay', 'elimination'].includes(patch.raceMode)) {
        throw new Error('无效的赛制模式');
      }
      room.settings.raceMode = patch.raceMode;
    }
    if (patch.weatherEnabled !== undefined) {
      room.settings.weatherEnabled = Boolean(patch.weatherEnabled);
    }
    if (patch.itemsEnabled !== undefined) {
      room.settings.itemsEnabled = Boolean(patch.itemsEnabled);
    }
    if (patch.spectatorBetEnabled !== undefined) {
      room.settings.spectatorBetEnabled = Boolean(patch.spectatorBetEnabled);
    }
    if (patch.botDifficulty !== undefined) {
      if (!['easy', 'normal', 'hard'].includes(patch.botDifficulty)) throw new Error('无效的竞拍难度');
      room.settings.botDifficulty = patch.botDifficulty;
    }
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
      fg.itemHands.set(p.id, []);
    }

    fg.auction = newAuction(seated);
    ctx.addLog('🏟️ 怪咖运动会开幕！每人 100 金币，4 轮竞拍，每轮竞得 1 名选手。', 'highlight');
    startBidding(room, ctx);
  },

  handleAction(room, player, actionName, payload = {}, ctx) {
    if (room.status !== 'playing') {
      throw new Error('当前对局未在进行中');
    }
    const fg = room.fg;
    room.lastActivityAt = Date.now();

    // Spectators CAN place commemorative virtual-coin bets!
    if (actionName === 'submit_spectator_bet') {
      submitSpectatorBet(room, player, payload, ctx);
      return { ok: true };
    }

    if (player.spectator) {
      throw new Error('观战者仅可参与观众竞猜');
    }

    switch (actionName) {
      case 'submit_bid':
        submitBid(room, ctx, player.id, payload);
        return { ok: true };

      case 'submit_lineup':
        submitLineup(room, player.id, payload.racerIds, ctx);
        return { ok: true };

      case 'submit_item_action':
        submitItemAction(room, player.id, payload, ctx);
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

      case 'eliminate_racer': {
        applyEliminationChoice(room, player.id, payload.racerId, ctx);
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
        if (fg.auction) throw new Error('竞拍期间不可调试');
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
      case 'set_weather': {
        const w = WEATHER_MAP[payload.weatherId];
        if (!w) throw new Error('未知天气 ID');
        fg.weather = { ...w };
        emitEvent(room, ctx, {
          kind: 'weather',
          weather: fg.weather,
          raceNumber: fg.raceIndex + 1,
          title: `天气切换 · ${fg.weather.name}`,
          desc: fg.weather.desc,
          tone: 'gold'
        });
        ctx.broadcastOnly();
        return { ok: true };
      }
      case 'give_item': {
        const def = ITEM_MAP[payload.itemId];
        if (!def) throw new Error('未知道具 ID');
        const pid = payload.playerId || room.hostId;
        if (!fg.itemHands.has(pid)) fg.itemHands.set(pid, []);
        const hand = fg.itemHands.get(pid);
        if (hand.length >= MAX_ITEMS_HAND) hand.shift();
        hand.push({
          uid: generateId('itm'),
          id: def.id,
          name: def.name,
          desc: def.desc,
          short: def.short,
          needsTarget: def.needsTarget,
          passive: def.passive
        });
        ctx.broadcastOnly();
        return { ok: true };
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

    if (room.phase === 'AUCTION') {
      const a = fg.auction;
      const bots = getSeatedPlayers(room).filter((p) => p.isBot && a.eligible.includes(p.id));
      const id = a.auctionId;
      if (bots.length) {
        schedule(() => {
          for (const bot of bots) {
            if (room.phase !== 'AUCTION' || a.auctionId !== id || Date.now() >= fg.phaseTimer.expiresAt) return;
            const bid = botBid(auctionView(a, bot.id), room.settings.botDifficulty, ctx.rng);
            submitBid(room, ctx, bot.id, bid);
          }
        });
      }
      return;
    }

    if (room.phase === 'LINEUP') {
      const pendingBot = getSeatedPlayers(room).find((p) => p.isBot && !fg.lineupSubmissions.has(p.id));
      if (pendingBot) {
        schedule(() => {
          const avail = getAvailableRoster(room, pendingBot.id);
          const picks = shuffleArray(avail, ctx.rng)
            .slice(0, fg.picksPerRace)
            .map((e) => e.racerId);
          submitLineup(room, pendingBot.id, picks, ctx);
        });
      }
      return;
    }

    if (room.phase === 'ITEM_PHASE' && fg.itemPhase) {
      const pendingBotId = fg.itemPhase.eligibleOwnerIds.find((pid) => {
        const p = room.players.find((pl) => pl.id === pid);
        return p?.isBot && !fg.itemPhase.selections.has(pid);
      });
      if (pendingBotId) {
        const phaseId = fg.itemPhase.id;
        schedule(() => {
          if (room.phase !== 'ITEM_PHASE' || fg.itemPhase?.id !== phaseId) return;
          const hand = fg.itemHands.get(pendingBotId) || [];
          const myRunner = fg.runners.find((r) => r.ownerId === pendingBotId && !r.finished);
          const decision = pickBotItemDecision(hand, myRunner, fg.runners, ctx.rng);
          submitItemAction(room, pendingBotId, decision, ctx);
        });
      }
      return;
    }

    if (room.phase === 'ELIMINATION_PICK' && fg.eliminationPick) {
      const owner = room.players.find((p) => p.id === fg.eliminationPick.playerId);
      if (owner?.isBot) {
        const opt = fg.eliminationPick.options[fg.eliminationPick.options.length - 1];
        if (opt) {
          schedule(() => {
            if (room.phase !== 'ELIMINATION_PICK') return;
            applyEliminationChoice(room, owner.id, opt.racerId, ctx);
            ctx.broadcast();
          });
        }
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
    const cfg = getModeConfig(room);
    const seated = getSeatedPlayers(room);
    const standings = getStandings(room);
    const mePlayer = room.players.find((p) => p.id === playerId) || null;

    const myRoster = (fg.rosters.get(playerId) || []).map((e) => ({
      ...e,
      ...(RACER_MAP[e.racerId] || {})
    }));

    const rosterCounts = {};
    for (const p of seated) {
      const r = fg.rosters.get(p.id) || [];
      const avail = cfg.mode === 'elimination' ? r.filter((e) => !e.eliminated) : r.filter((e) => !e.used && !e.eliminated);
      rosterCounts[p.id] = { total: r.length, unused: avail.length, eliminated: r.filter((e) => e.eliminated).length };
    }

    const rankings = fg.runners
      .map((r, idx) => ({ id: r.id, idx, finished: r.finished, finishRank: r.finishRank, pos: r.pos, leg: r.leg }))
      .sort((a, b) => {
        if (a.finished && b.finished) return a.finishRank - b.finishRank;
        if (a.finished) return -1;
        if (b.finished) return 1;
        if (b.leg !== a.leg) return b.leg - a.leg;
        if (b.pos !== a.pos) return b.pos - a.pos;
        return a.idx - b.idx;
      })
      .map((x) => x.id);

    const runnersView = fg.runners.map((r, idx) => {
      const base = RACER_MAP[r.racerId] || {};
      const eff = RACER_MAP[r.effectiveAbility] || base;
      const partnerDef = r.relayPartnerRacerId ? RACER_MAP[r.relayPartnerRacerId] : null;
      const ownerSeat = seated.find((p) => p.id === r.ownerId)?.seatIndex ?? idx;
      const hand = fg.itemHands.get(r.ownerId) || [];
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
        leg: r.leg,
        relayPartnerName: partnerDef?.name || null,
        pos: r.pos,
        tripped: r.tripped,
        tripTurns: r.tripTurns,
        jinxed: r.jinxed,
        rerollUsed: r.rerollUsed,
        satOutLastRace: r.satOutLastRace,
        bananaHalfNext: r.bananaHalfNext,
        springItemBoost: r.springItemBoost,
        luckyDiceItem: r.luckyDiceItem,
        abilitySilenced: r.abilitySilenced,
        cheerBoostActive: r.cheerBoostActive,
        itemCount: hand.length,
        hasAmuletPublic: false, // Keep amulet strictly private!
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

    // Secret Item Phase View (ONLY counts & own selection — zero per-seat leak!)
    const itemPhaseView = fg.itemPhase
      ? {
          id: fg.itemPhase.id,
          submittedCount: fg.itemPhase.selections.size,
          requiredCount: fg.itemPhase.eligibleOwnerIds.length,
          canSubmit:
            fg.itemPhase.eligibleOwnerIds.includes(playerId) && !fg.itemPhase.selections.has(playerId),
          mySelection: fg.itemPhase.selections.get(playerId) || null,
          expiresAt: fg.itemPhase.expiresAt,
          durationMs: fg.itemPhase.durationMs
        }
      : null;

    // Elimination Pick View
    const eliminationPickView = fg.eliminationPick
      ? {
          playerId: fg.eliminationPick.playerId,
          playerName: fg.eliminationPick.playerName,
          isMine: fg.eliminationPick.playerId === playerId,
          options: fg.eliminationPick.playerId === playerId ? fg.eliminationPick.options : [],
          expiresAt: fg.eliminationPick.expiresAt,
          durationMs: fg.eliminationPick.durationMs
        }
      : null;

    // Secret Spectator Betting View (ONLY counts & own bet until simultaneous reveal!)
    const myRunners = fg.runners.filter((r) => r.ownerId === playerId);
    const canSpectatorBet =
      spectatorBetOn(room) &&
      !fg.spectatorBets.has(playerId) &&
      ((room.phase === 'LINEUP' && Boolean(mePlayer?.spectator)) ||
        ((room.phase === 'RACE_TURN' || room.phase === 'ITEM_PHASE' || room.phase === 'ABILITY_PROMPT') &&
          fg.finishOrder.length < 2 &&
          (Boolean(mePlayer?.spectator) || (myRunners.length > 0 && myRunners.every((r) => r.finished)))));

    const myWallet = fg.spectatorWallet.get(playerId) || { coins: SPECTATOR_START_COINS, badges: 0 };
    const spectatorBetView = spectatorBetOn(room)
      ? {
          enabled: true,
          submittedCount: fg.spectatorBets.size,
          canBet: canSpectatorBet,
          myBet: fg.spectatorBets.get(playerId) || null,
          myCoins: myWallet.coins,
          myBadges: myWallet.badges,
          betAmounts: SPECTATOR_BET_AMOUNTS,
          revealed: fg.spectatorBetsRevealed,
          targets: seated.map((p) => ({ id: p.id, nickname: p.nickname, avatar: p.avatar }))
        }
      : null;

    const magicFogHasTarget =
      fg.weather?.id === 'magic_fog'
        ? fg.runners.some((r) => PROBABILITY_ABILITIES.has(r.effectiveAbility) && !r.probAbilityDisabled)
        : null;

    return {
      serverNow: Date.now(),
      freakGames: {
        raceIndex: fg.raceIndex,
        raceNumber: fg.raceIndex + 1,
        totalRaces: cfg.totalRaces,
        raceMode: cfg.mode,
        relayHandoffPos: cfg.mode === 'relay' ? RELAY_HANDOFF_POS : null,
        track: fg.track,
        weather: fg.weather,
        magicFogHasTarget,
        flowers: fg.flowers.map((f) => ({ id: f.id, pos: f.pos, ownerName: f.ownerName })),
        cupidLink: fg.cupidLink
          ? {
              aId: fg.cupidLink.aId,
              bId: fg.cupidLink.bId,
              aName: fg.cupidLink.aName,
              bName: fg.cupidLink.bName
            }
          : null,
        medals: cfg.medalPoints[fg.raceIndex] || RACE_MEDAL_POINTS[0],
        allMedalPoints: cfg.medalPoints,
        allTrackTypes: cfg.trackTypes,
        picksPerRace: fg.picksPerRace,
        lastGoldRacerName: fg.lastGoldRacerName,
        auction: auctionView(fg.auction, playerId),
        myRoster,
        myItems: itemsOn(room) ? (fg.itemHands.get(playerId) || []).map((it) => ({ ...it })) : [],
        itemPhase: itemPhaseView,
        itemsCatalog: ITEMS,
        weathersCatalog: WEATHERS,
        eliminationPick: eliminationPickView,
        spectatorBet: spectatorBetView,
        rosterCounts,
        submittedCount: fg.lineupSubmissions.size,
        totalLineupCount: seated.length,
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
    case 'cupid_pick':
      return prompt.options[Math.floor(ctx.rng() * prompt.options.length)]?.value || prompt.defaultChoice;
    case 'jinx_pick':
    case 'magnet_pick':
      return prompt.options[0]?.value || 'skip';
    case 'gambler_choice':
      return ctx.rng() < 0.65 ? 'gamble' : 'skip';
    case 'courier_gift':
      return ctx.rng() < 0.5 && prompt.options.length > 1 ? prompt.options[0].value : 'skip';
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
