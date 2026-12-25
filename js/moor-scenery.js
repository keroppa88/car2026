import * as THREE from '../lib/three.module.js';
import { windTree, windBark } from './moor-real.js?v=1';

// Lone trees on the open moor, instanced: a handful of draw calls in total.
// Positions are chosen along one period of the ring, then repeated one seam
// before and after, so the copies past each end of the road match.
export function createMoorScenery(scene, course, seed) {
  let state = (seed ^ 0x6d2b79f5) >>> 0;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const { route, groundHeightAt, seam } = course;
  const offset = seam.offset;
  const group = new THREE.Group();
  group.name = 'moor-scenery';
  const nearestRoad = (x, z) => {
    let best = Infinity;
    for (let i = 0; i < route.length; i += 4) {
      best = Math.min(best, Math.hypot(x - route[i].x, z - route[i].z));
    }
    // Also the neighbouring copies across the seam.
    for (const k of [-1, 1]) {
      for (let i = 0; i < route.length; i += 4) {
        best = Math.min(best, Math.hypot(x - route[i].x - offset.x * k, z - route[i].z - offset.z * k));
      }
    }
    return best;
  };
  // Pick a spot beside the road at a chosen distance band.
  const place = (minDistance, maxDistance) => {
    for (let attempt = 0; attempt < 20; attempt++) {
      const p = route[Math.floor(random() * route.length)];
      const angle = random() * Math.PI * 2;
      const r = minDistance + random() * (maxDistance - minDistance);
      const x = p.x + Math.cos(angle) * r, z = p.z + Math.sin(angle) * r;
      if (x < seam.startX || x >= seam.endX) continue;
      if (nearestRoad(x, z) < minDistance) continue;
      return { x, z };
    }
    return null;
  };
  const copies = (spot, fn) => {
    for (const k of [-1, 0, 1]) {
      const x = spot.x + offset.x * k, z = spot.z + offset.z * k;
      // Only the nearby copies are ever seen; skip the rest.
      if (k !== 0 && Math.min(Math.abs(x - seam.startX), Math.abs(x - seam.endX)) > 600) continue;
      fn(x, z);
    }
  };
  // 風の強い荒野の木: 葉はなく、どれも同じ風下へ曲がっている。6 種類を育てて、大きさと向きを少しずつ変えて置く
  const shapes = [1, .8, 1.25, .95, 1.1, .7].map((strong) => windTree(random, strong)), trees = [];
  const quaternion = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const plant = (spot, size) => {
    const shape = Math.floor(random() * shapes.length), turn = (random() - .5) * .7;
    copies(spot, (x, z) => {
      quaternion.setFromAxisAngle(up, turn);
      trees.push({ x, z, shape, matrix: new THREE.Matrix4().compose(new THREE.Vector3(x, (course.roadsideAt?.(x, z).y ?? groundHeightAt(x, z)) - .12, z), quaternion, new THREE.Vector3(size, size * (.85 + random() * .25), size)) });
    });
  };
  for (let i = 0; i < 84; i++) {   // 1 本だけ、または 2〜3 本が寄りそう
    const spot = i % 3 ? place(10, 50) : place(50, 260); if (!spot) continue;
    plant(spot, .95 + random() * .65);
    if (random() < .3) for (let k = 0; k < 2; k++) { const near = { x: spot.x + (random() - .5) * 14, z: spot.z + (random() - .5) * 14 }; if (nearestRoad(near.x, near.z) > 9) plant(near, .7 + random() * .45); }
  }
  // 近く(130 m まで)は小枝まで、その先は太い枝だけ、700 m より先は描かない
  const bark = windBark(), meshes = shapes.map((pair, s) => pair.map((geometry) => {
    const mesh = new THREE.InstancedMesh(geometry, bark, Math.max(1, trees.filter((t) => t.shape === s).length)); mesh.count = 0; mesh.frustumCulled = false; mesh.name = 'MoorTree'; group.add(mesh); return mesh;
  }));
  let lastX = Infinity, lastZ = 0;
  group.userData.update = (x, z) => {
    if (Math.hypot(x - lastX, z - lastZ) < 12) return; lastX = x; lastZ = z;
    for (const pair of meshes) for (const mesh of pair) mesh.count = 0;
    for (const t of trees) { const d = Math.hypot(t.x - x, t.z - z); if (d > 700) continue; const mesh = meshes[t.shape][d < 130 ? 0 : 1]; mesh.setMatrixAt(mesh.count++, t.matrix); }
    for (const pair of meshes) for (const mesh of pair) { mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; }
  };
  scene.add(group);
  return group;
}
