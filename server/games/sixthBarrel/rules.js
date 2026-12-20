export const HAND_SIZE = 10;
export const SERIES_LIMIT = 66;
const DECK_SIZE = 104;

export function penalty(card) {
  if (card === 55) return 7;
  if (card % 11 === 0) return 5;
  if (card % 10 === 0) return 3;
  if (card % 5 === 0) return 2;
  return 1;
}

export const rowPoints = row => row.reduce((sum, card) => sum + penalty(card), 0);

export function cheapestRow(rows) {
  const points = rows.map(rowPoints);
  return points.indexOf(Math.min(...points));
}

// Re-evaluate after every placement, including a replacement of an entire row.
export function targetRow(rows, card) {
  let best = -1;
  for (const [index, row] of rows.entries()) {
    const tail = row.at(-1);
    if (tail < card && (best < 0 || tail > rows[best].at(-1))) best = index;
  }
  return best;
}

export function validateDeal({ hands, rows }, count) {
  if (!Array.isArray(hands) || hands.length !== count ||
      !hands.every(hand => Array.isArray(hand) && hand.length <= HAND_SIZE)) {
    throw new Error('请按座次提供每人 0–10 张手牌');
  }
  if (!Array.isArray(rows) || rows.length !== 4 ||
      !rows.every(row => Array.isArray(row) && row.length >= 1 && row.length <= 5 &&
        row.every((card, i) => !i || card > row[i - 1]))) {
    throw new Error('请提供四排各 1–5 张严格升序的牌');
  }
  const cards = [...rows.flat(), ...hands.flat()];
  if (cards.some(card => !Number.isInteger(card) || card < 1 || card > DECK_SIZE) ||
      cards.length !== new Set(cards).size || rows.flat().length + count * HAND_SIZE > DECK_SIZE) {
    throw new Error('牌号须为 1–104 的不重复整数，且能发满每人 10 张');
  }
  return { hands: hands.map(hand => [...hand]), rows: rows.map(row => [...row]) };
}

export function deal(seats, rng, preset) {
  const reserved = new Set(preset ? [...preset.hands.flat(), ...preset.rows.flat()] : []);
  const deck = Array.from({ length: DECK_SIZE }, (_, i) => i + 1).filter(card => !reserved.has(card));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const rows = preset?.rows ?? Array.from({ length: 4 }, () => [deck.pop()]);
  for (const [i, player] of seats.entries()) {
    const hand = preset?.hands[i] ?? [];
    while (hand.length < HAND_SIZE) hand.push(deck.pop());
    player.hand = hand.sort((a, b) => a - b);
  }
  return rows;
}

function combinations(n, k) {
  if (k < 0 || k > n) return 0;
  let result = 1;
  for (let i = 1; i <= k; i++) result = result * (n - i + 1) / i;
  return result;
}

// Model the other simultaneous plays as a sample without replacement from unseen cards.
// The actual choices (including changes to a row by a smaller forced choice) stay hidden.
export function expectedPenalty(row, card, known, opponents) {
  const unseen = DECK_SIZE - known.size;
  let between = 0;
  let points = 0;
  for (let n = row.at(-1) + 1; n < card; n++) {
    if (known.has(n)) continue;
    between++;
    points += penalty(n);
  }
  const average = between ? points / between : 0;
  let cost = 0;
  // After the sixth play replaces a row, each further five plays fill and replace it again.
  for (let k = 5 - row.length; k <= Math.min(opponents, between); k += 5) {
    const probability = combinations(between, k) * combinations(unseen - between, opponents - k)
      / combinations(unseen, opponents);
    const loss = k < 5 ? rowPoints(row) + k * average : 5 * average;
    cost += probability * loss;
  }
  return cost;
}

// No room, deck, opposing hands or pending submissions are available to the strategy.
export function botCard(level, hand, rows, seen, opponents, rng) {
  if (level === 'easy') return hand[Math.floor(rng() * hand.length)];
  const known = new Set([...seen, ...hand]);
  function risk(card) {
    const index = targetRow(rows, card);
    if (index < 0) return rowPoints(rows[cheapestRow(rows)]);
    const row = rows[index];
    if (level === 'hard') return expectedPenalty(row, card, known, opponents);
    if (row.length === 5) return rowPoints(row);
    // A safe row always costs less than one point. Prefer space, then a small gap.
    return (row.length + (card - row.at(-1)) / DECK_SIZE) / 5;
  }
  let best, lowest = Infinity;
  for (const card of hand) {
    const cost = risk(card);
    if (cost < lowest) {
      best = card;
      lowest = cost;
    }
  }
  return best;
}
