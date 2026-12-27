import { generateId } from '../../platform/constants.js';
import { RACERS, RACER_MAP, TOTAL_RACES, shuffleArray } from './racers.js';

export function newAuction(players) {
  return {
    seats: players.map(p => p.id),
    budgets: new Map(players.map(p => [p.id, 100])),
    pool: RACERS.map(r => r.id),
    round: 0, attempt: 0, revealed: [], eligible: [], bids: new Map(), result: null
  };
}

export function openBidding(a, rng) {
  if (a.eligible.length === 0) {
    a.round++;
    a.attempt = 0;
    a.eligible = [...a.seats];
    // Only sold racers leave the pool. Unsold racers can reappear next round.
    a.revealed = shuffleArray(a.pool, rng).slice(0, a.seats.length + 2);
  } else {
    a.revealed = a.revealed.filter(id => a.pool.includes(id));
  }
  a.auctionId = generateId('bid');
  a.attempt++;
  a.bids.clear();
  a.result = null;
}

function limit(a, id) {
  return a.budgets.get(id) - (TOTAL_RACES - a.round);
}

export function recordBid(a, id, { auctionId, racerId, amount }) {
  if (auctionId !== a.auctionId) throw new Error('竞拍已过期，请按当前轮次出价');
  if (!a.eligible.includes(id)) throw new Error('本轮已竞得选手');
  if (a.bids.has(id)) throw new Error('本次已出价');
  if (!a.revealed.includes(racerId)) throw new Error('请从本次候选选手中选择');
  const max = limit(a, id);
  if (!Number.isInteger(amount) || amount < 1 || amount > max) {
    throw new Error(`请出价 1–${max} 金币，后续轮次须保留 ${TOTAL_RACES - a.round} 金币`);
  }
  a.bids.set(id, { racerId, amount });
}

export function auctionView(a, id) {
  if (!a) return null;
  const eligible = !a.result && a.eligible.includes(id);
  return {
    auctionId: a.auctionId, round: a.round, totalRounds: TOTAL_RACES, attempt: a.attempt,
    revealed: a.revealed.map(racerId => RACER_MAP[racerId]),
    eligibleCount: a.result ? a.result.bids.length : a.eligible.length,
    submittedCount: a.bids.size, myBudget: a.budgets.get(id) ?? null,
    reserve: TOTAL_RACES - a.round, maxBid: eligible ? limit(a, id) : 0,
    canBid: eligible && !a.bids.has(id), myBid: a.bids.get(id) ?? null,
    result: a.result
  };
}

export function settleBids(a, rosters, rng) {
  // Always iterate by seat. Neither the tie draw nor the public list uses arrival order.
  const bids = a.eligible.map(playerId => {
    if (!a.bids.has(playerId)) {
      const racerId = a.revealed[Math.floor(rng() * a.revealed.length)];
      a.bids.set(playerId, { racerId, amount: 1 });
    }
    return { playerId, ...a.bids.get(playerId), won: false, tied: false };
  });
  for (const racerId of a.revealed) {
    const group = bids.filter(b => b.racerId === racerId);
    if (!group.length) continue;
    const high = Math.max(...group.map(b => b.amount));
    const top = group.filter(b => b.amount === high);
    for (const b of top) b.tied = top.length > 1;
    const winner = top.length === 1 ? top[0] : top[Math.floor(rng() * top.length)];
    winner.won = true;
    a.budgets.set(winner.playerId, a.budgets.get(winner.playerId) - high);
    rosters.get(winner.playerId).push({
      racerId, used: false, satOutLastRace: false, pickedBatch: a.round
    });
    a.pool.splice(a.pool.indexOf(racerId), 1);
  }
  a.eligible = bids.filter(b => !b.won).map(b => b.playerId);
  a.result = {
    auctionId: a.auctionId, round: a.round, attempt: a.attempt, bids,
    remainingCount: a.eligible.length
  };
  return a.result;
}

// Private bidding preferences only. Never change the racers' actual effects or rarity.
// Heuristics for reliable scoring, movement and situational abilities pending the audit.
const valuation = {
  swift_rabbit: 8, grandpa_turtle: 4, spring_shoes: 8, unlucky_egg: 7,
  banana_peel: 7, magnet_monster: 7, bulldozer: 6, exchange_student: 6,
  lucky_star: 5, oracle: 6, gambler: 6, twins: 7, sisyphus: 9, scavenger: 5,
  mystery_egg: 8, giant_baby: 6, shadow: 8, rubber_band: 7, roadblock: 5,
  cheerleader: 8, jinx_crow: 4, portal_cat: 6, goalkeeper: 5, benchwarmer: 9,
  snail_express: 8, rocket_duck: 6, sleepy_bear: 5, mirror_fox: 5, pogo_frog: 4,
  cactus_pal: 4, wind_kite: 7, bubble_crab: 4, disco_owl: 6, iron_dwarf: 5,
  gold_piggy: 5, confetti_bee: 6,
  cupid: 7, postman: 7, cheer_captain: 7, shadow_clone: 7, gardener: 6, courier: 6
};
const noise = { easy: [4, 7], normal: [2, 4], hard: [0.6, 1.5] };

// Inputs intentionally exclude other players' budgets, bids and submission order.
export function botBid({ auctionId, round, attempt, revealed, myBudget, maxBid }, level, rng) {
  const [error, jitter] = noise[level];
  const vary = amplitude => (rng() * 2 - 1) * amplitude;
  const ranking = revealed.map(({ id }) => ({
    id, value: Math.max(1, (valuation[id] ?? 5) + vary(error)), tie: rng()
  })).sort((x, y) => y.value - x.value || x.tie - y.tie);
  const tier = Math.min(attempt - 1, ranking.length - 1);
  const target = ranking[tier];
  const weights = [34, 28, 22, 16];
  const allocation = myBudget * weights[round - 1] / weights.slice(round - 1).reduce((s, w) => s + w);
  const price = Math.round(target.value * allocation / 8 + vary(jitter));
  return { auctionId, racerId: target.id, amount: Math.min(maxBid, Math.max(1, price)) };
}
