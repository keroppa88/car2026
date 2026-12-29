// 舗装した所(待避所・駐車場)のふちの外の、細かい地面(1m 升目)。道わきの粗い三角が舗装に食い込んで、ふちがギザギザになるのを防ぐ。
// ふちの近くは草地、離れるほど林の下草の色。榛名山の実写風で使う
import * as THREE from '../lib/three.module.js';

const REACH = 8, CHUNK = 48;
export function vergeMaker({ shapes, inPoly, edgeDist, H, T, roadAt, EDGE, cuts, inCut, blocked }) {
  const S = THREE.MathUtils.smoothstep;
  const far = (x, z) => { let d = 1e9; for (const A of shapes) if (x > A.x0 - REACH && x < A.x1 + REACH && z > A.z0 - REACH && z < A.z1 + REACH) {
    if (!inPoly(A, x, z)) { d = Math.min(d, edgeDist(A, x, z)); continue; }
    if (!A.holes || !inCut(x, z)) return 0;
    let e = 1e9; for (const C of cuts) if (x > C.x0 && x < C.x1 && z > C.z0 && z < C.z1 && inPoly(C, x, z)) e = Math.min(e, edgeDist(C, x, z)); d = Math.min(d, Math.max(.01, e));   // 舗装から切り抜いた所: 切り抜いた線までの距離
  } return d; };
  const cut = (x, z) => { if (T(x, z) - H(x, z) <= .45) return false; const r = roadAt(x, z); return !!r && r.d < EDGE + 16; };   // 削った崖(コンクリート)には張らない
  const byRoad = (x, z) => { const r = roadAt(x, z); return r ? S(r.d, EDGE + .5, EDGE + 2.6) : 1; };
  return {
    // もとの地面を下げる量
    sink(x, z, deep = .6) { const d = far(x, z); return d <= 0 || d >= REACH || cut(x, z) ? 0 : deep * (1 - S(d, REACH - 3, REACH)) * byRoad(x, z); },
    build(colour, material) {
      const chunks = new Map(), seen = new Set(), memo = new Map();
      const at = (x, z) => { const k = x * 1e5 + z; let p = memo.get(k); if (!p) { const d = far(x, z); memo.set(k, p = [x, H(x, z) - (d > REACH - 1.6 ? .7 * S(d, REACH - 1.6, REACH) : 0) + (d > 0 ? .02 : -.02), z, d, colour(x, z, d)]); } return p; };
      for (const A of shapes) for (let x = Math.floor(A.x0 - REACH); x < A.x1 + REACH; x++) for (let z = Math.floor(A.z0 - REACH); z < A.z1 + REACH; z++) {
        const key = x * 1e5 + z; if (seen.has(key)) continue; seen.add(key); const cx = x + .5, cz = z + .5, d = far(cx, cz); if (d > REACH - .3 || cut(cx, cz) || blocked(cx, cz)) continue;
        const r = roadAt(cx, cz); if (r && r.d < EDGE + .9) continue; const q = [at(x, z), at(x + 1, z), at(x, z + 1), at(x + 1, z + 1)]; if (q.every((p) => p[3] <= 0)) continue;
        const ys = q.map((p) => p[1]); if (Math.max(...ys) - Math.min(...ys) > 4) continue;
        const c = Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK); if (!chunks.has(c)) chunks.set(c, [[], []]); const [v, k] = chunks.get(c);
        for (const p of [q[0], q[2], q[1], q[1], q[2], q[3]]) { v.push(p[0], p[1], p[2]); k.push(...p[4]); }
      }
      return [...chunks.values()].map(([v, k]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, material); m.name = 'akagi-verge'; return m; });
    },
  };
}
