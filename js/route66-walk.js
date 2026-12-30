// ルート66(リアル版): 車を降りて歩く時の、地面の高さと通れない所。建物・看板・標識は見えている形をそのまま壁に、電柱は丸い柱にする。ブッシュは通れる
const SOLID = /^Route66(gas|gasAndChicken|cafe|base|diner|RoadSign|Billboard)$/, C = 4, HALF = 4.5;

// 形を上から見た線にして、升目に分ける(同じ形は 1 回だけ作る)
const plans = new Map();
function plan(geometry) {
  if (plans.has(geometry)) return plans.get(geometry);
  const p = geometry.attributes.position, I = geometry.index, cells = new Map(), n = I ? I.count : p.count, at = (i) => { const k = I ? I.getX(i) : i; return [p.getX(k), p.getY(k), p.getZ(k)]; };
  const edge = (a, b) => {
    const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz); if (l < .02) return;
    const seg = [a[0], a[2], dx, dz, l * l, Math.min(a[1], b[1]), Math.max(a[1], b[1])], seen = new Set();
    for (let k = 0, m = Math.ceil(l / 1.5) + 1; k <= m; k++) for (const u of [-.5, .5]) for (const v of [-.5, .5]) {
      const key = Math.floor((a[0] + dx * k / m + u) / C) * 65536 + Math.floor((a[2] + dz * k / m + v) / C); if (seen.has(key)) continue; seen.add(key);
      if (!cells.has(key)) cells.set(key, []); cells.get(key).push(seg);
    }
  };
  for (let i = 0; i + 2 < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2); if (Math.min(a[1], b[1], c[1]) > 2.4) continue; edge(a, b); edge(b, c); edge(c, a); }   // 頭より上だけの面は関係ない
  if (!geometry.boundingSphere) geometry.computeBoundingSphere(); const s = geometry.boundingSphere, reach = Math.hypot(s.center.x, s.center.z) + s.radius + 1;
  const out = { cells, reach }; plans.set(geometry, out); return out;
}

export function route66Walk(course) {
  const { minX, maxX, minZ, maxZ } = course.gridBounds, solids = [], poles = course.poles;
  course.scenery.traverse((o) => { if (o.isMesh && SOLID.test(o.name)) solids.push(o); });
  const H = (x, z) => { const s = course.surface(x, z), a = Math.abs(s.v); return a < HALF ? Math.max(s.y, s.road - a * .012) : s.y; };   // 舗装の上は舗装の高さ
  return {
    setBlockFrom() {},
    heightAt: H,
    isBlocked(x, z, r) {
      if (x < minX + 2 || x > maxX - 2 || z < minZ + 2 || z > maxZ - 2) return true;
      for (const p of poles) if (Math.abs(p.x - x) < 1 && Math.hypot(p.x - x, p.z - z) < r + .2) return true;
      let y = null;
      for (const o of solids) {
        const X = x - o.position.x, Z = z - o.position.z; if (Math.abs(X) > 260 || Math.abs(Z) > 260) continue;
        const { cells, reach } = plan(o.geometry); if (X * X + Z * Z > reach * reach) continue;
        const c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y), u = X * c - Z * s, v = X * s + Z * c, near = cells.get(Math.floor(u / C) * 65536 + Math.floor(v / C)); if (!near) continue;
        y ??= H(x, z); const foot = y - o.position.y, rr = (r + .05) ** 2;
        for (const [a, b, dx, dz, l2, lo, hi] of near) {
          if (hi < foot + .30 || lo > foot + 1.7) continue;   // またげる高さの物と、頭の上の物は通れる
          const t = Math.max(0, Math.min(1, ((u - a) * dx + (v - b) * dz) / l2));
          if ((a + dx * t - u) ** 2 + (b + dz * t - v) ** 2 < rr) return true;
        }
      }
      return false;
    },
  };
}
