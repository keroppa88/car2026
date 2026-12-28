// TOKYO: 48 の地区のうち、いる所のまわりだけを読み込んで出す。離れた地区は片づける。ファイルは tools/tokyo_tidy/bake.py で作る
import { deep } from './tokyo-holes.js?v=1';
import * as T from '../lib/three.module.js';
import { GX, GZ, NX, NZ, cellRect } from './tokyo-group.js?v=1';
const NEAR = 900, FARTHER = 1250, BUDGET = 3.5;   // 読み込む近さ m、片づける遠さ m、1 コマに使う時間 ms
export function openTokyo(city, dir, index, grid, material) {
  const worker = new Worker(new URL('./tokyo-chunk-worker.js?v=1', import.meta.url), { type: 'module' }), wait = new Map(); let serial = 0, range = null;
  worker.onmessage = ({ data }) => { const w = wait.get(data.id); wait.delete(data.id); data.error ? w.no(new Error(data.error)) : w.ok(data); };
  worker.onerror = (e) => { for (const w of wait.values()) w.no(new Error(e.message || 'worker')); wait.clear(); };
  const load = (name) => new Promise((ok, no) => { const id = ++serial; wait.set(id, { ok, no }); worker.postMessage({ id, url: new URL(`${dir}/${name}.gz?v=${index.files[name]}`, location.href).href, grid }); });
  const mats = index.mats.map(material), cells = new Map(), jobs = [], box = new T.Box3();
  // 歩道の支えの面: 読み込んである地区の表から、真下の高さだけ答える 1 つの物
  const support = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ visible: false, side: T.DoubleSide, name: 'M06_Steel_Smoke' })); support.name = 'pwalk-support'; support.userData = { noLift: true, quick: true, chunk: true }; city.add(support);
  const downs = new Set(), up = new T.Vector3(0, 1, 0);
  support.raycast = (rc, hits) => {
    const { origin: o, direction: d } = rc.ray; if (d.y > -.99999) return; const x = o.x, z = o.z, key = Math.floor(x / 24) * 65536 + Math.floor(z / 24);
    for (const { W, map, refs } of downs) { const e = map.get(key); if (!e) continue; for (let i = e[0]; i < e[1]; i++) { const f = refs[i], k = f * 9, ax = W[k], az = W[k + 2], bx = W[k + 3] - ax, bz = W[k + 5] - az, cx = W[k + 6] - ax, cz = W[k + 8] - az, D = bx * cz - cx * bz; if (Math.abs(D) < 1e-9) continue; const px = x - ax, pz = z - az, u = (px * cz - cx * pz) / D, v = (bx * pz - px * bz) / D; if (u < 0 || v < 0 || u + v > 1) continue;
      const y = W[k + 1] + (W[k + 4] - W[k + 1]) * u + (W[k + 7] - W[k + 1]) * v, distance = o.y - y; if (distance < rc.near || distance > rc.far) continue; const by = W[k + 4] - W[k + 1], cy = W[k + 7] - W[k + 1], n = new T.Vector3(by * cz - bz * cy, bz * cx - bx * cz, bx * cy - by * cx).normalize(); hits.push({ distance, point: new T.Vector3(x, y, z), object: support, face: { a: 0, b: 0, c: 0, normal: n.lengthSq() ? n : up, materialIndex: 0 }, faceIndex: f }); } }
  };
  function make(m, cell) {
    if (m.down) { const { W, keys, refs } = m.down, map = new Map(); for (let i = 0; i + 1 < keys.length; i += 2) map.set(keys[i], [keys[i + 1], i + 3 < keys.length ? keys[i + 3] : keys[keys.length - 1]]); const d = { W, map, refs }; downs.add(d); cell?.downs.push(d); return; }
    const g = new T.BufferGeometry(); for (const [k, a] of Object.entries(m.attrs)) g.setAttribute(k, new T.BufferAttribute(a, k === 'normal' || k === 'color' ? 4 : k === 'position' ? 3 : a.length / (m.attrs.position.length / 3), k === 'normal' || k === 'color')); if (m.index) g.setIndex(new T.BufferAttribute(m.index, 1));
    box.min.fromArray(m.box, 0); box.max.fromArray(m.box, 3); g.boundingBox = box.clone(); g.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const o = new T.Mesh(g, mats[m.m]); o.name = m.n; o.renderOrder = m.r; o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; o.userData = { noLift: true, chunk: true }; deep(o); city.add(o); o.updateMatrixWorld(true);
    if (m.k) { o.visible = false; const it = range.add(o, m.k, box, m.group); if (cell) cell.items.push(it); } else if (cell) cell.plain.push(o);
  }
  function drop(cell) { range.drop(cell.items); for (const { o } of cell.items) { city.remove(o); o.geometry.dispose(); } for (const o of cell.plain) { city.remove(o); o.geometry.dispose(); } for (const d of cell.downs) downs.delete(d); cell.items = []; cell.plain = []; cell.downs = []; }
  const far = (i, j, x, z) => { const [a, b, c, d] = cellRect(i, j); return Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - z, 0, z - d)); };
  function open(i, j) {
    const name = i + '_' + j; if (cells.has(name) || !index.files[name]) return cells.get(name)?.done; const cell = { name, i, j, items: [], plain: [], downs: [], gone: false, ready: false }; cells.set(name, cell);
    return cell.done = load(name).then(({ meshes }) => new Promise((ok) => { for (const m of meshes) jobs.push(() => { if (!cell.gone) make(m, cell); }); jobs.push(() => { cell.ready = true; ok(); }); })).catch((e) => { console.warn('[tokyo-chunks]', name, e); cells.delete(name); });
  }
  let px = 1e9, pz = 1e9, pr = 0, late = 0;
  const api = {
    support, cells, stat: { ms: 0, loaded: 0 },
    // どこからでも要る物と、はじめの場所のまわり
    async start(r, x, z) { range = r; const base = await load('base'); for (const m of base.meshes) make(m, null); const list = []; for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) if (far(i, j, x, z) < NEAR) list.push(open(i, j)); const all = Promise.all(list); let run = true; all.then(() => { run = false; }); while (run) { while (jobs.length) jobs.shift()(); await new Promise((k) => setTimeout(k, 0)); } await all; api.count(); },
    count() { let n = 0; for (const c of cells.values()) if (c.ready) n++; api.stat.loaded = n; document.body.dataset.tokyoCells = n + '/' + cells.size; },
    // 毎コマ: 近い地区を頼み、できた物を少しずつ置く
    update({ x, y, z }) {
      const t0 = performance.now(); while (jobs.length && performance.now() - t0 < (y > 60 ? 12 : BUDGET)) jobs.shift()();
      const high = Math.min(5000, Math.max(0, y - 25) * 12), now = performance.now(); if (Math.hypot(x - px, z - pz) < 15 && Math.abs(high - pr) < 60 && now < late) { api.stat.ms = Math.max(api.stat.ms * .99, now - t0); return; } px = x; pz = z; pr = high;
      const near = []; for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { const d = far(i, j, x, z), c = cells.get(i + '_' + j); if (!c && d < NEAR + high) near.push([d, i, j]); else if (c?.ready && d > FARTHER + high) { c.gone = true; cells.delete(c.name); jobs.push(() => drop(c)); } }
      late = now + (near.length ? (y > 60 ? 40 : 120) : 1500);   // 引いて見ている時は、まとめて急いで読む
      const wide = y > 60; if (cells.size - api.stat.loaded < (wide ? 8 : 3)) near.sort((a, b) => a[0] - b[0]).slice(0, wide ? 6 : 2).forEach(([, i, j]) => open(i, j)); api.count(); api.stat.ms = Math.max(api.stat.ms * .99, performance.now() - t0);
    },
    get busy() { return jobs.length > 0 || [...cells.values()].some((c) => !c.ready); },
  };
  return api;
}
