import { associations } from './cards.js';

const pick = (cards, rng) => cards[Math.floor(rng() * cards.length)];

// All decisions use exactly one seat's serialized game view. No room, roles map
// or shuffled deck is available to this module.
export function botAction(view, rng) {
  const { self, table, boards, changedBoardIds } = view.midnight;
  if (!self) return null;
  const others = table.filter(t => t.playerId !== view.me.id);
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
      const idx = view.phase === 'HINT'
        ? boards.findIndex(b => b.optionIndex === null)
        : boards.findIndex((b, i) => b.optionIndex !== best[i] && !changedBoardIds.includes(b.id));
      if (idx < 0) return { action: 'finish_revision' };
      return { action: 'mark_board', boardId: boards[idx].id, optionIndex: best[idx] };
    }
    case 'WITNESS':
      return self.role === 'killer' ? { action: 'guess_witness', targetId: pick(others, rng).playerId } : null;
    case 'DISCUSS': {
      if (!self.canAccuse) return null;
      // Weighted sampling among plausible combinations. A witness knows
      // which seat to consider but still infers both cards from the boards.
      const candidates = [];
      for (const seat of others) {
        if (self.role === 'witness' && self.killerId !== seat.playerId) continue;
        for (const w of seat.weapons) for (const c of seat.clues) {
          const tags = associations(w.id, c.id);
          const weight = tags.reduce((v, t, i) => v * (boards[i].optionIndex === t ? (i < 2 ? 5 : 2) : 1), 1);
          candidates.push({ weight, suspectId: seat.playerId, weaponId: w.id, clueId: c.id });
        }
      }
      let ticket = rng() * candidates.reduce((sum, c) => sum + c.weight, 0);
      for (const { weight, ...guess } of candidates) {
        ticket -= weight;
        if (ticket < 0) return { action: 'accuse', ...guess };
      }
    }
  }
  return null;
}

// Share the phrase pool across roles so a particular line cannot identify a killer.
export function botPhrase(view, rng) {
  const { self, phrases } = view.midnight;
  const misleading = ['killer', 'accomplice'].includes(self.role);
  const pool = misleading && rng() < 0.7 ? [0, 1, 2] : phrases.map((_, i) => i);
  return { action: 'discuss', phraseIndex: pick(pool, rng) };
}
