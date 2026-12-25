import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { GameManager } from '../server/gameEngine.js';
import { createGameServer } from '../server/index.js';
import { ALLOWED_PHRASES } from '../server/platform/constants.js';
import { weapons, clues, boards, associations } from '../server/games/midnightTestimony/cards.js';
import { botAction } from '../server/games/midnightTestimony/bots.js';

const gameType = 'midnight_testimony';
class Clock {
  time = 100000;
  jobs = new Set();
  now() { return this.time; }
  setTimeout(fn, ms) {
    const job = { at: this.time + ms, fn };
    this.jobs.add(job);
    return job;
  }
  clearTimeout(job) { this.jobs.delete(job); }
  tick(ms) {
    const end = this.time + ms;
    while (true) {
      const next = [...this.jobs].sort((a,b) => a.at - b.at)[0];
      if (!next || next.at > end) break;
      this.time = next.at;
      this.jobs.delete(next);
      next.fn();
    }
    this.time = end;
  }
}

function pair(row, w = 0, c = 0) {
  return { suspectId: row.playerId, weaponId: row.weapons[w].id, clueId: row.clues[c].id };
}

function setup(n, humans = n, designated = null) {
  const timer = new Clock(), events = [];
  const m = new GameManager({ midnightClock: timer, botDelayMs: 20,
    onRoomEvent: (_, name, data) => events.push({ name, data }) });
  const { room: r } = m.createRoom('s0', '玩家0', gameType);
  for (let i = 1; i < n; i++) {
    if (i >= humans) m.addBot('s0');
    else m.joinRoom('s' + i, r.code, '玩家' + i);
  }
  if (designated !== null) m.updateSettings('s0', { coronerId: r.players[designated].id, discussionSeconds: 30, muteMode: true });
  m.startGame('s0');
  const s = r.midnight;
  const role = name => r.players.filter(p => s.roles.get(p.id) === name);
  const [k] = role('killer'), [h] = role('coroner'), [w] = role('witness'), inv = role('investigator');
  const row = p => s.table.find(t => t.playerId === p.id);
  const full = p => m.getViewForPlayer(r, p.id);
  const view = p => full(p).midnight;
  const act = (p, action, args = {}) => m.dispatchGameAction(p.socketId, action, { turnId: s.turnId, ...args });
  const mark = (i, optionIndex = 0) => act(h, 'mark_board', { boardId: boards[i].id, optionIndex });
  const truth = () => act(k, 'choose_truth', pair(row(k)));
  const discuss = () => { truth(); boards.forEach((_, i) => mark(i)); };
  return { timer, events, m, r, s, role, k, h, w, inv, row, full, view, act, mark, truth, discuss };
}

test('two unique 60-card decks and six distinct boards with valid bot associations', () => {
  for (const deck of [weapons, clues]) {
    assert.equal(deck.length, 60);
    assert.equal(new Set(deck.map(c => c.name)).size, 60);
    assert.equal(new Set(deck.map(c => c.id)).size, 60);
    assert(deck.every(c => c.tags.every(i => Number.isInteger(i) && i >= 0 && i < 6)));
  }
  assert.equal(boards.length, 6);
  assert(boards.every(b => new Set(b.options).size === 6));
});

for (const count of [4, 5, 6, 7, 8, 10]) test(count + ' seats: roles, assignment thresholds and unique public cards', () => {
  const { role, s, r, h, k } = setup(count, 2);
  assert(!h.isBot && !k.isBot);
  assert.equal(role('coroner').length, 1);
  assert.equal(role('killer').length, 1);
  assert.equal(role('witness').length, Number(count >= 6));
  assert.equal(role('accomplice').length, Number(count >= 8));
  assert.equal(role('investigator').length, count - 2 - Number(count >= 6) - Number(count >= 8));
  assert.deepEqual(s.table.map(t => t.playerId), r.players.filter(p => p !== h).map(p => p.id));
  for (const kind of ['weapons', 'clues']) {
    assert(s.table.every(t => t[kind].length === 4));
    assert.equal(new Set(s.table.flatMap(t => t[kind].map(c => c.id))).size, 4 * (count - 1));
  }
});

function checkPrivate(v, expectedRole, killerId, answer) {
  const { self, ...pub } = v.midnight;
  assert.equal(pub.reveal, null);
  assert(!/^(?:.*)"(?:truth|killerId|role|roles|selected|submittedAt|suspectId|weaponId|clueId|token|accused|canAccuse)":/.test(
    JSON.stringify({ ...v, midnight: pub })));
  assert(v.players.every(p => p.handCount === 0));
  assert(pub.table.every(t => [...t.weapons, ...t.clues].every(c => Object.keys(c).sort().join() === 'id,name')));
  if (!expectedRole) return assert.equal(self, null);
  const allowed = { role: expectedRole, accused: self.accused, canAccuse: self.canAccuse };
  if (expectedRole !== 'investigator') allowed.killerId = killerId;
  if (answer && ['coroner','killer','accomplice'].includes(expectedRole)) allowed.truth = answer;
  assert.deepEqual(self, allowed);
}

test('public view independent of killer identity, chosen pair and submitting seat', () => {
  const { k, h, s, inv, r, m, full, row, act, discuss } = setup(8);
  const observer = m.joinRoom('watch', r.code, '观众').player;
  for (const p of r.players) checkPrivate(full(p), s.roles.get(p.id), k.id, null);
  const log = JSON.stringify(r.logs);
  assert.throws(() => act(inv[0], 'choose_truth', pair(row(inv[0]))));
  assert.throws(() => act(k, 'choose_truth', pair(row(inv[0]))));
  discuss();
  assert.equal(JSON.stringify(r.logs), log);
  const common = p => {
    const { me, serverNow, midnight: { self, ...publicState }, ...shared } = full(p);
    return { ...shared, ...publicState };
  };
  for (const p of r.players) {
    checkPrivate(full(p), s.roles.get(p.id), k.id, s.truth);
    assert.deepEqual(common(p), common(h));
  }
  const before = JSON.stringify(full(observer));
  const snapshot = s.truth;
  s.truth = pair(row(inv[1]));
  s.killerId = inv[1].id;
  assert.equal(JSON.stringify(full(observer)), before);
  s.truth = snapshot; s.killerId = k.id;
  assert.throws(() => act(observer, 'accuse', pair(row(k))));
  act(inv[0], 'accuse', pair(row(k), 0, 1));
  assert.deepEqual(common(inv[0]), common(observer));
  assert.equal(full(inv[0]).midnight.self.accused, true);
  assert.equal(full(inv[1]).midnight.self.accused, false);
});

test('partial and complete misses look identical, only valid accusations cost a badge', () => {
  const { act, k, inv, w, h, role, view, row, r, discuss } = setup(8);
  discuss();
  for (const p of [h, k, ...role('accomplice')]) assert.throws(() => act(p, 'accuse', pair(row(k))));
  assert.throws(() => act(inv[0], 'accuse', { ...pair(row(k)), clueId: row(w).clues[0].id }));
  for (const [i, guess] of [pair(row(k),1), pair(row(w)), pair(row(k),0,2)].entries()) {
    act(inv[i], 'accuse', guess);
    assert.deepEqual(view(w).accusations[i], { correct: false });
    assert.throws(() => act(inv[i], 'accuse', pair(row(k))));
    assert.equal(r.phase, 'DISCUSS');
  }
  assert.deepEqual(r.logs.slice(-3).map(l => l.text), Array(3).fill('指控错误。'));
});

test('all badges including witness exhausted, killers win immediately', () => {
  const { r, k, inv, w, row, act, discuss, timer } = setup(6);
  discuss();
  for (const p of inv) act(p, 'accuse', pair(row(k), 1));
  assert.equal(r.status, 'playing');
  act(w, 'accuse', pair(row(k), 2));
  assert.equal(r.winnerTeam, 'killers');
  assert.equal(r.midnight.reason, 'exhausted');
  assert.equal(timer.jobs.size, 0);
});

test('four seats solve without counterguess, designated coroner then rotate and reset', () => {
  const { h, r, m, inv, k, row, act, discuss, view } = setup(4, 4, 3);
  assert.equal(h, r.players[3]);
  assert.equal(r.settings.muteMode, true);
  discuss();
  act(inv[0], 'accuse', pair(row(k)));
  assert.equal(r.winnerTeam, 'investigators');
  assert.equal(view(h).reveal.reason, 'solved');
  m.startGame('s0', { isRematch: true });
  assert.equal(view(h).coronerId, r.players[0].id);
  assert.equal(view(h).submittedCount, 0);
  assert.equal(view(h).reveal, null);
  assert.deepEqual(view(h).accusations, []);
});

for (const end of ['found','missed','timeout']) test('witness counterguess: ' + end, () => {
  const { k, w, r, inv, act, row, discuss, view, timer } = setup(6);
  discuss();
  act(w, 'accuse', pair(row(k)));
  assert.equal(r.phase, 'WITNESS');
  assert.equal(view(inv[1]).reveal, null);
  assert.throws(() => act(inv[0], 'guess_witness', { targetId: w.id }));
  assert.throws(() => act(k, 'guess_witness', { targetId: k.id }));
  if (end === 'timeout') timer.tick(60000);
  else act(k, 'guess_witness', { targetId: end === 'found' ? w.id : inv[1].id });
  assert.equal(r.winnerTeam, end === 'found' ? 'killers' : 'investigators');
  assert.equal(view(w).reveal.roles[w.id], 'witness');
  assert.equal(view(w).reveal.killerId, k.id);
  assert.throws(() => act(k, 'guess_witness', { targetId: w.id }));
});

test('strict 6 + 2 + 1 boards, stale turn blocked, third deadline ends game', () => {
  const { r, s, timer, mark, truth, act, inv, k, row, h, m } = setup(4);
  truth();
  assert.throws(() => mark(1));
  assert.throws(() => mark(0, 6));
  boards.forEach((_, i) => mark(i));
  assert.throws(() => mark(1, 2));
  assert.throws(() => m.sendEmote(h.socketId, ALLOWED_PHRASES[0]));
  assert.throws(() => act(h, 'discuss', { phraseIndex: 0 }));
  act(k, 'discuss', { phraseIndex: 1 });
  const old = s.turnId;
  timer.tick(90000);
  assert.equal(s.limit, 2);
  assert.throws(() => mark(1));
  mark(1, 1);
  assert.throws(() => mark(1, 2));
  mark(2, 3);
  assert.throws(() => mark(3, 2));
  assert.throws(() => act(inv[0], 'accuse', { ...pair(row(k)), turnId: old }));
  timer.tick(90000);
  assert.equal(s.limit, 1);
  mark(1, 3);
  assert.throws(() => mark(2, 1));
  assert.equal(s.round, 3);
  timer.tick(90000);
  assert.equal(r.winnerTeam, 'killers');
  assert.equal(s.reason, 'time_up');
});

test('60s truth timeout, optional replacements, offline grace resets on reconnect', () => {
  const { m, r, timer, h, s, view, act, mark } = setup(6);
  timer.tick(59999);
  assert.equal(s.truth, null);
  timer.tick(1);
  assert.equal(r.phase, 'HINT');
  mark(0, 3);
  m.handleDisconnect(h.socketId);
  timer.tick(59999);
  assert.equal(r.phase, 'HINT');
  assert.throws(() => m.joinRoom('new', r.code, h.nickname));
  m.joinRoom('new', r.code, h.nickname, h.token);
  timer.tick(61000);
  assert.equal(view(h).boards[0].optionIndex, 3);
  assert.equal(r.phase, 'HINT');
  m.leaveRoom('new');
  timer.tick(60000);
  assert.equal(r.phase, 'DISCUSS');
  assert.equal(s.boards[0].optionIndex, 3);
  assert(s.boards.every(b => b.optionIndex !== null));
  m.joinRoom('again', r.code, h.nickname, h.token);
  timer.tick(90000);
  act(h, 'finish_revision');
  assert.equal(s.round, 2);
  assert.equal(r.phase, 'DISCUSS');
  m.handleDisconnect(h.socketId);
  timer.tick(90000);
  assert.equal(r.phase, 'DISCUSS');
  assert.equal(s.round, 3);
});

test('bot coroner follows semantic associations, investigator decides on JSON alone', () => {
  const { truth, s, r, timer, inv, full } = setup(6, 5, 5);
  truth();
  timer.tick(200);
  assert.equal(r.phase, 'DISCUSS');
  assert.deepEqual(s.boards.map(b => b.optionIndex), associations(s.truth.weaponId, s.truth.clueId));
  const payload = JSON.parse(JSON.stringify(full(inv[0])));
  assert.equal(botAction(payload, () => 0.5).action, 'accuse');
});

test('one human plus bots, killer selects, speaks and game terminates', () => {
  const { s, k, r, timer, events, mark, h, act } = setup(6, 1);
  assert(k.isBot && !h.isBot);
  timer.tick(100);
  assert(s.truth);
  boards.forEach((_, i) => mark(i));
  timer.tick(30000);
  assert(events.some(e => e.name === 'player_emote' && e.data.playerId === k.id));
  for (let i = 0; i < 3 && r.status === 'playing'; i++) {
    timer.tick(90000);
    if (r.phase === 'REVISE') act(h, 'finish_revision');
  }
  timer.tick(60000);
  assert.equal(r.status, "finished");
});

test('room bounds, host-only settings, reconnect cannot impersonate killer, badge survives reconnect', () => {
  const m = new GameManager();
  const { room } = m.createRoom('host', '甲', gameType);
  m.addBot('host');
  m.addBot('host');
  assert.throws(() => m.startGame('host'));
  assert.throws(() => m.updateSettings('host', { discussionSeconds: 1 }));
  assert.throws(() => m.updateSettings('host', { coronerId: 'missing' }));
  assert.throws(() => m.startGame('host', { isRematch: true }));
  const { r, m: g, inv, act, k, discuss, view, row } = setup(10);
  assert.throws(() => g.addBot('s0'));
  assert.throws(() => g.updateSettings('s1', { discussionSeconds: 120 }));
  discuss();
  const p = inv[0];
  act(p, 'accuse', pair(row(k), 1));
  const old = view(p);
  g.handleDisconnect(p.socketId);
  g.joinRoom('return', r.code, p.nickname, p.token);
  assert.deepEqual(view(p), old);
  assert.throws(() => act(p, 'accuse', pair(row(k))));
  assert.throws(() => g.joinRoom('other', r.code, k.nickname, p.token));
});

for (const flip of [true, false]) test('Socket.IO 8 players + spectator packet privacy, rejoin, counterguess ' + flip,
  { timeout: 15000 }, async t => {
    const server = createGameServer();
    server.httpServer.listen(0, '127.0.0.1');
    await once(server.httpServer, 'listening');
    const url = 'http://127.0.0.1:' + server.httpServer.address().port;
    const peers = [], packets = [];
    t.after(async () => {
      for (const peer of peers) peer.socket.disconnect();
      await server.close();
    });
    const catalog = await (await fetch(url + '/api/games')).json();
    assert(catalog.games.some(g => g.id === gameType && g.supportsBots && g.name === '午夜证词'));
    const connect = async nickname => {
      const socket = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
      const p = { nickname, socket, send: (event, data = {}) => socket.timeout(2500).emitWithAck(event, data) };
      peers.push(p);
      socket.onAny((name, v) => {
        packets.push({ name, v });
        if (name === 'room_state') p.state = v;
      });
      await once(socket, 'connect');
      return p;
    };
    const waitFor = async predicate => {
      for (let i = 0; i < 300; i++) {
        if (predicate()) return;
        await new Promise(resolve => setTimeout(resolve, 5));
      }
      assert.fail('missing expected socket snapshot');
    };
    const host = await connect('零点0');
    host.session = await host.send('create_room', { gameType, nickname: host.nickname });
    const roomCode = host.session.roomCode;
    const join = async (nickname, token) => {
      const p = await connect(nickname);
      p.session = await p.send('join_room', { roomCode, nickname, token });
      return p;
    };
    for (let i = 1; i < 8; i++) await join('零点' + i);
    assert.deepEqual(await host.send('start_game'), { ok: true });
    await waitFor(() => peers.every(p => p.state?.phase === 'TRUTH'));
    const roles = new Map(peers.map(p => [p.state.me.id, p.state.midnight.self.role]));
    const find = role => peers.find(p => p.state?.midnight?.self?.role === role);
    const k = find('killer'), h = find('coroner'), inv = find('investigator'), w = find('witness');
    const bystander = await join('围观');
    assert.equal(bystander.state.midnight.self, null);
    const kId = k.session.playerId;
    const guess = pair(k.state.midnight.table.find(row => row.playerId === kId));
    const truth = { weaponId: guess.weaponId, clueId: guess.clueId };
    const move = async (p, action, args) => assert.deepEqual(await p.send('game_action', {
      action, turnId: p.state.midnight.turnId, ...args
    }), { ok: true });
    await move(k, 'choose_truth', truth);
    await waitFor(() => h.state.phase === 'HINT');
    k.socket.disconnect();
    const fake = await join(k.nickname);
    assert(!fake.session.ok && !fake.state);
    const restored = await join(k.nickname, k.session.token);
    assert(restored.session.reconnected);
    assert.deepEqual(restored.state.midnight.self.truth, truth);
    for (const b of boards) await move(h, 'mark_board', { boardId: b.id, optionIndex: 2 });
    await waitFor(() => inv.state.phase === 'DISCUSS');
    assert.equal((await h.send('send_emote', { emoji: ALLOWED_PHRASES[0] })).ok, false);
    await move(inv, 'accuse', guess);
    await waitFor(() => restored.state.phase === 'WITNESS' && bystander.state.phase === 'WITNESS');
    await move(restored, 'guess_witness', { targetId: (flip ? w : inv).session.playerId });
    await waitFor(() => peers.filter(p => p.socket.connected && p.session.ok).every(p => p.state.status === 'finished'));
    const winnerTeam = flip ? 'killers' : 'investigators';
    assert.equal(bystander.state.winnerTeam, winnerTeam);
    assert.deepEqual(bystander.state.midnight.reveal.truth, truth);
    let gameOvers = 0;
    for (const { name, v } of packets) {
      if (name === 'game_over') {
        gameOvers++;
        assert.deepEqual(v, { winnerId: null, winnerTeam, reason: flip ? 'witness_found' : 'witness_missed' });
        continue;
      }
      assert.equal(name, 'room_state');
      if (v.status !== 'playing') continue;
      checkPrivate(v, roles.get(v.me.id), kId, v.phase === 'TRUTH' ? null : truth);
      assert(v.logs.every(l => !/提交|选定|选择|凶手|目击者|共犯|真凶/.test(l.text)));
      assert(v.midnight.accusations.every(a => Object.keys(a).join() === 'correct'));
      assert(v.midnight.table.every(row => Object.keys(row).join() === 'playerId,weapons,clues'));
    }
    assert.equal(gameOvers, 9);
    t.diagnostic(packets.length + ' packets checked');
  });
