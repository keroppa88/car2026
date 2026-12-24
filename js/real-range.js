// 実写風画面(real-film.js)を、専用の部品がないマップで使う時の共通部品。
// 影を落とす「動かない物」を自動で集める。地面・道路の面(名前で見分ける)・透ける物・空・車は外す。
import * as T from '../lib/three.module.js';

export function autoCasters(scene, moving) {
  let items = null, count = -1;
  const box = new T.Box3(), size = new T.Vector3();
  function collect() {
    items = []; const skip = new Set(moving());
    const walk = (o) => {
      if (skip.has(o)) return;
      if (o.isMesh && o.geometry?.attributes.position) {
        const m = [].concat(o.material)[0];
        if (m && !/Road|Shoulder|Grass|Line$|Ground|ground|lake|water/.test((m.name || '') + ' ' + o.name) && !m.transparent && m.depthWrite && m.visible !== false && !m.isShaderMaterial && m.side !== T.BackSide) {
          if (o.isInstancedMesh) { o.computeBoundingBox(); box.copy(o.boundingBox); } else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox); }
          box.applyMatrix4(o.matrixWorld); box.getSize(size); const r = Math.hypot(size.x, size.z) / 2;
          // 平たい物(路面)と、大きすぎる塊(地形ぜんたい)は影を落とさない
          if (!box.isEmpty() && size.y > .6 && r < 1200) items.push({ o, x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, r });
        }
      }
      for (const c of o.children) walk(c);
    };
    walk(scene);
  }
  return (focus, radius) => {
    let n = 0; for (const c of scene.children) n += 1 + c.children.length;   // 読み込みが進んで物が増えたら、集め直す
    if (n !== count) { count = n; collect(); }
    return items.filter((i) => i.o.visible && Math.hypot(i.x - focus.x, i.z - focus.z) - i.r < radius).map((i) => i.o);
  };
}
