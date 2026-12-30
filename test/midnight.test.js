import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { GameManager } from '../server/gameEngine.js';
import { createGameServer } from '../server/index.js';
import { ALLOWED_PHRASES } from '../server/platform/constants.js';
import { weapons, clues, boards, associations, clueCategory, deal, drawBoards, midnightCatalog } from '../server/games/midnightTestimony/cards.js';
import { validateRoles } from '../server/games/midnightTestimony/roles.js';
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
  const mark = (i, optionIndex = 0) => act(h, 'mark_board', { boardId: s.boards[i].id, optionIndex });
  const truth = () => act(k, 'choose_truth', pair(row(k)));
  const discuss = () => { truth(); s.boards.forEach((_, i) => mark(i)); };
  return { timer, events, m, r, s, role, k, h, w, inv, row, full, view, act, mark, truth, discuss };
}

test('two unique 60-card decks and twelve distinct six-option boards with valid semantic hints', () => {
  for (const deck of [weapons, clues]) {
    assert.equal(deck.length, 60);
    assert.equal(new Set(deck.map(c => c.name)).size, 60);
    assert.equal(new Set(deck.map(c => c.id)).size, 60);
  }
  assert.equal(new Set(boards.map(b => b.id)).size, 12);
  assert.equal(boards.length, 12);
  assert(boards.every(b => b.options.length === 6 && new Set(b.options).size === 6));
  for (const weapon of weapons) for (const clue of clues) {
    const tags = associations(weapon.id, clue.id);
    assert(boards.every(b => Number.isInteger(tags[b.id]) && tags[b.id] >= 0 && tags[b.id] < 6));
  }
});

const roleNames = ['coroner','killer','witness','second_witness','accomplice','investigator'];
const roleTable = {
  4: [1,1,0,0,0,2], 5: [1,1,1,1,0,1], 6: [1,1,1,1,1,1], 7: [1,1,1,1,1,2],
  8: [1,1,1,1,1,3], 9: [1,1,1,1,1,4], 10: [1,1,1,1,1,5]
};

function common(v) {
  const { me, serverNow, midnight: { self, ...publicState }, ...shared } = v;
  return { ...shared, midnight: publicState };
}

function checkPrivate(v, expectedRole, killerId, answer, accompliceId) {
  const { self, reveal, table } = v.midnight;
  assert.equal(reveal, null);
  assert(!/"(?:truth|killerId|accompliceId|clueCategory|roleText|nextBoard|role|roles|selected|submittedAt|suspectId|weaponId|clueId|token|accused|passed|canAccuse|browserSession|removed)":/.test(JSON.stringify(common(v))));
  assert(v.players.every(p => p.handCount === 0));
  assert(table.every(t => [...t.weapons, ...t.clues].every(c => Object.keys(c).sort().join() === 'id,name')));
  if (!expectedRole) return assert.equal(self, null);
  const allowed = { role: expectedRole, accused: self.accused, passed: self.passed, canAccuse: self.canAccuse };
  if (['witness','coroner','killer','accomplice'].includes(expectedRole)) allowed.killerId = killerId;
  if (answer && ['coroner','killer','accomplice'].includes(expectedRole)) allowed.truth = answer;
  if (expectedRole === 'coroner' && v.phase === 'REVISE') {
    assert.equal(self.nextBoard.optionIndex, null);
    assert(!v.midnight.boards.some(b => b.id === self.nextBoard.id));
    allowed.nextBoard = self.nextBoard;
  }
  if (expectedRole === 'second_witness') {
    assert.match(self.roleText, /第二目击者/);
    allowed.roleText = self.roleText;
    if (table.length === 4) {
      assert.match(self.roleText, /类别/);
      if (answer) {
        assert([...v.midnight.boards,...v.midnight.boardHistory].some(b => b.name === self.clueCategory));
        allowed.clueCategory = self.clueCategory;
      }
    } else {
      assert.match(self.roleText, /共犯/);
      assert(accompliceId);
      allowed.accompliceId = accompliceId;
    }
    const raw = JSON.stringify(self);
    assert(!raw.includes(killerId) && !/weaponId|clueId|weaponIndex|slotIndex|optionIndex|truth|killerId/.test(raw));
    assert(!table.some(t => [...t.weapons, ...t.clues].some(c => raw.includes(c.name))));
  }
  assert.deepEqual(self, allowed);
}

for (const [size, counts] of Object.entries(roleTable)) {
  const count = Number(size);
  test(size + ' seats: exact unique roles, no duplicate cards, every private view and priority', () => {
    for (let humans = 1; humans <= count; humans++) {
      const { role, s, r, h, k, truth, full, timer } = setup(count, humans);
      assert(!h.isBot);
      assert.equal(k.isBot, humans < 2);
      assert.deepEqual(roleNames.map(name => role(name).length), counts);
      assert.equal(s.roles.size,count);
      assert.deepEqual(new Set(s.roles.keys()),new Set(r.players.map(p => p.id)));
      assert.equal([...s.roles.values()].length,count);
      let spare = Math.max(0, humans - 2);
      for (const name of ['witness','accomplice','second_witness']) {
        const [p] = role(name);
        if (p) { assert.equal(!p.isBot, spare > 0); spare--; }
      }
      assert.deepEqual(s.table.map(t => t.playerId), r.players.filter(p => p !== h).map(p => p.id));
      for (const kind of ['weapons', 'clues']) {
        assert(s.table.every(t => t[kind].length === 4));
        assert.equal(new Set(s.table.flatMap(t => t[kind].map(c => c.id))).size, 4 * (count - 1));
      }
      assert.equal(s.boards.length,6);
      assert.equal(s.boards[0].id,'cause');
      assert.equal(new Set(s.boards.map(b => b.id)).size,6);
      const audit = () => {
        for (const p of r.players) {
          checkPrivate(full(p),s.roles.get(p.id),k.id,s.truth,role('accomplice')[0]?.id);
          assert.deepEqual(common(full(p)),common(full(h)));
        }
      };
      audit();
      if (k.isBot) timer.tick(100);
      else truth();
      assert(s.truth);
      audit();
    }
  });
}

test('role plan rejects missing, duplicate, wrong or overlapping seats before the lobby is mutated', () => {
  const players = [1,2,3,4].map(id => ({ id: String(id) }));
  const valid = [['1','coroner'],['2','killer'],['3','investigator'],['4','investigator']];
  assert.equal(validateRoles(players,valid).size,4);
  for (const invalid of [valid.slice(0,3), [...valid,['1','killer']], [...valid.slice(0,3),['3','investigator']],
    [...valid.slice(0,3),['4','killer']], [...valid.slice(0,3),['4','absent']], [...valid.slice(0,3),['5','investigator']]]) {
    assert.throws(() => validateRoles(players,invalid), /身份/);
  }
  const m = new GameManager();
  const { room } = m.createRoom('host','验收',gameType);
  for(let n=0;n<3;n++) m.addBot('host');
  m.updateSettings('host',{coronerId:room.players[2].id});
  room.players[3].id = room.players[1].id;
  assert.throws(() => m.startGame('host'), /身份/);
  assert.equal(room.status,'lobby');
  assert.equal(room.roundNumber,0);
  assert.equal(room.phase,'LOBBY');
  assert(!room.midnight);
});

test('five seats: the second witness gets only one stable category, including after replacement and reconnect', () => {
  const { role, r, view, k, row, act, timer, m } = setup(5);
  const [p] = role('second_witness');
  assert.equal(view(p).self.clueCategory,undefined);
  act(k,'choose_truth',pair(row(k),1,3));
  const known = view(p).self;
  assert(known.clueCategory);
  assert.deepEqual(Object.keys(known).sort(),['accused','canAccuse','clueCategory','passed','role','roleText']);
  m.handleDisconnect(p.socketId);
  const rejoined = m.joinRoom('again',r.code,p.nickname,p.token);
  assert(rejoined.reconnected);
  assert.deepEqual(view(p).self,known);
  timer.tick(90000+90000+60000);
  assert.equal(view(p).self.clueCategory,known.clueCategory);
  assert.equal(view(p).boardHistory.length,2);
});

test('five seats: every possible clue hint remains consistent with at least two other suspects', t => {
  let seed = 20261228;
  const rng = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0) / 4294967296;
  const seen = new Set(), categories = new Set();
  for (let n=0; n<100; n++) {
    const table = deal(['me','a','b','c'],rng);
    const active = drawBoards(rng).boards;
    const sources = new Map();
    for (const row of table.slice(1)) for (const card of row.clues) {
      seen.add(card.id);
      // Enumerate every slot in the weighted category pool (at most 6 x 3).
      for (let pick=0; pick<18; pick++) {
        const name = clueCategory(table,active,card.id,'me',()=>pick/18);
        assert(active.some(board=>board.name===name));
        categories.add(name);
        if (!sources.has(name)) sources.set(name,new Set());
        sources.get(name).add(row.playerId);
      }
    }
    for (const ids of sources.values()) assert(ids.size >= 2);
  }
  assert.equal(seen.size,60);
  assert.equal(categories.size,12);
  t.diagnostic('100 deals, 60 clues, 12 board categories, at least 2 plausible other seats');
});

test('taking over either witness or accomplice keeps exactly the assigned private fields through final settlement',()=>{
  for (const n of [5,6,10]) {
    const { r,s,timer,discuss,k,h,m,view,role,full }=setup(n,n,0);
    discuss();
    const deadline=s.deadlineAt;
    for (const name of ['witness','second_witness','accomplice','investigator']) {
      const [p]=role(name);
      if (!p) continue;
      const before=structuredClone(view(p).self);
      m.kickPlayer(h.socketId,p.id);
      assert.deepEqual(view(p).self,before);
      assert.equal(s.deadlineAt,deadline);
      checkPrivate(full(p),name,k.id,s.truth,s.accompliceId);
      for(const other of r.players) {
        checkPrivate(full(other),s.roles.get(other.id),k.id,s.truth,s.accompliceId);
        assert.deepEqual(common(full(other)),common(full(h)));
      }
    }
    timer.tick(300000);
    assert.equal(r.status,'finished');
    assert.equal(timer.jobs.size,0);
    assert.deepEqual(view(h).reveal.roles,Object.fromEntries(s.roles));
  }
});

test('public view independent of killer identity, chosen pair and submitting seat', () => {
  const { k, h, s, inv, r, m, full, row, act, discuss } = setup(8);
  const observer = m.joinRoom('watch', r.code, '观众').player;
  for (const p of r.players) checkPrivate(full(p), s.roles.get(p.id), k.id, null,s.accompliceId);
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
    checkPrivate(full(p), s.roles.get(p.id), k.id, s.truth,s.accompliceId);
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

test('all non-coroners can accuse once, self and coroner targets are invalid, all mistakes look alike', () => {
  const { act, k, inv, w, h, role, view, row, r, discuss } = setup(10);
  discuss();
  const accomplice = role('accomplice')[0], second = role('second_witness')[0];
  assert.throws(() => act(h, 'accuse', pair(row(k))));
  for (const p of [k, accomplice, w, second, ...inv]) {
    assert(view(p).self.canAccuse);
    assert.throws(() => act(p, 'accuse', pair(row(p))));
    assert.throws(() => act(p, 'accuse', { ...pair(row(w)), suspectId:h.id }));
    assert.equal(view(p).self.accused,false);
  }
  assert.throws(() => act(inv[0], 'accuse', { ...pair(row(k)), clueId: row(w).clues[0].id }));
  const actors = [k, accomplice, second, w, inv[0], inv[1]];
  for (const [i, p] of actors.entries()) {
    const guess = i === 0 ? pair(row(w)) : pair(row(k),1,i%3);
    act(p,'accuse',guess);
    assert.deepEqual(view(w).accusations[i],{correct:false});
    assert.throws(() => act(p,'accuse',guess));
    assert.equal(view(p).self.canAccuse,false);
    assert.equal(r.phase,'DISCUSS');
    assert.equal(view(p).submittedCount,i+1);
  }
  assert.deepEqual(r.logs.slice(-actors.length).map(l => l.text),Array(actors.length).fill('指控错误。'));
});

test('exhausting the investigation side ends play directly even when killer and accomplice both have badges', () => {
  const { r, k, inv, w, row, act, discuss, timer, role, s } = setup(6);
  discuss();
  for (const p of [...inv,w]) act(p,'accuse',pair(row(k),1));
  assert.equal(r.status,'playing');
  act(role('second_witness')[0],'accuse',pair(row(k),2));
  assert.equal(r.winnerTeam,'killers');
  assert.equal(s.reason,'exhausted');
  assert.equal(s.witnessGuess,null);
  assert(!s.used.has(k.id) && !s.used.has(role('accomplice')[0].id));
  assert.equal(timer.jobs.size,0);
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

const counterguesses = [5,6].flatMap(n =>
  ['witness','second_witness','investigator','timeout'].map(role => [n, role])
);
for (const [n,end] of [...counterguesses, [6,'accomplice']]) test(n+' seats, 30s counterguess: ' + end, () => {
  const { k, h, w, r, inv, act, row, discuss, view, timer, role, events } = setup(n);
  discuss();
  act(w,'accuse',pair(row(k)));
  assert.equal(r.phase,'WITNESS');
  assert.equal(view(inv[0]).reveal,null);
  assert.equal(view(inv[0]).deadlineAt - timer.now(),30000);
  assert.throws(() => act(inv[0],'guess_witness',{targetId:w.id}));
  assert.throws(() => act(k,'guess_witness',{targetId:k.id}));
  assert.throws(() => act(k,'guess_witness',{targetId:h.id}));
  assert.throws(() => act(k,'guess_witness',{targetId:[w.id,inv[0].id]}));
  timer.tick(29999);
  assert.equal(r.phase,'WITNESS');
  const guessedId = end === 'timeout' ? null : role(end)[0].id;
  if (end === 'timeout') timer.tick(1);
  else act(k,'guess_witness',{targetId:guessedId});
  const found = end === 'witness';
  assert.equal(r.winnerTeam, found ? 'killers':'investigators');
  assert.equal(view(w).reveal.roles[w.id],'witness');
  assert.equal(view(w).reveal.killerId,k.id);
  assert.equal(view(w).reveal.reason,found ? 'witness_found':'witness_missed');
  assert.equal(view(w).reveal.witnessGuess,guessedId);
  if (guessedId) assert.equal(view(w).reveal.roles[guessedId],end);
  assert.throws(() => act(k,'guess_witness',{targetId:w.id}));
  assert.equal(view(k).reveal.witnessGuess,guessedId);
  assert.equal(events.filter(e=>e.name==='game_over').length,1);
  assert.equal(timer.jobs.size,0);
});

test('coroner cannot send phrases, emotes, free text, skip revisions or select a case', () => {
  const { act,h,k,events,discuss,m,timer } = setup(5);
  discuss();
  for (const action of ['discuss','chat','send_chat','chat_message','accuse','choose_truth','guess_witness']) {
    assert.throws(() => act(h,action,{phraseIndex:1,text:'禁止发送'}), /只能放置/);
  }
  for(const msg of [ALLOWED_PHRASES[0],'😂','禁止发送']) assert.throws(() => m.sendEmote(h.socketId,msg));
  assert.equal(events.length,0);
  act(k,'discuss',{phraseIndex:1});
  assert.equal(events.length,1);
  timer.tick(90000);
  assert.throws(() => act(h,'finish_revision'));
});

test('board replacement preserves old markers, new identities, history and order; late turn is rejected', () => {
  const { r,s,timer,mark,truth,act,inv,k,row,h,view,m } = setup(5);
  truth();
  assert.throws(() => mark(1));
  assert.throws(() => mark(0,6));
  s.boards.forEach((_,i) => mark(i,i));
  const initial = structuredClone(s.boards);
  const old = s.turnId;
  timer.tick(90000);
  assert.equal(s.limit,2);
  assert.equal(view(inv[0]).self.nextBoard,undefined);
  const next = view(h).self.nextBoard;
  assert.throws(() => mark(0,3), /死因/);
  assert.throws(() => act(h,'mark_board',{boardId:initial[1].id,optionIndex:0,replacementId:'stale'}));
  const fresh = () => view(h).self.nextBoard;
  act(h,'mark_board',{boardId:initial[1].id,optionIndex:1,replacementId:next.id});
  assert.equal(view(h).boards[1].id,next.id);
  assert.notEqual(fresh().id,next.id);
  assert.throws(() => mark(1,2));
  assert.throws(() => act(h,'mark_board',{boardId:initial[1].id,optionIndex:2}));
  assert.deepEqual(view(inv[0]).boardHistory[0], {
    ...initial[1], slotIndex:1, replacedInRound:2, replacementId:next.id
  });
  m.handleDisconnect(h.socketId);
  m.joinRoom('again',r.code,h.nickname,h.token);
  assert.equal(view(h).boardHistory.length,1);
  mark(2,3);
  assert.equal(r.phase,'DISCUSS');
  assert.throws(() => mark(3,2));
  assert.throws(() => act(inv[0],'accuse',{...pair(row(k)),turnId:old}));
  timer.tick(90000);
  assert.equal(s.limit,1);
  mark(1,4);
  assert.equal(s.round,3);
  assert.equal(r.phase,'DISCUSS');
  const v=view(inv[0]);
  assert.deepEqual(v.boards[0],initial[0]);
  assert.deepEqual(v.boardHistory.map(b => b.optionIndex),[1,2,1]);
  assert.deepEqual(v.boardHistory.map(b => b.replacedInRound),[2,2,3]);
  assert.equal(new Set([...v.boards,...v.boardHistory].map(b => b.id)).size,9);
  assert.equal(v.boardHistory[2].id,next.id);
});

test('60s truth, 90s initial hints, two 60s revisions and 60s final all auto-complete exactly once', () => {
  const { r,s,view,h,events,timer,mark }=setup(5);
  timer.tick(59999);
  assert.equal(s.truth,null);
  timer.tick(1);
  assert.equal(r.phase,'HINT');
  assert.equal(view(h).deadlineAt,timer.now()+90000);
  const best = associations(s.truth.weaponId,s.truth.clueId);
  const manual=(best.cause+1)%6;
  mark(0,manual);
  timer.tick(89999);
  assert.equal(r.phase,'HINT');
  timer.tick(1);
  assert.equal(s.boards[0].optionIndex,manual);
  for(const n of [2,3]) {
    assert.equal(r.phase,'DISCUSS');
    timer.tick(90000);
    assert.equal(r.phase,'REVISE');
    assert.equal(s.limit,4-n);
    timer.tick(59999);
    assert.equal(r.phase,'REVISE');
    timer.tick(1);
    assert.equal(r.phase,'DISCUSS');
    assert.equal(s.history.length,n);
    assert(s.boards.slice(1).every(b => b.optionIndex === best[b.id]));
  }
  timer.tick(90000);
  assert.equal(r.phase,'FINAL_ACCUSE');
  assert.equal(view(h).deadlineAt,timer.now()+60000);
  timer.tick(59999);
  assert.equal(r.status,'playing');
  timer.tick(1);
  assert.equal(s.passed.size,4);
  assert.equal(r.winnerTeam,'killers');
  assert.equal(s.reason,'time_up');
  assert.equal(timer.jobs.size,0);
  assert.equal(events.filter(e => e.name === 'game_over').length,1);
});

test('disconnect grace fills at 60s, rejoin cancels grace but never extends the 90s hint deadline', () => {
  for (const reconnect of [false,true]) {
    const { m,r,s,h,view,timer,truth,mark } = setup(6);
    truth();
    mark(0,3);
    const due = view(h).deadlineAt, token = h.token;
    m.handleDisconnect(h.socketId);
    timer.tick(59999);
    assert.equal(r.phase,'HINT');
    if (reconnect) {
      assert.throws(() => m.joinRoom('fake',r.code,h.nickname));
      m.joinRoom('new',r.code,h.nickname,token);
      assert.equal(view(h).deadlineAt,due);
      timer.tick(30000);
      assert.equal(r.phase,'HINT');
    }
    timer.tick(1);
    assert.equal(r.phase,'DISCUSS');
    assert.equal(s.boards[0].optionIndex,3);
    assert(s.boards.every(b => b.optionIndex !== null));
    if (!reconnect) {
      timer.tick(90000);
      assert.equal(r.phase,'DISCUSS');
      assert.equal(view(h).boardHistory.length,2);
      m.joinRoom('return',r.code,h.nickname,token);
      assert.equal(view(h).round,2);
    }
  }
});

test('final accusations can be passed or solved, unused criminal badges cannot delay exhaustion', () => {
  for(const solve of [false,true]) {
    const { timer,r,s,inv,act,k,row,discuss,view }=setup(4);
    discuss();
    assert.throws(() => act(inv[0],'pass_accusation'));
    timer.tick(90000*3+60000*2);
    assert.equal(r.phase,'FINAL_ACCUSE');
    act(inv[0],'pass_accusation');
    assert(view(inv[0]).self.passed && !view(inv[0]).self.canAccuse);
    assert.throws(() => act(inv[0],'accuse',pair(row(k))));
    assert.throws(() => act(inv[0],'pass_accusation'));
    if (solve) act(inv[1],'accuse',pair(row(k)));
    else act(inv[1],'pass_accusation');
    assert.equal(s.reason,solve?'solved':'exhausted');
    assert.equal(timer.jobs.size,0);
  }
});

test('bot coroner matches the truth, first two discussions wait for humans and bot reasoning uses JSON alone', () => {
  const { truth,s,r,timer,inv,full } = setup(6,5,5);
  truth();
  timer.tick(200);
  assert.equal(r.phase,'DISCUSS');
  const best = associations(s.truth.weaponId,s.truth.clueId);
  assert(s.boards.every(b => b.optionIndex === best[b.id]));
  const payload=JSON.parse(JSON.stringify(full(inv[0])));
  assert.equal(botAction(payload,() => 0.5),null);
  payload.midnight.round=2;
  assert.equal(botAction(payload,() => 0.5),null);
  payload.midnight.round=3;
  const accusation=botAction(payload,() => 0.5);
  assert.equal(accusation.action,'accuse');
  assert.notEqual(accusation.suspectId,inv[0].id);
  payload.phase='FINAL_ACCUSE';
  assert.equal(botAction(payload,() => 0.5).action,'accuse');
});

test('bot investigators wait until round three unless only bots still have badges', () => {
  const { r,s,timer,discuss,role }=setup(4,2,0);
  discuss();
  timer.tick(2*(30000+60000));
  assert.equal(s.round,3);
  assert.equal(s.used.size,0);
  timer.tick(30000);
  assert.equal(r.status,'finished');
  assert(role('investigator').every(p => p.isBot));
  assert(s.used.size>0);
  const solo=setup(6,1);
  assert(solo.k.isBot && !solo.h.isBot);
  solo.timer.tick(100);
  assert(solo.s.truth);
  solo.s.boards.forEach((_,i)=>solo.mark(i));
  solo.timer.tick(1000);
  assert.equal(solo.s.round,1);
  assert.equal(solo.r.status,'finished');
});

test('kicked killer chooses truth and guesses on the original clock, with no private broadcast or named combination', () => {
  const { m,r,s,k,h,full,view,inv,row,act,mark,events,timer }=setup(7,7,0);
  const socketId=k.socketId, token=k.token, due=s.deadlineAt;
  m.kickPlayer(h.socketId,k.id);
  assert(k.isBot);
  assert.equal(s.deadlineAt,due);
  assert.throws(() => m.dispatchGameAction(socketId,'choose_truth',{...pair(row(k)),turnId:s.turnId}));
  assert.throws(() => m.joinRoom('new',r.code,k.nickname,token));
  assert.equal(r.logs.at(-1).text,k.nickname+'已被房主移出');
  timer.tick(100);
  assert.equal(r.phase,'HINT');
  assert(s.truth);
  s.boards.forEach((_,i)=>mark(i));
  timer.tick(11000);
  const emote=events.find(e=>e.name==='player_emote'&&e.data.playerId===k.id);
  assert(emote && view(h).phrases.includes(emote.data.emoji));
  assert(![...weapons,...clues].some(c=>emote.data.emoji.includes(c.name)));
  checkPrivate(full(inv[0]),'investigator',k.id,s.truth,s.accompliceId);
  act(inv[0],'accuse',{...s.truth,suspectId:k.id});
  assert.equal(r.phase,'WITNESS');
  assert.equal(view(inv[0]).reveal,null);
  timer.tick(100);
  assert.equal(r.status,'finished');
  assert(view(inv[0]).reveal.witnessGuess);
  assert.equal(view(inv[0]).reveal.roles[k.id],'killer');
  assert.equal(timer.jobs.size,0);
});

test('kicked coroner keeps manual hints, completes the remaining boards and revisions, then releases their seat', () => {
  const { m,s,k,r,h,timer,truth,mark,view }=setup(6,6,1);
  truth();
  mark(0,4);
  const answer=structuredClone(s.truth);
  m.kickPlayer('s0',h.id);
  timer.tick(200);
  assert.equal(r.phase,'DISCUSS');
  assert.deepEqual(s.truth,answer);
  assert.equal(s.boards[0].optionIndex,4);
  const best=associations(answer.weaponId,answer.clueId);
  assert(s.boards.slice(1).every(b=>b.optionIndex===best[b.id]));
  timer.tick(91000);
  assert.equal(r.phase,'FINAL_ACCUSE');
  assert.equal(view(k).boardHistory.length,3);
  timer.tick(60000);
  assert.equal(r.status,'finished');
  assert.equal(timer.jobs.size,0);
  m.startGame('s0',{isRematch:true});
  assert(!r.players.some(p=>p.id===h.id));
  assert.equal(r.midnight.roles.size,5);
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

for (const [count, guessRole] of [...counterguesses.filter(([,role]) => role !== 'timeout'), [8,'witness'], [8,'investigator']])
  test('Socket.IO ' + count + ' players + spectator packet privacy, rejoin, counterguess ' + guessRole,
  { timeout: 15000 }, async t => {
    const flip = guessRole === 'witness';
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
    for (let i = 1; i < count; i++) await join('零点' + i);
    assert.deepEqual(await host.send('start_game'), { ok: true });
    await waitFor(() => peers.every(p => p.state?.phase === 'TRUTH'));
    const roles = new Map(peers.map(p => [p.state.me.id, p.state.midnight.self.role]));
    const find = role => peers.find(p => p.state?.midnight?.self?.role === role);
    const k = find('killer'), h = find('coroner'), inv = find('investigator');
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
    for (const b of h.state.midnight.boards) await move(h, 'mark_board', { boardId: b.id, optionIndex: 2 });
    await waitFor(() => inv.state.phase === 'DISCUSS');
    assert.equal((await h.send('send_emote', { emoji: ALLOWED_PHRASES[0] })).ok, false);
    for (const name of ['send_chat','chat_message','chat','game_action']) {
      const denial=await h.send(name,{action:'discuss',phraseIndex:0,text:'禁言探针',turnId:h.state.midnight.turnId});
      assert.equal(denial.ok,false);
    }
    await move(inv, 'accuse', guess);
    await waitFor(() => restored.state.phase === 'WITNESS' && bystander.state.phase === 'WITNESS');
    await move(restored, 'guess_witness', { targetId: find(guessRole).session.playerId });
    await waitFor(() => peers.filter(p => p.socket.connected && p.session.ok).every(p => p.state.status === 'finished'));
    const winnerTeam = flip ? 'killers' : 'investigators';
    assert.equal(bystander.state.winnerTeam, winnerTeam);
    assert.deepEqual(bystander.state.midnight.reveal.truth, truth);
    for (const peer of peers.filter(p => p.socket.connected && p.session.ok)) {
      const { reveal } = peer.state.midnight;
      assert.equal(peer.state.winnerTeam, winnerTeam);
      assert.equal(reveal.reason, flip ? 'witness_found' : 'witness_missed');
      assert.equal(reveal.witnessGuess, find(guessRole).session.playerId);
      assert.equal(reveal.roles[reveal.witnessGuess], guessRole);
    }
    let gameOvers = 0;
    for (const { name, v } of packets) {
      if (name === 'game_over') {
        gameOvers++;
        assert.deepEqual(v, { winnerId: null, winnerTeam, reason: flip ? 'witness_found' : 'witness_missed' });
        continue;
      }
      assert.equal(name, 'room_state');
      if (v.status !== 'playing') continue;
      checkPrivate(v, roles.get(v.me.id), kId, v.phase === 'TRUTH' ? null : truth, [...roles.keys()].find(id=>roles.get(id)==='accomplice'));
      assert(v.logs.every(l => !/提交|选定|选择|凶手|目击者|共犯|真凶/.test(l.text)));
      assert(v.midnight.accusations.every(a => Object.keys(a).join() === 'correct'));
      assert(v.midnight.table.every(row => Object.keys(row).join() === 'playerId,weapons,clues'));
    }
    assert.equal(gameOvers, count + 1);
    t.diagnostic(packets.length + ' packets checked');
  });

test('all 120 weapon & clue forensic dossiers are complete, unique, spoiler-free, and served via /api/midnight', async t => {
  assert.equal(weapons.length, 60);
  assert.equal(clues.length, 60);
  assert.equal(midnightCatalog.scenes.length, 6);
  const forbiddenSpoiler = /真相|正确答案|真实凶器|真实线索|凶手选了|凶手选择|就是这件|就是这条/;

  const weaponAppearances = new Set();
  for (const w of weapons) {
    assert(w.detail, `missing detail for ${w.id}`);
    for (const field of ['appearance', 'wound', 'method', 'traces']) {
      assert.equal(typeof w.detail[field], 'string', `weapon ${w.id} missing ${field}`);
      assert(w.detail[field].trim().length >= 10, `weapon ${w.id} ${field} too short`);
      assert(!forbiddenSpoiler.test(w.detail[field]), `weapon ${w.id} ${field} leaks answer`);
    }
    weaponAppearances.add(w.detail.appearance);
  }
  assert.equal(weaponAppearances.size, 60, 'each weapon should have a unique appearance description');

  const clueStates = new Set();
  for (const c of clues) {
    assert(c.detail, `missing detail for ${c.id}`);
    for (const field of ['sceneState', 'proves', 'cannotProve']) {
      assert.equal(typeof c.detail[field], 'string', `clue ${c.id} missing ${field}`);
      assert(c.detail[field].trim().length >= 10, `clue ${c.id} ${field} too short`);
      assert(!forbiddenSpoiler.test(c.detail[field]), `clue ${c.id} ${field} leaks answer`);
    }
    clueStates.add(c.detail.sceneState);
  }
  assert.equal(clueStates.size, 60, 'each clue should have a unique sceneState description');

  const server = createGameServer();
  server.httpServer.listen(0, '127.0.0.1');
  await once(server.httpServer, 'listening');
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.httpServer.address().port;
  const res = await fetch(url + '/api/midnight');
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.weapons.length, 60);
  assert.equal(data.clues.length, 60);
  assert.equal(data.boards.length, 12);
  assert.equal(data.scenes.length, 6);
  assert.equal(data.weapons[0].detail.appearance, weapons[0].detail.appearance);
  assert.equal(data.clues[0].detail.sceneState, clues[0].detail.sceneState);
});

test('coroner card pointing synchronizes weapons & clues to all seats and logs without privacy leaks', () => {
  const { h, k, inv, r, s, m, act, view, full, row, discuss, timer } = setup(6);
  const observer = m.joinRoom('obs_ptr', r.code, '旁观者').player;
  const targetRow = row(k);
  const weaponCard = targetRow.weapons[0];
  const clueCard = targetRow.clues[1];

  // Cannot point during TRUTH phase
  assert.throws(() => act(h, 'point_card', { cardId: weaponCard.id }), /当前阶段/);
  discuss();

  // Non-coroner cannot point
  assert.throws(() => act(inv[0], 'point_card', { cardId: weaponCard.id }), /仅验尸官/);
  // Invalid card rejected
  assert.throws(() => act(h, 'point_card', { cardId: 'w999' }), /有效/);

  // Coroner points 1 weapon and 1 clue in Round 1
  act(h, 'point_card', { cardId: weaponCard.id });
  assert.throws(() => act(h, 'point_card', { cardId: weaponCard.id }), /已指向过/);
  act(h, 'point_card', { cardId: clueCard.id });
  // Per-round limit of 2 enforced
  assert.throws(() => act(h, 'point_card', { cardId: targetRow.clues[2].id }), /最多放置/);

  // Synchronized identically across coroner, players, and spectator + privacy check passes
  for (const p of [...r.players, observer]) {
    const ptrs = view(p).pointers;
    assert.equal(ptrs.length, 2);
    assert.deepEqual(ptrs.map(x => [x.round, x.cardId, x.cardKind, x.cardName]), [
      [1, weaponCard.id, 'weapon', weaponCard.name],
      [1, clueCard.id, 'clue', clueCard.name]
    ]);
    assert.deepEqual(common(full(p)), common(full(h)));
    if (p !== observer) checkPrivate(full(p), s.roles.get(p.id), k.id, s.truth, s.accompliceId);
  }

  // Public log records both weapon & clue pointers cleanly without leaking secret roles
  const lastTwoLogs = r.logs.slice(-2).map(l => l.text);
  assert.match(lastTwoLogs[0], new RegExp(`第 1 轮勘验指向.*凶器·${weaponCard.name}`));
  assert.match(lastTwoLogs[1], new RegExp(`第 1 轮勘验指向.*线索·${clueCard.name}`));
  assert(lastTwoLogs.every(text => !/提交|选定|选择|凶手|目击者|共犯|真凶/.test(text)));

  // Round 2 opens a fresh pointing budget and reconnect preserves prior pointers
  timer.tick(90000); // enter REVISE for round 2
  assert.equal(s.round, 2);
  const r2Clue = row(inv[0]).clues[0];
  act(h, 'point_card', { cardId: r2Clue.id });
  assert.equal(view(inv[0]).pointers.length, 3);
  assert.equal(view(inv[0]).pointers[2].round, 2);

  m.handleDisconnect(inv[0].socketId);
  const rejoined = m.joinRoom('inv_re', r.code, inv[0].nickname, inv[0].token);
  assert(rejoined.reconnected);
  assert.equal(view(inv[0]).pointers.length, 3);
});

test('private card marks stay strictly isolated per player, never leak to public state or logs, and survive reconnect', () => {
  const { h, k, inv, w, r, s, m, act, view, full, row, discuss } = setup(6);
  const observer = m.joinRoom('obs_mark', r.code, '旁观').player;
  discuss();

  const wCard = row(k).weapons[0];
  const cCard = row(k).clues[0];
  const otherCard = row(w).clues[1];
  const logsBefore = JSON.stringify(r.logs);

  // Coroner and spectator cannot place private marks; invalid mark/card rejected
  assert.throws(() => act(h, 'mark_card', { cardId: wCard.id, mark: 'suspect' }), /只能放置/);
  assert.throws(() => act(observer, 'mark_card', { cardId: wCard.id, mark: 'suspect' }));
  assert.throws(() => act(inv[0], 'mark_card', { cardId: wCard.id, mark: 'invalid' }), /无效/);
  assert.throws(() => act(inv[0], 'mark_card', { cardId: 'missing', mark: 'suspect' }), /有效/);

  // Investigator marks suspect/clear/pending; Witness marks a different card
  act(inv[0], 'mark_card', { cardId: wCard.id, mark: 'suspect' });
  act(inv[0], 'mark_card', { cardId: cCard.id, mark: 'clear' });
  act(inv[0], 'mark_card', { cardId: otherCard.id, mark: 'pending' });
  act(w, 'mark_card', { cardId: cCard.id, mark: 'suspect' });

  // Strict per-player isolation
  assert.deepEqual(view(inv[0]).self.privateMarks, {
    [wCard.id]: 'suspect',
    [cCard.id]: 'clear',
    [otherCard.id]: 'pending'
  });
  assert.deepEqual(view(w).self.privateMarks, { [cCard.id]: 'suspect' });
  assert.equal(view(k).self.privateMarks, undefined);
  assert.equal(view(h).self.privateMarks, undefined);
  assert.equal(view(observer).self, null);

  // Public state and room logs are 100% unchanged and identical for every viewer
  assert.equal(JSON.stringify(r.logs), logsBefore);
  for (const p of [...r.players, observer]) {
    assert.deepEqual(common(full(p)), common(full(h)));
    assert(!JSON.stringify(common(full(p))).includes('privateMarks'));
  }

  // Reconnect preserves inv[0]'s private marks
  m.handleDisconnect(inv[0].socketId);
  m.joinRoom('inv_back', r.code, inv[0].nickname, inv[0].token);
  assert.deepEqual(view(inv[0]).self.privateMarks, {
    [wCard.id]: 'suspect',
    [cCard.id]: 'clear',
    [otherCard.id]: 'pending'
  });

  // Clearing marks removes them cleanly
  act(inv[0], 'mark_card', { cardId: wCard.id, mark: null });
  act(inv[0], 'mark_card', { cardId: cCard.id, mark: 'none' });
  act(inv[0], 'mark_card', { cardId: otherCard.id, mark: '' });
  assert.equal(view(inv[0]).self.privateMarks, undefined);
});

test('5-player verdict: guessing witness wins for killers, guessing second_witness loses while keeping 5p role table intact', () => {
  for (const targetRole of ['witness', 'second_witness']) {
    const { k, w, r, role, act, row, discuss, view } = setup(5);
    // 5-player role distribution remains unchanged: 1 coroner, 1 killer, 1 witness, 1 second_witness, 1 investigator
    assert.equal(role('coroner').length, 1);
    assert.equal(role('killer').length, 1);
    assert.equal(role('witness').length, 1);
    assert.equal(role('second_witness').length, 1);
    assert.equal(role('investigator').length, 1);
    assert.equal(role('accomplice').length, 0);

    discuss();
    // Second witness in 5p still receives only clueCategory
    const [sw] = role('second_witness');
    assert(view(sw).self.clueCategory);
    assert.equal(view(sw).self.killerId, undefined);

    act(w, 'accuse', pair(row(k)));
    assert.equal(r.phase, 'WITNESS');
    const [target] = role(targetRole);
    act(k, 'guess_witness', { targetId: target.id });

    if (targetRole === 'witness') {
      assert.equal(r.winnerTeam, 'killers');
      assert.equal(view(w).reveal.reason, 'witness_found');
    } else {
      assert.equal(r.winnerTeam, 'investigators');
      assert.equal(view(w).reveal.reason, 'witness_missed');
    }
  }
});
