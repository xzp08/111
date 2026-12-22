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
  s.credits = new Set();
  s.undone = new Set();
  s.lastBotJump = -100;
  const bots=s.seats.filter(p=>p.isBot);
  const order=[...bots];
  s.pilots=new Map();
  for (const seat of bots) {
    const slot=bots.indexOf(order.splice(Math.floor(ctx.rng()*order.length),1)[0]);
    const level=room.settings.botDifficulty;
    const speed=({easy:.84,normal:.94,hard:1})[level]-.064*slot-.018*ctx.rng();
    s.pilots.set(seat.id,{speed,dir:speed,start:10+slot*26+Math.floor(ctx.rng()*12),
      next:0,hesitate:0,horizon:8+slot,miss:({easy:.13,normal:.045,hard:.012})[level]});
  }
  s.runners = s.seats.map((p,i) => P.spawn(p.id,i));
  s.inputs = s.seats.map(() => ({seq:0,dir:0,jump:false,held:false,until:0}));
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
  for (let x=4;x<P.W-4;x++) for (let y=3;y<=8;y++) {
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
  s.botAt = new Map(seats.filter(p=>p.isBot).map(p=>[p.id,s.now()+(retry?1000+ctx.rng()*5500:5000+ctx.rng()*15000)]));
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
    const kind=sample(s.cards.get(p.id),ctx.rng);
    // Consider only the already revealed course, never other builders' picks.
    let choices=s.cells;
    if (p.isBot) {
      const byGap=s.cells.filter(c=>[1,2].some(dx=>
        P.surface(c.x+dx)==null || P.surface(c.x-dx)==null));
      const nearFlag=s.cells.filter(c=>c.x>P.goal-10);
      const preferred=ctx.rng()<.3 ? nearFlag : byGap;
      if (preferred.length) choices=preferred;
    }
    s.picks.set(p.id,{kind,...sample(choices,ctx.rng)});
  }
  if (s.picks.size===before) return;
  if (s.picks.size===s.pending.length) resolveBuild(room,ctx);
  ctx.broadcastOnly();
}

// Each pilot samples a tempo and approach distance. Probe a copy of the
// current world so a bot cannot trigger disappearing bricks by looking ahead.
function botInput(room,p,rng) {
  const s=room.trap, ai=s.pilots.get(p.id), tick=s.tick;
  if (tick<ai.start || p.dead) return {dir:0,jump:false};
  if (tick>=ai.next && p.ground) {
    ai.dir=Math.min(1,ai.speed*(.97+.06*rng()));
    ai.next=tick+45+Math.floor(rng()*65);
    ai.horizon=8+Math.floor(rng()*7);
  }
  // Stop outside the swept arc. Test take-off times against the moving ball,
  // including the run-up from rest, then commit to the safe opening.
  const swing=s.tiles.find(t=>t.kind==='pendulum' && t.x+.5>p.x && t.x+.5-p.x<3.1 &&
    Math.abs(t.y+1-p.y)<1.6);
  if(swing && p.ground && !p.immune && ai.pass!==swing.id) {
    const distance=swing.x+.5-p.x;
    if(distance>2.35 && p.vx>.25)return {dir:0,jump:false};
    if(!ai.waitAt)ai.waitAt=tick;
    if(tick-s.lastBotJump<=2)return {dir:0,jump:false};
    for(const runup of [0,4,8,11]) {
      const probe={...p},broken={...s.broken};
      let safe=false;
      for(let j=0;j<52;j++) {
        if(P.step(probe,ai.dir,j===runup,s.tiles,broken,tick+j))break;
        if(probe.x>swing.x+2.5){safe=true;break;}
      }
      if(safe){
        ai.pass=swing.id;
        ai.takeoff=tick+runup;
        ai.waitAt=0;
        break;
      }
    }
    if(!ai.takeoff && tick-ai.waitAt<90)return {dir:0,jump:false};
  }
  if(ai.takeoff){
    if(tick<ai.takeoff||tick-s.lastBotJump<=2)return {dir:ai.dir,jump:false};
    ai.takeoff=0;s.lastBotJump=tick;
    return {dir:ai.dir,jump:true};
  }
  let jump=false;
  if (tick-s.lastBotJump>2 && tick>=ai.hesitate) {
    if (p.wall && !p.ground) jump=true;
    else if (p.ground || p.grace) {
      const probe={...p}, broken={...s.broken};
      for (let i=0;i<ai.horizon;i++) {
        if (P.step(probe,ai.dir,false,s.tiles,broken,tick+i) || probe.wall || !probe.ground) {
          if (rng()<ai.miss && ai.mistake!==Math.floor(p.x/5)) {
            ai.hesitate=tick+ai.horizon+8;
            ai.mistake=Math.floor(p.x/5);
          } else jump=true;
          break;
        }
      }
    }
  }
  if (jump) s.lastBotJump=tick;
  return {dir:ai.dir,jump};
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
    const hit = P.step(p,cmd.dir,cmd.jump,s.tiles,s.broken,s.tick,cmd.held??seat.isBot);
    input.jump = false;
    p.seq = input.seq;
    if (hit) {
      if(seat.isBot) Object.assign(s.pilots.get(p.id),{pass:null,waitAt:0,takeoff:0});
      const owner = s.seats.findIndex(o=>o.id===hit.owner);
      const key=hit.id+':'+p.id;
      if (owner>=0 && owner!==i && !s.credits.has(key)) {
        s.credits.add(key);
        s.scores[owner].kills++;
        if (s.scores[owner].kills<=3)
          ctx.addLog(s.seats[owner].nickname+' 的机关击倒了 '+seat.nickname,'warn');
      }
      Object.assign(p,{deaths:p.deaths+1,dead:24,source:hit.id??null,vx:0,vy:0});
      changed = true;
    } else if (p.x>=P.goal && p.y<=P.surface(P.goal)) {
      p.rank = ++s.arrivals;
      p.finishMs=Math.round(s.tick*1000/60);
      p.vx = p.vy = 0;
      if (p.rank===1) s.deadlineAt = Math.min(s.deadlineAt,s.start+Math.ceil(s.tick*1000/60)+10000);
      ctx.addLog(seat.nickname+' 第 '+p.rank+' 个抵达终点 · '+(p.finishMs/1000).toFixed(2)+' 秒','highlight');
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
    score.traps = countTraps ? Math.min(3,score.kills) : 0;
    score.total += score.finish+score.bonus+score.traps;

  }
  ctx.addLog('第 '+s.round+' 轮 · '+s.scores.map((score,i)=>
    s.seats[i].nickname+' '+score.total+' 分（陷阱 +'+score.traps+'）').join('，'));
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
  if (action==='trap_undo' && ['BUILD','RETRY'].includes(room.phase)) {
    if (data.attempt!==Number(room.phase==='RETRY') || s.undone.has(player.id) ||
        !s.picks.delete(player.id)) throw new Error('本轮已撤销或机关已揭晓');
    s.undone.add(player.id);
    ctx.broadcastOnly();
  } else if (action==='trap_place' && ['BUILD','RETRY'].includes(room.phase)) {
    const {kind,x,y,attempt} = data;
    if (attempt!==Number(room.phase==='RETRY') || !s.pending.includes(player) ||
        s.picks.has(player.id) || !s.cards.get(player.id).includes(kind) ||
        !P.legal(s.tiles,x,y)) throw new Error('请在空白网格放置一张可用机关');
    s.picks.set(player.id,{kind,x,y});
    if (s.picks.size===s.pending.length) resolveBuild(room,ctx);
    ctx.broadcastOnly();
  } else if (action==='trap_input' && room.phase==='RACE') {
    const {seq,dir,jump,held=true} = data;
    const input = s.inputs[s.seats.indexOf(player)];
    if (!input || !Number.isSafeInteger(seq) || seq<=input.seq || ![-1,0,1].includes(dir) ||
        typeof held!=='boolean' || typeof jump!=='boolean') throw new Error('无效移动输入');
    Object.assign(input,{seq,dir,held,jump:input.jump||jump,until:s.tick+21});
  } else throw new Error('当前阶段无法执行');
}

function getViewForPlayer(room,id) {
  const s = room.status==='lobby' ? null : room.trap;
  return {serverNow:s?.now() ?? Date.now(),castleTrap:s ? {
    round:s.round,deadlineAt:s.deadlineAt,target,tiles:s.tiles.map(t=>({...t})),
    scores:s.scores.map(t=>({...t})),frame:frame(s),
    cards:s.pending.some(p=>p.id===id) ? [...s.cards.get(id)] : [],
    canUndo:s.picks.has(id)&&!s.undone.has(id),
    myPick:s.picks.get(id) ?? null,submittedCount:s.picks.size,requiredCount:s.pending.length
  } : null};
}

export const castleTrapModule = {
  id:'castle_trap',name:'城堡陷阱赛',badge:'动作',icon:'🏰',themeClass:'theme-trap',
  subtitle:'屋顶造机关，抢先夺旗！',minPlayers:2,maxPlayers:4,supportsBots:true,requiresSeatToken:true,
  rulesHtml:'<ul><li>30 秒内选一张机关卡，点有支撑的网格直接放置。揭晓前每轮可撤销一次。冲突可补选一次，机关跨轮保留。</li>'+
    '<li>方向键移动，按住空格高跳，轻点小跳，贴墙再跳可蹬墙。跑过中段蓝旗后在旗旁重生，60 秒无限重生，首达后最多再跑 10 秒。</li>'+
    '<li>完赛 3 分，首达另加 1 分。每个机关每轮击倒同一对手只计 1 分，每人每轮陷阱分上限 3 分，全员或无人完赛时陷阱分清零。满 10 分且独占第一夺冠。</li></ul>',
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
