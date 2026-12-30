// 赤城山: 車を降りて歩く時の、地面の高さと通れない所。壁は車の当たり判定(colliders)と同じ物を、上から見た線にして使う
import * as THREE from '../lib/three.module.js';

export function akagiWalk(course) {
  const { minX, maxX, minZ, maxZ } = course.gridBounds, C = 8, cells = new Map(), A = new THREE.Vector3(), H = course.groundHeightAt;
  const edge = (a, b) => {
    const lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y), l = Math.hypot(b.x - a.x, b.z - a.z); if (l < .02) return;
    const seg = [a.x, a.z, b.x - a.x, b.z - a.z, l * l, lo, hi], seen = new Set();
    for (let k = 0, n = Math.ceil(l / 3) + 1; k <= n; k++) for (const u of [-1, 1]) for (const v of [-1, 1]) {
      const key = Math.floor((a.x + seg[2] * k / n + u) / C) * 65536 + Math.floor((a.z + seg[3] * k / n + v) / C); if (seen.has(key)) continue; seen.add(key);
      if (!cells.has(key)) cells.set(key, []); cells.get(key).push(seg);
    }
  };
  for (const root of course.colliders) {
    root.updateWorldMatrix(true, true);
    root.traverse((m) => {
      const p = m.isMesh && m.geometry?.attributes.position; if (!p) return;
      const at = Array.from({ length: p.count }, (_, i) => A.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).clone()), I = m.geometry.index;
      for (let i = 0, n = I ? I.count : p.count; i + 2 < n; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => at[I ? I.getX(i + k) : i + k]); edge(a, b); edge(b, c); edge(c, a); }
    });
  }
  // 舗装は地面の格子より 5cm 高い。道の上では、その分だけ足を上げる(道の端の 40cm でなだらかに戻す)
  const route = course.route, half = course.roadHalf ?? 3.5, near = new Map(), R = 16;
  route.forEach((p, i) => { const key = Math.floor(p.x / R) * 65536 + Math.floor(p.z / R); if (!near.has(key)) near.set(key, []); near.get(key).push(i); });
  const lift = (x, z) => {
    let best = Infinity; const a = Math.floor(x / R), b = Math.floor(z / R);
    for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const i of near.get((a + u) * 65536 + b + v) ?? []) {
      const p = route[i], q = route[i + 1] ?? p, dx = q.x - p.x, dz = q.z - p.z, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / l)) : 0;
      best = Math.min(best, (p.x + dx * t - x) ** 2 + (p.z + dz * t - z) ** 2);
    }
    return .05 * Math.max(0, Math.min(1, (half - Math.sqrt(best)) / .4));
  };
  // 白線は走る時のちらつき止めで手前に描いてある。奥行きを書かないようにして、歩く人の足の上に出ないようにする
  course.group.traverse((o) => { if (o.isMesh && /^Gunma(Center|Edge)Line$/.test(o.name)) o.material.depthWrite = false; });
  return {
    setBlockFrom() {},   // 動かない物だけ
    heightAt: (x, z) => H(x, z) + lift(x, z),
    isBlocked(x, z, r) {
      if (x < minX + 2 || x > maxX - 2 || z < minZ + 2 || z > maxZ - 2) return true;
      const near = cells.get(Math.floor(x / C) * 65536 + Math.floor(z / C)); if (!near) return false;
      const y = H(x, z), rr = (r + .05) ** 2;
      for (const [a, b, dx, dz, l2, lo, hi] of near) {
        if (hi < y + .30 || lo > y + 1.7) continue;   // またげる高さの物と、頭の上の物は通れる
        const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / l2));
        if ((a + dx * t - x) ** 2 + (b + dz * t - z) ** 2 < rr) return true;
      }
      return false;
    },
  };
}
