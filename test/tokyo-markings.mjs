// node test/tokyo-markings.mjs
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import { prepareTokyo, freeWidths, drawTokyoSpan, roadZone } from '../js/tokyo-markings.js';

const box = (x,z,X,Z) => ({o:[[x,z],[x,Z],[X,Z],[X,z]],h:[]});
const data = {
  pwalk: [box(-12,-20,-5,20),box(5,-20,12,20)],
  crosswalks: [[0,0,0,8,4]],
  medians: [[0,0,0,24,1]],
  medianH: [[2,1.1]],
  zebras: [box(-8,8,-3,15),box(1,8,2,15),box(40,0,50,10)]
};
const synthetic = data.zebras.slice(0,2);
const ctx = prepareTokyo(data, x => Math.abs(x)<6);
// Even a detection entirely on asphalt must not redirect lanes without review.
assert.deepEqual(data.zebras,[]);
assert.deepEqual(freeWidths(ctx.zones,0,10,1,0,-5,5),[[-5,5]]);
const map = JSON.parse(readFileSync(new URL('../map/nihonbashi-city.json',import.meta.url)));
const candidates = map.zebras;
const sample = { zebras: [...candidates].reverse(), pwalk: [], crosswalks: [], medians: [] };
const checked = prepareTokyo(sample,()=>true);
assert.equal(sample.zebras.length,18);
assert(!sample.zebras.includes(candidates[71])); // intersection centre
assert(!sample.zebras.includes(candidates[80])); // raised median
for (const i of [50,152,167]) {
  const q = candidates[i];
  assert(sample.zebras.includes(q) && checked.zones.at(...q.o[0]).includes(q));
}
assert(!checked.zones.at(...candidates[71].o[0]).includes(candidates[71]));
assert.equal(data.medians.length,2);
assert.equal(data.medianH.length,2);
assert(data.medians.every(([,z,,length]) => Math.abs(z)-length/2 > 2));
assert(Math.abs(data._crosswalks[0].W-9.74)<1e-6);
assert(ctx.blocked(3,0) && !ctx.blocked(3,4));
assert(!roadZone(box(10,10,12,14),()=>false));
assert.deepEqual(freeWidths({at:()=>synthetic},0,10,1,0,-5,5),[[-2.82,0.8200000000000001],[2.18,5]]);
// A long edge with no vertices near the crossing must still slope down.
const ramp = ctx.ramp([4,0.15,-15, 5,0.15,15, 7,0.15,15]).p;
assert(ramp.every(Number.isFinite));
let lowered = 0;
for (let i=0; i<ramp.length; i+=3) {
  if (Math.abs(ramp[i+2])<=2.081 && ramp[i]<=4.951) {
    assert(ramp[i+1]<0.041);
    lowered++;
  }
}
assert(lowered>0);
const lines = [];
const draw = (context,half) => drawTokyoSpan(context,{lanes:1,oneway:false},[[0,-20],[0,-4]],half,
  (a,b) => lines.push([a,b]),()=>{},()=>false);
draw(ctx,5);
assert.equal(lines.length,0);
draw(ctx,2.25);
assert.equal(lines.length,2);
assert(lines.every(([a])=> Math.abs(a[0])<=1.5));
console.log('Tokyo marking checks passed');

// Check the final curb-adjusted paint, including fragments from longer crossings.
const {markings} = JSON.parse(readFileSync(new URL('../map/nihonbashi-street.json',import.meta.url)));
const edits = JSON.parse(readFileSync(new URL('../tools/tokyo_dsm/crossing_edits.json',import.meta.url)));
prepareTokyo(map,()=>true,markings);
assert.equal(map.diamonds.length,0);
assert.equal(map._crosswalks.length,markings.crosswalks.length);
assert.equal(markings.manual,edits.filter(([op])=>op==='add').length);
for (const [op,x,z,X,Z] of edits) {
  const line = map._crosswalks.find(c =>
    Math.hypot(c.cx-c.nx*c.W/2-x,c.cz-c.nz*c.W/2-z)<.001 &&
    Math.hypot(c.cx+c.nx*c.W/2-X,c.cz+c.nz*c.W/2-Z)<.001);
  if (op==='add') {
    assert(line,`Missing crossing at ${x},${z}`);
    continue;
  }
  for (let j=0;j<=100;j++) {
    const px=x+(X-x)*j/100, pz=z+(Z-z)*j/100;
    assert(!map._crosswalks.some(c=>
      Math.abs((px-c.cx)*c.nx+(pz-c.cz)*c.nz)<c.W/2 &&
      Math.abs((px-c.cx)*c.tx+(pz-c.cz)*c.tz)<c.D/2),`Unexpected paint at ${px},${pz}`);
  }
}
console.log('Tokyo crossing edits passed');
