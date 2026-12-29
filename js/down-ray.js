// 真下へのレイ(路面の高さ調べ)と、短い横向きのレイ(壁との当たり。SHORT m まで)を速くする。三角形を升目に分けておき、その升の三角形だけを調べる。動かない面専用
import * as T from '../lib/three.module.js';
const CELL = 24, SHORT = 60;
export function quickDown(mesh) {
  if (mesh.userData.quick) return true;   // もう速い物(tokyo-chunks.js の支えの面)
  const g = mesh.geometry, P = g.attributes.position, ix = g.index, slow = mesh.raycast.bind(mesh); if (!P || mesh.isInstancedMesh || mesh.isSkinnedMesh || Array.isArray(mesh.material)) return false;
  mesh.updateWorldMatrix(true, false); const M = mesh.matrixWorld.clone(), n = (ix ? ix.count : P.count) / 3, W = new Float32Array(n * 9), v = new T.Vector3(), grid = new Map(), wide = [];
  for (let i = 0; i < n * 3; i++) v.fromBufferAttribute(P, ix ? ix.getX(i) : i).applyMatrix4(M).toArray(W, i * 3);
  for (let f = 0; f < n; f++) {
    const o = f * 9, x0 = Math.floor(Math.min(W[o], W[o + 3], W[o + 6]) / CELL), x1 = Math.floor(Math.max(W[o], W[o + 3], W[o + 6]) / CELL), z0 = Math.floor(Math.min(W[o + 2], W[o + 5], W[o + 8]) / CELL), z1 = Math.floor(Math.max(W[o + 2], W[o + 5], W[o + 8]) / CELL);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 400) { wide.push(f); continue; }
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i * 65536 + j; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(f); }
  }
  const A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), H = new T.Vector3(), side = mesh.material.side;
  mesh.raycast = (rc, hits) => {
    const { origin: o, direction: d } = rc.ray; if (d.y > -.99999 && rc.far > SHORT || !mesh.matrixWorld.equals(M) || mesh.material.side !== side) return slow(rc, hits);
    const test = (f) => {
      A.fromArray(W, f * 9); B.fromArray(W, f * 9 + 3); C.fromArray(W, f * 9 + 6);
      const hit = side === T.BackSide ? rc.ray.intersectTriangle(C, B, A, true, H) : rc.ray.intersectTriangle(A, B, C, side === T.FrontSide, H); if (!hit) return;
      const distance = o.distanceTo(H); if (distance < rc.near || distance > rc.far) return;
      const [a, b, c] = [0, 1, 2].map((q) => ix ? ix.getX(f * 3 + q) : f * 3 + q), normal = new T.Vector3(); T.Triangle.getNormal(new T.Vector3().fromBufferAttribute(P, a), new T.Vector3().fromBufferAttribute(P, b), new T.Vector3().fromBufferAttribute(P, c), normal);
      hits.push({ distance, point: H.clone(), object: mesh, face: { a, b, c, normal, materialIndex: 0 }, faceIndex: f });
    };
    if (d.y > -.99999) {   // 横向き: レイの通る升の三角形だけ
      const u = o.x + d.x * rc.far, w = o.z + d.z * rc.far, x1 = Math.floor(Math.max(o.x, u) / CELL), z0 = Math.floor(Math.min(o.z, w) / CELL), z1 = Math.floor(Math.max(o.z, w) / CELL), found = new Set(wide);
      for (let i = Math.floor(Math.min(o.x, u) / CELL); i <= x1; i++) for (let j = z0; j <= z1; j++) for (const f of grid.get(i * 65536 + j) || []) found.add(f);
      for (const f of found) test(f); return;
    }
    for (const f of grid.get(Math.floor(o.x / CELL) * 65536 + Math.floor(o.z / CELL)) || []) test(f); for (const f of wide) test(f);
  };
  mesh.raycast.slow = slow; return true;
}
