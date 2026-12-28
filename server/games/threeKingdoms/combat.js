import { roles } from './catalog.js';
import { clockwise, distance, outcome, red } from './rules.js';
import {
  step, note, skill, once, draw, dropRandom, clearInventory, judge, respond, recover
} from './table.js';

function die(s,p,source) {
  p.alive = false;
  p.player.alive = false;
  clearInventory(s,p,true);
  note(s,'death',p,source,p.name+'阵亡，身份为'+roles[p.role]+'。');
  if (source?.alive && source !== p) {
    if (p.role === 'rebel') {
      draw(s,source,3);
      note(s,'reward',source,p,source.name+'击败反贼，摸三张。',{amount:3});
    } else if (source.role === 'lord' && p.role === 'loyalist') {
      clearInventory(s,source,false);
      note(s,'penalty',source,p,'主公误杀忠臣，弃去全部手牌和装备。');
    }
  }
  s.result = outcome(s);
}

function* rescue(s,p,source) {
  note(s,'dying',p,source,p.name+'濒死，从本人起顺位求救。');
  for (const helper of clockwise(s,p)) {
    while (p.hp <= 0) {
      const cmd = yield step('DYING',helper,'rescue',source,p);
      if (cmd.action === 'pass') break;
      respond(s,helper,cmd.cardId);
      recover(s,p);
      if (p.hp > 0) {
        if (helper !== p && skill(s,helper,'liubei')) draw(s,helper,1);
        return;
      }
    }
  }
  die(s,p,source);
}

export function* damage(s,p,source,amount,cause,bypass = false) {
  if (!p.alive || s.result) return;
  if (!bypass && p.equipment.armor?.type === 'scale' && once(s,p,'scale')) {
    amount--;
    note(s,'armor',p,null,p.name+'的叠鳞甲减免一点伤害。',{cardType:'scale'});
  }
  if (amount <= 0) return;
  p.hp -= amount;
  note(s,'damage',source,p,(source ? source.name : '雷击')+'对'+p.name+'造成'+amount+'点伤害。',{
    amount,cardType:cause
  });
  if (p.hp <= 0) yield* rescue(s,p,source);
  if (!p.alive || !source?.alive || p === source) return amount;
  if (skill(s,p,'caocao')) draw(s,p,1);
  if (cause === 'slash' && skill(s,p,'xiahoudun')) dropRandom(s,source);
  return amount;
}

export function* dodge(s,source,target,cardType,bypass = false) {
  if (!bypass && target.equipment.armor?.type === 'mirror' && red(judge(s,target,'mirror'))) {
    note(s,'armor',target,null,target.name+'借照雪衣闪避。',{cardType:'mirror'});
    return true;
  }
  const reason = cardType === 'arrows' ? 'arrows' : 'slash';
  const cmd = yield step('RESPOND',target,reason,source,target,cardType);
  if (cmd.action === 'pass') return false;
  respond(s,target,cmd.cardId);
  if (skill(s,target,'zhaoyun')) draw(s,target,1);
  return true;
}

export function* attack(s,source,target,card,forced = false) {
  const weapon = forced ? null : source.equipment.weapon?.type;
  const bypass = weapon === 'breaker';
  const far = distance(s,source,target) >= 3;
  let amount = 1;
  if (!forced) {
    s.attackUsed++;
    if (s.wine) amount++;
    s.wine = false;
    if (red(card) && skill(s,source,'guanyu')) draw(s,source,1);
    if (weapon === 'bow' && far && once(s,source,weapon)) {
      note(s,'weapon',source,target,source.name+'引望烽长弓远射，摸一张。',{cardType:weapon});
      draw(s,source,1);
    }
  }
  if (yield* dodge(s,source,target,forced ? 'borrow' : 'slash',bypass)) {
    if (!forced && skill(s,source,'zhangfei')) s.attackUsed--;
    if (weapon === 'hook' && once(s,source,weapon)) {
      note(s,'weapon',source,target,source.name+'以回潮钩收势，摸一张。',{cardType:weapon});
      draw(s,source,1);
    }
    return;
  }
  if (!forced && target.hp > source.hp && skill(s,source,'lvbu')) amount++;
  const dealt = yield* damage(s,target,source,amount,forced ? 'borrow' : 'slash',bypass);
  if (weapon === 'pike' && far && target.alive && dealt && once(s,source,weapon)) {
    note(s,'weapon',source,target,source.name+'的逐沙矛击中远处目标。',{cardType:weapon});
    dropRandom(s,target);
  }
}
