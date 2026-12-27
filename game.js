/* =========================================================
   GLITCH RUN — top-down pursuit
   ========================================================= */

const W = 960, H = 540;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;

// offscreen buffer — everything is drawn here, then "glitched" onto the main canvas
const scene = document.createElement('canvas');
const sctx = scene.getContext('2d');
scene.width = W; scene.height = H;

/* ---------- helpers ---------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angleDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/* ---------- input ---------- */
const keys = {};
const keyboardHeld = new Set();
const touchHeld = new Map();
function syncKey(key){keys[key]=keyboardHeld.has(key)||!!touchHeld.get(key)?.size;}
function releaseKeys(){keyboardHeld.clear();touchHeld.clear();for(const k of Object.keys(keys))keys[k]=false;}
addEventListener('blur',releaseKeys);
document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseKeys();});
addEventListener('keydown', e => {
  keyboardHeld.add(e.code); syncKey(e.code);
  if (e.code === 'KeyR' && game.state === 'busted' && game.bustedTime >= CRASH_DELAY) reset();
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keyboardHeld.delete(e.code); syncKey(e.code); });

for (const button of document.querySelectorAll('#touch-controls [data-key]')) {
  const key = button.dataset.key;
  const release = event => {
    const held=touchHeld.get(key);
    if(event?.pointerId===undefined)held?.clear();
    else held?.delete(event.pointerId);
    syncKey(key);
  };
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    if(!touchHeld.has(key))touchHeld.set(key,new Set());
    touchHeld.get(key).add(event.pointerId);
    syncKey(key);
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
}

// The crash overlay is also a restart control for touch users.
document.getElementById('restart').addEventListener('click', () => {
  if (game.state === 'busted' && game.bustedTime >= CRASH_DELAY) reset();
});

/* ---------- camera ---------- */
const cam = { x: 0, y: 0, shake: 0, zoom: 1 };
const CRASH_DELAY=.45;

/* =========================================================
   PLAYER CAR
   ========================================================= */
class Car {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.angle = -Math.PI / 2;
    this.vx = 0; this.vy = 0;
    this.radius = 17;

    this.maxSpeed = 430;
    this.nitro = 65;
    this.boosting = false;
    this.boostLocked = false;
    this.coastLimit = this.maxSpeed;
    this.accel = 560;
    this.reverseAccel = 280;
    this.brakePower = 950;
    this.turnRate = 3.3;   // rad/s
    this.gripLoss = 0.0022; // how much sideways velocity survives per second (lower = grippier)
    this.steering = 0;
    this.drifting = false;
    this.drag = 0.45;      // fraction of speed surviving per second
  }

  get speed() { return Math.hypot(this.vx, this.vy); }

  speedLimit(dt){
    this.coastLimit=this.maxSpeed+(this.coastLimit-this.maxSpeed)*Math.exp(-3.2*dt);
    if(this.coastLimit-this.maxSpeed<.5)this.coastLimit=this.maxSpeed;
    return this.coastLimit;
  }

  update(dt) {
    const braking  = (keys.KeyS || keys.ArrowDown) ? 1 : 0;
    const throttle = !braking && (keys.KeyW || keys.ArrowUp) ? 1 : 0;
    const steer    = ((keys.KeyD || keys.ArrowRight) ? 1 : 0)
                   - ((keys.KeyA || keys.ArrowLeft)  ? 1 : 0);

    // Progressive steering and a deliberate handbrake drift.
    this.steering += (steer-this.steering)*(1-Math.exp(-13*dt));
    const handbrake=!!keys.Space && this.speed>75;
    const fx = Math.cos(this.angle), fy = Math.sin(this.angle);
    const forwardSpeed = this.vx * fx + this.vy * fy;
    const boostHeld=!!(keys.ShiftLeft||keys.ShiftRight);
    if(!boostHeld)this.boostLocked=false;
    this.boosting=boostHeld&&!this.boostLocked&&!!throttle&&!braking&&!handbrake&&forwardSpeed>=-5&&this.nitro>0;
    if(this.boosting){this.nitro=Math.max(0,this.nitro-32*dt);if(this.nitro===0)this.boostLocked=true;}
    else this.nitro=Math.min(100,this.nitro+(this.drifting?9:3)*dt);

    // --- engine / brakes ---
    if (throttle) {
      const power=this.accel*(this.boosting?1.9:1);
      this.vx += fx * power * dt;
      this.vy += fy * power * dt;
    }
    if (braking) {
      if (forwardSpeed > 15) {
        this.vx -= fx * this.brakePower * dt;
        this.vy -= fy * this.brakePower * dt;
      } else {
        this.vx -= fx * this.reverseAccel * dt;
        this.vy -= fy * this.reverseAccel * dt;
      }
    }

    // --- steering (scales with speed, flips in reverse) ---
    const speedFactor = clamp(this.speed / 170, 0, 1);
    const dir = forwardSpeed < -15 ? -1 : 1;
    this.angle += this.steering * this.turnRate * speedFactor * dir * dt * (handbrake?1.22:1);

    // --- grip: bleed off sideways velocity, keep forward velocity ---
    const nfx = Math.cos(this.angle), nfy = Math.sin(this.angle);
    const fwd  = this.vx * nfx + this.vy * nfy;
    const side = this.vx * -nfy + this.vy * nfx;
    const keptSide = side * Math.pow(handbrake?.18:this.gripLoss, dt);
    this.drifting=Math.abs(keptSide)>45 && this.speed>100;
    this.vx = nfx * fwd + (-nfy) * keptSide;
    this.vy = nfy * fwd + ( nfx) * keptSide;

    // --- drag ---
    const d = Math.pow(this.drag, dt)*Math.exp(handbrake?-.65*dt:0);
    this.vx *= d; this.vy *= d;

    // --- clamp top speed ---
    const sp = this.speed;
    if(this.boosting)this.coastLimit=600;
    const limit=this.boosting?600:this.speedLimit(dt);
    if (sp > limit) {
      this.vx = this.vx / sp * limit;
      this.vy = this.vy / sp * limit;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
  }
}

/* =========================================================
   COP  — dumb, relentless, slightly slower than you
   ========================================================= */
class Cop {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.angle = 0;
    this.speed = 0;
    this.radius = 17;
    this.maxSpeed = 355;
    this.accel = 430;
    this.turnRate = 2.1;
    this.route = null;
    this.routeTimer = 0;
  }

  update(dt, target) {
    this.routeTimer-=dt;
    if(this.routeTimer<=0 || (this.route && Math.hypot(this.route.x-this.x,this.route.y-this.y)<22)){
      this.route=policeWaypoint(this,target);this.routeTimer=.20;
    }
    const aim=this.route||target;
    const dx=aim.x-this.x,dy=aim.y-this.y;
    const desired=Math.atan2(dy,dx);
    const diff = angleDiff(desired, this.angle);

    // steer toward the player as hard as it can
    this.angle += clamp(diff, -this.turnRate * dt, this.turnRate * dt);

    // only floor it when roughly pointed the right way
    const alignment = Math.max(0, Math.cos(diff));
    const cornerSpeed=this.maxSpeed*(.35+.65*alignment);
    this.speed += clamp(cornerSpeed-this.speed,-650*dt,this.accel*dt);

    this.x += Math.cos(this.angle) * this.speed * dt;
    this.y += Math.sin(this.angle) * this.speed * dt;
  }
}

/* =========================================================
   GAME STATE
   ========================================================= */
const BEST_TIME_KEY = 'zoltad.best-survival-time';
function readBestTime() {
  try {
    const seconds = Number(globalThis.localStorage?.getItem(BEST_TIME_KEY));
    return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  } catch {
    return 0;
  }
}
function recordBestTime() {
  const seconds = Math.round(game.elapsed * 10) / 10;
  if (!Number.isFinite(seconds) || seconds <= game.bestTime) return false;
  game.bestTime = seconds;
  try {
    globalThis.localStorage?.setItem(BEST_TIME_KEY, String(seconds));
  } catch {
    // Keep the in-memory record for this page even when storage is unavailable.
  }
  return true;
}

const game = {
  player: null,
  cops: [],
  heat: 0,
  elapsed: 0,
  bestTime: readBestTime(),
  state: 'playing',
  spawnTimer: 0,
  bustedTime: 0,
};

function reset() {
  game.player = new Car(0, 0);
  game.cops = [];
  game.heat = 0;
  game.elapsed = 0;
  game.state = 'playing';
  game.spawnTimer = 1.5;
  game.bustedTime = 0;
  cam.x = 0; cam.y = 0; cam.shake = 0; cam.zoom=1;
  resetEffects();
  resetStreetObjects();
  resetLiving();
  resetDistrictChallenge();
  document.getElementById('busted').classList.add('hidden');
  spawnCop();
}

function spawnCop() {
  const p = game.player;
  const a = Math.random() * Math.PI * 2;
  const dist = Math.max(W, H) * 0.8;
  // Start on a distant grid intersection, then search nearby plazas if traffic or
  // a building occupies it. A patrol must never materialize inside a civilian car.
  const x=p.x+Math.cos(a)*dist,y=p.y+Math.sin(a)*dist;
  const sx=Math.round(x/CITY_TILE)*CITY_TILE,sy=Math.round(y/CITY_TILE)*CITY_TILE;
  const offsets=[[0,0]];
  for(let ring=1;ring<=8;ring++){
    for(let dx=-ring;dx<=ring;dx++)offsets.push([dx,-ring],[dx,ring]);
    for(let dy=-ring+1;dy<ring;dy++)offsets.push([-ring,dy],[ring,dy]);
  }
  for(const [dx,dy] of offsets){
    const cx=sx+dx*CITY_TILE,cy=sy+dy*CITY_TILE,cop=new Cop(cx,cy);
    if(Math.hypot(cx-p.x,cy-p.y)<dist*.65)continue;
    if(nearbyBlocks(cx,cy,cop.radius).length)continue;
    const trafficClear=trafficIn(cx,cy,45,45,game.elapsed).every(car=>
      Math.hypot(cx-car.x,cy-car.y)>=cop.radius+car.radius+6);
    if(!trafficClear)continue;
    const patrolClear=game.cops.every(other=>
      Math.hypot(cx-other.x,cy-other.y)>=cop.radius+other.radius+12);
    if(!patrolClear)continue;
    game.cops.push(cop);
    return;
  }
  // Keep patrol spawning available in exceptionally dense traffic; choose the
  // least obstructed distant plaza rather than spawning on a roof or a car.
  let fallback=null,best=-Infinity;
  for(const [dx,dy] of offsets){
    const cx=sx+dx*CITY_TILE,cy=sy+dy*CITY_TILE,cop=new Cop(cx,cy);
    if(Math.hypot(cx-p.x,cy-p.y)<dist*.65||nearbyBlocks(cx,cy,cop.radius).length)continue;
    const clearance=Math.min(...trafficIn(cx,cy,45,45,game.elapsed).map(car=>
      Math.hypot(cx-car.x,cy-car.y)-cop.radius-car.radius),Infinity);
    if(clearance<6)continue;
    const patrolClear=game.cops.every(other=>
      Math.hypot(cx-other.x,cy-other.y)>=cop.radius+other.radius+12);
    if(!patrolClear)continue;
    if(clearance>best){best=clearance;fallback=cop;}
  }
  if(fallback)game.cops.push(fallback);
}

/* =========================================================
   UPDATE
   ========================================================= */
function update(dt) {
  if (game.state === 'busted') {
    game.bustedTime += dt;
    // Short hit-stop, then slow-motion debris. The score and car positions stay frozen.
    const timeScale=reduced?1:game.bustedTime<.055?0:game.bustedTime<CRASH_DELAY?.32:1;
    tickEffects(dt*timeScale,dt);
    updateLens(dt,game.player);
    if(game.bustedTime>=CRASH_DELAY) document.getElementById('busted').classList.remove('hidden');
    return;
  }
  tickEffects(dt);

  const p = game.player;
  const previousX=p.x,previousY=p.y;
  p.update(dt);
  collideCity(p,true);
  collideStreetObjects(p,true);
  game.elapsed += dt;
  updateLiving(p,dt,previousX,previousY);
  recordTrail(p,dt);
  recordBoost(p,dt);
  updateDistrictChallenge(p,dt);

  // heat rises with speed, bleeds off slowly
  game.heat += (p.speed / p.maxSpeed) * 6.5 * dt - 1.4 * dt;
  game.heat = Math.max(0, game.heat);

  // spawn cops up to a cap based on heat
  const targetCops = Math.min(1 + Math.floor(game.heat / 5), 14);
  const interval = Math.max(0.8, 3.4 - game.heat * 0.06);

  game.spawnTimer -= dt;
  if (game.spawnTimer <= 0) {
    game.spawnTimer = interval;
    if (game.cops.length < targetCops) spawnCop();
  }

  // cops
  for (const c of game.cops) {
    c.update(dt,p);collideCity(c,false);collideStreetObjects(c,false);
    // Civilian traffic can disrupt a pursuit, but never causes an instant capture.
    for(const car of trafficIn(c.x,c.y,45,45,game.elapsed))trafficContactCop(c,car);
    collideCity(c,false);
  }

  // cop-cop separation (stops them stacking into one blob)
  for (let i = 0; i < game.cops.length; i++) {
    for (let j = i + 1; j < game.cops.length; j++) {
      const a = game.cops[i], b = game.cops[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = a.radius + b.radius;
      if (d > 0 && d < minD) {
        const push = (minD - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }

  // Separation can push patrol cars into a building; correct before capture checks.
  for(const c of game.cops)collideCity(c,false);

  // busted?
  for (const c of game.cops) {
    const dx = c.x - p.x, dy = c.y - p.y;
    if (Math.hypot(dx, dy) < c.radius + p.radius) {
      game.state = 'busted';
      game.bustedTime = 0;
      recordBestTime();
      crashEffect(p);
      break;
    } else if(Math.hypot(dx,dy)<65 && p.speed>180 && effects.cooldown===0){
      effects.cooldown=1.1; effects.near=.85; recordDistrictCloseCall(); p.nitro=Math.min(100,p.nitro+12); burst(p.x,p.y,'#71e9ff',12);if(!reduced)cam.shake=4;
    }
  }

  // camera follow
  const follow=1-Math.exp(-8*dt);
  cam.x+=(p.x+p.vx*.14-cam.x)*follow;
  cam.y+=(p.y+p.vy*.14-cam.y)*follow;
  updateLens(dt,p);
}

/* =========================================================
   RENDER  (draws into the offscreen `scene` buffer)
   ========================================================= */
function drawCar(g,x,y,angle,color,police=false){
  g.save();g.translate(x,y);g.rotate(angle);
  g.globalAlpha=.15;g.fillStyle=color;g.beginPath();g.ellipse(0,0,31,22,0,0,Math.PI*2);g.fill();g.globalAlpha=1;
  const beam=g.createLinearGradient(17,0,105,0);beam.addColorStop(0,'rgba(190,240,255,.23)');beam.addColorStop(1,'rgba(190,240,255,0)');
  g.fillStyle=beam;g.beginPath();g.moveTo(16,-9);g.lineTo(105,-28);g.lineTo(105,28);g.lineTo(16,9);g.closePath();g.fill();
  g.fillStyle='#02040a';for(const xx of [-13,10])for(const yy of [-13,9])g.fillRect(xx,yy,8,4);
  g.fillStyle='#080b16';g.strokeStyle=color;g.lineWidth=1.8;
  g.beginPath();g.moveTo(-19,-9);g.lineTo(-14,-12);g.lineTo(11,-12);g.lineTo(20,-7);g.lineTo(20,7);g.lineTo(11,12);g.lineTo(-14,12);g.lineTo(-19,9);g.closePath();g.fill();g.stroke();
  g.fillStyle=color;g.globalAlpha=.55;g.fillRect(-17,-8,8,16);g.fillRect(9,-7,8,14);g.globalAlpha=1;
  g.fillStyle='#173047';g.beginPath();g.moveTo(-6,-8);g.lineTo(6,-7);g.lineTo(9,0);g.lineTo(6,7);g.lineTo(-6,8);g.closePath();g.fill();g.strokeStyle='#80b6d0';g.lineWidth=.8;g.stroke();
  g.fillStyle='#eafcff';g.fillRect(17,-8,3,4);g.fillRect(17,4,3,4);g.fillStyle='#ff426a';g.fillRect(-19,-8,3,5);g.fillRect(-19,3,3,5);
  if(police){const t=reduced?0:Math.floor(game.elapsed*2)%2;g.fillStyle=t?'#367dff':'#ff416d';g.fillRect(-3,-9,5,8);g.fillStyle=t?'#ff416d':'#367dff';g.fillRect(-3,1,5,8);}
  else{g.fillStyle='#ffb4dc';g.fillRect(-1,-1,17,2);}
  g.restore();
}

function render() {
  const p = game.player;

  let sx = 0, sy = 0;
  if (!reduced && cam.shake > 0.4) {
    sx = (Math.random() - 0.5) * cam.shake;
    sy = (Math.random() - 0.5) * cam.shake;

  }

  const ox = W / 2 - cam.x + sx;
  const oy = H / 2 - cam.y + sy;

  drawDistrict(sctx,ox,oy);
  drawWetRoad(sctx,ox,oy);
  drawCityLife(sctx,ox,oy);
  drawStreetObjects(sctx,ox,oy);
  drawEffects(sctx,ox,oy);
  drawBoost(sctx,ox,oy,p);
  // cops
  for (const c of game.cops) {
    drawCar(sctx, c.x + ox, c.y + oy, c.angle, '#00e5ff', true);
  }

  // player
  drawCar(sctx, p.x + ox, p.y + oy, p.angle, '#ff2d95');

  drawBuildings(sctx,ox,oy);
  const view=lensView(p.x+ox,p.y+oy);
  ctx.clearRect(0,0,W,H);paintScene(ctx,view);
  drawRain(ctx);
  drawImpact(ctx,p,view);
  drawCrashSequence(ctx,view);
  drawDrivingFeedback(ctx,p);
  drawWallFeedback(ctx);
  drawSmashFeedback(ctx);
  drawBoostOverlay(ctx,p);
  drawLivingNotice(ctx);
  drawDistrictChallenge(ctx);

  /* ---------- HUD ---------- */
  const heatLevel=Math.round(clamp(game.heat*2,0,100));
  const heatBar=document.getElementById('heatBar');
  heatBar.style.width=heatLevel+'%';
  document.getElementById('heatMeter').setAttribute('aria-valuenow',heatLevel);
  document.getElementById('speed').textContent = Math.round(p.speed);
  document.getElementById('time').textContent = game.elapsed.toFixed(1);
  document.getElementById('run-time').textContent = game.elapsed.toFixed(1);
  document.getElementById('best-time').textContent = game.bestTime.toFixed(1);
  const nitroLevel=Math.round(p.nitro);
  document.getElementById('nitroBar').style.width=nitroLevel+'%';
  document.getElementById('nitro').textContent=nitroLevel+'%';
  document.getElementById('nitroMeter').setAttribute('aria-valuenow',nitroLevel);
  const district=districtOf(p.x,p.y);
  document.getElementById('district').textContent=district.name+' // NIGHT SHIFT';
}

/* =========================================================
   LOOP
   ========================================================= */
const STEP=1/120;
let last=performance.now(), accumulator=0;
function loop(now){
  if(document.hidden){
    last=now;accumulator=0;
    render();requestAnimationFrame(loop);return;
  }
  const dt=Math.max(0,Math.min((now-last)/1000,.10));last=now;accumulator+=dt;
  while(accumulator+1e-10>=STEP){update(STEP);accumulator=Math.max(0,accumulator-STEP);}
  render();requestAnimationFrame(loop);
}
document.addEventListener('visibilitychange',()=>{last=performance.now();accumulator=0;releaseKeys();});
reset();
requestAnimationFrame(loop);
