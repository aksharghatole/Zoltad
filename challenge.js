// Optional, per-run district challenges built on the existing driving loop.
const DISTRICT_CHALLENGES=[
 {district:'NEON CORE',id:'neon-drift',title:'DRIFT THE GRID',hint:'HOLD A DRIFT',metric:'drift',goal:2,closeCallGoal:2},
 {district:'IRON YARDS',id:'iron-boost',title:'CARGO RUN',hint:'BOOST THROUGH THE YARDS',metric:'boost',goal:2,closeCallGoal:2},
 {district:'NIGHT MARKET',id:'market-speed',title:'NIGHT SPRINT',hint:'KEEP SPEED ABOVE 260',metric:'speed',goal:3,closeCallGoal:2},
 {district:'GLASS HEIGHTS',id:'glass-survival',title:'HIGH-RISE RUN',hint:'SURVIVE THE DISTRICT',metric:'survive',goal:12,closeCallGoal:2}
];
const districtChallenge={district:null,progress:0,complete:false,earned:new Set(),progressByDistrict:new Map(),closeCallsByDistrict:new Map(),closeCallEarned:new Set()};
function challengeForDistrict(name){
 const found=DISTRICT_CHALLENGES.find(item=>item.district===name);
 return found?{...found}:null;
}
function resetDistrictChallenge(){
 districtChallenge.district=null;districtChallenge.progress=0;districtChallenge.complete=false;districtChallenge.earned.clear();districtChallenge.progressByDistrict.clear();districtChallenge.closeCallsByDistrict.clear();districtChallenge.closeCallEarned.clear();
}
function updateDistrictChallenge(player,dt){
 // Invalid world positions must not switch districts, advance objectives, or award nitro.
 if(!player||!Number.isFinite(player.x)||!Number.isFinite(player.y))return;
 const district=districtOf(player.x,player.y).name;
 const challenge=challengeForDistrict(district);
 if(districtChallenge.district!==district){
  if(districtChallenge.district)
   districtChallenge.progressByDistrict.set(districtChallenge.district,districtChallenge.progress);
  districtChallenge.district=district;
  districtChallenge.complete=districtChallenge.earned.has(district);
  districtChallenge.progress=districtChallenge.complete?(challenge?.goal||0):(districtChallenge.progressByDistrict.get(district)||0);
 }
 if(!challenge||districtChallenge.complete||game.state!=='playing')return;
 const active=challenge.metric==='drift'?player.drifting:
  challenge.metric==='boost'?player.boosting:
  challenge.metric==='speed'?player.speed>=260:true;
 if(active)districtChallenge.progress=Math.min(challenge.goal,districtChallenge.progress+dt);
 districtChallenge.progressByDistrict.set(district,districtChallenge.progress);
 if(districtChallenge.progress+1e-9>=challenge.goal){
  districtChallenge.progress=challenge.goal;districtChallenge.progressByDistrict.set(district,challenge.goal);districtChallenge.complete=true;
  if(!districtChallenge.earned.has(district)){
   districtChallenge.earned.add(district);player.nitro=Math.min(100,player.nitro+20);
   living.notice=1.8;living.message=challenge.title+' COMPLETE · NITRO +20';
   burst(player.x,player.y,'#83edff',reduced?3:12);
  }
 }
}
function recordDistrictCloseCall(){
 const player=game.player;
 // Ignore malformed positions rather than attributing a close call to an arbitrary district.
 if(!player||!Number.isFinite(player.x)||!Number.isFinite(player.y))return false;
 const district=districtOf(player.x,player.y).name;
 const challenge=challengeForDistrict(district);
 if(!challenge||game.state!=='playing')return false;
 const count=Math.min(challenge.closeCallGoal,(districtChallenge.closeCallsByDistrict.get(district)||0)+1);
 districtChallenge.closeCallsByDistrict.set(district,count);
 if(count>=challenge.closeCallGoal&&!districtChallenge.closeCallEarned.has(district)){
  districtChallenge.closeCallEarned.add(district);
  game.player.nitro=Math.min(100,game.player.nitro+10);
  living.notice=1.5;living.message='CLOSE-CALL CHALLENGE COMPLETE · NITRO +10';
  burst(game.player.x,game.player.y,'#83edff',reduced?3:9);
 }
 return count;
}
function drawDistrictChallenge(g){
 const challenge=challengeForDistrict(districtChallenge.district);
 if(!challenge||game.state!=='playing')return;
 const x=W-20,y=H-22,width=170;
 g.save();g.textAlign='right';g.font='bold 10px monospace';
 g.fillStyle='#d9f8ff';g.fillText(challenge.title+(districtChallenge.complete?' · CLEAR':''),x,y-13);
 g.fillStyle='#263746';g.fillRect(x-width,y-8,width,4);
 g.fillStyle=districtChallenge.complete?'#75efc0':'#78dfee';
 g.fillRect(x-width,y-8,width*districtChallenge.progress/challenge.goal,4);
 g.fillStyle='#a9bdc9';g.font='8px monospace';g.fillText('NEAR MISSES '+(districtChallenge.closeCallsByDistrict.get(districtChallenge.district)||0)+'/'+challenge.closeCallGoal,x,y+8);g.fillText(challenge.hint,x,y+18);
 g.restore();
}
