import assert from 'node:assert/strict';
import test from 'node:test';
import { io as ioc } from 'socket.io-client';
import { GameManager } from '../server/gameEngine.js';
import { createGameServer } from '../server/index.js';
import { EXPANSION_TYPES, createCard } from '../server/games/bombCat/cards.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 3000) {
  const s = Date.now();
  while (Date.now() - s < ms) {
    if (fn()) return;
    await sleep(15);
  }
  throw new Error('Timed out waiting for condition');
}

async function startSrv(opts = {}) {
  const srv = createGameServer({
    nopeWindowMs: opts.nopeWindowMs ?? 50,
    shieldWindowMs: opts.shieldWindowMs ?? 120,
    defuseTimeoutMs: 3000,
    turnTimeoutMs: 10000,
    ...opts
  });
  await new Promise((res) => srv.httpServer.listen(0, '127.0.0.1', res));
  const { port } = srv.httpServer.address();
  return { ...srv, url: `http://127.0.0.1:${port}` };
}

async function connect(url) {
  const socket = ioc(url, { transports: ['websocket'], reconnection: false });
  const c = { socket, state: null, events: [] };
  socket.on('room_state', (st) => { c.state = st; });
  for (const ev of ['card_played', 'card_effect', 'shield_blocked', 'private_peek_card', 'coin_flipped', 'target_alert', 'action_cancelled', 'toast_info', 'toast_warn']) {
    socket.on(ev, (data) => c.events.push({ ev, data }));
  }
  await new Promise((res, rej) => {
    socket.once('connect', res);
    socket.once('connect_error', rej);
  });
  c.emit = (ev, data = {}) => new Promise((res) => socket.emit(ev, data, res));
  return c;
}

async function setup4(url) {
  const clients = [];
  for (let i = 0; i < 4; i++) clients.push(await connect(url));
  const cr = await clients[0].emit('create_room', { nickname: 'P1' });
  const code = cr.roomCode;
  for (let i = 1; i < 4; i++) await clients[i].emit('join_room', { roomCode: code, nickname: `P${i + 1}` });
  await waitFor(() => clients.every((c) => c.state?.players.length === 4));
  return { code, clients };
}

test('Expansion toggle defaults ON, fastMode adds +1 bomb, turning OFF restores classic deck', async () => {
  const srv = await startSrv();
  try {
    const { code, clients } = await setup4(srv.url);
    assert.equal(clients[0].state.settings.expansionEnabled, true);
    assert.equal(clients[0].state.settings.fastMode, false);

    // Expansion ON: 4p adds 8 * 2 = 16 expansion cards -> draw deck = 23 + 16 = 39, bombs = 3
    await clients[0].emit('start_game');
    await waitFor(() => clients[0].state.status === 'playing');
    assert.equal(clients[0].state.deckCount, 39);
    assert.equal(clients[0].state.bombsRemaining, 3);

    // Fast mode ON: bombs = 4, deck = 40
    await clients[0].emit('return_to_lobby');
    const room = srv.manager.rooms.get(code);
    room.status = 'lobby';
    await clients[0].emit('update_settings', { fastMode: true });
    await clients[0].emit('start_game');
    await waitFor(() => clients[0].state.roundNumber === 2);
    assert.equal(clients[0].state.bombsRemaining, 4);
    assert.equal(clients[0].state.deckCount, 40);

    // Expansion OFF + Fast mode OFF: exact classic 23 cards, 3 bombs, zero expansion cards
    room.status = 'lobby';
    await clients[0].emit('update_settings', { expansionEnabled: false, fastMode: false });
    await clients[0].emit('start_game');
    await waitFor(() => clients[0].state.roundNumber === 3);
    assert.equal(clients[0].state.deckCount, 23);
    assert.equal(clients[0].state.bombsRemaining, 3);
    const allTypes = [...room.players.flatMap((p) => p.hand), ...room.deck].map((c) => c.type);
    assert.equal(allTypes.some((t) => EXPANSION_TYPES.includes(t)), false);

    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

test('Swap (no defuse), Peek (private), Copycat (re-target & max 1/turn), Shield (5s block)', async () => {
  const srv = await startSrv({ nopeWindowMs: 40, shieldWindowMs: 180 });
  try {
    const { code, clients } = await setup4(srv.url);
    await clients[0].emit('start_game');
    await waitFor(() => clients[0].state.status === 'playing');
    const room = srv.manager.rooms.get(code);
    room.currentPlayerIndex = 0;
    room.turnsRemaining = 1;
    const [p1, p2, p3] = room.players;

    // 1. Copycat rejected when no prior functional card
    p1.hand = [createCard('defuse', 1), createCard('copycat', 2), createCard('copycat', 3)];
    assert.equal((await clients[0].emit('play_cards', { cardIds: [p1.hand[1].id] })).ok, false);

    // 2. Swap when target ONLY has defuse -> fizzles, defuse untouched!
    p1.hand = [createCard('defuse', 10), createCard('cat_taco', 11), createCard('swap', 12)];
    p2.hand = [createCard('defuse', 20)];
    assert.equal((await clients[0].emit('play_cards', { cardIds: [p1.hand[2].id], targetPlayerId: p2.id })).ok, true);
    await waitFor(() => room.phase === 'PLAYER_TURN');
    assert.deepEqual(p2.hand.map((c) => c.type), ['defuse']);
    assert.equal(p1.hand.some((c) => c.type === 'defuse'), true);

    // 3. Swap when both have non-defuse -> swaps non-defuse only!
    p1.hand = [createCard('defuse', 30), createCard('cat_taco', 31), createCard('swap', 32)];
    p2.hand = [createCard('defuse', 40), createCard('cat_melon', 41)];
    assert.equal((await clients[0].emit('play_cards', { cardIds: [p1.hand[2].id], targetPlayerId: p2.id })).ok, true);
    await waitFor(() => room.phase === 'PLAYER_TURN' && p1.hand.some((c) => c.type === 'cat_melon'));
    assert.equal(p2.hand.some((c) => c.type === 'cat_taco'), true);
    assert.equal(p2.hand.some((c) => c.type === 'defuse'), true);
    assert.equal(p1.hand.some((c) => c.type === 'defuse'), true);

    // 4. Peek: only actor gets private_peek_card
    p1.hand.push(createCard('peek', 50));
    p3.hand = [createCard('skip', 60)];
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['card_50_peek'], targetPlayerId: p3.id })).ok, true);
    await waitFor(() => clients[0].events.some((e) => e.ev === 'private_peek_card'));
    assert.equal(clients[0].events.find((e) => e.ev === 'private_peek_card').data.card.type, 'skip');
    assert.equal(clients[2].events.some((e) => e.ev === 'target_alert' && e.data.type === 'peek'), true);
    assert.equal(clients[1].events.some((e) => e.ev === 'private_peek_card'), false);

    // 5. Copycat copies Favor and re-targets P3; Shield blocks Favor on P2; 2nd copycat same turn rejected!
    p1.hand = [createCard('favor', 70), createCard('copycat', 71), createCard('copycat', 72)];
    p2.hand = [createCard('shield', 80), createCard('cat_taco', 81)];
    p3.hand = [createCard('cat_beard', 90)];

    // Passive shield cannot be played directly
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['card_80_shield'] })).ok, false);

    // P1 Favors P2 -> SHIELD_WINDOW opens -> P2 uses Shield -> Favor blocked!
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['card_70_favor'], targetPlayerId: p2.id })).ok, true);
    await waitFor(() => room.phase === 'SHIELD_WINDOW');
    assert.equal((await clients[1].emit('respond_shield', { use: true })).ok, true);
    await waitFor(() => room.phase === 'PLAYER_TURN');
    assert.equal(p2.hand.some((c) => c.type === 'shield'), false, 'Shield consumed');
    assert.equal(p1.hand.some((c) => c.type === 'cat_taco'), false, 'Favor blocked by shield');

    // P1 plays Copycat -> copies Favor -> re-targets P3!
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['card_71_copycat'], targetPlayerId: p3.id })).ok, true);
    await waitFor(() => room.phase === 'WAITING_FAVOR');
    assert.equal(room.pendingFavor.targetId, p3.id);
    assert.equal((await clients[2].emit('give_favor_card', { cardId: 'card_90_cat_beard' })).ok, true);
    await waitFor(() => room.phase === 'PLAYER_TURN');

    // 2nd Copycat in same turn MUST be rejected!
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['card_72_copycat'], targetPlayerId: p2.id })).ok, false);

    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

test('Clover (with bomb defuse), Pass Bomb (turns>=2), Seal (clears & 2p guard), Coin (heads & tails bomb)', async () => {
  let fixedRng = 0.1; // Heads first
  const srv = await startSrv({ nopeWindowMs: 40, rng: () => fixedRng });
  try {
    const { code, clients } = await setup4(srv.url);
    await clients[0].emit('start_game');
    await waitFor(() => clients[0].state.status === 'playing');
    const room = srv.manager.rooms.get(code);
    room.currentPlayerIndex = 0;
    room.turnsRemaining = 1;
    const [p1, p2, p3, p4] = room.players;

    // 1. Pass Bomb rejected when turnsRemaining === 1
    p1.hand = [createCard('pass_bomb', 100), createCard('defuse', 101)];
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['card_100_pass_bomb'], targetPlayerId: p3.id })).ok, false);

    // Set turnsRemaining = 2 -> Pass Bomb transfers 1 turn to P3!
    room.turnsRemaining = 2;
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['card_100_pass_bomb'], targetPlayerId: p3.id })).ok, true);
    await waitFor(() => room.phase === 'PLAYER_TURN' && room.turnsRemaining === 1);
    assert.equal(p3.extraPendingTurns, 1);
    await waitFor(() => clients.every(c => c.state.playerStatuses[p3.id].extraPendingTurns === 1));

    // 2. Clover with Bomb + Safe on top -> defuse bomb -> resolve clover keeping safe card!
    p1.hand.push(createCard('clover', 110));
    room.deck.unshift(createCard('bomb', 111), createCard('shuffle', 112));
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['card_110_clover'] })).ok, true);
    await waitFor(() => clients.every(c => c.state.phase === 'DEFUSE_PENDING'));
    for (const client of clients) {
      const status = client.state.playerStatuses[p1.id].clover;
      assert.equal(status.stage, 'defuse');
      assert.equal(status.expiresAt, client.state.pendingDefuse.expiresAt);
    }
    assert.equal((await clients[0].emit('defuse_bomb', { position: 'bottom' })).ok, true);
    await waitFor(() => clients.every(c => c.state.phase === 'CLOVER_PENDING'));
    for (const [index, client] of clients.entries()) {
      const status = client.state.playerStatuses[p1.id].clover;
      assert.deepEqual(Object.keys(status).sort(), ['durationMs', 'expiresAt', 'id', 'serverNow', 'stage']);
      assert.equal(status.stage, 'choose');
      assert.equal(status.durationMs, 30000);
      assert.equal(status.expiresAt, room.pendingClover.expiresAt);
      if (index === 0) assert.equal(client.state.pendingClover.safeCards[0].id, 'card_112_shuffle');
      else {
        assert.equal(client.state.pendingClover, null);
        assert.ok(!JSON.stringify(client.state).includes('card_112_shuffle'));
      }
    }
    assert.equal(room.pendingClover.safeCards.length, 1);
    assert.equal((await clients[0].emit('resolve_clover', { keepCardId: 'card_112_shuffle', putBackPosition: 'top' })).ok, true);
    await waitFor(() => room.phase === 'PLAYER_TURN');
    assert.equal(p1.hand.some((c) => c.id === 'card_112_shuffle'), true);
    assert.equal(room.currentPlayerIndex, 0, 'Clover must NOT consume turn');

    // 3. Seal P2 -> Coin Heads ends P1 turn -> P2 blocked from playing cards -> P2 draws -> seal clears!
    p1.hand.push(createCard('seal', 120), createCard('coin', 121));
    p2.hand = [createCard('skip', 122), createCard('defuse', 123)];
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['card_120_seal'], targetPlayerId: p2.id })).ok, true);
    await waitFor(() => clients.every(c => c.state.playerStatuses[p2.id].sealTurns === 1));
    assert.ok(p2.sealed);
    for (const c of clients) assert.equal(c.state.playerStatuses[p1.id].clover, null);

    fixedRng = 0.1; // Coin Heads -> skip!
    assert.equal((await clients[0].emit('play_cards', { cardIds: ['card_121_coin'] })).ok, true);
    await waitFor(() => room.currentPlayerIndex === 1 && room.phase === 'PLAYER_TURN');

    // Sealed P2 cannot play Skip!
    assert.equal((await clients[1].emit('play_cards', { cardIds: ['card_122_skip'] })).ok, false);
    room.deck.unshift(createCard('cat_taco', 124));
    assert.equal((await clients[1].emit('draw_card')).ok, true);
    await waitFor(() => room.currentPlayerIndex === 2);
    assert.equal(p2.sealed, false, 'Seal must clear at end of turn');
    assert.equal(room.turnsRemaining, 2, 'P3 must receive +1 extraPendingTurns from earlier Pass Bomb');

    await waitFor(() => clients.every(c => c.state.currentPlayerId === p3.id));
    for (const c of clients) {
      assert.equal(c.state.playerStatuses[p2.id].sealTurns, 0);
      assert.equal(c.state.playerStatuses[p3.id].extraPendingTurns, 0);
      const effects = c.events.filter(e => e.ev === 'card_effect').map(e => e.data);
      assert.deepEqual(effects.map(e => [e.effect, e.stage, e.playerId, e.turns]), [
        ['pass_bomb', 'applied', p3.id, 1], ['clover', 'applied', p1.id, undefined],
        ['clover', 'resolved', p1.id, undefined], ['seal', 'applied', p2.id, 1],
        ['seal', 'resolved', p2.id, 0], ['pass_bomb', 'resolved', p3.id, 1]
      ]);
      assert.equal(effects[1].drawnCount, 2);
      assert.equal(effects[2].keptCount, 1);
      assert.equal(effects[2].outcome, 'chosen');
      assert.ok(effects.filter(e => e.stage === 'applied').every(e => e.actorId === p1.id));
      assert.ok(!JSON.stringify(effects).includes('card_112_shuffle'));
    }

    // 4. Coin Tails (0.9) on P3 with Bomb then Safe on top -> defuses bomb -> draws 2nd card automatically!
    p3.hand = [createCard('coin', 130), createCard('defuse', 131)];
    room.deck.unshift(createCard('bomb', 132), createCard('cat_potato', 133));
    fixedRng = 0.9; // Tails!
    assert.equal((await clients[2].emit('play_cards', { cardIds: ['card_130_coin'] })).ok, true);
    await waitFor(() => room.phase === 'DEFUSE_PENDING');
    assert.equal((await clients[2].emit('defuse_bomb', { position: 'bottom' })).ok, true);
    await waitFor(() => room.phase === 'PLAYER_TURN');
    assert.equal(p3.hand.some((c) => c.id === 'card_133_cat_potato'), true, '2nd card auto-drawn after bomb defuse');

    // 5. Seal blocked when only 2 alive players remain!
    p1.alive = false;
    p4.alive = false;
    p3.hand.push(createCard('seal', 140));
    assert.equal((await clients[2].emit('play_cards', { cardIds: ['card_140_seal'], targetPlayerId: p2.id })).ok, false);

    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

test('Clover: invalid choice keeps the 30s timeout, private cards stay hidden, no extra action consumed', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 123456 });
  const events = [];
  const mgr = new GameManager({
    nopeWindowMs: 100, onRoomEvent: (_, name, data) => {
      if (name === 'card_effect') events.push(data);
    }
  });
  const { room } = mgr.createRoom('a', '甲');
  for (const id of ['b', 'c', 'd']) mgr.joinRoom(id, room.code, id);
  mgr.startGame('a');
  const p = room.players[room.currentPlayerIndex];
  p.hand = [createCard('clover', 300)];
  room.deck.unshift(createCard('skip', 301), createCard('shuffle', 302));
  const turns = room.turnsRemaining;
  mgr.playCards(p.socketId, { cardIds: [p.hand[0].id] });
  assert.equal(events.length, 0);
  t.mock.timers.tick(100);
  assert.equal(room.phase, 'CLOVER_PENDING');
  assert.throws(() => mgr.dispatchGameAction(p.socketId, 'resolve_clover', { keepCardId: 'wrong' }));
  t.mock.timers.tick(29999);
  assert.equal(events.length, 1);
  t.mock.timers.tick(1);
  assert.equal(events.length, 2);
  assert.deepEqual(events[1], { effect: 'clover', stage: 'resolved', playerId: p.id,
    ts: Date.now(), outcome: 'timeout', keptCount: 1, returnedCount: 1, position: 'top' });
  assert.equal(p.hand[0].id, 'card_301_skip');
  assert.equal(room.deck[0].id, 'card_302_shuffle');
  assert.equal(room.pendingClover, null);
  assert.equal(room.turnsRemaining, turns);
  assert.equal(room.players[room.currentPlayerIndex].id, p.id);
  mgr.clearAllTimers(room);
});
