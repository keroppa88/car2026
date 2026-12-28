// TOKYO: 見える範囲だけ描く。大きい 1 つの塊を区画に分け、遠い区画・後ろの区画を出さない(湘南の shonan-range.js と同じ考え方)
import * as T from '../lib/three.module.js';
import { split } from './shonan-range.js?v=6';
import { seeTokyo } from './tokyo-seen.js?v=9';
// [前, 後ろ, 区画の大きさ, 影を落とすか](m)
export const RULES = { 'tokyo-bldg': [900, 60, 0, true], 'tokyo-tower': [3600, 60, 0, true], 'tokyo-honganji': [900, 60, 0, true], 'plateau-landmarks': [4200, 60, 640, true], 'plateau-detail': [420, 40, 320, false], 'tokyo-chuo': [2600, 60, 0, true], 'tokyo-yaesu': [800, 60, 0, true], 'tokyo-ginza': [1100, 60, 0, true], 'tokyo-nihonbashi': [380, 60, 0, true], 'tokyo-palace': [900, 80, 400, true], 'tokyo-fence': [230, 20, 160, true], 'tokyo-beds': [700, 30, 320, false], 'tokyo-pillars': [1100, 40, 0, true], 'pwalk-top': [750, 40, 320, false], 'pwalk-curb': [320, 20, 240, false],
  'tokyoeki-markings': [1400, 50, 400, false], shutoko: [2200, 60, 400, true], 'shutoko-road': [1500, 60, 400, false], 'shutoko-line': [900, 40, 400, false], rail: [800, 50, 400, true], 'rail-track': [360, 40, 240, false], lines: [520, 30, 320, false], other: [1300, 50, 400, true] };
const KEEP = /ground|^shutoko-(trench|tunnel|cover)|^pwalk-support|^tokyo-(trees|shrubs|street)|palace-water|water|mountains/;
export function kind(o) {
  if (KEEP.test(o.name) || o.isInstancedMesh || o.userData.ground || o.material?.colorWrite === false || o.material?.visible === false || o.material?.transparent || o.renderOrder < -1.75 || o.userData.under) return null;
  if (o.name === 'tokyoeki-markings' && /^(e9e9e6|d9b23a)$/.test(o.material.color.getHexString())) return 'lines'; if (RULES[o.name]) return o.name; if (/^rail-(steel|ballast)/.test(o.name)) return 'rail-track'; if (/^rail-/.test(o.name)) return 'rail'; return 'other';
}
// ready: 先に作った「さえぎる物」の表。その時は、描く物は地区ごとに add / drop で出し入れする(tokyo-chunks.js)
export function rangeTokyo(city, data, ready = null) {
  const items = [], box = new T.Box3(), size = new T.Vector3(), c = new T.Vector3(); city.updateMatrixWorld(true);
  const item = (o, name, box) => { box.getCenter(c); box.getSize(size); const [ahead, behind, , cast] = RULES[name], tall = /bldg|tower|landmarks|chuo/.test(name); return { o, name, see: true, none: false, x: c.x, z: c.z, r: Math.hypot(size.x, size.z) / 2, ahead, behind, cast: cast && size.y > .5, tall, dim: tall ? .6 : .55 }; };
  const add = (o, name) => { box.setFromObject(o); if (!box.isEmpty()) items.push(item(o, name, box)); };
  for (const o of [...city.children]) {
    if (!o.isMesh || o.userData.chunk) continue; const name = kind(o); if (!name) continue;
    const cell = RULES[name][2], plain = !Array.isArray(o.material) && !o.geometry.groups.length, parts = cell && plain ? split(o, cell) : null;
    if (parts) { o.geometry.dispose(); o.geometry = new T.BufferGeometry(); o.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(0), 3)); o.geometry.boundingSphere = new T.Sphere(new T.Vector3(), 0); for (const m of parts) { m.userData = { ...o.userData }; o.add(m); m.updateMatrixWorld(true); add(m, name); } }
    else add(o, name);
  }
  for (const { o } of items) o.traverse((q) => { q.matrixWorldAutoUpdate = false; });
  const f = new T.Vector3(), sight = seeTokyo(items, data, city.children.filter((o) => /^shutoko-(trench|tunnel|cover)/.test(o.name)), ready); globalThis.__sight = sight;
  return {
    sight,
    add(o, name, box, made) { const i = item(o, name, box); items.push(i); sight.add(i, made); return i; },
    drop(list) { const dead = new Set(list); sight.drop(list); for (let k = items.length - 1; k >= 0; k--) if (dead.has(items[k])) items.splice(k, 1); },
    update(camera, mirror = false, all = false, night = false) {
      camera.getWorldDirection(f); const l = Math.hypot(f.x, f.z) || 1, fx = f.x / l, fz = f.z / l, { x, y, z } = camera.position, down = f.y < -.75, high = Math.max(0, y - 4); let n = 0;
      if (all) sight.all(); else sight.update(camera.position);
      for (const i of items) { const dx = i.x - x, dz = i.z - z, d = Math.hypot(dx, dz) - i.r; i.o.visible = all || (!i.none && d < i.ahead * (night ? i.dim : 1) + (i.tall ? high * 60 : high * 14) && (down || dx * fx + dz * fz > -(mirror ? Math.max(i.behind, 220) : i.behind + high) - i.r)); if (i.o.visible) n++; }
      document.body.dataset.tokyoShown = n + '/' + items.length;
    },
    casters: (focus, radius) => items.filter((i) => i.cast && Math.hypot(i.x - focus.x, i.z - focus.z) - i.r < radius).map((i) => i.whole || i.o),
  };
}
