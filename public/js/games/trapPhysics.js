// The browser predicts locomotion only. The server owns deaths, ranks and scores.
// Coordinates are tiles, runner origin is the midpoint between the feet.
(() => {
  const kinds = ['platform', 'spring', 'spikes', 'pendulum', 'ice', 'vanish'];
  const roofs = [[0,12,9],[14,24,8],[24,33,7],[35,45,8],[47,58,9],
    [58,69,8],[71,82,7],[84,94,8],[94,105,9],[107,120,8]];
  // Terrain stays in tiles. Convert all designer units exactly once here.
  const W=120,H=12,goal=118.5,checkpointX=60.5,unit=1.2,hz=60;
  const radius=.35*unit,height=.85*unit,ballRadius=.47;
  const motion=Object.freeze({max:7.5,drive:60,brake:50,air:35,retain:.85,
    up:28,down:45,jump:Math.sqrt(2*28*2),wall:6,coyoteMs:100,bufferMs:120});
  const clamp = (v,a,b) => Math.max(a, Math.min(v,b));
  const surface=x=>roofs.find(([a,b])=>x>=a&&x<b)?.[2];
  // Only fixed, load-bearing geometry can support a second tile.
  const legal = (tiles,x,y) => Number.isInteger(x) && Number.isInteger(y) &&
    x >= 4 && x < W-4 && (x<59 || x>61) && y >= 3 && y <= 8 && !tiles.some(t=>t.x===x&&t.y===y) &&
    (surface(x)===y+1 || tiles.some(t=>t.x===x&&t.y===y+1&&['platform','ice'].includes(t.kind)));
  const spawn = (id,slot=0,checkpoint=false) => ({id,slot,checkpoint,jumpCut:true,airCoast:false,
    x:checkpoint?checkpointX:.68+slot*.5*unit,y:checkpoint?surface(checkpointX):9,vx:0,vy:0,ground:true,wall:0,grace:6,buffer:0,
    seq:0,deaths:0,rank:0,finishMs:null,dead:0,immune:0,source:null});
  function pendulum(t,tick) {
    const a = Math.sin(tick/24 + t.x) * 1.02;
    return {x:t.x+.5+Math.sin(a)*1.35, y:t.y-.8+Math.cos(a)*1.35};
  }
  function solid(t,broken,tick) {
    if (t.kind === 'spikes' || t.kind === 'pendulum') return false;
    const age = tick - broken[t.id];
    return !(age >= 0 && age < 180);
  }
  function step(p,dir,jump,tiles,broken,tick,held=true) {
    if (p.rank) return;
    if (p.dead) {
      if (--p.dead===0) Object.assign(p,spawn(p.id,p.slot,p.checkpoint),{seq:p.seq,deaths:p.deaths,immune:60});
      return;
    }
    const protectedNow=p.immune>0;
    if (protectedNow) p.immune--;
    // Check buffered actions at their age at the beginning of this tick.
    if(jump) p.buffer=motion.bufferMs*hz/1000;
    if(p.ground) p.grace=motion.coyoteMs*hz/1000+1;
    const launch=p.buffer>0 && (p.grace>0 || p.wall!==0);
    const wallJump=launch && !p.ground && p.wall;
    if(launch){
      p.vy=-motion.jump*unit;
      p.jumpCut=false;
      p.grace=p.buffer=0;
    }
    p.grace=Math.max(0,p.grace-1);
    p.buffer=Math.max(0,p.buffer-1);
    const ice=p.ground&&tiles.some(t=>t.kind==='ice'&&t.y===p.y&&Math.abs(t.x+.5-p.x)<.5+radius);
    if(dir||p.ground)p.airCoast=false;
    if(wallJump)p.vx=-p.wall*motion.wall*unit;
    else if(!p.ground&&!dir){
      // Retention is applied once per release, never once per frame.
      if(!p.airCoast)p.vx*=motion.retain;
      p.airCoast=true;
    }else{
      const accel=ice?6:!p.ground?motion.air:dir?motion.drive:motion.brake;
      const dv=accel*unit/hz;
      p.vx+=clamp(dir*motion.max*unit-p.vx,-dv,dv);
    }
    if(!held&&!p.jumpCut&&p.vy<0){p.vy*=.5;p.jumpCut=true;}
    const g=(p.vy<0?motion.up:motion.down)*unit;
    const dy=p.vy/hz+g/(2*hz*hz);
    p.vy=Math.min(p.wall&&Math.sign(dir)===p.wall?4:23,p.vy+g/hz);
    const ox = p.x, oy = p.y;
    p.x = clamp(ox+p.vx/hz,radius,W-radius);
    p.wall = 0;
    function side(x,end,y,bottom) {
      if (oy <= y || oy-height >= bottom) return;
      if (ox+radius <= x+.0001 && p.x+radius > x) {
        p.x = x-radius; p.wall = 1; p.vx = 0;
      } else if (ox-radius >= end-.0001 && p.x-radius < end) {
        p.x = end+radius; p.wall = -1; p.vx = 0;
      }
    }
    for (const [x,end,y] of roofs) side(x,end,y,H);
    for (const t of tiles) if (solid(t,broken,tick)) side(t.x,t.x+1,t.y,t.y+1);
    p.ground = false;
    p.y += dy;
    function vertical(x,end,y,t) {
      if (p.x+radius <= x+.0001 || p.x-radius >= end-.0001) return;
      if (oy <= y && p.y >= y) {
        p.y = y;
        p.ground = t?.kind !== 'spring';
        p.vy = p.ground ? 0 : -18;
        p.jumpCut=true;
        if (t?.kind === 'vanish' && !(tick < broken[t.id]+180)) broken[t.id] = tick+24;
      } else if (t && oy-height >= y+1-.0001 && p.y-height < y+1) {
        p.y = y+1+height; p.vy = 0;
      }
    }
    for (const [x,end,y] of roofs) vertical(x,end,y);
    for (const t of tiles) {
      if (solid(t,broken,tick)) vertical(t.x,t.x+1,t.y,t);
    }
    if(p.x>=checkpointX && p.y<=surface(checkpointX))p.checkpoint=true;
    if(!protectedNow)for(const t of tiles) {
      // Only the top halves of the three metal tips are lethal.
      if(t.kind==='spikes' && p.y>t.y+.20 && p.y-height<t.y+.50 &&
        [.2,.5,.8].some(dx=>Math.abs(p.x-t.x-dx)<radius+.045))return t;
      if(t.kind==='pendulum'){
        const b=pendulum(t,tick);
        const dx=b.x-clamp(b.x,p.x-radius,p.x+radius);
        const dy=b.y-clamp(b.y,p.y-height,p.y);
        if(dx*dx+dy*dy<(ballRadius*.8)**2)return t;
      }
    }
    if (p.y > H) return {kind:'fall'};
  }
  globalThis.TrapPhysics = {W,H,goal,checkpointX,unit,motion,radius,height,ballRadius,kinds,roofs,surface,spawn,step,pendulum,legal,clamp,solid};
})();
