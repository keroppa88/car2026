// 樹種ごとの木の絵(4 × 4 ます。tools/trees/pack.py で作る)と、樹種の割り当て。赤城山・榛名湖で使う
import * as THREE from '../lib/three.module.js';

// 絵を読みこむ。返す: { map, box }。box[k]: ますの中で絵のある範囲 [左, 右, 下, 上](0〜1)
export const loadArt = (url) => new THREE.TextureLoader().loadAsync(url).then((map) => {
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const N = 128, S = N * 4, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d', { willReadFrequently: true }), box = []; c.drawImage(map.image, 0, 0, S, S); const p = c.getImageData(0, 0, S, S).data;
  for (let k = 0; k < 16; k++) {
    let x0 = N, x1 = 0, y0 = N; const ox = (k % 4) * N, oy = (k >> 2) * N;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (p[((oy + y) * S + ox + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); }
    box[k] = [Math.max(0, (x0 - 1) / N), Math.min(1, (x1 + 2) / N), 0, Math.min(1, 1 - (y0 - 1) / N)];
  }
  return { map, box };
});

export const hash = (x, z, k) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
const lump = (x, z, s, k) => { const i = Math.floor(x / s), j = Math.floor(z / s), a = x / s - i, b = z / s - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hash(i, j, k) * (1 - u) + hash(i + 1, j, k) * u) * (1 - v) + (hash(i, j + 1, k) * (1 - u) + hash(i + 1, j + 1, k) * u) * v; };

// 樹種の割り当て。species: [{ name, share(全体の割合), cells: [[ます, 重み], ...], fit(t) → その場所の合いやすさ 0〜 }]
// 場所に合う所へ寄せながら、全体の割合は share どおりにする。数本ずつまとまって混ざる。kindOf がもう決まっている木は触らない
export function assignSpecies(list, species) {
  const todo = list.filter((t) => !t.kindOf), fits = todo.map((t) => species.map((s) => Math.max(1e-4, s.fit ? s.fit(t) : 1))), luck = todo.map((t) => species.map((s, k) => 1.5 * lump(t.x, t.z, 15, 20 + k) - Math.log(-Math.log(hash(t.x, t.z, 40 + k) * .9998 + .0001)) * .30)), push = species.map((s) => Math.log(s.share)), pick = new Int8Array(todo.length);
  for (let pass = 0; pass < 40; pass++) {
    const n = species.map(() => 0);
    todo.forEach((t, i) => { let b = -1e9, w = 0; for (let k = 0; k < species.length; k++) { const v = push[k] + Math.log(fits[i][k]) + luck[i][k]; if (v > b) { b = v; w = k; } } pick[i] = w; n[w]++; });
    species.forEach((s, k) => { push[k] += Math.max(-1, Math.min(1, Math.log(s.share * todo.length / Math.max(1, n[k])))) * .5; });
  }
  todo.forEach((t, i) => { const s = species[pick[i]]; t.kindOf = s.name; let r = hash(t.x, t.z, 13) * s.cells.reduce((a, [, w]) => a + w, 0); for (const [c, w] of s.cells) { t.kind = c; if ((r -= w) <= 0) break; } });
  for (const t of todo) if (hash(t.x, t.z, 8) < .5) t.kind += .5;   // 小数 .5 = 左右逆
}
export const tally = (list) => { const n = {}; for (const t of list) n[t.kindOf] = (n[t.kindOf] || 0) + 1; return n; };

// 絵のますを選ぶ頂点の計算(attribute vec3 look、uniform vec4 box[16] を使う)。leafAt: 板の上の位置(横 -.5〜.5、縦 0〜1)
export const CELL_GLSL = 'float cell = floor(look.x); vec4 fit = box[int(cell)]; vec2 on = vec2(mix(fit.x, fit.y, uv.x), mix(fit.z, fit.w, uv.y)); bool flip = fract(look.x) > .25; vMapUv = vec2(mod(cell, 4.) + mix(.004, .996, on.x), 3. - floor(cell / 4.) + mix(.002, .996, on.y)) * .25;';
