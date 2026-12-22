import test from 'node:test';
import assert from 'node:assert/strict';
import { GameManager } from '../server/gameEngine.js';

const P = globalThis.TrapPhysics;

function game(n=2,bots=0) {
  let time = 10000, pump;
  const m = new GameManager({trapClock:{now:()=>time,attach:f=>pump=f},rng:()=>.35});
  const {room} = m.createRoom('s0','杏仁','castle_trap');
  for (let i=1;i<n;i++) {
    if (i>=n-bots) m.addBot('s0');
    else m.joinRoom('s'+i,room.code,'工匠'+i);
  }
  m.startGame('s0');
  const s = room.trap;
  const view = i=>m.getViewForPlayer(room,room.players[i].id);
  const move = (ms=0)=>{time+=ms; pump();};
  const place = (i,x,y=P.surface(x)-1,kind=view(i).castleTrap.cards[0])=>
    m.dispatchGameAction('s'+i,'trap_place',{round:s.round,attempt:+(room.phase==='RETRY'),x,y,kind});
  return {m,s,room,place,move,view};
}

test('All peer and spectator snapshots differ only by count before reveal',()=>{
  for (let i=0;i<3;i++) {
    const {room,m,view,place}=game(3);
    m.joinRoom('watch',room.code,'观众');
    const before = structuredClone(room.players.map((_,j)=>view(j)));
    assert.equal(before[3].castleTrap.cards.length,0);
    assert.equal(new Set(before[i].castleTrap.cards).size,3);
    place(i,14,7);
    for (let j=0;j<4;j++) {
      before[j].castleTrap.submittedCount++;
      if (i===j) before[j].castleTrap.canUndo=true;
      if (i===j) before[j].castleTrap.myPick={x:14,y:7,kind:before[j].castleTrap.cards[0]};
      assert.deepEqual(view(j),before[j]);
    }
  }
});

test('Protected areas, invalid cards, duplicates, first received wins, one retry only',()=>{
  const {s,room,place,move,view}=game(4);
  for (const x of [1,3,P.W-4,P.W-1,4.5]) assert.throws(()=>place(0,x));
  assert.throws(()=>place(0,8,9));
  assert.throws(()=>place(0,8,4,'forged'));
  place(3,8);
  assert.throws(()=>place(3,10));
  for (let i=0;i<3;i++) place(i,8);
  assert.equal(room.phase,'RETRY');
  assert.equal(s.tiles[0].owner,room.players[3].id);
  assert.throws(()=>place(3,9));
  assert.throws(()=>place(0,8));
  const before=structuredClone(view(2));
  place(1,9);
  before.castleTrap.submittedCount++;
  assert.deepEqual(view(2),before);
  place(0,9);
  move(8000);
  assert.equal(room.phase,'REVEAL');
  assert.equal(s.tiles[1].owner,room.players[1].id);
  assert.ok(s.tiles.length<=3);
});

test('Reconnect preserves secret pick, phase, input and position. Coordinates cannot be forged',()=>{
  const {m,s,room,view,move,place}=game();
  const me=room.players[0];
  const recover = ()=>{
    m.handleDisconnect('s0');
    assert.throws(()=>m.joinRoom('bad',room.code,me.nickname));
    m.joinRoom('s0',room.code,me.nickname,me.token);
  };
  place(0,4);
  const card=view(0).castleTrap.myPick;
  recover();
  assert.deepEqual(view(0).castleTrap.myPick,card);
  place(1,6);
  move(2000);
  const input={round:1,seq:1,dir:1,jump:false,x:29,rank:1};
  m.dispatchGameAction('s0','trap_input',input);
  assert.throws(()=>m.dispatchGameAction('s0','trap_input',input));
  move(200);
  const x=s.runners[0].x;
  assert.ok(x>.8 && x<3);
  recover();
  assert.equal(view(0).castleTrap.frame.runners[0].x,x);
  assert.equal(room.phase,'RACE');
  move(1000);
  assert.equal(s.runners[0].vx,0);
});

test('Hazard ownership, respawn, shortened deadline, partial finish and retained builds',()=>{
  const {s,room,move,place}=game();
  place(0,4,8,'spikes');place(1,5);
  move(2000);
  s.runners[1].x=4.5;
  Object.assign(s.runners[0],{x:P.goal,y:8});
  move(17);
  assert.equal(s.runners[1].deaths,1);
  assert.equal(s.runners[1].dead,24);
  assert.equal(s.scores[0].kills,1);
  move(400);
  assert.equal(s.runners[1].x,P.spawn("test",1).x);
  assert.equal(s.runners[1].immune,60);
  move(9599);
  assert.equal(room.phase,'RACE');
  move(1);
  assert.equal(room.phase,'SCORE');
  assert.equal(s.scores[0].total,5);
  move(4000);
  assert.equal(s.round,2);
  assert.equal(s.tiles.length,2);
  assert.throws(()=>place(0,4,8));
});

test('60s nobody finishes, all finish, tied playoff and unique champion',()=>{
  const {s,room,move,place}=game();
  function race(x) { place(0,x);place(1,x+1);move(2000);s.scores[0].kills=9; }
  race(4);
  move(59999);
  assert.equal(room.phase,'RACE');
  move(1);
  assert.equal(s.scores[0].total,0);
  move(4000);
  race(6);
  s.scores[0].total=6;s.scores[1].total=7;
  for(const p of s.runners)Object.assign(p,{x:P.goal,y:8});
  move(20);
  assert.equal(room.phase,'SCORE');
  assert.deepEqual(s.scores.map(x=>x.total),[10,10]);
  move(4000);
  race(8);
  s.scores[0].kills=0;
  Object.assign(s.runners[1],{x:P.goal,y:8});
  move(11000);
  assert.equal(room.status,'finished');
  assert.equal(room.winnerId,s.runners[1].id);
});

test('Spring, ice, swing, timed vanish, wall jump and roof gaps',()=>{
  const p=P.spawn('x'), broken={};
  const tile={x:4,y:8,id:1};
  Object.assign(p,{x:4.5,y:7.99,vy:2});
  const step=(kind,tick=1)=>P.step(p,0,false,[{...tile,kind}],broken,tick);
  step('spring');
  assert.equal(p.vy,-18);
  Object.assign(p,{y:8,vy:0,ground:true,vx:6});
  step('ice');
  assert.ok(p.vx>5);
  step('vanish',2);
  assert.equal(broken[1],26);
  assert.equal(P.solid({...tile,kind:'vanish'},broken,26),false);
  assert.equal(P.solid({...tile,kind:'vanish'},broken,206),true);
  const ball=P.pendulum(tile,1);
  Object.assign(p,{x:ball.x,y:ball.y+.4});
  assert.equal(step('pendulum').kind,'pendulum');
  Object.assign(p,{x:5,wall:1,ground:false,grace:0});
  P.step(p,1,true,[],{},1);
  assert.ok(p.vx<0 && p.vy<0);
  Object.assign(p,P.spawn('x'),{x:13});
  let death;
  for(let i=0;i<60 && !death;i++) death=P.step(p,0,false,[],{},i);
  assert.equal(death.kind,'fall');
});

test('Four seats, timed build and automatic pilots can cross the roof',()=>{
  const {room,s,move}=game(4,3);
  move(30000);
  if(room.phase==='RETRY') move(8000);
  assert.equal(room.phase,'REVEAL');
  assert.ok(s.tiles.length);
  move(2000);
  move(22000);
  assert.ok(s.runners.some(p=>p.rank>0));
});

test('Disconnected rooms still expire even when auto-placement generates new logs',()=>{
  const {m,room,move}=game();
  m.handleDisconnect('s0');
  m.handleDisconnect('s1');
  room.lastActivityAt=1000;
  move(30000);
  move(8000);
  assert.equal(room.lastActivityAt,1000);
  assert.equal(m.sweepStaleRooms(1000+30*60*1000),1);
});

test('Three bot difficulties finish a clear course alongside an idle player',()=>{
  for(const level of ['easy','normal','hard']){
    const {room,s,move,place}=game(2,1);
    room.settings.botDifficulty=level;
    place(0,9);
    move(20000);
    if(room.phase==='RETRY')move(8000);
    s.tiles=[];
    move(2000);
    move(23000);
    assert.equal(s.runners[1].rank,1,level);
  }
});

test('Start pendulum: 30 contacts by the same opponent only credit one, no mid-race win',()=>{
  const {room,s,place,move}=game();
  s.cards.get(s.seats[0].id)[0]='pendulum';
  place(0,4,8,'pendulum');place(1,6);
  move(2000);
  s.scores[0].total=9;
  const victim=s.runners[1];
  for(let i=0;i<30;i++){
    const bob=P.pendulum(s.tiles[0],s.tick+1);
    Object.assign(victim,{x:bob.x,y:bob.y+.41,dead:0,immune:0});
    move(17);
  }
  assert.equal(victim.deaths,30);
  assert.equal(room.status,'playing');
  assert.equal(s.scores[0].total,9);
  Object.assign(s.runners[0],{x:P.goal,y:8});
  move(11000);
  assert.equal(s.scores[0].traps,1);
  assert.equal(s.scores[0].total,14);
  assert.equal(room.winnerId,s.seats[0].id);
});

test('Four different hazards cap at three and award only on partial finish',()=>{
  const {s,place,move}=game();
  place(0,4);place(1,9);
  move(2000);
  const victim=s.runners[1];
  s.tiles=[4,5,6,7].map((x,id)=>({id:id+1,x,y:8,kind:'spikes',owner:s.runners[0].id}));
  for(const tile of s.tiles) {
    Object.assign(victim,{x:tile.x+.5,y:9,dead:0,immune:0});
    move(17);
  }
  assert.equal(s.scores[0].kills,4);
  Object.assign(s.runners[0],{x:P.goal,y:8});
  move(11000);
  assert.equal(s.scores[0].traps,3);
  assert.equal(s.scores[0].total,7);
});

test('Jump height, release cut, six-tick coyote and jump buffer, immunity',()=>{
  function height(held) {
    const p=P.spawn('a');
    let top=9;
    for(let t=0;t<60;t++){
      P.step(p,0,t===0,[],{},t,held);
      top=Math.min(p.y,top);
    }
    return 9-top;
  }
  assert.ok(height(true)>2.2&&height(true)<2.5);
  assert.ok(height(false)<1);
  const p={...P.spawn('a'),x:12.5};
  for(let t=0;t<=6;t++)P.step(p,0,t===6,[],{},t);
  assert.ok(p.vy<0);
  Object.assign(p,{x:3,y:8.7,vy:5,ground:false,grace:0});
  for(let t=0;t<6;t++)P.step(p,0,t===0,[],{},t);
  assert.ok(p.vy<0);
  Object.assign(p,P.spawn('a'),{x:4.5,immune:60});
  const spike={kind:'spikes',x:4,y:8};
  for(let t=0;t<60;t++)assert.equal(P.step(p,0,false,[spike],{},t),undefined);
  assert.equal(P.step(p,0,false,[spike],{},60),spike);
});

test('One undo before reveal, support and race over the empty roof in 12–15 seconds',()=>{
  const {s,m,place,room,move,view}=game();
  assert.throws(()=>place(0,13,8));
  assert.throws(()=>place(0,4,5));
  assert.equal(P.legal([{x:4,y:8,kind:'platform'}],4,7),true);
  assert.equal(P.legal([{x:4,y:8,kind:'spikes'}],4,7),false);
  const undo=()=>m.dispatchGameAction('s0','trap_undo',{round:1,attempt:0});
  const other=structuredClone(view(1));
  place(0,4);undo();
  assert.deepEqual(view(1),other);
  place(0,5);
  assert.throws(undo);
  place(1,6);
  assert.throws(undo);
  s.tiles=[];
  move(2000);
  const pilot=s.runners[0];
  const edges=[12,24,33,45,58,69,82,105];
  for(let i=1;i<950&&!pilot.rank;i++) {
    const jump=pilot.x>=edges[0]-1.6;
    if(jump) edges.shift();
    m.dispatchGameAction('s0','trap_input',{round:1,seq:i,dir:1,jump,held:true});
    move(1000/60);
  }
  assert.equal(pilot.deaths,0);
  assert.equal(pilot.rank,1);
  assert.ok(pilot.finishMs>=12000&&pilot.finishMs<=15000);
  assert.equal(room.phase,'RACE');
  console.log('Clean roof time',pilot.finishMs);
});

test('Bots wait 5–20s, target edges and have distinct jump ticks and finish times',()=>{
  const {s,room,move,place}=game(4,3);
  const start=room.trap.now();
  for(const delay of s.botAt.values())assert.ok(delay-start>=5000&&delay-start<=20000);
  place(0,6);
  move(4999);
  assert.equal(s.picks.size,1);
  move(15001);
  const bot=s.tiles.find(t=>t.owner!==s.seats[0].id);
  assert.ok([1,2].some(d=>!P.surface(bot.x-d)||!P.surface(bot.x+d))||bot.x>P.goal-10);
  if(room.phase==='RETRY')move(8000);
  s.tiles=[];
  move(2000);
  let lastJump=-10;
  for(let i=0;i<1500&&room.phase==='RACE';i++){
    const before=s.runners.map(p=>p.ground);
    move(1000/60);
    for(const [j,p] of s.runners.entries())if(before[j]&&p.vy<0){
      assert.ok(i-lastJump>1);
      lastJump=i;
    }
  }
  const times=s.runners.slice(1).map(p=>p.finishMs);
  assert.ok(times.every(t=>t>0));
  assert.ok(Math.max(...times)-Math.min(...times)>1500);
  console.log('Bot finish ms',times);
});

test('Designer units: exact acceleration, 150ms stop, release retention and launch vectors',()=>{
  const U=P.unit;
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b);
  const p=P.spawn('a');
  const step=(dir,jump=false,held=true)=>P.step(p,dir,jump,[],{},1,held);
  step(1);near(p.vx/U,1);
  for(let i=0;i<9;i++)step(1);
  near(p.vx/U,7.5);
  for(let i=0;i<8;i++)step(0);
  near(p.vx/U,50/60);step(0);near(p.vx,0);
  step(1,true);
  near(p.vy/U,-Math.sqrt(112)+28/60);
  const v=p.vy,u=p.vx;
  step(0,false,false);near(p.vx,u*.85);near(p.vy,v/2+28*U/60);
  const after=p.vy;
  step(0,false,false);near(p.vx,u*.85);near(p.vy,after+28*U/60);
  step(1);near(p.vx,u*.85+35*U/60);
  Object.assign(p,{x:4,y:5,wall:1,grace:0,ground:false});
  step(1,true);near(p.vx/U,-6);near(p.vy/U,-Math.sqrt(112)+28/60);
  p.vy=0;step(0);near(p.vy/U,45/60);
  near(P.radius*2/U,.70);near(P.height/U,.85);
});

test('120 ms queued jump accepts 7 ticks but expires on 8. Coyote grace ends after tick 6',()=>{
  for(const n of [7,8]){
    const p={...P.spawn('a'),x:4,y:4,ground:false,grace:0};
    for(let j=0;j<n;j++)P.step(p,0,j===0,[],{},j);
    Object.assign(p,{ground:true,y:9,vy:0});
    P.step(p,0,false,[],{},n);
    assert.equal(p.vy<0,n===7);
  }
  for(const n of [6,7]){
    const p={...P.spawn('a'),x:13};
    for(let j=0;j<=n;j++)P.step(p,0,j===n,[],{},j);
    assert.equal(p.vy<0,n===6);
  }
});

test('Only upper spike tips and inner 80% of the ball hit; supports and chain are passable',()=>{
  const tile={id:1,x:6,y:8,kind:'spikes'};
  function hit(x,y,tick=0){
    const p={...P.spawn('a'),x,y,ground:false};
    return P.step(p,0,false,[tile],{},tick);
  }
  assert.equal(hit(5.71,9),undefined);
  assert.equal(hit(6.5,8.16),undefined);
  assert.equal(hit(6.5,8.21),tile);
  assert.equal(hit(6.5,8.55+P.height),undefined);
  tile.kind='pendulum';
  const b=P.pendulum(tile,0);
  assert.equal(hit(b.x+P.radius+.79*P.ballRadius,b.y+.4),tile);
  assert.equal(hit(b.x+P.radius+.81*P.ballRadius,b.y+.4),undefined);
  assert.equal(hit(6.5,7.6),undefined);
  assert.equal(hit(6.1,7.3),undefined);
});

test('Shared flag, individual checkpoint activation, staggered starts and non-scoring respawn',()=>{
  const {s,place,move,view}=game(4);
  for(let i=0;i<4;i++)place(i,4+i);
  move(2000);
  for(let i=1;i<4;i++)assert.ok(Math.abs(s.runners[i].x-s.runners[i-1].x-.5*P.unit)<1e-8);
  assert.equal(P.legal([],60,7),false);
  for(const p of s.runners.slice(0,2))Object.assign(p,{x:60.6,y:8});
  move(17);
  assert.deepEqual(view(0).castleTrap.frame.runners.map(p=>p.checkpoint),[true,true,false,false]);
  for(const p of s.runners)Object.assign(p,{x:70,y:12.3});
  move(417);
  assert.deepEqual(s.runners.map(p=>p.x),[P.checkpointX,P.checkpointX,P.spawn('2',2).x,P.spawn('3',3).x]);
  assert.ok(s.runners.every(p=>p.immune===60));
  assert.ok(s.scores.every(p=>!p.total&&!p.kills));
});

test('Pilot brakes and crosses an isolated swinging hammer without a death',()=>{
  const {s,move,room}=game(2,1);
  move(30000);if(room.phase==='RETRY')move(8000);
  s.tiles=[{id:1,owner:s.seats[0].id,x:7,y:8,kind:'pendulum'}];
  move(2000);
  let slowed=false;
  const p=s.runners[1];
  for(let i=0;i<300&&p.x<10;i++){
    move(17);
    if(p.x>4.3&&p.x<6&&p.vx<.5)slowed=true;
  }
  assert.ok(slowed);
  assert.equal(p.deaths,0);
  assert.ok(p.x>=10);
});

test('An idle four-seat start is outside the full arc of the first legal hammer',()=>{
  const tile={id:1,x:4,y:8,kind:'pendulum'};
  assert.equal(P.legal([],tile.x,tile.y),true);
  for(let slot=0;slot<4;slot++){
    const p=P.spawn(String(slot),slot);
    for(let tick=0;tick<310;tick++)assert.equal(P.step(p,0,false,[tile],{},tick),undefined);
  }
});
