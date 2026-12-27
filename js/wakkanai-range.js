// 稚内: 自車から離れた物は描かない。海は、今いる所から地形ごしに見えない時は描かない。
// 山(地面のタイル)と利尻富士は、遠くの景色なのでそのまま残す。
// 表示・非表示はほかの処理が visible で切り替えているので、ここでは layers を使って重ねて絞る。
import * as T from '../lib/three.module.js';
import { split } from './shonan-range.js?v=5';

// 物の大きさ(半径 m)ごとの、描く距離。高い物(風車・塔)は遠くの目印なので長め
const reach = (r, tall) => tall > 25 ? 5000 : r < 12 ? 450 : r < 30 ? 800 : 1500;
const BIG = /^(Quay apron|Quay edge|Concrete walls|Tide line|Breakwaters)$/;   // 港ぜんたいで 1 つの塊なので、区画に分ける

export function wakkanaiRange(root, { h, lake, land, seas }) {
  root.updateMatrixWorld(true);
  const items = [], always = [], ground = new Set(land), skip = new Set(seas), box = new T.Box3(), size = new T.Vector3();
  function add(o, range, cast) {
    if (o.isInstancedMesh) { const n = o.count; o.count = o.instanceMatrix.count; o.computeBoundingBox(); box.copy(o.boundingBox); o.count = n; }
    else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox); }
    box.applyMatrix4(o.matrixWorld); if (box.isEmpty()) return;
    box.getSize(size); const r = Math.hypot(size.x, size.z) / 2;
    items.push({ o, x: (box.min.x + box.max.x) / 2, z: (box.min.z + box.max.z) / 2, r, range: range || reach(r, size.y), cast, on: true });
  }
  const list = []; root.traverse((o) => { if (o.isMesh) list.push(o); });
  for (const o of list) {
    const m = [].concat(o.material)[0];
    if (ground.has(o)) continue;                       // 地面のタイル
    if (skip.has(o) || m.visible === false || m.isShaderMaterial) continue;
    if (BIG.test(o.name)) {
      const parts = split(o, 512); if (!parts) continue;
      o.geometry.dispose(); o.geometry = new T.BufferGeometry(); o.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(0), 3)); o.geometry.boundingSphere = new T.Sphere(new T.Vector3(), 0);
      for (const p of parts) { o.add(p); p.updateMatrixWorld(true); add(p, 2200, false); }
      continue;
    }
    const cast = m.isMeshLambertMaterial && !m.transparent && !o.renderOrder && !/water|people|smoke/i.test(o.name);
    if (!o.frustumCulled) { if (cast && /parked|trees/.test(o.name)) always.push(o); continue; }   // 近くの分だけを自分で選んでいる物
    if (o.renderOrder > 0 && !m.transparent) { add(o, 700, false); continue; }   // 道路の面(昼の距離は streets 側と同じ)
    if (o.isInstancedMesh && m.isMeshBasicMaterial) continue;   // 夜の明かり
    add(o, o.userData.reach || (o.name === 'Wakkanai inland water' ? 2600 : 0), cast);   // reach: 物ごとに決めた距離(金網など)
  }

  // ---- 海が見えるか ---- まわり 96 方向に高さの表をたどり、陸に隠れない海があるかを調べる(16 m 進むごと)
  const DIRS = 96, open = new Uint8Array(DIRS), last = new T.Vector3(1e9, 0, 0), f = new T.Vector3();
  function survey(p) {
    const eye = Math.max(p.y, 1) + 1.5;
    for (let a = 0; a < DIRS; a++) {
      const t = a / DIRS * Math.PI * 2, sx = Math.sin(t), sz = Math.cos(t); let top = -1e9, seen = 0;
      for (let d = 24; d < 9000; d += Math.max(16, d * .06)) {
        const i = Math.round((p.x + sx * d) / 16 + 600), j = Math.round((p.z + sz * d) / 16 + 400);
        if (i < 0 || j < 0 || i > 1200 || j > 800) { seen = -eye / 9000 >= top ? 1 : 0; break; }
        const k = i + j * 1201, y = h[k];
        if (y <= 0 && !lake.has(k)) { if (-eye / d >= top) { seen = 1; break; } }
        else top = Math.max(top, (y - 1.5 - eye) / d);   // 1.5 m 低く見積もり、消しすぎないように
      }
      open[a] = seen;
    }
  }
  function seaSeen(camera, all) {
    const p = camera.position; if (all) return true;
    if (last.distanceToSquared(p) > 256) { last.copy(p); survey(p); }
    camera.getWorldDirection(f); if (Math.abs(f.y) > .7) return open.includes(1);
    const yaw = Math.atan2(f.x, f.z), half = Math.atan(1 / camera.projectionMatrix.elements[0]) / Math.max(.5, Math.hypot(f.x, f.z)) + .12;
    for (let a = 0; a < DIRS; a++) if (open[a]) { const t = Math.abs((a / DIRS * Math.PI * 2 - yaw + Math.PI * 5) % (Math.PI * 2) - Math.PI); if (t < half) return true; }
    return false;
  }
  return {
    // all: 高い所から見下ろす時は全部。mirror: バックミラーには後ろの海も映る
    // night: 暗くて見えないので、描く距離を半分に(高い塔・風車は残す)
    update(camera, mirror, all, night) {
      const { x, y, z } = camera.position, far = 1 + Math.max(0, y - 60) / 60; let shown = 0;   // 目線が高いほど遠くまで
      for (const i of items) {
        const on = all || Math.hypot(i.x - x, i.z - z) - i.r < i.range * far * (night && i.range < 5000 ? .5 : 1);
        if (on !== i.on) { i.on = on; i.o.layers.mask = on ? 1 : 0; } if (on) shown++;
      }
      const sea = seaSeen(camera, all || mirror); for (const o of seas) o.visible = sea;
      document.body.dataset.wakkanaiShown = shown + '/' + items.length + (sea ? ' 海' : '');
    },
    casters: (focus, radius) => [...items.filter((i) => i.cast && i.on && Math.hypot(i.x - focus.x, i.z - focus.z) - i.r < radius).map((i) => i.o), ...always.filter((o) => o.count > 0)],
  };
}
