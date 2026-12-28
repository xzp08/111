import { cardByType } from './catalog.js';
import { clockwise, findSeat, hasDelay, red } from './rules.js';
import { attack, damage, dodge } from './combat.js';
import { step, note, skill, take, top, draw, give, judge, respond, recover, removeZone } from './table.js';

function harmful(type,c) {
  return type === 'detain' ? !red(c) : c.suit === 'spade' && c.rank <= 6;
}

export function* delayed(s,p) {
  while (p.alive && p.delays.length && !s.result) {
    const card = p.delays.shift();
    let bad = harmful(card.type,judge(s,p,card.type));
    if (bad && skill(s,p,'zhugeliang')) bad = harmful(card.type,judge(s,p,card.type));
    if (card.type === 'detain') {
      s.skipPlay = bad;
      if (bad) note(s,'skip',p,null,p.name+'因困宴跳过出牌。');
    } else if (bad) {
      yield* damage(s,p,null,3,'storm');
    } else {
      const next = clockwise(s,p,false).find(q => !hasDelay(q,'storm'));
      if (next) {
        next.delays.push(card);
        note(s,'transfer',p,next,'雷驿移至'+next.name+'面前。',{cardType:'storm'});
        continue;
      }
    }
    s.discard.push(card);
  }
}

function* duel(s,a,b) {
  let actor = b, opponent = a;
  for (;;) {
    const cmd = yield step('RESPOND',actor,'duel',opponent,actor,'duel');
    if (cmd.action === 'pass') return yield* damage(s,actor,opponent,1,'duel');
    respond(s,actor,cmd.cardId);
    [actor,opponent] = [opponent,actor];
  }
}

function* harvest(s,p) {
  const order = clockwise(s,p);
  for (let i=0;i<order.length;i++) {
    const c = top(s);
    if (c) s.market.push(c);
  }
  for (const q of order) {
    if (!s.market.length) break;
    const cmd = yield step('HARVEST',q,null,p,q,'harvest');
    const chosen = take(s.market,cmd.cardId);
    give(q,chosen);
    note(s,'harvest',q,null,q.name+'从五谷取走'+cardByType[chosen.type].name+'。',{cardType:chosen.type});
  }
}

function* trick(s,p,target,cmd,type) {
  if (['fire','flood'].includes(type) && skill(s,p,'zhouyu')) draw(s,p,2);
  switch (type) {
    case 'fire':
      return yield* damage(s,target,p,red(judge(s,p,type)) ? 2 : 1,type);
    case 'flood': {
      const reply = yield step('RESPOND',target,'flood',p,target,type);
      if (reply.action === 'pass') return yield* damage(s,target,p,1,type);
      const dropped = removeZone(s,target,reply.zone);
      s.discard.push(dropped);
      note(s,'discard',target,null,target.name+'弃去'+cardByType[dropped.type].name+'挡下水淹。',{cardType:dropped.type});
      return;
    }
    case 'borrow': {
      const victim = findSeat(s,cmd.victimId);
      const reply = yield step('RESPOND',target,'borrow',p,victim,type);
      if (reply.action === 'pass') {
        const weapon = removeZone(s,target,'weapon');
        give(p,weapon);
        note(s,'transfer',target,p,target.name+'将武器交给'+p.name+'。');
        return;
      }
      const slash = respond(s,target,reply.cardId);
      return yield* attack(s,target,victim,slash,true);
    }
    case 'steal':
    case 'demolish': {
      const card = removeZone(s,target,cmd.zone);
      if (type === 'steal') give(p,card);
      else s.discard.push(card);
      // The other hand is sampled only after resolution. Its identity never
      // becomes public through command ids, event metadata or the discard log.
      const zone = cmd.zone === 'hand' ? '一张手牌' : cardByType[card.type].name;
      note(s,'transfer',p,target,p.name+(type === 'steal'?'获得':'拆去')+target.name+'的'+zone+'。');
      return;
    }
    case 'duel': return yield* duel(s,p,target);
    case 'arrows':
      for (const q of clockwise(s,p,false)) {
        if (s.result) break;
        if (q.alive && !(yield* dodge(s,p,q,type))) yield* damage(s,q,p,1,type);
      }
      return;
    case 'garden':
      for (const q of clockwise(s,p)) recover(s,q);
      return;
    case 'harvest': return yield* harvest(s,p);
    default: throw new Error('未知锦囊');
  }
}

export function* play(s,p,cmd) {
  const card = take(p.hand,cmd.cardId);
  const def = cardByType[card.type];
  const target = findSeat(s,cmd.targetId);
  const victim = findSeat(s,cmd.victimId);
  const recipient = target ? '向'+target.name : '';
  note(s,'play',p,target,p.name+recipient+'打出'+def.name+(victim?'，指向'+victim.name:'')+'。',{
    cardType:card.type, ...(victim && {victimId:victim.id}), ...(cmd.zone && {zone:cmd.zone})
  });
  if (def.kind === 'equipment') {
    const old = p.equipment[def.slot];
    if (old) s.discard.push(old);
    p.equipment[def.slot] = card;
    if (skill(s,p,'sunquan')) draw(s,p,old ? 2 : 1);
    return;
  }
  // Leave the resolving card out of the discard pile during nested windows.
  if (def.kind === 'basic') {
    if (card.type === 'slash') yield* attack(s,p,target,card);
    if (card.type === 'peach') recover(s,p);
    if (card.type === 'wine') s.drank = s.wine = true;
  } else {
    const counter = yield step('COUNTER',null,'counter',p,target ?? (card.type === 'storm' ? p : null),card.type);
    if (counter.action === 'respond') {
      const canceler = findSeat(s,counter.playerId);
      respond(s,canceler,counter.cardId);
      note(s,'cancel',canceler,p,def.name+'已被抵消。',{cardType:card.type});
      if (canceler !== p && skill(s,p,'simayi')) draw(s,p,2);
    } else if (def.kind === 'delay') {
      (target ?? p).delays.push(card);
      return;
    } else {
      yield* trick(s,p,target,cmd,card.type);
    }
  }
  s.discard.push(card);
}
