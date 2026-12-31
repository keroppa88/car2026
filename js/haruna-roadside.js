// 榛名山(実写風): 台地の塀、崖ぎわの草地、街灯、電柱(利用者の指示、2026-12-31)。場所は map/haruna-course.json の roadside。
// レトロ版(初号作)には使わない。
import * as THREE from '../lib/three.module.js';
const hash = (x, z, k = 0) => { const v = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const lambert = (o) => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...o });
const mesh = (pos, material, name, uv) => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.name = name; m.castShadow = m.receiveShadow = true; return m;
};

// ---- 塀 ---- 折れ線を 1 続きの形で押し出す。角は両側の面をぴったり合わせ(すき間なし)、両はしは断面でふさぐ
export function gardenWall({ run, inside, top, roof, white }) {
  const n = run.length, dir = run.slice(1).map((p, i) => { const l = Math.hypot(p[0] - run[i][0], p[1] - run[i][1]); return [(p[0] - run[i][0]) / l, (p[1] - run[i][1]) / l, l]; });
  const mid = Math.floor(n / 2), side = inside(run[mid][0] - dir[mid - 1][1] * .3 - dir[mid - 1][0] * .3, run[mid][1] + dir[mid - 1][0] * .3 - dir[mid - 1][1] * .3) ? 1 : -1;   // 台の内側の向き
  // 横の位置 o(+ が台の内側)での各点
  const at = run.map((p, i) => { const a = dir[Math.max(0, i - 1)], b = dir[Math.min(n - 2, i)], ax = -a[1] * side, az = a[0] * side, bx = -b[1] * side, bz = b[0] * side, k = Math.max(.5, 1 + ax * bx + az * bz); return (o) => [p[0] + (ax + bx) / k * o, p[1] + (az + bz) / k * o]; });
  const S = [0]; for (const d of dir) S.push(S.at(-1) + d[2]);
  const IN = .17, T = .15, H = 1.6, sweep = (profile, caps) => {   // profile: [横, 高さ] の閉じた輪
    const v = [], uv = [], m = profile.length;
    for (let i = 0; i + 1 < n; i++) for (let q = 0; q < m; q++) {
      const [o0, y0] = profile[q], [o1, y1] = profile[(q + 1) % m], a = at[i](IN + o0), b = at[i + 1](IN + o0), c = at[i + 1](IN + o1), d = at[i](IN + o1), l = Math.hypot(o1 - o0, y1 - y0);
      v.push(a[0], top + y0, a[1], b[0], top + y0, b[1], c[0], top + y1, c[1], a[0], top + y0, a[1], c[0], top + y1, c[1], d[0], top + y1, d[1]);
      const s = S[i] / 1.5, e = S[i + 1] / 1.5, w = l / 1.5; uv.push(s, 0, e, 0, e, w, s, 0, e, w, s, w);
    }
    if (caps) for (const i of [0, n - 1]) for (let q = 1; q + 1 < m; q++) for (const [o, y] of [profile[0], profile[q], profile[q + 1]]) { const a = at[i](IN + o); v.push(a[0], top + y, a[1]); uv.push(o, y); }
    return [v, uv];
  };
  const out = [], add = (profile, material, name) => { const [v, uv] = sweep(profile, true), m = mesh(v, material, name, uv); out.push(m); return m; };
  const wall = add([[-T, -.02], [T, -.02], [T, H + .04], [-T, H + .04]], white, 'haruna-wall');
  add([[-T - .015, -.02], [T + .015, -.02], [T + .015, .25], [-T - .015, .25]], lambert({ color: 0x3a3a38 }), 'haruna-wall-base');
  const E = T + .20; add([[-E, H - .05], [E, H - .05], [E, H + .03], [0, H + .30], [-E, H + .03]], roof, 'haruna-wall-roof');      // 瓦の小さな三角屋根(軒に厚み)
  add([[-.075, H + .24], [.075, H + .24], [.075, H + .37], [-.075, H + .37]], lambert({ color: 0x2a2f35 }), 'haruna-wall-roof');   // 棟の瓦
  return { meshes: out, wall };
}

// ---- 近くの地面 ---- 見えている面(舗装・路肩・草)の三角形を 4m の升目に入れて、いちばん上の高さを返す
function surfaces(roots, [x0, z0, x1, z1]) {
  const cells = new Map(), list = [];
  for (const root of roots) root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material) || !/^Gunma(Road|Shoulder|Grass)$/.test(o.material.name) || o.userData.level && o.userData.level !== 'fine') return;
    const p = o.geometry.attributes.position, ix = o.geometry.index?.array, N = ix ? ix.length : p.count;
    for (let t = 0; t < N; t += 3) {
      const [a, b, c] = ix ? [ix[t], ix[t + 1], ix[t + 2]] : [t, t + 1, t + 2], X = [p.getX(a), p.getX(b), p.getX(c)], Z = [p.getZ(a), p.getZ(b), p.getZ(c)], lx = Math.min(...X), hx = Math.max(...X), lz = Math.min(...Z), hz = Math.max(...Z);
      if (hx < x0 || lx > x1 || hz < z0 || lz > z1) continue;
      const T = { X, Y: [p.getY(a), p.getY(b), p.getY(c)], Z, o, v: [a, b, c] }; list.push(T);
      for (let i = Math.floor(lx / 4); i <= hx / 4; i++) for (let j = Math.floor(lz / 4); j <= hz / 4; j++) { const k = i * 65536 + j; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(T); }
    }
  });
  const height = (x, z, only) => { let y = -Infinity;
    for (const { X, Y, Z, o } of cells.get(Math.floor(x / 4) * 65536 + Math.floor(z / 4)) || []) { if (only && !only(o)) continue; const d = (Z[1] - Z[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Z[0] - Z[2]); if (Math.abs(d) < 1e-9) continue; const a = ((Z[1] - Z[2]) * (x - X[2]) + (X[2] - X[1]) * (z - Z[2])) / d, b = ((Z[2] - Z[0]) * (x - X[2]) + (X[0] - X[2]) * (z - Z[2])) / d; if (a < -1e-6 || b < -1e-6 || a + b > 1.000001) continue; y = Math.max(y, a * Y[0] + b * Y[1] + (1 - a - b) * Y[2]); }
    return y; };
  const tone = (x, z) => { let y = -Infinity, hit = null;   // いちばん上の面の色(頂点の色)
    for (const T of cells.get(Math.floor(x / 4) * 65536 + Math.floor(z / 4)) || []) { const { X, Y, Z } = T, d = (Z[1] - Z[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Z[0] - Z[2]); if (Math.abs(d) < 1e-9) continue; const a = ((Z[1] - Z[2]) * (x - X[2]) + (X[2] - X[1]) * (z - Z[2])) / d, b = ((Z[2] - Z[0]) * (x - X[2]) + (X[0] - X[2]) * (z - Z[2])) / d; if (a < -1e-6 || b < -1e-6 || a + b > 1.000001) continue; const h = a * Y[0] + b * Y[1] + (1 - a - b) * Y[2]; if (h > y) { y = h; hit = [T, [a, b, 1 - a - b]]; } }
    const c = hit?.[0].o.geometry.attributes.color; return c && hit[0].o.material.name === 'GunmaGrass' ? [0, 1, 2].map((q) => hit[0].v.reduce((s, v, k) => s + c.array[v * 3 + q] * hit[1][k], 0)) : null; };
  return { list, height, tone };
}

// ---- 草地 ---- 塗った形で地面の三角形を切り抜き、同じ場所に草の面を重ねる(形は塗ったまま)
function lawn(poly, list, color, flat = false) {   // flat: 真上へだけ持ち上げる(曲がった面でも、升目のつなぎ目にすき間ができない)
  const parts = THREE.ShapeUtils.triangulateShape(poly.map(([x, z]) => new THREE.Vector2(x, z)), []).map((t) => t.map((k) => poly[k])), pos = [], n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const X = poly.map((p) => p[0]), Z = poly.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), z0 = Math.min(...Z), z1 = Math.max(...Z);
  for (const T of list) {
    if (Math.max(...T.X) < x0 || Math.min(...T.X) > x1 || Math.max(...T.Z) < z0 || Math.min(...T.Z) > z1) continue;
    const P0 = [0, 1, 2].map((k) => [T.X[k], T.Y[k], T.Z[k]]); a.set(P0[1][0] - P0[0][0], P0[1][1] - P0[0][1], P0[1][2] - P0[0][2]); b.set(P0[2][0] - P0[0][0], P0[2][1] - P0[0][1], P0[2][2] - P0[0][2]); n.crossVectors(a, b); if (n.lengthSq() < 1e-10) continue; n.normalize(); if (n.y < 0) n.negate(); if (flat) n.set(0, 1.3, 0);
    for (const Q of parts) {
      const turn = Math.sign((Q[1][0] - Q[0][0]) * (Q[2][1] - Q[0][1]) - (Q[1][1] - Q[0][1]) * (Q[2][0] - Q[0][0])); let P = P0;
      for (let e = 0; e < 3 && P.length; e++) { const [ax, az] = Q[e], [bx, bz] = Q[(e + 1) % 3], s = (p) => turn * ((bx - ax) * (p[2] - az) - (bz - az) * (p[0] - ax)), O = [];
        P.forEach((p, k) => { const q = P[(k + 1) % P.length], u = s(p), w = s(q); if (u >= 0) O.push(p); if ((u >= 0) !== (w >= 0)) { const t = u / (u - w); O.push(p.map((v, c) => mix(v, q[c], t))); } }); P = O; }
      for (let k = 1; k + 1 < P.length; k++) for (const p of [P[0], P[k], P[k + 1]]) pos.push(p[0] + n.x * .03, p[1] + n.y * .03, p[2] + n.z * .03);
    }
  }
  return green(pos, color);
}
function green(pos, color) {
  const m = mesh(pos, lambert({ name: 'GunmaGrass', vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 'akagi-lawn');
  const n = m.geometry.attributes.normal, sum = new Map(), key = (i) => Math.round(pos[i * 3] * 20) + ',' + Math.round(pos[i * 3 + 2] * 20);   // 同じ場所の点は、面の向きをならす
  for (let i = 0; i < n.count; i++) { const s = n.getY(i) < 0 ? -1 : 1, k = key(i), v = sum.get(k) || [0, 0, 0]; v[0] += n.getX(i) * s; v[1] += n.getY(i) * s; v[2] += n.getZ(i) * s; sum.set(k, v); }
  for (let i = 0; i < n.count; i++) { const v = sum.get(key(i)), l = Math.hypot(...v) || 1; n.setXYZ(i, v[0] / l, v[1] / l, v[2] / l); }
  m.geometry.setAttribute('color', new THREE.Float32BufferAttribute(pos.map((_, k) => color[k % 3]), 3)); return m;
}
// 崖の側面: 舗装のふち(top)から、塗った線(out)の地面まで、草の斜面でおおう
function bank(rows, topY, height, color) {
  const R = 9, G = rows.map(([t, o]) => { const y0 = topY(...t), g = height(...o), y1 = (g > -Infinity ? g : y0 - 6) - .1;
    return Array.from({ length: R + 1 }, (_, j) => { const u = j / R, x = mix(t[0], o[0], u), z = mix(t[1], o[1], u), own = height(x, z), y = mix(y0, y1, u) + Math.sin(u * Math.PI) * .45 + (j && j < R ? (hash(x, z) - .5) * .22 : 0); return [x, j ? Math.max(y, own + .04) : y, z]; }); });
  const pos = [], quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i + 1 < G.length; i++) for (let j = 0; j < R; j++) quad(G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]);
  for (const g of [G[0], G.at(-1)]) for (let j = 0; j < R; j++) { const low = (p) => [p[0], G[0] === g ? g[R][1] - 1 : g[R][1] - 1, p[2]]; quad(g[j], g[j + 1], low(g[j + 1]), low(g[j])); }   // 両はしの横
  const m = green(pos, color); return m;
}

// 境目のギザギザを消す帯: 線に沿って細かい面を張る。高さは、線に沿った前後のいちばん高い所をならした物(段差のギザギザが下に隠れる)。
// paved: 舗装と草のさかい(線の片側が舗装)。false は草どうしの段差
function seam({ line, paved, wide }, height, far, color, other) {
  const off = (x, z) => other ? Math.min(...other.slice(1).map((b, i) => { const a = other[i], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v))); return Math.hypot(x - a[0] - u * t, z - a[1] - v * t); })) : 99;
  const pts = []; for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i], line[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(l / .5)); for (let t = 0; t < m; t++) pts.push([mix(a[0], b[0], t / m), mix(a[1], b[1], t / m)]); } pts.push(line.at(-1));
  let P = pts; for (let n = 0; n < 24; n++) P = P.map((p, i) => i && i + 1 < P.length ? [0, 1].map((k) => (P[i - 1][k] + 2 * p[k] + P[i + 1][k]) / 4) : p);   // 角を丸める
  const N = P.length, dir = P.map((_, i) => { const a = P[Math.max(0, i - 2)], b = P[Math.min(N - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const c = P[N >> 1], d = dir[N >> 1], out = far(c[0] + d[0] * 3, c[1] + d[1] * 3) > far(c[0] - d[0] * 3, c[1] - d[1] * 3) ? 1 : -1;   // 道から遠いほう(草の側)が +
  const O = paved ? [-1.6, -1.1, -.7, -.35, 0, .35, .8, 1.4, 2.1, 2.9, 3.8] : Array.from({ length: 17 }, (_, k) => (k / 8 - 1) * wide), last = O.length - 1;
  const at = (i, j) => [P[i][0] + dir[i][0] * out * O[j], P[i][1] + dir[i][1] * out * O[j]], Y = O.map((_, j) => {
    const raw = P.map((_, i) => height(...at(i, j))); for (let i = 0; i < N; i++) if (raw[i] === -Infinity) raw[i] = raw[i - 1] ?? raw.find((v) => v > -Infinity) ?? 0;
    if (j === 0 || j === last) return raw.map((v) => v + .012);
    const top = raw.map((_, i) => Math.max(...raw.slice(Math.max(0, i - 3), i + 4))), box = top.map((_, i) => { const s = top.slice(Math.max(0, i - 4), i + 5); return s.reduce((a, b) => a + b, 0) / s.length; }), ends = (i) => Math.min(1, i / 4, (N - 1 - i) / 4);
    return raw.map((v, i) => mix(v, Math.max(box[i], v), ends(i) * Math.max(0, Math.min(1, (off(...at(i, j)) - 3) / 2.5))) + (paved ? .03 : .02)); });
  for (let n = 0; n < (paved ? 2 : 6); n++) for (let j = 1; j < last; j++) for (let i = 0; i < N; i++) Y[j][i] = Math.max(Y[j][i], (Y[j - 1][i] + Y[j + 1][i]) / 2);   // 横にもなめらかに
  const pos = [], ext = [], quad = (a, b) => { for (const [i, j] of [[a, b], [a + 1, b], [a + 1, b + 1], [a, b], [a + 1, b + 1], [a, b + 1]]) { const [x, z] = at(i, j); pos.push(x, Y[j][i], z); ext.push(3 + O[j], 99, 1); } };
  for (let i = 0; i + 1 < N; i++) for (let j = 0; j < last; j++) if (paved || off(...at(i, j)) > 2.4 && !O.some((_, q) => Math.abs(q - j) < 2 && height(...at(i, q), (o) => o.material.name !== 'GunmaGrass') > height(...at(i, q), (o) => o.material.name === 'GunmaGrass'))) quad(i, j);   // 草どうしの帯は、舗装の上にはかぶせない
  const m = green(pos, color); if (!paved) return m;
  m.geometry.deleteAttribute('color'); m.geometry.setAttribute('extra', new THREE.Float32BufferAttribute(ext, 3)); m.geometry.userData.band = m.geometry.userData.side = true;   // 材質は akagi-real.js の lane(舗装から草へぼかす)
  m.material = lambert({ name: 'GunmaRoad', color: 0x4a4c4e, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); m.name = 'haruna-seam'; return m;
}

// 1 枚のなめらかな草地で張り直す: poly の中を 50cm 升目にし、今ある面(段差・飛び出し・舗装)の上に、ぴんと張った膜のようにかぶせる。
// solid(塀の台)の側は自由な高さ、ほかのふちは今の地面の高さに合わせる
function meadow(poly, solid, { height, tone, list }, color, S = .5, plain = false) {
  const has = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [u, v] = P[j]; if ((b > z) !== (v > z) && x < (u - a) * (z - b) / (v - b) + a) c = !c; } return c; };
  const X = poly.map((p) => p[0]), Z = poly.map((p) => p[1]), x0 = Math.min(...X) - 1, z0 = Math.min(...Z) - 1, W = Math.ceil((Math.max(...X) + 1 - x0) / S) + 1, D = Math.ceil((Math.max(...Z) + 1 - z0) / S) + 1;
  // plain: こぶや段差を残さない。ふちから 2.5m より内側では、手前に重ねた草の面(verge など)の形を無視して、下の地面だけを見る
  const edge = (x, z) => Math.min(...poly.map((a, i) => { const b = poly[(i + 1) % poly.length], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v))); return Math.hypot(x - a[0] - u * t, z - a[1] - v * t); })), over = /^(akagi-(verge|lawn|meadow-patch)|haruna-seam)$/, under = (o) => !over.test(o.name);
  const kind = new Uint8Array(W * D), raw = new Float32Array(W * D), y = new Float32Array(W * D);   // 0: 使わない, 1: 中, 2: ふちの外(固定)
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const x = x0 + i * S, z = z0 + j * S, k = j * W + i, deep = plain && has(poly, x, z) && edge(x, z) > 2.5, q = S * .5;
    let h = height(x, z, deep ? under : null); if (plain && has(poly, x, z)) for (const [a, b] of [[-q, 0], [q, 0], [0, -q], [0, q], [-q, -q], [q, q], [-q, q], [q, -q]]) h = Math.max(h, height(x + a, z + b, deep ? under : null)); kind[k] = has(poly, x, z) ? 1 : has(solid, x, z) || h === -Infinity ? 0 : 2; raw[k] = y[k] = h === -Infinity ? -1e3 : h; }
  const near = (k) => [k - 1, k + 1, k - W, k + W].filter((q) => kind[q]);
  for (let n = 0; n < 700; n++) for (let k = W; k < W * D - W; k++) if (kind[k] === 1) { const q = near(k); if (!q.length) continue; let s = 0; for (const v of q) s += y[v]; y[k] = Math.max(raw[k], y[k] + 1.6 * (s / q.length - y[k])); }
  for (let pass = 0; pass < 2; pass++) for (let k = W; k < W * D - W; k++) if (!kind[k]) { const q = near(k); if (q.length) { y[k] = q.reduce((s, v) => s + y[v], 0) / q.length; if (pass) kind[k] = 3; } }   // 台の側の 1 升目は、となりの高さをのばす
  const tri = []; for (let j = 0; j + 1 < D; j++) for (let i = 0; i + 1 < W; i++) { const k = j * W + i, q = [k, k + 1, k + W + 1, k + W]; if (q.some((v) => y[v] < -900)) continue; for (const t of [[0, 1, 2], [0, 2, 3]]) tri.push({ X: t.map((v) => x0 + (q[v] % W) * S), Y: t.map((v) => y[q[v]]), Z: t.map((v) => z0 + Math.floor(q[v] / W) * S) }); }
  if (plain) for (const o of new Set(list.map((t) => t.o))) if (over.test(o.name) || o.name === 'akagi-roadside') {   // 上に出るこぶは、新しい面の下へ沈める
    // 範囲の外にまたがる三角の角は動かさない(外側に穴があくため)
    const p = o.geometry.attributes.position, ix = o.geometry.index, N = ix ? ix.count : p.count, at = (t) => ix ? ix.getX(t) : t, inside = (i) => { const x = p.getX(i), z = p.getZ(i); return !(x < x0 || z < z0 || x > x0 + (W - 1) * S || z > z0 + (D - 1) * S) && has(poly, x, z); }, name = (i) => p.getX(i).toFixed(2) + ',' + p.getZ(i).toFixed(2), keep = new Set(), move = new Set();
    for (let t = 0; t + 2 < N; t += 3) { const v = [at(t), at(t + 1), at(t + 2)], c = v.map(inside); if (c.every(Boolean)) v.forEach((i) => move.add(i)); else if (c.some(Boolean)) v.forEach((i) => { keep.add(name(i)); }); }
    for (const i of move) { if (keep.has(name(i))) continue; const k = Math.round((p.getZ(i) - z0) / S) * W + Math.round((p.getX(i) - x0) / S); p.setY(i, Math.min(p.getY(i), y[k] - .35)); } p.needsUpdate = true; }
  // 色: ふちではまわりの草の色に合わせ、2m ほどで普通の草地の色へ
  const C = Array.from({ length: W * D }, (_, k) => (kind[k] === 2 && tone(x0 + (k % W) * S, z0 + Math.floor(k / W) * S)) || color);
  for (let n = 0; n < 60; n++) for (let k = W; k < W * D - W; k++) if (kind[k] === 1 || kind[k] === 3) { const q = near(k); if (q.length) C[k] = [0, 1, 2].map((c) => mix(q.reduce((s, v) => s + C[v][c], 0) / q.length, color[c], .035)); }
  const m = lawn(poly, tri, color, true), P = m.geometry.attributes.position, A = m.geometry.attributes.color;
  for (let i = 0; i < P.count; i++) { const fx = Math.max(0, Math.min(W - 1.001, (P.getX(i) - x0) / S)), fz = Math.max(0, Math.min(D - 1.001, (P.getZ(i) - z0) / S)), a = Math.floor(fx), b = Math.floor(fz), u = fx - a, v = fz - b, k = b * W + a; A.setXYZ(i, ...[0, 1, 2].map((c) => mix(mix(C[k][c], C[k + 1][c], u), mix(C[k + W][c], C[k + W + 1][c], u), v))); }
  return m;
}

const cyl = (a, b, h, k = 8) => new THREE.CylinderGeometry(a, b, h, k, 1), box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
function joined(list) {   // [形, 色, x, y, z, 回転x, y, z] をまとめる
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [g0, colour, x, y, z, rx = 0, ry = 0, rz = 0] of list) { const g = g0.toNonIndexed().rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z); c.set(colour); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b); }
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); return g;
}
const LAMP_H = 6.6, REACH = 1.9;
function lampShape() {   // 銀色の柱。道の側(+x)へ腕を出し、先に平たい灯具
  const s = '#8d9294', l = [[cyl(.055, .085, LAMP_H, 9), s, 0, LAMP_H / 2, 0], [cyl(.13, .14, .35, 9), s, 0, .17, 0], [box(.13, .34, .10), '#6f7476', .09, 1.35, 0]];
  const bend = [[0, LAMP_H], [.18, LAMP_H + .42], [.62, LAMP_H + .66], [REACH, LAMP_H + .74]];
  for (let i = 0; i + 1 < bend.length; i++) { const [a, b] = [bend[i], bend[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) + .04; l.push([cyl(.04, .045, L, 7), s, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0, 0, 0, Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2]); }
  l.push([box(.72, .10, .26), '#7b8082', REACH + .28, LAMP_H + .73, 0]); return joined(l);
}
const POLE_H = 9.6, ARMS = [9.0], PINS = [-.75, 0, .75];
function poleShape(extra) {   // コンクリートの電柱。腕金は電線と直角(z 方向)
  const c = '#9c9a93', steel = '#8a8f90', white = '#e6e4dc', l = [[cyl(.10, .165, POLE_H, 11), c, 0, POLE_H / 2, 0]];
  for (const y of ARMS) { l.push([box(.075, .075, 1.8), steel, .13, y, 0]); for (const z of PINS) l.push([cyl(.045, .06, .16, 7), white, .13, y + .12, z]); }
  l.push([box(.05, .05, .5), steel, .05, 6.9, .25], [box(.02, .36, .20), '#d9b838', .165, 1.75, 0]);
  for (let i = 0; i < 11; i++) l.push([cyl(.009, .009, .22, 4), steel, 0, 2.6 + i * .45, (i % 2 ? 1 : -1) * .20, Math.PI / 2]);
  if (extra) l.push([cyl(.25, .25, .78, 14), '#a4a7a5', -.05, 7.35, -.46], [cyl(.12, .25, .10, 14), '#a4a7a5', -.05, 7.79, -.46], [box(.10, .07, .5), steel, 0, 7.05, -.25]);
  return joined(l);
}

export function harunaRoadside({ data, group, ground, scenery, colliders, nearestRoute, route, slabTop, MEADOW }) {
  const near = surfaces([group, ground, scenery], data.box), color = MEADOW, add = (m) => { scenery.add(m); return m; };
  for (const P of data.lawns || []) add(lawn(P, near.list, color));
  const far = (x, z) => nearestRoute(x, z, 30).d; for (const S of data.seams || []) add(seam(S, near.height, far, color, S.paved ? null : data.seams[0].line));
  for (const M of data.meadows || []) { const all = surfaces([group, ground, scenery], M.box); add(meadow(M.poly, M.wall ? data.terrace : [], all, color, M.step, M.plain)); }
  for (const B of data.banks || []) add(bank(B, slabTop, near.height, color));
  const shapeAt = (list, geometry, name) => { const m = new THREE.InstancedMesh(geometry, lambert({ name: 'HarunaPole', vertexColors: true, side: THREE.FrontSide }), list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.name = name; m.castShadow = true; m.frustumCulled = true; m.computeBoundingSphere(); return add(m); };
  const hits = [], hit = (x, y, z, r) => { for (const [a, b, c, d] of [[-r, -r, r, -r], [r, -r, r, r], [r, r, -r, r], [-r, r, -r, -r]]) hits.push(x + a, y - .2, z + b, x + c, y - .2, z + d, x + c, y + 2.5, z + d, x + a, y - .2, z + b, x + c, y + 2.5, z + d, x + a, y + 2.5, z + b); };
  const Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);

  // ---- 街灯 ---- 腕はいちばん近い道のほうへ
  const lamps = (data.lamps || []).map(([x, z]) => { const p = route[Math.max(0, nearestRoute(x, z, 30).i)], a = Math.atan2(-(p.z - z), p.x - x), y = near.height(x, z); hit(x, y, z, .14); return { x, z, y, dx: Math.cos(a), dz: -Math.sin(a), m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(Y, a), one) }; });
  let heads = null, glow = null;
  if (lamps.length) {
    shapeAt(lamps.map((l) => l.m), lampShape(), 'haruna-lamp');
    heads = new THREE.InstancedMesh(box(.62, .035, .20).translate(REACH + .28, LAMP_H + .672, 0), new THREE.MeshBasicMaterial({ color: 0xb9bab4 }), lamps.length); lamps.forEach((l, i) => heads.setMatrixAt(i, l.m)); heads.name = 'haruna-lamp-head'; heads.computeBoundingSphere(); add(heads);
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 1, 32, 32, 31); g.addColorStop(0, 'rgba(255,232,190,.95)'); g.addColorStop(.18, 'rgba(255,214,150,.42)'); g.addColorStop(1, 'rgba(255,200,130,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap((l) => [l.x + l.dx * (REACH + .28), l.y + LAMP_H + .62, l.z + l.dz * (REACH + .28)]), 3));
    glow = new THREE.Points(pg, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), size: 2.6, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glow.name = 'haruna-lamp-glow'; glow.visible = false; glow.raycast = () => {}; add(glow);
  }
  // ---- 電柱と電線 ----
  const P = data.poles || [], posts = P.map(([x, z], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l1 = Math.hypot(x - a[0], z - a[1]) || 1, l2 = Math.hypot(b[0] - x, b[1] - z) || 1, ux = (x - a[0]) / l1 + (b[0] - x) / l2, uz = (z - a[1]) / l1 + (b[1] - z) / l2, y = near.height(x, z); hit(x, y, z, .18); return { y, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y - .05, z), new THREE.Quaternion().setFromAxisAngle(Y, Math.atan2(-uz, ux)), one) }; });
  if (posts.length) {
    const big = (i) => i % 4 === 1; for (const e of [false, true]) { const l = posts.filter((_, i) => big(i) === e).map((q) => q.m); if (l.length) shapeAt(l, poleShape(e), 'haruna-pole'); }
    const wires = [], ends = (q) => [...ARMS.flatMap((y) => PINS.map((z) => [.13, y + .2, z])), [.05, 6.9, .48]].map((v) => new THREE.Vector3(...v).applyMatrix4(q.m));
    for (let i = 0; i + 1 < posts.length; i++) { const a = ends(posts[i]), b = ends(posts[i + 1]); a.forEach((p, w) => { const L = p.distanceTo(b[w]), sag = L * L * .00055 + (w === 6 ? .12 : 0), v = (t) => { const q = p.clone().lerp(b[w], t); q.y -= 4 * t * (1 - t) * sag; return q; }; for (let k = 0; k < 10; k++) wires.push(...v(k / 10).toArray(), ...v((k + 1) / 10).toArray()); }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); const thin = new THREE.LineBasicMaterial({ color: 0x24272a, transparent: true, opacity: .62, depthWrite: false });
    thin.onBeforeCompile = (sh) => { sh.vertexShader = 'varying float vFar;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n vFar = -mvPosition.z;'); sh.fragmentShader = 'varying float vFar;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= clamp(22. / vFar, .16, 1.);'); };   // 画面では 1 画素より細くできないので、遠いほどうすくして細く見せる
    const l = new THREE.LineSegments(g, thin); l.name = 'haruna-wires'; l.raycast = () => {}; add(l);
  }
  if (hits.length) { const w = mesh(hits, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }), 'haruna-pole-wall'); w.castShadow = false; add(w); w.updateMatrixWorld(true); colliders.push(w); }
  return { lamps, heads, glow };
}

// ---- ふもとの直線の先 ---- 塗った範囲を、道と同じ傾きの平らな草地にする(木なし)。ふちの 16m でまわりの地面へなじませる
export function levelEnd(data, route) {
  const P = data.roadside.clear, G = data.ground, e = route.at(-1), q = route.at(-6), l = Math.hypot(e.x - q.x, e.z - q.z), ux = (e.x - q.x) / l, uz = (e.z - q.z) / l, slope = (e.y - q.y) / l, S = THREE.MathUtils.smoothstep;
  const inside = (x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [u, v] = P[j]; if ((b > z) !== (v > z) && x < (u - a) * (z - b) / (v - b) + a) c = !c; } return c; };
  const edge = (x, z) => Math.min(...P.map((a, i) => { const b = P[(i + 1) % P.length], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v))); return Math.hypot(x - a[0] - u * t, z - a[1] - v * t); }));
  for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) {
    const x = G.x0 + i * G.cell, z = G.z0 + j * G.cell; if (!inside(x, z)) continue;
    const s = (x - e.x) * ux + (z - e.z) * uz, o = Math.abs((x - e.x) * uz - (z - e.z) * ux), w = Math.max(S(edge(x, z), 0, 16), s > -6 ? 1 - S(o, 12, 26) : 0), k = j * G.nx + i;
    G.h[k] = mix(G.h[k], e.y + slope * s - .3, w);
  }
  data.meadows = [...(data.meadows || []), P]; data.noTreeAreas = [...(data.noTreeAreas || []), P];
}

// ---- 夜の街灯の光 ---- 光を足すのではなく、面の色に掛ける(舗装の粒や草の色が残る)。真上から見た明るさの絵を 1 枚作り、地面と壁の材質で読む。灯りの数が増えても重くならない
export function lightLamps(course, roots) {
  const L = course.roadside; if (!L?.lamps.length) return;
  const PAD = 24, X = L.lamps.map((l) => l.x), Z = L.lamps.map((l) => l.z), x0 = Math.min(...X) - PAD, z0 = Math.min(...Z) - PAD, w = Math.max(...X) + PAD - x0, d = Math.max(...Z) + PAD - z0, W = 1024, D = 512, a = new Uint8Array(W * D * 2), low = Math.min(...L.lamps.map((l) => l.y)) - 1, high = Math.max(...L.lamps.map((l) => l.y)) + LAMP_H + 1, best = new Float32Array(W * D);   // [明るさ, 灯りの高さ]
  for (const l of L.lamps) { const cx = l.x + l.dx * REACH, cz = l.z + l.dz * REACH; for (let j = Math.max(0, Math.floor((cz - 19 - z0) / d * D)); j < Math.min(D, (cz + 19 - z0) / d * D); j++) for (let i = Math.max(0, Math.floor((cx - 19 - x0) / w * W)); i < Math.min(W, (cx + 19 - x0) / w * W); i++) { const r2 = (x0 + (i + .5) / W * w - cx) ** 2 + (z0 + (j + .5) / D * d - cz) ** 2, e = Math.max(0, 1 - r2 / 361), v = e * e / (1 + r2 / 42), k = j * W + i; a[k * 2] = 255 * (1 - (1 - a[k * 2] / 255) * (1 - .9 * v)); if (e >= best[k]) { best[k] = e; a[k * 2 + 1] = 255 * (l.y + LAMP_H - low) / (high - low); } } }
  const map = new THREE.DataTexture(a, W, D, THREE.RGFormat); map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  const U = { hlMap: { value: map }, hlBox: { value: new THREE.Vector4(x0, z0, 1 / w, 1 / d) }, hlOn: { value: 0 }, hlY: { value: new THREE.Vector2(low, high - low) } }, seen = new Set();
  const box = new THREE.Box3(new THREE.Vector3(x0, -1e4, z0), new THREE.Vector3(x0 + w, 1e4, z0 + d)), own = new THREE.Box3();
  for (const root of roots) root.traverse((o) => {
    const m = o.material; if (!o.isMesh || Array.isArray(m) || !m.isMeshLambertMaterial || m.transparent || m.visible === false || seen.has(m)) return;
    if (!o.isInstancedMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); if (!own.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(box)) return; }
    seen.add(m); const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), old = key(); m.customProgramCacheKey = () => old + '-hl';
    m.onBeforeCompile = function (sh, r) {
      before.call(this, sh, r); Object.assign(sh.uniforms, U);
      sh.vertexShader = 'varying vec3 hlAt;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 q = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          q = instanceMatrix * q;
        #endif
        hlAt = (modelMatrix * q).xyz; }`);
      sh.fragmentShader = 'varying vec3 hlAt; uniform sampler2D hlMap; uniform vec4 hlBox; uniform vec2 hlY; uniform float hlOn;\n' + sh.fragmentShader.replace('#include <output_fragment>', `
        if (hlOn > 0.) { vec2 q = (hlAt.xz - hlBox.xy) * hlBox.zw; if (q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1.) { vec2 p = texture2D(hlMap, q).rg; float over = hlAt.y - (hlY.x + p.y * hlY.y);
          vec3 lit = diffuseColor.rgb * vec3(1., .80, .52) * p.x * hlOn * (1. - smoothstep(-2.4, .2, over)); outgoingLight += lit / (1. + 2.6 * max(lit.r, lit.g)); } }   // 灯りより上は照らさない。白い壁や柱が光りすぎないように、明るい所はおさえる
        #include <output_fragment>`);
    }; m.needsUpdate = true;
  });
  const before = course.setNight, set = (on) => { U.hlOn.value = on ? 2.3 : 0; L.heads.material.color.setHex(on ? 0xffe9bf : 0xb9bab4); L.glow.visible = on; };
  course.setNight = (on) => { before(on); set(on); }; set(document.body.dataset.streetLightsVisible === 'true');
}
