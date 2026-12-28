import { randomUUID } from 'node:crypto';
import { cardByType, generalById } from './catalog.js';
import { equipmentSlots, shuffle } from './rules.js';

export function step(phase, actor = null, reason = null, source = null, target = null, cardType = null) {
  return {phase,actorId:actor?.id ?? null,reason,sourceId:source?.id ?? null,targetId:target?.id ?? null,cardType};
}

export function note(s,type,p,target,text,fields = {}) {
  const event = {seq:++s.eventId,type,playerId:p?.id ?? null,targetId:target?.id ?? null,text,...fields};
  s.events.push(event);
  if (s.events.length > 32) s.events.shift();
  s.log(text);
}

export function once(s,p,key) {
  const id = p.id + '/' + key;
  if (s.used.has(id)) return false;
  s.used.add(id);
  return true;
}

export function skill(s,p,generalId) {
  if (p.generalId !== generalId || !once(s,p,generalId)) return false;
  note(s,'skill',p,null,p.name + '发动「' + generalById[generalId].skill.name + '」。');
  return true;
}

export function take(cards,id) {
  const i = cards.findIndex(c => c.id === id);
  if (i < 0) throw new Error('所选牌已不在此处');
  return cards.splice(i,1)[0];
}

export function give(p,c) {
  // Do not carry an identifier from a public zone or a former owner's
  // private snapshot into the recipient's hand.
  p.hand.push({...c,id:randomUUID()});
}

export function top(s) {
  if (!s.deck.length && s.discard.length) {
    s.deck = shuffle(s.discard,s.rng);
    s.discard = [];
  }
  return s.deck.pop();
}

export function draw(s,p,count) {
  for (let i=0;i<count;i++) {
    const card = top(s);
    if (!card) return;
    give(p,card);
  }
}

export function removeZone(s,p,zone) {
  if (zone === 'hand' && p.hand.length) return p.hand.splice(Math.floor(s.rng()*p.hand.length),1)[0];
  if (Object.hasOwn(p.equipment,zone) && p.equipment[zone]) {
    const card = p.equipment[zone];
    p.equipment[zone] = null;
    return card;
  }
  const index = p.delays.findIndex(c => c.type === zone);
  if (index < 0) throw new Error('该区域已没有可移动的牌');
  return p.delays.splice(index,1)[0];
}

export function dropRandom(s,p) {
  if (p.hand.length) {
    s.discard.push(removeZone(s,p,'hand'));
    note(s,'discard',p,null,p.name + '随机弃去一张手牌。',{amount:1});
  }
}

export function clearInventory(s,p,includeDelays) {
  s.discard.push(...p.hand.splice(0));
  for (const slot of equipmentSlots(p)) s.discard.push(removeZone(s,p,slot));
  if (includeDelays) s.discard.push(...p.delays.splice(0));
}

export function recover(s,p) {
  if (!p.alive || p.hp >= p.maxHp) return;
  p.hp++;
  note(s,'heal',p,null,p.name+'回复一点体力。',{amount:1});
}

const suitName = {spade:'黑桃',heart:'红心',club:'梅花',diamond:'方块'};
export function judge(s,p,reason) {
  const c = top(s);
  if (!c) throw new Error('判定时牌堆为空');
  s.discard.push(c);
  note(s,'judge',p,null,p.name+'的'+cardByType[reason].name+'判定为'+suitName[c.suit]+c.rank+'。',{
    suit:c.suit,rank:c.rank,cardType:c.type
  });
  return c;
}

export function respond(s,p,id) {
  const c = take(p.hand,id);
  s.discard.push(c);
  note(s,'respond',p,null,p.name+'打出'+cardByType[c.type].name+'。',{cardType:c.type});
  return c;
}
