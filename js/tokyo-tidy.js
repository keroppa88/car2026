// TOKYO: 整えた道路・横断歩道・停止線・柱(map/nihonbashi-tidy.json、tools/tokyo_tidy/build.py で作る)を、地図データへ入れる
import * as THREE from '../lib/three.module.js';

export function applyTidy(data, tidy, street) {
  Object.assign(data, { carriage: tidy.carriage, pwalk: tidy.pwalk, railBlocks: tidy.railBlocks, pillars: tidy });
  const gone = new Set(tidy.drop);
  data.roads.forEach((r, i) => { r.ed = tidy.edges[i]; r.quiet = tidy.quiet[i]; });
  data.roads = data.roads.filter((r, i) => !gone.has(i));
  data.buildings.forEach((b, i) => { b.front = tidy.fronts[i]; });
  street[1].markings = { crosswalks: tidy.crosswalks, stoplines: tidy.stoplines, manual: 1e9 };   // 位置も長さも確かめ済み
  for (const k of ['lamps', 'car', 'ped']) if (tidy[k]) street[1][k] = tidy[k];
  if (tidy.trees) { data.trees = []; data.strips = []; data.streetTrees = tidy.trees; }
  if (tidy.medians) { data.medians = tidy.medians; data.medianH = tidy.medianH; }
}

// 車道の面(三角形)
export function carriageFaces(data, out, y = .04) {
  const v2 = ([x, z]) => new THREE.Vector2(x, z);
  for (const { o, h } of data.carriage) {
    const V = [...o, ...h.flat()]; let t; try { t = THREE.ShapeUtils.triangulateShape(o.map(v2), h.map((r) => r.map(v2))); } catch { continue; }
    for (const f of t) for (const k of f) out.push(V[k][0], y, V[k][1]);
  }
}

// 車道かどうか: 1m 角の升目(1 升 1 ビット)。横の線ごとに多角形の中を塗る。grow: まわりへ広げる幅 m
export function carriageMask(data, X0, Z0, W, H) {
  const bits = new Uint8Array((W * H >> 3) + 1), set = (i) => { bits[i >> 3] |= 1 << (i & 7); };
  for (const { o, h } of data.carriage) {
    const rings = [o, ...h]; let a = Infinity, b = -Infinity; for (const [, z] of o) { a = Math.min(a, z); b = Math.max(b, z); }
    for (let j = Math.max(0, Math.floor(a - Z0)); j <= Math.min(H - 1, Math.ceil(b - Z0)); j++) {
      const z = Z0 + j + .5, xs = [];
      for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) { const [x0, z0] = r[k], [x1, z1] = r[i]; if ((z0 > z) !== (z1 > z)) xs.push(x0 + (x1 - x0) * (z - z0) / (z1 - z0)); }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil(xs[k] - X0 - .5)); i <= Math.min(W - 1, Math.floor(xs[k + 1] - X0 - .5)); i++) set(j * W + i);
    }
  }
  return (x, z) => { const i = Math.floor(x - X0), j = Math.floor(z - Z0); if (i < 0 || j < 0 || i >= W || j >= H) return false; const k = j * W + i; return (bits[k >> 3] >> (k & 7) & 1) === 1; };
}

// 柱とはり。colour は頂点の色。角を少し落とした柱に見えるよう、上に受けの張り出しを付ける
export function buildPillars(tidy, g, depth) {
  const TILE = 360, tiles = new Map();
  const put = (x, z, y0, y1, ang, w, d, c, w1 = w) => {   // w: 下の幅(道の横向き)、w1: 上の幅
    const k = Math.floor(x / TILE) + ',' + Math.floor(z / TILE); if (!tiles.has(k)) tiles.set(k, { p: [], n: [], c: [] }); const o = tiles.get(k);
    const tx = Math.sin(ang), tz = Math.cos(ang), nx = tz, nz = -tx, at = (s, t, y, ww) => [x + nx * s * ww / 2 + tx * t * d / 2, y, z + nz * s * ww / 2 + tz * t * d / 2];
    const face = (a, b, e, f, n, m) => { for (const v of [a, b, e, a, e, f]) { o.p.push(...v); o.n.push(...n); const k = c * m * (v[1] < 1 ? .8 : 1); o.c.push(k, k * .99, k * .96); } };
    for (const s of [-1, 1]) { face(at(s, -1, y0, w), at(s, 1, y0, w), at(s, 1, y1, w1), at(s, -1, y1, w1), [nx * s, 0, nz * s], 1); face(at(-1, s, y0, w), at(1, s, y0, w), at(1, s, y1, w1), at(-1, s, y1, w1), [tx * s, 0, tz * s], .96); }
    face(at(-1, -1, y0, w), at(1, -1, y0, w), at(1, 1, y0, w), at(-1, 1, y0, w), [0, -1, 0], .8); face(at(-1, -1, y1, w1), at(1, -1, y1, w1), at(1, 1, y1, w1), at(-1, 1, y1, w1), [0, 1, 0], 1);
  };
  for (const [x, z, a, w, d, top] of tidy.piers) put(x, z, -depth, top, a, w, d, .50);
  for (const [x, z, a, w, d, lo, hi] of tidy.beams) { const m = (lo + hi) / 2; put(x, z, lo, m, a, Math.max(1.5, w - 2.4), d, .52, w); put(x, z, m, hi, a, w, d, .52); }
  for (const [x, z, a, w, d, top] of tidy.railPiers) { put(x, z, -.3, top - .5, a, w, d, .47); put(x, z, top - .5, top, a, w, d + .1, .47, w * 2.4); }
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  for (const o of tiles.values()) {
    const b = new THREE.BufferGeometry(); for (const [k, v] of [['position', o.p], ['normal', o.n], ['color', o.c]]) b.setAttribute(k, new THREE.Float32BufferAttribute(v, 3));
    const m = new THREE.Mesh(b, mat); m.name = 'tokyo-pillars'; m.matrixAutoUpdate = false; m.userData.noLift = true; m.renderOrder = -1.7; g.add(m);
  }
}

// 歩道の敷石: 60 × 30cm の石を半分ずつずらして並べ、1 枚ごとに少し色を変える。遠くではならす
export function paving(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec2 stoneAt;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nstoneAt = (modelMatrix * vec4(transformed, 1.)).xz;');
    sh.fragmentShader = 'varying vec2 stoneAt;\nfloat stone(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q = stoneAt / vec2(.6, .3); q.x += .5 * mod(floor(q.y), 2.); vec2 w = fwidth(q), e = abs(fract(q) - .5), c = floor(q); float near = 1. - smoothstep(.15, .7, max(w.x, w.y));
        float patch_ = stone(floor(stoneAt / 14.)), joint = max(smoothstep(.5 - .015 - w.x, .5, e.x), smoothstep(.5 - .03 - w.y, .5, e.y));
        diffuseColor.rgb *= 1. + (patch_ - .5) * .14; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.04, .97, .90), step(.72, patch_)); diffuseColor.rgb *= 1. + near * ((stone(c) - .5) * .16 - joint * .22); }`);
  };
  m.customProgramCacheKey = () => 'tokyo-paving';
}
