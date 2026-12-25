// ルート66(リアル版): モハベ砂漠をまっすぐ抜ける、古びた 2 車線の道。
// 1 周 12 km(東向き)。端まで来たら、同じ景色の反対の端へ移る(嵐が丘と同じ作り)。毎回同じ道。
//   buildRoute66Map(): 地面・山・道・標識・電柱
//   createRoute66Desert(): 近くの石ころと、道ばたの枯れ草(カメラの近くだけ)
// 初期開発版は game-config.js の route66Original(js/route66-scenery.js)。
import * as THREE from '../lib/three.module.js';
import { LOTS, lotAt, buildTown } from './route66-town.js?v=3';

const P = 12000, STEP = 8, FAR_STEP = 24, COLS = P / STEP, HALF = 4.5;   // HALF: 舗装の半分の幅
export const LANE = 1.86;                                                  // 中央線から車線の中央まで
const TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;
const hash = (a, b, k = 0) => { let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(k + 1, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// なめらかなむら。東西は 1 周でつながる(cell は P を割り切る大きさ)
function noise(x, z, cell, k) {
  const n = Math.round(P / cell), u = x / cell, v = z / cell, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
  const i0 = mod(i, n), i1 = mod(i + 1, n); return lerp(lerp(hash(i0, j, k), hash(i1, j, k), a), lerp(hash(i0, j + 1, k), hash(i1, j + 1, k), a), b);
}
const seeded = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);

// 道の向き [位置 m, 東から南へ何度]。間はなめらかにつなぐ。長い直線と、岩山のすそを縫うカーブ
const TURNS = [[0, 0], [1900, 0], [2500, 12], [4500, 12], [4900, -13], [5080, -13], [5400, 19], [5560, 19], [5900, -9], [8300, -9], [8900, 5], [10700, 5], [11400, 0], [12000, 0]];
// 岩山 [位置, 道からの横の距離(+ = 南), 東西の半径, 南北の半径, 高さ]
const HILLS = [[5080, 190, 330, 165, 74], [5560, -215, 300, 185, 62], [4660, 330, 260, 190, 88], [1250, -620, 420, 300, 120], [2950, 560, 460, 330, 135], [3900, -760, 520, 380, 165], [7300, 640, 520, 380, 150], [6500, -520, 330, 260, 92], [8900, -600, 480, 330, 140], [10100, 700, 560, 420, 170], [11300, -900, 520, 460, 180]];
const ROCKY = [4500, 5950];   // 岩山のすその区間(岩注意の標識・白い柵)

export function buildRoute66Map() {
  // ---- 道の線 ----
  const angle = (x) => { let i = 0; while (i < TURNS.length - 2 && TURNS[i + 1][0] <= x) i++; const [a, p] = TURNS[i], [b, q] = TURNS[i + 1]; return lerp(p, q, smooth(a, b, x)) * Math.PI / 180; };
  const Z = new Float64Array(COLS + 1); for (let i = 0; i < COLS; i++) Z[i + 1] = Z[i] + Math.tan(angle((i + .5) * STEP)) * STEP;
  const drift = Z[COLS] / COLS; for (let i = 0; i <= COLS; i++) Z[i] -= drift * i;
  const long = (x) => { const w = TAU * x / P; return 40 + 15 * Math.sin(w + .6) + 8 * Math.sin(3 * w + 2.1) + 3.4 * Math.sin(7 * w + 4); };
  const dips = (x) => (4.6 * smooth(6000, 6500, x) * (1 - smooth(8000, 8500, x)) + 2.2 * smooth(2300, 2900, x) * (1 - smooth(4000, 4500, x))) * Math.sin(TAU * x / (P / 34)) + 1.1 * Math.sin(TAU * x / (P / 23));   // 波うつ道
  const Y = new Float64Array(COLS + 1); for (let i = 0; i <= COLS; i++) Y[i] = long(mod(i, COLS) * STEP) + dips(mod(i, COLS) * STEP);
  const at = (i) => { const k = mod(i, COLS); return [i * STEP, Y[k], Z[k]]; };
  const right = (i) => { const a = Z[mod(i - 1, COLS)], b = Z[mod(i + 1, COLS)], l = Math.hypot(2 * STEP, b - a); return [-(b - a) / l, 2 * STEP / l]; };   // 進む向きの右(南)
  const R = Array.from({ length: COLS }, (_, i) => right(i)), S = new Float64Array(COLS + 1);
  for (let i = 0; i < COLS; i++) S[i + 1] = S[i] + Math.hypot(STEP, Z[i + 1] - Z[i]);
  const total = S[COLS], route = Array.from({ length: COLS }, (_, i) => { const [x, y, z] = at(i); return new THREE.Vector3(x, y, z); }), tangents = R.map(([x, z]) => ({ x: -x, z: -z }));   // tangents: 左向き(ほかのマップと同じ約束)

  // ---- 地面 ---- 横の並びは道にそい、道の近くほど細かい
  const NEAR = [HALF - .40, HALF - .03, 5.6, 7.5, 10, 13.5, 18, 24, 32, 43, 56], OUT = [56];
  for (let v = 56, d = 15; v < 1250; d = Math.min(46, d * 1.1)) OUT.push(v = v + d); for (let v = OUT[OUT.length - 1]; v < 1500;) OUT.push(v += 85); for (let v = OUT[OUT.length - 1]; v < 4700;) OUT.push(v += 72);
  const EDGE = 56;
  const place = (i, v) => { const [px, , pz] = at(i), [rx, rz] = R[mod(i, COLS)], w = clamp(v, -EDGE, EDGE); return [px + rx * w, pz + rz * w + (v - w)]; };
  const ridged = (x, z, k, least = 75) => { let sum = 0, amp = 1, keep = 1; for (const cell of [1200, 600, 300, 150, 75]) { if (cell < least) break; const r = 1 - Math.abs(2 * noise(x + 37 * cell / 75, z, cell, k + cell) - 1), t = r * r; sum += t * amp * keep; keep = clamp(t * 1.7, 0, 1); amp *= .52; } return sum / 1.75; };
  let stony = 0;   // height() が最後に計算した場所の、岩山らしさ(0〜1)
  const height = (x0, v) => { stony = 0;   // x0: 道の位置(m)、v: 横の距離
    const x = mod(x0, P), a = Math.abs(v), road = long(x) + dips(x);
    if (a < HALF - .1) return road - .34;
    const far = smooth(40, 420, a), rough = smooth(7, 60, a); let y = lerp(road, long(x), far) - .058 - .20 * smooth(HALF, 8, a) + smooth(8, 26, a) * .16;
    y += rough * ((noise(x, v, 40, 3) - .5) * 1.5 + (noise(x, v, 150, 4) - .5) * 4 * far);
    // 山すそへ、ゆるく上る。その先は岩山の連なり
    const side = v > 0 ? 1 : 0, foot = 1350 + 700 * noise(x, side * 900, 1500, 7), up = Math.max(0, a - foot);
    y += smooth(250, foot, a) * 34 + smooth(0, 1500, up) * (150 + 470 * noise(x, side * 700, 1000, 9)) * (.42 + ridged(x, v, 20, 150) * .95) * (1 - smooth(4100, 4700, a) * .8);
    for (const [hx, hv, lx, lv, h] of HILLS) {
      const dx = mod(x - hx + P / 2, P) - P / 2, d = Math.hypot(dx / lx, (v - hv) / lv) * (1 + (noise(x, v, 120, 31) - .5) * .5); if (d >= 1.25) continue;
      const add = h * Math.pow(1 - smooth(0, 1.25, d), 1.15) * (.20 + ridged(x, v, 40) * 1.6 + (noise(x, v, 60, 44) - .5) * .30) * smooth(9, 40, a); y += add; stony = Math.max(stony, smooth(1.5, 9, add));
    }
    for (const l of LOTS) {   // 建物の敷地: 平らにならし、道の側と外側へなだらかにつなぐ
      if (v * l.to < 0) continue; const d = Math.abs(mod(x - l.x + P / 2, P) - P / 2), k = (1 - smooth(l.half, l.half + 18, d)) * smooth(Math.min(7.5, Math.abs(l.from) - 1), Math.max(14, Math.abs(l.from) - 6) + .01, a) * (1 - smooth(Math.abs(l.to), Math.abs(l.to) + 20, a));
      if (k > 0) { y = lerp(y, long(l.x) + dips(l.x) - (l.bare ? 0 : .12), k); stony *= 1 - k; }
    }
    return y;
  };
  const nearV = [...NEAR.map((v) => -v).reverse(), ...NEAR], nL = nearV.length, nearY = new Float32Array(COLS * nL), nearR = new Float32Array(COLS * nL), FC = P / FAR_STEP, K = FAR_STEP / STEP, oL = OUT.length;
  const farY = [new Float32Array(FC * oL), new Float32Array(FC * oL)], farR = [new Float32Array(FC * oL), new Float32Array(FC * oL)];
  for (let i = 0; i < FC; i++) for (let j = 0; j < oL; j++) for (const s of [0, 1]) { farY[s][i * oL + j] = height(i * FAR_STEP, s ? OUT[j] : -OUT[j]); farR[s][i * oL + j] = stony; }
  for (let i = 0; i < COLS; i++) for (let j = 0; j < nL; j++) {
    if (j === 0 || j === nL - 1) { const f = farY[j ? 1 : 0], a = Math.floor(i / K), t = i / K - a; nearY[i * nL + j] = lerp(f[a * oL], f[((a + 1) % FC) * oL], t); const g = farR[j ? 1 : 0]; nearR[i * nL + j] = lerp(g[a * oL], g[((a + 1) % FC) * oL], t); }   // 粗い並びとの境目は、すき間が出ないようにそろえる
    else { nearY[i * nL + j] = height(i * STEP, nearV[j]); nearR[i * nL + j] = stony; }
  }
  const locate = (x, z) => {   // 場所 → [列, 横の距離]
    let u = x / STEP, v = 0; for (let k = 0; k < 4; k++) {
      const i = Math.floor(u), t = u - i, a = mod(i, COLS), b = mod(i + 1, COLS), rx = lerp(R[a][0], R[b][0], t), rz = lerp(R[a][1], R[b][1], t), pz = lerp(Z[a], b ? Z[b] : Z[COLS], t);
      v = (z - pz) / rz; if (Math.abs(v) > EDGE) v = Math.sign(v) * (EDGE + Math.abs(z - pz) - EDGE * rz); u = (x - rx * clamp(v, -EDGE, EDGE)) / STEP;
    } return [u, v];
  };
  const patch = (Y0, stride, count, u, list, value) => {
    let j = 0; while (j < list.length - 2 && list[j + 1] <= value) j++; const i = Math.floor(u), t = u - i, a = mod(i, count) * stride + j, b = mod(i + 1, count) * stride + j, q = clamp((value - list[j]) / (list[j + 1] - list[j]), 0, 1);
    return lerp(lerp(Y0[a], Y0[b], t), lerp(Y0[a + 1], Y0[b + 1], t), q);
  };
  const surface = (x, z) => { const [u, v] = locate(x, z), a = Math.abs(v); return { v, y: a <= EDGE ? patch(nearY, nL, COLS, u, nearV, v) : patch(farY[v > 0 ? 1 : 0], oL, FC, u / K, OUT, a), road: lerp(Y[mod(Math.floor(u), COLS)], Y[mod(Math.floor(u) + 1, COLS)], u - Math.floor(u)) }; };
  const groundHeightAt = (x, z) => surface(x, z).y;
  const groundNormalAt = (x, z) => new THREE.Vector3(groundHeightAt(x - 1, z) - groundHeightAt(x + 1, z), 2, groundHeightAt(x, z - 1) - groundHeightAt(x, z + 1)).normalize();

  const uniforms = desertUniforms(), ground = new THREE.Group(); ground.name = 'Route66Ground';
  const earth = desertMaterial(uniforms);
  // 1200 m ごとの区画(見えない区画は描かない)。前後にも同じ物を並べて、どこからでも地平線まで続ける
  const grid = (cols, lines, pos) => {
    const p = new Float32Array(cols * lines * 3), v = new Float32Array(cols * lines * 2), n = new Float32Array(cols * lines * 3), index = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < lines; j++) { const k = i * lines + j, q = pos(i, j); p[k * 3] = q[0]; p[k * 3 + 1] = q[1]; p[k * 3 + 2] = q[2]; v[k * 2] = q[3]; v[k * 2 + 1] = q[4]; }
    const put = (i, j) => pos(i, clamp(j, 0, lines - 1));
    for (let i = 0; i < cols; i++) for (let j = 0; j < lines; j++) { const a = put(i - 1, j), b = put(i + 1, j), c = put(i, j - 1), d = put(i, j + 1), ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], bx = d[0] - c[0], by = d[1] - c[1], bz = d[2] - c[2]; let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; const l = Math.hypot(nx, ny, nz) * (ny < 0 ? -1 : 1) || 1; n.set([nx / l, ny / l, nz / l], (i * lines + j) * 3); }
    for (let i = 0; i + 1 < cols; i++) for (let j = 0; j + 1 < lines; j++) { const a = i * lines + j, b = a + lines; index.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('across', new THREE.BufferAttribute(v, 2)); g.setIndex(index); g.computeBoundingSphere(); return g;
  };
  const BLOCK = 1200, blocks = P / BLOCK, copies = (geometry, material, name, order = 0, list = [-1, 0, 1]) => { for (const c of list) { const m = new THREE.Mesh(geometry, material); m.position.x = c * P; m.name = name; m.renderOrder = order; ground.add(m); } };
  const reverse = (j) => oL - 1 - j;
  for (let b = 0; b < blocks; b++) {
    const i0 = b * BLOCK / STEP, f0 = b * BLOCK / FAR_STEP;
    copies(grid(BLOCK / STEP + 1, nL, (i, j) => { const [x, z] = place(i0 + i, nearV[j]); return [x, nearY[mod(i0 + i, COLS) * nL + j], z, nearV[j], nearR[mod(i0 + i, COLS) * nL + j]]; }), earth, 'Route66GroundNear', .5);
    for (const s of [0, 1]) copies(grid(BLOCK / FAR_STEP + 1, oL, (i, j) => { const k = s ? j : reverse(j), v = s ? OUT[k] : -OUT[k], [x, z] = place((f0 + i) * K, v); return [x, farY[s][mod(f0 + i, FC) * oL + k], z, v, farR[s][mod(f0 + i, FC) * oL + k]]; }), earth, 'Route66GroundFar', .6);
  }

  // ---- 舗装 ---- 走る面でもある(名前はほかのマップと同じ)
  const group = new THREE.Group(); group.name = 'route66_real';
  const paving = roadMaterial(uniforms), EXTRA = 200;   // 前後 1600 m 先まで
  for (let from = -EXTRA; from < COLS + EXTRA; from += 100) {
    const n = 100, p = [], lane = [], index = [];
    for (let i = 0; i <= n; i++) {
      const k = from + i, [x, y, z] = at(k), [rx, rz] = R[mod(k, COLS)], s = S[mod(k, COLS)] + Math.floor(k / COLS) * total;
      for (const v of [-HALF, 0, HALF]) { p.push(x + rx * v, y - Math.abs(v) * .012, z + rz * v); lane.push(v, s); }
      if (i < n) for (const j of [0, 1]) { const a = i * 3 + j; index.push(a, a + 1, a + 3, a + 3, a + 1, a + 4); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('lane', new THREE.Float32BufferAttribute(lane, 2)); g.setIndex(index); g.computeVertexNormals();
    const m = new THREE.Mesh(g, paving); m.name = 'GunmaRoad'; group.add(m);
  }

  // ---- 路面の ROUTE 66 の印・電柱・標識・柵・ブッシュ ----
  const scenery = new THREE.Group(); scenery.name = 'route66-real-scenery';
  const spot = (x, v) => { const i = Math.floor(x / STEP), t = x / STEP - i, [ax, , az] = at(i), [bx, , bz] = at(i + 1), r = R[mod(i, COLS)], px = lerp(ax, bx, t) + r[0] * v, pz = lerp(az, bz, t) + r[1] * v; return { x: px, z: pz, y: Math.abs(v) < HALF ? lerp(Y[mod(i, COLS)], Y[mod(i + 1, COLS)], t) - Math.abs(v) * .012 : groundHeightAt(px, pz), turn: Math.atan2(r[1], -r[0]) }; };   // turn: 進む向き(東 = π/2)
  const span = [-1, 0, 1];
  scenery.add(shields(spot, uniforms, span));
  const lines = poles(scenery, spot, span);
  roadside(scenery, spot, span);
  bushes(scenery, surface, span);
  const lights = buildTown(scenery, spot, groundHeightAt, span, P, billboard);
  const mistColor = new THREE.Color();
  return { group, ground, scenery, route, tangents, seam: { offset: { x: P, z: 0 }, startX: 0, endX: P }, seamReach: 1400, climb: 40, mistColor, mistTime: { value: 0 }, wires: lines,
    groundHeightAt, groundNormalAt, surface, gridBounds: { minX: -1500, maxX: P + 1500, minZ: -2300, maxZ: 2300 }, uniforms,
    setAir(horizon, shade) { uniforms.airColor.value.copy(horizon).multiplyScalar(shade < .06 ? .10 : 1); uniforms.shade.value = shade; lights(shade < .3); } };
}

// ---- 質感のもと ----
let shared = null;
function desertUniforms() {
  if (shared) return shared;
  const N = 256, bytes = new Uint8Array(N * N * 4), rnd = seeded(66);
  for (let c = 0; c < 4; c++) { const sum = new Float32Array(N * N); let total = 0; for (const [cells, w] of [[4, 1], [8, .6], [16, .42], [32, .32], [64, .24], [128, .18]]) { const g = Float32Array.from({ length: cells * cells }, rnd), k = N / cells; total += w; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / k, v = y / k, i = Math.floor(u), j = Math.floor(v); let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b); const q = (p, r) => g[(p % cells) + (r % cells) * cells]; sum[x + y * N] += w * lerp(lerp(q(i, j), q(i + 1, j), a), lerp(q(i, j + 1), q(i + 1, j + 1), a), b); } } for (let i = 0; i < sum.length; i++) bytes[i * 4 + c] = clamp((sum[i] / total - .5) * 2 + .5, 0, 1) * 255; }
  const mottle = new THREE.DataTexture(bytes, N, N, THREE.RGBAFormat); finish(mottle, 2);
  // 粗い砕石: 1 粒ごとに色の違う石と、石のすき間。R 石の色 G すき間からの高さ B 石の明るい角 A 赤み
  const M = 512, cells = 74, stone = new Uint8Array(M * M * 4), pts = Array.from({ length: cells * cells }, () => [rnd(), rnd(), rnd(), rnd()]);
  for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
    const u = x / M * cells, v = y / M * cells, i = Math.floor(u), j = Math.floor(v); let d1 = 9, d2 = 9, best = null, bx = 0, by = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const c = pts[mod(i + p, cells) + mod(j + q, cells) * cells], dx = i + p + c[0] - u, dy = j + q + c[1] - v, d = Math.hypot(dx, dy); if (d < d1) { d2 = d1; d1 = d; best = c; bx = dx; by = dy; } else if (d < d2) d2 = d; }
    const o = (x + y * M) * 4, gap = clamp((d2 - d1) * 2.6, 0, 1); stone[o] = best[2] * 255; stone[o + 1] = gap * 255; stone[o + 2] = clamp(.5 + (bx * .8 + by * .6) * 1.1, 0, 1) * gap * 255; stone[o + 3] = best[3] * 255;
  }
  const chips = new THREE.DataTexture(stone, M, M, THREE.RGBAFormat); finish(chips, 4);
  return shared = { mottle: { value: mottle }, chips: { value: chips }, cracks: { value: crackMap() }, airColor: { value: new THREE.Color(.75, .82, .88) }, shade: { value: 1 }, sunWay: { value: new THREE.Vector3(-.5, .62, .6).normalize() }, lots: { value: LOTS.map((l) => new THREE.Vector4(l.x, l.half, (l.from + l.to) / 2, Math.abs(l.to - l.from) / 2 * (l.bare ? -1 : 1))) } };
}
function finish(t, aniso) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; }
// ひび割れの絵 4 種(横 4 列)。1 枚 = 幅 9 m × 長さ 18 m。R 細いひび G 補修のタール(黒くうねる線)B 亀の甲のひび
function crackMap() {
  const W = 512, H = 1024, canvas = document.createElement('canvas'); canvas.width = W * 4; canvas.height = H; const c = canvas.getContext('2d'), rnd = seeded(1926); c.fillStyle = '#000'; c.fillRect(0, 0, W * 4, H); c.globalCompositeOperation = 'lighter'; c.lineCap = c.lineJoin = 'round';
  for (let k = 0; k < 4; k++) {
    c.save(); c.beginPath(); c.rect(k * W, 0, W, H); c.clip(); c.translate(k * W, 0);
    const walk = (x, y, a, length, width, colour, wander, branch) => {   // ぎざぎざに折れながら伸びる線
      const home = a; for (let d = 0; d < length;) { const l = 5 + rnd() * 13, nx = x + Math.cos(a) * l, ny = y + Math.sin(a) * l; c.strokeStyle = colour; c.lineWidth = width * (.55 + rnd() * .9); c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); x = nx; y = ny; d += l; a = home + (a - home) * .55 + (rnd() - .5) * wander; if (rnd() < branch) walk(x, y, a + (rnd() < .5 ? -1 : 1) * (.6 + rnd() * .7), length * .22, width * .65, colour, wander, 0); }
    };
    const red = 'rgb(255,0,0)', tar = 'rgb(0,255,0)', mesh = 'rgb(0,0,255)', edge = 90;
    if (k === 0) { walk(-10, 330, .05, 560, 1.9, red, 1.3, .05); walk(-10, 780, -.08, 560, 1.7, red, 1.4, .04); walk(250, 330, 1.5, 470, 1.6, red, .9, .05); }             // 横に走るひび
    if (k === 1) { walk(150, edge, 1.62, 830, 1.9, red, .9, .07); walk(372, 200, 1.5, 560, 1.6, red, 1, .05); walk(-10, 560, 0, 190, 1.6, red, 1.2, 0); }                       // 縦のひび
    if (k === 2) { walk(-10, 260, .12, 560, 9, tar, .9, .05); walk(205, 300, 1.45, 560, 8, tar, .8, .06); walk(200, 700, -.1, 340, 9, tar, .9, .03); walk(330, 250, 1.4, 330, 6, tar, 1, 0); }   // タールの補修
    if (k === 3) { for (let n = 0; n < 2; n++) { const cx = n ? 385 : 130, cy = n ? 640 : 380; for (let i = 0; i < 46; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()); walk(cx + Math.cos(a) * r * 62, cy + Math.sin(a) * r * 150, rnd() * TAU, 46 + rnd() * 40, 2, mesh, 1.5, 0); } } walk(-10, 860, .04, 560, 1.8, red, 1.3, .05); }
    c.restore();
  }
  const map = new THREE.CanvasTexture(canvas); finish(map, 4); map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; return map;
}
const HEAD = `varying vec3 vPos; uniform sampler2D mottle, chips, cracks; uniform vec3 airColor, sunWay; uniform float shade;
  vec2 lap(vec4 n){ return vec2(vPos.x * n.x / ${P}. + vPos.z * n.y, vPos.x * n.z / ${P}. + vPos.z * n.w); }   // 東西は 1 周でつながる(n.x と n.z は整数)
  vec4 mot(vec4 n){ return texture2D(mottle, lap(n)); }
  // 砂漠の色。a: 道の中心からの距離。舗装のふちにかぶる砂も同じ色
  vec3 desert(float a, vec4 broad, vec4 some, vec4 fine, vec4 grit){
    vec3 sand = mix(vec3(.350, .234, .134), vec3(.420, .304, .190), smoothstep(.3, .7, broad.r * .5 + some.g * .5));   // 今までの砂の色(0xc0aa8a)の色あい
    sand = mix(sand, vec3(.330, .185, .098), smoothstep(.50, .72, broad.g * .55 + some.b * .45) * .60);                  // 赤みのある土
    sand = mix(sand, vec3(.225, .170, .120), smoothstep(.52, .70, broad.b * .5 + some.a * .5) * .55);                    // 小石で黒ずんだ所
    float bits = smoothstep(.54, .62, grit.r) * smoothstep(.25, .50, grit.g) * smoothstep(.36, .62, fine.g * .5 + some.b * .5);
    sand *= mix(.62, 1.32, fine.r) * mix(.58, 1.12, grit.g) * mix(.90, 1.10, grit.b);
    sand = mix(sand, mix(vec3(.17, .125, .09), vec3(.50, .42, .33), grit.a) * mix(.6, 1.3, grit.b), bits * .9);
    return mix(sand, vec3(.400, .300, .200) * mix(.74, 1.18, fine.b) * mix(.80, 1.10, grit.g), (1. - smoothstep(6.2, 12., a + (some.r - .5) * 6.)) * .70);   // 道ばたの、踏み固めた明るい砂利
  }`;
const passPosition = (sh, extra = ['', '']) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 vPos; ' + extra[0]).replace('#include <project_vertex>', '#include <project_vertex>\n vPos = (modelMatrix * vec4(transformed, 1.)).xyz; ' + extra[1]); };

// 砂漠の地面と山
function desertMaterial(uniforms) {
  const material = new THREE.MeshLambertMaterial({ name: 'Route66Ground', side: THREE.DoubleSide });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms); passPosition(sh, ['attribute vec2 across; varying vec2 vAcross; varying vec3 vUp; varying float vFar;', 'vAcross = across; vUp = normal; vFar = -mvPosition.z;']);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vAcross; varying float vFar; varying vec3 vUp; uniform vec4 lots[' + LOTS.length + '];' + HEAD)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(mix(normalize(vNormal), (viewMatrix * vec4(0., 1., 0., 0.)).xyz, .6)); vec3 geometryNormal = normal;')
      .replace('#include <color_fragment>', `
        vec4 broad = mot(vec4(9., .00033, -4., .00071)), some = mot(vec4(83., .0031, -37., .0066)), fine = vec4(.5), grit = vec4(.4, .8, .45, .5);
        vec2 fx = dFdx(vPos.xz), fy = dFdy(vPos.xz); float close = 1. - smoothstep(70., 130., vFar);
        #define NEARBY(map, n) textureGrad(map, lap(n), vec2(dot(fx, vec2(n.x / ${P}., n.y)), dot(fx, vec2(n.z / ${P}., n.w))), vec2(dot(fy, vec2(n.x / ${P}., n.y)), dot(fy, vec2(n.z / ${P}., n.w))))
        if (vFar < 420.) fine = mix(fine, NEARBY(mottle, vec4(1190., .043, -520., .091)), 1. - smoothstep(260., 420., vFar));
        if (close > 0.) grit = mix(grit, NEARBY(chips, vec4(2700., .097, -1210., .218)), close);
        vec3 up = normalize(vUp); float a = abs(vAcross.x), steep = max(1. - smoothstep(.84, .975, up.y + (some.r - .5) * .10), smoothstep(.25, .75, vAcross.y + (some.g - .5) * .7) * (1. - .55 * smoothstep(.975, .995, up.y)));
        vec3 sand = desert(a, broad, some, fine, grit);
        if (steep > .01) {   // 岩山: 赤茶の岩。ごろごろした面と割れ目、暗いくぼみ
          vec3 px = dFdx(vPos), py = dFdy(vPos);
          #define ROCK(m1, m2) textureGrad(chips, vec2(dot(vPos, m1), dot(vPos, m2)), vec2(dot(px, m1), dot(px, m2)), vec2(dot(py, m1), dot(py, m2)))
          vec4 face = ROCK(vec3(.0173, .012, .0071), vec3(-.0069, .031, .0157)), crag = ROCK(vec3(.0047, .004, -.0023), vec3(.0021, .009, .0051));
          float gully = mot(vec4(211., .0160, -97., .0190)).r;
          vec3 rock = mix(vec3(.150, .092, .062), vec3(.285, .192, .128), smoothstep(.2, .8, some.g * .5 + gully * .5)) * mix(.50, 1.30, gully) * mix(.45, 1.22, smoothstep(0., .5, face.g)) * mix(.74, 1.24, face.r) * mix(.50, 1.14, smoothstep(0., .45, crag.g)) * mix(.76, 1.22, crag.b) * mix(.85, 1.15, fine.r);
          sand = mix(sand, rock, steep);
        }
        if (vFar < 900.) {   // 建物の敷地: 日に焼けて砂をかぶった、古いコンクリートと砂利
          float xx = mod(vPos.x, ${P}.);
          for (int i = 0; i < ${LOTS.length}; i++) if (lots[i].w > 0.) { vec2 d = vec2(abs(xx - lots[i].x) - lots[i].y, abs(vAcross.x - lots[i].z) - lots[i].w); float reach = max(d.x, d.y);
            float drive = max(abs(abs(xx - lots[i].x) - lots[i].y * .62) - 4.2, max(-vAcross.x - 12., vAcross.x + 4.));   // 道からの出入口
            float k = max(1. - smoothstep(-2.4, .6, reach + (some.r - .5) * 3. + (fine.g - .5) * 1.6), 1. - smoothstep(-1.4, .6, drive + (some.g - .5) * 2.)) ; if (k <= 0.) continue;
            vec2 slab = abs(fract(vec2(xx, vAcross.x) / 4.6) - .5); float joint = smoothstep(.488, .496, max(slab.x, slab.y));
            vec3 floorColour = vec3(.300, .272, .228) * mix(.72, 1.22, fine.r) * mix(.80, 1.15, some.b) * mix(.80, 1.08, grit.g); floorColour *= 1. - .45 * joint * (1. - smoothstep(60., 160., vFar)); floorColour *= 1. - .30 * smoothstep(.60, .74, some.a * .6 + fine.b * .4);
            sand = mix(sand, mix(floorColour, sand, .20 + .45 * smoothstep(.50, .72, some.r)), k); }
        }
        diffuseColor.rgb = sand;`)
      .replace('#include <output_fragment>', `
        // 遠く: 日なたと日陰をここで付け、青い空気に溶かす(画面処理は遠くの色をそのまま残す)
        float way = max(dot(up, sunWay), 0.), away = smoothstep(420., 1100., vFar);
        vec3 lit = diffuseColor.rgb * (vec3(1.12, 1.0, .82) * way * 1.02 + vec3(.20, .25, .34));
        outgoingLight = mix(outgoingLight, lit * shade, away);
        float air = 1. - exp(-max(vFar - 500., 0.) / 5200.); outgoingLight = mix(outgoingLight, airColor * vec3(.66, .76, .92), air * .92);
        #include <output_fragment>`);
  };
  material.customProgramCacheKey = () => 'route66-ground-2'; return material;
}

// 古い舗装: 粗い砕石がむき出しで、日に焼けた茶色っぽい灰色。ときどきひび割れ。線はかすれている
function roadMaterial(uniforms) {
  const material = new THREE.MeshLambertMaterial({ name: 'GunmaRoad', side: THREE.DoubleSide });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms); passPosition(sh, ['attribute vec2 lane; varying vec2 vLane; varying float vFar;', 'vLane = lane; vFar = -mvPosition.z;']);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vLane; varying float vFar;' + HEAD + `
      float rnd(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
      float band(float x, float centre, float wide, float soft){ return clamp((wide * .5 - abs(x - centre)) / soft + .5, 0., 1.); }`)
      .replace('#include <color_fragment>', `
        float x = vLane.x, s = vLane.y, side = abs(x), soft = max(fwidth(x), .004);
        vec4 broad = mot(vec4(150., .0050, -67., .0120)), some = mot(vec4(1100., .040, -470., .088)), bitty = texture2D(mottle, vec2(x, s) / 5.3), chip = texture2D(chips, vec2(x, s) / 1.9), rough = texture2D(chips, vec2(x * .8 + s * .6, s * .8 - x * .6) / 8.3);
        float near = 1. - smoothstep(18., 60., vFar);
        // 砕石 1 粒ずつの色。すき間は黒く、角は白く光る
        vec3 base = mix(vec3(.108, .096, .082), vec3(.170, .150, .126), broad.r * .55 + some.r * .45);
        vec3 grain = base * mix(.50, 1.62, chip.r) * mix(.26, 1.10, smoothstep(.04, .50, chip.g)) * mix(.80, 1.42, chip.b);
        grain = mix(grain, grain * vec3(1.22, .98, .78), step(.72, chip.a) * .7); grain += vec3(.23, .22, .20) * smoothstep(.93, .97, chip.r) * chip.g;
        vec3 c = mix(base * .93, grain, mix(.55, 1., near)) * mix(.74, 1.20, rough.r * rough.g + .22);
        float track = exp(-pow((side - 1.05) / .36, 2.)) + exp(-pow((side - 2.70) / .36, 2.)); c *= mix(.80, 1.16, bitty.b) * (1. - track * .13); c *= 1. - exp(-pow((side - 1.86) / .30, 2.)) * .10 * broad.g;   // 車輪の跡と、油の筋
        // ひび割れ: 18 m ごとの区切りの、およそ 3 つに 1 つ
        float block = floor(s / 18.), pick = rnd(mod(block, 660.) + 3.), kind = floor(rnd(mod(block, 660.) + 71.) * 4.); vec2 q = vec2(clamp(x / 9. + .5, .003, .997), fract(s / 18.)); if (pick < .17) q.x = 1. - q.x;
        vec3 cut = pick < .42 ? texture2DGradEXT(cracks, vec2((q.x + kind) * .25, q.y), vec2(dFdx(x) / 36., dFdx(s) / 18.), vec2(dFdy(x) / 36., dFdy(s) / 18.)).rgb : vec3(0.);
        float split = max(smoothstep(.08, .42, cut.r), smoothstep(.12, .6, cut.b) * .9), tar = smoothstep(.15, .5, cut.g);
        c = mix(c, vec3(.016, .014, .012), split * .88); c = mix(c, vec3(.028, .027, .027) * mix(.7, 1.3, chip.r), tar * .92);
        c *= 1. - .16 * smoothstep(.05, .5, cut.r + cut.b * .8) * (1. - split);
        // 線: 石の頭にだけ塗料が残り、はげて、ひびで切れている
        float wear = some.g * .36 + broad.b * .26 + bitty.g * .30 + rough.r * .12, hold = smoothstep(.12, .42, chip.g + (1. - near) * .3);
        float yellow = band(x, -.135, .115, soft) + band(x, .135, .115, soft), white = band(side, 3.72, .11, soft);
        float hair = smoothstep(.030, .012, abs(bitty.r - .5)) + smoothstep(.024, .010, abs(some.r - .47));   // 塗料だけに入った細かなひび
        float keepY = smoothstep(.585, .435, wear) * mix(.30, 1., hold) * smoothstep(.10, .34, chip.r + (1. - near) * .2) * (1. - .8 * clamp(hair, 0., 1.)), keepW = smoothstep(.640, .480, wear) * mix(.45, 1., hold) * (1. - .6 * clamp(hair, 0., 1.));
        float gone = 1. - max(split, tar);
        c = mix(c, vec3(.600, .205, .014) * mix(.66, 1.10, some.r) * mix(.78, 1.12, chip.b), yellow * (keepY * .94 + .09) * gone);
        c = mix(c, vec3(.600, .585, .540) * mix(.72, 1.08, some.a), white * (keepW * .90 + .06) * gone);
        // ふちは欠けて、砂がかぶる
        float rim = side + (some.b - .5) * .85 + (chip.r - .5) * .12; vec3 dust = desert(side, broad, vec4(.5), some, vec4(chip.r, 1., .45, .5)); c = mix(c, dust, max(smoothstep(3.98, 4.30, rim), smoothstep(4.38, 4.48, side))); c = mix(c, dust, smoothstep(.62, .85, broad.a * .7 + some.b * .3) * .28 * smoothstep(2.6, 4., side));
        diffuseColor.rgb = c;`)
      .replace('#include <output_fragment>', `float air = 1. - exp(-max(vFar - 500., 0.) / 5200.), away = smoothstep(420., 1100., vFar); outgoingLight = mix(outgoingLight, diffuseColor.rgb * vec3(1.02, .95, .88) * shade, away); outgoingLight = mix(outgoingLight, airColor * vec3(.66, .76, .92), air * .92);\n#include <output_fragment>`);
    sh.fragmentShader = sh.fragmentShader.replaceAll('texture2DGradEXT', 'textureGrad');
  };
  material.customProgramCacheKey = () => 'route66-road'; return material;
}

// 路面に白で描いた盾形の印(ROUTE / 66)。どちらの車線にも、走る人から読める向きで
function shields(spot, uniforms, span) {
  const W = 512, H = 700, canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; const c = canvas.getContext('2d'); c.strokeStyle = c.fillStyle = '#fff'; c.lineJoin = 'round';
  const shape = (k) => { c.beginPath(); const X = (x) => 256 + (x - 256) * k, Y = (y) => 350 + (y - 350) * k; c.moveTo(X(96), Y(40)); c.quadraticCurveTo(X(176), Y(84), X(256), Y(36)); c.quadraticCurveTo(X(336), Y(84), X(416), Y(40)); c.lineTo(X(478), Y(150)); c.quadraticCurveTo(X(424), Y(236), X(470), Y(345)); c.bezierCurveTo(X(520), Y(500), X(400), Y(610), X(256), Y(664)); c.bezierCurveTo(X(112), Y(610), X(-8), Y(500), X(42), Y(345)); c.quadraticCurveTo(X(88), Y(236), X(34), Y(150)); c.closePath(); };
  shape(1); c.lineWidth = 26; c.stroke(); c.textAlign = 'center'; c.textBaseline = 'middle';
  c.save(); c.translate(256, 172); c.scale(1, 1.25); c.font = '900 82px "Arial Black", Arial, sans-serif'; c.fillText('ROUTE', 0, 0, 330); c.restore();
  c.save(); c.translate(256, 398); c.scale(1, 1.3); c.font = '900 250px "Arial Black", Arial, sans-serif'; c.fillText('66', 0, 10, 350); c.restore();
  c.globalCompositeOperation = 'destination-out'; c.fillRect(0, 392, W, 9); c.fillRect(0, 232, W, 7); for (const x of [150, 362]) c.fillRect(x, 0, 7, 100);   // 型板のつなぎ目
  const map = new THREE.CanvasTexture(canvas); map.anisotropy = 8;
  const pos = [], uv = [], lane = [], index = [];
  for (const k of span) for (const x0 of [140, 1560, 3150, 4700, 6900, 8650, 10350]) for (const dir of [1, -1]) {
    const from = x0 + k * P + (dir > 0 ? 0 : 26), base = pos.length / 3, n = 4;
    for (let i = 0; i <= n; i++) for (const e of [-1, 1]) { const q = spot(from + dir * i / n * 5.4, dir * (LANE + .06) + dir * e * 1.45); pos.push(q.x, q.y + .014, q.z); uv.push(e < 0 ? 0 : 1, i / n); lane.push(dir * LANE + e * 1.45, from + i / n * 5.4); }
    for (let i = 0; i < n; i++) { const a = base + i * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('lane', new THREE.Float32BufferAttribute(lane, 2)); g.setIndex(index); g.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ name: 'Route66Shield', map, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  material.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, uniforms); passPosition(sh, ['attribute vec2 lane; varying vec2 vLane;', 'vLane = lane;']); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 vLane;' + HEAD).replace('#include <map_fragment>', `#include <map_fragment>
    { vec4 some = mot(vec4(1300., .050, -560., .100)), chip = texture2D(chips, vLane / 1.9); float wear = some.g * .6 + some.r * .25 + chip.r * .15; diffuseColor.a *= smoothstep(.72, .50, wear) * mix(.45, .95, smoothstep(.10, .40, chip.g)); diffuseColor.rgb = vec3(.62, .60, .55) * mix(.75, 1.1, chip.b); }`); };
  const m = new THREE.Mesh(g, material); m.name = 'Route66Shield'; m.renderOrder = 1; m.raycast = () => {}; return m;
}

// 木の電柱と電線(今までのルート66と同じく道の左側)。岩山の区間は離れて通る
function poles(scenery, spot, span) {
  const list = [], GAP = 60; for (let x = 0; x < P; x += GAP) if (x < ROCKY[0] - 100 || x > ROCKY[1] + 60) list.push(x);
  const wood = new THREE.MeshLambertMaterial({ color: 0x5d4632 }), pole = new THREE.CylinderGeometry(.11, .17, 9.4, 7), arm = new THREE.BoxGeometry(.13, .15, 2.5), count = list.length * span.length;
  const a = new THREE.InstancedMesh(pole, wood, count), b = new THREE.InstancedMesh(arm, wood, count), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), wires = []; let n = 0;
  for (const k of span) { let last = null; for (const x of list) {
    const p = spot(x + k * P, -15.5 - hash(x, 5) * .6), lean = new THREE.Quaternion().setFromEuler(new THREE.Euler((hash(x, 1) - .5) * .06, 0, (hash(x, 2) - .5) * .06)); q.setFromAxisAngle(up, p.turn - Math.PI / 2);
    a.setMatrixAt(n, M.compose(new THREE.Vector3(p.x, p.y + 4.4, p.z), lean, one)); b.setMatrixAt(n++, M.compose(new THREE.Vector3(p.x, p.y + 8.5, p.z), q, one));
    const top = [-1.1, -.35, 1.1].map((e) => new THREE.Vector3(p.x + Math.cos(p.turn) * -e, p.y + 8.66, p.z + Math.sin(p.turn) * e));
    if (last && x - last.x <= GAP) for (let w = 0; w < 3; w++) for (let i = 0; i < 6; i++) for (const t of [i / 6, (i + 1) / 6]) { const v = last.top[w].clone().lerp(top[w], t); v.y -= 4 * t * (1 - t) * .75; wires.push(v.x, v.y, v.z); }
    last = { x, top };
  } }
  for (const m of [a, b]) { m.name = 'Route66Pole'; m.frustumCulled = false; m.raycast = () => {}; scenery.add(m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x2b2622, transparent: true, opacity: .55 })); l.name = 'Route66Wires'; l.raycast = () => {}; scenery.add(l); return l;
}

// 岩注意の標識と、白い木の柵(岩山の区間)
function roadside(scenery, spot, span) {
  const add = (geometry, material, list, name) => { const m = new THREE.InstancedMesh(geometry, material, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.name = name; m.frustumCulled = false; m.raycast = () => {}; scenery.add(m); };
  const T4 = (p, dy, yaw, scale = [1, 1, 1], roll = 0) => new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y + dy, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, roll, 'YXZ')), new THREE.Vector3(...scale));
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256; const c = canvas.getContext('2d'); c.fillStyle = '#e8920e'; c.fillRect(0, 0, 256, 256); c.translate(128, 128); c.rotate(-Math.PI / 4); c.fillStyle = '#15120e'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 44px Arial, sans-serif'; c.fillText('WATCH', 0, -48); c.font = '700 26px Arial, sans-serif'; c.fillText('FOR', 0, 0); c.font = '700 44px Arial, sans-serif'; c.fillText('ROCKS', 0, 46); c.setTransform(1, 0, 0, 1, 0, 0); c.strokeStyle = '#15120e'; c.lineWidth = 5; c.strokeRect(10, 10, 236, 236);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const signs = [], backs = [], posts = [], rails = [], stakes = [];
  for (const k of span) {
    for (const [x, v, dir] of [[4560, 7.4, 1], [5230, 7.2, 1], [5960, -7.4, -1]]) { const p = spot(x + k * P, v), yaw = p.turn + (dir > 0 ? Math.PI : 0); signs.push(T4({ x: p.x + Math.sin(yaw) * .06, y: p.y, z: p.z + Math.cos(yaw) * .06 }, 2.35, yaw, [1, 1, 1], Math.PI / 4)); backs.push(T4(p, 2.35, yaw, [1, 1, 1], Math.PI / 4)); posts.push(T4(p, 1.35, yaw)); }
    for (let x = 5290; x < 5410; x += 3) { const p = spot(x + k * P, -7.6), q = spot(x + 3 + k * P, -7.6), h = hash(x, 3); stakes.push(T4(p, .55, p.turn, [1, .9 + h * .2, 1], (h - .5) * .12)); const len = Math.hypot(q.x - p.x, q.z - p.z), yaw = Math.atan2(q.x - p.x, q.z - p.z); for (const y of [.46, .92]) if (hash(x, y * 100) > .07) rails.push(new THREE.Matrix4().compose(new THREE.Vector3((p.x + q.x) / 2, (p.y + q.y) / 2 + y + (hash(x, y * 50) - .5) * .06, (p.z + q.z) / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan2(q.y - p.y, len) + (hash(x, y * 70) - .5) * .05, yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, len))); }
  }
  const steel = new THREE.MeshLambertMaterial({ color: 0x8b8d88 }), white = new THREE.MeshLambertMaterial({ color: 0xc9c4b6 });
  add(new THREE.PlaneGeometry(1.0, 1.0), new THREE.MeshLambertMaterial({ map }), signs, 'Route66Sign'); add(new THREE.BoxGeometry(1.0, 1.0, .04), steel, backs, 'Route66SignBack'); add(new THREE.BoxGeometry(.07, 2.9, .05), steel, posts, 'Route66SignPost');
  add(new THREE.BoxGeometry(.15, 1.3, .15), white, stakes, 'Route66Fence'); add(new THREE.BoxGeometry(.05, .15, 1), white, rails, 'Route66Fence');
}

// たまに生えているブッシュ。いつもこちらを向く板に、枝と葉の絵
function bushMap() {
  const N = 256, canvas = document.createElement('canvas'); canvas.width = N * 4; canvas.height = N; const c = canvas.getContext('2d'), rnd = seeded(77); c.lineCap = 'round';
  const tone = [[86, 92, 48], [112, 110, 66], [122, 118, 92], [176, 142, 74]];   // クレオソート・若い枝・セージ・枯れ草
  for (let k = 0; k < 4; k++) {
    c.save(); c.beginPath(); c.rect(k * N, 0, N, N); c.clip(); c.translate(k * N + 128, N); const grass = k === 3;
    for (let i = 0; i < (grass ? 260 : 120); i++) {
      const a = (rnd() + rnd() - 1) * (grass ? .95 : 1.25), l = (grass ? 110 : 120) + rnd() * 105 * (1 - Math.abs(a) * .35), light = .6 + rnd() * .55; let x = (rnd() - .5) * (grass ? 46 : 26), y = 0, d = a * .7;
      for (let s = 0; s < 7; s++) {
        const nx = x + Math.sin(d) * l / 7, ny = y - Math.cos(d) * l / 7, up = clamp(-ny / 225, 0, 1), g = light * (.55 + up * .75), [r, gg, b] = tone[k]; c.strokeStyle = grass ? `rgb(${r * g * 1.15},${gg * g * 1.15},${b * g * 1.15})` : `rgb(${78 * g + 16},${64 * g + 14},${46 * g + 12})`; c.lineWidth = grass ? 1.7 : 2.6 * (1 - s / 9); c.beginPath(); c.moveTo(x, y); c.lineTo(nx, ny); c.stroke(); x = nx; y = ny; d += (rnd() - .5) * .35 + a * .05;
        if (!grass && s > 1) for (let m = 0; m < 4; m++) { const q = g * (1.05 + rnd() * .75); c.fillStyle = `rgb(${r * q},${gg * q},${b * q})`; c.beginPath(); c.ellipse(x + (rnd() - .5) * 17, y + (rnd() - .5) * 15, 2 + rnd() * 2.6, 1.3 + rnd() * 1.6, rnd() * 3, 0, TAU); c.fill(); }
      }
    }
    c.restore();
  }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; return map;
}
function billboard(geometry, material, eyeFade) {
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n attribute vec4 spotAt; attribute vec3 look;').replace('#include <uv_vertex>', '#include <uv_vertex>\n #ifdef USE_MAP\n vMapUv = vec2((look.x + (look.z > 0. ? uv.x : 1. - uv.x) * .98 + .01) * .25, uv.y);\n #endif')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <project_vertex>', `vec3 rightward = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0]) + vec3(1e-5, 0., 0.));
        vec4 at = modelMatrix * vec4(spotAt.xyz, 1.); at.xyz += rightward * position.x * spotAt.w * look.y; at.y += position.y * spotAt.w - .06; vec4 mvPosition = viewMatrix * at; gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal + vec3(0., 0., .2)); vec3 geometryNormal = normal;');
  };
  material.customProgramCacheKey = () => 'route66-bush';
}
function bushes(scenery, surface, span) {
  const material = new THREE.MeshLambertMaterial({ name: 'Route66Bush', map: bushMap(), alphaTest: .36, side: THREE.DoubleSide }); billboard(null, material);
  const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, .5, 0);
  const BLOCK = 1200, lists = Array.from({ length: P / BLOCK }, () => []);
  const put = (x, z, size, kind, wide) => { const [k] = [Math.floor(mod(x, P) / BLOCK)], X = mod(x, P), { y, v } = surface(X, z); if (Math.abs(v) < 8.5 || lotAt(X, v, 3)) return; lists[k].push([X, y, z, size, kind, wide, hash(x * 10, z * 10, 5) - .5]); };
  // まばら: 広い砂漠に、ところどころ。数株が集まる所もある
  const rnd = seeded(20660);
  for (let n = 0; n < 2100; n++) {
    const x = rnd() * P, v = (rnd() < .5 ? -1 : 1) * (10 + Math.pow(rnd(), 1.6) * 560); const z0 = surfaceZ(surface, x, v); const few = rnd() < .22 ? 2 + Math.floor(rnd() * 5) : 1;
    for (let k = 0; k < few; k++) { const kind = rnd() < .5 ? 0 : rnd() < .5 ? 1 : 2; put(x + (k ? (rnd() - .5) * 16 : 0), z0 + (k ? (rnd() - .5) * 16 : 0), .55 + rnd() * rnd() * 1.5, kind, 1.05 + rnd() * .55); }
  }
  // 道ばたの枯れ草。岩山のすそには多め
  for (let n = 0; n < 900; n++) { const hill = n % 2, x = hill ? ROCKY[0] + rnd() * (ROCKY[1] - ROCKY[0]) : rnd() * P, v = (rnd() < .5 ? -1 : 1) * (8.8 + rnd() * rnd() * (hill ? 34 : 8)); put(x, surfaceZ(surface, x, v), .32 + rnd() * .42, hill && rnd() < .35 ? 1 : 3, 1.1 + rnd() * .4); }
  lists.forEach((list) => {
    const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.attributes.position = quad.attributes.position; g.attributes.uv = quad.attributes.uv; g.attributes.normal = quad.attributes.normal; g.instanceCount = list.length;
    g.setAttribute('spotAt', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => b.slice(0, 4))), 4)); g.setAttribute('look', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((b) => [b[4], b[5], b[6]])), 3));
    const box = new THREE.Box3(); for (const b of list) box.expandByPoint(new THREE.Vector3(b[0], b[1], b[2])); box.max.y += 3; g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    for (const k of span) { const m = new THREE.Mesh(g, material); m.position.x = k * P; m.name = 'Route66Bush'; m.raycast = () => {}; scenery.add(m); }
  });
}
const surfaceZ = (surface, x, v) => { let z = v; for (let k = 0; k < 3; k++) z += v - surface(x, z).v; return z; };

// ---- 近くの石ころ ---- 今までのルート66と同じ、砂漠に散らばる色とりどりの石。カメラの近くだけ
export function createRoute66Desert(scene, course) {
  const REACH = 95, CELL = 3.3, cells = Math.ceil(REACH / CELL), most = (cells * 2 + 1) ** 2, wx = Math.round(P / CELL), rnd = seeded(9);
  const shape = new THREE.IcosahedronGeometry(1, 1), p = shape.attributes.position, seen = new Map();   // ごつごつした石: 球の点を、位置ごとに出し入れする
  for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); if (!seen.has(key)) seen.set(key, .74 + rnd() * .42); const k = seen.get(key); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } shape.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff }); material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(normalize(vNormal) * .4 + (viewMatrix * vec4(0., 1., 0., 0.)).xyz * .8); vec3 geometryNormal = normal;'); };   // 夜のライトで光りすぎないように
  const mesh = new THREE.InstancedMesh(shape, material, most); mesh.name = 'Route66Pebbles'; mesh.frustumCulled = false; mesh.raycast = () => {}; mesh.count = 0; scene.add(mesh);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
  const colours = [0xb5ada0, 0xc0a878, 0xb07c5e, 0xa88f6c, 0x7d6a58, 0x9b6a50].map((c) => new THREE.Color(c)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3();
  const SIDE = cells * 2 + 4, keyA = new Int32Array(SIDE * SIDE).fill(1e9), keyB = new Int32Array(SIDE * SIDE), kept = new Float32Array(SIDE * SIDE * 19), live = new Uint8Array(SIDE * SIDE);
  const lay = (a, b, k) => {   // 1 マスに 1 つまで。一度計算したら覚えておく
    keyA[k] = a; keyB[k] = b; live[k] = 0; const w = mod(a, wx), x = (a + hash(w, b, 11) - .5) * CELL, z = (b + hash(w, b, 23) - .5) * CELL; if (hash(w, b, 3) > .60) return;
    const { y, v } = course.surface(x, z), away = Math.abs(v); if (away < 5.6 || lotAt(mod(x, P), v, 1)) return;
    const big = hash(w, b, 71), rocky = mod(x, P) > ROCKY[0] && mod(x, P) < ROCKY[1], r = (.05 + hash(w, b, 37) * .15) * (big > (rocky ? .90 : .975) && away > 9 ? 2.2 + hash(w, b, 73) * (rocky ? 3 : 1.6) : 1) * (away < 8 ? .6 : 1);
    size.set(r * (.8 + hash(w, b, 43) * .6), r * (.5 + hash(w, b, 41) * .45), r * (.8 + hash(w, b, 47) * .6)); e.set((hash(w, b, 53) - .5) * .7, hash(w, b, 59) * TAU, (hash(w, b, 61) - .5) * .7); M.compose(at.set(x, y + size.y * .35, z), q.setFromEuler(e), size); kept.set(M.elements, k * 19);
    const c = colours[Math.floor(hash(w, b, 67) * colours.length)], l = .72 + hash(w, b, 69) * .5; kept.set([c.r * l, c.g * l, c.b * l], k * 19 + 16); live[k] = 1;
  };
  const was = new THREE.Vector3(1e9, 0, 0), faced = new THREE.Vector3(), look = new THREE.Vector3(), IM = mesh.instanceMatrix.array, IC = mesh.instanceColor.array;
  return { mesh, update(camera, hidden) {
    mesh.visible = !hidden; if (hidden) return; camera.getWorldDirection(look); look.y = 0; look.normalize(); const p = camera.position;
    if ((p.x - was.x) ** 2 + (p.z - was.z) ** 2 < 25 && look.dot(faced) > .96) return; was.copy(p); faced.copy(look);
    const gx = Math.round((p.x + look.x * 8) / CELL), gz = Math.round((p.z + look.z * 8) / CELL); let n = 0;
    for (let j = -cells; j <= cells; j++) for (let i = -cells; i <= cells; i++) {
      const dx = i * CELL, dz = j * CELL, d2 = dx * dx + dz * dz; if (d2 > REACH * REACH || (d2 > 400 && dx * look.x + dz * look.z < -.1 * Math.sqrt(d2))) continue;
      const a = gx + i, b = gz + j, k = mod(b, SIDE) * SIDE + mod(a, SIDE); if (keyA[k] !== a || keyB[k] !== b) lay(a, b, k); if (!live[k] || (d2 > 3000 && kept[k * 19] < .09 && kept[k * 19 + 2] < .09 && (a + b) % 2)) continue;
      IM.set(kept.subarray(k * 19, k * 19 + 16), n * 16); IC.set(kept.subarray(k * 19 + 16, k * 19 + 19), n * 3); n++;
    }
    mesh.count = n; for (const x of [mesh.instanceMatrix, mesh.instanceColor]) { x.updateRange.count = n * x.itemSize; x.needsUpdate = true; }
  } };
}
