(() => {
  const P=window.TrapPhysics, A=window.TrapArt, S=window.PlatformSFX, UI=window.PlatformUI;
  const root=document.getElementById('trap-root');
  const $=sel=>root.querySelector(sel);
  root.innerHTML=`
    <div class="tr-hud"><div class="tr-heading"><b></b><strong></strong></div><span class="tr-goal">♛ 10 分夺冠</span><time></time></div>
    <div class="tr-seats"></div>
    <div class="tr-view">
      <canvas aria-label="城堡屋顶赛道，建造时点击空格放置，左右拖动查看"></canvas>
      <div class="tr-tip"></div><div class="tr-score"></div>
      <div class="tr-track"><i></i></div>
    </div>
    <div class="tr-tools">
      <div class="tr-cards"></div>
      <button class="tr-confirm"></button>
      <div class="tr-pad">
        <button data-key="ArrowLeft" aria-label="左移">◀</button>
        <button data-key="ArrowRight" aria-label="右移">▶</button>
        <button data-key="Space" aria-label="跳跃">↑ 跳跃</button>
      </div>
      <div class="tr-footer"><span></span><div></div></div>
    </div>`;
  const canvas=$('canvas'), c=canvas.getContext('2d'), view={};
  const keys=new Map(), labels={BUILD:'秘密建造',RETRY:'冲突补选',REVEAL:'机关揭晓',RACE:'屋顶竞速',SCORE:'本轮战报',GAME_OVER:'大赛结束'};
  let host,state,g,me,phase,visible=false,raf,lastTime,carry,seq,lastSent;
  let choice,pick,drag,pan=0,pred,history,frames,simTick,errX,errY,broken,jump,tipUntil=0;
  const isBuild=()=>phase==='BUILD'||phase==='RETRY';
  const race=()=>visible&&phase==='RACE'&&pred&&!pred.rank;
  const mine=p=>p.id===me;
  const name=id=>UI.escapeHtml(state.players.find(p=>p.id===id)?.nickname||'工匠');
  const direction=()=>Math.sign([...keys.values()].reduce((v,k)=>v+(k==='ArrowRight'?1:k==='ArrowLeft'?-1:0),0));
  function send(edge=false) {
    if(!race()) return;
    lastSent=performance.now();
    host.sendTrapInput({round:g.round,seq:++seq,dir:direction(),jump:edge});
  }
  function press(id,key,down) {
    if(down) keys.set(id,key);
    else keys.delete(id);
    const edge=down&&key==='Space';
    if(edge){ jump=true; S.footstep(); }
    send(edge);
    for(const btn of root.querySelectorAll('[data-key]'))
      btn.classList.toggle('tr-pressed',[...keys.values()].includes(btn.dataset.key));
  }
  function release() {
    if(keys.size) { keys.clear();press(-1,'',false); }
    jump=false; drag=null;
  }
  for (const btn of root.querySelectorAll('[data-key]')) {
    btn.onpointerdown=e=>{
      e.preventDefault();
      if(!race())return;
      btn.setPointerCapture(e.pointerId);press(e.pointerId,btn.dataset.key,true);
    };
    btn.onlostpointercapture=e=>press(e.pointerId,btn.dataset.key,false);
  }
  for(const type of ['keydown','keyup']) window.addEventListener(type,e=>{
    if(!race()||!['ArrowLeft','ArrowRight','Space'].includes(e.code))return;
    e.preventDefault();
    if(!e.repeat)press(e.code,e.code,type==='keydown');
  });
  window.addEventListener('blur',release);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)release();});
  function setPick(e) {
    const r=canvas.getBoundingClientRect();
    const x=Math.floor(view.left+(e.clientX-r.left)/view.scale);
    const y=Math.floor((e.clientY-r.top-view.top)/view.scale);
    if(!P.legal(g.tiles,x,y))return hint('选白色网格里的空位，起点和终点受保护');
    pick={x,y}; S.playCard(); updateBuild();
  }
  canvas.onpointerdown=e=>{
    if(!isBuild())return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,pan,move:false};
  };
  canvas.onpointermove=e=>{
    if(!drag)return;
    if(Math.abs(e.clientX-drag.x)>5)drag.move=true;
    if(drag.move)pan=P.clamp(drag.pan+(drag.x-e.clientX)/view.scale,0,view.max);
  };
  canvas.onpointerup=e=>{
    if(drag&&!drag.move&&g.cards.length&&!g.myPick)setPick(e);
    drag=null;
  };
  canvas.onpointercancel=()=>drag=null;
  function hint(text,ms=1550) {
    tipUntil=performance.now()+ms;
    $('.tr-tip').textContent=text;
  }
  function updateBuild() {
    if(!isBuild())return;
    for(const btn of root.querySelectorAll('[data-kind]')) {
      btn.setAttribute('aria-pressed',String(btn.dataset.kind===choice));
      btn.disabled=!!g.myPick;
    }
    const b=$('.tr-confirm');
    b.textContent=g.myPick?'已锁定 · 等待揭晓':!g.cards.length?'等待其他工匠':pick?'确认放置 · '+A.names[choice][0]:'点选网格放置机关';
    b.disabled=!!g.myPick||!pick||!g.cards.length;
  }
  $('.tr-confirm').onclick=async()=>{
    if(!isBuild()||!pick||g.myPick)return;
    $('.tr-confirm').disabled=true;
    const result=await host.emitGameAction('trap_place',{round:g.round,attempt:+(phase==='RETRY'),kind:choice,...pick});
    if(!result.ok){hint(result.error);updateBuild();}
    else S.bidLock();
  };
  for(const emoji of ['😂','😱','💣','👍']) {
    const b=document.createElement('button');
    b.textContent=emoji;
    b.onclick=()=>host.emitAsync('send_emote',{emoji});
    $('.tr-footer div').append(b);
  }
  // Re-simulate the input samples that are newer than the server acknowledgement.
  // Smooth small display errors, but never interpolate across a respawn.
  function accept(f,reset=false) {
    const prev=frames.at(-1);
    if(!reset && (phase!=='RACE'||f.round!==g.round||f.tick<=prev.tick))return;
    const now=performance.now();
    if(!reset) {
      for(const [i,p] of f.runners.entries()) {
        const old=prev.runners[i];
        if(p.deaths>old.deaths){if(mine(p))S.tripBonk();const nick=state.players.find(q=>q.id===p.id)?.nickname;
          const entry=state.logs.findLast(log=>log.text.startsWith(nick+' 撞上了 ')||log.text.startsWith(nick+' 掉下了'));
          hint(entry?.text.split('，')[0]||nick+' 回到起点');}
        if(p.rank&&!old.rank){S.starDing();hint('第 '+p.rank+' 名冲线！');}
      }
    }
    frames.push({...f,time:now});
    if(frames.length>8)frames.shift();
    g.deadlineAt=f.deadlineAt;
    const p=f.runners.find(mine);
    if(!p)return;
    const old=pred;
    pred={...p}; broken={...f.broken}; seq=Math.max(seq,p.seq);
    if(reset||p.rank||p.deaths!==old?.deaths)history=[];
    history=history.filter(cmd=>cmd.seq>p.seq).slice(-15);
    simTick=f.tick;
    for(const cmd of history)P.step(pred,cmd.dir,cmd.jump,g.tiles,broken,++simTick);
    if(!reset&&p.deaths===old?.deaths&&!p.rank) {
      errX=P.clamp(old.x+errX-pred.x,-1,1);errY=P.clamp(old.y+errY-pred.y,-1,1);
    } else errX=errY=0;
  }
  function simulate() {
    if(!race())return;
    const cmd={dir:direction(),jump,seq};
    jump=false;
    history.push(cmd);
    if(history.length>20)history.shift();
    P.step(pred,cmd.dir,cmd.jump,g.tiles,broken,++simTick);
    errX*=.78; errY*=.78;
  }
  function interpolate(now) {
    const at=now-85;
    const j=frames.findIndex(f=>f.time>=at);
    const a=frames[j<0?frames.length-1:Math.max(j-1,0)],b=frames[j]||a;
    const t=P.clamp((at-a.time)/(b.time-a.time||1),0,1);
    return a.runners.map((p,i)=>{
      if(mine(p)&&phase==='RACE')return {...pred,x:pred.x+errX,y:pred.y+errY};
      const q=b.runners[i];
      if(q.deaths!==p.deaths)return q;
      return {...p,x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t};
    });
  }
  function paint(now) {
    if(!visible||!g)return;
    raf=requestAnimationFrame(paint);
    const dt=Math.min(100,now-lastTime);lastTime=now;
    if(race()&&now-lastSent>=85)send();
    carry+=dt;
    while(carry>=1000/60){simulate();carry-=1000/60;}
    if(phase!=='RACE' && now-(view.last||0)<40)return;
    view.last=now;
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,window.devicePixelRatio||1);
    if(!w||!h)return;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)) {
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    const f=frames.at(-1),runners=interpolate(now);
    const scale=Math.min(h/10.7,Math.max(w/30,Math.min(38,w/11)));
    const max=Math.max(0,30-w/scale);
    const focus=runners.find(p=>mine(p)&&!p.rank)||runners.find(p=>!p.rank)||runners[0];
    const left=max ? P.clamp(isBuild()?pan:focus.x-w/scale*.32,0,max) : (30-w/scale)/2;
    const top=h*.77-9*scale;
    Object.assign(view,{w,h,dpr,scale,max,left,top});
    const tiles=[...g.tiles];
    if(isBuild()&&pick&&choice)tiles.push({...pick,kind:choice,owner:me});
    A.draw(c,{grid:isBuild(),runners,me,tiles,tick:f.tick+Math.min(3,(now-f.time)*.06)*(phase==='RACE'),broken:f.broken,pick},view);
    const seconds=Math.max(0,Math.ceil((g.deadlineAt-host.getClockOffset()-Date.now())/1000));
    const timer=$('time');
    if(timer.textContent!==seconds+'s')timer.textContent=seconds+'s';
    timer.classList.toggle('tr-urgent',seconds<=10);
    if(now>tipUntil){
      const txt=isBuild()?'已提交 '+g.submittedCount+' / '+g.requiredCount+(max?'  ·  横拖查看赛道':''):
        phase==='REVEAL'?'准备起跑  '+seconds:phase==='SCORE'?'下一轮  '+seconds:
        pred?.rank?'已完赛 · 第 '+pred.rank+' 名':f.runners.some(p=>p.rank)?'最后冲刺！':'跃过缺口，冲向红旗 →';
      if($('.tr-tip').textContent!==txt)$('.tr-tip').textContent=txt;
    }
    const track=$('.tr-track i');
    track.style.left=Math.max(0,left/30*100)+'%';
    track.style.width=Math.min(100,w/scale/30*100)+'%';
    for(const [i,p] of runners.entries())$('.tr-track').children[i+1].style.left=p.x/30*100+'%';
  }
  function render(next) {
    const s=next.castleTrap;
    if(!s)return;
    const phaseBefore=phase;
    const changed=phase!==next.phase||g?.round!==s.round||state?.roundNumber!==next.roundNumber;
    state=next;me=state.me?.id;phase=state.phase;g=s;
    if(changed) {
      if(!phaseBefore) UI.clearNotifications();
      release();
      seq=0;frames=[];history=[];pred=null;carry=0;tipUntil=0;
      pick=g.myPick;choice=pick?.kind||g.cards[0];pan=pick?Math.max(0,pick.x-6):0;
      root.dataset.phase=phase;
      root.classList.toggle('tr-build',isBuild());
      $('.tr-heading strong').textContent=labels[phase];
      $('.tr-heading b').textContent='第 '+g.round+' 轮';
      $('.tr-footer span').textContent=isBuild()?'三选一 · 机关跨轮保留':matchMedia('(pointer: coarse)').matches?'贴墙再跳可蹬墙':'← → 移动 · 空格跳跃 / 蹬墙';
      $('.tr-track').innerHTML='<i></i>'+g.scores.map((s,i)=>'<b style="background:'+A.colors[i]+'"></b>').join('');
      $('.tr-cards').innerHTML=g.cards.map(k=>'<button data-kind="'+k+'">'+A.icon(k)+'<b>'+A.names[k][0]+'</b><small>'+A.names[k][1]+'</small></button>').join('');
      for(const btn of root.querySelectorAll('[data-kind]'))btn.onclick=()=>{choice=btn.dataset.kind;S.cardFlip();updateBuild();};
      if(isBuild()) S.deal();
      if(phase==='REVEAL')S.auctionGavel();
      if(phase==='RACE'){S.bellRing();lastSent=0;}
    }
    accept(g.frame,changed);
    updateBuild();
    $('.tr-seats').innerHTML=g.scores.map((p,i)=>'<div data-player-id="'+p.id+'" style="--seat:'+A.colors[i]+'"><b>'+(i+1)+'</b><span>'+name(p.id)+(me===p.id?' · 我':'')+'</span><strong>'+p.total+'</strong></div>').join('');
    $('.tr-score').innerHTML=phase==='SCORE'?'<strong>完赛 / 首达 / 陷阱</strong>'+g.scores.map(p=>'<div>'+name(p.id)+'　+'+p.finish+' / +'+p.bonus+' / +'+p.traps+'</div>').join(''):'';
    if(!raf){lastTime=performance.now();raf=requestAnimationFrame(paint);}
  }
  function stop() {
    visible=false;release();cancelAnimationFrame(raf);raf=0;
    phase=state=g=pred=null;view.sky=null;
  }
  window.GameClients=window.GameClients||{};
  window.GameClients.castle_trap={
    init(h){host=h;},render,
    setVisible(v){visible=v;root.classList.toggle('hidden',!v);if(!v)stop();},
    resetRoomTracking:stop,
    onSocketEvent(event,data){if(event==='trap_frame'&&visible&&g)accept(data);},
    renderGameOverStandings(s) {
      return {avatar:'🏆',title:(s.players.find(p=>p.id===s.winnerId)?.nickname||'工匠')+' 夺冠！',
        subtitle:'城堡陷阱赛 · 共 '+g.round+' 轮',
        rowsHtml:[...g.scores].sort((a,b)=>b.total-a.total).map((p,i)=>
          '<div class="tr-final"><strong>'+(i+1)+'　'+name(p.id)+'　'+p.total+' 分</strong><small>本轮　完赛 +'+p.finish+'　首达 +'+p.bonus+'　陷阱 +'+p.traps+'</small></div>').join('')};
    }
  };
})();
