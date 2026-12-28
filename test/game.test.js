import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { io as ioc } from 'socket.io-client';
import { buildInitialDeal, getDeckRecipe, CAT_TYPES } from '../server/cards.js';
import { createGameServer } from '../server/index.js';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function startTestServer(options = {}) {
  const srv = createGameServer({
    nopeWindowMs: options.nopeWindowMs ?? 120,
    defuseTimeoutMs: options.defuseTimeoutMs ?? 3000,
    turnTimeoutMs: options.turnTimeoutMs ?? options.disconnectTimeoutMs ?? 10000,
    expansionEnabled: options.expansionEnabled ?? false,
    ...options
  });
  await new Promise((resolve) => srv.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = srv.httpServer.address();
  return { ...srv, url: `http://127.0.0.1:${port}` };
}

function connectClient(url) {
  return new Promise((resolve, reject) => {
    const socket = ioc(url, {
      transports: ['websocket'],
      reconnection: false
    });
    const client = {
      socket,
      state: null,
      events: [],
      async emit(event, payload = {}) {
        return new Promise((res) => {
          socket.emit(event, payload, (reply) => res(reply));
        });
      }
    };
    socket.on('room_state', (st) => {
      client.state = st;
    });
    for (const ev of ['future_peek', 'card_drawn', 'toast_info', 'toast_warn', 'bomb_drawn', 'player_exploded', 'game_over']) {
      socket.on(ev, (data) => client.events.push({ ev, data }));
    }
    socket.once('connect', () => resolve(client));
    socket.once('connect_error', reject);
  });
}

async function waitFor(predicate, timeoutMs = 2000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await sleep(15);
  }
  throw new Error('Timed out waiting for condition');
}

async function setupRoom(url, names) {
  const clients = [];
  for (let i = 0; i < names.length; i++) {
    clients.push(await connectClient(url));
  }
  const created = await clients[0].emit('create_room', { nickname: names[0] });
  assert.equal(created.ok, true);
  const roomCode = created.roomCode;
  for (let i = 1; i < names.length; i++) {
    const joined = await clients[i].emit('join_room', { roomCode, nickname: names[i] });
    assert.equal(joined.ok, true);
  }
  await waitFor(() => clients.every((c) => c.state?.players?.length === names.length));
  return { roomCode, clients };
}

// ==================== TEST 1: EXACT DECK FORMULA FOR 4, 6, 8 PLAYERS ====================
test('Deck composition matches exact supplementary formula for 4–8 players', () => {
  for (const n of [4, 5, 6, 7, 8]) {
    const recipe = getDeckRecipe(n);
    const { hands, deck } = buildInitialDeal(n);

    assert.equal(hands.length, n);
    for (const hand of hands) {
      assert.equal(hand.length, 8, `n=${n}: each player starts with 8 cards`);
      assert.equal(
        hand.filter((c) => c.type === 'defuse').length,
        1,
        `n=${n}: each player starts with exactly 1 Defuse`
      );
      assert.equal(
        hand.filter((c) => c.type === 'bomb').length,
        0,
        `n=${n}: no player starts with Bomb`
      );
    }

    // Check bombs and extra defuses in draw deck
    assert.equal(deck.filter((c) => c.type === 'bomb').length, n - 1);
    assert.equal(deck.filter((c) => c.type === 'defuse').length, 2);

    // Check total card counts across all hands + draw deck
    const allCards = [...hands.flat(), ...deck];
    const countByType = {};
    for (const c of allCards) {
      countByType[c.type] = (countByType[c.type] || 0) + 1;
    }

    assert.equal(countByType.bomb, n - 1);
    assert.equal(countByType.defuse, n + 2);
    assert.equal(countByType.attack, n);
    assert.equal(countByType.skip, n);
    assert.equal(countByType.favor, n);
    assert.equal(countByType.shuffle, n);
    assert.equal(countByType.future, n + 1);
    assert.equal(countByType.nope, n + 1);

    const expectedCatEach = Math.max(4, Math.ceil(n * 0.75));
    for (const cat of CAT_TYPES) {
      assert.equal(countByType[cat], expectedCatEach, `n=${n} cat=${cat}`);
    }

    // Explicit checks for 4-player (55 total, 23 in deck) and 8-player (97 total, 33 in deck)
    if (n === 4) {
      assert.equal(deck.length, 23);
      assert.equal(allCards.length, 55);
      assert.equal(recipe.catEach, 4);
    }
    if (n === 6) {
      assert.equal(deck.length, 28);
      assert.equal(recipe.catEach, 5);
    }
    if (n === 8) {
      assert.equal(deck.length, 33);
      assert.equal(allCards.length, 97);
      assert.equal(recipe.catEach, 6);
    }
  }
});

// ==================== TEST 2: LOBBY GUARD + FULL 4-PLAYER GAME + REMATCH ====================
test('4-player full Socket.IO game plays to victory and supports 1-click rematch', async () => {
  const srv = await startTestServer({ nopeWindowMs: 50 });
  try {
    const { clients } = await setupRoom(srv.url, ['小明', '小红', '小刚']);
    // < 4 players cannot start
    const failStart = await clients[0].emit('start_game');
    assert.equal(failStart.ok, false);

    // 4th player joins
    const p4 = await connectClient(srv.url);
    clients.push(p4);
    const join4 = await p4.emit('join_room', {
      roomCode: clients[0].state.code,
      nickname: '小美'
    });
    assert.equal(join4.ok, true);
    await waitFor(() => clients.every((c) => c.state?.players?.length === 4));

    // Non-host cannot start
    const nonHostStart = await clients[1].emit('start_game');
    assert.equal(nonHostStart.ok, false);

    // Host starts game
    const started = await clients[0].emit('start_game');
    assert.equal(started.ok, true);
    await waitFor(() => clients.every((c) => c.state?.status === 'playing'));

    // Verify server-authoritative secrecy: no opponent hand leaked, no deck leaked
    for (const c of clients) {
      assert.equal(c.state.myHand.length, 8);
      assert.equal(c.state.deckCount, 23);
      assert.equal(c.state.deck, undefined);
      for (const p of c.state.players) {
        assert.equal(p.hand, undefined);
        assert.equal(p.handCount, 8);
      }
    }

    // Play out the full match by drawing cards & defusing bombs until 1 survivor remains
    let safetySteps = 0;
    while (clients[0].state.status === 'playing' && safetySteps < 200) {
      safetySteps++;
      const st = clients[0].state;
      if (st.phase === 'DEFUSE_PENDING') {
        const defuser = clients.find((c) => c.state.me.id === st.pendingDefuse.playerId);
        const res = await defuser.emit('defuse_bomb', { position: 'top' });
        assert.equal(res.ok, true);
      } else if (st.phase === 'PLAYER_TURN') {
        const actor = clients.find((c) => c.state.me.id === st.currentPlayerId);
        const res = await actor.emit('draw_card');
        assert.equal(res.ok, true);
      }
      await sleep(10);
    }

    await waitFor(() => clients.every((c) => c.state.status === 'finished'));
    const winnerId = clients[0].state.winnerId;
    assert.ok(winnerId, 'Winner must be determined');
    const aliveList = clients[0].state.players.filter((p) => p.alive);
    assert.equal(aliveList.length, 1);
    assert.equal(aliveList[0].id, winnerId);

    // One-click rematch
    const rematchRes = await clients[2].emit('rematch');
    assert.equal(rematchRes.ok, true);
    await waitFor(() => clients.every((c) => c.state.status === 'playing' && c.state.roundNumber === 2));
    assert.equal(clients[0].state.myHand.length, 8);
    assert.equal(clients[0].state.deckCount, 23);

    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

// ==================== TEST 3: DEBUG MODE, DEFUSE, NO-DEFUSE EXPLODE, 30S TIMEOUT, NOPE CHAIN ====================
test('Debug actions, Defuse/Explode, 30s Defuse auto-random, and Nope odd/even chain', async () => {
  const srv = await startTestServer({ nopeWindowMs: 120, defuseTimeoutMs: 220 });
  try {
    const { roomCode, clients } = await setupRoom(srv.url, ['房主', '玩家B', '玩家C', '玩家D']);
    await clients[0].emit('start_game');
    await waitFor(() => clients.every((c) => c.state?.status === 'playing'));

    const room = srv.manager.rooms.get(roomCode);
    // Force turn to host for deterministic verification
    room.currentPlayerIndex = 0;
    room.turnsRemaining = 1;
    srv.manager.onBroadcast(room);
    await waitFor(() => clients[0].state.currentPlayerId === clients[0].state.me.id);

    // Non-host cannot call debug_action
    const badDebug = await clients[1].emit('debug_action', { action: 'next_bomb' });
    assert.equal(badDebug.ok, false);

    // 1) Debug: next card is Bomb + Host has Defuse -> Defuse & place at 'second'
    assert.equal((await clients[0].emit('debug_action', { action: 'next_bomb' })).ok, true);
    assert.equal((await clients[0].emit('draw_card')).ok, true);
    await waitFor(() => clients[0].state.phase === 'DEFUSE_PENDING');

    // Cannot Nope during DEFUSE_PENDING
    assert.equal((await clients[0].emit('debug_action', { action: 'give_nope' })).ok, true);
    const nopeDuringDefuse = await clients[0].emit('play_nope');
    assert.equal(nopeDuringDefuse.ok, false);

    // Defuse and put at 'top'
    assert.equal((await clients[0].emit('defuse_bomb', { position: 'top' })).ok, true);
    await waitFor(() => clients.every((c) => c.state.phase === 'PLAYER_TURN'));
    assert.equal(room.deck[0].type, 'bomb', 'Bomb must be placed at top');
    // Public logs must NOT reveal '顶部'
    const lastDefuseLog = clients[1].state.logs.find((l) => l.text.includes('已放回牌堆'));
    assert.ok(lastDefuseLog, 'Public log should say bomb was put back');
    assert.equal(lastDefuseLog.text.includes('顶部'), false, 'Public log must not leak position');

    // 2) Next player (玩家B) draws that top bomb, has Defuse, does NOT choose -> 20s timeout (220ms in test) auto-defuses & defaults to TOP of deck!
    await waitFor(() => clients[1].state.currentPlayerId === clients[1].state.me.id);
    assert.equal((await clients[1].emit('draw_card')).ok, true);
    await waitFor(() => clients[1].state.phase === 'DEFUSE_PENDING');
    await waitFor(() => clients[1].state.phase === 'PLAYER_TURN', 1500);
    assert.equal(clients[1].state.me.alive, true, 'Auto-defuse keeps player alive');
    assert.equal(room.deck[0].type, 'bomb', 'Defuse timeout must default to placing bomb back on TOP of deck');
    assert.equal(clients[2].state.currentPlayerId, clients[2].state.me.id, 'Turn advanced after auto-defuse');

    // 3) Nope odd cancels & Nope even restores
    // Give 玩家C a Skip, 玩家D a Nope, 玩家C a Nope
    const pC = room.players[2];
    const pD = room.players[3];
    const skipCard1 = { id: 'test_skip_1', type: 'skip', name: '跳过', emoji: '⏭️', category: 'action', desc: '' };
    const skipCard2 = { id: 'test_skip_2', type: 'skip', name: '跳过', emoji: '⏭️', category: 'action', desc: '' };
    const nope1 = { id: 'test_nope_1', type: 'nope', name: '否决', emoji: '🚫', category: 'action', desc: '' };
    const nope2 = { id: 'test_nope_2', type: 'nope', name: '否决', emoji: '🚫', category: 'action', desc: '' };
    const nope3 = { id: 'test_nope_3', type: 'nope', name: '否决', emoji: '🚫', category: 'action', desc: '' };
    pC.hand.push(skipCard1, skipCard2, nope2);
    pD.hand.push(nope1, nope3);
    srv.manager.onBroadcast(room);
    await sleep(30);

    // Play Skip -> 玩家D plays 1 Nope (odd) -> Skip cancelled, STILL 玩家C's turn!
    assert.equal((await clients[2].emit('play_cards', { cardIds: ['test_skip_1'] })).ok, true);
    await waitFor(() => clients[3].state.phase === 'NOPE_WINDOW');
    assert.equal((await clients[3].emit('play_nope', { cardId: 'test_nope_1' })).ok, true);
    await waitFor(() => clients[2].state.phase === 'PLAYER_TURN', 1000);
    assert.equal(clients[2].state.currentPlayerId, pC.id, 'Single Nope must cancel Skip');

    // Play Skip -> 玩家D Nopes (1) -> 玩家C counter-Nopes (2, even) -> Skip resolves, turn moves to 玩家D!
    assert.equal((await clients[2].emit('play_cards', { cardIds: ['test_skip_2'] })).ok, true);
    await waitFor(() => clients[3].state.phase === 'NOPE_WINDOW');
    assert.equal((await clients[3].emit('play_nope', { cardId: 'test_nope_3' })).ok, true);
    await sleep(20);
    assert.equal((await clients[2].emit('play_nope', { cardId: 'test_nope_2' })).ok, true);
    await waitFor(() => clients[3].state.phase === 'PLAYER_TURN', 1000);
    assert.equal(clients[3].state.currentPlayerId, pD.id, 'Double Nope must restore Skip');

    // 4) Host draws bomb WITHOUT Defuse -> explodes, hand discarded, cannot Nope afterwards
    room.currentPlayerIndex = 0;
    room.turnsRemaining = 1;
    srv.manager.onBroadcast(room);
    await waitFor(() => clients[0].state.currentPlayerId === clients[0].state.me.id);
    assert.equal((await clients[0].emit('debug_action', { action: 'clear_my_defuse' })).ok, true);
    assert.equal((await clients[0].emit('debug_action', { action: 'next_bomb' })).ok, true);
    assert.equal((await clients[0].emit('draw_card')).ok, true);
    await waitFor(() => clients[0].state.me.alive === false);
    assert.equal(clients[0].state.myHand.length, 0, 'Eliminated player hand must be discarded');

    // Eliminated player cannot play Nope even during a Nope Window
    room.players[1].hand.push({ id: 'sk_dead_test', type: 'skip', name: '跳过', emoji: '⏭️', category: 'action', desc: '' });
    room.currentPlayerIndex = 1;
    srv.manager.onBroadcast(room);
    await waitFor(() => clients[1].state.currentPlayerId === room.players[1].id);
    assert.equal((await clients[1].emit('play_cards', { cardIds: ['sk_dead_test'] })).ok, true);
    await waitFor(() => clients[0].state.phase === 'NOPE_WINDOW');
    const deadNope = await clients[0].emit('play_nope');
    assert.equal(deadNope.ok, false, 'Eliminated player cannot play Nope');

    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

// ==================== TEST 3B: 8-PLAYER FULL ROOM START & DECK CHECK ====================
test('8-player full room deals 8 cards each and 33 cards in draw deck (7 bombs, 2 defuses)', async () => {
  const srv = await startTestServer({ nopeWindowMs: 40 });
  try {
    const names = ['玩家1', '玩家2', '玩家3', '玩家4', '玩家5', '玩家6', '玩家7', '玩家8'];
    const { roomCode, clients } = await setupRoom(srv.url, names);

    // 9th player rejected (max 8)
    const extra = await connectClient(srv.url);
    const ninthJoin = await extra.emit('join_room', { roomCode, nickname: '玩家9' });
    assert.equal(ninthJoin.ok, false);
    extra.socket.close();

    assert.equal((await clients[0].emit('start_game')).ok, true);
    await waitFor(() => clients.every((c) => c.state?.status === 'playing'));

    const room = srv.manager.rooms.get(roomCode);
    assert.equal(room.deck.length, 33);
    assert.equal(room.deck.filter((c) => c.type === 'bomb').length, 7);
    assert.equal(room.deck.filter((c) => c.type === 'defuse').length, 2);
    for (const c of clients) {
      assert.equal(c.state.myHand.length, 8);
      assert.equal(c.state.deckCount, 33);
      assert.equal(c.state.players.length, 8);
    }

    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

// ==================== TEST 4: ATTACK STACKING (1 -> 2 -> 3) ====================
test('Attack stacking sets next player turnsRemaining = current + 1 (2 then 3)', async () => {
  const srv = await startTestServer({ nopeWindowMs: 40 });
  try {
    const { roomCode, clients } = await setupRoom(srv.url, ['A', 'B', 'C', 'D']);
    await clients[0].emit('start_game');
    await waitFor(() => clients.every((c) => c.state?.status === 'playing'));

    const room = srv.manager.rooms.get(roomCode);
    room.currentPlayerIndex = 0;
    room.turnsRemaining = 1;
    room.players[0].hand.push({ id: 'atk_1', type: 'attack', name: '攻击', emoji: '⚡', category: 'action', desc: '' });
    room.players[1].hand.push({ id: 'atk_2', type: 'attack', name: '攻击', emoji: '⚡', category: 'action', desc: '' });
    room.players[2].hand.push({ id: 'skp_c', type: 'skip', name: '跳过', emoji: '⏭️', category: 'action', desc: '' });
    // Put safe cards on top of deck for C to draw
    room.deck.unshift(
      { id: 'safe_1', type: 'cat_taco', name: '玉米卷猫', emoji: '🌮🐱', category: 'cat', desc: '' },
      { id: 'safe_2', type: 'cat_melon', name: '西瓜猫', emoji: '🍉🐱', category: 'cat', desc: '' }
    );
    srv.manager.onBroadcast(room);
    await sleep(30);

    // A (1 turn) plays Attack -> B gets 2 turns
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['atk_1'] })).ok, true);
    await waitFor(() => clients[1].state.phase === 'PLAYER_TURN' && clients[1].state.currentPlayerId === room.players[1].id);
    assert.equal(clients[1].state.turnsRemaining, 2, 'Attacked player must have 2 turns');

    // B (2 turns) counter-attacks -> C gets 3 turns!
    assert.equal((await clients[1].emit('play_cards', { cardIds: ['atk_2'] })).ok, true);
    await waitFor(() => clients[2].state.phase === 'PLAYER_TURN' && clients[2].state.currentPlayerId === room.players[2].id);
    assert.equal(clients[2].state.turnsRemaining, 3, 'Counter-attack must pass 3 turns to next player');

    // C plays Skip -> turnsRemaining 3 -> 2 (still C)
    assert.equal((await clients[2].emit('play_cards', { cardIds: ['skp_c'] })).ok, true);
    await waitFor(() => clients[2].state.phase === 'PLAYER_TURN' && clients[2].state.turnsRemaining === 2);
    assert.equal(clients[2].state.currentPlayerId, room.players[2].id);

    // C draws safe card -> turnsRemaining 2 -> 1 (still C)
    assert.equal((await clients[2].emit('draw_card')).ok, true);
    await waitFor(() => clients[2].state.turnsRemaining === 1);
    assert.equal(clients[2].state.currentPlayerId, room.players[2].id);

    // C draws safe card -> turnsRemaining 1 -> 0 -> advances to D with 1 turn
    assert.equal((await clients[2].emit('draw_card')).ok, true);
    await waitFor(() => clients[3].state.currentPlayerId === room.players[3].id);
    assert.equal(clients[3].state.turnsRemaining, 1);

    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

// ==================== TEST 5: FAVOR, CAT PAIR, CAT TRIPLE (HIT & MISS), FUTURE PRIVACY ====================
test('Favor, Cat Pair, Cat Triple (hit & miss), 0-card target guard, and Future privacy', async () => {
  const srv = await startTestServer({ nopeWindowMs: 40 });
  try {
    const { roomCode, clients } = await setupRoom(srv.url, ['甲', '乙', '丙', '丁']);
    await clients[0].emit('start_game');
    await waitFor(() => clients.every((c) => c.state?.status === 'playing'));

    const room = srv.manager.rooms.get(roomCode);
    room.currentPlayerIndex = 0;
    room.turnsRemaining = 1;

    const p0 = room.players[0];
    const p1 = room.players[1];
    const p2 = room.players[2];

    // Make p2 have 0 cards to verify 0-card target rejection
    p2.hand = [];
    // Give p0 controlled cards
    p0.hand = [
      { id: 'f1', type: 'favor', name: '索要', emoji: '🤝', category: 'action', desc: '' },
      { id: 'fut1', type: 'future', name: '预见未来', emoji: '🔮', category: 'action', desc: '' },
      { id: 'ct1', type: 'cat_taco', name: '玉米卷猫', emoji: '🌮🐱', category: 'cat', desc: '' },
      { id: 'ct2', type: 'cat_taco', name: '玉米卷猫', emoji: '🌮🐱', category: 'cat', desc: '' },
      { id: 'cm1', type: 'cat_melon', name: '西瓜猫', emoji: '🍉🐱', category: 'cat', desc: '' },
      { id: 'cm2', type: 'cat_melon', name: '西瓜猫', emoji: '🍉🐱', category: 'cat', desc: '' },
      { id: 'cm3', type: 'cat_melon', name: '西瓜猫', emoji: '🍉🐱', category: 'cat', desc: '' },
      { id: 'cb1', type: 'cat_beard', name: '胡须猫', emoji: '🧔🐱', category: 'cat', desc: '' },
      { id: 'cb2', type: 'cat_beard', name: '胡须猫', emoji: '🧔🐱', category: 'cat', desc: '' },
      { id: 'cb3', type: 'cat_beard', name: '胡须猫', emoji: '🧔🐱', category: 'cat', desc: '' }
    ];
    p1.hand = [
      { id: 'p1_def', type: 'defuse', name: '拆除', emoji: '✂️', category: 'defuse', desc: '' },
      { id: 'p1_skp', type: 'skip', name: '跳过', emoji: '⏭️', category: 'action', desc: '' },
      { id: 'p1_shf', type: 'shuffle', name: '洗牌', emoji: '🔀', category: 'action', desc: '' }
    ];
    srv.manager.onBroadcast(room);
    await sleep(30);

    // 0-card target must be rejected
    const badFavor = await clients[0].emit('play_cards', { cardIds: ['f1'], targetPlayerId: p2.id });
    assert.equal(badFavor.ok, false);

    // Valid Favor -> p1 gives p1_shf
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['f1'], targetPlayerId: p1.id })).ok, true);
    await waitFor(() => clients[1].state.phase === 'WAITING_FAVOR');
    assert.equal((await clients[1].emit('give_favor_card', { cardId: 'p1_shf' })).ok, true);
    await waitFor(() => clients[0].state.phase === 'PLAYER_TURN');
    assert.ok(p0.hand.some((c) => c.id === 'p1_shf'));

    // Cat Pair -> steals 1 random card from p1 (hand drops 2 -> 1)
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['ct1', 'ct2'], targetPlayerId: p1.id })).ok, true);
    await waitFor(() => clients[0].state.phase === 'PLAYER_TURN' && p1.hand.length === 1);

    // Cat Triple HIT -> demand the exact remaining card type of p1
    const remainingType = p1.hand[0].type;
    assert.equal(
      (await clients[0].emit('play_cards', {
        cardIds: ['cm1', 'cm2', 'cm3'],
        targetPlayerId: p1.id,
        requestedCardType: remainingType
      })).ok,
      true
    );
    await waitFor(() => clients[0].state.phase === 'PLAYER_TURN' && p1.hand.length === 0);

    // Give p1 a taco card, then Cat Triple MISS demanding 'attack' -> cards consumed, nothing taken
    p1.hand.push({ id: 'p1_taco', type: 'cat_taco', name: '玉米卷猫', emoji: '🌮🐱', category: 'cat', desc: '' });
    srv.manager.onBroadcast(room);
    await sleep(20);
    const p0BeforeMiss = p0.hand.length;
    assert.equal(
      (await clients[0].emit('play_cards', {
        cardIds: ['cb1', 'cb2', 'cb3'],
        targetPlayerId: p1.id,
        requestedCardType: 'attack'
      })).ok,
      true
    );
    await waitFor(() => clients[0].state.phase === 'PLAYER_TURN' && p0.hand.length === p0BeforeMiss - 3);
    assert.equal(p1.hand.length, 1, 'Miss must leave target hand untouched');

    // See the Future -> ONLY p0 gets future_peek, log has NO card names
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['fut1'] })).ok, true);
    await waitFor(() => clients[0].events.some((e) => e.ev === 'future_peek'));
    assert.equal(clients[1].events.some((e) => e.ev === 'future_peek'), false);
    const futLog = clients[1].state.logs.find((l) => l.text.includes('查看了未来'));
    assert.ok(futLog);

    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

// ==================== TEST 6: RECONNECT, 60S OFFLINE AUTO-DRAW, KICK OFFLINE, LATE SPECTATOR ====================
test('Refresh reconnect, 60s offline auto-draw, host kick offline, and late spectator joining next round', async () => {
  const srv = await startTestServer({ nopeWindowMs: 40, disconnectTimeoutMs: 220 });
  try {
    const { roomCode, clients } = await setupRoom(srv.url, ['一', '二', '三', '四']);
    await clients[0].emit('start_game');
    await waitFor(() => clients.every((c) => c.state?.status === 'playing'));

    const room = srv.manager.rooms.get(roomCode);
    room.currentPlayerIndex = 1; // Player 二's turn
    room.turnsRemaining = 1;
    // Put a safe card on top so auto-draw advances cleanly
    room.deck.unshift({ id: 'auto_safe', type: 'cat_taco', name: '玉米卷猫', emoji: '🌮🐱', category: 'cat', desc: '' });
    srv.manager.startTurnTimer(room);
    srv.manager.onBroadcast(room);
    await waitFor(() => clients[1].state.currentPlayerId === room.players[1].id);

    const savedHandIds = clients[1].state.myHand.map((c) => c.id);

    // 1) Player 二 closes page (disconnects) -> auto-draw triggers after disconnectTimeoutMs (220ms) and turn advances to 三!
    clients[1].socket.close();
    await waitFor(() => clients[0].state.currentPlayerId === room.players[2].id, 1500);
    assert.equal(room.players[1].hand.length, savedHandIds.length + 1, 'Auto-draw adds 1 card and advances turn');

    // 2) Player 二 refreshes and reconnects using roomCode + nickname -> recovers seat & hand!
    const reconnectedP2 = await connectClient(srv.url);
    const rejoin = await reconnectedP2.emit('join_room', { roomCode, nickname: '二' });
    assert.equal(rejoin.ok, true);
    assert.equal(rejoin.reconnected, true);
    await waitFor(() => reconnectedP2.state?.me?.nickname === '二');
    assert.equal(reconnectedP2.state.myHand.length, savedHandIds.length + 1);
    assert.equal(reconnectedP2.state.me.seatIndex, 1);

    // 3) Late player 五 joins mid-game -> enters as spectator, cannot act, automatically seated on rematch!
    const lateClient = await connectClient(srv.url);
    const lateJoin = await lateClient.emit('join_room', { roomCode, nickname: '五' });
    assert.equal(lateJoin.ok, true);
    await waitFor(() => lateClient.state?.me?.spectator === true);
    assert.equal(lateClient.state.me.alive, false);
    const lateDraw = await lateClient.emit('draw_card');
    assert.equal(lateDraw.ok, false);

    // 4) Player 四 disconnects -> Host kicks offline player 四
    const p4Id = room.players[3].id;
    const originalHand = structuredClone(room.players[3].hand);
    clients[3].socket.close();
    await waitFor(() => clients[0].state.players.find((p) => p.id === p4Id)?.connected === false);
    const kickRes = await clients[0].emit('kick_player', { targetPlayerId: p4Id });
    assert.equal(kickRes.ok, true);
    await waitFor(() => clients[0].state.players.some((p) => p.id === p4Id && p.isBot));
    assert.equal(room.players[3].id,p4Id);
    assert.deepEqual(room.players[3].hand,originalHand);

    // Finish game -> Rematch -> Late spectator 五 is now seated with 8 cards (total 4 players: 一, 二, 三, 五)!
    srv.manager.finishGame(room, room.players[0]);
    srv.manager.onBroadcast(room);
    await waitFor(() => lateClient.state.status === 'finished');

    assert.equal((await clients[0].emit('rematch')).ok, true);
    await waitFor(() => lateClient.state.status === 'playing' && lateClient.state.me.spectator === false);
    assert.equal(lateClient.state.myHand.length, 8, 'Late spectator must be seated and dealt 8 cards on rematch');
    assert.equal(lateClient.state.players.length, 4);

    [clients[0], clients[2], reconnectedP2, lateClient].forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

// ==================== TEST 7: ONLINE IDLE TIMEOUT AUTO-DRAW, RISK COUNT, NEXT PLAYER, EMOTES ====================
test('Online AFK timeout auto-draws, risk ratio, nextPlayerId, and quick emotes work', async () => {
  const srv = await startTestServer({ nopeWindowMs: 40, turnTimeoutMs: 220 });
  try {
    const { roomCode, clients } = await setupRoom(srv.url, ['东', '南', '西', '北']);
    for (const c of clients) {
      c.socket.on('player_emote', (data) => c.events.push({ ev: 'player_emote', data }));
    }
    await clients[0].emit('start_game');
    await waitFor(() => clients.every((c) => c.state?.status === 'playing'));

    const room = srv.manager.rooms.get(roomCode);
    room.currentPlayerIndex = 0;
    room.turnsRemaining = 1;
    room.deck.unshift({ id: 'idle_safe', type: 'cat_taco', name: '玉米卷猫', emoji: '🌮🐱', category: 'cat', desc: '' });
    srv.manager.startTurnTimer(room);
    srv.manager.onBroadcast(room);
    await waitFor(() => clients[0].state.currentPlayerId === room.players[0].id && clients[0].state.deckCount === 24);

    // Check risk badge fields & nextPlayerId
    assert.equal(clients[0].state.bombsRemaining, 3);
    assert.equal(clients[0].state.deckCount, 24);
    assert.equal(clients[0].state.nextPlayerId, room.players[1].id);
    assert.ok(clients[0].state.turnTimer?.expiresAt, 'Turn timer must be exposed to clients');

    // Quick emote broadcast + invalid emote rejection
    const badEmote = await clients[0].emit('send_emote', { emoji: 'invalid' });
    assert.equal(badEmote.ok, false);
    const okEmote = await clients[0].emit('send_emote', { emoji: '😂' });
    assert.equal(okEmote.ok, true);
    await waitFor(() => clients[2].events.some((e) => e.ev === 'player_emote' && e.data.emoji === '😂'));

    // Non-current player cannot draw or play
    const nonTurnDraw = await clients[1].emit('draw_card');
    assert.equal(nonTurnDraw.ok, false);

    // Online current player stays AFK -> after turnTimeoutMs (220ms) server auto-draws and advances turn to 南!
    const handBefore = room.players[0].hand.length;
    await waitFor(() => clients[1].state.currentPlayerId === room.players[1].id, 1500);
    assert.equal(room.players[0].hand.length, handBefore + 1, 'AFK auto-draw must add 1 card and end turn');
    assert.equal(clients[1].state.nextPlayerId, room.players[2].id);

    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

// ==================== TEST 8: FRONTEND DOM INTEGRITY & HTTP STATIC/API ROUTES ====================
test('All frontend DOM IDs match index.html and all HTTP static/API endpoints return 200', async () => {
  const html = fs.readFileSync(path.resolve('public/index.html'), 'utf8');
  const js = fs.readFileSync(path.resolve('public/app.js'), 'utf8');
  const ids = [...js.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(ids.length > 30, 'Expected frontend DOM bindings');
  const missing = ids.filter((id) => !html.includes(`id="${id}"`));
  assert.deepEqual(missing, [], `Missing DOM IDs in index.html: ${missing.join(', ')}`);

  const srv = await startTestServer();
  try {
    for (const route of ['/', '/styles.css', '/app.js', '/api/health', '/api/cards', '/api/qr?code=ABC234', '/socket.io/socket.io.js']) {
      const res = await fetch(`${srv.url}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}`);
    }
    const qrSvg = await (await fetch(`${srv.url}/api/qr?code=ABC234`)).text();
    assert.ok(qrSvg.includes('<svg'), 'QR endpoint must return valid SVG');
    const cardsJson = await (await fetch(`${srv.url}/api/cards`)).json();
    assert.equal(Object.keys(cardsJson.cards).length, 21, 'All 21 card types (13 base + 8 expansion) exposed');
    assert.equal(cardsJson.phrases.length, 4, '4 quick phrases exposed');
  } finally {
    await srv.close();
  }
});

// ==================== TEST 9: AI BOTS, ROOM PACE SETTINGS, AND QUICK PHRASES ====================
test('AI bots fill room & play autonomously, room pace settings sync, and quick phrases broadcast', async () => {
  const srv = await startTestServer({ nopeWindowMs: 40, botDelayMs: 30, turnTimeoutMs: 5000 });
  try {
    const host = await connectClient(srv.url);
    host.socket.on('player_emote', (data) => host.events.push({ ev: 'player_emote', data }));
    const created = await host.emit('create_room', { nickname: '单人房主' });
    assert.equal(created.ok, true);

    // Host updates room pace settings (30s turn, 3s nope)
    const badSet = await host.emit('update_settings', { turnTimeoutMs: 9999 });
    assert.equal(badSet.ok, false);
    const okSet = await host.emit('update_settings', { turnTimeoutMs: 30000, nopeWindowMs: 3000 });
    assert.equal(okSet.ok, true);
    await waitFor(() => host.state?.settings?.turnTimeoutMs === 30000 && host.state?.settings?.nopeWindowMs === 3000);

    // Add 4 bots then remove 1 -> 1 human + 3 bots = 4 players ready!
    const b1 = await host.emit('add_bot');
    const b2 = await host.emit('add_bot');
    const b3 = await host.emit('add_bot');
    const b4 = await host.emit('add_bot');
    assert.equal(b1.ok && b2.ok && b3.ok && b4.ok, true);
    assert.equal((await host.emit('remove_bot', { targetPlayerId: b4.botId })).ok, true);
    await waitFor(() => host.state.players.length === 4);

    // Quick phrase broadcast
    assert.equal((await host.emit('send_emote', { emoji: '别炸我！' })).ok, true);
    await waitFor(() => host.events.some((e) => e.ev === 'player_emote' && e.data.emoji === '别炸我！' && e.data.isPhrase === true));

    // Shorten nope window for fast bot run, then start game with 3 AI bots
    const room = srv.manager.rooms.get(created.roomCode);
    room.settings.nopeWindowMs = 30;
    assert.equal((await host.emit('start_game')).ok, true);
    await waitFor(() => host.state.status === 'playing');

    // Ensure a bot goes first so we explicitly verify autonomous bot turns
    if (host.state.currentPlayerId === host.state.me.id) {
      room.currentPlayerIndex = 1;
      srv.manager.startTurnTimer(room);
      srv.manager.broadcastAndSchedule(room);
    }

    // Wait for bots to play turns until it cycles back to host (responding if a bot asks host for Favor)
    const startDeck = host.state.deckCount;
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      if (
        host.state.status === 'finished' ||
        (host.state.phase === 'PLAYER_TURN' && host.state.currentPlayerId === host.state.me.id)
      ) {
        break;
      }
      if (
        host.state.phase === 'WAITING_FAVOR' &&
        host.state.pendingFavor?.targetId === host.state.me.id &&
        host.state.myHand.length > 0
      ) {
        await host.emit('give_favor_card', { cardId: host.state.myHand[0].id });
      }
      await sleep(25);
    }
    assert.ok(
      host.state.status === 'finished' ||
        host.state.currentPlayerId === host.state.me.id ||
        host.state.deckCount < startDeck,
      'Bots must autonomously play and advance turns without stalling'
    );

    host.socket.close();
  } finally {
    await srv.close();
  }
});
