import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { createGameServer } from '../server/index.js';
import { GameManager } from '../server/gameEngine.js';
import { cards, generals, cardByType, generalById } from '../server/games/threeKingdoms/catalog.js';
import { clockwise, distance, range, outcome, legal, won, newDeck } from '../server/games/threeKingdoms/rules.js';
import { botCommand } from '../server/games/threeKingdoms/bots.js';

const gameType = 'three_kingdoms';
const seedRng = seed => () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296;
class Clock {
  time = 10000;
  jobs = new Set();
  now(){ return this.time; }
  setTimeout(fn,ms){
    const job = {at:this.time+ms,fn};
    this.jobs.add(job);
    return job;
  }
  clearTimeout(job){ this.jobs.delete(job); }
  first(){ return [...this.jobs].sort((a,b)=>a.at-b.at)[0]; }
  next(){
    const job = this.first();
    assert(job,'game has no scheduled continuation');
    this.jobs.delete(job);
    this.time = job.at;
    job.fn();
  }
  tick(ms){
    const end=this.time+ms;
    for(let i=0;this.first()?.at<=end;i++) {
      assert(i<5000);
      this.next();
    }
    this.time=end;
  }
}

let serial=0;
function card(type,suit='club',rank=8) {
  assert(cardByType[type]);
  return {id:'test-card-'+(++serial),type,suit,rank};
}
function hand(p,...values) {
  p.hand.splice(0,p.hand.length,...values.map(value=>typeof value==='string'?card(value):value));
}
function equip(p,...types) {
  for(const type of types) p.equipment[cardByType[type].slot]=card(type);
}
function mockHp(p,hp) { p.hp=hp; p.maxHp=Math.max(hp,4); }

function start(n=5,humans=n,seed=47) {
  const clock=new Clock(),events=[],notices=[];
  const m=new GameManager({rng:seedRng(seed),kingdomClock:clock,botDelayMs:5,kingdomStepMs:1,
    onRoomEvent:(_,name,data)=>events.push({name,data}),
    onPrivateEvent:(id,name,data)=>notices.push({id,name,data})});
  const {room:r}=m.createRoom('s0','主桌',gameType);
  for(let i=1;i<n;i++) {
    if(i<humans) m.joinRoom('s'+i,r.code,'席'+i);
    else m.addBot('s0');
  }
  m.startGame('s0');
  const s=r.kingdoms;
  const seat=id=>s.seats.find(p=>p.id===id);
  const lord=seat(s.lordId);
  const order=clockwise(s,lord);
  const full=p=>m.getViewForPlayer(r,p.id);
  const view=p=>full(p).threeKingdoms;
  const actor=()=>seat(s.window?.actorId);
  const act=(p,action,args={})=>m.dispatchGameAction(p.player.socketId,action,{turnId:s.turnId,...args});
  const move=(p,option)=>act(p,option.action,option);
  const pickGeneral=()=>act(actor(),'choose_general',{generalId:s.candidates[0]});
  const until=(phase,max=100)=>{
    for(let i=0;i<max && r.phase!==phase && r.status==='playing';i++) clock.next();
    assert.equal(r.phase,phase);
  };
  const doPlay=(type,target,extra={})=>{
    const p=actor(), c=p.hand.find(c=>c.type===type);
    assert(c,'missing '+type);
    act(p,'play_card',{cardId:c.id,...(target&&{targetId:target.id}),...extra});
  };
  const response=(p,type)=>act(p,'respond',{cardId:p.hand.find(c=>c.type===type).id});
  const pass=()=>act(actor(),'pass');
  const noCounter=()=>{
    assert.equal(r.phase,'COUNTER');
    for(const p of order) if(p.alive&&!s.passed.has(p.id)) act(p,'pass');
  };
  const decline=()=>{
    let i=0;
    while(r.phase==='DYING'){ assert(i++<n); pass(); }
  };
  return {m,r,s,lord,order,clock,events,notices,actor,act,move,full,view,pickGeneral,until,doPlay,response,pass,noCounter,decline};
}

// Controlled fixtures use the real manager and actions. Only tests replace
// dealt cards: there is no debug route in the production game.
function table(n=5,seed=47){
  const x=start(n,n,seed);
  while(x.r.phase==='SELECT_GENERAL') x.pickGeneral();
  x.until('PLAY');
  for(const p of x.order) {
    hand(p);
    p.generalId='liubei';
    p.hp=p.maxHp=4;
  }
  return x;
}
function publicView(v) {
  const {me,serverNow,threeKingdoms:{self,...game},...base}=v;
  return {...base,threeKingdoms:game};
}

const counts = {5:[1,1,2,1],6:[1,1,3,1],7:[1,2,3,1],8:[1,2,4,1]};
const roleIds = ['lord','loyalist','rebel','spy'];
test('catalog has twelve distinct generals, explicit interactions, 136 physical cards and five weapon ranges',()=>{
  assert.equal(generals.length,12);
  assert.equal(new Set(generals.map(g=>g.id)).size,12);
  assert.equal(new Set(generals.map(g=>g.skill.name)).size,12);
  assert(generals.every(g=>[3,4].includes(g.hp)&&g.skill.limit&&g.skill.timing&&g.skill.description));
  assert.deepEqual(cards.filter(c=>c.slot==='weapon').map(c=>c.range),[1,2,3,4,5]);
  const deck=newDeck(seedRng(17));
  assert.equal(deck.length,136);
  assert.equal(new Set(deck.map(c=>c.id)).size,136);
  assert(deck.every(c=>c.rank>=1&&c.rank<=13));
  assert.equal(cards.length,25);
  for(const def of cards) assert.equal(deck.filter(c=>c.type===def.type).length,def.count);
  const m=new GameManager();
  m.createRoom('a','主桌',gameType);
  for(let i=0;i<3;i++)m.addBot('a');
  assert.throws(()=>m.startGame('a'));
  for(let i=0;i<4;i++)m.addBot('a');
  assert.throws(()=>m.addBot('a'));
});

for(const n of [5,6,7,8]) test(n+' seats: exact identities, private three choices, lord starts, unique generals and phase order',()=>{
  const {s,r,order,actor,view,act,full,pickGeneral,lord,clock}=start(n);
  assert.deepEqual(roleIds.map(role=>order.filter(p=>p.role===role).length),counts[n]);
  assert.equal(lord.role,'lord');
  const assigned=new Set();
  for(const p of order) {
    assert.equal(p,actor());
    assert.equal(r.phase,'SELECT_GENERAL');
    const current=view(p);
    assert.equal(new Set(current.self.candidates).size,3);
    assert(current.self.candidates.every(id=>!assigned.has(id)));
    for(const q of order) {
      const other=view(q);
      assert.equal(other.self.role,q.role);
      assert.equal(other.self.candidates.length,p===q?3:0);
      assert.equal(other.self.legal.length,p===q?3:0);
      assert.deepEqual(publicView(full(q)),publicView(full(p)));
      assert(other.seats.every(t=>t.role===(t.playerId===lord.id?'lord':null)));
    }
    const previous=s.turnId;
    const selected=s.candidates[0];
    const invalid=generals.find(g=>!s.candidates.includes(g.id));
    assert.throws(()=>act(p,'choose_general',{generalId:invalid.id}));
    assert.throws(()=>act(order.find(q=>q!==p),'choose_general',{generalId:selected}));
    pickGeneral();
    assert.throws(()=>act(p,'choose_general',{generalId:selected,turnId:previous}));
    assert.equal(p.generalId,selected);
    assigned.add(selected);
    assert.equal(p.hp,generalById[selected].hp+Number(p===lord));
    assert.equal(p.hp,p.maxHp);
  }
  assert(order.every(p=>p.hand.length===4));
  assert.equal(assigned.size,n);
  assert.equal(s.activeId,lord.id);
  const phases=[];
  for(let i=0;i<4;i++) {phases.push(r.phase);if(i!==3)clock.next();}
  assert.equal(lord.hand.length,6);
  act(lord,'end_play');
  phases.push(r.phase);
  const d=view(lord).self.discardCount;
  assert.equal(d,6-lord.hp);
  const ids=lord.hand.map(c=>c.id);
  assert.throws(()=>act(lord,'discard',{cardIds:ids.slice(0,d-1)}));
  assert.throws(()=>act(lord,'discard',{cardIds:[order[1].hand[0].id,...ids.slice(1,d)]}));
  act(lord,'discard',{cardIds:ids.slice(0,d)});
  phases.push(r.phase);
  assert.deepEqual(phases,['PREPARE','JUDGE','DRAW','PLAY','DISCARD','END']);
  assert.equal(lord.hand.length,lord.hp);
  clock.next();
  assert.equal(s.activeId,order[1].id);
  assert.equal(s.turnNumber,2);
});

test('live seat ring closes on death, mounts are directional, all ranges and legal targets are authoritative',()=>{
  const {s,order,view,doPlay,r}=table(8);
  const [a,b,c,d,e,f,g,h]=order;
  assert.deepEqual(order.slice(1).map(p=>distance(s,a,p)),[1,2,3,4,3,2,1]);
  c.alive=c.player.alive=false;
  assert.equal(distance(s,a,d),2);
  assert.equal(distance(s,a,h),1);
  assert.equal(distance(s,a,c),Infinity);
  assert.equal(distance(s,a,a),Infinity);
  c.alive=c.player.alive=true;
  equip(e,'guard');
  assert.equal(distance(s,a,e),5);
  assert.equal(distance(s,e,a),4);
  hand(a,'slash','steal');
  assert.throws(()=>doPlay('slash',a));
  assert.throws(()=>doPlay('slash',e));
  assert.throws(()=>doPlay('steal',e,{zone:'defHorse'}));
  for(const type of ['twin','hook','breaker','pike','bow']) {
    equip(a,type);
    const expected=order.slice(1).filter(p=>distance(s,a,p)<=range(a)).map(p=>p.id);
    const options=view(a).self.legal.filter(cmd=>cmd.cardId===a.hand[0].id);
    assert.deepEqual(options.map(c=>c.targetId),expected);
    if(type!=='bow') assert.throws(()=>doPlay('slash',e));
  }
  assert.equal(view(a).distances[a.id][e.id],5);
  equip(a,'courser');
  assert.equal(distance(s,a,b),1);
  assert.equal(distance(s,a,e),4);
  assert.equal(distance(s,a,g),1);
  assert.equal(distance(s,g,a),2);
  doPlay('slash',e);
  assert.equal(r.phase,'RESPOND');
  assert.equal(a.hand.length,2,'bow draws exactly one for a far attack');
});

test('slash, wine, dodge, single limit, equipment replacement and stale actions',()=>{
  const {order,s,r,doPlay,act,response,pass,view}=table();
  const [a,b]=order;
  hand(a,'slash','wine','wine','slash','twin','slash','hook');
  hand(b,'dodge');
  const old=s.turnId;
  doPlay('wine');
  assert.throws(()=>doPlay('wine'));
  assert.throws(()=>act(a,'end_play',{turnId:old}));
  doPlay('slash',b);
  assert(!s.wine);
  assert.throws(()=>act(a,'pass'));
  assert.throws(()=>act(b,'respond',{cardId:a.hand[0].id}));
  response(b,'dodge');
  assert.equal(b.hp,4);
  assert.throws(()=>doPlay('slash',b));
  doPlay('twin');
  assert.equal(view(a).attackLimit,2);
  doPlay('slash',b);
  pass();
  assert.equal(b.hp,3);
  assert.throws(()=>doPlay('slash',b));
  doPlay('hook');
  assert.equal(s.attackUsed,2);
  assert.equal(view(a).attackLimit,1);
  assert.throws(()=>doPlay('slash',b));
  assert.equal(r.phase,'PLAY');
});

test('wine adds damage before armor, scale refreshes next turn, mirror is optional only through its judgment, breaker bypasses armor',()=>{
  const x=table(),[a,b]=x.order;
  hand(a,'twin','wine','slash','slash');
  equip(b,'scale');
  x.doPlay('twin'); x.doPlay('wine'); x.doPlay('slash',b); x.pass();
  assert.equal(b.hp,3);
  x.doPlay('slash',b); x.pass();
  assert.equal(b.hp,2,'second slash not reduced');
  const y=table(),[c,d]=y.order;
  equip(d,'mirror');
  hand(c,'slash','slash','slash','twin','breaker');
  hand(d,'dodge');
  y.doPlay('twin');
  y.s.deck.push(card('dodge','heart'));
  y.doPlay('slash',d);
  assert.equal(y.r.phase,'PLAY');
  assert.equal(d.hp,4);
  assert.equal(d.hand.length,1);
  y.s.deck.push(card('wine','club'));
  y.doPlay('slash',d);
  assert.equal(y.r.phase,'RESPOND');
  y.response(d,'dodge');
  const z=table(),[e,f]=z.order;
  hand(e,'breaker','wine','slash');
  equip(f,'scale');
  z.doPlay('breaker'); z.doPlay('wine'); z.doPlay('slash',f); z.pass();
  assert.equal(f.hp,2);
  const j=table(),[g,h]=j.order;
  hand(g,'breaker','slash'); equip(h,'mirror');
  j.s.deck.push(card('peach','heart'));
  j.doPlay('breaker'); j.doPlay('slash',h); j.pass();
  assert.equal(h.hp,3);
  assert.equal(j.s.deck.at(-1).type,'peach');
});

test('dying starts with the victim, skips dead seats, requires enough healing and allows only self wine',()=>{
  const x=table(6),[a,b,c,d,e]=x.order;
  c.alive=c.player.alive=false;
  mockHp(b,1);
  hand(a,'wine','slash'); hand(b,'wine'); hand(d,'wine','peach'); hand(e,'peach');
  x.doPlay('wine'); x.doPlay('slash',b); x.pass();
  assert.equal(x.r.phase,'DYING');
  assert.equal(b.hp,-1);
  assert.equal(x.actor(),b);
  assert.throws(()=>x.response(e,'peach'));
  x.response(b,'wine');
  assert.equal(b.hp,0);
  assert.equal(x.actor(),b);
  x.pass();
  assert.equal(x.actor(),d);
  assert.throws(()=>x.response(d,'wine'));
  x.pass();
  assert.equal(x.actor(),e);
  x.response(e,'peach');
  assert.equal(b.hp,1);
  assert(b.alive && b.player.alive);
  assert.equal(e.hand.length,1,'saving another activates Liu Bei');
  assert.equal(x.r.phase,'PLAY');
  assert.equal(x.s.activeId,a.id);
});

test('all living seats get a turn to rescue, killed rebel is exposed, killer draws three, living roles stay hidden',()=>{
  const x=table(6), [a]=x.order,b=x.order.find(p=>p.role==='rebel');
  equip(a,'bow'); hand(a,'slash'); hand(b,'dodge','peach');
  equip(b,'guard','mirror');
  b.delays.push(card('storm'));
  mockHp(b,1);
  x.s.deck.push(card('slash','club'),card('slash','club'));
  x.doPlay('slash',b); x.pass();
  const before=a.hand.length, rescueOrder=[];
  while(x.r.phase==='DYING'){rescueOrder.push(x.actor().id);x.pass();}
  assert.deepEqual(rescueOrder,[b.id,...clockwise(x.s,b,false).map(p=>p.id)]);
  assert.equal(a.hand.length,before+3);
  assert(!b.alive && !b.player.alive);
  assert(!b.hand.length && !b.delays.length && !Object.values(b.equipment).some(Boolean));
  assert.equal(x.view(a).seats.find(q=>q.playerId===b.id).role,'rebel');
  assert(x.view(b).seats.every(q=>q.playerId===a.id || !q.alive || q.role===null));
  assert.throws(()=>x.act(b,'pass'));
});

test('lord killing loyalist discards every hand card and equipment but not a delayed card',()=>{
  const x=table(),a=x.lord,b=x.order.find(p=>p.role==='loyalist');
  mockHp(b,1); hand(a,'slash','peach','wine'); equip(a,'breaker','scale','guard','courser');
  a.delays.push(card('storm'));
  x.doPlay('slash',b);x.pass();x.decline();
  assert(!b.alive);
  assert.equal(a.hand.length,0);
  assert(!Object.values(a.equipment).some(Boolean));
  assert.equal(a.delays.length,1);
  assert.equal(x.r.status,'playing');
});

test('every survival subset at 5–8 seats respects lord, court, rebel and sole spy victories',()=>{
  for(const n of [5,6,7,8]){
    const {s}=table(n);
    for(let mask=0;mask<2**n;mask++){
      s.seats.forEach((p,i)=>{p.alive=Boolean(mask & (1<<i));});
      const live=s.seats.filter(p=>p.alive).map(p=>p.role);
      const team=live.includes('lord') ? (live.includes('rebel')||live.includes('spy') ? null:'court')
        : live.length===1 && live[0]==='spy' ? 'spy':'rebels';
      assert.equal(outcome(s)?.winnerTeam??null,team);
    }
  }
  assert.equal(won('loyalist','court'),true);
  assert.equal(won('lord','court'),true);
  assert.equal(won('rebel','rebels'),true);
  assert.equal(won('spy','spy'),true);
  assert.equal(won('spy','rebels'),false);
});

for(const result of ['court','spy','rebels']) test('actual death triggers '+result+' outcome once, with no private conclusion leak',()=>{
  const x=table(), lord=x.lord, spy=x.order.find(p=>p.role==='spy');
  const victim=result==='court'?spy:lord;
  const attacker=result==='spy'?spy:x.order.find(p=>p.role==='rebel');
  if(result!=='rebels') {
    for(const p of x.order) if(p!==lord && p!==spy) p.alive=p.player.alive=false;
  }
  mockHp(victim,1);
  if(victim===lord){
    hand(lord,'duel'); hand(attacker,'slash');
    x.doPlay('duel',attacker); x.noCounter();
    x.response(attacker,'slash'); x.pass();
  } else {
    hand(lord,'slash');
    x.doPlay('slash',spy); x.pass();
  }
  x.decline();
  assert.equal(x.r.winnerTeam,result);
  assert.equal(x.events.length,1);
  assert.deepEqual(x.events[0],{name:'game_over',data:{winnerId:null,winnerTeam:result,reason:x.s.result.reason}});
  assert.equal(x.r.phase,'GAME_OVER');
  assert.equal(x.clock.jobs.size,0);
  const survivor=x.order.find(p=>p.alive);
  const oldSocket=survivor.player.socketId, token=survivor.player.token;
  x.m.handleDisconnect(oldSocket);
  assert.throws(()=>x.m.joinRoom('fake',x.r.code,survivor.name));
  assert(x.m.joinRoom('back',x.r.code,survivor.name,token).reconnected);
  assert.equal(x.view(survivor).self.role,survivor.role);
  x.m.clearAllTimers(x.r);
});

function assertOnlyMine(state, s, id) {
  const g=state.threeKingdoms;
  const mine=s.seats.find(p=>p.id===id);
  const wire=JSON.stringify(state);
  if(mine) {
    assert.deepEqual(g.self.hand,mine.hand);
    assert.equal(g.self.role,mine.role);
  } else assert.equal(g.self,null);
  for(const p of s.seats) {
    const row=g.seats.find(q=>q.playerId===p.id);
    assert.equal(row.role,p.alive && p.role!=='lord'?null:p.role);
    assert.equal(row.handCount,p.hand.length);
    if(p!==mine) for(const c of p.hand) assert(!wire.includes(c.id),'foreign hand id in snapshot');
    if(p.player.token) assert(!wire.includes(p.player.token));
  }
  for(const c of s.deck) assert(!wire.includes(c.id),'deck id in snapshot');
  assert(!g.seats.some(p=>'hand' in p || 'passed' in p || 'legal' in p || 'candidates' in p));
  assert(!state.players.some(p=>'hand' in p || 'role' in p || 'passed' in p));
}

test('role, hand and deck secrecy for every seat and spectator, including log and bot decisions',()=>{
  const x=table(7);
  const watch=x.m.joinRoom('watch',x.r.code,'看客').player;
  assert(watch.spectator);
  for(const p of x.order) hand(p,'slash','steal','borrow','demolish','peach','nullify');
  equip(x.order[2],'bow');
  for(const p of [...x.order,watch]) {
    const before=structuredClone(x.full(p));
    assertOnlyMine(before,x.s,p.id);
    const other=x.order.filter(q=>q!==x.lord && q!==p);
    const hidden=x.order.filter(q=>q!==p);
    const roles=other.map(q=>q.role);
    const saved=hidden.map(q=>[...q.hand]);
    other.forEach((q,i)=>q.role=roles[(i+1)%roles.length]);
    hidden.forEach(q=>hand(q,...q.hand.map(()=>'dodge')));
    x.s.deck.reverse();
    const after=x.full(p);
    assert.deepEqual(after,before);
    assert.deepEqual(botCommand(after,seedRng(194)),botCommand(before,seedRng(194)));
    other.forEach((q,i)=>q.role=roles[i]);
    hidden.forEach((q,i)=>hand(q,...saved[i]));
    x.s.deck.reverse();
  }
  for(const log of x.r.logs) assert.doesNotMatch(JSON.stringify(log),/忠臣|反贼|内奸|loyalist|rebel|spy|test-card-/);
  const view=x.view(x.lord);
  view.self.hand[0].type='dodge';
  view.seats.find(q=>q.playerId===x.order[2].id).equipment.weapon.type='twin';
  assert.equal(x.lord.hand[0].type,'slash');
  assert.equal(x.order[2].equipment.weapon.type,'bow');
  assert.throws(()=>x.m.dispatchGameAction('watch','end_play',{turnId:x.s.turnId}));
});

test('counter window shows only total and own pass, no hand-dependent prompts, one counter wins',()=>{
  const x=table();
  const [a,b,c,d,e]=x.order;
  hand(a,'arrows');
  hand(b,'nullify');
  hand(c,'dodge');
  hand(d,'nullify');
  x.doPlay('arrows');
  const before=x.view(b);
  const logs=structuredClone(x.r.logs);
  const deadline=x.s.deadlineAt;
  assert.equal(deadline-x.clock.now(),6000);
  assert.equal(before.requiredCount,5);
  assert.equal(before.actorId,null);
  assert.deepEqual(x.view(e).self.legal,[{action:'pass'}]);
  assert.throws(()=>x.act(c,'respond',{cardId:b.hand[0].id}));
  assert.throws(()=>x.response(c,'dodge'));
  x.act(b,'pass');
  assert.throws(()=>x.act(b,'pass'));
  assert.throws(()=>x.response(b,'nullify'));
  assert.equal(x.s.deadlineAt,deadline);
  for(const p of x.order) {
    const state=x.full(p);
    assertOnlyMine(state,x.s,p.id);
    const {self,...publicGame}=state.threeKingdoms;
    const {self:unused,...previous}=before;
    assert.deepEqual(publicGame,{...previous,submittedCount:1});
    assert.equal(self.passed,p===b);
    assert.deepEqual(state.logs,logs);
  }
  x.response(d,'nullify');
  assert.equal(x.r.phase,'PLAY');
  assert.equal(d.hand.length,0);
  assert.equal(x.s.passed.size,0);
  assert(x.order.every(p=>p.hp===4));
  assert.throws(()=>x.act(b,'respond',{cardId:b.hand[0].id,turnId:before.turnId}));
  assert.equal(x.s.events.filter(e=>e.type==='cancel').length,1);
});

function reconnect(x,p,suffix) {
  const old=p.player.socketId;
  const previous=structuredClone(x.view(p));
  const token=p.player.token;
  x.m.handleDisconnect(old);
  assert.throws(()=>x.m.joinRoom('forged-'+suffix,x.r.code,p.name));
  assert.throws(()=>x.m.joinRoom('bad-'+suffix,x.r.code,p.name,'wrong'));
  const resumed=x.m.joinRoom('back-'+suffix,x.r.code,p.name,token);
  assert(resumed.reconnected);
  assert.equal(resumed.player.id,p.id);
  assert.deepEqual(x.view(p),previous);
  assert.throws(()=>x.m.dispatchGameAction(old,'pass',{turnId:x.s.turnId}));
}

test('seat token recovers private candidates, dying prompt, hand and active deadline',()=>{
  const first=start();
  reconnect(first,first.lord,'select');
  first.pickGeneral();
  const x=table();
  const [a,b,c]=x.order;
  hand(a,'slash');
  hand(b,'wine');
  hand(c,'peach');
  b.hp=1;
  x.doPlay('slash',b);
  reconnect(x,b,'response');
  x.pass();
  assert.equal(x.r.phase,'DYING');
  reconnect(x,b,'dying');
  x.response(b,'wine');
  assert.equal(b.hp,1);
  assert.equal(x.r.phase,'PLAY');
  assert.equal(x.actor(),a);
  assertOnlyMine(x.full(c),x.s,c.id);
});

test('host kick during selection retains a sealed seat, native bot continues to game over and retires',()=>{
  const x=start(6,2,83);
  const {s,m,r,clock}=x;
  const host=s.seats[0], guest=s.seats[1];
  while(x.actor()!==guest){
    if(x.actor()===host) x.pickGeneral();
    else clock.next();
  }
  const {id,role,name}=guest;
  const {token,socketId}=guest.player;
  const menu=x.view(guest).self.candidates;
  const deadline=s.deadlineAt;
  assert.throws(()=>m.kickPlayer('s1',host.id),/房主/);
  assert.throws(()=>m.kickPlayer('s0',host.id),/自己/);
  m.kickPlayer('s0',id);
  assert.deepEqual(x.notices,[{id,name:'kicked',data:{message:'你已被房主移出房间'}}]);
  assert(guest.player.isBot && guest.player.takeover);
  assert.equal(s.deadlineAt,deadline);
  assert.equal(guest.role,role);
  assert.equal(guest.id,id);
  assert.throws(()=>m.joinRoom('again',r.code,name,token),/移出/);
  assert.throws(()=>m.dispatchGameAction(socketId,'choose_general',{generalId:menu[0],turnId:s.turnId}));
  assertOnlyMine(x.full(host),s,host.id);
  assert.equal(x.view(host).seats.find(p=>p.playerId===id).role,guest===x.lord?'lord':null);
  clock.next();
  assert(menu.includes(guest.generalId));
  const rng=seedRng(451);
  for(let count=0;r.status==='playing';count++){
    assert(count<20000);
    const cmd=botCommand(x.full(host),rng);
    if(cmd) x.move(host,cmd);
    else clock.next();
  }
  assert.equal(r.status,'finished');
  conservation(s);
  assert.equal(clock.jobs.size,0);
  assert.equal(x.events.length,1);
  m.returnToLobby('s0');
  assert.equal(r.kingdoms,null);
  assert.equal(x.view(host),null);
  assert.equal(r.players.length,5);
  assert(r.players.every(p=>p.id!==id&&!p.takeover&&!p.hand.length));
});

test('replacement preserves counter pass and private hand, cannot reply twice or extend the window',()=>{
  const x=table(6);
  const [a,b]=x.order;
  const q=x.order.find(t=>t!==a&&t.player.socketId!=='s0');
  hand(a,'fire');
  hand(q,'nullify','wine','dodge');
  equip(q,'mirror','twin');
  x.doPlay('fire',b);
  x.act(q,'pass');
  const privateSeat=structuredClone(x.view(q)), count=x.clock.jobs.size;
  x.m.kickPlayer('s0',q.id);
  assert.deepEqual(x.view(q),privateSeat);
  assert.equal(x.clock.jobs.size,count);
  x.clock.tick(1000);
  assert.equal(x.r.phase,'COUNTER');
  assert.equal(x.s.passed.size,1);
  assertOnlyMine(x.full(a),x.s,a.id);
  x.s.deck.push(card('peach','club'));
  x.clock.tick(5000);
  assert.equal(x.r.phase,'PLAY');
  assert.equal(b.hp,3);
  assert.equal(q.hand.length,3);
});

test('replacement answers a pending attack from its own hand without resetting the turn',()=>{
  const x=table();
  const q=[x.order.at(-1),x.order[1]].find(t=>t.player.socketId!=='s0');
  hand(x.lord,'slash');
  hand(q,'dodge','wine');
  const saved=q.hand[1].id;
  x.doPlay('slash',q);
  x.clock.tick(5100);
  const prompt=x.s.turnId, deadline=x.s.deadlineAt;
  x.m.kickPlayer('s0',q.id);
  assert.equal(x.s.turnId,prompt);
  assert.equal(x.s.deadlineAt,deadline);
  assertOnlyMine(x.full(x.lord),x.s,x.lord.id);
  x.clock.tick(10);
  assert.equal(q.hp,4);
  assert.equal(q.hand.length,1);
  assert.equal(q.hand[0].id,saved);
  assert.equal(x.r.phase,'PLAY');
  assert.equal(x.actor(),x.lord);
});

test('fire and flood check red/black judgment, choose equipment or damage, Zhou Yu draws before resolving once',()=>{
  const x=table(),[a,b,c,d]=x.order;
  a.generalId='zhouyu'; c.generalId='caocao';
  hand(a,'fire','fire','flood','flood','fire');
  hand(b,'nullify');
  equip(c,'courser','scale','guard');
  x.doPlay('fire',b); x.response(b,'nullify');
  assert.equal(b.hp,4);
  assert.equal(a.hand.length,4);
  x.s.deck.push(card('slash','heart'),card('dodge'),card('peach'));
  x.doPlay('fire',b); x.noCounter();
  assert.equal(b.hp,2);
  assert.deepEqual(a.hand.slice(-2).map(q=>q.type),['peach','dodge']);
  x.s.deck.push(card('dodge','spade'));
  x.doPlay('fire',d); x.noCounter();
  assert.equal(d.hp,3);
  assert.equal(a.hand.length,4);
  x.doPlay('flood',c); x.noCounter();
  assert.equal(x.view(c).prompt.reason,'flood');
  assert.throws(()=>x.act(c,'shed_equipment',{zone:'weapon'}));
  assert.throws(()=>x.act(c,'shed_equipment',{zone:'hand'}));
  x.act(c,'shed_equipment',{zone:'armor'});
  assert(!c.equipment.armor);
  assert.equal(c.hp,4);
  x.doPlay('flood',c); x.noCounter(); x.pass();
  assert.equal(c.hp,3);
  assert.equal(c.hand.length,1);
  assert.equal(a.hand.length,2);
});

test('Si Ma Yi only draws for another seat cancelling a trick, includes placing delays, once per turn',()=>{
  const x=table(), [a,b]=x.order;
  a.generalId='simayi';
  hand(a,'nullify','duel','detain','arrows');
  hand(b,'nullify','nullify');
  x.doPlay('duel',b);
  x.response(a,'nullify');
  assert.equal(a.hand.length,2);
  x.doPlay('detain',b);
  x.response(b,'nullify');
  assert.equal(b.delays.length,0);
  assert.equal(a.hand.length,3);
  x.doPlay('arrows');
  x.response(b,'nullify');
  assert.equal(a.hand.length,2);
  assert(x.order.every(q=>q.hp===4));
  assert.equal(x.s.events.filter(e=>e.type==='skill').length,1);
});

test('borrow validates armed target and its victim range, suppresses active bonuses or surrenders weapon',()=>{
  const x=table(6), [a,b,c,d]=x.order;
  b.generalId='guanyu';
  hand(a,'wine','borrow','borrow');
  hand(b,card('slash','heart'));
  equip(b,'twin');
  x.doPlay('wine');
  for(const [who,victim] of [[c,b],[b,b],[b,d],[a,b]]){
    assert.throws(()=>x.doPlay('borrow',who,{victimId:victim.id}));
  }
  x.doPlay('borrow',b,{victimId:c.id});
  assert.equal(x.view(d).events.at(-1).victimId,c.id);
  x.noCounter();
  assert.equal(x.actor(),b);
  assert.equal(x.view(b).prompt.targetId,c.id);
  x.response(b,'slash');
  assert.equal(x.actor(),c);
  x.pass();
  assert.equal(c.hp,3);
  assert.equal(x.s.attackUsed,0);
  assert(x.s.wine);
  assert.equal(b.hand.length,0);
  const old=b.equipment.weapon.id;
  x.doPlay('borrow',b,{victimId:a.id}); x.noCounter(); x.pass();
  assert.equal(b.equipment.weapon,null);
  assert.equal(a.hand[0].type,'twin');
  assert.notEqual(a.hand[0].id,old);
});

test('steal and demolish allow only zones, respect range, remint hand ids and conceal sampled types',()=>{
  const x=table(),[a,b,c]=x.order;
  hand(a,'steal','demolish','demolish','steal');
  hand(b,'peach'); hand(c,'wine');
  const [saved]=b.hand, [discard]=c.hand;
  equip(b,'guard');
  b.delays.push(card('detain'));
  assert.throws(()=>x.doPlay('steal',b,{zone:'hand'}));
  assert.throws(()=>x.doPlay('demolish',b,{zone:saved.id}));
  assert.throws(()=>x.doPlay('demolish',b,{zone:'storm'}));
  x.doPlay('demolish',b,{zone:'defHorse'}); x.noCounter();
  assert.equal(b.equipment.defHorse,null);
  x.doPlay('steal',b,{zone:'hand'});
  assert.equal(x.view(c).events.at(-1).zone,'hand');
  x.noCounter();
  const stolen=a.hand.at(-1);
  assert.equal(stolen.type,'peach');
  assert.notEqual(stolen.id,saved.id);
  assert(!b.hand.length);
  x.doPlay('demolish',c,{zone:'hand'}); x.noCounter();
  assert(!c.hand.length);
  x.doPlay('steal',b,{zone:'detain'}); x.noCounter();
  assert(!b.delays.length);
  assert.equal(a.hand.at(-1).type,'detain');
  const outsider=x.full(x.order[4]);
  assertOnlyMine(outsider,x.s,x.order[4].id);
  const json=JSON.stringify(outsider);
  assert(!json.includes(saved.id)&&!json.includes(discard.id));
  assert.doesNotMatch(json,/桃|酒|peach|wine":true/);
});

test('duel alternates slash without normal use or range, dying during own turn skips straight to next living seat',()=>{
  const x=table(6),[a,b,c,d]=x.order;
  b.generalId='guanyu';
  hand(a,'duel','slash','wine');
  hand(d,'slash','slash');
  x.doPlay('wine');
  x.doPlay('duel',d); x.noCounter();
  assert.equal(x.actor(),d);
  x.response(d,'slash'); x.response(a,'slash'); x.response(d,'slash'); x.pass();
  assert.equal(a.hp,3);
  assert(x.s.wine);
  assert.equal(x.s.attackUsed,0);
  x.act(a,'end_play');
  x.until('PLAY');
  assert.equal(x.actor(),b);
  hand(b,'duel','peach');
  hand(a,'slash');
  b.hp=1;
  x.doPlay('duel',a); x.noCounter();
  x.response(a,'slash'); x.pass(); x.decline();
  assert(!b.alive);
  assert.equal(x.r.phase,'PREPARE');
  assert.equal(x.s.activeId,c.id);
  assert.equal(x.s.turnNumber,3);
});

test('arrows ask every other player in order, garden heals living seats only, harvest resolves publicly and times out',()=>{
  const x=table(6),[a,b,c,d,e,f]=x.order;
  f.alive=f.player.alive=false;
  f.hp=0;
  hand(a,'arrows','garden','harvest');
  hand(b,'dodge');
  hand(e,'dodge');
  c.generalId='xiahoudun';
  x.doPlay('arrows'); x.noCounter();
  for(const p of [b,c,d,e]){
    assert.equal(x.actor(),p);
    assert.equal(x.view(p).prompt.reason,'arrows');
    if(p===b||p===e)x.response(p,'dodge');
    else x.pass();
  }
  assert.deepEqual(x.order.map(p=>p.hp),[4,4,3,3,4,0]);
  assert.equal(a.hand.length,2);
  x.doPlay('garden'); x.noCounter();
  assert.deepEqual(x.order.map(p=>p.hp),[4,4,4,4,4,0]);
  x.doPlay('harvest'); x.noCounter();
  assert.equal(x.s.market.length,5);
  assert.deepEqual(x.view(f).market,x.s.market);
  const old=x.s.market.at(-1);
  assert.throws(()=>x.act(c,'take_card',{cardId:old.id}));
  x.act(a,'take_card',{cardId:old.id});
  assert.equal(a.hand[0].type,old.type);
  assert.notEqual(a.hand[0].id,old.id);
  assert.throws(()=>x.act(b,'take_card',{cardId:old.id}));
  for(const p of [b,c,d,e]) {
    assert.equal(x.actor(),p);
    const next=x.s.market[0];
    x.clock.tick(10000);
    assert.equal(p.hand[0].type,next.type);
    assert.notEqual(p.hand[0].id,next.id);
  }
  assert(!x.s.market.length);
  assert.equal(x.r.phase,'PLAY');
});

function nextJudge(x) {
  const p=x.actor();
  x.act(p,'end_play');
  x.until('JUDGE');
}

test('detain cannot stack, skips only PLAY on black, still draws and processes Diao Chan at END',()=>{
  const x=table(),[a,b,c]=x.order;
  b.generalId='diaochan';
  b.hp=b.maxHp=3;
  hand(a,'detain','detain');
  x.doPlay('detain',b);x.noCounter();
  assert.equal(b.delays.length,1);
  assert.throws(()=>x.doPlay('detain',b));
  nextJudge(x);
  x.s.deck.push(card('dodge','club'));
  x.clock.next();
  assert.equal(x.r.phase,'DRAW');
  assert.equal(b.hand.length,2);
  assert(!b.delays.length);
  x.clock.next();
  assert.equal(x.r.phase,'DISCARD');
  x.clock.next();
  assert.equal(x.r.phase,'END');
  assert.equal(b.hand.length,3);
  x.clock.next();
  assert.equal(x.s.activeId,c.id);
});

test('Zhuge Liang rerolls only the first harmful delay and later lightning is unsourced',()=>{
  const x=table(),[,b]=x.order;
  b.generalId='zhugeliang';
  b.hp=b.maxHp=3;
  b.delays.push(card('detain'),card('storm'));
  nextJudge(x);
  x.s.deck.push(card('slash','spade',6),card('wine','diamond'),card('dodge','club'));
  x.clock.next();
  assert.equal(x.r.phase,'DYING');
  assert.equal(b.hp,0);
  assert.equal(x.s.skipPlay,false);
  assert.equal(x.view(b).prompt.sourceId,null);
  assert.equal(x.s.events.filter(e=>e.type==='judge').length,3);
  assert.equal(x.s.events.filter(e=>e.type==='skill').length,1);
  x.decline();
  assert(!b.alive);
  assert(!x.s.events.some(e=>e.type==='reward'||e.type==='penalty'));
  assert.equal(x.r.phase,'PREPARE');
});

test('storm placement, safe transfer over an occupied seat, subsequent hit and per-turn armor reset',()=>{
  const x=table(),[a,b,c,d]=x.order;
  hand(a,'storm','storm','slash'); equip(b,'scale');
  x.doPlay('storm'); x.noCounter();
  assert.equal(a.delays[0].type,'storm');
  assert.throws(()=>x.doPlay('storm'));
  x.doPlay('slash',b);x.pass();
  assert.equal(b.hp,4);
  b.delays.push(card('storm'));
  nextJudge(x);
  x.s.deck.push(card('peach','spade',1));
  x.until('PLAY');
  assert.equal(b.hp,2);
  assert(!b.delays.length);
  c.delays.push(card('storm'));
  d.delays.push(card('storm'));
  nextJudge(x);
  x.s.deck.push(card('dodge','spade',7));
  x.until('PLAY');
  assert.equal(c.hp,4);
  assert(!c.delays.length);
  assert.equal(d.delays.length,1);
  assert.equal(x.order[4].delays[0].type,'storm');
  assert.equal(x.s.events.filter(e=>e.type==='armor').length,2);
});

test('Zhang Fei, Zhao Yun and hook distinguish physical dodge from mirror, shared limits never reset by swapping',()=>{
  const x=table(),[a,b]=x.order;
  a.generalId='zhangfei'; b.generalId='zhaoyun';
  hand(a,'wine','slash','slash'); equip(a,'hook');
  hand(b,'dodge'); equip(b,'mirror');
  x.doPlay('wine');
  x.s.deck.push(card('peach'),card('wine','heart'));
  x.doPlay('slash',b);
  assert.equal(x.s.attackUsed,0);
  assert(!x.s.wine);
  assert.equal(a.hand.length,2);
  assert.equal(b.hand.length,1);
  x.s.deck.push(card('peach'),card('wine','spade'));
  x.doPlay('slash',b);
  x.response(b,'dodge');
  assert.equal(x.s.attackUsed,1);
  assert.equal(a.hand.length,1);
  assert.equal(b.hand[0].type,'peach');
  assert.equal(b.hp,4);
});

test('Guan Yu red attack draws before evasion, Cao Cao and Xiahou Dun trigger only after damage',()=>{
  const x=table(),[a,b]=x.order;
  a.generalId='guanyu'; b.generalId='caocao';
  hand(a,card('slash','heart'),card('slash','diamond'),'fire');
  equip(a,'twin');
  hand(b,'dodge');
  x.doPlay('slash',b);
  assert.equal(a.hand.length,3);
  x.response(b,'dodge');
  assert.equal(b.hand.length,0);
  x.doPlay('slash',b); x.pass();
  assert.equal(a.hand.length,2);
  assert.equal(b.hand.length,1);
  x.s.deck.push(card('peach','heart'));
  x.doPlay('fire',b); x.noCounter();
  assert.equal(b.hp,1);
  assert.equal(b.hand.length,1);
  const y=table(),[c,d]=y.order;
  d.generalId='xiahoudun'; equip(d,'scale'); equip(c,'twin');
  hand(c,'slash','slash','peach');
  y.doPlay('slash',d); y.pass();
  assert.equal(c.hand.length,2);
  y.doPlay('slash',d); y.pass();
  assert.equal(c.hand.length,0);
  assert.equal(c.equipment.weapon.type,'twin');
});

test('Sun Quan differentiates empty and occupied slots, Lu Bu stacks wine before armor, distant pike drops one card',()=>{
  for(const replaced of [true,false]){
    const x=table(),a=x.lord;
    a.generalId='sunquan';
    hand(a,'hook','guard');
    if(replaced) equip(a,'bow');
    x.doPlay('hook'); x.doPlay('guard');
    assert.equal(a.hand.length,replaced?2:1);
  }
  const y=table(8),[a,,,d]=y.order;
  a.generalId='lvbu'; a.hp=2; equip(a,'pike'); equip(d,'scale');
  hand(a,'wine','slash'); hand(d,'peach','dodge');
  y.doPlay('wine'); y.doPlay('slash',d); y.pass();
  assert.equal(d.hp,2);
  assert.equal(d.hand.length,1);
  assert.equal(y.s.events.find(e=>e.type==='damage').amount,2);
});

test('personal peach respects maximum HP, exhaustion reshuffles discards without leaking fresh hand ids',()=>{
  const x=table(), [a,b]=x.order;
  hand(a,'peach','peach');
  assert.throws(()=>x.doPlay('peach'));
  a.hp=3;
  assert.throws(()=>x.doPlay('peach',b));
  x.doPlay('peach');
  assert.equal(a.hp,4);
  nextJudge(x);
  x.s.deck=[];
  x.s.discard=[card('dodge'),card('slash')];
  const ids=x.s.discard.map(c=>c.id);
  x.clock.next();
  assert.equal(x.r.phase,'DRAW');
  assert.deepEqual(b.hand.map(q=>q.type).sort(),['dodge','slash']);
  assert(b.hand.every(q=>!ids.includes(q.id)));
  assertOnlyMine(x.full(a),x.s,a.id);
});

test('timeouts choose only offered generals, stop play, trim exact hand size, skip defense and move through rescue',()=>{
  const x=start();
  for(const p of x.order) {
    const candidates=x.view(p).self.candidates;
    x.clock.tick(29999);
    assert.equal(x.actor(),p);
    x.clock.tick(1);
    assert(candidates.includes(p.generalId));
  }
  x.until('PLAY');
  const [a]=x.order;
  x.clock.tick(40000);
  assert.equal(x.r.phase,'DISCARD');
  x.clock.tick(20000);
  assert.equal(x.r.phase,'END');
  assert.equal(a.hp,a.hand.length);
  const y=table(), [c,d]=y.order;
  hand(c,'slash'); hand(d,'dodge','wine');
  d.hp=1;
  y.doPlay('slash',d);
  y.clock.tick(10000);
  assert.equal(y.r.phase,'DYING');
  for(const p of clockwise(y.s,d)) {
    assert.equal(y.actor(),p);
    y.clock.tick(10000);
  }
  assert.equal(d.alive,false);
  assert.equal(y.r.phase,'PLAY');
});

// Repeatable soak test: set KINGDOMS_RUNS to the number of additional seeds
// per table size. Every other deal intentionally has an entirely idle host.
for(const n of [5,6,7,8]) test(n+' seats: timed-out and active hosts with actual bots never stall',t=>{
  const runs=Number(process.env.KINGDOMS_RUNS ?? 2);
  assert(Number.isSafeInteger(runs)&&runs>0);
  const stats={n,runs,idle:0,court:0,rebels:0,spy:0,turns:0,min:Infinity,max:0,steps:0};
  for(let i=0;i<runs;i++){
    const seed=5100+1000*n+i;
    const x=start(n,1,seed), rng=seedRng(seed+903);
    const {m,r,s,events,clock}=x, host=s.seats[0];
    const idle=i%2===0;
    if(idle) stats.idle++;
    let steps=0;
    while(r.status==='playing'){
      assert(++steps<30000 && s.turnNumber<1000,'stalled on seed '+seed+' '+r.phase);
      if(r.phase==='PREPARE') conservation(s);
      const needsAction=host.alive && (s.window.actorId===host.id ||
        r.phase==='COUNTER' && !s.passed.has(host.id));
      if(!idle && needsAction) {
        const cmd=botCommand(x.full(host),rng);
        assert(cmd);
        x.move(host,cmd);
      } else clock.next();
    }
    assert.equal(events.length,1);
    assert.equal(events[0].name,'game_over');
    assert.equal(clock.jobs.size,0);
    assert.deepEqual(outcome(s),s.result);
    assert.equal(s.result.winnerTeam,r.winnerTeam);
    assert(s.seats.every(p=>p.alive?p.hp>0:p.hp<=0));
    assert(s.seats.every(p=>p.hp<=p.maxHp));
    conservation(s);
    stats[r.winnerTeam]++;
    stats.turns+=s.turnNumber;
    stats.steps+=steps;
    stats.min=Math.min(stats.min,s.turnNumber);
    stats.max=Math.max(stats.max,s.turnNumber);
    m.clearAllTimers(r);
  }
  t.diagnostic(JSON.stringify(stats));
});

async function openTable(t, options={}) {
  const server=createGameServer({rng:seedRng(216),botDelayMs:20,...options});
  const sockets=[];
  t.after(async()=>{
    for(const socket of sockets) socket.disconnect();
    await server.close();
  });
  server.httpServer.listen(0,'127.0.0.1');
  await once(server.httpServer,'listening');
  const url='http://127.0.0.1:'+server.httpServer.address().port;
  async function connect() {
    const socket=io(url,{forceNew:true,transports:['websocket'],reconnection:false});
    sockets.push(socket);
    const packets=[];
    const client={socket,packets,state:null,
      send:(event,payload={})=>socket.timeout(4000).emitWithAck(event,payload),
      async ok(event,payload) {
        const ack=await client.send(event,payload);
        assert(ack.ok,ack.error);
        if(ack.playerId) client.seat=ack;
        return ack;
      },
      wait(fn,timeout=5000) {
        if(client.state && fn(client.state)) return Promise.resolve(client.state);
        return new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>{
            socket.off('room_state',accept);
            reject(new Error('missing room_state for '+client.seat?.nickname+' at '+client.state?.phase));
          },timeout);
          function accept(state) {
            if(!fn(state)) return;
            clearTimeout(timer);
            socket.off('room_state',accept);
            resolve(state);
          }
          socket.on('room_state',accept);
        });
      }
    };
    socket.onAny((event,data)=>{
      packets.push({event,data});
      if(event==='room_state')client.state=data;
    });
    await once(socket,'connect');
    return client;
  }
  return {url,server,connect};
}

test('Socket.IO: five private seats and watcher, simultaneous counter privacy, reconnect and live kick', {timeout:20000},async t=>{
  const {url,server,connect}=await openTable(t);
  const {games}=await (await fetch(url+'/api/games')).json();
  const game=games.find(g=>g.id===gameType);
  assert.equal(game.minPlayers,5);
  assert.equal(game.maxPlayers,8);
  assert(game.supportsBots);
  const info=await (await fetch(url+'/api/three-kingdoms')).json();
  assert.deepEqual(info.generals,generals);
  assert.deepEqual(info.cards,cards);
  const clients=await Promise.all(Array.from({length:6},connect));
  const [host,...rest]=clients;
  const {roomCode}=await host.ok('create_room',{gameType,nickname:'房主'});
  for(const [i,q] of rest.slice(0,4).entries())await q.ok('join_room',{roomCode,nickname:'同桌'+i});
  await host.ok('start_game');
  const watch=clients.at(-1);
  await watch.ok('join_room',{roomCode,nickname:'看客'});
  const room=server.manager.rooms.get(roomCode), s=room.kingdoms;
  const all=async fn=>Promise.all(clients.map(client=>client.wait(fn)));
  const byId=id=>clients.find(client=>client.seat.playerId===id);
  for(let i=0;i<5;i++) {
    const snapshots=await all(v=>v.players.length===clients.length&&v.phase==='SELECT_GENERAL'&&v.threeKingdoms.seats.filter(p=>p.generalId).length===i);
    const {actorId,turnId}=host.state.threeKingdoms;
    assert(watch.state.me.spectator);
    for(const state of snapshots) {
      assertOnlyMine(state,s,state.me.id);
      assert.deepEqual(publicView(state),publicView(host.state));
      assert.equal(state.threeKingdoms.self?.candidates.length??0,state.me.id===actorId?3:0);
    }
    const choice=byId(actorId).state.threeKingdoms.self.candidates[1];
    const command={turnId,action:'choose_general',generalId:choice};
    assert.equal((await watch.send('game_action',command)).ok,false);
    assert.deepEqual(await byId(actorId).ok('game_action',command),{ok:true});
  }
  const start=await all(v=>v.phase==='PLAY');
  for(const state of start)assertOnlyMine(state,s,state.me.id);
  const lord=byId(s.lordId);
  const [target,replaced,other]=clients.filter(q=>q!==watch&&q!==host&&q!==lord);
  const restored=await connect();
  const {nickname,token,playerId}=other.seat;
  const previous=other.state.threeKingdoms;
  assert.equal((await restored.send('join_room',{roomCode,nickname})).ok,false);
  assert((await restored.ok('join_room',{roomCode,nickname,token})).reconnected);
  await restored.wait(v=>v.phase==='PLAY');
  assert.deepEqual(restored.state.threeKingdoms,previous);
  clients[clients.indexOf(other)]=restored;
  assert.equal((await other.send('game_action',{turnId:s.turnId,action:'end_play'})).ok,false);
  assert.equal((await restored.send('kick_player',{targetPlayerId:host.seat.playerId})).ok,false);
  const chair=q=>s.seats.find(p=>p.id===q.seat.playerId);
  // Arrange a deterministic counter window without adding any test-only API.
  hand(chair(lord),'flood');
  hand(chair(replaced),'wine','nullify');
  hand(chair(target),'nullify');
  server.manager.broadcastAndSchedule(room);
  await all(v=>v.threeKingdoms.seats.find(p=>p.playerId===s.lordId).handCount===1);
  const turnId=lord.state.threeKingdoms.turnId;
  const cardId=lord.state.threeKingdoms.self.hand[0].id;
  await lord.ok('game_action',{action:'play_card',turnId,cardId,targetId:target.seat.playerId});
  const before=await all(v=>v.phase==='COUNTER');
  const w=before[0].threeKingdoms.turnId;
  await replaced.ok('game_action',{action:'pass',turnId:w});
  const after=await all(v=>v.phase==='COUNTER'&&v.threeKingdoms.submittedCount===1);
  for(const [i,v] of after.entries()){
    const prior=publicView(before[i]);
    prior.threeKingdoms.submittedCount=1;
    assert.deepEqual(publicView(v),prior);
    assertOnlyMine(v,s,v.me.id);
    assert.equal(Boolean(v.threeKingdoms.self?.passed),v.me.id===replaced.seat.playerId);
  }
  const kicked=once(replaced.socket,'kicked',{signal:AbortSignal.timeout(4000)});
  const orig=chair(replaced);
  const hidden=structuredClone(replaced.state.threeKingdoms.self);
  await host.ok('kick_player',{targetPlayerId:orig.id});
  assert.deepEqual((await kicked)[0],{message:'你已被房主移出房间'});
  const frozen=replaced.packets.length;
  clients.splice(clients.indexOf(replaced),1);
  await all(v=>v.players.some(p=>p.id===orig.id&&p.isBot));
  assert.equal(orig.role,hidden.role);
  assert.deepEqual(orig.hand,hidden.hand);
  assert.equal((await replaced.send('game_action',{action:'pass',turnId:w})).ok,false);
  const blocked=await connect();
  assert.equal((await blocked.send('join_room',{roomCode,nickname:replaced.seat.nickname,token:replaced.seat.token})).ok,false);
  assert.equal(blocked.packets.length,0);
  await target.ok('game_action',{action:'respond',cardId:target.state.threeKingdoms.self.hand[0].id,turnId:w});
  await all(v=>v.phase==='PLAY'&&v.threeKingdoms.events.some(e=>e.type==='cancel'));
  assert.equal(replaced.packets.length,frozen);
  assert.equal(restored.state.me.id,playerId);
  for(const q of [...clients,other,replaced]){
    for(const {event,data} of q.packets) {
      if(event==='kicked') { assert.equal(q,replaced); continue; }
      assert.equal(event,'room_state');
      assert.equal(data.me.id,q.seat.playerId);
      const g=data.threeKingdoms;
      if(!g)continue;
      const row=s.seats.find(p=>p.id===data.me.id);
      assert.equal(g.self?.role,row?.role);
      assert(g.seats.every(p=>p.role===(p.playerId===s.lordId?'lord':null)));
      assert.doesNotMatch(JSON.stringify([g.events,data.logs]),/忠臣|反贼|内奸|loyalist|rebel|spy|test-card-/);
      assert(!JSON.stringify(publicView(data)).includes('test-card-'));
    }
  }
  t.diagnostic('Socket.IO room_state checked: '+[...clients,other,replaced].reduce((n,q)=>n+q.packets.filter(p=>p.event==='room_state').length,0));
});

test('Socket.IO: create a room, add four bots, complete a match on the wire and return to lobby', {timeout:45000},async t=>{
  const {server,connect}=await openTable(t,{rng:seedRng(21),botDelayMs:7});
  server.manager.options.kingdomStepMs=1;
  const host=await connect();
  const {roomCode}=await host.ok('create_room',{gameType,nickname:'东风'});
  for(let i=0;i<4;i++)await host.ok('add_bot');
  await host.ok('start_game');
  const rng=seedRng(7);
  let last, commands=0;
  for(;;) {
    const v=await host.wait(v=>v.phase==='GAME_OVER'||(v.threeKingdoms?.turnId!==last &&
      v.threeKingdoms?.self?.legal.length),25000);
    if(v.phase==='GAME_OVER')break;
    assert(++commands<2000);
    last=v.threeKingdoms.turnId;
    const move=botCommand(v,rng);
    assert(move);
    const ack=await host.send('game_action',{turnId:last,...move});
    // A quicker simultaneous nullify can legitimately close this exact window.
    if(!ack.ok) {
      assert.equal(v.phase,'COUNTER');
      assert.match(ack.error,/过期|当前不能参与操作/);
    } else assert.deepEqual(ack,{ok:true});
  }
  const room=server.manager.rooms.get(roomCode), s=room.kingdoms;
  const end=host.packets.filter(p=>p.event==='game_over');
  assert.equal(end.length,1);
  assert.deepEqual(end[0].data,{winnerId:null,...s.result});
  assert.equal(host.state.winnerTeam,s.result.winnerTeam);
  assert.equal(host.state.status,'finished');
  assert.equal(host.state.threeKingdoms.self.won,won(host.state.threeKingdoms.self.role,s.result.winnerTeam));
  assertOnlyMine(host.state,s,host.state.me.id);
  assert.equal(s.jobs.size,0);
  conservation(s);
  const states=host.packets.filter(p=>p.event==='room_state');
  for(const {data:{threeKingdoms:g,players,me}} of states) {
    if(!g)continue;
    assert(g.seats.every(p=>!p.alive||p.role===(p.playerId===s.lordId?'lord':null)));
    assert(!g.seats.some(p=>'hand' in p||'passed' in p||'legal' in p));
    assert(players.every(p=>!('hand' in p)&&!('role' in p)));
    assert.equal(g.self.role,s.seats.find(p=>p.id===me.id).role);
    assert.equal(g.self.hand.length,g.seats.find(p=>p.playerId===me.id).handCount);
  }
  t.diagnostic(JSON.stringify({transport:'websocket',states:states.length,commands,turns:s.turnNumber,winner:s.result.winnerTeam}));
  await host.ok('return_to_lobby');
  await host.wait(v=>v.phase==='LOBBY');
  assert.equal(host.state.threeKingdoms,null);
  assert(host.state.players.every(p=>p.handCount===0));
  await host.ok('leave_room');
  assert.equal(server.manager.rooms.size,0);
});

test('falling below five after settlement clears the old private match and allows a clean new game',()=>{
  const x=table(),[a,b,c]=x.order;
  a.hp=1;
  hand(a,'duel'); hand(b,'slash'); hand(c,'wine','dodge');
  x.doPlay('duel',b); x.noCounter(); x.response(b,'slash'); x.pass(); x.decline();
  assert.equal(x.r.status,'finished');
  assert.equal(x.view(c).self.hand.length,2);
  x.m.leaveRoom(b.player.socketId);
  assert.equal(x.r.status,'lobby');
  assert.equal(x.r.kingdoms,null);
  assert.equal(x.view(c),null);
  assert(x.full(c).players.every(p=>p.alive&&p.handCount===0));
  const host=x.r.players.find(p=>p.id===x.r.hostId);
  x.m.addBot(host.socketId);
  x.m.startGame(host.socketId);
  assert.equal(x.r.phase,'SELECT_GENERAL');
  assert.equal(x.r.roundNumber,2);
  assert(!x.view(c).self.hand.length);
  assert(!x.view(c).events.length);
  assert(!x.view(c).seats.some(p=>p.playerId===b.id));
  x.m.clearAllTimers(x.r);
});

test('shared lobby kick blocks return, explicit host exit transfers rights over bots, final human departure releases timers',()=>{
  const m=new GameManager(),{room:r}=m.createRoom('owner','房主',gameType);
  m.addBot('owner');
  const {player:guest}=m.joinRoom('guest',r.code,'先手');
  const {player:removed}=m.joinRoom('temp',r.code,'临时');
  const oldToken=removed.token;
  m.kickPlayer('owner',removed.id);
  assert.equal(r.players.length,3);
  assert.throws(()=>m.joinRoom('retry',r.code,'临时',oldToken),/移出/);
  assert.throws(()=>m.joinRoom('retry2',r.code,'临时'),/移出/);
  m.addBot('owner'); m.addBot('owner');
  m.startGame('owner');
  const turnId=r.kingdoms.turnId;
  m.leaveRoom('owner');
  assert.equal(r.hostId,guest.id);
  assert.equal(r.kingdoms.turnId,turnId);
  const former=r.players.find(p=>p.nickname==='房主');
  m.kickPlayer('guest',former.id);
  assert(former.isBot && former.takeover);
  m.leaveRoom('guest');
  assert(!m.rooms.has(r.code));
  assert.equal(r.kingdoms.jobs.size,0);
});

test('server ignores forged resolution values and rejects illegal ownership, stale windows and duplicate discards atomically',()=>{
  const x=table(5),[a,b,c]=x.order;
  hand(a,'slash','wine','dodge','peach','arrows','duel','dodge');
  hand(b,'dodge','slash');
  const original=structuredClone(x.full(a));
  for(const args of [
    {cardId:b.hand[1].id,targetId:c.id},
    {cardId:a.hand[0].id,targetId:c.id,range:99},
    {cardId:a.hand[0].id,targetId:b.id,victimId:c.id},
    {cardId:a.hand[0].id,targetId:b.id,turnId:'old'},
    {cardId:a.hand[0].id,targetId:b.id,zone:'hand'}
  ])assert.throws(()=>x.act(a,'play_card',args));
  assert.deepEqual(x.full(a),original);
  x.doPlay('slash',b,{sourceId:c.id,damage:99,cardType:'wine',bypass:true,playerId:b.id});
  assert.throws(()=>x.act(c,'respond',{cardId:b.hand[0].id,playerId:b.id}));
  x.pass();
  assert.equal(b.hp,3);
  assert.equal(x.s.events.at(-1).playerId,a.id);
  x.act(a,'end_play');
  const prev=structuredClone(x.view(a));
  assert.equal(prev.self.discardCount,2);
  assert.throws(()=>x.act(a,'discard',{cardIds:[a.hand[0].id,a.hand[0].id]}));
  assert.deepEqual(x.view(a),prev);
  x.act(a,'discard',{cardIds:a.hand.slice(0,2).map(c=>c.id)});
  assert.equal(a.hand.length,4);
});

function conservation(s) {
  const piles = [...s.deck,...s.discard,...s.market,...s.seats.flatMap(p=>[
    ...p.hand,...p.delays,...Object.values(p.equipment).filter(Boolean)
  ])];
  assert.equal(piles.length,136);
  assert.equal(new Set(piles.map(c=>c.id)).size,136);
  for(const type of cards) assert.equal(piles.filter(c=>c.type===type.type).length,type.count);
}
for(const n of [5,6,7,8]) test(n+' seats: one host using isolated commands plus native bot fill play through to a single game over', t=>{
  const x=start(n,1,16+n);
  const {m,s,r,clock,full,events}=x;
  const host=s.seats[0];
  const rng=seedRng(7);
  let steps=0,turns=0;
  while(r.status==='playing'){
    assert(++steps<18000,'no natural settlement');
    if(r.phase==='PREPARE') {
      assert(s.turnNumber<600);
      conservation(s);
      turns=s.turnNumber;
    }
    const snapshot=JSON.parse(JSON.stringify(full(host)));
    const command=botCommand(snapshot,rng);
    if(command) x.move(host,command);
    else clock.next();
  }
  assert.equal(r.status,'finished');
  assert.equal(s.turnNumber,turns);
  assert.equal(events.filter(e=>e.name==='game_over').length,1);
  assert.equal(s.result.winnerTeam,r.winnerTeam);
  assert.deepEqual(outcome(s),s.result);
  assert.equal(clock.jobs.size,0);
  conservation(s);
  assert(s.seats.every(p=>full(p).threeKingdoms.self.won===won(p.role,r.winnerTeam)));
  assert(full(host).threeKingdoms.seats.every(p=>!p.alive||p.playerId===s.lordId||!p.role));
  t.diagnostic(JSON.stringify({n,steps,turns,winner:r.winnerTeam,reason:s.result.reason}));
  m.startGame('s0',{isRematch:true});
  assert.equal(r.phase,'SELECT_GENERAL');
  assert.notEqual(r.kingdoms,s);
  assert(r.players.every(p=>p.alive&&p.hand.length===0));
  m.clearAllTimers(r);
});
