import assert from 'node:assert/strict';
import test from 'node:test';
import { io as ioc } from 'socket.io-client';
import { createGameServer } from '../server/index.js';
import {
  getFailsRequired,
  getQuestTeamSizes,
  getRoleDistribution
} from '../server/games/avalon/config.js';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(predicate, timeoutMs = 4000, intervalMs = 15) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await sleep(intervalMs);
  }
  throw new Error('Timed out waiting for condition');
}

async function startTestServer(opts = {}) {
  const srv = createGameServer(opts);
  await new Promise((resolve) => srv.httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = srv.httpServer.address();
  return { ...srv, url: `http://127.0.0.1:${port}` };
}

async function connectClient(url) {
  const socket = ioc(url, { transports: ['websocket'], forceNew: true });
  const client = { socket, state: null, events: [] };
  socket.on('room_state', (st) => {
    client.state = st;
  });
  for (const ev of ['avalon_vote_result', 'avalon_quest_result', 'avalon_assassinate_result', 'avalon_phase_change']) {
    socket.on(ev, (data) => client.events.push({ ev, data }));
  }
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  client.emit = (event, payload = {}) =>
    new Promise((resolve) => socket.emit(event, payload, (res) => resolve(res)));
  client.action = (action, payload = {}) =>
    client.emit('game_action', { action, ...payload });
  return client;
}

async function createAvalonRoom(url, names) {
  const clients = [];
  for (let i = 0; i < names.length; i++) {
    clients.push(await connectClient(url));
  }
  const created = await clients[0].emit('create_room', {
    nickname: names[0],
    gameType: 'avalon'
  });
  assert.equal(created.ok, true);
  assert.equal(created.gameType, 'avalon');
  const roomCode = created.roomCode;
  const creds = [{ nickname: names[0], token: created.token, playerId: created.playerId }];

  for (let i = 1; i < names.length; i++) {
    const joined = await clients[i].emit('join_room', { roomCode, nickname: names[i] });
    assert.equal(joined.ok, true);
    creds.push({ nickname: names[i], token: joined.token, playerId: joined.playerId });
  }
  await waitFor(() => clients.every((c) => c.state && c.state.players.length === names.length));
  return { roomCode, clients, creds };
}

function findClientByRole(clients, roleId) {
  return clients.find((c) => c.state?.avalon?.myRole?.id === roleId);
}

function findClientsByCamp(clients, camp) {
  return clients.filter((c) => c.state?.avalon?.myRole?.camp === camp);
}

async function runQuestRound(clients, teamClientList, questVoteMap) {
  const captainId = clients[0].state.avalon.captainId;
  const captain = clients.find((c) => c.state.me.id === captainId);
  const teamIds = teamClientList.map((c) => c.state.me.id);

  const prop = await captain.action('propose_team', { teamIds });
  assert.equal(prop.ok, true, `Captain propose failed: ${prop.error}`);
  await waitFor(() => clients.every((c) => c.state.phase === 'TEAM_VOTE'));

  for (const c of clients) {
    const v = await c.action('vote_team', { approve: true });
    assert.equal(v.ok, true);
  }
  await waitFor(() => clients.every((c) => c.state.phase === 'QUEST_VOTE'));

  for (const member of teamClientList) {
    const success = questVoteMap.has(member.state.me.id) ? questVoteMap.get(member.state.me.id) : true;
    const qv = await member.action('vote_quest', { success });
    assert.equal(qv.ok, true, `Quest vote failed: ${qv.error}`);
  }
}

// ==================== TEST 1: EXACT 5-10P ROLE TABLES & QUEST RULES ====================
test('Avalon 5–10 player role tables and quest team/fail rules match specification', () => {
  const expectedRoles = {
    5: ['merlin', 'percival', 'loyal', 'morgana', 'assassin'],
    6: ['merlin', 'percival', 'loyal', 'loyal', 'morgana', 'assassin'],
    7: ['merlin', 'percival', 'loyal', 'loyal', 'morgana', 'assassin', 'oberon'],
    8: ['merlin', 'percival', 'loyal', 'loyal', 'loyal', 'morgana', 'assassin', 'minion'],
    9: ['merlin', 'percival', 'loyal', 'loyal', 'loyal', 'loyal', 'morgana', 'assassin', 'mordred'],
    10: ['merlin', 'percival', 'loyal', 'loyal', 'loyal', 'loyal', 'morgana', 'assassin', 'mordred', 'oberon']
  };
  for (let n = 5; n <= 10; n++) {
    assert.deepEqual(getRoleDistribution(n), expectedRoles[n], `${n}p role lineup mismatch`);
  }

  assert.deepEqual(getQuestTeamSizes(5), [2, 3, 2, 3, 3]);
  assert.deepEqual(getQuestTeamSizes(6), [2, 3, 4, 3, 4]);
  assert.deepEqual(getQuestTeamSizes(7), [2, 3, 3, 4, 4]);
  assert.deepEqual(getQuestTeamSizes(8), [3, 4, 4, 5, 5]);
  assert.deepEqual(getQuestTeamSizes(9), [3, 4, 4, 5, 5]);
  assert.deepEqual(getQuestTeamSizes(10), [3, 4, 4, 5, 5]);

  // 7+ players Quest 4 (index 3) requires 2 fails; all others require 1
  for (let n = 5; n <= 10; n++) {
    for (let q = 0; q < 5; q++) {
      const expected = n >= 7 && q === 3 ? 2 : 1;
      assert.equal(getFailsRequired(n, q), expected);
    }
  }
});

// ==================== TEST 2: 5-PLAYER FULL MATCH, VISIBILITY, PRIVACY & ASSASSINATION ====================
test('5-player Avalon enforces strict visibility, Good-only success, Assassination hit & miss', async () => {
  const srv = await startTestServer({ avalonProposeMs: 10000, avalonVoteMs: 10000, avalonQuestMs: 10000 });
  try {
    // 4 players cannot start Avalon
    const { clients } = await createAvalonRoom(srv.url, ['骑士1', '骑士2', '骑士3', '骑士4']);
    const tooFew = await clients[0].emit('start_game');
    assert.equal(tooFew.ok, false, '4 players must not start 5-10p Avalon');

    // 5th player joins -> start succeeds
    const c5 = await connectClient(srv.url);
    assert.equal((await c5.emit('join_room', { roomCode: clients[0].state.code, nickname: '骑士5' })).ok, true);
    clients.push(c5);
    await waitFor(() => clients.every((c) => c.state?.players.length === 5));

    assert.equal((await clients[0].emit('start_game')).ok, true);
    await waitFor(() => clients.every((c) => c.state.status === 'playing' && c.state.phase === 'TEAM_PROPOSE'));

    const merlin = findClientByRole(clients, 'merlin');
    const percival = findClientByRole(clients, 'percival');
    const loyal = findClientByRole(clients, 'loyal');
    const morgana = findClientByRole(clients, 'morgana');
    const assassin = findClientByRole(clients, 'assassin');
    assert.ok(merlin && percival && loyal && morgana && assassin, 'All 5 roles must be dealt');

    // Visibility checks
    const merlinSeen = new Set(merlin.state.avalon.knownPlayers.map((k) => k.playerId));
    assert.deepEqual(merlinSeen, new Set([morgana.state.me.id, assassin.state.me.id]));

    const percivalList = percival.state.avalon.knownPlayers;
    assert.equal(percivalList.length, 2);
    assert.deepEqual(new Set(percivalList.map((k) => k.playerId)), new Set([merlin.state.me.id, morgana.state.me.id]));
    assert.equal(percivalList[0].tag, '梅林 / 莫甘娜');
    assert.equal(percivalList[1].tag, '梅林 / 莫甘娜');

    assert.deepEqual(loyal.state.avalon.knownPlayers, []);
    assert.deepEqual(morgana.state.avalon.knownPlayers.map((k) => k.playerId), [assassin.state.me.id]);
    assert.deepEqual(assassin.state.avalon.knownPlayers.map((k) => k.playerId), [morgana.state.me.id]);

    // Secrecy check: no roles leaked in players list or revealedRoles during gameplay
    assert.equal(clients[0].state.avalon.revealedRoles, null);
    assert.equal(clients[0].state.players.some((p) => 'role' in p), false);

    // Quest 1 (2p): test that Good player CANNOT vote Fail!
    const goodTeam2 = [merlin, percival];
    const cap1 = clients.find((c) => c.state.me.id === clients[0].state.avalon.captainId);
    assert.equal((await cap1.action('propose_team', { teamIds: goodTeam2.map((c) => c.state.me.id) })).ok, true);
    await waitFor(() => clients.every((c) => c.state.phase === 'TEAM_VOTE'));
    for (const c of clients) assert.equal((await c.action('vote_team', { approve: true })).ok, true);
    await waitFor(() => clients.every((c) => c.state.phase === 'QUEST_VOTE'));

    const illegalFail = await merlin.action('vote_quest', { success: false });
    assert.equal(illegalFail.ok, false, 'Good player must be blocked from voting Fail');
    assert.equal((await merlin.action('vote_quest', { success: true })).ok, true);
    assert.equal((await percival.action('vote_quest', { success: true })).ok, true);
    await waitFor(() => clients.every((c) => c.state.avalon.goodScore === 1 && c.state.phase === 'TEAM_PROPOSE'));

    // Quest 2 (3p) & Quest 3 (2p) -> Good reaches 3 successes -> enters ASSASSINATE!
    await runQuestRound(clients, [merlin, percival, loyal], new Map());
    await waitFor(() => clients.every((c) => c.state.avalon.goodScore === 2 && c.state.phase === 'TEAM_PROPOSE'));

    await runQuestRound(clients, [merlin, loyal], new Map());
    await waitFor(() => clients.every((c) => c.state.phase === 'ASSASSINATE'));

    // Non-assassin cannot assassinate
    const badKill = await morgana.action('assassinate', { targetPlayerId: merlin.state.me.id });
    assert.equal(badKill.ok, false);

    // Assassin hits Merlin -> Evil reverses and wins!
    assert.equal((await assassin.action('assassinate', { targetPlayerId: merlin.state.me.id })).ok, true);
    await waitFor(() => clients.every((c) => c.state.status === 'finished'));
    assert.equal(clients[0].state.winnerTeam, 'evil');
    assert.equal(clients[0].state.avalon.assassinationResult.hitMerlin, true);
    assertOneReveal(clients, 'avalon_assassinate_result', clients[0].state.avalon.assassinationResult);
    assert.ok(clients[0].state.avalon.revealedRoles, 'Roles revealed at GAME_OVER');

    // Rematch -> 3 Good Quests -> Assassin MISSES Merlin -> Good wins!
    assert.equal((await clients[0].emit('rematch')).ok, true);
    await waitFor(() => clients.every((c) => c.state.roundNumber === 2 && c.state.phase === 'TEAM_PROPOSE'));
    const g2 = findClientsByCamp(clients, 'good');
    const a2 = findClientByRole(clients, 'assassin');
    const nonMerlinGood = g2.find((c) => c.state.avalon.myRole.id !== 'merlin');

    await runQuestRound(clients, g2.slice(0, 2), new Map());
    await waitFor(() => clients.every((c) => c.state.avalon.goodScore === 1 && c.state.phase === 'TEAM_PROPOSE'));
    await runQuestRound(clients, g2.slice(0, 3), new Map());
    await waitFor(() => clients.every((c) => c.state.avalon.goodScore === 2 && c.state.phase === 'TEAM_PROPOSE'));
    await runQuestRound(clients, g2.slice(0, 2), new Map());
    await waitFor(() => clients.every((c) => c.state.phase === 'ASSASSINATE'));

    assert.equal((await a2.action('assassinate', { targetPlayerId: nonMerlinGood.state.me.id })).ok, true);
    await waitFor(() => clients.every((c) => c.state.status === 'finished'));
    assert.equal(clients[0].state.winnerTeam, 'good');
    assert.equal(clients[0].state.avalon.assassinationResult.hitMerlin, false);

    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

// ==================== TEST 3: 10-PLAYER VISIBILITY (MORDRED / PERCIVAL / OBERON) & QUEST 4 2-FAIL RULE ====================
test('10-player Avalon isolates Mordred from Merlin & Oberon from Evil, and enforces 2-Fail Quest 4', async () => {
  const srv = await startTestServer({ avalonProposeMs: 10000, avalonVoteMs: 10000, avalonQuestMs: 10000 });
  try {
    const names = Array.from({ length: 10 }, (_, i) => `圆桌${i + 1}`);
    const { clients } = await createAvalonRoom(srv.url, names);
    assert.equal((await clients[0].emit('start_game')).ok, true);
    await waitFor(() => clients.every((c) => c.state.status === 'playing'));

    const merlin = findClientByRole(clients, 'merlin');
    const percival = findClientByRole(clients, 'percival');
    const morgana = findClientByRole(clients, 'morgana');
    const assassin = findClientByRole(clients, 'assassin');
    const mordred = findClientByRole(clients, 'mordred');
    const oberon = findClientByRole(clients, 'oberon');
    const loyals = clients.filter((c) => c.state.avalon.myRole.id === 'loyal');
    assert.equal(loyals.length, 4);

    // 1. Merlin sees Morgana, Assassin, Oberon — NEVER Mordred!
    const merlinIds = new Set(merlin.state.avalon.knownPlayers.map((k) => k.playerId));
    assert.equal(merlinIds.has(mordred.state.me.id), false, 'Merlin must NOT see Mordred!');
    assert.deepEqual(
      merlinIds,
      new Set([morgana.state.me.id, assassin.state.me.id, oberon.state.me.id])
    );

    // 2. Percival sees Merlin & Morgana indistinguishably
    const percIds = new Set(percival.state.avalon.knownPlayers.map((k) => k.playerId));
    assert.deepEqual(percIds, new Set([merlin.state.me.id, morgana.state.me.id]));
    assert.ok(percival.state.avalon.knownPlayers.every((k) => k.tag === '梅林 / 莫甘娜'));

    // 3. Oberon sees NOBODY, and NO other Evil sees Oberon!
    assert.deepEqual(oberon.state.avalon.knownPlayers, [], 'Oberon must see nobody');
    for (const evilPeer of [morgana, assassin, mordred]) {
      const seen = new Set(evilPeer.state.avalon.knownPlayers.map((k) => k.playerId));
      assert.equal(seen.has(oberon.state.me.id), false, 'Evil peers must NOT see Oberon');
      const expectedPeers = new Set(
        [morgana, assassin, mordred]
          .filter((x) => x !== evilPeer)
          .map((x) => x.state.me.id)
      );
      assert.deepEqual(seen, expectedPeers);
    }

    // 4. All 4 Loyal servants see nobody
    for (const l of loyals) {
      assert.deepEqual(l.state.avalon.knownPlayers, []);
    }

    // Play 5 quests in 10p: team sizes 3, 4, 4, 5 (2 fails required!), 5
    // Q1 (3p): 1 fail -> Evil 1 (0:1)
    await runQuestRound(clients, [loyals[0], loyals[1], morgana], new Map([[morgana.state.me.id, false]]));
    await waitFor(() => clients.every((c) => c.state.avalon.evilScore === 1 && c.state.avalon.questNumber === 2));

    // Q2 (4p): 0 fail -> Good 1 (1:1)
    await runQuestRound(clients, [loyals[0], loyals[1], loyals[2], merlin], new Map());
    await waitFor(() => clients.every((c) => c.state.avalon.goodScore === 1 && c.state.avalon.questNumber === 3));

    // Q3 (4p): 1 fail -> Evil 2 (1:2)
    await runQuestRound(clients, [loyals[0], loyals[1], loyals[2], assassin], new Map([[assassin.state.me.id, false]]));
    await waitFor(() => clients.every((c) => c.state.avalon.evilScore === 2 && c.state.avalon.questNumber === 4));

    // Q4 (5p, 2-Fail protection!): 1 fail + 4 success -> MUST SUCCEED! (2:2)
    assert.equal(clients[0].state.avalon.currentQuest.failsRequired, 2);
    await runQuestRound(
      clients,
      [loyals[0], loyals[1], loyals[2], loyals[3], mordred],
      new Map([[mordred.state.me.id, false]])
    );
    await waitFor(() => clients.every((c) => c.state.avalon.goodScore === 2 && c.state.avalon.evilScore === 2 && c.state.avalon.questNumber === 5));

    // Verify quest logs NEVER reveal who voted fail
    const questLogs = clients[0].state.logs.map((l) => l.text).join('\n');
    assert.equal(questLogs.includes('莫德雷德'), false);
    assert.equal(questLogs.includes(`${mordred.state.me.nickname} 投了失败`), false);

    // Q5 (5p): 1 fail -> Evil 3 (2:3) -> Evil wins directly!
    await runQuestRound(
      clients,
      [loyals[0], loyals[1], loyals[2], loyals[3], oberon],
      new Map([[oberon.state.me.id, false]])
    );
    await waitFor(() => clients.every((c) => c.state.status === 'finished'));
    assert.equal(clients[0].state.winnerTeam, 'evil');
    assert.equal(clients[0].state.avalon.evilScore, 3);

    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

// ==================== TEST 4: 5 CONSECUTIVE TEAM REJECTIONS -> EVIL DIRECT WIN ====================
test('5 consecutive team rejections rotate Captain and hand Evil direct victory', async () => {
  const srv = await startTestServer({ avalonProposeMs: 10000, avalonVoteMs: 10000, avalonQuestMs: 10000 });
  try {
    const { clients } = await createAvalonRoom(srv.url, ['甲', '乙', '丙', '丁', '戊']);
    assert.equal((await clients[0].emit('start_game')).ok, true);
    await waitFor(() => clients.every((c) => c.state.phase === 'TEAM_PROPOSE'));

    const seenCaptains = [];
    for (let attempt = 1; attempt <= 5; attempt++) {
      const capId = clients[0].state.avalon.captainId;
      seenCaptains.push(capId);
      const cap = clients.find((c) => c.state.me.id === capId);
      assert.equal(
        (await cap.action('propose_team', { teamIds: [clients[0].state.me.id, clients[1].state.me.id] })).ok,
        true
      );
      await waitFor(() => clients.every((c) => c.state.phase === 'TEAM_VOTE'));

      // 2 approve, 3 reject -> rejected!
      for (let i = 0; i < 5; i++) {
        assert.equal((await clients[i].action('vote_team', { approve: i < 2 })).ok, true);
      }

      if (attempt < 5) {
        await waitFor(() => clients.every((c) => c.state.avalon.consecutiveRejects === attempt && c.state.phase === 'TEAM_PROPOSE'));
      } else {
        await waitFor(() => clients.every((c) => c.state.status === 'finished'));
      }
    }

    assert.equal(new Set(seenCaptains).size, 5, 'Captain must rotate through all 5 players');
    assert.equal(clients[0].state.winnerTeam, 'evil');
    assert.equal(clients[0].state.avalon.consecutiveRejects, 5);

    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

// ==================== TEST 5: TIMERS (AUTO-PROPOSE / AUTO-APPROVE / AUTO-SUCCESS) & RECONNECT ====================
test('Avalon phase timers auto-advance cleanly and refresh reconnect restores role & phase', async () => {
  const srv = await startTestServer({
    avalonProposeMs: 120,
    avalonVoteMs: 140,
    avalonQuestMs: 160
  });
  try {
    const { roomCode, clients, creds } = await createAvalonRoom(srv.url, ['一', '二', '三', '四', '五']);
    assert.equal((await clients[0].emit('start_game')).ok, true);
    await waitFor(() => clients.every((c) => c.state.status === 'playing' && c.state.phase === 'TEAM_PROPOSE'));

    // Save player 2's role & visibility before simulating browser refresh
    const savedRole = clients[2].state.avalon.myRole.id;
    const savedKnown = clients[2].state.avalon.knownPlayers.map((k) => k.playerId);

    // 1. Propose timeout -> auto-proposes -> TEAM_VOTE
    await waitFor(() => clients[0].state.phase === 'TEAM_VOTE', 2000);

    // Disconnect client[2] mid-game during TEAM_VOTE
    clients[2].socket.close();
    await sleep(40);

    // Reconnect with same roomCode + nickname + token
    const reconn = await connectClient(srv.url);
    const joinRes = await reconn.emit('join_room', {
      roomCode,
      nickname: creds[2].nickname,
      token: creds[2].token
    });
    assert.equal(joinRes.ok, true);
    assert.equal(joinRes.reconnected, true);
    await waitFor(() => Boolean(reconn.state?.avalon?.myRole));

    assert.equal(reconn.state.avalon.myRole.id, savedRole, 'Role must survive refresh reconnect');
    assert.deepEqual(
      reconn.state.avalon.knownPlayers.map((k) => k.playerId),
      savedKnown,
      'Visibility must survive refresh reconnect'
    );

    // 2. Vote timeout -> unvoted default Approve -> QUEST_VOTE -> Quest timeout -> unvoted default Success -> Good scores 1!
    await waitFor(() => reconn.state.avalon.goodScore === 1 && reconn.state.avalon.questNumber === 2, 2500);

    reconn.socket.close();
    clients.forEach((c) => c.socket.close());
  } finally {
    await srv.close();
  }
});

// ==================== TEST 6: PLATFORM CATALOG, STATIC ASSETS & AVALON AI BOTS ====================
test('Platform exposes Avalon as live game, serves Avalon assets, and Avalon AI bots play smoothly', async () => {
  const srv = await startTestServer({ botDelayMs: 25, avalonProposeMs: 5000, avalonVoteMs: 5000, avalonQuestMs: 5000 });
  try {
    const gamesRes = await (await fetch(`${srv.url}/api/games`)).json();
    const avMeta = gamesRes.games.find((g) => g.id === 'avalon');
    assert.ok(avMeta, 'Avalon must be registered in /api/games');
    assert.equal(avMeta.comingSoon, false);
    assert.equal(avMeta.minPlayers, 5);
    assert.equal(avMeta.maxPlayers, 10);

    for (const route of ['/styles/avalon.css', '/js/games/avalonClient.js']) {
      const r = await fetch(`${srv.url}${route}`);
      assert.equal(r.status, 200, `Expected 200 for ${route}`);
    }

    // 1 human + 4 bots = 5p Avalon starts & bots advance phase automatically
    const host = await connectClient(srv.url);
    assert.equal((await host.emit('create_room', { nickname: '阿瑟王', gameType: 'avalon' })).ok, true);
    for (let i = 0; i < 4; i++) {
      assert.equal((await host.emit('add_bot')).ok, true);
    }
    await waitFor(() => host.state?.players.length === 5);
    assert.equal((await host.emit('start_game')).ok, true);
    await waitFor(() => host.state.status === 'playing');

    // If host is captain, propose 2 players; otherwise wait for bot captain to propose automatically
    if (host.state.avalon.captainId === host.state.me.id) {
      await host.action('propose_team', {
        teamIds: [host.state.players[0].id, host.state.players[1].id]
      });
    }
    await waitFor(() => host.state.phase === 'TEAM_VOTE', 2000);
    // Bots automatically vote in TEAM_VOTE!
    await waitFor(() => host.state.avalon.selectedCount === 4, 2000);
    assert.equal(host.state.avalon.hasSelected, false);

    host.socket.close();
  } finally {
    await srv.close();
  }
});

// Compare the full Socket.IO payload, including players, logs and private views.
// A vote may change only the count, this recipient's flag and the room clock.
function assertProgress(state, baseline, count, mine) {
  const { serverNow, ...view } = state;
  const { serverNow: initialClock, ...initial } = baseline;
  assert.equal(typeof serverNow, 'number');
  assert.equal(typeof initialClock, 'number');
  assert.equal(state.avalon.selectedCount, count);
  assert.equal(state.avalon.hasSelected, mine);
  assert.deepEqual(view, {
    ...initial,
    avalon: { ...initial.avalon, selectedCount: count, hasSelected: mine }
  });
  for (const field of ['votedTeamPlayerIds', 'votedQuestPlayerIds', 'teamVotes', 'questVotes',
    'myTeamVote', 'myQuestVote', 'assassinHintId']) {
    assert.ok(!(field in state.avalon), 'private field leaked: ' + field);
  }
}

function assertOneReveal(receivers, event, expected) {
  for (const client of receivers) {
    const results = client.events.filter(e => e.ev === event);
    assert.deepEqual(results.map(e => e.data), [expected]);
  }
}

test('Avalon wire privacy: each voter, non-member, spectator and rejoin sees only count and own submission', async () => {
  const srv = await startTestServer();
  try {
    const { clients, roomCode, creds } = await createAvalonRoom(srv.url, ['甲', '乙', '丙', '丁', '戊']);
    assert.equal((await clients[0].emit('start_game')).ok, true);
    await waitFor(() => clients.every(c => c.state.phase === 'TEAM_PROPOSE'));
    const observer = await connectClient(srv.url);
    assert.equal((await observer.emit('join_room', { roomCode, nickname: '旁观者' })).ok, true);
    const all = [...clients, observer];
    await waitFor(() => all.every(c => c.state?.players.length === 6));
    assert.equal(observer.state.me.spectator, true);

    const evil = findClientByRole(clients, 'morgana');
    const good = findClientByRole(clients, 'merlin');
    const captain = clients.find(c => c.state.me.id === c.state.avalon.captainId);
    const teamIds = [evil.state.me.id, good.state.me.id];
    assert.equal((await captain.action('propose_team', { teamIds })).ok, true);
    await waitFor(() => all.every(c => c.state.phase === 'TEAM_VOTE'));
    const packets = all.map(c => {
      const inbox = [];
      c.socket.onAny((event, data) => inbox.push({ event, data }));
      return inbox;
    });

    async function partialVote(voter, action, choice, submitted) {
      const before = all.map(c => c.state);
      packets.forEach(inbox => { inbox.length = 0; });
      assert.deepEqual(await voter.action(action, choice), { ok: true });
      await waitFor(() => packets.every(inbox => inbox.length > 0));
      packets.forEach((inbox, i) => {
        assert.deepEqual(inbox.map(e => e.event), ['room_state']);
        assertProgress(inbox[0].data, before[i], submitted.length, submitted.includes(all[i]));
      });
    }

    for (const c of all) {
      assertProgress(c.state, c.state, 0, false);
      assert.equal(c.state.avalon.lastVoteResult, null);
    }
    const order = [clients[3], clients[1], clients[4], clients[0]];
    for (const [i, voter] of order.entries()) {
      await partialVote(voter, 'vote_team', { approve: i !== 0 }, order.slice(0, i + 1));
    }
    assert.equal((await order[0].action('vote_team', { approve: true })).ok, false);
    assert.equal((await observer.action('vote_team', { approve: false })).ok, false);
    assert.equal((await clients[2].action('vote_team', { approve: true })).ok, true);
    await waitFor(() => all.every(c => c.state.phase === 'QUEST_VOTE'));
    const result = observer.state.avalon.lastVoteResult;
    assert.deepEqual(result.rejectIds, [order[0].state.me.id]);
    assert.deepEqual(result.approveIds, clients.filter(c => c !== order[0]).map(c => c.state.me.id));
    assertOneReveal(all, 'avalon_vote_result', result);
    for (const c of all) {
      assertProgress(c.state, c.state, 0, false);
      assert.equal(c.state.avalon.lastQuestResult, null);
    }
    await partialVote(evil, 'vote_quest', { success: false }, [evil]);

    const index = clients.indexOf(evil);
    const beforeReconnect = evil.state;
    evil.socket.close();
    await waitFor(() => observer.state.players[index].connected === false);
    const back = await connectClient(srv.url);
    for (const token of [undefined, creds[(index + 1) % clients.length].token]) {
      const denied = await back.emit('join_room', { roomCode, nickname: creds[index].nickname, token });
      assert.equal(denied.ok, false);
      assert.equal(denied.token, undefined);
      assert.equal(back.state, null);
    }
    const joined = await back.emit('join_room', { roomCode, nickname: creds[index].nickname, token: creds[index].token });
    assert.equal(joined.reconnected, true);
    all[index] = back;
    await waitFor(() => all.every(c => c.state?.players[index].connected));
    // The disconnect and rejoin create public log lines, but no vote records.
    assertProgress(back.state, { ...beforeReconnect, logs: observer.state.logs }, 1, true);
    assert.deepEqual(back.state.logs.slice(0, beforeReconnect.logs.length), beforeReconnect.logs);
    const name = `${beforeReconnect.me.avatar} ${beforeReconnect.me.nickname}`;
    assert.deepEqual(back.state.logs.slice(beforeReconnect.logs.length).map(log => log.text),
      [name + ' 断开了连接', name + ' 重连回到房间']);
    assert.equal(back.events.length, 0);
    assert.equal((await back.action('vote_quest', { success: true })).ok, false);
    assert.equal((await good.action('vote_quest', { success: true })).ok, true);
    await waitFor(() => all.every(c => c.state.phase === 'TEAM_PROPOSE'));
    assertOneReveal(all, 'avalon_quest_result', {
      questNumber: 1, result: 'fail', successCount: 1, failCount: 1,
      teamNames: [evil.state.me.nickname, good.state.me.nickname],
      failsRequired: 1, goodScore: 0, evilScore: 1
    });
    all.forEach(c => c.socket.close());
  } finally {
    await srv.close();
  }
});

test('Avalon reveals only once on deadline, including after an invalid assassination', async () => {
  const srv = await startTestServer({ avalonVoteMs: 700, avalonQuestMs: 700 });
  srv.manager.options.avalonAssassinateMs = 700;
  try {
    const { clients } = await createAvalonRoom(srv.url, ['骑士甲', '骑士乙', '骑士丙', '骑士丁', '骑士戊']);
    assert.equal((await clients[0].emit('start_game')).ok, true);
    await waitFor(() => clients.every(c => c.state.phase === 'TEAM_PROPOSE'));
    const good = findClientsByCamp(clients, 'good');
    const assassin = findClientByRole(clients, 'assassin');
    for (const size of [2, 3]) {
      await runQuestRound(clients, good.slice(0, size), new Map());
      await waitFor(() => clients.every(c => c.state.phase === 'TEAM_PROPOSE'));
    }
    const captain = clients.find(c => c.state.me.id === c.state.avalon.captainId);
    const teamIds = good.slice(0, 2).map(c => c.state.me.id);
    clients.forEach(c => { c.events.length = 0; });
    assert.equal((await captain.action('propose_team', { teamIds })).ok, true);
    await waitFor(() => clients.every(c => c.state.phase === 'TEAM_VOTE'));
    assert.equal((await assassin.action('vote_team', { approve: false })).ok, true);
    await waitFor(() => clients.every(c => c.state.avalon.selectedCount === 1));
    for (const c of clients) {
      assert.equal(c.state.phase, 'TEAM_VOTE');
      assert.ok(!c.events.some(e => e.ev === 'avalon_vote_result'));
    }
    await waitFor(() => clients.every(c => c.state.phase === 'QUEST_VOTE'));
    const vote = assassin.state.avalon.lastVoteResult;
    assertOneReveal(clients, 'avalon_vote_result', vote);
    assert.deepEqual(vote.rejectIds, [assassin.state.me.id]);
    for (const c of clients) {
      for (const log of c.state.logs.filter(l => l.text.includes('超时'))) {
        for (const player of c.state.players) assert.ok(!log.text.includes(player.nickname));
      }
    }
    assert.equal((await good[0].action('vote_quest', { success: true })).ok, true);
    await waitFor(() => clients.every(c => c.state.avalon.selectedCount === 1));
    for (const c of clients) {
      assert.equal(c.state.phase, 'QUEST_VOTE');
      assert.ok(!c.events.some(e => e.ev === 'avalon_quest_result'));
    }
    await waitFor(() => clients.every(c => c.state.phase === 'ASSASSINATE'));
    assertOneReveal(clients, 'avalon_quest_result', assassin.state.avalon.lastQuestResult);
    for (const c of clients) {
      assertProgress(c.state, c.state, 0, false);
      assert.equal(c.state.avalon.assassinationResult, null);
      assert.equal(c.state.avalon.isAssassin, c === assassin);
      assert.equal(c.state.avalon.revealedRoles, null);
      assert.deepEqual(c.events.at(-1), { ev: 'avalon_phase_change', data: { phase: 'ASSASSINATE' } });
      assert.ok(!c.events.some(e => e.ev === 'avalon_assassinate_result'));
    }
    const invalid = await assassin.action('assassinate', { targetPlayerId: assassin.state.me.id });
    assert.equal(invalid.ok, false);
    await waitFor(() => clients.every(c => c.state.status === 'finished'));
    const result = assassin.state.avalon.assassinationResult;
    assert.equal(result.assassinId, assassin.state.me.id);
    assert.notEqual(result.targetId, result.assassinId);
    assertOneReveal(clients, 'avalon_assassinate_result', result);
    assert.equal((await assassin.action('assassinate', { targetPlayerId: teamIds[0] })).ok, false);
    assertOneReveal(clients, 'avalon_assassinate_result', result);
    clients.forEach(c => c.socket.close());
  } finally {
    await srv.close();
  }
});
