import test from 'node:test';
import assert from 'node:assert/strict';
import { GameManager } from '../server/gameEngine.js';

function seeded(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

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

const card = (count, fruit = 'fire') => ({ fruit, count });

function setup(n, { bots = false, difficulty = 'normal', seed = 12345 } = {}) {
  const clock = new Clock();
  const events = [];
  const mgr = new GameManager({
    rng: seeded(seed), bellClock: clock,
    onRoomEvent: (_, name, data) => events.push({ name, data })
  });
  const { room } = mgr.createRoom('s0', 'P0', 'banquet_bell');
  for (let i = 1; i < n; i++) {
    if (bots) mgr.addBot('s0');
    else mgr.joinRoom('s' + i, room.code, 'P' + i);
  }
  mgr.updateSettings('s0', { botDifficulty: difficulty });
  mgr.startGame('s0');
  const action = (i, name, data) => mgr.dispatchGameAction('s' + i, name, data);
  const flip = i => action(i, 'flipCard').flipId;
  const slap = (i, flipId = room.bell.flipId, data = {}) => action(i, 'slapBell', { flipId, ...data });
  const view = () => mgr.getViewForPlayer(room, room.players[0].id);
  const all = name => events.filter(e => e.name === name).map(e => e.data);
  return { mgr, room, p: room.players, clock, events, action, flip, slap, view, all };
}

function checkDeck(room) {
  const cards = room.bell.seats.flatMap(p => [...p.hand, ...p.discard]);
  assert.equal(cards.length, 56);
  assert.equal(new Set(cards).size, 56);
  assert.equal(new Set(cards.map(c => c.id)).size, 56);
  for (const fruit of ['fire', 'ice', 'star', 'moon']) {
    const counts = [0, 0, 0, 0, 0];
    for (const c of cards) if (c.fruit === fruit) counts[c.count - 1]++;
    assert.deepEqual(counts, [5, 3, 3, 2, 1]);
  }
}

test('宴会抢铃 | 2–6 人轮发、牌组构成、房间上限、回合与隐藏信息', () => {
  for (let n = 2; n <= 6; n++) {
    const { room, mgr, p, flip, view, all } = setup(n);
    checkDeck(room);
    assert.deepEqual(p.map(x => x.hand.length),
      p.map((_, i) => Math.floor(56 / n) + Number(i < 56 % n)));
    if (n === 6) assert.throws(() => mgr.joinRoom('sx', room.code, '新人'), /已满/);
    assert.throws(() => flip(1), /轮到/);
    const top = p[0].hand[0];
    flip(0);
    assert.equal(view().currentPlayerId, p[1].id);
    const state = view().banquetBell;
    assert.deepEqual(Object.keys(state).sort(), ['flipId', 'lastBellResult', 'piles', 'result']);
    assert.deepEqual(Object.keys(state.piles[0]).sort(), ['deckCount','discardCount','playerId','topCard']);
    assert.deepEqual(state.piles[0].topCard, top);
    assert.equal(all('cardFlipped')[0].deckCount, p[0].hand.length);
    assert.equal(all('cardFlipped')[0].discardCount, 1);
    assert.deepEqual(Object.keys(all('cardFlipped')[0]).sort(), ['card','deckCount','discardCount','flipId','playerId','source','ts']);
    assert.equal((JSON.stringify(view()).match(/"fruit"/g) ?? []).length, 1);
    checkDeck(room);
  }
  const mgr = new GameManager();
  mgr.createRoom('host', 'H', 'banquet_bell');
  assert.throws(() => mgr.startGame('host'), /至少/);
});

test('宴会抢铃 | 只计顶牌、不同果实不相加、恰好五、收牌置底与赢家先翻', () => {
  for (const [tops, expected] of [
    [[card(2), card(3)], true], [[card(5), card(1,'star')], true],
    [[card(2), card(3,'ice')], false], [[card(2), card(3), card(1)], false],
    [[card(4), card(2), card(5,'moon')], true]
  ]) {
    const { p, clock, flip, slap, all, view } = setup(tops.length);
    p[0].discard.push(card(5, 'ice')); // buried, never counted
    tops.forEach((top, i) => { p[i].hand[0] = top; flip(i); });
    const before = p[1].hand.slice();
    clock.tick(100);
    assert.equal(slap(1).correct, expected);
    const result = all('bellResult')[0];
    assert.equal(result.reason, expected ? 'five' : 'miss');
    if (expected) {
      assert.equal(result.winnerId, p[1].id);
      assert.equal(result.collectedCount, tops.length + 1);
      assert.equal(p[1].hand.length, before.length + tops.length + 1);
      assert.deepEqual(p[1].hand.slice(0, before.length), before);
      assert.ok(p.every(x => !x.discard.length));
      assert.equal(view().currentPlayerId, p[1].id);
    }
  }
});

test('宴会抢铃 | 多种凑五只在结算后公布，保留复盘供重连使用', () => {
  const { p, clock, flip, slap, view, all } = setup(4);
  [card(2),card(1,'ice'),card(3),card(5,'moon')].forEach((c,i) => {
    p[i].hand[0] = c;
    flip(i);
  });
  assert.equal(view().banquetBell.lastBellResult, null);
  assert.ok(!JSON.stringify(view()).includes('matched'));
  clock.tick(105);
  slap(1);
  const result = all('bellResult')[0];
  assert.deepEqual(result.matchedFruits, ['fire','moon']);
  assert.deepEqual(result.matchedPlayerIds, [p[0].id,p[2].id,p[3].id]);
  flip(1);
  assert.deepEqual(view().banquetBell.lastBellResult, result);
});

test('宴会抢铃 | 99ms 抢拍、100ms 合法、忽略客户端时间、同毫秒首拍锁与旧包', () => {
  const { p, clock, flip, slap, action, all } = setup(3);
  p[0].hand[0] = card(5);
  const first = flip(0);
  clock.tick(99);
  assert.equal(slap(0, first, { timestamp: 9999999, ts: 9999999 }).correct, false);
  assert.equal(all('bellResult')[0].reason, 'early');
  assert.deepEqual(all('bellResult')[0].matchedFruits, []);
  assert.deepEqual(all('bellResult')[0].matchedPlayerIds, []);
  assert.equal(all('bellResult')[0].penalties.length, 2);
  assert.throws(() => slap(1), /慢了一步/);
  p[1].hand[0] = card(5, 'star');
  flip(1);
  assert.throws(() => slap(1, first), /慢了一步/);
  assert.throws(() => action(2, 'slapBell', {}), /编号/);
  clock.tick(100);
  assert.equal(slap(2, undefined, { ts: -1 }).correct, true);
  assert.throws(() => slap(0), /慢了一步/);
  assert.equal(all('bellResult').length, 2);
});

test('宴会抢铃 | 依座次罚牌至耗尽、跳过出局者、移交翻牌与空堆淘汰', () => {
  const { p, room, clock, flip, slap, all, view } = setup(5);
  p[0].hand[0] = card(1);
  p[2].alive = false;
  p[0].hand.push(...p[2].hand.splice(0), ...p[1].hand.splice(2));
  const [a,b] = p[1].hand;
  flip(0);
  clock.tick(200);
  assert.equal(slap(1).correct, false);
  assert.deepEqual(all('bellResult')[0].penalties, [3,4].map(i => ({
    fromPlayerId: p[1].id, toPlayerId: p[i].id, count: 1
  })));
  assert.equal(p[3].hand.at(-1), a);
  assert.equal(p[4].hand.at(-1), b);
  assert.equal(p[1].alive, false);
  assert.equal(view().currentPlayerId, p[3].id);
  assert.equal(all('playerEliminated')[0].playerId, p[1].id);
  flip(3);
  assert.throws(() => slap(1), /存活/);
  assert.equal(room.status, 'playing');
});

test('宴会抢铃 | 暗牌用尽仍能拍铃，弃牌被收后出局，终局只广播一次，再来一局隔离旧包', () => {
  const { p, mgr, clock, room, flip, slap, all, view } = setup(2);
  p[1].hand.push(...p[0].hand.splice(1));
  p[0].hand[0] = card(5);
  const id = flip(0);
  assert.equal(p[0].alive, true);
  assert.equal(p[0].discard.length, 1);
  clock.tick(100);
  slap(1);
  assert.equal(room.status, 'finished');
  assert.equal(clock.tasks.size, 0);
  assert.equal(all('gameOver')[0].rankings[0].totalCount, 56);
  assert.equal(all('playerEliminated').length, 1);
  assert.deepEqual(view().banquetBell.result, all('gameOver')[0]);
  assert.throws(() => slap(0), /慢了一步/);
  assert.equal(all('gameOver').length, 1);
  mgr.startGame('s0', { isRematch: true });
  checkDeck(room);
  assert.equal(flip(0), '2:1');
  assert.throws(() => slap(0, id), /慢了一步/);
  const other = setup(2);
  other.p[1].hand.push(...other.p[0].hand.splice(1));
  other.p[0].hand[0] = card(5);
  other.flip(0);
  other.clock.tick(120);
  assert.equal(other.slap(0).correct, true);
  assert.equal(other.p[0].hand.length, 1);
});

test('宴会抢铃 | 真人 15 秒代翻，断线不代拍，重连恢复，观战与房主权限', () => {
  const { p, mgr, room, clock, all, action, view } = setup(2);
  p[0].hand[0] = card(5);
  clock.tick(14999);
  assert.equal(all('cardFlipped').length, 0);
  clock.tick(1);
  assert.equal(all('cardFlipped')[0].source, 'timeout');
  mgr.handleDisconnect('s1');
  assert.throws(() => mgr.kickPlayer('s0', p[1].id), /保留/);
  clock.tick(15000);
  assert.equal(all('cardFlipped')[1].source, 'offline');
  assert.equal(all('bellResult').length, 0);
  const before = view().banquetBell;
  assert.equal(mgr.joinRoom('back',room.code,'P1',p[1].token).reconnected, true);
  assert.deepEqual(mgr.getViewForPlayer(room,p[1].id).banquetBell, before);
  mgr.joinRoom('watch', room.code, '观众');
  assert.throws(() => mgr.dispatchGameAction('watch','slapBell',{ flipId: before.flipId }), /存活/);
  assert.throws(() => mgr.dispatchGameAction('back','end_game'), /房主/);
  action(0, 'end_game');
  assert.equal(all('gameOver')[0].reason, 'host');
  assert.deepEqual(all('gameOver')[0].rankings.map(x=>x.rank), [1,1]);
  assert.equal(room.winnerId, null);
  assert.equal(clock.tasks.size, 0);
  mgr.returnToLobby('s0');
  assert.equal(view().banquetBell.result, null);
  assert.throws(() => mgr.updateSettings('back',{ botDifficulty: 'easy' }), /房主/);
  assert.throws(() => mgr.updateSettings('s0',{ botDifficulty: 'other' }), /无效/);
});

test('宴会抢铃 | 全桌无暗牌，凑五等待抢铃，否则回收后可继续', () => {
  for (const count of [1, 3]) {
    const { p, room, flip, clock, slap, view } = setup(2);
    for (const x of p) x.discard.push(...x.hand.splice(1));
    p[0].hand[0] = card(2);
    p[1].hand[0] = card(count);
    flip(0);
    flip(1);
    if (count === 3) {
      assert.equal(view().currentPlayerId, null);
      clock.tick(150);
      assert.equal(slap(0).correct, true);
      assert.equal(room.status, 'finished');
    } else {
      assert.deepEqual(p.map(x => x.hand.length), [28,28]);
      assert.equal(view().currentPlayerId, p[0].id);
      assert.throws(() => slap(1), /慢了一步/);
    }
  }
});

test('宴会抢铃 | 三档电脑的定时器分布与误拍率，翻牌和抢铃互相取消旧任务', t => {
  const N = 10000;
  for (const [difficulty, min, max, error] of [
    ['easy',900,1400,0.08], ['normal',600,900,0.04], ['hard',350,600,0.01]
  ]) {
    const { mgr, room, clock, p, flip, events, all } = setup(2, { bots: true, difficulty });
    const game = mgr.getGameModule(room);
    const ctx = mgr.createGameContext(room);
    const delays = [], turns = [];
    let mistakes = 0;
    for (let i = 0; i < 2*N; i++) {
      game.clearTimers(room);
      game.startGame(room, ctx);
      p[0].hand[0] = card(i < N ? 5 : 1);
      flip(0);
      events.length = 0;
      const [reaction] = room.bell.reactions;
      turns.push(room.bell.turnTimer.at - clock.now());
      if (i < N) delays.push(reaction.at - clock.now());
      else if (reaction) mistakes++;
    }
    const mean = values => values.reduce((a, b) => a+b, 0)/values.length;
    const stats = values => [Math.min(...values), mean(values).toFixed(2), Math.max(...values)];
    t.diagnostic(JSON.stringify({difficulty, N, reaction: stats(delays), flip: stats(turns), mistakes}));
    assert.ok(delays.every(x => x >= min && x <= max));
    assert.ok(Math.abs(mean(delays) - (min+max)/2) < 6);
    for (let j = 0; j < 5; j++) {
      const bin = delays.filter(x => Math.floor(5*(x-min)/(max-min+1)) === j);
      assert.ok(Math.abs(bin.length - N/5) < 200);
    }
    assert.ok(turns.every(x => x >= 800 && x <= 1500));
    assert.ok(Math.abs(mean(turns) - 1150) < 8);
    assert.ok(Math.abs(mistakes / N - error) < 0.01);
    game.clearTimers(room);
    game.startGame(room, ctx);
    p[0].hand[0] = card(5);
    p[1].hand[0] = card(1);
    flip(0);
    const old = room.bell.reactions[0];
    const turn = room.bell.turnTimer;
    clock.tick(Math.min(old.at, turn.at));
    if (old.at < turn.at) {
      assert.equal(all('bellResult')[0].winnerId, p[1].id);
      assert.ok(!clock.tasks.has(turn));
    } else {
      assert.equal(all('cardFlipped')[1].source, 'bot');
      assert.ok(!clock.tasks.has(old));
    }
    game.clearTimers(room);
    assert.equal(clock.tasks.size, 0);
  }
});

for (const n of [2,6]) {
  test('宴会抢铃 | ' + n + ' 人完整模拟，逐步核对 56 张牌与自然胜利', t => {
    const { room, p, flip, slap, clock, view, all } = setup(n, { bots: true, seed: n*721 });
    // A simulated human reacts in 250ms to the public tops. Bots run their real timers.
    let seen = null;
    for (let step = 0; room.status === 'playing' && step < 10000; step++) {
      checkDeck(room);
      const { currentPlayerId, banquetBell: state } = view();
      const totals = {};
      for (const { topCard: c } of state.piles) {
        if (c) totals[c.fruit] = (totals[c.fruit] || 0) + c.count;
      }
      const fresh = seen !== state.flipId;
      seen = state.flipId;
      if (fresh && p[0].alive && Object.values(totals).includes(5)) {
        clock.tick(250);
        assert.equal(slap(0).correct, true);
      } else if (currentPlayerId === p[0].id) {
        clock.tick(400);
        flip(0);
      } else {
        assert.ok(clock.tasks.size, 'no progress');
        clock.tick(Math.min(...[...clock.tasks].map(job => job.at)) - clock.now());
      }
    }
    checkDeck(room);
    const [result] = all('gameOver');
    assert.equal(room.status, 'finished');
    assert.equal(result.reason, 'all_cards');
    assert.equal(result.rankings[0].totalCount, 56);
    assert.equal(all('playerEliminated').length, n-1);
    assert.equal(clock.tasks.size, 0);
    t.diagnostic(JSON.stringify({ players: n, flips: all('cardFlipped').length,
      bells: all('bellResult').length, misses: all('bellResult').filter(r=>!r.correct).length,
      winner: result.rankings[0].nickname, counts: result.rankings.map(r => r.totalCount) }));
  });
}

test('宴会抢铃 | 真实 Socket.IO 直连与通用路由共享锁、重连状态、提前排名', { timeout: 10000 }, async () => {
  const { createGameServer } = await import('../server/index.js');
  const { io } = await import('socket.io-client');
  const { once } = await import('node:events');
  const srv = createGameServer();
  const clients = [];
  try {
    srv.httpServer.listen(0, '127.0.0.1');
    await once(srv.httpServer, 'listening');
    const base = 'http://127.0.0.1:' + srv.httpServer.address().port;
    const catalog = await (await fetch(base + '/api/games')).json();
    const meta = catalog.games.find(g => g.id === 'banquet_bell');
    assert.deepEqual([meta.name, meta.minPlayers, meta.maxPlayers], ['宴会抢铃', 2, 6]);
    async function connect() {
      const s = io(base, { transports: ['websocket'], forceNew: true, reconnection: false });
      clients.push(s);
      await once(s, 'connect');
      return s;
    }
    const send = (s, event, data = {}) => s.timeout(2000).emitWithAck(event, data);
    const a = await connect(), b = await connect();
    const { roomCode } = await send(a, 'create_room', { nickname: '甲', gameType: 'banquet_bell' });
    const guest = { nickname: '乙', roomCode };
    const { token, playerId } = await send(b, 'join_room', guest);
    assert.equal((await send(a,'update_settings',{ botDifficulty: 'hard' })).ok, true);
    assert.equal((await send(a,'start_game')).ok, true);
    const room = srv.manager.rooms.get(roomCode);
    const [host, other] = room.players;
    // Move an existing five to the top without changing deck composition.
    const owner = [host, other].find(p => p.hand.some(c => c.count === 5));
    const idx = owner.hand.findIndex(c => c.count === 5);
    [host.hand[0], owner.hand[idx]] = [owner.hand[idx], host.hand[0]];
    const flipped = once(b,'cardFlipped');
    const { flipId } = await send(a, 'flipCard');
    assert.equal((await flipped)[0].flipId, flipId);
    const results = [];
    a.on('bellResult', r => results.push(r));
    await new Promise(resolve => setTimeout(resolve, 125));
    const replies = await Promise.all([
      send(b,'slapBell',{ flipId, ts: 0 }),
      send(a,'game_action',{ action: 'slapBell', flipId, ts: 1e15 })
    ]);
    assert.equal(replies.filter(r => r.ok && r.correct).length, 1);
    assert.equal(replies.filter(r => r.error === '慢了一步').length, 1);
    const winner = replies[0].ok ? b : a;
    assert.equal((await send(winner, 'game_action', { action: 'flipCard', flipId })).ok, true);
    const before = srv.manager.getViewForPlayer(room, playerId).banquetBell;
    b.disconnect();
    const reconnected = await connect();
    const snapshot = once(reconnected,'room_state');
    assert.equal((await send(reconnected, 'join_room', { ...guest, token })).reconnected, true);
    assert.deepEqual((await snapshot)[0].banquetBell, before);
    assert.equal(results.length, 1);
    assert.equal(results[0].winnerId, winner === b ? playerId : host.id);
    const end = once(reconnected, 'gameOver');
    assert.equal((await send(a,'game_action',{ action: 'end_game' })).ok, true);
    const [result] = await end;
    assert.equal(result.reason, 'host');
    assert.deepEqual(result.rankings.map(r => r.totalCount), winner === b ? [29,27] : [28,28]);
    checkDeck(room);
  } finally {
    clients.forEach(c => c.close());
    await srv.close();
  }
});
