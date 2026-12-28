import { botCommand } from './bots.js';
import { newMatch, runMatch } from './match.js';
import { findSeat, living, pick, prepareStart, shuffle, validated } from './rules.js';
import { getViewForPlayer } from './view.js';

const durations = {
  SELECT_GENERAL:30000, PLAY:40000, DISCARD:20000, HARVEST:10000,
  RESPOND:10000, DYING:10000, COUNTER:6000
};
const teamNames = { court:'主忠方', rebels:'反贼方', spy:'内奸' };

function clearTimers(room) {
  const s = room.kingdoms;
  if (!s) return;
  for (const job of s.jobs) s.clock.clearTimeout(job);
  s.jobs.clear();
  s.scheduled.clear();
  s.deadlineAt = null;
}

function later(room,ctx,delay,fn) {
  const s = room.kingdoms, turn = s.turnId;
  const job = s.clock.setTimeout(()=>{
    if (!s.jobs.delete(job) || room.kingdoms !== s || turn !== s.turnId ||
        room.status !== 'playing' || !ctx.isRoomAlive()) return;
    fn();
    ctx.broadcastOnly();
  }, delay);
  job.unref?.();
  s.jobs.add(job);
  return job;
}

function fallback(s) {
  const w = s.window;
  const p = findSeat(s,w.actorId);
  switch (w.phase) {
    case 'SELECT_GENERAL': return {action:'choose_general',generalId:pick(s.candidates,s.rng)};
    case 'PLAY': return {action:'end_play'};
    case 'DISCARD':
      if (!p) return;
      return {action:'discard',cardIds:shuffle(p.hand,s.rng).slice(0,p.hand.length-p.hp).map(c=>c.id)};
    case 'HARVEST': return {action:'take_card',cardId:s.market[0].id};
    default: return {action:'pass'};
  }
}

// Resume a single suspended decision. Nested combat, dying and group effects
// continue where they paused. There is only one live phase clock per room.
function advance(room,ctx,command) {
  const s = room.kingdoms;
  clearTimers(room);
  s.passed.clear();
  const next = s.flow.next(command);
  s.turnId = room.roundNumber+'-'+(++s.sequence);
  if (next.done) {
    const {winnerTeam,reason} = next.value;
    s.flow = null;
    ctx.finishGame({winnerTeam,reason,logText:teamNames[winnerTeam]+'获胜。'});
    return;
  }
  s.window = next.value;
  room.phase = s.window.phase;
  const automatic = !(room.phase in durations) || (room.phase === 'DISCARD' && !s.window.actorId);
  const ms = automatic ? Math.max(1,ctx.options.kingdomStepMs ?? 400) : durations[room.phase];
  s.deadlineAt = s.clock.now()+ms;
  later(room,ctx,ms,()=>advance(room,ctx,fallback(s)));
  if (!automatic) {
    for (const seat of s.seats) if (seat.player.isBot) scheduleSeat(room,seat.player,ctx);
  }
}

function apply(room,ctx,p,action,args) {
  const s = room.kingdoms;
  const cmd = validated(s,p,action,args);
  if (room.phase === 'COUNTER') {
    if (cmd.action === 'pass') {
      s.passed.add(p.id);
      if (s.passed.size < living(s).length) return;
    } else {
      cmd.playerId = p.id;
    }
  }
  advance(room,ctx,cmd);
}

function scheduleSeat(room,player,ctx) {
  const s = room.kingdoms, id = player.id;
  if (!player.isBot || !player.alive || player.spectator || s.scheduled.has(id)) return;
  if (room.phase !== 'COUNTER' && s.window.actorId !== id) return;
  if (s.passed.has(id)) return;
  const remaining = s.deadlineAt-s.clock.now();
  if (remaining <= 1) return;
  const delay = Math.max(1,Math.round((ctx.options.botDelayMs ?? 950)*(0.6+ctx.rng()*0.65)));
  s.scheduled.add(id);
  later(room,ctx,Math.min(remaining-1,delay),()=>{
    if (s.clock.now()>=s.deadlineAt || !player.isBot) return;
    const visible = {me:{id},phase:room.phase,...getViewForPlayer(room,id)};
    const move = botCommand(visible,ctx.rng);
    if (move) apply(room,ctx,findSeat(s,id),move.action,move);
  });
}

function handleAction(room,player,action,args,ctx) {
  const s = room.kingdoms;
  if (room.status !== 'playing' || !s || !player.alive || player.spectator) throw new Error('当前不能参与操作');
  if (args.turnId !== s.turnId || s.clock.now()>=s.deadlineAt) throw new Error('操作窗口已过期');
  apply(room,ctx,findSeat(s,player.id),action,args);
  ctx.broadcastOnly();
}

function resetToLobby(room) {
  room.kingdoms = null;
  for (const player of room.players) {
    player.alive = true;
    player.hand = [];
  }
}

export const kingdomsModule = {
  id:'three_kingdoms', name:'三国风云', icon:'策', badge:'谋略', themeClass:'theme-three-kingdoms',
  subtitle:'主公亮旗，众将藏心。谁会为你挡下这一箭？',
  minPlayers:5,maxPlayers:8,supportsBots:true,requiresSeatToken:true,protectFinishedSeat:true,
  rulesHtml:'<ul><li>主公公开，其余身份阵亡时揭晓。主公先选，依次三选一，主公体力加一。起手四张。</li>'+
    '<li>依次准备、判定、摸两张、出牌、弃至当前体力、结束。主动杀默认一次，距离按存活席位环和马匹计算。</li>'+
    '<li>伤害降至零或以下，从本人起顺位求桃，酒可自救。击杀反贼摸三张，主公击杀忠臣弃去手牌装备。</li>'+
    '<li>主公阵亡，若仅内奸存活则内奸胜，否则反贼胜。反贼和内奸全灭且主公存活，主忠方胜。</li></ul>',
  getDefaultSettings:()=>({}), prepareStart,
  startGame(room,ctx,roles) {
    const s = room.kingdoms = newMatch(room,ctx,roles);
    s.flow = runMatch(s);
    ctx.addLog('主公亮旗，诸将依次选将。');
    advance(room,ctx);
  },
  validateRematch(room,player) {
    if (room.status!=='finished' || player.spectator) throw new Error('本局结束后由在局玩家再开');
  },
  handleAction, getViewForPlayer, clearTimers, onBotTakeover:scheduleSeat,
  resetToLobby,
  onSeatsChanged(room) {
    // The shared manager also returns to the lobby when too few original
    // seats remain after a finished game, without calling returnToLobby().
    if (room.status === 'finished' && room.players.filter(p=>!p.takeover).length < kingdomsModule.minPlayers) {
      resetToLobby(room);
    }
  }
};
