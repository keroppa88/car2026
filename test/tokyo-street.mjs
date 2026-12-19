import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { signalState } from '../js/tokyo-street.js';

const {lamps,car,ped} = JSON.parse(readFileSync(new URL('../map/nihonbashi-street.json', import.meta.url)));
const poles = new Set();
for (const [list,size] of [[lamps,4],[car,5],[ped,4]]) {
  assert(list.length);
  for (const row of list) {
    assert.equal(row.length,size);
    assert(row.every(Number.isFinite));
    const [x,z,,value] = row;
    assert(list === lamps ? [5.5,8].includes(value) : [0,1].includes(value));
    const key = [x,z].join(',');
    assert(!poles.has(key));
    poles.add(key);
  }
}
for (let t = 0; t < 72; t += .25) {
  for (const phase of [0,1]) {
    const state = signalState(t,phase,false);
    assert.equal(state,signalState(t+72,phase,false));
    if (state !== 2) {
      assert.equal(signalState(t,1-phase,false),2);
      assert.equal(signalState(t,phase,true),2);
    }
  }
}
assert.deepEqual([0,31,34,36].map(t=>signalState(t,0,false)),[0,1,2,2]);
assert.deepEqual([36,62.75,66].map(t=>signalState(t,0,true)),[0,3,2]);
console.log('Tokyo signal phases and placement data passed',lamps.length,car.length,ped.length);
