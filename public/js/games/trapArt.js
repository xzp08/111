// Shared palette for the painted roof, animated puppets, cards and HUD.
(() => {
  const P=window.TrapPhysics;
  const C=Object.freeze({
    ink:'#20152e',night:'#13113c',purple:'#332861',slate:'#504878',stone:'#77709e',
    moon:'#c9dcff',light:'#fff6d4',gold:'#ffcc48',amber:'#ff982e',sun:'#ffdf80',
    clay:'#cb5830',tile:'#ec7733',rust:'#893530',wine:'#55273d',wood:'#894532',
    oak:'#ba713e',sand:'#ffda99',paper:'#ffebbf',hide:'#552b26',fur:'#fff3dc',
    silver:'#bbb4c5',white:'#fffefa',coal:'#49435d',peach:'#f29a88',copper:'#ee9031',
    red:'#e94a3a',green:'#50bf71',blue:'#36bfee',ice:'#86e3ff',water:'#377fce',
    shade:'#21132e88',mist:'#accfff70',ray:'#ffc14a88',dark:'#11103796',clear:'#00000000'
  });
  for(const [key,value] of Object.entries(C))document.documentElement.style.setProperty('--roof-'+key,value);
  const colors=[C.gold,C.blue,C.red,C.green];
  const names={platform:['木平台','可站立或蹬墙'],spring:['弹簧','踩顶自动弹起'],
    spikes:['尖刺','只碰尖端受伤'],pendulum:['摆锤','只有锤球伤人'],ice:['冰面','滑行难刹车'],vanish:['消失砖','踩后0.4秒消失']};
  const sky=new Image();
  function loadSky(){if(!sky.getAttribute('src'))sky.src='/js/games/roofNight.png';}
  const tau=Math.PI*2;
  const pathCache=new Map();
  function path(c,d,fill,stroke=C.ink,width=2){
    let p=pathCache.get(d);
    if(!p){p=new Path2D(d);if(pathCache.size<230)pathCache.set(d,p);}
    if(fill){c.fillStyle=fill;c.fill(p);}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
  }
  function oval(c,x,y,w,h,color,edge,lw=2){
    c.beginPath();c.ellipse(x,y,w,h,0,0,tau);
    c.fillStyle=color;c.fill();
    if(edge){c.strokeStyle=edge;c.lineWidth=lw;c.stroke();}
  }
  function box(c,x,y,w,h,color,edge,lw=2){
    c.fillStyle=color;c.fillRect(x,y,w,h);
    if(edge){c.strokeStyle=edge;c.lineWidth=lw;c.strokeRect(x,y,w,h);}
  }
  function line(c,x,y,a,b,color,lw){
    c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.strokeStyle=color;c.lineWidth=lw;c.stroke();
  }
  function gradient(c,x,y,end,...stops){
    const g=c.createLinearGradient(x,y,x,end);
    stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v));return g;
  }
  function aura(c,x,y,r){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,C.ray);g.addColorStop(1,C.clear);box(c,x-r,y-r,r*2,r*2,g);
  }
  function star(c,x,y,r,color){
    c.save();c.translate(x,y);c.scale(r/10,r/10);
    path(c,'M0 -11L3 -4L10 -3L5 2L6 9L0 6L-6 9L-5 2L-10 -3L-3 -4Z',color,C.light,1);c.restore();
  }
  function paw(c,x,y,r,color){
    oval(c,x,y,r*.57,r*.42,color);
    for(let i=-1;i<=1;i++)oval(c,x+i*r*.55,y-r*(i?.55:.78),r*.21,r*.28,color);
  }
  function layer(w,h,draw) {
    const image=document.createElement('canvas');
    image.width=w;image.height=h;
    const c=image.getContext('2d');c.lineJoin=c.lineCap='round';draw(c);return image;
  }
  // One walking cycle is eight keyed poses. Joint motion is local to the hip,
  // shoulder and tail root, so feet, hands and tail never share a rigid rotation.
  const stride=[0,.72,1,.56,0,-.8,-1,-.55];
  function cat(c,i,frame,state,land=0){
    const coat=[C.silver,C.copper,C.coal,C.fur][i],cap=colors[i];
    const run=state==='run',fly=state==='up'||state==='down',win=state==='win',hit=state==='hit';
    const step=stride[frame],swing=run?step:fly?1:0;
    c.save();c.scale([1,.94,1.04,1][i]*(1+.13*land),[1,1.02,.98,.96][i]*(1-.16*land));
    c.lineJoin=c.lineCap='round';
    c.save();c.translate(-20,-32);c.rotate((run?.28:.14)*stride[(frame+6)%8]+(fly?.36:0));
    for(const [col,w] of [[C.ink,14],[coat,10]]){
      path(c,'M4 0Q-20 1 -23 -21Q-26 -41 -41 -35',null,col,w);
    }
    path(c,'M-32 -35L-40 -35',null,C.fur,8);
    if(i<2)for(let j=0;j<3;j++)line(c,-26+j,-24+7*j,-20+j,-25+7*j,i?C.rust:C.slate,3);
    c.restore();
    function limb(x,y,angle,len,far){
      c.save();c.translate(x,y);c.rotate(angle);
      for(const [col,w] of [[C.ink,16],[far?(i===1?C.oak:C.stone):coat,11]])line(c,0,0,0,len,col,w);
      oval(c,2,len,8,6,far?C.silver:C.fur,C.ink,2.3);
      line(c,6,len+1,6,len+4,C.wood,1);c.restore();
    }
    limb(8,-26,swing*.86,19,true);
    limb(17,-42,win?-2.62:-swing*1.42-.27,19,true);
    limb(-12,-26,-swing*1.06,run?19-5*Math.abs(step):19,false);
    oval(c,0,-38,25,23,coat,C.ink,3.1);
    oval(c,8,-33,13,15,C.fur);
    path(c,'M-24 -37Q0 -27 24 -37L23 -28Q4 -19 -24 -28Z',C.hide);
    box(c,4,-34,10,8,C.gold,C.ink,1.5);
    // Tools and individual accessories.
    c.save();c.translate(-21,-32);c.rotate(.24+swing*.1);
    box(c,-4,-24,5,23,C.oak,C.ink);
    if(i===0||i===2)box(c,-11,-27,19,8,C.stone,C.ink);
    else oval(c,-2,-23,6,7,C.moon,C.ink);
    box(c,-11,-9,18,18,C.wood,C.ink);box(c,-12,-9,19,6,C.oak,C.ink);
    oval(c,-3,-4,2,2,C.gold);c.restore();
    limb(-10,-43,win?2.32:fly?-1.24:swing*1.27+.1,19,false);
    c.translate(run?6:2,-62+(run?Math.abs(step)*2:0));
    c.rotate(hit?-.55:state==='down'?.14:fly?-.18:win?step*.15:0);
    if(fly)c.scale(.98,1.06);
    path(c,'M-26 -6L-28 -28L-9 -19Q4 -25 13 -19L27 -27L26 -5Q39 18 8 24Q-15 28 -29 12Q-35 6 -26 -6Z',coat,C.ink,3);
    path(c,'M-26 -23L-15 -15L-24 -9Z M24 -22L16 -15L24 -10Z',C.peach,null);
    path(c,'M-28 -22L-25 -12Q-36 1 -28 10',null,C.moon,2);
    if(i===0||i===1)path(c,'M-30 1L-19 4L-30 6M-28 8L-17 9L-25 13',i?C.rust:C.slate,null);
    if(i===3)path(c,'M-24 -12Q-4 -26 -1 -8Q-6 14 -25 6Z',C.wood,null);
    oval(c,6,11,18,11,i===2?C.silver:C.fur);
    for(const x of [-6,17]){
      if(hit||win)path(c,'M'+(x-5)+' 3q5 -9 10 0',null,C.ink,3);
      else{
        oval(c,x,0,6.4,8,C.white,C.ink,1.3);oval(c,x+1.5,1,4.6,6.6,C.ink);oval(c,x+3,-2,1.7,1.7,C.white);
      }
    }
    path(c,'M1 6Q6 3 11 6L6 10Z',C.peach,C.ink,1.2);
    path(c,'M1 11Q6 13 12 10Q10 22 5 18Z',C.red,C.ink,1.4);
    for(const x of [-1,1])for(const j of [0,1])line(c,x*20,8+j*3,x*36,6+j*8,i===2?C.silver:C.hide,1);
    path(c,'M-21 -15Q-20 -37 0 -36Q19 -36 23 -16L31 -14L30 -10Q3 -9 -22 -11Z',cap,C.ink,2.6);
    path(c,'M-19 -15Q2 -24 23 -15L30 -13L-20 -11Z',C.shade,null);
    path(c,'M-16 -23Q-12 -33 -4 -33M3 -34Q9 -31 10 -20',null,C.light,2.5);
    if(i===0){oval(c,5,-24,6,6,C.hide,C.ink);oval(c,6,-25,4,4,C.sun);}
    if(i===1)path(c,'M-23 20L-42 20L-35 27L-41 31L-16 25Z',cap);
    if(i===2)for(const x of [-7,9])oval(c,x,-23,7,6,C.water,C.ink,3);
    if(i===3)star(c,3,-23,6,C.light);
    c.restore();
  }
  function windowLight(c,x,y,k){
    c.save();c.translate(x,y);c.scale(k,k);
    path(c,'M-10 15V-7Q0 -24 10 -7V15Z',gradient(c,0,-14,14,C.amber,C.sun),C.ink,3);
    line(c,0,-12,0,14,C.wood,2);line(c,-9,1,9,1,C.wood,2);
    box(c,-13,15,26,4,C.stone,C.ink,1);
    aura(c,0,1,30);c.restore();
  }
  // This strip repeats at an independent camera speed. The distant painted
  // skyline is mirrored at its joins so no seam crosses the viewport.
  function middle(c){
    for(let i=0;i<12;i++){
      const x=i*150,y=270+Math.cos(i*4)*41;
      box(c,x,y,151,250,gradient(c,0,y,490,C.slate,C.night),C.night);
      for(let j=0;j<9;j++)box(c,x+j*17,y-11,10,14,C.slate,C.night,1);
      for(let j=0;j<4;j++)windowLight(c,x+19+j*36,y+33,.53);
      if(i%3!==2){
        c.save();c.translate(x+70,y-32);
        box(c,-38,0,76,260,gradient(c,0,0,172,C.stone,C.purple),C.night,3);
        box(c,15,0,23,260,C.dark);
        for(let j=0;j<10;j++){
          const x=(j*19)%57-34;
          box(c,x,50+j*12,13,7,C.slate,C.purple,1);
        }
        for(const dx of [-21,4,26])windowLight(c,dx,25,.66);
        if(i%5===0){
          path(c,'M-46 0L-39 -38L-19 -64H19L39 -38L46 0Z',C.purple,C.night,3);
          box(c,-13,-45,26,41,C.slate,C.night);windowLight(c,0,-25,.66);
          line(c,-42,-4,42,-4,C.oak,2);
        }else if(i%5===4){
          path(c,'M-40 0V-10Q-44 -45 0 -62Q44 -45 40 -10V0Z',C.purple,C.night,3);
          oval(c,0,-65,4,7,C.gold);line(c,-38,-10,38,-10,C.stone,3);
        }else if(i%2){
          path(c,'M-47 0Q-17 -26 0 -99Q20 -25 47 0Z',C.purple,C.night,3);
          path(c,'M-43 -3Q-14 -32 0 -98L-10 -9Z',C.slate,null);
          for(let j=0;j<5;j++)line(c,-39+j*7,-9-j*14,38-j*7,-9-j*14,C.night,2);
        }else{
          box(c,-43,-12,86,16,C.slate,C.night);
          for(let j=0;j<5;j++)box(c,-43+18*j,-26,13,16,C.stone,C.night);
        }
        path(c,'M-20 53L7 53L7 102L-6 92L-20 102Z',C.night,C.oak,2);
        paw(c,-6,75,9,C.oak);c.restore();
      }
    }
  }
  function roofArt(c,len,seed){
    const w=len*80;
    box(c,0,0,w,540,C.purple,C.ink,4);
    for(let j=0;j<10;j++)for(let i=0;i<w-2;i+=49)
      box(c,i+2,103+j*30,46,27,(i+j)%3?C.slate:C.purple,C.ink,1);
    for(let x=73;x<w;x+=200)windowLight(c,x,155,2);
    for(let j=4;j>=0;j--)for(let x=0;x<w;x+=40){
      const y=j*20+5;
      c.save();c.translate(x,y);
      path(c,'M0 0H40L39 23Q15 35 0 24Z',gradient(c,0,0,29,j<2?C.tile:C.clay,j<2?C.clay:C.rust,C.wine),C.ink,2);
      path(c,'M3 2L3 23Q11 28 16 23L17 0',null,C.rust,3);
      line(c,7,3,7,22,j<2?C.amber:C.clay,3);
      line(c,26,4,34,5,C.tile,1.7);c.restore();
    }
    for(let x=0;x<w;x+=80){
      box(c,x+1,0,78,16,gradient(c,0,0,16,C.sun,C.tile,C.rust),C.ink,2);
      line(c,x+3,1,x+76,1,C.sun,3);
    }
    for(let x=173;x<w-60;x+=340){
      box(c,x-25,75,50,95,C.wood,C.ink,3);
      path(c,'M'+(x-42)+' 87l42 -46l42 46l-42 -22Z',C.clay,C.ink,4);
      windowLight(c,x,107,1.65);
      if((x+seed)%2){
        line(c,x+27,86,x+150,105,C.hide,4);
        for(let j=0;j<4;j++)box(c,x+46+j*25,91+j*4,15,24,colors[j],C.ink,1);
      }else{
        line(c,x+27,83,x+90,83,C.ink,5);
        box(c,x+42,91,42,27,C.wood,C.gold,2);paw(c,x+63,107,12,C.sun);
      }
    }
  }
  function wood(c,x,y,w,h){
    box(c,x,y,w,h,gradient(c,0,y,y+h,C.oak,C.wood,C.hide),C.ink,2.6);
    line(c,x+2,y+1,x+w-2,y+1,C.sand,1.6);
    for(const t of [.3,.68])line(c,x+3,y+h*t,x+w*.7,y+h*t+1,C.hide,1.5);
  }
  function bolt(c,x,y){
    oval(c,x,y,3.6,3.6,C.stone,C.ink,1.5);oval(c,x-.8,y-1,1,1,C.moon);
  }
  function iron(c,y,h=12){
    box(c,0,y,80,h,gradient(c,0,y,y+h,C.moon,C.stone,C.coal),C.ink,2.5);
    bolt(c,7,y+h/2);bolt(c,73,y+h/2);
  }
  function object(c,t,tick,owner,bounce=0){
    const kind=t.kind;
    c.save();c.translate(t.x,t.y);c.scale(1/80,1/80);
    oval(c,40,80,49,7,C.shade);
    if(kind==='pendulum'){
      wood(c,4,-69,13,149);
      path(c,'M10 -15L58 -62H42L9 -32Z',C.wood);
      wood(c,-4,-72,72,16);
      for(const x of [12,16,46,50])line(c,x,-73,x-2,-55,C.oak,3);
      iron(c,69,11);
      const b=P.pendulum(t,tick),x=(b.x-t.x)*80,y=(b.y-t.y)*80;
      const len=Math.hypot(x-40,y+64);
      c.save();c.translate(40,-64);c.rotate(-Math.atan2(x-40,y+64));
      for(let i=0;i<len-24;i+=9){
        oval(c,0,i,i%2?3:5,8,C.stone,C.ink,2);
        line(c,-1,i-4,-1,i+3,C.moon,1.4);
      }
      bolt(c,0,0);c.restore();
      const r=80*P.ballRadius;
      c.save();c.translate(x,y);
      for(let j=0;j<9;j++){
        c.rotate(tau/9);
        path(c,'M-7 -26L0 -37L7 -26Z',C.stone,C.ink,2);
      }
      oval(c,0,0,r*.8,r*.8,gradient(c,0,-30,30,C.stone,C.coal,C.ink),C.ink,3);
      path(c,'M-26 -10Q-14 -35 12 -25',null,C.moon,2);
      for(const [a,b] of [[-8,-10],[14,-4],[-17,8],[4,15]])bolt(c,a,b);
      c.restore();
    }else if(kind==='spikes'){
      // Only y=16..40 (top half) and the three point centres cause damage.
      iron(c,64,16);
      for(let x=16;x<80;x+=24){
        c.save();c.translate(x,0);
        path(c,'M-11 63L0 16L11 63Z',C.stone,C.ink,2.3);
        path(c,'M-8 60L0 19L-1 53Z',C.moon,null);
        oval(c,0,63,11,3,C.coal,C.ink,1.3);c.restore();
      }
    }else if(kind==='spring'){
      iron(c,68);
      c.save();c.translate(0,bounce*18);c.scale(1,1-bounce*.23);
      for(let i=0;i<4;i++){
        const y=i*13+16;
        line(c,18,y,62,y+12,C.ink,10);line(c,18,y,62,y+12,C.rust,6);
        line(c,18,y+13,62,y,C.ink,11);line(c,18,y+13,62,y,C.red,7);line(c,17,y+11,58,y,C.sand,2);
      }
      iron(c,1);c.restore();
    }else if(kind==='ice'){
      wood(c,5,30,70,50);iron(c,67);
      path(c,'M0 0H80L79 29L71 31L66 56L60 28L40 29L32 41L27 25L14 30L11 63L5 28L0 26Z',gradient(c,0,0,36,C.white,C.ice,C.water),C.ink,2.5);
      path(c,'M12 21L25 6M23 20L33 9M51 21L66 5',null,C.white,3);
      star(c,62,5,4+Math.sin(tick/12)*2,C.moon);
    }else{
      wood(c,6,10,12,70);wood(c,62,10,12,70);
      line(c,13,63,64,9,C.hide,11);line(c,13,63,64,9,C.oak,6);
      wood(c,0,0,80,18);bolt(c,12,10);bolt(c,68,10);
      if(kind==='vanish'){
        path(c,'M32 0L42 6L35 12L49 18',null,C.ink,4);
        path(c,'M25 22H55L32 54H55L25 22',C.gold,C.ink,3);
      }
    }
    if(owner){
      const y=kind==='pendulum'?-70:kind==='spikes'?67:5;
      path(c,'M3 '+y+'h19v22l-9 -5l-10 5Z',owner,C.ink,2);
      bolt(c,12,y+4);
    }
    c.restore();
  }
  function flag(c,x,checkpoint,t,active){
    c.save();c.translate(x,P.surface(x));c.scale(1/80,1/80);
    const color=checkpoint?C.blue:C.gold;
    if(!checkpoint||active){
      box(c,-47,-560,94,560,gradient(c,0,-560,0,C.clear,checkpoint?C.mist:C.ray));
      aura(c,0,-24,77);
      for(let i=0;i<13;i++)star(c,Math.sin(i*13)*39,-((i*21+t*.09)%307),4,color);
    }
    const h=checkpoint?234:326;
    wood(c,-28,-14,56,14);
    line(c,0,-h,0,-13,C.ink,10);line(c,0,-h,0,-14,C.gold,5);
    aura(c,0,-h,36);oval(c,0,-h,11,11,color,C.hide,2);oval(c,-3,-h-3,4,4,C.light);
    c.translate(0,-h+12);c.scale(checkpoint?.64:-.83,.8);
    c.rotate(.035*Math.sin(t/300));
    path(c,'M0 0Q38 -18 91 -2Q138 14 172 1L142 49L178 91Q140 105 89 88Q41 73 0 91Z',
      gradient(c,0,-9,96,color,checkpoint?C.water:C.amber,color),C.ink,4);
    path(c,'M4 7Q46 -7 93 6Q130 18 156 14M3 82Q38 64 95 82Q130 94 158 88',null,C.light,3);
    paw(c,74,51,33,C.light);c.restore();
  }
  const cachedRoofs=new Map();
  let middleStrip;
  function backdrop(c,v){
    loadSky();
    const {w,h,left,scale}=v;
    box(c,0,0,w,h,C.night);
    if(sky.naturalWidth){
      const width=h*2,dist=left*scale*.028;
      for(let i=Math.floor(dist/width);i*width<w+dist;i++){
        c.save();c.translate(Math.floor(i*width-dist)+(i%2?width:0),0);c.scale(i%2?-1:1,1);
        c.drawImage(sky,0,0,width+1,h);c.restore();
      }
    }
    middleStrip??=layer(1800,500,middle);
    const mw=h*2.3;
    c.globalAlpha=.96;
    for(let x=-(left*scale*.27%mw);x<w;x+=mw)c.drawImage(middleStrip,x,h*.285,mw+1,h*.72);
    c.globalAlpha=1;
  }
  function draw(c,data,v) {
    const {w,h,dpr,scale,left,top}=v,right=left+w/scale,t=data.time;
    const elapsed=t-(v.impact??-1000);
    if(elapsed<60)return;
    const shake=Math.max(0,1-(elapsed-60)/155)*3;
    c.setTransform(dpr,0,0,dpr,0,0);c.lineJoin=c.lineCap='round';
    backdrop(c,v);
    c.translate(-left*scale+shake*Math.sin(t*.3),top+shake*Math.cos(t*.21));c.scale(scale,scale);
    for(const [a,b,y] of P.roofs){
      if(b<left||a>right)continue;
      if(!cachedRoofs.has(a))cachedRoofs.set(a,layer((b-a)*80,540,ctx=>roofArt(ctx,b-a,a)));
      c.drawImage(cachedRoofs.get(a),a,y,b-a,6.75);
      // Small chimney pots behind the silhouette, outside the playable surface.
      if(a>0){
        c.save();c.translate(a+.88,y+.95);c.scale(.01,.01);
        box(c,-20,-73,40,94,C.wine,C.ink,4);box(c,-25,-80,50,18,C.clay,C.ink,3);
        for(let j=0;j<3;j++)line(c,-18,-47+17*j,16,-47+17*j,C.rust,4);
        c.restore();
      }
    }
    if(left<3)for(let j=0;j<9;j++)box(c,.47+j*.25,9,.25,.14,j%2?C.ink:C.light);
    if(right>P.goal-3)flag(c,P.goal,false,t,true);
    if(left<63&&right>59)flag(c,P.checkpointX,true,t,data.runners.find(p=>p.id===data.me)?.checkpoint);
    if(data.grid)for(let x=Math.floor(left);x<=right;x++)for(let y=3;y<=8;y++){
      if(!P.legal(data.tiles,x,y))continue;
      box(c,x+.05,y+.04,.9,.92,C.mist,C.light,.035);
      line(c,x+.34,y+.5,x+.66,y+.5,C.light,.066);line(c,x+.5,y+.34,x+.5,y+.66,C.light,.066);
    }
    for(const tile of data.tiles){
      if(tile.x<left-3||tile.x>right+2)continue;
      c.globalAlpha=P.solid(tile,data.broken,data.tick)||tile.kind!=='vanish'?1:.22;
      const launch=data.runners.find(p=>Math.abs(p.x-tile.x-.5)<1.2&&p.vy<-12&&p.y<=tile.y);
      object(c,tile,data.tick,colors[data.runners.findIndex(p=>p.id===tile.owner)],launch?Math.max(0,1-(tile.y-launch.y)/2):0);
    }
    c.globalAlpha=1;
    // Paint leaders first, so trailing tails stay behind the next cat's face.
    const order=data.runners.map((p,i)=>[i,p]).sort((a,b)=>b[1].x-a[1].x);
    for(const [i,p] of order){
      if(!v.poses[i])v.poses[i]={ground:true,face:1};
      const s=v.poses[i];
      if(!s.ground&&p.ground)s.land=t;
      s.ground=p.ground;
      if(p.vx&&Math.sign(p.vx)!==s.face){s.turn=t;s.face=Math.sign(p.vx);}
      if(p.rank&&!s.win)s.win=t;
      if(p.x<left-2||p.x>right+2)continue;
      const run=Math.abs(p.vx)>.4&&p.ground;
      const land=Math.max(0,1-(t-(s.land??-999))/150);
      const type=p.dead?'hit':p.rank?'win':!p.ground?(p.vy<0?'up':'down'):run?'run':'idle';
      c.save();c.translate(p.x,Math.min(9.55,p.y));
      if(p.ground)oval(c,0,0,.61,.088,C.shade);
      if(p.dead){
        const progress=1-p.dead/24;
        for(let j=0;j<11;j++)star(c,Math.cos(j*2.4)*progress*1.9,-.56+Math.sin(j*2.4)*progress*1.9,.13*(1-progress),j%2?C.gold:C.moon);
        c.globalAlpha=Math.max(0,1-progress*2);
      }else{
        if(p.immune)oval(c,0,-.59,.81,.81,C.mist,C.ice,.038);
        if(p.rank){
          for(let j=0;j<26;j++)box(c,Math.sin(j*51)*1.3,-3+((t-s.win+j*213)%1300)/430,.05,.11,colors[j%4]);
          c.translate(0,-Math.abs(Math.sin(t*.01))*.4);
        }
        if(run||land){
          const skid=data.tiles.some(q=>q.kind==='ice'&&q.y===p.y&&Math.abs(q.x+.5-p.x)<.96);
          for(let j=0;j<7;j++){
            const age=(t/320+j*.17)%1,x=land?(j%2?1:-1)*(.38+age*.61):-(.35+age*.6)*s.face;
            if(skid)star(c,x,-age*.36,.07,C.ice);
            else oval(c,x,-age*.24,.12*(1-age),.09*(1-age),C.mist);
          }
        }
        const offset=data.runners.filter(q=>Math.abs(q.x-p.x)<1.1&&q.id!==p.id).length;
        const by=-1.56-(offset?i%2*.37:0);
        if(p.id===data.me)poly(c,[[-.13,by-.09],[.13,by-.09],[0,by+.1]],C.gold);
      }
      // Warm edge on the near foot, cool edge along the moon-facing ear.
      if(!p.dead&&p.ground)oval(c,0,-.06,.46,.06,C.ray);
      c.scale(P.unit/100*s.face*P.clamp((t-(s.turn??-500))/85,.52,1),P.unit/100);
      cat(c,i,Math.floor(t/(run?51:118))%8,type,land);
      c.restore();
    }
  }
  function poly(c,pts,col){
    c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);c.closePath();c.fillStyle=col;c.fill();
    c.lineWidth=.032;c.strokeStyle=C.ink;c.stroke();
  }
  function svgImage(canvas){
    return '<svg viewBox="0 0 '+canvas.width+' '+canvas.height+'" aria-hidden="true"><image width="100%" height="100%" href="'+canvas.toDataURL()+'"/></svg>';
  }
  const icons={};
  function icon(kind){
    return icons[kind]??=svgImage(layer(168,168,c=>{
      c.scale(168,168);
      if(kind==='pendulum'){c.translate(.18,.47);c.scale(.55,.55);}
      else{c.translate(.06,.05);c.scale(.88,.88);}
      object(c,{x:0,y:0,kind},kind==='pendulum'?9:0);
    }));
  }
  let title;
  function cover(){
    return title??=svgImage(layer(600,390,c=>{
      loadSky();
      c.save();c.translate(258,323);c.scale(3,3);cat(c,1,2,'up');c.restore();
      c.scale(110,110);object(c,{kind:'spikes',x:3.55,y:2.46},0,C.gold);
    })).replace('<image ', '<image width="600" height="390" preserveAspectRatio="xMidYMid slice" href="/js/games/roofNight.png"/><image ');
  }
  window.TrapArt={colors,names,icon,cover,draw,palette:C};
})();
