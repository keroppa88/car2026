// 大阪: モブの車(簡易な車をたくさん)。利用者の絵: 車体(先が斜めの箱)と屋根(台形)の 13 面 + タイヤ 4 つ。
// 自車のまわり(後ろ 260m〜前 900m)にだけ置き、後ろへ遠ざかった車は前の見えない所へ出し直す(遭遇する形)。
// 環状線の車線に並べ、前の車・自車・ライバル(vox の CPU 車)に近づくとブレーキ、後ろから速い車が来たら空いている隣の車線へよける。
// 本コースを走る車のほか、入口から本コースへ合流する車、分岐で本コースから離れていく車もいる(利用者の指示)。
// 形はみな同じで、車体の色だけ車ごとにかえる。窓(屋根の部分)は濃いグレー。描画は 3 回(車体・窓とタイヤ・灯り)。
// 簡易な車の形(利用者の絵から)。detail: ミラー・出っぱったバンパー・ドアの線などを足す(赤城山・榛名山の駐車の車)
// 返す形: body(車体の色) / dark(色つき) / lamp(灯り) / headR(丸いライト) / headS(四角いライト)
// glass: 窓を別の形にする(pane = [どの窓か, 横の位置, 縦の位置]。0 フロント, 1 前の横, 2 後ろの横, 3 リア)
export function buildMobCarGeos(THREE, { detail = false, glass = false } = {}) {
  // ---- 形(利用者の絵から。前は +z) ----
  // 車体の色: 下の帯(グレー)より上の車体・屋根・窓の間の柱。窓は濃いグレー。前: 丸いライト 2 つと黒い格子、下は薄いグレー。
  // 後ろ: 外がオレンジ・内が赤のテールランプ 2 組と白いナンバー。タイヤは黒にグレーのホイール
  const B = { p: [] }, D = { p: [], c: [] }, Lm = { p: [], c: [] };   // 車体(車ごとの色) / 色つき(窓・帯・タイヤなど) / 光る灯り
  const tri = (o, a, b, c, k) => { o.p.push(...a, ...b, ...c); if (o.c) for (let q = 0; q < 3; q++) o.c.push(...k); };
  const quadF = (o, a, b, c, d, k) => { tri(o, a, b, c, k); tri(o, a, c, d, k); };
  const prism = (o, prof, hw, k, faceKinds) => {   // 横から見た形(z, y)を幅 2hw で押し出す。faceKinds[q]: q 番目のまわりの面をどこに描くか(null = 描かない)
    const m = prof.length, side = faceKinds?.side ?? o;
    for (let q = 1; q + 1 < m; q++) {
      tri(side, [hw, prof[0][1], prof[0][0]], [hw, prof[q][1], prof[q][0]], [hw, prof[q + 1][1], prof[q + 1][0]], k);
      tri(side, [-hw, prof[0][1], prof[0][0]], [-hw, prof[q + 1][1], prof[q + 1][0]], [-hw, prof[q][1], prof[q][0]], k);
    }
    for (let q = 0; q < m; q++) {
      const tgt = faceKinds?.[q] === undefined ? o : faceKinds[q]; if (!tgt) continue;
      const [z0, y0] = prof[q], [z1, y1] = prof[(q + 1) % m];
      quadF(tgt, [-hw, y0, z0], [hw, y0, z0], [hw, y1, z1], [-hw, y1, z1], k);
    }
  };
  const WIN = [0.23, 0.24, 0.26], BAND = [0.55, 0.56, 0.58], LIGHTG = [0.78, 0.78, 0.8], TIRE = [0.04, 0.04, 0.045], HUB = [0.5, 0.5, 0.52], BLACK = [0.02, 0.02, 0.02], WHITE = [0.95, 0.95, 0.95];
  // 車体(前の少し上 → 鼻先の上(斜め) → 後ろの上 → 後ろの下 → 前の下)
  prism(B, [[2.2, 0.45], [2.2, 0.73], [1.54, 0.96], [-2.2, 0.96], [-2.2, 0.45]], 0.88, null);
  // 下の帯(前は薄いグレーのバンパー、横はグレー、後ろは白いバンパー)
  prism(D, [[2.2, 0.3], [2.2, 0.45], [-2.2, 0.45], [-2.2, 0.3]], 0.885, BAND);
  quadF(D, [-0.885, 0.3, 2.205], [0.885, 0.3, 2.205], [0.885, 0.45, 2.205], [-0.885, 0.45, 2.205], LIGHTG);
  quadF(D, [0.885, 0.3, -2.205], [-0.885, 0.3, -2.205], [-0.885, 0.45, -2.205], [0.885, 0.45, -2.205], WHITE);
  // 屋根(台形): 横と前後のガラスは濃いグレー、屋根の上は車体の色
  const cab = [[0.97, 0.96], [0.24, 1.45], [-1.45, 1.44], [-1.87, 0.96]];
  const winSide = { p: D.p, c: D.c };
  const Gl = { p: [], k: [] };
  if (glass) {
    const [[zf, yb], [zt, yt], [zr, yr], [zb]] = cab, H = yt - yb, put = (kind, P) => { for (const q of [0, 1, 2, 0, 2, 3]) { Gl.p.push(...P[q][0]); Gl.k.push(kind, ...P[q][1]); } };
    put(0, [[[-0.76, yb, zf], [0, 0]], [[0.76, yb, zf], [1, 0]], [[0.76, yt, zt], [1, 1]], [[-0.76, yt, zt], [0, 1]]]);
    put(3, [[[0.76, yb, zb], [0, 0]], [[-0.76, yb, zb], [1, 0]], [[-0.76, yr, zr], [1, 1]], [[0.76, yr, zr], [0, 1]]]);
    for (const sx of [-1, 1]) for (const [kind, a, b, c, d] of [[1, zf, -0.4, -0.4, zt], [2, -0.4, zb, zr, -0.4]]) {   // a, b: 下の前と後ろ、c, d: 上の後ろと前
      const lo = Math.min(a, b), w = Math.abs(a - b), P = [[a, yb], [b, yb], [c, c === zr ? yr : yt], [d, yt]].map(([z, y]) => [[sx * 0.76, y, z], [(z - lo) / w, (y - yb) / H]]); put(kind, sx > 0 ? P : [P[1], P[0], P[3], P[2]]);
    }
  } else prism(D, cab, 0.76, WIN, { side: winSide, 0: D, 1: null, 2: D, 3: null });
  quadF(B, [-0.76, 1.45, 0.24], [0.76, 1.45, 0.24], [0.76, 1.44, -1.45], [-0.76, 1.44, -1.45], null);   // 屋根の上
  for (const sx of [-1, 1]) {   // 窓の間の柱(車体の色)
    const x = sx * 0.77, zz0 = -0.28, zz1 = -0.55, yr = (z) => 0.96 + (1.45 - 0.96) * Math.min(1, (0.97 - z) / 0.73);
    const a = [x, 0.96, zz0], b = [x, 0.96, zz1], c = [x, 1.445, zz1], d = [x, 1.445, zz0];
    if (sx > 0) quadF(B, a, b, c, d, null); else quadF(B, b, a, d, c, null);
    void yr;
  }
  // 前: 黒い格子と、丸いライト(灰色のふち)
  quadF(D, [-0.4, 0.5, 2.206], [0.4, 0.5, 2.206], [0.4, 0.68, 2.206], [-0.4, 0.68, 2.206], BLACK);
  const disk = (o, cx, cy, z, r, seg, k, face) => { for (let q = 0; q < seg; q++) { const a0 = q / seg * Math.PI * 2, a1 = (q + 1) / seg * Math.PI * 2;
    const A = [cx, cy, z], P0 = [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, z], P1 = [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, z];
    if (face > 0) tri(o, A, P0, P1, k); else tri(o, A, P1, P0, k); } };
  // 前のライト: 半分の車は丸、半分は四角(利用者の指示)。灰色のふちと光る面を 1 つの形に(光る面だけ明るい色)
  const HR = { p: [], c: [] }, HS = { p: [], c: [] }, RING = [0.25, 0.25, 0.27], HL = [1.0, 0.97, 0.88];
  for (const sx of [-0.64, 0.64]) {
    disk(HR, sx, 0.6, 2.206, 0.13, 10, RING, 1); disk(HR, sx, 0.6, 2.21, 0.1, 10, HL, 1);
    quadF(HS, [sx - 0.15, 0.5, 2.206], [sx + 0.15, 0.5, 2.206], [sx + 0.15, 0.7, 2.206], [sx - 0.15, 0.7, 2.206], RING);
    quadF(HS, [sx - 0.12, 0.53, 2.21], [sx + 0.12, 0.53, 2.21], [sx + 0.12, 0.67, 2.21], [sx - 0.12, 0.67, 2.21], HL);
  }
  // 後ろ: テールランプ(外オレンジ・内赤)と白いナンバー
  for (const sx of [-1, 1]) {
    const o0 = sx * 0.8, o1 = sx * 0.64, r1 = sx * 0.42, yb = 0.66, yt = 0.86, z = -2.21;
    const rect = (x0, x1, k) => { const a = [x0, yb, z], b = [x1, yb, z], c = [x1, yt, z], d = [x0, yt, z]; if (sx > 0) quadF(Lm, b, a, d, c, k); else quadF(Lm, a, b, c, d, k); };
    rect(Math.min(o0, o1), Math.max(o0, o1), [0.95, 0.45, 0.08]); rect(Math.min(o1, r1), Math.max(o1, r1), [1.0, 0.08, 0.05]);
  }
  quadF(D, [0.2, 0.68, -2.207], [-0.2, 0.68, -2.207], [-0.2, 0.8, -2.207], [0.2, 0.8, -2.207], WHITE);
  // タイヤ 4 つ(8 角の筒)と、外側のホイール
  for (const [wz, side] of [[1.16, 1], [1.16, -1], [-1.36, 1], [-1.36, -1]]) {
    const R = 0.32, x0 = side * 0.7, x1 = side * 0.92, seg = 8;
    for (let q = 0; q < seg; q++) {
      const a0 = q / seg * Math.PI * 2, a1 = (q + 1) / seg * Math.PI * 2;
      const p0 = [wz + Math.cos(a0) * R, 0.32 + Math.sin(a0) * R], p1 = [wz + Math.cos(a1) * R, 0.32 + Math.sin(a1) * R];
      quadF(D, [x0, p0[1], p0[0]], [x1, p0[1], p0[0]], [x1, p1[1], p1[0]], [x0, p1[1], p1[0]], TIRE);
      tri(D, [x1, 0.32, wz], [x1, p0[1], p0[0]], [x1, p1[1], p1[0]], TIRE);
    }
    for (let q = 0; q < 8; q++) { const a0 = q / 8 * Math.PI * 2, a1 = (q + 1) / 8 * Math.PI * 2, xx = x1 + side * 0.005;
      tri(D, [xx, 0.32, wz], [xx, 0.32 + Math.sin(a0) * 0.19, wz + Math.cos(a0) * 0.19], [xx, 0.32 + Math.sin(a1) * 0.19, wz + Math.cos(a1) * 0.19], HUB); }
  }
  if (detail) {
    const BUMP = [0.32, 0.33, 0.35], CHROME = [0.62, 0.63, 0.66], MIR = [0.1, 0.1, 0.11];
    const boxC = (o, cx, cy, cz, sx2, sy, sz, k) => {   // 色つきの箱
      const x0 = cx - sx2 / 2, x1 = cx + sx2 / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
      quadF(o, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], k); quadF(o, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], k);
      quadF(o, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], k); quadF(o, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], k);
      quadF(o, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], k); quadF(o, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], k);
    };
    // バンパー(前後に少し出っぱる。角は少し回りこむ)
    boxC(D, 0, 0.4, 2.27, 1.86, 0.2, 0.16, BUMP); boxC(D, 0, 0.4, -2.27, 1.86, 0.2, 0.16, BUMP);
    // ナンバー(前)・バンパーの上の細い飾り
    quadF(D, [-0.2, 0.34, 2.352], [0.2, 0.34, 2.352], [0.2, 0.46, 2.352], [-0.2, 0.46, 2.352], WHITE);
    quadF(D, [-0.88, 0.505, 2.212], [0.88, 0.505, 2.212], [0.88, 0.52, 2.212], [-0.88, 0.52, 2.212], CHROME);
    // ドアミラー(前の窓の付け根の横。車体の色の箱と、後ろ向きの黒い鏡)
    for (const sx of [-1, 1]) {
      boxC(B, sx * 0.98, 1.04, 0.78, 0.2, 0.13, 0.12, null);   // 車体の色の箱
      quadF(D, [sx * 0.89, 0.985, 0.715], [sx * 1.07, 0.985, 0.715], [sx * 1.07, 1.095, 0.715], [sx * 0.89, 1.095, 0.715], MIR);
      boxC(D, sx * 0.86, 1.0, 0.8, 0.06, 0.05, 0.05, MIR);   // 付け根
    }
    // ドアの線(前後のドアのすき間)とドアノブ
    for (const sx of [-1, 1]) {
      const x = sx * 0.885;
      for (const z of [0.98, -0.42]) { const a = [x, 0.47, z], b = [x, 0.47, z - 0.025], c = [x, 0.95, z - 0.025], d = [x, 0.95, z]; if (sx > 0) quadF(D, a, b, c, d, MIR); else quadF(D, b, a, d, c, MIR); }
      for (const z of [0.55, -0.85]) { const a = [x * 1.005, 0.8, z], b = [x * 1.005, 0.8, z - 0.18], c = [x * 1.005, 0.84, z - 0.18], d = [x * 1.005, 0.84, z]; if (sx > 0) quadF(D, a, b, c, d, CHROME); else quadF(D, b, a, d, c, CHROME); }
    }
    // 窓のまわりの黒いふち(横の窓の下)
    for (const sx of [-1, 1]) { const x = sx * 0.775, a = [x, 0.955, 0.95], b = [x, 0.955, -1.85], c = [x, 0.985, -1.85], d = [x, 0.985, 0.95]; if (sx > 0) quadF(D, b, a, d, c, MIR); else quadF(D, a, b, c, d, MIR); }
  }
  const geo = (o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); if (o.c) g.setAttribute('color', new THREE.Float32BufferAttribute(o.c, 3)); g.computeVertexNormals(); return g; };
  const out = { body: geo(B), dark: geo(D), lamp: geo(Lm), headR: geo(HR), headS: geo(HS) };
  if (glass) { out.glass = geo(Gl); out.glass.setAttribute('pane', new THREE.Float32BufferAttribute(Gl.k, 3)); }
  return out;
}

export function createOsakaMob(THREE, scene, course, opt = {}) {
  const N_CARS = opt.count ?? 80, LANE = opt.laneWidth ?? 3.5;
  const P = course.route, NRM = course.tangents, LN = course.lanes, n = P.length;
  const top = opt.playerTopSpeed ?? 50;   // 自車の最高速(m/s)
  // ---- 道の長さ(輪) ----
  const S = new Float64Array(n + 1);
  // はじめと終わりがある道(湾岸線、course.open): 終わりの次は 3m 先のはじめ(終わりとはじめの間を飛ぶ)
  const nextP = (i) => { if (!course.open || i < n - 1) return P[(i + 1) % n]; const a = P[n - 2], b = P[n - 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: b.x + (b.x - a.x) / l * 3, y: b.y, z: b.z + (b.z - a.z) / l * 3 }; };
  for (let i = 0; i < n; i++) { const a = P[i], b = nextP(i); S[i + 1] = S[i] + Math.hypot(b.x - a.x, b.z - a.z); }
  const L = S[n];
  const wrap = (s) => ((s % L) + L) % L;
  const rel = (s, s0) => { let d = wrap(s - s0); if (d > L / 2) d -= L; return d; };   // s0 から見た前(+)後(-)の距離
  const idxAt = (s) => { s = wrap(s); let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; } return lo; };
  const lanesAt = (i) => Math.max(1, Math.floor((LN[i % n] ?? 2) + 0.01));
  const laneLat = (k, i) => -lanesAt(i) * LANE / 2 + (k + 0.5) * LANE;   // 車線の真ん中(道の真ん中からの横の位置)
  // 道の上の位置 s・横 lat の点と向き
  const tmp = { x: 0, y: 0, z: 0, h: 0 };
  const place = (s, lat) => {
    const i = idxAt(s), j = course.open && i === n - 1 ? i : (i + 1) % n, t = (wrap(s) - S[i]) / ((S[i + 1] - S[i]) || 1), a = P[i], b = nextP(i);
    const nx = NRM[i].x + (NRM[j].x - NRM[i].x) * t, nz = NRM[i].z + (NRM[j].z - NRM[i].z) * t, nl = Math.hypot(nx, nz) || 1;
    tmp.x = a.x + (b.x - a.x) * t + nx / nl * lat; tmp.y = a.y + (b.y - a.y) * t; tmp.z = a.z + (b.z - a.z) * t + nz / nl * lat;
    tmp.roll = 0;
    if (course.bank) { const bk = (course.bank[i] || 0) + ((course.bank[j] || 0) - (course.bank[i] || 0)) * t; tmp.y += bk * lat; tmp.roll = Math.atan(bk); }   // カーブの傾いた路面(車も同じだけ傾ける)
    tmp.h = Math.atan2(b.x - a.x, b.z - a.z); return tmp;
  };
  // 点 (x, z) の道の上の位置(前の場所から近くを探す)
  const locate = (x, z, hint) => {
    let bi = hint ?? 0, bd = Infinity;
    if (hint == null) { for (let i = 0; i < n; i += 4) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < bd) { bd = d; bi = i; } } }
    for (let k = -40; k <= 40; k++) { const i = (bi + k + n) % n, d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < bd || k === -40) { if (d < bd) { bd = d; bi = i; } } }
    const a = P[bi], b = nextP(bi), tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
    const t = ((x - a.x) * tx + (z - a.z) * tz) / tl;
    return { i: bi, s: wrap(S[bi] + t), lat: (x - a.x) * NRM[bi].x + (z - a.z) * NRM[bi].z };
  };

  const G = buildMobCarGeos(THREE);
  const bodyMesh = new THREE.InstancedMesh(G.body, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), N_CARS);   // 車体(車ごとの色)
  const darkMesh = new THREE.InstancedMesh(G.dark, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), N_CARS);   // 窓・帯・タイヤなど
  const lampMesh = new THREE.InstancedMesh(G.lamp, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), N_CARS);   // ライト・テールランプ(光る)
  const headR = new THREE.InstancedMesh(G.headR, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), N_CARS);   // 丸いライト
  const headS = new THREE.InstancedMesh(G.headS, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), N_CARS);   // 四角いライト
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const m of [bodyMesh, darkMesh, lampMesh, headR, headS]) { m.frustumCulled = false; m.name = 'osaka-mob-cars'; scene.add(m); }

  // ---- 分岐(出口・JCT)と合流(入口)の道 ----
  // 分かれ道の端が環状線の上にある所: 環状線と同じ向きに離れていくのが分岐、逆向きから来るのが合流
  const divs = [], mrgs = [];
  for (const SP of course.spurs || []) {
    if (SP.length < 12) continue;
    for (const end of [0, 1]) {
      const p = end ? SP[SP.length - 1] : SP[0], l = locate(p.x, p.z, null);
      if (Math.abs(l.lat) > 10 || Math.abs(p.y - P[l.i].y) > 3) continue;
      const q = end ? SP[SP.length - 8] : SP[7], a = P[l.i], b = P[(l.i + 1) % n];
      const dot = (b.x - a.x) * (q.x - p.x) + (b.z - a.z) * (q.z - p.z);
      const pts = end ? SP.slice().reverse() : SP.slice();   // 環状線の側から外へ
      const lq = locate(pts[12].x, pts[12].z, l.i), side = lq.lat < 0 ? -1 : 1;   // 環状線のどちら側へ分かれるか
      const path = dot > 0 ? pts : pts.slice().reverse();   // 走る向きに並べる
      const cum = [0]; for (let k = 1; k < path.length; k++) cum.push(cum[k - 1] + Math.hypot(path[k].x - path[k - 1].x, path[k].z - path[k - 1].z));
      (dot > 0 ? divs : mrgs).push({ path, cum, len: cum[cum.length - 1], s: l.s, side });
    }
  }
  const onPath = (pa, d, off) => {   // 分かれ道の上の位置 d、横 off
    let k = 0; while (k < pa.cum.length - 2 && pa.cum[k + 1] < d) k++;
    const a = pa.path[k], b = pa.path[k + 1], t = Math.min(1, Math.max(0, (d - pa.cum[k]) / ((pa.cum[k + 1] - pa.cum[k]) || 1)));
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    tmp.x = a.x + dx * t + dz / l * off; tmp.y = a.y + (b.y - a.y) * t; tmp.z = a.z + dz * t - dx / l * off; tmp.h = Math.atan2(dx, dz); tmp.roll = 0; return tmp;
  };
  const edgeLane = (side, i) => (side < 0 ? 0 : lanesAt(i) - 1);

  // ---- 車 ----
  const COLORS = [0xe8e8e8, 0xe8e8e8, 0x1c1c1e, 0x1c1c1e, 0xa7abb0, 0xa7abb0, 0x7d1d1d, 0x1f3a6b, 0xf2c41a, 0x2f4a3a, 0xc9b88f, 0x5a5d62];   // 車体の色(黄色はタクシーのつもり)
  let seed = 12345; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cars = [];
  const c3 = new THREE.Color();
  for (let k = 0; k < N_CARS; k++) {
    const fast = rnd() < 0.12;
    const base = top * (fast ? 1.02 + rnd() * 0.1 : 0.5 + rnd() * 0.3);   // 大半は自車より遅い(追いついて抜く)、少しだけ速い(後ろから抜いていく)
    cars.push({ s: 0, lane: 0, lat: 0, v: base, base, fast, x: 0, y: 0, z: 0, heading: 0, halfL: 2.2, halfW: 0.9, placed: false, spur: null, d: 0, off: 0, exit: null });
    bodyMesh.setColorAt(k, c3.setHex(COLORS[k % COLORS.length]));
  }
  bodyMesh.instanceColor.needsUpdate = true;
  const laneFree = (s, lane, gap, me) => { for (const c of cars) if (c !== me && c.placed && !c.spur && c.lane === lane && Math.abs(rel(c.s, s)) < gap) return false; return true; };
  const planExit = (c) => {   // 6 割の車は、先の分岐で本コースから出ていく
    c.exit = null; if (rnd() > 0.6) return;   // 6 割(利用者: 分岐に入っていく車を増やす)
    const cand = divs.filter((dv) => { const d = rel(dv.s, c.s); return d > 150 && d < 1500; });
    if (cand.length) c.exit = cand[Math.floor(rnd() * cand.length)];
  };
  const spawn = (c, s0, a, b) => {   // s0 から a〜b m の所の、空いている車線へ
    for (let tries = 0; tries < 12; tries++) {
      const s = wrap(s0 + a + (b - a) * rnd()), i = idxAt(s), lane = Math.floor(rnd() * lanesAt(i));
      if (Math.abs(rel(s, s0)) < 40) continue;   // 自車のすぐそばには出さない
      if (laneFree(s, lane, 22, c)) { c.s = s; c.lane = lane; c.lat = laneLat(lane, i); c.v = c.base; c.placed = true; c.spur = null; planExit(c); return true; }
    }
    return false;
  };
  const spawnMerge = (c, s0, px, pz) => {   // 自車の前 150〜900m で合流する入口の、合流の 100〜220m 手前に出す(自車から 250m 以上離れた所)
    const cand = mrgs.filter((m) => { const d = rel(m.s, s0); return d > 150 && d < 900 && m.len > 60; });
    if (!cand.length) { stat.mergeFail++; return false; }
    const m = cand[Math.floor(rnd() * cand.length)], d = Math.max(0, m.len - (100 + rnd() * 120)), p = onPath(m, d, 0);
    if (Math.hypot(p.x - px, p.z - pz) < 250) return false;
    if (cars.some((o) => o !== c && o.placed && o.spur === m && Math.abs(o.d - d) < 25)) return false;
    c.spur = m; c.d = d; c.off = 0; c.v = Math.min(c.base, top * 0.6); c.placed = true; c.exit = null; stat.mergeSpawn++; return true;
  };
  const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), vp = new THREE.Vector3();
  let pHint = null; const others = []; const stat = { mergeSpawn: 0, merged: 0, exited: 0, mergeFail: 0 };
  const respawn = (c, ploc, px, pz) => { c.placed = false; c.spur = null; if (rnd() < 0.3 && spawnMerge(c, ploc.s, px, pz)) return; spawn(c, ploc.s, 600, 950); };
  return {
    cars, divs, mrgs, stat, _place: (s, lat) => ({ ...place(s, lat) }),
    // ぶつかった: CPU の車は自車の動きに影響されない(利用者の指示)。はね返るのは自車だけ
    hit() {},
    update(dt, player, rivals = []) {
      dt = Math.min(dt, 0.1);
      const px = player.pos.x, pz = player.pos.z;
      const ploc = locate(px, pz, pHint); pHint = ploc.i;
      const pv = Math.hypot(player.vel.x, player.vel.z);
      // ライバルも「前にいる車」として見る。自車は見ない(CPU の車は自車の動きに影響されない。利用者の指示)
      others.length = 0; void pv;
      for (const r of rivals) { const l = locate(r.group.position.x, r.group.position.z, r._mobHint); r._mobHint = l.i; r._loc = l; others.push({ s: l.s, lat: l.lat, v: r.v ?? 0, rival: r }); }
      // 最初: 自車の前後に散らす
      for (const c of cars) if (!c.placed) spawn(c, ploc.s, -200, 900) || spawn(c, ploc.s, 60, 900);
      for (const c of cars) {
        if (!c.placed) continue;
        if (c.spur) {   // 分かれ道の上(合流してくる車・分岐で出ていく車)
          const m = c.spur;
          let gap = Infinity, gv = 0;
          for (const o of cars) if (o !== c && o.placed && o.spur === m && o.d > c.d && o.d - c.d < gap) { gap = o.d - c.d; gv = o.v; }
          const want = gap < 9 + c.v * 0.9 ? gv : (mrgs.includes(m) ? top * 0.6 : c.base * 0.8);
          c.v += Math.max(-9 * dt, Math.min(3 * dt, want - c.v)); if (c.v < 0) c.v = 0;
          c.d += c.v * dt; c.off -= Math.sign(c.off) * Math.min(Math.abs(c.off), 1.5 * dt);
          const p = onPath(m, c.d, c.off);
          if (mrgs.includes(m)) {   // 合流: 本コースの端の車線の上まで来たら、本コースの車になる
            const l = locate(p.x, p.z, null), i = l.i, el = laneLat(edgeLane(m.side, i), i);
            if (c.d >= m.len - 1 || (Math.abs(rel(l.s, m.s)) < 400 && Math.abs(l.lat) <= Math.abs(el) + 0.3)) {
              c.spur = null; c.s = l.s; c.lat = l.lat; c.lane = edgeLane(m.side, i); planExit(c); stat.merged++;
            }
          } else if (c.d >= m.len - 2 || (c.d > 250 && Math.hypot(p.x - px, p.z - pz) > 200)) respawn(c, ploc, px, pz);   // 分岐で出ていった車は、遠くで消す
          continue;
        }
        const i = idxAt(c.s), nl = lanesAt(i);
        if (c.lane >= nl) c.lane = nl - 1;   // 車線が減る所
        // 前の車(同じ車線のモブ・自車・ライバル)との間
        let gap = Infinity, gv = 0, behindFast = null;
        for (const o of cars) {
          if (o === c || !o.placed || o.spur || Math.abs(o.lat - c.lat) > 2.2) continue;
          const d = rel(o.s, c.s);
          if (d > 0 && d < gap) { gap = d; gv = o.v; }
        }
        for (const o of others) {
          if (Math.abs(o.lat - c.lat) > 2.4) continue;
          const d = rel(o.s, c.s);
          if (d > 0 && d < gap) { gap = d; gv = o.v; }
          if (d < 0 && d > -40 && o.v > c.v + 3) behindFast = o;   // 後ろから速い車
        }
        const safe = 9 + c.v * 0.9;
        const want = gap < safe ? Math.min(c.base, gv * (gap < safe * 0.5 ? 0.85 : 1)) : c.base;
        c.v += Math.max(-9 * dt, Math.min(3 * dt, want - c.v));
        if (c.v < 0) c.v = 0;
        // 分岐で出ていく車: 400m 手前から出口側の端の車線へ寄せ、分かれ始めの所で分かれ道へ移る
        let lanePref = null;
        if (c.exit) {
          const de = rel(c.exit.s, c.s);
          if (de < -60) c.exit = null;
          else if (de < 400) lanePref = edgeLane(c.exit.side, i);
          if (c.exit && de < 0 && c.lane === edgeLane(c.exit.side, i)) {
            const m = c.exit; let bk = 0, bd = Infinity;
            for (let k = 0; k < Math.min(80, m.path.length); k++) { const dd = (m.path[k].x - c.x) ** 2 + (m.path[k].z - c.z) ** 2; if (dd < bd) { bd = dd; bk = k; } }
            const a = m.path[bk], b = m.path[Math.min(bk + 1, m.path.length - 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
            c.spur = m; c.d = m.cum[bk]; c.off = (c.x - a.x) * (dz / l) + (c.z - a.z) * (-dx / l); c.exit = null; stat.exited++; continue;
          }
        }
        // 車線をかえる: 後ろから速い車が来たらよける / 出口へ向かう車は端の車線へ
        const tryLane = (k) => {
          if (k < 0 || k >= nl || !laneFree(c.s, k, 18, c)) return false;
          if (others.some((o) => Math.abs(o.lat - laneLat(k, i)) < 2.2 && Math.abs(rel(o.s, c.s)) < 15)) return false;
          c.lane = k; c.changing = true; return true;
        };
        if (!c.changing) {
          if (lanePref !== null && lanePref !== c.lane) tryLane(c.lane + Math.sign(lanePref - c.lane));
          else if (behindFast) tryLane(c.lane + 1) || tryLane(c.lane - 1);
        }
        // 横の位置を車線の真ん中へ(ゆっくり)
        const tl = laneLat(c.lane, i), dl = tl - c.lat;
        c.lat += Math.sign(dl) * Math.min(Math.abs(dl), 2.2 * dt);
        if (Math.abs(dl) < 0.05) c.changing = false;
        c.s = wrap(c.s + c.v * dt);
        // 出し直し: 後ろへ遠ざかった車は前の見えない所へ(3 割は前の入口から合流してくる車に)。速い車が前へ行きすぎたら後ろへ
        const d = rel(c.s, ploc.s);
        if (d < -260) respawn(c, ploc, px, pz);
        else if (d > 1000) { c.placed = false; if (!(c.fast && spawn(c, ploc.s, -260, -200))) spawn(c, ploc.s, 600, 950); }
      }
      // ライバル(vox の CPU 車): 車線を変えながら、モブの車や自車を縫うように追い越す(利用者の指示)
      // 今の車線の前がつまっていたら、前の空いた隣の車線へ移る(横がふさがっていない時だけ)。どこもつまっていたら前の車に合わせて減速
      for (const r of rivals) {
        const l = r._loc; if (!l) continue;
        const i = l.i, nl = lanesAt(i);
        if (r.osLat == null) { r.osLat = laneLat(Math.floor(rnd() * nl), i); r.osLane = null; }
        const near = (lat) => { let k = 0, bd = Infinity; for (let q = 0; q < nl; q++) { const d = Math.abs(laneLat(q, i) - lat); if (d < bd) { bd = d; k = q; } } return k; };
        const cur = r.osLane == null || r.osLane >= nl ? near(r.osLat) : r.osLane;
        const laneGap = (k) => {   // 車線 k の前のあき(m)と、その車の速さ。横(-8〜+10m)に車がいれば -1
          const lt = laneLat(k, i); let gap = 150, gv = Infinity;
          const chk = (s2, lat2, v2) => { if (Math.abs(lat2 - lt) > 2.0) return true; const d = rel(s2, l.s); if (d > -8 && d < 10 && k !== cur) return false; if (d > 0 && d < gap) { gap = d; gv = v2; } return true; };
          for (const c of cars) if (c.placed && !c.spur && !chk(c.s, c.lat, c.v)) return { gap: -1, gv: 0 };
          for (const o of others) if (o.rival !== r && !chk(o.s, o.lat, o.v)) return { gap: -1, gv: 0 };
          return { gap, gv };
        };
        const here = laneGap(cur);
        let lane = cur;
        if (here.gap < 70 && !(r.osCool > 0)) {   // 前がつまってきた: 前が空いている隣の車線へ
          let best = here.gap + 20;
          for (const k of [cur - 1, cur + 1]) { if (k < 0 || k >= nl) continue; const g = laneGap(k); if (g.gap > best) { best = g.gap; lane = k; } }
          if (lane !== cur) r.osCool = 1.2;   // 車線を変えたあと少しは続けて変えない
        }
        r.osCool = (r.osCool || 0) - dt;
        r.osLane = lane;
        const tl = laneLat(lane, i), dl = tl - r.osLat;
        r.osLat += Math.sign(dl) * Math.min(Math.abs(dl), 4.0 * dt);   // すばやく横へ
        const g2 = lane === cur ? here : laneGap(lane);
        r.osSpeedCap = g2.gap >= 0 && g2.gap < 12 + (r.v ?? 0) * 0.6 ? g2.gv : Infinity;   // 抜けない時は前の車に合わせる
      }
      // 描く
      cars.forEach((c, k) => {
        if (!c.placed) { mt.makeScale(0, 0, 0); bodyMesh.setMatrixAt(k, mt); darkMesh.setMatrixAt(k, mt); lampMesh.setMatrixAt(k, mt); headR.setMatrixAt(k, mt); headS.setMatrixAt(k, mt); return; }
        const p = c.spur ? onPath(c.spur, c.d, c.off) : place(c.s, c.lat); c.x = p.x; c.y = p.y; c.z = p.z; c.heading = p.h;
        if (p.roll) { eu.set(0, p.h, p.roll); q.setFromEuler(eu); } else q.setFromAxisAngle(up, p.h);
        mt.compose(vp.set(p.x, p.y, p.z), q, one);
        bodyMesh.setMatrixAt(k, mt); darkMesh.setMatrixAt(k, mt); lampMesh.setMatrixAt(k, mt);
        (k % 2 ? headS : headR).setMatrixAt(k, mt); (k % 2 ? headR : headS).setMatrixAt(k, zero);   // 奇数番の車は四角いライト
      });
      bodyMesh.instanceMatrix.needsUpdate = true; darkMesh.instanceMatrix.needsUpdate = true; lampMesh.instanceMatrix.needsUpdate = true; headR.instanceMatrix.needsUpdate = true; headS.instanceMatrix.needsUpdate = true;
    },
  };
}

// 赤城山・榛名山の駐車の車(利用者の指示: vox の車を簡易な車に。ミラー・バンパーなども付ける)。止まっているので灯りは光らせない
// 駐車の車の窓: 透過はしない。ほぼ黒い窓に、見る角度で変わる空の反射をのせる(利用者の指示)。景色は映さず、空・雲・まわりの木の高さを式で作るので軽い
//   フロント: 透明なガラス(ダッシュボードと座席がうっすら。上ほど空で白い) / 前の横: 黒に弱い反射 / 後ろの横とリア: smoked の割合の車はスモーク(真っ黒ではなく濃いグレーか、こい茶色まじり。大まかな反射)
function parkedGlass(THREE, smoked) {
  const day = { value: 1 }, m = new THREE.MeshLambertMaterial({ color: 0x0a0b0c, side: THREE.DoubleSide });
  m.name = 'ParkedCarGlass'; m.userData.day = day;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.glassDay = day;
    sh.vertexShader = 'attribute vec3 pane; varying vec3 vPane, vOut; varying float vCar;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      mat4 carAt = modelMatrix * instanceMatrix; vPane = pane; vOut = mat3(carAt) * normal; vCar = fract(sin(dot(floor(carAt[3].xz * 4. + .5), vec2(12.9898, 78.233))) * 43758.5453);`);
    sh.fragmentShader = `uniform float glassDay; varying vec3 vPane, vOut; varying float vCar;
      float gH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float gN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(gH(i), gH(i + vec2(1., 0.)), f.x), mix(gH(i + vec2(0., 1.)), gH(i + 1.), f.x), f.y); }
      ` + sh.fragmentShader.replace('#include <output_fragment>', `{
        vec3 out3 = normalize(vOut), eye = normalize((vec4(vViewPosition, 0.) * viewMatrix).xyz); if (dot(out3, eye) < 0.) out3 = -out3;
        float u = vPane.y, v = vPane.z, kind = floor(vPane.x + .5), smoke = step(1.5, kind) * step(vCar, ${smoked.toFixed(3)}), front = 1. - step(.5, kind);
        // 実物のガラスはゆるく丸い: 向きを少しずつ変えて、1 枚の中に白い所と暗い所ができるように
        vec3 along = normalize(cross(vec3(0., 1., 0.), out3)); vec3 bent = normalize(out3 + along * (u - .5) * mix(.30, .55, front) + vec3(0., 1., 0.) * (v - .45) * mix(mix(.55, .70, smoke), .22, front)); vec3 go = reflect(-eye, bent);
        // 映る物: 上は空(地平線ほど白い)と大まかな雲(細かい形は映さない: 利用者の指示)、下はまわりの木や建物の暗い色。向き(go)で決まるので、動くと流れる
        vec2 way = go.xz / (abs(go.y) + .35) + vCar * 7.;
        float skyline = .05 + .30 * gN(vec2(atan(go.z, go.x) * 4.5 + vCar * 9., 3.)), soft = mix(mix(.12, .24, smoke), .035, front), sky = smoothstep(skyline - soft, skyline + soft, go.y), cloud = smoothstep(mix(.28, .15, smoke), mix(.72, .85, smoke), gN(way * mix(1.6, .8, smoke)));   // スモークはさらに大まか
        vec3 seen = mix(vec3(.056, .064, .056), mix(mix(vec3(.62, .72, .82), vec3(.20, .36, .62), smoothstep(.1, .8, go.y)), vec3(.95), cloud * .85), sky);
        float glance = pow(1. - clamp(dot(out3, eye), 0., 1.), 3.), amount = mix(.13, .88, glance);
        amount += front * (.34 * smoothstep(.30, 1.0, v + (gN(vec2(u * 2.2 + vCar * 5., vCar * 9.)) - .5) * .7) * (.45 + .55 * cloud));   // 寝ているフロントは、上ほど空で白くなる
        amount = min(amount * mix(1., .72, smoke) + smoke * .03, mix(.80, .28, front));   // フロントだけ白く目立たないように、白さに上限
        // 窓の中: ほぼ黒。フロントだけ、ダッシュボードと 2 つの座席がうっすら見える
        vec3 film = fract(vCar * 13.7) < .5 ? vec3(.021, .022, .025) : vec3(.037, .023, .014);   // スモークの色: 濃いグレーか、こい茶色まじり(車ごと)
        seen = mix(seen, seen * mix(vec3(.9), film / .026, .55), smoke);
        vec3 inside = mix(vec3(.016, .019, .020), film, smoke);
        vec2 seat = vec2(abs(abs(u - .5) - .23), v); float back = (1. - smoothstep(.085, .10, seat.x)) * (1. - smoothstep(.60, .64, v)), head = (1. - smoothstep(.045, .06, seat.x)) * (1. - smoothstep(.76, .80, v));
        inside += front * (vec3(.030, .029, .027) * max(back, head) + vec3(.035) * (1. - smoothstep(.13, .17, v + .05 * cos((u - .5) * 6.))));
        vec3 pane3 = mix(inside, seen, amount) ;
        pane3 = mix(inside * .12 + seen * .003, pane3, glassDay);   // 夜は反射を消して、ほぼ黒
        vec2 rim = min(vec2(u, v), 1. - vec2(u, v)); pane3 *= front > .5 || kind > 2.5 ? smoothstep(.0, .03, min(rim.x, rim.y)) * .9 + .1 : 1.;   // ガラスのまわりの黒いゴム
        #if NUM_DIR_LIGHTS > 0
        pane3 *= mix(1., .42, glassDay * max(dot(out3, normalize((vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz)), 0.));   // 日の当たる向きの窓が、画面処理の日差しで真っ白にならないように
        #endif
        outgoingLight = pane3;
      }
      #include <output_fragment>`);
  };
  m.customProgramCacheKey = () => 'parked-car-glass' + smoked;
  return m;
}

export function placeParkedMobCars(THREE, scene, spots, { smoked = .7 } = {}) {
  const G = buildMobCarGeos(THREE, { detail: true, glass: true }), n = spots.length;
  const COLORS = [0xe8e8e8, 0x1c1c1e, 0xa7abb0, 0x7d1d1d, 0x1f3a6b, 0xe8e8e8, 0x2f4a3a, 0xc9b88f, 0x5a5d62, 0xa7abb0, 0x8a2b1e, 0x24406e];
  const lam = (o) => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...o });
  const body = new THREE.InstancedMesh(G.body, lam({}), n), dark = new THREE.InstancedMesh(G.dark, lam({ vertexColors: true }), n);
  const lamp = new THREE.InstancedMesh(G.lamp, lam({ vertexColors: true, color: 0x9a9a9a }), n);
  const headR = new THREE.InstancedMesh(G.headR, lam({ vertexColors: true, color: 0xb0b0b0 }), n), headS = new THREE.InstancedMesh(G.headS, lam({ vertexColors: true, color: 0xb0b0b0 }), n);
  const glass = new THREE.InstancedMesh(G.glass, parkedGlass(THREE, smoked), n); glass.onBeforeRender = () => { glass.material.userData.day.value = document.body.dataset.nightMode === 'true' ? 0 : 1; };
  const mt = new THREE.Matrix4(), e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Matrix4().makeScale(0, 0, 0), c = new THREE.Color();
  spots.forEach((p, k) => {
    e.set(p.pitch || 0, p.heading, p.roll || 0); q.setFromEuler(e); mt.compose(v.set(p.x, p.y, p.z), q, one);
    for (const m of [body, dark, lamp, glass]) m.setMatrixAt(k, mt);
    (k % 2 ? headS : headR).setMatrixAt(k, mt); (k % 2 ? headR : headS).setMatrixAt(k, zero);
    body.setColorAt(k, c.setHex(COLORS[(k * 7 + 3) % COLORS.length]));
  });
  for (const m of [body, dark, lamp, headR, headS, glass]) { m.name = 'parked-mob-cars'; m.computeBoundingSphere(); scene.add(m); }
  return n;
}
