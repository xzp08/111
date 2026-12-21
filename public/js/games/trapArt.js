// Hand-drawn shapes. Background and sprites are cached separately from the simulation.
(() => {
  const P = window.TrapPhysics;
  const colors = ['#ee5047','#1373c7','#16a16f','#9e56ce'];
  const ink = '#392938';
  const names = {
    platform:['木平台','搭桥垫脚'], spring:['弹簧','落地高跳'], spikes:['尖刺','触碰重生'],
    pendulum:['摆锤','左右扫荡'], ice:['冰面','小心打滑'], vanish:['消失砖','踩后消失']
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
    const layer=document.createElement('canvas');
    layer.width=w;layer.height=h;
    const c=layer.getContext('2d'),g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#52bde9');g.addColorStop(.48,'#b4edf1');g.addColorStop(.79,'#ffdb9c');g.addColorStop(1,'#f4a086');
    rect(c,0,0,w,h,g);
    for (const [r,a] of [[.147,.18],[.117,.35],[.093,1]]) {
      circle(c,.77*w,h*.235,h*r,'rgba(255,247,179,'+a+')');
    }
    c.scale(h/400,h/400);
    const width=w*400/h;
    for(let i=0;i<=width/120+1;i++) {
      const x=i*120-35,y=52+i*71%126;
      for(const [dx,dy,r] of [[0,0,14],[22,-9,23],[45,0,15]]) circle(c,x+dx,y+dy,r,'#fff9e2');
      rect(c,x-22,y,90,8,'#fff9e2');
    }
    for(let i=0;i<width+120;i+=72) {
      const y=197+Math.sin(i)*43;
      poly(c,[[i-95,325],[i,y],[i+103,325]],'#8cbfcc');
    }
    function tower(x,y,k,wall,roof) {
      c.save();c.translate(x,y);c.scale(k,k);
      rect(c,-23,0,46,350,wall);rect(c,6,0,17,350,'#7e61834a');
      for(let j=0;j<3;j++){
        rect(c,-6,22+j*47,12,23,'#766283');
        circle(c,0,22+j*47,6,'#766283');
        rect(c,-3,26+j*47,6,18,'#ffdc90');
      }
      rect(c,-1,-96,2,41,'#805257');
      poly(c,[[1,-96],[31,-88],[1,-81]],'#e45449');
      poly(c,[[-34,2],[0,-69],[34,2]],roof);
      poly(c,[[-34,2],[0,-69],[5,2]],'#ffffff35');
      rect(c,-29,2,58,6,'#fff0ba');
      rect(c,-24,8,48,4,'#84465655');c.restore();
    }
    for(let i=0;i<width+48;i+=46) tower(i,207+34*Math.sin(i),.54,'#e0b69b','#a07991');
    for(let i=0;i<width+65;i+=139) tower(i+28,174+57*Math.sin(i+9),1.02,'#f2bb85','#ad535f');
    for(let i=0;i<width+120;i+=58) {
      const y=275+32*Math.sin(i);
      rect(c,i-26,y,52,220,'#bb7673');
      poly(c,[[i-32,y],[i,y-42],[i+32,y]],'#874867');
    }
    return layer;
  }
  function roof(c,x,end,y) {
    rect(c,x,y,end-x,5,'#64374b');
    for(let i=x;i<end;i++) {
      for(let j=0;j<6;j++) rect(c,i+.03,y+.64+j*.54,.94,.48,(i+j)%2?'#a55245':'#b65e46');
      rect(c,i+.03,y+.42,.96,.2,'#593443');
      rect(c,i+.04,y+.05,.94,.39,'#d77436');
      rect(c,i+.08,y+.08,.85,.21,'#ffba51');
      if((i-x)%2===1) {
        circle(c,i+.5,y+1.55,.32,'#623040');rect(c,i+.18,y+1.55,.64,1.1,'#623040');
        circle(c,i+.5,y+1.56,.19,'#ffbd42');rect(c,i+.31,y+1.56,.38,.78,'#ffdb69');
        rect(c,i+.3,y+1.79,.4,.09,'#993f2a');
      }
    }
    rect(c,x,y,end-x,.105,'#fff1a6');
  }
  function badge(c,x,y,i,r) {
    circle(c,x,y,r+.04,ink);circle(c,x,y,r,colors[i]);
    c.fillStyle='white';c.textAlign='center';c.font='bold '+r*1.55+'px Arial';
    c.fillText(i+1,x,y+r*.53);
  }
  function draw(c,data,view) {
    const {w,h,dpr,scale,left,top}=view;
    if (!view.sky || view.sky.width!==c.canvas.width || view.sky.height!==c.canvas.height)
      view.sky=sky(c.canvas.width,c.canvas.height);
    c.setTransform(1,0,0,1,0,0);
    c.drawImage(view.sky,0,0);
    c.setTransform(dpr*scale,0,0,dpr*scale,-left*dpr*scale,dpr*top);
    for(const args of P.roofs) roof(c,...args);
    rect(c,28.47,5.7,.095,3.3,ink);
    circle(c,28.51,5.63,.18,'#ffdf59');
    poly(c,[[28.56,5.81],[29.94,5.94],[29.53,6.36],[29.97,6.83],[28.56,6.72]],'#e63539');
    c.fillStyle='white';c.font='bold .69px sans-serif';c.fillText('★',28.64,6.55);
    if(data.grid) {
      for(let x=4;x<26;x++) for(let y=3;y<=8;y++) {
        const active=x===data.pick?.x && y===data.pick?.y;
        rect(c,x+.025,y+.025,.95,.95,active?'#ffda55':'#19376555');
        c.strokeStyle=active?'#fff7c2':'#fffc';c.lineWidth=active?.075:.02;
        c.strokeRect(x+.025,y+.025,.95,.95);
      }
    }
    for (const tile of data.tiles) {
      const {x,y,kind,owner}=tile, i=data.runners.findIndex(p=>p.id===owner);
      if (kind==='pendulum') {
        const ball=P.pendulum(tile,data.tick);
        c.strokeStyle=ink;c.lineWidth=.08;c.beginPath();c.moveTo(x+.5,y-.8);c.lineTo(ball.x,ball.y);c.stroke();
        circle(c,x+.5,y-.8,.16,ink);
        circle(c,ball.x,ball.y,.45,ink);circle(c,ball.x,ball.y,.36,'#627096');
        circle(c,ball.x-.12,ball.y-.12,.09,'white');
        badge(c,x+.5,y-.8,i,.23);
      } else {
        const gone=kind==='vanish'&&!P.solid(tile,data.broken,data.tick);
        c.globalAlpha=gone?.21:1;
        if(icons[kind].naturalWidth) c.drawImage(icons[kind],x-.08,y-.09,1.16,1.22);
        rect(c,x,y+.91,1,.09,colors[i]);
        badge(c,x+.12,y+.12,i,.22);
      }
      c.globalAlpha=1;
    }
    for(const [i,p] of data.runners.entries()) {
      c.save();
      const overlap=data.runners.filter(q=>Math.abs(q.x-p.x)<.18 && Math.abs(q.y-p.y)<.3);
      const shift=overlap.indexOf(p)-(overlap.length-1)/2;
      // Fan out coincident runners inside the roof edges without moving hitboxes.
      const spacing=.8, span=(overlap.length-1)*spacing/2;
      const x=P.clamp(p.x,.6+span,P.W-.6-span)+shift*spacing;
      c.translate(x,p.y);
      badge(c,0,-1.43,i,.26);
      if(p.id===data.me) poly(c,[[-.15,-1.92],[.15,-1.92],[0,-1.73]],ink);
      if(p.vx<0)c.scale(-1,1);
      const stride=p.ground?Math.sin(data.tick*.48)*Math.min(.07,Math.abs(p.vx)/100):0;
      if(animals[i].naturalWidth)c.drawImage(animals[i],-.6,-1.13+stride,1.2,1.2);
      c.restore();
    }
  }
  window.TrapArt={icon,names,colors,draw,cover};
})();
