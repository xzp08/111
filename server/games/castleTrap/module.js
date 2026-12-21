import '../../../public/js/games/trapPhysics.js';

const P = globalThis.TrapPhysics;
const sample = (items,rng) => items[Math.floor(rng()*items.length)];
const target = 10;
const settingsSchema = [{key:'botDifficulty', label:'电脑难度', options:[
  {value:'easy',label:'简单'}, {value:'normal',label:'普通'}, {value:'hard',label:'困难'}
]}];

function clearTimers(room) {
  clearInterval(room.trap?.timer);
}

function phase(room,name,ms) {
  room.phase = name;
  room.trap.deadlineAt = room.trap.now()+ms;
}

function beginRound(room,ctx) {
  const s = room.trap;
  s.round++;
  s.tick = s.arrivals = 0;
  s.broken = {};
  s.runners = s.seats.map(p => P.spawn(p.id));
  s.inputs = s.seats.map(() => ({seq:0,dir:0,jump:false,until:0}));
  s.cards = new Map();
  for (const score of s.scores) {
    score.finish = score.bonus = score.traps = score.kills = 0;
    const pool = [...P.kinds];
    s.cards.set(score.id,Array.from({length:3},()=>pool.splice(Math.floor(ctx.rng()*pool.length),1)[0]));
  }
  ctx.addLog('第 '+s.round+' 轮 · 屋顶工坊开放，秘密布置机关');
  build(room,ctx,s.seats,false);
}

function openCells(s) {
  const cells = [];
  for (let x=4;x<26;x++) for (let y=3;y<=8;y++) {
    if (P.legal(s.tiles,x,y)) cells.push({x,y});
  }
  return cells;
}

function build(room,ctx,seats,retry) {
  const s = room.trap;
  s.picks = new Map();
  s.pending = seats;
  s.cells = openCells(s);
  if (!s.cells.length) {
    s.pending = [];
    phase(room,'REVEAL',2000);
    return;
  }
  phase(room,retry?'RETRY':'BUILD',retry?8000:30000);
  s.botAt = new Map(seats.filter(p=>p.isBot).map(p=>[p.id,s.now()+700+ctx.rng()*1800]));
}

function resolveBuild(room,ctx) {
  const s = room.trap, conflicts = [];
  // Map iteration preserves arrival order. No collision feedback before reveal.
  for (const [owner,pick] of s.picks) {
    if (!P.legal(s.tiles,pick.x,pick.y)) {
      conflicts.push(s.seats.find(p=>p.id===owner));
      continue;
    }
    s.tiles.push({...pick,id:s.tiles.length+1,owner,round:s.round});
  }
  if (conflicts.length && room.phase==='BUILD') {
    ctx.addLog('有机关重叠，开放一次秘密补选');
    build(room,ctx,conflicts,true);
  } else {
    s.picks.clear();
    s.pending = [];
    phase(room,'REVEAL',2000);
    ctx.addLog('机关揭晓！准备起跑');
  }
}

function autoPick(room,ctx,now) {
  const s = room.trap;
  const before = s.picks.size;
  for (const p of s.pending) {
    if (s.picks.has(p.id) || (now<s.deadlineAt && !(now>=s.botAt.get(p.id)))) continue;
    const near = s.cells.filter(c=>c.y>=7);
    const cell = sample(p.isBot && near.length && ctx.rng()<.8 ? near : s.cells,ctx.rng);
    s.picks.set(p.id,{kind:sample(s.cards.get(p.id),ctx.rng),...cell});
  }
  if (s.picks.size===before) return;
  if (s.picks.size===s.pending.length) resolveBuild(room,ctx);
  ctx.broadcastOnly();
}

// Forecast whether running straight will hit a gap, a wall or a moving hazard.
// Use the same physics for each probe, without triggering real disappearing tiles.
function botInput(room,p,rng) {
  const s = room.trap;
  const [period,horizon,miss] = {
    easy:[8,13,.23],normal:[4,16,.07],hard:[2,19,.01]
  }[room.settings.botDifficulty];
  let jump = false;
  if (p.wall && !p.ground) jump = true;
  else if (p.ground && s.tick%period===0) {
    const probe = {...p}, broken = {...s.broken};
    for (let i=1;i<=horizon;i++) {
      if (P.step(probe,1,false,s.tiles,broken,s.tick+i) || probe.wall || probe.y>p.y+.2) {
        jump = rng()>=miss;
        break;
      }
    }
  }
  return {dir:1,jump};
}

function frame(s) {
  return {round:s.round,tick:s.tick,deadlineAt:s.deadlineAt,
    runners:s.runners.map(p=>({...p})),broken:{...s.broken}};
}

function raceStep(room,ctx) {
  const s = room.trap;
  s.tick++;
  let changed = false;
  for (const [i,p] of s.runners.entries()) {
    if (p.rank) continue;
    const seat = s.seats[i], input = s.inputs[i];
    const cmd = seat.isBot ? botInput(room,p,ctx.rng) :
      seat.connected && input.until>=s.tick ? input : {dir:0,jump:false};
    const hit = P.step(p,cmd.dir,cmd.jump,s.tiles,s.broken,s.tick);
    input.jump = false;
    p.seq = input.seq;
    if (hit) {
      const owner = s.seats.findIndex(o=>o.id===hit.owner);
      if (owner>=0 && owner!==i) s.scores[owner].kills++;
      ctx.addLog(seat.nickname+(owner>=0?' 撞上了 '+s.seats[owner].nickname+' 的机关':' 掉下了屋顶')+'，回起点重生','warn');
      Object.assign(p,P.spawn(p.id),{deaths:p.deaths+1,seq:p.seq});
      changed = true;
    } else if (p.x>=P.goal && p.y<=9) {
      p.rank = ++s.arrivals;
      p.vx = p.vy = 0;
      if (p.rank===1) s.deadlineAt = Math.min(s.deadlineAt,s.start+Math.ceil(s.tick*1000/60)+10000);
      ctx.addLog(seat.nickname+' 第 '+p.rank+' 个抵达终点','highlight');
      changed = true;
    }
  }
  if (s.arrivals===s.seats.length) return settle(room,ctx);
  if (changed) ctx.broadcastOnly();
  if (s.tick%3===0) ctx.emitRoom('trap_frame',frame(s));
}

function settle(room,ctx) {
  const s = room.trap;
  const countTraps = s.arrivals>0 && s.arrivals<s.seats.length;
  if (!countTraps) ctx.addLog((s.arrivals?'全员完赛':'无人完赛')+'，本轮陷阱分清零');
  for (const [i,score] of s.scores.entries()) {
    const {rank} = s.runners[i];
    score.finish = rank ? 3 : 0;
    score.bonus = rank===1 ? 1 : 0;
    score.traps = countTraps ? score.kills : 0;
    score.total += score.finish+score.bonus+score.traps;
    ctx.addLog(s.seats[i].nickname+' · 完赛 +'+score.finish+' 首达 +'+score.bonus+' 陷阱 +'+score.traps);
  }
  const [a,b] = [...s.scores].sort((a,b)=>b.total-a.total);
  if (a.total>=target && a.total>b.total) {
    s.deadlineAt = null;
    const name = s.seats.find(p=>p.id===a.id).nickname;
    ctx.finishGame({winnerId:a.id,winnerTeam:'champion',reason:'target',logText:'🏆 '+name+' 获得屋顶工匠冠军'});
  } else {
    if (a.total>=target) ctx.addLog('榜首同分，下一轮加赛！');
    phase(room,'SCORE',4000);
  }
  ctx.broadcastOnly();
}

function advance(room,ctx) {
  const s = room.trap, now = s.now();
  if (room.phase==='RACE') {
    const due = Math.floor((Math.min(now,s.deadlineAt)-s.start)*60/1000);
    while (room.phase==='RACE' && s.tick<due && s.tick*1000 < (s.deadlineAt-s.start)*60) raceStep(room,ctx);
    if (room.phase==='RACE' && now>=s.deadlineAt) settle(room,ctx);
  } else if (room.phase==='BUILD' || room.phase==='RETRY') {
    autoPick(room,ctx,now);
  } else if (now>=s.deadlineAt) {
    if (room.phase==='SCORE') beginRound(room,ctx);
    else if (room.phase==='REVEAL') {
      s.start = now;
      phase(room,'RACE',60000);
    }
    ctx.broadcastOnly();
  }
}

function startGame(room,ctx) {
  const seats = [...room.players];
  const clock = ctx.options.trapClock;
  const s = room.trap = {
    now:clock?.now ?? Date.now, seats, tiles:[], round:0,
    scores:seats.map(p=>({id:p.id,total:0}))
  };
  beginRound(room,ctx);
  const pump = () => {
    if (room.trap!==s || room.status!=='playing') return;
    // Automatic rounds must not keep abandoned rooms alive past platform GC.
    const idleSince = room.lastActivityAt;
    advance(room,ctx);
    if (!room.players.some(p=>!p.isBot && p.connected)) room.lastActivityAt = idleSince;
  };
  if (clock) clock.attach(pump);
  else s.timer = setInterval(pump,1000/60);
}

function handleAction(room,player,action,data,ctx) {
  const s = room.trap;
  if (room.status!=='playing' || player.spectator || data.round!==s.round ||
      s.now()>=s.deadlineAt) throw new Error('当前轮次或阶段已结束');
  if (action==='trap_place' && ['BUILD','RETRY'].includes(room.phase)) {
    const {kind,x,y,attempt} = data;
    if (attempt!==Number(room.phase==='RETRY') || !s.pending.includes(player) ||
        s.picks.has(player.id) || !s.cards.get(player.id).includes(kind) ||
        !P.legal(s.tiles,x,y)) throw new Error('请在空白网格放置一张可用机关');
    s.picks.set(player.id,{kind,x,y});
    if (s.picks.size===s.pending.length) resolveBuild(room,ctx);
    ctx.broadcastOnly();
  } else if (action==='trap_input' && room.phase==='RACE') {
    const {seq,dir,jump} = data;
    const input = s.inputs[s.seats.indexOf(player)];
    if (!input || !Number.isSafeInteger(seq) || seq<=input.seq || ![-1,0,1].includes(dir) ||
        typeof jump!=='boolean') throw new Error('无效移动输入');
    Object.assign(input,{seq,dir,jump:input.jump||jump,until:s.tick+21});
  } else throw new Error('当前阶段无法执行');
}

function getViewForPlayer(room,id) {
  const s = room.status==='lobby' ? null : room.trap;
  return {serverNow:s?.now() ?? Date.now(),castleTrap:s ? {
    round:s.round,deadlineAt:s.deadlineAt,target,tiles:s.tiles.map(t=>({...t})),
    scores:s.scores.map(t=>({...t})),frame:frame(s),
    cards:s.pending.some(p=>p.id===id) ? [...s.cards.get(id)] : [],
    myPick:s.picks.get(id) ?? null,submittedCount:s.picks.size,requiredCount:s.pending.length
  } : null};
}

export const castleTrapModule = {
  id:'castle_trap',name:'城堡陷阱赛',badge:'动作',icon:'🏰',themeClass:'theme-trap',
  subtitle:'屋顶造机关，抢先夺旗！',minPlayers:2,maxPlayers:4,supportsBots:true,requiresSeatToken:true,
  rulesHtml:'<ul><li>30 秒内选一张机关卡，点屋顶网格确认。冲突可补选一次，机关跨轮保留。</li>'+
    '<li>方向键移动，空格跳跃或蹬墙。60 秒无限重生，首达后最多再跑 10 秒。</li>'+
    '<li>完赛 3 分，首达另加 1 分。陷阱每击倒对手一次得 1 分，全员或无人完赛时陷阱分清零。满 10 分且独占第一夺冠。</li></ul>',
  settingsSchema,getDefaultSettings:()=>({botDifficulty:'normal'}),
  updateSettings(room,patch) {
    if (Object.keys(patch).some(k=>k!=='botDifficulty') ||
        !settingsSchema[0].options.some(o=>o.value===patch.botDifficulty)) throw new Error('电脑难度无效');
    return room.settings = {botDifficulty:patch.botDifficulty};
  },
  startGame,clearTimers,handleAction,getViewForPlayer,
  resetToLobby(room) { room.trap = null; },
  onPlayerKickedMidGame() { throw new Error('竞速中保留断线座位'); }
};
