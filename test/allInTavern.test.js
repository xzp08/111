import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { io } from 'socket.io-client';
import { GameManager } from '../server/gameEngine.js';
import { createGameServer } from '../server/index.js';
import {
  FATES, NOTICE, TRICKS, newDeck, payout, rankings, resetSeat, settle
} from '../server/games/allInTavern/rules.js';
import { botBet, botChoice, nextOdds } from '../server/games/allInTavern/bots.js';

const gameType = 'all_in_tavern';
const seeded = seed => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const fate = id => FATES.find(f => f.id === id);
const black = value => ({ value, color: 'black' });
const red = value => ({ value, color: 'red' });
const tricks = (...types) => types.map(type => ({ id: type, type, name: TRICKS[type] }));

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
    assert(ms >= 0);
    const end = this.time + ms;
    for (let guard = 0; guard < 1000; guard++) {
      const job = [...this.jobs].sort((a, b) => a.at - b.at)[0];
      if (!job || job.at > end) { this.time = end; return; }
      this.jobs.delete(job);
      this.time = job.at;
      job.fn();
    }
    assert.fail('clock did not settle');
  }
}

function setup(n = 2, { humans = n, seed = 77, botStyle = 'mixed' } = {}) {
  const clock = new Clock();
  const events = [], privateEvents = [];
  const m = new GameManager({
    tavernClock: clock, rng: seeded(seed),
    onRoomEvent: (_, name, data) => events.push({ name, data }),
    onPrivateEvent: (id, name, data) => privateEvents.push({ id, name, data })
  });
  const { room } = m.createRoom('s0', '甲', gameType);
  for (let i = 1; i < n; i++) {
    if (i >= humans) m.addBot('s0');
    else m.joinRoom('s' + i, room.code, '客人' + i);
  }
  m.updateSettings('s0', { botStyle });
  m.startGame('s0');
  const s = room.tavern;
  const id = i => room.players[i].id;
  const full = i => m.getViewForPlayer(room, id(i));
  const view = i => full(i).tavern;
  const act = (i, action, args = {}) => m.dispatchGameAction(room.players[i].socketId, action, { turnId: s.turnId, ...args });
  const bet = (i, amount) => act(i, 'bet', { amount });
  const choose = (i, choice) => act(i, 'decide', { choice });
  const use = (i, cardId, targetId) => act(i, 'use_trick', { cardId, targetId });
  const advance = () => {
    const turn = s.turnId;
    // A bot can close the phase early. Never skip the next human decision.
    while (room.status === 'playing' && s.turnId === turn) {
      assert(clock.jobs.size);
      clock.tick(Math.min(...[...clock.jobs].map(job => job.at)) - clock.now());
    }
  };
  const until = phase => {
    for (let i = 0; i < 30 && room.phase !== phase && room.status === 'playing'; i++) advance();
    assert.equal(room.phase, phase);
  };
  const deal = (values, event = 'calm') => {
    s.deck = values.map(c => typeof c === 'number' ? black(c) : c);
    s.event = fate(event);
  };
  return { clock, events, privateEvents, m, room, s, seats: s.seats, id, full, view, act, bet, choose, use, advance, until, deal };
}

test('catalog, player limits, settings and 40 card deck with exactly two red per value', () => {
  const m = new GameManager();
  const game = m.registry.listPublicGames().find(g => g.id === gameType);
  assert.equal(game.name, '全押酒馆');
  assert.equal(game.minPlayers, 2);
  assert.equal(game.maxPlayers, 8);
  assert(game.supportsBots && !game.supportsDebug && game.rulesHtml.includes(NOTICE));
  m.createRoom('h', '掌柜', gameType);
  assert.throws(() => m.startGame('h'));
  assert.throws(() => m.updateSettings('h', { botStyle: 'rigged' }));
  for (let i = 0; i < 7; i++) m.addBot('h');
  assert.throws(() => m.addBot('h'));
  const deck = newDeck(seeded(123));
  assert.equal(deck.length, 40);
  for (let value = 1; value <= 10; value++) {
    for (const color of ['red', 'black']) assert.equal(deck.filter(c => c.value === value && c.color === color).length, 2);
  }
  const { view, s } = setup(8);
  assert.equal(s.deck.length, 40);
  for (let i = 0; i < 8; i++) {
    assert.equal(view(i).self.chips, 100);
    assert.equal(view(i).self.debt, 0);
    assert.equal(view(i).self.tricks.length, 2);
    assert.equal(view(i).notice, '虚拟筹码，仅供娱乐');
  }
});

test('integer total return table, double, comeback and insurance stacking', () => {
  const totals = [2, 15, 16, 17, 18, 19, 20, 21, 22];
  assert.deepEqual(totals.map(n => payout(10, n, 'calm')), [6,6,6,13,16,20,30,50,0]);
  assert.deepEqual(totals.map(n => payout(10, n, 'double')), [6,6,6,16,22,30,50,90,0]);
  assert.deepEqual(totals.map(n => payout(10, n, 'comeback', true)), [6,6,6,23,26,30,40,60,0]);
  assert.deepEqual(totals.map(n => payout(10, n, 'comeback', false)), [6,6,6,13,16,20,30,50,0]);
  assert.equal(payout(7, 17, 'calm'), 9);
  assert.equal(payout(7, 18, 'double'), 15);
  assert.equal(payout(13, 17, 'double'), 20); // floor(13 × 1.6), not 13 + 2 × floor(13 × 0.3)
  assert.equal(payout(20, 21, 'double'), 180);
  assert.equal(payout(14, 16, 'double'), 8);
  assert.equal(payout(14, 16, 'comeback', true), 8);
  assert.equal(payout(10, 19, 'comeback', true), 30);
  assert.equal(payout(10, 19, 'comeback', false), 20);
  assert.equal(payout(10, 22, 'comeback', true), 0);
  assert.equal(payout(11, 22, 'insurance'), 5);
  assert.equal(payout(11, 22, 'insurance', false, true), 8);
  assert.equal(payout(11, null, 'calm', false, true), 5);
});

test('opening draw is two separate flips, 21 automatically pays only remaining players', () => {
  const { deal, bet, advance, choose, view, room, seats } = setup();
  deal([8, 9, 4]);
  bet(0, 10); bet(1, 20);
  assert.equal(room.phase, 'BET_REVEAL');
  assert.equal(view(0).cards.length, 0);
  advance();
  assert.equal(room.phase, 'DRAW');
  assert.equal(view(0).total, 8);
  assert.throws(() => choose(0, 'stop'));
  advance();
  assert.equal(view(0).total, 17);
  advance();
  assert.equal(room.phase, 'DECIDE');
  choose(1, 'continue'); choose(0, 'stop');
  assert.equal(room.phase, 'CHOICE_REVEAL');
  assert.deepEqual(view(1).reveals[0].choices.map(c => c.choice), ['stop','continue']);
  advance();
  assert.equal(view(0).total, 21);
  assert.equal(seats[1].stopAt, 21);
  advance();
  assert.equal(room.phase, 'BREAK');
  assert.deepEqual(seats.map(p => p.chips), [103,180]);
  assert.equal(view(1).reveals.length, 1);
});

test('red cards pay immediately and only while active, including a bust, with no duplicate credit', () => {
  const { bet, choose, deal, until, seats, s } = setup();
  deal([red(10), 6, red(7)], 'red');
  bet(0, 20); bet(1, 20);
  until('DECIDE');
  assert.deepEqual(seats.map(p => p.chips), [85,85]);
  choose(0, 'stop'); choose(1, 'continue');
  until('BREAK');
  assert.deepEqual(seats.map(p => p.chips), [97,90]);
  assert.deepEqual(s.results.map(r => r.profit), [-3,-10]);
  assert.deepEqual(seats.map(p => p.status), ['stopped','bust']);
});

test('all-in bust, private loan, one free interest round, repayment and later interest', () => {
  const { deal, bet, until, act, choose, s, seats, view, advance, privateEvents } = setup();
  deal([10,10,2]);
  bet(0,'all'); bet(1,20);
  until('DECIDE');
  choose(0,'continue'); choose(1,'stop');
  until('BREAK');
  assert.equal(seats[0].chips, 0);
  advance();
  deal([10,9], 'credit');
  assert.throws(() => bet(0, 'all'));
  act(0, 'borrow');
  assert.equal(privateEvents.length, 1);
  assert.equal(view(0).self.chips, 50);
  assert.equal(view(0).self.debt, 60);
  assert.equal(view(1).seats[0].chips, 0);
  assert.equal(view(1).seats[0].debt, 0);
  assert.throws(() => act(0, 'borrow'));
  bet(0, 10); bet(1, 10);
  assert.equal(view(1).seats[0].borrowed, true);
  until('BREAK');
  assert.equal(seats[0].chips, 60);
  assert.equal(seats[0].debt, 60);
  assert.equal(s.results[0].interest, 0);
  for (const amount of [0, 1.5, -2, '5', 61]) assert.throws(() => act(0, 'repay', { amount }));
  act(0, 'repay', { amount: 15 });
  assert.equal(seats[0].debt, 45);
  assert.equal(seats[0].chips, 45);
  advance();
  deal([7,7], 'credit');
  assert.throws(() => act(0, 'repay', { amount: 5 }));
  until('BREAK');
  assert.equal(seats[0].debt, 50);
  assert.equal(s.results[0].interest, 5);
});

test('repeat loans are possible after a new shortage, +5 once per outstanding balance', () => {
  const { deal, seats, act, bet, choose, until, advance } = setup();
  seats[0].chips = 5;
  for (let round = 1; round <= 2; round++) {
    deal([10, 9, 4]);
    act(0, 'borrow');
    bet(0,'all'); bet(1,10);
    until('DECIDE');
    choose(0,'continue'); choose(1,'stop');
    until('BREAK');
    assert.equal(seats[0].chips, 0);
    assert.equal(seats[0].debt, 65 * round);
    advance();
  }
});

test('peek is private, swap invalidates peeks and exchanges a physical card anonymously', () => {
  const { s, room, seats, bet, deal, until, view, use, privateEvents } = setup();
  seats[0].tricks = tricks('peek', 'swap');
  seats[1].tricks = tricks('swap', 'peek');
  deal([3, 6, 9, 1]);
  bet(0,30); bet(1,10);
  until('DECIDE');
  const before = JSON.stringify(view(1));
  const logCount = room.logs.length;
  use(0, 'peek');
  assert.equal(privateEvents.length, 1);
  assert.equal(view(0).self.peek, 9);
  assert.equal(JSON.stringify(view(1)), before);
  assert.equal(room.logs.length, logCount);
  assert.throws(() => use(0, 'peek'));
  use(1, 'swap');
  assert.equal(view(0).self.peek, null);
  assert.equal(s.swapCount, 1);
  assert.deepEqual(s.deck.map(c => c.value), [1,9]);
  assert.equal(room.logs.at(-1).text, '有人换了牌');
  use(1, 'peek');
  assert.equal(view(1).self.peek, 1);
  until('BREAK');
  assert.equal(view(1).self.peek, null);
  assert.equal(view(1).self.tricks.length, 0);
  until('BET');
  assert.equal(view(1).self.tricks.length, 0);
  assert.equal(view(0).self.tricks.length, 1);
});

test('insurance stacks once and expires before the next round', () => {
  const { seats, bet, deal, until, use, choose, s, advance } = setup();
  seats[0].tricks = tricks('insurance');
  deal([10,9,6], 'insurance');
  bet(0,50); bet(1,50);
  until('DECIDE');
  use(0,'insurance');
  choose(0,'continue'); choose(1,'continue');
  until('BREAK');
  assert.deepEqual(s.results.map(r => r.payout), [37,25]);
  assert.deepEqual(seats.map(p => p.chips), [87,75]);
  advance();
  assert(!seats[0].insured);
});

test('follow copies most profitable natural stop, not highest points, even after bust', () => {
  const { bet, seats, deal, until, use, choose, s } = setup(3);
  seats[2].tricks = tricks('follow');
  deal([9,8,3,2]);
  bet(0,'all'); bet(1,10); bet(2,20);
  until('DECIDE');
  use(2,'follow');
  choose(0,'stop'); choose(1,'continue'); choose(2,'continue');
  until('DECIDE');
  choose(1,'stop'); choose(2,'continue');
  until('BREAK');
  assert.deepEqual(s.results.map(r => r.profit), [30,20,6]);
  assert.equal(seats[2].status,'bust');
  assert.equal(s.results[2].stopAt,null);
  assert.equal(s.results[2].paidAt,17);
  assert.equal(seats[2].chips,106);
});

test('follow does not recursively chain and never invents an absent stop', () => {
  const p = [1,2,3].map(playerId => ({ playerId, chips: 100, debt: 0 }));
  for (const seat of p) {
    resetSeat(seat);
    seat.bet = 10;
    seat.following = true;
  }
  const state = { seats:p, event:fate('calm'), comebackIds:[] };
  assert.deepEqual(settle(state).map(r => r.payout), [0,0,0]);
  p[0].stopAt = 20; p[1].stopAt = 18;
  assert.deepEqual(settle(state).map(r => r.paidAt), [20,20,20]);
});

test('pressure sees no unannounced stop, caps at available chips, cannot probe private status', () => {
  const { seats, id, bet, choose, until, use, view, deal, s } = setup(3);
  seats[0].tricks = tricks('pressure');
  seats[2].tricks = tricks('pressure');
  seats[1].chips = 14;
  deal([9,9]);
  bet(0,10); bet(1,10); bet(2,10);
  until('DECIDE');
  assert.throws(() => use(0,'pressure',id(0)));
  assert.throws(() => use(0,'pressure','missing'));
  choose(1,'stop');
  use(0,'pressure',id(1));
  assert.equal(view(2).seats[1].status,'active');
  assert.equal(view(2).seats[1].bet,14);
  assert.equal(view(2).seats[1].allIn,true);
  assert.deepEqual(view(2).pressures,[{targetId:id(1),amount:4}]);
  assert.throws(() => use(2,'pressure',id(1)));
  use(2,'pressure',id(0));
  assert.equal(seats[0].bet,20);
  until('BREAK');
  assert.equal(s.results[1].payout,22);
});

test('ghost bets are private, winners include tied leaders and badges do not affect rank', () => {
  const { seats, bet, act, until, choose, view, id, deal, s, advance } = setup(3);
  seats[2].chips = 0;
  bet(2, 'spectate');
  assert.equal(view(0).seats[2].status,'waiting');
  deal([9,10]);
  bet(1,10); bet(0,10);
  until('DECIDE');
  assert.equal(view(2).requiredCount,2);
  assert.throws(() => choose(2,'stop'));
  assert.throws(() => act(0,'ghost_bet',{targetId:id(1)}));
  const other = JSON.stringify(view(0));
  act(2,'ghost_bet',{targetId:id(1)});
  assert.equal(view(2).self.ghostTargetId,id(1));
  assert.equal(JSON.stringify(view(0)),other);
  assert.throws(() => act(2,'ghost_bet',{targetId:id(0)}));
  until('BREAK');
  assert.equal(s.results[2].ghostHit, true);
  assert.equal(seats[2].badges,1);
  assert.equal(seats[2].chips,0);
  advance();
  assert.equal(view(2).self.ghostTargetId,null);
  assert.equal(view(2).requiredCount,2);
  assert.throws(() => act(2,'borrow'));
  assert.deepEqual(rankings(seats).map(p => p.rank),[1,1,3]);
});

test('30 / 15 second deadlines, last round bet floor, short stack, double and shared winners', () => {
  const { clock, room, s, deal, seats, view, bet, choose, act, advance, until, events } = setup(4);
  const previous = s.turnId;
  for (let n = 1; n <= 8; n++) {
    assert.equal(room.phase,'BET');
    assert.equal(s.round,n);
    assert.equal(s.deck.length,40);
    assert.equal(view(0).minimum,n === 8 ? 20 : 10);
    if (n === 8) {
      assert.equal(s.event.id,'double');
      assert.throws(() => bet(1,10));
      seats[2].chips = 14;
      seats[3].chips = 0;
      seats[3].debt = 30;
    }
    deal([10,6], n === 8 ? 'double' : 'calm');
    if (n > 1) assert.throws(() => act(1,'bet',{turnId:previous,amount:20}));
    clock.tick(29999);
    assert.equal(room.phase,'BET');
    clock.tick(1);
    assert.equal(room.phase,'BET_REVEAL');
    assert.deepEqual(seats.map(p => p.bet), n === 8 ? [20,20,14,0] : [10,10,10,10]);
    until('DECIDE');
    clock.tick(14999);
    assert.equal(room.phase,'DECIDE');
    clock.tick(1);
    assert.equal(room.phase,'CHOICE_REVEAL');
    assert(s.reveals[0].choices.every(c => c.choice === 'stop'));
    assert.throws(() => choose(1,'continue'));
    const revealId = s.turnId;
    advance();
    assert.notEqual(s.turnId, revealId);
    if (n < 8) {
      assert.equal(room.phase,'BREAK');
      advance();
    }
  }
  assert.equal(room.status,'finished');
  assert.deepEqual(s.results.map(r => r.payout), [12,12,8,0]);
  assert.deepEqual(s.standings.map(r => r.net), [64,64,8,-35]);
  assert.deepEqual(s.standings.map(r => r.rank), [1,1,3,4]);
  assert.equal(s.standings[3].label, '欠酒馆一屁股债');
  assert.equal(s.winnerIds.length,2);
  assert.equal(events.length,1);
  assert.equal(events[0].data.winnerId,null);
  assert.equal(clock.jobs.size,0);
});

test('all broke and refusing loans cannot stall the remaining rounds', () => {
  const { seats, bet, room, s, clock } = setup();
  for (const p of seats) p.chips = 0;
  bet(0,'spectate'); bet(1,'spectate');
  clock.tick(180000);
  assert.equal(s.round,8);
  assert.equal(room.status,'finished');
  assert(s.standings.every(p => p.net === 0 && p.rank === 1));
  assert.equal(clock.jobs.size,0);
});

test('input validation, repeated actions and wrong-phase attempts cannot alter a locked bet', () => {
  const { bet, act, choose, until, view, room, m } = setup(3);
  for (const bad of [0, -10, 9, null, {}, '50', 11.5, 'spectate', Infinity]) assert.throws(() => bet(0,bad));
  assert.throws(() => act(1,'use_trick',{cardId:'trick-0'}));
  assert.throws(() => act(1,'debug_action',{deck:[]}));
  bet(0,30);
  assert.throws(() => bet(0,'all'));
  assert.throws(() => act(0,'borrow'));
  assert.equal(view(0).self.pending,30);
  assert.equal(view(1).submittedCount,1);
  until('DECIDE');
  assert.equal(view(1).seats[0].bet,30);
  assert.throws(() => choose(0, 'bogus'));
  choose(0, 'stop');
  assert.throws(() => choose(0, 'continue'));
  assert.throws(() => m.updateSettings('s0',{botStyle:'analyst'}));
  const other = m.joinRoom('watch',room.code,'观众').player;
  assert.throws(() => m.dispatchGameAction(other.socketId,'decide',{turnId:view(1).turnId, choice:'stop'}));
  assert.equal(view(3).self,null);
});

test('custom bets enforce integer, minimum, available chips and short stacks without clamping', () => {
  for (const minimum of [10,20]) {
    const {s,view,bet,room,seats,full}=setup(4);
    if (minimum===20) { s.round=8; s.betOptions=[20,30,50]; }
    for (const bad of [10.1,'37',null,false,Number.NaN,Number.MAX_SAFE_INTEGER+1,{},[20]]) {
      assert.throws(()=>bet(0,bad),/整数/);
    }
    assert.throws(()=>bet(0,minimum-1),new RegExp('最低下注为 '+minimum));
    assert.throws(()=>bet(0,101),/不能超过当前筹码/);
    assert.equal(view(0).self.pending,null);
    assert.equal(view(0).submittedCount,0);
    seats[3].chips=minimum-1;
    for (const amount of [minimum-1,1,minimum]) assert.throws(()=>bet(3,amount),/只能梭哈/);
    const before=publicSnapshot(full(2));
    bet(0,37);
    assert.equal(view(0).self.pending,37);
    assert.throws(()=>bet(0,25),/不可再次提交/);
    bet(1,100);
    bet(3,'all');
    assert.equal(view(2).submittedCount,3);
    for(const i of [0,1,2,3]) {
      checkPacket(full(i));
      assert.deepEqual(publicSnapshot(full(i)),before);
    }
    assert.equal(view(2).self.pending,null);
    bet(2,minimum);
    assert.equal(room.phase,'BET_REVEAL');
    for(const i of [0,1,2,3]) {
      assert.deepEqual(view(i).seats.map(seat=>seat.bet),[37,100,minimum,minimum-1]);
      assert.deepEqual(view(i).seats.map(seat=>seat.chips),[63,0,100-minimum,0]);
      assert.deepEqual(view(i).seats.map(seat=>seat.allIn),[false,true,false,true]);
    }
  }
});

test('sealing different integers on different seats gives identical observer payloads and logs', () => {
  const {s,full,id,bet,view,m,room,events,privateEvents}=setup(7);
  m.joinRoom('spectator',room.code,'看客');
  const base=publicSnapshot(full(7));
  for (let i=0;i<6;i++) {
    bet(i,37+i);
    for(let j=0;j<=7;j++) {
      const v=full(j);
      assert.deepEqual(publicSnapshot(v),base);
      assert.equal(v.tavern.submittedCount,i+1);
      if (j<7) assert.equal(v.tavern.self.pending,j<=i?37+j:null);
      else assert.equal(v.tavern.self,null);
      checkPacket(v);
    }
  }
  const original=structuredClone(full(7));
  s.pending.set(id(2),69);
  assert.deepEqual(full(7),original);
  assert.equal(view(2).self.pending,69);
  assert.equal(events.length+privateEvents.length,0);
});

for (const phase of ['BET','DECIDE']) for (const locked of [true,false]) {
  test('tavern takeover through eight rounds: ' + phase + (locked ? ' already sealed':' bot submits'),()=>{
    const {m,room,view,full,s,seats,id,act,bet,choose,until,clock,deal,privateEvents,events}=setup(2);
    deal([10,7,6]);
    seats[1].chips=0;
    act(1,'borrow');
    if (phase==='DECIDE') {
      bet(0,20); bet(1,37);
      until('DECIDE');
      if (locked) choose(1,'continue');
    } else if (locked) bet(1,37);
    const before=structuredClone(view(1).self);
    const other=structuredClone(view(0)), target=id(1), deadline=s.deadlineAt;
    assert.equal(before.debt,60);
    assert.equal(before.chips,phase==='BET'?50:13);
    assert.equal(before.tricks.length,2);
    m.kickPlayer('s0',target);
    assert(room.players[1].isBot);
    assert.equal(s.deadlineAt,deadline);
    assert.deepEqual(view(1).self,before);
    assert.deepEqual(view(0),other);
    assert.throws(()=>m.dispatchGameAction('s1','bet',{turnId:s.turnId,amount:'all'}));
    assert.equal(privateEvents.at(-1).name,'kicked');
    clock.tick(4000);
    assert.equal(room.phase,phase);
    assert.equal(view(0).submittedCount,1);
    checkPacket(full(0));
    const pending=view(1).self.pending;
    assert.notEqual(pending,null);
    if(locked) assert.equal(pending,phase==='BET'?37:'continue');
    if (phase==='BET') {
      bet(0,10);
      if(locked) assert.equal(view(0).seats[1].bet,37);
    } else {
      choose(0,'stop');
      if(locked) assert.equal(s.reveals[0].choices[1].choice,'continue');
    }
    clock.tick(600000);
    assert.equal(room.status,'finished');
    assert.equal(s.round,8);
    assert.equal(s.standings.length,2);
    assert.equal(events.filter(e=>e.name==='game_over').length,1);
    assert.equal(clock.jobs.size,0);
    m.returnToLobby('s0');
    assert.equal(room.players.length,1);
    assert(!room.players.some(p=>p.id===target));
    assert.throws(()=>m.joinRoom('back',room.code,'客人1'),/移出/);
  });
}

test('bots use public remaining counts, thresholds, risk-adjusted stakes and private peek only', () => {
  const { view, id } = setup();
  const v = view(0);
  v.event = fate('calm');
  v.seats[0].bet = 20;
  v.cards = [black(9), red(8)];
  v.total = 17;
  assert.equal(nextOdds(v.cards,17).safe,16/38);
  assert.equal(botChoice(v,id(0),'cautious'),'stop');
  assert.equal(botChoice(v,id(0),'wild'),'continue');
  v.total = 20;
  assert.equal(botChoice(v,id(0),'wild'),'stop');
  assert.equal(botChoice(v,id(0),'analyst'),'stop');
  v.self.peek = 1;
  assert.equal(botChoice(v,id(0),'analyst'),'continue');
  v.self.peek = 3;
  assert.equal(botChoice(v,id(0),'analyst'),'stop');
  const rng = () => 0.5;
  assert.equal(botBet(v,id(0),'wild',rng),'all');
  assert.equal(botBet(v,id(0),'cautious',rng),10);
  const calm = botBet(v,id(0),'analyst',rng);
  v.event = fate('double');
  assert.equal(calm,30);
  assert.equal(botBet(v,id(0),'analyst',rng),50);
  v.self.chips = 47;
  assert.equal(botBet(v,id(0),'analyst',rng),20);
  v.self.chips = 7;
  assert.equal(botBet(v,id(0),'analyst',rng),'all');
});

for (const n of [2, 8]) test(n + ' seats, eight full rounds with bots, loan, trick, all-in and clean rematch', t => {
  const { room, m, seats, s, bet, act, use, choose, advance, until, view, deal, clock, events } = setup(n, { humans:1 });
  seats[0].tricks = tricks('peek','follow');
  // Only the opening of round one is prescribed, to force a loan in round two.
  deal([10, 10, 3, 4]);
  bet(0, 'all');
  until('DECIDE');
  use(0,'peek');
  assert.equal(view(0).self.peek,3);
  choose(0,'continue');
  until('BREAK');
  assert.equal(seats[0].chips,0);
  advance();
  act(0,'borrow');
  assert.equal(view(0).self.debt,60);
  let decisions = 1, rounds = 1;
  for (let step = 0; step < 300 && room.status === 'playing'; step++) {
    if (room.phase === 'BET') {
      rounds++;
      if (seats[0].chips < 10) act(0,'borrow');
      bet(0, s.betOptions[0] > seats[0].chips ? 'all' : s.betOptions[0]);
    } else if (room.phase === 'DECIDE' && seats[0].status === 'active') {
      if (s.round === 2 && seats[0].tricks.length) use(0,'follow');
      choose(0, s.total < 14 ? 'continue' : 'stop');
      decisions++;
    }
    if (room.status === 'playing') advance();
    for (const p of seats) assert(p.chips >= 0 && p.debt >= 0 && Number.isSafeInteger(p.chips));
  }
  assert.equal(events.length,1);
  assert.equal(room.status,'finished');
  assert.equal(s.round,8);
  assert.equal(rounds,8);
  assert.equal(seats[0].tricks.length,0);
  assert.equal(s.standings.length,n);
  assert.equal(s.standings[0].net,Math.max(...seats.map(p => p.chips - p.debt)));
  assert.equal(clock.jobs.size,0);
  t.diagnostic('rounds=' + rounds + ' humanChoices=' + decisions + ' net=' + s.standings.map(r => r.net).join(','));
  m.startGame('s0',{isRematch:true});
  assert.equal(view(0).round,1);
  assert.equal(view(0).self.tricks.length,2);
  assert.equal(view(0).self.debt,0);
  assert.equal(view(0).self.chips,100);
  assert.equal(view(0).self.pending,null);
  m.clearAllTimers(room);
  assert.equal(clock.jobs.size,0);
});

// Compare packet shapes, not just a blacklist of likely secret field names.
// Only the aggregate may change when another seat submits a hidden choice.
function publicSnapshot(v) {
  const { me, serverNow, tavern: { self, submittedCount, ...tavern }, ...base } = v;
  return { ...base, tavern };
}

function checkPacket(v) {
  const { tavern: t } = v;
  if (!t) return;
  assert.deepEqual(Object.keys(t).sort(), [
    'notice','round','totalRounds','turnId','deadlineAt','minimum','betOptions','payouts','event',
    'comebackIds','cards','total','swapCount','pressures','seats','submittedCount','requiredCount',
    'reveals','results','standings','winnerIds','self'
  ].sort());
  if (v.me.spectator) assert.equal(t.self,null);
  for (const p of v.players) assert.equal(p.handCount,0);
  for (const p of t.seats) {
    assert.deepEqual(Object.keys(p).sort(),[
      'playerId','chips','debt','net','bet','allIn','status','stopAt','bonus','badges','borrowed'
    ].sort());
    if (v.phase === 'BET') {
      assert.equal(p.bet,0);
      assert(!p.borrowed && !p.allIn && ['waiting','ghost'].includes(p.status));
    }
  }
  assert.equal(t.total,t.cards.reduce((sum,c) => sum + c.value,0));
  if (v.phase === 'DECIDE') assert(t.reveals.every(reveal => reveal.total < t.total));
  assert(!/"(deck|tricks|pending|peek|following|insured|ghostTargetId|submittedAt|socketId|token|eligible|lastActionAt)":/.test(JSON.stringify(publicSnapshot(v))));
  assert(v.logs.every(log => !/提交|已下注|已选择|偷看|加注|梭哈|继续|收手/.test(log.text)));
}

test('Socket.IO: two clients and spectator, sealed choices, private loan and peek, authenticated resume through eight rounds',
  { timeout: 30000 }, async t => {
    const clock = new Clock();
    const server = createGameServer({ tavernClock: clock, rng: seeded(23) });
    server.httpServer.listen(0,'127.0.0.1');
    await once(server.httpServer,'listening');
    const url = 'http://127.0.0.1:' + server.httpServer.address().port;
    const peers = [], packets = [];
    t.after(async () => {
      for (const p of peers) p.socket.disconnect();
      await server.close();
      assert.equal(clock.jobs.size,0);
    });
    const catalog = await (await fetch(url + '/api/games')).json();
    assert(catalog.games.find(g => g.id === gameType).subtitle.includes(NOTICE));
    const open = async nickname => {
      const socket = io(url, { transports:['websocket'],forceNew:true,reconnection:false });
      const p = { nickname, socket, count:0, send:(name,data={}) => socket.timeout(3000).emitWithAck(name,data) };
      peers.push(p);
      socket.onAny((name,v) => {
        packets.push({ name,v });
        if (name === 'room_state') { p.state = v; p.count++; }
      });
      await once(socket,'connect');
      return p;
    };
    const wait = async test => {
      for (let i = 0; i < 500; i++) {
        if (test()) return;
        await new Promise(resolve => setTimeout(resolve,4));
      }
      assert.fail('expected Socket.IO snapshot missing');
    };
    let a = await open('酒客甲');
    const create = await a.send('create_room',{nickname:a.nickname,gameType});
    const { roomCode, token } = create;
    const join = async (nickname, seatToken) => {
      const p = await open(nickname);
      p.session = await p.send('join_room',{roomCode,nickname,token:seatToken});
      return p;
    };
    const b = await join('酒客乙');
    const move = async (p,action,args={}) => {
      const turnId = p.state.tavern.turnId;
      assert.deepEqual(await p.send('game_action',{action,turnId,...args}), {ok:true});
    };
    assert.deepEqual(await a.send('start_game'), {ok:true});
    const room = server.manager.rooms.get(roomCode);
    const s = room.tavern;
    // In-process fixture only. Both possible swap outcomes guarantee a bust.
    s.event = fate('calm');
    s.deck = [10,10,6,4].map(black);
    s.seats[0].tricks = tricks('peek','follow');
    s.seats[1].tricks = tricks('swap','pressure');
    const watch = await join('旁观');
    const atPhase = phase => wait(() => [a,b,watch].every(p => p.state.phase === phase && p.state.tavern.turnId === s.turnId));
    await wait(() => [a,b,watch].every(p => p.state.players.length === 3));
    const original = publicSnapshot(b.state);
    await move(a,'bet',{amount:'all'});
    await wait(() => [a,b,watch].every(p => p.state.tavern.submittedCount === 1));
    assert.equal(a.state.tavern.self.pending,'all');
    assert.equal(b.state.tavern.self.pending,null);
    for (const p of [a,b,watch]) assert.deepEqual(publicSnapshot(p.state),original);
    assert.equal((await watch.send('game_action',{action:'bet',turnId:s.turnId,amount:10})).ok,false);
    await move(b,'bet',{amount:20});
    await atPhase('BET_REVEAL');
    for (const p of [a,b,watch]) assert.deepEqual(p.state.tavern.seats.map(x => x.bet),[100,20]);
    clock.tick(3000);
    await atPhase('DECIDE');
    const beforePeek = [b.count,watch.count];
    await move(a,'use_trick',{cardId:'peek'});
    assert.equal(a.state.tavern.self.peek,6);
    assert.deepEqual([b.count,watch.count],beforePeek);
    const decision = publicSnapshot(watch.state);
    await move(a,'decide',{choice:'continue'});
    await wait(() => [a,b,watch].every(p => p.state.tavern.submittedCount === 1));
    for (const p of [a,b,watch]) assert.deepEqual(publicSnapshot(p.state),decision);
    assert.equal(b.state.tavern.self.pending,null);
    const myState = a.state.tavern.self;
    a.socket.disconnect();
    await wait(() => !room.players[0].connected);
    const impostor = await join('酒客甲',b.session.token);
    assert(!impostor.session.ok && !impostor.count);
    a = await join('酒客甲',token);
    assert(a.session.reconnected);
    assert.deepEqual(a.state.tavern.self,myState);
    assert.equal(a.state.tavern.turnId,s.turnId);
    await move(b,'use_trick',{cardId:'swap'});
    await wait(() => [a,b,watch].every(p => p.state.tavern.swapCount === 1));
    assert.equal(a.state.tavern.self.peek,null);
    for (const p of [a,b,watch]) {
      assert.equal(p.state.logs.at(-1).text,'有人换了牌');
      assert.deepEqual(publicSnapshot(p.state), publicSnapshot(watch.state));
    }
    await move(b,'decide',{choice:'stop'});
    await atPhase('CHOICE_REVEAL');
    for (const p of [a,b,watch]) {
      assert.deepEqual(p.state.tavern.reveals[0].choices.map(c => c.choice),['continue','stop']);
    }
    clock.tick(2100);
    await atPhase('BREAK');
    assert.deepEqual(a.state.tavern.results.map(r => r.profit),[-100,40]);
    clock.tick(12000);
    await atPhase('BET');
    const preLoan = publicSnapshot(watch.state);
    const counts = [b.count,watch.count];
    await move(a,'borrow');
    assert.deepEqual([b.count,watch.count],counts);
    await move(a,'bet',{amount:37});
    await wait(() => [b,watch].every(p => p.state.tavern.submittedCount === 1));
    assert.deepEqual(publicSnapshot(b.state),preLoan);
    assert.deepEqual(publicSnapshot(watch.state),preLoan);
    a.socket.disconnect();
    await wait(() => !room.players[0].connected);
    a = await join('酒客甲',token);
    const own = a.state.tavern.self;
    assert.equal(own.chips,50);
    assert.equal(own.debt,60);
    assert.equal(own.pending,37);
    assert.deepEqual(own.tricks,tricks('follow'));
    assert.equal(a.state.phase,'BET');
    assert.equal(b.state.tavern.seats[0].chips,0);
    await move(b,'bet',{amount:10});
    await atPhase('BET_REVEAL');
    assert.equal(watch.state.tavern.seats[0].chips,13);
    assert.equal(watch.state.tavern.seats[0].bet,37);
    assert.equal(watch.state.tavern.seats[0].debt,60);
    // A disconnected player must not hold up the clock.
    b.socket.disconnect();
    await wait(() => !room.players[1].connected);
    clock.tick(600000);
    await wait(() => [a,watch].every(p => p.state.status === 'finished'));
    assert.equal(a.state.tavern.round,8);
    assert.equal(a.state.tavern.standings.length,2);
    assert.deepEqual(a.state.tavern.standings,watch.state.tavern.standings);
    assert.equal(packets.filter(p => p.name === 'game_over').length,2);
    for (const {name,v} of packets) {
      if (name === 'game_over') {
        assert.deepEqual(Object.keys(v).sort(),['reason','winnerId','winnerTeam']);
        assert.equal(v.reason,'net_assets');
      } else {
        assert.equal(name,'room_state');
        checkPacket(v);
      }
    }
    t.diagnostic(packets.length + ' event packets inspected');
  });

test('140 unrigged games across all room sizes: every settlement balances to the chip', t => {
  const seen = new Set();
  let decisions = 0, loans = 0, rows = 0, tiedLows = 0;
  for (let n = 2; n <= 8; n++) {
    for (let sample = 0; sample < 20; sample++) {
      const style = ['mixed', 'wild', 'cautious', 'analyst'][sample % 4];
      const { clock, room, s, seats, advance, bet, act, choose, view, events } =
        setup(n, { seed: 18053 * n + sample * 93, humans: 1, botStyle: style });
      const me = seats[0];
      const turnIds = new Set();
      let settlements = 0;
      for (let step = 0; step < 500; step++) {
        const v = view(0);
        assert(!turnIds.has(v.turnId), 'each phase including GAME_OVER requires a new turnId');
        turnIds.add(v.turnId);
        assert.equal(v.submittedCount,0);
        assert.equal(s.deck.length + s.cards.length,40);
        if (room.phase === 'BET') {
          seen.add(v.event.id);
          assert.equal(v.cards.length,0);
          assert.equal(v.minimum, v.round === 8 ? 20 : 10);
          if (v.round === 8) assert.equal(v.event.id,'double');
          if (v.event.id === 'comeback') {
            const low = Math.min(...seats.filter(p => p.status !== 'ghost').map(p => p.chips));
            const lowIds = seats.filter(p => p.status !== 'ghost' && p.chips === low).map(p => p.playerId);
            assert.deepEqual(v.comebackIds,lowIds);
            if (lowIds.length > 1) tiedLows++;
          }
          if (me.status === 'waiting') {
            if (me.chips < 10 && sample % 3 !== 0) act(0,'borrow');
            const stake = sample % 2 || me.chips < v.minimum ? 'all' : v.minimum;
            bet(0, me.chips === 0 ? 'spectate' : stake);
          }
        } else if (room.phase === 'DECIDE') {
          decisions++;
          if (me.status === 'active') choose(0,v.total < 15 + sample % 6 ? 'continue' : 'stop');
        } else if (room.phase === 'BREAK' || room.phase === 'GAME_OVER') {
          assert.equal(v.round,++settlements);
          assert.equal(v.results.length,n);
          for (const p of seats) {
            const result = v.results.find(row => row.playerId === p.playerId);
            assert.equal(result.profit, result.payout + result.bonus - result.bet);
            const delta = p.borrowed ? -10 : 0;
            if (p.borrowed) loans++;
            assert.equal(p.chips - p.debt,
              p.openingChips - p.openingDebt + delta + result.profit - result.interest);
            assert([p.chips,p.debt,p.bet].every(x => Number.isSafeInteger(x) && x >= 0));
            rows++;
          }
          if (room.status === 'finished') break;
        }
        advance();
      }
      assert.equal(settlements,8);
      assert.equal(room.status,'finished');
      assert.equal(events.length,1);
      assert.equal(clock.jobs.size,0);
    }
  }
  assert.equal(rows,5600);
  assert.equal(seen.size,6);
  assert(tiedLows && loans && decisions);
  t.diagnostic(rows + ' balanced ledgers, ' + decisions + ' decisions, ' + loans + ' loans, ' + tiedLows + ' tied comeback rounds');
});

test('all tiers and all event variants settle integer stakes once, including odd and short all-ins', () => {
  const standard = [6,13,16,20,30,50];
  const doubled = [6,16,22,30,50,90];
  const lowest = [6,23,26,30,40,60];
  for (const event of FATES) for (const eligible of [true,false]) {
    const expected = event.id === 'double' ? doubled : event.id === 'comeback' && eligible ? lowest : standard;
    for (let n = 2; n <= 21; n++) for (let bet = 1; bet <= 101; bet++) {
      const numerator = BigInt(bet * expected[Math.max(0,n-16)]);
      assert.equal(payout(bet,n,event.id,eligible,true), Number(numerator / 10n));
    }
  }
});

test('double night pays only gains and keeps the 16-point loss even with an automatic 21', () => {
  const { s, deal, bet, until, choose, seats } = setup(4);
  deal([10,6,1,3,1], 'double');
  [10,20,30,50].forEach((amount,i) => bet(i,amount));
  until('DECIDE');
  for (let i = 0; i < 4; i++) choose(i,i === 0 ? 'stop':'continue');
  until('DECIDE');
  for (let i = 1; i < 4; i++) choose(i,i === 1 ? 'stop':'continue');
  until('DECIDE');
  choose(2,'stop'); choose(3,'continue');
  until('BREAK');
  assert.deepEqual(s.results.map(r => r.paidAt), [16,17,20,21]);
  assert.deepEqual(s.results.map(r => r.payout), [6,32,150,450]);
  assert.deepEqual(seats.map(p => p.chips), [96,112,220,500]);
});

test('comeback ties use the copied stop tier, never award an extra stake below 17', () => {
  const { s, id, deal, bet, until, choose, seats, use, view } = setup(4);
  deal([9,7,1,7],'comeback');
  s.comebackIds = [id(0),id(1),id(2)];
  seats[3].chips = seats[3].openingChips = 120;
  seats[2].tricks = tricks('follow');
  for (let i=0;i<4;i++) bet(i,10);
  until('DECIDE');
  use(2,'follow');
  choose(0,'stop'); choose(1,'continue'); choose(2,'continue'); choose(3,'continue');
  until('DECIDE');
  choose(1,'stop'); choose(2,'continue'); choose(3,'stop');
  until('BREAK');
  assert.deepEqual(s.results.map(r => r.paidAt), [16,17,17,17]);
  assert.deepEqual(s.results.map(r => r.payout), [6,23,23,13]);
  assert.deepEqual(view(0).payouts,view(3).payouts);
});

function tavernClient() {
  const icon = () => '';
  const window = { AllInTavernArt:{renderChipIcon:icon,renderIouSvg:icon,renderUiIcon:icon,renderTrickIcon:icon} };
  const file = new URL('../public/js/games/allInTavernClient.js',import.meta.url);
  runInNewContext(readFileSync(file,'utf8'),{window});
  const client = window.GameClients[gameType];
  client.refs = { payoutBoard:{},selfStrip:{},actionsRow:{querySelector:()=>null,querySelectorAll:()=>[]},
    gaugeStatus:{},gaugePointer:{style:{}},gaugeTotal:{} };
  return client;
}

test('shipped client renders the server rates in the ladder and stop button without multiplying twice', () => {
  const client = tavernClient();
  const { s, full, id, deal, bet, until } = setup(2);
  deal([8,8]);
  bet(0,20); bet(1,10); until('DECIDE');
  for (const [event,player,rates] of [
    ['calm',0,[0.6,1.3,1.6,2,3,5]], ['double',0,[0.6,1.6,2.2,3,5,9]],
    ['comeback',0,[0.6,2.3,2.6,3,4,6]], ['comeback',1,[0.6,1.3,1.6,2,3,5]]
  ]) {
    s.event = fate(event);
    s.comebackIds = event === 'comeback' ? [id(0)] : [];
    const state = full(player), tv = state.tavern;
    tv.self.tricks = [];
    assert.deepEqual(tv.payouts.map(r => r.multiplier),[0.6,1.3,1.6,2,3,5]);
    for (const points of [2,15,16,17,18,19,20,21]) {
      const expected = rates[Math.max(0,points-16)].toFixed(1) + '×';
      tv.total = points;
      client.renderPointsGauge(tv,'DECIDE');
      client.renderPayoutBoard(state,tv);
      assert(!client.refs.gaugeStatus.textContent.includes('保本'));
      const board = client.refs.payoutBoard.innerHTML;
      assert.equal(board.match(/tv-payout-row is-current[\s\S]*?tv-pay-mult">([^<]+)/)?.[1],expected);
      if (points < 21) {
        client.renderBottomDock(state,tv,'DECIDE');
        assert(client.refs.actionsRow.innerHTML.includes('收手 ('+expected+')'));
      }
    }
  }
});

test('bust hints reflect only the viewer’s insurance and the resolved follow point', () => {
  const client = tavernClient();
  for (const event of ['calm', 'insurance']) {
    const { full, seats, deal, bet, until, use, choose } = setup(3);
    deal([10, 7, 6], event);
    seats[0].tricks = tricks('insurance');
    seats[1].tricks = tricks('follow');
    for (let i = 0; i < 3; i++) bet(i, 10);
    until('DECIDE');
    const bustHint = i => {
      const state = full(i);
      client.renderPayoutBoard(state, state.tavern);
      return client.refs.payoutBoard.innerHTML.match(/is-bust-row[\s\S]*?tv-pay-mult">([^<]+)/)[1];
    };
    use(0, 'insurance');
    use(1, 'follow');
    assert.equal(bustHint(0), event === 'insurance' ? '返75%' : '返50%');
    assert.equal(bustHint(1), '跟风待定');
    assert.equal(bustHint(2), event === 'insurance' ? '返50%' : '不返注');
    const state = full(1);
    client.renderBottomDock(state, state.tavern, 'DECIDE');
    assert.match(client.refs.actionsRow.innerHTML, /收手（跟风）/);
    client.renderPointsGauge(state.tavern, 'DECIDE');
    assert.match(client.refs.gaugeStatus.textContent, /结算时确定倍率/);
    choose(0, 'continue'); choose(1, 'continue'); choose(2, 'stop');
    until('BREAK');
    assert.equal(bustHint(1), '按17点');
    assert.deepEqual(full(1).tavern.results.map(r => r.payout), [event === 'insurance' ? 7 : 5, 13, 13]);
  }
});
