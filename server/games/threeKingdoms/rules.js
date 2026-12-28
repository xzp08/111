import { randomUUID } from 'node:crypto';
import { cardByType, cards, distributions, slots } from './catalog.js';

export const red = card => card.suit === 'heart' || card.suit === 'diamond';
export const pick = (pool, rng) => pool[Math.floor(rng() * pool.length)];
export const findSeat = (s, id) => s.seats.find(p => p.id === id);
export const living = s => s.seats.filter(p => p.alive);
export const equipmentSlots = p => slots.filter(key => p.equipment[key]);
export const hasDelay = (p, type) => p.delays.some(card => card.type === type);
export const range = p => cardByType[p?.equipment.weapon?.type]?.range ?? 1;
export const attackLimit = p => p?.equipment.weapon?.type === 'twin' ? 2 : 1;

export function shuffle(list, rng) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function newDeck(rng) {
  // Instance ids have no relationship to deck position. Assign suits/ranks
  // separately from card types so every type can have either colour.
  const types = shuffle(cards.flatMap(c => Array(c.count).fill(c.type)), rng);
  const suits = ['spade','heart','club','diamond'];
  return shuffle(types.map((type, i) => ({
    id: randomUUID(), type, suit: suits[i % 4], rank: 1 + Math.floor(i / 4) % 13
  })), rng);
}

export function prepareStart(room, ctx) {
  const n = room.players.length;
  if (!distributions[n] || new Set(room.players.map(p => p.id)).size !== n) {
    throw new Error('三国风云需要 5–8 个不同座位');
  }
  const roles = Object.entries(distributions[n]).flatMap(([role,count]) => Array(count).fill(role));
  if (roles.length !== n) throw new Error('身份数量与座位不符');
  return shuffle(roles,ctx.rng);
}

// Rotate before filtering so the next seat is well-defined after a death.
export function clockwise(s, p, include = true) {
  const i = s.seats.indexOf(p);
  return [...s.seats.slice(i + (include ? 0 : 1)), ...s.seats.slice(0, i)].filter(q => q.alive);
}

export function distance(s, from, to) {
  const ring = living(s);
  const a = ring.indexOf(from), b = ring.indexOf(to);
  if (a < 0 || b < 0 || a === b) return Infinity;
  const gap = Math.abs(a - b);
  return Math.max(1, Math.min(gap, ring.length - gap) -
    Number(Boolean(from.equipment.offHorse)) + Number(Boolean(to.equipment.defHorse)));
}

export function outcome(s) {
  const alive = living(s);
  if (!alive.some(p => p.role === 'lord')) {
    return alive.length === 1 && alive[0].role === 'spy'
      ? {winnerTeam:'spy',reason:'last_spy'} : {winnerTeam:'rebels',reason:'lord_fallen'};
  }
  if (!alive.some(p => p.role === 'rebel' || p.role === 'spy')) {
    return {winnerTeam:'court',reason:'court_safe'};
  }
  return null;
}

export function won(role, team) {
  if (!team) return null;
  return team === (role === 'spy' ? 'spy' : role === 'rebel' ? 'rebels' : 'court');
}

export function zones(p) {
  return [...(p.hand.length ? ['hand'] : []), ...equipmentSlots(p), ...p.delays.map(c => c.type)];
}

export function playOptions(s, actor) {
  const options = [{action:'end_play'}];
  const others = clockwise(s,actor,false);
  for (const card of actor.hand) {
    const {type,id:cardId} = card;
    const add = (target,extra) => options.push({
      action:'play_card',cardId,...(target && {targetId:target.id}),...extra
    });
    switch (type) {
      case 'slash':
        if (s.attackUsed < attackLimit(actor)) {
          for (const p of others) if (distance(s,actor,p) <= range(actor)) add(p);
        }
        break;
      case 'dodge':
      case 'nullify': break;
      case 'peach': if (actor.hp < actor.maxHp) add(); break;
      case 'wine': if (!s.drank) add(); break;
      case 'storm': if (!hasDelay(actor,type)) add(); break;
      case 'garden': if (living(s).some(p => p.hp < p.maxHp)) add(); break;
      case 'detain':
        for (const p of others) if (!hasDelay(p,type)) add(p);
        break;
      case 'duel':
      case 'flood':
      case 'fire':
        for (const p of others) add(p);
        break;
      case 'demolish':
      case 'steal':
        for (const p of others) {
          if (type === 'steal' && distance(s,actor,p) > 1) continue;
          for (const zone of zones(p)) add(p,{zone});
        }
        break;
      case 'borrow':
        for (const p of others.filter(p => p.equipment.weapon)) {
          for (const victim of clockwise(s,p,false)) {
            if (distance(s,p,victim) <= range(p)) add(p,{victimId:victim.id});
          }
        }
        break;
      default: add(); // equipment and whole-table tricks
    }
  }
  return options;
}

// Legal options only consult the actor's hand and public information. Even an
// empty hand gets the same public response window. No target hand id is needed.
export function legal(s,p) {
  const w = s.window;
  if (!w || !p?.alive || (w.phase !== 'COUNTER' && w.actorId !== p.id)) return [];
  if (w.phase === 'COUNTER' && s.passed.has(p.id)) return [];
  const responses = (...types) => [
    {action:'pass'},
    ...p.hand.filter(c => types.includes(c.type)).map(c => ({action:'respond',cardId:c.id}))
  ];
  switch (w.phase) {
    case 'SELECT_GENERAL': return s.candidates.map(generalId => ({action:'choose_general',generalId}));
    case 'PLAY': return playOptions(s,p);
    case 'DISCARD': return [{action:'discard'}];
    case 'COUNTER': return responses('nullify');
    case 'RESPOND':
      if (w.reason === 'flood') return [
        {action:'pass'}, ...equipmentSlots(p).map(zone=>({action:'shed_equipment',zone}))
      ];
      return responses(['duel','borrow'].includes(w.reason) ? 'slash' : 'dodge');
    case 'DYING': return responses('peach', ...(w.targetId === p.id ? ['wine'] : []));
    case 'HARVEST': return s.market.map(c => ({action:'take_card',cardId:c.id}));
    default: return [];
  }
}

// Return the server's own command object. Never pass client-supplied damage,
// source, skill flags, public card data or additional targets to the resolver.
export function validated(s,p,action,params) {
  const options = legal(s,p);
  if (action === 'discard' && options[0]?.action === 'discard') {
    const ids = params.cardIds;
    if (!Array.isArray(ids) || ids.length !== p.hand.length - p.hp ||
      new Set(ids).size !== ids.length || !ids.every(id => p.hand.some(c => c.id === id))) {
      throw new Error('请按手牌上限弃置足量且不重复的本人手牌');
    }
    return {action,cardIds:ids.slice()};
  }
  const fields = ['cardId','targetId','victimId','zone','generalId','cardIds'];
  const command = options.find(option => option.action === action &&
    fields.every(key => params[key] === option[key]));
  if (!command) throw new Error('当前不能如此操作，请检查时机、目标、距离、手牌与次数');
  return command;
}
