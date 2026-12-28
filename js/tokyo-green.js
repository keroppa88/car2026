// TOKYO の木・植え込み・歩道の柵。場所は tools/tokyo_tidy/green.py、絵は tools/trees/tokyo.py
import * as T from '../lib/three.module.js';
import { loadArt, hash } from './tree-art.js?v=6';
import { treeGrove } from './tree-grove.js?v=6';
// 樹種 → 絵のます(green.py の番号順): ケヤキ、サクラ、カエデ・プラタナス、シナノキ、イチョウ、松、ハナミズキ、クスノキ、低木
const CELLS = [[0, 1, 2], [3, 4], [5, 6], [7, 5], [8, 9, 10], [11], [12, 3], [15, 7], [13, 13, 14]];
const box = (o, x, y, z, a, w, h, d, top) => {   // w: 横、d: a の向き
  const tx = Math.sin(a) * d / 2, tz = Math.cos(a) * d / 2, nx = Math.cos(a) * w / 2, nz = -Math.sin(a) * w / 2, c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [x + nx * s + tx * t, z + nz * s + tz * t]);
  for (let k = 0; k < 4; k++) { const [p, q] = c[k], [r, s] = c[(k + 1) % 4], l = Math.hypot(r - p, s - q) || 1, n = [(s - q) / l, 0, -(r - p) / l]; for (const v of [[p, y, q], [r, y, s], [r, y + h, s], [p, y, q], [r, y + h, s], [p, y + h, q]]) { o.p.push(...v); o.n.push(...n); } }
  if (top) for (const k of [0, 2, 1, 0, 3, 2]) { o.p.push(c[k][0], y + h, c[k][1]); o.n.push(0, 1, 0); }
};
export async function buildGreen(tidy, city, sun) {
  const art = await loadArt('picture/tokyo/trees.webp?v=2'), big = [], park = [], low = [], pits = { p: [], n: [] }, t = tidy.trees;
  art.texels = art.map.image.width;   // 絵の画素数は前の半分(1448 × 1448)
  for (let i = 0; i < t.length; i += 4) {
    const [x, z, k, h] = [t[i], t[i + 1], t[i + 2], t[i + 3]], c = CELLS[k], r = hash(x, z, 3), kind = c[Math.floor(hash(x, z, 1) * c.length)] + (r < .5 ? .5 : 0);
    if (k === 8) low.push({ x, y: .12, z, h, kind, w: 1.15 }); else { (x < -1050 && z > -1500 && z < 350 ? park : big).push({ x, y: .1, z, h, kind, w: (k === 4 ? .95 : 1) * (.9 + hash(x, z, 5) * .2) }); }
  }
  const sees = (...q) => globalThis.__sight?.sees(...q) ?? true;   // ビルに隠れた木は描かない(260m より近い木は、陰から急に出ないように隠れていても描く)
  const out = [treeGrove({ sees, art, trees: big, sun, name: 'tokyo-trees', reach: 800, night: 500, fade: 160, sure: 260, cap: 1600, tone: .92 }), treeGrove({ art, trees: low, sun, name: 'tokyo-shrubs', reach: 170, night: 100, fade: 40, cap: 2200, tone: .80, whole: false }), treeGrove({ sees, art, trees: park, sun, name: 'tokyo-trees', reach: 800, night: 500, fade: 160, sure: 260, cap: 1600, tone: .92 })];
  for (const o of out) city.add(o.mesh); city.userData.lineside = [...(city.userData.lineside || []), ...out];
  return big.length + park.length;
}
// 植え込みの土と草の面、歩道の柵(どちらも絵を待たずに作れる)
export function buildBeds(tidy, city) {
  const v2 = ([x, z]) => new T.Vector2(x, z), P = [];
  for (const { o, h } of tidy.beds) { const V = [...o, ...h.flat()]; let f; try { f = T.ShapeUtils.triangulateShape(o.map(v2), h.map((r) => r.map(v2))); } catch { continue; } for (const [a, b, c] of f) for (const k of [a, c, b]) P.push(V[k][0], .19, V[k][1]); }
  const mesh = (p, n, m, name) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); const q = new T.Mesh(g, m); q.name = name; q.matrixAutoUpdate = false; q.userData.noLift = true; city.add(q); };
  if (P.length) mesh(P, P.map((v, i) => i % 3 === 1 ? 1 : 0), new T.MeshLambertMaterial({ color: 0x4d5a30, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -6 }), 'tokyo-beds');
  const o = { p: [], n: [] };
  for (const l of tidy.fences) {
    let rest = 0; for (let i = 1; i < l.length; i++) {
      const [x, z] = l[i - 1], [X, Z] = l[i], L = Math.hypot(X - x, Z - z), a = Math.atan2(X - x, Z - z); if (L < .05) continue;
      for (let d = 0; d < L; d += 40) { const e = Math.min(L, d + 40), m = (d + e) / 2 / L, cx = x + (X - x) * m, cz = z + (Z - z) * m; box(o, cx, .92, cz, a, .06, .06, e - d, true); box(o, cx, .55, cz, a, .04, .04, e - d); }
      let d = rest; for (; d < L; d += 2.5) box(o, x + (X - x) * d / L, .14, z + (Z - z) * d / L, a, .07, .82, .07); rest = d - L;
    }
  }
  mesh(o.p, o.n, new T.MeshLambertMaterial({ color: 0xa9aca9 }), 'tokyo-fence');
  // 橋の手すり(種類 0: 低い石の台と鉄の手すり)と、川沿いの柵(1): tools/tokyo_tidy/river.py
  const e = { p: [], n: [] }, w = { p: [], n: [] };
  for (const [kind, l] of tidy.rails || []) {
    const H = kind ? 1.1 : 1.25, B = kind ? .14 : .52; let rest = 0;
    for (let i = 1; i < l.length; i++) {
      const [x, z] = l[i - 1], [X, Z] = l[i], L = Math.hypot(X - x, Z - z), a = Math.atan2(X - x, Z - z); if (L < .05) continue;
      for (let d = 0; d < L; d += 40) { const f = Math.min(L, d + 40), m = (d + f) / 2 / L, cx = x + (X - x) * m, cz = z + (Z - z) * m, n = f - d + .04; if (!kind) box(w, cx, .05, cz, a, .42, .47, n, true); box(e, cx, H, cz, a, .09, .07, n, true); for (const y of kind ? [.38, .62, .86] : [.74, .99]) box(e, cx, y, cz, a, .035, .035, n); }
      let d = rest; for (; d < L; d += 2) box(e, x + (X - x) * d / L, B, z + (Z - z) * d / L, a, .07, H - B, .07); rest = d - L;
    }
  }
  if (e.p.length) mesh(e.p, e.n, new T.MeshLambertMaterial({ color: 0x8f9a98 }), 'tokyo-fence'); if (w.p.length) mesh(w.p, w.n, new T.MeshLambertMaterial({ color: 0xb3ada1 }), 'tokyo-fence');
}
