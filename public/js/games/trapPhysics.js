// The browser predicts locomotion only. The server owns deaths, ranks and scores.
// Coordinates are tiles, runner origin is the midpoint between the feet.
(() => {
  const kinds = ['platform', 'spring', 'spikes', 'pendulum', 'ice', 'vanish'];
  const roofs = [[0,7,9], [9,16,9], [18,24,9], [25,30,9]];
  const W = 30, H = 12, goal = 28.5, radius = .28;
  const clamp = (v,a,b) => Math.max(a, Math.min(v,b));
  const legal = (tiles,x,y) => Number.isInteger(x) && Number.isInteger(y) &&
    x >= 4 && x < 26 && y >= 3 && y <= 8 && !tiles.some(t => t.x === x && t.y === y);
  const spawn = id => ({id,x:1.5,y:9,vx:0,vy:0,ground:true,wall:0,grace:6,buffer:0,
    seq:0,deaths:0,rank:0});
  function pendulum(t,tick) {
    const a = Math.sin(tick/24 + t.x) * 1.02;
    return {x:t.x+.5+Math.sin(a)*1.35, y:t.y-.8+Math.cos(a)*1.35};
  }
  function solid(t,broken,tick) {
    if (t.kind === 'spikes' || t.kind === 'pendulum') return false;
    const age = tick - broken[t.id];
    return !(age >= 0 && age < 180);
  }
  function step(p,dir,jump,tiles,broken,tick) {
    if (p.rank) return;
    if (jump) p.buffer = 8;
    if (p.ground) p.grace = 6;
    if (p.buffer && (p.grace || p.wall)) {
      if (!p.grace && p.wall) p.vx = -p.wall * 7;
      p.vy = -13.6;
      p.grace = p.buffer = 0;
    }
    if (p.grace) p.grace--;
    if (p.buffer) p.buffer--;
    const ice = p.ground && tiles.some(t => t.kind === 'ice' && t.y === p.y &&
      Math.abs(t.x+.5-p.x) < .78);
    const acc = ice ? .095 : p.ground ? 1.12 : .53;
    p.vx += clamp(dir*(ice ? 9 : 7) - p.vx,-acc,acc);
    p.vy = Math.min(p.wall && dir === p.wall ? 4 : 19, p.vy + 32/60);
    const ox = p.x, oy = p.y;
    p.x = clamp(ox+p.vx/60,radius,W-radius);
    p.wall = 0;
    function side(x,end,y,bottom) {
      if (oy <= y || oy-.84 >= bottom) return;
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
      } else if (t && oy-.84 >= y+1-.0001 && p.y-.84 < y+1) {
        p.y = y+1.84; p.vy = 0;
      }
    }
    for (const [x,end,y] of roofs) vertical(x,end,y);
    for (const t of tiles) {
      if (solid(t,broken,tick)) vertical(t.x,t.x+1,t.y,t);
      if (t.kind === 'spikes' && Math.abs(p.x-t.x-.5) < .60 &&
          p.y > t.y+.34 && p.y-.84 < t.y+1) return t;
      if (t.kind === 'pendulum') {
        const ball = pendulum(t,tick);
        if (Math.hypot(p.x-ball.x,p.y-.43-ball.y)<.72) return t;
      }
    }
    if (p.y > H) return {kind:'fall'};
  }
  globalThis.TrapPhysics = {W,H,goal,kinds,roofs,spawn,step,pendulum,legal,clamp,solid};
})();
