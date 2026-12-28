import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { createGameServer } from '../server/index.js';
import { GameManager } from '../server/gameEngine.js';

const tavern = 'all_in_tavern';

async function waitFor(predicate) {
  for (let n=0; n<400; n++) {
    if (predicate()) return;
    await new Promise(resolve=>setTimeout(resolve,5));
  }
  assert.fail('Timed out waiting for Socket.IO state');
}

async function start(t,botDelayMs=9000) {
  const server = createGameServer({botDelayMs});
  const sockets=[];
  t.after(async()=>{
    for (const socket of sockets) socket.disconnect();
    await server.close();
  });
  server.httpServer.listen(0,'127.0.0.1');
  await once(server.httpServer,'listening');
  const url='http://127.0.0.1:'+server.httpServer.address().port;
  const connect = async (nickname, cookie) => {
    const socket = io(url,{
      transports:['websocket'], forceNew:true, reconnection:false,
      extraHeaders:cookie?{Cookie:cookie}:{}
    });
    sockets.push(socket);
    const p = {
      nickname,socket,packets:[],
      send:(name,data={})=>socket.timeout(3000).emitWithAck(name,data),
      async enter(roomCode,token,gameType=tavern) {
        const result = await this.send(roomCode?'join_room':'create_room',{gameType,nickname,roomCode,token});
        assert.equal(result.ok,true,result.error);
        this.session=result;
        return result;
      },
      kick(target) { return this.send('kick_player',{targetPlayerId:target.session.playerId}); }
    };
    socket.onAny((name,data)=>{
      p.packets.push({name,data});
      if (name==='room_state') p.state=data;
    });
    await once(socket,'connect');
    return p;
  };
  return { manager:server.manager, connect, engine:server.io.engine };
}

function denied(ack,message) {
  assert.equal(ack.ok,false);
  assert.match(ack.error,message);
}

test('Socket.IO lobby: only the host can kick, private notice, revoke socket, token, nickname and browser until room is closed', async t=>{
  const {manager,connect,engine} = await start(t);
  const a=await connect('房主');
  let header;
  engine.once('initial_headers',headers=>{ header=headers['Set-Cookie']; });
  const b=await connect('TestＢ');
  assert.match(header,/party_session=[0-9a-f-]{36}; Path=\/socket.io\/; HttpOnly; SameSite=Lax/);
  const cookie = header.split(';')[0];
  const c=await connect('其他玩家',cookie);
  const {roomCode}=await a.enter();
  const {playerId,token}=await b.enter(roomCode);
  const other=await c.enter(roomCode);
  const room=manager.rooms.get(roomCode);
  assert.equal(room.players[1].browserSession,cookie.split('=')[1]);
  denied(await b.kick(c),/房主/);
  denied(await a.kick(a),/自己/);
  denied(await a.send('kick_player',{targetPlayerId:'missing'}),/不存在/);
  assert.equal(room.players.length,3);
  assert((await a.kick(b)).ok);
  await waitFor(()=>b.packets.at(-1).name==='kicked' && c.state.players.length===2);
  assert.equal(b.packets.at(-1).data.message,'你已被房主移出房间');
  assert(!c.packets.some(e=>e.name==='kicked'));
  assert(!a.packets.some(e=>e.name==='kicked'));
  assert.equal(c.state.logs.at(-1).text,b.nickname+'已被房主移出');
  assert(!room.players.some(p=>p.id===playerId));
  assert.deepEqual(c.state.players.map(p=>p.seatIndex),[0,1]);
  assert(!manager.socketToPlayer.has(b.socket.id));
  denied(await b.send('start_game'),/不在任何房间/);
  denied(await b.send('join_room',{roomCode,nickname:'换名字'}),/移出/);
  const retry=await connect('改名者',cookie);
  denied(await retry.send('join_room',{roomCode,nickname:retry.nickname}),/移出/);
  const clean=await connect('testb');
  denied(await clean.send('join_room',{roomCode,nickname:clean.nickname}),/移出/);
  denied(await clean.send('join_room',{roomCode,nickname:'新名字',token}),/移出/);
  assert(!retry.state && !clean.state);
  c.socket.disconnect();
  const restored=await connect(c.nickname,cookie);
  assert((await restored.enter(roomCode,other.token)).reconnected);
  const after=b.packets.length;
  await (await connect('新玩家')).enter(roomCode);
  assert.equal(room.players.length,3);
  assert.equal(b.packets.length,after);
  assert((await a.send('leave_room')).ok);
  await waitFor(()=>restored.state.me.isHost);
  assert.equal(room.hostId,other.playerId);
  const newRoom=await a.enter();
  await b.enter(newRoom.roomCode);
  assert.equal(b.state.me.nickname,b.nickname);
});

test('a ban belongs to a room instance, even if the same room code is reused',()=>{
  const m=new GameManager({rng:()=>0.32});
  const {room}=m.createRoom('host','甲',tavern);
  const {player}=m.joinRoom('guest',room.code,'乙',null,'browser-a');
  m.kickPlayer('host',player.id);
  m.leaveRoom('host');
  assert(!m.rooms.has(room.code));
  const next=m.createRoom('host','甲',tavern).room;
  assert.equal(next.code,room.code);
  assert(m.joinRoom('guest',next.code,'乙',null,'browser-a').player);
});

test('sequential host transfer skips bots, rotates after a disconnect, and clears a bots-only room',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const m=new GameManager();
  const {room,player:a}=m.createRoom('a','甲',tavern);
  m.addBot('a');
  const b=m.joinRoom('b',room.code,'乙').player, c=m.joinRoom('c',room.code,'丙').player;
  m.handleDisconnect('a');
  t.mock.timers.tick(59999);
  assert.equal(room.hostId,a.id);
  t.mock.timers.tick(1);
  assert.equal(room.hostId,b.id);
  m.joinRoom('again',room.code,a.nickname,a.token);
  assert.throws(()=>m.kickPlayer('again',b.id),/房主/);
  m.leaveRoom('b');
  assert.equal(room.hostId,c.id);
  m.leaveRoom('c');
  assert.equal(room.hostId,a.id);
  m.leaveRoom('again');
  assert.equal(m.rooms.size,0);
  assert.equal(m.socketToPlayer.size,0);
});

test('brief disconnect preserves host rights and explicit leave immediately transfers them',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const m=new GameManager();
  const {room,player:a}=m.createRoom('a','甲',tavern);
  const b=m.joinRoom('b',room.code,'乙').player;
  m.handleDisconnect('a');
  t.mock.timers.tick(59999);
  assert.equal(room.hostId,a.id);
  assert.throws(()=>m.kickPlayer('b',a.id),/房主/);
  m.joinRoom('newA',room.code,a.nickname,a.token);
  t.mock.timers.tick(60000);
  assert.equal(room.hostId,a.id);
  assert.equal(room.hostTimer,null);
  m.leaveRoom('newA');
  assert.equal(room.hostId,b.id);
});

test('host grace survives game settlement and is cancelled when the room expires',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const m=new GameManager({finishedRoomTtlMs:1000});
  const {room,player:a}=m.createRoom('a','甲',tavern);
  const b=m.joinRoom('b',room.code,'乙').player;
  m.startGame('a');
  m.handleDisconnect('a');
  m.finishGame(room,{winnerTeam:'champion'});
  assert.equal(room.hostId,a.id);
  t.mock.timers.tick(60000);
  assert.equal(room.hostId,b.id);
  m.joinRoom('newA',room.code,a.nickname,a.token);
  m.handleDisconnect('b');
  assert.notEqual(room.hostTimer,null);
  assert.equal(m.sweepStaleRooms(room.finishedAt+1000),1);
  assert.equal(room.hostTimer,null);
  t.mock.timers.tick(60000);
  assert.equal(m.rooms.size,0);
});

test('first seated human to resume after a total disconnect gets the offline host rights',()=>{
  const m=new GameManager();
  const {room,player:a}=m.createRoom('a','甲',tavern);
  const b=m.joinRoom('b',room.code,'乙').player;
  m.startGame('a');
  m.handleDisconnect('a');
  m.handleDisconnect('b');
  const oldHost=room.hostId;
  const first=a.id===oldHost?b:a;
  const second=first===a?b:a;
  const watcher=m.joinRoom('spectator',room.code,'丙').player;
  assert.notEqual(room.hostId,watcher.id);
  m.joinRoom('return1',room.code,first.nickname,first.token);
  m.joinRoom('return2',room.code,second.nickname,second.token);
  assert.equal(room.hostId,first.id);
  assert.throws(()=>m.kickPlayer('return2',first.id),/房主/);
  m.kickPlayer('return1',watcher.id);
  m.clearAllTimers(room);
});

test('in-game host handoff, spectator removal, offline takeover, and immediate cleanup after last human leaves',()=>{
  const m=new GameManager({botDelayMs:10000});
  const {room,player:a}=m.createRoom('a','甲',tavern);
  m.addBot('a');
  const b=m.joinRoom('b',room.code,'乙').player;
  m.startGame('a');
  const spectator=m.joinRoom('c',room.code,'丙').player;
  assert(spectator.spectator);
  const original=room.tavern.seats.map(p=>p.playerId);
  m.leaveRoom('a');
  assert.equal(room.hostId,b.id);
  m.kickPlayer('b',spectator.id);
  assert(!room.players.includes(spectator));
  m.kickPlayer('b',a.id);
  assert(a.isBot && a.takeover);
  assert.deepEqual(room.tavern.seats.map(p=>p.playerId),original);
  m.leaveRoom('b');
  assert.equal(m.rooms.size,0);
  assert.equal(room.tavern.jobs.size,0);
});

test('Socket.IO testimony: kicking the uncommitted killer preserves secrecy until the bot makes its counterguess',async t=>{
  const {connect} = await start(t,25);
  const gameType='midnight_testimony';
  const host=await connect('主持');
  const {roomCode}=await host.enter(null,null,gameType);
  const group=[host];
  for(let i=1;i<6;i++) {
    const peer=await connect('验收'+i);
    await peer.enter(roomCode,null,gameType);
    group.push(peer);
  }
  assert((await host.send('update_settings',{coronerId:host.session.playerId})).ok);
  assert((await host.send('start_game')).ok);
  await waitFor(()=>group.every(p=>p.state.phase==='TRUTH'));
  const find=role=>group.find(p=>p.state.midnight.self.role===role);
  const killer=find('killer'), investigator=find('investigator'), second=find('second_witness');
  const id=killer.session.playerId, accompliceId=find('accomplice').session.playerId;
  const deadline=investigator.state.midnight.deadlineAt;
  const observer=await connect('观众');
  await observer.enter(roomCode,null,gameType);
  assert((await host.kick(killer)).ok);
  await waitFor(()=>killer.packets.at(-1).name==='kicked');
  const count=killer.packets.length;
  denied(await killer.send('game_action',{action:'choose_truth'}),/不在任何房间/);
  denied(await killer.send('join_room',{roomCode,nickname:killer.nickname,token:killer.session.token}),/移出/);
  await waitFor(()=>host.state.phase==='HINT');
  assert(host.state.midnight.self.truth);
  const action=async (p,action,options)=>{
    const ack=await p.send('game_action',{action,turnId:p.state.midnight.turnId,...options});
    assert.equal(ack.ok,true,ack.error);
  };
  for(const board of host.state.midnight.boards) await action(host,'mark_board',{boardId:board.id,optionIndex:0});
  await waitFor(()=>investigator.state.phase==='DISCUSS');
  await action(investigator,'accuse',{suspectId:id,...host.state.midnight.self.truth});
  await waitFor(()=>[host,observer,investigator,second].every(p=>p.state.status==='finished'));
  for(const peer of [investigator,observer,second]) {
    let sawGuess=false;
    const before=peer.packets.filter(p=>p.name==='room_state' && p.data.status==='playing');
    for(const {data:v} of before) {
      if(v.phase==='TRUTH') assert.equal(v.midnight.deadlineAt,deadline);
      if(v.phase==='WITNESS') sawGuess=true;
      assert(!/"(?:killerId|truth|weaponId|clueId|roles|submittedAt|takeover)":/.test(JSON.stringify(v)));
      assert.equal(v.midnight.reveal,null);
      if(v.players.find(p=>p.id===id).isBot) {
        assert(v.logs.some(log=>log.text===killer.nickname+'已被房主移出'));
      }
      if(peer===second) assert.equal(v.midnight.self.accompliceId,accompliceId);
      if(peer===observer) assert.equal(v.midnight.self,null);
    }
    assert(sawGuess);
    assert(peer.state.midnight.reveal.witnessGuess);
    assert.equal(peer.state.midnight.reveal.roles[id],'killer');
    assert.equal(peer.packets.filter(p=>p.name==='game_over').length,1);
  }
  assert.equal(killer.packets.length,count);
  assert((await host.send('return_to_lobby')).ok);
  await waitFor(()=>host.state.status==='lobby');
  assert(!host.state.players.some(p=>p.id===id));
  denied(await killer.send('join_room',{roomCode,nickname:killer.nickname}),/移出/);
});

const regressions=[
  ['bomb_cat',4,v=>v.myHand],
  ['avalon',5,v=>v.avalon.myRole],
  ['freak_games',2,v=>v.freakGames.auction.auctionId],
  ['banquet_bell',2,v=>v.banquetBell.piles],
  ['sixth_barrel',2,v=>v.sixthBarrel.myHand]
];
for (const [gameType,minimum,read] of regressions) {
  test('Socket.IO '+gameType+' create, join, start, reconnect private state and convert seat in place', async t=>{
    const {manager,connect}=await start(t);
    const host=await connect('测试甲');
    const {roomCode}=await host.enter(null,null,gameType);
    const guest=await connect('测试乙');
    const {token,playerId}=await guest.enter(roomCode);
    for(let i=2;i<minimum;i++) assert((await host.send('add_bot')).ok);
    const room=manager.rooms.get(roomCode);
    assert.equal(room.players.length,minimum);
    assert((await host.send('start_game')).ok);
    await waitFor(()=>guest.state.status==='playing');
    assert.equal(guest.state.gameType,gameType);
    const before=read(guest.state), phase=guest.state.phase;
    assert(before && (!Array.isArray(before) || before.length>0));
    const seat=room.players[1];
    guest.socket.disconnect();
    await waitFor(()=>!seat.connected);
    const restored=await connect(guest.nickname);
    assert((await restored.enter(roomCode,token)).reconnected);
    assert.equal(restored.state.phase,phase);
    assert.equal(restored.state.me.id,playerId);
    assert.deepEqual(read(restored.state),before);
    assert((await host.kick(restored)).ok);
    await waitFor(()=>restored.packets.at(-1).name==='kicked' && host.state.players[1].isBot);
    assert.deepEqual(restored.packets.at(-1).data,{message:'你已被房主移出房间'});
    const stopped=restored.packets.length;
    assert.equal(host.state.logs.at(-1).text,guest.nickname+'已被房主移出');
    assert.equal(room.players.length,minimum);
    assert.equal(room.players[1],seat);
    assert.equal(seat.id,playerId);
    assert(seat.isBot && seat.connected && seat.takeover && !seat.socketId && !seat.token);
    assert(!JSON.stringify(host.state).includes(token));
    assert(!/"(?:browserSession|removed|takeover|socketId)":/.test(JSON.stringify(host.state)));
    // Freak Games has a public phaseTimer.token. Neither seat credential may appear.
    for (const p of [host, restored]) {
      const packets = JSON.stringify(p.packets);
      for (const secret of [token,host.session.token,room.players[0].browserSession]) {
        assert(secret && !packets.includes(secret));
      }
    }
    denied(await restored.send('game_action',{action:'draw_card'}),/不在任何房间/);
    denied(await restored.send('join_room',{roomCode,nickname:guest.nickname,token}),/移出/);
    assert.equal(restored.packets.length,stopped);
    assert.equal(room.status,'playing');
    assert((await host.send('leave_room')).ok);
    assert(!manager.rooms.has(roomCode));
    t.diagnostic(gameType+' '+phase+' '+minimum+' seats');
  });
}
