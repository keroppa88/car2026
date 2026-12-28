// TOKYO: 車を降りて歩く時の、地面の高さと通れない所。街の当たり判定に、走る車・駐車の車を足した物
import * as T from '../lib/three.module.js';
export function tokyoWalk(city, life, floors) {
  const ray = new T.Raycaster(), down = new T.Vector3(0, -1, 0), from = new T.Vector3(), hits = [];
  const heightAt = (x, z) => { ray.set(from.set(x, 3, z), down); ray.far = 20; hits.length = 0; for (const m of floors) m.raycast(ray, hits); let y = -1e9; for (const h of hits) y = Math.max(y, h.point.y); return y > -1e8 ? y : 0; };   // 車と同じ面(車道と歩道)
  return {
    heightAt, setBlockFrom: (x, z) => city.setBlockFrom?.(x, z),
    isBlocked(x, z, r = .25) {
      if (city.isBlocked(x, z, r)) return true;
      for (const o of life.solid(x, z)) { const s = Math.sin(o.heading), c = Math.cos(o.heading), a = x - o.x, b = z - o.z; if (Math.abs(a * s + b * c) < o.halfL + r && Math.abs(a * c - b * s) < o.halfW + r) return true; }
      return false;
    },
  };
}
