// A deterministic, endless city. Traffic is sampled from continuous world-space lanes,
// so cars keep moving off-screen without maintaining an unbounded entity list.
const DISTRICTS=[
  {name:'NEON CORE',accent:'#e66aa5',width:96,height:96,traffic:430,speed:112,sign:'ARCADE'},
  {name:'IRON YARDS',accent:'#e3a35c',width:126,height:100,traffic:510,speed:95,sign:'CARGO'},
  {name:'NIGHT MARKET',accent:'#58d4bd',width:132,height:132,traffic:290,speed:88,sign:'MARKET'},
  {name:'GLASS HEIGHTS',accent:'#83a8ff',width:100,height:132,traffic:350,speed:138,sign:'METRO'}
];
function districtAt(ix,iy){
  // Retain a familiar, open starting district for learning the controls.
  const sx=Math.floor((ix+2)/5),sy=Math.floor((iy+2)/5);
  const n=((sx+2*sy)%4+4)%4;
  return DISTRICTS[n];
}
function districtOf(x,y){return districtAt(Math.floor(x/CITY_TILE),Math.floor(y/CITY_TILE));}
const living={hit:0,notice:0,message:'',signalWarning:null,supplies:new Set()};
function resetLiving(){living.hit=0;living.notice=0;living.message='';living.signalWarning=null;living.supplies.clear();}
const positiveMod=(n,m)=>((n%m)+m)%m;
function trafficSignal(ix,iy,time){
  const district=DISTRICTS.indexOf(districtAt(ix,iy));
  const horizontalGreen=6+district,verticalGreen=12-district,amber=2;
  const cycle=horizontalGreen+verticalGreen+amber*2;
  const phase=positiveMod(time+positiveMod(ix*7+iy*11,cycle),cycle);
  let horizontal,vertical,horizontalEnd,verticalEnd;
  if(phase<horizontalGreen){
    horizontal='green';vertical='red';
    horizontalEnd=horizontalGreen;verticalEnd=horizontalGreen+amber;
  }else if(phase<horizontalGreen+amber){
    horizontal='amber';vertical='red';
    horizontalEnd=horizontalGreen+amber;verticalEnd=horizontalGreen+amber;
  }else if(phase<horizontalGreen+amber+verticalGreen){
    horizontal='red';vertical='green';
    horizontalEnd=cycle;verticalEnd=horizontalGreen+amber+verticalGreen;
  }else{
    horizontal='red';vertical='amber';
    horizontalEnd=cycle;verticalEnd=cycle;
  }
  return {horizontal,vertical,
    horizontalRemaining:Math.max(0,horizontalEnd-phase),
    verticalRemaining:Math.max(0,verticalEnd-phase),cycle};
}
function drawSignalHead(g,x,y,state,remaining){
  const colors={red:'#ff596d',amber:'#ffd06a',green:'#63edb2'};
  const dim={red:'#47222c',amber:'#403821',green:'#1c3d34'};
  g.fillStyle='#080d15';g.fillRect(x-6,y-10,12,25);
  for(const [index,name] of ['red','amber','green'].entries()){
    g.fillStyle=name===state?colors[name]:dim[name];
    g.fillRect(x-3,y-8+index*7,6,5);
  }
  // Larger, high-contrast glyphs make each phase legible without relying on color.
  g.fillStyle='#f3f7ff';g.font='bold 8px monospace';g.textAlign='center';
  g.fillText(state==='red'?'X':state==='amber'?'!':'>',x,y+25);
  g.fillText(String(Math.ceil(remaining)),x,y+35);
}
function trafficSignalStop(vertical,row,dir,pos,spacing,time){
  // Vehicles already beyond the stop line clear the junction; approaching traffic
  // joins a deterministic, evenly spaced queue until its axis turns green.
  const junction=dir>0?Math.ceil(pos/CITY_TILE):Math.floor(pos/CITY_TILE);
  const ix=vertical?row:junction,iy=vertical?junction:row;
  if(trafficSignal(ix,iy,time)[vertical?'vertical':'horizontal']==='green')return null;
  const stopLine=junction*CITY_TILE-dir*48;
  const distance=dir*(stopLine-pos);
  if(distance<=0)return null;
  const stopGap=26;
  const queueIndex=Math.floor(distance/spacing);
  const targetDistance=stopGap+queueIndex*spacing;
  return distance<targetDistance?stopLine-dir*targetDistance:null;
}
function trafficIn(x,y,halfW,halfH,time){
  // Keep every traffic query bounded, including callers near world or viewport edges.
  // The live camera never needs more than this active radius; off-screen traffic is
  // sampled analytically when it enters the region instead of accumulating entities.
  const queryLimit=CITY_TILE*3;
  halfW=Math.min(Math.max(0,halfW),queryLimit);
  halfH=Math.min(Math.max(0,halfH),queryLimit);
  const cars=[];
  // A fixed spacing per lane keeps trajectories continuous across districts.
  for(const vertical of [false,true]){
    const across=vertical?x:y, along=vertical?y:x;
    const a=vertical?halfW:halfH,b=vertical?halfH:halfW;
    for(let row=Math.ceil((across-a-26)/CITY_TILE);row<=Math.floor((across+a+26)/CITY_TILE);row++){
      for(const dir of [-1,1]){
        const profile= DISTRICTS[positiveMod(row+(vertical?1:0),DISTRICTS.length)];
        const spacing=profile.traffic,speed=profile.speed;
        const shift=positiveMod(row*83+dir*127,spacing)+dir*speed*time;
        const lane=row*CITY_TILE+dir*24;
        for(let n=Math.ceil((along-b-shift)/spacing);n<=Math.floor((along+b-shift)/spacing);n++){
          const pos=n*spacing+shift,kind=positiveMod(n+row*3,5);
          const stopped=trafficSignalStop(vertical,row,dir,pos,spacing,time);
          const along=stopped===null?pos:stopped;
          cars.push({id:(vertical?'v':'h')+row+':'+dir+':'+n,x:vertical?lane:along,y:vertical?along:lane,
            vx:vertical?0:stopped===null?dir*speed:0,vy:vertical?stopped===null?dir*speed:0:0,angle:vertical?dir*Math.PI/2:dir===1?0:Math.PI,
            radius:kind===0?20:14,kind});
        }
      }
    }
  }
  return cars;
}
function trafficContact(p,car){
  let dx=p.x-car.x,dy=p.y-car.y,d=Math.hypot(dx,dy),limit=p.radius+car.radius;
  if(d>=limit)return false;
  if(d<1e-7){dx=-Math.cos(car.angle);dy=-Math.sin(car.angle);d=0;}
  const norm=Math.hypot(dx,dy),nx=dx/norm,ny=dy/norm;
  p.x+=nx*(limit-d+.02);p.y+=ny*(limit-d+.02);
  const vn=(p.vx-car.vx)*nx+(p.vy-car.vy)*ny;
  if(vn<0){
    p.vx-=1.12*vn*nx;p.vy-=1.12*vn*ny;p.vx*=.68;p.vy*=.68;
    // Do not let a collision exceed the player's ordinary or current boost cap.
    const speed=p.speed,max=p.boosting?600:p.coastLimit;
    if(speed>max){p.vx*=max/speed;p.vy*=max/speed;}
    if(living.hit===0&&-vn>35){
      living.hit=.55;living.notice=1.1;living.message='TRAFFIC IMPACT';
      game.heat+=3;burst(car.x,car.y,'#ffd0a2',reduced?4:15);
      if(!reduced)cam.shake=Math.max(cam.shake,Math.min(13,-vn*.035));
    }
  }
  return true;
}
function trafficContactCop(cop,car){
  const dx=cop.x-car.x,dy=cop.y-car.y,d=Math.hypot(dx,dy),limit=cop.radius+car.radius;
  if(d>=limit)return false;
  const nx=d<1e-7?-Math.cos(cop.angle):dx/d;
  const ny=d<1e-7?-Math.sin(cop.angle):dy/d;
  cop.x+=nx*(limit-d+.02);cop.y+=ny*(limit-d+.02);
  const vx=Math.cos(cop.angle)*cop.speed-car.vx;
  const vy=Math.sin(cop.angle)*cop.speed-car.vy;
  const closing=vx*nx+vy*ny;
  if(closing<0){
    const rebound=closing*1.25;
    const nextX=(vx-rebound*nx)*.82+car.vx;
    const nextY=(vy-rebound*ny)*.82+car.vy;
    cop.speed=Math.min(cop.maxSpeed,Math.hypot(nextX,nextY));
    if(cop.speed>1)cop.angle=Math.atan2(nextY,nextX);
  }
  return true;
}
function supplyAt(ix,iy){
  // Only open plazas, never spawn supplies under a solid roof or in the starting tile.
  if((ix===0&&iy===0)||blockAt(ix,iy)||positiveMod(ix*7+iy*13,3)!==0)return null;
  return {id:ix+':'+iy,x:ix*CITY_TILE+120,y:iy*CITY_TILE+120};
}
function applyTrafficSignalPenalty(p,fromX,fromY,time){
  const ix=Math.round(p.x/CITY_TILE),iy=Math.round(p.y/CITY_TILE),x=ix*CITY_TILE,y=iy*CITY_TILE;
  const inside=Math.abs(p.x-x)<=38&&Math.abs(p.y-y)<=38;
  if(!inside){p.signalJunction=null;return false;}
  const id=ix+':'+iy,entered=Math.abs(fromX-x)>38||Math.abs(fromY-y)>38;
  if(p.signalJunction===id||!entered){p.signalJunction=id;return false;}
  p.signalJunction=id;
  if(p.speed<35)return false;
  // Use the actual entry edge rather than velocity after steering or collision.
  const dx=p.x-fromX,dy=p.y-fromY;
  const tx=Math.abs(fromX-x)>38&&dx!==0?(x+Math.sign(fromX-x)*38-fromX)/dx:-Infinity;
  const ty=Math.abs(fromY-y)>38&&dy!==0?(y+Math.sign(fromY-y)*38-fromY)/dy:-Infinity;
  const axis=tx===ty?(Math.abs(dx)>=Math.abs(dy)?'horizontal':'vertical'):tx>ty?'horizontal':'vertical';
  if(trafficSignal(ix,iy,time)[axis]!=='red')return false;
  game.heat+=2;
  living.notice=1.4;living.message='RED LIGHT · +2 HEAT';
  burst(p.x,p.y,'#ff596d',reduced?3:8);
  return true;
}
function updateSignalWarning(p){
  const clearWarning=()=>{
    living.signalWarning=null;
    if(living.message==='RED SIGNAL AHEAD'||living.message==='AMBER SIGNAL · SLOW DOWN'){living.notice=0;living.message='';}
    return false;
  };
  const horizontal=Math.abs(p.vx)>=Math.abs(p.vy);
  const speed=horizontal?Math.abs(p.vx):Math.abs(p.vy);
  if(speed<35)return clearWarning();
  const direction=Math.sign(horizontal?p.vx:p.vy);
  const position=horizontal?p.x:p.y;
  const lane=horizontal?p.y:p.x;
  const laneIndex=Math.round(lane/CITY_TILE);
  if(Math.abs(lane-laneIndex*CITY_TILE)>38)return clearWarning();
  const index=direction>0?Math.floor(position/CITY_TILE)+1:Math.ceil(position/CITY_TILE)-1;
  const distance=(index*CITY_TILE-position)*direction;
  // Faster approaches need more reaction time, without warning across multiple junctions.
  const warningRange=Math.min(260,Math.max(75,38+speed*.55));
  if(distance<=38||distance>warningRange)return clearWarning();
  const ix=horizontal?index:laneIndex,iy=horizontal?laneIndex:index;
  const axis=horizontal?'horizontal':'vertical';
  const phase=trafficSignal(ix,iy,game.elapsed)[axis];
  if(phase==='green')return clearWarning();
  const id=ix+':'+iy+':'+axis+':'+direction+':'+phase;
  if(living.signalWarning===id){
    // Keep an active approach warning readable, without replacing other notices.
    if(living.notice<=0||living.message==='RED SIGNAL AHEAD'||living.message==='AMBER SIGNAL · SLOW DOWN'){
      living.message=phase==='red'?'RED SIGNAL AHEAD':'AMBER SIGNAL · SLOW DOWN';
      living.notice=Math.max(living.notice,1.2);
    }
    return false;
  }
  living.signalWarning=id;
  if(living.notice<=0||living.message==='RED SIGNAL AHEAD'||living.message==='AMBER SIGNAL · SLOW DOWN'){
    living.notice=1.2;
    living.message=phase==='red'?'RED SIGNAL AHEAD':'AMBER SIGNAL · SLOW DOWN';
  }
  return true;
}
function updateLiving(p,dt,fromX=p.x,fromY=p.y){
  living.hit=Math.max(0,living.hit-dt);living.notice=Math.max(0,living.notice-dt);
  // A short grace period lets new players get moving; traffic is still visible.
  if(game.elapsed>=3){
    updateSignalWarning(p);
    applyTrafficSignalPenalty(p,fromX,fromY,game.elapsed);
    for(const car of trafficIn(p.x,p.y,55,55,game.elapsed))trafficContact(p,car);
    // Separation from a moving vehicle may put the player against a building.
    collideCity(p,true);
  }
  const o=supplyAt(Math.floor(p.x/CITY_TILE),Math.floor(p.y/CITY_TILE));
  if(o&&!living.supplies.has(o.id)&&Math.hypot(p.x-o.x,p.y-o.y)<30&&p.nitro<99){
    p.nitro=Math.min(100,p.nitro+35);living.supplies.add(o.id);
    if(living.supplies.size>512)living.supplies.delete(living.supplies.values().next().value);
    living.notice=1.3;living.message='NITRO SUPPLY +35';burst(o.x,o.y,'#83edff',reduced?3:12);
  }
}
function drawCityLife(g,ox,oy){
  g.save();
  for(let ix=Math.floor((cam.x-W/2-100)/CITY_TILE);ix<=Math.ceil((cam.x+W/2+100)/CITY_TILE);ix++){
    for(let iy=Math.floor((cam.y-H/2-100)/CITY_TILE);iy<=Math.ceil((cam.y+H/2+100)/CITY_TILE);iy++){
      const x=ix*CITY_TILE+ox,y=iy*CITY_TILE+oy,d=districtAt(ix,iy);
      // Painted lane stripes and crossings, aligned with the two traffic lanes.
      g.fillStyle='#a3b9c3';g.globalAlpha=.19;
      for(let n=76;n<220;n+=42){g.fillRect(x+n,y-1,19,2);g.fillRect(x-1,y+n,2,19);}
      for(let n=-36;n<=36;n+=12){g.fillRect(x+n,y+44,6,12);g.fillRect(x+44,y+n,12,6);}
      g.globalAlpha=1;
      const signal=trafficSignal(ix,iy,game.elapsed);
      drawSignalHead(g,x+39,y+39,signal.horizontal,signal.horizontalRemaining);
      drawSignalHead(g,x-39,y-39,signal.vertical,signal.verticalRemaining);
      // Steady street lamps and animated signs.
      g.fillStyle='#101821';g.fillRect(x+43,y-49,8,9);
      g.fillStyle=d.accent;g.fillRect(x+45,y-47,4,4);
      const b=blockAt(ix,iy);
      if(b){
        const bx=b.x+ox,by=b.y+oy;
        g.fillStyle='#111625';g.fillRect(bx+9,by-12,66,10);
        g.globalAlpha=reduced?1:.78+.22*Math.sin(game.elapsed*1.6+ix+iy);
        g.fillStyle=d.accent;g.font='bold 8px monospace';g.textAlign='left';g.fillText(d.sign,bx+13,by-4);g.globalAlpha=1;
        // Window light spills onto pavement; no hidden collision.
        g.fillStyle=d.accent;g.globalAlpha=.13;g.fillRect(bx+8,by-7,65,6);g.globalAlpha=1;
      }
      const o=supplyAt(ix,iy);
      if(o&&!living.supplies.has(o.id)){
        const px=o.x+ox,py=o.y+oy;
        g.strokeStyle='#78dfee';g.lineWidth=1.5;g.beginPath();g.arc(px,py,16,0,Math.PI*2);g.stroke();
        g.fillStyle='#153b48';g.fillRect(px-7,py-10,14,20);g.fillStyle='#a7faff';g.fillRect(px-3,py-7,6,14);
        g.font='9px monospace';g.textAlign='center';g.fillText('N2',px,py+28);
      }
    }
  }
  for(const car of trafficIn(cam.x,cam.y,W/2+70,H/2+70,game.elapsed)){
    const x=car.x+ox,y=car.y+oy;
    g.save();g.translate(x,y);g.rotate(car.angle);
    const len=car.kind===0?23:16,col=['#bca36d','#769aba','#af7d85','#9baba2','#a194c9'][car.kind];
    g.fillStyle='#060910';g.fillRect(-len-2,-10,len*2+4,20);
    g.fillStyle=col;g.fillRect(-len,-8,len*2,16);
    g.fillStyle='#182b3b';g.fillRect(-2,-6,10,12);
    if(car.kind===0){g.fillStyle='#66717f';g.fillRect(-len+2,-6,len-6,12);}
    g.fillStyle='#e9edcd';g.fillRect(len-2,-7,3,4);g.fillRect(len-2,3,3,4);
    g.fillStyle='#e94e60';g.fillRect(-len,-7,3,4);g.fillRect(-len,3,3,4);
    g.restore();
  }
  g.restore();
}
function drawLivingNotice(g){
  if(living.notice<=0||game.state!=='playing')return;
  g.save();g.globalAlpha=Math.min(1,living.notice*3);g.font='bold 13px monospace';
  g.textAlign='left';g.fillStyle=living.hit>0?'#ffbb83':'#90efff';g.fillText(living.message,20,H-23);g.restore();
}
