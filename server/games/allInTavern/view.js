import { NOTICE, payoutTable, ROUNDS } from './rules.js';

function publicSeat(p, betting) {
  // Borrowing while betting changes neither a visible balance nor a badge.
  const chips = betting ? p.openingChips : p.chips;
  const debt = betting ? p.openingDebt : p.debt;
  return {
    playerId: p.playerId, chips, debt, net: chips - debt,
    bet: p.bet, allIn: p.allIn, status: p.status, stopAt: p.stopAt,
    bonus: p.bonus, badges: p.badges, borrowed: !betting && p.borrowed
  };
}

export function getViewForPlayer(room, playerId) {
  const s = room.tavern;
  if (!s || room.status === 'lobby') return { tavern: null, serverNow: Date.now() };
  const p = s.seats.find(seat => seat.playerId === playerId);
  const self = p ? {
    chips: p.chips, debt: p.debt, borrowed: p.borrowed,
    pending: s.pending.get(playerId) ?? null, tricks: p.tricks.map(c => ({ ...c })),
    peek: p.peek, insured: p.insured, following: p.following, ghostTargetId: p.ghostTargetId
  } : null;
  return {
    serverNow: s.clock.now(),
    tavern: {
      notice: NOTICE, round: s.round, totalRounds: ROUNDS, turnId: s.turnId, deadlineAt: s.deadlineAt,
      minimum: s.betOptions[0], betOptions: s.betOptions, payouts: payoutTable(s.event.id),
      event: s.event, comebackIds: s.comebackIds, cards: [...s.cards], total: s.total,
      swapCount: s.swapCount, pressures: [...s.pressures],
      seats: s.seats.map(seat => publicSeat(seat, room.phase === 'BET')),
      submittedCount: s.pending.size, requiredCount: s.eligible.length, reveals: [...s.reveals],
      results: s.results, standings: s.standings, winnerIds: s.winnerIds, self
    }
  };
}
