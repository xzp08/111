import { payout } from './rules.js';

export const STYLES = ['cautious', 'wild', 'analyst'];

// No reference to the authoritative deck. Subtract only the public cards.
export function nextOdds(cards, total, known = null) {
  const count = Array(10).fill(4);
  for (const card of cards) count[card.value - 1]--;
  const values = known == null ? count.flatMap((n, i) => Array(n).fill(i + 1)) : [known];
  const safe = values.filter(v => total + v <= 21).length / values.length;
  return { safe, values };
}

function exposure(t, id, stake, points) {
  return payout(stake, points, t.event.id, t.comebackIds.includes(id), t.self.insured);
}

// Estimate the fraction of ordered starting pairs for which stopping or
// taking one more card gives a positive expected return at the minimum stake.
export function openingProspects(t, id) {
  const cards = Array.from({ length: 40 }, (_, i) => 1 + Math.floor(i / 4));
  const stake = t.minimum;
  const returns = Array.from({ length: 31 }, (_, total) => exposure(t, id, stake, total));
  let favorable = 0;
  for (let a = 0; a < cards.length; a++) {
    for (let b = 0; b < cards.length; b++) {
      if (a === b) continue;
      const total = cards[a] + cards[b];
      let sum = 0;
      for (let c = 0; c < cards.length; c++) if (c !== a && c !== b) sum += returns[total + cards[c]];
      if (Math.max(returns[total], sum / 38) + (t.event.id === 'red' ? 5 : 0) > stake) favorable++;
    }
  }
  return favorable / (40 * 39);
}

export function botBet(t, id, style, rng) {
  const chips = t.self.chips;
  if (chips < t.minimum) return chips === 0 ? 'spectate' : 'all';
  const options = t.betOptions.filter(n => n <= chips);
  if (style === 'wild') return rng() < 0.70 ? 'all' : options.at(-1);
  if (style === 'cautious') return t.minimum === 10 && chips >= 20 && rng() < 0.45 ? 20 : t.minimum;
  const chance = openingProspects(t, id);
  const target = chips * (0.08 + 0.48 * chance) * (0.85 + 0.3 * rng());
  // Use the nearest affordable chip denomination, breaking ties downward.
  return options.reduce((best, n) => Math.abs(n - target) < Math.abs(best - target) ? n : best);
}

export function botChoice(t, id, style) {
  if (style !== 'analyst') return t.total >= (style === 'wild' ? 20 : 17) ? 'stop' : 'continue';
  const stake = t.seats.find(p => p.playerId === id).bet;
  const { safe, values } = nextOdds(t.cards, t.total, t.self.peek);
  if (safe === 0) return 'stop';
  const current = exposure(t, id, stake, t.total);
  const next = values.reduce((sum, v) => sum + exposure(t, id, stake, t.total + v), 0) / values.length;
  const redOdds = (20 - t.cards.filter(c => c.color === 'red').length) / (40 - t.cards.length);
  const bonus = t.event.id === 'red' ? redOdds * 5 : 0;
  return (safe === 1 && t.total <= 16) || next + bonus > current ? 'continue' : 'stop';
}

export function botTrick(t, id, style, rng) {
  for (const { id: cardId, type } of t.self.tricks) {
    if (type === 'peek' && t.total >= 12) return { cardId };
    if (type === 'swap' && t.self.peek && t.self.peek + t.total > 21) return { cardId };
    if ((type === 'insurance' || type === 'follow') && t.total >= 12 && t.total < 20) return { cardId };
    if (type === 'pressure' && (style === 'wild' || t.total >= 16)) {
      const targets = t.seats.filter(p => p.playerId !== id && p.status === 'active' && p.chips > 0);
      if (targets.length) return { cardId, targetId: targets[Math.floor(rng() * targets.length)].playerId };
    }
  }
  return null;
}
