import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { createGameServer } from '../server/index.js';
import { botBid } from '../server/games/freakGames/auction.js';
import { GameManager } from '../server/gameEngine.js';
import {
  RACE_MEDAL_POINTS,
  RACE_TRACK_TYPES,
  RACERS,
  RACER_MAP,
  TRACK_LENGTH
} from '../server/games/freakGames/racers.js';

function createSeededRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeManager(opts = {}) {
  const events = [];
  const privateEvents = [];
  const mgr = new GameManager({
    rng: opts.rng ?? createSeededRng(101),
    fgPromptTimeoutMs: opts.promptTimeoutMs ?? 5000,
    fgWeatherEnabled: opts.fgWeatherEnabled ?? false,
    fgItemsEnabled: opts.fgItemsEnabled ?? false,
    fgSpectatorBetEnabled: opts.fgSpectatorBetEnabled ?? false,
    botDelayMs: 5,
    fgAuctionRevealMs: 0,
    onRoomEvent: (_room, name, payload) => events.push({ name, payload }),
    onPrivateEvent: (playerId, name, payload) => privateEvents.push({ playerId, name, payload }),
    ...opts
  });
  return { mgr, events, privateEvents };
}

function setupRoom(mgr, count = 4, settings = {}) {
  const host = mgr.createRoom('sock_0', '玩家0', 'freak_games');
  const code = host.room.code;
  const players = [{ socketId: 'sock_0', ...host.player }];
  for (let i = 1; i < count; i++) {
    const sid = `sock_${i}`;
    const res = mgr.joinRoom(sid, code, `玩家${i}`);
    players.push({ socketId: sid, ...res.player });
  }
  if (Object.keys(settings).length > 0) {
    mgr.updateSettings('sock_0', settings);
  }
  return { room: host.room, code, players };
}

function finishAuction(mgr, room, players) {
  for (let round = 1; round <= 4; round++) {
    const { auctionId, revealed } = room.fg.auction;
    assert.equal(room.fg.auction.round, round);
    assert.equal(revealed.length, players.length + 2);
    players.forEach((p, i) => mgr.dispatchGameAction(p.socketId, 'submit_bid', {
      auctionId, racerId: revealed[i], amount: 10
    }));
  }
  assert.equal(room.phase, 'LINEUP');
}

function forceLineupAndReveal(mgr, room, players, lineupByIndex) {
  const fg = room.fg;
  for (let i = 0; i < players.length; i++) {
    const wanted = lineupByIndex[i];
    const roster = fg.rosters.get(players[i].id);
    for (let k = 0; k < wanted.length; k++) {
      roster[k] = {
        racerId: wanted[k],
        used: false,
        satOutLastRace: roster[k]?.satOutLastRace || false,
        pickedBatch: 1
      };
    }
    mgr.dispatchGameAction(players[i].socketId, 'submit_lineup', { racerIds: wanted });
  }
}

test('Four rounds yield exactly four distinct racers per seat for every table size', () => {
  assert.equal(RACERS.length, 42);
  assert.equal(new Set(RACERS.map(r => r.id)).size, 42);
  for (let n = 2; n <= 6; n++) {
    const { mgr, events } = makeManager();
    const { room, players } = setupRoom(mgr, n);
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    const rosters = [...room.fg.rosters.values()];
    for (const roster of rosters) assert.deepEqual(roster.map(e => e.pickedBatch), [1, 2, 3, 4]);
    assert.equal(new Set(rosters.flat().map(r => r.racerId)).size, n * 4);
    assert.equal(events.filter(e => e.payload.kind === 'auction_reveal').length, 4);
    assert.equal(room.fg.auction, null);
    assert.ok([...room.fg.scores.values()].every(x => x === 0));
    mgr.clearAllTimers(room);
  }
});

test('Socket.IO: sealed bids, rebids and secret lineup expose only counts and own choices', async () => {
  const server = createGameServer();
  const clients = [];
  try {
    server.httpServer.listen(0, '127.0.0.1');
    await once(server.httpServer, 'listening');
    const url = 'http://127.0.0.1:' + server.httpServer.address().port;
    async function connect() {
      const socket = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
      const client = {
        socket, packets: [],
        send: (event, payload = {}) => socket.timeout(3000).emitWithAck(event, payload)
      };
      clients.push(client);
      socket.onAny((event, data, ...extra) => client.packets.push({ event, data, extra }));
      socket.on('room_state', state => { client.state = state; });
      await once(socket, 'connect');
      return client;
    }
    const host = await connect();
    const { roomCode } = await host.send('create_room', { gameType: 'freak_games', nickname: '队长甲' });
    for (const nickname of ['队长乙', '队长丙']) {
      const player = await connect();
      assert.ok((await player.send('join_room', { roomCode, nickname })).ok);
    }
    assert.ok((await host.send('update_settings', {
      abilitiesEnabled: false,
      weatherEnabled: false,
      itemsEnabled: false,
      spectatorBetEnabled: false
    })).ok);
    assert.ok((await host.send('start_game')).ok);
    const spectator = await connect();
    // Await delivery on every connection independently of sender acknowledgement.
    async function broadcast(action, ready) {
      const received = clients.map(c => new Promise((resolve, reject) => {
        if (!action && ready(c.state)) return resolve();
        const timeout = setTimeout(() => {
          c.socket.off('room_state', check);
          reject(new Error('Missing auction or lineup broadcast'));
        }, 3500);
        function check(state) {
          if (!ready(state)) return;
          clearTimeout(timeout);
          c.socket.off('room_state', check);
          resolve();
        }
        c.socket.on('room_state', check);
      }));
      if (!action) return Promise.all(received);
      const [result] = await Promise.all([action(), ...received]);
      assert.ok(result.ok, result.error);
      return result;
    }
    await broadcast(() => spectator.send('join_room', { roomCode, nickname: '观众' }),
      state => state.players.length === 4);
    assert.equal(spectator.state.me.spectator, true);
    server.manager.options.fgAuctionRevealMs = 80;
    for (let step = 1; step <= 5; step++) {
      const { auctionId, revealed, attempt } = host.state.freakGames.auction;
      const before = clients.map(c => c.state);
      assert.equal(attempt, step === 2 ? 2 : 1);
      const locked = new Map();
      const order = step === 2 ? [2, 1] : [2, 0, 1];
      const input = i => ({
        action: 'submit_bid', auctionId, racerId: revealed[step === 1 ? 0 : i].id, amount: 20 - i
      });
      assert.equal((await spectator.send('game_action', input(1))).ok, false);
      for (const index of order) {
        const bid = input(index);
        locked.set(index, { racerId: bid.racerId, amount: bid.amount });
        clients.forEach(c => { c.packets.length = 0; });
        const last = locked.size === order.length;
        const ack = await broadcast(() => clients[index].send('game_action', bid), state =>
          last ? state.phase === 'AUCTION_REVEAL' : state.freakGames.auction.submittedCount === locked.size);
        assert.deepEqual(ack, { ok: true });
        clients.forEach((client, i) => {
          if (!last) {
            const expected = structuredClone(before[i]);
            expected.serverNow = client.state.serverNow;
            const auction = expected.freakGames.auction;
            auction.submittedCount = locked.size;
            auction.myBid = locked.get(i) ?? null;
            if (locked.has(i)) auction.canBid = false;
            assert.deepEqual(client.packets, [{ event: 'room_state', data: expected, extra: [] }]);
          } else {
            const [event, snapshot] = client.packets;
            assert.equal(event.data.kind, 'auction_reveal');
            const result = snapshot.data.freakGames.auction.result;
            assert.deepEqual(event.data.result, result);
            assert.equal(result.auctionId, auctionId);
            assert.deepEqual(result.bids.map(b => b.amount), step === 2 ? [19, 18] : [20, 19, 18]);
            assert.deepEqual(result, clients[0].packets[0].data.result);
          }
        });
      }
      await broadcast(null, state =>
        step === 5 ? state.phase === 'LINEUP' : state.phase === 'AUCTION' &&
          state.freakGames.auction.auctionId !== auctionId);
    }
    assert.equal(host.state.phase, 'LINEUP');
    const initial = clients.map(c => c.state);
    for (const { freakGames: fg } of initial) {
      assert.ok(!('submittedPlayerIds' in fg));
      assert.equal(fg.submittedCount, 0);
      assert.equal(fg.totalLineupCount, 3);
      assert.equal(fg.myLineup, null);
    }

    const lineups = new Map();
    async function submit(player, pick) {
      const racerIds = [player.state.freakGames.myRoster[pick].racerId];
      lineups.set(player, racerIds);
      clients.forEach(c => { c.packets.length = 0; });
      const ack = await broadcast(() => player.send('game_action', { action: 'submit_lineup', racerIds }),
        () => true);
      assert.deepEqual(ack, { ok: true });
    }
    // Different seat order and a changed pick must not disclose who acted.
    for (const [index, pick] of [[2, 0], [0, 0], [2, 1]]) {
      await submit(clients[index], pick);
      clients.forEach((client, i) => {
        assert.deepEqual(client.packets.map(p => p.event), ['room_state']);
        assert.deepEqual(client.packets[0].extra, []);
        const { serverNow, ...actual } = client.packets[0].data;
        const { serverNow: initialClock, ...baseline } = initial[i];
        // Compare every field, including logs, timestamps, seat and roster metadata.
        assert.deepEqual(actual, {
          ...baseline,
          freakGames: {
            ...baseline.freakGames,
            submittedCount: lineups.size,
            myLineup: lineups.get(client) ?? null
          }
        });
      });
    }

    await submit(clients[1], 0);
    for (const client of clients) {
      const { phase, logs, freakGames: fg } = client.state;
      assert.equal(phase, 'RACE_TURN');
      assert.equal(fg.submittedCount, 0);
      assert.equal(fg.myLineup, null);
      const reveals = logs.filter(l => l.text.includes('阵容揭晓'));
      assert.equal(reveals.length, 1);
      assert.ok(!logs.some(l => l.text.includes('已秘密提交')));
      for (const [player, [id]] of lineups) {
        assert.ok(reveals[0].text.includes(RACER_MAP[id].name + '(' + player.state.me.nickname + ')'));
      }
      const starts = client.packets.filter(p => p.event === 'fg_event' && p.data.kind === 'race_start');
      assert.equal(starts.length, 1);
    }
  } finally {
    clients.forEach(c => c.socket.close());
    await server.close();
  }
});

test('Two-seat lineup needs one racer each and timeout still reveals both teams', async () => {
  const { mgr, events } = makeManager({ promptTimeoutMs: 50 });
  const { room, players } = setupRoom(mgr, 2, { abilitiesEnabled: false });
  try {
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    const racerIds = room.fg.rosters.get(players[0].id).slice(-1).map(r => r.racerId);
    const logCount = room.logs.length;
    mgr.dispatchGameAction(players[0].socketId, 'submit_lineup', { racerIds });
    const view = mgr.getViewForPlayer(room, players[1].id).freakGames;
    assert.equal(view.submittedCount, 1);
    assert.equal(view.totalLineupCount, 2);
    assert.equal(view.myLineup, null);
    assert.equal(room.logs.length, logCount);
    await new Promise(resolve => setTimeout(resolve, 90));
    assert.equal(room.phase, 'RACE_TURN');
    assert.equal(room.fg.runners.length, 2);
    assert.equal(events.filter(e => e.payload.kind === 'race_start').length, 1);
    assert.equal(room.logs.filter(l => l.text.includes('阵容揭晓')).length, 1);
  } finally {
    mgr.clearAllTimers(room);
  }
});

test('Stage 1: Secret lineup privacy & calm race without abilities (Gold 3 / Silver 2)', () => {
  const { mgr } = makeManager();
  const { room, players } = setupRoom(mgr, 4, { abilitiesEnabled: false });
  mgr.startGame(players[0].socketId);
  finishAuction(mgr, room, players);

  // P0 submits secretly; P1 must NOT see P0's chosen racer
  const p0Pick = room.fg.rosters.get(players[0].id)[0].racerId;
  mgr.dispatchGameAction(players[0].socketId, 'submit_lineup', { racerIds: [p0Pick] });
  const p0View = mgr.getViewForPlayer(room, players[0].id);
  const p1View = mgr.getViewForPlayer(room, players[1].id);
  assert.deepEqual(p0View.freakGames.myLineup, [p0Pick]);
  assert.equal(p1View.freakGames.myLineup, null);
  assert.equal(p1View.freakGames.submittedCount, 1);
  assert.equal(p1View.freakGames.totalLineupCount, 4);
  assert.ok(!('submittedPlayerIds' in p1View.freakGames));
  assert.ok(!room.logs.some(log => log.text.includes('已秘密提交')));
  assert.equal(p1View.freakGames.runners.length, 0);

  // Remaining players submit -> reveals simultaneously & enters RACE_TURN (no pre-race abilities)
  for (let i = 1; i < 4; i++) {
    const rid = room.fg.rosters.get(players[i].id)[0].racerId;
    mgr.dispatchGameAction(players[i].socketId, 'submit_lineup', { racerIds: [rid] });
  }
  assert.equal(room.phase, 'RACE_TURN');
  assert.equal(room.fg.track.type, 'calm');
  assert.equal(room.fg.runners.length, 4);

  // Force runner 0 and runner 1 to pos 28 so they finish 1st and 2nd on roll 3
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  room.fg.runners[0].pos = 28;
  room.fg.runners[1].pos = 28;
  room.fg.currentRunnerIdx = 0;

  mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
  mgr.dispatchGameAction(byId[room.fg.runners[0].ownerId].socketId, 'roll_dice');
  assert.equal(room.fg.runners[0].finished, true);
  assert.equal(room.fg.runners[0].finishRank, 1);
  assert.equal(room.phase, 'RACE_TURN');

  mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 4 });
  mgr.dispatchGameAction(byId[room.fg.runners[1].ownerId].socketId, 'roll_dice');
  assert.equal(room.phase, 'RACE_RESULT');
  assert.equal(room.fg.scores.get(room.fg.runners[0].ownerId), RACE_MEDAL_POINTS[0].gold); // 3
  assert.equal(room.fg.scores.get(room.fg.runners[1].ownerId), RACE_MEDAL_POINTS[0].silver); // 2

  mgr.clearAllTimers(room);
});

test('Stage 2 (Key Complex Cases): 香蕉皮绊倒, 交换生换位, 双胞胎复制, 预言家猜中', () => {
  // 1. 香蕉皮绊倒 (runner passing banana peel gets tripped and skips next move)
  {
    const { mgr } = makeManager();
    const { room, players } = setupRoom(mgr, 3, { abilitiesEnabled: true });
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    forceLineupAndReveal(mgr, room, players, [['swift_rabbit'], ['banana_peel'], ['pogo_frog']]);
    assert.equal(room.phase, 'RACE_TURN');

    room.fg.runners[0].pos = 2;
    room.fg.runners[1].pos = 5; // banana peel at 5
    room.fg.currentRunnerIdx = 0;

    // P0 rolls 5 -> swift_rabbit +1 = 6 -> moves 2 -> 8, passes banana peel at 5 -> tripped!
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 5 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].pos, 8);
    assert.equal(room.fg.runners[0].tripped, true);

    // P1 & P2 roll 1 each -> back to P0, P0 is tripped so skips turn automatically -> now P1's turn!
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 1 });
    mgr.dispatchGameAction(players[1].socketId, 'roll_dice');
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 1 });
    mgr.dispatchGameAction(players[2].socketId, 'roll_dice');

    assert.equal(room.fg.runners[0].tripped, false, 'Tripped flag cleared after skipping');
    assert.equal(room.fg.runners[0].pos, 8, 'P0 did not move on skipped turn');
    assert.equal(room.fg.runners[room.fg.currentRunnerIdx].ownerId, players[1].id, 'Turn advanced to P1');
    mgr.clearAllTimers(room);
  }

  // 2. 交换生换位 (swaps position with random other unfinished runner)
  {
    const { mgr } = makeManager({ rng: () => 0.0 }); // always picks first other runner
    const { room, players } = setupRoom(mgr, 3, { abilitiesEnabled: true });
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    forceLineupAndReveal(mgr, room, players, [['exchange_student'], ['pogo_frog'], ['bubble_crab']]);

    room.fg.runners[0].pos = 2;
    room.fg.runners[1].pos = 24;
    room.fg.currentRunnerIdx = 0;

    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 1 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.phase, 'ABILITY_PROMPT');
    assert.equal(room.fg.activePrompt.kind, 'exchange_pick');
    mgr.dispatchGameAction(players[0].socketId, 'respond_prompt', { choice: 'swap' });

    assert.equal(room.fg.runners[0].pos, 24, 'Exchange student moved to target pos 24');
    assert.equal(room.fg.runners[1].pos, 3, 'Target swapped to exchange student pos 3');
    mgr.clearAllTimers(room);
  }

  // 3. 双胞胎复制 (copies previous gold-medal racer's ability in Race 2)
  {
    const { mgr } = makeManager();
    const { room, players } = setupRoom(mgr, 3, { abilitiesEnabled: true });
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    forceLineupAndReveal(mgr, room, players, [['swift_rabbit'], ['pogo_frog'], ['bubble_crab']]);

    // Make swift_rabbit win Gold in Race 1
    room.fg.runners[0].pos = 29;
    room.fg.runners[1].pos = 29;
    room.fg.currentRunnerIdx = 0;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
    mgr.dispatchGameAction(players[1].socketId, 'roll_dice');
    assert.equal(room.phase, 'RACE_RESULT');
    assert.equal(room.fg.lastGoldRacerId, 'swift_rabbit');

    // Race 2: P1 sends twins -> should copy swift_rabbit (+1 move)
    mgr.dispatchGameAction(players[0].socketId, 'next_race');
    assert.equal(room.phase, 'LINEUP');
    forceLineupAndReveal(mgr, room, players, [['pogo_frog'], ['twins'], ['bubble_crab']]);
    const twinsRunner = room.fg.runners.find((r) => r.racerId === 'twins');
    assert.equal(twinsRunner.effectiveAbility, 'swift_rabbit');
    assert.equal(twinsRunner.copiedFromName, '疾风兔');

    twinsRunner.pos = 6;
    room.fg.currentRunnerIdx = room.fg.runners.indexOf(twinsRunner);
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
    mgr.dispatchGameAction(players[1].socketId, 'roll_dice');
    assert.equal(twinsRunner.pos, 9, 'Twins copied swift_rabbit: 6 + 2 + 1 = 9 (plain tile on wild track)');
    mgr.clearAllTimers(room);
  }

  // 4. 预言家猜中 (secret pre-race guess awards silver medal points on finish)
  {
    const { mgr } = makeManager();
    const { room, players } = setupRoom(mgr, 3, { abilitiesEnabled: true });
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    forceLineupAndReveal(mgr, room, players, [['oracle'], ['pogo_frog'], ['bubble_crab']]);

    assert.equal(room.phase, 'ABILITY_PROMPT');
    assert.equal(room.fg.activePrompt.kind, 'oracle_pick');
    const p1Runner = room.fg.runners[1];
    mgr.dispatchGameAction(players[0].socketId, 'respond_prompt', { choice: p1Runner.id });
    assert.equal(room.phase, 'RACE_TURN');

    // P1 must NOT see P0's prediction
    const p1View = mgr.getViewForPlayer(room, players[1].id);
    assert.deepEqual(p1View.freakGames.myOraclePredictions, {});

    // P1 wins Gold, P2 wins Silver -> P0 (oracle) gets silver points (+2)
    room.fg.runners[1].pos = 29;
    room.fg.runners[2].pos = 29;
    room.fg.currentRunnerIdx = 1;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
    mgr.dispatchGameAction(players[1].socketId, 'roll_dice');
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
    mgr.dispatchGameAction(players[2].socketId, 'roll_dice');

    assert.equal(room.phase, 'RACE_RESULT');
    assert.equal(room.fg.scores.get(players[0].id), RACE_MEDAL_POINTS[0].silver, 'Oracle earned +2 silver points');
    assert.equal(room.fg.lastRaceSummary.oracleReveals[0].hit, true);
    mgr.clearAllTimers(room);
  }
});

test('Stage 2 (Core Abilities Sweep): turtle, spring, unlucky, sisyphus, gambler, lucky, magnet, bulldozer, giant_baby, shadow, roadblock, cheerleader, jinx, portal, goalkeeper, benchwarmer', () => {
  // Movement abilities + Sisyphus + Cheerleader
  {
    const { mgr } = makeManager();
    const { room, players } = setupRoom(mgr, 6, { abilitiesEnabled: true });
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    forceLineupAndReveal(mgr, room, players, [
      ['grandpa_turtle'],
      ['spring_shoes'],
      ['unlucky_egg'],
      ['sisyphus'],
      ['cheerleader'],
      ['rubber_band']
    ]);

    // Sisyphus got +4 pre-race
    assert.equal(room.fg.scores.get(players[3].id), 4);

    // Turtle rolls 6 -> upgraded fixed 2 (immune to slow/knockback), cheerleader gets +1 for roll 6
    room.fg.currentRunnerIdx = 0;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 6 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].pos, 2);
    assert.equal(room.fg.scores.get(players[4].id), 1);

    // Spring shoes rolls 2 (even) -> +2 = 4
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
    mgr.dispatchGameAction(players[1].socketId, 'roll_dice');
    assert.equal(room.fg.runners[1].pos, 4);

    // Unlucky egg rolls 1 -> 6
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 1 });
    mgr.dispatchGameAction(players[2].socketId, 'roll_dice');
    assert.equal(room.fg.runners[2].pos, 6);

    // Sisyphus at pos 12 rolls 6 -> back to 0 and -1 score (4 -> 3), cheerleader +1 (1 -> 2)
    room.fg.runners[3].pos = 12;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 6 });
    mgr.dispatchGameAction(players[3].socketId, 'roll_dice');
    assert.equal(room.fg.runners[3].pos, 0);
    assert.equal(room.fg.scores.get(players[3].id), 3);
    assert.equal(room.fg.scores.get(players[4].id), 2);

    // Cheerleader rolls 2 -> moves to 2
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
    mgr.dispatchGameAction(players[4].socketId, 'roll_dice');

    // Rubber band at pos 0, leader is 16 -> gap 16 -> floor(16/4) = +4; roll 2 -> 6
    room.fg.runners[2].pos = 16;
    room.fg.runners[5].pos = 0;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
    mgr.dispatchGameAction(players[5].socketId, 'roll_dice');
    assert.equal(room.fg.runners[5].pos, 6);

    mgr.clearAllTimers(room);
  }

  // Disrupt & Special: magnet, bulldozer, giant_baby, shadow, roadblock, goalkeeper, benchwarmer
  {
    const { mgr } = makeManager();
    const { room, players } = setupRoom(mgr, 6, { abilitiesEnabled: true });
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    forceLineupAndReveal(mgr, room, players, [
      ['bulldozer'],
      ['roadblock'],
      ['giant_baby'],
      ['shadow'],
      ['goalkeeper'],
      ['benchwarmer']
    ]);

    // Bulldozer lands on same tile (10) as benchwarmer -> pushes benchwarmer back to 8
    room.fg.runners[0].pos = 7;
    room.fg.runners[5].pos = 10;
    room.fg.runners[5].satOutLastRace = true;
    room.fg.runners[3].pos = 1; // shadow
    room.fg.currentRunnerIdx = 0;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].pos, 10);
    assert.equal(room.fg.runners[5].pos, 8, 'Bulldozer pushed benchwarmer back 2');
    assert.equal(room.fg.runners[3].pos, 4, 'Nerfed Shadow chases max +3 per trigger (1 -> 4)');

    // Roadblock test: benchwarmer lands on roadblock at 12 -> bounces back to 11
    room.fg.runners[1].pos = 12; // roadblock
    room.fg.runners[5].pos = 8; // satOutLastRace (+2)
    room.fg.currentRunnerIdx = 5;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 }); // 8 + 2 + 2 = 12
    mgr.dispatchGameAction(players[5].socketId, 'roll_dice');
    assert.equal(room.fg.runners[5].pos, 11, 'Benchwarmer (+2) hit roadblock at 12 -> bounced to 11');

    // Giant baby test: goalkeeper overtakes giant baby at 14 (13 -> 16, pushed back to 15)
    room.fg.runners[2].pos = 14; // giant baby
    room.fg.runners[4].pos = 13; // goalkeeper
    room.fg.currentRunnerIdx = 4;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
    mgr.dispatchGameAction(players[4].socketId, 'roll_dice');
    assert.equal(room.fg.runners[4].pos, 15, 'Giant baby pushed overtaker back 1');

    // Upgraded Goalkeeper test: goalkeeper at 28 blocks trailing runner at 27 from overtaking (stops at same tile 28)
    room.fg.runners[4].pos = 28;
    room.fg.runners[0].pos = 27;
    room.fg.currentRunnerIdx = 0;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 4 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].pos, 28, 'Upgraded Goalkeeper at 28 blocked trailing runner from overtaking');

    mgr.clearAllTimers(room);
  }

  // Interactive: jinx_crow, mystery_egg, gambler, lucky_star, portal_cat, scavenger, magnet_monster
  {
    const { mgr } = makeManager();
    const { room, players } = setupRoom(mgr, 4, { abilitiesEnabled: true });
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    forceLineupAndReveal(mgr, room, players, [
      ['jinx_crow'],
      ['mystery_egg'],
      ['gambler'],
      ['lucky_star']
    ]);

    // Pre-race prompt 1: jinx_crow curses P2 (gambler)
    assert.equal(room.phase, 'ABILITY_PROMPT');
    assert.equal(room.fg.activePrompt.kind, 'jinx_pick');
    mgr.dispatchGameAction(players[0].socketId, 'respond_prompt', { choice: room.fg.runners[2].id });
    assert.equal(room.fg.runners[2].jinxed, true);

    // Pre-race prompt 2: mystery_egg picks option 0
    assert.equal(room.fg.activePrompt.kind, 'egg_pick');
    const eggChoice = room.fg.activePrompt.options[0].value;
    mgr.dispatchGameAction(players[1].socketId, 'respond_prompt', { choice: eggChoice });
    assert.equal(room.fg.runners[1].effectiveAbility, eggChoice);

    // Lucky star reroll test (P3)
    room.fg.runners[3].pos = 0;
    room.fg.currentRunnerIdx = 3;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 1 });
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 5 });
    mgr.dispatchGameAction(players[3].socketId, 'roll_dice');
    assert.equal(room.phase, 'ABILITY_PROMPT');
    assert.equal(room.fg.activePrompt.kind, 'lucky_reroll');
    mgr.dispatchGameAction(players[3].socketId, 'respond_prompt', { choice: 'reroll' });
    assert.equal(room.fg.runners[3].pos, 5, 'Lucky star rerolled 1 -> 5');
    assert.equal(room.fg.runners[3].rerollUsed, true);

    // Magnet monster + wild track star + scavenger + portal_cat
    room.fg.track.type = 'wild';
    room.fg.track.stars = [5, 13];
    room.fg.track.arrows = [{ from: 4, to: 10 }, { from: 22, to: 28 }];

    room.fg.runners[0].effectiveAbility = 'scavenger';
    room.fg.runners[0].pos = 2;
    room.fg.currentRunnerIdx = 0;
    const prevScore = room.fg.scores.get(players[0].id);
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.scores.get(players[0].id), prevScore + 2, 'Scavenger on star tile = +1 +1 = +2');

    room.fg.runners[0].effectiveAbility = 'portal_cat';
    room.fg.runners[0].pos = 1;
    room.fg.currentRunnerIdx = 0;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.phase, 'ABILITY_PROMPT');
    assert.equal(room.fg.activePrompt.kind, 'portal_pick');
    mgr.dispatchGameAction(players[0].socketId, 'respond_prompt', { choice: '28' });
    assert.equal(room.fg.runners[0].pos, 28, 'Portal cat teleported to chosen exit 28');

    room.fg.runners[0].effectiveAbility = 'magnet_monster';
    room.fg.runners[0].pos = 10;
    room.fg.runners[3].pos = 15; // 3 ahead after moving 10 -> 12
    room.fg.currentRunnerIdx = 0;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.phase, 'ABILITY_PROMPT');
    assert.equal(room.fg.activePrompt.kind, 'magnet_pick');
    mgr.dispatchGameAction(players[0].socketId, 'respond_prompt', { choice: room.fg.runners[3].id });
    assert.equal(room.fg.runners[3].pos, 11, 'Magnet monster pulled runner 3 to behind self (11)');

    mgr.clearAllTimers(room);
  }
});

test('Stage 2: Prompt timeout defaults safely without stalling', async () => {
  const { mgr } = makeManager({ promptTimeoutMs: 40 });
  const { room, players } = setupRoom(mgr, 3, { abilitiesEnabled: true });
  mgr.startGame(players[0].socketId);
  finishAuction(mgr, room, players);
  forceLineupAndReveal(mgr, room, players, [['jinx_crow'], ['pogo_frog'], ['bubble_crab']]);
  assert.equal(room.phase, 'ABILITY_PROMPT');

  await new Promise((r) => setTimeout(r, 85));
  assert.equal(room.phase, 'RACE_TURN', 'Timed-out prompt should default to skip and start race turn');
  assert.equal(room.fg.runners[1].jinxed, false);
  assert.equal(room.fg.runners[2].jinxed, false);
  mgr.clearAllTimers(room);
});

test('Stage 3: Full 4-race championship (calm/wild/calm/wild) for 2p and 6p + reconnect + rematch', () => {
  for (const playerCount of [2, 6]) {
    const { mgr } = makeManager({ rng: createSeededRng(playerCount * 999) });
    const { room, code, players } = setupRoom(mgr, playerCount, { abilitiesEnabled: true });
    const byId = Object.fromEntries(players.map((p) => [p.id, p]));
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);

    for (let raceIdx = 0; raceIdx < 4; raceIdx++) {
      assert.equal(room.phase, 'LINEUP');
      assert.equal(room.fg.track.type, RACE_TRACK_TYPES[raceIdx]);
      const picksPerRace = 1;

      for (const p of players) {
        const unused = room.fg.rosters.get(p.id).filter((e) => !e.used).slice(0, picksPerRace);
        assert.equal(unused.length, picksPerRace);
        mgr.dispatchGameAction(byId[p.id].socketId, 'submit_lineup', {
          racerIds: unused.map((e) => e.racerId)
        });
      }

      // Test mid-game disconnect & reconnect during Race 2
      if (raceIdx === 1) {
        const target = players[1];
        mgr.handleDisconnect(target.socketId);
        const newSock = `sock_reconn_${playerCount}`;
        const reconn = mgr.joinRoom(newSock, code, target.nickname, target.token);
        assert.equal(reconn.reconnected, true);
        byId[target.id].socketId = newSock;
        const view = mgr.getViewForPlayer(room, target.id);
        assert.equal(view.freakGames.raceIndex, 1);
        assert.equal(view.freakGames.myRoster.length, 4);
      }

      // Step through race deterministically
      let turns = 0;
      while (room.phase !== 'RACE_RESULT' && turns < 300) {
        turns++;
        if (room.phase === 'ABILITY_PROMPT' && room.fg.activePrompt) {
          const prm = room.fg.activePrompt;
          mgr.dispatchGameAction(byId[prm.playerId].socketId, 'respond_prompt', {
            choice: prm.defaultChoice
          });
        } else if (room.phase === 'RACE_TURN') {
          const cur = room.fg.runners[room.fg.currentRunnerIdx];
          mgr.dispatchGameAction(byId[cur.ownerId].socketId, 'roll_dice');
        } else {
          break;
        }
      }
      assert.equal(room.phase, 'RACE_RESULT', `${playerCount}p Race ${raceIdx + 1} should finish`);
      assert.equal(room.fg.finishOrder.length, 2);

      mgr.dispatchGameAction(byId[players[0].id].socketId, 'next_race');
    }

    assert.equal(room.status, 'finished', `${playerCount}p championship should finish after 4 races`);
    assert.ok(room.winnerId, `${playerCount}p winnerId should be set`);

    // Every racer drafted should be used after 4 races!
    for (const p of players) {
      const unused = room.fg.rosters.get(p.id).filter((e) => !e.used);
      assert.equal(unused.length, 0, `${playerCount}p player should have used all drafted racers`);
    }

    // Rematch starts cleanly
    mgr.startGame(byId[players[0].id].socketId, { isRematch: true });
    assert.equal(room.status, 'playing');
    assert.equal(room.phase, 'AUCTION');
    assert.equal(room.fg.scores.get(players[0].id), 0);

    mgr.clearAllTimers(room);
  }
});

test('Tied highs draw by seat, only winners pay, repeated rebids keep the reserve and unsold pool', t => {
  const { mgr, events } = makeManager();
  const { room, players } = setupRoom(mgr, 4);
  t.after(() => mgr.clearAllTimers(room));
  mgr.startGame('sock_0');
  const a = room.fg.auction;
  const view = i => mgr.getViewForPlayer(room, players[i].id).freakGames.auction;
  const bid = (i, racerId, amount, auctionId = a.auctionId) =>
    mgr.dispatchGameAction(players[i].socketId, 'submit_bid', { auctionId, racerId, amount });
  const initial = view(0);
  assert.equal(initial.myBudget, 100);
  assert.equal(initial.maxBid, 97);
  assert.equal(initial.reserve, 3);
  const [racer, second, third, fourth, unsold] = a.revealed;
  const log = room.logs.length;
  for (const bad of [0, -1, 2.5, '2', 98, 100, null]) assert.throws(() => bid(1, racer, bad), /97/);
  assert.throws(() => bid(1, 'bogus', 1));
  assert.throws(() => mgr.dispatchGameAction('sock_0', 'debug_action', { cmd: 'auto_finish_draft' }));
  assert.throws(() => mgr.dispatchGameAction('sock_0', 'draft_pick', { racerId: racer }));
  bid(3, racer, 97);
  assert.throws(() => bid(3, second, 20));
  bid(1, racer, 2);
  bid(2, racer, 1);
  assert.equal(room.logs.length, log);
  assert.equal(view(3).myBudget, 100);
  assert.equal(view(0).submittedCount, 3);
  assert.equal(view(0).myBid, null);
  mgr.rng = () => 0.9;
  bid(0, racer, 97);
  const result = events.at(-1).payload.result;
  assert.deepEqual(result.bids.map(b => b.playerId), players.map(p => p.id));
  assert.deepEqual(result.bids.map(b => b.tied), [true, false, false, true]);
  assert.deepEqual(result.bids.map(b => b.won), [false, false, false, true]);
  assert.equal(result.remainingCount, 3);
  assert.equal(view(3).myBudget, 3);
  assert.equal(view(0).myBudget, 100);
  assert.equal(view(0).attempt, 2);
  assert.equal(view(0).maxBid, 97);
  assert.equal(view(3).canBid, false);
  assert.equal(view(0).revealed.length, 5);
  assert.throws(() => bid(0, second, 98));
  assert.throws(() => bid(3, second, 1));
  assert.throws(() => bid(1, racer, 1));
  assert.throws(() => bid(0, second, 1, initial.auctionId));
  bid(0, second, 97);
  bid(1, second, 96);
  bid(2, third, 25);
  assert.equal(view(1).attempt, 3);
  assert.equal(view(1).myBudget, 100);
  assert.equal(view(1).eligibleCount, 1);
  bid(1, fourth, 1);
  assert.equal(view(0).round, 2);
  assert.equal(view(0).maxBid, 1);
  assert.equal(view(3).maxBid, 1);
  assert.throws(() => bid(0, a.revealed[0], 2));
  assert.equal(a.pool.length, 38);
  assert.ok(a.pool.includes(unsold));
  for (const id of [racer, second, third, fourth]) assert.ok(!a.pool.includes(id));
  for (let round = 2; round <= 4; round++) {
    const offered = [...a.revealed];
    players.forEach((_, i) => bid(i, offered[i], 1));
  }
  assert.equal(room.phase, 'LINEUP');
  assert.equal(a.budgets.get(players[0].id), 0);
  assert.ok([...room.fg.rosters.values()].every(roster => roster.length === 4));
  assert.ok([...room.fg.scores.values()].every(score => score === 0));
});

test('30s expiry assigns random targets for 1, preserves locked bids and exposes one reveal snapshot', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { mgr, events } = makeManager({ fgAuctionRevealMs: 2200, fgPromptTimeoutMs: 30000, rng: () => 0.99 });
  const { room, players } = setupRoom(mgr, 3);
  mgr.startGame('sock_0');
  const view = () => mgr.getViewForPlayer(room, room.hostId).freakGames.auction;
  const { auctionId, revealed } = view();
  mgr.dispatchGameAction('sock_0', 'submit_bid', { auctionId, racerId: revealed[0].id, amount: 50 });
  mgr.handleDisconnect('sock_1');
  assert.throws(() => mgr.kickPlayer('sock_2', players[1].id), /房主/);
  t.mock.timers.tick(29999);
  assert.equal(view().submittedCount, 1);
  assert.equal(events.length, 0);
  t.mock.timers.tick(1);
  assert.equal(room.phase, 'AUCTION_REVEAL');
  assert.deepEqual(view().result, events[0].payload.result);
  assert.deepEqual(view().result.bids.map(b => b.amount), [50, 1, 1]);
  assert.equal(view().result.bids[1].racerId, revealed.at(-1).id);
  assert.equal(view().myBudget, 50);
  t.mock.timers.tick(2200);
  assert.equal(events.length, 1);
  assert.equal(view().attempt, 2);
  assert.equal(view().submittedCount, 0);
  assert.equal(view().result, null);
  t.mock.timers.tick(30000);
  assert.equal(events.at(-1).payload.result.bids[0].amount, 1);
  assert.equal(events.at(-1).payload.result.remainingCount, 0);
  mgr.clearAllTimers(room);
});

test('Reconnect requires a token and restores the same private bid, deadline, budget and purchased racer', t => {
  const { mgr } = makeManager();
  const { room, code, players } = setupRoom(mgr, 2);
  t.after(() => mgr.clearAllTimers(room));
  mgr.startGame('sock_0');
  const view = () => mgr.getViewForPlayer(room, players[1].id).freakGames;
  const first = view().auction;
  players.forEach((p, i) => mgr.dispatchGameAction(p.socketId, 'submit_bid', {
    auctionId: first.auctionId, racerId: first.revealed[i].id, amount: 39
  }));
  const { auctionId, revealed } = view().auction;
  mgr.dispatchGameAction('sock_1', 'submit_bid', { auctionId, racerId: revealed[0].id, amount: 17 });
  const before = structuredClone(view());
  mgr.handleDisconnect('sock_1');
  const { nickname, token } = players[1];
  for (const bad of [null, 'bad']) assert.throws(() => mgr.joinRoom('fake', code, nickname, bad));
  assert.ok(mgr.joinRoom('new', code, nickname, token).reconnected);
  assert.deepEqual(view(), before);
  assert.equal(view().auction.myBudget, 61);
  assert.equal(view().myRoster[0].id, first.revealed[1].id);
  assert.equal(view().auction.myBid.amount, 17);
  assert.equal(mgr.getViewForPlayer(room, room.hostId).freakGames.auction.myBid, null);
  assert.throws(() => mgr.dispatchGameAction('new', 'submit_bid', { auctionId, racerId: revealed[1].id, amount: 9 }));
});

test('Bot valuations favor strength, lower the target on rebid, spend earlier and respect reserves', () => {
  const sample = { auctionId: 'example', round: 1, attempt: 1, myBudget: 100, maxBid: 97,
    revealed: [RACER_MAP.grandpa_turtle, RACER_MAP.swift_rabbit, RACER_MAP.gambler] };
  const pick = (changes, rng = () => 0.5, level = 'normal') => botBid({ ...sample, ...changes }, level, rng);
  assert.equal(pick({}).racerId, 'swift_rabbit');
  assert.equal(pick({ attempt: 2 }).racerId, 'gambler');
  assert.deepEqual([100, 66, 38, 16].map((myBudget, i) =>
    pick({ round: i + 1, myBudget, maxBid: myBudget - (3 - i) }).amount), [34, 28, 22, 16]);
  const errors = ['easy', 'normal', 'hard'].map(level => {
    const rng = createSeededRng(400);
    let error = 0;
    for (let i = 0; i < 200; i++) {
      const b = pick({}, rng, level);
      error += Math.abs(b.amount - 34) + (b.racerId === 'swift_rabbit' ? 0 : 10);
      assert.equal(pick({ maxBid: 1, myBudget: 4 }, rng, level).amount, 1);
    }
    return error;
  });
  assert.ok(errors[0] > errors[1] && errors[1] > errors[2]);
});

for (const count of [2, 6]) {
  test(count + ' seats: host plus bots complete sealed auction and all four races with default weather, items & abilities', t => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    const { mgr, events } = makeManager({
      rng: createSeededRng(123 + count),
      fgAuctionRevealMs: 20,
      fgWeatherEnabled: true,
      fgItemsEnabled: true,
      fgSpectatorBetEnabled: true,
      botDelayMs: 5
    });
    const { room } = mgr.createRoom('host', '主持人', 'freak_games');
    for (let i = 1; i < count; i++) mgr.addBot('host');
    mgr.updateSettings('host', { botDifficulty: count === 6 ? 'hard' : 'easy' });
    mgr.startGame('host');
    const act = (name, payload) => mgr.dispatchGameAction('host', name, payload);
    for (let steps = 0; room.status === 'playing' && steps < 2500; steps++) {
      const fg = room.fg;
      if (room.phase === 'AUCTION') {
        const auction = mgr.getViewForPlayer(room, room.hostId).freakGames.auction;
        if (auction.canBid) act('submit_bid', {
          auctionId: auction.auctionId, racerId: auction.revealed[0].id, amount: Math.min(22, auction.maxBid)
        });
      } else if (room.phase === 'LINEUP' && !fg.lineupSubmissions.has(room.hostId)) {
        const pick = fg.rosters.get(room.hostId).find(r => !r.used);
        act('submit_lineup', { racerIds: [pick.racerId] });
      } else if (room.phase === 'ITEM_PHASE' && fg.itemPhase?.eligibleOwnerIds.includes(room.hostId) && !fg.itemPhase.selections.has(room.hostId)) {
        act('submit_item_action', { use: false });
      } else if (room.phase === 'RACE_TURN' && fg.runners[fg.currentRunnerIdx].ownerId === room.hostId) {
        act('roll_dice');
      } else if (room.phase === 'ABILITY_PROMPT' && fg.activePrompt.playerId === room.hostId) {
        act('respond_prompt', { choice: fg.activePrompt.defaultChoice });
      } else if (room.phase === 'RACE_RESULT') {
        act('next_race');
      }
      t.mock.timers.tick(5);
    }
    assert.equal(room.status, 'finished');
    assert.equal(room.fg.raceHistory.length, 4);
    const results = events.filter(e => e.payload.kind === 'auction_reveal').map(e => e.payload.result);
    assert.deepEqual([...new Set(results.map(r => r.round))], [1, 2, 3, 4]);
    for (const p of room.players) {
      const roster = room.fg.rosters.get(p.id);
      assert.equal(roster.length, 4);
      assert.ok(roster.every(r => r.used));
      const wins = results.flatMap(r => r.bids).filter(b => b.won && b.playerId === p.id);
      assert.equal(wins.length, 4);
      assert.ok(wins.reduce((sum, b) => sum + b.amount, 0) <= 100);
    }
    t.diagnostic(JSON.stringify({ seats: count, auctions: results.length, races: room.fg.raceHistory.length,
      scores: [...room.fg.scores.values()] }));
  });
}

// ==================== NEW SYSTEMS AUTOMATED TESTS ====================

test('Weather settlement: tailwind, headwind, rain_mud (star off + 2-turn trip), icy_track (+1 slide), magic_fog', () => {
  // 1. Tailwind (+1), Headwind (-1 min 0; grandpa_turtle immune)
  {
    const { mgr } = makeManager({ fgWeatherEnabled: true, fgItemsEnabled: false });
    const { room, players } = setupRoom(mgr, 2, { abilitiesEnabled: true, weatherEnabled: true, itemsEnabled: false });
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    forceLineupAndReveal(mgr, room, players, [['pogo_frog'], ['grandpa_turtle']]);

    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'set_weather', weatherId: 'tailwind' });
    room.fg.currentRunnerIdx = 0;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].pos, 3, 'Tailwind adds +1 to move');

    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'set_weather', weatherId: 'headwind' });
    // Grandpa turtle is immune to headwind -> still moves fixed 2!
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 1 });
    mgr.dispatchGameAction(players[1].socketId, 'roll_dice');
    assert.equal(room.fg.runners[1].pos, 2, 'Grandpa turtle immune to headwind');

    // Normal runner rolls 1 in headwind -> min 0!
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 1 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].pos, 3, 'Headwind reduces 1 to min 0');
    mgr.clearAllTimers(room);
  }

  // 2. Rain & Mud: star disabled + trip lasts 2 turns
  {
    const { mgr } = makeManager({ fgWeatherEnabled: true, fgItemsEnabled: false });
    const { room, players } = setupRoom(mgr, 2, { abilitiesEnabled: false, weatherEnabled: true, itemsEnabled: false });
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    forceLineupAndReveal(mgr, room, players, [['pogo_frog'], ['bubble_crab']]);

    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'set_track', trackType: 'wild' });
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'set_weather', weatherId: 'rain_mud' });
    room.fg.track.stars = [5];
    room.fg.track.trips = [7];

    // Land on star tile 5 -> 0 score because rain_mud disables stars
    room.fg.runners[0].pos = 2;
    room.fg.currentRunnerIdx = 0;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].pos, 5);
    assert.equal(room.fg.scores.get(players[0].id), 0, 'rain_mud disables star tile');

    // P1 lands on trip tile 7 -> tripTurns = 2!
    room.fg.runners[1].pos = 4;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
    mgr.dispatchGameAction(players[1].socketId, 'roll_dice');
    assert.equal(room.fg.runners[1].tripped, true);
    assert.equal(room.fg.runners[1].tripTurns, 2, 'rain_mud doubles trip to 2 turns');

    // P0 rolls -> P1 skips turn 1 (tripTurns 2->1, still tripped) -> back to P0!
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 1 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[1].tripTurns, 1);
    assert.equal(room.fg.runners[1].tripped, true);
    assert.equal(room.fg.runners[room.fg.currentRunnerIdx].ownerId, players[0].id);

    // P0 rolls again -> P1 skips turn 2 (tripTurns 1->0, cleared) -> back to P0!
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 1 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[1].tripTurns, 0);
    assert.equal(room.fg.runners[1].tripped, false);
    mgr.clearAllTimers(room);
  }

  // 3. Icy Track: slide +1 ignores tile effects, hitting tile 30 by slide finishes!
  {
    const { mgr } = makeManager({ fgWeatherEnabled: true, fgItemsEnabled: false });
    const { room, players } = setupRoom(mgr, 2, { abilitiesEnabled: false, weatherEnabled: true, itemsEnabled: false });
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    forceLineupAndReveal(mgr, room, players, [['pogo_frog'], ['bubble_crab']]);

    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'set_track', trackType: 'wild' });
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'set_weather', weatherId: 'icy_track' });
    room.fg.track.stars = [6];
    room.fg.track.trips = [6];
    room.fg.runners[0].pos = 2;
    room.fg.currentRunnerIdx = 0;

    // Roll 3 -> lands on 5, slides to 6 -> star/trip on 6 MUST NOT trigger!
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].pos, 6);
    assert.equal(room.fg.scores.get(players[0].id), 0, 'Ice slide does not trigger star tile');
    assert.equal(room.fg.runners[0].tripped, false, 'Ice slide does not trigger trip tile');

    // Runner 1 at 26 rolls 3 -> lands 29 -> ice slides to 30 -> counts as finish!
    room.fg.runners[1].pos = 26;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
    mgr.dispatchGameAction(players[1].socketId, 'roll_dice');
    assert.equal(room.fg.runners[1].pos, 30);
    assert.equal(room.fg.runners[1].finished, true, 'Ice slide into 30 counts as finish');
    mgr.clearAllTimers(room);
  }

  // 4. Magic Fog: gambler 1st gamble guaranteed double even with rng=0.99, then disabled for rest of race!
  {
    const { mgr } = makeManager({ rng: () => 0.99, fgWeatherEnabled: true, fgItemsEnabled: false });
    const { room, players } = setupRoom(mgr, 2, { abilitiesEnabled: true, weatherEnabled: true, itemsEnabled: false });
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    forceLineupAndReveal(mgr, room, players, [['gambler'], ['pogo_frog']]);

    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'set_weather', weatherId: 'magic_fog' });
    assert.equal(mgr.getViewForPlayer(room, players[0].id).freakGames.magicFogHasTarget, true);
    assert.equal(room.phase, 'ABILITY_PROMPT');
    assert.equal(room.fg.activePrompt.kind, 'gambler_choice');
    mgr.dispatchGameAction(players[0].socketId, 'respond_prompt', { choice: 'gamble' });
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].pos, 6, 'Magic fog guarantees first gambler double (3 -> 6)');
    assert.equal(room.fg.runners[0].probAbilityDisabled, true, 'Magic fog disables gambler after 1st trigger');
    assert.equal(mgr.getViewForPlayer(room, players[0].id).freakGames.magicFogHasTarget, false);
    mgr.clearAllTimers(room);
  }
});

test('Items settlement: draw/carry/cap-2, seat-order resolve, Amulet auto-block, all 6 items', (t) => {
  const { mgr, events } = makeManager({ fgWeatherEnabled: false, fgItemsEnabled: true });
  const { room, players } = setupRoom(mgr, 3, { abilitiesEnabled: true, weatherEnabled: false, itemsEnabled: true });
  t.after(() => mgr.clearAllTimers(room));
  mgr.startGame(players[0].socketId);
  finishAuction(mgr, room, players);

  // Each seated player drew 1 item before race 1
  for (const p of players) {
    assert.equal(room.fg.itemHands.get(p.id).length, 1);
  }

  // Give controlled items (respecting max 2 cap!)
  room.fg.itemHands.set(players[0].id, [
    { uid: 'u_spring', id: 'spring_item', name: '弹簧鞋', desc: '', short: '', needsTarget: false, passive: false },
    { uid: 'u_banana', id: 'banana_item', name: '香蕉皮', desc: '', short: '', needsTarget: true, passive: false }
  ]);
  room.fg.itemHands.set(players[1].id, [
    { uid: 'u_amulet', id: 'amulet', name: '护身符', desc: '', short: '', needsTarget: false, passive: true },
    { uid: 'u_soup', id: 'dizzy_soup', name: '迷魂汤', desc: '', short: '', needsTarget: true, passive: false }
  ]);
  room.fg.itemHands.set(players[2].id, [
    { uid: 'u_lucky', id: 'lucky_dice', name: '幸运骰', desc: '', short: '', needsTarget: false, passive: false }
  ]);

  forceLineupAndReveal(mgr, room, players, [['swift_rabbit'], ['pogo_frog'], ['bubble_crab']]);
  assert.equal(room.phase, 'ITEM_PHASE');

  // Seat 0 uses banana on Seat 1 (who holds Amulet!)
  // Seat 1 uses dizzy_soup on Seat 0 (silences swift_rabbit +1!)
  // Seat 2 uses lucky_dice (rolls 2 & 5 -> picks 5!)
  mgr.dispatchGameAction(players[0].socketId, 'submit_item_action', {
    use: true,
    itemUid: 'u_banana',
    targetRunnerId: room.fg.runners[1].id
  });
  // Mid-phase privacy check: Seat 1 cannot see Seat 0's choice!
  const p1Mid = mgr.getViewForPlayer(room, players[1].id).freakGames.itemPhase;
  assert.equal(p1Mid.submittedCount, 1);
  assert.equal(p1Mid.mySelection, null);

  mgr.dispatchGameAction(players[1].socketId, 'submit_item_action', {
    use: true,
    itemUid: 'u_soup',
    targetRunnerId: room.fg.runners[0].id
  });
  mgr.dispatchGameAction(players[2].socketId, 'submit_item_action', {
    use: true,
    itemUid: 'u_lucky'
  });

  // Resolved in seat order: Seat 0 banana blocked by Seat 1 Amulet; Seat 1 soup silenced Seat 0; Seat 2 lucky_dice active!
  assert.equal(room.phase, 'RACE_TURN');
  assert.equal(room.fg.runners[1].bananaHalfNext, false, 'Seat 1 Amulet blocked banana item!');
  assert.equal(room.fg.itemHands.get(players[1].id).length, 0, 'Amulet & soup both consumed');
  assert.equal(room.fg.runners[0].abilitySilenced, true, 'Dizzy soup silenced Seat 0 ability');
  assert.equal(room.fg.runners[2].luckyDiceItem, true, 'Lucky dice armed on Seat 2');
  assert.ok(events.some((e) => e.payload.kind === 'item_block' && e.payload.itemId === 'amulet'));

  // Seat 0 rolls 3 -> swift_rabbit +1 is SILENCED -> moves only 3!
  mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
  mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
  assert.equal(room.fg.runners[0].pos, 3, 'Silenced swift_rabbit got no +1');
  assert.equal(room.fg.runners[0].abilitySilenced, false, 'Silence expired after turn');

  // Seat 1 rolls 2
  mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
  mgr.dispatchGameAction(players[1].socketId, 'roll_dice');

  // Seat 2 has lucky_dice: force rolls 1 and 5 -> picks 5!
  mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 1 });
  mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 5 });
  mgr.dispatchGameAction(players[2].socketId, 'roll_dice');
  assert.equal(room.fg.runners[2].pos, 5, 'Lucky dice rolled 1 and 5 and picked higher 5');

  // Now cycle 2 enters ITEM_PHASE because Seat 0 still has spring_item!
  assert.equal(room.phase, 'ITEM_PHASE');
  mgr.dispatchGameAction(players[0].socketId, 'submit_item_action', { use: true, itemUid: 'u_spring' });
  mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
  mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
  // Seat 0 was at 3, roll 2 + swift_rabbit 1 + spring_item 3 = +6 -> pos 9!
  assert.equal(room.fg.runners[0].pos, 9, 'Spring item added +3 to movement');

  // Verify swap_ticket rejects finished target and works on unfinished target
  room.fg.runners[2].finished = true;
  room.fg.itemHands.set(players[0].id, [
    { uid: 'u_swap', id: 'swap_ticket', name: '交换门票', desc: '', short: '', needsTarget: true, passive: false }
  ]);
  room.fg.turnsTakenInCycle = 1; // 1 more turn finishes the 2-runner cycle and opens ITEM_PHASE
  mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 1 });
  mgr.dispatchGameAction(players[1].socketId, 'roll_dice');
  assert.equal(room.phase, 'ITEM_PHASE');
  assert.throws(() =>
    mgr.dispatchGameAction(players[0].socketId, 'submit_item_action', {
      use: true,
      itemUid: 'u_swap',
      targetRunnerId: room.fg.runners[2].id
    })
  );
  const p0Before = room.fg.runners[0].pos;
  const p1Before = room.fg.runners[1].pos;
  mgr.dispatchGameAction(players[0].socketId, 'submit_item_action', {
    use: true,
    itemUid: 'u_swap',
    targetRunnerId: room.fg.runners[1].id
  });
  assert.equal(room.fg.runners[0].pos, p1Before);
  assert.equal(room.fg.runners[1].pos, p0Before);
  mgr.clearAllTimers(room);
});

test('8 New Mechanism Racers + Cupid + Shadow Nerf + Caps', (t) => {
  // 1. Postman (pass both +1, max 3/race) + Gardener (plant max 2 flowers, trips opponent)
  {
    const { mgr } = makeManager({ fgWeatherEnabled: false, fgItemsEnabled: false });
    const { room, players } = setupRoom(mgr, 4, { abilitiesEnabled: true });
    t.after(() => mgr.clearAllTimers(room));
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    forceLineupAndReveal(mgr, room, players, [['postman'], ['gardener'], ['pogo_frog'], ['bubble_crab']]);

    room.fg.runners[0].pos = 2; // postman
    room.fg.runners[1].pos = 4; // gardener
    room.fg.runners[2].pos = 5;
    room.fg.runners[3].pos = 6;
    room.fg.currentRunnerIdx = 0;

    // Postman rolls 5 (2->7), passes 3 runners -> hits max cap 3! Each passed +1, postman +3 -> 10
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 5 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].postmanTriggers, 3);
    assert.equal(room.fg.runners[0].pos, 10);
    assert.equal(room.fg.runners[1].pos, 5);

    // Gardener moves 5->8, plants flower at 7!
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 3 });
    mgr.dispatchGameAction(players[1].socketId, 'roll_dice');
    assert.equal(room.fg.runners[1].pos, 8);
    assert.equal(room.fg.runners[1].gardenerFlowersLeft, 1);
    assert.ok(room.fg.flowers.some((f) => f.pos === 7));

    // P2 at 6 rolls 2 -> passes/lands on flower at 7 -> tripped!
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
    mgr.dispatchGameAction(players[2].socketId, 'roll_dice');
    assert.equal(room.fg.runners[2].tripped, true, 'Opponent stepping on gardener flower stops 1 turn');
    assert.equal(room.fg.flowers.length, 0, 'Consumed flower removed');
    mgr.clearAllTimers(room);
  }

  // 2. Shadow Clone + Cheer Captain + Courier + Cupid + Shadow Nerf cap
  {
    const { mgr } = makeManager({ rng: () => 0.0, fgWeatherEnabled: false, fgItemsEnabled: true });
    const { room, players } = setupRoom(mgr, 4, { abilitiesEnabled: true, itemsEnabled: true });
    t.after(() => mgr.clearAllTimers(room));
    mgr.startGame(players[0].socketId);
    finishAuction(mgr, room, players);
    // Clear item hands initially except courier so we control ITEM_PHASE cleanly
    for (const p of players) room.fg.itemHands.set(p.id, []);
    room.fg.itemHands.set(players[2].id, [
      { uid: 'u_gift', id: 'spring_item', name: '弹簧鞋', desc: '', short: '', needsTarget: false, passive: false }
    ]);

    forceLineupAndReveal(mgr, room, players, [['cupid'], ['shadow_clone'], ['courier'], ['cheer_captain']]);

    // Pre-race prompt 1 (seat 0): Cupid picks runner 3 (cheer_captain)
    assert.equal(room.phase, 'ABILITY_PROMPT');
    assert.equal(room.fg.activePrompt.kind, 'cupid_pick');
    mgr.dispatchGameAction(players[0].socketId, 'respond_prompt', { choice: room.fg.runners[3].id });
    assert.ok(room.fg.cupidLink);

    // Pre-race task 2 (seat 1): shadow_clone copied a copyable opponent (courier or cheer_captain)
    assert.notEqual(room.fg.runners[1].effectiveAbility, 'shadow_clone', 'Shadow clone copied an opponent ability');

    // Skip ITEM_PHASE for courier so we test courier's turn-start gift!
    if (room.phase === 'ITEM_PHASE') {
      mgr.dispatchGameAction(players[2].socketId, 'submit_item_action', { use: false });
    }

    // Cupid rolls 6 -> avgSteps = 3! Both Cupid and Cheer Captain move +3 synchronously!
    room.fg.runners[0].pos = 0;
    room.fg.runners[3].pos = 0;
    room.fg.currentRunnerIdx = 0;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 6 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].pos, 3, 'Cupid moved average steps +3');
    assert.equal(room.fg.runners[3].pos, 3, 'Cupid partner synced average steps +3');

    // Advance runner 1 -> triggers runner 2 (Courier) turn-start courier_gift prompt!
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 1 });
    mgr.dispatchGameAction(players[1].socketId, 'roll_dice');
    assert.equal(room.phase, 'ABILITY_PROMPT');
    assert.equal(room.fg.activePrompt.kind, 'courier_gift');
    const opt = room.fg.activePrompt.options.find((o) => o.value.startsWith('u_gift|'));
    mgr.dispatchGameAction(players[2].socketId, 'respond_prompt', { choice: opt.value });
    assert.equal(room.fg.runners[2].courierUses, 1);
    assert.equal(room.fg.itemHands.get(players[2].id).length, 1, 'Courier drew replacement item');

    // Cheer Captain finishes -> queues nextRaceCheerOwners for P3!
    room.fg.runners[3].pos = 28;
    room.fg.currentRunnerIdx = 3;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 6 });
    mgr.dispatchGameAction(players[3].socketId, 'roll_dice');
    assert.equal(room.fg.runners[3].finished, true);
    assert.ok(room.fg.nextRaceCheerOwners.has(players[3].id), 'Cheer captain empowers owner teammates!');
    mgr.clearAllTimers(room);
  }
});

test('Relay mode: 2 picks per race, 15-tile handoff to Leg 2, medals ranked by Leg 2 finish', () => {
  const { mgr, events } = makeManager({ fgRaceMode: 'relay', fgWeatherEnabled: false, fgItemsEnabled: false });
  const { room, players } = setupRoom(mgr, 3, { raceMode: 'relay', abilitiesEnabled: false, weatherEnabled: false, itemsEnabled: false });
  mgr.startGame(players[0].socketId);
  finishAuction(mgr, room, players);
  assert.equal(room.fg.picksPerRace, 2);

  for (let raceIdx = 0; raceIdx < 2; raceIdx++) {
    assert.equal(room.phase, 'LINEUP');
    for (const p of players) {
      const picks = room.fg.rosters.get(p.id).filter((e) => !e.used).slice(0, 2).map((e) => e.racerId);
      assert.equal(picks.length, 2);
      mgr.dispatchGameAction(p.socketId, 'submit_lineup', { racerIds: picks });
    }
    assert.equal(room.phase, 'RACE_TURN');
    assert.ok(room.fg.runners.every((r) => r.leg === 1 && r.relayPartnerRacerId));

    // Verify Leg 1 hands off at tile 15 on first race!
    if (raceIdx === 0) {
      const r0 = room.fg.runners[0];
      const leg2Id = r0.relayPartnerRacerId;
      r0.pos = 13;
      room.fg.currentRunnerIdx = 0;
      mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 4 });
      mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
      assert.equal(r0.leg, 2, 'Runner switched to Leg 2 at tile 15');
      assert.equal(r0.pos, 15, 'Handoff lands cleanly at tile 15');
      assert.equal(r0.racerId, leg2Id, 'Active racer swapped to Leg 2 partner');
      assert.ok(events.some((e) => e.payload.kind === 'relay_handoff'));
    }

    const byId = Object.fromEntries(players.map((p) => [p.id, p]));
    let guard = 0;
    while (room.phase !== 'RACE_RESULT' && guard < 400) {
      guard++;
      const cur = room.fg.runners[room.fg.currentRunnerIdx];
      mgr.dispatchGameAction(byId[cur.ownerId].socketId, 'roll_dice');
    }
    assert.equal(room.phase, 'RACE_RESULT');
    assert.ok(room.fg.finishOrder.every((id) => room.fg.runners.find((r) => r.id === id).leg === 2));
    mgr.dispatchGameAction(players[0].socketId, 'next_race');
  }
  assert.equal(room.status, 'finished');
  mgr.clearAllTimers(room);
});

test('Elimination Grand Prix: 5 races, last-place owner picks farewell elimination, Race 5 crowns champion', () => {
  const { mgr, events } = makeManager({ fgRaceMode: 'elimination', fgWeatherEnabled: false, fgItemsEnabled: false });
  const { room, players } = setupRoom(mgr, 3, { raceMode: 'elimination', abilitiesEnabled: false, weatherEnabled: false, itemsEnabled: false });
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  mgr.startGame(players[0].socketId);
  finishAuction(mgr, room, players);

  let elimCount = 0;
  for (let raceIdx = 0; raceIdx < 5; raceIdx++) {
    assert.equal(room.phase, 'LINEUP');
    for (const p of players) {
      const avail = room.fg.rosters.get(p.id).filter((e) => !e.eliminated);
      assert.ok(avail.length >= 1);
      mgr.dispatchGameAction(p.socketId, 'submit_lineup', { racerIds: [avail[0].racerId] });
    }

    let guard = 0;
    while (room.phase === 'RACE_TURN' && guard < 300) {
      guard++;
      const cur = room.fg.runners[room.fg.currentRunnerIdx];
      mgr.dispatchGameAction(byId[cur.ownerId].socketId, 'roll_dice');
    }

    if (room.phase === 'ELIMINATION_PICK') {
      const ep = room.fg.eliminationPick;
      assert.ok(raceIdx < 4, 'Elimination pick only occurs after races 1..4');
      mgr.dispatchGameAction(byId[ep.playerId].socketId, 'eliminate_racer', { racerId: ep.options[0].racerId });
      elimCount += 1;
    }

    assert.equal(room.phase, 'RACE_RESULT');
    mgr.dispatchGameAction(players[0].socketId, 'next_race');
  }

  assert.equal(room.status, 'finished');
  assert.equal(room.fg.raceHistory.length, 5);
  assert.ok(elimCount >= 1);
  assert.ok(events.some((e) => e.payload.kind === 'elimination_farewell'));
  mgr.clearAllTimers(room);
});

test('Socket.IO Privacy: secret ITEM_PHASE & secret spectator bets leak zero per-seat info before simultaneous reveal', async () => {
  const server = createGameServer();
  const clients = [];
  try {
    server.httpServer.listen(0, '127.0.0.1');
    await once(server.httpServer, 'listening');
    const url = 'http://127.0.0.1:' + server.httpServer.address().port;

    async function connect() {
      const socket = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
      const client = {
        socket,
        packets: [],
        send: (event, payload = {}) => socket.timeout(3000).emitWithAck(event, payload)
      };
      clients.push(client);
      socket.onAny((event, data) => client.packets.push({ event, data }));
      socket.on('room_state', (state) => {
        client.state = state;
      });
      await once(socket, 'connect');
      return client;
    }

    const host = await connect();
    const { roomCode } = await host.send('create_room', { gameType: 'freak_games', nickname: '甲选手' });
    const p2 = await connect();
    assert.ok((await p2.send('join_room', { roomCode, nickname: '乙选手' })).ok);
    assert.ok(
      (
        await host.send('update_settings', {
          abilitiesEnabled: false,
          weatherEnabled: true,
          itemsEnabled: true,
          spectatorBetEnabled: true
        })
      ).ok
    );
    server.manager.options.fgAuctionRevealMs = 0;
    assert.ok((await host.send('start_game')).ok);

    // Join late as Spectator!
    const spec = await connect();
    assert.ok((await spec.send('join_room', { roomCode, nickname: '热心观众' })).ok);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(spec.state.me.spectator, true);

    // Finish 4-round auction quickly
    for (let r = 1; r <= 4; r++) {
      const { auctionId, revealed } = host.state.freakGames.auction;
      assert.ok((await host.send('game_action', { action: 'submit_bid', auctionId, racerId: revealed[0].id, amount: 10 })).ok);
      assert.ok((await p2.send('game_action', { action: 'submit_bid', auctionId, racerId: revealed[1].id, amount: 10 })).ok);
      await new Promise((r2) => setTimeout(r2, 40));
    }
    assert.equal(host.state.phase, 'LINEUP');

    // Spectator submits SECRET champion bet during LINEUP -> ZERO leak to players!
    const logsBeforeBet = host.state.logs.length;
    const betRes = await spec.send('game_action', {
      action: 'submit_spectator_bet',
      targetPlayerId: host.state.me.id,
      amount: 20
    });
    assert.equal(betRes.ok, true);
    await new Promise((r) => setTimeout(r, 60));

    assert.equal(spec.state.freakGames.spectatorBet.myBet.targetPlayerId, host.state.me.id);
    assert.equal(spec.state.freakGames.spectatorBet.myCoins, 80);
    // Players see ONLY submittedCount = 1, myBet = null, revealed = null, ZERO new log entries!
    assert.equal(host.state.freakGames.spectatorBet.submittedCount, 1);
    assert.equal(host.state.freakGames.spectatorBet.myBet, null);
    assert.equal(host.state.freakGames.spectatorBet.revealed, null);
    assert.equal(host.state.logs.length, logsBeforeBet, 'Spectator bet must NOT add named logs');
    assert.equal(p2.state.freakGames.spectatorBet.myBet, null);

    // Ensure both players hold an active item so ITEM_PHASE opens right after lineup reveal
    const room = server.manager.rooms.get(roomCode);
    room.fg.itemHands.set(host.state.me.id, [
      { uid: 'wire_spring', id: 'spring_item', name: '弹簧鞋', desc: '', short: '', needsTarget: false, passive: false }
    ]);
    room.fg.itemHands.set(p2.state.me.id, [
      { uid: 'wire_lucky', id: 'lucky_dice', name: '幸运骰', desc: '', short: '', needsTarget: false, passive: false }
    ]);

    // Both submit lineup -> simultaneous reveal of lineup & spectator bets -> enters ITEM_PHASE
    assert.ok((await host.send('game_action', { action: 'submit_lineup', racerIds: [host.state.freakGames.myRoster[0].racerId] })).ok);
    assert.ok((await p2.send('game_action', { action: 'submit_lineup', racerIds: [p2.state.freakGames.myRoster[0].racerId] })).ok);
    await new Promise((r) => setTimeout(r, 80));

    assert.equal(host.state.phase, 'ITEM_PHASE');
    assert.ok(Array.isArray(host.state.freakGames.spectatorBet.revealed), 'Spectator bets revealed simultaneously at race start');

    // Host submits secret item choice -> P2 and Spectator MUST NOT see who submitted or what item!
    const logsBeforeItem = p2.state.logs.length;
    assert.ok((await host.send('game_action', { action: 'submit_item_action', use: true, itemUid: 'wire_spring' })).ok);
    await new Promise((r) => setTimeout(r, 60));

    assert.equal(p2.state.freakGames.itemPhase.submittedCount, 1);
    assert.equal(p2.state.freakGames.itemPhase.mySelection, null);
    assert.equal(spec.state.freakGames.itemPhase.submittedCount, 1);
    assert.equal(spec.state.freakGames.itemPhase.mySelection, null);
    assert.equal(p2.state.logs.length, logsBeforeItem, 'Secret item submit must NOT add named logs');
    assert.ok(!('selections' in p2.state.freakGames.itemPhase));

    // P2 submits -> simultaneous reveal & enters RACE_TURN!
    assert.ok((await p2.send('game_action', { action: 'submit_item_action', use: false })).ok);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(host.state.phase, 'RACE_TURN');

    // Finish Race 1 with host winning Gold -> spectator gets 2x coins (80 + 40 = 120) & 1 badge, ZERO impact on game scores!
    room.fg.runners[0].pos = 29;
    room.fg.runners[1].pos = 29;
    room.fg.currentRunnerIdx = 0;
    assert.ok((await host.send('game_action', { action: 'debug_action', cmd: 'force_roll', value: 4 })).ok);
    assert.ok((await host.send('game_action', { action: 'roll_dice' })).ok);
    await new Promise((r) => setTimeout(r, 60));
    // P2 still carries unused wire_lucky so a new cycle ITEM_PHASE may open for P2
    if (p2.state.phase === 'ITEM_PHASE') {
      assert.ok((await p2.send('game_action', { action: 'submit_item_action', use: false })).ok);
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.ok((await host.send('game_action', { action: 'debug_action', cmd: 'force_roll', value: 4 })).ok);
    assert.ok((await p2.send('game_action', { action: 'roll_dice' })).ok);
    await new Promise((r) => setTimeout(r, 80));

    assert.equal(host.state.phase, 'RACE_RESULT');
    assert.equal(spec.state.freakGames.spectatorBet.myCoins, 120, 'Spectator won 2x commemorative coins');
    assert.equal(spec.state.freakGames.spectatorBet.myBadges, 1, 'Spectator earned 1 commemorative badge');
    assert.equal(host.state.freakGames.standings.find((s) => s.id === host.state.me.id).score, 3, 'Race scores unaffected by spectator bets');
  } finally {
    clients.forEach((c) => c.socket.close());
    await server.close();
  }
});
