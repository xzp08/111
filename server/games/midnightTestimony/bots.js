import { associations } from './cards.js';
import { isInvestigator } from './roles.js';

const pick = (cards, rng) => cards[Math.floor(rng() * cards.length)];

// Strategies only receive the same view as the player. In particular there is
// no hidden role map, drawer, known solution or other player's badge state.
export function botAccusation(view, rng) {
  const { self, table, boards, boardHistory } = view.midnight;
  if (!self?.canAccuse) return null;
  if (!isInvestigator(self.role)) {
    return view.phase === 'FINAL_ACCUSE' ? { action: 'pass_accusation' } : null;
  }
  const evidence = [...boards, ...boardHistory];
  const candidates = [];
  for (const seat of table) {
    if (seat.playerId === view.me.id || self.accompliceId === seat.playerId) continue;
    if (self.role === 'witness' && self.killerId !== seat.playerId) continue;
    for (const w of seat.weapons) for (const c of seat.clues) {
      const tags = associations(w.id, c.id);
      const weight = evidence.reduce((score, board) => {
        if (board.optionIndex !== tags[board.id]) return score;
        return score * (['cause', 'place'].includes(board.id) || board.name === self.clueCategory ? 5 : 2);
      }, 1);
      candidates.push({ weight, suspectId: seat.playerId, weaponId: w.id, clueId: c.id });
    }
  }
  let ticket = rng() * candidates.reduce((sum, c) => sum + c.weight, 0);
  for (const { weight, ...guess } of candidates) {
    ticket -= weight;
    if (ticket < 0) return { action: 'accuse', ...guess };
  }
  return null;
}

export function botAction(view, rng) {
  const { self, table, boards, changedBoardIds, round } = view.midnight;
  if (!self) return null;
  switch (view.phase) {
    case 'TRUTH': {
      if (self.role !== 'killer') return null;
      const seat = table.find(t => t.playerId === view.me.id);
      return { action: 'choose_truth', weaponId: pick(seat.weapons, rng).id, clueId: pick(seat.clues, rng).id };
    }
    case 'HINT':
    case 'REVISE': {
      if (self.role !== 'coroner') return null;
      const best = associations(self.truth.weaponId, self.truth.clueId);
      if (view.phase === 'HINT') {
        const next = boards.find(b => b.optionIndex === null);
        return { action: 'mark_board', boardId: next.id, optionIndex: best[next.id] };
      }
      const choices = boards.filter(b => b.id !== 'cause' && !changedBoardIds.includes(b.id));
      const old = choices.find(b => b.optionIndex !== best[b.id]) ?? pick(choices, rng);
      const replacementId = self.nextBoard.id;
      return { action: 'mark_board', boardId: old.id, replacementId, optionIndex: best[replacementId] };
    }
    case 'WITNESS': {
      if (self.role !== 'killer') return null;
      const others = table.filter(t => t.playerId !== view.me.id);
      return { action: 'guess_witness', targetId: pick(others, rng).playerId };
    }
    case 'DISCUSS':
      if (round < 3) return null;
      return botAccusation(view, rng);
    case 'FINAL_ACCUSE':
      return botAccusation(view, rng);
    default:
      return null;
  }
}

// Share generic lines across roles. No names, cards or combinations appear.
export function botPhrase(view, rng) {
  const { self, phrases } = view.midnight;
  if (view.phase !== 'DISCUSS' || !self || self.role === 'coroner') return null;
  const misleading = ['killer', 'accomplice'].includes(self.role);
  const pool = misleading && rng() < 0.7 ? [0, 1, 2] : phrases.map((_, i) => i);
  return { action: 'discuss', phraseIndex: pick(pool, rng) };
}
