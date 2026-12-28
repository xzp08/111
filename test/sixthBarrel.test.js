import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { GameManager } from '../server/gameEngine.js';
import { createGameServer } from '../server/index.js';
import { botCard, expectedPenalty, penalty, targetRow } from '../server/games/sixthBarrel/rules.js';

class Clock {
  time = 0;
  tasks = new Set();
  now() { return this.time; }
  setTimeout(fn, delay) {
    const job = { at: this.time + delay, fn };
    this.tasks.add(job);
    return job;
  }
  clearTimeout(job) { this.tasks.delete(job); }
  tick(ms) {
    const end = this.time + ms;
    while (true) {
      const job = [...this.tasks].sort((a, b) => a.at - b.at)[0];
      if (!job || job.at > end) break;
      this.tasks.delete(job);
      this.time = job.at;
      job.fn();
    }
    this.time = end;
  }
}

function setup(n = 2, { seed = 32, bots = false, debug = true, settings = {} } = {}) {
  const events = [];
  const clock = new Clock();
  const mgr = new GameManager({
    sixthBarrelDebug: debug, sixthBarrelClock: clock,
    rng: () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
    onRoomEvent: (_, event, data) => events.push({ event, data })
  });
  const { room } = mgr.createRoom('s0', '甲', 'sixth_barrel');
  for (let i = 1; i < n; i++) {
    if (bots) mgr.addBot('s0');
    else mgr.joinRoom('s' + i, room.code, '玩家' + i);
  }
  mgr.updateSettings('s0', settings);
  const view = (i = 0) => mgr.getViewForPlayer(room, room.players[i].id).sixthBarrel;
  const act = (i, name, payload) =>
    mgr.dispatchGameAction('s' + i, name, { turnId: view().turnId, ...payload });
  const submit = (i, card) => act(i, 'submit_card', { card });
  function start(preset) {
    if (preset) act(0, 'debug_deal', preset);
    mgr.startGame('s0');
  }
  return { mgr, room, clock, events, view, act, submit, start };
}

const lowCard = { hands: [[1], [2]], rows: [[55], [30], [19], [80]] };
const tied = {
  hands: [[2, 3, 4, 6, 7, 8, 9, 12, 13, 14], [32, 34, 36, 37, 38, 39, 41, 42, 43, 46]],
  rows: [[1], [31], [60], [80]]
};

test('Penalty priority and largest strictly smaller tail, independent of row order', () => {
  assert.deepEqual([55, 11, 22, 33, 44, 66, 77, 88, 99, 100, 95, 104].map(penalty),
    [7, 5, 5, 5, 5, 5, 5, 5, 5, 3, 2, 1]);
  const rows = [[5, 35], [50], [90], [10, 20]];
  assert.equal(targetRow(rows, 19), -1);
  assert.equal(targetRow(rows, 34), 3);
  assert.equal(targetRow(rows, 50), 0);
  assert.equal(targetRow(rows, 51), 1);
  assert.equal(targetRow(rows, 104), 2);
});

test('Lobby, host transfer, emotes, seat limits, unique deck and hand isolation for 2–10 players', () => {
  const solo = setup(1);
  assert.throws(() => solo.start());
  for (let n = 2; n <= 10; n++) {
    const { room, mgr, start, view, events } = setup(n);
    start();
    const cards = [...view().rows.flat(), ...room.players.flatMap(p => p.hand)];
    assert.equal(cards.length, 4 + n * 10);
    assert.equal(new Set(cards).size, cards.length);
    assert.ok(cards.every(c => Number.isInteger(c) && c >= 1 && c <= 104));
    room.players.forEach((p, i) => {
      assert.equal(p.hand.length, 10);
      assert.deepEqual(view(i).myHand, p.hand);
      assert.equal(view(i).dealNumber, 1);
    });
    if (n === 10) assert.throws(() => mgr.joinRoom('extra', room.code, '额外'));
    mgr.sendEmote('s1', '👍');
    assert.equal(events.length, 1);
    mgr.clearAllTimers(room);
  }
  const { room, mgr, act, view } = setup();
  act(0, 'debug_deal', lowCard);
  mgr.leaveRoom('s0');
  assert.equal(view().debugReady, false);
  assert.equal(room.hostId, room.players[0].id);
  mgr.addBot('s1');
  mgr.startGame('s1');
  assert.equal(room.phase, 'SELECT');
});

test('Debug is opt-in, host-only, validated, private, invalidated by seat changes and consumed once', () => {
  assert.throws(() => setup(2, { debug: false }).act(0, 'debug_deal', lowCard));
  const { mgr, room, start, act, view } = setup();
  assert.throws(() => mgr.updateSettings('s0', { mode: 'series', botDifficulty: 'other' }));
  assert.equal(room.settings.mode, 'single');
  assert.throws(() => act(1, 'debug_deal', lowCard));
  for (const hands of [[[55], []], [[105], []], [[0], []], [[1.1], []], [[1], [1]], [[]]]) {
    assert.throws(() => act(0, 'debug_deal', { ...lowCard, hands }));
  }
  assert.throws(() => act(0, 'debug_deal', { ...lowCard, rows: [[8, 7], [6], [5], [4]] }));
  const ten = setup(10);
  assert.throws(() => ten.act(0, 'debug_deal', { hands: Array.from({ length: 10 }, () => []),
    rows: [[1, 2], [3], [4], [5]] }));
  const before = view(1);
  act(0, 'debug_deal', lowCard);
  assert.deepEqual(view(1), { ...before, debugReady: true });
  const bot = mgr.addBot('s0');
  mgr.removeBot('s0', bot.id);
  assert.equal(view().debugReady, false);
  start(lowCard);
  assert.equal(view().debugReady, false);
  assert.deepEqual(view().rows, lowCard.rows);
  assert.throws(() => act(0, 'debug_deal', lowCard));
});

test('Simultaneous sorted reveal, sixth takes only the previous five, stale/double/invalid actions rejected', () => {
  const { room, view, start, act, submit, clock } = setup(3);
  start({ hands: [[57], [56], [55]], rows: [[11, 22, 30, 35], [10], [80], [90]] });
  const { turnId } = view();
  assert.throws(() => submit(0, 56));
  submit(0, 57);
  assert.throws(() => submit(0, 57));
  submit(2, 55);
  assert.equal(view(2).myCard, 55);
  assert.equal(view().submittedCount, 2);
  assert.ok(room.players.every(p => p.hand.length === 10));
  submit(1, 56);
  assert.equal(room.phase, 'REVEAL');
  assert.deepEqual(view().revealed.map(p => p.card), [55, 56, 57]);
  assert.ok(room.players.every(p => p.hand.length === 9));
  clock.tick(900 + 2 * 550);
  assert.deepEqual(view().placements[1], {
    playerId: room.players[1].id, card: 56, rowIndex: 0, kind: 'sixth',
    taken: [11, 22, 30, 35, 55], points: 22
  });
  assert.deepEqual(view().rows[0], [56, 57]);
  assert.equal(view().standings.at(-1).totalPoints, 22);
  clock.tick(550);
  assert.equal(view().turn, 2);
  assert.throws(() => act(0, 'submit_card', { turnId, card: view().myHand[0] }));
});

test('Smallest card pauses resolution, only its owner chooses, next card uses replaced tail', () => {
  const { room, mgr, view, start, act, submit, clock } = setup();
  start(lowCard);
  submit(1, 2);
  submit(0, 1);
  clock.tick(900);
  assert.equal(room.phase, 'CHOOSE_ROW');
  assert.equal(view().placements.length, 0);
  assert.equal(mgr.getViewForPlayer(room, room.hostId).currentPlayerId, room.hostId);
  assert.throws(() => act(1, 'choose_row', { rowIndex: 0 }));
  for (const rowIndex of [-1, 4, 1.5, '1']) assert.throws(() => act(0, 'choose_row', { rowIndex }));
  act(0, 'choose_row', { rowIndex: 0 });
  assert.throws(() => act(0, 'choose_row', { rowIndex: 1 }));
  assert.equal(view().placements[0].points, 7);
  clock.tick(550);
  assert.deepEqual(view().rows[0], [1, 2]);
  assert.deepEqual(view().placements.map(p => p.kind), ['choice', 'append']);
  clock.tick(15000);
  assert.equal(room.phase, 'SELECT');
  assert.equal(view().standings.at(-1).totalPoints, 7);
});

test('15s choice timeout uses lowest penalty, then lowest row index', () => {
  const { room, view, start, submit, clock } = setup();
  start({ ...lowCard, rows: [[55], [30], [19], [81]] });
  submit(0, 1);
  submit(1, 2);
  clock.tick(900 + 14999);
  assert.equal(room.phase, 'CHOOSE_ROW');
  clock.tick(1);
  assert.equal(view().placements[0].kind, 'timeout');
  assert.equal(view().placements[0].rowIndex, 2);
  assert.equal(view().placements[0].points, 1);
});

test('30s deadline randomly fills only missing submissions, including disconnected seats', () => {
  const { room, mgr, view, start, submit, clock } = setup();
  mgr.rng = () => 0.75;
  start(tied);
  submit(0, 3);
  mgr.handleDisconnect('s1');
  assert.throws(() => mgr.kickPlayer('s0', room.players[0].id), /自己/);
  clock.tick(29999);
  assert.equal(view().submittedCount, 1);
  assert.equal(view().revealed.length, 0);
  clock.tick(1);
  assert.deepEqual(view().revealed.map(p => p.card), [3, tied.hands[1][7]]);
  assert.equal(room.phase, 'REVEAL');
});

test('Ten rounds, shared first place, exactly one final event and clean rematch', () => {
  const { room, view, start, submit, clock, mgr, events } = setup();
  start(tied);
  for (let i = 0; i < 10; i++) {
    assert.equal(view().turn, i + 1);
    assert.equal(room.phase, 'SELECT');
    submit(1, tied.hands[1][i]);
    submit(0, tied.hands[0][i]);
    clock.tick(1999);
    assert.equal(room.status, 'playing');
    clock.tick(1);
  }
  assert.equal(room.phase, 'GAME_OVER');
  assert.deepEqual(view().standings.map(p => [p.rank, p.totalPoints]), [[1, 10], [1, 10]]);
  assert.deepEqual(view().winnerIds, room.players.map(p => p.id));
  assert.equal(clock.tasks.size, 0);
  assert.deepEqual(events, [{ event: 'game_over', data: {
    winnerId: null, winnerTeam: 'champion', reason: 'single'
  } }]);
  mgr.returnToLobby('s0');
  assert.equal(view().rows.length, 0);
  mgr.startGame('s0', { isRematch: true });
  assert.equal(view().turnId, '2:1:1');
  assert.deepEqual(view().winnerIds, []);
  assert.notDeepEqual(view().rows, tied.rows);
  assert.ok(view().standings.every(p => p.totalPoints === 0));
});

test('Series carries only cumulative points, crossing 66 mid-deal waits for turn 10', () => {
  const { room, clock, start, view, events } = setup(4, { seed: 14, settings: { mode: 'series' } });
  start();
  let reached = null;
  let breaks = 0;
  for (let i = 0; i < 500 && room.status === 'playing'; i++) {
    const before = view();
    clock.tick(before.deadlineAt - clock.time);
    const after = view();
    if (before.turn === 10 && after.turn === 1) {
      breaks++;
      assert.equal(after.dealNumber, before.dealNumber + 1);
      assert.ok(after.standings.every(p => p.dealPoints === 0));
      assert.deepEqual(after.standings.map(p => p.totalPoints), before.standings.map(p => p.totalPoints));
      assert.equal(after.myHand.length, 10);
    }
    if (!reached && after.standings.at(-1).totalPoints >= 66) {
      reached = [after.dealNumber, after.turn, after.standings.at(-1).totalPoints];
      assert.equal(room.status, 'playing');
    }
  }
  assert.equal(breaks, 3);
  assert.deepEqual(reached, [4, 6, 66]);
  assert.equal(view().turn, 10);
  assert.equal(room.status, 'finished');
  assert.deepEqual(view().standings.map(p => p.totalPoints), [39, 40, 63, 66]);
  assert.deepEqual(view().winnerIds, [room.winnerId]);
  assert.equal(room.winnerId, view().standings[0].playerId);
  assert.equal(events.length, 1);
  assert.equal(events[0].data.reason, 'series');
});

test('Bot difficulty uses only public history and own hand, with without-replacement risk', () => {
  const rows = [[6, 7, 8, 9], [30], [41, 42, 43, 44, 45], [80]];
  const seen = new Set(rows.flat());
  const pick = (level, hand, history = seen) => botCard(level, hand, rows, history, 3, () => 0.99);
  assert.equal(pick('easy', [10, 37, 46]), 46);
  assert.equal(pick('normal', [2, 10, 37, 46]), 37);
  assert.equal(pick('hard', [10, 37, 46]), 10); // No intervening card can be played.
  assert.equal(pick('hard', [13, 37]), 37);
  assert.equal(pick('hard', [13, 37], new Set([...seen, 10, 11, 12])), 13);
  // One unknown of three (10, 20, 21) fits. Drawing two puts it before 11 with probability 2/3.
  const known = new Set(Array.from({ length: 104 }, (_, i) => i + 1).filter(c => ![10, 20, 21].includes(c)));
  assert.ok(Math.abs(expectedPenalty(rows[0], 11, known, 2) - 7 * 2 / 3) < 1e-10);
});

test('Every bot level chooses the cheapest row and completes a 10-seat game with no human input', () => {
  for (const botDifficulty of ['easy', 'normal', 'hard']) {
    const config = { bots: true, settings: { botDifficulty } };
    const pair = setup(2, config);
    pair.start({ hands: [[99], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]], rows: lowCard.rows });
    pair.submit(0, 99);
    pair.clock.tick(950 + 900 + 950);
    assert.equal(pair.view().placements[0].kind, 'choice');
    assert.equal(pair.view().placements[0].rowIndex, 2);
    const { mgr, room, clock, view, start } = setup(10, config);
    start();
    mgr.handleDisconnect('s0');
    clock.tick(950);
    assert.equal(view().submittedCount, 9);
    assert.ok(room.players.every(p => p.hand.length === 10));
    clock.tick(600000);
    assert.equal(room.phase, 'GAME_OVER');
    assert.equal(clock.tasks.size, 0);
    assert.equal(view().turn, 10);
    assert.ok(room.players.every(p => p.hand.length === 0));
    assert.equal(view().standings.reduce((n, p) => n + p.totalPoints, 0) +
      view().rowPoints.reduce((n, value) => n + value, 0), 171);
  }
});

test('Socket.IO: every player and spectator sees only progress and their own pick until one shared reveal', async t => {
  const server = createGameServer({ sixthBarrelDebug: true });
  const clients = [];
  t.after(async () => {
    for (const c of clients) c.socket.disconnect();
    await server.close();
  });
  server.httpServer.listen(0, '127.0.0.1');
  await once(server.httpServer, 'listening');
  const base = 'http://127.0.0.1:' + server.httpServer.address().port;
  const catalog = await (await fetch(base + '/api/games')).json();
  assert.equal(catalog.games.find(g => g.id === 'sixth_barrel').name, '第六桶');

  async function connect() {
    const socket = io(base, { transports: ['websocket'], forceNew: true, reconnection: false });
    const c = { socket, packets: [], send: (name, payload = {}) =>
      socket.timeout(3000).emitWithAck(name, payload) };
    socket.onAny((event, ...args) => c.packets.push({ event, args }));
    socket.on('room_state', state => { c.state = state; });
    clients.push(c);
    await once(socket, 'connect');
    return c;
  }

  // Register each listener before the action. The sender's Ack alone cannot
  // guarantee that any of the other clients have consumed their packets.
  function until(c, predicate) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        c.socket.off('room_state', check);
        reject(new Error('Missing room_state broadcast'));
      }, 3000);
      function check(state) {
        if (!predicate(state)) return;
        clearTimeout(timeout);
        c.socket.off('room_state', check);
        resolve(state);
      }
      c.socket.on('room_state', check);
    });
  }
  const host = await connect(), b = await connect(), c = await connect();
  const { roomCode } = await host.send('create_room', { nickname: '房主', gameType: 'sixth_barrel' });
  const seat = await b.send('join_room', { roomCode, nickname: '乙' });
  assert.ok((await c.send('join_room', { roomCode, nickname: '丙' })).ok);
  const hands = [
    [2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    [1, 12, 13, 14, 15, 16, 17, 18, 20, 21],
    [31, 32, 33, 34, 35, 36, 37, 38, 39, 40]
  ];
  const { rows } = lowCard;
  assert.deepEqual(await host.send('game_action', { action: 'debug_deal', hands, rows }), { ok: true });
  assert.deepEqual(await host.send('start_game'), { ok: true });
  const spectator = await connect();
  await Promise.all([
    ...clients.map(client => until(client, state => state.players.length === 4)),
    spectator.send('join_room', { roomCode, nickname: '旁观' })
  ]);
  const { turnId, deadlineAt } = host.state.sixthBarrel;
  const baseline = clients.map(client => client.state);
  const picks = [null, null, null, null];
  function checkPrivate(state, i, count) {
    const fg = state.sixthBarrel;
    assert.deepEqual(fg, {
      debugReady: false, turnId, deadlineAt, turn: 1, dealNumber: 1,
      rows, rowPoints: [7, 3, 1, 3], myHand: hands[i] ?? [], myCard: picks[i],
      submittedCount: count, revealed: [], placements: [], winnerIds: [],
      standings: baseline.slice(0, 3).map(({ me }) => ({
        playerId: me.id, name: me.nickname, rank: 1, dealPoints: 0, totalPoints: 0
      }))
    });
    assert.deepEqual(state.players.map(p => p.handCount), [10, 10, 10, 0]);
    assert.equal(state.currentPlayerId, null);
    assert.equal(state.phase, 'SELECT');
  }
  clients.forEach((client, i) => {
    checkPrivate(client.state, i, 0);
    client.packets.length = 0;
  });
  const play = (client, card) => client.send('game_action', { action: 'submit_card', card, turnId });
  assert.equal((await play(spectator, 1)).ok, false);
  for (const [i, card, count] of [[2, 36, 1], [1, 1, 2]]) {
    const [ack] = await Promise.all([
      play(clients[i], card),
      ...clients.map(client => until(client, state => state.sixthBarrel.submittedCount === count))
    ]);
    assert.deepEqual(ack, { ok: true });
    picks[i] = card;
    clients.forEach((client, idx) => {
      const packets = client.packets.splice(0);
      assert.equal(packets.length, 1);
      const state = packets[0].args[0];
      checkPrivate(state, idx, count);
      // Exact wire comparison also rules out leaked log entries, timestamps,
      // hand counts, nested flags, extra arguments or an out-of-band event.
      const expected = structuredClone(baseline[idx]);
      expected.serverNow = state.serverNow;
      expected.sixthBarrel.submittedCount = count;
      expected.sixthBarrel.myCard = picks[idx];
      assert.deepEqual(packets, [{ event: 'room_state', args: [expected] }]);
    });
  }

  async function disconnectSeat(client) {
    const left = until(host, state => !state.players[1].connected);
    client.socket.disconnect();
    await left;
  }
  await disconnectSeat(b);
  const back = await connect();
  const credentials = { roomCode, nickname: '乙', token: seat.token };
  for (const token of [undefined, 'wrong']) {
    const denied = await back.send('join_room', { ...credentials, token });
    assert.equal(denied.ok, false);
    assert.equal(back.packets.length, 0);
  }
  assert.equal((await back.send('join_room', credentials)).reconnected, true);
  checkPrivate(back.state, 1, 2);
  assert.equal(back.state.me.id, seat.playerId);
  assert.equal((await play(back, 12)).ok, false);

  const connected = [host, back, c, spectator];
  const [ack, ...reveals] = await Promise.all([
    play(host, 2), ...connected.map(client => until(client, state => state.phase === 'REVEAL'))
  ]);
  assert.deepEqual(ack, { ok: true });
  for (const [i, client] of connected.entries()) {
    for (const { event, args } of client.packets) {
      assert.equal(event, 'room_state');
      if (args[0].phase === 'SELECT') checkPrivate(args[0], i, 2);
    }
    assert.equal(client.packets.filter(p => p.args[0].phase === 'REVEAL').length, 1);
    assert.deepEqual(reveals[i].sixthBarrel.revealed.map(p => p.card), [1, 2, 36]);
    assert.deepEqual(reveals[i].players.map(p => p.handCount), [9, 9, 9, 0]);
  }
  const choice = host.state.phase === 'CHOOSE_ROW' ? host.state :
    await until(host, state => state.phase === 'CHOOSE_ROW');
  await disconnectSeat(back);
  const again = await connect();
  assert.equal((await again.send('join_room', credentials)).reconnected, true);
  assert.equal(again.state.phase, 'CHOOSE_ROW');
  assert.equal(again.state.currentPlayerId, seat.playerId);
  assert.equal(again.state.sixthBarrel.deadlineAt, choice.sixthBarrel.deadlineAt);
  assert.deepEqual(again.state.sixthBarrel.myHand, hands[1].slice(1));
  assert.deepEqual(await again.send('game_action', { action: 'choose_row', turnId, rowIndex: 2 }), { ok: true });
  assert.equal(again.state.sixthBarrel.placements[0].points, 1);
});
