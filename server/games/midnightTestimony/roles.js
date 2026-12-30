import { shuffle } from './cards.js';

// Both witnesses have investigation badges. Only the primary witness can flip a solved case.
export const isWitness = role => role === 'witness';
export const isInvestigator = role => ['investigator', 'witness', 'second_witness'].includes(role);

function expectedRoles(n) {
  if (!Number.isInteger(n) || n < 4 || n > 10) throw new Error('午夜证词需要 4–10 人');
  const order = ['coroner', 'killer'];
  if (n >= 5) order.push('witness');
  if (n >= 6) order.push('accomplice');
  if (n >= 5) order.push('second_witness');
  while (order.length < n) order.push('investigator');
  return order;
}

// Check the uncollapsed assignments: a Map constructed up front would silently
// overwrite a duplicate seat. No public game state has changed at this point.
export function validateRoles(players, assignments) {
  const available = new Set(players.map(p => p.id));
  const remaining = expectedRoles(players.length);
  const roles = new Map();
  for (const [id, role] of assignments) {
    const slot = remaining.indexOf(role);
    if (!id || !available.delete(id) || slot < 0) throw new Error('身份重复或分配无效，无法开局');
    roles.set(id, role);
    remaining.splice(slot, 1);
  }
  if (available.size || remaining.length) throw new Error('有玩家未获得身份，无法开局');
  return roles;
}

export function prepareStart(room, ctx) {
  const { players, lastCoroner, settings } = room;
  const order = expectedRoles(players.length);
  const previous = players.findIndex(p => p.id === lastCoroner);
  const designated = settings.coronerId;
  let coroner;
  if (designated !== null) {
    coroner = players.find(p => p.id === designated);
    if (!coroner) throw new Error('指定的验尸官不在座，无法开局');
  } else if (previous >= 0) {
    coroner = players[(previous + 1) % players.length];
  } else {
    const candidates = shuffle(players, ctx.rng);
    coroner = candidates.find(p => !p.isBot) ?? candidates[0];
  }
  const pool = shuffle(players.filter(p => p !== coroner), ctx.rng);
  const seats = [coroner, ...pool.filter(p => !p.isBot), ...pool.filter(p => p.isBot)];
  return validateRoles(players, seats.map((p, i) => [p.id, order[i]]));
}

export function privateKnowledge(s, role) {
  if (role === 'witness') return { killerId: s.killerId };
  if (role === 'second_witness') {
    if (s.roles.size === 5) {
      return {
        roleText: '第二目击者 · 你只知道真实线索对应的场景板类别，不知道具体牌、位置或凶手。',
        ...(s.truth ? { clueCategory: s.clueCategory } : {})
      };
    }
    return {
      roleText: '第二目击者 · 你只知道共犯是谁，不知道凶手、凶器或线索。',
      accompliceId: s.accompliceId
    };
  }
  if (['coroner', 'killer', 'accomplice'].includes(role)) {
    return { killerId: s.killerId, ...(s.truth ? { truth: { ...s.truth } } : {}) };
  }
  return {};
}
