// The browser predicts locomotion only. The server owns deaths, ranks and scores.
// Coordinates are tiles, runner origin is the midpoint between the feet.
(() => {
  const kinds = ['platform', 'spring', 'spikes', 'pendulum', 'ice', 'vanish'];
  const roofs = [[0,12,9],[14,24,8],[24,33,7],[35,45,8],[47,58,9],
    [58,69,8],[71,82,7],[84,94,8],[94,105,9],[107,120,8]];
  const W=120, H=12, goal=118.5, radius=.32, height=1.12;
  const clamp = (v,a,b) => Math.max(a, Math.min(v,b));
  const surface=x=>roofs.find(([a,b])=>x>=a&&x<b)?.[2];
  // Only fixed, load-bearing geometry can support a second tile.
  const legal = (tiles,x,y) => Number.isInteger(x) && Number.isInteger(y) &&
    x >= 4 && x < W-4 && y >= 3 && y <= 8 && !tiles.some(t=>t.x===x&&t.y===y) &&
    (surface(x)===y+1 || tiles.some(t=>t.x===x&&t.y===y+1&&['platform','ice'].includes(t.kind)));
  const spawn = id => ({id,x:1.5,y:9,vx:0,vy:0,ground:true,wall:0,grace:6,buffer:0,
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
      if (--p.dead===0) Object.assign(p,spawn(p.id),{seq:p.seq,deaths:p.deaths,immune:60});
      return;
    }
    const protectedNow=p.immune>0;
    if (protectedNow) p.immune--;
    if (jump) p.buffer = 7;
    if (p.ground) p.grace = 7;
    if (p.buffer && (p.grace || p.wall)) {
      if (!p.grace && p.wall) p.vx = -p.wall * 7;
      p.vy = -12.6;
      p.grace = p.buffer = 0;
    }
    if (p.grace) p.grace--;
    if (p.buffer) p.buffer--;
    const ice = p.ground && tiles.some(t => t.kind === 'ice' && t.y === p.y &&
      Math.abs(t.x+.5-p.x) < .78);
    const maxSpeed=ice ? 10.8 : 9;
    const braking=dir===0 || dir*p.vx<0;
    const acc=ice ? .105 : !p.ground ? .48 : braking ? 1.95 : 1.25-.52*Math.abs(p.vx)/maxSpeed;
    p.vx+=clamp(dir*maxSpeed-p.vx,-acc,acc);
    // Releasing early cuts an ordinary ascent. A spring initially exceeds the cut-off.
    if (!held && p.vy < -6 && p.vy>=-12.6) p.vy=-6;
    const gravity=p.vy<0 ? 32 : 32*1.6;
    p.vy = Math.min(p.wall && Math.sign(dir)===p.wall ? 4 : 23,p.vy+gravity/60);
    const ox = p.x, oy = p.y;
    p.x = clamp(ox+p.vx/60,radius,W-radius);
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
    p.y += p.vy/60;
    function vertical(x,end,y,t) {
      if (p.x+radius <= x+.0001 || p.x-radius >= end-.0001) return;
      if (oy <= y && p.y >= y) {
        p.y = y;
        p.ground = t?.kind !== 'spring';
        p.vy = p.ground ? 0 : -18;
        if (t?.kind === 'vanish' && !(tick < broken[t.id]+180)) broken[t.id] = tick+24;
      } else if (t && oy-height >= y+1-.0001 && p.y-height < y+1) {
        p.y = y+1+height; p.vy = 0;
      }
    }
    for (const [x,end,y] of roofs) vertical(x,end,y);
    for (const t of tiles) {
      if (solid(t,broken,tick)) vertical(t.x,t.x+1,t.y,t);
      if (!protectedNow && t.kind === 'spikes' && Math.abs(p.x-t.x-.5) < .60 &&
          p.y > t.y+.34 && p.y-height < t.y+1) return t;
      if (!protectedNow && t.kind === 'pendulum') {
        const ball = pendulum(t,tick);
        if (Math.hypot(p.x-ball.x,p.y-.53-ball.y)<.72) return t;
      }
    }
    if (p.y > H) return {kind:'fall'};
  }
  globalThis.TrapPhysics = {W,H,goal,kinds,roofs,surface,spawn,step,pendulum,legal,clamp,solid};
})();
