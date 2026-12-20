import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { createGameServer } from '../server/index.js';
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
    botDelayMs: 5,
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

function finishDraftWithFirstPick(mgr, room, players) {
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  let guard = 0;
  while (room.phase === 'DRAFT' && guard < 100) {
    guard++;
    const curId = room.fg.draft.pickOrder[room.fg.draft.pickCursor];
    const pick = room.fg.draft.revealed[0];
    mgr.dispatchGameAction(byId[curId].socketId, 'draft_pick', { racerId: pick });
  }
  assert.equal(room.phase, 'LINEUP', 'Draft should finish into LINEUP');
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

test('Stage 1: 36 original racers pool, unique IDs, and 2p vs 4p snake draft order', () => {
  assert.equal(RACERS.length, 36);
  assert.equal(new Set(RACERS.map((r) => r.id)).size, 36);
  assert.equal(new Set(RACERS.map((r) => r.name)).size, 36);

  // 2-player draft: 4 batches x 4 racers = 8 per player
  const { mgr: mgr2 } = makeManager();
  const { room: r2, players: p2 } = setupRoom(mgr2, 2);
  mgr2.startGame(p2[0].socketId);
  assert.equal(r2.phase, 'DRAFT');
  assert.equal(r2.fg.draft.totalBatches, 4);
  assert.equal(r2.fg.draft.revealed.length, 4);
  assert.deepEqual(
    r2.fg.draft.pickOrder,
    [p2[0].id, p2[1].id, p2[1].id, p2[0].id],
    '2p snake order should be P0 -> P1 -> P1 -> P0'
  );
  finishDraftWithFirstPick(mgr2, r2, p2);
  assert.equal(r2.fg.rosters.get(p2[0].id).length, 8);
  assert.equal(r2.fg.rosters.get(p2[1].id).length, 8);
  mgr2.clearAllTimers(r2);

  // 4-player draft: 2 batches x 8 racers = 4 per player
  const { mgr: mgr4 } = makeManager();
  const { room: r4, players: p4 } = setupRoom(mgr4, 4);
  mgr4.startGame(p4[0].socketId);
  assert.equal(r4.fg.draft.totalBatches, 2);
  assert.equal(r4.fg.draft.revealed.length, 8);
  assert.deepEqual(
    r4.fg.draft.pickOrder,
    [p4[0].id, p4[1].id, p4[2].id, p4[3].id, p4[3].id, p4[2].id, p4[1].id, p4[0].id],
    '4p snake order should be forward then reverse'
  );
  finishDraftWithFirstPick(mgr4, r4, p4);
  for (const p of p4) {
    assert.equal(r4.fg.rosters.get(p.id).length, 4);
  }
  mgr4.clearAllTimers(r4);
});

test('Secret lineup over Socket.IO: only count and own picks change until the shared reveal', async () => {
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
      socket.onAny((event, data) => client.packets.push({ event, data }));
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
    assert.ok((await host.send('update_settings', { abilitiesEnabled: false })).ok);
    assert.ok((await host.send('start_game')).ok);
    let current = host.state;
    while (current.phase === 'DRAFT') {
      const { currentPickerId, revealed } = current.freakGames.draft;
      const picker = clients.find(c => c.state.me.id === currentPickerId);
      assert.ok((await picker.send('game_action', { action: 'draft_pick', racerId: revealed[0].id })).ok);
      current = picker.state;
    }
    assert.equal(current.phase, 'LINEUP');

    const spectator = await connect();
    // Wait for the same broadcast on every connection, independently of the sender's ack.
    async function broadcast(action, ready) {
      const received = clients.map(c => new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          c.socket.off('room_state', check);
          reject(new Error('Missing lineup broadcast'));
        }, 3000);
        function check(state) {
          if (!ready(state)) return;
          clearTimeout(timeout);
          c.socket.off('room_state', check);
          resolve();
        }
        c.socket.on('room_state', check);
      }));
      const [result] = await Promise.all([action(), ...received]);
      assert.ok(result.ok, result.error);
      return result;
    }
    await broadcast(() => spectator.send('join_room', { roomCode, nickname: '观众' }),
      state => state.players.length === 4);
    assert.equal(spectator.state.me.spectator, true);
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

test('Two-racer picks count as one submission and timeout still reveals both teams', async () => {
  const { mgr, events } = makeManager({ promptTimeoutMs: 50 });
  const { room, players } = setupRoom(mgr, 2, { abilitiesEnabled: false });
  try {
    mgr.startGame(players[0].socketId);
    finishDraftWithFirstPick(mgr, room, players);
    const racerIds = room.fg.rosters.get(players[0].id).slice(-2).map(r => r.racerId);
    const logCount = room.logs.length;
    mgr.dispatchGameAction(players[0].socketId, 'submit_lineup', { racerIds });
    const view = mgr.getViewForPlayer(room, players[1].id).freakGames;
    assert.equal(view.submittedCount, 1);
    assert.equal(view.totalLineupCount, 2);
    assert.equal(view.myLineup, null);
    assert.equal(room.logs.length, logCount);
    await new Promise(resolve => setTimeout(resolve, 90));
    assert.equal(room.phase, 'RACE_TURN');
    assert.equal(room.fg.runners.length, 4);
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
  finishDraftWithFirstPick(mgr, room, players);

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
    finishDraftWithFirstPick(mgr, room, players);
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
    finishDraftWithFirstPick(mgr, room, players);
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
    finishDraftWithFirstPick(mgr, room, players);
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
    finishDraftWithFirstPick(mgr, room, players);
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
    finishDraftWithFirstPick(mgr, room, players);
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

    // Turtle rolls 6 -> fixed 3, cheerleader gets +1 for roll 6
    room.fg.currentRunnerIdx = 0;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 6 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].pos, 3);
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
    finishDraftWithFirstPick(mgr, room, players);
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
    assert.equal(room.fg.runners[3].pos, 9, 'Shadow trailed 1 behind leader (10 -> 9)');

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

    // Goalkeeper test: runner at 28 rolls 2 -> blocked -1 -> ends at 29
    room.fg.runners[0].pos = 28;
    room.fg.currentRunnerIdx = 0;
    mgr.dispatchGameAction(players[0].socketId, 'debug_action', { cmd: 'force_roll', value: 2 });
    mgr.dispatchGameAction(players[0].socketId, 'roll_dice');
    assert.equal(room.fg.runners[0].pos, 29, 'Goalkeeper reduced movement by 1 in 27-29');

    mgr.clearAllTimers(room);
  }

  // Interactive: jinx_crow, mystery_egg, gambler, lucky_star, portal_cat, scavenger, magnet_monster
  {
    const { mgr } = makeManager();
    const { room, players } = setupRoom(mgr, 4, { abilitiesEnabled: true });
    mgr.startGame(players[0].socketId);
    finishDraftWithFirstPick(mgr, room, players);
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
  finishDraftWithFirstPick(mgr, room, players);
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
    finishDraftWithFirstPick(mgr, room, players);

    for (let raceIdx = 0; raceIdx < 4; raceIdx++) {
      assert.equal(room.phase, 'LINEUP');
      assert.equal(room.fg.track.type, RACE_TRACK_TYPES[raceIdx]);
      const picksPerRace = playerCount === 2 ? 2 : 1;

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
        const reconn = mgr.joinRoom(newSock, code, target.nickname);
        assert.equal(reconn.reconnected, true);
        byId[target.id].socketId = newSock;
        const view = mgr.getViewForPlayer(room, target.id);
        assert.equal(view.freakGames.raceIndex, 1);
        assert.equal(view.freakGames.myRoster.length, playerCount === 2 ? 8 : 4);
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
    assert.equal(room.phase, 'DRAFT');
    assert.equal(room.fg.scores.get(players[0].id), 0);

    mgr.clearAllTimers(room);
  }
});
