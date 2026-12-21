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
  const place = (i,x,y=3,kind=view(i).castleTrap.cards[0])=>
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
    place(i,14,6);
    for (let j=0;j<4;j++) {
      before[j].castleTrap.submittedCount++;
      if (i===j) before[j].castleTrap.myPick={x:14,y:6,kind:before[j].castleTrap.cards[0]};
      assert.deepEqual(view(j),before[j]);
    }
  }
});

test('Protected areas, invalid cards, duplicates, first received wins, one retry only',()=>{
  const {s,room,place,move,view}=game(4);
  for (const x of [1,3,26,28,4.5]) assert.throws(()=>place(0,x));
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
  assert.ok(x>1.5 && x<3);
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
  s.runners[0].x=29;
  move(17);
  assert.equal(s.runners[1].deaths,1);
  assert.equal(s.runners[1].x,1.5);
  assert.equal(s.scores[0].kills,1);
  move(9999);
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
  s.runners[0].x=s.runners[1].x=29;
  move(20);
  assert.equal(room.phase,'SCORE');
  assert.deepEqual(s.scores.map(x=>x.total),[10,10]);
  move(4000);
  race(8);
  s.scores[0].kills=0;
  s.runners[1].x=29;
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
  Object.assign(p,P.spawn('x'),{x:8});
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
  move(8000);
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
    move(3000);
    if(room.phase==='RETRY')move(8000);
    move(2000);
    move(9000);
    assert.equal(s.runners[1].rank,1,level);
  }
});
