// node test/tokyo-markings.mjs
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
const ctx = prepareTokyo(data, x => Math.abs(x)<6);
assert.equal(data.zebras.length,2);
assert.equal(data.medians.length,2);
assert.equal(data.medianH.length,2);
assert(data.medians.every(([,z,,length]) => Math.abs(z)-length/2 > 2));
assert(Math.abs(data._crosswalks[0].W-9.74)<1e-6);
assert(ctx.blocked(3,0) && !ctx.blocked(3,4));
assert(!roadZone(box(10,10,12,14),()=>false));
assert.deepEqual(freeWidths(ctx.zones,0,10,1,0,-5,5),[[-2.82,0.8200000000000001],[2.18,5]]);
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
