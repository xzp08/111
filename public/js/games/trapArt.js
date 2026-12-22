// Hand-drawn shapes. Background and sprites are cached separately from the simulation.
(() => {
  const P = window.TrapPhysics;
  const colors = ['#ee5047','#1373c7','#16a16f','#9e56ce'];
  const ink = '#392938';
  const names = {
    platform:['木平台','可站立或蹬墙'], spring:['弹簧','踩顶自动弹起'], spikes:['尖刺','碰尖端即重生'],
    pendulum:['摆锤','碰锤球即重生'], ice:['冰面','站上后难刹车'], vanish:['消失砖','踩后0.4秒消失']
  };
  const path = (d,c,s=ink,w=3)=>'<path d="'+d+'" fill="'+c+'" stroke="'+s+'" stroke-width="'+w+'"/>';
  const disc = (x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
  const svg = (v,body)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+v+'" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+body+'</svg>';
  function icon(kind) {
    const base = path('M5 38H55V51H5Z','#975330')+path('M5 36H55V43H5Z','#ffbf53');
    const parts = {
      platform:base+path('M5 16H55V36H5Z','#c07536')+path('M7 18L29 35L52 18M11 26H13M46 26H48','none','#713c2a')+path('M3 12H57V20H3Z','#ffd689'),
      spikes:base+path('M3 36L12 10L20 33L30 5L40 33L49 10L57 36Z','#fff1d6')+path('M7 34L12 25L17 34M24 34L30 20L36 34M44 34L49 25L53 34','#f64436','#c63c32',1),
      spring:base+path('M13 36L47 30L13 24L47 18L13 13','none',ink,8)+path('M13 36L47 30L13 24L47 18L13 13','none','#ffe291',3)+path('M5 6H55V16H5Z','#52e8a5'),
      ice:path('M5 10H55V50H5Z','#5cc9ed')+path('M5 10H55V22L45 29L37 21H5Z','#dcfffe')+path('M12 37L23 26M23 41L30 34','none','#fff',4),
      vanish:path('M5 10H27L34 23L22 32L29 50H5Z M35 10H55V50H37L30 34L42 24Z','#b995e5')+path('M10 16H24M41 16H50','none','#fbe0ff',4),
      pendulum:path('M43 3L30 24','none',ink,6)+path('M21 19L19 11L28 16L39 15L38 22L48 32L55 36L47 39L42 48L42 56L34 52L22 52L15 56L16 49L8 39L3 36L9 30Z','#fc8c54')+disc(28,34,17,ink)+disc(28,33,14,'#59638b')+disc(23,28,4,'#dbf2ff')
    };
    return svg('0 0 60 60',parts[kind]);
  }
  function animal(n) {
    const coat=colors[n],fur=['#ffac4e','#b6d6e5','#fff3cf','#ce97e7'][n];
    return path('M25 79Q-1 75 7 53Q16 47 19 61L33 67',fur,ink,5)+
      path('M33 70L19 83L27 91L49 82L65 94L78 88L63 65Z','#6b4035',ink,5)+
      path('M30 51L21 78Q43 88 72 76L65 49Z',coat,ink,5)+
      path('M64 63L84 55L88 64L69 75M23 57L11 70L20 75L36 65',fur,ink,4)+
      path('M24 51L3 45L12 53L4 59L30 62Z',coat)+
      path('M15 36L13 5L39 17L58 17L84 5L81 35Q88 62 52 64Q12 66 15 36Z',fur,ink,5)+
      path('M18 35Q51 15 80 35L76 45Q65 55 52 42Q37 55 20 44Z',n===1?'#5f718c':'#ffefd1','none')+
      disc(40,39,5,ink)+disc(67,39,5,ink)+disc(41,37,1.5,'white')+disc(68,37,1.5,'white')+
      path('M48 49Q54 55 59 49','none')+disc(54,46,2.6,ink)+
      path('M15 26Q17 4 47 4Q74 4 79 23L90 25L87 31L12 31Q6 25 15 26Z','#ffbb2f',ink,4)+
      path('M24 18Q28 11 39 11M50 8L50 21','none','#fff3a8',5)+
      path('M35 66L57 69L54 77L33 74Z','#ffdd68',ink,2);
  }
  function cover(full) {
    if (!full) return svg('0 0 100 100',animal(0));
    return svg('0 0 600 390','<rect width="600" height="390" fill="#7ed6ee"/>'+
      disc(426,115,96,'#fff3ae')+disc(50,200,125,'#fff8df')+disc(531,290,148,'#fff8df')+
      [10,138,430,515].map((x,i)=>'<g transform="translate('+x+' '+(90+i%2*55)+')">'+
        path('M0 300V76H78V300','#f2b27c')+path('M-9 76L39 0L87 76Z','#cf4f48')+
        path('M31 134V109Q39 92 47 109V134Z','#623b47')+'</g>').join('')+
      path('M0 274L153 311L193 390H0M382 390L420 308L600 243V390','#b74e3b',ink,7)+
      path('M472 301V27L584 47L552 69L584 88L472 102','#ef493f',ink,7)+
      '<g transform="translate(126 32) rotate(-11 140 135) scale(2.85)">'+animal(0)+'</g>'+
      '<g transform="translate(358 219) scale(2.8)">'+icon('spikes').replace('<svg ','<svg width="60" height="60" ')+'</g>');
  }
  const raster = src=>{const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(src);return img;};
  const animals = colors.map((_,i)=>raster(svg('0 0 100 100',animal(i))));
  const icons = Object.fromEntries(P.kinds.map(k=>[k,raster(icon(k))]));
  const rect=(c,x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  function circle(c,x,y,r,color) {
    c.beginPath(); c.arc(x,y,r,0,2*Math.PI); c.fillStyle=color;c.fill();
  }
  function poly(c,points,fill) {
    c.beginPath();
    for(const [x,y] of points) c.lineTo(x,y);
    c.closePath(); c.fillStyle=fill; c.fill();
  }
  function sky(w,h) {
    // One painted layer per viewport. Towers are deliberately cooler than the roof.
    const layer=document.createElement('canvas');
    layer.width=w;layer.height=h;
    const c=layer.getContext('2d'),g=c.createLinearGradient(0,0,0,h);
    for(const [at,col] of [[0,'#26335b'],[.36,'#766c93'],[.62,'#be878a'],[.8,'#e4a478'],[1,'#664c70']])g.addColorStop(at,col);
    rect(c,0,0,w,h,g);
    c.scale(h/480,h/480);
    const width=w*480/h;
    for(let i=0;i<width/6;i++){
      const x=(i*79.24)%width,y=(i*i*33.4)%200;
      circle(c,x,y,i%11?.85:1.6,'#fff1c77f');
      if(i%11===0)rect(c,x-.5,y-4,1,8,'#ffe9bd80');
    }
    const sun=width*.73;
    for(const [r,col] of [[76,'#ffebb50c'],[59,'#ffebb515'],[44,'#ffe7bb']])circle(c,sun,126,r,col);
    for(let i=0;i<width/90+1;i++){
      const x=i*97-25,y=100+(i*73)%135;
      c.fillStyle='#ffd7bb38';c.beginPath();c.ellipse(x,y,61,5,0,0,7);c.fill();
      c.beginPath();c.ellipse(x+23,y-5,17,7,0,0,7);c.fill();
    }
    function spire(x,y,k,far) {
      c.save();c.translate(x,y);c.scale(k,k);
      const face=far?'#726284':'#514767',side=far?'#645979':'#3f3c5c';
      rect(c,-22,0,44,400,face);rect(c,4,0,18,400,side);
      rect(c,-26,0,52,9,side);
      for(let j=0;j<5;j++){
        const light=(j+x)%3===0?'#ffbd79':'#edac7a80';
        circle(c,-6,24+j*43,3,light);rect(c,-9,24+j*43,6,12,light);
        rect(c,10,23+j*43,4,13,'#211f3b66');
      }
      rect(c,-1,-97,2,32,side);
      poly(c,[[1,-96],[29,-89],[1,-83]],far?'#a27586':'#b45d67');
      poly(c,[[-30,1],[-12,-27],[0,-77],[12,-27],[30,1]],side);
      poly(c,[[-30,1],[-12,-27],[0,-77],[-6,-22],[0,1]],'#fac7b138');
      rect(c,-28,0,56,2,'#d1938377');
      c.restore();
    }
    for(let x=0;x<width+75;x+=61)spire(x,239+Math.sin(x)*35,.76,true);
    for(let x=0;x<width+100;x+=125){
      spire(x+19,246+49*Math.cos(x+4),1.16,false);
      rect(c,x,307,130,200,'#3d3a58');
      for(let i=0;i<8;i++)rect(c,x+i*16,297,9,12,'#3d3a58');
    }
    const fog=c.createLinearGradient(0,259,0,462);
    fog.addColorStop(0,'#43345b00');fog.addColorStop(1,'#231e3f');
    rect(c,0,240,width,240,fog);
    return layer;
  }
  function roof(c,x,end,y) {
    // Gold coping defines the exact collision plane, dark brickwork reads as solid.
    rect(c,x,y,end-x,8,'#402838');
    for(let i=x;i<end;i++){
      for(let j=0;j<7;j++)rect(c,i+.025,y+.5+j*.52,.95,.47,(i+j)%2?'#884645':'#793841');
      rect(c,i+.02,y+.07,.96,.34,'#db7735');
      rect(c,i+.06,y+.05,.88,.19,'#ffac42');
      if((i-x)%3===1){
        circle(c,i+.5,y+1.25,.38,'#522838');
        rect(c,i+.12,y+1.25,.76,2,'#522838');
        circle(c,i+.5,y+1.33,.25,'#f68536');
        rect(c,i+.25,y+1.32,.5,1.25,'#ffcb61');
        rect(c,i+.46,y+1.07,.08,1.52,'#803727');rect(c,i+.2,y+1.56,.6,.09,'#803727');
      }
    }
    rect(c,x,y,end-x,.09,'#fff2ab');
    for(const side of [x,end-.16])rect(c,side,y+.1,.16,6,'#e8863b80');
  }
  function shade(c,x,y,r) {
    c.beginPath();c.ellipse(x,y,r,.09,0,0,Math.PI*2);c.fillStyle='#28173380';c.fill();
  }
  function finish(c,t) {
    c.save();c.translate(P.goal,P.surface(P.goal));
    const ray=c.createLinearGradient(0,-8,0,0);
    ray.addColorStop(0,'#ffdf4700');ray.addColorStop(1,'#ffdf4799');
    rect(c,-.56,-8,1.12,8,ray);
    rect(c,-.08,-4.9,.16,4.9,ink);rect(c,-.035,-5,.07,5,'#ffcf41');
    circle(c,0,-4.95,.19,'#fff292');
    const wave=.12*Math.sin(t/9);
    poly(c,[[0,-4.7],[-2.5,-4.5+wave],[-2.12,-3.83],[-2.5,-3.1+wave],[0,-3.2]],'#ffbf1a');
    c.strokeStyle='#fff1a4';c.lineWidth=.08;c.stroke();
    c.font='bold 1.1px sans-serif';c.textAlign='center';c.fillStyle='#873924';c.fillText('★',-1,-3.52);
    for(let i=0;i<10;i++)circle(c,Math.sin(i*15)*.55,-((t/45+i*.61)%5),.044,'#fff597');
    c.restore();
  }
  function object(c,tile,data) {
    const {x,y,kind,owner}=tile, color=colors[data.runners.findIndex(p=>p.id===owner)];
    c.save();
    if(kind==='vanish'&&!P.solid(tile,data.broken,data.tick))c.globalAlpha=.18;
    shade(c,x+.5,y+1,.56);
    if(kind==='pendulum'){
      const bob=P.pendulum(tile,data.tick);
      c.lineCap='round';c.lineJoin='round';
      for(const [width,tone] of [[.22,ink],[.13,color],[.034,'#ffeba5']]){
        c.strokeStyle=tone;c.lineWidth=width;
        c.beginPath();c.moveTo(x+.1,y+.94);c.lineTo(x+.1,y-.8);c.lineTo(x+.5,y-.8);
        c.lineTo(x+.1,y-.38);c.stroke();
      }
      c.strokeStyle='#281d30';c.lineWidth=.11;
      c.beginPath();c.moveTo(x+.5,y-.8);c.lineTo(bob.x,bob.y);c.stroke();
      for(let i=1;i<7;i++) circle(c,x+.5+(bob.x-x-.5)*i/7,y-.8+(bob.y-y+.8)*i/7,.045,'#ffd47b');
      circle(c,x+.5,y-.8,.15,ink);circle(c,x+.5,y-.8,.095,'#ffcd68');
      circle(c,bob.x,bob.y,.47,ink);circle(c,bob.x,bob.y,.424,color);
      circle(c,bob.x,bob.y,.348,'#303147');circle(c,bob.x-.06,bob.y-.08,.245,'#626989');
      circle(c,bob.x-.15,bob.y-.18,.072,'#fffbde');
    }else{
      c.translate(x,y);
      if(kind==='spikes'){
        rect(c,0,.75,1,.25,ink);rect(c,.04,.78,.92,.15,color);
        for(const i of [.18,.5,.82]){
          poly(c,[[i-.21,.8],[i,.18],[i+.21,.8]],ink);
          poly(c,[[i-.15,.75],[i,.31],[i+.15,.75]],'#ffe8d0');
          poly(c,[[i,.4],[i,.75],[i+.13,.75]],'#ff6046');
        }
      }else{
        c.strokeStyle=ink;c.lineWidth=.115;c.strokeRect(.05,.05,.9,.9);
        rect(c,.04,.04,.92,.92,'#563946');
        if(icons[kind].naturalWidth)c.drawImage(icons[kind],-.07,-.12,1.14,1.24);
        c.strokeStyle=color;c.lineWidth=.065;c.strokeRect(.05,.05,.9,.9);
        rect(c,.07,0,.86,.055,'#ffefb0');
      }
    }
    c.restore();
  }
  function runner(c,p,i,data,view) {
    const time=data.time, moving=Math.abs(p.vx)>.45, mine=p.id===data.me;
    const stack=data.runners.filter(q=>Math.abs(q.x-p.x)<.5 && Math.abs(q.y-p.y)<.36);
    const offset=(stack.indexOf(p)-(stack.length-1)/2)*.51;
    const pose=view.poses[i]??={};
    if(!pose.ground && p.ground)pose.landed=time;
    pose.ground=p.ground;
    if(p.vx)pose.facing=Math.sign(p.vx);
    c.save();c.translate(p.x,Math.min(p.y,10));
    const size=data.grid?1.52:1.74;
    if(p.ground||p.rank)shade(c,0,0,.61);
    if(p.rank)c.translate(0,-Math.abs(Math.sin(time/155))*.52);
    const stride=Math.sin(time/51+i), land=Math.max(0,1-(time-pose.landed)/135)||0;
    const run=moving&&p.ground&&!p.dead&&!p.rank;
    const lift=run?Math.abs(stride)*.1:0;
    if(p.immune){
      circle(c,0,-.85,1.04,'#8ceeff45');
      c.strokeStyle='#c8fcff';c.lineWidth=.045;c.stroke();
    }
    if(p.dead){
      const t=1-p.dead/24;
      for(let j=0;j<8;j++)circle(c,1.4*t*Math.sin(j*.785),-.7+1.4*t*Math.cos(j*.785),.11*(1-t),'#ffcf43');
      c.globalAlpha=1-t;
      c.translate(0,-Math.sin(t*Math.PI)*.8);c.rotate(-t*2.5);
    }else{
      const by=-size-.39;
      circle(c,offset,by,.247,ink);circle(c,offset,by,.203,colors[i]);
      c.textAlign='center';c.font='bold .29px sans-serif';c.fillStyle='#fff';c.fillText(i+1,offset,by+.1);
      if(mine)poly(c,[[offset-.14,by-.49],[offset+.14,by-.49],[offset,by-.29]],'#ffe466');
    }
    c.scale(pose.facing||1,1);
    c.translate(0,-lift);
    c.scale(1+.16*land,1-.16*land);
    if(p.rank)c.rotate(.16*Math.sin(time/145));
    else if(!p.ground)c.rotate(P.clamp(p.vy*.015,-.18,.21));
    else if(run)c.rotate(.085);
    if(run) {
      circle(c,-.57-.19*stride,-.11,.08,'#fff6d592');
      circle(c,-.9-.15*stride,-.22,.055,'#fff6d552');
    }
    // Independent boot poses, alternating contact and flight, beneath the tool belt.
    for(const foot of [-1,1]){
      const d=foot*(run?stride:p.ground?.6:1);
      c.save();c.translate(d*.46,run?-.09-Math.max(0,-d)*.22:foot<0&&!p.ground?-.35:-.13);
      c.rotate(d*.43);rect(c,-.19,-.23,.43,.32,ink);rect(c,-.13,-.17,.32,.17,'#925433');c.restore();
    }
    if(animals[i].naturalWidth) {
      const img=animals[i];
      // Clip in scene coordinates. An SVG with a viewBox need not have intrinsic pixel dimensions.
      c.beginPath();c.rect(-size/2,-size*.93,size,size*.81);c.clip();
      c.drawImage(img,-size/2,-size*.93,size,size);
    }
    c.restore();
  }
  function draw(c,data,view) {
    const {w,h,dpr,scale,left,top}=view;
    if (!view.sky || view.sky.width!==c.canvas.width || view.sky.height!==c.canvas.height)
      view.sky=sky(c.canvas.width,c.canvas.height);
    view.poses??=[];
    c.setTransform(1,0,0,1,0,0);
    c.drawImage(view.sky,0,0);
    c.setTransform(dpr*scale,0,0,dpr*scale,-left*dpr*scale,dpr*top);
    const right=left+w/scale;
    for(const args of P.roofs)if(args[1]>=left&&args[0]<=right)roof(c,...args);
    if(right>P.goal-3)finish(c,data.time*.06);
    if(left<3){
      rect(c,1.44,8.95,.13,.54,'#fff8c8');
      for(let x=0;x<6;x++)for(let y=0;y<2;y++)rect(c,1+x*.16,9+y*.16,.16,.16,(x+y)%2?'#fff9cd':ink);
    }
    if(data.grid){
      for(let x=Math.floor(left);x<=right;x++)for(let y=3;y<=8;y++){
        if(!P.legal(data.tiles,x,y))continue;
        rect(c,x+.04,y+.04,.92,.92,'#8beaca48');
        c.strokeStyle='#b1ffe8cb';c.lineWidth=.046;
        c.strokeRect(x+.04,y+.04,.92,.92);
        rect(c,x+.31,y+.47,.38,.06,'#dcfff3');rect(c,x+.47,y+.31,.06,.38,'#dcfff3');
      }
    }
    for(const tile of data.tiles)if(tile.x>left-3&&tile.x<right+2)object(c,tile,data);
    const order=data.runners.map((_,i)=>i).sort((a,b)=>Number(data.runners[a].id===data.me)-Number(data.runners[b].id===data.me));
    for(const i of order){
      const p=data.runners[i];
      if(p.x>left-2&&p.x<right+2)runner(c,p,i,data,view);
    }
  }
  window.TrapArt={icon,names,colors,draw,cover};
})();
