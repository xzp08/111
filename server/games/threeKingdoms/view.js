import { attackLimit, distance, findSeat, legal, living, range, won } from './rules.js';

function publicSeat(p) {
  return {
    playerId:p.id, alive:p.alive, role:p.alive && p.role !== 'lord' ? null : p.role,
    generalId:p.generalId, hp:p.hp, maxHp:p.maxHp, handCount:p.hand.length, range:range(p),
    equipment:Object.fromEntries(Object.entries(p.equipment).map(([k,c])=>[k,c ? {...c} : null])),
    delays:p.delays.map(c=>({...c}))
  };
}

function privateSeat(s,p) {
  if (!p) return null;
  const acting = s.window?.actorId === p.id;
  return {
    role:p.role, hand:p.hand.map(c=>({...c})), legal:legal(s,p),
    candidates:acting && s.window.phase === 'SELECT_GENERAL' ? [...s.candidates] : [],
    discardCount:acting && s.window.phase === 'DISCARD' ? Math.max(0,p.hand.length - p.hp) : 0,
    passed:s.passed.has(p.id), won:won(p.role,s.result?.winnerTeam)
  };
}

// No room/seat spreads: private role fields, timers, reserve cards, counters
// and the suspended resolution stack must never be serialized.
export function getViewForPlayer(room,id) {
  const s = room.kingdoms;
  if (!s || room.status === 'lobby') return {threeKingdoms:null,serverNow:Date.now(),currentPlayerId:null};
  const w = s.window;
  const live = living(s);
  const distances = Object.fromEntries(live.map(from=>[from.id,Object.fromEntries(
    live.filter(to=>to!==from).map(to=>[to.id,distance(s,from,to)])
  )]));
  return {
    serverNow:s.clock.now(), currentPlayerId:s.activeId,
    threeKingdoms:{
      turnId:s.turnId, deadlineAt:s.deadlineAt, turnNumber:s.turnNumber,
      lordId:s.lordId, activeId:s.activeId, actorId:w?.actorId ?? null,
      seats:s.seats.map(publicSeat), distances, drawCount:s.deck.length, discardCount:s.discard.length,
      market:s.market.map(c=>({...c})), attackUsed:s.attackUsed,
      attackLimit:attackLimit(findSeat(s,s.activeId)), wine:s.wine,
      prompt:{ reason:w?.reason ?? null,sourceId:w?.sourceId ?? null,targetId:w?.targetId ?? null,cardType:w?.cardType ?? null },
      submittedCount:s.passed.size, requiredCount:w?.phase === 'COUNTER' ? live.length : 0,
      events:s.events.map(e=>({...e})), winnerTeam:s.result?.winnerTeam ?? null,
      self:privateSeat(s,findSeat(s,id))
    }
  };
}
