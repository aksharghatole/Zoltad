const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

const source=fs.readFileSync('living.js','utf8');
const prefix=source.slice(0,source.indexOf('function drawSignalHead'));
function signalAt(ix,iy,time){
  const box=vm.createContext({CITY_TILE:240});
  vm.runInContext(prefix,box);
  return JSON.parse(JSON.stringify(box.trafficSignal(ix,iy,time)));
}

test('invalid traffic signal coordinates and elapsed times fail closed',()=>{
  for(const [ix,iy,time] of [
    [NaN,0,1],[0,Infinity,1],[1.5,0,1],
    [Number.MAX_SAFE_INTEGER,0,1],[0,0,NaN],[0,0,Infinity],
    [0,0,Number.MAX_VALUE]
  ]){
    assert.deepEqual(signalAt(ix,iy,time),{
      horizontal:'red',vertical:'red',
      horizontalRemaining:0,verticalRemaining:0,cycle:22
    });
  }
});

test('valid negative-coordinate intersections retain deterministic exclusive phases',()=>{
  for(const [ix,iy] of [[-20,0],[-15,-5],[-5,10],[0,0]]){
    for(let time=0;time<88;time+=0.25){
      const first=signalAt(ix,iy,time);
      const repeat=signalAt(ix,iy,time+22);
      assert.ok(['red','amber','green'].includes(first.horizontal));
      assert.ok(['red','amber','green'].includes(first.vertical));
      assert.notEqual(first.horizontal==='red',first.vertical==='red');
      assert.equal(first.horizontal,repeat.horizontal);
      assert.equal(first.vertical,repeat.vertical);
      assert.ok(first.horizontalRemaining>=0&&first.verticalRemaining>=0);
    }
  }
});
