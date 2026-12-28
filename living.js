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
  // Invalid world cells or elapsed times must fail closed. In particular, NaN can
  // otherwise leak through positiveMod and produce a signal with an undefined phase.
  const safeLimit=Number.MAX_SAFE_INTEGER/16;
  if(!Number.isSafeInteger(ix)||!Number.isSafeInteger(iy)||
     Math.abs(ix)>safeLimit||Math.abs(iy)>safeLimit||
     !Number.isFinite(time)||Math.abs(time)>safeLimit){
    return {horizontal:'red',vertical:'red',horizontalRemaining:0,verticalRemaining:0,cycle:22};
  }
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
