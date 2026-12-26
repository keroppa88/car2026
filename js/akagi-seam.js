// 赤城山: 道わきの細かい地面(路肩の外 30m)が張られていない所を、切れ目なくふさぐ地面。
// つづら折りの上下の道の間では、細かい地面がまん中で止まり、その下の粗い地面は 6m 下げてあるので、深い割れ目に見えていた。
// 細かい地面・舗装のない所を 1.5m 升目で全部さがし、本当の地面の高さ H で張る。ふちは細かい地面の下へ 2 升もぐらせ、
// 細かい地面のふちからは短い幕を下げるので、横や下から見てもすき間は出ない。
import * as THREE from '../lib/three.module.js';

const S = 1.5, UNDER = .10, HEM = 1.2;

// v, ind: 細かい地面の頂点と三角形。wall: 四角(三角 2 枚)ごとの、コンクリートかどうか。height(x, z): 地面の高さ。paved(x, z): ほかの面(道・駐車場など)があるか。near(x, z): 道の端からの距離
export function fillSeams({ v, ind, wall, height, paved, near, colour, route, reach }) {
  // ---- 細かい地面の高さを、升目の点ごとに求める ----
  const top = new Map(), key = (i, j) => (i + 8192) * 16384 + j + 8192;
  for (let t = 0; t < ind.length; t += 3) {
    const [A, B, C] = [ind[t] * 3, ind[t + 1] * 3, ind[t + 2] * 3], ax = v[A], az = v[A + 2], bx = v[B], bz = v[B + 2], cx = v[C], cz = v[C + 2];
    const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(den) < 1e-6) continue;
    for (let i = Math.ceil(Math.min(ax, bx, cx) / S); i <= Math.max(ax, bx, cx) / S; i++) for (let j = Math.ceil(Math.min(az, bz, cz) / S); j <= Math.max(az, bz, cz) / S; j++) {
      const x = i * S, z = j * S, a = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den, b = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den, c = 1 - a - b;
      if (a < -1e-3 || b < -1e-3 || c < -1e-3) continue;
      const y = a * v[A + 1] + b * v[B + 1] + c * v[C + 1], k = key(i, j), was = top.get(k);
      top.set(k, was ? [Math.min(was[0], y), Math.max(was[1], y), y > was[1] ? wall[t / 6 | 0] : was[2]] : [y, y, wall[t / 6 | 0]]);
    }
  }
  // ---- 道のまわりの升目の点を集め、何もない点を見つける ----
  const spots = new Map(), R = Math.ceil((reach + 6) / S);
  for (let r = 0; r < route.length; r += 2) {
    const i0 = Math.round(route[r].x / S), j0 = Math.round(route[r].z / S);
    for (let i = i0 - R; i <= i0 + R; i++) for (let j = j0 - R; j <= j0 + R; j++) { const k = key(i, j); if (!spots.has(k)) spots.set(k, [i, j]); }
  }
  const bare = new Set();
  for (const [k, [i, j]] of spots) if (!top.has(k) && near(i * S, j * S) < reach && near(i * S, j * S) > 0 && !paved(i * S, j * S)) bare.add(k);
  // ---- 細かい地面のふち ----  三角形 1 枚だけが使う辺 = ふち(同じ場所に重なった頂点は 1 つとみなす)
  const name = (q) => Math.round(v[q * 3] * 50) + ',' + Math.round(v[q * 3 + 1] * 50) + ',' + Math.round(v[q * 3 + 2] * 50), names = [], edges = new Map();
  for (const q of ind) names[q] ??= name(q);
  // つづら折りのまん中でつぶれた三角形(3 点が 1 本の線に並ぶ)は、面がないので数えない(数えると、本当の端を見落とす)
  const flat = (t) => { const [A, B, C] = [ind[t] * 3, ind[t + 1] * 3, ind[t + 2] * 3], ux = v[B] - v[A], uy = v[B + 1] - v[A + 1], uz = v[B + 2] - v[A + 2], wx = v[C] - v[A], wy = v[C + 1] - v[A + 1], wz = v[C + 2] - v[A + 2]; return Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) < .01; };
  for (let t = 0; t < ind.length; t += 3) if (!flat(t)) for (let e = 0; e < 3; e++) {
    const a = ind[t + e], b = ind[t + (e + 1) % 3]; if (names[a] === names[b]) continue;
    const k = names[a] < names[b] ? names[a] + '|' + names[b] : names[b] + '|' + names[a], was = edges.get(k);
    if (was) was[2]++; else edges.set(k, [a, b, 1, ind[t + (e + 2) % 3], wall[t / 6 | 0]]);
  }
  // 升目: 何もない点から 2 升ぶん広げる
  const cells = new Map();
  for (const k of bare) { const [i, j] = spots.get(k); for (let a = -2; a <= 1; a++) for (let b = -2; b <= 1; b++) cells.set(key(i + a, j + b), [i + a, j + b]); }
  // 升目より細い割れ目も残さない: 細かい地面のふちに沿って、必ず下敷きを入れる
  for (const [a, b, n] of edges.values()) {
    if (n > 1) continue;
    const A = a * 3, B = b * 3, L = Math.hypot(v[A] - v[B], v[A + 2] - v[B + 2]), m = Math.max(1, Math.ceil(L / 1));
    for (let q = 0; q <= m; q++) {
      const x = v[A] + (v[B] - v[A]) * q / m, z = v[A + 2] + (v[B + 2] - v[A + 2]) * q / m, d = near(x, z); if (d < .1 || d > reach) continue;
      const i = Math.floor(x / S), j = Math.floor(z / S); for (let e = -1; e <= 1; e++) for (let f = -1; f <= 1; f++) cells.set(key(i + e, j + f), [i + e, j + f]);
    }
  }
  // コンクリートの下は、ふさいだ面もコンクリート: となりがコンクリートで、そこより低い点へ広げる(上の草地へは広げない)
  const stone = new Map(); { const Y = (k) => { const t = top.get(k); if (t) return t[1]; const [i, j] = spots.get(k) || [0, 0]; return height(i * S, j * S); }, todo = [];
    for (const [k, t] of top) if (t[2]) { stone.set(k, 1); todo.push(k); }
    while (todo.length) { const k = todo.pop(), y = Y(k); for (const o of [16384, -16384, 1, -1]) { const q = k + o; if (stone.has(q) || !bare.has(q) || Y(q) > y - .3) continue; stone.set(q, 1); todo.push(q); } } }
  const id = new Map(), pos = [], col = [], idx = [], rock = [];
  const point = (i, j) => {
    const k = key(i, j); if (id.has(k)) return id.get(k);
    const x = i * S, z = j * S, t = top.get(k), h = height(x, z);
    const y = bare.has(k) ? h - .02 : t ? Math.min(h, t[0]) - UNDER : near(x, z) <= 0 ? h - .10 : paved(x, z) ? h - .35 : h - .04;
    id.set(k, pos.length / 3); pos.push(x, y, z); col.push(...colour(x, z)); rock.push(stone.get(k) || 0); return pos.length / 3 - 1;
  };
  for (const [i, j] of cells.values()) { const a = point(i, j), b = point(i, j + 1), c = point(i + 1, j), d = point(i + 1, j + 1); idx.push(a, b, c, c, b, d); }
  // ---- 細かい地面のふちの幕 ----
  for (const [a, b, n, c, hard] of edges.values()) {
    if (n > 1) continue;
    const inner = (v[b * 3] - v[a * 3]) * (v[c * 3 + 2] - v[a * 3 + 2]) - (v[b * 3 + 2] - v[a * 3 + 2]) * (v[c * 3] - v[a * 3]);   // 地面がある側。幕の表を外へ向ける(裏は暗く写る)
    const A = (inner > 0 ? b : a) * 3, B = (inner > 0 ? a : b) * 3; if (near((v[A] + v[B]) / 2, (v[A + 2] + v[B + 2]) / 2) < .1) continue;   // 路肩とのさかい目はつながっている
    const s = pos.length / 3; pos.push(v[A], v[A + 1], v[A + 2], v[B], v[B + 1], v[B + 2], v[A], v[A + 1] - HEM, v[A + 2], v[B], v[B + 1] - HEM, v[B + 2]);
    const ca = colour(v[A], v[A + 2]), cb = colour(v[B], v[B + 2]); col.push(...ca, ...cb, ...ca, ...cb); rock.push(hard, hard, hard, hard); idx.push(s, s + 2, s + 1, s + 1, s + 2, s + 3);
  }
  // 法線は、まわりの地面の傾きから(幕も同じ明るさ)
  const nor = new Float32Array(pos.length), N = new THREE.Vector3();
  for (let q = 0; q < pos.length; q += 3) { const x = pos[q], z = pos[q + 2]; N.set(height(x - 1.5, z) - height(x + 1.5, z), 3, height(x, z - 1.5) - height(x, z + 1.5)).normalize().toArray(nor, q); }
  // 120m 四方ごとに分ける(見えない区画を描かない)
  const tiles = new Map();
  for (let t = 0; t < idx.length; t += 3) { const k = Math.floor(pos[idx[t] * 3] / 120) + ',' + Math.floor(pos[idx[t] * 3 + 2] / 120); let list = tiles.get(k); if (!list) tiles.set(k, list = []); list.push(idx[t], idx[t + 1], idx[t + 2]); }
  return [...tiles.values()].map((list) => {
    const g = new THREE.BufferGeometry(), at = new Map(), P = [], C = [], Q = [], I = [], W = [];
    for (const q of list) { let k = at.get(q); if (k === undefined) { at.set(q, k = P.length / 3); W.push(rock[q]); for (let c = 0; c < 3; c++) { P.push(pos[q * 3 + c]); C.push(col[q * 3 + c]); Q.push(nor[q * 3 + c]); } } I.push(k); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); g.userData.stone = W.some(Boolean) ? W : null;
    return g;
  });
}
