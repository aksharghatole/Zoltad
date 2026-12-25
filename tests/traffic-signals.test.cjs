const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const context = vm.createContext({ CITY_TILE: 240 });
vm.runInContext(fs.readFileSync('living.js', 'utf8'), context);
const districtNames = vm.runInContext('DISTRICTS.map(d => d.name)', context);
const sample = (ix, iy, time) => vm.runInContext(
  `trafficSignal(${ix}, ${iy}, ${time})`, context
);
const districtIndex = (ix, iy) => vm.runInContext(
  `DISTRICTS.indexOf(districtAt(${ix}, ${iy}))`, context
);

test('all four districts retain distinct deterministic signal timing profiles', () => {
  const coordinates = [-20, -15, -10, -5].map(ix => [ix, 0]);
  const profiles = coordinates.map(([ix, iy]) => {
    const index = districtIndex(ix, iy);
    const offset = ((ix * 7 + iy * 11) % 22 + 22) % 22;
    const phaseZeroTime = 22 - offset;
    const signal = sample(ix, iy, phaseZeroTime);
    assert.equal(signal.horizontal, 'green', districtNames[index]);
    assert.equal(signal.vertical, 'red', districtNames[index]);
    assert.equal(signal.horizontalRemaining, 6 + index);
    assert.equal(signal.verticalRemaining, 8 + index);
    return [signal.horizontalRemaining, 12 - index];
  });

  assert.deepEqual(profiles, [[6, 12], [7, 11], [8, 10], [9, 9]]);
  assert.equal(new Set(profiles.map(profile => profile.join(':'))).size, 4);
});

test('each district transitions green to amber to red without conflicting right of way', () => {
  for (const ix of [-20, -15, -10, -5]) {
    const index = districtIndex(ix, 0);
    const phaseZeroTime = 22 - (((ix * 7) % 22 + 22) % 22);
    const horizontalGreen = 6 + index;
    const verticalGreen = 12 - index;

    const horizontalAmber = sample(ix, 0, phaseZeroTime + horizontalGreen + 0.25);
    assert.equal(horizontalAmber.horizontal, 'amber');
    assert.equal(horizontalAmber.vertical, 'red');

    const verticalGreenState = sample(ix, 0, phaseZeroTime + horizontalGreen + 2 + 0.25);
    assert.equal(verticalGreenState.horizontal, 'red');
    assert.equal(verticalGreenState.vertical, 'green');

    const verticalAmber = sample(ix, 0, phaseZeroTime + horizontalGreen + 2 + verticalGreen + 0.25);
    assert.equal(verticalAmber.horizontal, 'red');
    assert.equal(verticalAmber.vertical, 'amber');

    const nextCycle = sample(ix, 0, phaseZeroTime + 22 + 0.01);
    assert.equal(nextCycle.horizontal, 'green');
    assert.equal(nextCycle.vertical, 'red');
  }
});
