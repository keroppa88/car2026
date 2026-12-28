// テールランプの残像(阪神高速のライバル車)。見た目は首都高速の残像(main.js の emitTailTrail)と同じで、全部を 1 回の描画にまとめて軽くした物
import * as THREE from '../lib/three.module.js';
const MAX = 1400, HALF = .25, POWER = .65, STEP = 1.2, SIDES = [-.72, .72];   // 帯の数, 幅の半分 m, 明るさ, 何 m ごとに 1 区間, 左右の尾灯
export function createTailTrail(scene) {
  const pos = new Float32Array(MAX * 12), col = new Float32Array(MAX * 12), uv = new Float32Array(MAX * 8), idx = new Uint16Array(MAX * 6), life = new Float32Array(MAX).fill(9), max = new Float32Array(MAX).fill(1);
  for (let i = 0; i < MAX; i++) { uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); const v = i * 4; idx.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6); }
  const g = new THREE.BufferGeometry(), P = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), C = new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', P); g.setAttribute('color', C); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const cv = document.createElement('canvas'); cv.width = 32; cv.height = 1; const c = cv.getContext('2d'), w = c.createLinearGradient(0, 0, 32, 0);
  w.addColorStop(0, 'rgba(255,40,30,0)'); w.addColorStop(.5, 'rgba(255,40,30,1)'); w.addColorStop(1, 'rgba(255,40,30,0)'); c.fillStyle = w; c.fillRect(0, 0, 32, 1);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), color: 0xff2018, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.name = 'tail-trail'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; scene.add(mesh);
  const v = new THREE.Vector3(); let next = 0;
  return {
    mesh,
    // car: { pos, heading, tilt, trail }。seconds: 残る時間
    emit(car, seconds) {
      const o = car.trail;   // 前の位置を覚えておく物
      const moved = Math.hypot(car.pos.x - (o.trailX ?? 1e9), car.pos.z - (o.trailZ ?? 1e9)); if (moved < STEP) return;
      o.trailX = car.pos.x; o.trailZ = car.pos.z; const ch = Math.cos(car.heading), sh = Math.sin(car.heading), last = o.trailPrev || (o.trailPrev = [null, null]);
      SIDES.forEach((lx, k) => {
        v.set(lx, .68, -2.28); if (car.tilt) v.applyQuaternion(car.tilt.quaternion);
        const x = car.pos.x + ch * v.x + sh * v.z, y = car.pos.y + v.y, z = car.pos.z - sh * v.x + ch * v.z, a = last[k]; last[k] = [x, y, z]; if (!a || moved > 14) return;   // 出し直した時はつながない
        const dx = x - a[0], dz = z - a[2], l = Math.hypot(dx, dz); if (l < .05) return; const nx = dz / l * HALF, nz = -dx / l * HALF, q = next * 12;
        pos.set([a[0] - nx, a[1], a[2] - nz, a[0] + nx, a[1], a[2] + nz, x + nx, y, z + nz, x - nx, y, z - nz], q); life[next] = 0; max[next] = seconds; next = (next + 1) % MAX; P.needsUpdate = true;
      });
    },
    update(dt) {
      let any = false, dirty = false;
      for (let i = 0; i < MAX; i++) {
        if (life[i] >= max[i]) { if (life[i] !== 1e9) { life[i] = 1e9; col.fill(0, i * 12, i * 12 + 12); dirty = true; } continue; }
        col.fill(POWER * (1 - life[i] / max[i]), i * 12, i * 12 + 12); life[i] += dt; any = dirty = true;
      }
      if (dirty) C.needsUpdate = true; mesh.visible = any;
    },
  };
}
