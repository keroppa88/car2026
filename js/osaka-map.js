import * as THREE from '../lib/three.module.js';

// 大阪 阪神高速1号環状線(時計回りの 1 周、約 10.3km の高架)。map/osaka-course.json(tools/osaka/make_osaka.py)から組み立てる。
// 道の線は OpenStreetMap、建物は PLATEAU 大阪市(高架より高い 16m 以上の建物だけ)。
// 閉じた輪なので、つなぎ目(seam)はずらしなし。路面・白線は group(走れる面)、高欄・桁・橋脚・建物・地面は scenery / ground。
export const OSAKA_LANE = 3.5;     // 1 車線の幅
const SHOULDER = 1.0;              // 路肩(白線の外)
const PARAPET_H = 1.1;             // 高欄(コンクリートの壁)の高さ

export function buildOsakaMap(data) {
  const route = data.route.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const n = route.length;
  const ring = (i) => ((i % n) + n) % n;
  const at = (i) => route[ring(i)].clone();
  // 進む向きの左(gunma と同じ向きの約束: (dz, -dx))
  const normalAt = (i) => {
    const a = at(i - 1), b = at(i + 1);
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    return { x: dz / l, z: -dx / l };
  };
  const tangents = route.map((_, i) => normalAt(i));
  const lanes = data.lanes || route.map(() => 2);
  const half = (i) => lanes[ring(i)] * OSAKA_LANE / 2 + SHOULDER;   // 路面の半分の幅(高欄の内側まで)
  const extIndices = Array.from({ length: n + 1 }, (_, j) => j);
  const ext = extIndices.map(at);
  const extTangents = extIndices.map(normalAt);
  const seam = { offset: { x: 0, z: 0 }, startX: -Infinity, endX: Infinity };
  const ringPosition = (x, z) => [x, z];
  const group = new THREE.Group(); group.name = 'osaka_loop';
  const scenery = new THREE.Group(); scenery.name = 'osaka_scenery';
  const mesh = (pos, name, mat, parent, col = null) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.name = name; parent.add(m); return m;
  };
  const lam = (o) => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...o });

  // ---- 路面と白線(帯: 法線方向の位置 from〜to、路面からの高さ y) ----
  const strip = (from, to, y, keep = () => true) => {
    const v = [];
    for (let i = 0; i < n; i++) {
      if (!keep(i)) continue;
      const p = route[i], q = route[ring(i + 1)], a = tangents[i], b = tangents[ring(i + 1)];
      const f0 = from(i), t0 = to(i), f1 = from(i + 1), t1 = to(i + 1);
      const A = [p.x + a.x * f0, p.y + y, p.z + a.z * f0], B = [p.x + a.x * t0, p.y + y, p.z + a.z * t0];
      const C = [q.x + b.x * f1, q.y + y, q.z + b.z * f1], D = [q.x + b.x * t1, q.y + y, q.z + b.z * t1];
      v.push(...A, ...C, ...B, ...B, ...C, ...D);
    }
    return v;
  };
  mesh(strip((i) => -half(i), (i) => half(i), 0), 'GunmaRoad', lam({ name: 'GunmaRoad', color: 0x4a4c4f }), group);
  const lineMat = lam({ name: 'GunmaEdgeLine', color: 0xe8e8e2, polygonOffset: true, polygonOffsetFactor: -3 });
  // 外側の線(実線)
  for (const s of [-1, 1]) mesh(strip((i) => s * (half(i) - SHOULDER) - 0.08, (i) => s * (half(i) - SHOULDER) + 0.08, 0.02), 'GunmaEdgeLine', lineMat, group);
  // 車線の境(破線: 8m 引いて 12m あける)。車線数は点ごとに切り捨て
  const dash = (i) => (i * 3) % 20 < 8;
  for (let k = 1; k < 4; k++) {
    const off = (i) => -half(i) + SHOULDER + k * OSAKA_LANE;
    mesh(strip((i) => off(i) - 0.07, (i) => off(i) + 0.07, 0.02, (i) => dash(i) && Math.floor(lanes[i] + 0.3) > k && Math.floor(lanes[ring(i + 1)] + 0.3) > k), 'GunmaEdgeLine', lineMat, group);
  }

  // ---- 高欄(両側のコンクリートの壁)、桁(路面の下の箱)、橋脚 ----
  const wall = [], girder = [], pier = [];
  const quad = (arr, a, b, c, d) => arr.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < n; i++) {
    const p = route[i], q = route[ring(i + 1)], a = tangents[i], b = tangents[ring(i + 1)];
    for (const s of [-1, 1]) {
      const pt = (P, N, off, y) => [P.x + N.x * off, P.y + y, P.z + N.z * off];
      const i0 = s * half(i), i1 = s * half(i + 1), o0 = s * (half(i) + 0.4), o1 = s * (half(i + 1) + 0.4);
      quad(wall, pt(p, a, i0, -0.1), pt(q, b, i1, -0.1), pt(q, b, i1, PARAPET_H), pt(p, a, i0, PARAPET_H));   // 内側の面
      quad(wall, pt(p, a, i0, PARAPET_H), pt(q, b, i1, PARAPET_H), pt(q, b, o1, PARAPET_H), pt(p, a, o0, PARAPET_H));   // 上
      quad(wall, pt(p, a, o0, -1.9), pt(q, b, o1, -1.9), pt(q, b, o1, PARAPET_H), pt(p, a, o0, PARAPET_H));   // 外側の面(桁の横まで)
      const g0 = s * half(i) * 0.8, g1 = s * half(i + 1) * 0.8;
      quad(girder, pt(p, a, g0, -1.9), pt(q, b, g1, -1.9), pt(q, b, g1, -0.1), pt(p, a, g0, -0.1));   // 桁の横
    }
    const pt = (P, N, off, y) => [P.x + N.x * off, P.y + y, P.z + N.z * off];
    quad(girder, pt(p, a, -half(i) - 0.4, -1.9), pt(q, b, -half(i + 1) - 0.4, -1.9), pt(q, b, half(i + 1) + 0.4, -1.9), pt(p, a, half(i) + 0.4, -1.9));   // 桁の底
  }
  // 橋脚: 約 30m おきに、四角い柱と上の梁(はり)
  const box = (arr, cx, cy, cz, sx, sy, sz, ux, uz) => {   // u: 横向きの単位ベクトル(柱の向き)
    const vx = -uz, vz = ux, c = [];
    for (const [i, j, k] of [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1], [-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]])
      c.push([cx + ux * i * sx / 2 + vx * k * sz / 2, cy + j * sy / 2, cz + uz * i * sx / 2 + vz * k * sz / 2]);
    for (const [a, b, cc, d] of [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]]) quad(arr, c[a], c[b], c[cc], c[d]);
  };
  for (let i = 0; i < n; i += 10) {
    const p = route[i], t = tangents[i], top = p.y - 1.9;
    box(pier, p.x, top / 2 - 0.6, p.z, 2.2, top - 1.2, 2.2, t.x, t.z);
    box(pier, p.x, top - 0.6, p.z, half(i) * 1.6, 1.2, 2.2, t.x, t.z);
  }
  const concrete = lam({ color: 0xb9b8b2 });
  const parapet = mesh(wall, 'osaka-parapet', concrete, scenery);
  mesh(girder, 'osaka-girder', lam({ color: 0x9c9b96 }), scenery);
  mesh(pier, 'osaka-pier', lam({ color: 0xa7a6a0 }), scenery);

  // ---- 地面(高架の下の街。走れない) ----
  const xs = route.map((p) => p.x), zs = route.map((p) => p.z);
  const minX = Math.min(...xs) - 1500, maxX = Math.max(...xs) + 1500, minZ = Math.min(...zs) - 1500, maxZ = Math.max(...zs) + 1500;
  // 川(data.water: { o: 外周, h: [穴] })の所は地面に穴をあけ、3m 下に水面、ふちに護岸の壁
  const RIVER_DEPTH = 3;
  const V2 = ([x, z]) => new THREE.Vector2(x, -z);   // ShapeGeometry を rotateX(-90°) すると (x, y) → (x, 0, -y)
  const outer = new THREE.Shape([V2([minX, minZ]), V2([maxX, minZ]), V2([maxX, maxZ]), V2([minX, maxZ])]);
  const waterShapes = [];
  for (const w of data.water || []) {
    outer.holes.push(new THREE.Path(w.o.map(V2)));
    for (const h of w.h || []) waterShapes.push(new THREE.Shape(h.map(V2)));   // 中の島(穴の中の陸)は地面として足す
    const ws = new THREE.Shape(w.o.map(V2)); ws.holes = (w.h || []).map((h) => new THREE.Path(h.map(V2))); w.shape = ws;
  }
  const groundGeo = new THREE.ShapeGeometry([outer, ...waterShapes]).rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, lam({ name: 'GunmaGrass', color: 0x6b6d70, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
  ground.name = 'OsakaGround';
  if (data.water?.length) {
    const wg = new THREE.ShapeGeometry(data.water.map((w) => w.shape)).rotateX(-Math.PI / 2).translate(0, -RIVER_DEPTH, 0);
    const wm = new THREE.Mesh(wg, new THREE.MeshLambertMaterial({ color: 0x3e6878, side: THREE.DoubleSide })); wm.name = 'osaka-river'; scenery.add(wm);
    const bank = [];
    for (const w of data.water) for (const ringPts of [w.o, ...(w.h || [])]) for (let k = 0; k < ringPts.length; k++) {
      const [x1, z1] = ringPts[k], [x2, z2] = ringPts[(k + 1) % ringPts.length];
      bank.push(x1, -RIVER_DEPTH - 0.2, z1, x2, -RIVER_DEPTH - 0.2, z2, x2, 0, z2, x1, -RIVER_DEPTH - 0.2, z1, x2, 0, z2, x1, 0, z1);
    }
    mesh(bank, 'osaka-river-bank', lam({ color: 0x8f8d86 }), scenery);
  }

  // ---- 建物(PLATEAU、16m 以上)。窓の模様は壁の uv(横 3m・縦 3.6m で 1 つ) ----
  const winTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#5d6a78'; g.fillRect(8, 14, 48, 30);   // 白い壁に窓 1 つ
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  })();
  const PAL = [0xd9d6cf, 0xc9c6c0, 0xb8bcc2, 0xe4e1da, 0xa9b4bf, 0xcfc7b8, 0x9aa5ad, 0xdedbd2];
  const wv = [], wc = [], wu = [], rv = [], rc = [];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const b of data.buildings || []) {
    let P = b.p; if (P.length < 3) continue;
    // 向きをそろえる(外から見て反時計回り)
    let area = 0; for (let k = 0; k < P.length; k++) { const [x1, z1] = P[k], [x2, z2] = P[(k + 1) % P.length]; area += x1 * z2 - x2 * z1; }
    if (area < 0) P = P.slice().reverse();
    const y0 = Math.min(b.g || 0, 0) - 0.5, y1 = (b.g || 0) + b.h, col = new THREE.Color(PAL[Math.floor(rnd() * PAL.length)]).multiplyScalar(0.9 + rnd() * 0.15);
    let u0 = 0;
    for (let k = 0; k < P.length; k++) {
      const [x1, z1] = P[k], [x2, z2] = P[(k + 1) % P.length], L = Math.hypot(x2 - x1, z2 - z1), u1 = u0 + L / 3;
      wv.push(x1, y0, z1, x2, y0, z2, x2, y1, z2, x1, y0, z1, x2, y1, z2, x1, y1, z1);
      wu.push(u0, y0 / 3.6, u1, y0 / 3.6, u1, y1 / 3.6, u0, y0 / 3.6, u1, y1 / 3.6, u0, y1 / 3.6);
      for (let r = 0; r < 6; r++) wc.push(col.r, col.g, col.b);
      u0 = u1;
    }
    const tris = THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, z)), []);
    const rcol = col.clone().multiplyScalar(0.8);
    for (const t of tris) for (const k of t) { rv.push(P[k][0], y1, P[k][1]); rc.push(rcol.r, rcol.g, rcol.b); }
  }
  {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wv, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(wu, 2)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, lam({ map: winTex, vertexColors: true })); m.name = 'osaka-building-walls'; scenery.add(m);
    mesh(rv, 'osaka-building-roofs', lam({ vertexColors: true }), scenery, rc);
  }

  // ---- 高さ: 高架の上は路面、それ以外は地面(0) ----
  const B = 32, bucket = new Map(), GK = (gx, gz) => (gx + 50000) * 100000 + gz + 50000;
  route.forEach((p, i) => { const k = GK(Math.floor(p.x / B), Math.floor(p.z / B)); if (!bucket.has(k)) bucket.set(k, []); bucket.get(k).push(i); });
  const deckAt = (x, z) => {   // いちばん近い区間と、そこでの路面の高さ・中心からの距離
    const bx = Math.floor(x / B), bz = Math.floor(z / B); let best = null;
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const i of bucket.get(GK(bx + a, bz + c)) || []) {
      const A = route[i], Q = route[ring(i + 1)], dx = Q.x - A.x, dz = Q.z - A.z, t = THREE.MathUtils.clamp(((x - A.x) * dx + (z - A.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const d = Math.hypot(A.x + dx * t - x, A.z + dz * t - z);
      if (!best || d < best.d) best = { d, y: A.y + (Q.y - A.y) * t, i };
    }
    return best;
  };
  const groundHeightAt = (x, z) => { const r = deckAt(x, z); return r && r.d < half(r.i) + 0.6 ? r.y : 0; };
  const groundNormalAt = () => new THREE.Vector3(0, 1, 0);
  const terrainHeightAt = (x, z) => (x < minX || x > maxX || z < minZ || z > maxZ ? -Infinity : groundHeightAt(x, z));
  const climb = Math.max(...route.map((p) => p.y)) - Math.min(...route.map((p) => p.y));
  const startPoint = route[data.start || 0], startNext = route[ring((data.start || 0) + 1)];
  const start = { x: startPoint.x, z: startPoint.z, heading: Math.atan2(startNext.x - startPoint.x, startNext.z - startPoint.z) };
  const colliders = [parapet];   // 高欄にぶつかる
  const softGroundAt = () => false;
  return { colliders, softGroundAt, group, ground, scenery, route, tangents, ext, extTangents, extIndices, seam, climb, start,
    mistColor: new THREE.Color(0xaebdb4), mistTime: { value: 0 }, groundHeightAt, groundNormalAt, terrainHeightAt, ringPosition,
    gridBounds: { minX, maxX, minZ, maxZ } };
}
