// 湘南: 見える範囲だけ描く。長い 1 つの塊(柵・縁石など)を小さな区画に分け、
// カメラの向きに対して「前 ○m・後ろ ○m」に入る区画だけを出す(横は画面の外なら自動で省かれる)。
import * as T from '../lib/three.module.js';

// [前, 後ろ, 区画の大きさ, 影を落とすか](m)。後ろは影とバックミラーのためだけに少し残す
const RULES = {
  rail: [280, 20, 160, true],        // 歩道・海沿いの柵
  'shonan-curbs': [450, 20, 160, false],
  'median-hedges': [700, 30, 240, true],
  'shonan-foam': [1200, 30, 320, false],
  'shonan-seawalls': [1500, 40, 320, true],
  'shonan-lamps': [700, 40, 240, true],
  woods: [2200, 60, 320, true],
  building: [6000, 90, 480, true],
  ground: [1500, 40, 0, false],      // 地面。目線が高いほど遠くまで(下で足す)
  thicket: [480, 40, 0, true], pines: [900, 50, 0, true], island: [5000, 60, 0, true],   // island: 江の島の木(遠くから見える)
  net: [600, 20, 0, false], steel: [400, 20, 0, true],
  group: [600, 30, 0, true],         // 船・踏切など
  small: [500, 30, 240, true],       // 線路まわりのほか
};
const TREES = new Set(['woods', 'thicket', 'pines', 'island', 'median-hedges']);
const RAIL_COLOURS = new Set([0xd9dcdd, 0xc3cbd1]);
function kind(o) {
  if (o.name === 'shonan-surface') return 'ground';
  if (o.name === 'shonan-lamp-pools' || o.name === 'shonan-water' || o.name === 'sea-merged' || o.name === 'mountains') return null;   // 水平線まで要る物はそのまま
  if (RULES[o.name]) return o.name;
  if (o.name === 'street-trees') return 'woods';
  if (o.name === 'coast-thicket' || o.name === 'coast-fence') return o.userData.range;
  if (/^(enoden|rail)-/.test(o.name)) return 'small';
  if (o.name === 'shop-buildings' || o.name === 'sea-candle') return 'building';
  if (!o.name && RAIL_COLOURS.has(o.material?.color?.getHex?.())) return 'rail';
  return o.isMesh && !o.name ? 'building' : null;
}

export function split(mesh, size) {
  const g = mesh.geometry, index = g.index?.array, P = g.attributes.position, n = (index ? index.length : P.count) / 3, cells = new Map();
  for (let i = 0; i < n; i++) {
    const a = index ? index[i * 3] : i * 3, id = Math.floor(P.getX(a) / size) + ',' + Math.floor(P.getZ(a) / size);
    let c = cells.get(id); if (!c) cells.set(id, c = []); c.push(i);
  }
  if (cells.size < 2) return null;
  const parts = [];
  for (const list of cells.values()) {
    const geo = new T.BufferGeometry(), from = [], to = new Map(), order = [];
    for (const i of list) for (let k = 0; k < 3; k++) {
      const v = index ? index[i * 3 + k] : i * 3 + k; let q = to.get(v);
      if (q === undefined) { q = from.length; to.set(v, q); from.push(v); } order.push(q);
    }
    for (const [name, A] of Object.entries(g.attributes)) {
      const s = A.itemSize, src = A.array, out = new src.constructor(from.length * s);
      from.forEach((v, q) => { for (let k = 0; k < s; k++) out[q * s + k] = src[v * s + k]; });
      geo.setAttribute(name, new T.BufferAttribute(out, s, A.normalized));
    }
    if (index) geo.setIndex(order);
    const m = new T.Mesh(geo, mesh.material); m.name = mesh.name; m.renderOrder = mesh.renderOrder; m.matrixAutoUpdate = false; m.receiveShadow = mesh.receiveShadow; m.castShadow = mesh.castShadow;
    parts.push(m);
  }
  return parts;
}

// 海と川: 小さい板が 260 枚以上あるので、2 km ごとにまとめて、描く回数を減らす
function mergeWater(city) {
  const cells = new Map();
  for (const o of [...city.children]) {
    if (o.name !== 'shonan-water' || !Array.isArray(o.material) || !o.visible) continue;
    const g = o.geometry, idx = g.index?.array, all = idx ? idx.length : g.attributes.position.count, groups = g.groups.length ? g.groups : [{ start: 0, count: all, materialIndex: 0 }];
    o.updateMatrixWorld(true); const P = new T.Vector3();
    for (const q of groups) {
      const mat = o.material[q.materialIndex ?? 0]; if (!mat || !q.count) continue;
      const names = Object.keys(g.attributes).sort(), key = Math.floor(o.geometry.boundingSphere?.center.x / 2048 || 0) + ',' + mat.uuid + ',' + names.join(), first = P.fromBufferAttribute(g.attributes.position, idx ? idx[q.start] : q.start).applyMatrix4(o.matrixWorld);
      const id = Math.floor(first.x / 2048) + ',' + Math.floor(first.z / 2048) + key.slice(key.indexOf(','));
      let c = cells.get(id); if (!c) cells.set(id, c = { mat, order: o.renderOrder, data: Object.fromEntries(names.map((n) => [n, { v: [], s: g.attributes[n].itemSize }])) });
      for (let i = q.start; i < Math.min(all, q.start + q.count); i++) {
        const v = idx ? idx[i] : i;
        for (const n of names) { const A = g.attributes[n]; if (n === 'position') { P.fromBufferAttribute(A, v).applyMatrix4(o.matrixWorld); c.data[n].v.push(P.x, P.y, P.z); } else for (let k = 0; k < A.itemSize; k++) c.data[n].v.push(A.array[v * A.itemSize + k] / (A.normalized ? 255 : 1)); }
      }
    }
    o.visible = false;
  }
  for (const c of cells.values()) {
    const geo = new T.BufferGeometry(); for (const [n, { v, s }] of Object.entries(c.data)) geo.setAttribute(n, new T.Float32BufferAttribute(v, s));
    const m = new T.Mesh(geo, c.mat); m.name = 'sea-merged'; m.renderOrder = c.order; m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; city.add(m);
  }
}

// 夜は暗くて見えないので、描く距離を短く。明かりのつく建物は長めに残す
const NIGHT = { building: .4, ground: 1, island: .5 };

export function rangeCity(city) {
  const items = []; mergeWater(city); city.updateMatrixWorld(true);
  const box = new T.Box3(), size = new T.Vector3();
  const add = (o, name) => {
    box.setFromObject(o); if (box.isEmpty()) return;
    const c = box.getCenter(new T.Vector3()); box.getSize(size);
    const [ahead, behind, , cast] = RULES[name];
    items.push({ o, x: c.x, z: c.z, r: Math.hypot(size.x, size.z) / 2, ahead, behind, cast, dim: NIGHT[name] ?? .5, ground: name === 'ground', tall: name === 'building', tree: TREES.has(name) });
  };
  for (const o of [...city.children]) {
    if (o.isGroup) { if (/^(boat-|rail-crossing)/.test(o.name)) add(o, 'group'); continue; }
    if (!o.isMesh) continue;
    const name = kind(o); if (!name) continue;
    if (o.isInstancedMesh) { o.computeBoundingSphere(); o.boundingSphere.radius += 14; o.frustumCulled = true; items.push({ o, x: o.boundingSphere.center.x, z: o.boundingSphere.center.z, r: o.boundingSphere.radius, ahead: RULES[name][0], dim: NIGHT[name] ?? .5, behind: RULES[name][1], cast: true, tree: TREES.has(name) }); continue; }
    const cell = RULES[name][2], plain = !Array.isArray(o.material) && !o.geometry.groups.length && !Object.values(o.geometry.attributes).some((a) => a.isInterleavedBufferAttribute);
    const parts = cell && plain ? split(o, cell) : null;
    if (parts) {   // 元の物は入れ物として残す(夜の明かりなど、ほかの所から表示を切り替えるため)
      o.geometry.dispose(); o.geometry = new T.BufferGeometry(); o.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(0), 3)); o.frustumCulled = true;
      o.geometry.boundingSphere = new T.Sphere(new T.Vector3(), 0);
      for (const m of parts) { o.add(m); m.updateMatrixWorld(true); add(m, name); }
    } else { o.frustumCulled = true; add(o, name); }
  }
  // 動かない物は、毎回の位置計算からも外す
  for (const { o } of items) o.traverse((q) => { q.matrixWorldAutoUpdate = false; });
  const f = new T.Vector3();
  let shown = 0;
  return {
    // mirror: バックミラーを出している間は、後ろも残す。all: 地図など全体を見る時
    update(camera, mirror = false, all = false, night = false) {
      camera.getWorldDirection(f); const l = Math.hypot(f.x, f.z) || 1, fx = f.x / l, fz = f.z / l, { x, y, z } = camera.position;
      const open = !!globalThis.__devTool?.on;   // 開発ツール(U)を開いている間は、全部の木を出す
      const down = f.y < -.75, high = Math.max(0, y - 4); shown = 0;   // 真下を見る時は前後の区別をしない
      for (const i of items) {
        const dx = i.x - x, dz = i.z - z, d = Math.hypot(dx, dz) - i.r;
        const far = i.ahead * (night ? i.dim : 1) + (i.ground || i.tall ? high * 60 : high * 8);
        i.o.visible = all || (open && i.tree) || (d < far && (down || dx * fx + dz * fz > -(mirror ? Math.max(i.behind, 220) : i.behind + high) - i.r));
        if (i.o.visible) shown++;
      }
      document.body.dataset.shonanShown = shown + '/' + items.length;
    },
    // 影の地図に描く物(focus から radius m 以内。見えていない区画も影は落とす)
    casters: (focus, radius) => items.filter((i) => i.cast && Math.hypot(i.x - focus.x, i.z - focus.z) - i.r < radius).map((i) => i.o),
  };
}
