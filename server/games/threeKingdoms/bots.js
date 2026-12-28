import { cardByType } from './catalog.js';
import { pick } from './rules.js';

const keep = {peach:10,dodge:8,nullify:7,slash:6,wine:5,fire:5,duel:4};
const hostile = new Set(['slash','duel','fire','flood','steal','demolish','detain']);

// The entire strategy runs on a serializable player snapshot. Unknown sides
// are estimated from public actions against the lord, never looked up.
export function botCommand(view,rng) {
  const {phase,me:{id},threeKingdoms:v} = view;
  const {self,seats,prompt,lordId} = v;
  if (!self?.legal.length) return null;
  const allowed = self.legal;
  const pass = allowed.find(a=>a.action==='pass');
  const mine = seats.find(p=>p.playerId===id);
  const role = self.role;
  const live = seats.filter(p=>p.alive);
  const hand = self.hand;
  const typeOf = cmd => hand.find(c=>c.id===cmd.cardId)?.type;
  const best = (list,score) => list.map(a=>({a,score:score(a)})).sort((a,b)=>b.score-a.score)[0]?.a;
  const protectLord = role === 'loyalist' || (role === 'spy' && live.length>2);
  const ally = target => target === id || (protectLord && target === lordId);
  if (phase === 'SELECT_GENERAL') {
    return pick(allowed,rng);
  }
  if (phase === 'DISCARD') {
    const order = hand.slice().sort((a,b)=>(keep[a.type]??2)-(keep[b.type]??2));
    return {action:'discard',cardIds:order.slice(0,self.discardCount).map(c=>c.id)};
  }
  if (phase === 'HARVEST') {
    return best(allowed,a=>keep[v.market.find(c=>c.id===a.cardId)?.type]??3);
  }
  const response = allowed.find(a=>a.action==='respond');
  if (phase === 'DYING') {
    if (!response || !ally(prompt.targetId)) return pass;
    return allowed.find(a=>typeOf(a)==='wine') ?? response;
  }
  if (phase === 'COUNTER') {
    if (prompt.sourceId === id || !response) return pass;
    if (hostile.has(prompt.cardType) && ally(prompt.targetId)) return response;
    if (prompt.cardType === 'arrows' && (mine.hp<=2 || !hand.some(c=>c.type==='dodge'))) return response;
    return pass;
  }
  if (phase === 'RESPOND') {
    if (prompt.reason === 'flood') {
      return allowed.find(a=>a.zone?.endsWith('Horse')) ?? (mine.hp<=2 ? allowed[1] : pass) ?? pass;
    }
    if (prompt.reason === 'borrow' && ally(prompt.targetId)) return pass;
    return response ?? pass;
  }

  function enemyScore(target) {
    if (!target || ally(target)) return -100;
    if (target === lordId) return 35;
    const seat = seats.find(p=>p.playerId===target);
    const suspicion = v.events.filter(e=>e.playerId===target && e.targetId===lordId &&
      (e.type==='damage' || e.type==='play' && hostile.has(e.cardType))).length;
    return 8 - seat.hp + (role === 'rebel' ? -5 : 5) * suspicion;
  }
  const canSlash = allowed.some(a=>typeOf(a)==='slash' && enemyScore(a.targetId)>0);
  const score = a => {
    if (a.action === 'end_play') return 0;
    const type = typeOf(a);
    const card = cardByType[type];
    if (type === 'peach') return 105;
    if (type === 'wine') return canSlash ? 90 : -1;
    if (card.slot) {
      const installed = mine.equipment[card.slot];
      if (!installed) return 85;
      if (type === 'twin' && v.attackUsed===1 && hand.some(c=>c.type==='slash')) return 72;
      if (card.range > mine.range) return 63;
      return -1;
    }
    if (type === 'garden') return mine.hp < mine.maxHp && (mine.hp<2 || role!=='rebel') ? 46 : -1;
    if (type === 'harvest') return 40;
    if (type === 'arrows') return protectLord && seats.find(p=>p.playerId===lordId).hp<=1 ? -1 : 30;
    if (type === 'storm') return role==='rebel' && mine.hp>=3 ? 1 : -1;
    if (type === 'borrow') return enemyScore(a.victimId) + 18;
    if (['detain','storm'].includes(a.zone)) return ally(a.targetId) ? 62 : -1;
    if (type === 'duel' && mine.hp<=1 && !hand.some(c=>c.type==='slash')) return -1;
    const threat = enemyScore(a.targetId);
    if (threat<=0) return -1;
    return threat + ({steal:40,demolish:32,fire:28,flood:26,slash:24,duel:13,detain:10}[type] ?? 0)
      + (a.zone==='armor' ? 3 : 0) + rng();
  };
  return best(allowed,score);
}
