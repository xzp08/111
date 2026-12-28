export const NOTICE = '虚拟筹码，仅供娱乐';
export const ROUNDS = 8;
export const FATES = [
  ['double', '双倍之夜', '17–21 点只翻倍盈利，16 点及以下仍返 0.6 倍。'],
  ['insurance', '保险之夜', '爆掉只损失一半赌注，可叠加保险牌。'],
  ['red', '红运当头', '每翻出一张红牌，仍在场的每人立得 5 枚筹码。'],
  ['credit', '借贷狂欢', '本轮借款，免本轮末的 5 枚利息。'],
  ['calm', '冷静之夜', '壁炉静静燃烧，本轮照常结算。'],
  ['comeback', '绝地翻盘', '本轮开局筹码最少的人，17–21 点收手时倍率加 1。']
].map(([id, name, description]) => ({ id, name, description }));

export const TRICKS = { peek: '偷看', swap: '换牌', insurance: '保险', follow: '跟风', pressure: '逼宫' };
const rates = [6, 13, 16, 20, 30, 50];

// A rate of 10 represents one stake. Keep fractions until the final credit.
function rateTenths(points, eventId, comeback) {
  const base = rates[Math.max(0, points - 16)];
  if (points < 17) return base;
  if (eventId === 'double') return 10 + (base - 10) * 2;
  if (eventId === 'comeback' && comeback) return base + 10;
  return base;
}

export function payoutTable(eventId) {
  return rates.map((base, i) => ({
    points: i + 16,
    multiplier: base / 10,
    roundMultiplier: rateTenths(i + 16, eventId, false) / 10,
    comebackMultiplier: rateTenths(i + 16, eventId, true) / 10
  }));
}

export function demand(ok, message = '当前不能执行此操作') {
  if (!ok) throw new Error(message);
}

function shuffle(items, rng) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export function newDeck(rng) {
  return shuffle(Array.from({ length: 40 }, (_, i) => ({
    value: Math.floor(i / 4) + 1, color: i % 2 ? 'black' : 'red'
  })), rng);
}

export function newSeat(playerId, rng) {
  const tricks = shuffle(Object.keys(TRICKS), rng).slice(0, 2).map((type, i) => ({
    id: 'trick-' + i, type, name: TRICKS[type]
  }));
  return { playerId, chips: 100, debt: 0, badges: 0, tricks, status: 'waiting' };
}

export function resetSeat(p) {
  Object.assign(p, {
    openingChips: p.chips, openingDebt: p.debt, borrowed: false,
    bet: 0, allIn: false, status: p.status === 'ghost' ? 'ghost' : 'waiting',
    stopAt: null, bonus: 0, insured: false, following: false, peek: null, ghostTargetId: null
  });
}

export function borrow(p) {
  demand(p.status === 'waiting' && p.chips < 10, '筹码不足 10 才能借款');
  p.chips += 50;
  p.debt += 60;
  p.borrowed = true;
}

export function repay(p, amount) {
  demand(Number.isSafeInteger(amount) && amount > 0 && amount <= Math.min(p.chips, p.debt), '还款额须为余额和债务范围内的正整数');
  p.chips -= amount;
  p.debt -= amount;
}

export function validateBet(p, amount, options) {
  if (amount === 'spectate') return demand(p.chips === 0, '仍有筹码，请选择下注');
  if (amount === 'all') return demand(p.chips > 0, '请先借款或选择观战');
  demand(Number.isSafeInteger(amount), '下注金额必须为安全整数');
  const minimum = options[0];
  demand(p.chips > 0, '筹码为零，请先借款或选择观战');
  demand(p.chips >= minimum, '余额不足本轮最低下注，只能梭哈剩余筹码');
  demand(amount >= minimum, '本轮最低下注为 ' + minimum + ' 筹码');
  demand(amount <= p.chips, '下注金额不能超过当前筹码');
}

export function revealBet(p, amount) {
  if (amount === 'spectate') {
    p.status = 'ghost';
    return;
  }
  p.bet = amount === 'all' ? p.chips : amount;
  p.chips -= p.bet;
  p.allIn = p.chips === 0;
  p.status = 'active';
}

export function turnCard(state) {
  const card = state.deck.shift();
  state.cards.push(card);
  state.total += card.value;
  for (const p of state.seats) {
    p.peek = null;
    if (p.status !== 'active') continue;
    if (state.event.id === 'red' && card.color === 'red') {
      p.chips += 5;
      p.bonus += 5;
    }
    if (state.total > 21) p.status = 'bust';
    if (state.total === 21) {
      p.stopAt = 21;
      p.status = 'stopped';
    }
  }
}

// Returns true only for effects visible to other seats. No check on the
// target's private choice: a pending stop must look identical to a continue.
export function playTrick(state, p, cardId, targetId, rng) {
  const idx = p.tricks.findIndex(c => c.id === cardId);
  demand(idx >= 0 && p.status === 'active', '没有可用的这张老千牌');
  const { type } = p.tricks[idx];
  switch (type) {
    case 'peek':
      p.peek = state.deck[0].value;
      break;
    case 'swap': {
      const i = 1 + Math.floor(rng() * (state.deck.length - 1));
      [state.deck[0], state.deck[i]] = [state.deck[i], state.deck[0]];
      for (const seat of state.seats) seat.peek = null;
      state.swapCount++;
      break;
    }
    case 'insurance':
      p.insured = true;
      break;
    case 'follow':
      p.following = true;
      break;
    case 'pressure': {
      const target = state.seats.find(t => t.playerId === targetId);
      demand(target && target !== p && target.status === 'active' && target.chips > 0, '请选择其他仍在场且有筹码的座位');
      const amount = Math.min(10, target.chips);
      target.chips -= amount;
      target.bet += amount;
      target.allIn = target.chips === 0;
      state.pressures.push({ targetId, amount });
      break;
    }
    default: throw new Error('未知老千牌');
  }
  p.tricks.splice(idx, 1);
  return type === 'swap' || type === 'pressure';
}

// Integer tenths avoid binary floating-point rounding at the payout boundary.
export function payout(bet, points, eventId, comeback = false, insured = false) {
  if (points == null || points > 21) {
    const layers = Number(eventId === 'insurance') + Number(insured);
    return layers === 2 ? Math.floor(3 * bet / 4) : layers === 1 ? Math.floor(bet / 2) : 0;
  }
  return Math.floor(bet * rateTenths(points, eventId, comeback) / 10);
}

export function settle(state) {
  const { seats, event, comebackIds } = state;
  const pay = (p, points) => payout(p.bet, points, event.id, comebackIds.includes(p.playerId), p.insured);
  // Copy from a single immutable round baseline, never another copy.
  const stopped = seats.filter(p => p.stopAt !== null).map(p => ({
    points: p.stopAt, profit: pay(p, p.stopAt) + p.bonus - p.bet
  })).sort((a, b) => b.profit - a.profit || b.points - a.points);

  const rows = seats.map(p => {
    const copy = p.following && stopped[0];
    const paidAt = copy ? copy.points : p.stopAt;
    const returned = pay(p, paidAt);
    const interest = p.debt > 0 && !(event.id === 'credit' && p.borrowed) ? 5 : 0;
    p.debt += interest;
    p.chips += returned; // Red-card bonuses were already credited on the draw.
    return {
      playerId: p.playerId, bet: p.bet, stopAt: p.stopAt, paidAt, payout: returned,
      bonus: p.bonus, profit: returned + p.bonus - p.bet, interest, ghostHit: false
    };
  });
  const best = Math.max(...rows.filter(r => r.bet > 0).map(r => r.profit));
  for (const [i, p] of seats.entries()) {
    if (p.status === 'ghost' && rows.some(r => r.bet && r.playerId === p.ghostTargetId && r.profit === best)) {
      p.badges++;
      rows[i].ghostHit = true;
    }
  }
  return rows;
}

export function rankings(seats) {
  const order = seats.map(({ playerId, chips, debt, badges }) => ({
    playerId, chips, debt, badges, net: chips - debt, label: chips < debt ? '欠酒馆一屁股债' : ''
  })).sort((a, b) => b.net - a.net);
  for (const [i, row] of order.entries()) {
    row.rank = i > 0 && order[i - 1].net === row.net ? order[i - 1].rank : i + 1;
  }
  return order;
}
