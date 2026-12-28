import { generals, generalById, slots } from './catalog.js';
import { clockwise, findSeat, newDeck, shuffle } from './rules.js';
import { draw, note, skill, step, take } from './table.js';
import { delayed, play } from './effects.js';

export function newMatch(room,ctx,roles) {
  const seats = room.players.map((player,i) => {
    // Share the hand array so the platform can publish its count. The role
    // and all other private fields live only on the game-specific seat.
    player.hand = [];
    return {
      player, id:player.id, name:player.nickname, role:roles[i], alive:true,
      generalId:null, hp:0, maxHp:0, hand:player.hand,
      equipment:Object.fromEntries(slots.map(key => [key,null])), delays:[]
    };
  });
  return {
    seats, lordId:seats.find(p=>p.role==='lord').id, rng:ctx.rng, log:ctx.addLog,
    deck:newDeck(ctx.rng), discard:[], market:[], candidates:[], events:[], eventId:0,
    used:new Set(), attackUsed:0, wine:false, drank:false, skipPlay:false, result:null,
    activeId:null, turnNumber:0, window:null, turnId:null, sequence:0, deadlineAt:null,
    clock:ctx.options.kingdomClock ?? {now:Date.now,setTimeout,clearTimeout},
    jobs:new Set(), passed:new Set(), scheduled:new Set()
  };
}

export function* runMatch(s) {
  const lord = findSeat(s,s.lordId);
  let pool = generals.map(g=>g.id);
  for (const p of clockwise(s,lord)) {
    s.candidates = shuffle(pool,s.rng).slice(0,3);
    const {generalId} = yield step('SELECT_GENERAL',p);
    pool = pool.filter(id=>id!==generalId);
    p.generalId = generalId;
    const general = generalById[generalId];
    p.hp = p.maxHp = general.hp + Number(p === lord);
    note(s,'general',p,null,p.name+'选择了'+general.name+'。');
  }
  s.candidates = [];
  for (const p of s.seats) draw(s,p,4);

  let p = lord;
  while (!s.result) {
    s.activeId = p.id;
    s.turnNumber++;
    s.used.clear();
    s.skipPlay = s.drank = s.wine = false;
    s.attackUsed = 0;
    note(s,'turn',p,null,'轮到'+p.name+'行动。');
    yield step('PREPARE');
    yield step('JUDGE');
    yield* delayed(s,p);
    if (p.alive && !s.result) {
      draw(s,p,2);
      yield step('DRAW');
    }
    while (!s.result && p.alive && !s.skipPlay) {
      const cmd = yield step('PLAY',p);
      if (cmd.action === 'end_play') break;
      yield* play(s,p,cmd);
    }
    s.wine = false;
    if (p.alive && !s.result) {
      if (p.hand.length > p.hp) {
        const cmd = yield step('DISCARD',p);
        for (const id of cmd.cardIds) s.discard.push(take(p.hand,id));
        note(s,'discard',p,null,p.name+'弃去'+cmd.cardIds.length+'张手牌。',{amount:cmd.cardIds.length});
      } else {
        yield step('DISCARD');
      }
      if (p.hand.length < p.hp && skill(s,p,'diaochan')) draw(s,p,1);
      yield step('END');
    }
    if (!s.result) p = clockwise(s,p,false)[0];
  }
  s.activeId = null;
  s.window = null;
  return s.result;
}
