import { generateId } from '../../platform/constants.js';
import {
  CARD_DEFS,
  REQUESTABLE_CARD_TYPES,
  buildInitialDeal,
  createCard,
  isCatType,
  shuffleArray
} from './cards.js';

const ALLOWED_TURN_TIMEOUTS = [30000, 60000];
const ALLOWED_NOPE_WINDOWS = [3000, 5000];
const COPIABLE_ACTIONS = new Set([
  'skip',
  'attack',
  'future',
  'shuffle',
  'favor',
  'swap',
  'peek',
  'clover',
  'pass_bomb',
  'seal',
  'coin'
]);
const SHIELDABLE_ACTIONS = new Set(['favor', 'cat_pair', 'cat_triple', 'swap', 'seal']);
const TARGET_REQUIRE_CARDS = new Set(['favor', 'cat_pair', 'cat_triple', 'swap', 'peek']);
const TARGET_NO_CARDS_NEEDED = new Set(['pass_bomb', 'seal']);

function getActionLabel(actionType, cardType, targetName, requestedCardType, isCopycat = false) {
  const prefix = isCopycat ? '用【复制猫】复制并' : '';
  switch (actionType) {
    case 'skip':
      return `${prefix}打出【跳过】`;
    case 'attack':
      return `${prefix}打出【攻击】`;
    case 'future':
      return `${prefix}打出【预见未来】`;
    case 'shuffle':
      return `${prefix}打出【洗牌】`;
    case 'favor':
      return `${prefix}对 ${targetName} 打出【索要】`;
    case 'swap':
      return `${prefix}对 ${targetName} 打出【调包】`;
    case 'peek':
      return `${prefix}对 ${targetName} 打出【透视】`;
    case 'clover':
      return `${prefix}打出【幸运草】`;
    case 'pass_bomb':
      return `${prefix}对 ${targetName} 打出【甩锅】`;
    case 'seal':
      return `${prefix}对 ${targetName} 打出【封印】`;
    case 'coin':
      return `${prefix}抛起【命运硬币】`;
    case 'cat_pair':
      return `打出双【${CARD_DEFS[cardType]?.name || '猫咪'}】向 ${targetName} 随机抽牌`;
    case 'cat_triple':
      return `打出三【${CARD_DEFS[cardType]?.name || '猫咪'}】向 ${targetName} 索要【${CARD_DEFS[requestedCardType]?.name || ''}】`;
    default:
      return `${prefix}打出功能牌`;
  }
}

function getCurrentPlayer(room) {
  return room.players[room.currentPlayerIndex] || null;
}

function getNextAlivePlayerIndex(room, fromIndex = room.currentPlayerIndex) {
  const total = room.players.length;
  for (let offset = 1; offset <= total; offset++) {
    const idx = (fromIndex + offset) % total;
    if (room.players[idx].alive && !room.players[idx].spectator) {
      return idx;
    }
  }
  return fromIndex;
}

function clearNopeTimer(room) {
  if (room.nopeTimer) {
    clearTimeout(room.nopeTimer);
    room.nopeTimer = null;
  }
}

function clearDefuseTimer(room) {
  if (room.defuseTimer) {
    clearTimeout(room.defuseTimer);
    room.defuseTimer = null;
  }
}

function clearTurnTimer(room) {
  if (room.turnTimer) {
    clearTimeout(room.turnTimer);
    room.turnTimer = null;
  }
  room.turnWatch = null;
}

function clearFavorTimer(room) {
  if (room.favorTimer) {
    clearTimeout(room.favorTimer);
    room.favorTimer = null;
  }
}

function clearBotTimer(room) {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
}

function clearShieldTimer(room) {
  if (room.shieldTimer) {
    clearTimeout(room.shieldTimer);
    room.shieldTimer = null;
  }
}

function clearCloverTimer(room) {
  if (room.cloverTimer) {
    clearTimeout(room.cloverTimer);
    room.cloverTimer = null;
  }
}

function clearTimers(room) {
  clearNopeTimer(room);
  clearDefuseTimer(room);
  clearTurnTimer(room);
  clearFavorTimer(room);
  clearShieldTimer(room);
  clearCloverTimer(room);
  clearBotTimer(room);
}

function cardEffect(ctx, effect, stage, playerId, details) {
  ctx.emitRoom('card_effect', { effect, stage, playerId, ts: Date.now(), ...details });
}

function resolveCloverEffect(ctx, playerId, outcome, keptCount = 0, returnedCount = 0, position = null) {
  cardEffect(ctx, 'clover', 'resolved', playerId, { outcome, keptCount, returnedCount, position });
}

// Expose only the active step's deadline. Neither the safe cards nor the
// remaining bomb queue belongs to the shared seat display.
function cloverStatus(room, playerId, serverNow) {
  const pc = room.pendingClover;
  if (!pc || pc.playerId !== playerId || room.status !== 'playing') return null;
  const defusing = room.phase === 'DEFUSE_PENDING' && room.pendingDefuse?.afterDefuse === 'clover';
  if (!defusing && room.phase !== 'CLOVER_PENDING') return null;
  const { durationMs, expiresAt } = defusing ? room.pendingDefuse : pc;
  return { id: pc.id, stage: defusing ? 'defuse' : 'choose', durationMs, expiresAt, serverNow };
}

function clearSeal(player, ctx) {
  if (!player?.sealed) return;
  player.sealed = false;
  cardEffect(ctx, 'seal', 'resolved', player.id, { turns: 0 });
}

function advanceTurn(room, nextTurns, ctx) {
  clearSeal(getCurrentPlayer(room), ctx);
  const nextIdx = getNextAlivePlayerIndex(room, room.currentPlayerIndex);
  room.currentPlayerIndex = nextIdx;
  const nextPlayer = room.players[nextIdx];
  const bonus = nextPlayer?.extraPendingTurns || 0;
  if (nextPlayer && bonus > 0) {
    nextPlayer.extraPendingTurns = 0;
    cardEffect(ctx, 'pass_bomb', 'resolved', nextPlayer.id, { turns: bonus });
  }
  room.turnsRemaining = nextTurns + bonus;
  room.botActionsThisTurn = 0;
  room.copycatUsedThisTurn = false;
  if (nextPlayer) {
    nextPlayer.peekedThisTurn = false;
    nextPlayer.knownTopBomb = false;
  }
  const extra = room.turnsRemaining > 1 ? `（待行动 ×${room.turnsRemaining}！）` : '';
  const sealNote = nextPlayer?.sealed ? ' 🔒[封印中·只能抽牌]' : '';
  ctx.addLog(`👉 轮到 ${nextPlayer.avatar} ${nextPlayer.nickname} 行动${extra}${sealNote}`, 'turn');
}

function consumeTurnOrAdvance(room, ctx) {
  const cur = getCurrentPlayer(room);
  if (cur && cur.sealed) {
    clearSeal(cur, ctx);
    ctx.addLog(`🔓 ${cur.avatar} ${cur.nickname} 的【封印】已自动解除`, 'info');
  }
  room.turnsRemaining -= 1;
  if (room.turnsRemaining <= 0) {
    advanceTurn(room, 1, ctx);
  } else {
    room.botActionsThisTurn = 0;
    room.copycatUsedThisTurn = false;
    if (cur) {
      cur.peekedThisTurn = false;
      cur.knownTopBomb = false;
    }
    ctx.addLog(
      `⚡ ${cur.avatar} ${cur.nickname} 仍需继续行动（待行动 ×${room.turnsRemaining}）`,
      'warn'
    );
  }
}

function startTurnTimer(room, ctx) {
  clearTurnTimer(room);
  if (room.status !== 'playing' || room.phase !== 'PLAYER_TURN') return;
  const cur = getCurrentPlayer(room);
  if (!cur || !cur.alive) return;

  const durationMs = room.settings.turnTimeoutMs;
  const token = generateId('turn');
  const expiresAt = Date.now() + durationMs;
  room.turnWatch = {
    token,
    playerId: cur.id,
    playerName: cur.nickname,
    expiresAt,
    durationMs
  };

  room.turnTimer = setTimeout(() => {
    if (!ctx.isRoomAlive()) return;
    if (room.status !== 'playing' || room.phase !== 'PLAYER_TURN') return;
    if (!room.turnWatch || room.turnWatch.token !== token) return;

    const active = getCurrentPlayer(room);
    if (!active || active.id !== cur.id || !active.alive) return;

    clearTurnTimer(room);
    const secLabel = Math.round(durationMs / 1000);
    const reasonText = active.connected
      ? `回合超时（${secLabel}秒）`
      : `断线超时（${secLabel}秒）`;
    ctx.addLog(
      `⏱️ ${active.avatar} ${active.nickname} ${reasonText}，系统自动替其抽 1 张牌结束回合`,
      'warn'
    );
    performDrawForPlayer(room, active, ctx, { isAuto: true });
  }, durationMs);
}

function startFavorTimer(room, ctx) {
  clearFavorTimer(room);
  if (room.status !== 'playing' || room.phase !== 'WAITING_FAVOR' || !room.pendingFavor) {
    return;
  }
  const durationMs = room.settings.turnTimeoutMs;
  const targetId = room.pendingFavor.targetId;
  const favorToken = generateId('fav');
  room.pendingFavor.token = favorToken;
  room.pendingFavor.expiresAt = Date.now() + durationMs;

  room.favorTimer = setTimeout(() => {
    if (!ctx.isRoomAlive()) return;
    if (
      room.status !== 'playing' ||
      room.phase !== 'WAITING_FAVOR' ||
      room.pendingFavor?.token !== favorToken
    ) {
      return;
    }
    const target = room.players.find((p) => p.id === targetId);
    if (!target || !target.alive || target.hand.length === 0) {
      room.pendingFavor = null;
      room.phase = 'PLAYER_TURN';
      startTurnTimer(room, ctx);
      ctx.broadcast();
      return;
    }
    const randCard = target.hand[Math.floor(ctx.rng() * target.hand.length)];
    ctx.addLog(
      `⏱️ ${target.avatar} ${target.nickname} 选牌超时，系统自动随机交出 1 张手牌`,
      'warn'
    );
    completeFavorTransfer(room, target, randCard.id, ctx);
  }, durationMs);
}

function validateTargetPlayer(room, actor, targetPlayerId, requireCards = false) {
  if (!targetPlayerId) throw new Error('请选择一名目标玩家');
  const target = room.players.find((p) => p.id === targetPlayerId);
  if (!target) throw new Error('目标玩家不存在');
  if (target.id === actor.id) throw new Error('不能选择自己作为目标');
  if (target.spectator || !target.alive) throw new Error('目标玩家已出局或正在观战');
  if (requireCards && target.hand.length === 0) {
    throw new Error(`${target.nickname} 当前没有手牌，无法作为目标`);
  }
  return target;
}

function scheduleNopeResolution(room, ctx) {
  clearNopeTimer(room);
  const pendingId = room.pendingAction?.id;
  const nopeMs = room.settings.nopeWindowMs;
  room.nopeTimer = setTimeout(() => {
    if (room.phase === 'NOPE_WINDOW' && room.pendingAction?.id === pendingId) {
      resolvePendingAction(room, ctx);
    }
  }, nopeMs);
}

function executePlayCardsForPlayer(room, player, payload, ctx) {
  const { cardIds = [], targetPlayerId = null, requestedCardType = null } = payload;

  if (room.status !== 'playing' || room.phase !== 'PLAYER_TURN') {
    throw new Error('当前阶段无法出牌');
  }
  if (player.spectator || !player.alive) {
    throw new Error('观战或已出局玩家无法出牌');
  }
  if (getCurrentPlayer(room)?.id !== player.id) {
    throw new Error('还没轮到你的回合');
  }
  if (player.sealed) {
    throw new Error('🔒 你正处于【封印】状态，本回合不能出功能牌，只能抽牌结束');
  }
  if (!Array.isArray(cardIds) || cardIds.length === 0) {
    throw new Error('请先选择要打出的手牌');
  }
  if (new Set(cardIds).size !== cardIds.length) {
    throw new Error('手牌选择重复');
  }

  const cards = cardIds.map((cid) => {
    const found = player.hand.find((c) => c.id === cid);
    if (!found) throw new Error('手牌中不存在所选卡牌');
    return found;
  });

  let actionType = null;
  let mainCardType = cards[0].type;
  let targetPlayer = null;
  let isCopycat = false;
  let copiedActionName = null;

  if (cards.length === 1) {
    const card = cards[0];
    if (!CARD_DEFS[card.type]?.playableSingle) {
      if (isCatType(card.type)) {
        throw new Error('猫咪牌单张无效果，需凑齐 2 张或 3 张相同图案打出');
      }
      if (card.type === 'nope') {
        throw new Error('【否决】仅可在功能牌/猫咪组合打出后的否决窗口内使用');
      }
      if (card.type === 'shield') {
        throw new Error('【护盾】为被动牌，在被索要/偷牌/调包/封印时可打出来抵消');
      }
      if (card.type === 'defuse') {
        throw new Error('【拆除】仅在抽到爆炸猫时使用');
      }
      throw new Error('该卡牌无法单独打出');
    }
    if (card.type === 'copycat') {
      if (room.copycatUsedThisTurn) {
        throw new Error('一回合内【复制猫】效果最多只能触发 1 次');
      }
      if (!room.lastPlayedFunctional || !COPIABLE_ACTIONS.has(room.lastPlayedFunctional.actionType)) {
        throw new Error('当前没有可复制的上一张功能牌（不能复制拆除/爆炸猫/复制猫）');
      }
      isCopycat = true;
      actionType = room.lastPlayedFunctional.actionType;
      copiedActionName = CARD_DEFS[actionType]?.name || actionType;
    } else {
      actionType = card.type;
    }

    if (actionType === 'pass_bomb' && room.turnsRemaining < 2) {
      throw new Error('仅当你的待行动次数 ≥ 2 时才能打出【甩锅】');
    }
    if (actionType === 'seal') {
      const aliveCount = room.players.filter((p) => p.alive && !p.spectator).length;
      if (aliveCount <= 2) {
        throw new Error('场上仅剩 2 名玩家时不能使用【封印】');
      }
    }
    if (TARGET_REQUIRE_CARDS.has(actionType)) {
      targetPlayer = validateTargetPlayer(room, player, targetPlayerId, true);
    } else if (TARGET_NO_CARDS_NEEDED.has(actionType)) {
      targetPlayer = validateTargetPlayer(room, player, targetPlayerId, false);
    }
  } else if (cards.length === 2) {
    if (!cards.every((c) => isCatType(c.type) && c.type === cards[0].type)) {
      throw new Error('打出 2 张牌时，必须是 2 张相同图案的猫咪牌');
    }
    actionType = 'cat_pair';
    targetPlayer = validateTargetPlayer(room, player, targetPlayerId, true);
  } else if (cards.length === 3) {
    if (!cards.every((c) => isCatType(c.type) && c.type === cards[0].type)) {
      throw new Error('打出 3 张牌时，必须是 3 张相同图案的猫咪牌');
    }
    actionType = 'cat_triple';
    targetPlayer = validateTargetPlayer(room, player, targetPlayerId, true);
    if (!requestedCardType || !REQUESTABLE_CARD_TYPES.includes(requestedCardType)) {
      throw new Error('请选择要指定索要的卡牌类型');
    }
  } else {
    throw new Error('一次只能打出 1 张功能牌，或 2–3 张相同猫咪牌');
  }

  const idSet = new Set(cardIds);
  player.hand = player.hand.filter((c) => !idSet.has(c.id));
  room.discardPile.push(...cards);

  const actionLabel = getActionLabel(
    actionType,
    mainCardType,
    targetPlayer ? targetPlayer.nickname : '',
    requestedCardType,
    isCopycat
  );

  // Record last played functional card (cannot copy defuse/bomb/copycat/nope/shield)
  if (!isCopycat && COPIABLE_ACTIONS.has(actionType)) {
    room.lastPlayedFunctional = {
      actionType,
      name: CARD_DEFS[actionType]?.name || actionType,
      needsTarget: TARGET_REQUIRE_CARDS.has(actionType) || TARGET_NO_CARDS_NEEDED.has(actionType),
      requireCards: TARGET_REQUIRE_CARDS.has(actionType)
    };
  }
  if (isCopycat) {
    room.copycatUsedThisTurn = true;
  }

  // Visual target for attack is the next alive player
  const visualTarget =
    targetPlayer ||
    (actionType === 'attack'
      ? room.players[getNextAlivePlayerIndex(room, room.currentPlayerIndex)]
      : null);

  const nopeMs = room.settings.nopeWindowMs;
  const nopeSecLabel = Math.round(nopeMs / 1000);

  clearTurnTimer(room);
  room.phase = 'NOPE_WINDOW';
  room.pendingAction = {
    id: generateId('act'),
    actionType,
    mainCardType,
    isCopycat,
    copiedActionName,
    actionLabel,
    actorId: player.id,
    actorName: player.nickname,
    targetId: targetPlayer ? targetPlayer.id : null,
    targetName: targetPlayer ? targetPlayer.nickname : null,
    requestedCardType: actionType === 'cat_triple' ? requestedCardType : null,
    cardIds,
    nopeCount: 0,
    nopeHistory: [],
    durationMs: nopeMs,
    expiresAt: Date.now() + nopeMs
  };

  ctx.addLog(
    `${player.avatar} ${player.nickname} ${actionLabel}（${nopeSecLabel} 秒否决窗口开启）`,
    'action'
  );
  ctx.emitRoom('card_played', {
    actorId: player.id,
    actorName: player.nickname,
    actorAvatar: player.avatar,
    actionType,
    mainCardType,
    card: CARD_DEFS[mainCardType] ? { ...CARD_DEFS[mainCardType] } : null,
    cardCount: cards.length,
    actionLabel,
    isCopycat,
    copiedActionName,
    targetId: visualTarget ? visualTarget.id : null,
    targetName: visualTarget ? visualTarget.nickname : null
  });

  scheduleNopeResolution(room, ctx);
  ctx.broadcast();
}

function executePlayNopeForPlayer(room, player, cardId, ctx) {
  if (room.status !== 'playing' || room.phase !== 'NOPE_WINDOW' || !room.pendingAction) {
    throw new Error('当前不在否决窗口期（拆除与爆炸猫不能被否决）');
  }
  if (player.spectator || !player.alive) {
    throw new Error('已出局或观战玩家不能打出否决');
  }

  const nopeIdx = cardId
    ? player.hand.findIndex((c) => c.id === cardId && c.type === 'nope')
    : player.hand.findIndex((c) => c.type === 'nope');
  if (nopeIdx === -1) {
    throw new Error('你手里没有【否决】牌');
  }

  const [nopeCard] = player.hand.splice(nopeIdx, 1);
  room.discardPile.push(nopeCard);

  const nopeMs = room.settings.nopeWindowMs;
  room.pendingAction.nopeCount += 1;
  room.pendingAction.nopeHistory.push({
    playerId: player.id,
    playerName: player.nickname,
    avatar: player.avatar,
    nopeNumber: room.pendingAction.nopeCount
  });
  room.pendingAction.durationMs = nopeMs;
  room.pendingAction.expiresAt = Date.now() + nopeMs;

  const cancelled = room.pendingAction.nopeCount % 2 === 1;
  ctx.addLog(
    cancelled
      ? `🚫 ${player.avatar} ${player.nickname} 打出【否决】（第 ${room.pendingAction.nopeCount} 张）！原操作暂被取消`
      : `💥 ${player.avatar} ${player.nickname} 反手打出【否决】（第 ${room.pendingAction.nopeCount} 张）！抵消否决，原操作恢复生效`,
    'nope'
  );
  ctx.emitRoom('nope_played', {
    playerId: player.id,
    nopeCount: room.pendingAction.nopeCount,
    cancelled
  });

  scheduleNopeResolution(room, ctx);
  ctx.broadcast();
}

function resolveShieldWindow(room, useShield, ctx) {
  clearShieldTimer(room);
  const ps = room.pendingShield;
  if (!ps) return;
  room.pendingShield = null;

  const target = room.players.find((p) => p.id === ps.targetId);
  if (useShield && target && target.alive && !target.spectator) {
    const shieldIdx = target.hand.findIndex((c) => c.type === 'shield');
    if (shieldIdx !== -1) {
      const [shieldCard] = target.hand.splice(shieldIdx, 1);
      room.discardPile.push(shieldCard);
      ctx.addLog(
        `🛡️ ${target.avatar} ${target.nickname} 打出【护盾】，成功抵消了 ${ps.actorName} 的攻击效果！`,
        'success'
      );
      ctx.emitRoom('shield_blocked', {
        blockerId: target.id,
        blockerName: target.nickname,
        attackerId: ps.actorId,
        attackerName: ps.actorName,
        actionLabel: ps.actionLabel
      });
      room.phase = 'PLAYER_TURN';
      startTurnTimer(room, ctx);
      ctx.broadcast();
      return;
    }
  }

  executeResolvedEffect(room, ps.pending, ctx);
}

function startCloverTimer(room, ctx) {
  clearCloverTimer(room);
  if (room.status !== 'playing' || room.phase !== 'CLOVER_PENDING' || !room.pendingClover) return;
  const cloverId = room.pendingClover.id;
  const durationMs = 30000;
  room.pendingClover.expiresAt = Date.now() + durationMs;
  room.pendingClover.durationMs = durationMs;
  room.cloverTimer = setTimeout(() => {
    if (!ctx.isRoomAlive() || room.phase !== 'CLOVER_PENDING' || room.pendingClover?.id !== cloverId) return;
    const player = room.players.find((p) => p.id === room.pendingClover.playerId);
    if (!player || !player.alive) {
      room.pendingClover = null;
      room.phase = 'PLAYER_TURN';
      startTurnTimer(room, ctx);
      ctx.broadcast();
      return;
    }
    const first = room.pendingClover.safeCards[0];
    completeClover(room, player, first ? first.id : null, 'top', ctx, 'timeout');
  }, durationMs);
}

function continueCloverFlow(room, player, ctx) {
  const pc = room.pendingClover;
  if (!pc || !player || !player.alive) {
    room.pendingClover = null;
    if (room.status === 'playing') {
      room.phase = 'PLAYER_TURN';
      startTurnTimer(room, ctx);
      ctx.broadcast();
    }
    return;
  }

  if (pc.remainingBombs.length > 0) {
    const bomb = pc.remainingBombs.shift();
    handleDrawnBomb(room, player, bomb, ctx, { afterDefuse: 'clover' });
    return;
  }

  if (pc.safeCards.length === 0) {
    resolveCloverEffect(ctx, player.id, 'no_safe');
    room.pendingClover = null;
    room.phase = 'PLAYER_TURN';
    startTurnTimer(room, ctx);
    ctx.broadcast();
    return;
  }

  room.phase = 'CLOVER_PENDING';
  startCloverTimer(room, ctx);
  ctx.broadcast();
}

function completeClover(room, player, keepCardId, putBackPosition, ctx, outcome = 'chosen') {
  const pc = room.pendingClover;
  if (!pc || pc.playerId !== player.id) throw new Error('当前没有待处理的幸运草');
  const pos = putBackPosition === 'bottom' ? 'bottom' : 'top';
  const safe = [...pc.safeCards];
  let kept = null;
  let returned = [];

  if (safe.length === 2) {
    const idx = safe.findIndex((c) => c.id === keepCardId);
    if (idx === -1) throw new Error('请选择 1 张要留下的卡牌');
    kept = safe.splice(idx, 1)[0];
    returned = safe;
  } else if (safe.length === 1) {
    if (keepCardId && safe[0].id === keepCardId) {
      kept = safe[0];
    } else {
      returned = safe;
    }
  }

  clearCloverTimer(room);
  if (kept) player.hand.push(kept);
  for (const rCard of returned) {
    if (pos === 'top') room.deck.unshift(rCard);
    else room.deck.push(rCard);
  }

  room.pendingClover = null;
  room.phase = 'PLAYER_TURN';
  resolveCloverEffect(ctx, player.id, outcome, kept ? 1 : 0, returned.length, returned.length ? pos : null);
  ctx.addLog(
    `🍀 ${player.avatar} ${player.nickname} 完成了【幸运草】抉择${
      returned.length > 0 ? `（将 1 张牌放回牌堆${pos === 'top' ? '顶部' : '底部'}）` : ''
    }`,
    'action'
  );
  if (kept) {
    ctx.emitPrivate(player.id, 'toast_info', {
      text: `🍀 你留下了【${kept.name} ${kept.emoji}】${
        returned.length > 0 ? `，另 1 张已放回牌堆${pos === 'top' ? '顶部' : '底部'}` : ''
      }`
    });
  }
  startTurnTimer(room, ctx);
  ctx.broadcast();
}

function resolvePendingAction(room, ctx) {
  clearNopeTimer(room);
  const pending = room.pendingAction;
  if (!pending) return;
  room.pendingAction = null;

  const target = pending.targetId
    ? room.players.find((p) => p.id === pending.targetId)
    : null;

  if (pending.nopeCount % 2 === 1) {
    ctx.addLog(`❌ ${pending.actorName} 的操作已被【否决】取消！`, 'nope');
    ctx.emitRoom('action_cancelled', {
      actorId: pending.actorId,
      actorName: pending.actorName,
      actionType: pending.actionType,
      mainCardType: pending.mainCardType,
      nopeCount: pending.nopeCount
    });
    room.phase = 'PLAYER_TURN';
    startTurnTimer(room, ctx);
    ctx.broadcast();
    return;
  }

  // Open 5s Shield Response Window if target holds a Shield card
  if (
    SHIELDABLE_ACTIONS.has(pending.actionType) &&
    target &&
    target.alive &&
    !target.spectator &&
    target.hand.some((c) => c.type === 'shield')
  ) {
    const shieldMs = ctx.options.shieldWindowMs ?? 5000;
    const shieldId = generateId('shd');
    const expiresAt = Date.now() + shieldMs;
    room.phase = 'SHIELD_WINDOW';
    room.pendingShield = {
      id: shieldId,
      actorId: pending.actorId,
      actorName: pending.actorName,
      targetId: target.id,
      targetName: target.nickname,
      actionType: pending.actionType,
      actionLabel: pending.actionLabel,
      mainCardType: pending.mainCardType,
      pending,
      durationMs: shieldMs,
      expiresAt
    };
    ctx.addLog(
      `🛡️ ${target.avatar} ${target.nickname} 正在决定是否打出【护盾】抵消（${Math.round(shieldMs / 1000)} 秒）...`,
      'warn'
    );
    ctx.emitPrivate(target.id, 'target_alert', {
      type: 'shield',
      title: `🛡️ ${pending.actorName} 正在针对你！`,
      desc: `${pending.actionLabel} — 点击打出【护盾】即可抵消`,
      expiresAt,
      durationMs: shieldMs
    });
    clearShieldTimer(room);
    room.shieldTimer = setTimeout(() => {
      if (room.phase === 'SHIELD_WINDOW' && room.pendingShield?.id === shieldId) {
        resolveShieldWindow(room, false, ctx);
      }
    }, shieldMs);
    ctx.broadcast();
    return;
  }

  executeResolvedEffect(room, pending, ctx);
}

function executeResolvedEffect(room, pending, ctx) {
  const actor = room.players.find((p) => p.id === pending.actorId);
  const target = pending.targetId
    ? room.players.find((p) => p.id === pending.targetId)
    : null;

  switch (pending.actionType) {
    case 'skip': {
      ctx.addLog(`⏭️ ${actor.avatar} ${actor.nickname} 跳过了抽牌阶段`, 'action');
      room.phase = 'PLAYER_TURN';
      consumeTurnOrAdvance(room, ctx);
      startTurnTimer(room, ctx);
      break;
    }

    case 'attack': {
      const nextTurns = room.turnsRemaining + 1;
      room.phase = 'PLAYER_TURN';
      const nextIdx = getNextAlivePlayerIndex(room, room.currentPlayerIndex);
      const nextPlayer = room.players[nextIdx];
      ctx.addLog(
        `⚡ ${actor.avatar} ${actor.nickname} 发动攻击！${nextPlayer.avatar} ${nextPlayer.nickname} 待行动回合变为 ×${nextTurns}！`,
        'warn'
      );
      advanceTurn(room, nextTurns, ctx);
      ctx.emitRoom('player_attacked', {
        attackerId: actor.id,
        attackerName: actor.nickname,
        victimId: nextPlayer.id,
        victimName: nextPlayer.nickname,
        turnsRemaining: nextTurns
      });
      startTurnTimer(room, ctx);
      break;
    }

    case 'future': {
      const topCards = room.deck.slice(0, 3);
      if (actor.isBot) {
        actor.knownTopBomb = topCards[0]?.type === 'bomb';
      }
      ctx.addLog(`🔮 ${actor.avatar} ${actor.nickname} 查看了未来`, 'action');
      room.phase = 'PLAYER_TURN';
      if (!actor.isBot) {
        ctx.emitPrivate(actor.id, 'future_peek', { cards: topCards });
      }
      startTurnTimer(room, ctx);
      break;
    }

    case 'shuffle': {
      room.deck = shuffleArray(room.deck, ctx.rng);
      for (const p of room.players) p.knownTopBomb = false;
      ctx.addLog(`🔀 ${actor.avatar} ${actor.nickname} 洗混了牌堆！`, 'action');
      room.phase = 'PLAYER_TURN';
      startTurnTimer(room, ctx);
      break;
    }

    case 'favor': {
      if (!target || !target.alive || target.hand.length === 0) {
        ctx.addLog(`🤝 索要目标已无手牌，索要落空`, 'info');
        room.phase = 'PLAYER_TURN';
        startTurnTimer(room, ctx);
        break;
      }
      room.phase = 'WAITING_FAVOR';
      room.pendingFavor = {
        requesterId: actor.id,
        requesterName: actor.nickname,
        targetId: target.id,
        targetName: target.nickname
      };
      ctx.addLog(
        `🤝 等待 ${target.avatar} ${target.nickname} 选出 1 张手牌交给 ${actor.nickname}...`,
        'action'
      );
      startFavorTimer(room, ctx);
      ctx.emitPrivate(target.id, 'target_alert', {
        type: 'favor',
        title: `🤝 ${actor.nickname} 向你发起了【索要】！`,
        desc: '请尽快选择 1 张手牌交给对方（超时自动随机交出）',
        expiresAt: room.pendingFavor.expiresAt,
        durationMs: room.settings.turnTimeoutMs
      });
      break;
    }

    case 'cat_pair': {
      room.phase = 'PLAYER_TURN';
      if (!target || !target.alive || target.hand.length === 0) {
        ctx.addLog(`🐱 目标已无手牌，双猫偷牌落空`, 'info');
        startTurnTimer(room, ctx);
        break;
      }
      const stealIdx = Math.floor(ctx.rng() * target.hand.length);
      const [stolen] = target.hand.splice(stealIdx, 1);
      actor.hand.push(stolen);
      ctx.addLog(
        `🐱 ${actor.avatar} ${actor.nickname} 使用双猫组合，从 ${target.nickname} 手中随机抽走了 1 张牌！`,
        'action'
      );
      ctx.emitRoom('card_transferred', {
        fromPlayerId: target.id,
        toPlayerId: actor.id,
        kind: 'cat_pair'
      });
      ctx.emitPrivate(actor.id, 'toast_info', {
        text: `你从 ${target.nickname} 手中随机抽到了【${stolen.name} ${stolen.emoji}】`
      });
      ctx.emitPrivate(target.id, 'toast_warn', {
        text: `${actor.nickname} 从你手中随机抽走了【${stolen.name} ${stolen.emoji}】`
      });
      ctx.emitPrivate(target.id, 'target_alert', {
        type: 'stolen',
        title: `😱 你被 ${actor.nickname} 偷牌了！`,
        desc: `失去了【${stolen.name} ${stolen.emoji}】`,
        durationMs: 3200
      });
      startTurnTimer(room, ctx);
      break;
    }

    case 'cat_triple': {
      room.phase = 'PLAYER_TURN';
      const reqName = CARD_DEFS[pending.requestedCardType]?.name || pending.requestedCardType;
      if (!target || !target.alive) {
        ctx.addLog(`🐱 目标已出局，三猫索要落空`, 'info');
        startTurnTimer(room, ctx);
        break;
      }
      const matchIdx = target.hand.findIndex((c) => c.type === pending.requestedCardType);
      if (matchIdx !== -1) {
        const [taken] = target.hand.splice(matchIdx, 1);
        actor.hand.push(taken);
        ctx.addLog(
          `🎯 ${actor.avatar} ${actor.nickname} 三猫索要成功！从 ${target.nickname} 手中拿走了【${taken.name}】`,
          'highlight'
        );
        ctx.emitRoom('card_transferred', {
          fromPlayerId: target.id,
          toPlayerId: actor.id,
          kind: 'cat_triple'
        });
        ctx.emitPrivate(actor.id, 'toast_info', {
          text: `索要成功！获得 ${target.nickname} 的【${taken.name} ${taken.emoji}】`
        });
        ctx.emitPrivate(target.id, 'toast_warn', {
          text: `你必须交出【${taken.name} ${taken.emoji}】给了 ${actor.nickname}`
        });
      } else {
        ctx.addLog(
          `💨 ${target.nickname} 手里没有【${reqName}】，${actor.nickname} 的三猫索要扑空（组合牌已消耗）`,
          'info'
        );
        ctx.emitPrivate(actor.id, 'toast_warn', {
          text: `${target.nickname} 手里没有【${reqName}】，三猫组合已消耗，什么也没拿到`
        });
        ctx.emitPrivate(target.id, 'toast_info', {
          text: `${actor.nickname} 向你指定索要【${reqName}】，但你手里没有，安全过关！`
        });
      }
      startTurnTimer(room, ctx);
      break;
    }

    case 'swap': {
      room.phase = 'PLAYER_TURN';
      const actorNonDefuse = actor ? actor.hand.filter((c) => c.type !== 'defuse') : [];
      const targetNonDefuse = target && target.alive ? target.hand.filter((c) => c.type !== 'defuse') : [];
      if (!target || !target.alive || actorNonDefuse.length === 0 || targetNonDefuse.length === 0) {
        ctx.addLog(
          `🔄 ${actor.nickname} 试图与 ${target?.nickname || '目标'}【调包】，但因一方无非拆除牌，效果落空！`,
          'info'
        );
        ctx.emitPrivate(actor.id, 'toast_warn', {
          text: '🔄 调包落空：不能调包拆除牌，且双方均需至少有 1 张非拆除手牌'
        });
        startTurnTimer(room, ctx);
        break;
      }
      const aCard = actorNonDefuse[Math.floor(ctx.rng() * actorNonDefuse.length)];
      const tCard = targetNonDefuse[Math.floor(ctx.rng() * targetNonDefuse.length)];
      actor.hand = actor.hand.filter((c) => c.id !== aCard.id);
      target.hand = target.hand.filter((c) => c.id !== tCard.id);
      actor.hand.push(tCard);
      target.hand.push(aCard);
      ctx.addLog(
        `🔄 ${actor.avatar} ${actor.nickname} 与 ${target.avatar} ${target.nickname} 各自随机交换了 1 张手牌！`,
        'action'
      );
      ctx.emitRoom('card_transferred', { fromPlayerId: target.id, toPlayerId: actor.id, kind: 'swap' });
      ctx.emitRoom('card_transferred', { fromPlayerId: actor.id, toPlayerId: target.id, kind: 'swap' });
      ctx.emitPrivate(actor.id, 'toast_info', {
        text: `🔄 调包完成：你用【${aCard.name}】换到了 ${target.nickname} 的【${tCard.name} ${tCard.emoji}】`
      });
      ctx.emitPrivate(target.id, 'toast_warn', {
        text: `🔄 调包完成：你的【${tCard.name}】被 ${actor.nickname} 换成了【${aCard.name} ${aCard.emoji}】`
      });
      ctx.emitPrivate(target.id, 'target_alert', {
        type: 'swap',
        title: `🔄 ${actor.nickname} 与你【调包】了！`,
        desc: `【${tCard.name}】⇄【${aCard.name}】`,
        durationMs: 3200
      });
      startTurnTimer(room, ctx);
      break;
    }

    case 'peek': {
      room.phase = 'PLAYER_TURN';
      if (!target || !target.alive || target.hand.length === 0) {
        ctx.addLog(`🔍 目标已无手牌，透视落空`, 'info');
        startTurnTimer(room, ctx);
        break;
      }
      const seen = target.hand[Math.floor(ctx.rng() * target.hand.length)];
      ctx.addLog(`🔍 ${actor.avatar} ${actor.nickname} 透视查看了 ${target.nickname} 的 1 张手牌`, 'action');
      if (!actor.isBot) {
        ctx.emitPrivate(actor.id, 'private_peek_card', {
          targetId: target.id,
          targetName: target.nickname,
          card: seen
        });
      }
      ctx.emitPrivate(target.id, 'toast_warn', {
        text: `🔍 ${actor.nickname} 透视查看了你的一张随机手牌（具体哪张未知）`
      });
      ctx.emitPrivate(target.id, 'target_alert', {
        type: 'peek',
        title: `🔍 你被 ${actor.nickname} 【透视】了！`,
        desc: '对方私下查看了你 1 张随机手牌（你不知道是哪张）',
        durationMs: 2800
      });
      startTurnTimer(room, ctx);
      break;
    }

    case 'clover': {
      const count = Math.min(2, room.deck.length);
      cardEffect(ctx, 'clover', 'applied', actor.id, { actorId: actor.id, drawnCount: count });
      if (count === 0) {
        resolveCloverEffect(ctx, actor.id, 'empty');
        ctx.addLog(`🍀 牌堆为空，幸运草落空`, 'info');
        room.phase = 'PLAYER_TURN';
        startTurnTimer(room, ctx);
        break;
      }
      const drawn = room.deck.splice(0, count);
      const bombs = drawn.filter((c) => c.type === 'bomb');
      const safe = drawn.filter((c) => c.type !== 'bomb');
      room.pendingClover = {
        id: generateId('clv'),
        playerId: actor.id,
        playerName: actor.nickname,
        safeCards: safe,
        remainingBombs: bombs,
        expiresAt: null,
        durationMs: 30000
      };
      ctx.addLog(`🍀 ${actor.avatar} ${actor.nickname} 发动【幸运草】，正在查看牌堆顶 ${count} 张牌...`, 'action');
      continueCloverFlow(room, actor, ctx);
      return;
    }

    case 'pass_bomb': {
      room.phase = 'PLAYER_TURN';
      if (!target || !target.alive || room.turnsRemaining < 2) {
        ctx.addLog(`↪️ 甩锅条件不再满足，效果落空`, 'info');
        startTurnTimer(room, ctx);
        break;
      }
      room.turnsRemaining -= 1;
      target.extraPendingTurns = (target.extraPendingTurns || 0) + 1;
      cardEffect(ctx, 'pass_bomb', 'applied', target.id, { actorId: actor.id, turns: target.extraPendingTurns });
      ctx.addLog(
        `↪️ ${actor.avatar} ${actor.nickname} 甩锅成功！将 1 次待行动转移给 ${target.avatar} ${target.nickname}（${target.nickname} 下次行动将额外 +${target.extraPendingTurns} 回合）`,
        'warn'
      );
      ctx.emitPrivate(target.id, 'target_alert', {
        type: 'pass_bomb',
        title: `↪️ ${actor.nickname} 把锅甩给了你！`,
        desc: `你下次行动将额外增加 1 个回合（当前累计 +${target.extraPendingTurns}）`,
        durationMs: 3400
      });
      startTurnTimer(room, ctx);
      break;
    }

    case 'seal': {
      room.phase = 'PLAYER_TURN';
      const aliveCount = room.players.filter((p) => p.alive && !p.spectator).length;
      if (!target || !target.alive || aliveCount <= 2) {
        ctx.addLog(`🔒 封印条件不再满足，效果落空`, 'info');
        startTurnTimer(room, ctx);
        break;
      }
      target.sealed = true;
      cardEffect(ctx, 'seal', 'applied', target.id, { actorId: actor.id, turns: 1 });
      ctx.addLog(
        `🔒 ${actor.avatar} ${actor.nickname} 封印了 ${target.avatar} ${target.nickname}！其下回合不能出功能牌`,
        'warn'
      );
      ctx.emitPrivate(target.id, 'target_alert', {
        type: 'seal',
        title: `🔒 你被 ${actor.nickname} 【封印】了！`,
        desc: '你下一个回合不能出功能牌，只能抽牌结束（回合结束自动解除）',
        durationMs: 3800
      });
      startTurnTimer(room, ctx);
      break;
    }

    case 'coin': {
      const isHeads = ctx.rng() < 0.5;
      ctx.emitRoom('coin_flipped', {
        actorId: actor.id,
        actorName: actor.nickname,
        result: isHeads ? 'heads' : 'tails'
      });
      if (isHeads) {
        ctx.addLog(`🪙 ${actor.avatar} ${actor.nickname} 抛出【命运硬币】→ 正面！免抽牌结束本回合`, 'success');
        room.phase = 'PLAYER_TURN';
        consumeTurnOrAdvance(room, ctx);
        startTurnTimer(room, ctx);
        break;
      } else {
        ctx.addLog(`🪙 ${actor.avatar} ${actor.nickname} 抛出【命运硬币】→ 反面！必须立即连抽 2 张牌！`, 'danger');
        room.phase = 'PLAYER_TURN';
        performDrawForPlayer(room, actor, ctx, { isAuto: false, remainingExtraDraws: 1 });
        return;
      }
    }

    default:
      room.phase = 'PLAYER_TURN';
      startTurnTimer(room, ctx);
  }

  ctx.broadcast();
}

function completeFavorTransfer(room, targetPlayer, cardId, ctx) {
  const cardIdx = targetPlayer.hand.findIndex((c) => c.id === cardId);
  if (cardIdx === -1) throw new Error('所选手牌不存在');

  const requester = room.players.find((p) => p.id === room.pendingFavor?.requesterId);
  const [given] = targetPlayer.hand.splice(cardIdx, 1);
  if (requester && requester.alive) {
    requester.hand.push(given);
  } else {
    room.discardPile.push(given);
  }

  clearFavorTimer(room);
  room.pendingFavor = null;
  room.phase = 'PLAYER_TURN';

  ctx.addLog(
    `🎁 ${targetPlayer.avatar} ${targetPlayer.nickname} 交出了 1 张手牌给 ${requester?.nickname || '对方'}`,
    'action'
  );
  if (requester) {
    ctx.emitRoom('card_transferred', {
      fromPlayerId: targetPlayer.id,
      toPlayerId: requester.id,
      kind: 'favor'
    });
    ctx.emitPrivate(requester.id, 'toast_info', {
      text: `${targetPlayer.nickname} 给了你一张【${given.name} ${given.emoji}】`
    });
  }
  ctx.emitPrivate(targetPlayer.id, 'toast_info', {
    text: `你已将【${given.name} ${given.emoji}】交给 ${requester?.nickname || '对方'}`
  });

  startTurnTimer(room, ctx);
  ctx.broadcast();
}

function handleDrawnBomb(room, player, drawn, ctx, { afterDefuse = 'normal', remainingExtraDraws = 0 } = {}) {
  const hasDefuse = player.hand.some((c) => c.type === 'defuse');
  if (hasDefuse) {
    const defuseTimeoutMs = ctx.options.defuseTimeoutMs ?? 20000;
    room.phase = 'DEFUSE_PENDING';
    const defuseId = generateId('def');
    const expiresAt = Date.now() + defuseTimeoutMs;
    room.pendingDefuse = {
      id: defuseId,
      playerId: player.id,
      playerName: player.nickname,
      bombCard: drawn,
      afterDefuse,
      remainingExtraDraws,
      expiresAt,
      durationMs: defuseTimeoutMs
    };
    ctx.addLog(
      `🚨 ${player.avatar} ${player.nickname} 抽到了【爆炸猫】！正在使用拆除牌并选择放回位置（限时 20 秒）...`,
      'danger'
    );
    ctx.emitRoom('bomb_drawn', {
      playerId: player.id,
      playerName: player.nickname,
      hasDefuse: true
    });

    clearDefuseTimer(room);
    room.defuseTimer = setTimeout(() => {
      if (
        room.status === 'playing' &&
        room.phase === 'DEFUSE_PENDING' &&
        room.pendingDefuse?.id === defuseId
      ) {
        ctx.addLog(
          `⏱️ ${player.avatar} ${player.nickname} 超过 20 秒未选择位置，爆炸猫已默认放回牌堆顶部`,
          'warn'
        );
        completeDefuse(room, player, 'top', ctx, { isAutoTimeout: true });
      }
    }, defuseTimeoutMs);

    ctx.broadcast();
    return { drawn, exploded: false, needsDefuse: true };
  }

  // No defuse -> player explodes!
  if (afterDefuse === 'clover') resolveCloverEffect(ctx, player.id, 'exploded');
  room.pendingClover = null;
  player.alive = false;
  clearSeal(player, ctx);
  player.extraPendingTurns = 0;
  room.discardPile.push(...player.hand, drawn);
  player.hand = [];

  ctx.addLog(
    `💥 ${player.avatar} ${player.nickname} 抽到了【爆炸猫】且没有拆除牌，轰然出局！手牌已弃掉，转为观战`,
    'danger'
  );
  ctx.emitRoom('player_exploded', {
    playerId: player.id,
    playerName: player.nickname,
    avatar: player.avatar
  });

  const survivors = room.players.filter((p) => p.alive && !p.spectator);
  if (survivors.length <= 1) {
    ctx.finishGame(survivors[0] || null);
    ctx.broadcastOnly();
  } else {
    room.phase = 'PLAYER_TURN';
    advanceTurn(room, 1, ctx);
    startTurnTimer(room, ctx);
    ctx.broadcast();
  }

  return { drawn, exploded: true, needsDefuse: false };
}

function performDrawForPlayer(room, player, ctx, { isAuto = false, remainingExtraDraws = 0 } = {}) {
  if (room.deck.length === 0) {
    consumeTurnOrAdvance(room, ctx);
    startTurnTimer(room, ctx);
    ctx.broadcast();
    return { drawn: null, exploded: false, needsDefuse: false };
  }

  clearTurnTimer(room);
  const drawn = room.deck.shift();

  if (drawn.type !== 'bomb') {
    player.hand.push(drawn);
    if (!isAuto) {
      ctx.addLog(`🃏 ${player.avatar} ${player.nickname} 抽了 1 张牌，安全过关`, 'info');
    }
    ctx.emitPrivate(player.id, 'card_drawn', { card: drawn });
    if (remainingExtraDraws > 0 && room.deck.length > 0 && player.alive) {
      return performDrawForPlayer(room, player, ctx, {
        isAuto,
        remainingExtraDraws: remainingExtraDraws - 1
      });
    }
    consumeTurnOrAdvance(room, ctx);
    startTurnTimer(room, ctx);
    ctx.broadcast();
    return { drawn, exploded: false, needsDefuse: false };
  }

  return handleDrawnBomb(room, player, drawn, ctx, {
    afterDefuse: 'normal',
    remainingExtraDraws
  });
}

function completeDefuse(room, player, position, ctx, { isAutoTimeout = false } = {}) {
  const validPositions = ['top', 'second', 'bottom', 'random'];
  if (!validPositions.includes(position)) {
    throw new Error('无效的放回位置');
  }

  const defuseIdx = player.hand.findIndex((c) => c.type === 'defuse');
  if (defuseIdx === -1) throw new Error('你没有拆除牌');

  clearDefuseTimer(room);

  const [defuseCard] = player.hand.splice(defuseIdx, 1);
  room.discardPile.push(defuseCard);

  const bombCard = room.pendingDefuse.bombCard;
  const afterDefuse = room.pendingDefuse.afterDefuse || 'normal';
  const remainingExtraDraws = room.pendingDefuse.remainingExtraDraws || 0;
  let insertIdx = 0;
  let privatePosLabel = '牌堆顶部';

  if (position === 'top') {
    insertIdx = 0;
    privatePosLabel = '牌堆顶部（第 1 张）';
  } else if (position === 'second') {
    insertIdx = Math.min(1, room.deck.length);
    privatePosLabel = '牌堆第二张';
  } else if (position === 'bottom') {
    insertIdx = room.deck.length;
    privatePosLabel = '牌堆底部';
  } else {
    insertIdx = Math.floor(ctx.rng() * (room.deck.length + 1));
    privatePosLabel = '随机位置';
  }

  room.deck.splice(insertIdx, 0, bombCard);
  room.pendingDefuse = null;
  room.phase = 'PLAYER_TURN';

  if (!isAutoTimeout) {
    ctx.addLog(
      `✂️ ${player.avatar} ${player.nickname} 打出【拆除】，爆炸猫已放回牌堆`,
      'success'
    );
    ctx.emitPrivate(player.id, 'toast_info', {
      text: `拆除成功！你已将爆炸猫放回【${privatePosLabel}】`
    });
  }

  ctx.emitRoom('bomb_defused', {
    playerId: player.id,
    playerName: player.nickname
  });

  if (afterDefuse === 'clover') {
    continueCloverFlow(room, player, ctx);
    return;
  }

  if (remainingExtraDraws > 0 && room.deck.length > 0 && player.alive) {
    performDrawForPlayer(room, player, ctx, {
      isAuto: false,
      remainingExtraDraws: remainingExtraDraws - 1
    });
    return;
  }

  consumeTurnOrAdvance(room, ctx);
  startTurnTimer(room, ctx);
  ctx.broadcast();
}

function pickLeastValuableCardForBot(hand) {
  if (!hand || hand.length === 0) return null;
  const catCounts = {};
  for (const c of hand) {
    if (isCatType(c.type)) catCounts[c.type] = (catCounts[c.type] || 0) + 1;
  }
  const score = (c) => {
    if (isCatType(c.type)) return catCounts[c.type] === 1 ? 1 : 4;
    switch (c.type) {
      case 'shuffle': return 2;
      case 'future': return 3;
      case 'favor': return 5;
      case 'skip': return 6;
      case 'attack': return 7;
      case 'nope': return 8;
      case 'defuse': return 10;
      default: return 5;
    }
  };
  return [...hand].sort((a, b) => score(a) - score(b))[0];
}

function executeBotTurn(room, bot, ctx) {
  try {
    if (bot.sealed) {
      performDrawForPlayer(room, bot, ctx, { isAuto: false });
      return;
    }
    const aliveTargetsWithCards = room.players.filter(
      (p) => !p.spectator && p.alive && p.id !== bot.id && p.hand.length > 0
    );
    const pickRandomTarget = () =>
      aliveTargetsWithCards.length > 0
        ? aliveTargetsWithCards[Math.floor(ctx.rng() * aliveTargetsWithCards.length)]
        : null;

    const actionsUsed = room.botActionsThisTurn || 0;
    const findCard = (type) => bot.hand.find((c) => c.type === type);

    if (bot.knownTopBomb && actionsUsed < 3) {
      const skip = findCard('skip');
      if (skip) {
        room.botActionsThisTurn = actionsUsed + 1;
        executePlayCardsForPlayer(room, bot, { cardIds: [skip.id] }, ctx);
        return;
      }
      const attack = findCard('attack');
      if (attack) {
        room.botActionsThisTurn = actionsUsed + 1;
        executePlayCardsForPlayer(room, bot, { cardIds: [attack.id] }, ctx);
        return;
      }
      const shuf = findCard('shuffle');
      if (shuf) {
        bot.knownTopBomb = false;
        room.botActionsThisTurn = actionsUsed + 1;
        executePlayCardsForPlayer(room, bot, { cardIds: [shuf.id] }, ctx);
        return;
      }
    }

    if (actionsUsed < 2) {
      const fut = findCard('future');
      if (fut && !bot.peekedThisTurn && ctx.rng() < 0.45) {
        bot.peekedThisTurn = true;
        room.botActionsThisTurn = actionsUsed + 1;
        executePlayCardsForPlayer(room, bot, { cardIds: [fut.id] }, ctx);
        return;
      }

      const catsByType = {};
      for (const c of bot.hand) {
        if (isCatType(c.type)) {
          if (!catsByType[c.type]) catsByType[c.type] = [];
          catsByType[c.type].push(c);
        }
      }
      const target = pickRandomTarget();
      if (target && ctx.rng() < 0.42) {
        for (const group of Object.values(catsByType)) {
          if (group.length >= 3) {
            room.botActionsThisTurn = actionsUsed + 1;
            executePlayCardsForPlayer(
              room,
              bot,
              {
                cardIds: group.slice(0, 3).map((c) => c.id),
                targetPlayerId: target.id,
                requestedCardType: ctx.rng() < 0.65 ? 'defuse' : 'skip'
              },
              ctx
            );
            return;
          }
          if (group.length >= 2) {
            room.botActionsThisTurn = actionsUsed + 1;
            executePlayCardsForPlayer(
              room,
              bot,
              {
                cardIds: group.slice(0, 2).map((c) => c.id),
                targetPlayerId: target.id
              },
              ctx
            );
            return;
          }
        }
      }

      const favor = findCard('favor');
      if (favor && target && ctx.rng() < 0.3) {
        room.botActionsThisTurn = actionsUsed + 1;
        executePlayCardsForPlayer(
          room,
          bot,
          { cardIds: [favor.id], targetPlayerId: target.id },
          ctx
        );
        return;
      }

      const bombsLeft = room.deck.filter((c) => c.type === 'bomb').length;
      const risk = room.deck.length > 0 ? bombsLeft / room.deck.length : 0;
      const attack = findCard('attack');
      if (attack && (room.turnsRemaining > 1 || risk >= 0.22 || ctx.rng() < 0.25)) {
        room.botActionsThisTurn = actionsUsed + 1;
        executePlayCardsForPlayer(room, bot, { cardIds: [attack.id] }, ctx);
        return;
      }

      const skip = findCard('skip');
      if (skip && (room.turnsRemaining > 1 || risk >= 0.25 || ctx.rng() < 0.2)) {
        room.botActionsThisTurn = actionsUsed + 1;
        executePlayCardsForPlayer(room, bot, { cardIds: [skip.id] }, ctx);
        return;
      }
    }

    performDrawForPlayer(room, bot, ctx, { isAuto: false });
  } catch (_) {
    if (room.status === 'playing' && room.phase === 'PLAYER_TURN') {
      performDrawForPlayer(room, bot, ctx, { isAuto: false });
    }
  }
}

export const bombCatModule = {
  id: 'bomb_cat',
  name: '拆弹猫',
  subtitle: '4–8 人桌面卡牌博弈 · 抽牌拆弹、否决反制、猫咪连击',
  badge: '4–8 人 · 经典卡牌',
  icon: '💣🐱',
  themeClass: 'theme-bomb-cat',
  minPlayers: 4,
  maxPlayers: 8,
  comingSoon: false,
  supportsBots: true,
  supportsDebug: true,
  settingsSchema: [
    {
      key: 'turnTimeoutMs',
      label: '⏱️ 回合限时',
      options: [
        { value: 60000, label: '60秒 标准' },
        { value: 30000, label: '30秒 快节奏' }
      ]
    },
    {
      key: 'nopeWindowMs',
      label: '🚫 否决窗口',
      options: [
        { value: 5000, label: '5秒 标准' },
        { value: 3000, label: '3秒 紧凑' }
      ]
    },
    {
      key: 'expansionEnabled',
      label: '✨ 扩展卡牌',
      options: [
        { value: true, label: '开启 (+8种新卡)' },
        { value: false, label: '关闭 (原版牌堆)' }
      ]
    },
    {
      key: 'fastMode',
      label: '🔥 快速模式',
      options: [
        { value: false, label: '关闭 (标准)' },
        { value: true, label: '开启 (爆炸猫 +1)' }
      ]
    }
  ],
  rulesHtml: `
    <ul>
      <li><strong>开局发牌：</strong>4–8 人对战。每人初始 8 张牌（1 张「拆除」+ 7 张随机牌）。牌堆中混入「爆炸猫」（n-1 张）与剩余 2 张拆除牌。</li>
      <li><strong>回合流程与倒计时：</strong>每名玩家有「待行动回合数」（正常为 1）。轮到你时可出任意张功能牌或猫咪组合，最后抽 1 张牌使待行动减 1，超时自动抽牌结束回合。</li>
      <li><strong>抽到爆炸猫：</strong>手里有「拆除」时自动触发拆除，20 秒内秘密选择放回顶部 / 第二张 / 底部 / 随机（超时默认放回顶部）；无「拆除」则出局弃牌并转为观战。</li>
      <li><strong>功能牌：</strong>跳过（不抽牌，待行动减 1）、攻击（不抽牌结束回合，下家待行动 = 你当前回合数 + 1）、预见未来（仅自己看牌堆顶 3 张）、洗牌、索要。</li>
      <li><strong>否决：</strong>任意存活玩家可在功能牌/猫咪组合打出后倒计时窗口内打出「否决」（不能否决拆除与爆炸猫）；多人打出按奇偶抵消。</li>
      <li><strong>猫咪牌（5 种）：</strong>单张无效果；2 张相同随机抽任意有牌玩家 1 张；3 张相同指定索要某种牌（无则扑空且照常消耗）。</li>
    </ul>
  `,

  getDefaultSettings(options = {}) {
    return {
      turnTimeoutMs:
        options.turnTimeoutMs ?? options.disconnectTimeoutMs ?? 60000,
      nopeWindowMs: options.nopeWindowMs ?? 5000,
      expansionEnabled: options.expansionEnabled ?? true,
      fastMode: options.fastMode ?? false
    };
  },

  initRoom(room) {
    room.deck = [];
    room.discardPile = [];
    room.cardSeq = 1000;
    room.currentPlayerIndex = 0;
    room.turnsRemaining = 1;
    room.botActionsThisTurn = 0;
    room.copycatUsedThisTurn = false;
    room.lastPlayedFunctional = null;
    room.pendingAction = null;
    room.pendingFavor = null;
    room.pendingDefuse = null;
    room.pendingShield = null;
    room.pendingClover = null;
    room.nopeTimer = null;
    room.defuseTimer = null;
    room.turnTimer = null;
    room.turnWatch = null;
    room.favorTimer = null;
    room.shieldTimer = null;
    room.cloverTimer = null;
    room.botTimer = null;
  },

  updateSettings(room, payload, ctx) {
    let changed = false;
    if (payload.turnTimeoutMs !== undefined) {
      const val = Number(payload.turnTimeoutMs);
      if (!ALLOWED_TURN_TIMEOUTS.includes(val)) {
        throw new Error('回合限时仅支持 30 秒或 60 秒');
      }
      if (room.settings.turnTimeoutMs !== val) {
        room.settings.turnTimeoutMs = val;
        changed = true;
      }
    }
    if (payload.nopeWindowMs !== undefined) {
      const val = Number(payload.nopeWindowMs);
      if (!ALLOWED_NOPE_WINDOWS.includes(val)) {
        throw new Error('否决窗口仅支持 3 秒或 5 秒');
      }
      if (room.settings.nopeWindowMs !== val) {
        room.settings.nopeWindowMs = val;
        changed = true;
      }
    }
    if (payload.expansionEnabled !== undefined) {
      const val = Boolean(payload.expansionEnabled);
      if (room.settings.expansionEnabled !== val) {
        room.settings.expansionEnabled = val;
        changed = true;
      }
    }
    if (payload.fastMode !== undefined) {
      const val = Boolean(payload.fastMode);
      if (room.settings.fastMode !== val) {
        room.settings.fastMode = val;
        changed = true;
      }
    }
    if (changed) {
      ctx.addLog(
        `⚙️ 房主调整了设置：回合 ${Math.round(room.settings.turnTimeoutMs / 1000)}秒 · 否决 ${Math.round(room.settings.nopeWindowMs / 1000)}秒 · 扩展卡${room.settings.expansionEnabled ? '开' : '关'} · 快速模式${room.settings.fastMode ? '开(炸弹+1)' : '关'}`,
        'system'
      );
    }
    return room.settings;
  },

  startGame(room, ctx) {
    const { hands, deck, nextSeq } = buildInitialDeal(room.players.length, ctx.rng, {
      expansionEnabled: room.settings.expansionEnabled,
      fastMode: room.settings.fastMode
    });
    room.cardSeq = nextSeq + 10;

    room.players.forEach((p, idx) => {
      p.knownTopBomb = false;
      p.peekedThisTurn = false;
      p.sealed = false;
      p.extraPendingTurns = 0;
      p.hand = hands[idx];
    });

    room.deck = deck;
    room.discardPile = [];
    room.phase = 'PLAYER_TURN';
    room.currentPlayerIndex = Math.floor(ctx.rng() * room.players.length);
    room.turnsRemaining = 1;
    room.botActionsThisTurn = 0;
    room.copycatUsedThisTurn = false;
    room.lastPlayedFunctional = null;
    room.pendingAction = null;
    room.pendingFavor = null;
    room.pendingDefuse = null;
    room.pendingShield = null;
    room.pendingClover = null;

    const firstPlayer = room.players[room.currentPlayerIndex];
    const bombCount = room.deck.filter((c) => c.type === 'bomb').length;
    ctx.addLog(
      `🎮 第 ${room.roundNumber} 局开始！共 ${room.players.length} 人（${room.settings.expansionEnabled ? '扩展牌堆' : '原版牌堆'}${room.settings.fastMode ? '·快速模式' : ''}），每人 8 张，牌堆 ${room.deck.length} 张（含 ${bombCount} 只爆炸猫）`,
      'highlight'
    );
    ctx.addLog(
      `👉 随机先手：轮到 ${firstPlayer.avatar} ${firstPlayer.nickname} 行动`,
      'turn'
    );

    startTurnTimer(room, ctx);
  },

  resetToLobby(room) {
    room.deck = [];
    room.discardPile = [];
    room.pendingAction = null;
    room.pendingFavor = null;
    room.pendingDefuse = null;
    room.players.forEach((p) => {
      p.knownTopBomb = false;
      p.peekedThisTurn = false;
      p.hand = [];
    });
  },

  clearTimers,
  startTurnTimer,

  handleAction(room, player, actionName, payload, ctx) {
    switch (actionName) {
      case 'play_cards':
        return executePlayCardsForPlayer(room, player, payload, ctx);

      case 'play_nope':
        return executePlayNopeForPlayer(room, player, payload?.cardId || null, ctx);

      case 'give_favor_card': {
        if (room.status !== 'playing' || room.phase !== 'WAITING_FAVOR' || !room.pendingFavor) {
          throw new Error('当前没有待处理的索要请求');
        }
        if (room.pendingFavor.targetId !== player.id) {
          throw new Error('当前不需要你交牌');
        }
        return completeFavorTransfer(room, player, payload?.cardId, ctx);
      }

      case 'draw_card': {
        if (room.status !== 'playing' || room.phase !== 'PLAYER_TURN') {
          throw new Error('当前阶段无法抽牌');
        }
        if (player.spectator || !player.alive) {
          throw new Error('你已出局或正在观战，无法抽牌');
        }
        if (getCurrentPlayer(room)?.id !== player.id) {
          throw new Error('还没轮到你的回合');
        }
        if (room.deck.length === 0) {
          throw new Error('牌堆已空');
        }
        return performDrawForPlayer(room, player, ctx, { isAuto: false });
      }

      case 'defuse_bomb': {
        if (room.status !== 'playing' || room.phase !== 'DEFUSE_PENDING' || !room.pendingDefuse) {
          throw new Error('当前无需拆除爆炸猫');
        }
        if (room.pendingDefuse.playerId !== player.id) {
          throw new Error('当前不是你在拆除爆炸猫');
        }
        return completeDefuse(room, player, payload?.position, ctx, { isAutoTimeout: false });
      }

      case 'respond_shield': {
        if (room.status !== 'playing' || room.phase !== 'SHIELD_WINDOW' || !room.pendingShield) {
          throw new Error('当前不在护盾响应窗口');
        }
        if (room.pendingShield.targetId !== player.id) {
          throw new Error('当前不需要你响应护盾');
        }
        return resolveShieldWindow(room, Boolean(payload?.use), ctx);
      }

      case 'resolve_clover': {
        if (room.status !== 'playing' || room.phase !== 'CLOVER_PENDING' || !room.pendingClover) {
          throw new Error('当前没有待处理的幸运草');
        }
        return completeClover(room, player, payload?.keepCardId || null, payload?.putBackPosition || 'top', ctx);
      }

      case 'debug_action': {
        if (room.hostId !== player.id) throw new Error('仅房主可使用调试功能');
        if (room.status !== 'playing') throw new Error('仅在对局进行中可使用调试功能');
        const action = payload?.action;
        switch (action) {
          case 'next_bomb': {
            const bombIdx = room.deck.findIndex((c) => c.type === 'bomb');
            if (bombIdx !== -1) {
              const [bomb] = room.deck.splice(bombIdx, 1);
              room.deck.unshift(bomb);
            } else {
              room.cardSeq += 1;
              room.deck.unshift(createCard('bomb', room.cardSeq));
            }
            ctx.addLog(`🛠️ [调试] 房主将下一张待抽牌设为了【爆炸猫】`, 'system');
            ctx.emitPrivate(player.id, 'toast_info', {
              text: '🛠️ 调试生效：牌堆顶已放置【爆炸猫】'
            });
            break;
          }
          case 'give_defuse': {
            if (!player.alive) throw new Error('你已出局，无法补牌');
            room.cardSeq += 1;
            player.hand.push(createCard('defuse', room.cardSeq));
            ctx.addLog(`🛠️ [调试] 房主给自己补充了 1 张【拆除】`, 'system');
            ctx.emitPrivate(player.id, 'toast_info', { text: '🛠️ 调试生效：已获得 1 张【拆除】' });
            break;
          }
          case 'give_nope': {
            if (!player.alive) throw new Error('你已出局，无法补牌');
            room.cardSeq += 1;
            player.hand.push(createCard('nope', room.cardSeq));
            ctx.addLog(`🛠️ [调试] 房主给自己补充了 1 张【否决】`, 'system');
            ctx.emitPrivate(player.id, 'toast_info', { text: '🛠️ 调试生效：已获得 1 张【否决】' });
            break;
          }
          case 'give_attack': {
            if (!player.alive) throw new Error('你已出局，无法补牌');
            room.cardSeq += 1;
            player.hand.push(createCard('attack', room.cardSeq));
            ctx.addLog(`🛠️ [调试] 房主给自己补充了 1 张【攻击】`, 'system');
            ctx.emitPrivate(player.id, 'toast_info', { text: '🛠️ 调试生效：已获得 1 张【攻击】' });
            break;
          }
          case 'clear_my_defuse': {
            if (!player.alive) throw new Error('你已出局');
            const removed = player.hand.filter((c) => c.type === 'defuse');
            player.hand = player.hand.filter((c) => c.type !== 'defuse');
            room.discardPile.push(...removed);
            ctx.addLog(`🛠️ [调试] 房主移除了自己手里的拆除牌（共 ${removed.length} 张）`, 'system');
            ctx.emitPrivate(player.id, 'toast_info', {
              text: `🛠️ 调试生效：已移除你手里的 ${removed.length} 张【拆除】`
            });
            break;
          }
          default: {
            if (action === 'set_turns_2') {
              room.turnsRemaining = 2;
              ctx.addLog(`🛠️ [调试] 当前待行动次数设为 ×2`, 'system');
              break;
            }
            if (action === 'give_target_shield') {
              const nextP = room.players[getNextAlivePlayerIndex(room, room.currentPlayerIndex)];
              if (nextP && nextP.alive) {
                room.cardSeq += 1;
                nextP.hand.push(createCard('shield', room.cardSeq));
                ctx.addLog(`🛠️ [调试] 给 ${nextP.nickname} 补充了 1 张【护盾】`, 'system');
              }
              break;
            }
            if (typeof action === 'string' && action.startsWith('give_')) {
              const cardType = action.slice(5);
              if (CARD_DEFS[cardType] && cardType !== 'bomb') {
                if (!player.alive) throw new Error('你已出局，无法补牌');
                room.cardSeq += 1;
                player.hand.push(createCard(cardType, room.cardSeq));
                ctx.addLog(`🛠️ [调试] 房主给自己补充了 1 张【${CARD_DEFS[cardType].name}】`, 'system');
                ctx.emitPrivate(player.id, 'toast_info', {
                  text: `🛠️ 调试生效：已获得 1 张【${CARD_DEFS[cardType].name} ${CARD_DEFS[cardType].emoji}】`
                });
                break;
              }
            }
            throw new Error('未知调试指令');
          }
        }
        ctx.broadcastOnly();
        return;
      }

      default:
        throw new Error(`未知拆弹猫指令: ${actionName}`);
    }
  },

  onPlayerKickedMidGame(room, target, ctx) {
    const wasCurrent = getCurrentPlayer(room)?.id === target.id;
    const wasDefusing =
      room.phase === 'DEFUSE_PENDING' && room.pendingDefuse?.playerId === target.id;
    const wasFavorTarget =
      room.phase === 'WAITING_FAVOR' && room.pendingFavor?.targetId === target.id;
    const wasFavorRequester =
      room.phase === 'WAITING_FAVOR' && room.pendingFavor?.requesterId === target.id;

    if (target.alive && target.hand.length > 0) {
      room.discardPile.push(...target.hand);
      target.hand = [];
    }
    target.alive = false;

    if (wasDefusing) {
      clearDefuseTimer(room);
      if (room.pendingDefuse?.bombCard) {
        room.discardPile.push(room.pendingDefuse.bombCard);
      }
      room.pendingDefuse = null;
      room.phase = 'PLAYER_TURN';
    }

    if (wasFavorTarget || wasFavorRequester) {
      clearFavorTimer(room);
      room.pendingFavor = null;
      room.phase = 'PLAYER_TURN';
    }

    const nextAliveIdBeforeRemove = wasCurrent
      ? room.players[getNextAlivePlayerIndex(room, room.currentPlayerIndex)]?.id
      : getCurrentPlayer(room)?.id;

    const targetIdx = room.players.findIndex((p) => p.id === target.id);
    if (targetIdx !== -1) {
      room.players.splice(targetIdx, 1);
    }

    let seat = 0;
    for (const p of room.players) {
      if (!p.spectator) p.seatIndex = seat++;
    }

    ctx.addLog(`👢 房主踢出了离线玩家 ${target.avatar} ${target.nickname}`, 'warn');

    const survivors = room.players.filter((p) => p.alive && !p.spectator);
    if (survivors.length <= 1) {
      ctx.finishGame(survivors[0] || null);
      ctx.broadcastOnly();
      return;
    }

    const newCurIdx = room.players.findIndex((p) => p.id === nextAliveIdBeforeRemove);
    room.currentPlayerIndex = newCurIdx !== -1 ? newCurIdx : room.players.findIndex((p) => p.alive);

    if (wasCurrent || wasDefusing) {
      room.turnsRemaining = 1;
      room.botActionsThisTurn = 0;
      const nextP = getCurrentPlayer(room);
      if (nextP) {
        ctx.addLog(`👉 轮到 ${nextP.avatar} ${nextP.nickname} 行动`, 'turn');
      }
      startTurnTimer(room, ctx);
    } else if (wasFavorTarget || wasFavorRequester) {
      startTurnTimer(room, ctx);
    }

    ctx.broadcast();
  },

  scheduleBotStep(room, ctx) {
    clearBotTimer(room);
    if (!ctx.isRoomAlive() || room.status !== 'playing') return;
    const botDelayMs = ctx.options.botDelayMs ?? 950;

    if (room.phase === 'DEFUSE_PENDING' && room.pendingDefuse) {
      const defuser = room.players.find((p) => p.id === room.pendingDefuse.playerId);
      if (defuser?.isBot && defuser.alive) {
        const expectedId = room.pendingDefuse.id;
        room.botTimer = setTimeout(() => {
          if (
            !ctx.isRoomAlive() ||
            room.phase !== 'DEFUSE_PENDING' ||
            room.pendingDefuse?.id !== expectedId
          ) {
            return;
          }
          const aliveCount = room.players.filter((p) => p.alive && !p.spectator).length;
          const r = ctx.rng();
          const pos =
            aliveCount <= 3
              ? r < 0.65 ? 'top' : 'second'
              : r < 0.45 ? 'top' : r < 0.72 ? 'second' : 'random';
          completeDefuse(room, defuser, pos, ctx, { isAutoTimeout: false });
        }, botDelayMs);
      }
      return;
    }

    if (room.phase === 'SHIELD_WINDOW' && room.pendingShield) {
      const target = room.players.find((p) => p.id === room.pendingShield.targetId);
      if (target?.isBot && target.alive) {
        const expectedId = room.pendingShield.id;
        room.botTimer = setTimeout(() => {
          if (!ctx.isRoomAlive() || room.phase !== 'SHIELD_WINDOW' || room.pendingShield?.id !== expectedId) return;
          const use = ctx.rng() < 0.72;
          resolveShieldWindow(room, use, ctx);
        }, Math.min(botDelayMs, 650));
      }
      return;
    }

    if (room.phase === 'CLOVER_PENDING' && room.pendingClover) {
      const actor = room.players.find((p) => p.id === room.pendingClover.playerId);
      if (actor?.isBot && actor.alive) {
        const expectedId = room.pendingClover.id;
        room.botTimer = setTimeout(() => {
          if (!ctx.isRoomAlive() || room.phase !== 'CLOVER_PENDING' || room.pendingClover?.id !== expectedId) return;
          const safe = room.pendingClover.safeCards;
          const keep = safe[0] ? safe[0].id : null;
          completeClover(room, actor, keep, 'top', ctx);
        }, Math.min(botDelayMs, 550));
      }
      return;
    }

    if (room.phase === 'WAITING_FAVOR' && room.pendingFavor) {
      const target = room.players.find((p) => p.id === room.pendingFavor.targetId);
      if (target?.isBot && target.alive && target.hand.length > 0) {
        const expectedToken = room.pendingFavor.token;
        room.botTimer = setTimeout(() => {
          if (
            !ctx.isRoomAlive() ||
            room.phase !== 'WAITING_FAVOR' ||
            room.pendingFavor?.token !== expectedToken
          ) {
            return;
          }
          const chosen = pickLeastValuableCardForBot(target.hand);
          if (chosen) {
            completeFavorTransfer(room, target, chosen.id, ctx);
          }
        }, Math.max(120, Math.round(botDelayMs * 0.85)));
      }
      return;
    }

    if (room.phase === 'NOPE_WINDOW' && room.pendingAction) {
      const pa = room.pendingAction;
      if (pa.nopeCount % 2 === 0) {
        const nextIdx = getNextAlivePlayerIndex(room, room.currentPlayerIndex);
        const nextPlayerId = room.players[nextIdx]?.id;
        const candidateBot = room.players.find((p) => {
          if (!p.isBot || !p.alive || p.spectator) return false;
          if (p.id === pa.actorId) return false;
          if (pa.nopeHistory.some((h) => h.playerId === p.id)) return false;
          if (!p.hand.some((c) => c.type === 'nope')) return false;
          const isVictim = pa.targetId === p.id;
          const isAttackVictim = pa.actionType === 'attack' && nextPlayerId === p.id;
          return isVictim || isAttackVictim;
        });

        if (candidateBot && ctx.rng() < 0.55) {
          const actionId = pa.id;
          const delay = Math.min(
            Math.max(100, Math.round(room.settings.nopeWindowMs * 0.35)),
            botDelayMs
          );
          room.botTimer = setTimeout(() => {
            if (
              !ctx.isRoomAlive() ||
              room.phase !== 'NOPE_WINDOW' ||
              room.pendingAction?.id !== actionId
            ) {
              return;
            }
            try {
              executePlayNopeForPlayer(room, candidateBot, null, ctx);
            } catch (_) {}
          }, delay);
        }
      }
      return;
    }

    if (room.phase === 'PLAYER_TURN') {
      const cur = getCurrentPlayer(room);
      if (cur?.isBot && cur.alive && !cur.spectator) {
        const turnToken = room.turnWatch?.token;
        room.botTimer = setTimeout(() => {
          if (
            !ctx.isRoomAlive() ||
            room.phase !== 'PLAYER_TURN' ||
            room.turnWatch?.token !== turnToken
          ) {
            return;
          }
          executeBotTurn(room, cur, ctx);
        }, botDelayMs);
      }
    }
  },

  getViewForPlayer(room, playerId) {
    const me = room.players.find((p) => p.id === playerId) || null;
    const currentPlayer =
      room.status === 'playing' ? getCurrentPlayer(room) : null;
    const nextIdx =
      room.status === 'playing'
        ? getNextAlivePlayerIndex(room, room.currentPlayerIndex)
        : -1;
    const nextPlayer =
      nextIdx !== -1 && room.players[nextIdx]?.id !== currentPlayer?.id
        ? room.players[nextIdx]
        : null;
    const topDiscard =
      room.discardPile.length > 0
        ? room.discardPile[room.discardPile.length - 1]
        : null;
    const bombsRemaining = room.deck.filter((c) => c.type === 'bomb').length;
    const serverNow = Date.now();

    return {
      deckCount: room.deck.length,
      bombsRemaining,
      discardCount: room.discardPile.length,
      topDiscard,
      currentPlayerId: currentPlayer ? currentPlayer.id : null,
      nextPlayerId: nextPlayer ? nextPlayer.id : null,
      turnsRemaining: room.turnsRemaining,
      myHand: me ? me.hand : [],
      turnTimer: room.turnWatch
        ? {
            playerId: room.turnWatch.playerId,
            playerName: room.turnWatch.playerName,
            expiresAt: room.turnWatch.expiresAt,
            durationMs: room.turnWatch.durationMs,
            serverNow
          }
        : null,
      pendingAction: room.pendingAction
        ? {
            id: room.pendingAction.id,
            actionType: room.pendingAction.actionType,
            actionLabel: room.pendingAction.actionLabel,
            actorId: room.pendingAction.actorId,
            actorName: room.pendingAction.actorName,
            targetId: room.pendingAction.targetId,
            targetName: room.pendingAction.targetName,
            requestedCardType: room.pendingAction.requestedCardType,
            requestedCardName: room.pendingAction.requestedCardType
              ? CARD_DEFS[room.pendingAction.requestedCardType]?.name
              : null,
            nopeCount: room.pendingAction.nopeCount,
            isCancelled: room.pendingAction.nopeCount % 2 === 1,
            nopeHistory: room.pendingAction.nopeHistory,
            durationMs: room.pendingAction.durationMs,
            expiresAt: room.pendingAction.expiresAt,
            serverNow
          }
        : null,
      pendingFavor: room.pendingFavor ? { ...room.pendingFavor, serverNow } : null,
      pendingShield: room.pendingShield
        ? {
            id: room.pendingShield.id,
            actorId: room.pendingShield.actorId,
            actorName: room.pendingShield.actorName,
            targetId: room.pendingShield.targetId,
            targetName: room.pendingShield.targetName,
            actionType: room.pendingShield.actionType,
            actionLabel: room.pendingShield.actionLabel,
            durationMs: room.pendingShield.durationMs,
            expiresAt: room.pendingShield.expiresAt,
            serverNow
          }
        : null,
      pendingClover:
        room.pendingClover && me && room.pendingClover.playerId === me.id
          ? {
              id: room.pendingClover.id,
              safeCards: room.pendingClover.safeCards,
              expiresAt: room.pendingClover.expiresAt,
              durationMs: room.pendingClover.durationMs,
              serverNow
            }
          : null,
      lastPlayedFunctional: room.lastPlayedFunctional ? { ...room.lastPlayedFunctional } : null,
      copycatUsedThisTurn: Boolean(room.copycatUsedThisTurn),
      myShieldCount: me ? me.hand.filter((c) => c.type === 'shield').length : 0,
      playerStatuses: Object.fromEntries(
        room.players.map((p) => [
          p.id,
          {
            sealed: Boolean(p.sealed),
            sealTurns: p.sealed ? 1 : 0,
            clover: cloverStatus(room, p.id, serverNow),
            extraPendingTurns: p.extraPendingTurns || 0
          }
        ])
      ),
      pendingDefuse: room.pendingDefuse
        ? {
            playerId: room.pendingDefuse.playerId,
            playerName: room.pendingDefuse.playerName,
            deckCount: room.deck.length,
            expiresAt: room.pendingDefuse.expiresAt,
            durationMs: room.pendingDefuse.durationMs,
            serverNow
          }
        : null
    };
  },

  getPublicMeta() {
    return {
      cards: CARD_DEFS,
      requestableTypes: REQUESTABLE_CARD_TYPES
    };
  }
};
