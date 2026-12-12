// Honda NSX 初代(NA1, 1990〜)風の自車。ブロック(vox)ではなく、なめらかな面で作る(利用者の指示)。
// 寸法は実車(全長 4.43m・全幅 1.81m・全高 1.17m・ホイールベース 2.53m・トレッド 前 1.51 / 後 1.53m、
// タイヤ 前 205/50R15・後 225/50R16)。色は銀。ロゴ・エンブレムは付けない。
// 座標は vox の車と同じ: +z が前、+x が左、y は地面 0 から上。車のまん中が原点。
import * as THREE from 'three';

const L = 4.43, HALF_L = L / 2;
const FRONT_AXLE = HALF_L - 0.90, REAR_AXLE = FRONT_AXLE - 2.53;   // 三面図: 前のはみ出し 0.90m・後ろ 1.00m
const TIRE_F = 0.293, TIRE_R = 0.316;     // タイヤの半径(m)

// 値の並びを、なめらかに(Catmull-Rom)つなぐ
function smoothAt(ts, vs, t) {
  let i = 0;
  while (i < ts.length - 2 && t > ts[i + 1]) i++;
  const t0 = ts[i], t1 = ts[i + 1], u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1)));
  const p0 = vs[Math.max(0, i - 1)], p1 = vs[i], p2 = vs[i + 1], p3 = vs[Math.min(vs.length - 1, i + 2)];
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
}
const spow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

// 断面(丸を使わない、角の立った多角形: 下・横・肩・上の面取り)を前後に並べて面を張る(利用者「丸を使うな」)。
// st: {z, yb(下), yt(上), aB(横の半幅), aT(上の半幅), aU(下の半幅)}。断面のあいだはまっすぐにつなぐ
const lerpAt = (ts, vs, t) => {
  let i = 0;
  while (i < ts.length - 2 && t > ts[i + 1]) i++;
  const u = Math.min(1, Math.max(0, (t - ts[i]) / (ts[i + 1] - ts[i] || 1)));
  return vs[i] + (vs[i + 1] - vs[i]) * u;
};
function loft(st, opts = {}) {
  const steps = opts.steps ?? 90;
  const zs = st.map((s) => s.z);   // 前から後ろへ(z が減る)
  const ts = st.map((_, i) => i);
  const pos = [], idx = [];
  const rings = [];
  for (let k = 0; k <= steps; k++) {
    const t = (st.length - 1) * k / steps;
    const g = (key) => lerpAt(ts, st.map((s) => s[key] ?? s.aB * 0.94), t);
    const z = lerpAt(ts, zs, t);
    let yb = g('yb');
    if (opts.bottom) yb = Math.max(yb, opts.bottom(z));
    const yt = Math.max(g('yt'), yb + 0.002), aB = g('aB'), aT = g('aT'), aU = g('aU'), h = yt - yb;
    const ch = Math.min(0.10, aT * 0.18);   // 上の角の面取り(まっすぐ)
    const poly = [[aB, 0.40], [aB, 0.62], [aT, 0.90], [aT - ch, 1], [-(aT - ch), 1], [-aT, 0.90], [-aB, 0.62], [-aB, 0.40], [-aU, 0], [aU, 0]];
    const r = [];
    for (const [x, v] of poly) { r.push(pos.length / 3); pos.push(x, yb + v * h, z); }
    rings.push(r);
  }
  const ring = rings[0].length;
  for (let k = 0; k < rings.length - 1; k++) {
    const a = rings[k], b = rings[k + 1];
    for (let j = 0; j < ring; j++) {
      const j2 = (j + 1) % ring;
      idx.push(a[j], b[j], b[j2], a[j], b[j2], a[j2]);
    }
  }
  // 前と後ろのふた(断面のまん中へ)
  for (const [rr, flip] of [[rings[0], false], [rings[rings.length - 1], true]]) {
    let cx = 0, cy = 0, cz = 0;
    for (const vi of rr) { cx += pos[vi * 3]; cy += pos[vi * 3 + 1]; cz += pos[vi * 3 + 2]; }
    const c = pos.length / 3; pos.push(cx / rr.length, cy / rr.length, cz / rr.length);
    for (let j = 0; j < ring; j++) {
      const j2 = (j + 1) % ring;
      if (flip) idx.push(c, rr[j2], rr[j]); else idx.push(c, rr[j], rr[j2]);   // 前のふたは前向き、後ろのふたは後ろ向き
    }
  }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo = geo.toNonIndexed();   // 面ごとに平らな明るさ(角がはっきり見える)
  geo.computeVertexNormals();
  return geo;
}

// 車体の面の上に、外側から帯(細い板)を貼る。dir: 光線の向き、pts: 帯の形(面の上の格子を作る関数)
function decal(body, mat, uv2world, nu, nv, off = 0.006) {
  const ray = new THREE.Raycaster();
  const pos = [], idx = [];
  const grid = [];
  for (let i = 0; i <= nu; i++) {
    const row = [];
    for (let j = 0; j <= nv; j++) {
      const { o, d } = uv2world(i / nu, j / nv);
      ray.set(o, d);
      const hit = ray.intersectObject(body, false)[0];
      if (!hit) { row.push(null); continue; }
      const p = hit.point.clone().addScaledVector(d, -off);
      row.push(pos.length / 3); pos.push(p.x, p.y, p.z);
    }
    grid.push(row);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], d = grid[i][j + 1];
    if (a == null || b == null || c == null || d == null) continue;
    idx.push(a, b, c, a, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  mat.side = THREE.DoubleSide;   // 貼る向きで裏になっても見えるように
  return new THREE.Mesh(geo, mat);
}

function wheel(r, width, silver, front) {
  // 写真のモデル: メッシュ(網目)のホイール、深いリム、磨いた外の縁
  const g = new THREE.Group();
  const rubber = new THREE.MeshPhongMaterial({ color: 0x141414, shininess: 8, side: THREE.DoubleSide });
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, width, 32, 1, true), rubber);   // 横は開けて、奥まったホイールが見えるように
  tire.rotation.z = Math.PI / 2; g.add(tire);
  const rimR = r * 0.76;
  for (const s of [1, -1]) {   // タイヤの横の面(ドーナツ形)
    const wall = new THREE.Mesh(new THREE.RingGeometry(rimR, r, 32), rubber); wall.rotation.y = s * Math.PI / 2; wall.position.x = s * width / 2; g.add(wall);
  }
  const lipMat = new THREE.MeshPhongMaterial({ color: 0xe2e4e6, shininess: 140, specular: 0xaaaaaa });
  const spokeMat = new THREE.MeshPhongMaterial({ color: 0xb9b4a6, shininess: 70, specular: 0x777777 });
  for (const s of [1, -1]) {
    const face = new THREE.Group(); face.position.x = s * (width / 2 + 0.003); g.add(face);
    const lip = new THREE.Mesh(new THREE.RingGeometry(rimR * 0.86, rimR, 40), lipMat); lip.rotation.y = s * Math.PI / 2; face.add(lip);   // 磨いた縁(深いリム)
    const back = new THREE.Mesh(new THREE.CircleGeometry(rimR * 0.86, 32), new THREE.MeshPhongMaterial({ color: 0x24262a })); back.rotation.y = s * Math.PI / 2; back.position.x = -s * 0.035; face.add(back);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(rimR * 0.18, rimR * 0.22, 0.03, 16), spokeMat); hub.rotation.z = Math.PI / 2; hub.position.x = -s * 0.02; face.add(hub);
    for (let k = 0; k < 10; k++) {   // 10 組の交差するスポーク(網目)
      for (const tw of [-0.2, 0.2]) {   // 中心から縁まで、少しねじって交差させる
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.01, rimR * 0.64, rimR * 0.045), spokeMat);
        const a = (k / 10) * Math.PI * 2 + tw * 0.5;
        sp.position.set(-s * 0.02, Math.cos(a) * rimR * 0.5, Math.sin(a) * rimR * 0.5);
        sp.rotation.x = a + tw; face.add(sp);   // 長い向きを中心から外へ
      }
    }
  }
  return g;
}

export function buildNSX() {
  const root = new THREE.Group();
  root.name = 'nsx';
  const silver = new THREE.MeshPhongMaterial({ color: 0xb4b8bd, shininess: 70, specular: 0x5f6266 });
  const glass = new THREE.MeshPhongMaterial({ color: 0x0c0f13, shininess: 140, specular: 0xaab0b8 });
  const black = new THREE.MeshPhongMaterial({ color: 0x111214, shininess: 30 });
  const under = new THREE.MeshLambertMaterial({ color: 0x18191b });

  // タイヤの所は車体の下を丸くくり抜く(タイヤハウス)
  const arch = (z) => {
    let y = 0;
    for (const [za, r] of [[FRONT_AXLE, TIRE_F], [REAR_AXLE, TIRE_R]]) {
      const R = r + 0.10, dz = Math.abs(z - za), top = r + (r + 0.07) * 0.92;
      if (dz < R) y = Math.max(y, top * Math.min(1, (R - dz) / (R * 0.45)));   // 台形のタイヤハウス(丸を使わない)
    }
    return y;
  };
  // 車体(利用者の三面図から測った値。高さは地面から、z は前が +):
  //  鼻先 0.39m、ボンネットは前の角 0.50 → 0.68 → ガラスの根元(z 1.06)で 0.77。
  //  横の窓の下の線 0.73 → 0.82、後ろのデッキ 0.89、テールの上 0.90、お尻は縦に切り落とし(下 0.21)
  const body = new THREE.Mesh(loft([
    { z: HALF_L, yb: 0.20, yt: 0.40, aB: 0.64, aT: 0.56, aU: 0.60 },
    { z: HALF_L - 0.06, yb: 0.165, yt: 0.47, aB: 0.78, aT: 0.70, aU: 0.74 },
    { z: 2.05, yb: 0.16, yt: 0.535, aB: 0.835, aT: 0.76, aU: 0.80 },
    { z: 1.85, yb: 0.15, yt: 0.605, aB: 0.87, aT: 0.79, aU: 0.835 },
    { z: 1.55, yb: 0.13, yt: 0.665, aB: 0.885, aT: 0.80, aU: 0.85 },
    { z: 1.06, yb: 0.12, yt: 0.735, aB: 0.885, aT: 0.79, aU: 0.85 },
    { z: 0.50, yb: 0.115, yt: 0.755, aB: 0.875, aT: 0.785, aU: 0.84 },
    { z: -0.30, yb: 0.115, yt: 0.79, aB: 0.88, aT: 0.795, aU: 0.845 },
    { z: -0.80, yb: 0.12, yt: 0.83, aB: 0.89, aT: 0.81, aU: 0.855 },
    { z: -1.30, yb: 0.13, yt: 0.875, aB: 0.90, aT: 0.825, aU: 0.865 },
    { z: -1.75, yb: 0.17, yt: 0.885, aB: 0.90, aT: 0.825, aU: 0.865 },
    { z: -2.10, yb: 0.20, yt: 0.90, aB: 0.885, aT: 0.81, aU: 0.85 },
    { z: -HALF_L, yb: 0.21, yt: 0.895, aB: 0.86, aT: 0.785, aU: 0.825 },
  ], { bottom: arch }), silver);   // 角ばった断面(利用者「丸くするな、角でいい」「丸を使うな」)
  body.name = 'nsx-body';
  root.add(body);
  root.updateMatrixWorld(true);

  // 床下(タイヤの間を黒でふさぐ。横から見て向こうが透けないように)
  const tub = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.42, 3.7), under);
  tub.position.set(0, 0.33, 0.05); root.add(tub);

  // 窓(三面図: ガラスの根元は前輪の少しうしろ z 1.06・高さ 0.77。屋根の前 z 0.26・1.135、
  //  いちばん高い所 z -0.05・1.17、屋根のうしろ z -0.55・1.13、うしろのガラスは z -1.30・0.89 でデッキへ。
  //  屋根の幅は 1.0m と細く、窓の下の幅は 1.5m)
  const cabin = new THREE.Mesh(loft([
    { z: 1.08, yb: 0.745, yt: 0.752, aB: 0.70, aT: 0.70, aU: 0.71 },
    { z: 0.98, yb: 0.75, yt: 0.80, aB: 0.725, aT: 0.64, aU: 0.735 },
    { z: 0.70, yb: 0.755, yt: 0.925, aB: 0.74, aT: 0.565, aU: 0.75 },
    { z: 0.26, yb: 0.765, yt: 1.135, aB: 0.75, aT: 0.505, aU: 0.76 },
    { z: -0.05, yb: 0.775, yt: 1.17, aB: 0.755, aT: 0.495, aU: 0.765 },
    { z: -0.55, yb: 0.795, yt: 1.13, aB: 0.76, aT: 0.50, aU: 0.77 },
    { z: -0.80, yb: 0.81, yt: 1.055, aB: 0.75, aT: 0.55, aU: 0.76 },
    { z: -1.05, yb: 0.83, yt: 0.97, aB: 0.735, aT: 0.62, aU: 0.745 },
    { z: -1.28, yb: 0.855, yt: 0.895, aB: 0.715, aT: 0.68, aU: 0.72 },
    { z: -1.34, yb: 0.86, yt: 0.866, aB: 0.71, aT: 0.70, aU: 0.71 },
  ], {}), glass);
  cabin.name = 'nsx-cabin';
  root.add(cabin);
  // 屋根は車体と同じ銀(写真のモデル)。ガラスの上にかぶせる(屋根の前の端から後ろの端まで)
  const roof = new THREE.Mesh(loft([
    { z: 0.24, yb: 1.13, yt: 1.133, aB: 0.47, aT: 0.47, aU: 0.47 },
    { z: 0.16, yb: 1.14, yt: 1.155, aB: 0.50, aT: 0.49, aU: 0.50 },
    { z: -0.05, yb: 1.155, yt: 1.176, aB: 0.505, aT: 0.49, aU: 0.505 },
    { z: -0.45, yb: 1.135, yt: 1.152, aB: 0.51, aT: 0.495, aU: 0.51 },
    { z: -0.56, yb: 1.12, yt: 1.123, aB: 0.51, aT: 0.51, aU: 0.51 },
  ], { steps: 30 }), silver);
  root.add(roof);

  // 後ろのウイング(左右の後ろのフェンダーの間に渡す)
  const wing = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.04, 0.30), silver);   // 写真: テールの上に左右のフェンダーをつなぐ板
  wing.position.set(0, 0.935, -2.10); wing.rotation.x = -0.05; root.add(wing);
  for (const s of [1, -1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.30), silver);
    post.position.set(s * 0.80, 0.91, -2.10); root.add(post);
  }

  // 帯を面に貼る(後ろ・前・横)
  const fromBack = (x0, x1, y0, y1) => (u, v) => ({ o: new THREE.Vector3(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, -4), d: new THREE.Vector3(0, 0, 1) });
  const fromFront = (x0, x1, y0, y1) => (u, v) => ({ o: new THREE.Vector3(x0 + (x1 - x0) * u, y0 + (y1 - y0) * v, 4), d: new THREE.Vector3(0, 0, -1) });
  const fromSide = (s, z0, z1, y0, y1) => (u, v) => ({ o: new THREE.Vector3(s * 3, y0 + (y1 - y0) * v, z0 + (z1 - z0) * u), d: new THREE.Vector3(-s, 0, 0) });
  const fromTop = (x0, x1, z0, z1) => (u, v) => ({ o: new THREE.Vector3(x0 + (x1 - x0) * u, 3, z0 + (z1 - z0) * v), d: new THREE.Vector3(0, -1, 0) });
  const red = new THREE.MeshPhongMaterial({ color: 0x6a0a0d, shininess: 110, specular: 0x664444, emissive: 0x160000 });   // 写真: 濃い赤(スモーク)
  const amberDim = new THREE.MeshPhongMaterial({ color: 0xb96a12, shininess: 90, specular: 0x554433 });
  const smoke = new THREE.MeshPhongMaterial({ color: 0x1b0d0e, shininess: 110, specular: 0x666666 });
  // テール: 横いっぱいの帯(外が赤、いちばん外が橙、まん中は黒っぽいガラス)
  root.add(decal(body, smoke, fromBack(-0.36, 0.36, 0.69, 0.85), 10, 3));
  root.add(decal(body, new THREE.MeshPhongMaterial({ color: 0xb9bcc0, shininess: 120 }), fromBack(-0.70, 0.70, 0.76, 0.78), 14, 1, 0.009));   // 写真: 横いっぱいの白い細い線
  const tailL = decal(body, red, fromBack(0.36, 0.69, 0.69, 0.85), 8, 3), tailR = decal(body, red, fromBack(-0.69, -0.36, 0.69, 0.85), 8, 3);
  root.add(tailL, tailR);
  const rearAmbL = decal(body, amberDim, fromBack(0.69, 0.765, 0.70, 0.84), 3, 3), rearAmbR = decal(body, amberDim.clone(), fromBack(-0.765, -0.69, 0.70, 0.84), 3, 3);
  root.add(rearAmbL, rearAmbR);
  root.add(decal(body, new THREE.MeshPhongMaterial({ color: 0xe8e8e2 }), fromBack(-0.26, 0.26, 0.42, 0.54), 6, 2));   // ナンバー
  root.add(decal(body, black, fromBack(-0.6, 0.6, 0.24, 0.33), 10, 2));   // 後ろの下の黒い所
  // 前: 下の空気取り入れ口(黒)、角の橙の灯
  root.add(decal(body, black, fromFront(-0.44, 0.44, 0.19, 0.28), 12, 2));
  for (const s of [1, -1]) root.add(decal(body, black, fromFront(Math.min(s * 0.54, s * 0.72), Math.max(s * 0.54, s * 0.72), 0.29, 0.34), 4, 2));   // 下の左右の小さな灯の箱
  // 写真: バンパーの上の横長の白いレンズ(方向指示器もここ)。フェンダーの横に小さな橙の灯
  const lensMat = new THREE.MeshPhongMaterial({ color: 0xd2d6da, shininess: 140, specular: 0x999999 });
  root.add(decal(body, lensMat, fromFront(0.36, 0.60, 0.40, 0.45), 6, 2), decal(body, lensMat, fromFront(-0.60, -0.36, 0.40, 0.45), 6, 2));
  const frontAmbL = decal(body, amberDim.clone(), fromFront(0.60, 0.72, 0.40, 0.45), 3, 2), frontAmbR = decal(body, amberDim.clone(), fromFront(-0.72, -0.60, 0.40, 0.45), 3, 2);   // 写真: 外の端は橙
  root.add(frontAmbL, frontAmbR);
  const sideMkL = decal(body, amberDim, fromSide(1, 1.0, 0.94, 0.54, 0.58), 2, 2), sideMkR = decal(body, amberDim.clone(), fromSide(-1, 1.0, 0.94, 0.54, 0.58), 2, 2);   // 三面図: 前輪のすぐうしろ
  root.add(sideMkL, sideMkR);
  // ボンネットの、はね上げ式のライトのふたの合わせ目(細い黒い線)
  for (const s of [1, -1]) {
    const x0 = s * 0.40, x1 = s * 0.76;   // 写真: ボンネットの前の角
    for (const [za, zb] of [[1.83, 1.845], [2.07, 2.085]]) root.add(decal(body, black, fromTop(Math.min(x0, x1), Math.max(x0, x1), za, zb), 6, 1, 0.003));
    for (const xx of [x0, x1]) root.add(decal(body, black, fromTop(xx - 0.008, xx + 0.008, 1.83, 2.085), 1, 6, 0.003));
  }
  // 横: ドアのうしろの空気取り入れ口(黒)、ドアの合わせ目
  for (const s of [1, -1]) {
    root.add(decal(body, black, fromSide(s, -0.55, -0.72, 0.34, 0.61), 4, 6));   // 三面図: ドアのうしろの縦長の空気取り入れ口
    root.add(decal(body, black, fromSide(s, 0.89, 0.875, 0.16, 0.72), 1, 8, 0.003));   // ドアの前の合わせ目
    root.add(decal(body, black, fromSide(s, -0.54, -0.525, 0.16, 0.78), 1, 8, 0.003));   // ドアのうしろの合わせ目
  }
  // ドアミラー(黒)
  for (const s of [1, -1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.075, 0.15), black);
    m.position.set(s * 0.90, 0.83, 0.52); root.add(m);   // 三面図: ドアの前の上
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.05), black);
    st.position.set(s * 0.83, 0.80, 0.54); root.add(st);
  }
  // マフラー
  for (const s of [1, -1]) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12, 12), new THREE.MeshPhongMaterial({ color: 0x55585c, shininess: 60 }));
    ex.rotation.x = Math.PI / 2; ex.position.set(s * 0.40, 0.20, -HALF_L + 0.02); root.add(ex);
  }

  // タイヤ
  const wheels = [];
  for (const [z, r, w, tr, front] of [[FRONT_AXLE, TIRE_F, 0.205, 1.51, true], [REAR_AXLE, TIRE_R, 0.225, 1.53, false]]) {
    for (const s of [1, -1]) {
      const pivot = new THREE.Group(); pivot.position.set(s * (tr / 2), r, z); root.add(pivot);
      const wl = wheel(r, w, silver, front); pivot.add(wl);
      wheels.push({ pivot, spin: wl, r, front });
    }
  }

  // はね上げ式のヘッドライト(夜だけ上がる)
  const pods = [];
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc });
  for (const s of [1, -1]) {
    const pod = new THREE.Group();
    pod.position.set(s * 0.58, 0.55, 1.83); root.add(pod);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.12, 0.30), silver); box.position.set(0, 0.06, 0.15); pod.add(box);
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.085), lampMat); lens.position.set(0, 0.06, 0.301); pod.add(lens);
    pod.visible = false; pods.push(pod);
  }

  root.userData.isNSX = true;
  root.userData.wheels = wheels;
  root.userData.signals = {
    left: [frontAmbL, rearAmbL, sideMkL], right: [frontAmbR, rearAmbR, sideMkR],
    frontLeft: frontAmbL, frontRight: frontAmbR, rearLeft: rearAmbL, rearRight: rearAmbR,
  };
  root.userData.setNight = (on) => { for (const p of pods) p.visible = on; };
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  return root;
}
