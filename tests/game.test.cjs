const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function boot(low=false){
 const gradient={addColorStop(){}};
 const ctx=new Proxy({createLinearGradient:()=>gradient,createRadialGradient:()=>gradient},{get:(o,k)=>k in o?o[k]:()=>{}});
 const els=new Map(),events={},documentEvents={},touchButtons=new Map();
 for(const key of ['KeyW','KeyA','KeyS','KeyD','Space','ShiftLeft']){
  const listeners={};
  touchButtons.set(key,{dataset:{key},listeners,addEventListener:(name,fn)=>listeners[name]=fn,setPointerCapture(){}});
 }
 function el(id){if(!els.has(id)){const listeners={};els.set(id,{style:{},listeners,classList:{hidden:true,add(){this.hidden=true},remove(){this.hidden=false}},getContext:()=>ctx,addEventListener:(name,fn)=>listeners[name]=fn,attributes:{},setAttribute(name,value){this.attributes[name]=String(value)} });}return els.get(id);}
 const storage=new Map();
 const localStorage={getItem:key=>storage.has(key)?storage.get(key):null,setItem:(key,value)=>storage.set(key,String(value))};
 const box=vm.createContext({document:{hidden:false,getElementById:el,createElement:()=>el('scene'),querySelectorAll:()=>[...touchButtons.values()],addEventListener:(k,f)=>documentEvents[k]=f},addEventListener:(k,f)=>events[k]=f,performance:{now:()=>0},requestAnimationFrame(){},matchMedia:()=>({matches:low}),localStorage});
 for(const file of ['visuals.js','city.js','living.js','challenge.js','game.js'])vm.runInContext(fs.readFileSync(file,'utf8'),box);
 return {run:s=>vm.runInContext(s,box),els,events,documentEvents,touchButtons,storage};
}
test('fixed step consistent at 30 and 120 Hz',()=>{
 function drive(hz){const b=boot();b.run("game.cops=[];game.spawnTimer=999;keys.KeyW=true");for(let n=1;n<=hz;n++)b.run("loop("+n*1000/hz+")");return b.run('game.player.y');}
 assert.ok(Math.abs(drive(30)-drive(120))<1e-6);
});
test('collision impact and delayed restart',()=>{
 const b=boot();b.run("game.cops=[new Cop(0,0)];update(STEP);render()");
 assert.equal(b.run('game.state'),'busted');assert.ok(b.run('effects.hit>0 && effects.sparks.length<=180'));assert.equal(b.els.get('busted').classList.hidden,true);
 b.run('for(let n=0;n<60;n++)update(STEP);render()');assert.equal(b.els.get('busted').classList.hidden,false);
 b.events.keydown({code:'KeyR'});assert.equal(b.run('game.state'),'playing');assert.equal(b.run('effects.sparks.length'),0);
});
test('reduced effects and focus loss',()=>{
 const b=boot(true);b.run("keys.KeyW=true;game.cops=[new Cop(0,0)];update(STEP);render()");
 assert.equal(b.run('reduced'),true);assert.ok(b.run('effects.sparks.length<=10'));assert.equal(b.run('cam.shake'),0);
 b.events.blur();assert.equal(b.run('keys.KeyW'),false);
});

test('handbrake permits controlled lateral slip without exceeding speed cap',()=>{
 const b=boot();
 const result=b.run("(()=>{function sample(handbrake){const p=new Car(0,0);p.vy=-300;keys.Space=handbrake;keys.KeyD=true;for(let n=0;n<24;n++)p.update(STEP);return {side:Math.abs(p.vx*-Math.sin(p.angle)+p.vy*Math.cos(p.angle)),speed:p.speed};}return [sample(false),sample(true)];})()");
 assert.ok(result[1].side>result[0].side);assert.ok(result[1].speed<=430);
});
test('rain positions wrap and near-miss feedback expires',()=>{
 const b=boot();
 assert.equal(b.run('wrap(-5,100)'),95);
 b.run('effects.near=.85;tickEffects(1);render()');
 assert.equal(b.run('effects.near'),0);
});

test('city geometry matches roof bounds and resolves player wall collisions',()=>{
 const b=boot();
 const out=b.run("(()=>{const b=blockAt(1,0);const p=new Car(b.x-10,b.y+40);p.vx=300;collideCity(p,true);return {x:p.x,edge:b.x,vx:p.vx,wall:effects.wallHit};})()");
 assert.ok(out.x<=out.edge-17);assert.ok(out.vx<0);assert.ok(out.wall>0);
});
test('car inside building resolves to exterior and patrol spawn stays on streets',()=>{
 const b=boot();
 assert.equal(b.run('blockAt(0,0)'),null);
 assert.ok(b.run("(()=>{const z=blockAt(1,0),p=new Car(z.x+48,z.y+48);collideCity(p,true);return nearbyBlocks(p.x,p.y,p.radius).every(a=>!resolveBlock(p,a));})()"));
 assert.ok(b.run("(()=>{for(let n=0;n<80;n++)spawnCop();return game.cops.every(c=>nearbyBlocks(c.x,c.y,c.radius).length===0);})()"));
});
test('police ricochet aligns with wall tangent',()=>{
 const b=boot();
 assert.ok(b.run("(()=>{const z=blockAt(1,0),c=new Cop(z.x-10,z.y+40);c.speed=300;collideCity(c,false);return c.speed===150&&c.x<z.x-17&&Math.abs(Math.cos(c.angle))<1e-6;})()"));
});

test('lens stays within world buffer and maps player position correctly',()=>{
 const b=boot();
 assert.ok(b.run("(()=>{cam.zoom=1.3;for(const [x,y] of [[0,0],[960,540],[430,240]]){const v=lensView(x,y);if(v.sx<0||v.sy<0||v.sx+v.w>W+1e-8||v.sy+v.h>H+1e-8||Math.abs(v.x/v.z+v.sx-x)>1e-8)return false;}return true;})()"));
 const low=boot(true);assert.equal(low.run('cam.zoom=1.3;lensView(300,200).z'),1);
});
test('crash hit-stop slows debris while keeping restart timer and score real',()=>{
 const b=boot();b.run("game.cops=[new Cop(0,0)];update(STEP)");
 const before=b.run('effects.sparks[0].life');
 const score=b.run('game.elapsed');
 b.run('update(STEP);render()');
 assert.equal(b.run('effects.sparks[0].life'),before);
 assert.equal(b.run('game.elapsed'),score);
 b.run('for(let n=0;n<60;n++)update(STEP);render()');
 assert.equal(b.els.get('busted').classList.hidden,false);
 assert.ok(b.run('cam.zoom>1.2 && cam.zoom<=1.3'));
 b.events.keydown({code:'KeyR'});assert.equal(b.run('cam.zoom'),1);
});

test('blocked police route chooses an accessible corner',()=>{
 const b=boot();
 assert.ok(b.run("(()=>{const c=new Cop(270,120),p={x:450,y:120};c.angle=0;const w=policeWaypoint(c,p);return !clearRoute(c.x,c.y,p.x,p.y,c.radius+4)&&!!w&&clearRoute(c.x,c.y,w.x,w.y,c.radius+1);})()"));
 assert.equal(b.run("policeWaypoint(new Cop(0,0),{x:0,y:-400})"),null);
});
test('street props break once, reduce speed, and reset',()=>{
 const b=boot();
 const res=b.run("(()=>{const o=streetObjectAt(1,0),p=new Car(o.x,o.y);p.vx=250;collideStreetObjects(p,true);const n=effects.fragments.length,s=p.speed;collideStreetObjects(p,true);return {n,s,again:effects.fragments.length,broken:brokenStreetObjects.has(o.id)};})()");
 assert.ok(res.broken&&res.n>0&&res.s<250);assert.equal(res.n,res.again);
 b.run('tickFragments(2)');assert.equal(b.run('effects.fragments.length'),0);
 b.run('reset()');assert.equal(b.run('brokenStreetObjects.size'),0);
});
test('slow cars do not destroy props and debris is bounded',()=>{
 const b=boot();
 assert.ok(b.run("(()=>{const o=streetObjectAt(1,0),p=new Car(o.x,o.y);p.vx=40;collideStreetObjects(p,true);if(brokenStreetObjects.size)return false;for(let n=0;n<100;n++)scatterFragments(o,0,300);return effects.fragments.length<=96;})()"));
});

test('nitro boosts speed, consumes charge and tapers speed on release',()=>{
 const b=boot();
 const out=b.run("(()=>{const p=new Car(0,0);keys.KeyW=true;keys.ShiftLeft=true;for(let n=0;n<180;n++)p.update(STEP);const boosted=p.speed,charge=p.nitro;keys.ShiftLeft=false;p.update(STEP);const released=p.speed;for(let n=0;n<480;n++)p.update(STEP);return {boosted,charge,released,final:p.speed,nitro:p.nitro};})()");
 assert.ok(out.boosted>430&&out.boosted<=600);assert.ok(out.charge<65);assert.ok(out.released>430&&out.released<=600);assert.ok(out.final<=430.001);assert.ok(out.nitro>out.charge);
});
test('empty boost locks until released; reverse and braking do not consume nitro',()=>{
 const b=boot();
 assert.ok(b.run("(()=>{const p=new Car(0,0);p.nitro=.01;keys.KeyW=true;keys.ShiftLeft=true;p.update(STEP);p.update(STEP);if(!p.boostLocked||p.boosting)return false;keys.ShiftLeft=false;p.update(STEP);if(p.boostLocked)return false;keys.ShiftLeft=true;keys.KeyS=true;const n=p.nitro;p.update(STEP);return !p.boosting&&p.nitro>=n;})()"));
});
test('boost trails remain bounded and clear on restart',()=>{
 const b=boot();
 b.run('game.player.boosting=true;for(let n=0;n<100;n++)recordBoost(game.player,.03);render()');
 assert.ok(b.run('effects.boostTrails.length<=48'));
 b.run('reset()');assert.equal(b.run('effects.boostTrails.length'),0);
});

test('districts vary building dimensions and retain safe traffic lanes',()=>{
 const b=boot();
 assert.ok(b.run("(()=>{const sizes=new Set();for(let x=-8;x<=8;x++)for(let y=-8;y<=8;y++){const z=blockAt(x,y);if(z){sizes.add(z.w+':'+z.h);if(nearbyBlocks(x*CITY_TILE+24,y*CITY_TILE+120,20).length)return false;}}return sizes.size>=3;})()"));
});
test('traffic follows continuous lanes and is bounded in local queries',()=>{
 const b=boot();
 assert.ok(b.run("(()=>{const a=trafficIn(0,0,500,300,10),z=trafficIn(0,0,500,300,10.1);let n=0;for(const c of a){const d=z.find(v=>v.id===c.id);if(d){n++;if(Math.abs(d.x-c.x-c.vx*.1)>1e-6||Math.abs(d.y-c.y-c.vy*.1)>1e-6)return false;}}return n>5&&a.length<100;})()"));
});
test('intersection signals cycle deterministically with readable amber transitions',()=>{
 const b=boot();
 const phases=b.run("(()=>{const at=t=>{const s=trafficSignal(0,0,t);return s.horizontal+'/'+s.vertical};return [at(0),at(7),at(9),at(21),at(22)];})()");
 assert.deepEqual(Array.from(phases),['green/red','amber/red','red/green','red/amber','green/red']);
 const districtPhases=b.run("(()=>[trafficSignal(0,0,0),trafficSignal(5,0,0),trafficSignal(10,0,0),trafficSignal(15,0,0)].map(s=>s.horizontal+':'+s.vertical).join(','))()");
 assert.notEqual(districtPhases.split(',')[0],districtPhases.split(',')[1]);
});
test('high-speed signal warnings begin farther ahead while ordinary-speed range stays bounded',()=>{
 const b=boot();
 const result=b.run(`(()=>{const p=game.player;p.x=0;p.y=24;p.vx=600;p.vy=0;game.elapsed=0;const fast=updateSignalWarning(p),fastMessage=living.message;living.signalWarning=null;living.message='';living.notice=0;p.vx=100;const ordinary=updateSignalWarning(p);return {fast,fastMessage,ordinary};})()`);
 assert.equal(result.fast,true);
 assert.equal(result.fastMessage,'AMBER SIGNAL · SLOW DOWN');
 assert.equal(result.ordinary,false);
});

test('signal countdowns match phase boundaries across negative and positive junctions',()=>{
 const b=boot();
 const result=b.run("(()=>{const samples=[];for(const [x,y] of [[0,0],[-5,2],[10,-10],[15,15]]){const a=trafficSignal(x,y,0),same=trafficSignal(x,y,22);if(a.cycle!==22||same.horizontal!==a.horizontal||same.vertical!==a.vertical)return false;for(const axis of ['horizontal','vertical'])if(!(a[axis+'Remaining']>0&&a[axis+'Remaining']<=22))return false;samples.push(a.horizontalRemaining+a.verticalRemaining);}return samples.every(Number.isFinite);})()");
 assert.equal(result,true);
 const boundaries=b.run("(()=>{const s=[5.99,6,7.99,8,19.99,20,21.99,22].map(t=>trafficSignal(0,0,t));return s.every(v=>v.horizontalRemaining>=0&&v.verticalRemaining>=0)&&s[0].horizontalRemaining<.02&&s[1].horizontal==='amber'&&s[2].verticalRemaining<.02&&s[2].horizontal==='amber'&&s[3].vertical==='green'&&s[5].vertical==='amber'&&s[6].verticalRemaining<.02;})()");
 assert.equal(boundaries,true);
});
test('traffic collisions separate player, reduce relative impact speed and add heat once',()=>{
 const b=boot();
 assert.ok(b.run("(()=>{const p=new Car(0,0),c={x:24,y:0,vx:0,vy:0,angle:0,radius:14};p.vx=280;trafficContact(p,c);const heat=game.heat;if(Math.hypot(p.x-c.x,p.y-c.y)<31||p.speed>=280||heat!==3)return false;p.x=0;p.vx=280;trafficContact(p,c);return game.heat===heat;})()"));
});
test('nitro supply is collectible once and resets on restart',()=>{
 const b=boot();
 assert.ok(b.run("(()=>{let o;for(let x=-10;x<=10&&!o;x++)for(let y=-10;y<=10&&!o;y++)o=supplyAt(x,y);if(!o)return false;const p=new Car(o.x,o.y);p.nitro=10;updateLiving(p,STEP);const n=p.nitro;updateLiving(p,STEP);return n===45&&p.nitro===45&&living.supplies.has(o.id);})()"));
 b.run('reset()');assert.equal(b.run('living.supplies.size'),0);
});

test('braking overrides throttle and prevents boost consumption',()=>{
 const b=boot();
 const out=b.run("(()=>{function sample(throttle){const p=new Car(0,0);p.vy=-200;keys.KeyW=throttle;keys.KeyS=true;keys.ShiftLeft=true;p.update(STEP);return {speed:p.speed,nitro:p.nitro,boosting:p.boosting};}return {braking:sample(false),both:sample(true)};})()");
 assert.equal(out.both.speed,out.braking.speed);
 assert.equal(out.both.nitro,out.braking.nitro);
 assert.equal(out.both.boosting,false);
});


test('hiding the tab releases held driving inputs',()=>{
 const b=boot();
 b.run("keys.KeyW=true;keys.Space=true;document.hidden=true");
 b.documentEvents.visibilitychange();
 assert.equal(b.run('keys.KeyW'),false);
 assert.equal(b.run('keys.Space'),false);
});

test('background tabs do not advance the game simulation',()=>{
 const b=boot();
 b.run("game.cops=[];game.spawnTimer=999;keys.KeyW=true;document.hidden=true");
 const before=b.run("({x:game.player.x,y:game.player.y,elapsed:game.elapsed})");
 b.run("loop(1000)");
 const after=b.run("({x:game.player.x,y:game.player.y,elapsed:game.elapsed})");
 assert.equal(after.x,before.x);
 assert.equal(after.y,before.y);
 assert.equal(after.elapsed,before.elapsed);
});

test('touch controls press, release and cancel held movement keys',()=>{
 const b=boot(),up=b.touchButtons.get('KeyW');
 up.listeners.pointerdown({preventDefault(){},pointerId:1});
 assert.equal(b.run('keys.KeyW'),true);
 up.listeners.pointerup();
 assert.equal(b.run('keys.KeyW'),false);
 const drift=b.touchButtons.get('Space');
 drift.listeners.pointerdown({preventDefault(){},pointerId:2});
 assert.equal(b.run('keys.Space'),true);
 drift.listeners.pointercancel();
 assert.equal(b.run('keys.Space'),false);
});

test('touch action labels explain how drift and nitro controls work',()=>{
 const html=fs.readFileSync('index.html','utf8');
 assert.match(html,/data-key="Space" aria-label="Hold for handbrake drift"/);
 assert.match(html,/data-key="ShiftLeft" aria-label="Hold nitro while accelerating"/);
});

test('touch controls expose a visible keyboard and switch focus indicator',()=>{
 const css=fs.readFileSync('style.css','utf8');
 assert.match(css,/#touch-controls button:focus-visible\s*\{[^}]*outline:\s*2px solid #fff/s);
});

test('touch restart button waits for the crash animation, then resets the run',()=>{
 const b=boot(),button=b.els.get('restart');
 b.run("game.cops=[new Cop(0,0)];update(STEP)");
 assert.equal(b.run('game.state'),'busted');
 button.listeners.click();
 assert.equal(b.run('game.state'),'busted');
 b.run('for(let n=0;n<60;n++)update(STEP)');
 button.listeners.click();
 assert.equal(b.run('game.state'),'playing');
 assert.equal(b.run('game.bustedTime'),0);
});

test('intersection signal phases remain deterministic across negative world coordinates',()=>{
 const b=boot();
 const states=b.run("(()=>{const points=[[-1,-1],[-5,2],[3,-8],[-11,-6]],times=[0,7,9,21,22,47.5];return points.flatMap(([x,y])=>times.map(t=>{const a=trafficSignal(x,y,t),z=trafficSignal(x,y,t);return a.horizontal===z.horizontal&&a.vertical===z.vertical&&['red','amber','green'].includes(a.horizontal)&&['red','amber','green'].includes(a.vertical)&&a.horizontal!==a.vertical;}));})()");
 assert.ok(Array.from(states).every(Boolean));
});

test('all four districts keep deterministic complementary signal cycles',()=>{
 const b=boot();
 const result=b.run("(()=>{const points=[[0,0],[5,0],[10,0],[15,0],[-5,-5],[-10,0]],times=Array.from({length:64},(_,i)=>i*.5);return points.map(([x,y])=>{const states=times.map(t=>trafficSignal(x,y,t));return {signature:states.map(s=>s.horizontal+'/'+s.vertical).join(','),valid:states.every(s=>['red','amber','green'].includes(s.horizontal)&&['red','amber','green'].includes(s.vertical)&&(s.horizontal==='red')!==(s.vertical==='red'))};});})()");
 assert.ok(Array.from(result).every(item=>item.valid));
 const districtSignatures=Array.from(result).slice(0,4).map(item=>item.signature);
 assert.equal(new Set(districtSignatures).size,4);
});


test('district traffic signals switch states at exact phase boundaries',()=>{
 const b=boot();
 const results=b.run("(()=>{return [[0,0],[5,0],[10,0],[15,0]].map(([x,y],district)=>{const h=6+district,v=12-district,cycle=22,offset=((x*7+y*11)%cycle+cycle)%cycle,at=p=>trafficSignal(x,y,p-offset+cycle*3);return [at(0),at(h),at(h+2),at(h+2+v),at(cycle)].map(s=>s.horizontal+'/'+s.vertical);});})()");
 const expected=Array.from({length:4},(_,district)=>['green/red','amber/red','red/green','red/amber','green/red']);
 assert.deepEqual(Array.from(results).map(row=>Array.from(row)),expected);
});

test('endless traffic queries stay bounded across distant coordinates and long runs',()=>{
 const b=boot();
 const result=b.run("(()=>{let largest=0;for(let n=0;n<500;n++){const x=(n-250)*CITY_TILE*3,y=((n*37)%501-250)*CITY_TILE*2,time=n*13.7,cars=trafficIn(x,y,550,350,time),ids=new Set(cars.map(car=>car.id));largest=Math.max(largest,cars.length);if(cars.length>=100||ids.size!==cars.length||cars.some(car=>!Number.isFinite(car.x)||!Number.isFinite(car.y)))return false;}return largest;})()");
 assert.ok(Number.isInteger(result)&&result>0&&result<100);
});

test('HUD exposes meaningful accessible labels and updates its meters',()=>{
 const html=fs.readFileSync('index.html','utf8');
 assert.match(html,/<canvas id="game" role="img"[^>]*aria-label=/);
 assert.match(html,/aria-describedby="game-instructions"/);
 assert.match(html,/id="game-instructions" class="sr-only"/);
 assert.match(html,/id="heatMeter" role="meter" aria-label="Pursuit heat"/);
 assert.match(html,/id="nitroMeter" role="progressbar" aria-label="Nitro charge"/);
 assert.match(html,/id="busted" class="hidden" role="alert"/);
 const b=boot();
 b.run("game.heat=12.5;game.player.nitro=37.4;render()");
 assert.equal(b.els.get('heatMeter').attributes['aria-valuenow'],'25');
 assert.equal(b.els.get('nitroMeter').attributes['aria-valuenow'],'37');
});

test('running a red light adds one heat penalty per intersection entry',()=>{
 const b=boot();
 const result=b.run("(()=>{const p=game.player;p.x=250;p.y=24;p.vx=180;p.vy=0;game.heat=0;const first=applyTrafficSignalPenalty(p,195,24,2),heat=game.heat,second=applyTrafficSignalPenalty(p,195,24,2);return {first,second,heat,message:living.message};})()");
 assert.equal(result.first,true);
 assert.equal(result.second,false);
 assert.equal(result.heat,2);
 assert.match(result.message,/RED LIGHT/);
});
test('green signal crossings do not add heat',()=>{
 const b=boot();
 const result=b.run("(()=>{const p=game.player;p.x=250;p.y=24;p.vx=180;p.vy=0;game.heat=0;return {penalty:applyTrafficSignalPenalty(p,195,24,16),heat:game.heat};})()");
 assert.equal(result.penalty,false);
 assert.equal(result.heat,0);
});


test('approaching a red signal gives one readable warning before the junction',()=>{
 const b=boot();
 const result=b.run("(()=>{const p=game.player;p.x=175;p.y=24;p.vx=100;p.vy=0;game.elapsed=2;const first=updateSignalWarning(p),notice=living.notice,message=living.message;living.notice=0;const second=updateSignalWarning(p);return {first,second,notice,message,repeatNotice:living.notice};})()");
 assert.equal(result.first,true);
 assert.equal(result.second,false);
 assert.equal(result.notice,1.2);
 assert.equal(result.message,'RED SIGNAL AHEAD');
 assert.equal(result.repeatNotice,1.2);
});
test('signal warnings ignore off-lane and distant approaches',()=>{
 const b=boot();
 const result=b.run("(()=>{const p=game.player;p.x=100;p.y=90;p.vx=100;p.vy=0;game.elapsed=2;const offLane=updateSignalWarning(p);p.x=100;p.y=24;const distant=updateSignalWarning(p);return {offLane,distant,message:living.message};})()");
 assert.equal(result.offLane,false);
 assert.equal(result.distant,false);
 assert.equal(result.message,'');
});


test('personal best survival time persists and is only replaced by a longer run',()=>{
 const b=boot();
 b.run('game.elapsed=12.34;recordBestTime()');
 assert.equal(b.run('game.bestTime'),12.3);
 assert.equal(b.storage.get('zoltad.best-survival-time'),'12.3');
 b.run('game.elapsed=8;recordBestTime();reset()');
 assert.equal(b.run('game.bestTime'),12.3);
 b.run('game.elapsed=20.05;recordBestTime();render()');
 assert.equal(b.storage.get('zoltad.best-survival-time'),'20.1');
 assert.equal(b.els.get('best-time').textContent,'20.1');
 assert.equal(b.els.get('run-time').textContent,'20.1');
});

test('keyboard and touch releases do not cancel each other',()=>{
 const b=boot(),up=b.touchButtons.get('KeyW');
 b.events.keydown({code:'KeyW'});
 up.listeners.pointerdown({preventDefault(){},pointerId:1});
 up.listeners.pointerup({pointerId:1});
 assert.equal(b.run('keys.KeyW'),true);
 up.listeners.pointerdown({preventDefault(){},pointerId:2});
 b.events.keyup({code:'KeyW'});
 assert.equal(b.run('keys.KeyW'),true);
 up.listeners.pointercancel({pointerId:2});
 assert.equal(b.run('keys.KeyW'),false);
});
test('multiple fingers on one control and focus loss release correctly',()=>{
 const b=boot(),up=b.touchButtons.get('KeyW');
 for(const pointerId of [1,2])up.listeners.pointerdown({preventDefault(){},pointerId});
 up.listeners.lostpointercapture({pointerId:1});
 assert.equal(b.run('keys.KeyW'),true);
 b.events.blur();
 assert.equal(b.run('keys.KeyW'),false);
 up.listeners.pointerdown({preventDefault(){},pointerId:3});
 up.listeners.pointerup({pointerId:2});
 assert.equal(b.run('keys.KeyW'),true);
 up.listeners.pointerup({pointerId:3});
 assert.equal(b.run('keys.KeyW'),false);
});


test('red signal warning returns after leaving and approaching the same junction',()=>{
 const b=boot();
 const result=b.run("(()=>{const p=game.player;p.x=175;p.y=24;p.vx=100;p.vy=0;game.elapsed=2;const first=updateSignalWarning(p);p.x=100;const distant=updateSignalWarning(p);p.x=175;const revisit=updateSignalWarning(p);p.x=305;p.vx=-100;const opposite=updateSignalWarning(p);return {first,distant,revisit,opposite};})()");
 assert.equal(result.first,true);
 assert.equal(result.distant,false);
 assert.equal(result.revisit,true);
 assert.equal(result.opposite,true);
});


test('fast approaches receive earlier red signal warnings',()=>{
 const b=boot();
 const result=b.run("(()=>{const p=game.player;p.x=130;p.y=24;p.vx=100;p.vy=0;game.elapsed=2;const slow=updateSignalWarning(p);p.vx=300;const fast=updateSignalWarning(p);return {slow,fast};})()");
 assert.equal(result.slow,false);
 assert.equal(result.fast,true);
});


test('amber approach warns once and red transition refreshes warning',()=>{
 const b=boot();
 const result=b.run("(()=>{const p=game.player;p.x=175;p.y=24;p.vx=100;p.vy=0;game.elapsed=21;const amber=updateSignalWarning(p),message=living.message,repeat=updateSignalWarning(p);game.elapsed=2;const red=updateSignalWarning(p);return {amber,message,repeat,red,redMessage:living.message};})()");
 assert.equal(result.amber,true);
 assert.match(result.message,/AMBER/);
 assert.equal(result.repeat,false);
 assert.equal(result.red,true);
 assert.equal(result.redMessage,'RED SIGNAL AHEAD');
});


test('green signal clears stale warning but preserves unrelated notices',()=>{
 const b=boot();
 const result=b.run("(()=>{const p=game.player;p.x=175;p.y=24;p.vx=100;p.vy=0;game.elapsed=2;updateSignalWarning(p);game.elapsed=16;updateSignalWarning(p);const cleared=living.notice,clearedMessage=living.message;living.message='TRAFFIC IMPACT';living.notice=1;updateSignalWarning(p);return {cleared,clearedMessage,impact:living.notice,impactMessage:living.message};})()");
 assert.equal(result.cleared,0);
 assert.equal(result.clearedMessage,'');
 assert.equal(result.impact,1);
 assert.equal(result.impactMessage,'TRAFFIC IMPACT');
});


test('sustained signal warning does not overwrite a traffic impact notice',()=>{
 const b=boot();
 const result=b.run("(()=>{const p=game.player;p.x=175;p.y=24;p.vx=100;p.vy=0;game.elapsed=2;updateSignalWarning(p);living.message='TRAFFIC IMPACT';living.notice=.5;const repeat=updateSignalWarning(p);return {repeat,message:living.message,notice:living.notice};})()");
 assert.equal(result.repeat,false);
 assert.equal(result.message,'TRAFFIC IMPACT');
 assert.equal(result.notice,.5);
});

 test('signal warning resumes after traffic impact notice expires',()=>{
 const b=boot();
 const result=b.run("(()=>{const p=game.player;p.x=175;p.y=24;p.vx=100;p.vy=0;game.elapsed=2;updateSignalWarning(p);living.message='TRAFFIC IMPACT';living.notice=0;const repeat=updateSignalWarning(p);return {repeat,message:living.message,notice:living.notice};})()");
 assert.equal(result.repeat,false);
 assert.equal(result.message,'RED SIGNAL AHEAD');
 assert.equal(result.notice,1.2);
});

test('new signal approaches preserve active impact notices and resume afterward',()=>{
 const b=boot();
 const result=b.run("(()=>{const p=game.player;p.x=175;p.y=24;p.vx=100;p.vy=0;game.elapsed=2;living.message='TRAFFIC IMPACT';living.notice=.5;const first=updateSignalWarning(p),message=living.message,notice=living.notice;living.notice=0;const repeat=updateSignalWarning(p);return {first,message,notice,repeat,resumed:living.message};})()");
 assert.equal(result.first,true);
 assert.equal(result.message,'TRAFFIC IMPACT');
 assert.equal(result.notice,.5);
 assert.equal(result.repeat,false);
 assert.equal(result.resumed,'RED SIGNAL AHEAD');
});


test('civilian lane spacing prevents same-lane overlaps across districts and long elapsed times',()=>{
 const b=boot();
 const result=b.run(`(()=>{
  let pairs=0;
  for(const time of [0,21.999,22,3600,86400]){
   for(const center of [-12,-5,0,5,12]){
    const lanes=new Map();
    for(const car of trafficIn(center*CITY_TILE,center*CITY_TILE,900,900,time)){
     const lane=car.id.split(':').slice(0,2).join(':');
     if(!lanes.has(lane))lanes.set(lane,[]);
     lanes.get(lane).push(car);
    }
    for(const cars of lanes.values()){
     const vertical=cars[0].id.startsWith('v');
     const along=c=>vertical?c.y:c.x;
     cars.sort((a,b)=>along(a)-along(b));
     for(let i=1;i<cars.length;i++){
      const a=cars[i-1],z=cars[i];
      if(along(z)-along(a)<a.radius+z.radius)return -1;
      pairs++;
     }
    }
   }
  }
  return pairs;
 })()`);
 assert.ok(result>100,'expected many non-overlapping same-lane vehicle pairs');
});


test('overlapping traffic windows agree on vehicle identity and position across district boundaries',()=>{
 const b=boot();
 assert.ok(b.run(`(()=>{let shared=0;
 for(const ix of [-8,-3,2,7])for(const time of [0,21.99,22,3600]){
   const x=ix*CITY_TILE,y=-3*CITY_TILE;
   const a=trafficIn(x-40,y,400,300,time),z=trafficIn(x+40,y,400,300,time);
   const byId=new Map(z.map(c=>[c.id,c]));
   for(const c of a){const d=byId.get(c.id);if(!d)continue;shared++;
     if(c.x!==d.x||c.y!==d.y||c.vx!==d.vx||c.vy!==d.vy||c.radius!==d.radius||c.kind!==d.kind)return false;
   }
 }return shared>100;})()`));
});

test('red light penalties reset after exiting a junction in every travel direction',()=>{
 const b=boot();
 const result=b.run(`(()=>{const p=game.player;const results=[];
 for(const axis of ['horizontal','vertical'])for(const dir of [-1,1]){
   const ix=-2,iy=-3,x=ix*CITY_TILE,y=iy*CITY_TILE;
   const time=Array.from({length:22},(_,i)=>i).find(t=>trafficSignal(ix,iy,t)[axis]==='red');
   const horizontal=axis==='horizontal';
   p.vx=horizontal?dir*180:0;p.vy=horizontal?0:dir*180;
   const fromX=x-(horizontal?dir*60:0),fromY=y-(horizontal?0:dir*60);
   p.x=fromX;p.y=fromY;applyTrafficSignalPenalty(p,fromX,fromY,time);
   game.heat=0;p.x=x;p.y=y;
   const first=applyTrafficSignalPenalty(p,fromX,fromY,time);
   const duplicate=applyTrafficSignalPenalty(p,x,y,time);
   p.x=fromX;p.y=fromY;applyTrafficSignalPenalty(p,x,y,time);
   p.x=x;p.y=y;
   const revisit=applyTrafficSignalPenalty(p,fromX,fromY,time);
   results.push(first&&!duplicate&&revisit&&game.heat===4);
 }return results;})()`);
 assert.deepEqual(Array.from(result),[true,true,true,true]);
});

test('junction penalty uses entry edge even when steering changes velocity axis',()=>{
 const b=boot();
 const result=b.run(`(()=>{const p=game.player;
 p.x=0;p.y=24;p.vx=10;p.vy=180;game.heat=0;
 const green=applyTrafficSignalPenalty(p,-60,24,0);
 p.signalJunction=null;
 const red=applyTrafficSignalPenalty(p,-60,24,9);
 p.signalJunction=null;p.x=24;p.y=0;p.vx=180;p.vy=10;
 const verticalRed=applyTrafficSignalPenalty(p,24,-60,0);
 return [green,red,verticalRed,game.heat];})()`);
 assert.deepEqual(Array.from(result),[false,true,true,4]);
});


test('district challenges are deterministic, distinct and reset between runs',()=>{
 const b=boot();
 const defs=b.run("DISTRICT_CHALLENGES.map(c=>c.id+':'+c.metric+':'+c.goal).join(',')");
 assert.equal(defs,'neon-drift:drift:2,iron-boost:boost:2,market-speed:speed:3,glass-survival:survive:12');
 assert.ok(b.run("(()=>{const a=challengeForDistrict('NEON CORE'),z=challengeForDistrict('NEON CORE');return a.id===z.id&&a!==z;})()"));
 b.run("game.player.drifting=true;for(let n=0;n<240;n++)updateDistrictChallenge(game.player,STEP)");
 assert.equal(b.run("districtChallenge.complete"),true);
 assert.ok(b.run("districtChallenge.earned.has('NEON CORE')"));
 b.run('reset()');
 assert.equal(b.run('districtChallenge.progress'),0);
 assert.equal(b.run('districtChallenge.complete'),false);
 assert.equal(b.run('districtChallenge.earned.size'),0);
});

test('district challenge progress survives leaving and re-entering before completion',()=>{
 const b=boot();
 b.run("game.player.drifting=true;updateDistrictChallenge(game.player,1)");
 assert.equal(b.run("districtChallenge.progress"),1);
 b.run("game.player.x=5*CITY_TILE;game.player.drifting=false;updateDistrictChallenge(game.player,.1)");
 assert.equal(b.run("districtChallenge.progress"),0);
 b.run("game.player.x=0;game.player.drifting=true;updateDistrictChallenge(game.player,1)");
 assert.equal(b.run("districtChallenge.progress"),2);
 assert.equal(b.run("districtChallenge.complete"),true);
 assert.ok(b.run("districtChallenge.earned.has('NEON CORE')"));
 b.run("game.player.x=5*CITY_TILE;updateDistrictChallenge(game.player,.1);game.player.x=0;updateDistrictChallenge(game.player,.1)");
 assert.equal(b.run("districtChallenge.progress"),2);
 assert.equal(b.run("districtChallenge.complete"),true);
});
test('district challenge rewards once per district and re-entry cannot farm nitro',()=>{
 const b=boot();
 b.run("game.player.drifting=true;for(let n=0;n<240;n++)updateDistrictChallenge(game.player,STEP)");
 const after=b.run('game.player.nitro');
 b.run("game.player.x=5*CITY_TILE;game.player.drifting=false;updateDistrictChallenge(game.player,STEP)");
 b.run("game.player.x=0;game.player.drifting=true;for(let n=0;n<300;n++)updateDistrictChallenge(game.player,STEP)");
 assert.equal(b.run('game.player.nitro'),after);
 assert.equal(b.run("districtChallenge.earned.has('NEON CORE')"),true);
});

test('district challenge progress uses existing driving actions and remains optional',()=>{
 const b=boot();
 b.run("game.player.x=5*CITY_TILE;game.player.boosting=true;for(let n=0;n<240;n++)updateDistrictChallenge(game.player,STEP)");
 assert.equal(b.run('districtChallenge.complete'),true);
 b.run("game.player.x=10*CITY_TILE;game.player.vx=300;game.player.vy=0;game.player.boosting=false;for(let n=0;n<360;n++)updateDistrictChallenge(game.player,STEP)");
 assert.equal(b.run('districtChallenge.complete'),true);
 assert.equal(b.run("game.state"),'playing');
});

test('glass heights survival challenge completes safely in reduced-effects mode',()=>{
 const b=boot(true);
 b.run("game.player.x=15*CITY_TILE;for(let n=0;n<1440;n++)updateDistrictChallenge(game.player,STEP);drawDistrictChallenge({save(){},restore(){},fillText(){},fillRect(){}})");
 assert.equal(b.run("districtChallenge.district"),'GLASS HEIGHTS');
 assert.equal(b.run("districtChallenge.complete"),true);
 assert.equal(b.run("districtChallenge.progress"),12);
 assert.equal(b.run("game.player.nitro"),85);
 assert.equal(b.run("reduced"),true);
});


test('district traffic signal phases remain deterministic across negative world coordinates',()=>{
 const b=boot();
 const result=b.run(`(()=>[[-20,0],[-15,0],[-10,0],[-5,0]].map(([x,y])=>{
   const district=DISTRICTS.indexOf(districtAt(x,y)),horizontalGreen=6+district,verticalGreen=12-district,cycle=22;
   const offset=((x*7+y*11)%cycle+cycle)%cycle;
   const at=t=>{const s=trafficSignal(x,y,t-offset+cycle*3);return s.horizontal+'/'+s.vertical;};
   return {district,phases:[at(0),at(horizontalGreen),at(horizontalGreen+2),at(horizontalGreen+2+verticalGreen),at(cycle)]};
 }))()`);
 assert.deepEqual(Array.from(result).map(item=>item.district),[0,1,2,3]);
 const expected=['green/red','amber/red','red/green','red/amber','green/red'];
 for(const item of result)assert.deepEqual(Array.from(item.phases),expected);
});

test('negative-coordinate red-light entry applies one heat penalty without repeating',()=>{
 const b=boot();
 const result=b.run(`(()=>{const ix=-5,iy=0,x=ix*CITY_TILE,y=iy*CITY_TILE;
   const redTime=Array.from({length:22},(_,t)=>t).find(t=>trafficSignal(ix,iy,t).horizontal==='red');
   const p=game.player;p.x=x+10;p.y=y+24;p.vx=180;p.vy=0;game.heat=0;
   const first=applyTrafficSignalPenalty(p,x-45,y+24,redTime);
   const heat=game.heat,second=applyTrafficSignalPenalty(p,x-45,y+24,redTime);
   return {redTime,first,second,heat,message:living.message};
 })()`);
 assert.ok(Number.isInteger(result.redTime));
 assert.equal(result.first,true);
 assert.equal(result.second,false);
 assert.equal(result.heat,2);
 assert.match(result.message,/RED LIGHT/);
});

test('civilian traffic deflects and slows police without ending the run',()=>{
 const b=boot();
 const result=b.run(`(()=>{
  const cop=new Cop(0,0),car={x:24,y:0,vx:0,vy:0,angle:0,radius:14};
  cop.angle=0;cop.speed=300;
  const touched=trafficContactCop(cop,car);
  return {touched,distance:Math.hypot(cop.x-car.x,cop.y-car.y),speed:cop.speed,angle:cop.angle,state:game.state};
 })()`);
 assert.equal(result.touched,true);
 assert.ok(result.distance>=31,'police and civilian must not overlap');
 assert.ok(result.speed<300&&result.speed<=355);
 assert.equal(result.state,'playing');
});
test('police traffic contact leaves separated cars unchanged and preserves speed cap',()=>{
 const b=boot();
 assert.ok(b.run(`(()=>{
  const cop=new Cop(0,0),car={x:80,y:0,vx:0,vy:0,angle:0,radius:14};
  cop.speed=355;const before={x:car.x,y:car.y};
  const touched=trafficContactCop(cop,car);
  return !touched&&cop.speed===355&&car.x===before.x&&car.y===before.y;
 })()`));
});


test('vertical red-light entries apply one penalty in both directions at negative junctions',()=>{
 const b=boot();
 const result=b.run(`(()=>{
  const ix=-5,iy=0,x=ix*CITY_TILE,y=iy*CITY_TILE;
  const redTime=Array.from({length:88},(_,n)=>n*.25).find(t=>trafficSignal(ix,iy,t).vertical==='red');
  const greenTime=Array.from({length:88},(_,n)=>n*.25).find(t=>trafficSignal(ix,iy,t).vertical==='green');
  const p=game.player;
  p.x=x+24;p.y=y+10;p.vx=0;p.vy=180;game.heat=0;
  const northToSouth=applyTrafficSignalPenalty(p,x+24,y-45,redTime);
  const firstHeat=game.heat;
  const repeat=applyTrafficSignalPenalty(p,x+24,y-45,redTime);
  // Leave the junction before reversing so the per-crossing guard can reset.
  p.y=y+50;
  applyTrafficSignalPenalty(p,x+24,y+50,redTime);
  p.y=y-10;p.vy=-180;
  const southToNorth=applyTrafficSignalPenalty(p,x+24,y+45,redTime);
  const reverseHeat=game.heat;
  p.y=y+10;p.vy=180;game.heat=0;
  const green=applyTrafficSignalPenalty(p,x+24,y-45,greenTime);
  return {redTime,greenTime,northToSouth,repeat,southToNorth,firstHeat,reverseHeat,green,greenHeat:game.heat};
 })()`);
 assert.ok(Number.isFinite(result.redTime)&&Number.isFinite(result.greenTime));
 assert.equal(result.northToSouth,true);
 assert.equal(result.repeat,false);
 assert.equal(result.southToNorth,true);
 assert.equal(result.firstHeat,2);
 assert.equal(result.reverseHeat,4);
 assert.equal(result.green,false);
 assert.equal(result.greenHeat,0);
});


test('leaving and re-entering the same red junction counts a new crossing',()=>{
 const b=boot();
 const result=b.run(`(()=>{
  const p=game.player;p.x=250;p.y=24;p.vx=180;p.vy=0;game.heat=0;
  const first=applyTrafficSignalPenalty(p,195,24,2),firstHeat=game.heat;
  p.x=300;applyTrafficSignalPenalty(p,250,24,2);
  p.x=250;
  const reentry=applyTrafficSignalPenalty(p,195,24,2);
  return {first,firstHeat,reentry,finalHeat:game.heat};
 })()`);
 assert.equal(result.first,true);
 assert.equal(result.firstHeat,2);
 assert.equal(result.reentry,true);
 assert.equal(result.finalHeat,4);
});

test('traffic spatial queries stay bounded and deterministic at world edges',()=>{
 const b=boot();
 const result=b.run(`(()=>{
  const first=trafficIn(-CITY_TILE*40,CITY_TILE*35,1e7,1e7,18.25);
  const second=trafficIn(-CITY_TILE*40,CITY_TILE*35,1e7,1e7,18.25);
  return {
   count:first.length,
   stable:first.length===second.length&&first.every((car,index)=>{
    const other=second[index];
    return car.id===other.id&&car.x===other.x&&car.y===other.y;
   }),
   bounded:first.every(car=>Math.abs(car.x+CITY_TILE*40)<=CITY_TILE*3+30&&Math.abs(car.y-CITY_TILE*35)<=CITY_TILE*3+30)
  };
 })()`);
 assert.ok(result.count>0&&result.count<=200,'active traffic stays within a bounded entity budget');
 assert.equal(result.stable,true);
 assert.equal(result.bounded,true);
});


test('district traffic signals preserve exclusive right of way across phase boundaries',()=>{
 const b=boot();
 const valid=b.run(`(()=> {
  const points=[[-17,-12],[-12,8],[-7,-3],[-2,2],[3,-4],[8,11],[13,-9],[18,14]];
  for(const [ix,iy] of points){
   const cycle=22;
   for(let step=0;step<=cycle*8;step++){
    const time=step/8;
    const signal=trafficSignal(ix,iy,time);
    const repeated=trafficSignal(ix,iy,time+cycle);
    const horizontalActive=signal.horizontal!=='red';
    const verticalActive=signal.vertical!=='red';
    if(horizontalActive===verticalActive)return false;
    if(!['red','amber','green'].includes(signal.horizontal)||!['red','amber','green'].includes(signal.vertical))return false;
    if(signal.horizontalRemaining<0||signal.verticalRemaining<0)return false;
    if(signal.horizontal!==repeated.horizontal||signal.vertical!==repeated.vertical)return false;
    if(Math.abs(signal.horizontalRemaining-repeated.horizontalRemaining)>1e-7)return false;
    if(Math.abs(signal.verticalRemaining-repeated.verticalRemaining)>1e-7)return false;
    const active=horizontalActive?'horizontal':'vertical';
    const phase=signal[active];
    const after=trafficSignal(ix,iy,time+signal[active+'Remaining']+1e-5)[active];
    const next=phase==='green'?'amber':'red';
    if(after!==next)return false;
   }
  }
  return true;
 })()`);
 assert.equal(valid,true,'all districts and signed coordinates keep one axis stopped and transition deterministically');
});


test('district close-call challenges count once per near miss, reward once, and reset per run',()=>{
 const b=boot();
 const result=b.run(`(()=>{const names=['NEON CORE','IRON YARDS','NIGHT MARKET','GLASS HEIGHTS'],found={};
  for(let x=-20;x<=20;x++)for(let y=-20;y<=20;y++){const name=districtOf(x*CITY_TILE,y*CITY_TILE).name;if(names.includes(name)&&!found[name])found[name]=[x*CITY_TILE,y*CITY_TILE];}
  if(names.some(name=>!found[name]))return {found:false};
  const out={};
  for(const name of names){const [x,y]=found[name];game.player.x=x;game.player.y=y;game.player.nitro=50;const first=recordDistrictCloseCall();const afterFirst=game.player.nitro;const second=recordDistrictCloseCall();const afterSecond=game.player.nitro;const third=recordDistrictCloseCall();out[name]={first,second,third,afterFirst,afterSecond,afterThird:game.player.nitro};}
  return {found:true,out};
 })()`);
 assert.equal(result.found,true);
 for(const value of Object.values(result.out)){assert.equal(value.first,1);assert.equal(value.second,2);assert.equal(value.third,2);assert.equal(value.afterSecond,60);assert.equal(value.afterThird,60);}
 b.run('reset()');
 assert.equal(b.run('districtChallenge.closeCallsByDistrict.size'),0);
 assert.equal(b.run('districtChallenge.closeCallEarned.size'),0);
});


test('signal heads show high-contrast phase glyphs and readable countdowns',()=>{
 const b=boot();
 const calls=b.run(`(()=>{const calls=[];const g={fillStyle:'',font:'',textAlign:'',fillRect(){},fillText(value,x,y){calls.push({value:String(value),font:this.font,color:this.fillStyle});}};for(const state of ['red','amber','green'])drawSignalHead(g,0,0,state,3);return calls;})()`);
 const entries=Array.from(calls);
 assert.deepEqual(entries.map(entry=>entry.value),['X','3','!','3','>','3']);
 assert.ok(entries.every(entry=>entry.font==='bold 8px monospace'&&entry.color==='#f3f7ff'));
});

test('patrol spawns avoid civilian traffic, buildings, the player, and other patrols',()=>{
 const b=boot();
 // Remove the boot-time patrol: it was spawned at t=0 and is not a new spawn at this sampled time.
 b.run('game.cops=[];game.elapsed=13.75');
 const clear=b.run('(()=>{const initial=game.cops.length;for(let n=0;n<12;n++)spawnCop();return game.cops.length>=initial&&game.cops.length<=initial+12&&game.cops.every((cop,index)=>{const buildingClear=nearbyBlocks(cop.x,cop.y,cop.radius).length===0;const playerClear=Math.hypot(cop.x-game.player.x,cop.y-game.player.y)>=Math.max(W,H)*.52;const trafficClear=!trafficIn(cop.x,cop.y,45,45,game.elapsed).some(car=>Math.hypot(cop.x-car.x,cop.y-car.y)<cop.radius+car.radius+5);const patrolClear=game.cops.slice(0,index).every(other=>Math.hypot(cop.x-other.x,cop.y-other.y)>=cop.radius+other.radius+10);return buildingClear&&playerClear&&trafficClear&&patrolClear;});})()');
 assert.equal(clear,true,'every spawned patrol must have safe separation from buildings, player, traffic and earlier patrols');
});

test('invalid player coordinates cannot switch or progress district challenges',()=>{
 const b=boot();
 b.run("game.player.drifting=true;updateDistrictChallenge(game.player,1)");
 const before=b.run("JSON.stringify({district:districtChallenge.district,progress:districtChallenge.progress,complete:districtChallenge.complete,earned:districtChallenge.earned.size})");
 for(const coordinate of ["NaN","Infinity","-Infinity"]){
  b.run(`game.player.x=${coordinate};updateDistrictChallenge(game.player,1);recordDistrictCloseCall();`);
  assert.equal(b.run("JSON.stringify({district:districtChallenge.district,progress:districtChallenge.progress,complete:districtChallenge.complete,earned:districtChallenge.earned.size})"),before);
  assert.equal(b.run("districtChallenge.closeCallsByDistrict.size"),0);
 }
 b.run("game.player.x=0;updateDistrictChallenge(game.player,1)");
 assert.equal(b.run("districtChallenge.progress"),2);
});

test('invalid player coordinates cannot earn district close-call rewards',()=>{
 const b=boot();
 b.run("game.player.nitro=40;game.player.x=NaN");
 assert.equal(b.run("recordDistrictCloseCall()"),false);
 assert.equal(b.run("game.player.nitro"),40);
 assert.equal(b.run("districtChallenge.closeCallsByDistrict.size"),0);
});


test('invalid vertical and paired coordinates cannot advance or reward district challenges',()=>{
 const b=boot();
 b.run("game.player.drifting=true;game.player.nitro=40;updateDistrictChallenge(game.player,1)");
 const snapshot=()=>b.run("JSON.stringify({district:districtChallenge.district,progress:districtChallenge.progress,complete:districtChallenge.complete,earned:districtChallenge.earned.size,closeCalls:districtChallenge.closeCallsByDistrict.size,nitro:game.player.nitro})");
 const before=snapshot();
 for(const coordinates of [
  "game.player.y=NaN",
  "game.player.y=Infinity",
  "game.player.y=-Infinity",
  "game.player.x=Infinity;game.player.y=NaN"
 ]){
  b.run(coordinates+";updateDistrictChallenge(game.player,1);recordDistrictCloseCall()");
  assert.equal(snapshot(),before,coordinates+" must leave challenge and reward state unchanged");
 }
 b.run("game.player.x=0;game.player.y=0;updateDistrictChallenge(game.player,1)");
 assert.equal(b.run("districtChallenge.progress"),2);
});

test('district challenge progress is consistent across frame-delta partitions',()=>{
 const b=boot();
 const result=b.run(`(()=>{
  const cases=[
   ['NEON CORE',0,0,'drift'],
   ['IRON YARDS',5,0,'boost'],
   ['NIGHT MARKET',10,0,'speed'],
   ['GLASS HEIGHTS',15,0,'survive']
  ];
  const partitions=[[120,1/120],[60,1/60],[10,.1]];
  const snapshots={};
  for(const [name,x,y,metric] of cases){
   snapshots[name]=[];
   for(const [steps,delta] of partitions){
    resetDistrictChallenge();
    game.state='playing';
    const player=game.player;
    player.x=x*CITY_TILE;player.y=y*CITY_TILE;
    player.drifting=metric==='drift';
    player.boosting=metric==='boost';
    player.vx=metric==='speed'?300:0;
    for(let n=0;n<steps;n++)updateDistrictChallenge(player,delta);
    snapshots[name].push({progress:districtChallenge.progress,complete:districtChallenge.complete});
   }
  }
  return snapshots;
 })()`);
 for(const [district,samples] of Object.entries(result)){
  assert.equal(samples.length,3,district);
  for(const sample of samples){
   assert.ok(Math.abs(sample.progress-1)<1e-9,district+' should accumulate exactly one active second');
   assert.equal(sample.complete,false,district+' must not complete before its goal');
  }
  assert.ok(samples.every(sample=>Math.abs(sample.progress-samples[0].progress)<1e-9),district+' progress must not depend on frame partitioning');
 }
});


test('red signal countdown reaches the next green phase across every district',()=>{
 const b=boot();
 const samples=b.run(`(()=>{
  const out=[];
  for(let ix=-8;ix<=8;ix++)for(let iy=-8;iy<=8;iy++){
   const district=DISTRICTS.indexOf(districtAt(ix,iy));
   const horizontalGreen=6+district,verticalGreen=12-district,amber=2,cycle=horizontalGreen+verticalGreen+amber*2;
   const offset=positiveMod(ix*7+iy*11,cycle);
   for(let phase=0;phase<cycle;phase+=.5){
    const signal=trafficSignal(ix,iy,phase-offset);
    if(signal.vertical==='red')out.push({ix,iy,phase,actual:signal.verticalRemaining,expected:Math.max(0,horizontalGreen+amber-phase)});
   }
  }
  return out;
 })()`);
 assert.ok(samples.length>0);
 for(const sample of samples)assert.ok(Math.abs(sample.actual-sample.expected)<1e-9,JSON.stringify(sample));
});


test('district challenge progress is restored when revisiting a district and cleared on restart',()=>{
 const b=boot();
 const positions=b.run(`(()=>{const names=['NEON CORE','IRON YARDS'],found={};for(let x=-30;x<=30;x++)for(let y=-30;y<=30;y++){const name=districtOf(x*CITY_TILE,y*CITY_TILE).name;if(names.includes(name)&&!found[name])found[name]=[x*CITY_TILE,y*CITY_TILE];}return found;})()`);
 assert.ok(positions['NEON CORE'],'neon district fixture must exist');
 assert.ok(positions['IRON YARDS'],'iron district fixture must exist');
 b.run(`game.player.x=${positions['NEON CORE'][0]};game.player.y=${positions['NEON CORE'][1]};game.player.drifting=true;updateDistrictChallenge(game.player,.5)`);
 assert.equal(b.run("districtChallenge.progress"),.5);
 b.run(`game.player.x=${positions['IRON YARDS'][0]};game.player.y=${positions['IRON YARDS'][1]};game.player.drifting=false;game.player.boosting=true;updateDistrictChallenge(game.player,.75)`);
 assert.equal(b.run("districtChallenge.progress"),.75);
 assert.equal(b.run("districtChallenge.progressByDistrict.get('NEON CORE')"),.5);
 b.run(`game.player.x=${positions['NEON CORE'][0]};game.player.y=${positions['NEON CORE'][1]};game.player.drifting=true;updateDistrictChallenge(game.player,.25)`);
 assert.equal(b.run("districtChallenge.progress"),.75,'returning to a district must resume its saved progress');
 assert.equal(b.run("districtChallenge.progressByDistrict.get('IRON YARDS')"),.75);
 b.run('reset()');
 assert.equal(b.run('districtChallenge.progress'),0);
 assert.equal(b.run('districtChallenge.progressByDistrict.size'),0);
 assert.equal(b.run('districtChallenge.earned.size'),0);
 assert.equal(b.run('districtChallenge.closeCallsByDistrict.size'),0);
});
